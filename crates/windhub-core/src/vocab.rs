//! Fast single-pass bilingual Vocabulary bulk parser & 3-attempt Active Recall grader.
//! 100% compatible with `src/modules/Tools/VocabularyPractice/utils/{answerUtils,importUtils}.js`.

use serde::{Deserialize, Serialize};
use std::collections::HashSet;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VocabPair {
    pub english: String,
    pub vietnamese: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InvalidVocabLine {
    pub line: usize,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedVocabBatch {
    pub entries: Vec<VocabPair>,
    pub invalid_lines: Vec<InvalidVocabLine>,
}

pub fn normalize_answer(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    let mut prev_space = true;
    for ch in value.trim().chars() {
        if ch.is_whitespace() {
            if !prev_space {
                out.push(' ');
                prev_space = true;
            }
        } else {
            for lc in ch.to_lowercase() {
                out.push(lc);
            }
            prev_space = false;
        }
    }
    if out.ends_with(' ') {
        out.pop();
    }
    out
}

pub fn get_accepted_answers(value: &str) -> Vec<String> {
    let mut answers = Vec::new();
    let mut current = String::new();
    let mut paren_depth: usize = 0;

    for ch in value.chars() {
        match ch {
            '(' => {
                paren_depth += 1;
                current.push(ch);
            }
            ')' => {
                paren_depth = paren_depth.saturating_sub(1);
                current.push(ch);
            }
            ';' | '\n' => {
                let norm = normalize_answer(&current);
                if !norm.is_empty() {
                    answers.push(norm);
                }
                current.clear();
            }
            ',' if paren_depth == 0 => {
                let norm = normalize_answer(&current);
                if !norm.is_empty() {
                    answers.push(norm);
                }
                current.clear();
            }
            _ => current.push(ch),
        }
    }

    let norm = normalize_answer(&current);
    if !norm.is_empty() {
        answers.push(norm);
    }
    answers
}

pub fn is_answer_correct(user_answer: &str, target_definition: &str) -> bool {
    let norm = normalize_answer(user_answer);
    if norm.is_empty() {
        return false;
    }
    get_accepted_answers(target_definition)
        .iter()
        .any(|acc| acc == &norm)
}

fn strip_vietnamese_diacritics_ascii(input: &str) -> String {
    input
        .trim()
        .chars()
        .map(|c| match c {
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
        })
        .collect()
}

fn is_header_word(w: &str) -> bool {
    let clean = strip_vietnamese_diacritics_ascii(w);
    matches!(
        clean.as_str(),
        "english"
            | "vietnamese"
            | "word"
            | "meaning"
            | "translation"
            | "tieng anh"
            | "tieng viet"
            | "tu tieng anh"
            | "tu tieng viet"
            | "tu vung"
            | "nghia"
    )
}

fn unquote_cell(raw: &str) -> String {
    let t = raw.trim();
    let stripped = if (t.starts_with('"') && t.ends_with('"') && t.len() >= 2)
        || (t.starts_with('\'') && t.ends_with('\'') && t.len() >= 2)
    {
        &t[1..t.len() - 1]
    } else {
        t
    };
    stripped.replace("\"\"", "\"").trim().to_string()
}

fn split_pair(line: &str) -> Option<(String, String)> {
    const LITERAL_SEPS: &[&str] = &["->", "→", "\t", "|", " – ", " — ", " - ", ":", "=", ";"];
    for sep in LITERAL_SEPS {
        if let Some((left, right)) = line.split_once(sep) {
            let l = unquote_cell(left);
            let r = unquote_cell(right.trim_start_matches('\t'));
            if !l.is_empty() && !r.is_empty() {
                return Some((l, r));
            }
        }
    }

    // Two or more spaces
    if let Some(idx) = line.find("  ") {
        let l = unquote_cell(&line[..idx]);
        let r = unquote_cell(&line[idx + 2..]);
        if !l.is_empty() && !r.is_empty() {
            return Some((l, r));
        }
    }

    // Fallback comma delimiter
    if let Some((left, right)) = line.split_once(',') {
        let l = unquote_cell(left);
        let r = unquote_cell(right);
        if !l.is_empty() && !r.is_empty() {
            return Some((l, r));
        }
    }

    None
}

fn strip_list_prefix(raw: &str) -> &str {
    let t = raw.trim();
    if let Some(rest) = t
        .strip_prefix("- ")
        .or_else(|| t.strip_prefix("* "))
        .or_else(|| t.strip_prefix("• "))
    {
        return rest.trim();
    }
    let bytes = t.as_bytes();
    let mut i = 0;
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        i += 1;
    }
    if i > 0 {
        let rest = &t[i..];
        if let Some(after) = rest
            .strip_prefix('.')
            .or_else(|| rest.strip_prefix(')'))
            .or_else(|| rest.strip_prefix('、'))
        {
            return after.trim();
        }
    }
    t
}

pub fn parse_vocabulary_text(text: &str, vietnamese_first: bool) -> ParsedVocabBatch {
    let mut entries = Vec::new();
    let mut invalid_lines = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for (idx, raw_line) in text.lines().enumerate() {
        let trimmed_raw = raw_line.trim();
        if trimmed_raw.is_empty() {
            continue;
        }
        let cleaned = strip_list_prefix(trimmed_raw)
            .trim_start_matches('|')
            .trim_end_matches('|')
            .trim();
        if cleaned.is_empty() {
            continue;
        }

        let Some((first, second)) = split_pair(cleaned) else {
            invalid_lines.push(InvalidVocabLine {
                line: idx + 1,
                text: trimmed_raw.to_string(),
            });
            continue;
        };

        if is_header_word(&first) && is_header_word(&second) {
            continue;
        }

        let (english, vietnamese) = if vietnamese_first {
            (second, first)
        } else {
            (first, second)
        };

        let dedup_key = format!(
            "{}\0{}",
            english.to_lowercase(),
            vietnamese.to_lowercase()
        );
        if seen.insert(dedup_key) {
            entries.push(VocabPair {
                english,
                vietnamese,
            });
        }
    }

    ParsedVocabBatch {
        entries,
        invalid_lines,
    }
}
