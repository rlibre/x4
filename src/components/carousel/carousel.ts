/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file carousel.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { EventCallback } from '../../core/core_events';
import { Component, ComponentEvents, ComponentProps, EvChange } from '../../core/component';
import { _tr } from '../../core/core_i18n';
import { clamp, sprintf, UnsafeHtml } from '../../core/core_tools';

import { HBox } from '../boxes/boxes';
import { Button } from '../button/button';
import { Image, ImageProps } from '../image/image';

import './carousel.module.scss';

export interface CarouselEvents extends ComponentEvents {
	change: EvChange;
}

/** a slide that is an image: loaded when it comes near the view */
export interface CarouselImage {
	src: string;
	alt?: string;
	/** over the bottom of the image */
	caption?: string | UnsafeHtml;
	/** cover by default: the image fills the slide, cut; contain: all of it, with margins */
	fit?: "cover" | "contain";
}

export type CarouselItem = Component | CarouselImage;

export interface CarouselProps extends Omit<ComponentProps,"content"> {
	/** the slides: components, or images */
	items?: CarouselItem[];
	/** the slides seen side by side, 1 by default; a move goes one slide further */
	perView?: number;
	/** the slide at the start (its index), 0 by default */
	index?: number;
	/** after the last slide comes the first one, and before the first the last */
	loop?: boolean;
	/** ms between two slides: it goes by itself (and loops), paused while the pointer is over it or the focus in it */
	autoplay?: number;
	/** the buttons previous and next on its sides; true by default */
	arrows?: boolean;
	/** a dot for each place, under the slides; true by default */
	dots?: boolean;
	/** the user (arrows, dots, swipe, keys) or the autoplay went to another slide: value is its index; not by the code */
	change?: EventCallback<EvChange>;
}

// the icons of the arrows previous and next
const icon_prev = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M11.21 2.5L5.71 8L11.21 13.5L10.5 14.21L4.29 8L10.5 1.79Z"/></svg>`;
const icon_next = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M5.5 1.79L11.71 8L5.5 14.21L4.79 13.5L10.29 8L4.79 2.5Z"/></svg>`;

/**
 * slides side by side, one place at a time (or perView): arrows, dots, a swipe with the finger or
 * the mouse, the arrow keys, and an autoplay. A slide is a component, or an image.
 *
 * @example
 * new Carousel( {
 *   height: 300, autoplay: 5000,
 *   items: photos.map( p => ( { src: p.url, alt: p.title, caption: p.title } ) ),
 * } )
 *
 * @cssvar
 * ```
 * --carousel-gap
 * --carousel-duration
 * --carousel-arrow-background
 * --carousel-arrow-color
 * --carousel-dot
 * --carousel-dot-active
 * --carousel-radius
 * --carousel-caption-color
 * --carousel-caption-background
 * --carousel-disabled-filter
 * ```
 */
export class Carousel extends Component<CarouselProps,CarouselEvents> {
	static classPrefix = "x4";

	#index = 0;					// the place shown: the index of the first slide seen
	#slides: Component[] = [];	// the slides, each in its frame
	#images = new Map<number, { image: Image, src: string }>( );	// slides that are images, not loaded yet, by index

	#viewport: Component;	// the window on the track; takes the swipes
	#track: Component;		// the row of the slides, moved by --carousel-index
	#prev: Button;			// the arrow to the place before
	#next: Button;			// the arrow to the next place
	#dots: HBox;			// a dot for each place

	#swipe: { id: number, x: number, y: number, dragging: boolean } = null;	// the pointer and where it went down; dragging: it moved more than a click; null: no swipe

	#hover = false;		// the pointer is over it: the autoplay waits
	#focus = false;		// the focus is in it: the autoplay waits

	/**
	 * Builds the viewport with its track and arrows, the dots, and shows the slides of props at
	 * props.index.
	 */
	constructor( props: CarouselProps ) {
		super( props );

		this.mapPropEvents( props, "change" );

		// the track of the slides in a viewport, with the arrows; the dots under it
		this.setContent( [
			this.#viewport = new Component( { cls: "viewport", content: [
				this.#track = new Component( { cls: "track" } ),
				this.#prev = new Button( { cls: "arrow prev", icon: icon_prev, tabindex: false, attrs: { "aria-label": _tr.global.carousel.prev }, click: ( ) => this.#go( this.#index-1 ) } ),
				this.#next = new Button( { cls: "arrow next", icon: icon_next, tabindex: false, attrs: { "aria-label": _tr.global.carousel.next }, click: ( ) => this.#go( this.#index+1 ) } ),
			] } ),
			this.#dots = new HBox( { cls: "dots" } ),
		] );

		// focusable (for the keys), and read as a carousel
		this.setAttribute( "tabindex", 0 );
		this.setAttribute( "role", "region" );
		this.setAria( "aria-roledescription", _tr.global.carousel.carousel );

		// the swipe on the viewport
		this.#viewport.setDOMEvents( {
			pointerdown: ( ev ) => this.#on_pointerdown( ev ),
			pointermove: ( ev ) => this.#on_pointermove( ev ),
			pointerup: ( ev ) => this.#on_pointerup( ev ),
			pointercancel: ( ev ) => this.#on_pointerup( ev ),
			// an image dragged by the browser would take the swipe
			dragstart: ( ev ) => ev.preventDefault( ),
		} );

		// the keys; the pointer over it and the focus in it pause the autoplay
		this.setDOMEvents( {
			keydown: ( ev ) => this.#on_key( ev ),
			pointerenter: ( ) => {
				this.#hover = true;
			},
			pointerleave: ( ) => {
				this.#hover = false;
			},
			focusin: ( ) => {
				this.#focus = true;
			},
			focusout: ( ) => {
				this.#focus = false;
			},
			// the timers of a component are not stopped when it leaves the page
			created: ( ) => this.#autoplay( ),
			removed: ( ) => this.clearTimeouts( ),
		} );

		// the slides, at the place given
		this.setItems( props.items ?? [], props.index ?? 0 );
	}

	/**
	 * The number of slides seen side by side: perView rounded, 1 at least.
	 */
	#perView( ) {
		return Math.max( 1, Math.round( this.props.perView ?? 1 ) );
	}

	/**
	 * The last place: the last slides fill the view; 0 when they all fit.
	 */
	#maxIndex( ) {
		return Math.max( 0, this.#slides.length - this.#perView( ) );
	}

	/**
	 * True when the ends join: loop, or an autoplay.
	 */
	#loops( ) {
		return !!this.props.loop || !!this.props.autoplay;
	}

	// ### places ###################################################################

	/**
	 * Goes to a place and starts the autoplay time again; beyond the ends, the other end when it
	 * loops, else the end. notify: fires change if the place changed (a move of the user, not of
	 * the code).
	 */
	#go( index: number, notify = true ) {
		const max = this.#maxIndex( );

		// past an end: the other end when it loops; otherwise #show keeps the end
		if( this.#loops( ) ) {
			index = index>max ? 0 : ( index<0 ? max : index );
		}

		// a move starts the time of the autoplay again
		this.#autoplay( );

		// the change is told only when the place moved
		if( this.#show( index ) && notify ) {
			this.fire( "change", { value: this.#index } );
		}
	}

	/**
	 * Shows a place, kept in the bounds, without event: slides, images, dots and arrows.
	 * @returns true when the place changed.
	 */
	#show( index: number ) {
		// the track moves by the css variable
		index = clamp( index, 0, this.#maxIndex( ) );
		const changed = index!=this.#index;

		this.#index = index;
		this.setStyleVariable( "--carousel-index", index+"" );

		// the images of the slides seen, and of their neighbours: ready for the next move
		const pv = this.#perView( );
		this.#load( index-1, index+pv );

		// the slides out of the view: no focus, no reader
		this.#slides.forEach( ( s, i ) => {
			const seen = i>=index && i<index+pv;
			s.setAttribute( "inert", !seen );
			s.setAria( "aria-hidden", !seen );
		} );

		// the dot of the place is the selected one
		this.#dots.enumChildComponents( false ).forEach( ( d, i ) => {
			d.setClass( "selected", i==index );
			d.setAria( "aria-current", i==index );
		} );

		// an arrow is disabled at its end, unless it loops
		const loops = this.#loops( );
		this.#prev.enable( loops || index>0 );
		this.#next.enable( loops || index<this.#maxIndex( ) );

		return changed;
	}

	/**
	 * Loads the images of the slides from to to (included) that are not loaded yet.
	 */
	#load( from: number, to: number ) {
		const n = this.#slides.length;
		if( !n ) {
			return;
		}

		for( let i=from; i<=to; i++ ) {
			// beyond an end, the slide of the other end, loop or not: the neighbours of the ends
			const k = ( ( i % n ) + n ) % n;
			const img = this.#images.get( k );
			if( img ) {
				img.image.setImage( img.src );
				this.#images.delete( k );
			}
		}
	}

	/**
	 * A component is the slide as it is; an image gives an Image, still empty, its url to load
	 * later, and the content of the slide (the image and its caption).
	 */
	#buildSlide( item: CarouselItem ) {
		if( item instanceof Component ) {
			return item;
		}

		// src given when it comes near the view (#load)
		const image = new Image<ImageProps>( { src: "", alt: item.alt, fit: item.fit ?? "cover" } );
		const content: Component[] = [ image ];

		if( item.caption ) {
			content.push( new Component( { cls: "caption", content: item.caption } ) );
		}

		return { image, src: item.src, content };
	}

	// ### autoplay #################################################################

	/**
	 * Starts the timer of the autoplay again, when there is one: a place further at each tick,
	 * the first after the last; fires change.
	 */
	#autoplay( ) {
		const ms = this.props.autoplay;
		if( !ms ) {
			return;
		}

		// a named timer: starting it again replaces it
		this.setInterval( "autoplay", ms, ( ) => {
			// paused while the user is on it, or the page is hidden
			if( this.#hover || this.#focus || this.#swipe || document.hidden ) {
				return;
			}

			// one place further, the first after the last; told like a move of the user
			const index = this.#index>=this.#maxIndex( ) ? 0 : this.#index+1;
			if( this.#show( index ) ) {
				this.fire( "change", { value: this.#index } );
			}
		} );
	}

	// ### swipe ####################################################################

	/**
	 * Notes where a swipe may start: main button, not on an arrow.
	 */
	#on_pointerdown( ev: PointerEvent ) {
		if( ev.button!=0 || Component.closest( ev.target as Element, ".arrow" ) ) {
			return;
		}

		this.#swipe = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, dragging: false };
	}

	/**
	 * The slides follow the pointer of the swipe, once it moved more than a click, along them.
	 */
	#on_pointermove( ev: PointerEvent ) {
		// only the pointer that went down
		const sw = this.#swipe;
		if( !sw || sw.id!=ev.pointerId ) {
			return;
		}

		let dx = ev.clientX - sw.x;

		if( !sw.dragging ) {
			// more than a click; along the slides, not across (the page scrolls)
			if( Math.abs( dx )<6 || Math.abs( dx )<Math.abs( ev.clientY - sw.y ) ) {
				return;
			}

			// captured: the click at the end goes to the viewport, not to what is in the slide
			sw.dragging = true;
			this.#viewport.setCapture( ev.pointerId );
			this.addClass( "dragging" );
		}

		// at an end, it resists
		const max = this.#maxIndex( );
		if( !this.#loops( ) && ( ( this.#index==0 && dx>0 ) || ( this.#index==max && dx<0 ) ) ) {
			dx /= 3;
		}

		// the track is shifted by the css variable, in px
		this.setStyleVariable( "--carousel-drag", dx+"px" );
	}

	/**
	 * Ends a swipe (pointerup or pointercancel): far enough (a fifth of a slide), it goes as many
	 * places as the slides it went over; else the slides go back.
	 */
	#on_pointerup( ev: PointerEvent ) {
		const sw = this.#swipe;
		if( !sw || sw.id!=ev.pointerId ) {
			return;
		}

		// the swipe ends; a click did not move anything
		this.#swipe = null;
		if( !sw.dragging ) {
			return;
		}

		// the slides leave the pointer, back to the place
		this.#viewport.releaseCapture( ev.pointerId );
		this.removeClass( "dragging" );
		this.setStyleVariable( "--carousel-drag", "0px" );

		// taken by the browser (the page scrolls): back to its place
		if( ev.type=="pointercancel" ) {
			return;
		}

		// a step: a slide and its gap, in px
		const dx = ev.clientX - sw.x;
		const gap = parseFloat( this.#track.getComputedStyle( ).columnGap ) || 0;
		const step = ( this.#viewport.getBoundingRect( ).width + gap ) / this.#perView( );

		// the slides it went over; less than one but more than a fifth: one
		let n = Math.round( -dx / step );
		if( n==0 && Math.abs( dx )>step/5 ) {
			n = dx<0 ? 1 : -1;
		}

		if( n ) {
			this.#go( this.#index + n );
		}
	}

	/**
	 * Left and right arrows: the place before or after; Home and End: the ends; fires change.
	 * Other keys are left to the browser.
	 */
	#on_key( ev: KeyboardEvent ) {
		switch( ev.key ) {
			case "ArrowLeft": {
				this.#go( this.#index-1 );
				break;
			}
			case "ArrowRight": {
				this.#go( this.#index+1 );
				break;
			}
			case "Home": {
				this.#go( 0 );
				break;
			}
			case "End": {
				this.#go( this.#maxIndex( ) );
				break;
			}
			default: {
				return;
			}
		}

		ev.preventDefault( );
	}

	// ### api ######################################################################

	/**
	 * Replaces the slides; index: the place to show (the current one by default), kept in the
	 * bounds. No change event.
	 */
	setItems( items: CarouselItem[], index = this.#index ) {
		const n = items.length;
		this.#images.clear( );

		// each slide in a frame, read as "n of count"; an image is loaded when it comes near the view
		this.#slides = items.map( ( item, i ) => {
			const built = this.#buildSlide( item );
			let s: Component;

			if( built instanceof Component ) {
				s = new Component( { cls: "slide", content: built } );
			}
			else {
				s = new Component( { cls: "slide image", content: built.content } );
				this.#images.set( i, { image: built.image, src: built.src } );
			}

			s.setAttribute( "role", "group" );
			s.setAria( "aria-roledescription", _tr.global.carousel.slide );
			s.setAria( "aria-label", sprintf( _tr.global.carousel.position, i+1, n ) );
			return s;
		} );

		// in the track, perView of them seen at once
		this.#track.setContent( this.#slides );
		this.setStyleVariable( "--carousel-per-view", this.#perView( )+"" );

		// a dot for each place
		const places = this.#maxIndex( ) + 1;
		this.#dots.setContent( Array.from( { length: places }, ( _, i ) => new Component( {
			tag: "button", cls: "dot",
			attrs: { type: "button", tabindex: -1, "aria-label": sprintf( _tr.global.carousel.position, i+1, places ) },
			dom_events: { click: ( ) => this.#go( i ) },
		} ) ) );

		// nothing to move: no commands
		const moves = places>1;
		this.#prev.show( moves && this.props.arrows!==false );
		this.#next.show( moves && this.props.arrows!==false );
		this.#dots.show( moves && this.props.dots!==false );

		// then the place, shown whatever the one before
		this.#index = -1;
		this.#show( index );
	}

	/**
	 * Goes to a place, without a change event; beyond the ends: the end. The autoplay time
	 * starts again.
	 */
	select( index: number ) {
		this.#show( index );
		this.#autoplay( );
	}

	/**
	 * The next place, the first after the last when it loops; without a change event.
	 */
	next( ) {
		this.#go( this.#index+1, false );
	}

	/**
	 * The place before, the last before the first when it loops; without a change event.
	 */
	prev( ) {
		this.#go( this.#index-1, false );
	}

	/**
	 * The place shown: the index of the first slide seen.
	 */
	getIndex( ) {
		return this.#index;
	}

	/**
	 * The number of slides.
	 */
	getCount( ) {
		return this.#slides.length;
	}
}
