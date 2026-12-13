/**
 * Review: the week's numbers, computed from what you logged, and the coach's
 * notes with suggestions you accept or reject.
 *
 * Claude cannot reach a site on your computer, so "Copy for Claude" puts the
 * week's numbers on the clipboard to paste in the chat; the review that comes
 * back is entered with "Write the review" (or later through the REST API
 * once Mizan is online).
 */
import { ic } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { toast } from '../lib/ui.js';
import { items, tasks, setting, iso, parse, fmt, area } from './model.js';
import { saveItem, deleteItem } from './actions.js';
import { openForm } from './form.js';
import { weekStart, sessions, weights } from './health.js';

export const ui = { back: 0 };

const weekKey = ( d ) => {
	const t = new Date( Date.UTC( d.getFullYear(), d.getMonth(), d.getDate() ) );
	const day = t.getUTCDay() || 7;
	t.setUTCDate( t.getUTCDate() + 4 - day );
	const y = new Date( Date.UTC( t.getUTCFullYear(), 0, 1 ) );
	return t.getUTCFullYear() + '-W' + String( Math.ceil( ( ( t - y ) / 864e5 + 1 ) / 7 ) ).padStart( 2, '0' );
};

/** The numbers of one week (back = 0 this week, 1 last week…). */
export function weekStats( back = 0 ) {
	const from = weekStart();
	from.setDate( from.getDate() - 7 * back );
	const to = new Date( from );
	to.setDate( to.getDate() + 7 );
	const inWeek = ( dateStr ) => {
		const d = parse( dateStr );
		return d && d >= from && d < to;
	};
	const ms = ( t ) => t >= from.getTime() && t < to.getTime();
	const prevFrom = new Date( from );
	prevFrom.setDate( prevFrom.getDate() - 7 );
	const avg = ( list ) => ( list.length ? list.reduce( ( a, w ) => a + w.kg, 0 ) / list.length : null );
	const ws = weights().filter( ( w ) => inWeek( w.date ) );
	const wsPrev = weights().filter( ( w ) => {
		const d = parse( w.date );
		return d && d >= prevFrom && d < from;
	} );
	const tx = items( 'tx' ).filter( ( t ) => inWeek( t.date ) );
	const done = tasks().filter( ( t ) => t.status === 'done' && t.doneAt && ms( t.doneAt ) );
	const byArea = {};
	done.forEach( ( t ) => ( byArea[ t.area || 'none' ] = ( byArea[ t.area || 'none' ] || 0 ) + 1 ) );
	const plans = items( 'plan' ).filter( ( p ) => inWeek( p.date ) );
	return {
		key: weekKey( from ),
		from,
		to: new Date( to.getTime() - 864e5 ),
		gym: sessions().filter( ( s ) => s.finished && inWeek( s.date ) ).length,
		gymMin: setting( 'gymMin' ) || 3,
		weight: avg( ws ),
		weightPrev: avg( wsPrev ),
		weighIns: ws.length,
		spent: tx.filter( ( t ) => t.dir === 'out' ).reduce( ( a, t ) => a + t.amount, 0 ),
		earned: tx.filter( ( t ) => t.dir === 'in' ).reduce( ( a, t ) => a + t.amount, 0 ),
		moneyDays: new Set( tx.map( ( t ) => t.date ) ).size,
		done: done.length,
		doneTitles: done.map( ( t ) => t.title ),
		byArea,
		mealDays: new Set( plans.map( ( p ) => p.date ) ).size,
		open: tasks().filter( ( t ) => t.status === 'now' ).map( ( t ) => t.title ),
	};
}

export function viewReview() {
	const s = weekStats( ui.back );
	const review = items( 'review' ).find( ( r ) => r.week === s.key );
	const delta = s.weight !== null && s.weightPrev !== null ? s.weight - s.weightPrev : null;
	const nav = `<div class="nw-acts"><button class="nw-iconbtn nw-box" type="button" data-act="r-prev" aria-label="${ esc( __( 'Previous week', 'mizan' ) ) }">${ ic( 'arrow-left' ) }</button><button class="nw-iconbtn nw-box" type="button" data-act="r-next" aria-label="${ esc( __( 'Next week', 'mizan' ) ) }"${ ui.back ? '' : ' disabled' }>${ ic( 'arrow-right' ) }</button><button class="nw-btn" type="button" data-act="r-copy">${ ic( 'copy', 15 ) }${ esc( __( 'Copy for Claude', 'mizan' ) ) }</button></div>`;
	const kpis =
		`<div class="nw-kpis" style="margin-top:0">` +
		`<div class="nw-kpi"><span>${ esc( __( 'Gym', 'mizan' ) ) }</span><b${ s.gym < s.gymMin && ui.back ? ' class="mz-neg"' : '' }>${ esc( sprintf( _sessions( s.gym ), s.gym ) ) }</b><small>${ esc( sprintf( __( 'minimum %d', 'mizan' ), s.gymMin ) ) }</small></div>` +
		`<div class="nw-kpi"><span>${ esc( __( 'Weight', 'mizan' ) ) }</span><b>${ s.weight !== null ? s.weight.toFixed( 1 ) + ' kg' : '—' }</b><small>${ esc( delta !== null ? sprintf( __( 'avg · %s vs last week', 'mizan' ), ( delta >= 0 ? '+' : '' ) + delta.toFixed( 1 ) ) : sprintf( __( '%d weigh-ins', 'mizan' ), s.weighIns ) ) }</small></div>` +
		`<div class="nw-kpi"><span>${ esc( __( 'Tasks done', 'mizan' ) ) }</span><b>${ s.done }</b><small>${ esc( Object.entries( s.byArea ).map( ( [ k, n ] ) => ( area( k ) || { label: __( 'No area', 'mizan' ) } ).label + ' ' + n ).join( ' · ' ) || __( 'none yet', 'mizan' ) ) }</small></div>` +
		`<div class="nw-kpi"><span>${ esc( __( 'Spent', 'mizan' ) ) }</span><b>${ Math.round( s.spent ).toLocaleString() } MAD</b><small>${ esc( sprintf( __( 'logged on %d of 7 days', 'mizan' ), s.moneyDays ) ) }</small></div></div>`;
	let body;
	if ( review ) {
		const list = ( arr, icon ) => ( arr || [] ).map( ( t ) => `<div class="nw-row">${ ic( icon ) }<span class="nw-grow">${ esc( t ) }</span></div>` ).join( '' );
		body =
			( review.summary ? `<div class="mz-coach" style="margin-top:14px">${ ic( 'sparkle' ) }<p>${ esc( review.summary ) }</p></div>` : '' ) +
			`<div class="nw-two-col"><div class="nw-panel"><h3>${ esc( __( 'What went well', 'mizan' ) ) }</h3><div class="nw-log">${ list( review.good, 'check' ) || `<p class="mz-tgt">—</p>` }</div></div><div class="nw-panel"><h3>${ esc( __( 'What slipped', 'mizan' ) ) }</h3><div class="nw-log">${ list( review.slipped, 'warning-circle' ) || `<p class="mz-tgt">—</p>` }</div></div></div>` +
			`<div class="nw-panel" style="margin-top:14px"><h3>${ esc( __( 'Suggested changes for next week', 'mizan' ) ) }<span>${ esc( __( 'You decide', 'mizan' ) ) }</span></h3><div class="nw-log mz-sugg">${ ( review.suggestions || [] )
				.map( ( g, i ) => `<div class="nw-row"><div class="nw-tm"><b>${ esc( g.text ) }</b><span>${ esc( g.why ) }</span></div><div class="nw-acts"><button class="nw-btn nw-sm${ g.state === 'accepted' ? ' nw-on' : '' }" type="button" data-act="r-pick" data-id="${ review.id }" data-i="${ i }" data-v="accepted">${ ic( 'check', 14 ) }${ esc( __( 'Accept', 'mizan' ) ) }</button><button class="nw-btn nw-sm nw-ghost${ g.state === 'rejected' ? ' nw-on' : '' }" type="button" data-act="r-pick" data-id="${ review.id }" data-i="${ i }" data-v="rejected">${ esc( __( 'Reject', 'mizan' ) ) }</button></div></div>` )
				.join( '' ) || `<p class="mz-tgt">—</p>` }</div></div>` +
			`<div style="margin-top:14px"><button class="nw-btn nw-sm nw-ghost" type="button" data-act="r-write" data-id="${ review.id }">${ ic( 'pencil-simple', 14 ) }${ esc( __( 'Edit the review', 'mizan' ) ) }</button></div>`;
	} else {
		body = `<div class="mz-wempty" style="margin-top:14px">${ ic( 'sparkle', 26 ) }<b>${ esc( __( 'No review for this week yet', 'mizan' ) ) }</b><span>${ esc( __( 'At the end of the week: press “Copy for Claude”, paste it in your chat with Claude, then enter the review here.', 'mizan' ) ) }</span><button class="nw-btn nw-primary" type="button" data-act="r-write">${ ic( 'pencil-simple', 15 ) }${ esc( __( 'Write the review', 'mizan' ) ) }</button></div>`;
	}
	return (
		`<div class="nw-view-head"><div><h1>${ esc( ui.back ? __( 'Review', 'mizan' ) : __( 'Weekly review', 'mizan' ) ) }</h1><p>${ esc( sprintf( /* translators: 1: week key, 2: from, 3: to. */ __( '%1$s · %2$s to %3$s. Numbers come from what you logged.', 'mizan' ), s.key, fmt( iso( s.from ) ), fmt( iso( s.to ) ) ) ) }</p></div>${ nav }</div>` +
		kpis +
		body
	);
}

const _sessions = ( n ) => ( n === 1 ? __( '%d session', 'mizan' ) : __( '%d sessions', 'mizan' ) );

export function copyForClaude() {
	const s = weekStats( ui.back );
	const lines = [
		`Mizan · weekly data · ${ s.key } (${ iso( s.from ) } to ${ iso( s.to ) })`,
		`Gym sessions: ${ s.gym } (minimum ${ s.gymMin }, goal ${ setting( 'gymGoal' ) || 5 })`,
		`Weight: ${ s.weight !== null ? s.weight.toFixed( 1 ) + ' kg average' : 'no entries' }${ s.weightPrev !== null && s.weight !== null ? ` (last week ${ s.weightPrev.toFixed( 1 ) })` : '' }, ${ s.weighIns } weigh-ins`,
		`Tasks done: ${ s.done }${ s.doneTitles.length ? ' — ' + s.doneTitles.join( '; ' ) : '' }`,
		`Still in Now: ${ s.open.join( '; ' ) || 'none' }`,
		`Money: earned ${ Math.round( s.earned ) } MAD, spent ${ Math.round( s.spent ) } MAD, logged on ${ s.moneyDays } of 7 days`,
		`Meals planned on ${ s.mealDays } of 7 days; targets ${ setting( 'kcal' ) } kcal, ${ setting( 'protein' ) } g protein`,
		'',
		'Write my weekly review: what went well, what slipped, and 2–4 suggested changes for next week (each with a short reason).',
	];
	const text = lines.join( '\n' );
	const done = () => toast( __( 'Copied. Paste it in your chat with Claude.', 'mizan' ) );
	if ( navigator.clipboard && navigator.clipboard.writeText ) {
		navigator.clipboard.writeText( text ).then( done, () => fallbackCopy( text, done ) );
	} else {
		fallbackCopy( text, done );
	}
}

function fallbackCopy( text, done ) {
	const ta = document.createElement( 'textarea' );
	ta.value = text;
	document.body.appendChild( ta );
	ta.select();
	try {
		document.execCommand( 'copy' );
		done();
	} catch ( e ) {}
	ta.remove();
}

export function writeReview( id ) {
	const s = weekStats( ui.back );
	const r = id ? items( 'review' ).find( ( x ) => x.id === id ) : { week: s.key, summary: '', good: [], slipped: [], suggestions: [] };
	const sugg = ( r.suggestions || [] ).map( ( g ) => g.text + ( g.why ? ' | ' + g.why : '' ) );
	openForm( {
		title: sprintf( __( 'Review · %s', 'mizan' ), s.key ),
		fields: [
			{ name: 'summary', label: __( 'Summary', 'mizan' ), type: 'textarea' },
			{ name: 'good', label: __( 'What went well (one per line)', 'mizan' ), type: 'lines' },
			{ name: 'slipped', label: __( 'What slipped (one per line)', 'mizan' ), type: 'lines' },
			{ name: 'sugg', label: __( 'Suggestions (one per line: change | reason)', 'mizan' ), type: 'lines' },
		],
		values: Object.assign( {}, r, { sugg } ),
		save: ( v ) => {
			const old = r.suggestions || [];
			const suggestions = v.sugg.map( ( line ) => {
				const [ text, why ] = line.split( '|' ).map( ( x ) => x.trim() );
				const was = old.find( ( g ) => g.text === text );
				return { text, why: why || '', state: was ? was.state : 'open' };
			} );
			return saveItem( 'review', id || null, { week: s.key, summary: v.summary, good: v.good, slipped: v.slipped, suggestions } );
		},
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}

export function pickSuggestion( id, i, state ) {
	const r = items( 'review' ).find( ( x ) => x.id === id );
	if ( ! r ) {
		return;
	}
	const suggestions = r.suggestions.map( ( g, j ) => ( j === i ? Object.assign( {}, g, { state: g.state === state ? 'open' : state } ) : g ) );
	saveItem( 'review', id, { suggestions } );
}
