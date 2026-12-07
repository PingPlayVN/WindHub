//! Global fine-grained reactive application state for WindHub Leptos CSR Shell.

use crate::bridge::{
    current_path_and_query, ls_get, ls_set, navigate_spa, read_auth_snapshot, read_theme_snapshot,
    set_theme_settings, AuthSnapshot, ThemeSnapshot,
};
use leptos::prelude::*;
use serde::{Deserialize, Serialize};
use windhub_core::search::CommandItem;

const RECENT_TOOLS_KEY: &str = "windhub_recent_tools_v1";
const FAVORITES_KEY: &str = "windhub_favorites_v1";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct RecentToolEntry {
    pub id: String,
    pub title: String,
    pub category: String,
    pub path: String,
    pub opened_at: f64,
}

impl Default for RecentToolEntry {
    fn default() -> Self {
        Self {
            id: String::new(),
            title: String::new(),
            category: "Công cụ".to_string(),
            path: "/tools".to_string(),
            opened_at: 0.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct ToastItem {
    pub id: u64,
    pub kind: &'static str, // "success" | "error" | "info"
    pub message: String,
}

#[derive(Clone, Copy)]
pub struct AppContext {
    pub path: RwSignal<String>,
    pub query: RwSignal<String>,
    pub auth: RwSignal<AuthSnapshot>,
    pub theme: RwSignal<ThemeSnapshot>,
    pub sidebar_collapsed: RwSignal<bool>,
    pub cmd_open: RwSignal<bool>,
    pub toasts: RwSignal<Vec<ToastItem>>,
    pub next_toast_id: RwSignal<u64>,
    pub recent_tools: RwSignal<Vec<RecentToolEntry>>,
    pub favorites: RwSignal<Vec<String>>,
    pub active_tool_modal: RwSignal<Option<String>>,
}

impl AppContext {
    pub fn new() -> Self {
        let (p, q) = current_path_and_query();
        let recents = load_recent_tools();
        let favs = load_favorites();
        let collapsed = ls_get("windhub_sidebar_collapsed").as_deref() == Some("true");

        Self {
            path: RwSignal::new(p),
            query: RwSignal::new(q),
            auth: RwSignal::new(read_auth_snapshot()),
            theme: RwSignal::new(read_theme_snapshot()),
            sidebar_collapsed: RwSignal::new(collapsed),
            cmd_open: RwSignal::new(false),
            toasts: RwSignal::new(Vec::new()),
            next_toast_id: RwSignal::new(1),
            recent_tools: RwSignal::new(recents),
            favorites: RwSignal::new(favs),
            active_tool_modal: RwSignal::new(None),
        }
    }

    pub fn navigate(&self, target: &str) {
        self.cmd_open.set(false);
        navigate_spa(target);
        let (p, q) = current_path_and_query();
        self.path.set(p);
        self.query.set(q);
    }

    pub fn toggle_sidebar(&self) {
        let next = !self.sidebar_collapsed.get_untracked();
        self.sidebar_collapsed.set(next);
        ls_set("windhub_sidebar_collapsed", if next { "true" } else { "false" });
    }

    pub fn toggle_theme(&self) {
        let cur = self.theme.get_untracked();
        let next_mode = if cur.resolved_theme == "dark" {
            "light"
        } else {
            "dark"
        };
        let updated = set_theme_settings(next_mode, cur.liquid_glass, &cur.motion_level);
        self.theme.set(updated);
    }

    pub fn toast(&self, kind: &'static str, msg: impl Into<String>) {
        let id = self.next_toast_id.get_untracked();
        self.next_toast_id.set(id + 1);
        let message = msg.into();
        self.toasts.update(|list| {
            list.push(ToastItem { id, kind, message });
            if list.len() > 4 {
                list.remove(0);
            }
        });

        let toasts_sig = self.toasts;
        if let Some(win) = web_sys::window() {
            let cb = wasm_bindgen::closure::Closure::once(move || {
                toasts_sig.update(|list| list.retain(|t| t.id != id));
            });
            let _ = win.set_timeout_with_callback_and_timeout_and_arguments_0(
                cb.as_ref().unchecked_ref(),
                3600,
            );
            cb.forget();
        }
    }

    pub fn record_tool_open(&self, id: &str, title: &str, category: &str, path: &str) {
        let now = js_sys::Date::now();
        let mut items = self.recent_tools.get_untracked();
        items.retain(|x| x.id != id);
        items.insert(
            0,
            RecentToolEntry {
                id: id.to_string(),
                title: title.to_string(),
                category: category.to_string(),
                path: path.to_string(),
                opened_at: now,
            },
        );
        items.truncate(8);
        if let Ok(raw) = serde_json::to_string(&items) {
            ls_set(RECENT_TOOLS_KEY, &raw);
        }
        self.recent_tools.set(items);
    }

    pub fn toggle_favorite(&self, tool_id: &str) {
        let mut favs = self.favorites.get_untracked();
        if let Some(pos) = favs.iter().position(|x| x == tool_id) {
            favs.remove(pos);
        } else {
            favs.push(tool_id.to_string());
        }
        if let Ok(raw) = serde_json::to_string(&favs) {
            ls_set(FAVORITES_KEY, &raw);
        }
        self.favorites.set(favs);
    }
}

use wasm_bindgen::JsCast;

fn load_recent_tools() -> Vec<RecentToolEntry> {
    let Some(raw) = ls_get(RECENT_TOOLS_KEY) else {
        return Vec::new();
    };
    if let Ok(arr) = serde_json::from_str::<Vec<RecentToolEntry>>(&raw) {
        return arr.into_iter().filter(|x| !x.id.is_empty()).take(8).collect();
    }
    Vec::new()
}

fn load_favorites() -> Vec<String> {
    let Some(raw) = ls_get(FAVORITES_KEY) else {
        return vec![
            "Casio580Spell".to_string(),
            "ImageArtStudio".to_string(),
            "locket-streak-auto".to_string(),
        ];
    };
    serde_json::from_str::<Vec<String>>(&raw).unwrap_or_default()
}

pub fn build_global_command_catalog() -> Vec<CommandItem> {
    vec![
        CommandItem {
            id: "nav-dashboard".into(),
            title: "Tổng quan hệ thống".into(),
            subtitle: "Bảng điều khiển trung tâm & Truy cập nhanh".into(),
            category: "Điều hướng".into(),
            action_path: "/".into(),
            keywords: "home dashboard tong quan".into(),
        },
        CommandItem {
            id: "nav-files".into(),
            title: "Quản lý Tệp".into(),
            subtitle: "Kho lưu trữ đám mây, chia sẻ & xem trước PDF/Office".into(),
            category: "Điều hướng".into(),
            action_path: "/files".into(),
            keywords: "files explorer quan ly tep pdf docx".into(),
        },
        CommandItem {
            id: "nav-tools".into(),
            title: "Trung tâm Công cụ".into(),
            subtitle: "Casio fx-580VN X, Image → ASCII Studio, Từ vựng chủ động".into(),
            category: "Điều hướng".into(),
            action_path: "/tools".into(),
            keywords: "tools cong cu hub".into(),
        },
        CommandItem {
            id: "nav-extensions".into(),
            title: "Tiện ích mở rộng".into(),
            subtitle: "Locket Auto Streak, Facebook OSINT, Anime Frame Finder".into(),
            category: "Điều hướng".into(),
            action_path: "/extensions".into(),
            keywords: "extensions tien ich osint locket".into(),
        },
        CommandItem {
            id: "nav-p2p".into(),
            title: "P2P Share (WebRTC)".into(),
            subtitle: "Truyền tệp & văn bản trực tiếp ngang hàng siêu tốc".into(),
            category: "Điều hướng".into(),
            action_path: "/p2p".into(),
            keywords: "p2p webrtc share truyen file".into(),
        },
        CommandItem {
            id: "nav-entertainment".into(),
            title: "Khu vực Giải trí".into(),
            subtitle: "Tài Xỉu Dân Gian & Đấu trường WindTank Trouble".into(),
            category: "Giải trí".into(),
            action_path: "/entertainment".into(),
            keywords: "game entertainment giai tri tai xiu windtank".into(),
        },
        CommandItem {
            id: "tool-casio".into(),
            title: "Casio fx-580VN X Spell".into(),
            subtitle: "Biên dịch Basic Overflow 17 ký tự & QuickCPY++ 8 dòng (Rust WASM)".into(),
            category: "Công cụ WASM".into(),
            action_path: "/tools?open=Casio580Spell".into(),
            keywords: "casio 580 spell hex classwiz".into(),
        },
        CommandItem {
            id: "tool-ascii".into(),
            title: "Image → ASCII Studio".into(),
            subtitle: "Kết xuất ảnh sang ASCII, Braille, Sobel Edge & Floyd-Steinberg (Rust WASM)".into(),
            category: "Công cụ WASM".into(),
            action_path: "/tools?open=ImageArtStudio".into(),
            keywords: "ascii braille image art dither".into(),
        },
        CommandItem {
            id: "tool-vocab".into(),
            title: "Vocabulary Practice".into(),
            subtitle: "Quản lý đa bảng từ vựng & luyện phản xạ chủ động 3 lượt".into(),
            category: "Công cụ WASM".into(),
            action_path: "/tools?open=VocabularyPractice".into(),
            keywords: "vocabulary tu vung tieng anh active recall".into(),
        },
        CommandItem {
            id: "ext-locket-streak".into(),
            title: "Locket Auto Streak".into(),
            subtitle: "Giữ chuỗi tự động theo thứ tự ảnh Google Drive & Cloud Firestore".into(),
            category: "Tiện ích".into(),
            action_path: "/extensions?open=locket-streak-auto".into(),
            keywords: "locket streak giu chuoi google drive".into(),
        },
        CommandItem {
            id: "ext-fb".into(),
            title: "Facebook Analyzer v4.1".into(),
            subtitle: "Bóc tách UID, chuẩn hóa URL Facebook không cần Cookie (Rust WASM)".into(),
            category: "Tiện ích".into(),
            action_path: "/extensions?open=facebook-profile".into(),
            keywords: "facebook uid analyzer osint url".into(),
        },
        CommandItem {
            id: "ext-anime".into(),
            title: "Anime Frame Finder".into(),
            subtitle: "Truy vết ngược khung hình Anime qua trace.moe & AniList".into(),
            category: "Tiện ích".into(),
            action_path: "/extensions?open=anime-frame-finder".into(),
            keywords: "anime trace moe frame finder".into(),
        },
        CommandItem {
            id: "nav-settings".into(),
            title: "Cài đặt hệ thống".into(),
            subtitle: "Giao diện Sáng/Tối Obsidian, chuyển động & tài khoản".into(),
            category: "Hệ thống".into(),
            action_path: "/settings".into(),
            keywords: "settings cai dat theme dark light".into(),
        },
    ]
}
