/**
 * Views that later phases build. Each says what is coming, so the tabs are
 * already where they will stay.
 */
import { ic } from '../lib/icons.js';
import { __ } from '../lib/i18n.js';
import { esc } from '../lib/format.js';

const PLANNED = () => ( {
	goals: { icon: 'map-trifold', title: __( 'Goals', 'mizan' ), phase: 5, text: __( 'Seven areas, each with its goals, how far along they are, and one next step.', 'mizan' ) },
	health: { icon: 'heartbeat', title: __( 'Health', 'mizan' ), phase: 2, text: __( 'Workout sessions set by set, your program, weight with a weekly average, monthly photos, then meals.', 'mizan' ) },
	money: { icon: 'wallet', title: __( 'Money', 'mizan' ), phase: 4, text: __( 'Income after each shift, spending, debts, and your wishlist with photos.', 'mizan' ) },
	decisions: { icon: 'scales', title: __( 'Decisions', 'mizan' ), phase: 5, text: __( 'Big questions written down, with a date to decide on.', 'mizan' ) },
	review: { icon: 'chart-bar', title: __( 'Review', 'mizan' ), phase: 6, text: __( 'Your weekly review, written from what you logged, with changes you accept or reject.', 'mizan' ) },
} );

export const isPlanned = ( view ) => !! PLANNED()[ view ];

export function viewSoon( view ) {
	const p = PLANNED()[ view ];
	return (
		`<div class="nw-view-head"><div><h1>${ esc( p.title ) }</h1><p>${ esc( p.text ) }</p></div></div>` +
		`<div class="nw-empty mz-soon">${ ic( p.icon, 26 ) }<b>${ esc( __( 'Coming in a later phase', 'mizan' ) ) }</b><span>${ esc( __( 'Phase 1 is Today, Inbox and Board. This screen is built next, one phase at a time.', 'mizan' ) ) }</span></div>`
	);
}
