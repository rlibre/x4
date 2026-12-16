/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file component-attributes.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Component.setAttribute, and setAttributes, attrs and setAria that go through it: false takes
 * off a boolean attribute and writes "false" for the attributes whose value is the word "true" or
 * "false" (draggable, spellcheck, contenteditable, every aria-*); null takes off any attribute.
 * Nothing is mounted.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

test( "an Image with draggable false (its default) cannot be dragged", async ( ) => {
	const img = await tp.page.evaluate( ( ) => {
		// an image of its own, which loads without a file
		const image = new window.x4.Image( { src: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>" } );
		const el = image.dom.querySelector( "img" );
		return { attribute: el.getAttribute( "draggable" ), draggable: el.draggable };
	} );

	assert.deepEqual( img, { attribute: "false", draggable: false } );
} );

test( "an Input with spellcheck false is not checked", async ( ) => {
	const input = await tp.page.evaluate( ( ) => {
		const el = new window.x4.Input( { type: "text", spellcheck: false } ).dom as HTMLInputElement;
		return { attribute: el.getAttribute( "spellcheck" ), spellcheck: el.spellcheck };
	} );

	assert.deepEqual( input, { attribute: "false", spellcheck: false } );
} );

test( "false on contenteditable and on an aria-* attribute writes \"false\", by attrs and by setAria", async ( ) => {
	const attributes = await tp.page.evaluate( ( ) => {
		const { Component } = window.x4;
		const byAttrs = new Component( { attrs: { contenteditable: false, "aria-expanded": false } } );
		const byAria = new Component( { } );
		byAria.setAria( "aria-checked", false );

		return {
			contenteditable: byAttrs.dom.getAttribute( "contenteditable" ),
			expanded: byAttrs.dom.getAttribute( "aria-expanded" ),
			checked: byAria.dom.getAttribute( "aria-checked" ),
		};
	} );

	assert.deepEqual( attributes, { contenteditable: "false", expanded: "false", checked: "false" } );
} );

test( "false takes off a boolean attribute; true writes \"true\"", async ( ) => {
	const attributes = await tp.page.evaluate( ( ) => {
		const { Component } = window.x4;
		const c = new Component( { } );

		c.setAttribute( "required", true );
		const required = c.dom.getAttribute( "required" );

		c.setAttribute( "required", false );
		c.setAttributes( { hidden: false } );

		return {
			required,
			afterFalse: c.dom.hasAttribute( "required" ),
			hidden: c.dom.hasAttribute( "hidden" ),
		};
	} );

	assert.deepEqual( attributes, { required: "true", afterFalse: false, hidden: false } );
} );

test( "null and undefined take off any attribute, the ones that take \"false\" too", async ( ) => {
	const present = await tp.page.evaluate( ( ) => {
		const { Component } = window.x4;
		const c = new Component( { attrs: { draggable: false, "aria-hidden": false, title: "a title" } } );

		c.setAttribute( "draggable", null );
		c.setAria( "aria-hidden", undefined );
		c.setAttribute( "title", null );

		return [ "draggable", "aria-hidden", "title" ].filter( name => c.dom.hasAttribute( name ) );
	} );

	assert.deepEqual( present, [ ] );
} );
