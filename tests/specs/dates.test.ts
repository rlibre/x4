/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dates.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The dates of core_tools and core_i18n: the week numbers (ISO 8601), the text of date_diff,
 * parseIntlDate. The page is in the time zone Europe/Paris (summer time on 2026-03-29).
 * Nothing is mounted.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( { timezoneId: "Europe/Paris" } );

test( "date_calc_weeknum: weeks from monday, the week 1 holds the first thursday, summer time crossed", async ( ) => {
	// the summer time of these weeks is the one of Paris
	const zone = await tp.page.evaluate( ( ) => Intl.DateTimeFormat( ).resolvedOptions( ).timeZone );
	assert.equal( zone, "Europe/Paris" );

	const weeks = await tp.page.evaluate( ( ) => {
		const { date_calc_weeknum } = window.x4;

		// the week of a day: y, m from 1, d
		const week = ( year: number, month: number, day: number ) => {
			return date_calc_weeknum( new Date( year, month - 1, day ) );
		};

		return {
			"2025-12-29": week( 2025, 12, 29 ),		// monday
			"2026-01-01": week( 2026, 1, 1 ),		// thursday
			"2026-01-04": week( 2026, 1, 4 ),		// sunday
			"2026-01-05": week( 2026, 1, 5 ),		// monday
			"2026-03-29": week( 2026, 3, 29 ),		// sunday, summer time
			"2026-03-30": week( 2026, 3, 30 ),		// monday
			"2026-04-04": week( 2026, 4, 4 ),		// saturday
			"2026-04-05": week( 2026, 4, 5 ),		// sunday
			"2026-04-06": week( 2026, 4, 6 ),		// monday
			"2026-12-31": week( 2026, 12, 31 ),		// thursday
			"2027-01-01": week( 2027, 1, 1 ),		// friday
			"2027-01-04": week( 2027, 1, 4 ),		// monday
		};
	} );

	assert.deepEqual( weeks, {
		"2025-12-29": 1,
		"2026-01-01": 1,
		"2026-01-04": 1,
		"2026-01-05": 2,
		"2026-03-29": 13,
		"2026-03-30": 14,
		"2026-04-04": 14,
		"2026-04-05": 14,
		"2026-04-06": 15,
		"2026-12-31": 53,
		"2027-01-01": 53,
		"2027-01-04": 1,
	} );
} );

test( "date_diff: the gap whichever date comes first, the hours with their minutes", async ( ) => {
	const texts = await tp.page.evaluate( ( ) => {
		const { date_diff } = window.x4;
		const now = new Date( 2026, 0, 31, 14, 5 );

		return [
			date_diff( now, new Date( 2026, 0, 31, 14, 4, 30 ) ),
			date_diff( new Date( 2026, 0, 31, 14, 0 ), now ),
			date_diff( now, new Date( 2026, 0, 31, 12, 0 ) ),
		];
	} );

	assert.deepEqual( texts, [ "30 secondes", "5 minutes", "2 heures 5 minutes" ] );
} );

test( "parseIntlDate: a literal of the format is that character, even b, t, k; the whole text is read", async ( ) => {
	const parsed = await tp.page.evaluate( ( ) => {
		const { parseIntlDate } = window.x4;

		// the date read as "y-m-d h:i", null when not read, the message of an error thrown
		const parse = ( value: string, format: string ) => {
			const two = ( n: number ) => String( n ).padStart( 2, "0" );

			try {
				const date = parseIntlDate( value, format );
				if( !date ) {
					return null;
				}

				const day = `${date.getFullYear( )}-${two( date.getMonth( ) + 1 )}-${two( date.getDate( ) )}`;
				return `${day} ${two( date.getHours( ) )}:${two( date.getMinutes( ) )}`;
			}
			catch( e ) {
				return "thrown: " + e.message;
			}
		};

		return {
			slash: parse( "31/01/26", "d/m/y" ),
			iso: parse( "2026-01-31T14:05", "y-m-dTh:i" ),
			letterB: parse( "31b01b2026", "dbmby" ),
			letterT: parse( "31t01t2026", "dtmty" ),
			letterK: parse( "31k01k2026", "dkmky" ),
			lines: parse( "xx\n31/01/2026", "d/m/y" ),
		};
	} );

	assert.deepEqual( parsed, {
		slash: "2026-01-31 00:00",
		iso: "2026-01-31 14:05",
		letterB: "2026-01-31 00:00",
		letterT: "2026-01-31 00:00",
		letterK: "2026-01-31 00:00",
		lines: null,
	} );
} );
