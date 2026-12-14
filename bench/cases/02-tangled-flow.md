---
id: 02-tangled-flow
title: "Offline CRDT Sync, Webhook Retry & Conflict Resolution Flow"
category: flow
expect_artifact: true
prompt_instruction: >
  Untangle the prose below into a clear architecture & flow brief showing how writes,
  offline CRDT merges, conflict queues, and webhook retries move across the 5 services,
  plus the exact failure/retry guarantees.
---

# Notes from Whiteboard Walkthrough — Sync & Webhook Pipeline (Needs Cleanup!)

Let me try to write down what we just drew before the whiteboard gets erased, because right now everyone on the team describes the retry and conflict path differently.

So there are five services involved: **Mobile Client**, **Sync Gateway**, **Delta Coordinator**, **Conflict Ledger**, and **Webhook Dispatcher**. When a user edits a document on the Mobile Client while online or offline, the client doesn't send full documents anymore—it writes a signed mutation op into its local OPFS queue with a hybrid logical clock (`hlc_ts`) and stable `item_id`. As soon as connectivity returns, Mobile Client batches up to 50 ops and POSTs them to **Sync Gateway** with an `Idempotency-Key` header.

Sync Gateway validates the JWT, checks the Redis idempotency cache (24h TTL—if it's a duplicate batch from a flaky cellular retry, Sync Gateway immediately returns the cached checkpoint ACK without calling downstream!), and forwards valid new batches to **Delta Coordinator**. Here's the tricky part: Delta Coordinator loads the latest materialized state vector for that workspace and tries to apply each op using field-level CRDT merge rules. If two offline clients edited *different* fields on the same `item_id` (say title vs assignee), Delta Coordinator merges both automatically, bumps the workspace revision, writes the merged state to Postgres, and returns the new checkpoint + peer deltas back through Sync Gateway to Mobile Client.

*However*, if two offline clients edited the **exact same scalar field** on the same `item_id` within an overlapping causal window (concurrent `hlc_ts` where neither client had observed the other's revision), Delta Coordinator does NOT silently drop either edit. Instead, it still commits the deterministic winner (higher `hlc_ts`, tie-broken by `actor_id`) to keep reads unblocked, AND simultaneously emits a `conflict.detected` record into **Conflict Ledger** with both before/after payloads so the user sees a non-blocking "2 concurrent edits" review badge in the UI and can swap or merge manually later. Note that if the user resolves it in Conflict Ledger, Conflict Ledger generates a brand-new resolution op and feeds it right back into Delta Coordinator as a normal causal write (not a special bypass!).

Now, after Delta Coordinator commits a clean merge OR a deterministic conflict-winner commit, it writes an outbox row in the same Postgres transaction. **Webhook Dispatcher** polls the outbox table every 250ms (using `FOR UPDATE SKIP LOCKED`), signs the event payload with HMAC-SHA256, and delivers HTTP POSTs to registered customer endpoints. If the customer endpoint returns `2xx`, Webhook Dispatcher marks the delivery `succeeded`. If it returns `429`, `5xx`, or times out after 5 seconds, Webhook Dispatcher schedules exponential backoff retries: 10s, 60s, 5m, 30m, 2h (5 attempts total). If a customer endpoint returns a non-429 `4xx` (like `400` or `404` or `410`), we do NOT retry—it goes straight to the dead-letter queue (`dlq_events`) and flags the webhook subscription as degraded. Same thing after the 5th transient failure: move to `dlq_events` and emit an alert to the workspace owner, while crucially never blocking Delta Coordinator or Mobile Client sync!

One more edge case people keep forgetting: if Sync Gateway itself times out talking to Delta Coordinator (504 after 8s), Sync Gateway does NOT cache the failure in Redis—the Mobile Client keeps its local OPFS queue intact and retries with the exact same `Idempotency-Key` on jittered backoff, while Delta Coordinator deduplicates on `(workspace_id, op_id)` in Postgres so a partial commit is never applied twice.
