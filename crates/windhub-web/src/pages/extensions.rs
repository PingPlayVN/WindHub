//! Playful Premium Extensions Hub (`/extensions`) & Native Rust/WASM Extension Workspaces:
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
        <div style="display:flex;flex-direction:column;gap:20px;">
            <Show
                when=move || active_ext.get().is_some()
                fallback=move || {
                    view! {
                        <div style="display:flex;flex-direction:column;gap:18px;">
                            <div
                                class="wh-card wh-stagger"
                                style="--i:0;padding:22px 24px;border-color:var(--wh-orange-border);"
                            >
                                <span class="wh-badge wh-badge-solid-orange">
                                    <Icon name="flame" size=11 />
                                    <span>"EXTENSIONS & AUTOMATION"</span>
                                </span>
                                <h1 style="margin:9px 0 5px;font-family:var(--wh-font-display);font-size:22px;font-weight:800;letter-spacing:-0.025em;">
                                    "Tiện ích Mở rộng & Tự động hóa Đám mây"
                                </h1>
                                <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;line-height:1.58;max-width:740px;">
                                    "Bộ tiện ích chuyên sâu kết hợp phân tích OSINT cục bộ trên WebAssembly và tác vụ hẹn giờ mã hóa AES-256-GCM trên Cloud Firestore."
                                </p>
                            </div>

                            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:14px;">
                                {EXTENSION_CATALOG
                                    .iter()
                                    .enumerate()
                                    .map(|(idx, ext)| {
                                        let id = ext.id;
                                        let title = ext.title;
                                        let subtitle = ext.subtitle;
                                        let cat = ext.category_label;
                                        let badge = ext.badge;
                                        let note = ext.protocol_note;
                                        let icon = ext.icon;
                                        let admin_only = ext.admin_only;

                                        let launch_ext = move || {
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
                                        };

                                        view! {
                                            <article
                                                class="wh-card wh-card-interactive wh-stagger"
                                                style=format!("--i:{};padding:22px;display:flex;flex-direction:column;justify-content:space-between;gap:18px;", idx + 1)
                                                on:click=move |_| launch_ext()
                                            >
                                                <div style="display:flex;flex-direction:column;gap:14px;">
                                                    <div style="display:flex;align-items:center;justify-content:space-between;">
                                                        <span class="wh-icon-emblem">
                                                            <Icon name=icon size=19 />
                                                        </span>
                                                        <span class=if admin_only { "wh-badge" } else { "wh-badge wh-badge-orange" }>
                                                            {badge}
                                                        </span>
                                                    </div>

                                                    <div>
                                                        <div class="wh-mono" style="font-size:10.5px;font-weight:700;color:var(--wh-orange);text-transform:uppercase;letter-spacing:0.05em;">
                                                            {cat}
                                                        </div>
                                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 7px;">
                                                            <h2 style="margin:0;font-size:16.5px;font-weight:800;color:var(--wh-text-primary);">
                                                                {title}
                                                            </h2>
                                                            <span class="wh-arrow-hint">
                                                                <Icon name="arrow-up-right" size=16 />
                                                            </span>
                                                        </div>
                                                        <p style="margin:0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.58;">
                                                            {subtitle}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--wh-border-subtle);padding-top:13px;">
                                                    <span class="wh-mono" style="font-size:11px;font-weight:600;color:var(--wh-text-secondary);">
                                                        {note}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-primary wh-btn-sm"
                                                        on:click=move |ev| {
                                                            ev.stop_propagation();
                                                            launch_ext();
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
                        <div class="wh-page-enter" style="display:flex;flex-direction:column;gap:16px;">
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
                                <span class="wh-badge wh-badge-solid-orange">
                                    <Icon name="zap" size=11 />
                                    <span>"LEPTOS · CLOUD WORKER"</span>
                                </span>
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
        <div class="wh-card" style="padding:22px;display:flex;flex-direction:column;gap:18px;">
            {/* Header */}
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:16px;">
                <div style="display:flex;align-items:center;gap:11px;">
                    <span class="wh-icon-emblem" style="width:40px;height:40px;">
                        <Icon name="flame" size=20 />
                    </span>
                    <div>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <h2 style="margin:0;font-size:18.5px;font-weight:800;">"Locket Auto Streak Studio"</h2>
                            <span class="wh-badge wh-badge-orange">"AES-256-GCM · FIRESTORE"</span>
                        </div>
                        <p style="margin:3px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                            "Tự động lấy ảnh theo thứ tự từ thư mục Google Drive đã lưu trên Firestore (ép banner góc dưới phải) hoặc đăng Thẻ WindHub."
                        </p>
                    </div>
                </div>
            </div>

            {move || {
                if !ctx.auth.get().signed_in {
                    view! {
                        <div class="wh-surface-inset" style="padding:32px 24px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
                            <span class="wh-icon-emblem">
                                <Icon name="user" size=19 />
                            </span>
                            <div style="font-weight:800;font-size:15.5px;">
                                "Đăng nhập Google WindHub để quản lý cấu hình Locket"
                            </div>
                            <div style="font-size:12.5px;color:var(--wh-text-secondary);max-width:440px;">
                                "Lịch hẹn giờ và link thư mục Google Drive của bạn sẽ được lưu trữ an toàn theo UID tài khoản."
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
                        <div class="wh-surface-inset" style="padding:32px;text-align:center;color:var(--wh-text-secondary);display:flex;align-items:center;justify-content:center;gap:10px;">
                            <span class="wh-spinner" />
                            <span style="font-weight:700;">"Đang đồng bộ hồ sơ Locket từ Cloud Firestore..."</span>
                        </div>
                    }
                    .into_any()
                } else if !connected.get() {
                    view! {
                        <form
                            on:submit=on_login_submit
                            class="wh-surface-inset"
                            style="max-width:560px;display:flex;flex-direction:column;gap:15px;padding:20px;"
                        >
                            <div style="font-weight:800;font-size:15px;color:var(--wh-text-primary);">
                                "Liên kết tài khoản Locket (mã hóa AES-256-GCM)"
                            </div>

                            <label style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;font-weight:700;">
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

                            <label style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;font-weight:700;">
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

                            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:var(--wh-radius-sm);background:var(--wh-card-surface);border:1px solid var(--wh-border-subtle);">
                                <span style="font-size:12px;color:var(--wh-text-secondary);">
                                    "Mã hóa kèm mật khẩu để tự động làm mới phiên khi Refresh Token hết hạn"
                                </span>
                                <button
                                    type="button"
                                    role="switch"
                                    class="wh-switch"
                                    aria-label="Lưu mật khẩu mã hóa"
                                    attr:aria-checked=move || if save_password.get() { "true" } else { "false" }
                                    attr:data-checked=move || if save_password.get() { "true" } else { "false" }
                                    on:click=move |_| save_password.update(|v| *v = !*v)
                                >
                                    <span class="wh-switch-thumb" />
                                </button>
                            </div>

                            <button
                                type="submit"
                                class="wh-btn wh-btn-primary"
                                disabled=move || submitting.get()
                            >
                                {move || if submitting.get() {
                                    view! { <><span class="wh-spinner" /><span>"Đang xác thực & mã hóa..."</span></> }.into_any()
                                } else {
                                    view! { <><Icon name="flame" size=15 /><span>"Đăng nhập & Lưu lên Firestore"</span></> }.into_any()
                                }}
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
                                class="wh-surface-inset"
                                style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;"
                            >
                                <div style="display:flex;align-items:center;gap:11px;">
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
                                            <span style="font-weight:800;font-size:14.5px;">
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
                                <div class="wh-surface-inset" style="padding:16px;display:flex;flex-direction:column;gap:14px;">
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
                                                    style="position:relative;aspect-ratio:1/1;width:100%;border-radius:20px;overflow:hidden;background:#000000;border:1.5px solid var(--wh-border-strong);"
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
                                                                    style="position:absolute;top:10px;left:10px;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,0.84);border:1px solid var(--wh-orange-border);color:#ffffff;font-size:10.5px;font-weight:800;"
                                                                >
                                                                    {format!("#{}/{} · {}", idx + 1, total, f.name)}
                                                                </span>
                                                            </>
                                                        }
                                                        .into_any()
                                                    } else {
                                                        view! {
                                                            <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;text-align:center;color:var(--wh-text-secondary);font-size:12.5px;gap:8px;">
                                                                <span class="wh-icon-emblem">
                                                                    <Icon name="folder" size=18 />
                                                                </span>
                                                                <span>"Dán link thư mục Google Drive công khai và nhấn \"Lưu & Nạp thư mục\" để xem trước."</span>
                                                            </div>
                                                        }
                                                        .into_any()
                                                    }}

                                                    {/* Burned-in Bottom-Right Watermark Banner Preview (Drive ONLY — Pure Black × Vibrant Orange #FF6A00) */}
                                                    <div
                                                        style="position:absolute;right:12px;bottom:12px;max-width:88%;padding:7px 11px;border-radius:12px;background:rgba(0,0,0,0.88);border:1.5px solid var(--wh-orange);color:#ffffff;"
                                                    >
                                                        <div style="font-size:10px;line-height:1.38;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                                            <strong style="color:var(--wh-orange);">{acc_name}</strong>
                                                            " đã dùng tính năng giữ chuỗi tự động"
                                                        </div>
                                                        <div class="wh-mono" style="font-size:9.5px;font-weight:800;color:var(--wh-orange-light);">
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
                                                    style="padding:14px;border-radius:18px;background:#080808;border:1.5px solid var(--wh-orange-border);"
                                                >
                                                    <div style="border-radius:14px;background:#ffffff;overflow:hidden;color:#111111;">
                                                        <div style="padding:12px 15px;background:#000000;color:#ffffff;display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #ff6a00;">
                                                            <div>
                                                                <div style="font-weight:800;font-size:14px;">"Locket Streak"</div>
                                                                <div style="font-size:10px;color:#a3a3a3;">"Tự động duy trì chuỗi Locket cùng WindHub"</div>
                                                            </div>
                                                            <span style="padding:3px 9px;border-radius:999px;background:#ff6a00;color:#000000;font-size:10px;font-weight:800;">
                                                                "AUTO CHECK-IN"
                                                            </span>
                                                        </div>

                                                        <div style="padding:14px 15px;display:flex;flex-direction:column;gap:11px;">
                                                            <div style="font-size:12.5px;line-height:1.55;color:#262626;">
                                                                "Tài khoản "
                                                                <strong style="padding:2px 7px;border-radius:6px;background:rgba(255,106,0,0.14);color:#ff6a00;">
                                                                    {acc_name.clone()}
                                                                </strong>
                                                                " đã được duy trì chuỗi Locket cùng "
                                                                <strong style="padding:2px 7px;border-radius:6px;background:rgba(255,106,0,0.14);color:#ff6a00;">
                                                                    "WindHub"
                                                                </strong>
                                                            </div>

                                                            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 12px;border-radius:11px;background:#f5f5f5;border:1px solid #e5e5e5;font-size:10.5px;">
                                                                <div>
                                                                    <div style="color:#737373;font-weight:800;">"TÊN HIỂN THỊ"</div>
                                                                    <div style="font-weight:800;color:#080808;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                                        {acc_name}
                                                                    </div>
                                                                </div>
                                                                <div style="text-align:right;">
                                                                    <div style="color:#737373;font-weight:800;">"KHUNG GIỜ HẸN"</div>
                                                                    <div class="wh-mono" style="font-weight:800;color:#080808;">
                                                                        {move || format!("{} (GMT+7)", schedule_time.get())}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div style="border-top:1px dashed #d4d4d4;padding-top:10px;display:flex;align-items:center;justify-content:space-between;">
                                                                <div>
                                                                    <div style="font-size:9px;font-weight:800;color:#ff6a00;">"TỰ ĐỘNG GIỮ CHUỖI MIỄN PHÍ"</div>
                                                                    <div style="font-size:13px;font-weight:800;color:#000000;">{host_for_ticket.clone()}</div>
                                                                </div>
                                                                <span class="wh-mono" style="font-size:10px;font-weight:800;padding:4px 8px;border:1.5px solid #000000;border-radius:7px;color:#000000;">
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
                                        {move || {
                                            if posting_now.get() {
                                                view! { <><span class="wh-spinner" /><span>"Đang xử lý & đăng lên Locket..."</span></> }.into_any()
                                            } else if photo_source.get() == "drive" {
                                                view! { <><Icon name="send" size=14 /><span>"Đăng tấm ảnh này ngay"</span></> }.into_any()
                                            } else {
                                                view! { <><Icon name="send" size=14 /><span>"Đăng Thẻ giữ chuỗi ngay"</span></> }.into_any()
                                            }
                                        }}
                                    </button>
                                </div>

                                {/* Right Configuration Controls */}
                                <div style="display:flex;flex-direction:column;gap:14px;">
                                    {/* Segmented Pill Source Switcher */}
                                    <div class="wh-tabs" style="display:grid;grid-template-columns:1fr 1fr;width:100%;">
                                        <button
                                            type="button"
                                            class="wh-tab"
                                            style="justify-content:center;"
                                            attr:data-active=move || if photo_source.get() == "ticket" { "true" } else { "false" }
                                            on:click=move |_| photo_source.set("ticket".to_string())
                                        >
                                            "Thẻ WindHub"
                                        </button>
                                        <button
                                            type="button"
                                            class="wh-tab"
                                            style="justify-content:center;"
                                            attr:data-active=move || if photo_source.get() == "drive" { "true" } else { "false" }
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
                                        <div class="wh-surface-inset" style="padding:15px;border-color:var(--wh-orange-border);display:flex;flex-direction:column;gap:12px;">
                                            <label style="font-size:12.5px;font-weight:700;">
                                                "Link thư mục Google Drive công khai (lưu thẳng lên Cloud Firestore)"
                                            </label>
                                            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                                <input
                                                    type="url"
                                                    class="wh-input wh-mono"
                                                    style="flex:1;min-width:200px;"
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
                                                        <div style="display:flex;flex-direction:column;gap:10px;">
                                                            <div style="display:flex;justify-content:space-between;font-size:12px;">
                                                                <span>
                                                                    "Ảnh sẽ đăng kế tiếp: "
                                                                    <strong class="wh-mono" style="color:var(--wh-orange);">
                                                                        {move || format!("#{}/{}", drive_next_index.get() + 1, count)}
                                                                    </strong>
                                                                </span>
                                                                <span class="wh-mono" style="color:var(--wh-text-secondary);">
                                                                    {format!("Trang {}/{}", pg + 1, total_pages)}
                                                                </span>
                                                            </div>

                                                            <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:7px;">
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
                                                                                        "position:relative;aspect-ratio:1/1;padding:0;border-radius:10px;overflow:hidden;cursor:pointer;background:#080808;border:2.5px solid {};transition:transform 160ms var(--wh-ease-spring);",
                                                                                        if active { "var(--wh-orange)" } else { "var(--wh-border-default)" }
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
                                                                                    style="position:absolute;top:4px;left:4px;padding:1px 5px;border-radius:5px;background:rgba(0,0,0,0.82);color:#ffffff;font-size:9.5px;font-weight:800;"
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

                                                                    <div style="display:flex;gap:5px;">
                                                                        <input
                                                                            type="number"
                                                                            min=1
                                                                            max=count
                                                                            class="wh-input wh-mono"
                                                                            style="width:88px;padding:4px 8px;font-size:11.5px;"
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
                                    <div class="wh-surface-inset" style="padding:15px;display:flex;flex-direction:column;gap:11px;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                            <span style="font-size:13px;font-weight:700;">"Giờ hẹn tự động hằng ngày (GMT+7)"</span>
                                            <input
                                                type="time"
                                                class="wh-input wh-mono"
                                                style="width:132px;font-weight:800;"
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

                                    {/* Animated Sliding Switches replacing raw checkboxes */}
                                    <div class="wh-surface-inset" style="padding:14px 16px;display:flex;flex-direction:column;gap:11px;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                            <span style="font-size:13px;font-weight:700;">"Tự động giữ chuỗi hằng ngày"</span>
                                            <button
                                                type="button"
                                                role="switch"
                                                class="wh-switch"
                                                aria-label="Tự động giữ chuỗi"
                                                attr:aria-checked=move || if streak_enabled.get() { "true" } else { "false" }
                                                attr:data-checked=move || if streak_enabled.get() { "true" } else { "false" }
                                                on:click=move |_| streak_enabled.update(|v| *v = !*v)
                                            >
                                                <span class="wh-switch-thumb" />
                                            </button>
                                        </div>

                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                            <span style="font-size:13px;font-weight:700;">"Đăng ở chế độ Chỉ mình tôi"</span>
                                            <button
                                                type="button"
                                                role="switch"
                                                class="wh-switch"
                                                aria-label="Chỉ mình tôi"
                                                attr:aria-checked=move || if is_private.get() { "true" } else { "false" }
                                                attr:data-checked=move || if is_private.get() { "true" } else { "false" }
                                                on:click=move |_| is_private.update(|v| *v = !*v)
                                            >
                                                <span class="wh-switch-thumb" />
                                            </button>
                                        </div>

                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                            <span style="font-size:13px;font-weight:700;">"Tự xóa ảnh ngay sau khi đăng"</span>
                                            <button
                                                type="button"
                                                role="switch"
                                                class="wh-switch"
                                                aria-label="Tự xóa ảnh sau khi đăng"
                                                attr:aria-checked=move || if auto_delete.get() { "true" } else { "false" }
                                                attr:data-checked=move || if auto_delete.get() { "true" } else { "false" }
                                                on:click=move |_| auto_delete.update(|v| *v = !*v)
                                            >
                                                <span class="wh-switch-thumb" />
                                            </button>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-primary"
                                        disabled=move || saving_cfg.get()
                                        on:click=on_save_config
                                    >
                                        {move || if saving_cfg.get() {
                                            view! { <><span class="wh-spinner" /><span>"Đang lưu lên Firestore..."</span></> }.into_any()
                                        } else {
                                            view! { <><Icon name="check" size=15 /><span>"Lưu cấu hình giữ chuỗi"</span></> }.into_any()
                                        }}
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
    let copied_uid = RwSignal::new(false);
    let fb_worker = read_env_config().facebook_worker_url;

    let run_analysis = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        copied_uid.set(false);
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
        <div class="wh-card" style="padding:22px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;align-items:center;gap:11px;">
                <span class="wh-icon-emblem" style="width:40px;height:40px;">
                    <Icon name="globe" size=19 />
                </span>
                <div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <h2 style="margin:0;font-size:18px;font-weight:800;">"Facebook URL & UID Analyzer v4.1"</h2>
                        <span class="wh-badge wh-badge-orange">"ZERO-COOKIE · RUST WASM"</span>
                    </div>
                    <p style="margin:3px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Chuẩn hóa mọi liên kết Facebook (profile.php, people, groups, pages, permalink, watch, reels) và trích xuất định danh tức thì."
                    </p>
                </div>
            </div>

            <form on:submit=run_analysis style="display:flex;gap:9px;flex-wrap:wrap;">
                <input
                    type="text"
                    class="wh-input wh-mono"
                    style="flex:1;min-width:240px;"
                    placeholder="Dán link Facebook, Username hoặc dãy số UID..."
                    prop:value=move || input_url.get()
                    on:input=move |ev| input_url.set(event_target_value(&ev))
                />
                <button type="submit" class="wh-btn wh-btn-primary">
                    {move || if enriching.get() {
                        view! { <><span class="wh-spinner" /><span>"Đang truy vấn..."</span></> }.into_any()
                    } else {
                        view! { <><Icon name="search" size=14 /><span>"Phân tích ngay"</span></> }.into_any()
                    }}
                </button>
            </form>

            {move || {
                let Some(res): Option<FbAnalysisResult> = result_sig.get() else {
                    return view! { <span /> }.into_any();
                };
                if !res.valid {
                    return view! {
                        <div class="wh-input-error" style="padding:13px 15px;border-radius:var(--wh-radius-sm);background:var(--wh-danger-soft);border:1.5px solid var(--wh-danger);color:var(--wh-danger);font-weight:700;">
                            {res.reason.unwrap_or_else(|| "Liên kết không hợp lệ.".to_string())}
                        </div>
                    }
                    .into_any();
                }

                let json_export = serde_json::to_string_pretty(&res).unwrap_or_default();
                let uid_copy = res.uid.clone().unwrap_or_default();

                view! {
                    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(290px, 1fr));gap:14px;">
                        <div class="wh-surface-inset" style="padding:16px;display:flex;flex-direction:column;gap:12px;">
                            <div style="display:flex;align-items:center;justify-content:space-between;">
                                <span class="wh-badge wh-badge-solid-orange">{res.entity_type.clone()}</span>
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    on:click=move |_| {
                                        download_text_blob("facebook-osint-report.json", "application/json", &json_export);
                                        ctx.toast("success", "Đã xuất báo cáo JSON!");
                                    }
                                >
                                    <Icon name="download" size=13 />
                                    <span>"Xuất JSON"</span>
                                </button>
                            </div>

                            <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">
                                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                    <span style="color:var(--wh-text-secondary);">"UID / ID:"</span>
                                    <strong class="wh-mono" style="color:var(--wh-orange);font-size:14px;">
                                        {res.uid.clone().unwrap_or_else(|| "Chưa có trong URL".to_string())}
                                    </strong>
                                    {if !uid_copy.is_empty() {
                                        view! {
                                            <button
                                                type="button"
                                                class=move || if copied_uid.get() { "wh-btn wh-btn-primary wh-btn-sm wh-celebrate" } else { "wh-btn wh-btn-sm" }
                                                style="padding:0 8px;min-height:26px;"
                                                on:click=move |_| {
                                                    copy_to_clipboard(&uid_copy);
                                                    copied_uid.set(true);
                                                    ctx.toast("success", "Đã sao chép UID!");
                                                }
                                            >
                                                <Icon name=if copied_uid.get() { "check" } else { "copy" } size=12 />
                                            </button>
                                        }
                                        .into_any()
                                    } else {
                                        view! { <span /> }.into_any()
                                    }}
                                </div>
                                <div>
                                    <span style="color:var(--wh-text-secondary);">"Username: "</span>
                                    <span class="wh-mono" style="font-weight:700;">{res.username.unwrap_or_else(|| "—".to_string())}</span>
                                </div>
                                <div>
                                    <span style="color:var(--wh-text-secondary);">"Tên hiển thị: "</span>
                                    <span style="font-weight:700;">{res.name.unwrap_or_else(|| "—".to_string())}</span>
                                </div>
                                <div>
                                    <span style="color:var(--wh-text-secondary);">"Host / Path: "</span>
                                    <span class="wh-mono">{format!("{}{}", res.host, res.path)}</span>
                                </div>
                            </div>
                        </div>

                        <div class="wh-surface-inset" style="padding:16px;display:flex;flex-direction:column;gap:8px;">
                            <div style="font-size:12.5px;font-weight:800;">"Liên kết chuẩn hóa đa giao diện"</div>
                            {res.profile_links
                                .into_iter()
                                .map(|lnk| {
                                    let u = lnk.url.clone();
                                    view! {
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:var(--wh-radius-xs);background:var(--wh-card-surface);border:1px solid var(--wh-border-subtle);font-size:12px;">
                                            <span style="font-weight:700;">{lnk.label}</span>
                                            <a
                                                href=u
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                class="wh-mono"
                                                style="color:var(--wh-orange);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px;"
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
                    ctx.toast("success", "Đã tìm thấy các khung hình Anime khớp nhất!");
                }
                _ => ctx.toast("error", "Không thể truy vấn trace.moe. Vui lòng thử lại."),
            }
        });
    };

    view! {
        <div class="wh-card" style="padding:22px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
                <div style="display:flex;align-items:center;gap:11px;">
                    <span class="wh-icon-emblem" style="width:40px;height:40px;">
                        <Icon name="search" size=19 />
                    </span>
                    <div>
                        <h2 style="margin:0;font-size:18px;font-weight:800;">"Anime Frame Finder (trace.moe)"</h2>
                        <p style="margin:3px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                            "Tải lên ảnh chụp màn hình Anime để xác định chính xác tên bộ phim, số tập và mốc giây xuất hiện."
                        </p>
                    </div>
                </div>

                <label class="wh-btn wh-btn-primary" style="cursor:pointer;">
                    {move || if searching.get() {
                        view! { <><span class="wh-spinner" /><span>"Đang nhận diện..."</span></> }.into_any()
                    } else {
                        view! { <><Icon name="upload" size=14 /><span>"Chọn ảnh khung hình Anime"</span></> }.into_any()
                    }}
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
                        <div class="wh-surface-inset" style="padding:36px 20px;border-style:dashed;text-align:center;color:var(--wh-text-secondary);font-size:13px;">
                            "Chưa có ảnh truy vấn. Chọn một khung hình Anime bất kỳ để bắt đầu đối chiếu cơ sở dữ liệu AniList."
                        </div>
                    }
                    .into_any()
                } else {
                    view! {
                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:12px;">
                            {hits
                                .into_iter()
                                .enumerate()
                                .map(|(idx, h)| {
                                    let img_src = h.image_url;
                                    let title_text = h.title;
                                    let title_alt = title_text.clone();
                                    let sim_label = format!("Khớp {}%", h.similarity_pct);
                                    let meta_label = format!("{} · {}", h.episode, h.timestamp);
                                    view! {
                                        <article
                                            class="wh-surface-elevated wh-stagger"
                                            style=format!("--i:{};overflow:hidden;", idx)
                                        >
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
                                            <div style="padding:13px 15px;display:flex;flex-direction:column;gap:7px;">
                                                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                                    <span class="wh-badge wh-badge-solid-orange">
                                                        {sim_label}
                                                    </span>
                                                    <span class="wh-mono" style="font-size:11px;font-weight:700;color:var(--wh-text-secondary);">
                                                        {meta_label}
                                                    </span>
                                                </div>
                                                <div style="font-weight:800;font-size:14px;">{title_text}</div>
                                                {if !h.video_url.is_empty() {
                                                    let v_url = h.video_url;
                                                    view! {
                                                        <a
                                                            href=v_url
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            class="wh-mono"
                                                            style="font-size:11.5px;font-weight:700;color:var(--wh-orange);"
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
    let checking = RwSignal::new(false);

    let check_worker = move |_| {
        let base = worker_url.get_untracked();
        checking.set(true);
        spawn_local(async move {
            let res = http_json_request(
                &format!("{}/health", base.trim_end_matches('/')),
                "GET",
                None,
                None,
            )
            .await;
            checking.set(false);
            match res {
                Ok((st, txt)) if st < 300 => {
                    status_msg.set(format!("Máy chủ Celebrity Worker phản hồi tốt: {}", txt));
                    ctx.toast("success", "Celebrity Worker đang trực tuyến!");
                }
                Err(e) => ctx.toast("error", e),
                _ => ctx.toast("error", "Máy chủ Celebrity đang khởi động (Render Cold Start)."),
            }
        });
    };

    view! {
        <div class="wh-card" style="padding:22px;display:flex;flex-direction:column;gap:16px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                <div style="display:flex;align-items:center;gap:11px;">
                    <span class="wh-icon-emblem" style="width:40px;height:40px;">
                        <Icon name="shield" size=19 />
                    </span>
                    <div>
                        <h2 style="margin:0;font-size:18px;font-weight:800;">"Locket Celebrity Hub (Admin)"</h2>
                        <p style="margin:3px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                            "Quản trị danh mục tài khoản Celebrity và điều phối lời mời kết bạn nội bộ."
                        </p>
                    </div>
                </div>
                <span class="wh-badge wh-badge-solid-orange">"ADMIN ONLY"</span>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <input
                    type="url"
                    class="wh-input wh-mono"
                    style="flex:1;min-width:230px;"
                    prop:value=move || worker_url.get()
                    on:input=move |ev| worker_url.set(event_target_value(&ev))
                />
                <button
                    type="button"
                    class="wh-btn wh-btn-primary"
                    disabled=move || checking.get()
                    on:click=check_worker
                >
                    {move || if checking.get() {
                        view! { <><span class="wh-spinner" /><span>"Đang kiểm tra..."</span></> }.into_any()
                    } else {
                        view! { <span>"Kiểm tra kết nối Worker"</span> }.into_any()
                    }}
                </button>
            </div>

            <Show when=move || !status_msg.get().is_empty()>
                <pre class="wh-mono wh-surface-inset" style="margin:0;padding:12px 14px;font-size:12px;color:var(--wh-orange-secondary);overflow-x:auto;">
                    {move || status_msg.get()}
                </pre>
            </Show>
        </div>
    }
}
