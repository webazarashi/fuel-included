// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Source: https://github.com/xirtus/Matsynth
// Commit: 8b407c5f54c63415d3c180255ff3d35b8b10f9b9
// Modified for FUEL included. Selected functions from src/shaders, with
// reduced layers, shared hash helpers and scalar relief instead of full PBR.

// terrain_micro.wgsl
fn tm_ss(a: f32, b: f32, x: f32) -> f32 {
    let denom = b - a;
    if (abs(denom) < 1e-12) {
        return select(0.0, 1.0, x >= b);
    }
    let t = clamp((x - a) / denom, 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
}

fn tm_keep(w: f32, px: f32) -> f32 {
    return tm_ss(1.0, 3.0, w / max(px, 1e-7));
}

fn tm_hash3(x: i32, y: i32, z: i32) -> u32 {
    var h = u32(x) * 0x8da6b343u + u32(y) * 0xd8163841u + u32(z) * 0xcb1ab31fu;
    h ^= h >> 15u;
    h *= 0x2c1b3c6du;
    h ^= h >> 12u;
    h *= 0x297a2d39u;
    return h ^ (h >> 15u);
}

fn tm_unit(h: u32) -> f32 {
    return f32(h >> 8u) / 16777216.0;
}

fn tm_three(h: u32) -> vec3f {
    return vec3f(f32(h & 1023u), f32((h >> 10u) & 1023u), f32((h >> 20u) & 1023u)) / 1023.0;
}

fn tm_rot2(x: f32, y: f32, c: f32, s: f32) -> vec2f {
    return vec2f(c * x - s * y, s * x + c * y);
}

fn tm_vnoise2(x: f32, y: f32, salt: i32) -> f32 {
    let ix = floor(x);
    let iy = floor(y);
    let fx = x - ix;
    let fy = y - iy;
    let ux = fx * fx * (3.0 - 2.0 * fx);
    let uy = fy * fy * (3.0 - 2.0 * fy);
    let i0 = i32(ix);
    let j0 = i32(iy);
    let i1 = i0 + 1;
    let j1 = j0 + 1;
    let a = mix(tm_unit(tm_hash3(i0, j0, salt)), tm_unit(tm_hash3(i1, j0, salt)), ux);
    let b = mix(tm_unit(tm_hash3(i0, j1, salt)), tm_unit(tm_hash3(i1, j1, salt)), ux);
    return mix(a, b, uy);
}

fn tm_fbm2_2(x: f32, y: f32, salt: i32) -> f32 {
    let n0 = tm_vnoise2(x, y, salt);
    let n1 = tm_vnoise2(x * 2.07 + 7.1, y * 2.03 - 4.3, salt + 23);
    return 0.66 * n0 + 0.34 * n1;
}

fn tm_round_sparkle(x: f32, y: f32, cell_m: f32, density_thresh: f32, salt: i32) -> f32 {
    let gx = x / cell_m;
    let gy = y / cell_m;
    let ix = i32(floor(gx));
    let iy = i32(floor(gy));
    let fx = gx - floor(gx);
    let fy = gy - floor(gy);
    let prob = tm_unit(tm_hash3(ix, iy, salt));
    if (prob < density_thresh) {
        return 0.0;
    }
    let r3 = tm_three(tm_hash3(ix, iy, salt + 13));
    let ox = 0.25 + 0.50 * r3.x - fx;
    let oy = 0.25 + 0.50 * r3.y - fy;
    let d = sqrt(ox * ox + oy * oy);
    let rad = 0.10 + 0.12 * r3.z;
    let core = 1.0 - tm_ss(0.0, rad, d);
    return core * core * tm_ss(density_thresh, 1.0, prob);
}

fn tm_aeolian_profile(phase: f32) -> f32 {
    let f = phase - floor(phase);
    let c = 0.72;
    var raw = 0.0;
    if (f < c) {
        let t = f / c;
        let convex = t * t * (2.2 - 1.2 * t);
        raw = 0.38 * t + 0.62 * convex;
    } else {
        let t = (f - c) / (1.0 - c);
        let smooth_v = 1.0 - t * t * (3.0 - 2.0 * t);
        raw = 0.58 * (1.0 - t) + 0.42 * smooth_v;
    }
    let dist_c = abs(f - c);
    let rnd = (1.0 - tm_ss(0.0, 0.045, dist_c)) * 0.06;
    return clamp(raw - rnd, 0.0, 1.0);
}


// tm_eval_sand: keep wind warp and bifurcation, omit the pebble loop.
fn tm_eval_sand(p: vec2f, px: f32) -> f32 {
    let s_l = 0.31;
    let seed = 194;
    let uv = tm_rot2(p.x, p.y, 0.36, -0.933);
    let u = uv.x;
    let v = uv.y;

    let warp_low = (tm_fbm2_2(u * 0.45 / s_l, v * 0.20 / s_l, seed + 11) - 0.5) * 0.92;
    let bif_env = tm_ss(0.54, 0.84, tm_vnoise2(u * 0.21 / s_l, v * 0.13 / s_l, seed + 29));
    let phase_a = u / s_l + warp_low;
    let phase_b = phase_a + 0.50 * tm_ss(-0.32, 0.32, sin(v / (s_l * 3.4)));

    let ra = tm_aeolian_profile(phase_a);
    let rb = tm_aeolian_profile(phase_b);
    let ripple = ra + (rb - ra) * (bif_env * 0.45);
    let sub_rip = tm_aeolian_profile(phase_a * 2.04 + 0.19) - 0.5;
    return (ripple - 0.45) * tm_keep(s_l * 0.27, px) + sub_rip * 0.055 * tm_keep(0.036, px);
}

// earth.wgsl: use the equivalent tm hash. Track the two closest
// sites in a single 3x3 pass instead of a second 5x5 search.
fn earth_site(i: vec2f, o: vec2i, x: vec2f) -> vec2f {
    let r = tm_three(tm_hash3(i32(i.x) + o.x, 77, i32(i.y) + o.y));
    return i + vec2f(o) + 0.12 + 0.76 * r.xy - x;
}
fn earth_plates(x: vec2f) -> f32 {
    let i = floor(x);
    var least = 9.0;
    var second = 9.0;
    for (var k = 0; k < 9; k++) {
        let q = earth_site(i, vec2i(k % 3, k / 3) - 1, x);
        let d = dot(q, q);
        second = min(second, max(least, d));
        least = min(least, d);
    }
    return (sqrt(second) - sqrt(least)) * 0.5;
}

// tools.wgsl
fn solid_corner(c: vec3i, o: vec3i, f: vec3f) -> f32 {
    let q = c + o;
    return 2.8 * dot(tm_three(tm_hash3(q.x, q.y, q.z)) - 0.5, f - vec3f(o));
}
fn solid_noise(p: vec3f) -> f32 {
    let i = floor(p);
    let f = p - i;
    let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    let c = vec3i(i);
    let a = mix(mix(solid_corner(c, vec3i(0, 0, 0), f), solid_corner(c, vec3i(1, 0, 0), f), u.x),
                mix(solid_corner(c, vec3i(0, 1, 0), f), solid_corner(c, vec3i(1, 1, 0), f), u.x), u.y);
    let b = mix(mix(solid_corner(c, vec3i(0, 0, 1), f), solid_corner(c, vec3i(1, 0, 1), f), u.x),
                mix(solid_corner(c, vec3i(0, 1, 1), f), solid_corner(c, vec3i(1, 1, 1), f), u.x), u.y);
    return mix(a, b, u.z);
}

// solid.wgsl: keep warped strata, scale to metre coordinates on cliffs,
// drop the full finish, grain search and extra noise octaves.
fn solid_stone(q: vec3f, px: f32) -> f32 {
    let lift = q.y + 0.014 * solid_noise(q * 2.8) + 0.026 * q.x;
    let bed = solid_noise(vec3f(q.x * 1.6, lift * 17.0, q.z * 1.6));
    return bed * tm_keep(0.052, px);
}
