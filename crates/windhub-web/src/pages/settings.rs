//! System Settings (`/settings`) — Theme, Subtle Glass, Motion, and Firebase Account Control.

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
        <div style="max-width:860px;display:flex;flex-direction:column;gap:20px;">
            <div>
                <span class="wh-badge wh-badge-orange">"SYSTEM PREFERENCES"</span>
                <h1 style="margin:8px 0 4px;font-size:20px;font-weight:700;letter-spacing:-0.02em;">
                    "Cài đặt hệ thống"
                </h1>
                <p style="margin:0;color:var(--wh-text-secondary);font-size:13px;">
                    "Quản lý chủ đề màu sắc Obsidian/Orange, độ trong suốt thanh điều hướng, chuyển động giao diện và tài khoản đồng bộ."
                </p>
            </div>

            {/* 1. Theme & Surface */}
            <section class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:16px;">
                <div style="border-bottom:1px solid var(--wh-border-subtle);padding-bottom:12px;">
                    <h2 style="margin:0;font-size:14.5px;font-weight:600;">"Chủ đề & Bề mặt hiển thị"</h2>
                    <p style="margin:4px 0 0;font-size:12px;color:var(--wh-text-secondary);">
                        "Đồng bộ tức thì trên toàn bộ không gian làm việc và lưu cục bộ trong trình duyệt."
                    </p>
                </div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:10px;">
                    {[
                        ("dark", "Obsidian Dark", "Nền đen #111214 & điểm nhấn cam #F07832"),
                        ("light", "Architectural Light", "Nền giấy sáng #F5F5F3 & mực đen sắc nét"),
                        ("system", "Theo thiết bị", "Tự động chuyển theo cài đặt hệ điều hành"),
                    ]
                    .into_iter()
                    .map(|(mode, title, desc)| {
                        view! {
                            <button
                                type="button"
                                on:click=move |_| apply_mode(mode)
                                style=move || {
                                    let active = ctx.theme.get().theme_mode == mode;
                                    format!(
                                        "text-align:left;padding:13px 14px;border-radius:var(--wh-radius-md);cursor:pointer;background:{};border:1px solid {};color:var(--wh-text-primary);",
                                        if active { "var(--wh-accent-subtle)" } else { "var(--wh-bg-canvas)" },
                                        if active { "var(--wh-accent)" } else { "var(--wh-border-default)" }
                                    )
                                }
                            >
                                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                                    <span style="font-weight:600;font-size:13px;">{title}</span>
                                    <Show when=move || ctx.theme.get().theme_mode == mode>
                                        <span style="color:var(--wh-accent);"><Icon name="check" size=14 /></span>
                                    </Show>
                                </div>
                                <div style="font-size:11.5px;color:var(--wh-text-secondary);line-height:1.45;">
                                    {desc}
                                </div>
                            </button>
                        }
                    })
                    .collect_view()}
                </div>

                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding-top:6px;">
                    <div>
                        <div style="font-weight:600;font-size:13px;">"Hiệu ứng kính mờ tinh tế (Subtle Glass)"</div>
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            "Áp dụng lớp lọc mờ nhẹ trên thanh tiêu đề trên cùng và thanh điều hướng di động."
                        </div>
                    </div>
                    <button
                        type="button"
                        class=move || if ctx.theme.get().liquid_glass { "wh-btn wh-btn-primary" } else { "wh-btn" }
                        on:click=toggle_glass
                    >
                        {move || if ctx.theme.get().liquid_glass { "Đang bật" } else { "Đang tắt" }}
                    </button>
                </div>

                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--wh-border-subtle);padding-top:14px;">
                    <div>
                        <div style="font-weight:600;font-size:13px;">"Mức độ chuyển động (Motion)"</div>
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            "Giảm thiểu chuyển động để tối ưu tốc độ phản hồi trên thiết bị cấu hình thấp."
                        </div>
                    </div>
                    <div style="display:flex;gap:6px;">
                        <button
                            type="button"
                            class=move || if ctx.theme.get().motion_level != "reduced" { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
                            on:click=move |_| set_motion("full")
                        >
                            "Tiêu chuẩn"
                        </button>
                        <button
                            type="button"
                            class=move || if ctx.theme.get().motion_level == "reduced" { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
                            on:click=move |_| set_motion("reduced")
                        >
                            "Tối giản"
                        </button>
                    </div>
                </div>
            </section>

            {/* 2. Firebase Account & Security */}
            <section class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:14px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                    <div>
                        <h2 style="margin:0;font-size:14.5px;font-weight:600;">"Tài khoản WindHub & Xác thực"</h2>
                        <p style="margin:4px 0 0;font-size:12px;color:var(--wh-text-secondary);">
                            "Dùng chung phiên Firebase Authentication cho Quản lý Tệp, Locket Auto Streak và Khu vực Giải trí."
                        </p>
                    </div>
                    <span class="wh-badge">"Firebase Auth"</span>
                </div>

                {move || {
                    let auth = ctx.auth.get();
                    if auth.signed_in {
                        view! {
                            <div
                                style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:14px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);"
                            >
                                <div>
                                    <div style="font-weight:600;font-size:13.5px;color:var(--wh-text-primary);">
                                        {if auth.display_name.is_empty() { "Người dùng WindHub".to_string() } else { auth.display_name.clone() }}
                                    </div>
                                    <div class="wh-mono" style="font-size:11.5px;color:var(--wh-text-secondary);">
                                        {auth.email}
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
                                style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:14px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);"
                            >
                                <span style="font-size:12.5px;color:var(--wh-text-secondary);">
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
                                                    ctx.toast("success", "Đăng nhập Google thành công.");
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
