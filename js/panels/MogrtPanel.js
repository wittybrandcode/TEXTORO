/**
 * TEXTORO - MOGRT Builder Panel Module (Essential Graphics Studio v2.0)
 * واجهة بناء واختيار وترتيب وتصدير قوالب الموغرت (.mogrt) مع حفظ الإعدادات لكل Comp
 * @version 2.0.0
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Mogrt = (function() {
    'use strict';

    var state = {
        compData: null,
        selectedLayerIndices: {},   // { layerIndex: true }
        selectedControls: {},       // { "layerIdx|ctrlId": true }
        customLabels: {},           // { "layerIdx|ctrlId": "Custom Premiere Label" }
        customOrder: [],            // ordered list of "layerIdx|ctrlId" keys
        collapsedGroups: {},        // { "text"|"box"|"motion": true }
        activeBundle: 'standard',   // 'essential' | 'standard' | 'pro' | 'custom' | 'none'
        cleanClone: true,
        useDropdowns: true,
        posterMode: 'auto',         // 'auto' | 'playhead'
        regionsEnabled: false,
        regionsDirty: false,
        templateNameDirty: false,
        userTouchedLayers: false,
        busy: false
    };

    var GROUP_META = [
        { key: 'text',   title: 'TEXT & TYPEWRITER',  dotClass: 'mogrt-dot-text',   chipClass: 'mogrt-chip-text' },
        { key: 'box',    title: 'BOX SHAPE',          dotClass: 'mogrt-dot-box',    chipClass: 'mogrt-chip-box' },
        { key: 'motion', title: 'MOTION & TRANSFORM', dotClass: 'mogrt-dot-motion', chipClass: 'mogrt-chip-motion' }
    ];

    var _refreshSeq = 0;

    function ctrlKey(layerIndex, ctrlId) {
        return String(layerIndex) + '|' + String(ctrlId);
    }

    function compProfileKey(compName, compId, projectKey) {
        var safeName = String(compName || 'default').replace(/[^A-Za-z0-9_\u0600-\u06FF-]/g, '_');
        var projPrefix = (projectKey && projectKey !== 'unsaved')
            ? (String(projectKey).replace(/[^A-Za-z0-9_\u0600-\u06FF-]/g, '_') + '__')
            : '';
        if (compId !== undefined && compId !== null && Number(compId) > 0) {
            return 'mogrtProfiles.' + projPrefix + safeName + '_id' + String(compId);
        }
        return 'mogrtProfiles.' + projPrefix + safeName;
    }

    function saveCompProfile() {
        if (!state.compData || !state.compData.compName) return;
        if (!TEXTORO.State || !TEXTORO.State.Manager || typeof TEXTORO.State.Manager.set !== 'function') return;
        try {
            var nameEl = document.getElementById('mogrtTemplateName');
            var profile = {
                templateName: nameEl ? String(nameEl.value || '').trim() : '',
                selectedLayerIndices: state.selectedLayerIndices,
                selectedControls: state.selectedControls,
                customLabels: state.customLabels,
                customOrder: state.customOrder,
                activeBundle: state.activeBundle,
                cleanClone: state.cleanClone,
                useDropdowns: state.useDropdowns,
                posterMode: state.posterMode,
                regionsEnabled: state.regionsEnabled,
                introStart: getNumVal('mogrtIntroStart', 0),
                introEnd: getNumVal('mogrtIntroEnd', 0),
                outroStart: getNumVal('mogrtOutroStart', 0),
                outroEnd: getNumVal('mogrtOutroEnd', 0)
            };
            TEXTORO.State.Manager.set(compProfileKey(state.compData.compName, state.compData.compId, state.compData.projectKey), profile);
        } catch (_eSv) {}
    }

    function loadCompProfile(compName, compId, projectKey) {
        if (!compName || !TEXTORO.State || !TEXTORO.State.Manager || typeof TEXTORO.State.Manager.get !== 'function') return null;
        try {
            var p = null;
            if (projectKey && projectKey !== 'unsaved' && compId !== undefined && compId !== null && Number(compId) > 0) {
                p = TEXTORO.State.Manager.get(compProfileKey(compName, compId, projectKey), null);
            }
            if (!p && compId !== undefined && compId !== null && Number(compId) > 0) {
                p = TEXTORO.State.Manager.get(compProfileKey(compName, compId, null), null);
            }
            if (!p) {
                p = TEXTORO.State.Manager.get(compProfileKey(compName, null, null), null);
            }
            return (p && typeof p === 'object') ? p : null;
        } catch (_eLd) {
            return null;
        }
    }

    function setStatus(type, msg) {
        var resolvedType = (type === 'warn') ? 'warning' : type;
        if (TEXTORO.UI && TEXTORO.UI.StatusBar && typeof TEXTORO.UI.StatusBar[resolvedType] === 'function') {
            TEXTORO.UI.StatusBar[resolvedType](msg);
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
        var egpList = (state.compData && Array.isArray(state.compData.egpNames)) ? state.compData.egpNames : [];
        var list = [];
        for (var i = 0; i < layers.length; i++) {
            var lyr = layers[i];
            var ctrls = Array.isArray(lyr.controls) ? lyr.controls : [];
            var displayPrefixBase = String(lyr.displayName || lyr.name || ('Layer ' + lyr.index)).trim();
            if (displayPrefixBase.length > 18) displayPrefixBase = displayPrefixBase.substring(0, 18).trim();
            var prefix = multi ? (displayPrefixBase + ' - ') : '';
            for (var c = 0; c < ctrls.length; c++) {
                var item = ctrls[c];
                var defaultEgp = prefix + item.defaultEgpLabel;
                var inEgp = multi
                    ? (egpList.indexOf(defaultEgp) !== -1 || egpList.indexOf(lyr.name + ' - ' + item.defaultEgpLabel) !== -1)
                    : !!item.alreadyInEgp;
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
                    defaultEgpLabel: defaultEgp,
                    bundle: item.bundle,
                    isDropdownEligible: !!item.isDropdownEligible,
                    alreadyInEgp: inEgp
                });
            }
        }
        // Apply user customOrder while preserving default order for any newly discovered controls
        if (Array.isArray(state.customOrder) && state.customOrder.length > 0) {
            var rank = {};
            for (var r = 0; r < state.customOrder.length; r++) {
                rank[state.customOrder[r]] = r;
            }
            list.sort(function(a, b) {
                var ra = (rank[a.key] !== undefined) ? rank[a.key] : 99999;
                var rb = (rank[b.key] !== undefined) ? rank[b.key] : 99999;
                return ra - rb;
            });
        }
        return list;
    }

    function moveControlInGroup(groupKey, itemKey, delta) {
        var visible = getVisibleControls();
        // Rebuild fullKeys strictly partitioned by GROUP_META so swapping within one group never interleaves groups
        var groupedKeys = [];
        for (var g = 0; g < GROUP_META.length; g++) {
            var gk = GROUP_META[g].key;
            var gItems = visible.filter(function(it) { return it.group === gk; }).map(function(it) { return it.key; });
            if (gk === groupKey) {
                var idx = gItems.indexOf(itemKey);
                var targetIdx = idx + delta;
                if (idx < 0 || targetIdx < 0 || targetIdx >= gItems.length) return;
                var tmp = gItems[idx];
                gItems[idx] = gItems[targetIdx];
                gItems[targetIdx] = tmp;
            }
            for (var k = 0; k < gItems.length; k++) groupedKeys.push(gItems[k]);
        }

        state.customOrder = groupedKeys;
        saveCompProfile();
        renderControlsPicker();
        setStatus('info', 'Reordered MOGRT control');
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
            saveCompProfile();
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

    function updateExportOptionButtonsUI() {
        var bClone = document.getElementById('btnMogrtCleanClone');
        var bDd = document.getElementById('btnMogrtDropdowns');
        var bPost = document.getElementById('btnMogrtPosterAuto');
        if (bClone) bClone.classList.toggle('active', !!state.cleanClone);
        if (bDd) bDd.classList.toggle('active', !!state.useDropdowns);
        if (bPost) bPost.classList.toggle('active', state.posterMode === 'auto');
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
                state.userTouchedLayers = true;
                if (state.selectedLayerIndices[lyr.index]) {
                    delete state.selectedLayerIndices[lyr.index];
                } else {
                    state.selectedLayerIndices[lyr.index] = true;
                }
                if (state.activeBundle !== 'custom') {
                    applyBundle(state.activeBundle, true);
                } else {
                    renderControlsPicker();
                    updateSummaryPill();
                }
                renderTargetLayers();
                renderPreflight();
                saveCompProfile();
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
            allowEmpty: true,
            onOK: function(val) {
                var cleaned = String(val || '').trim();
                if (!cleaned || cleaned === item.defaultEgpLabel) {
                    delete state.customLabels[item.key];
                } else {
                    state.customLabels[item.key] = cleaned;
                }
                saveCompProfile();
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
                saveCompProfile();
            });
            actions.appendChild(toggleBtn);

            header.appendChild(actions);
            groupEl.appendChild(header);

            // 2-Column Color-Coded Industrial Slate Chips Grid
            var grid = document.createElement('div');
            grid.className = 'mogrt-chips-grid';

            items.forEach(function(item, itemIdx) {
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
                var tipParts = [item.baseLabel + ' \u2192 Premiere: "' + displayEgp + '"'];
                if (item.isDropdownEligible && state.useDropdowns) tipParts.push('[Dropdown Menu]');
                if (item.alreadyInEgp) tipParts.push('(In EGP)');
                chip.setAttribute('title', tipParts.join(' '));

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

                if (itemIdx > 0) {
                    var upBtn = document.createElement('button');
                    upBtn.type = 'button';
                    upBtn.className = 'mogrt-chip-move';
                    upBtn.setAttribute('title', 'Move earlier in Premiere Pro');
                    var upIco = document.createElement('i');
                    upIco.className = 'ph-bold ph-arrow-up';
                    upBtn.appendChild(upIco);
                    upBtn.addEventListener('click', function(e) {
                        e.stopPropagation();
                        moveControlInGroup(meta.key, item.key, -1);
                    });
                    upBtn.addEventListener('keydown', function(e) { e.stopPropagation(); });
                    right.appendChild(upBtn);
                }

                if (itemIdx < items.length - 1) {
                    var dnBtn = document.createElement('button');
                    dnBtn.type = 'button';
                    dnBtn.className = 'mogrt-chip-move';
                    dnBtn.setAttribute('title', 'Move later in Premiere Pro');
                    var dnIco = document.createElement('i');
                    dnIco.className = 'ph-bold ph-arrow-down';
                    dnBtn.appendChild(dnIco);
                    dnBtn.addEventListener('click', function(e) {
                        e.stopPropagation();
                        moveControlInGroup(meta.key, item.key, 1);
                    });
                    dnBtn.addEventListener('keydown', function(e) { e.stopPropagation(); });
                    right.appendChild(dnBtn);
                }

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
                renameBtn.addEventListener('keydown', function(e) { e.stopPropagation(); });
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
                    saveCompProfile();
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

        function filterIssuesToSelected(arr) {
            if (!Array.isArray(arr) || arr.length === 0) return [];
            var selKeys = Object.keys(state.selectedLayerIndices || {});
            if (selKeys.length === 0) return arr;
            return arr.filter(function(it) {
                return !it || it.layerIndex === undefined || !!state.selectedLayerIndices[it.layerIndex];
            });
        }

        var filteredLiveIssues = filterIssuesToSelected(pf.liveTextIssues);
        var filteredRtlIssues = filterIssuesToSelected(pf.rtlIssues);
        var filteredManualLockIssues = filterIssuesToSelected(pf.manualLockBoxIssues);
        var filteredOutOfBoundsIssues = filterIssuesToSelected(pf.outOfBoundsIssues);
        var liveOk = (filteredLiveIssues.length === 0);
        var rtlOk = (filteredRtlIssues.length === 0);
        var projectSavedOk = (pf.projectSavedOk !== false);
        var boxBoundsOk = (filteredManualLockIssues.length === 0 && filteredOutOfBoundsIssues.length === 0);
        var boxWarnTip = 'Dynamic box & marker bounds verified within comp duration';
        if (!boxBoundsOk) {
            var parts = [];
            if (filteredManualLockIssues.length > 0) {
                parts.push('TW Auto=OFF + Lock Box Size=ON will not resize dynamically in Premiere Pro');
            }
            if (filteredOutOfBoundsIssues.length > 0) {
                parts.push('Markers extend beyond composition duration');
            }
            boxWarnTip = parts.join(' | ');
        }

        var rows = [
            {
                label: 'Project Saved (.aep)',
                status: projectSavedOk ? 'ok' : 'warn',
                badge: projectSavedOk ? 'SAVED' : 'UNSAVED',
                tip: projectSavedOk ? 'After Effects project is saved on disk (ready for MOGRT export)' : 'Save your .aep project before exporting .mogrt (you will be prompted on export)'
            },
            {
                label: 'Live Text Editable',
                status: liveOk ? 'ok' : 'warn',
                badge: liveOk ? 'READY' : (filteredLiveIssues.length + ' OFF'),
                tip: liveOk ? 'All selected Typewriter layers have Live Text == 1' : 'Enable Live Text == 1 so Premiere editors can change text'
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
                status: rtlOk ? 'ok' : 'warn',
                badge: rtlOk ? 'READY' : (filteredRtlIssues.length + ' FIX'),
                tip: rtlOk ? 'Universal Type Engine & RTL verified' : 'Arabic layer requires Universal Type Engine + RTL direction'
            },
            {
                label: 'Dynamic Box & Timing',
                status: boxBoundsOk ? 'ok' : 'warn',
                badge: boxBoundsOk ? 'READY' : 'CHECK',
                tip: boxWarnTip
            },
            {
                label: 'Fonts & Portability',
                status: (pf.fontsOk !== false) ? 'ok' : 'warn',
                badge: (pf.fontsOk === false) ? ((pf.fauxStyleCount || 1) + ' FAUX') : (((pf.fontsList && pf.fontsList.length) || 0) + ' FONT' + (((pf.fontsList && pf.fontsList.length) === 1) ? '' : 'S')),
                tip: ((pf.fontsList && pf.fontsList.length) ? ('Used fonts: ' + pf.fontsList.join(', ')) : 'No fonts detected') +
                    ((pf.fauxStyleCount > 0) ? ' | Faux Bold/Italic detected (prefer native font weights for Premiere Pro)' : ' | Ensure editors have these fonts installed or synced via Adobe Fonts')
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
            var canAutoFixFiltered = (!liveOk || !rtlOk || !pf.engineJsOk);
            fixBtn.style.display = canAutoFixFiltered ? 'inline-flex' : 'none';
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
        ['mogrtIntroStart', 'mogrtIntroEnd', 'mogrtOutroStart', 'mogrtOutroEnd'].forEach(function(id) {
            var el = document.getElementById(id);
            if (el) el.disabled = !state.regionsEnabled;
        });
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

    function selectDefaultLayers(layers) {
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
        return nextLayerSel;
    }

    /**
     * Refresh active comp & TEXTORO layers from After Effects (preserving saved per-comp profiles!)
     */
    function refresh(silent, onDone) {
        if (!TEXTORO.HostBridge) return;
        var seq = ++_refreshSeq;
        TEXTORO.HostBridge.run('inspectCompForMogrt', { forceReload: !silent }, function(res) {
            if (seq !== _refreshSeq) return;
            if (!res || !res.success || !res.data) {
                state.compData = null;
                renderTargetLayers();
                renderControlsPicker();
                renderPreflight();
                updateSummaryPill();
                if (!silent) setStatus('warn', (res && res.error) ? res.error : 'No active composition');
                if (typeof onDone === 'function') onDone(false);
                return;
            }

            var prevCompKey = state.compData ? (String(state.compData.projectKey || '') + '|' + String(state.compData.compId || '') + '|' + String(state.compData.compName || '')) : '';
            var nextCompKey = String(res.data.projectKey || '') + '|' + String(res.data.compId || '') + '|' + String(res.data.compName || '');
            var compChanged = (prevCompKey !== nextCompKey);
            state.compData = res.data;

            var layers = Array.isArray(res.data.layers) ? res.data.layers : [];
            var validIndices = {};
            for (var v = 0; v < layers.length; v++) validIndices[layers[v].index] = true;

            var nameInput = document.getElementById('mogrtTemplateName');
            var savedProfile = compChanged ? loadCompProfile(res.data.compName, res.data.compId, res.data.projectKey) : null;

            if (compChanged && savedProfile) {
                // Restore persistent per-comp MOGRT profile cleanly
                state.selectedLayerIndices = {};
                if (savedProfile.selectedLayerIndices) {
                    Object.keys(savedProfile.selectedLayerIndices).forEach(function(k) {
                        if (validIndices[k]) state.selectedLayerIndices[k] = true;
                    });
                }
                if (Object.keys(state.selectedLayerIndices).length === 0) {
                    state.selectedLayerIndices = selectDefaultLayers(layers);
                }
                state.selectedControls = savedProfile.selectedControls || {};
                state.customLabels = savedProfile.customLabels || {};
                state.customOrder = Array.isArray(savedProfile.customOrder) ? savedProfile.customOrder : [];
                state.activeBundle = savedProfile.activeBundle || 'standard';
                state.cleanClone = (savedProfile.cleanClone !== false);
                state.useDropdowns = (savedProfile.useDropdowns !== false);
                state.posterMode = (savedProfile.posterMode === 'playhead') ? 'playhead' : 'auto';
                state.regionsEnabled = !!savedProfile.regionsEnabled;
                state.userTouchedLayers = true;
                state.regionsDirty = true;
                state.templateNameDirty = !!(savedProfile.templateName && String(savedProfile.templateName).trim());
                if (nameInput) {
                    nameInput.value = savedProfile.templateName || res.data.templateName || res.data.compName || 'TEXTORO_Template';
                }
                setNumVal('mogrtIntroStart', savedProfile.introStart || 0);
                setNumVal('mogrtIntroEnd', savedProfile.introEnd || 0);
                var exRegP = res.data.existingRegions || {};
                var sugRegP = res.data.suggestedRegions || {};
                var clearStaleOutro = (!exRegP.hasOutro && (!sugRegP.outroEnd || sugRegP.outroEnd === 0));
                setNumVal('mogrtOutroStart', clearStaleOutro ? 0 : (savedProfile.outroStart || 0));
                setNumVal('mogrtOutroEnd', clearStaleOutro ? 0 : (savedProfile.outroEnd || 0));
                var chkR = document.getElementById('chkMogrtRegions');
                if (chkR) chkR.checked = !!state.regionsEnabled;
                updateRegionsDisabledUI();
                updateExportOptionButtonsUI();
                updateBundleButtonsUI();
                if (state.activeBundle !== 'custom') {
                    applyBundle(state.activeBundle, true);
                } else {
                    renderControlsPicker();
                    updateSummaryPill();
                }
            } else {
                // First time seeing this comp OR routine same-comp refresh
                if (compChanged) {
                    state.userTouchedLayers = false;
                    state.regionsEnabled = false;
                    state.regionsDirty = false;
                    state.templateNameDirty = false;
                    state.customLabels = {};
                    state.customOrder = [];
                }

                if (nameInput && (compChanged || !state.templateNameDirty || !nameInput.value.trim())) {
                    nameInput.value = res.data.templateName || res.data.compName || 'TEXTORO_Template';
                    state.templateNameDirty = false;
                }

                // Prune deleted layer indices; only auto-reset layer selection if user hasn't manually picked layers
                var kept = {};
                Object.keys(state.selectedLayerIndices).forEach(function(k) {
                    if (validIndices[k]) kept[k] = true;
                });
                if (!state.userTouchedLayers || Object.keys(kept).length === 0) {
                    state.selectedLayerIndices = selectDefaultLayers(layers);
                } else {
                    state.selectedLayerIndices = kept;
                }

                if (compChanged || !state.regionsDirty) {
                    syncRegionsFromComp(false);
                }

                if (compChanged || state.activeBundle !== 'custom') {
                    applyBundle(state.activeBundle === 'custom' ? 'standard' : state.activeBundle, true);
                } else {
                    renderControlsPicker();
                    updateSummaryPill();
                }
            }

            renderTargetLayers();
            renderPreflight();
            if (!silent) {
                setStatus('info', 'MOGRT scanned: ' + layers.length + ' text layer(s)');
            }
            if (typeof onDone === 'function') onDone(true);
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

    function applyRegions() {
        if (state.busy) return;
        state.busy = true;
        TEXTORO.HostBridge.run('applyMogrtProtectedRegions', collectRegionsPayload(), function(res) {
            state.busy = false;
            if (!res || !res.success) {
                setStatus('error', (res && res.error) ? res.error : 'Failed to apply Protected Regions');
                return;
            }
            saveCompProfile();
            setStatus('success', res.message || 'Protected regions applied');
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
        saveCompProfile();
        setStatus('info', 'Pushing ' + controls.length + ' control(s) to Essential Graphics...');
        TEXTORO.HostBridge.run('pushToEssentialGraphics', {
            expectedCompId: (state.compData && state.compData.compId) ? state.compData.compId : undefined,
            templateName: getTemplateName(),
            controls: controls,
            protectedRegions: collectRegionsPayload(),
            useDropdowns: false,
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

    function _runExportMogrt(controls) {
        state.busy = true;
        saveCompProfile();
        setStatus('info', 'Exporting clean .MOGRT template...');
        TEXTORO.HostBridge.run('exportCleanMogrt', {
            expectedCompId: (state.compData && state.compData.compId) ? state.compData.compId : undefined,
            templateName: getTemplateName(),
            controls: controls,
            protectedRegions: collectRegionsPayload(),
            cleanClone: state.cleanClone,
            useDropdowns: state.useDropdowns,
            posterMode: state.posterMode,
            posterTime: (state.posterMode === 'auto' && !state.regionsDirty && state.compData) ? state.compData.suggestedPosterTime : undefined
        }, function(res) {
            state.busy = false;
            if (!res) {
                setStatus('error', 'MOGRT export failed');
                return;
            }
            if (res.cancelled) {
                setStatus('info', res.error || 'MOGRT export cancelled');
                return;
            }
            if (!res.success) {
                setStatus('error', res.error || 'MOGRT export failed');
                return;
            }
            var kb = (res.data && res.data.fileSize) ? (' (' + Math.max(1, Math.round(res.data.fileSize / 1024)) + ' KB)') : '';
            var ddNote = (res.data && res.data.dropdownCount > 0) ? (' \u00B7 ' + res.data.dropdownCount + ' Dropdowns') : '';
            setStatus('success', (res.message || 'MOGRT exported') + kb + ddNote);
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
        // Pre-Export Preflight Guard: filter blocking warnings strictly to selected layers so Auto-Fix resolves every shown warning
        var pf = (state.compData && state.compData.preflight) ? state.compData.preflight : null;
        var blockingIssues = [];
        if (pf) {
            var selKeysE = Object.keys(state.selectedLayerIndices || {});
            var filtSel = function(arr) {
                if (!Array.isArray(arr)) return [];
                if (selKeysE.length === 0) return arr;
                return arr.filter(function(it) {
                    return !it || it.layerIndex === undefined || !!state.selectedLayerIndices[it.layerIndex];
                });
            };
            var liveSel = filtSel(pf.liveTextIssues);
            var rtlSel = filtSel(pf.rtlIssues);
            if (pf.exprErrorsOk === false) blockingIssues.push((pf.totalExprErrors || 1) + ' expression error(s)');
            if (liveSel.length > 0) blockingIssues.push('Live Text is OFF on ' + liveSel.length + ' selected layer(s)');
            if (rtlSel.length > 0) blockingIssues.push('Arabic RTL / Universal Engine needs Auto-Fix');
        }
        if (blockingIssues.length > 0 && TEXTORO.UI && TEXTORO.UI.Modals && typeof TEXTORO.UI.Modals.showConfirm === 'function') {
            TEXTORO.UI.Modals.showConfirm({
                title: 'MOGRT Preflight Warning',
                message: 'Unresolved issues detected: ' + blockingIssues.join('; ') + '. Export anyway? (Cancel to click Auto-Fix first)',
                onConfirm: function() { _runExportMogrt(controls); }
            });
            return;
        }
        _runExportMogrt(controls);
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
            var debouncedProfileSave = (TEXTORO.Utils && typeof TEXTORO.Utils.debounce === 'function')
                ? TEXTORO.Utils.debounce(saveCompProfile, 300)
                : saveCompProfile;
            nameInput.addEventListener('input', function() {
                state.templateNameDirty = true;
                debouncedProfileSave();
            });
        }

        var btnCleanClone = document.getElementById('btnMogrtCleanClone');
        if (btnCleanClone) {
            btnCleanClone.addEventListener('click', function() {
                state.cleanClone = !state.cleanClone;
                updateExportOptionButtonsUI();
                saveCompProfile();
                setStatus('info', state.cleanClone ? 'Zero-Stale Clean Clone: ON' : 'Clean Clone: OFF (direct comp export)');
            });
        }

        var btnDropdowns = document.getElementById('btnMogrtDropdowns');
        if (btnDropdowns) {
            btnDropdowns.addEventListener('click', function() {
                state.useDropdowns = !state.useDropdowns;
                updateExportOptionButtonsUI();
                renderControlsPicker();
                saveCompProfile();
                setStatus('info', state.useDropdowns ? 'Smart Premiere Dropdowns: ON' : 'Smart Premiere Dropdowns: OFF (raw sliders)');
            });
        }

        var btnPosterAuto = document.getElementById('btnMogrtPosterAuto');
        if (btnPosterAuto) {
            btnPosterAuto.addEventListener('click', function() {
                state.posterMode = (state.posterMode === 'auto') ? 'playhead' : 'auto';
                updateExportOptionButtonsUI();
                saveCompProfile();
                setStatus('info', state.posterMode === 'auto' ? 'Poster Frame: Auto Peak Visible Frame' : 'Poster Frame: Current AE Playhead');
            });
        }

        var chkRegions = document.getElementById('chkMogrtRegions');
        if (chkRegions) {
            chkRegions.addEventListener('change', function() {
                state.regionsEnabled = !!chkRegions.checked;
                state.regionsDirty = true;
                updateRegionsDisabledUI();
                saveCompProfile();
            });
        }

        var btnSyncRegions = document.getElementById('btnMogrtSyncMarkers');
        if (btnSyncRegions) {
            btnSyncRegions.addEventListener('click', function() {
                refresh(true, function(ok) {
                    if (!ok) return;
                    syncRegionsFromComp(true);
                    state.regionsDirty = true;
                    saveCompProfile();
                    setStatus('info', 'Protected regions synced (Intro=0s, Outro=comp end)');
                });
            });
        }

        var btnApplyRegions = document.getElementById('btnMogrtApplyRegions');
        if (btnApplyRegions) {
            btnApplyRegions.addEventListener('click', applyRegions);
        }

        ['mogrtIntroStart', 'mogrtIntroEnd', 'mogrtOutroStart', 'mogrtOutroEnd'].forEach(function(id) {
            var el = document.getElementById(id);
            if (el) {
                el.addEventListener('change', function() {
                    state.regionsDirty = true;
                    saveCompProfile();
                });
            }
        });

        var btnAutoFix = document.getElementById('btnMogrtAutoFix');
        if (btnAutoFix) btnAutoFix.addEventListener('click', autoFix);
    }

    function init() {
        bindEvents();
        updateBundleButtonsUI();
        updateExportOptionButtonsUI();
        updateRegionsDisabledUI();
        renderPreflight();
        TEXTORO.log('MogrtPanel v2.0 initialized');
    }

    function resetState() {
        _refreshSeq++;
        state.compData = null;
        state.selectedLayerIndices = {};
        state.selectedControls = {};
        state.customLabels = {};
        state.customOrder = [];
        state.collapsedGroups = {};
        state.activeBundle = 'standard';
        state.cleanClone = true;
        state.useDropdowns = true;
        state.posterMode = 'auto';
        state.regionsEnabled = false;
        state.regionsDirty = false;
        state.templateNameDirty = false;
        state.userTouchedLayers = false;
        var nameElR = document.getElementById('mogrtTemplateName');
        if (nameElR) nameElR.value = '';
        var chkRegR = document.getElementById('chkMogrtRegions');
        if (chkRegR) chkRegR.checked = false;
        setNumVal('mogrtIntroStart', 0);
        setNumVal('mogrtIntroEnd', 0);
        setNumVal('mogrtOutroStart', 0);
        setNumVal('mogrtOutroEnd', 0);
        updateBundleButtonsUI();
        updateExportOptionButtonsUI();
        updateRegionsDisabledUI();
        renderTargetLayers();
        renderControlsPicker();
        renderPreflight();
        updateSummaryPill();
    }

    return {
        init: init,
        refresh: refresh,
        resetState: resetState,
        pushToEgp: pushToEgp,
        exportMogrt: exportMogrt,
        applyRegions: applyRegions,
        openEgp: openEgp,
        applyBundle: applyBundle,
        autoFix: autoFix
    };
})();
