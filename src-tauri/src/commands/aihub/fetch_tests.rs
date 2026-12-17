use std::sync::Arc;

use super::cache::AihubCache;
use super::fetch::{
    cached_bytes, has_answer, network_down_error, readme_url, require_https, run_in_batches,
    validate_model_id, FetchError,
};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

#[test]
fn readme_url_uses_pinned_version_and_id() {
    assert_eq!(
        readme_url("0.65.0", "qwen3_0_6b"),
        "https://raw.githubusercontent.com/qualcomm/ai-hub-models/v0.65.0/src/qai_hub_models/models/qwen3_0_6b/README.md"
    );
}

#[test]
fn model_id_validation_refuses_path_tricks() {
    assert!(validate_model_id("qwen3_0_6b").is_ok());
    assert!(validate_model_id("").is_err());
    assert!(validate_model_id("../secrets").is_err());
    assert!(validate_model_id("a/b").is_err());
    assert!(validate_model_id("a?b=c").is_err());
}

#[test]
fn https_only_for_catalog_urls() {
    assert!(require_https("https://example.com/x.pb").is_ok());
    assert!(require_https("http://example.com/x.pb").is_err());
    assert!(require_https("file:///etc/passwd").is_err());
}

#[test]
fn network_down_only_when_no_read_answered() {
    let none: Vec<Result<u8, FetchError>> = Vec::new();
    assert!(network_down_error(&none).is_none());
    let some_answer: Vec<Result<u8, FetchError>> = vec![
        Err(FetchError::Unreachable("timed out".into())),
        Err(FetchError::Other("HTTP 404".into())),
    ];
    assert!(network_down_error(&some_answer).is_none());
    let all_down: Vec<Result<u8, FetchError>> =
        vec![Err(FetchError::Unreachable("timed out".into()))];
    assert!(matches!(
        network_down_error(&all_down),
        Some(FetchError::Unreachable(_))
    ));
}

#[test]
fn unreachable_error_names_the_ai_hub_and_keeps_the_cause() {
    let text = String::from(FetchError::Unreachable("dns error: no such host".into()));
    assert!(text.starts_with(
        "Could not reach the Qualcomm AI Hub. Check your internet connection. Failed to reach the AI Hub: "
    ));
    assert!(text.ends_with("dns error: no such host"));
    assert_eq!(
        String::from(FetchError::Other("AI Hub returned HTTP 500".into())),
        "AI Hub returned HTTP 500"
    );
}

#[tokio::test]
async fn batches_stop_when_the_first_batch_has_no_answer() {
    let calls = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let counter = calls.clone();
    let reads = run_in_batches(
        (0..20u32).collect(),
        8,
        move |_| {
            counter.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            async { Err::<(), FetchError>(FetchError::Unreachable("down".into())) }
        },
        has_answer,
    )
    .await;
    // One batch of 8 ran; the remaining 12 were never started.
    assert_eq!(calls.load(std::sync::atomic::Ordering::SeqCst), 8);
    assert_eq!(reads.len(), 8);
}

#[tokio::test]
async fn batches_run_to_the_end_when_one_answers() {
    let calls = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let counter = calls.clone();
    let reads = run_in_batches(
        (0..20u32).collect(),
        8,
        move |n| {
            counter.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            async move {
                if n == 0 {
                    Ok(())
                } else {
                    Err(FetchError::Unreachable("down".into()))
                }
            }
        },
        has_answer,
    )
    .await;
    assert_eq!(calls.load(std::sync::atomic::Ordering::SeqCst), 20);
    assert_eq!(reads.len(), 20);
}

/// A local HTTP server that answers every request with `response` and counts the requests.
async fn serve_response(response: &'static str) -> (String, Arc<std::sync::atomic::AtomicUsize>) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind local server");
    let addr = listener.local_addr().expect("local address");
    let hits = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let counter = hits.clone();
    tokio::spawn(async move {
        while let Ok((mut socket, _)) = listener.accept().await {
            counter.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            read_request_head(&mut socket).await;
            let _ = socket.write_all(response.as_bytes()).await;
            let _ = socket.shutdown().await;
        }
    });
    (format!("http://{addr}/model.pb"), hits)
}

/// Reads the request up to the blank line, so the response is not sent over unread input.
async fn read_request_head(socket: &mut tokio::net::TcpStream) {
    let mut head = Vec::new();
    let mut buf = [0u8; 512];
    while !head.windows(4).any(|w| w == b"\r\n\r\n") {
        match socket.read(&mut buf).await {
            Ok(0) | Err(_) => break,
            Ok(n) => head.extend_from_slice(&buf[..n]),
        }
    }
}

fn test_client() -> reqwest::Client {
    // No proxy, so the local server is reached directly.
    reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("test client")
}

#[tokio::test]
async fn failed_read_is_not_cached_so_a_retry_hits_the_network() {
    let (url, hits) = serve_response(
        "HTTP/1.1 500 Internal Server Error\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
    )
    .await;
    let cache = AihubCache::default();
    let client = test_client();
    assert!(matches!(
        cached_bytes(&client, &cache, &url).await,
        Err(FetchError::Other(_))
    ));
    assert!(matches!(
        cached_bytes(&client, &cache, &url).await,
        Err(FetchError::Other(_))
    ));
    assert_eq!(hits.load(std::sync::atomic::Ordering::SeqCst), 2);
    assert!(cache.bodies.lock().expect("bodies lock").is_empty());
}

#[tokio::test]
async fn successful_read_is_cached_for_the_session() {
    let (url, hits) =
        serve_response("HTTP/1.1 200 OK\r\nContent-Length: 3\r\nConnection: close\r\n\r\nabc")
            .await;
    let cache = AihubCache::default();
    let client = test_client();
    let first = cached_bytes(&client, &cache, &url)
        .await
        .expect("first read");
    let second = cached_bytes(&client, &cache, &url)
        .await
        .expect("cached read");
    assert_eq!(first.as_slice(), b"abc");
    assert_eq!(second.as_slice(), b"abc");
    assert_eq!(hits.load(std::sync::atomic::Ordering::SeqCst), 1);
}

#[tokio::test]
async fn refused_connection_is_reported_as_unreachable_and_not_cached() {
    // Bind to get a free port, then drop the listener: nothing answers on it.
    let port = std::net::TcpListener::bind("127.0.0.1:0")
        .expect("bind")
        .local_addr()
        .expect("local address")
        .port();
    let url = format!("http://127.0.0.1:{port}/model.pb");
    let cache = AihubCache::default();
    let err = cached_bytes(&test_client(), &cache, &url)
        .await
        .expect_err("connection refused");
    assert!(matches!(err, FetchError::Unreachable(_)));
    assert!(String::from(err).contains("Failed to reach"));
    assert!(cache.bodies.lock().expect("bodies lock").is_empty());
}
