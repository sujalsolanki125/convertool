'use client'

import { useCallback, useEffect, useState } from 'react'
import Editor from '@/app/components/Editor'
import Preview, { type PreviewStats } from '@/app/components/Preview'
import ExportButtons from '@/app/components/ExportButtons'
import ErrorBoundary from '@/app/components/ErrorBoundary'

export default function Home() {
  const [markdown, setMarkdown] = useState('')
  const [html, setHtml] = useState('')
  const [editedPreviewHTML, setEditedPreviewHTML] = useState('') // Track edited preview content
  const [includeStyling, setIncludeStyling] = useState(true)
  const [includePageNumbers, setIncludePageNumbers] = useState(true)
  const [pdfTheme, setPdfTheme] = useState('color')
  const [exportName, setExportName] = useState('Document')
  const [showHowToUse, setShowHowToUse] = useState(false)
  const [showExportOptions, setShowExportOptions] = useState(false)
  const [activeWorkspaceView, setActiveWorkspaceView] = useState<'write' | 'preview'>('write')
  const [draftLoaded, setDraftLoaded] = useState(false)
  const [previewStats, setPreviewStats] = useState<PreviewStats>({
    words: 0,
    characters: 0,
    paragraphs: 0,
    headings: 0,
  })
  const [scrollSync, setScrollSync] = useState<{
    source: 'editor' | 'preview' | null
    ratio: number
  }>({ source: null, ratio: 0 })
  const closeExportOptions = useCallback(() => setShowExportOptions(false), [])
  const updateScrollPosition = useCallback((source: 'editor' | 'preview', ratio: number) => {
    const normalizedRatio = Math.max(0, Math.min(1, ratio))
    setScrollSync((current) => {
      if (current.source === source && Math.abs(current.ratio - normalizedRatio) < 0.002) return current
      return { source, ratio: normalizedRatio }
    })
  }, [])
  const changeWorkspaceView = (view: 'write' | 'preview') => {
    setScrollSync((current) => ({
      ...current,
      source: activeWorkspaceView === 'write' ? 'editor' : 'preview',
    }))
    setActiveWorkspaceView(view)
  }

  useEffect(() => {
    if (!showHowToUse) return

    document.getElementById('howToUseSection')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [showHowToUse])

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('converto:draft:v1')
      if (saved) {
        const draft = JSON.parse(saved)
        if (typeof draft.markdown === 'string') setMarkdown(draft.markdown)
        if (typeof draft.editedPreviewHTML === 'string') setEditedPreviewHTML(draft.editedPreviewHTML)
        if (typeof draft.includeStyling === 'boolean') setIncludeStyling(draft.includeStyling)
        if (typeof draft.includePageNumbers === 'boolean') setIncludePageNumbers(draft.includePageNumbers)
        if (draft.pdfTheme === 'color' || draft.pdfTheme === 'bw') setPdfTheme(draft.pdfTheme)
        if (typeof draft.exportName === 'string') setExportName(draft.exportName)
      }
    } catch (error) {
      console.warn('Could not restore Converto draft:', error)
    } finally {
      setDraftLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (!draftLoaded) return

    try {
      window.localStorage.setItem('converto:draft:v1', JSON.stringify({
        markdown,
        editedPreviewHTML,
        includeStyling,
        includePageNumbers,
        pdfTheme,
        exportName,
      }))
    } catch (error) {
      console.warn('Could not save Converto draft:', error)
    }
  }, [draftLoaded, markdown, editedPreviewHTML, includeStyling, includePageNumbers, pdfTheme, exportName])

  const copyFormattedContent = useCallback(async () => {
    const content = editedPreviewHTML.trim() || html
    if (!content.trim()) {
      alert('Please enter some content first')
      return
    }

    try {
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        const container = document.createElement('div')
        container.innerHTML = content
        await navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([content], { type: 'text/html' }),
          'text/plain': new Blob([container.textContent || ''], { type: 'text/plain' }),
        })])
      } else {
        const container = document.createElement('div')
        container.innerHTML = content
        container.style.position = 'fixed'
        container.style.left = '-9999px'
        document.body.appendChild(container)
        const selection = window.getSelection()
        try {
          const range = document.createRange()
          range.selectNodeContents(container)
          selection?.removeAllRanges()
          selection?.addRange(range)
          if (!document.execCommand('copy')) throw new Error('Browser copy command was rejected')
        } finally {
          document.body.removeChild(container)
          selection?.removeAllRanges()
        }
      }
      alert('Formatted content copied to clipboard!')
    } catch (error) {
      alert(`Failed to copy content: ${(error as Error).message}`)
    }
  }, [editedPreviewHTML, html])

  return (
    <ErrorBoundary>
      <div className="container">
        <header>
          <div className="header-left">
            <svg
              className="brand-logo"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 380 100"
              role="img"
              aria-label="Converto — Markdown, LaTeX, and documents"
            >
              <defs>
                <linearGradient id="converto-brand" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#22d3ee" />
                  <stop offset="0.55" stopColor="#8b5cf6" />
                  <stop offset="1" stopColor="#ec4899" />
                </linearGradient>
                <linearGradient id="converto-tile" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#1a2150" />
                  <stop offset="1" stopColor="#2a1250" />
                </linearGradient>
                <linearGradient id="converto-wordmark" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#38bdf8" />
                  <stop offset="0.5" stopColor="#a78bfa" />
                  <stop offset="1" stopColor="#f472b6" />
                </linearGradient>
                <filter id="converto-logo-glow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              <g transform="translate(6,6)">
                <rect width="88" height="88" rx="24" fill="url(#converto-tile)" />
                <rect x="1" y="1" width="86" height="86" rx="23" fill="none" stroke="url(#converto-brand)" strokeWidth="2" opacity="0.9" />
                <path
                  d="M59.5 28.5 A24 24 0 1 0 59.5 59.5"
                  fill="none"
                  stroke="url(#converto-brand)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  filter="url(#converto-logo-glow)"
                />
                <path d="M36 44 H64 M55 35 L64 44 L55 53" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M72 14 l2.2 5.8 5.8 2.2 -5.8 2.2 -2.2 5.8 -2.2 -5.8 -5.8 -2.2 5.8 -2.2z" fill="#f472b6" />
              </g>

              <text x="112" y="64" fontFamily="Poppins, 'Segoe UI', Inter, Arial, sans-serif" fontSize="44" fontWeight="700" letterSpacing="-0.5" fill="url(#converto-wordmark)">Converto</text>
              <text x="114" y="86" fontFamily="Poppins, 'Segoe UI', Inter, Arial, sans-serif" fontSize="11" fontWeight="500" letterSpacing="3.2" fill="#94a3b8">MARKDOWN · LATEX · DOCS</text>
            </svg>
            <input
              className="document-title"
              type="text"
              aria-label="Document name"
              value={exportName}
              onChange={(event) => setExportName(event.target.value)}
              placeholder="Document name"
            />
          </div>
          <div className="header-right">
            <button
              onClick={() => setShowHowToUse(!showHowToUse)}
              className="btn btn-how-to-use"
              title="How to Use"
              aria-expanded={showHowToUse}
              aria-controls="howToUseSection"
            >
              <img className="button-icon" src="/how-to-use.svg" alt="" aria-hidden="true" /> How to Use
            </button>
            <button onClick={copyFormattedContent} className="btn btn-copy" title="Copy formatted content">
              <img className="button-icon" src="/copy-formatted.svg" alt="" aria-hidden="true" /> Copy Formatted
            </button>
            <button onClick={() => setShowExportOptions(true)} className="btn btn-primary" title="Export document">
              <img className="button-icon" src="/export.svg" alt="" aria-hidden="true" /> Export
            </button>
          </div>
        </header>

      <div className="workspace-tabs" role="tablist" aria-label="Workspace view">
        <button
          type="button"
          role="tab"
          aria-selected={activeWorkspaceView === 'write'}
          className={`btn ${activeWorkspaceView === 'write' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => changeWorkspaceView('write')}
        >
          Write
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeWorkspaceView === 'preview'}
          className={`btn ${activeWorkspaceView === 'preview' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => changeWorkspaceView('preview')}
        >
          Preview
        </button>
      </div>

      <div className="main-content">
        <div className={`workspace-pane workspace-pane-write${activeWorkspaceView === 'write' ? ' is-active' : ''}`}>
          <Editor
            markdown={markdown}
            setMarkdown={setMarkdown}
            setHtml={setHtml}
            scrollSource={scrollSync.source}
            scrollRatio={scrollSync.ratio}
            onScrollPosition={updateScrollPosition}
          />
        </div>
        <div className={`workspace-pane workspace-pane-preview${activeWorkspaceView === 'preview' ? ' is-active' : ''}`}>
          <Preview
            html={html}
            onPreviewEdit={setEditedPreviewHTML}
            onStatsChange={setPreviewStats}
            scrollSource={scrollSync.source}
            scrollRatio={scrollSync.ratio}
            onScrollPosition={updateScrollPosition}
          />
        </div>
      </div>

      <div className={`content-stats${html ? '' : ' hidden'}${activeWorkspaceView === 'preview' ? ' is-preview-view' : ''}`} aria-label="Content statistics">
        <span>{previewStats.words} words</span>
        <span>{previewStats.characters} characters</span>
        <span>{previewStats.paragraphs} paragraphs</span>
        <span>{previewStats.headings} headings</span>
      </div>

      <ExportButtons 
          markdown={markdown}
          html={html}
          editedPreviewHTML={editedPreviewHTML}
          includeStyling={includeStyling}
          setIncludeStyling={setIncludeStyling}
          includePageNumbers={includePageNumbers}
          setIncludePageNumbers={setIncludePageNumbers}
          pdfTheme={pdfTheme}
          setPdfTheme={setPdfTheme}
          exportName={exportName}
          setExportName={setExportName}
          isOpen={showExportOptions}
          onOpen={() => setShowExportOptions(true)}
          onClose={closeExportOptions}
          onCopy={copyFormattedContent}
        />

      <footer id="howToUseSection" className={showHowToUse ? '' : 'hidden'}>
        <div className="footer-content">
          <section className="help-intro" aria-labelledby="howItWorksTitle">
            <span className="help-eyebrow">A simple copy, paste, export workflow</span>
            <h2 id="howItWorksTitle">How Converto Works</h2>
            <p className="footer-description">
              Bring content from your favorite AI chat into Converto with a regular copy and paste. No browser extension needed.
            </p>
            <div className="ai-platforms" aria-label="Works with">
              <span>ChatGPT</span>
              <span>Claude</span>
              <span>Gemini</span>
              <span>DeepSeek</span>
            </div>
          </section>

          <section className="help-workflow" aria-labelledby="workflowTitle">
            <div className="help-section-heading">
              <span className="help-eyebrow">Get started</span>
              <h3 id="workflowTitle">From AI chat to finished document</h3>
            </div>
            <div className="footer-steps">
              <article className="step">
                <span className="step-number">1</span>
                <div className="step-content">
                  <h4>Copy from any AI chat</h4>
                  <p>Select and copy the response from ChatGPT, Claude, Gemini, DeepSeek, or another AI assistant. No extension or setup is required.</p>
                </div>
              </article>
              <article className="step">
                <span className="step-number">2</span>
                <div className="step-content">
                  <h4>Paste or write in Converto</h4>
                  <p>Paste into the editor to see a live preview, or write your own Markdown. Use Copy Formatted to copy converted content from Converto to your clipboard.</p>
                </div>
              </article>
              <article className="step">
                <span className="step-number">3</span>
                <div className="step-content">
                  <h4>Review and export</h4>
                  <p>Check the preview, make edits if needed, then export your document as PDF, DOCX, or HTML.</p>
                </div>
              </article>
            </div>
          </section>

          <section className="features-section" aria-labelledby="featuresTitle">
            <div className="help-section-heading">
              <span className="help-eyebrow">Built for polished documents</span>
              <h3 id="featuresTitle">Core Features</h3>
            </div>
            <div className="features-grid">
              <article className="feature-item">
                <img className="feature-icon" src="/ai-content.svg" alt="" aria-hidden="true" />
                <h4>AI content, ready to use</h4>
                <p>Paste content copied manually from ChatGPT, Claude, Gemini, DeepSeek, and other AI chats. No extension required.</p>
              </article>
              <article className="feature-item">
                <img className="feature-icon" src="/markdown-math.svg" alt="" aria-hidden="true" />
                <h4>Markdown and math</h4>
                <p>Preview headings, lists, tables, code, and inline or display LaTeX equations as you work.</p>
              </article>
              <article className="feature-item">
                <img className="feature-icon" src="/rich-formatting.svg" alt="" aria-hidden="true" />
                <h4>Rich formatting</h4>
                <p>Keep code blocks, highlights, links, lists, tables, and pasted images in your document.</p>
              </article>
              <article className="feature-item">
                <img className="feature-icon" src="/export.svg" alt="" aria-hidden="true" />
                <h4>Export your way</h4>
                <p>Download as PDF, editable DOCX, or standalone HTML with styling and print options.</p>
              </article>
              <article className="feature-item">
                <img className="feature-icon" src="/edit-copy.svg" alt="" aria-hidden="true" />
                <h4>Edit and copy</h4>
                <p>Make final changes in the preview and copy the formatted result to your clipboard.</p>
              </article>
              <article className="feature-item">
                <img className="feature-icon" src="/live-stats.svg" alt="" aria-hidden="true" />
                <h4>Live content stats</h4>
                <p>Track word count, characters, paragraphs, and all heading levels while you work.</p>
              </article>
            </div>
          </section>
          
          <div className="footer-bottom">
            <p>Copy from your AI chat. Paste into Converto. Make it yours.</p>
          </div>
        </div>
      </footer>
      </div>
    </ErrorBoundary>
  )
}
