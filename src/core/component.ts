/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file component.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { isArray, UnsafeHtml, isNumber, Rect, Constructor, forEachClass } from './core_tools';
import { CoreElement } from './core_element';
import { AriaAttributes, unitless } from './core_styles';
import { CoreEvent, EventMap } from './core_events';
import { addEvent, DOMEventHandler, GlobalDOMEvents, COMPONENT } from './core_dom';
import { Application, EvMessage } from './core_application';
import { makeState } from './core_state.js';
import { Shortcuts, ShortcutCallback, ShortcutOptions } from './core_shortcuts';

/**
 * HTML attributes by name; false removes one.
 */
type ComponentAttributes = Record<string,string|number|boolean>;

/**
 * A function given to JSX in place of a class or a tag: it returns the component, or the
 * components.
 */
type CreateComponentCallBack =  ( attrs: Record<string,string> ) => Component | Component[];

const FRAGMENT = Symbol( "fragment" );			// the JSX fragment, given to createElement in place of a class

const RE_NUMBER = /^-?\d+(\.\d*)?$/;			// a string that is a plain number: setStyle adds "px" to it

/**
 * The css classes of a component: the name of each class of its chain, in lower case, after
 * the prefix that class declares itself (not the one of its parent), then "x4":
 *
 * ```
 * static classPrefix = "<your prefix>";
 * ```
 *
 * every component of x4 declares "x4" (x4button...); the classes of an application have
 * none unless they declare one. A plain Component gets "x4-comp" and "x4".
 */
function genClassNames( x: any ): string[] {

	// a plain Component
	let self = Object.getPrototypeOf(x);
	if( self.constructor==Component ) {
		return ["x4-comp","x4"];
	}

	// up the chain of classes, to Component excluded
	const classes = [];

	while (self && self.constructor !== Component ) {
		const clsname:string = self.constructor.name;
		const prefix: string = Object.prototype.hasOwnProperty.call(self.constructor,"classPrefix") ? self.constructor.classPrefix :  "";
		classes.push( prefix+clsname.toLowerCase() );
		self = Object.getPrototypeOf(self);
	}

	// the class common to all components
	classes.push( "x4" );
	return classes;
}

/**
 * What a component can hold: components, texts (escaped), html, a number. false and null are
 * skipped, to write `cond && comp` in a list.
 */
export type ComponentContent = Component | Component[] | string | string[] | UnsafeHtml| UnsafeHtml[] | number | boolean;

let gen_id = 1000;		// the number of the next id made by makeUniqueComponentId

/**
 * Returns a new id for an element, unique in the page: "x4-1000", "x4-1001"...
 */
export const makeUniqueComponentId = ( ) => {
	return `x4-${gen_id++}`;
}

/**
 * CSS properties. A number gets "px", except for the unitless properties
 * (opacity, lineHeight, flexGrow...).
 */
export type StyleProps = {
	[K in keyof CSSStyleDeclaration]?: CSSStyleDeclaration[K] | number;
};

/**
 * Base properties for all components.
 */
export interface ComponentProps {
	/** HTML tag name (default: `"div"`). */
	tag?: string;
	/** Namespace for SVG/MathML elements (the element is made by createElementNS). */
	ns?: string;
	/** Inline CSS styles. */
	style?: StyleProps;
	/** HTML attributes; false removes one. */
	attrs?: Record<string,string|number|boolean>;
	/** Child content (components, strings, or HTML). */
	content?: ComponentContent;
	/** DOM event listeners. */
	dom_events?: GlobalDOMEvents;
	/** Additional CSS classes, separated by spaces. */
	cls?: string;
	/** Element ID. */
	id?: string;

	// shortcuts
	/** Width (px or string like `"50%"` or `"3em"`). */
	width?: string | number;
	/** Height (px or string like `"50%"`). */
	height?: string | number;
	/** Component is initially disabled, from its construction; a derived class's enable( false ) is called once it is in the document. */
	disabled?: boolean,
	/** Component is initially hidden. */
	hidden?: boolean,
	/** Enables flex layout (boolean) or sets flex-grow (number). */
	flex?: boolean | number;
	/** Stretches it across its flex parent (align-self: stretch, by the class `x4stretch`). */
	stretch?: boolean;
	/** Tooltip text. */
	tooltip?: string;
	/** Existing DOM element to wrap; all other props are then ignored. */
	existingDOM?: HTMLElement;
}

/**
 * The base of the events of the components.
 */
export interface ComponentEvent extends CoreEvent {
}

/**
 * The base of the event maps of the components: the type of each event, by its name.
 */
export interface ComponentEvents extends EventMap {
}

/**
 * Base component class with DOM integration and event handling.
 * Auto-generates CSS classes: the prefixed names of its class chain (e.g., `x4button`) and `x4`;
 * a plain Component gets `x4-comp`.
 *
 * @example
 * ```ts
 * // Basic div
 * const div = new Component({ tag: "div", content: "Hello" });
 *
 * // Custom element
 * class MyComponent extends Component {}
 * const inst = new MyComponent({ cls: "my-class" });
 * ```
 */
export class Component<P extends ComponentProps = ComponentProps, E extends ComponentEvents = ComponentEvents> 
		extends CoreElement<E> {
	static classPrefix = "x4";

	/** The underlying DOM element of the component. */
	readonly dom: Element;

	/** The properties passed to the component's constructor. */
	readonly props: P;
	
	/**
	 * @deprecated To be removed: never set nor read by x4, always undefined.
	 */
	protected readonly clsprefix: string;

	#store: Map<string|symbol,any>;			// the values of setInternalData, made at the first one
	#pstate: any;							// the states of loadPState by name, made at the first one
	#shortcuts: Shortcuts;					// its keyboard shortcuts, made at the first addShortcut

	/**
	 * Builds the element from props (tag, classes, styles, content, events), or takes
	 * props.existingDOM as it is.
	 */
	constructor(props: P) {
		super( );

		// props are kept as given, not copied
		this.props = props;

		// an existing element is taken as it is
		if( props.existingDOM ) {
			this.dom = props.existingDOM;
		}
		else {
			// the element, a div by default
			if( props.ns ) {
				this.dom = document.createElementNS( props.ns, props.tag ?? "div" );
			}
			else {
				this.dom = document.createElement( props.tag ?? "div" );
			}

			// its attributes, classes, visibility, flex layout and id
			if (props.attrs) {
				this.setAttributes( props.attrs );
			}

			if( props.cls ) {
				this.addClass( props.cls );
			}

			if( props.hidden ) {
				this.show( false );
			}

			if( props.flex ) {
				this.addClass( "x4flex" );
				if( props.flex!==true && props.flex!==1 ) {
					this.setStyle( {
						"flexGrow": props.flex+""
					});
				}
			}

			if( props.stretch ) {
				this.addClass( "x4stretch" );
			}
			
			if( props.id!==undefined ) {
				this.setAttribute( "id", props.id );
			}

			// the size (a number is in px) and the tooltip
			if( props.width!==undefined ) {
				this.setStyleValue( "width", props.width );
			}

			if( props.height!==undefined ) {
				this.setStyleValue( "height", props.height );
			}

			if( props.tooltip ) {
				this.setAttribute( "tooltip", props.tooltip );
			}

			// the style, the content (0 is shown) and the DOM events
			if( props.style ) {
				this.setStyle( props.style );
			}

			if( props.content || props.content===0 ) {
				this.setContent( props.content );
			}

			if( props.dom_events ) {
				this.setDOMEvents( props.dom_events );
			}

			// the classes of its class chain
			const classes = genClassNames( this );
			this.dom.classList.add( ...classes );

			// disabled at once; enable( false ) again once in the document, for a derived class
			// whose enable() needs its children (built after this constructor), unless it was
			// enabled in between
			if( props.disabled ) {
				this.#markDisabled( true );

				this.addDOMEvent( "created", ( ) => {
					if( this.isDisabled( ) ) {
						this.enable( false );
					}
				} );
			}
		}

		// the element knows its component (componentFromDOM)
		(this.dom as any)[COMPONENT] = this;
	}

	/**
	 * Attaches a listener for global messages dispatched by the application.
	 * The listener is automatically removed when the component's DOM element is removed.
	 * @param cb - The callback function to execute when a global message is received.
	 */
	onGlobalEvent( cb: ( ev: EvMessage ) => void ) {
		
		const off = Application.instance().on( "global", ev => {
			cb( ev );
		})

		this.addDOMEvent( "removed", ( ) => off.off() );
	}

	// ### CLASSES ###############################################################################

	/**
	 * Checks if the component's DOM element has a specific CSS class.
	 * @param cls - The CSS class name to check.
	 * @returns `true` if the class is present, `false` otherwise.
	 */
	hasClass( cls: string ) {
		return this.dom.classList.contains( cls );
	}

	/**
	 * Adds one or more CSS classes to the component's DOM element.
	 * Multiple classes can be provided as a space-separated string.
	 * @param cls - The CSS class(es) to add; empty or null adds nothing.
	 */
	addClass( cls: string ) {
		if( !cls ) {
			return;
		}

		// one name: as it is; several, separated by spaces: one by one (spaces in a row, at the
		// ends, skipped)
		if( cls.includes( " " ) ) {
			forEachClass( cls, name => this.dom.classList.add( name ) );
		}
		else {
			this.dom.classList.add( cls );
		}
	}

	/**
	 * Removes one or more CSS classes from the component's DOM element.
	 * If `*` is passed as the class name, all classes will be removed (those of x4 too).
	 * Multiple classes can be provided as a space-separated string.
	 * @param cls - The CSS class(es) to remove, or `*` to clear all.
	 */
	removeClass( cls: string ) {
		if( !cls ) {
			return;
		}

		if( cls=='*' ) {
			this.dom.classList.value = "";
			return;
		}

		// one name: as it is; several, separated by spaces: one by one
		if( cls.includes( " " ) ) {
			forEachClass( cls, name => this.dom.classList.remove( name ) );
		}
		else {
			this.dom.classList.remove( cls );
		}
	}

	/**
	 * Removes all CSS classes from the component's DOM element that match a given regular expression.
	 * @param re - The regular expression to match against class names.
	 */
	removeClassEx( re: RegExp ) {
		const all = Array.from( this.dom.classList );
		all.forEach( x => {
			if( x.match(re) ) {
				this.dom.classList.remove( x );
			}
		});
	}

	/**
	 * Toggles the presence of one or more CSS classes on the component's DOM element.
	 * If a class is present, it's removed; otherwise, it's added.
	 * Multiple classes can be provided as a space-separated string.
	 * @param cls - The CSS class(es) to toggle.
	 */
	toggleClass( cls: string ) {
		if( !cls ) {
			return;
		}
		
		const toggle = ( x: string ) => {
			this.dom.classList.toggle(x);
		}

		if( cls.indexOf(' ')>=0 ) {
			const ccs = cls.split( " " ).filter( x => x );
			ccs.forEach( toggle );
		}
		else {
			toggle( cls );
		}
	}

	/**
	 * Sets or removes a CSS class based on a boolean condition.
	 * @param cls - The CSS class to manage.
	 * @param set - If `true`, the class is added; if `false`, it's removed. Defaults to `true`.
	 * @returns The component instance for chaining.
	 */
	setClass( cls: string, set: boolean = true ) : this {
		if( set ) {
			this.addClass(cls);
		}
		else {
			this.removeClass( cls );
		}

		return this;
	}

	// ### ATTRIBUTES ###############################################################################

	/**
	 * Sets multiple HTML attributes on the component's DOM element, as setAttribute does.
	 * @param attrs - An object where keys are attribute names and values are their corresponding values.
	 * @returns The component instance for chaining.
	 */
	setAttributes( attrs: ComponentAttributes ): this {
		for( const name in attrs ) {
			this.setAttribute( name, attrs[name] );
		}

		return this;
	}

	/**
	 * Sets a single HTML attribute on the component's DOM element.
	 * `null` or `undefined` removes the attribute. `false` removes it too (a boolean attribute:
	 * disabled, required...), except for the attributes whose value is the word "true" or
	 * "false": draggable, spellcheck, contenteditable and every aria-*, which get "false".
	 * @param name - The name of the attribute.
	 * @param value - The value of the attribute; `true` is written "true".
	 */
	setAttribute( name: string, value: string | number | boolean ) {
		// the attributes whose value is the word "true" or "false", as every aria-*: taken off,
		// they would get their default, not false
		const lower = name.toLowerCase( );
		const takesFalse = lower=="draggable" || lower=="spellcheck" || lower=="contenteditable" || lower.startsWith( "aria-" );

		// false: the word for these attributes, the absence for the others (boolean attributes)
		if( value===false && takesFalse ) {
			this.dom.setAttribute( name, "false" );
		}
		else if( value===null || value===undefined || value===false ) {
			this.dom.removeAttribute( name );
		}
		else {
			this.dom.setAttribute( name, ""+value );
		}
	}

	/**
	 * Retrieves the value of an HTML attribute from the component's DOM element.
	 * @param name - The name of the attribute.
	 * @returns The string value of the attribute, or `null` if not present.
	 */
	getAttribute( name: string ): string {
		return this.dom.getAttribute( name );
	}

	/**
	 * Retrieves the value of a `data-*` attribute from the component's DOM element.
	 * @param name - The suffix of the `data-` attribute (e.g., for `data-foo`, use `"foo"`).
	 * @returns The string value of the `data-*` attribute, or `null` if not present.
	 *
	 * @see Component.setData
	 * @see Component.getIntData
	 * @see Component.setInternalData
	 * @see Component.getInternalData
	 */
	getData( name: string ) : string {
		return this.getAttribute( "data-"+name );
	}

	/**
	 * Retrieves the integer value of a `data-*` attribute from the component's DOM element.
	 * Returns `undefined` if the attribute is not present or cannot be parsed as a number.
	 * @param name - The suffix of the `data-` attribute.
	 * @returns The integer value of the `data-*` attribute, or `undefined`.
	 */
	getIntData( name: string ) : number {
		const v = parseInt( this.getAttribute( "data-"+name ) );
		if( Number.isFinite(v) ) {
			return v;
		}

		return undefined;
	}

	/**
	 * Sets the value of a `data-*` attribute on the component's DOM element.
	 * @param name - The suffix of the `data-` attribute.
	 * @param value - The string value to set; null removes the attribute.
	 */
	setData( name: string, value: string ) {
		return this.setAttribute( "data-"+name, value );
	}

	/**
	 * Stores a value of any type under a name, as setData does, but in the component, not
	 * in the DOM.
	 * @returns The component instance for chaining.
	 */
	setInternalData<T>( name: string|symbol, value: T ): this {
		if( !this.#store ) {
			this.#store = new Map( );
		}

		this.#store.set( name, value );
		return this;
	}

	/**
	 * The value stored under a name by setInternalData.
	 * @returns undefined when there is none
	 */
	getInternalData<T = any>( name: string|symbol ): T {
		return this.#store?.get(name) as T;
	}

	// ### DOM EVENTS ###############################################################################

	/**
	 * Adds a DOM event listener to the component's DOM element, after those it already has.
	 * Besides the events of the browser, x4 sends "created" and "removed" (the element enters or
	 * leaves the document) and "resized".
	 * A listener that returns `true` stops the ones added after it on this element.
	 * @param name - The name of the DOM event (e.g., `'click'`, `'mouseover'`).
	 * @param listener - The event handler function.
	 * @param prepend - Not used: the listener always runs after the others.
	 */
	addDOMEvent<K extends keyof GlobalDOMEvents>( name: K, listener: GlobalDOMEvents[K], prepend = false ) {
		addEvent( this.dom, name, listener as DOMEventHandler, prepend );
	}

	/**
	 * Sets multiple DOM event listeners on the component's DOM element, as addDOMEvent does.
	 * @param events - An object where keys are event names and values are their corresponding handler functions.
	 */
	setDOMEvents( events: GlobalDOMEvents ) {
		for( const name in events ) {
			this.addDOMEvent( name as any, (events as any)[name] );
		}
	}

	// ### HILEVEL EVENTS ###############################################################################

	/**
	 * Listens to the events named: the handler of each one given in props (props.click...)
	 * is added with `on`; the others are skipped.
	 * @internal
	 */
	protected mapPropEvents<N extends keyof E>(props: P, ...elements: N[] ) {
		const p = props as any;
		elements.forEach( n => {
			if (Object.prototype.hasOwnProperty.call(p,n) && p[n]) {
				this.on( n, p[n] );
			}
		});
	}

	// ### CONTENT ###############################################################################

	/**
	 * Removes all child nodes from the component's DOM element.
	 */
	clearContent( ) {
		const d = this.dom;

		while( d.firstChild ) {
			d.removeChild( d.firstChild );
		}
	}

	/**
	 * Replaces the entire content of the component's DOM element with new content.
	 * Any existing content will be cleared before the new content is added.
	 * @param content - The new content to set. Can be a single item or an array of items.
	 */
	setContent( content: ComponentContent ) {
		this.clearContent( );
		this.appendContent( content );
	}

	/**
	 * Appends content to the end of the component's DOM element.
	 * Content can be a single Component, an array of Components, a string, an array of strings,
	 * raw HTML, an array of raw HTML, or a number. A string is added as text, not parsed as HTML.
	 * @remarks
	 * `true` and other types are skipped with a warning in the console. false and null are
	 * skipped silently, to write optional items:
	 * setContent( [
	 * 	optional ? myControl : null,
	 * ])
	 * @param content - The content to append.
	 */
	appendContent( content: ComponentContent ) {
		// appends one item to d, the element or a fragment
		const set = ( d: any, c: Component | string | UnsafeHtml | number | boolean ) => {

			if (c instanceof Component ) {
				d.appendChild( c.dom );
			}
			else if( c instanceof UnsafeHtml) {
				d.insertAdjacentHTML( 'beforeend' , c.toString() );
			}
			else if (typeof c === "string" || typeof c === "number") {
				const tnode = document.createTextNode(c.toString());
				d.appendChild( tnode );
			}
			else if( c ) {
				console.warn("Unknown type to append: ", c);
			}
		}

		// one item, or a short list: straight into the element
		if( !isArray(content) ) {
			set( this.dom, content );
		}
		else if( content.length<=8 ) {
			for( const c of content ) {
				set( this.dom, c );
			}
		}
		// a longer list is built in a fragment, then added to the element at once
		else {
			const fragment = document.createDocumentFragment( ) as any;

			// a fragment has no insertAdjacentHTML: the html is parsed in a div, its nodes
			// are moved to the end of the fragment
			fragment.insertAdjacentHTML = ( position: string, html: string ) => {
				const temp = document.createElement('div');
				temp.innerHTML = html;
				const nodes = Array.from(temp.childNodes);
				fragment.append( ...nodes );
			}

			for (const child of content ) {
				set( fragment, child );
			}

			this.dom.appendChild( fragment );
		}
	}		

	/**
	 * Prepends content to the beginning of the component's DOM element.
	 * Content can be a single Component, an array of Components, a string, an array of strings,
	 * raw HTML, an array of raw HTML, or a number. Other values are skipped with a warning in
	 * the console.
	 * @param content - The content to prepend.
	 */
	prependContent( content: ComponentContent ) {
		// puts one item first in the element
		const d = this.dom;
		const set = ( c: Component | string | UnsafeHtml | number | boolean ) => {
			if (c instanceof Component ) {
				d.insertAdjacentElement( 'afterbegin', c.dom );
			}
			else if( c instanceof UnsafeHtml) {
				d.insertAdjacentHTML( 'afterbegin', c.toString() );
			}
			else if (typeof c === "string" || typeof c === "number") {
				d.insertAdjacentText( 'afterbegin', c.toString() );
			}
			else {
				console.warn("Unknown type to append: ", c);
			}
		}

		// one item, or each item of a list in turn
		if( !isArray(content) ) {
			set( content );
		}
		else {
			const fragment = document.createDocumentFragment( );

			for (const child of content ) {
				set( child );
			}

			d.insertBefore( fragment, d.firstChild );
		}
	}

	/**
	 * Removes a specific child component from this component's DOM element.
	 * @param child - The child component instance to remove; it must be a direct child (the DOM throws otherwise).
	 * @see clearContent
	 */
	removeChild( child: Component ) {
		this.dom.removeChild( child.dom );
	}

	/**
	 * Queries all descendant DOM elements matching a CSS selector and wraps them as Component instances
	 * (an element without a component gets a new plain Component, see wrapDOM).
	 * @param selector - The CSS selector string.
	 * @returns An array of Component instances.
	 */
	queryAll( selector: string ): Component[] {
		const all = this.dom.querySelectorAll( selector );
		const rc = new Array( all.length );
		all.forEach( (x,i) => rc[i]=wrapDOM(x as HTMLElement) );
		return rc;
	}

	/**
	 * Queries the first descendant DOM element matching a CSS selector, and returns its component.
	 * Unlike queryAll, the element is not wrapped.
	 * @param selector - The CSS selector string.
	 * @returns The component of the first matching element, `null` if no match is found, `undefined`
	 * if that element has no component.
	 */
	query<T extends Component = Component>( selector: string ): T {
		const r = this.dom.querySelector( selector );
		return componentFromDOM<T>(r);
	}

	// ### STYLES ###############################################################################

	/**
	 * Sets an ARIA attribute on the component's DOM element, as setAttribute does.
	 * @param name - The name of the ARIA attribute (e.g., `'aria-label'`).
	 * @param value - The value of the ARIA attribute.
	 * @returns The component instance for chaining.
	 */
	setAria( name: keyof AriaAttributes, value: string | number | boolean ): this {
		this.setAttribute( name as string, value );
		return this;
	}

	/**
	 * Sets multiple inline CSS styles on the component's DOM element.
	 * Numbers, and strings that are a plain number (`"12"`), get `"px"` unless the property is unitless.
	 * @param style - An object where keys are CSS property names and values are their corresponding styles.
	 * @returns The component instance for chaining.
	 */
	setStyle( style: StyleProps ): this {
		const _style = (this.dom as HTMLElement).style;

		for( const name in style ) {

			// a plain number is in px
			let value: any = style[name];
			if( !unitless[name] && (isNumber(value) || RE_NUMBER.test(value)) ) {
				value += "px";
			}

			(_style as any)[name] = value;
		}

		return this;
	}

	/**
	 * Sets a single inline CSS style property on the component's DOM element.
	 * A number gets `"px"` unless the property is unitless; a string is set as it is.
	 * @param name - The name of the CSS property.
	 * @param value - The value of the CSS property.
	 * @returns The component instance for chaining.
	 */
	setStyleValue<K extends keyof CSSStyleDeclaration>( name: K, value: CSSStyleDeclaration[K] | number ): this {

		const _style = (this.dom as HTMLElement).style;

		// a number is in px, unless the property has no unit
		if( isNumber(value) ) {
			let v = value+"";
			if( !unitless[name as string] ) {
				v += "px";
			}
			
			(_style as any)[name] = v;
		}
		else {
			_style[name] = value;
		}

		return this;
	}

	/**
	 * Retrieves the inline CSS style value of a property: the one set on the element itself
	 * (setStyle, setStyleValue, its style attribute), not the computed one.
	 * @param name - The name of the CSS property.
	 * @returns The value of the inline CSS property; `""` when it has none.
	 */
	getStyleValue<K extends keyof CSSStyleDeclaration>( name: K ) {
		const _style = (this.dom as HTMLElement).style;
		return _style[name];
	}

	/**
	 * Sets the width of the component.
	 * @param w - The width value. Can be a number (interpreted as pixels) or a string (e.g., `"100px"`, `"50%"`).
	 */
	setWidth( w: number | string ) {
		this.setStyleValue( "width", isNumber(w) ? w+"px" : w );
	}

	/**
	 * Sets the height of the component.
	 * @param h - The height value. Can be a number (interpreted as pixels) or a string (e.g., `"100px"`, `"50%"`).
	 */
	setHeight( h: number | string ) {
		this.setStyleValue( "height", isNumber(h) ? h+"px" : h );
	}

	/**
	 * Sets a CSS custom property (CSS variable) on the component's DOM element.
	 * @param name - The name of the CSS variable (e.g., `'--my-color'`).
	 * @param value - The value to set for the CSS variable.
	 */
	setStyleVariable( name: string, value: string ) {
		(this.dom as HTMLElement).style.setProperty( name, value );
	}

	/**
	 * Retrieves the value of a CSS custom property (CSS variable) for the component.
	 * The computed style of the element is used.
	 * @param name - The name of the CSS variable.
	 * @returns The string value of the CSS variable.
	 */
	getStyleVariable( name: string ) {
		const style = this.getComputedStyle( );
		return style.getPropertyValue( name );
	}

	/**
	 * Retrieves the computed style for the component's DOM element.
	 * @returns A `CSSStyleDeclaration` object representing the computed styles.
	 */
	getComputedStyle( ) {
		return getComputedStyle( this.dom );
	}

	/**
	 * Sets pointer capture on the component's DOM element for a specific pointer: its moves and
	 * its release come to the component, even outside of it.
	 *
	 * A drag ends on pointerup and on pointercancel alike: the browser cancels a pointer (a touch
	 * taken by a gesture...) without a pointerup, and releases the capture itself.
	 * @param pointerId - The unique ID of the pointer.
	 *
	 * @example
	 * control.setDOMEvents( {
	 * 	pointerdown: ( ev ) => {
	 * 		ev.preventDefault( );	// Prevent default browser actions
	 * 		control.setCapture( ev.pointerId );
	 * 	},
	 * 	pointerup: ( ev ) => endDrag( ev ),
	 * 	pointercancel: ( ev ) => endDrag( ev ),		// no pointerup will come
	 * } );
	 */
	setCapture( pointerId: number ) {
		this.dom.setPointerCapture( pointerId );
	}

	/**
	 * Releases pointer capture on the component's DOM element for a specific pointer.
	 * @param pointerId - The unique ID of the pointer.
	 */
	releaseCapture( pointerId: number ) {
		this.dom.releasePointerCapture( pointerId );
	}

	/**
	 * Returns the size and position of the component's DOM element relative to the viewport.
	 * @returns A `Rect` object containing the bounding rectangle.
	 */
	getBoundingRect( ): Rect {
		const rc = this.dom.getBoundingClientRect( );
		return new Rect( rc.x, rc.y, rc.width, rc.height );
	}

	// ### MISC ###############################################################################

	/**
	 * Gives focus to the component's DOM element.
	 * @returns The component instance for chaining.
	 */
	focus( ): this {
		(this.dom as HTMLElement).focus( );
		return this;
	}

	/**
	 * Checks if the component's DOM element itself has the focus (false when the focus is in a child).
	 * @returns `true` if the component is focused, `false` otherwise.
	 */
	hasFocus( ) {
		return document.activeElement==this.dom;
	}

	/**
	 * Scrolls the component's DOM element into the visible area of the browser window.
	 * @param arg - Optional. A boolean (`true`: its top on the top of the visible area, `false`: its
	 * bottom on the bottom) or an object specifying scroll options.
	 */
	scrollIntoView(arg?: boolean | ScrollIntoViewOptions) {
		this.dom.scrollIntoView(arg);
	}

	/**
	 * Checks if the component's DOM element is currently visible: in the document, and neither it nor
	 * an ancestor hidden by `display: none`, or by `visibility: hidden`.
	 * @returns `true` if the component is visible, `false` otherwise.
	 */
	isVisible( ) {
		return this.dom.isConnected && this.dom.checkVisibility( {checkVisibilityCSS: true, } );
	}

	/**
	 * Shows or hides the component.
	 * It toggles the `x4hidden` CSS class.
	 * @param vis - If `true`, the component is shown; if `false`, it's hidden. Defaults to `true`.
	 * @returns The component instance for chaining.
	 */
	show( vis = true ): this {
		this.setClass( 'x4hidden', !vis );
		return this;
	}

	/**
	 * Hides the component by applying the `x4hidden` CSS class.
	 * @returns The component instance for chaining.
	 */
	hide( ): this {
		this.show( false );
		return this;
	}

	/**
	 * Enables or disables the component.
	 * This sets or removes the `disabled` and `inert` attributes of the component itself. Its children
	 * are not changed: the browser makes all that is inside an `inert` element inactive.
	 * @param ena - If `true`, the component is enabled; if `false`, it's disabled. Defaults to `true`.
	 * @returns The component instance for chaining.
	 */
	enable( ena = true ): this {
		this.#markDisabled( !ena );
		return this;
	}

	/**
	 * Sets or removes the attributes `disabled` and `inert` of the component itself.
	 */
	#markDisabled( disabled: boolean ) {
		this.setAttribute( "disabled", disabled ? 'true' : null );
		this.setAttribute( "inert", disabled ? 'true' : null );
	}

	/**
	 * Disables the component.
	 * @returns The component instance for chaining.
	 */
	disable( ): this {
		this.enable( false );
		return this;
	}

	/**
	 * Checks if the component is marked as disabled.
	 * This checks for the presence of the `disabled` attribute.
	 * @returns The string value of the `disabled` attribute, or `null` if not present.
	 */
	isDisabled( ) {
		return this.getAttribute('disabled');
	}

	/**
	 * Returns the next sibling element as a Component instance.
	 * @returns The next sibling component, `null` if none exists, `undefined` if that element has no component.
	 */
	nextElement<T extends Component = Component>( ): T {
		const nxt = this.dom.nextElementSibling;
		return componentFromDOM<T>( nxt );
	}

	/**
	 * Returns the previous sibling element as a Component instance.
	 * @returns The previous sibling component, `null` if none exists, `undefined` if that element has no component.
	 */
	prevElement<T extends Component = Component>( ): T {
		const nxt = this.dom.previousElementSibling;
		return componentFromDOM<T>( nxt );
	}

	/**
	 * Returns a parent component: with cls, the nearest ancestor that is an instance of cls; without,
	 * the component of the parent element.
	 * @param cls - Optional. The constructor of the Component type to match.
	 * @returns The matching parent Component instance, or `null` if not found; without cls, `undefined`
	 * when the parent element has no component.
	 */
	parentElement<T extends Component>( cls?: Constructor<T> ): T {
		return Component.parentElement<T>( this.dom, cls );
	}

	/**
	 * The nearest component whose element matches a css selector: this one, or one of its ancestors.
	 * @returns null when there is none
	 */
	closest<T extends Component = Component>( selector: string ): T {
		return Component.closest<T>( this.dom, selector );
	}

	/**
	 * true when a node, or the element of a component, is the element of this one or inside it
	 */
	contains( other: Component | Node ): boolean {
		return this.dom.contains( other instanceof Component ? other.dom : other );
	}

	/**
	 * The number of child elements, components or not (text nodes not counted).
	 */
	childCount( ) {
		return this.dom.childElementCount;
	}

	/**
	 * Returns a parent component of dom: with cls, the nearest ancestor that is an instance of cls;
	 * without, the component of the parent element.
	 * @param dom - The starting DOM node from which to search upwards.
	 * @param cls - Optional. The constructor of the Component type to match.
	 * @returns The matching parent Component instance, or `null` if not found; without cls, `undefined`
	 * when the parent element has no component.
	 */
	static parentElement<T extends Component>( dom: Node, cls?: Constructor<T> ): T {

		// up from the parent of dom; without cls, the first parent is the answer
		while( dom.parentElement ) {
			const cp = componentFromDOM( dom.parentElement );
			if( !cls ) {
				return cp as T;
			}

			if( cp && cp instanceof cls ) {
				return cp;
			}

			dom = dom.parentElement;
		}

		return null;
	}

	/**
	 * The nearest component whose element matches a css selector: the one of dom, or one of its ancestors.
	 * @returns null when there is none
	 * @example
	 * // in a click handler: the item hit, wherever the click is in it
	 * const item = Component.closest( ev.target as Element, ".x4timeline > .item" );
	 */
	static closest<T extends Component = Component>( dom: Element, selector: string ): T {
		return componentFromDOM<T>( dom.closest( selector ) );
	}

	/**
	 * Returns the first child element as a Component instance.
	 * @returns The first child component, `null` if none exists, `undefined` if that element has no component.
	 */
	firstChild<T extends Component = Component>( ) : T {
		const nxt = this.dom.firstElementChild;
		return componentFromDOM<T>( nxt );
	}

	/**
	 * Returns the last child element as a Component instance.
	 * @returns The last child component, `null` if none exists, `undefined` if that element has no component.
	 */
	lastChild<T extends Component = Component>( ) : T {
		const nxt = this.dom.lastElementChild;
		return componentFromDOM( nxt );
	}

	/**
	 * Enumerates all child components of this component; the elements without a component are skipped.
	 * @param recursive - If `true`, searches all descendants; otherwise, only direct children.
	 * @returns An array of child Component instances.
	 */
	enumChildComponents( recursive: boolean ) {

		const children: Component[] = [];

		const nodes = this.enumChildNodes( recursive );
		nodes.forEach( ( c: Node ) => {
			const cc = componentFromDOM( c as HTMLElement );
			if( cc ) {
				children.push(cc);
			}
		});

		return children;
	}

	/**
	 * Enumerates the child elements of this component (text nodes not included).
	 * Not all elements may be components.
	 * @param recursive - If `true`, all descendant elements, in document order; otherwise, only direct children.
	 * @returns An array of child elements.
	 */
	enumChildNodes( recursive: boolean ) {
		const children: Node[] = Array.from( recursive ? this.dom.querySelectorAll( '*' ) : this.dom.children );
		return children;
	}

	/**
	 * Visits all descendant components of this component, executing a callback function for each,
	 * parents before their children. What is inside an svg element is not visited.
	 * The traversal stops if the callback returns `true`.
	 * @param cb - The callback function to execute for each component.
	 */
	visitChildren( cb: ( el: Component ) => boolean ) {

		// returns true when cb stopped the traversal
		const visit = ( p: Element ) => {
			for( let d=p.firstElementChild; d; d=d.nextElementSibling ) {
				const comp = componentFromDOM( d as Element );
				if( comp ) {
					if( cb( comp ) ) {
						return true;
					}
				}

				// then its children, but not the inside of an svg (its drawing)
				if( d.firstElementChild && d.tagName!="svg" && d.tagName!="SVG" ) {
					if( visit( d ) ) {
						return true;
					}
				}
			}
		}

		visit( this.dom );
	}

	/**
	 * Animates the component's DOM element using the Web Animations API.
	 * @param keyframes - An array of keyframe objects.
	 * @param duration - The duration of the animation in milliseconds.
	 */
	animate( keyframes: Keyframe[], duration: number ) {
		this.dom.animate(keyframes,duration);
	}

	// ### TSX/REACT ###############################################################################

	/**
	 * Creates a new Component or an array of Components from JSX elements.
	 * This method is typically called by the TypeScript/JavaScript compiler when JSX is transpiled.
	 * @param clsOrTag - The class constructor of the component, an HTML tag name string, a symbol for fragments, or a callback.
	 * @param attrs - An object containing attributes and properties for the component.
	 * @param children - Any child components or content passed within the JSX; they become props.content.
	 * @returns A Component instance, or the array of the children for a fragment.
	 */
	static createElement( clsOrTag: string | ComponentConstructor | symbol | CreateComponentCallBack, attrs: any, ...children: Component[] ): Component | Component[] {

		// a fragment is its children
		if( clsOrTag==this.createFragment || clsOrTag===FRAGMENT ) {
			return children;
		}

		// a class or a callback: the children replace a content given in attrs
		if( clsOrTag instanceof Function ) {
			attrs = attrs ?? {};
			if( !attrs.children && children && children.length ) {
				attrs.content = children;
			}

			// a class of component: a new instance
			const isClass = clsOrTag===Component || clsOrTag.prototype instanceof Component;
			if( isClass ) {
				return new ( clsOrTag as ComponentConstructor )( attrs );
			}

			// a callback (an arrow function has no prototype): what it returns
			return ( clsOrTag as CreateComponentCallBack )( attrs );
		}

		// a tag: a plain Component; a content given in attrs wins over the children
		return new Component( {
			tag: clsOrTag,
			content: children,
			...attrs,
		});
	}

	/**
	 * The JSX fragment factory (`<>...</>`): createElement returns the children of the fragment as
	 * an array, without a DOM element around them. Called directly, it returns an empty array.
	 * @returns An array of components.
	 */
	static createFragment( ): Component[] {
		return this.createElement( FRAGMENT, null ) as Component[];
	}

	// ### SPECIALS ###############################################################################

	/**
	 * Queries for a specific system or application-defined interface on the component.
	 * A component that gives one overrides this method; this one gives none.
	 * @param name - The name of the interface to query.
	 * @returns An object conforming to the requested interface, or `null` if not supported.
	 *
	 * 	system interfaces:
	 * 		"form-element"
	 * 		"tab-handler"
	 * 		"tip-handler"
	 */
	queryInterface<T>( name: string ): T {
		return null;
	}

	// ### SHORTCUTS ###############################################################################

	/**
	 * Adds a keyboard shortcut to the component. It works while the focus
	 * is in the component, and while the focus is nowhere if this component
	 * is the last one with shortcuts that had it: of two views that are shown
	 * together, the one the user works in answers.
	 *
	 * A key that a child has used (it prevented its default, or stopped its
	 * propagation) is not a shortcut. Nor is a key typed in a field, unless
	 * `editable` is set.
	 *
	 * @param keys - "Mod+C", "Shift+Mod+Z", "Delete"... or several of them. Mod is Ctrl, or Cmd on a Mac.
	 * @see Application.addShortcut for the shortcuts of the whole application
	 *
	 * @example
	 * this.addShortcut( "Mod+C", ( ) => this.copy( ) );
	 * this.addShortcut( ["Mod+Y", "Shift+Mod+Z"], ( ) => this.redo( ) );
	 */
	addShortcut( keys: string | string[], callback: ShortcutCallback, options?: ShortcutOptions ): this {
		// the first shortcut makes the list, and listens to the keys and to the focus
		if( !this.#shortcuts ) {
			const shortcuts = this.#shortcuts = new Shortcuts( );

			// straight on the element, not with addDOMEvent: it does not change
			// how the handlers of the children are called
			this.dom.addEventListener( "keydown", ( ev ) => shortcuts.handle( ev as KeyboardEvent ) );
			this.dom.addEventListener( "focusin", ( ) => Application.instance( ).setActiveShortcuts( this, shortcuts ) );
		}

		// then the shortcut is added to the list
		this.#shortcuts.add( keys, callback, options );
		return this;
	}

	// ### PERSISTENCE ###############################################################################

	/**
	 * Returns a state (makeState) kept in the local storage under name: defaults, overwritten by
	 * the values saved. Its changes are saved 500 ms after the last one.
	 * The same name returns the same state; the name is the storage key, shared by all components.
	 */
	protected loadPState( name: string, defaults: Record<string, any> ): any {

		// a state already loaded is given again
		if( !this.#pstate ) {
			this.#pstate = {};
		}

		if( this.#pstate[name] ) {
			return this.#pstate[name];
		}

		// the values saved over the defaults; the defaults alone if the saved ones cannot be read
		const key = `x4@persist:${name}`;

		let raw: Record<string, any>;
		try {
			const stored = Application.instance().getStorage( key );
			raw = stored ? { ...defaults, ...JSON.parse( stored ) } : { ...defaults };
		}
		catch {
			raw = { ...defaults };
		}

		const state = makeState( raw );

		// the state is what is saved, not raw: makeState works on a copy of it.
		// The write waits for the changes to stop. Its timer is the one of the
		// browser, not this.setTimeout: the timers of a component are cleared
		// when it leaves the DOM, and what changed just before must still be written
		let timer: ReturnType<typeof setTimeout>;

		state.on( "change", ( ) => {
			clearTimeout( timer );
			timer = setTimeout( ( ) => {
				Application.instance().setStorage( key, JSON.stringify( state ) );
			}, 500 );
		});

		// kept for the next calls with this name
		this.#pstate[name] = state;
		return state;
	}
}

/**
 * Type definition for a constructor that creates a Component instance.
 */
type ComponentConstructor = {
	new(...params: any[]): Component;
};

/**
 * Retrieves a Component instance associated with a given DOM element.
 * A component stores a reference to itself on its element, under the symbol COMPONENT.
 * @param node - The DOM element to check.
 * @returns The Component instance, `undefined` if the element has no component, `null` if node is null.
 */
export function componentFromDOM<T extends Component = Component>( node: Element ) {
	return node ? (node as any)[COMPONENT] as T : null;
}

/**
 * Wraps an existing HTMLElement with a new Component instance.
 * If the HTMLElement already has an associated Component, that instance is returned.
 * Otherwise, a new `Component` is created to manage the existing DOM element.
 * @param el - The HTMLElement to wrap.
 * @returns A Component instance managing the provided HTMLElement.
 */
export function wrapDOM( el: HTMLElement ): Component {
	const com = componentFromDOM(el);
	if( com ) {
		return com;
	}

	return new Component( { existingDOM: el } );
}

// ### Special components ###############################################################################

/**
 * A basic component class that provides flexible sizing, typically used in flex layouts.
 * Automatically generates CSS class: `x4flex`.
 */
export class Flex extends Component {
	static classPrefix = "x4";

	/**
	 * An empty element of class `x4flex`.
	 */
	constructor( ) {
		super({})
	}
}

/**
 * A simple spacer component used for creating empty space, often in flex containers.
 * @example
 * ```ts
 * new Space(); // default spacer
 * new Space(10); // 10px wide spacer
 * new Space("1em", "my-spacer-class");
 * ```
 */
export class Space extends Component {
	static classPrefix = "x4";

	/**
	 * An empty element of class `x4space`, of the width given (a number in px).
	 */
	constructor( width?: number|string, cls?: string ) {
		super( { width, cls } )
	}
}

// ### HIGH LEVEL BASIC EVENTS ###############################################################################

/**
 * Click Event
 */
export interface EvClick extends ComponentEvent {
	repeat?: number;		// the count of the repeats of a held button (1 for the first); absent for a plain click
}

/**
 * Change Event
 * value is the element value
 */
export interface EvChange extends ComponentEvent {
	readonly value: any;
}

/**
 * Focus event
 */
export interface EvFocus extends ComponentEvent {
	readonly focus_out: boolean;		// true: the focus leaves, false: it comes in
}

/**
 * The items of a selection: ids, indexes or the items themselves.
 */
type ISelection = number | string | any;

/**
 * Selection Event
 * selection is the new selection; read empty to know if nothing is selected
 */
export interface EvSelectionChange extends ComponentEvent {
	readonly selection: ISelection[];
	readonly empty: boolean;		// true: nothing is selected
}

/**
 * ContextMenu Event
 */
export interface EvContextMenu extends ComponentEvent {
	uievent: MouseEvent;	// the UI event that fired this event
}

/**
 * Drag/Drop event
 */
export interface EvDrag extends ComponentEvent {
	element: unknown;
	data: any;
}

/**
 * Errors
 */
export interface EvError extends ComponentEvent {
	code: number;		// an error code (404: not found)
	message: string;
}

/**
 * DblClick Event
 */
export interface EvDblClick extends ComponentEvent {
}
