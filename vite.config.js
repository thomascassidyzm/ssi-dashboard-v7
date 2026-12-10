import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { execSync } from 'child_process'
import path from 'path'
import fs from 'fs-extra'
import { createRequire } from 'module'

// Get git commit hash at build time (fallback for Vercel where .git doesn't exist)
let gitCommit = 'unknown'
try {
  gitCommit = execSync('git rev-parse --short=8 HEAD').toString().trim()
} catch (err) {
  // Git not available (e.g., Vercel build), use env var or timestamp
  gitCommit = process.env.VERCEL_GIT_COMMIT_SHA?.substring(0, 8) || `build-${Date.now()}`
}

// THE RECORDER BUILD (job #428, src/views/recordist/sample-gate.js): a content hash of the
// capture and upload code. The booth's off-chain sample gate fires when this changes — a change
// to the recorder itself — and never on an ordinary deploy. Hashing contents rather than asking
// git means it is the same answer on watson-1, on Vercel and in a shallow clone.
// The list of hashed files (and why each is in it) lives in services/voice-engine/sample-gate.cjs.
const recorderBuild = createRequire(import.meta.url)('./services/voice-engine/sample-gate.cjs').computeRecorderBuild(__dirname)

// https://vite.dev/config/
// Vercel preview branches that run against a backend of their own, served from
// a worktree on watson-1 over the tailnet. A branch not listed here (and main,
// always) talks to the machine the switcher picks, exactly as before.
const PREVIEW_BACKENDS = {
  'preview/popty-community-builders': 'https://watson-1.tail4968cb.ts.net:8471',
  // THE STAGING TIER (staging.popty.app serves this branch; Tom, 2026-10-02). Its backend is the
  // staging production-api on 3490, mounted at /staging on the same public funnel (:8443) that
  // popty.app uses, so a phone anywhere can reach it. NB it runs against the LIVE Supabase,
  // shared with production: staging is for reviewing CODE, not for data isolation.
  'deploy/staging': 'https://watson-1.tail4968cb.ts.net:8443/staging',
}

// A preview branch's Vercel build has no env of its own (the project's
// VITE_SUPABASE_* are set for production only), so it falls back to the SAME
// public project URL and anon key popty.app already ships to every browser —
// public by design, gated by RLS, never a secret. Production builds never
// read these: their env is set.
const PREVIEW_PUBLIC_SUPABASE = {
  url: 'https://swfvymspfxmnfhevgdkg.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3ZnZ5bXNwZnhtbmZoZXZnZGtnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQ4NzE2NTIsImV4cCI6MjA4MDQ0NzY1Mn0.dauSoiNYTI6l87Von4mhfmh3x9Dm1EtsmBfGYGJHz1o',
}
const isListedPreview = !!PREVIEW_BACKENDS[process.env.VERCEL_GIT_COMMIT_REF]
if (isListedPreview && !process.env.VITE_SUPABASE_URL) process.env.VITE_SUPABASE_URL = PREVIEW_PUBLIC_SUPABASE.url
if (isListedPreview && !process.env.VITE_SUPABASE_ANON_KEY) process.env.VITE_SUPABASE_ANON_KEY = PREVIEW_PUBLIC_SUPABASE.anonKey

export default defineConfig({
  plugins: [
    vue(),
    // Custom plugin to exclude VFS course data from build
    // Dashboard will fetch course data from GitHub instead
    {
      name: 'exclude-vfs-courses',
      closeBundle() {
        // After build, remove course data but keep manifest
        const vfsPath = path.resolve(__dirname, 'dist/vfs/courses')
        if (fs.existsSync(vfsPath)) {
          const items = fs.readdirSync(vfsPath)
          for (const item of items) {
            const itemPath = path.join(vfsPath, item)
            try {
              // Use lstatSync to handle symlinks (doesn't follow them)
              const stat = fs.lstatSync(itemPath)
              if (stat.isDirectory() || stat.isSymbolicLink()) {
                // Remove course directories and symlinks (spa_for_eng, cmn_for_eng, zho_for_eng, etc.)
                fs.removeSync(itemPath)
                console.log(`✓ Excluded from build: vfs/courses/${item}`)
              }
            } catch (err) {
              // Skip if file doesn't exist or can't be accessed
              console.log(`⚠ Skipped: vfs/courses/${item} (${err.message})`)
            }
          }
        }
      }
    }
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  define: {
    __GIT_COMMIT__: JSON.stringify(gitCommit),
    __RECORDER_BUILD__: JSON.stringify(recorderBuild),
    // A preview branch built on Vercel talks to its OWN backend, never to
    // production (src/services/machineEnvironment.js). Empty everywhere else.
    __POPTY_PREVIEW_API__: JSON.stringify(PREVIEW_BACKENDS[process.env.VERCEL_GIT_COMMIT_REF] || '')
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3470',
        changeOrigin: true,
        secure: false,
        // Add x-forwarded-for so dev-proxied requests are NOT mistaken for
        // same-host service-mesh calls (isLoopbackDirectRequest in
        // production-api). Without it, the course-scope gate silently no-ops
        // for all `npm run dev` traffic and never gets exercised before prod.
        xfwd: true
      }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    // Write a version file for stale-tab detection
    rollupOptions: {
      plugins: [{
        name: 'write-version',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify({ version: gitCommit, built: new Date().toISOString() })
          })
        }
      }]
    }
  },
  publicDir: 'public',
  test: {
    // Guard/door suites mint spend tickets, which exist only inside the audio chain (job #702).
    setupFiles: ['./services/shared/chain-test-setup.cjs'],
    // Real vitest specs only — exclude playwright's e2e/*.spec.js (run via
    // `npx playwright test` against their own per-folder playwright.config.js,
    // not vitest) and stray gitignored worktree/scratch checkouts that
    // duplicate the whole services/ tree and would otherwise be double-collected.
    include: ['**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    exclude: [
      'services/voice-engine/human-enhancement-router.test.cjs',
      'services/shared/enhancement-work-stamp.test.cjs',
      '**/node_modules/**',
      '**/dist/**',
      'e2e/**',
      'scripts/**',
      '.worktrees/**',
      '.claude/worktrees/**',
      // Standalone scripts named *.test.cjs that use node:test/bare assert +
      // process.exit(), not vitest's describe/it — run directly with `node
      // <file>`, not through vitest. Collecting them here just logs
      // "No test suite found" (or a bogus process.exit failure). There is no
      // naming convention that separates these from real *.test.cjs vitest
      // specs living in the same directories (e.g. tools/pod-sync-*.test.cjs
      // IS vitest), so this has to be an explicit file list — regenerate it
      // with:
      //   for f in $(git ls-files '*.test.cjs' '*.test.js' '*.test.mjs'); do
      //     grep -q "from 'vitest'" "$f" || echo "$f"
      //   done
      'ops/watchdog/holmes-availability-sentinel.test.cjs',
      'services/voice-engine/clone-source.test.cjs',
      'services/voice-engine/recordist-clip-variant.test.cjs',
      'services/voice-engine/recordist-latest-takes-gate.test.cjs',
      'services/voice-engine/recordist-queue.test.cjs',
      'services/voice-engine/booth-home.test.cjs',
      'services/voice-engine/booth-home-pod-priority.test.cjs',
      'services/voice-engine/recordist-queue-scene-wire.test.cjs',
      'services/voice-engine/intro-sentence-take.test.cjs',
      'services/voice-engine/booth-queue-cache.test.cjs',
      'services/voice-engine/booth-taken-lines.test.cjs',
      'services/voice-engine/booth-tabs.test.cjs',
      'services/voice-engine/booth-line-edit-router.test.cjs',
      'tools/audio-regen-probe/*.test.cjs',
      'tools/distinctions/*.test.cjs',
      'tools/frame-layer/derive-and-baskets.test.cjs',
      'tools/frame-layer/extract-patterns.test.cjs',
      'tools/frame-layer/v4/apply-gap-fill.test.cjs',
      'tools/frame-layer/v4/gap-fill-course.test.cjs',
      'tools/frame-layer/v4/quality-judge.test.cjs',
      'tools/frame-layer/v4/voice-gap-fill.test.cjs',
      'tools/phrase-lab/score.test.cjs',
      'tools/pod-recast-target-pair.test.cjs',
      'tools/pod-voice-pool-reorder.test.cjs',
      'tools/pods/parse-pod-markdown.test.cjs',
      'tools/pods/splice-sentence-clips.test.cjs',
      'tools/check-intro-mirror.test.cjs',
      'services/shared/content-edit-log.intro-mirror.test.cjs',
      'services/shared/speakability-grid.test.cjs',
      'services/shared/content-edit-log.debut-practice.test.cjs'
    ]
  }
})
