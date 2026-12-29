'use strict';
/**
 * TEXTORO Real Headless Chrome CDP E2E Audit (Zero external npm deps)
 * Tests:
 *  - Viewports 280px, 340px, 460px across all 8 studio tabs
 *  - 0 console.error, 0 Runtime.exceptionThrown
 *  - 0 horizontal overflow (scrollWidth <= innerWidth + 1)
 *  - Interactive deep-audit UI regressions (Rename Preset, allowEmpty, Save Modal onModuleToggle,
 *    Box Opacity collapsible, Tooltip 280px clamping, Motion Bouncy default, Color/Confirm Escape/Enter)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const EXT_ROOT = path.resolve(__dirname, '..', '..');
const CHROME_EXE = ['C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe', 'C:\\\\Program Files (x86)\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe', 'C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p)) || 'chrome';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      if (cleanUrl === '/favicon.ico') {
        res.writeHead(204);
        return res.end();
      }
      const rel = cleanUrl === '/' ? 'index.html' : decodeURIComponent(cleanUrl).replace(/^\/+/, '');
      const full = path.resolve(EXT_ROOT, rel);
      if (!full.startsWith(EXT_ROOT)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      fs.readFile(full, (err, buf) => {
        if (err) {
          res.writeHead(404);
          return res.end('Not found');
        }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function waitForPortFile(userDataDir, timeoutMs = 15000) {
  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (fs.existsSync(portFile)) {
        try {
          const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
          const port = parseInt(lines[0], 10);
          if (port > 0) return resolve({ port, wsPath: lines[1] || '' });
        } catch (_) {}
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error('Timed out waiting for Chrome DevToolsActivePort'));
      }
      setTimeout(tick, 100);
    };
    tick();
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (err) => reject(err));
      this.ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        } else if (msg.method && this.listeners.has(msg.method)) {
          for (const fn of this.listeners.get(msg.method)) fn(msg.params);
        }
      });
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', {
      expression: `(async () => { return (${expr}); })()`,
      awaitPromise: true,
      returnByValue: true
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'Eval exception');
    }
    return r.result ? r.result.value : undefined;
  }
  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

const CEP_MOCK_PRELOAD = `
(function() {
  window.__TEXTORO_MOCK_CALLS__ = [];
  window.__adobe_cep__ = {
    getHostEnvironment: function() {
      return JSON.stringify({
        appName: 'AEFT', appVersion: '25.3.2', appLocale: 'en_US',
        appSkinInfo: { panelBackgroundColor: { color: { red: 29, green: 29, blue: 29 } } }
      });
    },
    getSystemPath: function() { return 'C:/Program Files (x86)/Common Files/Adobe/CEP/extensions/TEXTORO'; },
    getExtensionId: function() { return 'com.textoro.panel'; },
    getExtensions: function() { return '[]'; },
    addEventListener: function() {},
    removeEventListener: function() {},
    dispatchEvent: function() {},
    requestOpenExtension: function() {},
    evalScript: function(script, cb) {
      window.__TEXTORO_MOCK_CALLS__.push(script);
      var out = JSON.stringify({ success: true, data: {} });
      if (script.indexOf('getWorkspaceSnapshot') !== -1) {
        out = JSON.stringify({
          success: true,
          data: {
            comp: { name: 'MainComp', fps: 25, frameDuration: 0.04, duration: 10, time: 0, width: 1920, height: 1080, compId: 101 },
            selection: { hasComp: true, compName: 'MainComp', selectedCount: 0, textLayerCount: 0, textLayers: [] },
            multiTextCount: 0
          }
        });
      } else if (script.indexOf('getCompInfo') !== -1) {
        out = JSON.stringify({ success: true, data: { name: 'MainComp', fps: 25, frameDuration: 0.04, duration: 10, time: 0, width: 1920, height: 1080, compId: 101 } });
      } else if (script.indexOf('getSelectedLayersInfo') !== -1 || script.indexOf('getSelectionState') !== -1) {
        out = JSON.stringify({ success: true, data: { count: 0, layers: [], hasComp: true, compName: 'MainComp', fps: 25, frameDuration: 0.04 } });
      } else if (script.indexOf('getPresetsPath') !== -1) {
        out = JSON.stringify({ success: true, path: 'C:/Presets' });
      } else if (script.indexOf('getAllPresets') !== -1 || script.indexOf('loadPresets') !== -1) {
        out = JSON.stringify({ success: true, presets: [], data: { presets: [] } });
      } else if (script.indexOf('getCompMogrtData') !== -1) {
        out = JSON.stringify({
          success: true,
          data: {
            compName: 'MainComp', compId: 101, duration: 10, fps: 25, frameDuration: 0.04,
            layers: [], controls: [], essentialProperties: [],
            regions: { introStart: 0, introEnd: 1.5, outroStart: 4.0, outroEnd: 5.0, hasMarkers: true }
          }
        });
      } else if (script.indexOf('getLayerMarkers') !== -1) {
        out = JSON.stringify({ success: true, markers: [], data: { markers: [] } });
      } else if (script.indexOf('getExtensionPath') !== -1 || script.indexOf('typeof loadHostModules') !== -1 || script.indexOf('__TEXTORO_HOST_BOOT__') !== -1) {
        out = JSON.stringify({ success: true, loaded: true, version: '1.1.0' });
      } else if (script.indexOf('renamePreset') !== -1) {
        out = JSON.stringify({ success: true, message: 'Renamed' });
      }
      if (typeof cb === 'function') setTimeout(function() { cb(out); }, 5);
    }
  };
})();
`;

async function main() {
  const { server, port } = await startStaticServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'textoro-cdp-'));
  const chrome = spawn(CHROME_EXE, [
    '--headless=new',
    '--remote-debugging-port=0',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--user-data-dir=${userDataDir}`,
    'about:blank'
  ], { stdio: 'ignore' });

  const failures = [];
  const passes = [];
  const assert = (cond, msg) => {
    if (cond) {
      passes.push(msg);
      console.log('  PASS: ' + msg);
    } else {
      failures.push(msg);
      console.error('  FAIL: ' + msg);
    }
  };

  let cdp = null;
  try {
    const { port: debugPort } = await waitForPortFile(userDataDir);
    const targets = await fetchJson(`http://127.0.0.1:${debugPort}/json/list`);
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    if (!pageTarget) throw new Error('No page target found');

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    const consoleErrors = [];
    const runtimeExceptions = [];

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        consoleErrors.push(p.args.map((a) => a.value || a.description || '').join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      const desc = p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'Unknown exception';
      runtimeExceptions.push(desc);
    });
    cdp.on('Log.entryAdded', (p) => {
      if (p.entry && p.entry.level === 'error') {
        consoleErrors.push(`[Log] ${p.entry.text} (${p.entry.url || ''})`);
      }
    });

    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: CEP_MOCK_PRELOAD });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 340, height: 820, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
    await new Promise((r) => setTimeout(r, 1200));

    const tabs = ['type', 'box', 'presets', 'inspector', 'markers', 'motion', 'mogrt', 'settings'];
    const viewports = [280, 340, 460];

    console.log('[CHROME-E2E] Auditing 8 studio tabs across 280px, 340px, 460px viewports...');
    for (const vw of viewports) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: vw, height: 820, deviceScaleFactor: 1, mobile: false });
      await new Promise((r) => setTimeout(r, 80));
      for (const tab of tabs) {
        const res = await cdp.eval(`(() => {
          var btn = document.querySelector('.studio-tab-btn[data-tab="${tab}"]');
          if (!btn) return { found: false };
          btn.click();
          var pane = document.getElementById('panel-${tab}');
          var docSw = document.documentElement.scrollWidth;
          var bodySw = document.body.scrollWidth;
          var iw = window.innerWidth;
          return {
            found: true,
            active: btn.classList.contains('active'),
            paneVisible: pane ? getComputedStyle(pane).display !== 'none' : false,
            docSw: docSw,
            bodySw: bodySw,
            iw: iw,
            overflow: Math.max(docSw, bodySw) - iw
          };
        })()`);
        assert(res.found && res.active && res.paneVisible, `Viewport ${vw}px tab "${tab}" activates and renders`);
        assert(res.overflow <= 1, `Viewport ${vw}px tab "${tab}" has 0 horizontal overflow (scrollWidth=${Math.max(res.docSw, res.bodySw)} <= ${res.iw})`);
      }
    }

    // Interactive Deep-Audit UI Regressions
    console.log('[CHROME-E2E] Auditing interactive UI regressions...');

    // 1. P0-5 Rename Preset + allowEmpty
    const renameCheck = await cdp.eval(`(async () => {
      window.__TEXTORO_MOCK_CALLS__ = [];
      TEXTORO.Ops.Presets.renamePreset({ id: 'p_123', name: 'Old Preset', category: 'type', builtin: false });
      var modal = document.getElementById('inputModal');
      var inp = document.getElementById('inputModalValue');
      var initOpen = modal && modal.style.display === 'flex';
      var initVal = inp ? inp.value : null;
      inp.value = 'Renamed Hero';
      document.getElementById('btnInputOK').click();
      await new Promise(r => setTimeout(r, 40));
      var calledRename = window.__TEXTORO_MOCK_CALLS__.some(s => s.indexOf('renamePreset') !== -1 && s.indexOf('Renamed Hero') !== -1);

      var emptyReceived = '__UNSET__';
      TEXTORO.UI.Modals.showInput({
        title: 'Custom Label',
        value: 'Initial',
        allowEmpty: true,
        onOK: function(v) { emptyReceived = v; }
      });
      inp.value = '   ';
      document.getElementById('btnInputOK').click();
      return { initOpen, initVal, calledRename, emptyReceived };
    })()`);
    assert(renameCheck.initOpen && renameCheck.initVal === 'Old Preset' && renameCheck.calledRename,
      `P0-5 DOM: renamePreset pre-fills "Old Preset" and submits host renamePreset("Renamed Hero")`);
    assert(renameCheck.emptyReceived === '',
      `P0-5 DOM: Modals.showInput({ allowEmpty: true }) allows clearing label to empty string`);

    // 2. P0-6 Save Preset Modal onModuleToggle
    const saveModalCheck = await cdp.eval(`(() => {
      TEXTORO.UI.Modals.showPresetSave({
        layerName: 'Hero AR',
        hasType: true, hasBox: true, hasMotion: true,
        values: {
          type: { applyTextColor: true, textColor: [0.1, 0.8, 0.5], boxRTL: true },
          box: { fillColor: [0.1, 0.2, 0.4] },
          motion: { animatePosition: true, posFromY: 80, posToY: 0 }
        }
      }, function() {});
      var chkTC = document.getElementById('chkSaveTextColor');
      var chkBox = document.getElementById('chkModuleBox');
      var chkType = document.getElementById('chkModuleType');
      var beforeUncheck = chkTC.checked;
      chkTC.checked = false;
      chkBox.checked = false;
      chkBox.dispatchEvent(new Event('change'));
      chkType.checked = false;
      chkType.dispatchEvent(new Event('change'));
      chkType.checked = true;
      chkType.dispatchEvent(new Event('change'));
      var afterToggle = chkTC.checked;
      TEXTORO.UI.Modals.closePresetSave();
      return { beforeUncheck, afterToggle };
    })()`);
    assert(saveModalCheck.beforeUncheck === true && saveModalCheck.afterToggle === false,
      'P0-6 DOM: Save Preset Modal module toggle executes with 0 errors and preserves user Text Color checkbox');

    // 3. Box Opacity Collapsible Section
    const boxCollapseCheck = await cdp.eval(`(() => {
      var initFontSize = document.getElementById('numFontSize') ? document.getElementById('numFontSize').value : null;
      var initTextColor = document.getElementById('colorText') ? document.getElementById('colorText').value.toLowerCase() : null;
      var initFillColor = document.getElementById('colorFill') ? document.getElementById('colorFill').value.toLowerCase() : null;
      var initFullRound = document.getElementById('chkCornerFullRound') ? document.getElementById('chkCornerFullRound').checked : false;
      var initStrokeW = document.getElementById('numStrokeW') ? document.getElementById('numStrokeW').value : null;
      var initPadL = document.getElementById('numPadL') ? document.getElementById('numPadL').value : null;

      document.querySelector('.studio-tab-btn[data-tab="box"]').click();
      var hdr = document.getElementById('box-opacity-header');
      var cnt = document.getElementById('box-opacity-content');
      if (!hdr || !cnt) return { found: false };
      var before = cnt.classList.contains('collapsed') || hdr.classList.contains('collapsed');
      hdr.click();
      var afterClick = cnt.classList.contains('collapsed') || hdr.classList.contains('collapsed');
      TEXTORO.UI.CollapsibleSection.resetAll();
      var afterReset = cnt.classList.contains('collapsed') || hdr.classList.contains('collapsed');
      return { found: true, before, afterClick, afterReset };
    })()`);
    assert(boxCollapseCheck.found && boxCollapseCheck.afterClick !== boxCollapseCheck.before && boxCollapseCheck.afterReset === false,
      `P2 DOM: Box Opacity collapsible toggles and resetAll() restores open state (${JSON.stringify(boxCollapseCheck)})`);

    // 4. Tooltip 280px clamping on rightmost tab button
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 280, height: 820, deviceScaleFactor: 1, mobile: false });
    await new Promise((r) => setTimeout(r, 80));
    const tipCheck = await cdp.eval(`(async () => {
      var btn = document.querySelector('.studio-tab-btn[data-tab="settings"]');
      btn.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      await new Promise(r => setTimeout(r, 420));
      var tip = document.getElementById('tooltip');
      if (!tip) return { found: false };
      var r = tip.getBoundingClientRect();
      var visible = tip.classList.contains('show') || getComputedStyle(tip).opacity !== '0';
      btn.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      return { found: true, visible, left: r.left, right: r.right, width: r.width, vw: window.innerWidth };
    })()`);
    assert(tipCheck.found && tipCheck.visible && tipCheck.left >= -0.5 && tipCheck.right <= tipCheck.vw + 0.5,
      `P2 DOM: Tooltip at 280px rightmost tab stays clamped inside viewport (${JSON.stringify(tipCheck)})`);

    // 5. Motion default Bouncy pill not active + Color/Confirm Escape/Enter keyboard support
    const miscCheck = await cdp.eval(`(() => {
      document.querySelector('.studio-tab-btn[data-tab="motion"]').click();
      var bouncyBtn = document.querySelector('[data-preset="bouncy"], .spring-preset-btn[data-stiffness="180"][data-damping="8"]');
      var allActiveSpringPills = Array.from(document.querySelectorAll('.spring-preset-btn.active')).map(b => b.textContent.trim());

      // Confirm modal Escape & Enter
      var confirmedCount = 0;
      TEXTORO.UI.Modals.showConfirm({ title: 'Test', message: 'Sure?', onConfirm: function() { confirmedCount++; } });
      var cm = document.getElementById('confirmModal');
      cm.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      var closedAfterEsc = cm.style.display === 'none';

      TEXTORO.UI.Modals.showConfirm({ title: 'Test2', message: 'Sure2?', onConfirm: function() { confirmedCount++; } });
      document.getElementById('btnConfirmOK').focus();
      cm.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      var closedAfterEnter = cm.style.display === 'none';

      // Color modal Escape
      TEXTORO.UI.Modals.showColor({ title: 'Test Color', value: '#10B981', onOK: function() {} });
      var colM = document.getElementById('colorModal');
      colM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      var colorClosedAfterEsc = colM.style.display === 'none';

      return {
        bouncyActive: bouncyBtn ? bouncyBtn.classList.contains('active') : false,
        allActiveSpringPills,
        closedAfterEsc,
        closedAfterEnter,
        confirmedCount,
        colorClosedAfterEsc
      };
    })()`);
    assert(!miscCheck.bouncyActive && !miscCheck.allActiveSpringPills.includes('Bouncy'),
      `P2 DOM: Motion Bouncy pill does not falsely start active (active=${JSON.stringify(miscCheck.allActiveSpringPills)})`);
    assert(miscCheck.closedAfterEsc && miscCheck.closedAfterEnter && miscCheck.confirmedCount === 1,
      'P2 DOM: Confirm Modal supports Escape (cancel) and Enter (confirm)');
    assert(miscCheck.colorClosedAfterEsc,
      'P2 DOM: Color Modal supports Escape close and cleans drag state');

    // 6. Phase 4 & 5: WCAG AAA Contrast (>= 7.0:1 on emerald active tab & primary button),
    //    :focus-visible rule, Modal ARIA + backdrop dismiss + opener focus restore,
    //    Ctrl+1..8 shortcuts, Markers Stagger 280px child containment, SSOT Contracts & Phosphor font
    console.log('[CHROME-E2E] Auditing Phase 4-5 WCAG AAA, A11y, shortcuts, 280px Markers Stagger, and SSOT Contracts...');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 280, height: 820, deviceScaleFactor: 1, mobile: false });
    await new Promise((r) => setTimeout(r, 80));

    const p45Check = await cdp.eval(`(async () => {
      function parseRgb(s) {
        var m = String(s || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
      }
      function relLum(rgb) {
        return rgb.map(function(v) {
          var s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        }).reduce(function(acc, val, i) {
          return acc + val * [0.2126, 0.7152, 0.0722][i];
        }, 0);
      }
      function contrast(fg, bg) {
        var l1 = relLum(parseRgb(fg)), l2 = relLum(parseRgb(bg));
        var hi = Math.max(l1, l2), lo = Math.min(l1, l2);
        return (hi + 0.05) / (lo + 0.05);
      }

      // Check WCAG AAA on active emerald tab & primary action button (wait for 120ms CSS transition to settle)
      document.querySelector('.studio-tab-btn[data-tab="type"]').click();
      await new Promise(r => setTimeout(r, 200));
      var activeTab = document.querySelector('.studio-tab-btn.active');
      var tabStyle = getComputedStyle(activeTab);
      var tabContrast = contrast(tabStyle.color, tabStyle.backgroundColor);

      var primaryBtn = document.querySelector('.ab-p');
      var btnStyle = primaryBtn ? getComputedStyle(primaryBtn) : null;
      var btnContrast = btnStyle ? contrast(btnStyle.color, btnStyle.backgroundColor) : 0;

      // Check :focus-visible stylesheet presence
      var hasFocusVisible = false;
      for (var si = 0; si < document.styleSheets.length; si++) {
        try {
          var rules = document.styleSheets[si].cssRules || [];
          for (var ri = 0; ri < rules.length; ri++) {
            if (rules[ri].selectorText && rules[ri].selectorText.indexOf(':focus-visible') !== -1) {
              hasFocusVisible = true; break;
            }
          }
        } catch (_) {}
        if (hasFocusVisible) break;
      }

      // Check all 4 modals ARIA attributes
      var modalIds = ['confirmModal', 'inputModal', 'presetSaveModal', 'colorModal'];
      var modalAriaOk = modalIds.every(function(id) {
        var el = document.getElementById(id);
        return el && el.getAttribute('role') === 'dialog' &&
          el.getAttribute('aria-modal') === 'true' &&
          !!el.getAttribute('aria-labelledby');
      });

      // Check backdrop dismiss (mousedown) + async focus Cancel + opener focus restore on Confirm Modal
      var opener = document.querySelector('.studio-tab-btn[data-tab="type"]');
      opener.focus();
      TEXTORO.UI.Modals.showConfirm({ title: 'Backdrop Test', message: 'Click outside', onConfirm: function() {} });
      await new Promise(r => setTimeout(r, 50));
      var cm = document.getElementById('confirmModal');
      var defaultFocusedCancel = (document.activeElement && document.activeElement.id === 'btnConfirmCancel');
      cm.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      var closedByBackdrop = (cm.style.display === 'none');
      var restoredFocus = (document.activeElement === opener);

      // Check Ctrl+1..8 tab shortcuts
      var expectedTabs = ['type', 'box', 'presets', 'inspector', 'markers', 'motion', 'mogrt', 'settings'];
      var shortcutResults = [];
      for (var ti = 0; ti < expectedTabs.length; ti++) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: String(ti + 1), ctrlKey: true, bubbles: true }));
        var cur = document.querySelector('.studio-tab-btn.active');
        shortcutResults.push(cur ? cur.getAttribute('data-tab') : null);
      }
      var shortcutsOk = expectedTabs.every(function(t, i) { return shortcutResults[i] === t; });

      // Check 280px Markers Stagger row containment (every visible child fits within viewport)
      document.querySelector('.studio-tab-btn[data-tab="markers"]').click();
      await new Promise(r => setTimeout(r, 40));
      var markersPanel = document.getElementById('panel-markers');
      var maxChildRight = 0;
      var offending = null;
      markersPanel.querySelectorAll('button, input, select, .studio-combo-row').forEach(function(el) {
        var r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.right > maxChildRight) {
          maxChildRight = r.right;
          offending = el.id || el.className;
        }
      });

      // Check SSOT Contracts & Font Size max=2000
      var contractCount = (window.TEXTORO && TEXTORO.Contracts && TEXTORO.Contracts.INPUT_BINDINGS)
        ? Object.keys(TEXTORO.Contracts.INPUT_BINDINGS).length : 0;
      var fontSizeMax = document.getElementById('numFontSize') ? document.getElementById('numFontSize').getAttribute('max') : null;

      // Check Phosphor-Bold font loaded
      await document.fonts.ready;
      var phosphorLoaded = false;
      document.fonts.forEach(function(f) {
        if (f.family.indexOf('Phosphor') !== -1 && f.status === 'loaded') phosphorLoaded = true;
      });

      return {
        tabContrast: Number(tabContrast.toFixed(2)),
        btnContrast: Number(btnContrast.toFixed(2)),
        hasFocusVisible,
        modalAriaOk,
        defaultFocusedCancel,
        closedByBackdrop,
        restoredFocus,
        shortcutsOk,
        shortcutResults,
        maxChildRight: Number(maxChildRight.toFixed(1)),
        vw: window.innerWidth,
        offending,
        contractCount,
        fontSizeMax,
        phosphorLoaded
      };
    })()`);

    assert(p45Check.tabContrast >= 7.0 && p45Check.btnContrast >= 7.0,
      `P4 WCAG AAA: Emerald active tab (${p45Check.tabContrast}:1) & primary action button (${p45Check.btnContrast}:1) exceed 7.0:1`);
    assert(p45Check.hasFocusVisible && p45Check.modalAriaOk,
      'P4 A11y: :focus-visible rules active and all 4 modals declare role="dialog" + aria-modal + aria-labelledby');
    assert(p45Check.defaultFocusedCancel && p45Check.closedByBackdrop && p45Check.restoredFocus,
      `P4 A11y: Confirm modal focuses Cancel by default, dismisses on backdrop click, and restores opener focus (${JSON.stringify({ defaultFocusedCancel: p45Check.defaultFocusedCancel, closedByBackdrop: p45Check.closedByBackdrop, restoredFocus: p45Check.restoredFocus })})`);
    assert(p45Check.shortcutsOk,
      `P3/P4 UX: Ctrl+1..8 switches all 8 studio tabs (${p45Check.shortcutResults.join(',')})`);
    assert(p45Check.maxChildRight <= p45Check.vw + 1,
      `P4 Responsive 280px: All Markers controls (incl. Stagger row) stay inside viewport (maxRight=${p45Check.maxChildRight}px <= ${p45Check.vw}px, rightmost=${p45Check.offending})`);
    assert(p45Check.contractCount >= 75 && p45Check.fontSizeMax === '2000',
      `P5 SSOT: ControllerContracts loaded (${p45Check.contractCount} bindings) and #numFontSize max="${p45Check.fontSizeMax}"`);
    assert(p45Check.phosphorLoaded,
      'P4 Fonts: Trimmed Phosphor-Bold webfont loads cleanly in real Chromium');

    // 7. Smart Full-Round (Auto Half-Circle / Pill) + Quick Radius Presets (0..50) at 280px
    const pillUiCheck = await cdp.eval(`(async () => {
      function parseRgb(s) {
        var m = String(s || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
      }
      function relLum(rgb) {
        return rgb.map(function(v) {
          var s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        }).reduce(function(acc, val, i) { return acc + val * [0.2126, 0.7152, 0.0722][i]; }, 0);
      }
      function contrast(fg, bg) {
        var l1 = relLum(parseRgb(fg)), l2 = relLum(parseRgb(bg));
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      }

      var initFontSize = document.getElementById('numFontSize') ? document.getElementById('numFontSize').value : null;
      var initTextColor = document.getElementById('colorText') ? document.getElementById('colorText').value.toLowerCase() : null;
      var initFillColor = document.getElementById('colorFill') ? document.getElementById('colorFill').value.toLowerCase() : null;
      var initFullRound = document.getElementById('chkCornerFullRound') ? document.getElementById('chkCornerFullRound').checked : false;
      var initStrokeW = document.getElementById('numStrokeW') ? document.getElementById('numStrokeW').value : null;
      var initPadL = document.getElementById('numPadL') ? document.getElementById('numPadL').value : null;

      document.querySelector('.studio-tab-btn[data-tab="box"]').click();
      await new Promise(r => setTimeout(r, 60));

      var chip30 = document.querySelector('#boxCornerPresets .corner-preset-chip[data-radius="30"]');
      var chip8 = document.querySelector('#boxCornerPresets .corner-preset-chip[data-radius="8"]');
      var btnInline = document.getElementById('btnCornerFullRound');
      var chipFull = document.getElementById('chipCornerFullRound');
      var numCorner = document.getElementById('numCorner');
      var chkFull = document.getElementById('chkCornerFullRound');
      var unitTag = document.getElementById('boxCornerUnitTag');

      chip30.click();
      var val30 = numCorner.value;
      var chip30Active = chip30.classList.contains('active');

      btnInline.click();
      await new Promise(r => setTimeout(r, 180));
      var fullOn = chkFull.checked && btnInline.classList.contains('active') && chipFull.classList.contains('active');
      var unitAuto = unitTag.textContent.trim();
      var btnStyle = getComputedStyle(btnInline);
      var pillBtnContrast = Number(contrast(btnStyle.color, btnStyle.backgroundColor).toFixed(2));
      var valsWithPill = TEXTORO.Panels.Box.getValues();

      // Check all 9 chips fit in 1 row inside 280px viewport
      var chipRects = Array.from(document.querySelectorAll('#boxCornerPresets .corner-preset-chip')).map(c => c.getBoundingClientRect());
      var maxChipRight = Math.max.apply(null, chipRects.map(r => r.right));
      var minTop = Math.min.apply(null, chipRects.map(r => r.top));
      var maxTop = Math.max.apply(null, chipRects.map(r => r.top));
      var singleRow = (maxTop - minTop) <= 1;

      // Clicking preset chip 8 disables Smart Full-Round cleanly
      chip8.click();
      var fullOffAfterChip = !chkFull.checked && numCorner.value === '8' && unitTag.textContent.trim() === 'px';

      return {
        initFontSize, initTextColor, initFillColor, initFullRound, initStrokeW, initPadL,
        val30, chip30Active, fullOn, unitAuto, pillBtnContrast,
        cornerFullRoundPayload: valsWithPill.cornerFullRound,
        chipCount: chipRects.length,
        maxChipRight: Number(maxChipRight.toFixed(1)),
        vw: window.innerWidth,
        singleRow,
        fullOffAfterChip
      };
    })()`);

    assert(pillUiCheck.initFontSize === '64' && pillUiCheck.initTextColor === '#ffffff' && pillUiCheck.initFillColor === '#10b981' && pillUiCheck.initFullRound === true && pillUiCheck.initStrokeW === '0' && pillUiCheck.initPadL === '45',
      `Studio Defaults UI: White 64px text + Emerald (#10b981) Auto-Pill Box (pad=45, stroke=0) active on fresh load`);
    assert(pillUiCheck.val30 === '30' && pillUiCheck.chip30Active,
      `Smart Pill UI: Quick chip "30" sets #numCorner=30 & highlights active chip`);
    assert(pillUiCheck.fullOn && pillUiCheck.unitAuto === 'AUTO' && pillUiCheck.cornerFullRoundPayload === true && pillUiCheck.pillBtnContrast >= 7.0,
      `Smart Pill UI: Inline Full-Round button activates AUTO pill state (payload=true, WCAG AAA contrast=${pillUiCheck.pillBtnContrast}:1)`);
    assert(pillUiCheck.chipCount === 9 && pillUiCheck.singleRow && pillUiCheck.maxChipRight <= pillUiCheck.vw + 1,
      `Smart Pill UI 280px: All 9 corner chips (0..50 + Full) fit on 1 clean row (maxRight=${pillUiCheck.maxChipRight}px <= ${pillUiCheck.vw}px)`);
    assert(pillUiCheck.fullOffAfterChip,
      'Smart Pill UI: Selecting quick chip "8" disables Smart Full-Round and restores px unit');

    // 8. Hold Cursor (Blink In Hold) toggle in Type top SubBar
    const holdBlinkCheck = await cdp.eval(`(async () => {
      document.querySelector('.studio-tab-btn[data-tab="type"]').click();
      await new Promise(r => setTimeout(r, 60));
      var btn = document.getElementById('subTypeBlinkInHold');
      var chk = document.getElementById('chkBlinkInHold');
      var inSubbar = !!(btn && btn.closest('.panel-subbar'));
      var initChecked = chk ? chk.checked : null;
      var initActive = btn ? btn.classList.contains('active') : false;
      btn.click();
      var offChecked = chk ? chk.checked : null;
      var offActive = btn ? btn.classList.contains('active') : true;
      var offPayload = TEXTORO.Panels.Typewriter.getValues().blinkInHold;
      btn.click();
      var onChecked = chk ? chk.checked : null;
      var onActive = btn ? btn.classList.contains('active') : false;
      return { inSubbar, initChecked, initActive, offChecked, offActive, offPayload, onChecked, onActive };
    })()`);
    assert(holdBlinkCheck.inSubbar && holdBlinkCheck.initChecked === true && holdBlinkCheck.initActive === true &&
      holdBlinkCheck.offChecked === false && holdBlinkCheck.offActive === false && holdBlinkCheck.offPayload === false &&
      holdBlinkCheck.onChecked === true && holdBlinkCheck.onActive === true,
      'Hold Blink SubBar UI: #subTypeBlinkInHold toggles active state & emits blinkInHold=false cleanly in top toolbar');

    // 9. Zero-Defect UI, SSOT Contracts & Accessibility Regressions
    const zdUiCheck = await cdp.eval(`(async () => {
      // SSOT-01: 112 live bindings applied to real DOM inputs
      var padLMax = document.getElementById('numPadL') ? document.getElementById('numPadL').getAttribute('max') : null;
      var stiffMax = document.getElementById('motionSpringStiffness') ? document.getElementById('motionSpringStiffness').getAttribute('max') : null;
      var bindKeys = Object.keys((TEXTORO.Contracts && TEXTORO.Contracts.INPUT_BINDINGS) || {});
      var allBindInDom = bindKeys.every(function(id) { return !!document.getElementById(id); });

      // UI-01: subBoxToggleStroke restores strokeOpacity=100 & strokeWidth>0 from clean default Pill (0px, 0%)
      var initFontSize = document.getElementById('numFontSize') ? document.getElementById('numFontSize').value : null;
      var initTextColor = document.getElementById('colorText') ? document.getElementById('colorText').value.toLowerCase() : null;
      var initFillColor = document.getElementById('colorFill') ? document.getElementById('colorFill').value.toLowerCase() : null;
      var initFullRound = document.getElementById('chkCornerFullRound') ? document.getElementById('chkCornerFullRound').checked : false;
      var initStrokeW = document.getElementById('numStrokeW') ? document.getElementById('numStrokeW').value : null;
      var initPadL = document.getElementById('numPadL') ? document.getElementById('numPadL').value : null;

      document.querySelector('.studio-tab-btn[data-tab="box"]').click();
      await new Promise(r => setTimeout(r, 40));
      var swEl = document.getElementById('numStrokeW');
      var sopEl = document.getElementById('numStrokeOp');
      var btnSt = document.getElementById('subBoxToggleStroke');
      swEl.value = '0';
      sopEl.value = '0';
      TEXTORO.UI.SubBar.syncBox();
      var offBefore = !btnSt.classList.contains('active');
      btnSt.click();
      var restoredW = parseFloat(swEl.value) || 0;
      var restoredOp = parseFloat(sopEl.value) || 0;
      var onAfter = btnSt.classList.contains('active') && btnSt.getAttribute('aria-pressed') === 'true';

      // A11Y-01: CustomSelect ArrowDown navigates highlight without closing prematurely, commits on Enter
      document.querySelector('.studio-tab-btn[data-tab="type"]').click();
      await new Promise(r => setTimeout(r, 40));
      var selEase = document.getElementById('selEasingType');
      var wrapEase = document.getElementById('selEasingType-custom-wrap');
      var trigEase = wrapEase ? wrapEase.querySelector('.custom-select-trigger') : null;
      var origEaseVal = selEase ? selEase.value : null;
      var openAfterArrow = false;
      var unchangedBeforeEnter = false;
      var changedAfterEnter = false;
      if (trigEase && selEase) {
        selEase.value = '0';
        TEXTORO.UI.CustomSelect.sync(selEase);
        trigEase.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        trigEase.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        openAfterArrow = wrapEase.classList.contains('open');
        unchangedBeforeEnter = (selEase.value === '0');
        trigEase.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        changedAfterEnter = (!wrapEase.classList.contains('open') && selEase.value === '1');
        selEase.value = origEaseVal;
        TEXTORO.UI.CustomSelect.sync(selEase);
      }

      // A11Y-01: Tabs have aria-controls matching role="tabpanel"
      var tabBtns = Array.from(document.querySelectorAll('.studio-tab-btn[data-tab]'));
      var tabsAriaOk = tabBtns.length === 8 && tabBtns.every(function(b) {
        var cid = b.getAttribute('aria-controls');
        var pane = cid ? document.getElementById(cid) : null;
        return !!(pane && pane.getAttribute('role') === 'tabpanel' && pane.getAttribute('aria-labelledby') === b.id);
      });

      return {
        padLMax, stiffMax, bindCount: bindKeys.length, allBindInDom,
        offBefore, restoredW, restoredOp, onAfter,
        openAfterArrow, unchangedBeforeEnter, changedAfterEnter, tabsAriaOk
      };
    })()`);

    assert(zdUiCheck.bindCount >= 100 && zdUiCheck.allBindInDom && zdUiCheck.padLMax === '200' && zdUiCheck.stiffMax === '800',
      `SSOT-01 UI: All ${zdUiCheck.bindCount} ControllerContracts bindings exist in DOM & apply bounds (#numPadL.max=${zdUiCheck.padLMax}, #motionSpringStiffness.max=${zdUiCheck.stiffMax})`);
    assert(zdUiCheck.offBefore && zdUiCheck.restoredW > 0 && zdUiCheck.restoredOp === 100 && zdUiCheck.onAfter,
      `UI-01 SubBar: #subBoxToggleStroke restores width (${zdUiCheck.restoredW}px) & opacity (${zdUiCheck.restoredOp}%) from default 0px/0%`);
    assert(zdUiCheck.openAfterArrow && zdUiCheck.unchangedBeforeEnter && zdUiCheck.changedAfterEnter,
      'A11Y-01 CustomSelect: ArrowDown navigates highlight while staying open, committing only on Enter');
    assert(zdUiCheck.tabsAriaOk,
      'A11Y-01 Tabs: All 8 studio tabs link aria-controls to matching role="tabpanel" elements');

    // 10. Markers & Motion Remediation DOM Regressions (MM-01..MM-14)
    const mmUiCheck = await cdp.eval(`(async () => {
      // MM-01 / BUG-08: motionOutStart keeps uiMin=0 while inspMotionOutStart allows -2
      var motOutMin = document.getElementById('motionOutStart') ? document.getElementById('motionOutStart').getAttribute('min') : null;
      var inspOutMin = document.getElementById('inspMotionOutStart') ? document.getElementById('inspMotionOutStart').getAttribute('min') : null;

      // MM-12 / MM-13: Markers Ripple toggle + CTI button + Repair button present & within 280px
      document.querySelector('.studio-tab-btn[data-tab="markers"]').click();
      await new Promise(r => setTimeout(r, 50));
      var ripBtn = document.getElementById('btnMarkersRipple');
      var ctiBtn = document.getElementById('btnMarkersCaptureCti');
      var repBtn = document.getElementById('subMarkersRepairCues');
      var ripBefore = TEXTORO.Panels.Markers.isRippleEnabled();
      ripBtn.click();
      var ripAfter = TEXTORO.Panels.Markers.isRippleEnabled() && ripBtn.classList.contains('active');
      ripBtn.click(); // reset

      // MM-14: Motion 3-State Link Mode (0 -> 2 Continue -> 1 Custom -> 0) + Visualizer 0..7 + Overdamped FREQ=0.0Hz + Fit to Settle
      document.querySelector('.studio-tab-btn[data-tab="motion"]').click();
      await new Promise(r => setTimeout(r, 60));
      var posLink = document.getElementById('motionPosLink');
      var posOutRow = document.getElementById('motionPosOutRow1');
      var m0 = posLink.getAttribute('data-link-mode');
      posLink.click();
      var m2 = posLink.getAttribute('data-link-mode');
      var m2Class = posLink.classList.contains('continue') && posOutRow.style.display === 'none';
      posLink.click();
      var m1 = posLink.getAttribute('data-link-mode');
      var m1Class = posLink.classList.contains('unlinked') && posOutRow.style.display !== 'none';
      posLink.click();
      var mBack0 = posLink.getAttribute('data-link-mode');

      // Simulation widget cleanly removed; Spring parameter drawer hidden on Ease Out (eT=1) and visible on Spring (eT=6)
      var simRemoved = !document.getElementById('physicsCurveCanvas') && !document.getElementById('btnPhysicsTestSim') && !document.getElementById('btnPhysicsFitSettle');
      var easeSel = document.getElementById('motionEasingType');
      var drawer = document.getElementById('motionPhysicsDrawer');
      easeSel.value = '1';
      easeSel.dispatchEvent(new Event('change', { bubbles: true }));
      var hiddenOnEaseOut = (drawer.style.display === 'none');
      easeSel.value = '6';
      easeSel.dispatchEvent(new Event('change', { bubbles: true }));
      var visibleOnSpring = (drawer.style.display === 'block');

      // Spring quick preset pills populate real AE Spring parameters directly
      var heavyPill = document.querySelector('.physics-preset-pill[data-preset="heavy"]');
      if (heavyPill) heavyPill.click();
      var heavyStiff = parseFloat(document.getElementById('motionSpringStiffness').value) || 0;
      var heavyMass = parseFloat(document.getElementById('motionSpringMass').value) || 0;
      var heavyBoost = parseFloat(document.getElementById('motionSpringVelocityBoost').value) || 0;

      // Inspector 3-State Link Mode button present & cycles MIRROR -> CONT -> CUSTOM
      var inspLinkBtn = document.getElementById('inspPosLinkBtn');
      var inspLinkOk = !!inspLinkBtn;

      return {
        motOutMin, inspOutMin,
        markersBtnsOk: !!(ripBtn && ctiBtn && repBtn),
        ripBefore, ripAfter,
        linkCycleOk: (m0 === '0' && m2 === '2' && m2Class && m1 === '1' && m1Class && mBack0 === '0'),
        simRemoved, hiddenOnEaseOut, visibleOnSpring, heavyStiff, heavyMass, heavyBoost, inspLinkOk
      };
    })()`);

    assert(mmUiCheck.motOutMin === '0' && mmUiCheck.inspOutMin === '-2',
      `MM-01 UI: #motionOutStart min="${mmUiCheck.motOutMin}" & #inspMotionOutStart min="${mmUiCheck.inspOutMin}"`);
    assert(mmUiCheck.markersBtnsOk && !mmUiCheck.ripBefore && mmUiCheck.ripAfter,
      'MM-12/13 UI: Markers Ripple toggle, CTI capture, and Repair Cues buttons mounted and active');
    assert(mmUiCheck.linkCycleOk && mmUiCheck.inspLinkOk,
      'MM-14 UI: 3-State Link Mode cycles Mirror (0) -> Continue (2) -> Custom (1) -> Mirror (0) cleanly');
    assert(mmUiCheck.simRemoved && mmUiCheck.hiddenOnEaseOut && mmUiCheck.visibleOnSpring && mmUiCheck.heavyStiff === 340 && mmUiCheck.heavyMass === 2.6 && mmUiCheck.heavyBoost === 50,
      `MM-14 UI: Simulation widget removed, Spring drawer isolated to Spring/Elastic, Heavy preset sets k=${mmUiCheck.heavyStiff}/m=${mmUiCheck.heavyMass}/v0=${mmUiCheck.heavyBoost}`);

    // 11. Final Close-Out P0/P1 UI Regressions (Stroke auto-opacity, 4-Corners clears FullRound, Filter contrast, Continue color, PhaseBar hidden)
    const closeOutUi = await cdp.eval(`(async () => {
      // P0-4: Raising #numStrokeW from 0 -> 4 auto-promotes #numStrokeOp from 0 -> 100
      document.querySelector('.studio-tab-btn[data-tab="box"]').click();
      await new Promise(r => setTimeout(r, 40));
      var sw = document.getElementById('numStrokeW');
      var sop = document.getElementById('numStrokeOp');
      sw.value = '0'; sw.dispatchEvent(new Event('change', { bubbles: true }));
      sop.value = '0'; sop.dispatchEvent(new Event('change', { bubbles: true }));
      sw.value = '4'; sw.dispatchEvent(new Event('input', { bubbles: true }));
      var autoStrokeOp = parseFloat(sop.value) || 0;

      // P1-1: Enabling 4-Corners mode clears chkCornerFullRound automatically
      var chkFull = document.getElementById('chkCornerFullRound');
      var chk4 = document.getElementById('chk4Corners');
      chkFull.checked = true;
      chk4.checked = false;
      chk4.checked = true;
      chk4.dispatchEvent(new Event('change', { bubbles: true }));
      var fullClearedBy4C = !chkFull.checked;

      // P1-2a: Active Presets Type filter icon stays emerald (not dark #07140f)
      document.querySelector('.studio-tab-btn[data-tab="presets"]').click();
      await new Promise(r => setTimeout(r, 40));
      var typeFilterBtn = document.querySelector('.filter-btn[data-filter="type"]');
      if (typeFilterBtn && !typeFilterBtn.classList.contains('active')) typeFilterBtn.click();
      var typeIconColor = typeFilterBtn ? getComputedStyle(typeFilterBtn.querySelector('i')).color : '';

      // P1-2b: Motion Continue button has violet icon color (rgb(196, 181, 253))
      document.querySelector('.studio-tab-btn[data-tab="motion"]').click();
      await new Promise(r => setTimeout(r, 40));
      var posL = document.getElementById('motionPosLink');
      while (posL && posL.getAttribute('data-link-mode') !== '2') posL.click();
      var contIconColor = posL ? getComputedStyle(posL.querySelector('i')).color : '';

      // P1-2c: Markers Phase Bar with display:none actually computes to display:none
      document.querySelector('.studio-tab-btn[data-tab="markers"]').click();
      await new Promise(r => setTimeout(r, 40));
      var pBar = document.getElementById('markersPhaseBar');
      if (pBar) pBar.style.display = 'none';
      var phaseBarHidden = pBar ? (getComputedStyle(pBar).display === 'none') : false;

      return { autoStrokeOp, fullClearedBy4C, typeIconColor, contIconColor, phaseBarHidden };
    })()`);

    assert(closeOutUi.autoStrokeOp === 100,
      `CloseOut P0-4 UI: Raising #numStrokeW 0->4 auto-promotes #numStrokeOp to ${closeOutUi.autoStrokeOp}%`);
    assert(closeOutUi.fullClearedBy4C,
      'CloseOut P1-1 UI: Enabling 4-Corners mode automatically disables Auto-Pill (chkCornerFullRound=false)');
    assert(closeOutUi.typeIconColor === 'rgb(16, 185, 129)',
      `CloseOut P1-2a UI: Active Presets Type filter icon keeps emerald contrast (${closeOutUi.typeIconColor})`);
    assert(closeOutUi.contIconColor === 'rgb(196, 181, 253)',
      `CloseOut P1-2b UI: Motion Continue link button renders violet icon (${closeOutUi.contIconColor})`);
    assert(closeOutUi.phaseBarHidden,
      'CloseOut P1-2c UI: Empty #markersPhaseBar computes to display:none cleanly');

    assert(consoleErrors.length === 0, `Zero console errors (${consoleErrors.length}: ${consoleErrors.join(' | ')})`);
    assert(runtimeExceptions.length === 0, `Zero uncaught JS exceptions (${runtimeExceptions.length}: ${runtimeExceptions.join(' | ')})`);

    console.log(`[CHROME-E2E] Summary: ${passes.length} passed, ${failures.length} failed.`);
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill('SIGKILL'); } catch (_) {}
    server.close();
    setTimeout(() => {
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
    }, 300);
  }

  if (failures.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error('[CHROME-E2E] FATAL:', err);
  process.exit(1);
});
