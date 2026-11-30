# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Single-page React app: an interactive map of German waste-to-energy plants (MHKW / MVA / EBS / AVA, ~107 plants across all 16 Bundesländer) plus a parametric 3D "plant builder" in which each plant's site is assembled from modular components (A-frame air-cooled condensers, boiler houses, chimneys, custom ducts, etc.). UI text, code comments and test names are in **Dutch**; keep new UI strings and comments in Dutch for consistency.

Stack: Vite 6 + React 18 + TypeScript (strict), Tailwind v4 (via `@tailwindcss/vite`), zustand, maplibre-gl, three.js via @react-three/fiber + drei, vitest. Git repository, remote https://github.com/MeindertvV/energiecentrales (public, branch `main`); `.gitignore` excludes `node_modules`, `dist*`, `.cache/` and `.env*`.

## Commands

```powershell
npm run dev          # Vite dev server on :5173 (host: true)
npm run build        # tsc -b (type-check) + vite build -> dist/
npm run preview      # serve dist/ (layouts API still works here)
npm test             # vitest run (all tests)
npx vitest run -t "A-frame"            # single test by name substring
npx tsc -b                             # type-check only
npm run data:build   # python scripts/build_dataset_de.py -> regenerates data/plants-de.json
npm run data:evidence  # python scripts/collect_evidence.py -> data/evidence-de.json (network, cached in .cache/evidence/)
python scripts/collect_evidence.py --refresh     # ignore cache, refetch everything
python scripts/collect_evidence.py --no-photon   # skip the slow OSM/Photon step (~1 req/s)
python scripts/collect_evidence.py --overpass    # also fetch OSM outlines -> data/osm-outlines-de.json (public Overpass is often at capacity)
python scripts/fetch_osm_footprints.py # network: Photon + OSM API -> data/osm-footprints-de.json (incremental)
```

Order matters when the dataset changes: `data:evidence` → `data:build` (applies verified Wikipedia links) → `data:evidence` again (so the link checks reflect the fixed URLs) → `npm test`.

There is no linter configured.

**Publishing.** The app is published as a static build on the user's Cloudflare Pages site (https://meindertvanvlastuin.pages.dev/energiecentrales/, Pages project `meindertvanvlastuin`). `npm run build:site` runs the tests, the type-check and `vite build --base=/energiecentrales/` into `dist-site/`. Publish with `C:\Users\User\Documents\Claude\meindertvanvlastuin.nl\publiceren.ps1`, which runs `build:site`, mirrors `dist-site/` to `public/energiecentrales/` and deploys with wrangler. On static hosting `/api/layouts` does not exist, so saved 3D layouts fall back to each visitor's localStorage. Build `build:site` from npm/PowerShell, not from Git Bash: Git Bash rewrites `/energiecentrales/` into a Windows path.

## Architecture

**Data pipeline.** `data/plants-de.json` is *generated* — the source of truth is the `RAW_PLANTS` tuple list in `scripts/build_dataset_de.py`. Edit plants there and rerun `npm run data:build`; don't hand-edit the JSON. The script derives the slug `id` (`de-<city>-<name[:28]>`), a deterministic `siteRotationDeg`, Wikipedia URLs (`WIKI_ARTICLES_BY_CITY_OR_NAME`) and six `sources` per plant, and validates coords/category/cooling enums. The JSON is imported statically into the bundle by the store and the tests. `fetch_osm_footprints.py` writes `data/osm-footprints-de.json` (types in `src/types/osm.ts`), but nothing in `src/` consumes it yet.

**Evidence layer.** The values in `RAW_PLANTS` are claims, not measurements. `scripts/collect_evidence.py` checks each claim against live public sources and writes `data/evidence-de.json`: the dewiki "Liste von Müllverbrennungsanlagen in Deutschland" (active + decommissioned tables) and the EBS table in "Ersatzbrennstoffkraftwerk" (both pinned by revision ID/permalink), MediaWiki API (does the linked article exist?), Wikidata (P625/P571/P2109) and Photon (OSM object). Plants are matched to table rows by distance + name tokens with the city name removed (`distinct_name_sim`) to avoid same-city false matches; rows without coordinates require the row's primary location to equal the city. Each check has status `bevestigd | plausibel | afwijkend` with claimed vs observed value, a machine-readable `observedValue` (+ `observedKind: direct | afgeleid`) and a source link; throughput from t/day is annualised ×333 (≈8000 h) and marked `afgeleid`. `wikiListMatch.strongMatch` says whether the row is trustworthy enough to correct from (active/EBS table only; ≤2 km, or >2 km but confirmed within 600 m by Wikidata or an OSM `power=*` object; coordinate-less EBS rows need the row's primary site to equal the city). The `powerThermalMW` check tests both readings of the Wikipedia column (useful heat ±15/35 %, or furnace input with P_el+Q_th ≤ X ≤ (P_el+Q_th)/0.6).

**Correction layer.** `apply_source_corrections` in the build script turns evidence into data, with provenance in each plant's `corrections` array (`toegepast | verworpen | open | aangevuld`, original value, permalink, reason). Only strong matches correct anything; P_el is accepted only if the energy balance holds (η_el = P_el / (t/a × LHV / 8000 h) within 5–35 %, LHV 10 MJ/kg household waste, 15 MJ/kg EBS), operators only if the source cell is a real name, derived throughput only at >35 % difference, `powerThermalMW` never (ambiguous column → `open`). Chimney height from the row fills `stackHeightM`. Decisions depend only on RAW claim vs source value, so rebuilding is idempotent. `collect_evidence.py` marks checks of corrected fields with `correctedFrom`, and the EvidencePanel shows them as "Gecorrigeerd uit bron", not as originally confirmed. Wikipedia links are still fixed by `apply_verified_wikipedia_links`.

**Field observations.** `data/observations-de.json` is hand-maintained (not generated): one entry per user report (aerial photo, satellite check, visit), with findings and observed values as exact numbers or `[min, max]` ranges (location, lines, stack height, ACC streets/cells/table height/windwalls). `src/lib/observations.ts` exposes them; the generator clamps its calculation into them, the EvidencePanel lists them, and tests check that the dataset, the generated scene **and** the uncalibrated physics calculation fall inside them. When the user reports something about a plant, add it here rather than patching numbers. Frontend access goes through `src/lib/evidence.ts` (`getPlantEvidence`, `evidenceLevel`, `sourceLocation`); it feeds `EvidencePanel` (inspector "Bron & Info" tab), the sidebar evidence filter (`evidenceFilter` in the store), the map popup and the green "ligging volgens bron" marker/offset line on the map.

**Tests encode dataset invariants** (`src/__tests__/plantBuilder.test.ts`): ≥95 unique plants, all 16 Bundesländer, ≥55 MHKW/MVA and ≥30 EBS, lat/lon inside Germany, ≥5 sources and a `de.wikipedia.org` URL per plant, exactly **19** component types in the catalog, and every plant's generated scene must contain a `boiler_house` and `chimney_stack` (plus `acc_aframe` when `coolingSystem === 'acc_aframe'`). Changes to the dataset or catalog must keep these passing (or update them deliberately). `src/__tests__/evidence.test.ts` requires an evidence record per plant, pinned Wikipedia revisions, ≥75 % of plants matched to a table row, no far-away matches with a different name, and no dataset Wikipedia link that the API reports as missing.

**State** lives in one zustand store, `src/store/useAppStore.ts`: plant list + map filters (`useFilteredPlants()` hook), layout mode (`map` | `split` | `3d`), and the builder state (`activeComponents`, selection, undo/redo stacks capped at 30 snapshots of deep-cloned component arrays, dirty/save status). Selecting a plant loads its saved layout if one exists, otherwise `generateDefaultPlantScene(plant)` (`src/lib/generateDefaultPlantScene.ts`) builds a default scene from the plant's specs (lines, throughput, MW, cooling type) in metres.

**Layout persistence** is two-tier. `vite.config.ts` contains a custom plugin (`plantLayoutsPersistencePlugin`) that serves `GET /api/layouts`, `PUT|DELETE /api/layouts/:plantId` from both the dev and preview servers, persisting to `data/custom-layouts.json` (atomic tmp-file rename). The store always mirrors layouts to localStorage (`ecww_custom_layouts_v2`) and silently falls back to it when the API is unavailable (static hosting of `dist/`). Server layouts override local ones on load.

**3D component model.** A scene is a flat list of `PlantComponentInstance` (`src/types/scene3d.ts`): `{ id, type, label, position [x,y,z] m, rotationYDeg, colorOverride?, params }`, where `params` is typed per `type` through `ModuleParamsMap`. Adding or changing a module type touches several places that must stay in sync:
1. `src/types/scene3d.ts` — `PlantModuleType` union, the `*Params` interface, `ModuleParamsMap`.
2. `src/lib/componentCatalog.ts` — `COMPONENT_CATALOG` entry (category, name, default color/params); `createComponentInstance()` builds instances from it.
3. `src/components/three/modules/*` — the geometry component (`AccAFrameModule`, `StandardPlantModules`, `CustomParametricModules`).
4. `src/components/three/PlantComponentNode.tsx` — the render `switch` and `getComponentBoundsSummary()` (used for selection rings/labels and by tests).
5. `src/components/builder/InspectorPanel.tsx` — `PARAM_SCHEMA` keyed by type drives the parameter editor UI.
6. The test's count of 19 types.

**ACC sizing is physics, not rules of thumb** (`src/lib/accSizing.ts`, pure): condenser duty Q = P_el·(1/η−1); cell capacity ρ·V̇_fan·c_p·ΔT_air → cells = ⌈Q/Q_cell⌉ (≤6 per street); table height from the max inlet velocity under the deck (and ≥0.6·D_fan, ≥5 m); steam duct from continuity at ≈50 °C; windwalls run from the deck to the top of the steam header (`windwallHeightM` is measured above the deck, walls on all four sides). Every constant is a named assumption with its range in `ACC_KENTALLEN`. `src/__tests__/physicsAndObservations.test.ts` checks energy closure, minimal cell count, inlet velocity, continuity, apex angle and calibration against observations. The default scene's chimney uses `plant.stackHeightM` when the source gives one.

A-frame ACC geometry is computed analytically (`computeAccAFrameApexHeight` in the catalog, `computeAFrameSlopeTransforms` in `AccAFrameModule.tsx`); the test verifies both slopes meet exactly at the apex and that the rendered apex angle equals `apexAngleDeg` (both use `A_FRAME_HALF_BASE_FRACTION`), so keep those functions pure and exported.

**UI composition** (`src/App.tsx`): header with mode switch → `PlantFilterSidebar` + `GermanyPlantMap` (maplibre, keyless raster basemaps chosen by `mapStyle`: Esri World Dark Gray + label overlay / Esri World Imagery / OSM; CARTO was dropped because it now serves "API KEY REQUIRED" tiles) and/or `PlantBuilderViewport` (R3F canvas, transform gizmos, optional satellite ground plane via `GroundSatellitePlane`) + `ComponentCatalogBar` + `InspectorPanel`.
