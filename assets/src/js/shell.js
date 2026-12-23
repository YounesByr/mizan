/**
 * The header: tabs, the sliding indicator, the theme switch, hash routing.
 *
 * Adapted from NovaWork's shell.js, without the team, chat, tracker and
 * search (those come back, for one person, in later phases).
 */
import { ic, icf, swapInner } from './lib/icons.js';
import { __ } from './lib/i18n.js';
import { placeInd } from './lib/ui.js';
import { AREAS } from './views/model.js';
import { setBoardArea } from './views/board.js';

const VIEWS = () => [
	{ key: 'today', label: __( 'Today', 'mizan' ), icon: 'target' },
	{ key: 'inbox', label: __( 'Inbox', 'mizan' ), icon: 'tray' },
	{ key: 'board', label: __( 'Board', 'mizan' ), icon: 'kanban' },
	{ key: 'goals', label: __( 'Goals', 'mizan' ), icon: 'map-trifold' },
	{ key: 'health', label: __( 'Health', 'mizan' ), icon: 'heartbeat' },
	{ key: 'money', label: __( 'Money', 'mizan' ), icon: 'wallet' },
	{ key: 'decisions', label: __( 'Decisions', 'mizan' ), icon: 'scales' },
	{ key: 'review', label: __( 'Review', 'mizan' ), icon: 'chart-bar' },
];

export const BAR = [ 'today', 'inbox', 'health', 'money' ];
export const MORE = () => VIEWS().filter( ( v ) => ! BAR.includes( v.key ) );

const readTheme = () => {
	try {
		return window.localStorage.getItem( 'mz.theme' ) || '';
	} catch ( e ) {
		return '';
	}
};

export default function shell() {
	return {
		views: VIEWS(),
		stuck: false,
		theme: readTheme(),
		ic,
		icf,
		swapInner,

		init() {
			const route = () => {
				const key = window.location.hash.slice( 1 );
				this.$store.mz.view = this.views.some( ( v ) => v.key === key ) ? key : 'today';
				this.$nextTick( () => {
					placeInd( this.$refs.tabs );
					placeInd( this.$refs.bn );
					document.title = this.views.find( ( v ) => v.key === this.$store.mz.view ).label + ' · ' + __( 'Mizan', 'mizan' );
				} );
			};
			window.addEventListener( 'hashchange', route );
			route();
			this.$nextTick( () => {
				placeInd( this.$refs.tabs, true );
				placeInd( this.$refs.bn, true );
			} );
			window.addEventListener( 'resize', () => {
				placeInd( this.$refs.tabs, true );
				placeInd( this.$refs.bn, true );
			} );
			window.addEventListener( 'scroll', () => {
				this.stuck = window.scrollY > 4;
			}, { passive: true } );
		},

		/** Phone bar (1.2.0): the views logged on the go; the rest sit under More. */
		bnViews() {
			return this.views.filter( ( v ) => BAR.includes( v.key ) );
		},

		moreOn() {
			return ! BAR.includes( this.$store.mz.view );
		},

		/* Desktop sidebar (owner, 2026-12-23): areas with their open tasks; a
		 * click opens Board filtered to that area. */
		areas() {
			return AREAS();
		},

		areaCount( key ) {
			return Object.values( this.$store.mz.tasks ).filter( ( t ) => t.area === key && t.status !== 'done' && t.status !== 'inbox' ).length;
		},

		openArea( key ) {
			setBoardArea( key );
			if ( this.$store.mz.view === 'board' ) {
				window.dispatchEvent( new CustomEvent( 'mz:repaint' ) );
			}
			window.location.hash = 'board';
		},

		today() {
			return new Date().toLocaleDateString( undefined, { weekday: 'long', day: 'numeric', month: 'long' } );
		},

		inboxCount() {
			return Object.values( this.$store.mz.tasks ).filter( ( t ) => t.status === 'inbox' ).length;
		},

		isDark() {
			return this.theme === 'dark' || ( ! this.theme && window.matchMedia( '(prefers-color-scheme: dark)' ).matches );
		},

		toggleTheme() {
			this.theme = this.isDark() ? 'light' : 'dark';
			document.documentElement.dataset.theme = this.theme;
			try {
				window.localStorage.setItem( 'mz.theme', this.theme );
			} catch ( e ) {}
		},
	};
}
