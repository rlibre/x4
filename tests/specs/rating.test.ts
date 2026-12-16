/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file rating.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Rating: a click on a star, its value, and in a Form.
 * The form holds #rating (name "note", value 1, steps not given: 5), whose events "change" are
 * kept. The tests follow each other on the same rating; the last one mounts its own.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Form, Rating } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		ratingTest: {
			rating: Rating;			// the rating of the form
			form: Form;				// its form
			changes: number[];		// the values of its events "change", not read yet
		};
	}
}

/**
 * Puts on the stage the form and its rating.
 */
async function mountRating( page: Page ) {
	await page.evaluate( ( ) => {
		const { Form, Rating } = window.x4;
		const changes: number[] = [];

		// the events listened by on( ): the change of the props is the subject of the last test
		const rating = new Rating( { id: "rating", name: "note", value: 1 } );
		rating.on( "change", ( ev ) => {
			changes.push( ev.value as number );
		} );

		const form = new Form( { flex: false, content: rating } );

		window.mount( form );
		window.ratingTest = { rating, form, changes };
	} );
}

const tp = usePage( { setup: mountRating } );

/**
 * The value of the rating, its stars, those lit, and the events since the last read.
 */
async function readRating( ) {
	return tp.page.evaluate( ( ) => {
		const { rating, changes } = window.ratingTest;

		return {
			value: rating.getValue( ),
			stars: document.querySelectorAll( "#rating .item" ).length,
			lit: document.querySelectorAll( "#rating .item.checked" ).length,
			changes: changes.splice( 0 ),
		};
	} );
}

/**
 * Clicks the svg of a star (from 0): what the user hits.
 */
async function clickStar( index: number ) {
	const star = tp.page.locator( "#rating .item" ).nth( index );
	await star.locator( "svg" ).click( );
}

test( "steps not given: 5 stars; value 1: one lit", async ( ) => {
	const state = await readRating( );
	assert.deepEqual( state, { value: 1, stars: 5, lit: 1, changes: [ ] } );
} );

test( "a click on the 3rd star: value 3, three lit, one event", async ( ) => {
	await clickStar( 2 );

	const state = await readRating( );
	assert.deepEqual( state, { value: 3, stars: 5, lit: 3, changes: [ 3 ] } );
} );

test( "the star of the value clicked again: 0, none lit, one event", async ( ) => {
	await clickStar( 2 );

	const state = await readRating( );
	assert.deepEqual( state, { value: 0, stars: 5, lit: 0, changes: [ 0 ] } );
} );

test( "after setSteps( 7 ), a click gives one event, not two", async ( ) => {
	await tp.page.evaluate( ( ) => window.ratingTest.rating.setSteps( 7 ) );
	await tp.page.waitForSelector( "#rating .item:nth-child(7) svg" );
	await clickStar( 4 );

	const state = await readRating( );
	assert.deepEqual( state, { value: 5, stars: 7, lit: 5, changes: [ 5 ] } );
} );

test( "form.setValues lights the stars, getValues gives a number", async ( ) => {
	const form = await tp.page.evaluate( ( ) => {
		const form = window.ratingTest.form;
		form.setValues( { note: 2 } );

		return {
			lit: document.querySelectorAll( "#rating .item.checked" ).length,
			note: form.getValues( ).note,
		};
	} );

	assert.deepEqual( form, { lit: 2, note: 2 } );
} );

// mounts a rating of its own, in place of the form: comes last
test( "the change given in its props is called by a click", { todo: "Rating does not map props.change (no mapPropEvents), seen on 2026-12-16" }, async ( ) => {
	await tp.page.evaluate( ( ) => {
		const { Rating } = window.x4;
		const changes = window.ratingTest.changes;

		const rating = new Rating( {
			id: "rating", value: 1,
			change: ( ev ) => {
				changes.push( ev.value as number );
			},
		} );

		window.mount( rating );
		window.ratingTest.rating = rating;
	} );

	await clickStar( 2 );

	const state = await readRating( );
	assert.deepEqual( state.changes, [ 3 ] );
} );
