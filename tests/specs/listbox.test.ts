/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file listbox.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Listbox: where the arrows go on from, setItems and appendItem, the selectionChange of
 * setItems, a checkable list, reselect, select( ids ) of a multisel list; and the list of a
 * Combobox, which starts from its value.
 * #listbox: zero (0), one (1), two (2), three (3). #checklist, checkable, with a header
 * Name / Size: alpha (a), beta (b, checked at the start), gamma (c), delta (d). #relist,
 * reselect: client 1 to 3 (c1 to c3). #multilist, multisel: one (1), two (2), three (3).
 * #city-combo: Lyon (1, its value), Paris (2), Torino (3).
 * The tests follow each other on the same lists.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Listbox } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		lists: {
			listbox: Listbox;			// #listbox
			changes: string[];			// its selectionChange: the ids joined by commas, "-" for none
			checkList: Listbox;			// #checklist
			checkEvents: string[];		// its checkChange ("id:checked"), click and dblClick
			reselections: number;		// the selectionChange of #relist
			multiList: Listbox;			// #multilist
			multiEvent: string;			// its last selectionChange: the ids joined by commas
		};
	}
}

/**
 * Puts the lists and the combobox on the stage, once their items are drawn.
 */
async function mountLists( page: Page ) {
	await page.evaluate( ( ) => {
		const { Combobox, Header, Listbox, VBox } = window.x4;

		const lists = {
			listbox: null as Listbox,
			changes: [] as string[],
			checkList: null as Listbox,
			checkEvents: [] as string[],
			reselections: 0,
			multiList: null as Listbox,
			multiEvent: "",
		};

		// an item of id 0
		lists.listbox = new Listbox( {
			id: "listbox",
			items: [ { id: 0, text: "zero" }, { id: 1, text: "one" }, { id: 2, text: "two" }, { id: 3, text: "three" } ],
			style: { height: "90px" },
			selectionChange: ( ev ) => {
				lists.changes.push( ev.selection.join( "," ) || "-" );
			},
		} );

		// the columns start after the case
		lists.checkList = new Listbox( {
			id: "checklist",
			checkable: true,
			header: new Header( { items: [ { title: "Name", width: 120 }, { title: "Size", width: -1 } ] } ),
			items: [
				{ id: "a", text: "alpha", sub_cols: [ "12 Ko" ] },
				{ id: "b", text: "beta", sub_cols: [ "3 Ko" ], checked: true },
				{ id: "c", text: "gamma", sub_cols: [ "140 Ko" ] },
				{ id: "d", text: "delta", sub_cols: [ "7 Ko" ] },
			],
			style: { height: "160px" },
			checkChange: ( ev ) => {
				lists.checkEvents.push( `${ev.id}:${ev.checked}` );
			},
			dblClick: ( ) => {
				lists.checkEvents.push( "dblClick" );
			},
		} );

		// a Listbox has no prop click
		lists.checkList.on( "click", ( ) => {
			lists.checkEvents.push( "click" );
		} );

		const reselectList = new Listbox( {
			id: "relist",
			reselect: true,
			items: [ { id: "c1", text: "client 1" }, { id: "c2", text: "client 2" }, { id: "c3", text: "client 3" } ],
			style: { height: "90px" },
			selectionChange: ( ) => {
				lists.reselections++;
			},
		} );

		lists.multiList = new Listbox( {
			id: "multilist",
			multisel: true,
			items: [ { id: 1, text: "one" }, { id: 2, text: "two" }, { id: 3, text: "three" } ],
			style: { height: "90px" },
			selectionChange: ( ev ) => {
				lists.multiEvent = ev.selection.join( "," );
			},
		} );

		const cities = [ { id: 1, text: "Lyon" }, { id: 2, text: "Paris" }, { id: 3, text: "Torino" } ];
		const city = new Combobox( { id: "city-combo", name: "city", label: "City", labelWidth: 60, items: cities, value: 1 } );

		window.mount( new VBox( { content: [ lists.listbox, lists.checkList, reselectList, lists.multiList, city ] } ) );
		window.lists = lists;
	} );

	await page.waitForSelector( "#listbox .x4item" );
	await page.waitForSelector( "#checklist .x4item" );
}

const tp = usePage( { setup: mountLists, viewport: { width: 1000, height: 900 } } );

/**
 * The id of the first item selected in #listbox; null: none.
 */
async function listboxSelected( ) {
	return tp.page.evaluate( ( ) => window.lists.listbox.getSelection( )[0] ?? null );
}

/**
 * Gives the focus to #listbox, then presses ↓.
 */
async function arrowDownInListbox( ) {
	await tp.page.evaluate( ( ) => {
		window.lists.listbox.focus( );
	} );

	await tp.page.keyboard.press( "ArrowDown" );
}

/**
 * The selectionChange of #listbox fired by setItems, in a scenario: its state set silently,
 * then setItems.
 */
async function setItemsChanges( scenario: "none" | "same" | "gone" | "dropped" | "emptied" ) {
	return tp.page.evaluate( async ( name ) => {
		const { listbox, changes } = window.lists;
		const listA = [ { id: 0, text: "zero" }, { id: 1, text: "one" }, { id: 2, text: "two" } ];
		const listB = [ { id: 2, text: "two (B)" }, { id: 7, text: "seven" } ];

		// each scenario: the state before, then the setItems tried
		const scenarios = {
			none: {
				setup: ( ) => {
					listbox.setItems( listA );
					listbox.clearSelection( false );
				},
				action: ( ) => {
					listbox.setItems( listB );
				},
			},
			same: {
				setup: ( ) => {
					listbox.setItems( listB );
					listbox.select( 2, false );
				},
				action: ( ) => {
					listbox.setItems( listB, true );
				},
			},
			gone: {
				setup: ( ) => {
					listbox.setItems( listA );
					listbox.select( 1, false );
				},
				action: ( ) => {
					listbox.setItems( listB, true );
				},
			},
			dropped: {
				setup: ( ) => {
					listbox.setItems( listA );
					listbox.select( 0, false );
				},
				action: ( ) => {
					listbox.setItems( listB );
				},
			},
			emptied: {
				setup: ( ) => {
					listbox.setItems( listA );
					listbox.select( 0, false );
				},
				action: ( ) => {
					listbox.setItems( [ ] );
				},
			},
		};

		const scenario = scenarios[name];
		scenario.setup( );
		changes.length = 0;
		scenario.action( );

		// a selectionChange sent later by a timer would come in these 200ms
		await new Promise( resolve => setTimeout( resolve, 200 ) );
		return changes.join( " " );
	}, scenario );
}

/**
 * What #checklist shows: the ids checked, the ids selected, its events since the last call.
 */
async function checkState( ) {
	return tp.page.evaluate( ( ) => {
		const { checkList, checkEvents } = window.lists;
		const state = {
			checked: checkList.getChecked( ).join( "," ),
			selected: checkList.getSelection( ).join( "," ),
			events: checkEvents.join( " " ),
		};

		checkEvents.length = 0;
		return state;
	} );
}

/**
 * The line of #checklist that holds this text.
 */
function checkLine( text: string ) {
	return tp.page.locator( "#checklist .x4item" ).filter( { hasText: text } );
}

/**
 * What #multilist shows: its selection, the texts of the lines marked, its last selectionChange.
 */
async function multiState( ) {
	const selection = await tp.page.evaluate( ( ) => window.lists.multiList.getSelection( ).join( "," ) );
	const marked = await tp.page.locator( "#multilist .x4item.selected" ).allTextContents( );
	const event = await tp.page.evaluate( ( ) => window.lists.multiEvent );

	return { selection, marked: marked.join( "," ), event };
}

// ### The arrows ###############################################################

test( "a click on the item of id 0 selects it; ↓ goes to the next one", async ( ) => {
	await tp.page.locator( "#listbox .x4item" ).first( ).click( );
	const clicked = await listboxSelected( );

	await tp.page.keyboard.press( "ArrowDown" );
	const after = await listboxSelected( );

	assert.equal( clicked, 0 );
	assert.equal( after, 1 );
} );

test( "select( 2 ) by the code, ↓: the item after it", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.lists.listbox.select( 2 );
	} );

	await arrowDownInListbox( );

	assert.equal( await listboxSelected( ), 3 );
} );

test( "setItems after a selection, ↓: the first item, not the one after the old selection", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const { listbox } = window.lists;
		listbox.select( 2 );
		listbox.setItems( [ { id: 2, text: "two (B)" }, { id: 7, text: "seven" }, { id: 8, text: "eight" } ] );
	} );

	await arrowDownInListbox( );

	assert.equal( await listboxSelected( ), 2 );
} );

test( "Combobox: the first ↓ after the opening goes to the item after its value", async ( ) => {
	const input = tp.page.locator( "#city-combo input" );
	await input.focus( );

	// the first ↓ opens the list
	await tp.page.keyboard.press( "ArrowDown" );
	await tp.page.keyboard.press( "ArrowDown" );
	const text = await input.inputValue( );

	await tp.page.keyboard.press( "Escape" );

	assert.equal( text, "Paris" );
} );

// ### setItems and appendItem ##################################################

test( "emptied by setItems( [] ), then appendItem: its item only, the message of an empty list and the class empty gone", async ( ) => {
	const shown = await tp.page.evaluate( ( ) => {
		const { listbox } = window.lists;

		listbox.setItems( [ ] );
		const before = {
			empty: listbox.hasClass( "empty" ),
			message: !!listbox.dom.querySelector( "#view .empty, .empty.vertical" ),
		};

		listbox.appendItem( { id: 42, text: "forty-two" } );
		return {
			before,
			empty: listbox.hasClass( "empty" ),
			message: !!listbox.dom.querySelector( ".x4label.empty" ),
			items: listbox.dom.querySelectorAll( ".x4item" ).length,
		};
	} );

	assert.deepEqual( shown, { before: { empty: true, message: true }, empty: false, message: false, items: 1 } );
} );

test( "setItems, nothing selected before nor after: no selectionChange", async ( ) => {
	assert.equal( await setItemsChanges( "none" ), "" );
} );

test( "setItems( B, true ), the id selected in B: one selectionChange, with it", async ( ) => {
	assert.equal( await setItemsChanges( "same" ), "2" );
} );

test( "setItems( B, true ), the id selected not in B: one selectionChange, empty", async ( ) => {
	assert.equal( await setItemsChanges( "gone" ), "-" );
} );

test( "setItems( B ), an item selected: one selectionChange, empty", async ( ) => {
	assert.equal( await setItemsChanges( "dropped" ), "-" );
} );

test( "setItems( [] ), an item selected: one selectionChange, empty, no second one later", async ( ) => {
	assert.equal( await setItemsChanges( "emptied" ), "-" );
} );

test( "without reselect: two clicks on the same item fire one selectionChange", async ( ) => {
	// items again: the tests before emptied the list
	await tp.page.evaluate( ( ) => {
		const { listbox, changes } = window.lists;
		listbox.setItems( [ { id: 0, text: "zero" }, { id: 1, text: "one" } ] );
		changes.length = 0;
	} );

	const first = tp.page.locator( "#listbox .x4item" ).first( );
	await first.click( );
	await first.click( );

	const changes = await tp.page.evaluate( ( ) => window.lists.changes.length );
	assert.equal( changes, 1 );
} );

// ### Checkable ################################################################

test( "checkable: getChecked at the start gives the item checked by its props", async ( ) => {
	const state = await checkState( );
	assert.equal( state.checked, "b" );
} );

test( "a click on a case: checked, checkChange, no click, no selection", async ( ) => {
	await checkLine( "alpha" ).locator( ".x4check" ).click( );

	const state = await checkState( );
	assert.deepEqual( state, { checked: "a,b", selected: "", events: "a:true" } );
} );

test( "a double click on a case: two checkChange, back unchecked; no dblClick, no selection", async ( ) => {
	await checkLine( "gamma" ).locator( ".x4check" ).dblclick( );

	const state = await checkState( );
	assert.deepEqual( state, { checked: "a,b", selected: "", events: "c:true c:false" } );
} );

test( "a click on the text of a line selects it, its case unchanged", async ( ) => {
	await checkLine( "delta" ).locator( ".ref-c1" ).click( );

	const state = await checkState( );
	assert.deepEqual( state, { checked: "a,b", selected: "d", events: "click" } );
} );

test( "Space checks the item selected, Space again unchecks it", async ( ) => {
	await tp.page.keyboard.press( "Space" );
	const checked = await checkState( );

	await tp.page.keyboard.press( "Space" );
	const unchecked = await checkState( );

	assert.deepEqual( checked, { checked: "a,b,d", selected: "d", events: "d:true" } );
	assert.deepEqual( unchecked, { checked: "a,b", selected: "d", events: "d:false" } );
} );

test( "setChecked( [c] ): c only, no event; updateItem keeps its case checked", async ( ) => {
	const byCode = await tp.page.evaluate( ( ) => {
		const { checkList } = window.lists;

		checkList.setChecked( [ "c" ] );
		const set = checkList.getChecked( ).join( "," );

		checkList.updateItem( "c", { id: "c", text: "gamma (updated)", sub_cols: [ "141 Ko" ] } );
		const checkedText = checkList.dom.querySelector( ".x4item.checked .ref-c1" );

		return {
			set,
			updated: checkList.getChecked( ).join( "," ),
			text: checkedText ? checkedText.textContent : null,
		};
	} );

	const state = await checkState( );

	assert.deepEqual( byCode, { set: "c", updated: "c", text: "gamma (updated)" } );
	assert.equal( state.events, "" );
} );

test( "Space with nothing selected: nothing", async ( ) => {
	await tp.page.evaluate( ( ) => {
		const { checkList } = window.lists;
		checkList.clearSelection( false );
		checkList.focus( );
	} );

	await tp.page.keyboard.press( "Space" );

	const state = await checkState( );
	assert.deepEqual( state, { checked: "c", selected: "", events: "" } );
} );

test( "checkable with a header: the first column of the lines starts under the one of the header", async ( ) => {
	const lefts = await tp.page.evaluate( ( ) => {
		const list = document.getElementById( "checklist" );
		const header = list.querySelector( ".x4header .cell" ).getBoundingClientRect( );
		const line = list.querySelector( ".x4item .ref-c1" ).getBoundingClientRect( );
		return { header: Math.round( header.left ), line: Math.round( line.left ) };
	} );

	assert.ok( Math.abs( lefts.line - lefts.header ) <= 1, JSON.stringify( lefts ) );
} );

// ### reselect #################################################################

test( "reselect: a click on the item already selected fires selectionChange again, a right click does not", async ( ) => {
	const line = tp.page.locator( "#relist .x4item" ).filter( { hasText: "client 1" } );
	const reselections = ( ) => tp.page.evaluate( ( ) => window.lists.reselections );

	await line.click( );
	const first = await reselections( );

	await line.click( );
	const again = await reselections( );

	await line.click( { button: "right" } );
	const right = await reselections( );

	assert.equal( first, 1 );
	assert.equal( again, 2 );
	assert.equal( right, 2 );
} );

// ### select( ids ) of a multisel list #########################################

test( "multisel, select( [1, 2] ): these two selected, their lines marked, selectionChange 1,2", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.lists.multiList.select( [ 1, 2 ] );
	} );

	const state = await multiState( );
	assert.deepEqual( state, { selection: "1,2", marked: "one,two", event: "1,2" } );
} );

test( "then select( [1] ): 1 only, the line of 2 no longer marked, selectionChange 1", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.lists.multiList.select( [ 1 ] );
	} );

	const state = await multiState( );
	assert.deepEqual( state, { selection: "1", marked: "one", event: "1" } );
} );

test( "select( [1] ) again: nothing changes, no selectionChange", async ( ) => {
	// a selectionChange after this one would replace it
	await tp.page.evaluate( ( ) => {
		const { multiList } = window.lists;
		window.lists.multiEvent = "none";
		multiList.select( [ 1 ] );
	} );

	const state = await multiState( );
	assert.deepEqual( state, { selection: "1", marked: "one", event: "none" } );
} );
