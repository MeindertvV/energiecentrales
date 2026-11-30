import observationData from '../../data/observations-de.json';
import type { ObservationDataset, ObservedRange, PlantObservation } from '../types/observation';

export const OBSERVATIONS = observationData as unknown as ObservationDataset;

/** Alle veldwaarnemingen voor één centrale, nieuwste eerst. */
export function getPlantObservations(plantId: string | null | undefined): PlantObservation[] {
  if (!plantId) return [];
  return OBSERVATIONS.observations
    .filter((o) => o.plantId === plantId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Meest recente ACC-waarneming (begrenst de 3D-generator). */
export function getAccObservation(plantId: string) {
  return getPlantObservations(plantId).find((o) => o.cooling?.acc)?.cooling?.acc;
}

/** Ligt `value` binnen de waarneming (exact of bereik, met tolerantie)? */
export function withinObserved(value: number, observed: ObservedRange, tolerance = 1e-6): boolean {
  if (typeof observed === 'number') return Math.abs(value - observed) <= tolerance;
  return value >= observed[0] - tolerance && value <= observed[1] + tolerance;
}

export function formatObserved(observed: ObservedRange, unit = ''): string {
  const u = unit ? ` ${unit}` : '';
  return typeof observed === 'number' ? `${observed}${u}` : `${observed[0]}–${observed[1]}${u}`;
}
