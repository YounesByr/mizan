<?php
/**
 * Progressive Web App (1.2.0): the web manifest and the service worker, both
 * served under /mizan/ so the worker's scope is the app.
 *
 * The worker caches only the app's static files (scripts, styles, icons,
 * photos) for speed. It never caches the API or the page itself: those carry
 * personal data and a login nonce, so they always come from the server, and
 * offline the app shows a short "you're offline" page instead.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\App;

defined( 'ABSPATH' ) || exit;

/**
 * Serves manifest.webmanifest and sw.js.
 */
final class Pwa {

	/**
	 * Send one of the two files.
	 *
	 * @param string $what 'manifest' or 'sw'.
	 */
	public static function serve( string $what ): void {
		if ( 'manifest' === $what ) {
			header( 'Content-Type: application/manifest+json; charset=utf-8' );
			header( 'Cache-Control: public, max-age=3600' );
			echo wp_json_encode( self::manifest(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT );
			return;
		}
		header( 'Content-Type: application/javascript; charset=utf-8' );
		// Browsers check the worker for updates on each visit; never hold an old one.
		header( 'Cache-Control: no-cache' );
		header( 'Service-Worker-Allowed: ' . wp_parse_url( Route::file_url( '' ), PHP_URL_PATH ) );
		echo self::worker(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- A script built from constants and escaped JSON.
	}

	/**
	 * The web app manifest.
	 *
	 * @return array<string, mixed>
	 */
	private static function manifest(): array {
		$icon = static fn ( string $f ): string => MIZAN_URL . 'assets/pwa/' . $f;
		$path = (string) wp_parse_url( Route::file_url( '' ), PHP_URL_PATH );
		return array(
			'name'             => 'Mizan',
			'short_name'       => 'Mizan',
			'description'      => __( 'Balance: today’s three, health, money, goals and the weekly review.', 'mizan' ),
			'id'               => $path,
			'start_url'        => $path . '#today',
			'scope'            => $path,
			'display'          => 'standalone',
			'orientation'      => 'portrait',
			'background_color' => '#f7f5f2',
			'theme_color'      => '#f7f5f2',
			'icons'            => array(
				array(
					'src'   => $icon( 'icon-192.png' ),
					'sizes' => '192x192',
					'type'  => 'image/png',
				),
				array(
					'src'   => $icon( 'icon-512.png' ),
					'sizes' => '512x512',
					'type'  => 'image/png',
				),
				array(
					'src'     => $icon( 'maskable-512.png' ),
					'sizes'   => '512x512',
					'type'    => 'image/png',
					'purpose' => 'maskable',
				),
			),
			'shortcuts'        => array(
				array(
					'name' => __( 'Today', 'mizan' ),
					'url'  => $path . '#today',
				),
				array(
					'name' => __( 'Health', 'mizan' ),
					'url'  => $path . '#health',
				),
				array(
					'name' => __( 'Money', 'mizan' ),
					'url'  => $path . '#money',
				),
			),
		);
	}

	/**
	 * The service worker script.
	 */
	private static function worker(): string {
		$config = array(
			'cache'   => 'mizan-' . MIZAN_VERSION,
			'static'  => array(
				(string) wp_parse_url( MIZAN_URL, PHP_URL_PATH ),
				(string) wp_parse_url( content_url( 'uploads/' ), PHP_URL_PATH ),
				(string) wp_parse_url( includes_url(), PHP_URL_PATH ),
			),
			'api'     => (string) wp_parse_url( rest_url(), PHP_URL_PATH ),
			'offline' => self::offline_page(),
		);
		$json   = (string) wp_json_encode( $config, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP );
		$script = (string) file_get_contents( MIZAN_PATH . 'assets/pwa/sw.js' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Our own bundled file.
		return 'const MIZAN = ' . $json . ";\n" . $script;
	}

	/**
	 * The page shown when the app is opened without a connection.
	 */
	private static function offline_page(): string {
		return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Mizan · Offline</title>'
			. '<style>html{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 -apple-system,system-ui,sans-serif;background:#f7f5f2;color:#1d1919;text-align:center;padding:24px;box-sizing:border-box}@media(prefers-color-scheme:dark){body{background:#1a1918;color:#f1efec}}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;opacity:.7}button{font:inherit;font-weight:600;padding:10px 18px;border:0;border-radius:10px;background:#ea580c;color:#fff}</style></head>'
			. '<body><div><h1>' . esc_html__( 'You’re offline', 'mizan' ) . '</h1><p>' . esc_html__( 'Mizan needs the internet to load your data. Check your connection, then try again.', 'mizan' ) . '</p><button onclick="location.reload()">' . esc_html__( 'Try again', 'mizan' ) . '</button></div></body></html>';
	}
}
