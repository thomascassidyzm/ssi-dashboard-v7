#!/usr/bin/env node
/**
 * Republish one course's Cloudflare chunk files (#642, #656) — the LAST act of publishing a course
 * or a clip hot fix, and it FAILS LOUDLY (non-zero exit, "PUBLISH FAILED" on stderr) when the
 * Cloudflare (R2) files do not arrive.
 *
 *   node tools/publish/publish-chunks.cjs <course_code> [--expect-url <public R2 url>]... [--expect-change]
 *
 * --expect-url   a served file that must be reachable (HTTP 200) after the publish; repeatable.
 * --expect-change  each --expect-url must also come back with different bytes than before the publish
 *                (use for a clip hot fix: proves the new file is the one served).
 * Exit 0 only when the app answered ok AND every expected file arrived. 1 = failed, 2 = usage,
 * 3 = publish env not set. Needs SSI_PUBLISH_ORIGIN, SSI_PUBLISH_BEARER, SSI_PUBLISH_COURSES in the env
 * (load them inside the shell from a file; never on the argv). No database access.
 */
const crypto = require('crypto')
const { publishCourse } = require('../../services/shared/publish-chunks.cjs')

const args = process.argv.slice(2)
const code = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--expect-url')
const urls = args.flatMap((a, i) => (a === '--expect-url' && args[i + 1] ? [args[i + 1]] : []))
const expectChange = args.includes('--expect-change')
if (!code) { console.error('usage: publish-chunks.cjs <course_code> [--expect-url <url>]... [--expect-change]'); process.exit(2) }

function fail (why) { console.error(`PUBLISH FAILED ${code}: ${why}`); process.exit(1) }

async function fingerprint (url) {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30000) })
    const buf = Buffer.from(await res.arrayBuffer())
    return { status: res.status, bytes: buf.length, sha: crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16) }
  } catch (err) { return { status: 0, error: err.message } }
}

;(async () => {
  const before = {}
  for (const u of urls) before[u] = await fingerprint(u)
  const r = await publishCourse(code)
  if (r.skipped) { console.error(`PUBLISH FAILED ${code}: skipped (${r.skipped})`); process.exit(3) }
  console.log(JSON.stringify(r.body, null, 2))
  if (!r.ok) fail(`app answered status=${r.status}`)
  const b = r.body || {}
  const failedCount = Number(b.failed ?? b.errors?.length ?? 0)
  if (failedCount > 0 || b.ok === false) fail(`app reported failures: ${JSON.stringify(b).slice(0, 300)}`)
  for (const u of urls) {
    const after = await fingerprint(u)
    console.log(`file ${u} before=${JSON.stringify(before[u])} after=${JSON.stringify(after)}`)
    if (after.status !== 200) fail(`Cloudflare file did not arrive (status=${after.status}): ${u}`)
    if (expectChange && before[u].sha === after.sha) fail(`Cloudflare file unchanged after publish: ${u}`)
  }
  console.log(`PUBLISHED ${code}: ok${urls.length ? `, ${urls.length} file(s) arrived` : ''}`)
})().catch(err => fail(err.message))
