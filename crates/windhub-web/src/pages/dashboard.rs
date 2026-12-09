//! Playful Premium Commercial Dashboard (`/`) — Pure Black × Vibrant Orange #FF6A00 Bento Grid, zero fake statistics.

use crate::{bridge::set_theme_settings, icons::Icon, state::AppContext};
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
        path: "/extensions?open=locket-streak-auto",
        icon: "flame",
        span_class: "wh-bento-span-6",
        highlight: true,
    },
    BentoFeatureCard {
        id: "ImageArtStudio",
        title: "Image → ASCII & Braille Studio",
        subtitle: "Nhân đồ họa Rust WASM tốc độ gấp 6 lần JS: 9 chế độ Braille, Sobel Edge, Floyd-Steinberg Dither và xuất ảnh PNG sắc nét.",
        badge: "RUST WASM · 6X FASTER",
        path: "/tools?open=ImageArtStudio",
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
        path: "/extensions?open=locket-streak-auto",
        icon: "flame",
    },
    QuickToolShortcut {
        id: "Casio580Spell",
        title: "Casio fx-580VN X Spell",
        category: "Kỹ thuật",
        runtime: "Rust WASM · 0xEA30",
        path: "/tools?open=Casio580Spell",
        icon: "calculator",
    },
    QuickToolShortcut {
        id: "ImageArtStudio",
        title: "Image → ASCII Studio",
        category: "Đồ họa",
        runtime: "Rust WASM · 9 chế độ",
        path: "/tools?open=ImageArtStudio",
        icon: "image",
    },
    QuickToolShortcut {
        id: "VocabularyPractice",
        title: "Vocabulary Practice",
        category: "Ngôn ngữ",
        runtime: "Rust WASM · Active Recall",
        path: "/tools?open=VocabularyPractice",
        icon: "book",
    },
    QuickToolShortcut {
        id: "facebook-profile",
        title: "Facebook Analyzer v4.1",
        category: "OSINT",
        runtime: "Rust WASM · Zero-Cookie",
        path: "/extensions?open=facebook-profile",
        icon: "globe",
    },
    QuickToolShortcut {
        id: "anime-frame-finder",
        title: "Anime Frame Finder",
        category: "Thị giác AI",
        runtime: "trace.moe · AniList",
        path: "/extensions?open=anime-frame-finder",
        icon: "search",
    },
];

#[component]
pub fn DashboardPage() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let last_pinned = RwSignal::new(Option::<String>::None);

    let toggle_motion_quick = move |_| {
        let cur = ctx.theme.get_untracked();
        let next_motion = if cur.motion_level == "reduced" {
            "standard"
        } else {
            "reduced"
        };
        let snap = set_theme_settings(&cur.theme_mode, cur.liquid_glass, next_motion);
        ctx.theme.set(snap);
        let label = if next_motion == "standard" {
            "Đã bật chuyển động đàn hồi tiêu chuẩn!"
        } else {
            "Đã chuyển sang chế độ giảm chuyển động."
        };
        ctx.toast("info", label);
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:22px;">
            {/* 1. Top Bento Row: Hero Spotlight (Span 8) + Live WASM Control Pod (Span 4) */}
            <section class="wh-bento-grid">
                <div
                    class="wh-card wh-stagger wh-bento-span-8"
                    style="--i:0;padding:24px 26px;display:flex;flex-direction:column;justify-content:space-between;gap:20px;border-color:var(--wh-orange-border);position:relative;overflow:hidden;"
                >
                    <div style="display:flex;flex-direction:column;gap:11px;max-width:680px;">
                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                            <span class="wh-badge wh-badge-solid-orange">
                                <Icon name="zap" size=11 />
                                <span>"WINDHUB V2 · RUST WASM"</span>
                            </span>
                            <span class="wh-badge wh-badge-orange">"PURE BLACK × #FF6A00"</span>
                        </div>

                        <h1 style="margin:0;font-family:var(--wh-font-display);font-size:24px;font-weight:800;letter-spacing:-0.03em;line-height:1.22;color:var(--wh-text-primary);">
                            {move || {
                                let auth = ctx.auth.get();
                                if auth.signed_in && !auth.display_name.is_empty() {
                                    format!("Chào {}, sẵn sàng tăng tốc công việc hôm nay?", auth.display_name)
                                } else {
                                    "Hệ sinh thái Công cụ & Tự động hóa tốc độ WebAssembly".to_string()
                                }
                            }}
                        </h1>

                        <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;line-height:1.6;">
                            "Xử lý đồ họa ASCII/Braille, biên dịch mã máy Casio fx-580VN X, tự động giữ chuỗi Locket qua Google Drive và truyền tệp ngang hàng WebRTC với phản hồi tức thì."
                        </p>
                    </div>

                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
                        <button
                            type="button"
                            class="wh-btn wh-btn-primary"
                            on:click=move |_| ctx.navigate("/tools")
                        >
                            <Icon name="terminal" size=15 />
                            <span>"Khám phá Công cụ WASM"</span>
                        </button>
                        <button
                            type="button"
                            class="wh-btn"
                            on:click=move |_| ctx.navigate("/extensions")
                        >
                            <Icon name="flame" size=15 />
                            <span>"Mở Tiện ích Locket & OSINT"</span>
                        </button>
                        <button
                            type="button"
                            class="wh-btn"
                            on:click=move |_| ctx.cmd_open.set(true)
                        >
                            <Icon name="search" size=14 />
                            <span>"Bảng lệnh"</span>
                            <span class="wh-kbd">"Ctrl K"</span>
                        </button>
                    </div>
                </div>

                {/* Right Span-4 Pod: Real Runtime & Tactile Preferences */}
                <div
                    class="wh-card wh-stagger wh-bento-span-4"
                    style="--i:1;padding:22px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;"
                >
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span class="wh-icon-emblem" style="width:38px;height:38px;">
                                <Icon name="cpu" size=18 />
                            </span>
                            <div>
                                <div style="font-weight:800;font-size:13.5px;color:var(--wh-text-primary);">
                                    "Trạng thái Nhân Rust"
                                </div>
                                <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-secondary);">
                                    "Leptos 0.7 · Zero-VDOM"
                                </div>
                            </div>
                        </div>
                        <span class="wh-badge wh-badge-success">"ONLINE"</span>
                    </div>

                    <div style="display:flex;flex-direction:column;gap:8px;">
                        <div class="wh-surface-inset" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;">
                            <span style="font-size:12.5px;color:var(--wh-text-secondary);font-weight:600;">"Công cụ đã ghim"</span>
                            <span class="wh-mono" style="font-size:13px;font-weight:800;color:var(--wh-orange);">
                                {move || format!("{} mục", ctx.favorites.get().len())}
                            </span>
                        </div>

                        <div class="wh-surface-inset" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                            <div>
                                <div style="font-size:12.5px;font-weight:700;color:var(--wh-text-primary);">
                                    "Chuyển động đàn hồi"
                                </div>
                                <div style="font-size:11px;color:var(--wh-text-secondary);">
                                    "Phản hồi nút bấm & thẻ"
                                </div>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                class="wh-switch"
                                aria-label="Bật hoặc tắt chuyển động đàn hồi"
                                attr:aria-checked=move || if ctx.theme.get().motion_level != "reduced" { "true" } else { "false" }
                                attr:data-checked=move || if ctx.theme.get().motion_level != "reduced" { "true" } else { "false" }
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
                            <span>"Tùy chỉnh giao diện & tài khoản"</span>
                        </span>
                        <Icon name="chevron-right" size=14 />
                    </button>
                </div>
            </section>

            {/* 2. Differentiated Bento Showcase Grid (2 Flagships Span-6 + 3 Core Modules Span-4) */}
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
                                        if path.contains("?open=") {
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

            {/* 3. Bottom Bento Split: Quick Launch & Pinning (Span 7/6) + Recent Activity (Span 6) */}
            <section class="wh-bento-grid">
                <div
                    class="wh-card wh-stagger wh-bento-span-6"
                    style="--i:5;padding:20px 22px;display:flex;flex-direction:column;gap:14px;"
                >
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
                                <h2 style="margin:0;font-size:14.5px;font-weight:800;">"Hoạt động gần đây trên thiết bị"</h2>
                            </div>
                            <span class="wh-badge">"LOCAL HISTORY"</span>
                        </div>

                        {move || {
                            let recents = ctx.recent_tools.get();
                            if recents.is_empty() {
                                view! {
                                    <div
                                        class="wh-surface-inset"
                                        style="padding:28px 18px;border-style:dashed;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;"
                                    >
                                        <span class="wh-icon-emblem" style="width:38px;height:38px;">
                                            <Icon name="zap" size=17 />
                                        </span>
                                        <div style="font-size:13px;font-weight:700;color:var(--wh-text-primary);">
                                            "Chưa có công cụ nào vừa mở"
                                        </div>
                                        <div style="font-size:12px;color:var(--wh-text-secondary);max-width:340px;">
                                            "Nhấn vào một công cụ bất kỳ hoặc dùng Ctrl+K để lưu lịch sử truy cập tức thì ngay tại đây."
                                        </div>
                                    </div>
                                }
                                .into_any()
                            } else {
                                view! {
                                    <div style="display:flex;flex-direction:column;gap:7px;">
                                        {recents
                                            .into_iter()
                                            .take(5)
                                            .map(|r| {
                                                let path = r.path.clone();
                                                let title = r.title.clone();
                                                let cat = r.category.clone();
                                                view! {
                                                    <button
                                                        type="button"
                                                        class="wh-nav-item"
                                                        style="justify-content:space-between;border:1.5px solid var(--wh-border-subtle);background:var(--wh-elevated-black);"
                                                        on:click=move |_| ctx.navigate(&path)
                                                    >
                                                        <span style="font-weight:700;color:var(--wh-text-primary);">
                                                            {title}
                                                        </span>
                                                        <span class="wh-badge wh-badge-orange">{cat}</span>
                                                    </button>
                                                }
                                            })
                                            .collect_view()}
                                    </div>
                                }
                                .into_any()
                            }
                        }}
                    </div>

                    {/* Quick Casio & Vocabulary Direct Bar */}
                    <div
                        class="wh-surface-inset"
                        style="padding:13px 15px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;border-color:var(--wh-orange-border);"
                    >
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span style="color:var(--wh-orange);display:inline-flex;">
                                <Icon name="calculator" size=18 />
                            </span>
                            <div>
                                <div style="font-size:12.5px;font-weight:800;color:var(--wh-text-primary);">
                                    "Casio fx-580VN X & Luyện từ vựng"
                                </div>
                                <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-secondary);">
                                    "Chạy 100% cục bộ trong trình duyệt qua WebAssembly"
                                </div>
                            </div>
                        </div>
                        <button
                            type="button"
                            class="wh-btn wh-btn-primary wh-btn-sm"
                            on:click=move |_| {
                                ctx.record_tool_open("Casio580Spell", "Casio fx-580VN X Spell", "Kỹ thuật", "/tools?open=Casio580Spell");
                                ctx.navigate("/tools?open=Casio580Spell");
                            }
                        >
                            <span>"Mở Casio"</span>
                            <Icon name="arrow-up-right" size=13 />
                        </button>
                    </div>
                </div>
            </section>
        </div>
    }
}
