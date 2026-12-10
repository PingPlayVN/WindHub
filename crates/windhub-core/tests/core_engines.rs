use std::time::Instant;
use windhub_core::ascii::{render_ascii_art, AsciiRenderSettings};
use windhub_core::casio::{compile_casio_580_inj, compile_casio_580_var};
use windhub_core::fb_osint::analyze_facebook_input;
use windhub_core::search::{rank_commands, CommandItem};
use windhub_core::vocab::{get_accepted_answers, is_answer_correct, parse_vocabulary_text};

#[test]
fn ascii_braille_dither_and_edge_modes_render_and_benchmark() {
    let cols = 160;
    let rows = 80;

    // 1. Braille 320x320 pixels -> 160x80 cells (exact match with JS baseline workload!)
    let mut braille_pixels = vec![0_u8; (cols * 2) * (rows * 4) * 4];
    for i in (0..braille_pixels.len()).step_by(4) {
        braille_pixels[i] = ((i * 17) & 255) as u8;
        braille_pixels[i + 1] = ((i * 31) & 255) as u8;
        braille_pixels[i + 2] = ((i * 47) & 255) as u8;
        braille_pixels[i + 3] = 255;
    }

    let braille_cfg = AsciiRenderSettings {
        columns: cols,
        rows,
        mode: "braille".to_string(),
        contrast: 20.0,
        brightness: 5.0,
        sharpness: 30.0,
        blur: 10.0,
        ..Default::default()
    };

    let t0 = Instant::now();
    let mut last_out = None;
    for _ in 0..30 {
        last_out = Some(render_ascii_art(&braille_pixels, cols * 2, rows * 4, &braille_cfg).unwrap());
    }
    let braille_ms = t0.elapsed().as_secs_f64() * 1000.0 / 30.0;
    let out = last_out.unwrap();
    assert_eq!(out.columns, 160);
    assert_eq!(out.rows, 80);
    assert_eq!(out.text.lines().count(), 80);
    assert_eq!(out.colors.len(), 160 * 80 * 3);

    // 2. Floyd-Steinberg Dither 160x80
    let mut dither_pixels = vec![0_u8; cols * rows * 4];
    for i in (0..dither_pixels.len()).step_by(4) {
        dither_pixels[i] = ((i * 19) & 255) as u8;
        dither_pixels[i + 1] = ((i * 29) & 255) as u8;
        dither_pixels[i + 2] = ((i * 41) & 255) as u8;
        dither_pixels[i + 3] = 255;
    }
    let dither_cfg = AsciiRenderSettings {
        columns: cols,
        rows,
        mode: "dither".to_string(),
        dither_algorithm: "floyd-steinberg".to_string(),
        dither_strength: 80.0,
        contrast: 15.0,
        sharpness: 20.0,
        ..Default::default()
    };
    let td0 = Instant::now();
    for _ in 0..50 {
        let res = render_ascii_art(&dither_pixels, cols, rows, &dither_cfg).unwrap();
        assert_eq!(res.text.lines().count(), 80);
    }
    let dither_ms = td0.elapsed().as_secs_f64() * 1000.0 / 50.0;

    println!(
        "[RUST-BENCH] braille_320x320_avg_ms={:.3} (JS=47.773ms) | floyd_dither_160x80_avg_ms={:.3} (JS=10.539ms)",
        braille_ms, dither_ms
    );
}

#[test]
fn casio_580_compiler_handles_vietnamese_unicode_and_quickcpy() {
    let var_res = compile_casio_580_var("VIỆT NAM 2026");
    assert!(var_res.is_valid);
    assert_eq!(var_res.steps.len(), 9);
    assert_eq!(var_res.breakdown.len(), 17);
    assert!(var_res.breakdown.iter().any(|b| b.ch == "Ệ" && b.hex == "F4 1E" && b.is_multi_byte));

    let too_long = compile_casio_580_var("CHUỖI DÀI QUÁ MƯỜI BẢY KÝ TỰ CHO PHÉP");
    assert!(!too_long.is_valid);

    let inj4 = compile_casio_580_inj(&["DÒNG 1".to_string(), "DÒNG 2".to_string()]);
    assert!(inj4.is_valid);
    assert_eq!(inj4.address, "EA30");
    assert!(inj4.raw_terminal_output.contains("[menu] [3]"));

    let inj8 = compile_casio_580_inj(&[
        "1".into(),
        "2".into(),
        "3".into(),
        "4".into(),
        "5".into(),
    ]);
    assert_eq!(inj8.address, "E9E0");
}

#[test]
fn facebook_osint_analyzer_extracts_uid_username_and_post_formats() {
    let p1 = analyze_facebook_input("https://www.facebook.com/profile.php?id=1000888999777");
    assert!(p1.valid);
    assert_eq!(p1.entity_type, "Profile");
    assert_eq!(p1.uid.as_deref(), Some("1000888999777"));
    assert!(p1.profile_links.len() >= 4);

    let p2 = analyze_facebook_input("m.facebook.com/pingplayvn");
    assert!(p2.valid);
    assert_eq!(p2.entity_type, "Profile");
    assert_eq!(p2.username.as_deref(), Some("pingplayvn"));

    let p3 = analyze_facebook_input("https://www.facebook.com/permalink.php?story_fbid=555666&id=1000111");
    assert_eq!(p3.entity_type, "Post");
    assert_eq!(p3.post_id.as_deref(), Some("555666"));
    assert_eq!(p3.uid.as_deref(), Some("1000111"));

    let bad = analyze_facebook_input("https://example.com/user");
    assert!(!bad.valid);
    assert_eq!(bad.entity_type, "Not Facebook");
}

#[test]
fn vocabulary_parser_and_grader_benchmark_and_parenthesis_handling() {
    assert_eq!(
        get_accepted_answers("kiến trúc, cấu trúc (hệ thống, phần mềm); thiết kế"),
        vec!["kiến trúc", "cấu trúc (hệ thống, phần mềm)", "thiết kế"]
    );
    assert!(is_answer_correct("  Kiến   Trúc ", "kiến trúc; thiết kế"));

    let sample: String = (0..2500)
        .map(|i| format!("{}. architecture_{} -> kiến trúc hệ thống {}", i + 1, i, i))
        .collect::<Vec<_>>()
        .join("\n");

    let t0 = Instant::now();
    let mut count = 0;
    for _ in 0..25 {
        let parsed = parse_vocabulary_text(&sample, false);
        count = parsed.entries.len();
    }
    let vocab_ms = t0.elapsed().as_secs_f64() * 1000.0 / 25.0;
    assert_eq!(count, 2500);
    println!("[RUST-BENCH] vocab_parse_2500_lines_avg_ms={:.3} (JS=20.360ms)", vocab_ms);
}

#[test]
fn command_palette_vietnamese_fuzzy_search_ranks_diacritic_insensitively() {
    let items = vec![
        CommandItem {
            id: "locket".into(),
            title: "Locket Auto Streak".into(),
            subtitle: "Giữ chuỗi tự động Google Drive".into(),
            category: "Tiện ích".into(),
            action_path: "/extensions?open=locket-streak-auto".into(),
            keywords: "streak locket drive".into(),
        },
        CommandItem {
            id: "settings".into(),
            title: "Cài đặt hệ thống".into(),
            subtitle: "Giao diện sáng tối".into(),
            category: "Hệ thống".into(),
            action_path: "/settings".into(),
            keywords: "theme dark light".into(),
        },
    ];

    let hits = rank_commands(&items, "cai dat");
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].id, "settings");

    let hits2 = rank_commands(&items, "giu chuoi");
    assert_eq!(hits2[0].id, "locket");
}
