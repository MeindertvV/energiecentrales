import React, { useMemo } from 'react';
import { Html } from '@react-three/drei';
import type { PlantComponentInstance } from '../../types/scene3d';
import { COMPONENT_CATALOG, computeAccAFrameApexHeight } from '../../lib/componentCatalog';
import {
  AccAFrameMesh,
  AccSingleBayMesh,
  StructuralAFrameMesh,
} from './modules/AccAFrameModule';
import {
  BoilerHouseMesh,
  ChimneyStackMesh,
  DistrictHeatingStationMesh,
  FlueGasCleaningMesh,
  HyperbolicCoolingTowerMesh,
  SlagBunkerMesh,
  TippingHallMesh,
  TransformerYardMesh,
  TurbineHallMesh,
  WasteBunkerMesh,
  WetCoolingCellsMesh,
} from './modules/StandardPlantModules';
import {
  CustomBuildingVolumeMesh,
  CustomConveyorBridgeMesh,
  CustomDuctPipeMesh,
  CustomSiloTankMesh,
  CustomSteelFrameMesh,
} from './modules/CustomParametricModules';

export function getComponentBoundsSummary(comp: PlantComponentInstance): {
  footprintText: string;
  topY: number;
  ringRadius: number;
} {
  switch (comp.type) {
    case 'acc_aframe': {
      const p = comp.params;
      const len = p.baysPerStreet * p.bayLengthM;
      const wid = p.streets * p.bayWidthM;
      const { steamHeaderCenterY } = computeAccAFrameApexHeight(p);
      const topY = Math.max(
        steamHeaderCenterY + p.steamDuctDiameterM * 0.5,
        p.hasWindwalls ? p.tableHeightM + p.windwallHeightM : 0
      );
      return {
        footprintText: `${len.toFixed(0)}m × ${wid.toFixed(0)}m • Nok ${topY.toFixed(1)}m (${p.streets * p.baysPerStreet} fans)`,
        topY,
        ringRadius: Math.hypot(len, wid) * 0.52,
      };
    }
    case 'acc_single_bay': {
      const p = comp.params;
      const { steamHeaderCenterY } = computeAccAFrameApexHeight(p);
      return {
        footprintText: `${p.bayLengthM}m × ${p.bayWidthM}m • Nok ${steamHeaderCenterY.toFixed(1)}m`,
        topY: steamHeaderCenterY + 1,
        ringRadius: Math.hypot(p.bayLengthM, p.bayWidthM) * 0.55,
      };
    }
    case 'structural_aframe': {
      const p = comp.params;
      return {
        footprintText: `${p.lengthM}m × ${p.spanWidthM}m • H ${p.apexHeightM}m`,
        topY: p.apexHeightM,
        ringRadius: Math.hypot(p.lengthM, p.spanWidthM) * 0.52,
      };
    }
    case 'boiler_house': {
      const p = comp.params;
      const w = p.lines * p.lineWidthM;
      return {
        footprintText: `${p.lengthM}m × ${w.toFixed(0)}m • H ${p.heightM}m (${p.lines}L)`,
        topY: p.heightM + 2,
        ringRadius: Math.hypot(p.lengthM, w) * 0.52,
      };
    }
    case 'flue_gas_cleaning': {
      const p = comp.params;
      const w = p.lines * p.lineWidthM;
      return {
        footprintText: `${p.lengthM}m × ${w.toFixed(0)}m • H ${p.heightM}m`,
        topY: p.heightM + 1,
        ringRadius: Math.hypot(p.lengthM, w) * 0.52,
      };
    }
    case 'chimney_stack': {
      const p = comp.params;
      return {
        footprintText: `Ø ${p.baseDiameterM}m • Hoogte ${p.heightM}m (${p.flues} pijp)`,
        topY: p.heightM + 4,
        ringRadius: p.baseDiameterM * 0.85,
      };
    }
    case 'wet_cooling_cells': {
      const p = comp.params;
      const len = p.cells * p.cellSizeM;
      return {
        footprintText: `${len}m × ${p.cellSizeM}m • H ${p.heightM}m`,
        topY: p.heightM + 2,
        ringRadius: Math.hypot(len, p.cellSizeM) * 0.52,
      };
    }
    case 'hyperbolic_cooling_tower': {
      const p = comp.params;
      return {
        footprintText: `Ø ${p.baseDiameterM}m • H ${p.heightM}m`,
        topY: p.heightM + 2,
        ringRadius: p.baseDiameterM * 0.56,
      };
    }
    case 'district_heating_station': {
      const p = comp.params;
      return {
        footprintText: `Buffer Ø ${p.tankDiameterM}m • H ${p.tankHeightM}m`,
        topY: p.tankHeightM + 2,
        ringRadius: p.pumpHallLengthM * 0.8,
      };
    }
    case 'custom_duct_pipe': {
      const p = comp.params;
      const span = Math.hypot(p.dxM, p.dzM);
      return {
        footprintText: `Traject ${span.toFixed(1)}m • Brug op ${p.bridgeElevationM}m`,
        topY: Math.max(p.startElevationM, p.endElevationM, p.bridgeElevationM) + 2,
        ringRadius: Math.max(4, p.diameterOrWidthM * 1.4),
      };
    }
    case 'custom_silo_tank': {
      const p = comp.params;
      const totalH = p.cylinderHeightM + (p.onLegs ? p.legHeightM : 0);
      return {
        footprintText: `Ø ${p.diameterM}m • H ${totalH.toFixed(1)}m`,
        topY: totalH + 2,
        ringRadius: p.diameterM * 0.8,
      };
    }
    case 'custom_conveyor_bridge': {
      const p = comp.params;
      return {
        footprintText: `Lengte ${p.lengthM}m • ${p.startHeightM}m → ${p.endHeightM}m`,
        topY: Math.max(p.startHeightM, p.endHeightM) + 2,
        ringRadius: 5,
      };
    }
    default: {
      const anyP = comp.params as unknown as Record<string, number>;
      const l = anyP.lengthM ?? 18;
      const w = anyP.widthM ?? 16;
      const h = (anyP.heightM ?? 14) + (anyP.elevationY ?? 0);
      return {
        footprintText: `${l}m × ${w}m • H ${h}m`,
        topY: h + 2,
        ringRadius: Math.hypot(l, w) * 0.52,
      };
    }
  }
}

interface PlantComponentNodeProps {
  component: PlantComponentInstance;
  isSelected: boolean;
  xray: boolean;
  animate: boolean;
  showDimensions: boolean;
  onSelect: (id: string) => void;
}

export const PlantComponentNode: React.FC<PlantComponentNodeProps> = ({
  component,
  isSelected,
  xray,
  animate,
  showDimensions,
  onSelect,
}) => {
  const color = component.colorOverride || COMPONENT_CATALOG[component.type]?.defaultColor;
  const bounds = useMemo(() => getComponentBoundsSummary(component), [component]);

  const renderGeometry = () => {
    switch (component.type) {
      case 'acc_aframe':
        return (
          <AccAFrameMesh
            params={component.params}
            color={color}
            animate={animate}
            xray={xray}
          />
        );
      case 'acc_single_bay':
        return (
          <AccSingleBayMesh
            params={component.params}
            color={color}
            animate={animate}
            xray={xray}
          />
        );
      case 'structural_aframe':
        return (
          <StructuralAFrameMesh params={component.params} color={color} xray={xray} />
        );
      case 'tipping_hall':
        return <TippingHallMesh params={component.params} color={color} xray={xray} />;
      case 'waste_bunker':
        return <WasteBunkerMesh params={component.params} color={color} xray={xray} />;
      case 'boiler_house':
        return <BoilerHouseMesh params={component.params} color={color} xray={xray} />;
      case 'flue_gas_cleaning':
        return (
          <FlueGasCleaningMesh params={component.params} color={color} xray={xray} />
        );
      case 'chimney_stack':
        return (
          <ChimneyStackMesh params={component.params} color={color} animate={animate} />
        );
      case 'turbine_hall':
        return <TurbineHallMesh params={component.params} color={color} xray={xray} />;
      case 'wet_cooling_cells':
        return (
          <WetCoolingCellsMesh params={component.params} color={color} xray={xray} />
        );
      case 'hyperbolic_cooling_tower':
        return <HyperbolicCoolingTowerMesh params={component.params} color={color} />;
      case 'district_heating_station':
        return (
          <DistrictHeatingStationMesh
            params={component.params}
            color={color}
            xray={xray}
          />
        );
      case 'slag_bunker':
        return <SlagBunkerMesh params={component.params} color={color} xray={xray} />;
      case 'transformer_yard':
        return <TransformerYardMesh params={component.params} color={color} />;
      case 'custom_duct_pipe':
        return <CustomDuctPipeMesh params={component.params} color={color} />;
      case 'custom_steel_frame':
        return <CustomSteelFrameMesh params={component.params} color={color} />;
      case 'custom_building_volume':
        return (
          <CustomBuildingVolumeMesh
            params={component.params}
            color={color}
            xray={xray}
          />
        );
      case 'custom_silo_tank':
        return <CustomSiloTankMesh params={component.params} color={color} />;
      case 'custom_conveyor_bridge':
        return <CustomConveyorBridgeMesh params={component.params} color={color} />;
    }
  };

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onSelect(component.id);
      }}
    >
      {renderGeometry()}

      {/* Geselecteerde vloerring */}
      {isSelected && (
        <mesh rotation={[-Math.PI * 0.5, 0, 0]} position={[0, 0.12, 0]}>
          <ringGeometry args={[bounds.ringRadius * 0.96, bounds.ringRadius + 0.65, 48]} />
          <meshBasicMaterial color="#fbbf24" side={2} />
        </mesh>
      )}

      {/* Maatvoering / Label badge */}
      {showDimensions && (isSelected || component.type === 'acc_aframe') && (
        <Html
          position={[0, bounds.topY + 2.5, 0]}
          center
          distanceFactor={160}
          zIndexRange={[10, 0]}
        >
          <div
            onClick={(e) => {
              e.stopPropagation();
              onSelect(component.id);
            }}
            className={`cursor-pointer whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium shadow-lg backdrop-blur-md transition ${
              isSelected
                ? 'border-amber-400 bg-slate-900/95 text-amber-200'
                : 'border-sky-500/40 bg-slate-900/80 text-sky-200 hover:border-amber-400'
            }`}
          >
            <div className="font-bold">{component.label}</div>
            <div className="text-[10px] text-slate-300">{bounds.footprintText}</div>
          </div>
        </Html>
      )}
    </group>
  );
};
