# Math Equation Handling in DOCX Export

## Purpose and scope

This document explains how Converto turns math in Markdown or edited preview HTML into equations in a `.docx` file. It follows the implementation in:

- `app/components/Editor.tsx`
- `app/components/Preview.tsx`
- `app/components/ExportButtons.tsx`
- `app/api/export/docx/route.ts`
- `lib/markdown-converter.ts`
- `lib/docx-generator.ts`

The DOCX equation strategy is **LaTeX → MathML → OMML**. The resulting equation is represented as WordprocessingML math, rather than a screenshot or a KaTeX HTML fragment. This allows Word-compatible editors to treat successfully converted formulas as native equation content.

## End-to-end flow

```text
Markdown input
    │
    ├─ Preview: convertMarkdown() → visual KaTeX HTML
    │                         └─ original LaTeX kept in data-latex
    │
    └─ DOCX button
         ├─ use edited preview HTML if available
         │    └─ POST content + isPreEditedHTML: true
         └─ otherwise send raw Markdown
              └─ POST content + isPreEditedHTML: false
                    │
                    ▼
             /api/export/docx
                    │
        Markdown? ──┴── HTML already supplied?
           convertMarkdown()       use supplied HTML
                    │
                    ▼
             generateDocx()
         parse HTML into a DOM
                    │
       find math wrappers / recover LaTeX
                    │
          KaTeX renders MathML
                    │
       mathml2omml converts MathML
                    │
       fixOmml() applies Word repairs
                    │
       insert OMML into document.xml
                    │
       JSZip packages the DOCX parts
                    │
          browser downloads .docx
```

## 1. Math input and recognition

### Supported notation

The Markdown converter recognizes:

| Input form | Intended interpretation |
| --- | --- |
| `$$ ... $$` | Display equation |
| `$ ... $` | Inline equation |
| `\[ ... \]` | Display equation |
| `\( ... \)` | Inline equation |
| Repeated escaped bracket/parenthesis delimiters | Normalized to the corresponding dollar delimiters |

It also normalizes some copied ChatGPT text, including doubled backslashes before LaTeX command names and a pattern where a LaTeX command is surrounded by parentheses and spaces.

### Protecting code and identifying math

`preprocessMath()` in `lib/markdown-converter.ts` first hides fenced code blocks and inline code behind temporary placeholders. This prevents dollar signs or backslashes inside code from being interpreted as equations.

It then:

1. Normalizes supported delimiters.
2. Extracts display math delimited by `$$`.
3. Extracts inline math delimited by `$`.
4. Replaces extracted formulas with indexed placeholders before Markdown parsing.
5. Restores code after math extraction.

The inline-dollar expression uses spacing and neighboring-character checks to avoid treating common currency values such as `$5` as math. This is a practical heuristic, not a complete LaTeX parser.

## 2. HTML conversion and LaTeX preservation

`convertMarkdown()` passes the placeholder-protected text through Marked, then `postprocessMath()` replaces each math placeholder with KaTeX HTML.

For each recognized formula:

- KaTeX renders a visual HTML representation.
- The original LaTeX source is retained in a `data-latex` attribute on the wrapper.
- The formula is HTML-escaped before being placed into that attribute.
- Display formulas use a `div.katex-display-wrapper`.
- Inline formulas use a `span.katex-inline`.

The `data-latex` value is important: the DOCX generator does not try to reverse-engineer LaTeX from the visual KaTeX HTML. It reads the stored source and converts that source into Word math.

KaTeX is configured with `throwOnError: false`, `strict: false`, and `trust: true` in the Markdown rendering path. The DOCX generator uses similar options when asking KaTeX for MathML.

### Preview editing

The preview displays the generated HTML. When preview editing is enabled, changes to its DOM are saved as `editedPreviewHTML`. The preview's rich-content handling attempts to preserve KaTeX nodes, their classes, and relevant attributes.

For DOCX export, the UI prefers non-empty edited preview HTML over the Markdown. The DOCX generator can recover LaTeX from either:

1. The wrapper's `data-latex` attribute; or
2. A KaTeX MathML `<annotation encoding="application/x-tex">` element, when present.

If editing or external HTML processing removes both sources, the generator cannot reconstruct the original equation from its visual appearance.

## 3. DOCX request routing

`ExportButtons.tsx` sends a JSON `POST` request to `/api/export/docx` with:

- `content`: edited preview HTML when available; otherwise Markdown.
- `title`, `author`, and `date`.
- `options.includeStyles`, `options.pageNumbers`, and `options.theme`.
- `options.isPreEditedHTML`: indicates whether `content` is already HTML.

`app/api/export/docx/route.ts` runs in the Node.js runtime because the generator uses JSDOM. It validates that content is a non-empty string and rejects content longer than 1,000,000 JavaScript string characters.

The route then selects the input path:

```text
isPreEditedHTML truthy → use content as HTML
otherwise               → convertMarkdown(content)
```

The resulting HTML and document options are passed to `generateDocx()`. On success, the route returns the DOCX MIME type and an attachment filename. The browser-side caller downloads the response as `<document-name>.docx`.

## 4. HTML DOM traversal in the DOCX generator

`generateDocx()` in `lib/docx-generator.ts` parses the supplied HTML using JSDOM and walks its body nodes to build WordprocessingML body content.

Math is recognized by `isMath()` when an element:

- Has a `data-latex` attribute; or
- Has a KaTeX `katex` or `katex-display` class.

`getLatex()` reads `data-latex` first, then looks for the KaTeX TeX annotation.

Display math is recognized by `isDisplayMath()` when the element is the application display wrapper, a KaTeX display element, or a `div`. Inline math is placed into the current Word paragraph. Display math flushes pending inline content and is emitted in a separate Word paragraph.

These checks happen while traversing the HTML, so equations may be encountered in normal paragraphs and other supported containers, including table-cell content.

## 5. LaTeX → MathML → OMML

The conversion happens in `latexToOmml(latex, display)`:

1. KaTeX is called with `output: 'mathml'` and the correct `displayMode`.
2. The generated `<math>...</math>` element is extracted.
3. KaTeX's TeX annotation and surrounding `<semantics>` tags are removed from the MathML passed to the converter.
4. `mml2omml()` from `mathml2omml` translates MathML into Office Math Markup Language (OMML).
5. `fixOmml()` makes known repairs to converter output.

The display/inline mode is preserved in the resulting document:

- Display equations are wrapped in `<m:oMathPara>`.
- Inline equations use `<m:oMath>` at their insertion point.

`document.xml` declares the Office Math namespace used by these elements. This is the math content Word reads; the KaTeX HTML is not the final equation representation in the DOCX.

## 6. OMML repairs

The MathML-to-OMML output is post-processed because some converter output patterns can be invalid or display incorrectly in Word. `fixOmml()` currently addresses these known cases:

1. **XML text escaping:** Escapes unescaped ampersands and `<` characters inside `<m:t>` text nodes.
2. **Duplicate argument properties:** Removes repeated `<m:argPr>` elements.
3. **Empty n-ary operands:** For certain sum/product-like operators, supplies the operand from the following run when the generated `<m:e/>` is empty.
4. **Overbar accents:** Replaces selected accent forms with a top-positioned `<m:bar>` structure.
5. **Matrix/cases delimiters:** Converts plain bracket/brace/parenthesis runs around a matrix into an OMML delimiter structure where recognized.

The XML-aware repairs use JSDOM in XML mode. If that repair pass throws, the helper returns the OMML it had before the repair pass. The repairs are targeted compatibility fixes, not a guarantee that every MathML construct is represented identically by every Word-compatible application.

## 7. Failure and fallback behavior

The equation conversion is designed not to fail the entire DOCX because of one formula:

- If KaTeX, MathML extraction, or MathML-to-OMML conversion throws, `latexToOmml()` returns an OMML equation containing the escaped original LaTeX as text.
- If an equation wrapper has no recoverable LaTeX source, `mathXml()` returns an empty string for that node.
- If the Markdown converter cannot render a formula, it logs the issue and inserts a `.math-error` element containing an error indication. Such an element is not a normal recognized math wrapper and may be exported as text or ordinary HTML content rather than as an equation.
- Errors outside an individual formula conversion can still fail DOCX generation. The API route catches these and returns a 500 response; detailed error text is only included in development mode.

Therefore, a successful file download does not by itself prove every equation was converted to a fully structured native Word equation. A formula may instead be plain LaTeX text in a math container, or may not be recognized if its source metadata was lost.

## 8. DOCX package output

The generator builds the DOCX as an Open Packaging Convention ZIP using JSZip. It writes the document body—including OMML—to `word/document.xml`, along with the required package relationship and support parts such as styles, numbering, footer, settings, and document properties.

Math-specific package behavior:

- Equations are XML elements in `word/document.xml`; they are not saved as image files.
- The generated font table names Cambria Math.
- Display and inline math structures are distinguished in the document XML.
- The theme option affects document styles and metadata presentation; it does not switch the equation engine or turn equations into images.

## 9. Important limits and edge cases

- **Delimiter parsing is heuristic.** The current implementation is regular-expression based, not a full Markdown/LaTeX grammar. Ambiguous dollar signs, nested delimiter patterns, and unusual copied markup may not be interpreted as intended.
- **Unclosed or malformed math may not become an equation.** Conversion behavior depends on which delimiter pattern matches and whether KaTeX can produce MathML.
- **Code is intentionally excluded from math parsing.** LaTeX-like text inside inline or fenced code remains code.
- **Edited preview metadata matters.** Removing `data-latex` and the TeX annotation prevents reliable source recovery from KaTeX's visual HTML.
- **Conversion compatibility is best-effort.** MathML-to-OMML translations can differ from KaTeX rendering, especially for less common constructs. The repair code covers specific known output issues only.
- **Fallback preserves text, not full math structure.** The fallback keeps the LaTeX visible but does not guarantee a correctly typeset equation.
- **Browser and server rendering are separate.** The live preview conversion occurs in the client component; the DOCX route independently converts raw Markdown on the server when pre-edited HTML is not supplied.

## 10. Troubleshooting checklist

If a DOCX equation is missing, malformed, or displayed as source text:

1. Confirm the input uses a supported delimiter, such as `$x^2$` or `$$x^2$$`.
2. Confirm the equation is not inside a code span or fenced code block.
3. Check that the live preview rendered it as math before export.
4. If preview editing was used, check that the math wrapper still has `data-latex` or a TeX annotation.
5. Check server logs for `[DOCX Export]` errors and KaTeX/MathML conversion issues.
6. Open the DOCX in Microsoft Word or another editor with OMML support; rendering may vary between applications.
7. Inspect `word/document.xml` in a copy of the DOCX package:
   - `<m:oMathPara>` indicates display math.
   - `<m:oMath>` indicates inline math.
   - A run containing the literal LaTeX may indicate the conversion fallback.

## 11. Verification recommendations

When testing changes to this pipeline, use a small regression set that exercises distinct conversion paths:

- Inline fraction: `$\\frac{a}{b}$`
- Display equation: `$$E = mc^2$$`
- Bracketed display math: `\\[x^2 + y^2 = z^2\\]`
- A sum or product with limits.
- A matrix or cases expression.
- An overbar accent such as `\\bar{x}`.
- Literal dollar signs and LaTeX-looking text inside code.
- Equations inside a Markdown table.
- DOCX export from both raw Markdown and edited preview HTML.
- A malformed formula to confirm the export degrades gracefully and other document content is retained.

For each successful export, verify both that the DOCX ZIP is valid and that the expected OMML element appears in `word/document.xml`. Also open representative files in Word to confirm visual rendering and editability.

## Implementation map

| Responsibility | File | Main implementation |
| --- | --- | --- |
| Insert a starter equation | `app/components/Editor.tsx` | `insertEquation()` |
| Live Markdown-to-preview conversion | `app/components/Editor.tsx`, `lib/markdown-converter.ts` | `convertMarkdown()` |
| Extract and render LaTeX | `lib/markdown-converter.ts` | `preprocessMath()`, `postprocessMath()` |
| Choose raw Markdown or edited HTML | `app/components/ExportButtons.tsx` | `exportToDOCX()` |
| Validate request and normalize input | `app/api/export/docx/route.ts` | `POST()` |
| Generate MathML and OMML | `lib/docx-generator.ts` | `latexToOmml()`, `mathXml()` |
| Locate math nodes and insert Word equations | `lib/docx-generator.ts` | `isMath()`, `getLatex()`, `flow()`, `inline()` |
| Repair known converter output issues | `lib/docx-generator.ts` | `fixOmml()` |
| Package and return DOCX data | `lib/docx-generator.ts`, `app/api/export/docx/route.ts` | `generateDocx()`, `POST()` |
