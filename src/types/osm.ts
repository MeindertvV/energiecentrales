export interface OsmBuildingFootprint {
  x: number;
  z: number;
  lengthM: number;
  widthM: number;
  areaM2: number;
  rotationYDeg: number;
  heightM: number | null;
  buildingType: string;
  name: string;
}

export interface OsmChimneyFeature {
  x: number;
  z: number;
  heightM: number | null;
}

export interface OsmTankFeature {
  x: number;
  z: number;
  diameterM: number;
  heightM: number | null;
}

export interface OsmCoolingFeature {
  x: number;
  z: number;
  lengthM: number;
  widthM: number;
  rotationYDeg: number;
  heightM: number | null;
  coolingTag: string;
}

export interface OsmSubstationFeature {
  x: number;
  z: number;
  lengthM: number;
  widthM: number;
  rotationYDeg: number;
}

export interface PlantOsmFootprints {
  lat: number;
  lon: number;
  osmMatchSource: string;
  buildings: OsmBuildingFootprint[];
  chimneys: OsmChimneyFeature[];
  tanks: OsmTankFeature[];
  coolingFeatures: OsmCoolingFeature[];
  substations: OsmSubstationFeature[];
}
