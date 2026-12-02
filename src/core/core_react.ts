/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|.2
 * 
 * @file core_react.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2025 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 *
 * JSX in .tsx files:
 *
 * 1. in tsconfig.json (esbuild reads it too):
 * 		"compilerOptions": {
 * 			"jsx": "react",
 * 			"jsxFactory": "x4_react.create_element"
 * 		},
 * 		"files": [ "node_modules/x4js/src/x4tsx.d.ts" ]	// the JSX types of x4 (ref)
 *
 * 2. in each .tsx file, the factory imported:
 * 		import { Label, VBox, x4_react } from "x4js";
 * 		const box = <VBox><Label text="Hello" /></VBox>;
 *
 */

import { Component } from './component';
import { Constructor, isString } from './core_tools';

/**
 * The JSX factory of x4: a JSX element becomes a Component.
 */
export class x4_react {

	/**
	 * Builds the Component of a JSX element: an html tag name gives a plain Component on that
	 * tag, a Component class a new instance of it; a ref [box, "name"] stores it in box.refs.name.
	 */
	static create_element( tag: string, props: any, ...content: any[] ): Component;
	/**
	 * Same, for a tag name or a Component class.
	 */
	static create_element<X extends Component>( tag: string | Constructor<X>, props: X["props"], ...children: any[] ) {

		// ref is a JSX-only attribute: never passed to the component
		const { ref, ...attrs } = ( props ?? {} ) as any;

		// flatten {items.map(...)} and drop null / false from conditional children
		const content = children.flat( Infinity )
								.filter( c => c !== null && c !== undefined && c !== false );

		let el: Component;

		// a tag name: a plain Component on that html tag; an "on..." attribute that names
		// an event of window is a listener, any other an attribute
		if( isString( tag ) ) {
			el = new Component( { tag } );

			Object.entries( attrs )
				.forEach( ( [name, value]: [string, any] ) => {
					if( name.startsWith( 'on' ) && name.toLowerCase( ) in window ) {
						el.dom.addEventListener( name.toLowerCase( ).substring( 2 ), value );
					}
					else {
						el.setAttribute( name, value );
					}
				});

			if( content.length ) {
				el.setContent( content );
			}
		}

		// a Component class: a new instance, the children as its content
		else {
			// same path as object construction: <X a={1}>{kids}</X> === new X({ a: 1, content: kids })
			el = new tag( content.length ? { ...attrs, content } : attrs );
		}

		// ref={[owner, "name"]} stores the element in owner.refs.name
		if( ref ) {
			const [owner, name] = ref;

			// the owner must be a Box: only Box has refs
			if( !owner?.refs || typeof name !== "string" ) {
				console.error( "invalid JSX ref, expected [ownerBox, \"name\"]:", ref );
			}
			else {
				owner.refs[name] = el;
			}
		}

		return el;
	}
}