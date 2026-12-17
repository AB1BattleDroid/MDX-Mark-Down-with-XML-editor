# MDX-Mark-Down-with-XML-editor
MDX is a more efficient document format the .docx

[Click here to view](https://ab1battledroid.github.io/MDX-Mark-Down-with-XML-editor/)

# A Custom MDX Document Engine & WYSIWYG Editor

A Git-friendly document format and vanilla JavaScript + Tiptap editor system that pairs XML-style document configuration and layout containers with Markdown/GFM, custom symbol delimiters, relative font-size steps, and automatic multi-page pagination.

---

## Project Structure

```text
mdx-document-engine/
├── index.html                  # Entry page for the vanilla JS + Tiptap editor
├── main.js                     # Editor initialization, toolbar actions, and source toggle
├── mdxNodes.js                 # Custom Tiptap nodes (pageBreak, sizeStep)
├── mdxCodec.js                 # Source loader and serializer for the editor
├── mdx-engine-browser.js       # Browser-safe parser and HTML generator (no Node fs)
├── mdx-engine.js               # Node script version with file output support
├── vite.config.js              # Vite configuration (base: './' for GitHub Pages)
├── package.json                # Dependencies and npm scripts
└── .github/
    └── workflows/
        └── deploy.yml          # GitHub Actions workflow for GitHub Pages deployment
```

---

## Quickstart

### 1. Install Dependencies
```bash
npm install
```

If you are setting up a fresh project from scratch with vanilla JavaScript and Tiptap core (no React required):
```bash
npm install @tiptap/core @tiptap/pm @tiptap/starter-kit
npm install -D vite
```

### 2. Run Locally
Start the Vite development server:
```bash
npm run dev
```

To test the production bundle locally:
```bash
npm run build
npm run preview
```

### 3. Deploy to GitHub Pages
1. Ensure `vite.config.js` sets `base: './'` so relative assets resolve properly on project subpaths.
2. Push your changes to the `main` branch with `.github/workflows/deploy.yml` configured to build `dist/` and upload the Pages artifact.
3. In your GitHub repository settings, go to **Settings -> Pages** and set **Source** to **GitHub Actions**.

---

## Document & Layout Tags

### `<Document>`
Defines default typography settings for the document.

```xml
<Document font="Arial" size="10pt">
  <!-- <Style>, <Image>, <Page>, and content -->
</Document>
```

* `font` (optional, default `"Arial"`): Base font family.
* `size` (optional, default `"10pt"`): Base font size.

### `<Style>`
Defines formatting rules and interactive/print behaviors. Only `font` and `size` are required.

```xml
<Style font="Georgia" size="13pt" target="^" />
<Style font="Arial" size="10pt" target="$" copyable />
<Style font="Arial" size="10pt" target="&" print="hide" />
<Style font="Times New Roman" size="10pt" target="~" type="quote" lineHeight="1.8" hangingIndent="0.4in" />
<Style font="Arial" size="9pt" target="_" type="line" role="footer" align="center" />
```

* `font` (required): Font family name.
* `size` (required): Font size (for example, `"10pt"` or `"13pt"`).
* `target` (optional): Symbol marker such as `"^"`, `"$"`, `"&"`, `"~"`, `"|"`, `"_"`, or `"#"`.
* `type` (optional, default `"line"`): `"line"` for line-level rules or `"quote"` for paired quote spans/blocks.
* `role` (optional): `"header"` or `"footer"` (supports `|` column splits and `{{page}}` / `{{pages}}` counters).
* `align` (optional): `"left"`, `"center"`, or `"right"`.
* `lineHeight` / `line-height` (optional): Line spacing (for example, `"1.5"` or `"1.8"`).
* `indent` (optional): First-line indentation (for example, `"0.25in"`).
* `hangingIndent` / `hanging-indent` (optional): Hanging indentation for reference lists and bibliographies (for example, `"0.4in"`).
* `weight` (optional, default `"normal"`): Font weight.
* `copyable` (optional flag): Adds a Copy button and clipboard helper.
* `collapsible` (optional flag): Wraps block content in `<details>` and `<summary>`.
* `badge` (optional): Badge background color.
* `highlight` (optional): Inline highlight background color.
* `print="hide"` (optional): Hides the element when printing (`@media print`).

### `<Image>` and `[img:id]`
Registers image definitions and places them in the body with `[img:id]`.

```xml
<Image
  id="emblem"
  mode="block"
  align="center"
  width="48px"
  height="48px"
  gap="0.15in"
  caption="Figure 1: Status indicator"
  data="data:image/svg+xml;utf8,..."
/>
```

Reference it in content using:

```text
[img:emblem]
```

* `id` (required): Identifier used by `[img:id]`.
* `data` (required): Image URL or data URI.
* `mode` (optional, default `"block"`): `"inline"`, `"block"`, `"wrap-left"`, or `"wrap-right"`.
* `width` / `height` (optional, default `"auto"`): Image dimensions.
* `align` (optional, default `"left"`): `"left"`, `"center"`, or `"right"` for block placement.
* `gap` (optional, default `"0.15in"`): Float margin spacing for wrapped images.
* `caption` (optional): Optional caption rendered below or inline with the image.

### Pages & Layout Containers
* `<Page size="letter" padding="0.75in"> ... </Page>`: Defines a letter-sized page container. If omitted, content is wrapped in a default letter page for pagination.
* `</>` (on its own line): Inserts an explicit page break.
* `<Grid cols="{2}" gap="0.25in"> ... </Grid>`: Multi-column CSS grid container.
* `<CalloutBox border="1px solid #cbd5e1"> ... </CalloutBox>`: Bordered callout container.
* `<PinnedBottom> ... </PinnedBottom>` and `<Spacer/>`: Bottom-anchored footer and flexible spacing helpers.

---

## Custom Inline & Delimiter Syntax

### Relative Font-Size Modifiers (`<+ ... >` / `<- ... >`)
Adjusts font size relative to surrounding text by `1pt` per `+` or `-` symbol:

```text
<+ Larger text >
<++ Even larger text >
<- Smaller text >
<-- Two steps smaller >
```

### Paired Symbols & Compound Delimiters
Matches opening and closing delimiters cleanly, including nested size steps and combined markers like `$&`:

```text
^ Styled text ^
$& Combined copyable + print-hidden text $&
^ $&<-- Nested size inside combined style >$& ^
```

### Escaping Special Characters
Prefix characters with a backslash (`\`) to render them literally (for example, `\#` outputs a literal `#` instead of a heading).

---

## Markdown & GFM Support

* **Headings:** `#` through `######` (unless `#` is overridden by a line `<Style target="#" type="line" />`).
* **Emphasis:** `**bold**`, `__bold__`, `*italic*`, `_italic_`, and `~~strikethrough~~`.
* **Lists & Task Lists:** Unordered lists (`-`, `*`, `+`), ordered lists (`1. `, `2. `), and task lists (`- [ ]`, `- [x]`).
* **Tables & Alignment:** GFM pipe tables with column alignment (`:---` left, `:---:` center, `---:` right).
* **Links, Images, & Autolinks:** `[label](url "title")`, `![alt](url "title")`, and bare `http(s)` URLs.
* **Footnotes:** Inline `[^1]` references paired with `[^1]: Footnote text` definitions.
* **Dividers, Line Breaks, Paragraphs, & Code:** `---` or `***` horizontal rules, two trailing spaces for `<br />`, automatic `<p>` wrapping for prose paragraphs, inline `` `code` ``, and fenced ```` ```code``` ```` blocks.

---

## Pagination & Editor Architecture

* **Automatic Pagination & Page Counters:** Flowing blocks that exceed a `.page` container's height—or hit a `</>` page break—continue onto subsequent pages, repeating headers/footers and resolving `{{page}}` and `{{pages}}` placeholders.
* **Editor Integration:** Uses Tiptap (`@tiptap/core`) with custom `pageBreak` and `sizeStep` nodes so you can edit visually on a page canvas or switch to raw source mode.
