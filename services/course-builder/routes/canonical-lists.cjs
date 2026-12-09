/**
 * Canonical seed lists — the per-course seed ORDER (Popty-only plan d/45f826b6 §4 step 4; chain link 3).
 *
 * The sequence stage (lib/seed-sequence.cjs) orders the shared English pool for one pair; these routes load that order
 * as a canonical list (canonical_seed_lists + canonical_list_seeds) and assign it to a course through
 * canonical_list_assignments, which lib/canonical-source.cjs already resolves for every course-seed read.
 *
 * These tables hold reference text, not course content (course_seeds / course_legos / course_practice_phrases are
 * never touched here), so they are not content-write surfaces. Two guards keep a live course safe:
 *   - a list that is assigned to a course cannot be rewritten (its seed numbers ARE that course's running order);
 *   - assigning refuses a course that already has course_seeds rows unless allow_live is set — a re-sequenced list
 *     under a built course would re-point every seed number at a different sentence.
 */
const { Router } = require('express');

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{2,80}$/;

module.exports = function canonicalListRoutes(ctx) {
  const router = Router();
  const db = () => ctx.supabase;
  const who = (req) => String(req.get('x-agent-id') || req.body?.created_by || 'unknown');

  async function listBySlug(slug) {
    const { data, error } = await db().from('canonical_seed_lists').select('*').eq('slug', slug).maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  }

  router.get('/canonical-lists/:slug', async (req, res) => {
    try {
      const list = await listBySlug(req.params.slug);
      if (!list) return res.status(404).json({ error: 'no such list' });
      const [{ data: seeds, error: e1 }, { data: assigned, error: e2 }] = await Promise.all([
        db().from('canonical_list_seeds').select('seed_number, source_text').eq('list_id', list.id).order('seed_number').range(0, 4999),
        db().from('canonical_list_assignments').select('course_code, assigned_by, assigned_at').eq('list_id', list.id),
      ]);
      if (e1 || e2) return res.status(500).json({ error: (e1 || e2).message });
      res.json({ list, count: seeds.length, assigned, seeds });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  // Upsert a list by slug: body { slug, name, description?, seeds: [{seed_number, source_text}] }. Seeds replace the list's.
  router.post('/canonical-lists', async (req, res) => {
    const { slug, name, description = null, seeds } = req.body || {};
    if (!SLUG_RE.test(String(slug || ''))) return res.status(400).json({ error: 'slug must match ' + SLUG_RE });
    if (!name) return res.status(400).json({ error: 'name required' });
    if (!Array.isArray(seeds) || !seeds.length) return res.status(400).json({ error: 'seeds[] required' });
    const nums = new Set();
    for (const s of seeds) {
      if (!Number.isInteger(s.seed_number) || s.seed_number < 1 || nums.has(s.seed_number) || typeof s.source_text !== 'string') {
        return res.status(400).json({ error: `bad seed row ${JSON.stringify(s).slice(0, 120)}` });
      }
      nums.add(s.seed_number);
    }
    try {
      let list = await listBySlug(slug);
      if (list) {
        const { data: assigned, error } = await db().from('canonical_list_assignments').select('course_code').eq('list_id', list.id);
        if (error) return res.status(500).json({ error: error.message });
        if (assigned.length) return res.status(409).json({ error: `list ${slug} is assigned to ${assigned.map((a) => a.course_code).join(', ')} — make a new slug instead of rewriting a running order` });
        const { error: ue } = await db().from('canonical_seed_lists').update({ name, description }).eq('id', list.id);
        if (ue) return res.status(500).json({ error: ue.message });
        const { error: de } = await db().from('canonical_list_seeds').delete().eq('list_id', list.id);
        if (de) return res.status(500).json({ error: de.message });
      } else {
        const { data, error } = await db().from('canonical_seed_lists').insert({ slug, name, description, created_by: who(req) }).select().single();
        if (error) return res.status(500).json({ error: error.message });
        list = data;
      }
      const rows = seeds.map((s) => ({ list_id: list.id, seed_number: s.seed_number, source_text: s.source_text }));
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await db().from('canonical_list_seeds').insert(rows.slice(i, i + 500));
        if (error) return res.status(500).json({ error: error.message, written: i });
      }
      res.json({ ok: true, list_id: list.id, slug, count: rows.length });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  // Assign a list to a course: body { course_code, allow_live? }.
  router.post('/canonical-lists/:slug/assign', async (req, res) => {
    const { course_code, allow_live } = req.body || {};
    if (!/^[a-z0-9_]+$/.test(String(course_code || ''))) return res.status(400).json({ error: 'course_code required' });
    try {
      const list = await listBySlug(req.params.slug);
      if (!list) return res.status(404).json({ error: 'no such list' });
      const { count, error } = await db().from('course_seeds').select('seed_number', { count: 'exact', head: true }).eq('course_code', course_code);
      if (error) return res.status(500).json({ error: error.message });
      if (count && !allow_live) return res.status(409).json({ error: `${course_code} already has ${count} course_seeds — a new running order under it would re-point every seed; pass allow_live only for a course you mean to rebuild` });
      const { error: ae } = await db().from('canonical_list_assignments')
        .upsert({ course_code, list_id: list.id, assigned_by: who(req), assigned_at: new Date().toISOString() }, { onConflict: 'course_code' });
      if (ae) return res.status(500).json({ error: ae.message });
      res.json({ ok: true, course_code, slug: list.slug, list_id: list.id });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  return router;
};
