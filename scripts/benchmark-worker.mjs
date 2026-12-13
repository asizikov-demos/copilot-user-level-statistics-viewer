import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { setImmediate } from 'node:timers/promises';
import { getHeapStatistics } from 'node:v8';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const MiB = 1024 ** 2;
const round = n => Number(n.toFixed(2));

if (isMainThread) {
  const [runs = 3, scale = 2] = process.argv.slice(2).map(Number);
  assert(process.argv.length <= 4 && Number.isInteger(runs) && runs >= 1 && runs <= 10
    && Number.isInteger(scale) && scale >= 1 && scale <= 4, 'Expected [runs 1-10] [scale 1-4]');
  const sample = readFileSync('public/data/sample-report.ndjson');
  const rows = sample.toString().trim().split('\n').map(line => JSON.parse(line));
  const users = new Set(rows.map(row => row.user_id));
  const stride = Math.max(...users) + 1;
  const synthetic = Array.from({ length: scale }, (_, i) => Buffer.from(rows.map(row =>
    JSON.stringify({ ...row, user_id: row.user_id + i * stride, user_login: `${i}-${row.user_login}` })
  ).join('\n') + '\n'));
  console.log({ node: process.version, platform: process.platform, arch: process.arch, runs, scale });
  for (const [name, parts, copies] of [
    ['sample', [sample], 1],
    ['unique', synthetic, 1],
    ['repeated', [...synthetic, ...synthetic], 2],
  ]) {
    const file = new File(parts.flatMap(part => Array.from({ length: Math.ceil(part.length / 65536) },
      (_, i) => part.subarray(i * 65536, (i + 1) * 65536))), `${name}.ndjson`);
    const included = rows.length * (name === 'sample' ? 1 : scale);
    console.log({ name, bytes: file.size, uploaded: included * copies, included, users: users.size * included / rows.length });
    let expected;
    for (let run = 1; run <= runs; run++) {
      const worker = new Worker(new URL(import.meta.url), { workerData: file });
      const hash = createHash('sha256');
      let profiles = 0;
      let aggregate;
      let stats;
      worker.on('message', message => {
        if (message.type === 'parseProgress') return;
        if (message.type === 'stats') {
          stats = message;
          return;
        }
        if (message.type === 'parseAndAggregateResult') aggregate = message;
        if (message.type === 'userDetailsResult' && message.result) profiles++;
        hash.update(JSON.stringify(message, (_, v) => v instanceof Map || v instanceof Set ? [...v] : v));
      });
      const [code] = await once(worker, 'exit');
      assert.equal(code, 0);
      assert.equal(aggregate.recordCount, included);
      assert.equal(aggregate.diagnostics.acceptedCount, included * copies);
      assert.equal(aggregate.integrity.duplicateRecords, included * (copies - 1));
      assert.equal(profiles, 4);
      assert.equal(stats.passes.length, copies + 1);
      const digest = hash.digest('hex');
      expected ??= digest;
      assert.equal(digest, expected);
      console.log(JSON.stringify({ name, run, ...stats, rowsPerSec: Math.round(included * copies * 1000 / stats.ms), digest }));
    }
  }
} else {
  const heap = () => getHeapStatistics().used_heap_size;
  const passes = [];
  let peak = 0;
  let start;
  function sample() {
    peak = Math.max(peak, heap());
  }
  function finishPass() {
    sample();
    passes.push({ ms: round(performance.now() - start), peakMiB: round(peak / MiB) });
  }
  // Observe the actual parser's reads without adding hooks to the shipped bundle.
  const file = {
    name: workerData.name,
    stream() {
      if (start !== undefined) finishPass();
      start = performance.now();
      peak = heap();
      const stream = workerData.stream();
      const reader = stream.getReader();
      return { getReader: () => ({
        read() { sample(); return reader.read(); },
        releaseLock() { reader.releaseLock(); },
      }) };
    },
  };
  globalThis.postMessage = message => {
    if (message.type === 'error') throw new Error(message.error);
    if (message.type === 'parseAndAggregateResult') sample();
    parentPort.postMessage(message);
  };
  await import('../public/workers/metricsWorker.js');
  globalThis.gc();
  const idleMiB = round(heap() / MiB);
  const begin = performance.now();
  await globalThis.onmessage({ data: { type: 'parseAndAggregate', id: 'upload', files: [file] } });
  const ms = round(performance.now() - begin);
  finishPass();
  await setImmediate();
  globalThis.gc();
  const retainedMiB = round(heap() / MiB);
  const profileMs = [];
  for (const userId of [1, 82, 95, 358]) {
    const before = performance.now();
    await globalThis.onmessage({ data: { type: 'computeUserDetails', id: String(userId), userId } });
    profileMs.push(round(performance.now() - before));
  }
  parentPort.postMessage({ type: 'stats', idleMiB, passes, retainedMiB, ms, profileMs });
}
