/**
 * Inbox: capture a line in a second, sort it later (to today, the board, or
 * keep it as an idea). The rows use NovaWork's list and badge styles.
 */
import { ic, icf } from '../lib/icons.js';
import { __ } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { inStatus, areaChip } from './model.js';

let kind = 'task';
export const captureKind = () => kind;
export const setCaptureKind = ( k ) => {
	kind = k === 'idea' ? 'idea' : 'task';
};

export function viewInbox() {
	const list = inStatus( 'inbox' );
	const seg = `<div class="nw-tabs nw-seg nw-sm" role="radiogroup" aria-label="${ esc( __( 'Kind', 'mizan' ) ) }"><span class="nw-ind" aria-hidden="true"></span>${ [
		[ 'task', __( 'Task', 'mizan' ), 'check-circle' ],
		[ 'idea', __( 'Idea', 'mizan' ), 'lightbulb' ],
	]
		.map( ( [ k, l, i ] ) => `<button class="nw-tab${ kind === k ? ' nw-on' : '' }" type="button" role="radio" aria-checked="${ kind === k }" data-act="kind" data-kind="${ k }">${ kind === k ? icf( i, 15 ) : ic( i, 15 ) }${ esc( l ) }</button>` )
		.join( '' ) }</div>`;

	const row = ( t ) => {
		const isIdea = t.kind === 'idea';
		const acts = isIdea
			? `<button class="nw-btn nw-sm" type="button" data-act="make-task" data-id="${ t.id }">${ esc( __( 'Make it a task', 'mizan' ) ) }</button>`
			: `<button class="nw-btn nw-sm" type="button" data-act="to-now" data-id="${ t.id }">${ esc( __( 'To today', 'mizan' ) ) }</button><button class="nw-btn nw-sm nw-ghost" type="button" data-act="to-next" data-id="${ t.id }">${ esc( __( 'To Next', 'mizan' ) ) }</button>`;
		return `<div class="nw-row" data-id="${ t.id }"><span class="nw-badge${ isIdea ? ' nw-paused' : ' nw-active' }">${ esc( isIdea ? __( 'Idea', 'mizan' ) : __( 'Task', 'mizan' ) ) }</span><span class="nw-grow mz-it" data-act="edit-task" data-id="${ t.id }">${ esc( t.title ) }</span>${ areaChip( t.area ) }<div class="nw-acts">${ acts }<button class="nw-iconbtn mz-del" type="button" data-act="del" data-id="${ t.id }" aria-label="${ esc(
			__( 'Delete', 'mizan' )
		) }" title="${ esc( __( 'Delete', 'mizan' ) ) }">${ ic( 'trash', 16 ) }</button></div></div>`;
	};

	return (
		`<div class="nw-view-head"><div><h1>${ esc( __( 'Inbox', 'mizan' ) ) }</h1><p>${ esc( __( 'Empty your head here. Sort it in the evening: today, the board, or keep it as an idea.', 'mizan' ) ) }</p></div></div>` +
		`<form class="mz-capture" data-capture><label class="nw-qs-field">${ ic( 'plus' ) }<input type="text" name="title" maxlength="200" autocomplete="off" placeholder="${ esc( __( 'Type and press Enter…', 'mizan' ) ) }" aria-label="${ esc( __( 'Capture', 'mizan' ) ) }" required></label>${ seg }</form>` +
		( list.length
			? `<div class="nw-list mz-inbox">${ list.map( row ).join( '' ) }</div>`
			: `<div class="nw-empty">${ ic( 'tray' ) }${ esc( __( 'Inbox zero. Anything on your mind? Write it above.', 'mizan' ) ) }</div>` )
	);
}
