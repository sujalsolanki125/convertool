import { NextRequest, NextResponse } from 'next/server'
import { JSDOM } from 'jsdom'
import { convertMarkdown } from '@/lib/markdown-converter'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { content, title = 'Document', author = 'Converto User', date = new Date().toLocaleDateString(), options = {} } = body

    if (!content || typeof content !== 'string') {
      return NextResponse.json({ error: 'Valid content is required' }, { status: 400 })
    }

    const html = options.isPreEditedHTML
      ? content
      : convertMarkdown(content)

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

    const includeStyles = options.includeStyles !== false
    const styles = includeStyles
      ? `
    body { max-width: 860px; margin: 48px auto; padding: 0 24px; color: #172033; font: 16px/1.7 Arial, sans-serif; }
    h1, h2, h3 { line-height: 1.25; } table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #d5dae3; padding: 8px; }
    pre { background: #f4f6f8; padding: 16px; overflow-x: auto; } code { font-family: Consolas, monospace; }
    blockquote { border-left: 4px solid #9ba7b7; margin-left: 0; padding-left: 16px; color: #4b5565; }
    .export-header { text-align: center; margin-bottom: 32px; } .export-header h1 { margin-bottom: 8px; } .export-author { color: #595959; font-style: italic; } .export-date { color: #808080; font-size: 13px; }
    .export-footer { margin-top: 48px; padding-top: 16px; border-top: 1px solid #d5dae3; text-align: center; color: #667085; font-size: 13px; }
    img { max-width: 100%; height: auto; }
  `
      : ''

    const document = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${String(title).replace(/[<>&"']/g, '')}</title>
  <style>${styles}</style>
</head>
<body><header class="export-header"><h1>${String(title).replace(/[<>&"']/g, '')}</h1>${author ? `<p class="export-author">By ${String(author).replace(/[<>&"']/g, '')}</p>` : ''}${date ? `<p class="export-date">${String(date).replace(/[<>&"']/g, '')}</p>` : ''}</header>${bodyHtml}<footer class="export-footer">Built by Converto Tool</footer></body>
</html>`

    return new NextResponse(document, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `attachment; filename="${String(title).toLowerCase().replace(/[^a-z0-9]/g, '-') || 'document'}.html"`,
      },
    })
  } catch (error) {
    console.error('[HTML Export] Error:', error)
    return NextResponse.json({ error: 'Failed to generate HTML' }, { status: 500 })
  }
}
