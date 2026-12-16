/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file locale.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The locale of the formats: the one of the language, or the one forced by
 * Application.setLocale. formatNumber, formatMoney, formatDate, formatDateTime give what Intl
 * gives in that locale; date_format with options, a column money of a Gridview and the labels of
 * a Chart follow it too.
 * The tests that change the language or the locale put back fr and EUR at their end.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

/**
 * The locale and the currency of the page, and whether the four formats of x4 give what Intl
 * gives in that locale and currency, with the texts of x4.
 */
async function formatsOfPage( ) {
	return tp.page.evaluate( ( ) => {
		const { Application, formatDate, formatDateTime, formatMoney, formatNumber } = window.x4;
		const locale = Application.getLocale( );
		const currency = Application.getCurrency( );
		const date = new Date( 2026, 9, 22, 14, 5 );

		const ofX4 = [ formatNumber( 1234.5 ), formatMoney( 1234.5 ), formatDate( date ), formatDateTime( date ) ];

		// what each format of x4 is expected to give
		const dateTime = { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" } as const;
		const ofIntl = [
			new Intl.NumberFormat( locale, { useGrouping: true } ).format( 1234.5 ),
			new Intl.NumberFormat( locale, { style: "currency", currency } ).format( 1234.5 ),
			new Intl.DateTimeFormat( locale, { } ).format( date ),
			new Intl.DateTimeFormat( locale, dateTime ).format( date ),
		];

		return { locale, currency, ofX4, ofIntl };
	} );
}

/**
 * Selects the language of this code in the page.
 */
async function selectLanguage( language: string ) {
	// selectLanguage returns _tr: given back to Playwright, its "then" would be asked to _tr,
	// which tells a missing text
	await tp.page.evaluate( ( code ) => {
		window.x4.selectLanguage( code );
	}, language );
}

test( "at the start (French): fr-FR, EUR, the formats of Intl in fr-FR", async ( ) => {
	const formats = await formatsOfPage( );

	assert.equal( formats.locale, "fr-FR" );
	assert.equal( formats.currency, "EUR" );
	assert.deepEqual( formats.ofX4, formats.ofIntl );
} );

test( "date_format with options: Intl with these options, in the locale", async ( ) => {
	const month = await tp.page.evaluate( ( ) => {
		const date = new Date( 2026, 9, 22, 14, 5 );
		return window.x4.date_format( date, { month: "long" } );
	} );

	assert.equal( month, "octobre" );
} );

test( "a Gridview: a column of type money in the locale and its currency", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const grid = new window.x4.Gridview( {
			width: 300, height: 120,
			store: window.fixtures.makePersons( ),
			columns: [ { id: "age", title: "Age", width: 120, type: "money" } ],
		} );

		window.mount( grid );
	} );

	// the rows are drawn after the grid is in the document
	const cell = tp.page.locator( ".body .row .cell" ).first( );
	await cell.waitFor( );
	const shown = ( await cell.textContent( ) ).trim( );

	// the first person is 21: 20 + 1 % 40
	const expected = await tp.page.evaluate( ( ) => {
		return new Intl.NumberFormat( "fr-FR", { style: "currency", currency: "EUR" } ).format( 21 );
	} );

	assert.equal( shown, expected );
} );

test( "Chart: its labels with the decimal separator of the locale", async ( ) => {
	const labels = await tp.page.evaluate( ( ) => {
		const { chartFormatUnit } = window.x4;
		return [ chartFormatUnit( 2.5 ), chartFormatUnit( 12500 ), chartFormatUnit( 3 ) ];
	} );

	assert.deepEqual( labels, [ "2,5", "12,5k", "3" ] );
} );

test( "selectLanguage( \"en\" ): en-US", async ( ) => {
	await selectLanguage( "en" );
	const formats = await formatsOfPage( );
	await selectLanguage( "fr" );

	assert.equal( formats.locale, "en-US" );
	assert.deepEqual( formats.ofX4, formats.ofIntl );
} );

test( "setLocale( \"de-CH\", \"CHF\" ): over the language; setLocale( null ): the locale of the language again, the currency kept", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.x4.selectLanguage( "en" );
		window.x4.Application.setLocale( "de-CH", "CHF" );
	} );

	const forced = await formatsOfPage( );

	await tp.page.evaluate( ( ) => window.x4.Application.setLocale( null ) );
	const back = await formatsOfPage( );

	// fr and EUR, as at the start
	await tp.page.evaluate( ( ) => {
		window.x4.selectLanguage( "fr" );
		window.x4.Application.setLocale( null, "EUR" );
	} );

	assert.equal( forced.locale, "de-CH" );
	assert.equal( forced.currency, "CHF" );
	assert.deepEqual( forced.ofX4, forced.ofIntl );
	assert.deepEqual( { locale: back.locale, currency: back.currency }, { locale: "en-US", currency: "CHF" } );
} );
