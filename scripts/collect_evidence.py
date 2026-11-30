#!/usr/bin/env python3
"""
Verzamelt controleerbaar bewijs uit echte, openbare bronnen voor elke centrale in
data/plants-de.json en schrijft het resultaat naar data/evidence-de.json.

Bronnen (allemaal live opgehaald, met revisie-ID / object-ID zodat elk bewijs herleidbaar is):
  1. Wikipedia DE "Liste von Müllverbrennungsanlagen in Deutschland" (actieve + stilgelegde tabel)
  2. Wikipedia DE "Ersatzbrennstoffkraftwerk", tabel "Ausgeführte Anlagen" (EBS-centrales)
  3. Wikipedia DE API: bestaat het gelinkte artikel echt? (+ Wikidata-ID via pageprops)
  4. Wikidata: coördinaten (P625), ingebruikname (P571), geïnstalleerd vermogen (P2109)
  5. Photon (OpenStreetMap-zoekindex van Komoot): echt OSM-object + ligging
  6. Optioneel (--overpass): OSM Overpass voor gebouwcontouren, schoorstenen en koeltorens
     -> data/osm-outlines-de.json (alleen als een Overpass-server capaciteit heeft)

Per bewering in de dataset (ligging, lijnen, doorzet, MW_el, MW_th, bouwjaar, exploitant,
Bundesland, Wikipedia-link, bedrijfsstatus) volgt een check met status
'bevestigd' | 'plausibel' | 'afwijkend', de geclaimde en de waargenomen waarde, en de bron.

Ruwe antwoorden worden gecachet in .cache/evidence/ zodat herhaalde runs de servers sparen;
gebruik --refresh om opnieuw op te halen.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
PLANTS_PATH = ROOT_DIR / "data" / "plants-de.json"
EVIDENCE_PATH = ROOT_DIR / "data" / "evidence-de.json"
OUTLINES_PATH = ROOT_DIR / "data" / "osm-outlines-de.json"
CACHE_DIR = ROOT_DIR / ".cache" / "evidence"

USER_AGENT = "WtE-Evidence-Collector/1.0 (open-data research script; python-urllib)"
WIKI_API = "https://de.wikipedia.org/w/api.php"
WIKIDATA_API = "https://www.wikidata.org/w/api.php"
PHOTON_API = "https://photon.komoot.io/api/"
OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

MVA_LIST_TITLE = "Liste von Müllverbrennungsanlagen in Deutschland"
EBS_ARTICLE_TITLE = "Ersatzbrennstoffkraftwerk"

REFRESH = False
NOW_ISO = datetime.now(timezone.utc).replace(microsecond=0).isoformat()


# ---------------------------------------------------------------------------
# HTTP met cache
# ---------------------------------------------------------------------------


def _cache_path(key: str) -> Path:
    h = hashlib.sha1(key.encode("utf-8")).hexdigest()[:20]
    return CACHE_DIR / f"{h}.json"


def http_json(url: str, data: dict[str, str] | None = None, retries: int = 4, pause: float = 0.0) -> Any:
    key = url + ("?" + urllib.parse.urlencode(data) if data else "")
    cp = _cache_path(key)
    if cp.exists() and not REFRESH:
        return json.loads(cp.read_text(encoding="utf-8"))

    body = urllib.parse.urlencode(data).encode("utf-8") if data else None
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, data=body, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=90) as resp:
                raw = resp.read().decode("utf-8")
            parsed = json.loads(raw)
            CACHE_DIR.mkdir(parents=True, exist_ok=True)
            cp.write_text(json.dumps(parsed, ensure_ascii=False), encoding="utf-8")
            if pause:
                time.sleep(pause)
            return parsed
        except urllib.error.HTTPError as he:
            last_err = he
            wait = 2 ** attempt * (4 if he.code in (429, 502, 503, 504) else 1)
            time.sleep(min(30, wait))
        except Exception as exc:  # netwerk / JSON-fouten
            last_err = exc
            time.sleep(min(30, 2 ** attempt))
    raise RuntimeError(f"Ophalen mislukt: {url} ({last_err})")


# ---------------------------------------------------------------------------
# Tekst- en geo-hulpfuncties
# ---------------------------------------------------------------------------


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def norm(text: str) -> str:
    s = text.lower()
    for k, v in {"ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss"}.items():
        s = s.replace(k, v)
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


GENERIC_TOKENS = {
    "muellheizkraftwerk", "muellverbrennungsanlage", "muellverwertungsanlage", "muellkraftwerk",
    "restmuellheizkraftwerk", "restmuellverbrennungsanlage", "restabfallverbrennungsanlage",
    "abfallverwertungsanlage", "abfallheizkraftwerk", "abfallverbrennungsanlage", "heizkraftwerk",
    "kraftwerk", "industrieheizkraftwerk", "industriekraftwerk", "ebs", "mhkw", "mva", "ava", "tab",
    "anlage", "thermische", "verwertungsanlage", "energetische", "fuer", "und", "der", "die", "das",
    "am", "an", "im", "in", "von", "gmbh", "co", "kg", "ag", "mbh", "e", "v", "a", "d", "gemeinschafts",
    "gemeinschaftskraftwerk", "ersatzbrennstoff", "ersatzbrennstoffkraftwerk", "muell", "klaerschlammverbrennungsanlage",
    "nord", "sued", "ost", "west", "stadt", "bei", "energie", "energy", "from", "waste", "eew", "zweckverband",
}


def tokens(text: str) -> set[str]:
    return {t for t in norm(text).split() if len(t) > 2 and t not in GENERIC_TOKENS}


def token_sim(a: str, b: str) -> float:
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / min(len(ta), len(tb))


def parse_number(text: str) -> float | None:
    if not text:
        return None
    m = re.search(r"\d[\d.]*(?:,\d+)?", text)
    if not m:
        return None
    raw = m.group(0)
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", raw):
        raw = raw.replace(".", "")
    elif "," in raw:
        raw = raw.replace(".", "").replace(",", ".")
    try:
        return float(raw)
    except ValueError:
        return None


def parse_year(text: str) -> int | None:
    m = re.search(r"(18|19|20)\d{2}", text or "")
    return int(m.group(0)) if m else None


# ---------------------------------------------------------------------------
# Wikitext-tabellen
# ---------------------------------------------------------------------------


def strip_refs(text: str) -> str:
    text = re.sub(r"<ref[^>/]*/>", "", text)
    text = re.sub(r"<ref[^>]*>.*?</ref>", "", text, flags=re.S)
    return text


def first_link_target(text: str) -> str | None:
    m = re.search(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]", text)
    return m.group(1).strip() if m else None


def clean_cell(text: str) -> str:
    t = strip_refs(text)
    t = re.sub(r"\{\{Coordinate[^}]*\}\}", "", t)
    t = re.sub(r"\{\{[^{}]*\}\}", "", t)
    t = re.sub(r"\[\[([^\]|]+)\|([^\]]+)\]\]", r"\2", t)
    t = re.sub(r"\[\[([^\]]+)\]\]", r"\1", t)
    t = re.sub(r"<br\s*/?>", " ", t)
    t = re.sub(r"<[^>]+>", "", t)
    t = t.replace("&shy;", "").replace("&nbsp;", " ").replace("'''", "").replace("''", "")
    t = re.sub(r'^\s*align="?\w+"?\s*\|', "", t)
    return re.sub(r"\s+", " ", t).strip()


def parse_coordinate(text: str) -> tuple[float, float] | None:
    m = re.search(r"NS=([\d.]+)\s*\|\s*EW=([\d.]+)", text)
    if not m:
        return None
    return float(m.group(1)), float(m.group(2))


def parse_wikitables(wikitext: str) -> list[dict[str, Any]]:
    """Geeft per tabel {'headers': [...], 'rows': [[rawcell,...], ...]} terug."""
    tables: list[dict[str, Any]] = []
    for m in re.finditer(r"\{\|.*?\n\|\}", wikitext, flags=re.S):
        block = m.group(0)
        start = m.start()
        heading = ""
        for h in re.finditer(r"^==+\s*(.*?)\s*==+\s*$", wikitext[:start], flags=re.M):
            heading = h.group(1)
        headers: list[str] = []
        rows: list[list[str]] = []
        for chunk in re.split(r"\n\|-[^\n]*", block):
            lines = chunk.split("\n")
            cells: list[str] = []
            is_header = False
            for line in lines:
                if line.startswith("{|") or line.startswith("|}") or line.startswith("|+"):
                    continue
                if line.startswith("!"):
                    is_header = True
                    for part in line[1:].split("!!"):
                        cells.append(part)
                elif line.startswith("|"):
                    for part in line[1:].split("||"):
                        cells.append(part)
                elif cells:
                    cells[-1] += "\n" + line
            if not cells:
                continue
            if is_header and not headers:
                headers = [clean_cell(c).lower() for c in cells]
            elif not is_header:
                rows.append(cells)
        tables.append({"heading": heading, "headers": headers, "rows": rows})
    return tables


def header_index(headers: list[str], *needles: str) -> int | None:
    for i, h in enumerate(headers):
        hn = norm(h).replace(" ", "")
        if any(n in hn for n in needles):
            return i
    return None


def fetch_revision(title: str) -> dict[str, Any]:
    data = http_json(
        WIKI_API,
        {
            "action": "query",
            "prop": "revisions",
            "titles": title,
            "rvprop": "ids|timestamp|content",
            "rvslots": "main",
            "format": "json",
            "formatversion": "2",
        },
    )
    page = data["query"]["pages"][0]
    rev = page["revisions"][0]
    return {
        "title": page["title"],
        "revid": rev["revid"],
        "timestamp": rev["timestamp"],
        "content": rev["slots"]["main"]["content"],
    }


def wiki_url(title: str) -> str:
    return "https://de.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))


def load_mva_list() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    rev = fetch_revision(MVA_LIST_TITLE)
    rows_out: list[dict[str, Any]] = []
    for table in parse_wikitables(rev["content"]):
        hd = table["headers"]
        if header_index(hd, "kwname") is None:
            continue
        decommissioned = "stilllegung" in "".join(norm(h).replace(" ", "") for h in hd)
        ix = {
            "name": header_index(hd, "kwname"),
            "lines": header_index(hd, "zahlderlinien"),
            "tpd": header_index(hd, "durchsatz"),
            "mwth": header_index(hd, "thermische"),
            "mwel": header_index(hd, "elektrische"),
            "chimney": header_index(hd, "schornstein"),
            "site": header_index(hd, "standort"),
            "state": header_index(hd, "bundesland"),
            "coord": header_index(hd, "koordinaten"),
            "year": header_index(hd, "inbetriebnahme"),
            "closed": header_index(hd, "stilllegung"),
            "operator": header_index(hd, "betreiber"),
            "remarks": header_index(hd, "bemerkungen"),
        }

        def cell(row: list[str], key: str) -> str:
            i = ix[key]
            return row[i] if i is not None and i < len(row) else ""

        for row in table["rows"]:
            raw_name = cell(row, "name")
            name = clean_cell(raw_name)
            if not name:
                continue
            article = first_link_target(raw_name)
            coord = parse_coordinate(cell(row, "coord"))
            remarks = clean_cell(cell(row, "remarks"))
            tpa_match = re.search(r"([\d.]{5,})\s*t\s*/\s*a", remarks)
            rows_out.append(
                {
                    "table": "decommissioned" if decommissioned else "active",
                    "name": name,
                    "article": article if article and len(article) > 6 else None,
                    "lines": parse_number(clean_cell(cell(row, "lines"))),
                    "tonsPerDay": parse_number(clean_cell(cell(row, "tpd"))),
                    "tonsPerYearRemark": parse_number(tpa_match.group(1)) if tpa_match else None,
                    "mwTh": parse_number(clean_cell(cell(row, "mwth"))),
                    "mwEl": parse_number(clean_cell(cell(row, "mwel"))),
                    "chimneyM": parse_number(clean_cell(cell(row, "chimney"))),
                    "site": clean_cell(cell(row, "site")),
                    "state": clean_cell(cell(row, "state")),
                    "lat": coord[0] if coord else None,
                    "lon": coord[1] if coord else None,
                    "year": parse_year(clean_cell(cell(row, "year"))),
                    "closedYear": parse_year(clean_cell(cell(row, "closed"))) if ix["closed"] is not None else None,
                    "operator": clean_cell(cell(row, "operator")),
                    "remarks": remarks,
                }
            )
    meta = {
        "id": "wiki_mva_list",
        "label": f"Wikipedia DE — {rev['title']}",
        "organization": "Wikipedia (DE), CC BY-SA 4.0",
        "url": wiki_url(rev["title"]),
        "permalink": f"https://de.wikipedia.org/w/index.php?oldid={rev['revid']}",
        "revisionId": rev["revid"],
        "revisionTimestamp": rev["timestamp"],
        "retrievedAt": NOW_ISO,
        "license": "CC BY-SA 4.0",
        "rowCount": len(rows_out),
    }
    return rows_out, meta


def load_ebs_table() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    rev = fetch_revision(EBS_ARTICLE_TITLE)
    rows_out: list[dict[str, Any]] = []
    for table in parse_wikitables(rev["content"]):
        hd = table["headers"]
        if header_index(hd, "kapazitaet") is None or header_index(hd, "standort") is None:
            continue
        ix = {
            "name": header_index(hd, "name"),
            "site": header_index(hd, "standort"),
            "firing": header_index(hd, "feuerung"),
            "tpa": header_index(hd, "kapazitaet"),
            "year": header_index(hd, "inbetrieb"),
            "operator": header_index(hd, "betreiber"),
        }

        def cell(row: list[str], key: str) -> str:
            i = ix[key]
            return row[i] if i is not None and i < len(row) else ""

        for row in table["rows"]:
            raw_name = cell(row, "name")
            name = clean_cell(raw_name)
            if not name:
                continue
            article = first_link_target(raw_name)
            raw_site = cell(row, "site")
            rows_out.append(
                {
                    "table": "ebs",
                    "name": name,
                    "article": article,
                    "site": clean_cell(raw_site),
                    "siteArticle": first_link_target(raw_site),
                    "firing": clean_cell(cell(row, "firing")),
                    "tonsPerYear": parse_number(clean_cell(cell(row, "tpa"))),
                    "year": parse_year(clean_cell(cell(row, "year"))),
                    "operator": clean_cell(cell(row, "operator")),
                    "lat": None,
                    "lon": None,
                }
            )
    meta = {
        "id": "wiki_ebs_table",
        "label": f"Wikipedia DE — {rev['title']} (Ausgeführte Anlagen)",
        "organization": "Wikipedia (DE), CC BY-SA 4.0",
        "url": wiki_url(rev["title"]) + "#Ausgeführte_Anlagen",
        "permalink": f"https://de.wikipedia.org/w/index.php?oldid={rev['revid']}",
        "revisionId": rev["revid"],
        "revisionTimestamp": rev["timestamp"],
        "retrievedAt": NOW_ISO,
        "license": "CC BY-SA 4.0",
        "rowCount": len(rows_out),
    }
    return rows_out, meta


# ---------------------------------------------------------------------------
# Matching dataset <-> Wikipedia-rijen
# ---------------------------------------------------------------------------


def distinct_name_sim(plant: dict[str, Any], row: dict[str, Any]) -> float:
    """Naamgelijkenis zonder de stadsnaam: 'Berlin-Gradestraße' mag niet op 'Berlin-Marzahn' matchen."""
    city_toks = tokens(plant["city"]) | tokens(row.get("site", ""))
    ta = tokens(plant["name"]) - city_toks
    tb = tokens(row["name"]) - city_toks
    if not ta and not tb:
        return 1.0  # beide namen zijn 'generiek type + stad'
    if not ta or not tb:
        return 0.5
    return len(ta & tb) / min(len(ta), len(tb))


def match_score(plant: dict[str, Any], row: dict[str, Any]) -> tuple[float, float | None]:
    name_sim = token_sim(plant["name"], row["name"])
    distinct = distinct_name_sim(plant, row)
    city_norm = norm(plant["city"]).split(" ")[0]
    site_raw = row.get("site", "") + " " + (row.get("siteArticle") or "")
    site_text = norm(site_raw + " " + row["name"])
    city_hit = (bool(city_norm) and city_norm in site_text) or bool(tokens(plant["name"]) & tokens(site_raw))
    dist = None
    if row.get("lat") is not None:
        dist = haversine_m(plant["lat"], plant["lon"], row["lat"], row["lon"])
        if dist > 6000 and not (city_hit and dist < 15000):
            return 0.0, dist
        if dist > 3000 and distinct < 0.5:
            return 0.0, dist
        if row["table"] == "decommissioned" and distinct < 0.5 and dist > 1500:
            return 0.0, dist
        score = name_sim * 1.5 + (1 if city_hit else 0) + max(0.0, 1 - dist / 6000) * 1.5
    else:
        # Zonder coördinaten: de hoofdplaats van de rij moet echt de stad zijn (niet 'Rüdersdorf bei Berlin' voor Berlin)
        site_toks = tokens(site_raw)
        site_primary = norm(row.get("siteArticle") or row.get("site", "")).split(" ")[0] if site_raw.strip() else ""
        strict_hit = (bool(city_norm) and city_norm == site_primary) or (bool(site_toks) and site_toks <= tokens(plant["name"]))
        if not strict_hit:
            return 0.0, None
        score = name_sim * 1.5 + 1
    if plant["category"] == "EBS" and row["table"] == "ebs":
        score += 0.4
    return score, dist


def assign_matches(plants: list[dict[str, Any]], rows: list[dict[str, Any]]) -> dict[str, tuple[dict[str, Any], float, float | None]]:
    candidates: list[tuple[float, str, int, float | None]] = []
    for p in plants:
        for i, r in enumerate(rows):
            s, d = match_score(p, r)
            if s >= 1.2:
                candidates.append((s, p["id"], i, d))
    candidates.sort(key=lambda c: -c[0])
    used_rows: set[int] = set()
    out: dict[str, tuple[dict[str, Any], float, float | None]] = {}
    for s, pid, i, d in candidates:
        if pid in out or i in used_rows:
            continue
        out[pid] = (rows[i], s, d)
        used_rows.add(i)
    return out


# ---------------------------------------------------------------------------
# Wikipedia-artikelen + Wikidata
# ---------------------------------------------------------------------------


def title_from_wiki_url(url: str | None) -> str | None:
    if not url or "/wiki/" not in url:
        return None
    return urllib.parse.unquote(url.split("/wiki/", 1)[1]).split("#")[0].replace("_", " ")


def check_wiki_titles(titles: list[str]) -> dict[str, dict[str, Any]]:
    """Retourneert {opgevraagde titel: {exists, finalTitle, qid}} via redirects + pageprops."""
    result: dict[str, dict[str, Any]] = {}
    uniq = sorted(set(t for t in titles if t))
    for i in range(0, len(uniq), 40):
        batch = uniq[i : i + 40]
        data = http_json(
            WIKI_API,
            {
                "action": "query",
                "titles": "|".join(batch),
                "redirects": "1",
                "prop": "pageprops|info",
                "ppprop": "wikibase_item",
                "format": "json",
                "formatversion": "2",
            },
            pause=0.3,
        )
        q = data.get("query", {})
        alias: dict[str, str] = {}
        for n in q.get("normalized", []):
            alias[n["from"]] = n["to"]
        redirects = {r["from"]: r["to"] for r in q.get("redirects", [])}
        pages = {p["title"]: p for p in q.get("pages", [])}
        for t in batch:
            t1 = alias.get(t, t)
            t2 = redirects.get(t1, t1)
            page = pages.get(t2)
            exists = bool(page) and not page.get("missing") and not page.get("invalid")
            result[t] = {
                "exists": exists,
                "finalTitle": t2 if exists else None,
                "qid": (page or {}).get("pageprops", {}).get("wikibase_item") if exists else None,
            }
    return result


def fetch_wikidata(qids: list[str]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    uniq = sorted(set(q for q in qids if q))
    for i in range(0, len(uniq), 45):
        batch = uniq[i : i + 45]
        data = http_json(
            WIKIDATA_API,
            {
                "action": "wbgetentities",
                "ids": "|".join(batch),
                "props": "claims|labels",
                "languages": "de|en",
                "format": "json",
            },
            pause=0.3,
        )
        for qid, ent in data.get("entities", {}).items():
            claims = ent.get("claims", {})

            def first_value(prop: str) -> Any:
                for c in claims.get(prop, []):
                    dv = c.get("mainsnak", {}).get("datavalue")
                    if dv:
                        return dv.get("value")
                return None

            coord = first_value("P625")
            inception = first_value("P571")
            capacity = first_value("P2109")
            cap_mw = None
            if isinstance(capacity, dict):
                amount = float(capacity.get("amount", "0"))
                unit = capacity.get("unit", "")
                if unit.endswith("Q6982035"):  # megawatt
                    cap_mw = amount
                elif unit.endswith("Q3194304"):  # kilowatt
                    cap_mw = amount / 1000
            label = (ent.get("labels", {}).get("de") or ent.get("labels", {}).get("en") or {}).get("value")
            out[qid] = {
                "id": qid,
                "url": f"https://www.wikidata.org/wiki/{qid}",
                "label": label,
                "lat": coord.get("latitude") if isinstance(coord, dict) else None,
                "lon": coord.get("longitude") if isinstance(coord, dict) else None,
                "inceptionYear": parse_year(inception.get("time", "")) if isinstance(inception, dict) else None,
                "capacityMW": cap_mw,
            }
    return out


# ---------------------------------------------------------------------------
# Photon (OSM)
# ---------------------------------------------------------------------------

OSM_TYPES = {"N": "node", "W": "way", "R": "relation"}


def photon_lookup(plant: dict[str, Any]) -> dict[str, Any] | None:
    queries = [f"{plant['name']} {plant['city']}"]
    if plant["category"] == "EBS":
        queries.append(f"Kraftwerk {plant['city']}")
    else:
        queries.append(f"Müllheizkraftwerk {plant['city']}")
        queries.append(f"Müllverbrennungsanlage {plant['city']}")
    best: tuple[float, dict[str, Any]] | None = None
    for q in queries:
        url = (
            PHOTON_API
            + "?"
            + urllib.parse.urlencode({"q": q, "lat": plant["lat"], "lon": plant["lon"], "limit": 8})
        )
        try:
            data = http_json(url, retries=3, pause=1.0)
        except RuntimeError:
            continue
        for feat in data.get("features", []):
            props = feat.get("properties", {})
            if (props.get("countrycode") or "DE").upper() != "DE":
                continue
            key, val = props.get("osm_key", ""), props.get("osm_value", "")
            name = props.get("name", "") or ""
            # Alleen echte installatie-objecten: een stadsnaam alleen (bv. 'Augsburg Hauptbahnhof') telt niet
            name_l = norm(name)
            if key in ("highway", "railway", "public_transport", "amenity", "shop", "office", "place", "tourism", "leisure", "boundary", "information") and val != "waste_disposal":
                continue  # bushaltes, straten ('Am Kraftwerk'), bedrijfsbureaus, repair cafés ...
            if val in ("meadow", "farmland", "grass", "forest"):
                continue  # bushaltes, straten ('Am Kraftwerk'), bedrijfsbureaus, repair cafés ...
            if re.match(r"^(ehem|geplant|am |an der |zum )", name_l):
                continue  # voormalige / geplande installaties en straatnamen
            plant_word = any(
                w in name_l
                for w in ("kraftwerk", "verbrennung", "mhkw", "mva", "abfall", "muell", "ebs", "trea", "raba", "verwertung", "tev", "zre")
            )
            typed = key == "power" or val in ("plant", "works", "chimney", "waste_disposal")
            if not (typed or plant_word):
                continue
            lon, lat = feat["geometry"]["coordinates"]
            d = haversine_m(plant["lat"], plant["lon"], lat, lon)
            if d > 6000:
                continue
            score = (2.0 if key == "power" else 0.0) + token_sim(name, plant["name"]) * 2 + max(0.0, 1 - d / 6000)
            if any(w in name_l for w in ("kraftwerk", "verbrennung", "mhkw", "mva", "muell", "abfall")):
                score += 1.0
            if best is None or score > best[0]:
                osm_type = OSM_TYPES.get(props.get("osm_type", ""), "node")
                best = (
                    score,
                    {
                        "osmType": osm_type,
                        "osmId": props.get("osm_id"),
                        "url": f"https://www.openstreetmap.org/{osm_type}/{props.get('osm_id')}",
                        "key": key,
                        "value": val,
                        "name": name,
                        "lat": round(lat, 6),
                        "lon": round(lon, 6),
                        "distanceM": round(d),
                        "extent": props.get("extent"),
                    },
                )
        if best and best[0] >= 3.0:
            break
    return best[1] if best and best[0] >= 1.5 else None


# ---------------------------------------------------------------------------
# Overpass (optioneel): echte contouren voor de 3D-weergave
# ---------------------------------------------------------------------------


def overpass_outlines(lat: float, lon: float) -> dict[str, Any] | None:
    q = f"""
    [out:json][timeout:40];
    (
      way(around:320,{lat},{lon})["building"];
      way(around:320,{lat},{lon})["power"="plant"];
      nwr(around:320,{lat},{lon})["man_made"~"^(chimney|cooling_tower|storage_tank|silo)$"];
    );
    out tags geom;
    """
    for ep in OVERPASS_ENDPOINTS:
        try:
            return http_json(ep, {"data": q}, retries=2, pause=1.5)
        except RuntimeError:
            continue
    return None


def to_local(lat: float, lon: float, ref_lat: float, ref_lon: float) -> tuple[float, float]:
    x = (lon - ref_lon) * 111412.84 * math.cos(math.radians(ref_lat))
    z = -(lat - ref_lat) * 111132.92
    return round(x, 1), round(z, 1)


def parse_height(tags: dict[str, str]) -> float | None:
    raw = tags.get("height")
    if raw:
        v = parse_number(raw.replace(",", "."))
        if v and 2 <= v <= 350:
            return v
    lv = tags.get("building:levels")
    if lv:
        v = parse_number(lv)
        if v:
            return round(v * 3.8, 1)
    return None


def build_outlines(plant: dict[str, Any], payload: dict[str, Any]) -> dict[str, Any]:
    ref_lat, ref_lon = plant["lat"], plant["lon"]
    features: list[dict[str, Any]] = []
    for el in payload.get("elements", []):
        tags = el.get("tags", {})
        kind = "building"
        if tags.get("power") == "plant":
            kind = "plant_boundary"
        mm = tags.get("man_made", "")
        if mm in ("chimney", "cooling_tower", "storage_tank", "silo"):
            kind = mm
        if el["type"] == "node":
            x, z = to_local(el["lat"], el["lon"], ref_lat, ref_lon)
            features.append({"kind": kind, "osmId": f"node/{el['id']}", "points": [[x, z]], "heightM": parse_height(tags), "name": tags.get("name", "")})
        elif "geometry" in el:
            pts = [list(to_local(g["lat"], g["lon"], ref_lat, ref_lon)) for g in el["geometry"]]
            features.append({"kind": kind, "osmId": f"{el['type']}/{el['id']}", "points": pts, "heightM": parse_height(tags), "name": tags.get("name", "")})
    return {"retrievedAt": NOW_ISO, "features": features}


# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------


def rel_status(claimed: float, observed: float, ok: float, plausible: float) -> str:
    if observed <= 0:
        return "plausibel"
    dev = abs(claimed - observed) / observed
    return "bevestigd" if dev <= ok else "plausibel" if dev <= plausible else "afwijkend"


def fmt_int(n: float) -> str:
    return f"{int(round(n)):,}".replace(",", ".")


def dist_status(d: float) -> str:
    return "bevestigd" if d <= 600 else "plausibel" if d <= 2000 else "afwijkend"


def build_checks(
    plant: dict[str, Any],
    row: dict[str, Any] | None,
    row_src: dict[str, Any] | None,
    row_dist: float | None,
    osm: dict[str, Any] | None,
    wiki_link: dict[str, Any],
    article_info: dict[str, Any] | None,
    wd: dict[str, Any] | None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    checks: list[dict[str, Any]] = []
    facts: list[dict[str, Any]] = []

    def add(
        field: str,
        label: str,
        claimed: str,
        observed: str,
        status: str,
        source_id: str,
        url: str,
        detail: str = "",
        observed_value: Any = None,
        observed_kind: str | None = None,
    ) -> None:
        check: dict[str, Any] = {
            "field": field, "label": label, "claimed": claimed, "observed": observed, "status": status,
            "sourceId": source_id, "url": url, "detail": detail,
        }
        # Machine-leesbare waarneming voor de correctielaag in build_dataset_de.py.
        # observedKind: 'direct' = letterlijk in de bron; 'afgeleid' = door ons omgerekend (bv. t/dag -> t/jaar).
        if observed_value is not None:
            check["observedValue"] = observed_value
            check["observedKind"] = observed_kind or "direct"
        checks.append(check)

    if row is not None and row_src is not None:
        sid, surl = row_src["id"], row_src["permalink"]
        ref = f"rij “{row['name']}”"
        if row_dist is not None:
            add("coordinates", "Ligging (GPS)", f"{plant['lat']:.4f}, {plant['lon']:.4f}", f"{row['lat']:.4f}, {row['lon']:.4f}",
                dist_status(row_dist), sid, surl, f"Afstand {fmt_int(row_dist)} m tot coördinaat in {ref}",
                observed_value=[round(row["lat"], 5), round(row["lon"], 5)])
        closed = row.get("closedYear")
        is_successor = bool(
            row["table"] == "decommissioned" and closed and plant.get("commissioningYear") and plant["commissioningYear"] > closed
        )
        if is_successor:
            # Andere installatie op dezelfde locatie: alleen ligging + status zijn vergelijkbaar
            row = {**row, "lines": None, "tonsPerDay": None, "tonsPerYearRemark": None, "mwEl": None, "mwTh": None,
                   "year": None, "operator": "", "state": "", "chimneyM": None}
        if row.get("lines"):
            add("incinerationLines", "Verbrandingslijnen", str(plant["incinerationLines"]), str(int(row["lines"])),
                "bevestigd" if int(row["lines"]) == plant["incinerationLines"] else "afwijkend", sid, surl, ref,
                observed_value=int(row["lines"]))
        tpa_obs: float | None = None
        tpa_detail = ""
        tpa_kind = "direct"
        if row.get("tonsPerYear"):
            tpa_obs, tpa_detail = row["tonsPerYear"], f"Capaciteit t/a in {ref}"
        elif row.get("tonsPerYearRemark"):
            tpa_obs, tpa_detail = row["tonsPerYearRemark"], f"Bemerkung in {ref}"
        elif row.get("tonsPerDay"):
            tpa_obs = row["tonsPerDay"] * 333  # ~8000 bedrijfsuren per jaar
            tpa_detail = f"{fmt_int(row['tonsPerDay'])} t/dag × 333 bedrijfsdagen (≈8000 h) uit {ref}"
            tpa_kind = "afgeleid"
        if tpa_obs:
            add("throughputTonsPerYear", "Doorzet (t/j)", fmt_int(plant["throughputTonsPerYear"]), f"≈ {fmt_int(tpa_obs)}",
                rel_status(plant["throughputTonsPerYear"], tpa_obs, 0.15, 0.35), sid, surl, tpa_detail,
                observed_value=int(round(tpa_obs)), observed_kind=tpa_kind)
        if row.get("mwEl") and plant.get("powerElectricalMW") is not None:
            add("powerElectricalMW", "Elektrisch vermogen", f"{plant['powerElectricalMW']} MW", f"{row['mwEl']:g} MW",
                rel_status(plant["powerElectricalMW"], row["mwEl"], 0.15, 0.35), sid, surl, ref,
                observed_value=float(row["mwEl"]))
        if row.get("mwTh") and plant.get("powerThermalMW") is not None:
            # De Wikipedia-kolom 'erzeugte thermische Leistung' is per rij óf nuttige warmte óf
            # vuurhaardvermogen (Feuerungswärmeleistung). Vergelijk daarom onder beide lezingen:
            #  - als nuttige warmte: zelfde grootheid, ±15 % / ±35 %;
            #  - als vuurhaardvermogen: energiebalans  P_el + Q_th <= Q_vuur <= (P_el + Q_th) / 0.6
            #    (totaalrendement van een WKK-afvalcentrale ligt tussen ~60 % en 100 %).
            th_claim = float(plant["powerThermalMW"])
            el_claim = float(plant.get("powerElectricalMW") or 0.0)
            obs = float(row["mwTh"])
            as_heat = rel_status(th_claim, obs, 0.15, 0.35)
            out = th_claim + el_claim
            as_firing = "bevestigd" if out <= obs <= out / 0.6 else "afwijkend"
            if as_heat == "bevestigd":
                status, why = "bevestigd", "gelezen als nuttige warmte: komt overeen"
            elif as_firing == "bevestigd":
                status, why = "bevestigd", (
                    f"gelezen als vuurhaardvermogen: P_el + Q_th = {out:g} MW past binnen {obs:g} MW "
                    f"(totaalrendement {out / obs:.0%})"
                )
            elif as_heat == "plausibel":
                status, why = "plausibel", "gelezen als nuttige warmte: afwijking 15–35 %"
            else:
                status, why = "afwijkend", (
                    f"past niet als nuttige warmte én niet als vuurhaardvermogen "
                    f"(P_el + Q_th = {out:g} MW t.o.v. {obs:g} MW)"
                )
            add("powerThermalMW", "Thermisch vermogen", f"{plant['powerThermalMW']} MW", f"{row['mwTh']:g} MW",
                status, sid, surl, f"{ref}; {why}", observed_value=obs)
        if row.get("year") and plant.get("commissioningYear"):
            dy = abs(row["year"] - plant["commissioningYear"])
            add("commissioningYear", "Inbedrijfname", str(plant["commissioningYear"]), str(row["year"]),
                "bevestigd" if dy <= 1 else "plausibel" if dy <= 5 else "afwijkend", sid, surl, ref,
                observed_value=int(row["year"]))
        if row.get("operator"):
            sim = token_sim(plant["operator"], row["operator"])
            add("operator", "Exploitant", plant["operator"], row["operator"],
                "bevestigd" if sim >= 0.5 else "plausibel" if sim > 0 else "afwijkend", sid, surl, ref,
                observed_value=row["operator"])
        if row.get("state"):
            add("bundesland", "Bundesland", plant["bundesland"], row["state"],
                "bevestigd" if norm(row["state"]) == norm(plant["bundesland"]) else "afwijkend", sid, surl, ref)
        if row["table"] == "decommissioned":
            closed = row.get("closedYear")
            successor = bool(closed and plant.get("commissioningYear") and plant["commissioningYear"] > closed)
            add("operatingStatus", "Bedrijfsstatus", f"In bedrijf (sinds {plant.get('commissioningYear')})",
                f"Voorganger stilgelegd {closed}" if successor else f"Stilgelegd {closed or ''}".strip(),
                "plausibel" if successor else "afwijkend", sid, surl,
                (f"Oude installatie op deze locatie staat in ‘Stillgelegte Anlagen’ ({ref}); dataset beschrijft de opvolger"
                 if successor else f"Staat in tabel ‘Stillgelegte Anlagen’: {ref}"))
        elif row["table"] == "active":
            add("operatingStatus", "Bedrijfsstatus", "In bedrijf", "In bedrijf (actieve lijst)", "bevestigd", sid, surl, ref)
        if row.get("chimneyM"):
            facts.append({"label": "Schoorsteenhoogte", "value": f"{row['chimneyM']:g} m", "sourceId": sid, "url": surl,
                          "key": "stackHeightM", "numericValue": float(row["chimneyM"])})
        if row.get("tonsPerDay"):
            facts.append({"label": "Doorzet per dag", "value": f"{fmt_int(row['tonsPerDay'])} t/dag", "sourceId": sid, "url": surl})
        if row.get("firing"):
            facts.append({"label": "Vuurhaardtype", "value": row["firing"], "sourceId": sid, "url": surl})
        if row.get("remarks"):
            facts.append({"label": "Opmerking (Wikipedia)", "value": row["remarks"][:220], "sourceId": sid, "url": surl})

    if osm is not None:
        add("coordinatesOsm", "Ligging (OSM-object)", f"{plant['lat']:.4f}, {plant['lon']:.4f}", f"{osm['lat']:.4f}, {osm['lon']:.4f}",
            dist_status(osm["distanceM"]), "osm_photon", osm["url"],
            f"{osm['key']}={osm['value']} “{osm['name'] or '—'}” op {fmt_int(osm['distanceM'])} m")

    # Wikipedia-link uit de dataset
    claimed_title = title_from_wiki_url(plant.get("wikipediaUrl"))
    if claimed_title:
        info = wiki_link.get(claimed_title, {"exists": False})
        is_list = claimed_title == MVA_LIST_TITLE
        if info.get("exists") and not is_list:
            add("wikipediaUrl", "Wikipedia-artikel", claimed_title, info["finalTitle"], "bevestigd", "wiki_api",
                wiki_url(info["finalTitle"]), "Artikel bestaat (API-controle, redirects gevolgd)")
        elif info.get("exists") and is_list:
            better = article_info["finalTitle"] if article_info and article_info.get("exists") else None
            add("wikipediaUrl", "Wikipedia-artikel", "Algemene lijstpagina", better or "Geen eigen artikel gevonden",
                "plausibel", "wiki_api", wiki_url(better) if better else wiki_url(claimed_title),
                "Dataset linkt naar de verzamellijst" + (" — er bestaat een eigen artikel" if better else ""))
        else:
            better = article_info["finalTitle"] if article_info and article_info.get("exists") else None
            add("wikipediaUrl", "Wikipedia-artikel", claimed_title, better or "Artikel bestaat niet",
                "afwijkend", "wiki_api", wiki_url(better) if better else plant.get("wikipediaUrl", ""),
                "Gelinkte pagina bestaat niet op de.wikipedia.org" + (f"; juist artikel: {better}" if better else ""))

    if wd is not None:
        if wd.get("lat") is not None:
            d = haversine_m(plant["lat"], plant["lon"], wd["lat"], wd["lon"])
            add("coordinatesWikidata", "Ligging (Wikidata P625)", f"{plant['lat']:.4f}, {plant['lon']:.4f}",
                f"{wd['lat']:.4f}, {wd['lon']:.4f}", dist_status(d), "wikidata", wd["url"], f"Afstand {fmt_int(d)} m")
        if wd.get("inceptionYear") and plant.get("commissioningYear") and not any(c["field"] == "commissioningYear" for c in checks):
            dy = abs(wd["inceptionYear"] - plant["commissioningYear"])
            add("commissioningYear", "Inbedrijfname", str(plant["commissioningYear"]), str(wd["inceptionYear"]),
                "bevestigd" if dy <= 1 else "plausibel" if dy <= 5 else "afwijkend", "wikidata", wd["url"], "Wikidata P571")
        if wd.get("capacityMW"):
            facts.append({"label": "Geïnstalleerd vermogen (Wikidata)", "value": f"{wd['capacityMW']:g} MW", "sourceId": "wikidata", "url": wd["url"]})

    return checks, facts


def strong_match(
    plant: dict[str, Any],
    row: dict[str, Any],
    dist: float | None,
    osm: dict[str, Any] | None,
    wd: dict[str, Any] | None,
) -> bool:
    """
    Is de tabelrij betrouwbaar genoeg om dataset-waarden mee te corrigeren?
    - alleen rijen van installaties in bedrijf (niet de tabel 'Stillgelegte Anlagen');
    - met coördinaat: binnen 2 km, of verder weg maar dan bevestigd door Wikidata of OSM
      (binnen 600 m van de rij-coördinaat) — dan ligt de fout aantoonbaar in de dataset;
    - zonder coördinaat (EBS-tabel): de hoofdplaats van de rij moet exact de stad zijn.
    """
    if row["table"] == "decommissioned":
        return False
    if dist is not None:
        if dist <= 2000:
            return True
        # OSM telt alleen als echt installatie-object (power=*), niet als generiek landuse-vlak
        osm_obj = osm if osm and osm.get("key") == "power" else None
        for other in (wd, osm_obj):
            if other and other.get("lat") is not None and other.get("lon") is not None:
                if haversine_m(row["lat"], row["lon"], other["lat"], other["lon"]) <= 600:
                    return True
        return False
    city = norm(plant["city"]).split(" ")[0]
    site = norm(row.get("siteArticle") or row.get("site", "")).split(" ")
    return bool(city) and bool(site) and site[0] == city


def summarize(checks: list[dict[str, Any]]) -> dict[str, Any]:
    c = sum(1 for x in checks if x["status"] == "bevestigd")
    p = sum(1 for x in checks if x["status"] == "plausibel")
    a = sum(1 for x in checks if x["status"] == "afwijkend")
    total = len(checks)
    return {"confirmed": c, "plausible": p, "deviating": a, "total": total, "ratio": round((c + 0.5 * p) / total, 3) if total else 0.0}


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def main() -> int:
    global REFRESH
    ap = argparse.ArgumentParser(description="Verzamel bewijs uit echte bronnen per centrale.")
    ap.add_argument("--refresh", action="store_true", help="Negeer cache en haal alles opnieuw op")
    ap.add_argument("--no-photon", action="store_true", help="Sla de OSM/Photon-stap over")
    ap.add_argument("--overpass", action="store_true", help="Haal ook OSM-contouren op via Overpass")
    args = ap.parse_args()
    REFRESH = args.refresh

    plants: list[dict[str, Any]] = json.loads(PLANTS_PATH.read_text(encoding="utf-8"))
    print(f"{len(plants)} centrales geladen.", flush=True)

    mva_rows, mva_meta = load_mva_list()
    ebs_rows, ebs_meta = load_ebs_table()
    print(f"Wikipedia: {len(mva_rows)} MVA-rijen (rev {mva_meta['revisionId']}), {len(ebs_rows)} EBS-rijen (rev {ebs_meta['revisionId']}).", flush=True)

    all_rows = mva_rows + ebs_rows
    matches = assign_matches(plants, all_rows)
    print(f"Gekoppeld aan een Wikipedia-tabelrij: {len(matches)}/{len(plants)}", flush=True)

    # Wikipedia-titels: dataset-links + artikelen uit gekoppelde rijen
    claimed_titles = [title_from_wiki_url(p.get("wikipediaUrl")) for p in plants]
    row_articles = [m[0].get("article") for m in matches.values()]
    # Ook de oorspronkelijke artikeltitels uit de bron van de dataset (RAW), zodat build_dataset_de.py
    # zijn linkkeuze op het bestaan van díe titels baseert en niet op de uitkomst van de vorige run.
    from build_dataset_de import WIKI_ARTICLES_BY_CITY_OR_NAME  # noqa: E402 (zelfde scripts-map)

    raw_titles = [a.replace("_", " ") for a in WIKI_ARTICLES_BY_CITY_OR_NAME.values()]
    wiki_info = check_wiki_titles([t for t in claimed_titles + row_articles + raw_titles if t])
    existing = sum(1 for t in claimed_titles if t and wiki_info.get(t, {}).get("exists"))
    print(f"Wikipedia-links in dataset die echt bestaan: {existing}/{len(plants)}", flush=True)

    qids: list[str] = []
    for p in plants:
        t = title_from_wiki_url(p.get("wikipediaUrl"))
        if t and t != MVA_LIST_TITLE and wiki_info.get(t, {}).get("qid"):
            qids.append(wiki_info[t]["qid"])
        m = matches.get(p["id"])
        if m and m[0].get("article") and wiki_info.get(m[0]["article"], {}).get("qid"):
            qids.append(wiki_info[m[0]["article"]]["qid"])
    wikidata = fetch_wikidata(qids)
    print(f"Wikidata-items opgehaald: {len(wikidata)}", flush=True)

    osm_hits: dict[str, dict[str, Any] | None] = {}
    if not args.no_photon:
        for idx, p in enumerate(plants, 1):
            osm_hits[p["id"]] = photon_lookup(p)
            if idx % 20 == 0:
                print(f"  Photon/OSM: {idx}/{len(plants)}", flush=True)
        print(f"OSM-object gevonden via Photon: {sum(1 for v in osm_hits.values() if v)}/{len(plants)}", flush=True)

    out_plants: dict[str, Any] = {}
    for p in plants:
        m = matches.get(p["id"])
        row, score, dist = (m if m else (None, 0.0, None))
        row_src = None
        if row is not None:
            row_src = ebs_meta if row["table"] == "ebs" else mva_meta
        article_info = wiki_info.get(row["article"]) if row and row.get("article") else None

        claimed_title = title_from_wiki_url(p.get("wikipediaUrl"))
        qid = None
        if claimed_title and claimed_title != MVA_LIST_TITLE:
            qid = wiki_info.get(claimed_title, {}).get("qid")
        if not qid and article_info:
            qid = article_info.get("qid")
        wd = wikidata.get(qid) if qid else None

        osm = osm_hits.get(p["id"])
        checks, facts = build_checks(p, row, row_src, dist, osm, wiki_info, article_info, wd)
        # Een waarde die de build uit deze bron heeft gecorrigeerd, is 'bevestigd' omdat ze nu uit de bron kómt —
        # markeer dat expliciet zodat de UI dat onderscheidt van een claim die vanaf het begin klopte.
        applied = {c["field"]: c for c in p.get("corrections", []) if c.get("status") == "toegepast"}
        for c in checks:
            corr = applied.get(c["field"])
            if corr is not None and c["sourceId"] == corr.get("sourceId"):
                c["correctedFrom"] = corr["fromDisplay"]
                c["detail"] = (c["detail"] + "; " if c["detail"] else "") + f"gecorrigeerd uit deze bron (dataset had {corr['fromDisplay']})"

        verified_article = None
        if claimed_title and claimed_title != MVA_LIST_TITLE and wiki_info.get(claimed_title, {}).get("exists"):
            verified_article = wiki_info[claimed_title]["finalTitle"]
        elif article_info and article_info.get("exists"):
            verified_article = article_info["finalTitle"]

        out_plants[p["id"]] = {
            "plantId": p["id"],
            "wikiListMatch": (
                {
                    "sourceId": row_src["id"],
                    "table": row["table"],
                    "rowName": row["name"],
                    "matchScore": round(score, 2),
                    "distanceM": round(dist) if dist is not None else None,
                    "lat": row.get("lat"),
                    "lon": row.get("lon"),
                    "strongMatch": strong_match(p, row, dist, osm, wd),
                }
                if row is not None and row_src is not None
                else None
            ),
            "verifiedWikipedia": (
                {"title": verified_article, "url": wiki_url(verified_article)} if verified_article else None
            ),
            "osm": osm,
            "wikidata": wd,
            "facts": facts,
            "checks": checks,
            "summary": summarize(checks),
        }

    sources = [
        mva_meta,
        ebs_meta,
        {
            "id": "wiki_api",
            "label": "Wikipedia DE — MediaWiki API (bestaanscontrole artikelen)",
            "organization": "Wikimedia Foundation",
            "url": "https://de.wikipedia.org/w/api.php",
            "retrievedAt": NOW_ISO,
            "license": "CC BY-SA 4.0",
        },
        {
            "id": "wikidata",
            "label": "Wikidata (P625 coördinaten, P571 ingebruikname, P2109 vermogen)",
            "organization": "Wikimedia Foundation",
            "url": "https://www.wikidata.org/",
            "retrievedAt": NOW_ISO,
            "license": "CC0 1.0",
        },
        {
            "id": "osm_photon",
            "label": "OpenStreetMap via Photon-geocoder (Komoot)",
            "organization": "OpenStreetMap-bijdragers",
            "url": "https://photon.komoot.io/",
            "retrievedAt": NOW_ISO,
            "license": "ODbL 1.0",
        },
    ]

    totals = {"confirmed": 0, "plausible": 0, "deviating": 0, "total": 0}
    for v in out_plants.values():
        for k in totals:
            totals[k] += v["summary"][k]

    evidence = {
        "generatedAt": NOW_ISO,
        "generator": "scripts/collect_evidence.py",
        "sources": sources,
        "totals": totals,
        "wikiTitles": {t: {"exists": v["exists"], "finalTitle": v["finalTitle"]} for t, v in sorted(wiki_info.items())},
        "plants": out_plants,
    }
    EVIDENCE_PATH.write_text(json.dumps(evidence, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Bewijs opgeslagen: {EVIDENCE_PATH}")
    print(f"Checks totaal: {totals}")

    if args.overpass:
        outlines: dict[str, Any] = {}
        if OUTLINES_PATH.exists():
            try:
                outlines = json.loads(OUTLINES_PATH.read_text(encoding="utf-8"))
            except Exception:
                outlines = {}
        failures = 0
        for idx, p in enumerate(plants, 1):
            if p["id"] in outlines and not REFRESH:
                continue
            payload = overpass_outlines(p["lat"], p["lon"])
            if payload is None:
                failures += 1
                if failures >= 3:
                    print("Overpass niet beschikbaar (3x op rij mislukt) — contouren overgeslagen.", flush=True)
                    break
                continue
            failures = 0
            outlines[p["id"]] = build_outlines(p, payload)
            if idx % 10 == 0:
                OUTLINES_PATH.write_text(json.dumps(outlines, ensure_ascii=False) + "\n", encoding="utf-8")
                print(f"  Overpass-contouren: {len(outlines)}/{len(plants)}", flush=True)
        if outlines:
            OUTLINES_PATH.write_text(json.dumps(outlines, ensure_ascii=False) + "\n", encoding="utf-8")
            print(f"OSM-contouren opgeslagen: {len(outlines)} centrales -> {OUTLINES_PATH}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
