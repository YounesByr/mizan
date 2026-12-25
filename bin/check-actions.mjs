#!/usr/bin/env node
/*
 * Fails when a view calls a function its module no longer exports.
 * index.js reaches the views as namespaces (H.editExercise, M.checkCash…);
 * the bundler cannot see that H.editExercise is gone, so the button just
 * stops working at runtime. This caught the 1.7.0 regression (editExercise
 * deleted while the exercise filter was added). Run: node bin/check-actions.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join( dirname( fileURLToPath( import.meta.url ) ), '..', 'assets/src/js' );
const files = [ 'shell.js', 'app.js', ...readdirSync( join( root, 'views' ) ).map( ( f ) => 'views/' + f ) ];
const exportsOf = ( rel ) => {
	const src = readFileSync( join( root, rel ), 'utf8' );
	const names = new Set();
	for ( const m of src.matchAll( /export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/g ) ) names.add( m[ 1 ] );
	for ( const m of src.matchAll( /export\s+const\s*\{([^}]*)\}/g ) ) m[ 1 ].split( ',' ).forEach( ( p ) => names.add( p.trim().split( ':' ).pop().trim() ) );
	for ( const m of src.matchAll( /export\s*\{([^}]*)\}/g ) ) m[ 1 ].split( ',' ).forEach( ( p ) => { const n = p.trim().split( /\s+as\s+/ ).pop(); if ( n ) names.add( n ); } );
	return names;
};
let bad = 0;
for ( const rel of files.filter( ( f ) => f.endsWith( '.js' ) ) ) {
	const src = readFileSync( join( root, rel ), 'utf8' );
	// namespace imports: import * as H from './health.js'
	for ( const m of src.matchAll( /import\s+\*\s+as\s+(\w+)\s+from\s+'([^']+)'/g ) ) {
		const target = join( dirname( rel ), m[ 2 ] );
		const ex = exportsOf( target );
		for ( const u of src.matchAll( new RegExp( `\\b${ m[ 1 ] }\\.([A-Za-z_$][\\w$]*)`, 'g' ) ) ) {
			if ( ! ex.has( u[ 1 ] ) ) { console.error( `${ rel }: ${ m[ 1 ] }.${ u[ 1 ] } is not exported by ${ target }` ); bad++; }
		}
	}
	// named imports: import { a, b } from './x.js'
	for ( const m of src.matchAll( /import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g ) ) {
		const target = join( dirname( rel ), m[ 2 ] );
		const ex = exportsOf( target );
		m[ 1 ].split( ',' ).map( ( p ) => p.trim().split( /\s+as\s+/ )[ 0 ] ).filter( Boolean ).forEach( ( n ) => {
			if ( ! ex.has( n ) ) { console.error( `${ rel }: imports ${ n } but ${ target } does not export it` ); bad++; }
		} );
	}
}
if ( bad ) { console.error( `\n${ bad } missing function(s).` ); process.exit( 1 ); }
console.log( 'check-actions: every called function exists.' );
