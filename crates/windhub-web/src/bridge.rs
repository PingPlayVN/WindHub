//! Typed WASM <-> Host Browser interop bindings (`window.__WINDHUB_BRIDGE__` + Web APIs).

use serde::{Deserialize, Serialize};
use wasm_bindgen::{prelude::*, JsCast};
use wasm_bindgen_futures::JsFuture;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = getEnvConfigJson)]
    fn js_get_env_config_json() -> String;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = getFilesStatsJson)]
    fn js_get_files_stats_json() -> String;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = getPwaStateJson)]
    fn js_get_pwa_state_json() -> String;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = triggerPwaInstall, catch)]
    fn js_trigger_pwa_install() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = toggleErudaConsole)]
    pub fn toggle_eruda_console() -> String;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = nativeShareUrl, catch)]
    fn js_native_share_url(title: &str, text: &str, url: &str) -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = copyTextSafe, catch)]
    fn js_copy_text_safe(text: &str) -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = readClipboardText, catch)]
    fn js_read_clipboard_text() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = getAuthSnapshotJson)]
    fn js_get_auth_snapshot_json() -> String;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = getThemeSnapshotJson)]
    fn js_get_theme_snapshot_json() -> String;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = updateThemeSettings)]
    fn js_update_theme_settings(
        theme_mode: &str,
        liquid_glass: bool,
        motion_level: &str,
        mobile_swipe: bool,
    ) -> String;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = signInWithGooglePopup, catch)]
    fn js_sign_in_google() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = signOutFirebase, catch)]
    fn js_sign_out_firebase() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = getFirebaseIdToken, catch)]
    fn js_get_firebase_id_token() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = navigateSpa)]
    pub fn navigate_spa(target_path: &str);

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = downloadTextBlob)]
    pub fn download_text_blob(filename: &str, mime_type: &str, content: &str);

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = sampleImageRgba, catch)]
    fn js_sample_image_rgba(
        image_src: &str,
        target_width: usize,
        target_height: usize,
    ) -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = exportAsciiCanvasPng)]
    pub fn export_ascii_canvas_png(
        filename: &str,
        ascii_text: &str,
        colors_rgb: &[u8],
        columns: usize,
        colorize: bool,
        bg_hex: &str,
    );

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = exportAsciiSvgOrHtml)]
    pub fn export_ascii_svg_or_html(
        format: &str,
        filename: &str,
        ascii_text: &str,
        colors_rgb: &[u8],
        columns: usize,
        colorize: bool,
        bg_hex: &str,
    );

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = mountIsolatedReactRoute, catch)]
    fn js_mount_isolated_react_route(
        container_id: &str,
        route_key: &str,
    ) -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = unmountIsolatedReactRoute)]
    pub fn unmount_isolated_react_route(container_id: &str);

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = prefetchIsolatedReactRoute)]
    pub fn prefetch_isolated_react_route(route_key: &str);

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = adminListUsersJson, catch)]
    fn js_admin_list_users_json() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = adminExecuteCommandJson, catch)]
    fn js_admin_execute_command_json(raw_command: &str) -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = getWebPushStateJson, catch)]
    fn js_get_web_push_state_json() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = subscribeWebPushJson, catch)]
    fn js_subscribe_web_push_json() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = unsubscribeWebPushJson, catch)]
    fn js_unsubscribe_web_push_json() -> Result<js_sys::Promise, JsValue>;

    #[wasm_bindgen(js_namespace = ["window", "__WINDHUB_BRIDGE__"], js_name = adminBroadcastWebPushJson, catch)]
    fn js_admin_broadcast_web_push_json(
        title: &str,
        body: &str,
        url: &str,
    ) -> Result<js_sys::Promise, JsValue>;
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct EnvConfig {
    pub locket_streak_worker_url: String,
    pub locket_celeb_worker_url: String,
    pub facebook_worker_url: String,
    pub site_origin: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AuthSnapshot {
    pub signed_in: bool,
    pub loading: bool,
    pub uid: String,
    pub email: String,
    pub display_name: String,
    pub photo_url: String,
    pub is_admin: bool,
    pub wallet_balance: i64,
}

fn default_mobile_swipe() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct ThemeSnapshot {
    pub theme_mode: String,
    pub resolved_theme: String,
    pub liquid_glass: bool,
    pub motion_level: String,
    #[serde(default = "default_mobile_swipe")]
    pub mobile_swipe: bool,
}

impl Default for ThemeSnapshot {
    fn default() -> Self {
        Self {
            theme_mode: "dark".to_string(),
            resolved_theme: "dark".to_string(),
            liquid_glass: false,
            motion_level: "full".to_string(),
            mobile_swipe: true,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct RecentCloudFile {
    pub id: String,
    pub name: String,
    pub file_type: String,
    pub thumbnail_url: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct FilesStatsSnapshot {
    pub loading: bool,
    pub error: String,
    pub total: usize,
    pub image: usize,
    pub document: usize,
    pub video: usize,
    pub raw: usize,
    pub recent_files: Vec<RecentCloudFile>,
}

impl Default for FilesStatsSnapshot {
    fn default() -> Self {
        Self {
            loading: true,
            error: String::new(),
            total: 0,
            image: 0,
            document: 0,
            video: 0,
            raw: 0,
            recent_files: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct PwaStateSnapshot {
    pub can_install: bool,
    pub is_installed: bool,
}

pub fn read_env_config() -> EnvConfig {
    serde_json::from_str(&js_get_env_config_json()).unwrap_or(EnvConfig {
        locket_streak_worker_url: "https://locketwindhub-backend.onrender.com".to_string(),
        locket_celeb_worker_url: "https://locketwindhub-sendrequest-backend.onrender.com".to_string(),
        facebook_worker_url: String::new(),
        site_origin: "https://windhub.vercel.app".to_string(),
    })
}

pub fn read_files_stats_snapshot() -> FilesStatsSnapshot {
    serde_json::from_str(&js_get_files_stats_json()).unwrap_or_default()
}

pub fn read_pwa_state_snapshot() -> PwaStateSnapshot {
    serde_json::from_str(&js_get_pwa_state_json()).unwrap_or_default()
}

pub async fn prompt_pwa_install() -> String {
    if let Ok(p) = js_trigger_pwa_install() {
        if let Ok(v) = JsFuture::from(p).await {
            return v.as_string().unwrap_or_else(|| "manual".to_string());
        }
    }
    "manual".to_string()
}

pub async fn share_or_copy_url(title: &str, text: &str, url: &str) -> String {
    if let Ok(p) = js_native_share_url(title, text, url) {
        if let Ok(v) = JsFuture::from(p).await {
            return v.as_string().unwrap_or_else(|| "copied".to_string());
        }
    }
    copy_to_clipboard(url);
    "copied".to_string()
}

pub async fn paste_clipboard_text() -> String {
    if let Ok(p) = js_read_clipboard_text() {
        if let Ok(v) = JsFuture::from(p).await {
            return v.as_string().unwrap_or_default();
        }
    }
    String::new()
}

pub fn read_auth_snapshot() -> AuthSnapshot {
    serde_json::from_str(&js_get_auth_snapshot_json()).unwrap_or_default()
}

pub fn read_theme_snapshot() -> ThemeSnapshot {
    serde_json::from_str(&js_get_theme_snapshot_json()).unwrap_or_default()
}

pub fn set_theme_settings(
    mode: &str,
    glass: bool,
    motion: &str,
    mobile_swipe: bool,
) -> ThemeSnapshot {
    let raw = js_update_theme_settings(mode, glass, motion, mobile_swipe);
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn reset_appearance_settings() -> ThemeSnapshot {
    let raw = js_update_theme_settings("reset", false, "full", true);
    serde_json::from_str(&raw).unwrap_or_default()
}

pub async fn sign_in_google() -> Result<AuthSnapshot, String> {
    let promise = js_sign_in_google().map_err(js_err_to_string)?;
    let val = JsFuture::from(promise).await.map_err(js_err_to_string)?;
    let json_str = val.as_string().unwrap_or_default();
    Ok(serde_json::from_str(&json_str).unwrap_or_default())
}

pub async fn sign_out_user() -> Result<AuthSnapshot, String> {
    let promise = js_sign_out_firebase().map_err(js_err_to_string)?;
    let val = JsFuture::from(promise).await.map_err(js_err_to_string)?;
    let json_str = val.as_string().unwrap_or_default();
    Ok(serde_json::from_str(&json_str).unwrap_or_default())
}

pub async fn fetch_firebase_id_token() -> Result<String, String> {
    let promise = js_get_firebase_id_token().map_err(js_err_to_string)?;
    let val = JsFuture::from(promise).await.map_err(js_err_to_string)?;
    val.as_string()
        .ok_or_else(|| "Không lấy được Firebase ID Token.".to_string())
}

pub async fn try_fetch_firebase_id_token() -> Option<String> {
    fetch_firebase_id_token().await.ok()
}

pub async fn sample_image_to_rgba(
    src: &str,
    width: usize,
    height: usize,
) -> Result<Vec<u8>, String> {
    let promise = js_sample_image_rgba(src, width, height).map_err(js_err_to_string)?;
    let val = JsFuture::from(promise).await.map_err(js_err_to_string)?;
    let arr = js_sys::Uint8Array::new(&val);
    Ok(arr.to_vec())
}

pub async fn mount_legacy_route(container_id: &str, route_key: &str) -> Result<(), String> {
    let promise =
        js_mount_isolated_react_route(container_id, route_key).map_err(js_err_to_string)?;
    let _ = JsFuture::from(promise).await.map_err(js_err_to_string)?;
    Ok(())
}

pub fn ls_get(key: &str) -> Option<String> {
    web_sys::window()?
        .local_storage()
        .ok()??
        .get_item(key)
        .ok()?
}

pub fn ls_set(key: &str, value: &str) {
    if let Some(win) = web_sys::window() {
        if let Ok(Some(storage)) = win.local_storage() {
            let _ = storage.set_item(key, value);
        }
    }
}

pub fn ls_remove(key: &str) {
    if let Some(win) = web_sys::window() {
        if let Ok(Some(storage)) = win.local_storage() {
            let _ = storage.remove_item(key);
        }
    }
}

pub fn ss_get(key: &str) -> Option<String> {
    web_sys::window()?
        .session_storage()
        .ok()??
        .get_item(key)
        .ok()?
}

pub fn ss_set(key: &str, value: &str) {
    if let Some(win) = web_sys::window() {
        if let Ok(Some(storage)) = win.session_storage() {
            let _ = storage.set_item(key, value);
        }
    }
}

pub fn ss_remove(key: &str) {
    if let Some(win) = web_sys::window() {
        if let Ok(Some(storage)) = win.session_storage() {
            let _ = storage.remove_item(key);
        }
    }
}

pub fn copy_to_clipboard(text: &str) {
    let _ = js_copy_text_safe(text);
}

pub fn current_origin() -> String {
    web_sys::window()
        .and_then(|w| w.location().origin().ok())
        .unwrap_or_else(|| "https://windhub.vercel.app".to_string())
}

pub fn current_path_and_query() -> (String, String) {
    if let Some(win) = web_sys::window() {
        let loc = win.location();
        let path = loc.pathname().unwrap_or_else(|_| "/".to_string());
        let search = loc.search().unwrap_or_default();
        (path, search)
    } else {
        ("/".to_string(), String::new())
    }
}

pub fn open_new_tab(url: &str) {
    if let Some(win) = web_sys::window() {
        let _ = win.open_with_url_and_target(url, "_blank");
    }
}

pub async fn http_json_request(
    url: &str,
    method: &str,
    bearer_token: Option<&str>,
    json_body: Option<&str>,
) -> Result<(u16, String), String> {
    http_json_request_with_headers(url, method, bearer_token, &[], json_body).await
}

pub async fn http_json_request_with_headers(
    url: &str,
    method: &str,
    bearer_token: Option<&str>,
    extra_headers: &[(&str, &str)],
    json_body: Option<&str>,
) -> Result<(u16, String), String> {
    let global = js_sys::global();
    let fetch_fn = js_sys::Reflect::get(&global, &JsValue::from_str("fetch"))
        .map_err(js_err_to_string)?
        .dyn_into::<js_sys::Function>()
        .map_err(|_| "Trình duyệt không hỗ trợ fetch API.".to_string())?;

    let init = js_sys::Object::new();
    let _ = js_sys::Reflect::set(&init, &JsValue::from_str("method"), &JsValue::from_str(method));

    let headers = js_sys::Object::new();
    let _ = js_sys::Reflect::set(
        &headers,
        &JsValue::from_str("Accept"),
        &JsValue::from_str("application/json"),
    );
    if let Some(tok) = bearer_token {
        if !tok.is_empty() {
            let _ = js_sys::Reflect::set(
                &headers,
                &JsValue::from_str("Authorization"),
                &JsValue::from_str(&format!("Bearer {}", tok)),
            );
        }
    }
    for (hk, hv) in extra_headers {
        if !hv.is_empty() {
            let _ = js_sys::Reflect::set(&headers, &JsValue::from_str(hk), &JsValue::from_str(hv));
        }
    }
    if let Some(body_str) = json_body {
        let _ = js_sys::Reflect::set(
            &headers,
            &JsValue::from_str("Content-Type"),
            &JsValue::from_str("application/json"),
        );
        let _ = js_sys::Reflect::set(&init, &JsValue::from_str("body"), &JsValue::from_str(body_str));
    }
    let _ = js_sys::Reflect::set(&init, &JsValue::from_str("headers"), &headers);

    let promise_val = fetch_fn
        .call2(&JsValue::UNDEFINED, &JsValue::from_str(url), &init)
        .map_err(js_err_to_string)?;
    let resp_val = JsFuture::from(js_sys::Promise::from(promise_val))
        .await
        .map_err(js_err_to_string)?;

    let status = js_sys::Reflect::get(&resp_val, &JsValue::from_str("status"))
        .ok()
        .and_then(|v| v.as_f64())
        .unwrap_or(500.0) as u16;
    let text_fn = js_sys::Reflect::get(&resp_val, &JsValue::from_str("text"))
        .map_err(js_err_to_string)?
        .dyn_into::<js_sys::Function>()
        .map_err(js_err_to_string)?;
    let text_promise = text_fn.call0(&resp_val).map_err(js_err_to_string)?;
    let text_val = JsFuture::from(js_sys::Promise::from(text_promise))
        .await
        .map_err(js_err_to_string)?;

    Ok((status, text_val.as_string().unwrap_or_default()))
}

pub async fn http_form_image_post(url: &str, file: &web_sys::File) -> Result<(u16, String), String> {
    let global = js_sys::global();
    let fetch_fn = js_sys::Reflect::get(&global, &JsValue::from_str("fetch"))
        .map_err(js_err_to_string)?
        .dyn_into::<js_sys::Function>()
        .map_err(|_| "Trình duyệt không hỗ trợ fetch API.".to_string())?;

    let form_data = web_sys::FormData::new().map_err(js_err_to_string)?;
    form_data
        .append_with_blob("file", file)
        .map_err(js_err_to_string)?;

    let init = js_sys::Object::new();
    let _ = js_sys::Reflect::set(&init, &JsValue::from_str("method"), &JsValue::from_str("POST"));
    let _ = js_sys::Reflect::set(&init, &JsValue::from_str("body"), form_data.as_ref());

    let promise_val = fetch_fn
        .call2(&JsValue::UNDEFINED, &JsValue::from_str(url), &init)
        .map_err(js_err_to_string)?;
    let resp_val = JsFuture::from(js_sys::Promise::from(promise_val))
        .await
        .map_err(js_err_to_string)?;

    let status = js_sys::Reflect::get(&resp_val, &JsValue::from_str("status"))
        .ok()
        .and_then(|v| v.as_f64())
        .unwrap_or(500.0) as u16;
    let text_fn = js_sys::Reflect::get(&resp_val, &JsValue::from_str("text"))
        .map_err(js_err_to_string)?
        .dyn_into::<js_sys::Function>()
        .map_err(js_err_to_string)?;
    let text_promise = text_fn.call0(&resp_val).map_err(js_err_to_string)?;
    let text_val = JsFuture::from(js_sys::Promise::from(text_promise))
        .await
        .map_err(js_err_to_string)?;

    Ok((status, text_val.as_string().unwrap_or_default()))
}

pub fn js_err_to_string(err: JsValue) -> String {
    if let Some(s) = err.as_string() {
        return s;
    }
    if let Ok(msg) = js_sys::Reflect::get(&err, &JsValue::from_str("message")) {
        if let Some(s) = msg.as_string() {
            return s;
        }
    }
    format!("{:?}", err)
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AdminUserRecord {
    pub uid: String,
    pub display_name: String,
    pub email: String,
    pub avatar_url: String,
    pub is_admin: bool,
    pub balance: i64,
    pub daily_streak: usize,
    pub owned_skins_count: usize,
    pub redeemed_codes_count: usize,
    pub total_bets: usize,
    pub total_won: i64,
    pub locket_connected: bool,
    pub locket_display_name: String,
    pub locket_username: String,
    pub locket_streak_enabled: bool,
    pub locket_streak_count: usize,
    pub locket_schedule_time: String,
    pub updated_at_ms: f64,
    pub updated_label: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AdminUsersSnapshot {
    pub ok: bool,
    pub error: String,
    pub total_users: usize,
    pub total_balance: i64,
    pub locket_count: usize,
    pub admin_count: usize,
    pub users: Vec<AdminUserRecord>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AdminCommandResult {
    pub ok: bool,
    pub clear: bool,
    pub refresh_users: bool,
    pub level: String,
    pub lines: Vec<String>,
}

pub async fn fetch_admin_users_snapshot() -> AdminUsersSnapshot {
    let Ok(promise) = js_admin_list_users_json() else {
        return AdminUsersSnapshot {
            ok: false,
            error: "Không khởi tạo được cầu nối Admin.".to_string(),
            ..Default::default()
        };
    };
    match JsFuture::from(promise).await {
        Ok(val) => val
            .as_string()
            .and_then(|raw| serde_json::from_str::<AdminUsersSnapshot>(&raw).ok())
            .unwrap_or_default(),
        Err(err) => AdminUsersSnapshot {
            ok: false,
            error: js_err_to_string(err),
            ..Default::default()
        },
    }
}

pub async fn run_admin_console_command(raw_command: &str) -> AdminCommandResult {
    let Ok(promise) = js_admin_execute_command_json(raw_command) else {
        return AdminCommandResult {
            ok: false,
            level: "error".to_string(),
            lines: vec!["Không khởi tạo được cầu nối Console.".to_string()],
            ..Default::default()
        };
    };
    match JsFuture::from(promise).await {
        Ok(val) => val
            .as_string()
            .and_then(|raw| serde_json::from_str::<AdminCommandResult>(&raw).ok())
            .unwrap_or_default(),
        Err(err) => AdminCommandResult {
            ok: false,
            level: "error".to_string(),
            lines: vec![js_err_to_string(err)],
            ..Default::default()
        },
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct WebPushStateSnapshot {
    pub supported: bool,
    pub permission: String,
    pub subscribed: bool,
    #[serde(rename = "isStandalone")]
    pub is_standalone: bool,
    pub endpoint: String,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct WebPushActionResult {
    pub ok: bool,
    pub subscribed: bool,
    pub error: String,
    pub total: usize,
    pub sent: usize,
    pub removed: usize,
    pub failed: usize,
}

pub async fn fetch_web_push_state() -> WebPushStateSnapshot {
    let Ok(promise) = js_get_web_push_state_json() else {
        return WebPushStateSnapshot::default();
    };
    match JsFuture::from(promise).await {
        Ok(val) => val
            .as_string()
            .and_then(|raw| serde_json::from_str::<WebPushStateSnapshot>(&raw).ok())
            .unwrap_or_default(),
        Err(_) => WebPushStateSnapshot::default(),
    }
}

pub async fn subscribe_web_push() -> WebPushActionResult {
    let Ok(promise) = js_subscribe_web_push_json() else {
        return WebPushActionResult {
            ok: false,
            error: "Không gọi được Web Push bridge.".to_string(),
            ..Default::default()
        };
    };
    match JsFuture::from(promise).await {
        Ok(val) => val
            .as_string()
            .and_then(|raw| serde_json::from_str::<WebPushActionResult>(&raw).ok())
            .unwrap_or_default(),
        Err(err) => WebPushActionResult {
            ok: false,
            error: js_err_to_string(err),
            ..Default::default()
        },
    }
}

pub async fn unsubscribe_web_push() -> WebPushActionResult {
    let Ok(promise) = js_unsubscribe_web_push_json() else {
        return WebPushActionResult::default();
    };
    match JsFuture::from(promise).await {
        Ok(val) => val
            .as_string()
            .and_then(|raw| serde_json::from_str::<WebPushActionResult>(&raw).ok())
            .unwrap_or_default(),
        Err(err) => WebPushActionResult {
            ok: false,
            error: js_err_to_string(err),
            ..Default::default()
        },
    }
}

pub async fn admin_broadcast_web_push(
    title: &str,
    body: &str,
    url: &str,
) -> WebPushActionResult {
    let Ok(promise) = js_admin_broadcast_web_push_json(title, body, url) else {
        return WebPushActionResult {
            ok: false,
            error: "Không gọi được Admin Web Push bridge.".to_string(),
            ..Default::default()
        };
    };
    match JsFuture::from(promise).await {
        Ok(val) => val
            .as_string()
            .and_then(|raw| serde_json::from_str::<WebPushActionResult>(&raw).ok())
            .unwrap_or_default(),
        Err(err) => WebPushActionResult {
            ok: false,
            error: js_err_to_string(err),
            ..Default::default()
        },
    }
}
