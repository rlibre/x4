/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file progressionbox.test.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * ProgressionBox: its lines in a <pre> 10 lines high, not wrapped, selectable; the sections of
 * addSection, folded by a click on their title; an error and a warning, their colours and their
 * counts beside OK; clear( ); OK that counts the seconds and closes the box; Ctrl+A in the lines.
 * The task: 50 steps, a line each 100 ms, a section each 10; step 3 a long line; with errors, a
 * warning at steps 4 and 24, an error at step 6. The first tests follow each other on the box of
 * the task with errors.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { ProgressionBox } from "@x4";
import { usePage } from "../lib/page.ts";

declare global {
	interface Window {
		progress: {
			box: ProgressionBox;										// the box of the last task, or of the last test
			runTask( withError: boolean, withSections: boolean ): void;	// shows a box and runs the task of 50 steps in it
		};
	}
}

/**
 * Puts on window the task of 50 steps.
 */
async function prepareTask( page: Page ) {
	await page.evaluate( ( ) => {
		const { ProgressionBox } = window.x4;

		const runTask = ( withError: boolean, withSections: boolean ) => {
			const box = new ProgressionBox( "A long task" );
			box.show( );
			window.progress.box = box;

			let step = 0;
			box.setInterval( "steps", 100, ( ) => {
				step++;

				// a section each 10 steps
				if( withSections && step % 10 == 1 ) {
					box.addSection( `folder ${( step + 9 ) / 10}: steps ${step} to ${step + 9}`, step * 2 );
				}

				const isWarning = withError && ( step == 4 || step == 24 );
				const isError = withError && step == 6;

				if( isWarning ) {
					box.addWarning( `step ${step}: data-${step}.csv, 2 empty lines skipped`, step * 2 );
				}
				else if( isError ) {
					box.addError( `step ${step}: data-${step}.csv cannot be read`, step * 2 );
				}
				else if( step == 3 ) {
					box.addText( `step ${step}: a long line, longer than the box, which is not wrapped but scrolled: data-${step}.csv, then the next files of the folder`, step * 2 );
				}
				else {
					box.addText( `step ${step}: data-${step}.csv done`, step * 2 );
				}

				if( step == 50 ) {
					box.clearInterval( "steps" );
					box.done( );
				}
			} );
		};

		window.progress = { box: null, runTask };
	} );
}

// the box with its 10 lines and its sections: the height of the window of the old test
const tp = usePage( { setup: prepareTask, viewport: { width: 1000, height: 700 } } );

// the height of the first section, open, before the test that folds it: the one that opens it
// again compares with it
let unfoldedHeight = 0;

/**
 * Runs the task in a new box, and waits for its 50 lines and its button OK (5 s).
 */
async function runTask( withError: boolean, withSections: boolean ) {
	await tp.page.evaluate( ( args ) => {
		window.progress.runTask( args.withError, args.withSections );
	}, { withError, withSections } );

	await tp.page.waitForFunction( ( ) => {
		const box = window.progress.box;
		const lines = box.dom.querySelectorAll( "#sub-text .line" ).length;
		const okShown = !!box.query( "#btnbar" ).dom.offsetParent;
		return lines == 50 && okShown;
	}, null, { timeout: 10000 } );
}

/**
 * Closes the box of the task by its button OK.
 */
async function clickOk( ) {
	await tp.page.locator( ".x4progressionbox" ).last( ).locator( "#ok" ).click( );
}

/**
 * The colours of the alerts and of the warnings, read from their variables.
 */
async function themeColors( ) {
	return tp.page.evaluate( ( ) => {
		const probe = document.createElement( "div" );
		document.body.appendChild( probe );

		const read = ( name: string ) => {
			probe.style.backgroundColor = `var(${name})`;
			return getComputedStyle( probe ).backgroundColor;
		};

		const colors = {
			alert: read( "--alert-background" ),
			warning: read( "--warning-background" ),
			alertLight: read( "--alert-background-light" ),
			warningLight: read( "--warning-background-light" ),
		};

		probe.remove( );
		return colors;
	} );
}

/**
 * The height of the lines of a box that has one line: the height of 10 lines, its least.
 */
async function tenLinesHeight( ) {
	return tp.page.evaluate( ( ) => {
		const box = new window.x4.ProgressionBox( "one line" );
		box.show( );
		box.addText( "a line", 100 );

		const height = box.query( "#sub-text" ).dom.offsetHeight;
		box.show( false );
		return height;
	} );
}

/**
 * The first section of the box of the task: open or not, its height.
 */
async function firstSection( ) {
	return tp.page.evaluate( ( ) => {
		const first = window.progress.box.dom.querySelector<HTMLDetailsElement>( "#sub-text details" );
		return { open: first.open, height: Math.round( first.getBoundingClientRect( ).height ) };
	} );
}

test( "the task with errors: its 50 lines in a <pre> of the height of 10 lines, not wrapped, selectable, in a fixed font", async ( ) => {
	const tenLines = await tenLinesHeight( );
	await runTask( true, true );

	const log = await tp.page.evaluate( ( ) => {
		const view = window.progress.box.query( "#sub-text" ).dom;
		const error = view.querySelector( ".line.error" );

		return {
			tag: view.tagName,
			lines: view.textContent.match( /step \d+:/g ).length,
			height: view.offsetHeight,
			wrap: getComputedStyle( view ).whiteSpace,
			select: getComputedStyle( error ).userSelect,
			font: getComputedStyle( view ).fontFamily,
		};
	} );

	assert.equal( log.tag, "PRE" );
	assert.equal( log.lines, 50 );
	assert.equal( log.height, tenLines );
	assert.equal( log.wrap, "pre" );
	assert.equal( log.select, "text" );
	assert.ok( log.font.includes( "monospace" ), log.font );
} );

test( "addSection: 5 sections of 10 lines, open; the title of a section has the icon of its worst line, in its colour", async ( ) => {
	const theme = await themeColors( );

	const sections = await tp.page.evaluate( ( ) => {
		const view = window.progress.box.query( "#sub-text" ).dom;
		const all = [ ...view.querySelectorAll<HTMLDetailsElement>( "details" ) ];

		// the icon in the title: its kind and its colour, "" when it has none
		const alertOf = ( section: HTMLDetailsElement ) => {
			const icon = section.querySelector( "summary .alert" );
			if( !icon.querySelector( "svg" ) ) {
				return "";
			}

			let kind = "?";
			if( icon.classList.contains( "error" ) ) {
				kind = "error";
			}
			else if( icon.classList.contains( "warning" ) ) {
				kind = "warning";
			}

			return kind + " " + getComputedStyle( icon ).color;
		};

		return {
			count: all.length,
			open: all.every( section => section.open ),
			inFirst: all[0].textContent.match( /step \d+:/g ).length,
			alerts: [ alertOf( all[0] ), alertOf( all[1] ), alertOf( all[2] ) ],
		};
	} );

	assert.equal( sections.count, 5 );
	assert.ok( sections.open );
	assert.equal( sections.inFirst, 10 );
	assert.deepEqual( sections.alerts, [ "error " + theme.alert, "", "warning " + theme.warning ] );
} );

test( "an error line and a warning line: no icon, the text and the bar in red or orange, a light background", async ( ) => {
	const theme = await themeColors( );

	const lines = await tp.page.evaluate( ( ) => {
		const view = window.progress.box.query( "#sub-text" ).dom;

		const lookOf = ( line: Element ) => {
			const style = getComputedStyle( line );
			return {
				text: line.textContent,
				icon: !!line.querySelector( "svg" ),
				color: style.color,
				background: style.backgroundColor,
				bar: style.borderLeftColor,
			};
		};

		return {
			error: lookOf( view.querySelector( ".line.error" ) ),
			warning: lookOf( view.querySelector( ".line.warning" ) ),
		};
	} );

	assert.ok( lines.error.text.includes( "cannot be read" ), lines.error.text );
	assert.deepEqual( [ lines.error.icon, lines.error.color, lines.error.bar, lines.error.background ], [ false, theme.alert, theme.alert, theme.alertLight ] );
	assert.ok( lines.warning.text.includes( "empty lines skipped" ), lines.warning.text );
	assert.deepEqual( [ lines.warning.icon, lines.warning.color, lines.warning.bar, lines.warning.background ], [ false, theme.warning, theme.warning, theme.warningLight ] );
} );

test( "every line as wide as the longest one; the long line scrolls, the box keeps its width", async ( ) => {
	const widths = await tp.page.evaluate( ( ) => {
		const box = window.progress.box.dom;
		const view = box.querySelector( "#sub-text" );
		const error = view.querySelector<HTMLElement>( ".line.error" );
		const lines = [ ...view.querySelectorAll<HTMLElement>( ".line" ) ];
		const long = lines.find( line => line.textContent.startsWith( "step 3:" ) );

		return {
			sameWidth: error.offsetWidth === long.offsetWidth,
			wider: error.offsetWidth > view.clientWidth,
			scrolls: view.scrollWidth > view.clientWidth,
			boxWidth: Math.round( box.getBoundingClientRect( ).width ),
		};
	} );

	assert.ok( widths.sameWidth, "the error line is not as wide as the long one" );
	assert.ok( widths.wider, "the lines are not wider than the view" );
	assert.ok( widths.scrolls, "the long line does not scroll" );
	assert.ok( widths.boxWidth <= 600, `the box is ${widths.boxWidth}px wide` );
} );

test( "with a warning and an error: OK without countdown, the counts and the icon of the error on the left of the bar, the title bar in red", async ( ) => {
	const theme = await themeColors( );

	const bar = await tp.page.evaluate( ( ) => {
		const box = window.progress.box.dom;
		const alerts = box.querySelector( "#alerts" );
		const tr = window.x4._tr.global.progression;

		return {
			ok: box.querySelector( "#ok" ).textContent.trim( ),
			alerts: alerts.textContent.trim( ),
			expected: tr.error.replace( "{0}", "1" ) + " / " + tr.warnings.replace( "{0}", "2" ),
			icon: !!alerts.querySelector( "#icon svg" ),
			iconColor: getComputedStyle( alerts.querySelector( "#icon" ) ).color,
			left: alerts.getBoundingClientRect( ).left - box.querySelector( "#btnbar" ).getBoundingClientRect( ).left,
			title: getComputedStyle( box.querySelector( ".caption" ) ).backgroundColor,
		};
	} );

	assert.equal( bar.ok, "OK" );
	assert.equal( bar.alerts, bar.expected );
	assert.ok( bar.icon, "no icon beside the counts" );
	assert.equal( bar.iconColor, theme.alert );
	assert.ok( bar.left < 40, `the counts at ${bar.left}px from the left of the bar` );
	assert.equal( bar.title, theme.alert );
} );

test( "a click on the title of a section folds it", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.progress.box.query( "#sub-text" ).dom.scrollTop = 0;
	} );

	const unfolded = await firstSection( );
	unfoldedHeight = unfolded.height;
	await tp.page.locator( ".x4progressionbox" ).last( ).locator( "details summary" ).first( ).click( );
	const folded = await firstSection( );

	assert.ok( unfolded.open && !folded.open );
	assert.ok( folded.height < unfolded.height / 4, `${unfolded.height}px, folded ${folded.height}px` );
} );

test( "Ctrl+A in the lines, a section folded: its lines are selected too", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.progress.box.query( "#sub-text" ).dom.focus( );
	} );
	await tp.page.keyboard.press( "Control+a" );

	const selected = await tp.page.evaluate( ( ) => {
		const text = document.getSelection( ).toString( );
		const steps = text.match( /step \d+:/g ) ?? [];
		const titles = text.match( /folder \d/g ) ?? [];
		return { steps: steps.length, step1: text.includes( "step 1:" ), titles: titles.length };
	} );

	assert.deepEqual( selected, { steps: 50, step1: true, titles: 5 } );
} );

test( "a second click on the title of a section opens it again", async ( ) => {
	await tp.page.evaluate( ( ) => {
		window.progress.box.query( "#sub-text" ).dom.scrollTop = 0;
	} );

	await tp.page.locator( ".x4progressionbox" ).last( ).locator( "details summary" ).first( ).click( );
	const reopened = await firstSection( );

	await clickOk( );

	assert.ok( reopened.open );
	assert.equal( reopened.height, unfoldedHeight );
} );

test( "without addSection: no section, the 50 lines in the log one after the other", async ( ) => {
	await runTask( true, false );

	const flat = await tp.page.evaluate( ( ) => {
		const view = window.progress.box.query( "#sub-text" ).dom;
		const lines = [ ...view.querySelectorAll( ".line" ) ].map( line => line.textContent );
		return { sections: view.querySelectorAll( "details" ).length, lines };
	} );

	await clickOk( );

	assert.equal( flat.sections, 0 );
	assert.equal( flat.lines.length, 50 );
	assert.ok( flat.lines[0].startsWith( "step 1:" ), flat.lines[0] );
	assert.ok( flat.lines[49].startsWith( "step 50:" ), flat.lines[49] );
} );

test( "clear( ): no line nor error left, no count nor icon, the title bar back in its colour", async ( ) => {
	const theme = await themeColors( );

	const cleared = await tp.page.evaluate( ( ) => {
		const box = new window.x4.ProgressionBox( "cleared" );
		const titleColor = ( ) => getComputedStyle( box.query( ".caption" ).dom ).backgroundColor;
		window.progress.box = box;

		box.show( );
		box.addError( "an error", 50 );
		const titleError = titleColor( );

		box.clear( );
		box.addText( "a line", 100 );
		box.done( );

		return {
			text: box.query( "#sub-text" ).dom.textContent,
			alerts: box.query( "#alerts" ).dom.textContent,
			noIcon: box.query( "#alerts #icon" ).hasClass( "empty" ),
			titleError,
			titleCleared: titleColor( ),
		};
	} );

	assert.equal( cleared.text, "a line" );
	assert.equal( cleared.alerts, "" );
	assert.ok( cleared.noIcon, "an icon beside OK" );
	assert.equal( cleared.titleError, theme.alert );
	assert.notEqual( cleared.titleCleared, theme.alert );
} );

test( "without error: OK counts the seconds, the box closes at 0", async ( ) => {
	// the box of clear( ), done( ) called
	const first = await tp.page.evaluate( ( ) => {
		return window.progress.box.query( "#ok" ).dom.textContent.trim( );
	} );

	const counted = await tp.page.waitForFunction( ( ) => {
		return window.progress.box.query( "#ok" ).dom.textContent.trim( ) == "OK (3s)";
	}, null, { timeout: 3000 } ).then( ( ) => true, ( ) => false );
	const closed = await tp.page.waitForFunction( ( ) => {
		return !window.progress.box.dom.offsetParent;
	}, null, { timeout: 5000 } ).then( ( ) => true, ( ) => false );

	assert.equal( first, "OK (5s)" );
	assert.ok( counted, "OK did not count down to 3s" );
	assert.ok( closed, "the box is still open" );
} );

test( "two warnings: OK waits too, without countdown; their count beside it, the icon in orange", async ( ) => {
	const theme = await themeColors( );

	const warned = await tp.page.evaluate( ( ) => {
		const box = new window.x4.ProgressionBox( "warned" );
		box.show( );
		box.addWarning( "a warning", 50 );
		box.addWarning( "a second warning", 60 );
		box.done( );

		const result = {
			ok: box.query( "#ok" ).dom.textContent.trim( ),
			alerts: box.query( "#alerts" ).dom.textContent.trim( ),
			expected: window.x4._tr.global.progression.warnings.replace( "{0}", "2" ),
			iconColor: getComputedStyle( box.query( "#alerts #icon" ).dom ).color,
		};

		box.show( false );
		return result;
	} );

	assert.equal( warned.ok, "OK" );
	assert.equal( warned.alerts, warned.expected );
	assert.equal( warned.iconColor, theme.warning );
} );

test( "50 lines: all of them, the last one shown, the height of 10 lines kept; a string is text, an UnsafeHtml html", async ( ) => {
	const tenLines = await tenLinesHeight( );

	const fifty = await tp.page.evaluate( ( ) => {
		const { ProgressionBox, unsafe } = window.x4;
		const box = new ProgressionBox( "fifty" );
		window.progress.box = box;
		box.show( );

		for( let i = 1; i <= 50; i++ ) {
			if( i == 20 ) {
				box.addWarning( `line ${i}: a warning`, i * 2 );
			}
			else if( i == 30 ) {
				box.addError( `line ${i}: an error`, i * 2 );
			}
			else if( i == 40 ) {
				box.addText( unsafe`line ${i}: <b>bold</b>`, i * 2 );
			}
			else if( i == 41 ) {
				box.addText( `line ${i}: <b>as written</b>`, i * 2 );
			}
			else {
				box.addText( `line ${i}`, i * 2 );
			}
		}

		const view = box.query( "#sub-text" ).dom;
		const lines = [ ...view.querySelectorAll( ".line" ) ].map( line => line.textContent );

		return {
			lines: lines.length,
			last: lines[lines.length - 1],
			height: view.offsetHeight,
			scrollHeight: view.scrollHeight,
			atBottom: view.scrollTop + view.clientHeight >= view.scrollHeight - 1,
			bold: view.querySelector( "b" )?.textContent === "bold",
			written: view.textContent.includes( "line 41: <b>as written</b>" ),
		};
	} );

	assert.equal( fifty.lines, 50 );
	assert.equal( fifty.last, "line 50" );
	assert.ok( fifty.atBottom, "the last line is not shown" );
	assert.equal( fifty.height, tenLines );
	assert.ok( fifty.height < fifty.scrollHeight );
	assert.ok( fifty.bold, "the UnsafeHtml is not html" );
	assert.ok( fifty.written, "the string is not text" );
} );

test( "50 lines: the wheel over them scrolls them up", async ( ) => {
	const view = tp.page.locator( ".x4progressionbox" ).last( ).locator( "#sub-text" );
	const box = await view.boundingBox( );

	await tp.page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
	await tp.page.mouse.wheel( 0, -200 );

	const scrolled = await tp.page.waitForFunction( ( ) => {
		const view = window.progress.box.query( "#sub-text" ).dom;
		return view.scrollTop + view.clientHeight < view.scrollHeight - 50;
	}, null, { timeout: 1000 } ).then( ( ) => true, ( ) => false );

	assert.ok( scrolled );
} );

test( "50 lines: Ctrl+A in the lines selects them only", async ( ) => {
	await tp.page.locator( ".x4progressionbox" ).last( ).locator( "#sub-text" ).click( );
	await tp.page.keyboard.press( "Control+a" );

	const selected = await tp.page.evaluate( ( ) => {
		// the text of each line, a line break between them
		const text = document.getSelection( ).toString( ).replace( /\n$/, "" );
		const view = window.progress.box.query( "#sub-text" ).dom;
		const lines = [ ...view.querySelectorAll( ".line" ) ].map( line => line.textContent );

		window.progress.box.show( false );
		return { same: text === lines.join( "\n" ), lines: text.split( "\n" ).length };
	} );

	assert.deepEqual( selected, { same: true, lines: 50 } );
} );
