/**
 * Money: this month, recent entries, debts, and the wishlist (grid or list,
 * categories, bought, drag to reorder). Markup from the approved mockup.
 */
import { ic, icf } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { items, item, todayISO, parse, fmt, days, iso, col, cpair } from './model.js';
import { saveItem, deleteItem, moveItem } from './actions.js';
import { openForm } from './form.js';

export const ui = { allTx: false, wishView: 'list', wishCat: 'all', wishTab: 'want' };

export const WISH_CATS = () => [
	[ 'setup', __( 'Setup', 'mizan' ), 'monitor', 'blue' ],
	[ 'clothes', __( 'Clothes', 'mizan' ), 't-shirt', 'grape' ],
	[ 'shoes', __( 'Shoes', 'mizan' ), 'sneaker', 'teal' ],
	[ 'sport', __( 'Sport', 'mizan' ), 'barbell', 'emerald' ],
	[ 'kitchen', __( 'Kitchen', 'mizan' ), 'cooking-pot', 'amber' ],
	[ 'accessories', __( 'Accessories', 'mizan' ), 'wallet', 'rose' ],
	[ 'care', __( 'Care', 'mizan' ), 'drop', 'aqua' ],
	[ 'home', __( 'Home', 'mizan' ), 'armchair', 'peach' ],
	[ 'transport', __( 'Transport', 'mizan' ), 'scooter', 'sky' ],
	[ 'other', __( 'Other', 'mizan' ), 'tag', 'slate' ],
];
const catOf = ( k ) => WISH_CATS().find( ( c ) => c[ 0 ] === k ) || WISH_CATS()[ 9 ];
export const MAD = ( n ) => Math.round( n ).toLocaleString() + ' MAD';
const num = ( v ) => Number( String( v || '' ).replace( /[^0-9.]/g, '' ) ) || 0;
const btn = ( act, label, icon, cls = '', data = '' ) => `<button class="nw-btn${ cls ? ' ' + cls : '' }" type="button" data-act="${ act }"${ data }>${ icon ? ic( icon, 15 ) : '' }${ esc( label ) }</button>`;
const catIcon = ( k ) => {
	const [ , n, i, c ] = catOf( k );
	return `<span class="mz-cicon" style="${ cpair( c ) }" role="img" aria-label="${ esc( n ) }" title="${ esc( n ) }">${ ic( i, 18 ) }</span>`;
};

/** Suggested expense categories. "Food" is what the Recurring food line adds up. */
export const EXPENSE_CATS = () => [ __( 'Food', 'mizan' ), __( 'Transport', 'mizan' ), __( 'Sport', 'mizan' ), __( 'Bills', 'mizan' ), __( 'Subscription', 'mizan' ), __( 'Care', 'mizan' ), __( 'Clothes', 'mizan' ), __( 'Debt', 'mizan' ), __( 'Other', 'mizan' ) ];
const txs = () => items( 'tx' ).sort( ( a, b ) => ( a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id ) );
const debts = () => items( 'debt' );
const paidOn = ( debtId ) => txs().filter( ( t ) => t.dir === 'out' && t.debtId === debtId ).reduce( ( a, t ) => a + t.amount, 0 );
export const wishes = () => items( 'wish' );
export const monthTotals = ( d = new Date() ) => {
	const m = txs().filter( ( t ) => {
		const x = parse( t.date );
		return x && x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear();
	} );
	const inc = m.filter( ( t ) => t.dir === 'in' ).reduce( ( a, t ) => a + t.amount, 0 );
	const out = m.filter( ( t ) => t.dir === 'out' ).reduce( ( a, t ) => a + t.amount, 0 );
	return { inc, out, n: m.length, days: new Set( m.map( ( t ) => t.date ) ).size };
};
export const debtLeft = () => debts().reduce( ( a, d ) => a + Math.max( 0, d.total - paidOn( d.id ) ), 0 );

export function viewMoney() {
	const t = monthTotals();
	const totalDebt = debts().reduce( ( a, d ) => a + d.total, 0 );
	const monthName = new Date().toLocaleDateString( undefined, { month: 'long' } );
	const tx = ( x ) => `<button class="nw-row mz-rowbtn" type="button" data-act="tx-edit" data-id="${ x.id }"><span class="mz-dir${ x.dir === 'in' ? ' mz-in' : '' }">${ ic( x.dir === 'in' ? 'arrow-left' : 'arrow-right' ) }</span><span class="nw-grow">${ esc( x.label || ( x.dir === 'in' ? __( 'Income', 'mizan' ) : __( 'Expense', 'mizan' ) ) ) }<small class="mz-txd">${ esc( fmt( x.date ) + ( x.cat ? ' · ' + x.cat : '' ) ) }</small></span><span class="mz-amt${ x.dir === 'in' ? ' mz-in' : '' }">${ x.dir === 'in' ? '+' : '−' }${ Math.round( x.amount ).toLocaleString() }</span></button>`;
	// Five at a glance (owner, 2026-12-23); the rest on demand.
	const recent = ui.allTx ? txs() : txs().slice( 0, 5 );
	const more = txs().length > 5 ? `<button class="nw-btn nw-sm nw-ghost mz-txmore" type="button" data-act="tx-all">${ esc( ui.allTx ? __( 'Show less', 'mizan' ) : sprintf( __( 'Show all %d', 'mizan' ), txs().length ) ) }${ ic( ui.allTx ? 'caret-up' : 'caret-down', 14 ) }</button>` : '';
	return (
		`<div class="nw-view-head"><div><h1>${ esc( __( 'Money', 'mizan' ) ) }</h1><p>${ esc( sprintf( /* translators: %s: month. */ __( '%s. Log income after each delivery shift, spending as it happens.', 'mizan' ), monthName ) ) }</p></div><div class="nw-acts">${ btn( 'tx-new', __( 'Expense', 'mizan' ), 'plus', '', ' data-v="out"' ) }${ btn( 'tx-new', __( 'Income', 'mizan' ), 'plus', 'nw-primary', ' data-v="in"' ) }</div></div>` +
		`<div class="nw-kpis" style="margin-top:0"><div class="nw-kpi"><span>${ esc( __( 'Income', 'mizan' ) ) }</span><b>${ MAD( t.inc ) }</b><small>${ esc( __( 'this month', 'mizan' ) ) }</small></div><div class="nw-kpi"><span>${ esc( __( 'Spent', 'mizan' ) ) }</span><b>${ MAD( t.out ) }</b><small>${ esc( sprintf( __( 'logged on %d days', 'mizan' ), t.days ) ) }</small></div><div class="nw-kpi"><span>${ esc( __( 'Left', 'mizan' ) ) }</span><b${ t.inc - t.out < 0 ? ' class="mz-neg"' : '' }>${ MAD( t.inc - t.out ) }</b><small>${ esc( __( 'income − spent', 'mizan' ) ) } · <button class="mz-linkbtn" type="button" data-act="tx-check">${ esc( __( 'Check against my cash', 'mizan' ) ) }</button></small></div><div class="nw-kpi"><span>${ esc( __( 'Debts', 'mizan' ) ) }</span><b>${ MAD( debtLeft() ) }</b><small>${ esc( sprintf( __( 'of %s', 'mizan' ), MAD( totalDebt ) ) ) }</small></div></div>` +
		`<div class="nw-two-col"><div class="nw-panel"><h3>${ esc( __( 'Recent', 'mizan' ) ) }<span>${ txs().length }</span></h3>${ recent.length ? `<div class="nw-log">${ recent.map( tx ).join( '' ) }</div>${ more }` : `<div class="nw-empty">${ ic( 'wallet' ) }${ esc( __( 'Nothing logged yet. Add today’s delivery income.', 'mizan' ) ) }</div>` }</div>` +
		`<div class="nw-panel"><h3>${ esc( __( 'Debts', 'mizan' ) ) }<span><button class="nw-btn nw-sm nw-ghost" type="button" data-act="debt-new">${ ic( 'plus', 14 ) }${ esc( __( 'Debt', 'mizan' ) ) }</button></span></h3>${
			debts().length
				? debts()
					.map( ( d ) => {
						const paid = paidOn( d.id );
						const left = Math.max( 0, d.total - paid );
						return `<div class="mz-debt"><button class="nw-hbar mz-rowbtn" type="button" data-act="debt-edit" data-id="${ d.id }" style="--nw-c:${ col( 'amber' ) }"><div class="nw-nm"><span class="nw-dot"></span><span>${ esc( d.name ) }</span></div><span class="nw-v nw-tnum">${ esc( sprintf( /* translators: 1: left, 2: total. */ __( '%1$s left of %2$s', 'mizan' ), Math.round( left ).toLocaleString(), Math.round( d.total ).toLocaleString() ) ) }</span><div class="nw-track"><i style="width:${ d.total ? Math.round( ( 100 * paid ) / d.total ) : 0 }%"></i></div></button>${ left > 0 ? btn( 'debt-pay', __( 'Pay', 'mizan' ), '', 'nw-sm', ` data-id="${ d.id }"` ) : `<span class="nw-badge nw-done">${ esc( __( 'Paid', 'mizan' ) ) }</span>` }</div>`;
					} )
					.join( '' )
				: `<div class="nw-empty">${ esc( __( 'No debts. Keep it that way.', 'mizan' ) ) }</div>`
		}</div></div>` +
		recurSection() +
		wishSection()
	);
}

export function wishSection() {
	const nb = wishes().filter( ( w ) => w.boughtOn ).length;
	const inTab = wishes().filter( ( w ) => ( ui.wishTab === 'bought' ) === !! w.boughtOn );
	const n = ( k ) => ( k === 'all' ? inTab.length : inTab.filter( ( w ) => w.cat === k ).length );
	const cats = [ [ 'all', __( 'All', 'mizan' ), 'squares-four' ] ].concat( WISH_CATS().filter( ( c ) => n( c[ 0 ] ) ) );
	if ( ui.wishCat !== 'all' && ! n( ui.wishCat ) ) {
		ui.wishCat = 'all';
	}
	const soon = wishes().filter( ( w ) => ! w.boughtOn && w.when === 'soon' ).length;
	const spent = wishes().reduce( ( a, w ) => a + ( w.boughtOn ? w.boughtPaid : 0 ), 0 );
	const sub = ui.wishTab === 'bought' ? sprintf( __( '%1$d bought · %2$s spent from the wishlist.', 'mizan' ), nb, MAD( spent ) ) : sprintf( __( '%1$d items · %2$d soon. Drag items to change their order.', 'mizan' ), wishes().length - nb, soon );
	const tab = ( k, l, c ) => `<button class="nw-tab${ ui.wishTab === k ? ' nw-on' : '' }" type="button" role="tab" aria-selected="${ ui.wishTab === k }" data-act="w-tab" data-v="${ k }">${ esc( l ) }<span class="mz-cn">${ c }</span></button>`;
	const view = ( k, l, i ) => `<button class="nw-tab${ ui.wishView === k ? ' nw-on' : '' }" type="button" role="tab" aria-selected="${ ui.wishView === k }" data-act="w-view" data-v="${ k }" aria-label="${ esc( l ) }" title="${ esc( l ) }">${ ui.wishView === k ? icf( i, 16 ) : ic( i, 16 ) }</button>`;
	return (
		`<section class="mz-wish" id="mz-wish"><div class="nw-view-head" style="margin:34px 0 16px"><div><h2 class="mz-h2">${ esc( __( 'My wishlist', 'mizan' ) ) }</h2><p>${ esc( sub ) }</p></div><div class="nw-acts">` +
		`<div class="nw-tabs nw-seg mz-tseg" role="tablist"><span class="nw-ind" aria-hidden="true"></span>${ tab( 'want', __( 'Wishlist', 'mizan' ), wishes().length - nb ) }${ tab( 'bought', __( 'Bought', 'mizan' ), nb ) }</div>` +
		`<div class="nw-tabs nw-seg mz-vseg" role="tablist"><span class="nw-ind" aria-hidden="true"></span>${ view( 'grid', __( 'Grid', 'mizan' ), 'squares-four' ) }${ view( 'list', __( 'List', 'mizan' ), 'list-bullets' ) }</div>${ btn( 'w-new', __( 'Add item', 'mizan' ), 'plus', 'nw-primary' ) }</div></div>` +
		`<div class="nw-tabs nw-seg mz-cseg" role="tablist"><span class="nw-ind" aria-hidden="true"></span>${ cats
			.map( ( [ k, l, i ] ) => `<button class="nw-tab${ ui.wishCat === k ? ' nw-on' : '' }" type="button" role="tab" aria-selected="${ ui.wishCat === k }" data-act="w-cat" data-v="${ k }">${ ui.wishCat === k ? icf( i, 16 ) : ic( i, 16 ) }${ esc( l ) }<span class="mz-cn">${ n( k ) }</span></button>` )
			.join( '' ) }</div>` +
		`<div id="mz-witems">${ wishItems() }</div></section>`
	);
}

const whenBadge = ( w ) => ( w.boughtOn ? `<span class="nw-badge nw-done">${ esc( __( 'Bought', 'mizan' ) ) }</span>` : `<span class="nw-badge${ w.when === 'soon' ? ' nw-active' : ' nw-paused' }">${ esc( w.when === 'soon' ? __( 'Soon', 'mizan' ) : __( 'Later', 'mizan' ) ) }</span>` );
const amount = ( w ) => ( w.boughtOn ? `${ MAD( w.boughtPaid ) }<small>${ esc( fmt( w.boughtOn ) ) }</small>` : w.price ? esc( w.price + ( /[a-z]/i.test( w.price ) ? '' : ' MAD' ) ) : `<span class="mz-noprice">${ esc( __( 'No price yet', 'mizan' ) ) }</span>` );

function wishItems() {
	const list = wishes().filter( ( w ) => ( ui.wishTab === 'bought' ) === !! w.boughtOn && ( ui.wishCat === 'all' || w.cat === ui.wishCat ) );
	if ( ! list.length ) {
		return `<div class="mz-wempty">${ ui.wishTab === 'bought' ? ic( 'check-circle', 22 ) + `<b>${ esc( __( 'Nothing bought yet', 'mizan' ) ) }</b><span>${ esc( __( 'Open an item and press “Mark as bought”.', 'mizan' ) ) }</span>` : ic( 'tray', 22 ) + `<b>${ esc( __( 'Nothing here yet', 'mizan' ) ) }</b>` }</div>`;
	}
	const thumb = ( w ) => ( w.imgUrl ? `<img src="${ esc( w.imgUrl ) }" alt="" loading="lazy">` : ic( 'image' ) );
	const edit = ( w ) => `<button class="nw-iconbtn nw-sqbtn mz-edit" type="button" data-act="w-edit" data-id="${ w.id }" aria-label="${ esc( sprintf( __( 'Edit %s', 'mizan' ), w.name ) ) }">${ ic( 'pencil-simple', 15 ) }</button>`;
	if ( ui.wishView === 'grid' ) {
		return `<div class="mz-wgrid" data-wzone>${ list.map( ( w ) => `<article class="mz-witem" data-act="w-edit" data-id="${ w.id }" data-wdrag draggable="true" tabindex="0"><div class="mz-wimg">${ thumb( w ) }${ whenBadge( w ) }</div><div class="mz-wbody"><b>${ esc( w.name ) }</b><div class="mz-wmeta">${ catIcon( w.cat ) }<span class="mz-amt">${ amount( w ) }</span></div></div>${ edit( w ) }</article>` ).join( '' ) }</div>`;
	}
	return `<div class="nw-list mz-wlist" data-wzone>${ list.map( ( w ) => `<div class="nw-row" data-act="w-edit" data-id="${ w.id }" data-wdrag draggable="true" tabindex="0"><span class="mz-grip" aria-hidden="true">${ ic( 'dots-six-vertical', 16 ) }</span><span class="mz-wthumb">${ thumb( w ) }</span><span class="nw-grow"><b>${ esc( w.name ) }</b></span>${ catIcon( w.cat ) }${ whenBadge( w ) }<span class="mz-amt">${ amount( w ) }</span>${ edit( w ) }</div>` ).join( '' ) }</div>`;
}

/** Wishlist drag: live reorder in the DOM, then one move call for the dragged item. */
export function wireWishDrag( root ) {
	const zone = root.querySelector( '[data-wzone]' );
	if ( ! zone ) {
		return;
	}
	let dragEl = null;
	zone.addEventListener( 'dragstart', ( e ) => {
		dragEl = e.target.closest( '[data-wdrag]' );
		if ( dragEl ) {
			dragEl.classList.add( 'nw-dragging' );
			e.dataTransfer.effectAllowed = 'move';
			try {
				e.dataTransfer.setData( 'text/plain', dragEl.dataset.id );
			} catch ( x ) {}
		}
	} );
	zone.addEventListener( 'dragover', ( e ) => {
		const over = dragEl && e.target.closest( '[data-wdrag]' );
		e.preventDefault();
		if ( ! over || over === dragEl ) {
			return;
		}
		const r = over.getBoundingClientRect();
		const after = ui.wishView === 'grid' ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
		zone.insertBefore( dragEl, after ? over.nextSibling : over );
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
		// Before the item now after it; at the end of the shown list, before
		// whatever followed the last shown item in the full order.
		let beforeId = next ? Number( next.dataset.id ) : null;
		if ( ! beforeId ) {
			const all = wishes();
			const shown = [ ...zone.querySelectorAll( '[data-wdrag]' ) ].map( ( x ) => Number( x.dataset.id ) );
			const lastShown = all.findIndex( ( w ) => w.id === shown[ shown.length - 2 ] );
			const after = all.slice( lastShown + 1 ).find( ( w ) => w.id !== id );
			beforeId = after ? after.id : null;
		}
		const all = wishes();
		const target = beforeId ? item( beforeId ) : null;
		const me = item( id );
		if ( me ) {
			me.order = target ? target.order - 0.5 : ( all.length ? all[ all.length - 1 ].order : 0 ) + 1024;
		}
		moveItem( id, beforeId );
	} );
}

export function editWish( id ) {
	const w = id ? item( id ) : { name: '', cat: ui.wishCat === 'all' ? 'setup' : ui.wishCat, when: 'later', price: '', link: '', note: '', img: 0 };
	const bought = w.boughtOn
		? `<div class="mz-bought">${ ic( 'check-circle', 18 ) }<span class="nw-grow">${ esc( sprintf( /* translators: 1: date, 2: amount. */ __( 'Bought on %1$s for %2$s', 'mizan' ), fmt( w.boughtOn ), MAD( w.boughtPaid ) ) ) }</span><button class="nw-btn nw-sm nw-ghost" type="button" data-unbuy>${ esc( __( 'Move back to wishlist', 'mizan' ) ) }</button></div>`
		: '';
	openForm( {
		title: id ? __( 'Edit item', 'mizan' ) : __( 'New item', 'mizan' ),
		fields: [
			{ name: 'name', label: __( 'Name', 'mizan' ), required: true, big: true, autofocus: true, placeholder: __( 'What do you want to buy?', 'mizan' ) },
			{ name: 'img', label: __( 'Photo', 'mizan' ), type: 'image', url: w.imgUrl },
			{ name: 'cat', label: __( 'Category', 'mizan' ), type: 'select', half: true, options: WISH_CATS().map( ( [ k, l, , c ] ) => [ k, l, ` data-color="${ c }"` ] ) },
			{ name: 'when', label: __( 'When', 'mizan' ), type: 'select', half: true, options: [ [ 'soon', __( 'Soon', 'mizan' ) ], [ 'later', __( 'When income grows', 'mizan' ) ] ] },
			{ name: 'price', label: __( 'Price (MAD)', 'mizan' ), half: true, placeholder: '450' },
			{ name: 'link', label: __( 'Link', 'mizan' ), type: 'url', half: true, placeholder: __( 'Where to buy it', 'mizan' ) },
			{ type: 'html', html: bought },
			{ name: 'note', label: __( 'Notes', 'mizan' ), type: 'textarea', placeholder: __( 'Size, colour, why you want it', 'mizan' ) },
		],
		values: w,
		save: ( v ) => saveItem( 'wish', id, v ),
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
		wire: ( form ) => {
			const acts = form.querySelector( '.nw-dlg-actions' );
			if ( id && ! w.boughtOn ) {
				acts.querySelector( '.nw-sp' ).insertAdjacentHTML( 'beforebegin', `<button class="nw-btn" type="button" data-buy>${ ic( 'check-circle', 15 ) }${ esc( __( 'Mark as bought', 'mizan' ) ) }</button>` );
				form.querySelector( '[data-buy]' ).addEventListener( 'click', () => buyWish( id ) );
			}
			const un = form.querySelector( '[data-unbuy]' );
			if ( un ) {
				un.addEventListener( 'click', async () => {
					if ( w.boughtTx ) {
						await deleteItem( w.boughtTx );
					}
					await saveItem( 'wish', id, { boughtOn: '', boughtPaid: 0, boughtTx: 0 } );
					document.getElementById( 'nw-dlg' ).close();
				} );
			}
		},
	} );
}

function buyWish( id ) {
	const w = item( id );
	openForm( {
		title: __( 'Mark as bought', 'mizan' ),
		fields: [
			{ type: 'html', html: `<div class="mz-wphoto"><span class="mz-wthumb mz-lg">${ w.imgUrl ? `<img src="${ esc( w.imgUrl ) }" alt="">` : ic( 'image' ) }</span><div><b class="mz-bname">${ esc( w.name ) }</b><p>${ esc( __( 'It moves to Bought, with what you paid and when.', 'mizan' ) ) }</p></div></div>` },
			{ name: 'paid', label: __( 'Price paid (MAD)', 'mizan' ), type: 'number', step: 1, half: true, required: true, autofocus: true },
			{ name: 'date', label: __( 'Date', 'mizan' ), type: 'date', half: true, required: true },
			{ type: 'html', html: `<label class="mz-checkrow"><input type="checkbox" name="tx" checked> ${ esc( __( 'Add it to this month’s spending', 'mizan' ) ) }</label>` },
		],
		values: { paid: num( w.price ) || '', date: todayISO() },
		save: async ( v ) => {
			if ( ! v.paid ) {
				return false;
			}
			const addTx = document.querySelector( '#nw-dlg-form [name="tx"]' ).checked;
			let txId = 0;
			if ( addTx ) {
				const t = await saveItem( 'tx', null, { date: v.date, dir: 'out', amount: v.paid, label: w.name, cat: __( 'Wishlist', 'mizan' ), wishId: id } );
				txId = t && t.id ? t.id : 0;
			}
			return saveItem( 'wish', id, { boughtOn: v.date, boughtPaid: v.paid, boughtTx: txId }, __( 'Bought. Enjoy it.', 'mizan' ) );
		},
	} );
}

/* Check against cash (owner, 2026-12-24). The app only knows what was
 * logged, so "Left" drifts when something is not. Enter what you really
 * have; the gap is logged as one entry, "Unlogged spending" (or income),
 * so the numbers match again and the gap stays visible in Recent. */
export function checkCash() {
	const t = monthTotals();
	const left = Math.round( t.inc - t.out );
	openForm( {
		title: __( 'Check against my cash', 'mizan' ),
		fields: [
			{ type: 'html', html: `<p class="mz-tgt" style="margin:0 0 4px">${ esc( sprintf( __( 'Mizan says %s is left this month. How much do you really have?', 'mizan' ), MAD( left ) ) ) }</p>` },
			{ name: 'real', label: __( 'What I really have (MAD)', 'mizan' ), type: 'number', step: 1, required: true, autofocus: true },
		],
		values: { real: '' },
		save: ( v ) => {
			const gap = left - Math.round( Number( v.real ) || 0 );
			if ( ! gap ) {
				return Promise.resolve( true );
			}
			return saveItem( 'tx', null, {
				dir: gap > 0 ? 'out' : 'in',
				amount: Math.abs( gap ),
				label: gap > 0 ? __( 'Unlogged spending', 'mizan' ) : __( 'Unlogged income', 'mizan' ),
				cat: __( 'Unlogged', 'mizan' ),
				date: todayISO(),
			}, sprintf( gap > 0 ? __( '%s of spending was not logged. Added, so Left matches your cash.', 'mizan' ) : __( '%s of income was not logged. Added, so Left matches your cash.', 'mizan' ), MAD( Math.abs( gap ) ) ) );
		},
	} );
}

export function editTx( id, dir ) {
	const t = id ? item( id ) : { dir: dir || 'out', date: todayISO(), amount: '', label: '', cat: '', debtId: 0 };
	const debtOpts = [ [ '0', __( 'No debt', 'mizan' ) ] ].concat( debts().map( ( d ) => [ String( d.id ), d.name ] ) );
	openForm( {
		title: id ? __( 'Edit entry', 'mizan' ) : t.dir === 'in' ? __( 'Add income', 'mizan' ) : __( 'Add expense', 'mizan' ),
		fields: [
			{ name: 'amount', label: __( 'Amount (MAD)', 'mizan' ), type: 'number', step: 1, half: true, required: true, autofocus: true },
			{ name: 'date', label: __( 'Date', 'mizan' ), type: 'date', half: true, required: true },
			{ name: 'label', label: __( 'What', 'mizan' ), half: true, placeholder: t.dir === 'in' ? __( 'Delivery · today', 'mizan' ) : __( 'Groceries', 'mizan' ) },
			{ name: 'cat', label: __( 'Category', 'mizan' ), half: true, placeholder: t.dir === 'in' ? __( 'Delivery', 'mizan' ) : __( 'Food, transport, gym…', 'mizan' ), list: t.dir === 'in' ? [ __( 'Delivery', 'mizan' ) ] : EXPENSE_CATS() },
			{ name: 'dir', label: __( 'Kind', 'mizan' ), type: 'select', half: true, options: [ [ 'out', __( 'Expense', 'mizan' ) ], [ 'in', __( 'Income', 'mizan' ) ] ] },
			{ name: 'debtId', label: __( 'Pays a debt', 'mizan' ), type: 'select', half: true, options: debtOpts },
		],
		values: Object.assign( {}, t, { debtId: String( t.debtId || 0 ) } ),
		save: ( v ) => ( v.amount > 0 ? saveItem( 'tx', id, Object.assign( v, { debtId: Number( v.debtId ) || 0 } ) ) : false ),
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}

export function editDebt( id ) {
	const d = id ? item( id ) : { name: '', total: '', note: '' };
	openForm( {
		title: id ? __( 'Edit debt', 'mizan' ) : __( 'New debt', 'mizan' ),
		fields: [
			{ name: 'name', label: __( 'Who or what', 'mizan' ), required: true, half: true },
			{ name: 'total', label: __( 'Total (MAD)', 'mizan' ), type: 'number', step: 1, half: true, required: true },
			{ name: 'note', label: __( 'Note', 'mizan' ) },
		],
		values: d,
		save: ( v ) => saveItem( 'debt', id, v ),
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}

export function payDebt( id ) {
	const d = item( id );
	editTx( null, 'out' );
	const form = document.getElementById( 'nw-dlg-form' );
	form.querySelector( '[name="label"]' ).value = sprintf( __( 'Debt: %s', 'mizan' ), d.name );
	form.querySelector( '[name="cat"]' ).value = __( 'Debt', 'mizan' );
	const sel = form.querySelector( 'select[name="debtId"]' );
	sel.value = String( id );
	sel.dispatchEvent( new Event( 'change', { bubbles: true } ) );
}

export const setWish = ( key, v ) => {
	ui[ key ] = v;
};

/* ---------- Recurring (owner, 2026-12-18) ----------
 * Fixed costs that come back: gym, subscriptions, internet, insurance. The
 * head shows their monthly equivalent; "Paid" logs the expense and moves the
 * due date one period on. */
export const RECUR_CATS = () => [
	[ 'subscription', __( 'Subscription', 'mizan' ), 'sparkle', 'grape', '✨' ],
	[ 'bills', __( 'Bills', 'mizan' ), 'wifi-high', 'blue', '📶' ],
	[ 'sport', __( 'Sport', 'mizan' ), 'barbell', 'emerald', '🏋️' ],
	[ 'food', __( 'Food', 'mizan' ), 'fork-knife', 'gold', '🥑' ],
	[ 'transport', __( 'Transport', 'mizan' ), 'scooter', 'sky', '🛵' ],
	[ 'insurance', __( 'Insurance', 'mizan' ), 'shield-check', 'teal', '🛡️' ],
	[ 'other', __( 'Other', 'mizan' ), 'tag', 'slate', '🏷️' ],
];
const EVERY = () => ( { month: [ 1, __( 'Monthly', 'mizan' ) ], quarter: [ 3, __( 'Every 3 months', 'mizan' ) ], year: [ 12, __( 'Yearly', 'mizan' ) ] } );
const recurCat = ( k ) => RECUR_CATS().find( ( c ) => c[ 0 ] === k ) || RECUR_CATS()[ 6 ];
const ended = ( r ) => !! r.ends && r.ends < todayISO();
export const recurs = () => items( 'recur' );
/** Monthly equivalent of one item; ended items and items without an amount count 0. */
/** Food with no fixed amount: what was actually spent on food in the last 30 days. */
const FOOD_WORDS = [ 'food', 'groceries', 'grocery', 'أكل', 'اكل' ];
export const foodSpent30 = () => {
	const from = new Date();
	from.setDate( from.getDate() - 30 );
	const since = iso( from );
	return txs().filter( ( t ) => t.dir === 'out' && t.date > since && FOOD_WORDS.includes( String( t.cat || '' ).trim().toLowerCase() ) ).reduce( ( a, t ) => a + t.amount, 0 );
};
const tracked = ( r ) => ! r.amount && r.cat === 'food';
export const perMonth = ( r ) => ( ended( r ) ? 0 : tracked( r ) ? foodSpent30() : ! r.amount ? 0 : r.amount / ( EVERY()[ r.every ] || EVERY().month )[ 0 ] );
export const recurMonthly = () => recurs().reduce( ( a, r ) => a + perMonth( r ), 0 );
const nextDue = ( due, every ) => {
	const d = parse( due ) || new Date();
	const day = d.getDate();
	d.setDate( 1 );
	d.setMonth( d.getMonth() + ( EVERY()[ every ] || EVERY().month )[ 0 ] );
	d.setDate( Math.min( day, new Date( d.getFullYear(), d.getMonth() + 1, 0 ).getDate() ) );
	return iso( d );
};

/* Today card, under the inbox (owner, 2026-12-23): what comes due in the next 30 days,
 * soonest first, late ones on top. "Paid" works here as on Money. */
export function recurCard() {
	const soon = recurs()
		.filter( ( r ) => ! ended( r ) && r.due && days( r.due ) <= 30 )
		.sort( ( a, b ) => a.due.localeCompare( b.due ) )
		.slice( 0, 5 );
	const when = ( n, d ) => ( n < 0 ? sprintf( __( 'Late · %s', 'mizan' ), fmt( d ) ) : n === 0 ? __( 'Due today', 'mizan' ) : n === 1 ? __( 'Tomorrow', 'mizan' ) : sprintf( __( 'In %d days', 'mizan' ), n ) );
	const row = ( r ) => {
		const [ , cn, , cc, emoji ] = recurCat( r.cat );
		const n = days( r.due );
		const cls = n < 0 ? ' nw-late' : n <= 3 ? ' nw-soon' : '';
		const amt = r.amount ? `${ Math.round( r.amount ).toLocaleString() } MAD` : '';
		const pay = r.amount ? `<button class="nw-iconbtn nw-sqbtn" type="button" data-act="rc-pay" data-id="${ r.id }" title="${ esc( __( 'Paid', 'mizan' ) ) }" aria-label="${ esc( sprintf( __( 'Mark %s paid', 'mizan' ), r.name ) ) }">${ ic( 'check', 15 ) }</button>` : '';
		return `<div class="mz-orow"><button class="mz-rowbtn" type="button" data-act="rc-edit" data-id="${ r.id }"><span class="mz-rcic" style="${ cpair( cc ) }" title="${ esc( cn ) }">${ r.imgUrl ? `<img src="${ esc( r.imgUrl ) }" alt="">` : emoji }</span><span class="nw-grow"><b>${ esc( r.name ) }</b><small class="nw-due${ cls }">${ esc( when( n, r.due ) ) }</small></span><span class="mz-rcamt nw-tnum">${ amt }</span></button>${ pay }</div>`;
	};
	const body = soon.length
		? soon.map( row ).join( '' )
		: `<div class="nw-empty">${ ic( 'calendar-check' ) }${ esc( __( 'Nothing due in the next 30 days.', 'mizan' ) ) }</div>`;
	return `<section class="mz-ocard"><div class="nw-label">${ esc( __( 'Coming up', 'mizan' ) ) }<span class="nw-n nw-tnum">${ esc( sprintf( __( '≈ %s a month', 'mizan' ), MAD( recurMonthly() ) ) ) }</span></div><div class="nw-panel">${ body }</div><a class="mz-more" href="#money">${ esc( __( 'All recurring', 'mizan' ) ) }${ ic( 'arrow-right', 14 ) }</a></section>`;
}

function recurSection() {
	const list = recurs().slice().sort( ( a, b ) => ended( a ) - ended( b ) || ( a.due || '9' ).localeCompare( b.due || '9' ) );
	const due = ( r ) => {
		if ( ended( r ) ) {
			return `<span class="nw-due">${ esc( sprintf( __( 'Ended %s', 'mizan' ), fmt( r.ends ) ) ) }</span>`;
		}
		if ( ! r.due ) {
			return `<span class="nw-due">${ esc( __( 'No due date', 'mizan' ) ) }</span>`;
		}
		const n = days( r.due );
		const cls = n < 0 ? ' nw-late' : n <= 3 ? ' nw-soon' : '';
		const txt = n < 0 ? sprintf( __( 'Late · %s', 'mizan' ), fmt( r.due ) ) : n === 0 ? __( 'Due today', 'mizan' ) : sprintf( __( 'Due %s', 'mizan' ), fmt( r.due ) );
		return `<span class="nw-due${ cls }">${ ic( 'calendar-blank' ) }${ esc( txt ) }</span>`;
	};
	const row = ( r ) => {
		const [ , cn, , cc, emoji ] = recurCat( r.cat );
		const ev = ( EVERY()[ r.every ] || EVERY().month )[ 1 ];
		const amt = r.amount ? `${ Math.round( r.amount ).toLocaleString() } MAD` : tracked( r ) ? `≈ ${ MAD( foodSpent30() ) }<small>${ esc( __( 'spent, last 30 days', 'mizan' ) ) }</small>` : `<span class="mz-noprice">${ esc( __( 'No amount yet', 'mizan' ) ) }</span>`;
		const pay = ! ended( r ) && r.amount && r.due ? `<button class="nw-btn nw-sm" type="button" data-act="rc-pay" data-id="${ r.id }">${ ic( 'check', 14 ) }${ esc( __( 'Paid', 'mizan' ) ) }</button>` : '';
		return `<div class="mz-recur${ ended( r ) ? ' mz-ended' : '' }"><button class="mz-rowbtn mz-rc" type="button" data-act="rc-edit" data-id="${ r.id }"><span class="mz-rcic" style="${ cpair( cc ) }" title="${ esc( cn ) }" role="img" aria-label="${ esc( cn ) }">${ r.imgUrl ? `<img src="${ esc( r.imgUrl ) }" alt="">` : emoji }</span><span class="nw-grow"><b>${ esc( r.name ) }</b><small>${ esc( ev + ' · ' + cn ) }</small></span>${ due( r ) }<span class="mz-rcamt nw-tnum">${ amt }</span></button>${ pay }</div>`;
	};
	return `<section class="nw-panel mz-recurs"><h3>${ esc( __( 'Recurring', 'mizan' ) ) }<span><button class="nw-btn nw-sm nw-ghost" type="button" data-act="rc-new">${ ic( 'plus', 14 ) }${ esc( __( 'Recurring', 'mizan' ) ) }</button></span></h3>` +
		`<div class="mz-rctot"><b class="nw-tnum">≈ ${ MAD( recurMonthly() ) }</b><span>${ esc( __( 'a month for everything below', 'mizan' ) ) }</span></div>` +
		( list.length ? `<div class="mz-rclist">${ list.map( row ).join( '' ) }</div>` : `<div class="nw-empty">${ ic( 'repeat' ) }${ esc( __( 'Add the costs that come back: gym, subscriptions, internet.', 'mizan' ) ) }</div>` ) +
		`</section>`;
}

export function editRecur( id ) {
	const r = id ? item( id ) : { name: '', amount: '', every: 'month', due: '', ends: '', cat: 'subscription' };
	openForm( {
		title: id ? __( 'Edit recurring', 'mizan' ) : __( 'New recurring', 'mizan' ),
		fields: [
			{ name: 'name', label: __( 'Name', 'mizan' ), required: true, half: true, autofocus: ! id },
			{ name: 'amount', label: __( 'Amount (MAD)', 'mizan' ), type: 'number', step: 1, half: true, placeholder: __( 'Leave empty if unknown', 'mizan' ) },
			{ name: 'every', label: __( 'Repeats', 'mizan' ), type: 'select', half: true, options: Object.entries( EVERY() ).map( ( [ k, [ , n ] ] ) => [ k, n ] ) },
			{ name: 'cat', label: __( 'Category', 'mizan' ), type: 'select', half: true, options: RECUR_CATS().map( ( [ k, n ] ) => [ k, n ] ) },
			{ name: 'due', label: __( 'Next due', 'mizan' ), type: 'date', half: true },
			{ name: 'ends', label: __( 'Ends (optional)', 'mizan' ), type: 'date', half: true },
			{ name: 'img', label: __( 'Icon (optional, replaces the emoji)', 'mizan' ), type: 'image', url: r.imgUrl },
		],
		values: r,
		save: ( v ) => saveItem( 'recur', id, Object.assign( v, { amount: Number( v.amount ) || 0 } ) ),
		remove: id ? () => deleteItem( id, __( 'Deleted.', 'mizan' ) ) : null,
	} );
}

/** Log the payment as an expense today and move the due date one period on. */
export async function payRecur( id ) {
	const r = item( id );
	if ( ! r ) {
		return;
	}
	const tx = await saveItem( 'tx', null, { dir: 'out', date: todayISO(), amount: r.amount, label: r.name, cat: recurCat( r.cat )[ 1 ] } );
	if ( tx ) {
		const next = nextDue( r.due, r.every );
		await saveItem( 'recur', id, { due: next }, sprintf( __( 'Paid. Next due %s.', 'mizan' ), fmt( next ) ) );
	}
}
