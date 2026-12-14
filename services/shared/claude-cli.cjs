/**
 * Claude CLI wrapper — calls `claude --print` through the Max Plan subscription.
 *
 * NEVER use @anthropic-ai/sdk directly — it bills per-token via the API.
 * This module routes all LLM calls through the CLI which is covered by
 * the Max Plan subscription ($200/month, unlimited usage).
 *
 * Usage:
 *   const { claudeChat } = require('./claude-cli.cjs')
 *   const response = await claudeChat('Fix this JSON', { model: 'haiku' })
 */

const { execFile } = require('child_process')
const { logSpend, usageNumbers } = require('./claude-usage.cjs')
const { claudeSpawnEnv } = require('./claude-config.cjs')

// The CLI's own words when an account's allowance is spent (4 Nov: "You've hit your weekly limit · resets …").
const SPENT_RE = /hit your (weekly |usage )?limit/i

// FAMILY NAMES ONLY (Tom, 2026-09-28, r-2026-09-28-models-are-named-by-family-only; job #654).
// The pin this replaced existed because a stale CLI (2.0.8, 2026-07) resolved 'haiku' to a
// retired model. watson-1 now keeps Claude Code current every 6h (command-surface
// ops/claude-cli-update.js), so the alias IS the latest and a pinned id is what rots.
// CLAUDE_HAIKU_MODEL stays as a rollback lever only.
const HAIKU_MODEL = process.env.CLAUDE_HAIKU_MODEL || 'haiku'

// The id a family resolves to on this box, for PROVENANCE stamps (who approved/wrote a row).
// Read from the catalogue cache the command surface writes per installed CLI version
// (~/.cache/cs-model-catalog/<ver>.json, from the binary's own latest_per_family table), so
// Popty never keeps its own table. Falls back to the family alias rather than inventing an id.
function latestModelId(family) {
  const fs = require('fs'), path = require('path'), os = require('os')
  try {
    const ver = path.basename(fs.realpathSync(path.join(os.homedir(), '.local', 'bin', 'claude')))
    const cat = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.cache', 'cs-model-catalog', `${ver}.json`), 'utf8'))
    return cat[String(family).replace(/\[.*$/, '')] || family
  } catch { return family }
}

/**
 * Call Claude via CLI and return the text response.
 *
 * @param {string} prompt - The user message
 * @param {object} [options]
 * @param {string} [options.model=HAIKU_MODEL] - Model: HAIKU_MODEL, 'sonnet', 'opus', or an explicit model id
 * @param {string} [options.system] - System prompt
 * @param {number} [options.timeout=120000] - Timeout in ms
 * @param {boolean} [options.overspill] - ONE-OFF calls only: may bill an overspill account once every SSi
 *   account is spent (claude-config.cjs OVERSPILL_DIR). Never set it on a bulk path.
 * @param {number} [options.thinkingTokens] - Override MAX_THINKING_TOKENS. Leave
 *   unset for the default 0 (no extended thinking), which is right for the
 *   deterministic tasks this wrapper was built for. Set it for genuinely
 *   generative work — course phrase authoring, where the 15x latency tax buys
 *   quality rather than nothing.
 * @returns {Promise<string>} The response text
 */
function claudeChat(prompt, options = {}) {
  // FAILOVER ON A SPENT ACCOUNT (#412·AD): an account that answers "weekly limit" is excluded and the next one
  // tried — on 4 Nov 1,887 calls kept retrying claude@ after it hit 100% while kai-gmail had a third of its week
  // left. Up to three accounts: the SSi pair, then (options.overspill only) one overspill account.
  const tried = []
  const attempt = () => claudeChatOnce(prompt, options, tried).catch((err) => {
    if (!err || !err.spentAccount || options._noFailover || tried.includes(err.spentAccount) || tried.length >= (options.overspill ? 2 : 1)) throw err
    tried.push(err.spentAccount)
    return attempt()
  })
  return attempt()
}

function claudeChatOnce(prompt, options, exclude) {
  const { model = HAIKU_MODEL, system, timeout = 120000, thinkingTokens, agentic = false } = options

  return new Promise((resolve, reject) => {
    // JSON result so every call logs its account and tokens (cs #169·AV); the text returned is unchanged.
    const args = ['--print', '--output-format', 'json', '--model', model]
    // LEAN BY DEFAULT (cs #749, Tom 2026-12-08: "No wonder we're spanking through so many tokens"). Every call
    // here is text in, text out, yet each one carried the whole Claude Code harness: tool definitions, the coding
    // system prompt, the prod checkout's CLAUDE.md, and a transcript written to /var (2.3 GB a day). Measured
    // that day on haiku with "Say OK.": 27,700 input tokens as spawned before, 580 lean — and Popty made ~8,300
    // of these calls a day (phrase generation on Opus, gender expansion on Sonnet), about 225M tokens/day of
    // harness. Tools off also stops the odd Opus phrase session wandering the prod checkout with Bash.
    // A caller that genuinely needs tools or the coding prompt passes `agentic: true` and gets the old spawn.
    if (!agentic) {
      args.push('--tools', '', '--no-session-persistence', '--strict-mcp-config', '--disable-slash-commands')
    }
    if (system) {
      // '--system' is NOT a flag this CLI has ever accepted — it exits 1 with
      // "unknown option '--system'". Any caller passing `system` was silently
      // broken until 2026-08-27, when the phrase lab became the first caller to
      // use it. The real flag is --system-prompt.
      args.push('--system-prompt', system)
    } else if (!agentic) {
      // Replaces the ~3k-token coding-agent prompt, which says nothing these tasks need; the task lives in `prompt`.
      args.push('--system-prompt', 'Follow the instructions in the user message exactly. Reply with only the output they ask for.')
    }

    // claudeEnv() pins the claude@ account config dir, injects the machine's
    // OAuth token where one exists, and strips ANTHROPIC_API_KEY/CLAUDECODE
    // so the CLI bills the Max Plan login and nested calls work
    // (see claude-config.cjs).
    const { env, email } = claudeSpawnEnv(process.env, { exclude, overspill: !!options.overspill })
    // MAX_THINKING_TOKENS=0 disables extended thinking. Without it, the
    // global effortLevel:high setting flows into every headless `claude
    // --print` call, so a simple translation-flex spends ~11K hidden
    // thinking tokens (~90s/call) before a ~450-token answer — a 15×
    // tax for zero quality gain on these deterministic tasks. With it:
    // ~8s/call, identical output. (Measured 2026-06-08: 122s → 8s.)
    env.MAX_THINKING_TOKENS = thinkingTokens === undefined ? '0' : String(thinkingTokens)

    const child = execFile('claude', args, {
      // A neutral cwd, so the CLI does not auto-load the checkout's CLAUDE.md into every call (lean only).
      ...(agentic ? {} : { cwd: require('os').tmpdir() }),
      timeout,
      maxBuffer: 10 * 1024 * 1024, // 10MB
      env
    }, (error, stdout, stderr) => {
      if (error) {
        // Surface the actual failure shape — execFile's error.message is
        // just 'Command failed: ...' which hides everything useful. We
        // need stderr (CLI error text), exit code, signal, and the first
        // chunk of stdout (CLI may print partial JSON before dying) to
        // diagnose whether it's a timeout, a parse error, a rate-limit
        // response, or something else.
        const parts = [`claude --print --model ${model} failed (code=${error.code}, signal=${error.signal || 'none'}, killed=${!!error.killed})`]
        const stderrTrim = (stderr || '').trim()
        if (stderrTrim) parts.push(`stderr: ${stderrTrim.slice(0, 800)}`)
        const stdoutTrim = (stdout || '').trim()
        if (stdoutTrim) parts.push(`stdout-head: ${stdoutTrim.slice(0, 400)}`)
        const err = new Error(parts.join(' | '))
        if (SPENT_RE.test(`${stdoutTrim}\n${stderrTrim}`)) err.spentAccount = email
        console.error(`[claude-cli] ${err.message}${err.spentAccount ? ` [account ${email} spent]` : ''}`)
        reject(err)
        return
      }
      const raw = stdout.trim()
      let j = null
      try { j = JSON.parse(raw) } catch {}
      if (!j || typeof j.result !== 'string') {
        logSpend({ kind: 'cli', label: model, account: email, tokens: null, note: 'no JSON result' })
        resolve(raw)
        return
      }
      logSpend({ kind: 'cli', label: model, account: email, tokens: usageNumbers(j.usage) })
      if (j.is_error) {
        const err = new Error(`claude --print --model ${model} returned an error: ${j.result.slice(0, 400)}`)
        if (SPENT_RE.test(j.result)) err.spentAccount = email
        console.error(`[claude-cli] ${err.message}${err.spentAccount ? ` [account ${email} spent]` : ''}`)
        reject(err)
        return
      }
      resolve(j.result.trim())
    })

    // Send prompt via stdin
    child.stdin.write(prompt)
    child.stdin.end()
  })
}

// THE MODEL THAT ACTUALLY ANSWERED (#675, Astra #664 finding 3). A provenance stamp is a claim
// about the past, so it is read from the run, never predicted from a catalogue: `claude --print
// --output-format json` returns `modelUsage`, keyed by every model id that served the call. The
// primary is the one that wrote the most output (a CLI may use a small model for housekeeping).
// Returns { text, model, models, isError } — model is null when the output carries no usage
// (non-JSON, or an error before any model ran), and the caller must then say so, not guess.
function parseCliJson(raw) {
  let j = null
  try { j = JSON.parse(String(raw).trim()) } catch { /* not JSON — CLI error text */ }
  if (!j || typeof j !== 'object') return { text: String(raw || ''), model: null, models: [], isError: true }
  const usage = j.modelUsage && typeof j.modelUsage === 'object' ? j.modelUsage : {}
  const models = Object.keys(usage).sort((a, b) => (usage[b].outputTokens || 0) - (usage[a].outputTokens || 0))
  return { text: typeof j.result === 'string' ? j.result : '', model: models[0] || null, models, isError: !!j.is_error }
}

module.exports = { claudeChat, HAIKU_MODEL, latestModelId, parseCliJson }
