<?php
/**
 * The kinds of records Mizan keeps besides tasks, and their fields.
 *
 * Each record is a row in mizan_items with its fields in a JSON column. This
 * class is the single place that says which fields a type has and how each
 * is cleaned, so nothing unknown or unsanitized is ever stored.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Data;

defined( 'ABSPATH' ) || exit;

/**
 * Field schema per item type.
 *
 * Field kinds: line (one line of text), text (several lines), num (a number),
 * int, bool, date (Y-m-d), month (Y-m), url, media (an attachment id),
 * enum:a|b|c, lines (a list of lines), sets (workout sets), plan (program
 * exercises), ingredients (meal ingredients), addons (extras on a planned
 * meal), suggestions (review).
 */
final class ItemTypes {

	/**
	 * Fields of every type.
	 */
	public const SCHEMA = array(
		// Health.
		'exercise' => array(
			'name'    => 'line',
			'muscles' => 'lines',
			'img'     => 'media',
			'notes'   => 'text',
			'unit'    => 'enum:kg|lb',
		),
		'day'      => array(
			'name'      => 'line',
			'rest'      => 'bool',
			'exercises' => 'plan',
		),
		'session'  => array(
			'date'     => 'date',
			'dayId'    => 'int',
			'name'     => 'line',
			'started'  => 'int',
			'finished' => 'int',
			'sets'     => 'sets',
		),
		'weight'   => array(
			'date' => 'date',
			'kg'   => 'num',
		),
		'photo'    => array(
			'month' => 'month',
			'img'   => 'media',
			'date'  => 'date',
		),
		'meal'     => array(
			'name'        => 'line',
			'cat'         => 'enum:breakfast|lunch|snack|dinner',
			'img'         => 'media',
			'video'       => 'url',
			'ingredients' => 'ingredients',
			'notes'       => 'text',
			// Portions (owner, 2026-12-26): the recipe makes `makes` portions and
			// you eat `eat` of them; nutrition counts only what you eat.
			'makes'       => 'num',
			'eat'         => 'num',
		),
		// Extras (owner, 2026-12-28): toppings and drinks added to a meal on
		// the day (peanut butter, banana, coffee with milk), weighed in grams
		// (or ml). Nutrition is per `per` units, 100 as on a label; `usual` is
		// the amount put on when ticked. An extra with no `per` (1.12.0) counts
		// servings of `amount` instead.
		// Since 1.13.0 these are the Foods list (owner, 2026-12-29): one list
		// for recipe ingredients and day extras. The type stays `extra`: it is
		// the stored identifier.
		'extra'    => array(
			'name'    => 'line',
			'brand'   => 'line',
			'cat'     => 'enum:fruit|vegetable|grain|protein|dairy|nuts|fat|sweet|drink|spice|other',
			'img'     => 'media',
			'unit'    => 'enum:g|ml',
			'per'     => 'num',
			'usual'   => 'num',
			'amount'  => 'line',
			'kcal'    => 'num',
			'protein' => 'num',
			'carbs'   => 'num',
			'fat'     => 'num',
			'fiber'   => 'num',
		),
		'plan'     => array(
			'date'   => 'date',
			'slot'   => 'enum:breakfast|lunch|snack|dinner',
			'mealId' => 'int',
			// What you eat that day: portions (0 = the meal's own `eat`) and extras.
			'eat'    => 'num',
			'extras' => 'addons',
		),
		// Money.
		'tx'       => array(
			'date'   => 'date',
			'dir'    => 'enum:in|out',
			'amount' => 'num',
			'label'  => 'line',
			'cat'    => 'line',
			'debtId' => 'int',
			'wishId' => 'int',
		),
		'debt'     => array(
			'name'  => 'line',
			'total' => 'num',
			'note'  => 'line',
		),
		'recur'    => array(
			'name'   => 'line',
			'amount' => 'num',
			'every'  => 'enum:month|quarter|year',
			'due'    => 'date',
			'ends'   => 'date',
			'cat'    => 'enum:subscription|bills|sport|food|transport|insurance|other',
			'img'    => 'media',
		),
		'grocery'  => array(
			'name' => 'line',
			'qty'  => 'line',
			'done' => 'bool',
		),
		'wish'     => array(
			'name'       => 'line',
			'cat'        => 'enum:setup|clothes|shoes|sport|kitchen|accessories|care|home|transport|other',
			'img'        => 'media',
			'when'       => 'enum:soon|later',
			'price'      => 'line',
			'link'       => 'url',
			'note'       => 'text',
			'boughtOn'   => 'date',
			'boughtPaid' => 'num',
			'boughtTx'   => 'int',
		),
		// Goals and decisions.
		'goal'     => array(
			'area'     => 'enum:work|learn|health|money|move|home|people',
			'title'    => 'line',
			'horizon'  => 'enum:near|mid|far',
			'progress' => 'int',
			'measure'  => 'line',
			'next'     => 'line',
		),
		// Habits (owner, 2027-01-01): what comes back every day and never ends,
		// such as half an hour of English. Ticked on Today; `dates` are the days
		// done. `min` is the weekly minimum (a missed day is not a failure).
		'habit'    => array(
			'title'  => 'line',
			'area'   => 'enum:work|learn|health|money|move|home|people',
			'goalId' => 'int',
			'min'    => 'int',
			'dates'  => 'dates',
			'paused' => 'bool',
		),
		// Vision board on Goals (owner, 2026-12-26): photos of what you work toward.
		'vision'   => array(
			'caption' => 'line',
			'img'     => 'media',
		),
		'decision' => array(
			'question' => 'line',
			'context'  => 'text',
			'options'  => 'lines',
			'decideBy' => 'date',
			'answer'   => 'text',
			'decided'  => 'date',
		),
		// Review (written by Claude through the API, or by hand).
		'review'   => array(
			'week'        => 'line',
			'summary'     => 'text',
			'good'        => 'lines',
			'slipped'     => 'lines',
			'suggestions' => 'suggestions',
		),
	);

	/**
	 * Is this a known type?
	 *
	 * @param string $type Type.
	 */
	public static function exists( string $type ): bool {
		return isset( self::SCHEMA[ $type ] );
	}

	/**
	 * Keep only the type's fields, each cleaned for its kind.
	 *
	 * @param string               $type Type.
	 * @param array<string, mixed> $data Sent fields.
	 * @return array<string, mixed>
	 */
	public static function clean( string $type, array $data ): array {
		$out = array();
		foreach ( self::SCHEMA[ $type ] ?? array() as $field => $kind ) {
			if ( array_key_exists( $field, $data ) ) {
				$out[ $field ] = self::value( $kind, $data[ $field ] );
			}
		}
		return $out;
	}

	/**
	 * Clean one value.
	 *
	 * @param string $kind  Field kind.
	 * @param mixed  $value Sent value.
	 * @return mixed
	 */
	private static function value( string $kind, mixed $value ): mixed {
		if ( str_starts_with( $kind, 'enum:' ) ) {
			$allowed = explode( '|', substr( $kind, 5 ) );
			return in_array( $value, $allowed, true ) ? $value : $allowed[0];
		}
		switch ( $kind ) {
			case 'line':
				return self::line( $value );
			case 'text':
				return mb_substr( sanitize_textarea_field( is_scalar( $value ) ? (string) $value : '' ), 0, 4000 );
			case 'num':
				return self::num( $value );
			case 'int':
			case 'media':
				return max( 0, (int) ( is_scalar( $value ) ? $value : 0 ) );
			case 'bool':
				return (bool) $value;
			case 'date':
				return is_string( $value ) && Db::is_date( $value ) ? $value : '';
			case 'month':
				return is_string( $value ) && preg_match( '/^\d{4}-(0[1-9]|1[0-2])$/', $value ) ? $value : '';
			case 'url':
				return is_string( $value ) ? esc_url_raw( $value, array( 'http', 'https' ) ) : '';
			case 'dates':
				// Unique valid days, oldest first, the last 800 kept.
				$days = array_values( array_unique( array_filter( array_map( static fn( $d ) => is_string( $d ) && Db::is_date( $d ) ? $d : '', (array) $value ) ) ) );
				sort( $days );
				return array_slice( $days, -800 );
			case 'lines':
				return array_values( array_filter( array_map( array( self::class, 'line' ), array_slice( (array) $value, 0, 40 ) ), 'strlen' ) );
			case 'sets':
				return self::rows(
					$value,
					200,
					array(
						'exId' => 'int',
						'kg'   => 'num',
						'reps' => 'num',
						'rir'  => 'rir',
						'done' => 'bool',
						'warm' => 'bool',
						'at'   => 'int',
					)
				);
			case 'plan':
				return self::rows(
					$value,
					30,
					array(
						'exId' => 'int',
						'sets' => 'int',
						'reps' => 'line',
						'rir'  => 'line',
					)
				);
			case 'ingredients':
				return self::rows(
					$value,
					40,
					array(
						// From the Foods list (1.13.0): foodId and grams; the
						// values below are kept as a copy, rewritten when the food
						// changes, so every total keeps reading them.
						'foodId'  => 'int',
						'grams'   => 'num',
						'name'    => 'line',
						'amount'  => 'line',
						'kcal'    => 'num',
						'protein' => 'num',
						'carbs'   => 'num',
						'fat'     => 'num',
						'fiber'   => 'num',
					)
				);
			case 'addons':
				return array_values(
					array_filter(
						self::rows(
							$value,
							20,
							array(
								'extraId' => 'int',
								'qty'     => 'num',
							)
						),
						static fn( $r ) => $r['extraId'] > 0 && $r['qty'] > 0
					)
				);
			case 'suggestions':
				return self::rows(
					$value,
					20,
					array(
						'text'  => 'line',
						'why'   => 'line',
						'state' => 'state',
					)
				);
		}
		return null;
	}

	/**
	 * A list of small objects with known keys.
	 *
	 * @param mixed                 $value Sent list.
	 * @param int                   $max   Most rows kept.
	 * @param array<string, string> $keys  Key => kind.
	 * @return list<array<string, mixed>>
	 */
	private static function rows( mixed $value, int $max, array $keys ): array {
		$out = array();
		foreach ( array_slice( is_array( $value ) ? array_values( $value ) : array(), 0, $max ) as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$clean = array();
			foreach ( $keys as $key => $kind ) {
				$v = $row[ $key ] ?? null;
				if ( 'rir' === $kind ) {
					$clean[ $key ] = null === $v || '' === $v ? null : min( 6, max( 0, (int) $v ) );
				} elseif ( 'state' === $kind ) {
					$clean[ $key ] = in_array( $v, array( 'open', 'accepted', 'rejected' ), true ) ? $v : 'open';
				} else {
					$clean[ $key ] = self::value( $kind, $v ?? ( 'line' === $kind ? '' : 0 ) );
				}
			}
			$out[] = $clean;
		}
		return $out;
	}

	/**
	 * One line of plain text, at most 200 characters.
	 *
	 * @param mixed $value Value.
	 */
	public static function line( mixed $value ): string {
		return mb_substr( sanitize_text_field( is_scalar( $value ) ? (string) $value : '' ), 0, 200 );
	}

	/**
	 * A non-negative number with at most two decimals ('' and junk → 0).
	 *
	 * @param mixed $value Value.
	 */
	private static function num( mixed $value ): float {
		return is_numeric( $value ) ? round( max( 0.0, (float) $value ), 2 ) : 0.0;
	}
}
