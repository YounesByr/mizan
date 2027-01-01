<?php
/**
 * One-time move of each goal's "next step" text into a task linked to it.
 *
 * Until 1.15.0 a goal's "Next up" was a line of text and its progress a
 * number typed by hand, so finishing the task on the Board changed nothing
 * on the goal (owner, 2027-01-01). Tasks now carry goal_id. For each goal
 * with a next-step line: a task with the same title is linked to it, or a
 * new task is made in Next; then the line is cleared.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Install;

use Mizan\Data\ItemRepository;
use Mizan\Data\TaskRepository;

defined( 'ABSPATH' ) || exit;

/**
 * Runs once, after the tasks table has its goal_id column.
 */
final class GoalTasks {

	public const DONE_OPTION = 'mizan_goal_tasks_moved';

	/**
	 * Move every next-step line, once.
	 */
	public static function run(): void {
		if ( get_option( self::DONE_OPTION ) ) {
			return;
		}
		$items = new ItemRepository();
		$tasks = new TaskRepository();
		$all   = array_map( array( $tasks, 'present' ), $tasks->all() );
		foreach ( $items->all() as $row ) {
			if ( 'goal' !== ( $row['type'] ?? '' ) ) {
				continue;
			}
			$data = ItemRepository::data( $row );
			$next = trim( (string) ( $data['next'] ?? '' ) );
			if ( '' === $next ) {
				continue;
			}
			$gid   = (int) $row['id'];
			$match = null;
			foreach ( $all as $i => $t ) {
				if ( 0 === (int) $t['goalId'] && 'task' === $t['kind'] && 0 === strcasecmp( trim( $t['title'] ), $next ) ) {
					$match = $i;
					break;
				}
			}
			if ( null !== $match ) {
				$tasks->update( (int) $all[ $match ]['id'], array( 'goal_id' => $gid ) );
				$all[ $match ]['goalId'] = $gid;
			} else {
				$area = (string) ( $data['area'] ?? '' );
				$tasks->insert(
					array(
						'title'      => $next,
						'status'     => 'next',
						'area'       => in_array( $area, TaskRepository::AREAS, true ) ? $area : '',
						'goal_id'    => $gid,
						'sort_order' => $tasks->append_order( 'status', 'next' ),
					)
				);
			}
			$data['next'] = '';
			$items->update( $gid, array( 'data' => (string) wp_json_encode( $data ) ) );
		}
		update_option( self::DONE_OPTION, 1, false );
	}
}
