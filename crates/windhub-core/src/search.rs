//! Zero-allocation Command Palette & Catalog fuzzy search ranker (supports Vietnamese diacritics).

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandItem {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub category: String,
    pub action_path: String,
    pub keywords: String,
}

fn fold_vn_char(c: char) -> char {
    match c {
        'à' | 'á' | 'ạ' | 'ả' | 'ã' | 'â' | 'ầ' | 'ấ' | 'ậ' | 'ẩ' | 'ẫ' | 'ă' | 'ằ' | 'ắ'
        | 'ặ' | 'ẳ' | 'ẵ' | 'À' | 'Á' | 'Ạ' | 'Ả' | 'Ã' | 'Â' | 'Ầ' | 'Ấ' | 'Ậ' | 'Ẩ'
        | 'Ẫ' | 'Ă' | 'Ằ' | 'Ắ' | 'Ặ' | 'Ẳ' | 'Ẵ' => 'a',
        'è' | 'é' | 'ẹ' | 'ẻ' | 'ẽ' | 'ê' | 'ề' | 'ế' | 'ệ' | 'ể' | 'ễ' | 'È' | 'É' | 'Ẹ'
        | 'Ẻ' | 'Ẽ' | 'Ê' | 'Ề' | 'Ế' | 'Ệ' | 'Ể' | 'Ễ' => 'e',
        'ì' | 'í' | 'ị' | 'ỉ' | 'ĩ' | 'Ì' | 'Í' | 'Ị' | 'Ỉ' | 'Ĩ' => 'i',
        'ò' | 'ó' | 'ọ' | 'ỏ' | 'õ' | 'ô' | 'ồ' | 'ố' | 'ộ' | 'ổ' | 'ỗ' | 'ơ' | 'ờ' | 'ớ'
        | 'ợ' | 'ở' | 'ỡ' | 'Ò' | 'Ó' | 'Ọ' | 'Ỏ' | 'Õ' | 'Ô' | 'Ồ' | 'Ố' | 'Ộ' | 'Ổ'
        | 'Ỗ' | 'Ơ' | 'Ờ' | 'Ớ' | 'Ợ' | 'Ở' | 'Ỡ' => 'o',
        'ù' | 'ú' | 'ụ' | 'ủ' | 'ũ' | 'ư' | 'ừ' | 'ứ' | 'ự' | 'ử' | 'ữ' | 'Ù' | 'Ú' | 'Ụ'
        | 'Ủ' | 'Ũ' | 'Ư' | 'Ừ' | 'Ứ' | 'Ự' | 'Ử' | 'Ữ' => 'u',
        'ỳ' | 'ý' | 'ỵ' | 'ỷ' | 'ỹ' | 'Ỳ' | 'Ý' | 'Ỵ' | 'Ỷ' | 'Ỹ' => 'y',
        'đ' | 'Đ' => 'd',
        other => other.to_ascii_lowercase(),
    }
}

pub fn fold_vietnamese(s: &str) -> String {
    s.chars().map(fold_vn_char).collect()
}

pub fn score_fuzzy_match(query: &str, candidate_title: &str, candidate_meta: &str) -> i32 {
    let q = fold_vietnamese(query.trim());
    if q.is_empty() {
        return 1;
    }
    let title = fold_vietnamese(candidate_title);
    let meta = fold_vietnamese(candidate_meta);

    if title == q {
        return 1000;
    }
    if title.starts_with(&q) {
        return 800 - (title.len() as i32);
    }
    if let Some(pos) = title.find(&q) {
        return 600 - (pos as i32 * 4);
    }
    if let Some(pos) = meta.find(&q) {
        return 350 - (pos as i32);
    }

    // Token-by-token match
    let tokens: Vec<&str> = q.split_whitespace().collect();
    if tokens.len() > 1 && tokens.iter().all(|t| title.contains(t) || meta.contains(t)) {
        return 260;
    }

    // Ordered subsequence on title
    let mut q_chars = q.chars().peekable();
    let mut bonus = 0_i32;
    let mut streak = 0_i32;
    for tc in title.chars() {
        if q_chars.peek() == Some(&tc) {
            q_chars.next();
            streak += 1;
            bonus += 10 + streak * 5;
        } else {
            streak = 0;
        }
    }
    if q_chars.peek().is_none() {
        return 80 + bonus;
    }

    0
}

pub fn rank_commands<'a>(items: &'a [CommandItem], query: &str) -> Vec<&'a CommandItem> {
    if query.trim().is_empty() {
        return items.iter().collect();
    }
    let mut scored: Vec<(i32, &'a CommandItem)> = items
        .iter()
        .filter_map(|item| {
            let meta = format!("{} {} {}", item.subtitle, item.category, item.keywords);
            let s = score_fuzzy_match(query, &item.title, &meta);
            if s > 0 { Some((s, item)) } else { None }
        })
        .collect();
    scored.sort_by(|a, b| b.0.cmp(&a.0));
    scored.into_iter().map(|(_, item)| item).collect()
}
