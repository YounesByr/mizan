<?php
/**
 * GET /sync: everything the app shows.
 *
 * NovaWork's SyncController sends changes since a cursor because a team edits
 * at the same time. Mizan has one person, so it sends the whole (small) set.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Rest;

use Mizan\Data\Db;
use Mizan\Data\ItemRepository;
use Mizan\Settings;
use Mizan\Data\TaskRepository;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * The full payload for the front-end store.
 */
final class SyncController extends Controller {

	/**
	 * Register GET /sync.
	 */
	public function register_routes(): void {
		$this->route( '/sync', WP_REST_Server::READABLE, array( $this, 'sync' ) );
	}

	/**
	 * Every task and item, the settings, and the limits the app enforces.
	 */
	public function sync(): WP_REST_Response {
		$repo  = new TaskRepository();
		$items = new ItemRepository();
		return self::respond(
			array(
				'now'      => Db::now_ms(),
				'nowLimit' => TaskRepository::NOW_LIMIT,
				'tasks'    => $repo->present_many( $repo->all() ),
				'items'    => $items->present_many( $items->all() ),
				'settings' => Settings::all(),
			)
		);
	}
}
