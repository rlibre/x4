/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_element.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { EventMap, EventSource } from './core_events';

/**
 * A named timer of a CoreElement.
 */
interface TimerEntry {
	cb: Function;		// the callback given to setTimeout or setInterval
	id: number;			// the id of the native timer
	clear: Function;	// stops the native timer
}

/**
 * CoreElement
 *
 * A lightweight base class that provides three utilities commonly needed by UI
 * or domain objects:
 * 1) Named timers (wraps setTimeout / setInterval by name so they can be started, stopped,
 *    and cleared by string identifier),
 * 2) A typed eventing surface (lazy-initialised EventSource) for attaching, detaching and
 *    firing events, and
 * 3) A list of cleanup functions, run by cleanUp( ) with the timers stopped.
 *
 * The class is generic over an EventMap `E` which maps event name keys to the payload
 * type for that event. This enables compile-time type safety for listeners and fired events.
 *
 * Template parameters:
 * @template E - An {@link EventMap}-shaped type that maps event keys to the event payload types.
 *
 * Timer semantics:
 * - Timers are referenced by a string `name`. Each instance of CoreElement maintains its own
 *   map of timers.
 * - Starting a timer with a name that is already present will stop the previous timer first.
 * - setTimeout(name, ms, callback) creates a single-shot timer (uses global setTimeout).
 * - setInterval(name, ms, callback) creates a repeating timer (uses global setInterval).
 * - clearTimeout(name) and clearInterval(name) both stop and remove the timer with the given
 *   name (they are aliases for the same internal stop logic).
 * - clearTimeouts() will stop and remove all timers currently tracked by the instance.
 * - The underlying timer handles are encapsulated; callers only interact via the string name.
 *
 * Event semantics:
 * - Event support is provided via a lazily-initialised EventSource instance internal to the
 *   CoreElement. The EventSource is created on first use (first call to on()).
 * - on(name, listener) registers a listener for the given event name and returns a small
 *   subscription object exposing an off() method for convenience.
 * - off(name, listener) removes a previously-registered listener (no-op if there is no
 *   EventSource or listener).
 * - fire(name, ev) will dispatch the given payload to all listeners registered for that
 *   event name (no-op if there is no EventSource).
 * - Listener and event payload types are enforced by the generic `E`.
 *
 * Threading / reentrancy / error handling:
 * - Timer callbacks execute via the platform timer mechanisms (setTimeout/setInterval). Any
 *   exceptions thrown by callbacks will propagate according to the environment's timer
 *   semantics (typically uncaught unless handled by the callback).
 * - The class uses console.assert to validate non-null listeners on public attach/detach
 *   methods; callers should avoid passing undefined/null listeners.
 * Example:
 * ```ts
 * // Strongly-typed events
 * interface MyEvents { loaded: { ok: boolean }, tick: number }
 * class MyElement extends CoreElement<MyEvents> {}
 *
 * const el = new MyElement();
 * const sub = el.on("loaded", e => console.log(e.ok));
 * el.fire("loaded", { ok: true });
 * sub.off(); // convenience to remove listener
 *
 * // Timers
 * el.setInterval("poll", 1000, () => el.fire("tick", Date.now()));
 * el.clearInterval("poll");
 * ```
 */
export class CoreElement<E extends EventMap = EventMap> {

	#events: EventSource<E>;			// its listeners, made at the first on( )
	#timers: Map<string, TimerEntry>;	// its timers by name, made at the first one
	#cleanup: Function[];				// the functions run by cleanUp( ), made at the first addCleanup

	/**
	 * Starts a timer under a name, after stopping the one of that name.
	 */
	#_startTimer(name: string, ms: number, repeat: boolean, callback: () => void) {
		if (!this.#timers) {
			this.#timers = new Map();
		}
		else {
			this.#_stopTimer(name);
		}

		// the native timer refers to the element weakly, not to keep it alive
		const ref = new WeakRef(this);

		let tick: () => void;

		// an interval calls the callback stored in #timers, and stops once the element is gone
		if (repeat) {
			tick = () => {
				const self = ref.deref();
				if (!self) {
					clearInterval(id);
					return;
				}

				self.#timers.get(name)!.cb();
			};

			const id = setInterval( tick, ms );

			this.#timers.set(name, {
				cb: callback,
				id,
				clear( ) {
					clearInterval(id);
				}
			});
		}
		else {
			// a timeout calls its callback once, unless the element is gone
			tick = () => {
				const self = ref.deref();
				if (!self) {
					return;
				}

				// One-shot: remove the entry before firing so the map stays clean.
				self.#timers.delete(name);
				callback();
			};

			this.#timers.set(name, {
				cb: callback,
				id: setTimeout(tick, ms),
				clear() {
					clearTimeout(this.id);
				}
			});
		}
	}

	/**
	 * Stops the timer of that name and forgets it; nothing when there is none.
	 */
	#_stopTimer(name: string) {
		const entry = this.#timers?.get(name);
		if (entry) {
			entry.clear();
			this.#timers.delete(name);
		}
	}

	/**
	 * Sets a timeout that executes a callback function after a specified delay.
	 * A timer (timeout or interval) of the same name is stopped before the new one is set.
	 * @param name - A unique string identifier for this timeout.
	 * @param ms - The delay in milliseconds before the callback is executed.
	 * @param callback - The function to execute after the delay.
	 */
	setTimeout(name: string, ms: number, callback: () => void) {
		this.#_startTimer(name, ms, false, callback);
	}

	/**
	 * Clears a previously set timeout (an interval of that name too).
	 * @param name - The name of the timeout to clear.
	 * @see setTimeout
	 */
	clearTimeout(name: string) {
		this.#_stopTimer(name);
	}

	/**
	 * Sets an interval that repeatedly executes a callback function after a specified delay.
	 * A timer (timeout or interval) of the same name is stopped before the new one is set.
	 * @param name - A unique string identifier for this interval.
	 * @param ms - The delay in milliseconds between two calls.
	 * @param callback - The function to execute at each tick.
	 */
	setInterval(name: string, ms: number, callback: () => void) {
		this.#_startTimer(name, ms, true, callback);
	}

	/**
	 * Clears a previously set interval (a timeout of that name too).
	 * @param name - The name of the interval to clear.
	 * @see setInterval
	 */
	clearInterval(name: string) {
		this.#_stopTimer(name);
	}

	/**
	 * Clears all timeouts and intervals currently managed by this instance.
	 * This stops all scheduled callbacks and removes their references.
	 * @see setTimeout
	 */
	clearTimeouts() {
		if (!this.#timers) {
			return;
		}

		// clear() of an entry does not touch the map, so plain iteration is safe.
		for (const entry of this.#timers.values()) {
			entry.clear();
		}

		this.#timers.clear();
	}

	/**
	 * Adds a function to the ones cleanUp( ) runs once.
	 * @see cleanUp
	 */
	addCleanup( fn : Function ) {
		if( !this.#cleanup ) {
			this.#cleanup = [];
		}

		this.#cleanup.push( fn );
	}

	/**
	 * Stops all the timers, then runs the cleanup functions and empties their list. x4 calls it
	 * when the element of a component leaves the document.
	 */
	cleanUp( ) {
		this.clearTimeouts( );
		if( this.#cleanup ) {
			this.#cleanup.forEach( x => x() );
			this.#cleanup.length = 0;
		}
	}

	// ### EVENTS ###############################################################################

	/**
	 * Registers an event listener for a specific event name.
	 * The listener will be invoked when an event with the given name is fired.
	 * Returns an object with an `off()` method, which can be used to conveniently remove this specific listener.
	 * @param name - The name of the event to listen for.
	 * @param listener - The callback function to execute when the event is fired.
	 * @returns An object containing an `off()` method to unsubscribe the listener.
	 * @see fire
	 */
	on<K extends keyof E>(name: K, listener: (ev: E[K]) => void) {
		console.assert(listener !== undefined && listener !== null);

		if (!this.#events) {
			this.#events = new EventSource(this);
		}

		this.#events.addListener(name, listener);
		return {
			off: () => {
				this.#events.removeListener(name, listener);
			}
		}
	}

	/**
	 * Removes a previously registered event listener.
	 * If the listener was not found or no events were registered, this method does nothing.
	 * @param name - The name of the event from which to remove the listener.
	 * @param listener - The specific listener function to remove.
	 * @see on
	 * @see fire
	 */
	off<K extends keyof E>(name: K, listener: (ev: E[K]) => void) {
		console.assert(listener !== undefined && listener !== null);

		if (this.#events) {
			this.#events.removeListener(name, listener);
		}
	}

	/**
	 * Dispatches an event with a given name and payload to all registered listeners.
	 * If no listeners are registered for the event name, or if no EventSource has been initialized, this method does nothing.
	 * @param name - The name of the event to fire.
	 * @param ev - The payload (event object) to pass to the listeners.
	 * @see on
	 * @see off
	 */
	fire<K extends keyof E>(name: K, ev: E[K]) {
		if (this.#events) {
			this.#events.fire(name, ev);
		}
	}
}