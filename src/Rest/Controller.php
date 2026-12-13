<?php
/**
 * Shared REST plumbing.
 *
 * @package Mizan
 * Adapted from NovaWork\Rest\Controller.
 */

declare( strict_types = 1 );

namespace Mizan\Rest;

use Mizan\Data\Db;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

defined( 'ABSPATH' ) || exit;

/**
 * Every route lives under mizan/v1 and needs a logged-in administrator. WordPress
 * REST cookie auth requires the wp_rest nonce (X-WP-Nonce header); without it
 * the request runs as a visitor and is refused here.
 */
abstract class Controller {

	/**
	 * REST namespace.
	 */
	public const NAMESPACE = 'mizan/v1';

	/**
	 * Who can use Mizan.
	 */
	public const CAPABILITY = 'manage_options';

	/**
	 * Register this controller's routes.
	 */
	abstract public function register_routes(): void;

	/**
	 * Mizan is personal: the site's administrators use it.
	 */
	public function can_access(): bool|WP_Error {
		if ( ! is_user_logged_in() ) {
			return new WP_Error( 'mizan_signed_out', __( 'Sign in to use Mizan.', 'mizan' ), array( 'status' => 401 ) );
		}
		if ( ! current_user_can( self::CAPABILITY ) ) {
			return new WP_Error( 'mizan_forbidden', __( 'Only an administrator of this site can use Mizan.', 'mizan' ), array( 'status' => 403 ) );
		}
		return true;
	}

	/**
	 * The current user's id.
	 */
	protected static function me(): int {
		return get_current_user_id();
	}

	/**
	 * Register one route.
	 *
	 * @param string                              $route   Route pattern.
	 * @param string                              $methods HTTP methods.
	 * @param callable                            $handler Callback.
	 * @param array<string, array<string, mixed>> $args    Argument schema.
	 */
	protected function route( string $route, string $methods, callable $handler, array $args = array() ): void {
		register_rest_route(
			self::NAMESPACE,
			$route,
			array(
				'methods'             => $methods,
				'callback'            => $handler,
				'permission_callback' => array( $this, 'can_access' ),
				'args'                => $args,
			)
		);
	}

	/**
	 * The id from a route like /tasks/(?P<id>\d+).
	 *
	 * @param WP_REST_Request $request Request.
	 * @phpstan-param WP_REST_Request<array<string, mixed>> $request
	 */
	protected static function id( WP_REST_Request $request ): int {
		return (int) $request['id'];
	}

	/**
	 * 404 for an object that does not exist.
	 */
	protected static function not_found(): WP_Error {
		return new WP_Error( 'mizan_not_found', __( 'That item no longer exists.', 'mizan' ), array( 'status' => 404 ) );
	}

	/**
	 * A JSON response.
	 *
	 * @param mixed $data   Body.
	 * @param int   $status HTTP status.
	 */
	protected static function respond( mixed $data, int $status = 200 ): WP_REST_Response {
		return new WP_REST_Response( $data, $status );
	}

	/**
	 * The params the client actually sent (PATCH only touches these).
	 *
	 * @param WP_REST_Request $request Request.
	 * @phpstan-param WP_REST_Request<array<string, mixed>> $request
	 * @param string[]        $keys    Allowed keys.
	 * @return array<string, mixed>
	 */
	protected static function sent( WP_REST_Request $request, array $keys ): array {
		$out = array();
		foreach ( $keys as $key ) {
			if ( $request->has_param( $key ) ) {
				$out[ $key ] = $request->get_param( $key );
			}
		}
		return $out;
	}

	/**
	 * Schema: a single-line string.
	 *
	 * @param int  $max      Most characters.
	 * @param bool $required Whether it must be sent.
	 * @return array<string, mixed>
	 */
	protected static function line( int $max, bool $required = false ): array {
		return array(
			'type'              => 'string',
			'maxLength'         => $max,
			'required'          => $required,
			// A custom sanitizer replaces WordPress's schema check, so ask for it explicitly.
			'validate_callback' => 'rest_validate_request_arg',
			'sanitize_callback' => static fn( $value ) => sanitize_text_field( (string) $value ),
		);
	}

	/**
	 * Schema: multi-line plain text.
	 *
	 * @param int  $max      Most characters.
	 * @param bool $required Whether it must be sent.
	 * @return array<string, mixed>
	 */
	protected static function text( int $max, bool $required = false ): array {
		return array(
			'type'              => 'string',
			'maxLength'         => $max,
			'required'          => $required,
			'validate_callback' => 'rest_validate_request_arg',
			'sanitize_callback' => static fn( $value ) => sanitize_textarea_field( (string) $value ),
		);
	}

	/**
	 * Schema: one of a list.
	 *
	 * @param string[] $values Allowed values.
	 * @return array<string, mixed>
	 */
	protected static function choice( array $values ): array {
		return array(
			'type' => 'string',
			'enum' => $values,
		);
	}

	/**
	 * Schema: a Y-m-d date, or '' to clear it.
	 *
	 * @return array<string, mixed>
	 */
	protected static function date(): array {
		return array(
			'type'              => 'string',
			'validate_callback' => static function ( $value ) {
				if ( '' === $value || ( is_string( $value ) && Db::is_date( $value ) ) ) {
					return true;
				}
				return new WP_Error( 'rest_invalid_param', __( 'Use a date like 2026-12-31.', 'mizan' ), array( 'status' => 400 ) );
			},
		);
	}

	/**
	 * Schema for /move routes: the id to sit before, or null for the end.
	 *
	 * @return array<string, mixed>
	 */
	protected static function before(): array {
		return array(
			'type'    => array( 'integer', 'null' ),
			'minimum' => 1,
		);
	}
}
