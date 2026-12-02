# x4js — AI Guide

This document explains how to write idiomatic x4 code.
This is not a suggestion but an imperative rule.

For exact classes, properties and method signatures, always use `aicontext.md` or inspect the current x4 TypeScript sources.

How the code itself is written (layout, comments, naming) is in `aicoding.md`: follow it for every line of code, in x4 and in an application.

**At each update of x4, read its `changelog.md`** (in `node_modules/x4js`): the sections from the version the project used to the new one, before writing code. It says what changed and the migrations to make (a variable renamed, a behaviour changed, a fix an application may have worked around).

**Do not invent x4 APIs.**

## 1. General rule

Use the simplest tool that fits.

x4 deliberately has a small application model. Do not introduce abstractions simply because they are common in other frameworks.

Prefer:

- TypeScript modules and imports
- classes when identity and lifecycle are useful
- plain objects for application data
- `State` for observable application state
- local events for things that happened locally
- a global message (`Application.fireGlobal`) for application-wide or distributed messages
- `DataStore` for specialized tabular data
- persistent `Component` objects backed by the real DOM
- CSS and CSS variables for presentation and theming
- JSX only when it makes a complex component tree easier to read

Avoid introducing by default:

- dependency injection
- repositories
- controllers
- command buses
- binding frameworks
- multiple application stores
- wrapper layers around native browser APIs
- React-style component architecture

Before creating an abstraction, check whether TypeScript, JavaScript, the browser, or x4 already solves the problem directly.

---

## 2. Mental model

The main concepts are deliberately few.

### Component

A `Component` is a persistent TypeScript object associated with a real DOM element.

Use a `Component` when something has UI, DOM, lifecycle or component events.

Components are not temporary render descriptions.

Do not reason in terms of virtual DOM, reconciliation or repeatedly rendering component functions.

Components are persistent objects. When the UI changes, use their public API to update the existing instances rather than recreating them as render descriptions.

### State

`State` describes what currently **is**.

Use it for mutable observable application state.

```ts id="5phd4r"
const state = makeState({
    selectedDeviceId: "",
    connected: false
});
```

State remains ordinary property-oriented application data.

Do not create a specialized store abstraction around State unless the application has a demonstrated need for one.

### Events

Events describe what **happened**.

Use component/local events for communication between nearby objects.

For a simple event payload, `context` can carry the relevant identity or value when appropriate.

Do not put transient actions into State merely to trigger behavior.

### Global messages

Use a global message (`Application.fireGlobal`) for application-wide messages.

A global message may also be transported between processes, clients or a server.

Views should not care how a global message is transported.

In particular, do not expose WebSocket details to UI components merely because WebSocket is used as the transport.

### DataStore

Use `DataStore` for structured tabular data, especially components such as `Gridview` and `Spreadsheet`.

Do not use a DataStore as the general application State.

---

## 3. Component construction

For an application component derived from an x4 component, prefer:

```ts id="wx4z2p"
interface DeviceViewProps extends ComponentProps {
    device: Device;
}

class DeviceView extends VBox<DeviceViewProps> {
    constructor(props: DeviceViewProps) {
        super(props);

        this.setContent([
            // ...
        ]);
    }
}
```

Pass the component props to `super(props)`.

Do not automatically generate:

```ts id="y7mgvi"
super();
```

when the component expects props.

When writing a custom component, pass the whole props object: do not remove your own values from it before calling `super`. The base class keeps what it receives in `this.props`, so they stay readable later.

```ts
// avoid: search and strict are lost for this.props
const { search, strict, ...base } = props;
super(base);

// prefer: override only what must not reach the parent
super({ ...props, type: "text" });
```

Connect the event callbacks given in props with `mapPropEvents`, not with hand-written `if (props.x) this.on(...)`:

```ts
this.mapPropEvents(props, "change", "search");
```

For derived application components, prefer building the component's main content explicitly after `super(props)`.

Ordinary nested x4 components may naturally use their `content` property where convenient.

---

## 4. References

Follow the existing x4 `refs` conventions.

Do not invent references that have not actually been assigned.

For example, do not generate code that later uses:

```ts id="6k48vt"
this.refs.temperature
```

unless that reference was actually created according to the component's ref convention.

When no later access is required, no reference is necessary.

---

## 5. DOM usage

x4 uses the real browser DOM internally.

Each `Component` is a persistent TypeScript object associated with a real DOM element.

Application code should normally work with `Component` objects and their APIs, not manipulate DOM elements directly.

Direct DOM access is possible, but should be rare.

Use it only when a browser API or a specific low-level operation cannot be expressed cleanly through the existing x4 API.

Do not generate direct DOM manipulation when an x4 `Component` method already provides the required operation.

In normal x4 application code, prefer:

```ts id="2dkh09"
label.setText("Ready");
button.setDisabled(true);
container.setContent([...]);
```

rather than manipulating the corresponding DOM elements.

The absence of a virtual DOM does **not** mean that application code is expected to manipulate the DOM manually.

The normal model is:

```text id="fqepqp"
Application code
      ↓
Component objects
      ↓
Real DOM
```

`addDOMEvent` belongs to custom components (a canvas-based widget, for example).

On standard components, use their props and events.

---

## 6. Objects vs JSX

Both are valid x4.

Object construction:

```ts id="ubp2j6"
this.setContent([
    new Label({ text: "Temperature" }),
    new Gauge({ min: 0, max: 100 }),
    new Button({ label: "Restart" })
]);
```

JSX may be preferable for a complicated tree.

JSX in x4 is construction syntax.

It does not imply a virtual DOM, reconciliation, functional rendering or a React-style application architecture.

Do not convert object-oriented x4 code to JSX merely because JSX is available.

Do not avoid JSX when it clearly improves readability.

The runtime model remains the same in both cases.

---

## 7. State usage

State is mutable.

Prefer direct, readable mutations:

```ts id="8qpf2j"
state.selectedDeviceId = device.id;
state.connected = true;
```

Do not introduce reducers, immutable update helpers or action objects merely to modify State.

Watch State when code genuinely needs to react to state changes.

Keep observation simple.

Do not create elaborate nested watcher abstractions merely to avoid observing a root State.

State answers:

> What is the current application state?

It should not become an event bus.

---

## 8. Events

Use events to report occurrences.

A child component can report that the user requested an operation, while its owner decides what the operation means.

Prefer explicit component ownership and events over introducing controllers or a command architecture.

Use typed event structures when the payload has meaningful structure.

For simple contextual information, use the existing `CoreEvent.context` mechanism when appropriate.

State and events have different roles:

```text id="f4gvwo"
State   → what is
Event   → what happened
```

Do not use State as a replacement for events.

Do not use events as a replacement for persistent application state.

---

## 9. Global messages

A global message is sent by `Application.fireGlobal( msg, params )` and received by
`component.onGlobalEvent( ev => ... )`, `ev` an `EvMessage { msg, params }`. The listener of
`onGlobalEvent` is taken off when the component leaves the page.

```ts
Application.fireGlobal( "device.updated", { id: deviceId } );

this.onGlobalEvent( ( ev ) => {
	if( ev.msg == "device.updated" ) {
		this.refresh( ev.params.id );
	}
} );
```

Use a global message for what concerns the application or a distributed system, rather than a
local component relationship.

Global messages should normally use stable application-level names, for example:

```text id="5msmgk"
device.created
device.updated
device.deleted
device.telemetry
```

For CRUD-style notifications, sending identity can be sufficient:

```ts id="wz34qs"
{ id: deviceId }
```

The receiver can obtain the authoritative object through the application's model/API.

For high-frequency realtime information such as telemetry, carrying the actual data can be appropriate.

Do not force every global message into the same payload strategy.

Most importantly:

> A global message represents the message, not its transport.

A view should normally not contain WebSocket-specific logic.

Whether a message is local, server/client or client/client should not change the view architecture.

---

## 10. Application models and server access

x4 does not require dependency injection, repositories or controllers.

Normal TypeScript modules and singletons are acceptable.

For example:

```ts id="fdjmdv"
class DeviceModel {
    // application-specific server operations
}

export const deviceModel = new DeviceModel();
```

A model may encapsulate server access directly.

Views should never call `fetch`.

All server access goes through model classes deriving from one base class that owns the single `fetch` call (timeout, network failure, HTTP status, expired session, fetch mask).

Create one model per functional domain. It normally corresponds to one URL root.

Keep responsibilities simple:

```text id="t39sbp"
Model       obtains or modifies domain data
State       represents current application state
Component   presents that state
Events      communicate local occurrences
Global msg  communicates application-wide occurrences (Application.fireGlobal)
```

Do not add additional layers unless they solve an actual problem.

---

## 11. Lists and trees

`ListItem.data` can contain the corresponding business object.

When the object naturally belongs to the item, prefer:

```ts id="esvskx"
{
    id: device.id,
    text: device.name,
    data: device
}
```

over creating an additional `id -> object` map without need.

Remember that selection semantics can differ between components.

Do not assume `Treeview`, `Listbox`, `Gridview` and `Spreadsheet` return the same kind of selection.

Check the current API.

---

## 12. Gridview and DataStore

`Gridview` is backed by a `DataStore`.

Use the DataStore/DataView model for grid data rather than turning general application State into a tabular store.

A `GridColumn` has its own exact contract.

Do not guess column properties, renderer signatures or selection types.

Check `aicontext.md` or the current source before generating Gridview code.

`DataStore` is a specialized tool, not a mandatory application architecture.

For very large remote datasets, do not assume loading the complete dataset into a local DataStore is appropriate.

---

## 13. Forms

Use `Form` as a form container and field discovery/validation mechanism.

Do not build a second binding framework around it by default.

`TextEdit` is useful for normal labelled fields.

Use raw `Input` when the lower-level control is what is actually needed.

Keep server/domain models separate from form presentation.

---

## 14. Dialogs

Prefer composition over subclassing `Dialog` when composition is sufficient.

For normal forms, build a `Dialog` containing a `Form` and the appropriate controls.

Use the actual Dialog and Button APIs documented by x4.

Do not invent generic modal APIs learned from other frameworks.

When asynchronous validation or saving must decide whether a dialog closes, check the exact behavior of `show`, `showAsync` and `btnclick` before choosing the implementation.

---

## 15. Long operations

Before inventing a task/progress abstraction, check existing x4 components.

For operations requiring progress text, percentage and error reporting, `ProgressionBox` already provides application-level UI for that purpose.

Use native `Promise` and `async` mechanisms for asynchronous execution unless another abstraction is genuinely required.

---

## 16. Timers and cleanup

`CoreElement` already provides named timers.

Use the exact timer API:

```ts id="paz1yj"
this.setTimeout("refresh", 500, () => {
    // ...
});

this.clearTimeout("refresh");
```

and similarly for named intervals.

Do not invent APIs such as `setTimer`.

Starting a timer with an existing name replaces the previous timer of that name.

Use the lifecycle and cleanup facilities already provided by `CoreElement` and `Component`.

---

## 17. Lifecycle

Component removal participates in the x4 lifecycle and cleanup system.

Do not assume that removing and later reinserting a component is equivalent to hiding and showing it.

For temporary visibility changes, use the component visibility mechanisms.

Use the existing lifecycle rather than manually reproducing cleanup behavior in application code.

---

## 18. CSS and themes

x4 components use CSS and CSS variables extensively.

Use the existing CSS/theming mechanisms.

Do not introduce a JavaScript theme abstraction simply to mirror CSS variables.

Presentation belongs in CSS when CSS already solves the problem.

CSS styles a component; it never removes behaviour.

Do not hide a control a component creates: configure the component through its props (for example `closable: false`).

If the props cannot express it, say so instead of working around it.

A theme is a class on `<html>`. `Application.setTheme( name )` puts `x4theme-<name>` there and
takes off the one before; `Application.setTheme( "" )` goes back to the light theme, the default;
`Application.getTheme( )` gives the name. x4 has one theme: `"dark"`, like Dark Modern of VS Code.

An application writes its own theme in its CSS, under `html.x4theme-<name>`, the way
`themes.scss` writes the dark one:

- the colour scale, `--color-primary-a0` (the background) to `--color-primary-a100` (the text).
  The greys of x4 (backgrounds, texts, borders) are mixes of `a0` and `a100`: a scale whose
  `a0` is dark and `a100` light gives them dark too;
- the global variables the scale does not give, when the theme wants other values:
  `--background-*`, `--text-*`, `--border*`, `--disabled-*`, `--accent-*`, `--icon-color*`,
  `--alert-*`, `--warning-*`, `--success-*`;
- `color-scheme: dark` for a dark theme: the native parts (select, scroll bars, spinners).

The variables of a component (`--listbox-*`, `--dialog-*`…, listed in the `@cssvar` of its
class) point to the global ones: the theme changes them all at once. Set one only when that
component must differ from the rest; do not recolour components one by one.

```css
html.x4theme-pink {
	--color-primary-a0: #fff5f8;
	/* … a5 to a90 … */
	--color-primary-a100: #3a1020;
}
```

```ts
Application.setTheme( "pink" );
```

---

## 19. Browser and TypeScript capabilities

Do not wrap native capabilities merely for architectural symmetry.

Examples include:

- TypeScript modules
- JavaScript objects and classes
- Promise
- async/await
- CSS
- browser APIs
- standard language mechanisms

An x4 abstraction is useful when it adds concrete application value, not simply because an abstraction layer could exist.

This does not mean application code should bypass x4 Components to manipulate DOM directly.

For UI, use the x4 Component API in normal application code.

---

## 20. Source inspection

The npm package distributes the x4 TypeScript sources.

When an API is unclear:

1. check `aicontext.md`;
2. inspect the installed x4 TypeScript source;
3. only then generate code.

The installed source can normally be found under the `x4js` package in `node_modules`.

Never infer an x4 API from React, Vue, Angular or another framework.

Never invent a plausible-looking x4 method.

Exact source code is preferable to guessing.

---

## 21. AI error classification

When generated x4 code is wrong, determine why before proposing framework changes.

There are three main possibilities:

1. documentation was insufficient;
2. the x4 API was ambiguous;
3. the AI made an error despite sufficient information.

Do not modify x4 architecture merely to accommodate habits learned from other frameworks.

Improve documentation when documentation is the actual problem.

Improve an API when the API itself is genuinely unclear.

Otherwise fix the generated code.

---

## 22. What good x4 code should look like

Good x4 application code should generally be:

- ordinary TypeScript
- explicit
- easy to follow
- directly connected to the application's domain
- light on framework ceremony
- unsurprising when read without specialized tooling

A typical application relationship may look like:

```text id="9sj16n"
Domain data
    ↓
Model
    ↓
State
    ↓
Components
```

Interactions remain similarly direct:

```text id="v1k1uv"
User interaction
       ↓
Component event
       ↓
Application operation
       ↓
State change / global message
       ↓
Existing Components update
```

These diagrams are guidelines, not mandatory layers.

Do not introduce an object merely to fill one of the boxes.

The goal is not to use every x4 feature.

The goal is to build the application with the smallest set of mechanisms that keeps the code clear.

---

## 23. Translations

x4 starts in French.

Application texts are declared with `addTranslation` for each language.

Select the language before any component is built, since a component reads its texts at construction.

Call `selectLanguage` after `addTranslation`:

```ts
addTranslation("fr", { /* ... */ });
addTranslation("en", { /* ... */ });

selectLanguage("en");

// only now build the application components
```

Type each additional language after the first one, so the compiler reports a missing text:

```ts
const app_fr = { app: { open: "Ouvrir", close: "Fermer" } };
const app_en: typeof app_fr = { app: { open: "Open", close: "Close" } };
```

`_tr` is typed with the texts of x4 only: `_tr.app.open` does not compile. Give the
application its own typed view of `_tr`, once, from its first language:

```ts
export const tx = _tr as typeof _tr & typeof app_fr;

new Button( { label: tx.app.open } );
```

---

## Final rule

When generating x4 code:

> Prefer the simplest valid x4 solution that can be understood by reading the TypeScript.

If the solution requires several new architectural concepts to solve a simple application problem, reconsider it.

If the exact x4 API is uncertain, check the documentation or source instead of guessing.