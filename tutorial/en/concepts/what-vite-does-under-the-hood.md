# What Vite does under the hood

> Used in: [Step 01](../build/01-manual-setup-and-primitives.md)

## The question

Browsers understand ES modules natively. So why do we install a tool at all, and what does
`npm run dev` actually do that a simple file server would not?

## Mental model

Vite has **two completely different jobs**, one per script:

| | `npm run dev` | `npm run build` |
|---|---|---|
| Goal | Fast feedback while you code | Small, fast files for real users |
| What it serves | Your source files, one module per request | A few bundled, minified files in `dist/` |
| Bundling | **No** – the browser loads modules natively | **Yes** – done by Rolldown, Vite 8's bundler |
| Extras | Hot Module Replacement, rewrites bare imports | Hash file names, source maps, tree-shaking |

### Development: a smart file server

1. The browser requests `/` → Vite sends `index.html`, with one extra script injected:
   `/@vite/client`. That client opens a WebSocket back to Vite – the `[vite] connecting…` and
   `[vite] connected.` lines in your console.
2. The browser sees `<script type="module" src="/src/main.js">` and requests `main.js`.
3. `main.js` imports `./data/menu.js` → the browser requests it. And so on, one request per module.
4. Vite transforms each file on the fly when needed: it rewrites bare imports (`'some-package'`)
   to real URLs and could compile CSS or other formats. Our plain JavaScript passes almost unchanged.
5. When you save a file, Vite tells the client over the WebSocket, and the page updates.

### Production: a bundler

`vite build` starts at `index.html`, follows every `import`, and writes:

```text
dist/index.html
dist/assets/index-<hash>.js       ← all our modules in one file, minified
dist/assets/index-<hash>.js.map   ← source map (we enabled it)
```

- **Bundling** saves round trips: one request instead of one per module.
- **Tree-shaking** drops exports nobody imports.
- **Content hashes** in file names let servers cache files forever: new content, new name.

## Minimal example

You can watch both modes yourself:

```bash
npm run dev       # then: developer tools → Network tab → reload: main.js, menu.js, money.js …
npm run build     # look at the files in dist/
npm run preview   # serves dist/ – Network tab shows a single index-<hash>.js
```

## How BiteTrack uses it

- `index.html` lives in the project **root** because it is Vite's entry point.
- `vite.config.js` makes every relied-upon setting explicit: fixed ports with `strictPort`,
  `build.target: 'es2022'`, source maps.
- We have **no runtime dependencies**, so the bundle in `dist/` contains only our own code
  (about 3 kB in Step 01).
- Vite is a `devDependency`: it never reaches the user's browser.

## Common pitfalls

- **Treating `npm run dev` as production.** The dev server is unoptimised and not hardened. Deploy
  the contents of `dist/`.
- **Silent port changes.** By default Vite moves to the next free port if 5173 is taken. We set
  `strictPort: true` so the URL you expect is always the URL you get.
- **Absolute paths.** `/src/main.js` means "from the project root" in development and is rewritten
  during the build. Paths to files that must not be processed go into `public/` (Step 03).
- **Expecting Vite to fix missing extensions in Node.** Vite resolves `./menu` during development;
  Node does not. Always write `./menu.js`.
