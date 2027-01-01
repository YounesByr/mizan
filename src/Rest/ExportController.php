<?php
/**
 * GET /export: everything in Mizan as one .zip (content.json + photos), in the
 * shape POST /import reads. Used to move to another site and as a backup.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Rest;

use Mizan\Data\ItemRepository;
use Mizan\Data\ItemTypes;
use Mizan\Data\TaskRepository;
use Mizan\Settings;
use WP_Error;
use WP_REST_Server;
use ZipArchive;

defined( 'ABSPATH' ) || exit;

/**
 * Builds and sends the export file.
 */
final class ExportController extends Controller {

	/**
	 * Register the route.
	 */
	public function register_routes(): void {
		$this->route( '/export', WP_REST_Server::READABLE, array( $this, 'export' ) );
	}

	/**
	 * Send the .zip and stop. Answers an error only when it cannot be built.
	 */
	public function export(): WP_Error {
		if ( ! class_exists( ZipArchive::class ) ) {
			return new WP_Error( 'mizan_no_zip', __( 'This server can’t build .zip files.', 'mizan' ), array( 'status' => 500 ) );
		}
		require_once ABSPATH . 'wp-admin/includes/file.php'; // wp_tempnam() lives here.
		$tmp = wp_tempnam( 'mizan-export' );
		$zip = new ZipArchive();
		if ( ! $tmp || true !== $zip->open( $tmp, ZipArchive::OVERWRITE ) ) {
			return new WP_Error( 'mizan_zip_failed', __( 'The export file could not be created.', 'mizan' ), array( 'status' => 500 ) );
		}

		$tasks = array();
		$task_repo = new TaskRepository();
		foreach ( $task_repo->all() as $row ) {
			$t       = $task_repo->present( $row );
			$tasks[] = array(
				'title'     => $t['title'],
				'notes'     => $t['notes'],
				'kind'      => $t['kind'],
				'status'    => $t['status'],
				'area'      => $t['area'],
				'priority'  => $t['priority'],
				'due'       => $t['due'],
				'doneAt'    => $t['doneAt'],
				'goalId'    => $t['goalId'],
				'checklist' => $t['checklist'],
			);
		}

		$items = array();
		$added = array();
		foreach ( ( new ItemRepository() )->all() as $row ) {
			$type = (string) $row['type'];
			$data = ItemRepository::data( $row );
			$out  = array(
				'id'   => (int) $row['id'],
				'type' => $type,
			);
			foreach ( ItemTypes::SCHEMA[ $type ] ?? array() as $field => $kind ) {
				if ( ! array_key_exists( $field, $data ) ) {
					continue;
				}
				$value = $data[ $field ];
				if ( 'media' === $kind ) {
					$value = $this->photo( $zip, (int) $value, $added );
				}
				$out[ $field ] = $value;
			}
			$items[] = $out;
		}

		$zip->addFromString(
			'content.json',
			(string) wp_json_encode(
				array(
					'version'  => 2,
					'app'      => 'mizan',
					'exported' => gmdate( 'c' ),
					'tasks'    => $tasks,
					'items'    => $items,
					'settings' => Settings::all(),
				),
				JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
			)
		);
		$zip->close();

		nocache_headers();
		header( 'Content-Type: application/zip' );
		header( 'Content-Disposition: attachment; filename="mizan-export-' . gmdate( 'Y-m-d' ) . '.zip"' );
		header( 'Content-Length: ' . (string) filesize( $tmp ) );
		readfile( $tmp ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_readfile -- Streams the temp file we just built.
		wp_delete_file( $tmp );
		exit;
	}

	/**
	 * Add an attachment's original file to the zip; answer its name in the zip.
	 *
	 * @param ZipArchive        $zip   Open archive.
	 * @param int               $id    Attachment id (0 = none).
	 * @param array<int,string> $added Attachments already added, by id.
	 */
	private function photo( ZipArchive $zip, int $id, array &$added ): string {
		if ( ! $id ) {
			return '';
		}
		if ( isset( $added[ $id ] ) ) {
			return $added[ $id ];
		}
		$file = get_attached_file( $id );
		if ( ! $file || ! is_readable( $file ) ) {
			return '';
		}
		// The id keeps names unique: two photos can share a file name.
		$name = 'photos/' . $id . '-' . sanitize_file_name( wp_basename( $file ) );
		$zip->addFile( $file, $name );
		$added[ $id ] = wp_basename( $name );
		return $added[ $id ];
	}
}
