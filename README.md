# FetchSandbox Release Gate

Run your application tests or fs-grade checks and attach the resulting proof receipt to a pull request. Start with the advisory default. Switch `fail-on-error` to `true` after checking that the gate detects the intended regressions.

Run this action on trusted same-repository `pull_request` events. The action rejects fork PRs and `pull_request_target`. Set `pull-requests: write` only when enabling comments. Use one workflow concurrency group per PR to serialize comment updates. The caller owns dependency setup, the test database, and the test fixtures. Keep production credentials and data out of the verification environment.

The action requires the Phase 1 backend and npm CLI v0.5.0. Use synthetic data. The linked receipt is readable without signing in and identifies the invariant results as runner-reported.
