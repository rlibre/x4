/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file image.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, ComponentProps } from '../../core/component';
import { EventCallback, CoreEvent } from '../../core/core_events';
import { dragManager } from '../../core/core_dragdrop';

import { EvDropChange, FileDialog } from '../filedrop/filedrop';
import { Menu } from '../menu/menu';

import "./image.module.scss"
import { _tr } from '../../core/core_i18n';

interface ImageEvents extends ComponentEvents {
	change: EvDropChange;		// a file was chosen or dropped; the image is not changed by itself
	clear: CoreEvent;			// the user asked to remove the image (context menu); it is not removed by itself
}

export interface ImageProps extends ComponentProps {
	src: string;
	fit?: "contain" | "cover" | "fill" | "scale-down";	// the css object-fit of the image
	position?: string;			// the css object-position of the image
	lazy?: boolean;				// true: the image is loaded when it nears the view (loading="lazy")
	alt?: string;
	draggable?: boolean;		// false by default

	candrop?: boolean;			// true: a click opens a file dialog, a dropped image or the context menu fire events
	accept?: string;	// ex: 'image/*'

	change?: EventCallback<EvDropChange>;
	clear?: EventCallback<CoreEvent>;
}

/**
 * An image, in an <img> that fills the component. With candrop, the user can choose or
 * drop a file: `change` tells it, the application shows it.
 *
 * @cssvar
 * ```
 * --image-border-drop-hover
 * ```
 */
export class Image<P extends ImageProps = ImageProps, E extends ImageEvents = ImageEvents> extends Component<P,E> {
	static classPrefix = "x4";

	#img: Component;		// the <img> element

	/**
	 * Builds the image; with props.candrop, also the file dialog, the drop and the context menu.
	 */
	constructor( props: P ) {
		super( props );

		// the <img>, filling the component; lazy: loaded when it nears the view
		const loading = props.lazy ? "lazy" : undefined;
		this.#img = new Component( {
			tag: "img",
			attrs: {
				loading,
				alt: props.alt,
				draggable: props.draggable ?? false,
			},
			style: {
				width: "100%",
				height: "100%",
				objectFit: props.fit,
				objectPosition: props.position,
			}
		})
		
		this.setContent( this.#img );
		this.setImage( props.src );

		if( props.candrop ) {
			this.mapPropEvents( props, "change", "clear" );

			// a click opens the file dialog; the file chosen is told by change
			let fileDialog = new FileDialog( {
				accept: props.accept,
				multiple: false,
				callback: ( files ) => {
					this.fire( "change", { files } );
				},
			});

			this.appendContent( fileDialog );

			this.addDOMEvent( "click", ( ) => fileDialog.showDialog() );

			// a drag is taken only when its first item is an image (accept is not read here)
			const filterInput = ( _: Component, data: DataTransfer ) => {
				if( data.items?.length ) {
					const type = data.items[0].type;
					if( /image\/.*/.test(type) ) {
						return true;
					}
				}

				return false;
			}

			// marked while a drag is over it; the files dropped are told by change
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
			}, filterInput );

			// the context menu has one item, "cut", that fires clear
			this.addDOMEvent( "contextmenu", ( ev ) => {
				const menu = new Menu( {
					items: [
						{ text: _tr.global.cut, click: ( ) => {
							this.fire( "clear", {} );
						} },
					]
				});

				menu.displayAt( ev.pageX, ev.pageY );
				ev.stopPropagation( );
				ev.preventDefault( );
			});
		}
	}

	/**
	 * Shows the image of that url; an empty src clears it.
	 */
	setImage( src: string ) {
		if( src ) {
			this.#img.setAttribute( "src", src );
		}
		else {
			this.clear( );
		}
	}

	/**
	 * Shows an image given as base64 data, of that mime type ("image/png"...).
	 */
	setBase64( mime: string, base64: string ) {
		this.setImage( "data:"+mime+";base64,"+base64 );
	}

	/**
	 * Shows nothing: the <img> gets a transparent 1x1 gif. Does not fire `clear`.
	 */
	clear( ) {
		this.#img.setAttribute( "src", 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' );
	}
}
