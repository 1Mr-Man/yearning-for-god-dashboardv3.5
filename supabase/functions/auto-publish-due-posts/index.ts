// Fail-closed kill switch. This endpoint must not change queue state. Replace
// only after a platform provider integration can confirm post IDs and URLs.
Deno.serve(async () => new Response(JSON.stringify({
  success: false,
  code: 'PUBLISHING_PAUSED',
  message: 'Automated publishing is disabled. No queue rows were changed.',
}), {
  status: 503,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
}))
