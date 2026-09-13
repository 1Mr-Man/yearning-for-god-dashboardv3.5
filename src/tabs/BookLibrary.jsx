import React, { useEffect, useMemo, useRef, useState } from 'react'
import { supabase as defaultSupabase } from '../utils/supabase'
import BookImport from './BookImport'
// R9.10: reuse the existing canonical PublishingWorkspace component directly
// rather than duplicating its logic — see ProductionBridge below.
import PublishingWorkspace from './PublishingWorkspace'

// YFG BOOK JOURNEY — Phase R6 (Book/Chapter foundation) + Phase R7
// (Chapter Analysis & Source-of-Truth Workspace, see ChapterDetail below).
// Reads and writes ONLY the R5 tables (yfg_books, yfg_book_chapters,
// yfg_chapter_sources, yfg_chapter_analysis, yfg_chapter_quotes,
// yfg_chapter_scripture, yfg_chapter_illustrations, yfg_chapter_references,
// yfg_book_chapter_production). Nothing here touches content_queue_main,
// yfg_publishing_packages, yfg_content_assets, or any Content Research table.
// No AI generation. No parsing libraries. No publishing wiring.

const fallback = {
  card: { background: '#0f172a', border: '1px solid #334155', borderRadius: 14, padding: 16, marginBottom: 12 },
  input: { width: '100%', boxSizing: 'border-box', padding: 10, minHeight: 44, borderRadius: 8, border: '1px solid #334155', background: '#111827', color: '#e5e7eb', marginBottom: 8, fontFamily: 'inherit' },
  btn: { padding: '11px 14px', minHeight: 44, borderRadius: 10, fontWeight: 800, cursor: 'pointer', color: '#e5e7eb', background: '#1e293b', border: '1px solid #334155' },
  primary: { background: 'linear-gradient(135deg,#0B1023,#1d4ed8)', border: '1px solid rgba(212,175,55,0.6)', color: '#fff' },
  pill: { display: 'inline-flex', padding: '4px 10px', borderRadius: 999, background: 'rgba(148,163,184,0.15)', border: '1px solid #334155', fontSize: 12, fontWeight: 700, color: '#94a3b8', marginRight: 6, marginBottom: 6 },
  label: { display: 'block', fontSize: 12, fontWeight: 800, color: '#94a3b8', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.06em' },
  section: { borderTop: '1px solid #334155', paddingTop: 12, marginTop: 12 },
}

const CHAPTER_STATUSES = [
  'imported', 'verified', 'structured', 'analyzing', 'analysis_ready',
  'scripture_researched', 'illustrations_researched', 'architecture_ready',
  'drafting', 'accuracy_review', 'theology_review', 'yfg_review', 'approved',
  'production', 'queued', 'published',
]

function Row({ children }) {
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>{children}</div>
}

// ---------- R7 state-machine subset: only these transitions are actionable here ----------
// R9.8/R9.9 additive extension: 'status' is a plain, unconstrained text
// column (no CHECK constraint, no migration involved in adding stages here).
// The original R7 subset ended at 'architecture_ready'; synthesis_ready/
// narrative_ready/production_ready are the natural next stages this program
// suggested, added carefully rather than reusing the older, differently-
// shaped drafting/accuracy_review/... lifecycle sketched in CHAPTER_STATUSES.
const R7_STATUS_SEQUENCE = [
  'imported', 'verified', 'structured', 'analyzing', 'analysis_ready',
  'scripture_researched', 'illustrations_researched', 'architecture_ready',
  'synthesis_ready', 'narrative_ready', 'production_ready',
]

// R9.6 illustration categories. Plain text column, no CHECK constraint —
// legacy rows using the old 4-value set (from_book/real_testimony/
// hypothetical/historical) still display fine via the fallback below.
const ILLUSTRATION_TYPE_LABELS = {
  biblical_story: 'Biblical story',
  historical_example: 'Historical example',
  minister_experience: 'Minister experience/reference',
  testimony: 'Christian testimony',
  everyday_illustration: 'Everyday illustration',
  analogy: 'Analogy',
  modern_application: 'Modern application',
}

const REFERENCE_TYPE_LABELS = {
  minister: 'Minister',
  church_father: 'Church Father',
  theologian: 'Theologian',
  historical_figure: 'Historical Christian figure',
  classic_work: 'Classic Christian work',
  historical_source: 'Relevant historical source',
}

// R9.7: yfg_chapter_references has only `note` free text beyond name/type —
// no spare column for the quote-vs-paraphrase distinction. Rather than add a
// new column for one categorical bit, `note` is composed with a strict,
// always-machine-written prefix format (never freehand) so it can be
// reliably parsed back apart for display. Legacy rows without this prefix
// (from before R9.7) just render as plain notes.
function composeReferenceNote({ statement_type, statement, source_citation, relevance_notes }) {
  const typeLabel = statement_type === 'quote' ? 'Exact Quote' : 'Paraphrase / Reference (not verified as exact wording)'
  const parts = [`STATEMENT-TYPE: ${typeLabel}`]
  if (statement.trim()) parts.push(`STATEMENT: ${statement.trim()}`)
  if (source_citation.trim()) parts.push(`SOURCE: ${source_citation.trim()}`)
  if (relevance_notes.trim()) parts.push(`RELEVANCE/NOTES: ${relevance_notes.trim()}`)
  return parts.join('\n\n')
}
function parseReferenceNote(note) {
  const m = /^STATEMENT-TYPE: (Exact Quote|Paraphrase[^\n]*)/.exec(note || '')
  if (!m) return { isQuote: null, isLegacy: true, display: note || '' }
  return { isQuote: m[1] === 'Exact Quote', isLegacy: false, display: note.slice(m[0].length).replace(/^\n+/, '') }
}

const ws = {
  overlay: {
    position: 'fixed', inset: 0, zIndex: 4300,
    background: 'rgba(2,6,23,0.88)', backdropFilter: 'blur(6px)',
    display: 'flex', justifyContent: 'center', alignItems: 'flex-start',
    overflowY: 'auto', overflowX: 'hidden',
  },
  panel: {
    width: '100%', maxWidth: 900, minHeight: '100%', boxSizing: 'border-box',
    background: '#080b16', borderLeft: '1px solid rgba(51,65,85,0.7)', borderRight: '1px solid rgba(51,65,85,0.7)',
    padding: '18px 14px 140px', color: '#e2e8f0', overflowWrap: 'anywhere',
  },
  header: {
    position: 'sticky', top: 0, zIndex: 2, margin: '-18px -14px 16px', padding: '14px',
    background: 'rgba(8,11,22,0.96)', borderBottom: '1px solid rgba(51,65,85,0.7)',
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10,
  },
  kicker: { color: '#D4AF37', fontSize: 11, fontWeight: 900, letterSpacing: '0.22em', textTransform: 'uppercase', margin: 0 },
  title: { margin: '6px 0 8px', fontSize: 19, lineHeight: 1.25, fontWeight: 900, color: '#fff' },
  metaRow: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  pill: {
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 11px', borderRadius: 999,
    background: 'rgba(15,23,42,0.9)', border: '1px solid rgba(51,65,85,0.85)', color: '#cbd5e1',
    fontSize: 12, fontWeight: 800, marginRight: 6, marginBottom: 6,
  },
  section: { background: 'rgba(15,23,42,0.7)', border: '1px solid rgba(51,65,85,0.75)', borderRadius: 18, padding: 14, marginBottom: 14 },
  sectionTitle: { margin: '0 0 12px', fontSize: 13, fontWeight: 900, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#94a3b8' },
  label: { display: 'block', fontSize: 12, fontWeight: 800, color: '#94a3b8', margin: '0 0 6px' },
  input: {
    width: '100%', boxSizing: 'border-box', padding: 12, minHeight: 46, borderRadius: 12,
    fontSize: 15, color: '#f8fafc', background: 'rgba(2,6,23,0.8)', border: '1px solid rgba(51,65,85,0.9)',
    outline: 'none', fontFamily: 'inherit', marginBottom: 10,
  },
  btn: {
    padding: '13px 16px', minHeight: 48, borderRadius: 14, fontWeight: 850, fontSize: 15, cursor: 'pointer',
    color: '#f8fafc', background: 'rgba(15,23,42,0.9)', border: '1px solid rgba(51,65,85,0.9)',
  },
  primary: { background: 'linear-gradient(135deg,#0B1023,#1d4ed8)', border: '1px solid rgba(212,175,55,0.6)', color: '#fff' },
  gold: { background: 'linear-gradient(135deg,#D4AF37,#b8860b)', border: '1px solid rgba(212,175,55,0.8)', color: '#0B1023' },
  bar: {
    position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 3, maxHeight: '46vh', overflowY: 'auto',
    display: 'flex', gap: 8, flexWrap: 'wrap', padding: 12, boxSizing: 'border-box',
    background: 'rgba(8,11,22,0.97)', borderTop: '1px solid rgba(51,65,85,0.8)',
  },
  banner: { borderRadius: 12, padding: '10px 12px', marginBottom: 12, fontSize: 14, fontWeight: 700, lineHeight: 1.5 },
  verified: { color: '#22c55e' },
  unverified: { color: '#f59e0b' },
}

// ---------- Chapter Detail: R7 Chapter Analysis & Source-of-Truth Workspace ----------
// Sections A-F below. Full-screen overlay, mirrors the existing
// ResearchWorkspace/ProductionWorkspace pattern (same ui shape, same
// dirty-tracking + beforeunload protection). No AI generation. No parsing
// libraries. No writes to content_queue_main, yfg_publishing_packages,
// yfg_content_assets, or any Content Research table. Reads/writes only the
// R5 Book Journey tables.
function ChapterDetail({ chapter, supabase, styles, onBack, onStatusChange }) {
  const [sources, setSources] = useState([])
  const [analysis, setAnalysis] = useState(null)
  const [quotes, setQuotes] = useState([])
  const [scripture, setScripture] = useState([])
  const [illustrations, setIllustrations] = useState([])
  const [references, setReferences] = useState([])
  const [production, setProduction] = useState(null)
  // R9.9: yfg_book_chapter_production already has these columns (from R5) —
  // R7 only ever checked whether a row existed, never exposed them for editing.
  const [productionForm, setProductionForm] = useState({
    production_title: '', opening_hook: '', introduction: '', main_teaching_points: '',
    scripture_integration: '', story_opportunity: '', practical_application: '',
    reflection_questions: '', prayer_section: '', conclusion: '', suggested_cta: '',
  })
  const [status, setStatus] = useState(chapter.status)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [dirty, setDirty] = useState(false)
  const [showFullText, setShowFullText] = useState(false)
  const dirtyRef = useRef(false)
  dirtyRef.current = dirty
  const touch = () => setDirty(true)

  // A. Chapter Source (R9.3: user_notes/verified_at added, editing support)
  const [sourceForm, setSourceForm] = useState({ excerpt_text: '', location_label: '', location_confidence: 'unavailable', user_notes: '' })
  const [editingSourceId, setEditingSourceId] = useState(null)
  // B. Chapter Understanding (+ F. YFG Exploration lives in the same analysis row, yfg_perspective field)
  const [analysisForm, setAnalysisForm] = useState({ central_idea: '', authors_argument: '', misconceptions_addressed: '', tensions_and_questions: '', yfg_perspective: '' })
  const [quoteForm, setQuoteForm] = useState({ quote_text: '', attribution: '', source_id: '' })
  // C. Scripture Connections
  const [scriptureForm, setScriptureForm] = useState({ scripture_ref: '', connection_note: '', source_type: 'DIRECT_FOUNDATION' })
  // D. Illustrations (R9.6: full category set + explicit AUTHOR_SAYS/YFG_EXPLORES choice)
  const [illustrationForm, setIllustrationForm] = useState({ illustration_text: '', illustration_type: 'biblical_story', attribution: '', source_type: 'AUTHOR_SAYS' })
  // E. Minister/Father/Reference Material (R9.7: expanded types + quote/paraphrase distinction)
  const [referenceForm, setReferenceForm] = useState({ reference_type: 'minister', name: '', statement_type: 'paraphrase', statement: '', source_citation: '', relevance_notes: '' })

  async function loadAll() {
    setErr('')
    try {
      const [s, a, q, sc, il, rf, pr] = await Promise.all([
        supabase.from('yfg_chapter_sources').select('*').eq('chapter_id', chapter.id).order('created_at', { ascending: false }),
        supabase.from('yfg_chapter_analysis').select('*').eq('chapter_id', chapter.id).maybeSingle(),
        supabase.from('yfg_chapter_quotes').select('*').eq('chapter_id', chapter.id).order('created_at', { ascending: false }),
        supabase.from('yfg_chapter_scripture').select('*').eq('chapter_id', chapter.id).order('created_at', { ascending: false }),
        supabase.from('yfg_chapter_illustrations').select('*').eq('chapter_id', chapter.id).order('created_at', { ascending: false }),
        supabase.from('yfg_chapter_references').select('*').eq('chapter_id', chapter.id).order('created_at', { ascending: false }),
        supabase.from('yfg_book_chapter_production').select('*').eq('chapter_id', chapter.id).maybeSingle(),
      ])
      if (s.error) throw s.error
      if (q.error) throw q.error
      if (sc.error) throw sc.error
      if (il.error) throw il.error
      if (rf.error) throw rf.error
      setSources(s.data || [])
      setAnalysis(a.data || null)
      if (a.data) {
        setAnalysisForm({
          central_idea: a.data.central_idea || '',
          authors_argument: a.data.authors_argument || '',
          misconceptions_addressed: a.data.misconceptions_addressed || '',
          tensions_and_questions: a.data.tensions_and_questions || '',
          yfg_perspective: a.data.yfg_perspective || '',
        })
      }
      setQuotes(q.data || [])
      setScripture(sc.data || [])
      setIllustrations(il.data || [])
      setReferences(rf.data || [])
      setProduction(pr.data || null)
      if (pr.data) {
        setProductionForm({
          production_title: pr.data.production_title || '',
          opening_hook: pr.data.opening_hook || '',
          introduction: pr.data.introduction || '',
          main_teaching_points: pr.data.main_teaching_points || '',
          scripture_integration: pr.data.scripture_integration || '',
          story_opportunity: pr.data.story_opportunity || '',
          practical_application: pr.data.practical_application || '',
          reflection_questions: pr.data.reflection_questions || '',
          prayer_section: pr.data.prayer_section || '',
          conclusion: pr.data.conclusion || '',
          suggested_cta: pr.data.suggested_cta || '',
        })
      }
    } catch (e) {
      setErr('Chapter detail could not be loaded: ' + (e?.message || String(e)))
    }
  }
  useEffect(() => { loadAll() /* eslint-disable-next-line */ }, [chapter.id])

  useEffect(() => {
    const onBeforeUnload = e => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  function close() {
    if (dirty && !window.confirm('You have unsaved changes in this chapter. Close anyway?')) return
    onBack && onBack()
  }

  // ---------- resumable status progression (R7 subset only) ----------
  const currentIdx = R7_STATUS_SEQUENCE.indexOf(status)
  const nextStatus = currentIdx >= 0 && currentIdx < R7_STATUS_SEQUENCE.length - 1
    ? R7_STATUS_SEQUENCE[currentIdx + 1]
    : null

  async function advanceStatus() {
    if (!nextStatus) return
    setErr(''); setMsg('')
    const { data, error } = await supabase.from('yfg_book_chapters')
      .update({ status: nextStatus, status_changed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', chapter.id).select().single()
    if (error) { setErr('Status could not be updated: ' + error.message); return }
    setStatus(data.status)
    setMsg(`Advanced to "${data.status}". This is saved immediately — it does not depend on the other unsaved fields below.`)
    onStatusChange && onStatusChange(data)
  }

  // ---------- A. Chapter Source (R9.3: create, edit, verify) ----------
  async function saveSource() {
    setErr('')
    if (!sourceForm.excerpt_text.trim()) { setErr('Enter the excerpt text first.'); return }
    const body = {
      excerpt_text: sourceForm.excerpt_text,
      location_label: sourceForm.location_label,
      location_confidence: sourceForm.location_confidence,
      user_notes: sourceForm.user_notes || null,
    }
    const { error } = editingSourceId
      ? await supabase.from('yfg_chapter_sources').update(body).eq('id', editingSourceId)
      : await supabase.from('yfg_chapter_sources').insert({ chapter_id: chapter.id, ...body })
    if (error) { setErr('Source could not be saved: ' + error.message); return }
    setSourceForm({ excerpt_text: '', location_label: '', location_confidence: 'unavailable', user_notes: '' })
    setEditingSourceId(null)
    setMsg(editingSourceId ? 'Source updated.' : 'Source added.'); loadAll()
  }
  function editSource(s) {
    setEditingSourceId(s.id)
    setSourceForm({
      excerpt_text: s.excerpt_text,
      location_label: s.location_label || '',
      location_confidence: s.location_confidence,
      user_notes: s.user_notes || '',
    })
    touch()
  }
  function cancelEditSource() {
    setEditingSourceId(null)
    setSourceForm({ excerpt_text: '', location_label: '', location_confidence: 'unavailable', user_notes: '' })
  }
  // Shared verified_at toggle (R9.3/R9.5/R9.6/R9.7 all use the same
  // null=unverified / timestamp=verified idiom on their own table).
  async function toggleVerified(table, row) {
    setErr('')
    const { error } = await supabase.from(table)
      .update({ verified_at: row.verified_at ? null : new Date().toISOString() })
      .eq('id', row.id)
    if (error) { setErr('Verification state could not be updated: ' + error.message); return }
    loadAll()
  }
  async function removeSource(id) {
    if (!window.confirm('Remove this source? Any quotes linked to it will keep their text but lose the source link.')) return
    const { error } = await supabase.from('yfg_chapter_sources').delete().eq('id', id)
    if (error) { setErr('Source could not be removed: ' + error.message); return }
    if (editingSourceId === id) cancelEditSource()
    loadAll()
  }

  // ---------- B. Chapter Understanding + F. YFG Exploration (same yfg_chapter_analysis row) ----------
  async function saveAnalysis() {
    setErr('')
    const body = { chapter_id: chapter.id, ...analysisForm, updated_at: new Date().toISOString() }
    const { error } = analysis?.id
      ? await supabase.from('yfg_chapter_analysis').update(body).eq('id', analysis.id)
      : await supabase.from('yfg_chapter_analysis').insert(body)
    if (error) { setErr('Analysis could not be saved: ' + error.message); return }
    setDirty(false)
    setMsg('Analysis saved. Applications, prayer, and teaching points are captured later in Chapter Production (a later phase) — this section is the intellectual foundation, not the final script.')
    loadAll()
  }
  async function confirmAnalysis() {
    if (!analysis?.id) { setErr('Save the analysis before confirming it.'); return }
    const { error } = await supabase.from('yfg_chapter_analysis').update({ confirmed_at: new Date().toISOString() }).eq('id', analysis.id)
    if (error) { setErr('Analysis could not be confirmed: ' + error.message); return }
    setMsg('Analysis confirmed.'); loadAll()
  }

  async function addQuote() {
    setErr('')
    if (!quoteForm.quote_text.trim()) { setErr('Enter the quote text first.'); return }
    const body = { chapter_id: chapter.id, quote_text: quoteForm.quote_text, attribution: quoteForm.attribution, source_id: quoteForm.source_id || null }
    const { error } = await supabase.from('yfg_chapter_quotes').insert(body)
    if (error) { setErr('Quote could not be saved: ' + error.message); return }
    setQuoteForm({ quote_text: '', attribution: '', source_id: '' })
    setMsg('Quote added. It is NOT in the Quote Library yet — promote it manually from the Quotes Planner only after verifying it against its source.')
    loadAll()
  }

  // ---------- C. Scripture Connections ----------
  async function addScripture() {
    setErr('')
    if (!scriptureForm.scripture_ref.trim()) { setErr('Enter a scripture reference first.'); return }
    const { error } = await supabase.from('yfg_chapter_scripture').insert({ chapter_id: chapter.id, ...scriptureForm })
    if (error) { setErr('Scripture connection could not be saved: ' + error.message); return }
    setScriptureForm({ scripture_ref: '', connection_note: '', source_type: 'DIRECT_FOUNDATION' })
    setMsg('Scripture connection added. Theological relevance still requires your own verification — a keyword match is not confirmation.'); loadAll()
  }

  // ---------- D. Illustrations (R9.6) ----------
  async function addIllustration() {
    setErr('')
    if (!illustrationForm.illustration_text.trim()) { setErr('Enter the illustration text first.'); return }
    const { error } = await supabase.from('yfg_chapter_illustrations').insert({ chapter_id: chapter.id, ...illustrationForm })
    if (error) { setErr('Illustration could not be saved: ' + error.message); return }
    setIllustrationForm({ illustration_text: '', illustration_type: 'biblical_story', attribution: '', source_type: 'AUTHOR_SAYS' })
    setMsg('Illustration added. Unverified testimonies/historical claims must be reviewed before use in production.'); loadAll()
  }

  // ---------- E. Minister/Father/Reference Material ----------
  async function addReference() {
    setErr('')
    if (!referenceForm.name.trim()) { setErr('Enter a name first.'); return }
    if (!referenceForm.statement.trim()) { setErr('Enter the statement or reference content first.'); return }
    const body = {
      chapter_id: chapter.id,
      reference_type: referenceForm.reference_type,
      name: referenceForm.name,
      note: composeReferenceNote(referenceForm),
    }
    const { error } = await supabase.from('yfg_chapter_references').insert(body)
    if (error) { setErr('Reference could not be saved: ' + error.message); return }
    setReferenceForm({ reference_type: 'minister', name: '', statement_type: 'paraphrase', statement: '', source_citation: '', relevance_notes: '' })
    setMsg('Reference added. Unverified exact quotations must be labeled as paraphrase, not presented as verbatim.'); loadAll()
  }

  // ---------- R9.9 Narrative Architecture (yfg_book_chapter_production) ----------
  async function saveProduction() {
    setErr('')
    const body = { chapter_id: chapter.id, ...productionForm, updated_at: new Date().toISOString() }
    const { error } = production?.id
      ? await supabase.from('yfg_book_chapter_production').update(body).eq('id', production.id)
      : await supabase.from('yfg_book_chapter_production').insert(body)
    if (error) { setErr('Narrative architecture could not be saved: ' + error.message); return }
    setMsg('Narrative architecture saved. This shapes production; it does not touch publishing or the queue.')
    loadAll()
  }

  const readyForProduction = R7_STATUS_SEQUENCE.indexOf(status) >= R7_STATUS_SEQUENCE.indexOf('architecture_ready')

  return (
    <div style={ws.overlay} role="dialog" aria-modal="true">
      <div style={ws.panel}>
        <div style={ws.header}>
          <div style={{ minWidth: 0 }}>
            <p style={ws.kicker}>Chapter Analysis &amp; Source-of-Truth Workspace</p>
            <h2 style={ws.title}>{chapter.title || `Chapter ${chapter.chapter_number}`}</h2>
            <div style={ws.metaRow}>
              <span style={ws.pill}>Chapter {chapter.chapter_number}</span>
              <span style={ws.pill}>Status: {status}</span>
              {readyForProduction && <span style={{ ...ws.pill, color: '#22c55e', borderColor: '#14532d' }}>Ready for Production</span>}
            </div>
          </div>
          <button style={{ ...ws.btn, minHeight: 40, padding: '8px 12px' }} onClick={close}>Close</button>
        </div>

        {err && <div style={{ ...ws.banner, color: '#fecaca', border: '1px solid #7f1d1d', background: 'rgba(127,29,29,0.18)' }}>{err}</div>}
        {msg && <div style={{ ...ws.banner, color: '#bbf7d0', border: '1px solid #14532d', background: 'rgba(20,83,45,0.18)' }}>{msg}</div>}
        <div style={{ ...ws.banner, color: '#cbd5e1', border: '1px solid rgba(51,65,85,0.9)', background: 'rgba(15,23,42,0.7)' }}>
          This workspace is resumable — every section saves independently, so you can leave and come back to any stage without losing progress. Nothing here touches the publishing queue.
        </div>

        {/* Original imported chapter text — read-only, for comparison against every
            section below (R9.3/R9.4 requirement: view source, compare analysis to it). */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>Original Imported Chapter Text (read-only)</h3>
          <button style={{ ...ws.btn, minHeight: 36, padding: '6px 12px', fontSize: 13, marginBottom: showFullText ? 10 : 0 }} onClick={() => setShowFullText(v => !v)}>
            {showFullText ? 'Hide full text' : `Show full text (${chapter.word_count || 0} words${chapter.source_location ? `, ${chapter.source_location}` : ''})`}
          </button>
          {showFullText && (
            <div style={{ ...ws.input, minHeight: 120, maxHeight: 320, overflowY: 'auto', whiteSpace: 'pre-wrap', color: '#cbd5e1', cursor: 'text' }}>
              {chapter.raw_source_text || '(no imported text stored for this chapter)'}
            </div>
          )}
        </section>

        {/* A. Chapter Source (R9.3: verification + notes + edit) */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>A. Chapter Source</h3>
          {sources.map(s => (
            <div key={s.id} style={{ ...ws.pill, display: 'block', width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span>
                  <span style={s.verified_at ? ws.verified : ws.unverified}>{s.verified_at ? '✓ verified' : '✗ unverified'}</span>
                  {' · '}[location: {s.location_confidence}]{s.location_label ? ` ${s.location_label}` : ''}
                </span>
                <span style={{ display: 'flex', gap: 6 }}>
                  <button style={{ ...ws.btn, minHeight: 28, padding: '4px 10px', fontSize: 12 }} onClick={() => toggleVerified('yfg_chapter_sources', s)}>
                    {s.verified_at ? 'Mark Unverified' : 'Mark Verified'}
                  </button>
                  <button style={{ ...ws.btn, minHeight: 28, padding: '4px 10px', fontSize: 12 }} onClick={() => editSource(s)}>Edit</button>
                  <button style={{ ...ws.btn, minHeight: 28, padding: '4px 10px', fontSize: 12 }} onClick={() => removeSource(s.id)}>Remove</button>
                </span>
              </div>
              <div style={{ marginTop: 6, color: '#e2e8f0' }}>
                <strong style={{ color: '#94a3b8', fontSize: 11, textTransform: 'uppercase' }}>Exact excerpt: </strong>
                {s.excerpt_text.slice(0, 200)}{s.excerpt_text.length > 200 ? '…' : ''}
              </div>
              {s.user_notes && (
                <div style={{ marginTop: 4, color: '#cbd5e1', fontStyle: 'italic' }}>
                  <strong style={{ color: '#94a3b8', fontSize: 11, textTransform: 'uppercase', fontStyle: 'normal' }}>User notes (not source text): </strong>
                  {s.user_notes.slice(0, 200)}{s.user_notes.length > 200 ? '…' : ''}
                </div>
              )}
            </div>
          ))}
          {editingSourceId && (
            <div style={{ ...ws.banner, color: '#fde68a', border: '1px solid #92400e', background: 'rgba(146,64,14,0.18)' }}>
              Editing an existing source. <button style={{ ...ws.btn, minHeight: 28, padding: '2px 10px', fontSize: 12, marginLeft: 8 }} onClick={cancelEditSource}>Cancel edit</button>
            </div>
          )}
          <label style={ws.label}>Verbatim excerpt (source/reference)</label>
          <textarea style={{ ...ws.input, minHeight: 80 }} placeholder="Exact text from the book — never paraphrased here" value={sourceForm.excerpt_text} onChange={e => { setSourceForm(p => ({ ...p, excerpt_text: e.target.value })); touch() }} />
          <label style={ws.label}>Page / location / reference</label>
          <input style={ws.input} placeholder="e.g. p. 42, Section 3, 12:30" value={sourceForm.location_label} onChange={e => { setSourceForm(p => ({ ...p, location_label: e.target.value })); touch() }} />
          <label style={ws.label}>Location confidence</label>
          <select style={ws.input} value={sourceForm.location_confidence} onChange={e => { setSourceForm(p => ({ ...p, location_confidence: e.target.value })); touch() }}>
            <option value="exact">exact</option>
            <option value="approximate">approximate</option>
            <option value="unavailable">unavailable</option>
          </select>
          <label style={ws.label}>User notes (your own commentary — not the source text itself)</label>
          <textarea style={{ ...ws.input, minHeight: 60 }} placeholder="Optional notes about this excerpt, kept separate from the exact quotation above" value={sourceForm.user_notes} onChange={e => { setSourceForm(p => ({ ...p, user_notes: e.target.value })); touch() }} />
          <button style={ws.btn} onClick={saveSource}>{editingSourceId ? 'Save Changes' : 'Add Source'}</button>
        </section>

        {/* B. Chapter Analysis (R9.4) — reuses the existing 5 yfg_chapter_analysis
            fields + confirmed_at, reorganized under the full A–J conceptual
            structure. No new schema: several closely-related conceptual
            sections deliberately share one underlying field, per the
            architecture's "reuse existing schema fields" instruction. */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>B. Chapter Analysis {analysis?.confirmed_at ? <span style={ws.verified}>(J. human-verified)</span> : <span style={ws.unverified}>(J. unverified)</span>}</h3>
          <div style={{ ...ws.banner, color: '#93c5fd', border: '1px solid #1e3a8a', background: 'rgba(30,58,138,0.18)', fontSize: 12 }}>
            AUTHOR'S CONTENT — sections A–F below record what the book itself says. Nothing here should contain YFG's own interpretation.
          </div>
          <label style={ws.label}>A. Central Idea</label>
          <textarea style={{ ...ws.input, minHeight: 60 }} value={analysisForm.central_idea} onChange={e => { setAnalysisForm(p => ({ ...p, central_idea: e.target.value })); touch() }} />
          <label style={ws.label}>B–D. Main Argument, Author's Major Claims &amp; Supporting Concepts</label>
          <textarea style={{ ...ws.input, minHeight: 60 }} value={analysisForm.authors_argument} onChange={e => { setAnalysisForm(p => ({ ...p, authors_argument: e.target.value })); touch() }} />
          <label style={ws.label}>E. Key Observations (including misconceptions the author addresses)</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={analysisForm.misconceptions_addressed} onChange={e => { setAnalysisForm(p => ({ ...p, misconceptions_addressed: e.target.value })); touch() }} />
          <label style={ws.label}>F. Important Tensions &amp; Questions</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={analysisForm.tensions_and_questions} onChange={e => { setAnalysisForm(p => ({ ...p, tensions_and_questions: e.target.value })); touch() }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button style={ws.btn} onClick={saveAnalysis}>Save Analysis</button>
            <button style={{ ...ws.btn, ...ws.gold }} disabled={!analysis?.id} onClick={confirmAnalysis}>J. Confirm / Mark Human-Verified</button>
          </div>

          <div style={{ marginTop: 14, borderTop: '1px solid rgba(51,65,85,0.6)', paddingTop: 12 }}>
            <strong style={{ color: '#D4AF37', fontSize: 13 }}>Key Quotations ({quotes.length})</strong>
            {quotes.map(q => (
              <div key={q.id} style={{ ...ws.pill, display: 'block', width: '100%' }}>
                <span style={q.source_id ? ws.verified : ws.unverified}>{q.source_id ? '✓ linked to source' : '✗ no source link'}</span> — "{q.quote_text.slice(0, 100)}" — {q.attribution || 'unattributed'}
              </div>
            ))}
            <textarea style={{ ...ws.input, minHeight: 50 }} placeholder="Quote text" value={quoteForm.quote_text} onChange={e => setQuoteForm(p => ({ ...p, quote_text: e.target.value }))} />
            <input style={ws.input} placeholder="Attribution" value={quoteForm.attribution} onChange={e => setQuoteForm(p => ({ ...p, attribution: e.target.value }))} />
            <label style={ws.label}>Link to source (required for traceability)</label>
            <select style={ws.input} value={quoteForm.source_id} onChange={e => setQuoteForm(p => ({ ...p, source_id: e.target.value }))}>
              <option value="">(no linked source — not recommended)</option>
              {sources.map(s => <option key={s.id} value={s.id}>{s.excerpt_text.slice(0, 50)}...</option>)}
            </select>
            <button style={ws.btn} onClick={addQuote}>Add Quote</button>
          </div>
        </section>

        {/* C. Scripture Connections (R9.5: relationship categorization via the
            existing dormant source_type column — DIRECT_FOUNDATION /
            SUPPORTING / POSSIBLE_CONNECTION. No schema change: source_type
            already existed, unconstrained text, just never exposed by R7's UI. */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>C. Scripture Research ({scripture.length})</h3>
          <div style={{ ...ws.banner, color: '#fbbf24', border: '1px solid #78350f', background: 'rgba(120,53,15,0.18)', fontSize: 12 }}>
            A keyword match is not theological confirmation. Categorize honestly, and treat every entry as requiring your own verification before it informs production.
          </div>
          {scripture.map(s => (
            <div key={s.id} style={{ ...ws.pill, display: 'block', width: '100%' }}>
              <span style={{
                ...ws.pill, marginRight: 8, marginBottom: 0,
                color: s.source_type === 'DIRECT_FOUNDATION' ? '#22c55e' : s.source_type === 'SUPPORTING' ? '#93c5fd' : '#94a3b8',
                borderColor: s.source_type === 'DIRECT_FOUNDATION' ? '#14532d' : s.source_type === 'SUPPORTING' ? '#1e3a8a' : '#334155',
              }}>
                {s.source_type === 'DIRECT_FOUNDATION' ? 'DIRECT FOUNDATION' : s.source_type === 'SUPPORTING' ? 'SUPPORTING' : 'POSSIBLE CONNECTION'}
              </span>
              <span style={s.verified_at ? ws.verified : ws.unverified}>{s.verified_at ? '✓ verified' : '✗ unverified'}</span>
              {' — '}{s.scripture_ref} — {s.connection_note?.slice(0, 100)}
              <button style={{ ...ws.btn, minHeight: 26, padding: '2px 8px', fontSize: 11, marginLeft: 8 }} onClick={() => toggleVerified('yfg_chapter_scripture', s)}>
                {s.verified_at ? 'Mark Unverified' : 'Mark Verified'}
              </button>
            </div>
          ))}
          <label style={ws.label}>Scripture reference</label>
          <input style={ws.input} placeholder="e.g. Psalm 42:1" value={scriptureForm.scripture_ref} onChange={e => setScriptureForm(p => ({ ...p, scripture_ref: e.target.value }))} />
          <label style={ws.label}>Relationship to the chapter's idea</label>
          <select style={ws.input} value={scriptureForm.source_type} onChange={e => setScriptureForm(p => ({ ...p, source_type: e.target.value }))}>
            <option value="DIRECT_FOUNDATION">Direct scriptural foundation</option>
            <option value="SUPPORTING">Supporting / related scripture</option>
            <option value="POSSIBLE_CONNECTION">Possible connection (needs more verification)</option>
          </select>
          <label style={ws.label}>Why it's relevant / context / cross-reference notes</label>
          <textarea style={{ ...ws.input, minHeight: 60 }} value={scriptureForm.connection_note} onChange={e => setScriptureForm(p => ({ ...p, connection_note: e.target.value }))} />
          <button style={ws.btn} onClick={addScripture}>Add Scripture Connection</button>
        </section>

        {/* D. Illustrations / Story Research (R9.6). illustration_text carries a
            first-line title (auto-derived for display, per BookImport.jsx's
            existing truncation convention) plus description/relevance/notes —
            one guided field, no new columns beyond the approved verified_at. */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>D. Illustration / Story Research ({illustrations.length})</h3>
          <div style={{ ...ws.banner, color: '#fbbf24', border: '1px solid #78350f', background: 'rgba(120,53,15,0.18)', fontSize: 12 }}>
            Never fabricate a testimony or historical event. Mark anything unverified clearly, and keep entries within the book's own conceptual boundaries.
          </div>
          {illustrations.map(i => (
            <div key={i.id} style={{ ...ws.pill, display: 'block', width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span>
                  <span style={ws.pill}>{ILLUSTRATION_TYPE_LABELS[i.illustration_type] || i.illustration_type}</span>
                  <span style={i.source_type === 'AUTHOR_SAYS' ? { color: '#93c5fd' } : { color: '#fbbf24' }}>{i.source_type === 'AUTHOR_SAYS' ? 'FROM THE BOOK' : 'YFG EXPLORES'}</span>
                  {' · '}<span style={i.verified_at ? ws.verified : ws.unverified}>{i.verified_at ? '✓ verified' : '✗ unverified'}</span>
                </span>
                <button style={{ ...ws.btn, minHeight: 26, padding: '2px 8px', fontSize: 11 }} onClick={() => toggleVerified('yfg_chapter_illustrations', i)}>
                  {i.verified_at ? 'Mark Unverified' : 'Mark Verified'}
                </button>
              </div>
              <div style={{ marginTop: 4 }}>{i.illustration_text.slice(0, 220)}{i.illustration_text.length > 220 ? '…' : ''} {i.attribution ? `— ${i.attribution}` : ''}</div>
            </div>
          ))}
          <label style={ws.label}>Illustration / story (description, why it's relevant to this chapter, and any notes — first line is used as its title)</label>
          <textarea style={{ ...ws.input, minHeight: 70 }} value={illustrationForm.illustration_text} onChange={e => setIllustrationForm(p => ({ ...p, illustration_text: e.target.value }))} />
          <label style={ws.label}>Type</label>
          <select style={ws.input} value={illustrationForm.illustration_type} onChange={e => setIllustrationForm(p => ({ ...p, illustration_type: e.target.value }))}>
            {Object.entries(ILLUSTRATION_TYPE_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <label style={ws.label}>Origin</label>
          <select style={ws.input} value={illustrationForm.source_type} onChange={e => setIllustrationForm(p => ({ ...p, source_type: e.target.value }))}>
            <option value="AUTHOR_SAYS">From the book itself</option>
            <option value="YFG_EXPLORES">YFG is bringing this in</option>
          </select>
          <label style={ws.label}>Attribution / source reference</label>
          <input style={ws.input} value={illustrationForm.attribution} onChange={e => setIllustrationForm(p => ({ ...p, attribution: e.target.value }))} />
          <button style={ws.btn} onClick={addIllustration}>Add Illustration</button>
        </section>

        {/* E. Minister/Father/Historical References (R9.7) */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>E. Minister / Father / Historical References ({references.length})</h3>
          <div style={{ ...ws.banner, color: '#fbbf24', border: '1px solid #78350f', background: 'rgba(120,53,15,0.18)', fontSize: 12 }}>
            Never fabricate a quotation. If exact wording can't be verified, label it as a paraphrase — never present it as verbatim.
          </div>
          {references.map(r => {
            const parsed = parseReferenceNote(r.note)
            return (
              <div key={r.id} style={{ ...ws.pill, display: 'block', width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span>
                    <span style={ws.pill}>{REFERENCE_TYPE_LABELS[r.reference_type] || r.reference_type}</span>
                    <strong>{r.name}</strong>
                    {!parsed.isLegacy && (
                      <span style={parsed.isQuote ? { color: '#93c5fd', marginLeft: 6 } : { color: '#fbbf24', marginLeft: 6 }}>
                        {parsed.isQuote ? 'EXACT QUOTE' : 'PARAPHRASE'}
                      </span>
                    )}
                    {' · '}<span style={r.verified_at ? ws.verified : ws.unverified}>{r.verified_at ? '✓ verified' : '✗ unverified'}</span>
                  </span>
                  <button style={{ ...ws.btn, minHeight: 26, padding: '2px 8px', fontSize: 11 }} onClick={() => toggleVerified('yfg_chapter_references', r)}>
                    {r.verified_at ? 'Mark Unverified' : 'Mark Verified'}
                  </button>
                </div>
                <div style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{parsed.display.slice(0, 300)}{parsed.display.length > 300 ? '…' : ''}</div>
              </div>
            )
          })}
          <label style={ws.label}>Type</label>
          <select style={ws.input} value={referenceForm.reference_type} onChange={e => setReferenceForm(p => ({ ...p, reference_type: e.target.value }))}>
            {Object.entries(REFERENCE_TYPE_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <label style={ws.label}>Person / source name</label>
          <input style={ws.input} placeholder="Name" value={referenceForm.name} onChange={e => setReferenceForm(p => ({ ...p, name: e.target.value }))} />
          <label style={ws.label}>Is this an exact quotation, or a paraphrase/reference?</label>
          <select style={ws.input} value={referenceForm.statement_type} onChange={e => setReferenceForm(p => ({ ...p, statement_type: e.target.value }))}>
            <option value="paraphrase">Paraphrase / reference (not verified as exact wording)</option>
            <option value="quote">Exact quote (verified wording)</option>
          </select>
          <label style={ws.label}>Statement / reference content</label>
          <textarea style={{ ...ws.input, minHeight: 60 }} value={referenceForm.statement} onChange={e => setReferenceForm(p => ({ ...p, statement: e.target.value }))} />
          <label style={ws.label}>Source citation</label>
          <input style={ws.input} placeholder="e.g. On the Incarnation, ch. 4" value={referenceForm.source_citation} onChange={e => setReferenceForm(p => ({ ...p, source_citation: e.target.value }))} />
          <label style={ws.label}>Relevance to this chapter / notes</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={referenceForm.relevance_notes} onChange={e => setReferenceForm(p => ({ ...p, relevance_notes: e.target.value }))} />
          <button style={ws.btn} onClick={addReference}>Add Reference</button>
        </section>

        {/* H. YFG Synthesis (R9.8) — the bridge between research and narrative.
            Reuses the same yfg_chapter_analysis.yfg_perspective field as
            R9.4's G–I (it's the same underlying row/concept, elaborated
            here with full research context), plus a read-only roll-up of
            everything gathered above so synthesis is genuinely grounded in
            what was actually researched, not written from memory. */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>H. YFG Synthesis</h3>
          <div style={{ ...ws.banner, color: '#fbbf24', border: '1px solid #78350f', background: 'rgba(120,53,15,0.18)', fontSize: 12 }}>
            YFG EXPLORATION — this is YFG's own synthesis, never the author's words (Section B), Scripture itself (Section C), or a reference voice (Section E). Distinguish clearly: 1) what the author says, 2) what Scripture says, 3) what supporting voices say, 4) what YFG is exploring, 5) what remains uncertain/unverified.
          </div>
          <div style={{ ...ws.pill, display: 'block', width: '100%', marginBottom: 10 }}>
            <strong style={{ color: '#94a3b8', fontSize: 11, textTransform: 'uppercase' }}>Research gathered so far — </strong>
            {sources.length} source(s) ({sources.filter(s => s.verified_at).length} verified) ·{' '}
            {scripture.length} scripture connection(s) ({scripture.filter(s => s.source_type === 'DIRECT_FOUNDATION').length} direct, {scripture.filter(s => s.verified_at).length} verified) ·{' '}
            {illustrations.length} illustration(s) ({illustrations.filter(i => i.verified_at).length} verified) ·{' '}
            {references.length} reference(s) ({references.filter(r => r.verified_at).length} verified)
          </div>
          <label style={ws.label}>Central spiritual truth · theological themes · hunger-for-God connection · relationship-with-God connection · practical transformation · tensions/questions · modern application · YFG perspective · what remains unverified</label>
          <textarea style={{ ...ws.input, minHeight: 110 }} value={analysisForm.yfg_perspective} onChange={e => { setAnalysisForm(p => ({ ...p, yfg_perspective: e.target.value })); touch() }} />
          <button style={ws.btn} onClick={saveAnalysis}>Save Synthesis</button>
        </section>

        {/* Status progression */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>Chapter Journey Progress</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {R7_STATUS_SEQUENCE.map((s, i) => (
              <span key={s} style={{ ...ws.pill, ...(i <= currentIdx ? { color: '#22c55e', borderColor: '#14532d' } : {}) }}>{i <= currentIdx ? '✓ ' : ''}{s}</span>
            ))}
          </div>
          {nextStatus
            ? <button style={{ ...ws.btn, ...ws.gold }} onClick={advanceStatus}>Advance to "{nextStatus}"</button>
            : <div style={{ color: '#22c55e', fontSize: 13 }}>This chapter has reached the end of the R7 workflow (architecture_ready). Production is a later phase.</div>}
        </section>

        {/* R9.9 — Book Journey Narrative Architecture. Uses yfg_book_chapter_production
            fields that already existed from R5 but were never exposed by R7's UI
            (which only checked for the row's existence). Not every field must be
            used for every chapter — the flow adapts to what the chapter actually
            needs; fields explicitly welcome multiple beats/stories/scripture
            moments as free text rather than forcing a rigid one-per-field shape. */}
        <section style={ws.section}>
          <h3 style={ws.sectionTitle}>Narrative Architecture {production ? <span style={{ ...ws.pill, marginLeft: 6 }}>status: {production.status}</span> : null}</h3>
          <div style={{ ...ws.banner, color: '#cbd5e1', border: '1px solid rgba(51,65,85,0.9)', background: 'rgba(15,23,42,0.7)', fontSize: 12 }}>
            A video should feel like "let me take you on a journey through this idea," not "here is a summary of Chapter 1." Adapt this flow to the actual chapter — not every field needs content, and any field can hold multiple beats, stories, or Scripture placements if the chapter calls for it. This prepares material for production only; nothing here publishes or queues anything.
          </div>
          <label style={ws.label}>Production title</label>
          <input style={ws.input} value={productionForm.production_title} onChange={e => setProductionForm(p => ({ ...p, production_title: e.target.value }))} />
          <label style={ws.label}>Hook (opening)</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={productionForm.opening_hook} onChange={e => setProductionForm(p => ({ ...p, opening_hook: e.target.value }))} />
          <label style={ws.label}>Question / Tension &amp; Introduction</label>
          <textarea style={{ ...ws.input, minHeight: 60 }} value={productionForm.introduction} onChange={e => setProductionForm(p => ({ ...p, introduction: e.target.value }))} />
          <label style={ws.label}>Core Idea, Explanation &amp; Deeper Insight (main teaching points — may include multiple beats)</label>
          <textarea style={{ ...ws.input, minHeight: 80 }} value={productionForm.main_teaching_points} onChange={e => setProductionForm(p => ({ ...p, main_teaching_points: e.target.value }))} />
          <label style={ws.label}>Scripture Foundation (how Scripture is placed/integrated — draw from Section C)</label>
          <textarea style={{ ...ws.input, minHeight: 60 }} value={productionForm.scripture_integration} onChange={e => setProductionForm(p => ({ ...p, scripture_integration: e.target.value }))} />
          <label style={ws.label}>Story / Illustration moments (may include multiple stories — draw from Section D)</label>
          <textarea style={{ ...ws.input, minHeight: 60 }} value={productionForm.story_opportunity} onChange={e => setProductionForm(p => ({ ...p, story_opportunity: e.target.value }))} />
          <label style={ws.label}>Practical Application</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={productionForm.practical_application} onChange={e => setProductionForm(p => ({ ...p, practical_application: e.target.value }))} />
          <label style={ws.label}>Reflection moments / questions</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={productionForm.reflection_questions} onChange={e => setProductionForm(p => ({ ...p, reflection_questions: e.target.value }))} />
          <label style={ws.label}>Spiritual Response / Prayer moment</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={productionForm.prayer_section} onChange={e => setProductionForm(p => ({ ...p, prayer_section: e.target.value }))} />
          <label style={ws.label}>Conclusion</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={productionForm.conclusion} onChange={e => setProductionForm(p => ({ ...p, conclusion: e.target.value }))} />
          <label style={ws.label}>Call to Action / Response</label>
          <textarea style={{ ...ws.input, minHeight: 50 }} value={productionForm.suggested_cta} onChange={e => setProductionForm(p => ({ ...p, suggested_cta: e.target.value }))} />
          <button style={ws.btn} onClick={saveProduction}>{production ? 'Save Narrative Architecture' : 'Create Narrative Architecture'}</button>
        </section>

        {/* R9.10 — Production Bridge (component defined below the workspace) */}
        {production && (
          <ProductionBridge
            production={production}
            supabase={supabase}
            ws={ws}
            onErr={setErr}
            onMsg={setMsg}
            onRefresh={loadAll}
          />
        )}

        <div style={ws.bar}>
          <button style={{ ...ws.btn, ...ws.primary, flex: '1 1 100%' }} onClick={close}>Back to Chapter List</button>
        </div>
      </div>
    </div>
  )
}

// ---------- R9.10: Book Journey Production Bridge ----------
// The smallest possible adapter between yfg_book_chapter_production and the
// EXISTING canonical publishing path. It does NOT insert into
// content_queue_main and does NOT duplicate PublishingWorkspace's logic —
// it mounts that exact same component, reused as-is.
//
// One real incompatibility had to be bridged: yfg_publishing_packages.
// production_id carries a hard foreign key to yfg_content_production (the
// Content Research pipeline's table), so a yfg_book_chapter_production id
// can never be written there. yfg_publishing_packages.content_origin_id is
// the deliberately unconstrained generic pointer instead (confirmed via the
// live schema: no CHECK/unique constraint on it, and 'book_journey' already
// exists as a first-class value in src/lib/yfgAssets.js's ORIGIN_TYPES/
// ORIGIN_LABELS, unused until now). The shim below spreads the real
// production row (so PublishingWorkspace's own packageFromProduction() maps
// opening_hook/introduction/main_teaching_points/etc. — the exact same
// field names yfg_book_chapter_production already uses) but strips `id` so
// PublishingWorkspace's payload() resolves production_id to null instead of
// a value that would violate the foreign key.
function ProductionBridge({ production, supabase, ws, onErr, onMsg, onRefresh }) {
  const [pkgRow, setPkgRow] = useState(null)
  const [showPublishing, setShowPublishing] = useState(false)
  const [busy, setBusy] = useState(false)

  const isApproved = production.status === 'approved' || production.status === 'queued' || production.status === 'completed'

  async function approveForProduction() {
    setBusy(true); onErr(''); onMsg('')
    const { error } = await supabase.from('yfg_book_chapter_production')
      .update({ status: 'approved', approved_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', production.id)
    setBusy(false)
    if (error) { onErr('Could not approve for production: ' + error.message); return }
    onMsg('Narrative architecture approved for production.')
    onRefresh && onRefresh()
  }

  async function openPublishing() {
    onErr(''); onMsg('')
    if (!isApproved) { onErr('Approve the narrative architecture for production before preparing the publishing package.'); return }
    const { data, error } = await supabase.from('yfg_publishing_packages')
      .select('*').eq('content_origin_type', 'book_journey').eq('content_origin_id', production.id).maybeSingle()
    if (error) { onErr('Publishing package could not be loaded: ' + error.message); return }
    setPkgRow(data || null)
    setShowPublishing(true)
  }

  return (
    <section style={ws.section}>
      <h3 style={ws.sectionTitle}>Production Bridge</h3>
      <div style={{ ...ws.banner, color: '#cbd5e1', border: '1px solid rgba(51,65,85,0.9)', background: 'rgba(15,23,42,0.7)', fontSize: 12 }}>
        This routes through the existing PublishingWorkspace, yfg_publishing_packages, yfg_content_assets, and content_queue_main — the same canonical path Content Research uses. Nothing here writes to the queue directly, and nothing is published or scheduled automatically.
      </div>
      <div style={{ ...ws.pill, display: 'block', width: '100%', marginBottom: 10 }}>
        Narrative status: <strong>{production.status}</strong>{production.approved_at ? ' · approved' : ''}
      </div>
      {!isApproved && (
        <button style={{ ...ws.btn, ...ws.gold, marginRight: 8 }} disabled={busy} onClick={approveForProduction}>
          Approve Narrative for Production
        </button>
      )}
      <button style={ws.btn} disabled={!isApproved} onClick={openPublishing}>Open Publishing Workspace</button>

      {showPublishing && (
        <PublishingWorkspace
          idea={null}
          production={{ ...production, id: undefined }}
          pkg={pkgRow}
          supabase={supabase}
          originType="book_journey"
          originId={production.id}
          onSaved={p => setPkgRow(p)}
          onQueued={() => {}}
          onClose={() => setShowPublishing(false)}
        />
      )}
    </section>
  )
}

// ---------- Chapter List for a Book ----------
function ChapterList({ book, supabase, styles, onOpenChapter, onBack }) {
  const [chapters, setChapters] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [form, setForm] = useState({ chapter_number: '', title: '', theme: '' })

  async function load() {
    setLoading(true); setErr('')
    const { data, error } = await supabase.from('yfg_book_chapters').select('*').eq('book_id', book.id).order('chapter_number', { ascending: true })
    if (error) { setErr('Chapters could not be loaded: ' + error.message); setLoading(false); return }
    setChapters(data || []); setLoading(false)
  }
  useEffect(() => { load() /* eslint-disable-next-line */ }, [book.id])

  async function addChapter() {
    setErr(''); setMsg('')
    const num = Number(form.chapter_number)
    if (!num || num < 1) { setErr('Enter a valid chapter number.'); return }
    const { error } = await supabase.from('yfg_book_chapters').insert({
      book_id: book.id, chapter_number: num, title: form.title || null, theme: form.theme || null,
    })
    if (error) {
      setErr(String(error.code) === '23505'
        ? `Chapter ${num} already exists for this book. Duplicate not created.`
        : 'Chapter could not be saved: ' + error.message)
      return
    }
    setForm({ chapter_number: '', title: '', theme: '' })
    setMsg('Chapter added.'); load()
  }

  const st = styles.card || fallback.card
  const input = fallback.input
  const btn = fallback.btn

  return (
    <div style={st}>
      <button style={btn} onClick={onBack}>&larr; Back to books</button>
      <h3 style={{ margin: '10px 0 4px', color: '#fff' }}>{book.title}</h3>
      <div style={{ color: '#94a3b8', fontSize: 13, marginBottom: 8 }}>{book.author || 'Unknown author'} · {chapters.length} chapter(s)</div>

      {err && <div style={{ color: '#fecaca', marginBottom: 8 }}>{err}</div>}
      {msg && <div style={{ color: '#bbf7d0', marginBottom: 8 }}>{msg}</div>}

      {loading ? <div style={{ color: '#94a3b8' }}>Loading…</div> : chapters.map(c => (
        <div key={c.id} style={{ ...fallback.pill, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', cursor: 'pointer' }} onClick={() => onOpenChapter(c)}>
          <span>Ch. {c.chapter_number}: {c.title || '(untitled)'}</span>
          <span style={{ fontSize: 11, opacity: 0.8 }}>{c.status}</span>
        </div>
      ))}

      <div style={fallback.section}>
        <strong style={{ color: '#D4AF37' }}>Add Chapter</strong>
        <Row>
          <input style={{ ...input, flex: '0 1 120px' }} type="number" placeholder="Chapter #" value={form.chapter_number} onChange={e => setForm(p => ({ ...p, chapter_number: e.target.value }))} />
          <input style={{ ...input, flex: '1 1 200px' }} placeholder="Chapter title" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} />
        </Row>
        <input style={input} placeholder="Theme (optional)" value={form.theme} onChange={e => setForm(p => ({ ...p, theme: e.target.value }))} />
        <button style={{ ...btn, ...fallback.primary }} onClick={addChapter}>Add Chapter</button>
      </div>
    </div>
  )
}

// ---------- Book Library (top level) ----------
export default function BookLibrary({ ctx = {} }) {
  const supabase = ctx.supabase || defaultSupabase
  const styles = ctx.styles || {}

  const [books, setBooks] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [form, setForm] = useState({ title: '', author: '', source_format: 'manual_notes' })
  const [openBook, setOpenBook] = useState(null)
  const [openChapter, setOpenChapter] = useState(null)
  const [openImport, setOpenImport] = useState(false)

  async function load() {
    setLoading(true); setErr('')
    const { data, error } = await supabase.from('yfg_books').select('*').order('created_at', { ascending: false })
    if (error) { setErr('Books could not be loaded: ' + error.message); setLoading(false); return }
    setBooks(data || []); setLoading(false)
  }
  useEffect(() => { load() /* eslint-disable-next-line */ }, [])

  async function addBook() {
    setErr(''); setMsg('')
    if (!form.title.trim()) { setErr('Give the book a title first.'); return }
    const { error } = await supabase.from('yfg_books').insert({ title: form.title.trim(), author: form.author || null, source_format: form.source_format })
    if (error) { setErr('Book could not be saved: ' + error.message); return }
    setForm({ title: '', author: '', source_format: 'manual_notes' })
    setMsg('Book added.'); load()
  }

  const st = styles.card || fallback.card
  const input = fallback.input
  const btn = fallback.btn

  if (openImport) {
    return <BookImport
      supabase={supabase}
      onClose={() => setOpenImport(false)}
      onImported={book => { setOpenImport(false); load(); setOpenBook(book) }}
    />
  }

  if (openChapter) {
    return <ChapterDetail
      chapter={openChapter}
      supabase={supabase}
      styles={styles}
      onBack={() => setOpenChapter(null)}
      onStatusChange={updated => setOpenChapter(updated)}
    />
  }

  if (openBook) {
    return <ChapterList
      book={openBook}
      supabase={supabase}
      styles={styles}
      onOpenChapter={setOpenChapter}
      onBack={() => setOpenBook(null)}
    />
  }

  return (
    <div>
      <div style={{ ...st, marginBottom: 16 }}>
        <h2 style={{ margin: '0 0 6px', color: '#fff' }}>Book Journey — Book Library</h2>
        <div style={{ color: '#94a3b8', fontSize: 13 }}>
          Foundation layer (Phase R6). Manual entry only — automated PDF/DOCX/EPUB import is not yet
          available and requires a new dependency to be approved separately. This never writes to the
          existing production queue or publishing system.
        </div>
      </div>

      {err && <div style={{ ...st, color: '#fecaca' }}>{err}</div>}
      {msg && <div style={{ ...st, color: '#bbf7d0' }}>{msg}</div>}

      <div style={st}>
        <strong style={{ color: '#D4AF37' }}>Import Book (R9.1 — .txt only)</strong>
        <p style={{ color: '#94a3b8', fontSize: 13, margin: '6px 0 10px' }}>
          Upload a plain-text book. Chapter structure is detected and shown for your review before anything is saved —
          the original text is preserved as-is. PDF, EPUB, and DOCX are not supported yet.
        </p>
        <button style={{ ...btn, ...fallback.primary }} onClick={() => setOpenImport(true)}>Import .txt Book</button>
      </div>

      <div style={st}>
        <strong style={{ color: '#D4AF37' }}>Add Book</strong>
        <Row>
          <input style={{ ...input, flex: '1 1 200px' }} placeholder="Title" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} />
          <input style={{ ...input, flex: '1 1 160px' }} placeholder="Author" value={form.author} onChange={e => setForm(p => ({ ...p, author: e.target.value }))} />
        </Row>
        <select style={input} value={form.source_format} onChange={e => setForm(p => ({ ...p, source_format: e.target.value }))}>
          <option value="manual_notes">manual_notes</option>
          <option value="text">text</option>
          <option value="pdf">pdf (source only — no automated parsing yet)</option>
          <option value="epub">epub (source only — no automated parsing yet)</option>
          <option value="audio_transcript">audio_transcript</option>
        </select>
        <button style={{ ...btn, ...fallback.primary }} onClick={addBook}>Add Book</button>
      </div>

      <div style={st}>
        <strong style={{ color: '#D4AF37' }}>Books ({books.length})</strong>
        {loading ? <div style={{ color: '#94a3b8', marginTop: 8 }}>Loading…</div> : books.map(b => (
          <div key={b.id} style={{ ...fallback.pill, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', marginTop: 8, cursor: 'pointer' }} onClick={() => setOpenBook(b)}>
            <span>{b.title} {b.author ? `— ${b.author}` : ''}</span>
            <span style={{ fontSize: 11, opacity: 0.8 }}>{b.status}</span>
          </div>
        ))}
        {!loading && books.length === 0 && <div style={{ color: '#94a3b8', marginTop: 8 }}>No books yet.</div>}
      </div>
    </div>
  )
}
