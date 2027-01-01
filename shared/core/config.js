// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Every price, limit and assumption in one place. Amounts are demo values in rupees.
export const CONFIG = {
  name: "OrbitBin",
  tagline: "On-demand household garbage collection with satellite communication",
  streams: {
    wet: { label: "Wet", hint: "Food and flowers", bag: "green", color: "#1f9d55" },
    dry: { label: "Dry", hint: "Paper, plastic, metal", bag: "blue", color: "#2563eb" },
    sanitary: { label: "Sanitary", hint: "Diapers and pads, wrapped", bag: "red", color: "#dc2626" },
    special: { label: "Special care", hint: "Batteries, bulbs, medicine", bag: "yellow", color: "#d99a00" },
  },
  // Counted from the picture by a person. There is no scale.
  sell: {
    newspaper: { label: "Newspaper bundle", hint: "Tied, about 1 kg", pay: 12 },
    bottles: { label: "Bag of plastic bottles", hint: "Empty and dry", pay: 8 },
  },
  rounds: [6 * 60, 13 * 60, 20 * 60],     // free rounds, three times a day
  onDemand: { from: 5 * 60, to: 23 * 60, travelMin: 20, includedBags: 3, extraBag: 8 },
  startBalance: 100,
  providers: [
    { id: "city", name: "City Collection Service", kind: "government", approved: true, price: 35, regions: ["central", "north", "east", "south", "west"] },
    { id: "greenlane", name: "GreenLane Haul", kind: "private", approved: true, price: 45, regions: ["central", "east", "south"] },
    { id: "cleancart", name: "CleanCart Partners", kind: "private", approved: true, price: 42, regions: ["north", "west"] },
  ],
  regions: {
    central: { label: "Central", depot: [12.9744, 77.5881], yard: "Y1", energy: "E1", compost: "C2" },
    north: { label: "North", depot: [13.0470, 77.5864], yard: "Y1", energy: "E1", compost: "C1" },
    east: { label: "East", depot: [12.9802, 77.6811], yard: "Y2", energy: "E2", compost: "C1" },
    south: { label: "South", depot: [12.9039, 77.5945], yard: "Y3", energy: "E2", compost: "C2" },
    west: { label: "West", depot: [12.9800, 77.5277], yard: "Y3", energy: "E1", compost: "C2" },
  },
  // Made-up sites. The energy plants copy the published size of the plant at Bidadi: 600 tonnes a day, 11.5 MW.
  yards: [
    { id: "Y1", name: "North Yard", area_ha: 12, height_m: 31, limit_m: 36, temp_c: 41, methane_pct: 0.5, lat: 13.13, lon: 77.66 },
    { id: "Y2", name: "East Yard", area_ha: 9, height_m: 18, limit_m: 30, temp_c: 38, methane_pct: 0.3, lat: 12.99, lon: 77.79 },
    { id: "Y3", name: "South Yard", area_ha: 10, height_m: 24, limit_m: 32, temp_c: 58, methane_pct: 1.2, lat: 12.83, lon: 77.53 },
  ],
  plants: [
    { id: "E1", name: "West Energy Plant", kind: "energy", tpd: 600, lat: 12.9, lon: 77.37 },
    { id: "E2", name: "South Energy Plant", kind: "energy", tpd: 600, planned: true, lat: 12.8, lon: 77.7 },
    { id: "C1", name: "North Compost Works", kind: "compost", tpd: 1600, lat: 13.15, lon: 77.58 },
    { id: "C2", name: "South Compost Works", kind: "compost", tpd: 1600, lat: 12.85, lon: 77.6 },
  ],
  yardAlerts: { temp_c: 55, methane_pct: 1, height_share: 0.85 },
  airfields: [["HAL Airport", 12.95, 77.6682], ["Kempegowda International", 13.1986, 77.7066], ["Yelahanka Air Force Station", 13.1358, 77.6056], ["Jakkur Aerodrome", 13.0769, 77.5969]],
  links: {
    hub: { label: "Truck Wi-Fi", ms: 10, kbps: 40000 },
    phone: { label: "Crew phone", ms: 20, kbps: 2000 },                       // the picker's phone passes messages on
    tower: { label: "Mobile tower", ms: 60, kbps: 8000 },
    satbroad: { label: "Satellite broadband", ms: 80, kbps: 20000 },
    satiot: { label: "Satellite IoT", ms: 8000, kbps: 1.5, maxKb: 1 },
  },
  // Made-up street spots where people leave bags. "bags" is how many in a day.
  spots: [
    { id: "S1", ward: "Sampangiram Nagar", region: "central", lat: 12.9756, lon: 77.5969, bags: 7, habit: "early" },
    { id: "S2", ward: "Vishveshwara Puram", region: "central", lat: 12.9502, lon: 77.5801, bags: 5, habit: "late" },
    { id: "S3", ward: "Kodigehalli", region: "north", lat: 13.0559, lon: 77.5743, bags: 8, habit: "both" },
    { id: "S4", ward: "Kaval Bairasandra", region: "north", lat: 13.0216, lon: 77.6044, bags: 4, habit: "early" },
    { id: "S5", ward: "A Narayanapura", region: "east", lat: 12.9937, lon: 77.6707, bags: 6, habit: "late" },
    { id: "S6", ward: "Lal Bahadur Nagar", region: "east", lat: 12.9997, lon: 77.6498, bags: 9, habit: "both" },
    { id: "S7", ward: "Agara", region: "south", lat: 12.9135, lon: 77.6443, bags: 8, habit: "early" },
    { id: "S8", ward: "Subramanyapura", region: "south", lat: 12.8972, lon: 77.5343, bags: 5, habit: "late" },
    { id: "S9", ward: "Bommanahalli", region: "south", lat: 12.9024, lon: 77.6222, bags: 6, habit: "both" },
    { id: "S10", ward: "Lakshmi Devi Nagar", region: "west", lat: 13.0147, lon: 77.5254, bags: 7, habit: "early" },
    { id: "S11", ward: "Vijayanagar", region: "west", lat: 12.9724, lon: 77.5483, bags: 4, habit: "late" }
  ],
  street: {
    alertAt: 4, noticeDays: 3, noticeKm: 3, act: 0.5,                        // act: share of people who book after a notice. An assumption.
    dogHour: 2, dogShare: 0.4,                                               // at 02:00, this share of the bags is torn open
    fine: 5000, appealDays: 30,                                              // demo values
    // Made-up vehicles and plates. "KA 00" is not a real number series.
    vehicles: [
      { spot: "S8", kind: "white goods van", plate: "KA 00 DM 1001", from: "west", bags: 6, hour: 23 },
      { spot: "S5", kind: "small truck", plate: "KA 00 DM 2002", from: "north", bags: 9, hour: 1 },
      { spot: "S8", kind: "white goods van", plate: "KA 00 DM 1001", from: "west", bags: 5, hour: 23 },
    ],
    habit: {                                                                 // share of the day's bags in each hour
      early: { 4: 0.1, 5: 0.25, 6: 0.25, 7: 0.15, 21: 0.1, 22: 0.15 },
      late: { 6: 0.1, 20: 0.1, 21: 0.25, 22: 0.3, 23: 0.25 },
      both: { 5: 0.2, 6: 0.2, 7: 0.1, 20: 0.1, 21: 0.2, 22: 0.2 },
    },
  },
  // Quantum-inspired planner: copies of the plan, the pull between them, changes for each stop.
  planner: { copies: 4, pull: 3, movesPerStop: 1500, room: 25, seed: 7 },
  // Events pay for what a person counts. Shares are bags for each 100 guests. Demo values.
  events: {
    base: 500, bin: 40, street: 60, flowers: 20,
    kinds: {
      procession: { label: "Wedding procession", hint: "Flowers and paper on the road", bins: 2, street: 5, flowers: 4 },
      wedding: { label: "Wedding hall", hint: "Food, plates and flowers", bins: 8, street: 1, flowers: 3 },
      ground: { label: "Open ground event", hint: "Concert, fair or meeting", bins: 7, street: 4, flowers: 0 },
    },
  },
  // Published daily figures, Deccan Herald, 16 August 2025 (tonnes a day).
  city: { wet: 3025, wetProcessed: 2180, dry: 1925, dryProcessed: 1200, energyTpd: 600 },
  // Climate factors. IPCC 2006 default method; IPCC 2006 Guidelines, Volume 5 (Waste).
  climate: {
    gwpCh4: 28, gwpN2o: 265, mcf: 0.8, docWet: 0.15, docPaper: 0.4, paperShare: 0.3, plasticShare: 0.35,
    plasticCarbon: 0.75, compostCh4: 0.004, compostN2o: 0.00024, mwhPerTonne: 0.46, gridTco2PerMwh: 0.727, homeKwhPerDay: 11,
  },
};
