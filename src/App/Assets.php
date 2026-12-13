<?php
/**
 * Scripts and styles of the app page.
 *
 * Adapted from NovaWork\App\Assets: Vite's manifest in production, the dev
 * server when MIZAN_DEV_SERVER is defined in wp-config.php.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\App;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and prints the app's assets.
 */
final class Assets {

	/**
	 * Script handle.
	 */
	public const SCRIPT = 'mizan-app';

	/**
	 * Style handle.
	 */
	public const STYLE = 'mizan-app';

	/**
	 * Theme handle: sets data-theme before the first paint (no flash).
	 */
	public const THEME = 'mizan-theme';

	/**
	 * Inline script for THEME.
	 */
	private const THEME_JS = 'try{var t=localStorage.getItem("mz.theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}';

	/**
	 * Register the app's script and style.
	 */
	public static function register(): void {
		$deps = array( 'wp-i18n' );
		$dev  = self::dev_server();

		if ( '' !== $dev ) {
			wp_register_script( 'mizan-vite', $dev . '/@vite/client', array(), null, array( 'in_footer' => true ) ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- Dev server only.
			wp_register_script( self::SCRIPT, $dev . '/js/app.js', array_merge( $deps, array( 'mizan-vite' ) ), null, array( 'in_footer' => true ) ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- Dev server only.
			wp_register_style( self::STYLE, false, array(), MIZAN_VERSION );
		} else {
			$entry = self::manifest()['js/app.js'] ?? array();
			$base  = MIZAN_URL . 'assets/dist/';
			wp_register_script( self::SCRIPT, $base . ( $entry['file'] ?? 'missing.js' ), $deps, null, array( 'in_footer' => true ) ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- The file name carries a content hash.
			$css = (array) ( $entry['css'] ?? array() );
			wp_register_style( self::STYLE, $css ? $base . $css[0] : false, array(), null ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- The file name carries a content hash.
		}
		wp_set_script_translations( self::SCRIPT, 'mizan', MIZAN_PATH . 'languages' );
		add_filter( 'script_loader_tag', array( self::class, 'as_module' ), 10, 2 );
	}

	/**
	 * Print the head: theme first, then the stylesheet.
	 */
	public static function head(): void {
		wp_register_script( self::THEME, false, array(), MIZAN_VERSION, false );
		wp_add_inline_script( self::THEME, self::THEME_JS );
		wp_print_scripts( array( self::THEME ) );
		wp_print_styles( array( self::STYLE ) );
	}

	/**
	 * Vite emits ES modules.
	 *
	 * @param string $tag    Script tag.
	 * @param string $handle Script handle.
	 */
	public static function as_module( string $tag, string $handle ): string {
		if ( ! in_array( $handle, array( self::SCRIPT, 'mizan-vite' ), true ) ) {
			return $tag;
		}
		return str_replace( '<script ', '<script type="module" ', $tag );
	}

	/**
	 * The Vite dev server's URL, or ''.
	 */
	private static function dev_server(): string {
		return defined( 'MIZAN_DEV_SERVER' ) ? untrailingslashit( (string) constant( 'MIZAN_DEV_SERVER' ) ) : '';
	}

	/**
	 * Vite's build manifest.
	 *
	 * @return array<string, mixed>
	 */
	private static function manifest(): array {
		$path = MIZAN_PATH . 'assets/dist/.vite/manifest.json';
		if ( ! is_readable( $path ) ) {
			$path = MIZAN_PATH . 'assets/dist/manifest.json';
		}
		if ( ! is_readable( $path ) ) {
			return array();
		}
		$json = json_decode( (string) file_get_contents( $path ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- A local file inside the plugin.
		return is_array( $json ) ? $json : array();
	}
}
