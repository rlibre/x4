/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|.2
 * 
 * @file core_state.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { CoreEvent, EventMap, EventSource } from './core_events.js';
import { getMemberValue, isPlainObject } from './core_tools.js';

type StateData = boolean | number | string | Date | unknown;
type State = Record<string, StateData>;

export interface EvStateChange extends CoreEvent {
	readonly path: string;		// the path changed, from the root: "user.name", "items[3]"
	readonly value: any;		// the new value; undefined when the member was deleted
}

export interface StateEvents extends EventMap {
	change: EvStateChange;		// a member of the state was set or deleted
}

/**
 * The state as returned by makeState: the data itself, plus the event API of its manager
 * (on, off, once, watch), whose signatures follow the ones of StateManager.
 */
export type StateProxy<T extends State> = T & Pick<StateManager<T>, "on" | "off" | "once" | "watch">;

/**
 * True for the values wrapped in a proxy when read: plain objects and arrays only (not null,
 * Date, RegExp, Map, Set, class instances...).
 */
function _is_proxyable( value: any ): boolean {
	return value !== null && typeof value === "object" && ( Array.isArray( value ) || isPlainObject( value ) );
}

/**
 * Appends the member prop of target to a dotted path; an index of an array is written in
 * brackets: "items[3].name", not "items.3.name".
 */
function _child_path( path: string, prop: string, target: any ): string {
	// an index of an array, in brackets
	if( Array.isArray( target ) && /^\d+$/.test( prop ) ) {
		return `${path}[${prop}]`;
	}

	// a member of an object: dotted, with no dot at the root
	return path ? `${path}.${prop}` : prop;
}

/**
 * True when path is watched itself or one of its descendants:
 *   _path_matches( "user",      "user" )        → true  (the value itself)
 *   _path_matches( "user.name", "user" )        → true  (descendant)
 *   _path_matches( "user.tags[2]", "user.tags") → true  (array element)
 *   _path_matches( "username",  "user" )        → false (another member)
 */
function _path_matches( path: string, watched: string ): boolean {
	if( !path.startsWith(watched) ) {
		return false;
	}

	// the same path
	if( path.length===watched.length ) {
		return true;
	}

	// a longer path is a descendant only when watched ends on a whole segment
	const c = path[watched.length];
	return c==='.' || c==='[';
}

// asked to a proxy of the state, it gives its raw object
const RAW = Symbol( "raw" );

/**
 * Keeps a state object and gives a proxy of it that fires `change` on every member set or
 * deleted, at any depth, with the path of the member.
 */
export class StateManager<T extends State> extends EventSource<StateEvents> {

	#state: T;							// the raw root object, a shallow copy of the initial state
	#proxy: StateProxy<T> | undefined;	// the proxy of the root, made by the first proxify

	// one proxy per raw object, kept so that state.user === state.user; per manager, so that an
	// object shared by two managers never gets the proxy of the other; an object read at another
	// path (moved in an array by shift, sort...) gets a new proxy for that path
	#cache = new WeakMap<object, { path: string, proxy: any }>( );	// raw object → its proxy and the path it was made for

	/**
	 * Keeps a shallow copy of initialState: its members are not copied.
	 */
	constructor( initialState: T ) {
		super( );
		this.#state = { ...initialState };
	}

	/**
	 * Returns the proxy of the state, made at the first call; the same one after.
	 */
	proxify( ): StateProxy<T> {

		if( !this.#proxy ) {
			// the event API on the raw root object, non-enumerable: invisible to for...in,
			// Object.keys and JSON.stringify, and served by the get trap as any member
			Object.defineProperties( this.#state, {
				on:   { value: this.on.bind( this ),   enumerable: false },
				off:  { value: this.off.bind( this ),  enumerable: false },
				once: { value: this.once.bind( this ), enumerable: false },
				watch: { value: this.watch.bind( this ), enumerable: false },
			});

			// the root is at the empty path
			this.#proxy = this.#mk_proxy( this.#state, "" );
		}

		return this.#proxy;
	}

	/**
	 * Returns the proxy of obj, read at path. Lazy: its objects and arrays are wrapped only when
	 * read, and never copied; obj stays the one source of the data.
	 */
	#mk_proxy( obj: any, path: string ): any {

		// the proxy already made for this object at this path
		const cached = this.#cache.get( obj );
		if( cached && cached.path===path ) {
			return cached.proxy;
		}

		const proxy = new Proxy( obj, {

			// reads a member: objects and arrays come wrapped, a missing member is logged
			get: ( target, prop, receiver ) => {

				// the raw object, for set
				if( prop === RAW ) {
					return target;
				}

				// symbols (Symbol.iterator, Symbol.toPrimitive, devtools inspection...): 
				// pass-through, never an error nor a wrap
				if( typeof prop === "symbol" ) {
					return Reflect.get( target, prop, receiver );
				}

				// a member really missing: 'in' walks the prototype chain, so array methods,
				// toString... are found; toJSON is asked by JSON.stringify to every object, a plain
				// one has none, and that is not an error
				if( !( prop in target ) ) {
					if( prop !== "toJSON" ) {
						console.error( `state error, unable to find ${_child_path(path,prop,target)}` );
					}

					return undefined;
				}

				const value = Reflect.get( target, prop, receiver );

				// wrap on demand, only what is actually read
				if( _is_proxyable( value ) ) {
					return this.#mk_proxy( value, _child_path( path, prop, target ) );
				}

				return value;
			},

			// writes a member and fires `change` when its value differs
			set: ( target, prop, value, receiver ) => {

				// shift, sort, reverse... read the elements through the proxy and write them
				// back: the raw object is stored, never a proxy
				if( value && value[RAW] ) {
					value = value[RAW];
				}

				// no event when the value does not change (no noise, no listener → set → listener
				// loop); read without the receiver: through the proxy, an object would be a proxy,
				// never the raw value
				if( Reflect.get( target, prop ) === value ) {
					return true;
				}

				Reflect.set( target, prop, value, receiver );

				// no readable path for a symbol: assign without firing
				if( typeof prop === "string" ) {
					this.fire( "change", { path: _child_path(path,prop,target), value } );
				}

				return true;
			},

			// deletes a member and fires `change` with an undefined value
			deleteProperty: ( target, prop ) => {

				// nothing to delete, no event
				if( !( prop in target ) ) {
					return true;
				}

				delete target[prop];

				// no readable path for a symbol: delete without firing
				if( typeof prop === "string" ) {
					this.fire( "change", { path: _child_path(path,prop,target), value: undefined } );
				}

				return true;
			}
		});

		// kept for the next reads of the object at this path; replaces one made at another path
		this.#cache.set( obj, { path, proxy } );
		return proxy;
	}

	/**
	 * Adds a listener; returns a handle whose off() removes it.
	 */
	on<K extends keyof StateEvents>( name: K, listener: ( ev: StateEvents[K] ) => void ) {
		this.addListener( name, listener );
		return {
			off: ( ) => this.removeListener( name, listener )
		}
	}

	/**
	 * Removes a listener added by on.
	 */
	off<K extends keyof StateEvents>( name: K, listener: ( ev: StateEvents[K] ) => void ) {
		this.removeListener( name, listener );
	}

	/**
	 * Adds a listener called once, at the next event, then removed; returns a handle whose off()
	 * removes it before.
	 */
	once<K extends keyof StateEvents>( name: K, listener: ( ev: StateEvents[K] ) => void ) {
		const handle = this.on( name, ( e ) => {
			handle.off( );
			listener( e );
		});
		return handle;
	}

	/**
	 * Calls cb on every change of path, of a descendant, or of an ancestor:
	 *   watch( "user", cb )  →  fires on user, user.name, user.tags[0], ...
	 * For an ancestor, the event keeps the path of the ancestor and its value is the new value
	 * read at path. Returns a handle whose off() stops the watch.
	 */
	watch( path: string, cb: ( ev: EvStateChange ) => void ) {
		return this.on( "change", e => {
			// the path itself or below it: the event as it is
			if( _path_matches( e.path, path ) ) {
				cb( e );
			}
			// an ancestor replaced or deleted: the new value of the watched path
			else if( _path_matches( path, e.path ) ) {
				const ee = { ...e };
				ee.value = getMemberValue(this.#proxy,path );
				cb( ee );
			}
		});
	}
}

/**
 * Makes a reactive state from initialState (shallow copy of the root):
 *
 * const state = makeState( { count: 0, items: [1,2,3] } );
 * state.on( "change", e => console.log( e.path, "=", e.value ) );
 * state.count++;         // "count = 1"
 * state.items.push( 4 ); // "items[3] = 4"
 */
export function makeState<T extends Record<keyof T, StateData>>( initialState: T ): StateProxy<T> {
	return new StateManager( initialState ).proxify( );
}
