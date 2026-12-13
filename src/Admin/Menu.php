<?php
/**
 * wp-admin entry point.
 *
 * Adapted from NovaWork\Admin\Menu: one top-level item that opens the app.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Admin;

use Mizan\App\Route;
use Mizan\Rest\Controller;

defined( 'ABSPATH' ) || exit;

/**
 * Adds "Mizan" to the admin menu and the admin bar.
 */
final class Menu {

	/**
	 * Hook WordPress.
	 */
	public static function register(): void {
		add_action( 'admin_menu', array( self::class, 'menu' ) );
		add_action( 'admin_bar_menu', array( self::class, 'admin_bar' ), 70 );
		add_filter( 'plugin_action_links_' . plugin_basename( MIZAN_FILE ), array( self::class, 'action_links' ) );
	}

	/**
	 * A top-level item whose link goes straight to the app.
	 */
	public static function menu(): void {
		global $menu;
		add_menu_page( __( 'Mizan', 'mizan' ), __( 'Mizan', 'mizan' ), Controller::CAPABILITY, 'mizan', '__return_null', 'dashicons-chart-pie', 3 );
		// Point the menu link at the app itself rather than an empty admin page.
		foreach ( (array) $menu as $i => $item ) {
			if ( isset( $item[2] ) && 'mizan' === $item[2] ) {
				$menu[ $i ][2] = Route::url(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Only this plugin's own item changes.
			}
		}
	}

	/**
	 * "Mizan" in the admin bar, next to the site name.
	 *
	 * @param \WP_Admin_Bar $bar Admin bar.
	 */
	public static function admin_bar( \WP_Admin_Bar $bar ): void {
		if ( ! current_user_can( Controller::CAPABILITY ) ) {
			return;
		}
		$bar->add_node(
			array(
				'id'    => 'mizan',
				'title' => esc_html__( 'Mizan', 'mizan' ),
				'href'  => Route::url(),
			)
		);
	}

	/**
	 * "Open" next to Deactivate on the Plugins screen.
	 *
	 * @param array<string, string> $links Action links.
	 * @return array<string, string>
	 */
	public static function action_links( array $links ): array {
		return array_merge( array( 'open' => '<a href="' . esc_url( Route::url() ) . '">' . esc_html__( 'Open', 'mizan' ) . '</a>' ), $links );
	}
}
