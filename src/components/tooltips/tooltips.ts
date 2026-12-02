/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file tooltips.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, wrapDOM } from '../../core/component';
import { ITipHandler, Point, Rect, Timer, UnsafeHtml, unsafeHtml } from '../../core/core_tools';

import { HBox } from '../boxes/boxes';
import { Popup, PopupProps } from '../popup/popup';
import { Icon } from '../icon/icon';

import "./tooltips.scss"

import icons from "../assets/icons"

let last_hit: HTMLElement = null;		// the element whose tooltip is shown or waits; null: none
let tooltip: Tooltip = null;			// the one tooltip popup, made at the first need
let mouse_pos: Point = {x:0, y:0 };		// the last mouse position over last_hit, in page pixels

const timer = new Timer( );				// "update": the delay before showing; "check": the watch of the element

/**
 * The tooltips are shown once this is called: the text of the attribute "tooltip" (the prop
 * tooltip of a component), or the one getTip( ) of a "tip-handler" gives.
 * This text is shown as html: a text that comes from a user is escaped by the application,
 * with sanitizeHtml( text ).
 * @example
 * new Button( { label: "Open", tooltip: `Open <b>${sanitizeHtml( file.name )}</b>` } );
 */
export function initTooltips( ) {

	// entering an element with a tip: its tooltip comes after a delay
	document.addEventListener( "mouseenter", ( ev: MouseEvent ) => {
		if( ev.target===document ) {
			return;
		}

		const c = wrapDOM( ev.target as HTMLElement );
		let tt = c.getAttribute( "tooltip" );
		const ifx = c.queryInterface("tip-handler" ) as ITipHandler;
		if( ifx ) {
			tt = ifx.getTip( );
		}

		if( tt ) {
			last_hit = ev.target as HTMLElement;
			const rc = c.getBoundingRect( );
			showTT( tt, rc, { x:ev.pageX,y:ev.pageY } );
		}

	}, true );

	// leaving that element closes it
	document.addEventListener( "mouseleave", ( ev: MouseEvent ) => {
		if( last_hit && ev.target==last_hit ) {
			last_hit = null;
			closeTT( );
		}

	}, true );

	// a click: no tooltip, it would stay over what the click opens
	document.addEventListener( "mousedown", ( ) => {
		if( last_hit ) {
			last_hit = null;
			closeTT( );
		}
	}, true );

	// the tooltip is placed where the mouse is when it shows
	document.addEventListener( "mousemove", ( ev: MouseEvent ) => {
		if( last_hit ) {
			mouse_pos = { x:ev.pageX, y:ev.pageY }
		}
	});
}

/**
 * Shows text in the tooltip after 300 ms, near the mouse; rc is the element's rectangle.
 * pt is not read: the position is the last one of the mouse.
 */
function showTT( text: string, rc: Rect, pt: Point ) {
	if( !tooltip ) {
		tooltip = new Tooltip( { } );
	}

	timer.setTimeout( "update", 300, ( ) => {
		// its element gone in the meantime
		if( !last_hit || isGone( last_hit ) ) {
			return;
		}

		// next to the mouse; below the element while the mouse is over it
		tooltip.setText( unsafeHtml(text) );

		let y = mouse_pos.y;
		if( rc.contains(mouse_pos) ) {
			y = rc.bottom;
		}

		tooltip.displayAt( mouse_pos.x+17, y+5 );

		// an element removed or hidden under the mouse has no mouseleave: it is checked every second
		timer.setInterval( "check", 1000, ( ) => {
			if( !last_hit || isGone( last_hit ) ) {
				last_hit = null;
				closeTT( );
			}
		} );
	} );
}

/**
 * Hides the tooltip, and stops the waiting show and the watch of its element.
 */
function closeTT( ) {
	tooltip.show( false );
	timer.clearTimeout( "update" );
	timer.clearInterval( "check" );
}

/**
 * true when the element of the tooltip is not shown any more: removed from the page, or hidden.
 */
function isGone( el: HTMLElement ) {
	return !el.isConnected || el.getClientRects( ).length==0;
}

/**
 * The popup of the tooltips: a question icon, then the text.
 *
 * @cssvar
 * ```
 * --tooltip-caption-background
 * --tooltip-caption-color
 * --tooltip-icon-background
 * --tooltip-icon-color
 * --tooltip-background
 * --tooltip-color
 * --tooltip-border
 * --tooltip-image-background
 * --tooltip-max-width
 * ```
 */
class Tooltip extends Popup {
	static classPrefix = "x4";

	/**
	 * Builds the popup, its text empty.
	 */
	constructor( props: PopupProps ) {
		super( props );

		this.setContent( 
			new HBox( {content: [
				new Icon( { iconId: icons.question } ),
				new Component( { id: "text" } )
			]} )
		);
	}

	/**
	 * Replaces the text of the tooltip; an UnsafeHtml is shown as html.
	 */
	setText( text: string|UnsafeHtml )	{
		this.query( "#text" ).setContent( text );
	}
}