/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file icon.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentProps } from '../../core/component';

import "./icon.module.scss"

type solveCallback = (data:string)=>void;

/**
 * Loads svg files and keeps their text: each file is fetched once, even when asked again
 * while it loads.
 */
class SvgLoader {
	#cache: Map<string,string>;		// file → its svg text; null: the file was not found
	#waiters: Map<string,{ resolve: solveCallback, reject: ( e: any ) => void }[]>;	// file being fetched → the promises waiting for it

	/**
	 * Builds an empty loader.
	 */
	constructor( ) {
		this.#cache = new Map( );
		this.#waiters = new Map( );
	}

	/**
	 * Gives the svg text of a file, fetched once; rejects when the file is not found.
	 */
	async load( file: string ): Promise<string> {

		if( this.#cache.has(file) ) {
			// null: the file was not found, it is not asked again
			const svg = this.#cache.get( file );
			if( svg===null ) {
				return Promise.reject( new Error( `file not found: ${file}` ) );
			}

			return Promise.resolve( svg );
		}

		return new Promise( (resolve,reject) => {
			// already asked: the same answer
			if( this.#waiters.has(file) ) {
				this.#waiters.get(file).push( { resolve, reject } );
				return;
			}

			// first asker: fetches it, then answers every waiter
			this.#waiters.set( file, [{ resolve, reject }] );
			this.#load( file )
				.then( ( data: string ) => {
					this.#cache.set( file, data );
					this.#waiters.get( file ).forEach( w => w.resolve( data ) );
					this.#waiters.delete( file );
				})
				.catch( e => {
					// kept as not found: it is not asked again
					this.#cache.set( file, null );
					this.#waiters.get( file ).forEach( w => w.reject( e ) );
					this.#waiters.delete( file );
				} );
		});
	}

	/**
	 * Fetches the text of a file; throws when the answer is not ok.
	 */
	async #load( file: string ): Promise<string> {
		const res = await fetch( file );
		if( res.ok ) {
			return res.text( );
		}

		throw new Error( `file not found: ${file}` );
	}

}

/**
 * The svg loader shared by all icons.
 */
export const svgLoader = new SvgLoader( );

/**
 * Icon component properties.
 *
 * @property {string} [iconId] - Identifier or path of the icon to display.
 */
export interface IconProps extends ComponentProps {
	/**
	 * Identifier for the icon.
	 * Can be a URL, a CSS variable (prefixed with `var:`), or inline SVG data.
	 * `var:home` (or `var:--home`) is the variable --home set on <html> by the code:
	 * document.documentElement.style.setProperty( "--home", svg ).
	 * @example
	 * // Using a CSS variable
	 * { iconId: "var:home" }
	 * @example
	 * // Using an imported SVG
	 * import myicon from "./myicon.svg";
	 * { iconId: myicon }
	 */
	iconId?: string;
}

/**
 * A component for rendering icons.
 * Supports inline SVG, external SVG files, and CSS variables for icon paths.
 * The CSS class for this component is automatically generated as `x4icon`.
 */
export class Icon extends Component<IconProps> {
	static classPrefix = "x4";

	/**
	 * Builds the icon and shows props.iconId (none: the icon is empty).
	 *
	 * @example
	 * const icon = new Icon({ iconId: "var:check" });
	 */
	constructor( props: IconProps ) {
		super( props );

		this.setIcon( props.iconId );
	}

	/**
	 * Replaces the icon shown; an empty iconId leaves it empty (class `empty`).
	 * @param iconId - Identifier for the icon.
	 *                 If it starts with `var:`, the value is treated as a CSS variable name.
	 *                 If it is an svg data URL (`data:image/svg+xml,<svg...` or
	 *                 `data:image/svg+xml;base64,...`) or starts with `<svg`, the SVG is rendered directly.
	 *                 If it ends with `.svg`, the file is loaded asynchronously.
	 *                 Otherwise, it is treated as an image URL.
	 * @example
	 * // Using a CSS variable
	 * setIcon("var:home");
	 * @example
	 * // Using an imported SVG
	 * import myicon from "./myicon.svg";
	 * setIcon(myicon);
	 */
	setIcon( iconId: string ) {
		this.clearContent( );

		if( iconId ) {
			// a variable may name another variable: followed to its value
			if( iconId.startsWith('var:') ) {
				do {
					// "var:home" or "var:--home": the variable --home, set on <html>
					let name = iconId.substring( 4 );
					if( !name.startsWith( "--" ) ) {
						name = "--" + name;
					}

					iconId = document.documentElement.style.getPropertyValue( name );
				} while( iconId.startsWith('var:') );
			}

			// svg text goes in as is; a .svg file once loaded; anything else is an image url
			if( iconId.startsWith("data:image/svg+xml,<svg") ) {
				this.dom.insertAdjacentHTML('beforeend', iconId.substring(19) );
			}
			else if( iconId.startsWith("data:image/svg+xml;base64,") ) {
				this.dom.insertAdjacentHTML('beforeend', atob(iconId.substring(26)) );
			}
			else if( iconId.startsWith("<svg") ) {	// raw
				this.dom.insertAdjacentHTML('beforeend', iconId );
			}
			else if( iconId.endsWith(".svg") ) {
				svgLoader.load( iconId ).then( svg => {
					this.clearContent( );
					this.dom.insertAdjacentHTML('beforeend', svg );
				}).catch( _ => {
					// a missing file leaves the icon blank, silently
				} );
			}
			else {
				this.setContent( new Component( { tag: "img", attrs: { src: iconId } } ) );
			}

			this.removeClass( "empty" );
		}
		else {
			this.addClass( "empty" );
		}
	}
}
