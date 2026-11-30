// Types voor data/observations-de.json (handmatig bijgehouden veldwaarnemingen)
import type { CoolingSystemType } from './plant';

/** Exacte waarde of bereik [min, max] (meetonzekerheid, bv. geschat uit een luchtfoto). */
export type ObservedRange = number | [number, number];

export interface AccObservation {
  streets?: ObservedRange;
  cells?: ObservedRange;
  tableHeightM?: ObservedRange;
  /** Windwanden lopen van het dek tot (ongeveer) de nok. */
  windwallsToApex?: boolean;
}

export interface PlantObservation {
  id: string;
  plantId: string;
  date: string;
  method: 'luchtfoto' | 'satelliet' | 'bezoek' | 'document';
  source: string;
  reportedBy: string;
  /** Hoe zeker de waarneming is (bv. 'middel' als het type installatie op het beeld niet eenduidig is). */
  confidence?: 'hoog' | 'middel' | 'laag';
  findings: string[];
  /** Waargenomen ligging van de installatie (bv. op een satellietbeeld). */
  location?: { lat: number; lon: number; toleranceM: number };
  incinerationLines?: ObservedRange;
  stackHeightM?: ObservedRange;
  cooling?: {
    system: CoolingSystemType;
    acc?: AccObservation;
  };
}

export interface ObservationDataset {
  description: string;
  observations: PlantObservation[];
}

export const OBSERVATION_METHOD_LABELS: Record<PlantObservation['method'], string> = {
  luchtfoto: 'Luchtfoto',
  satelliet: 'Satellietbeeld',
  bezoek: 'Bezoek ter plaatse',
  document: 'Document',
};
