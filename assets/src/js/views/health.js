/**
 * Health: Workout (session logger and program), Body (weight, photos), Meals
 * (day plan, week plan, library, macros). Markup from the approved mockup,
 * on NovaWork's components.
 */
import { ic, icf } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc, clock, dayStart } from '../lib/format.js';
import { toast } from '../lib/ui.js';
import { store, items, item, setting, todayISO, iso, parse, fmt, cpair, gymGoal } from './model.js';
import { saveItem, deleteItem, saveSettings, moveItem, upload } from './actions.js';
import { openForm } from './form.js';
import { openDialog, closeDialog, onBack } from './dialog.js';
import { openLightbox } from './lightbox.js';

export const ui = { tab: 'workout', wk: 'session', exIdx: 0, progDay: 0, rirFor: null, range: 30, meal: 'day', mealCat: 'all', foodCat: 'all', foodQ: '' };

const RIRC = [ 'red', 'red', 'amber', 'amber', 'emerald', 'emerald', 'blue' ];
export const rirBadge = ( v ) => ( v === null || v === undefined || v === '' ? '<span class="mz-rir mz-rir-x">–</span>' : `<span class="mz-rir" style="--nw-c:var(--nw-c-${ RIRC[ Math.min( Number( v ), 6 ) ] })">${ Number( v ) >= 6 ? '6+' : Number( v ) }</span>` );
const seg = ( name, list, current, cls = '' ) =>
	`<div class="nw-tabs nw-seg${ cls ? ' ' + cls : '' }" role="tablist"><span class="nw-ind" aria-hidden="true"></span>${ list
		.map( ( [ k, l, i ] ) => `<button class="nw-tab${ current === k ? ' nw-on' : '' }" type="button" role="tab" aria-selected="${ current === k }" data-act="${ name }" data-v="${ k }">${ i ? ( current === k ? icf( i, 16 ) : ic( i, 16 ) ) : '' }${ esc( l ) }</button>` )
		.join( '' ) }</div>`;
/** Phone (owner, 2026-12-20): the sub switch as a compact icon dropdown beside the main tabs. */
const subSel = ( name, list, current ) =>
	`<select class="mz-subsel" data-nw-sel data-right="1" data-sub="${ name }" aria-label="${ esc( __( 'View', 'mizan' ) ) }">${ list.map( ( [ k, l, i ] ) => `<option value="${ k }" data-icon="${ i }"${ current === k ? ' selected' : '' }>${ esc( l ) }</option>` ).join( '' ) }</select>`;
const bar = ( main, sub ) => `<div class="nw-tbar mz-hbar">${ main }${ sub ? `<div class="mz-subwrap">${ sub }</div>` : '' }</div>`;
const empty = ( icon, title, text, button ) => `<div class="mz-wempty">${ ic( icon, 26 ) }<b>${ esc( title ) }</b><span>${ esc( text ) }</span>${ button || '' }</div>`;
const btn = ( act, label, icon, cls = '', data = '' ) => `<button class="nw-btn${ cls ? ' ' + cls : '' }" type="button" data-act="${ act }"${ data }>${ icon ? ic( icon, 15 ) : '' }${ esc( label ) }</button>`;
const exName = ( id ) => ( item( id ) || { name: __( 'Deleted exercise', 'mizan' ) } ).name;

export function viewHealth() {
	const tabs = seg( 'h-tab', [ [ 'workout', __( 'Workout', 'mizan' ), 'barbell' ], [ 'body', __( 'Body', 'mizan' ), 'heartbeat' ], [ 'meals', __( 'Meals', 'mizan' ), 'fork-knife' ] ], ui.tab, 'mz-htabs' );
	let body;
	const MV = [ [ 'day', __( 'Today', 'mizan' ), 'sun' ], [ 'week', __( 'Week', 'mizan' ), 'calendar-blank' ] ];
	const WV = [ [ 'session', __( 'Session', 'mizan' ), 'play' ], [ 'program', __( 'Program', 'mizan' ), 'list-checks' ] ];
	if ( ui.tab === 'body' ) {
		body = bar( tabs, `<span class="nw-sel mz-subghost" aria-hidden="true"><span class="nw-sel-btn">${ ic( 'play', 16 ) }${ ic( 'caret-down', 13, 'nw-caret' ) }</span></span>` ) + vBody();
	} else if ( ui.tab === 'meals' ) {
		body = bar( tabs + seg( 'm-view', MV, ui.meal, 'mz-mseg' ), subSel( 'm-view', MV, ui.meal ) ) + ( ui.meal === 'week' ? vWeek() + vGroceries() : vDay() ) + vLibrary();
	} else {
		body = bar( tabs + seg( 'wk-view', WV, ui.wk, 'mz-mseg' ), subSel( 'wk-view', WV, ui.wk ) ) + ( ui.wk === 'program' ? vProgram() : vSession() );
	}
	return `<div class="nw-view-head"><div><h1>${ esc( __( 'Health', 'mizan' ) ) }</h1><p>${ esc( __( 'Log while you do it. Your coach reads it at the end of the week.', 'mizan' ) ) }</p></div></div>` + body;
}

/* ================= Workout ================= */
const days = () => items( 'day' );
const sessions = () => items( 'session' ).sort( ( a, b ) => ( b.started || 0 ) - ( a.started || 0 ) );
const activeSession = () => sessions().find( ( s ) => ! s.finished && s.date === todayISO() ) || null;
export const activeSessionSets = () => ( activeSession() || {} ).sets;
export const activeSessionId = () => ( activeSession() || {} ).id;
const weekStart = ( d = new Date() ) => {
	const x = new Date( d );
	x.setHours( 0, 0, 0, 0 );
	x.setDate( x.getDate() - ( ( x.getDay() + 6 ) % 7 ) );
	return x;
};
const thisWeekSessions = () => sessions().filter( ( s ) => s.finished && parse( s.date ) >= weekStart() );

/** What you lifted last time for an exercise: the latest finished session that has it. */
function lastSets( exId, beforeId ) {
	const s = sessions().find( ( x ) => x.id !== beforeId && x.finished && ( x.sets || [] ).some( ( k ) => k.exId === exId && k.done && work( k ) ) );
	return s ? s.sets.filter( ( k ) => k.exId === exId && k.done && work( k ) ) : [];
}

/* Units (owner, 2026-12-19): weights are stored in kg; each exercise shows and
 * takes them in its own unit, since gyms mix kg plates and lb machines. */
const LB = 0.45359237;
export const unitOf = ( exId ) => ( ( item( exId ) || {} ).unit === 'lb' ? 'lb' : 'kg' );
const trim1 = ( n ) => String( Math.round( n * 10 ) / 10 );
/** A stored kg value shown in the exercise's unit. */
export const showW = ( kg, exId ) => ( ! kg ? '' : unitOf( exId ) === 'lb' ? trim1( kg / LB ) : trim1( kg ) );
/** A typed value in the exercise's unit, back to kg. */
export const toKg = ( v, exId ) => ( unitOf( exId ) === 'lb' ? Math.round( ( Number( v ) || 0 ) * LB * 100 ) / 100 : Number( v ) || 0 );
const work = ( k ) => ! k.warm;
/** "40 kg × 8", or "8 reps" when no weight was logged. */
const setTxt = ( kg, reps, exId ) => ( kg ? `${ showW( kg, exId ) } ${ unitOf( exId ) } × ${ reps }` : sprintf( __( '%s reps', 'mizan' ), reps ) );

/** Next time: if every set reached the top of the rep range with RIR ≥ 2, add 2.5 kg. */
function nextTime( exId, planRow ) {
	const last = lastSets( exId );
	if ( ! last.length ) {
		return null;
	}
	const top = Number( String( ( planRow && planRow.reps ) || '' ).split( /[–-]/ ).pop() ) || 0;
	const kg = Math.max( ...last.map( ( k ) => Number( k.kg ) || 0 ) );
	const hit = top && last.every( ( k ) => Number( k.reps ) >= top && ( k.rir === null || k.rir >= 2 ) );
	const step = unitOf( exId ) === 'lb' ? 5 * LB : 2.5;
	return hit ? { kg: kg + step, reps: String( planRow.reps ).split( /[–-]/ )[ 0 ], why: sprintf( /* translators: 1: reps, 2: "2.5 kg" or "5 lb". */ __( 'You hit %1$d reps on every set: add %2$s.', 'mizan' ), top, unitOf( exId ) === 'lb' ? '5 lb' : '2.5 kg' ) } : { kg, reps: '', why: __( 'Same weight: beat last time’s reps.', 'mizan' ) };
}

function vSession() {
	if ( ! days().length ) {
		return empty( 'barbell', __( 'Set up your program first', 'mizan' ), __( 'Your week of training days, then the exercises of each day.', 'mizan' ), btn( 'wk-setup', __( 'Create my 7-day split', 'mizan' ), 'plus', 'nw-primary' ) );
	}
	const s = activeSession();
	const right = sessionSide( s );
	if ( ! s ) {
		const last = sessions()[ 0 ];
		const train = days().filter( ( d ) => ! d.rest );
		const idx = last ? ( days().findIndex( ( d ) => d.id === last.dayId ) + 1 ) % days().length : 0;
		const next = days()[ idx ] || train[ 0 ];
		const opts = days()
			.map( ( d ) => `<option value="${ d.id }"${ next && d.id === next.id ? ' selected' : '' }>${ esc( d.name ) }</option>` )
			.join( '' );
		const doneToday = sessions().find( ( x ) => x.finished && x.date === todayISO() );
		return `<div class="nw-focus"><div class="nw-stack"><section class="nw-panel mz-start">${ doneToday ? `<div class="mz-coach">${ icf( 'check-circle' ) }<p>${ esc( sprintf( /* translators: %s: day name. */ __( 'Today’s session (%s) is done. Rest well.', 'mizan' ), doneToday.name ) ) }</p></div>` : '' }<h3>${ esc( __( 'Start a session', 'mizan' ) ) }</h3><p class="mz-tgt">${ esc(
			__( 'Pick the day of your program. Each set is logged as you do it.', 'mizan' )
		) }</p><div class="nw-two"><select id="mz-start-day" data-nw-sel>${ opts }</select>${ btn( 'wk-start', __( 'Start', 'mizan' ), 'play', 'nw-primary' ) }</div></section></div><div class="nw-stack nw-side">${ right }</div></div>`;
	}
	const day = item( s.dayId );
	const exIds = [ ...new Set( ( s.sets || [] ).map( ( k ) => k.exId ) ) ];
	if ( ui.exIdx >= exIds.length ) {
		ui.exIdx = 0;
	}
	const exId = exIds[ ui.exIdx ];
	const ex = item( exId ) || { name: exName( exId ), muscles: [] };
	const planRow = day && ( day.exercises || [] ).find( ( r ) => r.exId === exId );
	const setsOf = ( id ) => s.sets.map( ( k, i ) => [ k, i ] ).filter( ( [ k ] ) => k.exId === id );
	const mine = setsOf( exId );
	const workM = mine.filter( ( [ k ] ) => work( k ) );
	const doneN = workM.filter( ( [ k ] ) => k.done ).length;
	const exDone = ( id ) => setsOf( id ).every( ( [ k ] ) => k.done );
	const total = s.sets.length;
	const allDone = s.sets.filter( ( k ) => k.done ).length;
	const last = lastSets( exId, s.id );
	const nt = nextTime( exId, planRow );
	const lastDone = Math.max( 0, ...s.sets.filter( ( k ) => k.done ).map( ( k ) => k.at || 0 ) );

	const strip = `<div class="mz-exstrip" data-keepx="exstrip">${ exIds
		.map( ( id, i ) => {
			const e = item( id ) || {};
			return `<button class="mz-exthumb${ i === ui.exIdx ? ' nw-on' : '' }${ exDone( id ) ? ' mz-xdone' : '' }" type="button" data-act="wk-ex" data-v="${ i }" title="${ esc( exName( id ) ) }" aria-label="${ esc( exName( id ) ) }"><span class="mz-xpic">${ e.imgUrl ? `<img src="${ esc( e.imgUrl ) }" alt="">` : ic( 'image', 22 ) }${ exDone( id ) ? `<i class="mz-xok">${ icf( 'check-circle', 18 ) }</i>` : '' }</span></button>`;
		} )
		.join( '' ) }<button class="mz-exthumb mz-xadd" type="button" data-act="wk-add-ex" title="${ esc( __( 'Add exercise', 'mizan' ) ) }" aria-label="${ esc( __( 'Add exercise', 'mizan' ) ) }"><span class="mz-xpic">${ ic( 'plus', 22 ) }</span></button></div>`;

	const u = unitOf( exId );
	let wn = 0;
	const curI = ( mine.find( ( [ k ] ) => ! k.done ) || [] )[ 1 ];
	const rows = mine
		.map( ( [ k, i ], n ) => {
			// Warm-ups show W and are not numbered; working sets count 1, 2, 3…
			const num = k.warm ? 0 : ++wn;
			const prev = k.warm ? null : last[ num - 1 ];
			const label = k.warm ? __( 'Warm-up', 'mizan' ) : sprintf( __( 'Set %d', 'mizan' ), num );
			return (
				`<tr class="${ k.done ? 'mz-done' : '' }${ i === curI ? ' mz-cur' : '' }${ k.warm ? ' mz-warm' : '' }"><td><button class="mz-setn" type="button" data-act="wk-warm" data-v="${ i }" title="${ esc( k.warm ? __( 'Warm-up. Click to make it a working set.', 'mizan' ) : __( 'Working set. Click to make it a warm-up.', 'mizan' ) ) }" aria-label="${ esc( label ) }">${ k.warm ? 'W' : num }</button></td><td class="mz-tgtc">${ prev ? esc( setTxt( prev.kg, prev.reps, exId ) ) : '—' }</td>` +
				`<td><input class="mz-cell mz-in" inputmode="decimal" data-set="${ i }" data-f="kg" value="${ showW( k.kg, exId ) }" placeholder="${ prev ? showW( prev.kg, exId ) : u }" aria-label="${ esc( label + ', ' + u ) }"></td>` +
				`<td><input class="mz-cell mz-in" inputmode="numeric" data-set="${ i }" data-f="reps" value="${ k.reps || '' }" placeholder="${ esc( ( planRow && planRow.reps ) || ( prev ? prev.reps : '' ) ) }" aria-label="${ esc( label + ', ' + __( 'reps', 'mizan' ) ) }"></td>` +
				`<td><button class="mz-rirbtn" type="button" data-act="wk-rir" data-v="${ i }" aria-label="${ esc( label + ', RIR' ) }">${ rirBadge( k.rir ) }</button></td>` +
				`<td><button class="nw-check" type="button" data-act="wk-set" data-v="${ i }" aria-label="${ esc( label + ', ' + __( 'done', 'mizan' ) ) }">${ ic( 'check' ) }</button></td><td class="mz-delc"><button class="mz-setdel" type="button" data-act="wk-set-del" data-v="${ i }" title="${ esc( __( 'Remove this set', 'mizan' ) ) }" aria-label="${ esc( label + ', ' + __( 'remove', 'mizan' ) ) }">${ ic( 'x', 13 ) }</button></td></tr>` +
				( ui.rirFor === i
					? `<tr class="mz-rirpick"><td colspan="6"><div><span>${ esc( __( 'Reps left in the tank', 'mizan' ) ) }</span>${ [ 0, 1, 2, 3, 4, 5, 6 ].map( ( v ) => `<button type="button" data-act="wk-rirv" data-v="${ v }" aria-label="RIR ${ v }">${ rirBadge( v ) }</button>` ).join( '' ) }</div></td></tr>`
					: '' )
			);
		} )
		.join( '' );

	const left =
		`<div class="nw-panel mz-sbar"><div class="mz-sb"><small>${ esc( __( 'Session', 'mizan' ) ) }</small><b class="nw-tnum" data-since="${ s.started }">${ clock( Date.now() - s.started ) }</b></div>` +
		`<div class="mz-sb"><small>${ esc( __( 'Rest', 'mizan' ) ) }</small><b class="nw-tnum mz-rest">${ ic( 'timer', 16 ) }<span${ lastDone ? ` data-since="${ lastDone }"` : '' }>${ lastDone ? clock( Date.now() - lastDone ) : '0:00' }</span></b></div>` +
		`<div class="mz-sb mz-sbg"><small>${ esc( sprintf( /* translators: 1: day, 2: sets done, 3: all sets. */ __( '%1$s · %2$d of %3$d sets', 'mizan' ), s.name, allDone, total ) ) }</small><div class="nw-pbar"><i style="width:${ total ? Math.round( ( 100 * allDone ) / total ) : 0 }%"></i></div></div>` +
		`<div class="mz-sbacts">${ btn( 'wk-discard', __( 'Discard', 'mizan' ), 'trash', 'nw-ghost mz-icobtn', ` title="${ esc( __( 'Discard: delete this session without saving it', 'mizan' ) ) }" aria-label="${ esc( __( 'Discard', 'mizan' ) ) }"` ) }${ btn( 'wk-finish', __( 'Finish', 'mizan' ), 'flag-banner', 'nw-primary mz-icobtn', ` title="${ esc( __( 'Finish the session', 'mizan' ) ) }" aria-label="${ esc( __( 'Finish', 'mizan' ) ) }"` ) }</div>` +
		`</div>` +
		strip +
		( exId
			? `<section class="nw-panel mz-exp"><div class="mz-exh"><div><h2>${ esc( ex.name ) }</h2><p>${ esc(
				sprintf( /* translators: 1: set number, 2: sets, 3: plan like "3 × 8–12". */ __( 'Set %1$d of %2$d', 'mizan' ), Math.min( doneN + 1, workM.length ), workM.length ) + ( planRow ? ` · ${ planRow.sets } × ${ planRow.reps }${ planRow.rir ? ' · RIR ' + String( planRow.rir ).split( ',' )[ 0 ] : '' }` : '' )
			) }</p></div></div>` +
			`<div class="mz-chips">${ btn( 'wk-info', __( 'Info', 'mizan' ), 'info', 'nw-sm', ` data-id="${ exId }"` ) }${ btn( 'wk-swap', __( 'Swap', 'mizan' ), 'swap', 'nw-sm' ) }${ btn( 'wk-history', __( 'History', 'mizan' ), 'clock-counter-clockwise', 'nw-sm', ` data-id="${ exId }"` ) }</div>` +
			( nt && nt.kg ? `<div class="mz-gain">${ ic( 'trend-up', 18 ) }<div class="nw-grow"><small>${ esc( __( 'Next time', 'mizan' ) ) }</small><b>${ esc( showW( nt.kg, exId ) + ' ' + unitOf( exId ) + ( nt.reps ? ' × ' + nt.reps : '' ) ) }</b></div><span>${ esc( nt.why ) }</span></div>` : '' ) +
			`<table class="mz-sets mz-sets2"><thead><tr><th>${ esc( __( 'Set', 'mizan' ) ) }</th><th>${ esc( __( 'Last time', 'mizan' ) ) }</th><th><button class="mz-unit" type="button" data-act="wk-unit" data-id="${ exId }" title="${ esc( __( 'Switch between kg and lb for this exercise', 'mizan' ) ) }"><b${ u === 'kg' ? ' class="nw-on"' : '' }>kg</b><b${ u === 'lb' ? ' class="nw-on"' : '' }>lb</b></button></th><th>${ esc( __( 'Reps', 'mizan' ) ) }</th><th>RIR</th><th>${ ic( 'check', 14 ) }</th><th class="mz-delc"><span class="nw-vh">${ esc( __( 'Remove', 'mizan' ) ) }</span></th></tr></thead><tbody>${ rows }</tbody></table>` +
			`<div class="mz-exfoot">${ btn( 'wk-add-set', __( 'Add set', 'mizan' ), 'plus', 'nw-sm' ) }<span class="mz-rirkey">RIR ${ [ 0, 2, 4, 6 ].map( rirBadge ).join( '' ) }<span>${ esc( __( 'failure → easy', 'mizan' ) ) }</span></span></div></section>`
			: empty( 'barbell', __( 'No exercises in this session', 'mizan' ), __( 'Add one with +, or add exercises to this day in Program.', 'mizan' ) ) );
	return `<div class="nw-focus"><div class="nw-stack">${ left }</div><div class="nw-stack nw-side">${ right }</div></div>`;
}

function sessionSide( s ) {
	const week = thisWeekSessions();
	const vol = week.reduce( ( a, x ) => a + ( x.sets || [] ).filter( ( k ) => k.done && work( k ) ).reduce( ( b, k ) => b + ( Number( k.kg ) || 0 ) * ( Number( k.reps ) || 0 ), 0 ), 0 );
	const upNext = s ? [ ...new Set( s.sets.map( ( k ) => k.exId ) ) ].slice( ui.exIdx + 1 ) : [];
	// Personal records: best weight per exercise, most recent first.
	const best = {};
	sessions()
		.slice()
		.reverse()
		.forEach( ( x ) => ( x.sets || [] ).filter( ( k ) => k.done && k.kg && work( k ) ).forEach( ( k ) => {
			if ( ! best[ k.exId ] || k.kg > best[ k.exId ].kg || ( k.kg === best[ k.exId ].kg && k.reps > best[ k.exId ].reps ) ) {
				best[ k.exId ] = { kg: k.kg, reps: k.reps, date: x.date };
			}
		} ) );
	const prs = Object.entries( best ).sort( ( a, b ) => ( b[ 1 ].date > a[ 1 ].date ? 1 : -1 ) ).slice( 0, 4 );
	return (
		`<section><div class="nw-label">${ esc( __( 'This week', 'mizan' ) ) }</div><div class="nw-kpis" style="margin-top:0;grid-template-columns:repeat(2,minmax(0,1fr))"><div class="nw-kpi"><span>${ esc( __( 'Sessions', 'mizan' ) ) }</span><b>${ week.length } / ${ gymGoal() }</b><small>${ esc(
			sprintf( /* translators: %d: minimum sessions. */ __( 'Minimum %d', 'mizan' ), setting( 'gymMin' ) || 3 )
		) }</small></div><div class="nw-kpi"><span>${ esc( __( 'Volume', 'mizan' ) ) }</span><b>${ Math.round( vol ).toLocaleString() } kg</b><small>${ esc( __( 'kg × reps, done sets', 'mizan' ) ) }</small></div></div></section>` +
		( week.length ? `<section><div class="nw-label">${ esc( __( 'Sessions this week', 'mizan' ) ) }<span class="nw-n">${ week.length }</span></div><div class="nw-list">${ week
			.map( ( x ) => `<div class="nw-row mz-sesrow"><span class="nw-due">${ esc( fmt( x.date ) ) }</span><span class="nw-grow">${ esc( x.name ) }</span><span class="mz-sesn">${ esc( sprintf( __( '%d sets', 'mizan' ), ( x.sets || [] ).filter( ( k ) => k.done && work( k ) ).length ) ) }</span><button class="nw-iconbtn" type="button" data-act="wk-del" data-id="${ x.id }" aria-label="${ esc( sprintf( __( 'Delete the session of %s', 'mizan' ), fmt( x.date ) ) ) }">${ ic( 'trash', 15 ) }</button></div>` )
			.join( '' ) }</div></section>` : '' ) +
		( s ? `<section><div class="nw-label">${ esc( __( 'Up next', 'mizan' ) ) }</div><div class="nw-list">${ upNext.length ? upNext.map( ( id ) => `<div class="nw-row">${ ic( 'barbell' ) }<span class="nw-grow">${ esc( exName( id ) ) }</span><span class="nw-due">${ s.sets.filter( ( k ) => k.exId === id ).length } ${ esc( __( 'sets', 'mizan' ) ) }</span></div>` ).join( '' ) : `<div class="nw-row">${ ic( 'check' ) }<span class="nw-grow">${ esc( __( 'Last exercise of the session', 'mizan' ) ) }</span></div>` }</div></section>` : '' ) +
		`<section><div class="nw-label">${ esc( __( 'Personal records', 'mizan' ) ) }</div>${ prs.length ? `<div class="nw-list">${ prs.map( ( [ id, p ] ) => `<div class="nw-row"><span class="nw-badge nw-done">PR</span><span class="nw-grow">${ esc( exName( Number( id ) ) + ' · ' + setTxt( p.kg, p.reps, Number( id ) ) ) }</span><span class="nw-due">${ esc( fmt( p.date ) ) }</span></div>` ).join( '' ) }</div>` : `<div class="nw-empty">${ ic( 'trend-up' ) }${ esc( __( 'Your records appear after your first sessions.', 'mizan' ) ) }</div>` }</section>`
	);
}

function vProgram() {
	const list = days();
	if ( ! list.length ) {
		return empty( 'list-checks', __( 'No program yet', 'mizan' ), __( 'Start from your split: Upper / Lower / Rest / Upper / Lower / Rest / Shoulders & Arms.', 'mizan' ), btn( 'wk-setup', __( 'Create my 7-day split', 'mizan' ), 'plus', 'nw-primary' ) );
	}
	if ( ui.progDay >= list.length ) {
		ui.progDay = 0;
	}
	const tabs = `<div class="nw-tabs nw-line mz-ptabs" role="tablist" aria-label="${ esc( __( 'Program days', 'mizan' ) ) }"><span class="nw-ind" aria-hidden="true"></span>${ list
		.map( ( d, i ) => `<button class="nw-tab${ i === ui.progDay ? ' nw-on' : '' }" type="button" role="tab" aria-selected="${ i === ui.progDay }" data-act="wk-pday" data-v="${ i }" title="${ esc( sprintf( __( 'Day %d', 'mizan' ), i + 1 ) ) }">${ esc( d.name ) }</button>` )
		.join( '' ) }</div>`;
	const head = `<div class="nw-view-head" style="margin:0 0 16px"><div><h2 class="mz-h2">${ esc( __( 'Your program', 'mizan' ) ) }</h2><p>${ esc( sprintf( /* translators: 1: days, 2: training days. */ __( '%1$d-day cycle · %2$d training days. Weeks 1–4, then deload.', 'mizan' ), list.length, list.filter( ( d ) => ! d.rest ).length ) ) }</p></div><div class="nw-acts">${ btn( 'wk-day-edit', __( 'Edit day', 'mizan' ), 'pencil-simple' ) }${ btn( 'wk-exercises', __( 'Exercises', 'mizan' ), 'barbell' ) }</div></div>`;
	return head + tabs + `<div id="mz-pbody">${ programBody() }</div>`;
}

export function programBody() {
	const d = days()[ ui.progDay ];
	if ( ! d ) {
		return '';
	}
	if ( d.rest ) {
		return empty( 'moon-stars', __( 'Rest day', 'mizan' ), __( 'Walk, stretch, sleep by 23:00. Muscle grows on rest days.', 'mizan' ) );
	}
	const rows = d.exercises || [];
	return (
		`<div class="nw-label" style="margin-top:22px">${ esc( sprintf( __( '%d exercises', 'mizan' ), rows.length ) ) }${ btn( 'wk-plan-add', __( 'Add exercise', 'mizan' ), 'plus', 'nw-sm nw-primary' ).replace( 'class="nw-btn', 'style="letter-spacing:0;text-transform:none" class="nw-btn' ) }</div>` +
		( rows.length
			? `<div class="mz-pex" data-pzone>${ rows
				.map( ( r, i ) => {
					const e = item( r.exId ) || { name: exName( r.exId ), muscles: [] };
					const rir = String( r.rir || '2,2,2,1' ).split( ',' ).map( ( x ) => x.trim() );
					const mv = ( dir, icon, label, off ) => `<button class="nw-iconbtn nw-sqbtn mz-pmv" type="button" data-act="wk-plan-move" data-v="${ i }:${ dir }" aria-label="${ esc( sprintf( label, e.name ) ) }"${ off ? ' disabled' : '' }>${ ic( icon, 16 ) }</button>`;
					return `<article class="nw-panel mz-pexi" draggable="true" data-pdrag data-v="${ i }"><header><span class="mz-grip" aria-hidden="true" title="${ esc( __( 'Drag to reorder', 'mizan' ) ) }">${ ic( 'dots-six-vertical' ) }</span><span class="mz-pxi">${ e.imgUrl ? `<img src="${ esc( e.imgUrl ) }" alt="">` : ic( 'image', 20 ) }</span><div class="nw-grow"><b>${ esc( e.name ) }</b></div>${ mv( -1, 'arrow-up', __( 'Move %s up', 'mizan' ), i === 0 ) }${ mv( 1, 'arrow-down', __( 'Move %s down', 'mizan' ), i === rows.length - 1 ) }<button class="nw-iconbtn nw-sqbtn" type="button" data-act="wk-plan-edit" data-v="${ i }" aria-label="${ esc(
						sprintf( __( 'Edit %s', 'mizan' ), e.name )
					) }">${ ic( 'dots-three-vertical', 16 ) }</button></header><div class="mz-weeks">${ [ 0, 1, 2, 3 ]
						.map( ( w ) => `<div class="mz-week1"><b>${ esc( sprintf( __( 'Week %d', 'mizan' ), w + 1 ) ) }</b>${ Array.from( { length: r.sets || 3 }, ( _, k ) => `<div class="mz-wset"><span class="mz-setn">${ k + 1 }</span><span>${ esc( ( r.reps || '8–12' ) + ' ' + __( 'reps', 'mizan' ) ) }</span>${ rirBadge( rir[ w ] ?? rir[ rir.length - 1 ] ) }</div>` ).join( '' ) }</div>` )
						.join( '' ) }</div></article>`;
				} )
				.join( '' ) }</div>`
			: empty( 'barbell', __( 'No exercises on this day', 'mizan' ), __( 'Add the exercises you do, with sets, reps and RIR.', 'mizan' ) ) )
	);
}


/* Program order (owner, 2026-12-24): drag a card on a computer, or the
 * up / down arrows anywhere (touch screens have no drag and drop). */
export function movePlanRow( from, to ) {
	const d = days()[ ui.progDay ];
	const rows = ( ( d && d.exercises ) || [] ).slice();
	if ( ! d || from === to || to < 0 || to >= rows.length ) {
		return;
	}
	rows.splice( to, 0, rows.splice( from, 1 )[ 0 ] );
	saveItem( 'day', d.id, { exercises: rows } );
}

export function wireProgramDrag( root ) {
	const zone = root.querySelector( '[data-pzone]' );
	if ( ! zone ) {
		return;
	}
	let dragEl = null;
	zone.addEventListener( 'dragstart', ( e ) => {
		dragEl = e.target.closest( '[data-pdrag]' );
		if ( dragEl ) {
			dragEl.classList.add( 'nw-dragging' );
			e.dataTransfer.effectAllowed = 'move';
			try {
				e.dataTransfer.setData( 'text/plain', dragEl.dataset.v );
			} catch ( x ) {}
		}
	} );
	zone.addEventListener( 'dragover', ( e ) => {
		const over = dragEl && e.target.closest( '[data-pdrag]' );
		e.preventDefault();
		if ( ! over || over === dragEl ) {
			return;
		}
		const r = over.getBoundingClientRect();
		zone.insertBefore( dragEl, e.clientY > r.top + r.height / 2 ? over.nextSibling : over );
	} );
	zone.addEventListener( 'drop', ( e ) => e.preventDefault() );
	zone.addEventListener( 'dragend', () => {
		if ( ! dragEl ) {
			return;
		}
		dragEl.classList.remove( 'nw-dragging' );
		const from = Number( dragEl.dataset.v );
		const to = [ ...zone.querySelectorAll( '[data-pdrag]' ) ].indexOf( dragEl );
		dragEl = null;
		movePlanRow( from, to );
	} );
}

/* ---------- workout actions ---------- */
export async function setupSplit() {
	const names = [ 'Upper A', 'Lower A', 'Rest', 'Upper B', 'Lower B', 'Rest', 'Shoulders & Arms' ];
	for ( const n of names ) {
		await saveItem( 'day', null, { name: n, rest: n === 'Rest', exercises: [] } );
	}
	toast( __( 'Your 7-day split is ready. Add exercises to each day.', 'mizan' ) );
}

export function startSession( dayId ) {
	const d = item( dayId );
	if ( ! d ) {
		return;
	}
	const sets = [];
	( d.exercises || [] ).forEach( ( r ) => {
		const last = lastSets( r.exId );
		for ( let k = 0; k < ( r.sets || 3 ); k++ ) {
			sets.push( { exId: r.exId, kg: last[ k ] ? last[ k ].kg : last.length ? last[ last.length - 1 ].kg : 0, reps: 0, rir: null, done: false } );
		}
	} );
	ui.exIdx = 0;
	return saveItem( 'session', null, { date: todayISO(), dayId, name: d.name, started: Date.now(), finished: 0, sets } );
}

let saveTimer = null;
/** Change one set; saved after a short pause so typing stays smooth. */
export function updateSet( i, patch, now ) {
	const s = activeSession();
	if ( ! s ) {
		return;
	}
	const sets = s.sets.map( ( k, j ) => ( j === i ? Object.assign( {}, k, patch ) : k ) );
	const next = Object.assign( {}, s, { sets } );
	store().upsert( 'items', next );
	clearTimeout( saveTimer );
	const run = () => saveItem( 'session', s.id, { sets: sets.map( ( k ) => ( { exId: k.exId, kg: k.kg, reps: k.reps, rir: k.rir, done: k.done, warm: !! k.warm, at: k.at || 0 } ) ) } );
	if ( now ) {
		run();
	} else {
		saveTimer = setTimeout( run, 600 );
	}
}

export function toggleSet( i ) {
	const s = activeSession();
	const k = s && s.sets[ i ];
	if ( ! k ) {
		return;
	}
	const row = document.querySelector( `[data-set="${ i }"][data-f="kg"]` );
	const reps = document.querySelector( `[data-set="${ i }"][data-f="reps"]` );
	const patch = { done: ! k.done, at: Date.now() };
	if ( row ) {
		patch.kg = toKg( row.value || row.placeholder, k.exId );
	}
	if ( reps ) {
		patch.reps = Number( reps.value || String( reps.placeholder ).split( /[–-]/ )[ 0 ] ) || 0;
	}
	if ( patch.done && ( k.rir === null || k.rir === undefined ) ) {
		patch.rir = 2;
	}
	updateSet( i, patch, true );
}

export const setRir = ( i, v ) => updateSet( i, { rir: v }, true );
export const toggleWarm = ( i ) => {
	const s = activeSession();
	return s && s.sets[ i ] && updateSet( i, { warm: ! s.sets[ i ].warm }, true );
};
/** Switch one exercise between kg and lb; stored weights stay in kg. */
export const toggleUnit = ( exId ) => {
	const e = item( exId );
	return e && saveItem( 'exercise', exId, { unit: unitOf( exId ) === 'lb' ? 'kg' : 'lb' } );
};

export function addSet() {
	const s = activeSession();
	if ( ! s ) {
		return;
	}
	const exIds = [ ...new Set( s.sets.map( ( k ) => k.exId ) ) ];
	const exId = exIds[ ui.exIdx ];
	const mine = s.sets.filter( ( k ) => k.exId === exId );
	const lastI = s.sets.lastIndexOf( mine[ mine.length - 1 ] );
	const sets = s.sets.slice();
	sets.splice( lastI + 1, 0, { exId, kg: mine.length ? mine[ mine.length - 1 ].kg : 0, reps: 0, rir: null, done: false } );
	saveItem( 'session', s.id, { sets } );
}

/** Remove a set added by mistake (owner, 2026-12-20); a set with data asks first. */
export function removeSet( i ) {
	const s = activeSession();
	const k = s && s.sets[ i ];
	if ( ! k ) {
		return;
	}
	if ( ( k.done || k.kg || k.reps ) && ! window.confirm( __( 'Remove this set and what you logged in it?', 'mizan' ) ) ) {
		return;
	}
	const sets = s.sets.slice();
	sets.splice( i, 1 );
	saveItem( 'session', s.id, { sets }, __( 'Set removed.', 'mizan' ) );
}

export function finishSession() {
	const s = activeSession();
	if ( s ) {
		saveItem( 'session', s.id, { finished: Date.now() }, __( 'Session saved. Well done.', 'mizan' ) );
	}
}

/* Muscle filter in the exercise list (owner, 2026-12-24). An exercise shows
 * under a group when one of its muscles names it ("Front delts" counts as
 * Shoulders, "Lats" as Back). */
const MUSCLE_GROUPS = () => [
	[ 'all', __( 'All', 'mizan' ), [] ],
	// Biceps and triceps share one filter (owner, 2026-12-25).
	[ 'arms', __( 'Arms', 'mizan' ), [ 'bicep', 'tricep', 'brachialis', 'forearm', 'arm' ] ],
	[ 'shoulders', __( 'Shoulders', 'mizan' ), [ 'shoulder', 'delt' ] ],
	[ 'legs', __( 'Legs', 'mizan' ), [ 'leg', 'quad', 'hamstring', 'glute', 'calf', 'calves', 'adductor', 'abductor' ] ],
	[ 'abs', __( 'Abs', 'mizan' ), [ 'abs', 'core', 'oblique' ] ],
	[ 'chest', __( 'Chest', 'mizan' ), [ 'chest', 'pec' ] ],
	[ 'back', __( 'Back', 'mizan' ), [ 'back', 'lat', 'trap', 'rhomboid' ] ],
];
const inGroup = ( e, key ) => {
	const g = MUSCLE_GROUPS().find( ( x ) => x[ 0 ] === key );
	if ( ! g || key === 'all' ) {
		return true;
	}
	const ms = ( e.muscles || [] ).map( ( m ) => String( m ).toLowerCase() );
	return ms.some( ( m ) => g[ 2 ].some( ( w ) => m.split( /[^a-z]+/ ).some( ( word ) => word.startsWith( w ) ) ) );
};
let pickGroup = 'all';

/* manage = Your exercises: a row opens the exercise for editing and Save /
 * Cancel come back to this list, with the same filter (owner, 2026-12-25). */
export function pickExercise( title, onPick, manage = false ) {
	const list = items( 'exercise' );
	const groups = MUSCLE_GROUPS().filter( ( g ) => g[ 0 ] === 'all' || list.some( ( e ) => inGroup( e, g[ 0 ] ) ) );
	if ( ! groups.some( ( g ) => g[ 0 ] === pickGroup ) ) {
		pickGroup = 'all';
	}
	const chips = list.length
		? `<div class="mz-xfil" role="group" aria-label="${ esc( __( 'Filter by muscle', 'mizan' ) ) }">${ groups.map( ( [ k, l ] ) => `<button type="button" class="${ k === pickGroup ? 'nw-on' : '' }" aria-pressed="${ k === pickGroup }" data-group="${ k }">${ esc( l ) }<span class="mz-cn">${ k === 'all' ? list.length : list.filter( ( e ) => inGroup( e, k ) ).length }</span></button>` ).join( '' ) }</div>`
		: '';
	const rows = list.length
		? `<div class="nw-list mz-picklist">${ list.map( ( e ) => `<button class="nw-row" type="button" data-pick="${ e.id }"${ inGroup( e, pickGroup ) ? '' : ' hidden' }><span class="mz-wthumb">${ e.imgUrl ? `<img src="${ esc( e.imgUrl ) }" alt="">` : ic( 'barbell' ) }</span><span class="nw-grow"><b>${ esc( e.name ) }</b><small>${ esc( ( e.muscles || [] ).join( ', ' ) ) }</small></span></button>` ).join( '' ) }</div>`
		: `<div class="nw-empty">${ ic( 'barbell' ) }${ esc( __( 'No exercises yet. Create your first one.', 'mizan' ) ) }</div>`;
	openDialog( title, chips + rows + `<div class="nw-dlg-actions"><button class="nw-btn" type="button" data-new-ex>${ ic( 'plus', 15 ) }${ esc( __( 'New exercise', 'mizan' ) ) }</button><span class="nw-sp"></span><button class="nw-btn nw-ghost" type="submit" value="cancel" formnovalidate>${ esc( __( 'Close', 'mizan' ) ) }</button></div>`, async () => true );
	const form = document.getElementById( 'nw-dlg-form' );
	form.querySelectorAll( '[data-group]' ).forEach( ( b ) => b.addEventListener( 'click', () => {
		pickGroup = b.dataset.group;
		form.querySelectorAll( '[data-group]' ).forEach( ( x ) => {
			x.classList.toggle( 'nw-on', x === b );
			x.setAttribute( 'aria-pressed', String( x === b ) );
		} );
		form.querySelectorAll( '[data-pick]' ).forEach( ( r ) => {
			r.hidden = ! inGroup( item( Number( r.dataset.pick ) ) || {}, pickGroup );
		} );
	} ) );
	const reopen = () => pickExercise( title, onPick, manage );
	form.querySelectorAll( '[data-pick]' ).forEach( ( b ) => b.addEventListener( 'click', () => {
		if ( manage ) {
			editExercise( Number( b.dataset.pick ) );
			onBack( reopen );
			return;
		}
		closeDialog();
		onPick( Number( b.dataset.pick ) );
	} ) );
	form.querySelector( '[data-new-ex]' ).addEventListener( 'click', () => {
		if ( manage ) {
			editExercise( null );
			onBack( reopen );
			return;
		}
		editExercise( null, ( id ) => onPick( id ) );
	} );
}

export function editExercise( id, then ) {
	const e = id ? item( id ) : { name: '', muscles: [], img: 0, notes: '' };
	openForm( {
		title: id ? __( 'Edit exercise', 'mizan' ) : __( 'New exercise', 'mizan' ),
		fields: [
			{ name: 'name', label: __( 'Name', 'mizan' ), required: true, big: true, autofocus: true, placeholder: __( 'e.g. Bench press', 'mizan' ) },
			{ name: 'img', label: __( 'Photo', 'mizan' ), type: 'image', url: e.imgUrl },
			{ name: 'muscles', label: __( 'Muscles (one per line)', 'mizan' ), type: 'lines', placeholder: 'Chest\nTriceps' },
			{ name: 'notes', label: __( 'Notes (form cues, video link…)', 'mizan' ), type: 'textarea' },
		],
		values: e,
		save: async ( v ) => {
			const saved = await saveItem( 'exercise', id, v );
			if ( saved && then ) {
				setTimeout( () => then( saved.id ), 0 );
			}
			return saved;
		},
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}

export function editPlanRow( dayIdx, rowIdx ) {
	const d = days()[ dayIdx ];
	const rows = ( d.exercises || [] ).slice();
	const r = rowIdx === null ? null : rows[ rowIdx ];
	const open = ( exId, row ) =>
		openForm( {
			title: exName( exId ),
			fields: [
				{ name: 'sets', label: __( 'Sets', 'mizan' ), type: 'number', step: 1, half: true },
				{ name: 'reps', label: __( 'Reps', 'mizan' ), half: true, placeholder: '8–12' },
				{ name: 'rir', label: __( 'RIR for weeks 1–4 (comma-separated)', 'mizan' ), placeholder: '3,2,2,1' },
				{ type: 'html', html: `<div class="nw-field"><button class="nw-btn nw-sm" type="button" data-edit-ex="${ exId }">${ ic( 'pencil-simple', 14 ) }${ esc( __( 'Edit the exercise (name, photo, muscles)', 'mizan' ) ) }</button></div>` },
			],
			values: row || { sets: 3, reps: '8–12', rir: '3,2,2,1' },
			save: ( v ) => {
				const next = { exId, sets: Math.max( 1, Math.round( v.sets ) || 3 ), reps: v.reps || '8–12', rir: v.rir };
				if ( rowIdx === null ) {
					rows.push( next );
				} else {
					rows[ rowIdx ] = next;
				}
				return saveItem( 'day', d.id, { exercises: rows } );
			},
			remove:
				rowIdx === null
					? null
					: () => {
						rows.splice( rowIdx, 1 );
						return saveItem( 'day', d.id, { exercises: rows } );
					},
			wire: ( form ) => form.querySelector( '[data-edit-ex]' ).addEventListener( 'click', () => editExercise( exId ) ),
		} );
	if ( r ) {
		open( r.exId, r );
	} else {
		pickExercise( __( 'Add an exercise', 'mizan' ), ( exId ) => open( exId, null ) );
	}
}

export function editDay( dayIdx ) {
	const d = days()[ dayIdx ];
	openForm( {
		title: __( 'Edit day', 'mizan' ),
		fields: [
			{ name: 'name', label: __( 'Name', 'mizan' ), required: true },
			{ name: 'rest', label: __( 'Kind', 'mizan' ), type: 'select', options: [ [ '0', __( 'Training day', 'mizan' ) ], [ '1', __( 'Rest day', 'mizan' ) ] ] },
		],
		values: { name: d.name, rest: d.rest ? '1' : '0' },
		save: ( v ) => saveItem( 'day', d.id, { name: v.name, rest: v.rest === '1' } ),
	} );
}

export function exerciseHistory( exId ) {
	const rows = sessions()
		.filter( ( s ) => ( s.sets || [] ).some( ( k ) => k.exId === exId && k.done ) )
		.slice( 0, 12 )
		.map( ( s ) => `<div class="nw-row"><span class="nw-due">${ esc( fmt( s.date ) ) }</span><span class="nw-grow">${ esc( s.sets.filter( ( k ) => k.exId === exId && k.done ).map( ( k ) => `${ k.warm ? 'W ' : '' }${ showW( k.kg, exId ) }×${ k.reps }` ).join( ' · ' ) + ' ' + unitOf( exId ) ) }</span></div>` )
		.join( '' );
	openDialog( exName( exId ), ( rows ? `<div class="nw-list">${ rows }</div>` : `<div class="nw-empty">${ esc( __( 'No sets logged yet.', 'mizan' ) ) }</div>` ) + `<div class="nw-dlg-actions"><span class="nw-sp"></span><button class="nw-btn nw-ghost" type="submit" value="cancel" formnovalidate>${ esc( __( 'Close', 'mizan' ) ) }</button></div>`, async () => true );
}

export function addExerciseToSession() {
	const s = activeSession();
	pickExercise( __( 'Add an exercise', 'mizan' ), ( exId ) => {
		const sets = s.sets.concat( [ 0, 1, 2 ].map( () => ( { exId, kg: 0, reps: 0, rir: null, done: false } ) ) );
		ui.exIdx = new Set( sets.map( ( k ) => k.exId ) ).size - 1;
		saveItem( 'session', s.id, { sets } );
	} );
}

export function swapExercise() {
	const s = activeSession();
	const exIds = [ ...new Set( s.sets.map( ( k ) => k.exId ) ) ];
	const from = exIds[ ui.exIdx ];
	pickExercise( __( 'Swap for', 'mizan' ), ( exId ) => saveItem( 'session', s.id, { sets: s.sets.map( ( k ) => ( k.exId === from && ! k.done ? Object.assign( {}, k, { exId } ) : k ) ) } ) );
}

/* ================= Body ================= */
const weights = () => items( 'weight' ).sort( ( a, b ) => ( a.date < b.date ? -1 : 1 ) );

function vBody() {
	const all = weights();
	const from = new Date();
	from.setDate( from.getDate() - ui.range );
	const shown = all.filter( ( w ) => parse( w.date ) >= from );
	const cur = all.length ? all[ all.length - 1 ].kg : 0;
	const month = all.filter( ( w ) => parse( w.date ) >= new Date( Date.now() - 30 * 864e5 ) );
	const chg = month.length > 1 ? ( month[ month.length - 1 ].kg - month[ 0 ].kg ).toFixed( 1 ) : '0.0';
	const weeksAvg = [ 3, 2, 1, 0 ].map( ( n ) => {
		const s = weekStart();
		s.setDate( s.getDate() - 7 * n );
		const e = new Date( s );
		e.setDate( e.getDate() + 7 );
		const ws = all.filter( ( w ) => parse( w.date ) >= s && parse( w.date ) < e );
		return { from: s, avg: ws.length ? ws.reduce( ( a, w ) => a + w.kg, 0 ) / ws.length : null };
	} );
	// Progress photos (owner, 2026-12-20): several per month; a click opens the slider.
	const photo = ( m, label ) => {
		const ps = photosOf( m );
		return `<div class="mz-pmonth"><div class="mz-pmh"><b>${ esc( label ) }</b><span>${ ps.length ? esc( sprintf( _n1( ps.length ), ps.length ) ) : '' }</span></div><div class="mz-pgrid">${ ps
			.map( ( p ) => `<button class="mz-pthumb" type="button" data-act="b-view" data-id="${ p.id }" aria-label="${ esc( sprintf( __( 'Open photo of %s', 'mizan' ), label ) ) }"><img src="${ esc( p.imgUrl ) }" alt="" loading="lazy"></button>` )
			.join( '' ) }<button class="mz-pthumb mz-padd" type="button" data-act="b-photo" data-v="${ m }" aria-label="${ esc( sprintf( __( 'Add photos to %s', 'mizan' ), label ) ) }">${ ic( ps.length ? 'plus' : 'camera', 20 ) }${ ps.length ? '' : `<span>${ esc( __( 'Add photos', 'mizan' ) ) }</span>` }</button></div></div>`;
	};
	const now = new Date();
	const prev = new Date( now.getFullYear(), now.getMonth() - 1, 1 );
	const mKey = ( d ) => d.getFullYear() + '-' + String( d.getMonth() + 1 ).padStart( 2, '0' );
	const mName = ( d ) => d.toLocaleDateString( undefined, { month: 'long' } );
	const goal = setting( 'goalKg' );

	const left =
		`<div class="nw-panel mz-wcard"><div class="mz-whead"><div><small>${ esc( __( 'Current (kg)', 'mizan' ) ) }</small><b class="nw-tnum${ cur ? '' : ' mz-none' }">${ cur ? cur.toFixed( 1 ) : '—' }</b>${ shown.length > 1 ? `<span class="mz-wchg">${ esc( { 30: __( 'Last 30 days', 'mizan' ), 90: __( 'Last 3 months', 'mizan' ), 365: __( 'Last year', 'mizan' ) }[ ui.range ] || '' ) } <i>${ ic( chg >= 0 ? 'caret-up' : 'caret-down', 12 ) }${ chg >= 0 ? '+' : '' }${ chg }</i></span>` : all.length ? '' : `<span class="mz-wchg mz-hint">${ esc( __( 'No entries yet', 'mizan' ) ) }</span>` }</div>${ btn( 'b-log', __( 'Log', 'mizan' ), 'plus', 'nw-primary mz-log' ) }</div>` +
		`<div class="mz-wtools">${ seg( 'b-range', [ [ 30, __( '30 days', 'mizan' ) ], [ 90, __( '3 months', 'mizan' ) ], [ 365, __( '1 year', 'mizan' ) ] ], ui.range ) }<span class="mz-legend"><i class="mz-lg-d"></i>${ esc( __( 'Daily', 'mizan' ) ) }<i class="mz-lg-a"></i>${ esc( __( 'Weekly average', 'mizan' ) ) }${ goal ? `<i class="mz-lg-g"></i>${ esc( __( 'Goal', 'mizan' ) ) }` : '' }</span></div>` +
		( shown.length > 1 ? `<div class="mz-chart mz-chart2" id="mz-chart"></div>` : `<div class="mz-wempty" style="padding:40px 0">${ ic( 'heartbeat', 26 ) }<b>${ esc( __( 'Log your weight a few mornings', 'mizan' ) ) }</b><span>${ esc( __( 'The chart appears from the second entry. Same time, after the toilet, before breakfast.', 'mizan' ) ) }</span></div>` ) +
		`</div><div class="nw-kpis" style="margin-top:0">${ weeksAvg
			.map( ( w, i ) => `<div class="nw-kpi"><span>${ esc( sprintf( __( 'Week of %s', 'mizan' ), w.from.toLocaleDateString( undefined, { day: 'numeric', month: 'short' } ) ) ) }</span><b>${ w.avg ? w.avg.toFixed( 1 ) + ' kg' : '—' }</b><small>${ esc( i && w.avg && weeksAvg[ i - 1 ].avg ? ( w.avg - weeksAvg[ i - 1 ].avg >= 0 ? '+' : '' ) + ( w.avg - weeksAvg[ i - 1 ].avg ).toFixed( 1 ) + ' kg' : __( 'weekly average', 'mizan' ) ) }</small></div>` )
			.join( '' ) }</div>`;
	const right =
		`<div class="nw-panel"><h3>${ esc( __( 'Progress photos', 'mizan' ) ) }<span>${ esc( __( 'Same place, same light', 'mizan' ) ) }</span></h3><div class="mz-photos2">${ photo( mKey( prev ), mName( prev ) ) }${ photo( mKey( now ), mName( now ) ) }</div></div>` +
		`<div class="nw-panel"><h3>${ esc( __( 'Goal weight', 'mizan' ) ) }<span>${ goal ? esc( goal + ' kg' ) : esc( __( 'Not set', 'mizan' ) ) }</span></h3>${ btn( 'b-goal', goal ? __( 'Change goal', 'mizan' ) : __( 'Set a goal', 'mizan' ), 'target', 'nw-sm' ) }</div>` +
		`<div class="nw-panel"><h3>${ esc( __( 'Recent entries', 'mizan' ) ) }<span>${ all.length }</span></h3>${ all.length ? `<div class="nw-log">${ all
			.slice( -6 )
			.reverse()
			.map( ( w ) => `<button class="nw-row mz-rowbtn" type="button" data-act="b-edit" data-id="${ w.id }"><span class="nw-grow">${ esc( fmt( w.date ) ) }</span><span class="mz-amt">${ w.kg.toFixed( 1 ) } kg</span></button>` )
			.join( '' ) }</div>` : `<div class="nw-empty">${ esc( __( 'No entries yet.', 'mizan' ) ) }</div>` }</div>`;
	return `<div class="nw-focus"><div class="nw-stack">${ left }</div><div class="nw-stack nw-side">${ right }</div></div>`;
}

export function drawWeight() {
	const box = document.getElementById( 'mz-chart' );
	if ( ! box || ! box.clientWidth ) {
		return;
	}
	const from = new Date();
	from.setDate( from.getDate() - ui.range );
	const pts = weights().filter( ( w ) => parse( w.date ) >= from );
	const t0 = parse( pts[ 0 ].date ).getTime();
	const t1 = Math.max( parse( pts[ pts.length - 1 ].date ).getTime(), t0 + 864e5 );
	const avg = pts.map( ( w ) => {
		const t = parse( w.date ).getTime();
		const win = pts.filter( ( x ) => {
			const tx = parse( x.date ).getTime();
			return tx <= t && tx > t - 7 * 864e5;
		} );
		return win.reduce( ( a, x ) => a + x.kg, 0 ) / win.length;
	} );
	const goal = setting( 'goalKg' );
	const vals = pts.map( ( w ) => w.kg ).concat( goal ? [ goal ] : [] );
	const mn = Math.floor( Math.min( ...vals ) - 0.5 );
	const mx = Math.ceil( Math.max( ...vals ) + 0.5 );
	const w = box.clientWidth;
	const h = box.clientHeight;
	const l = 34;
	const r = 12;
	const t = 12;
	const b = 26;
	const x = ( ms ) => l + ( ( ms - t0 ) * ( w - l - r ) ) / ( t1 - t0 );
	const y = ( v ) => t + ( ( mx - v ) * ( h - t - b ) ) / ( mx - mn || 1 );
	let s = '<defs><linearGradient id="mzg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--nw-c-blue)" stop-opacity=".28"/><stop offset="1" stop-color="var(--nw-c-blue)" stop-opacity="0"/></linearGradient></defs>';
	const stepY = mx - mn > 8 ? 2 : 1;
	for ( let g = mn; g <= mx; g += stepY ) {
		s += `<line x1="${ l }" x2="${ w - r }" y1="${ y( g ) }" y2="${ y( g ) }" stroke="var(--nw-line)"/><text x="${ l - 8 }" y="${ y( g ) + 4 }" text-anchor="end" font-size="12" fill="var(--nw-faint)" font-family="var(--nw-font-head)">${ g }</text>`;
	}
	if ( goal ) {
		s += `<line x1="${ l }" x2="${ w - r }" y1="${ y( goal ) }" y2="${ y( goal ) }" stroke="var(--nw-muted)" stroke-dasharray="5 5"/><text x="${ w - r }" y="${ y( goal ) - 6 }" text-anchor="end" font-size="11.5" fill="var(--nw-muted)" font-family="var(--nw-font-head)">${ esc( sprintf( __( 'Goal %s kg', 'mizan' ), goal ) ) }</text>`;
	}
	const ap = pts.map( ( p, i ) => `${ x( parse( p.date ).getTime() ) },${ y( avg[ i ] ) }` ).join( ' ' );
	s += `<polygon points="${ x( t0 ) },${ h - b } ${ ap } ${ x( parse( pts[ pts.length - 1 ].date ).getTime() ) },${ h - b }" fill="url(#mzg)"/>`;
	pts.forEach( ( p ) => {
		s += `<circle cx="${ x( parse( p.date ).getTime() ) }" cy="${ y( p.kg ) }" r="2.5" fill="var(--nw-c-blue)" opacity=".45"/>`;
	} );
	s += `<polyline points="${ ap }" fill="none" stroke="var(--nw-c-blue)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
	const ticks = 5;
	for ( let i = 0; i < ticks; i++ ) {
		const ms = t0 + ( ( t1 - t0 ) * i ) / ( ticks - 1 );
		s += `<text x="${ x( ms ) }" y="${ h - 6 }" text-anchor="${ i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle' }" font-size="12" fill="var(--nw-faint)" font-family="var(--nw-font-head)">${ esc( new Date( ms ).toLocaleDateString( undefined, { day: 'numeric', month: 'short' } ) ) }</text>`;
	}
	box.innerHTML = `<svg viewBox="0 0 ${ w } ${ h }" role="img" aria-label="${ esc( __( 'Weight over time with the weekly average', 'mizan' ) ) }">${ s }</svg>`;
}

export function logWeight( id ) {
	const w = id ? item( id ) : { date: todayISO(), kg: '' };
	openForm( {
		title: id ? __( 'Edit weight', 'mizan' ) : __( 'Log weight', 'mizan' ),
		fields: [
			{ name: 'kg', label: __( 'Weight (kg)', 'mizan' ), type: 'number', step: '0.1', half: true, required: true, autofocus: true },
			{ name: 'date', label: __( 'Date', 'mizan' ), type: 'date', half: true, required: true },
		],
		values: w,
		extra: `<p class="mz-hint">${ esc( __( 'Same time every morning, after the toilet, before breakfast. The chart follows your weekly average, not one day.', 'mizan' ) ) }</p>`,
		save: ( v ) => ( v.kg > 0 ? saveItem( 'weight', id, v ) : false ),
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}

const _n1 = ( n ) => ( n === 1 ? __( '%d photo', 'mizan' ) : __( '%d photos', 'mizan' ) );
const allPhotos = () => items( 'photo' ).filter( ( p ) => p.imgUrl ).sort( ( a, b ) => ( a.month + ( a.date || '' ) + String( a.id ).padStart( 9, '0' ) ).localeCompare( b.month + ( b.date || '' ) + String( b.id ).padStart( 9, '0' ) ) );
const photosOf = ( month ) => allPhotos().filter( ( p ) => p.month === month );
const monthName = ( m ) => new Date( m + '-01T12:00:00' ).toLocaleDateString( undefined, { month: 'long', year: 'numeric' } );

/** Add one or more photos to a month (each becomes its own item). */
export function editPhoto( month ) {
	const input = document.createElement( 'input' );
	input.type = 'file';
	input.accept = 'image/*';
	input.multiple = true;
	input.addEventListener( 'change', async () => {
		const files = [ ...input.files ];
		if ( ! files.length ) {
			return;
		}
		toast( sprintf( __( 'Uploading %d…', 'mizan' ), files.length ) );
		let done = 0;
		for ( const f of files ) {
			const up = await upload( f );
			if ( up && up.id ) {
				await saveItem( 'photo', null, { month, img: up.id, date: todayISO() } );
				done++;
			}
		}
		toast( sprintf( _n1( done ) + ' ' + __( 'added.', 'mizan' ), done ) );
	} );
	input.click();
}

/** Open the slider on a photo; it walks through every photo, oldest first. */
export function viewPhoto( id ) {
	const list = allPhotos();
	const slides = list.map( ( p ) => ( { id: p.id, src: p.imgUrl, caption: p.date ? fmt( p.date ) + ' · ' + monthName( p.month ) : monthName( p.month ) } ) );
	openLightbox( slides, Math.max( 0, list.findIndex( ( p ) => p.id === id ) ), {
		onDelete: async ( slide ) => {
			if ( ! window.confirm( __( 'Delete this photo from Mizan?', 'mizan' ) ) ) {
				return false;
			}
			await deleteItem( slide.id, __( 'Photo deleted.', 'mizan' ) );
			return true;
		},
	} );
}

export function editGoalWeight() {
	openForm( {
		title: __( 'Goal weight', 'mizan' ),
		fields: [ { name: 'goalKg', label: __( 'Goal (kg)', 'mizan' ), type: 'number', step: '0.5' } ],
		values: { goalKg: setting( 'goalKg' ) || '' },
		save: ( v ) => saveSettings( { goalKg: v.goalKg } ),
	} );
}

/* ================= Meals ================= */
export const MEAL_CATS = () => [
	[ 'breakfast', __( 'Breakfast', 'mizan' ), 'gold', 'coffee' ],
	[ 'lunch', __( 'Lunch', 'mizan' ), 'emerald', 'bowl-food' ],
	[ 'snack', __( 'Snack', 'mizan' ), 'rose', 'cookie' ],
	[ 'dinner', __( 'Dinner', 'mizan' ), 'grape', 'fork-knife' ],
];
const meals = () => items( 'meal' );
/** Whole recipe: the sum of its ingredients. */
export const recipeTotals = ( m ) =>
	( ( m && m.ingredients ) || [] ).reduce(
		( a, g ) => ( { kcal: a.kcal + ( Number( g.kcal ) || 0 ), protein: a.protein + ( Number( g.protein ) || 0 ), carbs: a.carbs + ( Number( g.carbs ) || 0 ), fat: a.fat + ( Number( g.fat ) || 0 ), fiber: a.fiber + ( Number( g.fiber ) || 0 ) } ),
		{ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
	);
/** Share of the recipe you eat: `eat` of `makes` portions (1 of 1 when unset). */
export const portion = ( m ) => {
	const makes = Math.max( 1, Number( m && m.makes ) || 1 );
	const eat = Math.max( 0, Number( m && m.eat ) || 1 );
	return eat / makes;
};
/** What you eat of a meal: everywhere nutrition is shown or counted. */
export const totals = ( m ) => {
	const t = recipeTotals( m );
	const f = portion( m );
	return { kcal: t.kcal * f, protein: t.protein * f, carbs: t.carbs * f, fat: t.fat * f, fiber: t.fiber * f };
};
const planFor = ( date, slot ) => items( 'plan' ).find( ( p ) => p.date === date && p.slot === slot ) || null;
const extras = () => items( 'extra' );
const MACROS = [ 'kcal', 'protein', 'carbs', 'fat', 'fiber' ];
/** Portions eaten that day: the plan's own, else the meal's. */
const planEat = ( p, m ) => ( p && Number( p.eat ) > 0 ? Number( p.eat ) : Number( m && m.eat ) || 1 );
/**
 * What you eat in one planned slot (owner, 2026-12-28): the meal at that
 * day's portions, plus its extras (toppings, coffee), each × its count.
 * `eat` and `extras` may be passed to preview a dialog before saving.
 */
export const planTotals = ( p, eat, list ) => {
	const m = p && item( p.mealId );
	if ( ! m ) {
		return { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
	}
	const t = totals( Object.assign( {}, m, { eat: eat ?? planEat( p, m ) } ) );
	( list ?? p.extras ?? [] ).forEach( ( r ) => {
		const x = item( r.extraId );
		if ( x ) {
			MACROS.forEach( ( k ) => ( t[ k ] += ( Number( x[ k ] ) || 0 ) * xFactor( x, r.qty ) ) );
		}
	} );
	return t;
};
/** Extras are weighed (owner, 2026-12-28): nutrition per `per` g/ml (100, as on a label). A 1.12.0 extra (no `per`) counts servings. */
const byWeight = ( x ) => Number( x && x.per ) > 0;
const xFactor = ( x, qty ) => ( Number( qty ) || 0 ) / ( byWeight( x ) ? Number( x.per ) : 1 );
const xUnit = ( x ) => ( x && x.unit === 'ml' ? 'ml' : 'g' );
const xAmount = ( x, qty ) => ( byWeight( x ) ? `${ trimQ( qty ) } ${ xUnit( x ) }` : `×${ trimQ( qty ) }` );
/** "Peanut butter 30 g · Banana 120 g" for a planned slot. */
const extrasLine = ( p ) =>
	( ( p && p.extras ) || [] )
		.map( ( r ) => {
			const x = item( r.extraId );
			return x ? x.name + ( byWeight( x ) || Number( r.qty ) !== 1 ? ' ' + xAmount( x, r.qty ) : '' ) : '';
		} )
		.filter( Boolean )
		.join( ' · ' );
const trimQ = ( n ) => String( Math.round( Number( n ) * 10 ) / 10 );
const dayTotals = ( date ) =>
	MEAL_CATS().reduce(
		( a, [ slot ] ) => {
			const p = planFor( date, slot );
			const t = planTotals( p );
			Object.keys( a ).forEach( ( k ) => ( a[ k ] += t[ k ] ) );
			return a;
		},
		{ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
	);
const r0 = ( n ) => Math.round( n );

function vDay() {
	const date = todayISO();
	const tt = dayTotals( date );
	const ring = ( name, v, target, c ) => {
		const R = 27;
		const C = 2 * Math.PI * R;
		const p = target ? Math.min( v / target, 1 ) : 0;
		return `<div class="mz-ring" style="${ cpair( c ) }"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${ R }" class="mz-rt"/><circle cx="32" cy="32" r="${ R }" class="mz-rp" stroke-dasharray="${ C }" stroke-dashoffset="${ C * ( 1 - p ) }"/></svg><div class="mz-rv"><b>${ r0( v ) }</b><span>/${ r0( target ) }g</span></div><span class="mz-rn">${ esc( name ) }</span></div>`;
	};
	const kcal = setting( 'kcal' ) || 2400;
	const macros = `<div class="nw-panel mz-macros"><h3>${ esc( __( 'Macronutrients', 'mizan' ) ) }<span><button class="nw-btn nw-sm nw-ghost" type="button" data-act="m-targets">${ ic( 'pencil-simple', 14 ) }${ esc( __( 'Targets', 'mizan' ) ) }</button></span></h3><div class="mz-kcal"><b>${ r0( tt.kcal ).toLocaleString() }</b><span>/ ${ kcal.toLocaleString() } kcal</span></div><div class="nw-pbar"><i style="width:${ Math.min( 100, ( 100 * tt.kcal ) / kcal ) }%"></i></div><div class="mz-rings">${ ring(
		__( 'Protein', 'mizan' ),
		tt.protein,
		setting( 'protein' ),
		'rose'
	) }${ ring( __( 'Fat', 'mizan' ), tt.fat, setting( 'fat' ), 'gold' ) }${ ring( __( 'Carbs', 'mizan' ), tt.carbs, setting( 'carbs' ), 'sky' ) }${ ring( __( 'Fiber', 'mizan' ), tt.fiber, setting( 'fiber' ), 'peach' ) }</div></div>`;
	const slots = MEAL_CATS()
		.map( ( [ k, n, c, i ] ) => {
			const p = planFor( date, k );
			const m = p && item( p.mealId );
			const t = planTotals( p );
			const xl = m ? extrasLine( p ) : '';
			const eat = m ? planEat( p, m ) : 1;
			const sub = m && ( xl || ( Number( m.makes ) > 1 || eat !== 1 ) ) ? `<span class="mz-sx">${ esc( [ Number( m.makes ) > 1 || eat !== 1 ? sprintf( __( '%s portions', 'mizan' ), trimQ( eat ) ) : '', xl ? '+ ' + xl : '' ].filter( Boolean ).join( ' ' ) ) }</span>` : '';
			const btns = m
				? `<span class="mz-sbtns"><button class="nw-btn nw-sm" type="button" data-act="m-adjust" data-id="${ p.id }">${ ic( 'sliders-horizontal', 14 ) }${ esc( __( 'Portions & extras', 'mizan' ) ) }</button><button class="nw-btn nw-sm nw-ghost" type="button" data-act="m-pick" data-date="${ date }" data-slot="${ k }">${ ic( 'swap', 14 ) }${ esc( __( 'Change', 'mizan' ) ) }</button></span>`
				: `<button class="nw-btn nw-sm" type="button" data-act="m-pick" data-date="${ date }" data-slot="${ k }">${ ic( 'plus', 14 ) }${ esc( __( 'From my meals', 'mizan' ) ) }</button>`;
			return `<div class="mz-slot" style="${ cpair( c ) }"><div class="mz-slab"><span>${ esc( n ) }</span></div><button class="mz-sph" type="button" data-act="m-pick" data-date="${ date }" data-slot="${ k }" aria-label="${ esc( sprintf( __( 'Pick a %s', 'mizan' ), n.toLowerCase() ) ) }">${ m && m.imgUrl ? `<img src="${ esc( m.imgUrl ) }" alt="">` : ic( i, 26 ) }</button><div class="mz-sinfo"><b>${ esc( m ? m.name : sprintf( __( 'Pick a %s', 'mizan' ), n.toLowerCase() ) ) }</b>${ sub }<span class="mz-srule"></span><span class="mz-smac">${ m ? esc( `${ r0( t.kcal ) } kcal · ${ r0( t.carbs ) } carbs · ${ r0( t.protein ) } protein · ${ r0( t.fat ) } fat` ) : '— kcal · — carbs · — protein · — fat' }</span>${ btns }</div></div>`;
		} )
		.join( '' );
	// Owner, 2026-12-18: Today's meals on the left; Macronutrients, then Groceries, on the right.
	return `<div class="mz-day2"><section><div class="nw-label">${ esc( __( 'Today’s meals', 'mizan' ) ) }<span class="nw-n nw-tnum">${ esc( `${ r0( tt.kcal ).toLocaleString() } / ${ kcal.toLocaleString() } kcal` ) }</span></div><div class="mz-plan">${ slots }</div></section><aside class="mz-dside">${ macros }${ vGroceries( true ) }</aside></div>`;
}

const weekDates = () => {
	const s = weekStart();
	return Array.from( { length: 7 }, ( _, i ) => {
		const d = new Date( s );
		d.setDate( s.getDate() + i );
		return d;
	} );
};

function vWeek() {
	const dates = weekDates();
	const today = todayISO();
	const kcal = setting( 'kcal' ) || 2400;
	const cell = ( d, [ k, n, c, icon ] ) => {
		const date = iso( d );
		const p = planFor( date, k );
		const m = p && item( p.mealId );
		return `<button class="mz-wcell${ m ? ' mz-filled' : '' }${ date === today ? ' mz-today' : '' }" type="button" data-act="m-pick" data-date="${ date }" data-slot="${ k }" style="${ cpair( c ) }"${ m ? ` title="${ esc( m.name ) }"` : '' } aria-label="${ esc( ( m ? m.name : sprintf( __( 'Add %s', 'mizan' ), n.toLowerCase() ) ) + ', ' + fmt( date ) ) }">${ m ? `<span class="mz-wcimg">${ m.imgUrl ? `<img src="${ esc( m.imgUrl ) }" alt="" loading="lazy">` : ic( icon, 20 ) }</span><span class="mz-wckcal">${ r0( planTotals( p ).kcal ) } kcal</span>${ p.extras && p.extras.length ? `<span class="mz-wcx" title="${ esc( extrasLine( p ) ) }">+${ p.extras.length }</span>` : '' }` : ic( 'plus', 16 ) }</button>`;
	};
	return (
		`<div class="nw-view-head" style="margin:0 0 14px"><div><h2 class="mz-h2">${ esc( __( 'This week’s meals', 'mizan' ) ) }</h2><p>${ esc( fmt( iso( dates[ 0 ] ) ) + ' – ' + fmt( iso( dates[ 6 ] ) ) + '. ' + __( 'Click a cell to place a meal from your library.', 'mizan' ) ) }</p></div><div class="nw-acts">${ btn( 'm-copy', __( 'Copy to next week', 'mizan' ), 'copy' ) }${ btn( 'm-clear', __( 'Clear week', 'mizan' ), '', 'nw-ghost' ) }</div></div>` +
		`<div class="nw-panel mz-week"><div class="mz-wk-grid"><div></div>${ dates.map( ( d ) => `<div class="mz-wk-day${ iso( d ) === today ? ' mz-today' : '' }"><b>${ esc( d.toLocaleDateString( undefined, { weekday: 'short' } ) ) }</b><span>${ esc( iso( d ) === today ? __( 'Today', 'mizan' ) : fmt( iso( d ) ) ) }</span></div>` ).join( '' ) }` +
		MEAL_CATS()
			.map( ( slot ) => `<div class="mz-wk-slot" style="${ cpair( slot[ 2 ] ) }"><span>${ esc( slot[ 1 ] ) }</span></div>${ dates.map( ( d ) => cell( d, slot ) ).join( '' ) }` )
			.join( '' ) +
		`<div class="mz-wk-tot">${ esc( __( 'Total', 'mizan' ) ) }</div>${ dates
			.map( ( d ) => {
				const t = dayTotals( iso( d ) ).kcal;
				return `<div class="mz-wk-kcal${ iso( d ) === today ? ' mz-today' : '' }"><b>${ r0( t ).toLocaleString() }</b><span>/ ${ kcal.toLocaleString() } kcal</span><div class="nw-pbar"><i style="width:${ Math.min( 100, ( 100 * t ) / kcal ) }%"></i></div></div>`;
			} )
			.join( '' ) }</div></div>`
	);
}

function vLibrary() {
	const cats = [ [ 'all', __( 'All', 'mizan' ), 'slate', 'squares-four' ] ].concat( MEAL_CATS() );
	const n = ( k ) => ( k === 'all' ? meals().length : meals().filter( ( m ) => m.cat === k ).length );
	const shown = meals().filter( ( m ) => ui.mealCat === 'all' || m.cat === ui.mealCat );
	const catOf = ( k ) => MEAL_CATS().find( ( c ) => c[ 0 ] === k ) || MEAL_CATS()[ 0 ];
	const card = ( m ) => {
		const t = totals( m );
		const [ , cn, c, i ] = catOf( m.cat );
		return `<button class="mz-meal" type="button" data-act="m-edit" data-id="${ m.id }" style="${ cpair( c ) }"><div class="mz-img">${ m.imgUrl ? `<img src="${ esc( m.imgUrl ) }" alt="">` : ic( i, 28 ) }</div><div class="mz-body"><b>${ esc( m.name ) }</b><span>${ esc( `${ r0( t.kcal ) } kcal · ${ r0( t.protein ) } g protein` ) }</span><span class="mz-cicon" title="${ esc( cn ) }">${ ic( i, 18 ) }</span></div></button>`;
	};
	const ph = ( [ k, cn, c, i ] ) => `<button class="mz-meal mz-mph" type="button" data-act="m-new" data-v="${ k }" style="${ cpair( c ) }"><div class="mz-img">${ ic( i, 28 ) }</div><div class="mz-body"><b>${ esc( sprintf( __( 'Add a %s', 'mizan' ), cn.toLowerCase() ) ) }</b><span>${ esc( __( 'Photo · ingredients · video link', 'mizan' ) ) }</span><span class="mz-cicon">${ ic( i, 18 ) }</span></div></button>`;
	const placeholders = MEAL_CATS().filter( ( c ) => ( ui.mealCat === 'all' || c[ 0 ] === ui.mealCat ) && ! n( c[ 0 ] ) );
	return (
		`<section class="mz-mlib"><div class="nw-view-head" style="margin:34px 0 16px"><div><h2 class="mz-h2">${ esc( __( 'My meals library', 'mizan' ) ) }</h2><p>${ esc( __( 'Your own meals only. Ingredients in, nutrition calculated, then one click puts a meal in today’s plan.', 'mizan' ) ) }</p></div><div class="nw-acts">${ btn( 'm-new', __( 'Add my meal', 'mizan' ), 'plus', 'nw-primary', ` data-v="${ ui.mealCat === 'all' ? 'breakfast' : ui.mealCat }"` ) }</div></div>` +
		`<div class="nw-tabs nw-seg mz-cseg" role="tablist" data-keepx="mealcat"><span class="nw-ind" aria-hidden="true"></span>${ cats
			.map( ( [ k, l, , i ] ) => `<button class="nw-tab${ ui.mealCat === k ? ' nw-on' : '' }" type="button" role="tab" aria-selected="${ ui.mealCat === k }" data-act="m-cat" data-v="${ k }">${ ui.mealCat === k ? icf( i, 16 ) : ic( i, 16 ) }${ esc( l ) }<span class="mz-cn">${ n( k ) }</span></button>` )
			.join( '' ) }</div>` +
		`<div class="mz-meals">${ shown.map( card ).join( '' ) }${ placeholders.map( ph ).join( '' ) }</div>` +
		vFoods() +
		`</section>`
	);
}

/*
 * Foods (owner, 2026-12-29): one list for recipe ingredients and day extras,
 * each food once with its nutrition per 100 g or 100 ml (stored as type
 * `extra`). Rows look like a food-tracker list: photo, name, brand, then
 * calories for the usual amount, and a + button where it adds.
 */
/** Food categories, for the Foods filter (owner, 2026-12-30). */
export const FOOD_CATS = () => [
	[ 'fruit', __( 'Fruits', 'mizan' ) ],
	[ 'vegetable', __( 'Vegetables', 'mizan' ) ],
	[ 'grain', __( 'Grains & bread', 'mizan' ) ],
	[ 'protein', __( 'Eggs, meat & fish', 'mizan' ) ],
	[ 'dairy', __( 'Dairy', 'mizan' ) ],
	[ 'nuts', __( 'Nuts & seeds', 'mizan' ) ],
	[ 'fat', __( 'Oils & butter', 'mizan' ) ],
	[ 'sweet', __( 'Sweet & spreads', 'mizan' ) ],
	[ 'drink', __( 'Drinks', 'mizan' ) ],
	[ 'spice', __( 'Spices & baking', 'mizan' ) ],
	[ 'other', __( 'Other', 'mizan' ) ],
];
const foodCat = ( x ) => ( FOOD_CATS().some( ( c ) => c[ 0 ] === x.cat ) ? x.cat : 'other' );
const foodHay = ( x ) => `${ x.name } ${ x.brand || '' }`.toLowerCase();
export const setFoodCat = ( v ) => {
	ui.foodCat = v;
};
// Search filters the rows in place, so the field keeps its focus while typing.
document.addEventListener( 'input', ( e ) => {
	if ( ! e.target.matches || ! e.target.matches( '#mz-fsearch' ) ) {
		return;
	}
	ui.foodQ = e.target.value;
	const w = ui.foodQ.trim().toLowerCase();
	let n = 0;
	document.querySelectorAll( '.mz-flist [data-hay]' ).forEach( ( b ) => {
		const on = ! w || b.dataset.hay.includes( w );
		b.hidden = ! on;
		n += on ? 1 : 0;
	} );
	const none = document.getElementById( 'mz-fnone' );
	if ( none ) {
		none.hidden = n > 0;
	}
} );
const foods = () =>
	extras()
		.filter( byWeight )
		.sort( ( a, b ) => String( a.name ).localeCompare( String( b.name ) ) );
/** Calorie density dot: light, medium, rich. */
const kDot = ( x ) => ( Number( x.kcal ) < 120 ? 'mz-dl' : Number( x.kcal ) < 300 ? 'mz-dm' : 'mz-dh' );
/** "93 kcal, 15 g" for the usual amount, else per 100. */
const foodInfo = ( x ) => {
	const g = Number( x.usual ) || Number( x.per ) || 100;
	return `${ r0( ( Number( x.kcal ) || 0 ) * xFactor( x, g ) ) } kcal, ${ trimQ( g ) } ${ xUnit( x ) }`;
};
const foodThumb = ( x ) => `<span class="mz-fthumb">${ x.imgUrl ? `<img src="${ esc( x.imgUrl ) }" alt="">` : `<b>${ esc( String( x.name || '?' ).trim().charAt( 0 ).toUpperCase() ) }</b>` }</span>`;
/** One food row. `end` is the trailing button (or none). */
const foodRow = ( x, end = '', attrs = '' ) =>
	`<div class="mz-frow"${ attrs }>${ foodThumb( x ) }<span class="mz-fmain"><b>${ esc( x.name ) }</b>${ x.brand ? `<small class="mz-fbrand">${ esc( x.brand ) }</small>` : '' }<small class="mz-finfo"><i class="${ kDot( x ) }"></i>${ esc( foodInfo( x ) ) }</small></span>${ end }</div>`;

function vFoods() {
	const all = foods();
	const old = extras().filter( ( x ) => ! byWeight( x ) );
	const n = ( k ) => ( k === 'all' ? all.length : all.filter( ( x ) => foodCat( x ) === k ).length );
	const cats = [ [ 'all', __( 'All', 'mizan' ) ] ].concat( FOOD_CATS().filter( ( c ) => n( c[ 0 ] ) ) );
	if ( ui.foodCat !== 'all' && ! n( ui.foodCat ) ) {
		ui.foodCat = 'all';
	}
	const w = ui.foodQ.trim().toLowerCase();
	const list = all.filter( ( x ) => ui.foodCat === 'all' || foodCat( x ) === ui.foodCat );
	const row = ( x ) => `<button type="button" class="mz-fbtn" data-act="m-xedit" data-id="${ x.id }" data-hay="${ esc( foodHay( x ) ) }"${ w && ! foodHay( x ).includes( w ) ? ' hidden' : '' }>${ foodRow( x, `<span class="mz-fend">${ ic( 'pencil-simple', 16 ) }</span>` ) }</button>`;
	const empty = ! list.some( ( x ) => ! w || foodHay( x ).includes( w ) );
	return (
		`<div class="nw-view-head" style="margin:40px 0 14px"><div><h2 class="mz-h2">${ esc( __( 'Foods', 'mizan' ) ) }<span class="mz-cn">${ all.length }</span></h2><p>${ esc( __( 'Each food once, with its nutrition per 100 g from the label. Meals take their ingredients from here, and planned meals their extras.', 'mizan' ) ) }</p></div><div class="nw-acts">${ btn( 'm-xnew', __( 'Add food', 'mizan' ), 'plus' ) }</div></div>` +
		( all.length
			? `<div class="mz-ftools"><label class="nw-qs-field mz-fsearch">${ ic( 'magnifying-glass' ) }<input type="search" id="mz-fsearch" placeholder="${ esc( __( 'Search foods', 'mizan' ) ) }" value="${ esc( ui.foodQ ) }" aria-label="${ esc( __( 'Search foods', 'mizan' ) ) }"></label><div class="mz-fchips" data-keepx="foodcat">${ cats
				.map( ( [ k, l ] ) => `<button type="button" class="mz-fchip${ ui.foodCat === k ? ' nw-on' : '' }" aria-pressed="${ ui.foodCat === k }" data-act="m-fcat" data-v="${ k }">${ esc( l ) }<span>${ n( k ) }</span></button>` )
				.join( '' ) }</div></div>` +
			  `<div class="mz-flist">${ list.map( row ).join( '' ) }</div><p class="mz-hint" id="mz-fnone"${ empty ? '' : ' hidden' }>${ esc( __( 'No food matches.', 'mizan' ) ) }</p>`
			: `<p class="mz-hint">${ esc( __( 'No foods yet. Add the ones you cook with: oats, eggs, milk, peanut butter…', 'mizan' ) ) }</p>` ) +
		( old.length ? `<p class="mz-hint" style="margin-top:12px">${ esc( sprintf( __( 'Saved per serving before 1.12.1: %s. Open one and enter its values per 100 g to use it as a food.', 'mizan' ), old.map( ( x ) => x.name ).join( ', ' ) ) ) }</p><div class="mz-flist">${ old.map( ( x ) => `<button type="button" class="mz-fbtn" data-act="m-xedit" data-id="${ x.id }">${ foodRow( x, `<span class="mz-fend">${ ic( 'pencil-simple', 16 ) }</span>` ) }</button>` ).join( '' ) }</div>` : '' )
	);
}

/** Rewrite the copied values of every recipe ingredient taken from a food. */
async function syncFood( food ) {
	for ( const m of meals() ) {
		const ings = m.ingredients || [];
		if ( ings.some( ( g ) => Number( g.foodId ) === food.id ) ) {
			await saveItem( 'meal', m.id, { ingredients: ings.map( ( g ) => ( Number( g.foodId ) === food.id ? fromFood( food, g.grams ) : g ) ) } );
		}
	}
}
/** An ingredient row from a food and its weight (values kept as a copy). */
const fromFood = ( x, grams ) => {
	const g = Number( grams ) || 0;
	const row = { foodId: x.id, grams: g, name: x.name, amount: `${ trimQ( g ) } ${ xUnit( x ) }` };
	MACROS.forEach( ( k ) => ( row[ k ] = Math.round( ( Number( x[ k ] ) || 0 ) * xFactor( x, g ) * 10 ) / 10 ) );
	return row;
};

const FOOD_FIELDS = () => [
	{ name: 'kcal', label: 'kcal', type: 'number', half: true },
	{ name: 'protein', label: __( 'Protein (g)', 'mizan' ), type: 'number', half: true },
	{ name: 'carbs', label: __( 'Carbs (g)', 'mizan' ), type: 'number', half: true },
	{ name: 'fat', label: __( 'Fat (g)', 'mizan' ), type: 'number', half: true },
	{ name: 'fiber', label: __( 'Fiber (g)', 'mizan' ), type: 'number', half: true },
];

/** A food of the Foods list. `then( id )` runs once saved, before the dialog moves on. */
export function editExtra( id, then ) {
	const x = id ? item( id ) : { name: '', unit: 'g', usual: '', brand: '', img: 0, cat: ui.foodCat !== 'all' ? ui.foodCat : 'other' };
	// A 1.12.0 extra (per serving) is shown as it is; saving it here turns it to per 100 g.
	const old = id && ! byWeight( x );
	openForm( {
		title: id ? __( 'Edit food', 'mizan' ) : __( 'New food', 'mizan' ),
		fields: [
			{ name: 'name', label: __( 'Name', 'mizan' ), required: true, big: true, autofocus: true, placeholder: __( 'e.g. Peanut butter', 'mizan' ) },
			{ name: 'img', label: __( 'Photo', 'mizan' ), type: 'image', url: x.imgUrl },
			{ name: 'brand', label: __( 'Brand (optional)', 'mizan' ), half: true, placeholder: __( 'e.g. Jaouda', 'mizan' ) },
			{ name: 'cat', label: __( 'Category', 'mizan' ), type: 'select', half: true, options: FOOD_CATS() },
			{ name: 'unit', label: __( 'Weighed in', 'mizan' ), type: 'select', half: true, options: [ [ 'g', __( 'Grams (g)', 'mizan' ) ], [ 'ml', __( 'Millilitres (ml)', 'mizan' ) ] ] },
			{ name: 'usual', label: __( 'Usual amount (one egg = 50)', 'mizan' ), type: 'number', half: true, placeholder: __( 'e.g. 15', 'mizan' ) },
			{ type: 'html', html: `<div class="nw-label" style="margin:6px 0 10px">${ esc( __( 'Nutrition per 100 g or 100 ml (from the label)', 'mizan' ) ) }</div>${ old ? `<p class="mz-hint" style="margin:-4px 0 10px">${ esc( sprintf( __( 'These values were entered per serving (%s). Enter them per 100 g or 100 ml now.', 'mizan' ), x.amount || '1' ) ) }</p>` : '' }` },
			...FOOD_FIELDS(),
		],
		values: Object.assign( {}, x, { unit: xUnit( x ), usual: x.usual || '', cat: foodCat( x ) } ),
		save: async ( v ) => {
			const saved = await saveItem( 'extra', id, Object.assign( v, { per: 100 } ) );
			if ( saved && id ) {
				syncFood( saved );
			}
			if ( saved && then ) {
				then( saved.id );
			}
			return saved;
		},
		remove: id
			? () => {
				// Off every planned meal too; recipe rows keep their copied values.
				items( 'plan' )
					.filter( ( p ) => ( p.extras || [] ).some( ( r ) => r.extraId === id ) )
					.forEach( ( p ) => saveItem( 'plan', p.id, { extras: p.extras.filter( ( r ) => r.extraId !== id ) } ) );
				meals()
					.filter( ( m ) => ( m.ingredients || [] ).some( ( g ) => Number( g.foodId ) === id ) )
					.forEach( ( m ) => saveItem( 'meal', m.id, { ingredients: m.ingredients.map( ( g ) => ( Number( g.foodId ) === id ? Object.assign( {}, g, { foodId: 0 } ) : g ) ) } ) );
				return deleteItem( id, __( 'Deleted.', 'mizan' ) );
			}
			: null,
	} );
}

/**
 * The food picker, inside the open dialog: search, rows with +, and a short
 * form to add a food that is not in the list yet. `pick( food )` adds it.
 *
 * @param {Element}  box  Where it opens.
 * @param {Function} pick Called with the food.
 */
function foodPicker( box, pick ) {
	if ( box.firstChild ) {
		box.innerHTML = '';
		return;
	}
	const rows = ( q ) => {
		const w = q.trim().toLowerCase();
		const list = foods().filter( ( x ) => ! w || ( x.name + ' ' + ( x.brand || '' ) ).toLowerCase().includes( w ) );
		return list.length
			? list.map( ( x ) => foodRow( x, `<button class="mz-fadd" type="button" data-fpick="${ x.id }" aria-label="${ esc( sprintf( __( 'Add %s', 'mizan' ), x.name ) ) }">${ ic( 'plus', 18 ) }</button>` ) ).join( '' )
			: `<p class="mz-hint" style="padding:10px 4px">${ esc( w ? __( 'Not in your foods yet.', 'mizan' ) : __( 'No foods yet.', 'mizan' ) ) }</p>`;
	};
	box.innerHTML = `<div class="mz-fpick"><div class="mz-fptop"><label class="nw-qs-field" style="height:40px;flex:1">${ ic( 'magnifying-glass' ) }<input type="search" data-fq placeholder="${ esc( __( 'Search my foods', 'mizan' ) ) }"></label><button class="nw-btn nw-sm" type="button" data-fnew>${ ic( 'plus', 14 ) }${ esc( __( 'New food', 'mizan' ) ) }</button></div><div class="mz-fpnew" data-fform hidden></div><div class="mz-fplist" data-flist>${ rows( '' ) }</div></div>`;
	const q = box.querySelector( '[data-fq]' );
	q.focus();
	q.addEventListener( 'input', () => ( box.querySelector( '[data-flist]' ).innerHTML = rows( q.value ) ) );
	q.addEventListener( 'keydown', ( e ) => e.key === 'Enter' && e.preventDefault() );
	box.querySelector( '[data-flist]' ).addEventListener( 'click', ( e ) => {
		const b = e.target.closest( '[data-fpick]' );
		if ( b ) {
			pick( item( Number( b.dataset.fpick ) ) );
			box.innerHTML = '';
		}
	} );
	// A new food in place, so the meal being edited is not lost; its photo can be added later in Foods.
	box.querySelector( '[data-fnew]' ).addEventListener( 'click', () => {
		const f = box.querySelector( '[data-fform]' );
		f.hidden = ! f.hidden;
		if ( f.hidden ) {
			return;
		}
		const num = ( k, l ) => `<label class="mz-fnum"><span>${ esc( l ) }</span><input class="nw-input" type="number" step="any" min="0" inputmode="decimal" data-nf="${ k }" placeholder="0"></label>`;
		f.innerHTML =
			`<input class="nw-input" data-nf="name" placeholder="${ esc( __( 'Name, e.g. Oats', 'mizan' ) ) }" value="${ esc( q.value.trim() ) }">` +
			`<div class="mz-fnums"><label class="mz-fnum" style="grid-column:span 2"><span>${ esc( __( 'Category', 'mizan' ) ) }</span><select class="nw-input" data-nf="cat">${ FOOD_CATS().map( ( [ k, l ] ) => `<option value="${ k }"${ k === 'other' ? ' selected' : '' }>${ esc( l ) }</option>` ).join( '' ) }</select></label><label class="mz-fnum"><span>${ esc( __( 'Unit', 'mizan' ) ) }</span><select class="nw-input" data-nf="unit"><option value="g">g</option><option value="ml">ml</option></select></label>${ num( 'usual', __( 'Usual', 'mizan' ) ) }</div>` +
			`<div class="nw-label" style="margin:4px 0 0">${ esc( __( 'Per 100 g or 100 ml', 'mizan' ) ) }</div>` +
			`<div class="mz-fnums">${ num( 'kcal', 'kcal' ) }${ num( 'protein', __( 'Protein', 'mizan' ) ) }${ num( 'carbs', __( 'Carbs', 'mizan' ) ) }${ num( 'fat', __( 'Fat', 'mizan' ) ) }${ num( 'fiber', __( 'Fiber', 'mizan' ) ) }</div>` +
			`<button class="nw-btn nw-sm nw-primary" type="button" data-fsave>${ esc( __( 'Save food and add', 'mizan' ) ) }</button>`;
		f.querySelector( '[data-nf="name"]' ).focus();
		f.querySelector( '[data-fsave]' ).addEventListener( 'click', async () => {
			const v = { per: 100 };
			f.querySelectorAll( '[data-nf]' ).forEach( ( el ) => ( v[ el.dataset.nf ] = [ 'name', 'unit', 'cat' ].includes( el.dataset.nf ) ? el.value.trim() : Number( el.value ) || 0 ) );
			if ( ! v.name ) {
				f.querySelector( '[data-nf="name"]' ).focus();
				return;
			}
			const saved = await saveItem( 'extra', null, v, __( 'Food saved.', 'mizan' ) );
			if ( saved && saved.id ) {
				pick( saved );
				box.innerHTML = '';
			}
		} );
	} );
}

/**
 * Portions and extras of one planned meal (owner, 2026-12-28): set when
 * planning, changed in the morning when appetite says otherwise. Extras come
 * from Foods, weighed in grams.
 *
 * @param {number} planId Plan item.
 */
export function adjustPlan( planId ) {
	const p = item( planId );
	const m = p && item( p.mealId );
	if ( ! m ) {
		return;
	}
	const makes = Math.max( 1, Number( m.makes ) || 1 );
	const state = { eat: planEat( p, m ), extras: ( p.extras || [] ).filter( ( r ) => item( r.extraId ) ).map( ( r ) => ( { extraId: r.extraId, qty: r.qty } ) ) };
	const stepper = ( n ) => `<span class="mz-step"><button class="nw-iconbtn nw-sqbtn" type="button" data-dec aria-label="${ esc( __( 'Less', 'mizan' ) ) }">${ ic( 'minus', 15 ) }</button><output data-q>${ trimQ( n ) }</output><button class="nw-iconbtn nw-sqbtn" type="button" data-inc aria-label="${ esc( __( 'More', 'mizan' ) ) }">${ ic( 'plus', 15 ) }</button></span>`;
	const html =
		`<div class="mz-xrow mz-xmeal" data-eat><div class="nw-grow"><b>${ esc( m.name ) }</b><small>${ esc( makes > 1 ? sprintf( __( 'Portions · the recipe makes %s', 'mizan' ), trimQ( makes ) ) : __( 'Portions', 'mizan' ) ) }</small></div>${ stepper( state.eat ) }</div>` +
		`<div class="nw-label" style="margin:18px 0 8px">${ esc( __( 'Extras', 'mizan' ) ) }</div><div class="mz-xlist" data-xlist></div>` +
		`<button class="nw-btn nw-sm nw-ghost" type="button" data-xadd style="margin-top:10px">${ ic( 'plus', 14 ) }${ esc( __( 'Add an extra from my foods', 'mizan' ) ) }</button><div data-xpick></div>` +
		`<p class="mz-hint mz-xtot" data-xtot></p>`;
	const cat = MEAL_CATS().find( ( c ) => c[ 0 ] === p.slot ) || MEAL_CATS()[ 0 ];
	openForm( {
		title: `${ cat[ 1 ] } · ${ fmt( p.date ) }`,
		fields: [ { type: 'html', html } ],
		save: () => saveItem( 'plan', planId, { eat: state.eat, extras: state.extras }, __( 'Saved.', 'mizan' ) ),
		wire: ( form ) => {
			const list = form.querySelector( '[data-xlist]' );
			const sum = () => {
				const t = planTotals( p, state.eat, state.extras );
				form.querySelector( '[data-xtot]' ).innerHTML = `<b>${ esc( __( 'This meal', 'mizan' ) ) }:</b> ${ esc( `${ r0( t.kcal ) } kcal · ${ r0( t.protein ) } g protein · ${ r0( t.carbs ) } g carbs · ${ r0( t.fat ) } g fat` ) }`;
			};
			const grams = ( x, n ) => `<span class="mz-step"><button class="nw-iconbtn nw-sqbtn" type="button" data-dec aria-label="${ esc( __( 'Less', 'mizan' ) ) }">${ ic( 'minus', 15 ) }</button><label class="mz-qbox"><input type="number" min="0" step="any" inputmode="decimal" data-qin value="${ trimQ( n ) }" aria-label="${ esc( sprintf( __( '%1$s, in %2$s', 'mizan' ), x.name, xUnit( x ) ) ) }"><span>${ byWeight( x ) ? xUnit( x ) : '×' }</span></label><button class="nw-iconbtn nw-sqbtn" type="button" data-inc aria-label="${ esc( __( 'More', 'mizan' ) ) }">${ ic( 'plus', 15 ) }</button></span>`;
			const draw = () => {
				list.innerHTML = state.extras.length
					? state.extras.map( ( r ) => {
						const x = item( r.extraId );
						return foodRow( x, `${ grams( x, r.qty ) }<button class="nw-iconbtn" type="button" data-xdel aria-label="${ esc( __( 'Remove', 'mizan' ) ) }">${ ic( 'x', 15 ) }</button>`, ` data-x="${ x.id }"` );
					} ).join( '' )
					: `<p class="mz-hint" style="margin:0">${ esc( __( 'No extras on this meal.', 'mizan' ) ) }</p>`;
				sum();
			};
			const setQty = ( xid, n ) => {
				const r = state.extras.find( ( e ) => e.extraId === xid );
				if ( r ) {
					r.qty = n;
				}
				sum();
			};
			list.addEventListener( 'click', ( e ) => {
				const row = e.target.closest( '[data-x]' );
				if ( ! row ) {
					return;
				}
				const xid = Number( row.dataset.x );
				const x = item( xid );
				const qin = row.querySelector( '[data-qin]' );
				const now = Math.max( 0, Number( qin.value ) || 0 );
				const by = byWeight( x ) ? 5 : 1;
				if ( e.target.closest( '[data-xdel]' ) ) {
					state.extras = state.extras.filter( ( r ) => r.extraId !== xid );
					draw();
					return;
				}
				const n = e.target.closest( '[data-inc]' ) ? Math.floor( now / by ) * by + by : e.target.closest( '[data-dec]' ) ? Math.max( by, Math.ceil( now / by ) * by - by ) : null;
				if ( n !== null ) {
					qin.value = trimQ( n );
					setQty( xid, n );
				}
			} );
			list.addEventListener( 'input', ( e ) => {
				const row = e.target.closest( '[data-x]' );
				if ( row && e.target.matches( '[data-qin]' ) ) {
					setQty( Number( row.dataset.x ), Math.max( 0, Number( e.target.value ) || 0 ) );
				}
			} );
			// Portions go by halves (half a cake), never below half.
			const eatRow = form.querySelector( '[data-eat]' );
			const out = eatRow.querySelector( '[data-q]' );
			const setEat = ( n ) => {
				state.eat = n;
				out.textContent = trimQ( n );
				sum();
			};
			eatRow.querySelector( '[data-inc]' ).addEventListener( 'click', () => setEat( state.eat + 0.5 ) );
			eatRow.querySelector( '[data-dec]' ).addEventListener( 'click', () => setEat( Math.max( 0.5, state.eat - 0.5 ) ) );
			form.querySelector( '[data-xadd]' ).addEventListener( 'click', () =>
				foodPicker( form.querySelector( '[data-xpick]' ), ( x ) => {
					if ( ! state.extras.some( ( r ) => r.extraId === x.id ) ) {
						state.extras.push( { extraId: x.id, qty: Number( x.usual ) || 100 } );
					}
					draw();
				} )
			);
			draw();
		},
	} );
}

export const setMealCat = ( v ) => {
	ui.mealCat = v;
};

export function editMeal( id, cat ) {
	const m = id ? item( id ) : { name: '', cat: cat || 'breakfast', img: 0, video: '', ingredients: [], notes: '', makes: 1, eat: 1 };
	// A one-off ingredient with its own values (and every ingredient saved before 1.13.0).
	const ingRow = ( g = {} ) =>
		`<div class="mz-ing"><input class="nw-input" data-g="name" placeholder="${ esc( __( 'Ingredient', 'mizan' ) ) }" value="${ esc( g.name || '' ) }"><input class="nw-input" data-g="amount" placeholder="100 g" value="${ esc( g.amount || '' ) }">${ MACROS
			.map( ( k ) => `<label class="mz-ingn"><span>${ esc( { kcal: 'kcal', protein: __( 'Protein', 'mizan' ), carbs: __( 'Carbs', 'mizan' ), fat: __( 'Fat', 'mizan' ), fiber: __( 'Fiber', 'mizan' ) }[ k ] ) }</span><input class="nw-input" data-g="${ k }" type="number" step="any" min="0" inputmode="decimal" placeholder="0" value="${ g[ k ] || g[ k ] === 0 ? g[ k ] : '' }" aria-label="${ esc( k ) }"></label>` )
			.join( '' ) }<button class="nw-iconbtn" type="button" data-ing-del aria-label="${ esc( __( 'Remove', 'mizan' ) ) }">${ ic( 'x', 15 ) }</button></div>`;
	// An ingredient from Foods: the food's row, its weight, and what that weight gives.
	const foodIng = ( x, grams ) =>
		foodRow( x, `<label class="mz-qbox"><input type="number" min="0" step="any" inputmode="decimal" data-fg value="${ trimQ( grams ) }" aria-label="${ esc( sprintf( __( '%1$s, in %2$s', 'mizan' ), x.name, xUnit( x ) ) ) }"><span>${ xUnit( x ) }</span></label><span class="mz-fk" data-fk></span><button class="nw-iconbtn" type="button" data-ing-del aria-label="${ esc( __( 'Remove', 'mizan' ) ) }">${ ic( 'x', 15 ) }</button>`, ` data-food="${ x.id }"` );
	const ingHtml = ( g ) => {
		const x = Number( g.foodId ) && item( Number( g.foodId ) );
		return x && byWeight( x ) ? foodIng( x, g.grams ) : ingRow( g );
	};
	const extra = `<div class="nw-field"><label>${ esc( __( 'Ingredients (the whole recipe)', 'mizan' ) ) }</label><div data-ings class="mz-ings">${ ( m.ingredients || [] ).map( ingHtml ).join( '' ) }</div><div class="mz-ingacts"><button class="nw-btn nw-sm" type="button" data-food-add>${ ic( 'plus', 14 ) }${ esc( __( 'Add from my foods', 'mizan' ) ) }</button><button class="nw-btn nw-sm nw-ghost" type="button" data-ing-add>${ esc( __( 'One-off ingredient', 'mizan' ) ) }</button></div><div data-fpicker></div><p class="mz-hint" data-ing-total></p></div>`;
	const readIngs = ( form ) =>
		[ ...form.querySelectorAll( '[data-ings] > *' ) ]
			.map( ( row ) => {
				if ( row.dataset.food ) {
					const x = item( Number( row.dataset.food ) );
					const grams = Number( row.querySelector( '[data-fg]' ).value ) || 0;
					return x && grams > 0 ? fromFood( x, grams ) : null;
				}
				const g = {};
				row.querySelectorAll( '[data-g]' ).forEach( ( el ) => ( g[ el.dataset.g ] = [ 'name', 'amount' ].includes( el.dataset.g ) ? el.value.trim() : Number( el.value ) || 0 ) );
				return g.name ? g : null;
			} )
			.filter( Boolean );
	openForm( {
		title: id ? __( 'Edit meal', 'mizan' ) : __( 'New meal', 'mizan' ),
		fields: [
			{ name: 'name', label: __( 'Name', 'mizan' ), required: true, big: true, autofocus: true, placeholder: __( 'Your meal', 'mizan' ) },
			{ name: 'img', label: __( 'Photo', 'mizan' ), type: 'image', url: m.imgUrl },
			{ name: 'cat', label: __( 'Category', 'mizan' ), type: 'select', half: true, options: MEAL_CATS().map( ( [ k, l, c ] ) => [ k, l, ` data-color="${ c }"` ] ) },
			{ name: 'video', label: __( 'Video link', 'mizan' ), type: 'url', half: true, placeholder: 'https://' },
			{ name: 'notes', label: __( 'How to make it', 'mizan' ), type: 'textarea' },
			{ name: 'makes', label: __( 'The recipe makes (portions)', 'mizan' ), type: 'number', step: 1, half: true, placeholder: '1' },
			{ name: 'eat', label: __( 'I eat (portions)', 'mizan' ), type: 'number', step: 0.5, half: true, placeholder: '1' },
		],
		values: Object.assign( {}, m, { makes: m.makes || 1, eat: m.eat || 1 } ),
		extra,
		save: ( v ) => saveItem( 'meal', id, Object.assign( v, { ingredients: readIngs( document.getElementById( 'nw-dlg-form' ) ), makes: Math.max( 1, Number( v.makes ) || 1 ), eat: Math.max( 0.5, Number( v.eat ) || 1 ) } ) ),
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
		wire: ( form ) => {
			const box = form.querySelector( '[data-ings]' );
			const sum = () => {
				box.querySelectorAll( '[data-food]' ).forEach( ( row ) => {
					const x = item( Number( row.dataset.food ) );
					row.querySelector( '[data-fk]' ).textContent = `${ r0( ( Number( x.kcal ) || 0 ) * xFactor( x, row.querySelector( '[data-fg]' ).value ) ) } kcal`;
				} );
				const p = { ingredients: readIngs( form ), makes: form.querySelector( '[name="makes"]' ).value, eat: form.querySelector( '[name="eat"]' ).value };
				const w = recipeTotals( p );
				const t = totals( p );
				const line = ( x ) => `${ r0( x.kcal ) } kcal · ${ r0( x.protein ) } g protein · ${ r0( x.carbs ) } g carbs · ${ r0( x.fat ) } g fat · ${ r0( x.fiber ) } g fiber`;
				const el = form.querySelector( '[data-ing-total]' );
				el.innerHTML = portion( p ) < 1
					? `<b>${ esc( sprintf( __( 'You eat %1$s of %2$s', 'mizan' ), String( Number( p.eat ) || 1 ), String( Math.max( 1, Number( p.makes ) || 1 ) ) ) ) }:</b> ${ esc( line( t ) ) }<br>${ esc( __( 'Whole recipe', 'mizan' ) ) }: ${ esc( line( w ) ) }`
					: `${ esc( __( 'Total', 'mizan' ) ) }: ${ esc( line( t ) ) }`;
			};
			form.querySelector( '[data-food-add]' ).addEventListener( 'click', () =>
				foodPicker( form.querySelector( '[data-fpicker]' ), ( x ) => {
					box.insertAdjacentHTML( 'beforeend', foodIng( x, Number( x.usual ) || 100 ) );
					const inp = box.lastElementChild.querySelector( '[data-fg]' );
					inp.focus();
					inp.select();
					sum();
				} )
			);
			form.querySelector( '[data-ing-add]' ).addEventListener( 'click', () => {
				box.insertAdjacentHTML( 'beforeend', ingRow() );
				box.lastElementChild.querySelector( 'input' ).focus();
			} );
			box.addEventListener( 'click', ( e ) => {
				const b = e.target.closest( '[data-ing-del]' );
				if ( b ) {
					b.closest( '[data-food], .mz-ing' ).remove();
					sum();
				}
			} );
			box.addEventListener( 'input', sum );
			form.querySelectorAll( '[name="makes"], [name="eat"]' ).forEach( ( el ) => el.addEventListener( 'input', sum ) );
			sum();
		},
	} );
}

export function pickMeal( date, slot ) {
	const cat = MEAL_CATS().find( ( c ) => c[ 0 ] === slot );
	const list = meals().filter( ( m ) => m.cat === slot );
	const current = planFor( date, slot );
	const rows = list.length
		? `<label class="nw-qs-field" style="height:38px">${ ic( 'magnifying-glass' ) }<input type="search" data-msearch placeholder="${ esc( __( 'Search…', 'mizan' ) ) }"></label><div class="nw-list mz-picklist">${ list
			.map( ( m ) => `<button class="nw-row" type="button" data-pick="${ m.id }" data-name="${ esc( m.name.toLowerCase() ) }"><span class="mz-wthumb">${ m.imgUrl ? `<img src="${ esc( m.imgUrl ) }" alt="">` : ic( cat[ 3 ] ) }</span><span class="nw-grow"><b>${ esc( m.name ) }</b><small>${ r0( totals( m ).kcal ) } kcal</small></span>${ current && current.mealId === m.id ? ic( 'check' ) : '' }</button>` )
			.join( '' ) }</div>`
		: `<div class="mz-pempty" style="${ cpair( cat[ 2 ] ) }"><span class="mz-pico">${ ic( cat[ 3 ], 26 ) }</span><b>${ esc( sprintf( __( 'No %s meals in your library yet', 'mizan' ), cat[ 1 ].toLowerCase() ) ) }</b><span>${ esc( __( 'Add your own meal once: photo, ingredients and video link. Then it is one click here, every week.', 'mizan' ) ) }</span><button class="nw-btn nw-primary" type="button" data-add-meal>${ ic( 'plus', 15 ) }${ esc( __( 'Add my meal', 'mizan' ) ) }</button></div>`;
	openDialog(
		`${ cat[ 1 ] } · ${ fmt( date ) }`,
		rows + `<div class="nw-dlg-actions"><label class="mz-checkrow"><input type="checkbox" data-every> ${ esc( __( 'Same meal every day this week', 'mizan' ) ) }</label><span class="nw-sp"></span>${ current ? `<button class="nw-btn nw-ghost" type="button" data-unplan>${ esc( __( 'Remove', 'mizan' ) ) }</button><button class="nw-btn" type="button" data-adjust>${ ic( 'sliders-horizontal', 15 ) }${ esc( __( 'Portions & extras', 'mizan' ) ) }</button>` : '' }<button class="nw-btn nw-ghost" type="submit" value="cancel" formnovalidate>${ esc( __( 'Close', 'mizan' ) ) }</button></div>`,
		async () => true
	);
	const form = document.getElementById( 'nw-dlg-form' );
	const search = form.querySelector( '[data-msearch]' );
	if ( search ) {
		search.addEventListener( 'input', () => form.querySelectorAll( '[data-pick]' ).forEach( ( b ) => ( b.hidden = ! b.dataset.name.includes( search.value.toLowerCase() ) ) ) );
	}
	form.querySelectorAll( '[data-pick]' ).forEach( ( b ) => b.addEventListener( 'click', async () => {
		const mealId = Number( b.dataset.pick );
		const every = form.querySelector( '[data-every]' ).checked;
		closeDialog();
		const targets = every ? weekDates().map( iso ) : [ date ];
		for ( const d of targets ) {
			const p = planFor( d, slot );
			// Another meal starts from its own portions; extras (coffee…) stay.
			await saveItem( 'plan', p ? p.id : null, Object.assign( { date: d, slot, mealId }, p && p.mealId === mealId ? {} : { eat: 0 } ) );
		}
	} ) );
	const adj = form.querySelector( '[data-adjust]' );
	if ( adj ) {
		adj.addEventListener( 'click', () => adjustPlan( current.id ) );
	}
	const add = form.querySelector( '[data-add-meal]' );
	if ( add ) {
		add.addEventListener( 'click', () => editMeal( null, slot ) );
	}
	const un = form.querySelector( '[data-unplan]' );
	if ( un ) {
		un.addEventListener( 'click', () => {
			closeDialog();
			deleteItem( current.id );
		} );
	}
}

export async function copyWeek() {
	const dates = weekDates().map( iso );
	let n = 0;
	for ( const d of dates ) {
		for ( const [ slot ] of MEAL_CATS() ) {
			const p = planFor( d, slot );
			if ( p ) {
				const nd = new Date( parse( d ) );
				nd.setDate( nd.getDate() + 7 );
				const target = planFor( iso( nd ), slot );
				await saveItem( 'plan', target ? target.id : null, { date: iso( nd ), slot, mealId: p.mealId, eat: Number( p.eat ) || 0, extras: p.extras || [] } );
				n++;
			}
		}
	}
	toast( n ? __( 'Copied to next week.', 'mizan' ) : __( 'This week has no meals to copy.', 'mizan' ) );
}

export async function clearWeek() {
	const dates = weekDates().map( iso );
	for ( const p of items( 'plan' ).filter( ( x ) => dates.includes( x.date ) ) ) {
		await deleteItem( p.id );
	}
}

export function editTargets() {
	openForm( {
		title: __( 'Daily targets', 'mizan' ),
		fields: [
			{ name: 'kcal', label: __( 'Calories (kcal)', 'mizan' ), type: 'number', step: 10, half: true },
			{ name: 'protein', label: __( 'Protein (g)', 'mizan' ), type: 'number', step: 1, half: true },
			{ name: 'carbs', label: __( 'Carbs (g)', 'mizan' ), type: 'number', step: 1, half: true },
			{ name: 'fat', label: __( 'Fat (g)', 'mizan' ), type: 'number', step: 1, half: true },
			{ name: 'fiber', label: __( 'Fiber (g)', 'mizan' ), type: 'number', step: 1, half: true },
		],
		values: { kcal: setting( 'kcal' ), protein: setting( 'protein' ), carbs: setting( 'carbs' ), fat: setting( 'fat' ), fiber: setting( 'fiber' ) },
		save: ( v ) => saveSettings( v ),
	} );
}

/** Today: how many sessions this week (used by Today and Review). */
export const weekSessions = () => thisWeekSessions().length;
export { weekStart, sessions, weights, dayTotals };
export const lastDayStart = () => dayStart( Date.now() );

/* ================= Groceries (owner, 2026-12-18) =================
 * A shopping list: type and press Enter, tick what is in the basket, clear the
 * ticked ones. "Log spend" opens an expense with the category Food, which is
 * what Money → Recurring → Food adds up. */
const groceries = () => items( 'grocery' ).slice().sort( ( a, b ) => Number( a.done ) - Number( b.done ) );

function vGroceries( side = false ) {
	const list = groceries();
	const left = list.filter( ( g ) => ! g.done ).length;
	const ticked = list.length - left;
	const row = ( g ) => `<div class="mz-gro${ g.done ? ' mz-done' : '' }" draggable="true" data-gdrag data-id="${ g.id }"><span class="mz-grip" aria-hidden="true">${ ic( 'dots-six-vertical' ) }</span><button class="nw-check${ g.done ? ' nw-on' : '' }" type="button" data-act="gr-tick" data-id="${ g.id }" aria-pressed="${ g.done ? 'true' : 'false' }" aria-label="${ esc( g.name ) }">${ ic( 'check' ) }</button><button class="mz-rowbtn mz-gname" type="button" data-act="gr-edit" data-id="${ g.id }"><b>${ esc( g.name ) }</b>${ g.qty ? `<small>${ esc( g.qty ) }</small>` : '' }</button><button class="nw-iconbtn" type="button" data-act="gr-del" data-id="${ g.id }" aria-label="${ esc( __( 'Remove', 'mizan' ) ) }">${ ic( 'x', 14 ) }</button></div>`;
	const acts = `${ ticked ? `<button class="nw-btn nw-sm nw-ghost" type="button" data-act="gr-clear">${ ic( 'trash', 14 ) }${ esc( __( 'Clear ticked', 'mizan' ) ) }</button>` : '' }<button class="nw-btn nw-sm" type="button" data-act="gr-spend">${ ic( 'receipt', 14 ) }${ esc( __( 'Log spend', 'mizan' ) ) }</button>`;
	const form = `<form class="mz-gadd" data-grocery><label class="nw-qs-field">${ ic( 'plus' ) }<input type="text" name="name" maxlength="120" autocomplete="off" placeholder="${ esc( __( 'Add an item, e.g. Eggs × 30', 'mizan' ) ) }" aria-label="${ esc( __( 'Add a grocery item', 'mizan' ) ) }" required></label></form>`;
	if ( side ) {
		return `<section class="nw-panel mz-groceries mz-gside"><h3>${ esc( __( 'Groceries', 'mizan' ) ) }<span class="nw-tnum">${ esc( list.length ? sprintf( __( '%1$d to buy · %2$d in basket', 'mizan' ), left, ticked ) : '' ) }</span></h3>${ form }${ list.length ? `<div class="mz-glist" data-gzone>${ list.map( row ).join( '' ) }</div>` : '' }<div class="mz-gacts">${ acts }</div></section>`;
	}
	return `<section class="mz-groceries"><div class="nw-view-head" style="margin:34px 0 16px"><div><h2 class="mz-h2">${ esc( __( 'Groceries', 'mizan' ) ) }</h2><p>${ esc( list.length ? sprintf( __( '%1$d to buy · %2$d in the basket', 'mizan' ), left, ticked ) : __( 'What to buy for your meals. Type and press Enter.', 'mizan' ) ) }</p></div><div class="nw-acts">${ ticked ? `<button class="nw-btn nw-ghost" type="button" data-act="gr-clear">${ ic( 'trash', 15 ) }${ esc( __( 'Clear ticked', 'mizan' ) ) }</button>` : '' }<button class="nw-btn" type="button" data-act="gr-spend">${ ic( 'receipt', 15 ) }${ esc( __( 'Log spend', 'mizan' ) ) }</button></div></div>` +
		`<div class="nw-panel"><form class="mz-gadd" data-grocery><label class="nw-qs-field">${ ic( 'plus' ) }<input type="text" name="name" maxlength="120" autocomplete="off" placeholder="${ esc( __( 'Add an item, e.g. Eggs × 30', 'mizan' ) ) }" aria-label="${ esc( __( 'Add a grocery item', 'mizan' ) ) }" required></label></form>` +
		( list.length ? `<div class="mz-glist" data-gzone>${ list.map( row ).join( '' ) }</div>` : '' ) + `</div></section>`;
}

/** Drag to reorder (same pattern as the wishlist). */
export function wireGroceryDrag( root ) {
	root.querySelectorAll( '[data-gzone]' ).forEach( ( zone ) => {
		let dragEl = null;
		zone.addEventListener( 'dragstart', ( e ) => {
			dragEl = e.target.closest( '[data-gdrag]' );
			if ( dragEl ) {
				dragEl.classList.add( 'nw-dragging' );
				e.dataTransfer.effectAllowed = 'move';
				try {
					e.dataTransfer.setData( 'text/plain', dragEl.dataset.id );
				} catch ( x ) {}
			}
		} );
		zone.addEventListener( 'dragover', ( e ) => {
			const over = dragEl && e.target.closest( '[data-gdrag]' );
			e.preventDefault();
			if ( ! over || over === dragEl ) {
				return;
			}
			const r = over.getBoundingClientRect();
			zone.insertBefore( dragEl, e.clientY > r.top + r.height / 2 ? over.nextSibling : over );
		} );
		zone.addEventListener( 'drop', ( e ) => e.preventDefault() );
		zone.addEventListener( 'dragend', () => {
			if ( ! dragEl ) {
				return;
			}
			dragEl.classList.remove( 'nw-dragging' );
			const next = dragEl.nextElementSibling;
			const id = Number( dragEl.dataset.id );
			dragEl = null;
			const beforeId = next ? Number( next.dataset.id ) : null;
			const me = item( id );
			const target = beforeId ? item( beforeId ) : null;
			if ( me ) {
				const all = items( 'grocery' );
				me.order = target ? target.order - 0.5 : ( all.length ? all[ all.length - 1 ].order : 0 ) + 1024;
			}
			moveItem( id, beforeId );
		} );
	} );
}

/** "Eggs × 30" or "Eggs x 30" becomes name Eggs, quantity 30. */
export function addGrocery( text ) {
	const m = text.match( /^(.*?)\s*[×x]\s*(.+)$/i );
	return saveItem( 'grocery', null, m && m[ 1 ] ? { name: m[ 1 ].trim(), qty: m[ 2 ].trim(), done: false } : { name: text, qty: '', done: false } );
}
export const tickGrocery = ( id ) => {
	const g = item( id );
	return g && saveItem( 'grocery', id, { done: ! g.done } );
};
export const removeGrocery = ( id ) => deleteItem( id );
export async function clearTicked() {
	const done = groceries().filter( ( g ) => g.done );
	for ( const g of done ) {
		await deleteItem( g.id );
	}
	toast( sprintf( __( 'Cleared %d.', 'mizan' ), done.length ) );
}
export function editGrocery( id ) {
	const g = item( id );
	openForm( {
		title: __( 'Edit item', 'mizan' ),
		fields: [
			{ name: 'name', label: __( 'Item', 'mizan' ), required: true, half: true },
			{ name: 'qty', label: __( 'Quantity', 'mizan' ), half: true, placeholder: __( '1 kg, 30, 2 packs…', 'mizan' ) },
		],
		values: g,
		save: ( v ) => saveItem( 'grocery', id, v ),
		remove: () => deleteItem( id, __( 'Deleted.', 'mizan' ) ),
	} );
}

/** Delete a session after a confirm: the running one (Discard) or a past one. */
export function deleteSession( id ) {
	const x = item( id );
	if ( ! x ) {
		return;
	}
	const live = ! x.finished;
	openDialog(
		live ? __( 'Discard this session?', 'mizan' ) : __( 'Delete this session?', 'mizan' ),
		`<p class="mz-tgt">${ esc( sprintf( /* translators: 1: day name, 2: date. */ __( '%1$s, %2$s. Its sets are deleted and it no longer counts in your week, volume or records. This cannot be undone.', 'mizan' ), x.name, fmt( x.date ) ) ) }</p>` +
			`<div class="nw-dlg-actions"><span class="nw-sp"></span><button class="nw-btn nw-ghost" type="submit" value="cancel" formnovalidate>${ esc( __( 'Cancel', 'mizan' ) ) }</button><button class="nw-btn nw-danger" type="submit" value="save">${ ic( 'trash', 15 ) }${ esc( live ? __( 'Discard', 'mizan' ) : __( 'Delete', 'mizan' ) ) }</button></div>`,
		async () => {
			await deleteItem( id, live ? __( 'Session discarded.', 'mizan' ) : __( 'Session deleted.', 'mizan' ) );
			return true;
		}
	);
}
