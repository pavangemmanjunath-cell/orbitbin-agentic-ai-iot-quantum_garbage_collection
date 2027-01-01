// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// What one day of city waste does to the climate, and what sorting changes.
import { CONFIG } from "./config.js";

const C = CONFIG.climate;
const ch4 = (doc) => doc * 0.5 * 0.5 * (16 / 12) * C.mcf * C.gwpCh4;      // IPCC default: half decays, half of that is methane

// Tonnes of CO2e for each tonne of waste, by where it ends up.
export const FACTORS = {
  wetYard: ch4(C.docWet),
  dryYard: ch4(C.docPaper * C.paperShare),
  compost: C.compostCh4 * C.gwpCh4 + C.compostN2o * C.gwpN2o,
  burnStack: C.plasticShare * C.plasticCarbon * (44 / 12),                 // only the carbon from plastic counts
  burnSaved: C.mwhPerTonne * C.gridTco2PerMwh,                            // grid power it replaces
  recycle: 0,                                                             // no credit claimed
};

// wetPct and dryPct: share of each stream that is sorted and processed. burnTpd: dry waste sent to energy plants.
export function impact({ wetPct, dryPct, burnTpd }) {
  const { wet, dry } = CONFIG.city;
  const wetDone = (wet * wetPct) / 100;
  const dryDone = (dry * dryPct) / 100;
  const burn = Math.min(burnTpd, dryDone);
  const recycle = dryDone - burn;
  const yard = wet - wetDone + (dry - dryDone);
  const f = FACTORS;
  const co2e = (wet - wetDone) * f.wetYard + (dry - dryDone) * f.dryYard + wetDone * f.compost + burn * (f.burnStack - f.burnSaved);
  const mwh = burn * C.mwhPerTonne;
  const r = Math.round;
  return { compost: r(wetDone), recycle: r(recycle), burn: r(burn), yard: r(yard), co2e: r(co2e), mwh: r(mwh), homes: r((mwh * 1000) / C.homeKwhPerDay / 100) * 100 };
}

export const TODAY = {
  wetPct: (CONFIG.city.wetProcessed / CONFIG.city.wet) * 100,
  dryPct: (CONFIG.city.dryProcessed / CONFIG.city.dry) * 100,
  burnTpd: CONFIG.city.energyTpd,
};
