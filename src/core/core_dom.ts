/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_dom.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

export const COMPONENT = Symbol( "component" );		// the key of its component on an element: dom[COMPONENT]

/**
 * @ignore the events that stay on their node.
 * 1: a DOM event, stopped at its node when the browser does not bubble it;
 * 2: an event of x4, for its node only.
 */
export const unbubbleEvents = {
	mouseleave: 1, mouseenter: 1, load: 1, unload: 1, scroll: 1, focus: 1, blur: 1, rowexit: 1, beforeunload: 1, stop: 1,
	dragdrop: 1, dragenter: 1, dragexit: 1, draggesture: 1, dragover: 1, contextmenu: 1, created: 2, removed: 2, resized: 2
};

/**
 * A handler of a DOM event given to addEvent.
 */
export type DOMEventHandler = ( ev: Event ) => void;

/**
 * The handlers of a node by event name: one, or an array when there are several.
 */
type EventEntry = Record<string,DOMEventHandler | DOMEventHandler[]>;

const event_handlers = new WeakMap<Node,EventEntry>( );		// the handlers of each node, by event name

// ### DOM mutations ###########################################################

let mutObserver: MutationObserver = null;		// watches the whole document, made at the first addEvent

/**
 * Sends "created" to the nodes that enter the document and "removed" to those that leave it,
 * their descendants included. A node that leaves it runs the cleanUp of its component before
 * its "removed".
 */
const observeMutation = (mutations: MutationRecord[], observer: MutationObserver): void => {

	// sorts the nodes of all the records: removed then added back is a move, added then
	// removed is nothing
	const added   = new Set<Node>( );
	const removed = new Set<Node>( );
	const moved   = new Set<Node>( );		// out of their place and back in the document in the same records

	for( const mutation of mutations ) {
		if( mutation.type == "childList" ) {
			mutation.addedNodes.forEach( n => {
				if( removed.has( n ) ) {
					removed.delete( n );
					moved.add( n );
				}
				else { 
					added.add( n ); 
				}
			} );

			mutation.removedNodes.forEach( n => {
				if( added.has( n ) ) { 
					added.delete( n ); 
				}
				else { 
					removed.add( n ); 
				}
			} );
		}
	}

	// sends the event only to a node that listens to it
	const sendEvent = ( node: Node, code: "created" | "removed" ) => {
		const store = event_handlers.get( node );
		if ( store && store[code] ) {
			node.dispatchEvent( new Event( code, {} ) );
		}
	}

	// a node and its descendants: "created" goes to the parent first, "removed" to the
	// children first
	const notify = ( node: Node, create: boolean ) => {

		// a node that was only moved was created before, as all that it holds,
		// even when it is moved into a node that is new
		if( create && moved.has( node ) ) {
			return;
		}

		if( create ) {
			sendEvent( node, "created" );
		}

		for( let c=node.firstChild; c; c=c.nextSibling ) {
			notify( c, create );
		}

		// out of the document: its component stops its timers and runs its cleanup functions
		if( !create ) {
			const core = (node as any)[COMPONENT];
			if( core && core.cleanUp ) {
				core.cleanUp();
			}

			sendEvent( node, "removed" );
		}
	}

	// only the nodes still in the document (added) or still out of it (removed) when this runs
	added.forEach( n => { if( n.isConnected ) {
		notify( n, true );
	} } );
	removed.forEach( n => { if( !n.isConnected ) {
		notify( n, false );
	} } );
}

// ### Size changes ############################################################

let sizeObserver: ResizeObserver = null;		// watches the nodes that listen to "resized", made at the first one

/**
 * Sends "resized" to each node that changed size, unless its offsetParent is null (not
 * displayed, or in position fixed).
 */
function observeSize(entries: ResizeObserverEntry[]) {
	entries.forEach((entry) => {
		let dom = entry.target as HTMLElement;
		if (dom.offsetParent !== null) {
			dom.dispatchEvent( new Event('resized') );
		}
	});
}

/**
 * The native listener of every node that has handlers: calls the handlers of the target, then
 * those of its ancestors up to the document (excluded), unless unbubbleEvents keeps the event
 * on its node. preventDefault( ) stops the walk; stopPropagation( ) does not.
 *
 * @param ev - The event received.
 */
export function dispatchEvent(ev: Event) {

	// 2: an event of x4, for its node only.
	// 1: stops at its node when the browser does not bubble it (focus, mouseenter...)
	const flag = (unbubbleEvents as any)[ev.type];
	const noup = flag===2 || ( flag===1 && !ev.bubbles );

	// from the target up: the handlers of each node, in the order they were added
	let target = ev.target as Node;

	while (target) {
		const store = event_handlers.get( target );
		if ( store ) {
			const callback = store[ev.type];
			if( callback ) {
				if( Array.isArray(callback) ) {
					// a handler that returns true stops those that follow it on this node.
					// true only: an arrow function returns what its expression does
					// (ev => this.show( ) returns this), and this must stop nothing
					callback.some( c => (c( ev ) as any)===true );
				}
				else {
					callback( ev );
				}

				// prevented, or kept on its node: the ancestors are not called
				if ( ev.defaultPrevented || noup) {
					break;
				}
			}
		}

		target = target.parentNode;

		// no need to go above
		if (target == document) {
			break;
		}
	}
}

/**
 * Adds a handler of an event to a node, after the ones it has. "created" and "removed" are sent
 * by a MutationObserver on the document, "resized" by a ResizeObserver on the node.
 *
 * @param node - The target DOM node.
 * @param name - The name of the event to listen for.
 * @param handler - The function to call when the event occurs.
 * @param prepend - Not read: the handler always goes after the others.
 */
export function addEvent( node: Node, name: string, handler: DOMEventHandler, prepend = false ) {

	// the observer of the document, made once, for created and removed
	if( !mutObserver ) {
		mutObserver = new MutationObserver( observeMutation )
		//document.documentElement exists even when document.body is not present
		mutObserver.observe( document.documentElement, {childList: true,subtree: true} );
	}

	// resized: the size observer, made once, watches the node. The element of a component that
	// listens to created or removed gets the class x4:mut, to resized x4:sze: a mark seen in
	// the inspector, no style of x4 reads it
	if( name=="removed" || name=="created" ) {
		const core = (node as any)[COMPONENT];
		if( core && core.addClass ) {
			core.addClass( "x4:mut")
		}
	}
	else if( name=="resized" ) {
		if (!sizeObserver) {
			sizeObserver = new ResizeObserver( observeSize );
		}

		const core = (node as any)[COMPONENT];
		if( core && core.addClass ) {
			core.addClass( "x4:sze")
		}

		sizeObserver.observe( node as Element );
	}

	// one native listener per node and event name: dispatchEvent calls the handlers stored here
	let store = event_handlers.get( node );
	if( !store ) {
		store = {}
		event_handlers.set( node, store );
	}

	if( !store[name] ) {
		store[name] = handler;
		node.addEventListener( name, dispatchEvent );
	}
	else {
		const entry = store[name];
		if( Array.isArray(entry) ) {
			entry.push( handler );
		}
		else {
			store[name] = [entry,handler];
		}
	}
}

/**
 * The DOM events a node can listen to, by name, with the type of their event; the events of x4
 * at the end.
 */
export interface GlobalDOMEvents {

	/**
	 * Fires when the user aborts the download.
	 * @param ev The event.
	 */
	abort?: (ev: UIEvent) => any;
	animationcancel?: (ev: AnimationEvent) => any;
	animationend?: (ev: AnimationEvent) => any;
	animationiteration?: (ev: AnimationEvent) => any;
	animationstart?: (ev: AnimationEvent) => any;
	auxclick?: (ev: MouseEvent) => any;

	/**
	 * Fires when the object loses the input focus.
	 * @param ev The focus event.
	 */
	blur?: (ev: FocusEvent) => any;
	cancel?: (ev: Event) => any;

	/**
	 * Occurs when playback is possible, but would require further buffering.
	 * @param ev The event.
	 */
	canplay?: (ev: Event) => any;
	canplaythrough?: (ev: Event) => any;
	/**
	 * Fires when the contents of the object or selection have changed.
	 * @param ev The event.
	 */
	change?: (ev: Event) => any;
	/**
	 * Fires when the user clicks the left mouse button on the object
	 * @param ev The mouse event.
	 */
	click?: (ev: MouseEvent) => any;
	close?: (ev: Event) => any;
	/**
	 * Fires when the user clicks the right mouse button in the client area, opening the context menu.
	 * @param ev The mouse event.
	 */
	contextmenu?: (ev: MouseEvent) => any;
	/**
	 * Fires when the user copies (the keys, or the menu of the browser).
	 * @param ev The clipboard event: see setEventClipboard.
	 */
	copy?: (ev: ClipboardEvent) => any;
	cuechange?: (ev: Event) => any;
	/**
	 * Fires when the user cuts.
	 * @param ev The clipboard event: see setEventClipboard.
	 */
	cut?: (ev: ClipboardEvent) => any;
	/**
	 * Fires when the user double-clicks the object.
	 * @param ev The mouse event.
	 */
	dblclick?: (ev: MouseEvent) => any;
	/**
	 * Fires on the source object continuously during a drag operation.
	 * @param ev The event.
	 */
	drag?: (ev: DragEvent) => any;
	/**
	 * Fires on the source object when the user releases the mouse at the close of a drag operation.
	 * @param ev The event.
	 */
	dragend?: (ev: DragEvent) => any;
	/**
	 * Fires on the target element when the user drags the object to a valid drop target.
	 * @param ev The drag event.
	 */
	dragenter?: (ev: DragEvent) => any;
	dragexit?: (ev: Event) => any;
	/**
	 * Fires on the target object when the user moves the mouse out of a valid drop target during a drag operation.
	 * @param ev The drag event.
	 */
	dragleave?: (ev: DragEvent) => any;
	/**
	 * Fires on the target element continuously while the user drags the object over a valid drop target.
	 * @param ev The event.
	 */
	dragover?: (ev: DragEvent) => any;
	/**
	 * Fires on the source object when the user starts to drag a text selection or selected object.
	 * @param ev The event.
	 */
	dragstart?: (ev: DragEvent) => any;
	drop?: (ev: DragEvent) => any;
	/**
	 * Occurs when the duration attribute is updated.
	 * @param ev The event.
	 */
	durationchange?: (ev: Event) => any;
	/**
	 * Occurs when the media element is reset to its initial state.
	 * @param ev The event.
	 */
	emptied?: (ev: Event) => any;
	/**
	 * Occurs when the end of playback is reached.
	 * @param ev The event
	 */
	ended?: (ev: Event) => any;
	/**
	 * Fires when an error occurs during object loading.
	 * @param ev The event.
	 */
	error?: OnErrorEventHandler;
	/**
	 * Fires when the object receives focus.
	 * @param ev The event.
	 */
	focusin?: (ev: FocusEvent) => any;
	focusout?: (ev: FocusEvent) => any;
	focus?: (ev: FocusEvent) => any;
	gotpointercapture?: (ev: PointerEvent) => any;
	input?: (ev: Event) => any;
	invalid?: (ev: Event) => any;
	/**
	 * Fires when the user presses a key.
	 * @param ev The keyboard event
	 */
	keydown?: (ev: KeyboardEvent) => any;
	/**
	 * Fires when the user presses an alphanumeric key.
	 * @param ev The event.
	 */
	keypress?: (ev: KeyboardEvent) => any;
	/**
	 * Fires when the user releases a key.
	 * @param ev The keyboard event
	 */
	keyup?: (ev: KeyboardEvent) => any;
	/**
	 * Fires immediately after the browser loads the object.
	 * @param ev The event.
	 */
	load?: (ev: Event) => any;
	/**
	 * Occurs when media data is loaded at the current playback position.
	 * @param ev The event.
	 */
	loadeddata?: (ev: Event) => any;
	/**
	 * Occurs when the duration and dimensions of the media have been determined.
	 * @param ev The event.
	 */
	loadedmetadata?: (ev: Event) => any;
	/**
	 * Occurs when the browser begins looking for media data.
	 * @param ev The event.
	 */
	loadstart?: (ev: Event) => any;
	lostpointercapture?: (ev: PointerEvent) => any;
	/**
	 * Fires when the user clicks the object with either mouse button.
	 * @param ev The mouse event.
	 */
	mousedown?: (ev: MouseEvent) => any;
	mouseenter?: (ev: MouseEvent) => any;
	mouseleave?: (ev: MouseEvent) => any;
	/**
	 * Fires when the user moves the mouse over the object.
	 * @param ev The mouse event.
	 */
	mousemove?: (ev: MouseEvent) => any;
	/**
	 * Fires when the user moves the mouse pointer outside the boundaries of the object.
	 * @param ev The mouse event.
	 */
	mouseout?: (ev: MouseEvent) => any;
	/**
	 * Fires when the user moves the mouse pointer into the object.
	 * @param ev The mouse event.
	 */
	mouseover?: (ev: MouseEvent) => any;
	/**
	 * Fires when the user releases a mouse button while the mouse is over the object.
	 * @param ev The mouse event.
	 */
	mouseup?: (ev: MouseEvent) => any;
	/**
	 * Occurs when playback is paused.
	 * @param ev The event.
	 */
	pause?: (ev: Event) => any;
	/**
	 * Fires when the user pastes.
	 * @param ev The clipboard event: see getEventClipboard.
	 */
	paste?: (ev: ClipboardEvent) => any;
	/**
	 * Occurs when the play method is requested.
	 * @param ev The event.
	 */
	play?: (ev: Event) => any;
	/**
	 * Occurs when the audio or video has started playing.
	 * @param ev The event.
	 */
	playing?: (ev: Event) => any;
	pointercancel?: (ev: PointerEvent) => any;
	pointerdown?: (ev: PointerEvent) => any;
	pointerenter?: (ev: PointerEvent) => any;
	pointerleave?: (ev: PointerEvent) => any;
	pointermove?: (ev: PointerEvent) => any;
	pointerout?: (ev: PointerEvent) => any;
	pointerover?: (ev: PointerEvent) => any;
	pointerup?: (ev: PointerEvent) => any;
	/**
	 * Occurs to indicate progress while downloading media data.
	 * @param ev The event.
	 */
	progress?: (ev: ProgressEvent) => any;
	/**
	 * Occurs when the playback rate is increased or decreased.
	 * @param ev The event.
	 */
	ratechange?: (ev: Event) => any;
	/**
	 * Fires when the user resets a form.
	 * @param ev The event.
	 */
	reset?: (ev: Event) => any;
	// no resize: left out to avoid errors with the size event of x4 (resized)

	/**
	 * Fires when the user repositions the scroll box in the scroll bar on the object.
	 * @param ev The event.
	 */
	scroll?: (ev: Event) => any;
	securitypolicyviolation?: (ev: SecurityPolicyViolationEvent) => any;
	/**
	 * Occurs when the seek operation ends.
	 * @param ev The event.
	 */
	seeked?: (ev: Event) => any;
	/**
	 * Occurs when the current playback position is moved.
	 * @param ev The event.
	 */
	seeking?: (ev: Event) => any;
	/**
	 * Fires when the current selection changes.
	 * @param ev The event.
	 */
	select?: (ev: Event) => any;
	selectionchange?: (ev: Event) => any;
	selectstart?: (ev: Event) => any;
	/**
	 * Occurs when the download has stopped.
	 * @param ev The event.
	 */
	stalled?: (ev: Event) => any;
	submit?: (ev: Event) => any;

	/**
	 * Occurs if the load operation has been intentionally halted.
	 * @param ev The event.
	 */
	suspend?: (ev: Event) => any;

	/**
	 * Occurs to indicate the current playback position.
	 * @param ev The event.
	 */
	timeupdate?: (ev: Event) => any;
	toggle?: (ev: Event) => any;
	touchcancel?: (ev: TouchEvent) => any;
	touchend?: (ev: TouchEvent) => any;
	touchmove?: (ev: TouchEvent) => any;
	touchstart?: (ev: TouchEvent) => any;
	transitioncancel?: (ev: TransitionEvent) => any;
	transitionend?: (ev: TransitionEvent) => any;
	transitionrun?: (ev: TransitionEvent) => any;
	transitionstart?: (ev: TransitionEvent) => any;

	/**
	 * Occurs when the volume is changed, or playback is muted or unmuted.
	 * @param ev The event.
	 */
	volumechange?: (ev: Event) => any;

	/**
	 * Occurs when playback stops because the next frame of a video resource is not available.
	 * @param ev The event.
	 */
	waiting?: (ev: Event) => any;
	wheel?: (ev: WheelEvent) => any;

	// the events of x4, for their node only

	resized?: (ev: Event) => void;			// its size changed, while it has an offsetParent
	created?: ( ev: Event ) => void;		// it entered the document (not after a move)
	removed?: ( ev: Event ) => void;		// it left the document (not for a move)
}
