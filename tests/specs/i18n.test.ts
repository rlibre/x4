/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file i18n.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * i18n: translations added to the language selected are seen at once; a key a language lacks is
 * taken from its base (es and de on en, en on fr); a key no language has is told once, with its
 * path. es and de: their texts, their names of days and months, their format of dates.
 * The texts of the tests are in the group "test": hello (fr and en), both (fr and en), only_fr.
 * Each test selects fr again at its end.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Adds the texts of the tests to fr and en.
 */
async function addTexts( page: Page ) {
	await page.evaluate( ( ) => {
		const { addTranslation } = window.x4;
		addTranslation( "fr", { test: { hello: "bonjour", only_fr: "seulement fr", both: "les deux" } } );
		addTranslation( "en", { test: { hello: "hello", both: "both" } } );
	} );
}

const tp = usePage( { setup: addTexts } );

test( "the languages: fr, en, es, de", async ( ) => {
	const languages = await tp.page.evaluate( ( ) => window.x4.getAvailableLanguages( ) );
	assert.deepEqual( languages, [ "fr", "en", "es", "de" ] );
} );

test( "a text added to the language selected: seen at once, in fr and in en", async ( ) => {
	const seen = await tp.page.evaluate( ( ) => {
		const { _tr, addTranslation, selectLanguage } = window.x4;

		// _tr typed with the texts of the test, as an application does
		const tx = _tr as typeof _tr & { test: { added: string } };

		selectLanguage( "fr" );
		addTranslation( "fr", { test: { added: "ajouté" } } );
		const fr = tx.test.added;

		selectLanguage( "en" );
		addTranslation( "en", { test: { added: "added" } } );
		const en = tx.test.added;

		selectLanguage( "fr" );
		return { fr, en, back: tx.test.added };
	} );

	assert.deepEqual( seen, { fr: "ajouté", en: "added", back: "ajouté" } );
} );

test( "_tr.global: the texts of x4 in each language", async ( ) => {
	const texts = await tp.page.evaluate( ( ) => {
		const { _tr, selectLanguage } = window.x4;
		const languages = [ "fr", "en", "es", "de" ];

		const result: Record<string, string> = {};
		for( const language of languages ) {
			selectLanguage( language );
			result[language] = _tr.global.ok + " " + _tr.global.cancel;
		}

		selectLanguage( "fr" );
		return result;
	} );

	assert.deepEqual( texts, { fr: "OK Annuler", en: "OK Cancel", es: "Aceptar Cancelar", de: "OK Abbrechen" } );
} );

test( "en, a reference kept on a group and read several times: a key only fr has is found in fr, each time", async ( ) => {
	const kept = await tp.page.evaluate( ( ) => {
		const { _tr, selectLanguage } = window.x4;
		const tx = _tr as typeof _tr & { test: { hello: string, both: string, only_fr: string } };

		selectLanguage( "en" );
		const group = tx.test;
		const read = [ group.both, group.only_fr, group.hello, group.only_fr ];

		selectLanguage( "fr" );
		return read;
	} );

	assert.deepEqual( kept, [ "both", "seulement fr", "hello", "seulement fr" ] );
} );

test( "es: a key of en, a key of fr only, through its base", async ( ) => {
	const chain = await tp.page.evaluate( ( ) => {
		const { _tr, selectLanguage } = window.x4;
		const tx = _tr as typeof _tr & { test: { hello: string, only_fr: string } };

		selectLanguage( "es" );
		const read = [ tx.test.hello, tx.test.only_fr ];

		selectLanguage( "fr" );
		return read;
	} );

	assert.deepEqual( chain, [ "hello", "seulement fr" ] );
} );

test( "es and de: the names of the days and months, the format of the dates, written and read", async ( ) => {
	const dates = await tp.page.evaluate( ( ) => {
		const { formatIntlDate, parseIntlDate, selectLanguage } = window.x4;
		const date = new Date( 2026, 9, 21 );

		// the long names, then a date read in the format of the language and written in it
		const datesOf = ( language: string, typed: string ) => {
			selectLanguage( language );
			const names = formatIntlDate( date, "J D O Y" );
			const roundTrip = formatIntlDate( parseIntlDate( typed ) );
			return [ names, roundTrip ];
		};

		const es = datesOf( "es", "21/10/2026" );
		const de = datesOf( "de", "21.10.2026" );

		selectLanguage( "fr" );
		return { es, de };
	} );

	assert.deepEqual( dates, {
		es: [ "miércoles 21 octubre 2026", "21/10/2026" ],
		de: [ "Mittwoch 21 Oktober 2026", "21.10.2026" ],
	} );
} );

test( "a key that no language has: undefined, told once with its path", async ( ) => {
	const missing = await tp.page.evaluate( ( ) => {
		const tx = window.x4._tr as typeof window.x4._tr & { test: { nowhere: string } };
		return tx.test.nowhere;
	} );

	// the console.error expected: taken, the page fails the test on any other
	const told = tp.consoleErrors.splice( 0 );

	assert.equal( missing, undefined );
	assert.deepEqual( told, [ "I18N error: unable to find _tr.test.nowhere" ] );
} );
