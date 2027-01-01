// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// The assistant's words on this site, and what the confirmation dialog shows.
import { checkEventRequest, checkReport, checkRequest, findCancel, money, words } from "./js/requests.js";

export const GREETING = "Hello. I can book or cancel a pickup, tell you what the machines did, or explain where your region's waste goes.";
export const DIALOGS = {
  book_pickup: { title: "Book this pickup?", sentence: "We will book the pickup below for your demo account.", confirm: "Book the pickup", decline: "Don't book" },
  book_event: { title: "Book this clean-up?", sentence: "A crew comes when your event ends. You pay for the bags that a person counts.", confirm: "Book the clean-up", decline: "Don't book" },
  report_pile: { title: "Report these bags?", sentence: "The control room gets the place and the number of bags. Your name is not sent.", confirm: "Send the report", decline: "Don't send" },
  cancel_pickup: { title: "Cancel this pickup?", sentence: "The truck will not come. You can book again later.", confirm: "Cancel the pickup", decline: "Keep it" },
};
export function reviewDetails(action, args) {
  if (action === "book_pickup") {
    const c = checkRequest(args);
    if (!c.ok) return { refusal: c.reason };
    return { When: c.when, Where: `${c.ward} (${c.lat.toFixed(4)}, ${c.lon.toFixed(4)})`, Bags: words(c), Provider: c.providerName, Fee: c.price ? `${money(c.price)}, from your wallet after the pickup` : "Free", "You can earn": c.credit ? `up to ${money(c.credit)}` : "nothing to sell", Picture: "none yet, so a person checks at the gate" };
  }
  if (action === "book_event") {
    const c = checkEventRequest(args);
    return c.ok ? { Event: c.name, When: c.when, Where: c.ward, Guests: c.guests, Provider: c.providerName, Estimate: `${money(c.quote)}, the bill follows the count` } : { refusal: c.reason };
  }
  if (action === "report_pile") {
    const c = checkReport(args);
    return c.ok ? { Where: `${c.ward} (${c.point.lat.toFixed(4)}, ${c.point.lon.toFixed(4)})`, Bags: args.bags } : { refusal: c.reason };
  }
  if (action === "cancel_pickup") {
    const c = findCancel(args.id);
    return c.ok ? { Pickup: c.id, When: c.when, Where: c.ward } : { refusal: c.reason };
  }
  return {};
}
// One question for each agent, for "Check every agent" in the key panel. Read-only questions.
export const CHECKS = [
  { agent: "front_desk", ask: "What can you do for me here, in two sentences?" },
  { agent: "booking_agent", ask: "Collect one green bag today at 18:30. What would that cost? Only check the price, do not book." },
  { agent: "field_agent", ask: "Plan a practice round for 40 homes in the north region and compare the kilometres of the three route methods." },
  { agent: "region_agent", ask: "How much waste does the east region make, and where does it go?" },
  { agent: "street_agent", ask: "Across the whole city, which street spots have the most bags left, and at what hour?" },
  { agent: "energy_desk", ask: "How full is the North Yard, and is any yard at risk of fire?" },
  { agent: "greenlane_desk", ask: "Does the private company GreenLane collect in the east region, and what do five bags cost?" },
];
