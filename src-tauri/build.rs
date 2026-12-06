fn main() {
    tauri_build::build();
    compile_aihub_protos();
    embed_test_manifest();
}

/// Declares the Common Controls v6 dependency that `tauri_build` declares for the app, on the MSVC
/// Windows link. Without it the test executable loads Common Controls v5, and the window code (which
/// the hidden render window reaches) fails at start with STATUS_ENTRYPOINT_NOT_FOUND. The app binary
/// already has its own manifest from `tauri_build`, which the linker keeps.
fn embed_test_manifest() {
    let is_msvc_windows = std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows")
        && std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc");
    if !is_msvc_windows {
        return;
    }
    println!(
        "cargo:rustc-link-arg=/MANIFESTDEPENDENCY:type='win32' name='Microsoft.Windows.Common-Controls' version='6.0.0.0' processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'"
    );
}

/// Generates the AI Hub protobuf types into `OUT_DIR/qaihm.rs`.
///
/// `protox` parses the `.proto` files in pure Rust, so no `protoc` install is needed (Windows ARM64
/// has no prebuilt one here). `prost-build` then generates the Rust structs from the descriptors.
/// Sources live in `proto/`; see `commands/aihub.rs` for how they are used.
fn compile_aihub_protos() {
    println!("cargo:rerun-if-changed=proto");
    let files = ["manifest.proto", "release_assets.proto"];
    let descriptors = protox::compile(files, ["proto"])
        .unwrap_or_else(|e| panic!("AI Hub proto parse failed: {e}"));
    prost_build::Config::new()
        .compile_fds(descriptors)
        .unwrap_or_else(|e| panic!("AI Hub proto codegen failed: {e}"));
}
