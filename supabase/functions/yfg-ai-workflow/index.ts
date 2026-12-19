import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { canRetryWorkflow, hasEditorialRole, isIdempotentReplay } from './workflowGuards.js'

const templates = {
  research_brief: {
    required: ['research_question', 'audience_need', 'pillar', 'sources'],
    instructions: 'Summarize only the supplied evidence. Map each claim to a supplied source and date. Distinguish evidence from inference, include counterevidence and research gaps. Do not invent or fetch sources.',
  },
  series_evaluation: {
    required: ['series_name', 'series_charter', 'episodes', 'dated_metrics', 'ministry_feedback'],
    instructions: 'Evaluate the series promise, editorial quality, workload, audience evidence, and ministry feedback. Separate ministry outcomes from growth and revenue. Do not infer causation from correlation.',
  },
  video_blueprint: {
    required: ['source_message_id', 'approved_source', 'pillar', 'platform', 'target_duration_seconds', 'audience_need'],
    instructions: 'Create a timed video blueprint for the approved source. Preserve the supplied Scripture context and source references. Identify asset rights needs and review questions.',
  },
  first_script_draft: {
    required: ['source_message_id', 'approved_research', 'scripture_context', 'audience_need', 'format'],
    instructions: 'Produce a first draft only from supplied approved research. Preserve Scripture context. Mark any paraphrase and exact quotation distinctly; never invent quotations. Flag theological interpretation for human review.',
  },
  repurposing_package: {
    required: ['source_message_id', 'source_status', 'approved_script', 'target_formats'],
    instructions: 'Repurpose only the single supplied approved source message. Every derivative must retain that source ID and supplied references. Do not add unsupported claims. All outputs remain drafts.',
  },
  performance_report: {
    required: ['series_name', 'dated_metrics', 'ministry_feedback'],
    instructions: 'Report dated observations, denominators, missing data, comparisons, uncertainty, and next measurements. Keep ministry outcomes, growth metrics, and revenue separate. Do not claim causation.',
  },
}

const outputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'summary', 'draft', 'outline', 'source_refs', 'uncertainties', 'human_review_required', 'quote_labels', 'completeness', 'recommendations', 'workflow_state'],
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    draft: { type: 'string' },
    outline: { type: 'array', items: { type: 'string' } },
    source_refs: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title','url','published_at','accessed_at','claim_supported'], properties: { title: { type: 'string' }, url: { type: 'string' }, published_at: { type: 'string' }, accessed_at: { type: 'string' }, claim_supported: { type: 'string' } } } },
    uncertainties: { type: 'array', items: { type: 'string' } },
    human_review_required: { type: 'boolean', enum: [true] },
    quote_labels: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text','kind','source_ref'], properties: { text: { type: 'string' }, kind: { type: 'string', enum: ['paraphrase','exact_quote','unverified'] }, source_ref: { type: 'string' } } } },
    completeness: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['item','complete','note'], properties: { item: { type: 'string' }, complete: { type: 'boolean' }, note: { type: 'string' } } } },
    recommendations: { type: 'array', items: { type: 'string' } },
    workflow_state: { type: 'string', enum: ['draft'] },
  },
}

const json = (body: unknown, status = 200, origin = '') => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    ...(origin ? { 'access-control-allow-origin': origin, 'vary': 'Origin' } : {}),
  },
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function validateInput(template: keyof typeof templates, input: Record<string, unknown>) {
  const missing = templates[template].required.filter((key) => {
    const value = input[key]
    return value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && value.length === 0)
  })
  if (missing.length) return `Missing required inputs: ${missing.join(', ')}`
  if (template === 'repurposing_package' && input.source_status !== 'approved') return 'Repurposing requires exactly one approved source message.'
  if (template === 'video_blueprint' && (!Number.isInteger(input.target_duration_seconds) || Number(input.target_duration_seconds) < 15 || Number(input.target_duration_seconds) > 3600)) return 'target_duration_seconds must be an integer from 15 to 3600.'
  if (Array.isArray(input.sources)) {
    for (const source of input.sources) {
      if (!isRecord(source) || !['title','url','published_at','accessed_at','claim_supported'].every((key) => typeof source[key] === 'string' && String(source[key]).trim())) return 'Each source requires title, HTTPS URL, published/accessed dates, and claim_supported.'
      try { if (new URL(String(source.url)).protocol !== 'https:') return 'Source URLs must use HTTPS.' } catch { return 'A source URL is invalid.' }
    }
  }
  if (template === 'research_brief' && (!Array.isArray(input.sources) || input.sources.length === 0)) return 'Research briefs need dated source records; AI will not invent or fetch evidence.'
  return null
}

function sourceRefs(input: Record<string, unknown>) {
  if (Array.isArray(input.sources)) return input.sources
  if (Array.isArray(input.source_refs)) return input.source_refs
  if (Array.isArray(input.approved_research)) return input.approved_research
  return []
}

Deno.serve(async (request) => {
  const configuredOrigin = Deno.env.get('YFG_APP_ORIGIN') || ''
  const requestOrigin = request.headers.get('origin') || ''
  const allowedOrigin = configuredOrigin && requestOrigin === configuredOrigin ? configuredOrigin : ''
  if (request.method === 'OPTIONS') {
    if (configuredOrigin && requestOrigin !== configuredOrigin) return json({ error: 'origin_not_allowed' }, 403)
    return new Response(null, { status: 204, headers: { 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type', ...(allowedOrigin ? { 'access-control-allow-origin': allowedOrigin, 'vary': 'Origin' } : {}) } })
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, allowedOrigin)
  if (configuredOrigin && requestOrigin && requestOrigin !== configuredOrigin) return json({ error: 'origin_not_allowed' }, 403)
  if (Number(request.headers.get('content-length') || 0) > 200_000) return json({ error: 'input_too_large' }, 413, allowedOrigin)

  const authorization = request.headers.get('authorization') || ''
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1]
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  const serviceKey = Deno.env.get('YFG_SERVICE_ROLE_KEY')
  if (!bearer || !supabaseUrl || !anonKey || !serviceKey) return json({ error: 'auth_or_server_configuration_missing' }, 401, allowedOrigin)

  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${bearer}` } }, auth: { persistSession: false, autoRefreshToken: false } })
  const { data: userResult, error: authError } = await userClient.auth.getUser(bearer)
  if (authError || !userResult.user) return json({ error: 'unauthorized' }, 401, allowedOrigin)

  const service = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: member, error: memberError } = await service.from('yfg_editorial_members').select('role,active').eq('user_id', userResult.user.id).maybeSingle()
  if (memberError || !hasEditorialRole(member)) return json({ error: 'editorial_membership_required' }, 403, allowedOrigin)

  let body: unknown
  try {
    const raw = await request.text()
    if (new TextEncoder().encode(raw).length > 200_000) return json({ error: 'input_too_large' }, 413, allowedOrigin)
    body = JSON.parse(raw)
  } catch { return json({ error: 'invalid_json' }, 400, allowedOrigin) }
  if (!isRecord(body) || !isRecord(body.input) || typeof body.template !== 'string' || !(body.template in templates) || typeof body.idempotency_key !== 'string' || body.idempotency_key.length < 8 || body.idempotency_key.length > 180) return json({ error: 'invalid_request' }, 400, allowedOrigin)

  const template = body.template as keyof typeof templates
  const validationError = validateInput(template, body.input)
  if (validationError) return json({ error: 'invalid_workflow_input', message: validationError }, 400, allowedOrigin)

  const apiKey = Deno.env.get('OPENAI_API_KEY')
  const model = Deno.env.get('YFG_OPENAI_MODEL')
  if (!apiKey || !model) return json({ error: 'ai_provider_not_configured' }, 503, allowedOrigin)

  const jobTable = service.from('yfg_ai_workflow_jobs')
  const requesterId = userResult.user.id
  const key = body.idempotency_key
  let { data: job } = await jobTable.select('*').eq('requester_id', requesterId).eq('idempotency_key', key).maybeSingle()
  if (job && !isIdempotentReplay(job, template, body.input)) return json({ error: 'idempotency_key_reuse_conflict' }, 409, allowedOrigin)
  if (job?.status === 'succeeded' || job?.status === 'running' || job?.status === 'queued') return json({ job_id: job.id, status: job.status, output: job.output || null, reused: true }, 200, allowedOrigin)
  if (job?.status === 'failed') {
    if (!canRetryWorkflow(job.status, job.attempts)) return json({ job_id: job.id, status: 'failed', error: 'retry_limit_reached' }, 409, allowedOrigin)
    const { data: retry } = await jobTable.update({ status: 'running', attempts: job.attempts + 1, error_code: null, error_summary: null, started_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', job.id).eq('status', 'failed').select().maybeSingle()
    if (!retry) return json({ job_id: job.id, status: 'running', reused: true }, 202, allowedOrigin)
    job = retry
  } else {
    const { data: inserted, error: insertError } = await jobTable.insert({ requester_id: requesterId, template, template_version: '1.0.0', idempotency_key: key, input: body.input, source_refs: sourceRefs(body.input), provider: 'openai', model, status: 'running', attempts: 1, started_at: new Date().toISOString() }).select().single()
    if (insertError) {
      const { data: existing } = await jobTable.select('*').eq('requester_id', requesterId).eq('idempotency_key', key).maybeSingle()
      if (existing) return json({ job_id: existing.id, status: existing.status, output: existing.output || null, reused: true }, 200, allowedOrigin)
      return json({ error: 'job_create_failed' }, 500, allowedOrigin)
    }
    job = inserted
  }

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        instructions: `You are a draft assistant for a Scripture-rooted Christian media ministry. You are not theological, factual, pastoral, legal, or rights authority. ${templates[template].instructions} Return the requested JSON shape. Preserve only supplied source references. Mark all interpretation, quotation, rights, consent, and fact questions as requiring human review. Never claim content is approved, biblically correct, licensed, or ready to publish.`,
        input: JSON.stringify({ template: job.template, input: job.input, supplied_source_references: job.source_refs }),
        text: { format: { type: 'json_schema', name: 'yfg_workflow_output', strict: true, schema: outputSchema } },
      }),
    })
    if (!response.ok) throw new Error(`provider_http_${response.status}`)
    const providerResponse = await response.json()
    const rawOutput = Array.isArray(providerResponse.output)
      ? providerResponse.output.flatMap((item: Record<string, unknown>) => item.type === 'message' && Array.isArray(item.content) ? item.content.filter((part: Record<string, unknown>) => part.type === 'output_text').map((part: Record<string, unknown>) => part.text) : []).join('')
      : ''
    const output = JSON.parse(rawOutput)
    output.source_refs = job.source_refs
    output.human_review_required = true
    output.workflow_state = 'draft'
    const completedAt = new Date().toISOString()
    const { error: saveError } = await jobTable.update({ status: 'succeeded', output, completed_at: completedAt, updated_at: completedAt }).eq('id', job.id)
    if (saveError) throw new Error('job_output_store_failed')
    await service.from('yfg_workflow_audit_log').insert({ actor_id: requesterId, ai_job_id: job.id, action: 'ai_draft_completed', details: { template, template_version: '1.0.0', provider: 'openai', model } })
    return json({ job_id: job.id, status: 'succeeded', output, reused: false }, 200, allowedOrigin)
  } catch (error) {
    const code = error instanceof Error ? error.message : 'workflow_failed'
    await jobTable.update({ status: 'failed', error_code: code, error_summary: 'AI workflow failed; retry with the same idempotency key after reviewing the failure.', completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', job.id)
    await service.from('yfg_workflow_audit_log').insert({ actor_id: requesterId, ai_job_id: job.id, action: 'ai_draft_failed', details: { template, error_code: code } })
    return json({ job_id: job.id, status: 'failed', error: code }, 502, allowedOrigin)
  }
})
