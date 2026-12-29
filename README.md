<div align="center">

<img src="assets/readme-title-en.svg" alt="TEXTORO" width="460" />

**Kinetic Typography, Dynamic Boxes, Smooth Motion & MOGRT Studio for Adobe After Effects**

[![Version](https://img.shields.io/badge/Version-1.1.0-10b981?style=flat-square)](#)
[![After Effects](https://img.shields.io/badge/After%20Effects-2020%20--%202025%2B-1e293b?style=flat-square)](#requirements)
[![Languages](https://img.shields.io/badge/Text-Arabic%20RTL%20%26%20English-10b981?style=flat-square)](#)
[![MOGRT](https://img.shields.io/badge/Premiere%20Pro-MOGRT%20Ready-1e293b?style=flat-square)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)

**English** · [العربية](README.ar.md)

</div>

---

## Overview

**TEXTORO** is an all-in-one text animation studio built for **Adobe After Effects** motion designers and video editors. It lets you create clean typewriter reveals, responsive text background boxes, smooth spring motion, and ready-to-use **Premiere Pro MOGRT** templates in seconds — with full, native support for both **Arabic (RTL)** and **English (LTR)**.

---

## Key Features

- **Typewriter & Live Typography**
  Animate text character-by-character or word-by-word with customizable cursors, blink timing, soft reveal blur, multi-line staggering, and live font size, spacing, and color controls — with natural Arabic shaping and mixed Arabic/English support.

- **Dynamic Responsive Boxes**
  Build smart background boxes in 2D and 3D that automatically resize around your text, with smart auto-pill rounding, independent 4-corner rounding, per-side strokes (Top / Right / Bottom / Left), stroke alignment (Inside / Center / Outside), dashes, trim paths, and separate fill & stroke opacity.

- **Visual Presets Library (56 Built-in Presets)**
  Browse, favorite, save, import/export, and apply **56 built-in presets** across **Type, Box, Compound, Motion, and Complete Templates** with instant live animated previews — including a one-click **English / Arabic** preview toggle.

- **Smooth Motion & Physics**
  Animate Position, Scale, Rotation, and Opacity for both IN and OUT phases using classic easing curves or analytical spring physics with 6 quick spring presets, tunable physics parameters (Stiffness, Damping, Mass, Velocity), and 3-state OUT link modes (Mirror / Continue / Custom).

- **Smart Timeline Markers**
  Filter, offset, stagger, and align animation markers across multiple layers with frame-accurate precision across all standard video frame rates.

- **Built-in MOGRT Builder**
  Pick exactly which text, box, and motion controls to expose, customize their labels and order, set responsive protected Intro/Outro time regions, and export clean, Premiere Pro–ready `.mogrt` templates with automatic poster frames and native dropdown menus.

---

## Requirements

- **Adobe After Effects** 2020 (v17.0) or later (Windows & macOS)

---

## Installation

1. Download or copy the `TEXTORO` folder into your Adobe CEP extensions directory:
   - **Windows:** `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\TEXTORO`
   - **macOS:** `/Library/Application Support/Adobe/CEP/extensions/TEXTORO`
2. For manual (unsigned) folder installs, enable Adobe CEP `PlayerDebugMode` once (not needed when installing a signed `.zxp`):
   - **Windows (PowerShell):**
     ```powershell
     9..12 | ForEach-Object { reg add "HKCU\Software\Adobe\CSXS.$_" /v PlayerDebugMode /t REG_SZ /d 1 /f }
     ```
   - **macOS (Terminal):**
     ```bash
     for v in 9 10 11 12; do defaults write com.adobe.CSXS.$v PlayerDebugMode 1; done
     ```
3. Restart **Adobe After Effects**.
4. Open **Window → Extensions → TEXTORO**.

---

## Open Source & License

TEXTORO is open-source software licensed under the [MIT License](LICENSE). Contributions, bug reports, and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

---

<div align="center">

Created by **WittyBrandCode** · [github.com/wittybrandcode/TEXTORO](https://github.com/wittybrandcode/TEXTORO)

</div>
