<!-- WARNING: .harness/hooks/pre-push greps this file for the current branch
     name and for lines beginning 'Cost:' and 'Weakest part:'. Renaming or
     removing those labels turns the pre-push gate into a no-op. -->

# Active plan — roadtripper

Branch: fix/build-tsconfig-2026-12-24

## Ship rule

Follow-up to #200, whose App Hosting build failed: Next 16.4 type-checks test
files, and one test imports next.config, which the host rewrites. The build now
uses tsconfig.build.json (no tests). Proof: a local copy of the host's config
rewrite fails before this change and passes after it.

Security upgrade of packages only (John's tap, 2026-12-24): Next.js 16.2.2 to
16.4.5, sharp 0.34.5 to 0.35.6, and the other production packages with known
flaws rated 7.0 or higher. No application code changes, so there is no
mutation proof to run. Ships when lint, type-check, the 1050 tests and the
production build match the results from before the upgrade, and the live site
loads in a real browser afterward.

Undo: revert the merge commit; App Hosting then deploys the old versions.

Cost: none. The council job is skipped by the PR title.

Weakest part: no test calls a server action, so a change in how Next.js 16.4
handles one would only show on the live site. eslint-plugin-react-hooks is held
at 7.0.1 because 7.1.1 reports 26 new errors in existing code. Two development-only
uuid findings (7.5) remain.
