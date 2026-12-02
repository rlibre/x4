/** 
 *  ___  ___ __
 *  \  \/  /  / _
 *   \    /  /_| |_
 *   /    \____   _|  
 *  /__/\__\   |_|
 * 
 * @file core_data.ts
 * @author Etienne Cochard 
 * 
 * @copyright (c) 2024 R-libre ingenierie
 *
 * Use of this source code is governed by an MIT-style license 
 * that can be found in the LICENSE file or at https://opensource.org/licenses/MIT.
 **/

import { EvChange } from './component';
import { CoreElement } from './core_element';
import { CoreEvent, EventMap, EventSource } from './core_events';
import { isArray, isString } from './core_tools';

export type DataRecordID = any;
export type DataFieldValue = string | Date | number | boolean;

export type ChangeCallback = (type: string, id?: DataRecordID) => void;
export type CalcCallback = () => string;
export type SortCallback = ( v1: any, v2: any ) => number;

export type FieldType = 'string' | 'int' | 'float' | 'date' | 'bool' | 'array' | 'object' | 'any' | 'calc';
export type DataIndex = Uint32Array;

export interface EvDataChange extends CoreEvent {
	change_type: 'create' | 'update' | 'delete' | 'data' | 'change';	// create, update, delete: the record of id; change: any record may have changed
	id?: DataRecordID;	// the record created, updated or deleted
}

/**
 * Describes a field of a model.
 */
export interface MetaData {
	type?: FieldType;		// how unSerialize converts the value; none: kept as given
	prec?: number;			// float: the decimals kept by unSerialize
	required?: boolean;		// validate reports the field when its value is missing or ''
	calc?: (rec: DataRecord) => any;	// computes the value from the record: getRaw returns it, serialize leaves the field out
	model?: DataModel;		// array: the model of its items
}

export interface FieldInfo extends MetaData {
	name: string;
}

/**
 * The fields of a model, as its decorators or addField declare them.
 */
class MetaInfos {
	name: string;			// the name of the model class
	id: string;				// the name of the id field; undefined: none yet
	fields: FieldInfo[];	// the fields, in order, the parent class's first

	/**
	 * Empty: no field, no id.
	 */
	constructor( name: string ) {
		this.name = name;
		this.id = undefined;
		this.fields = [];
	}
}

const metaFields = Symbol( 'metaField' );	// the key of the MetaInfos, on a model class or on a DataModel made by new

/**
 * Returns the fields of a model, made at the first call. A DataModel made by new has its own;
 * a model class has one set, shared by its instances, that starts with its parent class's.
 * obj: a model instance, or the prototype a decorator receives. create is not read.
 */
function _getMetas( obj: object, create = true ) : MetaInfos {

	let ctor = obj.constructor as any;
	let mfld = null;
	let direct = false;

	// coming from new DataModel(...): the metas are on the instance
	if( ctor.name=="DataModel" ) {
		direct = true;
		mfld = (obj as any)[metaFields];
	}

	// a model class (@data....): the metas are on the class, its own only, not inherited
	else {
		mfld = Object.prototype.hasOwnProperty.call(ctor,metaFields) ? ctor[metaFields] : undefined;
	}
	
	// a class without decorators of its own comes here too: its metas are made from its parent's
	if( mfld===undefined ) {
		// construct our metas
		mfld = new MetaInfos( ctor.name );

		if( ctor!=DataModel ) { // DataModel itself has no parent metas
			// merge with parent class metas: its fields first, and its id when none
			let pctor = Object.getPrototypeOf(ctor);
			if( pctor!=DataModel ) {
				let pmetas = pctor[metaFields];
				mfld.fields = [...pmetas.fields, ...mfld.fields ]
				if( !mfld.id ) {
					mfld.id = pmetas.id;
				}
			}	
		}

		// kept where they are looked for: on the class, or on the instance
		if( !direct ) {
			(obj.constructor as any)[metaFields] = mfld;
		}
		else {
			(obj as any)[metaFields] = mfld;
		}
	}

	return mfld;
}

/**
 * The decorators that declare the fields of a model class (a subclass of DataModel).
 */
// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace data {

	/**
	 * Decorator: the member that follows is the record id, a required field of type any.
	 * One id per model, the parent class's included.
	 * @example
	 *	\@data.id( )
	 *  id: string; // this field is the record id
	 **/
	export function id( ) {
		return ( ownerCls: any, fldName: string ) => {
			let metas = _getMetas( ownerCls );
			metas.fields.push( {
				name: fldName,
				type: 'any',
				required: true,
			});

			console.assert( !metas.id, 'cannot define multiple record id' );	// a second id, or one in the parent class
			metas.id = fldName;
		}
	}

	/**
	 * Decorator: the member that follows is a field described by data.
	 * @ignore
	 */
	export function field( data: MetaData ) {

		return ( ownerCls: any, fldName: string ) => {
			let metas = _getMetas( ownerCls );
			metas.fields.push( {
				name: fldName,
				...data
			} );
		}
	}

	/**
	 * Decorator: the member that follows is a string field.
	 * @example
	 * \@data.string( )
	 * my_field: string;	// this field will be seen as a string
	 */
	export function string( props?: MetaData ) {
		return field( { ...props, type: 'string' } );
	}

	/**
	 * Decorator: the member that follows is an integer field.
	 * @example
	 * \@data.int( )
	 * my_field: number;	// this field will be seen as an integer
	 */
	export function int( props?: MetaData ) {
		return field( { ...props, type: 'int' } );
	}

	/**
	 * Decorator: the member that follows is a float field; props.prec rounds it.
	 * @example
	 * \@data.float( )
	 * my_field: number;	// this field will be seen as a float
	 */
	export function float( props?: MetaData ) {
		return field( { ...props, type: 'float' } );
	}

	/**
	 * Decorator: the member that follows is a boolean field (not converted by unSerialize).
	 * @example
	 * \@data.bool( )
	 * my_field: boolean;	// this field will be seen as a boolean
	 */
	export function bool( props?: MetaData ) {
		return field( { ...props, type: 'bool' } );
	}

	/**
	 * Decorator: the member that follows is a date field; unSerialize turns a string into a Date.
	 * @example
	 * \@data.date( )
	 * my_field: Date;	// this field will be seen as a date
	 */
	export function date( props?: MetaData ) {
		return field( { ...props, type: 'date' } );
	}

	/**
	 * Decorator: the member that follows is a computed field. Its value is the result of
	 * props.calc, called on the record by getRaw.
	 * @example
	 * \@data.calc( { calc: ( rec ) => rec.first + ' ' + rec.last } )
	 * full_name: string;
	 */
	export function calc( props?: MetaData ) {
		return field( { ...props, type: 'calc'} )
	}

	/**
	 * A model class, as data.array takes it.
	 */
	interface ModelConstructor {
		new ( data?: any, id?: any ): DataModel;
	}

	/**
	 * Decorator: the member that follows is an array of records of the model ctor, made once
	 * here (null ctor: no model). unSerialize keeps the array as given.
	 * @example
	 * \@data.array( TypedRecord )
	 * my_field: TypedRecord[];
	 */
	export function array( ctor: ModelConstructor, props?: MetaData  ) {
		return data.field( { ...props, type: 'array', model: ctor ? new ctor() : null } )
	}

	/**
	 * Decorator: the member that follows is a field of any type, kept as given.
	 * @example
	 * \@data.any( )
	 * my_field: TypedRecord[];
	 */
	export function any( props?: MetaData ) {
		return field( { ...props, type: 'any' } );
	}
}

/**
 * Describes the fields of a record, declared by the data decorators on a subclass, or given to
 * the constructor and to addField. Reads, converts and checks records.
 */
export class DataModel<T = any> {

	/**
	 * A model of the fields given, the first one as id; none: the fields of the decorators.
	 */
	constructor( fields?: FieldInfo[] ) {
		if( fields ) {
			this.addField( ...fields );
		}
	}

	/**
	 * Adds fields to the model; the first one becomes the id when the model has none.
	 */
	addField( ...fields: FieldInfo[] ) {
		if( fields.length==0 ) {
			return;
		}

		let metas = _getMetas( this, false );
		metas.fields.push( ...fields );

		if( !metas.id ) {
			metas.id = fields[0].name;
		}
	}

	/**
	 * The fields of the model, in order, a parent class's first.
	 * @returns fields descriptors
	 */
	getFields(): FieldInfo[] {
		let metas = _getMetas( this, false );
		return metas.fields;
	}

	/**
	 * Checks the required fields of record: an error for each one whose value is missing or ''.
	 * @returns the errors, null when there is none
	 */
	validate( record: DataRecord ) : Error[] {
		
		let errs: Error[] = null;

		let fields = this.getFields( );

		fields.forEach( (fi) => {
			if( fi.required && !this.getField(fi.name,record) ) {
				if( !errs ) {
					errs = [];
				}
				
				errs.push( new Error( `field ${fi.name} is required.` ) );
			}
		})

		return errs;
	}	

	/**
	 * The index of the field name in getFields, -1 when unknown.
	 */
	getFieldIndex( name: string ) : number {
		let fields = this.getFields( );
		return fields.findIndex( (fd) => fd.name == name );
	}

	/**
	 * Copies the values of the fields of input to a plain object, except the fields that have a
	 * calc function.
	 * @returns an object with known record values
	 */
	serialize<T = any>( input: DataRecord ): T {
		let rec: any = {};

		this.getFields().forEach((f) => {
			if( f.calc === undefined ) {
				rec[f.name] = input[f.name];
			}
		});

		return rec as T;
	}
	
	/**
	 * Makes a record from data: the fields of the model that data holds, converted by their type.
	 * @param data - input data
	 * @param id - the record id when given; otherwise data must hold it
	 * @returns a new Record
	 */
	unSerialize(data: any, id?: DataRecordID ) : DataRecord<T> {

		// the fields of the model found in data, converted; the others are left out
		const fields = this.getFields();
		const rec: any = {};

		fields.forEach( (sf) => {
			let value = data[sf.name];
			if (value !== undefined) {
				rec[sf.name] = this._convertField( sf, value );
			}
		});

		// the id given replaces the one of data
		if( id!==undefined ) {
			rec[_getMetas( this, false ).id] = id;		// the field of the id, as getID reads it
		}
		else {
			console.assert( this.getID(rec)!==undefined ); // without an id, a store cannot find the record
		}

		return rec;
	}

	/**
	 * Converts a value read from data to the type of field: float (rounded to field.prec
	 * decimals), int, date (from a string). The other types are returned as given.
	 * @param field - field descriptor
	 * @param input - value to convert
	 * @returns the value in the type of the field
	 */
	protected _convertField( field: FieldInfo, input: any ) : any {

		//TODO: bool is not converted

		switch( field.type ) {
			case 'float': {
				// a string is parsed, then rounded when the field has a precision
				let ffv: number = typeof (input) === 'number' ? input : parseFloat(input);

				if (field.prec !== undefined) {
					let mul = Math.pow(10, field.prec);
					ffv = Math.round(ffv * mul) / mul;
				}
			
				return ffv;
			}

			case 'int': {
				return typeof (input) === 'number' ? input : parseInt(input);
			}

			case 'date': {
				return isString(input) ? new Date(input) : input;
			}

			case 'array': {
				// not converted: the array is returned as given
				console.warn( `DataModel: the field "${field.name}" of type array is not converted.` );
				break;
			}
		}

		// the other types (bool...): as given
		return input;
	}

	/**
	 * The id of rec: the value of its id field, the one marked by data.id( ), or the first field
	 * given to the constructor or to addField. null when rec is null; undefined when the model
	 * has no id field.
	 * @return unique identifier
	 */
	getID( rec: DataRecord ): any {
		if( !rec ) {
			return null;
		}

		let metas = _getMetas( this, false );
		return rec[metas.id];
	}

	/**
	 * The value of a field of rec, as stored; for a field with a calc function, its result.
	 * undefined for an unknown field or an index out of range.
	 * @param name - field name or field index
	 */
	getRaw( name: string | number, rec: DataRecord ) : any {

		// the field, by its name or by its index
		let idx;
		let fields = this.getFields( );

		if( typeof(name) === 'string' ) {
			idx = fields.findIndex( ( fi: FieldInfo) => fi.name == name );
			if( idx < 0 ) {
				console.assert( false, 'unknown field: '+name);
				return undefined;
			}
		}
		else if( name<fields.length ) {
			if( name<0 ) {
				return undefined
			}

			idx = name;
		}
		else {
			console.assert( false, 'bad field name: '+name);
			return undefined;
		}

		// a computed field is computed on rec
		let fld = fields[idx];
		if( fld.calc!==undefined ) {
			return fld.calc( rec );
		}

		return rec[fld.name];
	}

	/**
	 * The value of a field of rec as a string; '' when it is null or undefined.
	 * @param name - field name
	 * @example
	 * let value = model.getField( 'field1', rec );
	 */
	getField( name: string, rec: DataRecord ): string {
		let v = this.getRaw( name, rec );
		return (v===undefined || v===null) ? '' : ''+v;
	}
}

/**
 * A record: a plain object, one property per field.
 */
export type DataRecord<T = any> = Partial<T> & {
	[key: string]: any;
};

/**
 * The events of a DataProxy: change carries the records loaded.
 */
interface DataEventMap extends EventMap {
	change?: EvChange;
}

type DataSolver = ( data: any ) => DataRecord[];

export interface DataProxyProps {
	url: string;
	params?: string[];		// added to the url after a ?, joined by &
	solver?: DataSolver;	// turns the JSON received into records
}

/**
 * Loads records from an url, as JSON.
 * @deprecated the loading from an url is to be reviewed
 */
export class DataProxy extends CoreElement<DataEventMap> {

	protected m_props: DataProxyProps;		// the url, its params and the solver

	/**
	 * Nothing is loaded before load( ).
	 */
	constructor( props: DataProxyProps ) {
		super( );

		this.m_props = props;
	}

	/**
	 * Fetches the JSON of url, or of props.url, with the params; fires change with the records
	 * (the JSON through the solver) as value, the JSON as context. An HTTP error fires nothing.
	 */
	async load( url?: string ) {
		// the url given replaces the one of the props
		if( url ) {
			this.m_props.url = url;
		}
		else {
			url = this.m_props.url;
		}

		if( this.m_props.params ) {
			url += '?' + this.m_props.params.join( '&' );
		}

		// the JSON received, turned into records by the solver
		const r = await fetch( url );
		if( r.ok ) {
			const raw = await r.json( );
			
			let json = raw;
			if( this.m_props.solver ) {
				json = this.m_props.solver( json );
			}

			this.fire( 'change', {value:json,context:raw} );
		}
	}
}

/**
 * The props of a DataStore.
 */
interface DataStoreProps  {
	model: DataModel;
	data?: any[];		// the records, kept as they are: not converted by the model
	/** @deprecated the loading from an url is to be reviewed: load the data, then setData */
	url?: string;
	/** @deprecated see url */
	autoload?: false;
	/** @deprecated see url */
	solver?: DataSolver;
}

interface DataStoreEventMap extends EventMap {
	data_change: EvDataChange;
}

/**
 * Holds the records of a model, indexed by id: finds, adds, updates and removes them, and fires
 * data_change at each change. A DataView shows them filtered and sorted.
 */
export class DataStore<T = any> extends EventSource<DataStoreEventMap> {

	protected m_model: DataModel<T>;			// the model of the records
	protected m_fields: FieldInfo[];			// the fields of the model
	protected m_records: DataRecord<T>[];	// the records, in the order they were given or added; a null entry is left out of the index

	protected m_proxy: DataProxy;			// the loader of props.url (deprecated); undefined without url
	protected m_rec_index: DataIndex;		// indexes in m_records, sorted by id; null before any record is set

	/**
	 * Takes props.data as its records, not converted; or loads props.url (deprecated).
	 */
	constructor(props: DataStoreProps ) {
		super( );

		// no record and no index yet
		this.m_fields = undefined;
		this.m_records = [];
		this.m_rec_index = null;
		this.m_model = props.model;
		this.m_fields = props.model.getFields();

		// the records given, or the ones of the url, converted by the model when they arrive
		if (props.data) {
			this.setRawData( props.data );
		}
		else if( props.url ) {
			this.m_proxy = new DataProxy( {
				url: props.url,
				solver: props.solver,
			});

			this.m_proxy.on( 'change', ( ev: EvChange) => {
				this.setData( ev.value );
			}); 

			if( props.autoload!=false ) {
				this.m_proxy.load( );
			}
		}
	}

	/**
	 * @deprecated the loading from an url is to be reviewed: load the data, then setData.
	 * Only for a store created with url and no data; an HTTP error is not reported
	 */
	async load( url?: string ) {
		return this.m_proxy.load( url );
	}

	/**
	 * Loads the url again.
	 * @deprecated see load
	 */
	async reload( ) {
		return this.m_proxy.load( );
	}

	/**
	 * Converts raw objects by the model (unSerialize), then sets them as the records; fires
	 * data_change.
	 * @param records - raw objects, as unSerialize takes them
	 */
	public setData( records: any[] ) {

		const realRecords: DataRecord<T>[] = new Array( records.length );

		records.forEach( (rec,idx) => {
			realRecords[idx] = this.m_model.unSerialize(rec);
		});

		this.setRawData( realRecords );
	}

	/**
	 * Takes records as they are, not copied nor converted, and indexes them; fires data_change.
	 * @param records - must be of the same type as model
	 */
	public setRawData(records: DataRecord[]) {

		this.m_records = records;
		this.#rebuildIndex( );
		this.fire( 'data_change', { change_type: 'change'} );
	}

	/**
	 * Rebuilds the index: every record but the null entries, sorted by id.
	 */
	#rebuildIndex( ) {
		// null while it is built: createIndex and sortIndex read the records by their place in
		// m_records (getByIndex); every record, null entries left out, then sorted by id
		this.m_rec_index = null;
		const index = this.createIndex( null );
		this.m_rec_index = this.sortIndex( index, null );
	}

	/**
	 * Replaces the record that has the id of rec; fires data_change.
	 * @returns false when no record has this id
	 */
	public update( rec: DataRecord ) {

		let id = this.m_model.getID( rec );
		let index = this.indexOfId(id);
		if (index < 0) {
			return false;
		}

		this.m_records[this.m_rec_index[index]] = rec;
		this.fire( 'data_change', {change_type: 'update', id } );
		return true;
	}

	/**
	 * Converts rec by the model (unSerialize), then appends it.
	 */
	public appendRaw( rec: T ) {
		return this.append( this.m_model.unSerialize( rec ) );
	}

	/**
	 * Appends a record, which must have an id, and indexes it; fires data_change. The id is not
	 * checked against the ones already there.
	 */
	public append( rec: DataRecord ) {

		const id = this.m_model.getID(rec);
		console.assert( id!==undefined );

		this.m_records.push( rec );
		this.#rebuildIndex( );
		this.fire( 'data_change', {change_type: 'create', id } );
	}

	/**
	 * The greatest id of the records, undefined when there is none.
	 */
	getMaxId( ) {
		let maxID: number = undefined;
		const m = this.m_model;

		this.m_records.forEach( (r) => {
			let rid = m.getID( r );
			if( maxID===undefined || maxID<rid ) {
				maxID = rid;
			}
		});

		return maxID;
	}

	/**
	 * Removes the record of id; fires data_change.
	 * @returns false when no record has this id
	 */
	public delete(id: DataRecordID ): boolean {

		// its place in the records
		let idx = this.indexOfId( id );
		if( idx<0 ) {
			return false;
		}

		idx = this.m_rec_index[idx];

		// removed from the records, then the index is rebuilt
		this.m_records.splice( idx, 1 );
		this.#rebuildIndex( );
		this.fire( 'data_change', { change_type: 'delete', id } );
		return true;
	}

	/**
	 * The number of records.
	 */
	get count( ) : number {
		return this.m_rec_index ? this.m_rec_index.length : this.m_records.length;
	}

	/**
	 * The fields of the model.
	 */
	get fields( ) : FieldInfo [] {
		return this.m_fields;
	}

	/**
	 * The position of the record of id in the index, as getByIndex takes it; -1 when none.
	 */
	public indexOfId(id: DataRecordID ): number {

		// a binary search: the index is sorted by id
		const m = this.m_model;

		for( let lim = this.count, base = 0; lim != 0; lim >>= 1 ) {

			const p = base + (lim >> 1); // the middle; >> 1 halves as an integer
			const idx = this.m_rec_index[p];
			const rid = m.getID( this.m_records[idx] );

			if( rid==id ) {
				return p;
			}

			// smaller: the search goes on above the middle, otherwise below it
			if( rid<id ) {
				base = p+1;
				lim--;
			}
		}
	
		return -1;
	}

	/**
	 * The record of id.
	 * @returns record or null
	 */
	public getById(id: DataRecordID): DataRecord<T> {
		let idx = this.indexOfId( id );
		if( idx<0 ) {
			return null;
		}

		idx = this.m_rec_index[idx];
		return this.m_records[idx];
	}

	/**
	 * The record at a position in the index (0 to count - 1, in id order).
	 * @returns record or null
	 */
	public getByIndex( index: number ): DataRecord<T> {
		// no index (no record set yet, or while it is rebuilt): a position in the records
		const idx = this.m_rec_index ? this.m_rec_index[index] : index;
		return this.#getRecord( idx );
	}

	/**
	 * The record at index in m_records, null when none.
	 */
	#getRecord( index: number ) : DataRecord<T> {
		return this.m_records[index] ?? null;
	}

	/**
	 * Gives the records to other: this store is emptied, they do not share them. Both fire
	 * data_change.
	 */
	public moveTo( other: DataStore ) {
		other.setRawData( this.m_records );
		this.setRawData( [] );
	}

	/**
	 * Makes a view of the store, filtered and sorted by opts.
	 * @param opts - filter and order; its store is this one
	 */
	createView( opts?: DataViewProps ) : DataView {
		let eopts = { ...opts, store: this };
		return new DataView( eopts );
	}

	/**
	 * Returns the indexes of the records that pass filter (null: every record), in the store's
	 * order. Each one is the index forEach gives to the record: a position in the index, as
	 * getByIndex takes it (an index in the records while the store's index is rebuilt).
	 */
	createIndex( filter: FilterInfo ) : DataIndex {

		// empty-result: no record
		if( filter && filter.op==='empty-result' ) {
			return new Uint32Array(0);
		}

		// room for every record, cut at the end to the ones kept
		let index = new Uint32Array( this.m_records.length );
		let iidx = 0;

		if( !filter ) {
			// reset filter
			this.forEach( (rec, idx) => {
				index[iidx++] = idx;
			} );
		}
		else {
			if( typeof(filter.op)==='function' ) {

				let fn = filter.op as FilterFunc;

				// scan all records and append only interesting ones
				this.forEach( (rec, idx) => {
					// null entries are skipped
					if( !rec ) {
						return;
					}

					if( fn(rec) ) {
						index[iidx++] = idx;
					}
				} );
			}
			else {
				// a field compared with a value
				let filterFld = this.m_model.getFieldIndex( filter.field );	 // field index to filter on
				if( filterFld<0 ) {
					// unknown filter field, nothing inside
					console.assert( false, 'unknown field name in filter' )
					return new Uint32Array(0);
				}

				// a string compares in upper case, unless caseSensitive
				let filterValue: any = filter.value;
				if( isString(filterValue) && !filter.caseSensitive ) {
					filterValue = filterValue.toUpperCase( );
				}

				// the comparisons of a field value with the filter value
				const _lt = ( recval: any ) : boolean => {
					return recval < filterValue;
				}

				const _le = ( recval: any ) : boolean => {
					return recval <= filterValue;
				}

				const _eq = ( recval: any ) : boolean => {
					return recval == filterValue;
				}

				const _neq = ( recval: any ) : boolean => {
					return recval != filterValue;
				}

				const _ge = ( recval: any ) : boolean => {
					return recval >= filterValue;
				}

				const _gt = ( recval: any ) : boolean => {
					return recval > filterValue;
				}

				const _re = ( recval: string ) : boolean => {
					// lastIndex -1 is read as 0: a global regexp starts again at each record
					filterRe.lastIndex = -1;
					return filterRe.test( recval );
				}

				// the comparison of op; a RegExp value is tested instead, op is not read
				let filterFn: ( rec: any ) => boolean;	// the comparison applied to each field value
				let filterRe: RegExp;	// the filter value when it is a RegExp
				if( filterValue instanceof RegExp ) {
					// tested on the field as it is: the regexp says if the case counts (flag i)
					filterRe = filterValue;
					filterFn = _re;
				}
				else {
					switch( filter.op ) {
						case '<':	{
							filterFn = _lt;
							break;
						}
						case '<=': 	{
							filterFn = _le;
							break;
						}
						case '=': 	{
							filterFn = _eq;
							break;
						}
						case '>=': 	{
							filterFn = _ge;
							break;
						}
						case '>': 	{
							filterFn = _gt;
							break;
						}
						case '<>':  {
							filterFn = _neq;
							break;
						}
					}
				}

				// int, float, date: compared as numbers, a date by its time
				const type = this.m_fields[filterFld].type;
				const numeric = !filterRe && (type==='int' || type==='float' || type==='date');
				if( numeric ) {
					filterValue = type==='date' ? new Date( filter.value as any ).getTime( ) : Number( filter.value );
				}

				// scan all records and append only interesting ones
				const m = this.m_model;

				this.forEach( (rec, idx) => {

					// null entries are skipped
					if( !rec ) {
						return;
					}

					// the field value, made comparable with the filter value
					let field = m.getRaw( filterFld, rec );
					if( numeric ) {
						// +: a Date gives its time, without a new object. A null field: NaN, every comparison is false but <>
						field = field===null || field===undefined ? NaN : +field;
					}
					else if( field===null || field===undefined ) {
						field = '';
					}
					else {
						// a string, in upper case unless caseSensitive; a RegExp decides the case itself
						field = ''+field;
						if( !filter.caseSensitive && !filterRe ) {
							field = field.toUpperCase( );
						}
					}

					let keep  = filterFn( field );
					if( keep ) {
						index[iidx++] = idx;
					}
				});
			}
		}

		return index.slice( 0, iidx );
	}

	/**
	 * Sorts index in place by the fields of sort, the first one first; null sort: by id. The
	 * values of index are positions, as getByIndex takes them. An unknown field leaves index as
	 * it is.
	 * @returns index
	 */
	sortIndex( index: DataIndex, sort: SortProp[] ) {

		interface sort_info {
			fidx: number,			// the index of the field in the model
			asc: boolean,			// false: descending
			cb: SortCallback,		// compares two values; null: compared as they are
			numeric: boolean,		// compared as numbers
		}

		let bads = 0;		// the number of unknown fields
		let fidxs: sort_info[] = [];		// the sort keys, in order

		// if no fields are given, reset sort by id: the field marked by data.id( ),
		// which is not always the first one, and the order in which indexOfId searches
		if ( sort===null ) {
			const id = _getMetas( this.m_model, false ).id;
			fidxs.push( { fidx: this.m_model.getFieldIndex( id ), asc: true, cb: null, numeric: false } );
		}
		else {
			fidxs = sort.map( (si) => {
				
				let fi = this.m_model.getFieldIndex( si.field );
				if (fi == -1) {
					console.assert( false, 'unknown field name in sort' )
					bads++;
				}

				return { fidx: fi, asc: si.ascending, cb: si.callback, numeric: si.numeric };
			});
		}

		// an unknown field, or no key: index left as it is
		if( bads || fidxs.length==0 ) {
			return index;
		}

		// sort only by one field : optimize it
		const m = this.m_model;

		if( fidxs.length==1 ) {

			const field = fidxs[0].fidx;
			const cb 	= fidxs[0].cb;
			const numeric = fidxs[0].numeric;

			index.sort( ( ia, ib ) => {

				// null and undefined compare as ''; the callback decides, else numeric, else the values as they are
				let va = m.getRaw( field, this.getByIndex(ia) ) ?? '';
				let vb = m.getRaw( field, this.getByIndex(ib) ) ?? '';

				if( cb ) {
					return cb( va, vb );
				}

				if( numeric ) {
					return Number( va ) - Number( vb );
				}

				if (va > vb) {
					return 1;
				}

				if (va < vb) {
					return -1;
				}

				return 0;
			} );

			// descending: the ascending order reversed
			if( !fidxs[0].asc ) {
				index.reverse( );
			}
		}
		else {
			// several keys: the first one that finds a difference decides
			index.sort( ( ia, ib ) => {

				for( const fi of fidxs ) {
					let fidx 	= fi.fidx;
					let mul 	= fi.asc ? 1 : -1;

					let va = m.getRaw( fidx, this.getByIndex(ia) ) ?? '';
					let vb = m.getRaw( fidx, this.getByIndex(ib) ) ?? '';

					// a field that finds them equal gives the hand to the next one
					if( fi.cb ) {
						const r = fi.cb( va, vb );
						if( r ) {
							return r*mul;
						}

						continue;
					}

					// a difference of 0 or NaN (not a number): equal
					if( fi.numeric ) {
						const r = Number( va ) - Number( vb );
						if( r ) {
							return r*mul;
						}
						continue;
					}

					// else the values as they are
					if (va > vb) {
						return mul;
					}

					if (va < vb) {
						return -mul;
					}
				}

				return 0;
			} );
		}

		return index
	}

	/**
	 * Calls cb for each record, in id order, with its position in the index (as getByIndex takes
	 * it). A truthy return of cb stops the loop.
	 */
	forEach( cb: ( rec: DataRecord, index: number ) => any ) {

		// by the index: id order
		if( this.m_rec_index ) {
			this.m_rec_index.some( (ri,index) => {
				if( cb( this.m_records[ri], index ) ) {
					return true;
				}
			});
		}
		else {
			// no index (while it is rebuilt): the records in their order, null entries skipped
			this.m_records.some( ( rec, index ) => {
				if( rec ) {
					if( cb( rec, index ) ) {
						return true;
					}
				}
			} );
		}
	}

	/**
	 * The first record, in id order, for which cb returns true; null when none.
	 */
	find( cb: ( rec: DataRecord ) => boolean ) {
		let result;

		// find on the index gives the value found: an index in the records, as findIndex below
		if( this.m_rec_index ) {
			result = this.m_rec_index.find( ri => {
				if( cb( this.m_records[ri] ) ) {
					return true;
				}
			});
		}
		else {
			result = this.m_records.findIndex( rec => {
				if( rec ) {
					if( cb( rec ) ) {
						return true;
					}
				}
			} );
		}

		// undefined or -1: not found
		return result>=0 ? this.m_records[result] : null;
	}

	/**
	 * The records themselves, not a copy, in the order they were given or added.
	 */
	export( ) {
		return this.m_records;
	}

	/**
	 * Fires data_change without touching the records: tells that records were changed in place.
	 */
	changed( ) {
		this.fire( 'data_change', { change_type: 'change'} );
	}

	/**
	 * The model of the records.
	 */
	getModel( ) {
		return this.m_model;
	}
}

// ### VIEWS ###############################################################################

export interface EvViewChange extends CoreEvent {
	change_type: "change" | "filter" | "sort";	// change: the store or its records changed; filter, sort: the view was filtered or sorted
}

interface DataViewEventMap extends EventMap {
	view_change: EvViewChange;
}

interface DataViewProps {
	store?: DataStore;		// the store shown; required
	filter?: FilterInfo;	// the records kept; none: every record
	order?: string | SortProp[] | SortProp;	// a field name (ascending) or sort keys; none: by id
}

export type FilterFunc = ( rec: DataRecord ) => boolean;

export interface FilterInfo {
	op: '<' | '<=' | '=' | '>=' | '>' | '<>' | 'empty-result' | FilterFunc,	// empty-result: no record; a function: keeps the records it returns true for
	field?: string;		// the field compared; not read with a function op
	value?: string | number | RegExp; // compared with the field; a RegExp is tested on it, op is not read
	caseSensitive?: boolean;	// false or none: strings compare in upper case
}

export interface SortProp {
	field: string; 			// the field to sort on
	ascending: boolean;		// false: descending
	numeric?: boolean;		// numeric sort
	callback?: SortCallback;	// compares two values (null as ''); numeric is then not read
}

/**
 * Dataview allow different views of the DataStore.
 * You can sort the columns & filter data
 * You can have multiple views for a single DataStore
 * A view follows the changes of its store until close( ).
 */
export class DataView extends CoreElement<DataViewEventMap>
{
	protected m_index: DataIndex;		// the rows: positions in the store's index, filtered and sorted
	protected m_store: DataStore;		// the store shown
	protected m_model: DataModel;		// the model of the store

	protected m_sort: SortProp[];		// the sort keys; null: by id
	protected m_filter: FilterInfo;		// the filter; none: every record

	protected m_props: DataViewProps;	// the props given at creation

	#unlink: ( ) => void;				// stops listening to the store; none while closed

	/**
	 * Shows the records of props.store, filtered by props.filter and sorted by props.order, and
	 * follows the store until close( ).
	 */
	constructor( props: DataViewProps ) {
		super( );

		this.m_props = props;
		this.m_store = props.store;
		this.m_index = null;
		this.m_model = this.m_store.getModel();
		this.m_filter = props.filter;

		// the order: none, a field name, one key or several
		if( !props.order ) {
			this.m_sort = null;
		}
		else if( isString(props.order) ) {
			this.m_sort = [ { field: props.order, ascending: true } ];
		}
		else if( isArray(props.order) ) {
			this.m_sort = props.order;
		}
		else {
			this.m_sort = [props.order];
		}

		// listens to the store, then filters and sorts
		this.open( );
	}

	/**
	 * The view follows its store: it is filtered and sorted with what the
	 * store holds now, and again at each of its changes.
	 * Called when the view is made, and to use it again after a close( ).
	 */
	open( ) {
		// already open: nothing to do
		if( this.#unlink ) {
			return;
		}

		// listens to the store, and takes what it holds now
		this.#unlink = this.m_store.addListener( 'data_change', ( ) => this.#storeChange( ) );
		this.#storeChange( );
	}

	/**
	 * The view stops following its store, until open( ) is called.
	 * A store keeps every view that listens to it: without this, a view
	 * that is not used anymore would still be filtered, sorted and heard at
	 * each change.
	 */
	close( ) {
		if( this.#unlink ) {
			this.#unlink( );
			this.#unlink = null;
		}
	}

	/**
	 * Filters and sorts the view again from the store; fires view_change (change).
	 */
	#storeChange( ) {

		// filtered and sorted again without telling: the event that follows says it all.
		// #filter sorts when the view is sorted; when it is not, it is by id
		this.#filter( this.m_filter, false );
		if( !this.m_sort ) {
			this.#sort( null, false );
		}

		this.fire( 'view_change', { change_type: 'change' } );
	}

	/**
	 * Filters the records of the store, then sorts them again; fires view_change (filter).
	 * @param filter - the records kept; null or none: every record
	 * @returns the number of records in the view
	 */
	public filter( filter?: FilterInfo ) : number {

		this.m_index = null; // the rows are made again from the store
		return this.#filter( filter, true );
	}

	/**
	 * Makes the rows from the store by filter, sorted again when the view is sorted; fires
	 * view_change (filter) when notify.
	 * @returns the number of records in the view
	 */
	#filter( filter: FilterInfo, notify: boolean) : number {

		this.m_index = this.m_store.createIndex( filter );
		this.m_filter = filter;

		// need to sort again, without telling: the filter is what changed
		if( this.m_sort ) {
			this.#sort( this.m_sort, false );
		}
		
		if( notify ) {
			this.fire( 'view_change', { change_type: 'filter' } );
		}

		return this.m_index.length;
	}

	/**
	 * Sorts the view by props, the first key first; null: by id. Fires view_change (sort).
	 */
	public sort( props: SortProp[] ) {
		this.#sort( props, true );
	}

	/**
	 * Sorts the rows by props and keeps props as the view's sort; fires view_change (sort) when
	 * notify.
	 */
	#sort( props: SortProp[], notify: boolean ) {
		this.m_index = this.m_store.sortIndex( this.m_index, props );
		this.m_sort = props;

		if( notify ) {
			this.fire( 'view_change', { change_type: 'sort' } );
		}
	}

	/**
	 * The store shown.
	 */
	getStore ( ) {
		return this.m_store;
	}

	/**
	 * The number of records in the view.
	 */
	public getCount() {
		return this.m_index.length;
	}

	/**
	 * The row of the record of id in the view; -1 when no record has this id, or the filter
	 * leaves it out.
	 */
	public indexOfId(id: DataRecordID): number {
		let ridx = this.m_store.indexOfId( id );
		return this.m_index.findIndex( (rid) => rid === ridx );
	}

	/**
	 * The record at a row of the view, null out of range.
	 */
	public getByIndex(index: number): DataRecord {

		if (index >= 0 && index < this.m_index.length) {
			let rid = this.m_index[index];
			return this.m_store.getByIndex( rid );
		}

		return null;
	}

	/**
	 * The id of the record at a row of the view; null out of range.
	 */
	public getIdByIndex( index: number ) : DataRecordID {
		const rec = this.getByIndex( index );
		return this.m_model.getID( rec );
	}

	/**
	 * The id of rec, read by the model.
	 */
	public getRecId( rec: DataRecord ): DataRecordID {
		return this.m_model.getID( rec );
	}

	/**
	 * The record of id in the store, even one the filter leaves out; null when none.
	 */
	public getById( id: DataRecordID): DataRecord {
		return this.m_store.getById( id );
	}

	/**
	 * The model of the store.
	 */
	getModel( ) {
		return this.m_model;
	}

	/**
	 * Fires view_change (change) without filtering or sorting again: tells that records were
	 * changed in place.
	 */
	changed( ) {
		this.fire( 'view_change', {change_type:'change'} );
	}

	/**
	 * Calls cb for each row of the view, in order, with the record and its position in the store
	 * (not its row). A truthy return of cb stops the loop.
	 */
	 forEach( cb: ( rec: DataRecord, index: number ) => any ) {
		this.m_index.some( ( index ) => {
			let rec = this.m_store.getByIndex( index );
			if( rec ) {
				if( cb( rec, index ) ) {
					return true;
				}
			}
		} );
	}
}
