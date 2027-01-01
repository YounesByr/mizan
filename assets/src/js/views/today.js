/**
 * Today: your three, what waits in Next, the inbox nudge, done today.
 *
 * Built on NovaWork's Focus view (views/focus.js): the same slots, labels and
 * empty slot, for one person.
 */
import { ic } from '../lib/icons.js';
import { __, _n, sprintf } from '../lib/i18n.js';
import { esc, dayStart } from '../lib/format.js';
import { inStatus, nowLimit, tasks, items, areaChip, goalChip, subBadge, dueHTML, prio, checkBtn, AREAS, col, cpair } from './model.js';
import { weekStats } from './review.js';
import { habitsCard } from './habits.js';
import { wishes, WISH_CATS, monthTotals, MAD, recurCard } from './money.js';
import { weekSessions, dayTotals } from './health.js';
import { gymGoal, setting, todayISO } from './model.js';

export function viewToday() {
	const limit = nowLimit();
	const mine = inStatus( 'now' );
	const start = dayStart( Date.now() );
	const doneToday = tasks()
		.filter( ( t ) => t.status === 'done' && ( t.doneAt || 0 ) >= start )
		.sort( ( a, b ) => ( b.doneAt || 0 ) - ( a.doneAt || 0 ) );
	const next = inStatus( 'next' );
	const inbox = inStatus( 'inbox' );

	const meta = ( t ) => {
		const parts = areaChip( t.area ) + goalChip( t.goalId ) + subBadge( t ) + dueHTML( t.due, t.status );
		return parts ? `<div class="nw-meta">${ parts }</div>` : '';
	};
	const slot = ( t ) =>
		t
			? `<li class="nw-slot" data-drag data-id="${ t.id }">${ checkBtn( t ) }<div class="nw-t" data-act="edit-task" data-id="${ t.id }">${ esc( t.title ) }</div>${ prio( t.priority ) || '<span></span>' }<span></span>${ meta( t ) }</li>`
			: `<li class="nw-slot nw-empty" data-tail>${ ic( 'circle-dashed' ) }<div class="nw-t">${ esc( __( 'Open slot', 'mizan' ) ) }</div><button class="nw-btn nw-sm nw-ghost" type="button" data-act="new-task" data-status="now">${ ic( 'plus', 14 ) }${ esc( __( 'Add', 'mizan' ) ) }</button></li>`;

	const nextLine = next.length
		? `<a class="mz-more" href="#board">${ esc( sprintf( /* translators: %d: number of tasks. */ _n( '%d more waiting in Next', '%d more waiting in Next', next.length, 'mizan' ), next.length ) ) }${ ic( 'arrow-right', 14 ) }</a>`
		: '';

	const inboxCard = inbox.length
		? `<section><div class="nw-label">${ esc( __( 'Inbox', 'mizan' ) ) }<span class="nw-n nw-tnum">${ inbox.length }</span></div><a class="nw-list mz-inbox-nudge" href="#inbox"><div class="nw-row">${ ic( 'tray' ) }<span class="nw-grow">${ esc(
			sprintf( /* translators: %d: number of items. */ _n( '%d item waits to be sorted.', '%d items wait to be sorted.', inbox.length, 'mizan' ), inbox.length )
		) }</span><span class="nw-btn nw-sm nw-ghost">${ esc( __( 'Sort', 'mizan' ) ) }${ ic( 'arrow-right', 14 ) }</span></div></a></section>`
		: '';

	const open = tasks().filter( ( t ) => t.status !== 'done' && t.status !== 'inbox' );
	const most = Math.max( 1, ...AREAS().map( ( a ) => open.filter( ( t ) => t.area === a.key ).length ) );
	const areas = AREAS()
		.map( ( a ) => {
			const n = open.filter( ( t ) => t.area === a.key ).length;
			return `<div class="nw-hbar" style="--nw-c:${ col( a.color ) }"><div class="nw-nm"><span class="nw-dot"></span><span>${ esc( a.label ) }</span></div><span class="nw-v nw-tnum">${ n }</span><div class="nw-track"><i style="width:${ Math.round( ( 100 * n ) / most ) }%"></i></div></div>`;
		} )
		.join( '' );

	const w = weekStats( 0 );
	const bar = ( name, v, max, c ) => `<div class="nw-hbar" style="--nw-c:${ col( c ) }"><div class="nw-nm"><span class="nw-dot"></span><span>${ esc( name ) }</span></div><span class="nw-v nw-tnum">${ v } / ${ max }</span><div class="nw-track"><i style="width:${ Math.min( 100, Math.round( ( 100 * v ) / max ) ) }%"></i></div></div>`;
	const thisWeek = `<section><div class="nw-label">${ esc( __( 'This week', 'mizan' ) ) }<span class="nw-n nw-tnum">${ esc( w.key ) }</span></div><div class="nw-panel">${ bar( sprintf( __( 'Gym · minimum %d', 'mizan' ), w.gymMin ), w.gym, w.gymMin, 'emerald' ) }${ bar( __( 'Weigh-ins', 'mizan' ), w.weighIns, 7, 'blue' ) }${ bar( __( 'Money logged', 'mizan' ), w.moneyDays, 7, 'amber' ) }${ bar( __( 'Meals planned', 'mizan' ), w.mealDays, 7, 'rose' ) }</div></section>`;
	const review = items( 'review' ).slice().sort( ( a, b ) => ( a.week < b.week ? 1 : -1 ) )[ 0 ];
	const coach = review && review.summary ? `<section><div class="nw-label">${ esc( __( 'From your coach', 'mizan' ) ) }</div><div class="mz-coach">${ ic( 'sparkle' ) }<p>${ esc( review.summary ) }</p></div></section>` : '';
	const top = wishes().filter( ( x ) => ! x.boughtOn ).slice( 0, 3 );
	const catOf = ( k ) => WISH_CATS().find( ( c ) => c[ 0 ] === k ) || WISH_CATS()[ 9 ];
	const wishTop = top.length
		? `<section><div class="nw-label">${ esc( __( 'From my wishlist', 'mizan' ) ) }<span class="nw-n">${ esc( __( 'Top 3', 'mizan' ) ) }</span></div><div class="nw-list mz-wtop">${ top
			.map( ( x ) => {
				const c = catOf( x.cat );
				return `<a class="nw-row" href="#money"><span class="mz-wthumb">${ x.imgUrl ? `<img src="${ esc( x.imgUrl ) }" alt="">` : ic( 'image' ) }</span><span class="nw-grow"><b>${ esc( x.name ) }</b></span><span class="mz-cicon" style="${ cpair( c[ 3 ] ) }" title="${ esc( c[ 1 ] ) }">${ ic( c[ 2 ], 18 ) }</span><span class="nw-badge${ x.when === 'soon' ? ' nw-active' : ' nw-paused' }">${ esc( x.when === 'soon' ? __( 'Soon', 'mizan' ) : __( 'Later', 'mizan' ) ) }</span><span class="mz-amt">${ x.price ? esc( x.price + ( /[a-z]/i.test( x.price ) ? '' : ' MAD' ) ) : `<span class="mz-noprice">${ esc( __( 'No price yet', 'mizan' ) ) }</span>` }</span></a>`;
			} )
			.join( '' ) }</div><a class="mz-more" href="#money">${ esc( __( 'See the whole wishlist', 'mizan' ) ) }${ ic( 'arrow-right', 14 ) }</a></section>`
		: '';

	const left =
		`<section><div class="nw-label">${ esc( __( 'Your three', 'mizan' ) ) }<span class="nw-n nw-tnum">${ esc( sprintf( /* translators: 1: tasks in Now, 2: the limit (3). */ __( '%1$d of %2$d', 'mizan' ), mine.length, limit ) ) }</span></div>` +
		`<ol class="nw-slots" data-zone="now">${ mine.map( slot ).join( '' ) }${ Array.from( { length: Math.max( 0, limit - mine.length ) }, () => slot( null ) ).join( '' ) }</ol>${ nextLine }</section>` +
		habitsCard() +
		inboxCard +
		recurCard() +
		wishTop;

	const right =
		thisWeek +
		coach +
		`<section><div class="nw-label">${ esc( __( 'Done today', 'mizan' ) ) }<span class="nw-n nw-tnum">${ doneToday.length }</span></div>` +
		( doneToday.length
			? `<div class="nw-list">${ doneToday.map( ( t ) => `<div class="nw-row">${ ic( 'check-circle' ) }<span class="nw-grow mz-done-t" data-act="edit-task" data-id="${ t.id }">${ esc( t.title ) }</span>${ areaChip( t.area ) }</div>` ).join( '' ) }</div>`
			: `<div class="nw-empty">${ ic( 'sparkle' ) }${ esc( __( 'Nothing done yet today. Start with the first of your three.', 'mizan' ) ) }</div>` ) +
		`</section>` +
		`<section><div class="nw-label">${ esc( __( 'Open tasks by area', 'mizan' ) ) }<span class="nw-n nw-tnum">${ open.length }</span></div><div class="nw-panel">${ areas }</div></section>`;

	const date = new Date().toLocaleDateString( undefined, { weekday: 'long', day: 'numeric', month: 'long' } );
	return (
		`<div class="nw-view-head"><div><h1>${ esc( __( 'Today', 'mizan' ) ) }</h1><p>${ esc( sprintf( /* translators: %s: today's date. */ __( '%s. Three things at a time. Everything else waits in Next.', 'mizan' ), date ) ) }</p></div>` +
		`<div class="nw-acts"><button class="nw-btn" type="button" data-act="new-task" data-status="next">${ ic( 'plus', 15 ) }${ esc( __( 'New task', 'mizan' ) ) }</button></div></div>` +
		strip() +
		`<div class="nw-focus"><div class="nw-stack">${ left }</div><div class="nw-stack nw-side">${ right }</div></div>`
	);
}

/* Overview numbers (owner, 2026-12-23): the four that tell how the week goes. */
function strip() {
	const gym = weekSessions();
	const goal = gymGoal();
	const m = monthTotals();
	const left = m.inc - m.out;
	const kcal = Math.round( dayTotals( todayISO() ).kcal );
	const kGoal = setting( 'kcal' ) || 2400;
	const open = tasks().filter( ( t ) => t.status !== 'done' && t.status !== 'inbox' ).length;
	const inbox = inStatus( 'inbox' ).length;
	const pct = ( a, b ) => Math.max( 0, Math.min( 100, b ? ( a / b ) * 100 : 0 ) );
	const kpi = ( href, label, big, small, sub, bar ) =>
		`<a class="nw-kpi mz-okpi" href="${ href.split( '|' )[ 0 ] }"${ href.includes( '|' ) ? ` data-htab="${ href.split( '|' )[ 1 ] }"` : '' }><span class="mz-okl">${ esc( label ) }</span><b class="nw-tnum">${ big }${ small ? `<small> / ${ esc( small ) }</small>` : '' }</b>${ bar === undefined ? '' : `<i class="nw-pbar"><i style="width:${ bar }%"></i></i>` }<small>${ esc( sub ) }</small></a>`;
	return (
		`<div class="nw-kpis mz-ostrip">` +
		kpi( '#health|workout:session', __( 'Gym this week', 'mizan' ), gym, String( goal ), gym >= 3 ? __( 'minimum reached', 'mizan' ) : sprintf( __( '%d more to the minimum of 3', 'mizan' ), 3 - gym ), pct( gym, goal ) ) +
		kpi( '#health|meals:day', __( 'Calories today', 'mizan' ), kcal.toLocaleString(), kGoal.toLocaleString(), __( 'from today’s planned meals', 'mizan' ), pct( kcal, kGoal ) ) +
		kpi( '#money', __( 'Money left', 'mizan' ), `<em class="mz-okv${ left < 0 ? ' mz-neg' : '' }">${ esc( MAD( left ) ) }</em>`, '', sprintf( __( '%1$s in · %2$s out this month', 'mizan' ), MAD( m.inc ), MAD( m.out ) ) ) +
		kpi( '#board', __( 'Open tasks', 'mizan' ), open, '', inbox ? sprintf( _n( '%d in the inbox to sort', '%d in the inbox to sort', inbox, 'mizan' ), inbox ) : __( 'inbox is clear', 'mizan' ) ) +
		`</div>`
	);
}
