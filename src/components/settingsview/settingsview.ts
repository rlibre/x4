/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file settingsview.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { Component, ComponentEvent, ComponentEvents } from '../../core/component';
import { EventCallback } from '../../core/core_events';

import { BoxProps, HBox, VBox } from '../boxes/boxes';
import { Input } from '../input/input';
import { Label } from '../label/label';
import { Listbox } from '../listbox/listbox';

import { _tr } from '../../x4.js';

import "./settingsview.module.scss"

/**
 * Props of a SettingItem.
 */
export interface SettingItemProps extends BoxProps {
	title: string;						// the name of the setting
	description?: string;				// what it does, under the name
	content: Component | Component[];	// its controls
}

/**
 * One setting: its name, what it does, then its controls on a line that wraps.
 * It has no value of its own: its controls keep theirs. To read and write them
 * together, put the items in a Form and give the controls a name.
 */
export class SettingItem extends VBox<SettingItemProps> {
	static classPrefix = "x4";

	/**
	 * The name, the description when there is one, then the controls.
	 */
	constructor( props: SettingItemProps ) {
		// the content goes under the name and the description, not in the box itself
		super( { ...props, content: undefined } );

		this.setContent( [
			new Label( { cls: "name", text: props.title } ),
			props.description ? new Label( { cls: "description", text: props.description } ) : null,
			new HBox( { cls: "controls", content: props.content } ),
		] );
	}

	/**
	 * The text a search looks in: the name and the description.
	 */
	getSearchText( ) {
		return `${this.props.title} ${this.props.description ?? ""}`;
	}
}

/**
 * A section: a panel, its title on a band, then its content.
 */
export interface SettingsSection {
	id: string;					// its key in showSection, getSection and sectionChange
	title: string;				// on the band, and in the summary
	description?: string;		// under the title
	content: Component[];		// SettingItem, Form of SettingItem, or any component
}

export interface EvSectionChange extends ComponentEvent {
	readonly section: string;	// the id of the section now at the top
}

export interface SettingsViewProps extends BoxProps {
	sections?: SettingsSection[];	// the sections at start (see setSections)
	searchable?: boolean;			// a search field above the sections
	searchPlaceholder?: string;		// _tr.global.settings.search when missing
	noMatch?: string;				// shown when the search finds nothing; _tr.global.settings.nomatch when missing
	sectionChange?: EventCallback<EvSectionChange>;
}

export interface SettingsViewEvents extends ComponentEvents {
	sectionChange: EvSectionChange;
}

/**
 * The text to compare, without case nor accents.
 */
function normalize( text: string ) {
	// NFD splits an accented letter into the letter and its accent (U+0300 to U+036F), then removed
	return text.normalize( "NFD" ).replace( /[̀-ͯ]/g, "" ).toLowerCase( );
}

/**
 * A page of settings, as the settings of VS Code: the summary of the sections
 * on the left, the sections on the right, one after the other. A click in the
 * summary brings its section to the top; the summary follows the scroll.
 * With searchable, a field above them filters the settings.
 *
 * @cssvar
 * ```
 * --settingsview-toc-width
 * --settingsview-section-background
 * --settingsview-section-title-background
 * --settingsview-section-title-color
 * --settingsview-hover-background
 * --settingsview-marker
 * ```
 */
export class SettingsView<P extends SettingsViewProps = SettingsViewProps> extends VBox<P,SettingsViewEvents> {
	static classPrefix = "x4";

	// fields, not refs: refs belong to the classes that derive from this one
	#search: Input = null;		// the search field, null when not searchable
	#toc: Listbox;				// the summary of the sections, on the left
	#view: VBox;				// the sections, one after the other; it scrolls
	#noMatch: Label;			// shown at the end of the view when the search finds nothing

	// shown: kept by the search (isVisible is false too while the view is hidden)
	#sections: { section: SettingsSection, box: VBox, shown: boolean }[] = [];	// each section and its box, in their order
	#current = "";		// the id of the section at the top

	/**
	 * The search field when searchable, the summary and the view; then the sections given.
	 */
	constructor( props: P ) {
		super( props );
		this.mapPropEvents( props, "sectionChange" );

		// a pick in the summary brings its section to the top
		this.setContent( [
			props.searchable ? new HBox( {
				cls: "search",
				content: this.#search = new Input( {
					type: "text",
					placeholder: props.searchPlaceholder ?? _tr.global.settings.search,
					change: ( ) => this.#filter( ),
				} ),
			} ) : null,

			new HBox( {
				cls: "body",
				flex: true,
				content: [
					this.#toc = new Listbox( {
						cls: "toc",
						items: [],
						selectionChange: ( ev ) => this.showSection( ev.selection[0] as string ),
					} ),
					this.#view = new VBox( { cls: "sections", flex: true } ),
				],
			} ),
		] );

		// the label is put in the view by setSections; the summary follows the scroll
		this.#noMatch = new Label( { cls: "nomatch", text: props.noMatch ?? _tr.global.settings.nomatch, hidden: true } );
		this.#view.addDOMEvent( "scroll", ( ) => this.#followScroll( ) );

		// Escape empties the search
		if( this.#search ) {
			this.#search.addDOMEvent( "keydown", ( ev ) => {
				if( ev.key == "Escape" && this.#search.getValue( ) ) {
					this.#search.setValue( "" );
					this.#filter( );
				}
			} );
		}

		if( props.sections ) {
			this.setSections( props.sections );
		}
	}

	/**
	 * Replaces the sections, in their order; a derived class that builds them in its
	 * constructor calls it after super( ). The search in progress applies to them.
	 */
	setSections( sections: SettingsSection[] ) {
		// each section in its box: its title, its description, then its content
		this.#sections = sections.map( section => ( {
			section,
			shown: true,
			box: new VBox( {
				cls: "section",
				content: [
					new Label( { cls: "title", text: section.title } ),
					section.description ? new Label( { cls: "description", text: section.description } ) : null,
					...section.content,
				],
			} ),
		} ) );

		// the "no match" label after them; the filter builds the summary
		this.#view.setContent( [ ...this.#sections.map( s => s.box ), this.#noMatch ] );
		this.#current = "";
		this.#filter( );
	}

	/**
	 * Brings a section to the top of the view; an unknown id does nothing.
	 */
	showSection( id: string, smooth = true ) {
		this.#sections.find( s => s.section.id == id )?.box.scrollIntoView( { behavior: smooth ? "smooth" : "auto", block: "start" } );
	}

	/**
	 * The id of the section at the top of the view, "" when there is none.
	 */
	getSection( ) {
		return this.#current;
	}

	/**
	 * Shows what the search finds; everything when it is empty. A section
	 * whose title or description holds the words is shown whole; otherwise
	 * only its settings that hold them, and what holds those settings.
	 */
	#filter( ) {
		// every word of the search must be found, without case nor accents
		const text = this.#search ? this.#search.getValue( ) : "";
		const words = normalize( text ).split( /\s+/ ).filter( w => w );
		const matches = ( text: string ) => {
			const t = normalize( text );
			return words.every( w => t.includes( w ) );
		};

		let found = false;

		for( const s of this.#sections ) {
			// the title or the description found: the whole section
			const { section, box } = s;
			const whole = !words.length || matches( `${section.title} ${section.description ?? ""}` );
			let shown = whole;

			// otherwise its settings found, alone or anywhere inside a component (a Form)
			for( const c of section.content ) {
				const items = c instanceof SettingItem ? [c] : c.enumChildComponents( true ).filter( x => x instanceof SettingItem ) as SettingItem[];
				let some = false;

				for( const item of items ) {
					const ok = whole || matches( item.getSearchText( ) );
					item.show( ok );
					some ||= ok;
				}

				// what holds no setting (a table, a text) is shown with its whole section only
				c.show( whole || some );
				shown ||= some;
			}

			// a section without anything found is hidden
			s.shown = shown;
			box.show( shown );
			found ||= shown;
		}

		this.#noMatch.show( !found );

		// the summary lists the sections shown; the last one is as high as the
		// view at least: a click in the summary can bring every section to the top
		const shown = this.#sections.filter( s => s.shown );
		this.#sections.forEach( s => s.box.setClass( "last", s == shown[shown.length - 1] ) );
		this.#toc.clearSelection( false );
		this.#toc.setItems( shown.map( s => ( { id: s.section.id, text: s.section.title } ) ) );

		// "" as the current section: sectionChange is fired again for the one at the top
		this.#current = "";
		this.#followScroll( );
	}

	/**
	 * Selects in the summary the section at the top of the view, the first one while the view
	 * is hidden; fires sectionChange when it changed.
	 */
	#followScroll( ) {
		const view = this.#view.getBoundingRect( );

		// the last section shown whose top is above the view's top + 40px; at least the first one
		let current = "";

		for( const { section, box, shown } of this.#sections ) {
			if( shown && ( !current || ( view.height && box.getBoundingRect( ).top <= view.top + 40 ) ) ) {
				current = section.id;
			}
		}

		// the selection is set without event: it would scroll the view
		this.#toc.select( current, false );
		if( current != this.#current ) {
			this.#current = current;
			this.fire( "sectionChange", { section: current } );
		}
	}
}
