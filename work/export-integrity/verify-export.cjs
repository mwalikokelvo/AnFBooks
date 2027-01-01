#!/usr/bin/env node
'use strict';
/* Export-integrity verifier: compare a current export with an incoming one
 * before import overwrites anything. Reports per-collection counts, content
 * hashes, and added/removed/changed ids. Exits non-zero when records would
 * be lost, unless --allow-loss is given explicitly. Read-only: never writes. */
const fs = require('fs');
const crypto = require('crypto');

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, stable(value[k])]));
  }
  return value;
}
function hash(value) {
  return crypto.createHash('sha256').update(JSON.stringify(stable(value))).digest('hex').slice(0, 16);
}

function collections(data) {
  const found = {};
  const walk = (node, path) => {
    if (Array.isArray(node)) {
      // Object collections keyed by id; primitive arrays counted by value so
      // losing tags/values is never invisible.
      if (node.length) found[path] = node.map((x) => (x && typeof x === 'object' ? x : { id: String(x) }));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) walk(value, path ? `${path}.${key}` : key);
    }
  };
  walk(data, '');
  return found;
}

function idOf(item, index) {
  return String(item.id ?? item.title ?? item.name ?? `#${index}`);
}

function compare(before, after) {
  const a = collections(before);
  const b = collections(after);
  const names = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const report = { collections: {}, lost: 0, added: 0, changed: 0 };
  for (const name of names) {
    const index = (items) => {
      const map = new Map();
      items.forEach((x, i) => {
        const base = idOf(x, i);
        // Duplicate ids must not collapse: suffix repeats so counts and
        // loss stay truthful.
        let id = base; let n = 2;
        while (map.has(id)) id = `${base}#dup${n++}`;
        map.set(id, x);
      });
      return map;
    };
    const aItems = index(a[name] || []);
    const bItems = index(b[name] || []);
    const removed = [...aItems.keys()].filter((id) => !bItems.has(id));
    const added = [...bItems.keys()].filter((id) => !aItems.has(id));
    const changed = [...aItems.keys()].filter(
      (id) => bItems.has(id) && hash(aItems.get(id)) !== hash(bItems.get(id))
    );
    report.collections[name] = {
      before: aItems.size, after: bItems.size,
      beforeHash: hash(a[name] || []), afterHash: hash(b[name] || []),
      removed, added, changed,
    };
    report.lost += removed.length;
    report.added += added.length;
    report.changed += changed.length;
  }
  return report;
}

function main(argv) {
  const allowLoss = argv.includes('--allow-loss');
  const files = argv.filter((a) => !a.startsWith('--'));
  if (files.length !== 2) {
    console.error('usage: verify-export.cjs <current-export.json> <incoming-export.json> [--allow-loss]');
    return 2;
  }
  let before, after;
  try {
    before = JSON.parse(fs.readFileSync(files[0], 'utf8'));
    after = JSON.parse(fs.readFileSync(files[1], 'utf8'));
  } catch (err) {
    console.error(`error: cannot read export JSON: ${err.message}`);
    return 2;
  }
  const report = compare(before, after);
  for (const [name, c] of Object.entries(report.collections)) {
    console.log(`${name}: ${c.before} -> ${c.after} (hash ${c.beforeHash} -> ${c.afterHash})`);
    if (c.removed.length) console.log(`  removed: ${c.removed.join(', ')}`);
    if (c.added.length) console.log(`  added: ${c.added.join(', ')}`);
    if (c.changed.length) console.log(`  changed: ${c.changed.join(', ')}`);
  }
  console.log(`total: ${report.lost} lost, ${report.added} added, ${report.changed} changed`);
  if (report.lost > 0 && !allowLoss) {
    console.error('refusing: import would lose records; re-run with --allow-loss only if that is intended');
    return 1;
  }
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { compare, collections, hash };
