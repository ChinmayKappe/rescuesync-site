# RescueSync

**A smart emergency coordination platform that ranks incidents, recommends which rescue team to send where, and updates every minute as the situation changes.**

![Node.js](https://img.shields.io/badge/Node.js-22.5%2B-339933?logo=node.js&logoColor=white)
![Dependencies](https://img.shields.io/badge/npm%20dependencies-0-brightgreen)
![SQLite](https://img.shields.io/badge/database-SQLite-003B57?logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8)

EDI project, CS-C Group 10, Vishwakarma Institute of Technology, Pune.

**Live demo:** https://rescuesync-site.vercel.app (runs in the browser, no sign-in). Mirror: https://claude.ai/artifact/NvXgaVLTgi16nScLh6ksNK

## Contents

- [Problem statement](#problem-statement)
- [What it does](#what-it-does)
- [Features](#features)
- [Tech stack](#tech-stack)
- [About this repository](#about-this-repository)
- [Run it locally](#run-it-locally)
- [Deploy](#deploy)
- [Project structure](#project-structure)
- [License and data](#license-and-data)

## Problem statement

It's 2 AM and a hotel catches fire. Guests are trapped on upper floors and rescue teams have arrived, but nobody has a clear picture of **where help should go first**.

The same is true of earthquakes, floods, building collapses and major accidents. Coordinators deal with:

- **Scattered information**: calls, social media posts, field radios and alarms all report the same event differently, often more than once.
- **A situation that keeps changing**: fires spread, water rises, aftershocks hit.
- **Limited resources**: few teams, few boats or ladders, few hospital beds.

## What it does

RescueSync connects **emergency reports**, **affected locations**, **rescue teams** and **available resources** on one live board:

```
 Reports come in          RescueSync                        Control room
 ───────────────          ──────────                        ────────────
 SMS / WhatsApp  ─┐     1. read the message (7 languages)
 Voice calls     ─┤     2. merge duplicates into one incident    "Send Engine 2 to
 Field teams     ─┼──►  3. score each incident 0–100        ──►   Nagar Road, 5 min"
 Alarms, alerts  ─┤     4. match free teams by road time          [Approve]
 Social media    ─┘     5. recalculate every minute
```

The coordinator stays in control: approve one dispatch, approve all, or turn on auto-dispatch. An incident is closed only when four checks agree: team on scene, crew says job done, hospital confirms patients, and the reporter confirms they are safe.

## Features

### Coordination
- **Duplicate merging**: reports of the same event become one incident, with a count of sources.
- **Explainable priority score (0–100)** from hazard, people at risk, injured, worsening, waiting time and coverage, with a breakdown for every incident.
- **Needs per incident** (fire, rescue, medical, boat) and what is already covered.
- **Travel-aware recommendations**: the most valuable trip first (urgency ÷ drive time), with a 10-minute spread forecast; teams on the way can be redirected to something far more urgent.
- **Live updates** to every open screen; the plan is recalculated every minute.

### Maps and movement
- **Nine real cities**: Pune, Mumbai, Delhi, Bengaluru, Chennai, Kolkata, Hyderabad, Kathmandu and Istanbul, with real roads, buildings, rivers, stations and hospitals (Overture Maps / OpenStreetMap).
- **Road routing** (Dijkstra) around closed roads and flooded bridges; teams drive along the streets.
- **How a flood or fire could spread**, from the map's real ground heights (NASA SRTM) and every building outline Overture Maps has: the water now and in 10 minutes, the roads under 30 cm of water (close them to vehicles in one click; boats still go), and the buildings a fire nobody is fighting could reach in 10 and 30 minutes. Texts that say how deep the water is ("knee deep", "कमर तक पानी") set the depth. A guide with stated assumptions, not a forecast.
- **Traffic**: evening rush profile, jams reported by the control room, optional live speeds (TomTom).
- **GPS tracking** from the responder screen on a phone.
- **3D walk-throughs** of a hotel fire, an earthquake and a flood (three.js), in a city where no two blocks look alike: glass towers, housing societies with water tanks, old market rows with arched windows, offices, bungalows, sheds, temples and parks, with hills around the city, fire, smoke, spray, dust and rain, and a closing camera tour that revisits every incident and the hospital.

### Reports from the public
- **Real SMS** through an ordinary Android phone used as a gateway, or any Twilio-style SMS gateway; **WhatsApp** and **voice calls** (IVR with speech to text).
- **Text-message reader** in English, Hinglish, Hindi, Marathi, Gujarati, Tamil, Bengali and Telugu: type of emergency, place, head counts, floor, children or elderly, worsening. It asks for what is missing and replies in the sender's language. Place names are also matched by sound across scripts (Telugu ముకరంజాహి is Mukharam Jahi Road); on a held-out set of 24 new Tamil and Telugu messages the street was right in 21, up from 17 with the earlier rules.
- **Official alerts**: live USGS earthquakes, UN/EU GDACS alerts, Open-Meteo rain warnings, and CAP 1.1/1.2 alerts in and out.

### People and roles
- **Call-handler chat** on the public Report page, written like a 112 / 999 / 911 call taker: it answers the question first (how long, what do I do, are you a person), gives numbered first-aid steps for what is happening (CPR, bleeding, burns, choking, fire, flood, earthquake, gas and more), asks one question at a time, and never sends the same reply twice. "We are safe" gets a closing message that fits the emergency; "we still need help" reopens the case, sends a team back and gives the steps for the new problem.
- **Live alerts: official government warnings.** `api/alerts.js` reads SACHET, the National Disaster Management Authority's Common Alerting Protocol (CAP 1.2) system, and shows the warnings issued for Pune, Pimpri-Chinchwad, Mumbai or the whole of Maharashtra by the State Disaster Management Authority, IMD, the Forest Survey of India and others: event, severity, districts, the warning in English and Marathi, what to do, and when it ends, with a link to the official CAP file. Active warnings also appear in the control room's watch banner when a Pune or Mumbai scenario runs. Earlier warnings from the past 10 days are listed under them.
- **Live alerts: emergency news for Pune, Pimpri-Chinchwad and Mumbai.** `api/news.js` reads Google News for the past 14 days and keeps a headline only if an established outlet published it, it names a real hazard (fire, collapse, flood, accident, gas blast, drowning, tree fall) and a place inside the three cities, and it is not a plan, drill, follow-up, crime, sport or politics story. Reports of the same emergency from several outlets are merged. A map (Leaflet and OpenStreetMap) shows a numbered pin for each report at the area its headline names, such as Kothrud or Khar West, matching the numbers in the list; reports that name no area get no pin. Each pin's popup names the nearest real fire station, hospital and police station with a route link, and a switch shows all of them on the map: 1,128 places in Pune, Pimpri-Chinchwad and Mumbai taken from open map data (OpenStreetMap and Overture Maps). Each item links to the article; nothing is made up, and if the news can't be loaded the page says so. Below it, the three-day rain watch for Pune and Mumbai.
- **Optional AI replies**: the Report chat can have each reply rewritten by a language model with the same facts (teams, arrival times, roads). Free option: deploy `tools/rescuesync-ai-worker.js` on Cloudflare Workers AI (no API key, free daily allowance). Paid option: add an `ANTHROPIC_API_KEY` on Vercel and `api/chat.js` uses Claude. Without either, or if the call fails, the built-in call handler answers, so the site always works.
- **Optional AI reader (in testing)**: when the rules cannot find the place or the kind of emergency in a text, the same worker (or Claude) can read it and pick the type and a place from the map's own list of names. The report is marked as read by AI for the control room to confirm, and the sender is asked to correct it if it is wrong. Not yet measured with a real model.
- **Demo accounts** (switch from the header, no password): each one sees only the pages for its job.
  - **Public user**: a simple home page (report button, emergency numbers, what to do while you wait), report an emergency like a text message, mark the spot on the map, chat with the control room and follow the help on the map; the mock drill and live alerts. No control-room pages.
  - **Control room**: everything: command centre, texts, incidents, teams, scenarios, race and downloads.
  - **Ambulance service** and **Fire & rescue service**: only their dashboard, live alerts and about. The dashboard has with notifications of new emergencies that need their kind of team, the jobs ranked most urgent first with the best team, its road route (roads, km, drive minutes) and a Deploy button, their own teams with where each one is and what it is doing (mark arrived, job done), and the work waiting for a free team.
  - Open `/?as=ambulance` (or `public`, `control`, `rescue`) to start in an account.
- **Responder screen** for field teams: route, arrived, job done, numbers from the scene.
- **Hospital desk**: free beds, and confirming patients received.
- **Accounts and roles**: coordinator, responder, hospital, viewer.

### Practice and evaluation
- **Practice drill** anyone can follow, in Pune or Mumbai: pick the city on the map of India, the map flies into a detailed street map (neighbourhoods, fire and police stations, railway stations, landmarks), tap a spot, choose what happens, and watch seven explained steps. The chat reads like a real conversation with the control room, with safety advice for each kind of emergency, and the **drill report** (HTML, printable) gives the timeline, every team's route and drive time, how long each stage took and the whole conversation.
- **Mock drill kit** for a real drill with phones, and a **user study kit** (consent, balanced trials, System Usability Scale).
- **Race page**: RescueSync against first-come-first-served, nearest-first, the next version in testing and other methods on the same disaster.
- **Experiment**: six methods on 200 random scenarios and on real city roads, with 95% confidence intervals and significance tests.
- **Next version in testing**: a dispatch rule that counts only the people each kind of team can help. On 400 held-out simulated disasters it cut total waiting by 1.3–1.4% (p < 0.01) with no significant change in time to critical emergencies; it is not the default yet and can be raced on the Race page.

### Everywhere
- English, Hindi and Marathi interface; light and dark theme; larger text; guided tour.
- Installable as an app (PWA) and works offline: the same engine runs in the browser when there is no server.
- Downloads: situation report, CSV, JSON, GeoJSON and CAP feeds.

All scenario data, names and phone numbers in the app are simulated.

## Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | HTML5, CSS3 (custom properties, `light-dark()` theming), vanilla JavaScript (no framework), SVG maps |
| **3D** | three.js r128 (bundled in `public/vendor`) |
| **Backend** | Node.js 22.5+ with the built-in `node:http` server; REST API; Server-Sent Events for live updates |
| **Database** | SQLite through Node's built-in `node:sqlite` (state snapshot and audit log); in-memory fallback |
| **Core engine** | `public/engine.js`: one isomorphic file for scoring, matching, routing and simulation, run by both server and browser |
| **Algorithms** | Weighted priority score, travel-aware greedy matching, Dijkstra road routing, Hungarian algorithm (baseline), spread forecast |
| **Language** | Rule-based reader with script mapping for 7 Indian languages; an optional AI reader (in testing) for texts the rules cannot read |
| **Messaging** | SMS Gateway for Android (webhook + REST, HMAC-SHA256), Twilio-compatible TwiML for SMS, WhatsApp and voice |
| **Live data** | USGS earthquake feed, GDACS, Open-Meteo, TomTom Traffic Flow (optional) |
| **Standards** | CAP 1.2 (Common Alerting Protocol), GeoJSON, CSV |
| **Security** | scrypt password hashing, session tokens, roles, signed webhooks |
| **Maps data** | Overture Maps / OpenStreetMap extracted with Python (pyarrow, shapely); Natural Earth for the map of India |
| **Testing** | `node:test` (76 tests) |
| **Deployment** | Docker, Docker Compose, Render blueprint (`render.yaml`), any static host for the browser-only demo; installable PWA (service worker, manifest) |

There are **no npm dependencies**: everything runs on Node's standard library.

## About this repository

This repository holds **only the website**. Opened in a browser, it runs the whole coordination engine on the visitor's own device as an offline demo: the maps, scenarios, practice drill, race, 3D views and results all work with no server.

Features that need one shared, always-on control room (real SMS, WhatsApp and voice, the hospital desk, accounts, and screens kept in sync across phones) need the server from the main project repository, which is private.

## Run it locally

No build step and no install. Serve the folder with any static server:

```bash
git clone https://github.com/ChinmayKappe/rescuesync-site.git
cd rescuesync-site
python3 -m http.server 8080      # or: npx serve .
```

Then open http://localhost:8080.

## Deploy

It is a plain static site, so any static host works:

- **Vercel** (the live site): Add New → Project → import this repository → Framework preset *Other*, no build command → Deploy. Vercel also runs `api/chat.js`, the optional Claude replies for the Report chat. To turn them on: Project → Settings → Environment Variables → add `ANTHROPIC_API_KEY` (a key from console.anthropic.com), optionally `CHAT_MODEL` (default `claude-opus-5-6`), then redeploy. Set a monthly spend limit on the key. Without a key the site uses its built-in call handler.
- **Netlify**: drag the folder onto https://app.netlify.com/drop (static only; the chat uses the built-in call handler).
- **GitHub Pages**: Settings → Pages → Deploy from a branch → `main`, `/ (root)`. The `.nojekyll` file is already here.

## Project structure

| Path | Purpose |
|---|---|
| `index.html`, `app.js`, `style.css` | Coordinator command centre: all pages, menus and theme |
| `engine.js` | Coordination engine: needs, priority score, matching, routing, simulation |
| `comms.js`, `lang.js`, `i18n.js` | Text-message reader and replies; Indian languages; page language switcher |
| `data.js`, `citykit.js`, `cities/` | Sample scenarios and the nine real city maps |
| `map.js`, `traffic.js` | Map drawing and time-of-day traffic |
| `sim3d.js`, `sim-fx.js`, `sim-city.js`, `vendor/three.min.js` | 3D walk-throughs, their visual effects and the city's buildings |
| `drill.js`, `drill-ui.js`, `drill-kid.js`, `india.js` | Practice drill, mock drill kit, map of India |
| `report.js`, `provider.js` | Public Report page; ambulance and fire & rescue dashboards |
| `race.js`, `study.js`, `study-core.js` | Race page and user study kit |
| `feeds.js`, `world.js`, `world-ui.js`, `facilities.js`, `api/alerts.js`, `cap.js`, `proof.js` | Live world feeds, CAP alerts, "how we heard / how we know it's over" |
| `results.js`, `results-ui.js` | Experiment results and the Results page charts |
| `manifest.webmanifest`, `sw.js`, `icons/` | Install as an app, offline cache |

## License and data

- Code: MIT (see `package.json`).
- three.js: MIT (`public/vendor/three-LICENSE.txt`).
- Map data: © Overture Maps Foundation and © OpenStreetMap contributors (ODbL); Natural Earth (public domain).
- Ground heights: Terrain Tiles on AWS Open Data (Mapzen/Tilezen). SRTM and GMTED2010 terrain data courtesy of the U.S. Geological Survey; Europe terrain data produced using Copernicus data and information funded by the European Union (EU-DEM layers).
- Live feeds: USGS, GDACS, Open-Meteo and TomTom, under their own terms.
- Every emergency, team, phone number and message in the scenarios is simulated sample data.
