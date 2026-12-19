# Worker benchmark

`npm run benchmark:worker -- 3 2` takes repetitions (1-10) and scale (1-4).
It rebuilds the minified worker and runs each upload in a fresh Node worker thread.
The parent prepares one File per case: the bundled sample, scaled copies with
distinct user IDs and logins, and that same synthetic dataset repeated twice.
Each JSON result includes a SHA-256 digest of the aggregate and four uncached
profile responses (sample IDs 1, 82, 95, 358), excluding progress. Compare
digests on the same runtime and sample across revisions.

`passes` lists scan, optional repeat comparison, then replay including finalization.
`peakMiB` samples absolute V8 used heap at stream reads and pass/result boundaries;
it can miss short spikes. `idleMiB` and `retainedMiB` are post-GC heap before
upload and after upload but before profiles. These include runtime overhead, not
RSS, external File storage or browser UI memory. `ms` and `profileMs` cover worker
handling through posting results, not parent delivery or rendering. `rowsPerSec`
counts uploaded rows, including duplicates. Compare medians and ranges, not single runs.

## Baseline results

On Node 26.8.2 (macOS arm64), three alternating pairs at scale 2 gave these
medians before and after deferring CLI customization summaries (baseline `55ff623`):

| Upload (rows / included) | Sampled peak MiB | Retained MiB | Upload ms | Rows/s |
| --- | ---: | ---: | ---: | ---: |
| Sample (6,415 / 6,415) | 63.82 → 60.86 | 32.02 → 27.39 | 322 → 295 | 19,898 → 21,756 |
| Unique (12,830 / 12,830) | 97.21 → 90.26 | 55.86 → 46.61 | 578 → 562 | 22,192 → 22,830 |
| Repeated (25,660 / 12,830) | 112.05 → 100.65 | 54.54 → 45.28 | 2,285 → 2,287 | 11,232 → 11,222 |

Replay dominated heap; repeat comparison dominated repeated-upload time.
Repeated retained heap ranged from 54.53–56.16 to 45.28–45.29 MiB;
upload times overlapped (2,145–2,353 vs 2,112–2,387 ms). Median profile
latency rose from 1.27 to 1.44 ms across 36 requests per revision.
All response digests matched. Host load affected even unchanged scan times
in separate batches, so treat the timing differences as indicative only.
