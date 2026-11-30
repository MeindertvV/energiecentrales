import { create } from 'zustand';
import plantsData from '../../data/plants-de.json';
import type { CoolingSystemType, PlantCategory, WastePowerPlant } from '../types/plant';
import type {
  PlantComponentInstance,
  PlantModuleType,
  SavedPlantLayout,
} from '../types/scene3d';
import { createComponentInstance } from '../lib/componentCatalog';
import { generateDefaultPlantScene } from '../lib/generateDefaultPlantScene';
import { evidenceLevel, getPlantEvidence } from '../lib/evidence';

const LOCAL_STORAGE_KEY = 'ecww_custom_layouts_v2';

const ALL_PLANTS = plantsData as WastePowerPlant[];

function readLocalBackup(): Record<string, SavedPlantLayout> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalBackup(layouts: Record<string, SavedPlantLayout>) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(layouts));
  } catch {
    // Ignore storage quota errors
  }
}

function cloneComponents(list: PlantComponentInstance[]): PlantComponentInstance[] {
  return JSON.parse(JSON.stringify(list));
}

export type LayoutViewMode = 'map' | 'split' | '3d';
export type MapBaseStyle = 'dark' | 'satellite' | 'osm';
export type EvidenceFilter = 'ALL' | 'sterk' | 'afwijkend' | 'geen';

interface AppState {
  plants: WastePowerPlant[];
  selectedPlantId: string | null;

  // Filters
  searchQuery: string;
  selectedCategories: PlantCategory[];
  selectedBundesland: string;
  selectedCooling: CoolingSystemType | 'ALL';
  minThroughputTons: number;
  onlyCustomized: boolean;
  evidenceFilter: EvidenceFilter;

  // View modes
  layoutMode: LayoutViewMode;
  mapStyle: MapBaseStyle;

  // 3D Builder state
  savedLayouts: Record<string, SavedPlantLayout>;
  activeComponents: PlantComponentInstance[];
  selectedComponentId: string | null;
  builderMode: 'inspect' | 'edit';
  transformMode: 'translate' | 'rotate';
  snapToGrid: boolean;
  xrayMode: boolean;
  showSatelliteGround: boolean;
  showDimensions: boolean;
  animatePlant: boolean;
  isDirty: boolean;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  undoStack: PlantComponentInstance[][];
  redoStack: PlantComponentInstance[][];

  // Actions
  loadSavedLayouts: () => Promise<void>;
  selectPlant: (plantId: string | null, openBuilder?: boolean) => void;
  setSearchQuery: (q: string) => void;
  toggleCategory: (cat: PlantCategory) => void;
  setSelectedBundesland: (bl: string) => void;
  setSelectedCooling: (cooling: CoolingSystemType | 'ALL') => void;
  setMinThroughputTons: (tons: number) => void;
  setOnlyCustomized: (val: boolean) => void;
  setEvidenceFilter: (f: EvidenceFilter) => void;
  resetFilters: () => void;

  setLayoutMode: (mode: LayoutViewMode) => void;
  setMapStyle: (style: MapBaseStyle) => void;
  setBuilderMode: (mode: 'inspect' | 'edit') => void;
  setTransformMode: (mode: 'translate' | 'rotate') => void;
  setSnapToGrid: (snap: boolean) => void;
  setXrayMode: (xray: boolean) => void;
  setShowSatelliteGround: (show: boolean) => void;
  setShowDimensions: (show: boolean) => void;
  setAnimatePlant: (animate: boolean) => void;

  selectComponent: (id: string | null) => void;
  addComponent: (type: PlantModuleType) => void;
  updateComponent: (
    id: string,
    patch: Partial<Omit<PlantComponentInstance, 'id' | 'type' | 'params'>>,
    pushUndo?: boolean
  ) => void;
  commitTransformSnapshot: (beforeSnapshot: PlantComponentInstance[]) => void;
  updateComponentParams: (id: string, paramPatch: Record<string, unknown>) => void;
  duplicateComponent: (id: string) => void;
  removeComponent: (id: string) => void;
  undo: () => void;
  redo: () => void;

  saveCurrentLayout: () => Promise<void>;
  resetCurrentPlantToDefault: () => Promise<void>;
  importLayoutComponents: (components: PlantComponentInstance[]) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  plants: ALL_PLANTS,
  selectedPlantId: null,

  searchQuery: '',
  selectedCategories: ['MHKW', 'MVA', 'EBS', 'AVA'],
  selectedBundesland: 'ALL',
  selectedCooling: 'ALL',
  minThroughputTons: 0,
  onlyCustomized: false,
  evidenceFilter: 'ALL',

  layoutMode: 'map',
  mapStyle: 'dark',

  savedLayouts: readLocalBackup(),
  activeComponents: [],
  selectedComponentId: null,
  builderMode: 'edit',
  transformMode: 'translate',
  snapToGrid: true,
  xrayMode: false,
  showSatelliteGround: true,
  showDimensions: true,
  animatePlant: true,
  isDirty: false,
  saveStatus: 'idle',
  undoStack: [],
  redoStack: [],

  loadSavedLayouts: async () => {
    const local = readLocalBackup();
    try {
      const resp = await fetch('/api/layouts');
      if (resp.ok) {
        const serverLayouts = (await resp.json()) as Record<string, SavedPlantLayout>;
        const merged = { ...local, ...serverLayouts };
        writeLocalBackup(merged);
        set({ savedLayouts: merged });

        // Als er al een centrale actief en ongewijzigd is, ververs indien server layout bestaat
        const { selectedPlantId, isDirty } = get();
        if (selectedPlantId && !isDirty && merged[selectedPlantId]?.components) {
          set({ activeComponents: cloneComponents(merged[selectedPlantId].components) });
        }
        return;
      }
    } catch {
      // Fallback op localStorage bij statische weergave
    }
    set({ savedLayouts: local });
  },

  selectPlant: (plantId, openBuilder = true) => {
    if (!plantId) {
      set({
        selectedPlantId: null,
        activeComponents: [],
        selectedComponentId: null,
        layoutMode: 'map',
        isDirty: false,
        undoStack: [],
        redoStack: [],
      });
      return;
    }

    const plant = get().plants.find((p) => p.id === plantId);
    if (!plant) return;

    const saved = get().savedLayouts[plantId];
    const initialComponents = saved?.components?.length
      ? cloneComponents(saved.components)
      : generateDefaultPlantScene(plant);

    const currentMode = get().layoutMode;
    const nextMode: LayoutViewMode = openBuilder
      ? currentMode === 'map'
        ? 'split'
        : currentMode
      : currentMode;

    set({
      selectedPlantId: plantId,
      activeComponents: initialComponents,
      selectedComponentId: null,
      layoutMode: nextMode,
      isDirty: false,
      saveStatus: 'idle',
      undoStack: [],
      redoStack: [],
    });
  },

  setSearchQuery: (q) => set({ searchQuery: q }),
  toggleCategory: (cat) =>
    set((s) => {
      const exists = s.selectedCategories.includes(cat);
      if (exists && s.selectedCategories.length === 1) return s; // Houd minimaal 1 actief
      return {
        selectedCategories: exists
          ? s.selectedCategories.filter((c) => c !== cat)
          : [...s.selectedCategories, cat],
      };
    }),
  setSelectedBundesland: (bl) => set({ selectedBundesland: bl }),
  setSelectedCooling: (cooling) => set({ selectedCooling: cooling }),
  setMinThroughputTons: (tons) => set({ minThroughputTons: tons }),
  setOnlyCustomized: (val) => set({ onlyCustomized: val }),
  setEvidenceFilter: (f) => set({ evidenceFilter: f }),
  resetFilters: () =>
    set({
      searchQuery: '',
      selectedCategories: ['MHKW', 'MVA', 'EBS', 'AVA'],
      selectedBundesland: 'ALL',
      selectedCooling: 'ALL',
      minThroughputTons: 0,
      onlyCustomized: false,
      evidenceFilter: 'ALL',
    }),

  setLayoutMode: (mode) => set({ layoutMode: mode }),
  setMapStyle: (style) => set({ mapStyle: style }),
  setBuilderMode: (mode) => set({ builderMode: mode }),
  setTransformMode: (mode) => set({ transformMode: mode }),
  setSnapToGrid: (snap) => set({ snapToGrid: snap }),
  setXrayMode: (xray) => set({ xrayMode: xray }),
  setShowSatelliteGround: (show) => set({ showSatelliteGround: show }),
  setShowDimensions: (show) => set({ showDimensions: show }),
  setAnimatePlant: (animate) => set({ animatePlant: animate }),

  selectComponent: (id) => set({ selectedComponentId: id }),

  addComponent: (type) => {
    const { activeComponents, undoStack } = get();
    const snapshot = cloneComponents(activeComponents);
    // Plaats nieuw onderdeel op een overzichtelijke vrije plek aan de zuid/oostkant
    const offsetIndex = activeComponents.length % 7;
    const spawnX = 15 + offsetIndex * 8;
    const spawnZ = 48 + (offsetIndex % 3) * 10;
    const instance = createComponentInstance(type, {
      position: [spawnX, 0, spawnZ],
    });
    set({
      undoStack: [...undoStack.slice(-29), snapshot],
      redoStack: [],
      activeComponents: [...activeComponents, instance],
      selectedComponentId: instance.id,
      builderMode: 'edit',
      isDirty: true,
      saveStatus: 'idle',
    });
  },

  updateComponent: (id, patch, pushUndo = true) => {
    const { activeComponents, undoStack } = get();
    const snapshot = pushUndo ? cloneComponents(activeComponents) : null;
    const updated = activeComponents.map((comp) =>
      comp.id === id ? { ...comp, ...patch } : comp
    );
    set({
      ...(snapshot ? { undoStack: [...undoStack.slice(-29), snapshot], redoStack: [] } : {}),
      activeComponents: updated,
      isDirty: true,
      saveStatus: 'idle',
    });
  },

  commitTransformSnapshot: (beforeSnapshot) => {
    set((s) => ({
      undoStack: [...s.undoStack.slice(-29), beforeSnapshot],
      redoStack: [],
      isDirty: true,
      saveStatus: 'idle',
    }));
  },

  updateComponentParams: (id, paramPatch) => {
    const { activeComponents, undoStack } = get();
    const snapshot = cloneComponents(activeComponents);
    const updated = activeComponents.map((comp) =>
      comp.id === id
        ? ({
            ...comp,
            params: { ...comp.params, ...paramPatch },
          } as PlantComponentInstance)
        : comp
    );
    set({
      undoStack: [...undoStack.slice(-29), snapshot],
      redoStack: [],
      activeComponents: updated,
      isDirty: true,
      saveStatus: 'idle',
    });
  },

  duplicateComponent: (id) => {
    const { activeComponents, undoStack } = get();
    const target = activeComponents.find((c) => c.id === id);
    if (!target) return;
    const snapshot = cloneComponents(activeComponents);
    const copy: PlantComponentInstance = {
      ...JSON.parse(JSON.stringify(target)),
      id: `${target.type}-${Math.random().toString(36).slice(2, 8)}`,
      label: `${target.label} (kopie)`,
      position: [target.position[0] + 12, target.position[1], target.position[2] + 12],
    };
    set({
      undoStack: [...undoStack.slice(-29), snapshot],
      redoStack: [],
      activeComponents: [...activeComponents, copy],
      selectedComponentId: copy.id,
      isDirty: true,
      saveStatus: 'idle',
    });
  },

  removeComponent: (id) => {
    const { activeComponents, undoStack, selectedComponentId } = get();
    const snapshot = cloneComponents(activeComponents);
    set({
      undoStack: [...undoStack.slice(-29), snapshot],
      redoStack: [],
      activeComponents: activeComponents.filter((c) => c.id !== id),
      selectedComponentId: selectedComponentId === id ? null : selectedComponentId,
      isDirty: true,
      saveStatus: 'idle',
    });
  },

  undo: () => {
    const { undoStack, redoStack, activeComponents } = get();
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    set({
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, cloneComponents(activeComponents)],
      activeComponents: prev,
      isDirty: true,
      saveStatus: 'idle',
    });
  },

  redo: () => {
    const { undoStack, redoStack, activeComponents } = get();
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    set({
      undoStack: [...undoStack, cloneComponents(activeComponents)],
      redoStack: redoStack.slice(0, -1),
      activeComponents: next,
      isDirty: true,
      saveStatus: 'idle',
    });
  },

  saveCurrentLayout: async () => {
    const { selectedPlantId, activeComponents, savedLayouts } = get();
    if (!selectedPlantId) return;
    set({ saveStatus: 'saving' });

    const entry: SavedPlantLayout = {
      plantId: selectedPlantId,
      components: cloneComponents(activeComponents),
      updatedAt: new Date().toISOString(),
    };

    const nextSaved = { ...savedLayouts, [selectedPlantId]: entry };
    writeLocalBackup(nextSaved);

    try {
      const resp = await fetch(`/api/layouts/${encodeURIComponent(selectedPlantId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      set({ savedLayouts: nextSaved, isDirty: false, saveStatus: 'saved' });
    } catch {
      // Zelfs zonder server blijft wijziging veilig in localStorage bewaard
      set({ savedLayouts: nextSaved, isDirty: false, saveStatus: 'saved' });
    }
  },

  resetCurrentPlantToDefault: async () => {
    const { selectedPlantId, plants, savedLayouts } = get();
    if (!selectedPlantId) return;
    const plant = plants.find((p) => p.id === selectedPlantId);
    if (!plant) return;

    const nextSaved = { ...savedLayouts };
    delete nextSaved[selectedPlantId];
    writeLocalBackup(nextSaved);

    try {
      await fetch(`/api/layouts/${encodeURIComponent(selectedPlantId)}`, {
        method: 'DELETE',
      });
    } catch {
      // Ignore offline error
    }

    set({
      savedLayouts: nextSaved,
      activeComponents: generateDefaultPlantScene(plant),
      selectedComponentId: null,
      isDirty: false,
      saveStatus: 'idle',
      undoStack: [],
      redoStack: [],
    });
  },

  importLayoutComponents: (components) => {
    const { activeComponents, undoStack } = get();
    set({
      undoStack: [...undoStack.slice(-29), cloneComponents(activeComponents)],
      redoStack: [],
      activeComponents: cloneComponents(components),
      selectedComponentId: null,
      isDirty: true,
      saveStatus: 'idle',
    });
  },
}));

export function useFilteredPlants(): WastePowerPlant[] {
  const plants = useAppStore((s) => s.plants);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const selectedCategories = useAppStore((s) => s.selectedCategories);
  const selectedBundesland = useAppStore((s) => s.selectedBundesland);
  const selectedCooling = useAppStore((s) => s.selectedCooling);
  const minThroughputTons = useAppStore((s) => s.minThroughputTons);
  const onlyCustomized = useAppStore((s) => s.onlyCustomized);
  const savedLayouts = useAppStore((s) => s.savedLayouts);
  const evidenceFilter = useAppStore((s) => s.evidenceFilter);

  const q = searchQuery.trim().toLowerCase();

  return plants.filter((p) => {
    if (!selectedCategories.includes(p.category)) return false;
    if (selectedBundesland !== 'ALL' && p.bundesland !== selectedBundesland) return false;
    if (selectedCooling !== 'ALL' && p.coolingSystem !== selectedCooling) return false;
    if (p.throughputTonsPerYear < minThroughputTons) return false;
    if (onlyCustomized && !savedLayouts[p.id]) return false;
    if (evidenceFilter !== 'ALL') {
      const ev = getPlantEvidence(p.id);
      if (evidenceFilter === 'sterk' && evidenceLevel(ev) !== 'sterk') return false;
      if (evidenceFilter === 'afwijkend' && !(ev && ev.summary.deviating > 0)) return false;
      if (evidenceFilter === 'geen' && ev?.wikiListMatch) return false;
    }
    if (q) {
      const hay = `${p.name} ${p.city} ${p.bundesland} ${p.operator} ${p.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
