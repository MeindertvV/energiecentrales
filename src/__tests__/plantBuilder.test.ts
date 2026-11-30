import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import plantsData from '../../data/plants-de.json';
import type { WastePowerPlant } from '../types/plant';
import type { PlantModuleType } from '../types/scene3d';
import {
  COMPONENT_CATALOG,
  computeAccAFrameApexHeight,
  createComponentInstance,
} from '../lib/componentCatalog';
import { computeAFrameSlopeTransforms } from '../components/three/modules/AccAFrameModule';
import { generateDefaultPlantScene } from '../lib/generateDefaultPlantScene';
import { getComponentBoundsSummary } from '../components/three/PlantComponentNode';

const plants = plantsData as WastePowerPlant[];

describe('Duitse Afvalenergiecentrales Dataset (plants-de.json)', () => {
  it('bevat minimaal 95 unieke centrales verspreid over alle 16 Bundesländer', () => {
    expect(plants.length).toBeGreaterThanOrEqual(95);

    const ids = new Set(plants.map((p) => p.id));
    expect(ids.size).toBe(plants.length);

    const bundeslaender = new Set(plants.map((p) => p.bundesland));
    expect(bundeslaender.size).toBe(16);
  });

  it('bevat zowel klassieke MHKW/MVA centrales als EBS-krachtcentrales binnen Duitsland', () => {
    const mhkwCount = plants.filter((p) => p.category === 'MHKW' || p.category === 'MVA').length;
    const ebsCount = plants.filter((p) => p.category === 'EBS').length;
    expect(mhkwCount).toBeGreaterThanOrEqual(55);
    expect(ebsCount).toBeGreaterThanOrEqual(30);

    for (const plant of plants) {
      expect(plant.countryCode).toBe('DE');
      expect(plant.lat).toBeGreaterThanOrEqual(47.2);
      expect(plant.lat).toBeLessThanOrEqual(55.1);
      expect(plant.lon).toBeGreaterThanOrEqual(5.8);
      expect(plant.lon).toBeLessThanOrEqual(15.1);
      expect(plant.incinerationLines).toBeGreaterThanOrEqual(1);
      expect(plant.throughputTonsPerYear).toBeGreaterThan(20000);
    }
  });
});

describe('3D Componenten Catalogus & A-Frame Geometrie', () => {
  it('berekent exacte A-frame nokhoogte en stoomverdeelleiding-positie', () => {
    const res58 = computeAccAFrameApexHeight({
      tableHeightM: 16,
      bayWidthM: 11,
      apexAngleDeg: 58,
      steamDuctDiameterM: 2.0,
    });
    const res46 = computeAccAFrameApexHeight({
      tableHeightM: 16,
      bayWidthM: 11,
      apexAngleDeg: 46,
      steamDuctDiameterM: 2.0,
    });

    // Scherpere tophoek geeft een hogere A-frame nok
    expect(res46.roofApexY).toBeGreaterThan(res58.roofApexY);
    expect(res58.roofApexY).toBeGreaterThan(24);
    expect(res58.steamHeaderCenterY).toBeCloseTo(res58.roofApexY + 0.9, 3);

    // Wiskundige 3D-verificatie dat BEIDE A-frame dakvlakken bovenin samenkomen op (0, tableH + rise, streetZ)
    const tableH = 16;
    const streetZ = 11;
    const halfBase = 5.2;
    const rise = res58.triangleRiseM;
    const { slopeLength, northSlope, southSlope } = computeAFrameSlopeTransforms(
      tableH,
      rise,
      streetZ,
      halfBase
    );

    const northTop = new THREE.Vector3(0, slopeLength * 0.5, 0)
      .applyEuler(new THREE.Euler(northSlope.rotationX, 0, 0))
      .add(new THREE.Vector3(...northSlope.position));
    const southTop = new THREE.Vector3(0, slopeLength * 0.5, 0)
      .applyEuler(new THREE.Euler(southSlope.rotationX, 0, 0))
      .add(new THREE.Vector3(...southSlope.position));

    expect(northTop.y).toBeCloseTo(tableH + rise, 4);
    expect(southTop.y).toBeCloseTo(tableH + rise, 4);
    expect(northTop.z).toBeCloseTo(streetZ, 4);
    expect(southTop.z).toBeCloseTo(streetZ, 4);

    // En controleer dat elke centrale een geldige lijst bronverwijzingen heeft
    for (const plant of plants) {
      expect(plant.sources?.length).toBeGreaterThanOrEqual(5);
      expect(plant.wikipediaUrl).toMatch(/^https:\/\/de\.wikipedia\.org\//);
    }
  });

  it('kan alle 19 standaard, A-frame en custom onderdelen instantiëren met geldige bounds', () => {
    const allTypes = Object.keys(COMPONENT_CATALOG) as PlantModuleType[];
    expect(allTypes.length).toBe(19);

    for (const type of allTypes) {
      const inst = createComponentInstance(type);
      expect(inst.type).toBe(type);
      const bounds = getComponentBoundsSummary(inst);
      expect(Number.isFinite(bounds.topY)).toBe(true);
      expect(bounds.topY).toBeGreaterThan(0);
      expect(Number.isFinite(bounds.ringRadius)).toBe(true);
      expect(bounds.footprintText.length).toBeGreaterThan(3);
    }
  });
});

describe('Automatische 3D Plant Scene Generator', () => {
  it('genereert voor alle 107 Duitse centrales een valide 3D-scene met passende koeling', () => {
    for (const plant of plants) {
      const scene = generateDefaultPlantScene(plant);
      expect(scene.length).toBeGreaterThanOrEqual(8);

      for (const comp of scene) {
        expect(comp.position.every((n) => Number.isFinite(n))).toBe(true);
        expect(Number.isFinite(comp.rotationYDeg)).toBe(true);
      }

      const hasBoiler = scene.some((c) => c.type === 'boiler_house');
      const hasStack = scene.some((c) => c.type === 'chimney_stack');
      expect(hasBoiler).toBe(true);
      expect(hasStack).toBe(true);

      if (plant.coolingSystem === 'acc_aframe') {
        const acc = scene.find((c) => c.type === 'acc_aframe');
        expect(acc).toBeDefined();
      }
    }
  });
});
