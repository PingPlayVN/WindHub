//! WindHub Premium Commercial Application Shell (Sidebar, Header, Command Palette, Mobile Dock, Toasts, Isolated Island Host).

use crate::{
    bridge::{mount_legacy_route, sign_in_google, sign_out_user, unmount_isolated_react_route},
    icons::Icon,
    state::{build_global_command_catalog, AppContext},
};
use leptos::{prelude::*, task::spawn_local};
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
        ("Hệ sinh thái WASM", "Công cụ")
    } else if current.starts_with("/extensions") {
        ("Hệ sinh thái WASM", "Tiện ích mở rộng")
    } else if current.starts_with("/p2p") {
        ("Mạng thời gian thực", "P2P Share")
    } else if current.starts_with("/entertainment") {
        ("Khu vực bảo vệ", "Giải trí")
    } else if current.starts_with("/settings") {
        ("Hệ thống", "Cài đặt")
    } else {
        ("Không gian làm việc", "Tổng quan")
    }
}

#[component]
pub fn DesktopSidebar() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    view! {
        <aside
            class="wh-sidebar"
            attr:data-collapsed=move || if ctx.sidebar_collapsed.get() { "true" } else { "false" }
            aria-label="Điều hướng chính WindHub"
        >
            <div class="wh-sidebar-brand">
                <button
                    type="button"
                    on:click=move |_| ctx.navigate("/")
                    style="display:flex;align-items:center;gap:10px;background:none;border:none;color:inherit;cursor:pointer;padding:0;min-width:0;"
                >
                    <span class="wh-brand-mark">"W"</span>
                    <Show when=move || !ctx.sidebar_collapsed.get()>
                        <div style="text-align:left;min-width:0;">
                            <div style="font-weight:700;font-size:14px;letter-spacing:-0.02em;line-height:1.15;color:var(--wh-text-primary);">
                                "WindHub"
                            </div>
                            <div class="wh-mono" style="font-size:10px;color:var(--wh-text-muted);letter-spacing:0.04em;">
                                "RUST · WASM OS"
                            </div>
                        </div>
                    </Show>
                </button>

                <button
                    type="button"
                    class="wh-btn wh-btn-ghost wh-btn-sm"
                    on:click=move |_| ctx.toggle_sidebar()
                    title="Thu gọn / Mở rộng thanh bên"
                    aria-label="Thu gọn hoặc mở rộng thanh bên"
                    style="padding:0 6px;"
                >
                    <Icon name="panel-left" size=15 />
                </button>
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
                                        attr:data-active=move || {
                                            if is_route_active(path, &ctx.path.get()) { "true" } else { "false" }
                                        }
                                        on:click=move |_| ctx.navigate(path)
                                        title=label
                                    >
                                        <span class="wh-nav-icon" style="display:inline-flex;flex-shrink:0;">
                                            <Icon name=icon size=16 />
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
                                        attr:data-active=move || {
                                            if is_route_active(path, &ctx.path.get()) { "true" } else { "false" }
                                        }
                                        on:click=move |_| ctx.navigate(path)
                                        title=label
                                    >
                                        <span class="wh-nav-icon" style="display:inline-flex;flex-shrink:0;">
                                            <Icon name=icon size=16 />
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
                <button
                    type="button"
                    class="wh-nav-item"
                    attr:data-active=move || {
                        if is_route_active("/settings", &ctx.path.get()) { "true" } else { "false" }
                    }
                    on:click=move |_| ctx.navigate("/settings")
                    title="Cài đặt hệ thống"
                >
                    <span class="wh-nav-icon" style="display:inline-flex;flex-shrink:0;">
                        <Icon name="settings" size=16 />
                    </span>
                    <Show when=move || !ctx.sidebar_collapsed.get()>
                        <span>"Cài đặt hệ thống"</span>
                    </Show>
                </button>

                <Show when=move || !ctx.sidebar_collapsed.get()>
                    <div
                        style="display:flex;align-items:center;justify-content:space-between;padding:7px 10px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-subtle);font-size:11px;color:var(--wh-text-muted);"
                    >
                        <span style="display:inline-flex;align-items:center;gap:6px;">
                            <span style="width:6px;height:6px;border-radius:50%;background:var(--wh-success);display:inline-block;" />
                            <span class="wh-mono">"Leptos WASM"</span>
                        </span>
                        <span class="wh-mono" style="color:var(--wh-accent);">"v0.7"</span>
                    </div>
                </Show>
            </div>
        </aside>
    }
}

#[component]
pub fn TopCommandBar() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    let on_auth_click = move |_| {
        let current = ctx.auth.get_untracked();
        if current.signed_in {
            spawn_local(async move {
                match sign_out_user().await {
                    Ok(snap) => {
                        ctx.auth.set(snap);
                        ctx.toast("info", "Đã đăng xuất tài khoản Google.");
                    }
                    Err(e) => ctx.toast("error", e),
                }
            });
        } else {
            spawn_local(async move {
                match sign_in_google().await {
                    Ok(snap) => {
                        ctx.auth.set(snap);
                        ctx.toast("success", "Đăng nhập WindHub thành công.");
                    }
                    Err(e) => ctx.toast("error", format!("Đăng nhập thất bại: {}", e)),
                }
            });
        }
    };

    view! {
        <header class="wh-topbar">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span
                    class="wh-mono"
                    style="font-size:11px;color:var(--wh-text-muted);white-space:nowrap;display:none;"
                >
                    "WINDHUB"
                </span>
                {move || {
                    let (group, current) = route_breadcrumb(&ctx.path.get());
                    view! {
                        <nav aria-label="Breadcrumb" style="display:flex;align-items:center;gap:6px;min-width:0;font-size:12.5px;">
                            <span style="color:var(--wh-text-muted);white-space:nowrap;">{group}</span>
                            <span style="color:var(--wh-text-muted);">"/"</span>
                            <span style="font-weight:600;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                {current}
                            </span>
                        </nav>
                    }
                }}
            </div>

            <div style="display:flex;align-items:center;gap:8px;">
                <button
                    type="button"
                    class="wh-btn"
                    on:click=move |_| ctx.cmd_open.set(true)
                    aria-label="Mở bảng tìm kiếm lệnh nhanh (Ctrl+K)"
                    style="min-width:190px;justify-content:space-between;color:var(--wh-text-secondary);background:var(--wh-bg-canvas);"
                >
                    <span style="display:inline-flex;align-items:center;gap:7px;">
                        <Icon name="search" size=14 />
                        <span style="font-weight:400;">"Tìm công cụ, lệnh..."</span>
                    </span>
                    <span class="wh-kbd">"Ctrl K"</span>
                </button>

                <button
                    type="button"
                    class="wh-btn wh-btn-ghost"
                    on:click=move |_| ctx.toggle_theme()
                    title="Chuyển chế độ Sáng / Tối"
                    aria-label="Chuyển chế độ Sáng hoặc Tối"
                    style="padding:0 9px;"
                >
                    {move || {
                        if ctx.theme.get().resolved_theme == "dark" {
                            view! { <Icon name="sun" size=15 /> }.into_any()
                        } else {
                            view! { <Icon name="moon" size=15 /> }.into_any()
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
                        view! {
                            <div style="display:flex;align-items:center;gap:8px;">
                                <Show when=move || auth.is_admin>
                                    <span class="wh-badge wh-badge-orange">"ADMIN"</span>
                                </Show>
                                <button
                                    type="button"
                                    class="wh-btn"
                                    on:click=on_auth_click
                                    title="Nhấn để đăng xuất"
                                >
                                    <Icon name="user" size=14 />
                                    <span style="max-width:120px;overflow:hidden;text-overflow:ellipsis;">
                                        {name}
                                    </span>
                                    <Icon name="log-out" size=13 />
                                </button>
                            </div>
                        }
                        .into_any()
                    } else {
                        view! {
                            <button
                                type="button"
                                class="wh-btn wh-btn-primary"
                                on:click=on_auth_click
                            >
                                <Icon name="log-in" size=14 />
                                <span>"Đăng nhập"</span>
                            </button>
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

    view! {
        <nav class="wh-mobile-dock" aria-label="Điều hướng di động">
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
                            attr:data-active=move || {
                                if is_route_active(path, &ctx.path.get()) { "true" } else { "false" }
                            }
                            on:click=move |_| ctx.navigate(path)
                        >
                            <Icon name=icon size=17 />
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

#[component]
pub fn CommandPaletteModal() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let query_sig = RwSignal::new(String::new());
    let catalog = StoredValue::new(build_global_command_catalog());

    view! {
        <Show when=move || ctx.cmd_open.get()>
            <div
                class="wh-overlay"
                on:click=move |_| ctx.cmd_open.set(false)
                role="dialog"
                aria-modal="true"
                aria-label="Bảng tìm kiếm lệnh nhanh"
            >
                <div
                    class="wh-dialog wh-dialog-sm"
                    on:click=move |ev| ev.stop_propagation()
                >
                    <div style="display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--wh-border-default);">
                        <span style="color:var(--wh-accent);display:inline-flex;">
                            <Icon name="search" size=16 />
                        </span>
                        <input
                            type="text"
                            class="wh-input"
                            style="border:none;box-shadow:none;background:transparent;padding:4px 0;font-size:14px;"
                            placeholder="Nhập tên công cụ, tiện ích hoặc trang (hỗ trợ không dấu)..."
                            autofocus=true
                            prop:value=move || query_sig.get()
                            on:input=move |ev| query_sig.set(event_target_value(&ev))
                            on:keydown=move |ev| {
                                if ev.key() == "Escape" {
                                    ctx.cmd_open.set(false);
                                }
                            }
                        />
                        <button
                            type="button"
                            class="wh-kbd"
                            style="cursor:pointer;"
                            on:click=move |_| ctx.cmd_open.set(false)
                        >
                            "ESC"
                        </button>
                    </div>

                    <div style="max-height:360px;overflow-y:auto;padding:8px;">
                        {move || {
                            let q = query_sig.get();
                            catalog.with_value(|items| {
                                let ranked = rank_commands(items, &q);
                                if ranked.is_empty() {
                                    view! {
                                        <div style="padding:28px 16px;text-align:center;color:var(--wh-text-muted);font-size:12.5px;">
                                            "Không tìm thấy lệnh hoặc công cụ phù hợp."
                                        </div>
                                    }
                                    .into_any()
                                } else {
                                    view! {
                                        <div style="display:flex;flex-direction:column;gap:3px;">
                                            {ranked
                                                .into_iter()
                                                .map(|cmd| {
                                                    let action_path = cmd.action_path.clone();
                                                    let title = cmd.title.clone();
                                                    let subtitle = cmd.subtitle.clone();
                                                    let category = cmd.category.clone();
                                                    view! {
                                                        <button
                                                            type="button"
                                                            class="wh-nav-item"
                                                            style="justify-content:space-between;padding:9px 11px;"
                                                            on:click=move |_| {
                                                                query_sig.set(String::new());
                                                                ctx.navigate(&action_path);
                                                            }
                                                        >
                                                            <div style="min-width:0;">
                                                                <div style="font-weight:600;color:var(--wh-text-primary);font-size:13px;">
                                                                    {title}
                                                                </div>
                                                                <div style="font-size:11.5px;color:var(--wh-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                                    {subtitle}
                                                                </div>
                                                            </div>
                                                            <span class="wh-badge" style="flex-shrink:0;">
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
                            })
                        }}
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
                    let accent_color = match item.kind {
                        "success" => "var(--wh-success)",
                        "error" => "var(--wh-danger)",
                        _ => "var(--wh-accent)",
                    };
                    let id = item.id;
                    view! {
                        <div class="wh-toast" style=format!("border-left: 3px solid {};", accent_color)>
                            <span style="line-height:1.45;">{item.message}</span>
                            <button
                                type="button"
                                class="wh-btn-ghost"
                                style="border:none;background:none;padding:2px;cursor:pointer;color:var(--wh-text-muted);"
                                on:click=move |_| {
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

/// Lifecycle-safe wrapper that mounts an isolated React route (`entertainment`, `tai-xiu`, `windtank`, `files`, `p2p`)
/// inside a dedicated DOM slot without any Protected Entertainment source modifications.
#[component]
pub fn IsolatedLegacyIsland(
    #[prop(into)] container_id: &'static str,
    #[prop(into)] route_key: &'static str,
    #[prop(optional)] fullscreen: bool,
) -> impl IntoView {
    Effect::new(move |_| {
        spawn_local(async move {
            let _ = mount_legacy_route(container_id, route_key).await;
        });
    });

    on_cleanup(move || {
        unmount_isolated_react_route(container_id);
    });

    let style_str = if fullscreen {
        "position:fixed;inset:0;width:100vw;height:100dvh;z-index:70;"
    } else {
        "width:100%;min-height:calc(100dvh - 120px);"
    };

    view! {
        <div id=container_id style=style_str />
    }
}
