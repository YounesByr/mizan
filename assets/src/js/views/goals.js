/**
 * Goals (NovaWork's roadmap project cards, one per life area) and Decisions
 * (NovaWork's decision cards, for one person: no votes, a date to decide on).
 */
import { ic } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { items, item, AREAS, area, col, fmt, days, todayISO } from './model.js';
import { saveItem, deleteItem, upload } from './actions.js';
import { toast } from '../lib/ui.js';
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
	return visionBoard( goals ) + `<div class="nw-projects" style="margin-top:0">${ cards }</div>`;
}

/* ---------- Vision board (owner, 2026-12-26) ----------
 * The top of Goals, after a portfolio he liked: "Goals" big in the middle in
 * a selection frame, photos of what he works toward pinned around it like
 * taped polaroids. Photos are their own records (vision), each with a short
 * caption; a click edits it. Up to eight sit around the title on a computer;
 * on a phone they wrap under it. */
const SPOTS = [
	[ 'left:1%;top:6%', -7 ],
	[ 'left:15%;top:33%', 5 ],
	[ 'left:2%;top:60%', -3 ],
	[ 'right:1%;top:5%', 6 ],
	[ 'right:15%;top:32%', -5 ],
	[ 'right:3%;top:60%', 4 ],
	[ 'left:29%;bottom:-58px', -4 ],
	[ 'right:29%;bottom:-64px', 5 ],
];
const TAPES = [ 'gold', 'pink', 'sky', 'mint', 'peach', 'grape' ];
export const visions = () => items( 'vision' );

function visionBoard( goals ) {
	const pics = visions().slice( 0, SPOTS.length );
	const avg = goals.length ? Math.round( goals.reduce( ( s, g ) => s + ( g.progress || 0 ), 0 ) / goals.length ) : 0;
	const pol = ( p, i ) => {
		const [ pos, rot ] = SPOTS[ i ];
		return `<button class="mz-pol" type="button" data-act="v-edit" data-id="${ p.id }" style="${ pos };--r:${ rot }deg;--tape:var(--nw-c-${ TAPES[ i % TAPES.length ] })" aria-label="${ esc( p.caption || __( 'Edit photo', 'mizan' ) ) }"><span class="mz-pol-img">${ p.imgUrl ? `<img src="${ esc( p.imgUrl ) }" alt="" loading="lazy">` : ic( 'image', 22 ) }</span><span class="mz-pol-cap${ p.caption ? '' : ' mz-pol-empty' }">${ esc( p.caption || __( 'Add a caption', 'mizan' ) ) }</span></button>`;
	};
	const empty = pics.length
		? ''
		: [ 0, 3, 1 ].map( ( i ) => `<button class="mz-pol mz-pol-add" type="button" data-act="v-add" style="${ SPOTS[ i ][ 0 ] };--r:${ SPOTS[ i ][ 1 ] }deg;--tape:var(--nw-c-${ TAPES[ i ] })"><span class="mz-pol-img">${ ic( 'plus', 22 ) }</span><span class="mz-pol-cap">${ esc( __( 'Add a photo', 'mizan' ) ) }</span></button>` ).join( '' );
	return `<section class="mz-vision" aria-label="${ esc( __( 'What I am working toward', 'mizan' ) ) }"><div class="mz-vinner">` +
		`<div class="mz-vcenter"><span class="mz-vtag">${ esc( __( 'the life I am building', 'mizan' ) ) }</span>` +
		`<h1 class="mz-vtitle"><span>${ esc( __( 'Goals', 'mizan' ) ) }</span><i></i><i></i><i></i><i></i></h1>` +
		`<span class="mz-vsize">${ esc( sprintf( __( '%1$d goals · %2$d%% overall', 'mizan' ), goals.length, avg ) ) }</span>` +
		`<p class="mz-vline">${ esc( __( 'Seven areas. Each goal shows one next step, never a long plan.', 'mizan' ) ) }</p>` +
		`<div class="mz-vacts"><button class="nw-btn nw-primary" type="button" data-act="g-new" data-v="work">${ ic( 'plus', 15 ) }${ esc( __( 'New goal', 'mizan' ) ) }</button><button class="nw-btn" type="button" data-act="v-add">${ ic( 'image', 15 ) }${ esc( __( 'Add photos', 'mizan' ) ) }</button></div></div>` +
		`<div class="mz-vpics">${ pics.map( pol ).join( '' ) }${ empty }</div></div></section>`;
}

/** Pick one or more photos; each becomes a polaroid, caption added after. */
export function addVisions() {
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
			if ( up && up.id && ( await saveItem( 'vision', null, { img: up.id, caption: '' } ) ) ) {
				done++;
			}
		}
		toast( done === 1 ? __( '1 photo added. Click it to write a caption.', 'mizan' ) : sprintf( __( '%d photos added. Click one to write its caption.', 'mizan' ), done ) );
	} );
	input.click();
}

export function editVision( id ) {
	const p = item( id );
	if ( ! p ) {
		return;
	}
	openForm( {
		title: __( 'Edit photo', 'mizan' ),
		fields: [
			{ name: 'caption', label: __( 'Caption', 'mizan' ), autofocus: true, placeholder: __( 'e.g. Canada, my own app, the body I train for', 'mizan' ) },
			{ name: 'img', label: __( 'Photo', 'mizan' ), type: 'image', url: p.imgUrl },
		],
		values: p,
		save: ( v ) => saveItem( 'vision', id, v ),
		remove: () => deleteItem( id, __( 'Deleted.', 'mizan' ) ),
	} );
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
