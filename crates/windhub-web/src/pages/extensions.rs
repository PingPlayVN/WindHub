//! Commercial Extensions Hub (`/extensions`) & Native Rust/WASM Extension Workspaces:
//! 1. Locket Auto Streak (Firestore Sync, Display Name Ticket, Google Drive Sequential Queue + 8-item 160px Pager + Corner Banner)
//! 2. Facebook Analyzer v4.1 (`windhub_core::fb_osint` + Worker enrichment + JSON export)
//! 3. Anime Frame Finder (`trace.moe` visual search + timestamp/episode + preview)
//! 4. Locket Celebrity Hub (Admin-gated Locket Celebrity scanner)

use crate::{
    bridge::{
        copy_to_clipboard, download_text_blob, fetch_firebase_id_token, http_form_image_post,
        http_json_request, read_env_config, sign_in_google,
    },
    icons::Icon,
    state::AppContext,
};
use leptos::{prelude::*, task::spawn_local};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use wasm_bindgen::JsCast;
use windhub_core::fb_osint::{analyze_facebook_input, FbAnalysisResult};

struct ExtensionMeta {
    id: &'static str,
    title: &'static str,
    subtitle: &'static str,
    category_label: &'static str,
    badge: &'static str,
    protocol_note: &'static str,
    icon: &'static str,
    admin_only: bool,
}

const EXTENSION_CATALOG: &[ExtensionMeta] = &[
    ExtensionMeta {
        id: "locket-streak-auto",
        title: "Locket Auto Streak",
        subtitle: "Lưu link thư mục Google Drive thẳng lên Cloud Firestore để tự động đăng mỗi ngày 1 tấm ảnh theo thứ tự kèm ép banner góc phải.",
        category_label: "Tự động hóa",
        badge: "AES-256-GCM",
        protocol_note: "Firestore · Google Drive",
        icon: "flame",
        admin_only: false,
    },
    ExtensionMeta {
        id: "facebook-profile",
        title: "Facebook Analyzer v4.1",
        subtitle: "Bóc tách mọi định dạng URL Facebook, trích xuất UID định danh và tạo ma trận liên kết chuẩn hóa không dùng Cookie.",
        category_label: "OSINT & URL",
        badge: "Zero-Cookie",
        protocol_note: "Rust WASM · 100% Local",
        icon: "globe",
        admin_only: false,
    },
    ExtensionMeta {
        id: "anime-frame-finder",
        title: "Anime Frame Finder",
        subtitle: "Nhận diện ngược khung hình Anime qua trace.moe & AniList để tìm chính xác tên bộ phim, tập phát sóng và mốc thời gian.",
        category_label: "Thị giác AI",
        badge: "trace.moe AI",
        protocol_note: "Visual Search · AniList",
        icon: "search",
        admin_only: false,
    },
    ExtensionMeta {
        id: "locket-celebrity-hub",
        title: "Locket Celebrity Hub",
        subtitle: "Trích xuất danh sách tài khoản Celebrity đang kết bạn, kiểm tra ô trống và quản lý lời mời kết bạn nội bộ.",
        category_label: "Tự động hóa",
        badge: "Chỉ Admin",
        protocol_note: "Admin Guard · Cloud Worker",
        icon: "shield",
        admin_only: true,
    },
];

fn extract_open_query(search: &str) -> Option<String> {
    let q = search.trim_start_matches('?');
    for pair in q.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == "open" && !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    None
}

#[component]
pub fn ExtensionsPage() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let active_ext = RwSignal::new(extract_open_query(&ctx.query.get_untracked()));

    Effect::new(move |_| {
        let q = ctx.query.get();
        if let Some(id) = extract_open_query(&q) {
            active_ext.set(Some(id));
        }
    });

    view! {
        <div style="display:flex;flex-direction:column;gap:22px;">
            <Show
                when=move || active_ext.get().is_some()
                fallback=move || {
                    view! {
                        <div style="display:flex;flex-direction:column;gap:18px;">
                            <div class="wh-card" style="padding:20px 22px;">
                                <span class="wh-badge wh-badge-orange">"EXTENSIONS & AUTOMATION"</span>
                                <h1 style="margin:8px 0 4px;font-size:20px;font-weight:700;letter-spacing:-0.02em;">
                                    "Tiện ích Mở rộng & Tự động hóa Đám mây"
                                </h1>
                                <p style="margin:0;color:var(--wh-text-secondary);font-size:13px;">
                                    "Bộ tiện ích chuyên sâu kết hợp phân tích OSINT cục bộ trên WebAssembly và tác vụ hẹn giờ mã hóa AES-256-GCM trên Cloud Firestore."
                                </p>
                            </div>

                            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:14px;">
                                {EXTENSION_CATALOG
                                    .iter()
                                    .map(|ext| {
                                        let id = ext.id;
                                        let title = ext.title;
                                        let subtitle = ext.subtitle;
                                        let cat = ext.category_label;
                                        let badge = ext.badge;
                                        let note = ext.protocol_note;
                                        let icon = ext.icon;
                                        let admin_only = ext.admin_only;
                                        view! {
                                            <article
                                                class="wh-card wh-card-interactive"
                                                style="padding:20px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;"
                                            >
                                                <div style="display:flex;flex-direction:column;gap:12px;">
                                                    <div style="display:flex;align-items:center;justify-content:space-between;">
                                                        <span
                                                            style="width:36px;height:36px;border-radius:var(--wh-radius-sm);background:var(--wh-accent-subtle);border:1px solid var(--wh-accent-border);color:var(--wh-accent);display:inline-flex;align-items:center;justify-content:center;"
                                                        >
                                                            <Icon name=icon size=17 />
                                                        </span>
                                                        <span class=if admin_only { "wh-badge" } else { "wh-badge wh-badge-orange" }>
                                                            {badge}
                                                        </span>
                                                    </div>

                                                    <div>
                                                        <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-muted);text-transform:uppercase;">
                                                            {cat}
                                                        </div>
                                                        <h2 style="margin:3px 0 6px;font-size:16px;font-weight:700;">
                                                            {title}
                                                        </h2>
                                                        <p style="margin:0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.55;">
                                                            {subtitle}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--wh-border-subtle);padding-top:12px;">
                                                    <span class="wh-mono" style="font-size:11px;color:var(--wh-text-muted);">
                                                        {note}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-primary wh-btn-sm"
                                                        on:click=move |_| {
                                                            if admin_only && !ctx.auth.get_untracked().is_admin {
                                                                ctx.toast("error", "Tiện ích này chỉ dành cho Quản trị viên hệ thống.");
                                                                return;
                                                            }
                                                            ctx.record_tool_open(
                                                                id,
                                                                title,
                                                                cat,
                                                                &format!("/extensions?open={}", id),
                                                            );
                                                            active_ext.set(Some(id.to_string()));
                                                        }
                                                    >
                                                        <span>{if admin_only { "Mở (Admin)" } else { "Khởi chạy" }}</span>
                                                        <Icon name="arrow-up-right" size=13 />
                                                    </button>
                                                </div>
                                            </article>
                                        }
                                    })
                                    .collect_view()}
                            </div>
                        </div>
                    }
                }
            >
                {move || {
                    let current = active_ext.get().unwrap_or_default();
                    view! {
                        <div style="display:flex;flex-direction:column;gap:16px;">
                            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    on:click=move |_| {
                                        active_ext.set(None);
                                        ctx.navigate("/extensions");
                                    }
                                >
                                    <Icon name="chevron-left" size=14 />
                                    <span>"Quay lại Tiện ích mở rộng"</span>
                                </button>
                                <span class="wh-badge wh-badge-orange">"LEPTOS · CLOUD WORKER"</span>
                            </div>

                            {match current.as_str() {
                                "locket-streak-auto" => view! { <LocketStreakWorkspace /> }.into_any(),
                                "facebook-profile" => view! { <FacebookAnalyzerWorkspace /> }.into_any(),
                                "anime-frame-finder" => view! { <AnimeFinderWorkspace /> }.into_any(),
                                "locket-celebrity-hub" => view! { <LocketCelebWorkspace /> }.into_any(),
                                _ => view! { <LocketStreakWorkspace /> }.into_any(),
                            }}
                        </div>
                    }
                }}
            </Show>
        </div>
    }
}

/* ============================================================================
   EXTENSION 1: LOCKET AUTO STREAK (DISPLAY NAME + FIRESTORE DRIVE QUEUE + 8-THUMB PAGER)
   ============================================================================ */

const DRIVE_PAGE_SIZE: usize = 8;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct LocketAccountSummary {
    locket_uid: String,
    locket_email_masked: String,
    username: String,
    display_name: String,
    avatar_url: String,
    schedule_time: String,
    streak_enabled: bool,
    is_private: bool,
    auto_delete: bool,
    photo_source: String,
    drive_folder_id: String,
    drive_folder_url: String,
    drive_next_index: usize,
    drive_cached_total: usize,
    drive_when_finished: String,
    #[serde(rename = "lastStreakDateVN")]
    last_streak_date_vn: String,
    last_post_status: String,
    last_drive_file_name: String,
}

impl LocketAccountSummary {
    fn resolved_display_name(&self) -> String {
        let d = self.display_name.trim().trim_start_matches('@').trim();
        if !d.is_empty() {
            return d.to_string();
        }
        let u = self.username.trim().trim_start_matches('@').trim();
        if !u.is_empty() {
            return u.to_string();
        }
        "Người dùng Locket".to_string()
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct DriveFileThumb {
    id: String,
    name: String,
    index: usize,
    thumb_url: String,
    preview_url: String,
}

impl DriveFileThumb {
    fn thumb_160(&self) -> String {
        if !self.thumb_url.is_empty() {
            self.thumb_url.clone()
        } else {
            format!("https://drive.google.com/thumbnail?id={}&sz=w160", self.id)
        }
    }
    fn stage_640(&self) -> String {
        if !self.preview_url.is_empty() {
            self.preview_url.clone()
        } else {
            format!("https://drive.google.com/thumbnail?id={}&sz=w640", self.id)
        }
    }
}

#[component]
fn LocketStreakWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let env_cfg = read_env_config();
    let worker_url = RwSignal::new(env_cfg.locket_streak_worker_url);
    let site_origin = env_cfg.site_origin;
    let site_extensions_url = format!("{}/extensions", site_origin);

    let loading_status = RwSignal::new(false);
    let connected = RwSignal::new(false);
    let account = RwSignal::new(LocketAccountSummary::default());

    // Login form state
    let email = RwSignal::new(String::new());
    let password = RwSignal::new(String::new());
    let save_password = RwSignal::new(true);
    let submitting = RwSignal::new(false);

    // Config state (no streak count display, no user caption selector!)
    let photo_source = RwSignal::new("ticket".to_string()); // "ticket" | "drive"
    let schedule_time = RwSignal::new("20:00".to_string());
    let streak_enabled = RwSignal::new(true);
    let is_private = RwSignal::new(true);
    let auto_delete = RwSignal::new(false);

    // Google Drive Sequential Queue state
    let drive_url = RwSignal::new(String::new());
    let drive_files = RwSignal::new(Vec::<DriveFileThumb>::new());
    let drive_total = RwSignal::new(0_usize);
    let drive_next_index = RwSignal::new(0_usize);
    let drive_when_finished = RwSignal::new("loop".to_string());
    let drive_page = RwSignal::new(0_usize);
    let jump_input = RwSignal::new(String::new());
    let inspecting_drive = RwSignal::new(false);
    let saving_cfg = RwSignal::new(false);
    let posting_now = RwSignal::new(false);

    let site_extensions_stored = StoredValue::new(site_extensions_url);

    let inspect_drive_folder = move |url_val: String, auto_save: bool| {
        let cleaned = url_val.trim().to_string();
        if cleaned.is_empty() {
            ctx.toast("error", "Vui lòng dán link thư mục Google Drive.");
            return;
        }
        let base = worker_url.get_untracked();
        let s_url = site_extensions_stored.get_value();
        inspecting_drive.set(true);
        spawn_local(async move {
            let res = async {
                let tok = fetch_firebase_id_token().await?;
                let payload = json!({
                    "driveFolderUrl": cleaned,
                    "autoSave": auto_save,
                    "siteUrl": s_url
                })
                .to_string();
                http_json_request(
                    &format!("{}/api/locket/drive/inspect", base.trim_end_matches('/')),
                    "POST",
                    Some(&tok),
                    Some(&payload),
                )
                .await
            }
            .await;

            inspecting_drive.set(false);
            match res {
                Ok((status, txt)) => {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    if status < 300 && v["ok"].as_bool() == Some(true) {
                        let files: Vec<DriveFileThumb> =
                            serde_json::from_value(v["files"].clone()).unwrap_or_default();
                        let total = v["totalImages"].as_u64().unwrap_or(files.len() as u64) as usize;
                        drive_files.set(files);
                        drive_total.set(total);
                        if let Some(f_url) = v["folderUrl"].as_str() {
                            drive_url.set(f_url.to_string());
                        }
                        if v["savedToFirestore"].as_bool() == Some(true) {
                            if let Ok(acc) =
                                serde_json::from_value::<LocketAccountSummary>(v["account"].clone())
                            {
                                let idx = acc.drive_next_index;
                                account.set(acc);
                                photo_source.set("drive".to_string());
                                drive_next_index.set(idx);
                                drive_page.set(idx / DRIVE_PAGE_SIZE);
                            }
                            ctx.toast(
                                "success",
                                format!("Đã lưu thư mục ({} ảnh) lên Firestore!", total),
                            );
                        }
                    } else {
                        ctx.toast(
                            "error",
                            v["error"]
                                .as_str()
                                .unwrap_or("Không đọc được thư mục Google Drive."),
                        );
                    }
                }
                Err(e) => ctx.toast("error", e),
            }
        });
    };

    let inspect_cb = StoredValue::new(inspect_drive_folder);

    let load_status = move || {
        if !ctx.auth.get_untracked().signed_in {
            return;
        }
        let base = worker_url.get_untracked();
        loading_status.set(true);
        spawn_local(async move {
            let res = async {
                let tok = fetch_firebase_id_token().await?;
                http_json_request(
                    &format!("{}/api/locket/status", base.trim_end_matches('/')),
                    "GET",
                    Some(&tok),
                    None,
                )
                .await
            }
            .await;

            loading_status.set(false);
            if let Ok((status, txt)) = res {
                let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                if status < 300 && v["connected"].as_bool() == Some(true) {
                    if let Ok(acc) =
                        serde_json::from_value::<LocketAccountSummary>(v["account"].clone())
                    {
                        let is_drive = acc.photo_source == "drive";
                        let saved_url = acc.drive_folder_url.clone();
                        schedule_time.set(if acc.schedule_time.is_empty() {
                            "20:00".to_string()
                        } else {
                            acc.schedule_time.clone()
                        });
                        streak_enabled.set(acc.streak_enabled);
                        is_private.set(acc.is_private);
                        auto_delete.set(acc.auto_delete);
                        photo_source.set(if is_drive {
                            "drive".to_string()
                        } else {
                            "ticket".to_string()
                        });
                        drive_url.set(saved_url.clone());
                        drive_next_index.set(acc.drive_next_index);
                        drive_page.set(acc.drive_next_index / DRIVE_PAGE_SIZE);
                        drive_total.set(acc.drive_cached_total);
                        drive_when_finished.set(if acc.drive_when_finished == "ticket" {
                            "ticket".to_string()
                        } else {
                            "loop".to_string()
                        });
                        account.set(acc);
                        connected.set(true);

                        // Lazy Drive inspect: ONLY when active source is `drive`
                        if is_drive && !saved_url.is_empty() {
                            inspect_cb.with_value(|f| f(saved_url, false));
                        }
                    }
                } else {
                    connected.set(false);
                }
            }
        });
    };

    let load_status_stored = StoredValue::new(load_status);

    Effect::new(move |_| {
        if ctx.auth.get().signed_in {
            load_status_stored.with_value(|f| f());
        }
    });

    let on_login_submit = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let em = email.get_untracked().trim().to_string();
        let pw = password.get_untracked();
        if em.is_empty() || pw.is_empty() {
            ctx.toast("error", "Vui lòng nhập Email và Mật khẩu Locket.");
            return;
        }
        let base = worker_url.get_untracked();
        let s_url = site_extensions_stored.get_value();
        let sch = schedule_time.get_untracked();
        let sp = save_password.get_untracked();
        submitting.set(true);

        spawn_local(async move {
            let res = async {
                let tok = fetch_firebase_id_token().await?;
                let payload = json!({
                    "email": em,
                    "password": pw,
                    "scheduleTime": sch,
                    "timezone": "Asia/Ho_Chi_Minh",
                    "savePassword": sp,
                    "siteUrl": s_url
                })
                .to_string();
                http_json_request(
                    &format!("{}/api/locket/login", base.trim_end_matches('/')),
                    "POST",
                    Some(&tok),
                    Some(&payload),
                )
                .await
            }
            .await;

            submitting.set(false);
            match res {
                Ok((st, txt)) => {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    if st < 300 && v["ok"].as_bool() == Some(true) {
                        if let Ok(acc) =
                            serde_json::from_value::<LocketAccountSummary>(v["account"].clone())
                        {
                            account.set(acc);
                        }
                        password.set(String::new());
                        connected.set(true);
                        ctx.toast("success", "Đã liên kết Locket & mã hóa AES-256-GCM trên Firestore!");
                    } else {
                        ctx.toast(
                            "error",
                            v["error"].as_str().unwrap_or("Đăng nhập Locket thất bại."),
                        );
                    }
                }
                Err(e) => ctx.toast("error", e),
            }
        });
    };

    let on_save_config = move |_| {
        if photo_source.get_untracked() == "drive" && drive_url.get_untracked().trim().is_empty() {
            ctx.toast("error", "Vui lòng dán link thư mục Google Drive trước.");
            return;
        }
        let base = worker_url.get_untracked();
        let s_url = site_extensions_stored.get_value();
        saving_cfg.set(true);

        spawn_local(async move {
            let payload = json!({
                "streakEnabled": streak_enabled.get_untracked(),
                "scheduleTime": schedule_time.get_untracked(),
                "isPrivate": is_private.get_untracked(),
                "autoDelete": auto_delete.get_untracked(),
                "siteUrl": s_url,
                "photoSource": photo_source.get_untracked(),
                "driveFolderUrl": drive_url.get_untracked().trim(),
                "driveNextIndex": drive_next_index.get_untracked(),
                "driveCachedTotal": drive_total.get_untracked(),
                "driveWhenFinished": drive_when_finished.get_untracked()
            })
            .to_string();

            let res = async {
                let tok = fetch_firebase_id_token().await?;
                http_json_request(
                    &format!("{}/api/locket/streak/config", base.trim_end_matches('/')),
                    "POST",
                    Some(&tok),
                    Some(&payload),
                )
                .await
            }
            .await;

            saving_cfg.set(false);
            match res {
                Ok((st, txt)) => {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    if st < 300 && v["ok"].as_bool() == Some(true) {
                        if let Ok(acc) =
                            serde_json::from_value::<LocketAccountSummary>(v["account"].clone())
                        {
                            account.set(acc);
                        }
                        ctx.toast("success", "Đã lưu cấu hình giữ chuỗi lên Cloud Firestore!");
                    } else {
                        ctx.toast("error", v["error"].as_str().unwrap_or("Lỗi lưu cấu hình."));
                    }
                }
                Err(e) => ctx.toast("error", e),
            }
        });
    };

    let on_post_now = move |_| {
        let base = worker_url.get_untracked();
        let s_url = site_extensions_stored.get_value();
        posting_now.set(true);

        spawn_local(async move {
            let payload = json!({
                "siteUrl": s_url,
                "isPrivate": is_private.get_untracked(),
                "autoDelete": auto_delete.get_untracked(),
                "photoSource": photo_source.get_untracked(),
                "driveFolderUrl": drive_url.get_untracked().trim(),
                "driveNextIndex": drive_next_index.get_untracked(),
                "driveCachedTotal": drive_total.get_untracked(),
                "driveWhenFinished": drive_when_finished.get_untracked()
            })
            .to_string();

            let res = async {
                let tok = fetch_firebase_id_token().await?;
                http_json_request(
                    &format!("{}/api/locket/streak/post-now", base.trim_end_matches('/')),
                    "POST",
                    Some(&tok),
                    Some(&payload),
                )
                .await
            }
            .await;

            posting_now.set(false);
            match res {
                Ok((st, txt)) => {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    if st < 300 && v["ok"].as_bool() == Some(true) {
                        if let Ok(acc) =
                            serde_json::from_value::<LocketAccountSummary>(v["account"].clone())
                        {
                            let next_i = acc.drive_next_index;
                            account.set(acc);
                            drive_next_index.set(next_i);
                            drive_page.set(next_i / DRIVE_PAGE_SIZE);
                        }
                        ctx.toast("success", "Đã đăng ảnh giữ chuỗi lên Locket thành công!");
                    } else {
                        ctx.toast("error", v["error"].as_str().unwrap_or("Đăng bài thất bại."));
                    }
                }
                Err(e) => ctx.toast("error", e),
            }
        });
    };

    let display_origin = site_origin.clone();
    let display_host = site_origin
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .to_string();

    view! {
        <div class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:18px;">
            {/* Header */}
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:14px;">
                <div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <h2 style="margin:0;font-size:18px;font-weight:700;">"Locket Auto Streak Studio"</h2>
                        <span class="wh-badge wh-badge-orange">"AES-256-GCM · FIRESTORE"</span>
                    </div>
                    <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Tự động lấy ảnh theo thứ tự từ thư mục Google Drive đã lưu trên Firestore (ép banner góc dưới phải) hoặc đăng Thẻ WindHub."
                    </p>
                </div>
            </div>

            {move || {
                if !ctx.auth.get().signed_in {
                    view! {
                        <div style="padding:28px;text-align:center;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);display:flex;flex-direction:column;align-items:center;gap:12px;">
                            <div style="font-weight:700;font-size:15px;">
                                "Đăng nhập Google WindHub để quản lý cấu hình Locket"
                            </div>
                            <button
                                type="button"
                                class="wh-btn wh-btn-primary"
                                on:click=move |_| {
                                    spawn_local(async move {
                                        if let Ok(snap) = sign_in_google().await {
                                            ctx.auth.set(snap);
                                        }
                                    });
                                }
                            >
                                <Icon name="log-in" size=14 />
                                <span>"Đăng nhập với Google"</span>
                            </button>
                        </div>
                    }
                    .into_any()
                } else if loading_status.get() {
                    view! {
                        <div style="padding:28px;text-align:center;color:var(--wh-text-secondary);">
                            "Đang đồng bộ hồ sơ Locket từ Cloud Firestore..."
                        </div>
                    }
                    .into_any()
                } else if !connected.get() {
                    view! {
                        <form
                            on:submit=on_login_submit
                            style="max-width:560px;display:flex;flex-direction:column;gap:14px;padding:18px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);"
                        >
                            <div style="font-weight:700;font-size:14.5px;">
                                "Liên kết tài khoản Locket (mã hóa AES-256-GCM)"
                            </div>

                            <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;">
                                <span>"Email Locket"</span>
                                <input
                                    type="email"
                                    required=true
                                    class="wh-input"
                                    placeholder="name@example.com"
                                    prop:value=move || email.get()
                                    on:input=move |ev| email.set(event_target_value(&ev))
                                />
                            </label>

                            <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;">
                                <span>"Mật khẩu Locket"</span>
                                <input
                                    type="password"
                                    required=true
                                    class="wh-input"
                                    placeholder="••••••••"
                                    prop:value=move || password.get()
                                    on:input=move |ev| password.set(event_target_value(&ev))
                                />
                            </label>

                            <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--wh-text-secondary);cursor:pointer;">
                                <input
                                    type="checkbox"
                                    prop:checked=move || save_password.get()
                                    on:change=move |ev| save_password.set(event_target_checked(&ev))
                                />
                                <span>"Mã hóa kèm mật khẩu để tự động làm mới phiên khi Refresh Token hết hạn."</span>
                            </label>

                            <button
                                type="submit"
                                class="wh-btn wh-btn-primary"
                                disabled=move || submitting.get()
                            >
                                <span>{move || if submitting.get() { "Đang xác thực & mã hóa..." } else { "Đăng nhập & Lưu lên Firestore" }}</span>
                            </button>
                        </form>
                    }
                    .into_any()
                } else {
                    let origin_for_banner = display_origin.clone();
                    let host_for_ticket = display_host.clone();
                    view! {
                        <div style="display:flex;flex-direction:column;gap:16px;">
                            {/* Profile Bar (Display Name only, no streak count, no @username) */}
                            <div
                                style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:13px 16px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);"
                            >
                                <div style="display:flex;align-items:center;gap:10px;">
                                    <span class="wh-brand-mark">
                                        {move || {
                                            account
                                                .get()
                                                .resolved_display_name()
                                                .chars()
                                                .next()
                                                .unwrap_or('L')
                                                .to_uppercase()
                                                .to_string()
                                        }}
                                    </span>
                                    <div>
                                        <div style="display:flex;align-items:center;gap:8px;">
                                            <span style="font-weight:700;font-size:14px;">
                                                {move || account.get().resolved_display_name()}
                                            </span>
                                            <span class="wh-badge wh-badge-success">"Firestore Sync"</span>
                                        </div>
                                        <div class="wh-mono" style="font-size:11.5px;color:var(--wh-text-secondary);">
                                            {move || account.get().locket_email_masked}
                                        </div>
                                    </div>
                                </div>

                                <div style="display:flex;gap:8px;">
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-sm"
                                        on:click=move |_| load_status_stored.with_value(|f| f())
                                    >
                                        <Icon name="refresh" size=13 />
                                        <span>"Làm mới"</span>
                                    </button>
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-danger wh-btn-sm"
                                        on:click=move |_| {
                                            let base = worker_url.get_untracked();
                                            spawn_local(async move {
                                                if let Ok(tok) = fetch_firebase_id_token().await {
                                                    let _ = http_json_request(
                                                        &format!("{}/api/locket/logout", base.trim_end_matches('/')),
                                                        "POST",
                                                        Some(&tok),
                                                        None,
                                                    )
                                                    .await;
                                                    connected.set(false);
                                                    ctx.toast("info", "Đã ngắt liên kết tài khoản Locket.");
                                                }
                                            });
                                        }
                                    >
                                        <Icon name="log-out" size=13 />
                                        <span>"Ngắt kết nối"</span>
                                    </button>
                                </div>
                            </div>

                            {/* Split Studio: Left 1:1 Preview Stage | Right Source & Schedule Controls */}
                            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(310px, 1fr));gap:16px;align-items:start;">
                                {/* Left Preview Stage */}
                                <div style="padding:16px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);display:flex;flex-direction:column;gap:12px;">
                                    <div style="display:flex;align-items:center;justify-content:space-between;font-size:11.5px;">
                                        <span class="wh-badge">
                                            {move || if is_private.get() { "Chỉ mình tôi" } else { "Tất cả bạn bè" }}
                                        </span>
                                        <span class="wh-badge wh-badge-orange">
                                            {move || format!("Hẹn giờ · {} (GMT+7)", schedule_time.get())}
                                        </span>
                                    </div>

                                    {move || {
                                        let acc_name = account.get().resolved_display_name();
                                        if photo_source.get() == "drive" {
                                            let files = drive_files.get();
                                            let idx = drive_next_index.get();
                                            let active_file = files.get(idx).cloned();
                                            let total = drive_total.get().max(files.len());
                                            view! {
                                                <div
                                                    style="position:relative;aspect-ratio:1/1;width:100%;border-radius:20px;overflow:hidden;background:#0a0b0d;border:1px solid var(--wh-border-strong);"
                                                >
                                                    {if let Some(f) = active_file {
                                                        view! {
                                                            <>
                                                                <img
                                                                    src=f.stage_640()
                                                                    alt=f.name.clone()
                                                                    decoding="async"
                                                                    referrerpolicy="no-referrer"
                                                                    style="width:100%;height:100%;object-fit:cover;display:block;"
                                                                />
                                                                <span
                                                                    class="wh-mono"
                                                                    style="position:absolute;top:10px;left:10px;padding:3px 9px;border-radius:999px;background:rgba(17,18,20,0.82);border:1px solid rgba(255,255,255,0.16);color:#fff;font-size:10.5px;font-weight:700;"
                                                                >
                                                                    {format!("#{}/{} · {}", idx + 1, total, f.name)}
                                                                </span>
                                                            </>
                                                        }
                                                        .into_any()
                                                    } else {
                                                        view! {
                                                            <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;text-align:center;color:var(--wh-text-secondary);font-size:12.5px;">
                                                                "Dán link thư mục Google Drive công khai và nhấn \"Lưu & Nạp thư mục\" để xem trước."
                                                            </div>
                                                        }
                                                        .into_any()
                                                    }}

                                                    {/* Burned-in Bottom-Right Watermark Banner Preview (Drive ONLY) */}
                                                    <div
                                                        style="position:absolute;right:12px;bottom:12px;max-width:88%;padding:7px 10px;border-radius:11px;background:rgba(18,15,13,0.86);border:1px solid rgba(255,210,95,0.45);color:#faf5eb;"
                                                    >
                                                        <div style="font-size:10px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                                            <strong style="color:#ffd25f;">{acc_name}</strong>
                                                            " đã dùng tính năng giữ chuỗi tự động"
                                                        </div>
                                                        <div class="wh-mono" style="font-size:9.5px;font-weight:700;color:#fff;">
                                                            {origin_for_banner.clone()}
                                                        </div>
                                                    </div>
                                                </div>
                                            }
                                            .into_any()
                                        } else {
                                            /* WindHub Streak Ticket Preview — Uses Display Name (NO @username, NO streak count) */
                                            view! {
                                                <div
                                                    style="padding:14px;border-radius:16px;background:linear-gradient(135deg,#fbece1,#f2d1be);color:#231b18;"
                                                >
                                                    <div style="border-radius:13px;background:#fff;overflow:hidden;border:1px solid #ead5c7;">
                                                        <div style="padding:11px 14px;background:#24130d;color:#fff;display:flex;align-items:center;justify-content:space-between;">
                                                            <div>
                                                                <div style="font-weight:800;font-size:13.5px;">"Locket Streak"</div>
                                                                <div style="font-size:10px;color:#d5bfb3;">"Tự động duy trì chuỗi Locket cùng WindHub"</div>
                                                            </div>
                                                            <span style="padding:3px 9px;border-radius:999px;background:#f07832;font-size:10px;font-weight:800;">
                                                                "AUTO CHECK-IN"
                                                            </span>
                                                        </div>

                                                        <div style="padding:13px 14px;display:flex;flex-direction:column;gap:10px;">
                                                            <div style="font-size:12px;line-height:1.5;color:#4b403b;">
                                                                "Tài khoản "
                                                                <strong style="padding:2px 6px;border-radius:5px;background:#fcece2;color:#de6b37;">
                                                                    {acc_name.clone()}
                                                                </strong>
                                                                " đã được duy trì chuỗi Locket cùng "
                                                                <strong style="padding:2px 6px;border-radius:5px;background:#fcece2;color:#de6b37;">
                                                                    "WindHub"
                                                                </strong>
                                                            </div>

                                                            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:9px 11px;border-radius:10px;background:#fcf7f4;border:1px solid #f1e4dc;font-size:10.5px;">
                                                                <div>
                                                                    <div style="color:#8c7e76;font-weight:700;">"TÊN HIỂN THỊ"</div>
                                                                    <div style="font-weight:700;color:#2a201d;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                                        {acc_name}
                                                                    </div>
                                                                </div>
                                                                <div style="text-align:right;">
                                                                    <div style="color:#8c7e76;font-weight:700;">"KHUNG GIỜ HẸN"</div>
                                                                    <div class="wh-mono" style="font-weight:700;color:#2a201d;">
                                                                        {move || format!("{} (GMT+7)", schedule_time.get())}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div style="border-top:1px dashed #e4cfc3;padding-top:9px;display:flex;align-items:center;justify-content:space-between;">
                                                                <div>
                                                                    <div style="font-size:9px;font-weight:800;color:#da6a38;">"TỰ ĐỘNG GIỮ CHUỖI MIỄN PHÍ"</div>
                                                                    <div style="font-size:13px;font-weight:800;color:#1f1815;">{host_for_ticket.clone()}</div>
                                                                </div>
                                                                <span class="wh-mono" style="font-size:10px;padding:4px 7px;border:1px solid #e4cfc3;border-radius:6px;color:#5d514b;">
                                                                    "QR WEB"
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            }
                                            .into_any()
                                        }
                                    }}

                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-primary"
                                        disabled=move || posting_now.get()
                                        on:click=on_post_now
                                    >
                                        <Icon name="send" size=14 />
                                        <span>
                                            {move || {
                                                if posting_now.get() {
                                                    "Đang xử lý & đăng lên Locket..."
                                                } else if photo_source.get() == "drive" {
                                                    "Đăng tấm ảnh này ngay"
                                                } else {
                                                    "Đăng Thẻ giữ chuỗi ngay"
                                                }
                                            }}
                                        </span>
                                    </button>
                                </div>

                                {/* Right Configuration Controls */}
                                <div style="display:flex;flex-direction:column;gap:14px;">
                                    {/* Source Switcher */}
                                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);">
                                        <button
                                            type="button"
                                            class=move || if photo_source.get() == "ticket" { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-ghost wh-btn-sm" }
                                            on:click=move |_| photo_source.set("ticket".to_string())
                                        >
                                            "Thẻ WindHub"
                                        </button>
                                        <button
                                            type="button"
                                            class=move || if photo_source.get() == "drive" { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-ghost wh-btn-sm" }
                                            on:click=move |_| {
                                                photo_source.set("drive".to_string());
                                                if drive_files.get_untracked().is_empty()
                                                    && !drive_url.get_untracked().trim().is_empty()
                                                {
                                                    let u = drive_url.get_untracked();
                                                    inspect_cb.with_value(|f| f(u, false));
                                                }
                                            }
                                        >
                                            "Album Google Drive"
                                        </button>
                                    </div>

                                    {/* Google Drive Sequential Queue + 8-Item Windowed Pager */}
                                    <Show when=move || photo_source.get() == "drive">
                                        <div style="padding:14px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-accent-border);display:flex;flex-direction:column;gap:12px;">
                                            <label style="font-size:12px;font-weight:600;">
                                                "Link thư mục Google Drive công khai (lưu thẳng lên Cloud Firestore)"
                                            </label>
                                            <div style="display:flex;gap:8px;">
                                                <input
                                                    type="url"
                                                    class="wh-input wh-mono"
                                                    placeholder="https://drive.google.com/drive/folders/..."
                                                    prop:value=move || drive_url.get()
                                                    on:input=move |ev| drive_url.set(event_target_value(&ev))
                                                />
                                                <button
                                                    type="button"
                                                    class="wh-btn wh-btn-primary wh-btn-sm"
                                                    disabled=move || inspecting_drive.get()
                                                    on:click=move |_| {
                                                        let u = drive_url.get_untracked();
                                                        inspect_cb.with_value(|f| f(u, true));
                                                    }
                                                >
                                                    {move || if inspecting_drive.get() { "Đang lưu..." } else { "Lưu & Nạp thư mục" }}
                                                </button>
                                            </div>

                                            {/* 8-Item 160px Paginated Thumbnail Grid — Zero UI Lag on Huge Folders */}
                                            {move || {
                                                let files = drive_files.get();
                                                if files.is_empty() {
                                                    view! { <span /> }.into_any()
                                                } else {
                                                    let count = files.len();
                                                    let total_pages = count.div_ceil(DRIVE_PAGE_SIZE).max(1);
                                                    let pg = drive_page.get().min(total_pages - 1);
                                                    let start = pg * DRIVE_PAGE_SIZE;
                                                    let end = (start + DRIVE_PAGE_SIZE).min(count);
                                                    let slice = files[start..end].to_vec();

                                                    view! {
                                                        <div style="display:flex;flex-direction:column;gap:8px;">
                                                            <div style="display:flex;justify-content:space-between;font-size:11.5px;">
                                                                <span>
                                                                    "Ảnh sẽ đăng kế tiếp: "
                                                                    <strong class="wh-mono" style="color:var(--wh-accent);">
                                                                        {move || format!("#{}/{}", drive_next_index.get() + 1, count)}
                                                                    </strong>
                                                                </span>
                                                                <span class="wh-mono" style="color:var(--wh-text-muted);">
                                                                    {format!("Trang {}/{}", pg + 1, total_pages)}
                                                                </span>
                                                            </div>

                                                            <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:6px;">
                                                                {slice
                                                                    .into_iter()
                                                                    .enumerate()
                                                                    .map(|(off, item)| {
                                                                        let abs_idx = start + off;
                                                                        let src = item.thumb_160();
                                                                        let name = item.name.clone();
                                                                        view! {
                                                                            <button
                                                                                type="button"
                                                                                title=name
                                                                                on:click=move |_| drive_next_index.set(abs_idx)
                                                                                style=move || {
                                                                                    let active = drive_next_index.get() == abs_idx;
                                                                                    format!(
                                                                                        "position:relative;aspect-ratio:1/1;padding:0;border-radius:6px;overflow:hidden;cursor:pointer;background:#111;border:2px solid {};",
                                                                                        if active { "var(--wh-accent)" } else { "var(--wh-border-default)" }
                                                                                    )
                                                                                }
                                                                            >
                                                                                <img
                                                                                    src=src
                                                                                    alt=""
                                                                                    width=64
                                                                                    height=64
                                                                                    loading="lazy"
                                                                                    decoding="async"
                                                                                    referrerpolicy="no-referrer"
                                                                                    style="width:100%;height:100%;object-fit:cover;display:block;"
                                                                                />
                                                                                <span
                                                                                    class="wh-mono"
                                                                                    style="position:absolute;top:3px;left:3px;padding:1px 4px;border-radius:3px;background:rgba(0,0,0,0.75);color:#fff;font-size:9px;font-weight:700;"
                                                                                >
                                                                                    {format!("#{}", abs_idx + 1)}
                                                                                </span>
                                                                            </button>
                                                                        }
                                                                    })
                                                                    .collect_view()}
                                                            </div>

                                                            <Show when={move || total_pages > 1}>
                                                                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                                                    <div style="display:flex;gap:6px;">
                                                                        <button
                                                                            type="button"
                                                                            class="wh-btn wh-btn-sm"
                                                                            disabled=move || drive_page.get() == 0
                                                                            on:click=move |_| drive_page.update(|p| *p = p.saturating_sub(1))
                                                                        >
                                                                            "Trước"
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            class="wh-btn wh-btn-sm"
                                                                            disabled=move || drive_page.get() + 1 >= total_pages
                                                                            on:click=move |_| drive_page.update(|p| *p = (*p + 1).min(total_pages - 1))
                                                                        >
                                                                            "Sau"
                                                                        </button>
                                                                    </div>

                                                                    <div style="display:flex;gap:4px;">
                                                                        <input
                                                                            type="number"
                                                                            min=1
                                                                            max=count
                                                                            class="wh-input wh-mono"
                                                                            style="width:84px;padding:4px 7px;font-size:11px;"
                                                                            placeholder=format!("#1-{}", count)
                                                                            prop:value=move || jump_input.get()
                                                                            on:input=move |ev| jump_input.set(event_target_value(&ev))
                                                                        />
                                                                        <button
                                                                            type="button"
                                                                            class="wh-btn wh-btn-sm"
                                                                            on:click=move |_| {
                                                                                if let Ok(n) = jump_input.get_untracked().parse::<usize>() {
                                                                                    let target = n.saturating_sub(1).min(count - 1);
                                                                                    drive_next_index.set(target);
                                                                                    drive_page.set(target / DRIVE_PAGE_SIZE);
                                                                                    jump_input.set(String::new());
                                                                                }
                                                                            }
                                                                        >
                                                                            "Đến"
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            </Show>
                                                        </div>
                                                    }
                                                    .into_any()
                                                }
                                            }}
                                        </div>
                                    </Show>

                                    {/* Daily Schedule Time */}
                                    <div style="padding:14px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);display:flex;flex-direction:column;gap:10px;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;">
                                            <span style="font-size:12.5px;font-weight:600;">"Giờ hẹn tự động hằng ngày (GMT+7)"</span>
                                            <input
                                                type="time"
                                                class="wh-input wh-mono"
                                                style="width:128px;font-weight:700;"
                                                prop:value=move || schedule_time.get()
                                                on:input=move |ev| schedule_time.set(event_target_value(&ev))
                                            />
                                        </div>

                                        <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                            {["00:05", "07:00", "12:00", "18:00", "20:00", "22:00", "23:30"]
                                                .into_iter()
                                                .map(|preset| {
                                                    view! {
                                                        <button
                                                            type="button"
                                                            class=move || {
                                                                if schedule_time.get() == preset {
                                                                    "wh-btn wh-btn-primary wh-btn-sm wh-mono"
                                                                } else {
                                                                    "wh-btn wh-btn-sm wh-mono"
                                                                }
                                                            }
                                                            on:click=move |_| schedule_time.set(preset.to_string())
                                                        >
                                                            {preset}
                                                        </button>
                                                    }
                                                })
                                                .collect_view()}
                                        </div>
                                    </div>

                                    {/* Toggles & Save */}
                                    <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12.5px;">
                                        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                                            <input
                                                type="checkbox"
                                                prop:checked=move || streak_enabled.get()
                                                on:change=move |ev| streak_enabled.set(event_target_checked(&ev))
                                            />
                                            <span>"Tự động giữ chuỗi"</span>
                                        </label>
                                        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                                            <input
                                                type="checkbox"
                                                prop:checked=move || is_private.get()
                                                on:change=move |ev| is_private.set(event_target_checked(&ev))
                                            />
                                            <span>"Chỉ mình tôi"</span>
                                        </label>
                                        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                                            <input
                                                type="checkbox"
                                                prop:checked=move || auto_delete.get()
                                                on:change=move |ev| auto_delete.set(event_target_checked(&ev))
                                            />
                                            <span>"Tự xóa ảnh sau khi đăng"</span>
                                        </label>
                                    </div>

                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-primary"
                                        disabled=move || saving_cfg.get()
                                        on:click=on_save_config
                                    >
                                        <Icon name="check" size=14 />
                                        <span>
                                            {move || if saving_cfg.get() { "Đang lưu lên Firestore..." } else { "Lưu cấu hình giữ chuỗi" }}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    }
                    .into_any()
                }
            }}
        </div>
    }
}

/* ============================================================================
   EXTENSION 2: FACEBOOK ANALYZER V4.1 (RUST WASM)
   ============================================================================ */

#[component]
fn FacebookAnalyzerWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let input_url = RwSignal::new("https://www.facebook.com/profile.php?id=1000888999777".to_string());
    let result_sig = RwSignal::new(Some(analyze_facebook_input(
        "https://www.facebook.com/profile.php?id=1000888999777",
    )));
    let enriching = RwSignal::new(false);
    let fb_worker = read_env_config().facebook_worker_url;

    let run_analysis = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let raw = input_url.get_untracked();
        let local = analyze_facebook_input(&raw);
        let url_for_worker = local.url.clone();
        let valid = local.valid;
        result_sig.set(Some(local));

        if valid && !fb_worker.is_empty() {
            let endpoint = format!(
                "{}/profile?url={}",
                fb_worker.trim_end_matches('/'),
                js_sys::encode_uri_component(&url_for_worker)
            );
            enriching.set(true);
            spawn_local(async move {
                if let Ok((st, txt)) = http_json_request(&endpoint, "GET", None, None).await {
                    if st < 300 {
                        if let Ok(v) = serde_json::from_str::<Value>(&txt) {
                            result_sig.update(|opt| {
                                if let Some(r) = opt {
                                    if let Some(uid) = v["basic_info"]["uid"]
                                        .as_str()
                                        .or_else(|| v["data"]["uid"].as_str())
                                    {
                                        if !uid.is_empty() {
                                            r.uid = Some(uid.to_string());
                                        }
                                    }
                                    if let Some(name) = v["basic_info"]["name"]
                                        .as_str()
                                        .or_else(|| v["data"]["name"].as_str())
                                    {
                                        if !name.is_empty() {
                                            r.name = Some(name.to_string());
                                        }
                                    }
                                }
                            });
                        }
                    }
                }
                enriching.set(false);
            });
        }
    };

    view! {
        <div class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:18px;">
            <div>
                <div style="display:flex;align-items:center;gap:8px;">
                    <h2 style="margin:0;font-size:18px;font-weight:700;">"Facebook URL & UID Analyzer v4.1"</h2>
                    <span class="wh-badge wh-badge-orange">"ZERO-COOKIE · RUST WASM"</span>
                </div>
                <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                    "Chuẩn hóa mọi liên kết Facebook (profile.php, people, groups, pages, permalink, watch, reels) và trích xuất định danh tức thì."
                </p>
            </div>

            <form on:submit=run_analysis style="display:flex;gap:8px;">
                <input
                    type="text"
                    class="wh-input wh-mono"
                    placeholder="Dán link Facebook, Username hoặc dãy số UID..."
                    prop:value=move || input_url.get()
                    on:input=move |ev| input_url.set(event_target_value(&ev))
                />
                <button type="submit" class="wh-btn wh-btn-primary">
                    <Icon name="search" size=14 />
                    <span>{move || if enriching.get() { "Đang truy vấn..." } else { "Phân tích" }}</span>
                </button>
            </form>

            {move || {
                let Some(res): Option<FbAnalysisResult> = result_sig.get() else {
                    return view! { <span /> }.into_any();
                };
                if !res.valid {
                    return view! {
                        <div style="padding:12px;border-radius:var(--wh-radius-sm);background:var(--wh-danger-subtle);border:1px solid var(--wh-danger);color:var(--wh-danger);">
                            {res.reason.unwrap_or_else(|| "Liên kết không hợp lệ.".to_string())}
                        </div>
                    }
                    .into_any();
                }

                let json_export = serde_json::to_string_pretty(&res).unwrap_or_default();
                let uid_copy = res.uid.clone().unwrap_or_default();

                view! {
                    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(290px, 1fr));gap:14px;">
                        <div style="padding:14px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);display:flex;flex-direction:column;gap:10px;">
                            <div style="display:flex;align-items:center;justify-content:space-between;">
                                <span class="wh-badge wh-badge-orange">{res.entity_type.clone()}</span>
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    on:click=move |_| {
                                        download_text_blob("facebook-osint-report.json", "application/json", &json_export);
                                    }
                                >
                                    <Icon name="download" size=13 />
                                    <span>"Xuất JSON"</span>
                                </button>
                            </div>

                            <div style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;">
                                <div>
                                    <span style="color:var(--wh-text-muted);">"UID / ID: "</span>
                                    <strong class="wh-mono" style="color:var(--wh-accent);">
                                        {res.uid.clone().unwrap_or_else(|| "Chưa có trong URL".to_string())}
                                    </strong>
                                    {if !uid_copy.is_empty() {
                                        view! {
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-ghost wh-btn-sm"
                                                style="margin-left:6px;"
                                                on:click=move |_| {
                                                    copy_to_clipboard(&uid_copy);
                                                    ctx.toast("success", "Đã sao chép UID.");
                                                }
                                            >
                                                <Icon name="copy" size=12 />
                                            </button>
                                        }
                                        .into_any()
                                    } else {
                                        view! { <span /> }.into_any()
                                    }}
                                </div>
                                <div>
                                    <span style="color:var(--wh-text-muted);">"Username: "</span>
                                    <span class="wh-mono">{res.username.unwrap_or_else(|| "—".to_string())}</span>
                                </div>
                                <div>
                                    <span style="color:var(--wh-text-muted);">"Tên hiển thị: "</span>
                                    <span>{res.name.unwrap_or_else(|| "—".to_string())}</span>
                                </div>
                                <div>
                                    <span style="color:var(--wh-text-muted);">"Host / Path: "</span>
                                    <span class="wh-mono">{format!("{}{}", res.host, res.path)}</span>
                                </div>
                            </div>
                        </div>

                        <div style="padding:14px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);display:flex;flex-direction:column;gap:8px;">
                            <div style="font-size:12px;font-weight:600;">"Liên kết chuẩn hóa đa giao diện"</div>
                            {res.profile_links
                                .into_iter()
                                .map(|lnk| {
                                    let u = lnk.url.clone();
                                    view! {
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:var(--wh-radius-xs);background:var(--wh-bg-surface);border:1px solid var(--wh-border-subtle);font-size:11.5px;">
                                            <span style="font-weight:600;">{lnk.label}</span>
                                            <a
                                                href=u
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                class="wh-mono"
                                                style="color:var(--wh-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px;"
                                            >
                                                {lnk.url}
                                            </a>
                                        </div>
                                    }
                                })
                                .collect_view()}
                        </div>
                    </div>
                }
                .into_any()
            }}
        </div>
    }
}

/* ============================================================================
   EXTENSION 3: ANIME FRAME FINDER (TRACE.MOE VISUAL SEARCH)
   ============================================================================ */

#[derive(Debug, Clone, PartialEq)]
struct AnimeHit {
    title: String,
    episode: String,
    timestamp: String,
    similarity_pct: u32,
    image_url: String,
    video_url: String,
}

fn fmt_mm_ss(sec: f64) -> String {
    let total = sec.max(0.0).floor() as u64;
    format!("{:02}:{:02}", total / 60, total % 60)
}

#[component]
fn AnimeFinderWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let searching = RwSignal::new(false);
    let results = RwSignal::new(Vec::<AnimeHit>::new());

    let on_file_pick = move |ev: web_sys::Event| {
        let Some(input) = ev
            .target()
            .and_then(|t| t.dyn_into::<web_sys::HtmlInputElement>().ok())
        else {
            return;
        };
        let Some(file) = input.files().and_then(|fl| fl.get(0)) else {
            return;
        };

        searching.set(true);
        spawn_local(async move {
            let resp =
                http_form_image_post("https://api.trace.moe/search?anilistInfo", &file).await;
            searching.set(false);
            match resp {
                Ok((st, txt)) if st < 300 => {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    let mut list = Vec::new();
                    if let Some(arr) = v["result"].as_array() {
                        for item in arr.iter().take(6) {
                            let title = item["anilist"]["title"]["english"]
                                .as_str()
                                .or_else(|| item["anilist"]["title"]["romaji"].as_str())
                                .or_else(|| item["filename"].as_str())
                                .unwrap_or("Anime không rõ tên")
                                .to_string();
                            let ep = match &item["episode"] {
                                Value::Number(n) => format!("Tập {}", n),
                                Value::String(s) => format!("Tập {}", s),
                                _ => "Tập ?".to_string(),
                            };
                            let from_s = item["from"].as_f64().unwrap_or(0.0);
                            let sim =
                                (item["similarity"].as_f64().unwrap_or(0.0) * 100.0).round() as u32;
                            list.push(AnimeHit {
                                title,
                                episode: ep,
                                timestamp: fmt_mm_ss(from_s),
                                similarity_pct: sim,
                                image_url: item["image"].as_str().unwrap_or_default().to_string(),
                                video_url: item["video"].as_str().unwrap_or_default().to_string(),
                            });
                        }
                    }
                    results.set(list);
                }
                _ => ctx.toast("error", "Không thể truy vấn trace.moe. Vui lòng thử lại."),
            }
        });
    };

    view! {
        <div class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                <div>
                    <h2 style="margin:0;font-size:18px;font-weight:700;">"Anime Frame Finder (trace.moe)"</h2>
                    <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Tải lên ảnh chụp màn hình Anime để xác định chính xác tên bộ phim, số tập và mốc giây xuất hiện."
                    </p>
                </div>

                <label class="wh-btn wh-btn-primary" style="cursor:pointer;">
                    <Icon name="upload" size=14 />
                    <span>{move || if searching.get() { "Đang nhận diện..." } else { "Chọn ảnh khung hình Anime" }}</span>
                    <input
                        type="file"
                        accept="image/*"
                        style="display:none;"
                        on:change=on_file_pick
                    />
                </label>
            </div>

            {move || {
                let hits = results.get();
                if hits.is_empty() {
                    view! {
                        <div style="padding:32px;border-radius:var(--wh-radius-md);border:1px dashed var(--wh-border-default);text-align:center;color:var(--wh-text-muted);font-size:13px;">
                            "Chưa có ảnh truy vấn. Chọn một khung hình Anime bất kỳ để bắt đầu đối chiếu cơ sở dữ liệu AniList."
                        </div>
                    }
                    .into_any()
                } else {
                    view! {
                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:12px;">
                            {hits
                                .into_iter()
                                .map(|h| {
                                    let img_src = h.image_url;
                                    let title_text = h.title;
                                    let title_alt = title_text.clone();
                                    let sim_label = format!("Khớp {}%", h.similarity_pct);
                                    let meta_label = format!("{} · {}", h.episode, h.timestamp);
                                    view! {
                                        <article class="wh-surface-elevated" style="overflow:hidden;">
                                            {if !img_src.is_empty() {
                                                view! {
                                                    <img
                                                        src=img_src
                                                        alt=title_alt
                                                        loading="lazy"
                                                        style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block;"
                                                    />
                                                }
                                                .into_any()
                                            } else {
                                                view! { <span /> }.into_any()
                                            }}
                                            <div style="padding:12px 14px;display:flex;flex-direction:column;gap:6px;">
                                                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                                    <span class="wh-badge wh-badge-orange">
                                                        {sim_label}
                                                    </span>
                                                    <span class="wh-mono" style="font-size:11px;color:var(--wh-text-secondary);">
                                                        {meta_label}
                                                    </span>
                                                </div>
                                                <div style="font-weight:700;font-size:13.5px;">{title_text}</div>
                                                {if !h.video_url.is_empty() {
                                                    let v_url = h.video_url;
                                                    view! {
                                                        <a
                                                            href=v_url
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            class="wh-mono"
                                                            style="font-size:11px;color:var(--wh-accent);"
                                                        >
                                                            "Xem trích đoạn Video →"
                                                        </a>
                                                    }
                                                    .into_any()
                                                } else {
                                                    view! { <span /> }.into_any()
                                                }}
                                            </div>
                                        </article>
                                    }
                                })
                                .collect_view()}
                        </div>
                    }
                    .into_any()
                }
            }}
        </div>
    }
}

/* ============================================================================
   EXTENSION 4: LOCKET CELEBRITY HUB (ADMIN GATED)
   ============================================================================ */

#[component]
fn LocketCelebWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let worker_url = RwSignal::new(read_env_config().locket_celeb_worker_url);
    let status_msg = RwSignal::new(String::new());

    let check_worker = move |_| {
        let base = worker_url.get_untracked();
        spawn_local(async move {
            match http_json_request(
                &format!("{}/health", base.trim_end_matches('/')),
                "GET",
                None,
                None,
            )
            .await
            {
                Ok((st, txt)) if st < 300 => {
                    status_msg.set(format!("Máy chủ Celebrity Worker phản hồi tốt: {}", txt));
                }
                Err(e) => ctx.toast("error", e),
                _ => ctx.toast("error", "Máy chủ Celebrity đang khởi động (Render Cold Start)."),
            }
        });
    };

    view! {
        <div class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
                <div>
                    <h2 style="margin:0;font-size:18px;font-weight:700;">"Locket Celebrity Hub (Admin)"</h2>
                    <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Quản trị danh mục tài khoản Celebrity và điều phối lời mời kết bạn nội bộ."
                    </p>
                </div>
                <span class="wh-badge wh-badge-orange">"ADMIN ONLY"</span>
            </div>

            <div style="display:flex;gap:8px;">
                <input
                    type="url"
                    class="wh-input wh-mono"
                    prop:value=move || worker_url.get()
                    on:input=move |ev| worker_url.set(event_target_value(&ev))
                />
                <button type="button" class="wh-btn wh-btn-primary" on:click=check_worker>
                    "Kiểm tra kết nối Worker"
                </button>
            </div>

            <Show when=move || !status_msg.get().is_empty()>
                <pre class="wh-mono" style="margin:0;padding:10px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);font-size:11.5px;overflow-x:auto;">
                    {move || status_msg.get()}
                </pre>
            </Show>
        </div>
    }
}
