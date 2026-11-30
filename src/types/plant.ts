export type PlantCategory = 'MHKW' | 'MVA' | 'EBS' | 'AVA';

export type CoolingSystemType =
  | 'acc_aframe'          // Luchtgekoelde condensor (LuKo / A-Frame)
  | 'wet_cooling_cells'   // Natte cellenkoeler
  | 'wet_cooling_tower'   // Hyperboloïde natte koeltoren
  | 'district_or_water';  // Stadsverwarming / Rivierwaterkoeling

export interface PlantSourceReference {
  label: string;
  organization: string;
  url: string;
  coveredFields: string;
}

/** Besluit van de brongebonden correctielaag (scripts/build_dataset_de.py → apply_source_corrections). */
export type PlantCorrectionStatus = 'toegepast' | 'verworpen' | 'open' | 'aangevuld';

export interface PlantCorrection {
  field: string;
  status: PlantCorrectionStatus;
  from: unknown;
  to: unknown;
  fromDisplay: string;
  toDisplay: string;
  sourceId: string;
  url: string;
  reason: string;
}

export interface WastePowerPlant {
  id: string;
  countryCode: 'DE';
  name: string;
  city: string;
  bundesland: string;
  lat: number;
  lon: number;
  category: PlantCategory;
  operator: string;
  commissioningYear?: number;
  incinerationLines: number;          // Aantal verbrandingslijnen (1–8)
  throughputTonsPerYear: number;      // Verbrandingscapaciteit (t/a)
  powerElectricalMW?: number;         // Elektrisch vermogen (MW_el)
  powerThermalMW?: number;            // Thermisch vermogen (MW_th)
  coolingSystem: CoolingSystemType;
  siteRotationDeg?: number;           // Oriëntatie op het terrein in graden
  notes?: string;
  wikipediaUrl?: string;
  sources?: PlantSourceReference[];
  osmMatchSource?: string;
  osmBuildingCount?: number;
  /** Schoorsteenhoogte volgens bron [m] (aangevuld door de correctielaag). */
  stackHeightM?: number;
  /** Herkomst van elke bron-correctie, inclusief verworpen en open afwijkingen. */
  corrections?: PlantCorrection[];
}

export const PLANT_CATEGORY_LABELS: Record<PlantCategory, string> = {
  MHKW: 'Müllheizkraftwerk (MHKW)',
  MVA: 'Müllverbrennungsanlage (MVA)',
  EBS: 'EBS- / RDF-Kraftwerk',
  AVA: 'Abfallverwertungsanlage (AVA)',
};

export const COOLING_SYSTEM_LABELS: Record<CoolingSystemType, string> = {
  acc_aframe: 'A-Frame Luftkondensator (LuKo)',
  wet_cooling_cells: 'Natte Cellenkoeler',
  wet_cooling_tower: 'Natte Koeltoren (Hyperboloïde)',
  district_or_water: 'Stadsverwarming / Rivierkoeling',
};
