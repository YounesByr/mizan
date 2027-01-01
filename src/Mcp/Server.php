<?php
/**
 * MCP server for the Claude connector (Streamable HTTP, JSON responses).
 *
 * POST /wp-json/mizan/v1/mcp carries JSON-RPC 2.0. Every request needs an
 * access token from OAuth; without one the answer is 401 with a
 * WWW-Authenticate header that points Claude to the discovery document.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Mcp;

use Mizan\Rest\Controller;
use WP_REST_Request;
use WP_REST_Response;

defined( 'ABSPATH' ) || exit;

/**
 * JSON-RPC over HTTP, no sessions, no streaming.
 */
final class Server {

	/**
	 * Protocol versions this server speaks, newest first.
	 */
	private const VERSIONS = array( '2025-06-18', '2025-03-26', '2024-11-05' );

	/**
	 * Register the endpoint.
	 */
	public static function register_routes(): void {
		register_rest_route(
			Controller::NAMESPACE,
			'/mcp',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( self::class, 'handle' ),
					'permission_callback' => '__return_true', // The bearer token is checked in handle().
				),
				array(
					'methods'             => 'GET, DELETE',
					'callback'            => static fn() => new WP_REST_Response( array( 'error' => 'Use POST.' ), 405 ),
					'permission_callback' => '__return_true',
				),
			)
		);
	}

	/**
	 * Handle one POST.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public static function handle( WP_REST_Request $request ): WP_REST_Response {
		$user = OAuth::user_for( $request );
		if ( ! $user ) {
			$res = new WP_REST_Response(
				array(
					'error'             => 'invalid_token',
					'error_description' => 'Connect Mizan in Claude to use it.',
				),
				401
			);
			$res->header( 'WWW-Authenticate', 'Bearer realm="mizan", resource_metadata="' . OAuth::resource_metadata_url() . '"' );
			return $res;
		}
		wp_set_current_user( $user );

		$body = json_decode( $request->get_body(), true );
		if ( ! is_array( $body ) ) {
			return new WP_REST_Response( self::fail( null, -32700, 'Parse error' ), 400 );
		}
		$batch = array_is_list( $body ) && $body;
		$out   = array();
		foreach ( $batch ? $body : array( $body ) as $msg ) {
			$reply = is_array( $msg ) ? self::dispatch( $msg ) : self::fail( null, -32600, 'Invalid request' );
			if ( null !== $reply ) {
				$out[] = $reply;
			}
		}
		if ( ! $out ) {
			return new WP_REST_Response( null, 202 ); // Notifications only.
		}
		$res = new WP_REST_Response( $batch ? $out : $out[0], 200 );
		$res->header( 'Cache-Control', 'no-store' );
		return $res;
	}

	/**
	 * Answer one JSON-RPC message, or null for a notification.
	 *
	 * @param array<string, mixed> $msg Message.
	 * @return array<string, mixed>|null
	 */
	private static function dispatch( array $msg ): ?array {
		$method = (string) ( $msg['method'] ?? '' );
		$has_id = array_key_exists( 'id', $msg );
		$id     = $msg['id'] ?? null;
		$params = is_array( $msg['params'] ?? null ) ? $msg['params'] : array();
		if ( ! $has_id ) {
			return null; // notifications/initialized, cancelled, …
		}
		switch ( $method ) {
			case 'initialize':
				$asked = (string) ( $params['protocolVersion'] ?? '' );
				return self::ok(
					$id,
					array(
						'protocolVersion' => in_array( $asked, self::VERSIONS, true ) ? $asked : self::VERSIONS[0],
						'capabilities'    => array( 'tools' => array( 'listChanged' => false ) ),
						'serverInfo'      => array(
							'name'    => 'mizan',
							'title'   => 'Mizan',
							'version' => MIZAN_VERSION,
						),
						'instructions'    => 'Mizan is Younes\'s personal life organizer. "Your three" are the tasks in status now (at most three): today\'s focus. Use get_today for the day (with his habits: tick one with check_habit when he says he did it), week_summary for a weekly review, plan_three to set tomorrow\'s three in the evening, meal_plan (a week against his daily calorie and macro targets), add_meal, get_meal, update_meal (change a meal he asks to change), add_extra and plan_meal for meals. add_extra adds a food to his Foods list (per 100 g); recipes take ingredients from it (food_id + grams) and planned meals their extras. Only meals and foods he gives you; never invent one. On a planned meal, portions and extras can change per day. Dates are in the site\'s time zone.',
					)
				);
			case 'ping':
				return self::ok( $id, new \stdClass() );
			case 'tools/list':
				return self::ok( $id, array( 'tools' => Tools::definitions() ) );
			case 'tools/call':
				$name = (string) ( $params['name'] ?? '' );
				$args = is_array( $params['arguments'] ?? null ) ? $params['arguments'] : array();
				if ( ! Tools::exists( $name ) ) {
					return self::fail( $id, -32602, 'Unknown tool: ' . $name );
				}
				try {
					$result = Tools::call( $name, $args );
					return self::ok(
						$id,
						array(
							'content'           => array(
								array(
									'type' => 'text',
									'text' => (string) wp_json_encode( $result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ),
								),
							),
							'structuredContent' => $result,
							'isError'           => false,
						)
					);
				} catch ( \InvalidArgumentException $e ) {
					return self::ok(
						$id,
						array(
							'content' => array(
								array(
									'type' => 'text',
									'text' => $e->getMessage(),
								),
							),
							'isError' => true,
						)
					);
				}
			default:
				return self::fail( $id, -32601, 'Method not found: ' . $method );
		}
	}

	/**
	 * Result envelope.
	 *
	 * @param mixed $id     Request id.
	 * @param mixed $result Result.
	 * @return array<string, mixed>
	 */
	private static function ok( mixed $id, mixed $result ): array {
		return array(
			'jsonrpc' => '2.0',
			'id'      => $id,
			'result'  => $result,
		);
	}

	/**
	 * Error envelope.
	 *
	 * @param mixed  $id      Request id.
	 * @param int    $code    JSON-RPC code.
	 * @param string $message Message.
	 * @return array<string, mixed>
	 */
	private static function fail( mixed $id, int $code, string $message ): array {
		return array(
			'jsonrpc' => '2.0',
			'id'      => $id,
			'error'   => array(
				'code'    => $code,
				'message' => $message,
			),
		);
	}
}
