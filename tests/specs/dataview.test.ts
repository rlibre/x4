/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file dataview.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * DataView: its filters (a number, a date, a RegExp), its sort on several fields with a
 * callback, and forEach stopped by a callback that returns true.
 * The persons of the fixtures: id 1 to 50, name "Person <id>", age 20 + id % 40.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { FilterInfo } from "@x4";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

/**
 * The count of a view of a store of the fixtures (a new one), filtered.
 */
async function countOf( maker: "makePersons" | "makeDated", filter: FilterInfo ): Promise<number> {
	return tp.page.evaluate( ( [ makerName, viewFilter ] ) => {
		const store = window.fixtures[makerName]( );
		return store.createView( { filter: viewFilter } ).getCount( );
	}, [ maker, filter ] as const );
}

/**
 * The count of the persons of the fixtures that pass a test.
 */
async function personsWhere( kind: "age >= 25" | "name starts with Person 1" ): Promise<number> {
	return tp.page.evaluate( ( which ) => {
		const persons = window.fixtures.makePersonData( );

		if( which == "age >= 25" ) {
			return persons.filter( p => p.age >= 25 ).length;
		}

		return persons.filter( p => p.name.startsWith( "Person 1" ) ).length;
	}, kind );
}

test( "an int field compares numbers: age >= \"25\"", async ( ) => {
	const count = await countOf( "makePersons", { op: ">=", field: "age", value: "25" } );
	const expected = await personsWhere( "age >= 25" );
	assert.equal( count, expected );
} );

test( "an int field compares numbers: age < 9, nobody", async ( ) => {
	const count = await countOf( "makePersons", { op: "<", field: "age", value: 9 } );
	assert.equal( count, 0 );
} );

test( "a date compares by its time; a null date passes no comparison", async ( ) => {
	const count = await countOf( "makeDated", { op: ">=", field: "born", value: "2005-01-01" } );
	assert.equal( count, 1 );
} );

test( "<> on a date: the other date and the null one", async ( ) => {
	const count = await countOf( "makeDated", { op: "<>", field: "born", value: "2000-01-01" } );
	assert.equal( count, 2 );
} );

test( "a RegExp without i: the case counts", async ( ) => {
	const lower = await countOf( "makePersons", { op: "=", field: "name", value: /^person 1/ } );
	const exact = await countOf( "makePersons", { op: "=", field: "name", value: /^Person 1/ } );
	const expected = await personsWhere( "name starts with Person 1" );

	assert.equal( lower, 0 );
	assert.equal( exact, expected );
} );

test( "a RegExp with i: the case does not count", async ( ) => {
	const count = await countOf( "makePersons", { op: "=", field: "name", value: /^person 1/i } );
	const expected = await personsWhere( "name starts with Person 1" );
	assert.equal( count, expected );
} );

test( "a sort on two fields: the callback follows ascending, its ties sorted by the next field", async ( ) => {
	const rows = await tp.page.evaluate( ( ) => {
		const view = window.fixtures.makePersons( ).createView( );
		view.sort( [
			{ field: "city", ascending: false, callback: ( a: string, b: string ) => a.localeCompare( b ) },
			{ field: "age", ascending: true },
		] );

		const sorted: { city: string, age: number }[] = [];
		for( let i = 0; i < view.getCount( ); i++ ) {
			const rec = view.getByIndex( i );
			sorted.push( { city: rec.city, age: rec.age } );
		}

		return sorted;
	} );

	// each row against the one before it
	for( let i = 1; i < rows.length; i++ ) {
		const before = rows[i - 1];
		const row = rows[i];
		const sameCity = before.city === row.city;

		assert.ok( before.city.localeCompare( row.city ) >= 0, `cities not descending at ${i}: ${before.city}, ${row.city}` );
		if( sameCity ) {
			assert.ok( before.age <= row.age, `ages not ascending at ${i} in ${row.city}: ${before.age}, ${row.age}` );
		}
	}
} );

test( "forEach of a view: a callback that returns true stops the loop", async ( ) => {
	const calls = await tp.page.evaluate( ( ) => {
		const view = window.fixtures.makePersons( ).createView( );

		let count = 0;
		view.forEach( ( ) => {
			count++;
			return true;
		} );

		return count;
	} );

	assert.equal( calls, 1 );
} );
