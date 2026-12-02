# x4js — AI coding rules

How code is written, in x4 itself and in the applications built with it.

`aiguide.md` says what to build with x4 (its model: components, State, events, models);
`aicontext.md` gives its exact API. This file says how the code is written. These are rules,
not suggestions.

**Principle: readability and maintainability come first.** Code is read more often than it is
written: at a glance, a reader must see what a function does, what it changes, and in what order.

---

## 1. Writing

- **One idea per line.** A complicated computation is split into named steps, in intermediate
  constants whose names say what they hold.
- **A condition that has a meaning gets a name.**

  ```ts
  // no
  if( size > 0 && size < limit && !this._uploading && this._queue.length == 0 ) { ... }

  // yes
  const sizeValid = size > 0 && size < limit;
  const canStart = sizeValid && !this._uploading && this._queue.length == 0;
  if( canStart ) {
  	...
  }
  ```

- **No trick without a comment.** A bit computation, an unusual conversion, a behaviour that
  depends on a detail of the browser or of a library: explained on the line above.
- **No duplication.** Code written twice becomes a function. Before writing a helper, look for it
  in x4 (`core_tools`, the components, `icons`): reuse it, or propose to move it there when two
  places need it.
- **No nested ternary.** A simple ternary is fine. As soon as it calls something with side
  effects, or takes more than one line: an `if`.
- **Test an object once, then read it plainly.**

  ```ts
  // no
  const x = rc?.left ?? 0;
  const y = rc?.top ?? 0;

  // yes
  let x = 0;
  let y = 0;
  if( rc ) {
  	x = rc.left;
  	y = rc.top;
  }
  ```

## 2. Layout

- **Braces always, never code on one line.** The body of an `if`, of a loop, of a function or of
  a method is between braces, on its own lines, even for one statement:

  ```ts
  // no
  if( done ) return;
  if( done ) { return; }
  get size( ) { return this._size; }

  // yes
  if( done ) {
  	return;
  }

  get size( ) {
  	return this._size;
  }
  ```

- **Every `case` of a `switch` has its block between braces**, the `break` inside, the `case`s
  indented one level under the `switch`. A label without statements, that falls through to the
  next one, stays bare.

  ```ts
  switch( kind ) {
  	case "info": {
  		this._showInfo( id );
  		break;
  	}
  	case "warning":
  	case "error": {
  		this._showAlert( id );
  		break;
  	}
  	default: {
  		break;
  	}
  }
  ```

- **A function reads step by step.** Its body is split into groups, one per step (prepare, check,
  build, tell...), separated by a blank line:
  - a check stays attached to the statement whose result it tests;
  - a blank line follows a closed block (`}`), unless what follows is `}`, `else` or `catch`;
  - a blank line precedes a loop that follows other statements;
  - never two blank lines in a row.
- **Formatting**: the one of the file being edited. In x4: tabs, a space inside the parentheses
  and the brackets (`if( x ) {`, `fn( a, b )`, `( ) =>`, `[ a, b ]`).

## 3. Comments

Comments are in English, unless the user asks for another language (or the project already
writes its comments in one).

- **Every function and every method has a `/** ... */` block right above it**, constructors and
  private methods included. In one or two lines it says **what** it does, not how. A parameter
  or the return value is described only when its name and its type are not enough (unit, range,
  `null` allowed, what a `false` means).

  ```ts
  /**
   * Folds an open section, opens a folded one; no event.
   */
  toggle( ) {
  ```

- **The flow goes in the body, as pseudo-code**: a short comment above each group of
  statements. Read in sequence, these comments tell the whole function, with no gap. They say
  the why and what cannot be seen (an order imposed between two operations, what happens on
  failure), never repeat the code. A small function without steps only needs its `/** */` block.

  ```ts
  private _onHeaderClick( ev: MouseEvent ) {
  	// a click on a tool is the tool's
  	const onTool = this._tools.dom.contains( ev.target as Node );
  	if( onTool ) {
  		return;
  	}

  	// then folds or opens, and tells it
  	this.toggle( );
  	this.fire( "toggle", { open: this._open } );
  }
  ```

- **Every data member of a class has a short `//` comment at the end of its line**: what it
  holds, its unit. The comments of consecutive members are aligned.

  ```ts
  private _summary: Label;		// the short summary on the title line
  private _open: boolean;			// true: the body is shown
  ```

- **Section separators**: a line of hash signs carrying the title, filled up to column 80.

  ```ts
  // ### Drag and drop ##########################################################
  ```

- **A comment never names who calls a function** ("for the PDF", "used by the Gridview"): x4 is
  a framework, its callers are not known.
- **A fix is documented by what the code does and why**, never by what it did before: no
  "previously", "now", "was broken", "fix:" in comments.
- **No code left commented out**: git keeps what was removed.
- **No emoji in comments.**

## 4. File header

Every source file starts with the header of its project, then the comment that describes the
file after a blank line.

- In x4: the x4 header, as in `src/components/panel/panel.ts` (the drawing of x4, `@file`,
  `@author`, `@copyright`, the license), its `@file` the real name of the file.
- In an application: its own header, the same in every file. If its files have none yet, the
  values (project, description, author, holder, license) are read from the project (`LICENSE`)
  or asked: never invented.

## 5. Naming

- **Private members**:
  - in x4: `#state`. Applications derive from its components: a `#` member can never collide
    with a member of their classes. `_state` is for the `protected` members, made for them;
  - in an application: `private _state`;
  - never `m_state`.
- **No members declared in the parameters of a constructor** (`constructor( private _x )`): a
  member is declared with the others, at the top of its class, with its comment.
- **Types and classes** in `PascalCase`, **functions, methods and variables** in `camelCase`,
  **module constants** in `UPPERCASE_UNDERSCORED`.
- **Names that say what they hold**, without obscure abbreviations: `received`, `rowCount`,
  `isDragging`, not `n`, `cnt`, `flag`. Short loop counters (`i`, `j`) are fine.
- **Booleans read like a question**: `isOpen`, `hasWork`, `canStart`.

## 6. x4 specifics

- **Props**: pass them whole to `super`, wire their events with `mapPropEvents` (`aiguide.md`,
  section 3).
- **Texts and formats**: through `_tr` and the formats of `core_tools` (`formatNumber`,
  `formatDate`...); never `new Intl.*` in a component.
- **Colours of a component** (x4): a rule reads a variable of the component (`--section-border`),
  declared in the `:root` of its scss, which points to a global variable of `themes.scss`
  (`var( --border )`). No raw colour (`#hex`, `rgb()`) and no `color-mix` in a component. Every
  variable of the component is listed in the `@cssvar` block of its class.
- **Icons** are drawn as surfaces (`fill`), in `currentColor` or with no fill of their own: x4 and
  the applications colour them by `fill` and `color`.

## 7. Checks

Part of these rules can be checked by a tool or a search: one-line `if` and bodies, `case` without
braces, two blank lines in a row, a function without its `/** */` block, a member without its
comment, `#` or `m_` names, a missing header, `new Intl` in a component, a raw colour in a
component scss. The rest (the steps, the pseudo-code, the names) is done by hand, while
rereading.

A formatting pass must not change the code: compared without its comments and blank lines, the
code before and after is the same.

## Summary

| Topic | Rule |
|---|---|
| Principle | readability first; one idea per line; named steps and conditions; no duplication |
| Braces | always; never code on one line; every `case` between braces, indented under its `switch` |
| Blank lines | one group per step; after a closed block; before a loop; never two in a row |
| Comments | English unless the user asks otherwise; `/** */` (the what) on every function; the flow as pseudo-code; members commented; `// ###` separators; no emoji |
| History | no caller named, no "before" in a comment, no code commented out |
| Naming | private members `#name` in x4, `private _name` in an application; no members in the parameters of a constructor; booleans as a question; explicit names |
| x4 | props to `super` whole; `core_tools` and `_tr`; colours through component variables |
