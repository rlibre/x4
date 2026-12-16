/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file datastore.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * DataStore: its records found by id (the id declared after another field), its index by id
 * (records out of order, a null entry, no data), and forEach stopped by a callback that
 * returns true.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { usePage } from "../lib/page.ts";

const tp = usePage( );

test( "the id declared after another field: every record is found by its id", async ( ) => {
	const names = await tp.page.evaluate( ( ) => {
		const store = window.fixtures.makeLateId( );
		const ids = [1, 2, 3];
		return ids.map( id => store.getById( id ).name );
	} );

	assert.deepEqual( names, ["zoe", "al", "max"] );
} );

test( "the id declared after another field: a record is deleted by its id", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const store = window.fixtures.makeLateId( );
		const deleted = store.delete( 2 );
		return { deleted, count: store.count };
	} );

	assert.deepEqual( got, { deleted: true, count: 2 } );
} );

test( "records out of order: kept in the order of their ids, a null entry left out", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const { DataStore } = window.x4;
		const model = new window.fixtures.PersonModel( );

		// a record of the model, from its id
		const person = ( id: number ) => model.unSerialize( { id, name: "P" + id, city: "Lyon", age: 30 } );

		// the ids of the records of a store, in the order of its index
		const idsOf = ( store: InstanceType<typeof DataStore> ) => {
			const ids = [];
			for( let i = 0; i < store.count; i++ ) {
				ids.push( store.getByIndex( i ).id );
			}

			return ids;
		};

		const withNull = new DataStore( { model } );
		withNull.setRawData( [ person( 30 ), null, person( 10 ), person( 20 ) ] );

		const plain = new DataStore( { model, data: [ person( 30 ), person( 10 ), person( 20 ) ] } );

		return {
			withNull: idsOf( withNull ),
			byId: [ withNull.getById( 10 ).id, withNull.getById( 30 ).id ],
			plain: idsOf( plain ),
		};
	} );

	assert.deepEqual( got.withNull, [10, 20, 30] );
	assert.deepEqual( got.byId, [10, 30] );
	assert.deepEqual( got.plain, [10, 20, 30] );
} );

test( "a store made without data: count 0, getByIndex( 0 ) is null", async ( ) => {
	const got = await tp.page.evaluate( ( ) => {
		const model = new window.fixtures.PersonModel( );
		const empty = new window.x4.DataStore( { model } );
		return { count: empty.count, first: empty.getByIndex( 0 ) };
	} );

	assert.deepEqual( got, { count: 0, first: null } );
} );

test( "forEach: a callback that returns true stops the loop", async ( ) => {
	const calls = await tp.page.evaluate( ( ) => {
		const store = window.fixtures.makePersons( );

		let onFirst = 0;
		store.forEach( ( ) => {
			onFirst++;
			return true;
		} );

		let onSecond = 0;
		store.forEach( ( rec, index ) => {
			onSecond++;
			return index == 1;
		} );

		let never = 0;
		store.forEach( ( ) => {
			never++;
		} );

		return { onFirst, onSecond, never, count: store.count };
	} );

	assert.equal( calls.onFirst, 1 );
	assert.equal( calls.onSecond, 2 );
	assert.equal( calls.never, calls.count );
} );
