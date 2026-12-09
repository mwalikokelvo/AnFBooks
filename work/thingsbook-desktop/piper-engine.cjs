'use strict';
// Free read-aloud pipeline, round 1: Piper voice engine (node side).
//
// Piper is the default free offline voice: a small standalone binary
// (rhasspy/piper 2023.11.14-2, MIT-licensed engine, ~21 MB on Windows) that
// turns text into WAV audio on the CPU, with no network, no account and no
// key. Kokoro-82M was considered and rejected: it needs a ~3 GB PyTorch
// install, has no standalone binary the Electron main process can spawn,
// and would triple the install size for a voice that is only somewhat more
// natural. Piper follows the exact pattern the app already uses for its
// Windows speech helper (main.cjs: speechProcess spawns SpeechBridge.exe):
// the main process spawns a binary, feeds it text, and gets WAV back.
//
// Piper is NOT bundled in the repo or the releases: the binary plus one
// voice is ~80 MB, and the released binary also ships espeak-ng libraries.
// The app looks for Piper in the user profile (the same pattern as
// VoicePack) and fails visibly — with install instructions — when it is
// absent. A first-run download is a later step, not this round.
//
// Voice files are .onnx + .onnx.json pairs from rhasspy/piper-voices.
// Default voice: en_US-lessac-medium (clear US English, 22050 Hz).
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PIPER_VERSION = '2023.11.14-2';
const PIPER_RELEASE = 'https://github.com/rhasspy/piper/releases/tag/' + PIPER_VERSION;
const VOICES_PAGE = 'https://huggingface.co/rhasspy/piper-voices';
const DEFAULT_VOICE_ID = 'en_US-lessac-medium';
const DEFAULT_TIMEOUT_MS = 30000;
const MAX_TEXT_CHARS = 4000; // matches the existing speech IPC cap
const MAX_AUDIO_BYTES = 16 * 1024 * 1024; // matches the speech helper cap

const INSTALL_HELP = 'The free Piper voice is not installed yet. Download Piper ' + PIPER_VERSION
  + ' for your computer from ' + PIPER_RELEASE
  + ' and the ' + DEFAULT_VOICE_ID + ' voice files (.onnx and .onnx.json) from ' + VOICES_PAGE
  + ', then put the piper program and the voice files together in the Piper folder.';

// Where the app looks for the Piper program, in order. The wiring step
// passes the real profile folder; tests pass a temporary folder.
function findPiper(searchDirs) {
  const dirs = Array.isArray(searchDirs) ? searchDirs : [];
  for (const dir of dirs) {
    if (typeof dir !== 'string' || !dir) continue;
    for (const name of process.platform === 'win32' ? ['piper.exe'] : ['piper']) {
      const candidate = path.join(dir, name);
      try { if (fs.statSync(candidate).isFile()) return candidate; } catch { /* not here */ }
    }
  }
  return null;
}

// A voice is a .onnx model plus its .onnx.json settings, both named by id.
function findVoiceModel(dir, voiceId) {
  if (typeof dir !== 'string' || !dir || typeof voiceId !== 'string' || !voiceId) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(voiceId)) return null;
  const model = path.join(dir, voiceId + '.onnx');
  const settings = path.join(dir, voiceId + '.onnx.json');
  try {
    if (fs.statSync(model).isFile() && fs.statSync(settings).isFile()) return {model, settings};
  } catch { /* missing */ }
  return null;
}

function isWav(bytes) {
  return !!bytes && bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
}

// Run Piper once for one passage. Returns the WAV bytes. Every failure is a
// plain Error with a message the reader can show; nothing here hangs: the
// timeout kills a stuck Piper and reports it.
function synthesizeWithPiper({piperPath, modelPath, text, timeoutMs} = {}) {
  return new Promise((resolve, reject) => {
    if (typeof piperPath !== 'string' || !piperPath) return reject(new Error(INSTALL_HELP));
    if (typeof modelPath !== 'string' || !modelPath) return reject(new Error(INSTALL_HELP));
    if (typeof text !== 'string' || !text.trim()) return reject(new Error('There is no text to read aloud.'));
    if (text.length > MAX_TEXT_CHARS) return reject(new Error('This passage is too long to read in one go.'));
    const timeout = Math.max(1000, Number(timeoutMs) || DEFAULT_TIMEOUT_MS);
    // statSync throws for a missing file; a missing file is a plain
    // "not installed" answer, not a crash.
    const isFile = p => { try { return fs.statSync(p).isFile(); } catch { return false; } };
    if (!isFile(piperPath)) return reject(new Error(INSTALL_HELP));
    if (!isFile(modelPath)) return reject(new Error('The free voice file is missing. ' + INSTALL_HELP));
    let child;
    try {
      child = spawn(piperPath, ['--model', modelPath, '--output_file', '-'], {windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']});
    } catch (error) {
      return reject(new Error('The free voice could not start. ' + INSTALL_HELP));
    }
    let chunks = [], bytes = 0, done = false, stderr = '';
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      finish(new Error('The free voice took too long on this passage. Try again, or choose another voice.'));
    }, timeout);
    function finish(error, value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    }
    child.stdout.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > MAX_AUDIO_BYTES) { try { child.kill(); } catch {} finish(new Error('The free voice produced too much audio for one passage.')); }
      else chunks.push(chunk);
    });
    child.stderr.on('data', chunk => { if (stderr.length < 500) stderr += chunk.toString('utf8').slice(0, 500 - stderr.length); });
    child.on('error', () => finish(new Error('The free voice could not start. ' + INSTALL_HELP)));
    child.on('close', code => {
      if (code !== 0) {
        const detail = stderr.trim().split('\n').pop() || '';
        return finish(new Error('The free voice could not read this passage.' + (detail ? ' ' + detail : ' Try another voice.')));
      }
      const audio = Buffer.concat(chunks);
      if (!isWav(audio)) return finish(new Error('The free voice produced no audio for this passage. Try again.'));
      finish(null, audio);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(text + '\n');
  });
}

// The scheduler's engine interface, backed by a Piper install:
// {id, displayName, isAvailable(), synthesize(text)}.
function createPiperEngine({piperPath, modelPath, voiceId, timeoutMs} = {}) {
  const id = 'piper:' + (voiceId || DEFAULT_VOICE_ID);
  return Object.freeze({
    id,
    displayName: 'Piper — free offline voice (' + (voiceId || DEFAULT_VOICE_ID) + ')',
    isAvailable() {
      try {
        return !!piperPath && fs.statSync(piperPath).isFile() && !!modelPath && fs.statSync(modelPath).isFile();
      } catch {
        return false;
      }
    },
    synthesize(text) {
      return synthesizeWithPiper({piperPath, modelPath, text, timeoutMs});
    },
  });
}

module.exports = {createPiperEngine, synthesizeWithPiper, findPiper, findVoiceModel, isWav, INSTALL_HELP, PIPER_VERSION, PIPER_RELEASE, VOICES_PAGE, DEFAULT_VOICE_ID, DEFAULT_TIMEOUT_MS, MAX_TEXT_CHARS, MAX_AUDIO_BYTES};
