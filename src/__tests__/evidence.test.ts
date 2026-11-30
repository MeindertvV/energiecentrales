import { describe, expect, it } from 'vitest';
import plantsData from '../../data/plants-de.json';
import evidenceData from '../../data/evidence-de.json';
import type { WastePowerPlant } from '../types/plant';
import type { EvidenceDataset } from '../types/evidence';
import { evidenceLevel, sourceLocation } from '../lib/evidence';

const plants = plantsData as WastePowerPlant[];
const evidence = evidenceData as unknown as EvidenceDataset;

const haversineM = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const r = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dp = toRad(lat2 - lat1);
  const dl = toRad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

describe('Bewijs uit echte bronnen (evidence-de.json)', () => {
  it('heeft voor elke centrale een bewijsrecord', () => {
    for (const p of plants) {
      expect(evidence.plants[p.id], p.id).toBeDefined();
    }
  });

  it('verwijst naar vastgepinde Wikipedia-revisies zodat elk bewijs reproduceerbaar is', () => {
    const lists = evidence.sources.filter((s) => s.id.startsWith('wiki_') && s.id !== 'wiki_api');
    expect(lists.length).toBeGreaterThanOrEqual(2);
    for (const s of lists) {
      expect(s.revisionId).toBeGreaterThan(0);
      expect(s.permalink).toMatch(/^https:\/\/de\.wikipedia\.org\/w\/index\.php\?oldid=\d+$/);
      expect(s.rowCount).toBeGreaterThan(10);
    }
  });

  it('koppelt de meerderheid van de centrales aan een onafhankelijke Wikipedia-tabelrij', () => {
    const matched = plants.filter((p) => evidence.plants[p.id]?.wikiListMatch).length;
    expect(matched / plants.length).toBeGreaterThanOrEqual(0.75);
  });

  it('heeft alleen checks met geldige status, bekende bron en een https-bewijslink', () => {
    const sourceIds = new Set(evidence.sources.map((s) => s.id));
    for (const ev of Object.values(evidence.plants)) {
      for (const c of ev.checks) {
        expect(['bevestigd', 'plausibel', 'afwijkend']).toContain(c.status);
        expect(sourceIds.has(c.sourceId), c.sourceId).toBe(true);
        expect(c.url).toMatch(/^https:\/\//);
        expect(c.claimed.length).toBeGreaterThan(0);
        expect(c.observed.length).toBeGreaterThan(0);
      }
      const s = ev.summary;
      expect(s.confirmed + s.plausible + s.deviating).toBe(s.total);
      expect(s.total).toBe(ev.checks.length);
    }
  });

  it('koppelt geen rijen met een andere naam die verder dan 3 km weg liggen', () => {
    for (const p of plants) {
      const m = evidence.plants[p.id]?.wikiListMatch;
      if (!m || m.distanceM == null || m.lat == null || m.lon == null) continue;
      // De opgeslagen afstand moet kloppen met de opgeslagen coördinaten
      expect(Math.abs(haversineM(p.lat, p.lon, m.lat, m.lon) - m.distanceM)).toBeLessThan(5);
      if (m.distanceM > 3000) {
        // Ver weg is alleen toegestaan als de rij inhoudelijk dezelfde naam draagt (bijv. MVA Hamm)
        const city = p.city.toLowerCase().split(/[\s/-]/)[0];
        expect(m.rowName.toLowerCase()).toContain(city);
      }
    }
  });

  it('linkt in de dataset alleen naar Wikipedia-artikelen die echt bestaan', () => {
    for (const p of plants) {
      const check = evidence.plants[p.id]?.checks.find((c) => c.field === 'wikipediaUrl');
      if (!check) continue;
      expect(check.status, `${p.name}: ${p.wikipediaUrl}`).not.toBe('afwijkend');
    }
  });

  it('geeft een bronligging en bewijsniveau dat consistent is met de checks', () => {
    for (const p of plants) {
      const ev = evidence.plants[p.id];
      const loc = sourceLocation(ev);
      if (loc) {
        expect(Number.isFinite(loc.lat) && Number.isFinite(loc.lon)).toBe(true);
        expect(loc.lat).toBeGreaterThan(47);
        expect(loc.lat).toBeLessThan(55.2);
      }
      const level = evidenceLevel(ev);
      if (level === 'sterk') {
        expect(ev.wikiListMatch).not.toBeNull();
        expect(ev.summary.ratio).toBeGreaterThanOrEqual(0.75);
        expect(ev.checks.some((c) => c.field === 'coordinates' && c.status === 'afwijkend')).toBe(false);
      }
      if (ev.checks.some((c) => c.field === 'operatingStatus' && c.status === 'afwijkend')) {
        expect(level).toBe('zwak');
      }
    }
  });
});
