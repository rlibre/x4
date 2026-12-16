/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file section.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * Section, a part that folds: a click on its title folds it (its body hidden, its summary still
 * shown, toggle fired), not a click on its tool; open: false folds it at first; draggable, its
 * title dropped on the upper or the lower half of another section puts it above or under it.
 * #section: open, a tool #section-tool, a summary; #section-info tells the last toggle or click
 * of the tool. #section-folded: open false. #section-A, B, C: draggable; #section-order tells
 * their order after a move. The tests follow each other.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { usePage } from "../lib/page.ts";

/**
 * Puts the sections on the stage.
 */
async function mountSections( page: Page ) {
	await page.evaluate( ( ) => {
		const { Button, Label, Section, TextEdit, VBox } = window.x4;
		const dot = `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="currentColor"/></svg>`;

		const info = new Label( { id: "section-info", text: "toggle: -" } );
		const tool = new Button( { id: "section-tool", cls: "outline", icon: dot, click: ( ) => info.setText( "tool clicked" ) } );
		const section = new Section( {
			id: "section", title: "UART 1", icon: dot, tools: [ tool ],
			toggle: ( ev ) => info.setText( "toggle: " + ev.open ),
			content: [
				new Label( { text: "its content" } ),
				new TextEdit( { label: "Speed", labelWidth: 50, value: "115200" } ),
			],
		} );
		section.setSummary( "115200 bauds, connected" );

		const folded = new Section( { id: "section-folded", title: "Folded at first", open: false, content: new Label( { text: "hidden at first" } ) } );

		// three sections moved by their title: their order after a move
		const order = new Label( { id: "section-order", text: "order: A B C" } );
		const sortable = new VBox( { id: "sections-sortable", style: { gap: "6px" } } );

		const showOrder = ( ) => {
			const titles = [ ...sortable.dom.querySelectorAll( ":scope > .x4section .title" ) ];
			order.setText( "order: " + titles.map( el => el.textContent ).join( " " ) );
		};

		const draggable = ( name: string ) => {
			return new Section( { id: "section-" + name, title: name, draggable: true, open: false, move: showOrder, content: new Label( { text: "section " + name } ) } );
		};

		sortable.setContent( [ draggable( "A" ), draggable( "B" ), draggable( "C" ) ] );

		window.mount( new VBox( { width: 320, content: [ section, folded, info, sortable, order ] } ) );
	} );
}

const tp = usePage( { setup: mountSections, viewport: { width: 1200, height: 800 } } );

/**
 * What can be seen of a section: folded or not, its body, its summary; and the text of the info.
 */
async function sectionState( id: string ) {
	return tp.page.evaluate( ( id ) => {
		const section = document.getElementById( id );
		const body = section.querySelector( ":scope > .body" );
		const summary = section.querySelector( ".summary" );
		const summaryShown = summary.getBoundingClientRect( ).width > 0 && summary.textContent.length > 0;

		return {
			folded: section.classList.contains( "folded" ),
			bodyShown: body.getBoundingClientRect( ).height > 0,
			summaryShown,
			info: document.getElementById( "section-info" ).textContent,
		};
	}, id );
}

/**
 * Drops the title of a draggable section on the upper or the lower half of another one, tells
 * their order then.
 */
async function dropOn( from: string, to: string, half: "upper" | "lower" ) {
	const target = tp.page.locator( `#section-${to}` );
	const box = await target.boundingBox( );

	let y = box.height * 3 / 4;
	if( half == "upper" ) {
		y = box.height / 4;
	}

	await tp.page.locator( `#section-${from} .header` ).dragTo( target, { targetPosition: { x: box.width / 2, y } } );
	return tp.page.locator( "#section-order" ).textContent( );
}

test( "open at first, its body shown", async ( ) => {
	const state = await sectionState( "section" );
	assert.equal( state.folded, false );
	assert.ok( state.bodyShown );
} );

test( "a click on its title folds it: its body hidden, its summary still shown, toggle fired with open false", async ( ) => {
	await tp.page.locator( "#section .header .title" ).click( );

	const state = await sectionState( "section" );
	assert.equal( state.folded, true );
	assert.equal( state.bodyShown, false );
	assert.ok( state.summaryShown );
	assert.equal( state.info, "toggle: false" );
} );

test( "a click on its tool does not open it", async ( ) => {
	await tp.page.locator( "#section-tool" ).click( );

	const state = await sectionState( "section" );
	assert.equal( state.folded, true );
	assert.equal( state.info, "tool clicked" );
} );

test( "a second click on its title opens it, toggle fired with open true", async ( ) => {
	await tp.page.locator( "#section .header .title" ).click( );

	const state = await sectionState( "section" );
	assert.equal( state.folded, false );
	assert.ok( state.bodyShown );
	assert.equal( state.info, "toggle: true" );
} );

test( "open: false, folded at first", async ( ) => {
	const state = await sectionState( "section-folded" );
	assert.equal( state.folded, true );
	assert.equal( state.bodyShown, false );
} );

test( "draggable: C dropped on the upper half of A goes first, move fired", async ( ) => {
	assert.equal( await dropOn( "C", "A", "upper" ), "order: C A B" );
} );

test( "draggable: A dropped on the lower half of B goes under it", async ( ) => {
	assert.equal( await dropOn( "A", "B", "lower" ), "order: C B A" );
} );
