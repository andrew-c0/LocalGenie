//! The curated speech models: what each one is downloaded as, the files it reads, the sherpa-onnx
//! flags that load them, and the voices of a text to speech model. The audio models are in
//! `audio_catalog`, and they are listed and downloaded from here too.
//!
//! Each model is one release asset from `k2-fsa/sherpa-onnx`: a `.tar.bz2` archive unpacked into its
//! own folder, or a single `.onnx` file saved into it. The folder is
//! `<models root>/k2-fsa--sherpa-onnx/<model id>/`. The one file models share is the English lexicon
//! that Piper, Matcha and Kitten read; it is kept once in `<models root>/k2-fsa--sherpa-onnx/`.

mod engine;
mod files;
mod listing;
#[cfg(test)]
mod listing_tests;
mod recipe;
mod recipes;
mod release;
mod speakers;
#[cfg(test)]
mod tests;

pub(super) use engine::*;
pub(super) use files::*;
pub(super) use listing::*;
pub(super) use recipe::*;
pub(super) use recipes::*;
pub(super) use release::*;
pub(super) use speakers::*;
