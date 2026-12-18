export function hasEditorialRole(member, allowed = ['editor', 'approver', 'admin']) {
  return Boolean(member?.active && allowed.includes(member.role))
}

export function canScheduleQueueItem(queueItem, publishingPackage, production) {
  return Boolean(queueItem?.approved_for_publishing === true && queueItem?.yfg_package_id &&
    queueItem.yfg_package_id === publishingPackage?.id && publishingPackage.human_reviewed === true &&
    ['ready', 'queued'].includes(publishingPackage.status) && publishingPackage.production_id &&
    ['approved', 'queued', 'completed'].includes(production?.status))
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`
  return JSON.stringify(value)
}

export function isIdempotentReplay(existing, template, input) {
  return Boolean(existing && existing.template === template && canonicalJson(existing.input) === canonicalJson(input))
}

export function canRetryWorkflow(status, attempts, maximum = 5) {
  return status === 'failed' && Number.isInteger(attempts) && attempts >= 0 && attempts < maximum
}

export function hasConfirmedPlatformPost(response) {
  if (response?.ok !== true || typeof response.postId !== 'string' || !response.postId.trim()) return false
  try { return new URL(response.url).protocol === 'https:' } catch { return false }
}
