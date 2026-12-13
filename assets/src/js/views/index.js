/**
 * Paints the current view into <main> and handles clicks and drag.
 *
 * Adapted from NovaWork's views/index.js: the same paint loop (an Alpine
 * effect that redraws when the store changes, held while a drag or an open
 * dropdown is in progress), the same drag zones and drop line.
 */
import Alpine from 'alpinejs';
import { safeEffect } from '../lib/effect.js';
import { __ } from '../lib/i18n.js';
import { placeInd } from '../lib/ui.js';
import { enhance, openSelectBox } from './select.js';
import { mountDialog } from './dialog.js';
import { bind, store, task } from './model.js';
import { markDone, setStatus, capture, write, keepTask } from './actions.js';
import { patch, del } from '../lib/api.js';
import { openTask } from './editor.js';
import { viewToday } from './today.js';
import { viewInbox, setCaptureKind, captureKind } from './inbox.js';
import { viewBoard, place, setBoardArea, toggleAllDone } from './board.js';
import { viewSoon, isPlanned } from './soon.js';

const VIEWS = { today: viewToday, inbox: viewInbox, board: viewBoard };

let main = null;
let pending = null;
let drag = null;
const state = Alpine.reactive( { force: 0 } );
export const rerender = () => {
	state.force++;
};

function busy() {
	const box = openSelectBox();
	return !! drag || !! ( box && main.contains( box ) );
}

function paint( html ) {
	if ( busy() ) {
		pending = html;
		return;
	}
	pending = null;
	main.innerHTML = html;
	enhance( main );
	main.querySelectorAll( '.nw-tabs' ).forEach( ( n ) => placeInd( n, true ) );
	wireDrag( main );
	const area = main.querySelector( '#mz-f-area' );
	if ( area ) {
		area.addEventListener( 'change', ( e ) => {
			setBoardArea( e.target.value );
			rerender();
		} );
	}
}

/* ---------- drag (NovaWork's wireDrag) ---------- */
const clearDrop = () => {
	document.querySelectorAll( '.nw-drop-line' ).forEach( ( l ) => l.remove() );
	document.querySelectorAll( '.nw-over' ).forEach( ( z ) => z.classList.remove( 'nw-over' ) );
};
const itemAfter = ( list, y ) => list.find( ( el ) => {
	const r = el.getBoundingClientRect();
	return y < r.top + r.height / 2;
} );

function wireDrag( root ) {
	root.querySelectorAll( '[data-drag]' ).forEach( ( el ) => {
		el.draggable = true;
		el.addEventListener( 'dragstart', ( e ) => {
			drag = el.dataset.id;
			el.classList.add( 'nw-dragging' );
			e.dataTransfer.effectAllowed = 'move';
			try {
				e.dataTransfer.setData( 'text/plain', drag );
			} catch ( x ) {}
		} );
		el.addEventListener( 'dragend', () => {
			el.classList.remove( 'nw-dragging' );
			drag = null;
			clearDrop();
			if ( pending !== null ) {
				paint( pending );
			}
		} );
	} );
	root.querySelectorAll( '[data-zone]' ).forEach( ( zone ) => {
		const items = () => [ ...zone.querySelectorAll( '[data-drag]' ) ].filter( ( x ) => x.dataset.id !== drag );
		zone.addEventListener( 'dragover', ( e ) => {
			if ( ! drag ) {
				return;
			}
			e.preventDefault();
			clearDrop();
			zone.classList.add( 'nw-over' );
			const line = document.createElement( zone.tagName === 'OL' || zone.tagName === 'UL' ? 'li' : 'div' );
			line.className = 'nw-drop-line';
			zone.insertBefore( line, itemAfter( items(), e.clientY ) || zone.querySelector( '[data-tail]' ) );
		} );
		zone.addEventListener( 'dragleave', ( e ) => {
			if ( ! zone.contains( e.relatedTarget ) ) {
				clearDrop();
			}
		} );
		zone.addEventListener( 'drop', ( e ) => {
			e.preventDefault();
			if ( ! drag ) {
				return;
			}
			const id = Number( drag );
			const list = items();
			const after = itemAfter( list, e.clientY );
			drag = null;
			clearDrop();
			place( id, zone.dataset.zone, list.map( ( x ) => Number( x.dataset.id ) ), after ? Number( after.dataset.id ) : null );
		} );
	} );
}

/* ---------- clicks ---------- */
function onClick( e ) {
	const card = e.target.closest( '.nw-card[data-id]' );
	if ( card && ! e.target.closest( 'button, a' ) ) {
		openTask( Number( card.dataset.id ) );
		return;
	}
	const el = e.target.closest( '[data-act]' );
	if ( ! el || el.closest( 'dialog' ) ) {
		return;
	}
	const id = Number( el.dataset.id );
	const act = el.dataset.act;
	if ( act === 'edit-task' ) {
		openTask( id );
	} else if ( act === 'new-task' ) {
		openTask( null, { status: el.dataset.status || 'next' } );
	} else if ( act === 'done' ) {
		markDone( id );
	} else if ( act === 'to-now' ) {
		setStatus( id, 'now', __( 'On today’s list.', 'mizan' ) );
	} else if ( act === 'to-next' ) {
		setStatus( id, 'next', __( 'Moved to Next.', 'mizan' ) );
	} else if ( act === 'make-task' ) {
		write( () => patch( 'tasks/' + id, { kind: 'task' } ) ).then( keepTask );
	} else if ( act === 'kind' ) {
		setCaptureKind( el.dataset.kind );
		rerender();
	} else if ( act === 'all-done' ) {
		toggleAllDone();
		rerender();
	} else if ( act === 'del' ) {
		// Two clicks, as NovaWork's dialog Delete: the first arms the button.
		if ( ! el.classList.contains( 'nw-armed' ) ) {
			el.classList.add( 'nw-armed' );
			el.title = __( 'Click again to delete', 'mizan' );
			setTimeout( () => el.isConnected && el.classList.remove( 'nw-armed' ), 3000 );
			return;
		}
		const t = task( id );
		store().remove( 'tasks', id );
		write( () => del( 'tasks/' + id ), t ? __( 'Deleted.', 'mizan' ) : '' );
	}
}

function onSubmit( e ) {
	const form = e.target.closest( '[data-capture]' );
	if ( ! form ) {
		return;
	}
	e.preventDefault();
	const input = form.querySelector( 'input[name="title"]' );
	const title = input.value.trim();
	if ( ! title ) {
		return;
	}
	input.value = '';
	capture( title, captureKind() ).then( () => {
		const again = main.querySelector( '[data-capture] input[name="title"]' );
		if ( again ) {
			again.focus();
		}
	} );
}

export function mountViews() {
	main = document.getElementById( 'nw-main' );
	bind( Alpine.store( 'mz' ) );
	mountDialog();
	main.addEventListener( 'click', onClick );
	main.addEventListener( 'submit', onSubmit );
	main.addEventListener( 'keydown', ( e ) => {
		const card = e.target.closest( '.nw-card[data-id]' );
		if ( card && e.target === card && ( e.key === 'Enter' || e.key === ' ' ) ) {
			e.preventDefault();
			openTask( Number( card.dataset.id ) );
		}
	} );
	safeEffect( () => {
		const s = store();
		void state.force;
		void JSON.stringify( s.tasks );
		const view = s.view;
		paint( VIEWS[ view ] ? VIEWS[ view ]() : isPlanned( view ) ? viewSoon( view ) : viewToday() );
	} );
}
