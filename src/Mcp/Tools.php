<?php
/**
 * The connector's tools: what Claude may read and change in Mizan.
 *
 * Deliberately small (owner, 2026-12-27): read the day and the week; add
 * tasks, set the day's three, change a task's column. Nothing deletes, and
 * nothing touches money, debts, goals or health logs.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Mcp;

use InvalidArgumentException;
use Mizan\Data\Db;
use Mizan\Data\ItemRepository;
use Mizan\Data\TaskRepository;
use Mizan\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Tool definitions and handlers.
 */
final class Tools {

	private const STATUSES = array( 'inbox', 'now', 'next', 'later', 'done' );
	private const AREAS    = array( 'work', 'learn', 'health', 'money', 'move', 'home', 'people' );

	/**
	 * Tool list for tools/list.
	 *
	 * @return list<array<string, mixed>>
	 */
	public static function definitions(): array {
		$read  = array(
			'readOnlyHint'    => true,
			'destructiveHint' => false,
			'openWorldHint'   => false,
		);
		$write = array(
			'readOnlyHint'    => false,
			'destructiveHint' => false,
			'idempotentHint'  => false,
			'openWorldHint'   => false,
		);
		$area  = array(
			'type'        => 'string',
			'enum'        => self::AREAS,
			'description' => 'Life area: work, learn (learning), health, money, move (immigration), home (housing), people (relationships).',
		);
		return array(
			array(
				'name'        => 'get_today',
				'title'       => 'Today in Mizan',
				'description' => 'Today\'s date, "your three" (the tasks in status now), how many wait in the inbox and in Next, gym sessions finished this week against the weekly goal (minimum 3), and calories planned for today against the target.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => new \stdClass(),
				),
				'annotations' => $read,
			),
			array(
				'name'        => 'list_tasks',
				'title'       => 'List tasks',
				'description' => 'Tasks in one column of the board (inbox, now, next, later, done), in board order. Done tasks come newest first.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'status' => array(
							'type' => 'string',
							'enum' => self::STATUSES,
						),
						'limit'  => array(
							'type'    => 'integer',
							'minimum' => 1,
							'maximum' => 100,
							'default' => 30,
						),
					),
					'required'   => array( 'status' ),
				),
				'annotations' => $read,
			),
			array(
				'name'        => 'add_task',
				'title'       => 'Add a task',
				'description' => 'Add a task. It lands in the inbox unless a status is given. Status now holds at most three tasks.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'title'  => array(
							'type'      => 'string',
							'minLength' => 1,
							'maxLength' => 200,
						),
						'status' => array(
							'type'    => 'string',
							'enum'    => array( 'inbox', 'now', 'next', 'later' ),
							'default' => 'inbox',
						),
						'area'   => $area,
						'notes'  => array( 'type' => 'string' ),
						'due'    => array(
							'type'        => 'string',
							'description' => 'Due date, YYYY-MM-DD.',
						),
					),
					'required'   => array( 'title' ),
				),
				'annotations' => $write,
			),
			array(
				'name'        => 'set_task_status',
				'title'       => 'Move a task',
				'description' => 'Move a task to another column: done marks it finished; now makes it one of your three (at most three).',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'id'     => array( 'type' => 'integer' ),
						'status' => array(
							'type' => 'string',
							'enum' => self::STATUSES,
						),
					),
					'required'   => array( 'id', 'status' ),
				),
				'annotations' => $write,
			),
			array(
				'name'        => 'plan_three',
				'title'       => 'Set your three',
				'description' => 'Set "your three" for the next day, usually in the evening review. Unfinished tasks now in status now go back to Next, then the given tasks (existing ones by id, new ones by title) become the three, in this order: the first is the most important. One to three tasks.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'tasks' => array(
							'type'     => 'array',
							'minItems' => 1,
							'maxItems' => 3,
							'items'    => array(
								'type'       => 'object',
								'properties' => array(
									'id'    => array(
										'type'        => 'integer',
										'description' => 'An existing task.',
									),
									'title' => array(
										'type'        => 'string',
										'description' => 'A new task.',
									),
									'area'  => $area,
								),
							),
						),
					),
					'required'   => array( 'tasks' ),
				),
				'annotations' => $write,
			),
			array(
				'name'        => 'week_summary',
				'title'       => 'Week summary',
				'description' => 'One week (Monday to Sunday) for the weekly review: gym sessions and sets, weigh-ins, tasks finished, money in and out (week and month to date), days with meals planned and their average calories.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'week_start' => array(
							'type'        => 'string',
							'description' => 'Any date in the week, YYYY-MM-DD. Defaults to this week.',
						),
					),
				),
				'annotations' => $read,
			),
		);
	}

	/**
	 * Whether a tool exists.
	 *
	 * @param string $name Tool name.
	 */
	public static function exists( string $name ): bool {
		return in_array( $name, array( 'get_today', 'list_tasks', 'add_task', 'set_task_status', 'plan_three', 'week_summary' ), true );
	}

	/**
	 * Run a tool.
	 *
	 * @param string               $name Tool name.
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 * @throws InvalidArgumentException On bad arguments.
	 */
	public static function call( string $name, array $args ): array {
		switch ( $name ) {
			case 'get_today':
				return self::today();
			case 'list_tasks':
				return self::list_tasks( $args );
			case 'add_task':
				return array( 'task' => self::add_task( $args ) );
			case 'set_task_status':
				return array( 'task' => self::move( (int) ( $args['id'] ?? 0 ), (string) ( $args['status'] ?? '' ) ) );
			case 'plan_three':
				return self::plan_three( $args );
			default:
				return self::week( $args );
		}
	}

	/* ---------- tasks ---------- */

	/**
	 * A task as tools show it.
	 *
	 * @param array<string, mixed> $row Row.
	 * @return array<string, mixed>
	 */
	private static function task( array $row ): array {
		return array(
			'id'     => (int) $row['id'],
			'title'  => (string) $row['title'],
			'status' => (string) $row['status'],
			'area'   => (string) $row['area'],
			'due'    => Db::date_out( $row['due_date'] ),
			'notes'  => (string) $row['notes'],
			'doneOn' => $row['done_at'] ? wp_date( 'Y-m-d', (int) strtotime( $row['done_at'] . ' UTC' ) ) : '',
		);
	}

	/**
	 * Tasks in a column.
	 *
	 * @param string $status Column.
	 * @return list<array<string, mixed>>
	 */
	private static function in( string $status ): array {
		return array_values( array_filter( ( new TaskRepository() )->all(), static fn( $r ) => $r['status'] === $status ) );
	}

	/**
	 * Tool: list_tasks.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 */
	private static function list_tasks( array $args ): array {
		$status = (string) ( $args['status'] ?? '' );
		if ( ! in_array( $status, self::STATUSES, true ) ) {
			throw new InvalidArgumentException( 'status must be one of: ' . implode( ', ', self::STATUSES ) );
		}
		$rows = self::in( $status );
		if ( 'done' === $status ) {
			usort( $rows, static fn( $a, $b ) => strcmp( (string) $b['done_at'], (string) $a['done_at'] ) );
		}
		$limit = max( 1, min( 100, (int) ( $args['limit'] ?? 30 ) ) );
		return array(
			'status' => $status,
			'total'  => count( $rows ),
			'tasks'  => array_map( array( self::class, 'task' ), array_slice( $rows, 0, $limit ) ),
		);
	}

	/**
	 * Tool: add_task.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 */
	private static function add_task( array $args ): array {
		$title  = trim( sanitize_text_field( (string) ( $args['title'] ?? '' ) ) );
		$status = (string) ( $args['status'] ?? 'inbox' );
		$area   = (string) ( $args['area'] ?? '' );
		if ( '' === $title ) {
			throw new InvalidArgumentException( 'A task needs a title.' );
		}
		if ( ! in_array( $status, array( 'inbox', 'now', 'next', 'later' ), true ) ) {
			throw new InvalidArgumentException( 'status must be inbox, now, next or later.' );
		}
		if ( '' !== $area && ! in_array( $area, self::AREAS, true ) ) {
			throw new InvalidArgumentException( 'Unknown area: ' . $area );
		}
		$repo = new TaskRepository();
		self::room_in_now( $status, $repo );
		$id = $repo->insert(
			array(
				'title'      => mb_substr( $title, 0, 200 ),
				'notes'      => sanitize_textarea_field( (string) ( $args['notes'] ?? '' ) ),
				'status'     => $status,
				'area'       => $area,
				'due_date'   => Db::date_in( (string) ( $args['due'] ?? '' ) ),
				'sort_order' => $repo->append_order( 'status', $status ),
			)
		);
		if ( ! $id ) {
			throw new InvalidArgumentException( 'The task was not saved. Try again.' );
		}
		return self::task( (array) $repo->find( $id ) );
	}

	/**
	 * Tool: set_task_status.
	 *
	 * @param int    $id     Task id.
	 * @param string $status Column.
	 * @return array<string, mixed>
	 */
	private static function move( int $id, string $status ): array {
		$repo = new TaskRepository();
		$row  = $repo->find( $id );
		if ( ! $row ) {
			throw new InvalidArgumentException( 'No task with id ' . $id . '.' );
		}
		if ( ! in_array( $status, self::STATUSES, true ) ) {
			throw new InvalidArgumentException( 'status must be one of: ' . implode( ', ', self::STATUSES ) );
		}
		if ( $status !== $row['status'] ) {
			self::room_in_now( $status, $repo );
			$repo->update(
				$id,
				array(
					'status'     => $status,
					'sort_order' => $repo->append_order( 'status', $status ),
					'done_at'    => 'done' === $status ? Db::now() : null,
				)
			);
		}
		return self::task( (array) $repo->find( $id ) );
	}

	/**
	 * Refuse a fourth task in now.
	 *
	 * @param string         $status Target column.
	 * @param TaskRepository $repo   Repository.
	 * @throws InvalidArgumentException When now is full.
	 */
	private static function room_in_now( string $status, TaskRepository $repo ): void {
		if ( 'now' === $status && $repo->count_in( 'now' ) >= TaskRepository::NOW_LIMIT ) {
			throw new InvalidArgumentException( 'Your three is full. Finish a task or move one back to next first, or use plan_three.' );
		}
	}

	/**
	 * Tool: plan_three.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 */
	private static function plan_three( array $args ): array {
		$list = array_values( array_filter( (array) ( $args['tasks'] ?? array() ), 'is_array' ) );
		if ( ! $list || count( $list ) > 3 ) {
			throw new InvalidArgumentException( 'Give one to three tasks.' );
		}
		$repo = new TaskRepository();
		// Check everything first, so a bad entry changes nothing.
		foreach ( $list as $t ) {
			if ( ! empty( $t['id'] ) ) {
				$row = $repo->find( (int) $t['id'] );
				if ( ! $row || 'done' === $row['status'] ) {
					throw new InvalidArgumentException( 'No open task with id ' . (int) $t['id'] . '.' );
				}
			} elseif ( '' === trim( (string) ( $t['title'] ?? '' ) ) ) {
				throw new InvalidArgumentException( 'Each task needs an id or a title.' );
			}
		}
		$keep  = array_map( static fn( $t ) => (int) ( $t['id'] ?? 0 ), $list );
		$moved = array();
		foreach ( self::in( 'now' ) as $row ) {
			if ( ! in_array( (int) $row['id'], $keep, true ) ) {
				$repo->update(
					(int) $row['id'],
					array(
						'status'     => 'next',
						'sort_order' => $repo->append_order( 'status', 'next' ),
					)
				);
				$moved[] = (string) $row['title'];
			}
		}
		$order = 0;
		$three = array();
		foreach ( $list as $t ) {
			++$order;
			if ( ! empty( $t['id'] ) ) {
				$repo->update(
					(int) $t['id'],
					array(
						'status'     => 'now',
						'sort_order' => $order,
						'done_at'    => null,
					)
				);
				$three[] = self::task( (array) $repo->find( (int) $t['id'] ) );
			} else {
				$area = (string) ( $t['area'] ?? '' );
				$id   = $repo->insert(
					array(
						'title'      => mb_substr( trim( sanitize_text_field( (string) $t['title'] ) ), 0, 200 ),
						'status'     => 'now',
						'area'       => in_array( $area, self::AREAS, true ) ? $area : '',
						'sort_order' => $order,
					)
				);
				$three[] = self::task( (array) $repo->find( $id ) );
			}
		}
		return array(
			'three'         => $three,
			'movedToNext'   => $moved,
		);
	}

	/* ---------- items ---------- */

	/**
	 * Items of one type, presented.
	 *
	 * @param string $type Item type.
	 * @return list<array<string, mixed>>
	 */
	private static function items( string $type ): array {
		static $all = null;
		if ( null === $all ) {
			$repo = new ItemRepository();
			$all  = array_map( array( $repo, 'present' ), $repo->all() );
		}
		return array_values( array_filter( $all, static fn( $i ) => $i['type'] === $type ) );
	}

	/**
	 * Monday of the week holding a date.
	 *
	 * @param string $date Y-m-d.
	 */
	private static function monday( string $date ): string {
		$t = (int) strtotime( $date . ' 12:00 UTC' );
		return gmdate( 'Y-m-d', $t - ( ( (int) gmdate( 'N', $t ) - 1 ) * DAY_IN_SECONDS ) );
	}

	/**
	 * A date plus days.
	 *
	 * @param string $date Y-m-d.
	 * @param int    $days Days to add.
	 */
	private static function plus( string $date, int $days ): string {
		return gmdate( 'Y-m-d', (int) strtotime( $date . ' 12:00 UTC' ) + $days * DAY_IN_SECONDS );
	}

	/**
	 * Finished gym sessions between two dates (inclusive).
	 *
	 * @param string $from Y-m-d.
	 * @param string $to   Y-m-d.
	 * @return list<array<string, mixed>>
	 */
	private static function sessions( string $from, string $to ): array {
		return array_values(
			array_filter(
				self::items( 'session' ),
				static fn( $s ) => ! empty( $s['finished'] ) && ( $s['date'] ?? '' ) >= $from && ( $s['date'] ?? '' ) <= $to
			)
		);
	}

	/**
	 * Training days in the program (the weekly goal).
	 */
	private static function gym_goal(): int {
		$days = self::items( 'day' );
		$n    = count( array_filter( $days, static fn( $d ) => empty( $d['rest'] ) ) );
		return $n ? $n : 3;
	}

	/**
	 * Nutrition of what you eat of a meal (its portion of the recipe).
	 *
	 * @param array<string, mixed> $meal Meal item.
	 */
	private static function meal_kcal( array $meal ): float {
		$sum = 0.0;
		foreach ( (array) ( $meal['ingredients'] ?? array() ) as $g ) {
			$sum += (float) ( $g['kcal'] ?? 0 );
		}
		$makes = max( 1.0, (float) ( $meal['makes'] ?? 1 ) ?: 1.0 );
		$eat   = max( 0.0, (float) ( $meal['eat'] ?? 1 ) ?: 1.0 );
		return $sum * min( $eat, $makes ) / $makes;
	}

	/**
	 * Planned calories per date.
	 *
	 * @return array<string, float>
	 */
	private static function kcal_by_day(): array {
		$meals = array();
		foreach ( self::items( 'meal' ) as $m ) {
			$meals[ (int) $m['id'] ] = $m;
		}
		$out = array();
		foreach ( self::items( 'plan' ) as $p ) {
			$m = $meals[ (int) ( $p['mealId'] ?? 0 ) ] ?? null;
			if ( $m && ! empty( $p['date'] ) ) {
				$out[ $p['date'] ] = ( $out[ $p['date'] ] ?? 0 ) + self::meal_kcal( $m );
			}
		}
		return $out;
	}

	/**
	 * Tool: get_today.
	 *
	 * @return array<string, mixed>
	 */
	private static function today(): array {
		$today = wp_date( 'Y-m-d' );
		$mon   = self::monday( $today );
		$kcal  = self::kcal_by_day();
		return array(
			'date'      => $today,
			'weekday'   => wp_date( 'l' ),
			'yourThree' => array_map( array( self::class, 'task' ), self::in( 'now' ) ),
			'inbox'     => count( self::in( 'inbox' ) ),
			'next'      => count( self::in( 'next' ) ),
			'gym'       => array(
				'weekStart'        => $mon,
				'sessionsThisWeek' => count( self::sessions( $mon, self::plus( $mon, 6 ) ) ),
				'goal'             => self::gym_goal(),
				'minimum'          => 3,
			),
			'calories'  => array(
				'plannedToday' => (int) round( $kcal[ $today ] ?? 0 ),
				'target'       => (int) Settings::all()['kcal'],
			),
		);
	}

	/**
	 * Tool: week_summary.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 */
	private static function week( array $args ): array {
		$asked = (string) ( $args['week_start'] ?? '' );
		$mon   = self::monday( Db::is_date( $asked ) ? $asked : wp_date( 'Y-m-d' ) );
		$sun   = self::plus( $mon, 6 );

		$sessions = array_map(
			static function ( $s ) {
				$sets = array_filter( (array) ( $s['sets'] ?? array() ), static fn( $x ) => is_array( $x ) && ! empty( $x['done'] ) && empty( $x['warm'] ) );
				return array(
					'date'     => (string) $s['date'],
					'name'     => (string) ( $s['name'] ?? '' ),
					'setsDone' => count( $sets ),
					'minutes'  => ! empty( $s['started'] ) && ! empty( $s['finished'] ) ? (int) round( ( (int) $s['finished'] - (int) $s['started'] ) / 60000 ) : null,
				);
			},
			self::sessions( $mon, $sun )
		);

		$weights = array_values(
			array_map(
				static fn( $w ) => array(
					'date' => (string) $w['date'],
					'kg'   => (float) $w['kg'],
				),
				array_filter( self::items( 'weight' ), static fn( $w ) => ( $w['date'] ?? '' ) >= $mon && ( $w['date'] ?? '' ) <= $sun )
			)
		);

		$done = array_values(
			array_filter(
				array_map( array( self::class, 'task' ), self::in( 'done' ) ),
				static fn( $t ) => $t['doneOn'] >= $mon && $t['doneOn'] <= $sun
			)
		);

		$month = substr( $sun, 0, 7 );
		$money = array(
			'weekIn'         => 0.0,
			'weekOut'        => 0.0,
			'monthToDateIn'  => 0.0,
			'monthToDateOut' => 0.0,
			'daysLogged'     => 0,
		);
		$days  = array();
		foreach ( self::items( 'tx' ) as $tx ) {
			$d   = (string) ( $tx['date'] ?? '' );
			$amt = (float) ( $tx['amount'] ?? 0 );
			$in  = 'in' === ( $tx['dir'] ?? '' );
			if ( $d >= $mon && $d <= $sun ) {
				$money[ $in ? 'weekIn' : 'weekOut' ] += $amt;
				$days[ $d ]                           = true;
			}
			if ( str_starts_with( $d, $month ) && $d <= $sun ) {
				$money[ $in ? 'monthToDateIn' : 'monthToDateOut' ] += $amt;
			}
		}
		$money['daysLogged'] = count( $days );

		$kcal    = array_filter( self::kcal_by_day(), static fn( $v, $d ) => $d >= $mon && $d <= $sun, ARRAY_FILTER_USE_BOTH );
		$planned = count( $kcal );

		return array(
			'weekStart'     => $mon,
			'weekEnd'       => $sun,
			'gym'           => array(
				'sessions' => $sessions,
				'count'    => count( $sessions ),
				'goal'     => self::gym_goal(),
				'minimum'  => 3,
			),
			'weighIns'      => $weights,
			'tasksFinished' => array_map( static fn( $t ) => array_intersect_key( $t, array_flip( array( 'id', 'title', 'area', 'doneOn' ) ) ), $done ),
			'yourThreeNow'  => array_map( static fn( $t ) => $t['title'], array_map( array( self::class, 'task' ), self::in( 'now' ) ) ),
			'inbox'         => count( self::in( 'inbox' ) ),
			'money'         => array_map( static fn( $v ) => is_float( $v ) ? round( $v, 2 ) : $v, $money ),
			'meals'         => array(
				'daysPlanned' => $planned,
				'avgKcal'     => $planned ? (int) round( array_sum( $kcal ) / $planned ) : 0,
				'target'      => (int) Settings::all()['kcal'],
			),
		);
	}
}
