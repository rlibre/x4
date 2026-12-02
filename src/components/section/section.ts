/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file section.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentContent, ComponentEvent, ComponentEvents } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { dragManager } from '../../core/core_dragdrop';

import { BoxProps, HBox, VBox } from '../boxes/boxes';
import { Icon } from '../icon/icon';
import { Label } from '../label/label';

import icons from '../assets/icons';

import "./section.module.scss";

/**
 * The user folded or opened the section.
 */
export interface EvToggle extends ComponentEvent {
	readonly open: boolean;			// true: the section is now open
}

export interface SectionEvents extends ComponentEvents {
	toggle: EvToggle;			// the user folded or opened it
	move: ComponentEvent;		// the user moved it among its sisters (draggable)
}

export interface SectionProps extends BoxProps {
	title: string;					// shown in bold on the title line
	icon?: string;					// an icon before the title
	open?: boolean;					// false: folded at first; open by default
	tools?: Component[];			// at the right of the title line; a click on them does not fold
	draggable?: boolean;			// its title line can be dragged onto another section of the same parent
	toggle?: EventCallback<EvToggle>;		// the user folded or opened it
	move?: EventCallback<ComponentEvent>;	// the user moved it among its sisters (draggable)
}

/**
 * A part of a page that folds: a title line (a chevron, an icon, the title, a short summary kept
 * visible when folded, then tools at the right) and a body, its content.
 * A click on the title line folds or opens it, not a click on a tool. Draggable: dropped on
 * another section of the same parent, it goes above or under it.
 *
 * @cssvar
 * ```
 * --section-border
 * --section-header-background
 * --section-title-color
 * --section-summary-color
 * --section-drop-color
 * ```
 */
export class Section extends VBox<SectionProps, SectionEvents> {
	static classPrefix = "x4";

	#summary: Label;		// the short summary on the title line
	#tools: HBox;			// the tools of the title line
	#body: VBox;			// the content
	#open: boolean;			// true: the body is shown

	/**
	 * The section; its content (props.content) goes in the body.
	 */
	constructor( props: SectionProps ) {
		super( { ...props, content: undefined } );
		this.mapPropEvents( props, "toggle", "move" );

		// the title line: a click folds or opens, unless it is on a tool
		const header = new HBox( {
			cls: "header",
			dom_events: { click: ( ev: MouseEvent ) => this.#onHeaderClick( ev ) },
			content: [
				new Icon( { cls: "chevron", iconId: icons.chevron } ),
				props.icon ? new Icon( { cls: "icon", iconId: props.icon } ) : null,
				new Label( { cls: "title", text: props.title } ),
				this.#summary = new Label( { cls: "summary", flex: true, text: "" } ),
				this.#tools = new HBox( { cls: "tools", content: props.tools } ),
			],
		} );

		// then the body
		this.#body = new VBox( { cls: "body", content: props.content } );
		super.setContent( [ header, this.#body ] );

		// open unless asked folded
		this.#open = props.open ?? true;
		this.#showState( );

		// draggable by its title line
		if( props.draggable ) {
			this.#makeDraggable( header );
		}
	}

	/**
	 * The short summary on the title line, kept visible when the section is folded.
	 */
	setSummary( text: string ) {
		this.#summary.setText( text );
	}

	/**
	 * What the body shows.
	 */
	setContent( content: ComponentContent ) {
		this.#body.setContent( content );
	}

	/**
	 * Opens (true) or folds (false) the section; no event.
	 */
	setOpen( open: boolean ) {
		this.#open = open;
		this.#showState( );
	}

	/**
	 * True when the section is open.
	 */
	isOpen( ): boolean {
		return this.#open;
	}

	/**
	 * Folds an open section, opens a folded one; no event.
	 */
	toggle( ) {
		this.setOpen( !this.#open );
	}

	/**
	 * A click on the title line, not on a tool: folds or opens, then tells it.
	 */
	#onHeaderClick( ev: MouseEvent ) {
		// a click on a tool is the tool's
		const onTool = this.#tools.dom.contains( ev.target as Node );
		if( onTool ) {
			return;
		}

		// then folds or opens, and tells it
		this.toggle( );
		this.fire( "toggle", { open: this.#open } );
	}

	/**
	 * The title line dragged; a section of the same parent dropped on this one goes above it
	 * (dropped on its upper half) or under it (lower half), then tells it (move).
	 */
	#makeDraggable( header: HBox ) {
		dragManager.registerDraggableElement( header );

		// only the title line of another section of the same parent
		const accepts = ( source: Component ) => {
			const dragged = source?.parentElement( Section );
			const isSister = dragged && dragged !== this && dragged.dom.parentElement === this.dom.parentElement;
			return isSister;
		};

		dragManager.registerDropTarget( this, ( command, source, infos ) => {
			// enter and leave carry no point: the line of the drop taken off
			if( command == "enter" || command == "leave" ) {
				this.#showDrop( false, false );
				return;
			}

			// above or under, by the half of this section under the pointer (the point is in the page)
			const rc = this.getBoundingRect( );
			const y = infos.pt.y - window.scrollY;
			const before = y < rc.top + rc.height / 2;

			if( command == "drag" ) {
				this.#showDrop( before, !before );
				return;
			}

			// the drop: the section moved (a move in the DOM: x4 does not clean it up), then told
			this.#showDrop( false, false );

			const dragged = source.parentElement( Section );
			const anchor = before ? this.dom : this.dom.nextSibling;
			this.dom.parentElement.insertBefore( dragged.dom, anchor );
			dragged.fire( "move", {} );
		}, accepts );
	}

	/**
	 * The line where a dragged section would go: above this one, under it, or none.
	 */
	#showDrop( before: boolean, after: boolean ) {
		this.setClass( "drop-before", before );
		this.setClass( "drop-after", after );
	}

	/**
	 * The body shown or not, the chevron turned when folded.
	 */
	#showState( ) {
		this.setClass( "folded", !this.#open );
		this.#body.show( this.#open );
	}
}
