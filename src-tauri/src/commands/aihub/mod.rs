//! Qualcomm AI Hub catalog (read-only, phase 1): models, detail and README.
//!
//! Data comes from the public S3 bucket and GitHub, read at runtime. The catalog version is
//! discovered once per session by probing the bucket (see `version::resolve_version`); nothing calls
//! PyPI.
//!
//! The commands are in `catalog` (the list) and `detail` (the model and its README). `fetch` holds
//! the network reads, `version` the catalog version, `parse` the protobuf parsing, and
//! `download_gate` the check on download URLs.

mod cache;
pub(crate) mod catalog;
pub(crate) mod detail;
mod download_gate;
mod fetch;
mod parse;
mod types;
mod version;

#[cfg(test)]
mod download_gate_tests;
#[cfg(test)]
mod fetch_tests;
#[cfg(test)]
mod parse_tests;
#[cfg(test)]
mod version_tests;

pub use cache::AihubCache;
pub(super) use download_gate::check_asset_download;
