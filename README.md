<picture>
	<source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/rlibre/x4/main/logox4-v3-dark.svg">
	<img src="https://raw.githubusercontent.com/rlibre/x4/main/logox4-v3.svg" alt="x4 logo" width="96">
</picture>

# x4js

**Build applications. Not markup.**

A TypeScript framework designed to make application development fast and straightforward.

A complete UI toolkit, application services, development tools and integrated AI assistance. Everything is designed to work together, so you can start building your application immediately.

TypeScript · Web + Desktop · MIT

[Home page](https://x4js.org) · [Getting started](https://x4js.org/doc/en/getting-started/) · [Documentation](https://x4js.org/doc/en/) · [Gallery](https://x4js.org/doc/gallery/) · [API reference](https://rlibre.github.io/x4/index.html) · [llms.txt](https://x4js.org/llms.txt)

## Get started in minutes

x4 ships with ready-to-use project templates for **Web, Electron and Wails applications**, so you can start building immediately without setting up the development environment yourself.

```sh
npx x4js create my-app
cd my-app
npm run dev
```

`x4js create` installs the dependencies. `npm run dev` serves the application and rebuilds it on every change.

Build for production:

```sh
npm run build
```

Or add x4 to an existing project:

```sh
npm install x4js
```

## Build applications, not infrastructure

x4 provides the components, services and tools needed to build professional applications from the start.

There is no need to select, assemble and maintain a collection of unrelated libraries before writing your application.

The framework covers user interfaces, data management, application state, navigation, events, styling, internationalization and development tooling.

## A familiar way to build software

If you come from C++, C#, Java, Delphi or another object-oriented language, you'll feel at home.

Components are objects, properties are properties, methods are methods, and events behave as you'd expect.

**No new programming paradigm to learn. No need to rethink the way you build software.**

Use the concepts you already know, with TypeScript and the web platform.

Components are persistent instances. Create them, keep references, call methods and listen to events.

```ts
import { BoxProps, Button, Gauge, Label, VBox } from "x4js";

interface DevicePanelProps extends BoxProps {
	name: string;
}

class DevicePanel extends VBox<DevicePanelProps> {
	constructor( props: DevicePanelProps ) {
		super( props );

		this.setContent( [
			new Label( { text: props.name } ),
			new Gauge( { min: 0, max: 100 } ),
			new Button( { label: "Restart" } ),
		] );
	}
}
```

Real DOM, updated directly. No virtual DOM or render loop.

## A small mental model

Use the language and the browser when they already solve the problem. Add framework concepts only where they are needed.

- **Components** — persistent TypeScript objects associated with real DOM elements.
- **State** — observable application state through `Proxy`. Read and mutate ordinary JavaScript data: `state.count++`.
- **Events** — typed, explicit communication between components and objects: `button.on( "click", ... )`.
- **Global messages** — application-wide communication through `Application.fireGlobal`. Transport can be local or remote without leaking into the views.
- **Data** — models, stores and views with filtering, sorting and change notifications.

## A complete UI toolkit. Not just primitives.

x4 ships with more than 50 components, their CSS foundation and a theme system based on CSS variables.

| Category | Components and features |
|---|---|
| Layout | `HBox`, `VBox`, `Tabs`, `DockingView` |
| Forms | `Form`, `Dialog`, `TextEdit`, `Combobox` |
| Controls | `Button`, `ColorPicker`, `Calendar` |
| Data | `Gridview`, `Spreadsheet`, `Treeview`, `PropertyGrid` |
| Visualization | `Chart`, `Gauge`, `Timeline` |
| Specialized interfaces | Gantt, Planner, MapView, Monaco editor |
| Interactions | Drag & drop, clipboard, keyboard handling |
| Documents | PDF generation, Markdown-to-PDF, SVG, barcodes |
| Application services | Routing, internationalization, local storage, global messaging |

Explore the [interactive gallery](https://x4js.org/doc/gallery/) to see components in action, alongside their TypeScript code.

### Create your own components

Your own controls use exactly the same component model as the built-in ones.

A custom component is just a TypeScript class with the lifecycle and DOM you need.

```ts
import { Component, ComponentProps } from "x4js";

interface StatusBadgeProps extends ComponentProps {
	text: string;
}

class StatusBadge extends Component<StatusBadgeProps> {
	constructor( props: StatusBadgeProps ) {
		super( props );
		this.setContent( props.text );
	}
}
```

Third-party UI components can also live alongside x4 components. There is only one browser DOM.

### Styling and themes

Component styles, layouts, visual states and theming are part of x4.

The default theme is usable as-is. CSS variables keep customization direct.

Switch to the dark theme:

```ts
Application.setTheme( "dark" );
```

## JSX when it helps. Same runtime.

JSX is optional syntax, not an application architecture.

Use object construction for directness, JSX for readable trees. Both create x4 components and real DOM.

```ts
// Objects
this.setContent( [
	new Label( { text: "Temperature" } ),
	new Gauge( { min: 0, max: 100 } ),
] );
```

```tsx
// JSX
this.setContent(
	<VBox>
		<Label text="Temperature" />
		<Gauge min={0} max={100} />
	</VBox>
);
```

To enable JSX, add the following options to `tsconfig.json`:

```json
{
	"compilerOptions": {
		"jsx": "react",
		"jsxFactory": "x4_react.create_element"
	}
}
```

Then import the JSX factory in your `.tsx` file:

```ts
import { x4_react } from "x4js";
```

No React runtime is required.

## AI-assisted development, built in

AI integration is part of x4, not an external addition.

The framework provides dedicated resources so AI coding tools can work with its actual API, understand its architecture and generate idiomatic application code.

Four files ship with the npm package, in `node_modules/x4js/`:

- [aicontext.md](https://github.com/rlibre/x4/blob/main/aicontext.md) — compact API reference generated from the source code, with exact signatures.
- [aiguide.md](https://github.com/rlibre/x4/blob/main/aiguide.md) — development patterns, framework conventions and common mistakes to avoid.
- [aicoding.md](https://github.com/rlibre/x4/blob/main/aicoding.md) — how the code is written: layout, comments and naming.
- [aicli.md](https://github.com/rlibre/x4/blob/main/aicli.md) — command-line tools and project configuration.

### Claude Code

A dedicated plugin automatically provides the assistant with the framework's resources from your project.

```sh
claude plugin marketplace add rlibre/x4
claude plugin install x4js@rlibre
```

### Other AI assistants

The framework's AI resources are also available online:

- [llms.txt](https://x4js.org/llms.txt)
- [llms-full.txt](https://x4js.org/llms-full.txt)

The developer and the AI work with the same framework, the same components, the same APIs, the same programming model and the same coding conventions.

## Web and desktop

The same UI programming model works for browser-based applications and desktop applications using Electron or Wails.

x4 is particularly suited to software people work in:

- Business and management applications
- Industrial tools
- Engineering software
- Monitoring and control systems
- Data-intensive applications
- Dashboards
- Desktop-style interfaces

Data grids, spreadsheets, docking interfaces, forms, charts and specialized controls are part of the framework, not features you have to build yourself.

## Fast feedback. Simple tooling.

The development tools are included.

- `x4js create` — create a project from a ready-to-use template.
- `x4js dev` — development server with automatic rebuild and live reload.
- `x4js build` — production build.

Style changes are applied without reloading the page.

TypeScript, bundling and styles are handled by the integrated tooling.

See [aicli.md](https://github.com/rlibre/x4/blob/main/aicli.md) for command-line options and project configuration.

## Ship only what you use

The npm package ships TypeScript sources.

Your bundler sees x4 and your application in the same module graph, so ordinary tree-shaking can remove components you never import.

Measured with x4js 2.3.32, for an application that only displays a `Button`, built with `x4js build`:

| | Uncompressed | Gzip |
|---|---:|---:|
| JavaScript | 65 KB | 23 KB |
| CSS | 123 KB | 22 KB |

The stylesheet includes the styles of every component.

## Minimal dependencies

x4 has only two package dependencies:

- **esbuild** — bundling, development server and builds.
- **esbuild-sass-plugin** — SCSS styles.

Both are related to development and build tooling. The framework's application functionality does not rely on third-party runtime libraries.

## Documentation

Documentation is available at [x4js.org](https://x4js.org), for both developers and AI coding tools.

| Resource | Description |
|---|---|
| [Getting started](https://x4js.org/doc/en/getting-started/) | Create and run your first application |
| [Developer manual](https://x4js.org/doc/en/) | Application structure, programming model, components, layouts, events and services |
| [API reference](https://rlibre.github.io/x4/index.html) | Searchable API documentation generated from the TypeScript sources |
| [Interactive gallery](https://x4js.org/doc/gallery/) | Live component demonstrations with their source code |
| [AI documentation](https://x4js.org/llms-full.txt) | API context, development guidelines and tooling documentation |

The developer manual is available in English and French.

## z4js: the same idea, server side

*In development.*

[z4js](https://z4js.org) is the backend counterpart of x4js, designed to provide a complete full-stack development environment.

It follows the same principles: familiar TypeScript programming, integrated functionality, minimal dependencies and dedicated AI resources.

z4js includes:

- HTTP endpoints and typed request handling
- Authentication, sessions and access rights
- Input validation and controlled file uploads
- PostgreSQL and SQLite
- Database migrations
- Background workers and task management
- WebSockets and real-time notifications
- Logging and OpenAPI generation

Secure by default.

Together, x4 and z4js aim to cover the development of complete applications, from the user interface to the database, within a coherent TypeScript environment.

[z4js.org](https://z4js.org) · [z4js on GitHub](https://github.com/rlibre/z4js)

## License

MIT — see [LICENSE](https://github.com/rlibre/x4/blob/main/LICENSE).

**Type less framework. Build more application.**
