'use strict';
const { execFile } = require('child_process');
const { promisify } = require('util');
const { measureEndEnergy, END_ENERGY } = require('../audio-intelligence/tiers/tier2-edge-shape.cjs');
const run = promisify(execFile);
async function measureFile(file) {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-threads', '1', '-i', file, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'],
    { encoding: 'buffer', timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
  const samples = new Int16Array(stdout.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = stdout.readInt16LE(i * 2);
  return measureEndEnergy(samples);
}
module.exports = { measureFile, END_ENERGY };
