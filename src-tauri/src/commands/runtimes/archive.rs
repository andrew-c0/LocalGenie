//! Unpacks a runtime archive (zip or tar.bz2) into a folder. Every entry path is checked before
//! anything is written: no absolute paths, drive prefixes, `..`, NUL bytes or backslashes
//! (zip-slip). Symbolic and hard links are refused, and so is any entry that is neither a file nor
//! a folder. Entry count and unpacked bytes are capped. Permission bits from the archive are never
//! applied (no SUID/SGID). A failed unpack removes what it wrote.

use std::ffi::OsString;
use std::fs;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};

/// The archive formats a runtime can ship.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum ArchiveFormat {
    Zip,
    TarBz2,
}

/// Caps on one unpack. Runtime archives sit well under these; a larger archive is refused rather
/// than filling the disk.
#[derive(Debug, Clone, Copy)]
struct Limits {
    max_entries: usize,
    max_bytes: u64,
}

const RUNTIME_LIMITS: Limits = Limits {
    max_entries: 200_000,
    max_bytes: 8 * 1024 * 1024 * 1024,
};

/// Unpack `archive` into `dest`, which is created when missing. With `strip_top_level`, the
/// archive's single top-level folder is dropped so its contents land directly in `dest`.
pub(super) fn extract(
    format: ArchiveFormat,
    archive: &Path,
    dest: &Path,
    strip_top_level: bool,
) -> Result<(), String> {
    match format {
        ArchiveFormat::Zip => unpack_zip(archive, dest, strip_top_level, RUNTIME_LIMITS),
        ArchiveFormat::TarBz2 => unpack_tar_bz2(archive, dest, strip_top_level, RUNTIME_LIMITS),
    }
}

/// Unpack a tar.bz2 into `dest`. Only regular files and folders are written; links and special
/// files fail the whole unpack. See the module docs for the path rules.
pub fn extract_tar_bz2(archive: &Path, dest: &Path, strip_top_level: bool) -> Result<(), String> {
    unpack_tar_bz2(archive, dest, strip_top_level, RUNTIME_LIMITS)
}

fn unpack_tar_bz2(
    archive: &Path,
    dest: &Path,
    strip_top_level: bool,
    limits: Limits,
) -> Result<(), String> {
    let not_valid =
        |e: &dyn std::fmt::Display| format!("The download is not a valid tar.bz2 archive: {e}");
    let file = fs::File::open(archive).map_err(|e| format!("Cannot open the download: {e}"))?;
    unpack_into(dest, |target| {
        let mut tar = tar::Archive::new(bzip2::read::BzDecoder::new(file));
        let entries = tar.entries().map_err(|e| not_valid(&e))?;
        let mut unpacker = Unpacker::new(target, strip_top_level, limits);
        for entry in entries {
            let mut entry = entry.map_err(|e| not_valid(&e))?;
            let kind = entry.header().entry_type();
            // Global PAX headers carry metadata, not files.
            if kind.is_pax_global_extensions() {
                continue;
            }
            let name = entry_name(&entry)?;
            if kind.is_symlink() {
                return Err(format!("Archive entry is a symbolic link: {name}"));
            }
            if !(kind.is_file() || kind.is_dir()) {
                return Err(format!("Archive entry is not a file or folder: {name}"));
            }
            unpacker.unpack_entry(&name, kind.is_dir(), &mut entry)?;
        }
        Ok(())
    })
}

/// Unpack a zip into `dest`. Every entry is checked (count, name, symlink, declared size) before
/// the first byte is written; the bytes written are then capped again, since a declared size can
/// be wrong.
fn unpack_zip(
    archive: &Path,
    dest: &Path,
    strip_top_level: bool,
    limits: Limits,
) -> Result<(), String> {
    let file = fs::File::open(archive).map_err(|e| format!("Cannot open the download: {e}"))?;
    let mut zip = zip::ZipArchive::new(file)
        .map_err(|e| format!("The download is not a valid zip archive: {e}"))?;
    unpack_into(dest, |target| {
        let mut unpacker = Unpacker::new(target, strip_top_level, limits);
        let planned = plan_zip(&zip, &mut unpacker, limits.max_bytes)?;
        for entry in planned {
            let mut source = zip.by_index(entry.index).map_err(read_error)?;
            unpacker.write(&entry.placed, entry.is_dir, &mut source)?;
        }
        Ok(())
    })
}

/// An archive entry that passed the checks and will be written.
struct Planned {
    index: usize,
    placed: PathBuf,
    is_dir: bool,
}

/// Check every zip entry without writing anything and return the ones to write. Symbolic links
/// are refused here, before any of their data is read.
fn plan_zip(
    zip: &zip::ZipArchive<fs::File>,
    unpacker: &mut Unpacker<'_>,
    max_bytes: u64,
) -> Result<Vec<Planned>, String> {
    let mut declared: u64 = 0;
    let mut planned = Vec::with_capacity(zip.len());
    for index in 0..zip.len() {
        let meta = zip.by_index_data(index).map_err(read_error)?;
        let name = meta.name().map_err(read_error)?.into_owned();
        if meta.is_symlink() {
            return Err(format!("Archive entry is a symbolic link: {name}"));
        }
        let is_dir = meta.is_dir();
        declared = declared
            .checked_add(meta.size())
            .filter(|total| *total <= max_bytes)
            .ok_or_else(too_large)?;
        if let Some(placed) = unpacker.admit(&name, is_dir)? {
            planned.push(Planned {
                index,
                placed,
                is_dir,
            });
        }
    }
    Ok(planned)
}

/// Run `unpack` into `target`, creating it first. When this call created the folder, a failed
/// unpack removes it again, so a refused or broken archive leaves nothing behind.
fn unpack_into(
    target: &Path,
    unpack: impl FnOnce(&Path) -> Result<(), String>,
) -> Result<(), String> {
    let created = !target.exists();
    create_folder(target)?;
    let result = unpack(target);
    if result.is_err() && created {
        let _ = fs::remove_dir_all(target);
    }
    result
}

/// Writes checked entries under one destination folder, with the top-level layout applied and
/// the entry and byte caps enforced.
struct Unpacker<'a> {
    dest: &'a Path,
    layout: Layout,
    max_entries: usize,
    entries: usize,
    budget: u64,
}

impl<'a> Unpacker<'a> {
    fn new(dest: &'a Path, strip_top_level: bool, limits: Limits) -> Self {
        Self {
            dest,
            layout: Layout::new(strip_top_level),
            max_entries: limits.max_entries,
            entries: 0,
            budget: limits.max_bytes,
        }
    }

    /// Check one entry and return where it lands under the destination. None means the layout
    /// drops it (the top-level folder itself). Nothing is written.
    fn admit(&mut self, name: &str, is_dir: bool) -> Result<Option<PathBuf>, String> {
        self.entries += 1;
        if self.entries > self.max_entries {
            return Err(format!(
                "The archive has more than {} entries",
                self.max_entries
            ));
        }
        let relative = archive_entry_path(name)?;
        self.layout.place(name, relative, is_dir)
    }

    /// Check and write one entry in a single step (tar, which cannot be read ahead).
    fn unpack_entry<R: Read>(
        &mut self,
        name: &str,
        is_dir: bool,
        source: &mut R,
    ) -> Result<(), String> {
        match self.admit(name, is_dir)? {
            Some(placed) => self.write(&placed, is_dir, source),
            None => Ok(()),
        }
    }

    /// Write an admitted entry: a folder is created, a file is copied from `source` within the
    /// byte budget.
    fn write<R: Read>(
        &mut self,
        placed: &Path,
        is_dir: bool,
        source: &mut R,
    ) -> Result<(), String> {
        let out_path = self.dest.join(placed);
        if is_dir {
            create_folder(&out_path)
        } else {
            write_file(&out_path, source, &mut self.budget)
        }
    }
}

/// The name of a tar entry as text. A name that is not UTF-8 is refused.
fn entry_name<R: Read>(entry: &tar::Entry<'_, R>) -> Result<String, String> {
    let path = entry
        .path()
        .map_err(|e| format!("Failed to read an archive entry: {e}"))?;
    path.to_str()
        .map(str::to_string)
        .ok_or_else(|| format!("Unsafe path in the archive: {}", path.display()))
}

/// The path an archive entry unpacks to, relative to the destination. Rejects absolute paths,
/// drive prefixes, `..`, NUL bytes and backslashes (zip-slip).
fn archive_entry_path(name: &str) -> Result<PathBuf, String> {
    let unsafe_entry = || format!("Unsafe path in the archive: {name}");
    if name.contains('\\') || name.contains('\0') {
        return Err(unsafe_entry());
    }
    let mut relative = PathBuf::new();
    for component in Path::new(name).components() {
        match component {
            Component::Normal(part) => relative.push(part),
            Component::CurDir => {}
            _ => return Err(unsafe_entry()),
        }
    }
    if relative.as_os_str().is_empty() {
        return Err(unsafe_entry());
    }
    Ok(relative)
}

/// Where each entry lands. With `strip`, the archive's one top-level folder is dropped. An entry
/// outside that folder, or a second top-level folder, fails the unpack.
struct Layout {
    strip: bool,
    top: Option<OsString>,
}

impl Layout {
    fn new(strip: bool) -> Self {
        Self { strip, top: None }
    }

    /// The path under the destination for a checked entry. None means the entry is the top-level
    /// folder itself and nothing is written for it.
    fn place(
        &mut self,
        name: &str,
        relative: PathBuf,
        is_dir: bool,
    ) -> Result<Option<PathBuf>, String> {
        if !self.strip {
            return Ok(Some(relative));
        }
        let mut parts = relative.iter();
        let top = parts
            .next()
            .ok_or_else(|| format!("Unsafe path in the archive: {name}"))?;
        let seen = self.top.get_or_insert_with(|| top.to_os_string());
        if seen.as_os_str() != top {
            return Err(format!(
                "The archive has more than one top-level folder: {name}"
            ));
        }
        let inside: PathBuf = parts.collect();
        if !inside.as_os_str().is_empty() {
            return Ok(Some(inside));
        }
        if is_dir {
            Ok(None)
        } else {
            Err(format!(
                "The archive has a file outside its top-level folder: {name}"
            ))
        }
    }
}

fn read_error(error: zip::result::ZipError) -> String {
    format!("Failed to read an archive entry: {error}")
}

fn too_large() -> String {
    "The archive unpacks to more than the allowed size".to_string()
}

fn create_folder(path: &Path) -> Result<(), String> {
    fs::create_dir_all(path).map_err(|e| format!("Failed to create {}: {e}", path.display()))
}

/// Write `source` to `path`, creating the parent folders first. The copy may use up to `budget`
/// bytes, which shrinks by what was written. A file that fails part-way is removed.
fn write_file<R: Read>(path: &Path, source: &mut R, budget: &mut u64) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        create_folder(parent)?;
    }
    match copy_to_file(path, source, *budget) {
        Ok(copied) => {
            *budget -= copied;
            Ok(())
        }
        Err(error) => {
            let _ = fs::remove_file(path);
            Err(error)
        }
    }
}

/// Copy `source` into a new file at `path`, reading at most `budget` bytes. The file is closed
/// before this returns, so the caller can remove it on failure.
fn copy_to_file<R: Read>(path: &Path, source: &mut R, budget: u64) -> Result<u64, String> {
    let mut out =
        fs::File::create(path).map_err(|e| format!("Failed to create {}: {e}", path.display()))?;
    // One byte past the budget is read, so an entry that runs over it is caught.
    let mut capped = source.by_ref().take(budget.saturating_add(1));
    let copied = std::io::copy(&mut capped, &mut out)
        .and_then(|written| out.flush().map(|()| written))
        .map_err(|e| format!("Failed to write {}: {e}", path.display()))?;
    if copied > budget {
        return Err(too_large());
    }
    Ok(copied)
}

#[cfg(test)]
mod tests {
    use super::super::test_support::Scratch;
    use super::*;

    /// Write a zip with the given entries (name, bytes) to `path`.
    fn write_zip(path: &Path, entries: &[(&str, &[u8])]) {
        use zip::write::SimpleFileOptions;
        let file = fs::File::create(path).expect("zip file");
        let mut writer = zip::ZipWriter::new(file);
        for (name, bytes) in entries {
            writer
                .start_file(*name, SimpleFileOptions::default())
                .expect("start entry");
            writer.write_all(bytes).expect("write entry");
        }
        writer.finish().expect("finish zip");
    }

    /// Write a zip with one symbolic link entry named `name` pointing at `target`.
    fn write_zip_symlink(path: &Path, name: &str, target: &str) {
        use zip::write::SimpleFileOptions;
        let file = fs::File::create(path).expect("zip file");
        let mut writer = zip::ZipWriter::new(file);
        // Unix file type S_IFLNK in the high 16 bits of the external attributes. The zip crate only
        // reads those bits when the entry says it was made on Unix.
        let options = SimpleFileOptions::default()
            .system(zip::System::Unix)
            .external_attributes(0o120777 << 16);
        writer.start_file(name, options).expect("start link");
        writer.write_all(target.as_bytes()).expect("write link");
        writer.finish().expect("finish zip");
    }

    /// One tar entry. Names are written raw, so tests can build hostile paths that the `tar`
    /// builder itself would refuse.
    enum Item<'a> {
        File(&'a str, &'a [u8]),
        Dir(&'a str),
        Symlink(&'a str, &'a str),
    }

    fn raw_header(name: &str, kind: tar::EntryType, size: u64) -> tar::Header {
        let mut header = tar::Header::new_gnu();
        header.set_entry_type(kind);
        header.set_mode(0o644);
        header.set_size(size);
        let bytes = name.as_bytes();
        header.as_old_mut().name[..bytes.len()].copy_from_slice(bytes);
        header
    }

    /// Write a bzip2-compressed tar with `items` to `path`.
    fn write_tar_bz2(path: &Path, items: &[Item<'_>]) {
        let file = fs::File::create(path).expect("tar file");
        let encoder = bzip2::write::BzEncoder::new(file, bzip2::Compression::fast());
        let mut builder = tar::Builder::new(encoder);
        for item in items {
            match item {
                Item::File(name, body) => {
                    let mut header = raw_header(name, tar::EntryType::Regular, body.len() as u64);
                    header.set_cksum();
                    builder.append(&header, *body).expect("append file");
                }
                Item::Dir(name) => {
                    let mut header = raw_header(name, tar::EntryType::Directory, 0);
                    header.set_cksum();
                    builder
                        .append(&header, std::io::empty())
                        .expect("append dir");
                }
                Item::Symlink(name, target) => {
                    let mut header = raw_header(name, tar::EntryType::Symlink, 0);
                    let bytes = target.as_bytes();
                    header.as_old_mut().linkname[..bytes.len()].copy_from_slice(bytes);
                    header.set_cksum();
                    builder
                        .append(&header, std::io::empty())
                        .expect("append symlink");
                }
            }
        }
        builder.finish().expect("finish tar");
        builder
            .into_inner()
            .expect("tar writer")
            .finish()
            .expect("finish bz2");
    }

    /// Limits small enough for a test archive to exceed them.
    const TINY: Limits = Limits {
        max_entries: 10,
        max_bytes: 16,
    };

    #[test]
    fn archive_entries_must_stay_inside_the_destination() {
        assert_eq!(
            archive_entry_path("bin/sd-cli.exe").expect("safe"),
            Path::new("bin").join("sd-cli.exe")
        );
        assert!(archive_entry_path("./a.txt").is_ok());
        for bad in [
            "../x",
            "a/../../x",
            "/abs/x",
            "..\\x",
            "a\\..\\x",
            "a\0b",
            "",
            "./",
        ] {
            assert!(
                archive_entry_path(bad).is_err(),
                "{bad:?} should be rejected"
            );
        }
    }

    #[test]
    fn zip_path_traversal_is_rejected_and_nothing_is_written() {
        let scratch = Scratch::new("zipslip");
        let archive = scratch.path().join("evil.zip");
        let dest = scratch.path().join("out");
        write_zip(
            &archive,
            &[("ok/sd-cli.exe", b"exe"), ("../escape.txt", b"x")],
        );

        let error = unpack_zip(&archive, &dest, false, RUNTIME_LIMITS).expect_err("`..` refused");
        assert!(error.starts_with("Unsafe path in the archive"), "{error}");
        assert!(!scratch.path().join("escape.txt").exists());
        assert!(!dest.exists(), "a refused archive leaves no folder behind");
    }

    #[test]
    fn zip_absolute_paths_are_rejected() {
        let scratch = Scratch::new("zip-abs");
        let archive = scratch.path().join("abs.zip");
        let dest = scratch.path().join("out");
        write_zip(&archive, &[("/abs-escape.txt", b"x")]);

        let error = unpack_zip(&archive, &dest, false, RUNTIME_LIMITS).expect_err("absolute");
        assert!(error.starts_with("Unsafe path in the archive"), "{error}");
        assert!(!scratch.path().join("abs-escape.txt").exists());

        write_zip(&archive, &[("C:/drive-escape.txt", b"x")]);
        assert!(unpack_zip(&archive, &dest, false, RUNTIME_LIMITS).is_err());
    }

    #[test]
    fn zip_symlink_entry_is_refused_before_anything_is_written() {
        let scratch = Scratch::new("zip-link");
        let archive = scratch.path().join("link.zip");
        let dest = scratch.path().join("out");
        write_zip_symlink(&archive, "runtime/lib", "/etc");

        let error = unpack_zip(&archive, &dest, false, RUNTIME_LIMITS).expect_err("link refused");
        assert!(error.contains("symbolic link"), "{error}");
        assert!(!dest.exists());
    }

    #[test]
    fn zip_declared_size_over_the_limit_is_refused() {
        let scratch = Scratch::new("zip-size");
        let archive = scratch.path().join("big.zip");
        let dest = scratch.path().join("out");
        write_zip(&archive, &[("small.txt", b"ok"), ("big.bin", &[7u8; 64])]);

        let error = unpack_zip(&archive, &dest, false, TINY).expect_err("size refused");
        assert!(error.contains("allowed size"), "{error}");
        assert!(!dest.exists(), "the check runs before the first write");
    }

    #[test]
    fn zip_entry_count_over_the_limit_is_refused() {
        let scratch = Scratch::new("zip-count");
        let archive = scratch.path().join("many.zip");
        let dest = scratch.path().join("out");
        let names: Vec<String> = (0..4).map(|i| format!("f{i}.txt")).collect();
        let entries: Vec<(&str, &[u8])> = names.iter().map(|n| (n.as_str(), &b"x"[..])).collect();
        write_zip(&archive, &entries);
        let limits = Limits {
            max_entries: 3,
            max_bytes: 1024,
        };

        let error = unpack_zip(&archive, &dest, false, limits).expect_err("count refused");
        assert!(error.contains("more than 3 entries"), "{error}");
        assert!(!dest.exists());
    }

    #[test]
    fn valid_zip_unpacks_with_its_folders() {
        let scratch = Scratch::new("unpack");
        let archive = scratch.path().join("ok.zip");
        let dest = scratch.path().join("out");
        write_zip(
            &archive,
            &[("sd-cli.exe", b"exe"), ("lib/ggml.dll", b"dll")],
        );

        extract(ArchiveFormat::Zip, &archive, &dest, false).expect("extracts");
        assert_eq!(fs::read(dest.join("sd-cli.exe")).expect("exe"), b"exe");
        assert_eq!(
            fs::read(dest.join("lib").join("ggml.dll")).expect("dll"),
            b"dll"
        );
    }

    #[test]
    fn valid_zip_strips_the_top_level_folder() {
        let scratch = Scratch::new("zip-strip");
        let archive = scratch.path().join("top.zip");
        let dest = scratch.path().join("out");
        write_zip(&archive, &[("top/", b""), ("top/bin/sd-cli.exe", b"exe")]);

        extract(ArchiveFormat::Zip, &archive, &dest, true).expect("extracts");
        assert_eq!(
            fs::read(dest.join("bin").join("sd-cli.exe")).expect("exe"),
            b"exe"
        );
    }

    #[test]
    fn tar_bz2_unpacks_keeping_its_folders() {
        let scratch = Scratch::new("tar-keep");
        let archive = scratch.path().join("ok.tar.bz2");
        let dest = scratch.path().join("out");
        write_tar_bz2(
            &archive,
            &[
                Item::Dir("top/"),
                Item::Dir("top/bin/"),
                Item::File("top/bin/tool.exe", b"exe"),
            ],
        );

        extract_tar_bz2(&archive, &dest, false).expect("extracts");
        assert_eq!(
            fs::read(dest.join("top").join("bin").join("tool.exe")).expect("exe"),
            b"exe"
        );
    }

    #[test]
    fn tar_bz2_strips_the_single_top_level_folder() {
        let scratch = Scratch::new("tar-strip");
        let archive = scratch.path().join("sherpa.tar.bz2");
        let dest = scratch.path().join("out");
        write_tar_bz2(
            &archive,
            &[
                Item::Dir("sherpa-top/"),
                Item::Dir("sherpa-top/bin/"),
                Item::File("sherpa-top/bin/sherpa-onnx-offline.exe", b"offline"),
                Item::File("sherpa-top/lib/onnxruntime.lib", b"lib"),
            ],
        );

        extract_tar_bz2(&archive, &dest, true).expect("extracts");
        assert_eq!(
            fs::read(dest.join("bin").join("sherpa-onnx-offline.exe")).expect("exe"),
            b"offline"
        );
        assert!(dest.join("lib").join("onnxruntime.lib").is_file());
        assert!(
            !dest.join("sherpa-top").exists(),
            "the top folder is dropped"
        );
    }

    #[test]
    fn strip_refuses_a_file_at_the_root_and_a_second_top_folder() {
        let scratch = Scratch::new("tar-strip-bad");
        let root_file = scratch.path().join("root.tar.bz2");
        let two_tops = scratch.path().join("two.tar.bz2");
        write_tar_bz2(&root_file, &[Item::File("README", b"hi")]);
        write_tar_bz2(
            &two_tops,
            &[Item::File("a/x.txt", b"a"), Item::File("b/y.txt", b"b")],
        );

        let dest = scratch.path().join("out-root");
        assert!(extract_tar_bz2(&root_file, &dest, true).is_err());
        let dest = scratch.path().join("out-two");
        assert!(extract_tar_bz2(&two_tops, &dest, true).is_err());
    }

    #[test]
    fn tar_bz2_rejects_traversal_and_absolute_paths_and_writes_nothing_outside() {
        let scratch = Scratch::new("tar-escape");
        let dest = scratch.path().join("out");
        let parent_escape = scratch.path().join("parent.tar.bz2");
        let absolute = scratch.path().join("absolute.tar.bz2");
        write_tar_bz2(
            &parent_escape,
            &[
                Item::File("ok/tool.exe", b"exe"),
                Item::File("ok/../../escape.txt", b"x"),
            ],
        );
        write_tar_bz2(&absolute, &[Item::File("/abs-escape.txt", b"x")]);

        for strip in [false, true] {
            let error = extract_tar_bz2(&parent_escape, &dest, strip).expect_err("`..` refused");
            assert!(error.starts_with("Unsafe path in the archive"), "{error}");
        }
        let error = extract_tar_bz2(&absolute, &dest, false).expect_err("absolute refused");
        assert!(error.starts_with("Unsafe path in the archive"), "{error}");
        assert!(!scratch.path().join("escape.txt").exists());
        assert!(!scratch.path().join("abs-escape.txt").exists());
    }

    #[test]
    fn tar_bz2_refuses_symbolic_links() {
        let scratch = Scratch::new("tar-link");
        let archive = scratch.path().join("link.tar.bz2");
        let dest = scratch.path().join("out");
        write_tar_bz2(
            &archive,
            &[
                Item::File("top/tool.exe", b"exe"),
                Item::Symlink("top/lib", "/etc"),
            ],
        );

        let error = extract_tar_bz2(&archive, &dest, true).expect_err("link refused");
        assert!(error.contains("symbolic link"), "{error}");
    }

    #[test]
    fn tar_bz2_stops_at_the_byte_limit_and_removes_the_partial_file() {
        let scratch = Scratch::new("tar-budget");
        let archive = scratch.path().join("big.tar.bz2");
        let dest = scratch.path().join("out");
        write_tar_bz2(
            &archive,
            &[
                Item::File("a.bin", &[1u8; 10]),
                Item::File("b.bin", &[2u8; 10]),
            ],
        );

        let error = unpack_tar_bz2(&archive, &dest, false, TINY).expect_err("over the limit");
        assert!(error.contains("allowed size"), "{error}");
        assert!(
            !dest.exists(),
            "a failed unpack removes the folder it created"
        );
    }

    #[test]
    fn tar_bz2_refuses_a_file_that_is_not_an_archive() {
        let scratch = Scratch::new("tar-garbage");
        let archive = scratch.path().join("not.tar.bz2");
        fs::write(&archive, b"plain text, not bzip2").expect("write");
        let dest = scratch.path().join("out");
        assert!(extract_tar_bz2(&archive, &dest, true).is_err());
    }
}
