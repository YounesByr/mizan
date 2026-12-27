<?php
/**
 * OAuth 2.1 for the Claude connector.
 *
 * Claude reaches Mizan's MCP server from Anthropic's cloud. This class is the
 * small authorization server it signs in through: dynamic client
 * registration (RFC 7591), the authorization code flow with PKCE (S256 only),
 * refresh tokens, and the two discovery documents (RFC 8414, RFC 9728).
 *
 * The owner signs in to WordPress and presses Allow on a consent page; no
 * password or key ever passes through Claude. Codes live ten minutes and
 * work once; access tokens live an hour; refresh tokens 60 days and rotate.
 * Only hashes of tokens are stored. Redirects go only to Claude's own hosts.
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
 * Authorization server for the connector.
 */
final class OAuth {

	/**
	 * Registered clients: client_id → { name, redirect_uris, created }.
	 */
	public const CLIENTS = 'mizan_oauth_clients';

	/**
	 * Tokens: sha256(token) → { t: access|refresh, u: user, c: client, exp }.
	 */
	public const TOKENS = 'mizan_oauth_tokens';

	/**
	 * The one scope.
	 */
	public const SCOPE = 'mizan';

	private const CODE_TTL    = 600;
	private const ACCESS_TTL  = 3600;
	private const REFRESH_TTL = 60 * DAY_IN_SECONDS;
	private const MAX_CLIENTS = 20;

	/**
	 * REST routes (public: each checks what it needs itself).
	 */
	public static function register_routes(): void {
		$open = '__return_true';
		register_rest_route(
			Controller::NAMESPACE,
			'/oauth/register',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'register_client' ),
				'permission_callback' => $open,
			)
		);
		register_rest_route(
			Controller::NAMESPACE,
			'/oauth/token',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'token' ),
				'permission_callback' => $open,
			)
		);
		// Discovery by path appending ({issuer}/.well-known/…) and the
		// resource document the 401 points to.
		foreach ( array( '/oauth/.well-known/oauth-authorization-server', '/oauth/.well-known/openid-configuration' ) as $route ) {
			register_rest_route(
				Controller::NAMESPACE,
				$route,
				array(
					'methods'             => 'GET',
					'callback'            => static fn() => self::public_json( self::server_metadata() ),
					'permission_callback' => $open,
				)
			);
		}
		register_rest_route(
			Controller::NAMESPACE,
			'/oauth/protected-resource',
			array(
				'methods'             => 'GET',
				'callback'            => static fn() => self::public_json( self::resource_metadata() ),
				'permission_callback' => $open,
			)
		);
		register_rest_route(
			Controller::NAMESPACE,
			'/oauth/metadata',
			array(
				'methods'             => 'GET',
				'callback'            => static fn() => new WP_REST_Response( self::server_metadata() ),
				'permission_callback' => $open,
			)
		);
	}

	/* ---------- discovery ---------- */

	/**
	 * Issuer: the site's root.
	 */
	public static function issuer(): string {
		// Under the REST API, not the site root (1.10.1): some hosts keep the
		// root /.well-known/ for their own certificates and never pass it to
		// WordPress. Discovery then works through the routes below and the
		// static copies WellKnown writes.
		return untrailingslashit( rest_url( Controller::NAMESPACE . '/oauth' ) );
	}

	/**
	 * The MCP endpoint, which is the protected resource.
	 */
	public static function resource(): string {
		return untrailingslashit( rest_url( Controller::NAMESPACE . '/mcp' ) );
	}

	/**
	 * Where Claude learns which server protects the MCP endpoint.
	 */
	public static function resource_metadata_url(): string {
		return rest_url( Controller::NAMESPACE . '/oauth/protected-resource' );
	}

	/**
	 * RFC 8414 document.
	 *
	 * @return array<string, mixed>
	 */
	public static function server_metadata(): array {
		return array(
			'issuer'                                => self::issuer(),
			'authorization_endpoint'                => home_url( '/mizan/oauth/authorize' ),
			'token_endpoint'                        => rest_url( Controller::NAMESPACE . '/oauth/token' ),
			'registration_endpoint'                 => rest_url( Controller::NAMESPACE . '/oauth/register' ),
			'response_types_supported'              => array( 'code' ),
			'grant_types_supported'                 => array( 'authorization_code', 'refresh_token' ),
			'code_challenge_methods_supported'      => array( 'S256' ),
			'token_endpoint_auth_methods_supported' => array( 'none' ),
			'scopes_supported'                      => array( self::SCOPE ),
		);
	}

	/**
	 * RFC 9728 document.
	 *
	 * @return array<string, mixed>
	 */
	public static function resource_metadata(): array {
		return array(
			'resource'                 => self::resource(),
			'authorization_servers'    => array( self::issuer() ),
			'scopes_supported'         => array( self::SCOPE ),
			'bearer_methods_supported' => array( 'header' ),
			'resource_name'            => 'Mizan',
		);
	}

	/**
	 * Serve a discovery document from /.well-known/… (see Route).
	 *
	 * @param string $which "meta" or "resource".
	 */
	public static function serve_well_known( string $which ): void {
		status_header( 200 );
		header( 'Content-Type: application/json; charset=utf-8' );
		header( 'Access-Control-Allow-Origin: *' );
		header( 'Cache-Control: public, max-age=3600' );
		echo wp_json_encode( 'resource' === $which ? self::resource_metadata() : self::server_metadata() );
	}

	/**
	 * A discovery document over REST, cacheable and open to any origin.
	 *
	 * @param array<string, mixed> $data Document.
	 */
	private static function public_json( array $data ): WP_REST_Response {
		$res = new WP_REST_Response( $data );
		$res->header( 'Access-Control-Allow-Origin', '*' );
		$res->header( 'Cache-Control', 'public, max-age=3600' );
		return $res;
	}

	/* ---------- registration ---------- */

	/**
	 * Hosts a redirect may go to: Claude's own callbacks.
	 *
	 * @return list<string>
	 */
	private static function redirect_hosts(): array {
		/**
		 * Filters the hosts OAuth redirects may go to.
		 *
		 * @since 1.10.0
		 * @param list<string> $hosts Hostnames.
		 */
		return (array) apply_filters( 'mizan_oauth_redirect_hosts', array( 'claude.ai', 'claude.com' ) );
	}

	/**
	 * Whether a redirect URI is allowed (https on Claude's hosts; a filter may
	 * add others, for local testing).
	 *
	 * @param string $uri Redirect URI.
	 */
	private static function allowed_redirect( string $uri ): bool {
		$parts = wp_parse_url( $uri );
		if ( ! is_array( $parts ) || empty( $parts['host'] ) || ! empty( $parts['fragment'] ) ) {
			return false;
		}
		$host   = strtolower( (string) $parts['host'] );
		$scheme = strtolower( (string) ( $parts['scheme'] ?? '' ) );
		foreach ( self::redirect_hosts() as $allowed ) {
			$allowed = strtolower( (string) $allowed );
			if ( $host === $allowed || str_ends_with( $host, '.' . $allowed ) ) {
				return 'https' === $scheme || in_array( $host, array( '127.0.0.1', 'localhost' ), true );
			}
		}
		return false;
	}

	/**
	 * POST /oauth/register (RFC 7591), public clients only.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public static function register_client( WP_REST_Request $request ): WP_REST_Response {
		$body = $request->get_json_params();
		$body = is_array( $body ) ? $body : $request->get_body_params();
		$uris = array_values( array_filter( array_map( 'strval', (array) ( $body['redirect_uris'] ?? array() ) ) ) );
		if ( ! $uris ) {
			return self::error( 'invalid_redirect_uri', 'redirect_uris is required.' );
		}
		foreach ( $uris as $uri ) {
			if ( ! self::allowed_redirect( $uri ) ) {
				return self::error( 'invalid_redirect_uri', 'This server only redirects to Claude.' );
			}
		}
		$clients = self::clients();
		if ( count( $clients ) >= self::MAX_CLIENTS ) {
			// Keep the newest; the oldest registrations are dropped.
			uasort( $clients, static fn( $a, $b ) => ( $a['created'] ?? 0 ) <=> ( $b['created'] ?? 0 ) );
			$clients = array_slice( $clients, -( self::MAX_CLIENTS - 1 ), null, true );
		}
		$id             = 'mz_' . bin2hex( random_bytes( 16 ) );
		$name           = sanitize_text_field( (string) ( $body['client_name'] ?? 'Claude' ) );
		$clients[ $id ] = array(
			'name'          => '' === $name ? 'Claude' : mb_substr( $name, 0, 80 ),
			'redirect_uris' => $uris,
			'created'       => time(),
		);
		update_option( self::CLIENTS, $clients, false );
		return self::json(
			array(
				'client_id'                  => $id,
				'client_id_issued_at'        => time(),
				'client_name'                => $clients[ $id ]['name'],
				'redirect_uris'              => $uris,
				'grant_types'                => array( 'authorization_code', 'refresh_token' ),
				'response_types'             => array( 'code' ),
				'token_endpoint_auth_method' => 'none',
			),
			201
		);
	}

	/**
	 * Registered clients.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private static function clients(): array {
		$clients = get_option( self::CLIENTS, array() );
		return is_array( $clients ) ? $clients : array();
	}

	/* ---------- authorization (the consent page) ---------- */

	/**
	 * /mizan/oauth/authorize: sign in, then Allow or Deny.
	 */
	public static function authorize(): void {
		nocache_headers();
		header( 'X-Frame-Options: DENY' );
		$p = array();
		foreach ( array( 'response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope', 'resource' ) as $key ) {
			// phpcs:ignore WordPress.Security.NonceVerification -- OAuth parameters; the decision itself is nonce-checked below.
			$p[ $key ] = isset( $_REQUEST[ $key ] ) ? sanitize_text_field( wp_unslash( (string) $_REQUEST[ $key ] ) ) : '';
		}
		// The redirect URI keeps its exact bytes for comparison.
		// phpcs:ignore WordPress.Security.NonceVerification, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- compared byte for byte with the registered value, never output unescaped.
		$p['redirect_uri'] = isset( $_REQUEST['redirect_uri'] ) ? (string) wp_unslash( $_REQUEST['redirect_uri'] ) : '';

		$clients = self::clients();
		$client  = $clients[ $p['client_id'] ] ?? null;
		// Before the redirect URI is trusted, errors are shown, never redirected.
		if ( ! $client || ! in_array( $p['redirect_uri'], (array) $client['redirect_uris'], true ) ) {
			self::page( __( 'This connection request isn’t valid', 'mizan' ), '<p>' . esc_html__( 'The app that sent you here isn’t registered with Mizan, or its return address doesn’t match. Go back to Claude and add the connector again.', 'mizan' ) . '</p>' );
			return;
		}
		if ( 'code' !== $p['response_type'] || '' === $p['code_challenge'] || 'S256' !== $p['code_challenge_method'] ) {
			self::redirect_back( $p, array( 'error' => 'invalid_request' ) );
			return;
		}
		if ( ! is_user_logged_in() ) {
			auth_redirect();
		}
		if ( ! current_user_can( Controller::CAPABILITY ) ) {
			self::page( __( 'Not allowed', 'mizan' ), '<p>' . esc_html__( 'Only an administrator of this site can connect Mizan.', 'mizan' ) . '</p>' );
			return;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- verified on the next line.
		if ( 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) && isset( $_POST['decision'] ) ) {
			check_admin_referer( 'mizan_oauth_' . $p['client_id'] );
			if ( 'allow' !== sanitize_key( wp_unslash( (string) $_POST['decision'] ) ) ) {
				self::redirect_back( $p, array( 'error' => 'access_denied' ) );
				return;
			}
			$code = bin2hex( random_bytes( 32 ) );
			set_transient(
				'mizan_oc_' . hash( 'sha256', $code ),
				array(
					'c'         => $p['client_id'],
					'redirect'  => $p['redirect_uri'],
					'challenge' => $p['code_challenge'],
					'u'         => get_current_user_id(),
				),
				self::CODE_TTL
			);
			self::redirect_back( $p, array( 'code' => $code ) );
			return;
		}

		$user  = wp_get_current_user();
		$host  = (string) wp_parse_url( $p['redirect_uri'], PHP_URL_HOST );
		$items = array(
			__( 'Read your tasks, today’s three, and your week’s workouts, meals and money totals', 'mizan' ),
			__( 'Add tasks, set your three for the day, and mark tasks done', 'mizan' ),
			__( 'Add meals to your library and put them in your week plan', 'mizan' ),
		);
		$body  = '<p>' . sprintf(
			/* translators: 1: app name, 2: host */
			esc_html__( '%1$s (%2$s) wants to connect to your Mizan.', 'mizan' ),
			'<b>' . esc_html( (string) $client['name'] ) . '</b>',
			esc_html( $host )
		) . '</p><p>' . esc_html__( 'It will be able to:', 'mizan' ) . '</p><ul>';
		foreach ( $items as $item ) {
			$body .= '<li>' . esc_html( $item ) . '</li>';
		}
		$body .= '</ul><p class="mz-muted">' . esc_html__( 'It can’t delete anything or change your money, debts, goals, workouts or weigh-ins. You can disconnect it any time from Settings → Mizan · Claude.', 'mizan' ) . '</p>';
		$body .= '<form method="post">' . wp_nonce_field( 'mizan_oauth_' . $p['client_id'], '_wpnonce', true, false );
		foreach ( $p as $key => $value ) {
			$body .= '<input type="hidden" name="' . esc_attr( $key ) . '" value="' . esc_attr( $value ) . '">';
		}
		$body .= '<div class="mz-acts"><button class="mz-btn" name="decision" value="deny">' . esc_html__( 'Deny', 'mizan' ) . '</button><button class="mz-btn mz-primary" name="decision" value="allow">' . esc_html__( 'Allow', 'mizan' ) . '</button></div></form>';
		$body .= '<p class="mz-muted">' . sprintf(
			/* translators: %s: user's display name */
			esc_html__( 'Signed in as %s.', 'mizan' ),
			esc_html( $user->display_name )
		) . '</p>';
		self::page( __( 'Connect Claude to Mizan', 'mizan' ), $body );
	}

	/**
	 * Send the browser back to the client with a code or an error.
	 *
	 * @param array<string, string> $p      Request parameters.
	 * @param array<string, string> $params Query parameters to add.
	 */
	private static function redirect_back( array $p, array $params ): void {
		if ( '' !== $p['state'] ) {
			$params['state'] = $p['state'];
		}
		$params['iss'] = self::issuer();
		$url           = $p['redirect_uri'] . ( str_contains( $p['redirect_uri'], '?' ) ? '&' : '?' ) . http_build_query( $params, '', '&', PHP_QUERY_RFC3986 );
		// phpcs:ignore WordPress.Security.SafeRedirect.wp_redirect_wp_redirect -- the URI was matched against the client's registered list, which only holds Claude's hosts.
		wp_redirect( $url, 302, 'Mizan' );
		exit;
	}

	/**
	 * A small standalone page (consent and errors).
	 *
	 * @param string $title Heading.
	 * @param string $body  Escaped HTML.
	 */
	private static function page( string $title, string $body ): void {
		status_header( 200 );
		header( 'Content-Type: text/html; charset=utf-8' );
		$icon = plugins_url( 'assets/pwa/icon-192.png', MIZAN_FILE );
		?><!DOCTYPE html>
<html <?php language_attributes(); ?>><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title><?php echo esc_html( $title ); ?> · Mizan</title>
<style>
:root{color-scheme:light dark;--bg:#f6f5f2;--card:#fff;--fg:#1c1b19;--muted:#6f6b64;--line:#e4e1da;--acc:#ea580c}
@media (prefers-color-scheme:dark){:root{--bg:#141312;--card:#1d1c1a;--fg:#f1efea;--muted:#a19c93;--line:#302e2a}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--fg);font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
.mz-card{width:min(440px,100%);background:var(--card);border:1px solid var(--line);border-radius:16px;padding:28px}
.mz-logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:17px;margin-bottom:18px}.mz-logo img{width:34px;height:34px;border-radius:9px}
h1{font-size:20px;margin:0 0 12px}ul{padding-left:20px;margin:6px 0 14px}li{margin:4px 0}.mz-muted{color:var(--muted);font-size:13px}
.mz-acts{display:flex;justify-content:flex-end;gap:8px;margin:18px 0 6px}.mz-btn{height:38px;padding:0 16px;border-radius:9px;border:1px solid var(--line);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}
.mz-primary{background:var(--acc);border-color:var(--acc);color:#fff}
</style></head><body><main class="mz-card"><div class="mz-logo"><img src="<?php echo esc_url( $icon ); ?>" alt="">Mizan</div><h1><?php echo esc_html( $title ); ?></h1>
		<?php
		echo $body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts above.
		?>
</main></body></html>
		<?php
	}

	/* ---------- tokens ---------- */

	/**
	 * POST /oauth/token.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public static function token( WP_REST_Request $request ): WP_REST_Response {
		$b     = $request->get_body_params();
		$b     = $b ? $b : (array) $request->get_json_params();
		$grant = (string) ( $b['grant_type'] ?? '' );
		$cid   = (string) ( $b['client_id'] ?? '' );
		if ( ! isset( self::clients()[ $cid ] ) ) {
			return self::error( 'invalid_client', 'Unknown client.', 401 );
		}
		if ( 'authorization_code' === $grant ) {
			$code = (string) ( $b['code'] ?? '' );
			$key  = 'mizan_oc_' . hash( 'sha256', $code );
			$data = '' === $code ? false : get_transient( $key );
			delete_transient( $key ); // One use, whatever happens next.
			if ( ! is_array( $data ) || $data['c'] !== $cid || $data['redirect'] !== (string) ( $b['redirect_uri'] ?? '' ) ) {
				return self::error( 'invalid_grant', 'The code is invalid, used or expired.' );
			}
			$verifier = (string) ( $b['code_verifier'] ?? '' );
			$expected = rtrim( strtr( base64_encode( hash( 'sha256', $verifier, true ) ), '+/', '-_' ), '=' ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- PKCE S256.
			if ( strlen( $verifier ) < 43 || ! hash_equals( (string) $data['challenge'], $expected ) ) {
				return self::error( 'invalid_grant', 'PKCE verification failed.' );
			}
			return self::issue( (int) $data['u'], $cid );
		}
		if ( 'refresh_token' === $grant ) {
			$tokens = self::tokens();
			$hash   = hash( 'sha256', (string) ( $b['refresh_token'] ?? '' ) );
			$row    = $tokens[ $hash ] ?? null;
			if ( ! $row || 'refresh' !== $row['t'] || $row['c'] !== $cid || $row['exp'] < time() ) {
				return self::error( 'invalid_grant', 'The refresh token is invalid or expired.' );
			}
			unset( $tokens[ $hash ] ); // Rotate.
			update_option( self::TOKENS, $tokens, false );
			return self::issue( (int) $row['u'], $cid );
		}
		return self::error( 'unsupported_grant_type', 'Use authorization_code or refresh_token.' );
	}

	/**
	 * Mint an access and a refresh token.
	 *
	 * @param int    $user User id.
	 * @param string $cid  Client id.
	 */
	private static function issue( int $user, string $cid ): WP_REST_Response {
		$access  = bin2hex( random_bytes( 32 ) );
		$refresh = bin2hex( random_bytes( 32 ) );
		$now     = time();
		$tokens  = array_filter( self::tokens(), static fn( $t ) => is_array( $t ) && ( $t['exp'] ?? 0 ) > $now );
		$tokens[ hash( 'sha256', $access ) ]  = array(
			't'   => 'access',
			'u'   => $user,
			'c'   => $cid,
			'exp' => $now + self::ACCESS_TTL,
		);
		$tokens[ hash( 'sha256', $refresh ) ] = array(
			't'   => 'refresh',
			'u'   => $user,
			'c'   => $cid,
			'exp' => $now + self::REFRESH_TTL,
		);
		update_option( self::TOKENS, $tokens, false );
		return self::json(
			array(
				'access_token'  => $access,
				'token_type'    => 'Bearer',
				'expires_in'    => self::ACCESS_TTL,
				'refresh_token' => $refresh,
				'scope'         => self::SCOPE,
			)
		);
	}

	/**
	 * Stored tokens.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private static function tokens(): array {
		$tokens = get_option( self::TOKENS, array() );
		return is_array( $tokens ) ? $tokens : array();
	}

	/**
	 * The user a request's bearer token belongs to, or 0.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public static function user_for( WP_REST_Request $request ): int {
		$header = (string) $request->get_header( 'authorization' );
		if ( '' === $header ) {
			foreach ( array( 'HTTP_AUTHORIZATION', 'REDIRECT_HTTP_AUTHORIZATION' ) as $key ) {
				if ( ! empty( $_SERVER[ $key ] ) ) {
					$header = sanitize_text_field( wp_unslash( (string) $_SERVER[ $key ] ) );
					break;
				}
			}
		}
		if ( ! preg_match( '/^Bearer\s+([A-Fa-f0-9]{64})$/', trim( $header ), $m ) ) {
			return 0;
		}
		$row = self::tokens()[ hash( 'sha256', strtolower( $m[1] ) ) ] ?? null;
		if ( ! $row || 'access' !== $row['t'] || $row['exp'] < time() || ! isset( self::clients()[ $row['c'] ] ) ) {
			return 0;
		}
		$user = (int) $row['u'];
		return user_can( $user, Controller::CAPABILITY ) ? $user : 0;
	}

	/**
	 * Disconnect every connected app.
	 */
	public static function revoke_all(): void {
		delete_option( self::TOKENS );
		delete_option( self::CLIENTS );
	}

	/**
	 * Whether any app holds a live token.
	 */
	public static function connected(): bool {
		$now = time();
		foreach ( self::tokens() as $row ) {
			if ( is_array( $row ) && ( $row['exp'] ?? 0 ) > $now ) {
				return true;
			}
		}
		return false;
	}

	/* ---------- responses ---------- */

	/**
	 * JSON with no-store caching.
	 *
	 * @param array<string, mixed> $data   Body.
	 * @param int                  $status HTTP status.
	 */
	private static function json( array $data, int $status = 200 ): WP_REST_Response {
		$res = new WP_REST_Response( $data, $status );
		$res->header( 'Cache-Control', 'no-store' );
		$res->header( 'Pragma', 'no-cache' );
		return $res;
	}

	/**
	 * OAuth error body.
	 *
	 * @param string $code        Error code.
	 * @param string $description Human description.
	 * @param int    $status      HTTP status.
	 */
	private static function error( string $code, string $description, int $status = 400 ): WP_REST_Response {
		return self::json(
			array(
				'error'             => $code,
				'error_description' => $description,
			),
			$status
		);
	}
}
