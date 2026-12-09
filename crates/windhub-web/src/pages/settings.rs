//! Playful Premium System Settings (`/settings`) — Pure Black × Vibrant Orange #FF6A00, Tactile Switches & Account Control.

use crate::{
    bridge::{set_theme_settings, sign_in_google, sign_out_user},
    icons::Icon,
    state::AppContext,
};
use leptos::{prelude::*, task::spawn_local};

#[component]
pub fn SettingsPage() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    let apply_mode = move |mode: &'static str| {
        let cur = ctx.theme.get_untracked();
        let next = set_theme_settings(mode, cur.liquid_glass, &cur.motion_level);
        ctx.theme.set(next);
        ctx.toast("success", format!("Đã chuyển chế độ giao diện: {}", mode));
    };

    let toggle_glass = move |_| {
        let cur = ctx.theme.get_untracked();
        let next = set_theme_settings(&cur.theme_mode, !cur.liquid_glass, &cur.motion_level);
        ctx.theme.set(next);
    };

    let set_motion = move |level: &'static str| {
        let cur = ctx.theme.get_untracked();
        let next = set_theme_settings(&cur.theme_mode, cur.liquid_glass, level);
        ctx.theme.set(next);
    };

    view! {
        <div style="max-width:880px;display:flex;flex-direction:column;gap:20px;">
            <div class="wh-stagger" style="--i:0;">
                <span class="wh-badge wh-badge-solid-orange">
                    <Icon name="sliders" size=11 />
                    <span>"SYSTEM PREFERENCES"</span>
                </span>
                <h1 style="margin:9px 0 4px;font-family:var(--wh-font-display);font-size:22px;font-weight:800;letter-spacing:-0.025em;">
                    "Cài đặt hệ thống"
                </h1>
                <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;">
                    "Quản lý chủ đề màu sắc Đen Tuyền #000000 × Cam Rực #FF6A00, độ trong suốt thanh tiêu đề, chuyển động đàn hồi và tài khoản đồng bộ."
                </p>
            </div>

            {/* 1. Theme & Surface */}
            <section class="wh-card wh-stagger" style="--i:1;padding:22px;display:flex;flex-direction:column;gap:18px;">
                <div style="border-bottom:1px solid var(--wh-border-subtle);padding-bottom:13px;">
                    <h2 style="margin:0;font-size:15.5px;font-weight:800;">"Chủ đề & Bề mặt hiển thị"</h2>
                    <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Đồng bộ tức thì trên toàn bộ không gian làm việc và lưu cục bộ trong trình duyệt."
                    </p>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));gap:12px;">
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
                        <div style="font-weight:800;font-size:13.5px;">"Hiệu ứng kính mờ thanh tiêu đề (Subtle Glass)"</div>
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            "Áp dụng lớp lọc mờ nhẹ trên thanh điều hướng trên cùng khi cuộn trang."
                        </div>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        class="wh-switch"
                        aria-label="Hiệu ứng kính mờ thanh tiêu đề"
                        attr:aria-checked=move || if ctx.theme.get().liquid_glass { "true" } else { "false" }
                        attr:data-checked=move || if ctx.theme.get().liquid_glass { "true" } else { "false" }
                        on:click=toggle_glass
                    >
                        <span class="wh-switch-thumb" />
                    </button>
                </div>

                <div class="wh-surface-inset" style="padding:14px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                    <div>
                        <div style="font-weight:800;font-size:13.5px;">"Phản hồi chuyển động đàn hồi (Playful Spring Motion)"</div>
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            "Tùy chọn độ nảy vật lý của nút bấm, thẻ Bento và cửa sổ nổi."
                        </div>
                    </div>
                    <div class="wh-tabs">
                        <button
                            type="button"
                            class="wh-tab"
                            attr:data-active=move || if ctx.theme.get().motion_level != "reduced" { "true" } else { "false" }
                            on:click=move |_| set_motion("standard")
                        >
                            "Đàn hồi tiêu chuẩn"
                        </button>
                        <button
                            type="button"
                            class="wh-tab"
                            attr:data-active=move || if ctx.theme.get().motion_level == "reduced" { "true" } else { "false" }
                            on:click=move |_| set_motion("reduced")
                        >
                            "Giảm chuyển động"
                        </button>
                    </div>
                </div>
            </section>

            {/* 2. Firebase Account & Security */}
            <section class="wh-card wh-stagger" style="--i:2;padding:22px;display:flex;flex-direction:column;gap:14px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                    <div>
                        <h2 style="margin:0;font-size:15.5px;font-weight:800;">"Tài khoản WindHub & Xác thực"</h2>
                        <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                            "Dùng chung phiên Firebase Authentication cho Quản lý Tệp, Locket Auto Streak và Khu vực Giải trí."
                        </p>
                    </div>
                    <span class="wh-badge wh-badge-orange">"Firebase Auth"</span>
                </div>

                {move || {
                    let auth = ctx.auth.get();
                    if auth.signed_in {
                        view! {
                            <div
                                class="wh-surface-inset"
                                style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:15px 16px;"
                            >
                                <div style="display:flex;align-items:center;gap:11px;">
                                    <span class="wh-brand-mark">
                                        {auth
                                            .display_name
                                            .chars()
                                            .next()
                                            .unwrap_or('W')
                                            .to_uppercase()
                                            .to_string()}
                                    </span>
                                    <div>
                                        <div style="font-weight:800;font-size:14px;color:var(--wh-text-primary);">
                                            {if auth.display_name.is_empty() { "Người dùng WindHub".to_string() } else { auth.display_name.clone() }}
                                        </div>
                                        <div class="wh-mono" style="font-size:11.5px;color:var(--wh-text-secondary);">
                                            {auth.email}
                                        </div>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    class="wh-btn wh-btn-danger"
                                    on:click=move |_| {
                                        spawn_local(async move {
                                            if let Ok(snap) = sign_out_user().await {
                                                ctx.auth.set(snap);
                                                ctx.toast("info", "Đã đăng xuất tài khoản.");
                                            }
                                        });
                                    }
                                >
                                    <Icon name="log-out" size=14 />
                                    <span>"Đăng xuất"</span>
                                </button>
                            </div>
                        }
                        .into_any()
                    } else {
                        view! {
                            <div
                                class="wh-surface-inset"
                                style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:15px 16px;"
                            >
                                <span style="font-size:13px;color:var(--wh-text-secondary);">
                                    "Bạn chưa đăng nhập tài khoản Google."
                                </span>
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
        </div>
    }
}
