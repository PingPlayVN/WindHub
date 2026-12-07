//! Commercial Tools Hub (`/tools`) & Native Rust/WASM Tool Workspaces:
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
        <div style="display:flex;flex-direction:column;gap:22px;">
            <Show
                when=move || active_tool.get().is_some()
                fallback=move || {
                    view! {
                        <div style="display:flex;flex-direction:column;gap:18px;">
                            <div
                                class="wh-card"
                                style="padding:20px 22px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;"
                            >
                                <div>
                                    <span class="wh-badge wh-badge-orange">"WASM UTILITY SUITE"</span>
                                    <h1 style="margin:8px 0 4px;font-size:20px;font-weight:700;letter-spacing:-0.02em;">
                                        "Trung tâm Công cụ Kỹ thuật & Đồ họa"
                                    </h1>
                                    <p style="margin:0;color:var(--wh-text-secondary);font-size:13px;">
                                        "Toàn bộ thuật toán biên dịch mã hex, xử lý điểm ảnh và chấm điểm từ vựng vận hành 100% cục bộ trên nhân Rust WebAssembly."
                                    </p>
                                </div>

                                <div style="min-width:240px;">
                                    <input
                                        type="search"
                                        class="wh-input"
                                        placeholder="Lọc nhanh công cụ..."
                                        prop:value=move || search_q.get()
                                        on:input=move |ev| search_q.set(event_target_value(&ev))
                                    />
                                </div>
                            </div>

                            {/* Category Tabs */}
                            <div style="display:flex;flex-wrap:wrap;gap:6px;">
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
                                            class=move || {
                                                if filter_cat.get() == id {
                                                    "wh-btn wh-btn-primary wh-btn-sm"
                                                } else {
                                                    "wh-btn wh-btn-sm"
                                                }
                                            }
                                            on:click=move |_| filter_cat.set(id.to_string())
                                        >
                                            {label}
                                        </button>
                                    }
                                })
                                .collect_view()}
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
                                        .map(|t| {
                                            let id = t.id;
                                            let title = t.title;
                                            let subtitle = t.subtitle;
                                            let cat_label = t.category_label;
                                            let badge = t.badge;
                                            let runtime = t.runtime_note;
                                            let icon = t.icon;
                                            view! {
                                                <article
                                                    class="wh-card wh-card-interactive"
                                                    style="padding:20px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;"
                                                >
                                                    <div style="display:flex;flex-direction:column;gap:12px;">
                                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                                            <span
                                                                style="width:36px;height:36px;border-radius:var(--wh-radius-sm);background:var(--wh-accent-subtle);border:1px solid var(--wh-accent-border);color:var(--wh-accent);display:inline-flex;align-items:center;justify-content:center;"
                                                            >
                                                                <Icon name=icon size=17 />
                                                            </span>
                                                            <span class="wh-badge wh-badge-orange">{badge}</span>
                                                        </div>

                                                        <div>
                                                            <div class="wh-mono" style="font-size:10.5px;color:var(--wh-text-muted);text-transform:uppercase;">
                                                                {cat_label}
                                                            </div>
                                                            <h2 style="margin:3px 0 6px;font-size:16px;font-weight:700;color:var(--wh-text-primary);">
                                                                {title}
                                                            </h2>
                                                            <p style="margin:0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.55;">
                                                                {subtitle}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--wh-border-subtle);padding-top:12px;">
                                                        <span class="wh-mono" style="font-size:11px;color:var(--wh-text-muted);">
                                                            {runtime}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-primary wh-btn-sm"
                                                            on:click=move |_| open_workspace(id, title, cat_label)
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
                        <div style="display:flex;flex-direction:column;gap:16px;">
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
                                <span class="wh-badge wh-badge-success">"RUST WEBASSEMBLY ENGINE"</span>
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
        <div class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:14px;">
                <div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <h2 style="margin:0;font-size:18px;font-weight:700;">"Casio fx-580VN X Spell Compiler"</h2>
                        <span class="wh-badge wh-badge-orange">"0xEA30 · 0xE9E0"</span>
                    </div>
                    <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Biên dịch chuỗi chữ tiếng Việt có dấu sang biến tràn Basic Overflow (A, B, C) hoặc khối bộ nhớ QuickCPY++ 4/8 dòng."
                    </p>
                </div>

                <div style="display:flex;gap:6px;">
                    <button
                        type="button"
                        class=move || if mode.get() == "var" { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
                        on:click=move |_| mode.set("var".to_string())
                    >
                        "Basic Overflow (1 dòng · 17 ký tự)"
                    </button>
                    <button
                        type="button"
                        class=move || if mode.get() == "inj" { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
                        on:click=move |_| mode.set("inj".to_string())
                    >
                        "QuickCPY++ (Tối đa 8 dòng)"
                    </button>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:16px;align-items:start;">
                {/* Input Panel */}
                <div style="display:flex;flex-direction:column;gap:12px;">
                    <Show
                        when=move || mode.get() == "var"
                        fallback=move || {
                            view! {
                                <label style="display:flex;flex-direction:column;gap:6px;">
                                    <span style="font-size:12px;font-weight:600;">"Nhập tối đa 8 dòng (mỗi dòng tối đa 17 ký tự)"</span>
                                    <textarea
                                        class="wh-textarea wh-mono"
                                        rows=5
                                        prop:value=move || multi_input.get()
                                        on:input=move |ev| multi_input.set(event_target_value(&ev))
                                    />
                                </label>
                            }
                        }
                    >
                        <label style="display:flex;flex-direction:column;gap:6px;">
                            <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:600;">
                                <span>"Nội dung hiển thị trên màn hình Casio"</span>
                                <span class="wh-mono" style="color:var(--wh-accent);">
                                    {move || format!("{}/17 ký tự", single_input.get().trim().chars().count())}
                                </span>
                            </div>
                            <input
                                type="text"
                                class="wh-input wh-mono"
                                maxlength=17
                                placeholder="Nhập tối đa 17 ký tự..."
                                prop:value=move || single_input.get()
                                on:input=move |ev| single_input.set(event_target_value(&ev))
                            />
                        </label>
                    </Show>

                    {move || {
                        let res = compiled.get();
                        if !res.is_valid {
                            view! {
                                <div style="padding:12px;border-radius:var(--wh-radius-sm);background:var(--wh-danger-subtle);border:1px solid var(--wh-danger);color:var(--wh-danger);font-size:12.5px;">
                                    {res.error}
                                </div>
                            }
                            .into_any()
                        } else {
                            let raw_copy = res.raw_terminal_output.clone();
                            view! {
                                <div style="display:flex;flex-direction:column;gap:10px;">
                                    <div style="padding:12px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);">
                                        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                                            <span class="wh-mono" style="font-size:11px;color:var(--wh-text-muted);">
                                                {format!("OFFSET: {} · PREVIEW 17-CELL LCD", res.address)}
                                            </span>
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-sm"
                                                on:click=move |_| {
                                                    copy_to_clipboard(&raw_copy);
                                                    ctx.toast("success", "Đã sao chép toàn bộ hướng dẫn mã máy Casio.");
                                                }
                                            >
                                                <Icon name="copy" size=13 />
                                                <span>"Sao chép lệnh"</span>
                                            </button>
                                        </div>
                                        <pre
                                            class="wh-mono"
                                            style="margin:0;padding:10px;border-radius:var(--wh-radius-xs);background:#172219;color:#b8e994;font-size:13px;overflow-x:auto;border:1px solid rgba(184,233,148,0.2);"
                                        >
                                            {res.str_display}
                                        </pre>
                                    </div>

                                    <Show when=move || !compiled.get().breakdown.is_empty()>
                                        <div style="border:1px solid var(--wh-border-default);border-radius:var(--wh-radius-sm);overflow:hidden;">
                                            <div style="padding:8px 12px;background:var(--wh-bg-elevated);font-size:11.5px;font-weight:600;">
                                                "Bảng phân rã Byte Hex & Phím bấm (17 ô màn hình)"
                                            </div>
                                            <div style="max-height:240px;overflow-y:auto;">
                                                <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
                                                    <thead>
                                                        <tr style="border-bottom:1px solid var(--wh-border-subtle);text-align:left;color:var(--wh-text-muted);">
                                                            <th style="padding:6px 10px;">"Ký tự"</th>
                                                            <th style="padding:6px 10px;">"Hex"</th>
                                                            <th style="padding:6px 10px;">"Nguồn"</th>
                                                            <th style="padding:6px 10px;">"Tổ hợp phím"</th>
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
                                                                        <td class="wh-mono" style="padding:5px 10px;font-weight:700;">
                                                                            {if b.ch == " " { "␣".to_string() } else { b.ch }}
                                                                        </td>
                                                                        <td class="wh-mono" style="padding:5px 10px;color:var(--wh-accent);">
                                                                            {b.hex}
                                                                        </td>
                                                                        <td style="padding:5px 10px;">{b.source}</td>
                                                                        <td class="wh-mono" style="padding:5px 10px;color:var(--wh-text-secondary);">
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
                                        style="padding:12px 14px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);display:flex;flex-direction:column;gap:6px;"
                                    >
                                        <div style="font-weight:700;font-size:12.5px;color:var(--wh-accent);">
                                            {s.title}
                                        </div>
                                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                                            {s.desc}
                                        </div>
                                        <pre
                                            class="wh-mono"
                                            style="margin:2px 0 0;padding:8px 10px;border-radius:var(--wh-radius-xs);background:var(--wh-bg-surface);border:1px solid var(--wh-border-subtle);font-size:11.5px;white-space:pre-wrap;word-break:break-word;color:var(--wh-text-primary);"
                                        >
                                            {s.keys}
                                        </pre>
                                        {if !s.ways_to_input.is_empty() {
                                            view! {
                                                <pre
                                                    class="wh-mono"
                                                    style="margin:0;padding:8px 10px;border-radius:var(--wh-radius-xs);background:var(--wh-bg-elevated);font-size:11px;white-space:pre-wrap;color:var(--wh-text-secondary);"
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
            let r = ((ring * 0.65 + grad_x * 0.35).clamp(0.0, 255.0)) as u8;
            let g = (((255.0 - ring) * 0.55 + (1.0 - dist.min(1.0)) * 180.0).clamp(0.0, 255.0)) as u8;
            let b = ((dist.min(1.0) * 220.0).clamp(0.0, 255.0)) as u8;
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
            ctx.toast("success", format!("Đã nạp ảnh: {}", file.name()));
        }
    };

    view! {
        <div class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:14px;">
                <div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <h2 style="margin:0;font-size:18px;font-weight:700;">"Image → ASCII / Braille Studio"</h2>
                        <span class="wh-badge wh-badge-success">
                            {move || format!("WASM {:.2} ms", render_ms.get())}
                        </span>
                    </div>
                    <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Xử lý ma trận điểm ảnh RGBA trên bộ nhớ tuyến tính Rust WebAssembly với 9 chế độ kết xuất nghệ thuật ký tự."
                    </p>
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
                        class="wh-btn wh-btn-sm"
                        on:click=move |_| {
                            if let Some(out) = output_sig.get_untracked() {
                                copy_to_clipboard(&out.text);
                                ctx.toast("success", "Đã sao chép bản vẽ ASCII vào Clipboard.");
                            }
                        }
                    >
                        <Icon name="copy" size=13 />
                        <span>"Copy TXT"</span>
                    </button>
                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        on:click=move |_| {
                            if let Some(out) = output_sig.get_untracked() {
                                download_text_blob("windhub-ascii-art.txt", "text/plain;charset=utf-8", &out.text);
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
                                    "#111214",
                                );
                                ctx.toast("success", "Đang xuất tệp ảnh PNG...");
                            }
                        }
                    >
                        <Icon name="image" size=13 />
                        <span>"Xuất .PNG"</span>
                    </button>
                </div>
            </div>

            <div style="display:grid;grid-template-columns:minmax(240px, 290px) 1fr;gap:16px;align-items:start;">
                {/* Controls Rail */}
                <div style="display:flex;flex-direction:column;gap:12px;padding:14px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);">
                    <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;">
                        <span>"Chế độ kết xuất (9 Modes)"</span>
                        <select
                            class="wh-select"
                            prop:value=move || mode.get()
                            on:change=move |ev| mode.set(event_target_value(&ev))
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

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:600;">"Số cột ký tự"</span>
                            <span class="wh-mono">{move || columns.get()}</span>
                        </div>
                        <input
                            type="range"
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

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:600;">"Độ tương phản"</span>
                            <span class="wh-mono">{move || format!("{:.0}", contrast.get())}</span>
                        </div>
                        <input
                            type="range"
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

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:600;">"Độ sắc nét (Unsharp)"</span>
                            <span class="wh-mono">{move || format!("{:.0}%", sharpness.get())}</span>
                        </div>
                        <input
                            type="range"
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

                    <div style="display:flex;gap:12px;padding-top:4px;font-size:12px;">
                        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                            <input
                                type="checkbox"
                                prop:checked=move || invert.get()
                                on:change=move |ev| invert.set(event_target_checked(&ev))
                            />
                            <span>"Đảo sáng/tối"</span>
                        </label>
                        <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                            <input
                                type="checkbox"
                                prop:checked=move || colorize.get()
                                on:change=move |ev| colorize.set(event_target_checked(&ev))
                            />
                            <span>"Màu khi xuất PNG"</span>
                        </label>
                    </div>
                </div>

                {/* Live ASCII Canvas Output */}
                <div
                    style="border-radius:var(--wh-radius-md);background:#0c0d0f;border:1px solid var(--wh-border-default);padding:14px;overflow:auto;max-height:540px;"
                >
                    <pre
                        class="wh-mono"
                        style="margin:0;font-size:10px;line-height:1.15;letter-spacing:0;color:#e8e8e5;white-space:pre;"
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
        ctx.toast("success", "Đã thêm từ vựng mới vào bảng.");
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
            feedback.set(format!("Chính xác! {} = {}", word.english, word.vietnamese));
            answer_input.set(String::new());
            attempts_used.set(0);
            quiz_index.set((q_idx + 1) % board.words.len());
        } else {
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
        <div class="wh-card" style="padding:20px;display:flex;flex-direction:column;gap:18px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:14px;">
                <div>
                    <h2 style="margin:0;font-size:18px;font-weight:700;">"Vocabulary Active Recall Studio"</h2>
                    <p style="margin:4px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                        "Luyện phản xạ chủ động 3 lượt gợi nhớ và nhập danh sách từ hàng loạt qua trình phân tích Rust."
                    </p>
                </div>

                <div style="display:flex;gap:6px;">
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
                                class=move || if tab.get() == k { "wh-btn wh-btn-primary wh-btn-sm" } else { "wh-btn wh-btn-sm" }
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
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-subtle);">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <span class="wh-mono" style="font-size:11px;color:var(--wh-text-muted);">"BẢNG TỪ:"</span>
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
                        style="width:170px;padding:4px 9px;font-size:12px;"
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
                    <div style="display:flex;flex-direction:column;gap:10px;">
                        <span style="font-size:12.5px;color:var(--wh-text-secondary);">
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
                            style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;"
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
                                <span>"Thêm từ"</span>
                            </button>
                        </form>

                        <div style="border:1px solid var(--wh-border-default);border-radius:var(--wh-radius-sm);overflow:hidden;">
                            <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
                                <thead>
                                    <tr style="background:var(--wh-bg-elevated);text-align:left;color:var(--wh-text-muted);">
                                        <th style="padding:8px 12px;">"Tiếng Anh"</th>
                                        <th style="padding:8px 12px;">"Nghĩa tiếng Việt"</th>
                                        <th style="padding:8px 12px;width:60px;"></th>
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
                                                        <td style="padding:8px 12px;font-weight:600;">{w.english}</td>
                                                        <td style="padding:8px 12px;color:var(--wh-text-secondary);">{w.vietnamese}</td>
                                                        <td style="padding:8px 12px;text-align:right;">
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
                    <div style="max-width:560px;margin:8px auto;width:100%;padding:22px;border-radius:var(--wh-radius-md);background:var(--wh-bg-canvas);border:1px solid var(--wh-border-default);display:flex;flex-direction:column;gap:14px;">
                        {move || {
                            let list = boards.get();
                            let words = list
                                .get(active_board_idx.get())
                                .map(|b| b.words.clone())
                                .unwrap_or_default();
                            if words.is_empty() {
                                view! {
                                    <div style="text-align:center;color:var(--wh-text-muted);padding:16px;">
                                        "Bảng này chưa có từ vựng. Hãy chuyển sang tab \"Nhập hàng loạt\" hoặc \"Danh sách từ\" để thêm từ."
                                    </div>
                                }
                                .into_any()
                            } else {
                                let idx = quiz_index.get() % words.len();
                                let cur_word = words[idx].clone();
                                view! {
                                    <div style="display:flex;flex-direction:column;gap:14px;">
                                        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--wh-text-muted);" class="wh-mono">
                                            <span>{format!("THẺ #{}/{}", idx + 1, words.len())}</span>
                                            <span>{format!("LƯỢT THỬ: {}/3", attempts_used.get())}</span>
                                        </div>

                                        <div style="font-size:24px;font-weight:700;color:var(--wh-text-primary);letter-spacing:-0.02em;">
                                            {cur_word.english}
                                        </div>

                                        <form on:submit=check_recall_answer style="display:flex;gap:8px;">
                                            <input
                                                type="text"
                                                class="wh-input"
                                                placeholder="Nhập nghĩa tiếng Việt rồi nhấn Enter..."
                                                prop:value=move || answer_input.get()
                                                on:input=move |ev| answer_input.set(event_target_value(&ev))
                                            />
                                            <button type="submit" class="wh-btn wh-btn-primary">
                                                "Kiểm tra"
                                            </button>
                                        </form>

                                        <Show when=move || !feedback.get().is_empty()>
                                            <div style="padding:10px 12px;border-radius:var(--wh-radius-sm);background:var(--wh-bg-elevated);border:1px solid var(--wh-border-default);font-size:12.5px;color:var(--wh-text-primary);">
                                                {move || feedback.get()}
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
