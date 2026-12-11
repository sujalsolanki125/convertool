# Converto

Converto converts Markdown and AI-generated content into HTML, DOCX, and PDF documents. It supports tables, code blocks, highlights, images, KaTeX equations, document metadata, optional page numbers, color/BW themes, and browser draft persistence.

## Runtime

- Next.js 15 App Router
- React 19
- Node.js server routes
- TypeScript
- Marked for Markdown parsing
- KaTeX for equation rendering
- JSDOM for HTML parsing
- JSZip for DOCX packages
- `mathml2omml` for native editable DOCX equations
- Puppeteer for PDF generation locally and serverless Chromium on Vercel

## Project Structure

```text
app/
  page.tsx                 Main client page and application state
  layout.tsx               Root layout, metadata, KaTeX CSS, and global CSS
  globals.css              Original glass-style interface and responsive layout
  components/
    Editor.tsx             Markdown textarea and insertion toolbar
    Preview.tsx            Live preview, rich paste, editing, and statistics
    ExportButtons.tsx      Export controls, document name, and options
    ErrorBoundary.tsx      Client UI error boundary
  api/export/
    html/route.ts          Standalone HTML export
    docx/route.ts          DOCX server route
    pdf/route.ts           PDF server route
lib/
  markdown-converter.ts    Markdown/LaTeX to HTML conversion
  docx-generator.ts        Native Word DOCX package generation
next.config.js             Server external packages and PDF tracing
package.json               Dependencies and scripts
AGENT-SETUP.md             Original setup and dependency reference
```

## Application Flow

1. The user enters Markdown or rich content.
2. `Editor.tsx` sends Markdown to `convertMarkdown()` through React state.
3. `markdown-converter.ts` protects code, normalizes delimiters, invokes Marked, and renders KaTeX.
4. `Preview.tsx` displays the generated HTML and calculates content statistics.
5. Editing or rich paste can update `editedPreviewHTML` in `page.tsx`.
6. `ExportButtons.tsx` sends the edited HTML or original Markdown to the export route.
7. The route returns an HTML file, DOCX buffer, or PDF buffer for browser download.

## Responsive Workspace UX

- Desktop keeps the Markdown editor and live preview side by side. The document name is editable in the header, with quick Copy Formatted and Export actions.
- Mobile switches between Write and Preview tabs and keeps Copy and Export actions fixed at the bottom of the screen.
- Export opens a right-side panel on desktop and a bottom sheet on mobile. Select PDF, DOCX, or HTML, then choose a theme and document options before exporting.
- The export panel closes with its close button, a backdrop click, or Escape.
- The How to Use section explains manual copy/paste from ChatGPT, Claude, Gemini, DeepSeek, or other AI tools; no browser extension is needed.
- Copy Formatted copies the converted content from Converto to the clipboard.

## Export Routes

### HTML

- Endpoint: `POST /api/export/html`
- Converts Markdown unless `options.isPreEditedHTML` is true.
- Supports optional styling and a generated heading-based table of contents.
- Adds title, author, date, and `Built by Converto Tool` footer.

### DOCX

- Endpoint: `POST /api/export/docx`
- Uses `lib/docx-generator.ts` to build a real DOCX ZIP package.
- DOCX equations use KaTeX MathML converted to Word OMML, not SVG equation images.
- Supports title, author, date, color/BW theme, page numbers, styling, and TOC fields.
- Footer always contains `Built by Converto Tool`; page numbers are optional.

### PDF

- Endpoint: `POST /api/export/pdf`
- Uses local Puppeteer in development and Puppeteer Core with Sparticuz Chromium on serverless environments.
- Embeds KaTeX CSS and font assets into the generated HTML.
- Uses A4 print sizing and print-specific equation/page-break rules.
- Supports color/BW themes, styling, TOC, and optional page numbers.
- Displays title, author, date, and `Built by Converto Tool` footer.
- If automatic generation fails, a centered glass-style dialog offers browser printing of the rendered preview. Users can choose “Save as PDF”; page numbers and paper settings are controlled by the browser.

## Document Options

The export panel provides:

- Document name
- Include Styling
- Page Numbers
- Color theme
- Black and White theme

The export UI does not expose a Table of Contents option. Export endpoints retain optional TOC support for callers that explicitly send it.

The browser filename is sanitized and receives the requested extension. Invalid filename characters are replaced, and an empty name defaults to `Document`.

## Draft Persistence

Draft state is stored in browser `localStorage` under:

```text
converto:draft:v1
```

Stored fields:

- Markdown
- Edited preview HTML
- Include Styling
- Page Numbers
- PDF/DOCX theme
- Document name

This is browser-only persistence. It is not sent to or stored on the server by default.

## Manual Rich Paste

Manual paste is handled by `Preview.tsx` only in editing mode.

- HTML clipboard content follows the existing rich-paste sanitizer for Claude and Gemini.
- ChatGPT clipboard text containing LaTeX commands or delimiters is recognized as raw LaTeX.
- The text is passed through `convertMarkdown()` so KaTeX markup is restored.
- Gemini and Claude rich-paste behavior should not be redirected through the ChatGPT raw-LaTeX branch.
- Double-escaped ChatGPT backslashes and delimiters are normalized before math extraction.

Supported input forms include `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, and commands such as `\frac`, `\sqrt`, `\sum`, `\int`, `\lim`, and Greek symbols.

## Markdown/LaTeX Conversion

`lib/markdown-converter.ts`:

1. Protects fenced and inline code from math parsing.
2. Normalizes LaTeX delimiters.
3. Detects display math and inline math.
4. Converts Markdown through Marked.
5. Replaces placeholders with KaTeX HTML.
6. Adds `data-latex` to display and inline math wrappers for DOCX extraction.

Code blocks are preserved and can receive syntax highlighting through Highlight.js.

## DOCX Equation Generation

`lib/docx-generator.ts`:

1. Reads the rendered HTML with JSDOM.
2. Finds display/inline math through `data-latex` or KaTeX classes.
3. Generates MathML from KaTeX.
4. Converts MathML to OMML with `mathml2omml`.
5. Applies known OMML repairs for text escaping, matrices, n-ary operators, and bars.
6. Packages native Word equation XML in JSZip.

## Commands

```powershell
npm install
npm run dev
npm run build
npm start
```

Development URL: `http://localhost:3000`

## Configuration

`next.config.js` externalizes browser/server packages and includes Sparticuz Chromium in output tracing:

- `@sparticuz/chromium`
- `puppeteer-core`
- `puppeteer`
- `jsdom`

Keep the Puppeteer Core and Sparticuz Chromium version pairing aligned. The current setup uses Chromium 131 with Puppeteer Core 23.x.

## Maintenance Notes

- Do not add a plain `index.html` to the Next.js app; the root route is `app/page.tsx`.
- Components live under `app/components` and are imported using `@/app/components/...`.
- The global stylesheet is imported from `app/layout.tsx`.
- `lib/latex-converter.ts` is not used and should remain removed.
- Existing Next servers and `.next` build caches should not be mixed between `next dev` and `next build` processes.
- Browser clipboard behavior depends on the source application and secure browser context.

## Known Residual Risks

- ChatGPT clipboard HTML can vary between application versions and browser selections.
- Rich paste support depends on `ClipboardEvent`, `text/html`, and `text/plain` availability.
- Copying rich HTML from some browsers may require clipboard permissions.
- PDF visual verification should be repeated after KaTeX or Chromium upgrades.
- Converto currently persists drafts locally; it does not synchronize drafts across devices.
