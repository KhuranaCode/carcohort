# CarCohort

**Group vehicle buying for India - interactive prototype.** One buyer has little leverage against a showroom. CarCohort explores a different approach: group buyers who want the same vehicle in the same city, ask dealerships for their best final on-road price, and show the competing offers side by side. Every buyer still owns their own vehicle.

> **Prototype notice.** Every group, dealer, offer and price in this app is fictional sample data. No dealerships are partnered, nothing is bought or sold, and savings are never guaranteed. This is not a production service and has no real authentication.

Similar group-buying ideas already exist (for example groupwe.in, groupify.co.in and ekatraonline.com). This project makes no claim to be first or unique; it is a design and engineering prototype.

## Screenshots

There are no screenshots in this repository - the seven images this section used to point at were never committed, so they rendered as broken images here. The live demo is the reference: <https://khuranacode.github.io/carcohort/> (desktop and mobile).

Vehicle photos are real photographs from Wikimedia Commons, each with author and licence on the in-app Photo credits page and in `src/photos.js`. Each photo is labelled with the model, generation and market it actually shows, which can differ from a current variant. The Ather 450X has no verified openly licensed photo yet and shows a labelled placeholder.

The home-page hero shows a real photograph of the Mahindra Thar (author and licence on the in-app Photo credits page). The vehicle detail pages show interactive 3D models for nine catalogue vehicles. Each model is licensed CC BY 4.0 via Sketchfab, and its title, author and source link are listed on the in-app Photo credits page and in `src/three/models.js`. They are visual demos, not manufacturer endorsement. Materials and lighting are adjusted at runtime. Rendering uses three.js (MIT licence).

## Features

- Cinematic dark redesign with a pinned horizontal scroll journey on desktop (GSAP ScrollTrigger) and a swipe version on touch devices, small screens and for reduced-motion users.
- Interactive 3D turntable (three.js, WebGL) on the detail page of nine catalogue vehicles, using licensed CC BY 4.0 models with attribution shown on the in-app Photo credits page. Vehicles without a model show their photo instead.
- Buyer quote requests: vehicle, variant, city, budget and delivery date.
- Sample live groups in Mumbai, Delhi NCR, Bengaluru, Pune and Chandigarh. Joining and leaving is free and non-binding.
- Dealer portal: dealers submit a bid with a final on-road price and inclusions; the lowest comparable offer surfaces first.
- Offers can carry an expiry date; expired offers cannot be reserved (the API returns 409).
- Side-by-side offer comparison.
- Terms, Privacy, Security and Photo credits pages. These are prototype notices written from what the code does. Operator, contact, governing-law and retention details are intentionally left undefined, not invented.

## What this is not (yet)

- No real accounts. Sign-in is a demo name picker; anyone can use any name. `?name=` filtering on the optional API only reduces what the bootstrap call returns, it is not access control. Do not enter real personal data.
- No payments, no dealer partnerships, no notifications, no price guarantee from dealers, no automatic closing of groups.
- Dealer ratings are labelled unverified samples.
- The public GitHub Pages demo is static: seed data only, state lives in your browser and resets, no backend.

## Run locally

```bash
npm ci
npm run build          # frontend into dist/
npm start              # API + built app on http://127.0.0.1:3001 (loopback only by default)

# development, two terminals
npm run server         # API on :3001
npm run dev            # Vite with /api proxy

npm test               # API tests + headless smoke walk
```

Set `HOST` to change the bind address. Do not expose the API publicly: it has no real authentication.

## Security notes

Express path: security headers and CSP, 10 kB JSON body limit, in-memory rate limits (per IP), caps on stored records, loopback bind by default. Rate limits and headers do not replace authentication. `npm audit` reports five advisories, all in the dev and build toolchain rather than code the app imports at runtime: Vite (critical - path traversal in optimized-deps map handling), parse5 (high), and esbuild, postcss-selector-parser and semver (moderate). Clearing them needs a major Vite upgrade together with its lockfile. The react-router advisories reported earlier were patched by moving to react-router 7.18.7.

## Stack

React 18, Vite, Tailwind CSS 3, React Router (hash routing), GSAP, Node + Express with JSON-file storage in `server/`. Seed data lives in `src/data.js`.

## Photo licences

Photos are Creative Commons (CC BY, CC BY-SA, CC0) from Wikimedia Commons. CC BY-SA photos are shared under the same licence. One photo (MG Hector) has its number plate blurred. See `/credits` in the app.

## Licence

Code: MIT, see [LICENSE](LICENSE). Photos keep their own licences as listed above.
