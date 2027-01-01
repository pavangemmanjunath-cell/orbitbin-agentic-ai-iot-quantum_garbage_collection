// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The machine agents. Each one reads messages addressed to it, changes only its own part
// of the world, and answers with new messages. They are plain rules, so the service keeps
// working with no AI key. The talking agents in *.hocon read this world and explain it.
import { CONFIG } from "./config.js";
import { nearestAirfield } from "./geo.js";
import { findRoute, makeBus } from "./kit.js";

export const AGENTS = {
  user: "Resident app", dispatch: "Dispatch", optimiser: "Route optimiser", truck: "Truck", robot: "Pickup robot", drone: "Drone", tower: "Mobile tower",
  satellite: "Satellite", camera: "Street camera", event: "Event agent", human: "Human in the loop", control: "Control room", wallet: "Wallet", yard: "Yard monitor", energy: "Energy plant", impact: "Impact",
};
const FIELD = ["truck", "robot", "drone"];
const hhmm = (t) => `${String(Math.floor((t % 1440) / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
const streams = Object.keys(CONFIG.streams);
export const bags = (items) => streams.reduce((n, s) => n + (items[s] || 0), 0);
export const say = (items) => streams.filter((s) => items[s]).map((s) => `${items[s]} ${CONFIG.streams[s].label.toLowerCase()}`).join(", ") || "no bags";

// Which way a field machine reaches the control room, in order of choice. "hub>truck" means over the truck.
const PATHS = { truck: ["tower", "satbroad", "satiot"], robot: ["hub>truck", "phone>phone", "tower", "satiot"], drone: ["hub>truck", "phone>phone", "tower", "satiot"], phone: ["tower", "satiot"] };
export const route = (device, kb, net) => findRoute(device, kb, net, CONFIG.links, PATHS);

// Compare the picture with the booking. Any reason here sends the job to a person.
export function checkPicture(p) {
  const why = [];
  if (!p.photo) return ["There is no picture"];
  const { found, light, gps } = p.photo;
  if (light < 0.13) why.push("The picture is too dark to check");
  for (const s of streams) {
    const [want, got] = [p.items[s] || 0, found[s]];
    const name = `${CONFIG.streams[s].bag} ${CONFIG.streams[s].label.toLowerCase()}`;
    if (!want && got) why.push(`A ${name} bag is in the picture but not in the booking`);
    else if (got > want) why.push(`${got} ${name} bags in the picture, ${want} booked`);
    else if (got < want && light >= 0.13) why.push(`Only ${got} of ${want} ${name} bags can be seen`);
  }
  if (p.items.special || found.special) why.push("Special care waste always needs a person");
  if (Object.values(p.sell).some(Boolean)) why.push("A person counts paper and bottles before money is paid");
  if (gps && gps.metres > 60) why.push(`The photo was taken ${gps.metres} m from the pin`);
  return why;
}

export function chooseMachine(p, world) {
  if (p.access === "stairs") return ["crew", "Stairs, so a crew member goes."];
  const air = nearestAirfield(p.lat, p.lon);
  const flies = world.dronesApproved && world.net.hub && bags(p.items) === 1 && !p.items.sanitary && !p.items.special && !Object.values(p.sell).some(Boolean) && air.km >= 8;
  return flies ? ["drone", "One light bag, flights approved, no airport within 8 km."] : ["robot", "The pickup robot goes."];
}

// handler(message, world, tools). tools.post sends, tools.later sends after some minutes.
export const HANDLERS = {
  dispatch(m, w, { post, job }) {
    const p = job(m);
    if (!p) return;                                                          // street cleaning has no pickup
    const [machine, why] = chooseMachine(p, w);
    p.machine = machine;
    p.status = "on the way";
    post("dispatch", "truck", "ROUTE", m.job, `Collect ${say(p.items)} in ${p.ward}. ${why}`);
  },
  truck(m, w, { post, later, job }) {
    const p = job(m);
    if (!p) return;
    if (m.type === "ROUTE") {
      const min = CONFIG.onDemand.travelMin;
      p.leftAt = w.now;
      p.eta = w.now + min;
      post("truck", "user", "NOTICE", m.job, `The truck has left the depot. It arrives at ${hhmm(p.eta)}.`);
      later(min - 5, "truck", "user", "NOTICE", m.job, "The truck is 5 minutes away. You do not have to come down.");
      later(min, "truck", "truck", "PARK", m.job, "Driving to the pin.");
    }
    if (m.type === "PARK") {
      p.status = "at the gate";
      p.arrivedAt = w.now;
      post("truck", "control", "ARRIVED", m.job, `At ${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}.`);
      post("truck", "user", "NOTICE", m.job, "The truck is at your gate.");
      later(2, "truck", p.machine === "crew" ? "human" : p.machine, p.machine === "crew" ? "REVIEW" : "COLLECT", m.job, p.machine === "crew" ? "Stairs: please collect by hand." : "Go to the bag and check it.");
    }
    if (m.type === "LOAD") {
      p.status = "collected";
      p.doneAt = w.now;
      post("truck", "wallet", "SETTLE", m.job, "Loaded into closed compartments.");
      const r = CONFIG.regions[p.region];
      const wet = p.final.wet || 0;
      const rest = bags(p.final) - wet;
      if (wet) later(50, "truck", "energy", "DELIVER", m.job, `${wet} wet bag(s) to compost.`, { plant: r.compost, bags: wet });
      if (rest) later(70, "truck", "energy", "DELIVER", m.job, `${rest} other bag(s) to sorting, then the energy plant.`, { plant: r.energy, bags: rest });
    }
    if (m.type === "LEAVE") { p.status = "left at the gate"; p.doneAt = w.now; }
  },
  robot: collect("robot"),
  drone: collect("drone"),
  // Events: the crew comes when the event ends, and a person counts what is there.
  event(m, w, { post, later }) {
    const e = w.events.find((x) => x.id === m.data.event);
    if (m.type === "START") { e.status = "running"; later(e.end - w.now, "event", "event", "END", null, `${e.name}: the event is over.`, { event: e.id }); }
    if (m.type === "END") { e.status = "waiting for the count"; post("event", "human", "COUNT", null, `${e.name} near ${e.ward} is over. Please clean up and count the bags.`, { event: e.id }); }
  },
  human(m, w, { job }) {
    const p = job(m);
    if (!p) return;
    p.status = "waiting for a person";
    p.review = { since: w.now, reasons: m.reasons || [m.text] };
  },
  wallet(m, w, { post, job }) {
    const p = job(m);
    const account = w.wallets[p.user];
    const pay = (amount, text) => { account.balance += amount; account.ledger.unshift({ at: w.now, amount, text, job: p.id }); };
    const fee = p.price + Math.max(0, bags(p.final) - Math.max(CONFIG.onDemand.includedBags, bags(p.items))) * (p.mode === "demand" ? CONFIG.onDemand.extraBag : 0);
    if (fee) pay(-fee, `Pickup by ${CONFIG.providers.find((x) => x.id === p.provider).name}`);
    let credit = 0;
    for (const [k, n] of Object.entries(p.sellFinal || {})) credit += n * CONFIG.sell[k].pay;
    if (credit) pay(credit, "Paper and bottles sold");
    p.paid = { fee, credit };
    post("wallet", "user", "NOTICE", m.job, `Collected.${fee ? ` Fee \u20b9${fee}.` : " This round is free."}${credit ? ` \u20b9${credit} was added to your wallet for your next pickup.` : ""}`);
  },
  energy(m, w, { post, job }) {
    const plant = CONFIG.plants.find((x) => x.id === m.data.plant);
    w.delivered[plant.id] = (w.delivered[plant.id] || 0) + m.data.bags;
    job(m).went = [...(job(m).went || []), plant.name];
    post("energy", "impact", "RECORD", m.job, `${plant.name} received ${m.data.bags} bag(s).`, { bags: m.data.bags });
  },
  impact(m, w) { w.keptFromYard += m.data.bags; },
  yard(m, w, { post }) {
    for (const y of yardReport(w)) for (const a of y.alerts) post("yard", "control", "ALERT", null, `${y.name}: ${a}`);
  },
  user(m, w, { job }) { job(m)?.notices.push({ at: w.now, text: m.text }); },
  control() {},
};

function collect(device) {
  return (m, w, { post, later, job }) => {
    const p = job(m);
    if (m.type === "COLLECT") {
      p.status = "being checked";
      const why = checkPicture(p);
      if (why.length) post(device, "human", "REVIEW", m.job, `${why[0]}${why.length > 1 ? `, and ${why.length - 1} more` : ""}.`, null, { reasons: why });
      else {
        p.final = { ...p.items };
        p.sellFinal = {};
        later(3, device, "truck", "LOAD", m.job, `Picture matches the booking: ${say(p.items)}.`);
      }
    }
    if (m.type === "DO_LOAD") later(3, device, "truck", "LOAD", m.job, `Loading ${say(p.final)}.`);
    if (m.type === "DO_LEAVE") post(device, "truck", "LEAVE", m.job, "Bag left where it was.");
  };
}

export function yardReport(w) {
  const lim = CONFIG.yardAlerts;
  return w.yards.map((y) => {
    const full = Math.round((y.height_m / y.limit_m) * 100);
    const alerts = [];
    if (y.temp_c >= lim.temp_c) alerts.push(`hot spot of ${Math.round(y.temp_c)} \u00b0C, fire risk. Send a crew and cover it with soil.`);
    if (y.methane_pct >= lim.methane_pct) alerts.push(`methane at ${y.methane_pct.toFixed(1)}%. Open the gas wells and keep flames away.`);
    if (full >= lim.height_share * 100) alerts.push(`${full}% of its safe height. Send new loads to another region.`);
    return { ...y, full, alerts };
  });
}

export const BUS = makeBus({
  handlers: HANDLERS, field: FIELD, desk: ["dispatch", "human", "control", "wallet", "user", "energy"], links: CONFIG.links, paths: PATHS,
  find: (w, id) => w.pickups.find((p) => p.id === id), kb: (m) => (m.type === "REVIEW" ? 0.4 : 0.2),
});
