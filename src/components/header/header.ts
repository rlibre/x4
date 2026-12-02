/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file header.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// Header: a header of resizable columns; their widths go in --{name}-width.

import { getScrollbarSize } from '../../core/core_tools';
import { Component, ComponentProps } from '../../core/component';
import { HBox } from '../boxes/boxes';
import { Label } from '../label/label';
import { CSizer } from '../sizers/sizer';

import "./header.module.scss"

interface HeaderItem {
	name?: string;	// names the variable --{name}-width; default ref-c1, ref-c2... by position (written into the item)
	title: string;
	iconId?: string;
	width?: number;	// px; <0: a flex weight of -width; 0 or none: the width of its title
}

interface HeaderProps extends Omit<ComponentProps,"content"> {
	items: HeaderItem[]
	target?: Component;	// gets the variables --{name}-width; default: the parent of the header
}

const CELL_MW = 8;		// minimum width of a column, px
const MAX_COLS = 10;	// the x4 css gives a width to the default names ref-c1 to ref-c10 only

/**
 * A row of column titles, resized with the mouse. The width of each column goes in the
 * style variable '--{name}-width' of the 'target' (default: the parent of the header).
 *
 * An item without a name is named ref-c1, ref-c2...: the x4 css gives a width to the
 * classes ref-c1 to ref-c10 only. Beyond, give a name to the header item and handle
 * '--{name}-width' in your own css.
 *
 * @cssvar
 * ```
 * --header-background-hover
 * --header-sizer-hover
 * --header-color
 * ```
 */
export class Header extends HBox<HeaderProps> {
	static classPrefix = "x4";

	#els: Component[];	// the cells, one per item, in order
	#vwp: Component;	// the row of the cells, as wide as their sum

	/**
	 * Builds a cell with its sizer for each item, and sizes them once in the document.
	 */
	constructor( props: HeaderProps ) {
		super( props );

		// beyond MAX_COLS, a default name gets no width from the x4 css
		if( props.items?.some( ( x, index ) => !x.name && index>=MAX_COLS ) ) {
			console.warn( `Header: ${props.items.length} columns, only the first ${MAX_COLS} get a width in a Listbox (ref-c1 to ref-c${MAX_COLS}).` );
		}

		this.#els = props.items?.map( (x,index) => {

			// the default name, by position
			if( !x.name ) {
				x.name = `ref-c${index+1}`;
			}

			const cell = new Label( { cls: "cell", text: x.title, icon: x.iconId } );
			const sizer = new CSizer( "right" );

			// its start width: fixed, flex, or 0 to be measured on the first sizing
			if( x.width>0 ) {
				cell.setStyleValue( "width", x.width+'px' );
				cell.setInternalData( "width", x.width );
			}
			else if( x.width<0 ) {
				cell.setInternalData( "flex", -x.width );
			}
			else {
				cell.setInternalData( "width", 0 );
			}

			// a double click on the sizer makes the column flex, weight 1
			sizer.addDOMEvent( "dblclick", ( e: MouseEvent ) => {
				cell.setInternalData( "flex", 1 );
				this.#calc_sizes( );
			})

			let resized = false;

			sizer.on( "start", ( ) => {
				// freeze the flex columns: if they keep taking the remaining space, the left side
				// of the resized cell moves, and the sizer (which measures from it) runs away
				resized = false;

				this.#els.forEach( c => {
					const flex = c.getInternalData( "flex" );
					if( flex ) {
						c.setInternalData( "saved-flex", flex );
						c.setInternalData( "flex", 0 );
						c.setInternalData( "width", Math.round( c.getBoundingRect( ).width ) );
					}
				});
			} );

			// at the end of the drag, the frozen columns flex again
			sizer.on( "stop", ( ) => {
				this.#els.forEach( c => {
					const flex = c.getInternalData( "saved-flex" );
					if( flex ) {
						c.setInternalData( "saved-flex", 0 );

						// the resized column keeps its new width
						if( c!==cell || !resized ) {
							c.setInternalData( "flex", flex );
						}
					}
				});

				this.#calc_sizes( );
			} );

			// during the drag, the column gets a fixed width, CELL_MW at least
			sizer.on( "resize", ( ev ) => {
				resized = true;
				const sze = ev.size<CELL_MW ? CELL_MW : ev.size;
				cell.setInternalData("flex",0);
				cell.setInternalData("width",sze);
				this.#calc_sizes( );
			});

			// the cell keeps its item, for the name of its variable
			cell.appendContent( sizer );
			cell.setInternalData( "data", x );

			return cell;
		});

		// sized once in the document, then on each resize of the header
		this.addDOMEvent( "resized", ( ) => this.#on_resize() );
		this.addDOMEvent( "created", ( ) => this.#calc_sizes( ) );

		this.#vwp = new HBox( { content: this.#els } );
		this.setContent(  this.#vwp );
	}

	/**
	 * Gives each column its width: the fixed ones keep theirs, the flex ones share the rest of
	 * the header by weight (minus a scrollbar width). Writes each width in '--{name}-width'.
	 */
	#calc_sizes( ) {

		// the sum of the flex weights and of the fixed widths; a width 0 is measured once
		let count = 0;
		let filled = 0;

		this.#els.forEach( c => {
			const flex = c.getInternalData( "flex" );
			if( flex ) {
				count += flex;
			}
			else {
				let width = c.getInternalData( "width" );
				if( width==0 ) {
					const rc = c.getBoundingRect( );
					width = Math.ceil( rc.width )+2;
					c.setInternalData( "width", width );
				}
					
				filled += width;
			}
		} );

		// the space left to the flex columns: the inner width, minus a scrollbar, minus the fixed ones
		const rc = this.getBoundingRect( );
		const cs = this.getComputedStyle( );

		let   rest = (rc.width-filled-getScrollbarSize()) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
		const unit = Math.ceil( rest/count );

		// each column its width, CELL_MW at least; a flex one never takes more than what is left
		let fullw = 0;
		this.#els.forEach( c => {
			let width = 0;

			const flex = c.getInternalData( "flex" );
			if( flex ) {
				width = Math.floor(Math.min( unit*flex, rest ));
				rest -= width;
			}
			else {
				width = c.getInternalData( "width" );
			}

			if( width<CELL_MW ) {
				width = CELL_MW;
			}

			c.setWidth( width );

			// its variable, on the target or else on the parent of the header
			const item = c.getInternalData<HeaderItem>( 'data' );

			if( !this.props.target ) {
				this.parentElement().setStyleVariable( `--${item.name}-width`, width + "px");
			}
			else {
				this.props.target?.setStyleVariable( `--${item.name}-width`, width + "px");
			}
			
			fullw += width;
		} );

		// the row as wide as all its columns
		this.#vwp.setWidth( fullw );
	}

	/**
	 * Sizes the columns again when the header is resized.
	 */
	#on_resize( ) {
		this.#calc_sizes( );
	}

}