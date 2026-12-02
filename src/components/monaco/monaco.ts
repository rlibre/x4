/**
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|
 *  /__/\__\   |_|
 *
 * @file monaco.ts
 * @author Etienne Cochard
 *
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

// MonacoEditor: the editor of VS Code (Monaco), loaded beside the bundle.

import { Component, ComponentProps } from '../../core/component';

import Monaco from './bin/monaco'; 
import "./monaco.module.scss"

export type IMonarchLanguage = Monaco.languages.IMonarchLanguage;
export type CompletionItem = Monaco.languages.CompletionItem;
export type CompletionItemProvider = Monaco.languages.CompletionItemProvider;
export type IRange = Monaco.IRange;

interface MonacoEditorProps extends ComponentProps {
	language: "typescript" | "javascript" | "json" | "css" | "html" | string;
	theme?: string;			// a Monaco theme name ("vs", "vs-dark"...)
	content?: string;		// the text at start
	options?: Monaco.editor.IEditorOptions & Monaco.editor.IGlobalEditorOptions;	// applied once the editor is created
}

/**
 * The Monaco editor, loaded at run time from `monaco/` (its script, its stylesheet, its workers),
 * outside the bundle.
 */
export class MonacoEditor extends Component<MonacoEditorProps> {
	static classPrefix = "x4";

	static #initCount = 0;					// not 0 once Monaco is loaded
	static #basePath: string = "monaco/";	// where monaco.js, monaco.css and workers/ are served
	static #monaco: typeof Monaco;			// the loaded Monaco module
	static #initCbs: Function[] = [];		// run each time an editor is created (type libraries)

	#editor: Monaco.editor.IStandaloneCodeEditor;	// the editor, once Monaco is loaded

	/**
	 * Loads Monaco once: its script, the paths of its workers, its stylesheet.
	 */
	static async _start( ) {
		if( this.#initCount ) {
			return;
		}

		// a dynamic import built at run time, so that esbuild does not bundle Monaco
		const dynamicImport = new Function("path", "return import('./'+path)");
		this.#monaco = (await dynamicImport(this.#basePath + "monaco.js")).default;
		this.#initCount++;

		// each language gets its worker, the others the plain editor worker
		globalThis.MonacoEnvironment = {
			getWorkerUrl: function (_moduleId, label) {
				let workerPath: string;

				if (label == 'json') {
					workerPath = 'json.worker.js';
				}
				else if (label == 'css' || label == 'scss' || label == 'less') {
					workerPath = 'css.worker.js';
				}
				else if (label == 'html' ) {
					workerPath = 'html.worker.js';
				}
				else if (label === 'typescript' || label === 'javascript') {
					workerPath = 'ts.worker.js';
				}
				else {
					workerPath = "editor.worker.js";
				}

				const fullpath = MonacoEditor.#basePath+'workers/'+workerPath;
				return fullpath;
			}
		};

		// the stylesheet of Monaco, added to the page
		const link = document.createElement('link');
		link.rel = 'stylesheet';
		link.href = MonacoEditor.#basePath+'monaco.css';
		link.type = 'text/css';
		document.head.appendChild(link);
	}

	/**
	 * Adds a TypeScript declaration file (code: its text) to the editors; waits for Monaco when it
	 * is not loaded yet.
	 */
	static addTypelib( name: string, code: string ) {
		const register = ( ) => {
			///@ts-ignore
			const ts = MonacoEditor.#monaco.languages.typescript;
			///@ts-ignore
			ts.typescriptDefaults.addExtraLib( code, `ts:filename/${name}`);
		}

		// Monaco loaded: at once, else when the next editor is created
		if( MonacoEditor.#monaco ) {
			register( );
		}
		else {
			this.#initCbs.push( register );
		}
	}

	/**
	 * Builds the component; the editor is created inside it once Monaco is loaded.
	 */
	constructor( props: MonacoEditorProps ) {
		// the text goes to the editor, not to the component
		const content = props.content;
		delete props.content;

		super( props );

		// once Monaco is loaded: the pending type libraries, then the editor with its options
		MonacoEditor._start( )
			.then( ( ) => {
				MonacoEditor.#initCbs.forEach( x => x() );

				this.#editor = MonacoEditor.#monaco.editor.create( this.dom as HTMLElement, {
					value: content,
					language: props.language,
					theme: props.theme,
				});

				if( props.options ) {
					this.#editor.updateOptions( props.options );
				}
			} );

		// the editor follows the size of the component
		this.addDOMEvent( "resized", ( ) => {
			if( this.#editor ) {
				this.#editor.layout();
			}
		})
	}

	/**
	 * Sets the Monaco theme; it applies to every editor of the page. Monaco must be loaded.
	 */
	setTheme( name: string ) {
		MonacoEditor.#monaco.editor.setTheme( name );
	}

	/**
	 * Gives a "tab-handler" that leaves Tab to the editor: the focus does not move.
	 */
	queryInterface<T>(name: string): T {
		if( name=='tab-handler' ) {
			const rc = {
				focusNext: ( ) : boolean => {
					return false;
				}
			}

			return rc as T;
		}

		return super.queryInterface( name );
	}

	/**
	 * Gives the Monaco module, loaded if needed.
	 */
	static async monaco( ) {
		await this._start( );
		return this.#monaco;
	}

	/**
	 * Gives the text of the editor; the editor must be created.
	 */
	getText( ) : string {
		return this.#editor.getValue( );
	}

	/**
	 * Replaces the text of the editor; the editor must be created.
	 */
	setText( text: string ) {
		return this.#editor.setValue( text );
	}
}
