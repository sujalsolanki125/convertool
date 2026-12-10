# Setup for AI agents

Install everything:  `npm install`   (or: `npm i marked katex highlight.js jszip jsdom mathml2omml puppeteer-core @sparticuz/chromium && npm i -D typescript @types/node @types/react @types/react-dom @types/katex @types/jsdom puppeteer`)

| Library | Used for |
|---|---|
| marked | Markdown -> HTML (`lib/markdown-converter.ts`) |
| katex | LaTeX -> HTML (preview/PDF) and -> MathML (DOCX) |
| highlight.js | Code syntax highlighting |
| jszip | Builds the .docx package |
| jsdom | Parses HTML in `lib/docx-generator.ts` and fixes OMML |
| mathml2omml | MathML -> native Word equations (OMML) |
| puppeteer-core + @sparticuz/chromium | PDF on Vercel (serverless Chromium) |
| puppeteer (dev only) | PDF locally |

Required `next.config.js` (Next 15; on Next 14 use `experimental.serverComponentsExternalPackages`):

    module.exports = {
      serverExternalPackages: ['@sparticuz/chromium', 'puppeteer-core', 'puppeteer', 'jsdom'],
      outputFileTracingIncludes: { '/api/export/pdf': ['./node_modules/@sparticuz/chromium/bin/**'] },
    }

Version pairing: `@sparticuz/chromium` major must match the `puppeteer-core` Chromium version (131 <-> puppeteer-core 23.x).
Layout: add `import 'katex/dist/katex.min.css'` to `app/layout.tsx`.
Remove: `lib/latex-converter.ts` (unused).
