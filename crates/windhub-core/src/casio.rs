//! Casio fx-580VN X ClassWiz Basic Overflow (`A/B/C`) & `QuickCPY++` (`EA30`/`E9E0`) Compiler.
//! 100% parity with `src/modules/Tools/CasioSpell/utils/spell580.js` & `casio580AxesmcData.js`.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CasioStep {
    pub step: usize,
    pub title: String,
    pub desc: String,
    pub keys: String,
    #[serde(default)]
    pub display_templates: Vec<String>,
    #[serde(default)]
    pub ways_title: String,
    #[serde(default)]
    pub ways_to_input: Vec<String>,
    #[serde(default)]
    pub calc_repeat: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CasioCharBreakdown {
    pub ch: String,
    pub hex: String,
    pub is_multi_byte: bool,
    pub source: String,
    pub button: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CasioSpellResult {
    pub is_valid: bool,
    pub status: bool,
    pub method: String,
    pub address: String,
    pub error: String,
    pub raw_terminal_output: String,
    pub centered_text: String,
    pub str_display: String,
    pub variables_printed: Vec<String>,
    pub filled_outputs: Vec<String>,
    pub steps: Vec<CasioStep>,
    pub breakdown: Vec<CasioCharBreakdown>,
}

const CHARS_HEX_LIST: &[char] = &[
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'j', 'k', 'L', 'M', 'N', 'O', 'T', 'U', 'V', 'W', 'X', 'Y',
    'Z',
];

pub fn char_to_hex(ch: char) -> Option<&'static str> {
    Some(match ch {
        ' ' => "20",
        '/' => "2F",
        'A' => "41",
        'B' => "42",
        'C' => "43",
        'D' => "44",
        'E' => "45",
        'F' => "46",
        'G' => "47",
        'H' => "48",
        'I' => "49",
        'J' => "4A",
        'K' => "4B",
        'L' => "4C",
        'M' => "4D",
        'N' => "4E",
        'O' => "4F",
        'P' => "50",
        'Q' => "51",
        'R' => "52",
        'S' => "53",
        'T' => "54",
        'U' => "55",
        'V' => "56",
        'W' => "57",
        'X' => "58",
        'Y' => "59",
        'Z' => "5A",
        'a' => "61",
        'b' => "62",
        'c' => "63",
        'd' => "64",
        'e' => "65",
        'f' => "66",
        'g' => "67",
        'h' => "68",
        'i' => "69",
        'j' => "6A",
        'k' => "6B",
        'l' => "6C",
        'm' => "6D",
        'n' => "6E",
        'o' => "6F",
        'p' => "70",
        'q' => "71",
        'r' => "72",
        's' => "73",
        't' => "74",
        'u' => "75",
        'v' => "76",
        'w' => "77",
        'x' => "78",
        'y' => "79",
        'z' => "7A",
        '0' => "30",
        '1' => "31",
        '2' => "32",
        '3' => "33",
        '4' => "34",
        '5' => "35",
        '6' => "36",
        '7' => "37",
        '8' => "38",
        '9' => "39",
        'Ạ' => "F4 10",
        'Ắ' => "F4 11",
        'Ằ' => "F4 12",
        'Ặ' => "F4 13",
        'Ấ' => "F4 14",
        'Ầ' => "F4 15",
        'Ẩ' => "F4 16",
        'Ậ' => "F4 17",
        'Ẽ' => "F4 18",
        'Ẹ' => "F4 19",
        'Ế' => "F4 1A",
        'Ề' => "F4 1B",
        'Ể' => "F4 1C",
        'Ễ' => "F4 1D",
        'Ệ' => "F4 1E",
        'Ố' => "F4 1F",
        'Ồ' => "F4 20",
        'Ổ' => "F4 21",
        'Ỗ' => "F4 22",
        'Ộ' => "F4 23",
        'Ợ' => "F4 24",
        'Ớ' => "F4 25",
        'Ờ' => "F4 26",
        'Ở' => "F4 27",
        'Ị' => "F4 28",
        'Ỏ' => "F4 29",
        'Ọ' => "F4 2A",
        'Ỉ' => "F4 2B",
        'Ủ' => "F4 2C",
        'Ũ' => "F4 2D",
        'Ụ' => "F4 2E",
        'Ỳ' => "F4 2F",
        'Õ' => "F4 30",
        'ắ' => "F4 31",
        'ằ' => "F4 32",
        'ặ' => "F4 33",
        'ấ' => "F4 34",
        'ầ' => "F4 35",
        'ẩ' => "F4 36",
        'ậ' => "F4 37",
        'ẽ' => "F4 38",
        'ẹ' => "F4 39",
        'ế' => "F4 3A",
        'ề' => "F4 3B",
        'ể' => "F4 3C",
        'ễ' => "F4 3D",
        'ệ' => "F4 3E",
        'ố' => "F4 3F",
        'ồ' => "F4 40",
        'ổ' => "F4 41",
        'ỗ' => "F4 42",
        'Ỡ' => "F4 43",
        'Ơ' => "F4 44",
        'ộ' => "F4 45",
        'ờ' => "F4 46",
        'ở' => "F4 47",
        'ị' => "F4 48",
        'Ự' => "F4 49",
        'Ứ' => "F4 4A",
        'Ừ' => "F4 4B",
        'Ử' => "F4 4C",
        'ơ' => "F4 4D",
        'ớ' => "F4 4E",
        'Ư' => "F4 4F",
        'À' => "F4 50",
        'Á' => "F4 51",
        'Â' => "F4 52",
        'Ã' => "F4 53",
        'Ả' => "F4 54",
        'Ă' => "F4 55",
        'ẳ' => "F4 56",
        'ẵ' => "F4 57",
        'È' => "F4 58",
        'É' => "F4 59",
        'Ê' => "F4 5A",
        'Ẻ' => "F4 5B",
        'Ì' => "F4 5C",
        'Í' => "F4 5D",
        'Ĩ' => "F4 5E",
        'ỳ' => "F4 5F",
        'Đ' => "F4 60",
        'ứ' => "F4 61",
        'Ò' => "F4 62",
        'Ó' => "F4 63",
        'Ô' => "F4 64",
        'ạ' => "F4 65",
        'ỷ' => "F4 66",
        'ừ' => "F4 67",
        'ử' => "F4 68",
        'Ù' => "F4 69",
        'Ú' => "F4 6A",
        'ỹ' => "F4 6B",
        'ỵ' => "F4 6C",
        'Ý' => "F4 6D",
        'ỡ' => "F4 6E",
        'ư' => "F4 6F",
        'à' => "F4 70",
        'á' => "F4 71",
        'â' => "F4 72",
        'ã' => "F4 73",
        'ả' => "F4 74",
        'ă' => "F4 75",
        'ữ' => "F4 76",
        'ẫ' => "F4 77",
        'è' => "F4 78",
        'é' => "F4 79",
        'ê' => "F4 7A",
        'ẻ' => "F4 7B",
        'ì' => "F4 7C",
        'í' => "F4 7D",
        'ĩ' => "F4 7E",
        'ỉ' => "F4 7F",
        'đ' => "F4 80",
        'ự' => "F4 81",
        'ò' => "F4 82",
        'ó' => "F4 83",
        'ô' => "F4 84",
        'õ' => "F4 85",
        'ỏ' => "F4 86",
        'ọ' => "F4 87",
        'ụ' => "F4 88",
        'ù' => "F4 89",
        'ú' => "F4 8A",
        'ũ' => "F4 8B",
        'ủ' => "F4 8C",
        'ý' => "F4 8D",
        'ợ' => "F4 8E",
        'Ữ' => "F4 8F",
        'Ẳ' => "F4 90",
        'Ẵ' => "F4 91",
        'Ẫ' => "F4 92",
        'Ỷ' => "F4 93",
        'Ỹ' => "F4 94",
        'Ỵ' => "F4 95",
        '!' => "21",
        '"' => "22",
        '#' => "23",
        '×' => "24",
        '%' => "25",
        '÷' => "26",
        '\'' => "27",
        '(' => "28",
        ')' => "29",
        '·' => "2A",
        '+' => "2B",
        ',' => "2C",
        '—' => "2D",
        '.' => "2E",
        ':' => "3A",
        ';' => "3B",
        '<' => "3C",
        '=' => "3D",
        '>' => "3E",
        '?' => "3F",
        '@' => "40",
        '[' => "5B",
        '▫' => "5C",
        ']' => "5D",
        '^' => "5E",
        '_' => "5F",
        '-' => "60",
        '{' => "7B",
        '}' => "7D",
        '~' => "7E",
        '⊢' => "7F",
        '∞' => "84",
        '°' => "85",
        '∠' => "88",
        '→' => "8D",
        '∏' => "8E",
        '⇒' => "8F",
        '≤' => "94",
        '≠' => "95",
        '≥' => "96",
        '▮' => "CC",
        '▯' => "CD",
        _ => return None,
    })
}

pub fn char_to_button(ch: char) -> Option<&'static str> {
    Some(match ch {
        ' ' => "[shift] [8] [3] [4]",
        'A' => "[Ans]",
        'B' => "[alpha] [(-)]",
        'C' => "[alpha] [□ '  \"]",
        'D' => "[alpha] [x⁻¹]",
        'E' => "[alpha] [sin]",
        'F' => "[alpha] [cos]",
        'G' => "[alpha] [tan]",
        'H' => "[x]",
        'I' => "[alpha] [)]",
        'J' => "[alpha] [Ans]",
        'K' => "[alpha] [S<=>D]",
        'P' => "[shift] [x]",
        'Q' => "[∫]",
        'R' => "[shift] [∫]",
        'S' => "[alpha] [x]",
        'h' => "[shift] [(]",
        'i' => "[shift] [0]",
        'l' => "[OPTN] [1] [1]",
        'm' => "[OPTN] [1] [2]",
        'n' => "[OPTN] [1] [3]",
        'o' => "[OPTN] [1] [4]",
        'p' => "[OPTN] [1] [5]",
        'q' => "[OPTN] [1] [6]",
        'r' => "[shift] [ln]",
        's' => "[shift] [log▪□]",
        't' => "[√]",
        'u' => "[ln]",
        'v' => "[shift] [√]",
        'w' => "[sin]",
        'x' => "[cos]",
        'y' => "[tan]",
        'z' => "[shift] [sin]",
        '0' => "[0]",
        '1' => "[1]",
        '2' => "[2]",
        '3' => "[3]",
        '4' => "[4]",
        '5' => "[5]",
        '6' => "[6]",
        '7' => "[7]",
        '8' => "[8]",
        '9' => "[9]",
        '!' => "[alpha] [×10ˣ]",
        '"' => "[shift] [×10ˣ]",
        '#' => "[alpha] [∫]",
        _ => return None,
    })
}

fn take_char_keys(ch: char) -> &'static str {
    match ch {
        'A' => "[shift] [7] [3] [7]",
        'B' => "[shift] [7] [3] [8]",
        'C' => "[shift] [7] [3] [9]",
        'D' => "[shift] [7] [3] [(-)]",
        'E' => "[shift] [7] [3] [□ ' \"]",
        'F' => "[shift] [7] [3] [x⁻¹]",
        _ => "",
    }
}

pub fn center_text_17(line: &str) -> (Vec<char>, usize, usize, String) {
    let chars: Vec<char> = line.chars().take(17).collect();
    let spaces = 17_usize.saturating_sub(chars.len());
    let (space_l, space_r) = if spaces % 2 == 0 {
        (spaces / 2, spaces / 2)
    } else {
        (spaces.div_ceil(2), spaces / 2)
    };

    let mut ds_chu = Vec::with_capacity(17);
    ds_chu.extend(std::iter::repeat_n(' ', space_l));
    ds_chu.extend_from_slice(&chars);
    ds_chu.extend(std::iter::repeat_n(' ', space_r));

    let body_escaped: String = chars.iter().map(|&c| if c == ' ' { '\\' } else { c }).collect();
    let str_display = format!(
        "{}{}{}",
        "\\".repeat(space_l),
        body_escaped,
        "\\".repeat(space_r)
    );
    (ds_chu, space_l, space_r, str_display)
}

fn fill_580(hex_list_input: &[String]) -> (Vec<String>, usize, bool) {
    let slots_a = ["1.0000", "__", "__", "_!", "!_", "__", "×10", "!!"];
    let slots_b = ["1.", "__", "__", "__", "_!", "!_", "__", "×10", "!!"];
    let slots_c = ["1.", "__", "__", "__", "_!", "!_", "__", "×10", "!!"];

    let mut flattened = Vec::new();
    for item in hex_list_input {
        let clean = if item.len() == 5 {
            item.replace(' ', "")
        } else {
            item.clone()
        };
        let bytes: Vec<char> = clean.chars().collect();
        let mut p = 0;
        while p + 1 < bytes.len() {
            flattened.push(format!("{}{}", bytes[p], bytes[p + 1]));
            p += 2;
        }
    }

    let mut status = flattened.len() <= 20;
    let mut pos = 0_usize;
    let mut pos1 = 0_usize;
    let mut id = 0_usize;
    let mut filled = vec!["x:".to_string()];

    for _ in 0..100 {
        let slot_opt = match id {
            0 => slots_a.get(pos1).copied(),
            1 => slots_b.get(pos1).copied(),
            2 => slots_c.get(pos1).copied(),
            _ => None,
        };
        let Some(slot) = slot_opt else {
            break;
        };

        if slot == "1.0000" || slot == "1." {
            match id {
                0 => filled.push("A = ".to_string()),
                1 => filled.push("B = ".to_string()),
                2 => filled.push("C = ".to_string()),
                _ => {}
            }
            filled.push(slot.to_string());
            pos1 += 1;
            continue;
        }

        if slot == "×10" {
            filled.push(slot.to_string());
            pos1 += 1;
        } else {
            let byte = flattened.get(pos).cloned().unwrap_or_default();
            let b0 = byte.chars().next().unwrap_or('0');
            let b1 = byte.chars().nth(1).unwrap_or('0');
            match slot {
                "__" => {
                    filled.push(byte);
                    pos += 1;
                    pos1 += 1;
                }
                "_!" => {
                    if b1.is_ascii_alphabetic() {
                        filled.push("20".to_string());
                    } else {
                        filled.push(byte);
                        pos += 1;
                    }
                    pos1 += 1;
                }
                "!_" => {
                    if b0.is_ascii_alphabetic() {
                        filled.push("20".to_string());
                    } else {
                        filled.push(byte);
                        pos += 1;
                    }
                    pos1 += 1;
                }
                "!!" => {
                    if !byte.is_empty() && byte.chars().all(|c| c.is_ascii_digit()) {
                        filled.push(byte);
                        filled.push("\n".to_string());
                        pos += 1;
                    } else if b0.is_ascii_alphabetic() || b1.is_ascii_alphabetic() {
                        if pos > 0 && flattened.get(pos - 1).map(String::as_str) == Some("F4") {
                            if let Some(last_f4) = filled.iter().rposition(|x| x == "F4") {
                                filled[last_f4] = "20".to_string();
                            }
                            pos -= 1;
                        }
                        filled.push("20".to_string());
                        filled.push("\n".to_string());
                    }
                    pos1 = 0;
                    id += 1;
                }
                _ => {}
            }
        }

        if pos >= flattened.len() {
            break;
        }
    }

    if filled.len().saturating_sub(6) > 20 {
        status = false;
    }

    (filled, id, status)
}

pub fn compile_casio_580_var(input_text: &str) -> CasioSpellResult {
    let line = input_text.trim();
    let char_len = line.chars().count();
    if char_len == 0 || char_len > 17 {
        let msg = if char_len == 0 {
            "Vui lòng nhập chuỗi từ 1 đến 17 ký tự."
        } else {
            "Câu không hợp lệ. Chế độ Basic Overflow chỉ hỗ trợ tối đa 17 ký tự!"
        };
        return CasioSpellResult {
            is_valid: false,
            status: false,
            method: "var".to_string(),
            address: "BASIC".to_string(),
            error: msg.to_string(),
            raw_terminal_output: msg.to_string(),
            centered_text: String::new(),
            str_display: String::new(),
            variables_printed: Vec::new(),
            filled_outputs: Vec::new(),
            steps: Vec::new(),
            breakdown: Vec::new(),
        };
    }

    let (ds_chu, _, _, str_display) = center_text_17(line);
    let needed_chars: String = line
        .chars()
        .map(|c| if c == ' ' { "Space".to_string() } else { c.to_string() })
        .collect::<Vec<_>>()
        .join(" ");

    let mut chars_by_hex: Vec<char> = Vec::new();
    let mut chars_by_key: Vec<char> = Vec::new();

    for &ch in &ds_chu {
        if CHARS_HEX_LIST.contains(&ch) {
            if !chars_by_hex.contains(&ch) {
                chars_by_hex.push(ch);
            }
        } else if ch.is_ascii_alphabetic() || ch == '!' || ch.is_ascii_digit() {
            chars_by_key.push(ch);
        } else if ch != ' ' && !chars_by_hex.contains(&ch) {
            chars_by_hex.push(ch);
        }
    }

    let mut hex_list_ordered: Vec<String> = Vec::new();
    for &ch in &ds_chu {
        if chars_by_hex.contains(&ch) {
            if let Some(hx) = char_to_hex(ch) {
                hex_list_ordered.push(hx.to_string());
            }
        }
    }

    let mut hex_chars: Vec<char> = Vec::new();
    for hx in &hex_list_ordered {
        for c in hx.chars() {
            if matches!(c, 'A'..='F') {
                hex_chars.push(c);
            }
        }
    }
    hex_chars.push('C');
    hex_list_ordered.push("3C".to_string());
    hex_list_ordered.push("23".to_string());

    let (filled, id, status) = fill_580(&hex_list_ordered);

    let mut var_order: Vec<String> = Vec::new();
    let mut var_items: Vec<Vec<String>> = Vec::new();
    let mut cur_idx: Option<usize> = None;

    for item in &filled {
        if item == "A = " || item == "B = " || item == "C = " {
            let name = item.trim().trim_end_matches(" =").to_string();
            var_order.push(name);
            var_items.push(Vec::new());
            cur_idx = Some(var_items.len() - 1);
        } else if item == "\n" {
            cur_idx = None;
        } else if item != "x:" {
            if let Some(i) = cur_idx {
                var_items[i].push(item.clone());
            }
        }
    }

    let mut display_templates = Vec::new();
    let mut ways_to_input = Vec::new();
    for (idx, v) in var_order.iter().enumerate() {
        let is_last = idx + 1 == var_order.len();
        let vals = &var_items[idx];
        display_templates.push(format!(
            "{} = {}{}",
            v,
            vals.join(" "),
            if is_last { "" } else { ":" }
        ));

        let var_btn = match v.as_str() {
            "A" => "[alpha] [(-)]",
            "B" => "[alpha] [□ ' \"]",
            _ => "[alpha] [x⁻¹]",
        };
        let mut tokens = vec![var_btn.to_string(), "[alpha] [CALC]".to_string()];
        for b in vals {
            if b == "1.0000" {
                tokens.push("[1] [.] [0] [0] [0] [0]".to_string());
            } else if b == "1." {
                tokens.push("[1] [.]".to_string());
            } else if b == "×10" {
                tokens.push("[×10]".to_string());
            } else {
                for ch in b.chars() {
                    if ch.is_ascii_digit() {
                        tokens.push(format!("[{}]", ch));
                    } else if matches!(ch, 'A'..='F') {
                        tokens.push("[>]".to_string());
                    } else if ch == '.' {
                        tokens.push("[.]".to_string());
                    }
                }
            }
        }
        if !is_last {
            tokens.push("[alpha] [∫]".to_string());
        }
        ways_to_input.push(format!("• {}", tokens.join(" ")));
    }

    let step4_take: String = hex_chars
        .iter()
        .map(|&c| take_char_keys(c))
        .collect::<Vec<_>>()
        .join(" ");
    let step4_keys = format!(
        "{}\n([<] [9] [DEL])×{} [DEL]×10 [alpha] [∫]",
        step4_take,
        hex_chars.len()
    );
    let step5_keys = "[x] [alpha] [CALC] [shift] [x] [x] [shift] [)] [9] [shift] [)] [9] [CALC] [=] [<] [shift] [.] [shift] [.] [<] [<] [DEL] [∨] [shift] [8] [∨] [2] [6] [<] [<] [>] [9] [DEL] [<] [)] [+] [100 số bất kì]\n[CALC] [=]".to_string();

    let step6_ext: String = (0..var_order.len())
        .map(|i| match i {
            0 => "[shift] [7] [4] [8]",
            1 => "[shift] [7] [4] [9]",
            _ => "[shift] [7] [1] [4]",
        })
        .collect::<Vec<_>>()
        .join(" ");
    let step6_keys = format!(
        "[x] [alpha] [CALC] [shift] [x] [x] [shift] [)] [9] [shift] [)] [9] [CALC] [=] [<] [shift] [.] {}\n([<] [9] [DEL])×{}",
        step6_ext,
        var_order.len()
    );

    let at_display_templates: Vec<String> = var_order
        .iter()
        .enumerate()
        .map(|(idx, v)| {
            format!(
                "@={}{}",
                v,
                if idx + 1 == var_order.len() { "" } else { ":" }
            )
        })
        .collect();

    let mut step6_how = "[DEL]×10 [<] [1] [2] [3] [4] [5] [6] [7] [8] [9] [>] [alpha] [∫]".to_string();
    for (i, v) in var_order.iter().enumerate() {
        let btn = match v.as_str() {
            "A" => "[alpha] [(-)]",
            "B" => "[alpha] [□ ' \"]",
            _ => "[alpha] [x⁻¹]",
        };
        if i == 0 {
            step6_how.push_str(&format!(" [>] [alpha] [CALC] {}", btn));
        } else {
            step6_how.push_str(&format!(" [alpha] [∫] [>] [alpha] [CALC] {}", btn));
        }
    }

    let list_lo_rev: Vec<&String> = filled
        .iter()
        .filter(|x| !matches!(x.as_str(), "A = " | "B = " | "C = " | "x:" | "\n"))
        .rev()
        .collect();
    let mut count_del = 0_usize;
    let mut step7_tokens = Vec::new();
    for item in list_lo_rev {
        if item == "20" {
            step7_tokens.push(if count_del == 0 {
                "[DEL]".to_string()
            } else {
                format!("[<]x{} [DEL]", count_del)
            });
            count_del = 0;
        } else if item == "1." {
            step7_tokens.push(if count_del == 0 {
                "[DEL]x2".to_string()
            } else {
                format!("[<]x{} [DEL]x2", count_del)
            });
            count_del = 0;
        } else if item == "1.0000" {
            if count_del != 0 {
                step7_tokens.push(format!("[<]x{}", count_del));
            }
            count_del = 0;
        } else if item != "×10" && item != "F4" {
            count_del += 1;
        }
    }
    step7_tokens.push("[<]x5".to_string());
    let step7_keys = step7_tokens.join(" ");

    let mut b_count = 0_usize;
    let mut step8_tokens = Vec::new();
    for &ch in &ds_chu {
        if ch == ' ' {
            step8_tokens.push("[shift] [8] [3] [4]".to_string());
            b_count += 1;
        } else if !ch.is_ascii_alphabetic() {
            if chars_by_key.contains(&ch) {
                if let Some(btn) = char_to_button(ch) {
                    step8_tokens.push(btn.to_string());
                } else {
                    step8_tokens.push("[>]".to_string());
                    b_count += 1;
                }
            } else {
                step8_tokens.push("[>]".to_string());
                b_count += 1;
            }
        } else if CHARS_HEX_LIST.contains(&ch) {
            step8_tokens.push("[>]".to_string());
        } else if let Some(btn) = char_to_button(ch) {
            step8_tokens.push(btn.to_string());
        }
    }
    let rem_nums = 17_usize.saturating_sub(b_count);
    let step8_keys = format!(
        "{}\n[{} số bất kì] [shift] [(] [>] [2] [x]",
        step8_tokens.join(" "),
        rem_nums
    );

    let hex_summary = chars_by_hex
        .iter()
        .map(|&c| format!("{} = {}", c, char_to_hex(c).unwrap_or("20")))
        .collect::<Vec<_>>()
        .join(" · ");

    let mut raw = format!(
        "Kí tự cần: {}\nKí tự lấy qua Biến: {}\nhex: {}\n\nHiển thị: {}\n\n",
        needed_chars,
        chars_by_hex
            .iter()
            .map(|c| c.to_string())
            .collect::<Vec<_>>()
            .join(" "),
        hex_summary,
        str_display
    );
    raw.push_str("BƯỚC 1 · Reset máy: [shift] [9] [3] [=] [=]\n");
    raw.push_str("BƯỚC 2 · LineI/O: [shift] [menu] [1] [3]\n");
    raw.push_str(&format!(
        "BƯỚC 4 · Biến:\n{}\nRồi bấm: [CALC] ([=])×{} lần\n",
        display_templates.join("\n"),
        id + 2
    ));
    raw.push_str(&format!("BƯỚC 7 · Xóa Byte thừa:\n{}\n", step7_keys));
    raw.push_str(&format!("BƯỚC 8 · Gán kí tự:\n{}\n", step8_keys));
    raw.push_str("BƯỚC CUỐI: [CALC] [=]");

    let mut disp4 = vec!["x:".to_string()];
    disp4.extend(display_templates.clone());
    let mut disp6 = vec!["123456789x:".to_string()];
    disp6.extend(at_display_templates);

    let steps = vec![
        CasioStep {
            step: 1,
            title: "BƯỚC 1 · Reset máy".to_string(),
            desc: "Khôi phục cài đặt gốc máy tính Casio fx-580VN X".to_string(),
            keys: "[shift] [9] [3] [=] [=]".to_string(),
            display_templates: vec![],
            ways_title: String::new(),
            ways_to_input: vec![],
            calc_repeat: String::new(),
        },
        CasioStep {
            step: 2,
            title: "BƯỚC 2 · Vào LineI/O".to_string(),
            desc: "Chuyển sang chế độ nhập một dòng (LineIO)".to_string(),
            keys: "[shift] [menu] [1] [3]".to_string(),
            display_templates: vec![],
            ways_title: String::new(),
            ways_to_input: vec![],
            calc_repeat: String::new(),
        },
        CasioStep {
            step: 3,
            title: "BƯỚC 3 · Basic Overflow".to_string(),
            desc: "Tạo tràn bộ nhớ mở cổng ghi đè RAM máy tính".to_string(),
            keys: "[x] [alpha] [CALC] [shift] [x] [x] [shift] [)] [9] [shift] [)] [9] [9] [9] [CALC] [=] [AC] [<] [DEL] [DEL] [CALC] [=] [<] [shift] [.]".to_string(),
            display_templates: vec![],
            ways_title: String::new(),
            ways_to_input: vec![],
            calc_repeat: String::new(),
        },
        CasioStep {
            step: 4,
            title: "BƯỚC 4 · Lấy kí tự Hex & Gán biến".to_string(),
            desc: format!("Lấy {} ký tự Hex và gán vào biến {}", hex_chars.len(), var_order.join(", ")),
            keys: step4_keys,
            display_templates: disp4,
            ways_title: "Cách nhập từng biến:".to_string(),
            ways_to_input,
            calc_repeat: format!("[CALC] ([=])×{} lần", id + 2),
        },
        CasioStep {
            step: 5,
            title: "BƯỚC 5 · Vào mode 100an".to_string(),
            desc: "Trích xuất ký tự điều khiển an và tạo vùng đệm 100 số".to_string(),
            keys: step5_keys,
            display_templates: vec![],
            ways_title: String::new(),
            ways_to_input: vec![],
            calc_repeat: String::new(),
        },
        CasioStep {
            step: 6,
            title: format!("BƯỚC 6 · Lấy \"{}\"", "@".repeat(var_order.len())),
            desc: format!("Trích xuất ký tự '@' cho {} biến", var_order.len()),
            keys: step6_keys,
            display_templates: disp6,
            ways_title: "Cách làm:".to_string(),
            ways_to_input: vec![step6_how, format!("[CALC] ([=])×{} [∧]", id + 2)],
            calc_repeat: String::new(),
        },
        CasioStep {
            step: 7,
            title: "BƯỚC 7 · Xóa Byte thừa".to_string(),
            desc: "Di chuyển con trỏ và xóa các byte đệm".to_string(),
            keys: step7_keys,
            display_templates: vec![],
            ways_title: String::new(),
            ways_to_input: vec![],
            calc_repeat: String::new(),
        },
        CasioStep {
            step: 8,
            title: "BƯỚC 8 · Gán kí tự & hoàn thiện Hackstring".to_string(),
            desc: format!("Gõ chuỗi hiển thị căn giữa: \"{}\"", str_display),
            keys: step8_keys,
            display_templates: vec![],
            ways_title: String::new(),
            ways_to_input: vec![],
            calc_repeat: String::new(),
        },
        CasioStep {
            step: 9,
            title: "BƯỚC CUỐI · Kích hoạt hiển thị".to_string(),
            desc: "Bấm CALC rồi = để xuất chuỗi chữ lên màn hình Casio".to_string(),
            keys: "[CALC] [=]".to_string(),
            display_templates: vec![],
            ways_title: String::new(),
            ways_to_input: vec![],
            calc_repeat: String::new(),
        },
    ];

    let breakdown = ds_chu
        .iter()
        .map(|&ch| {
            let is_hex = chars_by_hex.contains(&ch);
            let hx = char_to_hex(ch).unwrap_or("20").to_string();
            let btn = if ch == ' ' {
                "[shift] [8] [3] [4]".to_string()
            } else if !is_hex {
                char_to_button(ch).unwrap_or("[>]").to_string()
            } else {
                "[>]".to_string()
            };
            CasioCharBreakdown {
                ch: ch.to_string(),
                is_multi_byte: hx.contains(' ') || hx.starts_with("F4"),
                hex: hx,
                source: if is_hex {
                    "Biến Hex".to_string()
                } else {
                    "Phím bấm".to_string()
                },
                button: btn,
            }
        })
        .collect();

    CasioSpellResult {
        is_valid: true,
        status,
        method: "var".to_string(),
        address: "BASIC".to_string(),
        error: String::new(),
        raw_terminal_output: raw,
        centered_text: line.to_string(),
        str_display,
        variables_printed: var_order,
        filled_outputs: display_templates,
        steps,
        breakdown,
    }
}

pub fn compile_casio_580_inj(lines_input: &[String]) -> CasioSpellResult {
    let lines: Vec<String> = lines_input.iter().take(8).cloned().collect();
    let num_lines = lines.len().max(1);

    if num_lines <= 4 {
        let mut raw = String::from("Inject các đoạn code sau vào EA30 (Vào bằng QuickCPY++)\n\n");
        for idx in 0..num_lines {
            let text = lines.get(idx).map(String::as_str).unwrap_or("");
            let (ds_chu, _, _, _) = center_text_17(text);
            let mut hex_list = Vec::with_capacity(32);
            for ch in ds_chu {
                if let Some(hx) = char_to_hex(ch) {
                    for part in hx.split_whitespace() {
                        hex_list.push(part.to_string());
                    }
                } else {
                    hex_list.push("20".to_string());
                }
            }
            while hex_list.len() < 32 {
                hex_list.push("20".to_string());
            }
            hex_list.truncate(32);
            let row1 = hex_list[0..16].join(" ");
            let row2 = hex_list[16..32].join(" ");
            raw.push_str(&format!("{}\n{}\n[menu] [3]\n\n", row1, row2));
        }
        let empty_row = vec!["20"; 16].join(" ");
        for _ in 0..(4 - num_lines) {
            raw.push_str(&format!("{}\n{}\n[menu] [3]\n\n", empty_row, empty_row));
        }
        raw.push_str("5A 32 30 30 08 01 30 EA 30 30 30 30 CC 3D 32 30\n");
        raw.push_str("12 9D 30 30 08 09 CC 3D 32 30 12 9D 30 30 08 11\n");
        raw.push_str("CC 3D 32 30 12 9D 30 30 08 19 CC 3D 32 30 7E 94\n");
        raw.push_str("30 30 DE 3D 32 30 00 00 00 00 00 00 00 00 00 00\n");
        raw.push_str("[Menu] [3]\n");

        return CasioSpellResult {
            is_valid: true,
            status: true,
            method: "inj_4".to_string(),
            address: "EA30".to_string(),
            error: String::new(),
            raw_terminal_output: raw,
            centered_text: lines.join(" | "),
            str_display: lines.join(" | "),
            variables_printed: vec![],
            filled_outputs: vec![],
            steps: vec![
                CasioStep {
                    step: 1,
                    title: "Vào QuickCPY++ tại địa chỉ EA30".to_string(),
                    desc: "Mở bảng nạp dữ liệu tại offset EA30 (tối đa 4 dòng).".to_string(),
                    keys: "[OPTN] [QuickCPY++] [EA30]".to_string(),
                    display_templates: vec![],
                    ways_title: String::new(),
                    ways_to_input: vec![],
                    calc_repeat: String::new(),
                },
                CasioStep {
                    step: 2,
                    title: "Nạp từng block 32 bytes".to_string(),
                    desc: "Nhập chính xác các dòng hex 16 bytes và kết thúc mỗi block bằng [MENU] [3].".to_string(),
                    keys: "[MENU] [3]".to_string(),
                    display_templates: vec![],
                    ways_title: String::new(),
                    ways_to_input: vec![],
                    calc_repeat: String::new(),
                },
            ],
            breakdown: vec![],
        };
    }

    let mut raw = String::from("Inject các đoạn code sau vào E9E0 (Vào bằng QuickCPY++)\n\n");
    let mut all_hex = Vec::with_capacity(256);
    for idx in 0..num_lines {
        let text = lines.get(idx).map(String::as_str).unwrap_or("");
        let (ds_chu, _, _, _) = center_text_17(text);
        let mut hex_list = Vec::with_capacity(32);
        for ch in ds_chu {
            if let Some(hx) = char_to_hex(ch) {
                for part in hx.split_whitespace() {
                    hex_list.push(part.to_string());
                }
            } else {
                hex_list.push("20".to_string());
            }
        }
        while hex_list.len() < 32 {
            hex_list.push("20".to_string());
        }
        all_hex.extend_from_slice(&hex_list[0..32]);
    }
    for _ in 0..(8 - num_lines) {
        all_hex.extend(std::iter::repeat_n("20".to_string(), 32));
    }

    let mut i = 0;
    while i < all_hex.len() {
        let end = (i + 96).min(all_hex.len());
        let mut group = all_hex[i..end].to_vec();
        while group.len() < 96 {
            group.push("00".to_string());
        }
        for chunk in group.chunks(16) {
            raw.push_str(&chunk.join(" "));
            raw.push('\n');
        }
        raw.push_str("[menu] [3]\n");
        i += 96;
    }
    raw.push_str("DA 7B 31 30 08 01 30 EA 30 30 30 30 CC 3D 32 30\n");
    raw.push_str("12 9D 30 30 08 09 CC 3D 32 30 12 9D 30 30 08 11\n");
    raw.push_str("CC 3D 32 30 12 9D 30 30 08 19 CC 3D 32 30 12 9D\n");
    raw.push_str("30 30 08 21 CC 3D 32 30 12 9D 30 30 08 29 CC 3D\n");
    raw.push_str("32 30 12 9D 30 30 08 31 CC 3D 32 30 12 9D 30 30\n");
    raw.push_str("08 39 CC 3D 32 30 7E 94 30 30 DE 3D 32 30 00 00\n");
    raw.push_str("[Menu] [3]\n");

    CasioSpellResult {
        is_valid: true,
        status: true,
        method: "inj_8".to_string(),
        address: "E9E0".to_string(),
        error: String::new(),
        raw_terminal_output: raw,
        centered_text: lines.join(" | "),
        str_display: lines.join(" | "),
        variables_printed: vec![],
        filled_outputs: vec![],
        steps: vec![
            CasioStep {
                step: 1,
                title: "Vào QuickCPY++ tại địa chỉ E9E0".to_string(),
                desc: "Mở bảng nạp dữ liệu tại offset E9E0 cho chế độ 8 dòng.".to_string(),
                keys: "[OPTN] [QuickCPY++] [E9E0]".to_string(),
                display_templates: vec![],
                ways_title: String::new(),
                ways_to_input: vec![],
                calc_repeat: String::new(),
            },
            CasioStep {
                step: 2,
                title: "Nạp các khối 96 bytes".to_string(),
                desc: "Nhập từng nhóm 6 dòng x 16 bytes và kết thúc bằng [MENU] [3].".to_string(),
                keys: "[MENU] [3]".to_string(),
                display_templates: vec![],
                ways_title: String::new(),
                ways_to_input: vec![],
                calc_repeat: String::new(),
            },
        ],
        breakdown: vec![],
    }
}
