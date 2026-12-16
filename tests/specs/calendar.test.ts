/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file calendar.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Calendar: its week numbers, a month further from the 31, the bounds (the buttons, a click on
 * a day, the menu of the months, setDate), and its date not shared with the caller.
 * #calendar: 31 January 2026, minDate 10 January, maxDate 15 April 2026; the days of its
 * events "change" are kept. The tests follow each other on the same calendar.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Calendar } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		calendarTest: {
			calendar: Calendar;		// #calendar
			changes: string[];		// the days of its events "change", as y-m-d, not read yet
			given: Date;			// a date given to setDate by a test
		};
	}
}

/**
 * Puts #calendar on the stage.
 */
async function mountCalendar( page: Page ) {
	await page.evaluate( ( ) => {
		const { Calendar } = window.x4;
		const changes: string[] = [];

		const calendar = new Calendar( {
			id: "calendar",
			date: new Date( 2026, 0, 31 ),
			minDate: new Date( 2026, 0, 10 ),
			maxDate: new Date( 2026, 3, 15 ),
			style: { height: "240px", flexShrink: 0 },
			change: ( ev ) => {
				const day = ev.value as Date;
				changes.push( `${day.getFullYear( )}-${day.getMonth( ) + 1}-${day.getDate( )}` );
			},
		} );

		window.mount( calendar );
		window.calendarTest = { calendar, changes, given: null };
	} );
}

const tp = usePage( { setup: mountCalendar, viewport: { width: 1000, height: 900 } } );

/**
 * The date of the calendar, as y-m-d (the month from 1).
 */
async function calendarDate( ) {
	return tp.page.evaluate( ( ) => {
		const date = window.calendarTest.calendar.getDate( );
		return `${date.getFullYear( )}-${date.getMonth( ) + 1}-${date.getDate( )}`;
	} );
}

/**
 * The events "change" since the last read.
 */
async function takeChanges( ) {
	return tp.page.evaluate( ( ) => window.calendarTest.changes.splice( 0 ) );
}

/**
 * Clicks a button of the header (0: ◀, 1: today, 2: ▶) some times.
 */
async function clickHeader( index: number, times: number ) {
	const button = tp.page.locator( "#calendar .month-sel .x4button" ).nth( index );
	for( let i = 0; i < times; i++ ) {
		await button.click( );
	}
}

/**
 * Clicks a day of the month shown (not a day of the month before or after).
 */
async function clickDay( day: number ) {
	const days = tp.page.locator( "#calendar .day:not(.out)" );
	await days.filter( { hasText: new RegExp( `^${day}$` ) } ).first( ).click( );
}

/**
 * Gives a date to setDate, built in the page: y, m from 1, d.
 */
async function setDate( year: number, month: number, day: number ) {
	await tp.page.evaluate( ( [ year, month, day ] ) => {
		window.calendarTest.calendar.setDate( new Date( year, month - 1, day ) );
	}, [ year, month, day ] );
}

test( "built on the 31 January 2026, its weeks 1 to 5", async ( ) => {
	const weeks = await tp.page.evaluate( ( ) => {
		const spans = [ ...document.querySelectorAll( "#calendar .weeknum span" ) ];
		return spans.map( span => span.textContent );
	} );

	assert.equal( await calendarDate( ), "2026-1-31" );
	assert.deepEqual( weeks, [ "1", "2", "3", "4", "5" ] );
} );

test( "▶ from the 31: the 28 February, February not skipped; ▶: the 28 March; ◀ ◀: the 28 January", async ( ) => {
	await clickHeader( 2, 1 );
	const february = await calendarDate( );

	await clickHeader( 2, 1 );
	const march = await calendarDate( );

	await clickHeader( 0, 2 );
	const january = await calendarDate( );

	assert.deepEqual( [ february, march, january ], [ "2026-2-28", "2026-3-28", "2026-1-28" ] );
} );

test( "◀ from January: the 10 January, minDate", async ( ) => {
	await clickHeader( 0, 1 );
	assert.equal( await calendarDate( ), "2026-1-10" );
} );

test( "▶ five times from January: the 15 April at most, maxDate", async ( ) => {
	await clickHeader( 2, 5 );
	assert.equal( await calendarDate( ), "2026-4-15" );
} );

test( "the days before the 10 January out of the bounds: a click on the 5 does nothing, on the 20 chooses it", async ( ) => {
	await setDate( 2026, 1, 10 );
	await takeChanges( );

	const disabled = await tp.page.evaluate( ( ) => {
		const days = [ ...document.querySelectorAll( "#calendar .day.disabled:not(.out)" ) ];
		return days.map( day => day.textContent );
	} );

	await clickDay( 5 );
	const after5 = { date: await calendarDate( ), changes: await takeChanges( ) };

	await clickDay( 20 );
	const after20 = { date: await calendarDate( ), changes: await takeChanges( ) };

	assert.deepEqual( disabled, [ "1", "2", "3", "4", "5", "6", "7", "8", "9" ] );
	assert.deepEqual( after5, { date: "2026-1-10", changes: [ ] } );
	assert.deepEqual( after20, { date: "2026-1-20", changes: [ "2026-1-20" ] } );
} );

test( "the menu of the months: January to April only, the months of the bounds", async ( ) => {
	await tp.page.click( "#calendar .month-sel .month" );
	await tp.page.waitForSelector( ".x4menu .x4cmenuitem" );

	const months = await tp.page.locator( ".x4menu .x4cmenuitem" ).allTextContents( );

	// a menu closes on a press outside, under the calendar
	await tp.page.mouse.click( 900, 850 );
	await tp.page.waitForSelector( ".x4menu", { state: "hidden" } );

	assert.equal( months.length, 4, JSON.stringify( months ) );
} );

test( "setDate( d ) then ▶: d stays in February; getDate gives a copy", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const given = new Date( 2026, 1, 3 );
		window.calendarTest.given = given;
		window.calendarTest.calendar.setDate( given );
	} );

	await clickHeader( 2, 1 );

	// a date read by getDate, changed: the calendar keeps its own
	const shared = await tp.page.evaluate( ( ) => {
		const { calendar, given } = window.calendarTest;
		const read = calendar.getDate( );
		read.setFullYear( 1999 );

		return { givenMonth: given.getMonth( ) + 1, insideYear: calendar.getDate( ).getFullYear( ) };
	} );

	assert.deepEqual( shared, { givenMonth: 2, insideYear: 2026 } );
} );

test( "setDate keeps the date between the bounds: 1 January gives the 10, 1 May the 15 April, 20 February itself", async ( ) => {
	await setDate( 2026, 1, 1 );
	const before = await calendarDate( );

	await setDate( 2026, 5, 1 );
	const after = await calendarDate( );

	await setDate( 2026, 2, 20 );
	const inside = await calendarDate( );

	assert.deepEqual( [ before, after, inside ], [ "2026-1-10", "2026-4-15", "2026-2-20" ] );
} );
