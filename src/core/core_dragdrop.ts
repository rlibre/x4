/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_dragdrop.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component } from './component';
import { Point } from './core_tools';

// the internal data of a drop target that holds its DropCallback
const x_drag_cb = Symbol( 'x-drag-cb' );

export interface DropInfo {
	pt: Point;				// the pointer, in the coordinates of the page
	data: DataTransfer;		// the data of the drag
}

/**
 * Told to a drop target: 'enter' and 'leave' when the drag comes over it and leaves it (no
 * infos), 'drag' at each move over it, 'drop' when dropped on it. el is the component dragged,
 * null or undefined for a drag that comes from outside the page (files).
 */
export type DropCallback = ( command: 'enter' | 'leave' | 'drag' | 'drop', el: Component, infos: DropInfo ) => void;

/**
 * Tells whether a drop target accepts the drag; el as for DropCallback.
 */
export type DropFilterCallback = ( el: Component, data: DataTransfer ) => boolean;

/**
 * Manages drag and drop operations within the application.
 * This class handles the registration of draggable elements and drop targets,
 * and orchestrates the visual feedback and event dispatching during drag operations.
 */
class DragManager {

	dragSource: Component;		// the component dragged; null for a drag from outside the page
	dragGhost: HTMLElement;		// the copy of the dragged component that follows the pointer
	dropTarget: Component;		// the target under the drag; null when it left it

	notified: Component;		// the target told 'enter' and not yet 'leave'

	timer: any;					// the interval that checks the target is still under the drag (its type differs between DOM and Node)

	/**
	 * Registers a component as a draggable element.
	 * This sets up DOM event listeners for `dragstart`, `drag`, and `dragend`
	 * to manage the drag operation, including creating a drag ghost and applying CSS classes:
	 * "dragging" on the component, "dragged" on the ghost.
	 *
	 * TODO: Add support for custom drag data beyond 'text/string'.
	 *
	 * @param el - The component to make draggable.
	 */
	registerDraggableElement(el: Component) {

		// the drag starts: the source is kept, a ghost replaces the image of the browser
		el.addDOMEvent('dragstart', (ev: DragEvent) => {

			this.dragSource = el;

			// a copy of the size of the component (fixed, it would shrink at the edge of the
			// window), without its id: the component keeps it
			const rc = el.getBoundingRect( );
			this.dragGhost = el.dom.cloneNode(true) as HTMLElement;
			this.dragGhost.style.width = rc.width + "px";
			this.dragGhost.style.height = rc.height + "px";
			this.dragGhost.removeAttribute( "id" );

			this.dragGhost.classList.add('dragged');
			document.body.appendChild(this.dragGhost);

			el.addClass( 'dragging' );

			// a fixed data, and an empty image in place of the one of the browser; a parent
			// draggable does not start its own drag
			ev.dataTransfer.setData('text/string', '1');
			ev.dataTransfer.setDragImage(new Image(), 0, 0);

			ev.stopPropagation( );
		});

		// the copy is fixed: placed in the coordinates of the window, not of the page
		el.addDOMEvent('drag', (ev: DragEvent) => {
			this.dragGhost.style.left = ev.clientX + "px";
			this.dragGhost.style.top = ev.clientY + "px";
		});

		// the drag ends, dropped or not: the ghost goes
		el.addDOMEvent('dragend', (ev: DragEvent) => {
			el.removeClass( 'dragging' );
			this.dragGhost.remove();

			// the target that was left is told now, while the source is known.
			// Then the source is forgotten: the next drag may be one of files
			// that come from the desktop, which has none
			this.#check( );
			this.dragSource = null;
		});

		el.setAttribute('draggable', "true");
	}

	/**
	 * Registers a component as a drop target.
	 * This sets up DOM event listeners for `dragenter`, `dragover`, `dragleave`, and `drop`.
	 * It uses a `DropCallback` to notify the component about drag events and an optional `DropFilterCallback`
	 * to determine if the target should accept the dragged item.
	 * While a drag is over it, the component has the class "drop-over".
	 *
	 * @param el - The component to make a drop target.
	 * @param cb - The callback function to execute on drag events.
	 * @param filterCB - An optional callback to filter which draggable items can be dropped.
	 */
	registerDropTarget(el: Component, cb: DropCallback, filterCB?: DropFilterCallback ) {

		// a drag refused by the filter is left to the browser: no drop there
		const dragEnter = (ev: DragEvent) => {
			if( filterCB && !filterCB(this.dragSource,ev.dataTransfer) ) {
				ev.dataTransfer.dropEffect = 'none';
				return;
			}

			ev.preventDefault();
			ev.dataTransfer.dropEffect = 'copy';
		};

		// at each move over the target: accepted or not, as at the enter
		const dragOver = (ev: DragEvent) => {
			if( filterCB && !filterCB(this.dragSource,ev.dataTransfer) ) {
				ev.dataTransfer.dropEffect = 'none';
				return;
			}

			ev.preventDefault();

			// a new target is told 'enter' (and the one left, 'leave')
			if (this.dropTarget != el) {
				this.dropTarget = el;
				this.#startCheck();
			}

			// then the move, in the coordinates of the page
			if( this.dropTarget ) {
				const infos = {
					pt: { x: ev.pageX, y: ev.pageY },
					data: ev.dataTransfer,
				}

				cb( 'drag', this.dragSource, infos );
			}

			ev.dataTransfer.dropEffect = 'copy';
		};

		// also when the drag goes over a child: the next dragover sets the target back, and
		// #check tells 'leave' only when none came in between
		const dragLeave = (ev: DragEvent) => {
			this.dropTarget = null;
			ev.preventDefault();
		};

		// dropped: told at once; 'leave' comes after, at the end of the drag or at the next check
		const drop = (ev: DragEvent) => {
			const infos = {
				pt: { x: ev.pageX, y: ev.pageY },
				data: ev.dataTransfer,
			}

			cb('drop', this.dragSource, infos );

			this.dropTarget = null;
			el.removeClass('drop-over');

			ev.preventDefault();
		}

		el.addDOMEvent('dragenter', dragEnter);
		el.addDOMEvent('dragover', dragOver);
		el.addDOMEvent('dragleave', dragLeave);
		el.addDOMEvent('drop', drop);

		// kept on the component: #check calls it for 'enter' and 'leave'
		el.setInternalData( x_drag_cb, cb );
	}

	/**
	 * A new target under the drag: tells it at once, then checks every 300ms that the drag
	 * is still over it.
	 * @internal
	 */
	#startCheck() {
		clearInterval( this.timer );

		// the target is told at once (and the one that was left)
		this.#check( );

		// then checked again: over the children of a target, dragleave and dragover come
		// in turn; it is left when no dragover came back in between
		this.timer = setInterval( () => this.#check(), 300 );
	}

	/**
	 * Tells the targets what changed since the last call: 'leave' to the one left, 'enter' to
	 * the new one; with no target left, stops the checks.
	 * @internal
	 */
	#check( ) {

		// the target left: no more mark, told
		const leaving = ( x: Component ) => {
			x.removeClass('drop-over');

			const cb = x.getInternalData( x_drag_cb );
			cb( 'leave', this.dragSource );
		}

		// the new target: marked, told
		const entering = ( x: Component ) => {
			x.addClass('drop-over');
			const cb = x.getInternalData( x_drag_cb );
			cb( 'enter', this.dragSource );
		}

		// another target under the drag: the previous one leaves, this one enters
		if (this.dropTarget) {
			if (!this.notified || this.notified != this.dropTarget) {

				if( this.notified ) {
					leaving( this.notified );
				}

				this.notified = this.dropTarget;
				entering( this.notified );
			}
		}
		// no target: the last one told leaves, and the checks stop
		else {
			if (this.notified) {
				leaving( this.notified );
				this.notified = null;

				clearInterval(this.timer);
			}
		}
	}
}

/**
 * Singleton instance of the DragManager for global access.
 */
export const dragManager = new DragManager();