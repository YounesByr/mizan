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
import { markDone, setStatus, capture, write, keepTask, resync } from './actions.js';
import { openDialog, closeDialog } from './dialog.js';
import { MORE } from '../shell.js';
import { post } from '../lib/api.js';
import { ic } from '../lib/icons.js';
import { esc } from '../lib/format.js';
import { toast } from '../lib/ui.js';
import { patch, del } from '../lib/api.js';
import { openTask } from './editor.js';
import { viewToday } from './today.js';
import { viewInbox, setCaptureKind, captureKind } from './inbox.js';
import { viewBoard, place, setBoardArea, toggleAllDone } from './board.js';
import { clock } from '../lib/format.js';
import * as H from './health.js';
import * as M from './money.js';
import * as G from './goals.js';
import * as R from './review.js';
import * as HB from './habits.js';

const VIEWS = { today: viewToday, inbox: viewInbox, board: viewBoard, health: H.viewHealth, money: M.viewMoney, goals: G.viewGoals, decisions: G.viewDecisions, review: R.viewReview };

let main = null;
let pending = null;
let drag = null;
const state = Alpine.reactive( { force: 0 } );
export const rerender = () => {
	state.force++;
};

function busy() {
	const box = openSelectBox();
	const typing = document.activeElement && main.contains( document.activeElement ) && document.activeElement.matches( '[data-set]' );
	return !! drag || typing || !! ( box && main.contains( box ) );
}

function paint( html ) {
	if ( busy() ) {
		pending = html;
		return;
	}
	pending = null;
	// Switch rows animate like the main tabs (owner, 2026-12-20): remember where
	// each row's indicator was, then slide it from there to the new tab.
	const key = ( n ) => {
		const t = n.querySelector( '.nw-tab[data-act]' );
		return t ? t.dataset.act : null;
	};
	const before = {};
	main.querySelectorAll( '.nw-tabs' ).forEach( ( n ) => {
		const k = key( n );
		const ind = n.querySelector( '.nw-ind' );
		if ( k && ind && ind.style.transform ) {
			before[ k ] = { w: ind.style.width, t: ind.style.transform };
		}
	} );
	// Sideways strips keep their scroll across a repaint (owner, 2026-12-25:
	// picking an exercise far along the strip jumped it back to the start).
	const keepx = {};
	main.querySelectorAll( '[data-keepx]' ).forEach( ( n ) => ( keepx[ n.dataset.keepx ] = n.scrollLeft ) );
	main.innerHTML = html;
	main.querySelectorAll( '[data-keepx]' ).forEach( ( n ) => {
		if ( n.dataset.keepx in keepx ) {
			n.scrollLeft = keepx[ n.dataset.keepx ];
		}
		const on = n.querySelector( '.nw-on' );
		if ( on ) {
			const a = n.getBoundingClientRect();
			const b = on.getBoundingClientRect();
			if ( b.left < a.left || b.right > a.right ) {
				n.scrollLeft += b.left - a.left - ( a.width - b.width ) / 2;
			}
		}
	} );
	enhance( main );
	main.querySelectorAll( '.nw-tabs' ).forEach( ( n ) => {
		const was = before[ key( n ) ];
		const ind = n.querySelector( '.nw-ind' );
		if ( ! was || ! ind ) {
			placeInd( n, true );
			return;
		}
		n.classList.remove( 'nw-ready' );
		ind.style.width = was.w;
		ind.style.transform = was.t;
		void ind.offsetWidth; // Commit the old place before the transition starts.
		n.classList.add( 'nw-ready' );
		placeInd( n );
	} );
	wireDrag( main );
	M.wireWishDrag( main );
	H.wireGroceryDrag( main );
	H.wireProgramDrag( main );
	H.drawWeight();
	main.querySelectorAll( 'select[data-sub]' ).forEach( ( sel ) =>
		sel.addEventListener( 'change', () => {
			if ( sel.dataset.sub === 'wk-view' ) {
				H.ui.wk = sel.value;
			} else {
				H.ui.meal = sel.value;
			}
			rerender();
		} )
	);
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
	const v = el.dataset.v;
	if ( onMore( act, el, id, v ) ) {
		return;
	}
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

/** Clicks of Health, Money, Goals, Decisions and Review. Answers true when handled. */
function onMore( act, el, id, v ) {
	const re = ( fn ) => {
		fn();
		rerender();
		return true;
	};
	const map = {
		// Health
		'h-tab': () => re( () => ( H.ui.tab = v ) ),
		'wk-view': () => re( () => ( H.ui.wk = v ) ),
		'm-view': () => re( () => ( H.ui.meal = v ) ),
		'wk-setup': () => H.setupSplit(),
		'wk-start': () => H.startSession( Number( main.querySelector( '#mz-start-day' ).value ) ),
		'wk-ex': () => re( () => {
			H.ui.exIdx = Number( v );
			H.ui.rirFor = null;
		} ),
		'wk-set': () => H.toggleSet( Number( v ) ),
		'wk-warm': () => H.toggleWarm( Number( v ) ),
		'wk-set-del': () => H.removeSet( Number( v ) ),
		'wk-del': () => H.deleteSession( id ),
		'wk-discard': () => H.deleteSession( H.activeSessionId() ),
		'wk-unit': () => H.toggleUnit( id ),
		'wk-rir': () => re( () => ( H.ui.rirFor = H.ui.rirFor === Number( v ) ? null : Number( v ) ) ),
		'wk-rirv': () => {
			const i = H.ui.rirFor;
			H.ui.rirFor = null;
			H.setRir( i, Number( v ) );
		},
		'wk-add-set': () => H.addSet(),
		'wk-add-ex': () => H.addExerciseToSession(),
		'wk-swap': () => H.swapExercise(),
		'wk-info': () => H.editExercise( id ),
		'wk-history': () => H.exerciseHistory( id ),
		'wk-finish': () => H.finishSession(),
		'wk-pday': () => {
			H.ui.progDay = Number( v );
			const nav = el.parentElement;
			nav.querySelectorAll( '.nw-tab' ).forEach( ( t ) => {
				t.classList.toggle( 'nw-on', t === el );
				t.setAttribute( 'aria-selected', t === el );
			} );
			placeInd( nav );
			main.querySelector( '#mz-pbody' ).innerHTML = H.programBody();
		},
		'wk-plan-add': () => H.editPlanRow( H.ui.progDay, null ),
		'wk-plan-edit': () => H.editPlanRow( H.ui.progDay, Number( v ) ),
		'wk-plan-move': () => {
			const [ i, d ] = String( v ).split( ':' ).map( Number );
			H.movePlanRow( i, i + d );
		},
		'tx-check': () => M.checkCash(),
		'wk-day-edit': () => H.editDay( H.ui.progDay ),
		'wk-exercises': () => H.pickExercise( __( 'Your exercises', 'mizan' ), null, true ),
		'b-range': () => re( () => ( H.ui.range = Number( v ) ) ),
		'b-log': () => H.logWeight( null ),
		'b-edit': () => H.logWeight( id ),
		'b-photo': () => H.editPhoto( v ),
		'b-view': () => H.viewPhoto( id ),
		'b-goal': () => H.editGoalWeight(),
		'm-pick': () => H.pickMeal( el.dataset.date, el.dataset.slot ),
		'm-new': () => H.editMeal( null, v ),
		'm-edit': () => H.editMeal( id ),
		'm-adjust': () => H.adjustPlan( id ),
		'm-xnew': () => H.editExtra( null ),
		'm-xedit': () => H.editExtra( id ),
		'm-cat': () => re( () => H.setMealCat( v ) ),
		'm-fcat': () => re( () => H.setFoodCat( v ) ),
		'm-copy': () => H.copyWeek(),
		'm-clear': () => H.clearWeek(),
		'gr-tick': () => H.tickGrocery( id ),
		'gr-edit': () => H.editGrocery( id ),
		'gr-del': () => H.removeGrocery( id ),
		'gr-clear': () => H.clearTicked(),
		'gr-spend': () => {
			M.editTx( null, 'out' );
			const f = document.getElementById( 'nw-dlg-form' );
			f.querySelector( '[name="label"]' ).value = __( 'Groceries', 'mizan' );
			f.querySelector( '[name="cat"]' ).value = __( 'Food', 'mizan' );
		},
		'm-targets': () => H.editTargets(),
		// Money
		'tx-new': () => M.editTx( null, v ),
		'tx-edit': () => M.editTx( id ),
		'debt-new': () => M.editDebt( null ),
		'debt-edit': () => M.editDebt( id ),
		'debt-pay': () => M.payDebt( id ),
		'tx-all': () => {
			M.ui.allTx = ! M.ui.allTx;
			rerender();
		},
		'rc-new': () => M.editRecur( null ),
		'rc-edit': () => M.editRecur( id ),
		'rc-pay': () => M.payRecur( id ),
		'w-tab': () => re( () => {
			M.setWish( 'wishTab', v );
			M.setWish( 'wishCat', 'all' );
		} ),
		'w-view': () => re( () => M.setWish( 'wishView', v ) ),
		'w-cat': () => re( () => M.setWish( 'wishCat', v ) ),
		'w-new': () => M.editWish( null ),
		'w-edit': () => M.editWish( id ),
		// Goals and decisions
		'h-new': () => HB.editHabit( null ),
		'h-edit': () => HB.editHabit( id ),
		'h-tick': () => HB.tickHabit( id, v ),
		'g-new': () => G.editGoal( null, v ),
		'g-edit': () => G.editGoal( id ),
		'v-add': () => G.addVisions(),
		'v-edit': () => G.editVision( id ),
		'd-new': () => G.editDecision( null ),
		'd-edit': () => G.editDecision( id ),
		'd-decide': () => G.editDecision( id, true ),
		// Review
		'r-prev': () => re( () => R.ui.back++ ),
		'r-next': () => re( () => ( R.ui.back = Math.max( 0, R.ui.back - 1 ) ) ),
		'r-copy': () => R.copyForClaude(),
		'r-write': () => R.writeReview( id || null ),
		'r-pick': () => R.pickSuggestion( id, Number( el.dataset.i ), v ),
	};
	if ( ! map[ act ] ) {
		return false;
	}
	map[ act ]();
	return true;
}

/** Workout inputs (kg, reps) save as you type. */
function onInput( e ) {
	const el = e.target.closest( '[data-set][data-f]' );
	if ( el ) {
		const i = Number( el.dataset.set );
		const k = ( H.activeSessionSets() || [] )[ i ];
		H.updateSet( i, { [ el.dataset.f ]: el.dataset.f === 'kg' && k ? H.toKg( el.value, k.exId ) : Number( el.value ) || 0 } );
	}
}

/** Live clocks: the session time and the rest timer. */
function tick() {
	document.querySelectorAll( '[data-since]' ).forEach( ( el ) => {
		el.textContent = clock( Date.now() - Number( el.dataset.since ) );
	} );
}

function onSubmit( e ) {
	const gro = e.target.closest( '[data-grocery]' );
	if ( gro ) {
		e.preventDefault();
		const input = gro.querySelector( 'input[name="name"]' );
		const text = input.value.trim();
		input.value = '';
		if ( text ) {
			H.addGrocery( text ).then( () => {
				const again = main.querySelector( '[data-grocery] input[name="name"]' );
				if ( again ) {
					again.focus();
				}
			} );
		}
		return;
	}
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

/** Import a content file (content.json, or a .zip with its photos). */
function openImport() {
	openDialog(
		__( 'Import', 'mizan' ),
		`<p class="mz-hint">${ esc( __( 'Choose a content.json file, or a .zip holding content.json and its photos. Everything in it is added to Mizan.', 'mizan' ) ) }</p><div class="nw-field"><input class="nw-input" type="file" name="file" accept=".zip,.json,application/zip,application/json" required></div><label class="mz-checkrow"><input type="checkbox" name="again"> ${ esc( __( 'Import again even if this file was imported before', 'mizan' ) ) }</label>` +
			`<div class="nw-dlg-actions"><span class="nw-sp"></span><button class="nw-btn nw-ghost" type="submit" value="cancel" formnovalidate>${ esc( __( 'Cancel', 'mizan' ) ) }</button><button class="nw-btn nw-primary" type="submit" value="save">${ ic( 'arrow-up-right', 15 ) }${ esc( __( 'Import', 'mizan' ) ) }</button></div>`,
		async ( data ) => {
			const file = data.get( 'file' );
			if ( ! file || ! file.size ) {
				return false;
			}
			const form = new FormData();
			form.append( 'file', file );
			if ( data.get( 'again' ) ) {
				form.append( 'again', '1' );
			}
			const btn = document.querySelector( '#nw-dlg-form button[value=save]' );
			btn.disabled = true;
			btn.lastChild.textContent = __( 'Importing…', 'mizan' );
			const res = await write( () => post( 'import', form ) );
			btn.disabled = false;
			if ( ! res ) {
				btn.lastChild.textContent = __( 'Import', 'mizan' );
				return false;
			}
			await resync();
			toast( `${ __( 'Imported', 'mizan' ) }: ${ res.tasks } ${ __( 'tasks', 'mizan' ) }, ${ res.items } ${ __( 'items', 'mizan' ) }, ${ res.photos } ${ __( 'photos', 'mizan' ) }.` );
			return true;
		}
	);
}

/** Download everything as one .zip (the shape Import reads). */
let exporting = false;
async function runExport() {
	if ( exporting ) {
		return;
	}
	exporting = true;
	toast( __( 'Preparing the export…', 'mizan' ) );
	try {
		const res = await fetch( window.mizan.restUrl + 'export', { headers: { 'X-WP-Nonce': window.mizan.nonce }, credentials: 'same-origin' } );
		if ( ! res.ok || ! ( res.headers.get( 'Content-Type' ) || '' ).includes( 'zip' ) ) {
			throw new Error( String( res.status ) );
		}
		const blob = await res.blob();
		const a = document.createElement( 'a' );
		a.href = URL.createObjectURL( blob );
		a.download = `mizan-export-${ new Date().toISOString().slice( 0, 10 ) }.zip`;
		document.body.appendChild( a );
		a.click();
		a.remove();
		setTimeout( () => URL.revokeObjectURL( a.href ), 5000 );
		toast( __( 'Export downloaded.', 'mizan' ) );
	} catch ( e ) {
		toast( __( 'The export failed. Try again.', 'mizan' ) );
	}
	exporting = false;
}

/* Phone: the More sheet (1.2.0) holds the views not in the bottom bar, plus
 * Import, Export, WordPress and, where the browser offers it, Install. */
let installPrompt = null;
const canInstall = ( on ) => {
	try {
		Alpine.store( 'mz' ).canInstall = on;
	} catch ( x ) {}
};
window.addEventListener( 'beforeinstallprompt', ( e ) => {
	e.preventDefault();
	installPrompt = e;
	canInstall( true );
} );
window.addEventListener( 'appinstalled', () => {
	installPrompt = null;
	canInstall( false );
} );
/* Desktop (owner, 2026-12-24): the sidebar's Install button. */
window.addEventListener( 'mz:install', async () => {
	if ( ! installPrompt ) {
		return;
	}
	installPrompt.prompt();
	await installPrompt.userChoice;
	installPrompt = null;
	canInstall( false );
} );
const standalone = () => window.matchMedia( '(display-mode: standalone)' ).matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test( navigator.userAgent ) || ( navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 );

function openMore() {
	const cur = Alpine.store( 'mz' ).view;
	const link = ( v ) => `<a class="nw-row mz-more-row${ v.key === cur ? ' nw-on' : '' }" href="#${ v.key }" data-close>${ ic( v.icon, 20 ) }<span class="nw-grow">${ esc( v.label ) }</span>${ ic( 'caret-right', 16 ) }</a>`;
	const act = ( ev, label, icon ) => `<button class="nw-row mz-more-row" type="button" data-more="${ ev }">${ ic( icon, 20 ) }<span class="nw-grow">${ esc( label ) }</span></button>`;
	const install = standalone()
		? ''
		: installPrompt
			? act( 'install', __( 'Install Mizan on this device', 'mizan' ), 'device-mobile' )
			: isIos()
				? `<div class="mz-more-tip">${ ic( 'device-mobile', 20 ) }<span>${ esc( __( 'To install Mizan: tap Share in Safari, then “Add to Home Screen”.', 'mizan' ) ) }</span></div>`
				: '';
	openDialog(
		__( 'More', 'mizan' ),
		`<div class="nw-list mz-morelist">${ MORE().map( link ).join( '' ) }</div>` +
			`<div class="nw-list mz-morelist">${ act( 'import', __( 'Import', 'mizan' ), 'upload-simple' ) }${ act( 'export', __( 'Export (backup)', 'mizan' ), 'download-simple' ) }<a class="nw-row mz-more-row" href="${ esc( window.mizan.adminUrl ) }">${ ic( 'arrow-square-out', 20 ) }<span class="nw-grow">WordPress</span></a></div>` +
			install,
		async () => true
	);
	const form = document.getElementById( 'nw-dlg-form' );
	form.querySelectorAll( '[data-close]' ).forEach( ( a ) => a.addEventListener( 'click', () => closeDialog() ) );
	form.querySelectorAll( '[data-more]' ).forEach( ( b ) =>
		b.addEventListener( 'click', async () => {
			const what = b.dataset.more;
			closeDialog();
			if ( what === 'install' ) {
				window.dispatchEvent( new CustomEvent( 'mz:install' ) );
			} else {
				window.dispatchEvent( new CustomEvent( 'mz:' + what ) );
			}
		} )
	);
}

export function mountViews() {
	window.addEventListener( 'mz:more', openMore );
	window.addEventListener( 'mz:repaint', () => rerender() );
	// Today's numbers open the right Health tab (owner, 2026-12-24): Gym →
	// Workout, Calories → Meals, not whichever tab was open last.
	document.addEventListener( 'click', ( e ) => {
		const a = e.target.closest( '[data-htab]' );
		if ( a ) {
			const [ tab, sub ] = a.dataset.htab.split( ':' );
			H.ui.tab = tab;
			if ( tab === 'workout' ) {
				H.ui.wk = sub;
			} else if ( tab === 'meals' ) {
				H.ui.meal = sub;
			}
		}
	}, true );
	window.addEventListener( 'mz:import', openImport );
	window.addEventListener( 'mz:export', runExport );
	main = document.getElementById( 'nw-main' );
	bind( Alpine.store( 'mz' ) );
	mountDialog();
	main.addEventListener( 'click', onClick );
	main.addEventListener( 'submit', onSubmit );
	main.addEventListener( 'input', onInput );
	main.addEventListener( 'focusout', () => setTimeout( () => {
		if ( pending !== null && ! busy() ) {
			paint( pending );
		}
	}, 0 ) );
	setInterval( tick, 1000 );
	window.addEventListener( 'resize', () => H.drawWeight() );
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
		void JSON.stringify( s.items );
		void JSON.stringify( s.settings );
		const view = s.view;
		paint( ( VIEWS[ view ] || viewToday )() );
	} );
}
