//! WindHub P2P WebRTC Signaling Server in Rust (Axum + Tokio + WebSocket + Serde).
//! 100% wire-protocol drop-in replacement for `signaling-server/src/index.js`.

use axum::{
    extract::{
        ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, Instant},
};
use tokio::sync::{mpsc, RwLock};
use uuid::Uuid;

pub const MAX_SIGNAL_LENGTH: usize = 64 * 1024;
pub const MAX_MESSAGE_LENGTH: usize = MAX_SIGNAL_LENGTH + 1024;
pub const MAX_NAME_LENGTH: usize = 32;
pub const REQUEST_TTL: Duration = Duration::from_secs(90);
pub const SESSION_TTL: Duration = Duration::from_secs(30 * 60);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeerSummary {
    pub id: String,
    pub name: String,
    pub connection_id: String,
}

#[derive(Debug, Clone)]
struct ConnectedPeer {
    conn_token: Uuid,
    summary: PeerSummary,
    protocol_version: u8,
    tx: mpsc::UnboundedSender<OutboundWsCmd>,
}

#[derive(Debug, Clone)]
enum OutboundWsCmd {
    JsonText(String),
    Close(u16, &'static str),
}

#[derive(Debug, Clone)]
struct PendingRequest {
    request_id: String,
    session_id: String,
    from_id: String,
    to_id: String,
    from_conn_token: Uuid,
    to_conn_token: Uuid,
    from_connection_id: String,
    to_connection_id: String,
    expires_at: Instant,
}

#[derive(Debug, Clone)]
struct ActiveSession {
    session_id: String,
    first_id: String,
    second_id: String,
    first_conn_token: Uuid,
    second_conn_token: Uuid,
    first_connection_id: String,
    second_connection_id: String,
    initiator_id: String,
    expires_at: Instant,
}

#[derive(Default)]
struct SignalingHub {
    peers_by_token: HashMap<Uuid, ConnectedPeer>,
    token_by_device_id: HashMap<String, Uuid>,
    requests: HashMap<String, PendingRequest>,
    sessions: HashMap<String, ActiveSession>,
    active_sessions_by_pair: HashMap<String, String>,
}

#[derive(Clone)]
pub struct SignalingAppState {
    hub: Arc<RwLock<SignalingHub>>,
    allowed_origins: Arc<Vec<String>>,
}

impl SignalingAppState {
    pub fn new(allowed_origins_csv: &str) -> Self {
        let allowed: Vec<String> = allowed_origins_csv
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
        let state = Self {
            hub: Arc::new(RwLock::new(SignalingHub::default())),
            allowed_origins: Arc::new(allowed),
        };
        state.spawn_cleanup_worker();
        state
    }

    fn spawn_cleanup_worker(&self) {
        let hub = Arc::clone(&self.hub);
        tokio::spawn(async move {
            let mut ticker = tokio::time::interval(Duration::from_secs(15));
            loop {
                ticker.tick().await;
                let now = Instant::now();
                let mut guard = hub.write().await;

                let expired_reqs: Vec<String> = guard
                    .requests
                    .iter()
                    .filter(|(_, r)| r.expires_at <= now)
                    .map(|(id, _)| id.clone())
                    .collect();
                for req_id in expired_reqs {
                    if let Some(pending) = guard.requests.remove(&req_id) {
                        let msg = json!({
                            "type": "request-expired",
                            "requestId": req_id,
                            "sessionId": pending.session_id,
                            "reason": "timeout"
                        })
                        .to_string();
                        send_to_token(&guard, pending.from_conn_token, &msg);
                        send_to_token(&guard, pending.to_conn_token, &msg);
                    }
                }

                let expired_sessions: Vec<String> = guard
                    .sessions
                    .iter()
                    .filter(|(_, s)| s.expires_at <= now)
                    .map(|(id, _)| id.clone())
                    .collect();
                for sid in expired_sessions {
                    remove_session_inner(&mut guard, &sid, None, None);
                }
            }
        });
    }
}

pub fn build_signaling_router(state: SignalingAppState) -> Router {
    Router::new()
        .route("/", get(root_info_handler))
        .route("/health", get(health_handler))
        .route("/p2p", get(ws_upgrade_handler))
        .with_state(state)
}

async fn health_handler() -> impl IntoResponse {
    (
        StatusCode::OK,
        [("cache-control", "no-store")],
        Json(json!({ "ok": true, "runtime": "rust-axum-tokio" })),
    )
}

async fn root_info_handler(headers: HeaderMap) -> impl IntoResponse {
    let host = headers
        .get("host")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("windhub-p2p-signaling.onrender.com");
    (
        StatusCode::OK,
        [("cache-control", "no-store")],
        Json(json!({
            "ok": true,
            "service": "WindHub P2P WebRTC Signaling Server (Rust/Axum)",
            "status": "online",
            "websocket": format!("wss://{}/p2p", host),
            "healthCheck": "/health"
        })),
    )
}

async fn ws_upgrade_handler(
    headers: HeaderMap,
    ws: WebSocketUpgrade,
    State(state): State<SignalingAppState>,
) -> Response {
    if !state.allowed_origins.is_empty() {
        let origin = headers
            .get("origin")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        if !state.allowed_origins.iter().any(|a| a == origin) {
            return (StatusCode::FORBIDDEN, "Origin not allowed").into_response();
        }
    }

    ws.max_message_size(MAX_MESSAGE_LENGTH)
        .on_upgrade(move |socket| handle_ws_connection(socket, state))
}

fn clean_device_name(raw: Option<&str>) -> String {
    let Some(s) = raw else {
        return String::new();
    };
    let filtered: String = s.chars().filter(|c| !c.is_control()).collect();
    filtered.trim().chars().take(MAX_NAME_LENGTH).collect()
}

fn is_valid_identifier(val: Option<&str>) -> Option<String> {
    let v = val?.trim();
    if v.is_empty() || v.len() > 128 {
        return None;
    }
    if v.chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | ':' | '-'))
    {
        Some(v.to_string())
    } else {
        None
    }
}

fn is_valid_ice_candidate(val: &Value) -> bool {
    if val.is_null() {
        return true;
    }
    let Some(obj) = val.as_object() else {
        return false;
    };
    let Some(cand_str) = obj.get("candidate").and_then(Value::as_str) else {
        return false;
    };
    if cand_str.len() > 4096 {
        return false;
    }

    let ok_mid = match obj.get("sdpMid") {
        None | Some(Value::Null) => true,
        Some(Value::String(s)) => s.len() <= 256,
        _ => false,
    };
    let ok_idx = match obj.get("sdpMLineIndex") {
        None | Some(Value::Null) => true,
        Some(Value::Number(n)) => n.as_u64().is_some(),
        _ => false,
    };
    let ok_ufrag = match obj.get("usernameFragment") {
        None | Some(Value::Null) => true,
        Some(Value::String(s)) => s.len() <= 256,
        _ => false,
    };
    ok_mid && ok_idx && ok_ufrag
}

fn make_pair_key(a: &str, b: &str) -> String {
    if a <= b {
        format!("{}\0{}", a, b)
    } else {
        format!("{}\0{}", b, a)
    }
}

fn rate_limit_for_type(msg_type: &str) -> usize {
    match msg_type {
        "register" => 5,
        "request" => 12,
        "respond" => 24,
        "cancel" => 24,
        "offer" => 12,
        "answer" => 12,
        "ice-candidate" => 240,
        "ice-restart-request" => 12,
        "disconnect" => 24,
        _ => 30,
    }
}

fn send_to_token(hub: &SignalingHub, token: Uuid, text: &str) {
    if let Some(peer) = hub.peers_by_token.get(&token) {
        let _ = peer.tx.send(OutboundWsCmd::JsonText(text.to_string()));
    }
}

fn send_device_snapshot(hub: &SignalingHub, target_token: Uuid) {
    let Some(own) = hub.peers_by_token.get(&target_token) else {
        return;
    };
    let devices: Vec<&PeerSummary> = hub
        .peers_by_token
        .values()
        .filter(|p| p.summary.id != own.summary.id)
        .map(|p| &p.summary)
        .collect();
    let payload = json!({
        "type": "devices",
        "devices": devices
    })
    .to_string();
    let _ = own.tx.send(OutboundWsCmd::JsonText(payload));
}

fn broadcast_device_change(hub: &SignalingHub, v2_msg: &Value, except_token: Option<Uuid>) {
    let v2_str = v2_msg.to_string();
    let tokens: Vec<(Uuid, u8)> = hub
        .peers_by_token
        .iter()
        .filter(|(&tok, _)| Some(tok) != except_token)
        .map(|(&tok, p)| (tok, p.protocol_version))
        .collect();
    for (tok, ver) in tokens {
        if ver >= 2 {
            send_to_token(hub, tok, &v2_str);
        } else {
            send_device_snapshot(hub, tok);
        }
    }
}

fn remove_session_inner(
    hub: &mut SignalingHub,
    session_id: &str,
    closed_token: Option<Uuid>,
    reason: Option<&str>,
) {
    let Some(session) = hub.sessions.remove(session_id) else {
        return;
    };
    let pair_key = make_pair_key(&session.first_id, &session.second_id);
    if hub.active_sessions_by_pair.get(&pair_key).map(String::as_str) == Some(session_id) {
        hub.active_sessions_by_pair.remove(&pair_key);
    }
    if let Some(reason_str) = reason {
        let peer_token = if Some(session.first_conn_token) == closed_token {
            session.second_conn_token
        } else {
            session.first_conn_token
        };
        let msg = json!({
            "type": "session-interrupted",
            "sessionId": session.session_id,
            "reason": reason_str
        })
        .to_string();
        send_to_token(hub, peer_token, &msg);
    }
}

fn remove_peer_inner(hub: &mut SignalingHub, conn_token: Uuid, broadcast_leave: bool) {
    let Some(peer) = hub.peers_by_token.remove(&conn_token) else {
        return;
    };
    let is_current = hub.token_by_device_id.get(&peer.summary.id) == Some(&conn_token);
    if is_current {
        hub.token_by_device_id.remove(&peer.summary.id);
    }

    let affected_reqs: Vec<String> = hub
        .requests
        .iter()
        .filter(|(_, r)| r.from_conn_token == conn_token || r.to_conn_token == conn_token)
        .map(|(id, _)| id.clone())
        .collect();
    for req_id in affected_reqs {
        if let Some(pending) = hub.requests.remove(&req_id) {
            let msg = json!({
                "type": "request-expired",
                "requestId": req_id,
                "sessionId": pending.session_id,
                "reason": "disconnected"
            })
            .to_string();
            send_to_token(hub, pending.from_conn_token, &msg);
            send_to_token(hub, pending.to_conn_token, &msg);
        }
    }

    let affected_sessions: Vec<String> = hub
        .sessions
        .iter()
        .filter(|(_, s)| s.first_conn_token == conn_token || s.second_conn_token == conn_token)
        .map(|(id, _)| id.clone())
        .collect();
    for sid in affected_sessions {
        remove_session_inner(hub, &sid, Some(conn_token), Some("disconnected"));
    }

    if is_current && broadcast_leave {
        broadcast_device_change(
            hub,
            &json!({
                "type": "device-left",
                "deviceId": peer.summary.id,
                "connectionId": peer.summary.connection_id
            }),
            Some(conn_token),
        );
    }
}

async fn handle_ws_connection(socket: WebSocket, state: SignalingAppState) {
    let conn_token = Uuid::new_v4();
    let (mut ws_tx, mut ws_rx) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<OutboundWsCmd>();

    let writer_task = tokio::spawn(async move {
        let mut ping_interval = tokio::time::interval(Duration::from_secs(30));
        ping_interval.tick().await;
        loop {
            tokio::select! {
                cmd = rx.recv() => {
                    match cmd {
                        Some(OutboundWsCmd::JsonText(txt)) => {
                            if ws_tx.send(Message::Text(txt.into())).await.is_err() {
                                break;
                            }
                        }
                        Some(OutboundWsCmd::Close(code, reason)) => {
                            let _ = ws_tx.send(Message::Close(Some(CloseFrame {
                                code,
                                reason: reason.into(),
                            }))).await;
                            break;
                        }
                        None => break,
                    }
                }
                _ = ping_interval.tick() => {
                    if ws_tx.send(Message::Ping(Vec::new().into())).await.is_err() {
                        break;
                    }
                }
            }
        }
    });

    let mut rate_buckets: HashMap<String, Vec<Instant>> = HashMap::new();

    while let Some(Ok(frame)) = ws_rx.next().await {
        let raw_text = match frame {
            Message::Text(t) => t.to_string(),
            Message::Binary(b) => match String::from_utf8(b.to_vec()) {
                Ok(s) => s,
                Err(_) => {
                    let _ = tx.send(OutboundWsCmd::JsonText(
                        json!({ "type": "error", "message": "Thông điệp không hợp lệ." }).to_string(),
                    ));
                    continue;
                }
            },
            Message::Close(_) => break,
            Message::Ping(_) | Message::Pong(_) => continue,
        };

        if raw_text.len() > MAX_MESSAGE_LENGTH {
            let _ = tx.send(OutboundWsCmd::JsonText(
                json!({ "type": "error", "message": "Thông điệp vượt quá giới hạn kích thước." })
                    .to_string(),
            ));
            continue;
        }

        let parsed: Value = match serde_json::from_str(&raw_text) {
            Ok(v) => v,
            Err(_) => {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Thông điệp không hợp lệ." }).to_string(),
                ));
                continue;
            }
        };

        let Some(obj) = parsed.as_object() else {
            let _ = tx.send(OutboundWsCmd::JsonText(
                json!({ "type": "error", "message": "Thông điệp không hợp lệ." }).to_string(),
            ));
            continue;
        };
        let Some(msg_type) = obj.get("type").and_then(Value::as_str) else {
            let _ = tx.send(OutboundWsCmd::JsonText(
                json!({ "type": "error", "message": "Thông điệp không hợp lệ." }).to_string(),
            ));
            continue;
        };

        let now = Instant::now();
        let limit = rate_limit_for_type(msg_type);
        let bucket = rate_buckets.entry(msg_type.to_string()).or_default();
        bucket.retain(|&ts| now.duration_since(ts) < Duration::from_secs(60));
        if bucket.len() >= limit {
            let _ = tx.send(OutboundWsCmd::JsonText(
                json!({
                    "type": "error",
                    "message": "Quá nhiều yêu cầu loại này. Vui lòng thử lại sau."
                })
                .to_string(),
            ));
            continue;
        }
        bucket.push(now);

        let should_break = process_signaling_message(&state, conn_token, &tx, msg_type, obj, now).await;
        if should_break {
            break;
        }
    }

    {
        let mut hub = state.hub.write().await;
        remove_peer_inner(&mut hub, conn_token, true);
    }
    writer_task.abort();
}

async fn process_signaling_message(
    state: &SignalingAppState,
    conn_token: Uuid,
    tx: &mpsc::UnboundedSender<OutboundWsCmd>,
    msg_type: &str,
    obj: &serde_json::Map<String, Value>,
    now: Instant,
) -> bool {
    let mut hub = state.hub.write().await;
    let existing_peer = hub.peers_by_token.get(&conn_token).cloned();

    if existing_peer.is_none() {
        if msg_type != "register" {
            let _ = tx.send(OutboundWsCmd::JsonText(
                json!({ "type": "error", "message": "Cần đăng ký tên thiết bị trước." })
                    .to_string(),
            ));
            let _ = tx.send(OutboundWsCmd::Close(1008, "register required"));
            return true;
        }

        let name = clean_device_name(obj.get("name").and_then(Value::as_str));
        if name.is_empty() {
            let _ = tx.send(OutboundWsCmd::JsonText(
                json!({ "type": "error", "message": "Tên thiết bị không hợp lệ." }).to_string(),
            ));
            let _ = tx.send(OutboundWsCmd::Close(1008, "invalid name"));
            return true;
        }

        let device_id = is_valid_identifier(obj.get("deviceId").and_then(Value::as_str))
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        if let Some(&old_token) = hub.token_by_device_id.get(&device_id) {
            if old_token != conn_token {
                if let Some(old_peer) = hub.peers_by_token.get(&old_token) {
                    let _ = old_peer
                        .tx
                        .send(OutboundWsCmd::Close(4001, "device connection replaced"));
                }
                remove_peer_inner(&mut hub, old_token, false);
            }
        }

        let proto_ver = if obj.get("protocolVersion").and_then(Value::as_u64) == Some(2) {
            2
        } else {
            1
        };
        let connection_id = Uuid::new_v4().to_string();
        let summary = PeerSummary {
            id: device_id.clone(),
            name,
            connection_id: connection_id.clone(),
        };

        hub.peers_by_token.insert(
            conn_token,
            ConnectedPeer {
                conn_token,
                summary: summary.clone(),
                protocol_version: proto_ver,
                tx: tx.clone(),
            },
        );
        hub.token_by_device_id.insert(device_id.clone(), conn_token);

        let _ = tx.send(OutboundWsCmd::JsonText(
            json!({
                "type": "registered",
                "deviceId": device_id,
                "connectionId": connection_id
            })
            .to_string(),
        ));
        send_device_snapshot(&hub, conn_token);
        broadcast_device_change(
            &hub,
            &json!({
                "type": "device-upsert",
                "device": summary
            }),
            Some(conn_token),
        );
        return false;
    }

    let peer = existing_peer.unwrap();

    match msg_type {
        "request" => {
            let Some(target_id) = is_valid_identifier(obj.get("targetId").and_then(Value::as_str))
            else {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Thiết bị đích không hợp lệ." }).to_string(),
                ));
                return false;
            };
            let target = hub
                .token_by_device_id
                .get(&target_id)
                .and_then(|tok| hub.peers_by_token.get(tok))
                .cloned();
            let Some(target) = target else {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Thiết bị đó không còn trực tuyến." })
                        .to_string(),
                ));
                return false;
            };
            if target.summary.id == peer.summary.id {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Thiết bị đó không còn trực tuyến." })
                        .to_string(),
                ));
                return false;
            }

            let pair_key = make_pair_key(&peer.summary.id, &target.summary.id);
            if hub.active_sessions_by_pair.contains_key(&pair_key) {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({
                        "type": "error",
                        "message": "Đã có phiên kết nối đang hoạt động với thiết bị này."
                    })
                    .to_string(),
                ));
                return false;
            }

            let request_id = is_valid_identifier(obj.get("requestId").and_then(Value::as_str))
                .unwrap_or_else(|| Uuid::new_v4().to_string());
            let requested_session_id =
                is_valid_identifier(obj.get("sessionId").and_then(Value::as_str))
                    .unwrap_or_else(|| Uuid::new_v4().to_string());

            if let Some(existing_req) = hub
                .requests
                .values()
                .find(|r| r.from_id == peer.summary.id && r.to_id == target.summary.id)
            {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({
                        "type": "request-sent",
                        "requestId": existing_req.request_id,
                        "sessionId": existing_req.session_id,
                        "to": target.summary
                    })
                    .to_string(),
                ));
                return false;
            }

            let session_in_use = hub.sessions.contains_key(&requested_session_id)
                || hub
                    .requests
                    .values()
                    .any(|r| r.session_id == requested_session_id);
            if hub.requests.contains_key(&request_id) || session_in_use {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Mã yêu cầu kết nối đã được sử dụng." })
                        .to_string(),
                ));
                return false;
            }

            // Simultaneous request tie-breaking
            let conflict_id = hub
                .requests
                .iter()
                .find(|(_, r)| r.from_id == target.summary.id && r.to_id == peer.summary.id)
                .map(|(id, _)| id.clone());
            if let Some(other_req_id) = conflict_id {
                if let Some(other_pending) = hub.requests.remove(&other_req_id) {
                    let session_id = other_pending.session_id;
                    let initiator_id = if peer.summary.id < target.summary.id {
                        peer.summary.id.clone()
                    } else {
                        target.summary.id.clone()
                    };
                    hub.sessions.insert(
                        session_id.clone(),
                        ActiveSession {
                            session_id: session_id.clone(),
                            first_id: peer.summary.id.clone(),
                            second_id: target.summary.id.clone(),
                            first_conn_token: peer.conn_token,
                            second_conn_token: target.conn_token,
                            first_connection_id: peer.summary.connection_id.clone(),
                            second_connection_id: target.summary.connection_id.clone(),
                            initiator_id: initiator_id.clone(),
                            expires_at: now + SESSION_TTL,
                        },
                    );
                    hub.active_sessions_by_pair.insert(pair_key, session_id.clone());

                    send_to_token(
                        &hub,
                        other_pending.from_conn_token,
                        &json!({
                            "type": "connection-response",
                            "requestId": other_req_id,
                            "accepted": true,
                            "simultaneous": true,
                            "initiatorId": initiator_id,
                            "sessionId": session_id,
                            "from": peer.summary
                        })
                        .to_string(),
                    );
                    send_to_token(
                        &hub,
                        conn_token,
                        &json!({
                            "type": "connection-response",
                            "requestId": request_id,
                            "accepted": true,
                            "simultaneous": true,
                            "initiatorId": initiator_id,
                            "sessionId": session_id,
                            "from": target.summary
                        })
                        .to_string(),
                    );
                    return false;
                }
            }

            hub.requests.insert(
                request_id.clone(),
                PendingRequest {
                    request_id: request_id.clone(),
                    session_id: requested_session_id.clone(),
                    from_id: peer.summary.id.clone(),
                    to_id: target.summary.id.clone(),
                    from_conn_token: peer.conn_token,
                    to_conn_token: target.conn_token,
                    from_connection_id: peer.summary.connection_id.clone(),
                    to_connection_id: target.summary.connection_id.clone(),
                    expires_at: now + REQUEST_TTL,
                },
            );
            send_to_token(
                &hub,
                target.conn_token,
                &json!({
                    "type": "connection-request",
                    "requestId": request_id,
                    "sessionId": requested_session_id,
                    "from": peer.summary
                })
                .to_string(),
            );
            let _ = tx.send(OutboundWsCmd::JsonText(
                json!({
                    "type": "request-sent",
                    "requestId": request_id,
                    "sessionId": requested_session_id,
                    "to": target.summary
                })
                .to_string(),
            ));
        }

        "respond" => {
            let req_id_opt = is_valid_identifier(obj.get("requestId").and_then(Value::as_str));
            let accepted_opt = obj.get("accepted").and_then(Value::as_bool);
            let (Some(req_id), Some(accepted)) = (req_id_opt, accepted_opt) else {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Phản hồi yêu cầu không hợp lệ." })
                        .to_string(),
                ));
                return false;
            };

            let valid_pending = hub.requests.get(&req_id).cloned().filter(|p| {
                let session_matches = match obj.get("sessionId").and_then(Value::as_str) {
                    None => true,
                    Some(s) => s == p.session_id,
                };
                p.to_conn_token == conn_token
                    && p.to_connection_id == peer.summary.connection_id
                    && p.expires_at > now
                    && session_matches
            });

            let Some(pending) = valid_pending else {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Yêu cầu kết nối đã hết hạn." }).to_string(),
                ));
                return false;
            };

            let requester = hub
                .peers_by_token
                .get(&pending.from_conn_token)
                .cloned()
                .filter(|r| r.summary.connection_id == pending.from_connection_id);
            let Some(requester) = requester else {
                hub.requests.remove(&req_id);
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Thiết bị yêu cầu đã ngoại tuyến." })
                        .to_string(),
                ));
                return false;
            };

            hub.requests.remove(&req_id);
            let initiator_id = pending.from_id.clone();
            if accepted {
                let pair_key = make_pair_key(&requester.summary.id, &peer.summary.id);
                hub.sessions.insert(
                    pending.session_id.clone(),
                    ActiveSession {
                        session_id: pending.session_id.clone(),
                        first_id: requester.summary.id.clone(),
                        second_id: peer.summary.id.clone(),
                        first_conn_token: requester.conn_token,
                        second_conn_token: peer.conn_token,
                        first_connection_id: requester.summary.connection_id.clone(),
                        second_connection_id: peer.summary.connection_id.clone(),
                        initiator_id: initiator_id.clone(),
                        expires_at: now + SESSION_TTL,
                    },
                );
                hub.active_sessions_by_pair
                    .insert(pair_key, pending.session_id.clone());
            }

            let mut resp_to_req = json!({
                "type": "connection-response",
                "requestId": req_id,
                "accepted": accepted,
                "sessionId": pending.session_id,
                "from": peer.summary
            });
            let mut resp_to_self = json!({
                "type": "response-sent",
                "requestId": req_id,
                "accepted": accepted,
                "sessionId": pending.session_id,
                "from": requester.summary
            });
            if accepted {
                resp_to_req["initiatorId"] = Value::String(initiator_id.clone());
                resp_to_self["initiatorId"] = Value::String(initiator_id);
            }

            send_to_token(&hub, requester.conn_token, &resp_to_req.to_string());
            let _ = tx.send(OutboundWsCmd::JsonText(resp_to_self.to_string()));
        }

        "offer" | "answer" | "ice-candidate" | "ice-restart-request" => {
            let sid = is_valid_identifier(obj.get("sessionId").and_then(Value::as_str));
            let tid = is_valid_identifier(obj.get("targetId").and_then(Value::as_str));
            let (Some(sid), Some(tid)) = (sid, tid) else {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Không thể chuyển thông tin kết nối đến thiết bị." }).to_string(),
                ));
                return false;
            };

            let Some(session) = hub.sessions.get(&sid).cloned() else {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Không thể chuyển thông tin kết nối đến thiết bị." }).to_string(),
                ));
                return false;
            };

            let sender_is_first = session.first_conn_token == conn_token
                && session.first_connection_id == peer.summary.connection_id;
            let sender_is_second = session.second_conn_token == conn_token
                && session.second_connection_id == peer.summary.connection_id;
            let (target_token, expected_target_id) = if sender_is_first {
                (Some(session.second_conn_token), Some(session.second_id.as_str()))
            } else if sender_is_second {
                (Some(session.first_conn_token), Some(session.first_id.as_str()))
            } else {
                (None, None)
            };

            let valid_signal = match msg_type {
                "ice-candidate" => {
                    let cand = obj.get("candidate").unwrap_or(&Value::Null);
                    let ufrag_ok = match obj.get("usernameFragment") {
                        None | Some(Value::Null) => true,
                        Some(Value::String(s)) => s.len() <= 256,
                        _ => false,
                    };
                    is_valid_ice_candidate(cand) && ufrag_ok
                }
                "ice-restart-request" => true,
                _ => obj
                    .get("signal")
                    .and_then(Value::as_str)
                    .map(|s| !s.is_empty() && s.len() <= MAX_SIGNAL_LENGTH)
                    .unwrap_or(false),
            };

            let target_exists = target_token
                .and_then(|tok| hub.peers_by_token.get(&tok))
                .is_some();
            if !target_exists
                || expected_target_id != Some(tid.as_str())
                || session.expires_at <= now
                || !valid_signal
            {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Không thể chuyển thông tin kết nối đến thiết bị." }).to_string(),
                ));
                return false;
            }

            if msg_type == "offer" && session.initiator_id != peer.summary.id {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Chỉ thiết bị khởi tạo phiên được gửi Offer." }).to_string(),
                ));
                return false;
            }
            if msg_type == "answer" && session.initiator_id == peer.summary.id {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Offerer không được gửi Answer." })
                        .to_string(),
                ));
                return false;
            }
            if msg_type == "ice-restart-request"
                && (session.initiator_id == peer.summary.id || tid != session.initiator_id)
            {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Yêu cầu khởi động lại ICE không hợp lệ." }).to_string(),
                ));
                return false;
            }

            if let Some(mut_sess) = hub.sessions.get_mut(&sid) {
                mut_sess.expires_at = now + SESSION_TTL;
            }

            let mut forward = json!({
                "type": msg_type,
                "from": peer.summary,
                "sessionId": sid
            });
            if msg_type == "ice-candidate" {
                forward["candidate"] = obj.get("candidate").cloned().unwrap_or(Value::Null);
                forward["usernameFragment"] =
                    obj.get("usernameFragment").cloned().unwrap_or(Value::Null);
            } else if msg_type == "offer" || msg_type == "answer" {
                forward["signal"] = obj.get("signal").cloned().unwrap_or(Value::Null);
            }
            send_to_token(&hub, target_token.unwrap(), &forward.to_string());
        }

        "cancel" => {
            let req_id = is_valid_identifier(obj.get("requestId").and_then(Value::as_str));
            let sess_id = obj.get("sessionId").and_then(Value::as_str);
            let valid = req_id.as_ref().and_then(|id| hub.requests.get(id)).filter(|p| {
                p.from_conn_token == conn_token && Some(p.session_id.as_str()) == sess_id
            });
            let Some(pending) = valid.cloned() else {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Không thể hủy yêu cầu kết nối này." })
                        .to_string(),
                ));
                return false;
            };
            hub.requests.remove(&pending.request_id);
            let cancel_msg = json!({
                "type": "request-cancelled",
                "requestId": pending.request_id,
                "sessionId": pending.session_id,
                "from": peer.summary
            })
            .to_string();
            send_to_token(&hub, pending.to_conn_token, &cancel_msg);
            let _ = tx.send(OutboundWsCmd::JsonText(cancel_msg));
        }

        "disconnect" => {
            let sid = is_valid_identifier(obj.get("sessionId").and_then(Value::as_str));
            let tid = obj.get("targetId").and_then(Value::as_str);
            let valid_sess = sid.as_ref().and_then(|id| hub.sessions.get(id)).cloned().filter(|s| {
                let owns = (s.first_conn_token == conn_token && s.first_id == peer.summary.id)
                    || (s.second_conn_token == conn_token && s.second_id == peer.summary.id);
                let expected_target = if s.first_id == peer.summary.id {
                    s.second_id.as_str()
                } else {
                    s.first_id.as_str()
                };
                owns && tid == Some(expected_target)
            });
            let Some(session) = valid_sess else {
                let _ = tx.send(OutboundWsCmd::JsonText(
                    json!({ "type": "error", "message": "Không thể đóng phiên kết nối này." })
                        .to_string(),
                ));
                return false;
            };
            remove_session_inner(&mut hub, &session.session_id, None, None);
            let other_tok = if session.first_conn_token == conn_token {
                session.second_conn_token
            } else {
                session.first_conn_token
            };
            send_to_token(
                &hub,
                other_tok,
                &json!({
                    "type": "disconnect",
                    "from": peer.summary,
                    "sessionId": session.session_id
                })
                .to_string(),
            );
        }

        _ => {
            let _ = tx.send(OutboundWsCmd::JsonText(
                json!({ "type": "error", "message": "Loại thông điệp không được hỗ trợ." })
                    .to_string(),
            ));
        }
    }

    false
}
