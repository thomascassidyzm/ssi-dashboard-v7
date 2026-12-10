#!/usr/bin/env node
// kai-weekly-open-loops.cjs — what kai-open-loops-review.timer runs every Monday 07:00 UK (cs #615·AT).
// Kai, 10 Dec 2026: "Could we schedule an open loops review for Mondays to catch anything from the previous week?"
// Dispatches ONE read-only review job (same brief as #611·AT) for the previous Mon-Sun, parented to Kai's
// LIVE Watson (resolved now, never hard-coded: rooms roll). The report rides Kai's Watson batching (held,
// not pushed). Auth: the cron fleet identity (~/.cs-cron-session via command-surface ops/cs-cron-identity.js),
// or CS_CONV_TOKEN from the environment — never argv. A refusal is logged AND posted as a note to Kai's Watson.
//   --dry-run   print resolved room + body, dispatch nothing.
"use strict";
const path = require("path");
const SURFACE = process.env.CS_SURFACE || "http://localhost:4317";
const KAI = "kai.saraceno@saysomethingin.com";
const DRY = process.argv.includes("--dry-run");
const CWD = path.join(process.env.HOME, "SSi", "ssi-dashboard-v7-clean");

function authHeaders() {
  const h = { "Content-Type": "application/json" };
  if (process.env.CS_CONV_TOKEN) return { ...h, "x-cs-conv": process.env.CS_CONV_TOKEN };
  try { return { ...h, ...require(path.join(process.env.HOME, "command-surface", "ops", "cs-cron-identity.js")).identityHeaders(SURFACE) }; } catch { return h; }
}
async function api(method, p, body, extra = {}) {
  const r = await fetch(SURFACE + p, { method, headers: { ...authHeaders(), ...extra }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) { const e = new Error(`${method} ${p}: ${r.status} ${t.slice(0, 300)}`); e.body = j; throw e; }
  return j;
}

// Previous Mon-Sun in Europe/London, computed at run time.
function window() {
  const ld = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }); // YYYY-MM-DD
  const today = new Date(ld + "T12:00:00Z");
  const dow = (today.getUTCDay() + 6) % 7; // Mon=0
  const mon = new Date(today); mon.setUTCDate(today.getUTCDate() - dow - 7);
  const sun = new Date(mon); sun.setUTCDate(mon.getUTCDate() + 6);
  const f = (d) => d.toISOString().slice(0, 10);
  return { from: f(mon), to: f(sun) };
}

function brief({ from, to }) {
  return `Kai's WEEKLY open-loops review (timer kai-open-loops-review, cs #615·AT; Kai 10 Dec: "review weekly"). READ-ONLY.
Window: Mon ${from} 00:00 to Sun ${to} 23:59 Europe/London.
1. Read Kai's own chats in that window: GET ${SURFACE}/api/conversations?archived=1 then /api/conversation/<id>, every call with -H 'tailscale-user-login: ${KAI}'. Include archived chats.
2. List everything Kai asked for or approved (Y/N given, "do it", rulings) that is NOT done, was dropped, or stalled. Verify each against live state — done board (GET /api/done), ops ledger (GET /api/ops-ledger), held reports, Popty live (http://localhost:3470) — and OMIT anything verified done. Read previous weekly review pages first and do not repeat items already closed.
3. Biggest first; one row each: what Kai asked (quote + date), current state with evidence, what would close it.
4. Publish ONE page via /api/publish-doc titled "Kai open loops ${from} to ${to}". No DB scans, no writes, no dispatches, no applies.
Report: one short paragraph with the page url and item count. The report is HELD for Kai's Watson (batched), never pushed to Kai.`;
}

async function main() {
  const win = window();
  const dir = await api("GET", "/api/rooms/directory", null, { "tailscale-user-login": KAI });
  const room = (dir.rooms || []).find((r) => r.key === "watson" && r.live) || (dir.rooms || []).find((r) => r.key === "watson");
  if (!room || !room.convId) throw new Error("Kai's Watson not found in /api/rooms/directory — not dispatching a parentless job");
  const body = { cwd: CWD, label: `Kai open loops ${win.from}..${win.to}`, kind: "judgement", prompt: brief(win), parent: room.convId,
    gateAck: "read-only transcript review, no DB scan (Kai's weekly open-loops timer, cs #615·AT)" };
  if (DRY) { console.log(JSON.stringify({ room: { convId: room.convId, name: room.name }, window: win, body }, null, 2)); return; }
  try {
    const j = await api("POST", "/api/dispatch", body);
    console.log(`dispatched ${j.jobLabel || j.jobId || JSON.stringify(j).slice(0, 200)} for ${win.from}..${win.to} parent ${room.convId}`);
  } catch (e) {
    console.error(`REFUSED: ${e.message}`);
    try { await api("POST", "/api/reply", { to: room.convId, text: `Weekly open-loops review for ${win.from}..${win.to} was NOT dispatched: ${e.message.slice(0, 300)}` }); } catch (e2) { console.error(`note to Kai's Watson also failed: ${e2.message}`); }
    process.exitCode = 1;
  }
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
