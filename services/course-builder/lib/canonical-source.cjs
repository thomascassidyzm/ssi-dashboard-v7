/**
 * Where a course's canonical (English reference) seed text comes from.
 *
 * Default: the shared canonical_seeds table, read exactly as it always was.
 * Override: a course with a row in canonical_list_assignments reads its own list
 * from canonical_list_seeds instead (Aran's ruling, 2026-10-07: a separate canonical
 * list for the Welsh courses that "doesn't impact on any other course"). Tables:
 * database/changes/20261007_canonical_seed_lists.sql.
 *
 * An assigned list is COMPLETE for its course: a seed number missing from the list, or
 * stored as '', is an empty canonical slot. It never falls back to canonical_seeds —
 * the Welsh North list has an 11-seed insert at 306-316, so canonical_seeds' 306 would be
 * the wrong sentence for that course.
 *
 * Returned rows are { seed_number, source_text } — the same shape canonical_seeds gave
 * every caller — so call sites change only the read, never what they do with it.
 */

async function assignedListId(supabase, courseCode) {
  const { data, error } = await supabase
    .from('canonical_list_assignments')
    .select('list_id')
    .eq('course_code', courseCode)
    .maybeSingle();
  if (error) {
    // Can't tell → behave as before this feature existed. Logged, because for an
    // assigned course this shows the shared canonical text instead of its own.
    console.warn(`[canonical-source] assignment lookup failed for ${courseCode}: ${error.message} — using canonical_seeds`);
    return null;
  }
  return data ? data.list_id : null;
}

/**
 * @param {object} supabase
 * @param {string} courseCode
 * @param {number[]} [seedNumbers]  omit for the whole list, ordered by seed_number
 * @returns {Promise<{data: Array<{seed_number:number, source_text:string}>|null, error: any, listId: string|null}>}
 */
async function fetchCanonicalSeeds(supabase, courseCode, seedNumbers) {
  const listId = await assignedListId(supabase, courseCode);

  let q = listId
    ? supabase.from('canonical_list_seeds').select('seed_number, source_text').eq('list_id', listId)
    : supabase.from('canonical_seeds').select('seed_number, source_text, seed_id, canonical_id');
  q = seedNumbers ? q.in('seed_number', seedNumbers) : q.order('seed_number');

  const { data, error } = await q;
  return { data, error, listId };
}

/**
 * Which canonical_seeds number each row of a course's canonical text IS — the key for anything stored per canonical
 * seed (canonical_seed_translations). Without a list the seed number is its own key. With a list, numbers are the
 * list's running order (a re-sequenced list puts canonical seed 214 at position 3), so the key is found by exact
 * text equality; a list sentence with no canonical twin maps to null and reuses nothing.
 * @returns {Promise<(row: {seed_number:number, source_text:string}) => number|null>}
 */
async function poolNumberResolver(supabase, listId) {
  if (!listId) return (row) => row.seed_number;
  const { data, error } = await supabase.from('canonical_seeds').select('seed_number, source_text').order('seed_number').range(0, 4999);
  if (error) throw new Error('canonical_seeds read failed: ' + error.message);
  const byText = new Map();
  for (const r of data || []) if (!byText.has(r.source_text.trim())) byText.set(r.source_text.trim(), r.seed_number);
  return (row) => byText.get(String(row.source_text || '').trim()) ?? null;
}

/**
 * Canonical seeds retired for NEW course builds only. Keyed on the canonical id, never the position: a course on its
 * own list (Welsh North/South, whose 194 is a different sentence) never matches, because list rows carry no id.
 * The slot stays EMPTY — later seeds keep their numbers; nothing is renumbered. Courses already built keep their
 * seed (the initialisers that call this run only on a course with zero seeds).
 */
const RETIRED_CANONICAL = {
  C0194: 'duplicate of C0068; Aran 16 Dec',
};

/** Drops retired canonical rows from a shared-table read (listId null). A list read is returned unchanged. */
function withoutRetiredSlots(canonical, listId) {
  if (listId || !Array.isArray(canonical)) return canonical;
  return canonical.filter((c) => {
    const id = [c.seed_id, c.canonical_id].find((v) => v && RETIRED_CANONICAL[v]);
    if (id) console.log(`[canonical-source] seed ${c.seed_number} (${id}) retired for new builds: ${RETIRED_CANONICAL[id]} — slot left empty`);
    return !id;
  });
}

/** The slot numbers retired canonical ids sit at (C0194 → 194). */
const RETIRED_SEED_NUMBERS = Object.keys(RETIRED_CANONICAL).map((id) => parseInt(id.slice(1), 10));

/**
 * Retired slots up to `target` that THIS course was laid without. A build target is a seed NUMBER (300, 668) while
 * progress is a COUNT of rows, so a course with an empty slot finishes one row short: subtract these from the target.
 * Read from the course's own rows, never from its age: a course that has the row (every one built before 16 Dec,
 * and Welsh lists) gets [] and counts as before. So does a course with no rows yet, or when the read fails.
 */
async function emptyRetiredSlots(supabase, courseCode, target) {
  const slots = RETIRED_SEED_NUMBERS.filter((n) => n <= target);
  if (slots.length === 0) return [];
  try {
    const { data, error } = await supabase
      .from('course_seeds')
      .select('seed_number')
      .eq('course_code', courseCode)
      .in('seed_number', [1, ...slots]);
    if (error) return [];
    const present = new Set((data || []).map((r) => r.seed_number));
    return present.has(1) ? slots.filter((n) => !present.has(n)) : [];
  } catch {
    return [];
  }
}

module.exports = {
  fetchCanonicalSeeds, assignedListId, poolNumberResolver, withoutRetiredSlots, emptyRetiredSlots,
  RETIRED_CANONICAL, RETIRED_SEED_NUMBERS,
};
