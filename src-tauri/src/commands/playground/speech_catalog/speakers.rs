//! The curated speech models: what each one is downloaded as, the files it reads, the sherpa-onnx
//! flags that load them, and the voices of a text to speech model.

use serde::Serialize;

/// Supertonic speakers by speaker id. The model's docs give no names, so each is "Voice N". The
/// sherpa-onnx example says the model has ten speakers, ids 0 to 9.
pub(crate) const SUPERTONIC_SPEAKERS: &[(u32, &str)] = &[
    (0, "Voice 0"),
    (1, "Voice 1"),
    (2, "Voice 2"),
    (3, "Voice 3"),
    (4, "Voice 4"),
    (5, "Voice 5"),
    (6, "Voice 6"),
    (7, "Voice 7"),
    (8, "Voice 8"),
    (9, "Voice 9"),
];

/// The first 40 of the 904 LibriTTS-R speakers of the Piper model, by speaker id. The docs give no
/// names for them, so each is "Voice N".
pub(crate) const LIBRITTS_SPEAKERS: &[(u32, &str)] = &[
    (0, "Voice 0"),
    (1, "Voice 1"),
    (2, "Voice 2"),
    (3, "Voice 3"),
    (4, "Voice 4"),
    (5, "Voice 5"),
    (6, "Voice 6"),
    (7, "Voice 7"),
    (8, "Voice 8"),
    (9, "Voice 9"),
    (10, "Voice 10"),
    (11, "Voice 11"),
    (12, "Voice 12"),
    (13, "Voice 13"),
    (14, "Voice 14"),
    (15, "Voice 15"),
    (16, "Voice 16"),
    (17, "Voice 17"),
    (18, "Voice 18"),
    (19, "Voice 19"),
    (20, "Voice 20"),
    (21, "Voice 21"),
    (22, "Voice 22"),
    (23, "Voice 23"),
    (24, "Voice 24"),
    (25, "Voice 25"),
    (26, "Voice 26"),
    (27, "Voice 27"),
    (28, "Voice 28"),
    (29, "Voice 29"),
    (30, "Voice 30"),
    (31, "Voice 31"),
    (32, "Voice 32"),
    (33, "Voice 33"),
    (34, "Voice 34"),
    (35, "Voice 35"),
    (36, "Voice 36"),
    (37, "Voice 37"),
    (38, "Voice 38"),
    (39, "Voice 39"),
];

/// Kitten nano v0.2 speakers by speaker id, as the sherpa-onnx docs name them. `m` is male and `f`
/// female; the name is read by `kitten_voice`.
pub(crate) const KITTEN_NANO_V02_SPEAKERS: &[(u32, &str)] = &[
    (0, "expr-voice-2-m"),
    (1, "expr-voice-2-f"),
    (2, "expr-voice-3-m"),
    (3, "expr-voice-3-f"),
    (4, "expr-voice-4-m"),
    (5, "expr-voice-4-f"),
    (6, "expr-voice-5-m"),
    (7, "expr-voice-5-f"),
];

/// Kokoro v1.0 speakers by speaker id, as the model's `id2speaker` metadata names them. Only the
/// English voices are offered: `af_` and `am_` (US), `bf_` and `bm_` (GB). Ids 28 to 53 are other
/// languages.
pub(crate) const KOKORO_SPEAKERS: &[(u32, &str)] = &[
    (0, "af_alloy"),
    (1, "af_aoede"),
    (2, "af_bella"),
    (3, "af_heart"),
    (4, "af_jessica"),
    (5, "af_kore"),
    (6, "af_nicole"),
    (7, "af_nova"),
    (8, "af_river"),
    (9, "af_sarah"),
    (10, "af_sky"),
    (11, "am_adam"),
    (12, "am_echo"),
    (13, "am_eric"),
    (14, "am_fenrir"),
    (15, "am_liam"),
    (16, "am_michael"),
    (17, "am_onyx"),
    (18, "am_puck"),
    (19, "am_santa"),
    (20, "bf_alice"),
    (21, "bf_emma"),
    (22, "bf_isabella"),
    (23, "bf_lily"),
    (24, "bm_daniel"),
    (25, "bm_fable"),
    (26, "bm_george"),
    (27, "bm_lewis"),
];

/// A voice of a text to speech model. `label` reads as "Heart (US female)".
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechVoice {
    pub id: u32,
    pub name: String,
    pub label: String,
}

/// The voice for a Kokoro speaker code such as `af_heart`: the region and gender come from its
/// prefix, the name from the rest. None for a code with another prefix.
pub(crate) fn kokoro_voice(id: u32, code: &str) -> Option<SpeechVoice> {
    let (prefix, speaker) = code.split_once('_')?;
    let (region, gender) = match prefix {
        "af" => ("US", "female"),
        "am" => ("US", "male"),
        "bf" => ("GB", "female"),
        "bm" => ("GB", "male"),
        _ => return None,
    };
    let name = capitalise(speaker);
    Some(SpeechVoice {
        id,
        label: format!("{name} ({region} {gender})"),
        name,
    })
}

/// The voice for a Kitten speaker name such as `expr-voice-2-f`: the number comes from the name and
/// the gender from its last letter. None for a name of another shape.
pub(crate) fn kitten_voice(id: u32, code: &str) -> Option<SpeechVoice> {
    let (stem, suffix) = code.rsplit_once('-')?;
    let gender = match suffix {
        "m" => "male",
        "f" => "female",
        _ => return None,
    };
    let number = stem.strip_prefix("expr-voice-")?;
    let name = format!("Expr voice {number}");
    Some(SpeechVoice {
        id,
        label: format!("{name} ({gender})"),
        name,
    })
}

/// The first letter in upper case, the rest as they are.
pub(crate) fn capitalise(word: &str) -> String {
    let mut chars = word.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}
