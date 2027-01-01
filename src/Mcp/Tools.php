<?php
/**
 * The connector's tools: what Claude may read and change in Mizan.
 *
 * Deliberately small (owner, 2026-12-27): read the day and the week; add
 * tasks, set the day's three, change a task's column; add meals to the
 * library and put them in the week plan (1.11.0). Nothing deletes, and
 * nothing touches money, debts, goals or workout and weight logs.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Mcp;

use InvalidArgumentException;
use Mizan\Data\Db;
use Mizan\Data\ItemRepository;
use Mizan\Data\ItemTypes;
use Mizan\Data\TaskRepository;
use Mizan\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Tool definitions and handlers.
 */
final class Tools {

	/** Food categories (the Foods filter). */
	private const FOOD_CATS = array( 'fruit', 'vegetable', 'grain', 'protein', 'dairy', 'nuts', 'fat', 'sweet', 'drink', 'spice', 'other' );

	/**
	 * Every item, presented; read once per request and dropped after each write.
	 *
	 * @var list<array<string, mixed>>|null
	 */
	private static ?array $all = null;

	private const STATUSES = array( 'inbox', 'now', 'next', 'later', 'done' );
	private const AREAS    = array( 'work', 'learn', 'health', 'money', 'move', 'home', 'people' );
	private const SLOTS    = array( 'breakfast', 'lunch', 'snack', 'dinner' );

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
						'status'   => array(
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
				'description' => 'Add a task. It lands in the inbox unless a status is given. Status now holds at most three tasks. goal_id links it to a goal (see list_goals): the goal\'s progress and Next up follow its tasks.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'title'    => array(
							'type'      => 'string',
							'minLength' => 1,
							'maxLength' => 200,
						),
						'status' => array(
							'type'    => 'string',
							'enum'    => array( 'inbox', 'now', 'next', 'later' ),
							'default' => 'inbox',
						),
						'area'    => $area,
						'notes'   => array( 'type' => 'string' ),
						'due'     => array(
							'type'        => 'string',
							'description' => 'Due date, YYYY-MM-DD.',
						),
						'goal_id'  => array(
							'type'        => 'integer',
							'description' => 'The goal this task moves forward; its area is used when none is given.',
						),
						'subtasks' => array(
							'type'        => 'array',
							'maxItems'    => 50,
							'items'       => array( 'type' => 'string' ),
							'description' => 'Small steps inside the task, in order.',
						),
					),
					'required'   => array( 'title' ),
				),
				'annotations' => $write,
			),
			array(
				'name'        => 'list_goals',
				'title'       => 'List goals',
				'description' => 'His goals by area, each with its progress (done / all of its tasks, or the number he typed when it has none), its next open task, and its tasks.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'area' => $area,
					),
				),
				'annotations' => $read,
			),
			array(
				'name'        => 'check_habit',
				'title'       => 'Tick a habit',
				'description' => 'Mark a habit done (or not done, with done: false) for today or one of the six days before. Habits are in get_today: each has doneToday, thisWeek against minPerWeek, and its streak. Only what he tells you he did.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'habit_id' => array( 'type' => 'integer' ),
						'date'     => array(
							'type'        => 'string',
							'description' => 'YYYY-MM-DD; today when left out.',
						),
						'done'     => array(
							'type'    => 'boolean',
							'default' => true,
						),
					),
					'required'   => array( 'habit_id' ),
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
						'id'       => array( 'type' => 'integer' ),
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
				'name'        => 'list_meals',
				'title'       => 'List meals',
				'description' => 'Meals in the library (id, name, category, calories, protein, carbs, fat and fiber of what is eaten), and his Foods list (ingredients, toppings and drinks; nutrition per 100 g or ml), to avoid duplicates or to plan the week.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'category' => array(
							'type' => 'string',
							'enum' => self::SLOTS,
						),
					),
				),
				'annotations' => $read,
			),
			array(
				'name'        => 'add_meal',
				'title'       => 'Add a meal',
				'description' => 'Add a meal to the library (Health > Meals > My meals library). Ingredients are the whole recipe, each with its amount and its own calories, protein, carbs, fat and fiber in grams. makes = portions the recipe gives, eat = portions eaten; nutrition counts only what is eaten. The owner adds the photo himself. Never invent a meal: add only what he gave you.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'name'        => array(
							'type'      => 'string',
							'minLength' => 1,
							'maxLength' => 120,
						),
						'category'    => array(
							'type' => 'string',
							'enum' => self::SLOTS,
						),
						'video'       => array(
							'type'        => 'string',
							'description' => 'https link to the recipe video.',
						),
						'how_to_make' => array(
							'type'        => 'string',
							'description' => 'Short numbered steps.',
						),
						'ingredients' => array(
							'type'     => 'array',
							'minItems' => 1,
							'maxItems' => 40,
							'items'    => array(
								'type'       => 'object',
								'description' => 'Either a food from his Foods list (food_id + grams; the nutrition is worked out from it), or a one-off ingredient with its own name, amount and values. Prefer the Foods list: add a missing food with add_extra first.',
								'properties'  => array(
									'food_id' => array( 'type' => 'integer' ),
									'grams'   => array(
										'type'        => 'number',
										'description' => 'Grams (ml for drinks) of that food in the whole recipe.',
									),
									'name'    => array( 'type' => 'string' ),
									'amount'  => array(
										'type'        => 'string',
										'description' => 'e.g. 80 g, 2 large, 1 tbsp.',
									),
									'kcal'    => array( 'type' => 'number' ),
									'protein' => array( 'type' => 'number' ),
									'carbs'   => array( 'type' => 'number' ),
									'fat'     => array( 'type' => 'number' ),
									'fiber'   => array( 'type' => 'number' ),
								),
							),
						),
						'makes'       => array(
							'type'    => 'number',
							'minimum' => 1,
							'default' => 1,
						),
						'eat'         => array(
							'type'    => 'number',
							'minimum' => 0.5,
							'default' => 1,
						),
					),
					'required'   => array( 'name', 'category', 'ingredients' ),
				),
				'annotations' => $write,
			),
			array(
				'name'        => 'meal_plan',
				'title'       => 'Meal plan of a week',
				'description' => 'A week of planned meals (Monday to Sunday): each day\'s slots with the meal, portions eaten, extras in grams and their calories, protein, carbs, fat and fiber, the day\'s total, and his daily targets. Use it to check the week against the targets before changing portions or extras with plan_meal.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'week_of' => array(
							'type'        => 'string',
							'description' => 'Any day of the week wanted, YYYY-MM-DD; this week when left out.',
						),
					),
				),
				'annotations' => $read,
			),
			array(
				'name'        => 'get_meal',
				'title'       => 'Read a meal',
				'description' => 'One meal in full: its ingredients (food_id and grams when from his Foods list, else its own values), portions, how to make it and the video. Read it before update_meal.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'meal_id' => array( 'type' => 'integer' ),
					),
					'required'   => array( 'meal_id' ),
				),
				'annotations' => $read,
			),
			array(
				'name'        => 'update_meal',
				'title'       => 'Change a meal',
				'description' => 'Change a meal of the library: only the fields given change. ingredients, when given, replace the whole list (read it first with get_meal and send it back with your changes). Only changes he asked for; never invent an ingredient or amount.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'meal_id'     => array( 'type' => 'integer' ),
						'name'        => array(
							'type'      => 'string',
							'minLength' => 1,
							'maxLength' => 120,
						),
						'category'    => array(
							'type' => 'string',
							'enum' => self::SLOTS,
						),
						'video'       => array(
							'type'        => 'string',
							'description' => 'https link to the recipe video.',
						),
						'how_to_make' => array(
							'type'        => 'string',
							'description' => 'Short numbered steps.',
						),
						'ingredients' => array(
							'type'     => 'array',
							'maxItems' => 40,
							'items'    => array(
								'type'       => 'object',
								'description' => 'Either a food from his Foods list (food_id + grams; the nutrition is worked out from it), or a one-off ingredient with its own name, amount and values. Prefer the Foods list: add a missing food with add_extra first.',
								'properties'  => array(
									'food_id' => array( 'type' => 'integer' ),
									'grams'   => array(
										'type'        => 'number',
										'description' => 'Grams (ml for drinks) of that food in the whole recipe.',
									),
									'name'    => array( 'type' => 'string' ),
									'amount'  => array(
										'type'        => 'string',
										'description' => 'e.g. 80 g, 2 large, 1 tbsp.',
									),
									'kcal'    => array( 'type' => 'number' ),
									'protein' => array( 'type' => 'number' ),
									'carbs'   => array( 'type' => 'number' ),
									'fat'     => array( 'type' => 'number' ),
									'fiber'   => array( 'type' => 'number' ),
								),
							),
						),
						'makes'       => array(
							'type'    => 'number',
							'minimum' => 1,
							'default' => 1,
						),
						'eat'         => array(
							'type'    => 'number',
							'minimum' => 0.5,
							'default' => 1,
						),
					),
					'required'   => array( 'meal_id' ),
				),
				'annotations' => $write,
			),
			array(
				'name'        => 'add_extra',
				'title'       => 'Add a food',
				'description' => 'Add a food to his Foods list: an ingredient, topping or drink (oats, eggs, peanut butter, banana, coffee with milk). Recipes take their ingredients from this list, and planned meals their extras. Weighed in grams (ml for drinks); nutrition per 100 g or 100 ml, as on the label. usual = the amount he usually uses (one egg = 50). Check list_meals first so you do not add it twice. Never invent one: add only what he gave you.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'name'    => array(
							'type'      => 'string',
							'minLength' => 1,
							'maxLength' => 120,
						),
						'brand'   => array( 'type' => 'string' ),
						'cat'     => array(
							'type' => 'string',
							'enum' => self::FOOD_CATS,
						),
						'unit'    => array(
							'type'    => 'string',
							'enum'    => array( 'g', 'ml' ),
							'default' => 'g',
						),
						'usual'   => array(
							'type'        => 'number',
							'description' => 'Usual amount in grams (or ml), e.g. 15.',
						),
						'kcal'    => array(
							'type'        => 'number',
							'description' => 'Per 100 g (or 100 ml); protein, carbs, fat and fiber too, in grams.',
						),
						'protein' => array( 'type' => 'number' ),
						'carbs'   => array( 'type' => 'number' ),
						'fat'     => array( 'type' => 'number' ),
						'fiber'   => array( 'type' => 'number' ),
					),
					'required'   => array( 'name', 'kcal', 'protein', 'carbs', 'fat' ),
				),
				'annotations' => $write,
			),
			array(
				'name'        => 'update_food',
				'title'       => 'Update a food',
				'description' => 'Change a food of his Foods list: fill in or correct its nutrition per 100 g (or 100 ml), its category, unit, usual amount, brand or name. Only the fields given change. Meals that use the food are worked out again. Use values he gave you, from the label, or standard reference values for a plain food (say which).',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'food_id' => array( 'type' => 'integer' ),
						'name'    => array(
							'type'      => 'string',
							'minLength' => 1,
							'maxLength' => 120,
						),
						'brand'   => array( 'type' => 'string' ),
						'cat'     => array(
							'type' => 'string',
							'enum' => self::FOOD_CATS,
						),
						'unit'    => array(
							'type' => 'string',
							'enum' => array( 'g', 'ml' ),
						),
						'usual'   => array( 'type' => 'number' ),
						'kcal'    => array( 'type' => 'number' ),
						'protein' => array( 'type' => 'number' ),
						'carbs'   => array( 'type' => 'number' ),
						'fat'     => array( 'type' => 'number' ),
						'fiber'   => array( 'type' => 'number' ),
					),
					'required'   => array( 'food_id' ),
				),
				'annotations' => $write,
			),
			array(
				'name'        => 'plan_meal',
				'title'       => 'Put a meal in the week plan',
				'description' => 'Put a library meal in one slot of one day (Health > Meals > Week). A meal already in that slot is replaced. Optional: portions eaten that day (default: the meal\'s own) and extras with the amount of each in grams (ml for drinks); extras given replace that slot\'s extras, and an empty list removes them.',
				'inputSchema' => array(
					'type'       => 'object',
					'properties' => array(
						'meal_id' => array( 'type' => 'integer' ),
						'date'    => array(
							'type'        => 'string',
							'description' => 'YYYY-MM-DD.',
						),
						'slot'     => array(
							'type' => 'string',
							'enum' => self::SLOTS,
						),
						'portions' => array(
							'type'        => 'number',
							'minimum'     => 0.5,
							'description' => 'Portions eaten that day; leave out to use the meal\'s own.',
						),
						'extras'   => array(
							'type'     => 'array',
							'maxItems' => 20,
							'items'    => array(
								'type'       => 'object',
								'properties' => array(
									'extra_id' => array( 'type' => 'integer' ),
									'amount'   => array(
										'type'        => 'number',
										'minimum'     => 1,
										'description' => 'Grams (ml for drinks). Leave out for his usual amount.',
									),
								),
								'required'   => array( 'extra_id' ),
							),
						),
					),
					'required'   => array( 'meal_id', 'date', 'slot' ),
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
		return in_array( $name, array( 'get_today', 'list_tasks', 'add_task', 'list_goals', 'check_habit', 'set_task_status', 'plan_three', 'week_summary', 'list_meals', 'meal_plan', 'get_meal', 'add_meal', 'update_meal', 'add_extra', 'update_food', 'plan_meal' ), true );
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
			case 'check_habit':
				return array( 'habit' => self::check_habit( $args ) );
			case 'list_goals':
				return self::list_goals( (string) ( $args['area'] ?? '' ) );
			case 'add_task':
				return array( 'task' => self::add_task( $args ) );
			case 'set_task_status':
				return array( 'task' => self::move( (int) ( $args['id'] ?? 0 ), (string) ( $args['status'] ?? '' ) ) );
			case 'plan_three':
				return self::plan_three( $args );
			case 'list_meals':
				return self::list_meals( $args );
			case 'add_meal':
				return array( 'meal' => self::add_meal( $args ) );
			case 'add_extra':
				return array( 'extra' => self::add_extra( $args ) );
			case 'meal_plan':
				return self::meal_plan( (string) ( $args['week_of'] ?? '' ) );
			case 'get_meal':
				return array( 'meal' => self::get_meal( (int) ( $args['meal_id'] ?? 0 ) ) );
			case 'update_meal':
				return array( 'meal' => self::update_meal( $args ) );
			case 'update_food':
				return array( 'food' => self::update_food( $args ) );
			case 'plan_meal':
				return self::plan_meal( $args );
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
			'id'       => (int) $row['id'],
			'title'    => (string) $row['title'],
			'status'   => (string) $row['status'],
			'area'     => (string) $row['area'],
			'due'      => Db::date_out( $row['due_date'] ),
			'notes'    => (string) $row['notes'],
			'goalId'   => (int) ( $row['goal_id'] ?? 0 ),
			'subtasks' => TaskRepository::checklist_out( $row['checklist'] ?? '' ),
			'doneOn'   => $row['done_at'] ? wp_date( 'Y-m-d', (int) strtotime( $row['done_at'] . ' UTC' ) ) : '',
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
		$goal = (int) ( $args['goal_id'] ?? 0 );
		if ( $goal ) {
			$g = ( new ItemRepository() )->find( $goal );
			if ( ! $g || 'goal' !== ( $g['type'] ?? '' ) ) {
				throw new InvalidArgumentException( 'No goal with id ' . $goal . '. Use list_goals.' );
			}
			if ( '' === $area ) {
				$area = (string) ( ItemRepository::data( $g )['area'] ?? '' );
			}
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
				'goal_id'    => $goal,
				'checklist'  => (string) wp_json_encode( TaskRepository::checklist_in( array_map( static fn( $t ) => array( 'title' => (string) $t ), (array) ( $args['subtasks'] ?? array() ) ) ) ),
				'sort_order' => $repo->append_order( 'status', $status ),
			)
		);
		if ( ! $id ) {
			throw new InvalidArgumentException( 'The task was not saved. Try again.' );
		}
		return self::task( (array) $repo->find( $id ) );
	}

	/**
	 * Tool: list_goals.
	 *
	 * @param string $area Area, or '' for all.
	 * @return array<string, mixed>
	 */
	private static function list_goals( string $area ): array {
		$order = array(
			'now'   => 0,
			'next'  => 1,
			'later' => 2,
			'inbox' => 3,
		);
		$tasks = array_values( array_filter( ( new TaskRepository() )->all(), static fn( $r ) => (int) ( $r['goal_id'] ?? 0 ) > 0 && 'idea' !== $r['kind'] ) );
		$out   = array();
		foreach ( self::items( 'goal' ) as $g ) {
			if ( '' !== $area && ( $g['area'] ?? '' ) !== $area ) {
				continue;
			}
			$mine = array_values( array_filter( $tasks, static fn( $t ) => (int) $t['goal_id'] === (int) $g['id'] ) );
			$done = count( array_filter( $mine, static fn( $t ) => 'done' === $t['status'] ) );
			$open = array_values( array_filter( $mine, static fn( $t ) => 'done' !== $t['status'] ) );
			usort( $open, static fn( $a, $b ) => ( $order[ $a['status'] ] ?? 9 ) <=> ( $order[ $b['status'] ] ?? 9 ) ?: (int) $a['sort_order'] <=> (int) $b['sort_order'] );
			$out[] = array(
				'id'       => (int) $g['id'],
				'area'     => (string) ( $g['area'] ?? '' ),
				'title'    => (string) ( $g['title'] ?? '' ),
				'horizon'  => (string) ( $g['horizon'] ?? '' ),
				'progress' => $mine ? (int) round( $done / count( $mine ) * 100 ) : (int) ( $g['progress'] ?? 0 ),
				'next'     => $open ? (string) $open[0]['title'] : ( $mine ? '' : (string) ( $g['next'] ?? '' ) ),
				'habits'   => array_map(
					static fn( $h ) => self::habit( $h, wp_date( 'Y-m-d' ) ),
					array_values( array_filter( self::habits(), static fn( $h ) => (int) ( $h['goalId'] ?? 0 ) === (int) $g['id'] ) )
				),
				'tasks'    => array_map(
					static fn( $t ) => array(
						'id'     => (int) $t['id'],
						'title'  => (string) $t['title'],
						'status' => (string) $t['status'],
					),
					$mine
				),
			);
		}
		return array(
			'total' => count( $out ),
			'goals' => $out,
		);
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


	/* ---------- meals ---------- */

	/**
	 * A meal as tools show it.
	 *
	 * @param array<string, mixed> $m Meal item.
	 * @return array<string, mixed>
	 */
	private static function meal( array $m ): array {
		$f   = self::portion( $m );
		$sum = array_fill_keys( self::MACROS, 0.0 );
		foreach ( (array) ( $m['ingredients'] ?? array() ) as $g ) {
			foreach ( self::MACROS as $k ) {
				$sum[ $k ] += (float) ( $g[ $k ] ?? 0 ) * $f;
			}
		}
		return array(
			'id'          => (int) $m['id'],
			'name'        => (string) ( $m['name'] ?? '' ),
			'category'    => (string) ( $m['cat'] ?? '' ),
			'kcal'        => (int) round( $sum['kcal'] ),
			'protein'     => round( $sum['protein'], 1 ),
			'carbs'       => round( $sum['carbs'], 1 ),
			'fat'         => round( $sum['fat'], 1 ),
			'fiber'       => round( $sum['fiber'], 1 ),
			'makes'       => (float) ( $m['makes'] ?? 1 ),
			'eat'         => (float) ( $m['eat'] ?? 1 ),
			'ingredients' => count( (array) ( $m['ingredients'] ?? array() ) ),
			'hasPhoto'    => ! empty( $m['img'] ),
		);
	}

	/**
	 * Share of the recipe eaten.
	 *
	 * @param array<string, mixed> $m Meal item.
	 */
	private static function portion( array $m ): float {
		$makes = max( 1.0, (float) ( $m['makes'] ?? 1 ) );
		$eat   = (float) ( $m['eat'] ?? 1 );
		$eat   = $eat > 0 ? $eat : 1.0;
		return $eat / $makes;
	}

	/**
	 * An extra as tools show it.
	 *
	 * @param array<string, mixed> $x Extra item.
	 * @return array<string, mixed>
	 */
	private static function extra( array $x ): array {
		return array(
			'id'      => (int) $x['id'],
			'name'    => (string) ( $x['name'] ?? '' ),
			'brand'   => (string) ( $x['brand'] ?? '' ),
			'cat'     => (string) ( $x['cat'] ?? '' ),
			'unit'    => (string) ( $x['unit'] ?? 'g' ),
			'per'     => (float) ( $x['per'] ?? 0 ),
			'usual'   => (float) ( $x['usual'] ?? 0 ),
			'kcal'    => round( (float) ( $x['kcal'] ?? 0 ), 1 ),
			'protein' => round( (float) ( $x['protein'] ?? 0 ), 1 ),
			'carbs'   => round( (float) ( $x['carbs'] ?? 0 ), 1 ),
			'fat'     => round( (float) ( $x['fat'] ?? 0 ), 1 ),
			'fiber'   => round( (float) ( $x['fiber'] ?? 0 ), 1 ),
		);
	}

	/**
	 * Tool: list_meals.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 */
	private static function list_meals( array $args ): array {
		$cat   = (string) ( $args['category'] ?? '' );
		$meals = array_values( array_filter( self::items( 'meal' ), static fn( $m ) => '' === $cat || ( $m['cat'] ?? '' ) === $cat ) );
		return array(
			'total'  => count( $meals ),
			'meals'  => array_map( array( self::class, 'meal' ), $meals ),
			'foods'  => array_map( array( self::class, 'extra' ), self::items( 'extra' ) ),
		);
	}

	/**
	 * Tool: add_meal.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 */
	private static function add_meal( array $args ): array {
		$name = trim( sanitize_text_field( (string) ( $args['name'] ?? '' ) ) );
		$cat  = (string) ( $args['category'] ?? '' );
		$ings = array_values( array_filter( (array) ( $args['ingredients'] ?? array() ), 'is_array' ) );
		if ( '' === $name ) {
			throw new InvalidArgumentException( 'A meal needs a name.' );
		}
		if ( ! in_array( $cat, self::SLOTS, true ) ) {
			throw new InvalidArgumentException( 'category must be breakfast, lunch, snack or dinner.' );
		}
		if ( ! $ings ) {
			throw new InvalidArgumentException( 'Give at least one ingredient.' );
		}
		$ings  = self::ingredients( $ings );
		$video = (string) ( $args['video'] ?? '' );
		$data  = ItemTypes::clean(
			'meal',
			array(
				'name'        => $name,
				'cat'         => $cat,
				'video'       => $video,
				'notes'       => (string) ( $args['how_to_make'] ?? '' ),
				'ingredients' => $ings,
				'makes'       => max( 1, (float) ( $args['makes'] ?? 1 ) ),
				'eat'         => max( 0.5, (float) ( $args['eat'] ?? 1 ) ),
			)
		);
		$repo = new ItemRepository();
		$id   = $repo->insert(
			array(
				'type'       => 'meal',
				'data'       => (string) wp_json_encode( $data ),
				'sort_order' => $repo->append_order( 'type', 'meal' ),
			)
		);
		self::$all = null;
		if ( ! $id ) {
			throw new InvalidArgumentException( 'The meal was not saved. Try again.' );
		}
		return self::meal( $repo->present( (array) $repo->find( $id ) ) );
	}

	/**
	 * Sent ingredients, with those from the Foods list worked out.
	 *
	 * @param list<array<string, mixed>> $ings Sent rows.
	 * @return list<array<string, mixed>>
	 * @throws InvalidArgumentException On an unknown food or no grams.
	 */
	private static function ingredients( array $ings ): array {
		$foods = array();
		foreach ( self::items( 'extra' ) as $x ) {
			$foods[ (int) $x['id'] ] = $x;
		}
		foreach ( $ings as $i => $g ) {
			$fid = (int) ( $g['food_id'] ?? $g['foodId'] ?? 0 );
			if ( ! $fid ) {
				if ( '' === trim( (string) ( $g['name'] ?? '' ) ) ) {
					throw new InvalidArgumentException( 'Each ingredient needs a food_id from his Foods list, or its own name.' );
				}
				continue;
			}
			if ( ! isset( $foods[ $fid ] ) || (float) ( $foods[ $fid ]['per'] ?? 0 ) <= 0 ) {
				throw new InvalidArgumentException( 'No food with id ' . $fid . ' in his Foods list. Use list_meals, or add_extra.' );
			}
			$grams = (float) ( $g['grams'] ?? 0 );
			if ( $grams <= 0 ) {
				throw new InvalidArgumentException( 'Give the grams of ' . (string) $foods[ $fid ]['name'] . '.' );
			}
			$ings[ $i ] = self::from_food( $foods[ $fid ], $grams );
		}
		return array_values( $ings );
	}

	/**
	 * Tool: get_meal.
	 *
	 * @param int $id Meal id.
	 * @return array<string, mixed>
	 * @throws InvalidArgumentException On an unknown meal.
	 */
	private static function get_meal( int $id ): array {
		$m = null;
		foreach ( self::items( 'meal' ) as $x ) {
			if ( (int) $x['id'] === $id ) {
				$m = $x;
			}
		}
		if ( ! $m ) {
			throw new InvalidArgumentException( 'No meal with id ' . $id . '. Use list_meals.' );
		}
		return array_merge(
			self::meal( $m ),
			array(
				'video'       => (string) ( $m['video'] ?? '' ),
				'how_to_make' => (string) ( $m['notes'] ?? '' ),
				'ingredients' => array_map(
					static fn( $g ) => (int) ( $g['foodId'] ?? 0 )
						? array(
							'food_id' => (int) $g['foodId'],
							'grams'   => (float) ( $g['grams'] ?? 0 ),
							'name'    => (string) ( $g['name'] ?? '' ),
							'kcal'    => (float) ( $g['kcal'] ?? 0 ),
						)
						: array(
							'name'    => (string) ( $g['name'] ?? '' ),
							'amount'  => (string) ( $g['amount'] ?? '' ),
							'kcal'    => (float) ( $g['kcal'] ?? 0 ),
							'protein' => (float) ( $g['protein'] ?? 0 ),
							'carbs'   => (float) ( $g['carbs'] ?? 0 ),
							'fat'     => (float) ( $g['fat'] ?? 0 ),
							'fiber'   => (float) ( $g['fiber'] ?? 0 ),
						),
					(array) ( $m['ingredients'] ?? array() )
				),
			)
		);
	}

	/**
	 * Tool: update_meal.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 * @throws InvalidArgumentException On bad arguments.
	 */
	private static function update_meal( array $args ): array {
		$id   = (int) ( $args['meal_id'] ?? 0 );
		$repo = new ItemRepository();
		$row  = $id ? $repo->find( $id ) : null;
		if ( ! $row || 'meal' !== ( $row['type'] ?? '' ) ) {
			throw new InvalidArgumentException( 'No meal with id ' . $id . '. Use list_meals.' );
		}
		$sent = array();
		if ( isset( $args['name'] ) ) {
			$sent['name'] = trim( sanitize_text_field( (string) $args['name'] ) );
			if ( '' === $sent['name'] ) {
				throw new InvalidArgumentException( 'A meal needs a name.' );
			}
		}
		if ( isset( $args['category'] ) ) {
			if ( ! in_array( $args['category'], self::SLOTS, true ) ) {
				throw new InvalidArgumentException( 'category must be breakfast, lunch, snack or dinner.' );
			}
			$sent['cat'] = (string) $args['category'];
		}
		if ( isset( $args['video'] ) ) {
			$sent['video'] = (string) $args['video'];
		}
		if ( isset( $args['how_to_make'] ) ) {
			$sent['notes'] = (string) $args['how_to_make'];
		}
		if ( isset( $args['makes'] ) ) {
			$sent['makes'] = max( 1, (float) $args['makes'] );
		}
		if ( isset( $args['eat'] ) ) {
			$sent['eat'] = max( 0.5, (float) $args['eat'] );
		}
		if ( isset( $args['ingredients'] ) ) {
			$ings = array_values( array_filter( (array) $args['ingredients'], 'is_array' ) );
			if ( ! $ings ) {
				throw new InvalidArgumentException( 'Give at least one ingredient.' );
			}
			$sent['ingredients'] = self::ingredients( $ings );
		}
		if ( ! $sent ) {
			throw new InvalidArgumentException( 'Nothing to change.' );
		}
		$data = array_merge( ItemRepository::data( $row ), ItemTypes::clean( 'meal', $sent ) );
		$repo->update( $id, array( 'data' => (string) wp_json_encode( $data ) ) );
		self::$all = null;
		return self::get_meal( $id );
	}

	/**
	 * An ingredient row from a food of the Foods list and its weight.
	 *
	 * @param array<string, mixed> $food  Food (extra) item.
	 * @param float                $grams Grams (or ml).
	 * @return array<string, mixed>
	 */
	private static function from_food( array $food, float $grams ): array {
		$f   = $grams / max( 1.0, (float) ( $food['per'] ?? 100 ) );
		$row = array(
			'foodId' => (int) $food['id'],
			'grams'  => $grams,
			'name'   => (string) ( $food['name'] ?? '' ),
			'amount' => rtrim( rtrim( number_format( $grams, 1, '.', '' ), '0' ), '.' ) . ' ' . ( 'ml' === ( $food['unit'] ?? 'g' ) ? 'ml' : 'g' ),
		);
		foreach ( array( 'kcal', 'protein', 'carbs', 'fat', 'fiber' ) as $k ) {
			$row[ $k ] = round( (float) ( $food[ $k ] ?? 0 ) * $f, 1 );
		}
		return $row;
	}

	/**
	 * Tool: update_food.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 * @throws InvalidArgumentException On bad arguments.
	 */
	private static function update_food( array $args ): array {
		$id   = (int) ( $args['food_id'] ?? 0 );
		$repo = new ItemRepository();
		$row  = $id ? $repo->find( $id ) : null;
		if ( ! $row || 'extra' !== ( $row['type'] ?? '' ) ) {
			throw new InvalidArgumentException( 'No food with id ' . $id . '. Use list_meals.' );
		}
		$keys  = array( 'name', 'brand', 'cat', 'unit', 'usual', 'kcal', 'protein', 'carbs', 'fat', 'fiber' );
		$given = array_intersect_key( $args, array_flip( $keys ) );
		if ( isset( $given['name'] ) && '' === trim( (string) $given['name'] ) ) {
			throw new InvalidArgumentException( 'A food needs a name.' );
		}
		$data = array_merge( $repo->data( $row ), ItemTypes::clean( 'extra', $given ), array( 'per' => 100 ) );
		$repo->update( $id, array( 'data' => (string) wp_json_encode( $data ) ) );
		self::$all = null;
		$food = $repo->present( (array) $repo->find( $id ) );
		// Meals keep a copy of each ingredient's values: write them again.
		foreach ( self::items( 'meal' ) as $m ) {
			$ings    = (array) ( $m['ingredients'] ?? array() );
			$changed = false;
			foreach ( $ings as $i => $g ) {
				if ( (int) ( $g['foodId'] ?? 0 ) === $id ) {
					$ings[ $i ] = self::from_food( $food, (float) ( $g['grams'] ?? 0 ) );
					$changed    = true;
				}
			}
			if ( $changed ) {
				$mrow = $repo->find( (int) $m['id'] );
				$repo->update( (int) $m['id'], array( 'data' => (string) wp_json_encode( array_merge( $repo->data( (array) $mrow ), array( 'ingredients' => ItemTypes::clean( 'meal', array( 'ingredients' => $ings ) )['ingredients'] ) ) ) ) );
			}
		}
		self::$all = null;
		return self::extra( $food );
	}

	/**
	 * Tool: add_extra.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 * @throws InvalidArgumentException On bad arguments.
	 */
	private static function add_extra( array $args ): array {
		$name = trim( sanitize_text_field( (string) ( $args['name'] ?? '' ) ) );
		if ( '' === $name ) {
			throw new InvalidArgumentException( 'An extra needs a name.' );
		}
		foreach ( self::items( 'extra' ) as $x ) {
			if ( 0 === strcasecmp( (string) ( $x['name'] ?? '' ), $name ) ) {
				throw new InvalidArgumentException( 'An extra named ' . $name . ' already exists (id ' . (int) $x['id'] . ').' );
			}
		}
		$data = ItemTypes::clean(
			'extra',
			array_merge(
				$args,
				array(
					'name' => $name,
					'per'  => 100,
				)
			)
		);
		$repo = new ItemRepository();
		$id   = $repo->insert(
			array(
				'type'       => 'extra',
				'data'       => (string) wp_json_encode( $data ),
				'sort_order' => $repo->append_order( 'type', 'extra' ),
			)
		);
		self::$all = null;
		if ( ! $id ) {
			throw new InvalidArgumentException( 'The extra was not saved. Try again.' );
		}
		return self::extra( $repo->present( (array) $repo->find( $id ) ) );
	}

	/**
	 * Tool: plan_meal.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 */
	private static function plan_meal( array $args ): array {
		$mid  = (int) ( $args['meal_id'] ?? 0 );
		$date = (string) ( $args['date'] ?? '' );
		$slot = (string) ( $args['slot'] ?? '' );
		$meal = null;
		foreach ( self::items( 'meal' ) as $m ) {
			if ( (int) $m['id'] === $mid ) {
				$meal = $m;
			}
		}
		if ( ! $meal ) {
			throw new InvalidArgumentException( 'No meal with id ' . $mid . '. Use list_meals.' );
		}
		if ( ! Db::is_date( $date ) ) {
			throw new InvalidArgumentException( 'date must be YYYY-MM-DD.' );
		}
		if ( ! in_array( $slot, self::SLOTS, true ) ) {
			throw new InvalidArgumentException( 'slot must be breakfast, lunch, snack or dinner.' );
		}
		$repo     = new ItemRepository();
		$existing = null;
		foreach ( self::items( 'plan' ) as $p ) {
			if ( ( $p['date'] ?? '' ) === $date && ( $p['slot'] ?? '' ) === $slot ) {
				$existing = $p;
			}
		}
		$data = array(
			'date'   => $date,
			'slot'   => $slot,
			'mealId' => $mid,
		);
		if ( isset( $args['portions'] ) ) {
			$data['eat'] = max( 0.5, (float) $args['portions'] );
		} elseif ( ! $existing || (int) ( $existing['mealId'] ?? 0 ) !== $mid ) {
			$data['eat'] = 0;
		}
		if ( isset( $args['extras'] ) ) {
			$known = array();
			foreach ( self::items( 'extra' ) as $x ) {
				$known[ (int) $x['id'] ] = $x;
			}
			$rows = array();
			foreach ( (array) $args['extras'] as $r ) {
				$xid = (int) ( is_array( $r ) ? ( $r['extra_id'] ?? 0 ) : 0 );
				if ( ! isset( $known[ $xid ] ) ) {
					throw new InvalidArgumentException( 'No extra with id ' . $xid . '. Use list_meals, or add_extra.' );
				}
				$x   = $known[ $xid ];
				$amt = (float) ( $r['amount'] ?? $r['qty'] ?? 0 );
				if ( $amt <= 0 ) {
					$amt = (float) ( $x['per'] ?? 0 ) > 0 ? ( (float) ( $x['usual'] ?? 0 ) ?: 0.0 ) : 1.0;
				}
				if ( $amt <= 0 ) {
					throw new InvalidArgumentException( 'Give the amount of ' . (string) ( $x['name'] ?? 'the extra' ) . ' in ' . (string) ( $x['unit'] ?? 'g' ) . '.' );
				}
				$rows[] = array(
					'extraId' => $xid,
					'qty'     => $amt,
				);
			}
			$data['extras'] = $rows;
		}
		$data = ItemTypes::clean( 'plan', $data );
		if ( $existing ) {
			$repo->update( (int) $existing['id'], array( 'data' => (string) wp_json_encode( array_merge( ItemRepository::data( (array) $repo->find( (int) $existing['id'] ) ), $data ) ) ) );
		} else {
			$repo->insert(
				array(
					'type'       => 'plan',
					'data'       => (string) wp_json_encode( $data ),
					'sort_order' => $repo->append_order( 'type', 'plan' ),
				)
			);
		}
		self::$all = null;
		return array(
			'date'     => $date,
			'slot'     => $slot,
			'meal'     => (string) ( $meal['name'] ?? '' ),
			'replaced' => (bool) $existing,
			'kcal'     => (int) round( self::plan_kcal( array_merge( (array) $existing, $data ), array( $mid => $meal ) ) ),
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
		if ( null === self::$all ) {
			$repo      = new ItemRepository();
			self::$all = array_map( array( $repo, 'present' ), $repo->all() );
		}
		return array_values( array_filter( self::$all, static fn( $i ) => $i['type'] === $type ) );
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

	/** The five values every meal, food and target carries. */
	private const MACROS = array( 'kcal', 'protein', 'carbs', 'fat', 'fiber' );

	/**
	 * Calories of one planned slot (see plan_macros).
	 *
	 * @param array<string, mixed>             $plan  Plan item.
	 * @param array<int, array<string, mixed>> $meals Meals by id.
	 */
	private static function plan_kcal( array $plan, array $meals ): float {
		return self::plan_macros( $plan, $meals )['kcal'];
	}

	/**
	 * Nutrition of one planned slot: the portions eaten that day (the meal's
	 * own when the plan sets none) plus its extras.
	 *
	 * @param array<string, mixed>             $plan  Plan item.
	 * @param array<int, array<string, mixed>> $meals Meals by id.
	 * @return array<string, float>
	 */
	private static function plan_macros( array $plan, array $meals ): array {
		$out  = array_fill_keys( self::MACROS, 0.0 );
		$meal = $meals[ (int) ( $plan['mealId'] ?? 0 ) ] ?? null;
		if ( ! $meal ) {
			return $out;
		}
		$eat = (float) ( $plan['eat'] ?? 0 );
		$f   = self::portion( $eat > 0 ? array_merge( $meal, array( 'eat' => $eat ) ) : $meal );
		foreach ( (array) ( $meal['ingredients'] ?? array() ) as $g ) {
			foreach ( self::MACROS as $k ) {
				$out[ $k ] += (float) ( $g[ $k ] ?? 0 ) * $f;
			}
		}
		$extra = array();
		foreach ( self::items( 'extra' ) as $x ) {
			$extra[ (int) $x['id'] ] = $x;
		}
		foreach ( (array) ( $plan['extras'] ?? array() ) as $r ) {
			$x = $extra[ (int) ( $r['extraId'] ?? 0 ) ] ?? null;
			if ( ! $x ) {
				continue;
			}
			// Per gram (per 100 g on the label), or per serving for a 1.12.0 extra.
			$per = (float) ( $x['per'] ?? 0 );
			$q   = (float) ( $r['qty'] ?? 0 ) / ( $per > 0 ? $per : 1.0 );
			foreach ( self::MACROS as $k ) {
				$out[ $k ] += (float) ( $x[ $k ] ?? 0 ) * $q;
			}
		}
		return $out;
	}

	/**
	 * Daily targets from the settings.
	 *
	 * @return array<string, int>
	 */
	private static function targets(): array {
		$all = Settings::all();
		$out = array();
		foreach ( self::MACROS as $k ) {
			$out[ $k ] = (int) ( $all[ $k ] ?? 0 );
		}
		return $out;
	}

	/**
	 * Rounded values (kcal whole, grams to one decimal).
	 *
	 * @param array<string, float> $v Values.
	 * @return array<string, float|int>
	 */
	private static function rounded( array $v ): array {
		$out = array();
		foreach ( self::MACROS as $k ) {
			$out[ $k ] = 'kcal' === $k ? (int) round( $v[ $k ] ?? 0 ) : round( (float) ( $v[ $k ] ?? 0 ), 1 );
		}
		return $out;
	}

	/**
	 * Tool: meal_plan. A week of planned meals, each day against the targets.
	 *
	 * @param string $start Any day of the week wanted (Y-m-d), today when empty.
	 * @return array<string, mixed>
	 */
	private static function meal_plan( string $start ): array {
		$mon   = self::monday( Db::is_date( $start ) ? $start : wp_date( 'Y-m-d' ) );
		$meals = array();
		foreach ( self::items( 'meal' ) as $m ) {
			$meals[ (int) $m['id'] ] = $m;
		}
		$foods = array();
		foreach ( self::items( 'extra' ) as $x ) {
			$foods[ (int) $x['id'] ] = $x;
		}
		$plans = self::items( 'plan' );
		$days  = array();
		for ( $i = 0; $i < 7; $i++ ) {
			$date  = self::plus( $mon, $i );
			$total = array_fill_keys( self::MACROS, 0.0 );
			$slots = array();
			foreach ( self::SLOTS as $slot ) {
				foreach ( $plans as $p ) {
					if ( ( $p['date'] ?? '' ) !== $date || ( $p['slot'] ?? '' ) !== $slot || ! isset( $meals[ (int) ( $p['mealId'] ?? 0 ) ] ) ) {
						continue;
					}
					$m = $meals[ (int) $p['mealId'] ];
					$v = self::plan_macros( $p, $meals );
					foreach ( self::MACROS as $k ) {
						$total[ $k ] += $v[ $k ];
					}
					$slots[] = array(
						'slot'     => $slot,
						'meal_id'  => (int) $m['id'],
						'meal'     => (string) ( $m['name'] ?? '' ),
						'portions' => (float) ( $p['eat'] ?? 0 ) > 0 ? (float) $p['eat'] : (float) ( $m['eat'] ?? 1 ),
						'extras'   => array_values(
							array_filter(
								array_map(
									static fn( $r ) => isset( $foods[ (int) ( $r['extraId'] ?? 0 ) ] ) ? array(
										'food_id' => (int) $r['extraId'],
										'name'    => (string) ( $foods[ (int) $r['extraId'] ]['name'] ?? '' ),
										'amount'  => (float) ( $r['qty'] ?? 0 ),
									) : null,
									(array) ( $p['extras'] ?? array() )
								)
							)
						),
						'values'   => self::rounded( $v ),
					);
				}
			}
			$days[] = array(
				'date'    => $date,
				'weekday' => gmdate( 'l', (int) strtotime( $date . ' 12:00 UTC' ) ),
				'slots'   => $slots,
				'total'   => self::rounded( $total ),
			);
		}
		return array(
			'weekStart' => $mon,
			'targets'   => self::targets(),
			'days'      => $days,
		);
	}

	/**
	 * Planned nutrition of one date.
	 *
	 * @param string $date Y-m-d.
	 * @return array<string, float>
	 */
	private static function day_macros( string $date ): array {
		$meals = array();
		foreach ( self::items( 'meal' ) as $m ) {
			$meals[ (int) $m['id'] ] = $m;
		}
		$out = array_fill_keys( self::MACROS, 0.0 );
		foreach ( self::items( 'plan' ) as $p ) {
			if ( ( $p['date'] ?? '' ) === $date ) {
				foreach ( self::plan_macros( $p, $meals ) as $k => $v ) {
					$out[ $k ] += $v;
				}
			}
		}
		return $out;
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
			if ( isset( $meals[ (int) ( $p['mealId'] ?? 0 ) ] ) && ! empty( $p['date'] ) ) {
				$out[ $p['date'] ] = ( $out[ $p['date'] ] ?? 0 ) + self::plan_kcal( $p, $meals );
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
			'nutrition' => array(
				'plannedToday' => self::rounded( self::day_macros( $today ) ),
				'targets'      => self::targets(),
			),
			'habits'    => array_map( static fn( $h ) => self::habit( $h, $today ), self::habits() ),
		);
	}

	/**
	 * Habits that are not paused.
	 *
	 * @return list<array<string, mixed>>
	 */
	private static function habits(): array {
		return array_values( array_filter( self::items( 'habit' ), static fn( $h ) => empty( $h['paused'] ) ) );
	}

	/**
	 * A habit as tools show it: done today, this week against its minimum, streak.
	 *
	 * @param array<string, mixed> $h     Habit item.
	 * @param string               $today Y-m-d.
	 * @return array<string, mixed>
	 */
	private static function habit( array $h, string $today ): array {
		$dates = array_flip( (array) ( $h['dates'] ?? array() ) );
		$mon   = self::monday( $today );
		$week  = 0;
		for ( $i = 0; $i < 7; $i++ ) {
			$week += isset( $dates[ self::plus( $mon, $i ) ] ) ? 1 : 0;
		}
		$day    = isset( $dates[ $today ] ) ? $today : self::plus( $today, -1 );
		$streak = 0;
		while ( isset( $dates[ $day ] ) ) {
			++$streak;
			$day = self::plus( $day, -1 );
		}
		return array(
			'id'         => (int) $h['id'],
			'title'      => (string) ( $h['title'] ?? '' ),
			'goalId'     => (int) ( $h['goalId'] ?? 0 ),
			'doneToday'  => isset( $dates[ $today ] ),
			'thisWeek'   => $week,
			'minPerWeek' => max( 1, min( 7, (int) ( $h['min'] ?? 7 ) ?: 7 ) ),
			'streak'     => $streak,
		);
	}

	/**
	 * Tool: check_habit.
	 *
	 * @param array<string, mixed> $args Arguments.
	 * @return array<string, mixed>
	 * @throws InvalidArgumentException On bad arguments.
	 */
	private static function check_habit( array $args ): array {
		$id    = (int) ( $args['habit_id'] ?? 0 );
		$today = wp_date( 'Y-m-d' );
		$date  = (string) ( $args['date'] ?? $today );
		$repo  = new ItemRepository();
		$row   = $id ? $repo->find( $id ) : null;
		if ( ! $row || 'habit' !== ( $row['type'] ?? '' ) ) {
			throw new InvalidArgumentException( 'No habit with id ' . $id . '. Use get_today.' );
		}
		if ( ! Db::is_date( $date ) || $date > $today || $date < self::plus( $today, -6 ) ) {
			throw new InvalidArgumentException( 'date must be today or one of the six days before, YYYY-MM-DD.' );
		}
		$data  = ItemRepository::data( $row );
		$dates = (array) ( $data['dates'] ?? array() );
		$dates = false === ( $args['done'] ?? true ) ? array_values( array_diff( $dates, array( $date ) ) ) : array_merge( $dates, array( $date ) );
		$data  = array_merge( $data, ItemTypes::clean( 'habit', array( 'dates' => $dates ) ) );
		$repo->update( $id, array( 'data' => (string) wp_json_encode( $data ) ) );
		self::$all = null;
		return self::habit( $repo->present( (array) $repo->find( $id ) ), $today );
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
