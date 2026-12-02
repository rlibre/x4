/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|.2
 * 
 * @file video.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentProps } from '../../core/component';
import { Box } from '../boxes/boxes';

import "./video.module.scss"

interface VideoProps extends ComponentProps {
	autoplay?: boolean;		// starts the playback by itself, as soon as the source can play
	muted?: boolean;
	playsInline?: boolean;	// on a phone: plays in the page, not full screen
	src?: string;			// a file to play (url); a stream, when there is one, is shown instead
	stream?: MediaStream;	// a camera, a screen, a canvas (captureStream)
}

/**
 * A video player: a file (src) or a stream (a camera, a screen, a canvas), its image fitted in
 * the box, black bands around.
 */
export class Video extends Box {
	static classPrefix = "x4";

	#vplayer: HTMLVideoElement;		// the <video> element, filling the box

	/**
	 * Builds the <video> and applies the options of the props.
	 */
	constructor( props: VideoProps ) {
		super( props );

		// the <video> is the whole content of the box
		const el = new Component( { cls: "vplayer", tag: 'video', } );
		this.setContent( el );

		this.#vplayer = el.dom as HTMLVideoElement;

		// only the options given: the others keep the defaults of the browser
		if( props.autoplay !== undefined ) {
			this.autoPlay = props.autoplay;
		}

		if( props.muted !== undefined ) {
			this.mute( props.muted );
		}

		if( props.playsInline !== undefined ) {
			this.playsInline = props.playsInline;
		}

		if( props.src ) {
			this.src = props.src;
		}

		// a stream, even none, always set: when there is one, it wins over src
		this.stream = props.stream;
	}

	/**
	 * The <video> element, for what the Video does not offer.
	 */
	get player( ) {
		return this.#vplayer;
	}

	/**
	 * The volume, 0 (silent) to 1 (full).
	 */
	get volume( ) {
		return this.player.volume;
	}

	/**
	 * Sets the volume, 0 (silent) to 1 (full); out of that range, the browser throws.
	 */
	set volume( vol: number ) {
		this.player.volume = vol;
	}

	/**
	 * True when the playback starts by itself, as soon as the source can play.
	 */
	get autoPlay( ) {
		return this.player.autoplay;
	}

	/**
	 * Starts the playback by itself, as soon as the source can play.
	 */
	set autoPlay( set: boolean ) {
		this.player.autoplay = set;
	}

	/**
	 * True when, on a phone, the video plays in the page, not full screen.
	 */
	get playsInline( ) {
		return this.player.playsInline;
	}

	/**
	 * On a phone, plays the video in the page; false: full screen.
	 */
	set playsInline( set: boolean ) {
		this.player.playsInline = set;
	}

	/**
	 * The url of the file, absolute; "" when there is none.
	 */
	get src( ) {
		return this.player.src;
	}

	/**
	 * Sets the file to play (url); a stream, when there is one, is shown instead.
	 */
	set src( url: string ) {
		this.player.src = url;
	}

	/**
	 * Shows a stream: a camera, a screen, a canvas (captureStream); null: none, the file of src
	 * again.
	 */
	set stream( stream: MediaStream ) {
		this.player.srcObject = stream;
	}

	/**
	 * The width of the image of the source, in pixels; 0 until it is known.
	 */
	get videoWidth( ) {
		return this.player.videoWidth;
	}

	/**
	 * The height of the image of the source, in pixels; 0 until it is known.
	 */
	get videoHeight( ) {
		return this.player.videoHeight;
	}

	/**
	 * True when the playback starts again at the end.
	 */
	get loop( ) {
		return this.player.loop;
	}

	/**
	 * Starts the playback again at the end.
	 */
	set loop( set: boolean ) {
		this.player.loop = set;
	}

	/**
	 * The length of the source, in seconds; NaN until it is known, Infinity for a stream.
	 */
	get duration( ) {
		return this.player.duration;
	}

	/**
	 * True when the sound is off.
	 */
	get muted( ) {
		return this.player.muted;
	}

	/**
	 * Turns the sound off; false: on.
	 */
	mute( set: boolean ) {
		this.player.muted = set;
	}

	/**
	 * True while the playback is paused, and before it starts.
	 */
	get paused( ) {
		return this.player.paused;
	}

	/**
	 * Pauses the playback; play resumes it from there.
	 */
	pause( ) {
		this.player.pause( );
	}

	/**
	 * Starts or resumes the playback; with no source, waits for one.
	 * @returns false when the playback could not start: the browser wants a click of the user
	 * first, the source cannot be played, or a pause or a new source interrupted it
	 */
	async play( ): Promise<boolean> {
		try {
			await this.player.play( );
			return true;
		}
		catch( e ) {
			return false;
		}
	}
}
