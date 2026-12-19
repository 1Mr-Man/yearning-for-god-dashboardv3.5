import { describe, expect, it } from 'vitest'
import { buildSermonPostText, canMarkPublished, canTransitionEditorialState, createWeeklySchedule, editorialPackageCompleteness, EDITORIAL_STATES, isValidSchedule, QUEUE_STATUSES } from './contentWorkflow'
import { canRetryWorkflow, canScheduleQueueItem, hasConfirmedPlatformPost, hasEditorialRole, isIdempotentReplay } from '../../supabase/functions/yfg-ai-workflow/workflowGuards.js'

describe('schedule utilities', () => {
  it('creates seven days with the requested number of spaced posts', () => {
    const schedule = createWeeklySchedule({ startDate: '2026-01-05T00:00:00.000Z', postsPerDay: 3, intervalMinutes: 25 })
    expect(schedule).toHaveLength(7)
    expect(schedule.every((day) => day.length === 3)).toBe(true)
    expect(new Date(schedule[0][1]).getTime() - new Date(schedule[0][0]).getTime()).toBe(25 * 60_000)
    expect(new Date(schedule[6][0]).getDate()).toBe(11)
  })

  it('rejects invalid schedule inputs', () => {
    expect(isValidSchedule('not-a-date')).toBe(false)
    expect(() => createWeeklySchedule({ startDate: '2026-01-05', postsPerDay: -1, intervalMinutes: 5 })).toThrow(RangeError)
    expect(() => createWeeklySchedule({ startDate: '2026-01-05', postsPerDay: 1, intervalMinutes: 0 })).toThrow(RangeError)
    expect(() => createWeeklySchedule({ startDate: '2026-01-05', postsPerDay: 80, intervalMinutes: 20 })).toThrow(RangeError)
  })
})

describe('queue publishing status', () => {
  it('recognizes supported queue states', () => {
    expect(QUEUE_STATUSES).toEqual(['draft', 'scheduled', 'published', 'failed'])
  })

  it('requires a public URL or verified platform response before publication', () => {
    expect(canMarkPublished()).toBe(false)
    expect(canMarkPublished({ liveUrl: 'javascript:alert(1)' })).toBe(false)
    expect(canMarkPublished({ liveUrl: 'https://example.com/post/123' })).toBe(true)
    expect(canMarkPublished({ platformVerified: true })).toBe(true)
  })
})

describe('editorial workflow gates', () => {
  it('exposes the explicit editorial lifecycle', () => {
    expect(EDITORIAL_STATES).toEqual(['brief', 'draft', 'needs_review', 'approved', 'scheduled', 'published', 'failed'])
  })

  it('requires approval before scheduling and platform confirmation before published', () => {
    expect(canTransitionEditorialState('brief', 'scheduled')).toBe(false)
    expect(canTransitionEditorialState('draft', 'approved')).toBe(false)
    expect(canTransitionEditorialState('approved', 'scheduled')).toBe(true)
    expect(canTransitionEditorialState('scheduled', 'published')).toBe(false)
    expect(canTransitionEditorialState('scheduled', 'published', { platformConfirmed: true })).toBe(true)
    expect(canTransitionEditorialState('published', 'draft')).toBe(false)
  })

  it('reports missing source context before a package is complete', () => {
    expect(editorialPackageCompleteness({ pillar: 'Scripture' })).toEqual({
      complete: false,
      missing: ['source', 'scriptureContext', 'audienceNeed', 'format', 'formatRationale'],
    })
    expect(editorialPackageCompleteness({ pillar: 'Scripture', source: 'sermon-1', scriptureContext: 'Psalm 42', audienceNeed: 'devotion', format: 'video', formatRationale: 'context' }).complete).toBe(true)
  })
})

describe('workflow permissions and idempotency', () => {
  it('allows only active editorial roles to request drafts', () => {
    expect(hasEditorialRole({ active: true, role: 'editor' })).toBe(true)
    expect(hasEditorialRole({ active: true, role: 'reader' })).toBe(false)
    expect(hasEditorialRole({ active: false, role: 'admin' })).toBe(false)
  })

  it('requires linked human review and approved production before scheduling', () => {
    const queueItem = { approved_for_publishing: true, yfg_package_id: 'pkg-1' }
    const publishingPackage = { id: 'pkg-1', status: 'queued', human_reviewed: true, production_id: 'prod-1' }
    expect(canScheduleQueueItem(queueItem, publishingPackage, { status: 'approved' })).toBe(true)
    expect(canScheduleQueueItem({ ...queueItem, approved_for_publishing: false }, publishingPackage, { status: 'approved' })).toBe(false)
    expect(canScheduleQueueItem(queueItem, { ...publishingPackage, human_reviewed: false }, { status: 'approved' })).toBe(false)
    expect(canScheduleQueueItem(queueItem, publishingPackage, { status: 'draft' })).toBe(false)
  })

  it('reuses an idempotency key only for the same template and canonical input', () => {
    const prior = { template: 'first_script_draft', input: { title: 'A', scripture: ['Ps 42'] } }
    expect(isIdempotentReplay(prior, 'first_script_draft', { scripture: ['Ps 42'], title: 'A' })).toBe(true)
    expect(isIdempotentReplay(prior, 'research_brief', prior.input)).toBe(false)
    expect(isIdempotentReplay(prior, 'first_script_draft', { title: 'B' })).toBe(false)
  })

  it('retries failed jobs only within the bounded attempt count', () => {
    expect(canRetryWorkflow('failed', 1)).toBe(true)
    expect(canRetryWorkflow('running', 1)).toBe(false)
    expect(canRetryWorkflow('failed', 5)).toBe(false)
  })

  it('requires a successful platform response with a post ID and HTTPS URL', () => {
    expect(hasConfirmedPlatformPost({ ok: true, postId: 'post-1', url: 'https://example.org/p/1' })).toBe(true)
    expect(hasConfirmedPlatformPost({ ok: false, postId: 'post-1', url: 'https://example.org/p/1' })).toBe(false)
    expect(hasConfirmedPlatformPost({ ok: true, postId: '', url: 'https://example.org/p/1' })).toBe(false)
    expect(hasConfirmedPlatformPost({ ok: true, postId: 'post-1', url: 'javascript:alert(1)' })).toBe(false)
  })
})

describe('sermon content generation', () => {
  const sermon = { title: 'Abiding in Christ', minister: 'Pastor Grace', notes: 'Remain in the Word and walk in obedience.' }

  it('generates YFG-aligned prayer content from a sermon', () => {
    const text = buildSermonPostText(sermon, "Let's Pray", 2)
    expect(text).toContain('Abiding in Christ')
    expect(text).toContain('Pastor Grace')
    expect(text).toContain('#YearningForGod')
  })

  it('requires source notes and generates other supported formats', () => {
    expect(() => buildSermonPostText({ ...sermon, notes: '' }, 'Shorts Script', 1)).toThrow(TypeError)
    expect(buildSermonPostText(sermon, 'Image Quote', 1)).toContain('Remain in the Word')
    expect(buildSermonPostText(sermon, 'Shorts Script', 1)).toContain('HOOK:')
    expect(buildSermonPostText(sermon, 'Unlisted Format', 1)).toContain('Remain in the Word')
  })
})
