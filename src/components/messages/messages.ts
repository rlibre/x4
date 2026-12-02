/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file messages.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// The boxes of messages: MessageBox, InputBox, PromptBox, ProgressionBox.

// ### MESSAGEBOX ###############################################################################

import { _tr } from '../../core/core_i18n';
import { asap, sprintf, unsafeHtml, UnsafeHtml } from '../../core/core_tools';

import { HBox, VBox } from '../boxes/boxes';
import { Icon } from '../icon/icon';
import { Label, SimpleText } from '../label/label';
import { Dialog, DialogProps } from "../dialog/dialog"
import { Form } from '../form/form';
import { BtnGroupItem } from '../btngroup/btngroup';
import { Input } from '../input/input';
import { Button } from '../button/button';
import { Component } from '../../core/component';
import { Progress } from '../components.js';
import icons from '../assets/icons';

import "./messages.module.scss";

import error_icon from "./circle-exclamation.svg";
import question_icon from "./circle-question.svg";

import pen_icon from "./pen-field.svg";
import spinner from "./spinner.svg"

/**
 * Properties of a message box: its text and a callback of its buttons. MessageBox takes
 * DialogProps and reads neither.
 */
export interface MessageBoxProps extends DialogProps {
	message: string;
	click: (button: string) => void;		// a callback with the name of a button
}

/**
 * A modal box that shows a message, the icon of an error or a question, and buttons:
 * MessageBox.show( ), or MessageBox.showAsync( ) that gives the button clicked.
 *
 * @cssvar
 * ```
 * --msgbox-caption-background
 * --msgbox-caption-color
 * --msgbox-icon-color
 * --msgbox-question-icon-color
 * --msgbox-icon-mark-color
 * --msgbox-question-icon-mark-color
 * --msgbox-log-background
 * --msgbox-log-border
 * --msgbox-log-border-focus
 * --msgbox-log-error-color
 * --msgbox-log-error-background
 * --msgbox-log-warning-color
 * --msgbox-log-warning-background
 * --msgbox-log-scrollbar
 * ```
 * --msgbox-caption-* and --msgbox-icon-color are the ones of an error; a question, an InputBox
 * and a PromptBox have the title bar of a Dialog and their icon in --msgbox-question-icon-color.
 * The "!" of an error and the "?" of a question are drawn in the disc of their icon, in
 * --msgbox-icon-mark-color and --msgbox-question-icon-mark-color.
 * The buttons of an error are in the colours of the alerts (--alert-*): a filled one, the border
 * of an outline one that has the focus.
 */
export class MessageBox extends Dialog<DialogProps>
{
	static classPrefix = "x4";

	/**
	 * Makes the box from the props of a Dialog; show( ) and showAsync( ) build them.
	 */
	constructor(props: DialogProps) {
		super(props);
	}

	/**
	 * Builds the box, not shown. By default: the kind "error", the title of an error, the
	 * buttons OK and Cancel.
	 */
	static #create( msg: string | UnsafeHtml, buttons: BtnGroupItem[], title: string, icon_type: "error" | "question" ) {

		// the icon of its kind
		let icon = error_icon;
		switch( icon_type ) {
			case "question": {
				icon = question_icon;
				break;
			}
		}

		// the kind as a class: an error has its own title bar
		const box = new MessageBox({
			cls: icon_type ?? "error",
			modal: true,
			title: title ?? _tr.global.error,
			movable: true,
			form: new Form( {
				content: [
					new HBox( {
						content: [
							new Icon( { iconId: icon }),
							new Label( { text: msg } ),
						]
					}),
				]
			}),
			buttons: buttons ?? [ "ok.outline","cancel.outline" ]
		});

		return box;
	}

	/**
	 * Shows a message box; any button closes it. Its "btnclick" tells which one.
	 */
	static show( msg: string | UnsafeHtml, buttons?: BtnGroupItem[], title?: string, icon_type?: "error" | "question" ): MessageBox {

		// any button closes it at the next frame, after the other listeners of the click
		const box = this.#create( msg, buttons, title, icon_type );
		box.on( "btnclick", ( ev ) => {
			asap( ( ) => {
				box.close() 
			});
		});

		box.show();
		return box;
	}

	/**
	 * Shows a message box and closes it at the first button.
	 * @returns the name of the button clicked; null when it is closed without one.
	 */
	static async showAsync( msg: string | UnsafeHtml, buttons?: BtnGroupItem[], title?: string, icon_type?: "error" | "question" ) : Promise<string> {

		return new Promise( (resolve, reject ) => {
			// at the next frame, a button gives its name and closes the box
			const box = this.#create( msg, buttons, title, icon_type );
			box.on( "btnclick", ( ev ) => {
				asap( ( ) => {
					resolve( ev.button );
					box.close()
				});
			});

			// closed without a button (Escape, the close box): nothing was chosen
			box.on( "closed", ( ) => resolve( null ) );

			box.show();
		} );

	}
}

// ### INPUT ###############################################################################

/**
 * Options of the field of an InputBox.
 */
interface InputOptions {
	password?: boolean;		// true: the text is hidden (default false)
	trim?: boolean;			// true: the value has no spaces around it (default true)
}

/**
 * A modal box that asks for one line of text: InputBox.showAsync( ).
 */
export class InputBox extends Dialog<DialogProps>
{
	static classPrefix = "x4";

	/**
	 * Makes the box from the props of a Dialog; showAsync( ) builds them.
	 */
	constructor(props: DialogProps) {
		super(props);
	}

	/**
	 * Returns the text of its field.
	 */
	getValue( ) {
		const input = this.query<Input>( "input" );
		return input.getValue( );
	}

	/**
	 * Builds the box, not shown: the message above a field that holds value, the buttons OK
	 * (the default) and Cancel.
	 */
	static #create( msg: string | UnsafeHtml, value: string, title: string, options?: InputOptions ) {

		options = {trim: true, password: false, ...options };

		const box = new InputBox({
			modal: true,
			title,
			movable: true,
			form: new Form( {
				content: [
					new HBox( {
						content: [
							new Icon( { iconId: pen_icon }),
							new VBox( { flex: 1, content: [
								new Label( { text: msg } ),
								new Input( { value, type: options.password ? "password" : "text", trim: options.trim } )
							]})
						]
					}),
				]
			}),
			buttons: [ "ok.outline.default","cancel.outline" ]
		});
	
		return box;
	}

	/**
	 * Shows the box and closes it at the first button.
	 * @returns the text entered on OK; null on another button or when closed without one.
	 */
	static async showAsync( msg: string | UnsafeHtml, value: string, title?: string, options?: InputOptions ) : Promise<string> {

		return new Promise( (resolve, _reject ) => {

			const box = this.#create( msg, value, title, options );

			// at the next frame, OK gives the text, another button null, and the box closes
			box.on( "btnclick", ( ev ) => {
				asap( ( ) => {
					resolve( ev.button=="ok" ? box.getValue( ) : null );
					box.close()
				});
			});

			// closed without a button (Escape, the close box): nothing was chosen
			box.on( "closed", ( ) => resolve( null ) );

			box.show();
		} );

	}
}

// ### PROMPT ###############################################################################

/**
 * A modal box that shows a message above an editor, any component:
 * PromptBox.show( ) or PromptBox.showAsync( ).
 */
export class PromptBox extends Dialog<DialogProps>
{
	static classPrefix = "x4";

	/**
	 * Makes the box from the props of a Dialog; show( ) and showAsync( ) build them.
	 */
	constructor(props: DialogProps) {
		super(props);
	}

	/**
	 * Builds the box, not shown: the message above the editor, the buttons OK (the default)
	 * and Cancel.
	 */
	static #create( msg: string | UnsafeHtml, editor: Component, title: string ) {
		const box = new PromptBox({ 
			modal: true,
			title,
			movable: true,
			form: new Form( {
				content: [
					new HBox( {
						content: [
							new Icon( { iconId: pen_icon }),
							new VBox( { flex: 1, cls: "right", content: [
								new Label( { text: msg } ),
								editor
							]})
						]
					}),
				]
			}),
			buttons: [ "ok.outline.default","cancel.outline" ]
		});
	
		return box;
	}

	/**
	 * Shows the box and closes it at the first button; the value stays in the editor.
	 * @returns the name of the button clicked; null when it is closed without one.
	 */
	static async showAsync( msg: string | UnsafeHtml, editor: Component, title?: string ) : Promise<string> {

		return new Promise( (resolve ) => {

			const box = this.#create( msg, editor, title );

			// at the next frame, a button gives its name and closes the box
			box.on( "btnclick", ( ev ) => {
				asap( ( ) => {
					resolve( ev.button );
					box.close()
				});
			});

			// closed without a button (Escape, the close box): nothing was chosen
			box.on( "closed", ( ) => resolve( null ) );

			box.show();
		} );
	}

	/**
	 * Shows the box; at each button, callback gets its name and the box closes unless it
	 * returns false (or a promise of false).
	 */
	static show(  msg: string | UnsafeHtml, editor: Component, title: string, callback: ( btn: string ) => boolean | Promise<boolean> | Promise<void> ) {

		const box = this.#create( msg, editor, title );

		// at the next frame, the callback decides; the box stays open on false
		box.on( "btnclick", ( ev ) => {
			asap( async ( ) => {
				if( await callback( ev.button )!==false ) {
					box.close() 
				}
			});
		});

		box.show();
	}
}

// ### PROGRESS ###############################################################################

/**
 * A modal box that follows a long task: a title, a bar, and the lines of what is done
 * in a <pre>, in a fixed font, a <div> each: a string is text, an UnsafeHtml is html. An
 * error, a warning are coloured on all their width, a bar on their left. addSection puts
 * the lines that follow in a section that folds. Ctrl+A selects the lines.
 * done( ) shows its button OK: after an error or a warning it waits for it, their counts
 * on the left of the bar; else it closes the box after 5s, the seconds left in the button.
 */
export class ProgressionBox  extends Dialog {
	static classPrefix = "x4";

	#errors = 0;				// the errors added: done( ) then waits for OK
	#warnings = 0;				// the warnings added: done( ) then waits for OK

	#section: Component;		// the last section (a <details>): the lines go in it

	/**
	 * Builds the box, not shown: the title in its body (its caption is empty), the bar at 0,
	 * no line, no button.
	 */
	constructor( title: string ) {
		super( {
			modal: true,
			title: null,
			sizable: true,
			movable: true,
			form: new Form( {
				content: [
					new HBox( {
						content: [
							new Icon( { iconId: spinner }),
							new VBox( { flex: 1, cls: "right", content: [
								new SimpleText( { id: "title", text: title } ),
								new Progress( { id:"prog", min: 0, max: 100, value: 0 } ),
								new Component( { tag: "pre", id: "sub-text", attrs: { tabindex: 0 }, dom_events: {
									keydown: ( ev ) => this.#on_log_key( ev ),
								} } ),
							]})
						]
					}),
				]
			}),
			buttons: [ new Label( { id: "alerts", text: "" } ), "-", "ok.outline.default" ]
		});

		// the button OK appears with done( )
		this.query("#btnbar").show( false );

		// OK: closed at once, the countdown stopped
		this.on("btnclick", ( ) => {
			this.clearInterval( "close" );
			this.show( false );
		} );
	}

	/**
	 * Adds a line at the end and sets the bar.
	 * @param perc - the value of the bar, 0 to 100.
	 */
	addText( text: string | UnsafeHtml, perc: number ) {
		this.#addLine( text );
		this.query<Progress>( "#prog").setValue( perc );
	}

	/**
	 * Adds a line at the end, in the colours of an error, and sets the bar (perc: 0 to 100).
	 * done( ) then waits for the button OK.
	 */
	addError( text: string | UnsafeHtml, perc: number ) {
		this.#addLine( text, "error" );
		this.query<Progress>( "#prog").setValue( perc );
		this.addClass( "error" );		// the title bar of an error of MessageBox

		this.#errors++;
	}

	/**
	 * Adds a line at the end, in the colours of a warning, and sets the bar (perc: 0 to 100).
	 * done( ) then waits for the button OK.
	 */
	addWarning( text: string | UnsafeHtml, perc: number ) {
		this.#addLine( text, "warning" );
		this.query<Progress>( "#prog").setValue( perc );

		this.#warnings++;
	}

	/**
	 * Adds a section at the end, open, and sets the bar (perc: 0 to 100): the lines that
	 * follow go in it. A click on its title folds it; its title has the icon of the worst of
	 * its lines (an error, a warning).
	 */
	addSection( title: string | UnsafeHtml, perc: number ) {
		// its title: the place of the icon, empty until an error or a warning, then the text
		const summary = new Component( { tag: "summary", content: new Component( { tag: "span", cls: "alert" } ) } );
		summary.appendContent( title );

		this.#section = new Component( { tag: "details", attrs: { open: true }, content: summary } );

		// at the end of the log, shown
		const log = this.query( "#sub-text" );
		log.appendContent( this.#section );
		log.dom.scrollTop = log.dom.scrollHeight;
		this.query<Progress>( "#prog").setValue( perc );
	}

	/**
	 * Puts the text in place of all the lines and sections, and sets the bar (perc: 0 to 100);
	 * the counts of errors and warnings are kept.
	 */
	setText( text: string | UnsafeHtml, perc: number ) {
		this.#section = null;
		this.query( "#sub-text" ).setContent( text );
		this.query<Progress>( "#prog").setValue( perc );
	}

	/**
	 * Back to the start: no line, no error, no button OK, no countdown; the bar keeps its value.
	 */
	clear( ) {
		this.#errors = 0;
		this.#warnings = 0;
		this.clearInterval( "close" );
		this.query( "#btnbar" ).show( false );
		this.removeClass( "error" );
		this.query<Label>( "#alerts" ).setText( "" );
		this.query<Label>( "#alerts" ).setIcon( null );
		this.#section = null;
		this.query( "#sub-text" ).clearContent( );
	}

	/**
	 * Adds a line after the others (in the last section) and scrolls to it: a <div>, of the
	 * class of its kind for an error, a warning.
	 */
	#addLine( text: string | UnsafeHtml, kind?: "error" | "warning" ) {
		// in the last section, if any
		const log = this.query( "#sub-text" );
		const target = this.#section ?? log;

		target.appendContent( new Component( { cls: kind ? "line " + kind : "line", content: text } ) );

		// the title of the section: the icon of the worst, in its colour
		const alert = this.#section?.query( ".alert" );
		if( kind && alert && !alert.hasClass( "error" ) ) {
			alert.setClass( "warning", kind=="warning" );
			alert.setClass( "error", kind=="error" );
			alert.setContent( unsafeHtml( kind=="error" ? icons.danger : icons.warning ) );
		}

		// the last line shown
		log.dom.scrollTop = log.dom.scrollHeight;
	}

	/**
	 * Ctrl+A (Cmd+A) in the log selects its lines only, not the whole page.
	 */
	#on_log_key( ev: KeyboardEvent ) {
		if( ( ev.ctrlKey || ev.metaKey ) && ev.key.toLowerCase( )=="a" ) {
			document.getSelection( ).selectAllChildren( ev.currentTarget as HTMLElement );
			ev.preventDefault( );
		}
	}

	/**
	 * The task is over: the button OK is shown. After an error or a warning it waits for
	 * a click, their counts on the left of the bar ("2 errors / 1 warning"); without one it counts the
	 * seconds left, "OK (5s)", and closes the box at 0.
	 */
	done( ) {
		const ok = this.query<Button>( "#ok" );
		this.query( "#btnbar" ).show( true );

		// an error or a warning: their counts, and OK waits for a click
		if( this.#errors || this.#warnings ) {
			const tr = _tr.global.progression;
			const counts = [];
			if( this.#errors ) {
				counts.push( sprintf( this.#errors>1 ? tr.errors : tr.error, this.#errors ) );
			}

			if( this.#warnings ) {
				counts.push( sprintf( this.#warnings>1 ? tr.warnings : tr.warning, this.#warnings ) );
			}

			// on the left, the icon of the worst
			const alerts = this.query<Label>( "#alerts" );
			alerts.setText( counts.join( " / " ) );
			alerts.setIcon( this.#errors ? icons.danger : icons.warning );
			alerts.setClass( "error", this.#errors>0 );
			alerts.setClass( "warning", this.#errors==0 );

			ok.setText( _tr.global.ok );
			return;
		}

		// else a countdown of 5s in the button, then the box closes
		let left = 5;
		ok.setText( `${_tr.global.ok} (${left}s)` );

		this.setInterval( "close", 1000, ( ) => {
			left--;
			if( left>0 ) {
				ok.setText( `${_tr.global.ok} (${left}s)` );
			}
			else {
				this.clearInterval( "close" );
				this.show( false );
			}
		} );
	}
}