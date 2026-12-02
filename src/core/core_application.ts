/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_application.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, componentFromDOM } from './component';
import { CoreElement } from './core_element';
import { CoreEvent, EventMap } from './core_events';
import { asap, getFocusableElements, ITabHandler } from './core_tools';
import { Shortcuts, ShortcutCallback, ShortcutOptions } from './core_shortcuts';
import { _setLocale, getCurrentLocale, getCurrentCurrency } from './core_i18n';

// marks a global message that came from the socket: it is not sent back to it
const socket_sent = Symbol( 'socket' );

export interface EvMessage extends CoreEvent {
	msg: string;		// the name of the message
	params: any;		// its data, whatever the sender gave
}

interface EvWindowResize extends CoreEvent {
	width: number;		// the inner width of the window, in px
	height: number;		// the inner height of the window, in px
}

export interface ApplicationEvents extends EventMap {
	global: EvMessage;
	message: EvMessage;
	resize: EvWindowResize;
}

// the one application, null until it is created (see Application.instance)
let main_app: Application = null;

// the class of a theme on <html>: x4theme-<name> (see Application.setTheme)
const THEME_PREFIX = "x4theme-";

/**
 * Provides information about the user's device and browser capabilities.
 */
class Process {

	/**
	 * The number of touch points the device takes at once; 0: no touch input.
	 */
	getMaxTouchPoints( ) {
		return navigator.maxTouchPoints;
	}
}

/**
 * The options of the application.
 */
interface AppProps {
	/** The CSS selector for the DOM element where the application's main view will be mounted (default: `'body'`). */
	mountPoint?: string;
}

/**
 * The main application class, acting as a singleton.
 * It manages the main view, environment variables, keyboard navigation,
 * and provides utilities for local storage and WebSocket communication.
 *
 * Only one instance is expected: a second one logs an assertion error (console.assert, no
 * exception) and takes the place of the first as `Application.instance( )`.
 */
export class Application<E extends ApplicationEvents = ApplicationEvents> extends CoreElement<E> {

	#env = new Map<string,any>( );		// the environment variables, by name (setEnv, getEnv)
	#mainview: Component;				// the main view, put in the element of the mount point
	#props: AppProps;					// the options given to the constructor
	#mounted = false;					// true: the main view is in the page

	#shortcuts = new Shortcuts( );		// the shortcuts of the whole application
	#active: { owner: Component, shortcuts: Shortcuts };	// the last component with shortcuts that had the focus, and its shortcuts

	/**
	 * Provides access to process-related information, such as touch capabilities.
	 */
	static readonly process = new Process( );

	/**
	 * Creates the application and keeps it as `Application.instance( )`; only one is expected.
	 */
	constructor( props: AppProps = {} ) {
		super( );

		// the one instance: a second one is only logged
		console.assert( main_app==null, "Application must be a singleton." );
		// eslint-disable-next-line @typescript-eslint/no-this-alias
		main_app = this;

		this.#props = props;

		// once the page is loaded, the main view goes in it if it is set and not there yet
		const loaded = ( ) => {
			this.#mount( this.#props.mountPoint )
		}

		if( document.readyState=='complete' ) {
			asap( loaded );
		}
		else {
			window.addEventListener( "load", loaded, { once: true } );
		}

		// a resize of the window is told by a resize event of the application
		const resize = ( ) => {
			this.fire( "resize", {
				width: window.innerWidth,
				height: window.innerHeight,
			} );
		}

		window.addEventListener('resize', resize, { passive: true });
	}

	/**
	 * Puts the main view in the element of mountPoint (a CSS selector), once; nothing while
	 * there is no main view or no such element.
	 */
	#mount( mountPoint = 'body' ) {
		if( !this.#mounted && this.#mainview ) {
			const ev = document.querySelector( mountPoint );
			if( ev ) {
				ev.appendChild( this.#mainview.dom );
				this.#mounted = true;
			}
		}
	}

	/**
	 * Sets the main view and puts it in the element of `mountPoint` (now, or when the page is
	 * loaded); sets up the keyboard (Tab, Enter, shortcuts).
	 * To be called once: a second view is not put in the page, and the keyboard is set up again.
	 */
	setMainView( view: Component ) {
		this.#mainview = view;
		this.#mount( this.#props.mountPoint );
		this.#setupKeyboard( );
	}

	/**
	 * Returns the application; null before it is created.
	 */
	static instance<P extends Application = Application>( ): P {
		return main_app as P;
	}

	/**
	 * Returns the main view; undefined before setMainView.
	 */
	getMainView( ) {
		return this.#mainview;
	}

	/**
	 * Sets an environment variable in the application's environment map.
	 */
	setEnv<T = any>( name: string, value: T ) {
		this.#env.set( name, value );
	}

	/**
	 * Retrieves an environment variable from the application's environment map.
	 * @param name - The name of the environment variable.
	 * @param def_value - An optional default value to return if the variable is not found.
	 * @returns The value of the environment variable, or `def_value` if it is not found or null.
	 */
	getEnv<T = any>( name: string, def_value?: T ) : T {
		return this.#env.get( name ) ?? def_value;
	}

	/**
	 * Fires a `global` message on the application; once setupSocketMessaging is connected, it is
	 * also sent on the socket.
	 */
	static fireGlobal( msg: string, params?: any ) {
		Application.instance().fire( "global", { msg, params } );
	}

	/**
	 * Selects the theme of the page: the class `x4theme-<name>` on `<html>`, in place
	 * of the one of the theme before.
	 * - `""`: the light theme of x4, the one by default: no class.
	 * - `"dark"`: the dark theme of x4, like the theme Dark Modern of VS Code
	 *   (`html.x4theme-dark` in themes.scss).
	 * - any other name: a theme of the application, defined in its own css under
	 *   `html.x4theme-<name>`, with the variables of themes.scss it changes.
	 * @param name - the name of the theme; "" for the light theme.
	 * @example
	 * Application.setTheme( "dark" );		// the dark theme of x4
	 * Application.setTheme( "pink" );		// html.x4theme-pink { --color-primary-a0: ...; } in the css of the application
	 * Application.setTheme( "" );			// back to the light theme
	 */
	static setTheme( name: string ) {
		const classes = document.documentElement.classList;

		// the class of the theme before goes, then the one of the new theme comes
		const current = Application.getTheme( );
		if( current ) {
			classes.remove( THEME_PREFIX + current );
		}

		if( name ) {
			classes.add( THEME_PREFIX + name );
		}
	}

	/**
	 * The name of the theme of the page, as setTheme got it: `""` for the light theme
	 * of x4, `"dark"` for its dark theme, or the name of a theme of the application.
	 */
	static getTheme( ): string {
		const classes = document.documentElement.classList;

		// the first class x4theme-<name> on <html> gives it
		for( let i = 0; i < classes.length; i++ ) {
			if( classes[i].startsWith( THEME_PREFIX ) ) {
				return classes[i].replace( THEME_PREFIX, "" );
			}
		}

		return "";
	}

	/**
	 * Forces the locale of the formats of numbers, amounts and dates (formatNumber, formatMoney,
	 * formatDate, formatDateTime), and the currency of the amounts. Without it, the locale is the one of the language (`_tr.global.locale`: "fr-FR"
	 * for fr, "en-US" for en...) and the currency "EUR".
	 * A field of type number is shown by the browser, in its own locale, whatever this one.
	 * @param locale - "fr-CH", "en-GB"...; null: the one of the language again
	 * @param currency - "CHF", "USD"...; not given: the currency does not change
	 * @example
	 * Application.setLocale( "fr-CH", "CHF" );
	 */
	static setLocale( locale: string, currency?: string ) {
		_setLocale( locale, currency );
	}

	/**
	 * The locale of the formats: the one forced by setLocale, else the one of the language.
	 */
	static getLocale( ): string {
		return getCurrentLocale( );
	}

	/**
	 * The currency of the amounts: "EUR" unless setLocale gave another.
	 */
	static getCurrency( ): string {
		return getCurrentCurrency( );
	}

	/**
	 * Listens to the keys of the document: Tab and Enter move the focus (focusNext); a key is then
	 * a shortcut of the last active view (focus on the body), else of the application.
	 */
	#setupKeyboard( ) {

		document.addEventListener( "keydown", (ev) => {
			// Enter in a text of several lines is a new line, not the next field
			const target = ev.target as HTMLElement;
			const multiline = target.tagName==="TEXTAREA" || target.isContentEditable;

			// Tab or Enter: forward, with Shift: back; the browser's move is kept unless focusNext
			// handled it
			if( ev.key=="Tab" || ( ev.key=="Enter" && !multiline ) ) {
				if( this.focusNext( !ev.shiftKey ) ) {
					ev.preventDefault( );
				}
			}

			// The focus is nowhere: the shortcuts of the view the user worked in last.
			// (when it is in a view, the view has seen the key before us)
			// (a view hidden, in a tab not shown: its shortcuts sleep)
			if( ev.target===document.body && this.#active?.owner.isVisible( ) && this.#active.shortcuts.handle( ev ) ) {
				return;
			}

			// else the shortcuts of the application, wherever the focus is
			this.#shortcuts.handle( ev );
		} );
	}

	/**
	 * Adds a keyboard shortcut to the whole application: it works wherever
	 * the focus is, even in a dialog. A key typed in a field is not a
	 * shortcut, unless `editable` is set.
	 *
	 * @param keys - "Mod+S", "F1"... or several of them. Mod is Ctrl, or Cmd on a Mac.
	 * @see Component.addShortcut for the shortcuts of a view
	 */
	addShortcut( keys: string | string[], callback: ShortcutCallback, options?: ShortcutOptions ) {
		this.#shortcuts.add( keys, callback, options );
	}

	/**
	 * @internal Keeps the last component with shortcuts that had the focus: its shortcuts work
	 * while the focus is on the body and the component is visible.
	 */
	setActiveShortcuts( owner: Component, shortcuts: Shortcuts ) {
		this.#active = { owner, shortcuts };
	}

	/**
	 * Moves the focus to the next or previous element: a parent with a tab handler (a dialog...)
	 * decides; else, in the outermost box, the focus goes round from the last element to the
	 * first and back. Otherwise the browser moves it.
	 * @param next - `true`: to the next element; `false`: to the previous one.
	 * @returns `true` when the focus is handled here (the key must not go to the browser).
	 */
	focusNext( next: boolean ) {
		let act = document.activeElement;
		let topmost: HTMLElement;

		// up from the focus: the first tab handler decides; the outermost box is kept
		while( act!=document.body ) {
			const comp = componentFromDOM(act);
			if( comp ) {
				const ifx = comp.queryInterface( "tab-handler") as ITabHandler;

				if( ifx ) {
					return ifx.focusNext( next );
				}

				if( act.classList.contains("x4box") ) {	// todo: that is too dirty
					topmost = act as HTMLElement;
				}
			}

			act = act.parentElement;
		}

		// in the outermost box: nothing to focus, the key is dropped
		if( topmost ) {
			const focusable = getFocusableElements( topmost );
			if( !focusable.length ) {
				return true;
			}
			else {
				// from one end to the other; between them the browser moves the focus
				const first = focusable[0];
				const last  = focusable[focusable.length - 1];

				let newf: HTMLElement;
				if (!next && document.activeElement === first) {
					newf = last as HTMLElement;
				}
				else if (next && document.activeElement === last) {
					newf = first as HTMLElement;
				}

				if( newf ) {
					newf.focus(); 
					return true;
				}
			}
		}

		return false;
	}

	/**
	 * Connects the application to a WebSocket (protocol "messaging"): the `global` messages fired
	 * on the application are sent on it while it is open, and the messages it receives are fired
	 * as `global` messages (not sent back). No reconnection.
	 * @param path - the address without its protocol ("host:port/path"); not given:
	 *   the host and port of the page, path `/ws`. The protocol follows the page: wss on https,
	 *   else ws.
	 * @param looseCallback - called when the socket closes after it was open.
	 */
	setupSocketMessaging( path?: string, looseCallback?: ( ) => void ) {

		const protocol = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
		const address = path ? protocol+path : `${protocol}${window.location.hostname}:${window.location.port}/ws`;

		let opened = 0;
		let msg_socket:WebSocket = null;

		// every global message of the application goes on the socket, except the ones that came
		// from it; the ones fired before it is open are lost

		this.on( 'global', ( e: EvMessage ) => {
			if( Object.prototype.hasOwnProperty.call( e, socket_sent) ) {
				return;
			}

			// send throws while the socket is connecting
			if( msg_socket && opened ) {
				msg_socket.send( JSON.stringify( {
					msg: e.msg,
					params: e.params,
				} ) );
			}
		});

		msg_socket = new WebSocket(address, 'messaging' );

		msg_socket.onopen = ( ) => {
			console.log( 'websocket opened' );
			opened = 1;
		}

		// a message received is fired as a global message, marked so it is not sent back;
		// the message "ping" is ignored
		msg_socket.onmessage = ( e ) => {
			if( e.data!='ping' ) {
				const message = JSON.parse(e.data);
				message[socket_sent] = true;
				this.fire( 'global', message );
			}
		}

		// socket lost: told only when it had been open
		msg_socket.onclose = ( ev ) => {
			console.log( 'websocket closed:', ev );
			msg_socket = null;

			if( opened ) {
				looseCallback?.( );
				opened = 0;
			}
		}
	}

	/**
	 * Retrieves a value from the browser's local storage.
	 * @param name - The key of the value to retrieve.
	 * @returns The stored value as a string, or `null` if not found.
	 */
	getStorage( name: string ) : string {
		return localStorage.getItem( name );
	}

	/**
	 * Retrieves and parses a JSON value from the browser's local storage.
	 * @param name - The key of the JSON value to retrieve.
	 * @returns The parsed JSON value; `null` if not found, `undefined` if parsing fails.
	 */
	getStorageJSON( name: string ) : any {
		try {
			return JSON.parse( localStorage.getItem( name ) );
		}
		catch( e ) {
			return undefined;
		}
	}

	/**
	 * Stores a string or number value in the browser's local storage.
	 * The value will be converted to a string before storage.
	 * @param name - The key under which to store the value.
	 * @param value - The value to store.
	 */
	setStorage( name: string, value: string | number ) {
		localStorage.setItem( name, value+'' );
	}

	/**
	 * Stores an object as a JSON string in the browser's local storage.
	 * @param name - The key under which to store the JSON value.
	 * @param value - The object to serialize and store.
	 */
	setStorageJSON( name: string, value: any ) {
		localStorage.setItem( name, JSON.stringify( value ) );
	}
}