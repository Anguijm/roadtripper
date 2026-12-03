<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: chore/pre-commit-secret-scan

## Ship rule (written before the work)

Ops made a pre-commit secret scan global on 2026-12-04
(`~/.config/git/hooks/pre-commit`). This repo's own `core.hooksPath`
(`.harness/hooks`) wins over the global one, so the scan never ran here and
the only secret check was CI's gitleaks job, after the push. John chose
(2026-12-04, menu) "Add it". Ship when a commit holding a key pattern is
refused here, a clean commit still goes through, and a machine without the
script (CI) commits as before.

## Done

- `.harness/hooks/pre-commit`: calls the machine's script when it exists and
  is executable, else exits 0. It `exec`s, so the script's exit code is the
  hook's. The script's own tail runs `.git/hooks/pre-commit`, which does not
  exist here, so there is no loop.
- `.harness/scripts/install_hooks.sh` makes it executable with the others.
- `CLAUDE.md` (Hooks) and `.harness/README.md` (the tree) list it.

## Proofs (in a throwaway clone in the scratchpad, never the shared checkout)

A file holding an AWS-style test key pattern, staged and committed:
- with the hook: refused, exit 1, the file named.
- mutation, the hook removed (the old state): the same commit goes through.
- with the hook and HOME pointed at an empty directory (as on CI): goes
  through.
A clean commit with the hook: goes through.

Results (2026-12-04, clone of e9b51a0):
- with the hook: exit 1, "a key or token pattern is in the staged changes
  of: fake-with-hook.txt".
- HOME without the script: exit 0.
- a clean commit: exit 0.
- mutation, the hook moved away: exit 0, so the hook is what refuses it.
  Restored by reset, `cmp` same.
- The commit of this branch itself ran through the hook and passed.

## No critic, no live run

No screen and no server action changes, so gates 3 and 4 do not apply. The
proofs above are the live check: they are real commits run through the hook.

Cost: none. No Routes API call, no paid service.

Weakest part: the hook depends on a script outside the repository, so no test
in the suite can cover it and CI cannot run it; if ops moves or renames the
script, this hook skips silently and the commit goes on unscanned. CI's
gitleaks job is the backstop.
