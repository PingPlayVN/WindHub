//! WindHub V2 Playful Premium Application Shell (Desktop Sidebar, Mobile Slide Drawer, Header,
//! Command Palette, User Profile & Wallet Modal, Admin Shortcuts, PWA Install, Share Modal, Studio Floating Window, Toasts, Isolated Island Host).

use crate::{
    bridge::{
        copy_to_clipboard, fetch_web_push_state, mount_legacy_route, open_new_tab,
        prompt_pwa_install, set_theme_settings, share_or_copy_url, sign_in_google, sign_out_user,
        subscribe_web_push, toggle_eruda_console, unmount_isolated_react_route,
        WebPushStateSnapshot,
    },
    icons::Icon,
    state::{build_global_command_catalog, AppContext},
};
use leptos::{prelude::*, task::spawn_local};
use wasm_bindgen::JsCast;
use windhub_core::search::rank_commands;

struct NavEntry {
    path: &'static str,
    label: &'static str,
    short_label: &'static str,
    icon: &'static str,
    section: &'static str,
}

const PRIMARY_NAV: &[NavEntry] = &[
    NavEntry {
        path: "/",
        label: "Tổng quan",
        short_label: "Tổng quan",
        icon: "grid",
        section: "workspace",
    },
    NavEntry {
        path: "/files",
        label: "Quản lý Tệp",
        short_label: "Tệp tin",
        icon: "folder",
        section: "workspace",
    },
    NavEntry {
        path: "/tools",
        label: "Công cụ",
        short_label: "Công cụ",
        icon: "terminal",
        section: "workspace",
    },
    NavEntry {
        path: "/extensions",
        label: "Tiện ích mở rộng",
        short_label: "Tiện ích",
        icon: "blocks",
        section: "workspace",
    },
    NavEntry {
        path: "/p2p",
        label: "P2P Share",
        short_label: "P2P",
        icon: "radio",
        section: "workspace",
    },
    NavEntry {
        path: "/entertainment",
        label: "Giải trí",
        short_label: "Giải trí",
        icon: "gamepad",
        section: "ecosystem",
    },
];

const ADMIN_SHORTCUTS: &[(&str, &str)] = &[
    ("Chọn tất cả tệp", "Ctrl + A"),
    ("Sao chép mục chọn", "Ctrl + C"),
    ("Cắt / Di chuyển", "Ctrl + X"),
    ("Dán vào thư mục", "Ctrl + V"),
    ("Đổi tên nhanh", "F2"),
    ("Mở tìm kiếm toàn cục", "Ctrl + K"),
    ("Xóa tài nguyên", "Delete"),
];

pub fn format_vn_number(val: i64) -> String {
    let neg = val < 0;
    let s = val.unsigned_abs().to_string();
    let mut out = String::new();
    for (idx, ch) in s.chars().rev().enumerate() {
        if idx > 0 && idx % 3 == 0 {
            out.push('.');
        }
        out.push(ch);
    }
    let formatted: String = out.chars().rev().collect();
    if neg {
        format!("-{}", formatted)
    } else {
        formatted
    }
}

pub fn is_route_active(nav_path: &str, current: &str) -> bool {
    if nav_path == "/" {
        current == "/"
    } else {
        current == nav_path || current.starts_with(&format!("{}/", nav_path))
    }
}

pub fn route_breadcrumb(current: &str) -> (&'static str, &'static str) {
    if current == "/" {
        ("Không gian làm việc", "Tổng quan")
    } else if current.starts_with("/files") {
        ("Không gian làm việc", "Quản lý Tệp")
    } else if current.starts_with("/tools") {
        ("Công cụ & Tiện ích", "Công cụ")
    } else if current.starts_with("/extensions") {
        ("Công cụ & Tiện ích", "Tiện ích mở rộng")
    } else if current.starts_with("/p2p") {
        ("Chia sẻ trực tiếp", "P2P Share")
    } else if current.starts_with("/entertainment") {
        ("Giải trí", "Sảnh trò chơi")
    } else if current.starts_with("/settings") {
        ("Hệ thống", "Cài đặt")
    } else if current.starts_with("/admin") {
        ("Hệ thống Quản trị", "Quản trị Admin & Console")
    } else {
        ("Không gian làm việc", "Tổng quan")
    }
}

/// Authentic WindHub Brand Logo (`WindHubLogo.jsx` parity: `/windhub-192.png` dark / `/hamster.png` light + `Wind[hub]` pill wordmark)
#[component]
pub fn WindHubBrandLogo(#[prop(into)] collapsed: Signal<bool>) -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    view! {
        <span style="display:inline-flex;align-items:center;gap:10px;min-width:0;">
            <span class="wh-logo-emblem">
                <img
                    src=move || {
                        if ctx.theme.get().resolved_theme == "light" {
                            "/hamster.png"
                        } else {
                            "/windhub-192.png"
                        }
                    }
                    alt="WindHub"
                />
            </span>
            <Show when=move || !collapsed.get()>
                <span class="wh-logo-wordmark">
                    <span>"Wind"</span>
                    <span class="wh-logo-hub-pill">"hub"</span>
                </span>
            </Show>
        </span>
    }
}

#[component]
pub fn DesktopSidebar() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    view! {
        <aside
            class="wh-sidebar"
            data-collapsed=move || if ctx.sidebar_collapsed.get() { "true" } else { "false" }
            aria-label="Điều hướng chính WindHub"
        >
            <div class="wh-sidebar-brand">
                <button
                    type="button"
                    class="wh-brand-btn"
                    on:click=move |_| ctx.navigate("/")
                    title="Trang chủ WindHub"
                    aria-label="Trang chủ WindHub"
                >
                    <WindHubBrandLogo collapsed=ctx.sidebar_collapsed />
                </button>

                <Show when=move || !ctx.sidebar_collapsed.get()>
                    <button
                        type="button"
                        class="wh-btn wh-btn-ghost wh-btn-sm"
                        on:click=move |_| ctx.toggle_sidebar()
                        title="Thu gọn thanh bên"
                        aria-label="Thu gọn thanh bên"
                        style="padding:0 7px;flex-shrink:0;"
                    >
                        <Icon name="panel-left-close" size=16 />
                    </button>
                </Show>
            </div>

            <nav class="wh-sidebar-nav">
                <div>
                    <Show when=move || !ctx.sidebar_collapsed.get()>
                        <div class="wh-nav-section-label">"Không gian làm việc"</div>
                    </Show>
                    <div class="wh-nav-list">
                        {PRIMARY_NAV
                            .iter()
                            .filter(|n| n.section == "workspace")
                            .map(|item| {
                                let path = item.path;
                                let label = item.label;
                                let icon = item.icon;
                                view! {
                                    <button
                                        type="button"
                                        class="wh-nav-item"
                                        data-active=move || {
                                            if is_route_active(path, &ctx.path.get()) { "true" } else { "false" }
                                        }
                                        on:click=move |_| ctx.navigate(path)
                                        title=label
                                    >
                                        <span class="wh-nav-icon">
                                            <Icon name=icon size=17 />
                                        </span>
                                        <Show when=move || !ctx.sidebar_collapsed.get()>
                                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                {label}
                                            </span>
                                        </Show>
                                    </button>
                                }
                            })
                            .collect_view()}
                    </div>
                </div>

                <div>
                    <Show when=move || !ctx.sidebar_collapsed.get()>
                        <div class="wh-nav-section-label">"Trải nghiệm"</div>
                    </Show>
                    <div class="wh-nav-list">
                        {PRIMARY_NAV
                            .iter()
                            .filter(|n| n.section == "ecosystem")
                            .map(|item| {
                                let path = item.path;
                                let label = item.label;
                                let icon = item.icon;
                                view! {
                                    <button
                                        type="button"
                                        class="wh-nav-item"
                                        data-active=move || {
                                            if is_route_active(path, &ctx.path.get()) { "true" } else { "false" }
                                        }
                                        on:click=move |_| ctx.navigate(path)
                                        title=label
                                    >
                                        <span class="wh-nav-icon">
                                            <Icon name=icon size=17 />
                                        </span>
                                        <Show when=move || !ctx.sidebar_collapsed.get()>
                                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                {label}
                                            </span>
                                        </Show>
                                    </button>
                                }
                            })
                            .collect_view()}
                    </div>
                </div>
            </nav>

            <div class="wh-sidebar-footer">
                <Show when=move || ctx.sidebar_collapsed.get()>
                    <button
                        type="button"
                        class="wh-nav-item"
                        on:click=move |_| ctx.toggle_sidebar()
                        title="Mở rộng thanh bên"
                        aria-label="Mở rộng thanh bên"
                    >
                        <span class="wh-nav-icon" style="color:var(--wh-orange);">
                            <Icon name="panel-left-open" size=17 />
                        </span>
                    </button>
                </Show>

                <Show when=move || ctx.auth.get().is_admin>
                    <button
                        type="button"
                        class="wh-nav-item"
                        data-active=move || {
                            if is_route_active("/admin", &ctx.path.get()) { "true" } else { "false" }
                        }
                        on:click=move |_| ctx.navigate("/admin")
                        title="Quản trị Admin & Web Console"
                    >
                        <span class="wh-nav-icon" style="color:var(--wh-orange);">
                            <Icon name="shield" size=17 />
                        </span>
                        <Show when=move || !ctx.sidebar_collapsed.get()>
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                <span>"Quản trị Admin"</span>
                                <span class="wh-badge wh-badge-solid-orange" style="padding:1px 5px;font-size:9px;">"ROOT"</span>
                            </span>
                        </Show>
                    </button>
                </Show>

                <button
                    type="button"
                    class="wh-nav-item"
                    data-active=move || {
                        if is_route_active("/settings", &ctx.path.get()) { "true" } else { "false" }
                    }
                    on:click=move |_| ctx.navigate("/settings")
                    title="Cài đặt hệ thống"
                >
                    <span class="wh-nav-icon">
                        <Icon name="settings" size=17 />
                    </span>
                    <Show when=move || !ctx.sidebar_collapsed.get()>
                        <span>"Cài đặt hệ thống"</span>
                    </Show>
                </button>

                <Show when=move || !ctx.sidebar_collapsed.get()>
                    <div class="wh-runtime-pill">
                        <span style="display:inline-flex;align-items:center;gap:7px;">
                            <span class="wh-pulse-dot" />
                            <span style="font-weight:700;color:var(--wh-text-primary);">"WindHub"</span>
                        </span>
                        <span class="wh-mono" style="font-weight:800;color:var(--wh-orange);">"v2.0"</span>
                    </div>
                </Show>
            </div>
        </aside>
    }
}

/// Mobile Slide-Over OS Drawer (restores full mobile navigation + Settings access!)
#[component]
pub fn MobileSlideDrawer() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    view! {
        <Show when=move || ctx.mobile_drawer_open.get()>
            <div
                class="wh-mobile-drawer-overlay"
                role="dialog"
                aria-modal="true"
                aria-label="Menu điều hướng di động"
            >
                <div
                    class="wh-overlay-backdrop"
                    on:click=move |ev| {
                        ev.stop_propagation();
                        ctx.mobile_drawer_open.set(false);
                    }
                />
                <aside class="wh-mobile-drawer">
                    <div class="wh-sidebar-brand">
                        <button
                            type="button"
                            class="wh-brand-btn"
                            on:click=move |ev| {
                                ev.stop_propagation();
                                ctx.navigate("/");
                            }
                        >
                            <WindHubBrandLogo collapsed=Signal::derive(|| false) />
                        </button>

                        <button
                            type="button"
                            class="wh-btn wh-btn-ghost wh-btn-sm"
                            on:click=move |ev| {
                                ev.stop_propagation();
                                ctx.mobile_drawer_open.set(false);
                            }
                            aria-label="Đóng menu di động"
                        >
                            <Icon name="x" size=16 />
                        </button>
                    </div>

                    <nav class="wh-sidebar-nav">
                        <div class="wh-nav-list">
                            {PRIMARY_NAV
                                .iter()
                                .map(|item| {
                                    let path = item.path;
                                    let label = item.label;
                                    let icon = item.icon;
                                    view! {
                                        <button
                                            type="button"
                                            class="wh-nav-item"
                                            data-active=move || {
                                                if is_route_active(path, &ctx.path.get()) { "true" } else { "false" }
                                            }
                                            on:click=move |ev| {
                                                ev.stop_propagation();
                                                ctx.navigate(path);
                                            }
                                        >
                                            <span class="wh-nav-icon">
                                                <Icon name=icon size=17 />
                                            </span>
                                            <span>{label}</span>
                                        </button>
                                    }
                                })
                                .collect_view()}
                        </div>
                    </nav>

                    <div class="wh-sidebar-footer">
                        <Show when=move || ctx.auth.get().is_admin>
                            <button
                                type="button"
                                class="wh-nav-item"
                                data-active=move || {
                                    if is_route_active("/admin", &ctx.path.get()) { "true" } else { "false" }
                                }
                                on:click=move |ev| {
                                    ev.stop_propagation();
                                    ctx.navigate("/admin");
                                }
                            >
                                <span class="wh-nav-icon" style="color:var(--wh-orange);">
                                    <Icon name="shield" size=17 />
                                </span>
                                <span style="display:inline-flex;align-items:center;gap:7px;">
                                    <span>"Quản trị Admin & Console"</span>
                                    <span class="wh-badge wh-badge-solid-orange" style="padding:1px 6px;font-size:9.5px;">"ADMIN"</span>
                                </span>
                            </button>
                        </Show>

                        <button
                            type="button"
                            class="wh-nav-item"
                            data-active=move || {
                                if is_route_active("/settings", &ctx.path.get()) { "true" } else { "false" }
                            }
                            on:click=move |ev| {
                                ev.stop_propagation();
                                ctx.navigate("/settings");
                            }
                        >
                            <span class="wh-nav-icon">
                                <Icon name="settings" size=17 />
                            </span>
                            <span>"Cài đặt & Giao diện"</span>
                        </button>

                        <button
                            type="button"
                            class="wh-nav-item"
                            on:click=move |ev| {
                                ev.stop_propagation();
                                ctx.mobile_drawer_open.set(false);
                                ctx.profile_modal_open.set(true);
                            }
                        >
                            <span class="wh-nav-icon">
                                <Icon name="user" size=17 />
                            </span>
                            <span>"Hồ sơ & Ví Giải trí"</span>
                        </button>
                    </div>
                </aside>
            </div>
        </Show>
    }
}

#[component]
pub fn TopCommandBar() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    let on_login_click = move |_| {
        spawn_local(async move {
            match sign_in_google().await {
                Ok(snap) => {
                    let is_adm = snap.is_admin;
                    let name = if snap.display_name.is_empty() {
                        snap.email.clone()
                    } else {
                        snap.display_name.clone()
                    };
                    ctx.auth.set(snap);
                    if is_adm {
                        ctx.toast("success", format!("Xin chào Admin {}! Đã kích hoạt quyền quản trị.", name));
                    } else {
                        ctx.toast("success", format!("Đăng nhập thành công! Chào mừng {}", name));
                    }
                }
                Err(e) => ctx.toast("error", format!("Đăng nhập thất bại: {}", e)),
            }
        });
    };

    let on_install_click = move |_| {
        let pwa = ctx.pwa_state.get_untracked();
        if pwa.can_install {
            spawn_local(async move {
                let res = prompt_pwa_install().await;
                if res == "accepted" {
                    ctx.toast("success", "Đã cài đặt ứng dụng WindHub!");
                }
            });
        } else {
            ctx.install_help_open.set(true);
        }
    };

    view! {
        <header class="wh-topbar">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                <button
                    type="button"
                    class="wh-btn wh-btn-sm wh-mobile-menu-btn"
                    style="padding:0;width:34px;min-height:34px;flex-shrink:0;"
                    on:click=move |_| ctx.mobile_drawer_open.set(true)
                    aria-label="Mở menu điều hướng"
                    title="Menu điều hướng"
                >
                    <Icon name="menu" size=16 />
                </button>

                <button
                    type="button"
                    class="wh-brand-btn wh-mobile-menu-btn"
                    style="padding:0;flex-shrink:0;"
                    on:click=move |_| ctx.navigate("/")
                    aria-label="Trang chủ WindHub"
                >
                    <span class="wh-logo-emblem" style="width:30px;height:30px;border-radius:9px;">
                        <img
                            src=move || {
                                if ctx.theme.get().resolved_theme == "light" {
                                    "/hamster.png"
                                } else {
                                    "/windhub-192.png"
                                }
                            }
                            alt="WindHub"
                        />
                    </span>
                </button>

                {move || {
                    let (group, current) = route_breadcrumb(&ctx.path.get());
                    view! {
                        <nav aria-label="Breadcrumb" style="display:flex;align-items:center;gap:7px;min-width:0;font-size:13px;overflow:hidden;">
                            <span class="wh-hide-mobile" style="color:var(--wh-text-secondary);white-space:nowrap;font-weight:500;">{group}</span>
                            <span class="wh-hide-mobile" style="color:var(--wh-orange);font-weight:800;">"/"</span>
                            <span style="font-weight:800;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                {current}
                            </span>
                        </nav>
                    }
                }}
            </div>

            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <button
                    type="button"
                    class="wh-btn wh-search-trigger"
                    on:click=move |_| ctx.cmd_open.set(true)
                    aria-label="Mở bảng tìm kiếm lệnh nhanh (Ctrl+K)"
                >
                    <span style="display:inline-flex;align-items:center;gap:8px;">
                        <span style="color:var(--wh-orange);display:inline-flex;">
                            <Icon name="search" size=15 />
                        </span>
                        <span class="wh-search-trigger-text">"Tìm công cụ, lệnh..."</span>
                    </span>
                    <span class="wh-kbd">"Ctrl K"</span>
                </button>

                <Show when=move || !ctx.pwa_state.get().is_installed>
                    <button
                        type="button"
                        class="wh-btn wh-btn-sm wh-topbar-pwa"
                        on:click=on_install_click
                        title="Cài đặt ứng dụng WindHub (PWA)"
                        aria-label="Cài đặt ứng dụng WindHub"
                        style="padding:0 10px;"
                    >
                        <span style="color:var(--wh-orange);display:inline-flex;">
                            <Icon name="download" size=14 />
                        </span>
                        <span class="wh-hide-mobile">"Cài app"</span>
                    </button>
                </Show>

                <button
                    type="button"
                    class="wh-btn wh-btn-sm"
                    on:click=move |_| ctx.toggle_theme()
                    title="Chuyển chế độ Đen Tuyền / Sáng"
                    aria-label="Chuyển chế độ Đen Tuyền hoặc Sáng"
                    style="padding:0;width:34px;min-height:34px;"
                >
                    {move || {
                        if ctx.theme.get().resolved_theme == "dark" {
                            view! {
                                <span class="wh-celebrate" style="color:var(--wh-orange);display:inline-flex;">
                                    <Icon name="sun" size=15 />
                                </span>
                            }.into_any()
                        } else {
                            view! {
                                <span class="wh-celebrate" style="color:var(--wh-orange);display:inline-flex;">
                                    <Icon name="moon" size=15 />
                                </span>
                            }.into_any()
                        }
                    }}
                </button>

                {move || {
                    let auth = ctx.auth.get();
                    if auth.signed_in {
                        let name = if auth.display_name.is_empty() {
                            auth.email.split('@').next().unwrap_or("Tài khoản").to_string()
                        } else {
                            auth.display_name.clone()
                        };
                        let photo = auth.photo_url.clone();
                        let initial = name.chars().next().unwrap_or('W').to_uppercase().to_string();
                        view! {
                            <button
                                type="button"
                                class="wh-btn wh-btn-sm"
                                on:click=move |_| ctx.profile_modal_open.set(true)
                                title="Mở Hồ sơ, Ví xu & Bảng điều khiển hệ thống"
                                style="padding:0 11px 0 6px;gap:7px;"
                            >
                                {if !photo.is_empty() {
                                    view! {
                                        <img
                                            src=photo
                                            alt=""
                                            referrerpolicy="no-referrer"
                                            style="width:24px;height:24px;border-radius:8px;object-fit:cover;border:1px solid var(--wh-orange-border);"
                                        />
                                    }.into_any()
                                } else {
                                    view! {
                                        <span
                                            style="width:24px;height:24px;border-radius:8px;background:var(--wh-orange);color:var(--wh-text-on-orange);font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;"
                                        >
                                            {initial}
                                        </span>
                                    }.into_any()
                                }}
                                <Show when=move || auth.is_admin>
                                    <span class="wh-badge wh-badge-solid-orange wh-hide-mobile" style="padding:1px 6px;font-size:9.5px;">"ADMIN"</span>
                                </Show>
                                <span class="wh-hide-mobile" style="max-width:110px;overflow:hidden;text-overflow:ellipsis;">
                                    {name}
                                </span>
                                <Icon name="chevron-down" size=13 />
                            </button>
                        }
                        .into_any()
                    } else {
                        view! {
                            <div style="display:flex;align-items:center;gap:6px;">
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-primary wh-btn-sm"
                                    on:click=on_login_click
                                >
                                    <Icon name="log-in" size=14 />
                                    <span>"Đăng nhập"</span>
                                </button>
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    style="padding:0 9px;"
                                    on:click=move |_| ctx.profile_modal_open.set(true)
                                    title="Bảng điều khiển giao diện & hệ thống"
                                    aria-label="Bảng điều khiển hệ thống"
                                >
                                    <Icon name="sliders" size=14 />
                                </button>
                            </div>
                        }
                        .into_any()
                    }
                }}
            </div>
        </header>
    }
}

#[component]
pub fn MobileBottomDock() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    let active_idx = move || {
        let current = ctx.path.get();
        PRIMARY_NAV
            .iter()
            .position(|item| is_route_active(item.path, &current))
    };

    let pill_style = move || {
        if let Some(idx) = active_idx() {
            let progress = ctx.swipe_progress.get();
            let dragging = ctx.swipe_dragging.get();
            let max_idx = (PRIMARY_NAV.len().saturating_sub(1)) as f64;
            let pos = (idx as f64 + progress).clamp(-0.22, max_idx + 0.22);
            let transition = if dragging {
                "none"
            } else {
                "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease"
            };
            format!(
                "opacity:1;transform:translate3d({:.4}%,0,0);transition:{};",
                pos * 100.0,
                transition
            )
        } else {
            "opacity:0;transform:translate3d(0,0,0);".to_string()
        }
    };

    view! {
        <nav class="wh-mobile-dock" aria-label="Điều hướng di động">
            <div class="wh-mobile-dock-pill" style=pill_style aria-hidden="true">
                <span class="wh-mobile-dock-pill-inner" />
            </div>
            {PRIMARY_NAV
                .iter()
                .map(|item| {
                    let path = item.path;
                    let short = item.short_label;
                    let icon = item.icon;
                    view! {
                        <button
                            type="button"
                            class="wh-mobile-dock-btn"
                            data-active=move || {
                                if is_route_active(path, &ctx.path.get()) { "true" } else { "false" }
                            }
                            on:click=move |_| ctx.navigate(path)
                        >
                            <Icon name=icon size=18 />
                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;">
                                {short}
                            </span>
                        </button>
                    }
                })
                .collect_view()}
        </nav>
    }
}

/// Restores `UserProfileModal.jsx` + `TopBar` Avatar Dropdown:
/// Identity, Avatar, Admin badge, Entertainment Wallet Xu balance, Copy UID,
/// Quick Theme / Subtle Glass / 3-Level Motion switcher, Admin Shortcuts, Eruda DevTools, and Logout/Login!
#[component]
pub fn UserProfileControlModal() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let copied_uid = RwSignal::new(false);

    view! {
        <Show when=move || ctx.profile_modal_open.get()>
            <div
                class="wh-overlay"
                role="dialog"
                aria-modal="true"
                aria-label="Hồ sơ và Bảng điều khiển hệ thống"
            >
                <div
                    class="wh-overlay-backdrop"
                    on:click=move |ev| {
                        ev.stop_propagation();
                        ctx.profile_modal_open.set(false);
                    }
                />
                <div
                    class="wh-dialog wh-dialog-sm"
                    style="max-width:500px;"
                >
                    <div style="display:flex;align-items:center;justify-content:space-between;padding:15px 18px;border-bottom:1px solid var(--wh-border-default);background:var(--wh-deep-black);">
                        <div>
                            <div class="wh-mono" style="font-size:10px;font-weight:800;color:var(--wh-orange);letter-spacing:0.08em;">
                                "WINDOS CONTROL CENTER"
                            </div>
                            <h3 style="margin:2px 0 0;font-size:16px;font-weight:800;">"Hồ sơ & Trạng thái hệ thống"</h3>
                        </div>
                        <button
                            type="button"
                            class="wh-btn wh-btn-ghost wh-btn-sm"
                            on:click=move |ev| {
                                ev.stop_propagation();
                                ctx.profile_modal_open.set(false);
                            }
                            aria-label="Đóng"
                        >
                            <Icon name="x" size=15 />
                        </button>
                    </div>

                    <div style="padding:18px;display:flex;flex-direction:column;gap:14px;">
                        {/* Identity Header */}
                        {move || {
                            let auth = ctx.auth.get();
                            let name = if auth.signed_in && !auth.display_name.is_empty() {
                                auth.display_name.clone()
                            } else if auth.signed_in && !auth.email.is_empty() {
                                auth.email.clone()
                            } else {
                                "Khách truy cập".to_string()
                            };
                            let email_txt = if auth.signed_in && !auth.email.is_empty() {
                                auth.email.clone()
                            } else {
                                "Chưa kết nối tài khoản Google".to_string()
                            };
                            let uid = auth.uid.clone();
                            let balance = auth.wallet_balance;

                            view! {
                                <div style="display:flex;flex-direction:column;gap:10px;">
                                    <div class="wh-surface-inset" style="padding:13px 15px;display:flex;align-items:center;gap:12px;">
                                        {if !auth.photo_url.is_empty() {
                                            view! {
                                                <img
                                                    src=auth.photo_url.clone()
                                                    alt=""
                                                    referrerpolicy="no-referrer"
                                                    style="width:48px;height:48px;border-radius:14px;object-fit:cover;border:1.5px solid var(--wh-orange);"
                                                />
                                            }.into_any()
                                        } else {
                                            view! {
                                                <span class="wh-brand-mark" style="width:48px;height:48px;font-size:18px;border-radius:14px;">
                                                    {name.chars().next().unwrap_or('W').to_uppercase().to_string()}
                                                </span>
                                            }.into_any()
                                        }}

                                        <div style="min-width:0;flex:1;">
                                            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
                                                <span style="font-weight:800;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                    {name}
                                                </span>
                                                {if auth.is_admin {
                                                    view! { <span class="wh-badge wh-badge-solid-orange">"ADMIN"</span> }.into_any()
                                                } else if auth.signed_in {
                                                    view! { <span class="wh-badge wh-badge-success">"THÀNH VIÊN"</span> }.into_any()
                                                } else {
                                                    view! { <span class="wh-badge">"KHÁCH"</span> }.into_any()
                                                }}
                                            </div>
                                            <div class="wh-mono" style="font-size:11.5px;color:var(--wh-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                {email_txt}
                                            </div>
                                        </div>
                                    </div>

                                    {if auth.signed_in {
                                        let uid_for_copy = uid.clone();
                                        view! {
                                            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 175px), 1fr));gap:10px;">
                                                <div class="wh-surface-inset" style="padding:11px 13px;display:flex;align-items:center;gap:10px;border-color:var(--wh-orange-border);">
                                                    <span style="color:var(--wh-orange);display:inline-flex;">
                                                        <Icon name="coins" size=18 />
                                                    </span>
                                                    <div>
                                                        <div class="wh-mono" style="font-size:10px;font-weight:700;color:var(--wh-text-secondary);">"VÍ XU GIẢI TRÍ"</div>
                                                        <div class="wh-mono" style="font-size:14px;font-weight:800;color:var(--wh-orange);">
                                                            {format!("{} xu", format_vn_number(balance))}
                                                        </div>
                                                    </div>
                                                </div>

                                                {if !uid.is_empty() {
                                                    view! {
                                                        <div class="wh-surface-inset" style="padding:11px 13px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                                            <div style="min-width:0;">
                                                                <div class="wh-mono" style="font-size:10px;font-weight:700;color:var(--wh-text-secondary);">"MÃ ĐỊNH DANH UID"</div>
                                                                <div class="wh-mono" style="font-size:11.5px;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                                    {uid}
                                                                </div>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                class=move || if copied_uid.get() { "wh-btn wh-btn-primary wh-btn-sm wh-celebrate" } else { "wh-btn wh-btn-sm" }
                                                                style="padding:0 8px;"
                                                                on:click=move |_| {
                                                                    copy_to_clipboard(&uid_for_copy);
                                                                    copied_uid.set(true);
                                                                    ctx.toast("success", "Đã sao chép UID!");
                                                                }
                                                            >
                                                                <Icon name=Signal::derive(move || if copied_uid.get() { "check" } else { "copy" }) size=12 />
                                                            </button>
                                                        </div>
                                                    }.into_any()
                                                } else {
                                                    view! { <span /> }.into_any()
                                                }}
                                            </div>
                                        }.into_any()
                                    } else {
                                        view! { <span /> }.into_any()
                                    }}
                                </div>
                            }
                        }}

                        {/* Quick Appearance Block */}
                        <div class="wh-surface-inset" style="padding:13px 15px;display:flex;flex-direction:column;gap:12px;">
                            <div style="display:flex;align-items:center;justify-content:space-between;">
                                <span class="wh-mono" style="font-size:10.5px;font-weight:800;color:var(--wh-text-secondary);">"GIAO DIỆN & CHUYỂN ĐỘNG"</span>
                                <div class="wh-tabs">
                                    {[("dark", "Đen"), ("light", "Sáng"), ("system", "Auto")]
                                        .into_iter()
                                        .map(|(m, lbl)| {
                                            view! {
                                                <button
                                                    type="button"
                                                    class="wh-tab"
                                                    style="min-height:27px;padding:0 10px;font-size:11.5px;"
                                                    data-active=move || if ctx.theme.get().theme_mode == m { "true" } else { "false" }
                                                    on:click=move |_| {
                                                        let cur = ctx.theme.get_untracked();
                                                        ctx.theme.set(set_theme_settings(m, cur.liquid_glass, &cur.motion_level, cur.mobile_swipe));
                                                    }
                                                >
                                                    {lbl}
                                                </button>
                                            }
                                        })
                                        .collect_view()}
                                </div>
                            </div>

                            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                <span style="font-size:12.5px;font-weight:700;">"Kính mờ thanh tiêu đề (Subtle Glass)"</span>
                                <button
                                    type="button"
                                    role="switch"
                                    class=move || if ctx.theme.get().liquid_glass { "wh-switch is-checked" } else { "wh-switch" }
                                    aria-label="Subtle Glass"
                                    aria-checked=move || if ctx.theme.get().liquid_glass { "true" } else { "false" }
                                    data-checked=move || if ctx.theme.get().liquid_glass { "true" } else { "false" }
                                    on:click=move |_| {
                                        let cur = ctx.theme.get_untracked();
                                        ctx.theme.set(set_theme_settings(&cur.theme_mode, !cur.liquid_glass, &cur.motion_level, cur.mobile_swipe));
                                    }
                                >
                                    <span class="wh-switch-thumb" />
                                </button>
                            </div>

                            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                <span style="font-size:12.5px;font-weight:700;">"Vuốt chuyển tab (Mobile)"</span>
                                <button
                                    type="button"
                                    role="switch"
                                    class=move || if ctx.theme.get().mobile_swipe { "wh-switch is-checked" } else { "wh-switch" }
                                    aria-label="Vuốt chuyển tab Mobile"
                                    aria-checked=move || if ctx.theme.get().mobile_swipe { "true" } else { "false" }
                                    data-checked=move || if ctx.theme.get().mobile_swipe { "true" } else { "false" }
                                    on:click=move |_| {
                                        let cur = ctx.theme.get_untracked();
                                        ctx.theme.set(set_theme_settings(&cur.theme_mode, cur.liquid_glass, &cur.motion_level, !cur.mobile_swipe));
                                    }
                                >
                                    <span class="wh-switch-thumb" />
                                </button>
                            </div>

                            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                <span style="font-size:12.5px;font-weight:700;">"Chuyển động"</span>
                                <div class="wh-tabs">
                                    {[("full", "Đầy đủ"), ("subtle", "Tinh giản"), ("reduced", "Tối giản")]
                                        .into_iter()
                                        .map(|(lvl, lbl)| {
                                            view! {
                                                <button
                                                    type="button"
                                                    class="wh-tab"
                                                    style="min-height:26px;padding:0 9px;font-size:11px;"
                                                    data-active=move || if ctx.theme.get().motion_level == lvl { "true" } else { "false" }
                                                    on:click=move |_| {
                                                        let cur = ctx.theme.get_untracked();
                                                        ctx.theme.set(set_theme_settings(&cur.theme_mode, cur.liquid_glass, lvl, cur.mobile_swipe));
                                                    }
                                                >
                                                    {lbl}
                                                </button>
                                            }
                                        })
                                        .collect_view()}
                                </div>
                            </div>
                        </div>

                        {/* Quick System & Admin Actions */}
                        <div style="display:flex;flex-direction:column;gap:7px;">
                            <button
                                type="button"
                                class="wh-btn"
                                style="width:100%;justify-content:space-between;"
                                on:click=move |ev| {
                                    ev.stop_propagation();
                                    ctx.navigate("/settings");
                                }
                            >
                                <span style="display:inline-flex;align-items:center;gap:8px;">
                                    <Icon name="settings" size=15 />
                                    <span>"Mở Cài đặt hệ thống, Thiết bị P2P & PWA"</span>
                                </span>
                                <Icon name="chevron-right" size=14 />
                            </button>

                            <Show when=move || ctx.auth.get().is_admin>
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-primary"
                                    style="width:100%;justify-content:space-between;"
                                    on:click=move |ev| {
                                        ev.stop_propagation();
                                        ctx.profile_modal_open.set(false);
                                        ctx.navigate("/admin");
                                    }
                                >
                                    <span style="display:inline-flex;align-items:center;gap:8px;">
                                        <Icon name="shield" size=15 />
                                        <span>"Trung tâm Quản trị Admin & Web Console"</span>
                                    </span>
                                    <Icon name="arrow-up-right" size=14 />
                                </button>
                                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-sm"
                                        on:click=move |ev| {
                                            ev.stop_propagation();
                                            ctx.profile_modal_open.set(false);
                                            ctx.shortcuts_modal_open.set(true);
                                        }
                                    >
                                        <Icon name="help" size=14 />
                                        <span>"Phím tắt Quản trị"</span>
                                    </button>
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-sm"
                                        on:click=move |ev| {
                                            ev.stop_propagation();
                                            let state = toggle_eruda_console();
                                            ctx.profile_modal_open.set(false);
                                            match state.as_str() {
                                                "on" => ctx.toast("success", "Đã bật Eruda DevTools!"),
                                                "off" => ctx.toast("info", "Đã tắt Eruda DevTools."),
                                                _ => ctx.toast("info", "Đang tải Eruda Console..."),
                                            }
                                        }
                                    >
                                        <Icon name="terminal" size=14 />
                                        <span>"Eruda Console"</span>
                                    </button>
                                </div>
                            </Show>
                        </div>

                        {/* Auth Footer */}
                        <div style="border-top:1px solid var(--wh-border-subtle);padding-top:12px;">
                            {move || {
                                if ctx.auth.get().signed_in {
                                    view! {
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-danger"
                                            style="width:100%;"
                                            on:click=move |_| {
                                                spawn_local(async move {
                                                    if let Ok(snap) = sign_out_user().await {
                                                        ctx.auth.set(snap);
                                                        ctx.profile_modal_open.set(false);
                                                        ctx.toast("info", "Đã đăng xuất tài khoản khỏi hệ thống.");
                                                    }
                                                });
                                            }
                                        >
                                            <Icon name="log-out" size=14 />
                                            <span>"Đăng xuất tài khoản"</span>
                                        </button>
                                    }.into_any()
                                } else {
                                    view! {
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-primary"
                                            style="width:100%;"
                                            on:click=move |_| {
                                                spawn_local(async move {
                                                    match sign_in_google().await {
                                                        Ok(snap) => {
                                                            ctx.auth.set(snap);
                                                            ctx.profile_modal_open.set(false);
                                                            ctx.toast("success", "Đăng nhập Google thành công!");
                                                        }
                                                        Err(e) => ctx.toast("error", e),
                                                    }
                                                });
                                            }
                                        >
                                            <Icon name="log-in" size=14 />
                                            <span>"Đăng nhập bằng Google"</span>
                                        </button>
                                    }.into_any()
                                }
                            }}
                        </div>
                    </div>
                </div>
            </div>
        </Show>
    }
}

/// Restores Admin Keyboard Shortcuts Modal from original `TopBar.jsx`
#[component]
pub fn AdminShortcutsModal() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    view! {
        <Show when=move || ctx.shortcuts_modal_open.get()>
            <div
                class="wh-overlay"
                role="dialog"
                aria-modal="true"
                aria-label="Phím tắt hệ thống và Quản lý tệp"
            >
                <div
                    class="wh-overlay-backdrop"
                    on:click=move |ev| {
                        ev.stop_propagation();
                        ctx.shortcuts_modal_open.set(false);
                    }
                />
                <div class="wh-dialog wh-dialog-sm">
                    <div style="display:flex;align-items:center;justify-content:space-between;padding:15px 18px;border-bottom:1px solid var(--wh-border-default);background:var(--wh-deep-black);">
                        <div>
                            <div class="wh-mono" style="font-size:10px;font-weight:800;color:var(--wh-orange);">"WINDOS SHORTCUTS"</div>
                            <h3 style="margin:2px 0 0;font-size:16px;font-weight:800;">"Phím tắt hệ thống & Quản lý tệp"</h3>
                        </div>
                        <button
                            type="button"
                            class="wh-btn wh-btn-ghost wh-btn-sm"
                            on:click=move |ev| {
                                ev.stop_propagation();
                                ctx.shortcuts_modal_open.set(false);
                            }
                        >
                            <Icon name="x" size=15 />
                        </button>
                    </div>

                    <div style="padding:18px;display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 220px), 1fr));gap:10px;">
                        {ADMIN_SHORTCUTS
                            .iter()
                            .map(|(action, keys)| {
                                let is_del = *keys == "Delete";
                                view! {
                                    <div
                                        class="wh-surface-inset"
                                        style=format!(
                                            "padding:11px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;{}",
                                            if is_del { "border-color:var(--wh-danger);color:var(--wh-danger);" } else { "" }
                                        )
                                    >
                                        <span style="font-size:13px;font-weight:700;">{*action}</span>
                                        <span class="wh-kbd">{*keys}</span>
                                    </div>
                                }
                            })
                            .collect_view()}
                    </div>
                </div>
            </div>
        </Show>
    }
}

/// Restores PWA Manual Install Help Modal from original `TopBar.jsx`
#[component]
pub fn PwaInstallHelpModal() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    view! {
        <Show when=move || ctx.install_help_open.get()>
            <div
                class="wh-overlay"
                role="dialog"
                aria-modal="true"
                aria-label="Cài đặt WindHub vào thiết bị"
            >
                <div
                    class="wh-overlay-backdrop"
                    on:click=move |ev| {
                        ev.stop_propagation();
                        ctx.install_help_open.set(false);
                    }
                />
                <div
                    class="wh-dialog wh-dialog-sm"
                    style="max-width:440px;"
                >
                    <div style="padding:18px;display:flex;flex-direction:column;gap:14px;">
                        <div style="display:flex;align-items:center;justify-content:space-between;">
                            <span class="wh-badge wh-badge-solid-orange">"PWA · OFFLINE READY"</span>
                            <button
                                type="button"
                                class="wh-btn wh-btn-ghost wh-btn-sm"
                                on:click=move |ev| {
                                    ev.stop_propagation();
                                    ctx.install_help_open.set(false);
                                }
                            >
                                <Icon name="x" size=15 />
                            </button>
                        </div>
                        <h3 style="margin:0;font-size:17px;font-weight:800;">"Cài đặt WindHub vào thiết bị"</h3>
                        <p style="margin:0;font-size:13.5px;line-height:1.6;color:var(--wh-text-secondary);">
                            "Trình duyệt hiện tại chưa hiển thị hộp thoại cài tự động. Hãy mở menu trình duyệt và chọn "
                            <strong style="color:var(--wh-text-primary);">"Cài đặt ứng dụng"</strong>
                            " hoặc "
                            <strong style="color:var(--wh-text-primary);">"Thêm vào màn hình chính"</strong>
                            " để mở WindHub toàn màn hình như ứng dụng độc lập."
                        </p>
                        <button
                            type="button"
                            class="wh-btn wh-btn-primary"
                            on:click=move |ev| {
                                ev.stop_propagation();
                                ctx.install_help_open.set(false);
                            }
                        >
                            "Đã hiểu"
                        </button>
                    </div>
                </div>
            </div>
        </Show>
    }
}

/// Restores `ToolShareDialog` for sharing direct links to any Tool or Extension (`?toolId=` / `?ext=`)
#[component]
pub fn ShareToolModal() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let copied = RwSignal::new(false);

    view! {
        <Show when=move || ctx.share_modal.get().is_some()>
            <div
                class="wh-overlay"
                role="dialog"
                aria-modal="true"
                aria-label="Chia sẻ liên kết trực tiếp"
            >
                <div
                    class="wh-overlay-backdrop"
                    on:click=move |ev| {
                        ev.stop_propagation();
                        copied.set(false);
                        ctx.share_modal.set(None);
                    }
                />
                {move || {
                    let Some(payload) = ctx.share_modal.get() else {
                        return view! { <span /> }.into_any();
                    };
                    let url_copy = payload.url.clone();
                    let url_native = payload.url.clone();
                    let url_tab = payload.url.clone();
                    let title_native = payload.title.clone();

                    view! {
                        <div
                            class="wh-dialog wh-dialog-sm"
                            style="max-width:480px;"
                        >
                            <div style="display:flex;align-items:center;justify-content:space-between;padding:15px 18px;border-bottom:1px solid var(--wh-border-default);background:var(--wh-deep-black);">
                                <div>
                                    <div class="wh-mono" style="font-size:10px;font-weight:800;color:var(--wh-orange);">"CHIA SẺ LIÊN KẾT TRỰC TIẾP"</div>
                                    <h3 style="margin:2px 0 0;font-size:16px;font-weight:800;">{payload.title}</h3>
                                </div>
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-ghost wh-btn-sm"
                                    on:click=move |ev| {
                                        ev.stop_propagation();
                                        copied.set(false);
                                        ctx.share_modal.set(None);
                                    }
                                >
                                    <Icon name="x" size=15 />
                                </button>
                            </div>

                            <div style="padding:18px;display:flex;flex-direction:column;gap:14px;">
                                {(!payload.subtitle.is_empty()).then(|| {
                                    let sub = payload.subtitle.clone();
                                    view! {
                                        <p style="margin:0;font-size:13px;color:var(--wh-text-secondary);line-height:1.55;">
                                            {sub}
                                        </p>
                                    }
                                })}

                                <div style="display:flex;gap:8px;">
                                    <input
                                        type="text"
                                        readonly=true
                                        class="wh-input wh-mono"
                                        style="font-size:12px;"
                                        prop:value=payload.url
                                    />
                                    <button
                                        type="button"
                                        class=move || if copied.get() { "wh-btn wh-btn-primary wh-btn-sm wh-celebrate" } else { "wh-btn wh-btn-sm" }
                                        on:click=move |_| {
                                            copy_to_clipboard(&url_copy);
                                            copied.set(true);
                                            ctx.toast("success", "Đã sao chép liên kết truy cập nhanh!");
                                        }
                                    >
                                        {move || if copied.get() {
                                            view! { <Icon name="check" size=13 /> }.into_any()
                                        } else {
                                            view! { <Icon name="copy" size=13 /> }.into_any()
                                        }}
                                        <span>{move || if copied.get() { "Đã chép" } else { "Sao chép" }}</span>
                                    </button>
                                </div>

                                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-primary"
                                        on:click=move |_| {
                                            let t = title_native.clone();
                                            let u = url_native.clone();
                                            spawn_local(async move {
                                                let mode = share_or_copy_url(&t, &format!("Mở {} trên WindHub", t), &u).await;
                                                if mode == "copied" {
                                                    copied.set(true);
                                                    ctx.toast("success", "Đã sao chép liên kết!");
                                                }
                                            });
                                        }
                                    >
                                        <Icon name="share" size=14 />
                                        <span>"Chia sẻ ngay"</span>
                                    </button>

                                    <button
                                        type="button"
                                        class="wh-btn"
                                        on:click=move |_| open_new_tab(&url_tab)
                                    >
                                        <Icon name="external-link" size=14 />
                                        <span>"Mở thẻ mới"</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    }
                    .into_any()
                }}
            </div>
        </Show>
    }
}

/// Clean Inline Tool & Extension Workspace Bar (No Floating Window — Full-Page Integration!)
#[derive(Clone, PartialEq)]
pub struct InlineSiblingItem {
    pub id: &'static str,
    pub title: &'static str,
    pub icon: &'static str,
}

#[component]
pub fn InlineWorkspaceHeader(
    #[prop(into)] item_id: String,
    #[prop(into)] title: String,
    #[prop(into)] category_label: String,
    #[prop(into)] badge: String,
    #[prop(into)] icon: &'static str,
    #[prop(into)] back_label: &'static str,
    #[prop(into)] share_url: String,
    #[prop(into)] share_subtitle: String,
    siblings: Vec<InlineSiblingItem>,
    on_select_sibling: Callback<&'static str>,
    on_back: Callback<()>,
) -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let title_for_share = title.clone();

    view! {
        <header class="wh-inline-workspace-bar">
            <div style="display:flex;align-items:center;gap:11px;min-width:0;flex-wrap:wrap;">
                <button
                    type="button"
                    class="wh-btn wh-btn-sm"
                    on:click=move |ev| {
                        ev.stop_propagation();
                        on_back.run(());
                    }
                >
                    <Icon name="arrow-left" size=14 />
                    <span>{back_label}</span>
                </button>

                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                    <span class="wh-icon-emblem" style="width:36px;height:36px;border-radius:11px;">
                        <Icon name=icon size=17 />
                    </span>
                    <div style="min-width:0;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <span class="wh-mono" style="font-size:10px;font-weight:800;color:var(--wh-orange);text-transform:uppercase;letter-spacing:0.06em;">
                                {category_label}
                            </span>
                            {(!badge.is_empty()).then(|| {
                                let b = badge.clone();
                                view! {
                                    <span class="wh-badge wh-badge-orange wh-hide-mobile" style="padding:1px 7px;font-size:9.5px;">
                                        {b}
                                    </span>
                                }
                            })}
                        </div>
                        <h1 style="margin:1px 0 0;font-size:16.5px;font-weight:800;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                            {title}
                        </h1>
                    </div>
                </div>
            </div>

            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;max-width:100%;">
                {if siblings.len() > 1 {
                    let cur_id = item_id.clone();
                    view! {
                        <nav class="wh-inline-siblings" aria-label="Chuyển nhanh">
                            {siblings
                                .into_iter()
                                .map(|sib| {
                                    let is_cur = sib.id == cur_id;
                                    let target_id = sib.id;
                                    view! {
                                        <button
                                            type="button"
                                            class="wh-tab"
                                            style="min-height:29px;padding:0 11px;font-size:11.5px;white-space:nowrap;"
                                            data-active=if is_cur { "true" } else { "false" }
                                            on:click=move |ev| {
                                                ev.stop_propagation();
                                                if !is_cur {
                                                    on_select_sibling.run(target_id);
                                                }
                                            }
                                        >
                                            <Icon name=sib.icon size=13 />
                                            <span>{sib.title}</span>
                                        </button>
                                    }
                                })
                                .collect_view()}
                        </nav>
                    }
                    .into_any()
                } else {
                    view! { <span /> }.into_any()
                }}

                <button
                    type="button"
                    class="wh-btn wh-btn-sm"
                    title="Chia sẻ liên kết trực tiếp"
                    on:click=move |ev| {
                        ev.stop_propagation();
                        ctx.open_share(
                            title_for_share.clone(),
                            share_subtitle.clone(),
                            share_url.clone(),
                        );
                    }
                >
                    <Icon name="share" size=13 />
                    <span>"Chia sẻ"</span>
                </button>
            </div>
        </header>
    }
}

#[component]
pub fn CommandPaletteModal() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let query_sig = RwSignal::new(String::new());
    let selected_idx = RwSignal::new(0usize);

    view! {
        <Show when=move || ctx.cmd_open.get()>
            <div
                class="wh-overlay"
                role="dialog"
                aria-modal="true"
                aria-label="Bảng tìm kiếm lệnh nhanh"
            >
                <div
                    class="wh-overlay-backdrop"
                    on:click=move |ev| {
                        ev.stop_propagation();
                        ctx.cmd_open.set(false);
                    }
                />
                <div class="wh-dialog wh-dialog-sm">
                    <div style="display:flex;align-items:center;gap:11px;padding:14px 16px;border-bottom:1.5px solid var(--wh-border-default);background:var(--wh-deep-black);">
                        <span style="color:var(--wh-orange);display:inline-flex;">
                            <Icon name="search" size=17 />
                        </span>
                        <input
                            type="text"
                            class="wh-input"
                            style="border:none;box-shadow:none;background:transparent;padding:4px 0;font-size:14.5px;font-weight:600;"
                            placeholder="Tìm công cụ, tiện ích hoặc trang (hỗ trợ gõ không dấu)..."
                            autofocus=true
                            prop:value=move || query_sig.get()
                            on:input=move |ev| {
                                query_sig.set(event_target_value(&ev));
                                selected_idx.set(0);
                            }
                            on:keydown=move |ev| {
                                let key = ev.key();
                                let items = build_global_command_catalog(ctx.auth.get_untracked().is_admin);
                                if key == "Escape" {
                                    ctx.cmd_open.set(false);
                                } else if key == "ArrowDown" {
                                    ev.prevent_default();
                                    let len = rank_commands(&items, &query_sig.get()).len();
                                    if len > 0 {
                                        selected_idx.update(|i| *i = (*i + 1) % len);
                                    }
                                } else if key == "ArrowUp" {
                                    ev.prevent_default();
                                    let len = rank_commands(&items, &query_sig.get()).len();
                                    if len > 0 {
                                        selected_idx.update(|i| *i = if *i == 0 { len - 1 } else { *i - 1 });
                                    }
                                } else if key == "Enter" {
                                    ev.prevent_default();
                                    let ranked = rank_commands(&items, &query_sig.get());
                                    if let Some(target_path) = ranked.get(selected_idx.get()).map(|c| c.action_path.clone()) {
                                        query_sig.set(String::new());
                                        selected_idx.set(0);
                                        ctx.navigate(&target_path);
                                    }
                                }
                            }
                        />
                        <button
                            type="button"
                            class="wh-kbd"
                            style="cursor:pointer;"
                            on:click=move |ev| {
                                ev.stop_propagation();
                                ctx.cmd_open.set(false);
                            }
                        >
                            "ESC"
                        </button>
                    </div>

                    <div style="max-height:380px;overflow-y:auto;padding:10px;">
                        {move || {
                            let q = query_sig.get();
                            let active_i = selected_idx.get();
                            let items = build_global_command_catalog(ctx.auth.get().is_admin);
                            let ranked = rank_commands(&items, &q);
                            if ranked.is_empty() {
                                view! {
                                    <div style="padding:32px 16px;text-align:center;color:var(--wh-text-secondary);font-size:13px;">
                                        "Không tìm thấy lệnh hoặc công cụ phù hợp."
                                    </div>
                                }
                                .into_any()
                            } else {
                                view! {
                                    <div style="display:flex;flex-direction:column;gap:4px;">
                                        {ranked
                                            .into_iter()
                                            .enumerate()
                                            .map(|(idx, cmd)| {
                                                let action_path = cmd.action_path.clone();
                                                let title = cmd.title.clone();
                                                let subtitle = cmd.subtitle.clone();
                                                let category = cmd.category.clone();
                                                let is_sel = idx == active_i;
                                                view! {
                                                    <button
                                                        type="button"
                                                        class="wh-nav-item"
                                                        data-active=if is_sel { "true" } else { "false" }
                                                        style="justify-content:space-between;padding:10px 13px;"
                                                        on:mouseenter=move |_| selected_idx.set(idx)
                                                        on:click=move |ev| {
                                                            ev.stop_propagation();
                                                            query_sig.set(String::new());
                                                            selected_idx.set(0);
                                                            ctx.navigate(&action_path);
                                                        }
                                                    >
                                                        <div style="min-width:0;">
                                                            <div style="font-weight:700;color:var(--wh-text-primary);font-size:13.5px;">
                                                                {title}
                                                            </div>
                                                            <div style="font-size:11.5px;color:var(--wh-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                                {subtitle}
                                                            </div>
                                                        </div>
                                                        <span class=if is_sel { "wh-badge wh-badge-orange" } else { "wh-badge" } style="flex-shrink:0;">
                                                            {category}
                                                        </span>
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

                    <div style="display:flex;align-items:center;justify-content:space-between;padding:9px 16px;border-top:1px solid var(--wh-border-subtle);background:var(--wh-deep-black);font-size:11px;color:var(--wh-text-secondary);">
                        <span style="display:inline-flex;align-items:center;gap:6px;">
                            <span class="wh-kbd">"↑↓"</span>
                            <span>"Di chuyển"</span>
                            <span class="wh-kbd">"Enter"</span>
                            <span>"Mở ngay"</span>
                        </span>
                        <span class="wh-mono" style="color:var(--wh-orange);font-weight:700;">"RUST FUZZY ENGINE"</span>
                    </div>
                </div>
            </div>
        </Show>
    }
}

#[component]
pub fn ToastViewport() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    view! {
        <div class="wh-toast-stack" role="status" aria-live="polite">
            <For
                each=move || ctx.toasts.get()
                key=|t| t.id
                children=move |item| {
                    let (border_col, badge_bg, badge_col, icon_name) = match item.kind {
                        "success" => (
                            "var(--wh-success)",
                            "var(--wh-success-soft)",
                            "var(--wh-success)",
                            "check",
                        ),
                        "error" => (
                            "var(--wh-danger)",
                            "var(--wh-danger-soft)",
                            "var(--wh-danger)",
                            "alert-circle",
                        ),
                        _ => (
                            "var(--wh-orange)",
                            "var(--wh-orange-soft)",
                            "var(--wh-orange)",
                            "sparkles",
                        ),
                    };
                    let id = item.id;
                    view! {
                        <div class="wh-toast" style=format!("border-left: 4px solid {};", border_col)>
                            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                                <span
                                    class="wh-toast-icon"
                                    style=format!("background:{};color:{};", badge_bg, badge_col)
                                >
                                    <Icon name=icon_name size=14 />
                                </span>
                                <span style="line-height:1.45;">{item.message}</span>
                            </div>
                            <button
                                type="button"
                                class="wh-btn wh-btn-ghost wh-btn-sm"
                                style="padding:0 6px;min-height:26px;"
                                on:click=move |ev| {
                                    ev.stop_propagation();
                                    ctx.toasts.update(|list| list.retain(|t| t.id != id));
                                }
                                aria-label="Đóng thông báo"
                            >
                                <Icon name="x" size=13 />
                            </button>
                        </div>
                    }
                }
            />
        </div>
    }
}

fn describe_legacy_route_loading(route_key: &str) -> (&'static str, &'static str) {
    match route_key {
        "files" => (
            "Đang nạp Kho Tệp Đám Mây...",
            "Đang tải trình xem tài liệu PDF/Office & đồng bộ danh sách tệp.",
        ),
        "p2p" => (
            "Đang khởi tạo P2P Share (WebRTC)...",
            "Đang chuẩn bị kết nối truyền tệp trực tiếp ngang hàng.",
        ),
        "entertainment" => (
            "Đang mở Khu Vực Giải Trí...",
            "Đang nạp danh sách trò chơi & kiểm tra bộ đệm Offline.",
        ),
        "tai-xiu" => (
            "Đang vào bàn Tài Xỉu Dân Gian...",
            "Đang kết nối sòng quay số thời gian thực.",
        ),
        "windtank" => (
            "Đang mở đấu trường WindTank Trouble...",
            "Đang khởi động động cơ xe tăng & mê cung.",
        ),
        "windbattleground" => (
            "Đang nạp Đấu Trường Khắc Nghiệt...",
            "Đang chuẩn bị sàn đấu đảo bay & kho vũ khí.",
        ),
        _ => (
            "Đang tải mô-đun WindHub...",
            "Vui lòng chờ trong giây lát.",
        ),
    }
}

/// Lifecycle-safe wrapper that mounts an isolated React route (`entertainment`, `tai-xiu`, `windtank`,
/// `windbattleground`, `files`, `p2p`) inside a dedicated DOM slot with an immediate orbital loader
/// + slow-network recovery so slow chunks never leave the tab black.
#[component]
pub fn IsolatedLegacyIsland(
    #[prop(into)] container_id: &'static str,
    #[prop(into)] route_key: &'static str,
    #[prop(optional)] fullscreen: bool,
) -> impl IntoView {
    let ctx = use_context::<AppContext>();
    let loading = RwSignal::new(true);
    let slow_notice = RwSignal::new(false);
    let load_error = RwSignal::new(Option::<String>::None);
    let reload_nonce = RwSignal::new(0_u32);
    let alive = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true));

    let (title_text, subtitle_text) = describe_legacy_route_loading(route_key);

    let alive_effect = alive.clone();
    Effect::new(move |_| {
        let _nonce = reload_nonce.get();
        if !alive_effect.load(std::sync::atomic::Ordering::Relaxed) {
            return;
        }
        loading.set(true);
        slow_notice.set(false);
        load_error.set(None);

        // Show slow-network helper after 4.5s if chunk is still downloading
        if let Some(win) = web_sys::window() {
            let loading_sig = loading;
            let slow_sig = slow_notice;
            let alive_timer = alive_effect.clone();
            let cb = wasm_bindgen::closure::Closure::once(move || {
                if !alive_timer.load(std::sync::atomic::Ordering::Relaxed) {
                    return;
                }
                if loading_sig.get_untracked() {
                    slow_sig.set(true);
                }
            });
            let _ = win.set_timeout_with_callback_and_timeout_and_arguments_0(
                cb.as_ref().unchecked_ref(),
                4500,
            );
            cb.forget();
        }

        let alive_async = alive_effect.clone();
        spawn_local(async move {
            let mount_res = mount_legacy_route(container_id, route_key).await;
            if !alive_async.load(std::sync::atomic::Ordering::Relaxed) {
                return;
            }
            match mount_res {
                Ok(_) => {
                    loading.set(false);
                }
                Err(err_msg) => {
                    loading.set(false);
                    load_error.set(Some(if err_msg.is_empty() {
                        "Không thể tải mô-đun lúc này. Vui lòng kiểm tra kết nối mạng.".to_string()
                    } else {
                        err_msg
                    }));
                }
            }
        });
    });

    on_cleanup(move || {
        alive.store(false, std::sync::atomic::Ordering::Relaxed);
        unmount_isolated_react_route(container_id);
    });

    let shell_class = if fullscreen {
        "wh-island-shell is-fullscreen"
    } else {
        "wh-island-shell"
    };
    let slot_style = if fullscreen {
        "position:fixed;inset:0;width:100vw;height:100dvh;z-index:70;"
    } else {
        "width:100%;min-height:calc(100dvh - 120px);"
    };

    view! {
        <div class=shell_class>
            <div id=container_id style=slot_style />

            <Show when={move || loading.get() || load_error.get().is_some()}>
                <div class="wh-tab-loader-stage" role="status" aria-live="polite">
                    <div class="wh-tab-loader-card">
                        <div class="wh-tab-loader-orbit" aria-hidden="true">
                            <span class="wh-tab-loader-ring-outer" />
                            <span class="wh-tab-loader-ring-inner" />
                            <span class="wh-tab-loader-core">
                                <img
                                    src=move || {
                                        if ctx.as_ref().map(|c| c.theme.get().resolved_theme == "light").unwrap_or(false) {
                                            "/hamster.png"
                                        } else {
                                            "/windhub-192.png"
                                        }
                                    }
                                    alt="WindHub"
                                />
                            </span>
                        </div>

                        {move || {
                            if let Some(err) = load_error.get() {
                                view! {
                                    <div style="display:flex;flex-direction:column;align-items:center;gap:10px;">
                                        <div style="font-size:14px;font-weight:800;color:#FF6B6B;">
                                            "Không thể tải tab này"
                                        </div>
                                        <div style="font-size:12px;color:var(--wh-text-secondary);line-height:1.5;">
                                            {err}
                                        </div>
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-primary wh-btn-sm"
                                            on:click=move |_| reload_nonce.update(|n| *n += 1)
                                        >
                                            <Icon name="refresh-cw" size=13 />
                                            <span>"Thử tải lại"</span>
                                        </button>
                                    </div>
                                }
                                .into_any()
                            } else {
                                view! {
                                    <div style="display:flex;flex-direction:column;align-items:center;gap:8px;width:100%;">
                                        <div style="font-size:14.5px;font-weight:800;color:var(--wh-text-primary);">
                                            {title_text}
                                        </div>
                                        <div style="font-size:12px;color:var(--wh-text-secondary);line-height:1.45;">
                                            {subtitle_text}
                                        </div>
                                        <div class="wh-tab-loader-track" style="margin-top:4px;">
                                            <div class="wh-tab-loader-bar" />
                                        </div>
                                        <div class="wh-tab-loader-dots" aria-hidden="true" style="margin-top:2px;">
                                            <span /><span /><span />
                                        </div>
                                        <Show when={move || slow_notice.get()}>
                                            <div style="margin-top:6px;display:flex;flex-direction:column;align-items:center;gap:8px;">
                                                <span style="font-size:11px;color:var(--wh-orange-light);">
                                                    "Mô-đun đang được tải lần đầu hoặc mạng hơi chậm..."
                                                </span>
                                                <button
                                                    type="button"
                                                    class="wh-btn wh-btn-sm"
                                                    on:click=move |_| reload_nonce.update(|n| *n += 1)
                                                >
                                                    <Icon name="refresh-cw" size=12 />
                                                    <span>"Tải lại tab"</span>
                                                </button>
                                            </div>
                                        </Show>
                                    </div>
                                }
                                .into_any()
                            }
                        }}
                    </div>
                </div>
            </Show>
        </div>
    }
}

#[component]
pub fn WebPushPromptBanner() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let push_state = RwSignal::new(Option::<WebPushStateSnapshot>::None);
    let dismissed = RwSignal::new(false);
    let busy = RwSignal::new(false);

    Effect::new(move |_| {
        spawn_local(async move {
            push_state.set(Some(fetch_web_push_state().await));
        });
    });

    let should_show = Memo::new(move |_| {
        if dismissed.get() || ctx.path.get().starts_with("/entertainment") {
            return false;
        }
        match push_state.get() {
            Some(st) => !st.subscribed,
            None => false,
        }
    });

    view! {
        <Show when=move || should_show.get()>
            <div
                role="region"
                aria-label="Bật thông báo cập nhật WindHub"
                style="margin:10px 20px 0;padding:8px 12px;border-radius:12px;border:1px solid var(--wh-orange-border);background:linear-gradient(90deg, rgba(255,106,0,0.12), rgba(255,138,36,0.04));display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;"
            >
                <div style="display:flex;align-items:center;gap:9px;min-width:200px;flex:1;">
                    <span style="width:26px;height:26px;border-radius:8px;background:var(--wh-orange-soft);color:var(--wh-orange);display:grid;place-items:center;flex-shrink:0;">
                        <Icon name="bell" size=14 />
                    </span>
                    <span style="font-size:12px;font-weight:600;color:var(--wh-text-primary);line-height:1.4;">
                        {move || {
                            match push_state.get() {
                                Some(st) if !st.supported => {
                                    "Trên iPhone/iPad: bấm Chia sẻ → Thêm vào Màn hình chính để bật thông báo cập nhật.".to_string()
                                }
                                Some(st) if st.permission == "denied" => {
                                    "Thông báo đang bị chặn — hãy cho phép Thông báo trong cài đặt trình duyệt.".to_string()
                                }
                                _ => {
                                    "Bật thông báo để nhận cập nhật tính năng & game mới ngay trên điện thoại!".to_string()
                                }
                            }
                        }}
                    </span>
                </div>

                <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                    {move || {
                        let st = push_state.get().unwrap_or_default();
                        if !st.supported {
                            view! {
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-primary wh-btn-sm"
                                    style="min-height:28px;padding:0 11px;font-size:11.5px;"
                                    on:click=move |_| ctx.install_help_open.set(true)
                                >
                                    <span>"Hướng dẫn"</span>
                                </button>
                            }
                            .into_any()
                        } else if st.permission != "denied" {
                            view! {
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-primary wh-btn-sm"
                                    style="min-height:28px;padding:0 11px;font-size:11.5px;"
                                    disabled=move || busy.get()
                                    on:click=move |_| {
                                        if busy.get_untracked() {
                                            return;
                                        }
                                        busy.set(true);
                                        spawn_local(async move {
                                            let res = subscribe_web_push().await;
                                            if res.ok {
                                                ctx.toast("success", "Đã bật thông báo cập nhật Realtime!");
                                            } else if !res.error.is_empty() {
                                                ctx.toast("error", res.error);
                                            }
                                            push_state.set(Some(fetch_web_push_state().await));
                                            busy.set(false);
                                        });
                                    }
                                >
                                    <Icon name="bell" size=12 />
                                    <span>{move || if busy.get() { "Đang bật..." } else { "Bật nhanh" }}</span>
                                </button>
                            }
                            .into_any()
                        } else {
                            view! { <span /> }.into_any()
                        }
                    }}
                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        aria-label="Ẩn thông báo nhắc"
                        style="min-height:28px;width:28px;padding:0;"
                        on:click=move |_| dismissed.set(true)
                    >
                        <Icon name="x" size=13 />
                    </button>
                </div>
            </div>
        </Show>
    }
}

/// Custom tactile dropdown list replacing native `<select>` popups with rounded
/// WindHub & Liquid Glass styling.
#[component]
pub fn WhSelect(
    value: RwSignal<String>,
    options: Vec<(&'static str, &'static str)>,
    #[prop(optional, into)] style: String,
    #[prop(optional, into)] aria_label: String,
    #[prop(optional)] on_select: Option<Callback<String>>,
) -> impl IntoView {
    let open = RwSignal::new(false);
    let options_stored = StoredValue::new(options);

    let current_label = move || {
        let cur = value.get();
        options_stored.with_value(|opts| {
            opts.iter()
                .find(|(v, _)| *v == cur)
                .map(|(_, l)| (*l).to_string())
                .unwrap_or_else(|| {
                    opts.first()
                        .map(|(_, l)| (*l).to_string())
                        .unwrap_or_default()
                })
        })
    };

    view! {
        <div
            class="wh-dropdown"
            style=style
            data-open=move || if open.get() { "true" } else { "false" }
            on:keydown=move |ev: web_sys::KeyboardEvent| {
                if ev.key() == "Escape" {
                    open.set(false);
                }
            }
        >
            <button
                type="button"
                class="wh-select wh-dropdown-trigger"
                aria-haspopup="listbox"
                aria-expanded=move || if open.get() { "true" } else { "false" }
                aria-label=aria_label
                on:click=move |_| open.update(|v| *v = !*v)
            >
                <span class="wh-dropdown-label">{current_label}</span>
                <span class="wh-dropdown-chevron" aria-hidden="true">
                    <Icon name="chevron-down" size=15 />
                </span>
            </button>

            <Show when=move || open.get()>
                <div
                    class="wh-dropdown-backdrop"
                    on:click=move |_| open.set(false)
                />
                <div class="wh-dropdown-menu" role="listbox">
                    {options_stored.with_value(|opts| {
                        opts.iter()
                            .copied()
                            .map(|(opt_val, opt_lbl)| {
                                let is_sel = move || value.get() == opt_val;
                                view! {
                                    <button
                                        type="button"
                                        role="option"
                                        class="wh-dropdown-item"
                                        aria-selected=move || if is_sel() { "true" } else { "false" }
                                        data-selected=move || if is_sel() { "true" } else { "false" }
                                        on:click=move |_| {
                                            value.set(opt_val.to_string());
                                            open.set(false);
                                            if let Some(cb) = on_select {
                                                cb.run(opt_val.to_string());
                                            }
                                        }
                                    >
                                        <span>{opt_lbl}</span>
                                        <Show when=is_sel>
                                            <span class="wh-dropdown-check" aria-hidden="true">
                                                <Icon name="check" size=14 />
                                            </span>
                                        </Show>
                                    </button>
                                }
                            })
                            .collect_view()
                    })}
                </div>
            </Show>
        </div>
    }
}
