/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file progress.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentProps } from '../../core/component';

import "./progress.module.scss";

interface ProgressProps extends ComponentProps {
	value: number;
	min?: number;	// 0 when missing
	max?: number;	// 100 when missing
}

/**
 * A bar that fills by its value, from min to max.
 *
 * @cssvar
 * ```
 * --progress-background
 * --progress-color
 * ```
 */
export class Progress extends Component<ProgressProps> {
	static classPrefix = "x4";

	#bar: Component;	// the filled part, its width in percent

	/**
	 * Builds the bar at props.value.
	 */
	constructor( props: ProgressProps ) {
		super( props );

		this.setContent( this.#bar=new Component( { cls: "bar" } ) );
		this.setValue( props.value );
	}

	/**
	 * Sets the width of the bar by the value; a value out of min..max is not clamped.
	 */
	setValue( value: number ) {
		const min = this.props.min ?? 0;
		const max = this.props.max ?? 100;

		// where the value is between the two: min is 0%, max is 100%
		const perc = (value-min) / (max-min) * 100;
		this.#bar.setStyleValue( "width", perc+"%" );
	}
}