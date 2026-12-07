#!/usr/bin/env python
"""Bakes the globe artwork used by the web client's hero.

Why bake instead of render at runtime: the product owner wants the web reference client to look
like the real Android R17 hero, but the web must not run GPU/WebGL rendering. So the sphere is
baked once, offline, and the client only shows an <img> plus labels projected with trigonometry.

The shading here is a **line-by-line port of the Android fragment shader**
(`android/app/src/main/kotlin/com/pdig/uivnext/globe/R15GpuEarth.kt`): sky gradient, layered
atmosphere aura, fixed sun, ocean mask + specular glint, translucent clouds, night lights,
Fresnel limb, gamma, and the silhouette rim blend. Same textures, same camera
(`focusCamera(16f, 107f)` -> yaw 17°, pitch 16°), so the baked image matches the device.

Usage (from web/):
    python scripts/render-globe.py
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
PUBLIC_EARTH = HERE.parent / "public" / "earth"

SIZE = 1024
SS = 2  # supersampling for the silhouette

# focusCamera(16f, 107f): pitch = lat, yaw = atan2(-cos(lon), sin(lon))
CAMERA_PITCH_DEG = 16.0
CAMERA_LON_DEG = 107.0
ZOOM = 1.0

PI = math.pi


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else hi if v > hi else v


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def mix(a, b, t):
    if isinstance(a, (int, float)):
        return a + (b - a) * t
    return [a[i] + (b[i] - a[i]) * t for i in range(3)]


def sample(img: Image.Image, u: float, v: float):
    w, h = img.size
    x = min(w - 1, max(0, int(u * w)))
    y = min(h - 1, max(0, int(v * h)))
    return img.getpixel((x, y))


def main() -> None:
    albedo = Image.open(PUBLIC_EARTH / "earth_albedo_2048.png").convert("RGB")
    clouds = Image.open(PUBLIC_EARTH / "cloud_2048.png").convert("RGB")
    night = Image.open(PUBLIC_EARTH / "earth_night_lights_2048.png").convert("RGB")

    yaw_deg = math.degrees(math.atan2(-math.cos(math.radians(CAMERA_LON_DEG)), math.sin(math.radians(CAMERA_LON_DEG))))
    yaw = math.radians(yaw_deg)
    pitch = math.radians(CAMERA_PITCH_DEG)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    sun = (-0.029, 0.309, 0.950)
    sl = math.sqrt(sum(c * c for c in sun))
    sun = tuple(c / sl for c in sun)

    view_world = (-sy * cp, sp, cy * cp)
    half_light = tuple(sun[i] + view_world[i] for i in range(3))
    hl = math.sqrt(sum(c * c for c in half_light))
    half_light = tuple(c / hl for c in half_light)

    r_px = min(SIZE * 0.45, SIZE * 0.47) * ZOOM
    out = Image.new("RGB", (SIZE, SIZE), (255, 255, 255))
    px = out.load()
    inv = 1.0 / SS

    for py in range(SIZE):
        for pxx in range(SIZE):
            acc = [0.0, 0.0, 0.0]
            for sy_i in range(SS):
                for sx_i in range(SS):
                    fx = pxx + (sx_i + 0.5) * inv
                    fy = py + (sy_i + 0.5) * inv
                    # gl_FragCoord is bottom-left origin
                    uv_screen_y = 1.0 - fy / SIZE
                    dx = fx - SIZE * 0.5
                    dy = (SIZE - fy) - SIZE * 0.5
                    p = (dx / r_px, dy / r_px)
                    r2 = p[0] * p[0] + p[1] * p[1]
                    radius = math.sqrt(r2)

                    sky = mix(
                        (0.90, 0.960, 1.00),
                        (0.976, 0.993, 1.00),
                        smoothstep(0.0, 1.0, uv_screen_y),
                    )
                    aura_wide = math.exp(-(((radius - 1.02) / 0.25) ** 2))
                    aura_sharp = math.exp(-(((radius - 1.005) / 0.052) ** 2))
                    orbit_haze = math.exp(-(((radius - 1.20) / 0.15) ** 2))
                    sky_out = mix(
                        sky,
                        (0.19, 0.65, 0.99),
                        clamp(aura_wide * 0.30 + aura_sharp * 0.43 + orbit_haze * 0.08, 0.0, 0.72),
                    )

                    if r2 > 1.0:
                        color = sky_out
                    else:
                        z = math.sqrt(max(0.0, 1.0 - r2))
                        unpitched = (p[0], cp * p[1] + sp * z, -sp * p[1] + cp * z)
                        wx = cy * unpitched[0] - sy * unpitched[2]
                        wy = unpitched[1]
                        wz = sy * unpitched[0] + cy * unpitched[2]
                        wl = math.sqrt(wx * wx + wy * wy + wz * wz)
                        world = (wx / wl, wy / wl, wz / wl)

                        longitude = math.atan2(world[2], world[0])
                        latitude = math.asin(clamp(world[1], -1.0, 1.0))
                        u = (longitude / PI + 1.0) * 0.5
                        v = 0.5 - latitude / PI

                        a = [c / 255.0 for c in sample(albedo, u, v)]
                        cl = sample(clouds, u, v)[0] / 255.0
                        li = [c / 255.0 for c in sample(night, u, v)]

                        day = smoothstep(-0.31, 0.44, sum(world[i] * sun[i] for i in range(3)))
                        ocean = smoothstep(0.018, 0.18, a[2] - a[0])

                        earth = [c * (0.74 + 0.48 * day) for c in a]
                        earth = mix(earth, [earth[0] * 0.84, earth[1] * 1.05, earth[2] * 1.20], ocean * 0.29)

                        glint = ocean * (max(sum(world[i] * half_light[i] for i in range(3)), 0.0) ** 58.0) * 0.66 * day
                        earth = mix(earth, (0.95, 0.99, 1.0), clamp(glint, 0.0, 0.72))

                        earth = mix(earth, (0.94, 0.975, 1.0), cl * (0.20 + 0.06 * day))
                        for i in range(3):
                            earth[i] += li[i] * ((1.0 - day) ** 2.2) * 0.47

                        fresnel = (1.0 - z) ** 2.25
                        earth = mix(earth, (0.25, 0.69, 1.0), clamp(fresnel * 0.72, 0.0, 0.78))
                        for i, g in enumerate((0.09, 0.23, 0.39)):
                            earth[i] += g * ((1.0 - z) ** 6.5)
                        earth = mix(earth, (0.70, 0.86, 1.0), 0.055)
                        earth = [clamp(c) ** 0.91 for c in earth]

                        rim_blend = smoothstep(0.992, 1.0, radius) * 0.43
                        color = mix(earth, sky_out, rim_blend)

                    acc[0] += clamp(color[0])
                    acc[1] += clamp(color[1])
                    acc[2] += clamp(color[2])

            n = SS * SS
            px[pxx, py] = (
                int(round(255.0 * acc[0] / n)),
                int(round(255.0 * acc[1] / n)),
                int(round(255.0 * acc[2] / n)),
            )

    out.save(PUBLIC_EARTH / "globe-sphere-1024.png", optimize=True)
    print(f"wrote {PUBLIC_EARTH / 'globe-sphere-1024.png'} (yaw {yaw_deg:.1f}°, pitch {CAMERA_PITCH_DEG}°)")


if __name__ == "__main__":
    main()
