/**
 * Goals (NovaWork's roadmap project cards, one per life area) and Decisions
 * (NovaWork's decision cards, for one person: no votes, a date to decide on).
 */
import { ic } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { store, items, item, AREAS, area, col, fmt, days, todayISO, goalTasks, goalProgress, goalNext } from './model.js';
import { saveItem, deleteItem, upload, write, keepTask, markDone, setStatus } from './actions.js';
import { post, del } from '../lib/api.js';
import { goalHabits, habitLine, editHabit } from './habits.js';
import { toast } from '../lib/ui.js';
import { openForm } from './form.js';

const HORIZONS = () => [
	[ 'near', __( 'Near (months)', 'mizan' ) ],
	[ 'mid', __( 'Mid (a year)', 'mizan' ) ],
	[ 'far', __( 'Far (years)', 'mizan' ) ],
];
const horizonLabel = ( k ) => ( HORIZONS().find( ( h ) => h[ 0 ] === k ) || [ '', '' ] )[ 1 ].replace( / \(.*\)/, '' );
/** "2 / 5 tasks" when the goal has tasks, else what was typed. */
const goalMeta = ( g ) => {
	const list = goalTasks( g.id );
	return list.length ? sprintf( __( '%1$d / %2$d tasks', 'mizan' ), list.filter( ( t ) => t.status === 'done' ).length, list.length ) : g.measure || horizonLabel( g.horizon );
};

export function viewGoals() {
	const goals = items( 'goal' );
	const cards = AREAS()
		.map( ( a, i ) => {
			const mine = goals.filter( ( g ) => g.area === a.key );
			// Next up: the first open task of the first goal that has one.
			const next = mine.map( goalNext ).find( Boolean );
			const rows = mine.length
				? mine
					.map( ( g ) => `<button class="mz-goal-row mz-rowbtn" type="button" data-act="g-edit" data-id="${ g.id }"><div class="mz-gt">${ esc( g.title ) }<span>${ esc( goalMeta( g ) ) }</span></div><div class="nw-pbar"><i style="width:${ goalProgress( g ) }%"></i></div></button>` )
					.join( '' )
				: `<p class="mz-tgt" style="margin:0">${ esc( __( 'No goal here yet.', 'mizan' ) ) }</p>`;
			// Habits that serve these goals: whether you are walking, beside where you are.
			const hab = mine.flatMap( ( g ) => goalHabits( g.id ) );
			const habRows = hab.length ? `<div class="mz-ghabits">${ hab.map( ( h ) => `<button type="button" class="mz-ghabit" data-act="h-edit" data-id="${ h.id }">${ ic( 'repeat', 14 ) }<b>${ esc( h.title ) }</b><span>${ esc( habitLine( h ) ) }</span></button>` ).join( '' ) }</div>` : '';
			const avg = mine.length ? Math.round( mine.reduce( ( s, g ) => s + goalProgress( g ), 0 ) / mine.length ) : 0;
			return `<article class="nw-proj" style="--nw-c:${ col( a.color ) };order:${ i }"><header><span class="nw-dot"></span><h3>${ esc( a.label ) }</h3><button class="nw-iconbtn nw-sqbtn" type="button" data-act="g-new" data-v="${ a.key }" aria-label="${ esc( sprintf( __( 'Add a goal to %s', 'mizan' ), a.label ) ) }">${ ic( 'plus', 15 ) }</button></header><div class="mz-goals">${ rows }</div>${ habRows }<div class="nw-stats"><span class="nw-badge${ mine.length ? ' nw-active' : ' nw-paused' }">${ esc(
				mine.length ? sprintf( /* translators: %d: percent. */ __( '%d%% overall', 'mizan' ), avg ) : __( 'Empty', 'mizan' )
			) }</span></div>${ next ? `<div class="nw-next-up"><span>${ esc( __( 'Next up', 'mizan' ) ) }</span>${ next.id ? `<b class="mz-nextt" data-act="edit-task" data-id="${ next.id }">${ esc( next.title ) }</b>` : `<b>${ esc( next.title ) }</b>` }</div>` : '' }</article>`;
		} );
	// Two columns that each stack their cards (owner, 2027-01-01): a short card
	// leaves no hole. Cards alternate left and right, so areas still read in
	// order; on one column `order` puts them back in sequence.
	const half = ( r ) => cards.filter( ( _, i ) => i % 2 === r ).join( '' );
	return visionBoard( goals ) + `<div class="nw-projects mz-goalcards" style="margin-top:0"><div class="mz-gcol">${ half( 0 ) }</div><div class="mz-gcol">${ half( 1 ) }</div></div>`;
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
	const avg = goals.length ? Math.round( goals.reduce( ( s, g ) => s + goalProgress( g ), 0 ) / goals.length ) : 0;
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
	const linked = id ? goalTasks( id ) : [];
	// Tasks that lead to the goal (owner, 2027-01-01): tick one done and the bar moves.
	const taskRow = ( t ) =>
		`<div class="mz-gtask${ t.status === 'done' ? ' nw-done' : '' }" data-tid="${ t.id }"><button class="mz-gcheck" type="button" data-gtick aria-pressed="${ t.status === 'done' }" aria-label="${ esc( t.status === 'done' ? __( 'Mark not done', 'mizan' ) : __( 'Mark done', 'mizan' ) ) }">${ ic( t.status === 'done' ? 'check-circle' : 'circle', 20 ) }</button><span class="nw-grow">${ esc( t.title ) }</span><small>${ esc( { now: __( 'Now', 'mizan' ), next: __( 'Next', 'mizan' ), later: __( 'Later', 'mizan' ), inbox: __( 'Inbox', 'mizan' ), done: __( 'Done', 'mizan' ) }[ t.status ] || '' ) }</small><button class="nw-iconbtn mz-del" type="button" data-gdel aria-label="${ esc( sprintf( __( 'Delete %s', 'mizan' ), t.title ) ) }">${ ic( 'trash', 15 ) }</button></div>`;
	const tasksHtml = id
		? `<div class="nw-field"><label>${ esc( __( 'Tasks that lead to it', 'mizan' ) ) }</label><div class="mz-gtasks" data-gtasks>${ linked
			.slice()
			.sort( ( a, b ) => ( a.status === 'done' ) - ( b.status === 'done' ) || ( a.order || 0 ) - ( b.order || 0 ) )
			.map( taskRow )
			.join( '' ) }</div><div class="mz-gadd"><input class="nw-input" data-gnew placeholder="${ esc( __( 'Add a task, then Enter', 'mizan' ) ) }" maxlength="200"><button class="nw-btn nw-sm" type="button" data-gaddbtn>${ ic( 'plus', 14 ) }${ esc( __( 'Add', 'mizan' ) ) }</button></div><p class="mz-hint" data-gprog></p></div>`
		: `<p class="mz-hint">${ esc( __( 'Save the goal, then open it again to add the tasks that lead to it.', 'mizan' ) ) }</p>`;
	const habs = id ? goalHabits( id ) : [];
	const habitsHtml = id
		? `<div class="nw-field"><label>${ esc( __( 'Habits that serve it', 'mizan' ) ) }</label>${ habs.length ? `<div class="mz-gtasks">${ habs.map( ( h ) => `<div class="mz-gtask">${ ic( 'repeat', 18 ) }<span class="nw-grow">${ esc( h.title ) }</span><small>${ esc( habitLine( h ) ) }</small></div>` ).join( '' ) }</div>` : '' }<button class="nw-btn nw-sm nw-ghost" type="button" data-ghabit>${ ic( 'plus', 14 ) }${ esc( __( 'Add a habit', 'mizan' ) ) }</button><p class="mz-hint">${ esc( __( 'Habits are ticked each day on Today. They do not move the bar: the bar is where you are, a habit is whether you keep walking.', 'mizan' ) ) }</p></div>`
		: '';
	const fields = [
		{ name: 'title', label: __( 'Goal', 'mizan' ), required: true, big: true, autofocus: ! id, placeholder: __( 'What do you want?', 'mizan' ) },
		{ name: 'area', label: __( 'Area', 'mizan' ), type: 'select', half: true, options: AREAS().map( ( a ) => [ a.key, a.label, ` data-color="${ a.color }"` ] ) },
		{ name: 'horizon', label: __( 'Horizon', 'mizan' ), type: 'select', half: true, options: HORIZONS() },
		{ name: 'measure', label: __( 'Where you are', 'mizan' ), half: true, placeholder: __( 'e.g. 300 / 2,900 paid', 'mizan' ) },
	];
	// With tasks, progress and "Next up" come from them; without, they are typed.
	if ( ! linked.length ) {
		fields.push( { name: 'progress', label: __( 'Progress (%)', 'mizan' ), type: 'number', step: 5, half: true } );
		fields.push( { name: 'next', label: __( 'The one next step (or add tasks below)', 'mizan' ), placeholder: __( 'Small enough to do this week', 'mizan' ) } );
	}
	openForm( {
		title: id ? __( 'Edit goal', 'mizan' ) : sprintf( __( 'New goal · %s', 'mizan' ), ( area( g.area ) || {} ).label || '' ),
		fields,
		values: g,
		extra: tasksHtml + habitsHtml,
		save: ( v ) => saveItem( 'goal', id, 'progress' in v ? Object.assign( v, { progress: Math.max( 0, Math.min( 100, Math.round( v.progress ) || 0 ) ) } ) : v ),
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
		wire: ( form ) => {
			const hb = form.querySelector( '[data-ghabit]' );
			if ( hb ) {
				hb.addEventListener( 'click', () => editHabit( null, { goalId: id, area: g.area } ) );
			}
			const box = form.querySelector( '[data-gtasks]' );
			if ( ! box ) {
				return;
			}
			const prog = () => {
				const list = goalTasks( id );
				const done = list.filter( ( t ) => t.status === 'done' ).length;
				form.querySelector( '[data-gprog]' ).textContent = list.length
					? sprintf( __( '%1$d of %2$d done · %3$d%%. Progress and Next up follow these tasks.', 'mizan' ), done, list.length, Math.round( ( done / list.length ) * 100 ) )
					: __( 'No tasks yet. Add the steps that get you there; each one done moves the bar.', 'mizan' );
			};
			box.addEventListener( 'click', async ( e ) => {
				// Delete: two clicks, as everywhere in Mizan. The first arms the button.
				const d = e.target.closest( '[data-gdel]' );
				if ( d ) {
					if ( ! d.classList.contains( 'nw-armed' ) ) {
						d.classList.add( 'nw-armed' );
						d.title = __( 'Click again to delete', 'mizan' );
						setTimeout( () => d.isConnected && d.classList.remove( 'nw-armed' ), 3000 );
						return;
					}
					const row = d.closest( '[data-tid]' );
					const tid = Number( row.dataset.tid );
					store().remove( 'tasks', tid );
					row.remove();
					prog();
					write( () => del( 'tasks/' + tid ), __( 'Task deleted.', 'mizan' ) );
					return;
				}
				const b = e.target.closest( '[data-gtick]' );
				if ( ! b ) {
					return;
				}
				const row = b.closest( '[data-tid]' );
				const tid = Number( row.dataset.tid );
				const wasDone = b.getAttribute( 'aria-pressed' ) === 'true';
				if ( wasDone ) {
					await setStatus( tid, 'next' );
				} else {
					markDone( tid );
				}
				row.classList.toggle( 'nw-done', ! wasDone );
				b.setAttribute( 'aria-pressed', String( ! wasDone ) );
				b.innerHTML = ic( wasDone ? 'circle' : 'check-circle', 20 );
				row.querySelector( 'small' ).textContent = wasDone ? __( 'Next', 'mizan' ) : __( 'Done', 'mizan' );
				prog();
			} );
			const input = form.querySelector( '[data-gnew]' );
			const add = async () => {
				const title = input.value.trim();
				if ( ! title ) {
					input.focus();
					return;
				}
				input.value = '';
				const saved = await write( () => post( 'tasks', { title, status: 'next', area: g.area, goalId: id } ), __( 'Task added.', 'mizan' ) );
				if ( saved ) {
					keepTask( saved );
					box.insertAdjacentHTML( 'beforeend', taskRow( saved ) );
					prog();
				}
				input.focus();
			};
			input.addEventListener( 'keydown', ( e ) => {
				if ( e.key === 'Enter' ) {
					e.preventDefault();
					add();
				}
			} );
			form.querySelector( '[data-gaddbtn]' ).addEventListener( 'click', add );
			prog();
		},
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
