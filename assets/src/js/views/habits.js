/**
 * Habits (owner, 2027-01-01): what comes back every day and never ends, such
 * as half an hour of English or the gym. Not tasks: a task is done once, a
 * habit is ticked each day. Each has a weekly minimum (a missed day is not a
 * failure), may belong to a goal, and never moves the goal's bar: the bar
 * says where you are on the way, the habit says whether you are walking.
 */
import { ic, icf } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { items, item, iso, todayISO, parse, AREAS, area, col, goalChip } from './model.js';
import { saveItem, deleteItem } from './actions.js';
import { openForm } from './form.js';

export const habits = () => items( 'habit' ).filter( ( h ) => ! h.paused );
export const goalHabits = ( gid ) => habits().filter( ( h ) => gid && h.goalId === gid );

/** The seven days of this week, Monday first. */
export function weekDays() {
	const d = new Date();
	d.setHours( 0, 0, 0, 0 );
	d.setDate( d.getDate() - ( ( d.getDay() + 6 ) % 7 ) );
	return Array.from( { length: 7 }, ( _, i ) => {
		const x = new Date( d );
		x.setDate( d.getDate() + i );
		return iso( x );
	} );
}
const has = ( h, day ) => ( h.dates || [] ).includes( day );
export const weekCount = ( h ) => weekDays().filter( ( day ) => has( h, day ) ).length;
const minOf = ( h ) => Math.min( 7, Math.max( 1, Number( h.min ) || 7 ) );
/** Days in a row up to today (or up to yesterday while today is still open). */
export function streak( h ) {
	const d = parse( todayISO() );
	if ( ! has( h, iso( d ) ) ) {
		d.setDate( d.getDate() - 1 );
	}
	let n = 0;
	while ( has( h, iso( d ) ) ) {
		n++;
		d.setDate( d.getDate() - 1 );
	}
	return n;
}
/** "4 / 5 this week · 12 days" */
export const habitLine = ( h ) => {
	const s = streak( h );
	return sprintf( __( '%1$d / %2$d this week', 'mizan' ), weekCount( h ), minOf( h ) ) + ( s > 1 ? ' · ' + sprintf( __( '%d days in a row', 'mizan' ), s ) : '' );
};

/** Tick or untick one day (today or an earlier day of this week). */
export function tickHabit( id, day ) {
	const h = item( id );
	if ( ! h || ! day || day > todayISO() ) {
		return;
	}
	const dates = has( h, day ) ? h.dates.filter( ( x ) => x !== day ) : ( h.dates || [] ).concat( [ day ] );
	return saveItem( 'habit', id, { dates }, ! has( h, day ) && day === todayISO() ? __( 'Done for today.', 'mizan' ) : '' );
}

const LETTERS = () => [ __( 'M', 'mizan' ), __( 'T', 'mizan' ), __( 'W', 'mizan' ), __( 'T', 'mizan' ), __( 'F', 'mizan' ), __( 'S', 'mizan' ), __( 'S', 'mizan' ) ];

/** One habit row: today's tick, the title and goal, the week's dots, the count. */
function row( h ) {
	const today = todayISO();
	const on = has( h, today );
	const a = area( h.area );
	const met = weekCount( h ) >= minOf( h );
	const s = streak( h );
	const dots = weekDays()
		.map( ( day, i ) => `<button type="button" class="mz-hdot${ has( h, day ) ? ' nw-on' : '' }${ day === today ? ' mz-htoday' : '' }" data-act="h-tick" data-id="${ h.id }" data-v="${ day }"${ day > today ? ' disabled' : '' } aria-label="${ esc( day ) }" aria-pressed="${ has( h, day ) }">${ LETTERS()[ i ] }</button>` )
		.join( '' );
	return `<div class="mz-habit${ on ? ' nw-on' : '' }" style="--nw-c:${ col( a ? a.color : 'orange' ) }"><button type="button" class="mz-hcheck" data-act="h-tick" data-id="${ h.id }" data-v="${ today }" aria-pressed="${ on }" aria-label="${ esc( on ? __( 'Not done today', 'mizan' ) : __( 'Done today', 'mizan' ) ) }">${ on ? icf( 'check-circle', 26 ) : ic( 'circle', 26 ) }</button><div class="mz-hmain"><button type="button" class="mz-htitle" data-act="h-edit" data-id="${ h.id }">${ esc( h.title ) }</button><div class="mz-hmeta">${ goalChip( h.goalId ) }<span class="mz-hcount${ met ? ' mz-hmet' : '' }">${ esc( sprintf( __( '%1$d / %2$d this week', 'mizan' ), weekCount( h ), minOf( h ) ) ) }</span>${ s > 1 ? `<span class="mz-hstreak">${ icf( 'flame', 13 ) }${ s }</span>` : '' }</div></div><div class="mz-hdots">${ dots }</div></div>`;
}

/** The Habits card on Today. */
export function habitsCard() {
	const list = habits();
	const done = list.filter( ( h ) => has( h, todayISO() ) ).length;
	return (
		`<section><div class="nw-label">${ esc( __( 'Habits', 'mizan' ) ) }<span class="nw-n nw-tnum">${ list.length ? esc( sprintf( __( '%1$d of %2$d today', 'mizan' ), done, list.length ) ) : '' }</span><button class="nw-btn nw-sm nw-ghost mz-hadd" type="button" data-act="h-new">${ ic( 'plus', 14 ) }${ esc( __( 'New habit', 'mizan' ) ) }</button></div>` +
		( list.length
			? `<div class="mz-habits">${ list.map( row ).join( '' ) }</div>`
			: `<div class="nw-list"><div class="nw-row">${ ic( 'repeat' ) }<span class="nw-grow">${ esc( __( 'Something you do every day, like half an hour of English. Tick it here each day.', 'mizan' ) ) }</span></div></div>` ) +
		`</section>`
	);
}

/**
 * Add or edit a habit.
 *
 * @param {number|null} id     Habit id.
 * @param {Object}      preset For a new one: goalId, area.
 */
export function editHabit( id, preset = {} ) {
	const h = id ? item( id ) : Object.assign( { title: '', area: 'learn', goalId: 0, min: 5, dates: [] }, preset );
	const goals = AREAS().flatMap( ( a ) => items( 'goal' ).filter( ( g ) => g.area === a.key ) );
	openForm( {
		title: id ? __( 'Edit habit', 'mizan' ) : __( 'New habit', 'mizan' ),
		fields: [
			{ name: 'title', label: __( 'Habit', 'mizan' ), required: true, big: true, autofocus: true, placeholder: __( 'e.g. 30 min of English', 'mizan' ) },
			{ name: 'goalId', label: __( 'Goal it serves', 'mizan' ), type: 'select', options: [ [ '0', __( 'No goal', 'mizan' ) ] ].concat( goals.map( ( g ) => [ String( g.id ), g.title, ` data-color="${ ( area( g.area ) || {} ).color || '' }"` ] ) ) },
			{ name: 'area', label: __( 'Area', 'mizan' ), type: 'select', half: true, options: AREAS().map( ( a ) => [ a.key, a.label, ` data-color="${ a.color }"` ] ) },
			{ name: 'min', label: __( 'Minimum days a week', 'mizan' ), type: 'number', step: 1, half: true, placeholder: '5' },
		],
		values: Object.assign( {}, h, { goalId: String( h.goalId || 0 ), min: h.min || 5 } ),
		extra: id ? `<p class="mz-hint">${ esc( habitLine( h ) ) }. ${ esc( sprintf( __( '%d days done in all.', 'mizan' ), ( h.dates || [] ).length ) ) }</p>` : `<p class="mz-hint">${ esc( __( 'A missed day is not a failure: the minimum is for the week.', 'mizan' ) ) }</p>`,
		save: ( v ) => {
			const goalId = Number( v.goalId ) || 0;
			const g = goalId && item( goalId );
			return saveItem( 'habit', id, Object.assign( v, { goalId, area: g && ! id && ! preset.area ? g.area : v.area, min: Math.min( 7, Math.max( 1, Math.round( Number( v.min ) ) || 5 ) ) } ) );
		},
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}
