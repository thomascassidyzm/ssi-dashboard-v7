/**
 * Voice Configuration Service
 *
 * Manages parameterized voice settings per course.
 * All settings are stored in Supabase (database-first architecture).
 *
 * Key principle: Speed is per-voice (not per-role) because TTS voices vary in natural pace.
 *
 * Storage: Supabase courses table - voice_config JSONB column
 */

const { createClient } = require('@supabase/supabase-js');
const { bumpCourseVersion } = require('./shared/course-version.cjs');
const { voiceSpellings } = require('./shared/clip-identity-lookup.cjs');
const { selectProvider } = require('./shared/tts-provider-policy.cjs');
const { applyResolvedVoices } = require('./shared/resolve-voice.cjs');
const { applyLanguageCast, CAST_ROLES } = require('./shared/language-voice-cast.cjs');
const voiceLoudness = require('./shared/voice-loudness.cjs');
const consentGate = require('./shared/voice-consent-gate.cjs');
const { loadHumanRecordedRoles } = require('./shared/human-recorded-roles.cjs');
const { COURSE_CAST_FIELDS } = require('./shared/cast-language-key.cjs');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY;

let supabase = null;
if (supabaseUrl && supabaseKey) {
  supabase = createClient(supabaseUrl, supabaseKey, {
    // Recordist emails come back from the vault on read (recordist-email-vault.cjs).
    global: { fetch: require('./shared/recordist-email-vault.cjs').vaultFetch() },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}

// Default voice configuration template
const DEFAULT_VOICE_CONFIG = {
  version: '1.0',
  courseCode: null,

  // Voice settings per role
  voices: {
    target1: {
      voiceId: '',
      provider: 'azure',  // 'elevenlabs' | 'azure' | 'google'
      name: '',
      language: '',
      settings: {
        speed: 1.0,           // Voice-specific speed (TTS voices vary)
        stability: 0.5,       // ElevenLabs: 0-1
        similarityBoost: 0.75 // ElevenLabs: 0-1
      }
    },
    target2: {
      voiceId: '',
      provider: 'azure',
      name: '',
      language: '',
      settings: {
        speed: 1.0,
        stability: 0.5,
        similarityBoost: 0.75
      }
    },
    // NOTE: We use "known" (not "source") for the known language voice
    // Legacy manifest compatibility: use convertRoleForLegacyManifest() when needed
    known: {
      voiceId: '',
      provider: 'azure',
      name: '',
      language: '',
      settings: {
        speed: 1.0,
        stability: 0.5,
        similarityBoost: 0.75
      }
    },
    presentation: {
      voiceId: '',
      provider: 'elevenlabs',
      name: '',
      language: '',
      settings: {
        speed: 1.0,
        stability: 0.5,
        similarityBoost: 0.75
      }
    }
  },

  // Cadence profiles (applied on top of voice-specific speed)
  cadenceProfiles: {
    natural: {
      speedMultiplier: 1.0,
      pauseMs: 0,
      description: 'Normal speaking pace'
    },
    slow: {
      speedMultiplier: 0.75,
      pauseMs: 500,
      description: 'Slower pace for learning'
    },
    fast: {
      speedMultiplier: 1.2,
      pauseMs: 0,
      description: 'Slightly faster pace'
    }
  },

  // Provider API keys (loaded from env, stored here for reference only - not the actual keys)
  providers: {
    elevenlabs: {
      enabled: true,
      apiKeyEnvVar: 'ELEVENLABS_API_KEY'
    },
    azure: {
      enabled: true,
      apiKeyEnvVar: 'AZURE_SPEECH_KEY',
      regionEnvVar: 'AZURE_SPEECH_REGION'
    },
    xai: {
      enabled: false // banned by Tom 2026-10-10; no key is read
    }
  },

  // Metadata
  createdAt: null,
  updatedAt: null
};

/**
 * Load a course's STORED voice configuration, exactly as it sits in the row.
 *
 * This is the EDITOR's read: the voice-config screen must show and save what
 * the course itself carries, never what the language cast would resolve it to,
 * or saving the screen back would silently bake the cast into 94 course rows
 * and defeat the whole point of casting at the language.
 *
 * The RENDER's read is loadVoiceConfig() below, which layers the cast on top.
 *
 * @param {string} courseCode
 * @returns {Promise<object>} Voice configuration
 */
async function loadStoredVoiceConfig(courseCode) {
  if (!supabase) {
    console.warn('[VoiceConfig] Supabase not initialized, returning defaults');
    return {
      ...DEFAULT_VOICE_CONFIG,
      courseCode,
      createdAt: new Date().toISOString()
    };
  }

  try {
    // courses.course_code is the primary key
    const { data, error } = await supabase
      .from('courses')
      .select('voice_config')
      .eq('course_code', courseCode)
      .single();

    if (error && error.code !== 'PGRST116') { // PGRST116 = not found
      throw error;
    }

    if (!data || !data.voice_config) {
      console.log(`[VoiceConfig] No config found for ${courseCode}, returning defaults`);
      return {
        ...DEFAULT_VOICE_CONFIG,
        courseCode,
        createdAt: new Date().toISOString()
      };
    }

    console.log(`[VoiceConfig] Loaded config for ${courseCode} from Supabase`);
    return {
      ...DEFAULT_VOICE_CONFIG,
      ...data.voice_config,
      courseCode
    };

  } catch (error) {
    console.error(`[VoiceConfig] Error loading config for ${courseCode}:`, error.message);
    // Return defaults on error
    return {
      ...DEFAULT_VOICE_CONFIG,
      courseCode,
      createdAt: new Date().toISOString()
    };
  }
}

// ── THE LANGUAGE CAST, ON THE RENDER PATH ───────────────────────────────────
//
// Tom's ruling, 2026-08-29: voice casting moves to the LANGUAGE. The Voice Lab
// has been able to cast a language since 2026-08-28 (voice_language_roles) and
// until now nothing read the result. Everything below is that reader; the rule
// itself lives in services/shared/language-voice-cast.cjs, alone and tested.
//
// Precedence: explicit course override > language cast > the course's stored
// voice_config. With no cast rows — which is the estate as this landed — the
// third leg is the whole answer and nothing about any render changes.

/**
 * The cast and the voice registry, cached briefly.
 *
 * A generate run resolves a config per role per pass, and casting is a human
 * clicking a screen — a few seconds stale is invisible, whereas two extra
 * queries per resolution on a 12,000-item render is not. Short and dumb on
 * purpose: no invalidation hooks to forget to call.
 */
const CAST_CACHE_MS = 30_000;
let castCache = { at: 0, roles: [], voices: [], humanRows: [], dialects: new Map() };

async function loadCast() {
  if (!supabase) return { roles: [], voices: [], humanRows: [], dialects: new Map() };
  if (Date.now() - castCache.at < CAST_CACHE_MS) return castCache;
  try {
    // THE HUMAN-VOICE GUARD rides along on the same cached read (Tom,
    // 2026-08-31). It is tens of rows, it is only ever consulted when there IS
    // a cast to guard against, and reading it here rather than per course keeps
    // a 12,000-item render at three queries a cache-window rather than 12,000.
    // A soft read: a missing view leaves the policy and stored-config halves of
    // the guard standing, so Welsh is protected even with no view at all.
    const [roles, voices, humanRows, courses] = await Promise.all([
      // notes + assigned_by are the AUTHORSHIP resolveVoice judges a cast row by (a Tom-approved row vs a
      // draft/test row, services/shared/voice-cast-gate.cjs). Omitting them made every target cast look
      // unauthored and be refused, so a stored male target1 survived a Tom-approved female cast.
      supabase.from('voice_language_roles').select('language, gender, rank, voice_id, slot, notes, assigned_by'),
      // loudness_offset_db rides on the same read: services/shared/voice-loudness.cjs
      supabase.from('voices').select('voice_id, gender, tts_engine, is_active, display_name, human_name, loudness_offset_db'),
      loadHumanRecordedRoles(supabase),
      // ── THE DIALECT COLUMNS, FETCHED ONCE FOR THE WHOLE ESTATE ───────────
      // A cast is keyed on the DIALECT entity (Tom, 2026-08-31), which is read
      // from courses.voice_pool_key and courses.dialect. Ten call sites in
      // phase8 hand us a `course` object off their own SELECT, and several of
      // those SELECTs name their columns — so relying on the caller to have
      // asked for these two would make the keying depend on which handler you
      // came through, and a missed SELECT would silently downgrade a dialect
      // course to its parent language's cast: the exact defect being fixed,
      // reintroduced invisibly. 150 rows, two columns, once per cache window,
      // fixes every call site at once and cannot be forgotten by the eleventh.
      supabase.from('courses').select('course_code, voice_pool_key, dialect, known_dialect'),
    ]);
    if (roles.error) throw roles.error;
    const dialects = new Map();
    for (const c of courses.data || []) {
      dialects.set(c.course_code, { voice_pool_key: c.voice_pool_key || null, dialect: c.dialect || null, known_dialect: c.known_dialect || null });
    }
    // NO CAST ROWS, NO WORK AND NO SECOND QUERY'S WORTH OF RISK: this is the
    // estate today, and it must cost nothing and change nothing.
    castCache = { at: Date.now(), roles: roles.data || [], voices: (voices.data || []), humanRows: humanRows || [], dialects };
    return castCache;
  } catch (err) {
    // A cast we cannot read must never take a render down. Falling back to the
    // stored config is exactly the pre-cast behaviour, which is safe by
    // definition — but say so, because a silent fallback here would hide a
    // language being rendered in the voice nobody chose any more.
    console.warn(`[VoiceConfig] language cast unreadable (${err.message}) — falling back to stored voice_config`);
    return { roles: [], voices: [], humanRows: [], dialects: new Map() };
  }
}

/** Testing seam: drop the cache so a cast made this second is seen at once. */
/**
 * The mastering options for a clip about to be rendered in `voiceId`:
 * `{ targetLufs }` — the house target plus the voice's own offset from
 * `voices.loudness_offset_db` (services/shared/voice-loudness.cjs; Kai's
 * 2026-09-23 ruling: Charlotte +5 dB). Read from the same cached cast read as
 * everything else, so a 12,000-clip render costs no extra query. A voice with
 * no offset gets exactly the options every caller passed before: none that
 * change anything.
 */
async function masteringOptsFor(voiceId, provider = null) {
  const { voices } = await loadCast();
  const offset = voiceLoudness.loudnessOffsetDb(voices, voiceId, provider);
  const tail = require('./shared/audio-tail-energy.cjs').isTom006(voiceId) ? { tailEnergyVoice: voiceId } : {};
  if (!offset) return tail;
  return { ...tail, targetLufs: voiceLoudness.masteringTargetLufs(offset), loudnessOffsetDb: offset };
}

function _clearCastCache() { castCache = { at: 0, roles: [], voices: [], humanRows: [], dialects: new Map() }; }

/**
 * Top a course row up with the two columns a cast key is read from.
 *
 * Callers pass whatever their own SELECT happened to name. A row that already
 * carries the columns is returned UNTOUCHED — reference equality preserved —
 * so nothing that reads them afterwards can tell this ran.
 */
function withDialectFields(course, dialects) {
  if (!course || !course.course_code) return course;
  // All THREE columns, since 2026-08-31: `known_dialect` keys the known and
  // guide roles, so a row carrying only the two target-side columns is still
  // short and must be topped up. Testing only the first two would have made a
  // *_for_cym course silently key its guide on 'cym' again.
  if ('voice_pool_key' in course && 'dialect' in course && 'known_dialect' in course) return course;
  const extra = dialects && dialects.get(course.course_code);
  return extra ? { ...course, ...extra } : course;
}

/**
 * Overlay the language cast onto a stored config for one course.
 *
 * Exported because phase8 does NOT go through loadVoiceConfig — it reads
 * `course.voice_config` off its own `select('*')` — so it calls this directly,
 * once, right after fetching the course.
 *
 * @param {object} args
 * @param {object} args.voiceConfig  the stored config
 * @param {object} [args.course]     { course_code, known_lang, target_lang }; fetched if absent
 * @param {string} [args.courseCode] used to fetch the course when one is not given
 * @returns {Promise<object>} the same object when nothing was cast
 */
async function resolveVoiceConfig({ voiceConfig, course, courseCode }) {
  // NO GUARD ON THE STORED SHAPE. It used to return early unless the course
  // carried a `voices` block, which quietly excluded 56 of the estate's 150
  // courses from every language cast, and — because no course anywhere carries
  // an `instruction`/`encouragement` block — excluded the GUIDE slot from all
  // 150. The empty-table invariant is kept by the line below instead: with no
  // cast rows we return the stored value untouched, null included.
  const { roles, voices, humanRows, dialects } = await loadCast();
  if (!roles.length) return voiceConfig;   // nothing cast anywhere: identity

  let c = course;
  if ((!c || (!c.known_lang && !c.target_lang)) && supabase && (courseCode || voiceConfig.courseCode)) {
    const { data } = await supabase
      .from('courses').select(COURSE_CAST_FIELDS)
      .eq('course_code', courseCode || voiceConfig.courseCode).single();
    c = data;
  }
  if (!c) return voiceConfig;
  // The caller's SELECT may not have named the dialect columns; the cache has.
  c = withDialectFields(c, dialects);

  const cast0 = applyLanguageCast({ voiceConfig, course: c, roles, voices, humanRows });
  // THE COURSE VOICE IS resolveVoice's (Tom 2026-10-12 16:17Z, services/shared/resolve-voice.cjs): wherever the coded policy
  // answers, it overrides the cast overlay and the stored config, so phase8 renders and links in the resolved voice. A role a
  // human recorded is never outranked.
  const humanRoles = new Set(cast0.decisions.filter((d) => d.source === 'human-recorded').map((d) => d.role));
  const resolved = applyResolvedVoices({ voiceConfig: cast0.config, course: c, cast: { roles, voices }, humanRoles });
  for (const d of resolved.decisions) console.log(`[VoiceConfig] ${c.course_code}: ${d.role} resolveVoice ${d.rule} → ${d.voiceId} (was ${d.replaced})`);
  const config = resolved.decisions.length ? resolved.config : cast0.config;
  const decisions = cast0.decisions;
  if (config !== voiceConfig) {
    for (const d of decisions.filter((x) => x.source === 'language-cast')) {
      console.log(`[VoiceConfig] ${c.course_code}: ${d.role} cast from ${d.language}/${d.gender} rank${d.rank} → ${d.voiceId} (was ${d.replaced})`);
    }
  }
  // A REFUSAL IS SAID OUT LOUD, ALWAYS — including when nothing else changed.
  // "A visible refusal beats a quiet one" (Tom, 2026-08-31): a human recording
  // the cast declined to speak over is the single most important line this
  // resolver can print, and it must not be conditional on some OTHER role
  // having been cast.
  for (const d of decisions.filter((x) => x.source === 'human-recorded')) {
    console.log(`[VoiceConfig] ${c.course_code}: ${d.role} NOT cast — human-recorded (${d.humanSource}). ${d.reason}`);
  }
  return config;
}

/**
 * Explain a course's voice config: what is stored, what a render will actually
 * use, and WHY each role ended up where it did.
 *
 * The render path only needs the answer, so resolveVoiceConfig throws the
 * reasoning away. A HUMAN needs the reasoning: Tom's complaint on 2026-08-29
 * was that the Voice Lab cast "doesn't write back to Poppy's Phase 8 generate
 * audio section", and a screen that silently shows the right voice does not
 * fix that — it just moves the confusion. The screen has to be able to say
 * "this came from the English cast, rank 0" or "this is a course override" out
 * loud, and `decisions[]` is exactly that sentence, for every role, including
 * the ones the cast left alone.
 *
 * @param {string} courseCode
 * @returns {Promise<{stored: object, resolved: object, decisions: object[], changed: boolean, castRowCount: number}>}
 */
async function explainVoiceConfig(courseCode) {
  const stored = await loadStoredVoiceConfig(courseCode);
  const { roles, voices, humanRows } = await loadCast();

  let course = null;
  if (supabase) {
    const { data } = await supabase
      .from('courses').select(COURSE_CAST_FIELDS)
      .eq('course_code', courseCode).single();
    course = data || null;
  }

  if (!roles.length || !course) {
    // No cast anywhere (or no course row): the stored config IS the answer, and
    // saying so explicitly is more useful to a reader than an empty array.
    return {
      stored, resolved: stored, changed: false, castRowCount: roles.length,
      decisions: CAST_ROLES.map((role) => ({
        role,
        source: stored.voices && stored.voices[role] ? 'stored' : 'absent',
        reason: roles.length ? 'course row unreadable' : 'nothing cast anywhere',
        voiceId: (stored.voices && stored.voices[role] || {}).voiceId || null,
      })),
    };
  }

  const { config, decisions } = applyLanguageCast({ voiceConfig: stored, course, roles, voices, humanRows });
  return { stored, resolved: config, decisions, changed: config !== stored, castRowCount: roles.length };
}

/**
 * Load the voice configuration a RENDER should use: the stored config with the
 * language cast layered on top. This is the door for anything that is about to
 * make audio. For the raw stored row — what an editor must show and save —
 * call loadStoredVoiceConfig().
 *
 * @param {string} courseCode
 * @returns {Promise<object>} Voice configuration
 */
async function loadVoiceConfig(courseCode) {
  const stored = await loadStoredVoiceConfig(courseCode);
  return await resolveVoiceConfig({ voiceConfig: stored, courseCode });
}

/**
 * Auto-register an Azure voice in the voices table if it doesn't exist
 * This ensures any voice selected from Azure discovery is available for audio generation
 *
 * @param {object} voiceSettings - Voice settings from config
 * @returns {Promise<void>}
 */
async function ensureVoiceRegistered(voiceSettings) {
  if (!supabase || !voiceSettings?.voiceId) return;

  const voiceId = voiceSettings.voiceId;
  const provider = voiceSettings.provider || 'azure';

  // xAI voices — incl. custom cloned voice ids (e.g. 'gfzdpspr5fdp') that don't
  // follow Azure's "xx-YY-Name" locale convention. Register so they're
  // discoverable in voice pickers; language is taken from the config, not parsed
  // from the id. Own insert path, then return (skips the Azure locale parsing).
  if (provider === 'xai') {
    try {
      // Match EITHER spelling. An exact match on the caller's spelling alone is
      // how the registry ended up holding six voices twice over: the voice was
      // already there under its other spelling, this check missed it, and a
      // second row went in. The insert below still writes the caller's
      // spelling — this only stops a duplicate being created.
      const { data: existing } = await supabase
        .from('voices')
        .select('voice_id')
        .in('voice_id', voiceSpellings(voiceId, { provider }))
        .limit(1);
      if (existing && existing.length) return;

      const lang = voiceSettings.language || '';
      const xaiLocaleToLang = {
        'en-GB': 'eng', 'en-US': 'eng', 'en': 'eng',
        'es-ES': 'spa', 'es': 'spa',
        'it-IT': 'ita', 'it': 'ita',
        'fr-FR': 'fra', 'fr': 'fra',
        'de-DE': 'deu', 'de': 'deu',
        'pt-BR': 'por', 'pt': 'por',
        'ar-EG': 'ara', 'ar': 'ara',
        'ja-JP': 'jpn', 'ja': 'jpn',
        'ko-KR': 'kor', 'ko': 'kor',
        'zh-CN': 'zho', 'zh': 'zho'
      };
      const langCode = xaiLocaleToLang[lang] || lang.split('-')[0] || 'unknown';

      const { error } = await supabase
        .from('voices')
        .insert({
          voice_id: voiceId,
          type: 'tts',
          tts_engine: 'xai',
          tts_voice_name: voiceSettings.name || voiceId,
          tts_locale: lang || null,
          languages: [langCode],
          display_name: voiceSettings.name || voiceId,
          is_active: true
        });

      if (error && error.code !== '23505') { // Ignore duplicate key errors
        console.warn(`[VoiceConfig] Could not auto-register xAI voice ${voiceId}:`, error.message);
      } else {
        console.log(`[VoiceConfig] Auto-registered xAI voice: ${voiceId}`);
      }
    } catch (err) {
      console.warn(`[VoiceConfig] xAI voice registration skipped for ${voiceId}:`, err.message);
    }
    return;
  }

  // Only auto-register Azure voices (ElevenLabs should be manually added)
  if (provider !== 'azure') return;

  try {
    // Check if voice already exists — either spelling (see the xAI branch).
    const { data: existing } = await supabase
      .from('voices')
      .select('voice_id')
      .in('voice_id', voiceSpellings(voiceId, { provider }))
      .limit(1);

    if (existing && existing.length) {
      // Voice already registered
      return;
    }

    // Parse Azure voice name to extract locale (e.g., "zh-CN-XiaoxiaoMultilingualNeural" -> "zh-CN")
    const localeParts = voiceId.match(/^([a-z]{2}-[A-Z]{2})/);
    const locale = localeParts ? localeParts[1] : null;

    // Extract voice name (e.g., "XiaoxiaoMultilingualNeural")
    const voiceName = voiceId.replace(/^[a-z]{2}-[A-Z]{2}-/, '');

    // Map locale to ISO 639-3 language code
    const localeToLang = {
      'zh-CN': 'zho', 'zh-TW': 'zho', 'zh-HK': 'zho',
      'en-GB': 'eng', 'en-US': 'eng', 'en-AU': 'eng', 'en-IE': 'eng',
      'es-ES': 'spa', 'es-MX': 'spa', 'es-AR': 'spa',
      'it-IT': 'ita',
      'de-DE': 'deu',
      'fr-FR': 'fra',
      'ja-JP': 'jpn',
      'ko-KR': 'kor',
      'cy-GB': 'cym',
      'ga-IE': 'gle'
    };
    const langCode = localeToLang[locale] || locale?.split('-')[0] || 'unknown';

    // Insert new voice
    const { error } = await supabase
      .from('voices')
      .insert({
        voice_id: voiceId,
        type: 'tts',
        tts_engine: 'azure',
        tts_voice_name: voiceName,
        tts_locale: locale,
        languages: [langCode],
        display_name: voiceSettings.name || voiceName,
        is_active: true
      });

    if (error && error.code !== '23505') { // Ignore duplicate key errors
      console.warn(`[VoiceConfig] Could not auto-register voice ${voiceId}:`, error.message);
    } else {
      console.log(`[VoiceConfig] Auto-registered Azure voice: ${voiceId}`);
    }
  } catch (err) {
    console.warn(`[VoiceConfig] Error checking/registering voice ${voiceId}:`, err.message);
  }
}


/**
 * Refuse a save that newly assigns a voice nobody has consented to.
 *
 * Compares against the STORED config, so "already cast" is decided by what is
 * in the database and not by anything the caller sends. Every changed role is
 * checked, so one save cannot smuggle a second unconsented voice through
 * alongside a legitimate change.
 */
async function assertConsentOnNewAssignments(courseCode, config) {
  const incoming = (config && config.voices) || {};
  if (!Object.keys(incoming).length) return;
  let stored = {};
  try {
    stored = ((await loadStoredVoiceConfig(courseCode)) || {}).voices || {};
  } catch (err) {
    // Fail closed: if we cannot tell what was already cast, every voice in the
    // incoming config is treated as new. An unreadable "it was already like
    // that" is not evidence that it was.
    console.warn(`[VoiceConfig] could not read stored config for ${courseCode} (${err.message}) — every role checked as new`);
  }
  for (const [role, cfg] of Object.entries(incoming)) {
    const voiceId = cfg && (cfg.voiceId || cfg.voice_id);
    if (!voiceId) continue;
    const before = stored[role] && (stored[role].voiceId || stored[role].voice_id);
    if (before && String(before) === String(voiceId)) continue;   // unchanged
    await consentGate.assertConsented(String(voiceId), {
      db: supabase,
      context: `${courseCode} ${role}`,
    });
  }
}

/**
 * Save voice configuration for a course to Supabase
 *
 * @param {string} courseCode
 * @param {object} config - Voice configuration object
 * @returns {Promise<object>} Saved configuration
 */
async function saveVoiceConfig(courseCode, config, opts = {}) {
  if (!supabase) {
    throw new Error('Supabase not initialized - cannot save voice config');
  }

  // ── FILL-ONLY (cs #828·AS, Aran Y 2026-12-09) ────────────────────────────
  // A save may fill an empty role but never change or blank a cast one unless
  // the caller names that role in opts.overwrite. #501's v1->v2 settings copy
  // blanked cym_sv2's Dan/Eleri cast through this very function. The before->
  // after list is logged on every save and returned; opts.dryRun writes nothing.
  {
    const guard = require('./shared/voice-cast-guard.cjs');
    const before = await loadStoredVoiceConfig(courseCode);
    const g = guard.fillOnly(before, config, opts.overwrite || []);
    config = g.config;
    const lines = guard.formatDiff(courseCode, g.changes, g.kept);
    console.log(`[VoiceConfig] ${opts.dryRun ? 'DRY RUN ' : ''}${lines.join(' | ')}`);
    if (opts.dryRun) return { dryRun: true, changes: g.changes, kept: g.kept, lines };
    opts._diff = { changes: g.changes, kept: g.kept, lines };
  }

  // ── THE CONSENT BLOCK, ON THE OTHER CASTING SURFACE (Tom, 2026-08-31) ─────
  //
  //   "we are never going to use a voice without consent"
  //
  // voice_language_roles is the casting table the Voice Lab writes, and it held
  // ZERO rows on 2026-08-31: every voice actually speaking in the estate is cast
  // HERE, in courses.voice_config. Blocking only the Voice Lab endpoint would
  // therefore have blocked the surface nobody has used yet and left the one
  // everybody uses wide open.
  //
  // ONLY WHAT IS CHANGING. A role whose voiceId is unchanged passes untouched,
  // even when that voice has no consent — 20 course roles hold an unconsented
  // clone today, and whether they stay cast is Tom's decision, not a side
  // effect of somebody saving an unrelated edit to another role. What this
  // refuses is putting an unconsented person's voice somewhere it was not
  // already, which is the thing the ruling is actually about.
  await assertConsentOnNewAssignments(courseCode, config);

  // Merge with defaults to ensure all fields exist
  const fullConfig = {
    ...DEFAULT_VOICE_CONFIG,
    ...config,
    courseCode,
    updatedAt: new Date().toISOString()
  };

  // Normalize: push top-level provider into per-voice configs if missing
  if (fullConfig.provider && fullConfig.voices) {
    for (const role of ['target1', 'target2', 'known', 'presentation']) {
      if (fullConfig.voices[role]?.voiceId && !fullConfig.voices[role].provider) {
        fullConfig.voices[role].provider = fullConfig.provider;
      }
    }
  }

  // Ensure createdAt is set
  if (!fullConfig.createdAt) {
    fullConfig.createdAt = fullConfig.updatedAt;
  }

  try {
    // Auto-register any Azure voices that don't exist in the voices table
    // This ensures Phase 8 can look up the voice when generating audio
    const voiceRoles = ['target1', 'target2', 'known', 'presentation'];
    for (const role of voiceRoles) {
      if (fullConfig.voices?.[role]?.voiceId) {
        await ensureVoiceRegistered(fullConfig.voices[role]);
      }
    }

    // Parse course code to get languages (e.g., zho_for_eng -> target=zho, known=eng)
    const parts = courseCode.split('_for_');
    const targetLang = parts[0] || 'unknown';
    const knownLang = parts[1] || 'unknown';

    // Update voice_config in courses table (course must already exist)
    // Use UPDATE instead of UPSERT to avoid NOT NULL constraint issues
    const { data, error } = await supabase
      .from('courses')
      .update({
        voice_config: fullConfig
      })
      .eq('course_code', courseCode)
      .select()
      .single();

    if (error) throw error;

    console.log(`[VoiceConfig] Saved config for ${courseCode} to Supabase`);

    await bumpCourseVersion(supabase, courseCode, 'patch');

    return fullConfig;

  } catch (error) {
    console.error(`[VoiceConfig] Error saving config for ${courseCode}:`, error.message);
    throw error;
  }
}

/**
 * Update a specific voice role configuration
 *
 * @param {string} courseCode
 * @param {string} role - 'target1' | 'target2' | 'known' | 'presentation'
 * @param {object} voiceSettings - Voice settings to update
 * @returns {Promise<object>} Updated configuration
 */
async function updateVoiceRole(courseCode, role, voiceSettings) {
  // STORED, not resolved: this reads a config in order to WRITE it back, and
  // saving a cast-resolved config would copy the language's decision into the
  // course row — the exact per-course duplication the cast exists to end.
  const config = await loadStoredVoiceConfig(courseCode);

  if (!config.voices[role]) {
    throw new Error(`Invalid role: ${role}`);
  }

  // Deep merge the voice settings — into a NEW voices object. loadStoredVoiceConfig
  // spreads DEFAULT_VOICE_CONFIG shallowly, so for a course with no stored config
  // `config.voices` IS the module-level default; assigning a role on it rewrote the
  // default for every unconfigured course in the running process (cs #998·AI,
  // 2026-11-19: a presentation PATCH on por_for_lit showed up on por_for_aze).
  config.voices = {
    ...config.voices,
    [role]: {
      ...config.voices[role],
      ...voiceSettings,
      settings: {
        ...config.voices[role].settings,
        ...(voiceSettings.settings || {})
      }
    }
  };

  return await saveVoiceConfig(courseCode, config);
}

/**
 * The speed a voice renders at.
 *
 * ── ONE CANONICAL RENDERED PACE (Tom's ruling, 2026-08-29) ──────────────────
 * "Playback speed is a player concern, not a baked-in render concern — the
 * same clip plays faster when used as the known language and slower as the
 * target, so stop treating rendered pace as a reason for distinct clips."
 *
 * So the CADENCE multiplier is retired: it is the per-role, per-context pace
 * that used to be baked into the MP3, and baking it is what made one sentence
 * need two clips. Everything downstream still receives a `cadence` and a
 * `cadenceProfiles` — the plumbing is intact, and the profiles still carry
 * `pauseMs`, which is a real timing decision this ruling does not touch — but
 * the multiplier now resolves to 1.0 and no longer reaches the vendor.
 *
 * The per-VOICE base speed STAYS. That is a different thing: a correction for
 * a voice's own natural pace, so that two voices sound like they are speaking
 * at the same rate. It is a property of the voice, not of the role the clip
 * happens to be playing in, and the ruling is about the latter.
 *
 * @param {object} voiceConfig - Voice configuration for a role
 * @param {string} cadence - 'natural' | 'slow' | 'fast' (accepted, no longer scaling)
 * @param {object} cadenceProfiles - Cadence profile definitions (pauseMs still used elsewhere)
 * @returns {number} Effective speed multiplier
 */
function getEffectiveSpeed(voiceConfig, cadence, cadenceProfiles) {
  const baseSpeed = voiceConfig.settings?.speed || 1.0;
  const CADENCE_MULTIPLIER_RETIRED = 1.0;

  return baseSpeed * CADENCE_MULTIPLIER_RETIRED;
}

/**
 * Build TTS config for a specific role and cadence
 * Combines voice settings with provider credentials from environment
 *
 * THE PROVIDER IS NOT THIS FUNCTION'S DECISION ANY MORE. It used to be
 * `voiceConfig.provider || 'azure'` — a per-call default, repeated in five
 * other places, each free to drift. It now asks the ladder in
 * services/shared/tts-provider-policy.cjs, which orders human > Cartesia >
 * Azure > ElevenLabs-only-when-named, and never xAI. The stored voice_config
 * is an INPUT to that decision, not the decision itself (Tom's wording:
 * selection is "driven by real Cartesia coverage rather than per-call config").
 *
 * The policy may hand back a different voiceId than the config carried — that
 * happens when it moves a render onto Cartesia, whose ids are bare UUIDs and
 * share no shape with an Azure voice name. Using its answer for BOTH fields is
 * what stops a provider swap shipping with the wrong provider's voice id.
 *
 * @param {object} voiceConfig - Voice configuration for a role
 * @param {string} cadence - 'natural' | 'slow' | 'fast'
 * @param {object} cadenceProfiles - Cadence profile definitions
 * @param {object} [opts]
 * @param {string} [opts.courseCode] - lets the ladder's human-voice stop fire here too
 * @param {string} [opts.language] - the line's language, if the caller knows it better
 *   than voiceConfig does; this is what Cartesia coverage is decided on
 * @param {string} [opts.explicitProvider] - a caller DELIBERATELY naming a provider.
 *   The only door to ElevenLabs, which the automatic ladder never reaches.
 * @returns {object} TTS provider config ready for generation
 */
function buildTTSConfig(voiceConfig, cadence, cadenceProfiles, opts = {}) {
  const decision = selectProvider({
    courseCode: opts.courseCode,
    language: opts.language || voiceConfig.locale || voiceConfig.language,
    voiceId: voiceConfig.voiceId,
    configuredProvider: voiceConfig.provider,
    explicitProvider: opts.explicitProvider,
  });
  const provider = decision.provider;
  // The ladder moved the render off the configured provider and had no
  // replacement voice to offer. Two ways to get here, and both want the same
  // answer: the course is still cast on retired xAI, or the configured voice is
  // barred from this language (Tom's clone handed a target-language line).
  //
  // FAIL, LOUDLY. The tempting alternative is to carry the old provider's voice
  // id onto the new provider, and an xAI preset name or a bare Cartesia UUID is
  // not an Azure voice — that renders a course in a voice nobody chose, or hard
  // fails deep in the vendor call where the reason is unreadable. Re-casting is
  // a real decision with a human's name on it, not something to guess at render
  // time, so this surfaces the gap instead of papering over it.
  if (voiceConfig.voiceId && !decision.voiceId) {
    throw new Error(
      `No voice for this render: the configured voice "${voiceConfig.voiceId}" ` +
      `(provider "${voiceConfig.provider}") cannot be carried onto ${provider}. ` +
      `Re-cast this role's voice in voice_config. Reason: ${decision.reason}`
    );
  }
  // The ladder's answer wins for the voice too — see the note above.
  voiceConfig = decision.voiceId === voiceConfig.voiceId
    ? voiceConfig
    : { ...voiceConfig, voiceId: decision.voiceId };
  const effectiveSpeed = getEffectiveSpeed(voiceConfig, cadence, cadenceProfiles);

  if (provider === 'elevenlabs') {
    // The cast voice's model + stability (job #76·AA). `??`-style: a stability of 0 the config names is honoured.
    const cast = require('./shared/course-voice-config.cjs').elevenLabsCastSettings(voiceConfig);
    return {
      provider: 'elevenlabs',
      apiKey: process.env.ELEVENLABS_API_KEY,
      voiceId: voiceConfig.voiceId,
      stability: cast.stability ?? 0.5,
      similarityBoost: cast.similarityBoost ?? 0.75,
      ...(cast.modelId ? { modelId: cast.modelId } : {}),
      speed: effectiveSpeed
    };
  }

  if (provider === 'azure') {
    return {
      provider: 'azure',
      subscriptionKey: process.env.AZURE_SPEECH_KEY,
      region: process.env.AZURE_SPEECH_REGION || 'westeurope',
      voiceName: voiceConfig.voiceId,
      speed: effectiveSpeed
    };
  }

  if (provider === 'xai') {
    // UNREACHABLE FROM THE LADDER since the 2026-08-28 retirement — selectProvider
    // above never answers 'xai', and tts-service.generate() refuses it outright.
    // Kept rather than deleted because deleting it would make this file stop
    // describing a provider the estate still HAS: 118 xAI voices are registered
    // and hundreds of thousands of clips play on them. This is what the config
    // for one of those clips looked like when it was made.
    //
    // voiceId may be a preset ('eve'|'ara'|'leo'|'rex'|'sal') OR a custom
    // cloned voice id (e.g. 'gfzdpspr5fdp') — (xAI banned 2026-10-10; this branch only describes historic clips) it was passed through
    // verbatim. xAI has no speed param on /v1/tts; speed is applied downstream
    // in masterAudio, so it's advisory here (kept for symmetry with other roles).
    return {
      provider: 'xai',
      voiceId: voiceConfig.voiceId,
      language: voiceConfig.language || 'auto',
      speed: effectiveSpeed
    };
  }

  if (provider === 'cartesia') {
    // voiceId is a bare UUID — Cartesia has no preset names, so there is no
    // shape here to tell a Cartesia voice from anything else's; the provider
    // field is the only thing that says so.
    //
    // `locale`, not `language`: Cartesia's own guidance is to prefer it, and a
    // base ISO code is a weak steer on an English-dominant multilingual voice.
    //
    // NO `|| 'auto'` FALLBACK. It was here until 2026-08-27 and it quietly
    // defeated the gate one layer down: generateCartesia treats a MISSING steer
    // as a hard fail and an EXPLICIT 'auto' as a warned, deliberate choice, so
    // manufacturing an 'auto' out of a config that simply never said turned the
    // hard fail into a console line nobody reads. That mattered less while the
    // steer might have been ignored anyway on sonic-3; on sonic-3.6 `locale` is
    // a supported parameter that shapes the phonology, so an unsteered render is
    // a defect worth stopping. A caller that really wants unsteered passes
    // 'auto' itself. This path serves voice PREVIEWS, not course audio.
    //
    // Speed is NOT advisory here, unlike xAI. Cartesia honours
    // generation_config.speed, and sending it explicitly is what halves the
    // take-to-take duration wander on short text (104% → 38%, determinism run
    // 2026-08-27) — so the cadence-derived speed goes to the provider rather
    // than only to masterAudio downstream.
    return {
      provider: 'cartesia',
      apiKey: process.env.CARTESIA_API_KEY,
      voiceId: voiceConfig.voiceId,
      locale: voiceConfig.locale || voiceConfig.language,
      speed: effectiveSpeed
    };
  }

  throw new Error(`Unknown provider: ${provider}`);
}

/**
 * Get sample phrases for preview generation
 * Returns a mix of short, medium, and long phrases
 *
 * @param {string} courseCode
 * @param {number} count - Number of samples to return
 * @returns {Promise<Array>} Array of sample phrases
 */
const DEFAULT_SAMPLE_PHRASES = [
  { text: 'Hello', known: 'Hello', source: 'default' },
  { text: 'Good morning', known: 'Good morning', source: 'default' },
  { text: 'How are you?', known: 'How are you?', source: 'default' },
  { text: 'Thank you very much', known: 'Thank you very much', source: 'default' },
  { text: 'See you later', known: 'See you later', source: 'default' }
];

/**
 * Pick `count` rows spread across the full array (not just the first N),
 * so a preview covers early, mid, and late course content.
 */
function pickSpread(rows, count) {
  if (rows.length <= count) return rows;
  const picks = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor((i * (rows.length - 1)) / (count - 1 || 1));
    picks.push(rows[idx]);
  }
  return picks;
}

async function getSamplePhrases(courseCode, count = 5) {
  if (!supabase) return DEFAULT_SAMPLE_PHRASES.slice(0, count);

  try {
    const { data: seeds } = await supabase
      .from('course_seeds')
      .select('seed_number, known_text, target_text')
      .eq('course_code', courseCode)
      .eq('status', 'released')
      .order('seed_number', { ascending: true });

    let rows = (seeds || []).map(r => ({ ...r, source: 'course_seeds' }));

    if (!rows.length) {
      const { data: legos } = await supabase
        .from('course_legos')
        .select('seed_number, lego_index, known_text, target_text')
        .eq('course_code', courseCode)
        .order('seed_number', { ascending: true })
        .order('lego_index', { ascending: true });

      rows = (legos || []).map(r => ({ ...r, source: 'course_legos' }));
    }

    rows = rows.filter(r => r.target_text && r.known_text);

    if (!rows.length) return DEFAULT_SAMPLE_PHRASES.slice(0, count);

    return pickSpread(rows, count).map(r => ({
      text: r.target_text,
      known: r.known_text,
      source: r.source
    }));
  } catch (err) {
    return DEFAULT_SAMPLE_PHRASES.slice(0, count);
  }
}

/**
 * Validate voice configuration
 * Only validates roles that have been configured (allows partial saves)
 *
 * @param {object} config - Voice configuration to validate
 * @returns {object} { valid: boolean, errors: string[] }
 */
function validateVoiceConfig(config) {
  const errors = [];

  // Check required fields
  if (!config.courseCode) {
    errors.push('Course code is required');
  }

  // Check voice configurations - only validate roles that are being set
  // (allows saving individual voices without requiring ALL voices)
  const roles = ['target1', 'target2', 'known', 'presentation'];
  for (const role of roles) {
    const voice = config.voices?.[role];

    // Skip roles that aren't configured yet (allows partial saves)
    if (!voice || !voice.voiceId) {
      continue;
    }

    // If voiceId is set, provider should be set (per-voice or top-level fallback)
    if (!voice.provider && !config.provider) {
      errors.push(`Provider for ${role} is required when voice ID is set`);
    }

    // Validate speed range if specified
    const speed = voice.settings?.speed;
    if (speed !== undefined && (speed < 0.25 || speed > 4.0)) {
      errors.push(`Speed for ${role} must be between 0.25 and 4.0`);
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Convert role name for legacy manifest compatibility
 * The legacy manifest uses "source" but we use "known" everywhere else.
 *
 * @param {string} role - Modern role name ('known', 'target1', 'target2', 'presentation')
 * @returns {string} Role name for legacy manifest format
 */
function convertRoleForLegacyManifest(role) {
  if (role === 'known') {
    return 'source';
  }
  return role;
}

/**
 * Convert role name from legacy manifest to modern terminology
 *
 * @param {string} legacyRole - Legacy role name ('source', 'target1', 'target2', 'presentation')
 * @returns {string} Modern role name
 */
function convertRoleFromLegacyManifest(legacyRole) {
  if (legacyRole === 'source') {
    return 'known';
  }
  return legacyRole;
}

/**
 * Convert an entire voice config object for legacy manifest compatibility
 * Converts 'known' key to 'source' in voices object
 *
 * @param {object} config - Voice configuration using modern 'known' terminology
 * @returns {object} Voice configuration with 'source' for legacy manifest
 */
function convertConfigForLegacyManifest(config) {
  if (!config || !config.voices) {
    return config;
  }

  const legacyVoices = { ...config.voices };

  // Convert 'known' to 'source' if present
  if (legacyVoices.known) {
    legacyVoices.source = legacyVoices.known;
    delete legacyVoices.known;
  }

  return {
    ...config,
    voices: legacyVoices
  };
}

/**
 * Convert legacy config (with 'source') to modern config (with 'known')
 *
 * @param {object} legacyConfig - Voice configuration using legacy 'source' terminology
 * @returns {object} Voice configuration with 'known' for modern usage
 */
function convertConfigFromLegacyManifest(legacyConfig) {
  if (!legacyConfig || !legacyConfig.voices) {
    return legacyConfig;
  }

  const modernVoices = { ...legacyConfig.voices };

  // Convert 'source' to 'known' if present
  if (modernVoices.source) {
    modernVoices.known = modernVoices.source;
    delete modernVoices.source;
  }

  return {
    ...legacyConfig,
    voices: modernVoices
  };
}

module.exports = {
  assertConsentOnNewAssignments,
  // The cached cast read (roles, voices, humanRows, dialects) — exported so the
  // pod path can pick a KNOWN-language voice by gender from the same rows the
  // resolver reads, rather than a second query that could disagree with it.
  loadCast,
  masteringOptsFor,
  loadVoiceConfig,
  loadStoredVoiceConfig,
  resolveVoiceConfig,
  explainVoiceConfig,
  _clearCastCache,
  saveVoiceConfig,
  updateVoiceRole,
  getEffectiveSpeed,
  buildTTSConfig,
  getSamplePhrases,
  validateVoiceConfig,
  // Backwards compatibility functions
  convertRoleForLegacyManifest,
  convertRoleFromLegacyManifest,
  convertConfigForLegacyManifest,
  convertConfigFromLegacyManifest,
  DEFAULT_VOICE_CONFIG
};
