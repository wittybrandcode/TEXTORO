---
name: textoro-ae-lab
description: >-
  After Effects 25.3.2 Expression VM Lab, live isolated AE probe runner, and
  AE Quirks Encyclopedia. Activate when debugging expression errors, mathematical
  box/motion/cursor behavior, ExtendScript quirks, Arabic RTL rendering, or writing
  new assertions for `tools/ae-harness/ae-test-suite.jsx`.
---

# TEXTORO After Effects Lab & Expression Debugger

Use this skill to test expression math in milliseconds via Node VM before launching After Effects, and to run isolated real AE 25.3.2 probes when verifying undocumented Adobe runtime behavior.

## Step 1 — Fast Mathematical Verification in Node VM (<100ms)

Evaluate any file under `host/expressions/` against custom effects, markers, time, and geometry:

```powershell
node .agents/skills/textoro-ae-lab/scripts/eval-expression-vm.js host/expressions/cursor/v1.0/blink.js --time 4.0 --effects '{"Show Cursor":1,"Blink In Hold":0,"Blink Speed":2}'
```

## Step 2 — Check Known AE 25.3.2 Runtime Quirks First

Before assuming an AE API works as documented, read [references/ae-quirks-encyclopedia.md](./references/ae-quirks-encyclopedia.md). It documents real AE 25.3.2 bugs we already hit and solved (including the `style.setText()` `valueAtTime(t, true)` cursor leak, `-noui` crashes, and RTL justification inversion).

## Step 3 — Run an Isolated Live Probe on Real AE 25.3.2 (~12s)

To test a short ExtendScript snippet in an isolated `-m -noui -r` After Effects instance without touching the user's open project:

```powershell
powershell -ExecutionPolicy Bypass -File .agents/skills/textoro-ae-lab/scripts/run-ae-probe.ps1 -Snippet 'var c = app.project.items.addComp("P",1920,1080,1,5,25); return c.frameDuration;'
```

## Step 4 — Lock In Permanent Coverage

Once a fix is proven, add a permanent assertion to `tools/ae-harness/ae-test-suite.jsx` and run the full dual-engine validation suite:

```powershell
powershell -ExecutionPolicy Bypass -File tools/ae-harness/run-ae-validation.ps1
```
