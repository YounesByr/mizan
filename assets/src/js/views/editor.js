/**
 * The task editor, in NovaWork's dialog (views/dialog.js).
 */
import { __ } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { post, patch, del } from '../lib/api.js';
import { toast } from '../lib/ui.js';
import { openDialog, onDelete, actions } from './dialog.js';
import { write, keepTask } from './actions.js';
import { store, task, items, area, AREAS, PRIORITIES, inStatus, nowLimit } from './model.js';

const STATUS_OPTIONS = () => [
	[ 'inbox', __( 'Inbox', 'mizan' ) ],
	[ 'now', __( 'Now (today)', 'mizan' ) ],
	[ 'next', __( 'Next', 'mizan' ) ],
	[ 'later', __( 'Later', 'mizan' ) ],
	[ 'done', __( 'Done', 'mizan' ) ],
];

/**
 * Open the editor for a task, or for a new one with some fields preset.
 *
 * @param {number|null} id     Task id, or null for a new task.
 * @param {Object}      preset Fields for a new task (status, area…).
 */
export function openTask( id, preset = {} ) {
	const t = id ? task( id ) : Object.assign( { title: '', notes: '', kind: 'task', status: 'next', area: '', priority: '', due: '' }, preset );
	if ( ! t ) {
		return;
	}
	const sel = ( name, label, options, value, extra = '' ) =>
		`<div class="nw-field"><label for="mz-f-${ name }">${ esc( label ) }</label><select id="mz-f-${ name }" name="${ name }" data-nw-sel${ extra }>${ options.map( ( o ) => o( value ) ).join( '' ) }</select></div>`;
	const areaOpts = [ ( v ) => `<option value=""${ v === '' ? ' selected' : '' } data-icon="circle-dashed">${ esc( __( 'No area', 'mizan' ) ) }</option>` ].concat(
		AREAS().map( ( a ) => ( v ) => `<option value="${ a.key }" data-color="${ a.color }"${ v === a.key ? ' selected' : '' }>${ esc( a.label ) }</option>` )
	);
	const statusOpts = STATUS_OPTIONS().map( ( [ k, l ] ) => ( v ) => `<option value="${ k }"${ v === k ? ' selected' : '' }>${ esc( l ) }</option>` );
	const prioOpts = PRIORITIES().map( ( p ) => ( v ) => `<option value="${ p.key }" data-prio${ v === p.key ? ' selected' : '' }>${ esc( p.label ) }</option>` );
	// The goal this task moves forward; its area is set from the goal if none is chosen.
	const goalOpts = [ ( v ) => `<option value="0"${ ! v ? ' selected' : '' } data-icon="circle-dashed">${ esc( __( 'No goal', 'mizan' ) ) }</option>` ].concat(
		AREAS()
			.flatMap( ( a ) => items( 'goal' ).filter( ( g ) => g.area === a.key ) )
			.map( ( g ) => ( v ) => `<option value="${ g.id }" data-color="${ ( area( g.area ) || {} ).color || '' }"${ v === g.id ? ' selected' : '' }>${ esc( g.title ) }</option>` )
	);
	const kindOpts = [ [ 'task', __( 'Task', 'mizan' ) ], [ 'idea', __( 'Idea', 'mizan' ) ] ].map( ( [ k, l ] ) => ( v ) => `<option value="${ k }"${ v === k ? ' selected' : '' }>${ esc( l ) }</option>` );

	const body =
		`<div class="nw-field"><label for="mz-f-title" class="nw-vh">${ esc( __( 'Title', 'mizan' ) ) }</label><input class="nw-input nw-big" id="mz-f-title" name="title" required maxlength="200" value="${ esc( t.title ) }" placeholder="${ esc( __( 'What needs to happen?', 'mizan' ) ) }" autofocus></div>` +
		`<div class="nw-two">${ sel( 'area', __( 'Area', 'mizan' ), areaOpts, t.area || '' ) }${ sel( 'status', __( 'Where', 'mizan' ), statusOpts, t.status ) }</div>` +
		( items( 'goal' ).length ? sel( 'goalId', __( 'Goal it moves forward', 'mizan' ), goalOpts, Number( t.goalId ) || 0 ) : '' ) +
		`<div class="nw-two">${ sel( 'priority', __( 'Priority', 'mizan' ), prioOpts, t.priority || '' ) }<div class="nw-field"><label for="mz-f-due">${ esc( __( 'Due', 'mizan' ) ) }</label><input class="nw-input" type="date" id="mz-f-due" name="due" value="${ esc( t.due || '' ) }"></div></div>` +
		( t.status === 'inbox' || t.kind === 'idea' ? `<div class="nw-two">${ sel( 'kind', __( 'Kind', 'mizan' ), kindOpts, t.kind || 'task' ) }<div></div></div>` : '' ) +
		`<div class="nw-field"><label for="mz-f-notes">${ esc( __( 'Notes', 'mizan' ) ) }</label><textarea class="nw-input" id="mz-f-notes" name="notes" maxlength="4000" placeholder="${ esc( __( 'Details, links, the first small step…', 'mizan' ) ) }">${ esc( t.notes || '' ) }</textarea></div>` +
		actions( !! id );

	openDialog( id ? __( 'Edit task', 'mizan' ) : __( 'New task', 'mizan' ), body, async ( data ) => {
		const v = {
			title: String( data.get( 'title' ) || '' ).trim(),
			area: String( data.get( 'area' ) || '' ),
			status: String( data.get( 'status' ) || 'next' ),
			priority: String( data.get( 'priority' ) || '' ),
			due: String( data.get( 'due' ) || '' ),
			notes: String( data.get( 'notes' ) || '' ),
		};
		if ( data.has( 'goalId' ) ) {
			v.goalId = Number( data.get( 'goalId' ) ) || 0;
			const g = v.goalId && items( 'goal' ).find( ( x ) => x.id === v.goalId );
			if ( g && ! v.area ) {
				v.area = g.area;
			}
		}
		if ( data.has( 'kind' ) ) {
			v.kind = String( data.get( 'kind' ) );
		}
		if ( ! v.title ) {
			return false;
		}
		const intoNow = v.status === 'now' && ( ! id || t.status !== 'now' );
		if ( intoNow && inStatus( 'now' ).length >= nowLimit() ) {
			toast( __( 'Today already has three. Finish one, or move one back to Next.', 'mizan' ), 'warning-circle' );
			return false;
		}
		const saved = await write( () => ( id ? patch( 'tasks/' + id, v ) : post( 'tasks', v ) ), id ? '' : __( 'Added.', 'mizan' ) );
		if ( ! saved ) {
			return false;
		}
		keepTask( saved );
		return true;
	} );

	if ( id ) {
		onDelete( async () => {
			const ok = await write( () => del( 'tasks/' + id ), __( 'Deleted.', 'mizan' ) );
			if ( ok ) {
				store().remove( 'tasks', id );
			}
			return !! ok;
		} );
	}
}
