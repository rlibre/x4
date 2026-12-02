/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file tickline.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// TickLine: a small chart of values, as bars or as a line.

import { SvgBuilder, SvgComponent } from '../../core/core_svg';
import { Color } from '../../core/core_colors';
import { Component, ComponentProps } from '../../core/component';

import "./tickline.module.scss"
import { formatNumber } from '../../core/core_tools';

export interface TickLineProps extends ComponentProps {
	values: number[];
	min?: number;			// the value at the bottom; 0 by default
	max?: number;			// the value at the top; 100 by default
	color?: Color;			// of the bars or the line; none: --tickline-color
	background?: Color;		// drawn under the chart; none: no background drawn
	type: "bars" | "line";
	display?: {
		tooltips?: boolean; // bars only: each bar shows its value in a tooltip
		axis?: boolean;     // a line at the value 0; always drawn when min is not 0
	}
}

/**
 * A small chart of values, as bars or as a line, drawn in SVG to the size of the component.
 * The values go from min to max, 0 to 100 (percents) by default.
 *
 * @cssvar
 * ```
 * --tickline-axis-color
 * --tickline-color
 * --tickline-background
 * ```
 */
export class TickLine extends Component<TickLineProps> {
	static classPrefix = "x4";

	/**
	 * Builds the chart; it is drawn each time the component is resized.
	 */
	constructor( props: TickLineProps ) {
		super( props );

		this.addDOMEvent( "resized", ( ) => this.update( ) );
	}

	/**
	 * Draws the chart again, from the props and the size of the component. Empty when there is
	 * nothing to draw (no bar, less than 2 points, min not below max, no room).
	 */
	update( ) {
		const props = this.props;
		const vals = props.values;
		const padding = 4;

		if( (props.type=='bars' && vals.length==0) ||
			(props.type=='line' && vals.length<2) ) {
			this.clearContent( );
			return;
		}

		// the area of the chart, in the component, less the padding
		const rc = this.getBoundingRect( ).moveTo(0,0).inflate( -padding );

		const min = props.min ?? 0;
		const max = props.max ?? 100;

		if( max<=min || rc.width<=0 || rc.height<=0 ) {
			this.clearContent( );
			return;
		}

		// pixels per value: a line has its first and last points on the edges, a bar fills its slot
		const xmul = props.type=="line" ? rc.width/(vals.length-1) : rc.width/vals.length;
		const ymul = rc.height/(max-min);

		const b    = rc.bottom;

		// the background on the whole component, then the line of the value 0
		const bld = new SvgBuilder( );

		if( props.background ) {
			bld.rect( 0, 0, rc.width+padding*2, rc.height+padding*2 )
				.fill( props.background.toHexString() );
		}

		if( min!=0 || props.display?.axis ) {
			bld.path( )
				.moveTo( rc.left, b-(0-min)*ymul )
				.lineTo( rc.right, b-(0-min)*ymul )
				.stroke( "var(--tickline-axis-color)", 1 )
				.antiAlias( false )
		}

		// the values: one path through the points, or one bar per value with a gap of 1 pixel
		if( props.type=="line" ) {
			const pth = bld.path( );

			for( let x=0; x<vals.length; x++ ) {
				if( x==0 ) {
					pth.moveTo( rc.left+x*xmul, b-(vals[x]-min)*ymul );
				}
				else {
					pth.lineTo( rc.left+x*xmul, b-(vals[x]-min)*ymul );
				}
			}

			pth.stroke( props.color ? props.color.toHexString() : "var(--tickline-color)", 1 )
				.no_fill( );
		}
		else {
			for( let x=0; x<vals.length; x++ ) {
				const r = bld.rect( rc.left+x*xmul, b-(vals[x]-min)*ymul, xmul-1, (vals[x]-min)*ymul )
					.fill( props.color ? props.color.toHexString() : "var(--tickline-color)" )
					.antiAlias( false );

				if( props.display?.tooltips ) {
					r.setAttr( 'tooltip', formatNumber( vals[x], 1 ) )
				}
			}
		}

		this.setContent( new SvgComponent( {width: "100%", height: "100%", svg: bld, attrs: { viewport:`0 ${props.min??0} ${vals.length} ${props.max??100}` } } ) );
	}

	/**
	 * Shows other values and draws them. min and max not given: 0 and 100, whatever they were.
	 */
	setValues( values: number[], options? : { min: number, max: number } ) {

		options = { min: 0, max: 100, ...options };

		this.props.values = values;
		this.props.min = options.min;
		this.props.max = options.max;

		this.update( );
	}
}