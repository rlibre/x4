/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file settings.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * SettingsView and SettingItem: a form in a section as high as its items; the summary of the
 * sections, the first one marked; a click in it brings its section to the top (sectionChange);
 * the search, without case nor accents; nothing found; Escape; the form reads its items.
 * The view #settings, searchable: Editor (a form: fontSize 14, theme a Select, wrap a Switch
 * checked; the item "Thème"), Files (Auto save, Encoding), About (a text that holds no setting,
 * Version). The tests follow each other.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Form } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		settings: {
			form: Form;			// the form of the section Editor
			current: string;	// the section of the last sectionChange
		};
	}
}

/**
 * Puts the view on the stage.
 */
async function mountSettings( page: Page ) {
	await page.evaluate( ( ) => {
		const { Checkbox, Form, Input, Label, Select, SettingItem, SettingsView, Switch } = window.x4;

		const form = new Form( { content: [
			new SettingItem( { title: "Font size", description: "The size of the text, in pixels.", content: new Input( { type: "number", name: "fontSize", value: 14 } ) } ),
			new SettingItem( { title: "Thème", description: "Les couleurs de la fenêtre (accents: search \"theme\").", content: new Select( { name: "theme", items: [ { id: "dark", text: "Dark" }, { id: "light", text: "Light" } ] } ) } ),
			new SettingItem( { title: "Word wrap", description: "Long lines go on the next line.", content: new Switch( { label: "", name: "wrap", checked: true } ) } ),
		] } );

		// sectionChange is fired while the view is built
		window.settings = { form, current: "" };

		const view = new SettingsView( {
			id: "settings",
			height: 480,
			searchable: true,
			sectionChange: ( ev ) => {
				window.settings.current = ev.section;
			},
			sections: [
				{ id: "editor", title: "Editor", description: "How the text is shown.", content: [ form ] },
				{ id: "files", title: "Files", content: [
					new SettingItem( { title: "Auto save", description: "Saves the file after a delay.", content: new Checkbox( { label: "after 1 s" } ) } ),
					new SettingItem( { title: "Encoding", description: "The encoding of new files.", content: new Input( { type: "text", value: "utf-8" } ) } ),
				] },
				{ id: "about", title: "About", content: [
					new Label( { text: "A text that holds no setting." } ),
					new SettingItem( { title: "Version", content: new Label( { text: "1.0" } ) } ),
				] },
			],
		} );

		window.mount( view );
	} );

	await page.waitForSelector( "#settings .x4settingitem" );
}

const tp = usePage( { setup: mountSettings, viewport: { width: 1000, height: 700 } } );

/**
 * What is shown: the summary and its marked section, the sections, the items, the text of
 * nomatch; the height of the form and of its items.
 */
async function viewState( ) {
	return tp.page.evaluate( ( ) => {
		const shown = ( el: HTMLElement ) => !!el && el.offsetParent !== null;
		const textOf = ( el: Element ) => el.textContent.trim( );

		const view = document.getElementById( "settings" );
		const form = view.querySelector( ".section .x4form" );
		const formItems = [ ...form.querySelectorAll( ".x4settingitem" ) ];
		const toc = [ ...view.querySelectorAll( ".toc .x4item" ) ];
		const marked = view.querySelector( ".toc .x4item.selected" );
		const sections = [ ...view.querySelectorAll<HTMLElement>( ".section" ) ].filter( shown );
		const items = [ ...view.querySelectorAll<HTMLElement>( ".x4settingitem" ) ].filter( shown );

		let markedText = "";
		if( marked ) {
			markedText = textOf( marked );
		}

		return {
			formHeight: form.getBoundingClientRect( ).height,
			formItems: formItems.reduce( ( height, el ) => height + el.getBoundingClientRect( ).height, 0 ),
			toc: toc.map( textOf ),
			marked: markedText,
			sections: sections.map( el => textOf( el.querySelector( ".title" ) ) ),
			items: items.map( el => textOf( el.querySelector( ".name" ) ) ),
			nomatch: shown( view.querySelector<HTMLElement>( ".nomatch" ) ),
		};
	} );
}

/**
 * Types words in the search field.
 */
async function search( words: string ) {
	await tp.page.locator( "#settings .search input" ).fill( words );
}

test( "a form in a section: as high as its items", async ( ) => {
	const state = await viewState( );
	assert.ok( state.formItems > 0 );
	assert.ok( state.formHeight >= state.formItems, `${state.formHeight} for ${state.formItems}` );
} );

test( "the summary: the three sections, the first one marked", async ( ) => {
	const state = await viewState( );
	assert.deepEqual( state.toc, [ "Editor", "Files", "About" ] );
	assert.equal( state.marked, "Editor" );
} );

test( "a click in the summary: its section marked, sectionChange gives its id", async ( ) => {
	await tp.page.locator( "#settings .toc .x4item", { hasText: "About" } ).click( );

	// the scroll to the section is smooth: the summary follows it
	await tp.page.waitForFunction( ( ) => window.settings.current == "about", null, { timeout: 2000 } ).catch( ( ) => {
		// the asserts tell what was reached
	} );

	const state = await viewState( );
	const current = await tp.page.evaluate( ( ) => window.settings.current );

	assert.equal( state.marked, "About" );
	assert.equal( current, "about" );
} );

test( "search \"theme\": the item Thème only, its section only, in the summary too", async ( ) => {
	await search( "theme" );

	const state = await viewState( );
	assert.deepEqual( state.items, [ "Thème" ] );
	assert.deepEqual( state.sections, [ "Editor" ] );
	assert.deepEqual( state.toc, [ "Editor" ] );
} );

test( "search \"files\": the section Files whole", async ( ) => {
	await search( "files" );

	const state = await viewState( );
	assert.deepEqual( state.sections, [ "Files" ] );
	assert.deepEqual( state.items, [ "Auto save", "Encoding" ] );
} );

test( "search \"about\": the section About whole, its text too", async ( ) => {
	await search( "about" );

	const state = await viewState( );
	const textShown = await tp.page.locator( "#settings .section", { hasText: "About" } ).locator( ".x4label", { hasText: "holds no setting" } ).isVisible( );

	assert.deepEqual( state.sections, [ "About" ] );
	assert.ok( textShown );
} );

test( "nothing found: the text of nomatch, no section", async ( ) => {
	await search( "zzz" );

	const state = await viewState( );
	assert.ok( state.nomatch );
	assert.deepEqual( state.sections, [ ] );
	assert.deepEqual( state.toc, [ ] );
} );

test( "Escape: the field emptied, all shown", async ( ) => {
	const field = tp.page.locator( "#settings .search input" );
	await field.press( "Escape" );

	const state = await viewState( );
	assert.equal( await field.inputValue( ), "" );
	assert.equal( state.sections.length, 3 );
	assert.equal( state.nomatch, false );
} );

test( "the form of a section reads the values of its items", async ( ) => {
	const values = await tp.page.evaluate( ( ) => window.settings.form.getValues( ) );

	assert.equal( Number( values.fontSize ), 14 );
	assert.equal( values.theme, "dark" );
	assert.equal( values.wrap, true );
} );
