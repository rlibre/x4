/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file breadcrumb.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { parseRoute, Router } from '../../core/core_router';

import { BoxProps, Button, HBox, Icon } from '../components';
import { Component, ComponentEvents, EvClick } from '../../core/component';
import { EventCallback } from '../../core/core_events';

import "./breadcrumb.scss"

/**
 * Breadcrumb events
 */
interface BreadcrumbEvents extends ComponentEvents {
	click: EvClick;	// context = item name
}

/**
 * One step of the path.
 */
interface BreadcrumbElement {
	name?: string;						// given to the click: the event context or the callback
	icon?: string;
	label: string;
	click?: ( name: string ) => void;	// given: called instead of the `click` event
}

/**
 * Breadcrumbs props
 */
interface BreadcrumbsProps extends BoxProps{
	items: BreadcrumbElement[];
	click?: EventCallback<EvClick>;
}

/**
 * A path of buttons, one per step.
 *
 * @cssvar
 * ```
 * --breadcrumbs-background
 * --breadcrumbs-icon-color
 * --breadcrumbs-link-color
 * --breadcrumbs-active-color
 * ```
 */
export class Breadcrumbs extends HBox<BreadcrumbsProps,BreadcrumbEvents> {
	static classPrefix = "x4";

	/**
	 * Builds the path with its first steps.
	 */
	constructor( props: BreadcrumbsProps ) {
		super( props );

		this.mapPropEvents( props, "click" );

		if( props.items ) {
			this.setItems( props.items );
		}
	}

	/**
	 * Replaces the steps. A click on one calls its own click, else fires `click` with its name.
	 */
	setItems( elements: BreadcrumbElement[ ] ) {

		const items = elements.map( itm => {
			return new Button( {
				label: itm.label,
				icon: itm.icon,
				click: ( ) => {
					if( itm.click ) {
						itm.click( itm.name );
					}
					else {
						this.fire( "click", { context: itm.name } );
					}
				}
			})
		});

		this.setContent( items );
	}
}
