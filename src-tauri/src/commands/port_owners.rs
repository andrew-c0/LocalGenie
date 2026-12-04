//! Processes that listen on a local TCP port, read from the IP Helper TCP table (Windows).
//!
//! The table is IPv4 only. A listener counts when it is bound to loopback or to all interfaces,
//! since the app starts `geniex serve` on 127.0.0.1 and an external one is found the same way.
//! Other hosts have no such table, so the lookup finds nothing there.

use std::net::Ipv4Addr;

/// One IPv4 TCP listener from the table.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Listener {
    pub addr: Ipv4Addr,
    pub port: u16,
    pub pid: u32,
}

/// Pids of the listeners on `port` bound to 127.0.0.1 or 0.0.0.0, in table order, without repeats.
pub(crate) fn pids_on_port(listeners: &[Listener], port: u16) -> Vec<u32> {
    let mut pids = Vec::new();
    for listener in listeners {
        let reachable =
            listener.addr == Ipv4Addr::LOCALHOST || listener.addr == Ipv4Addr::UNSPECIFIED;
        if listener.port == port && reachable && !pids.contains(&listener.pid) {
            pids.push(listener.pid);
        }
    }
    pids
}

/// Pids of the processes listening on `port` (127.0.0.1 or 0.0.0.0). Empty when nothing listens there.
pub(crate) fn listening_pids(port: u16) -> Result<Vec<u32>, String> {
    let listeners = read_ipv4_listeners()?;
    Ok(pids_on_port(&listeners, port))
}

/// Executable name of a process (e.g. `geniex.exe`), or None when the process is not running.
pub(crate) fn process_name(pid: u32) -> Option<String> {
    let pid = sysinfo::Pid::from_u32(pid);
    let mut sys = sysinfo::System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::Some(&[pid]), true);
    sys.process(pid)
        .map(|process| process.name().to_string_lossy().into_owned())
}

/// Every IPv4 TCP listener in the IP Helper owner table.
#[cfg(windows)]
fn read_ipv4_listeners() -> Result<Vec<Listener>, String> {
    use std::ffi::c_void;
    use windows::Win32::NetworkManagement::IpHelper::{
        GetExtendedTcpTable, MIB_TCPROW_OWNER_PID, TCP_TABLE_OWNER_PID_LISTENER,
    };

    const AF_INET: u32 = 2;
    const ERROR_INSUFFICIENT_BUFFER: u32 = 122;
    // The table starts with a u32 row count, then the rows.
    const HEADER_BYTES: usize = std::mem::size_of::<u32>();

    let mut size = 0_u32;
    // SAFETY: a null table with a live size out-pointer asks the API for the required size.
    let status = unsafe {
        GetExtendedTcpTable(
            None,
            &mut size,
            false,
            AF_INET,
            TCP_TABLE_OWNER_PID_LISTENER,
            0,
        )
    };
    if status != 0 && status != ERROR_INSUFFICIENT_BUFFER {
        return Err(format!(
            "Could not read the TCP listener table (error {status})"
        ));
    }
    if size == 0 {
        return Ok(Vec::new());
    }
    // u32 storage keeps the buffer aligned for the table header and rows.
    let mut buffer = vec![0_u32; (size as usize).div_ceil(4)];
    // SAFETY: `buffer` holds at least `size` bytes, and the API writes the table into it.
    let status = unsafe {
        GetExtendedTcpTable(
            Some(buffer.as_mut_ptr().cast::<c_void>()),
            &mut size,
            false,
            AF_INET,
            TCP_TABLE_OWNER_PID_LISTENER,
            0,
        )
    };
    if status != 0 {
        return Err(format!(
            "Could not read the TCP listener table (error {status})"
        ));
    }
    // `buffer` is non-empty because `size` was non-zero. The row count never exceeds what fits in `size`.
    let max_rows =
        (size as usize).saturating_sub(HEADER_BYTES) / std::mem::size_of::<MIB_TCPROW_OWNER_PID>();
    let count = (buffer[0] as usize).min(max_rows);
    // SAFETY: `count` rows start after the header and lie inside `buffer`, per the bound above.
    let rows = unsafe {
        let first = buffer
            .as_ptr()
            .cast::<u8>()
            .add(HEADER_BYTES)
            .cast::<MIB_TCPROW_OWNER_PID>();
        std::slice::from_raw_parts(first, count)
    };
    Ok(rows
        .iter()
        .map(|row| Listener {
            // The address keeps its network byte order in memory, so the native bytes are the octets.
            addr: Ipv4Addr::from(row.dwLocalAddr.to_ne_bytes()),
            // The port sits in the low 16 bits in network byte order.
            port: u16::from_be(row.dwLocalPort as u16),
            pid: row.dwOwningPid,
        })
        .collect())
}

/// Non-Windows hosts have no IP Helper table, so nothing is found through it.
#[cfg(not(windows))]
fn read_ipv4_listeners() -> Result<Vec<Listener>, String> {
    Ok(Vec::new())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn listener(addr: [u8; 4], port: u16, pid: u32) -> Listener {
        Listener {
            addr: Ipv4Addr::from(addr),
            port,
            pid,
        }
    }

    #[test]
    fn finds_loopback_and_any_address_listeners_on_the_port() {
        let listeners = [
            listener([127, 0, 0, 1], 8080, 10),
            listener([0, 0, 0, 0], 8080, 11),
        ];
        assert_eq!(pids_on_port(&listeners, 8080), vec![10, 11]);
    }

    #[test]
    fn ignores_other_ports_and_other_interfaces() {
        let listeners = [
            listener([127, 0, 0, 1], 9999, 10),
            listener([192, 168, 1, 5], 8080, 11),
        ];
        assert!(pids_on_port(&listeners, 8080).is_empty());
    }

    #[test]
    fn repeated_pid_is_reported_once() {
        let listeners = [
            listener([127, 0, 0, 1], 8080, 42),
            listener([0, 0, 0, 0], 8080, 42),
        ];
        assert_eq!(pids_on_port(&listeners, 8080), vec![42]);
    }

    #[test]
    fn no_listeners_means_no_pids() {
        assert!(pids_on_port(&[], 8080).is_empty());
    }

    #[cfg(windows)]
    #[test]
    fn listener_owner_is_this_process() {
        // A listener opened here belongs to the test process, so its port must map back to it.
        let listener = std::net::TcpListener::bind("127.0.0.1:0").expect("bind");
        let port = listener.local_addr().expect("addr").port();
        assert_eq!(listening_pids(port), Ok(vec![std::process::id()]));
    }
}
