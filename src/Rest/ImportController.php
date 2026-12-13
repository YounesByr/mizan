<?php
/**
 * POST /import: load content from a file (content.json, or a .zip holding
 * content.json and its photos).
 *
 * Used once, to bring in the starting content prepared with Claude, and
 * later to move data between sites. Every field goes through the same
 * cleaning as the API (ItemTypes, the task columns).
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Rest;

use Mizan\Data\Db;
use Mizan\Data\ItemRepository;
use Mizan\Data\ItemTypes;
use Mizan\Data\TaskRepository;
use Mizan\Settings;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;
use ZipArchive;

defined( 'ABSPATH' ) || exit;

/**
 * Imports tasks, items, settings and photos.
 */
final class ImportController extends Controller {

	/**
	 * Option holding hashes of files already imported.
	 */
	private const DONE_OPTION = 'mizan_imported';

	/**
	 * Register the route.
	 */
	public function register_routes(): void {
		$this->route( '/import', WP_REST_Server::CREATABLE, array( $this, 'import' ) );
	}

	/**
	 * Read the uploaded file and create everything in it.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function import( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$files = $request->get_file_params();
		$file  = $files['file'] ?? null;
		if ( ! is_array( $file ) || empty( $file['tmp_name'] ) || ! is_uploaded_file( (string) $file['tmp_name'] ) ) {
			return new WP_Error( 'mizan_no_file', __( 'Choose the file to import.', 'mizan' ), array( 'status' => 400 ) );
		}
		$path = (string) $file['tmp_name'];
		$hash = (string) md5_file( $path );
		$done = (array) get_option( self::DONE_OPTION, array() );
		if ( in_array( $hash, $done, true ) && ! $request->get_param( 'again' ) ) {
			return new WP_Error( 'mizan_already_imported', __( 'This file was already imported. Importing it again would make copies.', 'mizan' ), array( 'status' => 409 ) );
		}

		$photos = array();
		$json   = '';
		if ( str_ends_with( strtolower( (string) $file['name'] ), '.zip' ) ) {
			if ( ! class_exists( ZipArchive::class ) ) {
				return new WP_Error( 'mizan_no_zip', __( 'This server can’t open .zip files. Import content.json alone.', 'mizan' ), array( 'status' => 400 ) );
			}
			$zip = new ZipArchive();
			if ( true !== $zip->open( $path ) ) {
				return new WP_Error( 'mizan_bad_zip', __( 'That .zip file could not be opened.', 'mizan' ), array( 'status' => 400 ) );
			}
			for ( $i = 0; $i < $zip->numFiles; $i++ ) { // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- ZipArchive property.
				$name = (string) $zip->getNameIndex( $i );
				if ( str_ends_with( $name, '/' ) || str_contains( $name, '__MACOSX' ) ) {
					continue;
				}
				if ( 'content.json' === basename( $name ) ) {
					$json = (string) $zip->getFromIndex( $i );
				} elseif ( preg_match( '/\.(jpe?g|png|webp|gif|avif)$/i', $name ) ) {
					$photos[ basename( $name ) ] = (string) $zip->getFromIndex( $i );
				}
			}
			$zip->close();
		} else {
			$json = (string) file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- The uploaded temp file.
		}

		$data = json_decode( $json, true );
		if ( ! is_array( $data ) ) {
			return new WP_Error( 'mizan_bad_json', __( 'No content.json found, or it is not valid.', 'mizan' ), array( 'status' => 400 ) );
		}

		$count = array(
			'tasks'  => 0,
			'items'  => 0,
			'photos' => 0,
		);

		$tasks = new TaskRepository();
		foreach ( (array) ( $data['tasks'] ?? array() ) as $t ) {
			if ( ! is_array( $t ) || '' === ItemTypes::line( $t['title'] ?? '' ) ) {
				continue;
			}
			$status = in_array( $t['status'] ?? '', TaskRepository::STATUSES, true ) ? (string) $t['status'] : 'inbox';
			if ( 'now' === $status && $tasks->count_in( 'now' ) >= TaskRepository::NOW_LIMIT ) {
				$status = 'next';
			}
			$kind     = (string) ( $t['kind'] ?? '' );
			$area     = (string) ( $t['area'] ?? '' );
			$priority = (string) ( $t['priority'] ?? '' );
			$tasks->insert(
				array(
					'title'      => ItemTypes::line( $t['title'] ),
					'notes'      => sanitize_textarea_field( (string) ( $t['notes'] ?? '' ) ),
					'kind'       => in_array( $kind, TaskRepository::KINDS, true ) ? $kind : 'task',
					'status'     => $status,
					'area'       => in_array( $area, TaskRepository::AREAS, true ) ? $area : '',
					'priority'   => in_array( $priority, TaskRepository::PRIORITIES, true ) ? $priority : '',
					'due_date'   => Db::date_in( $t['due'] ?? '' ),
					'sort_order' => $tasks->append_order( 'status', $status ),
					'done_at'    => 'done' === $status ? Db::now() : null,
				)
			);
			++$count['tasks'];
		}

		$items = new ItemRepository();
		foreach ( (array) ( $data['items'] ?? array() ) as $row ) {
			$type = is_array( $row ) ? (string) ( $row['type'] ?? '' ) : '';
			if ( ! ItemTypes::exists( $type ) ) {
				continue;
			}
			foreach ( ItemTypes::SCHEMA[ $type ] as $field => $kind ) {
				if ( 'media' === $kind && is_string( $row[ $field ] ?? null ) ) {
					$row[ $field ] = $this->photo( $photos, (string) $row[ $field ] );
					$count['photos'] += $row[ $field ] ? 1 : 0;
				}
			}
			$items->insert(
				array(
					'type'       => $type,
					'data'       => (string) wp_json_encode( ItemTypes::clean( $type, $row ) ),
					'sort_order' => $items->append_order( 'type', $type ),
				)
			);
			++$count['items'];
		}

		if ( isset( $data['settings'] ) && is_array( $data['settings'] ) ) {
			Settings::save( $data['settings'] );
		}

		$done[] = $hash;
		update_option( self::DONE_OPTION, array_slice( array_unique( $done ), -20 ), false );
		return self::respond( $count );
	}

	/**
	 * Put a photo from the zip into the media library; answer its id (0 if missing).
	 *
	 * @param array<string, string> $photos File name => bytes.
	 * @param string                $name   File name the item asks for.
	 */
	private function photo( array $photos, string $name ): int {
		$key = basename( $name );
		if ( ! isset( $photos[ $key ] ) ) {
			return 0;
		}
		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';
		$tmp = wp_tempnam( $key );
		if ( ! $tmp ) {
			return 0;
		}
		file_put_contents( $tmp, $photos[ $key ] ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- A temp file for media_handle_sideload.
		$id = media_handle_sideload(
			array(
				'name'     => sanitize_file_name( $key ),
				'tmp_name' => $tmp,
			),
			0
		);
		if ( is_wp_error( $id ) ) {
			wp_delete_file( $tmp );
			return 0;
		}
		return (int) $id;
	}
}
