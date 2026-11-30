import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Layers,
  MapPin,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  COMPONENT_CATALOG,
  computeAccAFrameApexHeight,
} from '../../lib/componentCatalog';
import { useAppStore } from '../../store/useAppStore';
import { COOLING_SYSTEM_LABELS, PLANT_CATEGORY_LABELS } from '../../types/plant';
import type { PlantComponentInstance } from '../../types/scene3d';
import { EvidencePanel } from './EvidencePanel';

interface ParamFieldMeta {
  key: string;
  label: string;
  kind: 'number' | 'boolean' | 'select';
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: { value: string; label: string }[];
}

const PARAM_SCHEMA: Record<string, ParamFieldMeta[]> = {
  acc_aframe: [
    { key: 'streets', label: 'Aantal A-frame straten', kind: 'number', min: 1, max: 8, step: 1 },
    { key: 'baysPerStreet', label: 'Secties / fans per straat', kind: 'number', min: 1, max: 10, step: 1 },
    { key: 'bayWidthM', label: 'Straatbreedte', kind: 'number', min: 7, max: 16, step: 0.5, unit: 'm' },
    { key: 'bayLengthM', label: 'Sectielengte', kind: 'number', min: 7, max: 16, step: 0.5, unit: 'm' },
    { key: 'tableHeightM', label: 'Tafelhoogte onderbouw', kind: 'number', min: 4, max: 30, step: 0.5, unit: 'm' },
    { key: 'apexAngleDeg', label: 'A-Frame tophoek', kind: 'number', min: 42, max: 72, step: 1, unit: '°' },
    { key: 'steamDuctDiameterM', label: 'Stoomverdeelleiding Ø (per straat)', kind: 'number', min: 0.8, max: 4.5, step: 0.1, unit: 'm' },
    { key: 'fanDiameterM', label: 'Ventilator Ø', kind: 'number', min: 4.5, max: 11, step: 0.2, unit: 'm' },
    { key: 'hasWindwalls', label: 'Windwanden rondom', kind: 'boolean' },
    { key: 'windwallHeightM', label: 'Hoogte windwand boven dek', kind: 'number', min: 1.0, max: 20, step: 0.5, unit: 'm' },
    { key: 'hasWalkways', label: 'Trappentoren & bordes', kind: 'boolean' },
  ],
  acc_single_bay: [
    { key: 'bayWidthM', label: 'Celbreedte', kind: 'number', min: 7, max: 16, step: 0.5, unit: 'm' },
    { key: 'bayLengthM', label: 'Cellengte', kind: 'number', min: 7, max: 16, step: 0.5, unit: 'm' },
    { key: 'tableHeightM', label: 'Tafelhoogte', kind: 'number', min: 4, max: 30, step: 0.5, unit: 'm' },
    { key: 'apexAngleDeg', label: 'A-Frame tophoek', kind: 'number', min: 42, max: 72, step: 1, unit: '°' },
    { key: 'steamDuctDiameterM', label: 'Stoomleiding Ø', kind: 'number', min: 0.8, max: 3.2, step: 0.1, unit: 'm' },
    { key: 'fanDiameterM', label: 'Ventilator Ø', kind: 'number', min: 4.5, max: 11, step: 0.2, unit: 'm' },
  ],
  structural_aframe: [
    { key: 'spanWidthM', label: 'Overspanning breedte', kind: 'number', min: 10, max: 55, step: 1, unit: 'm' },
    { key: 'lengthM', label: 'Hallengte', kind: 'number', min: 10, max: 90, step: 2, unit: 'm' },
    { key: 'apexHeightM', label: 'Nokhoogte', kind: 'number', min: 10, max: 45, step: 1, unit: 'm' },
    { key: 'frameCount', label: 'Aantal A-spanten', kind: 'number', min: 2, max: 14, step: 1 },
    { key: 'hasRoofCladding', label: 'Gesloten dakbeplating', kind: 'boolean' },
  ],
  wet_cooling_cells: [
    { key: 'cells', label: 'Aantal koelcellen', kind: 'number', min: 1, max: 10, step: 1 },
    { key: 'cellSizeM', label: 'Celmaat', kind: 'number', min: 7, max: 16, step: 0.5, unit: 'm' },
    { key: 'heightM', label: 'Hoogte', kind: 'number', min: 7, max: 24, step: 0.5, unit: 'm' },
  ],
  hyperbolic_cooling_tower: [
    { key: 'heightM', label: 'Torenhoogte', kind: 'number', min: 40, max: 140, step: 2, unit: 'm' },
    { key: 'baseDiameterM', label: 'Basisdiameter', kind: 'number', min: 24, max: 95, step: 1, unit: 'm' },
    { key: 'topDiameterM', label: 'Topdiameter', kind: 'number', min: 14, max: 65, step: 1, unit: 'm' },
  ],
  tipping_hall: [
    { key: 'widthM', label: 'Breedte', kind: 'number', min: 14, max: 80, step: 1, unit: 'm' },
    { key: 'lengthM', label: 'Lengte', kind: 'number', min: 12, max: 50, step: 1, unit: 'm' },
    { key: 'heightM', label: 'Hoogte', kind: 'number', min: 8, max: 26, step: 0.5, unit: 'm' },
    { key: 'gateCount', label: 'Aantal stortpoorten', kind: 'number', min: 1, max: 12, step: 1 },
    { key: 'hasRamp', label: 'Vrachtwagen-oprit', kind: 'boolean' },
  ],
  waste_bunker: [
    { key: 'widthM', label: 'Bunkerbreedte', kind: 'number', min: 14, max: 80, step: 1, unit: 'm' },
    { key: 'lengthM', label: 'Bunkerlengte', kind: 'number', min: 10, max: 40, step: 1, unit: 'm' },
    { key: 'heightM', label: 'Bunkerhoogte', kind: 'number', min: 18, max: 50, step: 1, unit: 'm' },
    { key: 'craneCount', label: 'Aantal grijperkranen', kind: 'number', min: 1, max: 3, step: 1 },
  ],
  boiler_house: [
    { key: 'lines', label: 'Verbrandingslijnen', kind: 'number', min: 1, max: 8, step: 1 },
    { key: 'lineWidthM', label: 'Breedte per lijn', kind: 'number', min: 9, max: 20, step: 0.5, unit: 'm' },
    { key: 'lengthM', label: 'Ketelhuis lengte', kind: 'number', min: 18, max: 60, step: 1, unit: 'm' },
    { key: 'heightM', label: 'Ketelhuis hoogte', kind: 'number', min: 26, max: 68, step: 1, unit: 'm' },
    { key: 'hasStairTower', label: 'Externe trappentoren', kind: 'boolean' },
  ],
  flue_gas_cleaning: [
    { key: 'lines', label: 'Reinigingsstraten', kind: 'number', min: 1, max: 8, step: 1 },
    { key: 'lineWidthM', label: 'Breedte per straat', kind: 'number', min: 9, max: 20, step: 0.5, unit: 'm' },
    { key: 'lengthM', label: 'Lengte', kind: 'number', min: 16, max: 55, step: 1, unit: 'm' },
    { key: 'heightM', label: 'Hoogte', kind: 'number', min: 18, max: 48, step: 1, unit: 'm' },
    { key: 'scrubberCountPerLine', label: 'Wassers per lijn', kind: 'number', min: 1, max: 3, step: 1 },
  ],
  chimney_stack: [
    { key: 'heightM', label: 'Schoorsteenhoogte', kind: 'number', min: 45, max: 200, step: 1, unit: 'm' },
    { key: 'baseDiameterM', label: 'Voetdiameter', kind: 'number', min: 3.5, max: 16, step: 0.5, unit: 'm' },
    { key: 'topDiameterM', label: 'Topdiameter', kind: 'number', min: 2.5, max: 12, step: 0.5, unit: 'm' },
    { key: 'flues', label: 'Aantal rookgasbuizen', kind: 'number', min: 1, max: 4, step: 1 },
    { key: 'aviationStripes', label: 'Rood-witte luchtvaartbanden', kind: 'boolean' },
    { key: 'hasMonitoringPlatform', label: 'Emissiemeetbordes', kind: 'boolean' },
  ],
  turbine_hall: [
    { key: 'lengthM', label: 'Hallengte', kind: 'number', min: 16, max: 60, step: 1, unit: 'm' },
    { key: 'widthM', label: 'Halbreedte', kind: 'number', min: 12, max: 36, step: 1, unit: 'm' },
    { key: 'heightM', label: 'Halhoogte', kind: 'number', min: 12, max: 32, step: 1, unit: 'm' },
  ],
  district_heating_station: [
    { key: 'tankDiameterM', label: 'Warmtebuffer Ø', kind: 'number', min: 6, max: 24, step: 0.5, unit: 'm' },
    { key: 'tankHeightM', label: 'Warmtebuffer hoogte', kind: 'number', min: 12, max: 48, step: 1, unit: 'm' },
    { key: 'pumpHallLengthM', label: 'Pompenhal lengte', kind: 'number', min: 10, max: 34, step: 1, unit: 'm' },
  ],
  slag_bunker: [
    { key: 'lengthM', label: 'Lengte', kind: 'number', min: 12, max: 45, step: 1, unit: 'm' },
    { key: 'widthM', label: 'Breedte', kind: 'number', min: 10, max: 36, step: 1, unit: 'm' },
    { key: 'heightM', label: 'Hoogte', kind: 'number', min: 8, max: 28, step: 1, unit: 'm' },
  ],
  transformer_yard: [
    { key: 'lengthM', label: 'Veldlengte', kind: 'number', min: 10, max: 42, step: 1, unit: 'm' },
    { key: 'widthM', label: 'Veldbreedte', kind: 'number', min: 10, max: 36, step: 1, unit: 'm' },
    { key: 'transformerCount', label: 'Aantal trafo-cellen', kind: 'number', min: 1, max: 4, step: 1 },
  ],
  custom_duct_pipe: [
    {
      key: 'profile',
      label: 'Kanaalprofiel',
      kind: 'select',
      options: [
        { value: 'round', label: 'Ronde stoom-/waterleiding' },
        { value: 'rectangular', label: 'Rechthoekig rookgaskanaal' },
      ],
    },
    { key: 'diameterOrWidthM', label: 'Diameter / Breedte', kind: 'number', min: 0.5, max: 5, step: 0.1, unit: 'm' },
    { key: 'rectHeightM', label: 'Kanaalhoogte (indien rechthoek)', kind: 'number', min: 0.5, max: 5, step: 0.1, unit: 'm' },
    { key: 'dxM', label: 'Eindpunt ΔX', kind: 'number', min: -120, max: 120, step: 1, unit: 'm' },
    { key: 'dzM', label: 'Eindpunt ΔZ', kind: 'number', min: -120, max: 120, step: 1, unit: 'm' },
    { key: 'startElevationM', label: 'Starthoogte Y', kind: 'number', min: 1, max: 60, step: 0.5, unit: 'm' },
    { key: 'bridgeElevationM', label: 'Brug-/tussenhoogte Y', kind: 'number', min: 2, max: 65, step: 0.5, unit: 'm' },
    { key: 'endElevationM', label: 'Eindhoogte Y', kind: 'number', min: 1, max: 60, step: 0.5, unit: 'm' },
    { key: 'hasSupportColumns', label: 'Stalen pijpbrug-kolommen', kind: 'boolean' },
  ],
  custom_steel_frame: [
    { key: 'lengthM', label: 'Lengte', kind: 'number', min: 3, max: 80, step: 1, unit: 'm' },
    { key: 'widthM', label: 'Breedte', kind: 'number', min: 3, max: 60, step: 1, unit: 'm' },
    { key: 'heightM', label: 'Totale hoogte', kind: 'number', min: 3, max: 45, step: 0.5, unit: 'm' },
    { key: 'levels', label: 'Aantal bordeslagen', kind: 'number', min: 1, max: 6, step: 1 },
    { key: 'baySpacingM', label: 'Kolomafstand', kind: 'number', min: 3, max: 14, step: 0.5, unit: 'm' },
    { key: 'hasBracing', label: 'Diagonale windverbanden', kind: 'boolean' },
    { key: 'hasDeckGrating', label: 'Roostervloer & reling', kind: 'boolean' },
    { key: 'hasStairs', label: 'Buitentrap', kind: 'boolean' },
  ],
  custom_building_volume: [
    { key: 'lengthM', label: 'Lengte', kind: 'number', min: 4, max: 100, step: 1, unit: 'm' },
    { key: 'widthM', label: 'Breedte', kind: 'number', min: 4, max: 80, step: 1, unit: 'm' },
    { key: 'heightM', label: 'Wandhoogte', kind: 'number', min: 3, max: 60, step: 0.5, unit: 'm' },
    { key: 'elevationY', label: 'Hoogte boven maaiveld', kind: 'number', min: 0, max: 40, step: 0.5, unit: 'm' },
    {
      key: 'roofShape',
      label: 'Dakvorm',
      kind: 'select',
      options: [
        { value: 'flat', label: 'Plat dak' },
        { value: 'gable', label: 'Zadeldak (A-dak)' },
        { value: 'mono_slope', label: 'Lessenaarsdak' },
        { value: 'arched', label: 'Tongewelf / Boogdak' },
      ],
    },
    { key: 'roofHeightM', label: 'Dakopbouwhoogte', kind: 'number', min: 0.5, max: 15, step: 0.5, unit: 'm' },
    {
      key: 'facadeStyle',
      label: 'Geveltype',
      kind: 'select',
      options: [
        { value: 'corrugated', label: 'Damwandprofiel staal' },
        { value: 'concrete', label: 'Zichtbeton / Bunker' },
        { value: 'glass_strip', label: 'Industriehal met lichtband' },
        { value: 'architectural', label: 'Moderne aluminium schil' },
      ],
    },
  ],
  custom_silo_tank: [
    { key: 'diameterM', label: 'Diameter', kind: 'number', min: 2, max: 25, step: 0.2, unit: 'm' },
    { key: 'cylinderHeightM', label: 'Cilinderhoogte', kind: 'number', min: 3, max: 40, step: 0.5, unit: 'm' },
    { key: 'onLegs', label: 'Op stalen poten + trechter', kind: 'boolean' },
    { key: 'legHeightM', label: 'Poothoogte', kind: 'number', min: 2, max: 14, step: 0.5, unit: 'm' },
    { key: 'coneRoof', label: 'Kegeldak', kind: 'boolean' },
  ],
  custom_conveyor_bridge: [
    { key: 'lengthM', label: 'Horizontale lengte', kind: 'number', min: 6, max: 100, step: 1, unit: 'm' },
    { key: 'widthM', label: 'Galerijbreedte', kind: 'number', min: 2, max: 8, step: 0.2, unit: 'm' },
    { key: 'startHeightM', label: 'Starthoogte', kind: 'number', min: 1, max: 45, step: 0.5, unit: 'm' },
    { key: 'endHeightM', label: 'Eindhoogte', kind: 'number', min: 1, max: 50, step: 0.5, unit: 'm' },
    { key: 'hasSupportTowers', label: 'Tussensteunbok', kind: 'boolean' },
  ],
};

type PanelTab = 'sources' | 'inspector' | 'outliner';

export const InspectorPanel: React.FC = () => {
  const [tab, setTab] = useState<PanelTab>('sources');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPlantId = useAppStore((s) => s.selectedPlantId);
  const plants = useAppStore((s) => s.plants);
  const savedLayouts = useAppStore((s) => s.savedLayouts);
  const activeComponents = useAppStore((s) => s.activeComponents);
  const selectedComponentId = useAppStore((s) => s.selectedComponentId);
  const selectComponent = useAppStore((s) => s.selectComponent);
  const updateComponent = useAppStore((s) => s.updateComponent);
  const updateComponentParams = useAppStore((s) => s.updateComponentParams);
  const duplicateComponent = useAppStore((s) => s.duplicateComponent);
  const removeComponent = useAppStore((s) => s.removeComponent);
  const saveCurrentLayout = useAppStore((s) => s.saveCurrentLayout);
  const resetCurrentPlantToDefault = useAppStore((s) => s.resetCurrentPlantToDefault);
  const importLayoutComponents = useAppStore((s) => s.importLayoutComponents);
  const isDirty = useAppStore((s) => s.isDirty);
  const saveStatus = useAppStore((s) => s.saveStatus);

  // Open direct het Eigenschappen-tabblad wanneer een 3D-onderdeel wordt aangeklikt
  useEffect(() => {
    if (selectedComponentId) {
      setTab('inspector');
    }
  }, [selectedComponentId]);

  // Bij wisselen van centrale zonder 3D-selectie: toon direct Bron & Info
  useEffect(() => {
    if (!selectedComponentId) {
      setTab('sources');
    }
  }, [selectedPlantId]);

  const selectedPlant = plants.find((p) => p.id === selectedPlantId);
  const selectedComp = activeComponents.find((c) => c.id === selectedComponentId) || null;

  if (!selectedPlant) return null;

  const isCustomSaved = Boolean(savedLayouts[selectedPlant.id]);

  const handleExportJson = () => {
    const payload = {
      plantId: selectedPlant.id,
      plantName: selectedPlant.name,
      exportedAt: new Date().toISOString(),
      components: activeComponents,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedPlant.id}-3d-layout.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const comps = Array.isArray(parsed) ? parsed : parsed?.components;
        if (Array.isArray(comps) && comps.length > 0) {
          importLayoutComponents(comps as PlantComponentInstance[]);
        }
      } catch {
        // Ignore malformed JSON
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const schema = selectedComp ? PARAM_SCHEMA[selectedComp.type] || [] : [];

  return (
    <aside className="flex h-full w-86 shrink-0 flex-col border-l border-slate-800 bg-slate-950/95 text-slate-100 select-none">
      {/* Opslaan & Export balk */}
      <div className="border-b border-slate-800 p-3 space-y-2 bg-slate-900/50">
        <div className="flex items-center gap-1.5">
          <button
            onClick={saveCurrentLayout}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition shadow ${
              isDirty
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : saveStatus === 'saved'
                ? 'bg-emerald-600/90 text-white'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {saveStatus === 'saved' && !isDirty ? (
              <>
                <Check className="h-3.5 w-3.5" />
                3D-Opbouw Opgeslagen
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                {isDirty ? 'Wijzigingen Opslaan' : 'Opslaan'}
              </>
            )}
          </button>

          <button
            onClick={handleExportJson}
            title="Exporteer 3D-opbouw als JSON"
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            title="Importeer 3D-opbouw JSON"
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportJson}
            className="hidden"
          />

          <button
            onClick={resetCurrentPlantToDefault}
            title="Herstel naar automatisch gegenereerd standaardmodel"
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 3 Subtabs: Bron & Info | Onderdeel | Stuklijst */}
        <div className="grid grid-cols-3 rounded-lg bg-slate-900 p-0.5 border border-slate-800">
          <button
            onClick={() => setTab('sources')}
            className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition ${
              tab === 'sources'
                ? 'bg-slate-800 text-amber-300 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="h-3 w-3" />
            Bron &amp; Info
          </button>
          <button
            onClick={() => setTab('inspector')}
            className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition ${
              tab === 'inspector'
                ? 'bg-slate-800 text-amber-300 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sliders className="h-3 w-3" />
            Onderdeel
          </button>
          <button
            onClick={() => setTab('outliner')}
            className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition ${
              tab === 'outliner'
                ? 'bg-slate-800 text-amber-300 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="h-3 w-3" />
            Lijst ({activeComponents.length})
          </button>
        </div>
      </div>

      {/* Inhoud */}
      <div className="flex-1 overflow-y-auto p-3">
        {tab === 'sources' ? (
          <div className="space-y-3.5 text-xs select-text">
            {/* Installatie Dossier */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    {PLANT_CATEGORY_LABELS[selectedPlant.category]}
                  </div>
                  <h2 className="text-sm font-bold text-white leading-snug mt-0.5">
                    {selectedPlant.name}
                  </h2>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-300">
                {selectedPlant.notes || 'Thermische afvalenergiecentrale in Duitsland.'}
              </p>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Locatie</span>
                  <span className="font-medium text-slate-200">
                    {selectedPlant.city}, {selectedPlant.bundesland}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Exploitant (Betreiber)</span>
                  <span className="font-medium text-slate-200">{selectedPlant.operator}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Inbedrijfname</span>
                  <span className="font-medium text-slate-200">
                    {selectedPlant.commissioningYear || 'Onbekend'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">GPS (WGS84)</span>
                  <span className="font-mono text-slate-300">
                    {selectedPlant.lat.toFixed(4)}°N, {selectedPlant.lon.toFixed(4)}°E
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Verbrandingslijnen</span>
                  <span className="font-semibold text-white">
                    {selectedPlant.incinerationLines}{' '}
                    {selectedPlant.incinerationLines === 1 ? 'lijn' : 'lijnen'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Vergunde doorzet</span>
                  <span className="font-semibold text-white">
                    {selectedPlant.throughputTonsPerYear.toLocaleString('nl-NL')} t/j
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Elektrisch vermogen</span>
                  <span className="font-semibold text-emerald-400">
                    {selectedPlant.powerElectricalMW} MW<sub>el</sub>
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Thermisch / Fernwärme</span>
                  <span className="font-semibold text-amber-300">
                    {selectedPlant.powerThermalMW} MW<sub>th</sub>
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 text-[11px]">
                <span className="text-slate-500">Geregistreerd koelsysteem: </span>
                <strong className="text-sky-300">
                  {COOLING_SYSTEM_LABELS[selectedPlant.coolingSystem]}
                </strong>
              </div>
            </div>

            {/* Controle van elke bewering tegen echte, openbare bronnen */}
            <EvidencePanel plantId={selectedPlant.id} />

            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-[11px]">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200 text-xs mb-1.5">
                <Database className="h-3.5 w-3.5 text-sky-400" />
                3D-model
              </div>
              <span className={isCustomSaved ? 'text-amber-300' : 'text-slate-300'}>
                {isCustomSaved
                  ? 'Handmatig op maat opgeslagen'
                  : 'Parametrisch berekend uit lijnen, doorzet en MW — geen gemeten afmetingen.'}
              </span>
            </div>

            {/* Algemene referenties (registers en kaartdiensten, niet per centrale gecontroleerd) */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200 text-xs px-0.5">
                <MapPin className="h-3.5 w-3.5 text-amber-400" />
                Algemene referenties ({selectedPlant.sources?.length || 0})
              </div>
              <p className="px-0.5 text-[10px] leading-snug text-slate-500">
                Registers en kaartdiensten waar je de gegevens kunt nazoeken. Wat hierboven als bevestigd
                staat, is daadwerkelijk gecontroleerd; deze links zelf niet.
              </p>

              <div className="space-y-1.5">
                {(selectedPlant.sources || []).map((src, idx) => (
                  <a
                    key={`src-${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group block rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 transition hover:border-amber-500/50 hover:bg-slate-900"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-sky-300 group-hover:text-amber-300 leading-snug">
                        {src.label}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-amber-400 mt-0.5" />
                    </div>
                    <div className="text-[10px] font-medium text-slate-400 mt-0.5">
                      {src.organization}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">
                      Dekt: {src.coveredFields}
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        ) : tab === 'outliner' ? (
          <div className="space-y-1.5">
            <div className="text-[11px] text-slate-400 mb-2">
              Alle 3D-onderdelen in <strong className="text-slate-200">{selectedPlant.city}</strong>:
            </div>
            {activeComponents.map((comp) => {
              const isSel = comp.id === selectedComponentId;
              const catInfo = COMPONENT_CATALOG[comp.type];
              return (
                <div
                  key={comp.id}
                  onClick={() => {
                    selectComponent(comp.id);
                    setTab('inspector');
                  }}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 cursor-pointer transition ${
                    isSel
                      ? 'border-amber-500/60 bg-amber-500/15'
                      : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {comp.label}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {catInfo?.name} &bull; [{comp.position[0].toFixed(0)}, {comp.position[2].toFixed(0)}]m
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateComponent(comp.id);
                      }}
                      title="Dupliceer"
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeComponent(comp.id);
                      }}
                      title="Verwijder"
                      className="rounded p-1 text-slate-400 hover:bg-rose-950 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : !selectedComp ? (
          <div className="space-y-3 text-xs text-slate-400">
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-[11px] text-amber-200/90 leading-relaxed">
              <strong>Geen 3D-onderdeel geselecteerd.</strong> Klik in het 3D-scherm op een{' '}
              <strong>A-Frame Luftkondensator</strong>, <strong>Ketelhuis</strong> of{' '}
              <strong>Stoomleiding</strong> om de maten te wijzigen, of bekijk het tabblad{' '}
              <button
                onClick={() => setTab('sources')}
                className="underline font-semibold text-amber-300 hover:text-white"
              >
                Bron &amp; Info
              </button>{' '}
              voor alle databronnen van deze centrale.
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Naam + Acties */}
            <div className="space-y-2 pb-3 border-b border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  {COMPONENT_CATALOG[selectedComp.type]?.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => duplicateComponent(selectedComp.id)}
                    title="Dupliceer onderdeel (Ctrl+D)"
                    className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-800"
                  >
                    <Copy className="h-3 w-3" />
                    Kopie
                  </button>
                  <button
                    onClick={() => removeComponent(selectedComp.id)}
                    title="Verwijder onderdeel (Del)"
                    className="flex items-center gap-1 rounded border border-rose-500/40 bg-rose-950/50 px-2 py-0.5 text-[10px] text-rose-300 hover:bg-rose-900/70"
                  >
                    <Trash2 className="h-3 w-3" />
                    Wis
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={selectedComp.label}
                onChange={(e) => updateComponent(selectedComp.id, { label: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            {/* Live A-Frame Samenvatting */}
            {selectedComp.type === 'acc_aframe' && (() => {
              const p = selectedComp.params;
              const { roofApexY, steamHeaderCenterY } = computeAccAFrameApexHeight(p);
              return (
                <div className="rounded-lg border border-sky-500/30 bg-sky-950/30 p-2.5 text-[11px] space-y-1">
                  <div className="font-semibold text-sky-300">Berekende A-Frame Geometrie (/^\)</div>
                  <div className="grid grid-cols-2 gap-1 text-slate-300">
                    <div>Totaal fans: <strong>{p.streets * p.baysPerStreet}</strong></div>
                    <div>Grondvlak: <strong>{(p.baysPerStreet * p.bayLengthM).toFixed(0)}×{(p.streets * p.bayWidthM).toFixed(0)}m</strong></div>
                    <div>Daknok Y: <strong>{roofApexY.toFixed(1)}m</strong></div>
                    <div>Stoomhart Y: <strong>{steamHeaderCenterY.toFixed(1)}m</strong></div>
                  </div>
                </div>
              );
            })()}

            {/* Positie & Rotatie & Kleur */}
            <div className="space-y-2 pb-3 border-b border-slate-800">
              <div className="text-[11px] font-semibold text-slate-300">
                Positie (meters) &amp; Oriëntatie
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                  <label key={axis} className="block">
                    <span className="text-[10px] text-slate-400">{axis} (m)</span>
                    <input
                      type="number"
                      step={1}
                      value={selectedComp.position[idx]}
                      onChange={(e) => {
                        const next = [...selectedComp.position] as [number, number, number];
                        next[idx] = Number(e.target.value) || 0;
                        if (idx === 1 && next[1] < 0) next[1] = 0;
                        updateComponent(selectedComp.id, { position: next });
                      }}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    />
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="flex-1">
                  <span className="text-[10px] text-slate-400">
                    Rotatie Y ({selectedComp.rotationYDeg}°)
                  </span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={5}
                    value={selectedComp.rotationYDeg}
                    onChange={(e) =>
                      updateComponent(selectedComp.id, {
                        rotationYDeg: Number(e.target.value),
                      })
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </label>

                <label className="shrink-0 flex flex-col items-end">
                  <span className="text-[10px] text-slate-400">Kleur</span>
                  <input
                    type="color"
                    value={
                      selectedComp.colorOverride ||
                      COMPONENT_CATALOG[selectedComp.type]?.defaultColor ||
                      '#94a3b8'
                    }
                    onChange={(e) =>
                      updateComponent(selectedComp.id, { colorOverride: e.target.value })
                    }
                    className="h-6 w-10 cursor-pointer rounded border border-slate-700 bg-slate-900"
                  />
                </label>
              </div>
            </div>

            {/* Dynamische Module-Parameters */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-300">
                Onderdeel-afmetingen &amp; Opties
              </div>
              {schema.map((field) => {
                const rawVal = (selectedComp.params as unknown as Record<string, unknown>)[
                  field.key
                ];
                if (field.kind === 'boolean') {
                  return (
                    <label
                      key={field.key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-1.5 text-xs cursor-pointer"
                    >
                      <span className="text-slate-300">{field.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(rawVal)}
                        onChange={(e) =>
                          updateComponentParams(selectedComp.id, {
                            [field.key]: e.target.checked,
                          })
                        }
                        className="rounded accent-amber-500"
                      />
                    </label>
                  );
                }

                if (field.kind === 'select') {
                  return (
                    <label key={field.key} className="block space-y-1">
                      <span className="text-[11px] text-slate-400">{field.label}</span>
                      <select
                        value={String(rawVal)}
                        onChange={(e) =>
                          updateComponentParams(selectedComp.id, {
                            [field.key]: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                      >
                        {field.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }

                const numVal = Number(rawVal ?? 0);
                return (
                  <div key={field.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">{field.label}</span>
                      <span className="font-mono text-amber-300">
                        {numVal}
                        {field.unit || ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        value={numVal}
                        onChange={(e) =>
                          updateComponentParams(selectedComp.id, {
                            [field.key]: Number(e.target.value),
                          })
                        }
                        className="flex-1 accent-amber-500 h-1.5 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        value={numVal}
                        onChange={(e) =>
                          updateComponentParams(selectedComp.id, {
                            [field.key]: Number(e.target.value),
                          })
                        }
                        className="w-16 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-right text-xs text-white"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
