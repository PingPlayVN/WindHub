//! Global fine-grained reactive application state for WindHub Leptos CSR Shell.

use crate::bridge::{
    current_path_and_query, ls_get, ls_set, navigate_spa, read_auth_snapshot,
    read_files_stats_snapshot, read_pwa_state_snapshot, read_theme_snapshot, set_theme_settings,
    AuthSnapshot, FilesStatsSnapshot, PwaStateSnapshot, ThemeSnapshot,
};
use leptos::prelude::*;
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsCast;
use windhub_core::search::CommandItem;

const RECENT_TOOLS_KEY: &str = "windhub_recent_tools_v1";
const LEGACY_RECENT_TOOLS_KEY: &str = "windhub-recent-tools-v1";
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

#[derive(Debug, Clone, PartialEq)]
pub struct ShareDialogPayload {
    pub title: String,
    pub subtitle: String,
    pub url: String,
}

#[derive(Clone, Copy)]
pub struct AppContext {
    pub path: RwSignal<String>,
    pub query: RwSignal<String>,
    pub auth: RwSignal<AuthSnapshot>,
    pub theme: RwSignal<ThemeSnapshot>,
    pub files_stats: RwSignal<FilesStatsSnapshot>,
    pub pwa_state: RwSignal<PwaStateSnapshot>,
    pub sidebar_collapsed: RwSignal<bool>,
    pub mobile_drawer_open: RwSignal<bool>,
    pub profile_modal_open: RwSignal<bool>,
    pub shortcuts_modal_open: RwSignal<bool>,
    pub install_help_open: RwSignal<bool>,
    pub share_modal: RwSignal<Option<ShareDialogPayload>>,
    pub cmd_open: RwSignal<bool>,
    pub toasts: RwSignal<Vec<ToastItem>>,
    pub next_toast_id: RwSignal<u64>,
    pub recent_tools: RwSignal<Vec<RecentToolEntry>>,
    pub favorites: RwSignal<Vec<String>>,
    pub swipe_progress: RwSignal<f64>,
    pub swipe_dragging: RwSignal<bool>,
}

impl AppContext {
    pub fn new() -> Self {
        let (p, q) = current_path_and_query();
        let recents = load_recent_tools();
        let favs = load_favorites();
        let collapsed = ls_get("windhub-sidebar-collapsed")
            .or_else(|| ls_get("windhub_sidebar_collapsed"))
            .as_deref()
            == Some("true");

        Self {
            path: RwSignal::new(p),
            query: RwSignal::new(q),
            auth: RwSignal::new(read_auth_snapshot()),
            theme: RwSignal::new(read_theme_snapshot()),
            files_stats: RwSignal::new(read_files_stats_snapshot()),
            pwa_state: RwSignal::new(read_pwa_state_snapshot()),
            sidebar_collapsed: RwSignal::new(collapsed),
            mobile_drawer_open: RwSignal::new(false),
            profile_modal_open: RwSignal::new(false),
            shortcuts_modal_open: RwSignal::new(false),
            install_help_open: RwSignal::new(false),
            share_modal: RwSignal::new(None),
            cmd_open: RwSignal::new(false),
            toasts: RwSignal::new(Vec::new()),
            next_toast_id: RwSignal::new(1),
            recent_tools: RwSignal::new(recents),
            favorites: RwSignal::new(favs),
            swipe_progress: RwSignal::new(0.0),
            swipe_dragging: RwSignal::new(false),
        }
    }

    pub fn navigate(&self, target: &str) {
        self.cmd_open.set(false);
        self.mobile_drawer_open.set(false);
        self.profile_modal_open.set(false);
        navigate_spa(target);
        let (p, q) = current_path_and_query();
        self.path.set(p);
        self.query.set(q);
    }

    pub fn toggle_sidebar(&self) {
        let next = !self.sidebar_collapsed.get_untracked();
        self.sidebar_collapsed.set(next);
        let val = if next { "true" } else { "false" };
        ls_set("windhub-sidebar-collapsed", val);
        ls_set("windhub_sidebar_collapsed", val);
    }

    pub fn toggle_theme(&self) {
        let cur = self.theme.get_untracked();
        let next_mode = if cur.resolved_theme == "dark" {
            "light"
        } else {
            "dark"
        };
        let updated = set_theme_settings(
            next_mode,
            cur.liquid_glass,
            &cur.motion_level,
            cur.mobile_swipe,
        );
        self.theme.set(updated);
    }

    pub fn open_share(&self, title: impl Into<String>, subtitle: impl Into<String>, url: impl Into<String>) {
        self.share_modal.set(Some(ShareDialogPayload {
            title: title.into(),
            subtitle: subtitle.into(),
            url: url.into(),
        }));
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

        // Also update legacy `windhub-recent-tools-v1` format for 100% compatibility
        let scope = if path.starts_with("/extensions") {
            "extension"
        } else {
            "tool"
        };
        let mut legacy_arr: Vec<serde_json::Value> = ls_get(LEGACY_RECENT_TOOLS_KEY)
            .and_then(|r| serde_json::from_str(&r).ok())
            .unwrap_or_default();
        legacy_arr.retain(|v| v["id"].as_str() != Some(id));
        legacy_arr.insert(
            0,
            serde_json::json!({
                "id": id,
                "scope": scope,
                "lastOpenedAt": now as u64,
                "openCount": 1
            }),
        );
        legacy_arr.truncate(6);
        if let Ok(raw_legacy) = serde_json::to_string(&legacy_arr) {
            ls_set(LEGACY_RECENT_TOOLS_KEY, &raw_legacy);
        }

        self.recent_tools.set(items);
    }

    pub fn clear_recent_tools(&self) {
        self.recent_tools.set(Vec::new());
        ls_set(RECENT_TOOLS_KEY, "[]");
        ls_set(LEGACY_RECENT_TOOLS_KEY, "[]");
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

fn resolve_legacy_tool_meta(id: &str) -> Option<(&'static str, &'static str, &'static str)> {
    match id {
        "Casio580Spell" => Some(("Casio fx-580VN X Spell", "Kỹ thuật", "/tools?toolId=Casio580Spell")),
        "ImageArtStudio" => Some(("Image → ASCII Studio", "Đồ họa", "/tools?toolId=ImageArtStudio")),
        "VocabularyPractice" => Some(("Vocabulary Practice", "Ngôn ngữ", "/tools?toolId=VocabularyPractice")),
        "locket-streak-auto" => Some(("Locket Auto Streak", "Tự động hóa", "/extensions?ext=locket-streak-auto")),
        "facebook-profile" => Some(("Facebook Analyzer v4.1", "OSINT", "/extensions?ext=facebook-profile")),
        "anime-frame-finder" => Some(("Anime Frame Finder", "Thị giác AI", "/extensions?ext=anime-frame-finder")),
        "locket-celebrity-hub" => Some(("Locket Celebrity Hub", "Tự động hóa", "/extensions?ext=locket-celebrity-hub")),
        _ => None,
    }
}

fn load_recent_tools() -> Vec<RecentToolEntry> {
    if let Some(raw) = ls_get(RECENT_TOOLS_KEY) {
        if let Ok(arr) = serde_json::from_str::<Vec<RecentToolEntry>>(&raw) {
            let valid: Vec<RecentToolEntry> = arr.into_iter().filter(|x| !x.id.is_empty()).take(8).collect();
            if !valid.is_empty() {
                return valid;
            }
        }
    }
    // Migrate existing user history from original `windhub-recent-tools-v1`
    if let Some(legacy_raw) = ls_get(LEGACY_RECENT_TOOLS_KEY) {
        if let Ok(arr) = serde_json::from_str::<Vec<serde_json::Value>>(&legacy_raw) {
            let mut migrated = Vec::new();
            for item in arr {
                if let Some(id) = item["id"].as_str() {
                    if let Some((title, cat, path)) = resolve_legacy_tool_meta(id) {
                        migrated.push(RecentToolEntry {
                            id: id.to_string(),
                            title: title.to_string(),
                            category: cat.to_string(),
                            path: path.to_string(),
                            opened_at: item["lastOpenedAt"].as_f64().unwrap_or(0.0),
                        });
                    }
                }
            }
            if !migrated.is_empty() {
                return migrated;
            }
        }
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

pub fn build_global_command_catalog(is_admin: bool) -> Vec<CommandItem> {
    let mut items = vec![
        CommandItem {
            id: "nav-dashboard".into(),
            title: "Tổng quan hệ thống".into(),
            subtitle: "Bảng điều khiển trung tâm, Thống kê tệp & Truy cập nhanh".into(),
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
            subtitle: if is_admin {
                "Locket Auto Streak, Locket Celebrity Hub, Facebook OSINT, Anime Finder".into()
            } else {
                "Locket Auto Streak, Facebook OSINT, Anime Frame Finder".into()
            },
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
            subtitle: "Tài Xỉu Dân Gian, WindTank Trouble & Đấu Trường Khắc Nghiệt".into(),
            category: "Giải trí".into(),
            action_path: "/entertainment".into(),
            keywords: "game entertainment giai tri tai xiu windtank dau truong khac nghiet gun mayhem".into(),
        },
        CommandItem {
            id: "game-windbattleground".into(),
            title: "Đấu Trường Khắc Nghiệt".into(),
            subtitle: "Bắn súng đối kháng đảo bay 1–4 người chơi (Gun Mayhem Redux · Chơi được Offline)".into(),
            category: "Giải trí".into(),
            action_path: "/entertainment/windbattleground".into(),
            keywords: "dau truong khac nghiet gun mayhem redux windbattleground game offline pvp".into(),
        },
        CommandItem {
            id: "tool-casio".into(),
            title: "Casio fx-580VN X Spell".into(),
            subtitle: "Basic Overflow 17 ký tự, QuickCPY++ 8 dòng & Rắn săn mồi Native (Rust WASM)".into(),
            category: "Công cụ WASM".into(),
            action_path: "/tools?toolId=Casio580Spell".into(),
            keywords: "casio 580 spell hex classwiz snake ran san moi".into(),
        },
        CommandItem {
            id: "tool-ascii".into(),
            title: "Image → ASCII Studio".into(),
            subtitle: "Kết xuất ảnh sang ASCII, Braille, Sobel Edge, Dither & PNG/SVG/HTML (Rust WASM)".into(),
            category: "Công cụ WASM".into(),
            action_path: "/tools?toolId=ImageArtStudio".into(),
            keywords: "ascii braille image art dither svg html".into(),
        },
        CommandItem {
            id: "tool-vocab".into(),
            title: "Vocabulary Practice".into(),
            subtitle: "Quản lý đa bảng từ vựng, đảo chiều Việt/Anh & luyện phản xạ 3 lượt".into(),
            category: "Công cụ WASM".into(),
            action_path: "/tools?toolId=VocabularyPractice".into(),
            keywords: "vocabulary tu vung tieng anh active recall".into(),
        },
        CommandItem {
            id: "ext-locket-streak".into(),
            title: "Locket Auto Streak".into(),
            subtitle: "Giữ chuỗi tự động theo thứ tự ảnh Google Drive & Cloud Firestore".into(),
            category: "Tiện ích".into(),
            action_path: "/extensions?ext=locket-streak-auto".into(),
            keywords: "locket streak giu chuoi google drive".into(),
        },
        CommandItem {
            id: "ext-fb".into(),
            title: "Facebook Analyzer v4.1".into(),
            subtitle: "Bóc tách UID, chuẩn hóa URL Facebook không cần Cookie (Rust WASM)".into(),
            category: "Tiện ích".into(),
            action_path: "/extensions?ext=facebook-profile".into(),
            keywords: "facebook uid analyzer osint url".into(),
        },
        CommandItem {
            id: "ext-anime".into(),
            title: "Anime Frame Finder".into(),
            subtitle: "Dán ảnh Ctrl+V hoặc URL truy vết khung hình Anime qua trace.moe & AniList".into(),
            category: "Tiện ích".into(),
            action_path: "/extensions?ext=anime-frame-finder".into(),
            keywords: "anime trace moe frame finder anilist".into(),
        },
        CommandItem {
            id: "nav-settings".into(),
            title: "Cài đặt hệ thống".into(),
            subtitle: "Giao diện Pure Black/Light, tên thiết bị P2P, Ví xu & ứng dụng PWA".into(),
            category: "Hệ thống".into(),
            action_path: "/settings".into(),
            keywords: "settings cai dat theme dark light p2p pwa".into(),
        },
    ];

    if is_admin {
        items.push(CommandItem {
            id: "nav-admin-console".into(),
            title: "Quản trị Admin & Web Console".into(),
            subtitle: "Danh sách User, Tìm kiếm/Lọc User, Khung Console & Danh mục lệnh Admin".into(),
            category: "Quản trị (Admin)".into(),
            action_path: "/admin".into(),
            keywords: "admin console user list quan tri lenh get_money dev_help giftcode".into(),
        });
        items.push(CommandItem {
            id: "ext-locket-celeb".into(),
            title: "Locket Celebrity Hub".into(),
            subtitle: "Quét danh sách Celebrity, kiểm tra slot trống & quản lý lời mời kết bạn".into(),
            category: "Tiện ích (Admin)".into(),
            action_path: "/extensions?ext=locket-celebrity-hub".into(),
            keywords: "locket celebrity celeb ket ban slot admin".into(),
        });
    }

    items
}
