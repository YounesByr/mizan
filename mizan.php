<?php
/**
 * Plugin Name:       Mizan
 * Plugin URI:        https://github.com/YounesByr/mizan
 * Description:       A personal life organizer: three things a day, an inbox, a board, goals across seven life areas, health, money and a weekly review.
 * Version:           1.17.1
 * Requires at least: 6.4
 * Requires PHP:      8.1
 * Author:            Younes Byr
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       mizan
 * Domain Path:       /languages
 *
 * Built on NovaWork by UniStudio (https://github.com/unistudioco/novawork),
 * GPL-2.0-or-later, with permission.
 *
 * @package Mizan
 */

defined( 'ABSPATH' ) || exit;

// Keep this file parseable on any PHP; typed code starts in src/.
if ( version_compare( PHP_VERSION, '8.1', '<' ) ) {
	return;
}

define( 'MIZAN_VERSION', '1.17.1' );
define( 'MIZAN_FILE', __FILE__ );
define( 'MIZAN_PATH', plugin_dir_path( __FILE__ ) );
define( 'MIZAN_URL', plugin_dir_url( __FILE__ ) );

/*
 * PSR-4 autoloading for Mizan\ → src/. Composer is used for the dev tools
 * only, so a plain `git pull` is enough to run the plugin.
 */
spl_autoload_register(
	static function ( string $class_name ): void {
		if ( ! str_starts_with( $class_name, 'Mizan\\' ) ) {
			return;
		}
		$file = MIZAN_PATH . 'src/' . str_replace( '\\', '/', substr( $class_name, 6 ) ) . '.php';
		if ( is_readable( $file ) ) {
			require $file;
		}
	}
);

Mizan\Plugin::boot();
