export const QUEUE_STATUSES = Object.freeze(['draft', 'scheduled', 'published', 'failed'])

// Canonical editorial lifecycle for new production packages. QUEUE_STATUSES
// remains as the legacy content_queue_main adapter while records are migrated.
export const EDITORIAL_STATES = Object.freeze([
  'brief', 'draft', 'needs_review', 'approved', 'scheduled', 'published', 'failed',
])

const EDITORIAL_TRANSITIONS = Object.freeze({
  brief: ['draft'],
  draft: ['needs_review', 'brief'],
  needs_review: ['draft', 'approved'],
  approved: ['draft', 'scheduled'],
  scheduled: ['approved', 'published', 'failed'],
  published: [],
  failed: ['draft', 'approved', 'scheduled'],
})

export function canTransitionEditorialState(from, to, { platformConfirmed = false } = {}) {
  if (!EDITORIAL_STATES.includes(from) || !EDITORIAL_STATES.includes(to)) return false
  if (!EDITORIAL_TRANSITIONS[from].includes(to)) return false
  if (to === 'scheduled' && from !== 'approved') return false
  if (to === 'published' && from !== 'scheduled') return false
  if (to === 'published' && !platformConfirmed) return false
  return true
}

export function editorialPackageCompleteness(item = {}) {
  const required = ['pillar', 'source', 'scriptureContext', 'audienceNeed', 'format', 'formatRationale']
  const missing = required.filter((key) => !String(item[key] ?? '').trim())
  return { complete: missing.length === 0, missing }
}

export function isValidSchedule(value) {
  if (!value) return false
  const timestamp = new Date(value).getTime()
  return Number.isFinite(timestamp)
}

export function canMarkPublished({ liveUrl, platformVerified = false } = {}) {
  if (platformVerified) return true
  if (typeof liveUrl !== 'string' || !liveUrl.trim()) return false
  try {
    const url = new URL(liveUrl)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function createWeeklySchedule({ startDate, postsPerDay, intervalMinutes, startHour = 6 }) {
  if (!isValidSchedule(startDate)) throw new TypeError('startDate must be a valid date')
  if (!Number.isInteger(postsPerDay) || postsPerDay < 0) throw new RangeError('postsPerDay must be a non-negative integer')
  if (!Number.isFinite(intervalMinutes) || intervalMinutes <= 0) throw new RangeError('intervalMinutes must be greater than zero')
  if (!Number.isInteger(startHour) || startHour < 0 || startHour > 23) throw new RangeError('startHour must be between 0 and 23')
  if (postsPerDay > 0 && (startHour * 60 + (postsPerDay - 1) * intervalMinutes >= 24 * 60)) throw new RangeError('Scheduled posts must fit within a single day')

  const weekStart = new Date(startDate)
  weekStart.setHours(startHour, 0, 0, 0)

  return Array.from({ length: 7 }, (_, dayIndex) =>
    Array.from({ length: postsPerDay }, (_, postIndex) => {
      const scheduledAt = new Date(weekStart)
      scheduledAt.setDate(weekStart.getDate() + dayIndex)
      scheduledAt.setMinutes(postIndex * intervalMinutes)
      return scheduledAt.toISOString()
    })
  )
}

export function buildSermonPostText(sermon, contentType, index) {
  const title = String(sermon?.title || '').trim()
  const minister = String(sermon?.minister || '').trim()
  const notes = String(sermon?.notes || '').trim()
  if (!title || !minister || !notes) throw new TypeError('Sermon title, minister, and notes are required')

  switch (contentType) {
    case 'Image Quote':
      return `IMAGE QUOTE ${index}\n\nCreate a premium Christian social media quote graphic inspired by the sermon "${title}" by ${minister}.\n\nUse deep navy and gold colors, soft glowing light rays, Bible-inspired atmosphere, elegant church media design, and a powerful faith-based quote drawn from this message:\n\n${notes.slice(0, 250)}\n\nMake it suitable for Instagram, Facebook, and YouTube Community posts.`
    case "Let's Pray":
      return `LET'S PRAY ${index}\n\nSermon: ${title}\nMinister: ${minister}\n\nFather, in the name of Jesus, let the truth of Your Word from this message become a living reality in my life.\n\nStrengthen my faith.\nRenew my mind.\nOrder my steps.\nHelp me obey Your instructions.\n\nLet my life produce fruit that glorifies You.\n\nIn Jesus' name, Amen.\n\n#YearningForGod #LetsPray #PrayerPost`
    case "Let's Prophesy":
      return `LET'S PROPHESY ${index}\n\nI declare that the Word of God is producing results in my life.\n\nI walk in light.\nI walk in wisdom.\nI walk in divine direction.\nI walk in favour.\nI walk in spiritual strength.\n\nEvery delay is broken.\nEvery confusion is cleared.\nEvery closed door opens by mercy.\n\nIn Jesus' name, Amen.\n\n#YearningForGod #LetsProphesy #PropheticDeclaration`
    case 'Shorts Script':
      return `SHORTS SCRIPT ${index}\n\nHOOK:\nWhat if one truth from God's Word could change your entire week?\n\nBODY:\nIn the sermon "${title}", ${minister} reminds us that God's Word is not just information. It is light, power, direction, and life.\n\nKEY LINE:\nDo not only hear the Word. Believe it, declare it, and live by it.\n\nCTA:\nType AMEN if you receive this today.\n\n#YearningForGod #ChristianShorts #FaithVideo`
    case 'Christian Lifestyle Post':
      return `CHRISTIAN LIFESTYLE POST ${index}\n\nSermon: ${title}\nMinister: ${minister}\n\nChristian life is not only what we believe; it is how we live.\n\nThis message reminds us to align our mindset, speech, decisions, relationships, discipline, and daily actions with the Word of God.\n\nToday, ask yourself:\n\nWhat truth from God's Word should I obey?\nWhat habit needs to change?\nWhat decision should reflect Christ?\n\nFaith must become lifestyle.\n\n#YearningForGod #ChristianLiving #SpiritualGrowth`
    default:
      return `${contentType} ${index}\n\nSermon: ${title}\nMinister: ${minister}\n\n${notes.slice(0, 300)}`
  }
}
