---
id: 03-messy-comparison
title: "Embedded Local Storage Engine Comparison (4 Candidates)"
category: comparison
expect_artifact: true
prompt_instruction: >
  Turn these scattered evaluation notes into a crisp decision-ready comparison of all 4
  storage candidates with metrics, caveats, and a clear recommendation for our local CLI +
  desktop daemon.
---

# Local Storage Engine Spike — Raw Evaluation Notes

We benchmarked four candidates to serve as the local metadata + event store for our CLI and desktop daemon (target workload: 100k–500k records, high-frequency point reads, occasional analytical rollups, single-writer daemon + multi-reader CLI commands, zero external DB server required). The notes below came from four different engineers testing on macOS M3 and Fedora Linux, so the metrics are scattered across paragraphs.

First we tested **SQLite (WAL mode via `bun:sqlite`)**. Honestly it was boring in the best way. Zero extra npm bundle weight because `bun:sqlite` ships inside Bun (0 KB JS overhead, native C binding). Cold open time on a 250k-row database was **1.4 ms**. Indexed point-lookup p95 was **0.18 ms**, and batch insert of 1,000 rows inside a single transaction took **4.2 ms**. Analytical aggregation over 250k rows (group by day + 3 rollups) took **38 ms**. Concurrent CLI readers while the daemon writes worked cleanly in WAL mode with `busy_timeout = 5000`, zero lock errors across 10,000 test invocations. Main caveat: no built-in vector/columnar compression, so the DB file was 64 MB on disk, and syncing to a remote server requires writing our own delta sync or adding Litestream separately.

Next someone pitched **DuckDB Embedded (`@duckdb/node-api`)** because we want fast rollups for the usage dashboard. And indeed, the 250k-row analytical aggregation flew at **6.1 ms** (more than 6× faster than SQLite!), and columnar storage compressed the same dataset to **19 MB** on disk. *However*, the native binary + package install added **44 MB** to the installation footprint (which breaks our lean CLI target), cold open time was **34 ms** (noticeable on snappy CLI subcommands), point-lookup p95 was **2.9 ms**, and single-row/small-batch transactional inserts were **18.5 ms** per 1k rows. Worse, DuckDB's single-process write lock caused flaky `IO Error: Could not set lock on file` failures when a CLI command opened the DB in read-write mode while the background daemon held it open—you have to enforce strict `READ_ONLY` flags on every CLI reader or proxy through the daemon.

Third was **Turso / libSQL local embedded replica (`@libsql/client`)**. We liked the idea of built-in SQLite wire compatibility plus native remote sync down the road. Cold open took **8.7 ms**, indexed point reads came in at **0.41 ms** p95, 1k-row batch insert took **7.9 ms**, and 250k-row aggregation took **46 ms**. Disk size was **67 MB** (similar to SQLite). Package weight was **11.8 MB** (platform native addon). Concurrency behaved like SQLite WAL for local reads, though we hit two sharp edges: first, compiling a single-file binary with `bun build --compile` failed on Linux musl/glibc edge cases because of native `.node` dynamic loading; second, the remote sync story still couples us to Turso's server protocol when our roadmap needs self-hosted Postgres/S3 sync.

Finally we tried **PGlite (`@electric-sql/pglite` — Postgres compiled to WASM)** because everyone knows Postgres SQL and JSONB indexing. Postgres dialect compatibility was awesome—literally zero SQL translation from our cloud schema! Disk usage was **88 MB**, and npm package size was **13.4 MB** (WASM bundle + data snapshot). The performance numbers were tough for a CLI though: cold boot of the WASM Postgres instance took **210 ms** on every CLI invocation (totally unacceptable for a sub-50ms CLI tool), indexed point lookup p95 was **1.35 ms**, 1k-row batch insert took **24.0 ms**, and 250k-row aggregation took **71 ms**. Also PGlite is strictly **single-connection / single-process** on a given data directory—concurrent CLI + daemon access is not supported without building a custom IPC socket server in front of it.

Bottom line from the spike: for our CLI + desktop daemon workload (fast cold start, single-file `bun build --compile`, safe multi-reader CLI alongside a daemon writer, sub-millisecond point reads), **SQLite (WAL via `bun:sqlite`)** is the clear recommendation. DuckDB is worth revisiting only if we ever ship an optional offline analytics plugin over >5M rows, and PGlite is disqualified for CLI startup latency and single-process lock limits. Caveat: benchmarks ran on local NVMe SSDs (ext4 Linux and APFS macOS) without network filesystem (NFS/SMB) locking tests.
