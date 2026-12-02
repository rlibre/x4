/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file chart.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { ComponentEvent, ComponentEvents } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { SvgBuilder, SvgComponent, SvgGroup, SvgPath, SvgProps, SvgShape } from '../../core/core_svg';
import { clamp, formatNumber, IRect, isNumber, sanitizeHtml } from '../../core/core_tools';

import "./chart.module.scss"

export type ChartType = "line" | "area" | "bar" | "pie" | "donut" | "radar";

export interface ChartTick {
	value: number;		// on x axis: index of the point
	text: string;
}

export interface ChartAxis {
	name?: string;			// the title written along the axis
	ticks?: ChartTick[];	// default: from the scale (y), from the labels (x)
	min?: number;			// not used on x axis; radar: the value at the center
	max?: number;			// on x axis: number of points; radar: the value of the outer ring
	step?: number;			// on y axis: the gap between two ticks; on x axis: one label every 'step' points
}

export interface ChartSerie {
	name?: string;		// shown in the legend and the tooltips
	values: number[];	// undefined: no value (hole in the line, 0 when stacked; at the center of a radar)
	color?: string;		// default: palette --chart-color-1..8
	fill?: string;		// area fill color ("none" on a radar: the line only)
	dots?: boolean;		// always show the points
}

export interface EvChartClick extends ComponentEvent {
	serie: number;		// serie index
	index: number;		// value index
	value: number;		// the value of the serie at index
}

interface ChartEvents extends ComponentEvents {
	click: EvChartClick;
}

export interface ChartProps extends Omit<SvgProps,"svg"|"viewbox"|"content"> {
	type?: ChartType;		// default "line"
	series: ChartSerie[];	// pie & donut use the first serie
	labels?: string[];		// default: 1, 2, 3...; radar: the name of each axis
	xaxis?: ChartAxis;
	yaxis?: ChartAxis;
	legend?: boolean;		// default: shown when there is more than one named serie; pie & donut: when labels are given
	stacked?: boolean;		// line, area & bar: the values of the series add up
	formatter?: ( value: number ) => string;	// the text of a value in the ticks and tooltips; default: chartFormatUnit
	click?: EventCallback<EvChartClick>;
}

const PADDING = 8;			// px around the chart
const CHAR_WIDTH = 6;		// px for one char, estimated: font size is 10px
const NUM_COLORS = 8;		// the colors of the palette, --chart-color-1..8
const MAX_BAR = 32;			// the widest bar, in px
const MAX_GHOSTS = 500;		// hover points are not created above this count (all series)

// ### COMPUTATIONS ###############################################################################

/**
 * The value as text with a unit of thousands: k, M, B, T, P, E (1500 gives "1.5k" in en-US).
 * @param decimals - the most decimals shown
 */
export function chartFormatUnit( value: number, decimals = 2 ) {
	// divided by 1000 while a larger unit exists
	const units = ['', 'k', 'M', 'B', 'T', 'P', 'E'];
	let unitIndex = 0;
	let scaledValue = Math.abs( value );

	while (scaledValue >= 1000 && unitIndex < units.length - 1) {
		scaledValue /= 1000;
		unitIndex++;
	}

	// rounded to the decimals, written in the format of the locale
	const pow = Math.pow(10, decimals);
	const roundedValue = Math.round(scaledValue * pow) / pow;
	const text = formatNumber( roundedValue, decimals );		// the decimal separator of the locale

	// the sign, unless the value rounds to 0
	return ( value<0 && roundedValue!=0 ? '-' : '' ) + text + units[unitIndex];
}

/**
 * A readable scale over min to max, in about maxTicks steps: a step of 1, 2 or 5 times a power
 * of 10, and bounds on multiples of the step.
 */
function niceScale( min: number, max: number, maxTicks: number ) {

	// a bound given beyond the values: an empty range at that bound
	if( max<min ) {
		max = min;
	}

	// an empty range grows to 0 (to 1 when it is at 0)
	if( min==max ) {
		if( min==0 ) 		{
			max = 1;
		}
		else if( min>0 ) 	{
			min = 0;
		}
		else 				{
			max = 0;
		}
	}

	// the raw step, rounded up to 1, 2, 5 or 10 times its power of 10
	const rawStep = ( max-min ) / Math.max( 1, maxTicks );
	const exponent = Math.floor( Math.log10(rawStep) );
	const fraction = rawStep / Math.pow( 10, exponent );

	let nFraction;
	if (fraction <= 1) {
		nFraction = 1;
	}
	else if (fraction <= 2) {
		nFraction = 2;
	}
	else if (fraction <= 5) {
		nFraction = 5;
	}
	else {
		nFraction = 10;
	}

	// the bounds on the multiples of the step around the range
	const step = nFraction * Math.pow( 10, exponent );

	return {
		min: Math.floor( min/step ) * step,
		max: Math.ceil( max/step ) * step,
		step
	};
}

/**
 * A tick on each multiple of step from min to max (100 at most), its text given by fmt.
 */
function makeTicks( min: number, max: number, step: number, fmt: ( v: number ) => string ) {
	// from the first multiple at or above min; the epsilon absorbs rounding errors
	const ticks: ChartTick[] = [];
	const first = Math.ceil( min/step - 1e-9 ) * step;

	// toPrecision( 12 ) drops the float errors of the sums; a small tolerance keeps the tick at max
	for( let i=0; i<100; i++ ) {
		const value = parseFloat( ( first + i*step ).toPrecision( 12 ) );
		if( value>max+step*1e-6 ) {
			break;
		}

		ticks.push( { value, text: fmt(value) } );
	}

	return ticks;
}

/**
 * The stacked bounds of each value: [serie][index] = { lo, hi }. Positive values pile up above
 * 0, negative ones below; a missing value counts 0.
 */
function computeStack( series: ChartSerie[], count: number ) {
	// the running sums of each point, positive and negative apart
	const pos = new Array<number>( count ).fill( 0 );
	const neg = new Array<number>( count ).fill( 0 );

	return series.map( s => {
		// a serie without values counts 0
		const values = s.values || [];

		const out: { lo: number, hi: number }[] = [];

		// each value piles on the sum of its sign at that point
		for( let i=0; i<count; i++ ) {
			const v = isNumber( values[i] ) ? values[i] : 0;
			const acc = v>=0 ? pos : neg;

			out.push( { lo: acc[i], hi: acc[i]+v } );
			acc[i] += v;
		}

		return out;
	});
}

/**
 * The width of a text in px, estimated from its length; a null text gives 0.
 */
function textWidth( text: string ) {
	return ( text?.length ?? 0 ) * CHAR_WIDTH;
}

/**
 * The estimated width of the widest tick text, in px.
 */
function maxTextWidth( ticks: ChartTick[] ) {
	return ticks.reduce( ( w, t ) => Math.max( w, textWidth(t.text) ), 0 );
}

// ### DRAWING HELPERS ###############################################################################

/**
 * Adds a text at x, y, aligned on that point by halign and valign.
 */
function drawText( grp: SvgGroup, x: number, y: number, text: string, halign: 'left' | 'center' | 'right', valign: 'top' | 'center' | 'bottom' ) {
	const baseline = valign=='top' ? 'hanging' : ( valign=='center' ? 'central' : 'auto' );
	return grp.text( x, y, text )
				.textAlign( halign )
				.setAttr( 'dominant-baseline', baseline );
}

/**
 * A bar from the baseline (y0) to the value (y1), its two corners on the value side rounded by
 * radius (px, kept within half the width and the height of the bar).
 */
function drawBar( grp: SvgGroup, x: number, w: number, y0: number, y1: number, radius: number ) {
	// dir points from the value back to the baseline
	const dir = y1<y0 ? 1 : -1;
	const r = Math.min( radius, w/2, Math.abs(y1-y0) );

	// up the left side, around the corners of the value, down the right side
	return grp.path( )
		.moveTo( x, y0 )
		.lineTo( x, y1+dir*r )
		.curveTo( x, y1, x, y1, x+r, y1 )
		.lineTo( x+w-r, y1 )
		.curveTo( x+w, y1, x+w, y1, x+w, y1+dir*r )
		.lineTo( x+w, y0 )
		.closePath( );
}

/**
 * Minimal chart (line, area, bar, pie, donut, radar) drawn in svg.
 *
 * radar: an axis for each point, from the center (yaxis.min; by default 0, lower for negative
 * values) to the outer ring (yaxis.max); each serie is a closed line, tinted inside. At least
 * 3 points.
 *
 * @example
 * new Chart( {
 *   type: "bar",
 *   labels: [ "Jan", "Feb", "Mar" ],
 *   series: [
 *     { name: "2025", values: [ 12, 19, 7 ] },
 *     { name: "2026", values: [ 15, 11, 14 ] },
 *   ],
 *   click: ( ev ) => console.log( ev.serie, ev.index, ev.value ),
 * })
 *
 * @cssvar
 * ```
 * --chart-background
 * --chart-text
 * --chart-grid
 * --chart-axis
 * --chart-color-1 ... --chart-color-8
 * ```
 */
export class Chart extends SvgComponent<ChartProps,ChartEvents> {
	static classPrefix = "x4";

	#type: ChartType;		// the kind of chart drawn
	#series: ChartSerie[];	// the series shown, never null
	#labels: string[];		// the label of each point; undefined: 1, 2, 3...
	#xaxis: ChartAxis;		// a copy of props.xaxis, its ticks set by setTicks
	#yaxis: ChartAxis;		// a copy of props.yaxis, its ticks set by setTicks

	/**
	 * Builds the chart; it is drawn once in the document, and again at each resize.
	 */
	constructor( props: ChartProps ) {
		super( props );

		// the axes are copies: setTicks changes them, not the props
		this.#type = props.type ?? "line";
		this.#series = props.series ?? [];
		this.#labels = props.labels;
		this.#xaxis = { ...props.xaxis };
		this.#yaxis = { ...props.yaxis };

		// props.click listens to the click event
		this.mapPropEvents( props, "click" );

		// drawn once in the document, then at each new size
		this.addDOMEvent( "created", ( ) => {
			this.#render( );
		});

		this.addDOMEvent( "resized", ( ) => {
			this.#render( );
		});

		// a click on a marked element (bar, slice, point) fires click with its serie, index and value
		this.addDOMEvent( "click", ( e ) => {
			const el = ( e.target as Element ).closest( "[data-index]" );
			if( el && this.contains( el ) ) {
				const serie = parseInt( el.getAttribute( "data-serie" ) );
				const index = parseInt( el.getAttribute( "data-index" ) );

				// a serie without values (drawn at 0 when stacked): no value
				let value: number;
				const s = this.#series[serie];
				if( s && s.values ) {
					value = s.values[index];
				}

				this.fire( "click", { serie, index, value } );
			}
		});
	}

	/**
	 * Changes the kind of chart and redraws it.
	 */
	setType( type: ChartType ) {
		this.#type = type;
		this.#render( );
	}

	/**
	 * Replaces the series and redraws; null gives no series.
	 * @param labels - if given, replace the labels too
	 */
	setSeries( series: ChartSerie[], labels?: string[] ) {
		this.#series = series ?? [];
		if( labels!==undefined ) {
			this.#labels = labels;
		}

		this.#render( );
	}

	/**
	 * Replaces the labels of the points and redraws; undefined gives 1, 2, 3...
	 */
	setLabels( labels: string[] ) {
		this.#labels = labels;
		this.#render( );
	}

	/**
	 * Replaces the ticks of an axis and redraws; undefined makes them computed again.
	 */
	setTicks( sens: "x" | "y", ticks: ChartTick[] ) {
		if( sens=="x" ) {
			this.#xaxis.ticks = ticks;
		}
		else {
			this.#yaxis.ticks = ticks;
		}

		this.#render( );
	}

	/**
	 * The label of point index: from the labels, or its number counted from 1.
	 */
	#label( index: number ) {
		return this.#labels?.[index] ?? ( index+1 )+"";
	}

	/**
	 * A value as text: by props.formatter, or by chartFormatUnit.
	 */
	#format( value: number ) {
		return this.props.formatter ? this.props.formatter( value ) : chartFormatUnit( value );
	}

	/**
	 * Colors an element by its palette slot (the 8 colors in a loop), or by color when given.
	 */
	#paint<T extends SvgShape | SvgPath>( item: T, slot: number, color?: string ): T {
		// the class sets --chart-c from the palette; a color given inline wins over it
		item.addClass( "c"+( slot % NUM_COLORS + 1 ) );
		if( color ) {
			item.getDom().style.setProperty( "--chart-c", color );
		}

		return item;
	}

	/**
	 * The tooltip text of a value: "label · serie name: value", without the name when the serie
	 * has none.
	 */
	#tip( serie: number, index: number, value: number ) {
		const name = this.#series[serie].name ? ` · ${this.#series[serie].name}` : '';
		return `${this.#label(index)}${name}: ${this.#format(value)}`;
	}

	/**
	 * Makes an element clickable (its serie and index in data attributes) and gives it its
	 * tooltip, escaped.
	 */
	#mark<T extends SvgShape | SvgPath>( item: T, serie: number, index: number, tip: string ): T {
		item.setAttr( "data-serie", serie+"" )
			.setAttr( "data-index", index+"" )
			.setAttr( "tooltip", sanitizeHtml(tip) );

		return item;
	}

	/**
	 * Draws the whole chart again at the size of the component; nothing while it is out of the
	 * document or hidden.
	 */
	#render( ) {

		// out of the document or hidden: no size to draw at
		if( !this.dom.isConnected || !this.dom.checkVisibility() ) {
			return;
		}

		// the room inside the padding
		const grc = this.getBoundingRect( );
		const area: IRect = { left: PADDING, top: PADDING, width: grc.width-PADDING*2, height: grc.height-PADDING*2 };

		// a new drawing, left empty when there is no room
		const bld = new SvgBuilder( );

		if( area.width>0 && area.height>0 ) {
			const pie = this.#type=="pie" || this.#type=="donut";

			// the legend of a pie names its values, shown by default with labels; the others name
			// their series, shown by default for more than one named serie
			let entries: string[];
			let legend = this.props.legend;

			if( pie ) {
				entries = ( this.#series[0]?.values ?? [] ).map( ( _, i ) => this.#label(i) );
				legend ??= !!this.#labels;
			}
			else {
				entries = this.#series.map( ( s, i ) => s.name ?? ( i+1 )+"" );
				legend ??= this.#series.filter( s => s.name ).length>1;
			}

			// the legend takes its height at the bottom
			if( legend && entries.length ) {
				area.height -= this.#drawLegend( bld, entries, area, pie );
			}

			// the chart in the room left
			if( area.height>0 ) {
				if( pie ) {
					this.#drawPie( bld, area );
				}
				else if( this.#type=="radar" ) {
					this.#drawRadar( bld, area );
				}
				else {
					this.#drawXY( bld, area );
				}
			}
		}

		// replaces the previous drawing
		this.setSvg( bld );
	}

	/**
	 * Draws the legend at the bottom of area, in rows: for each entry a color mark and its text.
	 * pie: entry i has the color of value i, else the color of serie i.
	 * @returns the height used, in px
	 */
	#drawLegend( bld: SvgBuilder, entries: string[], area: IRect, pie: boolean ) {
		const ROW = 18;		// the height of a row, in px

		// the place of each entry (mark, text, margin): on a new row when the width is full
		let x = 0;
		let row = 0;

		const pos = entries.map( text => {
			const w = 16 + textWidth(text) + 16;
			if( x>0 && x+w>area.width ) {
				x = 0;
				row++;
			}

			const p = { x, row };
			x += w;
			return p;
		});

		// the rows at the very bottom; the height used counts a gap of 6px above them
		const height = ( row+1 )*ROW + 6;
		const top = area.top + area.height - height + 6;

		// each entry: a square of its color, then its text
		const grp = bld.group( ).addClass( "legend" );

		entries.forEach( ( text, i ) => {
			const px = area.left + pos[i].x;
			const cy = top + pos[i].row*ROW + ROW/2;

			this.#paint( grp.rect( px, cy-5, 10, 10 ).addClass( "mark" ), i, pie ? undefined : this.#series[i].color );
			drawText( grp, px+16, cy, text, 'left', 'center' );
		});

		return height;
	}

	/**
	 * Pie & donut: one slice for each value of the first serie, clockwise from the top; a value
	 * missing or not above 0 has none.
	 */
	#drawPie( bld: SvgBuilder, area: IRect ) {
		// only the values above 0 make a slice
		const values = ( this.#series[0]?.values ?? [] ).map( v => isNumber(v) && v>0 ? v : 0 );
		const total = values.reduce( ( a, v ) => a+v, 0 );
		const count = values.filter( v => v>0 ).length;

		// centered, as large as the area allows
		const cx = area.left + area.width/2;
		const cy = area.top + area.height/2;
		const radius = Math.min( area.width, area.height )/2 - 2;

		if( !total || radius<=0 ) {
			return;
		}

		// a donut is a ring stroked on its middle radius, 40% of the radius thick
		const donut = this.#type=="donut";
		const thick = radius*0.4;
		const rr = donut ? radius-thick/2 : radius;

		// slices of a donut are strokes: separated by 2px, as an angle in degrees at rr
		const gap = donut && count>1 ? 2/( Math.PI*2*rr )*360 : 0;

		// the slices follow each other from the top (0 degrees)
		const grp = bld.group( ).addClass( "plot" );
		let start = 0;

		values.forEach( ( v, i ) => {
			if( !v ) {
				return;
			}

			// its share of the turn, in degrees; a single slice is a whole circle
			const sweep = v/total*360;
			const full = sweep>=359.99;

			let item: SvgShape | SvgPath;

			// donut: an arc shortened by half the gap at each end, unless too narrow; pie: a wedge
			if( donut ) {
				const g = sweep>gap*2 ? gap/2 : 0;
				item = full ? grp.circle( cx, cy, rr ) : grp.path( ).arc( cx, cy, rr, start+g, start+sweep-g );
				item.addClass( "ring" ).strokeWidth( thick );
			}
			else {
				item = full ? grp.circle( cx, cy, rr ) : grp.path( ).arc( cx, cy, rr, start, start+sweep ).lineTo( cx, cy ).closePath( );
				item.addClass( "slice" );
			}

			// its color, its click, and a tooltip with its percent (one decimal)
			const perc = Math.round( v/total*1000 )/10;
			this.#paint( item, i );
			this.#mark( item, 0, i, `${this.#label(i)}: ${this.#format(v)} (${perc}%)` );

			start += sweep;
		});
	}

	/**
	 * Line, area & bar: the y scale and its grid, the x labels, then the series.
	 */
	#drawXY( bld: SvgBuilder, area: IRect ) {

		// the state, under short names
		const series = this.#series;
		const type = this.#type;
		const stacked = !!this.props.stacked;
		const xaxis = this.#xaxis;
		const yaxis = this.#yaxis;

		// the number of points: xaxis.max, or the length of the longest serie
		let count = xaxis.max ?? 0;
		if( xaxis.max===undefined ) {
			series.forEach( s => {
				count = Math.max( count, s.values?.length ?? 0 );
			} );
		}

		if( count<=0 ) {
			return;
		}

		// the value of serie s at point i; undefined when missing or not a finite number
		const value = ( s: number, i: number ) => {
			const v = series[s].values?.[i];
			return isNumber(v) ? v : undefined;
		}

		const stack = stacked ? computeStack( series, count ) : null;

		// the range of the values (of the stacks when stacked); 0 to 1 when there are none
		let dmin = Infinity;
		let dmax = -Infinity;

		series.forEach( ( _, s ) => {
			for( let i=0; i<count; i++ ) {
				if( stack ) {
					dmin = Math.min( dmin, stack[s][i].lo, stack[s][i].hi );
					dmax = Math.max( dmax, stack[s][i].lo, stack[s][i].hi );
				}
				else {
					const v = value( s, i );
					if( v!==undefined ) {
						dmin = Math.min( dmin, v );
						dmax = Math.max( dmax, v );
					}
				}
			}
		});

		if( dmin==Infinity ) {
			dmin = 0;
			dmax = 1;
		}

		// bars and stacks start from 0: the range includes it
		if( type=="bar" || stacked ) {
			dmin = Math.min( dmin, 0 );
			dmax = Math.max( dmax, 0 );
		}

		// a readable scale, about one tick every 40px; the bounds given win, and the range is never empty
		const nice = niceScale( yaxis.min ?? dmin, yaxis.max ?? dmax, clamp( Math.floor( area.height/40 ), 2, 10 ) );
		const min = yaxis.min ?? nice.min;
		let max = yaxis.max ?? nice.max;
		if( max<=min ) {
			max = min+1;
		}

		// the y ticks: given, or one at each step
		const step = yaxis.step>0 ? yaxis.step : nice.step;
		const yticks = yaxis.ticks ?? makeTicks( min, max, step, v => this.#format(v) );

		// the plot: room on the left for the y name and tick texts, below for the x texts and
		// name; lines and areas keep 10px on the right
		const band = type=="bar";
		const yname = yaxis.name ? 14 : 0;
		const xname = xaxis.name ? 14 : 0;
		const ywidth = maxTextWidth( yticks ) + 8;

		const plot: IRect = {
			left: area.left + yname + ywidth,
			top: area.top + 6,
			width: area.width - yname - ywidth - ( band ? 0 : 10 ),
			height: area.height - 6 - 16 - xname,
		};

		if( plot.width<=0 || plot.height<=0 ) {
			return;
		}

		const right = plot.left + plot.width;
		const bottom = plot.top + plot.height;

		// bars: point i at the middle of band i; lines: the points span the width, a single one
		// at the middle
		const xstep = band ? plot.width/count : ( count>1 ? plot.width/( count-1 ) : 0 );
		const xpos = ( i: number ) => {
			if( band ) {
				return plot.left + ( i+0.5 )*xstep;
			}

			return count>1 ? plot.left + i*xstep : plot.left + plot.width/2;
		}

		// a value to its y in px; the base line at 0, or at the nearest bound when 0 is out
		const yfac = plot.height / ( max-min );
		const ypos = ( v: number ) => bottom - ( v-min )*yfac;
		const ybase = ypos( clamp( 0, min, max ) );

		// the x ticks: given, or the labels of the points
		let xticks = xaxis.ticks;
		if( !xticks ) {
			xticks = [];

			// the widest label
			let maxw = 0;

			for( let i=0; i<count; i++ ) {
				maxw = Math.max( maxw, textWidth( this.#label(i) ) );
			}

			// one label every n points: xaxis.step, or enough points for the widest label and
			// 8px; 1 at least
			const every = xaxis.step>0 ? Math.max( 1, Math.round( xaxis.step ) ) : Math.max( 1, Math.ceil( ( maxw+8 ) / ( xstep || plot.width ) ) );

			for( let i=0; i<count; i+=every ) {
				xticks.push( { value: i, text: this.#label(i) } );
			}
		}

		// a grid line and a text for each y tick inside the plot
		const grid = bld.group( ).addClass( "axis" );

		for( const t of yticks ) {
			const y = ypos( t.value );
			if( y<plot.top-0.5 || y>bottom+0.5 ) {
				continue;
			}

			grid.path( ).moveTo( plot.left, y ).lineTo( right, y ).addClass( "grid" );
			drawText( grid, plot.left-6, y, t.text, 'right', 'center' );
		}

		// a text under each x tick; a grid line only for ticks given, and not on bars
		for( const t of xticks ) {
			const x = xpos( t.value );
			if( xaxis.ticks && !band ) {
				grid.path( ).moveTo( x, plot.top ).lineTo( x, bottom ).addClass( "grid" );
			}

			drawText( grid, x, bottom+5, t.text, 'center', 'top' );
		}

		// the base line, then the names of the axes: x under its texts, y turned along the left side
		grid.path( ).moveTo( plot.left, ybase ).lineTo( right, ybase ).addClass( "base" );

		if( xaxis.name ) {
			drawText( grid, plot.left+plot.width/2, bottom+19, xaxis.name, 'center', 'top' ).addClass( "name" );
		}

		if( yaxis.name ) {
			const cy = plot.top + plot.height/2;
			drawText( grid, area.left, cy, yaxis.name, 'center', 'top' ).addClass( "name" ).rotate( -90, area.left, cy );
		}

		// the series
		const grp = bld.group( ).addClass( "plot" );

		// values may be out of fixed bounds: clipped to the plot, 5px wider on the sides for the points
		if( yaxis.min!==undefined || yaxis.max!==undefined ) {
			const { id } = bld.addClip( plot.left-5, plot.top, plot.width+10, plot.height );
			grp.clip( id );
		}

		if( band ) {
			// n bars side by side in a band (one when stacked): 80% of the band, MAX_BAR px each at most
			const n = stacked ? 1 : Math.max( 1, series.length );
			const w = Math.min( xstep*0.8/n, MAX_BAR );
			const gap = w>6 ? 1 : 0;	// 1px on each side: 2px between bars

			// no bar for a missing value
			series.forEach( ( serie, s ) => {
				for( let i=0; i<count; i++ ) {
					const v = value( s, i );
					if( v===undefined ) {
						continue;
					}

					let bar: SvgPath;

					// stacked: square, from its stack bounds; else in slot s of the band, rounded,
					// from the base line
					if( stack ) {
						const y0 = ypos( stack[s][i].lo );
						let y1 = ypos( stack[s][i].hi );

						// 2px between segments
						if( Math.abs( y1-y0 )>3 ) {
							y1 += y1<y0 ? 2 : -2;
						}

						bar = drawBar( grp, xpos(i)-w/2, w, y0, y1, 0 );
					}
					else {
						const x = xpos(i) - w*n/2 + s*w;
						bar = drawBar( grp, x+gap, w-gap*2, ybase, ypos(v), 4 );
					}

					// its color, its click and its tooltip
					this.#paint( bar.addClass( "bar" ), s, serie.color );
					this.#mark( bar, s, i, this.#tip( s, i, v ) );
				}
			});
		}
		else {
			// the areas under the lines, the points on top
			const areas = grp.group( );
			const lines = grp.group( );
			const dots  = grp.group( );

			// hover points only while they are not too many
			const ghosts = series.length*count<=MAX_GHOSTS;

			series.forEach( ( serie, s ) => {

				// the runs of consecutive values: a missing value breaks the line (stacked: it counts 0)
				type Pt = { i: number, x: number, y: number, ylo: number };
				const runs: Pt[][] = [];
				let run: Pt[] = null;

				for( let i=0; i<count; i++ ) {
					const v = stack ? stack[s][i].hi : value( s, i );
					if( v===undefined ) {
						run = null;
						continue;
					}

					if( !run ) {
						run = [];
						runs.push( run );
					}

					run.push( { i, x: xpos(i), y: ypos(v), ylo: stack ? ypos( stack[s][i].lo ) : ybase } );
				}

				for( const pts of runs ) {
					const first = pts[0];
					const last = pts[pts.length-1];

					// the area: down to the base line, or back along the top of the stack below;
					// a fill given replaces the tint, opaque
					if( type=="area" && pts.length>1 ) {
						const pth = areas.path( ).moveTo( first.x, first.ylo );
						pts.forEach( p => pth.lineTo( p.x, p.y ) );

						if( stack ) {
							for( let k=pts.length-1; k>0; k-- ) {
								pth.lineTo( pts[k].x, pts[k].ylo );
							}
						}
						else {
							pth.lineTo( last.x, last.ylo );
						}

						pth.closePath( ).addClass( "area" );
						this.#paint( pth, s, serie.color );

						if( serie.fill ) {
							pth.setStyle( "fill", serie.fill ).setStyle( "fillOpacity", "1" );
						}
					}

					// the line through the run
					if( pts.length>1 ) {
						const pth = lines.path( ).moveTo( first.x, first.y );

						for( let k=1; k<pts.length; k++ ) {
							pth.lineTo( pts[k].x, pts[k].y );
						}

						this.#paint( pth.addClass( "line" ), s, serie.color );
					}

					// points: always visible with dots or alone in their run, else only on hover
					// (ghost); the tooltip gives the value of the serie, not the stacked sum
					const visible = serie.dots || pts.length==1;
					if( visible || ghosts ) {
						for( const p of pts ) {
							const dot = dots.circle( p.x, p.y, 4 ).addClass( visible ? "dot" : "dot ghost" );
							this.#paint( dot, s, serie.color );
							this.#mark( dot, s, p.i, this.#tip( s, p.i, value( s, p.i ) ?? 0 ) );
						}
					}
				}
			});
		}
	}

	/**
	 * Radar: an axis for each point, clockwise from the top; a ring for each tick of the y scale;
	 * each serie a closed line, tinted inside.
	 */
	#drawRadar( bld: SvgBuilder, area: IRect ) {

		// the state, under short names
		const series = this.#series;
		const xaxis = this.#xaxis;
		const yaxis = this.#yaxis;

		// the number of axes: xaxis.max, or the length of the longest serie
		let count = xaxis.max ?? 0;
		if( xaxis.max===undefined ) {
			series.forEach( s => {
				count = Math.max( count, s.values?.length ?? 0 );
			} );
		}

		// less than 3 axes make no surface
		if( count<3 ) {
			return;
		}

		// the value of serie s on axis i; undefined when missing or not a finite number
		const value = ( s: number, i: number ) => {
			const v = series[s].values?.[i];
			return isNumber(v) ? v : undefined;
		}

		// room for the labels around: the widest one
		let maxw = 0;

		for( let i=0; i<count; i++ ) {
			maxw = Math.max( maxw, textWidth( this.#label(i) ) );
		}

		// centered; the radius leaves the widest label and 8px on the sides, 16px above and below
		const cx = area.left + area.width/2;
		const cy = area.top + area.height/2;
		const radius = Math.min( area.width/2 - maxw - 8, area.height/2 - 16 );

		if( radius<=10 ) {
			return;
		}

		// scale: the center at 0, lower for negative values
		let dmin = 0;
		let dmax = -Infinity;

		series.forEach( ( _, s ) => {
			for( let i=0; i<count; i++ ) {
				const v = value( s, i );
				if( v!==undefined ) {
					dmin = Math.min( dmin, v );
					dmax = Math.max( dmax, v );
				}
			}
		});

		// no values: 0 to 1
		if( dmax==-Infinity ) {
			dmax = 1;
		}

		// a readable scale, about one ring every 30px; the bounds given win, and the range is never empty
		const nice = niceScale( yaxis.min ?? dmin, yaxis.max ?? dmax, clamp( Math.floor( radius/30 ), 2, 6 ) );
		const min = yaxis.min ?? nice.min;
		let max = yaxis.max ?? nice.max;
		if( max<=min ) {
			max = min+1;
		}

		// the rings: the ticks (given, or one at each step) above the center, up to the outer ring
		const step = yaxis.step>0 ? yaxis.step : nice.step;
		const rings = ( yaxis.ticks ?? makeTicks( min, max, step, v => this.#format(v) ) ).filter( t => t.value>min && t.value<=max );

		// the axis i: 0 at the top, clockwise; a value out of the bounds stays on them
		const angle = ( i: number ) => ( i/count*360 - 90 ) * Math.PI/180;
		const point = ( i: number, v: number ) => {
			const r = ( clamp( v, min, max ) - min ) / ( max-min ) * radius;
			return { x: cx + r*Math.cos( angle(i) ), y: cy + r*Math.sin( angle(i) ) };
		}

		// a closed line through each axis, at the value v( i ) on axis i
		const polygon = ( grp: SvgGroup, v: ( i: number ) => number ) => {
			const pth = grp.path( );

			for( let i=0; i<count; i++ ) {
				const p = point( i, v(i) );
				if( i==0 ) {
					pth.moveTo( p.x, p.y );
				}
				else {
					pth.lineTo( p.x, p.y );
				}
			}

			return pth.closePath( );
		}

		// a ring for each tick
		const grid = bld.group( ).addClass( "axis radar" );

		for( const t of rings ) {
			polygon( grid, ( ) => t.value ).addClass( "grid" );
		}

		// each axis, from the center to the outer ring
		for( let i=0; i<count; i++ ) {
			const p = point( i, max );
			grid.path( ).moveTo( cx, cy ).lineTo( p.x, p.y ).addClass( "base" );

			// the label beyond the end of its axis, on the side of the axis
			const cos = Math.cos( angle(i) );
			const sin = Math.sin( angle(i) );
			const halign = Math.abs( cos )<0.3 ? 'center' : ( cos>0 ? 'left' : 'right' );
			const valign = Math.abs( sin )<0.3 ? 'center' : ( sin>0 ? 'top' : 'bottom' );
			drawText( grid, cx + ( radius+8 )*cos, cy + ( radius+8 )*sin, this.#label(i), halign, valign );
		}

		// the values of the rings, along the first axis
		for( const t of rings ) {
			drawText( grid, cx+4, point( 0, t.value ).y, t.text, 'left', 'center' );
		}

		// the series: the areas under the lines, the points on top
		const grp = bld.group( ).addClass( "plot" );
		const areas = grp.group( );
		const lines = grp.group( );
		const dots  = grp.group( );

		// hover points only while they are not too many
		const ghosts = series.length*count<=MAX_GHOSTS;

		series.forEach( ( serie, s ) => {
			// a value missing is at the center
			const at = ( i: number ) => value( s, i ) ?? min;

			// the tinted inside; a fill given replaces the tint, opaque
			const pth = polygon( areas, at ).addClass( "area" );
			this.#paint( pth, s, serie.color );

			if( serie.fill ) {
				pth.setStyle( "fill", serie.fill ).setStyle( "fillOpacity", "1" );
			}

			// then its outline
			this.#paint( polygon( lines, at ).addClass( "line" ), s, serie.color );

			// points: always visible, or only on hover (ghost); none for a missing value
			if( serie.dots || ghosts ) {
				for( let i=0; i<count; i++ ) {
					const v = value( s, i );
					if( v===undefined ) {
						continue;
					}

					const p = point( i, v );
					const dot = dots.circle( p.x, p.y, 4 ).addClass( serie.dots ? "dot" : "dot ghost" );
					this.#paint( dot, s, serie.color );
					this.#mark( dot, s, i, this.#tip( s, i, v ) );
				}
			}
		});
	}
}
