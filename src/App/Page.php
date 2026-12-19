<?php
/**
 * The app document.
 *
 * Adapted from NovaWork\App\Page.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\App;

use Mizan\Rest\Controller;
use WP_REST_Request;

defined( 'ABSPATH' ) || exit;

/**
 * Prints views/app.php with the boot data the front end starts from.
 */
final class Page {

	/**
	 * Render the app, or a short refusal for users who can't use it.
	 */
	public static function render(): void {
		if ( ! current_user_can( Controller::CAPABILITY ) ) {
			wp_die( esc_html__( 'Mizan is a personal app: only an administrator of this site can open it.', 'mizan' ), '', array( 'response' => 403 ) );
		}
		Assets::register();
		wp_add_inline_script( Assets::SCRIPT, 'window.mizan = ' . wp_json_encode( self::boot() ) . ';', 'before' );
		require MIZAN_PATH . 'views/app.php';
	}

	/**
	 * What the front end needs on its first paint: no request before the
	 * first view (the sync payload rides along, as in NovaWork).
	 *
	 * @return array<string, mixed>
	 */
	private static function boot(): array {
		$response = rest_do_request( new WP_REST_Request( 'GET', '/' . Controller::NAMESPACE . '/sync' ) );
		return array(
			'restUrl'  => esc_url_raw( rest_url( Controller::NAMESPACE . '/' ) ),
			'nonce'    => wp_create_nonce( 'wp_rest' ),
			'appUrl'   => esc_url_raw( Route::url() ),
			'adminUrl' => esc_url_raw( admin_url() ),
			'locale'   => str_replace( '_', '-', determine_locale() ),
			'version'  => MIZAN_VERSION,
			'swUrl'    => get_option( 'permalink_structure' ) ? esc_url_raw( Route::file_url( 'sw.js' ) ) : '',
			'loadedAt' => time() * 1000,
			'sync'     => $response->is_error() ? null : $response->get_data(),
		);
	}
}
