/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_router.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { EvChange, EvError } from './component';
import { EventMap, EventSource } from './core_events';
import { escapeRegExp } from './core_tools';

// called when its route matches: the parameters decoded, and the path of the address
type RouteHandler = ( params: any, path: string ) => void;

interface Segment {
	/** The names of the parameters extracted from the route string (e.g., `['id']` for `'/detail/:id'`); null for a RegExp. */
	keys: string[];
	/** The regular expression used to match the route against a URL path. */
	pattern: RegExp;
}

interface Route {
	/** The names of the parameters extracted from the route string; null for a RegExp. */
	keys: string[];
	/** The regular expression used to match the route against a URL path. */
	pattern: RegExp;
	/** The function to call when this route matches the current URL. */
	handler: RouteHandler;
}

/**
 * Parses a route string or regular expression into a `Segment` object.
 * This function converts human-readable route patterns (e.g., `'/users/:id'`) into
 * a regular expression that can be used for matching URL paths, and extracts parameter names.
 *
 * A segment `*` takes the rest of the path, in the parameter `wild`; `:name` a parameter,
 * `:name?` an optional one. The case is ignored.
 *
 * @param str - The route pattern as a string (e.g., `'/users/:id'`) or a direct `RegExp` object, whose named groups give the parameters.
 * @param loose - If `true`, the pattern will match paths that start with the route but may have additional segments.
 *                If `false` (default), the pattern must match the entire path (a trailing `/` allowed).
 * @returns A `Segment` object containing the extracted keys and the compiled regular expression.
 */
export function parseRoute(str: string | RegExp, loose = false): Segment {

	// a RegExp is used as it is
	if (str instanceof RegExp) {
		return {
			keys: null,
			pattern: str
		};
	}

	// one piece of pattern per segment; the leading / gives an empty first segment
	const arr = str.split('/');

	let keys = [];
	let pattern = '';

	if( arr[0]=='' ) {
		arr.shift();
	}

	for (const tmp of arr) {
		const c = tmp[0];

		if (c === '*') {
			// *: the rest of the path
			keys.push('wild');
			pattern += '/(.*)';
		}
		else if (c === ':') {
			// :name, :name? optional, :name.ext followed by a fixed extension
			const o = tmp.indexOf('?', 1);
			const ext = tmp.indexOf('.', 1);

			keys.push(tmp.substring(1, o >= 0 ? o : ext >= 0 ? ext : tmp.length));
			pattern += o >= 0 && ext < 0 ? '(?:/([^/]+?))?' : '/([^/]+?)';
			if (ext >= 0) {
				pattern += (o >= 0 ? '?' : '') + escapeRegExp( tmp.substring(ext) );
			}
		}
		else {
			// a fixed segment: its characters are themselves (file.json, c++)
			pattern += '/' + escapeRegExp( tmp );
		}
	}

	// the whole path, or loose: its start, up to a /
	return {
		keys,
		pattern: new RegExp( `^${pattern}${loose ? '(?=$|/)' : '/?$'}`, 'i' )
	};
}

/**
 * Decodes a parameter of the url (%C3%A9: é); a malformed one (a lone %) is left as it is.
 */
function decode( s: string ) {
	if( s===undefined ) {
		return s;		// an optional parameter that is not there
	}

	try {
		return decodeURIComponent( s );
	}
	catch {
		return s;
	}
}

/**
 * Defines the events that the `Router` can emit.
 */
interface RouterEvents extends EventMap {
	/** Emitted when the route changes successfully. The `value` property contains the new URL path. */
	change: EvChange;
	/** Emitted when a route is not found (404 error). The `code` is 404 and `message` describes the error. */
	error: EvError;
}

/**
 * Micro router: a route is a path pattern and its handler; the route is in the hash of the
 * address (`#/detail/5`), or in its path. The back and forward buttons call the routes too.
 *
 * ```
 * const router = new Router( );
 *
 * router.get( "/detail/:id", ( params: any ) => {
 * 	this.showDetail( params.id );
 * } );
 *
 * router.get( "/:id", ( params: any ) => {
 * 	if( params.id=="0" ) {
 * 		router.navigate( '/home' );
 * 	}
 * } );
 *
 * router.on( "error", ( ) => {
 * 	router.navigate( '/home' );
 * } );
 *
 * router.init( );
 * ```
 */
export class Router extends EventSource< RouterEvents > {

	#routes: Route[];		// the routes, in the order of get: the first that matches is called
	#useHash: boolean;		// true: the route is in the hash of the address; false: in its path

	/**
	 * Creates a router with no route; useHash: the route is in the hash of the address
	 * (`#/detail/5`), else in its path.
	 */
	constructor( useHash = true ) {
		super( );

		this.#routes = [];
		this.#useHash = useHash;

		// back and forward: the route of the address is called, as navigate does
		window.addEventListener('popstate', (event) => {
			const url = this.#getLocation( );
			const found = this.#find(url);

			// no route: an error event
			if( !found ) {
				console.log( 'route not found: '+url );
				this.fire( "error", {code: 404, message: "route not found" } );
				return;
			}

			// else its handler, then change
			found.handler( found.params, url );

			this.fire( "change", { value: this.#getLocation() } );
		});
	}

	/**
	 * Adds a route, tried after the ones added before it.
	 * @param uri - A path pattern ("/detail/:id", see parseRoute) or a RegExp, whose named groups give the parameters.
	 * @param handler - called with the parameters, decoded, when the route matches.
	 */
	get(uri: string | RegExp, handler: RouteHandler ) {
		let { keys, pattern } = parseRoute(uri);
		this.#routes.push({ keys, pattern, handler });
	}

	/**
	 * Calls the route of the current address (error event when none matches); once the routes
	 * are added.
	 */
	init() {
		// the page is already in the history: replace its entry instead of adding one
		this.navigate( this.#getLocation(), true, true );
	}

	/**
	 * The route of the current address, starting with "/": its hash with useHash, else its path;
	 * encoded as in the address.
	 */
	#getLocation( ) {
		if( !this.#useHash ) {
			return document.location.pathname;
		}

		// "#home" and "#/home" are the same route
		return '/'+document.location.hash.substring(1).replace( /^\/+/, '' );
	}

	/**
	 * Goes to a route: updates the browser history, calls the handler of the first route that
	 * matches, then fires change with the new route.
	 * When no route matches: logged, an error event { code: 404, message: "route not found" },
	 * the history unchanged, and false returned.
	 * The handler gets (params, path): the params decoded, the path as the back button gives it
	 * ("/detail/5").
	 *
	 * @param uri - Target URI to navigate to. If it does not start with '/', a leading '/' will be added.
	 *                With useHash, the address gets it as its hash ('#detail/5').
	 * @param notify - false: the handler is not called (change is still fired).
	 * @param replace - Whether to replace the current history entry (true) or push a new one (false). Defaults to false.
	 * @returns true when a route matched.
	 *
	 * @example
	 * // Navigate to /dashboard and notify handlers (pushes new history entry)
	 * navigate('/dashboard');
	 *
	 * @example
	 * // Replace the current history entry without notifying handlers
	 * navigate('/login', false, true);
	 */
	navigate( uri: string, notify = true, replace = false ) {

		// the routes start with /
		if( !uri.startsWith('/') ) {
			uri = '/'+uri;
		}

		// no route: nothing changes
		const found = this.#find( uri );

		if( !found ) {
			console.log( 'route not found: '+uri );
			this.fire( "error", {code: 404, message: "route not found" } );
			return false;
		}

		// with useHash, only the hash of the address changes: "#detail/5"
		if( this.#useHash ) {
			while( uri.at(0)=='/' ) {
				uri = uri.substring( 1 );
			}
			
			uri = '#'+uri;
		}

		// a new entry in the history, or in place of the current one
		if( replace ) {
			window.history.replaceState({}, '', uri );
		}
		else {
			window.history.pushState({}, '', uri );
		}

		// the path as popstate gives it: "/detail/5", encoded as in the address
		if( notify ) {
			found.handler( found.params, this.#getLocation( ) );
		}

		this.fire( "change", { value: this.#getLocation() } );
		return true;
	}

	/**
	 * The first route that matches, in the order of get, and its parameters decoded; null when none.
	 */
	#find( url: string ): { params: Record<string,any>, handler: RouteHandler } {

		for (const tmp of this.#routes ) {
			const matches = tmp.pattern.exec( url );
			if( !matches ) {
				continue;
			}

			// the parameters by the keys of the route, or by the named groups of a RegExp
			const params: Record<string,any> = {};
			if( !tmp.keys ) {
				for (const k in matches.groups ) {
					params[k] = decode( matches.groups[k] );
				}
			}
			else {
				tmp.keys.forEach( ( k, j ) => {
					params[k] = decode( matches[j+1] );
				} );
			}

			return { params, handler: tmp.handler };
		}

		return null;
	}
}
