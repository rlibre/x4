/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file dialog.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Form } from "../form/form.js"
import { PopupEvents, PopupProps, Popup } from '../popup/popup';
import { BtnGroup, BtnGroupItem } from "../btngroup/btngroup"
import { HBox } from '../boxes/boxes';
import { Label } from '../label/label';
import { CoreEvent, EventCallback } from '../../core/core_events';
import { asap, getFocusableElements, IComponentInterface, isString, ITabHandler } from '../../core/core_tools';
import { ComponentEvent } from '../../core/component';
import { Button } from '../button/button';
import icons from "../assets/icons"
import "./dialog.module.scss"

export interface DialogProps extends PopupProps {
	icon?: string;					// the icon of the caption
	title: string;
	form?: Form;					// the form to show; default: a Form of props.content
	buttons: BtnGroupItem[];		// the buttons at the bottom
	closable?: boolean | string;	// a close box; a string: the close box and Escape fire btnclick with it instead of closing
	modal?: boolean;				// default true
	btnclick?: EventCallback<EvBtnClick>;
}

export interface EvBtnClick extends CoreEvent {
	button: string;		// the name of the button
}

interface DialogEvents extends PopupEvents {
	btnclick: EvBtnClick;
	close: ComponentEvent;
}

/**
 * @cssvar
 * ```
 * --color-dialog-caption
 * --color-dialog-caption-text
 * --color-dialog-background
 * --color-dialog-border
 * ```
 */
export class Dialog<P extends DialogProps = DialogProps, E extends DialogEvents = DialogEvents> extends Popup<P, E> {
	static classPrefix = "x4";

	#form: Form;		// holds the content, between the caption and the buttons
	#title: Label;		// the title in the caption

	/**
	 * A caption (icon, title, close box), the form, then the buttons. Not shown until show( )
	 * or showAsync( ).
	 */
	constructor(props: P) {
		// content is the content of its form
		super({ tag: "dialog", modal: true, ...props, content: undefined });

		this._ismodal = this.props.modal;

		this.mapPropEvents(props, "btnclick");

		// a button of the bar fires btnclick with its name
		this.appendContent([
			new HBox({
				cls: "caption caption-element",
				content: [
					this.#title = new Label({
						id: "title",
						icon: props.icon,
						text: props.title
					}),
					props.closable ? new Button({
						id: "closebox",
						icon: icons.close_box,
						tabindex: -1,
						click: () => { 
							if( isString(props.closable) ) {
								this.fire("btnclick", { button: props.closable } );
							}
							else {
								// closed without btnclick
								this.close( );
							}
						}
					}) : null,
				]
			}),
			this.#form = props.form ? props.form : new Form({ content: props.content }),
			new BtnGroup({
				id: "btnbar",
				items: props.buttons,
				btnclick: (ev) => {
					this.fire("btnclick", ev)
				}
			})
		]);

		this.setAria( "role", "dialog" );
		this.setAria( "aria-describedby", props.title );

		// Escape closes it, even without close box (closable a string: btnclick instead);
		// Enter clicks the default button
		this.addDOMEvent("keydown", (ev) => {

			if (ev.key == 'Escape') {
				// todo cancel
				ev.preventDefault();
				ev.stopPropagation();

				if( isString(props.closable) ) {
					this.fire("btnclick", { button: props.closable } );
				}
				else {
					// closed without btnclick
					this.close( );
				}
			}
			else if (ev.key == 'Enter') {
				// in a text of several lines Enter is a new line: Ctrl+Enter (Cmd+Enter) validates
				const target = ev.target as HTMLElement;
				if( ( target.tagName==="TEXTAREA" || target.isContentEditable ) && !ev.ctrlKey && !ev.metaKey ) {
					return;
				}

				// without a default button, Enter is left to the field
				const def = this.query<Button>('button.default');
				if (def) {
					ev.preventDefault();
					ev.stopPropagation();

					def.click();
				}
			}
		})

	}

	/**
	 * Opens it, centered, or closes it (false); each time it opens, the focus goes on its
	 * first field.
	 */
	override show( show = true ): this {
		super.show( show );
		// later: once it is shown and laid out
		if( show ) {
			asap( ( ) => this.#focusNext( true ) );
		}

		return this;
	}

	/**
	 * Moves the focus to the next (next false: previous) focusable element of the dialog,
	 * looping at the ends; from outside, to the first one.
	 * @returns false when no element took the focus
	 */
	#focusNext( next: boolean) : boolean {

		const focusable = getFocusableElements( this.dom );

		if (!focusable.length) {
			return false;
		}
		else {
			// past an end: back to the other end
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			const active = document.activeElement;

			let newf: HTMLElement;
			if (!next && active === first) {
				newf = last as HTMLElement;
			}
			else if (next && active === last) {
				newf = first as HTMLElement;
			}
			else {
				// the focus outside the dialog (-1): next is the first one
				const idx = focusable.indexOf(active);
				if (!next) {
					newf = focusable[idx - 1] as HTMLElement;
				}
				else {
					newf = focusable[idx + 1] as HTMLElement
				}
			}

			if (newf) {
				newf.focus();
				return true;
			}

			return false;
		}
	}

	/**
	 * Replaces the form of the dialog by another one.
	 */
	override setContent(form: Form) {
		this.dom.replaceChild(form.dom,this.#form.dom);
		this.#form = form;
	}

	/**
	 * The form that holds the content.
	 */
	getForm() {
		return this.#form;
	}

	/**
	 * The values of the form (see Form.getValues).
	 */
	getValues() {
		return this.#form.getValues();
	}

	/**
	 * Validates the form (see Form.validate).
	 */
	validate( ) {
		return this.#form.validate( );
	}

	/**
	 * The button of the bar with this name.
	 */
	getButton(name: string) {
		const btns = this.getBtnBar( );
		return btns.getButton(name);
	}

	/**
	 * "tab-handler": Tab and Shift+Tab loop over the focusable elements of the dialog.
	 */
	override queryInterface<T extends IComponentInterface>( name: string ): T {
		if( name=="tab-handler" ) {
			const i: ITabHandler = {
				focusNext: ( n: boolean ) => {
					return this.#focusNext( n );
				}
			};

			return i as unknown as T;
		}
		
		return super.queryInterface( name );
	}

	/**
	 * Changes the title of the caption.
	 */
	setTitle( title: string ) {
		this.#title.setText( title );
		this.setAria( "aria-describedby", title );
	}

	/**
	 * The bar of the buttons, at the bottom.
	 */
	getBtnBar( ) {
		return this.query<BtnGroup>("#btnbar");
	}

	/**
	 * Opens the dialog and waits: resolves with the name of the button clicked, null when it is
	 * closed without one. Every button closes it: a btnclick handler cannot keep it open.
	 * The same dialog can be opened again by showAsync: each opening resolves with its own button.
	 */
	async showAsync( ) : Promise<string> {

		return new Promise( (resolve ) => {

			// the end of this opening: its two listeners taken off, a next showAsync has its own
			const end = ( button: string ) => {
				onButton.off( );
				onClosed.off( );
				resolve( button );
			};

			// a button: its name, then closed, once every btnclick handler has run
			const onButton = this.on( "btnclick", ( ev ) => {
				asap( ( ) => {
					end( ev.button );
					this.close( );
				});
			});

			// closed without a button (Escape, the close box): nothing was chosen
			const onClosed = this.on( "closed", ( ) => end( null ) );

			this.show();
		} );
	}

}
