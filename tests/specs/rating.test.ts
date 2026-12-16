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
 * Rating: a click on a star, its value, and in a Form; a value always a whole count from 0 to
 * the steps, the steps at least 1.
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

/**
 * Calls setValue( v ) on the rating of the form: its state after.
 */
async function afterSetValue( v: number ) {
	await tp.page.evaluate( ( value ) => {
		window.ratingTest.rating.setValue( value );
	}, v );

	return readRating( );
}

/**
 * Calls setSteps( n ) on the rating of the form: its state after.
 */
async function afterSetSteps( n: number ) {
	await tp.page.evaluate( ( steps ) => {
		window.ratingTest.rating.setSteps( steps );
	}, n );

	return readRating( );
}

test( "setValue: the value kept from 0 to the steps, rounded, the stars lit by it, no event", async ( ) => {
	// the rating has 7 stars since setSteps( 7 )
	assert.deepEqual( await afterSetValue( 42 ), { value: 7, stars: 7, lit: 7, changes: [ ] } );
	assert.deepEqual( await afterSetValue( 2.5 ), { value: 3, stars: 7, lit: 3, changes: [ ] } );
	assert.deepEqual( await afterSetValue( -1 ), { value: 0, stars: 7, lit: 0, changes: [ ] } );
	assert.deepEqual( await afterSetValue( NaN ), { value: 0, stars: 7, lit: 0, changes: [ ] } );
} );

test( "a form that sets a text which is not a number: 0", async ( ) => {
	const note = await tp.page.evaluate( ( ) => {
		const form = window.ratingTest.form;
		form.setValues( { note: "abc" } );
		return form.getValues( ).note;
	} );

	assert.equal( note, 0 );
} );

test( "setSteps under the value: the value at most the new count", async ( ) => {
	await afterSetValue( 5 );
	assert.deepEqual( await afterSetSteps( 3 ), { value: 3, stars: 3, lit: 3, changes: [ ] } );
} );

test( "setSteps: rounded, at least 1, 5 for a count that is not finite", async ( ) => {
	assert.equal( ( await afterSetSteps( 2.6 ) ).stars, 3 );
	assert.equal( ( await afterSetSteps( 0 ) ).stars, 1 );
	assert.equal( ( await afterSetSteps( Infinity ) ).stars, 5 );
	assert.equal( ( await afterSetSteps( NaN ) ).stars, 5 );
} );

test( "the props: a value out of the steps and steps not finite fit as setValue and setSteps do", async ( ) => {
	const built = await tp.page.evaluate( ( ) => {
		const { Rating } = window.x4;
		const above = new Rating( { steps: 3, value: 42 } );
		const endless = new Rating( { steps: Infinity, value: 2 } );

		return {
			above: above.getValue( ),
			endlessStars: endless.dom.querySelectorAll( ".item" ).length,
			endlessValue: endless.getValue( ),
		};
	} );

	assert.deepEqual( built, { above: 3, endlessStars: 5, endlessValue: 2 } );
} );

// mounts a rating of its own, in place of the form: comes last
test( "the change given in its props is called by a click", async ( ) => {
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
