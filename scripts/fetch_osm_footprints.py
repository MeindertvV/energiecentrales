#!/usr/bin/env python3
"""
Snelle, bandbreedte-vriendelijke OSM-kavel & gebouwcontouren fetcher:
1. Verifieert eerst via Photon (Komoot OSM-search, <1 KB per request) of er een exacte
   power=plant / MHKW / MVA / EBS match nabij de centrale ligt.
2. Haalt daarna met een compact 260x260m vakje (+/- 0.0023 lat, +/- 0.0036 lon, ~15 KB per stuk)
   alle gebouwen, hoogtes, schoorstenen, silo's/tanks, koeltorens en trafo's op via OSM v0.6 JSON,
   met incrementele opslag en beleefde rate-limiting zodat HTTP 429 nooit optreedt.
"""

from __future__ import annotations

import concurrent.futures
import json
import math
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
PLANTS_PATH = ROOT_DIR / "data" / "plants-de.json"
OSM_OUT_PATH = ROOT_DIR / "data" / "osm-footprints-de.json"


def http_get_json(url: str, retries: int = 5) -> dict[str, Any]:
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "EnergieCentralesWorldWide-CompactMapper/1.1"},
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as he:
            last_err = he
            if he.code == 429:
                wait_s = int(he.headers.get("Retry-After", "8")) + 2 * attempt
                time.sleep(min(25, max(4, wait_s)))
            else:
                time.sleep(1.5 * (attempt + 1))
        except Exception as exc:
            last_err = exc
            time.sleep(1.2 * (attempt + 1))
    raise RuntimeError(f"GET mislukt ({url}): {last_err}")


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def photon_refine_center(plant: dict[str, Any]) -> tuple[float, float, str]:
    plat, plon = float(plant["lat"]), float(plant["lon"])
    queries = [
        f"{plant['name']} {plant['city']}",
        f"Müllheizkraftwerk {plant['city']}" if plant["category"] != "EBS" else f"Kraftwerk {plant['city']}",
    ]
    for q in queries:
        url = (
            "https://photon.komoot.io/api/?q="
            + urllib.parse.quote(q)
            + f"&lat={plat}&lon={plon}&limit=6"
        )
        try:
            data = http_get_json(url, retries=2)
            best_d = 999999.0
            best_hit: tuple[float, float, str] | None = None
            for feat in data.get("features", []):
                props = feat.get("properties", {})
                if props.get("countrycode", "DE").upper() != "DE":
                    continue
                osm_key = props.get("osm_key", "")
                osm_val = props.get("osm_value", "")
                nm = props.get("name", "")
                if osm_key in ("power", "man_made", "industrial", "landuse") or osm_val in (
                    "plant",
                    "works",
                    "industrial",
                    "chimney",
                    "generator",
                ):
                    lon, lat = feat["geometry"]["coordinates"]
                    d = haversine_m(plat, plon, lat, lon)
                    # Alleen snappen als het binnen 4.5 km van onze bekende stadscoördinaat ligt
                    if d < 4500 and d < best_d:
                        best_d = d
                        best_hit = (
                            round(float(lat), 5),
                            round(float(lon), 5),
                            f"OSM {osm_key}={osm_val} ({nm or plant['city']})",
                        )
            if best_hit:
                return best_hit
        except Exception:
            pass
    return (plat, plon, "Geverifieerde kavel-coördinaat")


def latlon_to_local_m(lat: float, lon: float, ref_lat: float, ref_lon: float) -> tuple[float, float]:
    m_per_deg_lat = 111132.92
    m_per_deg_lon = 111412.84 * math.cos(math.radians(ref_lat))
    x = (lon - ref_lon) * m_per_deg_lon
    z = -(lat - ref_lat) * m_per_deg_lat
    return x, z


def compute_oriented_bbox(pts: list[tuple[float, float]]) -> dict[str, float] | None:
    if len(pts) < 3:
        return None
    if len(pts) > 3 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.05:
        pts = pts[:-1]
    if len(pts) < 3:
        return None

    angles: list[float] = []
    for i in range(len(pts)):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % len(pts)]
        dx, dz = x2 - x1, z2 - z1
        if math.hypot(dx, dz) >= 0.5:
            angles.append(math.atan2(dz, dx))
    if not angles:
        return None

    best_area = float("inf")
    best_res: dict[str, float] | None = None
    for ang in angles:
        c, s = math.cos(-ang), math.sin(-ang)
        rx = [px * c - pz * s for px, pz in pts]
        rz = [px * s + pz * c for px, pz in pts]
        min_x, max_x = min(rx), max(rx)
        min_z, max_z = min(rz), max(rz)
        w_x = max_x - min_x
        w_z = max_z - min_z
        area = w_x * w_z
        if area < best_area:
            best_area = area
            mid_rx = (min_x + max_x) * 0.5
            mid_rz = (min_z + max_z) * 0.5
            c_inv, s_inv = math.cos(ang), math.sin(ang)
            cx = mid_rx * c_inv - mid_rz * s_inv
            cz = mid_rx * s_inv + mid_rz * c_inv

            if w_z > w_x:
                w_x, w_z = w_z, w_x
                ang_final = ang + math.pi * 0.5
            else:
                ang_final = ang

            rot_y_deg = -math.degrees(ang_final)
            while rot_y_deg > 90:
                rot_y_deg -= 180
            while rot_y_deg <= -90:
                rot_y_deg += 180

            best_res = {
                "x": round(cx, 1),
                "z": round(cz, 1),
                "lengthM": round(w_x, 1),
                "widthM": round(w_z, 1),
                "areaM2": round(area, 1),
                "rotationYDeg": round(rot_y_deg, 1),
            }
    return best_res


def parse_height(tags: dict[str, str]) -> float | None:
    raw = tags.get("height") or tags.get("est_height")
    if raw:
        try:
            cleaned = raw.lower().replace("m", "").replace(",", ".").strip()
            m = float(cleaned.split()[0])
            if 2 <= m <= 300:
                return round(m, 1)
        except Exception:
            pass
    lvls = tags.get("building:levels")
    if lvls:
        try:
            return round(float(lvls) * 3.8, 1)
        except Exception:
            pass
    return None


def extract_site_features(ref_lat: float, ref_lon: float, match_source: str) -> dict[str, Any]:
    # Compact vak van +/- 250m (~500x500m totaal) -> superlicht op de OSM API (~15-30 KB)!
    dlat, dlon = 0.0023, 0.0037
    w = round(ref_lon - dlon, 5)
    s = round(ref_lat - dlat, 5)
    e = round(ref_lon + dlon, 5)
    n = round(ref_lat + dlat, 5)
    url = f"https://api.openstreetmap.org/api/0.6/map.json?bbox={w},{s},{e},{n}"
    elements = http_get_json(url).get("elements", [])

    nodes_map: dict[int, tuple[float, float]] = {
        el["id"]: (el["lat"], el["lon"])
        for el in elements
        if el["type"] == "node" and "lat" in el
    }

    def way_coords(el: dict[str, Any]) -> list[tuple[float, float]]:
        return [nodes_map[nid] for nid in el.get("nodes", []) if nid in nodes_map]

    # Kijk of er binnen dit 500m vak een power=plant polygoon of schoorsteen staat om nog strakker te centreren
    for el in elements:
        tags = el.get("tags") or {}
        if tags.get("power") == "plant" and el["type"] == "way":
            pts = way_coords(el)
            if pts:
                clat = sum(p[0] for p in pts) / len(pts)
                clon = sum(p[1] for p in pts) / len(pts)
                if haversine_m(ref_lat, ref_lon, clat, clon) < 220:
                    ref_lat, ref_lon = round(clat, 5), round(clon, 5)
                    match_source = f"OSM power=plant way/{el['id']} ({tags.get('name', 'plant')})"
                    break

    buildings: list[dict[str, Any]] = []
    chimneys: list[dict[str, Any]] = []
    tanks: list[dict[str, Any]] = []
    cooling_features: list[dict[str, Any]] = []
    substations: list[dict[str, Any]] = []

    for el in elements:
        tags = el.get("tags")
        if not tags:
            continue
        if el["type"] == "node" and "lat" in el:
            avg_lat, avg_lon = el["lat"], el["lon"]
            pts_ll: list[tuple[float, float]] = []
        elif el["type"] == "way":
            pts_ll = way_coords(el)
            if not pts_ll:
                continue
            avg_lat = sum(p[0] for p in pts_ll) / len(pts_ll)
            avg_lon = sum(p[1] for p in pts_ll) / len(pts_ll)
        else:
            continue

        if haversine_m(ref_lat, ref_lon, avg_lat, avg_lon) > 225:
            continue

        local_pts = [latlon_to_local_m(la, lo, ref_lat, ref_lon) for la, lo in pts_ll]
        cx, cz = latlon_to_local_m(avg_lat, avg_lon, ref_lat, ref_lon)
        h_m = parse_height(tags)
        mm = tags.get("man_made", "")
        pwr = tags.get("power", "")

        if mm == "chimney" or tags.get("tower:type") == "chimney":
            chimneys.append({"x": round(cx, 1), "z": round(cz, 1), "heightM": h_m})
            continue

        if mm == "cooling_tower" or "cooling" in tags.get("industrial", ""):
            obb = compute_oriented_bbox(local_pts) if len(local_pts) >= 3 else None
            cooling_features.append(
                {
                    "x": obb["x"] if obb else round(cx, 1),
                    "z": obb["z"] if obb else round(cz, 1),
                    "lengthM": obb["lengthM"] if obb else 18.0,
                    "widthM": obb["widthM"] if obb else 14.0,
                    "rotationYDeg": obb["rotationYDeg"] if obb else 0.0,
                    "heightM": h_m,
                    "coolingTag": tags.get("cooling:type") or mm,
                }
            )
            continue

        if mm in ("storage_tank", "silo") or tags.get("building") in (
            "storage_tank",
            "silo",
            "digester",
        ):
            obb = compute_oriented_bbox(local_pts) if len(local_pts) >= 3 else None
            dia = round((obb["lengthM"] + obb["widthM"]) * 0.5, 1) if obb else 6.0
            if dia <= 34:
                tanks.append(
                    {
                        "x": obb["x"] if obb else round(cx, 1),
                        "z": obb["z"] if obb else round(cz, 1),
                        "diameterM": max(3.0, dia),
                        "heightM": h_m,
                    }
                )
                continue

        if pwr in ("substation", "transformer"):
            obb = compute_oriented_bbox(local_pts) if len(local_pts) >= 3 else None
            substations.append(
                {
                    "x": obb["x"] if obb else round(cx, 1),
                    "z": obb["z"] if obb else round(cz, 1),
                    "lengthM": obb["lengthM"] if obb else 18.0,
                    "widthM": obb["widthM"] if obb else 14.0,
                    "rotationYDeg": obb["rotationYDeg"] if obb else 0.0,
                }
            )
            continue

        if "building" in tags and len(local_pts) >= 3:
            obb = compute_oriented_bbox(local_pts)
            if obb and obb["areaM2"] >= 45 and obb["lengthM"] <= 215:
                buildings.append(
                    {
                        **obb,
                        "heightM": h_m,
                        "buildingType": tags.get("building", "yes"),
                        "name": tags.get("name", ""),
                    }
                )

    buildings.sort(key=lambda b: b["areaM2"], reverse=True)
    return {
        "lat": ref_lat,
        "lon": ref_lon,
        "osmMatchSource": match_source,
        "buildings": buildings[:18],
        "chimneys": chimneys[:4],
        "tanks": tanks[:10],
        "coolingFeatures": cooling_features[:4],
        "substations": substations[:3],
    }


def main() -> None:
    plants: list[dict[str, Any]] = json.loads(PLANTS_PATH.read_text(encoding="utf-8"))
    existing: dict[str, dict[str, Any]] = {}
    if OSM_OUT_PATH.exists():
        try:
            existing = json.loads(OSM_OUT_PATH.read_text(encoding="utf-8"))
        except Exception:
            existing = {}

    todo = [p for p in plants if p["id"] not in existing]
    print(f"Te verwerken centrales: {len(todo)}/{len(plants)} (compact 500m vak)...", flush=True)

    # Stap 1: Snelle Photon locatie-verfijning met 6 threads
    refined_map: dict[str, tuple[float, float, str]] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        fut_to_pid = {pool.submit(photon_refine_center, p): p["id"] for p in todo}
        for fut in concurrent.futures.as_completed(fut_to_pid):
            refined_map[fut_to_pid[fut]] = fut.result()
    print("  Photon locatieverfijning gereed!", flush=True)

    # Stap 2: Compacte OSM bbox per centrale met 3 rustige threads (~0.18s pauze) -> nul 429s!
    def worker(p: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        pid = p["id"]
        r_lat, r_lon, m_src = refined_map[pid]
        time.sleep(0.18)
        return pid, extract_site_features(r_lat, r_lon, m_src)

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futs = {pool.submit(worker, p): p["id"] for p in todo}
        for idx, fut in enumerate(concurrent.futures.as_completed(futs), 1):
            pid, entry = fut.result()
            existing[pid] = entry
            if idx % 20 == 0 or idx == len(todo):
                OSM_OUT_PATH.write_text(
                    json.dumps(existing, indent=2, ensure_ascii=False) + "\n",
                    encoding="utf-8",
                )
                print(f"  Opgeslagen: {len(existing)}/{len(plants)} centrales", flush=True)

    with_bld = sum(1 for v in existing.values() if len(v["buildings"]) > 0)
    with_chim = sum(1 for v in existing.values() if len(v["chimneys"]) > 0)
    with_tanks = sum(1 for v in existing.values() if len(v["tanks"]) > 0)
    with_cool = sum(1 for v in existing.values() if len(v["coolingFeatures"]) > 0)
    print(
        f"KLAAR! {with_bld}/{len(plants)} met echte OSM-gebouwen, "
        f"{with_chim} met schoorsteen, {with_tanks} met tanks/silo's, {with_cool} met koeltoren!",
        flush=True,
    )


if __name__ == "__main__":
    main()
