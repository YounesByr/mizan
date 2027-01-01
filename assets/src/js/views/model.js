/**
 * Shared data helpers and HTML fragments.
 *
 * Fragments are adapted from NovaWork's views/model.js (dates, due, priority,
 * check button); areas replace NovaWork's projects.
 */
import { ic } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc, DAY } from '../lib/format.js';

let S = null;

/** Keep the Alpine store for the helpers below. */
export function bind( store ) {
	S = store;
}
export const store = () => S;

/* ---------- the seven life areas ---------- */
export const AREAS = () => [
	{ key: 'work', label: __( 'Work', 'mizan' ), color: 'blue' },
	{ key: 'learn', label: __( 'Learning', 'mizan' ), color: 'grape' },
	{ key: 'health', label: __( 'Health', 'mizan' ), color: 'emerald' },
	{ key: 'money', label: __( 'Money', 'mizan' ), color: 'amber' },
	{ key: 'move', label: __( 'Immigration', 'mizan' ), color: 'teal' },
	{ key: 'home', label: __( 'Housing', 'mizan' ), color: 'sand' },
	{ key: 'people', label: __( 'Relationships', 'mizan' ), color: 'pink' },
];
export const area = ( key ) => AREAS().find( ( a ) => a.key === key ) || null;

export const STATUSES = () => [
	{ key: 'now', label: __( 'Now', 'mizan' ), hint: __( 'Your three for today', 'mizan' ) },
	{ key: 'next', label: __( 'Next', 'mizan' ), hint: __( 'Ready to start', 'mizan' ) },
	{ key: 'later', label: __( 'Later', 'mizan' ), hint: __( 'Parked on purpose', 'mizan' ) },
	{ key: 'done', label: __( 'Done', 'mizan' ), hint: __( 'Recent', 'mizan' ) },
];

export const PRIORITIES = () => [
	{ key: '', label: __( 'No priority', 'mizan' ) },
	{ key: 'high', label: __( 'High', 'mizan' ) },
	{ key: 'medium', label: __( 'Medium', 'mizan' ) },
	{ key: 'low', label: __( 'Low', 'mizan' ) },
];

export const byOrder = ( a, b ) => ( a.order || 0 ) - ( b.order || 0 ) || a.id - b.id;
export const tasks = () => Object.values( S.tasks );
export const task = ( id ) => S.tasks[ id ] || null;
export const inStatus = ( status ) => tasks().filter( ( t ) => t.status === status ).sort( byOrder );
export const nowLimit = () => Number( S.nowLimit ) || 3;
export const items = ( type ) => Object.values( S.items ).filter( ( r ) => r.type === type ).sort( byOrder );
export const item = ( id ) => S.items[ id ] || null;
export const setting = ( key ) => Number( ( S.settings || {} )[ key ] ) || 0;

/* ---------- dates (calendar days in the viewer's time zone) ---------- */
export const iso = ( d ) => d.getFullYear() + '-' + String( d.getMonth() + 1 ).padStart( 2, '0' ) + '-' + String( d.getDate() ).padStart( 2, '0' );
export const todayISO = () => iso( new Date() );
export function parse( s ) {
	if ( ! s || ! /^\d{4}-\d{2}-\d{2}$/.test( s ) ) {
		return null;
	}
	const [ y, m, d ] = s.split( '-' ).map( Number );
	return new Date( y, m - 1, d );
}
export function days( s ) {
	const d = parse( s );
	return d ? Math.round( ( d - parse( todayISO() ) ) / DAY ) : null;
}
export function fmt( s, year ) {
	const d = parse( s );
	if ( ! d ) {
		return '';
	}
	const o = { day: 'numeric', month: 'short' };
	if ( year || d.getFullYear() !== new Date().getFullYear() ) {
		o.year = 'numeric';
	}
	return d.toLocaleDateString( ( S && S.locale ) || undefined, o );
}

/* ---------- fragments ---------- */
export const COLORS = [ 'blue', 'indigo', 'grape', 'violet', 'pink', 'rose', 'salmon', 'red', 'peach', 'amber', 'gold', 'sand', 'lime', 'emerald', 'mint', 'teal', 'aqua', 'sky', 'slate' ];
const colorKey = ( k ) => ( COLORS.includes( k ) ? k : 'slate' );
export const col = ( k ) => `var(--nw-c-${ colorKey( k ) })`;
export const cpair = ( k ) => `--nw-c:var(--nw-c-${ colorKey( k ) });--nw-ci:var(--nw-ci-${ colorKey( k ) })`;

/** select.js asks for avatars; Mizan has one person, so none. */
export const avatar = () => '';

/** An area chip: a colored dot and the area's name (NovaWork's project chip). */
export function areaChip( key ) {
	const a = area( key );
	return a ? `<span class="nw-chip"><span class="nw-dot" style="--nw-c:${ col( a.color ) }"></span>${ esc( a.label ) }</span>` : '';
}

/*
 * Goals move with their tasks (owner, 2027-01-01): a task may carry goalId.
 * A goal with tasks shows done / all as its progress and its first open task
 * as "Next up"; a goal with none keeps the number and line typed by hand.
 */
const ST_ORDER = { now: 0, next: 1, later: 2, inbox: 3 };
export const goalTasks = ( gid ) => tasks().filter( ( t ) => gid && t.goalId === gid && t.kind !== 'idea' );
export function goalProgress( g ) {
	const list = goalTasks( g.id );
	return list.length ? Math.round( ( list.filter( ( t ) => t.status === 'done' ).length / list.length ) * 100 ) : Math.min( 100, g.progress || 0 );
}
export function goalNext( g ) {
	const open = goalTasks( g.id )
		.filter( ( t ) => t.status !== 'done' )
		.sort( ( a, b ) => ST_ORDER[ a.status ] - ST_ORDER[ b.status ] || ( a.order || 0 ) - ( b.order || 0 ) || a.id - b.id );
	if ( open.length ) {
		return open[ 0 ];
	}
	return goalTasks( g.id ).length ? null : g.next ? { title: g.next } : null;
}
/** Subtasks done / all, as a small badge (none when the task has none). */
export function subBadge( t ) {
	const list = ( t && t.checklist ) || [];
	if ( ! list.length ) {
		return '';
	}
	const done = list.filter( ( s ) => s.done ).length;
	return `<span class="mz-subb${ done === list.length ? ' mz-suball' : '' }" title="${ esc( __( 'Subtasks', 'mizan' ) ) }">${ ic( 'list-checks', 13 ) }${ done }/${ list.length }</span>`;
}

/** The goal a task moves forward, as a small chip. */
export function goalChip( gid ) {
	const g = gid && S.items[ gid ];
	if ( ! g || g.type !== 'goal' ) {
		return '';
	}
	return `<span class="nw-chip mz-gchip" title="${ esc( g.title ) }">${ ic( 'target', 12 ) }<span>${ esc( g.title ) }</span></span>`;
}

export function dueHTML( s, st ) {
	if ( ! s ) {
		return '';
	}
	const n = days( s );
	let cls = 'nw-due';
	let txt = fmt( s );
	if ( st !== 'done' && n !== null ) {
		if ( n < 0 ) {
			cls += ' nw-late';
			txt += ' · ' + sprintf( /* translators: %d: days late. */ __( '%dd late', 'mizan' ), -n );
		} else if ( n === 0 ) {
			cls += ' nw-soon';
			txt += ' · ' + __( 'today', 'mizan' );
		} else if ( n <= 7 ) {
			cls += ' nw-soon';
			txt += ' · ' + sprintf( /* translators: %d: days left. */ __( '%dd', 'mizan' ), n );
		}
	}
	return `<span class="${ cls }">${ ic( 'calendar-blank' ) }${ esc( txt ) }</span>`;
}

export function priSvg( k ) {
	const n = { high: 3, medium: 2, low: 1 }[ k ] || 0;
	const c = { high: 'var(--nw-p-high)', medium: 'var(--nw-p-med)', low: 'var(--nw-p-low)' }[ k ];
	return `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${ [ 0, 1, 2 ]
		.map( ( i ) => {
			const h = 4 + i * 3.5;
			return `<rect x="${ 1.5 + i * 4.75 }" y="${ 14 - h }" width="3.25" height="${ h }" rx="1" fill="${ i < n ? c : 'var(--nw-line-strong)' }"/>`;
		} )
		.join( '' ) }</svg>`;
}

export function prio( k ) {
	if ( ! k ) {
		return '';
	}
	const p = PRIORITIES().find( ( x ) => x.key === k );
	const label = esc( sprintf( /* translators: %s: priority, e.g. "High". */ __( '%s priority', 'mizan' ), p ? p.label : k ) );
	return `<span class="nw-prio" role="img" aria-label="${ label }" title="${ label }">${ priSvg( k ) }</span>`;
}

export const checkBtn = ( t ) =>
	`<button class="nw-check" type="button" data-act="done" data-id="${ t.id }" aria-label="${ esc( sprintf( /* translators: %s: task title. */ __( 'Mark %s done', 'mizan' ), t.title ) ) }">${ ic( 'check' ) }</button>`;

/** Weekly gym goal: the training days in the program (owner, 2026-12-19), else the setting. */
export const gymGoal = () => items( 'day' ).filter( ( d ) => ! d.rest ).length || Number( setting( 'gymGoal' ) ) || 5;
