import { computeAccAFrameApexHeight } from './componentCatalog';

/**
 * Fysische dimensionering van een A-frame luchtcondensor (ACC / LuKo).
 *
 * In plaats van vuistregels per MW volgt de opbouw uit drie balansen:
 *  1. Warmtebalans turbine:   Q_cond = P_el · (1/η − 1)
 *     (η = elektrisch cyclusrendement t.o.v. de stoomwarmte; ontwerp op volledig condenseren).
 *  2. Luchtzijde per cel:     Q_cel  = ρ · V̇_ventilator · c_p · ΔT_lucht,  V̇ = π/4 · D² · v_ring
 *     → aantal cellen = ⌈Q_cond / Q_cel⌉.
 *  3. Luchtinlaat onder de tafel: alle lucht komt binnen via de omtrek van de tafel,
 *     dus H_tafel ≥ V̇_totaal / (omtrek · v_inlaat,max).
 * De stoomverdeelleiding volgt uit het stoomvolume bij condensatiedruk (≈ 50 °C):
 *     A = ṁ · v″ / w_stoom,  ṁ = Q_cond / r.
 *
 * Alle kentallen hieronder zijn AANNAMES (gangbare ontwerpwaarden, geen meetwaarden).
 * De bandbreedte staat erbij; tests controleren de uitkomst tegen veldwaarnemingen
 * (data/observations-de.json).
 */
export const ACC_KENTALLEN = {
  /** Luchtsnelheid door de ventilatorring [m/s] — aanname, bandbreedte 5–8. */
  ventilatorRingSnelheidMS: 6.5,
  /** Dichtheid buitenlucht [kg/m³] bij ~15–20 °C. */
  luchtDichtheidKgM3: 1.15,
  /** Soortelijke warmte lucht [kJ/(kg·K)]. */
  cpLuchtKJPerKgK: 1.006,
  /** Opwarming van de lucht over de bundels [K] — aanname, bandbreedte 15–25. */
  luchtOpwarmingK: 20,
  /** Elektrisch cyclusrendement t.o.v. stoomwarmte (P_el / Q_stoom) — aanname, bandbreedte 0.25–0.32. */
  cyclusRendement: 0.28,
  /** Maximale luchtsnelheid in de inlaat onder de tafel [m/s] — aanname, bandbreedte 2–4. */
  maxInlaatSnelheidMS: 3.0,
  /** Minimale tafelhoogte als fractie van de ventilatordiameter — aanname (kleine ACC's ~0.5–1.0). */
  minTafelhoogteFactor: 0.6,
  /** Constructief minimum tafelhoogte [m] (condensaattank, onderhoud). */
  minTafelhoogteM: 5,
  /** Maximaal aantal cellen per straat voordat een extra straat wordt aangelegd. */
  maxCellenPerStraat: 6,
  /** Ingesloten tophoek A-frame [°] — gangbaar ~60. */
  tophoekDeg: 60,
  /** Verdampingswarmte water bij ~50 °C [kJ/kg] (stoomtabel). */
  verdampingswarmteKJPerKg: 2382,
  /** Specifiek volume verzadigde stoom bij 50 °C [m³/kg] (stoomtabel, 0.123 bar). */
  specifiekVolumeStoomM3PerKg: 12.03,
  /** Ontwerpsnelheid stoom in de afdampleiding [m/s] — aanname, bandbreedte 40–70. */
  stoomSnelheidMS: 50,
} as const;

export type AccKentallen = { -readonly [K in keyof typeof ACC_KENTALLEN]: number };

/** Te condenseren warmte [MW_th] bij volledig condenserend bedrijf. */
export function condenserHeatDutyMW(powerElectricalMW: number, k: AccKentallen = ACC_KENTALLEN): number {
  const eta = k.cyclusRendement;
  return Math.max(0, powerElectricalMW) * (1 / eta - 1);
}

/** Luchtdebiet van één axiaalventilator [m³/s]. */
export function fanAirflowM3s(fanDiameterM: number, k: AccKentallen = ACC_KENTALLEN): number {
  return (Math.PI / 4) * fanDiameterM ** 2 * k.ventilatorRingSnelheidMS;
}

/** Warmte die één cel (één ventilator) kan afvoeren [MW_th]. */
export function cellHeatRejectionMW(fanDiameterM: number, k: AccKentallen = ACC_KENTALLEN): number {
  const massFlow = fanAirflowM3s(fanDiameterM, k) * k.luchtDichtheidKgM3; // kg/s
  return (massFlow * k.cpLuchtKJPerKgK * k.luchtOpwarmingK) / 1000; // kW -> MW
}

/** Verdeelt een aantal cellen over zo min mogelijk straten van maximaal `maxCellenPerStraat`. */
export function accLayoutForCells(cells: number, k: AccKentallen = ACC_KENTALLEN) {
  const n = Math.max(1, Math.ceil(cells));
  const streets = Math.ceil(n / k.maxCellenPerStraat);
  const baysPerStreet = Math.ceil(n / streets);
  return { streets, baysPerStreet };
}

/** Luchtsnelheid in de inlaat onder de tafel [m/s] voor een gegeven opstelling. */
export function inletVelocityMS(
  opts: { streets: number; baysPerStreet: number; bayWidthM: number; bayLengthM: number; fanDiameterM: number; tableHeightM: number },
  k: AccKentallen = ACC_KENTALLEN
): number {
  const cells = opts.streets * opts.baysPerStreet;
  const perimeter = 2 * (opts.baysPerStreet * opts.bayLengthM + opts.streets * opts.bayWidthM);
  return (cells * fanAirflowM3s(opts.fanDiameterM, k)) / (perimeter * Math.max(0.1, opts.tableHeightM));
}

/** Minimale tafelhoogte [m] uit inlaatsnelheid, ventilatordiameter en constructief minimum. */
export function requiredTableHeightM(
  opts: { streets: number; baysPerStreet: number; bayWidthM: number; bayLengthM: number; fanDiameterM: number },
  k: AccKentallen = ACC_KENTALLEN
): number {
  const cells = opts.streets * opts.baysPerStreet;
  const perimeter = 2 * (opts.baysPerStreet * opts.bayLengthM + opts.streets * opts.bayWidthM);
  const byInlet = (cells * fanAirflowM3s(opts.fanDiameterM, k)) / (perimeter * k.maxInlaatSnelheidMS);
  const byFan = k.minTafelhoogteFactor * opts.fanDiameterM;
  return Math.max(k.minTafelhoogteM, byInlet, byFan);
}

/** Binnendiameter [m] van een stoomleiding die `dutyMW` aan afdamp vervoert. */
export function steamDuctDiameterM(dutyMW: number, k: AccKentallen = ACC_KENTALLEN): number {
  const massFlow = (Math.max(0, dutyMW) * 1000) / k.verdampingswarmteKJPerKg; // kg/s
  const volumeFlow = massFlow * k.specifiekVolumeStoomM3PerKg; // m³/s
  const area = volumeFlow / k.stoomSnelheidMS;
  return Math.sqrt((4 * area) / Math.PI);
}

/**
 * Hoogte van de windwand boven het ventilatordek [m]: de wand loopt van het dek tot de
 * bovenkant van de stoomverdeelleiding op de nok, zodat de bundels uit de wind staan.
 */
export function windwallHeightToApexM(params: {
  bayWidthM: number;
  apexAngleDeg: number;
  steamDuctDiameterM: number;
}): number {
  const { steamHeaderCenterY } = computeAccAFrameApexHeight({
    tableHeightM: 0, // gemeten vanaf het ventilatordek
    bayWidthM: params.bayWidthM,
    apexAngleDeg: params.apexAngleDeg,
    steamDuctDiameterM: params.steamDuctDiameterM,
  });
  return steamHeaderCenterY + params.steamDuctDiameterM * 0.5;
}

export interface AccSizing {
  condenserDutyMW: number;
  cellDutyMW: number;
  cellsRequired: number;
  streets: number;
  baysPerStreet: number;
  installedCapacityMW: number;
  tableHeightM: number;
  inletVelocityMS: number;
  mainSteamDuctDiameterM: number;
  streetSteamDuctDiameterM: number;
  windwallHeightM: number;
  apexAngleDeg: number;
  bayWidthM: number;
  bayLengthM: number;
  fanDiameterM: number;
}

/** Waarneming die de berekening begrenst (bv. uit een luchtfoto): exacte waarde of [min, max]. */
export type ObservedValue = number | [number, number];

const clampTo = (v: number, obs: ObservedValue | undefined) => {
  if (obs === undefined) return v;
  if (typeof obs === 'number') return obs;
  return Math.min(obs[1], Math.max(obs[0], v));
};

/**
 * Dimensioneert de ACC. Optioneel begrenzen veldwaarnemingen het resultaat
 * (een waarneming wint altijd van de berekening; binnen een bandbreedte blijft de berekening leidend).
 */
export function sizeAirCooledCondenser(
  input: {
    powerElectricalMW: number;
    fanDiameterM?: number;
    bayWidthM?: number;
    bayLengthM?: number;
  },
  observed?: { streets?: ObservedValue; cells?: ObservedValue; tableHeightM?: ObservedValue },
  k: AccKentallen = ACC_KENTALLEN
): AccSizing {
  const fanDiameterM = input.fanDiameterM ?? 8.6;
  // Cel ≈ 1.28 × ventilatordiameter (11 m bij een 8.6 m ventilator)
  const bayWidthM = input.bayWidthM ?? Math.round(fanDiameterM * 1.28 * 10) / 10;
  const bayLengthM = input.bayLengthM ?? bayWidthM;

  const condenserDutyMW = condenserHeatDutyMW(input.powerElectricalMW, k);
  const cellDutyMW = cellHeatRejectionMW(fanDiameterM, k);
  const cellsRequired = Math.max(1, Math.ceil(condenserDutyMW / cellDutyMW - 1e-9));
  const cells = Math.round(clampTo(cellsRequired, observed?.cells));

  let { streets, baysPerStreet } = accLayoutForCells(cells, k);
  if (observed?.streets !== undefined) {
    streets = Math.max(1, Math.round(clampTo(streets, observed.streets)));
    baysPerStreet = Math.ceil(cells / streets);
  }

  const geometry = { streets, baysPerStreet, bayWidthM, bayLengthM, fanDiameterM };
  // Naar boven afronden op 0.5 m, zodat het fysische minimum altijd gehaald wordt
  const tableHeightM = clampTo(Math.ceil(requiredTableHeightM(geometry, k) * 2) / 2, observed?.tableHeightM);

  const mainSteamDuctDiameterM = steamDuctDiameterM(condenserDutyMW, k);
  const streetSteamDuctDiameterM = Math.max(0.8, steamDuctDiameterM(condenserDutyMW / streets, k));
  const apexAngleDeg = k.tophoekDeg;

  return {
    condenserDutyMW,
    cellDutyMW,
    cellsRequired,
    streets,
    baysPerStreet,
    installedCapacityMW: streets * baysPerStreet * cellDutyMW,
    tableHeightM,
    inletVelocityMS: inletVelocityMS({ ...geometry, tableHeightM }, k),
    mainSteamDuctDiameterM,
    streetSteamDuctDiameterM,
    windwallHeightM: windwallHeightToApexM({ bayWidthM, apexAngleDeg, steamDuctDiameterM: streetSteamDuctDiameterM }),
    apexAngleDeg,
    bayWidthM,
    bayLengthM,
    fanDiameterM,
  };
}
