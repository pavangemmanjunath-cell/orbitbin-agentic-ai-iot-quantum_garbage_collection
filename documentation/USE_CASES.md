# Use cases

What you can try in the demo. Each works with the buttons alone; the assistant needs your own
AI key.

| # | Who | Case | Where |
| --- | --- | --- | --- |
| 1 | A resident who leaves before the truck comes | Book a pickup from the gate with a picture of the bags; a robot compares the bags, a person decides when it is unsure | Book a pickup, Crew phone |
| 2 | A crew member | Review a pickup the robot doubts: load it, or leave it with a reason the resident sees | Crew phone |
| 3 | The control room | Watch the messages between agents; switch the mobile tower off and see the satellite take over | Control room |
| 4 | The control room | Compare route lengths of three planning methods for a practice round | Control room, or ask the assistant |
| 5 | The city and residents | See where bags are left on streets by hour, send a notice, and see residents book instead | Street spots |
| 6 | A family or organiser | Book the clean-up after a wedding or procession, billed by the counted bags | Book a pickup, or ask the assistant |
| 7 | An officer | Open a case for waste thrown from a vehicle; the plate stays hidden until a reason is logged | Street spots |
| 8 | Anyone | Watch seven animated cases, from a missed truck to a procession | Simulations |
| 9 | A visitor with an AI key | Ask the city's assistant about prices, regions, routes, street spots, yards or the private hauler; it asks the partner sites after your consent | Any site's home page |
| 10 | Another agent website | Call OrbitBin's networks by URL, such as `https://orbitbin-energy.vercel.app/yards_and_energy` | Agent manifests |
| 11 | Another program | Read providers, region waste, yards and street spots over MCP | `POST /mcp` on the server version |

## Questions to ask the assistant

- "What would one green bag today at 18:30 cost? Only check the price."
- "Plan a practice round for 40 homes in the north region and compare the kilometres."
- "Across the whole city, which street spots have the most bags left, and at what hour?"
- "How full is the North Yard, and is any yard at risk of fire?"
- "Does the private company GreenLane collect in the east region, and what do five bags cost?"
- "Report a pile of 3 bags at 12.9716, 77.5946." (You confirm before anything happens.)

## Reuse in another city or service

Replace `shared/core/wards.js` and `shared/core/config.js`, change the map box in
`frontend/src/maps.js`, then run `npm run build` and `npm test`. The Agent Kit
(`shared/core/kit.js`) can run other services, such as water tankers
(`tests/kit.test.mjs`).
