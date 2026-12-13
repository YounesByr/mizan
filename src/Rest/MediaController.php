<?php
/**
 * POST /media: upload a photo into the WordPress media library.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Rest;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Photos for the wishlist, meals, exercises and the monthly body photo.
 */
final class MediaController extends Controller {

	/**
	 * Image types accepted.
	 */
	private const MIMES = array(
		'jpg|jpeg|jpe' => 'image/jpeg',
		'png'          => 'image/png',
		'gif'          => 'image/gif',
		'webp'         => 'image/webp',
		'avif'         => 'image/avif',
		'heic'         => 'image/heic',
	);

	/**
	 * Register the route.
	 */
	public function register_routes(): void {
		$this->route( '/media', WP_REST_Server::CREATABLE, array( $this, 'upload' ) );
	}

	/**
	 * Store the file sent as "file" and answer { id, url }.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function upload( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$files = $request->get_file_params();
		if ( empty( $files['file'] ) || ! is_array( $files['file'] ) ) {
			return new WP_Error( 'mizan_no_file', __( 'Choose a photo first.', 'mizan' ), array( 'status' => 400 ) );
		}
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';

		$_FILES['mizan_file'] = $files['file']; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- REST nonce checked by WordPress; media_handle_upload reads $_FILES.
		$id                   = media_handle_upload(
			'mizan_file',
			0,
			array(),
			array(
				'test_form' => false,
				'mimes'     => self::MIMES,
			)
		);
		if ( is_wp_error( $id ) ) {
			return new WP_Error( 'mizan_upload_failed', $id->get_error_message(), array( 'status' => 400 ) );
		}
		$url = wp_get_attachment_image_url( $id, 'medium_large' );
		return self::respond(
			array(
				'id'  => $id,
				'url' => $url ? $url : '',
			),
			201
		);
	}
}
