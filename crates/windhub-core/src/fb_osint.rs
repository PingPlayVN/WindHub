//! Facebook URL & UID Canonical Analyzer v4.1 (Zero-Cookie Client-Side OSINT).
//! 100% parity with `src/modules/Extension/FacebookProfileTool/index.jsx`.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FbProfileLink {
    pub label: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub struct FbAnalysisResult {
    pub valid: bool,
    pub entity_type: String,
    pub reason: Option<String>,
    pub url: String,
    pub host: String,
    pub path: String,
    pub name: Option<String>,
    pub username: Option<String>,
    pub uid: Option<String>,
    pub page_id: Option<String>,
    pub group_id: Option<String>,
    pub post_id: Option<String>,
    pub photo_id: Option<String>,
    pub video_id: Option<String>,
    pub reel_id: Option<String>,
    pub story_id: Option<String>,
    pub story_fbid: Option<String>,
    pub shared_url: Option<String>,
    pub bio: Option<String>,
    pub avatar: Option<String>,
    pub verified: Option<String>,
    pub created_at: Option<String>,
    pub canonical_url: Option<String>,
    pub query_params: BTreeMap<String, String>,
    pub profile_links: Vec<FbProfileLink>,
}

fn clean_opt(val: &str) -> Option<String> {
    let v = val.trim();
    if v.is_empty() || v.eq_ignore_ascii_case("undefined") || v.eq_ignore_ascii_case("null") {
        None
    } else {
        Some(v.to_string())
    }
}

fn numeric_id(val: Option<&str>) -> Option<String> {
    let v = val?.trim();
    if !v.is_empty() && v != "0" && v.chars().all(|c| c.is_ascii_digit()) {
        Some(v.to_string())
    } else {
        None
    }
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            ) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn is_facebook_host(host: &str) -> bool {
    let h = host.trim().to_ascii_lowercase();
    let h = h.strip_prefix("www.").unwrap_or(&h);
    const DOMAINS: &[&str] = &[
        "facebook.com",
        "m.facebook.com",
        "mbasic.facebook.com",
        "touch.facebook.com",
        "web.facebook.com",
        "fb.com",
    ];
    DOMAINS
        .iter()
        .any(|d| h == *d || h.ends_with(&format!(".{}", d)))
}

fn parse_simple_url(raw: &str) -> Option<(String, String, String, BTreeMap<String, String>)> {
    let trimmed = raw.trim();
    let (scheme, rest) = if let Some(r) = trimmed.strip_prefix("https://") {
        ("https", r)
    } else if let Some(r) = trimmed.strip_prefix("http://") {
        ("http", r)
    } else {
        return None;
    };

    let without_hash = rest.split('#').next().unwrap_or(rest);
    let (authority_and_path, query_str) = match without_hash.split_once('?') {
        Some((ap, q)) => (ap, q),
        None => (without_hash, ""),
    };

    let (host, raw_path) = match authority_and_path.split_once('/') {
        Some((h, p)) => (h.trim().to_ascii_lowercase(), format!("/{}", p)),
        None => (authority_and_path.trim().to_ascii_lowercase(), "/".to_string()),
    };

    if host.is_empty() || host.contains(' ') {
        return None;
    }

    // Collapse repeated slashes in path
    let mut clean_path = String::with_capacity(raw_path.len());
    let mut prev_slash = false;
    for ch in raw_path.chars() {
        if ch == '/' {
            if !prev_slash {
                clean_path.push('/');
            }
            prev_slash = true;
        } else {
            clean_path.push(ch);
            prev_slash = false;
        }
    }

    let mut params = BTreeMap::new();
    if !query_str.is_empty() {
        for pair in query_str.split('&') {
            if pair.is_empty() {
                continue;
            }
            let (k, v) = match pair.split_once('=') {
                Some((k, v)) => (percent_decode(k), percent_decode(v)),
                None => (percent_decode(pair), String::new()),
            };
            if !k.is_empty() {
                params.insert(k, v);
            }
        }
    }

    let full_url = if query_str.is_empty() {
        format!("{}://{}{}", scheme, host, clean_path)
    } else {
        format!("{}://{}{}?{}", scheme, host, clean_path, query_str)
    };

    Some((full_url, host, clean_path, params))
}

fn get_param_ci<'a>(params: &'a BTreeMap<String, String>, target: &str) -> Option<&'a str> {
    params
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(target))
        .map(|(_, v)| v.as_str())
}

const RESERVED_ROOTS: &[&str] = &[
    "home",
    "watch",
    "login",
    "settings",
    "notifications",
    "messages",
    "marketplace",
    "gaming",
    "groups",
    "pages",
    "photos",
    "videos",
    "reels",
    "stories",
    "friends",
    "bookmarks",
    "events",
    "search",
    "profile.php",
    "permalink.php",
    "photo.php",
    "share",
    "sharer.php",
];

pub fn build_profile_links(res: &FbAnalysisResult) -> Vec<FbProfileLink> {
    let mut links: Vec<FbProfileLink> = Vec::new();
    let mut push_unique = |label: &str, url: String| {
        if !url.is_empty() && !links.iter().any(|l| l.url == url) {
            links.push(FbProfileLink {
                label: label.to_string(),
                url,
            });
        }
    };

    if let Some(ref u) = res.username {
        push_unique("Profile", format!("https://www.facebook.com/{}", u));
        push_unique("Mobile", format!("https://m.facebook.com/{}", u));
        push_unique("MBasic", format!("https://mbasic.facebook.com/{}", u));
        push_unique("Touch", format!("https://touch.facebook.com/{}", u));
        push_unique(
            "Profile via people",
            format!("https://www.facebook.com/people/{}", u),
        );
    }

    if let Some(ref uid) = res.uid {
        push_unique(
            "Profile.php",
            format!("https://www.facebook.com/profile.php?id={}", uid),
        );
        push_unique(
            "Mobile Profile.php",
            format!("https://m.facebook.com/profile.php?id={}", uid),
        );
        push_unique(
            "MBasic Profile.php",
            format!("https://mbasic.facebook.com/profile.php?id={}", uid),
        );
        push_unique("UID path", format!("https://www.facebook.com/{}", uid));
    }

    if let Some(ref page_id) = res.page_id {
        let slug = res.name.as_deref().unwrap_or("page");
        push_unique(
            "Page",
            format!("https://www.facebook.com/pages/{}/{}", slug, page_id),
        );
    }
    if let Some(ref group_id) = res.group_id {
        push_unique("Group", format!("https://www.facebook.com/groups/{}", group_id));
    }
    if let Some(ref post_id) = res.post_id {
        push_unique("Post", format!("https://www.facebook.com/{}", post_id));
    }
    if let Some(ref photo_id) = res.photo_id {
        push_unique(
            "Photo",
            format!("https://www.facebook.com/photo.php?fbid={}", photo_id),
        );
    }
    if let Some(ref video_id) = res.video_id {
        push_unique(
            "Video",
            format!("https://www.facebook.com/watch/?v={}", video_id),
        );
    }
    if let Some(ref reel_id) = res.reel_id {
        push_unique("Reel", format!("https://www.facebook.com/reel/{}", reel_id));
    }
    if let Some(ref canonical) = res.canonical_url {
        push_unique("Canonical", canonical.clone());
    }

    links
}

pub fn analyze_facebook_input(input: &str) -> FbAnalysisResult {
    let Some(original) = clean_opt(input) else {
        return FbAnalysisResult {
            valid: false,
            entity_type: "Invalid".to_string(),
            reason: Some("Vui lòng nhập URL, Username hoặc UID Facebook.".to_string()),
            url: String::new(),
            host: String::new(),
            path: String::new(),
            name: None,
            username: None,
            uid: None,
            page_id: None,
            group_id: None,
            post_id: None,
            photo_id: None,
            video_id: None,
            reel_id: None,
            story_id: None,
            story_fbid: None,
            shared_url: None,
            bio: None,
            avatar: None,
            verified: None,
            created_at: None,
            canonical_url: None,
            query_params: BTreeMap::new(),
            profile_links: vec![],
        };
    };

    let bare_uid = numeric_id(Some(&original));
    let lower_orig = original.to_ascii_lowercase();
    let candidate = if lower_orig.starts_with("http://") || lower_orig.starts_with("https://") {
        original.clone()
    } else if lower_orig.starts_with("facebook.com")
        || lower_orig.starts_with("www.facebook.com")
        || lower_orig.starts_with("m.facebook.com")
        || lower_orig.starts_with("mbasic.facebook.com")
        || lower_orig.starts_with("fb.com")
        || lower_orig.starts_with("www.fb.com")
    {
        format!("https://{}", original)
    } else {
        format!("https://www.facebook.com/{}", original.trim_start_matches('/'))
    };

    let Some((full_url, host, path, params)) = parse_simple_url(&candidate) else {
        return FbAnalysisResult {
            valid: false,
            entity_type: "Invalid".to_string(),
            reason: Some("Định dạng URL không hợp lệ.".to_string()),
            url: original,
            host: String::new(),
            path: String::new(),
            name: None,
            username: None,
            uid: None,
            page_id: None,
            group_id: None,
            post_id: None,
            photo_id: None,
            video_id: None,
            reel_id: None,
            story_id: None,
            story_fbid: None,
            shared_url: None,
            bio: None,
            avatar: None,
            verified: None,
            created_at: None,
            canonical_url: None,
            query_params: BTreeMap::new(),
            profile_links: vec![],
        };
    };

    if !is_facebook_host(&host) {
        return FbAnalysisResult {
            valid: false,
            entity_type: "Not Facebook".to_string(),
            reason: Some("Tên miền không thuộc hệ sinh thái Facebook.".to_string()),
            url: full_url,
            host,
            path,
            name: None,
            username: None,
            uid: None,
            page_id: None,
            group_id: None,
            post_id: None,
            photo_id: None,
            video_id: None,
            reel_id: None,
            story_id: None,
            story_fbid: None,
            shared_url: None,
            bio: None,
            avatar: None,
            verified: None,
            created_at: None,
            canonical_url: None,
            query_params: params,
            profile_links: vec![],
        };
    }

    let parts: Vec<String> = path
        .split('/')
        .filter(|s| !s.is_empty())
        .map(percent_decode)
        .collect();
    let lower_parts: Vec<String> = parts.iter().map(|s| s.to_ascii_lowercase()).collect();

    let mut res = FbAnalysisResult {
        valid: true,
        entity_type: "Unknown".to_string(),
        reason: None,
        url: full_url,
        host,
        path,
        name: None,
        username: None,
        uid: bare_uid.clone(),
        page_id: None,
        group_id: None,
        post_id: None,
        photo_id: None,
        video_id: None,
        reel_id: None,
        story_id: None,
        story_fbid: None,
        shared_url: None,
        bio: None,
        avatar: None,
        verified: None,
        created_at: None,
        canonical_url: None,
        query_params: params.clone(),
        profile_links: vec![],
    };

    if bare_uid.is_some() {
        res.entity_type = "Profile".to_string();
    }

    let first = lower_parts.first().map(String::as_str).unwrap_or("");
    match first {
        "profile.php" => {
            res.entity_type = "Profile".to_string();
            res.uid = numeric_id(get_param_ci(&params, "id"));
        }
        "people" if parts.len() >= 3 => {
            res.entity_type = "Profile".to_string();
            res.name = clean_opt(&parts[1]);
            res.uid = numeric_id(parts.get(2).map(String::as_str));
        }
        "groups" => {
            res.entity_type = "Group".to_string();
            if let Some(val) = parts.get(1).and_then(|s| clean_opt(s)) {
                if let Some(num) = numeric_id(Some(&val)) {
                    res.group_id = Some(num);
                } else {
                    res.username = Some(val);
                }
            }
        }
        "pages" => {
            res.entity_type = "Page".to_string();
            res.username = parts.get(1).and_then(|s| clean_opt(s));
            res.page_id = numeric_id(parts.get(2).map(String::as_str));
        }
        "permalink.php" => {
            res.entity_type = "Post".to_string();
            let sfbid = numeric_id(get_param_ci(&params, "story_fbid"));
            res.post_id = sfbid.clone();
            res.story_fbid = sfbid;
            res.uid = numeric_id(get_param_ci(&params, "id"));
        }
        "photo.php" => {
            res.entity_type = "Photo".to_string();
            res.photo_id = numeric_id(get_param_ci(&params, "fbid"));
            res.uid = numeric_id(get_param_ci(&params, "id"));
        }
        "photo" if parts.len() >= 2 => {
            res.entity_type = "Photo".to_string();
            res.photo_id = numeric_id(get_param_ci(&params, "fbid"))
                .or_else(|| numeric_id(parts.get(1).map(String::as_str)));
            res.uid = numeric_id(get_param_ci(&params, "id"));
        }
        "watch" => {
            res.entity_type = "Video".to_string();
            res.video_id = numeric_id(get_param_ci(&params, "v"))
                .or_else(|| numeric_id(get_param_ci(&params, "video_id")));
        }
        "videos" if parts.len() >= 2 => {
            res.entity_type = "Video".to_string();
            res.video_id = numeric_id(parts.get(1).map(String::as_str));
        }
        "reel" | "reels" => {
            res.entity_type = "Reel".to_string();
            res.reel_id = numeric_id(parts.get(1).map(String::as_str));
        }
        "stories" => {
            res.entity_type = "Story".to_string();
            res.username = parts.get(1).and_then(|s| clean_opt(s));
            res.story_id = numeric_id(parts.get(2).map(String::as_str));
        }
        "share" => {
            res.entity_type = "Share".to_string();
            if let Some(u) = get_param_ci(&params, "u") {
                res.shared_url = Some(percent_decode(u));
            }
        }
        _ => {
            if bare_uid.is_none() && !parts.is_empty() && !RESERVED_ROOTS.contains(&first) {
                if let Some(num_first) = numeric_id(Some(&parts[0])) {
                    res.entity_type = "Profile".to_string();
                    res.uid = Some(num_first);
                } else {
                    res.entity_type = "Profile".to_string();
                    res.username = Some(parts[0].clone());
                }
            }
        }
    }

    if let Some(p_idx) = lower_parts.iter().position(|p| p == "posts") {
        if let Some(next) = parts.get(p_idx + 1) {
            res.entity_type = "Post".to_string();
            res.post_id = numeric_id(Some(next)).or_else(|| Some(next.clone()));
        }
    }
    if let Some(v_idx) = lower_parts.iter().position(|p| p == "videos") {
        if let Some(next) = parts.get(v_idx + 1) {
            res.entity_type = "Video".to_string();
            res.video_id = numeric_id(Some(next));
        }
    }

    if res.uid.is_none() {
        res.uid = numeric_id(get_param_ci(&params, "id"))
            .or_else(|| numeric_id(get_param_ci(&params, "profile_id")));
    }
    if res.post_id.is_none() {
        res.post_id = numeric_id(get_param_ci(&params, "story_fbid"))
            .or_else(|| numeric_id(get_param_ci(&params, "post_id")));
    }
    if res.video_id.is_none() {
        res.video_id = numeric_id(get_param_ci(&params, "v"))
            .or_else(|| numeric_id(get_param_ci(&params, "video_id")));
    }
    if res.photo_id.is_none() {
        res.photo_id = numeric_id(get_param_ci(&params, "fbid"));
    }

    res.profile_links = build_profile_links(&res);
    res
}
