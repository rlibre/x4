/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file label.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentProps } from "../../core/component"
import { Icon } from "../icon/icon"

import "./label.module.scss";
import { UnsafeHtml } from '../../core/core_tools';

export interface LabelProps extends ComponentProps {
	text?: string | UnsafeHtml;
	icon?: string;
	labelFor?: string;		// id of the input it names: the "for" attribute (with tag "label")
	align?: "left" | "center" | "right";	// right: the icon after the text
}

/**
 * An icon and a text on a line; each one is hidden when empty. props.content is not used.
 *
 * @cssvar
 * ```
 * --label-background
 * --label-color
 * --label-icon-color
 * --label-color-disa
 * ```
 */
export class Label extends Component<LabelProps> {
	static classPrefix = "x4";

	/**
	 * Builds the icon and the text.
	 */
	constructor( p: LabelProps ) {
		super( { ...p, content: null } );

		this.setContent( [
			new Icon( { id:"icon", iconId: this.props.icon } ),
			new Component( { tag: 'span', id: 'text' } )
		] );

		this.setText( this.props.text );

		if( p.labelFor ) {
			this.setAttribute( "for", p.labelFor );
		}

		if( p.align ) {
			this.addClass( "al-"+p.align );
		}
	}

	/**
	 * Replaces the text; the icon stays.
	 */
	setText( text: string | UnsafeHtml ) {
		const lab = this.query<Icon>( "#text" );
		lab.setContent( text );
		lab.setClass( "empty", !text );
	}

	/**
	 * Replaces the icon; the text stays.
	 */
	setIcon( icon: string ) {
		this.query<Icon>( "#icon" ).setIcon( icon );
	}
}

// ### SimpleText ##############################################################

export interface SimpleTextProps extends ComponentProps {
	text: string | UnsafeHtml;
	align?: "left" | "center" | "right";
}

/**
 * A text alone, without the icon and the line layout of a Label.
 */
export class SimpleText extends Component<SimpleTextProps> {
	static classPrefix = "x4";

	/**
	 * Builds the component with its text.
	 */
	constructor( p: SimpleTextProps ) {
		super( { ...p } );

		this.setContent( p.text );

		if( p.align ) {
			this.addClass( "al-"+p.align );
		}
	}

	/**
	 * Replaces the text.
	 */
	setText( text: string | UnsafeHtml ) {
		this.setContent( text );
		this.setClass( "empty", !text );
	}
}
