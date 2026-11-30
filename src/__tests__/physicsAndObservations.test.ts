import { describe, expect, it } from 'vitest';
import plantsData from '../../data/plants-de.json';
import evidenceData from '../../data/evidence-de.json';
import type { WastePowerPlant } from '../types/plant';
import type { EvidenceDataset } from '../types/evidence';
import type { AccAFrameParams, PlantComponentInstance } from '../types/scene3d';
import {
  ACC_KENTALLEN,
  cellHeatRejectionMW,
  condenserHeatDutyMW,
  inletVelocityMS,
  sizeAirCooledCondenser,
  steamDuctDiameterM,
  windwallHeightToApexM,
} from '../lib/accSizing';
import { COMPONENT_CATALOG, computeAccAFrameApexHeight } from '../lib/componentCatalog';
import { generateDefaultPlantScene } from '../lib/generateDefaultPlantScene';
import { OBSERVATIONS, withinObserved } from '../lib/observations';

const plants = plantsData as WastePowerPlant[];
const evidence = evidenceData as unknown as EvidenceDataset;
const plantById = new Map(plants.map((p) => [p.id, p]));

// Zelfde aannames als scripts/build_dataset_de.py (LHV_MJ_PER_KG, FULL_LOAD_HOURS, ETA_EL_RANGE)
const LHV: Record<string, number> = { MHKW: 10, MVA: 10, AVA: 10, EBS: 15 };
const fuelMW = (p: WastePowerPlant) => ((p.throughputTonsPerYear * 1000) / (8000 * 3600)) * LHV[p.category];

describe('Fysische ACC-dimensionering (accSizing)', () => {
  const range = Array.from({ length: 140 }, (_, i) => 0.5 + i * 0.5); // 0.5 … 70 MW_el

  it('sluit de warmtebalans: genoeg cellen, en niet één cel te veel', () => {
    for (const mw of range) {
      const s = sizeAirCooledCondenser({ powerElectricalMW: mw });
      expect(s.condenserDutyMW).toBeCloseTo(condenserHeatDutyMW(mw), 9);
      // Capaciteit dekt de condensorlast
      expect(s.installedCapacityMW + 1e-9).toBeGreaterThanOrEqual(s.condenserDutyMW);
      // Minimaal: één cel minder zou tekortschieten
      expect((s.cellsRequired - 1) * s.cellDutyMW).toBeLessThan(s.condenserDutyMW + 1e-9);
      expect(s.streets * s.baysPerStreet).toBeGreaterThanOrEqual(s.cellsRequired);
      expect(s.baysPerStreet).toBeLessThanOrEqual(ACC_KENTALLEN.maxCellenPerStraat);
    }
  });

  it('groeit monotoon mee met het vermogen', () => {
    let prevCells = 0;
    let prevTable = 0;
    for (const mw of range) {
      const s = sizeAirCooledCondenser({ powerElectricalMW: mw });
      expect(s.cellsRequired).toBeGreaterThanOrEqual(prevCells);
      expect(s.tableHeightM + 1e-9).toBeGreaterThanOrEqual(prevTable - 0.5); // herschikking straten mag ≤ 0.5 m schelen
      prevCells = s.cellsRequired;
      prevTable = s.tableHeightM;
    }
  });

  it('houdt de inlaatsnelheid onder de tafel binnen de grens en respecteert de minimale tafelhoogte', () => {
    for (const mw of range) {
      const s = sizeAirCooledCondenser({ powerElectricalMW: mw });
      expect(s.inletVelocityMS).toBeLessThanOrEqual(ACC_KENTALLEN.maxInlaatSnelheidMS + 1e-9);
      expect(s.tableHeightM).toBeGreaterThanOrEqual(ACC_KENTALLEN.minTafelhoogteM);
      expect(s.tableHeightM).toBeGreaterThanOrEqual(ACC_KENTALLEN.minTafelhoogteFactor * s.fanDiameterM);
      expect(inletVelocityMS({ ...s, tableHeightM: s.tableHeightM })).toBeCloseTo(s.inletVelocityMS, 9);
    }
  });

  it('berekent de celcapaciteit uit ρ·V̇·c_p·ΔT en de stoomleiding uit de continuïteitsvergelijking', () => {
    const d = 8.6;
    const v = (Math.PI / 4) * d * d * ACC_KENTALLEN.ventilatorRingSnelheidMS;
    const expected = (v * ACC_KENTALLEN.luchtDichtheidKgM3 * ACC_KENTALLEN.cpLuchtKJPerKgK * ACC_KENTALLEN.luchtOpwarmingK) / 1000;
    expect(cellHeatRejectionMW(d)).toBeCloseTo(expected, 9);
    // Orde van grootte volgens de literatuur: ~6–14 MW_th per cel
    expect(cellHeatRejectionMW(d)).toBeGreaterThan(6);
    expect(cellHeatRejectionMW(d)).toBeLessThan(14);

    const duty = 50;
    const dia = steamDuctDiameterM(duty);
    const massFlow = (duty * 1000) / ACC_KENTALLEN.verdampingswarmteKJPerKg;
    const area = (Math.PI / 4) * dia * dia;
    expect(area * ACC_KENTALLEN.stoomSnelheidMS).toBeCloseTo(massFlow * ACC_KENTALLEN.specifiekVolumeStoomM3PerKg, 6);
  });

  it('laat de windwand van het dek tot de bovenkant van de stoomverdeelleiding lopen', () => {
    const s = sizeAirCooledCondenser({ powerElectricalMW: 20 });
    const { steamHeaderCenterY } = computeAccAFrameApexHeight({
      tableHeightM: s.tableHeightM,
      bayWidthM: s.bayWidthM,
      apexAngleDeg: s.apexAngleDeg,
      steamDuctDiameterM: s.streetSteamDuctDiameterM,
    });
    expect(s.tableHeightM + s.windwallHeightM).toBeCloseTo(steamHeaderCenterY + s.streetSteamDuctDiameterM / 2, 6);

    // Ook de catalogus-standaard volgt deze regel
    const def = COMPONENT_CATALOG.acc_aframe.defaultParams;
    expect(def.windwallHeightM).toBeCloseTo(windwallHeightToApexM(def), 0);
  });

  it('rendert exact de tophoek die als parameter is opgegeven', () => {
    for (const apex of [46, 58, 60, 72]) {
      const { triangleRiseM, halfBaseM } = computeAccAFrameApexHeight({
        tableHeightM: 10,
        bayWidthM: 11,
        apexAngleDeg: apex,
        steamDuctDiameterM: 1.5,
      });
      const rendered = (2 * Math.atan2(halfBaseM, triangleRiseM) * 180) / Math.PI;
      expect(rendered).toBeCloseTo(apex, 6);
    }
  });
});

describe('Veldwaarnemingen (observations-de.json) als validatie', () => {
  const accOf = (scene: PlantComponentInstance[]) =>
    scene.find((c) => c.type === 'acc_aframe') as PlantComponentInstance<'acc_aframe'> | undefined;

  it('verwijzen naar bestaande centrales en kloppen met de dataset', () => {
    expect(OBSERVATIONS.observations.length).toBeGreaterThan(0);
    const ids = new Set<string>();
    for (const o of OBSERVATIONS.observations) {
      expect(ids.has(o.id), o.id).toBe(false);
      ids.add(o.id);
      const plant = plantById.get(o.plantId);
      expect(plant, o.plantId).toBeDefined();
      expect(o.findings.length).toBeGreaterThan(0);
      if (o.cooling) expect(plant!.coolingSystem, o.id).toBe(o.cooling.system);
      if (o.incinerationLines !== undefined) {
        expect(withinObserved(plant!.incinerationLines, o.incinerationLines), o.id).toBe(true);
      }
      if (o.location) {
        const r = 6371000;
        const rad = (x: number) => (x * Math.PI) / 180;
        const dLat = rad(plant!.lat - o.location.lat);
        const dLon = rad(plant!.lon - o.location.lon) * Math.cos(rad(o.location.lat));
        const d = r * Math.hypot(dLat, dLon);
        expect(d, `${o.id}: dataset ligt ${d.toFixed(0)} m van de waargenomen ligging`).toBeLessThanOrEqual(o.location.toleranceM);
      }
      if (o.stackHeightM !== undefined && plant!.stackHeightM !== undefined) {
        expect(withinObserved(plant!.stackHeightM, o.stackHeightM), o.id).toBe(true);
      }
    }
  });

  it('de 3D-scene valt binnen elke waargenomen ACC-maat', () => {
    for (const o of OBSERVATIONS.observations) {
      const obs = o.cooling?.acc;
      if (!obs) continue;
      const acc = accOf(generateDefaultPlantScene(plantById.get(o.plantId)!));
      expect(acc, o.id).toBeDefined();
      const p = acc!.params as AccAFrameParams;
      if (obs.streets !== undefined) expect(withinObserved(p.streets, obs.streets), `${o.id} straten`).toBe(true);
      if (obs.cells !== undefined) {
        expect(withinObserved(p.streets * p.baysPerStreet, obs.cells), `${o.id} cellen`).toBe(true);
      }
      if (obs.tableHeightM !== undefined) {
        expect(withinObserved(p.tableHeightM, obs.tableHeightM), `${o.id} tafel`).toBe(true);
      }
      if (obs.windwallsToApex) {
        expect(p.hasWindwalls).toBe(true);
        expect(p.windwallHeightM).toBeCloseTo(windwallHeightToApexM(p), 1);
      }
    }
  });

  it('kalibratie: de fysische berekening zónder waarneming komt zelf al binnen de waarneming uit', () => {
    // Faalt deze test, dan is óf de dataset (bv. MW_el) óf een kental in accSizing fout — niet de waarneming.
    for (const o of OBSERVATIONS.observations) {
      const obs = o.cooling?.acc;
      if (!obs) continue;
      const plant = plantById.get(o.plantId)!;
      const s = sizeAirCooledCondenser({ powerElectricalMW: plant.powerElectricalMW ?? 0 });
      if (obs.streets !== undefined) expect(withinObserved(s.streets, obs.streets), `${o.id} straten`).toBe(true);
      if (obs.cells !== undefined) expect(withinObserved(s.cellsRequired, obs.cells), `${o.id} cellen`).toBe(true);
      if (obs.tableHeightM !== undefined) {
        expect(withinObserved(s.tableHeightM, obs.tableHeightM), `${o.id} tafel`).toBe(true);
      }
    }
  });
});

describe('Brongebonden correcties (plants-de.json → corrections)', () => {
  it('legt elke correctie vast met herkomst uit een vastgepinde bron', () => {
    for (const p of plants) {
      expect(Array.isArray(p.corrections), p.id).toBe(true);
      for (const c of p.corrections!) {
        expect(['toegepast', 'verworpen', 'open', 'aangevuld']).toContain(c.status);
        expect(c.url, `${p.id} ${c.field}`).toMatch(/^https:\/\/de\.wikipedia\.org\/w\/index\.php\?oldid=\d+$/);
        expect(c.reason.length).toBeGreaterThan(10);
      }
    }
  });

  it('heeft toegepaste waarden echt overgenomen en verworpen waarden niet', () => {
    const current = (p: WastePowerPlant, field: string): unknown =>
      field === 'coordinates' ? [p.lat, p.lon] : (p as unknown as Record<string, unknown>)[field];
    for (const p of plants) {
      for (const c of p.corrections ?? []) {
        if (c.status === 'toegepast' || c.status === 'aangevuld') {
          if (c.field === 'coordinates') {
            const [lat, lon] = c.to as [number, number];
            expect(p.lat).toBeCloseTo(lat, 4);
            expect(p.lon).toBeCloseTo(lon, 4);
          } else {
            expect(current(p, c.field), `${p.id} ${c.field}`).toEqual(c.to);
          }
        } else {
          expect(current(p, c.field), `${p.id} ${c.field}`).not.toEqual(c.to);
        }
      }
    }
  });

  it('elk elektrisch vermogen in de dataset voldoet aan de energiebalans (η_el 5–35 %)', () => {
    for (const p of plants) {
      if (p.powerElectricalMW === undefined) continue;
      const eta = p.powerElectricalMW / fuelMW(p);
      expect(eta, `${p.name}: η_el = ${(eta * 100).toFixed(0)} %`).toBeGreaterThanOrEqual(0.05);
      expect(eta, `${p.name}: η_el = ${(eta * 100).toFixed(0)} %`).toBeLessThanOrEqual(0.35);
    }
  });

  it('bevat geen exploitant die eigenlijk een jaartal of getal is', () => {
    for (const p of plants) expect(p.operator, p.id).toMatch(/[A-Za-zÄÖÜäöüß]{3}/);
  });

  it('markeert gecorrigeerde checks in het bewijs, zodat ze niet als oorspronkelijk bevestigd ogen', () => {
    for (const p of plants) {
      const applied = new Set((p.corrections ?? []).filter((c) => c.status === 'toegepast').map((c) => c.field));
      for (const check of evidence.plants[p.id]?.checks ?? []) {
        if (check.correctedFrom) expect(applied.has(check.field), `${p.id} ${check.field}`).toBe(true);
      }
    }
  });

  it('Korbach: vermogen en ligging volgen de bron, en de luchtfoto bevestigt de kleine ACC', () => {
    const korbach = plantById.get('de-korbach-industrieheizkraftwerk-korba')!;
    expect(korbach.powerElectricalMW).toBe(4.1);
    expect(korbach.lat).toBeCloseTo(51.2841, 4);
    expect(korbach.lon).toBeCloseTo(8.8686, 4);
    expect(korbach.stackHeightM).toBe(63);
    const s = sizeAirCooledCondenser({ powerElectricalMW: korbach.powerElectricalMW! });
    expect(s.streets).toBe(1);
    expect(s.cellsRequired).toBe(2);
  });
});
