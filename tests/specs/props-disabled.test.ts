/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file props-disabled.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Component, the prop disabled: the component is disabled from its construction, in the document
 * or not; enabled before it enters the document, or taken out and put back, it stays enabled.
 * A Bargraph, whose enable( ) draws again: its lit segments in the disabled colour.
 * The state of a component is written "<isDisabled( )> <attribute disabled> <attribute inert>".
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Component } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		disabling: {
			stateOf: ( component: Component ) => string;	// isDisabled( ) and the two attributes, as a text
			settle: ( ) => Promise<void>;					// waits for the "created" of the mutation observer
			stage: HTMLElement;								// where the components are put in the document
		};
	}
}

/**
 * Puts on window what the tests use to read a state and to wait for the document.
 */
async function prepareHelpers( page: Page ) {
	await page.evaluate( ( ) => {
		// the mutation observer sends "created" after a task
		const settle = ( ) => {
			return new Promise<void>( resolve => setTimeout( resolve, 50 ) );
		};

		const stateOf = ( component: Component ) => {
			const disabled = component.dom.getAttribute( "disabled" );
			const inert = component.dom.getAttribute( "inert" );
			return `${component.isDisabled( )} ${disabled} ${inert}`;
		};

		window.disabling = { stateOf, settle, stage: document.getElementById( "stage" ) };
	} );
}

const tp = usePage( { setup: prepareHelpers } );

test( "a Button { disabled: true } not in the document: disabled", async ( ) => {
	const state = await tp.page.evaluate( ( ) => {
		const alone = new window.x4.Button( { label: "alone", disabled: true } );
		return window.disabling.stateOf( alone );
	} );

	assert.equal( state, "true true true" );
} );

test( "a Button { disabled: true } enabled before it enters the document: enabled in it", async ( ) => {
	const state = await tp.page.evaluate( async ( ) => {
		const { settle, stage, stateOf } = window.disabling;

		const before = new window.x4.Button( { label: "before", disabled: true } );
		before.enable( );
		stage.appendChild( before.dom );
		await settle( );

		return stateOf( before );
	} );

	assert.equal( state, "null null null" );
} );

test( "a Button { disabled: true } put in the document: disabled; enabled, taken out and put back: still enabled", async ( ) => {
	const states = await tp.page.evaluate( async ( ) => {
		const { settle, stage, stateOf } = window.disabling;

		const again = new window.x4.Button( { label: "again", disabled: true } );
		stage.appendChild( again.dom );
		await settle( );
		const inserted = stateOf( again );

		// the observer sees it leave, then come back
		again.enable( );
		again.dom.remove( );
		await settle( );
		stage.appendChild( again.dom );
		await settle( );

		return { inserted, again: stateOf( again ) };
	} );

	assert.deepEqual( states, { inserted: "true true true", again: "null null null" } );
} );

test( "a Bargraph { disabled: true }: disabled, its lit segments not drawn as an enabled one", async ( ) => {
	const found = await tp.page.evaluate( async ( ) => {
		const { Bargraph, HBox } = window.x4;
		const { settle, stateOf } = window.disabling;

		// 10 segments, 5 lit, disabled and not
		const off = new Bargraph( { min: 0, max: 10, value: 5, segments: 10, disabled: true, width: 200, height: 20 } );
		const on = new Bargraph( { min: 0, max: 10, value: 5, segments: 10, disabled: false, width: 200, height: 20 } );
		window.mount( new HBox( { content: [ off, on ] } ) );

		// in the document, then drawn at the next frames
		await settle( );
		await new Promise( resolve => requestAnimationFrame( ( ) => requestAnimationFrame( resolve ) ) );

		const pixelsOf = ( bargraph: typeof off ) => {
			return bargraph.dom.querySelector( "canvas" ).toDataURL( );
		};

		return { state: stateOf( off ), samePixels: pixelsOf( off ) == pixelsOf( on ) };
	} );

	assert.equal( found.state, "true true true" );
	assert.ok( !found.samePixels, "drawn as an enabled one" );
} );
