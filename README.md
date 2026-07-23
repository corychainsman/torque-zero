# Torque Zero

Torque Zero is a browser-only driving simulator and interactive dyno lab. Drive three cars with deliberately different torque curves, watch torque and horsepower change with RPM, and feel how gearing translates engine torque into acceleration.

## Run locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Production checks:

```bash
npm run lint
npm run build
```

The checked-in browser engine module can be rebuilt with Emscripten 6+:

```bash
npm run build:engine-wasm
npm run test:engine-native
npm run test:engine-wasm
```

Both native and WebAssembly builds run the Engine Simulator core suite: 27 tests covering gas systems, sampled functions, and single-/multi-thread synthesis.

Everything runs in the browser. There is no backend, database, or server-side runtime.

The floating DialKit control opens from the lower-right corner. Its live values and saved presets are maintained separately for each car in local browser storage.

## Engine Workbench

Use the **Workbench** control in the header to open a browser-native interpretation of Engine Simulator's mechanical dashboard. It shares the AudioWorklet's live WebAssembly engine instance, so the cutaway animation and instruments stay synchronized with the RPM, throttle, sound, and active DialKit configuration.

The workbench includes a pan/zoom/rotate React Three Fiber cutaway with pistons, connecting rods, crankshaft journals, intake and exhaust valves, and combustion events; cylinder pressure and temperature gauges; AFR, throttle, intake pressure, airflow, exhaust flow, dyno, performance, firing-order, and oscilloscope panels. Telemetry continues to run while audio is muted. DialKit also exposes ignition advance, volumetric efficiency, and engine bank angle for live experimentation.

## Controls

- Space: throttle
- B: brake
- Arrow Left / Right: steer
- Arrow Down / Up: downshift / upshift in manual mode
- A: toggle automatic/manual transmission
- 1 / 2 / 3: instantly switch cars
- R: reset the run
- M: enable or mute engine audio
- Speaker button: enable or mute engine audio

Engine sound is enabled by default and starts on the first keyboard or pointer interaction, as required by browser autoplay policies. Press **M** or use the speaker button to mute it.

All player-facing measurements use US customary units.

## GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds and deploys `dist` whenever `main` is pushed. In the repository's GitHub settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

## Performance benchmark

Measured with a fresh Chrome 151 profile at 1400×900 against the production Vite preview on localhost:

| Metric | Baseline | Optimized | Improvement |
| --- | ---: | ---: | ---: |
| Cold-load transferred resources | 7,833,837 bytes | 1,764,890 bytes | 77.5% less |
| Navigation load event | 489.2 ms | 124.6 ms | 74.5% faster |
| Three.js scene meshes | 179 | 20 | 88.8% fewer |
| Three.js GPU geometries | 173 | 21 | 87.9% fewer |

The selected car is now the only GLB loaded at startup. Models use 512px WebP textures and meshopt compression, repeated scenery uses instanced rendering, the renderer caps DPR at 1.25, and the full-screen motion-blur pass uses four samples without a second MSAA pass. Add `?benchmark=1` to expose the Three.js scene and renderer under `window.__torqueZeroBenchmark` for repeatable diagnostics.

## Credits and licenses

### Engine audio

The live engine sound is generated in an AudioWorklet by a WebAssembly port of [Ange Yaghi's Engine Simulator](https://github.com/ange-yaghi/engine-sim), licensed under MIT. The requested [Community Edition repository](https://github.com/Engine-Simulator/engine-sim-community-edition) distributes the application and points to Ange's repository for its source code; Torque Zero vendors that source at commit `85f7c3b959a908ed5232ede4f1a4ac7eafe6b630`.

The port preserves and compiles the upstream gas-system, engine, drivetrain, constraint-solver, filtering, and synthesizer core. Torque Zero adds a small browser acoustic adapter that feeds cylinder firing/exhaust-flow pulses into the upstream synthesizer. RPM and throttle update it in real time, while DialKit exposes cylinder count, displacement in cubic inches, compression ratio, exhaust length, pulse width, exhaust resonance, mechanical noise, and output gain. The live firing-rate and torque-pulse readouts come back from the same Wasm model.

The compiled core also contains Ange Yaghi's [Simple 2D Constraint Solver](https://github.com/ange-yaghi/simple-2d-constraint-solver) and [CSV I/O](https://github.com/ange-yaghi/csv-io), both Copyright © 2022 Ange Yaghi and licensed under MIT. Emscripten and LLVM provide the open-source WebAssembly compilation toolchain. GoogleTest, Copyright © Google Inc., is used by the native and Wasm test targets under its BSD 3-Clause license.

- Full license: [`public/wasm/LICENSE-engine-sim.txt`](public/wasm/LICENSE-engine-sim.txt)

The earlier layered engine samples remain credited to [markeasting/engine-audio](https://github.com/markeasting/engine-audio) by [Mark Oosting](https://github.com/markeasting), under MIT. They are retained in the repository for provenance and comparison but are no longer loaded by the game at runtime.

- Full license: [`public/audio/engine/LICENSE-engine-audio.txt`](public/audio/engine/LICENSE-engine-audio.txt)

### Car models

The three vehicle models are by [Zorg_Sinister](https://sketchfab.com/4130ff15fe394c239cc064b5286c43) and were downloaded from the creator's [Hot Wheels Unleashed collection on Sketchfab](https://sketchfab.com/4130ff15fe394c239cc064b5286c43/collections/hot-wheels-unleashed-1ca206fd4bee4528878b4519cdfca170). Each is licensed under [CC Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) and was converted for efficient web delivery while preserving its overall appearance.

- **Synkro:** [Hot Wheels — Unleashed: Synkro](https://sketchfab.com/3d-models/hot-wheels-unleashed-synkro-bd74682b98f848c1b223946562068e2a)
- **RD-02:** [Hot Wheels — Unleashed: RD-02](https://sketchfab.com/3d-models/hot-wheels-unleashed-rd-02-2a3a1f1906274d918a21e3fae6686a25)
- **Piledriver:** [Hot Wheels — Unleashed 2: Piledriver](https://sketchfab.com/3d-models/hot-wheels-unleashed-2-piledriver-0af179cf49384269abf71e45931dadf4)

### Open-source stack

The browser application incorporates the following projects and credits their authors and contributors:

| Project | Credit | License |
| --- | --- | --- |
| [React and React DOM](https://react.dev/) | Copyright © Meta Platforms, Inc. and affiliates | MIT |
| [Three.js](https://threejs.org/) | Copyright © 2010–2026 Three.js authors | MIT |
| [React Three Fiber](https://github.com/pmndrs/react-three-fiber) | Paul Henschel and pmndrs contributors | MIT |
| [Drei](https://github.com/pmndrs/drei) and [React Postprocessing](https://github.com/pmndrs/react-postprocessing) | react-spring and pmndrs contributors | MIT |
| [Postprocessing](https://github.com/pmndrs/postprocessing) | Copyright © 2015 Raoul van Rüschen | Zlib |
| [Tailwind CSS](https://tailwindcss.com/) | Copyright © Tailwind Labs, Inc. | MIT |
| [shadcn/ui](https://ui.shadcn.com/) | shadcn and contributors; locally adapted components | MIT |
| [DialKit](https://github.com/joshpuckett/dialkit) | Copyright © 2026 Josh Puckett | MIT |
| [Lucide](https://lucide.dev/) | Copyright © 2026 Lucide Icons and Contributors | ISC |
| [Class Variance Authority](https://github.com/joe-bell/cva) | Joe Bell | Apache 2.0 |
| [clsx](https://github.com/lukeed/clsx) | Copyright © Luke Edwards | MIT |
| [tailwind-merge](https://github.com/dcastil/tailwind-merge) | Dany Castillo and contributors | MIT |

### Fonts

- **Inter** — Copyright © 2016 The Inter Project Authors, distributed through [Fontsource](https://fontsource.org/fonts/inter) under the SIL Open Font License 1.1.
- **Space Grotesk** — Copyright © 2020 The Space Grotesk Project Authors, created by Florian Karsten and distributed through [Fontsource](https://fontsource.org/fonts/space-grotesk) under the SIL Open Font License 1.1.

### Development and deployment tooling

[Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [ESLint](https://eslint.org/), [Emscripten](https://emscripten.org/), [CMake](https://cmake.org/), [emnapi](https://github.com/toyobayashi/emnapi), and [GitHub Actions/Pages](https://pages.github.com/) provide the development, verification, WebAssembly/N-API compatibility, and static deployment toolchain. Their code is not presented as original Torque Zero work.

The visual presentation is an original homage to the speed, color, and low-horizon perspective of 16-bit futuristic racers. No artwork, code, or audio from F-Zero is included.
