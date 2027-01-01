# References

Public sources for the problem OrbitBin addresses, the figures it uses and the methods it
builds on. Links were read on 1 January 2027; news reports can change. OrbitBin is not
affiliated with or endorsed by any source listed here.

## The problem in Bengaluru

| What | Source |
| --- | --- |
| 768 places with repeated dumping were listed in early 2026; 757 are cleaned daily, and dumping goes on | [NewsFirst Prime](https://newsfirstprime.com/bengaluru/768-garbage-blackspots-identified-bengaluru-races-against-time-to-clean-up-ahead-of-swachh-sarvekshan-2026-11165670) |
| An AI camera survey found about 1,000 hotspots on 150 km of roads (October 2026) | [News Karnataka](https://newskarnataka.com/bengaluru/ai-survey-identifies-1000-garbage-hotspots-in-bengaluru/17102026/) |
| 200 to 300 collection vehicles were missing every day, by a Lokayukta investigation | [Deccan Herald](https://www.deccanherald.com/amp/story/india/karnataka/bengaluru/why-bengalurus-garbage-crisis-is-getting-worse-nearly-300-vehicles-missing-daily-4034593) |
| Collection times often force people to dump, say residents and experts | [South First](https://thesouthfirst.com/karnataka/bengalurus-garbage-dumping-festival-exposes-deeper-flaws-in-citys-waste-management) |
| Workers on night shifts may sleep when the van comes | [Deccan Herald, editorial](https://www.deccanherald.com/amp/story/opinion%2Feditorial%2Fplaying-dirty-won-t-solve-trash-problem-3784131) |
| Wet and dry waste made and processed (the city figures in `shared/core/config.js`), August 2025 | [Deccan Herald](https://www.deccanherald.com/india/karnataka/bengaluru/poor-ranking-govt-strips-bswml-of-garbage-collection-3683325) |
| Garbage returned to the homes of repeat litterers | [Deccan Herald](https://www.deccanherald.com/india/karnataka/bengaluru/watch-kasa-surisuva-habba-authority-dumps-back-waste-on-the-doorstep-of-habitual-litterbugs-in-bengaluru-3780098) |

## Vehicles that dump

| What | Source |
| --- | --- |
| Sacks thrown from a car; the owner was traced by the number plate and fined ₹5,000 (December 2025) | [Asianet Newsable](https://newsable.asianetnews.com/amp/india/bengaluru-garbage-dumping-viral-video-owner-traced-fined-rs-5000-by-authorities-articleshow-39sgvbx) |
| 2,965 vehicles caught in seven days, after an order of the High Court | [Deccan Herald](https://www.deccanherald.com/amp/story/india%2Fkarnataka%2Fbengaluru%2F2965-vehicles-caught-dumping-701958.html) |

## Street dogs, health and events

| What | Source |
| --- | --- |
| In Bengaluru, the number of dogs rises with houses, bakeries and garbage piles | [Bhalla and others, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8551108) |
| How poor waste management and dog bites are connected | [The Hindu, via inkl](https://inkl.com/news/explained-how-are-straydog-bites-related-to-poor-waste-management) |
| Health effects of waste near homes: a review | [PMC8072713](https://pmc.ncbi.nlm.nih.gov/articles/PMC8072713/) |
| A South African study of illegal dumping and health | [PMC7302423](https://pmc.ncbi.nlm.nih.gov/articles/PMC7302423/) |
| City rules for events in public places: permission, deposit, waste removed within two hours | [Deccan Herald](https://www.deccanherald.com/india/karnataka/bengaluru/waste-disposal-plan-made-mandatory-2137886) |
| Large producers, community halls included, pay up to ₹12 per kilogram | [Deccan Herald](https://www.deccanherald.com/amp/story/india%2Fkarnataka%2Fbengaluru%2Fbengaluru-s-2-125-bulk-generators-to-pay-service-charge-for-waste-disposal-3288244) |

## What other cities did

| City | What helped | Source |
| --- | --- | --- |
| Indore | Door-to-door collection, wards planned as routes, staff following vans on screens, times that follow the people | [Scroll](https://scroll.in/article/939210/how-indore-became-indias-cleanest-city-and-how-others-can-follow), [The Quint](https://www.thequint.com/news/india/how-indore-set-an-example-by-becoming-the-cleanest-city-in-2019) |
| Mumbai | 49 of 231 dumping places removed, cameras at 73 (August 2026) | [Free Press Journal](https://www.freepressjournal.in/mumbai/mumbai-bmc-eliminates-49-garbage-vulnerable-points-installs-cctv-cameras-at-73-dumping-prone-locations), [Open](https://openthemagazine.com/india/why-bmcs-ai-cameras-wont-end-mumbais-garbage-dumping) |
| Visakhapatnam | 221 dumping places removed | [NDMC best practices](https://www.ndmc.gov.in/departments/Departments/Health/Best%20Practices/Best%20Practies%20-%20Solid%20Waste%20Management.pdf) |
| Sangareddy | Researchers watch dumping places with low-cost cameras | [Deccan Chronicle](https://www.deccanchronicle.com/amp/business/in-other-news/iiit-h-researchers-find-an-ai-solution-for-dirty-streets-2009473) |

The lesson OrbitBin takes from these: cameras alone do not solve dumping. Cities improved when
collection was regular and fitted people's day.

## Climate figures

| What | Source |
| --- | --- |
| Waste emissions method (default method) | [IPCC 2006 Guidelines, Volume 5: Waste](https://www.ipcc-nggip.iges.or.jp/public/2006gl/vol5.html) |
| Grid CO₂ factor 0.727 (CEA CO₂ Baseline Database, version 20; read from a copy at climatiq.io; a newer version exists and should replace it) | [CEA user guide](https://cea.nic.in/wp-content/uploads/2021/03/User_Guide_Version_20.0.pdf) |

## Methods and software

| What | Source |
| --- | --- |
| Path-integral quantum annealing for the travelling salesman problem (the idea behind the route planner) | [Martoňák, Santoro and Tosatti, 2004](https://arxiv.org/abs/cond-mat/0402330) |
| Quantum methods for waste-collection vehicle routing | [arXiv:2304.09629](https://arxiv.org/abs/2304.09629) |
| Open Agentic Web: specification, runtime, conformance checker | [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) |
| Neuro SAN and neuro-san-studio | [cognizant-ai-lab/neuro-san-studio](https://github.com/cognizant-ai-lab/neuro-san-studio) |
| Otari LLM router | [otari.ai](https://otari.ai) |
| NANDA Index | [nandaindex.org](https://nandaindex.org/) |
| Ward borders (KGIS through DataMeet, CC BY-SA 2.5 India) | [DataMeet](https://github.com/datameet/Municipal_Spatial_Data) |
| Map tiles and address search | [OpenStreetMap](https://www.openstreetmap.org/copyright), Nominatim, OSRM |
