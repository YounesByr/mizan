<?php
/**
 * Static copies of the OAuth discovery documents under the site root.
 *
 * Some hosts serve /.well-known/ themselves (for SSL certificates) and never
 * pass those requests to WordPress, so a rewrite rule can't answer them. A
 * plain file there is still served. The issuer lives under the REST API, so
 * its documents sit at the path-insertion addresses of RFC 8414 and 9728:
 * /.well-known/oauth-authorization-server/wp-json/mizan/v1/oauth and so on.
 * Rewritten when the plugin version or the site address changes.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Mcp;

defined( 'ABSPATH' ) || exit;

/**
 * Writes the discovery files.
 */
final class WellKnown {

	private const OPTION = 'mizan_well_known';

	/**
	 * Hook WordPress.
	 */
	public static function register(): void {
		add_action( 'init', array( self::class, 'maybe_write' ), 20 );
	}

	/**
	 * Write the files once per version and address.
	 */
	public static function maybe_write(): void {
		$stamp = MIZAN_VERSION . '|' . OAuth::issuer();
		if ( get_option( self::OPTION ) === $stamp ) {
			return;
		}
		update_option( self::OPTION, $stamp, false ); // Once, even if the host refuses the write.
		self::write();
	}

	/**
	 * Write every document; failures are silent (the REST routes remain).
	 */
	public static function write(): void {
		$root = trailingslashit( ABSPATH ) . '.well-known';
		$base = (string) wp_parse_url( OAuth::issuer(), PHP_URL_PATH );   // /wp-json/mizan/v1/oauth.
		$res  = (string) wp_parse_url( OAuth::resource(), PHP_URL_PATH ); // /wp-json/mizan/v1/mcp.
		$meta = (string) wp_json_encode( OAuth::server_metadata(), JSON_UNESCAPED_SLASHES );
		$prot = (string) wp_json_encode( OAuth::resource_metadata(), JSON_UNESCAPED_SLASHES );
		$docs = array(
			'oauth-authorization-server' . $base => $meta,
			'openid-configuration' . $base       => $meta,
			'oauth-protected-resource' . $res    => $prot,
		);
		foreach ( $docs as $path => $json ) {
			$file = $root . '/' . ltrim( $path, '/' );
			$dir  = dirname( $file );
			if ( ! wp_mkdir_p( $dir ) ) {
				continue;
			}
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- tiny public JSON documents, written at most once per version.
			@file_put_contents( $file, $json ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- a read-only host just keeps the REST routes.
			// Serve the extension-less files as JSON (Apache, LiteSpeed).
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
			@file_put_contents( $dir . '/.htaccess', "<IfModule mod_mime.c>\nForceType application/json\n</IfModule>\n<IfModule mod_headers.c>\nHeader set Access-Control-Allow-Origin \"*\"\n</IfModule>\n" ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
		}
	}
}
