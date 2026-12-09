//! WindHub V2 Playful Premium Application Shell (Pure Black × Vibrant Orange #FF6A00, Tactile Controls, Spring Modals & Toasts).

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
                    class="wh-brand-btn"
                    on:click=move |_| ctx.navigate("/")
                >
                    <span class="wh-brand-mark">"W"</span>
                    <Show when=move || !ctx.sidebar_collapsed.get()>
                        <div style="text-align:left;min-width:0;">
                            <div style="font-weight:800;font-size:15px;letter-spacing:-0.025em;line-height:1.15;color:var(--wh-text-primary);">
                                "WindHub"
                            </div>
                            <div class="wh-mono" style="font-size:10px;font-weight:700;color:var(--wh-orange);letter-spacing:0.06em;">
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
                    style="padding:0 7px;"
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
                                        attr:data-active=move || {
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
                <button
                    type="button"
                    class="wh-nav-item"
                    attr:data-active=move || {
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
                            <span class="wh-mono" style="font-weight:700;color:var(--wh-text-primary);">"Leptos WASM"</span>
                        </span>
                        <span class="wh-mono" style="font-weight:800;color:var(--wh-orange);">"v0.7"</span>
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
                        ctx.toast("success", "Đăng nhập WindHub thành công!");
                    }
                    Err(e) => ctx.toast("error", format!("Đăng nhập thất bại: {}", e)),
                }
            });
        }
    };

    view! {
        <header class="wh-topbar">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                {move || {
                    let (group, current) = route_breadcrumb(&ctx.path.get());
                    view! {
                        <nav aria-label="Breadcrumb" style="display:flex;align-items:center;gap:7px;min-width:0;font-size:13px;">
                            <span style="color:var(--wh-text-secondary);white-space:nowrap;font-weight:500;">{group}</span>
                            <span style="color:var(--wh-orange);font-weight:800;">"/"</span>
                            <span style="font-weight:700;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                {current}
                            </span>
                        </nav>
                    }
                }}
            </div>

            <div style="display:flex;align-items:center;gap:9px;">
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

                <button
                    type="button"
                    class="wh-btn"
                    on:click=move |_| ctx.toggle_theme()
                    title="Chuyển chế độ Đen Tuyền / Sáng"
                    aria-label="Chuyển chế độ Đen Tuyền hoặc Sáng"
                    style="padding:0 11px;"
                >
                    {move || {
                        if ctx.theme.get().resolved_theme == "dark" {
                            view! {
                                <span style="color:var(--wh-orange);display:inline-flex;">
                                    <Icon name="sun" size=15 />
                                </span>
                            }.into_any()
                        } else {
                            view! {
                                <span style="color:var(--wh-orange);display:inline-flex;">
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
                        view! {
                            <div style="display:flex;align-items:center;gap:8px;">
                                <Show when=move || auth.is_admin>
                                    <span class="wh-badge wh-badge-solid-orange">"ADMIN"</span>
                                </Show>
                                <button
                                    type="button"
                                    class="wh-btn"
                                    on:click=on_auth_click
                                    title="Nhấn để đăng xuất"
                                >
                                    <span style="color:var(--wh-orange);display:inline-flex;">
                                        <Icon name="user" size=14 />
                                    </span>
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

#[component]
pub fn CommandPaletteModal() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let query_sig = RwSignal::new(String::new());
    let selected_idx = RwSignal::new(0usize);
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
                                if key == "Escape" {
                                    ctx.cmd_open.set(false);
                                } else if key == "ArrowDown" {
                                    ev.prevent_default();
                                    let len = catalog.with_value(|items| rank_commands(items, &query_sig.get()).len());
                                    if len > 0 {
                                        selected_idx.update(|i| *i = (*i + 1) % len);
                                    }
                                } else if key == "ArrowUp" {
                                    ev.prevent_default();
                                    let len = catalog.with_value(|items| rank_commands(items, &query_sig.get()).len());
                                    if len > 0 {
                                        selected_idx.update(|i| *i = if *i == 0 { len - 1 } else { *i - 1 });
                                    }
                                } else if key == "Enter" {
                                    ev.prevent_default();
                                    let chosen = catalog.with_value(|items| {
                                        let ranked = rank_commands(items, &query_sig.get());
                                        ranked.get(selected_idx.get()).map(|c| c.action_path.clone())
                                    });
                                    if let Some(target_path) = chosen {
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
                            on:click=move |_| ctx.cmd_open.set(false)
                        >
                            "ESC"
                        </button>
                    </div>

                    <div style="max-height:380px;overflow-y:auto;padding:10px;">
                        {move || {
                            let q = query_sig.get();
                            let active_i = selected_idx.get();
                            catalog.with_value(|items| {
                                let ranked = rank_commands(items, &q);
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
                                                            attr:data-active=if is_sel { "true" } else { "false" }
                                                            style="justify-content:space-between;padding:10px 13px;"
                                                            on:mouseenter=move |_| selected_idx.set(idx)
                                                            on:click=move |_| {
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
                            })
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
