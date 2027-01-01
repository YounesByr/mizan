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

		$tasks     = new TaskRepository();
		$task_goal = array(); // New task id => old goal id, pointed at the new goal below.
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
			$tid = $tasks->insert(
				array(
					'title'      => ItemTypes::line( $t['title'] ),
					'notes'      => sanitize_textarea_field( (string) ( $t['notes'] ?? '' ) ),
					'kind'       => in_array( $kind, TaskRepository::KINDS, true ) ? $kind : 'task',
					'status'     => $status,
					'area'       => in_array( $area, TaskRepository::AREAS, true ) ? $area : '',
					'priority'   => in_array( $priority, TaskRepository::PRIORITIES, true ) ? $priority : '',
					'due_date'   => Db::date_in( $t['due'] ?? '' ),
					'checklist'  => (string) wp_json_encode( TaskRepository::checklist_in( $t['checklist'] ?? array() ) ),
					'sort_order' => $tasks->append_order( 'status', $status ),
					'done_at'    => 'done' === $status ? ( is_numeric( $t['doneAt'] ?? null ) && $t['doneAt'] > 0 ? gmdate( 'Y-m-d H:i:s', (int) ( $t['doneAt'] / 1000 ) ) : Db::now() ) : null,
				)
			);
			if ( $tid && (int) ( $t['goalId'] ?? 0 ) > 0 ) {
				$task_goal[ $tid ] = (int) $t['goalId'];
			}
			++$count['tasks'];
		}

		$items = new ItemRepository();
		$ids   = array(); // Old id (from an export) => new id.
		$added = array(); // New id => [ type, cleaned data ].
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
			$clean = ItemTypes::clean( $type, $row );
			$new   = $items->insert(
				array(
					'type'       => $type,
					'data'       => (string) wp_json_encode( $clean ),
					'sort_order' => $items->append_order( 'type', $type ),
				)
			);
			if ( $new ) {
				if ( isset( $row['id'] ) && is_numeric( $row['id'] ) ) {
					$ids[ (int) $row['id'] ] = $new;
				}
				$added[ $new ] = array( $type, $clean );
			}
			++$count['items'];
		}

		// An export links items by id (a session to its day, a set to its
		// exercise, a plan to its meal…). Point those links at the new ids.
		if ( $ids ) {
			foreach ( $added as $new => list( $type, $clean ) ) {
				$linked = self::relink( $type, $clean, $ids );
				if ( $linked !== $clean ) {
					$items->update( $new, array( 'data' => (string) wp_json_encode( $linked ) ) );
				}
			}
		}

		foreach ( $task_goal as $tid => $old ) {
			if ( isset( $ids[ $old ] ) ) {
				$tasks->update( $tid, array( 'goal_id' => $ids[ $old ] ) );
			}
		}

		if ( isset( $data['settings'] ) && is_array( $data['settings'] ) ) {
			Settings::save( $data['settings'] );
		}

		$done[] = $hash;
		update_option( self::DONE_OPTION, array_slice( array_unique( $done ), -20 ), false );
		return self::respond( $count );
	}

	/**
	 * Map the id links of one item through the old => new id table.
	 *
	 * @param string               $type Item type.
	 * @param array<string, mixed> $d    Cleaned fields.
	 * @param array<int, int>      $ids  Old id => new id.
	 * @return array<string, mixed>
	 */
	private static function relink( string $type, array $d, array $ids ): array {
		$map  = static fn ( mixed $old ): int => $ids[ (int) $old ] ?? 0;
		$rows = static function ( mixed $list, string $key ) use ( $map ): array {
			return array_map(
				static function ( mixed $r ) use ( $map, $key ): mixed {
					if ( is_array( $r ) && ! empty( $r[ $key ] ) ) {
						$r[ $key ] = $map( $r[ $key ] );
					}
					return $r;
				},
				(array) $list
			);
		};
		$fields = array(
			'session' => array( 'dayId' ),
			'plan'    => array( 'mealId' ),
			'tx'      => array( 'debtId', 'wishId' ),
			'wish'    => array( 'boughtTx' ),
		);
		foreach ( $fields[ $type ] ?? array() as $f ) {
			if ( ! empty( $d[ $f ] ) ) {
				$d[ $f ] = $map( $d[ $f ] );
			}
		}
		if ( 'session' === $type && isset( $d['sets'] ) ) {
			$d['sets'] = $rows( $d['sets'], 'exId' );
		}
		if ( 'meal' === $type && isset( $d['ingredients'] ) ) {
			$d['ingredients'] = $rows( $d['ingredients'], 'foodId' );
		}
		if ( 'plan' === $type && isset( $d['extras'] ) ) {
			$d['extras'] = $rows( $d['extras'], 'extraId' );
		}
		if ( 'day' === $type && isset( $d['exercises'] ) ) {
			$d['exercises'] = $rows( $d['exercises'], 'exId' );
		}
		return $d;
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
