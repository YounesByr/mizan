<?php
/**
 * Tasks: create, edit, move, delete.
 *
 * Adapted from NovaWork\Rest\TasksController, without assignees, projects,
 * notifications and the timer.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Rest;

use Mizan\Data\Db;
use Mizan\Data\TaskRepository;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * /tasks routes.
 */
final class TasksController extends Controller {

	/**
	 * Fields the API accepts.
	 */
	private const FIELDS = array( 'title', 'notes', 'kind', 'status', 'area', 'priority', 'due', 'goalId', 'checklist' );

	/**
	 * Register the routes.
	 */
	public function register_routes(): void {
		$fields          = array(
			'title'     => self::line( 200 ),
			'notes'     => self::text( 4000 ),
			'kind'      => self::choice( TaskRepository::KINDS ),
			'status'    => self::choice( TaskRepository::STATUSES ),
			'area'      => self::choice( TaskRepository::AREAS ),
			'priority'  => self::choice( TaskRepository::PRIORITIES ),
			'due'       => self::date(),
			'goalId'    => array(
				'type'    => 'integer',
				'minimum' => 0,
			),
			'checklist' => array(
				'type'     => 'array',
				'maxItems' => 50,
				'items'    => array(
					'type'       => 'object',
					'properties' => array(
						'title' => array( 'type' => 'string' ),
						'done'  => array( 'type' => 'boolean' ),
					),
				),
			),
		);
		$create          = $fields;
		$create['title'] = self::line( 200, true );

		$this->route( '/tasks', WP_REST_Server::CREATABLE, array( $this, 'create' ), $create );
		$this->route( '/tasks/(?P<id>\d+)', WP_REST_Server::EDITABLE, array( $this, 'update' ), $fields );
		$this->route( '/tasks/(?P<id>\d+)', WP_REST_Server::DELETABLE, array( $this, 'delete' ) );
		$this->route(
			'/tasks/(?P<id>\d+)/move',
			WP_REST_Server::CREATABLE,
			array( $this, 'move' ),
			array(
				'status'   => self::choice( TaskRepository::STATUSES ),
				'beforeId' => self::before(),
			)
		);
	}

	/**
	 * POST /tasks. New lines land in the inbox unless a status is sent.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function create( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$data = $this->columns( self::sent( $request, self::FIELDS ) );
		if ( '' === ( $data['title'] ?? '' ) ) {
			return new WP_Error( 'mizan_required', __( 'Say what needs to happen.', 'mizan' ), array( 'status' => 400 ) );
		}
		$repo   = new TaskRepository();
		$status = (string) ( $data['status'] ?? 'inbox' );
		$full   = $this->now_full( $status, $repo );
		if ( $full ) {
			return $full;
		}
		$id = $repo->insert(
			array_merge(
				$data,
				array(
					'status'     => $status,
					'sort_order' => $repo->append_order( 'status', $status ),
					'done_at'    => 'done' === $status ? Db::now() : null,
				)
			)
		);
		if ( ! $id ) {
			return new WP_Error( 'mizan_save_failed', __( 'That wasn’t saved. Try again.', 'mizan' ), array( 'status' => 500 ) );
		}
		return self::respond( $repo->present( (array) $repo->find( $id ) ), 201 );
	}

	/**
	 * PATCH /tasks/{id}.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function update( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$repo   = new TaskRepository();
		$id     = self::id( $request );
		$before = $repo->find( $id );
		if ( ! $before ) {
			return self::not_found();
		}
		$data = $this->columns( self::sent( $request, self::FIELDS ) );
		if ( isset( $data['title'] ) && '' === $data['title'] ) {
			return new WP_Error( 'mizan_required', __( 'Say what needs to happen.', 'mizan' ), array( 'status' => 400 ) );
		}
		if ( isset( $data['status'] ) && $data['status'] !== $before['status'] ) {
			$full = $this->now_full( (string) $data['status'], $repo );
			if ( $full ) {
				return $full;
			}
			$data = array_merge( $data, $this->status_change( (string) $data['status'], $repo ) );
		}
		$repo->update( $id, $data );
		return self::respond( $repo->present( (array) $repo->find( $id ) ) );
	}

	/**
	 * DELETE /tasks/{id}.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function delete( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$repo = new TaskRepository();
		$id   = self::id( $request );
		if ( ! $repo->find( $id ) ) {
			return self::not_found();
		}
		$repo->delete( $id );
		return self::respond( array( 'deleted' => $id ) );
	}

	/**
	 * POST /tasks/{id}/move: change column and/or position (board drag).
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function move( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$repo = new TaskRepository();
		$id   = self::id( $request );
		$task = $repo->find( $id );
		if ( ! $task ) {
			return self::not_found();
		}
		$status = (string) ( $request->get_param( 'status' ) ?? $task['status'] );
		if ( $status !== $task['status'] ) {
			$full = $this->now_full( $status, $repo );
			if ( $full ) {
				return $full;
			}
			$repo->update( $id, array_merge( array( 'status' => $status ), $this->status_change( $status, $repo ) ) );
		}
		$before = $request->get_param( 'beforeId' );
		$repo->place( $id, null === $before ? null : (int) $before, 'status', $status );
		return self::respond( $repo->present( (array) $repo->find( $id ) ) );
	}

	/**
	 * "Now" is your three: refuse a fourth.
	 *
	 * @param string         $status Target status.
	 * @param TaskRepository $repo   Repository.
	 */
	private function now_full( string $status, TaskRepository $repo ): ?WP_Error {
		if ( 'now' !== $status || $repo->count_in( 'now' ) < TaskRepository::NOW_LIMIT ) {
			return null;
		}
		return new WP_Error( 'mizan_now_full', __( 'Today already has three. Finish one, or move one back to Next.', 'mizan' ), array( 'status' => 409 ) );
	}

	/**
	 * Columns that change with the status.
	 *
	 * @param string         $status New status.
	 * @param TaskRepository $repo   Repository.
	 * @return array<string, mixed>
	 */
	private function status_change( string $status, TaskRepository $repo ): array {
		return array(
			'sort_order' => $repo->append_order( 'status', $status ),
			'done_at'    => 'done' === $status ? Db::now() : null,
		);
	}

	/**
	 * A goal id that exists, else 0.
	 *
	 * @param int $id Sent id.
	 */
	private static function goal( int $id ): int {
		if ( $id <= 0 ) {
			return 0;
		}
		$row = ( new \Mizan\Data\ItemRepository() )->find( $id );
		return $row && 'goal' === ( $row['type'] ?? '' ) ? $id : 0;
	}

	/**
	 * Columns from sent fields.
	 *
	 * @param array<string, mixed> $sent Sent fields.
	 * @return array<string, mixed>
	 */
	private function columns( array $sent ): array {
		$out = array();
		foreach ( $sent as $key => $value ) {
			if ( 'due' === $key ) {
				$out['due_date'] = Db::date_in( $value );
			} elseif ( 'checklist' === $key ) {
				$out['checklist'] = (string) wp_json_encode( TaskRepository::checklist_in( $value ) );
			} elseif ( 'goalId' === $key ) {
				$out['goal_id'] = self::goal( (int) $value );
			} else {
				$out[ $key ] = trim( (string) $value );
			}
		}
		return $out;
	}
}
