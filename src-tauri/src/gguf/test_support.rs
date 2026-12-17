use super::wire::TYPE_UINT32;
use super::*;

fn push_string(buf: &mut Vec<u8>, s: &str) {
    buf.extend_from_slice(&(s.len() as u64).to_le_bytes());
    buf.extend_from_slice(s.as_bytes());
}

pub fn kv_string(key: &str, value: &str) -> Vec<u8> {
    let mut buf = Vec::new();
    push_string(&mut buf, key);
    buf.extend_from_slice(&TYPE_STRING.to_le_bytes());
    push_string(&mut buf, value);
    buf
}

pub fn kv_u32(key: &str, value: u32) -> Vec<u8> {
    let mut buf = Vec::new();
    push_string(&mut buf, key);
    buf.extend_from_slice(&TYPE_UINT32.to_le_bytes());
    buf.extend_from_slice(&value.to_le_bytes());
    buf
}

pub fn kv_bool(key: &str, value: bool) -> Vec<u8> {
    let mut buf = Vec::new();
    push_string(&mut buf, key);
    buf.extend_from_slice(&TYPE_BOOL.to_le_bytes());
    buf.push(u8::from(value));
    buf
}

/// An array entry of integers (`TYPE_INT32`) or booleans (`TYPE_BOOL`), one value per element.
pub(super) fn kv_array(key: &str, element_type: u32, values: &[i64]) -> Vec<u8> {
    let mut buf = Vec::new();
    push_string(&mut buf, key);
    buf.extend_from_slice(&TYPE_ARRAY.to_le_bytes());
    buf.extend_from_slice(&element_type.to_le_bytes());
    buf.extend_from_slice(&(values.len() as u64).to_le_bytes());
    for value in values {
        if element_type == TYPE_BOOL {
            buf.push(u8::from(*value != 0));
        } else {
            buf.extend_from_slice(&(*value as i32).to_le_bytes());
        }
    }
    buf
}

/// A GGUF v3 header holding the given key-value entries and no tensors.
pub fn build_header(entries: &[Vec<u8>]) -> Vec<u8> {
    let mut buf = Vec::new();
    buf.extend_from_slice(GGUF_MAGIC);
    buf.extend_from_slice(&3u32.to_le_bytes());
    buf.extend_from_slice(&0u64.to_le_bytes());
    buf.extend_from_slice(&(entries.len() as u64).to_le_bytes());
    for entry in entries {
        buf.extend_from_slice(entry);
    }
    buf
}
