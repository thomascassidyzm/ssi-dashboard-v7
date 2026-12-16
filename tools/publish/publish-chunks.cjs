#!/usr/bin/env node
/**
 * Republish one course's Cloudflare chunk files by hand (#642), same call as the
 * Popty hook: node tools/publish/publish-chunks.cjs <course_code>
 * Needs SSI_PUBLISH_ORIGIN, SSI_PUBLISH_BEARER, SSI_PUBLISH_COURSES in the env
 * (load them inside the shell from a file; never on the argv). No database access.
 */
const { publishCourse } = require('../../services/shared/publish-chunks.cjs')
const code = process.argv[2]
if (!code) { console.error('usage: publish-chunks.cjs <course_code>'); process.exit(2) }
publishCourse(code).then(r => {
  if (r.skipped) { console.error(`skipped: ${r.skipped}`); process.exit(3) }
  console.log(JSON.stringify(r.body, null, 2))
  process.exit(r.ok ? 0 : 1)
})
