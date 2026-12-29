/**
 * Pipeline state machine — simplified 2-phase pipeline.
 * translate → decompose → complete
 *
 * Stored in courses.quality_rules.pipeline_stage
 *
 * No human gates by default (Popty-only plan d/45f826b6 §4 step 6; chain link 4): the EASE JURY
 * (lib/ease-jury.cjs, Tom's grammar bar) judges every seed before it is written, and a fault goes back to the
 * stage that made it (decompose re-runs with the faults; a seed-sentence fault re-runs translate) — never a row
 * patch. A course can still ask for a human gate by listing stages in quality_rules.human_gates.
 * Decompose runs through the jury-gated stage runner: node tools/course-pipeline/pipeline.cjs build <course>.
 */

const { emptyRetiredSlots } = require('./canonical-source.cjs');

const PIPELINE_STAGES = [
  'translate',
  'decompose',
  'complete'
];

const DEFAULT_HUMAN_GATES = [];

function humanGates(qualityRules) {
  const own = qualityRules && Array.isArray(qualityRules.human_gates) ? qualityRules.human_gates : null;
  return own || DEFAULT_HUMAN_GATES;
}

function isHumanGate(qualityRules, stage) {
  return humanGates(qualityRules).includes(stage);
}

function getGateModes(qualityRules) {
  return { decompose: isHumanGate(qualityRules, 'decompose') ? 'human' : 'jury' };
}

async function getPipelineStatus(supabase, courseCode) {
  const { data: course, error } = await supabase
    .from('courses')
    .select('quality_rules, seed_count')
    .eq('course_code', courseCode)
    .single();

  if (error) throw error;

  const rules = course.quality_rules || {};
  let stage = rules.pipeline_stage || null;

  // Map old stages to new ones
  if (stage && !PIPELINE_STAGES.includes(stage) && stage !== 'not_started') {
    stage = 'decompose'; // Any old stage beyond translate → decompose
  }

  const stageIndex = stage ? PIPELINE_STAGES.indexOf(stage) : -1;

  return {
    course_code: courseCode,
    stage: stage || 'not_started',
    stage_index: stageIndex,
    stages: PIPELINE_STAGES,
    is_running: rules.pipeline_running === true,
    started_at: rules.pipeline_started_at || null,
    human_gate: stage ? isHumanGate(rules, stage) : false,
    gate_mode: stage ? (isHumanGate(rules, stage) ? 'human' : 'jury') : null,
    human_gates: humanGates(rules),
    seed_count: course.seed_count || 300
  };
}

async function setPipelineStage(supabase, courseCode, stage, extra = {}) {
  const { data: course, error: fetchErr } = await supabase
    .from('courses')
    .select('quality_rules')
    .eq('course_code', courseCode)
    .single();

  if (fetchErr) throw fetchErr;

  const rules = course.quality_rules || {};
  const updated = {
    ...rules,
    pipeline_stage: stage,
    pipeline_updated_at: new Date().toISOString(),
    ...extra
  };

  if (stage === 'complete') {
    updated.pipeline_running = false;
    updated.pipeline_completed_at = new Date().toISOString();
  }

  const { error: updateErr } = await supabase
    .from('courses')
    .update({ quality_rules: updated })
    .eq('course_code', courseCode);

  if (updateErr) throw updateErr;

  console.log(`[PIPELINE] ${courseCode}: stage → ${stage}`);
  return stage;
}

async function advancePipeline(ctx, courseCode, opts = {}) {
  const status = await getPipelineStatus(ctx.supabase, courseCode);

  if (status.stage === 'complete') return null;

  const currentIdx = status.stage_index;
  const nextIdx = currentIdx + 1;
  if (nextIdx >= PIPELINE_STAGES.length) {
    await setPipelineStage(ctx.supabase, courseCode, 'complete');
    return 'complete';
  }

  const nextStage = PIPELINE_STAGES[nextIdx];

  // Set the stage, never auto-trigger: decompose is run by the jury-gated stage runner (pipeline.cjs build), which
  // only ever targets the course it is pointed at — the dashboard never starts a build on a live course by itself.
  const gate = status.human_gates.includes(nextStage) ? 'human gate' : 'jury gate';
  await setPipelineStage(ctx.supabase, courseCode, nextStage, {
    pipeline_running: false
  });

  console.log(`[PIPELINE] ${courseCode}: advanced to ${nextStage} (${gate})`);
  return nextStage;
}

async function detectCurrentStage(supabase, courseCode) {
  const { count: translatedSeeds } = await supabase
    .from('course_seeds')
    .select('*', { count: 'exact', head: true })
    .eq('course_code', courseCode)
    .not('target_text', 'is', null);

  const { data: courseInfo } = await supabase
    .from('courses')
    .select('seed_count')
    .eq('course_code', courseCode)
    .single();

  // Targets are seed numbers; a course laid without a retired slot finishes that many rows short.
  const seedCount = courseInfo?.seed_count || 668;
  const empty = await emptyRetiredSlots(supabase, courseCode, seedCount);
  const rowsUpTo = (n) => n - empty.filter((slot) => slot <= n).length;
  const totalSeeds = rowsUpTo(seedCount);

  if (!translatedSeeds || translatedSeeds < totalSeeds) return 'translate';

  const { count: decomposed } = await supabase
    .from('course_seeds')
    .select('*', { count: 'exact', head: true })
    .eq('course_code', courseCode)
    .not('decomposed_at', 'is', null);

  const mvpTarget = rowsUpTo(Math.min(seedCount, 300));
  if (!decomposed || decomposed < mvpTarget) return 'decompose';

  return 'complete';
}

// No auto-triggering of decompose — it runs through the jury-gated stage runner (pipeline.cjs build)
async function triggerStage(ctx, courseCode, stage) {
  const port = ctx.config.PORT || 3471;
  const baseUrl = `http://localhost:${port}`;

  console.log(`[PIPELINE] ${courseCode}: triggering stage → ${stage}`);

  switch (stage) {
    case 'translate':
      await fetch(`${baseUrl}/api/build/translate/${courseCode}`, { method: 'POST' });
      break;
    case 'decompose':
      console.log(`[PIPELINE] ${courseCode}: decompose runs via node tools/course-pipeline/pipeline.cjs build ${courseCode} (ease jury gate)`);
      break;
    case 'complete':
      break;
    default:
      console.warn(`[PIPELINE] Unknown stage: ${stage}`);
  }
}

module.exports = {
  PIPELINE_STAGES,
  DEFAULT_HUMAN_GATES,
  humanGates,
  isHumanGate,
  getGateModes,
  getPipelineStatus,
  setPipelineStage,
  advancePipeline,
  startPipeline: async (ctx, courseCode) => {
    // Simplified — just detect and set stage
    const stage = await detectCurrentStage(ctx.supabase, courseCode);
    await setPipelineStage(ctx.supabase, courseCode, stage, {
      pipeline_started_at: new Date().toISOString()
    });
    if (stage === 'translate') {
      await triggerStage(ctx, courseCode, stage);
      return { stage, action: 'started' };
    }
    return { stage, action: 'waiting_at_gate' };
  },
  detectCurrentStage,
  triggerStage
};
