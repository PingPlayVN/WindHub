//! Playful Premium System Settings (`/settings`) — Full Parity with original `SettingsPage`:
//! 1. Pure Black × Vibrant Orange #FF6A00 Theme, Subtle Glass, 3-Level Motion (`full` / `subtle` / `reduced`) + Reset Default
//! 2. Account, Avatar, Admin Badge, Entertainment Wallet Xu Balance & Copy UID
//! 3. P2P Share Device Name (`windhub-p2p-device-name`) & PWA Standalone Install

use crate::{
    bridge::{
        copy_to_clipboard, fetch_web_push_state, ls_get, ls_set, prompt_pwa_install,
        reset_appearance_settings, set_theme_settings, sign_in_google, sign_out_user,
        subscribe_web_push, unsubscribe_web_push, WebPushStateSnapshot,
    },
    icons::Icon,
    shell::format_vn_number,
    state::AppContext,
};
use leptos::{prelude::*, task::spawn_local};

const P2P_DEVICE_NAME_KEY: &str = "windhub-p2p-device-name";

#[component]
pub fn SettingsPage() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let p2p_name = RwSignal::new(ls_get(P2P_DEVICE_NAME_KEY).unwrap_or_default());
    let copied_uid = RwSignal::new(false);
    let saved_p2p_flash = RwSignal::new(false);
    let push_state = RwSignal::new(WebPushStateSnapshot::default());
    let push_busy = RwSignal::new(false);

    Effect::new(move |_| {
        spawn_local(async move {
            push_state.set(fetch_web_push_state().await);
        });
    });

    let apply_mode = move |mode: &'static str| {
        let cur = ctx.theme.get_untracked();
        let next = set_theme_settings(mode, cur.liquid_glass, &cur.motion_level, cur.mobile_swipe);
        ctx.theme.set(next);
        ctx.toast("success", format!("Đã chuyển chế độ giao diện: {}", mode));
    };

    let toggle_glass = move |_| {
        let cur = ctx.theme.get_untracked();
        let next = set_theme_settings(
            &cur.theme_mode,
            !cur.liquid_glass,
            &cur.motion_level,
            cur.mobile_swipe,
        );
        ctx.theme.set(next);
    };

    let set_motion = move |level: &'static str| {
        let cur = ctx.theme.get_untracked();
        let next = set_theme_settings(&cur.theme_mode, cur.liquid_glass, level, cur.mobile_swipe);
        ctx.theme.set(next);
    };

    let toggle_mobile_swipe = move |_| {
        let cur = ctx.theme.get_untracked();
        let next = set_theme_settings(
            &cur.theme_mode,
            cur.liquid_glass,
            &cur.motion_level,
            !cur.mobile_swipe,
        );
        ctx.theme.set(next);
    };

    let on_reset_appearance = move |_| {
        let next = reset_appearance_settings();
        ctx.theme.set(next);
        ctx.toast("success", "Đã khôi phục giao diện Đen Tuyền × Cam Rực mặc định!");
    };

    let on_save_p2p_name = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let cleaned: String = p2p_name
            .get_untracked()
            .trim()
            .chars()
            .take(32)
            .collect();
        if cleaned.is_empty() {
            ctx.toast("error", "Vui lòng nhập tên thiết bị P2P hợp lệ.");
            return;
        }
        ls_set(P2P_DEVICE_NAME_KEY, &cleaned);
        p2p_name.set(cleaned.clone());
        saved_p2p_flash.set(true);
        ctx.toast("success", format!("Đã lưu tên thiết bị P2P: {}", cleaned));
    };

    view! {
        <div style="max-width:880px;display:flex;flex-direction:column;gap:20px;">
            <div class="wh-stagger" style="--i:0;display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px;">
                <div>
                    <span class="wh-badge wh-badge-solid-orange">
                        <Icon name="sliders" size=11 />
                        <span>"SYSTEM PREFERENCES"</span>
                    </span>
                    <h1 style="margin:9px 0 4px;font-family:var(--wh-font-display);font-size:22px;font-weight:800;letter-spacing:-0.025em;">
                        "Cài đặt hệ thống"
                    </h1>
                    <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;">
                        "Cá nhân hóa chủ đề Đen Tuyền × Cam Rực #FF6A00, chuyển động đàn hồi, tài khoản ví xu và định danh thiết bị P2P."
                    </p>
                </div>

                <button
                    type="button"
                    class="wh-btn wh-btn-sm"
                    on:click=on_reset_appearance
                >
                    <Icon name="rotate-ccw" size=13 />
                    <span>"Đặt lại mặc định"</span>
                </button>
            </div>

            {/* 1. Theme & Surface */}
            <section class="wh-card wh-stagger" style="--i:1;padding:22px;display:flex;flex-direction:column;gap:18px;">
                <div style="border-bottom:1px solid var(--wh-border-subtle);padding-bottom:13px;">
                    <h2 style="margin:0;font-size:15.5px;font-weight:800;">"Chủ đề & Bề mặt hiển thị"</h2>
                    <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Đồng bộ tức thì trên toàn bộ không gian làm việc và lưu cục bộ trong trình duyệt."
                    </p>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 210px), 1fr));gap:12px;">
                    {[
                        ("dark", "Pure Black × Orange", "Nền đen tuyền #000000 & cam thương hiệu #FF6A00", "#000000", "#ff6a00"),
                        ("light", "Crisp Light × Orange", "Nền sáng sắc nét #FAFAFA & điểm nhấn cam #FF6A00", "#fafafa", "#ff6a00"),
                        ("system", "Đồng bộ Thiết bị", "Tự động chuyển theo giao diện hệ điều hành", "#171717", "#ff8a24"),
                    ]
                    .into_iter()
                    .map(|(mode, title, desc, bg_swatch, accent_swatch)| {
                        view! {
                            <button
                                type="button"
                                class="wh-card-interactive"
                                on:click=move |_| apply_mode(mode)
                                style=move || {
                                    let active = ctx.theme.get().theme_mode == mode;
                                    format!(
                                        "text-align:left;padding:15px 16px;border-radius:var(--wh-radius-md);cursor:pointer;background:{};border:1.5px solid {};color:var(--wh-text-primary);display:flex;flex-direction:column;gap:10px;",
                                        if active { "var(--wh-orange-soft)" } else { "var(--wh-elevated-black)" },
                                        if active { "var(--wh-orange)" } else { "var(--wh-border-default)" }
                                    )
                                }
                            >
                                <div style="display:flex;align-items:center;justify-content:space-between;">
                                    <div style="display:inline-flex;align-items:center;gap:6px;">
                                        <span style=format!("width:18px;height:18px;border-radius:6px;background:{};border:1px solid rgba(255,255,255,0.22);display:inline-block;", bg_swatch) />
                                        <span style=format!("width:18px;height:18px;border-radius:6px;background:{};display:inline-block;", accent_swatch) />
                                    </div>
                                    <Show when=move || ctx.theme.get().theme_mode == mode>
                                        <span class="wh-badge wh-badge-solid-orange">
                                            <Icon name="check" size=11 />
                                            <span>"ĐANG DÙNG"</span>
                                        </span>
                                    </Show>
                                </div>

                                <div>
                                    <div style="font-weight:800;font-size:13.5px;margin-bottom:3px;">{title}</div>
                                    <div style="font-size:11.5px;color:var(--wh-text-secondary);line-height:1.48;">
                                        {desc}
                                    </div>
                                </div>
                            </button>
                        }
                    })
                    .collect_view()}
                </div>

                <div class="wh-surface-inset" style="padding:14px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                    <div>
                        <div style="font-weight:800;font-size:13.5px;">"Hiệu ứng kính mờ thanh tiêu đề (Liquid / Subtle Glass)"</div>
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            "Áp dụng lớp lọc mờ quang học nhẹ trên thanh điều hướng trên cùng khi cuộn trang."
                        </div>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        class=move || if ctx.theme.get().liquid_glass { "wh-switch is-checked" } else { "wh-switch" }
                        aria-label="Hiệu ứng kính mờ thanh tiêu đề"
                        aria-checked=move || if ctx.theme.get().liquid_glass { "true" } else { "false" }
                        data-checked=move || if ctx.theme.get().liquid_glass { "true" } else { "false" }
                        on:click=toggle_glass
                    >
                        <span class="wh-switch-thumb" />
                    </button>
                </div>

                <div class="wh-surface-inset" style="padding:14px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                    <div>
                        <div style="font-weight:800;font-size:13.5px;">"Vuốt ngang chuyển tab (Mobile)"</div>
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            "Vuốt trái/phải trên điện thoại để kéo chuyển nhanh giữa các tab chính."
                        </div>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        class=move || if ctx.theme.get().mobile_swipe { "wh-switch is-checked" } else { "wh-switch" }
                        aria-label="Vuốt ngang chuyển tab trên mobile"
                        aria-checked=move || if ctx.theme.get().mobile_swipe { "true" } else { "false" }
                        data-checked=move || if ctx.theme.get().mobile_swipe { "true" } else { "false" }
                        on:click=toggle_mobile_swipe
                    >
                        <span class="wh-switch-thumb" />
                    </button>
                </div>

                <div class="wh-surface-inset" style="padding:14px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                    <div>
                        <div style="font-weight:800;font-size:13.5px;">"Phản hồi chuyển động đàn hồi (Playful Spring Motion)"</div>
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            "3 cấp độ chuyển động đồng bộ giữa giao diện Leptos WASM và các phân hệ React."
                        </div>
                    </div>
                    <div class="wh-tabs">
                        {[
                            ("full", "Đầy đủ"),
                            ("subtle", "Tinh giản"),
                            ("reduced", "Tối giản"),
                        ]
                        .into_iter()
                        .map(|(lvl, lbl)| {
                            view! {
                                <button
                                    type="button"
                                    class="wh-tab"
                                    data-active=move || if ctx.theme.get().motion_level == lvl { "true" } else { "false" }
                                    on:click=move |_| set_motion(lvl)
                                >
                                    {lbl}
                                </button>
                            }
                        })
                        .collect_view()}
                    </div>
                </div>
            </section>

            {/* 2. Firebase Account, Wallet Balance & UID */}
            <section class="wh-card wh-stagger" style="--i:2;padding:22px;display:flex;flex-direction:column;gap:14px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                    <div>
                        <h2 style="margin:0;font-size:15.5px;font-weight:800;">"Tài khoản & Đồng bộ Đám mây"</h2>
                        <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                            "Kết nối Google OAuth 2.0 để xác thực quyền quản trị viên, Locket Auto Streak và bảo toàn ví xu giải trí."
                        </p>
                    </div>
                    <span class="wh-badge wh-badge-orange">"Firebase Auth"</span>
                </div>

                {move || {
                    let auth = ctx.auth.get();
                    if auth.signed_in {
                        let uid = auth.uid.clone();
                        let uid_copy = uid.clone();
                        view! {
                            <div style="display:flex;flex-direction:column;gap:12px;">
                                <div
                                    class="wh-surface-inset"
                                    style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:15px 16px;"
                                >
                                    <div style="display:flex;align-items:center;gap:12px;min-width:0;">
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
                                                    {auth
                                                        .display_name
                                                        .chars()
                                                        .next()
                                                        .unwrap_or('W')
                                                        .to_uppercase()
                                                        .to_string()}
                                                </span>
                                            }.into_any()
                                        }}
                                        <div style="min-width:0;">
                                            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
                                                <span style="font-weight:800;font-size:14.5px;color:var(--wh-text-primary);">
                                                    {if auth.display_name.is_empty() { "Người dùng WindHub".to_string() } else { auth.display_name.clone() }}
                                                </span>
                                                <Show when=move || auth.is_admin>
                                                    <span class="wh-badge wh-badge-solid-orange">
                                                        <Icon name="shield" size=11 />
                                                        <span>"Quản trị viên"</span>
                                                    </span>
                                                </Show>
                                            </div>
                                            <div class="wh-mono" style="font-size:11.5px;color:var(--wh-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                {auth.email}
                                            </div>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-danger wh-btn-sm"
                                        on:click=move |_| {
                                            spawn_local(async move {
                                                if let Ok(snap) = sign_out_user().await {
                                                    ctx.auth.set(snap);
                                                    ctx.toast("info", "Đã đăng xuất khỏi hệ thống.");
                                                }
                                            });
                                        }
                                    >
                                        <Icon name="log-out" size=14 />
                                        <span>"Đăng xuất"</span>
                                    </button>
                                </div>

                                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 220px), 1fr));gap:10px;">
                                    <div class="wh-surface-inset" style="padding:12px 15px;display:flex;align-items:center;gap:11px;border-color:var(--wh-orange-border);">
                                        <span style="color:var(--wh-orange);display:inline-flex;">
                                            <Icon name="coins" size=19 />
                                        </span>
                                        <div>
                                            <div class="wh-mono" style="font-size:10px;font-weight:800;color:var(--wh-text-secondary);">"VÍ XU GIẢI TRÍ"</div>
                                            <div class="wh-mono" style="font-size:14.5px;font-weight:800;color:var(--wh-orange);">
                                                {format!("{} xu", format_vn_number(auth.wallet_balance))}
                                            </div>
                                        </div>
                                    </div>

                                    {if !uid.is_empty() {
                                        view! {
                                            <div class="wh-surface-inset" style="padding:12px 15px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                                                <div style="min-width:0;">
                                                    <div class="wh-mono" style="font-size:10px;font-weight:800;color:var(--wh-text-secondary);">"MÃ ĐỊNH DANH UID"</div>
                                                    <div class="wh-mono" style="font-size:12px;color:var(--wh-text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                        {uid}
                                                    </div>
                                                </div>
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
                                            </div>
                                        }.into_any()
                                    } else {
                                        view! { <span /> }.into_any()
                                    }}
                                </div>
                            </div>
                        }
                        .into_any()
                    } else {
                        view! {
                            <div
                                class="wh-surface-inset"
                                style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:15px 16px;"
                            >
                                <div>
                                    <div style="font-size:13.5px;font-weight:700;color:var(--wh-text-primary);">
                                        "Bạn chưa đăng nhập tài khoản"
                                    </div>
                                    <div style="font-size:12px;color:var(--wh-text-secondary);">
                                        "Đăng nhập Google để mở khóa đồng bộ ví xu, Locket Auto Streak và quyền quản trị tệp tin."
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-primary"
                                    on:click=move |_| {
                                        spawn_local(async move {
                                            match sign_in_google().await {
                                                Ok(snap) => {
                                                    ctx.auth.set(snap);
                                                    ctx.toast("success", "Đăng nhập Google thành công!");
                                                }
                                                Err(e) => ctx.toast("error", e),
                                            }
                                        });
                                    }
                                >
                                    <Icon name="log-in" size=14 />
                                    <span>"Đăng nhập với Google"</span>
                                </button>
                            </div>
                        }
                        .into_any()
                    }
                }}
            </section>

            {/* 3. Device, P2P Share Name & PWA Application (Restored from original SettingsPage!) */}
            <section class="wh-card wh-stagger" style="--i:3;padding:22px;display:flex;flex-direction:column;gap:16px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:13px;">
                    <div>
                        <h2 style="margin:0;font-size:15.5px;font-weight:800;">"Thiết bị, P2P Share & Ứng dụng PWA"</h2>
                        <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                            "Cấu hình tên hiển thị khi ghép nối WebRTC trực tiếp và trạng thái cài đặt ngoại tuyến."
                        </p>
                    </div>
                    <span class="wh-badge">"WebRTC · PWA"</span>
                </div>

                <form
                    on:submit=on_save_p2p_name
                    style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px;"
                >
                    <label style="flex:1;min-width:min(100%, 220px);display:flex;flex-direction:column;gap:6px;">
                        <span style="font-size:12.5px;font-weight:700;">"Tên thiết bị hiển thị trong mạng P2P Share"</span>
                        <input
                            type="text"
                            maxlength=32
                            class="wh-input"
                            placeholder="Ví dụ: Laptop Phong, iPhone 16 Pro..."
                            prop:value=move || p2p_name.get()
                            on:input=move |ev| {
                                p2p_name.set(event_target_value(&ev));
                                saved_p2p_flash.set(false);
                            }
                        />
                    </label>
                    <button
                        type="submit"
                        class=move || if saved_p2p_flash.get() { "wh-btn wh-btn-primary wh-celebrate" } else { "wh-btn" }
                    >
                        <Icon name=Signal::derive(move || if saved_p2p_flash.get() { "check" } else { "laptop" }) size=15 />
                        <span>{move || if saved_p2p_flash.get() { "Đã lưu tên thiết bị" } else { "Lưu tên thiết bị" }}</span>
                    </button>
                </form>

                <div class="wh-surface-inset" style="padding:14px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                    <div style="display:flex;align-items:center;gap:11px;">
                        <span class="wh-icon-emblem" style="width:38px;height:38px;">
                            <Icon name="smartphone" size=18 />
                        </span>
                        <div>
                            <div style="font-weight:800;font-size:13.5px;">"Ứng dụng Web tiến bộ (PWA)"</div>
                            <div style="font-size:12px;color:var(--wh-text-secondary);">
                                {move || if ctx.pwa_state.get().is_installed {
                                    "WindHub đã được cài đặt độc lập trên thiết bị này."
                                } else {
                                    "Cài đặt WindHub lên màn hình chính để mở toàn màn hình tốc độ cao."
                                }}
                            </div>
                        </div>
                    </div>

                    <Show when=move || !ctx.pwa_state.get().is_installed>
                        <button
                            type="button"
                            class="wh-btn wh-btn-primary wh-btn-sm"
                            on:click=move |_| {
                                let pwa = ctx.pwa_state.get_untracked();
                                if pwa.can_install {
                                    spawn_local(async move {
                                        if prompt_pwa_install().await == "accepted" {
                                            ctx.toast("success", "Đã cài đặt WindHub!");
                                        }
                                    });
                                } else {
                                    ctx.install_help_open.set(true);
                                }
                            }
                        >
                            <Icon name="download" size=14 />
                            <span>"Cài đặt ngay"</span>
                        </button>
                    </Show>
                </div>

                {/* Real-time Web Push Notification Toggle */}
                <div class="wh-surface-inset" style="padding:14px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                    <div style="display:flex;align-items:center;gap:11px;min-width:220px;flex:1;">
                        <span class="wh-icon-emblem" style="width:38px;height:38px;">
                            <Icon name="bell" size=18 />
                        </span>
                        <div>
                            <div style="font-weight:800;font-size:13.5px;">"Thông báo cập nhật Realtime (Web Push)"</div>
                            <div style="font-size:12px;color:var(--wh-text-secondary);line-height:1.45;">
                                {move || {
                                    let st = push_state.get();
                                    if !st.supported {
                                        "Trên iPhone/iPad: bấm Chia sẻ → Thêm vào Màn hình chính (PWA) để bật thông báo nền.".to_string()
                                    } else if st.subscribed {
                                        "Đang bật: điện thoại sẽ báo ngay khi WindHub có bản cập nhật mới (kể cả khi tắt web).".to_string()
                                    } else if st.permission == "denied" {
                                        "Quyền thông báo đang bị chặn trong cài đặt trình duyệt.".to_string()
                                    } else {
                                        "Nhận thông báo đẩy về điện thoại ngay khi có tính năng hoặc game mới.".to_string()
                                    }
                                }}
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        class=move || if push_state.get().subscribed { "wh-btn wh-btn-sm" } else { "wh-btn wh-btn-primary wh-btn-sm" }
                        disabled=move || push_busy.get()
                        on:click=move |_| {
                            if push_busy.get_untracked() {
                                return;
                            }
                            let cur = push_state.get_untracked();
                            push_busy.set(true);
                            spawn_local(async move {
                                if cur.subscribed {
                                    let res = unsubscribe_web_push().await;
                                    if res.ok {
                                        ctx.toast("info", "Đã tắt thông báo cập nhật trên thiết bị này.");
                                    } else if !res.error.is_empty() {
                                        ctx.toast("error", res.error);
                                    }
                                } else {
                                    let res = subscribe_web_push().await;
                                    if res.ok {
                                        ctx.toast("success", "Đã bật thông báo cập nhật Realtime!");
                                    } else if !res.error.is_empty() {
                                        ctx.toast("error", res.error);
                                    }
                                }
                                push_state.set(fetch_web_push_state().await);
                                push_busy.set(false);
                            });
                        }
                    >
                        <Icon name="bell" size=14 />
                        <span>
                            {move || if push_busy.get() {
                                "Đang xử lý..."
                            } else if push_state.get().subscribed {
                                "Tắt thông báo"
                            } else {
                                "Bật thông báo"
                            }}
                        </span>
                    </button>
                </div>
            </section>
        </div>
    }
}
