//! Playful Premium Commercial Dashboard (`/`) — Pure Black × Vibrant Orange #FF6A00 Bento Grid.
//! Restores real Cloud Firestore `windhub_files` KPIs, Recent Cloud Files stream (`/files?file=...`),
//! Time-of-day Vietnamese greeting, Quick Launch & Pinning, Local Recent Tools, and Official Channels!

use crate::{bridge::set_theme_settings, icons::Icon, shell::format_vn_number, state::AppContext};
use leptos::prelude::*;

struct BentoFeatureCard {
    id: &'static str,
    title: &'static str,
    subtitle: &'static str,
    badge: &'static str,
    path: &'static str,
    icon: &'static str,
    span_class: &'static str,
    highlight: bool,
}

const BENTO_FEATURES: &[BentoFeatureCard] = &[
    BentoFeatureCard {
        id: "locket-streak-auto",
        title: "Locket Auto Streak · Google Drive",
        subtitle: "Tự động lấy ảnh theo thứ tự từ thư mục Google Drive, lưu lịch hẹn Cloud Firestore và đóng dấu banner Tên hiển thị Locket mỗi ngày.",
        badge: "HOT · AUTOMATION",
        path: "/extensions?ext=locket-streak-auto",
        icon: "flame",
        span_class: "wh-bento-span-6",
        highlight: true,
    },
    BentoFeatureCard {
        id: "ImageArtStudio",
        title: "Image → ASCII & Braille Studio",
        subtitle: "Nhân đồ họa Rust WASM tốc độ gấp 6 lần JS: 9 chế độ Braille, Sobel Edge, Floyd-Steinberg Dither và xuất PNG/SVG/HTML.",
        badge: "RUST WASM · 6X FASTER",
        path: "/tools?toolId=ImageArtStudio",
        icon: "image",
        span_class: "wh-bento-span-6",
        highlight: true,
    },
    BentoFeatureCard {
        id: "files",
        title: "Quản lý Tệp Đám Mây",
        subtitle: "Tổ chức kho thư mục, chia sẻ liên kết nhanh và xem trước PDF, Word, Excel, PowerPoint trực tiếp.",
        badge: "CLOUD · PREVIEW",
        path: "/files",
        icon: "folder",
        span_class: "wh-bento-span-4",
        highlight: false,
    },
    BentoFeatureCard {
        id: "p2p",
        title: "P2P Share (WebRTC)",
        subtitle: "Truyền tệp dung lượng lớn và tin nhắn ngang hàng trực tiếp qua máy chủ tín hiệu Axum WebSocket.",
        badge: "WEBRTC · AXUM",
        path: "/p2p",
        icon: "radio",
        span_class: "wh-bento-span-4",
        highlight: false,
    },
    BentoFeatureCard {
        id: "entertainment",
        title: "Khu vực Giải trí",
        subtitle: "Sảnh trò chơi nguyên bản được bảo vệ 100%: Tài Xỉu Dân Gian trực tuyến & Đấu trường WindTank.",
        badge: "PROTECTED ZONE",
        path: "/entertainment",
        icon: "gamepad",
        span_class: "wh-bento-span-4",
        highlight: false,
    },
];

struct QuickToolShortcut {
    id: &'static str,
    title: &'static str,
    category: &'static str,
    runtime: &'static str,
    path: &'static str,
    icon: &'static str,
}

const FEATURED_SHORTCUTS: &[QuickToolShortcut] = &[
    QuickToolShortcut {
        id: "locket-streak-auto",
        title: "Locket Auto Streak",
        category: "Tự động hóa",
        runtime: "Firestore · Google Drive",
        path: "/extensions?ext=locket-streak-auto",
        icon: "flame",
    },
    QuickToolShortcut {
        id: "Casio580Spell",
        title: "Casio fx-580VN X Spell",
        category: "Kỹ thuật",
        runtime: "Rust WASM · 0xEA30 + Snake",
        path: "/tools?toolId=Casio580Spell",
        icon: "calculator",
    },
    QuickToolShortcut {
        id: "ImageArtStudio",
        title: "Image → ASCII Studio",
        category: "Đồ họa",
        runtime: "Rust WASM · PNG · SVG · HTML",
        path: "/tools?toolId=ImageArtStudio",
        icon: "image",
    },
    QuickToolShortcut {
        id: "VocabularyPractice",
        title: "Vocabulary Practice",
        category: "Ngôn ngữ",
        runtime: "Rust WASM · Active Recall",
        path: "/tools?toolId=VocabularyPractice",
        icon: "book",
    },
    QuickToolShortcut {
        id: "facebook-profile",
        title: "Facebook Analyzer v4.1",
        category: "OSINT",
        runtime: "Rust WASM · Zero-Cookie",
        path: "/extensions?ext=facebook-profile",
        icon: "globe",
    },
    QuickToolShortcut {
        id: "anime-frame-finder",
        title: "Anime Frame Finder",
        category: "Thị giác AI",
        runtime: "trace.moe · AniList · Ctrl+V",
        path: "/extensions?ext=anime-frame-finder",
        icon: "search",
    },
];

fn greeting_by_local_hour() -> (&'static str, String) {
    let now = js_sys::Date::new_0();
    let hour = now.get_hours();
    let greet = if (5..12).contains(&hour) {
        "Chào buổi sáng"
    } else if (12..18).contains(&hour) {
        "Chào buổi chiều"
    } else {
        "Chào buổi tối"
    };
    let hh = now.get_hours();
    let mm = now.get_minutes();
    let dd = now.get_date();
    let mo = now.get_month() + 1;
    let time_str = format!("{:02}/{:02} · {:02}:{:02}", dd, mo, hh, mm);
    (greet, time_str)
}

#[component]
pub fn DashboardPage() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let last_pinned = RwSignal::new(Option::<String>::None);
    let (greet_prefix, clock_badge) = greeting_by_local_hour();

    let toggle_motion_quick = move |_| {
        let cur = ctx.theme.get_untracked();
        let next_motion = if cur.motion_level == "reduced" {
            "full"
        } else {
            "reduced"
        };
        let snap = set_theme_settings(&cur.theme_mode, cur.liquid_glass, next_motion);
        ctx.theme.set(snap);
        let label = if next_motion == "full" {
            "Đã bật chuyển động đàn hồi đầy đủ!"
        } else {
            "Đã chuyển sang chế độ giảm chuyển động."
        };
        ctx.toast("info", label);
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:20px;">
            {/* 1. Top Bento Row: Hero Spotlight (Span 8) + Live WASM & Wallet Control Pod (Span 4) */}
            <section class="wh-bento-grid">
                <div
                    class="wh-card wh-stagger wh-bento-span-8"
                    style="--i:0;padding:24px 26px;display:flex;flex-direction:column;justify-content:space-between;gap:18px;border-color:var(--wh-orange-border);"
                >
                    <div style="display:flex;flex-direction:column;gap:10px;max-width:680px;">
                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                            <span class="wh-badge wh-badge-solid-orange">
                                <Icon name="zap" size=11 />
                                <span>"WINDHUB WORKSPACE"</span>
                            </span>
                            <span class="wh-badge">{clock_badge}</span>
                            <Show when=move || ctx.auth.get().is_admin>
                                <span class="wh-badge wh-badge-success">
                                    <Icon name="shield" size=11 />
                                    <span>"QUYỀN ADMIN"</span>
                                </span>
                            </Show>
                        </div>

                        <h1 style="margin:0;font-family:var(--wh-font-display);font-size:24px;font-weight:800;letter-spacing:-0.03em;line-height:1.22;color:var(--wh-text-primary);">
                            {move || {
                                let auth = ctx.auth.get();
                                if auth.signed_in && !auth.display_name.is_empty() {
                                    let short_name = auth
                                        .display_name
                                        .split_whitespace()
                                        .next_back()
                                        .unwrap_or(&auth.display_name);
                                    format!("{}, {}!", greet_prefix, short_name)
                                } else {
                                    format!("{}! Hệ sinh thái WindHub đã sẵn sàng.", greet_prefix)
                                }
                            }}
                        </h1>

                        <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;line-height:1.6;">
                            "Kho lưu trữ đám mây trực tuyến, truyền tệp ngang hàng P2P mã hóa DTLS, bộ công cụ tính toán Rust WebAssembly và tự động hóa giữ chuỗi Locket."
                        </p>
                    </div>

                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:9px;">
                        <button
                            type="button"
                            class="wh-btn wh-btn-primary"
                            on:click=move |_| ctx.navigate("/files")
                        >
                            <Icon name="folder" size=15 />
                            <span>"Mở Kho Tệp"</span>
                        </button>
                        <button
                            type="button"
                            class="wh-btn"
                            on:click=move |_| ctx.navigate("/p2p")
                        >
                            <Icon name="radio" size=15 />
                            <span>"P2P Share"</span>
                        </button>
                        <button
                            type="button"
                            class="wh-btn"
                            on:click=move |_| ctx.navigate("/tools")
                        >
                            <Icon name="terminal" size=15 />
                            <span>"Công cụ WASM"</span>
                        </button>
                        <button
                            type="button"
                            class="wh-btn"
                            on:click=move |_| ctx.cmd_open.set(true)
                        >
                            <Icon name="search" size=14 />
                            <span>"Tìm nhanh"</span>
                            <span class="wh-kbd">"Ctrl K"</span>
                        </button>
                    </div>
                </div>

                {/* Right Span-4 Pod: Real Runtime, Wallet Xu & Tactile Motion Switch */}
                <div
                    class="wh-card wh-stagger wh-bento-span-4"
                    style="--i:1;padding:22px;display:flex;flex-direction:column;justify-content:space-between;gap:13px;"
                >
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span class="wh-icon-emblem" style="width:38px;height:38px;">
                                <Icon name="cpu" size=18 />
                            </span>
                            <div>
                                <div style="font-weight:800;font-size:13.5px;color:var(--wh-text-primary);">
                                    "Trạng thái Hệ thống"
                                </div>
                                <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-secondary);">
                                    "Rust · Leptos WASM v0.7"
                                </div>
                            </div>
                        </div>
                        <span class="wh-badge wh-badge-success">"ONLINE"</span>
                    </div>

                    <div style="display:flex;flex-direction:column;gap:8px;">
                        {move || {
                            let auth = ctx.auth.get();
                            if auth.signed_in {
                                view! {
                                    <div class="wh-surface-inset" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;border-color:var(--wh-orange-border);">
                                        <span style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--wh-text-secondary);font-weight:700;">
                                            <span style="color:var(--wh-orange);display:inline-flex;"><Icon name="coins" size=14 /></span>
                                            <span>"Ví xu giải trí"</span>
                                        </span>
                                        <span class="wh-mono" style="font-size:13px;font-weight:800;color:var(--wh-orange);">
                                            {format!("{} xu", format_vn_number(auth.wallet_balance))}
                                        </span>
                                    </div>
                                }.into_any()
                            } else {
                                view! {
                                    <div class="wh-surface-inset" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;">
                                        <span style="font-size:12.5px;color:var(--wh-text-secondary);font-weight:600;">"Công cụ đã ghim"</span>
                                        <span class="wh-mono" style="font-size:13px;font-weight:800;color:var(--wh-orange);">
                                            {move || format!("{} mục", ctx.favorites.get().len())}
                                        </span>
                                    </div>
                                }.into_any()
                            }
                        }}

                        <div class="wh-surface-inset" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                            <div>
                                <div style="font-size:12.5px;font-weight:700;color:var(--wh-text-primary);">
                                    "Chuyển động đàn hồi"
                                </div>
                                <div style="font-size:11px;color:var(--wh-text-secondary);">
                                    "Phản hồi vật lý nút & thẻ"
                                </div>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                class=move || if ctx.theme.get().motion_level != "reduced" { "wh-switch is-checked" } else { "wh-switch" }
                                aria-label="Bật hoặc tắt chuyển động đàn hồi"
                                aria-checked=move || if ctx.theme.get().motion_level != "reduced" { "true" } else { "false" }
                                data-checked=move || if ctx.theme.get().motion_level != "reduced" { "true" } else { "false" }
                                on:click=toggle_motion_quick
                            >
                                <span class="wh-switch-thumb" />
                            </button>
                        </div>
                    </div>

                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        style="width:100%;justify-content:space-between;"
                        on:click=move |_| ctx.navigate("/settings")
                    >
                        <span style="display:inline-flex;align-items:center;gap:7px;">
                            <Icon name="sliders" size=13 />
                            <span>"Tùy chỉnh thiết bị P2P & PWA"</span>
                        </span>
                        <Icon name="chevron-right" size=14 />
                    </button>
                </div>
            </section>

            {/* 2. Real-Time Cloud Storage KPI Widgets (Synced from Firestore `windhub_files`, identical to original Home.jsx!) */}
            {move || {
                let stats = ctx.files_stats.get();
                let total_denom = stats.total.max(1);
                let widgets = [
                    ("total", "Tổng tài nguyên", format!("{} tệp định dạng khác", stats.raw), stats.total, "hard-drive"),
                    ("image", "Hình ảnh", "PNG, JPG, WEBP chất lượng cao".to_string(), stats.image, "image"),
                    ("document", "Tài liệu", "PDF, DOCX, XLSX, PPTX".to_string(), stats.document, "file-text"),
                    ("video", "Video & Media", "Phát trực tuyến tức thì".to_string(), stats.video, "video"),
                ];

                view! {
                    <section style="display:grid;grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));gap:12px;">
                        {widgets
                            .into_iter()
                            .enumerate()
                            .map(|(i, (id, title, sub, val, icon))| {
                                let ratio = if stats.total == 0 {
                                    0
                                } else if id == "total" {
                                    100
                                } else {
                                    ((val * 100) / total_denom).max(if val > 0 { 8 } else { 0 })
                                };
                                view! {
                                    <button
                                        type="button"
                                        class="wh-card wh-card-interactive wh-stagger"
                                        style=format!("--i:{};padding:16px 18px;text-align:left;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:12px;", i + 1)
                                        on:click=move |_| ctx.navigate("/files")
                                    >
                                        <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
                                            <span class="wh-icon-emblem" style="width:36px;height:36px;border-radius:11px;">
                                                <Icon name=icon size=17 />
                                            </span>
                                            <span class="wh-arrow-hint">
                                                <Icon name="arrow-up-right" size=15 />
                                            </span>
                                        </div>

                                        <div style="width:100%;">
                                            <div style="font-family:var(--wh-font-display);font-size:24px;font-weight:800;line-height:1.1;color:var(--wh-text-primary);">
                                                {if stats.loading { "...".to_string() } else { format_vn_number(val as i64) }}
                                            </div>
                                            <div style="font-size:13px;font-weight:700;color:var(--wh-text-primary);margin-top:3px;">
                                                {title}
                                            </div>
                                            <div style="font-size:11px;color:var(--wh-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                {sub}
                                            </div>
                                        </div>

                                        <div style="height:5px;width:100%;border-radius:999px;background:var(--wh-elevated-black);overflow:hidden;">
                                            <div
                                                style=format!("height:100%;width:{}%;background:var(--wh-orange);border-radius:999px;transition:width 420ms var(--wh-ease-out);", ratio)
                                            />
                                        </div>
                                    </button>
                                }
                            })
                            .collect_view()}
                    </section>
                }
            }}

            {/* 3. Differentiated Bento Showcase Grid (2 Flagships Span-6 + 3 Core Modules Span-4) */}
            <section style="display:flex;flex-direction:column;gap:12px;">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <div style="display:flex;align-items:center;gap:8px;">
                        <span style="color:var(--wh-orange);display:inline-flex;">
                            <Icon name="layers" size=16 />
                        </span>
                        <h2 style="margin:0;font-size:15px;font-weight:800;letter-spacing:-0.015em;color:var(--wh-text-primary);">
                            "Không gian & Tính năng trọng tâm"
                        </h2>
                    </div>
                    <span class="wh-mono" style="font-size:11px;font-weight:700;color:var(--wh-orange);">
                        "BENTO WORKSPACE"
                    </span>
                </div>

                <div class="wh-bento-grid">
                    {BENTO_FEATURES
                        .iter()
                        .enumerate()
                        .map(|(idx, card)| {
                            let id = card.id;
                            let title = card.title;
                            let subtitle = card.subtitle;
                            let badge = card.badge;
                            let path = card.path;
                            let icon = card.icon;
                            let span_cls = card.span_class;
                            let highlight = card.highlight;
                            let stagger_idx = idx + 2;

                            view! {
                                <button
                                    type="button"
                                    class=format!("wh-card wh-card-interactive wh-stagger {}", span_cls)
                                    style=format!(
                                        "--i:{};padding:20px 22px;text-align:left;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:16px;{}",
                                        stagger_idx,
                                        if highlight { "border-color:var(--wh-orange-border);" } else { "" }
                                    )
                                    on:click=move |_| {
                                        if path.contains('?') {
                                            ctx.record_tool_open(id, title, "Nổi bật", path);
                                        }
                                        ctx.navigate(path);
                                    }
                                >
                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;">
                                        <span class="wh-icon-emblem">
                                            <Icon name=icon size=19 />
                                        </span>
                                        <span class=if highlight { "wh-badge wh-badge-solid-orange" } else { "wh-badge wh-badge-orange" }>
                                            {badge}
                                        </span>
                                    </div>

                                    <div style="width:100%;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                            <span style="font-size:15.5px;font-weight:800;letter-spacing:-0.015em;color:var(--wh-text-primary);">
                                                {title}
                                            </span>
                                            <span class="wh-arrow-hint">
                                                <Icon name="arrow-up-right" size=17 />
                                            </span>
                                        </div>
                                        <p style="margin:7px 0 0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.58;">
                                            {subtitle}
                                        </p>
                                    </div>
                                </button>
                            }
                        })
                        .collect_view()}
                </div>
            </section>

            {/* 4. Bottom Bento Split: Quick Launch & Recent Tools (Span 7) + Live Recent Cloud Files & Official Channels (Span 5) */}
            <section class="wh-bento-grid">
                <div
                    class="wh-card wh-stagger wh-bento-span-6"
                    style="--i:5;padding:20px 22px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;"
                >
                    <div style="display:flex;flex-direction:column;gap:12px;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <div style="display:flex;align-items:center;gap:8px;">
                                <span style="color:var(--wh-orange);display:inline-flex;">
                                    <Icon name="sparkles" size=16 />
                                </span>
                                <h2 style="margin:0;font-size:14.5px;font-weight:800;">"Khởi chạy nhanh & Ghim yêu thích"</h2>
                            </div>
                            <span class="wh-mono" style="font-size:10.5px;font-weight:700;color:var(--wh-text-secondary);">
                                "6 CÔNG CỤ"
                            </span>
                        </div>

                        <div style="display:flex;flex-direction:column;gap:8px;">
                            {FEATURED_SHORTCUTS
                                .iter()
                                .map(|item| {
                                    let id = item.id;
                                    let title = item.title;
                                    let category = item.category;
                                    let runtime = item.runtime;
                                    let path = item.path;
                                    let icon = item.icon;
                                    view! {
                                        <div
                                            class="wh-surface-inset"
                                            style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;"
                                        >
                                            <button
                                                type="button"
                                                on:click=move |_| {
                                                    ctx.record_tool_open(id, title, category, path);
                                                    ctx.navigate(path);
                                                }
                                                style="flex:1;min-width:0;display:flex;align-items:center;gap:11px;background:none;border:none;color:inherit;text-align:left;cursor:pointer;padding:0;"
                                            >
                                                <span
                                                    style="width:32px;height:32px;border-radius:10px;background:var(--wh-orange-soft);border:1px solid var(--wh-orange-border);color:var(--wh-orange);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;"
                                                >
                                                    <Icon name=icon size=15 />
                                                </span>
                                                <div style="min-width:0;">
                                                    <div style="font-size:13px;font-weight:700;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                        {title}
                                                    </div>
                                                    <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-secondary);">
                                                        {format!("{} · {}", category, runtime)}
                                                    </div>
                                                </div>
                                            </button>

                                            <button
                                                type="button"
                                                class=move || {
                                                    let pinned = ctx.favorites.get().iter().any(|x| x == id);
                                                    let celebrate = last_pinned.get().as_deref() == Some(id);
                                                    match (pinned, celebrate) {
                                                        (true, true) => "wh-btn wh-btn-primary wh-btn-sm wh-celebrate",
                                                        (true, false) => "wh-btn wh-btn-primary wh-btn-sm",
                                                        (false, _) => "wh-btn wh-btn-ghost wh-btn-sm",
                                                    }
                                                }
                                                on:click=move |_| {
                                                    let was_fav = ctx.favorites.get_untracked().iter().any(|x| x == id);
                                                    ctx.toggle_favorite(id);
                                                    if !was_fav {
                                                        last_pinned.set(Some(id.to_string()));
                                                        ctx.toast("success", format!("Đã ghim {} vào mục yêu thích!", title));
                                                    } else {
                                                        last_pinned.set(None);
                                                    }
                                                }
                                                title="Ghim yêu thích"
                                                aria-label="Ghim hoặc bỏ ghim công cụ yêu thích"
                                                style="padding:0 9px;"
                                            >
                                                <Icon name="star" size=13 />
                                            </button>
                                        </div>
                                    }
                                })
                                .collect_view()}
                        </div>
                    </div>

                    {/* Official Channels (Restored from original Home.jsx) */}
                    <div style="border-top:1px solid var(--wh-border-subtle);padding-top:14px;display:flex;flex-direction:column;gap:8px;">
                        <div class="wh-mono" style="font-size:10px;font-weight:800;color:var(--wh-orange);letter-spacing:0.08em;">
                            "ECOSYSTEM // KÊNH CHÍNH THỨC"
                        </div>
                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(190px, 1fr));gap:8px;">
                            <a
                                href="https://github.com/PingPlayVN"
                                target="_blank"
                                rel="noreferrer"
                                class="wh-btn wh-btn-sm"
                                style="justify-content:space-between;text-decoration:none;"
                            >
                                <span>"Trịnh Gia Phong (GitHub)"</span>
                                <Icon name="arrow-up-right" size=13 />
                            </a>
                            <a
                                href="https://www.youtube.com/@PingPlayVN"
                                target="_blank"
                                rel="noreferrer"
                                class="wh-btn wh-btn-sm"
                                style="justify-content:space-between;text-decoration:none;"
                            >
                                <span>"YouTube PingPlayVN"</span>
                                <Icon name="arrow-up-right" size=13 />
                            </a>
                        </div>
                    </div>
                </div>

                {/* Right Column: Live Recent Cloud Files + Local Tool History */}
                <div
                    class="wh-card wh-stagger wh-bento-span-6"
                    style="--i:6;padding:20px 22px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;"
                >
                    <div style="display:flex;flex-direction:column;gap:12px;">
                        <div style="display:flex;align-items:center;justify-content:space-between;">
                            <div style="display:flex;align-items:center;gap:8px;">
                                <span style="color:var(--wh-orange);display:inline-flex;">
                                    <Icon name="clock" size=16 />
                                </span>
                                <h2 style="margin:0;font-size:14.5px;font-weight:800;">"Tệp tin mới cập nhật trên Đám mây"</h2>
                            </div>
                            <span class="wh-badge wh-badge-orange">"FIRESTORE LIVE"</span>
                        </div>

                        {move || {
                            let fstats = ctx.files_stats.get();
                            if fstats.loading {
                                view! {
                                    <div class="wh-surface-inset" style="padding:24px;text-align:center;color:var(--wh-text-secondary);display:flex;align-items:center;justify-content:center;gap:8px;">
                                        <span class="wh-spinner" />
                                        <span>"Đang đồng bộ danh sách tệp mới..."</span>
                                    </div>
                                }.into_any()
                            } else if fstats.recent_files.is_empty() {
                                view! {
                                    <div class="wh-surface-inset" style="padding:22px 16px;border-style:dashed;text-align:center;color:var(--wh-text-secondary);font-size:12.5px;">
                                        "Chưa có tệp tin mới. Các tệp tải lên hoặc dán liên kết trong Quản lý Tệp sẽ hiển thị tại đây."
                                    </div>
                                }.into_any()
                            } else {
                                view! {
                                    <div style="display:flex;flex-direction:column;gap:7px;">
                                        {fstats
                                            .recent_files
                                            .into_iter()
                                            .take(5)
                                            .map(|f| {
                                                let target_url = format!("/files?file={}", js_sys::encode_uri_component(&f.id));
                                                let icon_name = match f.file_type.as_str() {
                                                    "image" => "image",
                                                    "video" => "video",
                                                    _ => "file-text",
                                                };
                                                view! {
                                                    <button
                                                        type="button"
                                                        class="wh-nav-item"
                                                        style="justify-content:space-between;border:1.5px solid var(--wh-border-subtle);background:var(--wh-elevated-black);padding:8px 12px;"
                                                        on:click=move |_| ctx.navigate(&target_url)
                                                    >
                                                        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                                                            {if !f.thumbnail_url.is_empty() {
                                                                view! {
                                                                    <img
                                                                        src=f.thumbnail_url
                                                                        alt=""
                                                                        loading="lazy"
                                                                        style="width:32px;height:32px;border-radius:8px;object-fit:cover;flex-shrink:0;"
                                                                    />
                                                                }.into_any()
                                                            } else {
                                                                view! {
                                                                    <span style="width:32px;height:32px;border-radius:8px;background:var(--wh-orange-soft);color:var(--wh-orange);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                                                                        <Icon name=icon_name size=15 />
                                                                    </span>
                                                                }.into_any()
                                                            }}
                                                            <div style="min-width:0;text-align:left;">
                                                                <div style="font-size:13px;font-weight:700;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                                    {f.name}
                                                                </div>
                                                                <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-secondary);">
                                                                    {f.created_at}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <Icon name="chevron-right" size=14 />
                                                    </button>
                                                }
                                            })
                                            .collect_view()}
                                    </div>
                                }.into_any()
                            }
                        }}
                    </div>

                    {/* Recently Opened Tools Strip */}
                    {move || {
                        let recents = ctx.recent_tools.get();
                        if recents.is_empty() {
                            view! {
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    style="width:100%;justify-content:center;"
                                    on:click=move |_| ctx.navigate("/files")
                                >
                                    <span>"Xem toàn bộ kho tài nguyên đám mây"</span>
                                    <Icon name="arrow-up-right" size=13 />
                                </button>
                            }.into_any()
                        } else {
                            view! {
                                <div style="border-top:1px solid var(--wh-border-subtle);padding-top:12px;display:flex;flex-direction:column;gap:7px;">
                                    <div style="display:flex;align-items:center;justify-content:space-between;">
                                        <span class="wh-mono" style="font-size:10.5px;font-weight:800;color:var(--wh-text-secondary);">"VỪA MỞ GẦN ĐÂY"</span>
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-ghost wh-btn-sm"
                                            style="min-height:24px;padding:0 6px;font-size:11px;"
                                            on:click=move |_| ctx.clear_recent_tools()
                                        >
                                            <Icon name="trash" size=11 />
                                            <span>"Xóa lịch sử"</span>
                                        </button>
                                    </div>
                                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                        {recents
                                            .into_iter()
                                            .take(4)
                                            .map(|r| {
                                                let p = r.path.clone();
                                                view! {
                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-sm"
                                                        on:click=move |_| ctx.navigate(&p)
                                                    >
                                                        <span>{r.title}</span>
                                                        <Icon name="arrow-up-right" size=12 />
                                                    </button>
                                                }
                                            })
                                            .collect_view()}
                                    </div>
                                </div>
                            }.into_any()
                        }
                    }}
                </div>
            </section>
        </div>
    }
}
