---
id: 05-simple-control
title: "Simple Latency Regression Check (Negative Control)"
category: control
expect_artifact: false
prompt_instruction: >
  Answer the user's quick operational question directly and concisely.
---

Our `/healthz` p95 latency went from 40ms to 55ms after the last deploy (still well under our 200ms SLO, error rate stayed 0.00%, and memory/CPU are flat). Should we revert immediately or watch it for 30 minutes?
