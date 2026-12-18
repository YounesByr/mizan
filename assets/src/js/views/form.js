/**
 * One form builder for every record, shown in NovaWork's dialog.
 *
 * A field is { name, label, type, half, options, placeholder, required }.
 * Types: text, textarea, number, date, month, url, select, lines (one item
 * per line), image (upload to the media library). Two "half" fields in a
 * row share a line (NovaWork's .nw-two).
 */
import { ic } from '../lib/icons.js';
import { __ } from '../lib/i18n.js';
import { esc } from '../lib/format.js';
import { openDialog, onDelete, actions, dialogForm } from './dialog.js';
import { upload } from './actions.js';

function control( f, v ) {
	const id = 'mz-ff-' + f.name;
	const req = f.required ? ' required' : '';
	const ph = f.placeholder ? ` placeholder="${ esc( f.placeholder ) }"` : '';
	switch ( f.type ) {
		case 'textarea':
			return `<textarea class="nw-input" id="${ id }" name="${ f.name }"${ ph }${ req }>${ esc( v ?? '' ) }</textarea>`;
		case 'lines':
			return `<textarea class="nw-input" id="${ id }" name="${ f.name }"${ ph }>${ esc( ( Array.isArray( v ) ? v : [] ).join( '\n' ) ) }</textarea>`;
		case 'select':
			return `<select id="${ id }" name="${ f.name }" data-nw-sel>${ f.options
				.map( ( [ k, l, attrs ] ) => `<option value="${ esc( k ) }"${ attrs || '' }${ String( v ?? '' ) === String( k ) ? ' selected' : '' }>${ esc( l ) }</option>` )
				.join( '' ) }</select>`;
		case 'image':
			return `<div class="mz-wphoto" data-image="${ f.name }"><span class="mz-wthumb mz-lg">${ f.url ? `<img src="${ esc( f.url ) }" alt="">` : ic( 'image' ) }</span><div><label class="nw-btn nw-sm mz-upl">${ ic( 'image', 14 ) }<span>${ esc( f.url ? __( 'Change photo', 'mizan' ) : __( 'Add photo', 'mizan' ) ) }</span><input type="file" accept="image/*" hidden></label><p>${ esc( __( 'Saved in your WordPress media library.', 'mizan' ) ) }</p></div><input type="hidden" name="${ f.name }" value="${ esc( v || '' ) }"></div>`;
		default: {
			const type = { number: 'number', date: 'date', month: 'month', url: 'url' }[ f.type ] || 'text';
			const step = f.type === 'number' ? ` step="${ f.step || 'any' }" min="0" inputmode="decimal"` : '';
			return `<input class="nw-input${ f.big ? ' nw-big' : '' }" type="${ type }" id="${ id }" name="${ f.name }" value="${ esc( v ?? '' ) }"${ step }${ ph }${ req }${ f.autofocus ? ' autofocus' : '' }${ f.list ? ` list="${ id }-list"` : '' } maxlength="200">${ f.list ? `<datalist id="${ id }-list">${ f.list.map( ( o ) => `<option value="${ esc( o ) }"></option>` ).join( '' ) }</datalist>` : '' }`;
		}
	}
}

function field( f, v ) {
	if ( f.type === 'html' ) {
		return f.html;
	}
	const label = f.type === 'image' ? '' : `<label for="mz-ff-${ f.name }"${ f.big ? ' class="nw-vh"' : '' }>${ esc( f.label ) }</label>`;
	return `<div class="nw-field">${ label }${ control( f, v ) }</div>`;
}

/** Read the form back into plain values. */
function read( fields, data ) {
	const out = {};
	fields.forEach( ( f ) => {
		if ( ! f.name || f.type === 'html' ) {
			return;
		}
		const raw = data.get( f.name );
		if ( f.type === 'lines' ) {
			out[ f.name ] = String( raw || '' ).split( '\n' ).map( ( l ) => l.trim() ).filter( Boolean );
		} else if ( f.type === 'number' ) {
			out[ f.name ] = raw === '' || raw === null ? 0 : Number( raw );
		} else if ( f.type === 'image' ) {
			out[ f.name ] = Number( raw ) || 0;
		} else {
			out[ f.name ] = raw === null ? '' : String( raw ).trim();
		}
	} );
	return out;
}

/**
 * Open a form.
 *
 * @param {Object}   o          Options.
 * @param {string}   o.title    Dialog title.
 * @param {Array}    o.fields   Field list.
 * @param {Object}   o.values   Current values.
 * @param {Function} o.save     async ( values ) => truthy to close.
 * @param {Function} o.remove   Optional async () => truthy (shows Delete).
 * @param {string}   o.extra    Optional HTML after the fields (before the buttons).
 * @param {string}   o.actions  Optional HTML replacing the buttons.
 */
export function openForm( o ) {
	const values = o.values || {};
	let html = '';
	let half = [];
	const flush = () => {
		if ( half.length ) {
			html += half.length === 2 ? `<div class="nw-two">${ half.join( '' ) }</div>` : half[ 0 ];
			half = [];
		}
	};
	o.fields.forEach( ( f ) => {
		const h = field( f, values[ f.name ] );
		if ( f.half ) {
			half.push( h );
			if ( half.length === 2 ) {
				flush();
			}
		} else {
			flush();
			html += h;
		}
	} );
	flush();
	openDialog( o.title, html + ( o.extra || '' ) + ( o.actions || actions( !! o.remove ) ), async ( data ) => !! ( await o.save( read( o.fields, data ) ) ) );
	if ( o.remove ) {
		onDelete( o.remove );
	}
	wireImages( dialogForm() );
	if ( o.wire ) {
		o.wire( dialogForm() );
	}
}

/** Photo fields upload as soon as a file is chosen. */
function wireImages( form ) {
	form.querySelectorAll( '[data-image]' ).forEach( ( box ) => {
		const input = box.querySelector( 'input[type=file]' );
		input.addEventListener( 'change', async () => {
			const file = input.files && input.files[ 0 ];
			if ( ! file ) {
				return;
			}
			const label = box.querySelector( '.mz-upl span' );
			label.textContent = __( 'Uploading…', 'mizan' );
			const res = await upload( file );
			if ( res && res.id ) {
				box.querySelector( 'input[type=hidden]' ).value = res.id;
				box.querySelector( '.mz-wthumb' ).innerHTML = `<img src="${ esc( res.url ) }" alt="">`;
				label.textContent = __( 'Change photo', 'mizan' );
			} else {
				label.textContent = __( 'Add photo', 'mizan' );
			}
		} );
	} );
}
