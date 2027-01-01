# What is new here, and what is not

A careful statement of OrbitBin's contribution. It is a hackathon demonstration, not a
peer-reviewed study.

## What OrbitBin builds on (not new)

- The Open Agentic Web specification, runtime and build tools (Cognizant AI Lab), used
  unchanged.
- Neuro SAN's HOCON network format, AAOSA hand-over and `sly_data`.
- Path-integral annealing for routing (Martoňák, Santoro and Tosatti, 2004).
- Door-to-door collection, camera monitoring of dumping spots and notices, all in use in
  Indian cities ([REFERENCES.md](REFERENCES.md)).
- PBKDF2 and AES-GCM through the browser's Web Crypto API.

## What OrbitBin combines or adds

1. **Three cooperating agent websites for one civic service.** A city site, a yards-and-energy
   site and a private hauler site, each with its own network, manifest and bridge, on separate
   origins. The city's front desk calls the partners by URL, with a consent card, and each
   partner answers from its own public data on its own origin. The author is not aware of
   another published example of a municipal service split this way; this has not been
   systematically checked.
2. **Rules first, models second.** Machine agents run without any model; talking agents can
   only call the same checked actions as the buttons; irreversible actions need a person. The
   same networks run with or without the Python server.
3. **Fallback links to a person.** Messages from trucks, robots and drones try the mobile
   network, then satellite links, and wait on the machine when none works, so a person stays
   in the loop. (Simulated.)
4. **An encrypted bring-your-own-key panel** for the challenge runtime: origin-bound AES-GCM,
   unlocked per tab, with a "check every agent" button that tests the visitor's key against
   every agent of the site.
5. **Repeatable multi-site tests without a key:** three sites on three local origins with the
   production headers, a stand-in OpenAI-compatible provider, and Chrome driven through every
   agent and cross-site call.
6. **Two engines with a parity test** (JavaScript and Python, 2,800 random steps).

## What is not claimed

- No quantum speed-up, and no quantum hardware.
- No measured effect on dumping, health or emissions. The impact figures are estimates from
  default factors and a guessed response rate.
- No statistical evaluation of the agents' accuracy.
