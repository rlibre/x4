/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file btngroup.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, ComponentProps, Flex, Space } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { isString } from '../../core/core_tools';
import { _tr } from '../../core/core_i18n'

import { Button } from '../button/button';
import { Box } from '../boxes/boxes';
import { Label } from '../label/label';
import { EvBtnClick } from '../dialog/dialog';

import "./btngroup.module.scss"
import { Input } from '../components';

/**
 * A predefined button, its label translated: "ok", or "ok.<option>.<option>..." where an
 * option is "default", "autofocus", "disabled" or a class name.
 */
type predefined =		`ok${ "" | `.${string}`}` 
					| 	`cancel${ "" | `.${string}`}` 
					| 	`yes${ "" | `.${string}`}`
					|	`no${ "" | `.${string}`}`
					| 	`retry${ "" | `.${string}`}`
					| 	`abort${ "" | `.${string}`}`
					| 	`save${ "" | `.${string}`}`
					| 	"-" | ">>"	// - = Flex
					|   "~";		// space

export type BtnGroupItem = predefined | Button | Label | Input;

interface BtnGroupEvents extends ComponentEvents {
	btnclick: EvBtnClick;		// a button of the group was clicked; button: its id
}

interface BtnGroupProps extends Omit<ComponentProps,"content"> {
	align?: "left" | "center" | "right";	// left default
	vertical?: boolean;						// true: the buttons are stacked
	items: BtnGroupItem[];
	reverse?: boolean,						// true: the items in the reverse order, the last one first
	btnclick?: EventCallback<EvBtnClick>;
}

/**
 * A row (or a column) of buttons; a click on one fires `btnclick` with its id.
 *
 * @cssvar
 * ```
 * --btngroup-background
 * ```
 * a packed group draws its buttons with the --ol-button-* variables of Button
 */
export class BtnGroup extends Box<BtnGroupProps,BtnGroupEvents> {
	static classPrefix = "x4";

	/**
	 * Builds the group with the buttons of props.items.
	 */
	constructor( props: BtnGroupProps ) {
		super( props );

		// alignment and direction, then the buttons
		if( props.align ) {
			this.addClass( "align-"+props.align );
		}

		this.addClass( props.vertical ? "x4vbox" : "x4hbox" );

		if( props.items ) {
			this.setButtons( props.items );
		}

		this.mapPropEvents( props, "btnclick" );
	}

	/**
	 * Replaces the content by these items: predefined names become buttons, "-" or ">>" a
	 * flexible space, "~" a 1em space; components are added as they are.
	 */
	setButtons( btns: BtnGroupItem[] ) {

		this.clearContent( );

		const childs: Component[] = [];

		// true when value is in options; it is then taken out of them
		const hasOption = ( options: string[], value: string ) => {
			const idx = options.indexOf( value );
			if( idx>=0 ) {
				options.splice( idx, 1 );
				return true;
			}
		}

		// each item becomes a component, in the order given
		btns?.forEach( (b: string | Component) => {

			if( b==="-" || b===">>" ) {
				b = new Flex( );
			}
			else if( b=='~' ) {
				b = new Space( "1em" );
			}
			else if( isString(b) ) {
				// a predefined name: its translated label, then its options after the dots
				let title: string;

				const nm = (b as predefined);

				let [txt,...def] = nm.split( "." );

				switch( txt as predefined ) {
					case "ok": {
						title = _tr.global.ok;
						break;
					}
					case "cancel": {
						title = _tr.global.cancel;
						break;
					}
					case "abort": {
						title = _tr.global.abort;
						break;
					}
					case "no": {
						title = _tr.global.no;
						break;
					}
					case "yes": {
						title = _tr.global.yes;
						break;
					}
					case "retry": {
						title = _tr.global.retry;
						break;
					}
					case "save": {
						title = _tr.global.save;
						break;
					}
				}

				// its id is the name, given back by btnclick
				b = new Button( { id: txt, label: title, click: ( ) => {
					this.fire( "btnclick", {button:txt as string} )
				} } );

				if( hasOption( def, "default" ) ) {
					b.addClass( 'default' );
				}

				if( hasOption( def, "autofocus" ) ) {
					b.setAttribute( 'autofocus', true );
				}
				
				if( hasOption( def, "disabled" ) ) {
					b.enable( false );
				}

				// the options left are class names
				b.addClass( def.join(" ") );
			}
			else if( b instanceof Button ) {
				// a button with an id and no click of its own fires btnclick too
				const btn = b as Button;
				if( !btn.props.click && btn.props.id ) {
					btn.on( "click", ( ) => {
						this.fire( "btnclick", { button: btn.props.id} );
					} );
				}
			}

			childs.push( b );
		});

		// reverse: the last item first, in the page too (Tab follows the order shown)
		if( this.props.reverse ) {
			childs.reverse( );
		}

		super.setContent( childs );
	}

	/**
	 * Gives the button of that id (a predefined button's id is its name); null if none.
	 */
	getButton( id: string ) {
		return this.query<Button>( '#'+id );
	}
}