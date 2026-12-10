import JSZip from 'jszip'
import { JSDOM } from 'jsdom'
import katex from 'katex'
import { mml2omml } from 'mathml2omml'

export interface DocxOptions {
  content: string // HTML (already converted from markdown)
  title?: string
  author?: string
  date?: string
  theme?: 'color' | 'bw'
  pageNumbers?: boolean
  includeStyles?: boolean
  includeTOC?: boolean
}

/* ───────────────────────── helpers ───────────────────────── */

// Word rejects the whole file if text contains XML-illegal characters
const XML_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g
const esc = (s: string) =>
  (s ?? '').replace(XML_BAD, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

interface Fmt { b?: boolean; i?: boolean; u?: boolean; strike?: boolean; code?: boolean; color?: string; shade?: string; va?: 'superscript' | 'subscript' }
interface PO { style?: string; num?: { id: number; lvl: number }; fmt?: Fmt; depth?: number }
interface Ctx {
  links: { id: string; url: string }[]
  images: { name: string; data: Buffer }[]
  orderedLists: number // count of <ol> instances (each gets its own numId so numbering restarts)
  docPr: number
}

const BLOCK = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'table', 'pre', 'blockquote', 'hr', 'div', 'section', 'article', 'figure', 'details', 'summary'])

/* ───────────────────────── math → native Word equation (OMML) ───────────────────────── */


const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'

/**
 * mathml2omml output is NOT always valid for Word. Known problems fixed here:
 *  1. "<" and "&" inside <m:t> are not escaped (e.g. x<0)  -> malformed XML -> Word: "unreadable content"
 *  2. duplicated <m:argPr> elements (schema allows one) in matrices / cases
 *  3. n-ary operators (∑ ∏ in display mode) come out with an EMPTY operand <m:e/> -> shows a ❑ box
 *  4. \bar{x} becomes a modifier-letter accent that Word draws wrongly -> use a real <m:bar>
 */
function fixOmml(omml: string): string {
  omml = omml.replace(/(<m:t(?:\s[^>]*)?>)([\s\S]*?)(<\/m:t>)/g, (_m, a, t, z) =>
    a + t.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;').replace(/</g, '&lt;') + z)
  omml = omml.replace(/<m:argPr>[\s\S]*?<\/m:argPr>/g, '')
  if (!/<m:nary>|<m:acc>|<m:m>/.test(omml)) return omml

  try {
    const win = new JSDOM(`<r xmlns:m="${M_NS}">${omml}</r>`, { contentType: 'text/xml' }).window
    const d = win.document
    const all = (n: string) => Array.from(d.getElementsByTagNameNS(M_NS, n))
    const child = (el: Element, n: string) => Array.from(el.children).find(k => k.localName === n)

    for (const nary of all('nary')) {
      const e = child(nary, 'e')
      const next = nary.nextElementSibling
      if (!e || e.children.length || !next) continue
      if (next.localName === 'r') { // plain run: the operand is its first character only
        const t = child(next, 't')
        const chars = Array.from(t?.textContent || '')
        if (!t || !chars.length) continue
        const operand = next.cloneNode(true) as Element
        child(operand, 't')!.textContent = chars[0]
        e.appendChild(operand)
        if (chars.length > 1) t.textContent = chars.slice(1).join(''); else next.remove()
      } else {
        e.appendChild(next)
      }
    }
    for (const acc of all('acc')) {
      const chr = acc.getElementsByTagNameNS(M_NS, 'chr')[0]?.getAttribute('m:val') || ''
      if (!['ˉ', '¯', '‾', '\u0305', '\u0304'].includes(chr)) continue
      const bar = d.createElementNS(M_NS, 'm:bar')
      const pr = d.createElementNS(M_NS, 'm:barPr')
      const pos = d.createElementNS(M_NS, 'm:pos')
      pos.setAttributeNS(M_NS, 'm:val', 'top')
      pr.appendChild(pos); bar.appendChild(pr)
      const e = child(acc, 'e'); if (e) bar.appendChild(e)
      acc.replaceWith(bar)
    }

    // 5. matrices / cases: plain "[" "]" "{" runs around <m:m> -> real stretchy delimiters <m:d>
    const OPEN: Record<string, string> = { '[': ']', '(': ')', '{': '', '|': '|', '‖': '‖', '⟨': '⟩' }
    for (const mat of all('m')) {
      const prev = mat.previousElementSibling
      const pt = prev?.localName === 'r' ? child(prev, 't')?.textContent : null
      if (!prev || !pt || !(pt in OPEN)) continue
      const next = mat.nextElementSibling
      const nt = next?.localName === 'r' ? child(next, 't')?.textContent : null
      const closes = !!next && nt === OPEN[pt] && OPEN[pt] !== ''
      const dEl = d.createElementNS(M_NS, 'm:d')
      const dPr = d.createElementNS(M_NS, 'm:dPr')
      const beg = d.createElementNS(M_NS, 'm:begChr'); beg.setAttributeNS(M_NS, 'm:val', pt)
      const end = d.createElementNS(M_NS, 'm:endChr'); end.setAttributeNS(M_NS, 'm:val', closes ? OPEN[pt] : '')
      dPr.appendChild(beg); dPr.appendChild(end); dEl.appendChild(dPr)
      const e = d.createElementNS(M_NS, 'm:e')
      mat.replaceWith(dEl); e.appendChild(mat); dEl.appendChild(e)
      prev.remove(); if (closes) next!.remove()
    }
    return new win.XMLSerializer().serializeToString(d.documentElement.firstElementChild!)
  } catch {
    return omml
  }
}

function latexToOmml(latex: string, display: boolean): string {
  try {
    const ml = katex.renderToString(latex, { output: 'mathml', displayMode: display, throwOnError: false, strict: false, trust: true })
    const math = (ml.match(/<math[\s\S]*<\/math>/) || [''])[0]
      .replace(/<annotation[\s\S]*?<\/annotation>/g, '')
      .replace(/<\/?semantics>/g, '')
    if (!math) throw new Error('no MathML')
    return fixOmml(mml2omml(math))
  } catch (e) {
    // never break the file because of one formula: fall back to plain text
    return `<m:oMath><m:r><m:t xml:space="preserve">${esc(latex)}</m:t></m:r></m:oMath>`
  }
}

function isMath(el: Element) {
  return el.hasAttribute('data-latex') || el.classList.contains('katex') || el.classList.contains('katex-display')
}
function isDisplayMath(el: Element) {
  return el.classList.contains('katex-display-wrapper') || el.classList.contains('katex-display') || el.tagName.toLowerCase() === 'div'
}
function getLatex(el: Element): string | null {
  const d = el.getAttribute('data-latex')
  if (d) return d
  return el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? null
}
function mathXml(el: Element): string {
  const latex = getLatex(el)
  if (!latex) return ''
  const display = isDisplayMath(el)
  const omml = latexToOmml(latex, display)
  return display ? `<m:oMathPara>${omml}</m:oMathPara>` : omml
}

/* ───────────────────────── inline content ───────────────────────── */

function rPr(f: Fmt): string {
  let s = ''
  if (f.code) s += '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>'
  if (f.b) s += '<w:b/>'
  if (f.i) s += '<w:i/>'
  if (f.strike) s += '<w:strike/>'
  if (f.color) s += `<w:color w:val="${f.color}"/>`
  if (f.code) s += '<w:sz w:val="20"/>'
  if (f.u) s += '<w:u w:val="single"/>'
  if (f.shade) s += `<w:shd w:val="clear" w:color="auto" w:fill="${f.shade}"/>`
  if (f.va) s += `<w:vertAlign w:val="${f.va}"/>`
  return s ? `<w:rPr>${s}</w:rPr>` : ''
}
const run = (t: string, f: Fmt = {}) => (t ? `<w:r>${rPr(f)}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>` : '')

function inline(n: Node, f: Fmt, c: Ctx): string {
  if (n.nodeType === 3) return run((n.textContent || '').replace(/\s+/g, ' '), f)
  if (n.nodeType !== 1) return ''
  const el = n as Element
  const tag = el.tagName.toLowerCase()
  if (isMath(el)) return mathXml(el)
  const kids = (g: Fmt) => Array.from(el.childNodes).map(k => inline(k, g, c)).join('')

  switch (tag) {
    case 'strong': case 'b': return kids({ ...f, b: true })
    case 'em': case 'i': return kids({ ...f, i: true })
    case 'u': case 'ins': return kids({ ...f, u: true })
    case 's': case 'del': case 'strike': return kids({ ...f, strike: true })
    case 'sup': return kids({ ...f, va: 'superscript' })
    case 'sub': return kids({ ...f, va: 'subscript' })
    case 'code': return kids({ ...f, code: true, shade: 'F2F2F2' })
    case 'mark': return kids({ ...f, shade: 'FFF59D' })
    case 'br': return '<w:r><w:br/></w:r>'
    case 'img': return imageXml(el, c)
    case 'a': {
      const href = el.getAttribute('href') || ''
      const inner = kids({ ...f, color: '0563C1', u: true })
      if (!/^https?:\/\/|^mailto:/i.test(href)) return inner
      const id = `rId${10 + c.links.length}`
      c.links.push({ id, url: href })
      return `<w:hyperlink r:id="${id}" w:history="1">${inner}</w:hyperlink>`
    }
    case 'span': {
      const cls = el.className || ''
      const shade = /highlight-yellow/.test(cls) ? 'FFF59D' : /highlight-cyan/.test(cls) ? 'B2EBF2' : /highlight-magenta/.test(cls) ? 'F8BBD0' : undefined
      return kids(shade ? { ...f, shade } : f)
    }
    default: return kids(f)
  }
}

/* ───────────────────────── images (PNG / JPEG / GIF data URLs) ───────────────────────── */

function imageSize(buf: Buffer, ext: string): { w: number; h: number } | null {
  try {
    if (ext === 'png') return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
    if (ext === 'gif') return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) }
    let i = 2
    while (i < buf.length) {
      if (buf[i] !== 0xff) { i++; continue }
      const m = buf[i + 1]
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
      i += 2 + buf.readUInt16BE(i + 2)
    }
  } catch { /* ignore */ }
  return null
}

function imageXml(el: Element, c: Ctx): string {
  const alt = el.getAttribute('alt') || 'image'
  const m = (el.getAttribute('src') || '').match(/^data:image\/(png|jpe?g|gif);base64,(.+)$/i)
  if (!m) return run(`[${alt}]`, { i: true }) // remote / svg / webp: not embedded
  const ext = m[1].toLowerCase().replace('jpeg', 'jpg')
  const data = Buffer.from(m[2], 'base64')
  const size = imageSize(data, ext === 'jpg' ? 'jpg' : ext)
  if (!size || !size.w || !size.h) return run(`[${alt}]`, { i: true })

  const maxW = 5486400 // 6 inches in EMU
  let cx = size.w * 9525, cy = size.h * 9525
  if (cx > maxW) { cy = Math.round((cy * maxW) / cx); cx = maxW }

  const n = c.images.length + 1
  c.images.push({ name: `image${n}.${ext}`, data })
  const rid = `rId${100 + n}`
  const id = ++c.docPr
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="image${n}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
}

/* ───────────────────────── block content ───────────────────────── */

function para(inner: string, p: PO): string {
  if (!inner) return ''
  let pp = ''
  if (p.style) pp += `<w:pStyle w:val="${p.style}"/>`
  if (p.num) pp += `<w:numPr><w:ilvl w:val="${p.num.lvl}"/><w:numId w:val="${p.num.id}"/></w:numPr>`
  return `<w:p>${pp ? `<w:pPr>${pp}</w:pPr>` : ''}${inner}</w:p>`
}

/** Converts a list of DOM nodes into body-level XML. Mixed inline/block content is handled. */
function flow(nodes: Node[], c: Ctx, p: PO): string {
  let out = ''
  let buf = ''
  let cur = p
  const emit = (inner: string, o: PO) => {
    const x = para(inner, o)
    if (x) { out += x; cur = { ...cur, num: undefined } } // number only the first paragraph of an <li>
  }
  const flush = () => { emit(buf, cur); buf = '' }
  const kids = (el: Element, f?: Fmt) => Array.from(el.childNodes).map(k => inline(k, f ?? p.fmt ?? {}, c)).join('')

  for (const n of nodes) {
    if (n.nodeType === 3) {
      const t = (n.textContent || '').replace(/\s+/g, ' ')
      if (!buf && !t.trim()) continue
      buf += run(t, p.fmt)
      continue
    }
    if (n.nodeType !== 1) continue
    const el = n as Element
    const tag = el.tagName.toLowerCase()

    if (isMath(el)) {
      if (isDisplayMath(el)) { flush(); out += `<w:p>${mathXml(el)}</w:p>` } else buf += mathXml(el)
      continue
    }
    if (!BLOCK.has(tag)) { buf += inline(el, p.fmt ?? {}, c); continue }

    flush()
    switch (tag) {
      case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6':
        out += para(kids(el), { style: `Heading${Math.min(+tag[1], 4)}` })
        break
      case 'p':
        emit(kids(el), cur)
        break
      case 'blockquote':
        out += flow(Array.from(el.childNodes), c, { style: 'Quote', fmt: p.fmt })
        break
      case 'ul': case 'ol':
        out += list(el, c, p.depth ?? 0, tag === 'ol')
        break
      case 'table':
        out += table(el, c)
        break
      case 'pre':
        out += codeBlock(el)
        break
      case 'hr':
        out += '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BFBFBF"/></w:pBdr></w:pPr></w:p>'
        break
      default: // div, section, ... : transparent containers
        out += flow(Array.from(el.childNodes), c, cur)
    }
  }
  flush()
  return out
}

function list(el: Element, c: Ctx, depth: number, ordered: boolean): string {
  const id = ordered ? 2 + c.orderedLists++ : 1 // numId 1 = bullets, 2+ = one per <ol>
  const lvl = Math.min(depth, 8)
  let out = ''
  for (const li of Array.from(el.children)) {
    if (li.tagName.toLowerCase() !== 'li') continue
    const x = flow(Array.from(li.childNodes), c, { num: { id, lvl }, depth: depth + 1 })
    out += x || `<w:p><w:pPr><w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${id}"/></w:numPr></w:pPr></w:p>`
  }
  return out
}

function codeBlock(pre: Element): string {
  const text = (pre.textContent || '').replace(/\r\n/g, '\n').replace(/\n$/, '')
  const lines = text.split('\n')
  return lines.map(l => `<w:p><w:pPr><w:pStyle w:val="CodeBlock"/></w:pPr><w:r><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`).join('') +
    '<w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>'
}

function table(t: Element, c: Ctx): string {
  const rows = Array.from((t as HTMLTableElement).rows)
  const colCount = Math.max(1, ...rows.map(r => Array.from(r.cells).reduce((n, cell) => n + (cell.colSpan || 1), 0)))
  const colW = Math.floor(9026 / colCount) // A4 text width in twips
  let out = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid>${('<w:gridCol w:w="' + colW + '"/>').repeat(colCount)}</w:tblGrid>`
  rows.forEach((row, ri) => {
    const isHead = Array.from(row.cells).every(x => x.tagName.toLowerCase() === 'th') && ri === 0
    out += `<w:tr>${isHead ? '<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}`
    for (const cell of Array.from(row.cells)) {
      const th = cell.tagName.toLowerCase() === 'th'
      const span = cell.colSpan || 1
      let inner = flow(Array.from(cell.childNodes), c, { style: 'TableText', fmt: th ? { b: true } : undefined })
      if (!inner) inner = '<w:p/>' // a cell MUST contain a paragraph
      out += `<w:tc><w:tcPr><w:tcW w:w="${colW * span}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${th ? '<w:shd w:val="clear" w:color="auto" w:fill="F0F0F0"/>' : ''}</w:tcPr>${inner}</w:tc>`
    }
    out += '</w:tr>'
  })
  return out + '</w:tbl><w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>'
}

/* ───────────────────────── package parts ───────────────────────── */

const NS_W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

function tocXml(): string {
  return `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Table of Contents</w:t></w:r></w:p>` +
    `<w:p><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve">TOC \\o \"1-3\" \\h \\z \\u</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>Update this field in Word to generate the table of contents.</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`
}

function documentXml(title: string, author: string, date: string, body: string, theme: string, pageNumbers: boolean, includeTOC: boolean): string {
  const dateColor = theme === 'bw' ? '000000' : '808080'
  return `${XML}<w:document xmlns:w="${NS_W}" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>` +
    `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${esc(title)}</w:t></w:r></w:p>` +
    (author ? `<w:p><w:pPr><w:pStyle w:val="Subtitle"/></w:pPr><w:r><w:t xml:space="preserve">By ${esc(author)}</w:t></w:r></w:p>` : '') +
    `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:color w:val="${dateColor}"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${esc(date)}</w:t></w:r></w:p>` +
    (includeTOC ? tocXml() : '') + body +
    `<w:sectPr><w:footerReference w:type="default" r:id="rId5"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/><w:cols w:space="720"/></w:sectPr></w:body></w:document>`
}

function numberingXml(orderedCount: number): string {
  const bullets = ['•', '–', '▪']
  const fmts = ['decimal', 'lowerLetter', 'lowerRoman']
  const lvls = (kind: 'b' | 'o') => Array.from({ length: 9 }, (_, i) =>
    `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${kind === 'b' ? 'bullet' : fmts[i % 3]}"/><w:lvlText w:val="${kind === 'b' ? bullets[i % 3] : `%${i + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr>${kind === 'b' ? '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:hint="default"/></w:rPr>' : ''}</w:lvl>`).join('')
  const overrides = Array.from({ length: 9 }, (_, i) => `<w:lvlOverride w:ilvl="${i}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('')
  let nums = '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>'
  for (let i = 0; i < Math.max(orderedCount, 1); i++) nums += `<w:num w:numId="${2 + i}"><w:abstractNumId w:val="1"/>${overrides}</w:num>`
  return `${XML}<w:numbering xmlns:w="${NS_W}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('b')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('o')}</w:abstractNum>${nums}</w:numbering>`
}

function stylesXml(theme: string): string {
  const bw = theme === 'bw'
  const col = bw
    ? { title: '000000', sub: '000000', h1: '000000', h2: '000000', h3: '000000', h4: '000000', quote: '404040', codeBg: 'F5F5F5' }
    : { title: '2E74B5', sub: '595959', h1: '2E74B5', h2: '2E74B5', h3: '1F4D78', h4: '2E74B5', quote: '595959', codeBg: 'F2F2F2' }
  const heading = (n: number, size: number, color: string, before: number, after: number, italic = false) =>
    `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/>${italic ? '<w:i/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr></w:style>`
  return `${XML}<w:styles xmlns:w="${NS_W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
    `<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>` +
    `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="240" w:after="200"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:color w:val="${col.title}"/><w:sz w:val="56"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120"/><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:color w:val="${col.sub}"/><w:sz w:val="28"/></w:rPr></w:style>` +
    heading(1, 36, col.h1, 480, 240) + heading(2, 28, col.h2, 320, 160) + heading(3, 24, col.h3, 240, 120) + heading(4, 22, col.h4, 160, 80, true) +
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="CodeBlock"><w:name w:val="Code Block"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="${col.codeBg}"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="20"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="120" w:after="120"/><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="${col.quote}"/></w:rPr></w:style>` +
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/></w:pPr></w:style>` +
    `<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="39"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`).join('')}</w:tblBorders></w:tblPr></w:style></w:styles>`
}

const footerXml = (pageNumbers: boolean) => `${XML}<w:ftr xmlns:w="${NS_W}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="18"/><w:color w:val="808080"/></w:rPr><w:t xml:space="preserve">Built by Converto Tool</w:t></w:r>` +
    (pageNumbers ? `<w:r><w:t xml:space="preserve">   |   </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>` : '') +
    '</w:p></w:ftr>'
const fontTableXml = () => `${XML}<w:fonts xmlns:w="${NS_W}"><w:font w:name="Calibri"><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font><w:font w:name="Consolas"><w:charset w:val="00"/><w:family w:val="modern"/><w:pitch w:val="fixed"/></w:font><w:font w:name="Cambria Math"><w:charset w:val="00"/><w:family w:val="roman"/><w:pitch w:val="variable"/></w:font></w:fonts>`
const settingsXml = () => `${XML}<w:settings xmlns:w="${NS_W}"><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`

/* ───────────────────────── main ───────────────────────── */

export async function generateDocx(options: DocxOptions): Promise<ArrayBuffer> {
  const { content, title = 'Document', author = 'Converto', date = new Date().toLocaleDateString(), theme = 'color', pageNumbers = true, includeStyles = true, includeTOC = false } = options

  const ctx: Ctx = { links: [], images: [], orderedLists: 0, docPr: 0 }
  const doc = new JSDOM(`<body>${content}</body>`).window.document
  const body = flow(Array.from(doc.body.childNodes), ctx, {})

  const rel = (id: string, type: string, target: string, ext = false) =>
    `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${esc(target)}"${ext ? ' TargetMode="External"' : ''}/>`
  const docRels = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    rel('rId1', 'styles', 'styles.xml') + rel('rId2', 'fontTable', 'fontTable.xml') + rel('rId3', 'settings', 'settings.xml') +
    rel('rId4', 'numbering', 'numbering.xml') + rel('rId5', 'footer', 'footer1.xml') +
    ctx.links.map(l => rel(l.id, 'hyperlink', l.url, true)).join('') +
    ctx.images.map((im, i) => rel(`rId${101 + i}`, 'image', `media/${im.name}`)).join('') + '</Relationships>'

  const ov = (p: string, t: string) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`
  const contentTypes = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/>` +
    ov('/word/document.xml', 'document.main') + ov('/word/styles.xml', 'styles') + ov('/word/numbering.xml', 'numbering') + ov('/word/fontTable.xml', 'fontTable') + ov('/word/settings.xml', 'settings') +
    ov('/word/footer1.xml', 'footer') +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>'

  const now = new Date().toISOString()
  const zip = new JSZip()
  zip.file('[Content_Types].xml', contentTypes)
  zip.file('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`)
  zip.file('docProps/app.xml', `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Converto</Application></Properties>`)
  zip.file('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author || 'Converto')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`)
  zip.file('word/document.xml', documentXml(title, author, date, body, includeStyles ? theme : 'bw', pageNumbers, includeTOC))
  zip.file('word/_rels/document.xml.rels', docRels)
  zip.file('word/styles.xml', stylesXml(includeStyles ? theme : 'bw'))
  zip.file('word/numbering.xml', numberingXml(ctx.orderedLists))
  zip.file('word/fontTable.xml', fontTableXml())
  zip.file('word/settings.xml', settingsXml())
  zip.file('word/footer1.xml', footerXml(pageNumbers))
  ctx.images.forEach(im => zip.file(`word/media/${im.name}`, im.data))

  // [Content_Types].xml is first in the zip; normal DEFLATE compression is fine for Word
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
