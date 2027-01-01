// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The agent kit without any waste in it: water tankers for a dry neighbourhood.
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeBus } from "../shared/core/kit.js";

test("the kit runs another service, and a tanker with no signal keeps its message", () => {
  const bus = makeBus({
    field: ["tanker"], desk: ["office"], find: (w, id) => w.jobs[id],
    links: { tower: { label: "Mobile tower", ms: 60, kbps: 8000 }, satiot: { label: "Satellite", ms: 8000, kbps: 1.5, maxKb: 1 } }, paths: { tanker: ["tower", "satiot"] },
    handlers: {
      office(m, w, { job, post }) { if (m.type === "ASK") post("office", "tanker", "GO", m.job, "Drive to the tank."); if (m.type === "LOW") job(m).person = "must decide"; },
      tanker(m, w, { post, later }) { if (m.type === "GO") later(30, "tanker", "office", "LOW", m.job, "The tank is locked."); },
    },
  });
  const w = { now: 0, next: 1, queue: [], bus: [], net: { tower: true, satellite: false }, jobs: { T1: {} } };
  bus.send(w, "app", "office", "ASK", "T1", "2,000 litres");
  bus.deliver(w);
  w.net.tower = false;
  w.now = 30;
  bus.deliver(w);
  assert.equal(w.jobs.T1.person, undefined);
  w.net.satellite = true;
  w.now = 45;
  bus.deliver(w);
  assert.equal(w.jobs.T1.person, "must decide");
  assert.deepEqual([w.bus[0].late, w.bus[0].via], [true, ["satiot"]]);
});
