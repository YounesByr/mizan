<?php
/**
 * Every record that is not a task (see ItemTypes).
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Data;

defined( 'ABSPATH' ) || exit;

/**
 * Table mizan_items: id, type, data (JSON), sort_order, times.
 */
final class ItemRepository extends Repository {

	/**
	 * Table name without prefix.
	 */
	protected function table(): string {
		return 'items';
	}

	/**
	 * Object type.
	 */
	public function type(): string {
		return 'item';
	}

	/**
	 * Column formats for wpdb.
	 *
	 * @return array<string, string>
	 */
	protected function formats(): array {
		return array(
			'type'       => '%s',
			'data'       => '%s',
			'sort_order' => '%d',
			'created_at' => '%s',
			'updated_at' => '%s',
		);
	}

	/**
	 * The stored fields of a row.
	 *
	 * @param array<string, mixed> $row Database row.
	 * @return array<string, mixed>
	 */
	public static function data( array $row ): array {
		$data = json_decode( (string) $row['data'], true );
		return is_array( $data ) ? $data : array();
	}

	/**
	 * API shape: the fields, plus a URL for each image field.
	 *
	 * @param array<string, mixed> $row Database row.
	 * @return array<string, mixed>
	 */
	public function present( array $row ): array {
		$type = (string) $row['type'];
		$out  = array_merge(
			self::data( $row ),
			array(
				'id'        => (int) $row['id'],
				'type'      => $type,
				'order'     => (int) $row['sort_order'],
				'createdAt' => Db::to_ms( $row['created_at'] ),
				'updatedAt' => Db::to_ms( $row['updated_at'] ),
			)
		);
		foreach ( ItemTypes::SCHEMA[ $type ] ?? array() as $field => $kind ) {
			if ( 'media' === $kind ) {
				$id                   = (int) ( $out[ $field ] ?? 0 );
				$url                  = $id ? wp_get_attachment_image_url( $id, 'medium_large' ) : false;
				$out[ $field . 'Url' ] = $url ? $url : '';
			}
		}
		return $out;
	}

	/**
	 * Every item, in order.
	 *
	 * @return list<array<string, mixed>>
	 */
	public function all(): array {
		global $wpdb;
		return self::rows( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM %i ORDER BY sort_order ASC, id ASC', $this->table_name() ), ARRAY_A ) );
	}
}
