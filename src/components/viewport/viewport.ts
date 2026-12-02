/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file viewport.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentProps } from "../../core/component"

import "./viewport.module.scss"
import { Box, BoxProps } from '../components';

/**
 * The scrolled content of a ScrollView, as wide as it.
 */
export class Viewport extends Component {
	static classPrefix = "x4";

	/**
	 * Builds an empty viewport.
	 */
	constructor( props: ComponentProps ) {
		super( props );
	}
}

/**
 * A box that fills its parent and scrolls its viewport; the content goes in getViewport( ),
 * props.content is replaced by the viewport.
 */
export class ScrollView extends Box {
	static classPrefix = "x4";

	/**
	 * Builds the box with an empty viewport.
	 */
	constructor( props: BoxProps ) {
		super( props );
		this.setContent( new Viewport( {} ) );
	}

	/**
	 * Gives the viewport, where the content goes.
	 */
	getViewport( ) {
		return this.firstChild<Viewport>( );
	}
}
