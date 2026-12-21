/**
 * TEXTORO - MOGRT Builder Panel Module (Essential Graphics Studio)
 * واجهة بناء واختيار خصائص وتصدير قوالب الموغرت (.mogrt)
 * @version 1.1.0
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Mogrt = (function() {
    'use strict';

    var state = {
        compData: null,
        selectedLayerIndices: {},   // { layerIndex: true }
        selectedControls: {},       // { "layerIdx|ctrlId": true }
        customLabels: {},           // { "layerIdx|ctrlId": "Custom Premiere Label" }
        collapsedGroups: {},        // { "text"|"box"|"motion": true }
        activeBundle: 'standard',   // 'essential' | 'standard' | 'pro' | 'custom' | 'none'
        cleanClone: true,
        regionsEnabled: false,
        regionsDirty: false,
        templateNameDirty: false,
        busy: false
    };

    var GROUP_META = [
        { key: 'text',   title: 'TEXT & TYPEWRITER',  dotClass: 'mogrt-dot-text',   chipClass: 'mogrt-chip-text' },
        { key: 'box',    title: 'BOX SHAPE',          dotClass: 'mogrt-dot-box',    chipClass: 'mogrt-chip-box' },
        { key: 'motion', title: 'MOTION & TRANSFORM', dotClass: 'mogrt-dot-motion', chipClass: 'mogrt-chip-motion' }
    ];

    function ctrlKey(layerIndex, ctrlId) {
        return String(layerIndex) + '|' + String(ctrlId);
    }

    function setStatus(type, msg) {
        if (TEXTORO.UI && TEXTORO.UI.StatusBar && typeof TEXTORO.UI.StatusBar[type] === 'function') {
            TEXTORO.UI.StatusBar[type](msg);
        }
    }

    function clearEl(el) {
        while (el && el.firstChild) el.removeChild(el.firstChild);
    }

    function setNumVal(id, val) {
        var el = document.getElementById(id);
        if (!el) return;
        var n = Number(val);
        el.value = isFinite(n) ? Number(n.toFixed(2)) : 0;
    }

    function getNumVal(id, fallback) {
        var el = document.getElementById(id);
        if (!el) return fallback;
        var n = parseFloat(el.value);
        return isFinite(n) ? n : fallback;
    }

    function getSelectedLayersList() {
        if (!state.compData || !Array.isArray(state.compData.layers)) return [];
        return state.compData.layers.filter(function(l) {
            return !!state.selectedLayerIndices[l.index];
        });
    }

    function getVisibleControls() {
        var layers = getSelectedLayersList();
        var multi = layers.length > 1;
        var list = [];
        for (var i = 0; i < layers.length; i++) {
            var lyr = layers[i];
            var ctrls = Array.isArray(lyr.controls) ? lyr.controls : [];
            var prefix = multi ? (lyr.name + ' - ') : '';
            for (var c = 0; c < ctrls.length; c++) {
                var item = ctrls[c];
                list.push({
                    key: ctrlKey(lyr.index, item.id),
                    layerIndex: lyr.index,
                    layerName: lyr.name,
                    id: item.id,
                    group: item.group,
                    kind: item.kind,
                    effectName: item.effectName,
                    label: multi ? (item.label + ' (' + lyr.index + ')') : item.label,
                    baseLabel: item.label,
                    defaultEgpLabel: prefix + item.defaultEgpLabel,
                    bundle: item.bundle,
                    alreadyInEgp: !!item.alreadyInEgp
                });
            }
        }
        return list;
    }

    function isBundleMatch(itemBundle, targetBundle) {
        if (targetBundle === 'none') return false;
        if (targetBundle === 'pro') return true;
        if (targetBundle === 'standard') return itemBundle === 'essential' || itemBundle === 'standard';
        if (targetBundle === 'essential') return itemBundle === 'essential';
        return false;
    }

    function applyBundle(bundleName, silent) {
        state.activeBundle = bundleName;
        var visible = getVisibleControls();
        var nextSel = {};
        for (var i = 0; i < visible.length; i++) {
            if (isBundleMatch(visible[i].bundle, bundleName)) {
                nextSel[visible[i].key] = true;
            }
        }
        state.selectedControls = nextSel;
        updateBundleButtonsUI();
        renderControlsPicker();
        updateSummaryPill();
        if (!silent) {
            var count = Object.keys(state.selectedControls).length;
            setStatus('info', 'MOGRT bundle "' + bundleName + '" (' + count + ' controls)');
        }
    }

    function updateBundleButtonsUI() {
        var map = {
            essential: 'subMogrtBundleEssential',
            standard: 'subMogrtBundleStandard',
            pro: 'subMogrtBundlePro',
            none: 'subMogrtBundleClear'
        };
        Object.keys(map).forEach(function(k) {
            var btn = document.getElementById(map[k]);
            if (btn) btn.classList.toggle('active', state.activeBundle === k);
        });
    }

    function updateSummaryPill() {
        var pill = document.getElementById('mogrtSummaryPill');
        if (!pill) return;
        var visible = getVisibleControls();
        var selCount = 0;
        for (var i = 0; i < visible.length; i++) {
            if (state.selectedControls[visible[i].key]) selCount++;
        }
        var egpCount = (state.compData && typeof state.compData.egpCount === 'number') ? state.compData.egpCount : 0;
        pill.textContent = selCount + ' SEL \u00B7 ' + egpCount + ' EGP';
    }

    function renderTargetLayers() {
        var wrap = document.getElementById('mogrtLayersList');
        if (!wrap) return;
        clearEl(wrap);

        var layers = (state.compData && Array.isArray(state.compData.layers)) ? state.compData.layers : [];
        if (layers.length === 0) {
            var empty = document.createElement('div');
            empty.className = 'mogrt-empty-state';
            empty.textContent = 'No text layers found in active composition.';
            wrap.appendChild(empty);
            return;
        }

        layers.forEach(function(lyr) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mogrt-layer-chip';
            if (state.selectedLayerIndices[lyr.index]) btn.classList.add('active');
            btn.setAttribute('title', 'Layer #' + lyr.index + ': ' + lyr.name + (lyr.locked ? ' (Locked)' : ''));

            var nameSpan = document.createElement('span');
            nameSpan.className = 'mogrt-layer-name';
            nameSpan.textContent = lyr.displayName || lyr.name;
            btn.appendChild(nameSpan);

            var badges = document.createElement('span');
            badges.className = 'mogrt-layer-badges';
            if (lyr.hasT) {
                var bt = document.createElement('span');
                bt.className = 'mogrt-mod-tag mogrt-mod-t';
                bt.textContent = 'T';
                badges.appendChild(bt);
            }
            if (lyr.hasB) {
                var bb = document.createElement('span');
                bb.className = 'mogrt-mod-tag mogrt-mod-b';
                bb.textContent = 'B';
                badges.appendChild(bb);
            }
            if (lyr.hasM) {
                var bm = document.createElement('span');
                bm.className = 'mogrt-mod-tag mogrt-mod-m';
                bm.textContent = 'M';
                badges.appendChild(bm);
            }
            if (badges.childNodes.length > 0) btn.appendChild(badges);

            btn.addEventListener('click', function() {
                if (state.selectedLayerIndices[lyr.index]) {
                    delete state.selectedLayerIndices[lyr.index];
                } else {
                    state.selectedLayerIndices[lyr.index] = true;
                }
                // Re-apply current bundle cleanly if not custom
                if (state.activeBundle !== 'custom') {
                    applyBundle(state.activeBundle, true);
                } else {
                    renderControlsPicker();
                    updateSummaryPill();
                }
                renderTargetLayers();
            });

            wrap.appendChild(btn);
        });
    }

    function openRenameModal(item) {
        if (!TEXTORO.UI || !TEXTORO.UI.Modals || typeof TEXTORO.UI.Modals.showInput !== 'function') return;
        var current = state.customLabels[item.key] || item.defaultEgpLabel;
        TEXTORO.UI.Modals.showInput({
            title: 'PREMIERE PRO LABEL',
            label: 'Display Name (' + item.baseLabel + '):',
            value: current,
            placeholder: item.defaultEgpLabel,
            onOK: function(val) {
                var cleaned = String(val || '').trim();
                if (!cleaned || cleaned === item.defaultEgpLabel) {
                    delete state.customLabels[item.key];
                } else {
                    state.customLabels[item.key] = cleaned;
                }
                renderControlsPicker();
                setStatus('info', 'MOGRT label updated: ' + (state.customLabels[item.key] || item.defaultEgpLabel));
            }
        });
    }

    function renderControlsPicker() {
        var container = document.getElementById('mogrtControlsContainer');
        if (!container) return;
        clearEl(container);

        var visible = getVisibleControls();
        if (visible.length === 0) {
            var empty = document.createElement('div');
            empty.className = 'mogrt-empty-state';
            empty.textContent = 'Select a target text layer above to choose MOGRT controls.';
            container.appendChild(empty);
            return;
        }

        GROUP_META.forEach(function(meta) {
            var items = visible.filter(function(it) { return it.group === meta.key; });
            if (items.length === 0) return;

            var selInGroup = 0;
            for (var i = 0; i < items.length; i++) {
                if (state.selectedControls[items[i].key]) selInGroup++;
            }

            var groupEl = document.createElement('div');
            groupEl.className = 'mogrt-group';
            if (state.collapsedGroups[meta.key]) groupEl.classList.add('is-collapsed');

            // Group header
            var header = document.createElement('div');
            header.className = 'mogrt-group-header';

            var titleBtn = document.createElement('button');
            titleBtn.type = 'button';
            titleBtn.className = 'mogrt-group-title-btn';
            var caret = document.createElement('i');
            caret.className = state.collapsedGroups[meta.key] ? 'ph-bold ph-caret-right' : 'ph-bold ph-caret-down';
            titleBtn.appendChild(caret);
            var dot = document.createElement('span');
            dot.className = 'mogrt-dot ' + meta.dotClass;
            titleBtn.appendChild(dot);
            var titleTxt = document.createElement('span');
            titleTxt.textContent = meta.title;
            titleBtn.appendChild(titleTxt);
            titleBtn.addEventListener('click', function() {
                state.collapsedGroups[meta.key] = !state.collapsedGroups[meta.key];
                renderControlsPicker();
            });
            header.appendChild(titleBtn);

            var actions = document.createElement('div');
            actions.className = 'mogrt-group-actions';

            var countEl = document.createElement('span');
            countEl.className = 'mogrt-group-count';
            countEl.textContent = '(' + selInGroup + '/' + items.length + ')';
            actions.appendChild(countEl);

            var allSelected = (selInGroup === items.length);
            var toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'mogrt-group-toggle-btn';
            toggleBtn.textContent = allSelected ? 'NONE' : 'ALL';
            toggleBtn.setAttribute('title', allSelected ? ('Deselect all ' + meta.title) : ('Select all ' + meta.title));
            toggleBtn.addEventListener('click', function() {
                state.activeBundle = 'custom';
                for (var k = 0; k < items.length; k++) {
                    if (allSelected) delete state.selectedControls[items[k].key];
                    else state.selectedControls[items[k].key] = true;
                }
                updateBundleButtonsUI();
                renderControlsPicker();
                updateSummaryPill();
            });
            actions.appendChild(toggleBtn);

            header.appendChild(actions);
            groupEl.appendChild(header);

            // 2-Column Color-Coded Industrial Slate Chips Grid
            var grid = document.createElement('div');
            grid.className = 'mogrt-chips-grid';

            items.forEach(function(item) {
                var isSelected = !!state.selectedControls[item.key];
                var customName = state.customLabels[item.key] || '';
                var displayEgp = customName || item.defaultEgpLabel;

                var chip = document.createElement('div');
                chip.className = 'mogrt-chip ' + meta.chipClass;
                if (isSelected) chip.classList.add('is-selected');
                if (customName) chip.classList.add('is-renamed');
                chip.setAttribute('role', 'checkbox');
                chip.setAttribute('aria-checked', isSelected ? 'true' : 'false');
                chip.setAttribute('tabindex', '0');
                chip.setAttribute('title', item.baseLabel + ' \u2192 Premiere: "' + displayEgp + '"' + (item.alreadyInEgp ? ' (Already in EGP)' : ''));

                var left = document.createElement('span');
                left.className = 'mogrt-chip-left';
                var cDot = document.createElement('span');
                cDot.className = 'mogrt-dot ' + meta.dotClass;
                left.appendChild(cDot);

                var lbl = document.createElement('span');
                lbl.className = 'mogrt-chip-label';
                lbl.textContent = customName || item.label;
                left.appendChild(lbl);

                if (customName) {
                    var cMark = document.createElement('span');
                    cMark.className = 'mogrt-chip-custom-dot';
                    left.appendChild(cMark);
                }
                chip.appendChild(left);

                var right = document.createElement('span');
                right.className = 'mogrt-chip-right';

                var renameBtn = document.createElement('button');
                renameBtn.type = 'button';
                renameBtn.className = 'mogrt-chip-rename';
                renameBtn.setAttribute('title', 'Rename label in Premiere Pro');
                var pen = document.createElement('i');
                pen.className = 'ph-bold ph-pencil-simple';
                renameBtn.appendChild(pen);
                renameBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    openRenameModal(item);
                });
                right.appendChild(renameBtn);

                var chk = document.createElement('span');
                chk.className = 'mogrt-chip-check';
                var chkIco = document.createElement('i');
                chkIco.className = 'ph-bold ph-check';
                chk.appendChild(chkIco);
                right.appendChild(chk);

                chip.appendChild(right);

                function toggleChip() {
                    state.activeBundle = 'custom';
                    if (state.selectedControls[item.key]) {
                        delete state.selectedControls[item.key];
                    } else {
                        state.selectedControls[item.key] = true;
                    }
                    updateBundleButtonsUI();
                    renderControlsPicker();
                    updateSummaryPill();
                }

                chip.addEventListener('click', toggleChip);
                chip.addEventListener('keydown', function(e) {
                    if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        toggleChip();
                    }
                });

                grid.appendChild(chip);
            });

            groupEl.appendChild(grid);
            container.appendChild(groupEl);
        });
    }

    function renderPreflight() {
        var listEl = document.getElementById('mogrtPreflightList');
        var fixBtn = document.getElementById('btnMogrtAutoFix');
        if (!listEl) return;
        clearEl(listEl);

        var pf = (state.compData && state.compData.preflight) ? state.compData.preflight : null;
        if (!pf) {
            var empty = document.createElement('div');
            empty.className = 'mogrt-empty-state';
            empty.textContent = 'Open a composition to run MOGRT preflight audit.';
            listEl.appendChild(empty);
            if (fixBtn) fixBtn.style.display = 'none';
            return;
        }

        var rows = [
            {
                label: 'Live Text Editable',
                status: pf.liveTextOk ? 'ok' : 'warn',
                badge: pf.liveTextOk ? 'READY' : (pf.liveTextIssues.length + ' OFF'),
                tip: pf.liveTextOk ? 'All Typewriter layers have Live Text == 1' : 'Enable Live Text == 1 so Premiere editors can change text'
            },
            {
                label: 'Expression Engine & Health',
                status: (pf.exprErrorsOk && pf.engineJsOk) ? 'ok' : (!pf.exprErrorsOk ? 'err' : 'warn'),
                badge: !pf.exprErrorsOk ? (pf.totalExprErrors + ' ERR') : (pf.engineJsOk ? 'JS OK' : 'LEGACY'),
                tip: !pf.exprErrorsOk ? (pf.exprErrorDetails || []).join(' | ') : ('Engine: ' + (state.compData.expressionEngine || 'javascript-1.0'))
            },
            {
                label: 'Dormant Animators',
                status: pf.dormantAnimatorsOk ? 'ok' : 'warn',
                badge: pf.dormantAnimatorsOk ? 'READY' : 'PARTIAL',
                tip: 'Cursor Blink and Type Blur animators ready for live toggle in Premiere Pro'
            },
            {
                label: 'Arabic RTL / Universal',
                status: pf.rtlOk ? 'ok' : 'warn',
                badge: pf.rtlOk ? 'READY' : (pf.rtlIssues.length + ' FIX'),
                tip: pf.rtlOk ? 'Universal Type Engine & RTL verified' : 'Arabic layer requires Universal Type Engine + RTL direction'
            }
        ];

        rows.forEach(function(r) {
            var row = document.createElement('div');
            row.className = 'mogrt-preflight-row ' + (r.status === 'ok' ? 'mogrt-pf-ok' : (r.status === 'err' ? 'mogrt-pf-err' : 'mogrt-pf-warn'));
            row.setAttribute('title', r.tip);

            var left = document.createElement('span');
            left.className = 'mogrt-preflight-left';
            var ico = document.createElement('i');
            ico.className = 'mogrt-pf-icon ph-bold ' + (r.status === 'ok' ? 'ph-check-circle' : (r.status === 'err' ? 'ph-x-circle' : 'ph-warning-circle'));
            left.appendChild(ico);
            var txt = document.createElement('span');
            txt.textContent = r.label;
            left.appendChild(txt);
            row.appendChild(left);

            var badge = document.createElement('span');
            badge.className = 'mogrt-pf-badge';
            badge.textContent = r.badge;
            row.appendChild(badge);

            listEl.appendChild(row);
        });

        if (fixBtn) {
            fixBtn.style.display = pf.canAutoFix ? 'inline-flex' : 'none';
        }
    }

    function syncRegionsFromComp(useSuggestedOnly) {
        if (!state.compData) return;
        var ex = state.compData.existingRegions || {};
        var sug = state.compData.suggestedRegions || {};
        var chk = document.getElementById('chkMogrtRegions');

        if (!useSuggestedOnly && (ex.hasIntro || ex.hasOutro)) {
            state.regionsEnabled = true;
            setNumVal('mogrtIntroStart', ex.introStart || 0);
            setNumVal('mogrtIntroEnd', ex.introEnd || 0);
            setNumVal('mogrtOutroStart', ex.outroStart || 0);
            setNumVal('mogrtOutroEnd', ex.outroEnd || 0);
        } else if (sug.hasMarkers) {
            if (useSuggestedOnly) state.regionsEnabled = true;
            setNumVal('mogrtIntroStart', sug.introStart || 0);
            setNumVal('mogrtIntroEnd', sug.introEnd || 0);
            setNumVal('mogrtOutroStart', sug.outroStart || 0);
            setNumVal('mogrtOutroEnd', sug.outroEnd || 0);
        } else {
            setNumVal('mogrtIntroStart', 0);
            setNumVal('mogrtIntroEnd', 0);
            setNumVal('mogrtOutroStart', 0);
            setNumVal('mogrtOutroEnd', 0);
        }

        if (chk) chk.checked = !!state.regionsEnabled;
        updateRegionsDisabledUI();
    }

    function updateRegionsDisabledUI() {
        var box = document.getElementById('mogrtRegionsInputs');
        if (box) box.classList.toggle('is-disabled', !state.regionsEnabled);
    }

    function collectControlsPayload() {
        var visible = getVisibleControls();
        var out = [];
        for (var i = 0; i < visible.length; i++) {
            var it = visible[i];
            if (!state.selectedControls[it.key]) continue;
            out.push({
                layerIndex: it.layerIndex,
                kind: it.kind,
                effectName: it.effectName,
                label: it.baseLabel,
                egpLabel: state.customLabels[it.key] || it.defaultEgpLabel
            });
        }
        return out;
    }

    function collectRegionsPayload() {
        return {
            enabled: !!state.regionsEnabled,
            introStart: getNumVal('mogrtIntroStart', 0),
            introEnd: getNumVal('mogrtIntroEnd', 0),
            outroStart: getNumVal('mogrtOutroStart', 0),
            outroEnd: getNumVal('mogrtOutroEnd', 0)
        };
    }

    function getTemplateName() {
        var el = document.getElementById('mogrtTemplateName');
        var v = el ? String(el.value || '').trim() : '';
        if (v) return v;
        return (state.compData && state.compData.templateName) ? state.compData.templateName : 'TEXTORO_Template';
    }

    /**
     * Refresh active comp & TEXTORO layers from After Effects
     */
    function refresh(silent) {
        if (!TEXTORO.HostBridge) return;
        TEXTORO.HostBridge.run('inspectCompForMogrt', { forceReload: !silent }, function(res) {
            if (!res || !res.success || !res.data) {
                state.compData = null;
                renderTargetLayers();
                renderControlsPicker();
                renderPreflight();
                updateSummaryPill();
                if (!silent) setStatus('warn', (res && res.error) ? res.error : 'No active composition');
                return;
            }

            var prevCompName = state.compData ? state.compData.compName : '';
            var compChanged = (prevCompName !== res.data.compName);
            state.compData = res.data;

            // Populate template name when comp changes or untouched
            var nameInput = document.getElementById('mogrtTemplateName');
            if (nameInput && (compChanged || !state.templateNameDirty || !nameInput.value.trim())) {
                nameInput.value = res.data.templateName || res.data.compName || 'TEXTORO_Template';
                state.templateNameDirty = false;
            }

            // Initialize target layer selection: prefer AE-selected text layers, else TEXTORO layers, else first text layer
            var layers = Array.isArray(res.data.layers) ? res.data.layers : [];
            var nextLayerSel = {};
            var anySelected = false;
            for (var i = 0; i < layers.length; i++) {
                if (layers[i].selected) {
                    nextLayerSel[layers[i].index] = true;
                    anySelected = true;
                }
            }
            if (!anySelected) {
                for (var j = 0; j < layers.length; j++) {
                    if (layers[j].isTextoro) {
                        nextLayerSel[layers[j].index] = true;
                        anySelected = true;
                    }
                }
            }
            if (!anySelected && layers.length > 0) {
                nextLayerSel[layers[0].index] = true;
            }
            state.selectedLayerIndices = nextLayerSel;

            if (compChanged || !state.regionsDirty) {
                syncRegionsFromComp(false);
            }

            if (compChanged || state.activeBundle !== 'custom') {
                applyBundle(state.activeBundle === 'custom' ? 'standard' : state.activeBundle, true);
            } else {
                renderControlsPicker();
                updateSummaryPill();
            }

            renderTargetLayers();
            renderPreflight();
            if (!silent) {
                setStatus('info', 'MOGRT scanned: ' + layers.length + ' text layer(s)');
            }
        });
    }

    function autoFix() {
        if (state.busy) return;
        state.busy = true;
        var indices = Object.keys(state.selectedLayerIndices).map(function(k) { return parseInt(k, 10); });
        TEXTORO.HostBridge.run('autoFixMogrtReadiness', { layerIndices: indices }, function(res) {
            state.busy = false;
            if (!res || !res.success) {
                setStatus('error', (res && res.error) ? res.error : 'Auto-fix failed');
                return;
            }
            setStatus('success', 'MOGRT readiness fixed!');
            refresh(true);
        });
    }

    function pushToEgp() {
        if (state.busy) return;
        var controls = collectControlsPayload();
        if (controls.length === 0) {
            setStatus('warn', 'Select at least one property chip first');
            return;
        }
        state.busy = true;
        setStatus('info', 'Pushing ' + controls.length + ' control(s) to Essential Graphics...');
        TEXTORO.HostBridge.run('pushToEssentialGraphics', {
            templateName: getTemplateName(),
            controls: controls,
            protectedRegions: collectRegionsPayload(),
            openPanel: true
        }, function(res) {
            state.busy = false;
            if (!res || !res.success) {
                setStatus('error', (res && res.error) ? res.error : 'Push to EGP failed');
                return;
            }
            setStatus('success', res.message || ('Pushed ' + controls.length + ' controls to EGP'));
            refresh(true);
        });
    }

    function exportMogrt() {
        if (state.busy) return;
        var controls = collectControlsPayload();
        if (controls.length === 0) {
            setStatus('warn', 'Select at least one property chip before exporting');
            return;
        }
        state.busy = true;
        setStatus('info', 'Exporting clean .MOGRT template...');
        TEXTORO.HostBridge.run('exportCleanMogrt', {
            templateName: getTemplateName(),
            controls: controls,
            protectedRegions: collectRegionsPayload(),
            cleanClone: state.cleanClone
        }, function(res) {
            state.busy = false;
            if (!res) {
                setStatus('error', 'MOGRT export failed');
                return;
            }
            if (res.cancelled) {
                setStatus('info', 'MOGRT export cancelled');
                return;
            }
            if (!res.success) {
                setStatus('error', res.error || 'MOGRT export failed');
                return;
            }
            var kb = (res.data && res.data.fileSize) ? (' (' + Math.max(1, Math.round(res.data.fileSize / 1024)) + ' KB)') : '';
            setStatus('success', (res.message || 'MOGRT exported') + kb);
            refresh(true);
        });
    }

    function openEgp() {
        TEXTORO.HostBridge.run('openEssentialGraphics', null, function(res) {
            if (!res || !res.success) {
                setStatus('warn', (res && res.error) ? res.error : 'Could not open Essential Graphics');
            } else {
                setStatus('info', 'Opened Essential Graphics panel');
            }
        });
    }

    function bindEvents() {
        var bEss = document.getElementById('subMogrtBundleEssential');
        var bStd = document.getElementById('subMogrtBundleStandard');
        var bPro = document.getElementById('subMogrtBundlePro');
        var bClr = document.getElementById('subMogrtBundleClear');
        var bRef = document.getElementById('subMogrtRefresh');
        var bEgp = document.getElementById('subMogrtOpenEgp');

        if (bEss) bEss.addEventListener('click', function() { applyBundle('essential', false); });
        if (bStd) bStd.addEventListener('click', function() { applyBundle('standard', false); });
        if (bPro) bPro.addEventListener('click', function() { applyBundle('pro', false); });
        if (bClr) bClr.addEventListener('click', function() { applyBundle('none', false); });
        if (bRef) bRef.addEventListener('click', function() { refresh(false); });
        if (bEgp) bEgp.addEventListener('click', openEgp);

        var nameInput = document.getElementById('mogrtTemplateName');
        if (nameInput) {
            nameInput.addEventListener('input', function() {
                state.templateNameDirty = true;
            });
        }

        var btnCleanClone = document.getElementById('btnMogrtCleanClone');
        if (btnCleanClone) {
            btnCleanClone.classList.toggle('active', state.cleanClone);
            btnCleanClone.addEventListener('click', function() {
                state.cleanClone = !state.cleanClone;
                btnCleanClone.classList.toggle('active', state.cleanClone);
                setStatus('info', state.cleanClone ? 'Clean Clone Export: ON (isolated .mogrt)' : 'Clean Clone Export: OFF (direct comp export)');
            });
        }

        var chkRegions = document.getElementById('chkMogrtRegions');
        if (chkRegions) {
            chkRegions.addEventListener('change', function() {
                state.regionsEnabled = !!chkRegions.checked;
                state.regionsDirty = true;
                updateRegionsDisabledUI();
            });
        }

        var btnSyncRegions = document.getElementById('btnMogrtSyncMarkers');
        if (btnSyncRegions) {
            btnSyncRegions.addEventListener('click', function() {
                syncRegionsFromComp(true);
                state.regionsDirty = true;
                setStatus('info', 'Protected regions synced from TEXTORO markers');
            });
        }

        ['mogrtIntroStart', 'mogrtIntroEnd', 'mogrtOutroStart', 'mogrtOutroEnd'].forEach(function(id) {
            var el = document.getElementById(id);
            if (el) {
                el.addEventListener('change', function() { state.regionsDirty = true; });
            }
        });

        var btnAutoFix = document.getElementById('btnMogrtAutoFix');
        if (btnAutoFix) btnAutoFix.addEventListener('click', autoFix);
    }

    function init() {
        bindEvents();
        updateBundleButtonsUI();
        updateRegionsDisabledUI();
        renderPreflight();
        TEXTORO.log('MogrtPanel initialized');
    }

    return {
        init: init,
        refresh: refresh,
        pushToEgp: pushToEgp,
        exportMogrt: exportMogrt,
        openEgp: openEgp,
        applyBundle: applyBundle,
        autoFix: autoFix
    };
})();
