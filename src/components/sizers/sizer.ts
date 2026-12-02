/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file sizer.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvent, ComponentEvents, ComponentProps, componentFromDOM } from '../../core/component';
import { Point } from '../../core/core_tools';

import "./sizer.module.scss"

/**
 * A sizer moved: the size it asks and the size the resized component took.
 */
export interface EvSizeChange extends ComponentEvent {
	size: number;	// px, asked by the pointer on the moved axis (the width for a corner); can be negative
	width: number;	// px, the resized component once resized
	height: number;	// px, the resized component once resized
}

interface CSizerEvent extends ComponentEvents {
	resize: EvSizeChange;		// each pointer move during a drag
	start: ComponentEvent;		// pointer down on the sizer
	stop: ComponentEvent;		// pointer up or cancelled
}

type SizerType = "left" | "top" | "right" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right"
					| "hsize-prev" | "hsize-next" | "vsize-prev" | "vsize-next";

/**
 * A handle dragged to resize a component. An edge or corner type ("left", "top-right"...)
 * moves that edge of the target (default: the parent of the sizer) by its style. A "-prev" or
 * "-next" type resizes the sibling before or after it (default target) by its flex basis;
 * without that sibling, the parent by its style.
 * Fires start, resize on each move, then stop.
 */
export class CSizer extends Component<ComponentProps,CSizerEvent> {
	static classPrefix = "x4";

	#type: SizerType;		// the edge, corner or sibling it moves
	#ref: Component;		// the component resized during a drag; null out of a drag
	#delta: Point;			// px, from the dragged edge to the pointer, taken at the pointer down

	/**
	 * A sizer of the given type; target: the component to resize, else found at each pointer
	 * down (the sibling for "-prev" / "-next", the parent otherwise).
	 */
	constructor( type: SizerType, target?: Component ) {
		super( {} );

		this.#type = type;
		this.addClass( type );

		// pointer down: the component to resize is found, and the offset of the pointer to its edge kept
		this.addDOMEvent( "pointerdown", ( e: PointerEvent ) => {
			this.setCapture( e.pointerId );

			let targ = target;
			if( !targ ) {
				if( type=='hsize-next' || type=='vsize-next' ) {
					targ = this.nextElement( );
				}
				else if( type=='hsize-prev' || type=='vsize-prev' ) {
					targ = this.prevElement( );
				}
			}

			this.#ref = targ ?? componentFromDOM( this.dom.parentElement );

			// the dragged edge: the left or top one for "-next" and the left / top types,
			// the right or bottom one otherwise
			this.#delta = {x:0,y:0};
			const rc = this.#ref.getBoundingRect();

			if( this.#type=="hsize-next" || this.#type.includes("left") ) {
				this.#delta.x = e.pageX-rc.left;
			}
			else {
				this.#delta.x = e.pageX-(rc.left+rc.width);
			}

			if( this.#type=="vsize-next" || this.#type.includes("top") ) {
				this.#delta.y = e.pageY-rc.top;
			}
			else {
				this.#delta.y = e.pageY-(rc.top+rc.height);
			}

			this.fire( "start", { })
			e.preventDefault( );
		});

		// pointer up: the drag ends
		this.addDOMEvent( "pointerup", ( e: PointerEvent ) => {
			this.fire( "stop", { })
			this.releaseCapture( e.pointerId );
			this.#ref = null;
		});

		// cancelled by the browser (a touch taken by a scroll, a gesture...): no pointerup will
		// come, the moves after are not a resize. The browser releases the capture itself
		this.addDOMEvent( "pointercancel", ( ) => {
			if( this.#ref ) {
				this.fire( "stop", { })
				this.#ref = null;
			}
		});

		this.addDOMEvent( "pointermove", ( e: PointerEvent ) => {
			this.#onMouseMove( e );
		});
	}

	/**
	 * During a drag: moves the edge to the pointer, resizes the component and fires resize.
	 */
	#onMouseMove( e: PointerEvent ) {
		if( !this.#ref ) {
			return;
		}

		// where the edge goes: the pointer, less its offset taken at the pointer down
		const pt = { x: e.pageX-this.#delta.x, y: e.pageY-this.#delta.y };
		const rc = this.#ref.getBoundingRect( );

		let nr: any = {};
		let horz = true;
		let size = 0;

		// the new rectangle by the moved edges; a moved top or left edge also moves the position
		if( this.#type.includes("top") ) {
			nr.top = pt.y,
			size = nr.height = (rc.top+rc.height)-pt.y;
			horz = false;
		}
		
		if( this.#type=="vsize-next" ) {
			size = nr.height = (rc.top+rc.height)-pt.y;
			horz = false;
		}
		
		if( this.#type.includes("bottom") || this.#type=='vsize-prev' ) {
			size = nr.height = (pt.y-rc.top);
			horz = false;
		}
		
		if( this.#type.includes("left") ) {
			nr.left = pt.x;
			size = nr.width = ((rc.left+rc.width)-pt.x);
		}
		
		if( this.#type=="hsize-next" ) {
			size = nr.width = ((rc.left+rc.width)-pt.x);
		}
		
		if( this.#type.includes("right") || this.#type=='hsize-prev' ) {
			size = nr.width = (pt.x-rc.left);
		}

		// between two boxes: the neighbour sized by the basis of its flex; without a neighbour
		// (the sizer first or last in its box), the box itself by its size
		if( this.#type.includes("-prev") || this.#type.includes("-next") ) {
			const neighbour = this.#type.includes("-prev") ? this.prevElement( ) : this.nextElement( );
			if( neighbour ) {
				// shrink 1: no larger than the space the box has left (the flex neighbour at its
				// padding); 0 at least, a negative basis is not a value
				this.#ref.setStyleValue( "flex", `0 1 ${Math.max( 0, size )}px` );
			}
			else {
				this.#ref.setStyle( nr );
			}
		}
		else {
			this.#ref.setStyle( nr );
		}

		// tells the size asked and the size taken
		const nrc = this.#ref.getBoundingRect( );
		this.fire( "resize", { size, width: nrc.width, height: nrc.height })

		e.preventDefault( );
		e.stopPropagation( );
	}
}

/**
 * a sizer between two children of a HBox: it resizes the one before it or the one after it
 */
export class HSizer extends CSizer {
	static classPrefix = "x4";

	/**
	 * side: the child it resizes, "before" or "after"; a boolean is accepted too: true after,
	 * false before.
	 */
	constructor( side: "before" | "after" | boolean = "after" ) {
		super( side === "before" || side === false ? "hsize-prev" : "hsize-next" );
	}
}

/**
 * a sizer between two children of a VBox: it resizes the one before it (above) or the one
 * after it (under)
 */
export class VSizer extends CSizer {
	static classPrefix = "x4";

	/**
	 * side: the child it resizes, "before" (above) or "after" (under); a boolean is accepted
	 * too: true after, false before.
	 */
	constructor( side: "before" | "after" | boolean = "after" ) {
		super( side === "before" || side === false ? "vsize-prev" : "vsize-next" );
	}
}