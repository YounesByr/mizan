/**
 * The app's data, as one Alpine store.
 *
 * Adapted from NovaWork's store.js: one person, so the payload is the whole
 * set rather than changes since a cursor.
 */
export function createStore( boot ) {
	return {
		locale: boot.locale || undefined,
		nowLimit: 3,
		tasks: {},
		items: {},
		settings: {},
		view: 'today',
		canInstall: false,

		/** Replace everything with a /sync payload. */
		apply( payload ) {
			if ( ! payload ) {
				return;
			}
			const next = {};
			( payload.tasks || [] ).forEach( ( row ) => {
				next[ row.id ] = row;
			} );
			this.tasks = next;
			const items = {};
			( payload.items || [] ).forEach( ( row ) => {
				items[ row.id ] = row;
			} );
			this.items = items;
			if ( payload.settings ) {
				this.settings = payload.settings;
			}
			if ( payload.nowLimit ) {
				this.nowLimit = payload.nowLimit;
			}
		},

		upsert( key, row ) {
			if ( row && this[ key ] ) {
				this[ key ][ row.id ] = row;
			}
		},

		remove( key, id ) {
			if ( this[ key ] ) {
				delete this[ key ][ id ];
			}
		},
	};
}
