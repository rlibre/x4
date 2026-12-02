/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file rating.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvents, ComponentProps, EvChange } from '../../core/component';
import { EventCallback } from '../../core/core_events';
import { HBox } from '../boxes/boxes';
import { Icon } from '../icon/icon';
import { IComponentInterface, IFormElement } from '../../core/core_tools';

import icons from "../assets/icons"

import "./rating.module.scss"

interface RatingEventMap extends ComponentEvents {
	change: EvChange;
}

export interface RatingProps extends ComponentProps {
	steps?: number;		// count of stars; 5 by default
	value?: number;		// count of stars lit; 0: none
	icon?: string;		// the shape of a star; none: a solid star
	name?: string;		// the field name in a Form

	change?: EventCallback<EvChange>;
}

/**
 * A row of stars: a click on one lights it and the ones before it.
 *
 * @cssvar
 * ```
 * --rating
 * --rating-hover
 * --rating-checked
 * ```
 */
export class Rating extends HBox<RatingProps,RatingEventMap> {
	static classPrefix = "x4";

	#els: Component[];		// the stars, in order

	/**
	 * Builds the stars, lit by props.value.
	 */
	constructor( props: RatingProps ) {
		super( props );

		// this.props: a copy of props (Box adds its tag)
		this.props.steps = this.props.steps ?? 5;

		// the name is on the rating: a Form finds it, and reads its value as a number (queryInterface)
		if( props.name ) {
			this.setAttribute( "name", props.name );
		}

		this.addDOMEvent( 'click', (e) => this.#on_click(e) );
		this.#update( );
	}

	/**
	 * Builds the stars again, by the steps, the shape and the value.
	 */
	#update( ) {
		const props = this.props;
		const shape = props.icon ?? icons.star.solid;
		const value = props.value ?? 0;

		this.#els = [];

		for( let i=0; i<props.steps; i++ ) {
			this.#els.push( new Icon( { cls: i < value ? 'item checked' : 'item', iconId: shape } ) );
		}

		this.setContent( this.#els );
	}

	/**
	 * Gives the count of stars lit, 0 for none.
	 */
	getValue( ) {
		return this.props.value ?? 0;
	}

	/**
	 * Lights the first v stars; no event.
	 */
	setValue( v: number ) {
		this.props.value = v;
		this.#els.forEach( ( c, i ) => c.setClass( 'checked', i < v ) );
	}

	/**
	 * Sets the count of stars; the value is kept.
	 */
	setSteps( n: number ) {
		this.props.steps = n;
		this.#update( );
	}

	/**
	 * Sets the icon of the stars.
	 */
	setShape( icon: string ) {
		this.props.icon = icon;
		this.#update( );
	}

	/**
	 * A click on a star sets the value to its rank, and fires `change`.
	 */
	#on_click( ev: MouseEvent ) {
		// the star clicked: its svg, or the Icon itself
		const n = this.#els.findIndex( c => c.contains( ev.target as Node ) );
		if( n>=0 ) {
			// the star of the value, clicked again: none is lit
			this.setValue( n+1===this.props.value ? 0 : n+1 );
			this.fire( 'change', { value: this.props.value } );
		}
	}

	/**
	 * Gives a "form-element": a Form reads and sets the value as a number.
	 */
	override queryInterface<T extends IComponentInterface>( name: string ): T {
		if( name=="form-element" ) {
			const i: IFormElement = {
				getRawValue: ( ) => this.getValue( ),
				setRawValue: ( v: any ) => {
					this.setValue( +v );
				},
				isValid: ( ) => true,
			};

			return i as unknown as T;
		}

		return super.queryInterface( name );
	}
}
