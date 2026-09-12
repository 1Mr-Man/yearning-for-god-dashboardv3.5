// R9.2 — PDF Book Journey ingestion: page-by-page text extraction only.
// No OCR, no AI cleanup, no rewriting. Extracted text is used exactly as
// pdfjs-dist's text layer returns it (only whitespace-trimmed per line),
// then handed to the existing, unmodified splitIntoChapters() detector.
//
// Worker is loaded from the local pdfjs-dist build via Vite's `?url`
// import — bundled into the app, no CDN.
import * as pdfjsLib from 'pdfjs-dist'
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl

// Reconstructs line breaks from pdfjs-dist's flat text-item stream using the
// item's own `hasEOL` flag (pdfjs-dist's own line-break determination) —
// deliberately not a hand-rolled Y-coordinate clustering heuristic, to keep
// this as close to "use pdfjs-dist's own output" as possible.
// Known limitation: PDFs that omit explicit space glyphs between words
// (rare, mostly in poorly-generated PDFs) can render as run-together words —
// this mirrors pdfjs-dist's own text-layer output and is not corrected here.
async function extractPageLines(page) {
  const textContent = await page.getTextContent()
  const lines = []
  let current = ''
  for (const item of textContent.items) {
    if (typeof item.str !== 'string') continue
    current += item.str
    if (item.hasEOL) {
      lines.push(current.trim())
      current = ''
    }
  }
  if (current.trim()) lines.push(current.trim())
  return lines
}

// Loads a PDF from an ArrayBuffer and extracts each page's lines and word
// count. Returns { pages, issues } — pages is never empty on success (every
// page contributes at least one, possibly empty, line so page numbering
// stays contiguous for later traceability mapping).
export async function extractPdfPages(arrayBuffer) {
  // destroy() lives on the loading task, not on the resolved PDFDocumentProxy
  // — the task reference must be kept separately to release worker resources.
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer })
  let doc
  try {
    doc = await loadingTask.promise
  } catch (e) {
    return { pages: [], issues: ['The PDF could not be opened: ' + (e?.message || String(e))] }
  }

  const pages = []
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const lines = await extractPageLines(page)
      const nonEmpty = lines.filter(Boolean)
      const wordCount = nonEmpty.length ? nonEmpty.join(' ').split(/\s+/).filter(Boolean).length : 0
      pages.push({ pageNumber: i, lines: lines.length ? lines : [''], wordCount })
    }
  } finally {
    await loadingTask.destroy()
  }

  const issues = []
  if (pages.length === 0) {
    issues.push('The PDF has no pages.')
  } else {
    const emptyPages = pages.filter(p => p.wordCount === 0).map(p => p.pageNumber)
    if (emptyPages.length) {
      issues.push(
        `${emptyPages.length} page(s) produced no extractable text (page ${emptyPages.join(', ')}) — ` +
        `likely a scanned/image-only page (no OCR is performed) or an intentionally blank page. ` +
        `Text from ${emptyPages.length === 1 ? 'it' : 'these pages'} will be missing from the imported chapter. Review before importing.`
      )
    }
  }

  return { pages, issues }
}

// Joins all pages' lines into one text blob for splitIntoChapters(), and
// records which PDF page each combined-line index came from.
export function buildPageTaggedText(pages) {
  const combinedLines = []
  const lineToPage = []
  pages.forEach(p => {
    p.lines.forEach(line => {
      combinedLines.push(line)
      lineToPage.push(p.pageNumber)
    })
  })
  return { combinedText: combinedLines.join('\n'), lineToPage }
}

// Given a chapter returned by splitIntoChapters() (with startLine/endLine)
// and the lineToPage map from buildPageTaggedText(), returns a
// yfg_book_chapters.source_location label: "PDF p. N" or "PDF pp. N–M".
export function chapterSourceLocation(chapter, lineToPage) {
  const startPage = lineToPage[chapter.startLine]
  const lastLineIndex = Math.max(chapter.endLine - 1, chapter.startLine)
  const endPage = lineToPage[lastLineIndex]
  if (startPage == null || endPage == null) return null
  return startPage === endPage ? `PDF p. ${startPage}` : `PDF pp. ${startPage}–${endPage}`
}
