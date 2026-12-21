// Usage: node scripts/build-msix.mjs [--sign <pfx>]
// Builds the Windows ARM64 MSIX for the Microsoft Store. See docs/repo/release.md ("Microsoft Store package").
//
// Steps: frontend build, then `tauri:windows:build` (cargo release build for aarch64-pc-windows-msvc
// through the Tauri CLI, then the msixbundle-cli packer). Output: src-tauri/target/msix/ (gitignored).
//
// Without --sign the package is unsigned. The Store signs it on upload, but Windows will not install
// an unsigned package on this PC.
// --sign <pfx>: signs with signtool. The pfx must live outside the repo. The password is read from the
// MSIX_PFX_PASSWORD environment variable only (never a flag, never a file).
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, basename, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TARGET = "aarch64-pc-windows-msvc";
const TIMESTAMP_URL = "http://timestamp.digicert.com";
// Must match src-tauri/gen/windows/bundle.config.json (Store Product identity).
const EXPECTED_IDENTITY = {
  name: "AndreiCoroeanu.LocalGenie",
  publisher: "CN=0841D0F1-06E1-41BB-8B58-5A7AB471D906",
};

function fail(message) {
  console.error(`\nbuild-msix: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = { pfx: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--sign") {
      const value = argv[++i];
      if (!value) fail("--sign needs the path to a .pfx file");
      out.pfx = resolve(value);
    } else {
      fail(`unknown argument "${argv[i]}". Usage: node scripts/build-msix.mjs [--sign <pfx>]`);
    }
  }
  return out;
}

// Runs a fixed command line through the shell (npm, rustup). Exits on failure.
function run(command, label) {
  console.log(`\n== ${label}`);
  const result = spawnSync(command, { cwd: ROOT, shell: true, stdio: "inherit" });
  if (result.error || result.status !== 0) {
    fail(`${label} failed (exit ${result.status ?? "none"}). See the first error above.`);
  }
}

function findSigntool() {
  if (process.env.SIGNTOOL_PATH) {
    if (!existsSync(process.env.SIGNTOOL_PATH)) fail(`SIGNTOOL_PATH points to a missing file: ${process.env.SIGNTOOL_PATH}`);
    return process.env.SIGNTOOL_PATH;
  }
  const kits = "C:\\Program Files (x86)\\Windows Kits\\10\\bin";
  if (existsSync(kits)) {
    const versions = readdirSync(kits).filter((d) => /^10\./.test(d)).sort().reverse();
    for (const v of versions) {
      for (const arch of ["arm64", "x64"]) {
        const candidate = join(kits, v, arch, "signtool.exe");
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  fail(
    "signtool.exe not found. Install the Windows SDK (https://developer.microsoft.com/windows/downloads/windows-sdk/) " +
      "or set SIGNTOOL_PATH to its full path.",
  );
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function checkManifest(appxDir, expectedVersion) {
  const manifestPath = join(appxDir, "AppxManifest.xml");
  if (!existsSync(manifestPath)) fail(`AppxManifest.xml missing from ${appxDir}`);
  const xml = readFileSync(manifestPath, "utf8");
  const identity = /<Identity\b([^>]*)\/?>/.exec(xml);
  if (!identity) fail("no <Identity> element in the generated AppxManifest.xml");
  const attr = (name) => new RegExp(`\\b${name}="([^"]*)"`).exec(identity[1])?.[1];
  const problems = [];
  if (attr("Name") !== EXPECTED_IDENTITY.name) problems.push(`Name is "${attr("Name")}"`);
  if (attr("Publisher") !== EXPECTED_IDENTITY.publisher) problems.push(`Publisher is "${attr("Publisher")}"`);
  if (attr("Version") !== expectedVersion) problems.push(`Version is "${attr("Version")}", expected "${expectedVersion}"`);
  if (attr("ProcessorArchitecture") !== "arm64") problems.push(`ProcessorArchitecture is "${attr("ProcessorArchitecture")}"`);
  const exe = /Executable="([^"]+)"/.exec(xml)?.[1];
  if (!exe || !existsSync(join(appxDir, exe))) problems.push(`Executable "${exe}" is not in the package layout`);
  if (problems.length) fail(`generated manifest does not match the Store identity:\n  - ${problems.join("\n  - ")}`);
  return exe;
}

function main() {
  if (process.platform !== "win32") fail("the MSIX build runs on Windows only (the packer is a Windows binary).");
  const args = parseArgs(process.argv.slice(2));

  // Fail before the long build if a prerequisite is missing.
  const installed = spawnSync("rustup target list --installed", { shell: true, encoding: "utf8" });
  if (installed.status !== 0) fail("rustup not found on PATH. Install Rust from https://rustup.rs/.");
  if (!installed.stdout.split(/\r?\n/).includes(TARGET)) {
    fail(`Rust target ${TARGET} is not installed. Run: rustup target add ${TARGET}`);
  }
  if (!existsSync(join(ROOT, "node_modules", "@choochmeque", "tauri-windows-bundle"))) {
    fail("node_modules is missing the bundle tool. Run npm install first.");
  }

  let signtool = null;
  if (args.pfx) {
    if (!existsSync(args.pfx)) fail(`pfx not found: ${args.pfx}`);
    const rel = relative(ROOT, args.pfx);
    if (rel && !rel.startsWith("..") && !isAbsolute(rel)) fail("the pfx must be outside the repo.");
    if (!process.env.MSIX_PFX_PASSWORD) fail("set MSIX_PFX_PASSWORD in the environment to sign (the script never takes it as a flag).");
    signtool = findSigntool();
  }

  const version = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
  const expectedVersion = `${version}.0`;
  const targetDir = process.env.CARGO_TARGET_DIR ? resolve(process.env.CARGO_TARGET_DIR) : join(ROOT, "src-tauri", "target");
  const outDir = join(targetDir, "msix");
  const appxDir = join(targetDir, "appx", "arm64");

  const started = Date.now();
  run("npm run build:frontend", "Frontend production build");
  // Runs cargo release for aarch64-pc-windows-msvc (via the Tauri CLI, which embeds dist/) and packs the MSIX.
  run("npm run tauri:windows:build -- --arch arm64 --runner npm", "Release build and MSIX packing (arm64)");

  const packages = existsSync(outDir)
    ? readdirSync(outDir)
        .filter((f) => f.endsWith(".msix"))
        .map((f) => join(outDir, f))
        .filter((f) => statSync(f).mtimeMs >= started - 1000)
        .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    : [];
  if (packages.length === 0) fail(`no .msix written to ${outDir} by this run.`);
  const msix = packages[0];

  const exe = checkManifest(appxDir, expectedVersion);
  console.log(`\nManifest OK: ${EXPECTED_IDENTITY.name} ${expectedVersion} arm64, executable ${exe}`);

  if (args.pfx) {
    console.log("\n== Signing with signtool");
    // The password is passed to signtool as an argument of that child process only. It is not logged or written.
    const result = spawnSync(
      signtool,
      ["sign", "/fd", "SHA256", "/f", args.pfx, "/p", process.env.MSIX_PFX_PASSWORD, "/tr", TIMESTAMP_URL, "/td", "SHA256", msix],
      { stdio: "inherit" },
    );
    if (result.error || result.status !== 0) fail("signtool sign failed. See the error above.");
  }

  const sizeMb = (statSync(msix).size / 1024 / 1024).toFixed(1);
  console.log("\n== Result");
  console.log(`Package:  ${msix}`);
  console.log(`Version:  ${expectedVersion}`);
  console.log(`Size:     ${sizeMb} MB`);
  console.log(`SHA-256:  ${sha256(msix)}`);
  console.log(`Layout:   ${appxDir} (AppxManifest.xml + exe + Assets, for Add-AppxPackage -Register)`);
  if (args.pfx) {
    console.log(`Signed with ${basename(args.pfx)}. Local install works only after that certificate is trusted on this PC.`);
    console.log("Do not upload a locally signed package to Partner Center unless you intend to; the Store signs its own.");
  } else {
    console.log("UNSIGNED: Windows will not install this package from the .msix file on this PC.");
    console.log("The Store signs it when you upload it. To test locally, use the layout above (see docs/repo/release.md).");
  }
}

main();
