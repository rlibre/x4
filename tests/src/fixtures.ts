/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file fixtures.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * The data that several tests use, built in the page: the models are declared with decorators,
 * which the code given to page.evaluate( ) cannot hold. Reached as window.fixtures.
 */

import { DataModel, DataStore, GridColumn, Gridview, GridviewProps, data } from "@x4";

/**
 * A person: the records of the grids and of the stores.
 */
export class PersonModel extends DataModel {
	@data.id( ) id: number;			// 1 to 50
	@data.string( ) name: string;	// "Person <id>"
	@data.string( ) city: string;	// one of CITIES
	@data.int( ) age: number;		// 20 to 59
}

/**
 * A model whose id is declared after another field.
 */
export class LateIdModel extends DataModel {
	@data.string( ) name: string;	// a name, not in the order of the ids
	@data.id( ) id: number;			// declared second
}

/**
 * A record with a date, which may be null.
 */
export class DatedModel extends DataModel {
	@data.id( ) id: number;			// 1 to 3
	@data.date( ) born: Date;		// null for one of them
}

export const CITIES = ["Lyon", "Grenoble", "Lausanne", "Torino", "Freiburg"];

/**
 * The 50 persons, as plain objects: id 1 to 50, age 20 + id % 40, city CITIES[id % 5].
 */
export function makePersonData( ) {
	const persons = [];

	for( let id = 1; id <= 50; id++ ) {
		const city = CITIES[id % CITIES.length];
		const age = 20 + id % 40;
		persons.push( { id, name: "Person " + id, city, age } );
	}

	return persons;
}

/**
 * A store of the 50 persons.
 */
export function makePersons( ) {
	return new DataStore( { model: new PersonModel( ), data: makePersonData( ) } );
}

/**
 * The columns of a grid of persons: # fixed and not sortable, Name and City in flex, Age on the
 * right. A new array each time: a test may change its columns.
 */
export function makePersonColumns( ): GridColumn[] {
	return [
		{ id: "id", title: "#", width: 60, fixed: true, sortable: false },
		{ id: "name", title: "Name", width: 200, flex: 1 },
		{ id: "city", title: "City", width: 150, flex: 2 },
		{ id: "age", title: "Age", width: 80, align: "right" },
	];
}

/**
 * A grid #persons of the 50 persons, 500px high, with the columns of makePersonColumns; props
 * adds to these or replaces them.
 */
export function makePersonGrid( props: Partial<GridviewProps> = { } ) {
	return new Gridview( {
		id: "persons",
		height: 500,
		store: makePersons( ),
		columns: makePersonColumns( ),
		...props,
	} );
}

/**
 * A store of LateIdModel: ids 1 to 3, the names not in their order.
 */
export function makeLateId( ) {
	const records = [
		{ id: 1, name: "zoe" },
		{ id: 2, name: "al" },
		{ id: 3, name: "max" },
	];

	return new DataStore( { model: new LateIdModel( ), data: records } );
}

/**
 * A store of DatedModel: 2000-01-01, 2010-06-01 and a null date.
 */
export function makeDated( ) {
	const records = [
		{ id: 1, born: new Date( "2000-01-01" ) },
		{ id: 2, born: new Date( "2010-06-01" ) },
		{ id: 3, born: null },
	];

	return new DataStore( { model: new DatedModel( ), data: records } );
}
