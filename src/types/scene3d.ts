export type ComponentCategory =
  | 'aframe_cooling'
  | 'standard_plant'
  | 'custom_parametric';

export type PlantModuleType =
  // Cat 1: A-Frames & Koeling
  | 'acc_aframe'
  | 'acc_single_bay'
  | 'structural_aframe'
  | 'wet_cooling_cells'
  | 'hyperbolic_cooling_tower'
  // Cat 2: Standaard Centrale-Modules
  | 'tipping_hall'
  | 'waste_bunker'
  | 'boiler_house'
  | 'flue_gas_cleaning'
  | 'chimney_stack'
  | 'turbine_hall'
  | 'district_heating_station'
  | 'slag_bunker'
  | 'transformer_yard'
  // Cat 3: Parametrische Custom Onderdelen
  | 'custom_duct_pipe'
  | 'custom_steel_frame'
  | 'custom_building_volume'
  | 'custom_silo_tank'
  | 'custom_conveyor_bridge';

export interface AccAFrameParams {
  streets: number;
  baysPerStreet: number;
  bayWidthM: number;
  bayLengthM: number;
  tableHeightM: number;
  apexAngleDeg: number;
  /** Diameter van de stoomverdeelleiding op de nok van één straat [m]. */
  steamDuctDiameterM: number;
  fanDiameterM: number;
  /** Windwanden rondom de bundels (vier zijden). */
  hasWindwalls: boolean;
  /** Hoogte van de windwand gemeten vanaf het ventilatordek [m]; fysisch ≈ nok + stoomleiding. */
  windwallHeightM: number;
  hasWalkways: boolean;
}

export interface AccSingleBayParams {
  bayWidthM: number;
  bayLengthM: number;
  tableHeightM: number;
  apexAngleDeg: number;
  steamDuctDiameterM: number;
  fanDiameterM: number;
}

export interface StructuralAFrameParams {
  spanWidthM: number;
  lengthM: number;
  apexHeightM: number;
  frameCount: number;
  hasRoofCladding: boolean;
}

export interface WetCoolingCellsParams {
  cells: number;
  cellSizeM: number;
  heightM: number;
}

export interface HyperbolicCoolingTowerParams {
  baseDiameterM: number;
  topDiameterM: number;
  heightM: number;
}

export interface TippingHallParams {
  widthM: number;
  lengthM: number;
  heightM: number;
  gateCount: number;
  hasRamp: boolean;
}

export interface WasteBunkerParams {
  widthM: number;
  lengthM: number;
  heightM: number;
  craneCount: number;
}

export interface BoilerHouseParams {
  lines: number;
  lineWidthM: number;
  lengthM: number;
  heightM: number;
  hasStairTower: boolean;
}

export interface FlueGasCleaningParams {
  lines: number;
  lineWidthM: number;
  lengthM: number;
  heightM: number;
  scrubberCountPerLine: number;
}

export interface ChimneyStackParams {
  heightM: number;
  baseDiameterM: number;
  topDiameterM: number;
  flues: number;
  aviationStripes: boolean;
  hasMonitoringPlatform: boolean;
}

export interface TurbineHallParams {
  widthM: number;
  lengthM: number;
  heightM: number;
}

export interface DistrictHeatingStationParams {
  tankDiameterM: number;
  tankHeightM: number;
  pumpHallLengthM: number;
}

export interface SlagBunkerParams {
  widthM: number;
  lengthM: number;
  heightM: number;
}

export interface TransformerYardParams {
  widthM: number;
  lengthM: number;
  transformerCount: number;
}

export interface CustomDuctPipeParams {
  profile: 'round' | 'rectangular';
  diameterOrWidthM: number;
  rectHeightM: number;
  dxM: number;
  dzM: number;
  startElevationM: number;
  endElevationM: number;
  bridgeElevationM: number;
  hasSupportColumns: boolean;
}

export interface CustomSteelFrameParams {
  widthM: number;
  lengthM: number;
  heightM: number;
  levels: number;
  baySpacingM: number;
  hasBracing: boolean;
  hasDeckGrating: boolean;
  hasStairs: boolean;
}

export interface CustomBuildingVolumeParams {
  widthM: number;
  lengthM: number;
  heightM: number;
  elevationY: number;
  roofShape: 'flat' | 'gable' | 'mono_slope' | 'arched';
  roofHeightM: number;
  facadeStyle: 'corrugated' | 'concrete' | 'glass_strip' | 'architectural';
}

export interface CustomSiloTankParams {
  diameterM: number;
  cylinderHeightM: number;
  onLegs: boolean;
  legHeightM: number;
  coneRoof: boolean;
}

export interface CustomConveyorBridgeParams {
  lengthM: number;
  widthM: number;
  startHeightM: number;
  endHeightM: number;
  hasSupportTowers: boolean;
}

export interface ModuleParamsMap {
  acc_aframe: AccAFrameParams;
  acc_single_bay: AccSingleBayParams;
  structural_aframe: StructuralAFrameParams;
  wet_cooling_cells: WetCoolingCellsParams;
  hyperbolic_cooling_tower: HyperbolicCoolingTowerParams;
  tipping_hall: TippingHallParams;
  waste_bunker: WasteBunkerParams;
  boiler_house: BoilerHouseParams;
  flue_gas_cleaning: FlueGasCleaningParams;
  chimney_stack: ChimneyStackParams;
  turbine_hall: TurbineHallParams;
  district_heating_station: DistrictHeatingStationParams;
  slag_bunker: SlagBunkerParams;
  transformer_yard: TransformerYardParams;
  custom_duct_pipe: CustomDuctPipeParams;
  custom_steel_frame: CustomSteelFrameParams;
  custom_building_volume: CustomBuildingVolumeParams;
  custom_silo_tank: CustomSiloTankParams;
  custom_conveyor_bridge: CustomConveyorBridgeParams;
}

export type PlantComponentInstance<T extends PlantModuleType = PlantModuleType> =
  T extends PlantModuleType
    ? {
        id: string;
        type: T;
        label: string;
        position: [number, number, number]; // [x, y, z] in meters
        rotationYDeg: number;
        colorOverride?: string;
        params: ModuleParamsMap[T];
      }
    : never;

export interface SavedPlantLayout {
  plantId: string;
  components: PlantComponentInstance[];
  sitePadWidthM?: number;
  sitePadLengthM?: number;
  updatedAt?: string;
  notes?: string;
}
