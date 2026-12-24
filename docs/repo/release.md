# Release and update feed

The single source for the release process. The `/release` skill (`.claude/skills/release/SKILL.md`) only runs the first command below.

## Scope and files
- Windows ARM64 only. NSIS is the only bundle target, with `installMode` `currentUser` (`src-tauri/tauri.conf.json`).
- Version files: `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` (the code is in `scripts/version-files.mjs`). `src-tauri/Cargo.lock` and `package-lock.json` follow.
- Line endings: `.gitattributes` (`* text=auto eol=lf`) keeps LF in the repo and in every checkout. Keep it: CRLF checkouts broke Biome.
- Workflows:
  - `.github/workflows/ci.yml`: every pull request and push to `main`, on `windows-11-arm`. Runs the checks in "Checks" below.
  - `.github/workflows/release.yml`: on tags `v*`. Builds the installer and creates a **draft** release.
  - `.github/workflows/release-notes.yml`: on a published release. Copies the release page text into `latest.json`.
- Files produced per release (attached to the draft by `tauri-action`): `LocalGenie_<x.y.z>_arm64-setup.exe`, its `.sig` and `latest.json`.

## Checks (CI and the release run)
In this order, the same commands in `ci.yml` and `release.yml`:
1. `npm run check`
2. `npm run lint`
3. `npm test -- --run`
4. `npm run build:frontend` (Tauri reads `dist/` at compile time, so this runs before cargo)
5. In `src-tauri/`: `cargo clippy --all-targets`, then `cargo test`

## Cut a release (scripted)
`npm run release -- <patch|minor|major|x.y.z>`, add `--dry-run` to only check. The `/release` skill wraps the same script.

The script (`scripts/release.mjs`) stops at the first failure and:
1. Checks the branch is `main`, the tree is clean, and `main` is not behind `origin/main`.
2. Runs `npm run version:bump -- <arg>` (`scripts/bump-version.mjs`): the new version must be semver and greater than the current one.
3. Stops if tag `vX.Y.Z` already exists (the version files are bumped by then; revert them by hand).
4. Runs `cargo check --manifest-path src-tauri/Cargo.toml` and `npm run version:check`.
5. Stages `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/tauri.conf.json`, commits "Release X.Y.Z", pushes.
6. Tags `vX.Y.Z`, pushes the tag. The tag starts the Release workflow.

The script does not run the checks above. Run them first (the `/release` skill does).

## Cut a release (manual)
1. `npm run version:bump -- patch` (or `minor`, `major`, or an exact `x.y.z`).
2. `cargo check` in `src-tauri/` so `Cargo.lock` picks up the new version. Commit the four files: `package.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/tauri.conf.json`.
3. `git tag vX.Y.Z` on that commit, then push the commit and the tag.

## After the draft exists (manual)
1. The Release run checks that the tag matches the version files (`scripts/check-version.mjs <tag>`), runs the checks, builds the installer and creates a draft with the installer, `.sig` and `latest.json`. The draft's notes are a placeholder.
2. Open the draft on GitHub, write the real notes, check it holds the three files.
3. Publish it. Publishing makes it the latest release (the updater reads that) and starts `release-notes.yml`, which copies the notes into `latest.json` a minute or so later. It fails if the notes are empty or still the placeholder.
4. Fallback: `npm run release:notes -- X.Y.Z` (needs the GitHub CLI `gh`) does the same by hand. It also works on a draft.

Drafts are not visible to the updater, so a broken build can be deleted before anyone gets it.

## Updater keys and secrets (never in the repo)
- Key pair from `npx tauri signer generate -w <path>` (Tauri CLI).
- The public key is `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`.
- The private key and its password are GitHub Actions secrets: `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (Settings > Secrets and variables > Actions). `release.yml` fails at its first step if either is missing. Both are set on the repo.
- Keep a backup of the key and password in a password manager or offline. Losing the private key means installed apps can never update again: a new key needs a new public key in a new build, so users reinstall by hand.
- A leaked private key lets someone sign an update for every install: rotate it and ship a manual reinstall.

## Update feed
- Endpoint: `https://github.com/andrew-c0/LocalGenie/releases/latest/download/latest.json` (`plugins.updater.endpoints`). It is the latest **published** release; drafts are not seen.
- `latest.json` holds the version, the notes (what the update dialog shows), the installer URL and the minisign signature from the `.sig` file. The app checks it against the public key.
- The updater offers only a version greater than the installed one.
- The Store build does not read this feed (its channel check stops the update check; see `codebase-map.md`, Distribution channel).
- The feed is read over TLS (native-tls).
- Publishing a draft with placeholder notes or a wrong version is visible at once to every installed app.

## Test an update locally (`scripts/updater-test/`)
The local feed is the test path. Configs are passed with `--config`; no repo file changes. Tested 2026-11-10: 0.1.0 updated to 0.1.1.
1. Build the older version with the test feed and install it: `npm run tauri build -- --debug --bundles nsis --config scripts/updater-test/test-feed.conf.json`. The endpoint (`http://127.0.0.1:8765/latest.json`) is built into the app. Tauri signs with `TAURI_SIGNING_PRIVATE_KEY` and its password variable: set both in the shell first.
2. Build the newer version the same way with `--config scripts/updater-test/newer-version.conf.json` (sets 0.1.1). The installer lands in `src-tauri/target/debug/bundle/nsis/`.
3. Run `node scripts/updater-test/serve-feed.mjs`. It writes `latest.json` for the newest installer in that folder and serves both on `127.0.0.1:8765` (Ctrl+C to stop). The `http://` endpoint is allowed only by the test config (`dangerousInsecureTransportProtocol`).
4. Run the older app, check for updates in Settings > Application & Runtime, install, and confirm it restarts as the newer version.

## Status
- CI passes on `windows-11-arm`.
- Release v0.1.2 was cut with `npm run release -- 0.1.2`, published, and the update from the GitHub feed works (confirmed 2026-11-15).

## Not yet verified
- The Release notes workflow on GitHub: not run yet (the update dialog's notes after a publish are unchecked).
- A fresh install from a workflow-built installer (only the update path is recorded).
- The `/release` skill end to end (the script ran end to end for 0.1.2).

## Gotchas (each one broke a run)
- Actions shells: the Windows runner defaults to PowerShell. A step that reads `$TAG` or other `$VAR` must set `shell: bash`, or PowerShell expands it to empty.
- An ignored file needed by the build breaks CI. `include_str!` reads `src-tauri/src/commands/playground/testdata/sd-cli-sd-turbo.log`; the `.gitignore` exception (`!src-tauri/src/commands/playground/testdata/*.log`) keeps it tracked. An ignored file missing on the runner fails `cargo clippy --all-targets` and the Rust tests.
- A hand-made release with no assets (or a draft that was never filled) makes the feed unreadable for installed apps. Publish only the Release workflow's draft, after it holds the installer, `.sig` and `latest.json`.

## Skipped for now
- Authenticode code signing: SmartScreen warns. The disabled placeholder step is in `release.yml`; when a certificate exists, sign through `bundle.windows.signCommand` so the updater signature covers the signed installer.
- x64 builds, and an automatic changelog (notes are written by hand in the draft).
- The Microsoft Store package is built locally, not by a workflow: see "Microsoft Store package".

## Microsoft Store package
- Build on Windows with `npm run msix:build` (`scripts/build-msix.mjs`). It runs the frontend build, the cargo release build for `aarch64-pc-windows-msvc` (through the Tauri CLI, so the frontend is embedded), and the MSIX packing by `@choochmeque/tauri-windows-bundle`. It needs the Rust target (`rustup target add aarch64-pc-windows-msvc`).
- Identity and manifest: `src-tauri/gen/windows/` (`bundle.config.json`, `AppxManifest.xml.template`, `Assets/`). The Store identity lives there. The version is read from `src-tauri/tauri.conf.json` and written as `X.Y.Z.0`, the four-part form the Store requires.
- Output (gitignored): `src-tauri/target/msix/LocalGenie_<x.y.z>.0_arm64.msix` (the single-arch package the script reports; the tool also writes a `.msixbundle` beside it), and the unpacked layout `src-tauri/target/appx/arm64/` (`AppxManifest.xml`, the exe, `Assets/`). The script prints the path, size and SHA-256.
- Packing uses MakeAppx from the Windows SDK. The script does not install it: if it is missing, the build stops at the packing step.
- Unsigned by default. The Store signs the package on upload; Windows will not install an unsigned `.msix` on a PC. `npm run msix:build -- --sign <pfx>` signs with signtool (Windows SDK) for a certificate kept outside the repo. The password is read from `MSIX_PFX_PASSWORD` only. The certificate subject must equal the package Publisher.
- Local test without a certificate (developer route): turn on Developer Mode (Settings > System > For developers), then in PowerShell run `Add-AppxPackage -Register "<repo>\src-tauri\target\appx\arm64\AppxManifest.xml"`. Start LocalGenie from the Start menu.
- Uninstall: `Get-AppxPackage AndreiCoroeanu.LocalGenie | Remove-AppxPackage`. Uninstall before a rebuild: the build deletes and rewrites the layout folder.
- Partner Center: upload the `.msix` from `src-tauri/target/msix/` (the unsigned one is what the Store expects). The package version must be higher than every earlier submission.
- Not verified yet: the loose-layout registration above (the developer route) on this machine; the startup task in an installed package.
