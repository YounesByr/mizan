<?php
/**
 * Database schema.
 *
 * Adapted from NovaWork\Install\Schema.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Install;

use Mizan\Data\Db;

defined( 'ABSPATH' ) || exit;

/**
 * CREATE TABLE statements for dbDelta().
 *
 * dbDelta is strict about formatting: two spaces after PRIMARY KEY, one
 * column per line, KEY not INDEX.
 */
final class Schema {

	/**
	 * Bump when a statement changes; Installer runs dbDelta again.
	 */
	public const VERSION = 4;

	/**
	 * Statements for every table.
	 *
	 * @return list<string>
	 */
	public static function statements(): array {
		global $wpdb;
		$c = $wpdb->get_charset_collate();
		$t = static fn( string $name ): string => Db::table( $name );

		return array(
			"CREATE TABLE {$t( 'tasks' )} (
id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
title varchar(255) NOT NULL DEFAULT '',
notes text NOT NULL,
kind varchar(10) NOT NULL DEFAULT 'task',
status varchar(10) NOT NULL DEFAULT 'inbox',
area varchar(20) NOT NULL DEFAULT '',
priority varchar(10) NOT NULL DEFAULT '',
goal_id bigint(20) unsigned NOT NULL DEFAULT 0,
checklist longtext,
due_date date DEFAULT NULL,
sort_order bigint(20) NOT NULL DEFAULT 0,
done_at datetime DEFAULT NULL,
created_at datetime NOT NULL,
updated_at datetime NOT NULL,
PRIMARY KEY  (id),
KEY status_order (status,sort_order),
KEY area (area),
KEY goal_id (goal_id),
KEY due_date (due_date)
) $c;",
			"CREATE TABLE {$t( 'items' )} (
id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
type varchar(20) NOT NULL DEFAULT '',
data longtext NOT NULL,
sort_order bigint(20) NOT NULL DEFAULT 0,
created_at datetime NOT NULL,
updated_at datetime NOT NULL,
PRIMARY KEY  (id),
KEY type_order (type,sort_order)
) $c;",
		);
	}
}
