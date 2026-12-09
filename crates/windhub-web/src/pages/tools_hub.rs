//! Playful Premium Tools Hub (`/tools`) & Native Rust/WASM Tool Workspaces:
//! 1. Casio fx-580VN X Spell (`windhub_core::casio`)
//! 2. Image -> ASCII Studio (`windhub_core::ascii`)
//! 3. Vocabulary Practice (`windhub_core::vocab`, localStorage-compatible)

use crate::{
    bridge::{
        copy_to_clipboard, download_text_blob, export_ascii_canvas_png, ls_get, ls_set,
        sample_image_to_rgba,
    },
    icons::Icon,
    state::AppContext,
};
use leptos::{prelude::*, task::spawn_local};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsCast;
use windhub_core::{
    ascii::{render_ascii_art, AsciiRenderOutput, AsciiRenderSettings},
    casio::{compile_casio_580_inj, compile_casio_580_var},
    vocab::{is_answer_correct, parse_vocabulary_text},
};

struct ToolCardMeta {
    id: &'static str,
    title: &'static str,
    subtitle: &'static str,
    category: &'static str,
    category_label: &'static str,
    badge: &'static str,
    runtime_note: &'static str,
    icon: &'static str,
}

const TOOL_CATALOG: &[ToolCardMeta] = &[
    ToolCardMeta {
        id: "Casio580Spell",
        title: "Casio fx-580VN X Spell",
        subtitle: "Biên dịch chuỗi 17 ký tự Basic Overflow (A/B/C), nạp 8 dòng QuickCPY++ tại 0xEA30/0xE9E0 và phân rã mã máy ClassWiz.",
        category: "hardware",
        category_label: "Kỹ thuật & Máy tính",
        badge: "ClassWiz · 0xEA30",
        runtime_note: "Rust WASM · Tức thì",
        icon: "calculator",
    },
    ToolCardMeta {
        id: "ImageArtStudio",
        title: "Image → ASCII Studio",
        subtitle: "Chuyển đổi hình ảnh sang ký tự ASCII, Braille 2x4, Half-Block, Sobel Edge và Floyd–Steinberg Dither trên bộ nhớ phẳng WebAssembly.",
        category: "graphics",
        category_label: "Đồ họa & Ký tự",
        badge: "9 Chế độ Render",
        runtime_note: "Rust WASM · 6x Faster",
        icon: "image",
    },
    ToolCardMeta {
        id: "VocabularyPractice",
        title: "Vocabulary Practice",
        subtitle: "Quản lý đa bảng từ vựng cục bộ, nhập hàng loạt song ngữ tự động nhận diện dấu phân tách và luyện phản xạ chủ động 3 lượt.",
        category: "language",
        category_label: "Học tập & Ngôn ngữ",
        badge: "Active Recall",
        runtime_note: "Rust WASM · LocalStorage",
        icon: "book",
    },
];

fn extract_open_param(search: &str) -> Option<String> {
    let q = search.trim_start_matches('?');
    for pair in q.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == "open" && !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    None
}

#[component]
pub fn ToolsHubPage() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let filter_cat = RwSignal::new("all".to_string());
    let search_q = RwSignal::new(String::new());
    let active_tool = RwSignal::new(extract_open_param(&ctx.query.get_untracked()));

    Effect::new(move |_| {
        let q = ctx.query.get();
        if let Some(open_id) = extract_open_param(&q) {
            active_tool.set(Some(open_id));
        }
    });

    let open_workspace = move |tool_id: &'static str, title: &'static str, cat_label: &'static str| {
        ctx.record_tool_open(
            tool_id,
            title,
            cat_label,
            &format!("/tools?open={}", tool_id),
        );
        active_tool.set(Some(tool_id.to_string()));
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:20px;">
            <Show
                when=move || active_tool.get().is_some()
                fallback=move || {
                    view! {
                        <div style="display:flex;flex-direction:column;gap:18px;">
                            <div
                                class="wh-card wh-stagger"
                                style="--i:0;padding:22px 24px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;border-color:var(--wh-orange-border);"
                            >
                                <div style="max-width:640px;">
                                    <span class="wh-badge wh-badge-solid-orange">
                                        <Icon name="zap" size=11 />
                                        <span>"WASM UTILITY SUITE"</span>
                                    </span>
                                    <h1 style="margin:9px 0 5px;font-family:var(--wh-font-display);font-size:22px;font-weight:800;letter-spacing:-0.025em;">
                                        "Trung tâm Công cụ Kỹ thuật & Đồ họa"
                                    </h1>
                                    <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;line-height:1.58;">
                                        "Toàn bộ thuật toán biên dịch mã hex, xử lý điểm ảnh và chấm điểm từ vựng vận hành 100% cục bộ trên nhân Rust WebAssembly."
                                    </p>
                                </div>

                                <div style="min-width:250px;">
                                    <input
                                        type="search"
                                        class="wh-input"
                                        placeholder="Tìm nhanh công cụ..."
                                        prop:value=move || search_q.get()
                                        on:input=move |ev| search_q.set(event_target_value(&ev))
                                    />
                                </div>
                            </div>

                            {/* Segmented Pill Category Tabs */}
                            <div>
                                <div class="wh-tabs" role="tablist" aria-label="Danh mục công cụ">
                                    {[
                                        ("all", "Tất cả công cụ"),
                                        ("hardware", "Kỹ thuật & Máy tính"),
                                        ("graphics", "Đồ họa & Ký tự"),
                                        ("language", "Học tập & Ngôn ngữ"),
                                    ]
                                    .into_iter()
                                    .map(|(id, label)| {
                                        view! {
                                            <button
                                                type="button"
                                                role="tab"
                                                class="wh-tab"
                                                attr:aria-selected=move || if filter_cat.get() == id { "true" } else { "false" }
                                                attr:data-active=move || if filter_cat.get() == id { "true" } else { "false" }
                                                on:click=move |_| filter_cat.set(id.to_string())
                                            >
                                                {label}
                                            </button>
                                        }
                                    })
                                    .collect_view()}
                                </div>
                            </div>

                            {/* Tool Cards Grid */}
                            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(310px, 1fr));gap:14px;">
                                {move || {
                                    let cat = filter_cat.get();
                                    let q = search_q.get().to_lowercase();
                                    TOOL_CATALOG
                                        .iter()
                                        .filter(|t| {
                                            (cat == "all" || t.category == cat)
                                                && (q.is_empty()
                                                    || t.title.to_lowercase().contains(&q)
                                                    || t.subtitle.to_lowercase().contains(&q))
                                        })
                                        .enumerate()
                                        .map(|(idx, t)| {
                                            let id = t.id;
                                            let title = t.title;
                                            let subtitle = t.subtitle;
                                            let cat_label = t.category_label;
                                            let badge = t.badge;
                                            let runtime = t.runtime_note;
                                            let icon = t.icon;
                                            view! {
                                                <article
                                                    class="wh-card wh-card-interactive wh-stagger"
                                                    style=format!("--i:{};padding:22px;display:flex;flex-direction:column;justify-content:space-between;gap:18px;", idx + 1)
                                                    on:click=move |_| open_workspace(id, title, cat_label)
                                                >
                                                    <div style="display:flex;flex-direction:column;gap:14px;">
                                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                                            <span class="wh-icon-emblem">
                                                                <Icon name=icon size=19 />
                                                            </span>
                                                            <span class="wh-badge wh-badge-orange">{badge}</span>
                                                        </div>

                                                        <div>
                                                            <div class="wh-mono" style="font-size:10.5px;font-weight:700;color:var(--wh-orange);text-transform:uppercase;letter-spacing:0.05em;">
                                                                {cat_label}
                                                            </div>
                                                            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 7px;">
                                                                <h2 style="margin:0;font-size:16.5px;font-weight:800;color:var(--wh-text-primary);">
                                                                    {title}
                                                                </h2>
                                                                <span class="wh-arrow-hint">
                                                                    <Icon name="arrow-up-right" size=16 />
                                                                </span>
                                                            </div>
                                                            <p style="margin:0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.58;">
                                                                {subtitle}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--wh-border-subtle);padding-top:13px;">
                                                        <span class="wh-mono" style="font-size:11px;font-weight:600;color:var(--wh-text-secondary);">
                                                            {runtime}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-primary wh-btn-sm"
                                                            on:click=move |ev| {
                                                                ev.stop_propagation();
                                                                open_workspace(id, title, cat_label);
                                                            }
                                                        >
                                                            <span>"Mở công cụ"</span>
                                                            <Icon name="arrow-up-right" size=13 />
                                                        </button>
                                                    </div>
                                                </article>
                                            }
                                        })
                                        .collect_view()
                                }}
                            </div>
                        </div>
                    }
                }
            >
                {move || {
                    let current = active_tool.get().unwrap_or_default();
                    view! {
                        <div class="wh-page-enter" style="display:flex;flex-direction:column;gap:16px;">
                            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-sm"
                                    on:click=move |_| {
                                        active_tool.set(None);
                                        ctx.navigate("/tools");
                                    }
                                >
                                    <Icon name="chevron-left" size=14 />
                                    <span>"Quay lại danh mục Công cụ"</span>
                                </button>
                                <span class="wh-badge wh-badge-solid-orange">
                                    <Icon name="cpu" size=11 />
                                    <span>"RUST WEBASSEMBLY ENGINE"</span>
                                </span>
                            </div>

                            {match current.as_str() {
                                "Casio580Spell" => view! { <CasioSpellWorkspace /> }.into_any(),
                                "ImageArtStudio" => view! { <ImageArtStudioWorkspace /> }.into_any(),
                                "VocabularyPractice" => view! { <VocabularyWorkspace /> }.into_any(),
                                _ => view! { <CasioSpellWorkspace /> }.into_any(),
                            }}
                        </div>
                    }
                }}
            </Show>
        </div>
    }
}

/* ============================================================================
   TOOL 1: CASIO FX-580VN X SPELL (RUST WASM)
   ============================================================================ */

#[component]
fn CasioSpellWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let mode = RwSignal::new("var".to_string()); // "var" | "inj"
    let single_input = RwSignal::new("VIỆT NAM 2026".to_string());
    let multi_input = RwSignal::new("WINDHUB RUST\nCASIO 580VN X\nCLASSWIZ WASM".to_string());
    let copied_flash = RwSignal::new(false);

    let compiled = Memo::new(move |_| {
        if mode.get() == "inj" {
            let lines: Vec<String> = multi_input
                .get()
                .lines()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
            compile_casio_580_inj(&lines)
        } else {
            compile_casio_580_var(&single_input.get())
        }
    });

    view! {
        <div class="wh-card" style="padding:22px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:16px;">
                <div>
                    <div style="display:flex;align-items:center;gap:9px;">
                        <span class="wh-icon-emblem" style="width:36px;height:36px;">
                            <Icon name="calculator" size=17 />
                        </span>
                        <div>
                            <div style="display:flex;align-items:center;gap:8px;">
                                <h2 style="margin:0;font-size:18px;font-weight:800;">"Casio fx-580VN X Spell Compiler"</h2>
                                <span class="wh-badge wh-badge-orange">"0xEA30 · 0xE9E0"</span>
                            </div>
                            <p style="margin:3px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                                "Biên dịch chuỗi chữ tiếng Việt có dấu sang biến tràn Basic Overflow (A, B, C) hoặc khối bộ nhớ QuickCPY++ 4/8 dòng."
                            </p>
                        </div>
                    </div>
                </div>

                <div class="wh-tabs">
                    <button
                        type="button"
                        class="wh-tab"
                        attr:data-active=move || if mode.get() == "var" { "true" } else { "false" }
                        on:click=move |_| {
                            mode.set("var".to_string());
                            copied_flash.set(false);
                        }
                    >
                        "Basic Overflow (17 ký tự)"
                    </button>
                    <button
                        type="button"
                        class="wh-tab"
                        attr:data-active=move || if mode.get() == "inj" { "true" } else { "false" }
                        on:click=move |_| {
                            mode.set("inj".to_string());
                            copied_flash.set(false);
                        }
                    >
                        "QuickCPY++ (8 dòng)"
                    </button>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(310px, 1fr));gap:16px;align-items:start;">
                {/* Input Panel */}
                <div style="display:flex;flex-direction:column;gap:12px;">
                    <Show
                        when=move || mode.get() == "var"
                        fallback=move || {
                            view! {
                                <label style="display:flex;flex-direction:column;gap:6px;">
                                    <span style="font-size:12.5px;font-weight:700;">"Nhập tối đa 8 dòng (mỗi dòng tối đa 17 ký tự)"</span>
                                    <textarea
                                        class=move || if !compiled.get().is_valid { "wh-textarea wh-mono wh-input-error" } else { "wh-textarea wh-mono" }
                                        rows=5
                                        prop:value=move || multi_input.get()
                                        on:input=move |ev| {
                                            multi_input.set(event_target_value(&ev));
                                            copied_flash.set(false);
                                        }
                                    />
                                </label>
                            }
                        }
                    >
                        <label style="display:flex;flex-direction:column;gap:6px;">
                            <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;">
                                <span>"Nội dung hiển thị trên màn hình Casio"</span>
                                <span class="wh-mono" style="color:var(--wh-orange);">
                                    {move || format!("{}/17 ký tự", single_input.get().trim().chars().count())}
                                </span>
                            </div>
                            <input
                                type="text"
                                class=move || if !compiled.get().is_valid { "wh-input wh-mono wh-input-error" } else { "wh-input wh-mono" }
                                maxlength=20
                                placeholder="Nhập tối đa 17 ký tự..."
                                prop:value=move || single_input.get()
                                on:input=move |ev| {
                                    single_input.set(event_target_value(&ev));
                                    copied_flash.set(false);
                                }
                            />
                        </label>
                    </Show>

                    {move || {
                        let res = compiled.get();
                        if !res.is_valid {
                            view! {
                                <div style="padding:12px 14px;border-radius:var(--wh-radius-sm);background:var(--wh-danger-soft);border:1.5px solid var(--wh-danger);color:var(--wh-danger);font-size:12.5px;font-weight:700;">
                                    {res.error}
                                </div>
                            }
                            .into_any()
                        } else {
                            let raw_copy = res.raw_terminal_output.clone();
                            view! {
                                <div style="display:flex;flex-direction:column;gap:12px;">
                                    <div class="wh-surface-inset" style="padding:14px;">
                                        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px;">
                                            <span class="wh-mono" style="font-size:11px;font-weight:700;color:var(--wh-text-secondary);">
                                                {format!("OFFSET: {} · MÀN HÌNH 17 Ô", res.address)}
                                            </span>
                                            <button
                                                type="button"
                                                class=move || if copied_flash.get() { "wh-btn wh-btn-primary wh-btn-sm wh-celebrate" } else { "wh-btn wh-btn-primary wh-btn-sm" }
                                                on:click=move |_| {
                                                    copy_to_clipboard(&raw_copy);
                                                    copied_flash.set(true);
                                                    ctx.toast("success", "Đã sao chép toàn bộ hướng dẫn mã máy Casio!");
                                                }
                                            >
                                                {move || if copied_flash.get() {
                                                    view! { <><Icon name="check" size=13 /><span>"Đã sao chép!"</span></> }.into_any()
                                                } else {
                                                    view! { <><Icon name="copy" size=13 /><span>"Sao chép lệnh"</span></> }.into_any()
                                                }}
                                            </button>
                                        </div>
                                        <pre
                                            class="wh-mono"
                                            style="margin:0;padding:12px 14px;border-radius:var(--wh-radius-sm);background:var(--wh-pure-black);color:var(--wh-orange-secondary);font-weight:700;font-size:14px;letter-spacing:0.06em;overflow-x:auto;border:1.5px solid var(--wh-orange-border);"
                                        >
                                            {res.str_display}
                                        </pre>
                                    </div>

                                    <Show when=move || !compiled.get().breakdown.is_empty()>
                                        <div style="border:1.5px solid var(--wh-border-default);border-radius:var(--wh-radius-md);overflow:hidden;background:var(--wh-elevated-black);">
                                            <div style="padding:9px 13px;background:var(--wh-elevated-surface);font-size:12px;font-weight:800;border-bottom:1px solid var(--wh-border-subtle);">
                                                "Bảng phân rã Byte Hex & Phím bấm (17 ô màn hình)"
                                            </div>
                                            <div style="max-height:240px;overflow-y:auto;">
                                                <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
                                                    <thead>
                                                        <tr style="border-bottom:1px solid var(--wh-border-subtle);text-align:left;color:var(--wh-text-secondary);">
                                                            <th style="padding:7px 11px;">"Ký tự"</th>
                                                            <th style="padding:7px 11px;">"Hex"</th>
                                                            <th style="padding:7px 11px;">"Nguồn"</th>
                                                            <th style="padding:7px 11px;">"Tổ hợp phím"</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {compiled
                                                            .get()
                                                            .breakdown
                                                            .into_iter()
                                                            .map(|b| {
                                                                view! {
                                                                    <tr style="border-bottom:1px solid var(--wh-border-subtle);">
                                                                        <td class="wh-mono" style="padding:6px 11px;font-weight:800;color:var(--wh-text-primary);">
                                                                            {if b.ch == " " { "␣".to_string() } else { b.ch }}
                                                                        </td>
                                                                        <td class="wh-mono" style="padding:6px 11px;font-weight:700;color:var(--wh-orange);">
                                                                            {b.hex}
                                                                        </td>
                                                                        <td style="padding:6px 11px;color:var(--wh-text-secondary);">{b.source}</td>
                                                                        <td class="wh-mono" style="padding:6px 11px;color:var(--wh-text-primary);">
                                                                            {b.button}
                                                                        </td>
                                                                    </tr>
                                                                }
                                                            })
                                                            .collect_view()}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </Show>
                                </div>
                            }
                            .into_any()
                        }
                    }}
                </div>

                {/* Steps & Raw Terminal Output */}
                <div style="display:flex;flex-direction:column;gap:10px;max-height:560px;overflow-y:auto;padding-right:4px;">
                    {move || {
                        let res = compiled.get();
                        res.steps
                            .into_iter()
                            .map(|s| {
                                view! {
                                    <div
                                        class="wh-surface-inset"
                                        style="padding:13px 15px;display:flex;flex-direction:column;gap:7px;"
                                    >
                                        <div style="font-weight:800;font-size:13px;color:var(--wh-orange);">
                                            {s.title}
                                        </div>
                                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                                            {s.desc}
                                        </div>
                                        <pre
                                            class="wh-mono"
                                            style="margin:2px 0 0;padding:9px 11px;border-radius:var(--wh-radius-xs);background:var(--wh-pure-black);border:1px solid var(--wh-border-default);font-size:11.5px;white-space:pre-wrap;word-break:break-word;color:var(--wh-text-primary);"
                                        >
                                            {s.keys}
                                        </pre>
                                        {if !s.ways_to_input.is_empty() {
                                            view! {
                                                <pre
                                                    class="wh-mono"
                                                    style="margin:0;padding:8px 10px;border-radius:var(--wh-radius-xs);background:var(--wh-card-surface);font-size:11px;white-space:pre-wrap;color:var(--wh-text-secondary);"
                                                >
                                                    {s.ways_to_input.join("\n")}
                                                </pre>
                                            }
                                            .into_any()
                                        } else {
                                            view! { <span /> }.into_any()
                                        }}
                                    </div>
                                }
                            })
                            .collect_view()
                    }}
                </div>
            </div>
        </div>
    }
}

/* ============================================================================
   TOOL 2: IMAGE -> ASCII / BRAILLE / DITHER STUDIO (RUST WASM)
   ============================================================================ */

fn build_procedural_demo_rgba(width: usize, height: usize) -> Vec<u8> {
    let mut buf = vec![0_u8; width * height * 4];
    let cx = width as f32 * 0.5;
    let cy = height as f32 * 0.5;
    let max_r = cx.min(cy).max(1.0);

    for y in 0..height {
        for x in 0..width {
            let dx = (x as f32 - cx) / max_r;
            let dy = (y as f32 - cy) / max_r;
            let dist = (dx * dx + dy * dy).sqrt();
            let ring = ((dist * 10.0).sin() * 0.5 + 0.5) * 255.0;
            let grad_x = (x as f32 / width.max(1) as f32) * 255.0;
            let r = ((ring * 0.72 + grad_x * 0.28).clamp(0.0, 255.0)) as u8;
            let g = (((255.0 - ring) * 0.45 + (1.0 - dist.min(1.0)) * 165.0).clamp(0.0, 255.0)) as u8;
            let b = ((dist.min(1.0) * 140.0).clamp(0.0, 255.0)) as u8;
            let off = (y * width + x) * 4;
            buf[off] = r;
            buf[off + 1] = g;
            buf[off + 2] = b;
            buf[off + 3] = 255;
        }
    }
    buf
}

#[component]
fn ImageArtStudioWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let uploaded_data_url = RwSignal::new(Option::<String>::None);
    let mode = RwSignal::new("braille".to_string());
    let columns = RwSignal::new(88_usize);
    let contrast = RwSignal::new(18.0_f32);
    let brightness = RwSignal::new(4.0_f32);
    let sharpness = RwSignal::new(25.0_f32);
    let invert = RwSignal::new(false);
    let colorize = RwSignal::new(true);
    let render_ms = RwSignal::new(0.0_f64);
    let copied_txt = RwSignal::new(false);

    let output_sig = RwSignal::new(Option::<AsciiRenderOutput>::None);

    let trigger_render = move || {
        let m = mode.get_untracked();
        let cols = columns.get_untracked().clamp(24, 180);
        let rows = (cols * 9 / 18).max(14);
        let is_braille = m == "braille";
        let is_half = m == "half-block";
        let actual_mode = if is_half { "block".to_string() } else { m.clone() };
        let block_style = if is_half { "half".to_string() } else { "solid".to_string() };

        let scale_x = if is_braille { 2 } else { 1 };
        let scale_y = if is_braille { 4 } else if is_half { 2 } else { 1 };
        let pw = cols * scale_x;
        let ph = rows * scale_y;

        let settings = AsciiRenderSettings {
            columns: cols,
            rows,
            mode: actual_mode,
            block_style,
            contrast: contrast.get_untracked(),
            brightness: brightness.get_untracked(),
            sharpness: sharpness.get_untracked(),
            invert: invert.get_untracked(),
            dither_algorithm: if m == "atkinson" {
                "atkinson".to_string()
            } else if m == "ordered" {
                "ordered".to_string()
            } else {
                "floyd-steinberg".to_string()
            },
            ..Default::default()
        };
        let mut adjusted_settings = settings;
        if m == "dither" || m == "atkinson" || m == "ordered" {
            adjusted_settings.mode = "dither".to_string();
        }

        if let Some(src_url) = uploaded_data_url.get_untracked() {
            spawn_local(async move {
                match sample_image_to_rgba(&src_url, pw, ph).await {
                    Ok(rgba) => {
                        let t0 = js_sys::Date::now();
                        if let Ok(out) = render_ascii_art(&rgba, pw, ph, &adjusted_settings) {
                            render_ms.set(js_sys::Date::now() - t0);
                            output_sig.set(Some(out));
                        }
                    }
                    Err(e) => ctx.toast("error", e),
                }
            });
        } else {
            let t0 = js_sys::Date::now();
            let demo_rgba = build_procedural_demo_rgba(pw, ph);
            if let Ok(out) = render_ascii_art(&demo_rgba, pw, ph, &adjusted_settings) {
                render_ms.set(js_sys::Date::now() - t0);
                output_sig.set(Some(out));
            }
        }
    };

    Effect::new(move |_| {
        let _ = mode.get();
        let _ = columns.get();
        let _ = contrast.get();
        let _ = brightness.get();
        let _ = sharpness.get();
        let _ = invert.get();
        let _ = uploaded_data_url.get();
        trigger_render();
    });

    let on_file_change = move |ev: web_sys::Event| {
        let Some(input) = ev
            .target()
            .and_then(|t| t.dyn_into::<web_sys::HtmlInputElement>().ok())
        else {
            return;
        };
        let Some(file) = input.files().and_then(|fl| fl.get(0)) else {
            return;
        };
        if let Ok(url) = web_sys::Url::create_object_url_with_blob(&file) {
            uploaded_data_url.set(Some(url));
            copied_txt.set(false);
            ctx.toast("success", format!("Đã nạp ảnh: {}", file.name()));
        }
    };

    view! {
        <div class="wh-card" style="padding:22px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:16px;">
                <div style="display:flex;align-items:center;gap:10px;">
                    <span class="wh-icon-emblem" style="width:38px;height:38px;">
                        <Icon name="image" size=18 />
                    </span>
                    <div>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <h2 style="margin:0;font-size:18px;font-weight:800;">"Image → ASCII / Braille Studio"</h2>
                            <span class="wh-badge wh-badge-orange">
                                {move || format!("WASM {:.2} ms", render_ms.get())}
                            </span>
                        </div>
                        <p style="margin:3px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                            "Xử lý ma trận điểm ảnh RGBA trên bộ nhớ tuyến tính Rust WebAssembly với 9 chế độ kết xuất nghệ thuật ký tự."
                        </p>
                    </div>
                </div>

                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    <label class="wh-btn wh-btn-primary wh-btn-sm" style="cursor:pointer;">
                        <Icon name="upload" size=13 />
                        <span>"Chọn tệp ảnh"</span>
                        <input
                            type="file"
                            accept="image/*"
                            style="display:none;"
                            on:change=on_file_change
                        />
                    </label>
                    <button
                        type="button"
                        class=move || if copied_txt.get() { "wh-btn wh-btn-primary wh-btn-sm wh-celebrate" } else { "wh-btn wh-btn-sm" }
                        on:click=move |_| {
                            if let Some(out) = output_sig.get_untracked() {
                                copy_to_clipboard(&out.text);
                                copied_txt.set(true);
                                ctx.toast("success", "Đã sao chép bản vẽ ASCII vào Clipboard!");
                            }
                        }
                    >
                        {move || if copied_txt.get() {
                            view! { <><Icon name="check" size=13 /><span>"Đã Copy!"</span></> }.into_any()
                        } else {
                            view! { <><Icon name="copy" size=13 /><span>"Copy TXT"</span></> }.into_any()
                        }}
                    </button>
                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        on:click=move |_| {
                            if let Some(out) = output_sig.get_untracked() {
                                download_text_blob("windhub-ascii-art.txt", "text/plain;charset=utf-8", &out.text);
                                ctx.toast("success", "Đã tải tệp .TXT!");
                            }
                        }
                    >
                        <Icon name="download" size=13 />
                        <span>"Tải .TXT"</span>
                    </button>
                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        on:click=move |_| {
                            if let Some(out) = output_sig.get_untracked() {
                                export_ascii_canvas_png(
                                    "windhub-ascii-art.png",
                                    &out.text,
                                    &out.colors,
                                    out.columns,
                                    colorize.get_untracked(),
                                    "#000000",
                                );
                                ctx.toast("success", "Đang xuất tệp ảnh PNG nền đen tuyền #000000!");
                            }
                        }
                    >
                        <Icon name="image" size=13 />
                        <span>"Xuất .PNG"</span>
                    </button>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(260px, 1fr));gap:16px;align-items:start;">
                {/* Controls Rail */}
                <div class="wh-surface-inset" style="max-width:360px;width:100%;display:flex;flex-direction:column;gap:14px;padding:16px;">
                    <label style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:700;">
                        <span>"Chế độ kết xuất (9 Modes)"</span>
                        <select
                            class="wh-select"
                            prop:value=move || mode.get()
                            on:change=move |ev| {
                                mode.set(event_target_value(&ev));
                                copied_txt.set(false);
                            }
                        >
                            <option value="braille">"Braille Unicode (2x4 siêu mịn)"</option>
                            <option value="classic">"ASCII Classic (@%#*+=-:.)"</option>
                            <option value="dense">"ASCII Dense (68 mức xám)"</option>
                            <option value="unicode">"Block Shade (█▓▒░●·)"</option>
                            <option value="half-block">"Half-Block (▀▄█)"</option>
                            <option value="edge">"Sobel Edge Detection"</option>
                            <option value="dither">"Floyd–Steinberg Dither"</option>
                            <option value="atkinson">"Atkinson Dither"</option>
                            <option value="ordered">"Ordered Bayer 4x4"</option>
                        </select>
                    </label>

                    <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:700;">"Số cột ký tự"</span>
                            <span class="wh-mono" style="font-weight:800;color:var(--wh-orange);">{move || columns.get()}</span>
                        </div>
                        <input
                            type="range"
                            class="wh-range"
                            min=32
                            max=150
                            prop:value=move || columns.get()
                            on:input=move |ev| {
                                if let Ok(v) = event_target_value(&ev).parse::<usize>() {
                                    columns.set(v);
                                }
                            }
                        />
                    </label>

                    <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:700;">"Độ tương phản"</span>
                            <span class="wh-mono" style="font-weight:800;color:var(--wh-orange);">{move || format!("{:.0}", contrast.get())}</span>
                        </div>
                        <input
                            type="range"
                            class="wh-range"
                            min=-60
                            max=80
                            prop:value=move || contrast.get()
                            on:input=move |ev| {
                                if let Ok(v) = event_target_value(&ev).parse::<f32>() {
                                    contrast.set(v);
                                }
                            }
                        />
                    </label>

                    <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:700;">"Độ sắc nét (Unsharp)"</span>
                            <span class="wh-mono" style="font-weight:800;color:var(--wh-orange);">{move || format!("{:.0}%", sharpness.get())}</span>
                        </div>
                        <input
                            type="range"
                            class="wh-range"
                            min=0
                            max=100
                            prop:value=move || sharpness.get()
                            on:input=move |ev| {
                                if let Ok(v) = event_target_value(&ev).parse::<f32>() {
                                    sharpness.set(v);
                                }
                            }
                        />
                    </label>

                    {/* Animated Sliding Pill Switches replacing raw checkboxes */}
                    <div style="display:flex;flex-direction:column;gap:10px;padding-top:6px;border-top:1px solid var(--wh-border-subtle);">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                            <span style="font-size:12.5px;font-weight:700;">"Đảo chiều sáng / tối"</span>
                            <button
                                type="button"
                                role="switch"
                                class="wh-switch"
                                aria-label="Đảo chiều sáng tối"
                                attr:aria-checked=move || if invert.get() { "true" } else { "false" }
                                attr:data-checked=move || if invert.get() { "true" } else { "false" }
                                on:click=move |_| invert.update(|v| *v = !*v)
                            >
                                <span class="wh-switch-thumb" />
                            </button>
                        </div>

                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                            <span style="font-size:12.5px;font-weight:700;">"Giữ màu gốc khi xuất PNG"</span>
                            <button
                                type="button"
                                role="switch"
                                class="wh-switch"
                                aria-label="Giữ màu gốc khi xuất PNG"
                                attr:aria-checked=move || if colorize.get() { "true" } else { "false" }
                                attr:data-checked=move || if colorize.get() { "true" } else { "false" }
                                on:click=move |_| colorize.update(|v| *v = !*v)
                            >
                                <span class="wh-switch-thumb" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Live Pure Black ASCII Canvas Output */}
                <div
                    style="grid-column:span 2;min-width:280px;border-radius:var(--wh-radius-lg);background:#000000;border:1.5px solid var(--wh-border-strong);padding:16px;overflow:auto;max-height:540px;"
                >
                    <pre
                        class="wh-mono"
                        style="margin:0;font-size:10px;line-height:1.15;letter-spacing:0;color:#ffffff;white-space:pre;"
                    >
                        {move || {
                            output_sig
                                .get()
                                .map(|o| o.text)
                                .unwrap_or_else(|| "Đang khởi tạo bộ đệm điểm ảnh WASM...".to_string())
                        }}
                    </pre>
                </div>
            </div>
        </div>
    }
}

/* ============================================================================
   TOOL 3: VOCABULARY PRACTICE (RUST WASM + LOCALSTORAGE PRESERVATION)
   ============================================================================ */

const VOCAB_STORAGE_KEY: &str = "windhub_vocab_boards_v1";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct VocabWordItem {
    id: String,
    english: String,
    vietnamese: String,
    mastered: bool,
}

impl Default for VocabWordItem {
    fn default() -> Self {
        Self {
            id: String::new(),
            english: String::new(),
            vietnamese: String::new(),
            mastered: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct VocabBoard {
    id: String,
    name: String,
    words: Vec<VocabWordItem>,
}

impl Default for VocabBoard {
    fn default() -> Self {
        Self {
            id: "default-board".to_string(),
            name: "Bộ từ vựng Kỹ thuật Phần mềm".to_string(),
            words: vec![
                VocabWordItem {
                    id: "w-1".into(),
                    english: "architecture".into(),
                    vietnamese: "kiến trúc".into(),
                    mastered: false,
                },
                VocabWordItem {
                    id: "w-2".into(),
                    english: "concurrency".into(),
                    vietnamese: "xử lý đồng thời; tính đồng thời".into(),
                    mastered: false,
                },
                VocabWordItem {
                    id: "w-3".into(),
                    english: "latency".into(),
                    vietnamese: "độ trễ".into(),
                    mastered: false,
                },
            ],
        }
    }
}

fn load_vocab_boards() -> Vec<VocabBoard> {
    if let Some(raw) = ls_get(VOCAB_STORAGE_KEY) {
        if let Ok(parsed) = serde_json::from_str::<Vec<VocabBoard>>(&raw) {
            if !parsed.is_empty() {
                return parsed;
            }
        }
    }
    vec![VocabBoard::default()]
}

fn save_vocab_boards(boards: &[VocabBoard]) {
    if let Ok(raw) = serde_json::to_string(boards) {
        ls_set(VOCAB_STORAGE_KEY, &raw);
    }
}

#[component]
fn VocabularyWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let boards = RwSignal::new(load_vocab_boards());
    let active_board_idx = RwSignal::new(0_usize);
    let tab = RwSignal::new("practice".to_string()); // "practice" | "list" | "import"

    let new_board_name = RwSignal::new(String::new());
    let en_input = RwSignal::new(String::new());
    let vi_input = RwSignal::new(String::new());
    let bulk_text = RwSignal::new(String::new());

    // Active Recall 3-attempt trainer state
    let quiz_index = RwSignal::new(0_usize);
    let answer_input = RwSignal::new(String::new());
    let attempts_used = RwSignal::new(0_u8);
    let feedback = RwSignal::new(String::new());
    let feedback_kind = RwSignal::new("neutral"); // "correct" | "miss" | "neutral"

    let add_single_word = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let en = en_input.get_untracked().trim().to_string();
        let vi = vi_input.get_untracked().trim().to_string();
        if en.is_empty() || vi.is_empty() {
            return;
        }
        let b_idx = active_board_idx.get_untracked();
        boards.update(|list| {
            if let Some(board) = list.get_mut(b_idx) {
                board.words.push(VocabWordItem {
                    id: format!("w-{}", js_sys::Date::now() as u64),
                    english: en,
                    vietnamese: vi,
                    mastered: false,
                });
            }
            save_vocab_boards(list);
        });
        en_input.set(String::new());
        vi_input.set(String::new());
        ctx.toast("success", "Đã thêm từ vựng mới vào bảng!");
    };

    let run_bulk_import = move |_| {
        let raw = bulk_text.get_untracked();
        let parsed = parse_vocabulary_text(&raw, false);
        if parsed.entries.is_empty() {
            ctx.toast("error", "Không tìm thấy cặp từ hợp lệ (dùng dấu ->, :, - hoặc Tab).");
            return;
        }
        let added_count = parsed.entries.len();
        let b_idx = active_board_idx.get_untracked();
        boards.update(|list| {
            if let Some(board) = list.get_mut(b_idx) {
                for (i, pair) in parsed.entries.into_iter().enumerate() {
                    board.words.push(VocabWordItem {
                        id: format!("wb-{}-{}", js_sys::Date::now() as u64, i),
                        english: pair.english,
                        vietnamese: pair.vietnamese,
                        mastered: false,
                    });
                }
            }
            save_vocab_boards(list);
        });
        bulk_text.set(String::new());
        tab.set("list".to_string());
        ctx.toast("success", format!("Đã bóc tách & nhập {} từ vựng!", added_count));
    };

    let check_recall_answer = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let list = boards.get_untracked();
        let Some(board) = list.get(active_board_idx.get_untracked()) else {
            return;
        };
        if board.words.is_empty() {
            return;
        }
        let q_idx = quiz_index.get_untracked() % board.words.len();
        let word = &board.words[q_idx];
        let ans = answer_input.get_untracked();

        if is_answer_correct(&ans, &word.vietnamese) {
            feedback_kind.set("correct");
            feedback.set(format!("Chính xác tuyệt đối! {} = {}", word.english, word.vietnamese));
            answer_input.set(String::new());
            attempts_used.set(0);
            quiz_index.set((q_idx + 1) % board.words.len());
        } else {
            feedback_kind.set("miss");
            let next_att = attempts_used.get_untracked() + 1;
            if next_att >= 3 {
                feedback.set(format!(
                    "Đã hết 3 lượt. Đáp án đúng cho \"{}\" là: {}",
                    word.english, word.vietnamese
                ));
                answer_input.set(String::new());
                attempts_used.set(0);
                quiz_index.set((q_idx + 1) % board.words.len());
            } else {
                attempts_used.set(next_att);
                let hint: String = word.vietnamese.chars().take(2).collect();
                feedback.set(format!(
                    "Chưa khớp (Lượt {}/3). Gợi ý ký tự đầu: \"{}...\"",
                    next_att, hint
                ));
            }
        }
    };

    view! {
        <div class="wh-card" style="padding:22px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:16px;">
                <div style="display:flex;align-items:center;gap:10px;">
                    <span class="wh-icon-emblem" style="width:38px;height:38px;">
                        <Icon name="book" size=18 />
                    </span>
                    <div>
                        <h2 style="margin:0;font-size:18px;font-weight:800;">"Vocabulary Active Recall Studio"</h2>
                        <p style="margin:3px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                            "Luyện phản xạ chủ động 3 lượt gợi nhớ kiểu Duolingo và nhập danh sách từ hàng loạt qua Rust WASM."
                        </p>
                    </div>
                </div>

                <div class="wh-tabs">
                    {[
                        ("practice", "Luyện phản xạ (3 lượt)"),
                        ("list", "Danh sách từ"),
                        ("import", "Nhập hàng loạt"),
                    ]
                    .into_iter()
                    .map(|(k, label)| {
                        view! {
                            <button
                                type="button"
                                class="wh-tab"
                                attr:data-active=move || if tab.get() == k { "true" } else { "false" }
                                on:click=move |_| tab.set(k.to_string())
                            >
                                {label}
                            </button>
                        }
                    })
                    .collect_view()}
                </div>
            </div>

            {/* Board Selector Bar */}
            <div class="wh-surface-inset" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <span class="wh-mono" style="font-size:11px;font-weight:800;color:var(--wh-orange);">"BẢNG TỪ:"</span>
                    {move || {
                        boards
                            .get()
                            .into_iter()
                            .enumerate()
                            .map(|(idx, b)| {
                                view! {
                                    <button
                                        type="button"
                                        class=move || {
                                            if active_board_idx.get() == idx {
                                                "wh-btn wh-btn-primary wh-btn-sm"
                                            } else {
                                                "wh-btn wh-btn-sm"
                                            }
                                        }
                                        on:click=move |_| {
                                            active_board_idx.set(idx);
                                            quiz_index.set(0);
                                            feedback.set(String::new());
                                            feedback_kind.set("neutral");
                                        }
                                    >
                                        {format!("{} ({})", b.name, b.words.len())}
                                    </button>
                                }
                            })
                            .collect_view()
                    }}
                </div>

                <div style="display:flex;gap:6px;">
                    <input
                        type="text"
                        class="wh-input"
                        style="width:175px;padding:5px 10px;font-size:12px;"
                        placeholder="Tên bảng mới..."
                        prop:value=move || new_board_name.get()
                        on:input=move |ev| new_board_name.set(event_target_value(&ev))
                    />
                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        on:click=move |_| {
                            let name = new_board_name.get_untracked().trim().to_string();
                            if name.is_empty() {
                                return;
                            }
                            boards.update(|list| {
                                list.push(VocabBoard {
                                    id: format!("b-{}", js_sys::Date::now() as u64),
                                    name,
                                    words: vec![],
                                });
                                active_board_idx.set(list.len() - 1);
                                save_vocab_boards(list);
                            });
                            new_board_name.set(String::new());
                            ctx.toast("success", "Đã tạo bảng từ vựng mới!");
                        }
                    >
                        <Icon name="plus" size=13 />
                        <span>"Tạo bảng"</span>
                    </button>
                </div>
            </div>

            {/* Active Tab View */}
            {move || match tab.get().as_str() {
                "import" => view! {
                    <div style="display:flex;flex-direction:column;gap:12px;">
                        <span style="font-size:13px;color:var(--wh-text-secondary);">
                            "Dán danh sách mỗi dòng 1 cặp từ (hỗ trợ dấu ->, :, -, | hoặc Tab, tự động loại bỏ dòng tiêu đề & trùng lặp):"
                        </span>
                        <textarea
                            class="wh-textarea wh-mono"
                            rows=8
                            placeholder="resilience -> khả năng phục hồi\nthroughput : thông lượng xử lý\nidempotent - bất biến khi lặp lại"
                            prop:value=move || bulk_text.get()
                            on:input=move |ev| bulk_text.set(event_target_value(&ev))
                        />
                        <div>
                            <button
                                type="button"
                                class="wh-btn wh-btn-primary"
                                on:click=run_bulk_import
                            >
                                <Icon name="upload" size=14 />
                                <span>"Bóc tách & Lưu vào bảng hiện tại"</span>
                            </button>
                        </div>
                    </div>
                }
                .into_any(),

                "list" => view! {
                    <div style="display:flex;flex-direction:column;gap:14px;">
                        <form
                            on:submit=add_single_word
                            style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:8px;"
                        >
                            <input
                                type="text"
                                class="wh-input"
                                placeholder="Thuật ngữ tiếng Anh..."
                                prop:value=move || en_input.get()
                                on:input=move |ev| en_input.set(event_target_value(&ev))
                            />
                            <input
                                type="text"
                                class="wh-input"
                                placeholder="Nghĩa tiếng Việt (ngăn cách nhiều nghĩa bằng dấu ;)..."
                                prop:value=move || vi_input.get()
                                on:input=move |ev| vi_input.set(event_target_value(&ev))
                            />
                            <button type="submit" class="wh-btn wh-btn-primary">
                                <Icon name="plus" size=14 />
                                <span>"Thêm từ mới"</span>
                            </button>
                        </form>

                        <div style="border:1.5px solid var(--wh-border-default);border-radius:var(--wh-radius-md);overflow:hidden;">
                            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                                <thead>
                                    <tr style="background:var(--wh-elevated-surface);text-align:left;color:var(--wh-text-secondary);">
                                        <th style="padding:10px 14px;">"Tiếng Anh"</th>
                                        <th style="padding:10px 14px;">"Nghĩa tiếng Việt"</th>
                                        <th style="padding:10px 14px;width:60px;"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {move || {
                                        let b_idx = active_board_idx.get();
                                        let words = boards
                                            .get()
                                            .get(b_idx)
                                            .map(|b| b.words.clone())
                                            .unwrap_or_default();
                                        words
                                            .into_iter()
                                            .map(|w| {
                                                let wid = w.id.clone();
                                                view! {
                                                    <tr style="border-top:1px solid var(--wh-border-subtle);">
                                                        <td style="padding:9px 14px;font-weight:700;color:var(--wh-text-primary);">{w.english}</td>
                                                        <td style="padding:9px 14px;color:var(--wh-text-secondary);">{w.vietnamese}</td>
                                                        <td style="padding:9px 14px;text-align:right;">
                                                            <button
                                                                type="button"
                                                                class="wh-btn wh-btn-ghost wh-btn-sm"
                                                                on:click=move |_| {
                                                                    boards.update(|list| {
                                                                        if let Some(b) = list.get_mut(b_idx) {
                                                                            b.words.retain(|item| item.id != wid);
                                                                        }
                                                                        save_vocab_boards(list);
                                                                    });
                                                                }
                                                            >
                                                                <Icon name="trash" size=13 />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                }
                                            })
                                            .collect_view()
                                    }}
                                </tbody>
                            </table>
                        </div>
                    </div>
                }
                .into_any(),

                _ => view! {
                    <div class="wh-surface-inset" style="max-width:580px;margin:8px auto;width:100%;padding:24px;display:flex;flex-direction:column;gap:16px;border-color:var(--wh-orange-border);">
                        {move || {
                            let list = boards.get();
                            let words = list
                                .get(active_board_idx.get())
                                .map(|b| b.words.clone())
                                .unwrap_or_default();
                            if words.is_empty() {
                                view! {
                                    <div style="text-align:center;color:var(--wh-text-secondary);padding:18px;">
                                        "Bảng này chưa có từ vựng. Hãy chuyển sang tab \"Nhập hàng loạt\" hoặc \"Danh sách từ\" để thêm từ."
                                    </div>
                                }
                                .into_any()
                            } else {
                                let idx = quiz_index.get() % words.len();
                                let cur_word = words[idx].clone();
                                let progress_pct = ((idx + 1) as f32 / words.len() as f32 * 100.0).round() as u32;
                                view! {
                                    <div style="display:flex;flex-direction:column;gap:16px;">
                                        <div style="display:flex;flex-direction:column;gap:7px;">
                                            <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;color:var(--wh-text-secondary);" class="wh-mono">
                                                <span style="color:var(--wh-orange);">{format!("THẺ #{}/{}", idx + 1, words.len())}</span>
                                                <span>{format!("LƯỢT THỬ: {}/3", attempts_used.get())}</span>
                                            </div>
                                            <div style="height:7px;border-radius:999px;background:var(--wh-elevated-surface);overflow:hidden;">
                                                <div
                                                    style=format!("height:100%;width:{}%;background:var(--wh-orange);border-radius:999px;transition:width 260ms var(--wh-ease-spring);", progress_pct)
                                                />
                                            </div>
                                        </div>

                                        <div style="font-family:var(--wh-font-display);font-size:28px;font-weight:800;color:var(--wh-text-primary);letter-spacing:-0.025em;padding:6px 0;">
                                            {cur_word.english}
                                        </div>

                                        <form on:submit=check_recall_answer style="display:flex;gap:9px;">
                                            <input
                                                type="text"
                                                class={move || if feedback_kind.get() == "miss" && attempts_used.get() > 0 { "wh-input wh-input-error" } else { "wh-input" }}
                                                placeholder="Nhập nghĩa tiếng Việt rồi nhấn Enter..."
                                                prop:value=move || answer_input.get()
                                                on:input=move |ev| answer_input.set(event_target_value(&ev))
                                            />
                                            <button type="submit" class="wh-btn wh-btn-primary">
                                                <Icon name="check" size=15 />
                                                <span>"Kiểm tra"</span>
                                            </button>
                                        </form>

                                        <Show when=move || !feedback.get().is_empty()>
                                            <div
                                                class=move || if feedback_kind.get() == "correct" { "wh-celebrate" } else { "" }
                                                style=move || {
                                                    if feedback_kind.get() == "correct" {
                                                        "padding:12px 14px;border-radius:var(--wh-radius-sm);background:var(--wh-success-soft);border:1.5px solid var(--wh-success);font-size:13px;font-weight:700;color:var(--wh-success);display:flex;align-items:center;gap:8px;"
                                                    } else {
                                                        "padding:12px 14px;border-radius:var(--wh-radius-sm);background:var(--wh-orange-soft);border:1.5px solid var(--wh-orange-border);font-size:13px;font-weight:700;color:var(--wh-orange-secondary);display:flex;align-items:center;gap:8px;"
                                                    }
                                                }
                                            >
                                                <Icon name=if feedback_kind.get() == "correct" { "sparkles" } else { "alert-circle" } size=15 />
                                                <span>{move || feedback.get()}</span>
                                            </div>
                                        </Show>
                                    </div>
                                }
                                .into_any()
                            }
                        }}
                    </div>
                }
                .into_any(),
            }}
        </div>
    }
}
