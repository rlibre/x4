/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file panel.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentContent, ComponentProps } from '../../core/component';
import { UnsafeHtml, Constructor } from '../../core/core_tools';

import { VBox } from '../boxes/boxes';
import { Label } from '../label/label';

import "./panel.module.scss";

interface PanelProps extends ComponentProps {
	title: string;
	icon?: string;
	bodyModel?: Constructor<Component>;		// the class of the body; VBox by default
}

/**
 * A title over a body; the content goes to the body.
 *
 * @cssvar
 * ```
 * --panel-border
 * --panel-title-color
 * --panel-title-background
 * ```
 */
export class Panel extends VBox<PanelProps> {
	static classPrefix = "x4";

	#title: Label;		// the title, with its icon
	#body: Component;	// holds the content

	/**
	 * Builds the title and the body, the content in the body.
	 */
	constructor( props: PanelProps ) {
		super( { ...props, content: undefined } );

		// the panel itself holds only the title and the body
		const model = props.bodyModel ?? VBox;
		super.setContent( [
			this.#title = new Label( { tag: "legend", text: props.title, icon: props.icon } ),
			this.#body  = new model( { cls: "body", content: props.content } )
		] );
	}

	/**
	 * Replaces the content of the body; the title stays.
	 */
	setContent( content: ComponentContent ) {
		this.#body.setContent( content );
	}

	/**
	 * Replaces the text of the title.
	 */
	setTitle( title: string | UnsafeHtml ) {
		// the text of the label: its icon stays
		this.#title.setText( title );
	}
}