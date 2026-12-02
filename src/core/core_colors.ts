/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_colors.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { clamp, isString } from './core_tools';

/**
 * A component 0-255 as two hex digits.
 */
function hx(v: number) {
	const hex = v.toString(16);
	return hex.padStart(2, '0');
}

/**
 * v rounded to the nearest integer.
 */
function round(v: number) {
	return Math.round(v);
}

let ctx2d: CanvasRenderingContext2D = null;		// a 1x1 canvas that reads the colours the browser knows; made at first use

/**
 * A colour of css as the browser paints it: [red, green, blue, alpha 0-1];
 * null when the browser does not know it.
 */
function browserColor( value: string ) {
	// the canvas, made once
	if( !ctx2d ) {
		const canvas = document.createElement( "canvas" );
		canvas.width = canvas.height = 1;
		ctx2d = canvas.getContext( "2d", { willReadFrequently: true } );
	}

	// a value the canvas refuses leaves fillStyle as it was
	ctx2d.fillStyle = "#010203";
	ctx2d.fillStyle = value;
	if( ctx2d.fillStyle=="#010203" ) {
		return null;
	}

	// fillStyle keeps the colour as it was written (oklch, color(srgb ...)): the pixel is in rgb
	ctx2d.clearRect( 0, 0, 1, 1 );
	ctx2d.fillRect( 0, 0, 1, 1 );
	const px = ctx2d.getImageData( 0, 0, 1, 1 ).data;
	return [ px[0], px[1], px[2], px[3] / 255 ];
}

/**
 * A color as its red, green, blue and alpha components.
 */
export interface Rgb {
	red: number;		// 0 to 255
	green: number;		// 0 to 255
	blue: number;		// 0 to 255
	alpha: number;		// 0 (transparent) to 1 (opaque)
}

/**
 * A color as its hue, saturation, value and alpha, each 0 to 1.
 */
export interface Hsv {
	hue: number;
	saturation: number;
	value: number;
	alpha: number;
}

/**
 * A color, read from any color of css or given by its components.
 */
export class Color {

	#rgb: [red: number, green: number, blue: number, alpha: number] = [0, 0, 0, 1];	// red, green, blue 0-255; alpha 0-1
	#invalid = false;		// true: the text given could not be read (the color is then red)

	/**
	 * Creates a new Color instance from a string.
	 * @param value - The color string (e.g. "#ff0000", "rgb(255,0,0)").
	 */
	constructor(value: string);
	/**
	 * Creates a new Color instance from RGB values.
	 * @param r - Red component (0-255).
	 * @param g - Green component (0-255).
	 * @param b - Blue component (0-255).
	 * @param a - Alpha component (0-1).
	 */
	constructor(r: number, g: number, b: number, a?: number);
	/**
	 * Reads a string, or takes red, green, blue and alpha.
	 */
	constructor(...args: any[]) {
		if (isString(args[0])) {
			this.setValue(args[0]);
		}
		else {
			this.setRgb(args[0], args[1], args[2], args[3]);
		}
	}

	/**
	 * Reads a color of css; a text it cannot read gives red, marked invalid.
	 * Accepts:
	 * 	#aaa
	 * 	#ababab
	 * 	#ababab55
	 * 	rgb(a,b,c)
	 * 	rgba(a,b,c,d)
	 * 	var( --color-5 ), var( --color-5, fallback ): the variable as set on the root element
	 * 	cyan
	 * 	transparent
	 * 	any other colour of css the browser knows: hsl( ), oklch( ), color-mix( )...
	 */
	setValue(value: string): this {

		// #rrggbb, #rgb and #rrggbbaa read here; another length goes to the browser
		if( value.startsWith('#') ) {
			if (value.length == 7 && /#[0-9a-fA-F]{6}/.test(value)) {
				const hex = parseInt(value.slice(1), 16);
				return this.setRgb( (hex >> 16)&0xff, (hex >> 8)&0xff, (hex)&0xff, 1.0 );
			}

			if (value.length == 4 && /#[0-9a-fA-F]{3}/.test(value)) {
				const hex = parseInt(value.slice(1), 16);
				return this.setRgb( ((hex >> 8)&0xf)*17, ((hex >> 4)&0xf) * 17, (hex & 0x0F)*17, 1.0 );
			}

			if (value.length == 9 && /#[0-9a-fA-F]{8}/.test(value)) {
				const hex = parseInt(value.slice(1), 16) >>> 0;
				return this.setRgb( (hex >> 24)&0xff, (hex >> 16)&0xff, (hex >> 8)&0xff, (hex & 0xFF) / 255.0 );
			}
		}
		else if( value.startsWith( "var" ) ) {
			// var( --name ) or var( --name, fallback ): the name stays as written (a css variable
			// name is case-sensitive); the fallback is all that follows the first comma, up to
			// the last parenthesis (it may hold parentheses itself)
			const m = /^var\s*\(\s*(--[^,\s)]+)\s*(?:,(.*))?\)\s*$/.exec( value );
			if( m ) {
				// the value of the variable on the root element, read in turn; none: the fallback
				const style = getComputedStyle( document.documentElement );
				const own = style.getPropertyValue( m[1] ).trim( );
				const fallback = m[2];
				if( own ) {
					return this.setValue( own );
				}

				if( fallback ) {
					return this.setValue( fallback.trim( ) );
				}
			}
		}
		else {
			// rgba( ) and rgb( ) with commas, a name: read here, in lower case
			value = value.toLowerCase();

			if (value.startsWith('rgba')) {
				const re = /rgba\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*((\d+)|(\d*\.\d+)|(\.\d+))\s*\)/;
				const m = re.exec(value);
				if (m) {
					return this.setRgb(+m[1], +m[2], +m[3], +m[4]);
				}
			}
			else if (value.startsWith('rgb')) {
				const re = /rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/;
				const m = re.exec(value);
				if (m) {
					return this.setRgb(+m[1], +m[2], +m[3], 1.0);
				}
			}
			else {
				// a named color of css, or transparent
				const xx = CSS_COLORS[value];
				if( xx!==undefined ) {
					return this.setRgb( (xx>>16)&0xff, (xx>>8)&0xff, (xx)&0xff, 1.0 );
				}
				else if( value=="transparent" ) {
					return this.setRgb( 0, 0, 0, 0 );
				}
			}
		}

		// another colour the browser knows (color-mix, hsl, oklch...)
		const known = browserColor( value );
		if( known ) {
			return this.setRgb( known[0], known[1], known[2], known[3] );
		}

		// red, to be seen, and marked as invalid
		this.setRgb(255, 0, 0, 1);
		this.#invalid = true;
		return this;
	}

	/**
	 * Sets the color using HSV (Hue, Saturation, Value) components.
	 * 
	 * @param h - Hue (0-1).
	 * @param s - Saturation (0-1).
	 * @param v - Value (0-1).
	 * @param a - Alpha (0-1, default 1.0).
	 * @returns The current Color instance.
	 */
	setHsv(h: number, s: number, v: number, a = 1.0): this {

		// the sixth of the hue circle (0 to 5) and the place in it, 0 to 1
		let i = Math.min(5, Math.floor(h * 6)),
			f = h * 6 - i,
			p = v * (1 - s),
			q = v * (1 - f * s),
			t = v * (1 - (1 - f) * s);

		// the components 0-1, by sixth
		let R, G, B;

		switch (i) {
			case 0: {
				R = v;
				G = t;
				B = p;
				break;
			}
			case 1: {
				R = q;
				G = v;
				B = p;
				break;
			}
			case 2: {
				R = p;
				G = v;
				B = t;
				break;
			}
			case 3: {
				R = p;
				G = q;
				B = v;
				break;
			}
			case 4: {
				R = t;
				G = p;
				B = v;
				break;
			}
			case 5: {
				R = v;
				G = p;
				B = q;
				break;
			}
		}

		// to 0-255
		return this.setRgb(R * 255, G * 255, B * 255, a);
	}

	/**
	 * Sets the color using RGB (Red, Green, Blue) components, rounded and clamped; the color
	 * is then valid.
	 *
	 * @param r - Red component (0-255).
	 * @param g - Green component (0-255).
	 * @param b - Blue component (0-255).
	 * @param a - Alpha component (0-1, default 1.0).
	 * @returns The current Color instance.
	 */
	setRgb(r: number, g: number, b: number, a = 1.0): this {
		// a new color: valid
		this.#invalid = false;
		// rounded: hsv gives 123.999 for 124; "| 0" makes a NaN 0
		const c = ( v: number ) => clamp( Math.round( v ) | 0, 0, 255 );
		this.#rgb = [c(r), c(g), c(b), clamp(a, 0, 1)];
		return this;
	}

	/**
	 * Returns the CSS string representation of the color.
	 * 
	 * @param withAlpha - false (default): never the alpha; true: the alpha when the color is not opaque.
	 * @returns The CSS color string (e.g. "rgb(255,0,0)" or "rgba(255,0,0,0.500)").
	 */
	toRgbString(withAlpha = false): string {
		const _ = this.#rgb;
		const rgb = `${round(_[0])},${round(_[1])},${round(_[2])}`;

		// an opaque color has no alpha to show
		if( !withAlpha || _[3] >= 1 ) {
			return `rgb(${rgb})`;
		}

		return `rgba(${rgb},${_[3].toFixed(3)})`;
	}

	/**
	 * Returns the Hex string representation of the color, the alpha byte only when it is
	 * not opaque.
	 *
	 * @returns The hex color string (e.g. "#ff0000" or "#ff000080").
	 */
	toHexString(): string {
		const _ = this.#rgb;
		return _[3] == 1 ? `#${hx(_[0])}${hx(_[1])}${hx(_[2])}` : `#${hx(_[0])}${hx(_[1])}${hx(_[2])}${(hx((_[3] * 255) | 0))}`
	}

	/**
	 * Returns the color as an RGB object.
	 * 
	 * @returns An object containing red, green, blue, and alpha properties.
	 */
	toRgb(): Rgb {
		const _ = this.#rgb;
		return { red: _[0], green: _[1], blue: _[2], alpha: _[3] };
	}

	/**
	 * A new Color with the same red, green, blue and alpha; invalid too when this one is.
	 */
	clone( ): Color {
		const [red, green, blue, alpha] = this.#rgb;

		const copy = new Color( red, green, blue, alpha );
		copy.#invalid = this.#invalid;
		return copy;
	}

	/**
	 * Converts the color to HSV representation.
	 * 
	 * @returns An object containing hue, saturation, value, and alpha properties.
	 */
	toHsv(): Hsv {

		// the components 0-1, on a copy
		let el = this.toRgb();

		el.red /= 255.0;
		el.green /= 255.0;
		el.blue /= 255.0;

		// value: the largest component; saturation: how far the smallest is below it
		const max = Math.max(el.red, el.green, el.blue);
		const min = Math.min(el.red, el.green, el.blue);
		const delta = max - min;
		const saturation = (max === 0) ? 0 : (delta / max);
		const value = max;

		// hue 0-1, from the largest component; a gray has none: 0
		let hue;

		if (delta === 0) {
			hue = 0;
		}
		else {
			switch (max) {
				case el.red: {
					hue = (el.green - el.blue) / delta / 6 + (el.green < el.blue ? 1 : 0);
					break;
				}

				case el.green: {
					hue = (el.blue - el.red) / delta / 6 + 1 / 3;
					break;
				}

				case el.blue: {
					hue = (el.red - el.green) / delta / 6 + 2 / 3;
					break;
				}
			}
		}

		return { hue, saturation, value, alpha: el.alpha };
	}

	/**
	 * The color as a number 0xRRGGBB; the alpha is left out.
	 */
	toNumber(): number {
		const _ = this.#rgb;
		return ((_[0] << 16) | (_[1] << 8) | _[2]) >>> 0;
	}

	/**
	 * Gets the alpha (transparency) value of the color.
	 * 
	 * @returns The alpha value (0-1).
	 */
	getAlpha() {
		return this.#rgb[3];
	}

	/**
	 * Sets the alpha (transparency) value of the color.
	 * 
	 * @param a - The new alpha value (0-1).
	 * @returns The current Color instance.
	 */
	setAlpha(a: number): this {
		this.#rgb[3] = clamp(a, 0, 1);
		return this;
	}

	/**
	 * Checks if the color is invalid: the text given could not be read (the color is then red).
	 *
	 * @returns True if the color is invalid, false otherwise.
	 */
	isInvalid() {
		return this.#invalid;
	}

	/**
	 * Lightens the color by a given percentage.
	 * 
	 * @param percent - The percentage to lighten (0-100).
	 * @returns The current Color instance.
	 */
	lighten(percent: number): this {
		const factor = clamp(percent, 0, 100) / 100;

		const [r, g, b, a] = this.#rgb;
		this.#rgb = [round(r + (255 - r) * factor), round(g + (255 - g) * factor), round(b + (255 - b) * factor), a];

		return this;
	}

	/**
	 * Darkens the color by a given percentage.
	 *
	 * @param percent - The percentage to darken (0-100).
	 * @returns The current Color instance.
	 */
	darken(percent: number): this {
		const factor = 1 - clamp(percent, 0, 100) / 100;

		const [r, g, b, a] = this.#rgb;
		this.#rgb = [round(r * factor), round(g * factor), round(b * factor), a];

		return this;
	}

	/**
	 * Mixes the color with another one, alpha included.
	 *
	 * @param other - The other color.
	 * @param amount - The part of the other color (0-1): 0 keeps this color, 1 gives the other one.
	 * @returns The current Color instance.
	 */
	mix(other: Color, amount: number): this {
		const t = clamp(amount, 0, 1);

		const [r, g, b, a] = this.#rgb;
		const [r2, g2, b2, a2] = other.#rgb;
		this.#rgb = [round(r + (r2 - r) * t), round(g + (g2 - g) * t), round(b + (b2 - b) * t), a + (a2 - a) * t];

		return this;
	}

	/**
	 * Gets the relative luminance of the color, as WCAG defines it. The alpha is not used.
	 *
	 * @returns The luminance (0 for black, 1 for white).
	 */
	luminance(): number {
		// the components in linear light
		const lin = (v: number) => {
			v /= 255;
			return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
		};

		const [r, g, b] = this.#rgb;
		return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
	}

	/**
	 * Gets the contrast ratio between the color and another one, as WCAG defines it.
	 *
	 * @param other - The other color.
	 * @returns The ratio (1 for the same luminance, 21 for black and white).
	 */
	contrast(other: Color): number {
		const l1 = this.luminance();
		const l2 = other.luminance();
		return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
	}

	/**
	 * Gets, of two colors of text, the one that contrasts most with the color.
	 *
	 * @param light - The light text color (white by default).
	 * @param dark - The dark text color (black by default).
	 * @returns A copy of light or dark.
	 */
	textColor(light = WHITE, dark = BLACK): Color {
		const best = this.contrast(light) >= this.contrast(dark) ? light : dark;

		const [r, g, b, a] = best.#rgb;
		return new Color(r, g, b, a);
	}
}

// the default text colors of textColor
const WHITE = new Color(255, 255, 255);
const BLACK = new Color(0, 0, 0);

// the named colors of css, as 0xRRGGBB
const CSS_COLORS: Record<string, number> = {
	aliceblue: 0xF0F8FF,
	antiquewhite: 0xFAEBD7,
	aqua: 0x00FFFF,
	aquamarine: 0x7FFFD4,
	azure: 0xF0FFFF,
	beige: 0xF5F5DC,
	bisque: 0xFFE4C4,
	black: 0x000000,
	blanchedalmond: 0xFFEBCD,
	blue: 0x0000FF,
	blueviolet: 0x8A2BE2,
	brown: 0xA52A2A,
	burlywood: 0xDEB887,
	cadetblue: 0x5F9EA0,
	chartreuse: 0x7FFF00,
	chocolate: 0xD2691E,
	coral: 0xFF7F50,
	cornflowerblue: 0x6495ED,
	cornsilk: 0xFFF8DC,
	crimson: 0xDC143C,
	cyan: 0x00FFFF,
	darkblue: 0x00008B,
	darkcyan: 0x008B8B,
	darkgoldenrod: 0xB8860B,
	darkgray: 0xA9A9A9,
	darkgreen: 0x006400,
	darkgrey: 0xA9A9A9,
	darkkhaki: 0xBDB76B,
	darkmagenta: 0x8B008B,
	darkolivegreen: 0x556B2F,
	darkorange: 0xFF8C00,
	darkorchid: 0x9932CC,
	darkred: 0x8B0000,
	darksalmon: 0xE9967A,
	darkseagreen: 0x8FBC8F,
	darkslateblue: 0x483D8B,
	darkslategray: 0x2F4F4F,
	darkslategrey: 0x2F4F4F,
	darkturquoise: 0x00CED1,
	darkviolet: 0x9400D3,
	deeppink: 0xFF1493,
	deepskyblue: 0x00BFFF,
	dimgray: 0x696969,
	dimgrey: 0x696969,
	dodgerblue: 0x1E90FF,
	firebrick: 0xB22222,
	floralwhite: 0xFFFAF0,
	forestgreen: 0x228B22,
	fuchsia: 0xFF00FF,
	gainsboro: 0xDCDCDC,
	ghostwhite: 0xF8F8FF,
	gold: 0xFFD700,
	goldenrod: 0xDAA520,
	gray: 0x808080,
	green: 0x008000,
	greenyellow: 0xADFF2F,
	grey: 0x808080,
	honeydew: 0xF0FFF0,
	hotpink: 0xFF69B4,
	indianred: 0xCD5C5C,
	indigo: 0x4B0082,
	ivory: 0xFFFFF0,
	khaki: 0xF0E68C,
	lavender: 0xE6E6FA,
	lavenderblush: 0xFFF0F5,
	lawngreen: 0x7CFC00,
	lemonchiffon: 0xFFFACD,
	lightblue: 0xADD8E6,
	lightcoral: 0xF08080,
	lightcyan: 0xE0FFFF,
	lightgoldenrodyellow: 0xFAFAD2,
	lightgray: 0xD3D3D3,
	lightgreen: 0x90EE90,
	lightgrey: 0xD3D3D3,
	lightpink: 0xFFB6C1,
	lightsalmon: 0xFFA07A,
	lightseagreen: 0x20B2AA,
	lightskyblue: 0x87CEFA,
	lightslategray: 0x778899,
	lightslategrey: 0x778899,
	lightsteelblue: 0xB0C4DE,
	lightyellow: 0xFFFFE0,
	lime: 0x00FF00,
	limegreen: 0x32CD32,
	linen: 0xFAF0E6,
	magenta: 0xFF00FF,
	maroon: 0x800000,
	mediumaquamarine: 0x66CDAA,
	mediumblue: 0x0000CD,
	mediumorchid: 0xBA55D3,
	mediumpurple: 0x9370DB,
	mediumseagreen: 0x3CB371,
	mediumslateblue: 0x7B68EE,
	mediumspringgreen: 0x00FA9A,
	mediumturquoise: 0x48D1CC,
	mediumvioletred: 0xC71585,
	midnightblue: 0x191970,
	mintcream: 0xF5FFFA,
	mistyrose: 0xFFE4E1,
	moccasin: 0xFFE4B5,
	navajowhite: 0xFFDEAD,
	navy: 0x000080,
	oldlace: 0xFDF5E6,
	olive: 0x808000,
	olivedrab: 0x6B8E23,
	orange: 0xFFA500,
	orangered: 0xFF4500,
	orchid: 0xDA70D6,
	palegoldenrod: 0xEEE8AA,
	palegreen: 0x98FB98,
	paleturquoise: 0xAFEEEE,
	palevioletred: 0xDB7093,
	papayawhip: 0xFFEFD5,
	peachpuff: 0xFFDAB9,
	peru: 0xCD853F,
	pink: 0xFFC0CB,
	plum: 0xDDA0DD,
	powderblue: 0xB0E0E6,
	purple: 0x800080,
	rebeccapurple: 0x663399,
	red: 0xFF0000,
	rosybrown: 0xBC8F8F,
	royalblue: 0x4169E1,
	saddlebrown: 0x8B4513,
	salmon: 0xFA8072,
	sandybrown: 0xF4A460,
	seagreen: 0x2E8B57,
	seashell: 0xFFF5EE,
	sienna: 0xA0522D,
	silver: 0xC0C0C0,
	skyblue: 0x87CEEB,
	slateblue: 0x6A5ACD,
	slategray: 0x708090,
	slategrey: 0x708090,
	snow: 0xFFFAFA,
	springgreen: 0x00FF7F,
	steelblue: 0x4682B4,
	tan: 0xD2B48C,
	teal: 0x008080,
	thistle: 0xD8BFD8,
	tomato: 0xFF6347,
	turquoise: 0x40E0D0,
	violet: 0xEE82EE,
	wheat: 0xF5DEB3,
	white: 0xFFFFFF,
	whitesmoke: 0xF5F5F5,
	yellow: 0xFFFF00,
	yellowgreen: 0x9ACD32
};