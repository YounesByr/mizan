<?php
/**
 * Plugin bootstrap.
 *
 * Adapted from NovaWork\Plugin.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan;

use Mizan\Install\Installer;

defined( 'ABSPATH' ) || exit;

/**
 * Boots Mizan once and registers its parts.
 *
 * Each part registers its own hooks inside a register() method, never in a
 * constructor, so loading a class never has side effects.
 */
final class Plugin {

	/**
	 * Whether boot() has already run.
	 *
	 * @var bool
	 */
	private static bool $booted = false;

	/**
	 * REST controllers (mizan/v1).
	 */
	private const CONTROLLERS = array(
		Rest\SyncController::class,
		Rest\TasksController::class,
		Rest\ItemsController::class,
		Rest\MediaController::class,
		Rest\SettingsController::class,
		Rest\ImportController::class,
		Rest\ExportController::class,
	);

	/**
	 * Start the plugin. Safe to call more than once.
	 */
	public static function boot(): void {
		if ( self::$booted ) {
			return;
		}
		self::$booted = true;

		Installer::register();
		add_action( 'plugins_loaded', array( self::class, 'register' ) );
	}

	/**
	 * Register every part of the plugin.
	 */
	public static function register(): void {
		App\Route::register();
		Admin\Menu::register();
		Mcp\Connection::register();
		Mcp\WellKnown::register();
		add_action( 'rest_api_init', array( self::class, 'register_routes' ) );

		/**
		 * Fires once Mizan has registered its own parts.
		 *
		 * @since 0.1.0
		 */
		do_action( 'mizan_loaded' );
	}

	/**
	 * Register the REST API.
	 */
	public static function register_routes(): void {
		Mcp\OAuth::register_routes();
		Mcp\Server::register_routes();
		foreach ( self::CONTROLLERS as $controller ) {
			( new $controller() )->register_routes();
		}
	}
}
