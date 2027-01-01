<?php
/**
 * Tasks and inbox items.
 *
 * Adapted from NovaWork\Data\TaskRepository: one person, so no assignees,
 * projects become the seven life areas, and an "inbox" status holds what is
 * captured but not yet sorted.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Data;

defined( 'ABSPATH' ) || exit;

/**
 * Table mizan_tasks.
 */
final class TaskRepository extends Repository {

	/**
	 * Where a task lives. "inbox" is unsorted; "now" holds at most three.
	 */
	public const STATUSES = array( 'inbox', 'now', 'next', 'later', 'done' );

	/**
	 * Priorities (NovaWork's, without "urgent").
	 */
	public const PRIORITIES = array( '', 'high', 'medium', 'low' );

	/**
	 * A captured line is a task to do or an idea to think about.
	 */
	public const KINDS = array( 'task', 'idea' );

	/**
	 * The seven life areas ('' = none yet).
	 */
	public const AREAS = array( '', 'work', 'learn', 'health', 'money', 'move', 'home', 'people' );

	/**
	 * How many tasks "Now" (your three) may hold.
	 */
	public const NOW_LIMIT = 3;

	/**
	 * Table name without prefix.
	 */
	protected function table(): string {
		return 'tasks';
	}

	/**
	 * Object type.
	 */
	public function type(): string {
		return 'task';
	}

	/**
	 * Column formats for wpdb.
	 *
	 * @return array<string, string>
	 */
	protected function formats(): array {
		return array(
			'title'      => '%s',
			'notes'      => '%s',
			'kind'       => '%s',
			'status'     => '%s',
			'area'       => '%s',
			'priority'   => '%s',
			'goal_id'    => '%d',
			'checklist'  => '%s',
			'due_date'   => '%s',
			'sort_order' => '%d',
			'done_at'    => '%s',
			'created_at' => '%s',
			'updated_at' => '%s',
		);
	}

	/**
	 * Defaults for new rows.
	 *
	 * @return array<string, mixed>
	 */
	protected function defaults(): array {
		return array(
			'notes'    => '',
			'kind'     => 'task',
			'status'   => 'inbox',
			'area'     => '',
			'priority' => '',
		);
	}

	/**
	 * API shape of a row.
	 *
	 * @param array<string, mixed> $row Database row.
	 * @return array<string, mixed>
	 */
	public function present( array $row ): array {
		return array(
			'id'        => (int) $row['id'],
			'title'     => (string) $row['title'],
			'notes'     => (string) $row['notes'],
			'kind'      => (string) $row['kind'],
			'status'    => (string) $row['status'],
			'area'      => (string) $row['area'],
			'priority'  => (string) $row['priority'],
			// The goal this task moves forward (0 = none). Owner, 2027-01-01.
			'goalId'    => (int) ( $row['goal_id'] ?? 0 ),
			// Subtasks (owner, 2027-01-01): small steps inside the task, each ticked.
			'checklist' => self::checklist_out( $row['checklist'] ?? '' ),
			'due'       => Db::date_out( $row['due_date'] ),
			'order'     => (int) $row['sort_order'],
			'doneAt'    => Db::to_ms( $row['done_at'] ),
			'createdAt' => Db::to_ms( $row['created_at'] ),
			'updatedAt' => Db::to_ms( $row['updated_at'] ),
		);
	}

	/**
	 * Subtasks as stored (JSON) to the API shape.
	 *
	 * @param mixed $json Stored value.
	 * @return list<array{title: string, done: bool}>
	 */
	public static function checklist_out( mixed $json ): array {
		$list = is_string( $json ) && '' !== $json ? json_decode( $json, true ) : array();
		return self::checklist_in( is_array( $list ) ? $list : array() );
	}

	/**
	 * Clean sent subtasks: at most 50, each a title (up to 200) and done.
	 *
	 * @param mixed $list Sent list.
	 * @return list<array{title: string, done: bool}>
	 */
	public static function checklist_in( mixed $list ): array {
		$out = array();
		foreach ( array_slice( (array) $list, 0, 50 ) as $s ) {
			$title = is_array( $s ) ? mb_substr( trim( sanitize_text_field( (string) ( $s['title'] ?? '' ) ) ), 0, 200 ) : '';
			if ( '' !== $title ) {
				$out[] = array(
					'title' => $title,
					'done'  => ! empty( $s['done'] ),
				);
			}
		}
		return $out;
	}

	/**
	 * Every task, in board order.
	 *
	 * @return list<array<string, mixed>>
	 */
	public function all(): array {
		global $wpdb;
		return self::rows( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM %i ORDER BY sort_order ASC, id ASC', $this->table_name() ), ARRAY_A ) );
	}

	/**
	 * How many tasks sit in a status.
	 *
	 * @param string $status One of STATUSES.
	 */
	public function count_in( string $status ): int {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE status = %s', $this->table_name(), $status ) );
	}
}
