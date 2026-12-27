<?php
/**
 * The app's address: /mizan.
 *
 * Adapted from NovaWork\App\Route, without the team sign-in page, the
 * installable app and the "workspace only" mode.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\App;

defined( 'ABSPATH' ) || exit;

/**
 * Rewrite rule and render hook for the app page.
 */
final class Route {

	/**
	 * Query var that marks the app request.
	 */
	public const QUERY_VAR = 'mizan';

	/**
	 * Option asking for one rewrite flush on the next init.
	 */
	public const FLUSH_OPTION = 'mizan_flush_rewrite';

	/**
	 * Address of the app (no settings yet).
	 */
	public const SLUG = 'mizan';

	/**
	 * Hook WordPress.
	 */
	public static function register(): void {
		add_action( 'init', array( self::class, 'add_rewrite_rule' ) );
		add_filter( 'query_vars', array( self::class, 'query_vars' ) );
		add_action( 'template_redirect', array( self::class, 'maybe_render' ), 0 );
	}

	/**
	 * /mizan → index.php?mizan=1, flushing once after install.
	 */
	public static function add_rewrite_rule(): void {
		add_rewrite_rule( '^' . self::SLUG . '/?$', 'index.php?' . self::QUERY_VAR . '=1', 'top' );
		// PWA (1.2.0): the service worker must live under /mizan/ to control it.
		add_rewrite_rule( '^' . self::SLUG . '/sw\.js$', 'index.php?' . self::QUERY_VAR . '=sw', 'top' );
		add_rewrite_rule( '^' . self::SLUG . '/manifest\.webmanifest$', 'index.php?' . self::QUERY_VAR . '=manifest', 'top' );
		// Claude connector (1.10.0): OAuth discovery at the site root and the consent page.
		add_rewrite_rule( '^\\.well-known/oauth-authorization-server(/.*)?$', 'index.php?' . self::QUERY_VAR . '=oauth-meta', 'top' );
		add_rewrite_rule( '^\\.well-known/openid-configuration(/.*)?$', 'index.php?' . self::QUERY_VAR . '=oauth-meta', 'top' );
		add_rewrite_rule( '^\\.well-known/oauth-protected-resource(/.*)?$', 'index.php?' . self::QUERY_VAR . '=oauth-resource', 'top' );
		add_rewrite_rule( '^' . self::SLUG . '/oauth/authorize/?$', 'index.php?' . self::QUERY_VAR . '=oauth-authorize', 'top' );
		if ( get_option( self::FLUSH_OPTION ) || '4' !== get_option( 'mizan_rewrite_v' ) ) {
			update_option( 'mizan_rewrite_v', '4', false );
			delete_option( self::FLUSH_OPTION );
			flush_rewrite_rules( false );
		}
	}

	/**
	 * Let WordPress read the query var.
	 *
	 * @param list<string> $vars Public query vars.
	 * @return list<string>
	 */
	public static function query_vars( array $vars ): array {
		$vars[] = self::QUERY_VAR;
		return $vars;
	}

	/**
	 * URL of a file under the app path (sw.js, manifest.webmanifest).
	 *
	 * @param string $file File name.
	 */
	public static function file_url( string $file ): string {
		return home_url( '/' . self::SLUG . '/' . $file );
	}

	/**
	 * The app's URL, with or without pretty permalinks.
	 */
	public static function url(): string {
		if ( get_option( 'permalink_structure' ) ) {
			return home_url( user_trailingslashit( self::SLUG ) );
		}
		return add_query_arg( self::QUERY_VAR, '1', home_url( '/' ) );
	}

	/**
	 * Render the app instead of the theme when /mizan is requested.
	 */
	public static function maybe_render(): void {
		$var = (string) get_query_var( self::QUERY_VAR );
		if ( '' === $var ) {
			return;
		}
		if ( 'sw' === $var || 'manifest' === $var ) {
			Pwa::serve( $var );
			exit;
		}
		if ( 'oauth-meta' === $var || 'oauth-resource' === $var ) {
			\Mizan\Mcp\OAuth::serve_well_known( 'oauth-resource' === $var ? 'resource' : 'meta' );
			exit;
		}
		if ( 'oauth-authorize' === $var ) {
			\Mizan\Mcp\OAuth::authorize();
			exit;
		}
		nocache_headers();
		if ( ! is_user_logged_in() ) {
			auth_redirect();
		}
		switch_to_user_locale( get_current_user_id() );
		Page::render();
		exit;
	}
}
