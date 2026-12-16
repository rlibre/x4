/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file classns.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The prefix of the css classes, static classPrefix: every component of x4 declares its own
 * "x4"; a class of an application without one gets its name with no prefix, one with
 * classPrefix "my" gets "my" before its name.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

/**
 * Asserts that the list of classes holds each of names.
 */
function assertClasses( classes: string, names: string[] ) {
	const list = classes.split( " " );
	for( const name of names ) {
		assert.ok( list.includes( name ), `${name} not in "${classes}"` );
	}
}

test( "every component exported by x4 declares its own classPrefix \"x4\"", async ( ) => {
	const found = await tp.page.evaluate( ( ) => {
		const x4 = window.x4;
		const Component = x4.Component;

		// the exports that are Component or a class derived from it
		const entries = Object.entries( x4 );
		const components = entries.filter( ( [ , value ] ) => {
			const isClass = typeof value === "function";
			return isClass && ( value === Component || value.prototype instanceof Component );
		} );

		// those whose classPrefix is inherited, or not "x4"
		const missing = components.filter( ( [ , value ] ) => {
			const isOwn = Object.prototype.hasOwnProperty.call( value, "classPrefix" );
			return !isOwn || ( value as typeof Component ).classPrefix !== "x4";
		} );

		return { count: components.length, missing: missing.map( ( [ name ] ) => name ) };
	} );

	// more than 50 components: the filter found them
	assert.ok( found.count > 50, `${found.count} components` );
	assert.deepEqual( found.missing, [] );
} );

test( "a Button: x4button x4", async ( ) => {
	const classes = await tp.page.evaluate( ( ) => {
		return new window.x4.Button( { label: "a" } ).dom.className;
	} );

	assertClasses( classes, [ "x4button", "x4" ] );
} );

test( "a Chart: x4chart x4svgcomponent x4", async ( ) => {
	// an svg: its className is not a string, its attribute is
	const classes = await tp.page.evaluate( ( ) => {
		return new window.x4.Chart( { series: [] } ).dom.getAttribute( "class" );
	} );

	assertClasses( classes, [ "x4chart", "x4svgcomponent", "x4" ] );
} );

test( "a class of an application without classPrefix: its name with no prefix", async ( ) => {
	const classes = await tp.page.evaluate( ( ) => {
		/**
		 * A button of the application.
		 */
		class MyButton extends window.x4.Button {
		}

		return new MyButton( { label: "b" } ).dom.className;
	} );

	assertClasses( classes, [ "mybutton", "x4button", "x4" ] );
} );

test( "a class of an application with classPrefix \"my\": my before its name", async ( ) => {
	const classes = await tp.page.evaluate( ( ) => {
		/**
		 * A button of the application, with its own prefix.
		 */
		class PrefixedButton extends window.x4.Button {
			static classPrefix = "my";
		}

		return new PrefixedButton( { label: "c" } ).dom.className;
	} );

	assertClasses( classes, [ "myprefixedbutton", "x4button", "x4" ] );
} );
