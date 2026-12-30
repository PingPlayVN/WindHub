//! Playful Premium Extensions Hub (`/extensions`) & Full-Parity Native Rust/WASM Extension Workspaces inside Spatial Floating Window:
//! 1. Locket Auto Streak (Firestore Sync, Display Name Ticket with SVG QR, Google Drive Sequential Queue + 8-item Pager + When-Finished Loop/Ticket + Custom Time Spinner + Last Status)
//! 2. Locket Celebrity Hub (Full Admin Suite: Server & AppCheck DeviceToken Registration, Account Scan + CSV/JSON Export, 112+ Firestore Celebrity Directory + 6 Slot Filters, Direct Lookup & Send Request, Incoming/Outgoing Requests Manager)
//! 3. Facebook Analyzer v4.1 (`windhub_core::fb_osint` + Paste Button + Worker enrichment + Full OSINT Field Table + JSON export)
//! 4. Anime Frame Finder (`trace.moe` FormData Upload + Image URL Search + Ctrl+V Clipboard Paste + Query Preview + AniList Link)

use crate::{
    bridge::{
        copy_to_clipboard, current_origin, download_text_blob, fetch_firebase_id_token,
        http_form_image_post, http_json_request, http_json_request_with_headers, ls_get,
        ls_remove, ls_set, open_new_tab, paste_clipboard_text, read_env_config, sign_in_google,
        ss_get, ss_remove, ss_set, try_fetch_firebase_id_token,
    },
    icons::Icon,
    shell::{InlineSiblingItem, InlineWorkspaceHeader},
    state::AppContext,
};
use leptos::{portal::Portal, prelude::*, task::spawn_local};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use wasm_bindgen::JsCast;
use windhub_core::fb_osint::{analyze_facebook_input, FbAnalysisResult};

struct ExtensionMeta {
    id: &'static str,
    folder_id: &'static str,
    title: &'static str,
    subtitle: &'static str,
    category: &'static str,
    category_label: &'static str,
    badge: &'static str,
    protocol_note: &'static str,
    icon: &'static str,
    tags: &'static [&'static str],
    admin_only: bool,
}

const EXTENSION_CATALOG: &[ExtensionMeta] = &[
    ExtensionMeta {
        id: "locket-streak-auto",
        folder_id: "LocketStreakTool",
        title: "Locket Auto Streak",
        subtitle: "Lưu link thư mục Google Drive thẳng lên Cloud Firestore để tự động đăng mỗi ngày 1 tấm ảnh theo thứ tự kèm ép banner góc phải.",
        category: "automation",
        category_label: "Tự động hóa",
        badge: "AES-256-GCM",
        protocol_note: "Firestore · Google Drive",
        icon: "flame",
        tags: &["Giữ chuỗi 24/7", "Google Drive Queue", "Auto Cron"],
        admin_only: false,
    },
    ExtensionMeta {
        id: "locket-celebrity-hub",
        folder_id: "LocketCelebrityTool",
        title: "Locket Celebrity Hub",
        subtitle: "Trích xuất toàn bộ tài khoản Celebrity đang kết bạn, kiểm tra slot trống từ kho 112+ ngôi sao và quản lý lời mời kết bạn.",
        category: "automation",
        category_label: "Tự động hóa",
        badge: "Chỉ Admin",
        protocol_note: "Admin Guard · Cloud Worker",
        icon: "crown",
        tags: &["Chỉ Admin", "Quét Celeb", "Firestore Sync"],
        admin_only: true,
    },
    ExtensionMeta {
        id: "facebook-profile",
        folder_id: "FacebookProfileTool",
        title: "Facebook Analyzer v4.1",
        subtitle: "Bóc tách mọi định dạng URL Facebook, trích xuất UID định danh và tạo ma trận liên kết chuẩn hóa không dùng Cookie.",
        category: "osint",
        category_label: "OSINT & URL",
        badge: "Zero-Cookie",
        protocol_note: "Rust WASM · 100% Local",
        icon: "globe",
        tags: &["Trích xuất UID", "Canonical URL", "Xuất JSON"],
        admin_only: false,
    },
    ExtensionMeta {
        id: "anime-frame-finder",
        folder_id: "AnimeTraceTool",
        title: "Anime Frame Finder",
        subtitle: "Nhận diện ngược khung hình Anime qua trace.moe & AniList (hỗ trợ dán ảnh Ctrl+V, nhập URL ảnh & xem trích đoạn video).",
        category: "vision",
        category_label: "Thị giác AI",
        badge: "trace.moe AI",
        protocol_note: "Ctrl+V · AniList",
        icon: "search",
        tags: &["Dán ảnh Ctrl+V", "URL Search", "AniList"],
        admin_only: false,
    },
];

/// Supports `?ext=` and `?open=` matching either `id` or `folderId` (case-insensitive)
fn extract_ext_query(search: &str) -> Option<&'static str> {
    let q = search.trim_start_matches('?');
    for pair in q.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if (k.eq_ignore_ascii_case("ext") || k.eq_ignore_ascii_case("open")) && !v.is_empty() {
                let decoded = js_sys::decode_uri_component(v)
                    .ok()
                    .and_then(|s| s.as_string())
                    .unwrap_or_else(|| v.to_string());
                for item in EXTENSION_CATALOG {
                    if item.id.eq_ignore_ascii_case(&decoded)
                        || item.folder_id.eq_ignore_ascii_case(&decoded)
                    {
                        return Some(item.id);
                    }
                }
            }
        }
    }
    None
}

#[component]
pub fn ExtensionsPage() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let filter_cat = RwSignal::new("all".to_string());
    let search_q = RwSignal::new(String::new());
    let active_ext = RwSignal::new(extract_ext_query(&ctx.query.get_untracked()));

    Effect::new(move |_| {
        let q = ctx.query.get();
        let matched = extract_ext_query(&q);
        if let Some(id) = matched {
            if let Some(meta) = EXTENSION_CATALOG.iter().find(|e| e.id == id) {
                if meta.admin_only && !ctx.auth.get().is_admin && !ctx.auth.get().loading {
                    ctx.toast("error", "Tiện ích này hiện đang tạm khóa, chỉ dành cho Quản trị viên.");
                    active_ext.set(None);
                    return;
                }
            }
        }
        active_ext.set(matched);
    });

    let open_extension = move |ext_id: &'static str| {
        let Some(meta) = EXTENSION_CATALOG.iter().find(|e| e.id == ext_id) else {
            return;
        };
        if meta.admin_only && !ctx.auth.get_untracked().is_admin {
            ctx.toast("error", "Tiện ích này hiện đang tạm khóa, chỉ dành cho Quản trị viên.");
            return;
        }
        let target_path = format!("/extensions?ext={}", meta.id);
        ctx.record_tool_open(meta.id, meta.title, meta.category_label, &target_path);
        active_ext.set(Some(meta.id));
        ctx.navigate(&target_path);
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            {move || {
                if let Some(cur_id) = active_ext.get() {
                    let is_adm = ctx.auth.get().is_admin;
                    let meta = EXTENSION_CATALOG
                        .iter()
                        .find(|e| e.id == cur_id)
                        .unwrap_or(&EXTENSION_CATALOG[0]);
                    let share_url = format!("{}/extensions?ext={}", current_origin(), meta.id);
                    let sibs: Vec<InlineSiblingItem> = EXTENSION_CATALOG
                        .iter()
                        .filter(|e| !e.admin_only || is_adm)
                        .map(|e| InlineSiblingItem {
                            id: e.id,
                            title: e.title,
                            icon: e.icon,
                        })
                        .collect();

                    return view! {
                        <div class="wh-page-enter" style="display:flex;flex-direction:column;gap:16px;">
                            <InlineWorkspaceHeader
                                item_id=meta.id
                                title=meta.title
                                category_label=meta.category_label
                                badge=meta.badge
                                icon=meta.icon
                                back_label="Tất cả tiện ích"
                                share_url=share_url
                                share_subtitle=meta.subtitle
                                siblings=sibs
                                on_select_sibling=Callback::new(move |next_id: &'static str| {
                                    open_extension(next_id);
                                })
                                on_back=Callback::new(move |_| {
                                    active_ext.set(None);
                                    ctx.navigate("/extensions");
                                })
                            />

                            {match cur_id {
                                "locket-streak-auto" => view! { <LocketStreakWorkspace /> }.into_any(),
                                "locket-celebrity-hub" => view! { <LocketCelebWorkspace /> }.into_any(),
                                "facebook-profile" => view! { <FacebookAnalyzerWorkspace /> }.into_any(),
                                "anime-frame-finder" => view! { <AnimeFinderWorkspace /> }.into_any(),
                                _ => view! { <LocketStreakWorkspace /> }.into_any(),
                            }}
                        </div>
                    }
                    .into_any();
                }

                view! {
                    <div style="display:flex;flex-direction:column;gap:18px;">
                        {/* Header Banner */}
                        <div
                            class="wh-card wh-stagger"
                            style="--i:0;padding:22px 24px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;border-color:var(--wh-orange-border);"
                        >
                            <div style="max-width:650px;">
                                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                                    <span class="wh-badge wh-badge-solid-orange">
                                        <Icon name="flame" size=11 />
                                        <span>"EXTENSIONS & AUTOMATION"</span>
                                    </span>
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-ghost wh-btn-sm"
                                        style="min-height:24px;padding:0 8px;font-size:11px;"
                                        on:click=move |ev| {
                                            ev.stop_propagation();
                                            ctx.navigate("/tools");
                                        }
                                    >
                                        <Icon name="terminal" size=12 />
                                        <span>"Công cụ WASM"</span>
                                        <Icon name="arrow-up-right" size=11 />
                                    </button>
                                </div>
                                <h1 style="margin:9px 0 5px;font-family:var(--wh-font-display);font-size:22px;font-weight:800;letter-spacing:-0.025em;">
                                    "Tiện ích Mở rộng & Tự động hóa Đám mây"
                                </h1>
                                <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;line-height:1.58;">
                                    "Bộ tiện ích chuyên sâu kết hợp phân tích OSINT cục bộ trên WebAssembly và tác vụ tự động hóa Locket mã hóa AES-256-GCM trên Cloud Firestore."
                                </p>
                            </div>

                            <div style="min-width:min(100%, 220px);flex:1 1 240px;">
                                <input
                                    type="search"
                                    class="wh-input"
                                    placeholder="Lọc nhanh tiện ích..."
                                    prop:value=move || search_q.get()
                                    on:input=move |ev| search_q.set(event_target_value(&ev))
                                />
                            </div>
                        </div>

                        {/* Category Filter Tabs */}
                        <div>
                            <div class="wh-tabs" role="tablist" aria-label="Danh mục tiện ích">
                                {[
                                    ("all", "Tất cả (4)"),
                                    ("automation", "Tự động hóa (2)"),
                                    ("osint", "OSINT & URL (1)"),
                                    ("vision", "Thị giác AI (1)"),
                                ]
                                .into_iter()
                                .map(|(id, label)| {
                                    view! {
                                        <button
                                            type="button"
                                            role="tab"
                                            class="wh-tab"
                                            aria-selected=move || if filter_cat.get() == id { "true" } else { "false" }
                                            data-active=move || if filter_cat.get() == id { "true" } else { "false" }
                                            on:click=move |_| filter_cat.set(id.to_string())
                                        >
                                            {label}
                                        </button>
                                    }
                                })
                                .collect_view()}
                            </div>
                        </div>

                        {/* Extension Cards Grid (Zero nested interactive elements inside <article>) */}
                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 275px), 1fr));gap:14px;">
                            {move || {
                                let cat = filter_cat.get();
                                let q = search_q.get().to_lowercase();
                                let is_adm = ctx.auth.get().is_admin;

                                EXTENSION_CATALOG
                                    .iter()
                                    .filter(|ext| {
                                        (cat == "all" || ext.category == cat)
                                            && (q.is_empty()
                                                || ext.title.to_lowercase().contains(&q)
                                                || ext.subtitle.to_lowercase().contains(&q)
                                                || ext.tags.iter().any(|t| t.to_lowercase().contains(&q)))
                                    })
                                    .enumerate()
                                    .map(|(idx, ext)| {
                                        let id = ext.id;
                                        let title = ext.title;
                                        let subtitle = ext.subtitle;
                                        let cat_lbl = ext.category_label;
                                        let badge = ext.badge;
                                        let note = ext.protocol_note;
                                        let icon = ext.icon;
                                        let tags = ext.tags;
                                        let locked = ext.admin_only && !is_adm;

                                        view! {
                                            <article
                                                class="wh-card wh-card-interactive wh-stagger"
                                                style=format!(
                                                    "--i:{};padding:22px;display:flex;flex-direction:column;justify-content:space-between;gap:18px;{}",
                                                    idx + 1,
                                                    if locked { "opacity:0.82;" } else { "" }
                                                )
                                            >
                                                <button
                                                    type="button"
                                                    on:click=move |ev| {
                                                        ev.stop_propagation();
                                                        open_extension(id);
                                                    }
                                                    style="display:flex;flex-direction:column;gap:13px;background:none;border:none;padding:0;color:inherit;text-align:left;cursor:pointer;width:100%;"
                                                >
                                                    <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
                                                        <span class="wh-icon-emblem">
                                                            <Icon name=icon size=19 />
                                                        </span>
                                                        <span class=if locked { "wh-badge" } else { "wh-badge wh-badge-orange" }>
                                                            {if locked {
                                                                view! { <><Icon name="lock" size=10 /><span>"Chỉ Admin"</span></> }.into_any()
                                                            } else {
                                                                view! { <span>{badge}</span> }.into_any()
                                                            }}
                                                        </span>
                                                    </div>

                                                    <div style="width:100%;">
                                                        <div class="wh-mono" style="font-size:10.5px;font-weight:700;color:var(--wh-orange);text-transform:uppercase;letter-spacing:0.05em;">
                                                            {cat_lbl}
                                                        </div>
                                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 7px;">
                                                            <h2 style="margin:0;font-size:16.5px;font-weight:800;color:var(--wh-text-primary);">
                                                                {title}
                                                            </h2>
                                                            <span class="wh-arrow-hint">
                                                                <Icon name=if locked { "lock" } else { "arrow-up-right" } size=16 />
                                                            </span>
                                                        </div>
                                                        <p style="margin:0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.58;">
                                                            {subtitle}
                                                        </p>
                                                    </div>

                                                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                                        {tags
                                                            .iter()
                                                            .map(|tg| view! { <span class="wh-badge" style="font-size:10px;">{*tg}</span> })
                                                            .collect_view()}
                                                    </div>
                                                </button>

                                                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--wh-border-subtle);padding-top:13px;">
                                                    <span class="wh-mono" style="font-size:11px;font-weight:600;color:var(--wh-text-secondary);">
                                                        {note}
                                                    </span>
                                                    <div style="display:flex;align-items:center;gap:6px;">
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-sm"
                                                            style="padding:0 9px;"
                                                            title="Chia sẻ liên kết tiện ích"
                                                            aria-label="Chia sẻ tiện ích"
                                                            on:click=move |ev| {
                                                                ev.stop_propagation();
                                                                let url = format!("{}/extensions?ext={}", current_origin(), id);
                                                                ctx.open_share(title, subtitle, url);
                                                            }
                                                        >
                                                            <Icon name="share" size=13 />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            class=if locked { "wh-btn wh-btn-sm" } else { "wh-btn wh-btn-primary wh-btn-sm" }
                                                            on:click=move |ev| {
                                                                ev.stop_propagation();
                                                                open_extension(id);
                                                            }
                                                        >
                                                            {if locked {
                                                                view! { <><Icon name="lock" size=12 /><span>"Chỉ Admin"</span></> }.into_any()
                                                            } else {
                                                                view! { <><span>"Mở tiện ích"</span><Icon name="arrow-up-right" size=13 /></> }.into_any()
                                                            }}
                                                        </button>
                                                    </div>
                                                </div>
                                            </article>
                                        }
                                    })
                                    .collect_view()
                            }}
                        </div>
                    </div>
                }
                .into_any()
            }}
        </div>
    }
}

/* ============================================================================
   EXTENSION 1: LOCKET AUTO STREAK (FULL PARITY: SPINNER TIME, QR, WHEN-FINISHED, PREV/NEXT, STATUS)
   ============================================================================ */

const DRIVE_PAGE_SIZE: usize = 8;

fn default_true_bool() -> bool {
    true
}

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
    #[serde(default = "default_true_bool")]
    show_streak_on_image: bool,
    photo_source: String,
    drive_folder_id: String,
    drive_folder_url: String,
    drive_next_index: usize,
    drive_cached_total: usize,
    drive_when_finished: String,
    #[serde(rename = "lastStreakDateVN")]
    last_streak_date_vn: String,
    last_streak_count: usize,
    last_post_status: String,
    last_drive_file_name: String,
    last_drive_warning: String,
    telegram_enabled: bool,
    telegram_chat_id: String,
    has_custom_telegram_bot_token: bool,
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

fn parse_hh_mm(val: &str) -> (i32, i32) {
    if let Some((h, m)) = val.trim().split_once(':') {
        let hh = h.parse::<i32>().unwrap_or(20).clamp(0, 23);
        let mm = m.parse::<i32>().unwrap_or(0).clamp(0, 59);
        return (hh, mm);
    }
    (20, 0)
}

fn fmt_hh_mm(hour: i32, minute: i32) -> String {
    let h = hour.rem_euclid(24);
    let m = minute.rem_euclid(60);
    format!("{:02}:{:02}", h, m)
}

#[component]
fn LocketStreakWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let env_cfg = read_env_config();
    let default_worker_url = env_cfg.locket_streak_worker_url.clone();
    let initial_worker_url = ls_get("windhub-locket-worker-url")
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(env_cfg.locket_streak_worker_url);
    let worker_url = RwSignal::new(initial_worker_url);
    let worker_version = RwSignal::new(String::new());
    let worker_health_checked = RwSignal::new(false);
    let show_worker_cfg = RwSignal::new(false);
    let site_origin = env_cfg.site_origin;
    let site_extensions_url = format!("{}/extensions", site_origin);

    let loading_status = RwSignal::new(false);
    let connected = RwSignal::new(false);
    let account = RwSignal::new(LocketAccountSummary::default());
    let alive = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true));
    {
        let alive_cleanup = alive.clone();
        on_cleanup(move || alive_cleanup.store(false, std::sync::atomic::Ordering::Relaxed));
    }

    let email = RwSignal::new(String::new());
    let password = RwSignal::new(String::new());
    let show_password = RwSignal::new(false);
    let save_password = RwSignal::new(true);
    let submitting = RwSignal::new(false);

    // Config state (NO user caption selector; show_streak_on_image controls whether current streak day count appears on posted image)
    let photo_source = RwSignal::new("ticket".to_string()); // "ticket" | "drive"
    let schedule_time = RwSignal::new("20:00".to_string());
    let streak_enabled = RwSignal::new(true);
    let is_private = RwSignal::new(true);
    let auto_delete = RwSignal::new(false);
    let show_streak_on_image = RwSignal::new(true);
    let telegram_enabled = RwSignal::new(false);
    let telegram_chat_id = RwSignal::new(String::new());
    let telegram_bot_token = RwSignal::new(String::new());
    let show_tg_token = RwSignal::new(false);
    let tg_guide_step = RwSignal::new(0_usize);
    let tg_guide_zoomed = RwSignal::new(false);
    let testing_telegram = RwSignal::new(false);

    let drive_url = RwSignal::new(String::new());
    let drive_files = RwSignal::new(Vec::<DriveFileThumb>::new());
    let drive_total = RwSignal::new(0_usize);
    let drive_next_index = RwSignal::new(0_usize);
    let drive_when_finished = RwSignal::new("loop".to_string()); // "loop" | "ticket"
    let drive_page = RwSignal::new(0_usize);
    let jump_input = RwSignal::new(String::new());
    let inspecting_drive = RwSignal::new(false);
    let saving_cfg = RwSignal::new(false);
    let posting_now = RwSignal::new(false);

    let site_extensions_stored = StoredValue::new(site_extensions_url);

    let alive_inspect_fn = alive.clone();
    let inspect_drive_folder = move |url_val: String, auto_save: bool| {
        let cleaned = url_val.trim().to_string();
        if cleaned.is_empty() {
            ctx.toast("error", "Vui lòng dán link thư mục Google Drive.");
            return;
        }
        let base = worker_url.get_untracked();
        let s_url = site_extensions_stored.get_value();
        let alive_inspect = alive_inspect_fn.clone();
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

            if !alive_inspect.load(std::sync::atomic::Ordering::Relaxed) {
                return;
            }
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

    let alive_status_fn = alive.clone();
    let load_status = move || {
        if !ctx.auth.get_untracked().signed_in {
            return;
        }
        let base = worker_url.get_untracked();
        let alive_async = alive_status_fn.clone();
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

            if !alive_async.load(std::sync::atomic::Ordering::Relaxed) {
                return;
            }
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
                        show_streak_on_image.set(acc.show_streak_on_image);
                        telegram_enabled.set(acc.telegram_enabled);
                        telegram_chat_id.set(acc.telegram_chat_id.clone());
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

    let alive_probe_fn = alive.clone();
    let probe_worker_health = move || {
        let base = worker_url.get_untracked();
        let alive_async = alive_probe_fn.clone();
        spawn_local(async move {
            if let Ok((st, txt)) = http_json_request(
                &format!("{}/health", base.trim_end_matches('/')),
                "GET",
                None,
                None,
            )
            .await
            {
                if !alive_async.load(std::sync::atomic::Ordering::Relaxed) {
                    return;
                }
                if st < 300 {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    let ver = v["version"].as_str().unwrap_or("").trim().to_string();
                    worker_version.set(ver);
                    worker_health_checked.set(true);
                }
            }
        });
    };
    let probe_worker_stored = StoredValue::new(probe_worker_health);

    Effect::new(move |_| {
        probe_worker_stored.with_value(|f| f());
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
                    "showStreakOnImage": show_streak_on_image.get_untracked(),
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
                            show_streak_on_image.set(acc.show_streak_on_image);
                            telegram_enabled.set(acc.telegram_enabled);
                            telegram_chat_id.set(acc.telegram_chat_id.clone());
                            telegram_bot_token.set(String::new());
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
        let tg_on = telegram_enabled.get_untracked();
        let tg_chat = telegram_chat_id.get_untracked().trim().to_string();
        let tg_token_input = telegram_bot_token.get_untracked().trim().to_string();
        let has_saved_tg_token = account.get_untracked().has_custom_telegram_bot_token;
        if tg_on && tg_token_input.is_empty() && !has_saved_tg_token {
            ctx.toast("error", "Vui lòng dán Bot Token riêng từ @BotFather trước khi bật thông báo Telegram.");
            return;
        }
        if tg_on && tg_chat.is_empty() {
            ctx.toast("error", "Vui lòng dán Telegram Chat ID / Group ID trước khi bật thông báo.");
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
                "showStreakOnImage": show_streak_on_image.get_untracked(),
                "telegramEnabled": tg_on,
                "telegramChatId": tg_chat,
                "telegramBotToken": telegram_bot_token.get_untracked().trim(),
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
                            show_streak_on_image.set(acc.show_streak_on_image);
                            telegram_enabled.set(acc.telegram_enabled);
                            telegram_chat_id.set(acc.telegram_chat_id.clone());
                            telegram_bot_token.set(String::new());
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
                "showStreakOnImage": show_streak_on_image.get_untracked(),
                "telegramEnabled": telegram_enabled.get_untracked(),
                "telegramChatId": telegram_chat_id.get_untracked().trim(),
                "telegramBotToken": telegram_bot_token.get_untracked().trim(),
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
                        if auto_delete.get_untracked() {
                            if v["deletedAfterPost"].as_bool() == Some(true) {
                                ctx.toast(
                                    "success",
                                    "Đã đăng giữ chuỗi & tự xóa ảnh khỏi Locket thành công!",
                                );
                            } else {
                                let del_err = v["deleteError"]
                                    .as_str()
                                    .unwrap_or("Không thể xóa bài trên Locket.");
                                ctx.toast(
                                    "error",
                                    &format!(
                                        "Đã đăng giữ chuỗi, nhưng tự xóa ảnh thất bại: {}",
                                        del_err
                                    ),
                                );
                            }
                        } else {
                            ctx.toast("success", "Đã đăng ảnh giữ chuỗi lên Locket thành công!");
                        }
                    } else {
                        ctx.toast("error", v["error"].as_str().unwrap_or("Đăng bài thất bại."));
                    }
                }
            Err(e) => ctx.toast("error", e),
            }
        });
    };

    let on_test_telegram = move |_| {
        let chat_val = telegram_chat_id.get_untracked().trim().to_string();
        if chat_val.is_empty() {
            ctx.toast("error", "Vui lòng nhập Telegram Chat ID / Group ID trước khi gửi thử.");
            return;
        }
        let base = worker_url.get_untracked();
        let tok_override = telegram_bot_token.get_untracked().trim().to_string();
        testing_telegram.set(true);

        spawn_local(async move {
            let payload = json!({
                "telegramChatId": chat_val,
                "telegramBotToken": tok_override
            })
            .to_string();
            let res = async {
                let tok = fetch_firebase_id_token().await?;
                http_json_request(
                    &format!("{}/api/locket/telegram/test", base.trim_end_matches('/')),
                    "POST",
                    Some(&tok),
                    Some(&payload),
                )
                .await
            }
            .await;

            testing_telegram.set(false);
            match res {
                Ok((st, txt)) => {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    if st < 300 && v["ok"].as_bool() == Some(true) {
                        ctx.toast("success", "Đã gửi tin nhắn thử tới Telegram thành công!");
                    } else {
                        ctx.toast("error", v["error"].as_str().unwrap_or("Không gửi được tin nhắn Telegram."));
                    }
                }
                Err(e) => ctx.toast("error", e),
            }
        });
    };

    let display_host = site_origin
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .to_string();

    view! {
        <div style="display:flex;flex-direction:column;gap:16px;">
            {move || {
                if !ctx.auth.get().signed_in {
                    view! {
                        <div class="wh-card" style="padding:32px 24px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
                            <span class="wh-icon-emblem"><Icon name="user" size=19 /></span>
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
                    }.into_any()
                } else if loading_status.get() {
                    view! {
                        <div class="wh-card" style="padding:32px;text-align:center;color:var(--wh-text-secondary);display:flex;align-items:center;justify-content:center;gap:10px;">
                            <span class="wh-spinner" />
                            <span style="font-weight:700;">"Đang đồng bộ hồ sơ Locket từ Cloud Firestore..."</span>
                        </div>
                    }.into_any()
                } else if !connected.get() {
                    view! {
                        <form
                            on:submit=on_login_submit
                            class="wh-card"
                            style="max-width:580px;margin:0 auto;width:100%;display:flex;flex-direction:column;gap:15px;padding:22px;"
                        >
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                <div style="font-weight:800;font-size:15.5px;">
                                    "Liên kết tài khoản Locket"
                                </div>
                                <span class="wh-badge wh-badge-solid-orange">"AES-256-GCM"</span>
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

                            <div style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;font-weight:700;">
                                <span>"Mật khẩu Locket"</span>
                                <div style="display:flex;gap:8px;">
                                    <input
                                        type=move || if show_password.get() { "text" } else { "password" }
                                        required=true
                                        class="wh-input"
                                        placeholder="••••••••"
                                        prop:value=move || password.get()
                                        on:input=move |ev| password.set(event_target_value(&ev))
                                    />
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-sm"
                                        on:click=move |_| show_password.update(|v| *v = !*v)
                                        aria-label="Hiện hoặc ẩn mật khẩu"
                                    >
                                        <Icon name=Signal::derive(move || if show_password.get() { "eye-off" } else { "eye" }) size=14 />
                                    </button>
                                </div>
                            </div>

                            <div class="wh-surface-inset" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 14px;">
                                <span style="font-size:12px;color:var(--wh-text-secondary);">
                                    "Lưu kèm mật khẩu (mã hóa AES-256-GCM) để tự đăng nhập lại nếu Refresh Token hết hạn"
                                </span>
                                <button
                                    type="button"
                                    role="switch"
                                    class=move || if save_password.get() { "wh-switch is-checked" } else { "wh-switch" }
                                    aria-checked=move || if save_password.get() { "true" } else { "false" }
                                    data-checked=move || if save_password.get() { "true" } else { "false" }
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
                    }.into_any()
                } else {
                    let host_for_ticket = if display_host.contains("localhost") || display_host.contains("127.0.0.1") {
                        "windhub.vercel.app".to_string()
                    } else {
                        display_host.clone()
                    };
                    let default_worker_for_reset = default_worker_url.clone();
                    view! {
                        <div style="display:flex;flex-direction:column;gap:16px;">
                            {/* Render Worker Version Sync Warning (Only shown if remote server hasn't deployed v3 yet) */}
                            <Show when={move || worker_health_checked.get() && worker_version.get().is_empty()}>
                                <div
                                    class="wh-card wh-panel-enter"
                                    style="padding:13px 16px;border-color:var(--wh-orange);background:rgba(255,106,0,0.08);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;"
                                >
                                    <div style="font-size:12px;line-height:1.5;max-width:680px;">
                                        <strong style="color:var(--wh-orange);">"Máy chủ Render đang cập nhật bản build mới: "</strong>
                                        <span>
                                            "Endpoint "
                                        </span>
                                        <code class="wh-mono" style="font-size:11px;color:var(--wh-text-primary);">{move || worker_url.get()}</code>
                                        <span>
                                            " vẫn đang chạy bản build cũ (nên ảnh đăng thật tạm thời còn khung giờ cũ). Hãy đợi Render deploy xong commit mới (hoặc bấm Manual Deploy trên Render Dashboard) rồi nhấn Kiểm tra lại."
                                        </span>
                                    </div>
                                    <div style="display:flex;gap:7px;">
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-primary wh-btn-sm"
                                            on:click=move |_| {
                                                probe_worker_stored.with_value(|f| f());
                                                load_status_stored.with_value(|f| f());
                                            }
                                        >
                                            <Icon name="refresh" size=12 />
                                            <span>"Kiểm tra lại Render"</span>
                                        </button>
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-sm"
                                            on:click=move |_| show_worker_cfg.update(|v| *v = !*v)
                                        >
                                            <Icon name="sliders" size=12 />
                                            <span>"Endpoint"</span>
                                        </button>
                                    </div>
                                </div>
                            </Show>

                            <Show when=move || show_worker_cfg.get()>
                                {
                                    let reset_url = default_worker_for_reset.clone();
                                    view! {
                                        <div class="wh-card wh-panel-enter" style="padding:13px 16px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                                            <span class="wh-mono" style="font-size:11.5px;font-weight:700;color:var(--wh-text-secondary);">"Locket Worker URL:"</span>
                                            <input
                                                type="url"
                                                class="wh-input wh-mono"
                                                style="flex:1;min-width:min(100%, 230px);font-size:12px;"
                                                placeholder="https://locketwindhub-backend.onrender.com"
                                                prop:value=move || worker_url.get()
                                                on:input=move |ev| worker_url.set(event_target_value(&ev))
                                            />
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-primary wh-btn-sm"
                                                on:click=move |_| {
                                                    let u = worker_url.get_untracked().trim().trim_end_matches('/').to_string();
                                                    if !u.is_empty() {
                                                        worker_url.set(u.clone());
                                                        ls_set("windhub-locket-worker-url", &u);
                                                        worker_health_checked.set(false);
                                                        probe_worker_stored.with_value(|f| f());
                                                        load_status_stored.with_value(|f| f());
                                                        show_worker_cfg.set(false);
                                                        ctx.toast("success", "Đã lưu & đồng bộ Locket Worker URL!");
                                                    }
                                                }
                                            >
                                                "Lưu & Kết nối"
                                            </button>
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-sm"
                                                on:click=move |_| {
                                                    ls_remove("windhub-locket-worker-url");
                                                    worker_url.set(reset_url.clone());
                                                    worker_health_checked.set(false);
                                                    probe_worker_stored.with_value(|f| f());
                                                    load_status_stored.with_value(|f| f());
                                                    show_worker_cfg.set(false);
                                                }
                                            >
                                                "Mặc định Render"
                                            </button>
                                        </div>
                                    }
                                }
                            </Show>

                            {/* Profile Bar (Display Name only, NO @username) */}
                            <div
                                class="wh-card"
                                style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;"
                            >
                                <div style="display:flex;align-items:center;gap:11px;">
                                    <Show
                                        when={move || !account.get().avatar_url.trim().is_empty()}
                                        fallback=move || {
                                            view! {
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
                                            }
                                        }
                                    >
                                        <img
                                            src={move || account.get().avatar_url.trim().to_string()}
                                            alt={move || account.get().resolved_display_name()}
                                            style="width:36px;height:36px;border-radius:10px;object-fit:cover;border:1px solid var(--wh-border-strong);flex-shrink:0;"
                                        />
                                    </Show>
                                    <div>
                                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                                            <span style="font-weight:800;font-size:14.5px;">
                                                {move || account.get().resolved_display_name()}
                                            </span>
                                            <span class="wh-badge wh-badge-success">"Firestore Sync"</span>
                                            <Show when={move || !worker_version.get().is_empty()}>
                                                <span class="wh-badge wh-badge-orange">"Worker v3"</span>
                                            </Show>
                                        </div>
                                        <div class="wh-mono" style="font-size:11.5px;color:var(--wh-text-secondary);">
                                            {move || {
                                                let acc = account.get();
                                                if !acc.last_streak_date_vn.is_empty() {
                                                    format!(
                                                        "{} · Giữ gần nhất: {} ({})",
                                                        acc.locket_email_masked,
                                                        acc.last_streak_date_vn,
                                                        if acc.last_post_status.is_empty() { "ok" } else { &acc.last_post_status }
                                                    )
                                                } else {
                                                    acc.locket_email_masked
                                                }
                                            }}
                                        </div>
                                    </div>
                                </div>

                                <div style="display:flex;gap:8px;">
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-sm"
                                        on:click=move |_| {
                                            probe_worker_stored.with_value(|f| f());
                                            load_status_stored.with_value(|f| f());
                                        }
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

                            {/* Split Studio: Left 1:1 Viewfinder Stage | Right Source & Schedule Controls */}
                            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 275px), 1fr));gap:16px;align-items:start;">
                                {/* Left 1:1 Viewfinder Stage */}
                                <div class="wh-card" style="padding:16px;display:flex;flex-direction:column;gap:14px;">
                                    <div style="display:flex;align-items:center;justify-content:space-between;font-size:11.5px;">
                                        <span class="wh-badge">
                                            {move || if is_private.get() { "Chỉ mình tôi" } else { "Tất cả bạn bè" }}
                                        </span>
                                        <span class="wh-badge wh-badge-orange">
                                            {move || format!("Hẹn giờ · {} (GMT+7)", schedule_time.get())}
                                        </span>
                                    </div>

                                    {move || {
                                        let acc = account.get();
                                        let acc_name = acc.resolved_display_name();
                                        let streak_days = acc.last_streak_count.max(1);
                                        let show_streak = show_streak_on_image.get();
                                        if photo_source.get() == "drive" {
                                            let files = drive_files.get();
                                            let idx = drive_next_index.get();
                                            let active_file = files.get(idx).cloned();
                                            let total = drive_total.get().max(files.len());
                                            let host_for_drive_stub = host_for_ticket.clone();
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
                                                                    style="position:absolute;top:10px;left:10px;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,0.84);border:1px solid var(--wh-orange-border);color:#ffffff;font-size:10.5px;font-weight:800;max-width:85%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"
                                                                >
                                                                    {format!("#{}/{} · {}", idx + 1, total, f.name)}
                                                                </span>
                                                            </>
                                                        }.into_any()
                                                    } else {
                                                        view! {
                                                            <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;text-align:center;color:var(--wh-text-secondary);font-size:12.5px;gap:8px;">
                                                                <span class="wh-icon-emblem"><Icon name="folder" size=18 /></span>
                                                                <span>"Dán link thư mục Google Drive công khai và nhấn \"Lưu & Nạp thư mục\" để xem trước."</span>
                                                            </div>
                                                        }.into_any()
                                                    }}

                                                    {/* Burned-in Bottom-Right Watermark Banner Preview — Mini WindHub Streak Ticket Style */}
                                                    <div
                                                        style="position:absolute;right:10px;bottom:10px;max-width:92%;border-radius:13px;overflow:hidden;background:linear-gradient(180deg, rgba(255,253,251,0.97) 0%, rgba(250,240,232,0.97) 100%);border:1.5px solid #e6b99d;box-shadow:0 8px 20px rgba(30,16,10,0.42);color:#2a201d;"
                                                    >
                                                        {/* Mini Espresso Striped Ticket Header */}
                                                        <div
                                                            style="padding:5px 10px;background:repeating-linear-gradient(125deg, #2d1912 0px, #2d1912 8px, #24130d 8px, #24130d 16px);border-bottom:1.5px solid #f07b45;display:flex;align-items:center;justify-content:space-between;gap:10px;"
                                                        >
                                                            <div style="display:inline-flex;align-items:center;gap:6px;min-width:0;">
                                                                <span
                                                                    style="width:16px;height:16px;border-radius:5px;background:linear-gradient(180deg, #ffd24c 0%, #f0a51a 100%);color:#2a1710;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;"
                                                                >
                                                                    <Icon name="flame" size=10 />
                                                                </span>
                                                                <span style="font-size:10px;font-weight:800;color:#ffffff;white-space:nowrap;">
                                                                    "Locket Streak"
                                                                </span>
                                                                <span style="font-size:9px;color:#d5bfb3;white-space:nowrap;">
                                                                    "· WindHub"
                                                                </span>
                                                            </div>
                                                            {if show_streak {
                                                                view! {
                                                                    <span style="padding:1.5px 7px;border-radius:999px;background:#f28554;color:#ffffff;font-size:8.5px;font-weight:800;letter-spacing:0.03em;white-space:nowrap;flex-shrink:0;">
                                                                        {format!("CHUỖI {} NGÀY", streak_days)}
                                                                    </span>
                                                                }
                                                                .into_any()
                                                            } else {
                                                                view! {
                                                                    <span style="padding:1px 7px;border-radius:999px;background:rgba(255,247,242,0.14);border:1px solid #e59872;color:#ffb894;font-size:8px;font-weight:800;letter-spacing:0.03em;white-space:nowrap;flex-shrink:0;">
                                                                        "AUTO CHECK-IN"
                                                                    </span>
                                                                }
                                                                .into_any()
                                                            }}
                                                        </div>

                                                        {/* Warm Ivory Ticket Body + Dashed Perforation Stub */}
                                                        <div style="padding:6px 10px 7px;display:flex;flex-direction:column;gap:5px;">
                                                            <div style="font-size:10px;line-height:1.35;color:#3b2f2a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                                                <strong
                                                                    style="display:inline-block;padding:1px 6px;margin-right:4px;border-radius:5px;background:#fcece2;border:1px solid #f4d3be;color:#de6b37;font-weight:800;"
                                                                >
                                                                    {acc_name}
                                                                </strong>
                                                                <span>"đã dùng tính năng giữ chuỗi tự động"</span>
                                                            </div>
                                                            <div
                                                                style="border-top:1.3px dashed #e4cfc3;padding-top:4px;display:flex;align-items:center;justify-content:space-between;gap:8px;"
                                                            >
                                                                <div style="font-size:9.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                                                    <span style="font-weight:800;color:#da6a38;font-size:8.5px;letter-spacing:0.04em;">
                                                                        "TỰ ĐỘNG GIỮ CHUỖI · "
                                                                    </span>
                                                                    <strong style="color:#1f1815;font-weight:800;">
                                                                        {host_for_drive_stub}
                                                                    </strong>
                                                                </div>
                                                                <span
                                                                    style="padding:1px 5px;border-radius:4px;background:#fcece2;color:#de6b37;font-size:8px;font-weight:800;letter-spacing:0.04em;flex-shrink:0;"
                                                                >
                                                                    "WINDHUB"
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            }.into_any()
                                        } else {
                                            /* WindHub Streak Ticket Preview — Warm Ivory & Espresso Striped Header matching real 1080x1080 WebP */
                                            view! {
                                                <div style="padding:14px;border-radius:18px;background:linear-gradient(135deg, #fbece1 0%, #f2d1be 100%);border:1.5px solid #e9c2ac;">
                                                    <div style="border-radius:15px;background:#ffffff;overflow:hidden;color:#231b18;box-shadow:0 10px 24px rgba(140,83,54,0.16);">
                                                        <div style="padding:12px 15px;background:repeating-linear-gradient(125deg, #2d1912 0px, #2d1912 10px, #23120d 10px, #23120d 20px);color:#ffffff;display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #f07b45;">
                                                            <div style="display:flex;align-items:center;gap:9px;">
                                                                <span style="width:30px;height:30px;border-radius:9px;background:linear-gradient(180deg, #ffd24c 0%, #f0a51a 100%);color:#2a1710;display:inline-flex;align-items:center;justify-content:center;">
                                                                    <Icon name="flame" size=16 />
                                                                </span>
                                                                <div>
                                                                    <div style="font-weight:800;font-size:14px;">"Locket Streak"</div>
                                                                    <div style="font-size:10px;color:#d5bfb3;">"Tự động duy trì chuỗi Locket cùng WindHub"</div>
                                                                </div>
                                                            </div>
                                                            <span style="padding:3px 10px;border-radius:999px;background:#fff7f2;border:1.2px solid #e59872;color:#d96b38;font-size:9.5px;font-weight:800;">
                                                                "AUTO CHECK-IN"
                                                            </span>
                                                        </div>

                                                        <div style="padding:14px 15px;display:flex;flex-direction:column;gap:11px;">
                                                            <div style="font-size:12.5px;line-height:1.58;color:#4b403b;">
                                                                "Tài khoản "
                                                                <strong style="display:inline-block;padding:1.5px 7px;border-radius:6px;background:#fcece2;color:#de6b37;">
                                                                    {acc_name.clone()}
                                                                </strong>
                                                                " đã được duy trì chuỗi Locket cùng "
                                                                <strong style="display:inline-block;padding:1.5px 7px;border-radius:6px;background:#fcece2;color:#de6b37;">
                                                                    "WindHub"
                                                                </strong>
                                                            </div>

                                                            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:#fcf7f4;border:1px solid #f1e4dc;font-size:10.5px;">
                                                                <div style="min-width:0;">
                                                                    <div style="color:#8c7e76;font-weight:800;letter-spacing:0.04em;">"TÊN HIỂN THỊ"</div>
                                                                    <div style="font-weight:800;color:#2a201d;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                                        {acc_name}
                                                                    </div>
                                                                </div>
                                                                {if show_streak {
                                                                    view! {
                                                                        <div style="text-align:right;flex-shrink:0;border-left:1px solid #efe0d6;padding-left:12px;">
                                                                            <div style="color:#8c7e76;font-weight:800;letter-spacing:0.04em;">"SỐ CHUỖI HIỆN TẠI"</div>
                                                                            <div style="display:inline-flex;align-items:center;gap:4px;font-weight:800;font-size:12.5px;color:#de6b37;">
                                                                                <Icon name="flame" size=12 />
                                                                                <span>{format!("{} ngày", streak_days)}</span>
                                                                            </div>
                                                                        </div>
                                                                    }
                                                                    .into_any()
                                                                } else {
                                                                    view! {
                                                                        <span style="padding:3px 9px;border-radius:999px;background:#fcece2;color:#de6b37;font-weight:800;font-size:9.5px;flex-shrink:0;">
                                                                            "WINDHUB VERIFIED"
                                                                        </span>
                                                                    }
                                                                    .into_any()
                                                                }}
                                                            </div>

                                                            <div style="border-top:1.5px dashed #e4cfc3;padding-top:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                                                <div>
                                                                    <div style="font-size:9px;font-weight:800;color:#da6a38;letter-spacing:0.04em;">"TỰ ĐỘNG GIỮ CHUỖI MIỄN PHÍ"</div>
                                                                    <div style="font-size:13px;font-weight:800;color:#1f1815;">{host_for_ticket.clone()}</div>
                                                                    <div style="font-size:10px;color:#5d514b;">"Quét mã QR hoặc mở link để cài đặt."</div>
                                                                </div>
                                                                <div style="text-align:center;flex-shrink:0;">
                                                                    <div style="width:42px;height:42px;border-radius:10px;border:1.5px solid #f0e3db;background:#ffffff;color:#141110;display:flex;align-items:center;justify-content:center;">
                                                                        <Icon name="qr" size=24 />
                                                                    </div>
                                                                    <span style="display:block;font-size:8px;color:#7e7068;margin-top:2px;">"Quét mở web"</span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            }.into_any()
                                        }
                                    }}

                                    {/* Prev / Shutter Post Now / Next Action Bar */}
                                    <div style="display:flex;align-items:center;gap:8px;">
                                        <Show when={move || photo_source.get() == "drive" && drive_files.get().len() > 1}>
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-sm"
                                                style="padding:0 10px;min-height:38px;"
                                                title="Lùi về ảnh trước"
                                                on:click=move |_| {
                                                    let len = drive_files.get_untracked().len().max(1);
                                                    let prev = (drive_next_index.get_untracked() + len - 1) % len;
                                                    drive_next_index.set(prev);
                                                    drive_page.set(prev / DRIVE_PAGE_SIZE);
                                                }
                                            >
                                                <Icon name="chevron-left" size=16 />
                                            </button>
                                        </Show>

                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-primary"
                                            style="flex:1;"
                                            disabled=move || posting_now.get()
                                            on:click=on_post_now
                                        >
                                            {move || {
                                                if posting_now.get() {
                                                    view! { <><span class="wh-spinner" /><span>"Đang đăng lên Locket..."</span></> }.into_any()
                                                } else if photo_source.get() == "drive" {
                                                    view! { <><Icon name="send" size=14 /><span>"Đăng tấm ảnh này ngay"</span></> }.into_any()
                                                } else {
                                                    view! { <><Icon name="send" size=14 /><span>"Đăng giữ chuỗi ngay"</span></> }.into_any()
                                                }
                                            }}
                                        </button>

                                        <Show when={move || photo_source.get() == "drive" && drive_files.get().len() > 1}>
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-sm"
                                                style="padding:0 10px;min-height:38px;"
                                                title="Sang ảnh tiếp theo"
                                                on:click=move |_| {
                                                    let len = drive_files.get_untracked().len().max(1);
                                                    let nxt = (drive_next_index.get_untracked() + 1) % len;
                                                    drive_next_index.set(nxt);
                                                    drive_page.set(nxt / DRIVE_PAGE_SIZE);
                                                }
                                            >
                                                <Icon name="chevron-right" size=16 />
                                            </button>
                                        </Show>
                                    </div>
                                </div>

                                {/* Right Configuration Controls */}
                                <div style="display:flex;flex-direction:column;gap:14px;">
                                    <div class="wh-tabs" style="display:grid;grid-template-columns:1fr 1fr;width:100%;">
                                        <button
                                            type="button"
                                            class="wh-tab"
                                            style="justify-content:center;"
                                            data-active=move || if photo_source.get() == "ticket" { "true" } else { "false" }
                                            on:click=move |_| photo_source.set("ticket".to_string())
                                        >
                                            "Thẻ WindHub"
                                        </button>
                                        <button
                                            type="button"
                                            class="wh-tab"
                                            style="justify-content:center;"
                                            data-active=move || if photo_source.get() == "drive" { "true" } else { "false" }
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

                                    {/* Google Drive Sequential Queue + 8-Item Windowed Pager + When-Finished Selector */}
                                    <Show when=move || photo_source.get() == "drive">
                                        <div class="wh-card wh-panel-enter" style="padding:15px;border-color:var(--wh-orange-border);display:flex;flex-direction:column;gap:12px;">
                                            <label style="font-size:12.5px;font-weight:700;">
                                                "Link thư mục Google Drive công khai (lưu thẳng lên Cloud Firestore)"
                                            </label>
                                            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                                <input
                                                    type="url"
                                                    class="wh-input wh-mono"
                                                    style="flex:1;min-width:min(100%, 170px);"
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
                                                            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;font-size:12px;">
                                                                <span>
                                                                    "Ảnh sẽ đăng kế tiếp: "
                                                                    <strong class="wh-mono" style="color:var(--wh-orange);">
                                                                        {move || format!("#{}/{}", drive_next_index.get() + 1, count)}
                                                                    </strong>
                                                                </span>
                                                                <div style="display:flex;align-items:center;gap:8px;">
                                                                    <Show when={move || drive_next_index.get() > 0}>
                                                                        <button
                                                                            type="button"
                                                                            class="wh-btn wh-btn-ghost wh-btn-sm"
                                                                            style="min-height:24px;padding:0 7px;font-size:11px;color:var(--wh-orange);"
                                                                            on:click=move |_| {
                                                                                drive_next_index.set(0);
                                                                                drive_page.set(0);
                                                                            }
                                                                        >
                                                                            <Icon name="rotate-ccw" size=11 />
                                                                            <span>"Về ảnh #1"</span>
                                                                        </button>
                                                                    </Show>
                                                                    <span class="wh-mono" style="color:var(--wh-text-secondary);">
                                                                        {format!("Trang {}/{}", pg + 1, total_pages)}
                                                                    </span>
                                                                </div>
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
                                                                                        "position:relative;aspect-ratio:1/1;padding:0;border-radius:10px;overflow:hidden;cursor:pointer;background:#080808;border:2.5px solid {};",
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
                                                                                    style=move || {
                                                                                        let active = drive_next_index.get() == abs_idx;
                                                                                        format!(
                                                                                            "position:absolute;top:4px;left:4px;padding:1px 5px;border-radius:5px;background:{};color:{};font-size:9.5px;font-weight:800;",
                                                                                            if active { "var(--wh-orange)" } else { "rgba(0,0,0,0.82)" },
                                                                                            if active { "#000000" } else { "#ffffff" }
                                                                                        )
                                                                                    }
                                                                                >
                                                                                    {move || if drive_next_index.get() == abs_idx { "TIẾP".to_string() } else { format!("#{}", abs_idx + 1) }}
                                                                                </span>
                                                                            </button>
                                                                        }
                                                                    })
                                                                    .collect_view()}
                                                            </div>

                                                            <Show when={move || total_pages > 1}>
                                                                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;">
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
                                                                            disabled={move || drive_page.get() + 1 >= total_pages}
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
                                                    }.into_any()
                                                }
                                            }}

                                            {/* When Folder Finishes Selector (Restored from original LocketStreakTool!) */}
                                            <div style="border-top:1px solid var(--wh-border-subtle);padding-top:10px;display:flex;flex-direction:column;gap:7px;">
                                                <span style="font-size:12px;font-weight:700;">"Khi đăng hết ảnh trong thư mục"</span>
                                                <div class="wh-tabs" style="display:grid;grid-template-columns:1fr 1fr;width:100%;">
                                                    <button
                                                        type="button"
                                                        class="wh-tab"
                                                        style="justify-content:center;"
                                                        data-active=move || if drive_when_finished.get() == "loop" { "true" } else { "false" }
                                                        on:click=move |_| drive_when_finished.set("loop".to_string())
                                                    >
                                                        "Quay vòng về ảnh #1"
                                                    </button>
                                                    <button
                                                        type="button"
                                                        class="wh-tab"
                                                        style="justify-content:center;"
                                                        data-active=move || if drive_when_finished.get() == "ticket" { "true" } else { "false" }
                                                        on:click=move |_| drive_when_finished.set("ticket".to_string())
                                                    >
                                                        "Chuyển sang Thẻ WindHub"
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </Show>

                                    {/* Custom Hour/Minute Spinner Time Picker (Matches user's screenshot!) */}
                                    <div class="wh-card" style="padding:15px;display:flex;flex-direction:column;gap:11px;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;">
                                            <span style="display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:700;">
                                                <span style="color:var(--wh-orange);display:inline-flex;"><Icon name="clock" size=15 /></span>
                                                <span>"Giờ hẹn giữ chuỗi hằng ngày"</span>
                                            </span>
                                            <span class="wh-badge wh-badge-orange">"GMT+7 · VN"</span>
                                        </div>

                                        <div class="wh-surface-inset" style="padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
                                            <div style="display:flex;align-items:center;gap:10px;">
                                                {/* Hour Spinner */}
                                                <div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-ghost wh-btn-sm"
                                                        style="min-height:22px;padding:0 6px;"
                                                        aria-label="Tăng giờ"
                                                        on:click=move |_| {
                                                            let (h, m) = parse_hh_mm(&schedule_time.get_untracked());
                                                            schedule_time.set(fmt_hh_mm(h + 1, m));
                                                        }
                                                    >
                                                        <Icon name="chevron-up" size=14 />
                                                    </button>
                                                    <span class="wh-mono" style="font-size:24px;font-weight:800;line-height:1.1;">
                                                        {move || format!("{:02}", parse_hh_mm(&schedule_time.get()).0)}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-ghost wh-btn-sm"
                                                        style="min-height:22px;padding:0 6px;"
                                                        aria-label="Giảm giờ"
                                                        on:click=move |_| {
                                                            let (h, m) = parse_hh_mm(&schedule_time.get_untracked());
                                                            schedule_time.set(fmt_hh_mm(h - 1, m));
                                                        }
                                                    >
                                                        <Icon name="chevron-down" size=14 />
                                                    </button>
                                                </div>

                                                <span class="wh-mono" style="font-size:24px;font-weight:800;color:var(--wh-orange);">":"</span>

                                                {/* Minute Spinner */}
                                                <div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-ghost wh-btn-sm"
                                                        style="min-height:22px;padding:0 6px;"
                                                        aria-label="Tăng phút"
                                                        on:click=move |_| {
                                                            let (h, m) = parse_hh_mm(&schedule_time.get_untracked());
                                                            schedule_time.set(fmt_hh_mm(h, m + 5));
                                                        }
                                                    >
                                                        <Icon name="chevron-up" size=14 />
                                                    </button>
                                                    <span class="wh-mono" style="font-size:24px;font-weight:800;line-height:1.1;">
                                                        {move || format!("{:02}", parse_hh_mm(&schedule_time.get()).1)}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-ghost wh-btn-sm"
                                                        style="min-height:22px;padding:0 6px;"
                                                        aria-label="Giảm phút"
                                                        on:click=move |_| {
                                                            let (h, m) = parse_hh_mm(&schedule_time.get_untracked());
                                                            schedule_time.set(fmt_hh_mm(h, m - 5));
                                                        }
                                                    >
                                                        <Icon name="chevron-down" size=14 />
                                                    </button>
                                                </div>
                                            </div>

                                            <div style="text-align:right;">
                                                <div style="font-size:13px;font-weight:800;color:var(--wh-text-primary);">
                                                    {move || {
                                                        let h = parse_hh_mm(&schedule_time.get()).0;
                                                        if h < 12 { "Buổi sáng" } else if h < 18 { "Buổi chiều" } else { "Buổi tối" }
                                                    }}
                                                </div>
                                                <div class="wh-mono" style="font-size:11px;color:var(--wh-text-secondary);">
                                                    {move || format!("Đăng lúc {}", schedule_time.get())}
                                                </div>
                                            </div>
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

                                    {/* Animated Sliding Switches */}
                                    <div class="wh-card" style="padding:14px 16px;display:flex;flex-direction:column;gap:11px;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                            <span style="font-size:13px;font-weight:700;">"Tự động giữ chuỗi hằng ngày"</span>
                                            <button
                                                type="button"
                                                role="switch"
                                                class=move || if streak_enabled.get() { "wh-switch is-checked" } else { "wh-switch" }
                                                aria-checked=move || if streak_enabled.get() { "true" } else { "false" }
                                                data-checked=move || if streak_enabled.get() { "true" } else { "false" }
                                                on:click=move |_| streak_enabled.update(|v| *v = !*v)
                                            >
                                                <span class="wh-switch-thumb" />
                                            </button>
                                        </div>

                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                            <div style="min-width:0;">
                                                <div style="font-size:13px;font-weight:700;">"Hiện số chuỗi ngày hiện tại trong ảnh"</div>
                                                <div style="font-size:11px;color:var(--wh-text-secondary);">
                                                    "Thay thế khung giờ bằng số ngày chuỗi Locket hiện tại trên ảnh đăng"
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-label="Hiện số chuỗi ngày hiện tại trong ảnh"
                                                class=move || if show_streak_on_image.get() { "wh-switch is-checked" } else { "wh-switch" }
                                                aria-checked=move || if show_streak_on_image.get() { "true" } else { "false" }
                                                data-checked=move || if show_streak_on_image.get() { "true" } else { "false" }
                                                on:click=move |_| show_streak_on_image.update(|v| *v = !*v)
                                            >
                                                <span class="wh-switch-thumb" />
                                            </button>
                                        </div>

                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                            <span style="font-size:13px;font-weight:700;">"Chỉ mình tôi"</span>
                                            <button
                                                type="button"
                                                role="switch"
                                                class=move || if is_private.get() { "wh-switch is-checked" } else { "wh-switch" }
                                                aria-checked=move || if is_private.get() { "true" } else { "false" }
                                                data-checked=move || if is_private.get() { "true" } else { "false" }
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
                                                class=move || if auto_delete.get() { "wh-switch is-checked" } else { "wh-switch" }
                                                aria-checked=move || if auto_delete.get() { "true" } else { "false" }
                                                data-checked=move || if auto_delete.get() { "true" } else { "false" }
                                                on:click=move |_| auto_delete.update(|v| *v = !*v)
                                            >
                                                <span class="wh-switch-thumb" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Telegram Notification Card (Personal Bot Token Required + Visual Setup Guide) */}
                                    <div class="wh-surface-inset" style="padding:14px;display:flex;flex-direction:column;gap:10px;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                            <div style="min-width:0;">
                                                <div style="font-size:13px;font-weight:800;display:flex;align-items:center;gap:6px;">
                                                    <Icon name="send" size=14 />
                                                    <span>"Thông báo trạng thái qua Telegram"</span>
                                                </div>
                                                <div style="font-size:11px;color:var(--wh-text-secondary);">
                                                    "Dùng Bot Telegram riêng từ @BotFather để nhận tin báo đăng / bỏ qua / lỗi"
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-label="Thông báo trạng thái qua Telegram"
                                                class=move || if telegram_enabled.get() { "wh-switch is-checked" } else { "wh-switch" }
                                                aria-checked=move || if telegram_enabled.get() { "true" } else { "false" }
                                                data-checked=move || if telegram_enabled.get() { "true" } else { "false" }
                                                on:click=move |_| telegram_enabled.update(|v| *v = !*v)
                                            >
                                                <span class="wh-switch-thumb" />
                                            </button>
                                        </div>

                                        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-sm"
                                                style="font-size:11.5px;"
                                                on:click=move |_| {
                                                    tg_guide_zoomed.set(false);
                                                    tg_guide_step.set(1);
                                                }
                                            >
                                                <Icon name="book-open" size=13 />
                                                <span>"Xem hướng dẫn lấy Token & ID (Popup 3 bước)"</span>
                                            </button>
                                            <div style="display:flex;align-items:center;gap:10px;font-size:11px;">
                                                <a
                                                    href="https://t.me/BotFather"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    style="color:var(--wh-orange);font-weight:700;text-decoration:none;"
                                                >
                                                    "@BotFather ↗"
                                                </a>
                                                <a
                                                    href="https://t.me/userinfobot"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    style="color:var(--wh-text-secondary);font-weight:600;text-decoration:none;"
                                                >
                                                    "@userinfobot ↗"
                                                </a>
                                                <a
                                                    href="https://t.me/getidsbot"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    style="color:var(--wh-text-secondary);font-weight:600;text-decoration:none;"
                                                >
                                                    "@getidsbot ↗"
                                                </a>
                                            </div>
                                        </div>

                                        <Show when={move || tg_guide_step.get() > 0}>
                                            <Portal>
                                                <div
                                                    class="wh-overlay"
                                                    role="dialog"
                                                    aria-modal="true"
                                                    aria-label="Hướng dẫn thiết lập Bot Telegram riêng"
                                                    style="z-index:9999;align-items:center;padding:16px;"
                                                >
                                                <div
                                                    class="wh-overlay-backdrop"
                                                    on:click=move |ev| {
                                                        ev.stop_propagation();
                                                        tg_guide_step.set(0);
                                                    }
                                                />
                                                <div
                                                    class="wh-dialog"
                                                    style="max-width:860px;padding:18px;display:flex;flex-direction:column;gap:14px;"
                                                >
                                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                                                        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                                                            <span class="wh-badge wh-badge-orange" style="font-size:11px;">
                                                                {move || format!("Bước {} / 3", tg_guide_step.get().clamp(1, 3))}
                                                            </span>
                                                            <h3 style="margin:0;font-size:15px;font-weight:800;color:var(--wh-text-primary);">
                                                                "Hướng dẫn thiết lập Bot Telegram riêng"
                                                            </h3>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-sm"
                                                            aria-label="Đóng hướng dẫn"
                                                            on:click=move |_| tg_guide_step.set(0)
                                                        >
                                                            <Icon name="x" size=15 />
                                                            <span>"Đóng"</span>
                                                        </button>
                                                    </div>

                                                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                                        <button
                                                            type="button"
                                                            class=move || if tg_guide_step.get() == 1 { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
                                                            on:click=move |_| {
                                                                tg_guide_zoomed.set(false);
                                                                tg_guide_step.set(1);
                                                            }
                                                        >
                                                            "1 · Tạo Bot (@BotFather)"
                                                        </button>
                                                        <button
                                                            type="button"
                                                            class=move || if tg_guide_step.get() == 2 { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
                                                            on:click=move |_| {
                                                                tg_guide_zoomed.set(false);
                                                                tg_guide_step.set(2);
                                                            }
                                                        >
                                                            "2 · Bấm /start & Lấy ID"
                                                        </button>
                                                        <button
                                                            type="button"
                                                            class=move || if tg_guide_step.get() == 3 { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
                                                            on:click=move |_| {
                                                                tg_guide_zoomed.set(false);
                                                                tg_guide_step.set(3);
                                                            }
                                                        >
                                                            "3 · Dán vào WindHub & Lưu"
                                                        </button>
                                                    </div>

                                                    <div
                                                        style="background:var(--wh-bg-black);border:1px solid var(--wh-border-default);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;max-height:70vh;overflow:auto;"
                                                    >
                                                        <img
                                                            src=move || match tg_guide_step.get() {
                                                                2 => "/guides/telegram-step-2.png",
                                                                3 => "/guides/telegram-step-3.png",
                                                                _ => "/guides/telegram-step-1.png",
                                                            }
                                                            alt=move || match tg_guide_step.get() {
                                                                2 => "Bước 2: Bấm Start bot vừa tạo và lấy Chat ID hoặc Group ID",
                                                                3 => "Bước 3: Dán Bot Token và Chat ID vào WindHub rồi Gửi thử và Lưu",
                                                                _ => "Bước 1: Tạo Bot riêng với @BotFather và copy HTTP API Token",
                                                            }
                                                            title="Nhấn vào ảnh để phóng to / thu nhỏ"
                                                            on:click=move |_| tg_guide_zoomed.update(|z| *z = !*z)
                                                            style=move || if tg_guide_zoomed.get() {
                                                                "width:100%;min-width:680px;height:auto;border-radius:10px;display:block;margin:0 auto;cursor:zoom-out;"
                                                            } else {
                                                                "width:100%;max-height:58vh;object-fit:contain;border-radius:10px;display:block;margin:0 auto;cursor:zoom-in;"
                                                            }
                                                        />
                                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--wh-text-secondary);">
                                                            <span>
                                                                {move || match tg_guide_step.get() {
                                                                    2 => "Mở link bot bạn vừa tạo và nhấn START (hoặc thêm bot vào Group). Sau đó nhắn /start cho @userinfobot hoặc @getidsbot để lấy Chat ID.",
                                                                    3 => "Dán Bot Token + Chat ID vào form cấu hình → bấm 'Gửi thử' để kiểm tra tin nhắn về Telegram → bấm 'Lưu cấu hình'.",
                                                                    _ => "Mở @BotFather trên Telegram → gửi lệnh /newbot → đặt tên & username kết thúc bằng 'bot' → copy chuỗi HTTP API Token.",
                                                                }}
                                                            </span>
                                                            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                                                                <button
                                                                    type="button"
                                                                    class="wh-btn wh-btn-sm"
                                                                    style="font-size:11px;padding:4px 8px;"
                                                                    on:click=move |_| tg_guide_zoomed.update(|z| *z = !*z)
                                                                >
                                                                    <Icon name="zoom-in" size=12 />
                                                                    <span>{move || if tg_guide_zoomed.get() { "Thu vừa khung" } else { "Phóng to ảnh" }}</span>
                                                                </button>
                                                                <a
                                                                    href=move || match tg_guide_step.get() {
                                                                        2 => "/guides/telegram-step-2.png",
                                                                        3 => "/guides/telegram-step-3.png",
                                                                        _ => "/guides/telegram-step-1.png",
                                                                    }
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    style="color:var(--wh-orange);font-weight:700;text-decoration:none;font-size:11px;"
                                                                >
                                                                    "Mở ảnh gốc ↗"
                                                                </a>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                                                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                                            <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" class="wh-btn wh-btn-sm" style="text-decoration:none;font-size:11.5px;">
                                                                "Mở @BotFather ↗"
                                                            </a>
                                                            <a href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer" class="wh-btn wh-btn-sm" style="text-decoration:none;font-size:11.5px;">
                                                                "Mở @userinfobot ↗"
                                                            </a>
                                                            <a href="https://t.me/getidsbot" target="_blank" rel="noopener noreferrer" class="wh-btn wh-btn-sm" style="text-decoration:none;font-size:11.5px;">
                                                                "Mở @getidsbot ↗"
                                                            </a>
                                                        </div>
                                                        <div style="display:flex;align-items:center;gap:8px;">
                                                            <button
                                                                type="button"
                                                                class="wh-btn wh-btn-sm"
                                                                disabled={move || tg_guide_step.get() <= 1}
                                                                on:click=move |_| {
                                                                    tg_guide_zoomed.set(false);
                                                                    tg_guide_step.update(|s| *s = (*s).saturating_sub(1).max(1));
                                                                }
                                                            >
                                                                "← Bước trước"
                                                            </button>
                                                            {move || if tg_guide_step.get() >= 3 {
                                                                view! {
                                                                    <button
                                                                        type="button"
                                                                        class="wh-btn wh-btn-primary wh-btn-sm"
                                                                        on:click=move |_| tg_guide_step.set(0)
                                                                    >
                                                                        "Đã hiểu · Đóng"
                                                                    </button>
                                                                }.into_any()
                                                            } else {
                                                                view! {
                                                                    <button
                                                                        type="button"
                                                                        class="wh-btn wh-btn-primary wh-btn-sm"
                                                                        on:click=move |_| {
                                                                            tg_guide_zoomed.set(false);
                                                                            tg_guide_step.update(|s| *s = (*s + 1).min(3));
                                                                        }
                                                                    >
                                                                        "Bước sau →"
                                                                    </button>
                                                                }.into_any()
                                                            }}
                                                        </div>
                                                    </div>
                                                </div>
                                                </div>
                                            </Portal>
                                        </Show>

                                        <Show when=move || telegram_enabled.get()>
                                            <div style="display:flex;flex-direction:column;gap:10px;padding-top:8px;border-top:1px solid var(--wh-border-subtle);">
                                                <div style="display:flex;flex-direction:column;gap:5px;">
                                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                                        <label style="font-size:11.5px;font-weight:700;color:var(--wh-text-secondary);">
                                                            "1. Bot Token riêng (từ @BotFather)"
                                                        </label>
                                                        {move || if account.get().has_custom_telegram_bot_token {
                                                            view! { <span class="wh-badge wh-badge-success" style="font-size:10px;">"✓ Đã lưu AES-256-GCM"</span> }.into_any()
                                                        } else {
                                                            view! { <span class="wh-badge wh-badge-orange" style="font-size:10px;">"Bắt buộc"</span> }.into_any()
                                                        }}
                                                    </div>
                                                    <div style="display:flex;gap:6px;">
                                                        <input
                                                            type=move || if show_tg_token.get() { "text" } else { "password" }
                                                            class="wh-input wh-mono"
                                                            style="flex:1;min-width:0;font-size:12px;"
                                                            placeholder=move || if account.get().has_custom_telegram_bot_token {
                                                                "Đã lưu Bot Token (để trống nếu giữ nguyên, hoặc dán Token mới)"
                                                            } else {
                                                                "Dán Bot Token từ @BotFather (vd: 7492018512:AAH9xK...)"
                                                            }
                                                            prop:value=move || telegram_bot_token.get()
                                                            on:input=move |ev| telegram_bot_token.set(event_target_value(&ev))
                                                        />
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-sm"
                                                            title="Hiện/ẩn Bot Token"
                                                            aria-label="Hiện hoặc ẩn Bot Token"
                                                            on:click=move |_| show_tg_token.update(|v| *v = !*v)
                                                        >
                                                            <Icon name={if show_tg_token.get() { "eye-off" } else { "eye" }} size=13 />
                                                        </button>
                                                    </div>
                                                </div>

                                                <div style="display:flex;flex-direction:column;gap:5px;">
                                                    <label style="font-size:11.5px;font-weight:700;color:var(--wh-text-secondary);">
                                                        "2. Telegram Chat ID cá nhân hoặc Group ID"
                                                    </label>
                                                    <div style="display:flex;flex-wrap:wrap;gap:8px;">
                                                        <input
                                                            type="text"
                                                            class="wh-input wh-mono"
                                                            style="flex:1;min-width:190px;font-size:12.5px;"
                                                            placeholder="Cá nhân: 6182940315 • Group: -1002348192045"
                                                            prop:value=move || telegram_chat_id.get()
                                                            on:input=move |ev| telegram_chat_id.set(event_target_value(&ev))
                                                        />
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-sm"
                                                            disabled=move || testing_telegram.get()
                                                            on:click=on_test_telegram
                                                        >
                                                            {move || if testing_telegram.get() {
                                                                view! { <><span class="wh-spinner" /><span>"Đang gửi..."</span></> }.into_any()
                                                            } else {
                                                                view! { <><Icon name="bell" size=13 /><span>"Gửi thử"</span></> }.into_any()
                                                            }}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </Show>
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
                    }.into_any()
                }
            }}
        </div>
    }
}

/* ============================================================================
   EXTENSION 2: LOCKET CELEBRITY HUB (FULL 4-TAB ADMIN SUITE RESTORED IN RUST/LEPTOS!)
   ============================================================================ */

const CELEB_WORKER_KEY: &str = "windhub_locket_celebrity_worker_url";
const CELEB_DIRECT_SESSION_KEY: &str = "windhub_locket_celeb_direct_session";

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct DirectCelebSession {
    locket_refresh_token: String,
    username: String,
    display_name: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct CelebOwnerSummary {
    username: String,
    display_name: String,
    total_friends: usize,
    celebrity_count: usize,
    pending_celebrity_count: usize,
    total_incoming_requests: Option<usize>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct CelebrityEntry {
    uid: String,
    username: String,
    display_name: String,
    avatar_url: String,
    note: String,
    is_celebrity: bool,
    friendship_status: String,
    friend_count: usize,
    max_friends: usize,
    has_slot: bool,
    slot_percent: u32,
    invite_url: String,
    profile_url: String,
    invite_token: String,
}

#[component]
fn CelebrityCardView(
    item: CelebrityEntry,
    busy_uid: RwSignal<String>,
    on_add: Callback<CelebrityEntry>,
) -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let status = if item.friendship_status.is_empty() {
        "none".to_string()
    } else {
        item.friendship_status.clone()
    };
    let has_max = item.max_friends > 0;
    let is_full = has_max && !item.has_slot;
    let uid_check = item.uid.clone();
    let item_for_click = item.clone();
    let copy_link = if !item.username.is_empty() {
        format!("https://locket.cam/{}", item.username)
    } else {
        item.invite_url.clone()
    };
    let disp_for_toast = item.display_name.clone();
    let ext_link = if !item.invite_url.is_empty() {
        item.invite_url.clone()
    } else {
        item.profile_url.clone()
    };
    let initials: String = item
        .display_name
        .chars()
        .chain(item.username.chars())
        .take(2)
        .collect::<String>()
        .to_uppercase();

    view! {
        <article class="wh-card" style="padding:15px 16px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
                <div style="display:flex;align-items:center;gap:11px;min-width:0;">
                    <div style="position:relative;flex-shrink:0;">
                        {if !item.avatar_url.is_empty() {
                            view! {
                                <img
                                    src=item.avatar_url.clone()
                                    alt=""
                                    loading="lazy"
                                    style="width:46px;height:46px;border-radius:50%;object-fit:cover;border:2px solid var(--wh-orange);"
                                />
                            }.into_any()
                        } else {
                            view! {
                                <span class="wh-brand-mark" style="width:46px;height:46px;border-radius:50%;font-size:14px;">
                                    {if initials.is_empty() { "L".to_string() } else { initials }}
                                </span>
                            }.into_any()
                        }}
                        {if item.is_celebrity {
                            view! {
                                <span
                                    title="Locket Celebrity"
                                    style="position:absolute;right:-2px;bottom:-2px;width:18px;height:18px;border-radius:50%;background:var(--wh-orange);color:#000;display:inline-flex;align-items:center;justify-content:center;"
                                >
                                    <Icon name="crown" size=10 />
                                </span>
                            }.into_any()
                        } else {
                            view! { <span /> }.into_any()
                        }}
                    </div>

                    <div style="min-width:0;">
                        <div style="font-weight:800;font-size:14px;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                            {if item.display_name.is_empty() { item.username.clone() } else { item.display_name.clone() }}
                        </div>
                        {if !item.username.is_empty() {
                            let uname = item.username.clone();
                            view! {
                                <button
                                    type="button"
                                    class="wh-mono"
                                    style="background:none;border:none;padding:0;color:var(--wh-orange-secondary);font-size:11.5px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;"
                                    on:click=move |_| {
                                        copy_to_clipboard(&copy_link);
                                        ctx.toast("success", format!("Đã sao chép liên kết của {}", disp_for_toast));
                                    }
                                >
                                    <span>{format!("@{}", uname)}</span>
                                    <Icon name="copy" size=10 />
                                </button>
                            }.into_any()
                        } else {
                            view! {
                                <div class="wh-mono" style="font-size:11px;color:var(--wh-text-secondary);">
                                    {format!("UID: {}", item.uid.chars().take(10).collect::<String>())}
                                </div>
                            }.into_any()
                        }}
                    </div>
                </div>

                {/* Friendship Action Button */}
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex-shrink:0;">
                    {if status == "friends" {
                        view! {
                            <span class="wh-badge wh-badge-success">
                                <Icon name="user-check" size=12 />
                                <span>"Bạn bè"</span>
                            </span>
                        }.into_any()
                    } else if status == "outgoing-follow-request" || status == "outgoing-request" {
                        view! {
                            <span class="wh-badge wh-badge-orange">
                                <Icon name="clock" size=12 />
                                <span>"Đã gửi lời mời"</span>
                            </span>
                        }.into_any()
                    } else {
                        let is_waitlist = status == "follower-waitlist";
                        let uid_busy = uid_check.clone();
                        view! {
                            <button
                                type="button"
                                class=if is_full { "wh-btn wh-btn-sm" } else { "wh-btn wh-btn-primary wh-btn-sm" }
                                disabled=move || busy_uid.get() == uid_busy || (is_waitlist && is_full)
                                on:click=move |_| on_add.run(item_for_click.clone())
                            >
                                <Icon name="user-plus" size=13 />
                                <span>
                                    {move || {
                                        if busy_uid.get() == uid_check {
                                            "Đang gửi..."
                                        } else if is_waitlist {
                                            if is_full { "Đang xếp hàng" } else { "Gửi lại" }
                                        } else if is_full {
                                            "Xếp hàng"
                                        } else {
                                            "Kết bạn"
                                        }
                                    }}
                                </span>
                            </button>
                        }.into_any()
                    }}

                    {if !ext_link.is_empty() {
                        view! {
                            <a
                                href=ext_link
                                target="_blank"
                                rel="noreferrer"
                                style="font-size:10.5px;color:var(--wh-text-secondary);display:inline-flex;align-items:center;gap:3px;text-decoration:none;"
                            >
                                <span>"Mở link Locket"</span>
                                <Icon name="external-link" size=10 />
                            </a>
                        }.into_any()
                    } else {
                        view! { <span /> }.into_any()
                    }}
                </div>
            </div>

            {if has_max {
                let pct = item.slot_percent.min(100);
                let rem = item.max_friends.saturating_sub(item.friend_count);
                view! {
                    <div style="display:flex;flex-direction:column;gap:5px;">
                        <div class="wh-mono" style="display:flex;justify-content:space-between;font-size:11px;">
                            <span style="color:var(--wh-text-secondary);">
                                {format!("Slot: {} / {}", item.friend_count, item.max_friends)}
                            </span>
                            <strong style=format!("color:{};", if is_full { "var(--wh-danger)" } else { "var(--wh-success)" })>
                                {if is_full { "Đầy slot".to_string() } else { format!("Còn {} chỗ", rem) }}
                            </strong>
                        </div>
                        <div style="height:6px;border-radius:999px;background:var(--wh-elevated-black);overflow:hidden;">
                            <div
                                style=format!(
                                    "height:100%;width:{}%;background:{};border-radius:999px;",
                                    pct,
                                    if is_full { "var(--wh-danger)" } else { "var(--wh-orange)" }
                                )
                            />
                        </div>
                    </div>
                }.into_any()
            } else {
                view! { <span /> }.into_any()
            }}
        </article>
    }
}

#[component]
fn LocketCelebWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let env_cfg = read_env_config();
    let streak_worker = env_cfg.locket_streak_worker_url;
    let worker_input = RwSignal::new(env_cfg.locket_celeb_worker_url.clone());
    let active_worker = RwSignal::new(env_cfg.locket_celeb_worker_url);
    let show_server_panel = RwSignal::new(false);

    let app_check_ready = RwSignal::new(false);
    let device_token_input = RwSignal::new(String::new());
    let collab_key_input = RwSignal::new(String::new());
    let saving_device_token = RwSignal::new(false);

    let mode = RwSignal::new("directory".to_string()); // "my-celebs" | "directory" | "lookup" | "requests"
    let direct_session = RwSignal::new(
        ss_get(CELEB_DIRECT_SESSION_KEY)
            .and_then(|raw| serde_json::from_str::<DirectCelebSession>(&raw).ok()),
    );
    let linked_vault = RwSignal::new(false);
    let show_manual_login = RwSignal::new(false);

    let email = RwSignal::new(String::new());
    let password = RwSignal::new(String::new());
    let show_pw = RwSignal::new(false);

    let owner_summary = RwSignal::new(Option::<CelebOwnerSummary>::None);
    let my_celebs = RwSignal::new(Vec::<CelebrityEntry>::new());
    let scanning_my = RwSignal::new(false);
    let my_search = RwSignal::new(String::new());

    let directory_items = RwSignal::new(Vec::<CelebrityEntry>::new());
    let total_catalog = RwSignal::new(0_usize);
    let dir_from_firestore = RwSignal::new(false);
    let loading_dir = RwSignal::new(false);
    let syncing_fs = RwSignal::new(false);
    let dir_filter = RwSignal::new("all".to_string());
    let dir_search = RwSignal::new(String::new());

    let lookup_query = RwSignal::new(String::new());
    let lookup_loading = RwSignal::new(false);
    let lookup_result = RwSignal::new(Option::<CelebrityEntry>::None);

    let incoming_reqs = RwSignal::new(Vec::<CelebrityEntry>::new());
    let outgoing_reqs = RwSignal::new(Vec::<CelebrityEntry>::new());
    let loading_reqs = RwSignal::new(false);
    let busy_uid = RwSignal::new(String::new());
    let alive = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true));
    {
        let alive_cleanup = alive.clone();
        on_cleanup(move || alive_cleanup.store(false, std::sync::atomic::Ordering::Relaxed));
    }

    let alive_appcheck = alive.clone();
    let check_appcheck = move |base: String| {
        if base.is_empty() {
            return;
        }
        let alive_async = alive_appcheck.clone();
        spawn_local(async move {
            let tok = try_fetch_firebase_id_token().await;
            if let Ok((st, txt)) = http_json_request(
                &format!("{}/api/appcheck/status", base.trim_end_matches('/')),
                "GET",
                tok.as_deref(),
                None,
            )
            .await
            {
                if !alive_async.load(std::sync::atomic::Ordering::Relaxed) {
                    return;
                }
                if st < 300 {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    app_check_ready.set(v["appCheck"]["ready"].as_bool() == Some(true));
                }
            }
        });
    };
    let check_appcheck_stored = StoredValue::new(check_appcheck);

    let alive_dir_fn = alive.clone();
    let load_directory = move |force_refresh: bool| {
        let base = active_worker.get_untracked();
        if base.is_empty() {
            return;
        }
        let ds = direct_session.get_untracked();
        let has_sess = ds.is_some() || linked_vault.get_untracked();
        let alive_async = alive_dir_fn.clone();
        loading_dir.set(true);

        spawn_local(async move {
            let tok = try_fetch_firebase_id_token().await;
            let res = if has_sess {
                let mut body = json!({ "limit": 112, "forceRefresh": force_refresh });
                if let Some(s) = ds {
                    body["locketRefreshToken"] = Value::String(s.locket_refresh_token);
                }
                http_json_request(
                    &format!("{}/api/locket/celebrities/directory", base.trim_end_matches('/')),
                    "POST",
                    tok.as_deref(),
                    Some(&body.to_string()),
                )
                .await
            } else {
                let qs = if force_refresh { "?refresh=1" } else { "" };
                http_json_request(
                    &format!("{}/api/locket/celebrities/catalog{}", base.trim_end_matches('/'), qs),
                    "GET",
                    tok.as_deref(),
                    None,
                )
                .await
            };
            if !alive_async.load(std::sync::atomic::Ordering::Relaxed) {
                return;
            }
            loading_dir.set(false);
            if let Ok((st, txt)) = res {
                let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                if st < 300 && v["ok"].as_bool() == Some(true) {
                    let items: Vec<CelebrityEntry> =
                        serde_json::from_value(v["items"].clone()).unwrap_or_default();
                    let tot = v["totalCatalog"].as_u64().unwrap_or(items.len() as u64) as usize;
                    directory_items.set(items);
                    total_catalog.set(tot);
                    dir_from_firestore.set(v["fromFirestore"].as_bool() == Some(true));
                }
            }
        });
    };

    let load_dir_stored = StoredValue::new(load_directory);

    let run_scan = move |creds: Option<(String, String)>| {
        let base = active_worker.get_untracked();
        if base.is_empty() {
            show_server_panel.set(true);
            ctx.toast("error", "Vui lòng cấu hình URL Render Celebrity trước.");
            return;
        }
        let ds = direct_session.get_untracked();
        scanning_my.set(true);
        spawn_local(async move {
            let tok = try_fetch_firebase_id_token().await;
            let body = if let Some((em, pw)) = creds.clone() {
                json!({ "email": em.trim(), "password": pw })
            } else if let Some(s) = ds {
                json!({ "locketRefreshToken": s.locket_refresh_token })
            } else {
                json!({})
            };

            let res = http_json_request(
                &format!("{}/api/locket/celebrities/scan", base.trim_end_matches('/')),
                "POST",
                tok.as_deref(),
                Some(&body.to_string()),
            )
            .await;

            scanning_my.set(false);
            match res {
                Ok((st, txt)) => {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    if st < 300 && v["ok"].as_bool() == Some(true) {
                        if let Some(rt) = v["locketRefreshToken"].as_str() {
                            if !rt.is_empty() {
                                let sess = DirectCelebSession {
                                    locket_refresh_token: rt.to_string(),
                                    username: v["owner"]["username"]
                                        .as_str()
                                        .unwrap_or_default()
                                        .to_string(),
                                    display_name: v["owner"]["displayName"]
                                        .as_str()
                                        .unwrap_or("Tài khoản Locket")
                                        .to_string(),
                                };
                                if let Ok(raw) = serde_json::to_string(&sess) {
                                    ss_set(CELEB_DIRECT_SESSION_KEY, &raw);
                                }
                                direct_session.set(Some(sess));
                                show_manual_login.set(false);
                                password.set(String::new());
                            }
                        }
                        if let Ok(own) =
                            serde_json::from_value::<CelebOwnerSummary>(v["owner"].clone())
                        {
                            owner_summary.set(Some(own));
                        }
                        let celebs: Vec<CelebrityEntry> =
                            serde_json::from_value(v["celebrities"].clone()).unwrap_or_default();
                        my_celebs.set(celebs);
                        mode.set("my-celebs".to_string());
                        if let Some(saved_n) = v["autoSavedToFirestore"].as_u64() {
                            if saved_n > 0 {
                                ctx.toast(
                                    "success",
                                    format!("Đã tự động lưu thêm {} Celebrity mới lên Firestore!", saved_n),
                                );
                            }
                        }
                    } else {
                        ctx.toast(
                            "error",
                            v["error"].as_str().unwrap_or("Không thể quét tài khoản Locket."),
                        );
                    }
                }
                Err(e) => ctx.toast("error", e),
            }
        });
    };

    let run_scan_stored = StoredValue::new(run_scan);

    let load_requests = move || {
        let base = active_worker.get_untracked();
        if base.is_empty() {
            return;
        }
        let ds = direct_session.get_untracked();
        loading_reqs.set(true);
        spawn_local(async move {
            let tok = try_fetch_firebase_id_token().await;
            let mut body = json!({ "limit": 80 });
            if let Some(s) = ds {
                body["locketRefreshToken"] = Value::String(s.locket_refresh_token);
            }
            let res = http_json_request(
                &format!("{}/api/locket/friends/requests", base.trim_end_matches('/')),
                "POST",
                tok.as_deref(),
                Some(&body.to_string()),
            )
            .await;
            loading_reqs.set(false);
            if let Ok((st, txt)) = res {
                let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                if st < 300 && v["ok"].as_bool() == Some(true) {
                    incoming_reqs.set(
                        serde_json::from_value(v["incoming"].clone()).unwrap_or_default(),
                    );
                    outgoing_reqs.set(
                        serde_json::from_value(v["outgoing"].clone()).unwrap_or_default(),
                    );
                }
            }
        });
    };

    let load_reqs_stored = StoredValue::new(load_requests);

    // Bootstrap on mount
    Effect::new(move |_| {
        if !ctx.auth.get().is_admin {
            return;
        }
        let base = active_worker.get_untracked();
        check_appcheck_stored.with_value(|f| f(base.clone()));
        load_dir_stored.with_value(|f| f(false));

        let sw = streak_worker.clone();
        let alive_boot = alive.clone();
        spawn_local(async move {
            if let Some(tok) = try_fetch_firebase_id_token().await {
                if !alive_boot.load(std::sync::atomic::Ordering::Relaxed) {
                    return;
                }
                if let Ok((st, txt)) = http_json_request(
                    &format!("{}/api/locket/status", sw.trim_end_matches('/')),
                    "GET",
                    Some(&tok),
                    None,
                )
                .await
                {
                    if !alive_boot.load(std::sync::atomic::Ordering::Relaxed) {
                        return;
                    }
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    if st < 300 && v["connected"].as_bool() == Some(true) {
                        linked_vault.set(true);
                    }
                }
            }
        });
    });

    let handle_add_friend = Callback::new(move |celeb: CelebrityEntry| {
        let base = active_worker.get_untracked();
        let ds = direct_session.get_untracked();
        let has_sess = ds.is_some() || linked_vault.get_untracked();
        if !has_sess || base.is_empty() {
            let link = if !celeb.invite_url.is_empty() {
                celeb.invite_url
            } else {
                celeb.profile_url
            };
            open_new_tab(&link);
            ctx.toast("info", "Đã mở liên kết mời Locket. Đăng nhập Locket phía trên để gửi trực tiếp!");
            return;
        }

        let target_uid = celeb.uid.clone();
        busy_uid.set(target_uid.clone());
        spawn_local(async move {
            let tok = try_fetch_firebase_id_token().await;
            let mut body = json!({
                "targetUid": celeb.uid,
                "username": celeb.username,
                "inviteToken": celeb.invite_token,
                "isCelebrity": celeb.is_celebrity
            });
            if let Some(s) = ds {
                body["locketRefreshToken"] = Value::String(s.locket_refresh_token);
            }
            let res = http_json_request(
                &format!("{}/api/locket/friends/send-request", base.trim_end_matches('/')),
                "POST",
                tok.as_deref(),
                Some(&body.to_string()),
            )
            .await;
            busy_uid.set(String::new());

            match res {
                Ok((st, txt)) => {
                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                    if st < 300 && v["ok"].as_bool() == Some(true) {
                        let new_status = v["friendshipStatus"]
                            .as_str()
                            .unwrap_or("outgoing-request")
                            .to_string();
                        my_celebs.update(|list| {
                            for item in list.iter_mut() {
                                if item.uid == target_uid {
                                    item.friendship_status = new_status.clone();
                                }
                            }
                        });
                        directory_items.update(|list| {
                            for item in list.iter_mut() {
                                if item.uid == target_uid {
                                    item.friendship_status = new_status.clone();
                                }
                            }
                        });
                        if v["requestSent"].as_bool() == Some(true) {
                            ctx.toast(
                                "success",
                                format!("Đã gửi lời mời kết bạn tới {}!", celeb.display_name),
                            );
                        } else {
                            let inv = v["inviteUrl"]
                                .as_str()
                                .unwrap_or(&celeb.invite_url)
                                .to_string();
                            open_new_tab(&inv);
                            ctx.toast("info", "Đang mở liên kết mời Locket trực tiếp...");
                        }
                    } else {
                        ctx.toast(
                            "error",
                            v["error"].as_str().unwrap_or("Không thể gửi lời mời kết bạn."),
                        );
                    }
                }
                Err(e) => ctx.toast("error", e),
            }
        });
    });

    view! {
        <Show
            when=move || ctx.auth.get().is_admin
            fallback=move || {
                view! {
                    <div class="wh-card" style="padding:32px;text-align:center;">
                        <span class="wh-icon-emblem"><Icon name="lock" size=20 /></span>
                        <h3 style="margin:10px 0 4px;">"Tiện ích tạm khóa — Chỉ dành cho Quản trị viên"</h3>
                        <p style="margin:0;color:var(--wh-text-secondary);font-size:13px;">
                            "Chỉ tài khoản Quản trị viên WindHub mới có quyền truy cập Locket Celebrity Hub."
                        </p>
                    </div>
                }
            }
        >
            <div style="display:flex;flex-direction:column;gap:16px;">
                {/* 1. Top Account, Server & AppCheck Bar */}
                <section class="wh-card" style="padding:18px;display:flex;flex-direction:column;gap:14px;border-color:var(--wh-orange-border);">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                        <div style="display:flex;align-items:center;gap:11px;">
                            <span class="wh-icon-emblem">
                                <Icon name="crown" size=19 />
                            </span>
                            <div>
                                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
                                    <span style="font-weight:800;font-size:15px;">
                                        {move || {
                                            owner_summary
                                                .get()
                                                .map(|o| o.display_name)
                                                .or_else(|| direct_session.get().map(|s| s.display_name))
                                                .unwrap_or_else(|| "Locket Celebrity & Friends Hub".to_string())
                                        }}
                                    </span>
                                    <Show when=move || direct_session.get().is_some() || linked_vault.get()>
                                        <span class="wh-badge wh-badge-success">
                                            {move || if direct_session.get().is_some() { "Phiên trực tiếp" } else { "WindHub Vault" }}
                                        </span>
                                    </Show>
                                    <Show when=move || app_check_ready.get()>
                                        <span class="wh-badge wh-badge-orange">"AppCheck Ready"</span>
                                    </Show>
                                </div>
                                <div class="wh-mono" style="font-size:11.5px;color:var(--wh-text-secondary);">
                                    {move || format!("Server: {}", active_worker.get())}
                                </div>
                            </div>
                        </div>

                        <div style="display:flex;flex-wrap:wrap;gap:7px;">
                            <button
                                type="button"
                                class="wh-btn wh-btn-sm"
                                on:click=move |_| show_server_panel.update(|v| *v = !*v)
                            >
                                <Icon name="sliders" size=13 />
                                <span>{move || if show_server_panel.get() { "Ẩn Server & AppCheck" } else { "Server & AppCheck" }}</span>
                            </button>

                            <Show when=move || direct_session.get().is_some() || linked_vault.get()>
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    disabled=move || scanning_my.get()
                                    on:click=move |_| run_scan_stored.with_value(|f| f(None))
                                >
                                    <Icon name="refresh" size=13 />
                                    <span>{move || if scanning_my.get() { "Đang quét..." } else { "Quét tài khoản" }}</span>
                                </button>
                            </Show>

                            {move || {
                                if direct_session.get().is_some() {
                                    view! {
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-ghost wh-btn-sm"
                                            on:click=move |_| {
                                                direct_session.set(None);
                                                ss_remove(CELEB_DIRECT_SESSION_KEY);
                                                owner_summary.set(None);
                                                my_celebs.set(Vec::new());
                                                ctx.toast("info", "Đã thoát phiên Locket tạm thời.");
                                            }
                                        >
                                            <Icon name="log-out" size=13 />
                                            <span>"Thoát phiên"</span>
                                        </button>
                                    }.into_any()
                                } else {
                                    view! {
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-ghost wh-btn-sm"
                                            on:click=move |_| show_manual_login.update(|v| *v = !*v)
                                        >
                                            <Icon name="log-in" size=13 />
                                            <span>"Đăng nhập Locket khác"</span>
                                        </button>
                                    }.into_any()
                                }
                            }}
                        </div>
                    </div>

                    {/* Server URL & Apple DeviceCheck Token Registration Panel */}
                    <Show when=move || show_server_panel.get()>
                        <div class="wh-surface-inset" style="padding:14px;display:flex;flex-direction:column;gap:12px;">
                            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                                <input
                                    type="url"
                                    class="wh-input wh-mono"
                                    style="flex:1;min-width:min(100%, 190px);"
                                    placeholder="https://locketwindhub-sendrequest-backend.onrender.com"
                                    prop:value=move || worker_input.get()
                                    on:input=move |ev| worker_input.set(event_target_value(&ev))
                                />
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-primary wh-btn-sm"
                                    on:click=move |_| {
                                        let cleaned = worker_input.get_untracked().trim().trim_end_matches('/').to_string();
                                        if cleaned.is_empty() {
                                            ls_remove(CELEB_WORKER_KEY);
                                        } else {
                                            ls_set(CELEB_WORKER_KEY, &cleaned);
                                            active_worker.set(cleaned.clone());
                                            check_appcheck_stored.with_value(|f| f(cleaned));
                                            load_dir_stored.with_value(|f| f(true));
                                        }
                                        ctx.toast("success", "Đã lưu địa chỉ Render Celebrity!");
                                    }
                                >
                                    "Lưu URL Máy chủ"
                                </button>
                            </div>

                            <div style="border-top:1px solid var(--wh-border-subtle);padding-top:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                                <input
                                    type="password"
                                    class="wh-input wh-mono"
                                    style="flex:2;min-width:min(100%, 180px);"
                                    placeholder="Dán chuỗi LOCKET_APP_CHECK_DEVICE_TOKEN..."
                                    prop:value=move || device_token_input.get()
                                    on:input=move |ev| device_token_input.set(event_target_value(&ev))
                                />
                                <input
                                    type="password"
                                    class="wh-input wh-mono"
                                    style="flex:1;min-width:min(100%, 130px);"
                                    placeholder="X-Collab-Key (nếu có)"
                                    prop:value=move || collab_key_input.get()
                                    on:input=move |ev| collab_key_input.set(event_target_value(&ev))
                                />
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    disabled=move || saving_device_token.get()
                                    on:click=move |_| {
                                        let dt = device_token_input.get_untracked().trim().to_string();
                                        if dt.is_empty() {
                                            ctx.toast("error", "Vui lòng dán DeviceCheck token.");
                                            return;
                                        }
                                        let base = active_worker.get_untracked();
                                        let ck = collab_key_input.get_untracked().trim().to_string();
                                        saving_device_token.set(true);
                                        spawn_local(async move {
                                            let tok = try_fetch_firebase_id_token().await;
                                            let payload = json!({ "deviceToken": dt, "verifyExchange": true }).to_string();
                                            let extra = if ck.is_empty() { vec![] } else { vec![("X-Collab-Key", ck.as_str())] };
                                            let res = http_json_request_with_headers(
                                                &format!("{}/api/appcheck/register", base.trim_end_matches('/')),
                                                "POST",
                                                tok.as_deref(),
                                                &extra,
                                                Some(&payload),
                                            )
                                            .await;
                                            saving_device_token.set(false);
                                            match res {
                                                Ok((st, txt)) => {
                                                    let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                                                    if st < 300 && v["ok"].as_bool() == Some(true) {
                                                        device_token_input.set(String::new());
                                                        app_check_ready.set(true);
                                                        ctx.toast("success", "Đã kích hoạt Apple DeviceCheck & AppCheck thành công!");
                                                    } else {
                                                        ctx.toast("error", v["error"].as_str().unwrap_or("Đổi AppCheck thất bại."));
                                                    }
                                                }
                                                Err(e) => ctx.toast("error", e),
                                            }
                                        });
                                    }
                                >
                                    {move || if saving_device_token.get() { "Đang nạp..." } else { "Nạp DeviceToken" }}
                                </button>
                            </div>
                        </div>
                    </Show>

                    {/* Direct Locket Login & Scan Form */}
                    <Show when=move || (direct_session.get().is_none() && !linked_vault.get()) || show_manual_login.get()>
                        <form
                            on:submit=move |ev: web_sys::SubmitEvent| {
                                ev.prevent_default();
                                let em = email.get_untracked();
                                let pw = password.get_untracked();
                                if !em.trim().is_empty() && !pw.is_empty() {
                                    run_scan_stored.with_value(|f| f(Some((em, pw))));
                                }
                            }
                            style="display:flex;flex-wrap:wrap;gap:8px;border-top:1px solid var(--wh-border-subtle);padding-top:12px;"
                        >
                            <input
                                type="email"
                                required=true
                                class="wh-input"
                                style="flex:1;min-width:min(100%, 165px);"
                                placeholder="Email tài khoản Locket..."
                                prop:value=move || email.get()
                                on:input=move |ev| email.set(event_target_value(&ev))
                            />
                            <div style="display:flex;gap:6px;flex:1;min-width:min(100%, 165px);">
                                <input
                                    type=move || if show_pw.get() { "text" } else { "password" }
                                    required=true
                                    class="wh-input"
                                    placeholder="Mật khẩu Locket..."
                                    prop:value=move || password.get()
                                    on:input=move |ev| password.set(event_target_value(&ev))
                                />
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    on:click=move |_| show_pw.update(|v| *v = !*v)
                                >
                                    <Icon name=Signal::derive(move || if show_pw.get() { "eye-off" } else { "eye" }) size=14 />
                                </button>
                            </div>
                            <button
                                type="submit"
                                class="wh-btn wh-btn-primary"
                                disabled=move || scanning_my.get()
                            >
                                <Icon name="sparkles" size=14 />
                                <span>{move || if scanning_my.get() { "Đang quét..." } else { "Đăng nhập & Quét" }}</span>
                            </button>
                        </form>
                    </Show>
                </section>

                {/* 2. Owner KPI Summary Cards */}
                {move || {
                    let Some(own) = owner_summary.get() else {
                        return view! { <span /> }.into_any();
                    };
                    view! {
                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 150px), 1fr));gap:10px;">
                            <div class="wh-surface-inset" style="padding:12px 14px;">
                                <div class="wh-mono" style="font-size:10px;color:var(--wh-text-secondary);">"TỔNG BẠN BÈ"</div>
                                <div style="font-size:20px;font-weight:800;">{own.total_friends}</div>
                            </div>
                            <div class="wh-surface-inset" style="padding:12px 14px;border-color:var(--wh-orange-border);">
                                <div class="wh-mono" style="font-size:10px;color:var(--wh-orange);">"CELEBRITY ĐÃ KẾT BẠN"</div>
                                <div style="font-size:20px;font-weight:800;color:var(--wh-orange);">{own.celebrity_count}</div>
                            </div>
                            <div class="wh-surface-inset" style="padding:12px 14px;">
                                <div class="wh-mono" style="font-size:10px;color:var(--wh-text-secondary);">"ĐANG CHỜ / XẾP HÀNG"</div>
                                <div style="font-size:20px;font-weight:800;">{own.pending_celebrity_count}</div>
                            </div>
                            <div class="wh-surface-inset" style="padding:12px 14px;">
                                <div class="wh-mono" style="font-size:10px;color:var(--wh-text-secondary);">"LỜI MỜI ĐẾN"</div>
                                <div style="font-size:20px;font-weight:800;">{own.total_incoming_requests.unwrap_or(0)}</div>
                            </div>
                        </div>
                    }.into_any()
                }}

                {/* 3. 4-Mode Switcher Tabs */}
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                    <div class="wh-tabs">
                        <button
                            type="button"
                            class="wh-tab"
                            data-active=move || if mode.get() == "directory" { "true" } else { "false" }
                            on:click=move |_| {
                                mode.set("directory".to_string());
                                if directory_items.get_untracked().is_empty() {
                                    load_dir_stored.with_value(|f| f(false));
                                }
                            }
                        >
                            <Icon name="star" size=13 />
                            <span>{move || format!("Kho Celebrity ({})", total_catalog.get())}</span>
                        </button>
                        <button
                            type="button"
                            class="wh-tab"
                            data-active=move || if mode.get() == "my-celebs" { "true" } else { "false" }
                            on:click=move |_| mode.set("my-celebs".to_string())
                        >
                            <Icon name="users" size=13 />
                            <span>{move || format!("Celebrity của bạn ({})", my_celebs.get().len())}</span>
                        </button>
                        <button
                            type="button"
                            class="wh-tab"
                            data-active=move || if mode.get() == "lookup" { "true" } else { "false" }
                            on:click=move |_| mode.set("lookup".to_string())
                        >
                            <Icon name="search" size=13 />
                            <span>"Tìm & Kết bạn"</span>
                        </button>
                        <button
                            type="button"
                            class="wh-tab"
                            data-active=move || if mode.get() == "requests" { "true" } else { "false" }
                            on:click=move |_| {
                                mode.set("requests".to_string());
                                load_reqs_stored.with_value(|f| f());
                            }
                        >
                            <Icon name="inbox" size=13 />
                            <span>"Lời mời kết bạn"</span>
                        </button>
                    </div>

                    <Show when={move || mode.get() == "my-celebs" && !my_celebs.get().is_empty()}>
                        <div style="display:flex;gap:6px;">
                            <button
                                type="button"
                                class="wh-btn wh-btn-sm"
                                on:click=move |_| {
                                    let list = my_celebs.get_untracked();
                                    let mut csv = String::from("\u{FEFF}UID,Username,DisplayName,Status,Friends,MaxFriends,ProfileURL\n");
                                    for c in list {
                                        csv.push_str(&format!(
                                            "{},{},\"{}\",{},{},{},{}\n",
                                            c.uid,
                                            c.username,
                                            c.display_name.replace('"', "\"\""),
                                            c.friendship_status,
                                            c.friend_count,
                                            c.max_friends,
                                            c.profile_url
                                        ));
                                    }
                                    download_text_blob("locket-celebrities.csv", "text/csv;charset=utf-8", &csv);
                                    ctx.toast("success", "Đã xuất danh sách CSV!");
                                }
                            >
                                <Icon name="download" size=12 />
                                <span>"Xuất CSV"</span>
                            </button>
                            <button
                                type="button"
                                class="wh-btn wh-btn-sm"
                                on:click=move |_| {
                                    if let Ok(js) = serde_json::to_string_pretty(&my_celebs.get_untracked()) {
                                        download_text_blob("locket-celebrities.json", "application/json", &js);
                                        ctx.toast("success", "Đã xuất danh sách JSON!");
                                    }
                                }
                            >
                                <span>"JSON"</span>
                            </button>
                        </div>
                    </Show>
                </div>

                {/* 4. Active Tab Content */}
                {move || match mode.get().as_str() {
                    "my-celebs" => {
                        let q = my_search.get().to_lowercase();
                        let filtered: Vec<CelebrityEntry> = my_celebs
                            .get()
                            .into_iter()
                            .filter(|c| {
                                q.is_empty()
                                    || c.display_name.to_lowercase().contains(&q)
                                    || c.username.to_lowercase().contains(&q)
                            })
                            .collect();

                        view! {
                            <div class="wh-panel-enter" style="display:flex;flex-direction:column;gap:12px;">
                                <input
                                    type="search"
                                    class="wh-input"
                                    placeholder="Lọc trong danh sách Celebrity của bạn..."
                                    prop:value=move || my_search.get()
                                    on:input=move |ev| my_search.set(event_target_value(&ev))
                                />
                                {if scanning_my.get() {
                                    view! {
                                        <div class="wh-surface-inset" style="padding:28px;text-align:center;display:flex;align-items:center;justify-content:center;gap:10px;">
                                            <span class="wh-spinner" />
                                            <span>"Đang quét danh sách bạn bè & trích xuất Celebrity..."</span>
                                        </div>
                                    }.into_any()
                                } else if filtered.is_empty() {
                                    view! {
                                        <div class="wh-surface-inset" style="padding:28px;text-align:center;color:var(--wh-text-secondary);">
                                            "Chưa có dữ liệu Celebrity của tài khoản. Nhấn \"Quét tài khoản\" hoặc đăng nhập Locket ở phía trên."
                                        </div>
                                    }.into_any()
                                } else {
                                    view! {
                                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 265px), 1fr));gap:10px;">
                                            {filtered
                                                .into_iter()
                                                .map(|c| view! { <CelebrityCardView item=c busy_uid=busy_uid on_add=handle_add_friend /> })
                                                .collect_view()}
                                        </div>
                                    }.into_any()
                                }}
                            </div>
                        }.into_any()
                    }

                    "lookup" => view! {
                        <div class="wh-panel-enter" style="display:flex;flex-direction:column;gap:14px;">
                            <form
                                on:submit=move |ev: web_sys::SubmitEvent| {
                                    ev.prevent_default();
                                    let q = lookup_query.get_untracked().trim().to_string();
                                    let base = active_worker.get_untracked();
                                    if q.is_empty() || base.is_empty() {
                                        return;
                                    }
                                    let ds = direct_session.get_untracked();
                                    lookup_loading.set(true);
                                    spawn_local(async move {
                                        let tok = try_fetch_firebase_id_token().await;
                                        let mut body = json!({ "query": q });
                                        if let Some(s) = ds {
                                            body["locketRefreshToken"] = Value::String(s.locket_refresh_token);
                                        }
                                        let res = http_json_request(
                                            &format!("{}/api/locket/celebrities/lookup", base.trim_end_matches('/')),
                                            "POST",
                                            tok.as_deref(),
                                            Some(&body.to_string()),
                                        )
                                        .await;
                                        lookup_loading.set(false);
                                        match res {
                                            Ok((st, txt)) => {
                                                let v: Value = serde_json::from_str(&txt).unwrap_or_default();
                                                if st < 300 && v["ok"].as_bool() == Some(true) {
                                                    lookup_result.set(serde_json::from_value(v["user"].clone()).ok());
                                                } else {
                                                    lookup_result.set(None);
                                                    ctx.toast("error", v["error"].as_str().unwrap_or("Không tìm thấy hồ sơ này."));
                                                }
                                            }
                                            Err(e) => ctx.toast("error", e),
                                        }
                                    });
                                }
                                style="display:flex;flex-wrap:wrap;gap:8px;"
                            >
                                <input
                                    type="text"
                                    class="wh-input"
                                    style="flex:1;min-width:min(100%, 195px);"
                                    placeholder="Nhập @username, link https://locket.cam/... hoặc UID..."
                                    prop:value=move || lookup_query.get()
                                    on:input=move |ev| lookup_query.set(event_target_value(&ev))
                                />
                                <button
                                    type="submit"
                                    class="wh-btn wh-btn-primary"
                                    disabled=move || lookup_loading.get()
                                >
                                    <Icon name="search" size=14 />
                                    <span>{move || if lookup_loading.get() { "Đang tra cứu..." } else { "Tra cứu hồ sơ" }}</span>
                                </button>
                            </form>

                            {move || {
                                if let Some(found) = lookup_result.get() {
                                    view! {
                                        <div style="max-width:520px;">
                                            <CelebrityCardView item=found busy_uid=busy_uid on_add=handle_add_friend />
                                        </div>
                                    }.into_any()
                                } else {
                                    view! { <span /> }.into_any()
                                }
                            }}
                        </div>
                    }.into_any(),

                    "requests" => view! {
                        <div class="wh-panel-enter" style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 265px), 1fr));gap:14px;">
                            {/* Incoming Requests */}
                            <div class="wh-card" style="padding:16px;display:flex;flex-direction:column;gap:10px;">
                                <div style="display:flex;align-items:center;justify-content:space-between;">
                                    <span style="font-weight:800;font-size:13.5px;">
                                        {move || format!("Lời mời kết bạn đến ({})", incoming_reqs.get().len())}
                                    </span>
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-sm"
                                        on:click=move |_| load_reqs_stored.with_value(|f| f())
                                    >
                                        <Icon name="refresh" size=12 />
                                        <span>"Tải lại"</span>
                                    </button>
                                </div>

                                {move || {
                                    let inc = incoming_reqs.get();
                                    if loading_reqs.get() {
                                        view! { <div style="padding:16px;text-align:center;"><span class="wh-spinner" /></div> }.into_any()
                                    } else if inc.is_empty() {
                                        view! { <div style="padding:18px;text-align:center;color:var(--wh-text-secondary);font-size:12.5px;">"Không có lời mời đến nào đang chờ."</div> }.into_any()
                                    } else {
                                        view! {
                                            <div style="display:flex;flex-direction:column;gap:8px;">
                                                {inc.into_iter().map(|req| {
                                                    let uid_acc = req.uid.clone();
                                                    let uid_del = req.uid.clone();
                                                    let name_acc = req.display_name.clone();
                                                    view! {
                                                        <div class="wh-surface-inset" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                                            <div style="min-width:0;">
                                                                <div style="font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{req.display_name}</div>
                                                                <div class="wh-mono" style="font-size:11px;color:var(--wh-text-secondary);">{format!("@{}", req.username)}</div>
                                                            </div>
                                                            <div style="display:flex;gap:6px;flex-shrink:0;">
                                                                <button
                                                                    type="button"
                                                                    class="wh-btn wh-btn-primary wh-btn-sm"
                                                                    on:click=move |_| {
                                                                        let base = active_worker.get_untracked();
                                                                        let ds = direct_session.get_untracked();
                                                                        let u = uid_acc.clone();
                                                                        let nm = name_acc.clone();
                                                                        spawn_local(async move {
                                                                            let tok = try_fetch_firebase_id_token().await;
                                                                            let mut body = json!({ "targetUid": u });
                                                                            if let Some(s) = ds {
                                                                                body["locketRefreshToken"] = Value::String(s.locket_refresh_token);
                                                                            }
                                                                            if let Ok((st, _)) = http_json_request(
                                                                                &format!("{}/api/locket/friends/accept", base.trim_end_matches('/')),
                                                                                "POST",
                                                                                tok.as_deref(),
                                                                                Some(&body.to_string()),
                                                                            ).await {
                                                                                if st < 300 {
                                                                                    incoming_reqs.update(|l| l.retain(|x| x.uid != u));
                                                                                    ctx.toast("success", format!("Đã chấp nhận {}!", nm));
                                                                                }
                                                                            }
                                                                        });
                                                                    }
                                                                >
                                                                    "Chấp nhận"
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    class="wh-btn wh-btn-sm"
                                                                    on:click=move |_| {
                                                                        let base = active_worker.get_untracked();
                                                                        let ds = direct_session.get_untracked();
                                                                        let u = uid_del.clone();
                                                                        spawn_local(async move {
                                                                            let tok = try_fetch_firebase_id_token().await;
                                                                            let mut body = json!({ "targetUids": [u], "direction": "incoming" });
                                                                            if let Some(s) = ds {
                                                                                body["locketRefreshToken"] = Value::String(s.locket_refresh_token);
                                                                            }
                                                                            if let Ok((st, _)) = http_json_request(
                                                                                &format!("{}/api/locket/friends/delete-requests", base.trim_end_matches('/')),
                                                                                "POST",
                                                                                tok.as_deref(),
                                                                                Some(&body.to_string()),
                                                                            ).await {
                                                                                if st < 300 {
                                                                                    incoming_reqs.update(|l| l.retain(|x| x.uid != u));
                                                                                }
                                                                            }
                                                                        });
                                                                    }
                                                                >
                                                                    "Từ chối"
                                                                </button>
                                                            </div>
                                                        </div>
                                                    }
                                                }).collect_view()}
                                            </div>
                                        }.into_any()
                                    }
                                }}
                            </div>

                            {/* Outgoing Requests */}
                            <div class="wh-card" style="padding:16px;display:flex;flex-direction:column;gap:10px;">
                                <div style="display:flex;align-items:center;justify-content:space-between;">
                                    <span style="font-weight:800;font-size:13.5px;">
                                        {move || format!("Lời mời đã gửi ({})", outgoing_reqs.get().len())}
                                    </span>
                                </div>

                                {move || {
                                    let out_list = outgoing_reqs.get();
                                    if loading_reqs.get() {
                                        view! { <div style="padding:16px;text-align:center;"><span class="wh-spinner" /></div> }.into_any()
                                    } else if out_list.is_empty() {
                                        view! { <div style="padding:18px;text-align:center;color:var(--wh-text-secondary);font-size:12.5px;">"Chưa có lời mời đã gửi nào đang chờ."</div> }.into_any()
                                    } else {
                                        view! {
                                            <div style="display:flex;flex-direction:column;gap:8px;">
                                                {out_list.into_iter().map(|req| {
                                                    let uid_del = req.uid.clone();
                                                    view! {
                                                        <div class="wh-surface-inset" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                                            <div style="min-width:0;">
                                                                <div style="font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{req.display_name}</div>
                                                                <div class="wh-mono" style="font-size:11px;color:var(--wh-text-secondary);">{format!("@{}", req.username)}</div>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                class="wh-btn wh-btn-sm"
                                                                on:click=move |_| {
                                                                    let base = active_worker.get_untracked();
                                                                    let ds = direct_session.get_untracked();
                                                                    let u = uid_del.clone();
                                                                    spawn_local(async move {
                                                                        let tok = try_fetch_firebase_id_token().await;
                                                                        let mut body = json!({ "targetUids": [u], "direction": "outgoing" });
                                                                        if let Some(s) = ds {
                                                                            body["locketRefreshToken"] = Value::String(s.locket_refresh_token);
                                                                        }
                                                                        if let Ok((st, _)) = http_json_request(
                                                                            &format!("{}/api/locket/friends/delete-requests", base.trim_end_matches('/')),
                                                                            "POST",
                                                                            tok.as_deref(),
                                                                            Some(&body.to_string()),
                                                                        ).await {
                                                                            if st < 300 {
                                                                                outgoing_reqs.update(|l| l.retain(|x| x.uid != u));
                                                                                ctx.toast("info", "Đã thu hồi lời mời.");
                                                                            }
                                                                        }
                                                                    });
                                                                }
                                                            >
                                                                "Thu hồi"
                                                            </button>
                                                        </div>
                                                    }
                                                }).collect_view()}
                                            </div>
                                        }.into_any()
                                    }
                                }}
                            </div>
                        </div>
                    }.into_any(),

                    _ => {
                        let q = dir_search.get().to_lowercase();
                        let flt = dir_filter.get();
                        let items: Vec<CelebrityEntry> = directory_items
                            .get()
                            .into_iter()
                            .filter(|c| {
                                (q.is_empty()
                                    || c.display_name.to_lowercase().contains(&q)
                                    || c.username.to_lowercase().contains(&q)
                                    || c.note.to_lowercase().contains(&q))
                                    && match flt.as_str() {
                                        "hasSlot" => c.has_slot && c.friendship_status != "friends",
                                        "friends" => c.friendship_status == "friends",
                                        "waitlist" => c.friendship_status == "follower-waitlist",
                                        "waitaccept" => {
                                            c.friendship_status == "outgoing-follow-request"
                                                || c.friendship_status == "outgoing-request"
                                        }
                                        "noSlot" => !c.has_slot,
                                        _ => true,
                                    }
                            })
                            .collect();

                        view! {
                            <div style="display:flex;flex-direction:column;gap:12px;">
                                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                        {[
                                            ("all", "Tất cả"),
                                            ("hasSlot", "Còn slot"),
                                            ("friends", "Bạn bè"),
                                            ("waitlist", "Xếp hàng"),
                                            ("waitaccept", "Chờ duyệt"),
                                            ("noSlot", "Đầy slot"),
                                        ]
                                        .into_iter()
                                        .map(|(fid, flbl)| {
                                            view! {
                                                <button
                                                    type="button"
                                                    class=move || if dir_filter.get() == fid { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
                                                    on:click=move |_| dir_filter.set(fid.to_string())
                                                >
                                                    {flbl}
                                                </button>
                                            }
                                        })
                                        .collect_view()}
                                    </div>

                                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
                                        <Show when=move || dir_from_firestore.get()>
                                            <span class="wh-badge wh-badge-success">
                                                <Icon name="database" size=11 />
                                                <span>"Firestore Cloud"</span>
                                            </span>
                                        </Show>
                                        <input
                                            type="search"
                                            class="wh-input"
                                            style="width:190px;padding:6px 11px;font-size:12px;"
                                            placeholder="Tìm nghệ sĩ, @username..."
                                            prop:value=move || dir_search.get()
                                            on:input=move |ev| dir_search.set(event_target_value(&ev))
                                        />
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-sm"
                                            disabled=move || syncing_fs.get()
                                            on:click=move |_| {
                                                let base = active_worker.get_untracked();
                                                syncing_fs.set(true);
                                                spawn_local(async move {
                                                    let tok = try_fetch_firebase_id_token().await;
                                                    let res = http_json_request(
                                                        &format!("{}/api/locket/celebrities/sync-firestore", base.trim_end_matches('/')),
                                                        "POST",
                                                        tok.as_deref(),
                                                        Some("{\"force\":true}"),
                                                    )
                                                    .await;
                                                    syncing_fs.set(false);
                                                    if let Ok((st, _)) = res {
                                                        if st < 300 {
                                                            ctx.toast("success", "Đã đồng bộ kho Celebrity lên Firestore!");
                                                            load_dir_stored.with_value(|f| f(true));
                                                        }
                                                    }
                                                });
                                            }
                                        >
                                            <Icon name="database" size=13 />
                                            <span>{move || if syncing_fs.get() { "Đang lưu..." } else { "Sync Firestore" }}</span>
                                        </button>
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-sm"
                                            disabled=move || loading_dir.get()
                                            on:click=move |_| load_dir_stored.with_value(|f| f(true))
                                        >
                                            <Icon name="refresh" size=13 />
                                            <span>"Làm mới"</span>
                                        </button>
                                    </div>
                                </div>

                                {if loading_dir.get() {
                                    view! {
                                        <div class="wh-surface-inset" style="padding:32px;text-align:center;display:flex;align-items:center;justify-content:center;gap:10px;">
                                            <span class="wh-spinner" />
                                            <span>"Đang tải danh bạ Celebrity từ Firestore & kiểm tra slot..."</span>
                                        </div>
                                    }.into_any()
                                } else if items.is_empty() {
                                    view! {
                                        <div class="wh-surface-inset" style="padding:28px;text-align:center;color:var(--wh-text-secondary);">
                                            "Không có Celebrity nào trong bộ lọc hiện tại."
                                        </div>
                                    }.into_any()
                                } else {
                                    view! {
                                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 265px), 1fr));gap:10px;">
                                            {items
                                                .into_iter()
                                                .map(|c| view! { <CelebrityCardView item=c busy_uid=busy_uid on_add=handle_add_friend /> })
                                                .collect_view()}
                                        </div>
                                    }.into_any()
                                }}
                            </div>
                        }.into_any()
                    }
                }}
            </div>
        </Show>
    }
}

/* ============================================================================
   EXTENSION 3: FACEBOOK ANALYZER V4.1 (PASTE BUTTON + FULL OSINT MATRIX + JSON)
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

    let run_analysis_str = move |raw: String| {
        copied_uid.set(false);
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

    let run_stored = StoredValue::new(run_analysis_str);

    view! {
        <div style="display:flex;flex-direction:column;gap:16px;">
            <form
                on:submit=move |ev: web_sys::SubmitEvent| {
                    ev.prevent_default();
                    let raw = input_url.get_untracked();
                    run_stored.with_value(|f| f(raw));
                }
                style="display:flex;gap:8px;flex-wrap:wrap;"
            >
                <input
                    type="text"
                    class="wh-input wh-mono"
                    style="flex:1;min-width:min(100%, 190px);"
                    placeholder="Dán link Facebook, Username hoặc dãy số UID..."
                    prop:value=move || input_url.get()
                    on:input=move |ev| input_url.set(event_target_value(&ev))
                />
                <button
                    type="button"
                    class="wh-btn"
                    on:click=move |_| {
                        spawn_local(async move {
                            let pasted = paste_clipboard_text().await;
                            if !pasted.trim().is_empty() {
                                input_url.set(pasted.clone());
                                run_stored.with_value(|f| f(pasted));
                            } else {
                                ctx.toast("info", "Clipboard trống hoặc trình duyệt yêu cầu dán bằng Ctrl+V.");
                            }
                        });
                    }
                >
                    <Icon name="clipboard-paste" size=14 />
                    <span>"Dán nhanh"</span>
                </button>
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
                    }.into_any();
                }

                let json_export = serde_json::to_string_pretty(&res).unwrap_or_default();
                let uid_copy = res.uid.clone().unwrap_or_default();

                let mut fields: Vec<(&str, String)> = vec![
                    ("LOẠI THỰC THỂ", res.entity_type.clone()),
                    ("HOST", res.host.clone()),
                    ("PATH", res.path.clone()),
                ];
                if let Some(v) = res.username.clone() { fields.push(("USERNAME", v)); }
                if let Some(v) = res.name.clone() { fields.push(("TÊN HIỂN THỊ", v)); }
                if let Some(v) = res.page_id.clone() { fields.push(("PAGE ID", v)); }
                if let Some(v) = res.group_id.clone() { fields.push(("GROUP ID", v)); }
                if let Some(v) = res.post_id.clone() { fields.push(("POST ID", v)); }
                if let Some(v) = res.photo_id.clone() { fields.push(("PHOTO ID", v)); }
                if let Some(v) = res.video_id.clone() { fields.push(("VIDEO ID", v)); }
                if let Some(v) = res.reel_id.clone() { fields.push(("REEL ID", v)); }
                if let Some(v) = res.story_id.clone() { fields.push(("STORY ID", v)); }

                view! {
                    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 265px), 1fr));gap:14px;">
                        <div class="wh-card" style="padding:18px;display:flex;flex-direction:column;gap:12px;">
                            <div style="display:flex;align-items:center;justify-content:space-between;">
                                <span class="wh-badge wh-badge-solid-orange">{res.entity_type}</span>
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

                            <div class="wh-surface-inset" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px;border-color:var(--wh-orange-border);">
                                <div>
                                    <div class="wh-mono" style="font-size:10px;color:var(--wh-text-secondary);">"UID / ĐỊNH DANH SỐ"</div>
                                    <strong class="wh-mono" style="color:var(--wh-orange);font-size:15px;">
                                        {res.uid.unwrap_or_else(|| "Chưa có trực tiếp trong URL".to_string())}
                                    </strong>
                                </div>
                                {if !uid_copy.is_empty() {
                                    view! {
                                        <button
                                            type="button"
                                            class=move || if copied_uid.get() { "wh-btn wh-btn-primary wh-btn-sm wh-celebrate" } else { "wh-btn wh-btn-sm" }
                                            on:click=move |_| {
                                                copy_to_clipboard(&uid_copy);
                                                copied_uid.set(true);
                                                ctx.toast("success", "Đã sao chép UID!");
                                            }
                                        >
                                            <Icon name=Signal::derive(move || if copied_uid.get() { "check" } else { "copy" }) size=13 />
                                        </button>
                                    }.into_any()
                                } else {
                                    view! { <span /> }.into_any()
                                }}
                            </div>

                            <div style="display:flex;flex-direction:column;gap:6px;">
                                {fields.into_iter().map(|(lbl, val)| {
                                    view! {
                                        <div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--wh-border-subtle);font-size:12.5px;">
                                            <span class="wh-mono" style="color:var(--wh-text-secondary);font-size:11px;">{lbl}</span>
                                            <span class="wh-mono" style="font-weight:700;text-align:right;word-break:break-all;">{val}</span>
                                        </div>
                                    }
                                }).collect_view()}
                            </div>
                        </div>

                        <div class="wh-card" style="padding:18px;display:flex;flex-direction:column;gap:8px;">
                            <div style="font-size:13px;font-weight:800;margin-bottom:4px;">"Liên kết chuẩn hóa đa giao diện"</div>
                            {res.profile_links
                                .into_iter()
                                .map(|lnk| {
                                    let u = lnk.url.clone();
                                    let u_copy = lnk.url.clone();
                                    view! {
                                        <div class="wh-surface-inset" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;font-size:12px;">
                                            <div style="min-width:0;">
                                                <div style="font-weight:700;font-size:11.5px;">{lnk.label}</div>
                                                <a
                                                    href=u
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    class="wh-mono"
                                                    style="color:var(--wh-orange);font-size:11px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:250px;"
                                                >
                                                    {lnk.url}
                                                </a>
                                            </div>
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-ghost wh-btn-sm"
                                                style="padding:0 7px;"
                                                on:click=move |_| {
                                                    copy_to_clipboard(&u_copy);
                                                    ctx.toast("success", "Đã sao chép liên kết!");
                                                }
                                            >
                                                <Icon name="copy" size=12 />
                                            </button>
                                        </div>
                                    }
                                })
                                .collect_view()}
                        </div>
                    </div>
                }.into_any()
            }}
        </div>
    }
}

/* ============================================================================
   EXTENSION 4: ANIME FRAME FINDER (FORMDATA + URL INPUT + CTRL+V PASTE + ANILIST)
   ============================================================================ */

#[derive(Debug, Clone, PartialEq)]
struct AnimeHit {
    title: String,
    episode: String,
    timestamp: String,
    similarity_pct: u32,
    image_url: String,
    video_url: String,
    anilist_id: Option<u64>,
}

fn fmt_mm_ss(sec: f64) -> String {
    let total = sec.max(0.0).floor() as u64;
    format!("{:02}:{:02}", total / 60, total % 60)
}

fn parse_trace_moe_hits(txt: &str) -> Vec<AnimeHit> {
    let v: Value = serde_json::from_str(txt).unwrap_or_default();
    let mut list = Vec::new();
    if let Some(arr) = v["result"].as_array() {
        for item in arr.iter().take(6) {
            let title = item["anilist"]["title"]["english"]
                .as_str()
                .or_else(|| item["anilist"]["title"]["romaji"].as_str())
                .or_else(|| item["anilist"]["title"]["native"].as_str())
                .or_else(|| item["filename"].as_str())
                .unwrap_or("Anime không rõ tên")
                .to_string();
            let ep = match &item["episode"] {
                Value::Number(n) => format!("Tập {}", n),
                Value::String(s) => format!("Tập {}", s),
                _ => "Không rõ tập".to_string(),
            };
            let from_s = item["from"].as_f64().unwrap_or(0.0);
            let to_s = item["to"].as_f64().unwrap_or(from_s);
            let sim = (item["similarity"].as_f64().unwrap_or(0.0) * 100.0).round() as u32;
            let anilist_id = item["anilist"]["id"]
                .as_u64()
                .or_else(|| item["anilist"].as_u64());
            list.push(AnimeHit {
                title,
                episode: ep,
                timestamp: format!("{} – {}", fmt_mm_ss(from_s), fmt_mm_ss(to_s)),
                similarity_pct: sim,
                image_url: item["image"].as_str().unwrap_or_default().to_string(),
                video_url: item["video"].as_str().unwrap_or_default().to_string(),
                anilist_id,
            });
        }
    }
    list
}

#[component]
fn AnimeFinderWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let searching = RwSignal::new(false);
    let query_preview = RwSignal::new(Option::<String>::None);
    let image_url_input = RwSignal::new(String::new());
    let results = RwSignal::new(Vec::<AnimeHit>::new());

    let search_file = move |file: web_sys::File| {
        if let Ok(preview) = web_sys::Url::create_object_url_with_blob(&file) {
            query_preview.set(Some(preview));
        }
        searching.set(true);
        results.set(Vec::new());
        spawn_local(async move {
            let resp =
                http_form_image_post("https://api.trace.moe/search?anilistInfo", &file).await;
            searching.set(false);
            match resp {
                Ok((st, txt)) if st < 300 => {
                    let list = parse_trace_moe_hits(&txt);
                    if list.is_empty() {
                        ctx.toast("info", "Không tìm thấy cảnh phim trùng khớp.");
                    } else {
                        ctx.toast("success", "Đã nhận diện khung hình Anime!");
                    }
                    results.set(list);
                }
                _ => ctx.toast("error", "Không thể truy vấn trace.moe. Vui lòng thử lại."),
            }
        });
    };

    let search_file_stored = StoredValue::new(search_file);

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
        search_file_stored.with_value(|f| f(file));
    };

    let on_paste_image = move |raw_ev: web_sys::Event| {
        use wasm_bindgen::JsCast;
        let Ok(ev) = raw_ev.dyn_into::<web_sys::ClipboardEvent>() else {
            return;
        };
        let Some(dt) = ev.clipboard_data() else {
            return;
        };
        let items = dt.items();
        for i in 0..items.length() {
            if let Some(item) = items.get(i) {
                if item.type_().starts_with("image/") {
                    if let Ok(Some(file)) = item.get_as_file() {
                        ev.prevent_default();
                        ctx.toast("info", "Đã nhận ảnh từ Clipboard (Ctrl+V)!");
                        search_file_stored.with_value(|f| f(file));
                        return;
                    }
                }
            }
        }
    };

    let on_url_submit = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let trimmed = image_url_input.get_untracked().trim().to_string();
        if trimmed.is_empty() {
            return;
        }
        query_preview.set(Some(trimmed.clone()));
        searching.set(true);
        results.set(Vec::new());
        spawn_local(async move {
            let api = format!(
                "https://api.trace.moe/search?anilistInfo&url={}",
                js_sys::encode_uri_component(&trimmed)
            );
            let resp = http_json_request(&api, "GET", None, None).await;
            searching.set(false);
            match resp {
                Ok((st, txt)) if st < 300 => {
                    let list = parse_trace_moe_hits(&txt);
                    if list.is_empty() {
                        ctx.toast("info", "Không tìm thấy cảnh phim khớp với URL ảnh này.");
                    } else {
                        ctx.toast("success", "Đã nhận diện khung hình Anime!");
                    }
                    results.set(list);
                }
                _ => ctx.toast("error", "Không thể tải hoặc nhận diện URL ảnh này."),
            }
        });
    };

    view! {
        <div
            on:paste=on_paste_image
            style="display:flex;flex-direction:column;gap:16px;"
        >
            {/* Upload / Paste / URL Bar */}
            <div class="wh-card" style="padding:18px;display:flex;flex-direction:column;gap:12px;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                    <div style="font-size:13px;color:var(--wh-text-secondary);">
                        "Tải ảnh lên, dán trực tiếp bằng "
                        <span class="wh-kbd">"Ctrl V"</span>
                        " hoặc nhập URL ảnh khung hình Anime:"
                    </div>
                    <label class="wh-btn wh-btn-primary wh-btn-sm" style="cursor:pointer;">
                        {move || if searching.get() {
                            view! { <><span class="wh-spinner" /><span>"Đang nhận diện..."</span></> }.into_any()
                        } else {
                            view! { <><Icon name="upload" size=13 /><span>"Chọn tệp ảnh Anime"</span></> }.into_any()
                        }}
                        <input
                            type="file"
                            accept="image/*"
                            style="display:none;"
                            on:change=on_file_pick
                        />
                    </label>
                </div>

                <form on:submit=on_url_submit style="display:flex;gap:8px;flex-wrap:wrap;">
                    <input
                        type="url"
                        class="wh-input wh-mono"
                        style="flex:1;min-width:min(100%, 185px);"
                        placeholder="Hoặc dán URL ảnh trực tiếp (https://.../frame.jpg)..."
                        prop:value=move || image_url_input.get()
                        on:input=move |ev| image_url_input.set(event_target_value(&ev))
                    />
                    <button
                        type="submit"
                        class="wh-btn"
                        disabled=move || searching.get()
                    >
                        <Icon name="search" size=14 />
                        <span>"Tìm bằng URL"</span>
                    </button>
                </form>

                <Show when=move || query_preview.get().is_some()>
                    <div class="wh-surface-inset" style="padding:10px;display:flex;align-items:center;gap:12px;">
                        <img
                            src=move || query_preview.get().unwrap_or_default()
                            alt="Ảnh đang truy vấn"
                            style="width:96px;height:56px;object-fit:cover;border-radius:8px;border:1px solid var(--wh-orange-border);"
                        />
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            "Khung hình truy vấn hiện tại"
                        </div>
                    </div>
                </Show>
            </div>

            {move || {
                let hits = results.get();
                if searching.get() {
                    view! {
                        <div class="wh-surface-inset" style="padding:36px;text-align:center;display:flex;align-items:center;justify-content:center;gap:10px;">
                            <span class="wh-spinner" />
                            <span style="font-weight:700;">"Đang đối chiếu cơ sở dữ liệu khung hình trace.moe & AniList..."</span>
                        </div>
                    }.into_any()
                } else if hits.is_empty() {
                    view! {
                        <div class="wh-surface-inset" style="padding:34px 20px;border-style:dashed;text-align:center;color:var(--wh-text-secondary);font-size:13px;">
                            "Chưa có kết quả hiển thị. Chọn tệp ảnh, nhấn Ctrl+V để dán ảnh chụp màn hình hoặc nhập URL ảnh để bắt đầu."
                        </div>
                    }.into_any()
                } else {
                    view! {
                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 260px), 1fr));gap:12px;">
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
                                            class="wh-card wh-stagger"
                                            style=format!(
                                                "--i:{};overflow:hidden;{}",
                                                idx,
                                                if idx == 0 { "border-color:var(--wh-orange);" } else { "" }
                                            )
                                        >
                                            {if !img_src.is_empty() {
                                                view! {
                                                    <img
                                                        src=img_src
                                                        alt=title_alt
                                                        loading="lazy"
                                                        style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block;"
                                                    />
                                                }.into_any()
                                            } else {
                                                view! { <span /> }.into_any()
                                            }}
                                            <div style="padding:14px 16px;display:flex;flex-direction:column;gap:8px;">
                                                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                                    <span class=if idx == 0 { "wh-badge wh-badge-solid-orange" } else { "wh-badge wh-badge-orange" }>
                                                        {sim_label}
                                                    </span>
                                                    <span class="wh-mono" style="font-size:11px;font-weight:700;color:var(--wh-text-secondary);">
                                                        {meta_label}
                                                    </span>
                                                </div>
                                                <div style="font-weight:800;font-size:14px;">{title_text}</div>
                                                <div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:4px;">
                                                    {if !h.video_url.is_empty() {
                                                        view! {
                                                            <a
                                                                href=h.video_url
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                class="wh-btn wh-btn-primary wh-btn-sm"
                                                                style="text-decoration:none;"
                                                            >
                                                                <Icon name="external-link" size=12 />
                                                                <span>"Xem trích đoạn"</span>
                                                            </a>
                                                        }.into_any()
                                                    } else {
                                                        view! { <span /> }.into_any()
                                                    }}
                                                    {if let Some(aid) = h.anilist_id {
                                                        view! {
                                                            <a
                                                                href=format!("https://anilist.co/anime/{}", aid)
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                class="wh-btn wh-btn-sm"
                                                                style="text-decoration:none;"
                                                            >
                                                                <span>"AniList"</span>
                                                                <Icon name="arrow-up-right" size=12 />
                                                            </a>
                                                        }.into_any()
                                                    } else {
                                                        view! { <span /> }.into_any()
                                                    }}
                                                </div>
                                            </div>
                                        </article>
                                    }
                                })
                                .collect_view()}
                        </div>
                    }.into_any()
                }
            }}
        </div>
    }
}
