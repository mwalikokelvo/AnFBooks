'use strict';
// Free read-aloud pipeline, round 1: file store for the narration audio cache.
//
// Implements the store interface ThingsReadAloudCache needs (get/put/delete/
// keys) on disk. One WAV file per cache entry, inside the given directory,
// sharded two levels deep by the key hash so no folder holds thousands of
// files. File names are the cache key URL-encoded (with '*' escaped too, so
// the name is valid on Windows); the encoding is reversible, so listing the
// folder gives the keys back and a key can never escape the cache directory.
// Writes are atomic (temporary file, then rename) so a crash mid-write
// never leaves a half-written entry; a half-written temporary file is
// ignored on listing.
//
// The Electron main process will point this at a folder inside the app
// profile (the same pattern as VoicePack); the wiring step decides the
// folder. Nothing here is loaded by the reader yet.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function fileNameFor(key) {
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  // encodeURIComponent leaves '*' alone and '*' is forbidden on Windows;
  // escaping it as %2A keeps the name reversible via decodeURIComponent.
  const safe = encodeURIComponent(key).replace(/\*/g, '%2A');
  return {shard: hash.slice(0, 2), file: safe + '.wav'};
}

function isWav(bytes) {
  return !!bytes && bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
}

function createFileStore(dir) {
  if (typeof dir !== 'string' || !dir) throw new Error('The narration audio cache needs a folder.');
  const root = path.resolve(dir);
  const locate = key => {
    const {shard, file} = fileNameFor(key);
    return path.join(root, shard, file);
  };
  const listFiles = () => {
    const found = [];
    let shards = [];
    try { shards = fs.readdirSync(root, {withFileTypes: true}).filter(d => d.isDirectory()).map(d => d.name); } catch { return found; }
    for (const shard of shards) {
      let names = [];
      try { names = fs.readdirSync(path.join(root, shard)); } catch { continue; }
      for (const name of names) {
        if (!name.endsWith('.wav')) continue; // temporary files are ignored
        found.push(path.join(root, shard, name));
      }
    }
    return found;
  };
  return Object.freeze({
    dir: root,
    async get(key) {
      let bytes;
      try { bytes = await fs.promises.readFile(locate(key)); } catch { return null; }
      return isWav(bytes) ? bytes : null;
    },
    async put(key, audio) {
      if (!Buffer.isBuffer(audio)) audio = Buffer.from(audio);
      if (!isWav(audio)) throw new Error('Only sound files can be kept in the narration audio cache.');
      const target = locate(key);
      await fs.promises.mkdir(path.dirname(target), {recursive: true});
      const tmp = target + '.' + crypto.randomUUID() + '.tmp';
      await fs.promises.writeFile(tmp, audio);
      await fs.promises.rename(tmp, target);
    },
    async delete(key) {
      try { await fs.promises.unlink(locate(key)); } catch { /* already gone */ }
    },
    async keys() {
      const entries = [];
      for (const file of listFiles()) {
        let key;
        try { key = decodeURIComponent(path.basename(file, '.wav')); } catch { continue; }
        let stat;
        try { stat = await fs.promises.stat(file); } catch { continue; }
        entries.push({key, bytes: stat.size, mtimeMs: stat.mtimeMs});
      }
      return entries;
    },
  });
}

module.exports = {createFileStore, fileNameFor, isWav};
