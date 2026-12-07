use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio::net::TcpListener;
use tokio_tungstenite::{connect_async, tungstenite::Message};
use windhub_server::{build_signaling_router, SignalingAppState};

async fn recv_json(
    stream: &mut tokio_tungstenite::WebSocketStream<
        tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>,
    >,
) -> Value {
    while let Some(Ok(msg)) = stream.next().await {
        if let Message::Text(txt) = msg {
            return serde_json::from_str(&txt).expect("valid signaling JSON");
        }
    }
    panic!("WebSocket closed before expected JSON message");
}

#[tokio::test]
async fn p2p_signaling_end_to_end_handshake_offer_answer_ice_and_disconnect() {
    let state = SignalingAppState::new("");
    let app = build_signaling_router(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();

    tokio::spawn(async move {
        axum::serve(listener, app).await.unwrap();
    });

    let ws_url = format!("ws://{}/p2p", addr);
    let (mut peer_a, _) = connect_async(&ws_url).await.unwrap();
    let (mut peer_b, _) = connect_async(&ws_url).await.unwrap();

    // 1. Peer A registers (protocolVersion 2)
    peer_a
        .send(Message::Text(
            json!({
                "type": "register",
                "name": "Workstation Alpha",
                "deviceId": "dev-alpha",
                "protocolVersion": 2
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();

    let reg_a = recv_json(&mut peer_a).await;
    assert_eq!(reg_a["type"], "registered");
    assert_eq!(reg_a["deviceId"], "dev-alpha");
    let snap_a = recv_json(&mut peer_a).await;
    assert_eq!(snap_a["type"], "devices");

    // 2. Peer B registers -> Peer A gets `device-upsert`
    peer_b
        .send(Message::Text(
            json!({
                "type": "register",
                "name": "Mobile Beta",
                "deviceId": "dev-beta",
                "protocolVersion": 2
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();

    let reg_b = recv_json(&mut peer_b).await;
    assert_eq!(reg_b["type"], "registered");
    let snap_b = recv_json(&mut peer_b).await;
    assert_eq!(snap_b["devices"][0]["id"], "dev-alpha");

    let upsert_on_a = recv_json(&mut peer_a).await;
    assert_eq!(upsert_on_a["type"], "device-upsert");
    assert_eq!(upsert_on_a["device"]["id"], "dev-beta");

    // 3. Peer A requests session with Peer B
    peer_a
        .send(Message::Text(
            json!({
                "type": "request",
                "targetId": "dev-beta",
                "requestId": "req-001",
                "sessionId": "sess-001"
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();

    let req_sent = recv_json(&mut peer_a).await;
    assert_eq!(req_sent["type"], "request-sent");
    let incoming_req = recv_json(&mut peer_b).await;
    assert_eq!(incoming_req["type"], "connection-request");
    assert_eq!(incoming_req["requestId"], "req-001");

    // 4. Peer B accepts -> authorizes WebRTC SDP & ICE relay
    peer_b
        .send(Message::Text(
            json!({
                "type": "respond",
                "requestId": "req-001",
                "sessionId": "sess-001",
                "accepted": true
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();

    let resp_self = recv_json(&mut peer_b).await;
    assert_eq!(resp_self["type"], "response-sent");
    let resp_a = recv_json(&mut peer_a).await;
    assert_eq!(resp_a["type"], "connection-response");
    assert_eq!(resp_a["accepted"], true);
    assert_eq!(resp_a["initiatorId"], "dev-alpha");

    // 5. Offer -> Answer -> ICE -> Disconnect
    peer_a
        .send(Message::Text(
            json!({
                "type": "offer",
                "targetId": "dev-beta",
                "sessionId": "sess-001",
                "signal": "v=0\r\no=mock_sdp_offer"
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();
    let offer_on_b = recv_json(&mut peer_b).await;
    assert_eq!(offer_on_b["type"], "offer");
    assert_eq!(offer_on_b["signal"], "v=0\r\no=mock_sdp_offer");

    peer_b
        .send(Message::Text(
            json!({
                "type": "answer",
                "targetId": "dev-alpha",
                "sessionId": "sess-001",
                "signal": "v=0\r\no=mock_sdp_answer"
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();
    let answer_on_a = recv_json(&mut peer_a).await;
    assert_eq!(answer_on_a["type"], "answer");

    peer_a
        .send(Message::Text(
            json!({
                "type": "ice-candidate",
                "targetId": "dev-beta",
                "sessionId": "sess-001",
                "candidate": { "candidate": "candidate:1 1 UDP 2122252543 192.168.1.2 50000 typ host", "sdpMid": "0", "sdpMLineIndex": 0 }
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();
    let ice_on_b = recv_json(&mut peer_b).await;
    assert_eq!(ice_on_b["type"], "ice-candidate");

    peer_a
        .send(Message::Text(
            json!({
                "type": "disconnect",
                "targetId": "dev-beta",
                "sessionId": "sess-001"
            })
            .to_string()
            .into(),
        ))
        .await
        .unwrap();
    let disc_on_b = recv_json(&mut peer_b).await;
    assert_eq!(disc_on_b["type"], "disconnect");
}
