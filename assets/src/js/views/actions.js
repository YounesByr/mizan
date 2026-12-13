/**
 * Writes: call the API, keep the answer in the store, explain failures.
 *
 * Adapted from NovaWork's views/actions.js (write, keepTask).
 */
import { __ } from '../lib/i18n.js';
import { get, post, patch, del } from '../lib/api.js';
import { toast } from '../lib/ui.js';
import { store, task, inStatus, nowLimit } from './model.js';

/**
 * Run a write. Server messages for 4xx errors are written for people, so
 * they are shown as they come. On failure the store is reloaded, so an
 * optimistic change that the server refused goes back.
 *
 * @param {Function} fn Returns a promise.
 * @param {string}   ok Toast on success.
 * @return {Promise<*>} The response, or false on failure.
 */
export async function write( fn, ok ) {
	try {
		const result = await fn();
		if ( ok ) {
			toast( ok );
		}
		return result === undefined ? true : result;
	} catch ( e ) {
		const human = e && e.status >= 400 && e.status < 500 && e.message && e.code !== 'rest_cookie_invalid_nonce';
		toast( human ? e.message : __( 'Could not save. Check your connection and try again.', 'mizan' ), human ? 'warning-circle' : 'x' );
		resync();
		return false;
	}
}

/** Reload everything from the server. */
export async function resync() {
	try {
		store().apply( await get( 'sync' ) );
	} catch ( e ) {}
}

/** Put the API's answer for a task into the store. */
export const keepTask = ( t ) => t && t.id && store().upsert( 'tasks', t );

/** Mark done (from the check button). */
export function markDone( id ) {
	const t = task( id );
	if ( ! t ) {
		return;
	}
	store().upsert( 'tasks', Object.assign( {}, t, { status: 'done', doneAt: Date.now() } ) );
	write( () => patch( 'tasks/' + id, { status: 'done' } ), __( 'Done. Nice work.', 'mizan' ) ).then( keepTask );
}

/** Move a task to another status (end of that list). */
export function setStatus( id, status, ok ) {
	if ( status === 'now' && inStatus( 'now' ).length >= nowLimit() ) {
		toast( __( 'Today already has three. Finish one, or move one back to Next.', 'mizan' ), 'warning-circle' );
		return Promise.resolve( false );
	}
	return write( () => patch( 'tasks/' + id, { status } ), ok ).then( keepTask );
}

/** Capture a line into the inbox. */
export function capture( title, kind ) {
	return write( () => post( 'tasks', { title, kind: kind || 'task', status: 'inbox' } ) ).then( keepTask );
}

/* ---------- items (everything that is not a task) ---------- */

/** Create (id null) or update an item; the answer goes into the store. */
export async function saveItem( type, id, data, ok ) {
	const saved = await write( () => ( id ? patch( 'items/' + id, data ) : post( 'items', Object.assign( { type }, data ) ) ), ok );
	if ( saved && saved.id ) {
		store().upsert( 'items', saved );
	}
	return saved;
}

/** Delete an item at once (the store first, so the screen answers now). */
export async function deleteItem( id, ok ) {
	store().remove( 'items', id );
	return write( () => del( 'items/' + id ), ok );
}

/** Reorder an item within its type. */
export function moveItem( id, beforeId ) {
	return write( () => post( 'items/' + id + '/move', { beforeId: beforeId || null } ) ).then( ( r ) => r && r.id && store().upsert( 'items', r ) );
}

/** Save the personal settings. */
export async function saveSettings( data ) {
	const saved = await write( () => patch( 'settings', data ), __( 'Saved.', 'mizan' ) );
	if ( saved ) {
		store().settings = saved;
	}
	return saved;
}

/** Upload a photo; answers { id, url } or false. */
export function upload( file ) {
	const form = new FormData();
	form.append( 'file', file );
	return write( () => post( 'media', form ) );
}
