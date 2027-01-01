/**
 * Board: Now / Next / Later / Done, drag to reorder or move.
 *
 * Adapted from NovaWork's views/board.js: the person filter becomes an area
 * filter, and Now is capped at three.
 */
import { ic } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { post } from '../lib/api.js';
import { toast } from '../lib/ui.js';
import { write, keepTask } from './actions.js';
import { store, task, tasks, byOrder, STATUSES, AREAS, areaChip, goalChip, subBadge, dueHTML, prio, nowLimit } from './model.js';

const pref = ( k, v ) => {
	try {
		if ( v === undefined ) {
			return window.localStorage.getItem( k );
		}
		window.localStorage.setItem( k, v );
	} catch ( e ) {}
	return null;
};

const ui = { allDone: false };
const DONE_SHOWN = 8;

export const boardArea = () => pref( 'mz.fArea' ) || 'all';
export const setBoardArea = ( v ) => pref( 'mz.fArea', v );
export const toggleAllDone = () => {
	ui.allDone = ! ui.allDone;
};

export function viewBoard() {
	const fArea = boardArea();
	const ts = tasks().filter( ( t ) => t.status !== 'inbox' && ( fArea === 'all' || t.area === fArea ) );
	const aOpts =
		`<option value="all" data-icon="squares-four">${ esc( __( 'All areas', 'mizan' ) ) }</option>` +
		AREAS()
			.map( ( a ) => `<option data-color="${ esc( a.color ) }" value="${ a.key }"${ fArea === a.key ? ' selected' : '' }>${ esc( a.label ) }</option>` )
			.join( '' );

	const lanes = STATUSES()
		.map( ( s ) => {
			let list = ts.filter( ( t ) => t.status === s.key );
			if ( s.key === 'done' ) {
				list.sort( ( a, b ) => ( b.doneAt || 0 ) - ( a.doneAt || 0 ) );
			} else {
				list.sort( byOrder );
			}
			const total = list.length;
			if ( s.key === 'done' && ! ui.allDone ) {
				list = list.slice( 0, DONE_SHOWN );
			}
			const addLabel = esc( sprintf( /* translators: %s: column name, e.g. "Next". */ __( 'Add a task to %s', 'mizan' ), s.label ) );
			const canAdd = s.key !== 'done' && ! ( s.key === 'now' && total >= nowLimit() );
			return (
				`<section class="nw-lane nw-s-${ s.key }" data-zone="${ s.key }"><header><span class="nw-st">${ esc( s.label ) }</span><span class="nw-lcount">${ total }${ s.key === 'now' ? '/' + nowLimit() : '' }</span><span class="nw-sp"></span>${
					canAdd ? `<button class="nw-iconbtn nw-xs" type="button" data-act="new-task" data-status="${ s.key }" aria-label="${ addLabel }" title="${ esc( __( 'Add a task', 'mizan' ) ) }">${ ic( 'plus', 15 ) }</button>` : ''
				}</header>` +
				`<div class="nw-hint">${ esc( s.hint ) }</div>` +
				list
					.map( ( t ) => {
						const chip = areaChip( t.area ) + goalChip( t.goalId );
						const title = `<div class="nw-t">${ esc( t.title ) }</div>`;
						const top = chip ? `<div class="nw-ctop">${ chip }</div>${ title }` : `<div class="nw-ctop nw-ctop-t">${ title }</div>`;
						const foot = dueHTML( t.due, t.status ) + subBadge( t ) + prio( t.priority );
						return `<article class="nw-card${ t.status === 'done' ? ' nw-done' : '' }" data-drag data-id="${ t.id }" tabindex="0">${ top }${ foot ? `<div class="nw-cfoot">${ dueHTML( t.due, t.status ) }${ subBadge( t ) }<span class="nw-sp"></span>${ prio( t.priority ) }</div>` : '' }</article>`;
					} )
					.join( '' ) +
				( s.key === 'done' && total > DONE_SHOWN
					? `<button class="nw-btn nw-sm nw-ghost nw-add" type="button" data-tail data-act="all-done">${ esc(
						ui.allDone ? __( 'Show recent only', 'mizan' ) : sprintf( /* translators: %d: number of done tasks. */ __( 'Show all %d', 'mizan' ), total )
					) }</button>`
					: '' ) +
				( canAdd ? `<button class="nw-btn nw-sm nw-ghost nw-add" type="button" data-tail data-act="new-task" data-status="${ s.key }">${ ic( 'plus', 14 ) }${ esc( __( 'Add task', 'mizan' ) ) }</button>` : '' ) +
				'</section>'
			);
		} )
		.join( '' );

	return (
		`<div class="nw-view-head"><div><h1>${ esc( __( 'Board', 'mizan' ) ) }</h1><p>${ esc( __( 'Drag cards to reorder them or move them between columns. Now holds three at most.', 'mizan' ) ) }</p></div><div class="nw-acts"><select id="mz-f-area" data-nw-sel data-right="1" aria-label="${ esc(
			__( 'Filter by area', 'mizan' )
		) }">${ aOpts }</select></div></div>` + `<div class="nw-board">${ lanes }</div>`
	);
}

/**
 * Drop a task into a column before another (NovaWork's place()): update the
 * store at once, then tell the server.
 *
 * @param {number}        id       Task id.
 * @param {string}        status   Target column.
 * @param {number[]}      ids      Ids already in that column, in order.
 * @param {number|null}   beforeId Id to sit before, or null for the end.
 */
export function place( id, status, ids, beforeId ) {
	const t = task( id );
	if ( ! t ) {
		return;
	}
	if ( status === 'now' && t.status !== 'now' && ids.length >= nowLimit() ) {
		toast( __( 'Today already has three. Finish one, or move one back to Next.', 'mizan' ), 'warning-circle' );
		return;
	}
	const list = ids.map( task ).filter( Boolean );
	let order;
	if ( ! list.length ) {
		order = t.order || 1024;
	} else if ( ! beforeId ) {
		order = ( list[ list.length - 1 ].order || 0 ) + 1024;
	} else {
		const i = list.findIndex( ( k ) => k.id === beforeId );
		const nx = list[ i ].order || 0;
		const pv = i > 0 ? list[ i - 1 ].order || 0 : nx - 2048;
		order = ( pv + nx ) / 2;
	}
	const moved = status !== t.status;
	store().upsert( 'tasks', Object.assign( {}, t, { order, status, doneAt: moved ? ( status === 'done' ? Date.now() : null ) : t.doneAt } ) );
	write( () => post( 'tasks/' + id + '/move', { status, beforeId: beforeId || null } ), moved && status === 'done' ? __( 'Done. Nice work.', 'mizan' ) : '' ).then( keepTask );
}
