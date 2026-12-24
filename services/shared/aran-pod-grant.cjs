/**
 * SINCE TOM 2026-12-09 NO GRANT IS NEEDED to re-record (rerecord-gate.cjs). This file still says whose word an approval
 * token carries, when one is sent; the rest of this header is history.
 *
 * ARAN'S RE-RECORD GRANT FOR HIS OWN PODS (Tom 2026-12-02 12:41Z, r-2026-12-02-aran-can-authorise-re-records-exists:
 * "Let Aran approve re-records of his own pods within the daily voice budget? Y").
 *
 * WHY. Kai's `kai:YYYY-MM-DD:<reason>` token lets a render past RERECORD_NOT_PERMITTED and EXISTS_IN_LANGUAGE anywhere
 * (r-2026-10-30-kai-can-authorise-any-audio-work). Aran's pods (the Welsh health pods, #900·AN) were stuck waiting on Kai's
 * seat because nothing accepted Aran's word. Now an `aran:YYYY-MM-DD:<reason>` token on POST /api/audio/render is a grant
 * EXACTLY like Kai's, but only for a line of a pod Aran owns. Kai's token stays valid for everything; nothing else changes.
 *
 * WHAT "HIS OWN PODS" MEANS IN CODE: a pod LINE render (podSentenceId set → door.podLine) in a Welsh course (course code
 * `cym_…`: cym_n_for_eng, cym_s_for_eng, cym_nv2…, cym_sv2…). Aran owns human recording and the Welsh pods; no column in
 * listening_pods records an owner, so the course is the boundary. A non-pod slot in a Welsh course, or any pod in another
 * course (Talk Bollocks / Method pod is Tom AND Aran's), is NOT covered — Kai's or Tom's grant is still needed there.
 * Widen ARAN_POD_COURSE when Tom or Aran names another pod as his.
 *
 * THE SAME GUARDS AS KAI'S: the origin is verified (approval-origin.cjs — the x-cs-conv conversation must be on Aran's seat,
 * `aran`, or it is refused APPROVAL_UNVERIFIED); the token reserves nothing; the 1M/day spend guard still binds.
 *
 * DELIBERATELY NOT HERE: human-take-guard.cjs approverOf (link-clip / edit-batch, which check token SHAPE only and cannot
 * verify origin) still knows only tom:/kai:, so an `aran:` string cannot lift the human-take lock on any course.
 */
const { approverOf } = require('./human-take-guard.cjs')

/** tom: / kai: / aran: — the approvals the render route accepts (its origin is then verified). */
const RENDER_APPROVAL_TOKEN = /^(tom|kai|aran):\d{4}-\d{2}-\d{2}:\S.{6,}$/
const SHAPE = 'approval must look like kai:YYYY-MM-DD:<reason> (or tom:… / aran:… for a pod Aran owns)'

/** Who a render-route approval speaks for: 'tom' | 'kai' | 'aran' | null. */
function renderApproverOf(token) {
  if (approverOf(token)) return approverOf(token)
  return typeof token === 'string' && RENDER_APPROVAL_TOKEN.test(token) ? 'aran' : null
}

/** The courses whose pods are Aran's (see header). */
const ARAN_POD_COURSE = /^cym_/

/** Is this render a line of a pod Aran owns? */
function aranOwnsPod({ courseCode, podLine } = {}) {
  return !!podLine && typeof courseCode === 'string' && ARAN_POD_COURSE.test(courseCode)
}

/**
 * The grant an approval token alone gives this render, or null. Kai: anywhere. Aran: his own pods only.
 * Tom's authority is the signed permission row, so a bare `tom:` string grants nothing here (unchanged).
 */
function tokenGrant({ approval, courseCode, podLine }) {
  const who = renderApproverOf(approval)
  if (who === 'kai') return { id: null, by: 'kai', why: approval, kaiApproval: true }
  if (who === 'aran' && aranOwnsPod({ courseCode, podLine })) return { id: null, by: 'aran', why: approval, kaiApproval: true, aranApproval: true }
  return null
}

module.exports = { renderApproverOf, aranOwnsPod, tokenGrant, RENDER_APPROVAL_TOKEN, ARAN_POD_COURSE, SHAPE }
