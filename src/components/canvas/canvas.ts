/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|.2
 * 
 * @file canvas.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2025 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvent, ComponentEvents, ComponentProps } from '../../core/component';
import { EventCallback } from "../../core/core_events"
import { CanvasEx, createPainter } from './canvas_ex';

import './canvas.module.scss'

export interface EvPaint extends ComponentEvent {
	ctx: CanvasEx;		// the painter, in logical pixels, the scale applied
}

export interface CanvasEventMap extends ComponentEvents {
	paint: EvPaint;		// the canvas is to be drawn
}

export interface CanvasProps extends ComponentProps {
	paint_cb?: (ctx: CanvasEx ) => void;// simple callback
	paint?: EventCallback<EvPaint>		// or standard event (slower)
	clear?: boolean;					// clear background before painting
}

// ### Canvas #################################################################

/**
 * Standard Canvas; a class derived from it gives its props and its events:
 * class Scope extends Canvas<ScopeProps, ScopeEvents>
 */
export class Canvas<P extends CanvasProps = CanvasProps, E extends CanvasEventMap = CanvasEventMap> extends Component<P, E> {
	static classPrefix = "x4";

	#iwidth: number = -1;		// width of the last paint, in logical pixels; -1: none yet
	#iheight: number = -1;		// height of the last paint, in logical pixels
	#scale = 1.0;				// zoom of the whole drawing; 1: one unit per logical pixel
	#canvas: Component;			// the <canvas> element drawn on

	/**
	 * Builds the canvas; it paints again each time its size changes.
	 */
	constructor(props: P) {
		super(props);

		// the paint event of the props; a new size gives a new paint
		this.mapPropEvents( props, 'paint' );
		this.addDOMEvent('resized', () => {
			this.#paint();
		})

		// the <canvas> inside, sized at the first paint
		this.#iwidth = -1;
		this.#iheight = -1;
		this.#canvas = new Component({
			tag: 'canvas'
		});

		this.setContent( this.#canvas );
	}

	/**
	 * Zooms the whole drawing (1: no zoom) and paints again.
	 */
	scale(scale: number) {
		this.#scale = scale;
		this.#iwidth = -1;	// the buffer is sized again at the next paint
		this.redraw();
	}

	/**
	 * The <canvas> element drawn on.
	 */
	get canvas(): Component {
		return this.#canvas;
	}

	/**
	 * Gives the 2d context of the canvas, typed as CanvasEx: its extra methods are set only
	 * once a paint has run.
	 */
	getContext( ) {
		return (this.#canvas.dom as HTMLCanvasElement).getContext('2d') as CanvasEx;
	}

	#update_rep = 0;		// delayed redraws asked since the last paint

	/**
	 * Paints at once, or wait ms after the last call; when delayed calls keep coming, the 20th
	 * paints at once.
	 */
	public redraw(wait?: number) {

		if (wait !== undefined) {
			// each call delays the paint; too many in a row and it is done now
			if( ++this.#update_rep>=20 ) {
				this.clearTimeout( 'update' );
				this.#paint( );
			}
			else {
				this.setTimeout( 'update', wait, () => this.#paint() );
			}
		}
		else {
			this.clearTimeout( 'update' );
			this.#paint();
		}
	}

	#pixel_ratio = -1		// device pixel ratio of the last paint; can change when moving to another screen

	/**
	 * Draws the canvas now: sizes its buffer to the screen, sets the scale, then calls paint.
	 * Nothing when hidden or of no size.
	 */
	#paint() {
		this.#update_rep = 0;

		// hidden or of no size: nothing to draw
		if (!this.isVisible()) {
			return;
		}

		const dom = this.dom;
		const w = dom.clientWidth;
		const h = dom.clientHeight;

		if (!w || !h) {
			return;
		}

		// the buffer is sized again only when the size or the screen changed
		const ctx = this.getContext();
		const ratio = window.devicePixelRatio || 1;

		if (
			w !== this.#iwidth ||
			h !== this.#iheight ||
			ratio !== this.#pixel_ratio
		) {
			const canvas = this.canvas;

			// CSS size stays in logical pixels, while the backing buffer
			// uses the physical screen resolution.
			canvas.setAttribute('width', '' + Math.round(w * ratio));
			canvas.setAttribute('height', '' + Math.round(h * ratio));
			canvas.setStyleValue('width', w);
			canvas.setStyleValue('height', h);

			this.#iwidth = w;
			this.#iheight = h;
			this.#pixel_ratio = ratio;
		}

		// setTransform avoids accumulating transformations between paints.
		const scale = ratio * this.#scale;
		ctx.setTransform(scale, 0, 0, scale, 0, 0);

		// the painter, cleared when the props ask it
		const cc = createPainter(ctx, w, h);

		if (this.props.clear) {
			cc.clearRect(
				0,
				0,
				w / this.#scale,
				h / this.#scale
			);
		}

		// shifted by half a pixel: at a pixel ratio of 1, a 1px line on whole coordinates is sharp
		cc.save();
		cc.translate(-0.5, -0.5);
		this.paint(cc);
		cc.restore();
	}

	/**
	 * Draws the content: calls props.paint_cb when given, else fires `paint`. An error thrown
	 * while drawing is logged, not thrown.
	 */
	protected paint(ctx: CanvasEx ) {
		try {
			if( this.props.paint_cb ) {
				this.props.paint_cb( ctx );
			}
			else {
				this.fire('paint', { ctx } );
			}
		}
		catch (x) {
			console.assert(false, x);
		}
	}
}
