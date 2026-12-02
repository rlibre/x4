/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file keyboard.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component } from '../../core/component';
import { Box, BoxProps, Button, HBox, VBox } from '../components';
import { _tr } from '../../core/core_i18n';

import "./keyboard.module.scss"
import { Application } from '../../core/core_application';

import icon_bksp from "./delete-left.svg";
import icon_shift from "./arrow-up.svg";
import icon_hide from "./eye-slash.svg";

/**
 * A layout is the place of the 26 letters (its base) and the letters that
 * a language adds to them (its extra), shown on a page of their own,
 * called by a key. The upper case is computed, the digits and the signs
 * are the same for all.
 *
 * base: the countries where it is not QWERTY are those that
 *   https://en.wikipedia.org/wiki/QWERTZ and /AZERTY list.
 * extra: the main letters of the language in the CLDR of Unicode
 *   (cldr-json, cldr-misc-full/main/<lang>/characters.json), without a..z.
 */

type KbBase = "azerty" | "qwerty" | "qwertz";
type KbMode = "alpha" | "accents" | "symbols" | "number" | "date";		// the page shown

interface KbLayout {
	base: KbBase;		// the place of the 26 letters
	extra: string;		// the letters the language adds, separated by spaces; "" for none
}

// A row is its keys, separated by spaces. A "{n}" key does not type its text:
// {0} no key, {1} a blank key, {2} backspace, {3} next field, {4} shift,
// {5} to the number pad, {6} space, {7} hides the keyboard, {8} back to the letters,
// {9} an empty place, {10} to the extra letters, {11} to the signs.

// the three rows of letters of each base
const kb_bases: Record<KbBase,string[]> = {
	azerty: [ "a z e r t y u i o p", "q s d f g h j k l m", "w x c v b n" ],
	qwerty: [ "q w e r t y u i o p", "a s d f g h j k l", "z x c v b n m" ],
	qwertz: [ "q w e r t z u i o p", "a s d f g h j k l", "y x c v b n m" ],
};

// the layout of each language, by its code
const kb_langs: Record<string,KbLayout> = {
	cs: { base: "qwertz", extra: "á č ď é ě í ň ó ř š ť ú ů ý ž" },
	da: { base: "qwerty", extra: "æ ø å" },
	de: { base: "qwertz", extra: "ä ö ü ß" },
	en: { base: "qwerty", extra: "" },
	es: { base: "qwerty", extra: "á é í ñ ó ú ü" },
	et: { base: "qwerty", extra: "õ ä ö ü š ž" },
	fi: { base: "qwerty", extra: "å ä ö š ž" },
	fr: { base: "azerty", extra: "é è ê ë à â æ ç î ï ô œ ù û ü ÿ" },
	ga: { base: "qwerty", extra: "á é í ó ú" },
	hr: { base: "qwertz", extra: "č ć đ š ž" },
	hu: { base: "qwertz", extra: "á é í ó ö ő ú ü ű" },
	it: { base: "qwerty", extra: "à è é ì ò ù" },
	lt: { base: "qwerty", extra: "ą č ę ė į š ų ū ž" },
	lv: { base: "qwerty", extra: "ā č ē ģ ī ķ ļ ņ š ū ž" },
	mt: { base: "qwerty", extra: "à ċ è ġ ħ ì ò ù ż" },
	nl: { base: "qwerty", extra: "á ä é ë í ï ó ö ú ü" },
	pl: { base: "qwerty", extra: "ą ć ę ł ń ó ś ź ż" },
	pt: { base: "qwerty", extra: "á à â ã ç é ê í ó ò ô õ ú" },
	ro: { base: "qwerty", extra: "ă â î ș ț" },
	sk: { base: "qwertz", extra: "á ä č ď é í ĺ ľ ň ó ô ŕ š ť ú ý ž" },
	sl: { base: "qwertz", extra: "č š ž" },
	sv: { base: "qwerty", extra: "å ä ö é à" },
};

// the countries that do not have the keyboard of their language
const kb_countries: Record<string,Partial<KbLayout>> = {
	"de-CH": { extra: "ä ö ü" },		// no ß in Switzerland
	"fr-CH": { base: "qwertz" },
	"it-CH": { base: "qwertz" },
	"fr-LU": { base: "qwertz" },		// the Swiss French keyboard
	"nl-BE": { base: "azerty" },
};

// the first row of the letter page: the digits, or the signs in upper case
const kb_digits = "1 2 3 4 5 6 7 8 9 0";
const kb_signs = "§ @ # $ % ^ & * ( ) _ +";

// the page of the signs, called by {11}
const kb_symbols = [
	"- / : ; ( ) € & @ \"",
	"\\ | ~ _ ` ! £ $ ^ %",
	"[ ] { } < > = + * #",
];

// the pads of the number and date fields
const kb_pads = {
	number: [
		"1 2 3 {2}",
		"4 5 6 {8}",
		"7 8 9 {9}",
		"0 . {3} {9}"
	],
	date: [
		"1 2 3 {2}",
		"4 5 6 {8}",
		"7 8 9 {9}",
		"0 / {3} {9}"
	]
};

const KB_MAX_EXTRA = 12;		// keys on a row of extra letters, as many as there are signs

/**
 * The layout of a locale ("de-CH", "de_ch", "de"): the one of its country, or else the one of
 * its language. A language that is not known gets the English QWERTY.
 */
function findLayout( locale: string ): KbLayout {
	// the layout of the language
	const [lang, country] = locale.replace( "_", "-" ).split( "-" );

	let layout = kb_langs[lang.toLowerCase( )];
	if( !layout ) {
		layout = kb_langs.en;
	}

	// a country changes what its keyboard does differently
	if( country ) {
		const own = kb_countries[lang.toLowerCase( ) + "-" + country.toUpperCase( )];
		if( own ) {
			layout = { ...layout, ...own };
		}
	}

	return layout;
}

/**
 * The keys of a row in upper case; a key whose upper case is not one letter stays as it is.
 */
function upperKeys( line: string ): string {
	return line.split( " " ).map( key => {
		const up = key.toUpperCase( );
		return up.length===1 ? up : key;		// ß has no upper case of one letter
	} ).join( " " );
}

/**
 * The extra letters, on rows of KB_MAX_EXTRA keys at most, all of the same length but the last.
 */
function extraLines( extra: string ): string[] {
	if( !extra ) {
		return [];
	}

	// as few rows as possible, the keys shared evenly between them
	const keys = extra.split( " " );
	const count = Math.ceil( keys.length / KB_MAX_EXTRA );
	const size = Math.ceil( keys.length / count );

	const lines: string[] = [];

	for( let i=0; i<keys.length; i+=size ) {
		lines.push( keys.slice( i, i+size ).join( " " ) );
	}

	return lines;
}

/**
 * The rows of the letter page, in lower or upper case.
 */
function letterLines( layout: KbLayout, upper: boolean ): string[] {
	// the letters of the base
	let [l1, l2, l3] = kb_bases[layout.base];

	if( upper ) {
		l1 = upperKeys( l1 );
		l2 = upperKeys( l2 );
		l3 = upperKeys( l3 );
	}

	// digits or signs above; backspace, next and a shift at each end around the letters
	return [
		upper ? kb_signs : kb_digits,
		l1 + " {2}",
		l2 + " {3}",
		"{4} " + l3 + ( upper ? " ? : {4}" : " , . {4}" ),
		bottomLine( layout, "alpha" ),
	];
}

/**
 * The rows of the page called by {10}: the extra letters, then shift, backspace and next.
 */
function accentLines( layout: KbLayout, upper: boolean ): string[] {
	let extra = extraLines( layout.extra );
	if( upper ) {
		extra = extra.map( upperKeys );
	}

	return [
		...extra,
		"{4} {2} {3}",
		bottomLine( layout, "accents" ),
	];
}

/**
 * The rows of the page called by {11}: the signs, backspace and next.
 */
function symbolLines( layout: KbLayout ): string[] {
	const [s1, s2, s3] = kb_symbols;

	return [
		s1 + " {2}",
		s2 + " {3}",
		s3,
		bottomLine( layout, "symbols" ),
	];
}

/**
 * The last row of the pages of letters and signs: 123, extra letters, signs, space, apostrophe,
 * hide. The key of the page shown becomes {8}, back to the letters; no key of extra letters
 * when the language has none.
 */
function bottomLine( layout: KbLayout, page: "alpha" | "accents" | "symbols" ): string {
	const accents = !layout.extra ? "" : page=="accents" ? "{8} " : "{10} ";
	const symbols = page=="symbols" ? "{8} " : "{11} ";

	return "{5} " + accents + symbols + "{6} ' {7}";
}

/**
 * The text of the key that calls the extra letters: the first two of them, with no space.
 */
function accentLabel( layout: KbLayout, upper: boolean ): string {
	const label = layout.extra.split( " " ).slice( 0, 2 ).join( " " );
	return ( upper ? upperKeys( label ) : label ).replace( " ", "" );
}

/**
 * true for the keys that draw the keyboard again: shift, 123, abc, extra letters, signs.
 */
function redrawKey( key: number ) {
	return key==4 || key==5 || key==8 || key==10 || key==11;
}

// the input types that have a caret and a selection (selectionStart, selectionEnd)
const RE_sel = /text|password|search|tel|url/i;

interface KeyboardProps extends BoxProps {
	/**
	 * the language of the keys, with or without its country: "fr-FR",
	 * "de-CH", "pl"... "fr-FR" when it is not given
	 */
	locale?: string;

	/**
	 * on a number or date field, the keyboard stays on the pad: no "abc" key
	 * back to the letters. The other fields keep all the keys.
	 */
	numpadOnly?: boolean;
}

/**
 * A keyboard on the screen: it shows itself when an input field takes the focus, on the page of
 * its type (letters, number or date pad), and types into it.
 *
 * @cssvar
 * ```
 * --keyboard-key-background
 * --keyboard-hilite-color
 * --keyboard-key-color
 * --keyboard-accents-color
 * --keyboard-symbols-color
 * --keyboard-zoom
 * ```
 */
export class Keyboard extends HBox<KeyboardProps>
{
	static classPrefix = "x4";

	mode: KbMode;				// the page shown
	upper: boolean;			// true: shift is on, upper case letters and signs
	locale: string;				// the language of the keys: "fr-FR", "de-CH", "pl"...
	keyboard: Box;				// the rows of keys, built again on each redraw
	visible: boolean;			// true: a field that takes the keyboard has the focus
	input: HTMLInputElement;	// the field the keys type in

	#handled: UIEvent = null;	// the pointerdown handled last, not to handle it twice

	/**
	 * Builds the keyboard, hidden, and follows the focus of the document. Its id is always
	 * "v-keyboard".
	 */
	constructor( props: KeyboardProps )  {
		super( { ...props, id: 'v-keyboard' } );

		// the letters in lower case
		this.mode   = 'alpha';
		this.upper  = false;
		this.locale = props.locale ?? 'fr-FR';
		this.visible = false;

		// the focus in the whole document shows or hides it; hidden at start
		document.addEventListener( 'focusin', (e) => this.#handleFocus(e.target as Element,true), false );
		document.addEventListener( 'focusout', (e) => this.#handleFocus(e.target as Element,false), false );

		this.hide( );

		// a key acts on its pointerdown: each contact, a finger or the mouse, the second tap of a
		// quick double tap too. Not the keys that draw the keyboard again, they act on the click
		this.addDOMEvent( "pointerdown", (e) => {
			this.#handleKeyEvent( e );
		});

		// the focus stays in the field
		this.addDOMEvent( "mousedown", (e) => {
			e.preventDefault( );
			e.stopPropagation( );
		});

		// a double click or a double tap: its two pointerdown gave the two keys
		this.addDOMEvent( "dblclick", (e) => {
			e.preventDefault( );
			e.stopPropagation( );
		});

		// a long press opens no menu
		this.addDOMEvent( "contextmenu", (e) => {
			e.preventDefault( );
			e.stopPropagation( );
		});
	}

	/**
	 * Scales the keyboard; perc in percent, 100 for its normal size.
	 */
	setZoom( perc: number ) {
		this.setStyleVariable( '--keyboard-zoom', perc+'%' );
	}

	/**
	 * Changes the language of the keys.
	 * @param locale - "fr-FR", "de-CH", "pl"... A country that has no keyboard
	 * of its own gets the one of its language, a language that is not known a QWERTY.
	 *
	 * @example
	 * keyboard.setLocale( "de-CH" );
	 */
	setLocale( locale: string ) {
		this.locale = locale;

		// a language without extra letters has no page for them
		if( this.mode=="accents" && !findLayout( locale ).extra ) {
			this.mode = "alpha";
		}

		// drawn at least once
		if( this.keyboard ) {
			this.#redraw( );
		}
	}

	/**
	 * A pointerdown on the keyboard: the key under it acts at once, except the keys that draw
	 * the keyboard again, which act on the click.
	 */
	#handleKeyEvent( e: UIEvent ) {
		// the key backspace listens to pointerdown too (its autorepeat): this handler is
		// called for its node and for the keyboard, the same event twice; one key only
		if( e===this.#handled ) {
			return;
		}

		this.#handled = e;

		// the key: the first element that carries data-key, from the target up to the keyboard
		let target = e.target as HTMLElement;
		let key;

		while( target!==this.dom ) {
			if( target.hasAttribute('data-key') ) {
				key = parseInt(target.getAttribute('data-key'), 10);
				break;
			}

			target = target.parentNode as HTMLElement;
		}

		// no key, or one that acts on the click
		if( !key || redrawKey( key ) ) {
			return;
		}

		this.#handleKey( key );
	}

	/**
	 * Does what a key does: a "{n}" key its action, any other types its character (key is its
	 * char code).
	 */
	#handleKey( key: number ) {
		switch( key ) {
			// backspace
			case 2: {
				this.#fireKey( 0, this.#backspace );
				break;
			}

			// next: the focus goes to the next field
			case 3: {
				this.#focusNext( );
				break;
			}

			// shift
			case 4: {
				this.upper = !this.upper;
				this.#redraw( );
				break;
			}

			// 123: the number pad
			case 5: {
				this.#switchMode( "number" );
				break;                
			}

			// space
			case 6: {
				this.#fireKey( 32, this.#insertChar );
				break;
			}

			// hide
			case 7: {
				this.hide( );
				break;
			}

			// abc: back to the letters
			case 8: {
				this.#switchMode( "alpha" );
				break;
			}

			// extra letters
			case 10: {
				this.#switchMode( "accents" );
				break;
			}

			// signs
			case 11: {
				this.#switchMode( "symbols" );
				break;
			}

			// a character
			default: {
				this.#fireKey( key, this.#insertChar );
				break;
			}
		}
	}

	/**
	 * Moves the focus to the next field of the application.
	 */
	#focusNext( ) {
		Application.instance().focusNext( true );
	}

	/**
	 * Shows another page of keys.
	 */
	#switchMode( m: KbMode ) {
		this.mode = m;
		this.#redraw( );
	}

	/**
	 * Builds the keys of the page shown again, in place of the old ones.
	 */
	#redraw( ) {
		this.setContent( [
			this.keyboard = new VBox( {
				id: "kb",
				cls: this.mode,
				content: this.#createContent( ),
			}),
		] );
	}

	/**
	 * Scrolls el into view when it is out of its first parent that has an overflow-y in its
	 * style attribute; nothing when no parent has one.
	 */
	#scrollIntoView( el: HTMLElement ) {

		// the first parent with an overflow-y in its style attribute
		let parent = el.parentElement ;

		while( parent!=document.body ) {

			// el above it: shown at its top; below it: at its bottom
			if( parent.style.overflowY!=='' ) {
				let targ  = el.getBoundingClientRect( );
				let bound = parent.getBoundingClientRect( );

				if( targ.top<bound.top ) {
					el.scrollIntoView( true );
				}
				else if( targ.bottom>bound.bottom ) {
					el.scrollIntoView( false );
				}

				break;
			}

			parent = parent.parentElement;
		}
	}

	/**
	 * Applies the last focus change: shows the keyboard on the field, on the page of its type, or
	 * hides it.
	 */
	#updateVis = ( ) => {

		if( this.visible ) {
			if( this.input ) {
				const type = this.input.type;

				// a checkbox or a radio takes no keyboard
				if( type=='check' || type=="radio" ) {
					this.hide( );
					this.input = null;        
				}
				else {
					// shown, the field in view
					this.show( );
					this.#scrollIntoView( this.input );

					// the page of its type, or of its data-type: number pad, date pad, letters in lower case
					const dtype = this.input.getAttribute( "data-type" );

					if( type==='number' || dtype==='number' ) {
						this.#switchMode( "number" )
					}
					else if( type==='date' || dtype==='date' ) {
						this.#switchMode( "date");
					}
					else {
						this.upper = false;
						this.#switchMode( "alpha" );
					}
				}
			}
		}
		else {
			// no field has the focus: hidden
			this.hide( );
			this.input = null;
		}
	}

	/**
	 * Shows the keyboard on el as if it took the focus; el.dom must be the <input> itself,
	 * anything else hides the keyboard.
	 */
	showOn( el: Component ) {
		this.#handleFocus( el.dom, true );
	}

	/**
	 * A focus change: a field that takes the keyboard (an input, not read-only, not a checkbox,
	 * radio, range or file) shows it, anything else hides it. Applied 200 ms later, the last
	 * change only.
	 */
	#handleFocus( target: Element, enter: boolean ) {

		// a field that takes the keyboard: it types there
		if( enter ) {
			if( target.tagName=='INPUT' ) {
				const input = target as HTMLInputElement;
				if( !input.readOnly && 
					input.type!='checkbox' && input.type!='radio' && 
					input.type!='range' && input.type!='file' ) {
					this.input = input;
					this.visible = true;
					this.setTimeout( "vis", 200, this.#updateVis );
					return;
				}
			}
		}

		// anything else hides it
		this.visible = false;
		this.setTimeout( "vis", 200, this.#updateVis );
	}

	/**
	 * Puts ch in place of the selection of text, the caret after it. Returns the new text;
	 * caret ({ start, end }) is moved.
	 */
	#insertChar(caret: any, text: string, ch: string ) {
		text = text.substring(0, caret.start) + ch.toString() + text.substring(caret.end);
		caret.start += ch.length;
		caret.end = caret.start;
		return text;
	}

	/**
	 * Removes the selection, or else the character before the caret (none at the start of the
	 * text). Returns the new text; caret ({ start, end }) is moved back.
	 */
	#backspace(caret: any, text: string ) {
		// a selection: it is removed, the caret at its start
		const hasSelection = caret.end > caret.start;
		if( hasSelection ) {
			text = text.substring(0, caret.start) + text.substring(caret.end);
			caret.end = caret.start;
			return text;
		}

		// at the start of the text: nothing before the caret
		if( caret.start==0 ) {
			return text;
		}

		// else the character before the caret
		text = text.substring(0, caret.start - 1) + text.substring(caret.start);
		caret.start -= 1;
		caret.end = caret.start;
		return text;
	}
    
	/**
	 * The caret of the field, { start, end }: its selection, or the end of its text for the types
	 * that have no selection (number, email...).
	 */
	#getCaret( ) {

		// the selection, its end never before its start
		if( this.input && RE_sel.test(this.input.type) ) {
			let pos = {
				start: this.input.selectionStart || 0,
				end: this.input.selectionEnd || 0
			};

			if (pos.end < pos.start) {
				pos.end = pos.start;
			}

			return pos;
		}
		else {
			// no selection: the keys type at the end
			let length = this.input.value.length;
			return  {
				start: length,
				end: length
			};
		}
	}

	/**
	 * Puts the caret back in the field, for the types that have a selection.
	 */
	#restoreCaretPos( caret: any ) {
		if( RE_sel.test(this.input.type) ) {
			this.input.selectionStart = caret.start;
			this.input.selectionEnd = caret.end;
		}
	}

	/**
	 * Types a key in the field: cb (#insertChar or #backspace) changes its text at the caret,
	 * given the character of the char code key.
	 */
	#fireKey( key: number, cb: Function ) {
		// the text changed at the caret, then the caret put back
		let caret = this.#getCaret( );
		const before = this.input.value;
		const text = cb.call( this, caret, before, String.fromCharCode(key) );
		this.input.value = text;
		this.#restoreCaretPos(caret);

		// the field tells its change, only when its text changed: input, then change
		const changed = text !== before;
		if( changed ) {
			this.input.dispatchEvent(new Event('input',  { bubbles: true }));
			this.input.dispatchEvent(new Event('change', { bubbles: true }));
		}
	}

	/**
	 * Builds the rows of keys of the page shown, one button per key.
	 */
	#createContent( ) {
		// the rows of the page shown
		let     lines: string[];
		const layout = findLayout( this.locale );

		if( this.mode=="number" || this.mode=="date" ) {
			lines = kb_pads[this.mode];

			// no key back to the letters: its place stays empty
			if( this.props.numpadOnly ) {
				lines = lines.map( line => line.replace( "{8}", "{9}" ) );
			}
		}
		else if( this.mode=="accents" ) {
			lines = accentLines( layout, this.upper );
		}
		else if( this.mode=="symbols" ) {
			lines = symbolLines( layout );
		}
		else {
			lines = letterLines( layout, this.upper );
		}

		// a row of buttons per line
		let     result: Box[] = [];
        
		for( let j=0; j<lines.length; j++ ) {
        
			  const line = lines[j].split(' ');
            
			let tl: Component[] = [];

			for( let i=0; i<line.length; i++ ) {

				// a key: its class tells its place in the row
				let cls = 'tch c'+i;
				let content = line[i];
				let key;
				let icon = null;
				let repeat = false;

				// a "{n}" key: its text, icon and class; n is its data-key
				if( content.length>2 && content[0]=='{' && content[content.length-1]=='}') {
                    
					let c = parseInt(content.substring(1, content.length - 1), 10 );
					
					switch( c ) {
						// {0} or a code not known: no key
						default:
						case 0:
						{
							content = '';       
							cls += ' x4hidden';
							break;
						}

						case 1: 
						{
							content = '';       
							break;
						}

						// backspace repeats while it is held
						case 2:
						{
							repeat = true;
							content = undefined;
							icon = icon_bksp;
							cls += ' cdel'; 
							break;
						}

						case 3:
						{
							content = _tr.global.keyboard.next;       
							cls += ' cret';
							break;
						}

						case 4:
						{
							content = undefined;
							icon = icon_shift;
							cls += ' cshift';
							break;
						}

						case 5:
						{
							content = _tr.global.keyboard.numeric;    
							cls += ' cnum';
							break;
						}

						case 6: 
						{
							content = '\u00a0';       
							cls += ' cspace';
							break;
						}

						case 7:
						{
							content = undefined;
							icon = icon_hide;
							cls += ' chide'; 
							break;
						}

						case 8: 
						{
							content = _tr.global.keyboard.alpha;    
							cls += ' calpha'; 
							break;
						}

						// an empty place, its width kept
						case 9:
						{
							content = '';
							cls += ' cplace';
							break;
						}

						case 10:
						{
							content = accentLabel( layout, this.upper );
							cls += ' caccents';
							break;
						}

						case 11:
						{
							content = '#+=';
							cls += ' csymbols';
							break;
						}
					}

					key = c;
				}
				else {
					// any other types its character: its char code is its data-key
					key = line[i].charCodeAt(0);
				}

				let el = new Button( { 
					cls, 
					label: content, 
					attrs: {'data-key': key}, 
					icon, 
					autorepeat: repeat, 
					click: ( e ) => {
						// the keys that draw the keyboard again act on the click: the mousedown
						// that follows a pointerdown would go to a key no longer in the page.
						// The repeats of backspace come here too
						if( e.repeat || redrawKey( key ) ) {
							this.#handleKey( key )
						}
					}
				} );
				tl.push( el );
			}

			result.push( new HBox( { cls: 'line', content: tl } ) );
		}

		return result;
	}
}