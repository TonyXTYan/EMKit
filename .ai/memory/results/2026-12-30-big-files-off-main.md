---
date: 2026-12-30
status: settled
---
Pictures, clips and the results of long runs are kept on the branch `assets-only`, not on `main`, as in the
other kits.

- **Why:** each new version of a picture or a film adds its whole size to the history of `main`.
- **How:** `assets-only.lock` names one commit of the branch and the build takes the pictures of that commit,
  so an old version of the site can still be built.
- **What stays on `main`:** code, and the reference values that tests read.
- The history of `main` was not rewritten, so the old copies are still in it.
