/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file jsx.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Component.createElement, the JSX factory of Component, called as compiled JSX calls it: a
 * callback in place of a class (an arrow function or a plain one) gives what it returns, the
 * children in attrs.content; a class a new instance, a tag a plain Component on it, the
 * children as their content.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Component } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		jsxMade: ( clsOrTag: Parameters<typeof Component.createElement>[0], attrs: any, childCount: number ) => string;	// what createElement gives, as a text; attrs any, as createElement takes them
	}
}

/**
 * Puts on window the function that calls createElement and tells what it gave.
 */
async function prepareFactory( page: Page ) {
	await page.evaluate( ( ) => {
		const { Component, Label } = window.x4;

		// "Label <text>" for a Label, "<tag> <children>" for another component, the error when
		// it throws; childCount plain components as children
		window.jsxMade = ( clsOrTag, attrs, childCount ) => {
			const children = [];
			for( let i = 0; i < childCount; i++ ) {
				children.push( new Component( { } ) );
			}

			try {
				const made = Component.createElement( clsOrTag, attrs, ...children );
				if( made instanceof Label ) {
					return "Label " + made.dom.textContent;
				}

				// a fragment is not built by these tests: one component
				const component = made as Component;
				const tag = component.dom.tagName.toLowerCase( );
				return tag + " " + component.dom.children.length;
			}
			catch( e ) {
				return `${e.constructor.name}: ${e.message}`;
			}
		};
	} );
}

const tp = usePage( { setup: prepareFactory } );

test( "an arrow function: the Label it returns", async ( ) => {
	const made = await tp.page.evaluate( ( ) => {
		const { Label } = window.x4;
		return window.jsxMade( ( attrs ) => new Label( { text: attrs.text } ), { text: "hi" }, 0 );
	} );

	assert.equal( made, "Label hi" );
} );

test( "a plain function: the Label it returns", async ( ) => {
	const made = await tp.page.evaluate( ( ) => {
		const { Label } = window.x4;

		/**
		 * A callback with a prototype, unlike an arrow function.
		 */
		function makeLabel( attrs: Record<string, string> ) {
			return new Label( { text: attrs.text } );
		}

		return window.jsxMade( makeLabel, { text: "hi" }, 0 );
	} );

	assert.equal( made, "Label hi" );
} );

test( "a callback gets the children in attrs.content", async ( ) => {
	const made = await tp.page.evaluate( ( ) => {
		const { Label } = window.x4;
		return window.jsxMade( ( attrs ) => new Label( { text: String( attrs.content.length ) } ), { }, 2 );
	} );

	assert.equal( made, "Label 2" );
} );

test( "a class: a new instance, the children as its content", async ( ) => {
	const made = await tp.page.evaluate( ( ) => {
		return window.jsxMade( window.x4.Component, { tag: "section" }, 2 );
	} );

	assert.equal( made, "section 2" );
} );

test( "a tag: a plain Component on it, the children as its content", async ( ) => {
	const made = await tp.page.evaluate( ( ) => window.jsxMade( "ul", null, 2 ) );
	assert.equal( made, "ul 2" );
} );
