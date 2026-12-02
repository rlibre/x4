/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file popup.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvent, ComponentEvents, ComponentProps, componentFromDOM, makeUniqueComponentId } from "../../core/component"

import { CSizer } from '../sizers/sizer';
import { Rect, Point, asap } from '../../core/core_tools';
import { Box } from '../boxes/boxes'

import "./popup.module.scss"
import { getGlobalZoom, getScrollbarSize } from '../../core/core_tools.js';
import { Application } from '../../core/core_application.js';

export interface PopupEvents extends ComponentEvents {
	closed: ComponentEvent;
	opened: ComponentEvent;
}

export interface PopupProps extends ComponentProps {
	autoClose?: boolean | string;	// closed by a press outside it: true, in a group of its own; a string: the name of its group, closed together
	sizable?: boolean;				// sizers on its edges and corners
	movable?: boolean;				// dragged by its caption (default: sizable)
}

let autoclose_list: Popup[] = [];	// the shown popups that close by themselves, oldest first
let popup_list:  Popup[] = [];		// the shown popups, oldest first

let modal_stack: Popup[] = [];		// the shown modal popups, the top one last
let modal_mask: Component;			// the mask under the top modal popup; made on first use

/**
 * The element the popups are appended to: the body.
 */
function getRoot( ) {
	return document.body;
}

/**
 * On the document while the event goes down (capture): a press outside
 * every popup closes the group opened last, the others at the next presses.
 * A press in a popup closes the groups opened after it, over it (a context
 * menu), not its own.
 * The event is left as it is, what is pressed handles it as usual.
 * One function for all the popups: it is removed by the one that empties the list.
 */
function dismissLast( e: UIEvent ) {
	const target = e.target as Node;

	// the newest popup the press is in
	let idx = autoclose_list.length-1;

	while( idx>=0 && !autoclose_list[idx].contains( target ) ) {
		idx--;
	}

	// outside every popup: the newest one; dismiss( ) closes its whole group (a menu and its sub-menus)
	if( idx<0 ) {
		autoclose_list[autoclose_list.length-1].dismiss( );
		return;
	}

	// in a popup: the groups opened after it, not its own (a menu and its sub-menus)
	const group = autoclose_list[idx].getData( "close" );
	const over = autoclose_list.slice( idx+1 ).filter( x => x.getData( "close" )!==group );
	over.reverse( ).forEach( x => x.dismiss( ) );
}

/**
 * A wheel outside every popup is ignored: the page under them does not scroll, it would leave
 * them where they were. In a popup (a long menu), it scrolls as usual.
 */
function ignoreWheel( e: WheelEvent ) {
	if( !autoclose_list.some( x => x.contains( e.target as Node ) ) ) {
		e.preventDefault( );
	}
}

/**
 * Adds (on) or removes the listeners of the document that watch the presses and the wheels
 * while a popup that closes by itself is shown.
 */
function watchOutside( on: boolean ) {
	if( on ) {
		document.addEventListener( "pointerdown", dismissLast, true );
		document.addEventListener( "wheel", ignoreWheel, { capture: true, passive: false } );
	}
	else {
		document.removeEventListener( "pointerdown", dismissLast, true );
		document.removeEventListener( "wheel", ignoreWheel, true );
	}
}

/**
 * A box shown over the page, appended to the body: near a rectangle, at a point or centered.
 * Modal, it is shown over a mask; with autoClose, a press outside closes it.
 *
 * @cssvar
 * ```
 * --modal-mask-background
 * --popup-background
 * ```
 */
export class Popup<P extends PopupProps = PopupProps, E extends PopupEvents = PopupEvents> extends Box<P,E> {
	static classPrefix = "x4";

	#isshown = false;				// true: in the page and shown
	protected _ismodal = false;		// true: shown over the modal mask; set by a derived class
	#prevFocus: HTMLElement;		// modal: the element that had the focus when it opened

	/**
	 * Builds the popup, not shown; sizable: sizers on its edges; movable: dragged by its
	 * caption.
	 */
	constructor( props: P ) {
		super( props );

		if( this.props.sizable ) {
			this.#createSizers( );
		}

		// later: a derived class sets its content in its own constructor, after this one;
		// then the elements of class caption-element move it, the whole popup too with the
		// class popup-caption
		asap( ( ) => {
			if( this.props.movable===true || (this.props.sizable && this.props.movable===undefined) ) {
				const movers = this.queryAll( ".caption-element" );
				movers.forEach( m => new CMover(m,this) );

				if( this.hasClass("popup-caption") ) {
					new CMover(this,this);
				}		
			}
		} );
	}

	/**
	 * Shows the popup with its dst point on the src point of rc, moved by offset, kept in the
	 * window. src and dst: "top", "middle" or "bottom" and "left", "center" or "right".
	 * keep_pos: not put at 0,0 before it is measured.
	 */
	displayNear( rc: Rect, dst = "top left", src = "top left", offset = {x:0,y:0}, keep_pos = false ) {

		// shown to be measured, at 0,0 first: where it was, it could add a scrollbar
		if( !keep_pos ) {
		this.setStyle( { left: "0px", top: "0px" } );	// avoid scrollbar
		}

		this._do_show( );		// to compute size

		let rm = this.getBoundingRect();

		// the src point of rc
		let xref = rc.left;
		let yref = rc.top;

		if( src.indexOf('right')>=0 ) {
			xref = (rc.left+rc.width);
		}
		else if( src.indexOf('center')>=0 ) {
			xref = rc.left + rc.width/2;
		}

		if( src.indexOf('bottom')>=0 ) {
			yref = rc.bottom;
		}
		else if( src.indexOf('middle')>=0 ) {
			yref = rc.top + rc.height/2;
		}

		// the top left corner of the popup, from its dst point
		if (dst.indexOf('right') >= 0) {
			xref -= rm.width;
		}
		else if( dst.indexOf('center')>=0 ) {
			xref -= rm.width/2;
		}

		if (dst.indexOf('bottom') >= 0) {
			yref -= rm.height;
		}
		else if( dst.indexOf('middle')>=0 ) {
			yref -= rm.height/2;
		}

		if (offset) {
			xref += offset.x;
			yref += offset.y;
		}

		// our parent is body, so take care of the scroll position
		xref += document.scrollingElement.scrollLeft;
		yref += document.scrollingElement.scrollTop;

		this.displayAt( xref, yref );
	}

	/**
	 * Shows the popup centered in the body, centered again each time the application is
	 * resized.
	 */
	displayCenter(  ) {
		this._do_show( );		// to compute size

		// centered once it has its size
		const fixpos = ( ) => {
			const self = this.dom as HTMLElement;

			this.setStyle( {
				left: ((document.body.offsetWidth - self.offsetWidth) / 2) +'px',
				top:  ((document.body.offsetHeight - self.offsetHeight) / 2) +'px',
			} );
		}

		asap( fixpos );

		// and again after each resize, until the popup leaves the page
		const tkn = Application.instance( ).on( "resize", () => {
			asap( fixpos );
		} )

		this.addCleanup( tkn.off );
	}

	/**
	 * Shows the popup at x, y (unzoomed pixels: divided by the zoom of the body), moved back
	 * into the window when it goes past its right or bottom edge.
	 */
	displayAt( x: number, y: number ) {
		// placed in the coordinates of the zoomed body, then shown to be measured
		const zm = getGlobalZoom( );

		x /= zm;
		y /= zm;

		this.setStyleValue( "left", x );
		this.setStyleValue( "top", y );

		//TODO: check is already visible
		this._do_show( );	// to compute size

		// past the right or the bottom of the window (less a scrollbar): moved back against it
		const rc = this.getBoundingRect( ).scale( 1/zm );
		const sbw = getScrollbarSize( );

		const screen_width  = window.innerWidth - sbw;

		if( rc.right>screen_width ) {
			this.setStyleValue( "left", screen_width-rc.width );
		}

		const screen_height = window.innerHeight - sbw;
		if( rc.bottom>screen_height ) {
			this.setStyleValue( "top", screen_height-rc.height );
		}
	}

	/**
	 * true while the popup is shown.
	 */
	isOpen( ) {
		return this.#isshown;
	}

	/**
	 * Hides the popup, takes it out of the page and of the lists, then fires closed; nothing
	 * when it is not shown.
	 */
	protected _do_hide( ) {

		if( !this.#isshown ) {
			return;
		}

		// modal: the focus goes back to the element that had it when it opened, unless the
		// user put it elsewhere (read before the popup leaves the page and its focus with it)
		const active = document.activeElement;
		const giveBack = this._ismodal && this.#prevFocus && ( !active || active===document.body || this.contains( active ) );

		this.__hide( );
		this.__remove( );

		// a modal closed under another one only leaves the stack; the top one takes the mask
		// with it, under the next one or away
		if( this._ismodal ) {
			if( modal_stack[modal_stack.length-1]!=this ) {
				const idx = modal_stack.findIndex( x => x===this );
				if( idx>=0 ) {
					modal_stack.splice( idx, 1 );
				}
			}
			else {
				modal_stack.pop( );
				this.#hideModalMask( );
			}
		}

		// out of the shown popups
		const idx = popup_list.indexOf( this );
		console.assert( idx>=0 );
		popup_list.splice( idx, 1 );

		// out of the auto-close list (dismiss may have taken it out already); the last one
		// stops watching the document
		if( this.props.autoClose ) {
			const idx = autoclose_list.indexOf( this );
			if( idx>=0 ) {
				autoclose_list.splice( idx, 1 );
				if( autoclose_list.length==0 ) {
					watchOutside( false );
				}
			}
		}

		// the focus given back, if that element is still in the page
		if( giveBack && this.#prevFocus.isConnected ) {
			this.#prevFocus.focus( );
		}

		this.#prevFocus = null;

		// then closed is told
		this.#isshown = false;
		this.fire( "closed", {} );
	}

	/**
	 * Appends the popup to the page and shows it, then fires opened; nothing when it is
	 * already shown.
	 */
	protected _do_show( ) {
		if( this.#isshown  ) {
			return;
		}

		// in the page before shown
		this.#isshown = true;
		this.__append( );

		if( this._ismodal ) {
			// given back the focus when it closes; <body>: nothing had it
			const active = document.activeElement as HTMLElement;
			this.#prevFocus = active && active!==document.body ? active : null;

			modal_stack.push( this );
			this.#showModalMask( );
		}

		this.__show( );

		// auto close: the first one starts watching the document; its group is a new one of
		// its own for true, else the name given
		if( this.props.autoClose ) {
			if( autoclose_list.length==0 ) {
				watchOutside( true );
			}

			autoclose_list.push( this );
			this.setData( "close", this.props.autoClose===true ? makeUniqueComponentId() : this.props.autoClose );
		}

		// in the shown popups, then opened is told
		popup_list.push( this );

		this.fire( "opened", {} );
	}

	/**
	 * Makes the element visible (Component.show).
	 */
	protected __show( ) {
		super.show( true );
	}

	/**
	 * Makes the element hidden (Component.show).
	 */
	protected __hide( ) {
		super.show( false );
	}

	/**
	 * Puts the element in the page, last in the body.
	 */
	protected __append( ) {
		const root = getRoot( );
		root.appendChild( this.dom );
	}

	/**
	 * Takes the element out of the body.
	 */
	protected __remove( ) {
		const root = getRoot( );
		root.removeChild( this.dom );
	}

	/**
	 * Shows the popup centered (displayCenter), or closes it (false).
	 */
	override show( show = true ) : this {
		if( show ) {
			this.displayCenter( );
		}
		else {
			this._do_hide( );
		}

		return this;
	}

	/**
	 * Hides the popup and takes it out of the page; fires closed.
	 */
	close( ) {
		this._do_hide( );
	}

	/**
	 * Closes the auto-close popups of its group, the newest first. after: only the ones opened
	 * after it (none when it is no longer open).
	 */
	dismiss( after = false ) {

		if( autoclose_list.length==0 ) {
			return;
		}

		const cgroup = this.getData( "close" );
		const inc_group: Popup[] = [];
		const excl_group: Popup[] = [];

		// after: the popups past its place in the list only
		let aidx = -1;
		if( after ) {
			aidx = autoclose_list.indexOf( this );

			// no longer open: none was opened after it
			if( aidx<0 ) {
				return;
			}
		}

		// the list split: its group, the others kept
		autoclose_list.forEach( (x,idx) => {
			const group = x.getData( "close" );
			if( group==cgroup && idx>aidx) {
				inc_group.push( x );
			}
			else {
				excl_group.push( x );
			}
		})

		// out of the list before they close; the document no longer watched when none is left
		const list = inc_group.reverse( );
		autoclose_list = excl_group;
		if( autoclose_list.length==0 ) {
			watchOutside( false );
		}

		// closed from the newest
		list.forEach( x => x.close() );
	}

	/**
	 * Adds the sizers on the four edges and the four corners.
	 */
	#createSizers( ) {
		this.appendContent( [
			new CSizer( "top" ),
			new CSizer( "bottom" ),
			new CSizer( "left" ),
			new CSizer( "right" ),
			new CSizer( "top-left" ),
			new CSizer( "bottom-left" ),
			new CSizer( "top-right" ),
			new CSizer( "bottom-right" ),
		])
	}

	/**
	 * Puts the modal mask just under this popup; the mask is made on first use.
	 */
	#showModalMask( ) {
		if( !modal_mask ) {
			modal_mask = new Component( { cls: 'x4modal-mask' } )
		}

		const root = getRoot( );
		root.insertBefore( modal_mask.dom, this.dom );
	}

	/**
	 * Moves the modal mask under the modal now on top, or takes it out when none is left.
	 */
	#hideModalMask( ) {
		if( modal_mask ) {
			const root = getRoot( );
			if( modal_stack.length ) {
				const top = modal_stack[ modal_stack.length-1 ];
				root.insertBefore( modal_mask.dom, top.dom );
			}
			else {
				root.removeChild( modal_mask.dom );
			}
		}
	}
}

/**
 * Moves a component when x is dragged with the pointer: ref, else the component of the parent
 * element of x.
 *
 * @internal
 */
export
class CMover {
	#ref: Component;		// the component moved, known at the press
	#delta: Point;			// the pointer in ref at the press, in pixels; null: no drag
	#self: boolean;			// true: ref given; a press on a button, an input or a link does not move it

	/**
	 * Listens to the pointer on x.
	 */
	constructor( x: Component, ref?: Component ) {

		this.#self = ref ? true : false;

		// a press: the drag starts, the pointer captured by x
		const mouseDown = ( e: PointerEvent ) => {
			// a press on something clickable is that thing's
			if( this.#self && e.target ) {
				const clickable = (e.target as HTMLElement).closest('button, input, a, [role="button"]');
				if( clickable ) {
					return;
				}
			}

			x.setCapture( e.pointerId );

			// no ref given: the component around x, found at the first press
			if( !ref ) {
				ref = componentFromDOM( x.dom.parentElement );
			}

			// where the pointer is in ref, kept during the drag
			this.#ref = ref;
			this.#delta = {x:0,y:0};
			const rc = ref.getBoundingRect();

			this.#delta.x = e.pageX-rc.left;
			this.#delta.y = e.pageY-rc.top;
		}

		// a move while dragging: ref follows, the same point of it under the pointer
		const mouseMove = ( e: PointerEvent ) => {
			if( !this.#delta ) {
				return;
			}

			const ref = this.#ref
			const pt = { x: e.pageX-this.#delta.x, y: e.pageY-this.#delta.y };
			const rc = ref.getBoundingRect( );

			ref.setStyle( {
				top: pt.y+"",
				left: pt.x+"",
			} );

			e.preventDefault( );
			e.stopPropagation( );
		}

		// the release ends the drag
		const mouseUp = ( e: PointerEvent ) => {
			x.releaseCapture( e.pointerId );
			this.#delta = null;
		}

		x.addDOMEvent( "pointerdown", mouseDown );
		x.addDOMEvent( "pointerup", mouseUp );
		// cancelled by the browser (a touch taken by a gesture): no pointerup will come
		x.addDOMEvent( "pointercancel", mouseUp );
		x.addDOMEvent( "pointermove", mouseMove );
	}

}
