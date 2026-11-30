import evidenceData from '../../data/evidence-de.json';
import type {
  EvidenceDataset,
  EvidenceSource,
  EvidenceStatus,
  PlantEvidence,
} from '../types/evidence';

export const EVIDENCE = evidenceData as unknown as EvidenceDataset;

const SOURCES_BY_ID: Record<string, EvidenceSource> = Object.fromEntries(
  EVIDENCE.sources.map((s) => [s.id, s])
);

export function getPlantEvidence(plantId: string | null | undefined): PlantEvidence | null {
  if (!plantId) return null;
  return EVIDENCE.plants[plantId] ?? null;
}

export function getEvidenceSource(sourceId: string): EvidenceSource | undefined {
  return SOURCES_BY_ID[sourceId];
}

/**
 * Ligging volgens de onafhankelijke bronnen (voorkeur: Wikipedia-tabelrij, dan OSM, dan Wikidata).
 * Wordt op de kaart getoond naast de ligging uit de dataset.
 */
export function sourceLocation(
  ev: PlantEvidence | null
): { lat: number; lon: number; label: string; distanceM: number | null } | null {
  if (!ev) return null;
  const m = ev.wikiListMatch;
  if (m && m.lat != null && m.lon != null) {
    return { lat: m.lat, lon: m.lon, label: `Wikipedia: ${m.rowName}`, distanceM: m.distanceM };
  }
  if (ev.osm) {
    return { lat: ev.osm.lat, lon: ev.osm.lon, label: `OSM ${ev.osm.key}=${ev.osm.value}`, distanceM: ev.osm.distanceM };
  }
  if (ev.wikidata?.lat != null && ev.wikidata.lon != null) {
    return { lat: ev.wikidata.lat, lon: ev.wikidata.lon, label: `Wikidata ${ev.wikidata.id}`, distanceM: null };
  }
  return null;
}

/** Ernstigste status per centrale: afwijkend > plausibel > bevestigd; null = geen checks. */
export function worstStatus(ev: PlantEvidence | null): EvidenceStatus | null {
  if (!ev || ev.checks.length === 0) return null;
  if (ev.checks.some((c) => c.status === 'afwijkend')) return 'afwijkend';
  if (ev.checks.some((c) => c.status === 'plausibel')) return 'plausibel';
  return 'bevestigd';
}

/** Bewijsniveau op basis van het aandeel bevestigde checks (bevestigd = 1, plausibel = 0.5). */
export type EvidenceLevel = 'sterk' | 'gemiddeld' | 'zwak' | 'geen';

export function evidenceLevel(ev: PlantEvidence | null): EvidenceLevel {
  if (!ev || ev.summary.total === 0) return 'geen';
  const deviates = (field: string) => ev.checks.some((c) => c.field === field && c.status === 'afwijkend');
  // Een stilgelegde installatie of een verkeerde ligging weegt zwaarder dan het aantal checks
  if (deviates('operatingStatus')) return 'zwak';
  const locationWrong = deviates('coordinates') || (!ev.wikiListMatch && deviates('coordinatesOsm'));
  const hasIndependentRow = ev.wikiListMatch !== null;
  // Zonder tabelrij én zonder enige bevestiging (bijv. alleen een lijstpagina-link) is er geen echt bewijs
  if (!hasIndependentRow && ev.summary.confirmed === 0) return 'geen';
  if (ev.summary.ratio >= 0.75 && hasIndependentRow && !locationWrong) return 'sterk';
  if (ev.summary.ratio >= 0.5) return 'gemiddeld';
  return 'zwak';
}

export const EVIDENCE_LEVEL_LABELS: Record<EvidenceLevel, string> = {
  sterk: 'Sterk bewijs',
  gemiddeld: 'Deels bevestigd',
  zwak: 'Zwak / tegenstrijdig',
  geen: 'Geen onafhankelijke bron',
};

export const EVIDENCE_LEVEL_COLORS: Record<EvidenceLevel, string> = {
  sterk: '#34d399',
  gemiddeld: '#fbbf24',
  zwak: '#fb7185',
  geen: '#64748b',
};

export const STATUS_COLORS: Record<EvidenceStatus, { text: string; bg: string; border: string }> = {
  bevestigd: { text: 'text-emerald-300', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30' },
  plausibel: { text: 'text-amber-300', bg: 'bg-amber-500/10', border: 'border-amber-500/30' },
  afwijkend: { text: 'text-rose-300', bg: 'bg-rose-500/10', border: 'border-rose-500/30' },
};
