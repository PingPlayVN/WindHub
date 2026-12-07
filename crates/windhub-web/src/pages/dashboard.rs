//! Executive Commercial Dashboard (`/`) — Swiss Grid layout, zero fake statistics.

use crate::{icons::Icon, state::AppContext};
use leptos::prelude::*;

struct ModuleTile {
    id: &'static str,
    title: &'static str,
    subtitle: &'static str,
    badge: &'static str,
    path: &'static str,
    icon: &'static str,
}

const CORE_MODULES: &[ModuleTile] = &[
    ModuleTile {
        id: "files",
        title: "Quản lý Tệp Đám Mây",
        subtitle: "Tổ chức thư mục, chia sẻ liên kết trực tiếp và xem trước tài liệu PDF, Word, Excel, PowerPoint.",
        badge: "CLOUD · PREVIEW",
        path: "/files",
        icon: "folder",
    },
    ModuleTile {
        id: "tools",
        title: "Trung tâm Công cụ WASM",
        subtitle: "Trình biên dịch Casio fx-580VN X, Image → ASCII/Braille Studio và luyện phản xạ từ vựng chủ động.",
        badge: "RUST · WASM",
        path: "/tools",
        icon: "terminal",
    },
    ModuleTile {
        id: "extensions",
        title: "Tiện ích & Tự động hóa",
        subtitle: "Locket Auto Streak đồng bộ Google Drive/Firestore, phân tích Facebook OSINT v4.1 và Anime Finder.",
        badge: "AUTOMATION",
        path: "/extensions",
        icon: "blocks",
    },
    ModuleTile {
        id: "p2p",
        title: "P2P Share (WebRTC)",
        subtitle: "Truyền tệp dung lượng lớn và tin nhắn trực tiếp giữa các thiết bị qua kênh dữ liệu ngang hàng.",
        badge: "WEBRTC · AXUM",
        path: "/p2p",
        icon: "radio",
    },
    ModuleTile {
        id: "entertainment",
        title: "Khu vực Giải trí",
        subtitle: "Sảnh trò chơi được bảo vệ nguyên bản: Tài Xỉu Dân Gian trực tuyến & Đấu trường WindTank Offline.",
        badge: "PROTECTED",
        path: "/entertainment",
        icon: "gamepad",
    },
    ModuleTile {
        id: "settings",
        title: "Cài đặt Hệ thống",
        subtitle: "Tùy biến giao diện Obsidian/Light, hiệu ứng kính mờ, cường độ chuyển động và phiên đăng nhập.",
        badge: "PREFERENCES",
        path: "/settings",
        icon: "settings",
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
        runtime: "Rust WASM · LocalStorage",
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

    view! {
        <div style="display:flex;flex-direction:column;gap:28px;">
            {/* 1. Editorial Workspace Header */}
            <section
                class="wh-card"
                style="padding:22px 24px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:18px;"
            >
                <div style="max-width:660px;display:flex;flex-direction:column;gap:8px;">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                        <span class="wh-badge wh-badge-orange">"WINDHUB WORKSPACE"</span>
                        <span class="wh-badge wh-badge-success">"LEPTOS · WEBASSEMBLY"</span>
                    </div>
                    <h1 style="margin:0;font-size:21px;font-weight:700;letter-spacing:-0.02em;color:var(--wh-text-primary);">
                        {move || {
                            let auth = ctx.auth.get();
                            if auth.signed_in && !auth.display_name.is_empty() {
                                format!("Không gian làm việc của {}", auth.display_name)
                            } else {
                                "Trung tâm điều hành & Hệ sinh thái công cụ WindHub".to_string()
                            }
                        }}
                    </h1>
                    <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;line-height:1.6;">
                        "Kiến trúc Rust + WebAssembly tốc độ cao tích hợp quản lý tệp đám mây, truyền dữ liệu ngang hàng WebRTC, bộ công cụ tính toán cục bộ và tự động hóa thời gian thực."
                    </p>
                </div>

                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    <button
                        type="button"
                        class="wh-btn wh-btn-primary"
                        on:click=move |_| ctx.navigate("/tools")
                    >
                        <Icon name="terminal" size=14 />
                        <span>"Mở Công cụ WASM"</span>
                    </button>
                    <button
                        type="button"
                        class="wh-btn"
                        on:click=move |_| ctx.navigate("/extensions")
                    >
                        <Icon name="blocks" size=14 />
                        <span>"Tiện ích mở rộng"</span>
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
            </section>

            {/* 2. Swiss Grid Ecosystem Matrix */}
            <section style="display:flex;flex-direction:column;gap:12px;">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <h2 style="margin:0;font-size:14px;font-weight:600;letter-spacing:-0.01em;color:var(--wh-text-primary);">
                        "Phân hệ chức năng"
                    </h2>
                    <span class="wh-mono" style="font-size:11px;color:var(--wh-text-muted);">
                        "6 PHÂN HỆ CHÍNH"
                    </span>
                </div>

                <div
                    class="wh-swiss-grid"
                    style="grid-template-columns:repeat(auto-fit, minmax(290px, 1fr));"
                >
                    {CORE_MODULES
                        .iter()
                        .map(|m| {
                            let path = m.path;
                            let title = m.title;
                            let subtitle = m.subtitle;
                            let badge = m.badge;
                            let icon = m.icon;
                            let is_ent = m.id == "entertainment";
                            view! {
                                <button
                                    type="button"
                                    class="wh-swiss-cell wh-card-interactive"
                                    on:click=move |_| ctx.navigate(path)
                                    style="text-align:left;border:none;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:14px;"
                                >
                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
                                        <span
                                            style="width:34px;height:34px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-elevated);border:1px solid var(--wh-border-default);display:inline-flex;align-items:center;justify-content:center;color:var(--wh-accent);"
                                        >
                                            <Icon name=icon size=16 />
                                        </span>
                                        <span class=if is_ent { "wh-badge wh-badge-orange" } else { "wh-badge" }>
                                            {badge}
                                        </span>
                                    </div>

                                    <div>
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                            <span style="font-size:14.5px;font-weight:600;color:var(--wh-text-primary);">
                                                {title}
                                            </span>
                                            <span style="color:var(--wh-text-muted);">
                                                <Icon name="arrow-up-right" size=14 />
                                            </span>
                                        </div>
                                        <p style="margin:6px 0 0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.55;">
                                            {subtitle}
                                        </p>
                                    </div>
                                </button>
                            }
                        })
                        .collect_view()}
                </div>
            </section>

            {/* 3. Two-Column Split: Featured & Favorite Tools + Recently Used Tools */}
            <section style="display:grid;grid-template-columns:repeat(auto-fit, minmax(310px, 1fr));gap:16px;">
                <div class="wh-card" style="padding:18px 20px;display:flex;flex-direction:column;gap:14px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                        <h2 style="margin:0;font-size:14px;font-weight:600;">"Truy cập trực tiếp công cụ"</h2>
                        <span class="wh-mono" style="font-size:11px;color:var(--wh-text-muted);">
                            "KHỞI CHẠY TỨC THÌ"
                        </span>
                    </div>

                    <div style="display:flex;flex-direction:column;gap:6px;">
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
                                        style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:var(--wh-radius-sm);border:1px solid var(--wh-border-subtle);background:var(--wh-bg-canvas);"
                                    >
                                        <button
                                            type="button"
                                            on:click=move |_| {
                                                ctx.record_tool_open(id, title, category, path);
                                                ctx.navigate(path);
                                            }
                                            style="flex:1;min-width:0;display:flex;align-items:center;gap:10px;background:none;border:none;color:inherit;text-align:left;cursor:pointer;padding:0;"
                                        >
                                            <span style="color:var(--wh-accent);display:inline-flex;flex-shrink:0;">
                                                <Icon name=icon size=15 />
                                            </span>
                                            <div style="min-width:0;">
                                                <div style="font-size:13px;font-weight:600;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                    {title}
                                                </div>
                                                <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-muted);">
                                                    {format!("{} · {}", category, runtime)}
                                                </div>
                                            </div>
                                        </button>

                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-ghost wh-btn-sm"
                                            on:click=move |_| ctx.toggle_favorite(id)
                                            title="Ghim yêu thích"
                                            aria-label="Ghim hoặc bỏ ghim công cụ yêu thích"
                                            style=move || {
                                                if ctx.favorites.get().iter().any(|x| x == id) {
                                                    "color:var(--wh-accent);padding:0 6px;"
                                                } else {
                                                    "color:var(--wh-text-muted);padding:0 6px;"
                                                }
                                            }
                                        >
                                            <Icon name="star" size=14 />
                                        </button>
                                    </div>
                                }
                            })
                            .collect_view()}
                    </div>
                </div>

                <div class="wh-card" style="padding:18px 20px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;">
                    <div style="display:flex;flex-direction:column;gap:12px;">
                        <div style="display:flex;align-items:center;justify-content:space-between;">
                            <h2 style="margin:0;font-size:14px;font-weight:600;">"Hoạt động gần đây trên thiết bị"</h2>
                            <Icon name="clock" size=14 class="text-muted" />
                        </div>

                        {move || {
                            let recents = ctx.recent_tools.get();
                            if recents.is_empty() {
                                view! {
                                    <div
                                        style="padding:24px 16px;border-radius:var(--wh-radius-sm);border:1px dashed var(--wh-border-default);text-align:center;color:var(--wh-text-muted);font-size:12.5px;"
                                    >
                                        "Chưa có lịch sử mở công cụ trong phiên này. Chọn một công cụ bất kỳ để lưu lối tắt nhanh tại đây."
                                    </div>
                                }
                                .into_any()
                            } else {
                                view! {
                                    <div style="display:flex;flex-direction:column;gap:6px;">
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
                                                        style="justify-content:space-between;border:1px solid var(--wh-border-subtle);background:var(--wh-bg-canvas);"
                                                        on:click=move |_| ctx.navigate(&path)
                                                    >
                                                        <span style="font-weight:600;color:var(--wh-text-primary);">
                                                            {title}
                                                        </span>
                                                        <span class="wh-badge">{cat}</span>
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

                    {/* Real Runtime Architecture Card */}
                    <div
                        style="padding:12px 14px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-subtle);display:flex;align-items:center;justify-content:space-between;gap:12px;"
                    >
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span style="color:var(--wh-accent);display:inline-flex;">
                                <Icon name="cpu" size=17 />
                            </span>
                            <div>
                                <div style="font-size:12px;font-weight:600;color:var(--wh-text-primary);">
                                    "Nhân tính toán Rust WebAssembly"
                                </div>
                                <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-muted);">
                                    "windhub-core · Zero-VDOM Leptos Signals"
                                </div>
                            </div>
                        </div>
                        <span class="wh-badge wh-badge-success">"ONLINE"</span>
                    </div>
                </div>
            </section>
        </div>
    }
}
