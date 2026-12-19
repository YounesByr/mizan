/* Mizan service worker. MIZAN (cache name, static paths, API path, offline
 * page) is prepended by the server. Static files: cache, refreshed in the
 * background. API and pages: always the network (personal data, login nonce);
 * a page that cannot load shows the offline page. */
self.addEventListener( 'install', ( e ) => {
	e.waitUntil( caches.open( MIZAN.cache ).then( ( c ) => c.put( new Request( 'mizan-offline' ), new Response( MIZAN.offline, { headers: { 'Content-Type': 'text/html; charset=utf-8' } } ) ) ) );
	self.skipWaiting();
} );

self.addEventListener( 'activate', ( e ) => {
	e.waitUntil(
		caches.keys().then( ( keys ) => Promise.all( keys.filter( ( k ) => k.startsWith( 'mizan-' ) && k !== MIZAN.cache ).map( ( k ) => caches.delete( k ) ) ) ).then( () => self.clients.claim() )
	);
} );

self.addEventListener( 'fetch', ( e ) => {
	const req = e.request;
	if ( req.method !== 'GET' ) {
		return;
	}
	const url = new URL( req.url );
	if ( url.origin !== self.location.origin || url.pathname.startsWith( MIZAN.api ) || url.searchParams.has( 'rest_route' ) ) {
		return;
	}
	if ( req.mode === 'navigate' ) {
		e.respondWith( fetch( req ).catch( () => caches.match( 'mizan-offline' ) ) );
		return;
	}
	if ( MIZAN.static.some( ( p ) => p && url.pathname.startsWith( p ) ) ) {
		e.respondWith(
			caches.open( MIZAN.cache ).then( async ( c ) => {
				const hit = await c.match( req );
				const net = fetch( req ).then( ( res ) => {
					if ( res.ok && res.type === 'basic' ) {
						c.put( req, res.clone() );
					}
					return res;
				} );
				if ( hit ) {
					e.waitUntil( net.catch( () => {} ) );
					return hit;
				}
				return net;
			} )
		);
	}
} );
