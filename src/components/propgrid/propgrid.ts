/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file propgrid.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Select } from "../select/select"
import { Button } from "../button/button"
import { Component, ComponentProps, EvChange, EvFocus } from "../../core/component"
import { HBox, VBox } from "../boxes/boxes"
import { Input } from "../input/input"
import { ListboxID, ListItem } from "../listbox/listbox"
import { Label, SimpleText } from "../label/label"
import { asap, isFunction, isNumber } from '../../core/core_tools';
import { Icon, ScrollView } from '../components'
import { ColorInput } from '../colorinput/colorinput'
import { EvColorChange } from '../colorpicker/colorpicker'

import icons from "../assets/icons"

import "./progrid.module.scss"

type IValue = boolean | number | string;
type IValueCB = ( name: string) => IValue;

export interface PropertyValue {
	type: 'boolean' | 'number' | 'string' | 'password' | 'options' | 'color' | 'label' | 'button';
	title?: string;		// the text before the editor (the name by default)
	desc?: string;		// the tooltip of the title
	name?: string;		// the key of the property: given to the callback, and to setPropValue
	value: IValue | IValueCB;	// a function is called with the name when the row is built; button: its label
	options?: ListItem[];	// for options: the items of the select
	swatches?: string[] | ( ( ) => string[] );	// for colors: offered in the picker; a function is called when it opens
	nullable?: boolean;	// for colors: "no color" can be chosen, the value is then null
	callback?: ( name: string, value: any ) => void;	// called with the new value of the editor
	live?: boolean;		// text, password, number: callback on each change, not only when the editor loses the focus
	cls?: string;		// classes added to the row
	step?: number;		// for numbers
	min?: number;
	max?: number;
	gadgets?: Component[];	// components after the editor, on its line
}

export interface PropertyGroup {
	title: string;		// null: the group has no header line
	desc?: string;		// shown under the title
	name?: string;		// set as data-group on its rows: enableGroup finds them by it
	icon?: string;
	cls?: string;
	collapsible?: boolean | number;  // -1 for collapsible+collapsed
	items: PropertyValue[];
	gadgets?: Component[];	// components on the header line, after the title
}

export interface PropertyProps extends ComponentProps {
	groups: PropertyGroup[];
	footer?: Component;	// under the scrolled properties, not scrolled
}

/**
 * A list of properties, by groups: a line per property, its title then its editor (checkbox,
 * input, select, color...). An editor gives its new value to the callback of its property.
 *
 * @cssvar
 * ```
 * --propertygrid-background
 * --propertygrid-odd-background
 * --propertygrid-even-background
 * --propertygrid-disabled-background
 * --propertygrid-hover-background
 * --propertygrid-focus-background
 * --propertygrid-input-background
 * --propertygrid-group-background
 * --propertygrid-group-color
 * --propertygrid-gadget-background
 * --propertygrid-gadget-color
 * ```
 */
export class PropertyGrid extends VBox {
	static classPrefix = "x4";

	#root: Component;			// the viewport of the scroller: the group headers and the rows
	#groups: PropertyGroup[];	// the groups shown, without the null ones

	#editors = new Map<string, Component>( );	// the editor of each property, by its name: no id, a name is not unique in a page

	/**
	 * Builds the scrolled body, the footer under it, and the rows of props.groups.
	 */
	constructor(props: PropertyProps) {
		super(props);

		// the footer keeps its size under the body
		if( props.footer ) {
			props.footer.setAttribute( "id", "footer" );
			props.footer.addClass( "packed" );
		}

		// the rows go in the viewport of the scroller
		const scroller = new ScrollView( { cls: "body" } );
		this.#root = scroller.getViewport( );

		this.#root.addClass( "root" );
		this.setContent( [
			scroller,
			props.footer,
		] );

		if( props.groups ) {
			this.setItems( props.groups );
		}
	}

	/**
	 * Replaces all the rows by the ones of these groups; null groups and null items are skipped.
	 */
	setItems( _grps: PropertyGroup[] ) {

		// the editors of the old rows are forgotten; no group: an empty grid
		this.#editors.clear( );

		if( !_grps || _grps.length==0 ) {
			this.#root.clearContent( );
			return;
		}

		this.#groups = _grps.filter( x => !!x );

		// per group: its header, then its rows, odd and even counted in the group
		let items: Component[] = [];

		for( const g of this.#groups ) {
			items.push( this.makeGroupHeader(g) );
			g.items.forEach( (i,idx) => {
				if( i ) {
					const row = this.makePropertyRow(i);
					row.addClass( idx&1 ? "even" : "odd" );
					if( g.name ) {
						row.setData( "group", g.name );
					}
					
					items.push( row );
				}
			});
		}

		this.#root.setContent( items );
	}

	/**
	 * Builds the header line of a group: title, gadgets, and the fold button when collapsible.
	 * Returns null when the title is null.
	 */
	makeGroupHeader( g: PropertyGroup ) {

		if( g.title===null ) {
			return null;
		}

		// folds or opens the group: the rows that follow the header, up to the next header
		const toggle = (e: Component) => {

			let visible: boolean;
			if (!e.hasClass("collapsed")) {
				e.addClass("collapsed");
				visible = false;
			}
			else {
				e.removeClass("collapsed");
				visible = true;
			}

			let p = e.nextElement();

			while (p && p.hasClass("row")) {
				p.show(visible);
				p = p.nextElement();
			}
		}

		// the title line (title, gadgets, fold button), the description under it
		let cls = "group";
		if( g.cls ) {
			cls += ' '+g.cls;
		}

		const tr = new HBox({
			cls,
			flex: 1,
			content: [
				new VBox( { flex: 1, content: [
					new HBox( { cls: 'hdr', content: [
						new Label({ flex:1, cls: "title", text: g.title, icon: g.icon }),
						g.gadgets ? new HBox( { cls: 'gadgets', content: g.gadgets } ) : null,
						g.collapsible? new Button({ icon: icons.updown, click: (e) => toggle(tr) }) : null,
					]}),
					g.desc ? new SimpleText({ cls: "desc", text: g.desc }) : null,
				]}),    
			]
		});

		// folded at start: later, once its rows follow it in the document
		tr.setClass("collapsible", !!g.collapsible );
		if( isNumber(g.collapsible) && g.collapsible<0 ) {
			asap( () => toggle( tr ) );
		}

		return tr;
	}

	/**
	 * Builds the line of a property: its title, then the editor of its type and its gadgets.
	 * The value of a function is computed and stored in item.value.
	 */
	makePropertyRow( item: PropertyValue ) {

		let use_hdr = true;

		// the value: a function gives it once, at the build
		let editor: Component;
		let value = isFunction(item.value) ? item.value( item.name ) : item.value;
		item.value = value;

		// the editor of the type; a checkbox, a select or a color gives each change to the
		// callback, an input when it loses the focus (and on each change when live)
		if (item.type === 'boolean') {
			editor = new Input({
				type: "checkbox",
				checked: value as boolean,
				dom_events: {
					change: ( e: Event ) => {
						item.callback?.( item.name, (editor.dom as HTMLInputElement).checked );
					}
				}
			});
			
		}
		else if (item.type === 'options') {
			editor = new Select( {
				value: value as ListboxID,
				items: item.options,
				change: ( e: EvChange ) => {
					item.callback?.( item.name, e.value );
				}
			});
		}
		else if (item.type === 'password') {
			editor = new Input({ 
				type: 'password',
				value: String(value),
				focus: ( e: EvFocus ) => {
					if( e.focus_out ) {
						item.callback?.( item.name, (editor as Input).getValue() );
					}
				},
				change: ( ) => {
					if( item.live ) {
						item.callback?.( item.name, (editor as Input).getValue() );
					}
				}
			});
		}
		else if (item.type === 'number') {
			editor = new Input({ 
				type: 'number',
				value: String(value),
				step: item.step,
				min: item.min,
				max: item.max,
				focus: ( e: EvFocus ) => {
					if( e.focus_out ) {
						item.callback?.( item.name, (editor as Input).getNumValue() );
					}
				},
				change: ( ) => {
					if( item.live ) {
						item.callback?.( item.name, (editor as Input).getNumValue() );
					}
				}
			});
		}
		else if (item.type === 'color') {
			editor = new ColorInput({
				color: value as string,
				format: "hex",
				picker: true,
				swatches: item.swatches,
				nullable: item.nullable,
				change: ( e: EvColorChange ) => {
					item.callback?.( item.name, e.value );
				}
			});
		}
		else if (item.type === 'label') {
			editor = new Label({
				text: value as string,
			});
		}
		else if (item.type === 'button') {
			// no title before it; a click calls the callback with an empty value
			use_hdr = false;
			editor = new Button({ 
				cls: "button",
				label: value as string, 
				click: ( ) => {
					item.callback?.( item.name, '' );
				}
			});
		}
		else {
			editor = new Input({ 
				type: 'text',
				value: value as string,
				focus: ( e: EvFocus ) => {
					if( e.focus_out ) {
						item.callback?.( item.name, (editor as Input).getValue() );
					}
				},
				change: ( ) => {
					if( item.live ) {
						item.callback?.( item.name, (editor as Input).getValue() );
					}
				}
			})
		}

		// kept by name, for setPropValue
		if( item.name ) {
			this.#editors.set( item.name, editor );
		}

		// the line: the title (the name by default, the description as tooltip), then the
		// editor and its gadgets in a label
		let cls = 'row';
		if( item.cls ) {
			cls += ' ' + item.cls;
		}

		editor.addClass( "x4flex" );

		const content: Component[] = [
			editor
		]

		if( item.gadgets ) {
			item.gadgets.forEach( g => {
				g.addClass( "gadget" );
				content.push( g );
			} );
		}

		return new HBox({
			cls,
			content: [
				use_hdr ? new Component({ cls: 'cell hdr', content: item.title ?? item.name, tooltip: item.desc }) : null,
				new HBox({ cls: 'cell', tag: "label", content }),
			]
		});
	}

	/**
	 * Shows a new value in the editor of the property name; the callback is not called and
	 * item.value is not changed. Nothing when no property has that name.
	 */
	setPropValue( name: string, value: any ) {
		// the property and its editor
		const all = this.#groups.flatMap( x => [ ...x.items ] ) ;
		const item = all.find( x => x.name==name );
		const editor = this.#editors.get( name );
		if( !item || !editor ) {
			return;
		}

		// set the way of its type; a number with the decimals of its step
		if (item.type === 'boolean') {
			(editor as Input).setCheck( value as boolean );
		}
		else if (item.type === 'options') {
			(editor as Select).setValue( value as string );
		}
		else if (item.type === 'number') {
			(editor as Input).setNumValue( value as number, -2 );
		}
		else if (item.type === 'color') {
			(editor as ColorInput).setColor( value as string );
		}
		else if (item.type === 'label') {
			(editor as Label).setText( value );
		}
		else {
			(editor as Input).setValue( value as string );
		}
	}

	/**
	 * Shows the values of an object, by property name ({ name: value }); see setPropValue.
	 */
	loadProperties( props: any ) {
		for( const p in props ) {
			this.setPropValue( p, props[p] );
		}
	}

	/**
	 * Enables or disables the rows of the group of this name; its header is not changed.
	 */
	enableGroup( group_name: string, ena = true ) {
		const els = this.queryAll( `.row[data-group="${group_name}"]` );
		els.forEach( x => x.enable( ena ) );
	}
}
