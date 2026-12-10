import { NextRequest, NextResponse } from 'next/server'
import chromium from '@sparticuz/chromium'
import puppeteerCore from 'puppeteer-core'
import puppeteer from 'puppeteer'
import { JSDOM } from 'jsdom'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { convertMarkdown } from '@/lib/markdown-converter'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  let browser

  try {
    const body = await request.json()
    const { content, title = 'Document', author = 'Converto User', date = new Date().toLocaleDateString(), options = {} } = body

    if (!content || typeof content !== 'string') {
      return NextResponse.json({ error: 'Valid content is required' }, { status: 400 })
    }

    const html = options.isPreEditedHTML ? content : convertMarkdown(content)
    const isVercel = process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME

    let bodyHtml = html
    if (options.includeTOC) {
      const dom = new JSDOM(`<body>${html}</body>`)
      const headings = Array.from(dom.window.document.querySelectorAll('h1, h2, h3'))
      if (headings.length) {
        const items = headings.map((heading, index) => {
          heading.id = `heading-${index + 1}`
          const level = Number(heading.tagName.slice(1))
          return `<li style="margin-left:${(level - 1) * 16}px"><a href="#heading-${index + 1}">${heading.textContent || ''}</a></li>`
        }).join('')
        bodyHtml = `<nav><h2>Table of Contents</h2><ol>${items}</ol></nav>${dom.window.document.body.innerHTML}`
      }
    }

    const bw = options.theme === 'bw'
    const includeStyles = options.includeStyles !== false

    let katexCss = ''
    try {
      const katexCssPath = path.join(process.cwd(), 'node_modules', 'katex', 'dist', 'katex.min.css')
      katexCss = await readFile(katexCssPath, 'utf8')
      const katexDir = path.dirname(katexCssPath)
      katexCss = katexCss.replace(/url\((['"]?)([^)'"]+)\1\)/g, (fullMatch, _quote, assetPath) => {
        if (/^(data:|https?:|\/)/.test(assetPath)) return fullMatch
        try {
          const asset = path.resolve(katexDir, assetPath)
          const bytes = require('node:fs').readFileSync(asset)
          const mime = asset.endsWith('.woff2') ? 'font/woff2' : asset.endsWith('.woff') ? 'font/woff' : asset.endsWith('.ttf') ? 'font/ttf' : 'application/octet-stream'
          return `url("data:${mime};base64,${bytes.toString('base64')}")`
        } catch {
          return fullMatch
        }
      })
    } catch (error) {
      console.warn('[PDF Export] Could not embed KaTeX assets:', error)
    }

    const printRules = `
      @page { size: A4; margin: 18mm 8mm; }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; }
      body { max-width: none; margin: 0; padding: 14mm 6mm; font-family: Arial, sans-serif; font-size: 11pt; line-height: 1.55; }
      h1, h2, h3, h4, h5, h6 { break-after: avoid-page; page-break-after: avoid; }
      p, li, blockquote, table, pre, .katex-display-wrapper { break-inside: avoid-page; page-break-inside: avoid; }
      table { border-collapse: collapse; width: 100%; } th, td { padding: 7px 8px; }
      pre { white-space: pre-wrap; overflow-wrap: anywhere; }
      img { max-width: 100%; height: auto; }
      .katex { font-size: 1.08em; }
      .katex-display { margin: 10px 0; overflow-x: auto; overflow-y: hidden; }
      .katex-display-wrapper { margin: 14px 8px; padding: 12px 10px; text-align: center; }
      nav { break-after: page; page-break-after: always; }
      nav ol { padding-left: 22px; }
      .export-header { text-align: center; margin: 0 0 24px; }
      .export-header h1 { margin: 0 0 8px; font-size: 24pt; line-height: 1.15; }
      .export-header .export-author { margin: 6px 0 2px; font-size: 12pt; color: #595959; font-style: italic; }
      .export-header .export-date { margin: 4px 0 12px; font-size: 9.5pt; color: #808080; }
    `

    const themeStyles = includeStyles
      ? bw
        ? `
          body { color: #111111; background: #ffffff; }
          h1, h2, h3, h4, h5, h6 { color: #111111; }
          a { color: #111111; text-decoration: underline; }
          table, th, td { border: 1px solid #777777; }
          th { background: #eeeeee; color: #111111; }
          pre, code { background: #f3f3f3; color: #111111; }
          blockquote { border-left: 3px solid #777777; color: #333333; }
          .katex, .katex * { color: #111111 !important; }
          .katex-display-wrapper { background: #ffffff; border: 1px solid #cccccc; }
        `
        : `
          body { color: #172033; background: #ffffff; }
          h1, h2, h3 { color: #1f4d78; }
          h4, h5, h6 { color: #2e74b5; }
          a { color: #0563c1; }
          table { border: 1px solid #d5dae3; } th, td { border: 1px solid #d5dae3; }
          th { background: #eaf2f8; color: #172033; }
          pre { background: #f4f6f8; } code { font-family: Consolas, monospace; }
          blockquote { border-left: 3px solid #6aaed6; color: #4b5565; }
          .katex, .katex * { color: #172033 !important; }
          .katex-display-wrapper { background: #fafcff; border: 1px solid #d5e3f0; }
        `
      : `body { color: #111111; background: #ffffff; }`

    const styles = `${katexCss}${printRules}${themeStyles}`
    const safeTitle = String(title).replace(/[<>&"']/g, '')
    const safeAuthor = String(author).replace(/[<>&"']/g, '')
    const safeDate = String(date).replace(/[<>&"']/g, '')
    const exportHeader = `<header class="export-header"><h1>${safeTitle}</h1>${safeAuthor ? `<p class="export-author">By ${safeAuthor}</p>` : ''}${safeDate ? `<p class="export-date">${safeDate}</p>` : ''}</header>`

    browser = await (isVercel ? puppeteerCore : puppeteer).launch(
      isVercel
        ? {
            args: chromium.args,
            executablePath: await chromium.executablePath(),
            headless: chromium.headless,
          }
        : { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] },
    )

    const page = await browser.newPage()
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>${styles}</style></head><body>${exportHeader}${bodyHtml}</body></html>`, { waitUntil: 'networkidle0' })

    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="font-size:9px;width:100%;text-align:center;color:#667085"><div style="margin-bottom:2px">Built by Converto Tool</div>${options.pageNumbers !== false ? '<span class="pageNumber"></span> / <span class="totalPages"></span>' : ''}</div>`,
      margin: { top: '16mm', right: '7mm', bottom: '16mm', left: '7mm' },
    })

    return new NextResponse(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${String(title).toLowerCase().replace(/[^a-z0-9]/g, '-') || 'document'}.pdf"`,
      },
    })
  } catch (error) {
    console.error('[PDF Export] Error:', error)
    return NextResponse.json({ error: 'Failed to generate PDF' }, { status: 500 })
  } finally {
    await browser?.close()
  }
}
