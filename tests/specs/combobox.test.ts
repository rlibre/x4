/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file combobox.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Combobox: the keyboard, the text typed, selectItem( null ).
 * Its items: Lyon (1), Paris (2), Torino (3). Each group of tests mounts its own combobox: on
 * Lyon for the arrows, on Paris and readonly false for the text typed.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Combobox, ListboxID } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		comboTest: {
			combo: Combobox;				// the combobox mounted last
			changes: ListboxID[][];		// the selections of its selectionChange, not read yet
		};
	}
}

const tp = usePage( );

// the text of each item, by its id
const NAMES = { 1: "Lyon", 2: "Paris", 3: "Torino" };

// the props of a Combobox: x4 does not export their type
type ComboboxProps = ConstructorParameters<typeof Combobox>[0];

/**
 * Puts on the stage a combobox of the three cities, with the props given.
 */
async function mountCombo( props: Partial<ComboboxProps> ) {
	await tp.page.evaluate( ( props ) => {
		const { Combobox } = window.x4;
		const changes: ListboxID[][] = [];

		const combo = new Combobox( {
			items: [ { id: 1, text: "Lyon" }, { id: 2, text: "Paris" }, { id: 3, text: "Torino" } ],
			width: 240,
			selectionChange: ( ev ) => {
				changes.push( ev.selection );
			},
			...props,
		} );

		window.mount( combo );
		window.comboTest = { combo, changes };
	}, props );
}

/**
 * What the combobox shows: its text, its selection, the selectionChange since the last read,
 * whether its list is open.
 */
async function readCombo( ) {
	return tp.page.evaluate( ( ) => {
		const { combo, changes } = window.comboTest;
		const list = document.querySelector( ".x4dropdownlist" );

		return {
			text: combo.getInput( ).getValue( ),
			selection: combo.getSelection( ) ?? null,
			changes: changes.splice( 0 ),
			open: list !== null && list.isConnected,
		};
	} );
}

test( "value 1: the field shows Lyon, the item 1 selected", async ( ) => {
	await mountCombo( { value: 1 } );

	const state = await readCombo( );
	assert.equal( state.text, "Lyon" );
	assert.equal( state.selection, 1 );
} );

test( "the arrows choose each item they reach: its text, one selectionChange each, the list stays open", async ( ) => {
	// the first ↓ opens the list, the two others move in it
	await tp.page.evaluate( ( ) => window.comboTest.combo.getInput( ).focus( ) );
	await tp.page.keyboard.press( "ArrowDown" );
	await tp.page.keyboard.press( "ArrowDown" );
	await tp.page.keyboard.press( "ArrowDown" );

	const state = await readCombo( );
	assert.notEqual( state.selection, 1 );
	assert.equal( state.text, NAMES[state.selection] );
	assert.equal( state.changes.length, 2 );
	assert.ok( state.open, "the list is closed" );
} );

test( "Enter closes the list, the item chosen stays", async ( ) => {
	const chosen = await readCombo( );
	await tp.page.keyboard.press( "Enter" );

	const state = await readCombo( );
	assert.equal( state.open, false );
	assert.equal( state.selection, chosen.selection );
	assert.equal( state.text, chosen.text );
} );

test( "readonly false: a text typed over the item is no item, an empty selectionChange", async ( ) => {
	await mountCombo( { value: 2, readonly: false } );

	// the text of Paris replaced by the one of another item
	await tp.page.evaluate( ( ) => window.comboTest.combo.getInput( ).focus( ) );
	await tp.page.keyboard.press( "Control+A" );
	await tp.page.keyboard.type( "Lyon" );

	const state = await readCombo( );
	await tp.page.keyboard.press( "Escape" );

	const hasEmpty = state.changes.some( selection => selection.length === 0 );
	assert.equal( state.selection, null );
	assert.equal( state.text, "Lyon" );
	assert.ok( hasEmpty, JSON.stringify( state.changes ) );
} );

test( "selectItem( null ): no selection, the field emptied", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const combo = window.comboTest.combo;
		combo.selectItem( 3 );
		combo.selectItem( null );
	} );

	const state = await readCombo( );
	assert.equal( state.selection, null );
	assert.equal( state.text, "" );
} );
