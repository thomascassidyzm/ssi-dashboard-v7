# cs #871 handoff (link 1 → link 2), 16 Dec 09:15Z
Done: governor proof (observer NOT SEEN at 18:12Z because the timer never ran; behaviour terms granted by Tom's Watson via Kai's Watson);
F2 batch 1 = 25 rows (S0005*, S0006L01B04/U03, S0006L02U01) applied 19:15:08Z, event 3ab1e239-d0ce-4851-90bf-f95a3612d3b0.
Hard-won facts:
- Timers/systemd units CANNOT send: tools/agent-admin/call.cjs signs via `sudo -u popty`, refused outside the session. Send from the job.
- Live reads: GET :3470/api/production/pdc_for_eng/script-view?seedStart=S0001&seedEnd=S0030 (30 seeds/page by default) gives seeds→legos→phrases WITH phrase ids. /seeds gives seed uuid, approved_at.
- Load gate: GET :3470/health → .dbLoadGate.level must be "green".
- Audit check: GET /api/admin/audit-events?hours=N&table=<t>&primary_key=<pk> (signed, kai key). Phrase pk = "pdc_for_eng:S0005L01B01"; seed/lego pk = row uuid (take it from a dry run's "before").
- Edit ops: {op:"phrase.update",phrase_id,expect:{...},set:{...}}; dry run unless "apply":true; expect drift aborts the whole batch.
- Plan data: branch origin/cs/826-pdc-scan-fix-plan-then-tamil ops/pdc-build/scan-plan-826/ (caps.json kn = F2's 48 rows, tgt = F3; p26.json = F1).

# link 2 (cs #204), 16 Dec 09:20Z, hetzner-1
BLOCKED before any send: call.cjs signs via `sudo -n -u popty`, and worker jobs on hetzner-1 run with the
"no new privileges" flag, so sudo refuses (same wall the timer hit). Nothing sent, not even the dry run.
Prepared: b02-f2-dry.json / b02-f2-apply.json = F2's last 23 rows (22 phrases + lego S0005L01), known_text only,
expect = plan "before". Next link must run where `sudo -n -u popty` works (watson-1 interactive session).
