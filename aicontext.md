# x4js — AI Context

> Regenerated from the TypeDoc API documentation of the repository https://github.com/rlibre/x4 (commit `70fd5c0`).
> This file is a compact API reference intended for AI assistants. Signatures are exact; prose is condensed.

---

## Overview

x4js is a TypeScript framework for Web or Desktop applications. Single entry point:

```ts
import { ... } from 'x4js'   // src/x4.ts
```

**Active repository**: https://github.com/rlibre/x4
**Archived repository**: https://github.com/rlibre/x4js (read-only since March 2026)
**License**: MIT
**Quick start**: `npx x4js create demo` (list the templates with `npx x4js templates`)
**Claude Code plugin**: `claude plugin marketplace add rlibre/x4` then `claude plugin install x4js@rlibre` (skill that reads these files from the project)

---

## Class hierarchy

```
CoreElement<E>                 named timers + event surface (no DOM)
  ├── Component<P,E>           base DOM component
  │     ├── Box<P,E>
  │     │     ├── HBox / VBox → HSplitBox / VSplitBox
  │     │     ├── StackBox → AssistBox
  │     │     ├── GridBox / MasonryBox
  │     │     ├── Form
  │     │     ├── Popup → Dialog → MessageBox / InputBox / PromptBox / ProgressionBox
  │     │     │        → Menu, DropdownList, Notification
  │     │     ├── BtnGroup, Tabs, Video, Saturation
  │     ├── Button, Input, Icon, Label, SimpleText, Checkbox, Radio, Link, SimpleTextArea
  │     ├── Listbox, Gridview, Treeview, Select, Combobox, Slider, Knob, Gauge
  │     ├── Progress, TickLine, Timeline, Canvas, Image, Spreadsheet, MonacoEditor
  │     ├── Gantt, Planner, MapView (each one from its entry: x4js/gantt, x4js/planner, x4js/mapview)
  │     ├── Canvas → Bargraph
  │     ├── SvgComponent → Chart
  │     ├── CSizer → HSizer / VSizer
  │     ├── FileDialog, ScrollView, Viewport, DockingView, Carousel, Flex, Space
  │     ├── HBox-based: ColorInput, Rating, Switch, Tag, Keyboard, MenuBar, TextEdit → AutoComplete, Breadcrumbs
  │     └── VBox-based: Calendar, ColorPicker, FileDrop, Panel, PropertyGrid, TextArea, SettingsView, SettingItem
  └── Application<E>           singleton, no DOM of its own

EventSource<E>                 standalone event registry
  ├── DataStore<T>
  ├── Router
  └── StateManager<T>

CoreElement-based (non-DOM): DataProxy, DataView, Store
Standalone: Rect, Timer, Color, DataModel, Shortcuts, Stylesheet (deprecated: CSS variables), ComputedStyle,
            SvgBuilder, X4PDFBuilder, x4_react, CMover, UnsafeHtml (extends String)
```

---

## `CoreElement<E extends EventMap>`

Base class without DOM. Named timers + event surface. (`src/core/core_element.ts`)

```ts
// Timers (named — starting a timer with an existing name stops the previous one)
setTimeout(name: string, ms: number, callback: () => void): void
clearTimeout(name: string): void
setInterval(name: string, ms: number, callback: () => void): void
clearInterval(name: string): void
clearTimeouts(): void   // stops ALL timers of the instance

// Events
on<K extends keyof E>(name: K, listener: (ev: E[K]) => void): { off(): void }
off<K extends keyof E>(name: K, listener: (ev: E[K]) => void): void
fire<K extends keyof E>(name: K, ev: E[K]): void
```

`on()` returns `{ off() }` for easy unsubscription.

---

## `EventSource<E extends EventMap>`

Standalone reusable event registry, used by `DataStore`, `Router`. (`src/core/core_events.ts`)

```ts
new EventSource<E>(source?: unknown)
addListener<K>(name: K, callback: (ev: E[K]) => void, capturing?: boolean): () => void
removeListener<K>(name: K, callback: (ev: E[K]) => void): void
fire<K>(name: K, ev: E[K]): void
```

- `capturing = true` inserts at the head of the listener list.
- `fire()` automatically injects `source`, `type`, `stopPropagation()`, `preventDefault()` when absent.
- A listener that throws: `fire()` sends its error to `console.error`, calls the next listeners, and returns
  normally; the one that fires never gets the error of a listener. (An `async` listener rejects its own promise.)

### `CoreEvent`

```ts
interface CoreEvent {
  readonly type?: string
  readonly source?: CoreElement
  readonly context?: any
  propagationStopped?: boolean
  defaultPrevented?: boolean
  stopPropagation?(): void
  preventDefault?(): void
}
```

### `EventMap`

Empty interface to extend in order to type events.

```ts
interface MyEvents extends EventMap {
  loaded: { ok: boolean }
  tick: number
}
```

---

## `Component<P extends ComponentProps, E extends ComponentEvents>`

Base DOM component. Creates an `HTMLElement`, generates CSS classes from the class hierarchy. (`src/core/component.ts`)

### `ComponentProps`

```ts
interface ComponentProps {
  tag?: string                                       // HTML tag (default "div")
  ns?: string                                        // SVG/MathML namespace
  cls?: string                                       // extra CSS classes
  id?: string
  style?: StyleProps                                 // numbers get "px" except unitless
  attrs?: Record<string, string | number | boolean>
  content?: ComponentContent
  dom_events?: GlobalDOMEvents
  width?: string | number
  height?: string | number
  flex?: number | boolean                            // true → "x4flex"; number → flex-grow
  disabled?: boolean                                 // disabled from its construction
  hidden?: boolean
  tooltip?: string                                   // shown as html: escape a text from a user (see initTooltips)
  existingDOM?: HTMLElement                          // wrap an existing DOM node
}

type ComponentContent =
  Component | Component[] | string | string[] | UnsafeHtml | UnsafeHtml[] | number | boolean
```

### Properties

```ts
readonly dom: Element
readonly props: P
protected readonly clsprefix: string   // deprecated: always undefined, to be removed
```

### CSS classes

```ts
hasClass(cls: string): boolean
addClass(cls: string): void            // space-separated allowed
removeClass(cls: string): void         // "*" clears all
removeClassEx(re: RegExp): void
toggleClass(cls: string): void
setClass(cls: string, set?: boolean): this
```

A component gets one class for each class of its chain: its name in lower case, after the prefix that class
declares itself with `static classPrefix` (not the one of its parent), then `x4`. Every component of x4 declares
`static classPrefix = "x4"` (a Button: `x4button x4`); a class of the application declares its own, or none.

```ts
class Avatar extends Image { static classPrefix = "my"; }     // classes: myavatar x4image x4
class Badge extends Label { }                                  // classes: badge x4label x4
```

### HTML attributes & ARIA

```ts
setAttributes(attrs: Record<string, string|number|boolean>): this
setAttribute(name: string, value: string|number|boolean): void  // null/undefined → removeAttribute; false → removeAttribute (boolean
                                                                // attributes), but "false" for draggable, spellcheck, contenteditable, aria-*
getAttribute(name: string): string
getData(name: string): string          // reads data-<name>
getIntData(name: string): number
setData(name: string, value: string): void
setAria(name: keyof AriaAttributes, value: string|number|boolean): this
```

### Internal data (non-DOM)

```ts
setInternalData<T>(name: string|symbol, value: T): this
getInternalData<T>(name: string|symbol): T
```

### Styles

```ts
setStyle(style: StyleProps): this  // numbers auto-suffixed "px" except unitless
setStyleValue<K>(name: K, value): this
getStyleValue<K>(name: K): CSSStyleDeclaration[K]
setWidth(w: number|string): void
setHeight(h: number|string): void
setStyleVariable(name: string, value: string): void  // CSS custom property
getStyleVariable(name: string): string
getComputedStyle(): CSSStyleDeclaration
```

### DOM events / content / tree

```ts
addDOMEvent<K extends keyof GlobalDOMEvents>(name: K, listener, prepend?: boolean): void   // prepend is not used: the listener comes after the others
setDOMEvents(events: GlobalDOMEvents): void

setContent(content: ComponentContent): void
appendContent(content: ComponentContent): void
prependContent(content: ComponentContent): void
clearContent(): void
removeChild(child: Component): void

query<T extends Component>(selector: string): T   // the component of the first element that matches; null: none matches,
                                                  // undefined: that element has no component
queryAll(selector: string): Component[]           // an element with no component is wrapped in a Component
firstChild<T>(): T;  lastChild<T>(): T
nextElement<T>(): T; prevElement<T>(): T
parentElement<T>(cls?: Constructor<T>): T   // cls: the first ancestor of that class, null if none; without cls: the component
                                            // of the parent element only (undefined when it has none), no search up
closest<T>(selector: string): T             // this one or an ancestor whose element matches the css selector; null if none
contains(other: Component | Node): boolean  // other (a node, or the element of a component) is the element of this one or inside it
childCount(): number
enumChildComponents(recursive: boolean): Component[]
enumChildNodes(recursive: boolean): Node[]
visitChildren(cb: (el: Component) => boolean): void
static parentElement<T>(dom: Node, cls?: Constructor<T>): T   // starts at the parent of dom, not at dom:
                                                               // test componentFromDOM(dom) first for the component of dom itself
static closest<T>(dom: Element, selector: string): T           // starts at dom itself: in a click handler,
                                                               // Component.closest(ev.target as Element, '.item')
```

### Visibility / state / focus / geometry

```ts
show(vis?: boolean): this              // toggles "x4hidden" class (not display:none)
hide(): this
enable(ena?: boolean): this            // sets or removes "disabled" and "inert" on the component
disable(): this
isDisabled(): string | null
isVisible(): boolean
focus(): this
hasFocus(): boolean
getBoundingRect(): Rect
scrollIntoView(arg?: boolean | ScrollIntoViewOptions): void
setCapture(pointerId: number): void;  releaseCapture(pointerId: number): void
  // a captured drag ends on pointerup and on pointercancel alike: the browser cancels a pointer
  // (a touch taken by a gesture...) without a pointerup, and releases the capture itself
animate(keyframes: Keyframe[], duration: number): void
onGlobalEvent(cb: (ev: EvMessage) => void): void   // auto-removed on DOM removal
queryInterface<T>(name: string): T     // "form-element" → IFormElement; "tab-handler" → ITabHandler
addShortcut(keys: string | string[], callback: (ev: KeyboardEvent) => void, options?: ShortcutOptions): this   // see Shortcuts
```

### Exported helpers

```ts
componentFromDOM<T extends Component>(node: Element): T
wrapDOM(el: HTMLElement): Component
makeUniqueComponentId(): string         // "x4-<n>"
```

### Component events (`component.ts`)

```ts
interface EvClick extends ComponentEvent { repeat?: number }
interface EvChange extends ComponentEvent { readonly value: any }
interface EvFocus extends ComponentEvent { readonly focus_out: boolean }
interface EvSelectionChange extends ComponentEvent { readonly selection: (number|string|any)[]; readonly empty: boolean }
interface EvContextMenu extends ComponentEvent { uievent: MouseEvent }
interface EvDrag extends ComponentEvent { element: unknown; data: any }
interface EvError extends ComponentEvent { code: number; message: string }
interface EvDblClick extends ComponentEvent {}
interface EvBtnClick extends CoreEvent { button: string }

// Spacers
class Flex extends Component    // new Flex(), no argument; CSS "x4flex"
class Space extends Component   // new Space(width?: number|string, cls?: string)
```

---

## `Application<E extends ApplicationEvents>`

Singleton. Extends `CoreElement` (no DOM of its own). (`src/core/core_application.ts`)

```ts
interface AppProps { mountPoint?: string }   // CSS selector, default "body"

constructor(props?: AppProps)                // auto-mounts the mainview on page load
setMainView(view: Component): void           // once, in the constructor of the app: each call sets up the keyboard (Tab, shortcuts) again
getMainView(): Component
static instance<P extends Application>(): P
setEnv(name: string, value: any): void
getEnv(name: string, def_value?: any): any
static fireGlobal(msg: string, params?: any): void
static setTheme(name: string): void         // the class x4theme-<name> on <html>: "" the light theme (default, no class),
                                            // "dark" the dark theme of x4, another name a theme of the application
static getTheme(): string                   // "" for the light theme, "dark", or the name given to setTheme
static setLocale(locale: string, currency?: string): void   // forces the locale of the formats (formatNumber, formatMoney,
                                            // formatDate, formatDateTime) over the one of the language; null: the language's
                                            // again. currency: "EUR" by default, kept when not given
static getLocale(): string                  // the forced one, else _tr.global.locale ("fr-FR" for fr, "en-US" for en)
static getCurrency(): string
focusNext(next: boolean): boolean
addShortcut(keys: string | string[], callback: (ev: KeyboardEvent) => void, options?: ShortcutOptions): void   // see Shortcuts
setupSocketMessaging(path?: string, looseCallback?: () => void): void   // path: "host:port/path" without protocol (ws, wss on
                                                                       // https); none: the host and port of the page, /ws
getStorage(name: string): string
setStorage(name: string, value: string|number): void
getStorageJSON(name: string): any         // null when the key is missing, undefined when it is not JSON
setStorageJSON(name: string, value: any): void
readonly static process: { getMaxTouchPoints(): number }
```

---

## Layout containers (`boxes`)

```ts
// Box: generic (x4box) | HBox: horizontal flex (x4hbox) | VBox: vertical flex (x4vbox)
class Box<P, E> extends Component<P, E>
class HBox<P, E> extends Box<P, E>
class VBox<P, E> extends Box<P, E>
interface BoxProps extends ComponentProps { tag?: string }
```

A Box is a `<div>` (another element with `tag`). Disabled (`disable()`, the prop `disabled`), its content is inert
(no click, no focus, no input) and faded by `--box-disabled-opacity` (0.5); a disabled Box in it is not faded twice.

### `Box.refs` — typed directory of the children to reach again later

Only a `Box` has `refs`: a class derived from `Component` (not from `Box`) has none, and `this.refs.x = ...` there
compiles with a `declare refs` but throws a `TypeError` at run time.

`Box` owns a `protected refs: Record<string, Component>`. Declare its shape in the subclass, then assign each child
to `refs` while building the content: the assignment evaluates to the component, so it is written inline in the
content array. Do not keep such children in separate private fields, and do not use `refs.x` for a child that was
not assigned.

```ts
class Panel extends VBox {
  declare protected refs: { title: Label; save: Button }

  constructor(props: BoxProps) {
    super(props)
    this.setContent([
      this.refs.title = new Label({ text: "" }),
      this.refs.save = new Button({ label: "Save", click: () => this.save() }),
    ])
  }

  setTitle(text: string) { this.refs.title.setText(text) }
}
```

In JSX, the same directory is filled with `ref={[owner, "name"]}` (the owner must be a `Box`).

### `StackBox` — one page visible at a time (lazily created)

```ts
interface StackBoxProps extends Omit<ComponentProps,"content"> {
  default: string
  items: StackItem[]                       // { name, content: Component | (() => Component), title? }
  pageChange?: EventCallback<EvSelectionChange>
}
class StackBox extends Box {
  select(name: string): Component
  addItem(item: StackItem): void
  removeItem(name: string): void
  getPage(name: string): Component | ContentBuilder
  getPageCount(): number
  enumPageNames(): string[]
  getItem(name: string): StackItem
  getCurPage(): string
}
```

### `AssistBox` — sequential navigation (wizard)

```ts
class AssistBox extends StackBox {
  selectNextPage(nxt?: boolean): void      // true=next, false=previous
  isFirstPage(): boolean
  isLastPage(): boolean
}
// one page shown, no animation nor commands: for slides that move (arrows, dots, swipe, autoplay), Carousel
```

### `Carousel` — slides that move: arrows, dots, swipe, autoplay

```ts
interface CarouselImage {                  // a slide that is an image: loaded when it comes near the view
  src: string; alt?: string
  caption?: string | UnsafeHtml            // over the bottom of the image
  fit?: "cover" | "contain"                // cover by default
}
type CarouselItem = Component | CarouselImage

interface CarouselProps extends Omit<ComponentProps, "content"> {
  items?: CarouselItem[]
  perView?: number                         // slides seen side by side, 1 by default; a move goes one slide further
  index?: number                           // the first slide seen at the start, 0 by default
  loop?: boolean                           // after the last, the first (and before the first, the last)
  autoplay?: number                        // ms between two slides; it loops; paused under the pointer, with the focus in it,
                                           // during a swipe, or while the page is hidden
  arrows?: boolean; dots?: boolean         // true by default; none of them when all the slides are seen
  change?: EventCallback<EvChange>         // value: the index; the user (arrows, dots, swipe, keys) or the autoplay, not the code
}
class Carousel extends Component {
  setItems(items: CarouselItem[], index?: number): void
  select(index: number): void              // no change event; beyond the ends: the end
  next(): void; prev(): void               // no change event; they loop when loop (or autoplay)
  getIndex(): number; getCount(): number
}
// Its height is given (height, flex): the slides fill it. Without loop, an arrow is hidden at its end.
// Swipe: the finger or the mouse; a fifth of a slide goes to the next, a long swipe further; across, the page scrolls;
//   a swipe is not a click on what is in the slide. Keys: ← → Home End.
// The slides out of the view are inert (Tab does not go in them). Disabled: faded as a Box, its images grey.
// The texts for screen readers: _tr.global.carousel. The autoplay timer stops when it leaves the page.
// CSS vars: --carousel-gap --carousel-duration --carousel-arrow-background --carousel-arrow-color --carousel-dot
//           --carousel-dot-active --carousel-radius --carousel-caption-color --carousel-caption-background
//           --carousel-disabled-filter
```

```ts
new Carousel({
  height: 300, autoplay: 5000,
  items: photos.map(p => ({ src: p.url, alt: p.title, caption: p.title })),
  change: ev => this.showInfo(photos[ev.value]),
})
new Carousel({ height: 180, perView: 3, items: products.map(p => new ProductCard({ product: p })) })
```

### `GridBox`

```ts
interface GridBoxProps extends Omit<BoxProps,"content"> {
  rows?: string | number | string[]
  columns?: string | number | string[]
  items?: { row: number; col: number; item: Component }[]
}
class GridBox extends Box {
  setRows(r); setCols(r); setRowCount(n); setColCount(n)
  setTemplate(t: string[]): void
  setItems(items): void
}
```

### `MasonryBox` — Pinterest-like layout

```ts
class MasonryBox extends Box {
  setItems(items: Component[]): void
  resizeAllItems(): void
  resizeItem(item: Component): void
}
```

---

## `DockingView` — panels the user arranges by dragging their title

Not a `Box`. Two kinds of panels, which never mix: **tools**, docked in a band on the left or on the right
(one above the other, side by side, or as tabs) and which can float; **contents**, what is worked on
(as the editors of an IDE), which share the room between the bands, split or as tabs.

```ts
interface DockPanel {
  id: string
  title?: string                           // shown in its tab; the id when missing
  content: Component
  kind?: 'tool' | 'content'                // default 'tool'
  closable?: boolean                       // for this panel, instead of the view's
  floating?: boolean                       // idem; a content never floats
  sides?: DockSide[]                       // a tool: the bands it may be docked in, instead of the view's
}
interface DockingViewProps extends ComponentProps {
  panels: DockPanel[]
  layout: DockLayout                       // where the panels are at first
  floating?: boolean                       // tools can float above the rest
  closable?: boolean                       // tools have a button that hides them
  sides?: DockSide[]                       // the bands tools may be docked in; left and right when missing
  persist?: string                         // a name: the layout is remembered under it (application storage)
  layoutChange?: EventCallback<ComponentEvent>
}
class DockingView extends Component {
  getState(): DockLayout                   // plain data, to save
  setState(layout: unknown): void          // a saved layout; a panel it lacks is added: a content as a tab of the first
                                           // contents, a tool at the end of its band of props.layout (or floating as there);
                                           // hidden when props.layout hides it
  resetLayout(): void                      // back to props.layout
  showPanel(id: string, show?: boolean): void
  isPanelVisible(id: string): boolean
}

interface DockLayout {
  left: DockBand; right: DockBand          // the tools, on the sides
  top?: DockBand; bottom?: DockBand        // the tools above and under the contents, between left and right
  content: DockNode                        // the contents; null when there is none
  floats: DockFloat[]                      // floating tools: { panel, x, y, w, h }
  hidden: string[]                         // ids of the closed panels
}
interface DockBand { size: number; root: DockNode }            // size: width in px (height for top/bottom); root: null when empty
type DockSide = 'left' | 'right' | 'top' | 'bottom'
type DockNode  = DockStack | DockSplit
interface DockStack { type: 'stack'; size: number; panels: string[]; active: string }    // one tab per panel
interface DockSplit { type: 'split'; dir: 'row' | 'column'; size: number; children: DockNode[] }
// size of a node: its share of its split (0 = an equal share)
```

```ts
const view = new DockingView({
  flex: true,
  floating: true,
  closable: true,
  persist: 'myapp.layout',
  panels: [
    { id: 'tools', title: 'Tools', content: tools },
    { id: 'props', title: 'Properties', content: props },
    { id: 'page', kind: 'content', content: editor },
  ],
  layout: {
    left:  { size: 180, root: { type: 'stack', size: 0, panels: ['tools'], active: 'tools' } },
    right: { size: 260, root: { type: 'stack', size: 0, panels: ['props'], active: 'props' } },
    content: { type: 'stack', size: 0, panels: ['page'], active: 'page' },
    floats: [],
    hidden: [],
  },
})
```

- A closed panel is hidden, not removed: `showPanel(id)` brings it back where it was. Offer it in a menu.
- Tools only go in the bands or in `floats`; contents only in `content`. A panel missing from the layout is added where its kind goes.
- A tool goes in `left` or `right` only, unless `sides` says otherwise (on the view, or on one panel): `sides: ['bottom']` for what is wide and low (a log, a list of results). It is never offered a place in a band it may not be in.
- A content alone has no title bar; with several contents, each stack has tabs.
- What a panel shows is built once (`content`) and moved as the layout changes: never rebuild it.
- CSS variables: `--dock-line`, `--dock-accent`, `--dock-title-background`, `--dock-title-background-hover`, `--dock-title-color`, `--dock-title-color-active`, `--dock-float-background`, `--dock-float-shadow`.

---

## Display components

### `Label`

```ts
interface LabelProps extends ComponentProps {
  text?: string | UnsafeHtml
  icon?: string
  labelFor?: string
  align?: "left" | "center" | "right"
}
class Label extends Component { setText(text: string|UnsafeHtml): void; setIcon(icon: string): void }
```

### `SimpleText`

```ts
interface SimpleTextProps extends ComponentProps {
  text: string | UnsafeHtml                // required
  align?: "left" | "center" | "right"
}
class SimpleText extends Component { setText(text: string|UnsafeHtml): void }
```

### `Link`

```ts
interface LinkProps extends ComponentProps {
  href: string                             // required
  text?: string | UnsafeHtml
  icon?: string
  align?: "left" | "center" | "right"
  click?: EventCallback<EvClick>           // ev.context = href; the link is followed unless ev.preventDefault()
  // content: the link is its content (no label: text, icon, align are not used)
}
interface LinkEvents extends ComponentEvents { click: EvClick }
class Link extends Component { setText(text: string|UnsafeHtml): void }   // the text of its label: the icon stays
```

### `Icon`

```ts
interface IconProps extends ComponentProps { iconId?: string }
class Icon extends Component { setIcon(iconId: string): void }
// iconId resolution: "var:name" or "var:--name" → the variable --name set on <html> by the code
//     (document.documentElement.style.setProperty("--name", svg); not one of a stylesheet) | "data:image/svg+xml,<svg..." → inline
//   | "<svg..." → raw inline | "*.svg" → async load + cache | else → <img src>
export const svgLoader: SvgLoader          // shared SVG cache: load(url): Promise<string>; a file not found rejects, and is not asked again
```

### `Image`

```ts
interface ImageProps extends ComponentProps {
  src: string                              // required
  alt?: string
  fit?: "fill" | "contain" | "cover" | "scale-down"
  position?: string
  lazy?: boolean                           // true: loaded when it nears the view (loading="lazy")
  candrop?: boolean                        // accept drag&drop of a file
  accept?: string
  draggable?: boolean
  change?: EventCallback<EvDropChange>
  clear?: EventCallback<CoreEvent>
}
class Image extends Component {
  setImage(src: string): void
  setBase64(mime: string, base64: string): void
  clear(): void
}
```

### `Tag` — a short text in a rounded frame, with an icon

```ts
interface TagProps extends ComponentProps {
  label?: string | UnsafeHtml              // the text: `label`, not `text` as in Label
  icon?: string
}
class Tag extends HBox {}                  // no method: its text and its icon are those of its props
// cls "alert": the colors of an alert
// CSS vars: --tag-background --tag-color (the text on the accent) --tag-border; --tag-icon-color is not set:
//   the icon has the color of the text, a class that changes --tag-color changes both
```

```ts
new Tag({ label: 'Draft' })
new Tag({ label: 'Late', icon: 'assets/clock.svg', cls: 'alert' })
```

### `Progress`

```ts
interface ProgressProps extends ComponentProps { value: number; min?: number /* 0 */; max?: number /* 100 */ }
// the bar is where value is between min (0%) and max (100%)
class Progress extends Component { setValue(value: number): void }
```

### `Gauge`

```ts
interface GaugeProps extends ComponentProps { min?: number /* 0 */; max?: number /* 100 */; colors?: string[] }
class Gauge extends Component {
  setRange(min: number, max: number): void
  setPos(pos: number): void
  setColorStops(colors: string[]): void
}
```

### `Bargraph` — a level meter of segments, drawn in a canvas

```ts
interface BargraphProps extends ComponentProps {
  value?: number                           // min by default
  min?: number; max?: number               // 0 and 100 by default
  vertical?: boolean                       // the segments go up from the bottom; else from the left
  segments?: number                        // 20 by default
  colors?: string[]                        // from min to max, as Gauge (linearColorStops: green to red); one: a plain bar;
                                           // none: the accent, pale to full (--bargraph-color-start, -end)
  overshoot?: number                       // the segments from this value have the alert color; the colors go under it
  animated?: boolean                       // up quickly, down slowly, in a few frames; false: at once (true by default)
  peak?: boolean                           // the highest segment reached stays lit a second, then falls
}
class Bargraph extends Canvas {
  setValue(v: number): void                // drawn at the next frame: call it as often as needed (60 times a second)
  getValue(): number
  setMin(min: number): void; setMax(max: number): void
  setColorStops(colors: string[]): void; setOvershoot(overshoot: number): void   // undefined: no overshoot
  refresh(): void                          // read the css variables again and draw
}
// For performance: one canvas, one requestAnimationFrame loop for all the bargraphs (stopped while none moves),
//   a drawing only when a segment changes. 200 x 12 by default (12 x 200 vertical): width / height.
// The colors are read from the css when it draws first, and again when the theme changed (compared at each
//   drawing), on enable / disable, setColorStops, setOvershoot; a bargraph that does not move keeps its colors
//   until then: refresh() after a change of the theme or of the variables.
// An unlit segment: its color at --bargraph-off-mix (15%) in --bargraph-off. Disabled: the lit ones in the disabled color.
// CSS vars: --bargraph-color-start --bargraph-color-end --bargraph-overshoot --bargraph-off --bargraph-off-mix --bargraph-gap
```

```ts
const meters = channels.map( ( ) => new Bargraph( { vertical: true, overshoot: 85, peak: true } ) )
audio.onLevels( levels => levels.forEach( ( v, i ) => meters[i].setValue( v ) ) )
```

### `Rating`

```ts
interface RatingProps extends ComponentProps {
  value?: number; steps?: number; icon?: string; name?: string   // value: the count of stars lit (0 to steps), the star of the value clicked again gives 0; steps: 5 by default; name: for a Form, which reads a number
  change?: EventCallback<EvChange>
}
class Rating extends HBox {
  getValue(): number; setValue(v: number): void     // the value rounded and kept from 0 to steps (42 gives steps, NaN gives 0), the props as setValue
  setSteps(n: number): void; setShape(icon: string): void   // steps rounded, at least 1, 5 when not finite; the value kept, at most the new count
}
```

### `Timeline` — events on a line, each with its icon in a round mark

```ts
interface TimelineItem {
  icon?: string                            // in the round mark
  title: string | UnsafeHtml               // in bold
  text?: string | UnsafeHtml               // the sentence under it, in grey
  date?: Date                              // written relative to now, in the locale: "il y a 2 heures", "yesterday"; none: no time shown
  done?: boolean                           // the mark in the accent; else a grey mark
}
interface TimelineProps extends ComponentProps {
  items?: TimelineItem[]
  vertical?: boolean                       // true by default; false: the events side by side
  renderer?: (item: TimelineItem) => Component   // what is beside the mark (the mark and the line stay)
  click?: EventCallback<EvClick>           // a click anywhere in an event: ev.context is its TimelineItem
}
interface TimelineEvents extends ComponentEvents { click: EvClick }
class Timeline extends Component<TimelineProps, TimelineEvents> {
  setItems(items: TimelineItem[]): void    // the relative times are written here, not updated after
}
// the line to the next mark: in the accent when the next event is done, dashed after an event not done
// CSS vars: --timeline-done-color --timeline-done-icon-color --timeline-todo-color --timeline-todo-icon-color
//           --timeline-title-color --timeline-text-color --timeline-time-color
```

```ts
new Timeline({
  items: [
    { icon: branch, title: 'New branch', text: 'fix-notifications, from master', date: created, done: true },
    { icon: review, title: 'Code review', text: 'Waiting for a reviewer' },
  ],
  click: ev => this.openStep(ev.context as TimelineItem),
})
```

### `MapView` — a map of tiles (openstreetmap), with markers and zones (`x4js/mapview`)

```ts
import { MapView, LatLng, MapMarker } from "x4js/mapview"   // not in x4js
interface LatLng { lat: number; lng: number }
interface MapMarker extends LatLng { title?: string; icon?: string /* a pin by default */; data?: any }
type MapShape =                            // zones, under the markers
    { type: "polygon"; points: LatLng[] }
  | { type: "circle"; center: LatLng; radius: number /* meters */ }
  | { type: "line"; points: LatLng[] }
  // all: title?: string; color?: string (else --chart-color-1..8 in turn); width?: number (px: 4 a line, 2 a border); data?: any

interface MapViewProps extends Omit<ComponentProps, "content"> {
  center?: LatLng; zoom?: number           // 0,0 and 2 by default; zoom: whole levels only
  minZoom?: number; maxZoom?: number       // 1 and 19 by default
  tiles?: string                           // url of a tile, {z} {x} {y}: openstreetmap by default
  attribution?: string | UnsafeHtml        // the credit of the tiles, always shown: the one of openstreetmap by default
  markers?: MapMarker[]; shapes?: MapShape[]
  move?: EventCallback<EvMapMove>          // { center, zoom }: the user moved or zoomed it (not setCenter, setZoom, fitBounds)
  click?: EventCallback<EvMapClick>        // { latlng }: a click on the map, not on a marker nor a zone
  markerClick?: EventCallback<EvMarkerClick>   // { marker }
  shapeClick?: EventCallback<EvShapeClick>     // { shape }
}
class MapView extends Component {
  getCenter(): LatLng; setCenter(center: LatLng, zoom?: number): void
  getZoom(): number; setZoom(zoom: number): void
  fitBounds(points: LatLng[], margin = 32): void   // the highest zoom where all are seen; before the map has a size: when it gets one
  setMarkers(m: MapMarker[]); addMarker(m); removeMarker(m); getMarkers(): MapMarker[]
  setShapes(s: MapShape[]); addShape(s); removeShape(s); getShapes(): MapShape[]
}
// The pointer moves it; the wheel, a double click, the buttons + and −, and the keys + and − zoom it (the point under
//   the pointer stays in place, animated); the arrows move it; two fingers pinch it. East and west, the world goes round.
// A marker or a zone takes the click from the map; a marker is over a zone. title: a tooltip shown as html (initTooltips;
//   escape a text from a user).
// openstreetmap is for a light use: an application with many users gives the tiles of a provider (tiles, attribution).
// No Leaflet: no projection other than web mercator, no fractional zoom, no clusters, no GeoJSON.
// The dark theme turns the tiles dark (--mapview-tile-filter in themes.scss).
// CSS vars: --mapview-background --mapview-marker --mapview-tile-filter --mapview-credit-background
//           --mapview-shape-opacity --mapview-shape-opacity-hover
```

```ts
new MapView({
  height: 400, center: { lat: 48.8566, lng: 2.3522 }, zoom: 13,
  markers: [ { lat: 48.8584, lng: 2.2945, title: 'Tour Eiffel' } ],
  shapes: [ { type: 'circle', center: { lat: 48.8584, lng: 2.2945 }, radius: 500 } ],
  markerClick: ev => this.showPlace(ev.marker),
})
```

---

## Input components

### `Input` — multi-type native `<input>`

```ts
type InputProps = TextInputProps | CheckboxProps | RadioProps | RangeProps
                | DateProps | NumberProps | FileProps | TimeProps

interface BaseProps extends ComponentProps {
  name?: string                            // required for Form.getValues/setValues
  autofocus?: boolean; required?: boolean; readonly?: boolean; placeholder?: string   // required, readonly: no html attribute on checkbox, radio; placeholder: text, email, password, number
  // required (isValid): a text not empty; a checkbox checked, as in a form of the browser ("I accept the terms";
  //   a yes / no left free is not required); a radio: one radio of its group checked
  focus?: EventCallback<EvFocus>; change?: EventCallback<EvChange>
}
// TextInputProps: type?: "text"|"email"|"password"; value?: string|number; maxlength?, minlength?,
//                 pattern?, spellcheck?, trim?
// NumberProps:    type: "number"; value?: string|number; min?, max?, step?   // as many decimals shown as the step, 4 at most
// RangeProps:     type: "range"; min: number; max: number; step?; value?: number
// DateProps:      type: "date"; value?: string|Date
// TimeProps:      type: "time"; value?: string
// FileProps:      type: "file"; accept: string|string[]

class Input extends Component<InputProps> {
  getValue(): string;  setValue(value: string): void   // null or undefined: an empty field
  getNumValue(defNan?: number): number
  setNumValue(value: number, ndec?: number): void   // ndec: -1=auto, -2=the decimals of step (4 at most; type number only),
                                                    // ≥0=fixed; undefined, null or NaN empty the field
  getCheck(): boolean; setCheck(ck: boolean): void   // checkbox/radio
  setReadOnly(ro: boolean): void
  selectAll(): void; select(start: number, length?: number): void
  getSelection(): { start: number; length: number }
  isValid(): boolean                        // false when required and not given: see required above
}
```

### `TextEdit` — Label + Input inline (HBox)

by default, TextEdit.getValue() result is timed

```ts
type TextEditProps = (TextInputProps | NumberProps | DateProps | TimeProps) & {
  label: string | UnsafeHtml
  labelWidth?: number; inputWidth?: number; inputId?: string
  inputGadgets?: Component[]; inputAttrs?: any
}
// style, tooltip, hidden, flex, stretch, height: on the box (label + field); dom_events: on the input,
//   set when it is made, before the handlers of Input and of the class (the keys of an AutoComplete): they run
//   first, and see the state before the class reacts (Enter before the suggestion is chosen). To run after them:
//   textEdit.getInput( ).addDOMEvent( "keydown", ... ) once the component is made
class TextEdit extends HBox {
  getValue(): string; setValue(value: string): void; getInput(): Input
}
// the class label-top (base.scss): the label above its field, smaller, darker while the field has the focus; on a
//   TextEdit / AutoComplete / Combobox / TextArea, or on a box that holds them (a Form, the main view: all the
//   application). labelWidth is not used then.
//   Vars: --label-top-color / -color-focus / -size / -gap / -gap-textarea, --label-top-suffix (":" after the label)
```

### `TextArea`, `SimpleTextArea` — native `<textarea>`, with or without a label

```ts
interface SimpleTextAreaProps extends BaseProps {   // BaseProps: see Input (name, readonly, required, placeholder, autofocus, focus, change)
  value?: string
  resize?: boolean | "none" | "vertical" | "horizontal" | "both"   // no handle by default; true = "both", false = "none"
  trim?: boolean                           // getText() trims, unless false
}
interface TextAreaProps extends SimpleTextAreaProps { label?: string }

class SimpleTextArea extends Component {    // the <textarea> alone; never smaller than one character (min-height/min-width, padding included)
  getText(): string; setText(text: string): void
  scrollToBottom(): void
  isValid(): boolean                       // false when it is required and empty
}
class TextArea extends VBox {               // a Label above a SimpleTextArea; without a height, the textarea has its 2 rows (and the height the handle gives); with one, it fills it
  getText(): string; setText(text: string): void
  scrollToBottom(): void
  isValid(): boolean
}
```

```ts
new TextArea({ label: 'Comment', name: 'comment', placeholder: 'A few words...', resize: 'vertical' })   // in a form
new SimpleTextArea({ flex: 1, placeholder: 'Your message', resize: false })                              // no label
```

- `TextArea` in a form; `SimpleTextArea` where a label has no place (a message to type, a log).
- Both are form elements: with a `name`, `Form.getValues()` and `setValues()` read and write them.
- The value is read and written with `getText()` / `setText()`, not `getValue()` / `setValue()`.
- `change` is fired at each key that is typed, with the text as `ev.value`; `focus` when the focus comes and goes (`ev.focus_out`). As for an `Input`.
- `required`: an empty text is not valid. `Form.validate()` then returns `null`, or tells its validator that the form is not valid.
### `Checkbox`

```ts
interface CheckboxProps extends ComponentProps {
  label?: string; icon?: string            // no label: the icon alone (give it a tooltip)
  checked?: boolean; value?: boolean|number|string; name?: string
  change?: EventCallback<EvChange>
}
// cls: "left" (label on the left), "button" ("button outline" rounded), "danger" (checked in red, its box or its
// button: "button danger"); without the box, the input is still reached by Tab (--checkbox-button-*, -danger-*)
// A toggle button is a Checkbox with cls "button": getCheck() tells whether it is pressed, change when it changes
//   new Checkbox( { cls: "button", icon: icon_bold, tooltip: "Bold", change: ( ev ) => this.setBold( ev.value ) } )
// its icon 24px: --checkbox-button-icon-size, set by a class of the application ( .small { --checkbox-button-icon-size: 16px } )
// in a Form: without value (or a boolean one), a boolean; with one, the value when checked, null when not
class Checkbox extends Component {
  getCheck(): boolean; setCheck(ck: boolean): void
  setLabel(text: string): void; toggle(): void
  readonly _input: Input
}
```

### `Radio`

```ts
interface RadioProps extends ComponentProps {
  label: string; icon?: string
  name: string                             // required: the radios that have the same name are one group
  value: number | string                   // required
  checked?: boolean
  change?: EventCallback<EvChange>
}
class Radio extends Component {
  getValue(): string; setCheck(ck: boolean): void
  setLabel(text: string): void
  checkValue(vname: string): void          // check the radio whose value === vname, in the group of its form (else of the page)
}
// cls: "button" (a button; "button outline" rounded), "danger" (checked in red, its round or its button: "button
// danger"). Without the round, the input is still reached by Tab.
// its icon 24px: --radio-button-icon-size, set by a class of the application ( .small { --radio-button-icon-size: 16px } )
```

### `Switch`

```ts
interface SwitchProps extends ComponentProps { label: string; checked?: boolean; value?: string; name?: string }
// with a name, a Form reads and writes it: a boolean, or with a value, the value when checked and null when not
class Switch extends HBox {}
// cls "square": the track and the thumb with corners barely rounded; "danger": the colour of an alert when on
// its input has role="switch"; its sizes follow the size of <html> (rem), rounded to whole pixels
// CSS vars: --switch-border --switch-background --switch-background-disabled --switch-checked --switch-danger --switch-thumb
```

### `Slider`

```ts
interface SliderProps extends ComponentProps {
  value: number; min: number; max: number  // required
  step?: number; vertical?: boolean
  name?: string                            // for a Form, which reads a number
  change?: EventCallback<EvChange>         // when the user moves the thumb (drag, arrows), not by the code
}
class Slider extends Component {
  getValue(): number
  setMin(min: number): void; setMax(max: number): void; setValue(v: number): void   // the value is kept between min and max, on the step
}
```

### `Knob` — a rotary button, on a range or infinite

```ts
interface KnobProps extends ComponentProps {
  value?: number                           // min by default (0 when infinite)
  min?: number; max?: number               // 0 and 100 by default; on an arc of 270°, min at -135°, max at +135° (0 at the top)
  step?: number                            // 1 by default
  infinite?: boolean                       // it turns without end: no min nor max, no arc (ticks all around)
  turn?: number                            // infinite: the value of a whole turn, 360 by default (the value is an angle)
  size?: number                            // the diameter of the dial in px, 48 by default (width/height size the whole, label included)
  label?: string | UnsafeHtml; icon?: string   // under the dial, an x4 Label; none: no room taken
  name?: string                            // for a Form, which reads a number
  change?: EventCallback<EvChange>         // when the user turns it (pointer, wheel, keys), not by the code
}
class Knob extends Component {
  getValue(): number; setValue(v: number): void   // on the step; on a range, kept between min and max
  setMin(min: number): void; setMax(max: number): void
  setLabel(text: string | UnsafeHtml): void; setIcon(icon: string): void
}
// The pointer turns the dial around its center: the knob follows the turn, not the position (no jump when
//   taken; on a range it stops at min and max and comes back at once).
// The wheel turns it only while it has the focus: the wheel over the page scrolls it.
// Keys: arrows a step (Ctrl: 10), PageUp / PageDown 10 steps, Home / End min and max (range).
// infinite: a double click sets it back to its first value (props.value), with a change.
// CSS vars: --knob-track --knob-value --knob-cap-background --knob-cap-border --knob-pointer --knob-border-focus
//           --knob-track-disabled --knob-value-disabled --knob-cap-background-disabled
```

```ts
new Knob( { label: "Volume", value: 25, change: ( ev ) => player.setVolume( ev.value ) } )
new Knob( { infinite: true, turn: 20, change: ( ev ) => list.scrollTo( ev.value ) } )   // an encoder
```

### `Select` — simple native select

```ts
interface SelectProps extends ComponentProps {
  items: ListItem[]                        // required
  value?: ListboxID                        // the id of the item that is selected
  multiple?: boolean; required?: boolean; name?: string
  change?: EventCallback<EvChange>; focus?: EventCallback<EvFocus>
}
class Select extends Component {
  getValue(): ListboxID; setValue(value: ListboxID): void
  getSelValues(): ListboxID[]; setSelValues(values: ListboxID[]): void   // multiple
  setItems(items: ListItem[]): void
}
```

### `Combobox` — input + dropdown list

```ts
interface ComboboxProps extends ComponentProps {
  items: ListItem[]                        // required
  value?: ListboxID                        // the id of the item that is selected
  label?: string; labelWidth?: number | string
  readonly?: boolean                       // true by default: the user picks, and cannot type. false to let him type
  renderer?: (item: ListItem) => Component // draws an item of the list (the field still shows item.text)
  required?: boolean; name?: string
  selectionChange?: EventCallback<EvSelectionChange>   // at each item reached with the arrows too
}
class Combobox extends Component {
  getValue(): string; setValue(value: string): void
  getInput(): Input
  getSelection(): ListboxID                // the item chosen (click or arrows); undefined when the text typed is not the one of an item
  selectItem(index: ListboxID): void       // null: none, the field is emptied
  setItems(items): void
  showDropDown(): void
}
```

### `AutoComplete` — text field with on-demand suggestions

```ts
interface AutoCompleteProps extends TextEditProps {   // label, labelWidth, required, placeholder, value...
  search: (ev: EvSearch) => void            // required; ev.text, ev.setItems(items) — may be called async
  change?                                   // EvAutoCompleteChange { value, item /* null = free text */ }
  strict?: boolean                          // only a picked item (or empty) is accepted; default false
  itemValue?: "text" | "id"                 // what goes into the field when an item is picked; default "text"
  delay?: number                            // ms before search, default 250
  minChars?: number                         // default 1; ↓ searches whatever the length (ev.text may be "")
  renderer?: (item: ListItem) => Component
}
class AutoComplete extends TextEdit {
  getSelection(): ListboxID                 // id of the picked item, undefined for a free text
  setSelection(item: ListItem): void;  showDropDown(): void
}
// Keys: ↓ (or ↑), the list closed, opens it: the suggestions found last, or else a search of the text as it is
// (even empty: minChars is for typing). The list open: ↑ ↓ choose, Enter picks, Escape closes.
// Use Combobox for a fixed, known list; AutoComplete when suggestions come from a search (server).
// In a Form the value is the field content (text or id, per itemValue).
```

### `ColorInput`

```ts
interface ColorInputProps extends BoxProps {
  color: Color | string                    // null: no color shown
  name?: string
  format?: "rgb" | "hex"                   // text of the field, "rgb" by default; "rgba(...)" / "#rrggbbaa" when not opaque
  picker?: boolean                         // a click on the swatch opens a ColorPicker
  swatches?: (Color|string)[] | (() => (Color|string)[])   // a function is called each time the picker opens
  nullable?: boolean                       // "no color" can be chosen
  alpha?: boolean                          // false: colors kept opaque, no alpha slider in the picker (default true)
  placeholder?: string                     // text of the empty field
  change?: EventCallback<EvColorChange>    // user changes only, not setColor
}
// typing: the text is not rewritten while typed; on blur it is written from the color in the typed form (#... or rgb...)
class ColorInput extends HBox {            // queryInterface("form-element"): "#rrggbb" ("#rrggbbaa" when not opaque) or null
  getColor(): Color; getValue(): string
  setColor(color: Color | string): void; setSwatches(swatches): void
}
interface EvColorChange extends EvChange { color: Color; value: string }  // "#rrggbb" or "#rrggbbaa"; both null for "no color"
```

### `FileDrop` / `FileDialog`

```ts
class FileDrop extends VBox {}             // drag&drop file zone, fires FileDropEvents
class FileDialog extends Component {}      // programmatic file picker
```

---

## Lists / grids / trees

### `Listbox`

```ts
interface ListItem {
  id: ListboxID                            // number | string
  text: string | UnsafeHtml
  sub_cols?: (string | UnsafeHtml | Component)[]   // extra columns after text (9 at most, ref-c2...ref-c10, see Header);
                                           // a null value makes no cell. A Treeview draws them too
  iconId?: string; data?: any; cls?: string
  checked?: boolean                        // checkable: the starting state of the case (getChecked() gives the current one)
}
interface ListboxProps extends Omit<ComponentProps,"content"> {
  items?: ListItem[]
  renderer?: (item: ListItem) => Component
  title?: string; icon?: string
  header?: Header; footer?: Component
  checkable?: boolean                      // a case at the start of each line
  multisel?: true
  reselect?: boolean                       // a click on the item already selected fires selectionChange again
                                           // (lists linked together: the view shows what was clicked last)
  emptyMsg?: string                        // shown in place of the items while there are none
  dblClick?: EventCallback<EvDblClick>
  selectionChange?: EventCallback<EvSelectionChange>
  contextMenu?: EventCallback<EvContextMenu>
  checkChange?: EventCallback<EvCheckChange>   // EvCheckChange { id: ListboxID, checked: boolean }
}
// emptyMsg: without it the text is _tr.global.empty_list ("Empty list"). It is shown by setItems
//   (the constructor calls it) when there is no item. The listbox then has the class "empty".
// click: no prop; listbox.on( "click", ev => ... ), ev.context the id of the item. It is fired on the item
//   already selected too, which fires no selectionChange.
// checkable: renderItem puts the case (.x4check) first in the line, with a renderer of yours too;
//   a checked line has the class "checked". A click on the case, or Space for the last item
//   selected, changes it and fires checkChange: no click, no selection. A double click on the
//   case is ignored (its two clicks change it twice). setChecked fires nothing; updateItem keeps
//   the state of the case. With a header, the columns start after the case.
class Listbox extends Component {
  setItems(items: ListItem[], keepSel?: boolean): void   // one selectionChange at the end, with the selection it ends
                                           // with, when there was one before or there is one after (keepSel: the same ids too)
  appendItem(item: ListItem, prepend?: boolean, select?: boolean): void
  updateItem(id: any, item: ListItem): void
  getItem(id: ListboxID): ListItem
  select(ids: ListboxID | ListboxID[], notify?: boolean): void
  clearSelection(fireEvent?: boolean): void
  getSelection(): ListboxID[]
  getChecked(): ListboxID[]                // checkable: in the order of the list
  setChecked(ids: ListboxID[]): void       // these checked, the others not; no event
  filter(filter: string | RegExp): void
  navigate(sens: kbNav): boolean
  ensureSelectionVisible(): void
  renderItem(item: ListItem): Component     // override to customize
  defaultRenderer(item: ListItem): Component
}
```

### `Gridview` — data grid backed by a DataStore

```ts
interface GridviewProps extends ComponentProps {
  store: DataStore                          // required
  columns: GridColumn[]                     // required; copied: the grid does not change the objects given (getColumns gives its own)
  footer?: boolean; emptyMsg?: string
  multisel?: boolean                        // Ctrl+click adds or removes a row, Shift+click a range, Ctrl+A all
  sort?: { field_id: string; asc?: boolean }   // the first sort; ascending only when asc is true
  click?: EventCallback<EvClick>               // a click on a row; ev.context is its record
  dblClick?: EventCallback<EvDblClick>         // ev.context is the record of the row
  contextMenu?: EventCallback<EvContextMenu>
  selectionChange?: EventCallback<EvSelectionChange>
}
class Gridview extends Component {
  setStore(store: DataStore): void          // drawn at once; the selected ids the new store has are kept, the others leave (selectionChange); null: empty
  setColTitle(col_name: string, title: string): void
  getColumns(): GridColumn[]                // copies of the columns as the grid holds them: widths of the moment (dragged, computed for flex), flex, titles
  sortCol(colId: any, ascending: boolean): void     // colId: the id of the column, not its index
  getView(): DataView
  getSelection(): DataRecord[]              // null when nothing is selected
  getFirstSel(): DataRecord                 // null when nothing is selected
  selectItem(id, ensureVisible?: boolean): void   // multisel: added to the selection; without: the only row selected; may be called before the grid is shown (then nothing is scrolled)
  clearSelection(): void
  selectAll(): void                         // multisel only; keeps the id of every record: costs memory on a very large view
  navigate(sens: kbNav): boolean
  lock(lock: boolean): void
}
// Selection: the selected records, not their rows. It survives a sort; a record that leaves the view (filter, delete) leaves it, with a selectionChange.
// getSelection(): every selected record, or null. selectionChange: ev.selection has them all.
// Column sizer: dragging it gives the column that width (it is not flex anymore); a double click on it makes the column flex again.
```

### `Treeview`

```ts
interface TreeItem extends ListItem { children?: TreeItem[]; open?: boolean }
interface TreeviewProps extends Omit<ComponentProps,"content"> {
  items: TreeItem[]                         // required
  footer?: Component
  emptyMsg?: string                        // shown in place of the items while there are none
  click?: EventCallback<EvClick>
  dblClick?: EventCallback<EvDblClick>
  selectionChange?: EventCallback<EvSelectionChange>
  contextMenu?: EventCallback<EvContextMenu>  // as a Listbox: the item under the mouse selected, ev.context its id (null out of the items), no menu of the browser
}
// emptyMsg: as for a Listbox. Without it the text is _tr.global.empty_list ("Empty list").
// There is no `renderer`: an item is drawn from its `text`, `iconId`, `cls` and `sub_cols`.
class Treeview extends Component {
  setItems(items: TreeItem[]): void
  getSelection(): ListboxID                 // one item, not an array
  selectItem(id: ListboxID): void
  clearSelection(): void
  navigate(sens: kbTreeNav): boolean        // first, prev, next, last, parent, child, expand, collapse, toggle
}
```

### `Spreadsheet` — editable grid backed by a `Store`

```ts
interface SpreadsheetProps extends ComponentProps {
  store: Store                              // required
  columns: SpreadsheetColumn[]              // required
  footer?: boolean
  rowClassifier?: RowClassifier
  enterMove?: "down" | "right" | "none"     // selection move after Enter in a cell editor (default "down")
  click?, dblClick?, contextMenu?, selectionChange?
  cellChange?                               // EvCellChange, fired before an edited value is written to the store
  cellKey?                                  // EvCellKey { key, row, col, uievent }, fired for each key before the default handling
}
interface SpreadsheetColumn {               // GridColumn +
  editable?: boolean | ((row, col) => boolean)       // inline edition (off by default), col = column index
  editor?: (row, col, value) => Component            // custom editor, must implement queryInterface("form-element")
}
interface EvCellChange { row; col /* index */; colId /* store key */; value /* writable */; oldValue }
class Spreadsheet extends Component {
  getSelection(): /* cell */; navigate(sens: kbNav): boolean; lock(lock): void
  getColumns(): SpreadsheetColumn[]                  // copies of the columns as the sheet holds them (widths of the moment, flex); the columns given are copied
  clearSelection(notify = true): void               // no cell selected; notify: selectionChange, its selection empty
  editCell(row, col, clear = false): boolean         // cell must be visible
  stopEdit(commit = true): void;  isEditing(): boolean
}

// Column sizer: dragging it gives the column that width (it is not flex anymore); a double click on it makes the column flex again.
// Inline edition: F2 / Enter / double-click / typing starts, Enter / Tab / click elsewhere validates, Escape cancels,
// Delete clears, editable checkboxes toggle on double-click or Space (a single click only selects).
// Default editor is an Input matching the column type.
// cellKey: key hook (function keys...), not fired while a cell is edited; ev.preventDefault() skips the default handling.
// cellChange: ev.preventDefault() refuses the value, ev.value can be replaced.
// Select / Combobox in a cell (the store holds the id, use `formatter` to display the text):
//   { id: 2, title: "Status", width: 120, editable: true,
//     formatter: ( id ) => states.find( x => x.id===id )?.text,
//     editor: ( row, col, value ) => new Select( { items: states, value } ) }

// Store: in-memory cell store (extends CoreElement)
class Store extends CoreElement {
  setData(row, col, data): void;  getData(row, col): any;  hasData(row, col?): boolean
  removeRow(row_num): void;  getRowCount(): number;  setMaxRowCount(rows): void
  clear(): void;  lock(): void;  unlock(): void
}
```

### `Chart` — minimal svg chart (line, area, bar, pie, donut, radar)

```ts
interface ChartProps extends SvgProps {
  type?: "line" | "area" | "bar" | "pie" | "donut" | "radar"   // default "line"
  series: ChartSerie[]                      // required; pie & donut use the first serie
  labels?: string[]                         // default: 1, 2, 3...; radar: the name of each axis
  xaxis?: ChartAxis;  yaxis?: ChartAxis     // { name?, ticks?, min?, max?, step? }, all computed by default; on x: max = number of points, step = points between labels (>= 1), min not used
  legend?: boolean                          // default: shown when 2+ named series; pie, donut: when labels are given
  stacked?: boolean
  formatter?: (value: number) => string     // default: chartFormatUnit (1.5k, 2M...)
  click?                                    // EvChartClick { serie, index, value }
}
interface ChartSerie { name?; values: number[] /* undefined = hole; stacked: counts 0, no hole */; color?; fill?; dots? }
class Chart extends SvgComponent {
  setType(type): void;  setSeries(series, labels?): void;  setLabels(labels): void
  setTicks(sens: "x" | "y", ticks: ChartTick[]): void
}
// Colors: CSS variables --chart-color-1..8 (or serie.color). Size it with width/height/flex like any component.
// radar: an axis for each point (3 at least), the first at the top, clockwise; the center is yaxis.min (0 by
//   default, lower when a value is negative), the outer ring yaxis.max; a ring for each tick of the y scale (yaxis.step, yaxis.ticks), their
//   values along the first axis. Each serie is a closed line, tinted inside (serie.fill: its color, "none": the
//   line only); a value missing is at the center. xaxis.name, yaxis.name and stacked are not used.
// Minimal by design: no dual axis, mixed types, time axis, zoom or animation — use a dedicated library for those.
```

### `PropertyGrid`

```ts
interface PropertyProps extends ComponentProps { groups: PropertyGroup[] }
class PropertyGrid extends VBox {
  setItems(groups: PropertyGroup[]): void
  setPropValue(name: string, value): void
}
// PropertyValue.type: 'boolean' | 'number' | 'string' | 'password' | 'options' | 'color' | 'label' | 'button'
// 'color': the editor is a ColorInput (hex, with picker); swatches?: string[] | (() => string[]), nullable?: boolean,
//          callback(name, value) receives "#rrggbb", or null for "no color"
```

---

## Menus / button groups / tabs

### `Menu`

```ts
interface MenuItem {
  text: string | UnsafeHtml
  cls?: string; icon?: string; menu?: Menu; disabled?: boolean
  checked?: boolean | (() => boolean)                // a check as icon when there is no icon
  click?: DOMEventHandler
  shortcut?: string                                  // "Mod+S": shown at the right (shortcutText), not added: see addShortcut
}
type MenuElement = MenuItem | Component | string    // string "-" = title/separator
interface MenuProps extends Omit<PopupProps,"content"> { items: MenuElement[] }
class Menu extends Popup {}                          // displayAt/displayNear/displayCenter/close
```

### `MenuBar`

```ts
interface MenuBarItem {
  text: string; icon?: string; disabled?: boolean
  items: MenuElement[] | (() => MenuElement[])       // its Menu, built at each opening; a function is called then
}
interface MenuBarProps extends Omit<BoxProps,"content"> { items: MenuBarItem[] }
class MenuBar extends HBox {}
// a click on a title opens its menu under it, a second one closes it; while a menu is open, the mouse
// on another title opens that one. No keyboard. For a web application: a desktop application
// (Electron...) should use the menu of the system, not a MenuBar
new MenuBar({ items: [
  { text: "File", items: [{ text: "Open…", shortcut: "Mod+O", click: open }, "-", { text: "Quit", click: quit }] },
  { text: "Edit", items: () => [{ text: "Undo", disabled: !canUndo(), click: undo }] },
] })
```

### `BtnGroup`

```ts
type BtnGroupItem = predefined | Button | Label | Input
// predefined strings: "ok","cancel","yes","no","retry","abort" + options after a dot:
//   "ok.outline.default.disabled" ; "-"/">>" = Flex spacer ; "~" = Space 1em
interface BtnGroupProps extends Omit<ComponentProps,"content"> {
  items: BtnGroupItem[]
  align?: "left"|"center"|"right"; vertical?: boolean; reverse?: boolean   // reverse: the items in the reverse order
  btnclick?: EventCallback<EvBtnClick>
}
class BtnGroup extends Box {
  setButtons(btns: BtnGroupItem[]): void
  getButton(id: string): Button
}
```

### `Button`

```ts
interface ButtonProps extends ComponentProps {
  label?: string | UnsafeHtml
  icon?: string
  tabindex?: number | boolean              // false or absent: no tabindex attribute (a button stays in the tab order)
  autorepeat?: number | boolean            // true=200ms; number=interval. A press (main pointer button, Enter, Space): held, a click
                                           // after 500ms then one per interval (ev.repeat from 1); released before, one click.
                                           // Cancelled, the focus lost, disabled or removed: no more click. No menu
  click?: EventCallback<EvClick>
  menu?: MenuElement[] | (() => MenuElement[])   // a click opens this Menu under the button, in place of the click event;
                                           // a function is called at each click; the button gets the class "with-menu"
}
// its <button> is type="button": in a <form>, Enter in a field does not click it. attrs: { type: "submit" } to submit
class Button extends Component {
  click(): void                            // simulate a click
  setText(text: string|UnsafeHtml): void
  setIcon(icon: string): void
}
// A toggle button (pressed / not pressed) is not a Button: it is a Checkbox with cls "button" (see Checkbox),
// and one choice among several pressed buttons, Radios with cls "button".
```

### `Tabs`

```ts
interface TabItem { name: string; title: string; content: Component | (() => Component); icon?: string; cls?: string }
interface TabsProps extends Omit<ComponentProps,"content"> { default: string; items: TabItem[]; vertical?: boolean }
class Tabs extends Box {
  selectTab(name: string): void
  getTab(name: string): Component | ContentBuilder
  getCurTab(): string
  addTab(item: TabItem): void
  removeTab(name: string): void
  enumTabs(): string[]
}
```

---

## Popup / Dialog

### `Popup`

```ts
interface PopupProps extends ComponentProps {
  autoClose?: boolean | string             // true, or a group name: closed by a press outside; while it is shown,
                                           //   a wheel outside every popup is ignored (the page does not scroll);
                                           //   a press in a popup closes the other groups opened after it, not its own
  sizable?: boolean; movable?: boolean
}
class Popup extends Box {
  displayAt(x: number, y: number): void
  displayNear(rc: Rect, dst?: string, src?: string, offset?: {x,y}): void
  displayCenter(center?: boolean): void
  close(): void
  dismiss(after?: boolean): void           // closes the popups of its autoClose group; after: only those opened
                                           //   after it (none when it is no longer open)
  isOpen(): boolean
  // show()/hide() inherited from Component; show() routes to displayCenter()
}
// A modal popup (a Dialog, a MessageBox...) keeps the element that had the focus when it opens and gives
// it back the focus when it closes, unless the focus was put elsewhere meanwhile.
```

### `Dialog`

```ts
interface DialogProps extends PopupProps {
  title: string                            // required
  buttons: BtnGroupItem[]                  // required
  icon?: string; form?: Form
  content?: ComponentContent                // without form: the content of its form
  closable?: boolean | string; modal?: boolean
  btnclick?: EventCallback<EvBtnClick>
}
class Dialog extends Popup {
  getForm(): Form
  getValues(): FormValues
  validate(): FormValues
  getButton(name: string): Button
  getBtnBar(): BtnGroup
  setTitle(title: string): void
  show(): this                             // each time: the focus on its first field
  showAsync(): Promise<string>             // the name of the clicked button; null when closed without a button (Escape, close box);
                                           // the same dialog can be opened again: each opening resolves with its own button
}
// Keys: Escape closes it (or clicks `closable` when it is a button name). Enter clicks its default
//   button ("ok.default" in buttons), except in a textarea or an element contenteditable, where Enter is
//   a new line and Ctrl+Enter (Cmd+Enter) clicks it. Out of a dialog, Enter goes to the next field,
//   except in a textarea or a contenteditable.
```

### `MessageBox` / `InputBox` / `PromptBox` / `ProgressionBox`

```ts
class MessageBox extends Dialog {
  static showAsync(msg: string|UnsafeHtml, buttons?: BtnGroupItem[], title?: string,
                   icon_type?: "error"|"question"): Promise<string>
}
// no icon_type: an error (its icon, the title _tr.global.error, the class "error"); its title bar and its buttons
//   in the colours of the alerts: a filled button in --alert-*, an outline one with a red border when focused.
//   The "!" of an error, the "?" of a question: white in the disc of the icon (--msgbox-icon-mark-color,
//   --msgbox-question-icon-mark-color)
class InputBox extends Dialog {
  getValue(): string
  // static showAsync(msg, value, title?, options?: {password?, trim?}): Promise<string>  (null if cancelled or closed)
}
class PromptBox extends Dialog {
  static showAsync(msg: string|UnsafeHtml, editor: Component, title?: string): Promise<string>
}
class ProgressionBox extends Dialog {
  constructor(title: string)
  addText(text: string|UnsafeHtml, perc: number): void
  addError(text: string|UnsafeHtml, perc: number): void     // red, on a light red line, a red bar on its left;
                                                            // the title bar in red until clear()
  addWarning(text: string|UnsafeHtml, perc: number): void   // the same in orange
  addSection(title: string|UnsafeHtml, perc: number): void  // a section (<details>, open): the lines that follow go
                                           // in it; a click on its title folds it; its title has the icon
                                           // of the worst of its lines. Without any, the lines go in the log
  setText(text: string|UnsafeHtml, perc: number): void      // in place of all the lines
  clear(): void                            // no line, no error, no button OK
  done(): void                             // shows OK: after an error or a warning it waits for a click,
                                           // their counts on the left of the bar ("2 errors / 1 warning",
                                           // from _tr.global.progression), the icon of the worst;
                                           // else it counts "OK (5s)" and closes the box at 0
}
// ProgressionBox: its lines in a <pre> in a fixed font, a <div> each (class "line", plus "error" or "warning"),
//   10 lines high, scrolled both ways (the box keeps its size), every line as wide as the longest one;
//   a string is text, an UnsafeHtml html. Ctrl+A in the lines selects them only (a folded section too).
//   Colours: --msgbox-log-background, -border, -border-focus, -error-color, -error-background,
//   -warning-color, -warning-background, -scrollbar (the thumb of its scroll bars; their track is its background).
```

### `Notification`

```ts
interface NotificationProps extends ComponentProps {
  title: string; text: string | UnsafeHtml
  mode?: "success" | "danger"
  loading?: boolean                        // a turning icon
  iconId?: string
  closable?: boolean                       // a button that closes it
}
class Notification extends Popup { display(time_in_s?: number): void }   // 0: until it is closed
```

---

## Forms

```ts
type FormValues = Record<string, any>
interface FormProps extends BoxProps { autoComplete?: boolean }
class Form<P extends FormProps = FormProps, E extends ComponentEvents = ComponentEvents> extends Box<P, E> {
  // a class derived from Form declares its events: class EntryForm extends Form<EntryProps, EntryEvents>
  setValues(values: FormValues): void
  getValues<T extends FormValues>(): T
  setAutoComplete(on?: boolean): void      // attribute on the <form>: fields without their own follow it, added later too
  setValidator(validator: (values: FormValues, is_valid: boolean) => boolean): void   // a new call replaces the validator
  validate(): FormValues                   // null if invalid; the values the validator changes are written back in their fields (any element with the name, every radio of a group)
}
// Collects all children (recursive) that have a "name" attribute and implement queryInterface("form-element").
// Never sent by the browser: its "submit" is prevented (Enter in its only field would send it).
// A Form is flex by default (it takes the free height of its box) and has a padding of 16px.
//   flex: false: the height of its content (a toolbar, a line); its padding set back by a css rule.
```

---

## `SettingsView` — a page of settings, as the settings of VS Code

The summary of the sections on the left, the sections on the right, one after the other, each a panel with its title on a band; in a section, each `SettingItem` with its name, what it does, then its controls. A click in the summary brings its section to the top; the summary follows the scroll and marks the section at the top of the view.

```ts
interface SettingItemProps extends BoxProps {
  title: string
  description?: string                     // under the name
  content: Component | Component[]         // its controls, on a line that wraps
}
class SettingItem extends VBox {
  getSearchText(): string                  // the title and the description: what a search looks in
}
// A SettingItem has no value of its own: its controls keep theirs. To read and write them together,
// put the items in a Form (a section can hold a Form of SettingItem), give the controls a name,
// and use getValues / setValues. The item is marked on its left while one of its controls has the focus.

interface SettingsSection {
  id: string
  title: string
  description?: string                     // under the title
  content: Component[]                     // SettingItem, Form of SettingItem, or any component
}
interface SettingsViewProps extends BoxProps {
  sections?: SettingsSection[]
  searchable?: boolean                     // a search field above the sections
  searchPlaceholder?: string               // _tr.global.settings.search when missing
  noMatch?: string                         // shown when the search finds nothing; _tr.global.settings.nomatch when missing
  sectionChange?: EventCallback<EvSectionChange>
}
interface EvSectionChange extends ComponentEvent { readonly section: string }   // the id of the section at the top
class SettingsView<P extends SettingsViewProps = SettingsViewProps> extends VBox<P, SettingsViewEvents> {
  setSections(sections: SettingsSection[]): void   // replaces the sections
  showSection(id: string, smooth = true): void     // brings a section to the top
  getSection(): string                             // the id of the section at the top
}
// Search: the words typed are looked for without case nor accents; an item is shown when its title or
//   its description holds all of them. A section whose title or description holds them is shown whole;
//   otherwise only its items that hold them, and what holds those items (a Form, a box). What holds no
//   item (a table, a text) is shown with its whole section only. Escape empties the field.
// The section marked in the summary is the last one whose top is above the top of the view (40px of
//   margin); the first one while the view is hidden (in a tab not shown). The last section shown is at
//   least as high as the view (class "last"): a click in the summary can bring any section to the top.
// Classes: .x4settingsview > .search > .x4input, > .body > .toc (a Listbox), > .body > .sections;
//   .section(.last) > .title, .description; .sections > .nomatch; .x4settingitem > .name, .description, .controls
// CSS variables: --settingsview-toc-width, --settingsview-section-background,
//   --settingsview-section-title-background, --settingsview-hover-background, --settingsview-marker
```

A page that builds its sections with references to its own components (`this.refs.x = ...`) cannot give them to `super()`: `this` is not there yet. It calls `setSections` after `super()`. `SettingsView` keeps its own parts in private fields, not in `refs`: `refs` is left to the classes that derive from it.

```ts
class MySettings extends SettingsView {
  declare protected refs: { size: Input }

  constructor(props: BoxProps) {
    super({ ...props, searchable: true })

    this.setSections([
      { id: "editor", title: "Editor", content: [
        new Form({ content: [
          new SettingItem({ title: "Font size", description: "The size of the text, in pixels.",
            content: this.refs.size = new Input({ type: "number", name: "fontSize", value: 14 }) }),
        ] }),
      ] },
    ])
  }
}
```

---

## Sizers / viewport / misc

```ts
// PREFERRED for resizable panels: HSplitBox / VSplitBox (sizers are inserted automatically between panels).
// The panel with `flex` takes the remaining space, its neighbour is the one resized.
class HSplitBox extends HBox               // panels side by side, resizable width:  { content: Component[] }
class VSplitBox extends VBox               // panels stacked, resizable height:      { content: Component[] }
// new HSplitBox( { content: [ new Treeview( { width: 250 } ), new Panel( { flex: 1 } ) ] } )

// Low level: only place sizers by hand when a SplitBox does not fit (popup edges, header cells...).
class CSizer extends Component             // base splitter; events start, resize { size, width, height }, stop
class HSizer extends CSizer {              // horizontal splitter, between two children of a HBox
  constructor(side: "before" | "after" | boolean = "after")   // the child it resizes; a boolean (older code): true after, false before
}
class VSizer extends CSizer {              // vertical splitter, between two children of a VBox; same constructor
  constructor(side: "before" | "after" | boolean = "after")
}
// new HBox( { content: [ list, new HSizer( "before" ), new VBox( { flex: 1 } ) ] } )   // the list is resized
// A pointercancel (a touch taken by the browser) ends the resize as a pointerup does: stop is fired.
// The columns of a Gridview or a Spreadsheet are 16px wide at least (the min-width of a cell).
class ScrollView extends Component { getViewport(): Component }
class Viewport extends Component
class Canvas<P extends CanvasProps = CanvasProps, E extends CanvasEventMap = CanvasEventMap> extends Component<P, E> {
  // class x4canvas; props: paint_cb? (ctx: CanvasEx) => void, paint? (event "paint" EvPaint { ctx }, not fired when paint_cb is given), clear? (clears the canvas before each paint)
  getContext(): CanvasRenderingContext2D; redraw(wait?: number): void
  scale(scale: number): void; get canvas(): Component   // the <canvas> inside
  protected paint(ctx: CanvasEx): void     // a derived class draws here, in px of the page (the ratio of the screen is set)
}
// new Canvas( { height: 80, clear: true, paint_cb: ctx => ctx.strokeRect( 1, 1, ctx.width - 1, ctx.height - 1 ) } )
// The <canvas> fills the box of the Canvas: its size comes from the Canvas (width, height, flex), not from its drawing.
class Video extends Box {                   // class x4video; props: src? (a file, url), stream? (wins over src), autoplay?, muted?, playsInline?
  play(): Promise<boolean>                 // false: could not start (a click of the user wanted, a source not playable); no source: waits for one
  pause(); mute(set: boolean)
  get player(): HTMLVideoElement; get duration(): number; get paused(): boolean
  get volume(): number; get videoWidth(): number; get videoHeight(): number
  get src(): string; set src(url: string)
  set stream(stream: MediaStream)
}
// The image fills the box of the Video, fitted (object-fit: contain): the box keeps its size, whatever the size of the stream.
class Calendar extends VBox {               // props: date?, minDate?, maxDate? (days out of them cannot be chosen), change ("change": the day clicked)
  getDate(): Date; setDate(date: Date): void   // copies: the calendar keeps its own date; setDate keeps it between minDate and maxDate
}
class ColorPicker extends VBox {           // props: color, swatches?, nullable?, alpha? (false: no alpha slider, opaque colors); "change": EvColorChange, also fired once when built
  getColor(): Color; setColor(color: Color | string): void; setSwatches(swatches): void
}
class Panel extends VBox { setTitle(title: string): void }   // the text of its title: its icon stays
interface SectionProps extends BoxProps {
  title: string           // in bold on the title line
  icon?: string           // before the title
  open?: boolean          // false: folded at first; open by default
  tools?: Component[]     // at the right of the title line; a click on them does not fold
  draggable?: boolean     // its title line can be dragged onto another section of the same parent: above it (its upper half) or under it
  toggle?: EventCallback<EvToggle>   // the user folded or opened it
  move?: EventCallback<ComponentEvent>   // the user moved it among its sisters: the new order is the one of the children of the parent
}
interface EvToggle extends ComponentEvent { readonly open: boolean }
class Section extends VBox<SectionProps, SectionEvents> {   // class x4section; a part that folds: a title line (chevron, icon, title, summary, tools) and a body (props.content)
  setSummary(text: string): void          // a short text after the title, still shown when folded
  setContent(content: ComponentContent): void   // the body
  setOpen(open: boolean): void; isOpen(): boolean; toggle(): void   // by the code: no event
}
// new Section( { title: "UART 1", icon: plugIcon, tools: [ settingsButton ], content: view, toggle: ev => saveOpen( ev.open ) } )
// A click on the title line folds or opens it (not on a tool). Nothing is kept by the browser: an application that wants
// to keep it stores ev.open and gives it back as open.
class Breadcrumbs extends HBox { setItems(elements): void }
interface KeyboardProps extends BoxProps {
  locale?: string      // "fr-FR" (default), "de-CH", "pl"...
  numpadOnly?: boolean    // number or date field: the pad has no "abc" key back to the letters
}
class Keyboard extends HBox {               // virtual keyboard, shown while an <input> has the focus
  setLocale(locale: string): void
  setZoom(perc: number): void
  showOn(el: Component): void
}
// languages: cs da de en es et fi fr ga hr hu it lt lv mt nl pl pt ro sk sl sv
// bottom row: 123 (numeric pad), the letters of the language (éè, none in en), the signs (#+=); Abc comes back
// a key acts on pointerdown; the keys that draw the keyboard again (shift, 123, abc, accents, signs) on the click
class TickLine extends Component
class Header extends HBox                  // resizable column header; updates target style "--{name}-width"
```

---

## Data module (`core_data`)

### `DataModel`

```ts
namespace data {                           // field decorators
  id(): FieldDecorator
  string(props?: MetaData); int(props?); float(props?); bool(props?); date(props?)
  calc(props?: MetaData)                   // computed field: getRaw returns props.calc(rec) (records are plain objects:
                                           // a getter of the model class is never read)
                                           // @data.calc( { calc: rec => rec.first + ' ' + rec.last } ) full_name: string;
  array(ctor: ModelConstructor, props?: MetaData)
  any(props?: MetaData)
  field(data: MetaData)                    // generic
}
type FieldType = "string"|"int"|"float"|"date"|"bool"|"array"|"object"|"any"|"calc"
                                           // array: not converted, kept as given; a warning in the console for each value read
interface MetaData { type?: FieldType; required?: boolean; prec?: number; calc?: (rec)=>any; model?: DataModel }
interface FieldInfo extends MetaData { name: string }
type DataRecord<T> = Partial<T> & object
type DataRecordID = any

class DataModel<T = any> {
  getFields(): FieldInfo[]
  getFieldIndex(name: string): number
  getID(rec: DataRecord): any               // the value of the field of @data.id(); undefined when the model has none
  getRaw(name: string|number, rec: DataRecord): any
  getField(name: string, rec: DataRecord): string
  serialize<T>(input: DataRecord): T
  unSerialize(data: any, id?: DataRecordID): DataRecord<T>
  validate(record: DataRecord): Error[]
  addField(...fields: FieldInfo[]): void
}
```

### `DataStore<T>` (extends EventSource)

```ts
interface DataStoreProps { model: DataModel; data?: any[]; url?: string; autoload?: false; solver?: (data:any)=>DataRecord[] }
// Event "data_change" → { change_type: 'create'|'update'|'delete'|'data'|'change', id? }
class DataStore<T> extends EventSource {
  setData(records: any[]): void; setRawData(records: DataRecord[]): void
  append(rec); appendRaw(rec); update(rec): boolean; delete(id): boolean
  getById(id): DataRecord<T>; getByIndex(index): DataRecord<T>; indexOfId(id): number  // binary search
  get count(): number; get fields(): FieldInfo[]
  forEach(cb); find(cb): DataRecord; getMaxId(): number   // forEach: a truthy return of cb stops the loop
  load(url?): Promise<void>; reload(): Promise<any>; export(): DataRecord<T>[]
  createIndex(filter): DataIndex; createView(opts?): DataView; moveTo(other): void
  changed(): void; getModel(): DataModel<T>
}
```

### `DataView` (extends CoreElement)

```ts
interface FilterInfo {
  op: "<"|">"|"<="|"="|">="|"<>"|"empty-result"|FilterFunc
  field?: string; value?: string|number|RegExp; caseSensitive?: boolean   // a RegExp is tested on the field as it is: caseSensitive does not apply, the regexp handles the case (/^jo/i)
}
interface SortProp { field: string; ascending: boolean; numeric?: boolean; callback?: SortCallback }
// Event "view_change" → { change_type: "change"|"filter"|"sort" }
class DataView extends CoreElement {
  filter(filter?: FilterInfo): number      // returns count of filtered items
  sort(props: SortProp[]): void
  getCount(): number
  getById(id): DataRecord; getByIndex(index): DataRecord; getIdByIndex(index): any
  getRecId(rec): any; indexOfId(id): number
  getStore(): DataStore; getModel(): DataModel
  forEach(cb): void; changed(): void
  close(): void                            // stops following the store; call it on a view you made (createView) and do not use anymore
  open(): void                             // follows the store again after a close(), filtered and sorted with its data of the moment
}
```

### `DataProxy` (extends CoreElement)

```ts
interface DataProxyProps { url: string; params?: string[]; solver?: DataSolver }
class DataProxy extends CoreElement { load(url?): Promise<void> }   // Event "change" → { value: DataRecord[] }
```

---

## Router (`core_router`, extends EventSource)

```ts
class Router extends EventSource {
  constructor(useHash?: boolean)           // default true (# URLs)
  get(uri: string|RegExp, handler: (params: any, path: string) => void): void   // the first route that matches is called, in the order of get: "/*" last is the route for the rest (params.wild)
  init(): void                             // trigger the current route
  navigate(uri: string, notify?: boolean, replace?: boolean): boolean   // false when no route matches: "error", no "change"
  // Events: "change" → { value: string } ; "error" → { code: 404, message: string }
}
parseRoute(str: string|RegExp, loose?: boolean): Segment   // the fixed segments of a string are literal ("/file.json"); regex syntax: give a RegExp
```

---

## Shortcuts (`core_shortcuts`)

Keyboard shortcuts. A sequence is written as it is read: `"Mod+C"`, `"Shift+Mod+Z"`, `"Delete"`, `"Alt+ArrowLeft"`, `"Ctrl+Space"`.
Modifiers: `Shift`, `Ctrl`, `Cmd`, `Alt`, and `Mod` = the key of the commands (Ctrl on Windows and Linux, Cmd on a Mac). Prefer `Mod`.

```ts
interface ShortcutOptions { editable?: boolean }       // true: also while the user types in a field

component.addShortcut(keys, callback, options?)         // a view: while the focus is in the component
Application.instance().addShortcut(keys, callback, options?)   // the whole application, wherever the focus is

shortcutText(keys: string): string                     // for a tooltip or a menu: "Ctrl+Z", "⌘Z" on a Mac
isMac: boolean                                          // true on a Mac, an iPhone or an iPad: Mod is Cmd there

class Shortcuts {                                       // the list itself; rarely used directly
  add(keys: string | string[], callback: (ev: KeyboardEvent) => void, options?: ShortcutOptions): void
  clear(): void
  handle(ev: KeyboardEvent): boolean                   // true when the key was a shortcut
}
```

```ts
class MyView extends VBox {
  constructor(props: BoxProps) {
    super(props)
    this.addShortcut('Mod+C', () => this.copy())
    this.addShortcut(['Mod+Y', 'Shift+Mod+Z'], () => this.redo())
    this.setContent(new Button({ label: 'Undo', tooltip: shortcutText('Mod+Z'), click: () => this.undo() }))
  }
}
```

- A component shortcut also works while the focus is nowhere, if the component is the last one with shortcuts that had the focus: of two views shown together, the one the user works in answers. Not while that component is hidden (in a tab not shown, for instance).
- A key typed in an `input`, a `textarea` or a `select` is not a shortcut, unless `editable` is set.
- A key that what has the focus already used (it called `preventDefault` or `stopPropagation`) is not a shortcut.
- A shortcut always takes its key (`preventDefault`). For a key that must sometimes be left alone, use a `keydown` handler instead.
- An application shortcut also works while a dialog is open.
- Do not write a `keydown` handler with a `switch` on `ev.ctrlKey` for commands: use `addShortcut`.

---

## Clipboard (`core_clipboard`)

The clipboard of the system: a text, an image, files. Never call `navigator.clipboard` or `ev.clipboardData`.

```ts
interface ClipboardContent { text?: string; image?: Blob }
interface ClipboardRead extends ClipboardContent { files: File[] }   // files: only in an event

// from a menu or a button: asynchronous, never fail
setClipboard(data: ClipboardContent): Promise<boolean>   // false: the system refused
getClipboard(): Promise<ClipboardRead>   // image: the PNG when there is one, else the first image type as it is
canReadClipboard(): boolean                              // false: nothing to paste, disable the item

// in a "copy", "cut" or "paste" event
setEventClipboard(ev: ClipboardEvent, data: ClipboardContent): void   // prevents the default
getEventClipboard(ev: ClipboardEvent): ClipboardRead                  // synchronous, default left as it is
```

```ts
this.addDOMEvent('copy', ev => setEventClipboard(ev, { text: this.getSelectedText() }))

this.addDOMEvent('paste', ev => {
  const data = getEventClipboard(ev)
  if (data.image) {
    ev.preventDefault()
    this.setPicture(data.image)
  }
})

new Button({ label: 'Paste', click: async () => {
  const data = await getClipboard()
  if (data.text) this.insert(data.text)
} })
```

- The keys of the user (Ctrl+C, Ctrl+V) are the `copy`, `cut` and `paste` events, not shortcuts: the browser then gives its clipboard without asking for a permission.
- The events go to the component that has the focus: give it a `tabindex`.
- Out of an event, the browser may refuse, and there is no system clipboard on a page that is not served in https. What the application set last is then what `getClipboard` gives: copy and paste still work inside the application.
- An image is written as a PNG; another format is converted. Files can be read in a `paste` event only, and cannot be written.
- An image offered in several formats (Inkscape: a SVG, then a PNG) is read as the PNG, by `getClipboard` and `getEventClipboard`; else the first image.

---

## Drag and drop (`core_dragdrop`)

`dragManager` makes a component something the user drags, and another one a place where things are dropped: components of the application, or files that come from the desktop.

```ts
interface DropInfo { pt: Point; data: DataTransfer }
type DropCallback = (command: 'enter' | 'leave' | 'drag' | 'drop', el: Component, infos: DropInfo) => void
type DropFilterCallback = (el: Component, data: DataTransfer) => boolean   // false: nothing can be dropped here

dragManager.registerDraggableElement(el: Component): void
dragManager.registerDropTarget(el: Component, cb: DropCallback, filterCB?: DropFilterCallback): void
```

```ts
dragManager.registerDraggableElement(card)

dragManager.registerDropTarget(column, (cmd, el, infos) => {
  if (cmd == 'drop') {
    if (infos.data.files.length) this.upload(infos.data.files)   // files from the desktop
    else this.moveCard(el, infos.pt)                              // el: the component that was dragged
  }
})
```

- `registerDraggableElement`: while it is dragged, the component has the class `dragging`, and a copy of it with the class `dragged`, added to the body, follows the pointer. Nothing else is done: no data of the application goes with the drag, the target gets the component itself.
- The callback of a target: `enter` and `leave` when the pointer comes over it and goes away, `drag` again and again while it is over it, `drop`. Only `drag` and `drop` have `infos`; `pt` is in the coordinates of the page.
- `enter` comes at once, before the first `drag`. `leave` is found by a timer: it comes up to 300 ms after the pointer went away (over the children of a target the browser sends dragleave and dragover in turn), and a `leave` also follows a `drop`. Between them the target has the class `drop-over`.
- `el` in the callbacks is the dragged component, not the target. There is none for files that come from the desktop: read `infos.data.files`.
- `Image` (`candrop`) and `FileDrop` already use it for files.

---

## i18n (`core_i18n`)

Four built-in languages: `fr` (default), `en` (based on `fr`), `es` and `de` (based on `en`). Dates: `D/M/Y` in fr and es, `M/D/Y` in en, `D.M.Y` in de.

```ts
export let _tr                             // current translation object (proxy)
createLanguage(name: string, base: string): void
addTranslation(name: string, ...parts: any[]): void   // seen at once, the language being selected or not
selectLanguage(name: string): typeof _tr
// a key missing in a language is taken from its base (createLanguage), at the same path;
// a key no language has: console.error "I18N error: unable to find _tr.x.y", undefined
getCurrentLanguage(): string
getAvailableLanguages(): string[]
isLanguage(name: string): boolean

// _tr.global keys: ok cancel yes no abort retry ignore error today open new delete close save
//   search search_tip required_field invalid_format invalid_email invalid_number invalid_date
//   empty_list err_403 property value copy cut paste filedrop
//   diff_date_seconds/minutes/hours, date_input_formats, date_format, date_time_format,
//   locale ("fr-FR", "en-US", "es-ES", "de-DE": the formats of numbers, amounts, dates),
//   day_short[] day_long[] month_short[] month_long[], keyboard.{next,numeric,alpha},
//   settings.{search,nomatch}, progression.{error,errors,warning,warnings},
//   carousel.{carousel,slide,prev,next,position}
getCurrentLocale(): string; getCurrentCurrency(): string   // as Application.getLocale / getCurrency
```

The language gives the texts and the locale of the formats: `selectLanguage("en")` changes both. A regional
variant is a language based on another: `createLanguage("fr-ch", "fr")`, `addTranslation("fr-ch", { global: { locale: "fr-CH" } })`.
`Application.setLocale(locale, currency)` forces the locale over the language's. The fields of date and the
Calendar follow the patterns of the language (`date_format`...), not the locale. A field of type number is shown
by the browser, in its own locale, whatever this one.

---

## Theme (`themes.scss`)

```css
--color-primary-a0 … --color-primary-a100     /* the scale: a0 the background, a100 the text, the accent between */
/* the globals the components use: --background-primary / -secondary / -ternary / -hover / -active / -input,
   --text-primary / -secondary / -ternary, --border / -light / -hover / -focus, --accent-background / -hover /
   -focus / -active / -light, --accent-color (the text on the accent), --accent-text (the accent as a text on the
   background: a button checked or focused; light in the dark theme), --disabled-*, --icon-color / -active,
   --alert-*, --warning-*, --success-*, --shadow-color (the shadow of what floats: dialog, list, notification, tooltip) */
```
// The greys are mixes of a0 and a100: a theme that reverses the scale gets them light on dark.
// Each component reads its own variables (the @cssvar of its class), which point to these globals:
//   a theme redefines the globals, or one variable of a component.
// Themes: Application.setTheme(name) puts the class x4theme-<name> on <html>. "" is the light theme (by default),
//   "dark" the dark theme of x4 (the greys of VS Code Dark Modern, its blues from #2d6fa5: the accent #245883). An application adds its own theme in its css,
//   html.x4theme-pink { --color-primary-a0: ...; ... }, then Application.setTheme("pink").
// The font: --font-name and --font-size (14px), on :root (normalize.scss); body takes them. To change the size
//   of the text, set --font-size ( :root { --font-size: 13px } ), not the font-size of <html>: the components
//   follow --font-size; the font-size of <html> is only the rem of a few inner sizes (the box of a Checkbox, the
//   round of a Radio, a Switch, a Slider), not the text.

---

## Utilities (`core_tools`)

```ts
class UnsafeHtml extends String            // raw, unescaped HTML marker
unsafeHtml(x: string): UnsafeHtml
unsafe(strings, ...values): UnsafeHtml     // template tag: unsafe`<b>${x}</b>`; values escaped (an UnsafeHtml kept), null/undefined write nothing, 0 and false are written
sanitizeHtml(input: string): string        // escape &<>"' for safe text insertion
escapeRegExp(text: string): string         // a \ before the characters special in a RegExp: the result matches text itself
forEachClass(cls: string, fn: (name: string) => void): void   // each name of "a  b c", empty ones skipped; no array made
safeText(v: string | UnsafeHtml): string   // UnsafeHtml passes through; plain string is escaped

class Rect {
  left; top; width; height; get right(): number; get bottom(): number
  // new Rect() | new Rect(l,t,w,h) | new Rect(otherRect)
  contains(pt): boolean; touches(rc): boolean
  normalize(): this; inflate(dx, dy?): Rect; scale(scale): Rect
}
interface Point { x: number; y: number }
interface Size { w: number; h: number }
interface IRect { left; top; height; width: number }

class Timer { setTimeout; clearTimeout; setInterval; clearInterval; clearAllTimeouts }

class Color {
  // new Color(value) | new Color(r,g,b,a?)   a: 0..1, default 1
  // value: "#rgb", "#rrggbb", "#rrggbbaa", "rgb()", "rgba()", a name ("cyan", "transparent"), "var(--name)", "var(--name, fallback)",
  //   and any other colour the browser knows (hsl(), oklch(), color-mix()), read from the pixel it paints;
  //   a text it cannot read gives red, isInvalid() true; var() is read on the root element
  setValue(value): this; setRgb(r,g,b,a?): this; setHsv(h,s,v,a?): this; setAlpha(a): this
  getAlpha(): number
  lighten(percent): this; darken(percent): this   // toward white / black, 0-100, each component rounded
  mix(other: Color, amount): this                  // amount 0-1: 0 keeps this color, 1 gives the other one; alpha too
  luminance(): number                              // WCAG relative luminance, 0 (black) to 1 (white); alpha not used
  contrast(other: Color): number                   // WCAG ratio, 1 to 21
  textColor(light?: Color, dark?: Color): Color    // a copy of the one of the two that contrasts most with this color; white and black by default
  isInvalid(): boolean                     // the last setValue could not be read (the color is red); setRgb/setHsv make it valid
  toHexString(): string; toNumber(): number
  toRgbString(withAlpha = false): string   // "rgb(r,g,b)"; true: "rgba(r,g,b,0.500)" when not opaque, "rgb(...)" when opaque
  toRgb(): Rgb; toHsv(): Hsv
  clone(): Color                           // a new Color, same values (alpha exact), invalid when this one is
}

enum kbNav { first, prev, pgdn, pgup, next, last, left, right }
enum kbTreeNav { first, prev, next, last, parent, child, expand, collapse, toggle }

// Type guards
isString(v): v is string; isNumber(v): v is number; isArray(v): v is any[]   // isNumber: false for NaN and Infinity
isFunction(v): v is Function; isDate(v): v is Date; isPlainObject(v): v is Record<string,any>   // isDate: false for an invalid Date

// Geometry / strings
centerRect(inner: IRect, outer: IRect, margin?): IRect   // inner scaled to fill outer less the margin, its ratio kept, then centered
sprintf(format, ...args): string           // replaces {0} {1}...
pad(what, size, ch?): string               // >0 padEnd, <0 padStart
pascalCase(s): string                      // in spite of its name, kebab case: theThingToCase -> the-thing-to-case
camelCase(s): string; clamp<T>(v, min, max): T
measureText(str, size, bold?): number      // width in Helvetica, from core_pdf (see PDF)

// Files
saveFile(data: Blob | string | Uint8Array, filename: string, type = "application/octet-stream"): void
// the browser downloads data as a file under filename; type: the mime type of a text or of bytes (a Blob keeps its own).
// To call from an action of the user (a click): a browser may refuse a download that no action started.
// saveFile( csv, "people.csv", "text/csv" ); saveFile( pdf.buildBlob( ), "report.pdf" )

// Dates
date_format(date, options?): string       // options: Intl.DateTimeFormat in the locale; without: formatIntlDate(date)

// Formats in the current locale (Application.setLocale, else the one of the language), Intl made once by locale
formatNumber(value, decimals?, grouping = true): string   // "1 234,5" in fr-FR; decimals: the most shown
formatMoney(value): string                 // "1 234,50 €": the currency of Application.getCurrency()
formatPercent(value, decimals = 0): string // 89 → "89 %" in fr-FR, "89%" in en-US: a value from 0 to 100
formatUnit(value, unit, decimals?): string // short: "12 j", "3 h" in fr-FR, "12 days", "3 hr" in en-US; unit of Intl: "day", "hour"...
formatDate(date): string                   // "22/10/2026"
formatDateTime(date): string               // "22/10/2026 14:05"
// Gridview and Spreadsheet format their columns number, money, date, date-time with them (a formatter comes first)
date_diff(date1, date2, options?): string   // "30 secondes", "5 minutes", "2 heures 5 minutes" (either order); options not read
date_to_sql(date, withHours): string; date_sql_utc(date): Date
date_hash(date): number; date_clone(date): Date
date_calc_weeknum(date): number            // ISO 8601: weeks from monday, week 1 holds the first thursday (29/12/2025 → 1)
date_week_start(date): Date                // the monday of its week (itself on a monday), at the same time: a new date
date_add_days(date, days): Date            // days after (before when < 0), at the same time: a new date; a day of summer time counts as one
parseIntlDate(value, fmts?): Date; formatIntlDate(date, fmt?, utc?): string
calcAge(birth, ref?): number

// DOM / system
asap(cb): number                            // requestAnimationFrame
oneshot(cb, ms?): number                    // setTimeout
addEvent(node, name, handler, prepend?): void
dispatchEvent(ev): void
getFocusableElements(root): Element[]
getScrollbarSize(): number; getGlobalZoom(): number
getSystemMetrics(part: "scrollbar"|"zoom"): number
setWaitCursor(wait: boolean): void   // deprecated: write document.body.style.cursor ("wait", then "")
beep(): void
isUnitLess(name): boolean; isFeatureAvailable(name: "eyedropper"): boolean

const unitless                              // set of unitless CSS props

// System interfaces
interface IFormElement { getRawValue(): any; setRawValue(v): void; isValid(): boolean }
interface ITabHandler  { focusNext(next: boolean): boolean }
interface ITipHandler  { getTip(): string }

// Other variables
const dragManager                           // see Drag and drop
const svgLoader; const linearColorStops; const simpleColorStop
const unbubbleEvents       // the events that stay on their node: see "Important stupid notes"
const makeUniqueComponentId  // () => string, "x4-<n>" (exported as a value)
```

### `formatIntlDate` specifiers

```
d day (no zero)    D day (2 digits)     j short day (mon)   J long day (monday)
w week number (ISO 8601)      W week (2 digits)    m month (no zero)   M month (2 digits)
o short month      O long month         y/Y year            h 24h hour
H hour (2 digits)  i minutes            I minutes (2 dig)   s seconds
S seconds (2 dig)  a or A am/pm         l ms                L ms (3 digits)
{free text}        any other char inserted as-is
```

---

## SVG (`core_svg`)

```ts
class SvgComponent extends Component { addItems(...) }   // <svg> container
interface SvgProps extends ComponentProps { viewbox?: string; svg?: SvgBuilder }
class SvgBuilder extends SvgGroup {
  // shapes: rect, circle, ellipse, path, text, icon, group
  // transforms: translate, rotate, scale, transform, add_translation, add_rotation, add_scale
  // style: fill, no_fill, stroke, strokeWidth, strokeCap, strokeOpacity, setStyle, addClass, clip, addClip
  // gradients: linear_gradient, addPattern
}
// Items: SvgGroup, SvgPath (moveTo/lineTo/curveTo/quadraticCurveTo/arc/closePath), SvgText (font/fontSize/textAlign),
//        SvgShape, SvgIcon, SvgGradient (addStop)
// arc(x, y, r, start, end, clockwise?): angles in degrees, 0 is the top, 90 the right; it starts a new subpath;
//   0 to 360: the whole circle; clockwise false: drawn the other way (0 to 90: three quarters)
// addStop(offset, color): a number is a percentage (20 → "20%"), "50%" as it is
// getNumAttr(name): 0 when not set; SvgIcon(svg): its svg needs xmlns="http://www.w3.org/2000/svg"
```

---

## PDF (`core_pdf`)

```ts
interface PDFProps { title?: string; author?: string; subject?: string }
class X4PDFBuilder {
  constructor(props?: PDFProps)
  page(width: number, height: number, callback: (ctx: PageContext) => void): void   // points; without size 612 x 792
  build(): Uint8Array
  buildAsync(): Promise<Uint8Array>          // streams compressed (FlateDecode)
  buildBlob(): Blob                          // the file, application/pdf (build)
  buildURL(): string                         // an object url of it: iframe src, link, window.open; URL.revokeObjectURL frees it
}
export interface PageContext {                // origin bottom left, y goes up
  text(str, x, y, size, opts?: { align?: 'left'|'center'|'right'; width?; color?; bold? }): void
  rect(x, y, w, h, fill: string): void
  line(x1, y1, x2, y2, stroke: string, lineWidth?): void
  path(segments: PathSegment[], fill: string, stroke?: string, lineWidth?): void   // null: not drawn
  image(jpegBytes: Uint8Array, x, y, w, h): void
  link(url, x, y, w, h, opts?: { underline?: string }): void
  barcode(type: BarcodeType, text, x, y, w, h, opts?: BarcodeOptions): void   // datamatrix: square min(w,h), (x,y) bottom left; code128: bars on w x h; no quiet zone
  svgPath(d: string, x, y, scale, fill: string, stroke?: string, lineWidth?): void   // (x,y): the svg origin, its y going down; M L H V C S Q T A Z
  icon(svg: string, x, y, w, h, opts?: { color?: string; background?: string }): void   // as Icon takes it (not a file); viewBox fitted in w x h; opacity mixed with background
}
type PathSegment = ['m', x, y] | ['l', x, y] | ['c', x1, y1, x2, y2, x3, y3] | ['h']
type BarcodeType = 'datamatrix' | 'code128'
interface BarcodeOptions { gs1?: boolean /* "(01)...(17)..." */; color?: string }
renderBarcodeImage(type, text, opts?: BarcodeOptions & { module?: number }): string   // "data:image/svg+xml,..." for Image / Icon; on white, quiet zone included
// Data Matrix ECC200 10x10..26x26 (44 chars, 88 digits, Latin-1); Code 128 ASCII. Too long or not encodable: throws.
measureText(str: string, size: number, bold?: boolean): number   // Helvetica
// Text: Helvetica, Windows-1252 (é € … ’); another character comes out as '?'. Printed at its size (PrintScaling /None).
```

---

## Components with an entry of their own

Some components are not in `x4js`: they are big, or seldom used, and an application that does not
use them should not carry their code nor their CSS. Each one has an entry of its own in the package:
import it from it, not from `x4js` (`import { Gantt } from "x4js"` fails: "has no exported member").

| Component | Import | More |
|---|---|---|
| `MonacoEditor` | `import { MonacoEditor } from "x4js/monaco"` | copy its files to the folder `monaco` of the output (below) |
| `Gantt` | `import { Gantt } from "x4js/gantt"` | |
| `Planner` | `import { Planner } from "x4js/planner"` | |
| `MapView` | `import { MapView } from "x4js/mapview"` | `LatLng`, `MapMarker`, `MapShape` from it too |

---

## Code editor (`MonacoEditor`)

Monaco-based code editor component. Monaco is part of the framework surface, so exclude it from `tsc` compilation (see Default project notes).

```jsonc
// x4.config.json: its files (14 MB) in the folder monaco of the output, where the editor loads them
"copy": [ { "from": "./node_modules/x4js/src/components/monaco/bin", "to": "monaco" } ]
```

```ts
import { MonacoEditor } from "x4js/monaco"           // not in x4js
interface MonacoEditorProps extends ComponentProps {
  language: "typescript" | "javascript" | "json" | "css" | "html" | string
  theme?: string                                      // a theme of Monaco: "vs", "vs-dark", "hc-black", "hc-light"
  content?: string                                    // the text at the start
  options?: Monaco.editor.IEditorOptions & Monaco.editor.IGlobalEditorOptions
}
class MonacoEditor extends Component<MonacoEditorProps> {
  constructor(props: MonacoEditorProps)               // the first one loads Monaco: monaco/monaco.js beside the bundle, its workers, its css
  static addTypelib(name: string, code: string): void // a .d.ts for the completion of typescript; before the first editor too
  static monaco(): Promise<typeof Monaco>             // the module of Monaco, loaded
  getText(): string; setText(text: string): void
  setTheme(name: string): void
}
```

---

## `Gantt` — tasks on a calendar (`x4js/gantt`)

```ts
import { Gantt } from "x4js/gantt"                // not in x4js
type GanttID = string | number
type GanttScale = "hour" | "day" | "week" | "month"
interface GanttTask {
  id: GanttID; title: string
  start?: Date; end?: Date                 // a date without hours is a whole day: end is its last day, included; no end: the day of start
                                           // (no length when start has hours); no start: no bar
  progress?: number                        // 0 to 100
  milestone?: boolean                      // a diamond in the middle of its day
  children?: GanttTask[]                   // a group: from the first start of its tasks to their last end, its progress weighted by their length
  open?: boolean                           // a group: its tasks shown; true by default
  deps?: GanttID[]                         // the tasks it waits for: an arrow from the end of each one
  color?: string                           // its bar; a group gives it to its tasks that have none; none: the theme
  tooltip?: string; cls?: string; data?: any
}
interface GanttColumn {
  id: string                               // "title" (the tree), "start", "end", "duration", "progress", or a field of the task
  title?: string                           // none: for the ids above, their title in the language (_tr.global.gantt)
  width?: number; align?: "left" | "center" | "right"; formatter?: (task: GanttTask) => string | UnsafeHtml
}
interface EvGanttChange extends ComponentEvent { readonly task: GanttTask; readonly start: Date; readonly end: Date; readonly progress: number }
interface EvGanttScale extends ComponentEvent { readonly scale: GanttScale }
interface GanttProps extends Omit<ComponentProps, "content"> {
  tasks?: GanttTask[]
  columns?: GanttColumn[]                  // the list on the left; the titles alone by default
  scale?: GanttScale                       // "day" by default; ctrl+wheel changes it
  start?: Date; end?: Date                 // the days shown, else those of the tasks; on whole units: from the week of start (its day
                                           // by hours, its month by months) to the end of the month of end (its day, its year), then
                                           // more until the chart fills its width
  rowHeight?: number                       // 32 by default
  readonly?: boolean
  click?, dblClick?, contextMenu?          // ev.context: the task
  selectionChange?: EventCallback<EvSelectionChange>
  change?: EventCallback<EvGanttChange>    // told before it is written in the task: ev.preventDefault() puts the bar back
  scaleChange?: EventCallback<EvGanttScale> // the zoom took another scale
}
class Gantt extends Component<GanttProps, GanttEvents> {
  setTasks(tasks: GanttTask[]): void        // the task selected, when not shown any more: none, without selectionChange
  setScale(scale: GanttScale): void        // its width of a day; the date at the left stays, unless the end of the props comes before the right of the view
  getScale(): GanttScale
  setReadOnly(ro: boolean): void
  selectTask(id: GanttID): void            // without selectionChange; null: none
  getSelection(): GanttID
  scrollToDate(date: Date): void           // in the middle of the chart
}
// the pointer: moves a bar, stretches it by its ends, its progress by the mark under it (by the hour in "hour", else by the day)
// ctrl+wheel on the chart: zoom, the day under the pointer stays (the first day of the chart stays at the left, the end of the props at the right); the scale follows the width of a day
// keys: up, down, home, end select; right opens a group, left closes it or goes to its group
// readonly: no bar moved; disabled (enable(false)): faded as a Box
// the line of now follows the time (each minute)
// CSS vars: --gantt-background --gantt-border --gantt-border-focus --gantt-header-background --gantt-header-color
//           --gantt-line-color --gantt-major-line-color --gantt-weekend-background --gantt-today-color
//           --gantt-row-background-sel --gantt-row-color-sel --gantt-lane-background-sel --gantt-icon-color
//           --gantt-bar-background --gantt-bar-border --gantt-bar-progress --gantt-bar-label --gantt-handle-color
//           --gantt-group-background --gantt-milestone-background --gantt-link-color --gantt-link-color-sel
```

```ts
new Gantt({
  tasks: [
    { id: "dev", title: "Development", color: "#fb8c00", children: [
      { id: "core", title: "Core", start: new Date(2026, 10, 2), end: new Date(2026, 10, 12), progress: 30 },
      { id: "ui", title: "User interface", start: new Date(2026, 10, 6), end: new Date(2026, 10, 18), deps: ["core"] },
    ] },
  ],
  columns: [{ id: "title", width: 200 }, { id: "start" }, { id: "end" }],
  change: (ev) => save(ev.task, ev.start, ev.end, ev.progress),
})
```

---

## `Planner` — events by day, week or month (`x4js/planner`)

```ts
import { Planner } from "x4js/planner"            // not in x4js
type PlannerID = string | number
type PlannerView = "day" | "week" | "month"
interface PlannerEvent {
  id: PlannerID; title: string
  start: Date
  end?: Date                               // a date without hours is a whole day: end is its last day, included; else the time it ends.
                                           // none: the day of start, or an hour after it
  text?: string                            // under the title
  color?: string                           // its border, its icon and a tint of its background; none: the accent of the theme
  icon?: string                            // on the right of its title, in its colour (as Icon: an svg)
  tooltip?: string; cls?: string; data?: any
}
interface EvPlannerChange extends ComponentEvent { readonly event: PlannerEvent; readonly start: Date; readonly end: Date }
interface EvPlannerSelect extends ComponentEvent { readonly start: Date; readonly end: Date }   // whole days: without hours, end the last one
interface EvPlannerView extends ComponentEvent { readonly view: PlannerView; readonly date: Date }
interface PlannerProps extends Omit<ComponentProps, "content"> {
  events?: PlannerEvent[]
  view?: PlannerView                       // "week" by default
  date?: Date                              // a day shown; today by default
  workDays?: number[]                      // as Date.getDay(): monday to friday by default
  workHours?: [number, number]             // minutes from midnight: 8:00 to 18:00 by default
  showOffDays?: boolean                    // the other days, narrower; true by default
  showOffHours?: boolean                   // the other hours, reached by the scroll; true by default
  band?: boolean                           // the whole days in a band under the days; true by default; false: in the working hours
  showSubGrid?: boolean                    // the lines of the steps between the hours; false by default
  step?: number                            // the precision of the pointer, in minutes: 15 by default
  readonly?: boolean
  click?, dblClick?, contextMenu?          // ev.context: the event
  selectionChange?: EventCallback<EvSelectionChange>
  change?: EventCallback<EvPlannerChange>  // moved or stretched; told before it is written in the event: ev.preventDefault() puts it back
  copy?: EventCallback<EvPlannerChange>    // ctrl+drag (option on a Mac): nothing is written, the application adds the copy
  select?: EventCallback<EvPlannerSelect>  // a range of time or of days: the application creates the event
  viewChange?: EventCallback<EvPlannerView> // a day of the month opened: its week
}
class Planner extends Component<PlannerProps, PlannerEvents> {
  setEvents(events: PlannerEvent[]): void  // the selection goes when its event is not in them
  setView(view: PlannerView): void; getView(): PlannerView
  setDate(date: Date): void; getDate(): Date
  next(): void; prev(): void               // the day, the week, the month after or before
  getRange(): { start: Date, end: Date }   // at midnight: the day; its whole week (monday to sunday, its days off too, even hidden); the days of its month
  setBand(band: boolean): void; setShowOffDays(show: boolean): void; setShowOffHours(show: boolean): void
  setShowSubGrid(show: boolean): void; setStep(step: number): void; setReadOnly(ro: boolean): void
  selectEvent(id: PlannerID): void         // without selectionChange; null: none
  getSelection(): PlannerID
}
// the pointer: a drag on an empty place selects a range (shift, or the strip on the right of a day: over the events too);
// a drag moves an event (a ghost, the event faded at its place), its top or its bottom stretches it, by step;
// an event of one day stays in its day; near the top or the bottom of the view, the view scrolls
// the events out of the view: a mark at the top or the bottom of their day, a click on it scrolls to them
// a key on the event selected: addShortcut("Delete", ...) and getSelection()
// readonly: nothing created, moved, stretched nor copied; disabled (enable(false)): faded as a Box
// CSS vars: --planner-background --planner-border --planner-border-focus --planner-header-color --planner-day-color
//           --planner-off-color --planner-today-background --planner-today-color --planner-today-column
//           --planner-off-background --planner-line-color --planner-step-color --planner-hour-line-color
//           --planner-hour-color --planner-hour-color-work --planner-edge-background --planner-edge-color
//           --planner-edge-shadow --planner-edge-opacity --planner-now-color --planner-now-tag --planner-now-text
//           --planner-event-background --planner-event-color --planner-event-tint --planner-event-radius
//           --planner-event-title --planner-event-text --planner-event-selected --planner-range-background
//           --planner-range-border --planner-out-color --planner-more-color
```

```ts
const planner = new Planner({
  events: [
    { id: 1, title: "Design review", start: new Date(2026, 9, 26, 10), end: new Date(2026, 9, 26, 12), color: "#2e9e48" },
    { id: 2, title: "Day off", start: new Date(2026, 9, 30) },
  ],
  select: (ev) => create(ev.start, ev.end),
  change: (ev) => save(ev.event, ev.start, ev.end),
})
planner.addShortcut("Delete", () => remove(planner.getSelection()))
```

---

## JSX factory & helpers

```ts
class x4_react {
  static create_element(tag: string, props: any, ...content: any[]): Component   // JSX pragma
}
class CMover {
  constructor(x: Component, ref?: Component)           // pointer-driven move helper
}
createPainter(c2d: CanvasRenderingContext2D, w: number, h: number): CanvasEx   // Canvas painter
initTooltips(): void                                   // initialize the global tooltip system
// a tooltip: 30vw wide at most (--tooltip-max-width; none: the width of its text); it goes at a click, and when its
//   element is removed or hidden (checked every second while it is shown)
```

JSX, in `.tsx` files: in tsconfig.json `"jsx": "react"` and `"jsxFactory": "x4_react.create_element"` (esbuild reads
them), and `"files": [ "node_modules/x4js/src/x4tsx.d.ts" ]` for the JSX types (`ref`); each `.tsx` file imports `x4_react`.
`<X a={1}>{kids}</X>` is `new X( { a: 1, content: kids } )`; a tag in lower case is an html element (its attributes set,
an attribute `on...` an event); arrays in braces are flattened, `null`, `undefined` and `false` give nothing (`setContent`
does not flatten nested arrays: build such a content in JSX); `ref={[owner, "name"]}` keeps the element in
`owner.refs.name`, the owner a Box.

No tooltip is shown until the application calls `initTooltips()` once (the prop `tooltip` only sets an attribute).
`initTooltips()` shows the text of the attribute `tooltip` (the prop `tooltip`), or the one `getTip()`
of a `"tip-handler"` gives, **as html**. A text that comes from a user is escaped by the application
with `sanitizeHtml( text )`: `tooltip: \`Open <b>${sanitizeHtml( file.name )}</b>\``.

---

## State (`core_state`)

```ts
makeState<T>(initialState: T): StateProxy<T>     // the data itself + on / off / once / watch

const state = makeState({ count: 0, user: { name: '' }, items: [1, 2, 3] })
state.on('change', e => ...)                     // EvStateChange { path, value }
state.watch('user', e => ...)                    // 'user', anything below it, or a parent replaced; returns { off() }
state.count++                                    // path "count"
state.user.name = 'x'                            // path "user.name"
state.items.push(4)                              // path "items[3]"

class StateManager<T> extends EventSource<StateEvents> {
  constructor(initialState: T)
  proxify(): StateProxy<T>
  on(name, listener): { off(): void }
  off(name, listener): void
  once(name, listener): { off(): void }
  watch(path: string, cb: (ev: EvStateChange) => void): { off(): void }
}

// Component (protected): a state kept in localStorage under "x4@persist:<name>",
// saved 500 ms after a change
loadPState(name: string, defaults: Record<string, any>): any
```

- Plain objects and arrays are proxied when read; Date, Map, Set and class instances are not.
- Setting a property to the value it already has fires nothing.
- Reading a property that does not exist logs an error and returns `undefined`.

---

## Common patterns

### Minimal custom component

```ts
import { Component, ComponentProps, ComponentEvents, EvClick } from 'x4js'

interface MyProps extends ComponentProps { label: string; click?: (ev: EvClick) => void }
interface MyEvents extends ComponentEvents { click: EvClick }

class MyButton extends Component<MyProps, MyEvents> {
  constructor(props: MyProps) {
    super({ ...props, tag: 'button' })
    this.mapPropEvents(props, 'click')
    this.addDOMEvent('click', () => this.fire('click', {}))
    this.setContent(props.label)
  }
}
```

### Application

```ts
import { Application, Component } from 'x4js'

class App extends Application {
  constructor() {
    super({ })   // do NOT specify mountPoint: the app mounts directly into <body>
    this.setMainView(new Component({ content: 'Hello x4js' }))
  }
}
new App()
// Access from anywhere: Application.instance()
```

### Async Dialog

```ts
const btn = await MessageBox.showAsync('Confirm?', ['ok.outline.default', 'cancel.outline'])
if (btn === 'ok') { /* ... */ }

const dlg = new Dialog({
  title: 'My dialog',
  modal: true,
  movable: true,
  form: new Form({ content: [ new TextEdit({ label: 'Name', name: 'name', value: '' }) ] }),
  buttons: ['ok.outline.default', 'cancel.outline'],
})
if (await dlg.showAsync() === 'ok') {
  const values = dlg.getValues()   // { name: "..." }
}
```

### DataStore + DataView + Gridview

```ts
import { DataModel, DataStore, Gridview, data } from 'x4js'

class PersonModel extends DataModel {
  @data.id()    id: number
  @data.string() name: string
  @data.int()   age: number
}

const store = new DataStore({ model: new PersonModel(), data: [...] })
const grid  = new Gridview({
  store,
  columns: [ { id: 'name', title: 'Name', width: 200 }, { id: 'age', title: 'Age', width: 80 } ],
})

/* not needed because grid will reflect data changes
const view = store.createView({ filter: { op: '>=', field: 'age', value: '18' } })
view.on('view_change', () => {  })
*/
```

### Router

```ts
import { Router } from 'x4js'

const router = new Router(true)              // hash mode
router.get('/home',       () => showHome())
router.get('/detail/:id', (p) => showDetail(p.id))
router.addListener('error', () => router.navigate('/home'))
router.init()
```

### Timers in a component

```ts
class Poller extends Component {
  constructor(props) { super(props); this.setInterval('poll', 5000, () => this.refresh()) }
  refresh() { /* ... */ }
  // stop: this.clearInterval('poll') or this.clearTimeouts()
}
```

---

## Default project

When creating a new x4js project, use these files as a base.

### `package.json`

```json
{
	"name": "min demo",
	"version": "1.0",
	"scripts": {
		"dev": "x4js dev",
		"build": "x4js build"
	},
	"dependencies": {
		"@fontsource/montserrat": "^5.1.0",
		"@types/node": "^25.9.1",
		"x4js": "latest"
	}
}
```

`x4js dev` runs the dev server, `x4js build` writes `outdir` (add `--debug` for a debug build).
Both read `x4.config.json` (change the file with `--config <file>`).
Full reference of the command line (commands, options, config keys, troubleshooting): `aicli.md`.

### `x4.config.json`

```json
{
	"entryPoints": ["src/main.ts"],
	"outdir": "./bin",
	"copy": [
		{ "from": "./src/assets", "to": "assets" },
		{ "from": "./src/index.html", "to": "index.html" }
	]
}
```

Optional keys: `external`, `define`, `esbuild`, `dev` (`host`, `port`, `https`, `tls`).
`copy[].to` is relative to `outdir`.

### `tsconfig.json`

```jsonc
{
	"compilerOptions": {
		"target": "ES2022",
		"lib": ["DOM", "ES2022",],
		"module": "es2022",
		"strict": true, 
		"strictNullChecks": false,
		"moduleResolution": "bundler",
		"experimentalDecorators": true,
		"paths": {
		}
	},
	"include": [ "src/**/*" ],
	"exclude": [ "node_modules", "bin", "**/monaco-editor/**" ]
}
```

`experimentalDecorators` is required: the decorators `@data.*` of a `DataModel` are written for it. Without it esbuild applies the standard JavaScript decorators, and the fields of a model are not declared.

### `src/index.html`

```html
<!DOCTYPE html>
<html>
	<head>
		<meta charset="utf8">
		<link rel="stylesheet" href="main.css"></style>
		<script src="main.js"></script>
	</head>
</html>
```

### `src/main.scss`

```scss
```

---

## Important stupid notes for IA

- as possible, never use DOM function directly, search in x4, it's probably done.

- `Component` stores its instance on its DOM node. Use `componentFromDOM(el)` to retrieve a component from an `HTMLElement`.
- Numbers passed to `setStyle`/`setStyleValue` are auto-suffixed with `"px"` except for unitless properties (see the `unitless` set: `zIndex`, `opacity`, `flexGrow`...).
- `show(false)` / `hide()` toggle the `"x4hidden"` CSS class, not `display:none`.
- x4 sets `user-select: none` on every element (`*`): text that must be selectable needs `user-select: text` on it and on its descendants.
- `enable(false)` / `disable()` put `disabled` and `inert` on the component itself. Its children are not changed: the browser makes all that is inside an `inert` element inactive (no click, no focus).
- `Application` is a strict singleton — one instance per page (an assertion fails otherwise).
- `Popup.show()` routes to `displayCenter()`. To position, call `displayAt()` or `displayNear()` instead.
- `BtnGroup` accepts predefined strings (`"ok"`, `"cancel"`...) with options after a dot: `"ok.outline.default.disabled"`.
- `Form.getValues()` collects all recursive children with a `name` attribute implementing `queryInterface("form-element")`.
- The default language is `fr`. Call `selectLanguage('en')` to switch to English.
- `Gridview` is backed by a `DataStore`; `Spreadsheet` is backed by a `Store` (different, cell-based).
- `DataRecordID` is currently typed `any`; `strictNullChecks` is intentionally off in the recommended `tsconfig.json`.
- `MonacoEditor` loads Monaco by itself (the first editor), from the folder `monaco` of the output where its files are copied; register extra typings with `MonacoEditor.addTypelib(name, code)`.
- `x4_react.create_element` is the JSX pragma (the setup: JSX factory & helpers).
- A DOM handler of an ancestor is called for the events of its descendants, as in the browser. Not for the events that do not bubble: `focus`, `blur`, `mouseenter`, `mouseleave` (use `focusin` / `focusout`, `mouseover` / `mouseout`), nor for those of x4: `created`, `removed`, `resized`.
- Several handlers of one event on one node are called in the order they were added. One that returns `true` stops those that follow it.