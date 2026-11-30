import React, { useEffect } from 'react';
import { Box, Columns2, Map as MapIcon, Sparkles } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { PlantFilterSidebar } from './components/map/PlantFilterSidebar';
import { GermanyPlantMap } from './components/map/GermanyPlantMap';
import { PlantBuilderViewport } from './components/three/PlantBuilderViewport';
import { ComponentCatalogBar } from './components/builder/ComponentCatalogBar';
import { InspectorPanel } from './components/builder/InspectorPanel';

export const App: React.FC = () => {
  const loadSavedLayouts = useAppStore((s) => s.loadSavedLayouts);
  const layoutMode = useAppStore((s) => s.layoutMode);
  const setLayoutMode = useAppStore((s) => s.setLayoutMode);
  const selectedPlantId = useAppStore((s) => s.selectedPlantId);
  const selectPlant = useAppStore((s) => s.selectPlant);
  const plants = useAppStore((s) => s.plants);

  useEffect(() => {
    void loadSavedLayouts();
  }, [loadSavedLayouts]);

  const handleSwitchMode = (mode: 'map' | 'split' | '3d') => {
    if ((mode === 'split' || mode === '3d') && !selectedPlantId && plants.length > 0) {
      // Kies standaard een karakteristieke centrale met A-Frame LuKo (bijv. MHKW Kassel of Stapelfeld)
      const showcase =
        plants.find((p) => p.city === 'Kassel') ||
        plants.find((p) => p.coolingSystem === 'acc_aframe') ||
        plants[0];
      selectPlant(showcase.id, false);
    }
    setLayoutMode(mode);
  };

  const selectedPlant = plants.find((p) => p.id === selectedPlantId);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Bovenste applicatiebalk */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950 px-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            Duitsland Waste-to-Energy 3D
          </span>
          {selectedPlant ? (
            <span className="text-xs text-slate-300 hidden sm:inline">
              Geselecteerd: <strong className="text-white">{selectedPlant.name}</strong> ({selectedPlant.city})
            </span>
          ) : (
            <span className="text-xs text-slate-400 hidden sm:inline">
              Selecteer een centrale op de kaart om haar 3D-model met standaard &amp; custom componenten te bouwen
            </span>
          )}
        </div>

        {/* Weergave-schakelaar */}
        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
          <button
            onClick={() => handleSwitchMode('map')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
              layoutMode === 'map'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Kaart
          </button>
          <button
            onClick={() => handleSwitchMode('split')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
              layoutMode === 'split'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Kaart + 3D
          </button>
          <button
            onClick={() => handleSwitchMode('3d')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
              layoutMode === '3d'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            Volledig 3D
          </button>
        </div>
      </header>

      {/* Hoofdwerkruimte */}
      <main className="flex flex-1 min-h-0 overflow-hidden">
        {/* Linker centrales- & filter-sidebar (zichtbaar bij Kaart en Split) */}
        {layoutMode !== '3d' && <PlantFilterSidebar />}

        {/* Kaartpaneel */}
        {layoutMode !== '3d' && (
          <div
            className={`h-full min-w-0 ${
              layoutMode === 'map' ? 'flex-1' : 'w-[38%] min-w-[320px] border-r border-slate-800'
            }`}
          >
            <GermanyPlantMap />
          </div>
        )}

        {/* 3D-Bouwer & Inspector paneel */}
        {layoutMode !== 'map' && (
          <div className="flex flex-1 min-w-0 h-full overflow-hidden">
            <div className="flex flex-1 flex-col min-w-0 h-full">
              <div className="flex-1 min-h-0">
                <PlantBuilderViewport />
              </div>
              <ComponentCatalogBar />
            </div>
            <InspectorPanel />
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
