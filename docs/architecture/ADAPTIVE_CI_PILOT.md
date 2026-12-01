# Adaptive CI pilot usage

The existing full CI remains unchanged. The pilot is not a merge gate.

- Draft frontend-only PRs: scope classification and Fast Frontend Pilot.
- Manual dispatch with integration=true: fast checks followed by browser smoke tests on the selected ref.
- CI optimization branch pushes: exercise fast checks even though CI changes classify as full.
- Other changes: existing full CI remains authoritative.

Integration uses the existing Playwright configuration, zero retries, two workers, and failure evidence. No API E2E or database policy is changed. Backend integration remains full until a safe independent scope is validated.

GitHub manual dispatch requires the workflow to exist on the default branch; before integration, validate via a temporary branch push trigger or a controlled PR event. Do not interpret a skipped pilot as full validation.
