<?php
/**
 * Personal settings: nutrition targets and the goal weight.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan;

defined( 'ABSPATH' ) || exit;

/**
 * Option mizan_settings.
 */
final class Settings {

	/**
	 * Option name.
	 */
	public const OPTION = 'mizan_settings';

	/**
	 * Defaults (2,400 kcal split agreed on 2026-12-13).
	 */
	public const DEFAULTS = array(
		'kcal'    => 2400,
		'protein' => 120,
		'fat'     => 67,
		'carbs'   => 330,
		'fiber'   => 30,
		'goalKg'  => 0,
		'gymMin'  => 3,
		'gymGoal' => 5,
	);

	/**
	 * Every setting, with defaults filled in.
	 *
	 * @return array<string, float>
	 */
	public static function all(): array {
		$saved = get_option( self::OPTION, array() );
		$out   = array();
		foreach ( self::DEFAULTS as $key => $default ) {
			$value       = is_array( $saved ) && isset( $saved[ $key ] ) && is_numeric( $saved[ $key ] ) ? (float) $saved[ $key ] : (float) $default;
			$out[ $key ] = $value;
		}
		return $out;
	}

	/**
	 * Save the known keys sent (numbers ≥ 0).
	 *
	 * @param array<string, mixed> $sent Sent values.
	 * @return array<string, float>
	 */
	public static function save( array $sent ): array {
		$out = self::all();
		foreach ( self::DEFAULTS as $key => $default ) {
			if ( isset( $sent[ $key ] ) && is_numeric( $sent[ $key ] ) ) {
				$out[ $key ] = round( max( 0.0, (float) $sent[ $key ] ), 1 );
			}
		}
		update_option( self::OPTION, $out, false );
		return $out;
	}
}
