'use client'

import { useEffect, useState } from 'react'

interface ExportButtonsProps {
  markdown: string
  html: string
  editedPreviewHTML?: string
  includeStyling: boolean
  setIncludeStyling: (value: boolean) => void
  includePageNumbers: boolean
  setIncludePageNumbers: (value: boolean) => void
  pdfTheme: string
  setPdfTheme: (value: string) => void
  exportName: string
  setExportName: (value: string) => void
  isOpen: boolean
  onOpen: () => void
  onClose: () => void
  onCopy: () => void
}

export default function ExportButtons({
  markdown,
  html,
  editedPreviewHTML,
  includeStyling,
  setIncludeStyling,
  includePageNumbers,
  setIncludePageNumbers,
  pdfTheme,
  setPdfTheme,
  exportName,
  setExportName,
  isOpen,
  onOpen,
  onClose,
  onCopy
}: ExportButtonsProps) {
  const sanitizeName = (value: string) => {
    const sanitized = value.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ')
    return sanitized || 'Document'
  }

  const [loadingState, setLoadingState] = useState<{
    html: boolean
    docx: boolean
    pdf: boolean
  }>({
    html: false,
    docx: false,
    pdf: false
  })
  const [selectedFormat, setSelectedFormat] = useState<'pdf' | 'docx' | 'html'>('pdf')
  const [exportMessage, setExportMessage] = useState('Compiling your document...')
  const [showPrintFallback, setShowPrintFallback] = useState(false)
  const isExporting = loadingState.html || loadingState.docx || loadingState.pdf
  const exportingFormat = loadingState.pdf ? 'PDF' : loadingState.docx ? 'DOCX' : 'HTML'
  const printableContent = editedPreviewHTML?.trim() || html

  useEffect(() => {
    if (!isExporting) return

    const messages = [
      'Compiling your document...',
      'Almost there...',
      'Finalizing your file...',
    ]
    let stage = 0
    setExportMessage(messages[stage])

    const timer = window.setInterval(() => {
      stage = Math.min(stage + 1, messages.length - 1)
      setExportMessage(messages[stage])
    }, 1800)

    return () => window.clearInterval(timer)
  }, [isExporting])

  useEffect(() => {
    if (!isOpen) return

    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [isOpen, onClose])

  useEffect(() => {
    if (!showPrintFallback) return

    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowPrintFallback(false)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [showPrintFallback])

  const exportToHTML = async () => {
    // Use edited preview HTML if available, otherwise use markdown
    const contentToExport = editedPreviewHTML && editedPreviewHTML.trim() ? editedPreviewHTML : markdown
    const isHTML = editedPreviewHTML && editedPreviewHTML.trim()
    
    if (!contentToExport.trim()) {
      alert('Please enter some content first')
      return
    }

    setLoadingState(prev => ({ ...prev, html: true }))
    try {
      const response = await fetch('/api/export/html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: contentToExport,
          title: sanitizeName(exportName),
          author: 'Converto User',
          date: new Date().toLocaleDateString(),
          options: {
            includeStyles: includeStyling,
            theme: pdfTheme,
            isPreEditedHTML: isHTML
          }
        })
      })

      if (!response.ok) throw new Error('Export failed')

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${sanitizeName(exportName)}.html`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      alert('Export failed: ' + (error as Error).message)
    } finally {
      setLoadingState(prev => ({ ...prev, html: false }))
    }
  }

  const exportToDOCX = async () => {
    // Use edited preview HTML if available, otherwise use markdown
    const contentToExport = editedPreviewHTML && editedPreviewHTML.trim() ? editedPreviewHTML : markdown
    const isHTML = editedPreviewHTML && editedPreviewHTML.trim()
    
    if (!contentToExport.trim()) {
      alert('Please enter some content first')
      return
    }

    setLoadingState(prev => ({ ...prev, docx: true }))
    try {
      const response = await fetch('/api/export/docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: contentToExport,
          title: sanitizeName(exportName),
          author: 'Converto User',
          date: new Date().toLocaleDateString(),
          options: {
            includeStyles: includeStyling,
            pageNumbers: includePageNumbers,
            theme: pdfTheme,
            isPreEditedHTML: isHTML
          }
        })
      })

      if (!response.ok) throw new Error('Export failed')

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${sanitizeName(exportName)}.docx`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      alert('Export failed: ' + (error as Error).message)
    } finally {
      setLoadingState(prev => ({ ...prev, docx: false }))
    }
  }

  const exportToPDF = async () => {
    // Use edited preview HTML if available, otherwise use markdown
    const contentToExport = editedPreviewHTML && editedPreviewHTML.trim() ? editedPreviewHTML : markdown
    const isHTML = editedPreviewHTML && editedPreviewHTML.trim()
    
    if (!contentToExport.trim()) {
      alert('Please enter some content first')
      return
    }

    setShowPrintFallback(false)
    setLoadingState(prev => ({ ...prev, pdf: true }))
    try {
      const response = await fetch('/api/export/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: contentToExport,
          title: sanitizeName(exportName),
          author: 'Converto User',
          date: new Date().toLocaleDateString(),
          options: {
            includeStyles: includeStyling,
            pageNumbers: includePageNumbers,
            theme: pdfTheme,
            isPreEditedHTML: isHTML
          }
        })
      })

      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(result?.error || `PDF export failed (${response.status})`)
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${sanitizeName(exportName)}.pdf`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('PDF export failed:', error)
      onClose()
      setShowPrintFallback(true)
    } finally {
      setLoadingState(prev => ({ ...prev, pdf: false }))
    }
  }

  const printPDFFallback = () => {
    if (!printableContent.trim()) {
      return
    }

    window.print()
    setShowPrintFallback(false)
  }

  const exportSelectedFormat = () => {
    if (selectedFormat === 'pdf') return exportToPDF()
    if (selectedFormat === 'docx') return exportToDOCX()
    return exportToHTML()
  }

  return (
    <>
      {isExporting && (
        <div className="export-progress-backdrop" role="status" aria-live="polite" aria-label={`${exportingFormat} export in progress`}>
          <div className="export-progress-card">
            <div className="export-progress-spinner" aria-hidden="true" />
            <p className="export-progress-format">Preparing {exportingFormat}</p>
            <h2>{exportMessage}</h2>
            <div className="export-progress-track" aria-hidden="true">
              <span />
            </div>
            <p className="export-progress-note">Please keep this window open while your file is being prepared.</p>
          </div>
        </div>
      )}
      {isOpen && (
        <div className="export-panel-backdrop" onMouseDown={onClose}>
          <section
            className="export-section export-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exportOptionsTitle"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="export-panel-heading">
              <h3 id="exportOptionsTitle">Export Options</h3>
              <button type="button" className="btn btn-secondary export-panel-close" onClick={onClose} aria-label="Close export options">
                ×
              </button>
            </div>

            <div className="export-panel-content">
              <div className="export-name-field">
                <label htmlFor="exportName">Document name</label>
                <input
                  id="exportName"
                  type="text"
                  value={exportName}
                  onChange={(event) => setExportName(event.target.value)}
                  onBlur={() => setExportName(sanitizeName(exportName))}
                  placeholder="Document"
                />
              </div>

              <fieldset className="export-choice-group">
                <legend>Format</legend>
                <div className="export-format-options">
                  <button type="button" className={`export-choice format-pdf${selectedFormat === 'pdf' ? ' selected' : ''}`} onClick={() => setSelectedFormat('pdf')} aria-pressed={selectedFormat === 'pdf'}>
                    <img className="format-icon" src="/pdf.svg" alt="" aria-hidden="true" />
                    <strong>PDF</strong><span>Print</span>
                  </button>
                  <button type="button" className={`export-choice format-docx${selectedFormat === 'docx' ? ' selected' : ''}`} onClick={() => setSelectedFormat('docx')} aria-pressed={selectedFormat === 'docx'}>
                    <img className="format-icon" src="/docx.svg" alt="" aria-hidden="true" />
                    <strong>DOCX</strong><span>Word</span>
                  </button>
                  <button type="button" className={`export-choice format-html${selectedFormat === 'html' ? ' selected' : ''}`} onClick={() => setSelectedFormat('html')} aria-pressed={selectedFormat === 'html'}>
                    <img className="format-icon" src="/html.svg" alt="" aria-hidden="true" />
                    <strong>HTML</strong><span>Web</span>
                  </button>
                </div>
              </fieldset>

              <fieldset className="export-choice-group">
                <legend>Theme</legend>
                <div className="export-theme-options">
                  <button type="button" className={`export-choice theme-choice${pdfTheme === 'color' ? ' selected' : ''}`} onClick={() => setPdfTheme('color')} aria-pressed={pdfTheme === 'color'}>
                    <strong>Color</strong><span>Dark theme</span>
                  </button>
                  <button type="button" className={`export-choice theme-choice${pdfTheme === 'bw' ? ' selected' : ''}`} onClick={() => setPdfTheme('bw')} aria-pressed={pdfTheme === 'bw'}>
                    <strong>Black &amp; White</strong><span>Print-friendly</span>
                  </button>
                </div>
              </fieldset>

              <div className="export-checkboxes">
                <label>
                  <span>Include Styling</span>
                  <input type="checkbox" checked={includeStyling} onChange={(event) => setIncludeStyling(event.target.checked)} />
                </label>
                <label>
                  <span>Page Numbers</span>
                  <input type="checkbox" checked={includePageNumbers} onChange={(event) => setIncludePageNumbers(event.target.checked)} />
                </label>
              </div>
            </div>

            <div className="export-panel-actions">
              <button
                type="button"
                onClick={exportSelectedFormat}
                className={`btn btn-export btn-${selectedFormat}`}
                disabled={loadingState[selectedFormat]}
              >
                {loadingState[selectedFormat]
                  ? 'Preparing export...'
                  : <><img className="button-icon" src="/export.svg" alt="" aria-hidden="true" /> Export to {selectedFormat.toUpperCase()}</>}
              </button>
              <button type="button" onClick={onCopy} className="btn btn-export btn-copy">
                <img className="button-icon" src="/copy-formatted.svg" alt="" aria-hidden="true" /> Copy Formatted
              </button>
            </div>
          </section>
        </div>
      )}
      {showPrintFallback && (
        <div className="pdf-fallback-backdrop" onMouseDown={() => setShowPrintFallback(false)}>
          <section
            className="pdf-fallback-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdfFallbackTitle"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="btn btn-secondary pdf-fallback-close"
              onClick={() => setShowPrintFallback(false)}
              aria-label="Close PDF export dialog"
            >
              ×
            </button>
            <div className="pdf-fallback-icon" aria-hidden="true">PDF</div>
            <p className="pdf-fallback-eyebrow">Ready to export</p>
            <h2 id="pdfFallbackTitle">Export your PDF</h2>
            <p className="pdf-fallback-description">
              Click the button below to export your PDF. In the print dialog, choose “Save as PDF”.
            </p>
            <button type="button" onClick={printPDFFallback} className="btn btn-primary pdf-fallback-action">
              <img className="button-icon" src="/export.svg" alt="" aria-hidden="true" /> Export PDF
            </button>
          </section>
        </div>
      )}
      {printableContent.trim() && (
        <article className={`pdf-print-document ${pdfTheme === 'bw' ? 'pdf-print-bw' : 'pdf-print-color'}${includeStyling ? ' pdf-print-styled' : ''}`}>
          <header className="pdf-print-header">
            <h1>{sanitizeName(exportName)}</h1>
            <p>By Converto User</p>
            <p>{new Date().toLocaleDateString()}</p>
          </header>
          <div className="pdf-print-content" dangerouslySetInnerHTML={{ __html: printableContent }} />
          <footer className="pdf-print-footer">Built by Converto Tool</footer>
        </article>
      )}
      <div className="mobile-action-bar">
        <button type="button" onClick={onCopy} className="btn btn-export btn-copy">
          <img className="button-icon" src="/copy-formatted.svg" alt="" aria-hidden="true" /> Copy
        </button>
        <button type="button" onClick={onOpen} className="btn btn-primary">
          <img className="button-icon" src="/export.svg" alt="" aria-hidden="true" /> Export
        </button>
      </div>
    </>
  )
}
