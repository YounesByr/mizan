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
