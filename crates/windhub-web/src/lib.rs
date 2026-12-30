//! WindHub Leptos 0.7 CSR WebAssembly Entry Point (`crates/windhub-web`).

pub mod bridge;
pub mod icons;
pub mod pages;
pub mod shell;
pub mod state;

use crate::{
    bridge::{
        current_path_and_query, prefetch_isolated_react_route, read_auth_snapshot,
        read_files_stats_snapshot, read_pwa_state_snapshot, read_theme_snapshot,
    },
    pages::{
        admin::AdminManagementPage, dashboard::DashboardPage, extensions::ExtensionsPage,
        settings::SettingsPage, tools_hub::ToolsHubPage,
    },
    shell::{
        AdminShortcutsModal, CommandPaletteModal, DesktopSidebar, IsolatedLegacyIsland,
        MobileBottomDock, MobileSlideDrawer, PwaInstallHelpModal, ShareToolModal, ToastViewport,
        TopCommandBar, UserProfileControlModal, WebPushPromptBanner,
    },
    state::AppContext,
};
use leptos::prelude::*;
use wasm_bindgen::{closure::Closure, prelude::*, JsCast};

const MOBILE_TAB_ROUTES: &[&str] = &[
    "/",
    "/files",
    "/tools",
    "/extensions",
    "/p2p",
    "/entertainment",
];

fn current_mobile_tab_index(route: &str) -> Option<usize> {
    if route == "/" {
        Some(0)
    } else if route == "/files" || route.starts_with("/files?") {
        Some(1)
    } else if route == "/tools" || route.starts_with("/tools?") {
        Some(2)
    } else if route == "/extensions" || route.starts_with("/extensions?") {
        Some(3)
    } else if route == "/p2p" || route.starts_with("/p2p?") {
        Some(4)
    } else if route == "/entertainment" {
        Some(5)
    } else {
        None
    }
}

fn is_light_leptos_tab(route: &str) -> bool {
    route == "/" || route.starts_with("/tools") || route.starts_with("/extensions")
}

fn route_prefetch_key(route: &str) -> Option<&'static str> {
    if route.starts_with("/files") {
        Some("files")
    } else if route.starts_with("/p2p") {
        Some("p2p")
    } else if route.starts_with("/entertainment") {
        Some("entertainment")
    } else {
        None
    }
}

fn render_route_body(route: &str) -> AnyView {
    if route == "/" {
        view! { <DashboardPage /> }.into_any()
    } else if route.starts_with("/tools") {
        view! { <ToolsHubPage /> }.into_any()
    } else if route.starts_with("/extensions") {
        view! { <ExtensionsPage /> }.into_any()
    } else if route.starts_with("/settings") {
        view! { <SettingsPage /> }.into_any()
    } else if route.starts_with("/admin") {
        view! { <AdminManagementPage /> }.into_any()
    } else if route.starts_with("/entertainment") {
        // Protected Entertainment Hub mounted inside isolated boundary (untouched motion & styles)
        view! {
            <IsolatedLegacyIsland
                container_id="windhub-entertainment-hub-slot"
                route_key="entertainment"
            />
        }
        .into_any()
    } else if route.starts_with("/files") {
        view! {
            <IsolatedLegacyIsland
                container_id="windhub-files-sdk-slot"
                route_key="files"
            />
        }
        .into_any()
    } else if route.starts_with("/p2p") {
        view! {
            <IsolatedLegacyIsland
                container_id="windhub-p2p-sdk-slot"
                route_key="p2p"
            />
        }
        .into_any()
    } else {
        view! { <DashboardPage /> }.into_any()
    }
}

fn should_ignore_horizontal_swipe(ev: &web_sys::TouchEvent) -> bool {
    let Some(target) = ev.target() else {
        return false;
    };
    let mut current: Option<web_sys::Element> = target.dyn_into::<web_sys::Element>().ok();
    let mut depth = 0;
    while let Some(el) = current {
        if depth > 10 {
            break;
        }
        let tag = el.tag_name();
        if matches!(
            tag.as_str(),
            "INPUT" | "TEXTAREA" | "SELECT" | "OPTION" | "CANVAS" | "VIDEO" | "AUDIO"
        ) {
            return true;
        }
        if let Ok(html_el) = el.clone().dyn_into::<web_sys::HtmlElement>() {
            if html_el.is_content_editable() {
                return true;
            }
        }
        // Nhường cho vùng có thanh cuộn ngang riêng (bảng, code, chip bạn bè...)
        if el.scroll_width() > el.client_width() + 6 {
            return true;
        }
        current = el.parent_element();
        depth += 1;
    }
    false
}

#[component]
pub fn WindHubApp() -> impl IntoView {
    let ctx = AppContext::new();
    provide_context(ctx);

    // Register global browser event listeners (popstate, bridge auth/theme/files/pwa sync, Ctrl+K)
    Effect::new(move |_| {
        let Some(win) = web_sys::window() else {
            return;
        };

        let on_route = Closure::<dyn FnMut(web_sys::Event)>::new(move |_| {
            let (p, q) = current_path_and_query();
            if p == "/ai-lab" {
                ctx.navigate("/");
                return;
            }
            if p == "/tai-xiu" || p == "/lottery" {
                ctx.navigate("/entertainment/tai-xiu");
                return;
            }
            if p == "/windtank-game" {
                ctx.navigate("/entertainment/windtank");
                return;
            }
            if p == "/windbattleground-game" || p == "/dau-truong-khac-nghiet" {
                ctx.navigate("/entertainment/windbattleground");
                return;
            }
            ctx.path.set(p);
            ctx.query.set(q);
        });
        let _ = win.add_event_listener_with_callback("popstate", on_route.as_ref().unchecked_ref());
        let _ = win.add_event_listener_with_callback(
            "windhub:route-changed",
            on_route.as_ref().unchecked_ref(),
        );
        on_route.forget();

        let on_auth = Closure::<dyn FnMut(web_sys::Event)>::new(move |_| {
            ctx.auth.set(read_auth_snapshot());
        });
        let _ = win.add_event_listener_with_callback(
            "windhub:auth-changed",
            on_auth.as_ref().unchecked_ref(),
        );
        on_auth.forget();

        let on_theme = Closure::<dyn FnMut(web_sys::Event)>::new(move |_| {
            ctx.theme.set(read_theme_snapshot());
        });
        let _ = win.add_event_listener_with_callback(
            "windhub:theme-changed",
            on_theme.as_ref().unchecked_ref(),
        );
        on_theme.forget();

        let on_files = Closure::<dyn FnMut(web_sys::Event)>::new(move |_| {
            ctx.files_stats.set(read_files_stats_snapshot());
        });
        let _ = win.add_event_listener_with_callback(
            "windhub:files-changed",
            on_files.as_ref().unchecked_ref(),
        );
        on_files.forget();

        let on_pwa = Closure::<dyn FnMut(web_sys::Event)>::new(move |_| {
            ctx.pwa_state.set(read_pwa_state_snapshot());
        });
        let _ = win.add_event_listener_with_callback(
            "windhub:pwa-changed",
            on_pwa.as_ref().unchecked_ref(),
        );
        on_pwa.forget();

        let on_key = Closure::<dyn FnMut(web_sys::KeyboardEvent)>::new(move |ev: web_sys::KeyboardEvent| {
            if (ev.ctrl_key() || ev.meta_key()) && ev.key().eq_ignore_ascii_case("k") {
                ev.prevent_default();
                ctx.cmd_open.update(|v| *v = !*v);
            }
        });
        let _ = win.add_event_listener_with_callback("keydown", on_key.as_ref().unchecked_ref());
        on_key.forget();
    });

    // Normalize legacy redirect aliases on initial boot
    Effect::new(move |_| {
        let p = ctx.path.get();
        if p == "/ai-lab" {
            ctx.navigate("/");
        } else if p == "/tai-xiu" || p == "/lottery" {
            ctx.navigate("/entertainment/tai-xiu");
        } else if p == "/windtank-game" {
            ctx.navigate("/entertainment/windtank");
        } else if p == "/windbattleground-game" || p == "/dau-truong-khac-nghiet" {
            ctx.navigate("/entertainment/windbattleground");
        }
    });

    let swipe_gesture: RwSignal<Option<(f64, f64, f64, bool)>> = RwSignal::new(None);
    let swipe_dir: RwSignal<&'static str> = RwSignal::new("");
    // Mobile ViewPager keep-alive flags for MOBILE_TAB_ROUTES[0..6]:
    // Lightweight Leptos tabs (/, /tools, /extensions) stay mounted; heavy React tabs mount once on visit/swipe and stay alive.
    let mounted_mobile_tabs: RwSignal<[bool; 6]> =
        RwSignal::new([true, false, true, true, false, false]);

    // Prefetch JS chunks of adjacent heavy React tabs on mobile & mark visited tab as mounted
    Effect::new(move |_| {
        let route = ctx.path.get();
        let vw = web_sys::window()
            .and_then(|w| w.inner_width().ok())
            .and_then(|v| v.as_f64())
            .unwrap_or(1024.0);
        if vw > 960.0 {
            return;
        }
        if let Some(idx) = current_mobile_tab_index(&route) {
            mounted_mobile_tabs.update(|m| {
                if !m[idx] {
                    m[idx] = true;
                }
            });
            if idx > 0 {
                if let Some(key) = route_prefetch_key(MOBILE_TAB_ROUTES[idx - 1]) {
                    prefetch_isolated_react_route(key);
                }
            }
            if idx + 1 < MOBILE_TAB_ROUTES.len() {
                if let Some(key) = route_prefetch_key(MOBILE_TAB_ROUTES[idx + 1]) {
                    prefetch_isolated_react_route(key);
                }
            }
        }
    });

    // Also mount heavy adjacent tab once when swipe crosses 1.5% so it stays alive after release
    Effect::new(move |_| {
        let progress = ctx.swipe_progress.get();
        if progress.abs() <= 0.015 {
            return;
        }
        let route = ctx.path.get_untracked();
        if let Some(idx) = current_mobile_tab_index(&route) {
            let target_idx = if progress > 0.0 && idx + 1 < MOBILE_TAB_ROUTES.len() {
                Some(idx + 1)
            } else if progress < 0.0 && idx > 0 {
                Some(idx - 1)
            } else {
                None
            };
            if let Some(t_idx) = target_idx {
                mounted_mobile_tabs.update(|m| {
                    if !m[t_idx] {
                        m[t_idx] = true;
                    }
                });
            }
        }
    });
    let shell_mode = Memo::new(move |_| {
        let p = ctx.path.get();
        if p.starts_with("/entertainment/tai-xiu") || p == "/tai-xiu" || p == "/lottery" {
            "tai-xiu"
        } else if p.starts_with("/entertainment/windtank") || p == "/windtank-game" {
            "windtank"
        } else if p.starts_with("/entertainment/windbattleground")
            || p == "/windbattleground-game"
            || p == "/dau-truong-khac-nghiet"
        {
            "windbattleground"
        } else {
            "shell"
        }
    });

    view! {
        {move || {
            let mode = shell_mode.get();
            if mode == "tai-xiu" {
                return view! {
                    <IsolatedLegacyIsland
                        container_id="windhub-fullscreen-taixiu-slot"
                        route_key="tai-xiu"
                        fullscreen=true
                    />
                }
                .into_any();
            }
            if mode == "windtank" {
                return view! {
                    <IsolatedLegacyIsland
                        container_id="windhub-fullscreen-windtank-slot"
                        route_key="windtank"
                        fullscreen=true
                    />
                }
                .into_any();
            }
            if mode == "windbattleground" {
                return view! {
                    <IsolatedLegacyIsland
                        container_id="windhub-fullscreen-windbattleground-slot"
                        route_key="windbattleground"
                        fullscreen=true
                    />
                }
                .into_any();
            }

            // Standard WindHub Playful Premium Application Shell (Leptos WASM)
            let on_touch_start = move |ev: web_sys::TouchEvent| {
                if ev.touches().length() != 1 {
                    swipe_gesture.set(None);
                    ctx.swipe_dragging.set(false);
                    ctx.swipe_progress.set(0.0);
                    return;
                }
                let vw = web_sys::window()
                    .and_then(|w| w.inner_width().ok())
                    .and_then(|v| v.as_f64())
                    .unwrap_or(1024.0);
                if vw > 960.0
                    || ctx.mobile_drawer_open.get_untracked()
                    || ctx.cmd_open.get_untracked()
                    || ctx.profile_modal_open.get_untracked()
                    || ctx.share_modal.get_untracked().is_some()
                    || current_mobile_tab_index(&ctx.path.get_untracked()).is_none()
                    || should_ignore_horizontal_swipe(&ev)
                {
                    swipe_gesture.set(None);
                    return;
                }
                if let Some(touch) = ev.touches().get(0) {
                    swipe_gesture.set(Some((
                        touch.client_x() as f64,
                        touch.client_y() as f64,
                        vw.max(320.0),
                        false,
                    )));
                }
            };

            let on_touch_move = move |ev: web_sys::TouchEvent| {
                let Some((sx, sy, vw, locked)) = swipe_gesture.get_untracked() else {
                    return;
                };
                if ev.touches().length() != 1 {
                    swipe_gesture.set(None);
                    ctx.swipe_dragging.set(false);
                    ctx.swipe_progress.set(0.0);
                    return;
                }
                let Some(touch) = ev.touches().get(0) else {
                    return;
                };
                let dx = (touch.client_x() as f64) - sx;
                let dy = (touch.client_y() as f64) - sy;

                if !locked {
                    if dy.abs() > 14.0 && dy.abs() > dx.abs() {
                        // Người dùng đang cuộn dọc -> nhả swipe ngang
                        swipe_gesture.set(None);
                        ctx.swipe_dragging.set(false);
                        ctx.swipe_progress.set(0.0);
                        return;
                    }
                    if dx.abs() > 12.0 && dx.abs() > dy.abs() * 1.15 {
                        swipe_gesture.set(Some((sx, sy, vw, true)));
                        ctx.swipe_dragging.set(true);
                    } else {
                        return;
                    }
                }

                let Some(idx) = current_mobile_tab_index(&ctx.path.get_untracked()) else {
                    return;
                };
                let raw_progress = (-dx / vw).clamp(-1.0, 1.0);
                let damped = if (idx == 0 && raw_progress < 0.0)
                    || (idx + 1 >= MOBILE_TAB_ROUTES.len() && raw_progress > 0.0)
                {
                    raw_progress * 0.25
                } else {
                    raw_progress
                };
                ctx.swipe_progress.set(damped);
            };

            let on_touch_end = move |ev: web_sys::TouchEvent| {
                let Some((sx, sy, vw, locked)) = swipe_gesture.get_untracked() else {
                    return;
                };
                swipe_gesture.set(None);
                ctx.swipe_dragging.set(false);

                let Some(touch) = ev.changed_touches().get(0) else {
                    ctx.swipe_progress.set(0.0);
                    return;
                };
                let dx = (touch.client_x() as f64) - sx;
                let dy = (touch.client_y() as f64) - sy;
                let progress = (-dx / vw).clamp(-1.0, 1.0);
                ctx.swipe_progress.set(0.0);

                if !locked && (dx.abs() < 60.0 || dx.abs() <= dy.abs() * 1.35) {
                    return;
                }
                if dx.abs() < 56.0 && progress.abs() < 0.16 {
                    return;
                }
                let Some(idx) = current_mobile_tab_index(&ctx.path.get_untracked()) else {
                    return;
                };
                if dx < 0.0 && idx + 1 < MOBILE_TAB_ROUTES.len() {
                    swipe_dir.set("next");
                    ctx.navigate(MOBILE_TAB_ROUTES[idx + 1]);
                } else if dx > 0.0 && idx > 0 {
                    swipe_dir.set("prev");
                    ctx.navigate(MOBILE_TAB_ROUTES[idx - 1]);
                }
            };

            let on_touch_cancel = move |_| {
                swipe_gesture.set(None);
                ctx.swipe_dragging.set(false);
                ctx.swipe_progress.set(0.0);
            };

            let workspace_stage_style = move || {
                let progress = ctx.swipe_progress.get();
                let dragging = ctx.swipe_dragging.get();
                if progress.abs() < 0.001 && !dragging {
                    return "transform:translate3d(0,0,0);transition:transform 260ms cubic-bezier(0.22, 1, 0.36, 1);".to_string();
                }
                let shift_pct = -progress * 100.0;
                let transition = if dragging {
                    "none"
                } else {
                    "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)"
                };
                format!(
                    "transform:translate3d({:.2}%,0,0);transition:{};will-change:transform;",
                    shift_pct, transition
                )
            };

            let is_mobile_viewport = || {
                web_sys::window()
                    .and_then(|w| w.inner_width().ok())
                    .and_then(|v| v.as_f64())
                    .unwrap_or(1024.0)
                    <= 960.0
            };

            let mobile_pager_active = Memo::new(move |_| {
                is_mobile_viewport() && current_mobile_tab_index(&ctx.path.get()).is_some()
            });

            let render_keepalive_slot = move |slot_idx: usize| {
                let slot_route = MOBILE_TAB_ROUTES[slot_idx];
                let slot_style = move || {
                    let route = ctx.path.get();
                    let Some(active_idx) = current_mobile_tab_index(&route) else {
                        return "position:absolute;top:0;left:0;width:100%;visibility:hidden;height:0;overflow:hidden;opacity:0;pointer-events:none;".to_string();
                    };
                    let progress = ctx.swipe_progress.get();
                    let dragging = ctx.swipe_dragging.get();
                    let transition = if dragging {
                        "none"
                    } else {
                        "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)"
                    };
                    if slot_idx == active_idx {
                        let shift_pct = -progress * 100.0;
                        format!(
                            "position:relative;width:100%;transform:translate3d({:.2}%,0,0);transition:{};will-change:transform;visibility:visible;height:auto;opacity:1;pointer-events:auto;",
                            shift_pct, transition
                        )
                    } else if active_idx > 0
                        && slot_idx == active_idx - 1
                        && (progress < -0.005 || (dragging && progress <= 0.0))
                    {
                        let shift_pct = (-1.0 - progress) * 100.0;
                        format!(
                            "position:absolute;top:0;left:0;width:100%;transform:translate3d({:.2}%,0,0);transition:{};will-change:transform;visibility:visible;height:auto;opacity:1;pointer-events:none;z-index:1;",
                            shift_pct, transition
                        )
                    } else if active_idx + 1 < MOBILE_TAB_ROUTES.len()
                        && slot_idx == active_idx + 1
                        && (progress > 0.005 || (dragging && progress >= 0.0))
                    {
                        let shift_pct = (1.0 - progress) * 100.0;
                        format!(
                            "position:absolute;top:0;left:0;width:100%;transform:translate3d({:.2}%,0,0);transition:{};will-change:transform;visibility:visible;height:auto;opacity:1;pointer-events:none;z-index:1;",
                            shift_pct, transition
                        )
                    } else {
                        "position:absolute;top:0;left:0;width:100%;transform:translate3d(200%,0,0);visibility:hidden;height:0;overflow:hidden;opacity:0;pointer-events:none;".to_string()
                    }
                };
                let is_mounted = move || mounted_mobile_tabs.with(|m| m[slot_idx]);
                view! {
                    <Show when=is_mounted>
                        <div class="wh-swipe-keepalive-pane" style=slot_style>
                            {render_route_body(slot_route)}
                        </div>
                    </Show>
                }
            };

            view! {
                <div class="wh-shell">
                    <DesktopSidebar />
                    <MobileSlideDrawer />
                    <div class="wh-main-col">
                        <TopCommandBar />
                        <WebPushPromptBanner />
                        <main
                            class="wh-workspace"
                            on:touchstart=on_touch_start
                            on:touchmove=on_touch_move
                            on:touchend=on_touch_end
                            on:touchcancel=on_touch_cancel
                        >
                            <Show
                                when=move || mobile_pager_active.get()
                                fallback=move || {
                                    let route = ctx.path.get();
                                    let dir = swipe_dir.get_untracked();
                                    if route.starts_with("/entertainment") {
                                        render_route_body(&route)
                                    } else {
                                        view! { <div class="wh-page-enter" data-swipe=dir>{render_route_body(&route)}</div> }.into_any()
                                    }
                                }
                            >
                                <div class="wh-swipe-viewport">
                                    {render_keepalive_slot(0)}
                                    {render_keepalive_slot(1)}
                                    {render_keepalive_slot(2)}
                                    {render_keepalive_slot(3)}
                                    {render_keepalive_slot(4)}
                                    {render_keepalive_slot(5)}
                                </div>
                            </Show>
                        </main>
                        <MobileBottomDock />
                    </div>
                    <CommandPaletteModal />
                    <UserProfileControlModal />
                    <AdminShortcutsModal />
                    <PwaInstallHelpModal />
                    <ShareToolModal />
                    <ToastViewport />
                </div>
            }
            .into_any()
        }}
    }
}

#[wasm_bindgen]
pub fn mount_windhub_leptos_app(root_id: &str) -> Result<(), JsValue> {
    console_error_panic_hook::set_once();
    let doc = web_sys::window()
        .ok_or_else(|| JsValue::from_str("Missing window"))?
        .document()
        .ok_or_else(|| JsValue::from_str("Missing document"))?;
    let target = doc
        .get_element_by_id(root_id)
        .ok_or_else(|| JsValue::from_str(&format!("Root element #{} not found", root_id)))?
        .dyn_into::<web_sys::HtmlElement>()?;

    // Clear loading placeholder before mounting Leptos CSR reactive tree
    target.set_inner_html("");
    let handle = leptos::mount::mount_to(target, WindHubApp);
    handle.forget();
    Ok(())
}
