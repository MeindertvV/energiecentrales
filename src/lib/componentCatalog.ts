import type {
  ComponentCategory,
  ModuleParamsMap,
  PlantComponentInstance,
  PlantModuleType,
} from '../types/scene3d';

export interface CatalogEntry<T extends PlantModuleType = PlantModuleType> {
  type: T;
  category: ComponentCategory;
  name: string;
  shortDescription: string;
  defaultColor: string;
  defaultParams: ModuleParamsMap[T];
}

export const COMPONENT_CATALOG: { [K in PlantModuleType]: CatalogEntry<K> } = {
  // === CAT 1: A-FRAMES & KOELING ===
  acc_aframe: {
    type: 'acc_aframe',
    category: 'aframe_cooling',
    name: 'A-Frame Luftkondensator (LuKo)',
    shortDescription: 'Luchtgekoelde condensor met A-frame rippenbuisbundels, stoomverdeelleiding en axiaalventilatoren.',
    defaultColor: '#94a3b8',
    defaultParams: {
      streets: 3,
      baysPerStreet: 4,
      bayWidthM: 11,
      bayLengthM: 11,
      tableHeightM: 16,
      apexAngleDeg: 60,
      steamDuctDiameterM: 2.1,
      fanDiameterM: 8.6,
      hasWindwalls: true,
      // Dek tot bovenkant stoomleiding: 11 × 0.475 / tan 30° + 2.1 × 0.95 ≈ 11 m (zie windwallHeightToApexM)
      windwallHeightM: 11,
      hasWalkways: true,
    },
  },
  acc_single_bay: {
    type: 'acc_single_bay',
    category: 'aframe_cooling',
    name: 'Losse A-Frame Sectie (1 Cel)',
    shortDescription: 'Individuele A-frame condensorcel met 1 ventilator en nokleiding voor maatwerk-opstellingen.',
    defaultColor: '#94a3b8',
    defaultParams: {
      bayWidthM: 11,
      bayLengthM: 11,
      tableHeightM: 15,
      apexAngleDeg: 58,
      steamDuctDiameterM: 1.8,
      fanDiameterM: 8.5,
    },
  },
  structural_aframe: {
    type: 'structural_aframe',
    category: 'aframe_cooling',
    name: 'A-Frame Staalportaal / Hal',
    shortDescription: 'Vrijdragende A-vormige stalen spantconstructie (bijv. slib-/EBS-opslaghal of steunbok).',
    defaultColor: '#f59e0b',
    defaultParams: {
      spanWidthM: 24,
      lengthM: 36,
      apexHeightM: 24,
      frameCount: 6,
      hasRoofCladding: false,
    },
  },
  wet_cooling_cells: {
    type: 'wet_cooling_cells',
    category: 'aframe_cooling',
    name: 'Natte Cellenkoeler',
    shortDescription: 'Rij geforceerde natte koelcellen met axiale dakventilatoren en waterbassin.',
    defaultColor: '#64748b',
    defaultParams: {
      cells: 4,
      cellSizeM: 11,
      heightM: 13,
    },
  },
  hyperbolic_cooling_tower: {
    type: 'hyperbolic_cooling_tower',
    category: 'aframe_cooling',
    name: 'Natte Koeltoren (Hyperboloïde)',
    shortDescription: 'Klassieke betonnen natuurlijk-trek koeltoren voor grote gecombineerde krachtcentrales.',
    defaultColor: '#cbd5e1',
    defaultParams: {
      baseDiameterM: 48,
      topDiameterM: 28,
      heightM: 75,
    },
  },

  // === CAT 2: STANDAARD CENTRALE-MODULES ===
  tipping_hall: {
    type: 'tipping_hall',
    category: 'standard_plant',
    name: 'Storthal / Ontvangsthal',
    shortDescription: 'Aankomsthal voor vuilniswagens met opritten en stortpoorten naar de afvalbunker.',
    defaultColor: '#475569',
    defaultParams: {
      widthM: 28,
      lengthM: 20,
      heightM: 13,
      gateCount: 5,
      hasRamp: true,
    },
  },
  waste_bunker: {
    type: 'waste_bunker',
    category: 'standard_plant',
    name: 'Afvalbunker + Kraanbaan',
    shortDescription: 'Gewapend betonnen opslagbunker met bovenloopkraan en poliepgrijpers.',
    defaultColor: '#64748b',
    defaultParams: {
      widthM: 28,
      lengthM: 18,
      heightM: 32,
      craneCount: 2,
    },
  },
  boiler_house: {
    type: 'boiler_house',
    category: 'standard_plant',
    name: 'Ketelhuis (Verbrandingslijnen)',
    shortDescription: 'Hoofdgebouw met roosterovens en stoomketels, schaalbaar op aantal verbrandingslijnen.',
    defaultColor: '#334155',
    defaultParams: {
      lines: 2,
      lineWidthM: 13,
      lengthM: 32,
      heightM: 44,
      hasStairTower: true,
    },
  },
  flue_gas_cleaning: {
    type: 'flue_gas_cleaning',
    category: 'standard_plant',
    name: 'Rookgasreiniging (RGR)',
    shortDescription: 'Meertraps rookgaszuivering met wassers, doekenfilters, actiefkool en DeNOx (SCR/SNCR).',
    defaultColor: '#3b82f6',
    defaultParams: {
      lines: 2,
      lineWidthM: 12.5,
      lengthM: 28,
      heightM: 30,
      scrubberCountPerLine: 2,
    },
  },
  chimney_stack: {
    type: 'chimney_stack',
    category: 'standard_plant',
    name: 'Schoorsteen',
    shortDescription: 'Industriële schoorsteen met 1 tot 4 rookgasbuizen, emissiemeetbordes en optionele markering.',
    defaultColor: '#cbd5e1',
    defaultParams: {
      heightM: 95,
      baseDiameterM: 7.5,
      topDiameterM: 5.2,
      flues: 2,
      aviationStripes: true,
      hasMonitoringPlatform: true,
    },
  },
  turbine_hall: {
    type: 'turbine_hall',
    category: 'standard_plant',
    name: 'Turbinehal & Generator',
    shortDescription: 'Machinehal met stoomturbine, generator en stoomuitkoppeling naar condensor en warmtenet.',
    defaultColor: '#0f766e',
    defaultParams: {
      widthM: 18,
      lengthM: 30,
      heightM: 19,
    },
  },
  district_heating_station: {
    type: 'district_heating_station',
    category: 'standard_plant',
    name: 'Stadsverwarmingsstation + Buffer',
    shortDescription: 'Warmteoverdrachtstation met verticale geïsoleerde warmtebuffer voor Fernwärme.',
    defaultColor: '#ea580c',
    defaultParams: {
      tankDiameterM: 12,
      tankHeightM: 26,
      pumpHallLengthM: 18,
    },
  },
  slag_bunker: {
    type: 'slag_bunker',
    category: 'standard_plant',
    name: 'Slakkenbunker & Metaalscheiding',
    shortDescription: 'Uitvoer- en rijpingshal voor bodemas/slakken en terugwinning van ferro/non-ferro metalen.',
    defaultColor: '#57534e',
    defaultParams: {
      widthM: 18,
      lengthM: 22,
      heightM: 15,
    },
  },
  transformer_yard: {
    type: 'transformer_yard',
    category: 'standard_plant',
    name: 'Transformatorveld & Hoogspanning',
    shortDescription: 'Step-up vermogenstransformatoren met brandmuren en hoogspanningsportaal.',
    defaultColor: '#475569',
    defaultParams: {
      widthM: 16,
      lengthM: 20,
      transformerCount: 2,
    },
  },

  // === CAT 3: PARAMETRISCHE CUSTOM ONDERDELEN ===
  custom_duct_pipe: {
    type: 'custom_duct_pipe',
    category: 'custom_parametric',
    name: 'Custom Stoomleiding / Rookgaskanaal',
    shortDescription: 'Ronde stoomleiding of rechthoekig rookgaskanaal met kniestukken en stalen pijpbrug.',
    defaultColor: '#d97706',
    defaultParams: {
      profile: 'round',
      diameterOrWidthM: 2.0,
      rectHeightM: 2.4,
      dxM: 26,
      dzM: 0,
      startElevationM: 14,
      endElevationM: 22,
      bridgeElevationM: 22,
      hasSupportColumns: true,
    },
  },
  custom_steel_frame: {
    type: 'custom_steel_frame',
    category: 'custom_parametric',
    name: 'Custom Staalconstructie / Bordes',
    shortDescription: 'Parametrisch vakwerk van H-kolommen, liggers, windverbanden, roostervloeren en trappen.',
    defaultColor: '#eab308',
    defaultParams: {
      widthM: 12,
      lengthM: 18,
      heightM: 14,
      levels: 2,
      baySpacingM: 6,
      hasBracing: true,
      hasDeckGrating: true,
      hasStairs: true,
    },
  },
  custom_building_volume: {
    type: 'custom_building_volume',
    category: 'custom_parametric',
    name: 'Custom Gebouw / Hal op Maat',
    shortDescription: 'Vrij schaalbaar industriegebouw met keuze uit dakvorm, hoogte boven maaiveld en geveltype.',
    defaultColor: '#64748b',
    defaultParams: {
      widthM: 18,
      lengthM: 26,
      heightM: 14,
      elevationY: 0,
      roofShape: 'gable',
      roofHeightM: 3.5,
      facadeStyle: 'corrugated',
    },
  },
  custom_silo_tank: {
    type: 'custom_silo_tank',
    category: 'custom_parametric',
    name: 'Custom Silo / Opslagtank',
    shortDescription: 'Cilindrische kalk-, actiefkool-, ammoniak- of stookoliesilo op poten of fundatie.',
    defaultColor: '#e2e8f0',
    defaultParams: {
      diameterM: 5.5,
      cylinderHeightM: 15,
      onLegs: true,
      legHeightM: 4.5,
      coneRoof: true,
    },
  },
  custom_conveyor_bridge: {
    type: 'custom_conveyor_bridge',
    category: 'custom_parametric',
    name: 'Custom Transportbandbrug',
    shortDescription: 'Schuine of horizontale transportbrug met vakwerk en steunbokken voor EBS, slakken of biomassa.',
    defaultColor: '#0284c7',
    defaultParams: {
      lengthM: 28,
      widthM: 3.2,
      startHeightM: 5,
      endHeightM: 18,
      hasSupportTowers: true,
    },
  },
};

export const CATALOG_BY_CATEGORY: Record<ComponentCategory, CatalogEntry[]> = {
  aframe_cooling: Object.values(COMPONENT_CATALOG).filter((c) => c.category === 'aframe_cooling'),
  standard_plant: Object.values(COMPONENT_CATALOG).filter((c) => c.category === 'standard_plant'),
  custom_parametric: Object.values(COMPONENT_CATALOG).filter((c) => c.category === 'custom_parametric'),
};

export function createComponentInstance<T extends PlantModuleType>(
  type: T,
  overrides?: Partial<Omit<PlantComponentInstance<T>, 'type' | 'params'>> & {
    params?: Partial<ModuleParamsMap[T]>;
  }
): PlantComponentInstance<T> {
  const entry = COMPONENT_CATALOG[type];
  const uid = `${type}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: overrides?.id ?? uid,
    type,
    label: overrides?.label ?? entry.name,
    position: overrides?.position ?? [0, 0, 0],
    rotationYDeg: overrides?.rotationYDeg ?? 0,
    colorOverride: overrides?.colorOverride,
    params: {
      ...entry.defaultParams,
      ...(overrides?.params ?? {}),
    },
  } as PlantComponentInstance<T>;
}

/**
 * Berekent de exacte nokhoogte (in meters boven maaiveld) van een A-Frame Luftkondensator,
 * inclusief het hart van de stoomverdeelleiding op de top van de A-frame bundels.
 */
/**
 * Halve basis van één A-frame als fractie van de straatbreedte. Er blijft per zijde 2.5 % vrij
 * voor de condensaatverzamelleiding; de 3D-module en de nokhoogte gebruiken exact deze waarde,
 * zodat de gerenderde tophoek gelijk is aan de parameter apexAngleDeg.
 */
export const A_FRAME_HALF_BASE_FRACTION = 0.475;

export function computeAccAFrameApexHeight(params: {
  tableHeightM: number;
  bayWidthM: number;
  apexAngleDeg: number;
  steamDuctDiameterM: number;
}): { roofApexY: number; steamHeaderCenterY: number; triangleRiseM: number; halfBaseM: number } {
  const halfApexRad = ((params.apexAngleDeg || 58) * Math.PI) / 360;
  // tan(halfApex) = halfBase / triangleRise  => triangleRise = halfBase / tan(halfApex)
  const tanHalf = Math.max(0.25, Math.tan(halfApexRad));
  const halfBaseM = params.bayWidthM * A_FRAME_HALF_BASE_FRACTION;
  const triangleRiseM = halfBaseM / tanHalf;
  const roofApexY = params.tableHeightM + triangleRiseM;
  const steamHeaderCenterY = roofApexY + params.steamDuctDiameterM * 0.45;
  return { roofApexY, steamHeaderCenterY, triangleRiseM, halfBaseM };
}
