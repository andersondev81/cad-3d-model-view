# Preview Lab

Interactive 3D model viewer built with React, Three.js and React Three Fiber.

## Features

- Part-by-part model loaded from Draco-compressed glTF, with PBR textures
- Layers panel: show, hide, lock, rename and tint each part
- Per-part finishes: default, matte and gloss
- Section cut on two axes, applied to the selected part or the whole model
- View modes around a part: X-ray outlines, neutral grey or isolated
- Double-click (or double-tap) a part for a close-up
- Camera cube, orbit arrows, isometric and reset views
- Dark and studio backdrops (animated water and a reflective pedestal)
- Part review panel: approve or request changes per part
- Responsive layout for phones

## Getting started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Review backend

Reviews are stored in the browser by default. To send them to an API, set:

```
VITE_REVIEW_API_URL=https://your-api.example.com
```

The client expects:

- `POST /reviews` with `{ model, part, status, note }`, returning the stored review
- `GET /reviews?model=<id>`, returning a list of reviews

## Project structure

```
src/
  camera/    camera rig, view cube and framing
  config/    model parts, materials and camera shots
  cut/       section cut planes and sliders
  hooks/     shared React hooks
  lib/       size and mesh helpers
  review/    review panel and API client
  scene/     loading, materials, rendering and effects
  state/     viewer and loading state
  ui/        panels, toolbars and dialogs
```

## Assets

- Water normal map from the three.js examples (MIT)
- Draco decoder from three.js (Apache-2.0)
