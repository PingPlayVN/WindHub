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
            view! {
                <div class="wh-shell">
                    <DesktopSidebar />
                    <MobileSlideDrawer />
                    <div class="wh-main-col">
                        <TopCommandBar />
                        <WebPushPromptBanner />
                        <main class="wh-workspace">
                            {move || {
                                let route = ctx.path.get();
                                if route == "/" {
                                    view! { <div class="wh-page-enter"><DashboardPage /></div> }.into_any()
                                } else if route.starts_with("/tools") {
                                    view! { <div class="wh-page-enter"><ToolsHubPage /></div> }.into_any()
                                } else if route.starts_with("/extensions") {
                                    view! { <div class="wh-page-enter"><ExtensionsPage /></div> }.into_any()
                                } else if route.starts_with("/settings") {
                                    view! { <div class="wh-page-enter"><SettingsPage /></div> }.into_any()
                                } else if route.starts_with("/admin") {
                                    view! { <div class="wh-page-enter"><AdminManagementPage /></div> }.into_any()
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
                                        <div class="wh-page-enter">
                                            <IsolatedLegacyIsland
                                                container_id="windhub-files-sdk-slot"
                                                route_key="files"
                                            />
                                        </div>
                                    }
                                    .into_any()
                                } else if route.starts_with("/p2p") {
                                    view! {
                                        <div class="wh-page-enter">
                                            <IsolatedLegacyIsland
                                                container_id="windhub-p2p-sdk-slot"
                                                route_key="p2p"
                                            />
                                        </div>
                                    }
                                    .into_any()
                                } else {
                                    view! { <div class="wh-page-enter"><DashboardPage /></div> }.into_any()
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
