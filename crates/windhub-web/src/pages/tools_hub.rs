//! Playful Premium Tools Hub (`/tools`) & Native Rust/WASM Tool Workspaces inside Spatial Floating Window:
//! 1. Casio fx-580VN X Spell (`windhub_core::casio` + ClassWiz LCD + Presets + Hex Lookup + Snake Game Native 0xE9E0)
//! 2. Image -> ASCII Studio (`windhub_core::ascii` + Responsive Grid + Brightness/Custom Glyph/Zoom + Color & Split View + PNG/SVG/HTML/TXT)
//! 3. Vocabulary Practice (`windhub_core::vocab` + `windhub-vocabulary-practice` LocalStorage compatibility + Multi-board + Vi<->En + Retry Summary)

use crate::{
    bridge::{
        copy_to_clipboard, current_origin, download_text_blob, export_ascii_canvas_png,
        export_ascii_svg_or_html, ls_get, ls_set, sample_image_to_rgba,
    },
    icons::Icon,
    shell::{InlineSiblingItem, InlineWorkspaceHeader},
    state::AppContext,
};
use leptos::{prelude::*, task::spawn_local};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsCast;
use windhub_core::{
    ascii::{render_ascii_art, AsciiRenderOutput, AsciiRenderSettings},
    casio::{char_to_button, char_to_hex, compile_casio_580_inj, compile_casio_580_var},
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
    tags: &'static [&'static str],
}

const TOOL_CATALOG: &[ToolCardMeta] = &[
    ToolCardMeta {
        id: "Casio580Spell",
        title: "Casio fx-580VN X Spell",
        subtitle: "Biên dịch chuỗi 17 ký tự Basic Overflow (A/B/C), nạp 8 dòng QuickCPY++, bảng tra mã Hex và Game Rắn săn mồi Native 0xE9E0.",
        category: "hardware",
        category_label: "Kỹ thuật & Máy tính",
        badge: "ClassWiz · 0xEA30",
        runtime_note: "Rust WASM · Tức thì",
        icon: "calculator",
        tags: &["Basic Overflow", "QuickCPY++", "Snake 0xE9E0"],
    },
    ToolCardMeta {
        id: "ImageArtStudio",
        title: "Image → ASCII Studio",
        subtitle: "Chuyển đổi hình ảnh sang ASCII, Braille 2x4, Half-Block, Sobel Edge, Floyd–Steinberg Dither và xuất PNG, SVG, HTML, TXT.",
        category: "graphics",
        category_label: "Đồ họa & Ký tự",
        badge: "9 Chế độ Render",
        runtime_note: "Rust WASM · 6x Faster",
        icon: "image",
        tags: &["ASCII & Braille", "Floyd–Steinberg", "PNG · SVG · HTML"],
    },
    ToolCardMeta {
        id: "VocabularyPractice",
        title: "Vocabulary Practice",
        subtitle: "Quản lý đa bảng từ vựng, nhập hàng loạt song ngữ, đảo chiều dịch Việt ↔ Anh và luyện phản xạ chủ động 3 lượt gợi nhớ.",
        category: "language",
        category_label: "Học tập & Ngôn ngữ",
        badge: "Active Recall",
        runtime_note: "Rust WASM · LocalStorage",
        icon: "book",
        tags: &["Đa bảng từ", "Việt ↔ Anh", "Phản xạ 3 lượt"],
    },
];

/// Supports `?toolId=`, `?tool=`, and `?open=` (case-insensitive matching to canonical tool IDs)
fn extract_tool_query_param(search: &str) -> Option<&'static str> {
    let q = search.trim_start_matches('?');
    for pair in q.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if (k.eq_ignore_ascii_case("toolId")
                || k.eq_ignore_ascii_case("tool")
                || k.eq_ignore_ascii_case("open"))
                && !v.is_empty()
            {
                let decoded = js_sys::decode_uri_component(v)
                    .ok()
                    .and_then(|s| s.as_string())
                    .unwrap_or_else(|| v.to_string());
                for item in TOOL_CATALOG {
                    if item.id.eq_ignore_ascii_case(&decoded) {
                        return Some(item.id);
                    }
                }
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
    let active_tool = RwSignal::new(extract_tool_query_param(&ctx.query.get_untracked()));

    Effect::new(move |_| {
        let q = ctx.query.get();
        active_tool.set(extract_tool_query_param(&q));
    });

    let open_workspace = move |tool_id: &'static str| {
        if let Some(meta) = TOOL_CATALOG.iter().find(|t| t.id == tool_id) {
            let target_path = format!("/tools?toolId={}", meta.id);
            ctx.record_tool_open(meta.id, meta.title, meta.category_label, &target_path);
            active_tool.set(Some(meta.id));
            ctx.navigate(&target_path);
        }
    };

    let siblings: Vec<InlineSiblingItem> = TOOL_CATALOG
        .iter()
        .map(|t| InlineSiblingItem {
            id: t.id,
            title: t.title,
            icon: t.icon,
        })
        .collect();

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            {move || {
                if let Some(cur_id) = active_tool.get() {
                    let meta = TOOL_CATALOG
                        .iter()
                        .find(|t| t.id == cur_id)
                        .unwrap_or(&TOOL_CATALOG[0]);
                    let share_url = format!("{}/tools?toolId={}", current_origin(), meta.id);
                    let sibs = siblings.clone();

                    return view! {
                        <div class="wh-page-enter" style="display:flex;flex-direction:column;gap:16px;">
                            <InlineWorkspaceHeader
                                item_id=meta.id
                                title=meta.title
                                category_label=meta.category_label
                                badge=meta.badge
                                icon=meta.icon
                                back_label="Tất cả công cụ"
                                share_url=share_url
                                share_subtitle=meta.subtitle
                                siblings=sibs
                                on_select_sibling=Callback::new(move |next_id: &'static str| {
                                    open_workspace(next_id);
                                })
                                on_back=Callback::new(move |_| {
                                    active_tool.set(None);
                                    ctx.navigate("/tools");
                                })
                            />

                            {match cur_id {
                                "Casio580Spell" => view! { <CasioSpellWorkspace /> }.into_any(),
                                "ImageArtStudio" => view! { <ImageArtStudioWorkspace /> }.into_any(),
                                "VocabularyPractice" => view! { <VocabularyWorkspace /> }.into_any(),
                                _ => view! { <CasioSpellWorkspace /> }.into_any(),
                            }}
                        </div>
                    }
                    .into_any();
                }

                view! {
                    <div style="display:flex;flex-direction:column;gap:18px;">
                        {/* Header Banner */}
                        <div
                            class="wh-card wh-stagger"
                            style="--i:0;padding:22px 24px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;border-color:var(--wh-orange-border);"
                        >
                            <div style="max-width:650px;">
                                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                                    <span class="wh-badge wh-badge-solid-orange">
                                        <Icon name="zap" size=11 />
                                        <span>"WASM UTILITY SUITE"</span>
                                    </span>
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-ghost wh-btn-sm"
                                        style="min-height:24px;padding:0 8px;font-size:11px;"
                                        on:click=move |ev| {
                                            ev.stop_propagation();
                                            ctx.navigate("/extensions");
                                        }
                                    >
                                        <Icon name="blocks" size=12 />
                                        <span>"Tiện ích mở rộng"</span>
                                        <Icon name="arrow-up-right" size=11 />
                                    </button>
                                </div>
                                <h1 style="margin:9px 0 5px;font-family:var(--wh-font-display);font-size:22px;font-weight:800;letter-spacing:-0.025em;">
                                    "Hệ sinh thái Công cụ Kỹ thuật & Đồ họa"
                                </h1>
                                <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;line-height:1.58;">
                                    "Toàn bộ thuật toán biên dịch mã hex Casio, xử lý điểm ảnh ASCII/Braille và chấm điểm từ vựng vận hành 100% cục bộ trên nhân Rust WebAssembly."
                                </p>
                            </div>

                            <div style="min-width:min(100%, 220px);flex:1 1 240px;">
                                <input
                                    type="search"
                                    class="wh-input"
                                    placeholder="Tìm nhanh công cụ..."
                                    prop:value=move || search_q.get()
                                    on:input=move |ev| search_q.set(event_target_value(&ev))
                                />
                            </div>
                        </div>

                        {/* Segmented Pill Category Tabs with Counts */}
                        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                            <div class="wh-tabs" role="tablist" aria-label="Danh mục công cụ">
                                {[
                                    ("all", "Tất cả (3)"),
                                    ("hardware", "Kỹ thuật (1)"),
                                    ("graphics", "Đồ họa & Ký tự (1)"),
                                    ("language", "Ngôn ngữ (1)"),
                                ]
                                .into_iter()
                                .map(|(id, label)| {
                                    view! {
                                        <button
                                            type="button"
                                            role="tab"
                                            class="wh-tab"
                                            aria-selected=move || if filter_cat.get() == id { "true" } else { "false" }
                                            data-active=move || if filter_cat.get() == id { "true" } else { "false" }
                                            on:click=move |_| filter_cat.set(id.to_string())
                                        >
                                            {label}
                                        </button>
                                    }
                                })
                                .collect_view()}
                            </div>
                        </div>

                        {/* Tool Cards Grid (Zero nested interactive elements inside <article>) */}
                        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 280px), 1fr));gap:14px;">
                            <Show when={move || {
                                let is_adm = ctx.auth.get().is_admin;
                                let cat = filter_cat.get();
                                let q = search_q.get().to_lowercase();
                                is_adm
                                    && cat == "all"
                                    && (q.is_empty()
                                        || "quản trị admin console user lệnh".contains(&q)
                                        || "get_money dev_help giftcode".contains(&q))
                            }}>
                                <article
                                    class="wh-card wh-card-interactive wh-stagger"
                                    style="--i:1;padding:22px;display:flex;flex-direction:column;justify-content:space-between;gap:18px;border-color:var(--wh-orange-border);"
                                >
                                    <button
                                        type="button"
                                        on:click=move |ev| {
                                            ev.stop_propagation();
                                            ctx.navigate("/admin");
                                        }
                                        style="display:flex;flex-direction:column;gap:13px;background:none;border:none;padding:0;color:inherit;text-align:left;cursor:pointer;width:100%;"
                                    >
                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
                                            <span class="wh-icon-emblem">
                                                <Icon name="shield" size=19 />
                                            </span>
                                            <span class="wh-badge wh-badge-solid-orange">"CHỈ ADMIN"</span>
                                        </div>

                                        <div style="width:100%;">
                                            <div class="wh-mono" style="font-size:10.5px;font-weight:700;color:var(--wh-orange);text-transform:uppercase;letter-spacing:0.05em;">
                                                "Hệ thống Quản trị & Điều hành"
                                            </div>
                                            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 7px;">
                                                <h2 style="margin:0;font-size:16.5px;font-weight:800;color:var(--wh-text-primary);">
                                                    "Quản trị Admin & Web Console"
                                                </h2>
                                                <span class="wh-arrow-hint">
                                                    <Icon name="arrow-up-right" size=16 />
                                                </span>
                                            </div>
                                            <p style="margin:0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.58;">
                                                "Danh sách toàn bộ User từ Cloud Firestore, tìm kiếm & lọc User theo Ví xu/Locket, khung Admin Console thực thi trực tiếp và bảng 16 lệnh quản trị hiện có."
                                            </p>
                                        </div>

                                        <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                            <span class="wh-badge" style="font-size:10px;">"Danh sách & Lọc User"</span>
                                            <span class="wh-badge" style="font-size:10px;">"Web Admin Console"</span>
                                            <span class="wh-badge" style="font-size:10px;">"16 Lệnh Quản trị"</span>
                                        </div>
                                    </button>

                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--wh-border-subtle);padding-top:13px;">
                                        <span class="wh-mono" style="font-size:11px;font-weight:600;color:var(--wh-orange);">
                                            "Firestore · Admin Root"
                                        </span>
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-primary wh-btn-sm"
                                            on:click=move |ev| {
                                                ev.stop_propagation();
                                                ctx.navigate("/admin");
                                            }
                                        >
                                            <span>"Mở trang Quản trị"</span>
                                            <Icon name="arrow-up-right" size=13 />
                                        </button>
                                    </div>
                                </article>
                            </Show>

                            {move || {
                                let cat = filter_cat.get();
                                let q = search_q.get().to_lowercase();
                                TOOL_CATALOG
                                    .iter()
                                    .filter(|t| {
                                        (cat == "all" || t.category == cat)
                                            && (q.is_empty()
                                                || t.title.to_lowercase().contains(&q)
                                                || t.subtitle.to_lowercase().contains(&q)
                                                || t.tags.iter().any(|tg| tg.to_lowercase().contains(&q)))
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
                                        let tags = t.tags;

                                        view! {
                                            <article
                                                class="wh-card wh-card-interactive wh-stagger"
                                                style=format!("--i:{};padding:22px;display:flex;flex-direction:column;justify-content:space-between;gap:18px;", idx + 1)
                                            >
                                                <button
                                                    type="button"
                                                    on:click=move |ev| {
                                                        ev.stop_propagation();
                                                        open_workspace(id);
                                                    }
                                                    style="display:flex;flex-direction:column;gap:13px;background:none;border:none;padding:0;color:inherit;text-align:left;cursor:pointer;width:100%;"
                                                >
                                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
                                                        <span class="wh-icon-emblem">
                                                            <Icon name=icon size=19 />
                                                        </span>
                                                        <span class="wh-badge wh-badge-orange">{badge}</span>
                                                    </div>

                                                    <div style="width:100%;">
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

                                                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                                                        {tags
                                                            .iter()
                                                            .map(|tg| view! { <span class="wh-badge" style="font-size:10px;">{*tg}</span> })
                                                            .collect_view()}
                                                    </div>
                                                </button>

                                                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--wh-border-subtle);padding-top:13px;">
                                                    <span class="wh-mono" style="font-size:11px;font-weight:600;color:var(--wh-text-secondary);">
                                                        {runtime}
                                                    </span>
                                                    <div style="display:flex;align-items:center;gap:6px;">
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-sm"
                                                            style="padding:0 9px;"
                                                            title="Chia sẻ liên kết trực tiếp"
                                                            aria-label="Chia sẻ công cụ"
                                                            on:click=move |ev| {
                                                                ev.stop_propagation();
                                                                let url = format!("{}/tools?toolId={}", current_origin(), id);
                                                                ctx.open_share(title, subtitle, url);
                                                            }
                                                        >
                                                            <Icon name="share" size=13 />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-primary wh-btn-sm"
                                                            on:click=move |ev| {
                                                                ev.stop_propagation();
                                                                open_workspace(id);
                                                            }
                                                        >
                                                            <span>"Mở công cụ"</span>
                                                            <Icon name="arrow-up-right" size=13 />
                                                        </button>
                                                    </div>
                                                </div>
                                            </article>
                                        }
                                    })
                                    .collect_view()
                            }}
                        </div>
                    </div>
                }
                .into_any()
            }}
        </div>
    }
}

/* ============================================================================
   TOOL 1: CASIO FX-580VN X SPELL (BASIC OVERFLOW + QUICKCPY++ + HEX TABLE + SNAKE GAME)
   ============================================================================ */

const CASIO_LOOKUP_CHARS: &[char] = &[
    ' ', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R',
    'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '/',
    'Ă', 'Â', 'Đ', 'Ê', 'Ô', 'Ơ', 'Ư', 'Á', 'À', 'Ả', 'Ã', 'Ạ', 'Ắ', 'Ằ', 'Ẳ', 'Ẵ', 'Ặ', 'Ấ', 'Ầ',
    'Ẩ', 'Ẫ', 'Ậ', 'É', 'È', 'Ẻ', 'Ẽ', 'Ẹ', 'Ế', 'Ề', 'Ể', 'Ễ', 'Ệ', 'Í', 'Ì', 'Ỉ', 'Ĩ', 'Ị', 'Ó',
    'Ò', 'Ỏ', 'Õ', 'Ọ', 'Ố', 'Ồ', 'Ổ', 'Ỗ', 'Ộ', 'Ớ', 'Ờ', 'Ở', 'Ỡ', 'Ợ', 'Ú', 'Ù', 'Ủ', 'Ũ', 'Ụ',
    'Ứ', 'Ừ', 'Ử', 'Ữ', 'Ự', 'Ý', 'Ỳ', 'Ỷ', 'Ỹ', 'Ỵ', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i',
    'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
];

const SNAKE_HEX_BLOCKS: &[(&str, &str)] = &[
    (
        "Khối Hex 1/7 (Kết thúc: [MENU] [3])",
        "4e d7 86 53 01 00 ea f5 02 00 d0 08 03 00 30 07\n02 00 92 d9 92 d9 a6 7c 01 00 02 26 01 00 00 00\n20 9c 00 00 e8 08 02 00 dc 98 02 00 ff ff ff ff\nce 4f 01 00 74 89 01 00 5e ec 9a 6d 01 00 ff ff\n74 89 01 00 86 ec 9e 3b 01 00 e4 9c 00 00 74 89\n01 00 86 ec d4 76 01 00 74 89 01 00 20 00 a8 c7",
    ),
    (
        "Khối Hex 2/7 (Kết thúc: [MENU] [3])",
        "00 00 d6 4b 01 00 3a 89 01 00 a8 d7 0a 00 7e 3b\n01 00 4e 97 01 00 74 1f 02 00 b0 3a 01 00 78 d9\n74 1f 02 00 72 89 01 00 86 ec 14 66 01 00 74 89\n01 00 84 ec 9e 3b 01 00 00 4c 01 00 02 00 d6 4b\n01 00 70 61 01 00 9e 3b 01 00 d6 4b 01 00 a2 9c\n00 00 82 ec ff ff 7a 6d 01 00 ff ff 18 96 01 00",
    ),
    (
        "Khối Hex 3/7 (Kết thúc: [MENU] [3])",
        "d0 08 03 00 d6 4b 01 00 3a 89 01 00 ca d7 58 00\n7e 3b 01 00 9e 93 01 00 74 89 01 00 d4 e3 9e 3b\n01 00 74 89 01 00 03 03 48 98 00 00 02 26 01 00\n90 ec d0 08 03 00 74 89 01 00 84 ec 9e 3b 01 00\n70 61 01 00 00 4c 01 00 30 1c d8 4b 01 00 74 89\n01 00 d6 e3 00 4c 01 00 d4 e3 32 89 01 00 60 d8",
    ),
    (
        "Khối Hex 4/7 (Kết thúc: [MENU] [3])",
        "d0 08 03 00 86 53 01 00 d6 4b 01 00 9e 93 01 00\n34 7b 01 00 9a d8 1a d3 22 79 01 00 36 16 02 00\n1a d3 82 60 01 00 f8 60 01 00 d0 08 03 00 74 89\n01 00 82 ec 9a 6d 01 00 ff ff 74 89 01 00 02 00\na6 a8 00 00 84 ec a0 9c 00 00 b0 d9 ff ff 9e 3b\n01 00 70 61 01 00 74 89 01 00 03 03 48 98 00 00",
    ),
    (
        "Khối Hex 5/7 (Kết thúc: [MENU] [3])",
        "02 26 01 00 78 ec d0 08 03 00 02 26 01 00 03 03\ne6 9a 00 00 d6 4b 01 00 3a 89 01 00 9e d8 36 00\n7e 3b 01 00 86 53 01 00 9e 93 01 00 80 0e 01 00\nd4 e3 ff ff ff ff 20 9c 00 00 5a 9e 01 00 86 53\n01 00 d6 4b 01 00 28 9c 00 00 e6 9a 00 00 d6 4b\n01 00 3a 89 01 00 d4 d8 46 00 7e 3b 01 00 9e 93",
    ),
    (
        "Khối Hex 6/7 (Kết thúc: [MENU] [3])",
        "01 00 34 7b 01 00 d4 dd 00 0c 36 9d 00 00 34 7b\n01 00 82 ec 7c ec c8 e5 00 00 03 04 02 26 01 00\nd4 e3 d8 39 01 00 00 00 02 26 01 00 5e ec d8 39\n01 00 03 03 02 26 01 00 03 04 48 98 00 00 02 26\n01 00 78 ec d0 08 03 00 74 89 01 00 82 ec 9e 3b\n01 00 74 89 01 00 03 03 48 98 00 00 02 26 01 00",
    ),
    (
        "Khối Hex 7/7 (Kết thúc: [MENU] [3])",
        "76 ec 7e 94 00 00 d0 08 03 00 34 7b 01 00 94 d9\n01 00 d8 39 01 00 a4 30 01 00 a0 02 e0 e9 30 d7\n30 d7 32 89 38 00 ff ff 74 1f 02 00 80 04 00 fd\n40 08 00 03 80 08 03 00 40 04 fd ff 00 00 00 00\n37 36 38 87 31 2c 31 39 d0 a6 33 87 31 2c 36 32\nd0 a6 32 35 36 00 e0 a0 e0 e0 e0 00 30 04 d4 e3",
    ),
];

const SNAKE_STEPS: &[(&str, &str, &str)] = &[
    (
        "Bước 1: Clear vùng RAM 0xE9E0",
        "Reset máy và xóa vùng nhớ đệm tại 0xE9E0 trước khi nạp mã máy.",
        "1) Reset: [SHIFT] [9] [3] [=] [=]\n2) Basic overflow: [SHIFT] [MENU] [1] [3] [x] [ALPHA] [CALC] [SHIFT] [x] [x] [SHIFT] [ ) ] [9] [SHIFT] [ ) ] [9] [9] [9] [CALC] [=] [AC] [←] [DEL] [DEL] [CALC] [=] [←] [SHIFT] [ • ]\n3) Địa chỉ biến: [SHIFT] [7] [4] [8] [SHIFT] [7] [3] [x⁻¹] [SHIFT] [7] [3] [(-)] [SHIFT] [7] [3] [°'\"] [SHIFT] [7] [3] [(-)] [SHIFT] [7] [4] [9]\n4) Xóa ô nhớ: ([←] [×] [DEL]) × 6 lần rồi [×] + [DEL] × 8 lần\n5) Nạp e9e0: [←] [1] [2] [3] [4] [5] [6] [→] [ALPHA] [S<=>D] [→] [ALPHA] [CALC] [1] [0] [ • ] [0] [0] [0] [→] [→] [2] [4] [→] [9] [2] [0] [9] [→] [ALPHA] [S<=>D] [→] [ALPHA] [CALC] [1] [2] [3] [CALC] [=] [=] [=] [AC] [▲] [←] [DEL] [DEL] [DEL] [←] [DEL] [←]\n6) Kết thúc: [0] [0] [4] [SHIFT] [cos] [1] [0] [OPTN] [3] [8] [→] [SHIFT] [8] [1] [5] [6] [→] [0] [0] [0] [0] [3] [0] [=] [ON]",
    ),
    (
        "Bước 2: Chuyển sang Font chữ nhỏ độ phân giải cao",
        "Kích hoạt màn hình ma trận điểm nhỏ trên fx-580VN X.",
        "1) Thực hiện Basic overflow\n2) Điều chỉnh con trỏ: [SHIFT] [ • ] [←] [←] [DEL] [▲] [SHIFT] [8] [▲] [2] [6] [←] [←] [→] [9] [DEL] [←] [ ) ] [ + ]\n3) Bấm 100 chữ số [1] + [+] + 13 chữ số [1] + [CALC] [=]\n4) Bấm 48 chữ số [1] + [SHIFT] [cos] [SHIFT] [x⁻¹] [2] [=] [AC]",
    ),
    (
        "Bước 3: Nạp 7 Khối Hex Game Rắn săn mồi trong Quickcpymax",
        "Quy ước phím Hex: a=[(-)], b=[°'\"], c=[x⁻¹], d=[sin], e=[cos], f=[tan]. Cuối mỗi khối bấm [MENU] [3].",
        "Sau khi mở Quickcpymax bằng 1/2 Basic overflow ([x] [ALPHA] [CALC] [SHIFT] [x] [x] [SHIFT] [ ) ] [9] [SHIFT] [ ) ] [9] [CALC] [=] [←] [SHIFT] [ • ]), lần lượt nhập 7 khối Hex (672 bytes) ở bảng bên dưới.",
    ),
    (
        "Bước 4: Thoát Quickcpymax an toàn",
        "Lưu cấu trúc RAM sau khi bấm [MENU] [3] ở khối 7/7.",
        "[ON] [MENU] [2] [MENU] [1] [SHIFT] [MENU] [1] [3]",
    ),
    (
        "Bước 5: Nhập Launcher kích hoạt CPU chạy Game",
        "Chuyển quyền điều khiển CPU nX-U8/100 vào địa chỉ 0xE9E0 (dùng phím điều hướng ▲ ▼ ◀ ▶ để lái rắn).",
        "1) Thực hiện Basic overflow\n2) Dòng 1: [SHIFT] [7] [4] [8] [SHIFT] [7] [3] [x⁻¹] [SHIFT] [7] [3] [(-)] [SHIFT] [7] [3] [(-)] [SHIFT] [7] [3] [x⁻¹] [SHIFT] [7] [4] [9] [SHIFT] [7] [3] [7] [SHIFT] [7] [3] [7] [SHIFT] [7] [3] [°'\"] [SHIFT] [7] [3] [x⁻¹] -> xóa ô nhớ -> [←] [1] [2] [3] [4] [5] [6] [→] [ALPHA] [S<=>D] [→] [ALPHA] [CALC] [1] [0] [ • ] [0] [0] [0] [→] [→] [2] [0] [→] [1] [2] [0] [9] [→] [ALPHA] [S<=>D] [→] [ALPHA] [CALC] [1] [ • ] [→] [0] [→] [0] [→] [9] [1] [→] [2] [3] [CALC] [=] [=] [=] [AC] [▲] [←] [←] [←] [←] [←] [DEL] [DEL] [DEL] [←] [DEL] [←]\n3) Khởi chạy: [0] [SHIFT] [8] [3] [4] [OPTN] [2] [1] [0] [0] [0] [0] [0] [0] [0] [0] [4] [SHIFT] [cos] [1] [SHIFT] [8] [1] [1] [0] [9] [→] [x⁻¹] [SHIFT] [√] [1] [0] [×] [→] [0] [SHIFT] [7] [3] [ ( ] [→] [0] [0] [OPTN] [3] [8] [→] [0] [0] [4] [SHIFT] [cos] [1] [0] [0] [SHIFT] [Ans] [OPTN] [3] [8] [→] [6] [ALPHA] [÷] [1] [0] [ + ] [→] [0] [0] [√] [→] [2] [x] [CALC] [=]",
    ),
];

#[component]
fn CasioSpellWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let mode = RwSignal::new("var".to_string()); // "var" | "inj" | "snake"
    let output_tab = RwSignal::new("steps".to_string()); // "steps" | "raw" | "hex"
    let single_input = RwSignal::new("PASS KỲ THI".to_string());
    let multi_lines = RwSignal::new(vec![
        "PASS KY THI".to_string(),
        "CASIO FX-580VN X".to_string(),
        "WINDHUB RUST WASM".to_string(),
        "SUCCESS 2026".to_string(),
    ]);
    let copied_flash = RwSignal::new(false);
    let show_hex_modal = RwSignal::new(false);
    let hex_query = RwSignal::new(String::new());

    let compiled = Memo::new(move |_| {
        if mode.get() == "inj" {
            let lines: Vec<String> = multi_lines
                .get()
                .into_iter()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
            compile_casio_580_inj(&lines)
        } else {
            compile_casio_580_var(&single_input.get())
        }
    });

    view! {
        <div style="display:flex;flex-direction:column;gap:18px;">
            {/* Top Mode & Hex Lookup Bar */}
            <div class="wh-surface-inset" style="padding:12px 15px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <span class="wh-mono" style="font-size:11px;font-weight:800;color:var(--wh-text-secondary);">"DÒNG MÁY:"</span>
                    <span class="wh-badge wh-badge-solid-orange">"Casio fx-580VN X"</span>
                    <button
                        type="button"
                        class="wh-badge"
                        style="cursor:pointer;opacity:0.75;"
                        on:click=move |_| ctx.toast("info", "Tính năng cho dòng máy Casio fx-880BTG đang được nghiên cứu!")
                    >
                        <Icon name="lock" size=10 />
                        <span>"fx-880BTG"</span>
                    </button>
                </div>

                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                    <div class="wh-tabs">
                        <button
                            type="button"
                            class="wh-tab"
                            data-active=move || if mode.get() == "var" { "true" } else { "false" }
                            on:click=move |_| {
                                mode.set("var".to_string());
                                copied_flash.set(false);
                            }
                        >
                            "Biến A, B, C"
                        </button>
                        <button
                            type="button"
                            class="wh-tab"
                            data-active=move || if mode.get() == "inj" { "true" } else { "false" }
                            on:click=move |_| {
                                mode.set("inj".to_string());
                                copied_flash.set(false);
                            }
                        >
                            "QuickCPY++ (8 dòng)"
                        </button>
                        <button
                            type="button"
                            class="wh-tab"
                            data-active=move || if mode.get() == "snake" { "true" } else { "false" }
                            on:click=move |_| {
                                mode.set("snake".to_string());
                                copied_flash.set(false);
                            }
                        >
                            <Icon name="gamepad" size=13 />
                            <span>"Game Rắn săn mồi"</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        on:click=move |_| show_hex_modal.update(|v| *v = !*v)
                    >
                        <Icon name="book" size=13 />
                        <span>{move || if show_hex_modal.get() { "Ẩn Bảng mã Hex" } else { "Bảng mã Hex" }}</span>
                    </button>
                </div>
            </div>

            {/* Inline Collapsible Hex Character Lookup Table */}
            <Show when=move || show_hex_modal.get()>
                <div class="wh-card wh-panel-enter" style="padding:16px;border-color:var(--wh-orange-border);display:flex;flex-direction:column;gap:12px;">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                        <div style="font-weight:800;font-size:14px;">
                            "Bảng tra cứu mã Hex Casio fx-580VN X (Nhấn vào ô để chép Hex)"
                        </div>
                        <input
                            type="search"
                            class="wh-input wh-mono"
                            style="max-width:260px;padding:6px 11px;font-size:12px;"
                            placeholder="Tìm ký tự (Ơ, Ệ...) hoặc Hex (F4)..."
                            prop:value=move || hex_query.get()
                            on:input=move |ev| hex_query.set(event_target_value(&ev))
                        />
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(135px, 1fr));gap:7px;max-height:220px;overflow-y:auto;">
                        {move || {
                            let q = hex_query.get().to_lowercase();
                            CASIO_LOOKUP_CHARS
                                .iter()
                                .filter_map(|&ch| {
                                    let hx = char_to_hex(ch)?;
                                    let ch_str = ch.to_string();
                                    if !q.is_empty()
                                        && !ch_str.to_lowercase().contains(&q)
                                        && !hx.to_lowercase().contains(&q)
                                    {
                                        return None;
                                    }
                                    let btn = char_to_button(ch).unwrap_or("");
                                    let hx_copy = hx.to_string();
                                    Some(view! {
                                        <button
                                            type="button"
                                            class="wh-surface-inset"
                                            style="padding:7px 9px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;text-align:left;"
                                            title=btn
                                            on:click=move |_| {
                                                copy_to_clipboard(&hx_copy);
                                                ctx.toast("success", format!("Đã sao chép mã Hex: {}", hx_copy));
                                            }
                                        >
                                            <span style="display:inline-flex;align-items:center;gap:7px;">
                                                <span style="width:24px;height:24px;border-radius:6px;background:var(--wh-orange-soft);color:var(--wh-orange);font-weight:800;display:inline-flex;align-items:center;justify-content:center;" class="wh-mono">
                                                    {if ch == ' ' { "␣".to_string() } else { ch_str }}
                                                </span>
                                                <span class="wh-mono" style="font-size:11.5px;font-weight:700;color:var(--wh-text-primary);">
                                                    {hx}
                                                </span>
                                            </span>
                                            <Icon name="copy" size=11 />
                                        </button>
                                    })
                                })
                                .collect_view()
                        }}
                    </div>
                </div>
            </Show>

            {/* Input Workbench + Authentic ClassWiz LCD Screen */}
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 270px), 1fr));gap:16px;align-items:start;">
                {/* Left Input / Presets */}
                <div class="wh-card" style="padding:18px;display:flex;flex-direction:column;gap:14px;">
                    {move || match mode.get().as_str() {
                        "snake" => view! {
                            <div style="display:flex;flex-direction:column;gap:10px;">
                                <div style="display:flex;align-items:center;justify-content:space-between;">
                                    <span style="font-weight:800;font-size:14.5px;color:var(--wh-orange);">
                                        "Homebrew Native · Game Rắn săn mồi (Snake)"
                                    </span>
                                    <span class="wh-badge wh-badge-success">"672 BYTES · 0xE9E0"</span>
                                </div>
                                <p style="margin:0;font-size:12.5px;color:var(--wh-text-secondary);line-height:1.58;">
                                    "Nạp mã máy Renesas nX-U8/100 trực tiếp vào RAM Casio fx-580VN X thông qua lỗi tràn Basic Overflow & Quickcpymax. Nhấn phím [ON] sẽ khôi phục máy tính nguyên trạng 100%."
                                </p>
                            </div>
                        }.into_any(),

                        "inj" => view! {
                            <div style="display:flex;flex-direction:column;gap:10px;">
                                <div style="display:flex;align-items:center;justify-content:space-between;">
                                    <span style="font-size:12.5px;font-weight:800;">"Trình soạn đa dòng QuickCPY++"</span>
                                    <span class="wh-mono" style="font-size:11px;color:var(--wh-orange);">
                                        {move || format!("{}/8 dòng · tối đa 17 ký tự/dòng", multi_lines.get().len())}
                                    </span>
                                </div>

                                <div style="display:flex;flex-direction:column;gap:7px;">
                                    {move || {
                                        let lines = multi_lines.get();
                                        lines
                                            .into_iter()
                                            .enumerate()
                                            .map(|(idx, val)| {
                                                view! {
                                                    <div style="display:flex;align-items:center;gap:8px;">
                                                        <span class="wh-mono" style="width:56px;font-size:11.5px;font-weight:700;color:var(--wh-orange);flex-shrink:0;">
                                                            {format!("Dòng {}", idx + 1)}
                                                        </span>
                                                        <input
                                                            type="text"
                                                            maxlength=17
                                                            class="wh-input wh-mono"
                                                            style="padding:7px 11px;"
                                                            prop:value=val
                                                            on:input=move |ev| {
                                                                let v = event_target_value(&ev);
                                                                multi_lines.update(|arr| {
                                                                    if let Some(slot) = arr.get_mut(idx) {
                                                                        *slot = v;
                                                                    }
                                                                });
                                                            }
                                                        />
                                                    </div>
                                                }
                                            })
                                            .collect_view()
                                    }}
                                </div>

                                <div style="display:flex;gap:8px;">
                                    <Show when={move || multi_lines.get().len() < 8}>
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-sm"
                                            on:click=move |_| {
                                                multi_lines.update(|arr| {
                                                    let n = arr.len() + 1;
                                                    arr.push(format!("DONG {}", n));
                                                });
                                            }
                                        >
                                            <Icon name="plus" size=13 />
                                            <span>"Thêm dòng"</span>
                                        </button>
                                    </Show>
                                    <Show when={move || multi_lines.get().len() > 1}>
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-ghost wh-btn-sm"
                                            on:click=move |_| {
                                                multi_lines.update(|arr| {
                                                    arr.pop();
                                                });
                                            }
                                        >
                                            <Icon name="trash" size=13 />
                                            <span>"Xóa dòng cuối"</span>
                                        </button>
                                    </Show>
                                </div>
                            </div>
                        }.into_any(),

                        _ => view! {
                            <label style="display:flex;flex-direction:column;gap:7px;">
                                <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:800;">
                                    <span>"Chuỗi văn bản cần hiển thị trên Casio"</span>
                                    <span class="wh-mono" style="color:var(--wh-orange);">
                                        {move || format!("{}/17 ký tự", single_input.get().trim().chars().count())}
                                    </span>
                                </div>
                                <input
                                    type="text"
                                    class=move || if !compiled.get().is_valid { "wh-input wh-mono wh-input-error" } else { "wh-input wh-mono" }
                                    maxlength=17
                                    style="font-size:15px;font-weight:700;"
                                    placeholder="Nhập tối đa 17 ký tự (hỗ trợ tiếng Việt)..."
                                    prop:value=move || single_input.get()
                                    on:input=move |ev| {
                                        single_input.set(event_target_value(&ev));
                                        copied_flash.set(false);
                                    }
                                />
                            </label>
                        }.into_any(),
                    }}

                    {/* Sample Presets (Restored from original CasioSpell) */}
                    <div style="border-top:1px solid var(--wh-border-subtle);padding-top:11px;display:flex;flex-direction:column;gap:7px;">
                        <span class="wh-mono" style="font-size:10.5px;font-weight:800;color:var(--wh-text-secondary);">"MẪU NẠP NHANH"</span>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;">
                            {["PASS KỲ THI", "HELLO CASIO", "I LOVE YOU 3000", "VIỆT NAM 2026"]
                                .into_iter()
                                .map(|sample| {
                                    view! {
                                        <button
                                            type="button"
                                            class="wh-btn wh-btn-sm"
                                            on:click=move |_| {
                                                mode.set("var".to_string());
                                                single_input.set(sample.to_string());
                                            }
                                        >
                                            {sample}
                                        </button>
                                    }
                                })
                                .collect_view()}
                            <button
                                type="button"
                                class="wh-btn wh-btn-primary wh-btn-sm"
                                on:click=move |_| mode.set("snake".to_string())
                            >
                                <Icon name="gamepad" size=13 />
                                <span>"Rắn săn mồi (Native)"</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Right: Authentic ClassWiz LCD Screen + Telemetry */}
                <div class="wh-card" style="padding:18px;display:flex;flex-direction:column;gap:12px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                        <span class="wh-mono" style="font-size:10.5px;font-weight:800;color:var(--wh-text-secondary);">"MÔ PHỎNG MÀN HÌNH LCD CLASSWIZ"</span>
                        <span class="wh-mono" style="font-size:10.5px;font-weight:800;color:var(--wh-success);">"192 × 63 px"</span>
                    </div>

                    <div style="border-radius:12px;border:2px solid #2d3542;background:#c7d5c6;padding:12px 14px;color:#121a14;box-shadow:inset 0 2px 8px rgba(0,0,0,0.28);">
                        <div class="wh-mono" style="display:flex;justify-content:space-between;border-bottom:1px solid rgba(0,0,0,0.14);padding-bottom:4px;font-size:9.5px;font-weight:800;opacity:0.8;">
                            <span>"M · D · Math ▲"</span>
                            <span>"fx-580VN X"</span>
                        </div>
                        <div class="wh-mono" style="min-height:48px;display:flex;flex-direction:column;justify-content:center;padding:8px 0 4px;">
                            {move || {
                                if mode.get() == "snake" {
                                    view! {
                                        <div style="font-size:12.5px;font-weight:900;letter-spacing:0.1em;line-height:1.45;">
                                            <div>"SNAKE GAME v1.0"</div>
                                            <div>"ADDR: 0xE9E0 · READY"</div>
                                        </div>
                                    }.into_any()
                                } else if mode.get() == "inj" {
                                    let lines: Vec<String> = multi_lines
                                        .get()
                                        .into_iter()
                                        .filter(|s| !s.trim().is_empty())
                                        .take(4)
                                        .collect();
                                    view! {
                                        <div style="font-size:12px;font-weight:900;letter-spacing:0.1em;line-height:1.4;">
                                            {lines.into_iter().map(|l| view! { <div>{l}</div> }).collect_view()}
                                        </div>
                                    }.into_any()
                                } else {
                                    let disp = compiled.get().centered_text;
                                    view! {
                                        <div style="text-align:center;font-size:16px;font-weight:900;letter-spacing:0.12em;white-space:pre;">
                                            {if disp.is_empty() { single_input.get() } else { disp }}
                                        </div>
                                    }.into_any()
                                }
                            }}
                        </div>
                    </div>

                    <div class="wh-surface-inset wh-mono" style="padding:10px 13px;display:flex;align-items:center;justify-content:space-between;font-size:11.5px;">
                        <span style="color:var(--wh-text-secondary);">"Địa chỉ & Biến nạp"</span>
                        <strong style="color:var(--wh-orange);">
                            {move || {
                                if mode.get() == "snake" {
                                    "0xE9E0 · 7 Khối Hex".to_string()
                                } else {
                                    let r = compiled.get();
                                    if r.variables_printed.is_empty() {
                                        format!("0x{}", r.address)
                                    } else {
                                        format!("0x{} · Biến {}", r.address, r.variables_printed.join(", "))
                                    }
                                }
                            }}
                        </strong>
                    </div>

                    <Show when=move || mode.get() != "snake">
                        <button
                            type="button"
                            class=move || if copied_flash.get() { "wh-btn wh-btn-primary wh-celebrate" } else { "wh-btn wh-btn-primary" }
                            on:click=move |_| {
                                let raw = compiled.get().raw_terminal_output;
                                copy_to_clipboard(&raw);
                                copied_flash.set(true);
                                ctx.toast("success", "Đã sao chép toàn bộ hướng dẫn mã máy Casio!");
                            }
                        >
                            <Icon name=Signal::derive(move || if copied_flash.get() { "check" } else { "copy" }) size=14 />
                            <span>{move || if copied_flash.get() { "Đã sao chép toàn bộ!" } else { "Sao chép toàn bộ lệnh" }}</span>
                        </button>
                    </Show>
                </div>
            </div>

            {/* Output Section: Snake Game Guide OR Steps / Raw Console / Hex Breakdown Tabs */}
            {move || {
                if mode.get() == "snake" {
                    view! {
                        <div class="wh-panel-enter" style="display:flex;flex-direction:column;gap:14px;">
                            {SNAKE_STEPS
                                .iter()
                                .map(|(title, desc, keys)| {
                                    let keys_copy = (*keys).to_string();
                                    view! {
                                        <div class="wh-card" style="padding:16px 18px;display:flex;flex-direction:column;gap:8px;">
                                            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                                <span style="font-weight:800;font-size:14px;color:var(--wh-orange);">{*title}</span>
                                                <button
                                                    type="button"
                                                    class="wh-btn wh-btn-sm"
                                                    on:click=move |_| {
                                                        copy_to_clipboard(&keys_copy);
                                                        ctx.toast("success", "Đã sao chép bước hướng dẫn!");
                                                    }
                                                >
                                                    <Icon name="copy" size=12 />
                                                    <span>"Chép bước"</span>
                                                </button>
                                            </div>
                                            <div style="font-size:12px;color:var(--wh-text-secondary);">{*desc}</div>
                                            <pre class="wh-mono wh-surface-inset" style="margin:0;padding:11px 13px;font-size:11.5px;white-space:pre-wrap;word-break:break-word;color:var(--wh-text-primary);">
                                                {*keys}
                                            </pre>
                                        </div>
                                    }
                                })
                                .collect_view()}

                            <div class="wh-card" style="padding:18px;display:flex;flex-direction:column;gap:12px;border-color:var(--wh-orange-border);">
                                <div style="font-weight:800;font-size:14.5px;">"7 Khối Mã Máy Hex Rắn Săn Mồi (672 bytes)"</div>
                                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 260px), 1fr));gap:10px;">
                                    {SNAKE_HEX_BLOCKS
                                        .iter()
                                        .map(|(blk_title, hex_body)| {
                                            let hx_copy = (*hex_body).to_string();
                                            view! {
                                                <div class="wh-surface-inset" style="padding:12px;display:flex;flex-direction:column;gap:8px;">
                                                    <div style="display:flex;align-items:center;justify-content:space-between;">
                                                        <span class="wh-mono" style="font-size:11.5px;font-weight:800;color:var(--wh-orange);">{*blk_title}</span>
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-sm"
                                                            style="min-height:26px;padding:0 8px;"
                                                            on:click=move |_| {
                                                                copy_to_clipboard(&hx_copy);
                                                                ctx.toast("success", "Đã sao chép khối Hex!");
                                                            }
                                                        >
                                                            <Icon name="copy" size=11 />
                                                        </button>
                                                    </div>
                                                    <pre class="wh-mono" style="margin:0;font-size:11px;line-height:1.45;color:var(--wh-text-primary);overflow-x:auto;">
                                                        {*hex_body}
                                                    </pre>
                                                </div>
                                            }
                                        })
                                        .collect_view()}
                                </div>
                            </div>
                        </div>
                    }.into_any()
                } else {
                    let res = compiled.get();
                    if !res.is_valid {
                        return view! {
                            <div style="padding:14px;border-radius:var(--wh-radius-sm);background:var(--wh-danger-soft);border:1.5px solid var(--wh-danger);color:var(--wh-danger);font-weight:700;">
                                {res.error}
                            </div>
                        }.into_any();
                    }

                    view! {
                        <div style="display:flex;flex-direction:column;gap:14px;">
                            <div class="wh-tabs">
                                {[
                                    ("steps", "Hướng dẫn bấm phím"),
                                    ("raw", "Màn hình Console"),
                                    ("hex", "Giải mã Byte Hex"),
                                ]
                                .into_iter()
                                .map(|(tid, lbl)| {
                                    view! {
                                        <button
                                            type="button"
                                            class="wh-tab"
                                            data-active=move || if output_tab.get() == tid { "true" } else { "false" }
                                            on:click=move |_| output_tab.set(tid.to_string())
                                        >
                                            {lbl}
                                        </button>
                                    }
                                })
                                .collect_view()}
                            </div>

                            {move || match output_tab.get().as_str() {
                                "raw" => {
                                    let raw_out = compiled.get().raw_terminal_output;
                                    view! {
                                        <pre
                                            class="wh-mono wh-card wh-panel-enter"
                                            style="margin:0;padding:18px;background:#000000;border-color:var(--wh-orange-border);color:var(--wh-orange-secondary);font-size:12.5px;line-height:1.6;white-space:pre-wrap;overflow-x:auto;"
                                        >
                                            {raw_out}
                                        </pre>
                                    }.into_any()
                                }
                                "hex" => {
                                    let bd = compiled.get().breakdown;
                                    view! {
                                        <div class="wh-card wh-panel-enter" style="overflow:hidden;">
                                            <div style="overflow-x:auto;">
                                                <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
                                                    <thead>
                                                        <tr style="background:var(--wh-elevated-surface);text-align:left;color:var(--wh-text-secondary);">
                                                            <th style="padding:9px 13px;">"Ký tự"</th>
                                                            <th style="padding:9px 13px;">"Byte Hex"</th>
                                                            <th style="padding:9px 13px;">"Nguồn nạp"</th>
                                                            <th style="padding:9px 13px;">"Tổ hợp phím Casio"</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {bd.into_iter().map(|b| {
                                                            view! {
                                                                <tr style="border-top:1px solid var(--wh-border-subtle);">
                                                                    <td class="wh-mono" style="padding:8px 13px;font-weight:800;">
                                                                        {if b.ch == " " { "␣".to_string() } else { b.ch }}
                                                                    </td>
                                                                    <td class="wh-mono" style="padding:8px 13px;font-weight:800;color:var(--wh-orange);">
                                                                        {b.hex}
                                                                    </td>
                                                                    <td style="padding:8px 13px;color:var(--wh-text-secondary);">{b.source}</td>
                                                                    <td class="wh-mono" style="padding:8px 13px;">{b.button}</td>
                                                                </tr>
                                                            }
                                                        }).collect_view()}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    }.into_any()
                                }
                                _ => {
                                    let steps = compiled.get().steps;
                                    view! {
                                        <div style="display:flex;flex-direction:column;gap:10px;">
                                            {steps.into_iter().map(|s| {
                                                let k_copy = s.keys.clone();
                                                view! {
                                                    <div class="wh-card" style="padding:14px 16px;display:flex;flex-direction:column;gap:7px;">
                                                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                                            <span style="font-weight:800;font-size:13.5px;color:var(--wh-orange);">{s.title}</span>
                                                            <button
                                                                type="button"
                                                                class="wh-btn wh-btn-sm"
                                                                style="min-height:26px;padding:0 9px;"
                                                                on:click=move |_| {
                                                                    copy_to_clipboard(&k_copy);
                                                                    ctx.toast("success", "Đã sao chép dãy phím!");
                                                                }
                                                            >
                                                                <Icon name="copy" size=11 />
                                                                <span>"Chép phím"</span>
                                                            </button>
                                                        </div>
                                                        <div style="font-size:12px;color:var(--wh-text-secondary);">{s.desc}</div>
                                                        <pre class="wh-mono wh-surface-inset" style="margin:0;padding:10px 12px;font-size:12px;white-space:pre-wrap;word-break:break-word;color:var(--wh-text-primary);">
                                                            {s.keys}
                                                        </pre>
                                                        {if !s.ways_to_input.is_empty() {
                                                            view! {
                                                                <pre class="wh-mono" style="margin:0;padding:8px 10px;border-radius:8px;background:var(--wh-elevated-black);font-size:11px;white-space:pre-wrap;color:var(--wh-text-secondary);">
                                                                    {s.ways_to_input.join("\n")}
                                                                </pre>
                                                            }.into_any()
                                                        } else {
                                                            view! { <span /> }.into_any()
                                                        }}
                                                    </div>
                                                }
                                            }).collect_view()}
                                        </div>
                                    }.into_any()
                                }
                            }}
                        </div>
                    }.into_any()
                }
            }}
        </div>
    }
}

/* ============================================================================
   TOOL 2: IMAGE -> ASCII / BRAILLE / DITHER STUDIO (RESPONSIVE + SVG/HTML/PNG + COLOR)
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

fn escape_html_char(ch: char, out: &mut String) {
    match ch {
        '&' => out.push_str("&amp;"),
        '<' => out.push_str("&lt;"),
        '>' => out.push_str("&gt;"),
        '"' => out.push_str("&quot;"),
        '\'' => out.push_str("&#39;"),
        _ => out.push(ch),
    }
}

fn build_colored_ascii_html(text: &str, colors: &[u8], columns: usize) -> String {
    let mut html = String::with_capacity(text.len() * 24);
    for (y, line) in text.split('\n').enumerate() {
        if y > 0 {
            html.push('\n');
        }
        for (x, ch) in line.chars().enumerate() {
            if ch == ' ' {
                html.push(' ');
                continue;
            }
            let off = (y * columns + x) * 3;
            if colors.len() >= off + 3 {
                html.push_str(&format!(
                    "<span style=\"color:rgb({},{},{})\">",
                    colors[off],
                    colors[off + 1],
                    colors[off + 2]
                ));
                escape_html_char(ch, &mut html);
                html.push_str("</span>");
            } else {
                escape_html_char(ch, &mut html);
            }
        }
    }
    html
}

#[component]
fn ImageArtStudioWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let uploaded_data_url = RwSignal::new(Option::<String>::None);
    let mode = RwSignal::new("braille".to_string());
    let custom_chars = RwSignal::new("WINDHUB01 ".to_string());
    let columns = RwSignal::new(88_usize);
    let brightness = RwSignal::new(4.0_f32);
    let contrast = RwSignal::new(18.0_f32);
    let sharpness = RwSignal::new(25.0_f32);
    let font_px = RwSignal::new(10_u32);
    let invert = RwSignal::new(false);
    let colorize = RwSignal::new(true);
    let live_color_preview = RwSignal::new(false);
    let stage_view = RwSignal::new("result".to_string()); // "result" | "split"
    let render_ms = RwSignal::new(0.0_f64);
    let copied_txt = RwSignal::new(false);

    let output_sig = RwSignal::new(Option::<AsciiRenderOutput>::None);

    let trigger_render = move || {
        let m = mode.get_untracked();
        let cols = columns.get_untracked().clamp(24, 180);
        let rows = (cols * 9 / 18).max(14);
        let is_braille = m == "braille";
        let is_half = m == "half-block";
        let actual_mode = if is_half {
            "block".to_string()
        } else if m == "color" {
            "classic".to_string()
        } else {
            m.clone()
        };
        let block_style = if is_half { "half".to_string() } else { "solid".to_string() };

        let scale_x = if is_braille { 2 } else { 1 };
        let scale_y = if is_braille { 4 } else if is_half { 2 } else { 1 };
        let pw = cols * scale_x;
        let ph = rows * scale_y;

        let mut adjusted_settings = AsciiRenderSettings {
            columns: cols,
            rows,
            mode: actual_mode,
            characters: if m == "custom" {
                let c = custom_chars.get_untracked();
                if c.chars().count() >= 2 { c } else { "@%#*+=-:. ".to_string() }
            } else {
                "@%#*+=-:. ".to_string()
            },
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
        if m == "dither" || m == "atkinson" || m == "ordered" {
            adjusted_settings.mode = "dither".to_string();
        }
        if m == "color" {
            live_color_preview.set(true);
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
        let _ = custom_chars.get();
        let _ = columns.get();
        let _ = brightness.get();
        let _ = contrast.get();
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
        <div style="display:flex;flex-direction:column;gap:16px;">
            {/* Action Toolbar */}
            <div class="wh-surface-inset" style="padding:12px 15px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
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

                    <span class="wh-badge wh-badge-orange">
                        {move || format!("WASM {:.2} ms", render_ms.get())}
                    </span>

                    <Show when=move || uploaded_data_url.get().is_some()>
                        <div class="wh-tabs">
                            <button
                                type="button"
                                class="wh-tab"
                                style="min-height:27px;padding:0 10px;font-size:11.5px;"
                                data-active=move || if stage_view.get() == "result" { "true" } else { "false" }
                                on:click=move |_| stage_view.set("result".to_string())
                            >
                                "Kết quả ASCII"
                            </button>
                            <button
                                type="button"
                                class="wh-tab"
                                style="min-height:27px;padding:0 10px;font-size:11.5px;"
                                data-active=move || if stage_view.get() == "split" { "true" } else { "false" }
                                on:click=move |_| stage_view.set("split".to_string())
                            >
                                "Song song ảnh gốc"
                            </button>
                        </div>
                    </Show>
                </div>

                {/* Full Export Suite: Copy, .TXT, .PNG, .SVG, .HTML */}
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    <button
                        type="button"
                        class=move || if copied_txt.get() { "wh-btn wh-btn-primary wh-btn-sm wh-celebrate" } else { "wh-btn wh-btn-sm" }
                        on:click=move |_| {
                            if let Some(out) = output_sig.get_untracked() {
                                copy_to_clipboard(&out.text);
                                copied_txt.set(true);
                                ctx.toast("success", "Đã sao chép bản vẽ ASCII!");
                            }
                        }
                    >
                        <Icon name=Signal::derive(move || if copied_txt.get() { "check" } else { "copy" }) size=13 />
                        <span>{move || if copied_txt.get() { "Đã Copy" } else { "Copy" }}</span>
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
                        <span>".TXT"</span>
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
                                ctx.toast("success", "Đang xuất ảnh .PNG!");
                            }
                        }
                    >
                        <span>".PNG"</span>
                    </button>

                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        on:click=move |_| {
                            if let Some(out) = output_sig.get_untracked() {
                                export_ascii_svg_or_html(
                                    "svg",
                                    "windhub-ascii-art.svg",
                                    &out.text,
                                    &out.colors,
                                    out.columns,
                                    colorize.get_untracked(),
                                    "#000000",
                                );
                                ctx.toast("success", "Đã xuất vector .SVG!");
                            }
                        }
                    >
                        <span>".SVG"</span>
                    </button>

                    <button
                        type="button"
                        class="wh-btn wh-btn-sm"
                        on:click=move |_| {
                            if let Some(out) = output_sig.get_untracked() {
                                export_ascii_svg_or_html(
                                    "html",
                                    "windhub-ascii-art.html",
                                    &out.text,
                                    &out.colors,
                                    out.columns,
                                    colorize.get_untracked(),
                                    "#000000",
                                );
                                ctx.toast("success", "Đã xuất trang .HTML!");
                            }
                        }
                    >
                        <span>".HTML"</span>
                    </button>
                </div>
            </div>

            {/* Responsive 2-Column Layout (.wh-ascii-layout collapses cleanly to 1-col on mobile <=860px!) */}
            <div class="wh-ascii-layout">
                {/* Controls Rail */}
                <div class="wh-card" style="padding:16px;display:flex;flex-direction:column;gap:13px;">
                    <label style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:700;">
                        <span>"Chế độ kết xuất (10 Modes)"</span>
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
                            <option value="color">"Colored RGB ASCII"</option>
                            <option value="unicode">"Block Shade (█▓▒░●·)"</option>
                            <option value="half-block">"Half-Block (▀▄█)"</option>
                            <option value="edge">"Sobel Edge Detection"</option>
                            <option value="dither">"Floyd–Steinberg Dither"</option>
                            <option value="atkinson">"Atkinson Dither"</option>
                            <option value="ordered">"Ordered Bayer 4x4"</option>
                            <option value="custom">"Custom Glyph (Tự nhập ký tự)"</option>
                        </select>
                    </label>

                    <Show when=move || mode.get() == "custom">
                        <label style="display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700;">
                            <span>"Chuỗi ký tự tùy chỉnh (Đậm → Nhạt)"</span>
                            <input
                                type="text"
                                class="wh-input wh-mono"
                                prop:value=move || custom_chars.get()
                                on:input=move |ev| custom_chars.set(event_target_value(&ev))
                            />
                        </label>
                    </Show>

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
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

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:700;">"Độ sáng (Brightness)"</span>
                            <span class="wh-mono" style="font-weight:800;color:var(--wh-orange);">{move || format!("{:.0}", brightness.get())}</span>
                        </div>
                        <input
                            type="range"
                            class="wh-range"
                            min=-60
                            max=60
                            prop:value=move || brightness.get()
                            on:input=move |ev| {
                                if let Ok(v) = event_target_value(&ev).parse::<f32>() {
                                    brightness.set(v);
                                }
                            }
                        />
                    </label>

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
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

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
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

                    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
                        <div style="display:flex;justify-content:space-between;">
                            <span style="font-weight:700;">"Cỡ chữ xem trước (Zoom)"</span>
                            <span class="wh-mono" style="font-weight:800;color:var(--wh-orange);">{move || format!("{}px", font_px.get())}</span>
                        </div>
                        <input
                            type="range"
                            class="wh-range"
                            min=6
                            max=16
                            prop:value=move || font_px.get()
                            on:input=move |ev| {
                                if let Ok(v) = event_target_value(&ev).parse::<u32>() {
                                    font_px.set(v);
                                }
                            }
                        />
                    </label>

                    <div style="display:flex;flex-direction:column;gap:10px;padding-top:6px;border-top:1px solid var(--wh-border-subtle);">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                            <span style="font-size:12.5px;font-weight:700;">"Hiển thị màu RGB trực tiếp"</span>
                            <button
                                type="button"
                                role="switch"
                                class=move || if live_color_preview.get() { "wh-switch is-checked" } else { "wh-switch" }
                                aria-label="Hiển thị màu RGB trực tiếp"
                                aria-checked=move || if live_color_preview.get() { "true" } else { "false" }
                                data-checked=move || if live_color_preview.get() { "true" } else { "false" }
                                on:click=move |_| live_color_preview.update(|v| *v = !*v)
                            >
                                <span class="wh-switch-thumb" />
                            </button>
                        </div>

                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                            <span style="font-size:12.5px;font-weight:700;">"Đảo chiều sáng / tối"</span>
                            <button
                                type="button"
                                role="switch"
                                class=move || if invert.get() { "wh-switch is-checked" } else { "wh-switch" }
                                aria-label="Đảo chiều sáng tối"
                                aria-checked=move || if invert.get() { "true" } else { "false" }
                                data-checked=move || if invert.get() { "true" } else { "false" }
                                on:click=move |_| invert.update(|v| *v = !*v)
                            >
                                <span class="wh-switch-thumb" />
                            </button>
                        </div>

                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                            <span style="font-size:12.5px;font-weight:700;">"Giữ màu khi xuất PNG/SVG"</span>
                            <button
                                type="button"
                                role="switch"
                                class=move || if colorize.get() { "wh-switch is-checked" } else { "wh-switch" }
                                aria-label="Giữ màu gốc khi xuất"
                                aria-checked=move || if colorize.get() { "true" } else { "false" }
                                data-checked=move || if colorize.get() { "true" } else { "false" }
                                on:click=move |_| colorize.update(|v| *v = !*v)
                            >
                                <span class="wh-switch-thumb" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Live Pure Black ASCII Canvas Stage (+ Optional Split Source Preview) */}
                <div style="display:flex;flex-direction:column;gap:12px;min-width:0;">
                    {move || {
                        if stage_view.get() == "split" {
                            if let Some(src) = uploaded_data_url.get() {
                                return view! {
                                    <div class="wh-surface-inset" style="padding:10px;display:flex;align-items:center;justify-content:center;max-height:220px;overflow:hidden;">
                                        <img src=src alt="Ảnh gốc" style="max-height:200px;max-width:100%;object-fit:contain;border-radius:10px;" />
                                    </div>
                                }.into_any();
                            }
                        }
                        view! { <span /> }.into_any()
                    }}

                    <div
                        style="min-width:0;border-radius:var(--wh-radius-lg);background:#000000;border:1.5px solid var(--wh-border-strong);padding:16px;overflow:auto;max-height:540px;"
                    >
                        {move || {
                            let fz = font_px.get();
                            let Some(out) = output_sig.get() else {
                                return view! {
                                    <div style="color:var(--wh-text-secondary);font-size:12.5px;">"Đang khởi tạo bộ đệm điểm ảnh WASM..."</div>
                                }.into_any();
                            };
                            if live_color_preview.get() && !out.colors.is_empty() {
                                let colored_html = build_colored_ascii_html(&out.text, &out.colors, out.columns);
                                view! {
                                    <pre
                                        class="wh-mono"
                                        style=format!("margin:0;font-size:{}px;line-height:1.15;letter-spacing:0;color:#ffffff;white-space:pre;", fz)
                                        inner_html=colored_html
                                    />
                                }.into_any()
                            } else {
                                view! {
                                    <pre
                                        class="wh-mono"
                                        style=format!("margin:0;font-size:{}px;line-height:1.15;letter-spacing:0;color:#ffffff;white-space:pre;", fz)
                                    >
                                        {out.text}
                                    </pre>
                                }.into_any()
                            }
                        }}
                    </div>
                </div>
            </div>
        </div>
    }
}

/* ============================================================================
   TOOL 3: VOCABULARY PRACTICE (COMPATIBLE WITH `windhub-vocabulary-practice` + MULTI-BOARD + VI<->EN)
   ============================================================================ */

const VOCAB_PRIMARY_STORAGE_KEY: &str = "windhub-vocabulary-practice";
const VOCAB_FALLBACK_KEY: &str = "windhub_vocab_boards_v1";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct VocabWordItem {
    id: String,
    english: String,
    vietnamese: String,
    created_at: f64,
}

impl Default for VocabWordItem {
    fn default() -> Self {
        Self {
            id: String::new(),
            english: String::new(),
            vietnamese: String::new(),
            created_at: 0.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct VocabBoard {
    id: String,
    name: String,
    words: Vec<VocabWordItem>,
    collapsed: bool,
}

impl Default for VocabBoard {
    fn default() -> Self {
        Self {
            id: "default-vocabulary-board".to_string(),
            name: "Từ vựng của tôi".to_string(),
            collapsed: false,
            words: vec![
                VocabWordItem {
                    id: "w-1".into(),
                    english: "architecture".into(),
                    vietnamese: "kiến trúc".into(),
                    created_at: 0.0,
                },
                VocabWordItem {
                    id: "w-2".into(),
                    english: "concurrency".into(),
                    vietnamese: "xử lý đồng thời; tính đồng thời".into(),
                    created_at: 0.0,
                },
                VocabWordItem {
                    id: "w-3".into(),
                    english: "latency".into(),
                    vietnamese: "độ trễ".into(),
                    created_at: 0.0,
                },
            ],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct VocabLibraryStore {
    boards: Vec<VocabBoard>,
    selected_board_ids: Vec<String>,
}

impl Default for VocabLibraryStore {
    fn default() -> Self {
        let def = VocabBoard::default();
        let id = def.id.clone();
        Self {
            boards: vec![def],
            selected_board_ids: vec![id],
        }
    }
}

fn load_vocab_library() -> VocabLibraryStore {
    if let Some(raw) = ls_get(VOCAB_PRIMARY_STORAGE_KEY) {
        if let Ok(lib) = serde_json::from_str::<VocabLibraryStore>(&raw) {
            if !lib.boards.is_empty() {
                let mut selected = lib.selected_board_ids;
                if selected.is_empty() {
                    selected.push(lib.boards[0].id.clone());
                }
                return VocabLibraryStore {
                    boards: lib.boards,
                    selected_board_ids: selected,
                };
            }
        }
        if let Ok(words) = serde_json::from_str::<Vec<VocabWordItem>>(&raw) {
            if !words.is_empty() {
                let b = VocabBoard {
                    words,
                    ..Default::default()
                };
                let id = b.id.clone();
                return VocabLibraryStore {
                    boards: vec![b],
                    selected_board_ids: vec![id],
                };
            }
        }
    }
    if let Some(fallback_raw) = ls_get(VOCAB_FALLBACK_KEY) {
        if let Ok(boards) = serde_json::from_str::<Vec<VocabBoard>>(&fallback_raw) {
            if !boards.is_empty() {
                let ids = boards.iter().map(|b| b.id.clone()).collect();
                return VocabLibraryStore {
                    boards,
                    selected_board_ids: ids,
                };
            }
        }
    }
    VocabLibraryStore::default()
}

fn save_vocab_library(lib: &VocabLibraryStore) {
    if let Ok(raw) = serde_json::to_string(lib) {
        ls_set(VOCAB_PRIMARY_STORAGE_KEY, &raw);
    }
}

#[component]
fn VocabularyWorkspace() -> impl IntoView {
    let ctx = expect_context::<AppContext>();
    let library = RwSignal::new(load_vocab_library());
    let active_board_idx = RwSignal::new(0_usize);
    let tab = RwSignal::new("practice".to_string()); // "practice" | "list" | "import"

    let new_board_name = RwSignal::new(String::new());
    let renaming_board_idx = RwSignal::new(Option::<usize>::None);
    let rename_board_text = RwSignal::new(String::new());

    let en_input = RwSignal::new(String::new());
    let vi_input = RwSignal::new(String::new());
    let editing_word_id = RwSignal::new(Option::<String>::None);
    let bulk_text = RwSignal::new(String::new());
    let bulk_vi_first = RwSignal::new(false);

    // Active Recall session state (supports Vi->En & En->Vi + missed-word retry + session summary!)
    let direction = RwSignal::new("vi_to_en".to_string()); // "vi_to_en" | "en_to_vi"
    let quiz_index = RwSignal::new(0_usize);
    let answer_input = RwSignal::new(String::new());
    let attempts_used = RwSignal::new(0_u8);
    let streak_count = RwSignal::new(0_u32);
    let solved_count = RwSignal::new(0_usize);
    let missed_words = RwSignal::new(Vec::<VocabWordItem>::new());
    let retry_queue = RwSignal::new(Option::<Vec<VocabWordItem>>::None);
    let session_done = RwSignal::new(false);
    let feedback = RwSignal::new(String::new());
    let feedback_kind = RwSignal::new("neutral"); // "correct" | "miss" | "neutral"

    let active_practice_pool = Memo::new(move |_| {
        if let Some(rq) = retry_queue.get() {
            return rq;
        }
        let lib = library.get();
        lib.boards
            .iter()
            .filter(|b| lib.selected_board_ids.contains(&b.id))
            .flat_map(|b| b.words.clone())
            .collect::<Vec<_>>()
    });

    let reset_session = move || {
        quiz_index.set(0);
        attempts_used.set(0);
        streak_count.set(0);
        solved_count.set(0);
        missed_words.set(Vec::new());
        retry_queue.set(None);
        session_done.set(false);
        answer_input.set(String::new());
        feedback.set(String::new());
        feedback_kind.set("neutral");
    };

    let save_word_submit = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let en = en_input.get_untracked().trim().to_string();
        let vi = vi_input.get_untracked().trim().to_string();
        if en.is_empty() || vi.is_empty() {
            return;
        }
        let b_idx = active_board_idx.get_untracked();
        let edit_id = editing_word_id.get_untracked();

        library.update(|lib| {
            if let Some(board) = lib.boards.get_mut(b_idx) {
                if let Some(wid) = edit_id {
                    if let Some(w) = board.words.iter_mut().find(|x| x.id == wid) {
                        w.english = en;
                        w.vietnamese = vi;
                    }
                } else {
                    board.words.insert(
                        0,
                        VocabWordItem {
                            id: format!("w-{}", js_sys::Date::now() as u64),
                            english: en,
                            vietnamese: vi,
                            created_at: js_sys::Date::now(),
                        },
                    );
                }
            }
            save_vocab_library(lib);
        });
        editing_word_id.set(None);
        en_input.set(String::new());
        vi_input.set(String::new());
        ctx.toast("success", "Đã lưu cặp từ vựng!");
    };

    let run_bulk_import = move |_| {
        let raw = bulk_text.get_untracked();
        let parsed = parse_vocabulary_text(&raw, bulk_vi_first.get_untracked());
        if parsed.entries.is_empty() {
            ctx.toast("error", "Không tìm thấy cặp từ hợp lệ (dùng dấu ->, :, - hoặc Tab).");
            return;
        }
        let added_count = parsed.entries.len();
        let b_idx = active_board_idx.get_untracked();
        library.update(|lib| {
            if let Some(board) = lib.boards.get_mut(b_idx) {
                for (i, pair) in parsed.entries.into_iter().enumerate() {
                    board.words.push(VocabWordItem {
                        id: format!("wb-{}-{}", js_sys::Date::now() as u64, i),
                        english: pair.english,
                        vietnamese: pair.vietnamese,
                        created_at: js_sys::Date::now(),
                    });
                }
            }
            save_vocab_library(lib);
        });
        bulk_text.set(String::new());
        tab.set("list".to_string());
        ctx.toast("success", format!("Đã bóc tách & nhập {} từ vựng!", added_count));
    };

    let check_recall_answer = move |ev: web_sys::SubmitEvent| {
        ev.prevent_default();
        let pool = active_practice_pool.get_untracked();
        if pool.is_empty() {
            return;
        }
        let q_idx = quiz_index.get_untracked();
        if q_idx >= pool.len() {
            session_done.set(true);
            return;
        }
        let word = &pool[q_idx];
        let ans = answer_input.get_untracked();
        if ans.trim().is_empty() {
            return;
        }

        let is_vi_to_en = direction.get_untracked() == "vi_to_en";
        let expected = if is_vi_to_en { &word.english } else { &word.vietnamese };

        if is_answer_correct(&ans, expected) {
            feedback_kind.set("correct");
            streak_count.update(|s| *s += 1);
            solved_count.update(|c| *c += 1);
            feedback.set(format!("Chính xác! {} = {}", word.english, word.vietnamese));
            answer_input.set(String::new());
            attempts_used.set(0);
            if q_idx + 1 >= pool.len() {
                session_done.set(true);
            } else {
                quiz_index.set(q_idx + 1);
            }
        } else {
            feedback_kind.set("miss");
            streak_count.set(0);
            let next_att = attempts_used.get_untracked() + 1;
            if next_att >= 3 {
                let missed_item = word.clone();
                missed_words.update(|m| {
                    if !m.iter().any(|x| x.id == missed_item.id) {
                        m.push(missed_item);
                    }
                });
                feedback.set(format!(
                    "Đã hết 3 lượt. Đáp án đúng: {} = {}",
                    word.english, word.vietnamese
                ));
                answer_input.set(String::new());
                attempts_used.set(0);
                if q_idx + 1 >= pool.len() {
                    session_done.set(true);
                } else {
                    quiz_index.set(q_idx + 1);
                }
            } else {
                attempts_used.set(next_att);
                let hint: String = expected.chars().take(2).collect();
                feedback.set(format!(
                    "Chưa khớp (Lượt {}/3). Gợi ý: \"{}...\"",
                    next_att, hint
                ));
            }
        }
    };

    view! {
        <div style="display:flex;flex-direction:column;gap:16px;">
            {/* Mode Switcher Tabs */}
            <div class="wh-surface-inset" style="padding:11px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                <div style="display:flex;align-items:center;gap:8px;">
                    <span class="wh-badge wh-badge-orange">
                        {move || {
                            let lib = library.get();
                            let total: usize = lib.boards.iter().map(|b| b.words.len()).sum();
                            format!("{} bảng · {} cặp từ", lib.boards.len(), total)
                        }}
                    </span>
                </div>

                <div class="wh-tabs">
                    {[
                        ("practice", "Luyện phản xạ"),
                        ("list", "Bảng từ vựng"),
                        ("import", "Nhập hàng loạt"),
                    ]
                    .into_iter()
                    .map(|(k, label)| {
                        view! {
                            <button
                                type="button"
                                class="wh-tab"
                                data-active=move || if tab.get() == k { "true" } else { "false" }
                                on:click=move |_| tab.set(k.to_string())
                            >
                                {label}
                            </button>
                        }
                    })
                    .collect_view()}
                </div>
            </div>

            {/* Multi-Board Selection & Management Bar */}
            <div class="wh-card" style="padding:14px 16px;display:flex;flex-direction:column;gap:10px;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
                        <span class="wh-mono" style="font-size:10.5px;font-weight:800;color:var(--wh-orange);">"CHỌN BẢNG ÔN TẬP:"</span>
                        {move || {
                            let lib = library.get();
                            let board_count = lib.boards.len();
                            lib.boards
                                .into_iter()
                                .enumerate()
                                .map(|(idx, b)| {
                                    let bid = b.id.clone();
                                    let bid_toggle = b.id.clone();
                                    let bname_edit = b.name.clone();
                                    let is_selected = lib.selected_board_ids.contains(&bid);
                                    view! {
                                        <div
                                            class="wh-surface-inset"
                                            style=move || {
                                                let is_cur = active_board_idx.get() == idx;
                                                format!(
                                                    "padding:4px 8px;display:inline-flex;align-items:center;gap:6px;border-color:{};",
                                                    if is_cur { "var(--wh-orange)" } else { "var(--wh-border-default)" }
                                                )
                                            }
                                        >
                                            <button
                                                type="button"
                                                title="Tích chọn để đưa vào phiên dò bài"
                                                style=format!(
                                                    "width:18px;height:18px;border-radius:5px;border:1.5px solid {};background:{};color:#000;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;",
                                                    if is_selected { "var(--wh-orange)" } else { "var(--wh-border-strong)" },
                                                    if is_selected { "var(--wh-orange)" } else { "transparent" }
                                                )
                                                on:click=move |_| {
                                                    library.update(|l| {
                                                        if let Some(pos) = l.selected_board_ids.iter().position(|x| x == &bid_toggle) {
                                                            l.selected_board_ids.remove(pos);
                                                        } else {
                                                            l.selected_board_ids.push(bid_toggle.clone());
                                                        }
                                                        save_vocab_library(l);
                                                    });
                                                    reset_session();
                                                }
                                            >
                                                {if is_selected {
                                                    view! { <Icon name="check" size=11 /> }.into_any()
                                                } else {
                                                    view! { <span /> }.into_any()
                                                }}
                                            </button>

                                            <button
                                                type="button"
                                                style="background:none;border:none;color:var(--wh-text-primary);font-size:12px;font-weight:700;cursor:pointer;padding:2px 4px;"
                                                on:click=move |_| {
                                                    active_board_idx.set(idx);
                                                    editing_word_id.set(None);
                                                }
                                            >
                                                {format!("{} ({})", b.name, b.words.len())}
                                            </button>

                                            <button
                                                type="button"
                                                style="background:none;border:none;color:var(--wh-text-secondary);cursor:pointer;padding:2px;"
                                                title="Đổi tên bảng"
                                                on:click=move |_| {
                                                    renaming_board_idx.set(Some(idx));
                                                    rename_board_text.set(bname_edit.clone());
                                                }
                                            >
                                                <Icon name="pencil" size=11 />
                                            </button>

                                            <Show when=move || { board_count > 1 }>
                                                <button
                                                    type="button"
                                                    style="background:none;border:none;color:var(--wh-danger);cursor:pointer;padding:2px;"
                                                    title="Xóa bảng"
                                                    on:click=move |_| {
                                                        library.update(|l| {
                                                            if l.boards.len() > 1 {
                                                                let removed = l.boards.remove(idx);
                                                                l.selected_board_ids.retain(|x| x != &removed.id);
                                                                if l.selected_board_ids.is_empty() {
                                                                    l.selected_board_ids.push(l.boards[0].id.clone());
                                                                }
                                                                save_vocab_library(l);
                                                            }
                                                        });
                                                        active_board_idx.set(0);
                                                        reset_session();
                                                    }
                                                >
                                                    <Icon name="x" size=12 />
                                                </button>
                                            </Show>
                                        </div>
                                    }
                                })
                                .collect_view()
                        }}
                    </div>

                    <div style="display:flex;gap:6px;">
                        <input
                            type="text"
                            class="wh-input"
                            style="width:170px;padding:5px 10px;font-size:12px;"
                            placeholder="Tên bảng chủ đề mới..."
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
                                let new_id = format!("b-{}", js_sys::Date::now() as u64);
                                library.update(|l| {
                                    l.boards.push(VocabBoard {
                                        id: new_id.clone(),
                                        name,
                                        words: vec![],
                                        collapsed: false,
                                    });
                                    l.selected_board_ids.push(new_id);
                                    active_board_idx.set(l.boards.len() - 1);
                                    save_vocab_library(l);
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

                {/* Inline Board Rename Row */}
                <Show when=move || renaming_board_idx.get().is_some()>
                    <div style="display:flex;gap:8px;align-items:center;padding-top:6px;border-top:1px solid var(--wh-border-subtle);">
                        <input
                            type="text"
                            class="wh-input"
                            style="max-width:260px;padding:5px 10px;font-size:12.5px;"
                            prop:value=move || rename_board_text.get()
                            on:input=move |ev| rename_board_text.set(event_target_value(&ev))
                        />
                        <button
                            type="button"
                            class="wh-btn wh-btn-primary wh-btn-sm"
                            on:click=move |_| {
                                if let Some(r_idx) = renaming_board_idx.get_untracked() {
                                    let next_name = rename_board_text.get_untracked().trim().to_string();
                                    if !next_name.is_empty() {
                                        library.update(|l| {
                                            if let Some(b) = l.boards.get_mut(r_idx) {
                                                b.name = next_name;
                                            }
                                            save_vocab_library(l);
                                        });
                                    }
                                }
                                renaming_board_idx.set(None);
                            }
                        >
                            "Lưu tên"
                        </button>
                        <button
                            type="button"
                            class="wh-btn wh-btn-ghost wh-btn-sm"
                            on:click=move |_| renaming_board_idx.set(None)
                        >
                            "Hủy"
                        </button>
                    </div>
                </Show>
            </div>

            {/* Active Tab Content */}
            {move || match tab.get().as_str() {
                "import" => view! {
                    <div class="wh-card wh-panel-enter" style="padding:18px;display:flex;flex-direction:column;gap:12px;">
                        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                            <span style="font-size:13px;color:var(--wh-text-secondary);">
                                "Dán danh sách mỗi dòng 1 cặp từ (hỗ trợ dấu ->, :, -, | hoặc Tab, tự lọc tiêu đề & trùng lặp):"
                            </span>
                            <div style="display:flex;align-items:center;gap:8px;">
                                <span style="font-size:12px;font-weight:700;">"Tiếng Việt đứng trước"</span>
                                <button
                                    type="button"
                                    role="switch"
                                    class=move || if bulk_vi_first.get() { "wh-switch is-checked" } else { "wh-switch" }
                                    aria-checked=move || if bulk_vi_first.get() { "true" } else { "false" }
                                    data-checked=move || if bulk_vi_first.get() { "true" } else { "false" }
                                    on:click=move |_| bulk_vi_first.update(|v| *v = !*v)
                                >
                                    <span class="wh-switch-thumb" />
                                </button>
                            </div>
                        </div>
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
                                <span>"Bóc tách & Lưu vào bảng đang chọn"</span>
                            </button>
                        </div>
                    </div>
                }
                .into_any(),

                "list" => view! {
                    <div class="wh-card wh-panel-enter" style="padding:18px;display:flex;flex-direction:column;gap:14px;">
                        <form
                            on:submit=save_word_submit
                            style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 190px), 1fr));gap:8px;"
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
                            <div style="display:flex;gap:6px;">
                                <button type="submit" class="wh-btn wh-btn-primary" style="flex:1;">
                                    <Icon name=Signal::derive(move || if editing_word_id.get().is_some() { "check" } else { "plus" }) size=14 />
                                    <span>{move || if editing_word_id.get().is_some() { "Cập nhật từ" } else { "Thêm từ mới" }}</span>
                                </button>
                                <Show when=move || editing_word_id.get().is_some()>
                                    <button
                                        type="button"
                                        class="wh-btn wh-btn-ghost"
                                        on:click=move |_| {
                                            editing_word_id.set(None);
                                            en_input.set(String::new());
                                            vi_input.set(String::new());
                                        }
                                    >
                                        "Hủy"
                                    </button>
                                </Show>
                            </div>
                        </form>

                        <div style="border:1.5px solid var(--wh-border-default);border-radius:var(--wh-radius-md);overflow-x:auto;">
                            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                                <thead>
                                    <tr style="background:var(--wh-elevated-surface);text-align:left;color:var(--wh-text-secondary);">
                                        <th style="padding:10px 14px;">"Tiếng Anh"</th>
                                        <th style="padding:10px 14px;">"Nghĩa tiếng Việt"</th>
                                        <th style="padding:10px 14px;width:96px;text-align:right;">"Thao tác"</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {move || {
                                        let b_idx = active_board_idx.get();
                                        let words = library
                                            .get()
                                            .boards
                                            .get(b_idx)
                                            .map(|b| b.words.clone())
                                            .unwrap_or_default();
                                        words
                                            .into_iter()
                                            .map(|w| {
                                                let wid = w.id.clone();
                                                let wid_edit = w.id.clone();
                                                let en_edit = w.english.clone();
                                                let vi_edit = w.vietnamese.clone();
                                                view! {
                                                    <tr style="border-top:1px solid var(--wh-border-subtle);">
                                                        <td style="padding:9px 14px;font-weight:700;color:var(--wh-text-primary);">{w.english}</td>
                                                        <td style="padding:9px 14px;color:var(--wh-text-secondary);">{w.vietnamese}</td>
                                                        <td style="padding:9px 14px;text-align:right;white-space:nowrap;">
                                                            <button
                                                                type="button"
                                                                class="wh-btn wh-btn-ghost wh-btn-sm"
                                                                style="padding:0 7px;"
                                                                title="Sửa từ"
                                                                on:click=move |_| {
                                                                    editing_word_id.set(Some(wid_edit.clone()));
                                                                    en_input.set(en_edit.clone());
                                                                    vi_input.set(vi_edit.clone());
                                                                }
                                                            >
                                                                <Icon name="pencil" size=13 />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                class="wh-btn wh-btn-ghost wh-btn-sm"
                                                                style="padding:0 7px;color:var(--wh-danger);"
                                                                title="Xóa từ"
                                                                on:click=move |_| {
                                                                    library.update(|l| {
                                                                        if let Some(b) = l.boards.get_mut(b_idx) {
                                                                            b.words.retain(|item| item.id != wid);
                                                                        }
                                                                        save_vocab_library(l);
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
                    <div class="wh-card" style="max-width:620px;margin:4px auto;width:100%;padding:22px;display:flex;flex-direction:column;gap:16px;border-color:var(--wh-orange-border);">
                        {move || {
                            let pool = active_practice_pool.get();
                            if pool.is_empty() {
                                return view! {
                                    <div style="text-align:center;color:var(--wh-text-secondary);padding:20px;display:flex;flex-direction:column;align-items:center;gap:10px;">
                                        <span class="wh-icon-emblem"><Icon name="book" size=19 /></span>
                                        <div style="font-weight:800;color:var(--wh-text-primary);">"Chưa có cặp từ nào được chọn để dò bài"</div>
                                        <div style="font-size:12.5px;">"Hãy tích chọn ít nhất một bảng có từ vựng hoặc thêm từ mới."</div>
                                        <button type="button" class="wh-btn wh-btn-sm" on:click=move |_| tab.set("list".to_string())>
                                            "Mở Bảng từ vựng"
                                        </button>
                                    </div>
                                }.into_any();
                            }

                            if session_done.get() {
                                let missed = missed_words.get();
                                let solved = solved_count.get();
                                return view! {
                                    <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;padding:10px 0;">
                                        <span class="wh-icon-emblem wh-celebrate" style="width:52px;height:52px;">
                                            <Icon name="trophy" size=24 />
                                        </span>
                                        <div>
                                            <h3 style="margin:0;font-size:19px;font-weight:800;">"Hoàn thành phiên luyện tập!"</h3>
                                            <p class="wh-mono" style="margin:5px 0 0;font-size:12.5px;color:var(--wh-text-secondary);">
                                                {format!("Trả lời đúng ngay: {}/{} từ", solved, pool.len())}
                                            </p>
                                        </div>

                                        {if !missed.is_empty() {
                                            let retry_list = missed.clone();
                                            view! {
                                                <div style="width:100%;text-align:left;display:flex;flex-direction:column;gap:7px;">
                                                    <span class="wh-mono" style="font-size:11px;font-weight:800;color:var(--wh-orange);">
                                                        {format!("TỪ CẦN CỦNG CỐ ({})", missed.len())}
                                                    </span>
                                                    {missed.into_iter().map(|mw| {
                                                        view! {
                                                            <div class="wh-surface-inset" style="padding:8px 12px;display:flex;justify-content:space-between;font-size:12.5px;">
                                                                <strong style="color:var(--wh-text-primary);">{mw.vietnamese}</strong>
                                                                <span class="wh-mono" style="color:var(--wh-orange);">{mw.english}</span>
                                                            </div>
                                                        }
                                                    }).collect_view()}
                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-primary"
                                                        style="margin-top:6px;"
                                                        on:click=move |_| {
                                                            retry_queue.set(Some(retry_list.clone()));
                                                            quiz_index.set(0);
                                                            attempts_used.set(0);
                                                            solved_count.set(0);
                                                            missed_words.set(Vec::new());
                                                            session_done.set(false);
                                                            feedback.set(String::new());
                                                        }
                                                    >
                                                        "Ôn lại các từ chưa thuộc"
                                                    </button>
                                                </div>
                                            }.into_any()
                                        } else {
                                            view! { <span /> }.into_any()
                                        }}

                                        <button
                                            type="button"
                                            class="wh-btn"
                                            on:click=move |_| reset_session()
                                        >
                                            <Icon name="refresh" size=14 />
                                            <span>"Bắt đầu lượt mới"</span>
                                        </button>
                                    </div>
                                }.into_any();
                            }

                            let idx = quiz_index.get().min(pool.len() - 1);
                            let cur_word = pool[idx].clone();
                            let progress_pct = ((idx + 1) as f32 / pool.len() as f32 * 100.0).round() as u32;
                            let is_vi_to_en = direction.get() == "vi_to_en";
                            let prompt_text = if is_vi_to_en { cur_word.vietnamese } else { cur_word.english };
                            let placeholder_txt = if is_vi_to_en {
                                "Nhập từ tiếng Anh tương ứng..."
                            } else {
                                "Nhập nghĩa tiếng Việt tương ứng..."
                            };

                            view! {
                                <div style="display:flex;flex-direction:column;gap:15px;">
                                    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                                        <div style="display:flex;align-items:center;gap:8px;">
                                            <span class="wh-mono" style="font-size:11.5px;font-weight:800;color:var(--wh-orange);">
                                                {format!("THẺ #{}/{}", idx + 1, pool.len())}
                                            </span>
                                            <Show when={move || streak_count.get() >= 2}>
                                                <span class="wh-badge wh-badge-success">
                                                    <Icon name="flame" size=11 />
                                                    <span>{move || format!("Chuỗi {}", streak_count.get())}</span>
                                                </span>
                                            </Show>
                                        </div>

                                        <div style="display:flex;align-items:center;gap:8px;">
                                            <span class="wh-mono" style="font-size:11px;color:var(--wh-text-secondary);">
                                                {format!("LƯỢT: {}/3", attempts_used.get())}
                                            </span>
                                            <button
                                                type="button"
                                                class="wh-btn wh-btn-sm"
                                                title="Đảo chiều dịch Việt ↔ Anh"
                                                on:click=move |_| {
                                                    direction.update(|d| {
                                                        *d = if *d == "vi_to_en" { "en_to_vi".to_string() } else { "vi_to_en".to_string() };
                                                    });
                                                    attempts_used.set(0);
                                                    feedback.set(String::new());
                                                }
                                            >
                                                <Icon name="arrows-left-right" size=13 />
                                                <span>{if is_vi_to_en { "Việt → Anh" } else { "Anh → Việt" }}</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div style="height:7px;border-radius:999px;background:var(--wh-elevated-surface);overflow:hidden;">
                                        <div
                                            style=format!("height:100%;width:{}%;background:var(--wh-orange);border-radius:999px;transition:width 260ms var(--wh-ease-spring);", progress_pct)
                                        />
                                    </div>

                                    <div style="font-family:var(--wh-font-display);font-size:26px;font-weight:800;color:var(--wh-text-primary);letter-spacing:-0.025em;padding:8px 0;">
                                        {prompt_text}
                                    </div>

                                    <form on:submit=check_recall_answer style="display:flex;gap:9px;flex-wrap:wrap;">
                                        <input
                                            type="text"
                                            style="flex:1;min-width:min(100%, 180px);"
                                            class={move || if feedback_kind.get() == "miss" && attempts_used.get() > 0 { "wh-input wh-input-error" } else { "wh-input" }}
                                            placeholder=placeholder_txt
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
                                            <Icon name=Signal::derive(move || if feedback_kind.get() == "correct" { "sparkles" } else { "alert-circle" }) size=15 />
                                            <span>{move || feedback.get()}</span>
                                        </div>
                                    </Show>
                                </div>
                            }
                            .into_any()
                        }}
                    </div>
                }
                .into_any(),
            }}
        </div>
    }
}
