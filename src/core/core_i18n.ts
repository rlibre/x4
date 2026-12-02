/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_i18n.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2026 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

/**
 * A language: its texts, and the language asked for the texts it lacks.
 */
 interface Language {
	name: string;			// its code: "fr", "en"...
	base: string;			// the code of the language asked for a missing text; null: none
	src_translations: any;	// the texts given to addTranslation, merged
	translations: any;		// src_translations as proxies that ask the base for what is missing
}

// the languages created, by code
let languages: Record<string,Language> = {
};

/**
 * Creates the language name, with no texts; an existing one is replaced.
 * @param name language name (code)
 * @param base the language (code) asked for the texts it lacks; null: none
 * @example:
 * ```js
 * createLanguage( 'en', 'fr' );
 * ```
 */
export function createLanguage( name: string, base: string ) {
	languages[name] = { 
		name,
		base,
		src_translations: {},
		translations: {}
	};
}

/**
 * True when the language name was created.
 * @param name language name (code)
 */
export function isLanguage( name: string ): boolean {
	return languages[name]!==undefined;
}

/**
 * Merges texts into the language name; an unknown language is ignored.
 * @param name language name (code)
 * @param parts objects of texts, merged in order: a later one wins
 * @example:
 * ```js
 * createLanguage( 'en', 'fr' );
 * const app = {
 * 	clients: {
 * 		translation1: "hello",
 * 	}
 * }
 * addTranslation( 'en', app );
 * ```
 */
export function addTranslation( name: string, ...parts: any[] ) {

	if( !isLanguage(name) ) {
		return;
	}

	// the parts merged into the texts already given
	const lang = languages[name];

	parts.forEach( p => {
		_patch( lang.src_translations, p );
	} );

	// the proxies rebuilt over the merged texts
	lang.translations = _proxyfy( lang.src_translations, lang.base, [] );

	// the current language: _tr sees the new translations at once
	if( name==current.name ) {
		current.translations = lang.translations;
	}
}

/**
 * Merges by into obj, deep; obj is modified.
 */
function _patch( obj: any, by: any ) {

	for( const n in by ) {
		const src = by[n];

		// a text replaces
		if( typeof src === "string" ) {
			obj[n] = src;
		}
		else {
			// an array or an object that obj lacks (or holds as a text): copied, one level deep
			if( Array.isArray(src) && (!obj[n] || !Array.isArray(obj[n])) ) {
				obj[n] = [...src];
			}
			else if( !obj[n] || (typeof obj[n] !== "object") ) {
				obj[n] = { ...src };
			}
			// one that obj holds too: merged key by key (an array by index)
			else {
				_patch( obj[n], by[n] );
			}
		}
	}
}

/**
 * Copies obj as a tree of proxies, one per object level, that ask the language base
 * for the texts they lack.
 * @param path where obj is, from _tr: [] for _tr itself, ["global"] for _tr.global
 */
function _proxyfy( obj: any, base: string, path: string[] ) {

	const result: any = {}

	// an object gets its own proxies; a text or an array is kept as it is
	for( const n in obj ) {
		if( typeof obj[n]!=="string" && !Array.isArray(obj[n])) {
			result[n] = _proxyfy( obj[n], base, [...path, n] );
		}
		else {
			result[n] = obj[n];
		}
	}

	return _mk_proxy( result, base, path );
}

/**
 * Wraps obj in a proxy: a key it lacks is asked to the language base, at the same path;
 * with no base, the error is logged and undefined given.
 */
function _mk_proxy( obj: any, base: string, path: string[] ) : any {
	return new Proxy( obj, {
		get: (target, prop) => {
			const value = target[prop];

			// found, or a symbol, which is not a translation: as it is
			if( value!==undefined || typeof prop==="symbol" ) {
				return value;
			}

			const asked = [...path, prop];

			// not in this language: in its base, which looks in its own base
			if( base ) {
				return _findBaseTrans( base, asked );
			}

			// no base: missing in every language of the chain
			console.error( "I18N error: unable to find", '_tr.'+asked.join('.') );
			return undefined;
		}
	});
}

/**
 * The translation at path in the language base; undefined when missing.
 * Its proxies look in their own base: the last language of the chain logs what is missing.
 */
function _findBaseTrans( base: string, path: string[] ) {

	let trans = languages[base].translations;

	// down the path, through the proxies of base
	for( const p of path ) {
		trans = trans[p];
		if( trans===undefined ) {
			return undefined;
		}
	}

	return trans;
}

/**
 * The language selected.
 */
const current = {
	name: "",					// its code
	translations: {} as any,	// its proxies of texts
};

/**
 * Handler of _tr, a stable object: forwards every access to the current language,
 * so references to _tr stay valid after selectLanguage.
 */
const tr_handler: ProxyHandler<any> = {
	/**
	 * The text or the group of texts prop of the current language.
	 */
	get( _target, prop ) {
		return current.translations[prop];
	},

	/**
	 * True when the current language has prop itself; its base is not asked.
	 */
	has( _target, prop ) {
		return prop in current.translations;
	},

	/**
	 * The keys of the current language itself, not of its base.
	 */
	ownKeys( ) {
		return Reflect.ownKeys( current.translations );
	},

	/**
	 * prop of the current language as an enumerable property; undefined when it lacks it.
	 */
	getOwnPropertyDescriptor( _target, prop ) {
		const value = current.translations[prop];

		if( value === undefined ) {
			return undefined;
		}

		return { value, enumerable: true, configurable: true };
	},
};

/**
 * The texts of the current language (`_tr.global.ok`); the same object whatever the
 * language selected.
 */
export const _tr: Partial<typeof fr> = new Proxy( {}, tr_handler );

/**
 * Makes name the current language and returns _tr; an unknown language is ignored
 * (undefined returned).
 * @param name language name (code)
 */
export function selectLanguage( name: string ) {

	if( !isLanguage(name) ) {
		return;
	}

	current.name = name;
	current.translations = languages[name].translations;

	return _tr;
}

/**
 * The code of the current language.
 */
export function getCurrentLanguage( ): string {
	return current.name;
}

// ### LOCALE ###################################################################

// the formats of numbers, amounts and dates: the locale of the language (_tr.global.locale),
// unless one is forced (see Application.setLocale); the currency of the amounts
let forced_locale: string = null;		// null: the locale of the language
let currency = "EUR";

/**
 * @internal Forces the locale (empty or null: the one of the language again), and the
 * currency when given.
 */
export function _setLocale( locale: string, cur?: string ) {
	forced_locale = locale || null;
	if( cur ) {
		currency = cur;
	}
}

/**
 * The locale of the formats: the one forced (see Application.setLocale), else the one of
 * the language ("fr-FR" for fr).
 */
export function getCurrentLocale( ): string {
	return forced_locale ?? _tr.global.locale ?? "fr-FR";
}

/**
 * The currency of the amounts: "EUR" unless another was forced (see Application.setLocale).
 */
export function getCurrentCurrency( ): string {
	return currency;
}

/**
 * The codes of the languages created.
 */
export function getAvailableLanguages( ): string[] {
	return Object.keys( languages );
}

/**
 * The texts of x4 in French: the root language, where every chain of bases ends;
 * its shape is the type of _tr.
 */
let fr = {
	global: {
		ok: 'OK',
		cancel: 'Annuler',
		ignore: 'Ignorer',
		yes: 'Oui',
		no: 'Non',
		abort: "Abandonner",
		retry: "Réessayer",

		error: "Erreur",
		today: "Aujourd'hui",

		open: 'Ouvrir',
		new: 'Nouveau',
		delete: 'Supprimer',
		close: 'Fermer',
		save: 'Enregistrer',

		search: 'Rechercher',
		search_tip: 'Saisissez le texte à rechercher. <b>Enter</b> pour lancer la recherche. <b>Esc</b> pour annuler.',

		required_field: "information requise",
		invalid_format: "format invalide",
		invalid_email: 'adresse mail invalide',
		invalid_number: 'valeur numérique invalide',

		diff_date_seconds: '{0} secondes',
		diff_date_minutes: '{0} minutes',
		diff_date_hours: '{0} heures {1} minutes',

		invalid_date: 'Date non reconnue ({0})',
		empty_list: 'Liste vide',

		date_input_formats: 'd/m/y|d.m.y|d m y|d-m-y|dmy',
		date_format: 'D/M/Y',
		date_time_format: 'D/M/Y H:I:S',
		locale: 'fr-FR',		// the formats of numbers, amounts, dates (Intl)

		day_short: [ 'dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam' ],
		day_long: [ 'dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi' ],

		month_short: [ 'jan', 'fév', 'mar', 'avr', 'mai', 'jun', 'jui', 'aoû', 'sep', 'oct', 'nov', 'déc' ],
		month_long: [ 'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre' ],

		property: 'Propriété',
		value: 'Valeur',

		err_403: `Vous n'avez pas les droits suffisants pour effectuer cette action`,

		copy: 'Copier',
		cut: 'Couper',
		paste: 'Coller',

		filedrop: 'Déposez un fichier',

		keyboard: {
			next: 'Suivant',
			numeric: '123',
			alpha: 'Abc'
		},

		settings: {
			search: 'Rechercher un paramètre',
			nomatch: 'Aucun paramètre trouvé',
		},

		progression: {
			error: '{0} erreur',
			errors: '{0} erreurs',
			warning: '{0} avertissement',
			warnings: '{0} avertissements',
		},

		carousel: {
			carousel: 'carrousel',
			slide: 'diapositive',
			prev: 'Précédent',
			next: 'Suivant',
			position: '{0} sur {1}',
		},

		// the titles of the columns of a Gantt, by their id
		gantt: {
			title: 'Tâche',
			start: 'Début',
			end: 'Fin',
			duration: 'Durée',
			progress: 'Avancement',
		},
	}
};

/**
 * The texts of x4 in English.
 * @ignore
 */
let en = {
	global: {
		ok: 'OK',
		cancel: 'Cancel',
		ignore: 'Ignore',
		yes: 'Yes',
		no: 'No',
		abort: "Abort",
		retry: "Retry",

		error: "Error",
		today: "Today",

		open: 'Open',
		new: 'New',
		delete: 'Delete',
		close: 'Close',
		save: 'Save',

		search: 'Search',
		search_tip: 'Type in the text to search. <b>Enter</b> to start the search. <b>Esc</b> to cancel.',

		required_field: "missing information",
		invalid_format: "invalid format",
		invalid_email: 'invalid email address',
		invalid_number: 'bad numeric value',

		diff_date_seconds: '{0} seconds',
		diff_date_minutes: '{0} minutes',
		diff_date_hours: '{0} hours {1} minutes',

		invalid_date: 'Unrecognized date({0})',
		empty_list: 'Empty list',

		date_input_formats: 'm/d/y|m.d.y|m d y|m-d-y|mdy',
		date_format: 'M/D/Y',
		date_time_format: 'M/D/Y H:I:S',
		locale: 'en-US',		// the formats of numbers, amounts, dates (Intl)

		day_short: [ 'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat' ],
		day_long: [ 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday' ],

		month_short: [ 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec' ],
		month_long: [ 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december' ],

		property: 'Property',
		value: 'Value',

		err_403: `You do not have sufficient rights to do that action`,

		copy: 'Copy',
		cut: 'Cut',
		paste: 'Paste',

		filedrop: 'Drop a file',

		keyboard: {
			next: 'Next',
			numeric: '123',
			alpha: 'Abc'
		},

		settings: {
			search: 'Search settings',
			nomatch: 'No setting found',
		},

		progression: {
			error: '{0} error',
			errors: '{0} errors',
			warning: '{0} warning',
			warnings: '{0} warnings',
		},

		carousel: {
			carousel: 'carousel',
			slide: 'slide',
			prev: 'Previous',
			next: 'Next',
			position: '{0} of {1}',
		},

		gantt: {
			title: 'Task',
			start: 'Start',
			end: 'End',
			duration: 'Duration',
			progress: 'Progress',
		},
	}
};

/**
 * The texts of x4 in Spanish.
 * @ignore
 */
let es = {
	global: {
		ok: 'Aceptar',
		cancel: 'Cancelar',
		ignore: 'Ignorar',
		yes: 'Sí',
		no: 'No',
		abort: "Anular",
		retry: "Reintentar",

		error: "Error",
		today: "Hoy",

		open: 'Abrir',
		new: 'Nuevo',
		delete: 'Eliminar',
		close: 'Cerrar',
		save: 'Guardar',

		search: 'Buscar',
		search_tip: 'Escriba el texto que desea buscar. <b>Intro</b> para iniciar la búsqueda. <b>Esc</b> para cancelar.',

		required_field: "dato obligatorio",
		invalid_format: "formato no válido",
		invalid_email: 'dirección de correo no válida',
		invalid_number: 'valor numérico no válido',

		diff_date_seconds: '{0} segundos',
		diff_date_minutes: '{0} minutos',
		diff_date_hours: '{0} horas {1} minutos',

		invalid_date: 'Fecha no reconocida ({0})',
		empty_list: 'Lista vacía',

		date_input_formats: 'd/m/y|d.m.y|d m y|d-m-y|dmy',
		date_format: 'D/M/Y',
		date_time_format: 'D/M/Y H:I:S',
		locale: 'es-ES',		// the formats of numbers, amounts, dates (Intl)

		day_short: [ 'dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb' ],
		day_long: [ 'domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado' ],

		month_short: [ 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic' ],
		month_long: [ 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre' ],

		property: 'Propiedad',
		value: 'Valor',

		err_403: `No tiene permisos suficientes para realizar esta acción`,

		copy: 'Copiar',
		cut: 'Cortar',
		paste: 'Pegar',

		filedrop: 'Suelte un archivo',

		keyboard: {
			next: 'Siguiente',
			numeric: '123',
			alpha: 'Abc'
		},

		settings: {
			search: 'Buscar un ajuste',
			nomatch: 'Ningún ajuste encontrado',
		},

		progression: {
			error: '{0} error',
			errors: '{0} errores',
			warning: '{0} advertencia',
			warnings: '{0} advertencias',
		},

		carousel: {
			carousel: 'carrusel',
			slide: 'diapositiva',
			prev: 'Anterior',
			next: 'Siguiente',
			position: '{0} de {1}',
		},

		gantt: {
			title: 'Tarea',
			start: 'Inicio',
			end: 'Fin',
			duration: 'Duración',
			progress: 'Progreso',
		},
	}
};

/**
 * The texts of x4 in German.
 * @ignore
 */
let de = {
	global: {
		ok: 'OK',
		cancel: 'Abbrechen',
		ignore: 'Ignorieren',
		yes: 'Ja',
		no: 'Nein',
		abort: "Abbrechen",
		retry: "Wiederholen",

		error: "Fehler",
		today: "Heute",

		open: 'Öffnen',
		new: 'Neu',
		delete: 'Löschen',
		close: 'Schließen',
		save: 'Speichern',

		search: 'Suchen',
		search_tip: 'Geben Sie den zu suchenden Text ein. <b>Enter</b> startet die Suche. <b>Esc</b> bricht ab.',

		required_field: "Pflichtangabe",
		invalid_format: "ungültiges Format",
		invalid_email: 'ungültige E-Mail-Adresse',
		invalid_number: 'ungültiger Zahlenwert',

		diff_date_seconds: '{0} Sekunden',
		diff_date_minutes: '{0} Minuten',
		diff_date_hours: '{0} Stunden {1} Minuten',

		invalid_date: 'Datum nicht erkannt ({0})',
		empty_list: 'Leere Liste',

		date_input_formats: 'd.m.y|d/m/y|d m y|d-m-y|dmy',
		date_format: 'D.M.Y',
		date_time_format: 'D.M.Y H:I:S',
		locale: 'de-DE',		// the formats of numbers, amounts, dates (Intl)

		day_short: [ 'So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa' ],
		day_long: [ 'Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag' ],

		month_short: [ 'Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez' ],
		month_long: [ 'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember' ],

		property: 'Eigenschaft',
		value: 'Wert',

		err_403: `Sie haben nicht die erforderlichen Rechte für diese Aktion`,

		copy: 'Kopieren',
		cut: 'Ausschneiden',
		paste: 'Einfügen',

		filedrop: 'Datei hier ablegen',

		keyboard: {
			next: 'Weiter',
			numeric: '123',
			alpha: 'Abc'
		},

		settings: {
			search: 'Einstellungen durchsuchen',
			nomatch: 'Keine Einstellung gefunden',
		},

		progression: {
			error: '{0} Fehler',
			errors: '{0} Fehler',
			warning: '{0} Warnung',
			warnings: '{0} Warnungen',
		},

		carousel: {
			carousel: 'Karussell',
			slide: 'Folie',
			prev: 'Zurück',
			next: 'Weiter',
			position: '{0} von {1}',
		},

		gantt: {
			title: 'Aufgabe',
			start: 'Beginn',
			end: 'Ende',
			duration: 'Dauer',
			progress: 'Fortschritt',
		},
	}
};

// the languages of x4; a key english lacks is taken in french
createLanguage( 'fr', null );
addTranslation( 'fr', fr );

createLanguage( 'en', 'fr' );
addTranslation( 'en', en );

// a key they lack is taken in english
createLanguage( 'es', 'en' );
addTranslation( 'es', es );

createLanguage( 'de', 'en' );
addTranslation( 'de', de );

selectLanguage( 'fr' );	// by default
