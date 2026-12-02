/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_events.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { CoreElement } from './core_element';

/**
 * Represents a base event interface for the framework.
 * All custom events should implement this interface to ensure consistent behavior
 * regarding event propagation and default action prevention.
 */
export interface CoreEvent {
	readonly type?: string;			// type of the event 'click', 'change', ...
	readonly source?: CoreElement;	// object that fires the event
	readonly context?: any;			// contextual data, left to the user

	propagationStopped?: boolean;	// if true, do not propagate the event
	defaultPrevented?: boolean;		// if true, do not call default handler (if any)

	/**
	 * Stops the propagation of the event to further listeners.
	 * Subsequent listeners for the same event on the same EventSource will not be called.
	 */
	stopPropagation?(): void;		// stop the propagation

	/**
	 * Prevents the default action associated with the event.
	 * If a default handler exists, it will not be executed.
	 */
	preventDefault?(): void;		// prevent the default handler
}

/**
 * Default stopPropagation of a fired event: marks it as stopped.
 */
const stopPropagation = function ( this: CoreEvent ) {
	this.propagationStopped = true;
}

/**
 * Default preventDefault of a fired event: marks its default as prevented.
 */
const preventDefault = function ( this: CoreEvent ) {
	this.defaultPrevented = true;
}

/**
 * A generic interface for mapping event names to their corresponding event payload types.
 * An event source typed with such a map gets compile-time type safety
 * for its event listeners and fired events.
 *
 * @example
 * ```typescript
 * interface MyCustomEvents {
 *   'dataLoaded': { data: any, timestamp: number };
 *   'itemSelected': { itemId: string };
 * }
 * ```
 */
export interface EventMap {
}

/**
 * Defines the signature for an event callback function.
 * @template T - The specific type of `CoreEvent` that the callback handles.
 */
export type EventCallback<T extends CoreEvent = CoreEvent> = (event: T) => any;

/**
 * A base class for objects that can emit and listen to custom events.
 * It provides a typed eventing mechanism, allowing for the registration and removal of listeners,
 * and the firing of events with associated payloads.
 *
 * @template E - An `EventMap`-shaped type that defines the events supported by this source.
 */
export class EventSource<E extends EventMap = EventMap > {

	#source: unknown;							// reported as the source of the events it fires
	#registry: Map<string,EventCallback[]>;		// listeners by event name, in call order; created at the first add

	/**
	 * Creates an instance of EventSource.
	 * @param source - The object that will be reported as the `source` of events fired by this instance.
	 *                 If `null` or `undefined`, the `EventSource` instance itself will be the source.
	 */
	constructor(source: unknown = null) {
		this.#source = source ?? this;
	}

	/**
	 * Registers an event listener for a specific event name.
	 * @param name - The name of the event to listen for (must be a key in `E`).
	 * @param callback - The function to be called when the event is fired.
	 * @param capturing - If `true`, the listener will be added to the beginning of the listener list (capturing phase).
	 * A callback already registered for this name is not added twice.
	 * @returns a function that removes this listener.
	 */
	addListener<K extends keyof E>( name: K, callback: ( ev: E[K] ) => void, capturing = false ) {

		// the list of this event, created on its first listener
		if (!this.#registry) {
			this.#registry = new Map();
		}

		let listeners = this.#registry.get(name as string);
		if (!listeners) {
			listeners = [];
			this.#registry.set(name as string, listeners);
		}

		const cb = callback as EventCallback;

		// added once: first when capturing, last otherwise
		if (listeners.indexOf(cb) == -1) {
			if (capturing) {
				listeners.unshift(cb);
			}
			else {
				listeners.push(cb);
			}
		}

		// gives back its remover
		return ( ) => {
			this.removeListener( name, callback );
		}
	}

	/**
	 * Removes a previously registered event listener.
	 * @param name - The name of the event from which to remove the listener.
	 * @param callback - The specific callback function to remove. It must be the same function instance that was originally registered.
	 */
	removeListener<K extends keyof E>(name: K, callback: (ev: E[K]) => any) {

		// nothing registered for this name: nothing to do
		if (!this.#registry ) {
			return;
		}

		let listeners = this.#registry.get(name as string);
		if (!listeners) {
			return;
		}

		// a callback not registered is ignored
		const cb = callback as EventCallback;
		const idx = listeners.indexOf(cb);
		if (idx !== -1) {
			listeners.splice(idx, 1);
		}
	}

	/**
	 * Dispatches an event with a given name and payload to the registered listeners, in order,
	 * until one stops the propagation.
	 * A listener that throws: its error goes to console.error, the next listeners are
	 * called, and fire returns normally.
	 * @param name - The name of the event to fire (must be a key in `E`).
	 * @param evx - The event payload (event object) to pass to the listeners. It is changed in
	 * place: its missing source, type, preventDefault and stopPropagation are filled.
	 */
	fire<K extends keyof E>(name: K, evx: E[K]) {

		let listeners = this.#registry?.get(name as string);

		if (listeners && listeners.length) {
			// the payload gets what is missing: source, type and the two default methods
			let ev = evx as CoreEvent;
			if (!ev) {
				ev = {};
			}

			if (!ev.source) {
				// readonly in the type: written through any
				(ev as any).source = this.#source;
			}

			if (!ev.type) {
				// readonly in the type: written through any
				(ev as any).type = name;
			}

			if (!ev.preventDefault) {
				ev.preventDefault = preventDefault;
			}

			if (!ev.stopPropagation) {
				ev.stopPropagation = stopPropagation;
			}

			// a listener that throws stops neither the others nor the one that fires
			const call = ( listener: EventCallback ) => {
				try {
					listener( ev );
				}
				catch( e ) {
					console.error( e );
				}
			};

			// one listener: no copy of the list
			if (listeners.length == 1) {
				call( listeners[0] );
			}
			else {
				// the copy keeps the loop safe from listeners added or removed by a listener
				const temp = listeners.slice();

				for (let i = 0, n = temp.length; i < n; i++) {
					call( temp[i] );
					if (ev.propagationStopped) {
						break;
					}
				}
			}
		}
	}
}
