//! Strictly Admin-Only Management Center (`/admin`):
//! 1. Real-time Firestore User Directory (`players` + `locket_streak_accounts`) with Search, Role/Status Filters & Sorting
//! 2. Interactive Admin Web Terminal Console (`admin@windhub:~$`) with History & Direct Execution
//! 3. Complete Catalog of Available Web Admin Commands with 1-click Fill & Instant Run

use crate::{
    bridge::{
        admin_broadcast_web_push, copy_to_clipboard, fetch_admin_users_snapshot,
        run_admin_console_command, AdminUserRecord, AdminUsersSnapshot,
    },
    icons::Icon,
    shell::format_vn_number,
    state::AppContext,
};
use leptos::{prelude::*, task::spawn_local};

struct AdminCommandDoc {
    group: &'static str,
    syntax: &'static str,
    sample: &'static str,
    description: &'static str,
    instant_run: bool,
}

const ADMIN_COMMANDS: &[AdminCommandDoc] = &[
    AdminCommandDoc {
        group: "Ví Xu & Người Dùng",
        syntax: "users [từ_khóa]",
        sample: "users",
        description: "Liệt kê hoặc tìm kiếm nhanh danh sách người dùng trên Firestore (Tên, Email, UID, Ví Xu, Locket).",
        instant_run: true,
    },
    AdminCommandDoc {
        group: "Ví Xu & Người Dùng",
        syntax: "userinfo <uid_hoặc_email>",
        sample: "userinfo ",
        description: "Xem chi tiết hồ sơ, số dư ví xu, chuỗi điểm danh, Chiến Xa sở hữu và trạng thái Locket của 1 user.",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Ví Xu & Người Dùng",
        syntax: "tx <uid>",
        sample: "tx ",
        description: "Trích xuất 10 giao dịch sổ cái ví xu gần nhất của người chơi từ Firestore.",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Ví Xu & Người Dùng",
        syntax: "get_money(50000)",
        sample: "get_money(50000)",
        description: "Cộng nhanh +50.000 xu (hoặc số bất kỳ) vào ví tài khoản Admin đang đăng nhập.",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Ví Xu & Người Dùng",
        syntax: "get_money(\"<uid>\", <số_xu>)",
        sample: "get_money(\"me\", 100000)",
        description: "Cộng thêm xu vào ví Firestore của một User ID cụ thể (ghi sổ cái giao dịch nguyên tử).",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Ví Xu & Người Dùng",
        syntax: "debit_xu <uid> <số_xu>",
        sample: "debit_xu ",
        description: "Trừ số dư xu từ ví Firestore của một User ID (có kiểm tra chống âm ví).",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Ví Xu & Người Dùng",
        syntax: "set_money(\"<uid>\", <số_xu>)",
        sample: "set_money(\"me\", 200000)",
        description: "Ấn định trực tiếp số dư ví Firestore của bạn hoặc một User ID về con số mong muốn.",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Giftcode & Đền Bù Hệ Thống",
        syntax: "reward_all <số_xu> [lý_do]",
        sample: "reward_all 100000 Thưởng sự kiện toàn hệ thống",
        description: "Thưởng hoặc đền bù xu hàng loạt cho toàn bộ người chơi trên Firestore (chống cộng trùng Idempotent).",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Giftcode & Đền Bù Hệ Thống",
        syntax: "giftcodes",
        sample: "giftcodes",
        description: "Xem toàn bộ danh sách mã Giftcode hiện có trên Firestore kèm mức thưởng và số lượt đã nhận.",
        instant_run: true,
    },
    AdminCommandDoc {
        group: "Giftcode & Đền Bù Hệ Thống",
        syntax: "create_giftcode <MÃ> <xu> [lượt]",
        sample: "create_giftcode WINDHUB100K 100000 100",
        description: "Tạo mới hoặc cập nhật mã Giftcode trên Firestore (bỏ trống [lượt] nếu không giới hạn số người nhập).",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Giftcode & Đền Bù Hệ Thống",
        syntax: "toggle_giftcode <MÃ> <on|off>",
        sample: "toggle_giftcode WINDHUB100K off",
        description: "Mở lại (on) hoặc tạm khóa (off) hiệu lực của một mã Giftcode trên hệ thống.",
        instant_run: false,
    },
    AdminCommandDoc {
        group: "Hệ Thống, Locket & DevTools",
        syntax: "locket_users",
        sample: "locket_users",
        description: "Thống kê các tài khoản đang liên kết Locket Auto Streak, số chuỗi ngày và khung giờ hẹn.",
        instant_run: true,
    },
    AdminCommandDoc {
        group: "Hệ Thống, Locket & DevTools",
        syntax: "files_stats",
        sample: "files_stats",
        description: "Kiểm tra số lượng tài nguyên lưu trữ Cloud theo từng phân mục (Ảnh, Tài liệu, Video, Khác).",
        instant_run: true,
    },
    AdminCommandDoc {
        group: "Hệ Thống, Locket & DevTools",
        syntax: "get_user_id()",
        sample: "get_user_id()",
        description: "Hiển thị mã UID, Email và số dư Ví Xu hiện tại của phiên Quản trị viên.",
        instant_run: true,
    },
    AdminCommandDoc {
        group: "Hệ Thống, Locket & DevTools",
        syntax: "push_test [nội_dung]",
        sample: "push_test Kiểm tra thông báo realtime từ WindHub!",
        description: "Gửi ngay 1 thông báo Web Push thử nghiệm tới tất cả điện thoại đã bật thông báo cập nhật.",
        instant_run: true,
    },
    AdminCommandDoc {
        group: "Hệ Thống, Locket & DevTools",
        syntax: "eruda",
        sample: "eruda",
        description: "Bật hoặc tắt bảng công cụ kiểm tra phần tử Eruda DevTools ngay trên giao diện web/mobile.",
        instant_run: true,
    },
    AdminCommandDoc {
        group: "Hệ Thống, Locket & DevTools",
        syntax: "dev_help() / clear",
        sample: "dev_help()",
        description: "In bảng hướng dẫn lệnh vào khung Console (hoặc gõ clear để làm sạch màn hình Console).",
        instant_run: true,
    },
];

#[derive(Clone, PartialEq)]
struct ConsoleLogLine {
    id: u64,
    time: String,
    kind: String, // "cmd" | "info" | "success" | "error"
    text: String,
}

fn now_hhmmss() -> String {
    let d = js_sys::Date::new_0();
    format!(
        "{:02}:{:02}:{:02}",
        d.get_hours(),
        d.get_minutes(),
        d.get_seconds()
    )
}

#[component]
pub fn AdminManagementPage() -> impl IntoView {
    let ctx = expect_context::<AppContext>();

    // Redirect non-admins immediately so `/admin` is strictly invisible & inaccessible to regular users
    Effect::new(move |_| {
        let auth = ctx.auth.get();
        if !auth.loading && !auth.is_admin {
            ctx.navigate("/");
        }
    });

    let loading_users = RwSignal::new(true);
    let snapshot = RwSignal::new(AdminUsersSnapshot::default());
    let search_q = RwSignal::new(String::new());
    let filter_mode = RwSignal::new("all".to_string());
    let sort_mode = RwSignal::new("recent".to_string());
    let cmd_group_filter = RwSignal::new("all".to_string());
    let push_title = RwSignal::new("WindHub vừa có bản cập nhật mới!".to_string());
    let push_body = RwSignal::new("Mở WindHub ngay để trải nghiệm các tính năng & trò chơi mới nhất.".to_string());
    let push_url = RwSignal::new("/".to_string());
    let push_sending = RwSignal::new(false);
    let push_result_msg = RwSignal::new(Option::<String>::None);

    let cmd_input = RwSignal::new(String::new());
    let cmd_busy = RwSignal::new(false);
    let cmd_history = RwSignal::new(Vec::<String>::new());
    let history_cursor = RwSignal::new(0usize);
    let next_log_id = RwSignal::new(2u64);
    let console_logs = RwSignal::new(vec![ConsoleLogLine {
        id: 1,
        time: now_hhmmss(),
        kind: "info".to_string(),
        text: "Khung Console Quản Trị WindHub đã sẵn sàng. Chọn lệnh mẫu bên phải hoặc nhập trực tiếp (ví dụ: users, giftcodes, get_money(50000)).".to_string(),
    }]);

    let append_log = move |kind: &str, text: String| {
        let id = next_log_id.get_untracked();
        next_log_id.set(id + 1);
        let entry = ConsoleLogLine {
            id,
            time: now_hhmmss(),
            kind: kind.to_string(),
            text,
        };
        console_logs.update(|list| {
            list.push(entry);
            if list.len() > 250 {
                let drain_n = list.len() - 250;
                list.drain(0..drain_n);
            }
        });
    };

    let reload_users = move || {
        if !ctx.auth.get_untracked().is_admin {
            return;
        }
        loading_users.set(true);
        spawn_local(async move {
            let res = fetch_admin_users_snapshot().await;
            loading_users.set(false);
            snapshot.set(res);
        });
    };
    let reload_users_stored = StoredValue::new(reload_users);

    Effect::new(move |_| {
        if ctx.auth.get().is_admin {
            reload_users_stored.with_value(|f| f());
        }
    });

    let execute_cmd = move |raw: String| {
        let trimmed = raw.trim().to_string();
        if trimmed.is_empty() || cmd_busy.get_untracked() {
            return;
        }

        append_log("cmd", format!("admin@windhub:~$ {}", trimmed));
        cmd_history.update(|h| {
            if h.last().map(|s| s.as_str()) != Some(trimmed.as_str()) {
                h.push(trimmed.clone());
            }
            history_cursor.set(h.len());
        });

        cmd_busy.set(true);
        spawn_local(async move {
            let res = run_admin_console_command(&trimmed).await;
            cmd_busy.set(false);
            if res.clear {
                console_logs.set(Vec::new());
                return;
            }
            let lvl = if res.level.is_empty() {
                if res.ok { "info" } else { "error" }
            } else {
                res.level.as_str()
            };
            for line in res.lines {
                append_log(lvl, line);
            }
            if res.refresh_users {
                reload_users_stored.with_value(|f| f());
            }
        });
    };
    let execute_cmd_stored = StoredValue::new(execute_cmd);

    view! {
        <Show
            when=move || ctx.auth.get().is_admin
            fallback=move || view! { <span /> }
        >
            <div style="display:flex;flex-direction:column;gap:18px;">
                {/* 1. Admin Header Banner */}
                <header
                    class="wh-card wh-stagger"
                    style="--i:0;padding:20px 24px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;border-color:var(--wh-orange-border);"
                >
                    <div style="max-width:680px;">
                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                            <span class="wh-badge wh-badge-solid-orange">
                                <Icon name="shield" size=11 />
                                <span>"ADMINISTRATION · RESTRICTED"</span>
                            </span>
                            <span class="wh-badge wh-badge-success">"CHỈ HIỂN THỊ VỚI ADMIN"</span>
                        </div>
                        <h1 style="margin:8px 0 4px;font-family:var(--wh-font-display);font-size:22px;font-weight:800;letter-spacing:-0.025em;">
                            "Trung tâm Quản trị Người dùng & Web Console"
                        </h1>
                        <p style="margin:0;color:var(--wh-text-secondary);font-size:13.5px;line-height:1.58;">
                            "Quản lý toàn bộ danh sách tài khoản Firestore, tìm kiếm/lọc theo Ví Xu & Locket Streak, thực thi trực tiếp các lệnh cấp xu, Giftcode và tra cứu sổ cái."
                        </p>
                    </div>

                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                        <button
                            type="button"
                            class="wh-btn wh-btn-sm"
                            disabled=move || loading_users.get()
                            on:click=move |_| reload_users_stored.with_value(|f| f())
                        >
                            <Icon name="refresh" size=14 />
                            <span>{move || if loading_users.get() { "Đang đồng bộ..." } else { "Làm mới User" }}</span>
                        </button>
                        <button
                            type="button"
                            class="wh-btn wh-btn-primary wh-btn-sm"
                            on:click=move |_| ctx.navigate("/extensions?ext=locket-celebrity-hub")
                        >
                            <Icon name="crown" size=14 />
                            <span>"Locket Celebrity Hub"</span>
                        </button>
                    </div>
                </header>

                {/* 2. Real-Time Admin KPI Strip */}
                {move || {
                    let snap = snapshot.get();
                    let kpis = [
                        ("Tổng người dùng", format!("{} user", format_vn_number(snap.total_users as i64)), "Đồng bộ từ players & Locket", "users"),
                        ("Tổng quỹ Ví Xu", format!("{} xu", format_vn_number(snap.total_balance)), "Tổng số dư toàn hệ thống", "coins"),
                        ("Kết nối Locket", format!("{} tài khoản", snap.locket_count), "Tự động giữ chuỗi Locket", "flame"),
                        ("Quản trị viên", format!("{} Admin", snap.admin_count), "Quyền điều hành toàn cục", "shield"),
                    ];
                    view! {
                        <section style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 165px), 1fr));gap:12px;">
                            {kpis
                                .into_iter()
                                .enumerate()
                                .map(|(idx, (lbl, val, sub, ic))| {
                                    view! {
                                        <div
                                            class="wh-card wh-stagger"
                                            style=format!("--i:{};padding:16px 18px;display:flex;flex-direction:column;gap:8px;", idx + 1)
                                        >
                                            <div style="display:flex;align-items:center;justify-content:space-between;">
                                                <span class="wh-mono" style="font-size:10.5px;font-weight:800;color:var(--wh-text-secondary);text-transform:uppercase;">
                                                    {lbl}
                                                </span>
                                                <span style="color:var(--wh-orange);display:inline-flex;">
                                                    <Icon name=ic size=16 />
                                                </span>
                                            </div>
                                            <div class="wh-mono" style="font-size:20px;font-weight:800;color:var(--wh-text-primary);">
                                                {if loading_users.get() && snap.total_users == 0 { "...".to_string() } else { val }}
                                            </div>
                                            <div style="font-size:11px;color:var(--wh-text-secondary);">{sub}</div>
                                        </div>
                                    }
                                })
                                .collect_view()}
                        </section>
                    }
                }}

                {/* 3. User Directory: Search, Filter & User Table/Cards */}
                <section class="wh-card wh-stagger" style="--i:2;padding:20px;display:flex;flex-direction:column;gap:14px;">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
                        <div>
                            <h2 style="margin:0;font-size:16px;font-weight:800;">"Danh sách Người dùng Hệ thống"</h2>
                            <p style="margin:3px 0 0;font-size:12px;color:var(--wh-text-secondary);">
                                "Tìm kiếm tức thì theo Tên hiển thị, Email, UID hoặc hồ sơ Locket; bấm nút thao tác để soi sổ cái hoặc cấp xu ngay."
                            </p>
                        </div>

                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;flex:1;justify-content:flex-end;min-width:min(100%, 240px);">
                            <input
                                type="search"
                                class="wh-input"
                                style="flex:1 1 210px;max-width:320px;"
                                placeholder="Tìm tên, email, UID, Locket..."
                                prop:value=move || search_q.get()
                                on:input=move |ev| search_q.set(event_target_value(&ev))
                            />
                            <select
                                class="wh-select"
                                style="width:auto;min-width:175px;"
                                prop:value=move || sort_mode.get()
                                on:change=move |ev| sort_mode.set(event_target_value(&ev))
                            >
                                <option value="recent">"Mới hoạt động nhất"</option>
                                <option value="balance_desc">"Số dư Xu: Cao → Thấp"</option>
                                <option value="balance_asc">"Số dư Xu: Thấp → Cao"</option>
                                <option value="name_asc">"Tên hiển thị: A → Z"</option>
                            </select>
                        </div>
                    </div>

                    {/* Filter Tabs */}
                    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                        <div class="wh-tabs" role="tablist" aria-label="Bộ lọc người dùng">
                            {[
                                ("all", "Tất cả"),
                                ("admin", "Admin"),
                                ("has_xu", "Có Ví Xu (> 0)"),
                                ("locket", "Đang nối Locket"),
                                ("skins", "Đã mở Chiến Xa"),
                            ]
                            .into_iter()
                            .map(|(fid, flbl)| {
                                view! {
                                    <button
                                        type="button"
                                        class="wh-tab"
                                        data-active=move || if filter_mode.get() == fid { "true" } else { "false" }
                                        on:click=move |_| filter_mode.set(fid.to_string())
                                    >
                                        {flbl}
                                    </button>
                                }
                            })
                            .collect_view()}
                        </div>

                        <span class="wh-mono" style="font-size:11.5px;color:var(--wh-text-secondary);">
                            {move || {
                                let total = snapshot.get().users.len();
                                format!("Tổng nạp: {} hồ sơ", total)
                            }}
                        </span>
                    </div>

                    {/* Filtered User List */}
                    {move || {
                        let snap = snapshot.get();
                        if loading_users.get() && snap.users.is_empty() {
                            return view! {
                                <div class="wh-surface-inset" style="padding:30px;text-align:center;display:flex;align-items:center;justify-content:center;gap:10px;color:var(--wh-text-secondary);">
                                    <span class="wh-spinner" />
                                    <span>"Đang tải danh sách người dùng từ Cloud Firestore..."</span>
                                </div>
                            }
                            .into_any();
                        }

                        if !snap.error.is_empty() && snap.users.is_empty() {
                            return view! {
                                <div class="wh-surface-inset" style="padding:20px;border-color:var(--wh-danger);color:var(--wh-danger);font-size:13px;">
                                    {snap.error}
                                </div>
                            }
                            .into_any();
                        }

                        let q = search_q.get().trim().to_lowercase();
                        let fmode = filter_mode.get();
                        let smode = sort_mode.get();

                        let mut filtered: Vec<AdminUserRecord> = snap
                            .users
                            .into_iter()
                            .filter(|u| {
                                let pass_filter = match fmode.as_str() {
                                    "admin" => u.is_admin,
                                    "has_xu" => u.balance > 0,
                                    "locket" => u.locket_connected,
                                    "skins" => u.owned_skins_count > 1,
                                    _ => true,
                                };
                                if !pass_filter {
                                    return false;
                                }
                                if q.is_empty() {
                                    return true;
                                }
                                u.display_name.to_lowercase().contains(&q)
                                    || u.email.to_lowercase().contains(&q)
                                    || u.uid.to_lowercase().contains(&q)
                                    || u.locket_display_name.to_lowercase().contains(&q)
                                    || u.locket_username.to_lowercase().contains(&q)
                            })
                            .collect();

                        match smode.as_str() {
                            "balance_desc" => filtered.sort_by(|a, b| b.balance.cmp(&a.balance)),
                            "balance_asc" => filtered.sort_by(|a, b| a.balance.cmp(&b.balance)),
                            "name_asc" => filtered.sort_by(|a, b| {
                                a.display_name
                                    .to_lowercase()
                                    .cmp(&b.display_name.to_lowercase())
                            }),
                            _ => filtered.sort_by(|a, b| {
                                b.updated_at_ms
                                    .partial_cmp(&a.updated_at_ms)
                                    .unwrap_or(std::cmp::Ordering::Equal)
                            }),
                        }

                        if filtered.is_empty() {
                            return view! {
                                <div class="wh-surface-inset" style="padding:28px;text-align:center;color:var(--wh-text-secondary);font-size:13px;">
                                    "Không tìm thấy người dùng nào khớp với điều kiện lọc hiện tại."
                                </div>
                            }
                            .into_any();
                        }

                        view! {
                            <div style="display:flex;flex-direction:column;gap:8px;max-height:430px;overflow-y:auto;padding-right:2px;">
                                {filtered
                                    .into_iter()
                                    .map(|u| {
                                        let uid_copy = u.uid.clone();
                                        let uid_info = u.uid.clone();
                                        let uid_gift = u.uid.clone();
                                        let uid_set = u.uid.clone();
                                        let initial = u
                                            .display_name
                                            .chars()
                                            .next()
                                            .unwrap_or('U')
                                            .to_uppercase()
                                            .to_string();

                                        view! {
                                            <div
                                                class="wh-surface-inset"
                                                style="padding:12px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;"
                                            >
                                                <div style="display:flex;align-items:center;gap:11px;min-width:0;flex:1 1 240px;">
                                                    {if !u.avatar_url.is_empty() {
                                                        view! {
                                                            <img
                                                                src=u.avatar_url
                                                                alt=""
                                                                loading="lazy"
                                                                referrerpolicy="no-referrer"
                                                                style="width:40px;height:40px;border-radius:12px;object-fit:cover;border:1.5px solid var(--wh-border-strong);flex-shrink:0;"
                                                            />
                                                        }
                                                        .into_any()
                                                    } else {
                                                        view! {
                                                            <span
                                                                style="width:40px;height:40px;border-radius:12px;background:var(--wh-orange-soft);border:1.5px solid var(--wh-orange-border);color:var(--wh-orange);font-weight:800;font-size:15px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;"
                                                            >
                                                                {initial}
                                                            </span>
                                                        }
                                                        .into_any()
                                                    }}

                                                    <div style="min-width:0;flex:1;">
                                                        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                                                            <span style="font-weight:800;font-size:13.5px;color:var(--wh-text-primary);">
                                                                {u.display_name}
                                                            </span>
                                                            {u.is_admin.then(|| view! {
                                                                <span class="wh-badge wh-badge-solid-orange" style="font-size:9.5px;padding:1px 7px;">"ADMIN"</span>
                                                            })}
                                                            {u.locket_connected.then(|| {
                                                                let lk_txt = if u.locket_streak_count > 0 {
                                                                    format!("LOCKET · {} NGÀY", u.locket_streak_count)
                                                                } else {
                                                                    "LOCKET".to_string()
                                                                };
                                                                view! {
                                                                    <span class="wh-badge wh-badge-orange" style="font-size:9.5px;padding:1px 7px;">{lk_txt}</span>
                                                                }
                                                            })}
                                                            {(u.owned_skins_count > 1).then(|| view! {
                                                                <span class="wh-badge wh-badge-success" style="font-size:9.5px;padding:1px 7px;">
                                                                    {format!("{} XE", u.owned_skins_count)}
                                                                </span>
                                                            })}
                                                        </div>

                                                        <div class="wh-mono" style="font-size:11px;color:var(--wh-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                                            {if u.email.is_empty() {
                                                                format!("UID: {}", u.uid)
                                                            } else {
                                                                format!("{} · UID: {}", u.email, u.uid)
                                                            }}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                                                    <div style="text-align:right;margin-right:4px;">
                                                        <div class="wh-mono" style="font-size:13.5px;font-weight:800;color:var(--wh-orange);">
                                                            {format!("{} xu", format_vn_number(u.balance))}
                                                        </div>
                                                        <div class="wh-mono" style="font-size:10px;color:var(--wh-text-muted);">
                                                            {u.updated_label}
                                                        </div>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-sm"
                                                        style="padding:0 9px;"
                                                        title="Sao chép UID"
                                                        on:click=move |_| {
                                                            copy_to_clipboard(&uid_copy);
                                                            ctx.toast("success", "Đã sao chép UID người dùng!");
                                                        }
                                                    >
                                                        <Icon name="copy" size=12 />
                                                        <span>"UID"</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-sm"
                                                        title="Xem chi tiết hồ sơ trong Console"
                                                        on:click=move |_| {
                                                            let c = format!("userinfo {}", uid_info);
                                                            execute_cmd_stored.with_value(|f| f(c));
                                                        }
                                                    >
                                                        <span>"Soi hồ sơ"</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-sm"
                                                        title="Điền lệnh đặt số dư xu cho user này"
                                                        on:click=move |_| {
                                                            cmd_input.set(format!("set_money(\"{}\", 100000)", uid_set));
                                                            ctx.toast("info", "Đã điền lệnh set_money vào Console — chỉnh số xu rồi nhấn Enter!");
                                                        }
                                                    >
                                                        <span>"Đặt Xu"</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        class="wh-btn wh-btn-primary wh-btn-sm"
                                                        title="Cộng nhanh +50.000 xu vào ví Firestore của user này"
                                                        on:click=move |_| {
                                                            let c = format!("get_money(\"{}\", 50000)", uid_gift);
                                                            execute_cmd_stored.with_value(|f| f(c));
                                                        }
                                                    >
                                                        <Icon name="coins" size=12 />
                                                        <span>"+50k Xu"</span>
                                                    </button>
                                                </div>
                                            </div>
                                        }
                                    })
                                    .collect_view()}
                            </div>
                        }
                        .into_any()
                    }}
                </section>

                {/* 4. Two-Column Interactive Admin Web Console + Available Web Commands Catalog */}
                <section style="display:grid;grid-template-columns:repeat(auto-fit, minmax(min(100%, 340px), 1fr));gap:16px;align-items:start;">
                    {/* Left: Interactive Admin Web Terminal Console */}
                    <div
                        class="wh-card wh-stagger"
                        style="--i:3;padding:0;overflow:hidden;border-color:var(--wh-orange-border);display:flex;flex-direction:column;"
                    >
                        <div style="padding:12px 16px;background:var(--wh-deep-black);border-bottom:1.5px solid var(--wh-border-default);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                            <div style="display:flex;align-items:center;gap:8px;">
                                <span style="width:10px;height:10px;border-radius:50%;background:#ff5f56;display:inline-block;" />
                                <span style="width:10px;height:10px;border-radius:50%;background:#ffbd2e;display:inline-block;" />
                                <span style="width:10px;height:10px;border-radius:50%;background:#27c93f;display:inline-block;" />
                                <span class="wh-mono" style="margin-left:4px;font-size:12px;font-weight:800;color:var(--wh-orange);">
                                    "WINDHUB ADMIN CONSOLE"
                                </span>
                            </div>

                            <div style="display:flex;align-items:center;gap:6px;">
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-ghost wh-btn-sm"
                                    style="min-height:26px;padding:0 8px;font-size:11px;"
                                    on:click=move |_| {
                                        let all_txt = console_logs
                                            .get_untracked()
                                            .into_iter()
                                            .map(|l| format!("[{}] {}", l.time, l.text))
                                            .collect::<Vec<_>>()
                                            .join("\n");
                                        copy_to_clipboard(&all_txt);
                                        ctx.toast("success", "Đã sao chép toàn bộ log Console!");
                                    }
                                >
                                    <Icon name="copy" size=12 />
                                    <span>"Chép Log"</span>
                                </button>
                                <button
                                    type="button"
                                    class="wh-btn wh-btn-ghost wh-btn-sm"
                                    style="min-height:26px;padding:0 8px;font-size:11px;"
                                    on:click=move |_| console_logs.set(Vec::new())
                                >
                                    <Icon name="trash" size=12 />
                                    <span>"Xóa"</span>
                                </button>
                            </div>
                        </div>

                        {/* Terminal Output Viewport */}
                        <div
                            class="wh-mono"
                            style="background:#040404;color:#f5f5f5;padding:14px 16px;height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;font-size:12px;line-height:1.58;"
                        >
                            {move || {
                                let logs = console_logs.get();
                                if logs.is_empty() {
                                    view! {
                                        <div style="color:#737373;">
                                            "Màn hình Console đã được làm sạch. Nhập help hoặc chọn lệnh ở bảng bên cạnh..."
                                        </div>
                                    }
                                    .into_any()
                                } else {
                                    view! {
                                        <For
                                            each=move || console_logs.get()
                                            key=|l| l.id
                                            children=move |line| {
                                                let color = match line.kind.as_str() {
                                                    "cmd" => "#ff8a24",
                                                    "success" => "#4ade80",
                                                    "error" => "#ff6b6b",
                                                    _ => "#e5e5e5",
                                                };
                                                view! {
                                                    <div style=format!("color:{};white-space:pre-wrap;word-break:break-word;", color)>
                                                        <span style="color:#666666;margin-right:8px;user-select:none;">
                                                            {format!("[{}]", line.time)}
                                                        </span>
                                                        <span>{line.text}</span>
                                                    </div>
                                                }
                                            }
                                        />
                                    }
                                    .into_any()
                                }
                            }}
                        </div>

                        {/* Command Prompt Input Form */}
                        <form
                            on:submit=move |ev: web_sys::SubmitEvent| {
                                ev.prevent_default();
                                let current = cmd_input.get_untracked();
                                if !current.trim().is_empty() {
                                    cmd_input.set(String::new());
                                    execute_cmd_stored.with_value(|f| f(current));
                                }
                            }
                            style="padding:11px 14px;background:var(--wh-deep-black);border-top:1.5px solid var(--wh-border-default);display:flex;align-items:center;gap:8px;flex-wrap:wrap;"
                        >
                            <span class="wh-mono" style="font-size:12px;font-weight:800;color:var(--wh-orange);user-select:none;">
                                "admin@windhub:~$"
                            </span>
                            <input
                                type="text"
                                class="wh-input wh-mono"
                                style="flex:1;min-width:min(100%, 170px);background:#000000;font-size:12.5px;padding:8px 11px;"
                                placeholder="Nhập lệnh (vd: get_money(50000), users, giftcodes, help)..."
                                prop:value=move || cmd_input.get()
                                on:input=move |ev| cmd_input.set(event_target_value(&ev))
                                on:keydown=move |ev: web_sys::KeyboardEvent| {
                                    let key = ev.key();
                                    if key == "ArrowUp" {
                                        let h = cmd_history.get_untracked();
                                        if !h.is_empty() {
                                            ev.prevent_default();
                                            let cur = history_cursor.get_untracked();
                                            let next = cur.saturating_sub(1);
                                            history_cursor.set(next);
                                            if let Some(prev_cmd) = h.get(next) {
                                                cmd_input.set(prev_cmd.clone());
                                            }
                                        }
                                    } else if key == "ArrowDown" {
                                        let h = cmd_history.get_untracked();
                                        if !h.is_empty() {
                                            ev.prevent_default();
                                            let next = (history_cursor.get_untracked() + 1).min(h.len());
                                            history_cursor.set(next);
                                            if let Some(next_cmd) = h.get(next) {
                                                cmd_input.set(next_cmd.clone());
                                            } else {
                                                cmd_input.set(String::new());
                                            }
                                        }
                                    }
                                }
                            />
                            <button
                                type="submit"
                                class="wh-btn wh-btn-primary wh-btn-sm"
                                disabled=move || cmd_busy.get()
                            >
                                <Icon name="terminal" size=13 />
                                <span>{move || if cmd_busy.get() { "Đang chạy..." } else { "Thực thi" }}</span>
                            </button>
                        </form>
                    </div>

                    {/* Right: Complete Catalog of Admin Web Commands */}
                    <div
                        class="wh-card wh-stagger"
                        style="--i:4;padding:18px 20px;display:flex;flex-direction:column;gap:13px;"
                    >
                        <div>
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                <h2 style="margin:0;font-size:15.5px;font-weight:800;">
                                    "Danh sách Lệnh của Admin hiện có trên Web"
                                </h2>
                                <span class="wh-badge wh-badge-orange">
                                    {format!("{} LỆNH", ADMIN_COMMANDS.len())}
                                </span>
                            </div>
                            <p style="margin:4px 0 0;font-size:12px;color:var(--wh-text-secondary);">
                                "Hỗ trợ đầy đủ cả cú pháp hàm JavaScript và cú pháp dòng lệnh CLI. Nhấn \"Điền\" để chèn mẫu hoặc \"Chạy\" để thực thi ngay."
                            </p>
                        </div>

                        <div class="wh-tabs">
                            {[
                                ("all", "Tất cả"),
                                ("Ví Xu & Người Dùng", "Ví Xu & User"),
                                ("Giftcode & Đền Bù Hệ Thống", "Giftcode & Đền bù"),
                                ("Hệ Thống, Locket & DevTools", "Hệ thống & Locket"),
                            ]
                            .into_iter()
                            .map(|(gid, glbl)| {
                                view! {
                                    <button
                                        type="button"
                                        class="wh-tab"
                                        style="min-height:28px;padding:0 11px;font-size:11.5px;"
                                        data-active=move || if cmd_group_filter.get() == gid { "true" } else { "false" }
                                        on:click=move |_| cmd_group_filter.set(gid.to_string())
                                    >
                                        {glbl}
                                    </button>
                                }
                            })
                            .collect_view()}
                        </div>

                        <div style="display:flex;flex-direction:column;gap:8px;max-height:415px;overflow-y:auto;padding-right:2px;">
                            {move || {
                                let g = cmd_group_filter.get();
                                ADMIN_COMMANDS
                                    .iter()
                                    .filter(|c| g == "all" || c.group == g)
                                    .map(|item| {
                                        let sample_fill = item.sample.to_string();
                                        let sample_run = item.sample.to_string();
                                        let can_run = item.instant_run;
                                        view! {
                                            <div
                                                class="wh-surface-inset"
                                                style="padding:11px 13px;display:flex;flex-direction:column;gap:6px;"
                                            >
                                                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
                                                    <code
                                                        class="wh-mono"
                                                        style="font-size:12px;font-weight:800;color:var(--wh-orange);background:rgba(255,106,0,0.12);padding:2px 8px;border-radius:6px;border:1px solid var(--wh-orange-border);word-break:break-all;"
                                                    >
                                                        {item.syntax}
                                                    </code>

                                                    <div style="display:flex;align-items:center;gap:6px;">
                                                        <button
                                                            type="button"
                                                            class="wh-btn wh-btn-sm"
                                                            style="min-height:26px;padding:0 9px;font-size:11px;"
                                                            on:click=move |_| {
                                                                cmd_input.set(sample_fill.clone());
                                                            }
                                                        >
                                                            <span>"Điền lệnh"</span>
                                                        </button>
                                                        {can_run.then(|| view! {
                                                            <button
                                                                type="button"
                                                                class="wh-btn wh-btn-primary wh-btn-sm"
                                                                style="min-height:26px;padding:0 10px;font-size:11px;"
                                                                on:click=move |_| {
                                                                    execute_cmd_stored.with_value(|f| f(sample_run.clone()));
                                                                }
                                                            >
                                                                <span>"Chạy"</span>
                                                            </button>
                                                        })}
                                                    </div>
                                                </div>

                                                <div style="font-size:12px;color:var(--wh-text-secondary);line-height:1.5;">
                                                    {item.description}
                                                </div>
                                            </div>
                                        }
                                    })
                                    .collect_view()
                            }}
                        </div>
                    </div>
                </section>

                {/* 5. Admin Web Push Broadcast (Realtime Update Notification to Mobile Devices) */}
                <section class="wh-card wh-stagger" style="--i:4;padding:20px;display:flex;flex-direction:column;gap:14px;">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--wh-border-subtle);padding-bottom:12px;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span class="wh-icon-emblem" style="width:36px;height:36px;">
                                <Icon name="bell" size=17 />
                            </span>
                            <div>
                                <h2 style="margin:0;font-size:15px;font-weight:800;">"Phát Thông Báo Cập Nhật (Web Push Realtime)"</h2>
                                <p style="margin:2px 0 0;font-size:12px;color:var(--wh-text-secondary);">
                                    "Gửi thông báo đẩy tức thì tới điện thoại đã bật thông báo trên WindHub ngay cả khi người dùng không mở web."
                                </p>
                            </div>
                        </div>
                        <span class="wh-badge wh-badge-orange">"VAPID PUSH"</span>
                    </div>

                    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:10px;">
                        <label style="display:flex;flex-direction:column;gap:5px;">
                            <span style="font-size:12px;font-weight:700;">"Tiêu đề thông báo"</span>
                            <input
                                type="text"
                                class="wh-input"
                                prop:value=move || push_title.get()
                                on:input=move |ev| push_title.set(event_target_value(&ev))
                            />
                        </label>
                        <label style="display:flex;flex-direction:column;gap:5px;">
                            <span style="font-size:12px;font-weight:700;">"Đường dẫn khi nhấn (ví dụ: /entertainment/windtank)"</span>
                            <input
                                type="text"
                                class="wh-input wh-mono"
                                prop:value=move || push_url.get()
                                on:input=move |ev| push_url.set(event_target_value(&ev))
                            />
                        </label>
                    </div>

                    <label style="display:flex;flex-direction:column;gap:5px;">
                        <span style="font-size:12px;font-weight:700;">"Nội dung thông báo"</span>
                        <input
                            type="text"
                            class="wh-input"
                            prop:value=move || push_body.get()
                            on:input=move |ev| push_body.set(event_target_value(&ev))
                        />
                    </label>

                    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                        <div style="font-size:12px;color:var(--wh-text-secondary);">
                            {move || push_result_msg.get().unwrap_or_else(|| "Bấm nút bên cạnh để phát thông báo cập nhật ngay lập tức.".to_string())}
                        </div>
                        <button
                            type="button"
                            class="wh-btn wh-btn-primary"
                            disabled=move || push_sending.get()
                            on:click=move |_| {
                                if push_sending.get_untracked() {
                                    return;
                                }
                                let t = push_title.get_untracked();
                                let b = push_body.get_untracked();
                                let u = push_url.get_untracked();
                                push_sending.set(true);
                                spawn_local(async move {
                                    let res = admin_broadcast_web_push(&t, &b, &u).await;
                                    if res.ok {
                                        let summary = format!(
                                            "Đã gửi thành công {}/{} thiết bị (đã dọn {} thiết bị hết hạn).",
                                            res.sent, res.total, res.removed
                                        );
                                        push_result_msg.set(Some(summary.clone()));
                                        ctx.toast("success", summary);
                                    } else {
                                        let err = if res.error.is_empty() {
                                            "Gửi thông báo thất bại.".to_string()
                                        } else {
                                            res.error
                                        };
                                        push_result_msg.set(Some(err.clone()));
                                        ctx.toast("error", err);
                                    }
                                    push_sending.set(false);
                                });
                            }
                        >
                            <Icon name="send" size=15 />
                            <span>{move || if push_sending.get() { "Đang gửi..." } else { "Phát thông báo ngay" }}</span>
                        </button>
                    </div>
                </section>
            </div>
        </Show>
    }
}
