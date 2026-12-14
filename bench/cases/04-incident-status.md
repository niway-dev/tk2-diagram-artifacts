---
id: 04-incident-status
title: "INC-418: EU Webhook Queue Stall & Mitigation Blast Radius"
category: incident
expect_artifact: true
prompt_instruction: >
  Produce a clear, calm incident & blast-radius status brief for leadership and on-call
  handover: headline impact metrics, what changed/was impacted vs what remained completely
  untouched, remaining open risks, and ordered next steps.
---

# Incident Channel Export — INC-418 (2026-12-14 07:12–09:40 UTC)

Status: **Mitigated (Monitoring)** — Root cause isolated, queue drained to 0, follow-up hardening still open.

Timeline / messy channel dump:
At 07:12 UTC our deploy `rel-2026.12.14.1` rolled out a schema migration adding a composite index on `webhook_deliveries(workspace_id, next_attempt_at)` in the `eu-central-1` Postgres cluster. Because the migration script omitted `CONCURRENTLY`, Postgres acquired an `ACCESS EXCLUSIVE` lock on `webhook_deliveries` for **4 minutes 18 seconds** while indexing 18.4M rows. During that window, **Webhook Dispatcher (EU)** workers piled up waiting on the table lock, exhausting the PgBouncer transaction pool (`pool_size = 60`), which then triggered a retry storm when the lock released at 07:16 UTC.

Between 07:12 and 08:25 UTC (total impact window **73 minutes** until backlog fully cleared at 08:25 UTC; initial mitigation landed at 07:38 UTC when we killed the runaway retry workers and raised concurrency caps gradually):
- **Affected webhooks:** 41,280 outbound webhook deliveries in `eu-central-1` were delayed (median delay 14 min, p99 delay 58 min). **Zero events were lost** — all 41,280 eventually delivered with HTTP `2xx` or moved properly to customer DLQs for endpoints already returning `410 Gone`.
- **Affected workspaces:** 128 EU workspaces (out of 1,840 total workspaces globally, ~6.9%) experienced delayed third-party Slack/Linear/Zapier notifications.
- **API error spike:** The `/v1/webhooks/test` synchronous test endpoint returned `503 Service Unavailable` for **2.4%** of EU requests between 07:12 and 07:34 UTC (312 failed test clicks).

Crucially, here is **what changed / was touched during mitigation**:
1. `eu-central-1` `webhook_deliveries` table — index `idx_wd_ws_next_attempt` finished building; table is healthy and query plan latency actually improved from 190ms to 4ms.
2. `Webhook Dispatcher (EU)` — scaled temporarily from 6 to 16 pods to drain backlog, then scaled back to 8 pods with a new jittered rate-limiter flag `WEBHOOK_MAX_DRAIN_RPS=400`.
3. `PgBouncer (EU-webhooks)` — isolated into its own dedicated pool (`pool_size = 40`) separated from the general read API pool as an emergency hotfix at 07:31 UTC.
4. `Migration CI Runner` — emergency patch merged (`#942`) blocking `CREATE INDEX` without `CONCURRENTLY` on tables over 1M rows.

And here is **what stayed completely untouched (zero impact)**:
- Core Sync API & Document writes (EU & US) — 100% uptime, p95 latency unchanged at 24ms (outbox inserts buffered cleanly).
- `us-east-1` Webhook Dispatcher & US Postgres cluster — deployment was halted in EU canary before US rollout.
- Auth / SSO & Session Service — untouched, zero elevated errors.
- Billing & Stripe Invoicing Pipeline — completely separate database and queue.
- Attachment Storage (S3/R2) & Public Web App — zero impact.

**Open Risks (still unresolved before closing INC-418):**
- **PgBouncer hotfix drift:** The dedicated EU PgBouncer pool was applied live via Terraform target override and has not yet been codified in the `us-east-1` Terraform module; US still shares the general pool.
- **Duplicate delivery risk on flaky receivers:** 11 customer endpoints timed out right as we restarted dispatcher pods at 07:38 UTC, so those 11 workspaces may have received 1–2 duplicate webhook events (with the same `X-Delivery-ID` idempotency header). Support needs a short notice ready if anyone asks.
- **Unmigrated US index:** `us-east-1` still needs the same `webhook_deliveries` index, this time safely using `CREATE INDEX CONCURRENTLY`.

**Ordered Next Steps:**
1. **Codify PgBouncer pool isolation in Terraform** (Owner: Infra / Elena, ETA: Today 14:00 UTC) and roll out to `us-east-1`.
2. **Apply `CREATE INDEX CONCURRENTLY` in `us-east-1`** during low-traffic window (Owner: DB / Marco, ETA: Today 18:00 UTC) with lock-timeout guard `SET lock_timeout = '2s'`.
3. **Send proactive status note to the 128 EU workspaces** (and mention `X-Delivery-ID` deduplication for the 11 timed-out receivers) (Owner: Support / Dani, ETA: Today 12:30 UTC).
4. **Publish blameless postmortem & lock-timeout lint rule** for all future migrations (Owner: On-call / Sam, ETA: Wednesday).
