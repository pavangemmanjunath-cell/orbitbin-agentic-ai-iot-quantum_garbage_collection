// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// What the assistant can do on this page. Each action uses the same store and rules as the apps.
import { CONFIG } from "./js/core/config.js";
import { AGENTS, clock, when } from "./js/core/engine.js";
import { regionFacts, serviceFacts } from "./js/facts.js";
import { random, compare } from "./js/core/quantum.js";
import { checkEventRequest, checkReport, checkRequest, findCancel, money, toEvent, toRequest, words } from "./js/requests.js";
import { store } from "./js/ui/store.js";

const none = { type: "object", properties: {}, additionalProperties: false };
const count = (description, maximum = 6) => ({ type: "integer", minimum: 0, maximum, description });
const PICKUP = {
  type: "object", additionalProperties: false, required: ["mode"],
  properties: {
    mode: { type: "string", enum: ["free_round", "on_demand"], description: "free_round unless the visitor wants to pay for another time." },
    place: { type: "string", maxLength: 300, description: "Latitude and longitude, or a map link, from the visitor. Leave out to use the home point of the account." },
    day: { type: "string", enum: ["today", "tomorrow"], description: "Only if the visitor said it." },
    time: { type: "string", maxLength: 5, description: "HH:MM, 24 hours. Leave out for the next possible time." },
    provider: { type: "string", enum: CONFIG.providers.map((p) => p.id), description: "For on_demand only." },
    wet: count("Green bags."), dry: count("Blue bags."), sanitary: count("Red bags."), special: count("Yellow bags."),
    newspaper_bundles: count("Newspaper bundles to sell.", 20), bottle_bags: count("Bags of plastic bottles to sell.", 20),
    stairs: { type: "boolean", description: "True when the bags are upstairs with no lift." },
  },
};
const EVENT = {
  type: "object", additionalProperties: false, required: ["kind", "guests", "days_from_now", "starts", "ends"],
  properties: {
    kind: { type: "string", enum: Object.keys(CONFIG.events.kinds), description: "procession, wedding (hall) or ground (open-ground event)." },
    guests: { type: "integer", minimum: 10, maximum: 20000, description: "Number of guests, from the visitor." },
    days_from_now: { type: "integer", minimum: 0, maximum: 30, description: "0 is today in the demo." },
    starts: { type: "string", maxLength: 5, description: "HH:MM" }, ends: { type: "string", maxLength: 5, description: "HH:MM" },
    place: { type: "string", maxLength: 300, description: "Latitude and longitude, or a map link. Leave out for the home point." },
    name: { type: "string", maxLength: 60, description: "Name of the event, if the visitor gave one." },
    provider: { type: "string", enum: CONFIG.providers.map((p) => p.id), description: "Only if the visitor asks for a company." },
  },
};
const eventBrief = (c) => ({ ok: true, when: c.when, ward: c.ward, guests: c.guests, provider: c.providerName, estimatedBags: c.estimate, estimatedBill: money(c.quote), rule: "The bill follows the bags that a person counts after the event." });
const brief = (p) => ({ id: p.id, status: p.status, when: when(p.at), ward: p.ward, bags: words(p), provider: p.provider, fee: p.price ? money(p.price) : "free", hasPicture: Boolean(p.photo), messages: p.notices.map((n) => `${clock(n.at)} ${n.text}`) });

function account() {
  const v = store.view;
  if (v.who?.role !== "resident") return { signedIn: false, hint: "The visitor signs in as a resident in the booking app." };
  return { signedIn: true, name: v.who.name, now: when(v.now), wallet: money(v.wallet.balance), home: v.home ? `${v.home.lat}, ${v.home.lon}` : "not set", nextFreeRounds: v.times.map(when), pickups: v.pickups.slice(0, 8).map(brief), events: v.events.slice(0, 5).map((e) => ({ id: e.id, name: e.name, when: when(e.start), status: e.status, estimate: money(e.quote), bill: e.bill == null ? null : money(e.bill) })) };
}
function trace({ id }) {
  const v = store.view;
  const p = id ? v.pickups.find((x) => x.id === id) : v.pickups[0];
  if (!p) return { ok: false, reason: id ? "There is no such pickup in this account." : "There is no pickup yet." };
  return {
    ...brief(p), machine: p.machine ? (AGENTS[p.machine] || "Crew on foot") : "not chosen yet",
    inThePicture: p.photo ? p.photo.found : null, waitingFor: p.review && !p.review.by ? p.review.reasons : null, personDecided: p.review?.by ? `${p.review.by}: ${p.review.choice}` : null, wentTo: p.went || null,
    linksNow: v.net, messagesWaitingForALink: v.held,
    steps: v.bus.filter((m) => m.job === p.id).slice(0, 16).reverse().map((m) => `${clock(m.at)} ${AGENTS[m.from]} to ${AGENTS[m.to]}: ${m.text}${m.via.length ? ` [${m.via.map((x) => CONFIG.links[x].label).join(", ")}]` : ""}`),
  };
}
export const spotFacts = (v, region) => ({
  notice: "Demo spots. A street camera counts bags only, never faces or number plates.",
  spots: v.spots.filter((s) => !region || s.region === region).map((s) => ({ id: s.id, near: s.ward, region: CONFIG.regions[s.region].label, bagsOnTheStreet: s.left, tornByDogs: s.torn, handedOverAfterNotice: s.handed, busiestHour: s.peak, noticeActive: s.noticeOn })).sort((a, b) => b.bagsOnTheStreet - a.bagsOnTheStreet),
  page: new URL("street.html", document.baseURI).href,
});

export function registerActions(actions) {
  const add = (name, effect, description, inputSchema, execute) => actions.register({ name, effect, description, inputSchema, execute });
  add("get_service", "read", "Read how the service works: bag colours, free rounds, on-demand prices, providers and their approval, what we buy, what we cannot do, and links to the apps.", none, () => serviceFacts(store.view, document.baseURI));
  add("get_account", "read", "Read the signed-in resident's wallet, home point, next free rounds, the time in the demo, and pickups with their ids. Call it again in each turn that needs it.", none, account);
  add("check_pickup", "read", "Check one pickup and its price without booking it. Use it when the visitor asks for a price or whether a time works.", PICKUP, (a) => { const c = checkRequest(a); return c.ok ? { ok: true, when: c.when, ward: c.ward, bags: words(c), provider: c.providerName, fee: c.price ? money(c.price) : "free", canEarn: money(c.credit) } : c; });
  add("book_pickup", "irreversible", "Book one pickup for the signed-in resident. Call it only when the visitor asks to book and has said which bags. The browser shows the details and asks. Afterwards tell them to add a picture in the booking app, or a person checks at the gate.", PICKUP, async (a) => {
    const c = checkRequest(a);
    if (!c.ok) return c;
    const r = await store.act("book", toRequest(a));
    return r.ok ? { ok: true, id: r.id, when: r.when, ward: r.ward, fee: r.price ? money(r.price) : "free", addPictureAt: new URL("resident.html", document.baseURI).href } : r;
  });
  add("cancel_pickup", "irreversible", "Cancel one booked pickup. Take the id from website_get_account in the same turn. The browser asks the visitor.", { type: "object", additionalProperties: false, required: ["id"], properties: { id: { type: "string", maxLength: 12, description: "Pickup id, such as P4." } } }, async ({ id }) => { const c = findCancel(id); return c.ok ? store.act("cancel", { id }) : c; });
  add("trace_pickup", "read", "Read what the truck, robot, drone, satellite, tower and the person did for one pickup, step by step, and why it waits. Without an id it reads the latest pickup.", { type: "object", additionalProperties: false, properties: { id: { type: "string", maxLength: 12, description: "Pickup id. Leave out for the latest." } } }, trace);
  add("skip_ahead", "write", "Move the demo clock to the next event, so the visitor can see what happens next. Call it only when they ask to continue, skip or run the demo. Returns the latest pickup.", none, async () => {
    if (store.view.realClock) return { ok: false, reason: "This server runs on real time." };
    if (!store.view.next) return { ok: false, reason: "Nothing else is planned. If a pickup waits for a person, open the crew phone and decide.", crewPhone: new URL("crew.html", document.baseURI).href };
    await store.act("tick", { minutes: store.view.next });
    return { ok: true, now: when(store.view.now), latest: store.view.pickups[0] ? trace({}) : null };
  });
  add("check_event", "read", "Estimate bags and price for cleaning up after a wedding, a procession or an open-ground event, without booking.", EVENT, (a) => { const c = checkEventRequest(a); return c.ok ? eventBrief(c) : c; });
  add("book_event", "irreversible", "Book the clean-up after an event for the signed-in resident. Call it only when the visitor asks to book and gave the kind, guests, day and times.", EVENT, async (a) => { const c = checkEventRequest(a); if (!c.ok) return c; const r = await store.act("bookEvent", toEvent(a)); return r.ok ? { ...eventBrief(r), id: r.id } : r; });
  add("compare_routes", "read", "Plan a practice round for a number of made-up households in one region with three methods: nearest stop, ordinary annealing, and the quantum-inspired planner. Returns kilometres for each. Use it for questions about the route planner.", { type: "object", additionalProperties: false, required: ["region", "households"], properties: { region: { type: "string", enum: Object.keys(CONFIG.regions), description: "Region of the city." }, households: { type: "integer", minimum: 5, maximum: 60, description: "How many stops." } } }, ({ region, households: n }) => {
    const o = CONFIG.planner;
    const rnd = random(n * 31);
    const [la, lo] = CONFIG.regions[region].depot;
    const r = compare([[la, lo], ...Array.from({ length: n }, () => [la + (rnd() - 0.5) * 0.08, lo + (rnd() - 0.5) * 0.08])], { trucks: Math.ceil(n / o.room), room: o.room, replicas: o.copies, coupling: o.pull, moves: o.movesPerStop * n * o.copies, seed: o.seed });
    return { region: CONFIG.regions[region].label, households: n, trucks: Math.ceil(n / o.room), km: { nearestStop: Math.round(r.nearest * 10) / 10, ordinaryAnnealing: Math.round(r.annealing * 10) / 10, quantumInspired: Math.round(r.quantum * 10) / 10 }, note: "Quantum-inspired means the method copies an idea from physics. It runs on this ordinary device, not on a quantum computer. It does more work than ordinary annealing.", fullPlanner: new URL("control.html", document.baseURI).href };
  });
  add("get_street_spots", "read", "Read where bags are left on the street, how many, the busiest hour, and where residents were told about pickup times. Only the control desk sends notices, on the page in the result.", { type: "object", additionalProperties: false, properties: { region: { type: "string", enum: Object.keys(CONFIG.regions), description: "Leave out for the whole city." } } }, ({ region }) => spotFacts(store.view, region));
  add("report_pile", "irreversible", "Report bags lying on the street to the control room. Needs an exact point and the number of bags from the visitor. Never ask who left them.", { type: "object", additionalProperties: false, required: ["place", "bags"], properties: { place: { type: "string", maxLength: 300, description: "Latitude and longitude, or a map link." }, bags: { type: "integer", minimum: 1, maximum: 50, description: "How many bags." } } }, async (a) => { const c = checkReport(a); return c.ok ? store.act("report", { ...c.point, bags: a.bags }) : c; });
  add("get_region", "read", "Read one region's waste: tonnes a day, how much is processed, how much goes to a yard, and which yard, compost works, energy plant and providers serve it.", { type: "object", additionalProperties: false, required: ["region"], properties: { region: { type: "string", enum: Object.keys(CONFIG.regions), description: "Region of the city." } } }, ({ region }) => regionFacts(store.view, region));
}
