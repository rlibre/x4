/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file filedrop.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, ComponentProps } from '../../core/component';
import { _tr } from '../../core/core_i18n';
import { dragManager } from '../../core/core_dragdrop';
import { CoreEvent, EventCallback } from '../../core/core_events';
import { UnsafeHtml } from '../../core/core_tools';

import { VBox } from '../boxes/boxes';
import { SimpleText } from '../label/label';
import { Icon } from '../icon/icon';

import icon_drop from "./cloud-arrow-up.svg"
import "./filedrop.module.scss"

type LoadCallback = ( files: FileList ) => void;

interface FileDialogProps extends ComponentProps {
	accept: string;	// "image/png,image/jpeg"
	multiple?: boolean;
	callback: LoadCallback;		// called with the files chosen
}

/**
 * A hidden file input: showDialog( ) opens the file dialog of the browser, the files chosen go
 * to the callback.
 */
export class FileDialog extends Component {
	static classPrefix = "x4";

	/**
	 * Builds the hidden input of type file.
	 */
	constructor( props: FileDialogProps ) {
		super( { 
			tag: "input",
			style: { 
				display: "none" 
			},
			attrs: {
				type: "file",
				multiple: props.multiple ?? false,
				accept: props.accept
			},
			dom_events: {
				change: ( ) => {
					const files = (this.dom as HTMLInputElement).files;
					props.callback( files );
				}
			}
		} );
	}

	/**
	 * Opens the file dialog of the browser.
	 */
	showDialog( ) {
		(this.dom as HTMLInputElement).click( );
	}
}

// ### FileDrop ################################################################

export interface EvDropChange extends CoreEvent {
	files: FileList;
}

interface FileDropEvents extends ComponentEvents {
	change: EvDropChange;		// files were chosen or dropped
}

interface FileDropProps extends ComponentProps {
	label?: string | UnsafeHtml;	// none: the global text "filedrop" of the language
	icon?: string;					// none: a cloud with an arrow
	multiple?: boolean;				// the dialog lets choose several files; a drop always gives them all
	accept: string;	// ex: 'image/*'
	change: EventCallback<EvDropChange>;
}

/**
 * A zone with an icon and a text: a click, the space key or a drop of files gives files, in a
 * `change` event.
 *
 * @cssvar
 * ```
 * --filedrop-border
 * --filedrop-icon-color
 * --filedrop-border-drop-hover
 * --filedrop-icon-color-hover
 * ```
 */
export class FileDrop extends VBox<FileDropProps,FileDropEvents> {
	static classPrefix = "x4";

	/**
	 * Builds the zone, its hidden file input, and makes it a drop target.
	 */
	constructor( props: FileDropProps ) {
		super( props );

		this.mapPropEvents( props, "change" );

		// the files chosen in the dialog are told as the dropped ones
		let fileDialog = new FileDialog( {
			accept: props.accept,
			multiple: props.multiple,
			callback: ( files ) => {
				this.fire( "change", { files } );
			},
		});

		this.setContent( [
			fileDialog,
			new Icon( { iconId: props.icon ?? icon_drop } ),
			new SimpleText( { text: props.label ?? _tr.global.filedrop } ),
		])

		// focusable: a click or the space key opens the dialog
		this.setAttribute( "tabIndex", 0 );
		this.addDOMEvent( "click", ( ) => fileDialog.showDialog() );
		this.addDOMEvent( "keydown", ( e ) => { if( e.key==" " ) {
			fileDialog.showDialog()
		} } );

		// marked while something is dragged over it; a drop with files is told, accept not checked
		dragManager.registerDropTarget( this, async ( cmd, el, infos ) => {
			if( cmd=="enter" ) {
				this.addClass( "hit" );
			}
			else if( cmd=='leave' ) {
				this.removeClass( "hit" );
			}
			else if( cmd=='drop' ) {
				if( infos.data.files && infos.data.files.length>0 ) {
					const files = infos.data.files;
					this.fire( "change", { files } );
				}
			}
		} );
	}
}