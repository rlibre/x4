/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file notification.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { ComponentProps } from '../../core/component';
import { asap, Rect, UnsafeHtml } from '../../core/core_tools';

import { Popup } from '../popup/popup';
import { HBox, VBox } from '../boxes/boxes';
import { Icon } from '../icon/icon';
import { Label } from '../label/label';
import { Button } from '../button/button';

import icons from "../assets/icons"

import "./notification.module.scss";

/**
 * Properties for the {@link Notification} component.
 */
interface NotificationProps extends ComponentProps {
	/** true: a turning loading icon, by default. */
	loading?: boolean;
	/** The icon shown, in place of the one of loading or mode. */
	iconId?: string;
	/** true: a button closes it. */
	closable?: boolean;
	/** The colors and the default icon; none: the accent color and a check mark. */
	mode?: "success" | "danger";

	/** Shown in bold above the text; no title line when empty. */
	title: string;
	text: string | UnsafeHtml;
}

/**
 * A message shown at the bottom right of the window; the notifications shown are stacked
 * upwards, the oldest at the bottom.
 *
 * @example:
 * const not = new Notification( { title: "Yooo", text: "You win !", mode: "danger" })
 * not.display( 3 )
 *
 * @cssvar
 * ```
 * --notification-border
 * --notification-background
 * --notification-title-color
 * --notification-text-color
 * --notification-button-color
 * --notification-icon-default
 * --notification-icon-success
 * --notification-icon-danger
 * ```
 */
export class Notification extends Popup {
	static classPrefix = "x4";

	static #list = new Set<Notification>( );		// the notifications displayed, the oldest first

	/**
	 * Builds the notification: its icon, title, text, and close button when closable; it is
	 * shown by display.
	 */
	constructor( props: NotificationProps ) {
		super( props );

		// the icon given, else the one of loading, danger, or success
		let icon = props.iconId;
		if( !icon ) {
			if( props.loading ) {
				icon = icons.loading;
			}
			else if( props.mode=="danger" ) {
				icon = icons.danger;
			}
			else {
				icon = icons.checked;
			}
		}

		// the mode gives the colors
		this.addClass( props.mode );

		// the icon of loading turns (x4rotate, base.scss)
		const _icon = new Icon( { iconId: icon } );
		if( props.loading ) {
			_icon.addClass( "x4rotate" );
		}

		// the icon, the title and the text, then the close button
		this.setContent( new HBox( {
			content: [
				_icon,
				new VBox( { cls: "body", content: [ 
					props.title ? new Label( { cls: "title", text: props.title } ) : null,
					new Label( { cls: "text", text: props.text } ),
				] }),
				props.closable ? new Button( { cls: "outline", icon: icons.close_box, click: ( ) => {
					this.close( );
				} } ) : null
			]
		}) );
	}

	/**
	 * Closes it; the notifications above it move down.
	 */
	close( ) {
		// the others are placed again before the next repaint
		Notification.#list.delete( this );
		asap( ( ) => Notification.updatePositions( ) )

		// its timer of display is stopped
		this.clearTimeout( "close" );
		super.close( );
	}

	/**
	 * Shows it at the bottom right of the window, above the other notifications shown.
	 * @param time_in_s - seconds before it closes by itself; 0: it stays.
	 */
	display( time_in_s = 0 ) {
		Notification.#list.add( this );
		if( time_in_s ) {
			this.setTimeout( "close", time_in_s*1000, ( ) => {
				this.close()
			} );
		}

		// shown when all are placed, before the next repaint
		asap( ( ) => Notification.updatePositions( ) )
	}

	/**
	 * Stacks the notifications displayed from the bottom right corner of the window upwards,
	 * the oldest at the bottom.
	 */
	static updatePositions( ) {
		// the free space: the window, less the notifications placed below
		const r = new Rect( 0, 0, window.innerWidth, window.innerHeight );

		// each one at the bottom right of the free space, 20px from the right and 10px from the
		// bottom; the free space loses its height and a gap of 10px, and keeps at least 10px
		for( const n of this.#list ) {
			n.addClass( "smooth" );
			n.displayNear( r, "bottom right", "bottom right", { x: -20, y: -10 }, true );
			const nr = n.getBoundingRect( );
			r.height -= nr.height+10;
			if( r.height<10 ) {
				r.height = 10;
			}
		}

	}
}
