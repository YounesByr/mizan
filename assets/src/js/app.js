/**
 * Mizan's front end (Alpine.js, bundled by Vite).
 *
 * Built on NovaWork's front end: its design tokens and styles, icons, API
 * client, dialog, dropdowns and view loop.
 */
import Alpine from 'alpinejs';
import '../css/tokens.css';
import '../css/app.css';
import '../css/additions.css';
import '../css/mizan.css';
import { createStore } from './store.js';
import shell from './shell.js';
import { mountViews } from './views/index.js';
import { setNonce } from './lib/api.js';

const boot = window.mizan || {};
Alpine.store( 'mz', createStore( boot ) );
if ( boot.sync ) {
	setNonce( boot.nonce );
	Alpine.store( 'mz' ).apply( boot.sync );
}
Alpine.data( 'mzApp', () => shell() );

window.Alpine = Alpine;
Alpine.start();
requestAnimationFrame( () => mountViews() );

// PWA (1.2.0): the service worker caches static files only (see assets/pwa/sw.js).
if ( boot.swUrl && 'serviceWorker' in navigator && window.isSecureContext ) {
	window.addEventListener( 'load', () => navigator.serviceWorker.register( boot.swUrl, { scope: new URL( boot.swUrl ).pathname.replace( /sw\.js$/, '' ) } ).catch( () => {} ) );
}
// An installed app can stay open for days; the login nonce lasts about a day.
// Coming back after 10 hours, reload to get a fresh one (and fresh data).
document.addEventListener( 'visibilitychange', () => {
	if ( document.visibilityState === 'visible' && boot.loadedAt && Date.now() - boot.loadedAt > 10 * 3600 * 1000 ) {
		window.location.reload();
	}
} );
