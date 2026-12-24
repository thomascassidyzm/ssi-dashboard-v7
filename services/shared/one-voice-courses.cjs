/**
 * The courses where one target voice is enough to play a line (Aran, 2026-12-02): the app plays the one Welsh clip in
 * both voice slots until the second is recorded. A line with English and either Welsh clip is heard, so it is no gap.
 * Mirrors ONE_VOICE_COURSES in ssi-learning-app packages/core/src/script/oneVoiceTarget.ts; change both together.
 */
const ONE_VOICE_COURSES = new Set(['cym_nv2_for_eng', 'cym_sv2_for_eng'])
module.exports = { ONE_VOICE_COURSES }
