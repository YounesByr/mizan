/**
 * Goals (NovaWork's roadmap project cards, one per life area) and Decisions
 * (NovaWork's decision cards, for one person: no votes, a date to decide on).
 */
import { ic } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { items, item, AREAS, area, col, fmt, days, todayISO } from './model.js';
import { saveItem, deleteItem } from './actions.js';
import { openForm } from './form.js';

const HORIZONS = () => [
	[ 'near', __( 'Near (months)', 'mizan' ) ],
	[ 'mid', __( 'Mid (a year)', 'mizan' ) ],
	[ 'far', __( 'Far (years)', 'mizan' ) ],
];
const horizonLabel = ( k ) => ( HORIZONS().find( ( h ) => h[ 0 ] === k ) || [ '', '' ] )[ 1 ].replace( / \(.*\)/, '' );

export function viewGoals() {
	const goals = items( 'goal' );
	const cards = AREAS()
		.map( ( a ) => {
			const mine = goals.filter( ( g ) => g.area === a.key );
			const next = mine.find( ( g ) => g.next && g.progress < 100 );
			const rows = mine.length
				? mine
					.map( ( g ) => `<button class="mz-goal-row mz-rowbtn" type="button" data-act="g-edit" data-id="${ g.id }"><div class="mz-gt">${ esc( g.title ) }<span>${ esc( g.measure || horizonLabel( g.horizon ) ) }</span></div><div class="nw-pbar"><i style="width:${ Math.min( 100, g.progress || 0 ) }%"></i></div></button>` )
					.join( '' )
				: `<p class="mz-tgt" style="margin:0">${ esc( __( 'No goal here yet.', 'mizan' ) ) }</p>`;
			const avg = mine.length ? Math.round( mine.reduce( ( s, g ) => s + ( g.progress || 0 ), 0 ) / mine.length ) : 0;
			return `<article class="nw-proj" style="--nw-c:${ col( a.color ) }"><header><span class="nw-dot"></span><h3>${ esc( a.label ) }</h3><button class="nw-iconbtn nw-sqbtn" type="button" data-act="g-new" data-v="${ a.key }" aria-label="${ esc( sprintf( __( 'Add a goal to %s', 'mizan' ), a.label ) ) }">${ ic( 'plus', 15 ) }</button></header><div class="mz-goals">${ rows }</div><div class="nw-stats"><span class="nw-badge${ mine.length ? ' nw-active' : ' nw-paused' }">${ esc(
				mine.length ? sprintf( /* translators: %d: percent. */ __( '%d%% overall', 'mizan' ), avg ) : __( 'Empty', 'mizan' )
			) }</span></div>${ next ? `<div class="nw-next-up"><span>${ esc( __( 'Next up', 'mizan' ) ) }</span><b>${ esc( next.next ) }</b></div>` : '' }</article>`;
		} )
		.join( '' );
	return (
		`<div class="nw-view-head"><div><h1>${ esc( __( 'Goals', 'mizan' ) ) }</h1><p>${ esc( __( 'Seven areas. Each goal shows one next step, never a long plan.', 'mizan' ) ) }</p></div><div class="nw-acts"><button class="nw-btn nw-primary" type="button" data-act="g-new" data-v="work">${ ic( 'plus', 15 ) }${ esc( __( 'New goal', 'mizan' ) ) }</button></div></div>` +
		`<div class="nw-projects" style="margin-top:0">${ cards }</div>`
	);
}

/* Overview card (owner, 2026-12-23): the open goals, least done first, so
 * the ones that need a push are on top. One line each: area dot, title,
 * where you are, a bar. */
export function goalsCard() {
	const open = items( 'goal' )
		.filter( ( g ) => ( g.progress || 0 ) < 100 )
		.sort( ( a, b ) => ( a.progress || 0 ) - ( b.progress || 0 ) );
	const all = items( 'goal' );
	const avg = all.length ? Math.round( all.reduce( ( s, g ) => s + ( g.progress || 0 ), 0 ) / all.length ) : 0;
	const row = ( g ) => {
		const a = area( g.area ) || {};
		return `<button class="mz-ogoal mz-rowbtn" type="button" data-act="g-edit" data-id="${ g.id }" style="--nw-c:${ col( a.color || 'slate' ) }"><span class="nw-dot"></span><span class="nw-grow"><b>${ esc( g.title ) }</b><small>${ esc( g.measure || a.label || '' ) }</small></span><span class="nw-tnum mz-ogp">${ Math.round( g.progress || 0 ) }%</span><i class="nw-pbar"><i style="width:${ Math.min( 100, g.progress || 0 ) }%"></i></i></button>`;
	};
	const body = open.length
		? open.slice( 0, 5 ).map( row ).join( '' )
		: `<div class="nw-empty">${ ic( 'flag' ) }${ esc( all.length ? __( 'Every goal is done. Set the next one.', 'mizan' ) : __( 'No goals yet.', 'mizan' ) ) }</div>`;
	return `<section class="nw-panel mz-ocard"><h3>${ esc( __( 'Goals', 'mizan' ) ) }<span>${ esc( sprintf( __( '%d%% overall', 'mizan' ), avg ) ) }</span></h3>${ body }<a class="mz-more" href="#goals">${ esc( open.length > 5 ? sprintf( __( 'All %d goals', 'mizan' ), open.length ) : __( 'All goals', 'mizan' ) ) }${ ic( 'arrow-right', 14 ) }</a></section>`;
}

export function editGoal( id, areaKey ) {
	const g = id ? item( id ) : { area: areaKey || 'work', title: '', horizon: 'near', progress: 0, measure: '', next: '' };
	openForm( {
		title: id ? __( 'Edit goal', 'mizan' ) : sprintf( __( 'New goal · %s', 'mizan' ), ( area( g.area ) || {} ).label || '' ),
		fields: [
			{ name: 'title', label: __( 'Goal', 'mizan' ), required: true, big: true, autofocus: true, placeholder: __( 'What do you want?', 'mizan' ) },
			{ name: 'area', label: __( 'Area', 'mizan' ), type: 'select', half: true, options: AREAS().map( ( a ) => [ a.key, a.label, ` data-color="${ a.color }"` ] ) },
			{ name: 'horizon', label: __( 'Horizon', 'mizan' ), type: 'select', half: true, options: HORIZONS() },
			{ name: 'measure', label: __( 'Where you are', 'mizan' ), half: true, placeholder: __( 'e.g. 300 / 2,900 paid', 'mizan' ) },
			{ name: 'progress', label: __( 'Progress (%)', 'mizan' ), type: 'number', step: 5, half: true },
			{ name: 'next', label: __( 'The one next step', 'mizan' ), placeholder: __( 'Small enough to do this week', 'mizan' ) },
		],
		values: g,
		save: ( v ) => saveItem( 'goal', id, Object.assign( v, { progress: Math.max( 0, Math.min( 100, Math.round( v.progress ) || 0 ) ) } ) ),
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}

/* ---------- Decisions ---------- */
export function viewDecisions() {
	const all = items( 'decision' );
	const open = all.filter( ( d ) => ! d.decided );
	const done = all.filter( ( d ) => d.decided ).sort( ( a, b ) => ( a.decided < b.decided ? 1 : -1 ) );
	const due = ( d ) => {
		if ( ! d.decideBy ) {
			return '';
		}
		const n = days( d.decideBy );
		const cls = n !== null && n < 0 ? ' nw-late' : n !== null && n <= 14 ? ' nw-soon' : '';
		return `<span class="nw-due${ cls }">${ ic( 'calendar-blank' ) }${ esc( sprintf( __( 'Decide by %s', 'mizan' ), fmt( d.decideBy ) ) ) }</span>`;
	};
	const card = ( d ) =>
		`<article class="nw-dec${ d.decided ? ' nw-decided' : '' }"><div class="nw-q">${ esc( d.question ) }</div>${ d.decided ? `<div class="nw-ans">${ esc( d.answer ) }</div>` : `<div class="nw-opts">${ esc( d.context ) }${ ( d.options || [] ).length ? `<ul class="mz-opts">${ d.options.map( ( o ) => `<li>${ esc( o ) }</li>` ).join( '' ) }</ul>` : '' }</div>` }<div class="nw-foot">${
			d.decided ? `<span class="nw-due">${ ic( 'check' ) }${ esc( sprintf( __( 'Decided %s', 'mizan' ), fmt( d.decided ) ) ) }</span>` : due( d )
		}<span class="nw-sp"></span>${ d.decided ? '' : `<button class="nw-btn nw-secondary" type="button" data-act="d-decide" data-id="${ d.id }">${ ic( 'check', 15 ) }${ esc( __( 'Decide', 'mizan' ) ) }</button>` }<button class="nw-iconbtn nw-sqbtn" type="button" data-act="d-edit" data-id="${ d.id }" aria-label="${ esc( __( 'Edit decision', 'mizan' ) ) }">${ ic( 'pencil-simple', 16 ) }</button></div></article>`;
	return (
		`<div class="nw-view-head"><div><h1>${ esc( __( 'Decisions', 'mizan' ) ) }</h1><p>${ esc( __( 'Big questions, written down. Decide with facts, on a date, not from fear.', 'mizan' ) ) }</p></div><div class="nw-acts"><button class="nw-btn nw-primary" type="button" data-act="d-new">${ ic( 'plus', 15 ) }${ esc( __( 'New decision', 'mizan' ) ) }</button></div></div>` +
		`<div class="nw-dec-cols"><section><div class="nw-sec">${ esc( __( 'Open', 'mizan' ) ) }<span class="nw-tnum">${ open.length }</span></div><div class="nw-decs">${ open.length ? open.map( card ).join( '' ) : `<div class="nw-empty">${ ic( 'scales' ) }${ esc( __( 'No open questions.', 'mizan' ) ) }</div>` }</div></section>` +
		`<section><div class="nw-sec">${ esc( __( 'Decided', 'mizan' ) ) }<span class="nw-tnum">${ done.length }</span></div><div class="nw-decs">${ done.length ? done.map( card ).join( '' ) : `<div class="nw-empty">${ ic( 'check' ) }${ esc( __( 'Nothing decided yet.', 'mizan' ) ) }</div>` }</div></section></div>`
	);
}

export function editDecision( id, decide ) {
	const d = id ? item( id ) : { question: '', context: '', options: [], decideBy: '', answer: '', decided: '' };
	const fields = decide
		? [
			{ type: 'html', html: `<p class="mz-bname" style="margin:0 0 4px">${ esc( d.question ) }</p>` },
			{ name: 'answer', label: __( 'Your decision, and why', 'mizan' ), type: 'textarea', required: true, autofocus: true },
			{ name: 'decided', label: __( 'Date', 'mizan' ), type: 'date' },
		]
		: [
			{ name: 'question', label: __( 'Question', 'mizan' ), required: true, big: true, autofocus: true, placeholder: __( 'What do you need to decide?', 'mizan' ) },
			{ name: 'context', label: __( 'Context: for and against', 'mizan' ), type: 'textarea' },
			{ name: 'options', label: __( 'Options (one per line)', 'mizan' ), type: 'lines' },
			{ name: 'decideBy', label: __( 'Decide by', 'mizan' ), type: 'date', half: true },
			{ name: 'decided', label: __( 'Decided on (empty = open)', 'mizan' ), type: 'date', half: true },
			{ name: 'answer', label: __( 'Decision', 'mizan' ), type: 'textarea' },
		];
	openForm( {
		title: decide ? __( 'Decide', 'mizan' ) : id ? __( 'Edit decision', 'mizan' ) : __( 'New decision', 'mizan' ),
		fields,
		values: decide ? Object.assign( {}, d, { decided: todayISO() } ) : d,
		save: ( v ) => saveItem( 'decision', id, v, decide ? __( 'Decided. One less thing on your mind.', 'mizan' ) : '' ),
		remove: id && ! decide ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}
