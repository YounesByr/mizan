/**
 * Lightbox slider (owner, 2026-12-20): full-screen photos with previous and
 * next (buttons, arrow keys, swipe), a counter, a caption and an optional
 * delete. Built on plain DOM, no dependency.
 */
import { esc } from '../lib/format.js';
import { ic } from '../lib/icons.js';
import { __, sprintf } from '../lib/i18n.js';

let box = null;

/**
 * @param {{src:string, caption?:string, id?:number}[]} slides
 * @param {number} start Index to open on.
 * @param {{onDelete?:(slide:object)=>Promise<any>}} opts
 */
export function openLightbox( slides, start = 0, opts = {} ) {
	if ( ! slides.length ) {
		return;
	}
	closeLightbox();
	let i = Math.max( 0, Math.min( start, slides.length - 1 ) );
	const back = document.activeElement;
	box = document.createElement( 'div' );
	box.className = 'mz-lb';
	box.setAttribute( 'role', 'dialog' );
	box.setAttribute( 'aria-modal', 'true' );
	box.setAttribute( 'aria-label', __( 'Photos', 'mizan' ) );
	box.innerHTML =
		`<div class="mz-lb-top"><span class="mz-lb-n nw-tnum"></span><span class="mz-lb-cap"></span>` +
		( opts.onDelete ? `<button class="mz-lb-btn" type="button" data-lb="del" aria-label="${ esc( __( 'Delete this photo', 'mizan' ) ) }">${ ic( 'trash', 20 ) }</button>` : '' ) +
		`<button class="mz-lb-btn" type="button" data-lb="close" aria-label="${ esc( __( 'Close', 'mizan' ) ) }">${ ic( 'x', 22 ) }</button></div>` +
		`<div class="mz-lb-stage"><button class="mz-lb-nav mz-lb-prev" type="button" data-lb="prev" aria-label="${ esc( __( 'Previous photo', 'mizan' ) ) }">${ ic( 'caret-left', 26 ) }</button>` +
		`<div class="mz-lb-track"></div>` +
		`<button class="mz-lb-nav mz-lb-next" type="button" data-lb="next" aria-label="${ esc( __( 'Next photo', 'mizan' ) ) }">${ ic( 'caret-right', 26 ) }</button></div>` +
		`<div class="mz-lb-dots"></div>`;
	document.body.appendChild( box );
	document.documentElement.classList.add( 'mz-lb-open' );
	const track = box.querySelector( '.mz-lb-track' );

	const paint = () => {
		track.innerHTML = slides.map( ( s, k ) => `<figure class="mz-lb-slide${ k === i ? ' nw-on' : '' }"><img src="${ esc( s.src ) }" alt="${ esc( s.caption || '' ) }" draggable="false"></figure>` ).join( '' );
		track.style.transform = `translateX(${ -i * 100 }%)`;
		box.querySelector( '.mz-lb-n' ).textContent = sprintf( __( '%1$d / %2$d', 'mizan' ), i + 1, slides.length );
		box.querySelector( '.mz-lb-cap' ).textContent = slides[ i ].caption || '';
		box.querySelector( '.mz-lb-prev' ).disabled = i === 0;
		box.querySelector( '.mz-lb-next' ).disabled = i === slides.length - 1;
		box.querySelector( '.mz-lb-dots' ).innerHTML = slides.length > 1 && slides.length <= 20 ? slides.map( ( s, k ) => `<i class="${ k === i ? 'nw-on' : '' }"></i>` ).join( '' ) : '';
	};
	const go = ( n ) => {
		const to = Math.max( 0, Math.min( n, slides.length - 1 ) );
		if ( to !== i ) {
			i = to;
			track.style.transform = `translateX(${ -i * 100 }%)`;
			paint();
		}
	};
	paint();

	box.addEventListener( 'click', async ( e ) => {
		const b = e.target.closest( '[data-lb]' );
		if ( ! b ) {
			if ( e.target === box || e.target.classList.contains( 'mz-lb-stage' ) ) {
				closeLightbox();
			}
			return;
		}
		const a = b.dataset.lb;
		if ( a === 'close' ) {
			closeLightbox();
		} else if ( a === 'prev' ) {
			go( i - 1 );
		} else if ( a === 'next' ) {
			go( i + 1 );
		} else if ( a === 'del' && opts.onDelete ) {
			b.disabled = true;
			const gone = slides[ i ];
			const ok = await opts.onDelete( gone );
			b.disabled = false;
			if ( ok === false ) {
				return;
			}
			slides.splice( i, 1 );
			if ( ! slides.length ) {
				closeLightbox();
				return;
			}
			i = Math.min( i, slides.length - 1 );
			paint();
		}
	} );

	// Swipe: follow the finger, then snap to the next or previous photo.
	let x0 = null;
	let dx = 0;
	track.addEventListener( 'pointerdown', ( e ) => {
		x0 = e.clientX;
		dx = 0;
		track.setPointerCapture( e.pointerId );
		track.classList.add( 'mz-drag' );
	} );
	track.addEventListener( 'pointermove', ( e ) => {
		if ( x0 === null ) {
			return;
		}
		dx = e.clientX - x0;
		track.style.transform = `translateX(calc(${ -i * 100 }% + ${ dx }px))`;
	} );
	const end = () => {
		if ( x0 === null ) {
			return;
		}
		track.classList.remove( 'mz-drag' );
		x0 = null;
		if ( Math.abs( dx ) > 50 ) {
			go( i + ( dx < 0 ? 1 : -1 ) );
		}
		track.style.transform = `translateX(${ -i * 100 }%)`;
	};
	track.addEventListener( 'pointerup', end );
	track.addEventListener( 'pointercancel', end );

	box._key = ( e ) => {
		if ( e.key === 'Escape' ) {
			closeLightbox();
		} else if ( e.key === 'ArrowLeft' ) {
			go( i - 1 );
		} else if ( e.key === 'ArrowRight' ) {
			go( i + 1 );
		}
	};
	box._back = back;
	document.addEventListener( 'keydown', box._key );
	box.querySelector( '[data-lb="close"]' ).focus();
}

export function closeLightbox() {
	if ( ! box ) {
		return;
	}
	document.removeEventListener( 'keydown', box._key );
	const back = box._back;
	box.remove();
	box = null;
	document.documentElement.classList.remove( 'mz-lb-open' );
	if ( back && back.focus ) {
		back.focus();
	}
}
