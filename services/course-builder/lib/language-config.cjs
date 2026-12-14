/**
 * Language configuration — functions and constants for course building.
 * Uses language-code-service (CSV-backed) as the canonical source for
 * language names. No DB access.
 */

// Central language code service — loaded from language_codes.csv (ISO 639)
const languageCodeService = require('../../language-code-service.cjs');

// Regional variant names (keyed by target part before _for_)
const DIALECT_NAMES = {
  'por_br': 'Brazilian Portuguese',
  'spa_mx': 'Mexican Spanish',
  // Quebec French — colloquial spoken Québécois (chu/m'as/-tu questions/char/frette),
  // NOT standard France French. See reference-examples/fra_ca.json. Without this it
  // fell through to getName('fra')="French" and built as standard French.
  'fra_ca': 'Quebec French',
  // Austrian — FULL colloquial spoken Austrian/Viennese (i/möcht/denk/mi/ned/a),
  // not standard German, not a half-dialect mix. See reference-examples/deu_at.json.
  'deu_at': 'Austrian German',
  'cym_n': 'North Welsh',
  'cym_s': 'South Welsh',
  // Arabic dialects — keep these distinct from plain `ara` (Modern Standard
  // Arabic, resolved via the CSV). Without these, ara_eg/sy/lb would fall
  // through to getName('ara') and be mislabelled "Modern Standard Arabic".
  'ara_eg': 'Egyptian Arabic',
  'ara_sy': 'Syrian Arabic',
  'ara_lb': 'Lebanese Arabic',
  // Sinitic languages — distinct languages, NOT dialects of Mandarin (`zho`). Each
  // has its own lexis/grammar/written form. Without these they'd fall through to the
  // ISO code ("yue"/"hak"/"nan") and render as raw codes in seed text.
  'yue': 'Cantonese',           // HK/Guangzhou, colloquial written Cantonese (Traditional Han)
  'hak': 'Hakka',               // Taiwanese Sixian variety
  'nan': 'Taiwanese Hokkien',   // Min Nan, Taiwanese variety (Han + Tâi-lô)
  // Swiss German — Zürich (Züritüütsch), Dieth-lite spelling. See
  // docs/course-optimization/swiss-german-convention.md. Distinct product from deu_at.
  'deu_ch': 'Swiss German',
  // West Frisian (Frysk, ISO 639-3 fry). The CSV carries it as 'fy' with no
  // database_code, so without this {target} became the raw code "fry". English
  // speakers call the language "Frisian"; Saterland/North Frisian would be stq/frr.
  'fry': 'Frisian',
};

// Deprecated: callers should use languageCodeService.getName() directly.
// Kept for backward-compatible export only.
const LANG_MAP = {};
const KNOWN_LANG_MAP = {};

// Language family mapping (for Ralph lesson lookup)
const LANG_FAMILY_MAP = {
  jpn: 'japanese', kor: 'korean', zho: 'cjk', cmn: 'cjk',
  deu: 'germanic', nld: 'germanic', swe: 'germanic',
  spa: 'romance', fra: 'romance', ita: 'romance', por: 'romance',
  ara: 'semitic', heb: 'semitic',
  cym: 'celtic', gle: 'celtic', gla: 'celtic',
};

// Chinese particles that don't get their own build-up phrase
const PARTICLES = ['了', '着', '过', '的', '地', '得', '吗', '呢', '吧', '啊', '把', '被'];

// Multi-language preposition list (for pattern classification)
const PREPOSITIONS = ['à', 'de', 'du', 'des', 'en', 'au', 'aux', 'avec', 'pour', 'dans', 'sur', 'von', 'mit', 'zu', 'für', 'auf', 'の', 'に', 'で', 'を', 'と', 'com', 'em', 'por', 'para', 'con', 'di', 'da', 'del'];

// Maximum syllables for a single LEGO (cognitive load cap)
const MAX_LEGO_SYLLABLES = 8;

// Syllable tiers for phrase complexity
const SYLLABLE_TIERS = {
  SHORT: { min: 3, max: 5 },
  MEDIUM: { min: 6, max: 11 },
  LONG: { min: 12, max: 20 },
};

// Average characters per syllable by target language
const CHARS_PER_SYLLABLE = {
  zho: 1.0,
  jpn: 1.5,
  kor: 1.0,
  tha: 1.5,
  mya: 1.5,
  lao: 1.5,
  khm: 1.5,
  fra: 3.5,
  spa: 3.2,
  deu: 3.0,
  eng: 3.8,
  ita: 3.0,
  por: 3.3,
  nld: 3.0,
  swe: 3.0,
  cym: 2.8,
  DEFAULT: 3.5,
};

/**
 * Extract target language code from course_code (e.g., "fra_for_eng" → "fra")
 */
// A "_vN" variant marks a versioned/shadow rebuild (eng_v5_for_zho; the DB code format puts it before _for_, the
// legacy trailing form is still read): its own DB partition, the base pair's languages, profile and contract.
const baseCourseCode = (c) => String(c || '').replace(/_v\d+(?=_for_)|_v\d+$/, '');

function getTargetLang(courseCode) {
  const match = baseCourseCode(courseCode).match(/^([a-z]{3})(?:_[a-z]{1,5})?_for_/);
  return match ? match[1] : 'DEFAULT';
}

/**
 * Extract known language code from course_code (e.g., "fra_for_eng" → "eng")
 */
function getKnownLang(courseCode) {
  const parts = baseCourseCode(courseCode).split('_for_');
  return parts[1] || 'eng';
}

/**
 * Get language name from course code (target language).
 * Uses language-code-service (CSV) as canonical source.
 * Falls back to DIALECT_NAMES for regional variants (por_br, cym_n, etc.).
 */
function getLanguageName(courseCode) {
  const [targetPart] = baseCourseCode(courseCode).split('_for_');
  // Check dialect variants first (por_br → "Brazilian Portuguese")
  if (DIALECT_NAMES[targetPart]) return DIALECT_NAMES[targetPart];
  // Use the CSV-backed service for standard codes
  const baseLang = targetPart.split('_')[0];
  const name = languageCodeService.getName(baseLang);
  // getName returns uppercase code if not found — fall back to raw code
  return name !== baseLang.toUpperCase() ? name : baseLang;
}

/**
 * Get language family from course code (for Ralph lesson lookup)
 */
function getLangFamily(courseCode) {
  const langCode = courseCode.split('_')[0];
  return LANG_FAMILY_MAP[langCode] || 'other';
}

/**
 * Detect if course uses character-level vocab (Chinese, Japanese, Thai, etc.)
 * Korean is excluded: it uses spaces between words, so word-level validation applies.
 */
function isChinese(courseCode) {
  const parts = courseCode.split('_for_');
  const targetLang = parts[0] || '';
  // Korean (kor) uses spaces between words — treated as space-delimited, not CJK.
  // cmn (Mandarin) is character-based like zho.
  // yue (Cantonese), hak (Hakka), and nan (Taiwanese Hokkien) are all built
  // Han-primary (no spaces between words) — same character-based handling as zho.
  const characterBasedLangs = ['zho', 'cmn', 'yue', 'hak', 'nan', 'jpn', 'tha', 'mya', 'lao', 'khm'];
  return characterBasedLangs.includes(targetLang);
}

/**
 * Get chars-per-syllable ratio for a language
 */
function getCharsPerSyllable(courseCode) {
  const targetLang = getTargetLang(courseCode);
  return CHARS_PER_SYLLABLE[targetLang] || CHARS_PER_SYLLABLE.DEFAULT;
}

/**
 * Get character thresholds for phrase complexity tiers
 */
function getCharThresholds(courseCode) {
  const targetLang = getTargetLang(courseCode);
  const charsPerSyl = CHARS_PER_SYLLABLE[targetLang] || CHARS_PER_SYLLABLE.DEFAULT;

  return {
    SHORT: {
      min: Math.round(SYLLABLE_TIERS.SHORT.min * charsPerSyl),
      max: Math.round(SYLLABLE_TIERS.SHORT.max * charsPerSyl),
    },
    MEDIUM: {
      min: Math.round(SYLLABLE_TIERS.MEDIUM.min * charsPerSyl),
      max: Math.round(SYLLABLE_TIERS.MEDIUM.max * charsPerSyl),
    },
    LONG: {
      min: Math.round(SYLLABLE_TIERS.LONG.min * charsPerSyl),
      max: 999,
    },
  };
}

/**
 * Check if a target text is a particle (should skip in build-up)
 */
function isParticle(target) {
  if (!target) return false;
  return PARTICLES.includes(target.trim());
}

/**
 * Estimate syllable count for a text in the target language.
 * Uses chars-per-syllable ratio as a language-aware proxy.
 */
/**
 * English syllables counted, not estimated (popty-only chain link 1): the chars/3.8 estimate under-counted English
 * targets ("How many people do you know who like watching television" is 17, the estimate said 12), so English LEGOs
 * over the 8-syllable cap got through. Vowel groups per word, silent final -e and non-syllabic -es/-ed dropped,
 * consonant+le kept; every word at least 1; a digit run counts one per digit.
 */
const EN_SYLLABLE_EXCEPTIONS = { business: 2, idea: 3, ideas: 3, area: 3, areas: 3, being: 2, create: 2, created: 3, quiet: 2, science: 2, video: 3, radio: 3, piano: 3, poem: 2, real: 1, really: 2, every: 2, everything: 3, everyone: 3, different: 3, interesting: 3, family: 3, evening: 2, favourite: 3, favorite: 3, chocolate: 2, vegetable: 3, restaurant: 3, comfortable: 3 };
function englishSyllables(text) {
  let n = 0;
  for (const raw of String(text || '').toLowerCase().replace(/[’‘]/g, "'").match(/[a-z']+|\d+/g) || []) {
    if (/^\d+$/.test(raw)) { n += raw.length; continue; }
    let w = raw.replace(/'(s|d|ll|re|ve|m|t)$/, '').replace(/'/g, '');
    if (!w) continue;
    if (EN_SYLLABLE_EXCEPTIONS[w]) { n += EN_SYLLABLE_EXCEPTIONS[w]; continue; }
    if (w.length <= 3) { n += 1; continue; }
    w = w.replace(/([^aeiouy])e(ly|ful|ment|ness|less|thing|times?|where|body|way|day|work|place|room|ward)$/, '$1$2')
    w = w.replace(/(?:[^laeiouy]es|[^tdaeiouy]ed|[^laeiouy]e)$/, (m) => m[0]).replace(/^y/, '');
    const groups = (w.match(/[aeiouy]+/g) || []).length;
    n += Math.max(1, groups);
  }
  return n;
}

// Tamil syllables counted, not estimated (cs #969, Tamil memo): each vowel letter (அ–ஔ) is one, and each consonant
// (க–ஹ) WITHOUT a following pulli (்) is one (bare = inherent a, or carrying a vowel sign). Pulli consonants are codas.
// The chars/3.5 estimate stripped the combining signs and counted about half, so the 8-syllable cap never fired.
function tamilSyllables(text) {
  const s = String(text || '');
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0x0B85 && c <= 0x0B94) n++;
    else if (c >= 0x0B95 && c <= 0x0BB9 && s.charCodeAt(i + 1) !== 0x0BCD) n++;
  }
  return n;
}

function estimateSyllables(text, courseCode) {
  if (!text) return 0;
  const lang = getTargetLang(String(courseCode || ''));
  if (lang === 'eng') return englishSyllables(text);
  if (lang === 'tam') return tamilSyllables(text);
  const charsPerSyl = getCharsPerSyllable(courseCode);
  const cleaned = text.trim().replace(/[^\p{L}\p{N}\s]/gu, '');
  return Math.round(cleaned.length / charsPerSyl);
}

/**
 * Check if a LEGO target exceeds the syllable cap.
 * Returns { ok, syllables, max }
 */
function checkLegoSyllables(legoTarget, courseCode) {
  const syllables = estimateSyllables(legoTarget, courseCode);
  return { ok: syllables <= MAX_LEGO_SYLLABLES, syllables, max: MAX_LEGO_SYLLABLES };
}

/**
 * Get golden seed count from course info
 */
function getGoldenSeedCount(courseInfo) {
  return courseInfo?.quality_rules?.golden_seed_count || 10;
}

module.exports = {
  DIALECT_NAMES,
  LANG_MAP,
  KNOWN_LANG_MAP,
  LANG_FAMILY_MAP,
  PARTICLES,
  PREPOSITIONS,
  SYLLABLE_TIERS,
  CHARS_PER_SYLLABLE,
  getTargetLang,
  getKnownLang,
  baseCourseCode,
  getLanguageName,
  getLangFamily,
  isChinese,
  getCharsPerSyllable,
  getCharThresholds,
  isParticle,
  getGoldenSeedCount,
  MAX_LEGO_SYLLABLES,
  estimateSyllables,
  englishSyllables,
  tamilSyllables,
  checkLegoSyllables,
};
