# Working on EMKit

Read the [README](README.md) and the [memory index](.ai/memory/MEMORY.md) first, then only the records
needed for the task. Check the [survey](docs/scout/README.md) before planning new work.
See [provenance](docs/provenance.md) before updating code from a sibling kit.
The [first lab](.ai/memory/results/2026-12-26-nmr.md) is NMR detective. See the [lab guide](docs/labs.md) for existing routes.

## Physics and tests

- Run `npm test` and `npm run example` from the root with Node 22 or later.
  Keep the tests runnable without sibling checkouts.
- State units, reference frame, orientation, phase and sign conventions wherever they matter. Give the
  valid domain and say how an unsupported input, a singularity and a genuine zero differ.
- Back numerical claims with a derivation or an independent check. Record the reference, tolerances,
  precision and worst cases. Mark untested claims as inferred. State where an approximation stops working.
- Keep physics independent of rendering. Add or update tests when behaviour changes. If there are
  multiple implementations, compare them with the same independent reference values.
- Wolfram tools may be optional checks. Keep the project usable and independently testable without them.
- Reusable physics proofs belong in [physlib_Electromagnetism](https://github.com/TonyXTYan/physlib_Electromagnetism).
  Keep checks of an EMKit algorithm here. A proof over the reals alone gives no floating-point error bound.

## Changes and records

- What EMKit says about itself is in [`kit.json`](kit.json), and in no other place. A new lab gets its title, area, level, tags and
  related labs there. The [README](README.md#working-on-emkit) says how it reaches the page of all kits.
- After initial setup, work on a topic branch such as `codex/<topic>` or `claude/<topic>-<yyyy-mm-dd>`.
  Open a pull request and leave merging to Tony. Keep changes focused and ask before hard-to-reverse choices.
- Write in British English. Put durable user documentation in the README or `docs/`.
- Keep big files off `main`. Pictures, clips and the results of long runs go on the branch `assets-only`, which has a
  root of its own, and `assets-only.lock` names the commit of it that the build takes. The [README](README.md#working-on-emkit)
  has the steps. Put the results of a run there in `<topic>/<run>/`, with a report, checksums and how to reproduce them,
  and link to them from here. The code and the reference values that tests read stay on `main`. Only ever add commits to
  `assets-only`: never merge it into `main` or rewrite it.
- Keep open questions in `.ai/memory/project_<topic>.md`. When requested or accepted, record a decision
  and its reason in `.ai/memory/results/<yyyy-mm-dd>-<topic>.md` with `date` and `status: settled` in
  the front matter. Update the index with one line per file.
- Move superseded decisions to `.ai/memory/deprecated/` with a dated note linking the replacement
  and explaining why. Preserve the history. Keep useful session notes in `.ai/sessions/<yyyy-mm-dd>-<tool>-<topic>/`.
- All records are public. Keep private project names, local paths, credentials and unpublished data
  out of files, commits and pull requests.
