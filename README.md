# Preview Lab

A CAD model viewer and reduction tool that runs entirely in the browser. Open
a STEP assembly or a mesh file, inspect it part by part, and reduce it to a
triangle budget — no upload, no server, no install.

Built with React, TypeScript, Three.js and React Three Fiber.

## What it does

**Opens engineering files.** STEP (`.stp`), Rhino (`.3dm`), STL, OBJ with its
`.mtl`, GLB, glTF, 3MF and SVG. A file that carries parts keeps them: they
arrive in the layers panel under their own names. A single-solid STL arrives as
one part, because that is all the file has.

**Reduces to a triangle budget.** A global or per-part budget, with the
result measured — before, after, how long it took and which algorithm handled
each mesh — rather than estimates. It is a measuring tool, not a retopology
step: the production mesh still comes out of Blender, ZBrush or the CAD tool
that authored it. What this gives you is the budget to aim at and what reaching
it costs the surface.

**Inspects the mesh.** Triangles, vertices and bounding size live; open edges
and connected bodies on demand, since those need a union-find walk over every
vertex.

**Reviews parts.** Approve or request changes per part, with history. Stored in
the browser, or posted to an API.

Plus the viewer itself: per-part visibility, locking, renaming and tinting;
matte and gloss finishes; section cuts on two axes; X-ray, neutral and isolate
view modes; a wireframe overlay in any colour; camera cube and framing shots;
dark, studio and blueprint backdrops; and a phone layout.

## Reducing a mesh: two algorithms

Reduction uses whichever of two algorithms the mesh can afford, and the split
is the interesting part.

**Edge collapse** (`SimplifyModifier`) removes the cheapest vertex repeatedly,
measuring cost against the surface it leaves. It holds shape far better, and it
carries UVs, normals, tangents and vertex colours through every collapse — so a
textured part comes back textured. Its cost is that it rescans every vertex per
collapse: quadratic, and unusable past a few tens of thousands of triangles.

**Vertex clustering** bins the mesh into a uniform grid and collapses each cell
to its average. One linear pass, so it is the only option on a heavy mesh. UVs
and vertex colours ride through the average, and a cell is split where its faces
point more than 50° apart — which keeps a chamfer's two sides and a thin wall's
two skins instead of merging them into one sheet. What stays destructive is the
grid itself: its resolution follows the target, so detail smaller than a cell
has nowhere to live.

So: edge collapse under 40k triangles, clustering above. The threshold is not a
preference, it is where the quadratic scan stops fitting inside a button press.

**A mesh under 600 triangles is left whole.** This mattered more than the
threshold between the two algorithms. In the 134-part assembly, parts under 600
triangles are 80% of the parts and 1.7% of the triangles, and at a 25k budget
shared in proportion, 80% of parts would have received under 200 triangles
each. Dividing a budget evenly across
every part destroys the small ones to save nothing. They are a fixed cost; what
remains is what the heavy parts divide.

**Auto smooth** re-derives normals after reduction, splitting a vertex where
its faces meet at more than a given angle — Blender's auto smooth, via
`toCreasedNormals`. Without it, averaging every face at a vertex melts a
chamfer into the flat it runs into.

**Reduced geometry is drawn double-sided on purpose.** Collapsing vertices
leaves a minority of triangles wound the other way, and under front-face
culling those read as holes in the surface. It is the most misleading artefact
of the whole operation, because the geometry is there and simply is not being
drawn.

## STEP: the tolerance is the decision

A STEP file carries b-rep — parametric surfaces, not triangles. Its triangle
count is therefore a decision, not a property of the file, and the deflection
tolerance is that decision: how far a triangle may stray from the true surface.

Changing it tessellates the file again from the b-rep, not from the previous
mesh, so every vertex stays exactly on the real surface. For b-rep that beats
decimating a fine mesh afterwards, which can only move vertices off it.

The tolerance is exposed in absolute millimetres rather than as a ratio of the
bounding box, because the ratio changed nothing. Both readings below are the
same 540 mm assembly:

| `linearDeflectionType` | value | triangles |
| --- | --- | --- |
| `bounding_box_ratio` | 0.0001 | 48,845 |
| `bounding_box_ratio` | 0.05 | 48,845 |
| `absolute_value` | 60 mm | 80,986 |
| `absolute_value` | 30 mm | 135,937 |
| `absolute_value` | 8 mm | 494,789 |
| `absolute_value` | 2 mm | 1,113,489 |

Absolute means the value does not travel between models: 30 mm is coarse on a
loudspeaker and destroys a 20 mm bracket.

Numbers in this README and in the interface come from runs, not guesses. The
ones worth knowing:

- Reading a 35 MB STEP assembly costs **50 to 100 seconds**, and the tolerance
  barely moves it. The cost is parsing the file, not tessellating it — refining
  the tolerance is nearly free, opening the file is not.
- The OpenCascade runtime is **7.6 MB of WebAssembly**, fetched on the first
  STEP file and never before. Rhino's is **2.6 MB**, on the same terms.
- Open-edge and connected-body counts are a union-find walk over every vertex,
  so they sit behind a button rather than being paid for on arrival by a
  134-part assembly.

## Known limits

- **The STEP read blocks the main thread.** OpenCascade runs synchronously, so
  the page is unresponsive for the length of the read. It belongs in a worker.
- **Clustering smears textures across UV seams.** It averages the UVs of every
  vertex in a cell. Inside a chart that is correct; across a seam the average
  lands between two charts and the texture pulls.
- **Clustering deletes triangles whose corners land in the same cell**, which
  makes real holes in features thinner than one cell. Splitting a cell by face
  direction keeps both skins of a thin wall, so most of those holes are gone,
  but a feature smaller than a cell in every direction still disappears. That
  is inherent to vertex clustering.
- **A quadric-error simplifier would beat both** on quality per triangle. Edge
  collapse here uses a cheaper cost function, and clustering averages a cell
  rather than solving for the point that least distorts it.
- **Open borders are pulled inward by clustering.** A cell on a free edge
  averages toward the interior. Splitting by face direction does not catch it,
  because the faces there agree; it needs edge topology, which is not built.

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
  lib/       reduction, mesh inspection, stats and size helpers
  review/    review panel and API client
  scene/     loaders (mesh and STEP), materials, rendering and effects
  state/     viewer and loading state
  ui/        panels, windows, toolbars and dialogs
public/
  draco/     glTF Draco decoder
  occt/      OpenCascade (STEP), loaded on demand
  rhino3dm/  rhino3dm (.3dm), loaded on demand
```

## License

The source code is MIT — see [LICENSE](LICENSE). Use it, read it, take pieces
of it.

**The 3D model and its textures are not covered by that licence.** They are a
fan-made tribute to a trademarked design, included here so the tool has
something real to open. They are not redistributable and not for commercial
use. Everything under `src/` is.

Two dependencies carry their own terms and are shipped unmodified:
`occt-import-js` and the OpenCascade kernel it wraps are LGPL-2.1, and
`rhino3dm` is MIT. Neither changes the licence of this code.

## Assets

- McLaren MP4/5 model: modelled by the author. Fan-made tribute, not
  affiliated with or endorsed by McLaren.
- Water normal map from the three.js examples (MIT)
- Draco decoder from three.js (Apache-2.0)
- `occt-import-js` (LGPL-2.1) and the OpenCascade kernel it wraps
- `rhino3dm` via three.js's `Rhino3dmLoader`
