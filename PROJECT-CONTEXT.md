# Converto Project Context

## Purpose

Converto is a Next.js document conversion application for Markdown and AI-generated content. It provides live preview and exports to HTML, DOCX, and PDF.

## Core UI Files

- `app/page.tsx`: owns markdown, edited preview HTML, export options, theme, and document name state.
- `app/layout.tsx`: root HTML metadata and global CSS/KaTeX CSS imports.
- `app/globals.css`: glass-style interface and responsive layout.
- `app/components/Editor.tsx`: Markdown input, sample content, and insert toolbar.
- `app/components/Preview.tsx`: live preview, statistics, editing, rich paste, and image paste.
- `app/components/ExportButtons.tsx`: export options and download actions.
- `app/components/ErrorBoundary.tsx`: catches React render/UI errors.

## Core Library Files

- `lib/markdown-converter.ts`: Markdown and LaTeX conversion.
- `lib/docx-generator.ts`: ZIP/DOCX package and native OMML equation generation.

## Export API Files

- `app/api/export/html/route.ts`
- `app/api/export/docx/route.ts`
- `app/api/export/pdf/route.ts`

## Data Flow

```text
Textarea Markdown
  -> convertMarkdown()
  -> Preview HTML
  -> optional preview editing/rich paste
  -> editedPreviewHTML or Markdown
  -> HTML/DOCX/PDF API route
  -> browser download
```

## Responsive Workspace UX

- Desktop displays the editor and preview side by side, with the document name and quick actions in the header.
- Mobile uses Write/Preview tabs and a fixed Copy/Export action bar.
- Export options appear in a right-side panel on desktop and a bottom sheet on mobile; the selected format, theme, and options drive the export action.
- The panel supports close button, backdrop click, and Escape-key dismissal.
- Table of Contents is not exposed as a frontend export option; server routes retain optional support for explicit API callers.
- The How to Use section documents manual copy/paste from ChatGPT, Claude, Gemini, DeepSeek, and other AI assistants; no browser extension is required.
- Copy Formatted copies Converto's converted content to the clipboard.

## Markdown and Math Processing

The Markdown converter uses Marked, KaTeX, and placeholder-based math extraction.

Important behavior:

- Fenced and inline code is hidden before math parsing.
- `\[...\]` becomes display math.
- `\(...\)` becomes inline math.
- `$$...$$` becomes display math.
- `$...$` becomes inline math.
- Double-escaped ChatGPT delimiters are normalized.
- Double-escaped ChatGPT commands are reduced from `\\frac` to `\frac`.
- Display and inline math receive `data-latex` values for DOCX conversion.

## ChatGPT Manual-Paste Fix

The manual-paste fix is isolated to `Preview.tsx`.

Before the existing rich HTML branch, it checks clipboard plain text for LaTeX commands or delimiters. If found, it converts the text through `convertMarkdown()` and inserts rendered HTML.

It intentionally does not replace Gemini or Claude rich-paste handling.

The fix currently covers:

- `\frac`
- `\sqrt`
- `\sum`
- `\prod`
- `\int`
- `\lim`
- Greek commands
- Single and double dollar delimiters
- Single and double backslash parentheses/brackets

ChatGPT clipboard formats vary, so mixed HTML/MathML copy should remain a regression-test target.

## DOCX Generation

The DOCX route reads HTML and calls `generateDocx()`.

Key capabilities:

- Native Word equations, converted to OMML.
- Tables and lists.
- Embedded PNG/JPEG/GIF data URLs.
- Hyperlinks.
- Code, blockquote, highlight, and text formatting.
- Color and black/white document styles.
- Optional page numbering.
- Optional TOC field.
- Title, author, and date header block.
- `Built by Converto Tool` footer.

Known DOCX implementation boundaries:

- Remote and SVG images are not embedded; remote/SVG images appear as text placeholders.
- The TOC is a Word updateable field rather than a precomputed static Word TOC.
- Equation support depends on KaTeX MathML and OMML repair logic.

## PDF Generation

The PDF route builds standalone HTML and launches Puppeteer.

Local behavior:

- Uses full `puppeteer`.

Serverless behavior:

- Uses `puppeteer-core`.
- Uses `@sparticuz/chromium`.
- Uses Chromium arguments and executable path from the package.

PDF details:

- A4 page size.
- Print margins and horizontal body padding.
- Embedded KaTeX CSS and font assets.
- Color and B/W themes.
- Optional TOC.
- Optional page numbering.
- Title, author, and date header.
- `Built by Converto Tool` footer on every page.
- Display math and page-block avoidance rules.
- If the PDF API fails, a centered glass-style dialog offers a browser-print fallback using the rendered preview. The user chooses “Save as PDF”; page numbering and paper settings are controlled by the browser.

## HTML Export

HTML export adds a complete standalone document, optional styling, optional TOC, title/author/date header, and Converto credit footer.

## Browser Storage

Browser key:

```text
converto:draft:v1
```

Stored values:

- Markdown
- Edited preview HTML
- Styling state
- TOC state
- Page-number state
- Theme
- Export name

Browser storage is origin-specific and not server-synchronized.

## Export Name

The export panel accepts a document name.

Filename and title sanitization:

- Trims whitespace.
- Replaces `\\ / : * ? " < > |` with `-`.
- Collapses repeated whitespace.
- Falls back to `Document`.

## Build and Runtime Commands

Run from `d:\converto-fixes\converto-fixes`:

```powershell
npm install
npm run dev
npm run build
npm start
```

Do not run `npm run dev` and `next build` simultaneously because `.next` can become mixed or stale.

## Server Troubleshooting

Check port 3000:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen
```

Start explicitly:

```powershell
Set-Location 'd:\converto-fixes\converto-fixes'; npm run dev
```

If stale `.next` artifacts cause missing modules:

1. Stop the Node server process.
2. Remove `.next`.
3. Start `npm run dev` once.

Do not chain `npm run build` and `npm run dev` in the same `.next` cache cycle.

## Validation Checklist

### Markdown

- Basic inline/bold/italics
- Headings and lists
- Tables
- Fenced code
- Inline and display equations
- Double-escaped ChatGPT LaTeX

### Rich Paste

- Claude manual paste
- Gemini manual paste
- ChatGPT manual paste
- ChatGPT plain clipboard text
- ChatGPT HTML clipboard content
- Mixed text and equations
- Image paste

### Exports

- HTML download
- DOCX download
- PDF download
- Color theme
- B/W theme
- Styling enabled/disabled
- TOC enabled/disabled
- Page numbers enabled/disabled
- Custom filename
- Title/author/date header
- Converto footer credit

### Runtime

- Production build
- Development page load
- No stale port conflict
- No stale `.next` cache

## Important Constraints

- Next.js uses `app/page.tsx`, not `index.html`.
- Components live under `app/components`.
- The CSS entry is `app/globals.css` imported by `app/layout.tsx`.
- `@/*` resolves from the project root through `tsconfig.json`.
- `lib/latex-converter.ts` is unused and should not be restored.
- Keep Puppeteer Core and Sparticuz Chromium versions compatible.
