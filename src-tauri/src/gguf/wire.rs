//! Wire-format primitives of the GGUF metadata section: little-endian integers, capped strings, and
//! skipping values the app does not read.

use std::io::{self, Read};

pub(super) const GGUF_MAGIC: &[u8; 4] = b"GGUF";

/// Longest string accepted from the header; real keys and values are far shorter.
pub(super) const MAX_STRING_LEN: u64 = 1 << 20;

/// Longest chat template read into memory. A longer template is skipped, so its hints stay unknown.
pub(super) const MAX_CHAT_TEMPLATE_BYTES: u64 = 256 * 1024;

pub(super) const TYPE_UINT8: u32 = 0;

pub(super) const TYPE_INT8: u32 = 1;

pub(super) const TYPE_UINT16: u32 = 2;

pub(super) const TYPE_INT16: u32 = 3;

pub(super) const TYPE_UINT32: u32 = 4;

pub(super) const TYPE_INT32: u32 = 5;

pub(super) const TYPE_BOOL: u32 = 7;

pub(super) const TYPE_STRING: u32 = 8;

pub(super) const TYPE_ARRAY: u32 = 9;

pub(super) const TYPE_UINT64: u32 = 10;

pub(super) const TYPE_INT64: u32 = 11;

/// Read an array of integers or booleans, stored as `i64` (booleans as 0 or 1). Other element types
/// are skipped and give `None`.
pub(super) fn read_array<R: Read>(r: &mut R) -> Result<Option<Vec<i64>>, String> {
    let element_type = read_u32(r)?;
    let count = read_u64(r)?;
    if !(is_integer(element_type) || element_type == TYPE_BOOL) {
        reject_nested_array(element_type)?;
        for _ in 0..count {
            skip_value(r, element_type)?;
        }
        return Ok(None);
    }
    let mut values = Vec::with_capacity(usize::try_from(count.min(4096)).unwrap_or(0));
    for _ in 0..count {
        values.push(if element_type == TYPE_BOOL {
            i64::from(read_bool(r)?)
        } else {
            read_integer(r, element_type)?
        });
    }
    Ok(Some(values))
}

pub(super) fn io_err(e: io::Error) -> String {
    format!("Failed to read GGUF header: {e}")
}

pub(super) fn read_u32<R: Read>(r: &mut R) -> Result<u32, String> {
    let mut buf = [0u8; 4];
    r.read_exact(&mut buf).map_err(io_err)?;
    Ok(u32::from_le_bytes(buf))
}

pub(super) fn read_u64<R: Read>(r: &mut R) -> Result<u64, String> {
    let mut buf = [0u8; 8];
    r.read_exact(&mut buf).map_err(io_err)?;
    Ok(u64::from_le_bytes(buf))
}

pub(super) fn read_string<R: Read>(r: &mut R) -> Result<String, String> {
    let len = read_u64(r)?;
    if len > MAX_STRING_LEN {
        return Err(format!("GGUF string too long ({len} bytes)"));
    }
    let mut buf = vec![0u8; len as usize];
    r.read_exact(&mut buf).map_err(io_err)?;
    String::from_utf8(buf).map_err(|e| format!("Invalid UTF-8 in GGUF header: {e}"))
}

/// Read a string value that may be large. Longer than `cap` bytes: skip it and return `None`.
/// Invalid UTF-8 also gives `None`, so the header read continues either way.
pub(super) fn read_capped_string<R: Read>(r: &mut R, cap: u64) -> Result<Option<String>, String> {
    let len = read_u64(r)?;
    if len > cap {
        skip_bytes(r, len)?;
        return Ok(None);
    }
    let mut buf = vec![0u8; len as usize];
    r.read_exact(&mut buf).map_err(io_err)?;
    Ok(String::from_utf8(buf).ok())
}

pub(super) fn read_bool<R: Read>(r: &mut R) -> Result<bool, String> {
    let mut buf = [0u8; 1];
    r.read_exact(&mut buf).map_err(io_err)?;
    Ok(buf[0] != 0)
}

pub(super) fn is_integer(ty: u32) -> bool {
    matches!(
        ty,
        TYPE_UINT8
            | TYPE_INT8
            | TYPE_UINT16
            | TYPE_INT16
            | TYPE_UINT32
            | TYPE_INT32
            | TYPE_UINT64
            | TYPE_INT64
    )
}

pub(super) fn read_integer<R: Read>(r: &mut R, ty: u32) -> Result<i64, String> {
    Ok(match ty {
        TYPE_UINT8 | TYPE_INT8 => {
            let mut buf = [0u8; 1];
            r.read_exact(&mut buf).map_err(io_err)?;
            if ty == TYPE_INT8 {
                i8::from_le_bytes(buf) as i64
            } else {
                buf[0] as i64
            }
        }
        TYPE_UINT16 | TYPE_INT16 => {
            let mut buf = [0u8; 2];
            r.read_exact(&mut buf).map_err(io_err)?;
            if ty == TYPE_INT16 {
                i16::from_le_bytes(buf) as i64
            } else {
                u16::from_le_bytes(buf) as i64
            }
        }
        TYPE_UINT32 => read_u32(r)? as i64,
        TYPE_INT32 => read_u32(r)? as i32 as i64,
        TYPE_UINT64 | TYPE_INT64 => read_u64(r)? as i64,
        _ => return Err(format!("GGUF type {ty} is not an integer")),
    })
}

/// Consume one value of type `ty` without keeping it.
pub(super) fn skip_value<R: Read>(r: &mut R, ty: u32) -> Result<(), String> {
    let fixed = match ty {
        TYPE_UINT8 | TYPE_INT8 | TYPE_BOOL => 1,
        TYPE_UINT16 | TYPE_INT16 => 2,
        TYPE_UINT32 | TYPE_INT32 | 6 => 4,
        TYPE_UINT64 | TYPE_INT64 | 12 => 8,
        TYPE_STRING => {
            let len = read_u64(r)?;
            return skip_bytes(r, len);
        }
        TYPE_ARRAY => {
            let elem_ty = read_u32(r)?;
            reject_nested_array(elem_ty)?;
            let count = read_u64(r)?;
            for _ in 0..count {
                skip_value(r, elem_ty)?;
            }
            return Ok(());
        }
        _ => return Err(format!("Unknown GGUF value type {ty}")),
    };
    skip_bytes(r, fixed)
}

/// GGUF arrays may not hold arrays (llama.cpp refuses them too). Refusing the element type here
/// keeps `skip_value` from recursing on file-controlled nesting depth.
pub(super) fn reject_nested_array(elem_ty: u32) -> Result<(), String> {
    if elem_ty == TYPE_ARRAY {
        return Err("Nested GGUF arrays are not supported".into());
    }
    Ok(())
}

pub(super) fn skip_bytes<R: Read>(r: &mut R, len: u64) -> Result<(), String> {
    let copied = io::copy(&mut r.take(len), &mut io::sink()).map_err(io_err)?;
    if copied != len {
        return Err("GGUF header ended unexpectedly".into());
    }
    Ok(())
}
