import React, { useEffect, useMemo, useRef } from 'react';
import maplibregl, { type StyleSpecification } from 'maplibre-gl';
import { Compass, Layers, LocateFixed, Sparkles } from 'lucide-react';
import { useAppStore, useFilteredPlants, type MapBaseStyle } from '../../store/useAppStore';
import { COOLING_SYSTEM_LABELS } from '../../types/plant';
import { GERMANY_BORDER_GEOJSON } from '../../lib/germanyOutlineGeoJson';
import {
  EVIDENCE_LEVEL_COLORS,
  EVIDENCE_LEVEL_LABELS,
  evidenceLevel,
  getPlantEvidence,
  sourceLocation,
  type EvidenceLevel,
} from '../../lib/evidence';

function buildMapStyle(base: MapBaseStyle): StyleSpecification {
  // Alleen sleutelvrije tegelbronnen: CARTO levert sinds kort zonder API-sleutel een 'API KEY REQUIRED'-tegel.
  // overlayTiles = transparante laag met plaatsnamen bovenop de basiskaart.
  const tileSources: Record<
    MapBaseStyle,
    { tiles: string[]; attribution: string; maxzoom: number; overlayTiles?: string[] }
  > = {
    dark: {
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      overlayTiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      ],
      attribution: '&copy; Esri, HERE, Garmin, &copy; OpenStreetMap-bijdragers',
      maxzoom: 16,
    },
    satellite: {
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      attribution: '&copy; Esri, Maxar, Earthstar Geographics',
      maxzoom: 19,
    },
    osm: {
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      attribution: '&copy; OpenStreetMap contributors',
      maxzoom: 19,
    },
  };

  const chosen = tileSources[base];

  return {
    version: 8,
    sources: {
      basemap: {
        type: 'raster',
        tiles: chosen.tiles,
        tileSize: 256,
        attribution: chosen.attribution,
        maxzoom: chosen.maxzoom,
      },
      ...(chosen.overlayTiles
        ? { 'basemap-labels': { type: 'raster' as const, tiles: chosen.overlayTiles, tileSize: 256, maxzoom: chosen.maxzoom } }
        : {}),
      'de-border': {
        type: 'geojson',
        data: GERMANY_BORDER_GEOJSON,
      },
    },
    layers: [
      {
        id: 'bg-fallback',
        type: 'background',
        paint: {
          'background-color': base === 'osm' ? '#e2e8f0' : '#090f1d',
        },
      },
      {
        id: 'basemap-tiles',
        type: 'raster',
        source: 'basemap',
        paint: {
          'raster-opacity': 1,
          'raster-fade-duration': 200,
        },
      },
      ...(chosen.overlayTiles
        ? [{ id: 'basemap-labels', type: 'raster' as const, source: 'basemap-labels', paint: { 'raster-fade-duration': 200 } }]
        : []),
      {
        id: 'de-border-fill',
        type: 'fill',
        source: 'de-border',
        paint: {
          'fill-color': base === 'dark' ? '#1e293b' : 'transparent',
          'fill-opacity': base === 'dark' ? 0.22 : 0,
        },
      },
      {
        id: 'de-border-line',
        type: 'line',
        source: 'de-border',
        paint: {
          'line-color': base === 'osm' ? '#334155' : '#fbbf24',
          'line-width': 1.6,
          'line-opacity': 0.55,
        },
      },
    ],
  };
}

export const GermanyPlantMap: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);

  const filteredPlants = useFilteredPlants();
  const selectedPlantId = useAppStore((s) => s.selectedPlantId);
  const selectPlant = useAppStore((s) => s.selectPlant);
  const mapStyle = useAppStore((s) => s.mapStyle);
  const setMapStyle = useAppStore((s) => s.setMapStyle);
  const savedLayouts = useAppStore((s) => s.savedLayouts);
  const layoutMode = useAppStore((s) => s.layoutMode);

  const plantsGeoJson = useMemo(() => {
    return {
      type: 'FeatureCollection' as const,
      features: filteredPlants.map((p) => ({
        type: 'Feature' as const,
        id: p.id,
        properties: {
          id: p.id,
          name: p.name,
          city: p.city,
          bundesland: p.bundesland,
          category: p.category,
          operator: p.operator,
          lines: p.incinerationLines,
          tons: p.throughputTonsPerYear,
          mwEl: p.powerElectricalMW ?? 0,
          mwTh: p.powerThermalMW ?? 0,
          cooling: p.coolingSystem,
          coolingLabel: COOLING_SYSTEM_LABELS[p.coolingSystem],
          isAFrame: p.coolingSystem === 'acc_aframe' ? 1 : 0,
          isCustomized: savedLayouts[p.id] ? 1 : 0,
          isSelected: p.id === selectedPlantId ? 1 : 0,
          evidenceLevel: evidenceLevel(getPlantEvidence(p.id)),
          evConfirmed: getPlantEvidence(p.id)?.summary.confirmed ?? 0,
          evDeviating: getPlantEvidence(p.id)?.summary.deviating ?? 0,
          evTotal: getPlantEvidence(p.id)?.summary.total ?? 0,
          radius: Math.max(5.5, Math.min(13, 4.5 + Math.sqrt(p.throughputTonsPerYear / 40000) * 2.4)),
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [p.lon, p.lat],
        },
      })),
    };
  }, [filteredPlants, savedLayouts, selectedPlantId]);

  // Ligging volgens onafhankelijke bronnen voor de geselecteerde centrale (bewijslaag)
  const selectedPlant = useAppStore((s) => s.plants.find((p) => p.id === s.selectedPlantId));
  const selectedSourceLoc = useMemo(
    () => (selectedPlant ? sourceLocation(getPlantEvidence(selectedPlant.id)) : null),
    [selectedPlant]
  );
  const evidenceGeoJson = useMemo(() => {
    if (!selectedPlant || !selectedSourceLoc) {
      return { type: 'FeatureCollection' as const, features: [] };
    }
    const from: [number, number] = [selectedPlant.lon, selectedPlant.lat];
    const to: [number, number] = [selectedSourceLoc.lon, selectedSourceLoc.lat];
    return {
      type: 'FeatureCollection' as const,
      features: [
        { type: 'Feature' as const, properties: { kind: 'offset' }, geometry: { type: 'LineString' as const, coordinates: [from, to] } },
        { type: 'Feature' as const, properties: { kind: 'source' }, geometry: { type: 'Point' as const, coordinates: to } },
      ],
    };
  }, [selectedPlant, selectedSourceLoc]);
  const evidenceRef = useRef(evidenceGeoJson);
  evidenceRef.current = evidenceGeoJson;

  const attachEvidenceLayers = (map: maplibregl.Map, data: typeof evidenceGeoJson) => {
    const existing = map.getSource('evidence') as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      return;
    }
    map.addSource('evidence', { type: 'geojson', data });
    map.addLayer({
      id: 'evidence-offset-line',
      type: 'line',
      source: 'evidence',
      filter: ['==', ['get', 'kind'], 'offset'],
      paint: { 'line-color': '#34d399', 'line-width': 2, 'line-dasharray': [2, 2], 'line-opacity': 0.9 },
    });
    map.addLayer({
      id: 'evidence-source-point',
      type: 'circle',
      source: 'evidence',
      filter: ['==', ['get', 'kind'], 'source'],
      paint: {
        'circle-radius': 7,
        'circle-color': 'rgba(52, 211, 153, 0.15)',
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#34d399',
      },
    });
  };

  const attachPlantLayers = (map: maplibregl.Map, data: typeof plantsGeoJson) => {
    attachEvidenceLayers(map, evidenceRef.current);
    if (map.getSource('plants')) {
      (map.getSource('plants') as maplibregl.GeoJSONSource).setData(data);
      return;
    }

    map.addSource('plants', {
      type: 'geojson',
      data,
    });

    // Buitenste gloed voor geselecteerde centrale
    map.addLayer({
      id: 'plants-selected-halo',
      type: 'circle',
      source: 'plants',
      filter: ['==', ['get', 'isSelected'], 1],
      paint: {
        'circle-radius': ['+', ['get', 'radius'], 9],
        'circle-color': '#f59e0b',
        'circle-opacity': 0.35,
        'circle-stroke-width': 2,
        'circle-stroke-color': '#fde68a',
      },
    });

    // Ring voor aangepaste 3D-opbouw
    map.addLayer({
      id: 'plants-custom-ring',
      type: 'circle',
      source: 'plants',
      filter: ['==', ['get', 'isCustomized'], 1],
      paint: {
        'circle-radius': ['+', ['get', 'radius'], 4],
        'circle-color': 'transparent',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#34d399',
      },
    });

    // Hoofdcirkel per centrale
    map.addLayer({
      id: 'plants-circle',
      type: 'circle',
      source: 'plants',
      paint: {
        'circle-radius': ['get', 'radius'],
        'circle-color': [
          'match',
          ['get', 'category'],
          'EBS',
          '#06b6d4', // Cyaan voor EBS/RDF-krachtcentrales
          'AVA',
          '#a855f7', // Paars voor AVA
          'MVA',
          '#f97316', // Oranje voor MVA
          '#f59e0b', // Amber voor MHKW
        ],
        'circle-opacity': 0.92,
        'circle-stroke-width': [
          'case',
          ['==', ['get', 'isSelected'], 1],
          2.6,
          ['==', ['get', 'isAFrame'], 1],
          1.6,
          1.0,
        ],
        'circle-stroke-color': [
          'case',
          ['==', ['get', 'isSelected'], 1],
          '#ffffff',
          ['==', ['get', 'isAFrame'], 1],
          '#fef08a',
          '#0f172a',
        ],
      },
    });
  };

  // Init MapLibre
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(mapStyle),
      center: [10.35, 51.18],
      zoom: 5.65,
      minZoom: 4,
      maxZoom: 18.5,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });
    popupRef.current = popup;

    map.on('load', () => {
      attachPlantLayers(map, plantsGeoJson);
    });

    map.on('mouseenter', 'plants-circle', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const feat = e.features?.[0];
      if (!feat || feat.geometry.type !== 'Point') return;
      const coords = feat.geometry.coordinates.slice() as [number, number];
      const p = feat.properties || {};

      const tonsFormatted = Number(p.tons || 0).toLocaleString('nl-NL');
      const customBadge =
        Number(p.isCustomized) === 1
          ? `<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:999px;background:#065f46;color:#a7f3d0;font-size:10px;font-weight:600;">Custom 3D</span>`
          : '';

      popup
        .setLngLat(coords)
        .setHTML(
          `<div style="min-width:210px;font-family:system-ui,sans-serif;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span style="font-size:10px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#fbbf24;">${p.category} &bull; ${p.bundesland}</span>
              ${customBadge}
            </div>
            <div style="font-size:13px;font-weight:700;color:#f8fafc;margin-top:2px;">${p.name}</div>
            <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">${p.city} — ${p.operator}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:11px;border-top:1px solid #334155;padding-top:5px;">
              <div><span style="color:#94a3b8;">Doorzet:</span> <strong>${tonsFormatted} t/j</strong></div>
              <div><span style="color:#94a3b8;">Lijnen:</span> <strong>${p.lines}</strong></div>
              <div><span style="color:#94a3b8;">Stroom:</span> <strong>${p.mwEl} MW<sub>el</sub></strong></div>
              <div><span style="color:#94a3b8;">Warmte:</span> <strong>${p.mwTh} MW<sub>th</sub></strong></div>
            </div>
            <div style="margin-top:5px;font-size:11px;color:#bae6fd;">Koeling: <strong>${p.coolingLabel}</strong></div>
            <div style="margin-top:5px;font-size:11px;color:${EVIDENCE_LEVEL_COLORS[p.evidenceLevel as EvidenceLevel] ?? '#94a3b8'};">
              Bewijs: <strong>${EVIDENCE_LEVEL_LABELS[p.evidenceLevel as EvidenceLevel] ?? '—'}</strong>
              ${Number(p.evTotal) > 0 ? `(${p.evConfirmed}/${p.evTotal} bevestigd${Number(p.evDeviating) > 0 ? `, ${p.evDeviating} afwijkend` : ''})` : ''}
            </div>
            <div style="margin-top:5px;font-size:10px;color:#fcd34d;">Klik om in 3D te bouwen / bekijken &rarr;</div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'plants-circle', () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    map.on('click', 'plants-circle', (e) => {
      const feat = e.features?.[0];
      const plantId = feat?.properties?.id;
      if (plantId) {
        selectPlant(String(plantId), true);
      }
    });

    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      popup.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update basemap style
  const prevStyleRef = useRef<MapBaseStyle>(mapStyle);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevStyleRef.current === mapStyle) return;
    prevStyleRef.current = mapStyle;

    map.setStyle(buildMapStyle(mapStyle));
    map.once('styledata', () => {
      attachPlantLayers(map, plantsGeoJson);
    });
  }, [mapStyle, plantsGeoJson]);

  // Update GeoJSON data
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.isStyleLoaded()) {
      attachPlantLayers(map, plantsGeoJson);
    } else {
      map.once('load', () => attachPlantLayers(map, plantsGeoJson));
    }
  }, [plantsGeoJson]);

  // Update bewijslaag bij selectie
  useEffect(() => {
    const map = mapRef.current;
    if (map && map.isStyleLoaded() && map.getSource('evidence')) {
      attachEvidenceLayers(map, evidenceGeoJson);
    }
  }, [evidenceGeoJson]);

  // Fly to selected plant
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlantId) return;
    const plant = filteredPlants.find((p) => p.id === selectedPlantId)
      ?? useAppStore.getState().plants.find((p) => p.id === selectedPlantId);
    if (!plant) return;

    map.resize();
    map.flyTo({
      center: [plant.lon, plant.lat],
      zoom: mapStyle === 'satellite' ? 15.6 : Math.max(map.getZoom(), 9.2),
      duration: 950,
      essential: true,
    });
  }, [selectedPlantId, layoutMode]);

  const resetGermanyOverview = () => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: [10.35, 51.18],
      zoom: 5.65,
      pitch: 0,
      bearing: 0,
      duration: 800,
    });
  };

  const zoomSatelliteToSelected = () => {
    const map = mapRef.current;
    const plant = useAppStore.getState().plants.find((p) => p.id === selectedPlantId);
    if (!map || !plant) return;
    setMapStyle('satellite');
    setTimeout(() => {
      map.flyTo({
        center: [plant.lon, plant.lat],
        zoom: 16.2,
        duration: 900,
      });
    }, 80);
  };

  return (
    <div className="relative h-full w-full bg-slate-950 select-none">
      <div ref={containerRef} className="h-full w-full" />

      {/* Bovenste kaart-controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border border-slate-700/80 bg-slate-900/90 p-1 backdrop-blur-md shadow-lg">
          <Layers className="w-3.5 h-3.5 text-slate-400 mx-1.5" />
          {(
            [
              { id: 'dark', label: 'Donker' },
              { id: 'satellite', label: 'Satelliet' },
              { id: 'osm', label: 'OSM Kaart' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              onClick={() => setMapStyle(opt.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition ${
                mapStyle === opt.id
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {selectedPlantId && (
          <button
            onClick={zoomSatelliteToSelected}
            title="Zoom op satellietfoto van de echte centrale"
            className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-950/85 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-900/90 backdrop-blur-md shadow-lg transition"
          >
            <LocateFixed className="w-3.5 h-3.5 text-sky-400" />
            Zoom Luchtfoto
          </button>
        )}

        <button
          onClick={resetGermanyOverview}
          title="Toon heel Duitsland"
          className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 backdrop-blur-md shadow-lg transition"
        >
          <Compass className="w-3.5 h-3.5 text-amber-400" />
          Heel Duitsland
        </button>
      </div>

      {/* Bewijs: ligging volgens bronnen */}
      {selectedPlant && selectedSourceLoc && (
        <div className="absolute top-14 right-3 z-10 max-w-[260px] rounded-xl border border-emerald-500/30 bg-slate-900/90 px-3 py-2 text-[11px] text-slate-300 backdrop-blur-md shadow-xl">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-emerald-400" />
            Ligging volgens bron
          </div>
          <div className="mt-0.5 truncate" title={selectedSourceLoc.label}>{selectedSourceLoc.label}</div>
          {selectedSourceLoc.distanceM != null && (
            <div className={selectedSourceLoc.distanceM > 2000 ? 'text-rose-300' : 'text-slate-400'}>
              {selectedSourceLoc.distanceM.toLocaleString('nl-NL')} m van het datasetpunt
            </div>
          )}
        </div>
      )}

      {/* Legenda linksonder */}
      <div className="absolute bottom-7 left-3 z-10 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2.5 text-xs backdrop-blur-md shadow-xl">
        <div className="font-semibold text-slate-200 mb-1.5 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          Legenda ({filteredPlants.length} centrales)
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-300">
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-500 ring-1 ring-yellow-200/70" />
            MHKW (Warmtekracht)
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-cyan-500 ring-1 ring-yellow-200/70" />
            EBS / RDF-Kraftwerk
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-orange-500" />
            MVA (Huisvuil)
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-purple-500" />
            AVA (Afvalverwerking)
          </div>
        </div>
        <div className="mt-1.5 pt-1.5 border-t border-slate-800 flex items-center justify-between gap-3 text-[10px] text-slate-400">
          <span className="flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-full border border-yellow-200" />
            Gele rand = A-Frame LuKo
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-full border-2 border-emerald-400" />
            Custom 3D
          </span>
        </div>
      </div>
    </div>
  );
};
