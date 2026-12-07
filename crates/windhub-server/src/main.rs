use std::net::SocketAddr;
use windhub_server::{build_signaling_router, SignalingAppState};

#[tokio::main]
async fn main() {
    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(10000);
    let allowed_origins = std::env::var("ALLOWED_ORIGINS").unwrap_or_default();

    let state = SignalingAppState::new(&allowed_origins);
    let app = build_signaling_router(state);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener for windhub-server");
    println!(
        "[windhub-server] Rust/Axum P2P WebRTC Signaling listening on http://{}",
        listener.local_addr().unwrap()
    );

    axum::serve(listener, app)
        .await
        .expect("windhub-server terminated unexpectedly");
}
