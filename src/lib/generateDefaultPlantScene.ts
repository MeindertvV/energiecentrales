import type { WastePowerPlant } from '../types/plant';
import type { PlantComponentInstance } from '../types/scene3d';
import { computeAccAFrameApexHeight, createComponentInstance } from './componentCatalog';
import { sizeAirCooledCondenser } from './accSizing';
import { getAccObservation } from './observations';

/**
 * Genereert een technisch logische en botsingsvrije 3D-opbouw (in meters)
 * voor elke Duitse afvalenergiecentrale op basis van haar echte specificaties.
 */
export function generateDefaultPlantScene(plant: WastePowerPlant): PlantComponentInstance[] {
  const lines = Math.max(1, Math.min(8, plant.incinerationLines || 2));
  const tons = Math.max(40000, plant.throughputTonsPerYear || 200000);
  // Geen kunstmatige ondergrens: kleine WKK-centrales (bv. Korbach, 4.1 MW_el) moeten klein blijven
  const mwEl = Math.max(0.5, plant.powerElectricalMW ?? Math.round(tons / 10500));
  const mwTh = Math.max(10, plant.powerThermalMW ?? Math.round(tons / 4000));

  const lineWidthM = lines === 1 ? 16 : 13;
  const boilerTotalWidth = lines * lineWidthM;
  const hallWidth = Math.max(22, boilerTotalWidth + 4);
  const boilerHeight = Math.min(54, Math.max(36, 36 + Math.round(tons / 95000) * 2.5));

  const mainZ = -10;
  const items: PlantComponentInstance[] = [];

  // 1. Storthal / Ontvangsthal (Westzijde)
  items.push(
    createComponentInstance('tipping_hall', {
      id: `${plant.id}-tipping`,
      label: plant.category === 'EBS' ? 'EBS-Aanvoerhal & Losplaatsen' : 'Storthal / Ontvangsthal',
      position: [-66, 0, mainZ],
      params: {
        widthM: hallWidth,
        lengthM: 20,
        heightM: 13,
        gateCount: Math.max(3, Math.min(10, lines * 2 + 1)),
        hasRamp: plant.category !== 'EBS',
      },
    })
  );

  // 2. Afvalbunker + Kraanbaan
  items.push(
    createComponentInstance('waste_bunker', {
      id: `${plant.id}-bunker`,
      label: plant.category === 'EBS' ? 'EBS-Voorraadbunker & Kraan' : 'Afvalbunker & Grijperkraan',
      position: [-47, 0, mainZ],
      params: {
        widthM: hallWidth,
        lengthM: 18,
        heightM: Math.min(40, Math.max(28, boilerHeight - 10)),
        craneCount: lines >= 3 ? 2 : 1,
      },
    })
  );

  // 3. Ketelhuis (Verbrandingslijnen)
  const boilerLength = 32;
  const boilerX = -22;
  items.push(
    createComponentInstance('boiler_house', {
      id: `${plant.id}-boiler`,
      label: `Ketelhuis (${lines} ${lines === 1 ? 'lijn' : 'lijnen'})`,
      position: [boilerX, 0, mainZ],
      params: {
        lines,
        lineWidthM,
        lengthM: boilerLength,
        heightM: boilerHeight,
        hasStairTower: true,
      },
    })
  );

  // 4. Rookgasreiniging (17. BImSchV: wassers, doekenfilters, SCR)
  const rgrLength = 28;
  const rgrX = 11;
  items.push(
    createComponentInstance('flue_gas_cleaning', {
      id: `${plant.id}-rgr`,
      label: `Rookgasreiniging (${lines} straten)`,
      position: [rgrX, 0, mainZ],
      params: {
        lines,
        lineWidthM: Math.max(12, lineWidthM - 0.5),
        lengthM: rgrLength,
        heightM: Math.min(36, Math.max(27, boilerHeight - 13)),
        scrubberCountPerLine: 2,
      },
    })
  );

  // 5. Kalk- & Actiefkool-silo's naast de rookgasreiniging (Custom Silo's)
  const siloZ = mainZ - boilerTotalWidth * 0.5 - 6.5;
  items.push(
    createComponentInstance('custom_silo_tank', {
      id: `${plant.id}-silo-lime`,
      label: 'Kalkmelk- / Adsorbenssilo 1',
      position: [rgrX - 5, 0, siloZ],
      params: {
        diameterM: 4.8,
        cylinderHeightM: 14,
        onLegs: true,
        legHeightM: 4.5,
        coneRoof: true,
      },
    }),
    createComponentInstance('custom_silo_tank', {
      id: `${plant.id}-silo-carbon`,
      label: 'Actiefkool- / Ureumsilo 2',
      position: [rgrX + 3, 0, siloZ],
      params: {
        diameterM: 4.4,
        cylinderHeightM: 13,
        onLegs: true,
        legHeightM: 4.5,
        coneRoof: true,
      },
    })
  );

  // 6. Schoorsteen + Rechthoekig Rookgaskanaal vanaf RGR
  const stackX = 43;
  // Schoorsteenhoogte uit de bron (stackHeightM) wint van de vuistregel
  const stackHeight = plant.stackHeightM ?? Math.min(140, Math.max(75, 68 + lines * 12));
  const baseDia = Math.min(12, 5.8 + lines * 0.8);
  items.push(
    createComponentInstance('chimney_stack', {
      id: `${plant.id}-stack`,
      label: `Schoorsteen (${stackHeight}m)`,
      position: [stackX, 0, mainZ],
      params: {
        heightM: stackHeight,
        baseDiameterM: baseDia,
        topDiameterM: Math.max(3.6, baseDia * 0.68),
        flues: Math.min(4, lines),
        aviationStripes: stackHeight >= 95,
        hasMonitoringPlatform: true,
      },
    })
  );

  const rgrExitX = rgrX + rgrLength * 0.5;
  items.push(
    createComponentInstance('custom_duct_pipe', {
      id: `${plant.id}-fluegas-duct`,
      label: 'Rookgaskanaal RGR → Schoorsteen',
      position: [rgrExitX, 0, mainZ],
      colorOverride: '#64748b',
      params: {
        profile: 'rectangular',
        diameterOrWidthM: Math.min(4.2, 1.8 + lines * 0.45),
        rectHeightM: 2.6,
        dxM: stackX - rgrExitX - baseDia * 0.35,
        dzM: 0,
        startElevationM: 14,
        endElevationM: 18,
        bridgeElevationM: 18,
        hasSupportColumns: true,
      },
    })
  );

  // 7. Slakkenbunker + Transportbandbrug aan de noordzijde
  const slagZ = mainZ - hallWidth * 0.5 - 16;
  items.push(
    createComponentInstance('slag_bunker', {
      id: `${plant.id}-slag`,
      label: 'Slakkenbunker & Metaalscheiding',
      position: [-16, 0, slagZ],
      params: {
        widthM: 16,
        lengthM: 22,
        heightM: 15,
      },
    }),
    createComponentInstance('custom_conveyor_bridge', {
      id: `${plant.id}-slag-conveyor`,
      label: 'Slakkentransportbrug',
      position: [-16, 0, mainZ - boilerTotalWidth * 0.5],
      rotationYDeg: -90,
      params: {
        lengthM: Math.abs(slagZ - (mainZ - boilerTotalWidth * 0.5)) - 6,
        widthM: 2.8,
        startHeightM: 6,
        endHeightM: 12,
        hasSupportTowers: true,
      },
    })
  );

  // 8. Turbinehal & Transformatorveld (Zuidzijde / Stoom-eiland)
  const powerIslandZ = mainZ + hallWidth * 0.5 + 18;
  const turbineLength = Math.max(26, Math.min(40, 22 + Math.round(mwEl * 0.25)));
  const turbineX = -20;

  items.push(
    createComponentInstance('turbine_hall', {
      id: `${plant.id}-turbine`,
      label: `Turbinehal (${mwEl.toFixed(1)} MW_el)`,
      position: [turbineX, 0, powerIslandZ],
      params: {
        widthM: 18,
        lengthM: turbineLength,
        heightM: 19,
      },
    }),
    createComponentInstance('transformer_yard', {
      id: `${plant.id}-trafo`,
      label: 'Transformatorveld & Netkoppeling',
      position: [turbineX - turbineLength * 0.5 - 13, 0, powerIslandZ],
      params: {
        widthM: 16,
        lengthM: 18,
        transformerCount: mwEl >= 35 ? 3 : 2,
      },
    })
  );

  // Hoogdruk-stoombrug van Ketelhuis naar Turbinehal
  items.push(
    createComponentInstance('custom_duct_pipe', {
      id: `${plant.id}-live-steam`,
      label: 'Versstoomleiding Ketel → Turbine',
      position: [turbineX, 0, mainZ + boilerTotalWidth * 0.5],
      colorOverride: '#cbd5e1',
      params: {
        profile: 'round',
        diameterOrWidthM: 1.1,
        rectHeightM: 1.1,
        dxM: 0,
        dzM: powerIslandZ - 9 - (mainZ + boilerTotalWidth * 0.5),
        startElevationM: 22,
        endElevationM: 14,
        bridgeElevationM: 22,
        hasSupportColumns: true,
      },
    })
  );

  // 9. Koelsysteem & A-Frames
  const turbineEastX = turbineX + turbineLength * 0.5;

  if (plant.coolingSystem === 'acc_aframe') {
    // Fysische dimensionering (warmtebalans turbine, luchtzijde per cel, inlaatsnelheid onder de tafel),
    // begrensd door veldwaarnemingen uit data/observations-de.json
    const acc = sizeAirCooledCondenser({ powerElectricalMW: mwEl }, getAccObservation(plant.id));
    const { streets, baysPerStreet, bayWidthM, bayLengthM, tableHeightM, apexAngleDeg } = acc;
    const steamDuctDiameterM = Number(acc.streetSteamDuctDiameterM.toFixed(2));

    const accTotalLength = baysPerStreet * bayLengthM;
    const accX = turbineEastX + 18 + accTotalLength * 0.5;
    const accZ = powerIslandZ + 4;

    items.push(
      createComponentInstance('acc_aframe', {
        id: `${plant.id}-acc`,
        label: `A-Frame Luftkondensator (${streets}×${baysPerStreet} cellen, ${acc.condenserDutyMW.toFixed(0)} MW_th)`,
        position: [accX, 0, accZ],
        params: {
          streets,
          baysPerStreet,
          bayWidthM,
          bayLengthM,
          tableHeightM,
          apexAngleDeg,
          steamDuctDiameterM,
          fanDiameterM: acc.fanDiameterM,
          hasWindwalls: true,
          windwallHeightM: Number(acc.windwallHeightM.toFixed(1)),
          hasWalkways: true,
        },
      })
    );

    const { steamHeaderCenterY } = computeAccAFrameApexHeight({
      tableHeightM,
      bayWidthM,
      apexAngleDeg,
      steamDuctDiameterM,
    });

    const accWestManifoldX = accX - accTotalLength * 0.5 - steamDuctDiameterM * 0.9;
    const manifoldY = Number((tableHeightM - 1.5).toFixed(1));
    items.push(
      createComponentInstance('custom_duct_pipe', {
        id: `${plant.id}-exhaust-steam`,
        label: 'Abdampf-Stoomverdeelleiding → A-Frame',
        position: [turbineEastX, 0, powerIslandZ],
        colorOverride: '#d97706',
        params: {
          profile: 'round',
          // Hoofd-afdampleiding vervoert de volledige stoomstroom (alle straten samen)
          diameterOrWidthM: Number(Math.max(0.8, acc.mainSteamDuctDiameterM).toFixed(2)),
          rectHeightM: Number(Math.max(0.8, acc.mainSteamDuctDiameterM).toFixed(2)),
          dxM: Number((accWestManifoldX - turbineEastX).toFixed(1)),
          dzM: accZ - powerIslandZ,
          startElevationM: 11,
          endElevationM: manifoldY,
          bridgeElevationM: manifoldY,
          hasSupportColumns: true,
        },
      })
    );
  } else if (plant.coolingSystem === 'wet_cooling_cells') {
    const cells = Math.max(3, Math.min(7, Math.ceil(mwEl / 11)));
    const coolX = turbineEastX + 26;
    items.push(
      createComponentInstance('wet_cooling_cells', {
        id: `${plant.id}-wetcells`,
        label: `Natte Cellenkoeler (${cells} cellen)`,
        position: [coolX, 0, powerIslandZ + 4],
        params: {
          cells,
          cellSizeM: 11,
          heightM: 13,
        },
      }),
      createComponentInstance('custom_duct_pipe', {
        id: `${plant.id}-cw-pipe`,
        label: 'Koelwaterleiding Turbine → Cellenkoeler',
        position: [turbineEastX, 0, powerIslandZ],
        colorOverride: '#0284c7',
        params: {
          profile: 'round',
          diameterOrWidthM: 1.4,
          rectHeightM: 1.4,
          dxM: coolX - turbineEastX - (cells * 11) * 0.5,
          dzM: 4,
          startElevationM: 6,
          endElevationM: 9,
          bridgeElevationM: 9,
          hasSupportColumns: true,
        },
      })
    );
  } else if (plant.coolingSystem === 'wet_cooling_tower') {
    items.push(
      createComponentInstance('hyperbolic_cooling_tower', {
        id: `${plant.id}-cooltower`,
        label: 'Natte Koeltoren',
        position: [turbineEastX + 38, 0, powerIslandZ + 8],
        params: {
          baseDiameterM: 46,
          topDiameterM: 27,
          heightM: 74,
        },
      })
    );
  }

  // 10. Stadsverwarming / Fernwärme-station (altijd bij district_or_water of hoge thermische uitkoppeling)
  if (plant.coolingSystem === 'district_or_water' || mwTh >= 55) {
    const dhX = plant.coolingSystem === 'district_or_water' ? turbineEastX + 24 : turbineX - 4;
    const dhZ = plant.coolingSystem === 'district_or_water' ? powerIslandZ + 2 : powerIslandZ + 24;
    items.push(
      createComponentInstance('district_heating_station', {
        id: `${plant.id}-fernwaerme`,
        label: `Fernwärme-Station (${mwTh.toFixed(0)} MW_th)`,
        position: [dhX, 0, dhZ],
        params: {
          tankDiameterM: mwTh >= 100 ? 14 : 10.5,
          tankHeightM: mwTh >= 100 ? 30 : 24,
          pumpHallLengthM: 18,
        },
      })
    );
  }

  return items;
}
