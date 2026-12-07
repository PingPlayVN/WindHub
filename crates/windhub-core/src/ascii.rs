//! High-performance zero-subarray Image -> ASCII / Braille / Block / Edge / Dither engine.
//! Replaces `src/modules/Tools/ImageArtStudio/renderArt.js` with flat contiguous memory buffers.

use serde::{Deserialize, Serialize};

pub const RAMP_CLASSIC: &str = "@%#*+=-:. ";
pub const RAMP_DENSE: &str =
    "$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}[]?-_+~<>i!lI;:,^`.";
pub const RAMP_UNICODE: &str = "█▓▒░●· ";
pub const RAMP_EDGE: &str = "@#*+=-:. ";
pub const RAMP_BLOCK: &str = "█▓▒░ ";

const BRAILLE_BITS: [[u8; 4]; 2] = [[1, 2, 4, 64], [8, 16, 32, 128]];

const BAYER_4: [[f32; 4]; 4] = [
    [0.0, 8.0, 2.0, 10.0],
    [12.0, 4.0, 14.0, 6.0],
    [3.0, 11.0, 1.0, 9.0],
    [15.0, 7.0, 13.0, 5.0],
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AsciiRenderSettings {
    pub columns: usize,
    pub rows: usize,
    pub mode: String,
    pub block_style: String,
    pub characters: String,
    pub block_characters: String,
    pub saturation: f32,
    pub brightness: f32,
    pub exposure: f32,
    pub contrast: f32,
    pub gamma: f32,
    pub invert: bool,
    pub threshold_enabled: bool,
    pub threshold: f32,
    pub blur: f32,
    pub sharpness: f32,
    pub dither_algorithm: String,
    pub dither_strength: f32,
    pub edge_threshold: f32,
    pub edge_strength: f32,
    pub braille_threshold: f32,
    pub block_threshold: f32,
}

impl Default for AsciiRenderSettings {
    fn default() -> Self {
        Self {
            columns: 80,
            rows: 40,
            mode: "classic".to_string(),
            block_style: "solid".to_string(),
            characters: String::new(),
            block_characters: String::new(),
            saturation: 100.0,
            brightness: 0.0,
            exposure: 0.0,
            contrast: 0.0,
            gamma: 1.0,
            invert: false,
            threshold_enabled: false,
            threshold: 128.0,
            blur: 0.0,
            sharpness: 0.0,
            dither_algorithm: "floyd-steinberg".to_string(),
            dither_strength: 75.0,
            edge_threshold: 24.0,
            edge_strength: 1.5,
            braille_threshold: 128.0,
            block_threshold: 128.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AsciiRenderOutput {
    pub text: String,
    pub columns: usize,
    pub rows: usize,
    pub colors: Vec<u8>,
}

#[inline]
fn clamp_f32(v: f32, min: f32, max: f32) -> f32 {
    v.max(min).min(max)
}

#[inline]
fn luminance(r: f32, g: f32, b: f32) -> f32 {
    r * 0.2126 + g * 0.7152 + b * 0.0722
}

fn resolve_charset(settings: &AsciiRenderSettings) -> Vec<char> {
    let custom = settings.characters.as_str();
    let src = match settings.mode.as_str() {
        "block" => {
            if settings.block_characters.is_empty() {
                RAMP_BLOCK
            } else {
                settings.block_characters.as_str()
            }
        }
        "dense" => {
            if custom.is_empty() {
                RAMP_DENSE
            } else {
                custom
            }
        }
        "unicode" => {
            if custom.is_empty() {
                RAMP_UNICODE
            } else {
                custom
            }
        }
        "custom" => {
            if custom.is_empty() {
                "WIND"
            } else {
                custom
            }
        }
        "edge" => {
            if custom.is_empty() {
                RAMP_EDGE
            } else {
                custom
            }
        }
        _ => {
            if custom.is_empty() {
                RAMP_CLASSIC
            } else {
                custom
            }
        }
    };
    let chars: Vec<char> = src.chars().collect();
    if chars.is_empty() {
        vec!['@', ' ']
    } else {
        chars
    }
}

fn apply_soft_focus(values: &[f32], width: usize, height: usize, blur_pct: f32, sharp_pct: f32) -> Vec<f32> {
    let blur = clamp_f32(blur_pct, 0.0, 100.0) / 100.0;
    let sharp = clamp_f32(sharp_pct, 0.0, 100.0) / 100.0;
    if blur == 0.0 && sharp == 0.0 {
        return values.to_vec();
    }
    let mut out = vec![0.0_f32; values.len()];
    let w_i = width as isize;
    let h_i = height as isize;

    for y in 0..h_i {
        for x in 0..w_i {
            let mut total = 0.0_f32;
            for oy in -1..=1 {
                let sy = (y + oy).clamp(0, h_i - 1) as usize;
                let row_off = sy * width;
                for ox in -1..=1 {
                    let sx = (x + ox).clamp(0, w_i - 1) as usize;
                    total += values[row_off + sx];
                }
            }
            let idx = (y as usize) * width + (x as usize);
            let avg = total / 9.0;
            let cur = values[idx];
            out[idx] = clamp_f32(cur + (avg - cur) * blur + (cur - avg) * sharp, 0.0, 255.0);
        }
    }
    out
}

fn apply_dither(values: &mut [f32], width: usize, height: usize, settings: &AsciiRenderSettings, levels: usize) {
    let strength = clamp_f32(settings.dither_strength, 0.0, 100.0) / 100.0;
    let max_level = (levels.saturating_sub(1)).max(1) as f32;
    let quantize = |v: f32| -> f32 {
        ((clamp_f32(v, 0.0, 255.0) / 255.0 * max_level).round() / max_level) * 255.0
    };

    if settings.dither_algorithm == "ordered" {
        for y in 0..height {
            let b_row = &BAYER_4[y & 3];
            for x in 0..width {
                let idx = y * width + x;
                let adjusted = values[idx] + ((b_row[x & 3] / 16.0) - 0.5) * 255.0 * strength;
                values[idx] = quantize(adjusted);
            }
        }
        return;
    }

    let is_atkinson = settings.dither_algorithm == "atkinson";
    let spread = if is_atkinson { 8.0 } else { 16.0 };
    let atkinson_n: &[(isize, isize, f32)] = &[
        (1, 0, 1.0),
        (2, 0, 1.0),
        (-1, 1, 1.0),
        (0, 1, 1.0),
        (1, 1, 1.0),
        (0, 2, 1.0),
    ];
    let floyd_n: &[(isize, isize, f32)] = &[
        (1, 0, 7.0),
        (-1, 1, 3.0),
        (0, 1, 5.0),
        (1, 1, 1.0),
    ];
    let neighbors = if is_atkinson { atkinson_n } else { floyd_n };
    let w_i = width as isize;
    let h_i = height as isize;

    for y in 0..h_i {
        for x in 0..w_i {
            let idx = (y as usize) * width + (x as usize);
            let old_val = values[idx];
            let new_val = quantize(old_val);
            let err = (old_val - new_val) * strength / spread;
            values[idx] = new_val;
            for &(ox, oy, weight) in neighbors {
                let nx = x + ox;
                let ny = y + oy;
                if nx >= 0 && nx < w_i && ny >= 0 && ny < h_i {
                    let n_idx = (ny as usize) * width + (nx as usize);
                    values[n_idx] += err * weight;
                }
            }
        }
    }
}

fn apply_edge_detection(values: &[f32], width: usize, height: usize, settings: &AsciiRenderSettings) -> Vec<f32> {
    let mut out = vec![0.0_f32; values.len()];
    let threshold = clamp_f32(settings.edge_threshold, 0.0, 255.0);
    let strength = clamp_f32(settings.edge_strength, 0.0, 5.0);
    let w_i = width as isize;
    let h_i = height as isize;
    let at = |x: isize, y: isize| -> f32 {
        let cx = x.clamp(0, w_i - 1) as usize;
        let cy = y.clamp(0, h_i - 1) as usize;
        values[cy * width + cx]
    };

    for y in 0..h_i {
        for x in 0..w_i {
            let gx = -at(x - 1, y - 1) + at(x + 1, y - 1)
                - 2.0 * at(x - 1, y)
                + 2.0 * at(x + 1, y)
                - at(x - 1, y + 1)
                + at(x + 1, y + 1);
            let gy = -at(x - 1, y - 1) - 2.0 * at(x, y - 1) - at(x + 1, y - 1)
                + at(x - 1, y + 1)
                + 2.0 * at(x, y + 1)
                + at(x + 1, y + 1);
            let mag = gx.hypot(gy) * strength;
            out[(y as usize) * width + (x as usize)] = if mag < threshold { 255.0 } else { 0.0 };
        }
    }
    out
}

/// Core RGBA pixel buffer -> ASCII/Braille/Block/Dither renderer.
pub fn render_ascii_art(
    pixel_data: &[u8],
    pixel_width: usize,
    pixel_height: usize,
    settings: &AsciiRenderSettings,
) -> Result<AsciiRenderOutput, String> {
    let columns = settings.columns.clamp(1, 240);
    let rows = settings.rows.clamp(1, 240);
    let is_braille = settings.mode == "braille";
    let is_half_block = settings.mode == "block" && settings.block_style == "half";
    let scale_x = if is_braille { 2 } else { 1 };
    let scale_y = if is_braille {
        4
    } else if is_half_block {
        2
    } else {
        1
    };

    if pixel_width != columns * scale_x || pixel_height != rows * scale_y {
        return Err("Kích thước mẫu pixel không khớp với cấu hình cột/dòng.".to_string());
    }
    let total_pixels = pixel_width * pixel_height;
    if pixel_data.len() != total_pixels * 4 {
        return Err("Dữ liệu RGBA pixel không đầy đủ.".to_string());
    }

    // Precompute color adjustment parameters once per frame (instead of per pixel!)
    let sat = clamp_f32(settings.saturation, 0.0, 200.0) / 100.0;
    let bright = clamp_f32(settings.brightness, -100.0, 100.0) * 2.55;
    let exposure = 2.0_f32.powf(clamp_f32(settings.exposure, -4.0, 4.0));
    let c_val = clamp_f32(settings.contrast, -100.0, 100.0);
    let contrast = (259.0 * (c_val + 255.0)) / (255.0 * (259.0 - c_val));
    let inv_gamma = 1.0 / clamp_f32(settings.gamma, 0.1, 4.0);
    let invert = settings.invert;

    let mut filtered_rgb = vec![0.0_f32; total_pixels * 3];
    let mut pixel_lum = vec![0.0_f32; total_pixels];

    for p_idx in 0..total_pixels {
        let off = p_idx * 4;
        let r0 = pixel_data[off] as f32;
        let g0 = pixel_data[off + 1] as f32;
        let b0 = pixel_data[off + 2] as f32;
        let l0 = luminance(r0, g0, b0);

        let adjust = |ch: f32| -> f32 {
            let s = l0 + (ch - l0) * sat;
            let c = clamp_f32(contrast * (s * exposure + bright - 128.0) + 128.0, 0.0, 255.0);
            let g = (c / 255.0).powf(inv_gamma) * 255.0;
            if invert { 255.0 - g } else { g }
        };

        let r = adjust(r0);
        let g = adjust(g0);
        let b = adjust(b0);
        let rgb_off = p_idx * 3;
        filtered_rgb[rgb_off] = r;
        filtered_rgb[rgb_off + 1] = g;
        filtered_rgb[rgb_off + 2] = b;
        pixel_lum[p_idx] = luminance(r, g, b);
    }

    let processed_lum = apply_soft_focus(
        &pixel_lum,
        pixel_width,
        pixel_height,
        settings.blur,
        settings.sharpness,
    );

    let cell_count = columns * rows;
    let samples_per_cell = scale_x * scale_y;
    let mut values = vec![0.0_f32; cell_count];
    let mut color_totals = vec![0.0_f32; cell_count * 3];
    // Contiguous flat subpixel buffer (zero nested Vec allocations!)
    let mut sub_pixels = vec![0.0_f32; cell_count * samples_per_cell];

    let thresh_on = settings.threshold_enabled;
    let thresh_val = clamp_f32(settings.threshold, 0.0, 255.0);

    for y in 0..pixel_height {
        let cell_y = y / scale_y;
        let sub_y = y % scale_y;
        for x in 0..pixel_width {
            let p_idx = y * pixel_width + x;
            let cell_x = x / scale_x;
            let sub_x = x % scale_x;
            let cell_idx = cell_y * columns + cell_x;

            let mut gray = processed_lum[p_idx];
            if thresh_on {
                gray = if gray >= thresh_val { 255.0 } else { 0.0 };
            }

            let dot_idx = sub_y * scale_x + sub_x;
            sub_pixels[cell_idx * samples_per_cell + dot_idx] = gray;
            values[cell_idx] += gray;

            let rgb_off = p_idx * 3;
            let c_off = cell_idx * 3;
            color_totals[c_off] += filtered_rgb[rgb_off];
            color_totals[c_off + 1] += filtered_rgb[rgb_off + 1];
            color_totals[c_off + 2] += filtered_rgb[rgb_off + 2];
        }
    }

    let inv_samples = 1.0 / (samples_per_cell as f32);
    for v in &mut values {
        *v *= inv_samples;
    }
    let mut colors = vec![0_u8; cell_count * 3];
    for (i, &tot) in color_totals.iter().enumerate() {
        colors[i] = clamp_f32((tot * inv_samples).round(), 0.0, 255.0) as u8;
    }

    let charset = resolve_charset(settings);
    if settings.mode == "edge" {
        values = apply_edge_detection(&values, columns, rows, settings);
    } else if settings.mode == "dither" {
        let levels = charset.len().max(2);
        apply_dither(&mut values, columns, rows, settings, levels);
    }

    let mut text = String::with_capacity(rows * (columns * 3 + 1));
    let braille_thresh = clamp_f32(settings.braille_threshold, 0.0, 255.0);
    let block_thresh = clamp_f32(settings.block_threshold, 0.0, 255.0);
    let max_char_idx = (charset.len() - 1) as f32;

    for y in 0..rows {
        if y > 0 {
            text.push('\n');
        }
        for x in 0..columns {
            let idx = y * columns + x;
            let ch = if is_braille {
                let base = idx * 8;
                let mut mask: u32 = 0;
                for sx in 0..2 {
                    for sy in 0..4 {
                        let dot_idx = sy * 2 + sx;
                        if sub_pixels[base + dot_idx] < braille_thresh {
                            mask |= BRAILLE_BITS[sx][sy] as u32;
                        }
                    }
                }
                char::from_u32(0x2800 + mask).unwrap_or(' ')
            } else if is_half_block {
                let base = idx * 2;
                let top = sub_pixels[base] < block_thresh;
                let bottom = sub_pixels[base + 1] < block_thresh;
                match (top, bottom) {
                    (true, true) => '█',
                    (true, false) => '▀',
                    (false, true) => '▄',
                    (false, false) => ' ',
                }
            } else {
                let c_idx = ((clamp_f32(values[idx], 0.0, 255.0) / 255.0) * max_char_idx).round() as usize;
                charset.get(c_idx).copied().unwrap_or(' ')
            };
            text.push(ch);
        }
    }

    Ok(AsciiRenderOutput {
        text,
        columns,
        rows,
        colors,
    })
}
