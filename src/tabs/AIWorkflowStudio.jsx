import { useEffect, useMemo, useState } from 'react'

const examples = {
  research_brief: { research_question: '', audience_need: '', pillar: '', sources: [{ title: '', url: 'https://', published_at: '', accessed_at: '', claim_supported: '', evidence_excerpt: '' }] },
  series_evaluation: { series_name: '', series_charter: '', episodes: [{ title: '', published_at: '', source_message_id: '' }], dated_metrics: [], ministry_feedback: [] },
  video_blueprint: { source_message_id: '', approved_source: '', pillar: '', platform: 'YouTube', target_duration_seconds: 60, audience_need: '', scripture_context: [], source_refs: [] },
  first_script_draft: { source_message_id: '', approved_research: [], scripture_context: [], audience_need: '', format: 'short_video' },
  repurposing_package: { source_message_id: '', source_status: 'approved', approved_script: '', target_formats: ['caption', 'short_video'], source_refs: [] },
  performance_report: { series_name: '', dated_metrics: [], ministry_feedback: [] },
}

const labels = {
  research_brief: 'Research brief', series_evaluation: 'Series evaluation', video_blueprint: 'Video blueprint',
  first_script_draft: 'First script draft', repurposing_package: 'Repurposing package', performance_report: 'Performance report',
}

export default function AIWorkflowStudio({ supabase, styles }) {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [template, setTemplate] = useState('research_brief')
  const [input, setInput] = useState(() => JSON.stringify(examples.research_brief, null, 2))
  const [requestKey, setRequestKey] = useState('')
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [supabase])

  const card = styles.card
  const button = styles.actionButton
  const helper = useMemo(() => ({
    research_brief: 'Provide dated source records. For each claim, include evidence_excerpt or notes; this workflow does not browse the web.',
    series_evaluation: 'Include dated episodes, dated metrics with denominators, and ministry feedback as distinct data.',
    video_blueprint: 'Use one approved source message and specify duration in seconds.',
    first_script_draft: 'Pass approved research and Scripture context. The output remains a draft for human review.',
    repurposing_package: 'Repurposing is limited to one source message whose source_status is approved.',
    performance_report: 'Include dated metrics and ministry feedback separately. Recommendations will state limitations.',
  })[template], [template])

  async function signIn(event) {
    event.preventDefault(); setBusy(true); setError('')
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError) setError(authError.message)
    else setSession(data.session)
    setBusy(false)
  }

  async function signOut() {
    await supabase.auth.signOut(); setSession(null); setResult(null)
  }

  async function runWorkflow(key = crypto.randomUUID()) {
    setBusy(true); setError(''); setResult(null); setRequestKey(key)
    try {
      const parsed = JSON.parse(input)
      const { data, error: invokeError } = await supabase.functions.invoke('yfg-ai-workflow', {
        body: { template, template_version: '1.0.0', idempotency_key: key, input: parsed },
      })
      if (invokeError) throw invokeError
      if (data?.status === 'failed') throw new Error(data.error || 'Workflow failed. Retry with the same key after reviewing the failure.')
      setResult(data)
    } catch (e) {
      setError(e?.message || 'Workflow request failed.')
    } finally { setBusy(false) }
  }

  return (
    <div>
      <h2 style={styles.subtitle}>Editorial AI Workflows</h2>
      <p>Select a versioned workflow. AI returns source-linked drafts and cannot approve, schedule, or publish.</p>
      <figure style={{ ...card, maxWidth: 440, margin: '16px 0' }}>
        <img src="/yfg-presenter-concept-v1.png" alt="Concept portrait of YFG's fictional Chinese male AI presenter" style={{ display: 'block', width: '100%', borderRadius: 10 }} />
        <figcaption style={{ marginTop: 8 }}>Fictional AI host concept. Identify the presenter as synthetic; never imply a real person's identity, biography, testimony, or credentials.</figcaption>
      </figure>
      <div style={{ ...card, borderColor: '#f59e0b' }}>
        <strong>Human review is required.</strong>
        <p style={{ marginBottom: 0 }}>AI output is assistance, not factual, biblical, pastoral, copyright, or consent authority. Review Scripture context, exact quotations, rights, sensitive stories, and every final script yourself.</p>
      </div>

      {!session ? (
        <form style={card} onSubmit={signIn}>
          <h3>Editorial sign in</h3>
          <p>Use an invited Supabase Auth account. Public sign-up is disabled; a project administrator must provision your editorial role.</p>
          <label>Email<input style={styles.input} type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
          <label>Password<input style={styles.input} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
          <button style={button} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          {error && <p role="alert">{error}</p>}
        </form>
      ) : (
        <>
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
              <span>Signed in as {session.user.email}</span><button style={button} onClick={signOut}>Sign out</button>
            </div>
            <label>Workflow template
              <select style={styles.input} value={template} onChange={e => { const next = e.target.value; setTemplate(next); setInput(JSON.stringify(examples[next], null, 2)); setResult(null); setRequestKey('') }}>
                {Object.entries(labels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
              </select>
            </label>
            <p style={{ color: '#cbd5e1' }}>{helper}</p>
            <label>Structured input (JSON)
              <textarea style={{ ...styles.textarea, minHeight: 320, fontFamily: 'monospace' }} value={input} onChange={e => setInput(e.target.value)} spellCheck="false" />
            </label>
            <button style={button} disabled={busy} onClick={() => runWorkflow()}>{busy ? 'Preparing draft…' : 'Run workflow'}</button>
            {error && <div role="alert" style={{ color: '#fca5a5', marginTop: 12 }}>{error}{requestKey && <button style={button} disabled={busy} onClick={() => runWorkflow(requestKey)}>Retry same job</button>}</div>}
          </div>
          {result && <div style={card}>
            <h3>{labels[template]} · {result.status || 'draft'}</h3>
            <p><strong>AI-assisted draft — not approved or publishable.</strong></p>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(result.output, null, 2)}</pre>
          </div>}
        </>
      )}
    </div>
  )
}
