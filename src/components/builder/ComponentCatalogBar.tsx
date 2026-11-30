import React, { useState } from 'react';
import { Boxes, ChevronDown, ChevronUp, Cpu, Fan, Plus } from 'lucide-react';
import { CATALOG_BY_CATEGORY } from '../../lib/componentCatalog';
import { useAppStore } from '../../store/useAppStore';
import type { ComponentCategory } from '../../types/scene3d';

const CATEGORY_TABS: {
  id: ComponentCategory;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge: string;
}[] = [
  {
    id: 'aframe_cooling',
    label: 'A-Frames & Koeling',
    icon: Fan,
    badge: 'LuKo / ACC',
  },
  {
    id: 'standard_plant',
    label: 'Standaard Centrale-Modules',
    icon: Boxes,
    badge: 'MHKW / EBS',
  },
  {
    id: 'custom_parametric',
    label: 'Custom Onderdelen',
    icon: Cpu,
    badge: 'Op Maat',
  },
];

export const ComponentCatalogBar: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ComponentCategory>('aframe_cooling');
  const [collapsed, setCollapsed] = useState(false);
  const addComponent = useAppStore((s) => s.addComponent);
  const selectedPlantId = useAppStore((s) => s.selectedPlantId);

  if (!selectedPlantId) return null;

  const entries = CATALOG_BY_CATEGORY[activeTab];

  return (
    <div className="border-t border-slate-800 bg-slate-950/95 text-slate-100 select-none">
      {/* Tabbladen balk */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800/80 bg-slate-900/50">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-semibold text-slate-400 mr-1 shrink-0">
            + Bouwblok toevoegen:
          </span>
          {CATEGORY_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id && !collapsed;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setCollapsed(false);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition shrink-0 ${
                  isActive
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-amber-400" />
                <span>{tab.label}</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.2 text-[10px] text-slate-400">
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="ml-2 flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          {collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Toon catalogus
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Inklappen
            </>
          )}
        </button>
      </div>

      {/* Component kaarten */}
      {!collapsed && (
        <div className="flex gap-2 overflow-x-auto p-2.5">
          {entries.map((item) => (
            <button
              key={item.type}
              onClick={() => addComponent(item.type)}
              className="group flex w-56 shrink-0 flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-left transition hover:border-amber-500/60 hover:bg-slate-900"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.defaultColor }}
                  />
                  <span className="text-xs font-semibold text-slate-100 truncate flex-1">
                    {item.name}
                  </span>
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-amber-500/15 text-amber-400 group-hover:bg-amber-500 group-hover:text-slate-950 transition">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-snug text-slate-400 line-clamp-2">
                  {item.shortDescription}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
