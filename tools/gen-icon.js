#!/usr/bin/env node
/**
 * TEXTORO - 4-State Panel Icon Generator
 * Generates crisp 23x23 RGBA PNG icons for After Effects Light & Dark UI themes
 * (Normal, RollOver, DarkNormal, DarkRollOver) plus icon.png without external deps.
 * Usage: node tools/gen-icon.js
 */
'use strict';
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const W = 23, H = 23;

const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();

function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
}

function makePixels(palette) {
    const px = [];
    const r = 4.5;
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const cx = Math.min(x, W - 1 - x);
            const cy = Math.min(y, H - 1 - y);
            const inCorner = (cx < r && cy < r);
            if (inCorner) {
                const dist = Math.hypot(r - 0.5 - cx, r - 0.5 - cy);
                if (dist > r) {
                    px.push([0, 0, 0, 0]);
                    continue;
                }
                if (dist > r - 1.1) {
                    px.push(palette.border);
                    continue;
                }
            }

            let c = palette.bg;
            if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
                c = palette.border;
            }

            // Bold "T" monogram + subtle cursor accent bar
            const inTopBar = (y >= 4 && y <= 7 && x >= 4 && x <= 18);
            const inStem = (x >= 10 && x <= 12 && y >= 8 && y <= 18);
            const inCursor = (x >= 15 && x <= 16 && y >= 13 && y <= 18);

            if (inTopBar || inStem) {
                c = palette.glyph;
            } else if (inCursor) {
                c = palette.accent;
            }

            px.push(c);
        }
    }
    return px;
}

function encodePNG(px) {
    const sig = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(W, 0);
    ihdr.writeUInt32BE(H, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const raw = Buffer.alloc(H * (1 + W * 4));
    let o = 0;
    for (let y = 0; y < H; y++) {
        raw[o++] = 0;
        for (let x = 0; x < W; x++) {
            const [r, g, b, a] = px[y * W + x];
            raw[o++] = r;
            raw[o++] = g;
            raw[o++] = b;
            raw[o++] = a;
        }
    }
    return Buffer.concat([
        sig,
        chunk('IHDR', ihdr),
        chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

const VARIANTS = [
    {
        file: 'icon-normal.png',
        bg: [240, 242, 246, 255],
        border: [176, 182, 192, 255],
        glyph: [32, 36, 44, 255],
        accent: [220, 38, 38, 255]
    },
    {
        file: 'icon-rollover.png',
        bg: [220, 38, 38, 255],
        border: [185, 28, 28, 255],
        glyph: [255, 255, 255, 255],
        accent: [254, 215, 170, 255]
    },
    {
        file: 'icon-dark-normal.png',
        bg: [34, 37, 44, 255],
        border: [68, 74, 86, 255],
        glyph: [244, 246, 250, 255],
        accent: [239, 68, 68, 255]
    },
    {
        file: 'icon-dark-rollover.png',
        bg: [239, 68, 68, 255],
        border: [252, 129, 129, 255],
        glyph: [255, 255, 255, 255],
        accent: [255, 237, 213, 255]
    }
];

const assetsDir = path.join(__dirname, '..', 'assets');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

for (const v of VARIANTS) {
    const outPath = path.join(assetsDir, v.file);
    const png = encodePNG(makePixels(v));
    fs.writeFileSync(outPath, png);
    if (!fs.readFileSync(outPath).slice(0, 8).equals(PNG_SIG)) {
        console.error('[gen-icon] FAIL: invalid PNG signature for ' + v.file);
        process.exit(1);
    }
    console.log('[gen-icon] wrote', v.file, png.length, 'bytes (23x23 RGBA)');
}

// Keep assets/icon.png in sync with DarkNormal for backward compatibility
const compatPath = path.join(assetsDir, 'icon.png');
fs.copyFileSync(path.join(assetsDir, 'icon-dark-normal.png'), compatPath);
console.log('[gen-icon] synced icon.png -> icon-dark-normal.png');
console.log('[gen-icon] PASS: all 5 PNG icons valid.');
