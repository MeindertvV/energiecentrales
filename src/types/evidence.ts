// Types voor data/evidence-de.json (gegenereerd door scripts/collect_evidence.py)

export type EvidenceStatus = 'bevestigd' | 'plausibel' | 'afwijkend';

export type EvidenceField =
  | 'coordinates'
  | 'coordinatesOsm'
  | 'coordinatesWikidata'
  | 'incinerationLines'
  | 'throughputTonsPerYear'
  | 'powerElectricalMW'
  | 'powerThermalMW'
  | 'commissioningYear'
  | 'operator'
  | 'bundesland'
  | 'operatingStatus'
  | 'wikipediaUrl';

export interface EvidenceSource {
  id: string;
  label: string;
  organization: string;
  url: string;
  permalink?: string;
  revisionId?: number;
  revisionTimestamp?: string;
  retrievedAt: string;
  license: string;
  rowCount?: number;
}

export interface EvidenceCheck {
  field: EvidenceField;
  label: string;
  claimed: string;
  observed: string;
  status: EvidenceStatus;
  sourceId: string;
  url: string;
  detail: string;
  /** Machine-leesbare waarneming (getal, [lat, lon] of tekst). */
  observedValue?: number | [number, number] | string;
  /** 'direct' = letterlijk in de bron; 'afgeleid' = door ons omgerekend. */
  observedKind?: 'direct' | 'afgeleid';
  /** Gezet als de build deze waarde uit deze bron heeft gecorrigeerd: de oorspronkelijke claim. */
  correctedFrom?: string;
}

export interface EvidenceFact {
  label: string;
  value: string;
  sourceId: string;
  url: string;
  key?: string;
  numericValue?: number;
}

export interface EvidenceSummary {
  confirmed: number;
  plausible: number;
  deviating: number;
  total: number;
  ratio: number;
}

export interface PlantEvidence {
  plantId: string;
  wikiListMatch: {
    sourceId: string;
    table: 'active' | 'decommissioned' | 'ebs';
    rowName: string;
    matchScore: number;
    distanceM: number | null;
    lat: number | null;
    lon: number | null;
    /** Betrouwbaar genoeg om dataset-waarden mee te corrigeren (zie strong_match in collect_evidence.py). */
    strongMatch?: boolean;
  } | null;
  verifiedWikipedia: { title: string; url: string } | null;
  osm: {
    osmType: 'node' | 'way' | 'relation';
    osmId: number;
    url: string;
    key: string;
    value: string;
    name: string;
    lat: number;
    lon: number;
    distanceM: number;
    extent?: [number, number, number, number] | null;
  } | null;
  wikidata: {
    id: string;
    url: string;
    label: string | null;
    lat: number | null;
    lon: number | null;
    inceptionYear: number | null;
    capacityMW: number | null;
  } | null;
  facts: EvidenceFact[];
  checks: EvidenceCheck[];
  summary: EvidenceSummary;
}

export interface EvidenceDataset {
  generatedAt: string;
  generator: string;
  sources: EvidenceSource[];
  totals: Omit<EvidenceSummary, 'ratio'>;
  plants: Record<string, PlantEvidence>;
}

export const EVIDENCE_STATUS_LABELS: Record<EvidenceStatus, string> = {
  bevestigd: 'Bevestigd',
  plausibel: 'Plausibel',
  afwijkend: 'Afwijkend',
};
