<?php
/**
 * /items: create, edit, reorder and delete every non-task record.
 *
 * Built like TasksController (itself from NovaWork); the fields of each type
 * come from ItemTypes.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Rest;

use Mizan\Data\ItemRepository;
use Mizan\Data\ItemTypes;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Generic record routes.
 */
final class ItemsController extends Controller {

	/**
	 * Register the routes.
	 */
	public function register_routes(): void {
		$this->route(
			'/items',
			WP_REST_Server::CREATABLE,
			array( $this, 'create' ),
			array(
				'type' => array(
					'type'     => 'string',
					'enum'     => array_keys( ItemTypes::SCHEMA ),
					'required' => true,
				),
			)
		);
		$this->route( '/items/(?P<id>\d+)', WP_REST_Server::EDITABLE, array( $this, 'update' ) );
		$this->route( '/items/(?P<id>\d+)', WP_REST_Server::DELETABLE, array( $this, 'delete' ) );
		$this->route( '/items/(?P<id>\d+)/move', WP_REST_Server::CREATABLE, array( $this, 'move' ), array( 'beforeId' => self::before() ) );
	}

	/**
	 * POST /items.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function create( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$type = (string) $request->get_param( 'type' );
		$data = ItemTypes::clean( $type, (array) $request->get_json_params() );
		$repo = new ItemRepository();
		$id   = $repo->insert(
			array(
				'type'       => $type,
				'data'       => (string) wp_json_encode( $data ),
				'sort_order' => $repo->append_order( 'type', $type ),
			)
		);
		if ( ! $id ) {
			return new WP_Error( 'mizan_save_failed', __( 'That wasn’t saved. Try again.', 'mizan' ), array( 'status' => 500 ) );
		}
		return self::respond( $repo->present( (array) $repo->find( $id ) ), 201 );
	}

	/**
	 * PATCH /items/{id}: only the sent fields change.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function update( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$repo = new ItemRepository();
		$id   = self::id( $request );
		$row  = $repo->find( $id );
		if ( ! $row ) {
			return self::not_found();
		}
		$data = array_merge( ItemRepository::data( $row ), ItemTypes::clean( (string) $row['type'], (array) $request->get_json_params() ) );
		$repo->update( $id, array( 'data' => (string) wp_json_encode( $data ) ) );
		return self::respond( $repo->present( (array) $repo->find( $id ) ) );
	}

	/**
	 * DELETE /items/{id}.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function delete( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$repo = new ItemRepository();
		$id   = self::id( $request );
		if ( ! $repo->find( $id ) ) {
			return self::not_found();
		}
		$repo->delete( $id );
		return self::respond( array( 'deleted' => $id ) );
	}

	/**
	 * POST /items/{id}/move: reorder within its type (wishlist drag).
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function move( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$repo = new ItemRepository();
		$id   = self::id( $request );
		$row  = $repo->find( $id );
		if ( ! $row ) {
			return self::not_found();
		}
		$before = $request->get_param( 'beforeId' );
		$repo->place( $id, null === $before ? null : (int) $before, 'type', (string) $row['type'] );
		return self::respond( $repo->present( (array) $repo->find( $id ) ) );
	}
}
