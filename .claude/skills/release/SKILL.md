---
name: release
description: Cuts a LocalGenie release - bump the version, commit, push, tag and push the tag so the Release workflow builds a draft. Use only when the user types /release (or asks to cut or publish a new version).
disable-model-invocation: true
---
# Cut a release

The process is in `docs/repo/release.md`. Arguments: `patch`, `minor`, `major` or an exact `x.y.z` (ask which if none was given; suggest `patch`). Never run this on your own initiative: it pushes a commit and a tag.

1. **Dry run.** `node scripts/release.mjs <arg> --dry-run` checks the branch is `main`, the tree is clean and `main` is not behind origin. If the tree has uncommitted work, stop and suggest `/ship-main` first.
2. **Verify.** The CI checks, in this order, from the repo root: `npm run check`, `npm run lint`, `npm test -- --run`, `npm run build:frontend`; then in `src-tauri/`: `cargo clippy --all-targets`, `cargo test`. Stop on a failure and show it.
3. **Confirm.** Say the new version and tag in one line (current version from the dry run) and wait for a yes, unless the user's message already named the exact version.
4. **Release.** `node scripts/release.mjs <arg>`. It bumps the version files, refreshes `Cargo.lock`, commits "Release X.Y.Z", pushes, tags `vX.Y.Z` and pushes the tag. Do not amend its commit.
5. **Report.** The tag, then the manual steps from `docs/repo/release.md` ("After the draft exists"): follow the Release run, write the draft's notes, check it holds the installer, `.sig` and `latest.json`, then publish.
