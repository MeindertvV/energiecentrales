import React, { useMemo } from 'react';
import {
  Building2,
  Fan,
  Filter,
  Flame,
  RotateCcw,
  Search,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useAppStore, useFilteredPlants, type EvidenceFilter } from '../../store/useAppStore';
import {
  EVIDENCE,
  EVIDENCE_LEVEL_COLORS,
  EVIDENCE_LEVEL_LABELS,
  evidenceLevel,
  getPlantEvidence,
} from '../../lib/evidence';
import {
  COOLING_SYSTEM_LABELS,
  type CoolingSystemType,
  type PlantCategory,
} from '../../types/plant';

const CATEGORY_COLORS: Record<PlantCategory, string> = {
  MHKW: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  MVA: 'bg-orange-500/20 text-orange-300 border-orange-500/50',
  EBS: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50',
  AVA: 'bg-purple-500/20 text-purple-300 border-purple-500/50',
};

export const PlantFilterSidebar: React.FC = () => {
  const allPlants = useAppStore((s) => s.plants);
  const filteredPlants = useFilteredPlants();
  const selectedPlantId = useAppStore((s) => s.selectedPlantId);
  const selectPlant = useAppStore((s) => s.selectPlant);

  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const selectedCategories = useAppStore((s) => s.selectedCategories);
  const toggleCategory = useAppStore((s) => s.toggleCategory);
  const selectedBundesland = useAppStore((s) => s.selectedBundesland);
  const setSelectedBundesland = useAppStore((s) => s.setSelectedBundesland);
  const selectedCooling = useAppStore((s) => s.selectedCooling);
  const setSelectedCooling = useAppStore((s) => s.setSelectedCooling);
  const minThroughputTons = useAppStore((s) => s.minThroughputTons);
  const setMinThroughputTons = useAppStore((s) => s.setMinThroughputTons);
  const onlyCustomized = useAppStore((s) => s.onlyCustomized);
  const setOnlyCustomized = useAppStore((s) => s.setOnlyCustomized);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const evidenceFilter = useAppStore((s) => s.evidenceFilter);
  const setEvidenceFilter = useAppStore((s) => s.setEvidenceFilter);
  const savedLayouts = useAppStore((s) => s.savedLayouts);

  const bundeslaender = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allPlants) {
      counts.set(p.bundesland, (counts.get(p.bundesland) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [allPlants]);

  const stats = useMemo(() => {
    let totalTons = 0;
    let totalMwEl = 0;
    let totalMwTh = 0;
    let aframeCount = 0;
    for (const p of filteredPlants) {
      totalTons += p.throughputTonsPerYear;
      totalMwEl += p.powerElectricalMW || 0;
      totalMwTh += p.powerThermalMW || 0;
      if (p.coolingSystem === 'acc_aframe') aframeCount++;
    }
    return {
      count: filteredPlants.length,
      mtons: (totalTons / 1_000_000).toFixed(1),
      mwEl: Math.round(totalMwEl),
      mwTh: Math.round(totalMwTh),
      aframeCount,
    };
  }, [filteredPlants]);

  return (
    <aside className="flex h-full w-88 shrink-0 flex-col border-r border-slate-800 bg-slate-950/95 text-slate-100">
      {/* Titel & Kerncijfers */}
      <div className="border-b border-slate-800 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-400">
              <Flame className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white leading-tight">
                Afvalenergie Duitsland
              </h1>
              <p className="text-[11px] text-slate-400">
                MHKW &bull; MVA &bull; EBS — Kaart &amp; 3D Bouwer
              </p>
            </div>
          </div>
          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300 border border-slate-700">
            DE ({allPlants.length})
          </span>
        </div>

        {/* KPI Grid */}
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
            <div className="text-[10px] text-slate-400">Centrales</div>
            <div className="text-sm font-bold text-white">{stats.count}</div>
            <div className="text-[10px] text-amber-400">{stats.aframeCount} met A-Frame</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
            <div className="text-[10px] text-slate-400">Doorzet</div>
            <div className="text-sm font-bold text-white">{stats.mtons} Mt</div>
            <div className="text-[10px] text-slate-400">per jaar</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
            <div className="text-[10px] text-slate-400">Vermogen</div>
            <div className="text-sm font-bold text-emerald-400">{stats.mwEl} MW</div>
            <div className="text-[10px] text-slate-400">{stats.mwTh} MW_th</div>
          </div>
        </div>
      </div>

      {/* Zoek & Filters */}
      <div className="border-b border-slate-800 p-3 space-y-2.5 bg-slate-900/35">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Zoek stad, centrale of exploitant..."
            className="w-full rounded-lg border border-slate-700/80 bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
        </div>

        {/* Categorie pills */}
        <div className="flex flex-wrap gap-1">
          {(['MHKW', 'MVA', 'EBS', 'AVA'] as PlantCategory[]).map((cat) => {
            const active = selectedCategories.includes(cat);
            return (
              <button
                key={cat}
                onClick={() => toggleCategory(cat)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${
                  active
                    ? CATEGORY_COLORS[cat]
                    : 'border-slate-800 bg-slate-900 text-slate-500 hover:text-slate-300'
                }`}
              >
                {cat}
              </button>
            );
          })}
          <button
            onClick={resetFilters}
            title="Filters wissen"
            className="ml-auto flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-400 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        {/* Deelstaat & Koelsysteem */}
        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={selectedBundesland}
            onChange={(e) => setSelectedBundesland(e.target.value)}
            aria-label="Filter op Bundesland"
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1.5 text-[11px] text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="ALL">Alle 16 Bundesländer</option>
            {bundeslaender.map(([bl, count]) => (
              <option key={bl} value={bl}>
                {bl} ({count})
              </option>
            ))}
          </select>

          <select
            value={selectedCooling}
            onChange={(e) => setSelectedCooling(e.target.value as CoolingSystemType | 'ALL')}
            aria-label="Filter op koelsysteem"
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1.5 text-[11px] text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="ALL">Alle koelsystemen</option>
            {Object.entries(COOLING_SYSTEM_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Bewijs uit echte bronnen */}
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <select
            value={evidenceFilter}
            onChange={(e) => setEvidenceFilter(e.target.value as EvidenceFilter)}
            aria-label="Filter op bewijs"
            className="flex-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1.5 text-[11px] text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="ALL">Alle bewijsniveaus</option>
            <option value="sterk">Alleen sterk bewijs</option>
            <option value="afwijkend">Met afwijkingen t.o.v. bronnen</option>
            <option value="geen">Niet in Wikipedia-lijsten</option>
          </select>
          <span className="shrink-0 text-[10px] text-slate-500" title="Totaal aantal gecontroleerde beweringen">
            {EVIDENCE.totals.confirmed}/{EVIDENCE.totals.total} ✓
          </span>
        </div>

        {/* Min doorzet & Custom toggle */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5 flex-1">
            <Filter className="h-3 w-3 text-slate-500 shrink-0" />
            <span className="shrink-0">Min: {(minThroughputTons / 1000).toFixed(0)}k t/j</span>
            <input
              type="range"
              min={0}
              max={500000}
              step={25000}
              value={minThroughputTons}
              onChange={(e) => setMinThroughputTons(Number(e.target.value))}
              className="w-full accent-amber-500 h-1 cursor-pointer"
            />
          </div>
          <label className="flex items-center gap-1 cursor-pointer shrink-0 text-emerald-300/90">
            <input
              type="checkbox"
              checked={onlyCustomized}
              onChange={(e) => setOnlyCustomized(e.target.checked)}
              className="rounded accent-emerald-500"
            />
            <span>Custom 3D</span>
          </label>
        </div>
      </div>

      {/* Lijst van centrales */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
        {filteredPlants.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            Geen centrales gevonden met de huidige filters.
          </div>
        ) : (
          filteredPlants.map((plant) => {
            const isSelected = plant.id === selectedPlantId;
            const hasCustom = Boolean(savedLayouts[plant.id]);
            const ev = getPlantEvidence(plant.id);
            const level = evidenceLevel(ev);
            return (
              <button
                key={plant.id}
                onClick={() => selectPlant(plant.id, true)}
                className={`w-full text-left px-3.5 py-2.5 transition flex flex-col gap-1 ${
                  isSelected
                    ? 'bg-amber-500/15 border-l-2 border-l-amber-400'
                    : 'hover:bg-slate-900/80'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`rounded border px-1.5 py-0.2 text-[10px] font-semibold ${
                      CATEGORY_COLORS[plant.category]
                    }`}
                  >
                    {plant.category}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate flex-1">
                    {plant.city} &bull; {plant.bundesland}
                  </span>
                  <span
                    className="flex shrink-0 items-center gap-1 text-[9px] font-semibold"
                    style={{ color: EVIDENCE_LEVEL_COLORS[level] }}
                    title={`${EVIDENCE_LEVEL_LABELS[level]}${
                      ev ? ` — ${ev.summary.confirmed} bevestigd, ${ev.summary.deviating} afwijkend` : ''
                    }`}
                  >
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: EVIDENCE_LEVEL_COLORS[level] }}
                    />
                    {ev && ev.summary.total > 0 ? `${ev.summary.confirmed}/${ev.summary.total}` : '—'}
                  </span>
                  {hasCustom && (
                    <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.2 text-[9px] font-semibold text-emerald-300">
                      3D Opgeslagen
                    </span>
                  )}
                </div>

                <div className="text-xs font-semibold text-slate-100 leading-snug">
                  {plant.name}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Building2 className="h-3 w-3 text-slate-500" />
                    {plant.incinerationLines} {plant.incinerationLines === 1 ? 'lijn' : 'lijnen'} &bull;{' '}
                    {(plant.throughputTonsPerYear / 1000).toFixed(0)}k t/j
                  </span>
                  <span className="flex items-center gap-1 text-slate-300">
                    <Zap className="h-3 w-3 text-amber-400" />
                    {plant.powerElectricalMW} MW
                  </span>
                </div>

                {plant.coolingSystem === 'acc_aframe' && (
                  <div className="flex items-center gap-1 text-[10px] text-sky-300/90">
                    <Fan className="h-3 w-3 text-sky-400" />
                    A-Frame Luftkondensator (LuKo)
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
