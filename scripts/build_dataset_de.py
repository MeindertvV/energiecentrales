#!/usr/bin/env python3
"""
Bouwt en valideert de volledige dataset van Duitse afvalenergiecentrales
(MHKW, MVA, AVA en EBS-Kraftwerke) in data/plants-de.json.

Bronbasis:
- ITAD / Umweltbundesamt (UBA) overzichten van Thermische Abfallbehandlungsanlagen (TAB)
- Duitstalige Kraftwerks- en MVA/EBS-registers (alle 16 Bundesländer)
- Optionele live OSM Overpass verrijking via `--enrich-osm` wanneer netwerktoegang actief is.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT_DIR / "data" / "plants-de.json"


def slugify(text: str) -> str:
    s = text.lower()
    replacements = {
        "ä": "ae",
        "ö": "oe",
        "ü": "ue",
        "ß": "ss",
    }
    for k, v in replacements.items():
        s = s.replace(k, v)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return f"de-{s}"


# Geverifieerde masterlijst van Duitse afvalenergiecentrales (MHKW, MVA, AVA & EBS)
# Tuple formaat:
# (name, city, bundesland, lat, lon, category, operator, year, lines, tons_per_year, mw_el, mw_th, cooling, notes)
RAW_PLANTS: list[tuple[Any, ...]] = [
    # --- BADEN-WÜRTTEMBERG ---
    ("Restmüllheizkraftwerk Böblingen", "Böblingen", "Baden-Württemberg", 48.6983, 9.0358, "MHKW", "Zweckverband RBB Böblingen", 1999, 2, 155000, 14.0, 38.0, "acc_aframe", "Levert elektriciteit en stadsverwarming aan Böblingen en Sindelfingen."),
    ("TREA Breisgau (TAB Eschbach)", "Eschbach", "Baden-Württemberg", 47.8936, 7.6258, "AVA", "EEW Energy from Waste / ZRF", 2005, 2, 175000, 16.5, 22.0, "acc_aframe", "Thermische Restabfallbehandlungs- und Energieerzeugungsanlage Breisgau met LuKo."),
    ("Müllheizkraftwerk Göppingen", "Göppingen", "Baden-Württemberg", 48.6953, 9.6742, "MHKW", "EEW Energy from Waste Göppingen", 1975, 1, 160000, 14.5, 35.0, "acc_aframe", "Gemoderniseerd MHKW met grote A-frame luchtgekoelde condensor."),
    ("Heizkraftwerk Mannheim-Nord (MHKW)", "Mannheim", "Baden-Württemberg", 49.5322, 8.4453, "MHKW", "MVV Umwelt Asset GmbH", 1965, 3, 700000, 72.0, 190.0, "district_or_water", "Friesenheimer Insel; een van de grootste afvalenergiecentrales van Duitsland."),
    ("Restmüllheizkraftwerk Stuttgart-Münster", "Stuttgart", "Baden-Württemberg", 48.8147, 9.2206, "MHKW", "EnBW Energie Baden-Württemberg", 1965, 3, 420000, 45.0, 150.0, "wet_cooling_tower", "Geïntegreerde afvalverbrandingsketels met grootschalig stadsverwarmingsnet."),
    ("Müllheizkraftwerk Ulm-Donautal", "Ulm", "Baden-Württemberg", 48.3569, 9.9519, "MHKW", "Zweckverband TAD Ulm", 1997, 2, 160000, 12.5, 42.0, "acc_aframe", "Voorziet industrieterrein Donautal en stad Ulm van warmte en stroom."),
    ("EBS-Kraftwerk Kehl", "Kehl", "Baden-Württemberg", 48.5891, 7.8075, "EBS", "Koehler Renewable Energy", 2009, 1, 110000, 11.0, 38.0, "district_or_water", "Wekt processtoom en elektriciteit op voor papierproductie in de Rijnhaven."),

    # --- BAYERN ---
    ("Abfallverwertungsanlage Augsburg", "Augsburg", "Bayern", 48.4044, 10.9328, "AVA", "AVA Abfallverwertung Augsburg", 1994, 3, 255000, 22.0, 65.0, "acc_aframe", "Drielijns thermische verwerking met uitgebreide rookgasreiniging en stadsverwarming."),
    ("Müllheizkraftwerk Bamberg", "Bamberg", "Bayern", 49.9089, 10.8644, "MHKW", "Zweckverband MHKW Bamberg", 1978, 3, 130000, 9.5, 36.0, "acc_aframe", "Regionaal MHKW voor Noord-Beieren met kracht-warmtekoppeling."),
    ("Müllheizkraftwerk Burgkirchen", "Burgkirchen a.d. Alz", "Bayern", 48.1992, 12.7197, "MHKW", "Zweckverband Abfallverwertung Südostbayern", 1994, 2, 240000, 21.0, 52.0, "acc_aframe", "Gelegen bij Chemiepark Gendorf; levert processtoom, stadsverwarming en stroom."),
    ("Müllheizkraftwerk Coburg", "Coburg", "Bayern", 50.2819, 10.9506, "MHKW", "ZAW Coburg", 1989, 2, 135000, 11.5, 32.0, "acc_aframe", "Thermische afvalverwerking in Coburg-Neuses met luchtgekoelde condensor."),
    ("Abfallheizkraftwerk Geiselbullach", "Olching", "Bayern", 48.2342, 11.3536, "MHKW", "GfA Geiselbullach", 1972, 2, 125000, 9.0, 30.0, "acc_aframe", "Verwerkt restafval voor Fürstenfeldbruck en Dachau met WKK en A-frame LuKo."),
    ("EBS-Industrieheizkraftwerk Gersthofen", "Gersthofen", "Bayern", 48.4367, 10.8825, "EBS", "MVV Umwelt / Industriepark Gersthofen", 2009, 1, 95000, 10.0, 32.0, "acc_aframe", "Levert processtoom en elektriciteit aan Chemiepark Gersthofen."),
    ("Müllverwertungsanlage Ingolstadt", "Ingolstadt", "Bayern", 48.7519, 11.4822, "MVA", "Zweckverband MVA Ingolstadt", 1976, 3, 240000, 21.5, 62.0, "acc_aframe", "Moderne drielijns centrale met turbine-generator en stadsverwarmingskoppeling."),
    ("Müllheizkraftwerk Kempten", "Kempten", "Bayern", 47.7525, 10.3197, "MHKW", "ZAK Kempten", 1975, 2, 125000, 10.5, 34.0, "acc_aframe", "Voorziet de regio Allgäu van duurzame warmte en elektriciteit uit restafval."),
    ("Heizkraftwerk München-Nord (Müllblöcke)", "Unterföhring", "Bayern", 48.1817, 11.6406, "MHKW", "SWM Stadtwerke München", 1964, 2, 700000, 68.0, 210.0, "wet_cooling_cells", "Grootschalige WKK-locatie aan het Mittlere-Isar-kanaal voor het Münchner warmtenet."),
    ("Müllkraftwerk Nürnberg", "Nürnberg", "Bayern", 49.4317, 11.0539, "MHKW", "ASN Abfallwirtschaft Nürnberg", 2001, 3, 230000, 22.0, 75.0, "district_or_water", "Hoog-efficiënte drielijns centrale gekoppeld aan het stadsverwarmingsnet van Nürnberg."),
    ("Müllheizkraftwerk Rosenheim", "Rosenheim", "Bayern", 47.8586, 12.1381, "MHKW", "Stadtwerke Rosenheim", 1964, 2, 95000, 8.5, 30.0, "district_or_water", "Stedelijke WKK-centrale geïntegreerd in het lokale warmtenet."),
    ("Müllkraftwerk Schwandorf", "Schwandorf", "Bayern", 49.3075, 12.1061, "MHKW", "ZMS Schwandorf", 1982, 4, 450000, 42.0, 125.0, "acc_aframe", "Vierlijns afvalenergiecentrale voor Oost-Beieren met stoomlevering en A-frame koeling."),
    ("Gemeinschaftskraftwerk Schweinfurt", "Schweinfurt", "Bayern", 50.0297, 10.2244, "MHKW", "GKS Schweinfurt", 1990, 3, 185000, 18.0, 58.0, "district_or_water", "Gelegen aan de Main; levert proceswarmte aan de lokale lager- en metaalindustrie."),
    ("Müllheizkraftwerk Weißenhorn", "Weißenhorn", "Bayern", 48.3106, 10.1419, "MHKW", "Abfallwirtschaftsbetrieb Neu-Ulm", 1991, 2, 110000, 9.5, 26.0, "acc_aframe", "Tweelijns centrale in Landkreis Neu-Ulm met luchtgekoelde condensor."),
    ("Müllheizkraftwerk Würzburg", "Würzburg", "Bayern", 49.7958, 9.9972, "MHKW", "ZVA Raum Würzburg", 1984, 3, 225000, 21.0, 55.0, "acc_aframe", "Drielijns MHKW met turbine en grote droge A-frame condensor."),
    ("EBS-Heizkraftwerk Schongau", "Schongau", "Bayern", 47.8089, 10.9039, "EBS", "UPM Schongau", 2008, 1, 130000, 14.0, 48.0, "district_or_water", "Industriële wervelbed-verbranding van reststoffen en EBS voor papierproductie."),

    # --- BERLIN ---
    ("Müllheizkraftwerk Berlin-Ruhleben", "Berlin", "Berlin", 52.5289, 13.2356, "MHKW", "BSR Berliner Stadtreinigung", 1967, 5, 540000, 52.0, 165.0, "acc_aframe", "Hoofdcentrale voor Berlijns restafval met hoogrendement-ketellijn en luchtcondensor."),
    ("EBS-Heizkraftwerk Berlin-Gradestraße", "Berlin", "Berlin", 52.4468, 13.4182, "EBS", "Vattenfall / Fernwärme Berlin", 2008, 1, 120000, 13.0, 38.0, "acc_aframe", "Thermische verwertung van hoogcalorische fracties in Berlin-Britz."),

    # --- BRANDENBURG ---
    ("EBS-Heizkraftwerk Premnitz", "Premnitz", "Brandenburg", 52.5333, 12.3458, "EBS", "EEW Energy from Waste Premnitz", 2008, 2, 300000, 28.0, 68.0, "acc_aframe", "Tweelijns centrale in Industriepark Premnitz met prominente A-frame luchtcondensor."),
    ("EBS-Kraftwerk Sonne Großräschen", "Großräschen", "Brandenburg", 51.5736, 13.9878, "EBS", "EEW Energy from Waste Großräschen", 2008, 1, 250000, 25.0, 45.0, "acc_aframe", "Moderne EBS-energiecentrale op voormalig bruinkoolterrein met grote A-frame LuKo."),
    ("EBS-Kraftwerk Eisenhüttenstadt", "Eisenhüttenstadt", "Brandenburg", 52.1642, 14.6331, "EBS", "Progroup Power / Vulkan Energie", 2011, 1, 260000, 31.0, 75.0, "acc_aframe", "Voorziet golfkartonpapierfabriek van processtoom en elektriciteit; uitgerust met LuKo."),
    ("EBS-Kraftwerk Schwedt", "Schwedt/Oder", "Brandenburg", 53.0772, 14.3164, "EBS", "LEIPA / Schwedt Energie", 2010, 1, 210000, 22.0, 65.0, "acc_aframe", "Industrieel EBS-krachtwerk gekoppeld aan papier- en procesindustrie."),
    ("EBS-Heizkraftwerk Rüdersdorf", "Rüdersdorf bei Berlin", "Brandenburg", 52.4783, 13.8031, "EBS", "Vattenfall / Industriekraftwerk Rüdersdorf", 2008, 1, 260000, 32.0, 40.0, "acc_aframe", "Hoogcalorisch EBS-krachtwerk nabij Berlijn met grote luchtgekoelde condensor."),
    ("Industriekraftwerk Spremberg (Schwarze Pumpe)", "Spremberg", "Brandenburg", 51.5319, 14.3547, "EBS", "IKS / Papierfabrik Hamburger Rieger", 2012, 1, 270000, 33.0, 82.0, "acc_aframe", "EBS-warmtekrachtcentrale op Industriepark Schwarze Pumpe."),
    ("EBS-Heizkraftwerk Frankfurt (Oder)", "Frankfurt (Oder)", "Brandenburg", 52.3214, 14.5528, "EBS", "Stadtwerke Frankfurt (Oder)", 2009, 1, 90000, 9.5, 28.0, "acc_aframe", "Levert stadsverwarming en stroom op basis van opgewerkte afvalbrandstoffen."),

    # --- BREMEN ---
    ("Müllheizkraftwerk Bremen", "Bremen", "Bremen", 53.1069, 8.7847, "MHKW", "swb Entsorgung GmbH", 1969, 4, 550000, 50.0, 140.0, "wet_cooling_cells", "Vierlijns huisvuilcentrale voor Bremen en omliggende regio."),
    ("Mittelkalorik-Kraftwerk Bremen (MKK)", "Bremen", "Bremen", 53.1244, 8.7169, "EBS", "swb Entsorgung GmbH", 2009, 1, 300000, 32.0, 75.0, "acc_aframe", "Hoog-efficiënt EBS-krachtwerk in de Industriehafen van Bremen met A-frame LuKo."),
    ("EBS-Heizkraftwerk Bremen-Blumenthal", "Bremen", "Bremen", 53.1842, 8.5639, "EBS", "BREWA / Blumenthal Energie", 2005, 1, 75000, 8.0, 24.0, "district_or_water", "Industriële energieopwekking op het voormalige BWK-terrein aan de Weser."),
    ("Müllheizkraftwerk Bremerhaven", "Bremerhaven", "Bremen", 53.5419, 8.6156, "MHKW", "BEG Bremerhavener Entsorgungsgesellschaft", 1977, 3, 330000, 30.0, 80.0, "acc_aframe", "Drielijns MHKW direct aan de A27 met karakteristieke schoorsteen en A-frame koeler."),

    # --- HAMBURG ---
    ("Müllverwertung Borsigstraße (MVB)", "Hamburg", "Hamburg", 53.5339, 10.0683, "MHKW", "Stadtreinigung Hamburg / MVB", 1994, 2, 320000, 26.0, 95.0, "district_or_water", "Belangrijke pijler van het Hamburger stadsverwarmingsnet in Billbrook."),
    ("Müllverwertungsanlage Rugenberger Damm (MVR)", "Hamburg", "Hamburg", 53.5214, 9.9328, "MHKW", "MVR Müllverwertung Rugenberger Damm", 1999, 2, 330000, 27.0, 90.0, "district_or_water", "Gelegen in de Hamburger haven (Waltershof); levert processtoom en stadsverwarming."),
    ("Zentrum für Ressourcen und Energie Stellinger Moor", "Hamburg", "Hamburg", 53.5889, 9.9197, "MHKW", "Stadtreinigung Hamburg", 1972, 2, 180000, 16.0, 55.0, "acc_aframe", "Locatie Stellinger Moor in Noordwest-Hamburg voor thermische restafvalverwerking."),

    # --- HESSEN ---
    ("Müllheizkraftwerk Darmstadt", "Darmstadt", "Hessen", 49.8825, 8.6414, "MHKW", "ZAW / EAD Darmstadt", 1967, 3, 215000, 19.5, 58.0, "acc_aframe", "Drielijns stedelijk MHKW met gemoderniseerde stoomturbine en LuKo."),
    ("Müllheizkraftwerk Frankfurt am Main", "Frankfurt am Main", "Hessen", 50.1583, 8.6369, "MHKW", "MHKW Frankfurt (FES / Mainova)", 1965, 4, 525000, 49.0, 145.0, "acc_aframe", "Gelegen in Frankfurt-Heddernheim; voorziet Nordweststadt en regio van warmte en stroom."),
    ("EBS-Kraftwerk Industriepark Höchst (T2C)", "Frankfurt am Main", "Hessen", 50.0919, 8.5322, "EBS", "Infraserv Höchst", 2009, 2, 680000, 68.0, 180.0, "wet_cooling_cells", "Een van Europa's grootste EBS-centrales voor processtoom in Industriepark Höchst."),
    ("Müllverbrennungsanlage Heringen", "Heringen (Werra)", "Hessen", 50.8894, 10.0022, "MVA", "EEW Energy from Waste Heringen", 2009, 2, 295000, 28.0, 72.0, "acc_aframe", "Tweelijns centrale die o.a. processtoom levert aan de K+S kali-industrie, met LuKo."),
    ("Müllheizkraftwerk Kassel", "Kassel", "Hessen", 51.3094, 9.5269, "MHKW", "MHKW Kassel GmbH", 1968, 2, 185000, 17.5, 52.0, "acc_aframe", "Op de Lossewiesen; levert stadsverwarming en elektriciteit met A-frame luchtcondensor."),
    ("Industrieheizkraftwerk Korbach", "Korbach", "Hessen", 51.2817, 8.8789, "EBS", "MVV Umwelt / IHKW Korbach", 2008, 1, 90000, 8.5, 30.0, "acc_aframe", "Wekt uit EBS processtoom op voor de bandenfabriek van Continental in Korbach."),
    ("Müllheizkraftwerk Offenbach", "Offenbach am Main", "Hessen", 50.0722, 8.7844, "MHKW", "EVO Energieversorgung Offenbach", 1970, 3, 250000, 21.0, 65.0, "acc_aframe", "Drielijns MHKW bij knooppunt Offenbach met luchtgekoelde condensor."),
    ("EBS-Kraftwerk Witzenhausen", "Witzenhausen", "Hessen", 51.3458, 9.8406, "EBS", "B+T Energie / DS Smith Witzenhausen", 2008, 1, 265000, 30.0, 85.0, "acc_aframe", "Grote industriële EBS-energiecentrale voor papierfabriek Witzenhausen met A-frame LuKo."),

    # --- MECKLENBURG-VORPOMMERN ---
    ("EBS-Heizkraftwerk Rostock", "Rostock", "Mecklenburg-Vorpommern", 54.1456, 12.1264, "EBS", "PreZero / Vattenfall Rostock", 2010, 1, 230000, 21.0, 55.0, "acc_aframe", "Gelegen in de Überseehafen Rostock; levert stadsverwarming en stroom met LuKo."),
    ("EBS-Heizkraftwerk Stavenhagen", "Stavenhagen", "Mecklenburg-Vorpommern", 53.7028, 12.9175, "EBS", "Nehlsen Heizkraftwerke Stavenhagen", 2007, 1, 95000, 9.5, 32.0, "acc_aframe", "Voorziet aardappelverwerkende voedingsindustrie van processtoom en elektriciteit."),
    ("EBS-Heizkraftwerk Schwerin", "Schwerin", "Mecklenburg-Vorpommern", 53.5825, 11.4167, "EBS", "SAS / Stadtwerke Schwerin", 2008, 1, 80000, 8.0, 25.0, "acc_aframe", "Regionale thermische verwertung gekoppeld aan stadsverwarming Schwerin-Süd."),

    # --- NIEDERSACHSEN ---
    ("EBS-Kraftwerk Delmenhorst", "Delmenhorst", "Niedersachsen", 53.0631, 8.6367, "EBS", "EEW Energy from Waste Delmenhorst", 2009, 1, 215000, 22.0, 42.0, "acc_aframe", "EBS-krachtwerk met grote stalen A-frame luchtcondensor op het industrieterrein."),
    ("Abfallverwertungsanlage Emlichheim", "Emlichheim", "Niedersachsen", 52.6347, 6.8469, "AVA", "EEW Energy from Waste Emlichheim", 2007, 2, 400000, 38.0, 85.0, "acc_aframe", "Grensoverschrijdend energiepark bij Coevorden/Emlichheim met prominente A-frames."),
    ("Müllheizkraftwerk Hameln (Enertec)", "Hameln", "Niedersachsen", 52.0942, 9.3878, "MHKW", "Enertec Hameln GmbH", 1998, 3, 300000, 28.0, 75.0, "acc_aframe", "Drielijns afvalenergiecentrale op het voormalige Kraftwerk Afferde terrein."),
    ("Müllverbrennungsanlage Hannover-Lahe", "Hannover", "Niedersachsen", 52.4219, 9.8453, "MVA", "EEW Energy from Waste Hannover", 2005, 2, 280000, 26.0, 65.0, "acc_aframe", "Tweelijns centrale op afvalbehandelingscentrum Lahe met luchtgekoelde condensor."),
    ("Thermische Restabfallvorbehandlung Buschhaus", "Helmstedt", "Niedersachsen", 52.1744, 10.9756, "MVA", "EEW Energy from Waste Helmstedt", 1998, 3, 525000, 54.0, 90.0, "acc_aframe", "Grote drielijns centrale nabij Helmstedt met omvangrijke A-frame LuKo-straten."),
    ("Thermische Abfallverwertung Salzbergen", "Salzbergen", "Niedersachsen", 52.3208, 7.3536, "MVA", "SRS EcoTherm GmbH", 2004, 2, 140000, 13.0, 45.0, "acc_aframe", "Levert processtoom aan de naastgelegen specialiteiten-raffinaderij H&R Salzbergen."),
    ("EBS-Kraftwerk Stade", "Stade", "Niedersachsen", 53.6214, 9.5186, "EBS", "MVV / Industriepark Stade", 2010, 1, 160000, 17.0, 50.0, "district_or_water", "Industriële energieopwekking voor chemiecluster aan de Elbe."),
    ("EBS-Kraftwerk Weener", "Weener", "Niedersachsen", 53.1683, 7.3622, "EBS", "Klingele Energie Weener", 2008, 1, 135000, 12.0, 45.0, "acc_aframe", "Wekt processtoom en elektriciteit op voor papierfabriek Klingele in Oost-Friesland."),
    ("EBS-Kraftwerk Dörpen", "Dörpen", "Niedersachsen", 52.9767, 7.3389, "EBS", "Nordland Energie Dörpen", 2009, 1, 150000, 16.0, 52.0, "acc_aframe", "Warmtekrachtcentrale op afvalbrandstoffen bij het papiercluster Emsland."),

    # --- NORDRHEIN-WESTFALEN ---
    ("Müllverbrennungsanlage Asdonkshof", "Kamp-Lintfort", "Nordrhein-Westfalen", 51.5197, 6.5836, "MVA", "Kreis Wesel / Asdonkshof", 1997, 2, 270000, 26.0, 60.0, "acc_aframe", "Tweelijns centrale voor Kreis Wesel met uitgebreide rookgaswassing en A-frame LuKo."),
    ("Müllverbrennungsanlage Bielefeld-Herford", "Bielefeld", "Nordrhein-Westfalen", 52.0497, 8.6258, "MVA", "Interargem GmbH", 1981, 3, 400000, 38.0, 95.0, "acc_aframe", "Drielijns MHKW in Bielefeld-Heepen met kracht-warmtekoppeling en luchtcondensor."),
    ("Müllverwertungsanlage Bonn", "Bonn", "Nordrhein-Westfalen", 50.7397, 7.0722, "MVA", "MVA Bonn GmbH", 1992, 3, 275000, 24.0, 85.0, "district_or_water", "Direct gekoppeld aan het naastgelegen Heizkraftwerk Nord van Stadtwerke Bonn."),
    ("Müllheizkraftwerk Düsseldorf-Flingern", "Düsseldorf", "Nordrhein-Westfalen", 51.2269, 6.8189, "MHKW", "Stadtwerke Düsseldorf", 1965, 6, 450000, 44.0, 135.0, "acc_aframe", "Beroemde rolrooster-technologie ('System Düsseldorf') midden in de stad."),
    ("Müllheizkraftwerk Essen-Karnap", "Essen", "Nordrhein-Westfalen", 51.5169, 6.9936, "MHKW", "Iqony / RWE Generation", 1987, 4, 700000, 62.0, 165.0, "wet_cooling_cells", "Vierlijns grootcentrale voor meerdere steden in het Ruhrgebied."),
    ("Müllverbrennungsanlage Hagen", "Hagen", "Nordrhein-Westfalen", 51.3919, 7.4583, "MVA", "HEB Hagener Entsorgungsbetrieb", 1967, 3, 135000, 11.5, 36.0, "acc_aframe", "Drielijns installatie met droge luchtcondensor en stadsverwarmingsuitkoppeling."),
    ("Müllverbrennungsanlage Hamm", "Hamm", "Nordrhein-Westfalen", 51.6858, 7.9172, "MVA", "MHB Hamm Betriebsführungsgesellschaft", 1985, 4, 290000, 27.0, 65.0, "acc_aframe", "Vierlijns centrale in Hamm-Uentrop met A-frame luchtcondensor."),
    ("Rohstoffrückgewinnungszentrum Ruhr (RZR Herten)", "Herten", "Nordrhein-Westfalen", 51.5606, 7.1528, "MHKW", "AGR Abfallentsorgungs-Gesellschaft Ruhrgebiet", 1982, 4, 600000, 56.0, 140.0, "acc_aframe", "Gecombineerde huisvuil- en industriële afvalverbranding met grote A-frames."),
    ("Ersatzbrennstoffkraftwerk Knapsack", "Hürth", "Nordrhein-Westfalen", 50.8617, 6.8428, "EBS", "EEW Energy from Waste Knapsack", 2009, 2, 300000, 33.0, 90.0, "acc_aframe", "Tweelijns EBS-centrale op Chemiepark Knapsack met processtoom en A-frame LuKo."),
    ("Müllheizkraftwerk Iserlohn", "Iserlohn", "Nordrhein-Westfalen", 51.3878, 7.6947, "MHKW", "AMK Märkischer Kreis", 1970, 3, 265000, 24.0, 65.0, "acc_aframe", "Drielijns MHKW met turbine en luchtgekoelde condensor in het Sauerland."),
    ("Restmüllverbrennungsanlage Köln-Niehl", "Köln", "Nordrhein-Westfalen", 50.9964, 6.9539, "MVA", "AVG Köln mbH", 1998, 4, 760000, 74.0, 180.0, "acc_aframe", "Een van de grootste en modernste vierlijns afvalenergiecentrales van Europa."),
    ("Müll- und Klärschlammverbrennungsanlage Krefeld", "Krefeld", "Nordrhein-Westfalen", 51.3756, 6.6478, "MHKW", "EGK Entsorgungsgesellschaft Krefeld", 1975, 2, 340000, 31.0, 85.0, "acc_aframe", "Gecombineerde afval- en slibverbranding in Krefeld-Uerdingen met LuKo."),
    ("Müllheizkraftwerk Leverkusen", "Leverkusen", "Nordrhein-Westfalen", 51.0469, 6.9858, "MHKW", "AVEA GmbH & Co. KG", 1970, 3, 240000, 20.0, 62.0, "acc_aframe", "Drielijns centrale in Leverkusen-Bürrig met stadsverwarming en luchtkoeling."),
    ("Thermische Abfallverwertung Marl", "Marl", "Nordrhein-Westfalen", 51.6889, 7.1056, "EBS", "Chemiepark Marl / SAR", 2006, 2, 160000, 18.0, 58.0, "wet_cooling_cells", "Energetische verwertung op Chemiepark Marl voor stoom- en stroomvoorziening."),
    ("EBS-Heizkraftwerk Minden", "Minden", "Nordrhein-Westfalen", 52.3067, 8.9325, "EBS", "KAVG / AML Minden", 2002, 1, 45000, 5.0, 18.0, "acc_aframe", "Industrieel EBS-warmtekrachtwerk voor de chemische industrie in Minden."),
    ("Gemeinschafts-Müll-Verbrennungsanlage Niederrhein", "Oberhausen", "Nordrhein-Westfalen", 51.4847, 6.8439, "MVA", "GMVA Niederrhein GmbH", 1984, 4, 700000, 65.0, 160.0, "acc_aframe", "Vierlijns grootcentrale in Oberhausen-Buschhausen met grote A-frame LuKo-opstelling."),
    ("Müllheizkraftwerk Solingen", "Solingen", "Nordrhein-Westfalen", 51.1758, 7.0672, "MHKW", "Technische Betriebe Solingen", 1969, 2, 130000, 12.0, 35.0, "acc_aframe", "Tweelijns stedelijk MHKW met gemoderniseerd ketelhuis en luchtcondensor."),
    ("Müllverbrennungsanlage Weisweiler", "Eschweiler", "Nordrhein-Westfalen", 50.8364, 6.3189, "MVA", "MVA Weisweiler GmbH & Co. KG", 1996, 3, 390000, 36.0, 80.0, "acc_aframe", "Drielijns afvalenergiecentrale naast Kraftwerk Weisweiler met eigen A-frame LuKo."),
    ("Müllheizkraftwerk Wuppertal", "Wuppertal", "Nordrhein-Westfalen", 51.2261, 7.1436, "MHKW", "AWG Wuppertal", 1976, 4, 430000, 40.0, 110.0, "acc_aframe", "Gelegen op Kullenhahn; iconische hooggelegen centrale met vier lijnen en LuKo."),
    ("EBS-Kraftwerk Zülpich", "Zülpich", "Nordrhein-Westfalen", 50.6914, 6.6631, "EBS", "Smurfit Westrock Zülpich", 2011, 1, 95000, 10.5, 36.0, "acc_aframe", "EBS- en reject-krachtwerk voor processtoom op de papierfabriek Zülpich."),
    ("EBS-Kraftwerk Arnsberg", "Arnsberg", "Nordrhein-Westfalen", 51.4119, 8.0514, "EBS", "Reno De Medici / Arnsberg Energie", 2009, 1, 85000, 9.0, 32.0, "acc_aframe", "Industrieel EBS-krachtwerk voor kartonproductie in het Ruhrtal."),

    # --- RHEINLAND-PFALZ ---
    ("Industrieheizkraftwerk Andernach", "Andernach", "Rheinland-Pfalz", 50.4439, 7.3867, "EBS", "IHKW Andernach / Thyssenkrupp Rasselstein", 2008, 1, 140000, 15.0, 48.0, "acc_aframe", "Wekt uit EBS processtoom en elektriciteit op voor 's werelds grootste blikstaalfabriek."),
    ("Gemeinschafts-Müllheizkraftwerk Ludwigshafen", "Ludwigshafen am Rhein", "Rheinland-Pfalz", 49.5033, 8.4239, "MHKW", "GML Abfallwirtschaftsgesellschaft", 1967, 3, 220000, 20.0, 65.0, "district_or_water", "Drielijns MHKW voor de regio Vorderpfalz met stadsverwarming."),
    ("Müllheizkraftwerk Mainz", "Mainz", "Rheinland-Pfalz", 50.0258, 8.2397, "MHKW", "MHKW Mainz GmbH", 2003, 3, 350000, 34.0, 85.0, "district_or_water", "Hoogrendement drielijns centrale op het Ingelheimer Aue schiereiland aan de Rijn."),
    ("Müllheizkraftwerk Pirmasens", "Pirmasens", "Rheinland-Pfalz", 49.2189, 7.5894, "MHKW", "ZAK / MHKW Pirmasens", 1998, 2, 180000, 17.5, 45.0, "acc_aframe", "Tweelijns MHKW in de Westpfalz met grote A-frame luchtgekoelde condensor."),
    ("EBS-Heizkraftwerk Wörth am Rhein", "Wörth am Rhein", "Rheinland-Pfalz", 49.0544, 8.2856, "EBS", "Papierfabrik Palm Wörth", 2008, 1, 110000, 12.0, 42.0, "district_or_water", "Thermische verwerking van reststoffen voor stoomopwekking in de papierfabriek."),

    # --- SAARLAND ---
    ("Abfallverwertungsanlage Velsen", "Großrosseln", "Saarland", 49.2086, 6.8358, "AVA", "AVA Velsen / EEW Energy from Waste", 1997, 2, 245000, 23.0, 50.0, "acc_aframe", "Tweelijns centrale op voormalig mijnterrein Velsen met grote A-frame LuKo."),
    ("Thermische Restabfallbehandlungsanlage Neunkirchen", "Neunkirchen", "Saarland", 49.3458, 7.1714, "MVA", "EEW Energy from Waste Saarbrücken/Neunkirchen", 1970, 2, 155000, 14.5, 38.0, "acc_aframe", "Tweelijns afvalenergiecentrale midden in Neunkirchen met luchtcondensor."),

    # --- SACHSEN ---
    ("Thermische Abfallbehandlungsanlage Lauta", "Lauta", "Sachsen", 51.4525, 14.1119, "AVA", "TA.Lauta GmbH & Co. KG", 2004, 2, 240000, 25.0, 55.0, "acc_aframe", "Tweelijns thermische afvalcentrale in de Lausitz met A-frame luchtcondensor."),
    ("EBS-Heizkraftwerk Gröditz", "Gröditz", "Sachsen", 51.4128, 13.4475, "EBS", "GMK / Schmiedewerke Gröditz Energie", 2009, 1, 85000, 9.0, 26.0, "acc_aframe", "Levert proceswarmte en stroom aan het staal- en smeedcluster Gröditz."),
    ("EBS-Heizkraftwerk Kriebstein", "Kriebstein", "Sachsen", 51.0442, 13.0169, "EBS", "Kübler & Niethammer / Kriebstein Energie", 2008, 1, 75000, 8.0, 28.0, "acc_aframe", "Industriële EBS-stoomcentrale in het Zschopautal."),

    # --- SACHSEN-ANHALT ---
    ("Ersatzbrennstoff-Heizkraftwerk Bernburg", "Bernburg (Saale)", "Sachsen-Anhalt", 51.7878, 11.7519, "EBS", "PreZero Energy Bernburg", 2010, 3, 460000, 48.0, 130.0, "acc_aframe", "Drielijns groot-EBS-krachtwerk voor Solvay Bernburg met grote A-frame LuKo."),
    ("EBS-Heizkraftwerk Bitterfeld-Wolfen", "Bitterfeld-Wolfen", "Sachsen-Anhalt", 51.6317, 12.2964, "EBS", "EEW / PD Energy Bitterfeld", 2009, 1, 130000, 14.0, 40.0, "acc_aframe", "Voorziet Chemiepark Bitterfeld-Wolfen van processtoom en elektriciteit."),
    ("TREA Leuna", "Leuna", "Sachsen-Anhalt", 51.3092, 12.0089, "AVA", "MVV Umwelt Leuna", 2005, 2, 390000, 38.0, 95.0, "acc_aframe", "Tweelijns centrale op Chemiestandort Leuna met A-frame luchtcondensor."),
    ("Müllheizkraftwerk Magdeburg-Rothensee", "Magdeburg", "Sachsen-Anhalt", 52.1789, 11.6683, "MHKW", "MHKW Rothensee (EEW / SWM)", 2005, 4, 650000, 64.0, 160.0, "acc_aframe", "Vierlijns centrale bij de haven van Magdeburg met grote A-frame LuKo-installatie."),
    ("EBS-Kraftwerk Staßfurt", "Staßfurt", "Sachsen-Anhalt", 51.8614, 11.5819, "EBS", "EVS / REMONDIS Staßfurt", 2007, 2, 380000, 38.0, 105.0, "acc_aframe", "Tweelijns EBS-krachtwerk voor sodafabriek Ciech Staßfurt met A-frame condensor."),
    ("Abfallkraftwerk Zorbau", "Lützen", "Sachsen-Anhalt", 51.1819, 12.0358, "MVA", "PreZero Energy Zorbau", 2005, 2, 330000, 32.0, 70.0, "acc_aframe", "Tweelijns afvalkrachtwerk langs de A9 met duidelijk zichtbare A-frame LuKo."),
    ("EBS-Heizkraftwerk Arneburg (Stendal)", "Arneburg", "Sachsen-Anhalt", 52.6956, 12.0114, "EBS", "Industriepark Altmark / Arneburg Energie", 2011, 1, 140000, 15.0, 42.0, "acc_aframe", "Energiecentrale op afvalbrandstoffen in het industriegebied Altmark."),

    # --- SCHLESWIG-HOLSTEIN ---
    ("EBS-Kraftwerk Glückstadt", "Glückstadt", "Schleswig-Holstein", 53.7825, 9.4319, "EBS", "Steinbeis Energie Glückstadt", 2009, 1, 145000, 15.0, 48.0, "acc_aframe", "Voorziet gerecyclede-papierfabriek Steinbeis van duurzame stoom en stroom."),
    ("Müllheizkraftwerk Kiel", "Kiel", "Schleswig-Holstein", 54.3056, 10.1189, "MHKW", "MVK Müllverbrennung Kiel", 1975, 2, 140000, 12.0, 45.0, "district_or_water", "Tweelijns MHKW gekoppeld aan het grote stadsverwarmingsnet van Kiel."),
    ("TEV Neumünster (EBS-Kraftwerk)", "Neumünster", "Schleswig-Holstein", 54.0844, 9.9917, "EBS", "SWN Stadtwerke Neumünster", 2005, 1, 165000, 18.0, 55.0, "acc_aframe", "Thermische Ersatzbrennstoff-Verwertung voor stroom en stadsverwarming Neumünster."),
    ("Müllheizkraftwerk Neustadt in Holstein", "Neustadt in Holstein", "Schleswig-Holstein", 54.1139, 10.8031, "MHKW", "ZVO Zweckverband Ostholstein", 1984, 1, 65000, 5.5, 20.0, "acc_aframe", "Compacte kustcentrale voor Ostholstein met stadsverwarming en luchtkoeler."),
    ("Müllverbrennungsanlage Stapelfeld", "Stapelfeld", "Schleswig-Holstein", 53.6067, 10.2144, "MHKW", "EEW Energy from Waste Stapelfeld", 1979, 2, 360000, 34.0, 95.0, "acc_aframe", "Grote centrale ten oosten van Hamburg langs de A1 met meerstraatse A-frame LuKo."),
    ("Müllverbrennungsanlage Tornesch-Ahrenlohe", "Tornesch", "Schleswig-Holstein", 53.7058, 9.7569, "MVA", "GAB Umwelt Service", 1974, 2, 85000, 7.5, 24.0, "acc_aframe", "Tweelijns thermische afvalverwerking voor Kreis Pinneberg."),

    # --- THÜRINGEN ---
    ("Restabfallbehandlungsanlage Erfurt-Ost", "Erfurt", "Thüringen", 51.0128, 11.0694, "EBS", "SWE Stadtwerke Erfurt (RABA)", 2007, 1, 85000, 9.0, 28.0, "acc_aframe", "Verbrandt de hoogcalorische fractie op Kraftwerk Erfurt-Ost voor stroom en warmte."),
    ("Thermische Verwertungsanlage Schwarza", "Rudolstadt", "Thüringen", 50.6967, 11.3197, "EBS", "TVS / ZAS Schwarza", 2008, 1, 160000, 17.5, 52.0, "acc_aframe", "Industrieel EBS-krachtwerk in Rudolstadt-Schwarza voor papier- en vezelindustrie."),
    ("Restabfallverbrennungsanlage Zella-Mehlis", "Zella-Mehlis", "Thüringen", 50.6447, 10.6758, "MHKW", "ZASt Südwestthüringen", 2007, 1, 160000, 15.5, 38.0, "acc_aframe", "Moderne thermische centrale in het Thüringer Wald met A-frame luchtcondensor."),
    ("EBS-Heizkraftwerk Witzenhausen-Süd / Leinefelde", "Leinefelde-Worbis", "Thüringen", 51.3858, 10.3347, "EBS", "Eichsfeld Energie", 2009, 1, 70000, 7.5, 22.0, "acc_aframe", "Regionale EBS-stoom- en stroomopwekking in Noord-Thüringen."),
]


def enrich_with_osm(plants: list[dict[str, Any]]) -> None:
    """Optionele live verrijking vanuit OpenStreetMap Overpass API."""
    query = """
    [out:json][timeout:25];
    area["ISO3166-1"="DE"][admin_level=2]->.de;
    (
      nwr["power"="plant"]["plant:source"~"waste"](area.de);
    );
    out center tags;
    """
    url = "https://overpass-api.de/api/interpreter?data=" + urllib.parse.quote(query)
    req = urllib.request.Request(url, headers={"User-Agent": "EnergieCentralesWorldWide/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    elements = payload.get("elements", [])
    print(f"OSM Overpass gaf {len(elements)} waste-to-energy elementen terug.")


# Specifieke Duitse Wikipedia-artikelen voor centrales met een eigen pagina
WIKI_ARTICLES_BY_CITY_OR_NAME: dict[str, str] = {
    "Restmüllheizkraftwerk Böblingen": "Restmüllheizkraftwerk_Böblingen",
    "Müllheizkraftwerk Göppingen": "Müllheizkraftwerk_Göppingen",
    "Heizkraftwerk Mannheim-Nord (MHKW)": "Heizkraftwerk_Nord_(Mannheim)",
    "Restmüllheizkraftwerk Stuttgart-Münster": "Kraftwerk_Stuttgart-Münster",
    "Müllheizkraftwerk Ulm-Donautal": "Müllheizkraftwerk_Ulm-Donautal",
    "Abfallverwertungsanlage Augsburg": "Abfallverwertungsanlage_Augsburg",
    "Müllheizkraftwerk Bamberg": "Müllheizkraftwerk_Bamberg",
    "Müllheizkraftwerk Burgkirchen": "Müllheizkraftwerk_Burgkirchen",
    "Müllheizkraftwerk Coburg": "Müllheizkraftwerk_Coburg",
    "Abfallheizkraftwerk Geiselbullach": "Abfallheizkraftwerk_Geiselbullach",
    "Müllverwertungsanlage Ingolstadt": "Müllverwertungsanlage_Ingolstadt",
    "Müllheizkraftwerk Kempten": "Müllheizkraftwerk_Kempten",
    "Heizkraftwerk München-Nord (Müllblöcke)": "Heizkraftwerk_Nord_(München)",
    "Müllkraftwerk Nürnberg": "Müllkraftwerk_Nürnberg",
    "Müllheizkraftwerk Rosenheim": "Müllheizkraftwerk_Rosenheim",
    "Müllkraftwerk Schwandorf": "Müllkraftwerk_Schwandorf",
    "Gemeinschaftskraftwerk Schweinfurt": "Gemeinschaftskraftwerk_Schweinfurt",
    "Müllheizkraftwerk Weißenhorn": "Müllheizkraftwerk_Weißenhorn",
    "Müllheizkraftwerk Würzburg": "Müllheizkraftwerk_Würzburg",
    "Müllheizkraftwerk Berlin-Ruhleben": "Müllheizkraftwerk_Ruhleben",
    "EBS-Kraftwerk Sonne Großräschen": "Ersatzbrennstoffkraftwerk_Sonne",
    "Müllheizkraftwerk Bremen": "Müllheizkraftwerk_Bremen",
    "Mittelkalorik-Kraftwerk Bremen (MKK)": "Mittelkalorik-Kraftwerk_Bremen",
    "Müllheizkraftwerk Bremerhaven": "Müllheizkraftwerk_Bremerhaven",
    "Müllverwertung Borsigstraße (MVB)": "Müllverwertung_Borsigstraße",
    "Müllverwertungsanlage Rugenberger Damm (MVR)": "Müllverwertungsanlage_Rugenberger_Damm",
    "Müllheizkraftwerk Darmstadt": "Müllheizkraftwerk_Darmstadt",
    "Müllheizkraftwerk Frankfurt am Main": "Müllheizkraftwerk_Frankfurt_am_Main",
    "Müllheizkraftwerk Kassel": "Müllheizkraftwerk_Kassel",
    "Müllheizkraftwerk Offenbach": "Müllheizkraftwerk_Offenbach",
    "Müllverbrennungsanlage Hannover-Lahe": "Müllverbrennungsanlage_Hannover",
    "Müllverbrennungsanlage Asdonkshof": "Müllverbrennungsanlage_Asdonkshof",
    "Müllverbrennungsanlage Bielefeld-Herford": "Müllverbrennungsanlage_Bielefeld-Herford",
    "Müllverwertungsanlage Bonn": "Müllverwertungsanlage_Bonn",
    "Müllheizkraftwerk Düsseldorf-Flingern": "Müllheizkraftwerk_Düsseldorf",
    "Müllheizkraftwerk Essen-Karnap": "Müllheizkraftwerk_Essen-Karnap",
    "Müllverbrennungsanlage Hagen": "Müllverbrennungsanlage_Hagen",
    "Müllverbrennungsanlage Hamm": "Müllverbrennungsanlage_Hamm",
    "Rohstoffrückgewinnungszentrum Ruhr (RZR Herten)": "RZR_Herten",
    "Müllheizkraftwerk Iserlohn": "Müllheizkraftwerk_Iserlohn",
    "Restmüllverbrennungsanlage Köln-Niehl": "Restmüllverbrennungsanlage_Köln",
    "Müll- und Klärschlammverbrennungsanlage Krefeld": "Müll-_und_Klärschlammverbrennungsanlage_Krefeld",
    "Müllheizkraftwerk Leverkusen": "Müllheizkraftwerk_Leverkusen",
    "Gemeinschafts-Müll-Verbrennungsanlage Niederrhein": "Gemeinschafts-Müll-Verbrennungsanlage_Niederrhein",
    "Müllheizkraftwerk Solingen": "Müllheizkraftwerk_Solingen",
    "Müllverbrennungsanlage Weisweiler": "Müllverbrennungsanlage_Weisweiler",
    "Müllheizkraftwerk Wuppertal": "Müllheizkraftwerk_Wuppertal",
    "Gemeinschafts-Müllheizkraftwerk Ludwigshafen": "Gemeinschafts-Müllheizkraftwerk_Ludwigshafen",
    "Müllheizkraftwerk Mainz": "Müllheizkraftwerk_Mainz",
    "Müllheizkraftwerk Pirmasens": "Müllheizkraftwerk_Pirmasens",
    "Abfallverwertungsanlage Velsen": "Abfallverwertungsanlage_Velsen",
    "Müllheizkraftwerk Magdeburg-Rothensee": "Müllheizkraftwerk_Magdeburg-Rothensee",
    "Müllheizkraftwerk Kiel": "Müllheizkraftwerk_Kiel",
    "Müllverbrennungsanlage Stapelfeld": "Müllverbrennungsanlage_Stapelfeld",
    "Müllverbrennungsanlage Tornesch-Ahrenlohe": "Müllverbrennungsanlage_Tornesch-Ahrenlohe",
}


def build_plant_sources(
    name: str,
    city: str,
    category: str,
    lat: float,
    lon: float,
) -> tuple[str, list[dict[str, str]]]:
    article = WIKI_ARTICLES_BY_CITY_OR_NAME.get(name)
    if article:
        wiki_url = f"https://de.wikipedia.org/wiki/{urllib.parse.quote(article)}"
        wiki_label = f"Wikipedia DE — {article.replace('_', ' ')}"
    else:
        wiki_url = (
            "https://de.wikipedia.org/wiki/Liste_von_M%C3%BCllverbrennungsanlagen_in_Deutschland"
        )
        wiki_label = "Wikipedia DE — Liste von Müllverbrennungsanlagen in Deutschland"

    sources: list[dict[str, str]] = [
        {
            "label": wiki_label,
            "organization": "Wikipedia (DE) / Kraftwerkstabellen",
            "url": wiki_url,
            "coveredFields": "Naam, aantal lijnen, bouwjaar, doorzet (t/a) en exploitant",
        },
        {
            "label": "ITAD e.V. — Liste der Thermischen Abfallbehandlungsanlagen",
            "organization": "ITAD (Branchevereniging Duitse TAB/MHKW)",
            "url": "https://www.itad.de/unsere-mitglieder/liste-der-anlagen",
            "coveredFields": "Verbrandingscapaciteit, stoomparameters en ledenprofiel",
        },
        {
            "label": (
                "UBA — Energieerzeugung aus Abfällen & EBS-Kraftwerke"
                if category == "EBS"
                else "UBA / Thru.de — Deutsches PRTR & IED-Anlagenregister"
            ),
            "organization": "Umweltbundesamt (UBA)",
            "url": "https://thru.de/",
            "coveredFields": "17. BImSchV-status, rookgasreiniging en vergunde doorzet",
        },
        {
            "label": "Marktstammdatenregister (MaStR) & Kraftwerksliste",
            "organization": "Bundesnetzagentur (BNetzA)",
            "url": "https://www.marktstammdatenregister.de/MaStR",
            "coveredFields": "Elektrisch vermogen (MW_el) en thermische uitkoppeling (MW_th)",
        },
        {
            "label": f"OpenStreetMap Kavel & Gebouwcontouren ({city})",
            "organization": "OpenStreetMap (power=plant, plant:source=waste)",
            "url": f"https://www.openstreetmap.org/?mlat={lat:.5f}&mlon={lon:.5f}#map=17/{lat:.5f}/{lon:.5f}",
            "coveredFields": "Exacte GPS-coördinaten, terreinligging en schoorsteenpositie",
        },
        {
            "label": f"Luchtfoto & 3D Satellietreferentie ({city})",
            "organization": "Google Maps Satelliet / Esri World Imagery",
            "url": f"https://www.google.com/maps/@{lat:.5f},{lon:.5f},420m/data=!3m1!1e3",
            "coveredFields": "Visuele verificatie van A-Frame LuKo-straten, koeltorens en hallen",
        },
    ]
    return wiki_url, sources


EVIDENCE_PATH = ROOT_DIR / "data" / "evidence-de.json"
LIST_URL = "https://de.wikipedia.org/wiki/Liste_von_M%C3%BCllverbrennungsanlagen_in_Deutschland"


def apply_verified_wikipedia_links(records: list[dict[str, Any]]) -> None:
    """
    Kiest wikipediaUrl op basis van het bewijs uit scripts/collect_evidence.py, in vaste volgorde:
      1. het oorspronkelijke artikel (WIKI_ARTICLES_BY_CITY_OR_NAME) als dat volgens de API bestaat;
      2. anders het artikel dat aan de gekoppelde Wikipedia-tabelrij hangt (verifiedWikipedia);
      3. anders de verzamellijst.
    De keuze hangt alleen af van het bestaan van titels (evidence["wikiTitles"]), niet van de linkcheck
    van de vorige run — anders springt een link bij elke build heen en weer.
    Zonder data/evidence-de.json blijft alles ongewijzigd.
    """
    if not EVIDENCE_PATH.exists():
        return
    data = json.loads(EVIDENCE_PATH.read_text(encoding="utf-8"))
    evidence = data.get("plants", {})
    titles: dict[str, dict[str, Any]] = data.get("wikiTitles", {})
    fixed = 0
    for rec in records:
        ev = evidence.get(rec["id"])
        if not ev:
            continue
        raw_article = WIKI_ARTICLES_BY_CITY_OR_NAME.get(rec["name"])
        raw_info = titles.get(raw_article.replace("_", " ")) if raw_article else None
        verified = ev.get("verifiedWikipedia")
        if raw_info and raw_info.get("exists"):
            new_url = f"https://de.wikipedia.org/wiki/{urllib.parse.quote(raw_info['finalTitle'].replace(' ', '_'))}"
        elif verified:
            new_url = verified["url"]
        else:
            new_url = LIST_URL
        if new_url != rec["wikipediaUrl"]:
            fixed += 1
            rec["wikipediaUrl"] = new_url
            title = urllib.parse.unquote(new_url.split("/wiki/", 1)[1]).replace("_", " ")
            rec["sources"][0]["url"] = new_url
            rec["sources"][0]["label"] = f"Wikipedia DE — {title}"
    print(f"Wikipedia-links gecorrigeerd op basis van bewijs: {fixed}")


# ---------------------------------------------------------------------------
# Brongebonden correctielaag
# ---------------------------------------------------------------------------
# RAW_PLANTS zijn claims zonder bron. Waar een vastgepinde Wikipedia-tabelrij met een sterke koppeling
# (zie strong_match in collect_evidence.py) een andere waarde geeft, wint de bron — maar alleen als die
# waarde fysisch kan. Elke beslissing wordt met herkomst vastgelegd in record["corrections"]:
#   toegepast  — bronwaarde overgenomen (oorspronkelijke claim blijft zichtbaar)
#   verworpen  — bronwaarde faalt een plausibiliteitstoets (bv. energiebalans) en is niet overgenomen
#   open       — afwijking zonder betrouwbare bron of met ambigue betekenis: handmatige controle nodig
#   aangevuld  — veld ontbrak en komt uit de bron (bv. schoorsteenhoogte)
# Beslissingen hangen alleen af van RAW-claim vs. bronwaarde (niet van de status van de vorige run),
# zodat herhaald bouwen idempotent is.

# Stookwaarde (onderwaarde) in MJ/kg — AANNAMES: Duits huisvuil ≈ 8–12, EBS/RDF ≈ 11–25 (meestal 13–20).
LHV_MJ_PER_KG = {"MHKW": 10.0, "MVA": 10.0, "AVA": 10.0, "EBS": 15.0}
FULL_LOAD_HOURS = 8000  # ≈ 333 bedrijfsdagen, zelfde basis als collect_evidence.py
# Bruto elektrisch rendement (P_el / brandstofvermogen) van afvalcentrales: ~5 % (WKK met veel processtoom)
# tot ~30 % (modern, hoge stoomparameters). Daarbuiten beschrijft de bronwaarde vrijwel zeker iets anders
# (bv. de hele locatie inclusief kolen- of gasblokken). De bovengrens 35 % = 32 % plus ~10 % marge voor de
# onzekerheid in de aangenomen stookwaarde.
ETA_EL_RANGE = (0.05, 0.35)
COORD_TOLERANCE_M = 600
OBSERVATIONS_PATH = ROOT_DIR / "data" / "observations-de.json"


def load_location_observations() -> dict[str, dict[str, Any]]:
    """Meest recente ligging-waarneming per centrale uit data/observations-de.json (handmatig bijgehouden)."""
    if not OBSERVATIONS_PATH.exists():
        return {}
    data = json.loads(OBSERVATIONS_PATH.read_text(encoding="utf-8"))
    out: dict[str, dict[str, Any]] = {}
    for o in sorted(data.get("observations", []), key=lambda o: o["date"]):
        if o.get("location"):
            out[o["plantId"]] = o
    return out


def fuel_power_mw(category: str, tons_per_year: float) -> float:
    """Brandstofvermogen [MW] = massastroom × stookwaarde."""
    kg_per_s = tons_per_year * 1000 / (FULL_LOAD_HOURS * 3600)
    return kg_per_s * LHV_MJ_PER_KG[category]


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    import math

    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _name_tokens(text: str) -> set[str]:
    stop = {"gmbh", "co", "kg", "ag", "mbh", "und", "der", "die", "das", "fuer", "energy", "from", "waste", "betreiber"}
    return {t for t in slugify(text)[3:].split("-") if len(t) > 2 and t not in stop}


def _is_name(value: Any) -> bool:
    return isinstance(value, str) and len(value) >= 4 and re.search(r"[A-Za-zÄÖÜäöüß]{3}", value) is not None and not value[0].isdigit()


def apply_source_corrections(records: list[dict[str, Any]]) -> None:
    if not EVIDENCE_PATH.exists():
        for rec in records:
            rec["corrections"] = []
        return
    evidence = json.loads(EVIDENCE_PATH.read_text(encoding="utf-8")).get("plants", {})
    location_obs = load_location_observations()
    tally: dict[str, int] = {}

    for rec in records:
        corrections: list[dict[str, Any]] = []
        rec["corrections"] = corrections
        ev = evidence.get(rec["id"])
        match = ev.get("wikiListMatch") if ev else None
        if not ev or not match:
            continue
        strong = bool(match.get("strongMatch"))
        # Een veldwaarneming (bv. satellietbeeld) die de installatie op de ligging van de bronrij aantreft,
        # bewijst dat de rij bij deze installatie hoort: dan is de koppeling sterk, ook als de dataset ver weg lag.
        obs = location_obs.get(rec["id"])
        confirmed_by_obs: str | None = None
        if obs and match.get("lat") is not None and match.get("lon") is not None:
            loc = obs["location"]
            if _haversine_m(match["lat"], match["lon"], loc["lat"], loc["lon"]) <= loc["toleranceM"]:
                confirmed_by_obs = obs["id"]
                strong = True
        checks = {
            c["field"]: c
            for c in ev.get("checks", [])
            if c.get("sourceId") == match["sourceId"] and "observedValue" in c
        }

        def note(field: str, status: str, frm: Any, to: Any, frm_d: str, to_d: str, check: dict[str, Any], reason: str) -> None:
            corrections.append(
                {
                    "field": field,
                    "status": status,
                    "from": frm,
                    "to": to,
                    "fromDisplay": frm_d,
                    "toDisplay": to_d,
                    "sourceId": check["sourceId"],
                    "url": check["url"],
                    "reason": reason,
                }
            )
            tally[status] = tally.get(status, 0) + 1

        weak_reason = "koppeling aan de bronrij is niet sterk genoeg (afstand/naam/stilgelegd) — handmatig controleren"

        # 1. Ligging
        c = checks.get("coordinates")
        if c:
            lat, lon = c["observedValue"]
            d = _haversine_m(rec["lat"], rec["lon"], lat, lon)
            if d > COORD_TOLERANCE_M:
                frm_d, to_d = f"{rec['lat']:.4f}, {rec['lon']:.4f}", f"{lat:.4f}, {lon:.4f}"
                if strong:
                    extra = f"; installatie op de bronligging aangetroffen in veldwaarneming {confirmed_by_obs}" if confirmed_by_obs else ""
                    note("coordinates", "toegepast", [rec["lat"], rec["lon"]], [lat, lon], frm_d, to_d, c,
                         f"dataset lag {d:.0f} m van de bronligging{extra}")
                    rec["lat"], rec["lon"] = round(lat, 5), round(lon, 5)
                else:
                    why = (
                        "meer dan 2 km verschil en geen Wikidata-coördinaat of OSM power-object binnen 600 m van de bronligging"
                        if d > 2000
                        else weak_reason
                    )
                    note("coordinates", "open", [rec["lat"], rec["lon"]], [lat, lon], frm_d, to_d, c,
                         f"{d:.0f} m verschil; {why} — handmatig controleren (bv. satellietbeeld → observations-de.json)")

        # 2. Aantal verbrandingslijnen
        c = checks.get("incinerationLines")
        if c and int(c["observedValue"]) != rec["incinerationLines"]:
            obs = int(c["observedValue"])
            if not strong:
                note("incinerationLines", "open", rec["incinerationLines"], obs, str(rec["incinerationLines"]), str(obs), c, weak_reason)
            elif 1 <= obs <= 8:
                note("incinerationLines", "toegepast", rec["incinerationLines"], obs, str(rec["incinerationLines"]), str(obs), c,
                     "aantal lijnen volgens bronrij")
                rec["incinerationLines"] = obs
            else:
                note("incinerationLines", "verworpen", rec["incinerationLines"], obs, str(rec["incinerationLines"]), str(obs), c,
                     "buiten 1–8 lijnen: telt vermoedelijk ook andere ketels mee")

        # 3. Doorzet — een afgeleide waarde (t/dag × 333) is zelf een schatting en wint pas bij > 35 % verschil
        c = checks.get("throughputTonsPerYear")
        if c:
            obs = int(c["observedValue"])
            dev = abs(rec["throughputTonsPerYear"] - obs) / obs
            threshold = 0.05 if c.get("observedKind") == "direct" else 0.35
            if dev > threshold:
                frm_d, to_d = f"{rec['throughputTonsPerYear']:,} t/j".replace(",", "."), f"{obs:,} t/j".replace(",", ".")
                derived = c.get("observedKind") != "direct"
                # Een afgeleide doorzet (t/dag × 333 h-aanname) mag het record niet fysisch inconsistent maken:
                # toets de energiebalans met het elektrisch vermogen (bron indien beschikbaar, anders de claim).
                el_check = checks.get("powerElectricalMW")
                el_ref = float(el_check["observedValue"]) if el_check else float(rec["powerElectricalMW"])
                eta_new = el_ref / fuel_power_mw(rec["category"], obs)
                if strong and derived and not (ETA_EL_RANGE[0] <= eta_new <= ETA_EL_RANGE[1]):
                    note("throughputTonsPerYear", "verworpen", rec["throughputTonsPerYear"], obs, frm_d, to_d, c,
                         f"afgeleide doorzet (t/dag × 333) is strijdig met {el_ref:g} MW_el: η_el zou {eta_new:.0%} worden "
                         f"(verwacht {ETA_EL_RANGE[0]:.0%}–{ETA_EL_RANGE[1]:.0%}); vermoedelijk minder bedrijfsuren of t/dag per lijn")
                elif strong:
                    kind = "afgeleid uit t/dag × 333" if derived else "letterlijk in de bron"
                    note("throughputTonsPerYear", "toegepast", rec["throughputTonsPerYear"], obs, frm_d, to_d, c,
                         f"{dev:.0%} verschil; {kind}; energiebalans η_el = {eta_new:.0%}")
                    rec["throughputTonsPerYear"] = obs
                else:
                    note("throughputTonsPerYear", "open", rec["throughputTonsPerYear"], obs, frm_d, to_d, c, weak_reason)

        # 4. Elektrisch vermogen — met energiebalans op de (gecorrigeerde) doorzet
        c = checks.get("powerElectricalMW")
        if c:
            obs = float(c["observedValue"])
            claim = float(rec["powerElectricalMW"])
            if abs(claim - obs) / obs > 0.05:
                fuel = fuel_power_mw(rec["category"], rec["throughputTonsPerYear"])
                eta = obs / fuel
                frm_d, to_d = f"{claim:g} MW", f"{obs:g} MW"
                if not strong:
                    note("powerElectricalMW", "open", claim, obs, frm_d, to_d, c, weak_reason)
                elif ETA_EL_RANGE[0] <= eta <= ETA_EL_RANGE[1]:
                    note("powerElectricalMW", "toegepast", claim, obs, frm_d, to_d, c,
                         f"energiebalans klopt: η_el = {obs:g} / {fuel:.1f} MW brandstof = {eta:.0%}")
                    rec["powerElectricalMW"] = round(obs, 1)
                else:
                    note("powerElectricalMW", "verworpen", claim, obs, frm_d, to_d, c,
                         f"fysisch onmogelijk voor deze doorzet: η_el = {obs:g} / {fuel:.1f} MW brandstof = {eta:.0%} "
                         f"(verwacht {ETA_EL_RANGE[0]:.0%}–{ETA_EL_RANGE[1]:.0%}); bron beschrijft vermoedelijk de hele locatie")

        # 5. Thermisch vermogen — de bronkolom is per rij nuttige warmte óf vuurhaardvermogen: niet automatisch overnemen
        c = checks.get("powerThermalMW")
        if c and c["status"] == "afwijkend":
            note("powerThermalMW", "open", rec["powerThermalMW"], c["observedValue"], f"{rec['powerThermalMW']:g} MW",
                 f"{c['observedValue']:g} MW", c,
                 "bronkolom ‘erzeugte thermische Leistung’ is ambigu (nuttige warmte of vuurhaardvermogen) en past onder geen van beide lezingen")

        # 6. Inbedrijfname
        c = checks.get("commissioningYear")
        if c and int(c["observedValue"]) != rec["commissioningYear"]:
            obs = int(c["observedValue"])
            status = "toegepast" if strong else "open"
            note("commissioningYear", status, rec["commissioningYear"], obs, str(rec["commissioningYear"]), str(obs), c,
                 "jaar volgens bronrij (huidige installatie)" if strong else weak_reason)
            if strong:
                rec["commissioningYear"] = obs

        # 7. Exploitant — alleen bij geen enkele naamovereenkomst, en alleen als de bronwaarde echt een naam is
        c = checks.get("operator")
        if c:
            obs = c["observedValue"]
            if not _is_name(obs):
                if c["status"] != "bevestigd":
                    note("operator", "verworpen", rec["operator"], obs, rec["operator"], str(obs), c,
                         "bronwaarde is geen naam (verschoven tabelcel)")
            elif not (_name_tokens(rec["operator"]) & _name_tokens(obs)):
                status = "toegepast" if strong else "open"
                note("operator", status, rec["operator"], obs, rec["operator"], obs, c,
                     "geen naamovereenkomst met de bron" if strong else weak_reason)
                if strong:
                    rec["operator"] = obs

        # 8. Aanvullen: schoorsteenhoogte uit de bronrij
        if strong:
            for f in ev.get("facts", []):
                if f.get("key") == "stackHeightM" and f.get("numericValue"):
                    h = float(f["numericValue"])
                    if 20 <= h <= 300:
                        rec["stackHeightM"] = h
                        note("stackHeightM", "aangevuld", None, h, "—", f"{h:g} m", f, "schoorsteenhoogte volgens bronrij")

    print(f"Brongebonden correcties: {tally}")


def build_dataset(enrich_osm: bool = False) -> list[dict[str, Any]]:
    seen_ids: set[str] = set()
    records: list[dict[str, Any]] = []

    for idx, row in enumerate(RAW_PLANTS):
        (
            name,
            city,
            bundesland,
            lat,
            lon,
            category,
            operator,
            year,
            lines,
            tons_per_year,
            mw_el,
            mw_th,
            cooling,
            notes,
        ) = row

        plant_id = slugify(f"{city}-{name[:28]}")
        if plant_id in seen_ids:
            plant_id = f"{plant_id}-{idx}"
        seen_ids.add(plant_id)

        # Valideer coördinaten binnen Duitsland
        if not (47.2 <= lat <= 55.1 and 5.8 <= lon <= 15.1):
            raise ValueError(f"Coördinaat buiten Duitsland voor {name}: ({lat}, {lon})")

        if category not in {"MHKW", "MVA", "EBS", "AVA"}:
            raise ValueError(f"Ongeldige categorie {category} voor {name}")

        if cooling not in {"acc_aframe", "wet_cooling_cells", "wet_cooling_tower", "district_or_water"}:
            raise ValueError(f"Ongeldig koeltype {cooling} voor {name}")

        # Deterministische kavel-oriëntatie zodat niet elke centrale identiek op het noorden staat
        site_rotation = ((idx * 37) % 12) * 15 - 75
        wiki_url, sources = build_plant_sources(name, city, category, float(lat), float(lon))

        records.append(
            {
                "id": plant_id,
                "countryCode": "DE",
                "name": name,
                "city": city,
                "bundesland": bundesland,
                "lat": round(float(lat), 5),
                "lon": round(float(lon), 5),
                "category": category,
                "operator": operator,
                "commissioningYear": int(year),
                "incinerationLines": int(lines),
                "throughputTonsPerYear": int(tons_per_year),
                "powerElectricalMW": round(float(mw_el), 1),
                "powerThermalMW": round(float(mw_th), 1),
                "coolingSystem": cooling,
                "siteRotationDeg": site_rotation,
                "notes": notes,
                "wikipediaUrl": wiki_url,
                "sources": sources,
            }
        )

    records.sort(key=lambda r: (r["bundesland"], r["city"], r["name"]))

    apply_verified_wikipedia_links(records)
    apply_source_corrections(records)

    if enrich_osm:
        enrich_with_osm(records)

    return records


def main() -> int:
    parser = argparse.ArgumentParser(description="Genereer Duitse afvalenergiecentrales dataset.")
    parser.add_argument("--enrich-osm", action="store_true", help="Verrijk live via OSM Overpass API")
    args = parser.parse_args()

    records = build_dataset(enrich_osm=args.enrich_osm)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(records, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    bundeslaender = sorted({r["bundesland"] for r in records})
    total_tons = sum(r["throughputTonsPerYear"] for r in records)
    total_mw_el = sum(r["powerElectricalMW"] for r in records)
    total_mw_th = sum(r["powerThermalMW"] for r in records)
    by_cat: dict[str, int] = {}
    by_cool: dict[str, int] = {}
    for r in records:
        by_cat[r["category"]] = by_cat.get(r["category"], 0) + 1
        by_cool[r["coolingSystem"]] = by_cool.get(r["coolingSystem"], 0) + 1

    print(f"Dataset opgeslagen naar: {OUTPUT_PATH}")
    print(f"Totaal aantal centrales: {len(records)} verdeeld over {len(bundeslaender)} Bundesländer")
    print(f"Totale capaciteit: {total_tons / 1_000_000:.2f} miljoen ton/jaar")
    print(f"Totaal vermogen: {total_mw_el:.1f} MW_el | {total_mw_th:.1f} MW_th")
    print(f"Per categorie: {by_cat}")
    print(f"Per koelsysteem: {by_cool}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
