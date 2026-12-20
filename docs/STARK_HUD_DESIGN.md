# Stark Industries HUD & J.A.R.V.I.S. AI Matrix — Design Reference

Visual architecture notes informing the **Stark HUD (`?view=stark`)** interface mode in `scion-chatdev`.

## Primary Cinematic & Industrial Design Influences

1. **Cantina Creative (Iron Man 2 / 3 / Avengers HUDs)**
   - Volumetric radial HUD geometry with counter-rotating concentric arcs, degree reticles, and parallax Z-space depth.
   - Strict semantic color encoding rather than decorative neon:
     - `#00E5FF` (Holographic Cyan): Nominal telemetry, structural wireframes, isolated container shields.
     - `#FFB300` (J.A.R.V.I.S. Amber/Gold): Active cognitive core, inter-AI handoff conduits, human-decision prompts.
     - `#FF2A4B` (Alert Crimson): Safety guardrails, `limits_exceeded`, errors, and critical blocks.
2. **Animal Logic (Avengers: Age of Ultron — J.A.R.V.I.S. Neural Matrix)**
   - Sentient AI represented as a **3D-projected golden-amber synaptic sphere**: dense Fibonacci-lattice neural nodes linked by fine illuminated filaments pulsing with cognitive activity, encircled by a live acoustic/telemetry waveform.
3. **Perception & Territory Studio (Stark Workshop Tables & Diagnostic Displays)**
   - Real-world avionics, CAD wireframes, and robotics telemetry aesthetics: 45° chamfered glass panes, corner lock brackets, perimeter calibration ticks, hex address stamps (`0xA4F2`), and terse all-caps micro-typography (`Rajdhani` + `JetBrains Mono`).

## Mapping Google Scion Primitives to the Stark HUD

| Scion Concept | Stark HUD Visual Representation |
| :--- | :--- |
| **Scion Hub / Orchestrator** | Central 3D Golden-Amber J.A.R.V.I.S. Synaptic Core + counter-rotating Arc Reactor rings + live activity waveform |
| **Departments (5 Sectors)** | 5 calibrated orbital sectors around the core (`SEC-01 STRATEGY`, `SEC-02 DESIGN`, `SEC-03 ARCHITECTURE`, `SEC-04 ENGINEERING`, `SEC-05 QA & SEC`) |
| **Agent Container / Worktree** | Individual rotating wireframe sub-core with an outer **Container Isolation Shield Ring** |
| **Standby vs. Active Agent** | Standby agents dock on the outer perimeter ring (`STANDBY // 0W`) and glide smoothly onto the inner Active Tactical Ring when working |
| **Inter-AI Handoff / Message** | Luminous golden synaptic beam + high-speed data packets routing between agent sub-cores with directional chevrons and callout telemetry |
| **Safety Limits / Errors** | Sub-core and perimeter HUD lock flash crimson (`GUARDRAIL // LIMIT_HALT`) with oscillating alert reticles |
| **Past Sprint Replay** | Mission Archive selector + J.A.R.V.I.S. Tactical Briefing console with live frequency visualizer, target-lock camera, and Story / J.A.R.V.I.S. / Raw Dev narration |
