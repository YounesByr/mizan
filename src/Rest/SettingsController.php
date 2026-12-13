<?php
/**
 * PATCH /settings.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Rest;

use Mizan\Settings;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Saves the personal settings.
 */
final class SettingsController extends Controller {

	/**
	 * Register the route.
	 */
	public function register_routes(): void {
		$this->route( '/settings', WP_REST_Server::EDITABLE, array( $this, 'update' ) );
	}

	/**
	 * Save and answer every setting.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function update( WP_REST_Request $request ): WP_REST_Response {
		return self::respond( Settings::save( (array) $request->get_json_params() ) );
	}
}
