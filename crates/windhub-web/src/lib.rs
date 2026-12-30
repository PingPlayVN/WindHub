//! WindHub Leptos 0.7 CSR WebAssembly Entry Point (`crates/windhub-web`).

pub mod bridge;
pub mod icons;
pub mod pages;
pub mod shell;
pub mod state;

use crate::{
    bridge::{
        current_path_and_query, read_auth_snapshot, read_files_stats_snapshot,
        read_pwa_state_snapshot, read_theme_snapshot,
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

    view! {
        {move || {
            let p = ctx.path.get();
            // Full-screen Protected Entertainment Game Takeover (100% untouched original game stages!)
            if p.starts_with("/entertainment/tai-xiu") || p == "/tai-xiu" || p == "/lottery" {
                return view! {
                    <IsolatedLegacyIsland
                        container_id="windhub-fullscreen-taixiu-slot"
                        route_key="tai-xiu"
                        fullscreen=true
                    />
                }
                .into_any();
            }
            if p.starts_with("/entertainment/windtank") || p == "/windtank-game" {
                return view! {
                    <IsolatedLegacyIsland
                        container_id="windhub-fullscreen-windtank-slot"
                        route_key="windtank"
                        fullscreen=true
                    />
                }
                .into_any();
            }
            if p.starts_with("/entertainment/windbattleground")
                || p == "/windbattleground-game"
                || p == "/dau-truong-khac-nghiet"
            {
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
            let swipe_start: RwSignal<Option<(f64, f64)>> = RwSignal::new(None);
            let swipe_dir: RwSignal<&'static str> = RwSignal::new("");

            let on_touch_start = move |ev: web_sys::TouchEvent| {
                if ev.touches().length() != 1 {
                    swipe_start.set(None);
                    return;
                }
                let is_mobile = web_sys::window()
                    .and_then(|w| w.inner_width().ok())
                    .and_then(|v| v.as_f64())
                    .map(|w| w <= 960.0)
                    .unwrap_or(false);
                if !is_mobile
                    || ctx.mobile_drawer_open.get_untracked()
                    || ctx.cmd_open.get_untracked()
                    || ctx.profile_modal_open.get_untracked()
                    || ctx.share_modal.get_untracked().is_some()
                    || current_mobile_tab_index(&ctx.path.get_untracked()).is_none()
                    || should_ignore_horizontal_swipe(&ev)
                {
                    swipe_start.set(None);
                    return;
                }
                if let Some(touch) = ev.touches().get(0) {
                    swipe_start.set(Some((touch.client_x() as f64, touch.client_y() as f64)));
                }
            };

            let on_touch_end = move |ev: web_sys::TouchEvent| {
                let Some((sx, sy)) = swipe_start.get_untracked() else {
                    return;
                };
                swipe_start.set(None);
                let Some(touch) = ev.changed_touches().get(0) else {
                    return;
                };
                let dx = (touch.client_x() as f64) - sx;
                let dy = (touch.client_y() as f64) - sy;
                if dx.abs() < 64.0 || dx.abs() <= dy.abs() * 1.4 {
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
                            on:touchend=on_touch_end
                        >
                            {move || {
                                let route = ctx.path.get();
                                let dir = swipe_dir.get_untracked();
                                if route == "/" {
                                    view! { <div class="wh-page-enter" data-swipe=dir><DashboardPage /></div> }.into_any()
                                } else if route.starts_with("/tools") {
                                    view! { <div class="wh-page-enter" data-swipe=dir><ToolsHubPage /></div> }.into_any()
                                } else if route.starts_with("/extensions") {
                                    view! { <div class="wh-page-enter" data-swipe=dir><ExtensionsPage /></div> }.into_any()
                                } else if route.starts_with("/settings") {
                                    view! { <div class="wh-page-enter" data-swipe=dir><SettingsPage /></div> }.into_any()
                                } else if route.starts_with("/admin") {
                                    view! { <div class="wh-page-enter" data-swipe=dir><AdminManagementPage /></div> }.into_any()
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
                                        <div class="wh-page-enter" data-swipe=dir>
                                            <IsolatedLegacyIsland
                                                container_id="windhub-files-sdk-slot"
                                                route_key="files"
                                            />
                                        </div>
                                    }
                                    .into_any()
                                } else if route.starts_with("/p2p") {
                                    view! {
                                        <div class="wh-page-enter" data-swipe=dir>
                                            <IsolatedLegacyIsland
                                                container_id="windhub-p2p-sdk-slot"
                                                route_key="p2p"
                                            />
                                        </div>
                                    }
                                    .into_any()
                                } else {
                                    view! { <div class="wh-page-enter" data-swipe=dir><DashboardPage /></div> }.into_any()
                                }
                            }}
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
