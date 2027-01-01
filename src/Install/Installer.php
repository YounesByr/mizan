<?php
/**
 * Activation, deactivation and schema upgrades.
 *
 * Adapted from NovaWork\Install\Installer.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Install;

use Mizan\App\Route;

defined( 'ABSPATH' ) || exit;

/**
 * Creates and upgrades the tables.
 */
final class Installer {

	/**
	 * Option holding the installed schema version.
	 */
	public const VERSION_OPTION = 'mizan_db_version';

	/**
	 * Hook activation and the upgrade check.
	 */
	public static function register(): void {
		register_activation_hook( MIZAN_FILE, array( self::class, 'install' ) );
		register_deactivation_hook( MIZAN_FILE, array( self::class, 'deactivate' ) );
		add_action( 'plugins_loaded', array( self::class, 'maybe_upgrade' ), 5 );
	}

	/**
	 * Forget the rewrite rule; WordPress rebuilds the rules without it.
	 */
	public static function deactivate(): void {
		delete_option( 'rewrite_rules' );
	}

	/**
	 * Run the installer when the code is newer than the database (after a git pull).
	 */
	public static function maybe_upgrade(): void {
		if ( (int) get_option( self::VERSION_OPTION, 0 ) < Schema::VERSION ) {
			self::install();
		}
	}

	/**
	 * Create or upgrade every table.
	 */
	public static function install(): void {
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		dbDelta( Schema::statements() );
		GoalTasks::run();
		update_option( Route::FLUSH_OPTION, 1, false );
		update_option( self::VERSION_OPTION, Schema::VERSION, false );
	}
}
