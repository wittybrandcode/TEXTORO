/**
 * TEXTORO - Inspector Panel Module
 * Layer Inspector Panel (Live Layer Control & Property Tuning)
 * @version 3.3.0
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Inspector = (function() {
    'use strict';
    
    // Performance: Fast DOM Cache
    var _domCache = {};

    function getDom(id) {
        if (!_domCache[id] || !_domCache[id].isConnected) {
            var el = document.getElementById(id);
            if (!el && id.indexOf('insp') === 0) {
                // Defensive fallback to legacy soga prefix
                el = document.getElementById('soga' + id.substring(4));
            } else if (!el && id.indexOf('btnInsp') === 0) {
                el = document.getElementById('btnSoga' + id.substring(7));
            } else if (!el && id.indexOf('subInsp') === 0) {
                el = document.getElementById('subSoga' + id.substring(7));
            }
            _domCache[id] = el;
        }
        return _domCache[id];
    }

    function clearDomCache() {
        _domCache = {};
    }

    // Module State
    var _targetCompId = null;
    var _targetLayerIndex = null;
    var _targetLayerName = null;
    var debounceTimer = null;
    var _syncSeq = 0;
    var _writeSeq = 0;
    var _pendingSnapshot = null;
    var multiCount = 0;
    var boxUse4Corners = true;
    var currentMotionSyncMode = 1;
    var formSnapshot = {}; // F-02: Snapshot of values at populate time to compute diffs only
    var _isPopulating = false;
    var _forceChangedIds = {};

    function cancelPendingUpdates() {
        if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
        }
    }

    // Canonical Inspector Field IDs
    var INSPECTOR_FIELD_IDS = {
        typewriter: {
            twProgress: 'inspTwProgress', twAuto: 'inspTwAuto', twReverse: 'inspTwReverse',
            wordMode: 'inspWordMode', randomSpeed: 'inspRandomSpeed', fontSize: 'inspFontSize',
            showCursor: 'inspShowCursor',
            cursorBefore: 'inspCursorBefore', blinkInHold: 'inspBlinkInHold', cursorColor: 'inspCursorColor',
            cursorSpacing: 'inspCursorSpacing', blinkSpeed: 'inspBlinkSpeed',
            textColor: 'inspTextColor',
            easingType: 'inspEasingType', easingStrength: 'inspEasingStrength',
            typeBlur: 'inspTypeBlur', blurOut: 'inspBlurOut'
        },
        box: {
            paddingLeft: 'inspPadL', paddingRight: 'inspPadR', paddingTop: 'inspPadT', paddingBottom: 'inspPadB',
            cornerFullRound: 'chkInspCornerFullRound',
            cornerRadius: 'inspCorner',
            cornerTL: 'inspCornerTL', cornerTR: 'inspCornerTR', cornerBR: 'inspCornerBR', cornerBL: 'inspCornerBL',
            strokeWidth: 'inspStrokeW', strokeOpacity: 'inspStrokeOp', strokeColor: 'inspStrokeColor',
            strokeTop: 'inspStrokeTop', strokeRight: 'inspStrokeRight', strokeBottom: 'inspStrokeBottom', strokeLeft: 'inspStrokeLeft',
            strokeAlign: 'inspStrokeAlign', strokeCap: 'inspStrokeCap', strokeJoin: 'inspStrokeJoin',
            strokeDash: 'inspStrokeDash', strokeGap: 'inspStrokeGap',
            boxOpacity: 'inspBoxOp', fillOpacity: 'inspFillOp',
            fillColor: 'inspFillColor', lockBoxSize: 'inspLockSize'
        },
        motion: {
            syncMode: 'inspMotionSyncMode',
            inStart: 'inspMotionInStart', inEnd: 'inspMotionInEnd', outStart: 'inspMotionOutStart', outEnd: 'inspMotionOutEnd',
            animatePosition: 'inspMotionPosEnable', posFromX: 'inspMotionPosFromX', posFromY: 'inspMotionPosFromY',
            posToX: 'inspMotionPosToX', posToY: 'inspMotionPosToY', animateScale: 'inspMotionScaleEnable',
            scaleFrom: 'inspMotionScaleFrom', scaleTo: 'inspMotionScaleTo', animateRotation: 'inspMotionRotEnable',
            rotFrom: 'inspMotionRotFrom', rotTo: 'inspMotionRotTo', animateOpacity: 'inspMotionOpacityEnable',
            opacityFrom: 'inspMotionOpacityFrom', opacityTo: 'inspMotionOpacityTo',
            posOutFromX: 'inspMotionPosOutFromX', posOutFromY: 'inspMotionPosOutFromY',
            posOutToX: 'inspMotionPosOutToX', posOutToY: 'inspMotionPosOutToY',
            scaleOutFrom: 'inspMotionScaleOutFrom', scaleOutTo: 'inspMotionScaleOutTo',
            rotOutFrom: 'inspMotionRotOutFrom', rotOutTo: 'inspMotionRotOutTo',
            opacityOutFrom: 'inspMotionOpacityOutFrom', opacityOutTo: 'inspMotionOpacityOutTo',
            easingType: 'inspMotionEasingType', easingStrength: 'inspMotionEasingStrength',
            springStiffness: 'inspSpringStiffness', springDamping: 'inspSpringDamping',
            springMass: 'inspSpringMass', springVelocityBoost: 'inspSpringVelocityBoost'
        }
    };
    var SOGA_FIELD_IDS = INSPECTOR_FIELD_IDS; // Legacy backward alias

    var motionLinkModes = {
        pos: 0,
        scale: 0,
        rot: 0,
        opacity: 0
    };
    var _dirtyLinkModes = {};
    
    /**
     * Initialize Inspector Panel
     */
    function init() {
        clearDomCache();

        // Refresh button
        var btnRefresh = getDom('btnInspRefresh') || getDom('btnSogaRefresh');
        if (btnRefresh) btnRefresh.addEventListener('click', refresh);
        
        // Collapsible sections
        var headers = document.querySelectorAll('.coll-h');
        headers.forEach(function(header) {
            if (!header.onclick) {
                header.addEventListener('click', function() {
                    this.classList.toggle('open');
                });
            }
        });
        
        // Live Edit with high-frequency debouncing
        initLiveEdit();
        
        // Motion tabs
        initMotionTabs();
        
        TEXTORO.log('InspectorPanel initialized');
    }
    
    /**
     * Initialize Live Edit - apply property changes automatically
     */
    function initLiveEdit() {
        var inputIds = [
            // Typewriter
            'inspTwProgress', 'inspTwAuto', 'inspTwReverse', 'inspWordMode', 'inspRandomSpeed',
            'inspFontSize', 'inspStandaloneFontSize',
            'inspShowCursor', 'inspCursorBefore', 'inspBlinkInHold', 'inspCursorColor',
            'inspCursorSpacing', 'inspBlinkSpeed',
            'inspTextColor', 'inspStandaloneTextColor', 'inspEasingType', 'inspEasingStrength', 'inspTypeBlur', 'inspBlurOut',
            // Box
            'inspPadL', 'inspPadR', 'inspPadT', 'inspPadB',
            'chkInspCornerFullRound', 'inspCorner', 'inspCornerTL', 'inspCornerTR', 'inspCornerBL', 'inspCornerBR',
            'inspStrokeW', 'inspStrokeOp', 'inspStrokeColor',
            'inspStrokeTop', 'inspStrokeRight', 'inspStrokeBottom', 'inspStrokeLeft',
            'inspStrokeAlign', 'inspStrokeCap', 'inspStrokeJoin',
            'inspStrokeDash', 'inspStrokeGap',
            'inspBoxOp', 'inspFillOp', 'inspFillColor', 'inspLockSize',
            // Motion
            'inspMotionSyncMode',
            'inspMotionInStart', 'inspMotionInEnd', 'inspMotionOutStart', 'inspMotionOutEnd',
            'inspMotionPosEnable', 'inspMotionPosFromX', 'inspMotionPosFromY',
            'inspMotionPosToX', 'inspMotionPosToY', 'inspMotionScaleEnable', 'inspMotionScaleFrom',
            'inspMotionScaleTo', 'inspMotionRotEnable', 'inspMotionRotFrom', 'inspMotionRotTo',
            'inspMotionOpacityEnable', 'inspMotionOpacityFrom', 'inspMotionOpacityTo',
            'inspMotionPosOutFromX', 'inspMotionPosOutFromY', 'inspMotionPosOutToX', 'inspMotionPosOutToY',
            'inspMotionScaleOutFrom', 'inspMotionScaleOutTo', 'inspMotionRotOutFrom', 'inspMotionRotOutTo',
            'inspMotionOpacityOutFrom', 'inspMotionOpacityOutTo', 'inspMotionEasingType', 'inspMotionEasingStrength',
            'inspSpringStiffness', 'inspSpringDamping', 'inspSpringMass', 'inspSpringVelocityBoost'
        ];
        
        inputIds.forEach(function(id) {
            var el = getDom(id);
            if (!el) return;

            function scheduleApply() {
                if (_isPopulating) return;
                if (el.type === 'color') {
                    var colorBox = el.closest('.precision-color-box');
                    if (colorBox) {
                        var hexSpan = colorBox.querySelector('.ci-hex-code');
                        if (hexSpan) hexSpan.textContent = String(el.value || '').toUpperCase();
                    }
                }
                if (['inspMotionInStart', 'inspMotionInEnd', 'inspMotionOutStart', 'inspMotionOutEnd'].indexOf(id) !== -1 && el.tagName === 'INPUT') {
                    // Validate frame-gap on explicit commit/blur, not mid-keystroke
                }
                _forceChangedIds[id] = true;
                if (id === 'inspStrokeW') {
                    var nextInspSw = parseFloat(el.value) || 0;
                    var prevInspSw = (formSnapshot && formSnapshot.inspStrokeW !== undefined) ? (parseFloat(formSnapshot.inspStrokeW) || 0) : 0;
                    var inspOpEl = getDom('inspStrokeOp');
                    var curInspOp = inspOpEl ? (parseFloat(inspOpEl.value) || 0) : 100;
                    if (prevInspSw <= 0 && nextInspSw > 0 && inspOpEl && curInspOp <= 0) {
                        inspOpEl.value = 100;
                        var rIOp = getDom('rangeInspStrokeOp');
                        var vIOp = getDom('valInspStrokeOp');
                        if (rIOp) rIOp.value = 100;
                        if (vIOp) vIOp.textContent = '100%';
                        _forceChangedIds['inspStrokeOp'] = true;
                    }
                }
                // Mirror or Continue linked IN edits into OUT inputs immediately so OUT tab stays in sync
                if (motionLinkModes.pos === 0) {
                    if (id === 'inspMotionPosFromX') setValue('inspMotionPosOutToX', el.value);
                    else if (id === 'inspMotionPosFromY') setValue('inspMotionPosOutToY', el.value);
                    else if (id === 'inspMotionPosToX') setValue('inspMotionPosOutFromX', el.value);
                    else if (id === 'inspMotionPosToY') setValue('inspMotionPosOutFromY', el.value);
                } else if (motionLinkModes.pos === 2 && id.indexOf('inspMotionPos') === 0 && id.indexOf('Out') === -1) {
                    var pfx = parseFloat(getDom('inspMotionPosFromX') ? getDom('inspMotionPosFromX').value : 0) || 0;
                    var pfy = parseFloat(getDom('inspMotionPosFromY') ? getDom('inspMotionPosFromY').value : 0) || 0;
                    var ptx = parseFloat(getDom('inspMotionPosToX') ? getDom('inspMotionPosToX').value : 0) || 0;
                    var pty = parseFloat(getDom('inspMotionPosToY') ? getDom('inspMotionPosToY').value : 0) || 0;
                    setValue('inspMotionPosOutFromX', ptx); setValue('inspMotionPosOutFromY', pty);
                    setValue('inspMotionPosOutToX', 2 * ptx - pfx); setValue('inspMotionPosOutToY', 2 * pty - pfy);
                }
                if (motionLinkModes.scale === 0) {
                    if (id === 'inspMotionScaleFrom') setValue('inspMotionScaleOutTo', el.value);
                    else if (id === 'inspMotionScaleTo') setValue('inspMotionScaleOutFrom', el.value);
                } else if (motionLinkModes.scale === 2 && (id === 'inspMotionScaleFrom' || id === 'inspMotionScaleTo')) {
                    var sf2 = parseFloat(getDom('inspMotionScaleFrom') ? getDom('inspMotionScaleFrom').value : 100) || 0;
                    var st2 = parseFloat(getDom('inspMotionScaleTo') ? getDom('inspMotionScaleTo').value : 100) || 0;
                    setValue('inspMotionScaleOutFrom', st2); setValue('inspMotionScaleOutTo', Math.max(0, 2 * st2 - sf2));
                }
                if (motionLinkModes.rot === 0) {
                    if (id === 'inspMotionRotFrom') setValue('inspMotionRotOutTo', el.value);
                    else if (id === 'inspMotionRotTo') setValue('inspMotionRotOutFrom', el.value);
                } else if (motionLinkModes.rot === 2 && (id === 'inspMotionRotFrom' || id === 'inspMotionRotTo')) {
                    var rf2 = parseFloat(getDom('inspMotionRotFrom') ? getDom('inspMotionRotFrom').value : 0) || 0;
                    var rt2 = parseFloat(getDom('inspMotionRotTo') ? getDom('inspMotionRotTo').value : 0) || 0;
                    setValue('inspMotionRotOutFrom', rt2); setValue('inspMotionRotOutTo', 2 * rt2 - rf2);
                }
                if (motionLinkModes.opacity === 0 || motionLinkModes.opacity === 2) {
                    if (id === 'inspMotionOpacityFrom') setValue('inspMotionOpacityOutTo', el.value);
                    else if (id === 'inspMotionOpacityTo') setValue('inspMotionOpacityOutFrom', el.value);
                }
                // فك الربط تلقائياً عند تعديل أي حقل Motion OUT على طبقة مرتبطة (LinkMode == 0 أو 2)
                if (id.indexOf('inspMotionPosOut') === 0 && motionLinkModes.pos !== 1) {
                    motionLinkModes.pos = 1;
                    _dirtyLinkModes.pos = true;
                    syncInspectorLinkButtons();
                    ['inspMotionPosOutFromX', 'inspMotionPosOutFromY', 'inspMotionPosOutToX', 'inspMotionPosOutToY'].forEach(function(k) { _forceChangedIds[k] = true; });
                } else if (id.indexOf('inspMotionScaleOut') === 0 && motionLinkModes.scale !== 1) {
                    motionLinkModes.scale = 1;
                    _dirtyLinkModes.scale = true;
                    syncInspectorLinkButtons();
                    ['inspMotionScaleOutFrom', 'inspMotionScaleOutTo'].forEach(function(k) { _forceChangedIds[k] = true; });
                } else if (id.indexOf('inspMotionRotOut') === 0 && motionLinkModes.rot !== 1) {
                    motionLinkModes.rot = 1;
                    _dirtyLinkModes.rot = true;
                    syncInspectorLinkButtons();
                    ['inspMotionRotOutFrom', 'inspMotionRotOutTo'].forEach(function(k) { _forceChangedIds[k] = true; });
                } else if (id.indexOf('inspMotionOpacityOut') === 0 && motionLinkModes.opacity !== 1) {
                    motionLinkModes.opacity = 1;
                    _dirtyLinkModes.opacity = true;
                    syncInspectorLinkButtons();
                    ['inspMotionOpacityOutFrom', 'inspMotionOpacityOutTo'].forEach(function(k) { _forceChangedIds[k] = true; });
                }
                if (debounceTimer) clearTimeout(debounceTimer);
                var delay = (TEXTORO.Config && TEXTORO.Config.TIMING && TEXTORO.Config.TIMING.INSPECTOR_DEBOUNCE_DELAY) || 
                            (TEXTORO.Config && TEXTORO.Config.TIMING && TEXTORO.Config.TIMING.SOGA_DEBOUNCE_DELAY) || 40;
                debounceTimer = setTimeout(function() {
                    debounceTimer = null;
                    applyChanges();
                }, delay);
            }

            if (el.type === 'color') {
                el.addEventListener('input', scheduleApply);
                el.addEventListener('change', scheduleApply);
            } else if (['inspMotionInStart', 'inspMotionInEnd', 'inspMotionOutStart', 'inspMotionOutEnd'].indexOf(id) !== -1) {
                el.addEventListener('change', function() {
                    enforceInspectorMotionTimingGap(true);
                    scheduleApply();
                });
            } else {
                var eventType = (el.type === 'checkbox' || el.type === 'hidden' || el.tagName === 'SELECT') ? 'change' : 'input';
                el.addEventListener(eventType, scheduleApply);
            }
        });

        var inspEasingEl = getDom('inspMotionEasingType');
        var inspPhysDrawer = getDom('inspPhysicsDrawer');
        if (inspEasingEl && inspPhysDrawer) {
            inspEasingEl.addEventListener('change', function() {
                var v = parseInt(this.value, 10);
                inspPhysDrawer.style.display = (v === 6 || v === 7) ? 'block' : 'none';
            });
        }

        function bindInspRangePair(rangeId, numId, badgeId) {
            var rEl = getDom(rangeId);
            var nEl = getDom(numId);
            var bEl = badgeId ? getDom(badgeId) : null;
            if (!rEl || !nEl) return;

            function syncFromNum() {
                var n = parseFloat(nEl.value);
                if (isNaN(n)) n = 100;
                n = Math.max(0, Math.min(100, n));
                rEl.value = n;
                if (bEl) bEl.textContent = Math.round(n) + '%';
            }

            rEl.addEventListener('input', function() {
                nEl.value = this.value;
                if (bEl) bEl.textContent = Math.round(parseFloat(this.value) || 0) + '%';
                nEl.dispatchEvent(new Event('input', { bubbles: true }));
            });
            rEl.addEventListener('change', function() {
                var changed = String(nEl.value) !== String(this.value);
                nEl.value = this.value;
                if (bEl) bEl.textContent = Math.round(parseFloat(this.value) || 0) + '%';
                if (changed) {
                    nEl.dispatchEvent(new Event('input', { bubbles: true }));
                }
            });
            nEl.addEventListener('input', syncFromNum);
            nEl.addEventListener('change', syncFromNum);
        }
        bindInspRangePair('rangeInspBoxOp', 'inspBoxOp', null);
        bindInspRangePair('rangeInspStrokeOp', 'inspStrokeOp', 'valInspStrokeOp');
        bindInspRangePair('rangeInspFillOp', 'inspFillOp', 'valInspFillOp');
        if (TEXTORO.Utils && typeof TEXTORO.Utils.bindSegmentedGroups === 'function') {
            TEXTORO.Utils.bindSegmentedGroups(document.getElementById('panel-inspector') || document);
        }

        // Inspector Smart Full-Round (Pill) & Quick Radius Presets
        function toggleInspFullRound(forceVal) {
            var chk = getDom('chkInspCornerFullRound');
            if (!chk) return;
            var next = (typeof forceVal === 'boolean') ? forceVal : !chk.checked;
            chk.checked = next;
            _forceChangedIds['chkInspCornerFullRound'] = true;
            syncInspCornerPresetsUI();
            if (!_isPopulating) {
                if (debounceTimer) clearTimeout(debounceTimer);
                debounceTimer = setTimeout(applyChanges, 50);
            }
        }

        var btnInspFull = getDom('btnInspCornerFullRound');
        if (btnInspFull) {
            btnInspFull.addEventListener('click', function(e) {
                e.preventDefault();
                toggleInspFullRound();
            });
        }

        var inspCornerBar = getDom('inspCornerPresets');
        if (inspCornerBar) {
            inspCornerBar.addEventListener('click', function(e) {
                var btn = e.target && e.target.closest ? e.target.closest('.corner-preset-chip') : null;
                if (!btn) return;
                var raw = btn.getAttribute('data-radius');
                if (raw === 'full') {
                    toggleInspFullRound();
                    return;
                }
                var val = parseFloat(raw);
                if (isNaN(val)) return;
                var chkFull = getDom('chkInspCornerFullRound');
                if (chkFull && (chkFull.checked || multiCount > 1)) {
                    chkFull.checked = false;
                    _forceChangedIds['chkInspCornerFullRound'] = true;
                }
                if (boxUse4Corners) {
                    ['inspCornerTL', 'inspCornerTR', 'inspCornerBL', 'inspCornerBR'].forEach(function(cid) {
                        var cel = getDom(cid);
                        if (cel) { cel.value = val; _forceChangedIds[cid] = true; }
                    });
                } else {
                    var cEl = getDom('inspCorner');
                    if (cEl) { cEl.value = val; _forceChangedIds['inspCorner'] = true; }
                }
                syncInspCornerPresetsUI();
                if (!_isPopulating) {
                    if (debounceTimer) clearTimeout(debounceTimer);
                    debounceTimer = setTimeout(applyChanges, 50);
                }
            });
        }

        ['inspCorner', 'inspCornerTL', 'inspCornerTR', 'inspCornerBL', 'inspCornerBR'].forEach(function(cid) {
            var cel = getDom(cid);
            if (!cel) return;
            cel.addEventListener('input', function() {
                if (_isPopulating) return;
                var chkFull = getDom('chkInspCornerFullRound');
                if (chkFull && (chkFull.checked || multiCount > 1)) {
                    chkFull.checked = false;
                    _forceChangedIds['chkInspCornerFullRound'] = true;
                }
                syncInspCornerPresetsUI();
            });
        });

        var inspSyncEl = getDom('inspMotionSyncMode');
        if (inspSyncEl) {
            inspSyncEl.addEventListener('change', function() {
                var sm = parseInt(this.value, 10);
                if (!isNaN(sm)) {
                    currentMotionSyncMode = sm;
                    updateMotionTimingLockUI(sm);
                    _forceChangedIds['inspMotionSyncMode'] = true;
                    if (multiCount <= 1 && (sm === 0 || sm === 2)) {
                        ['inspMotionInStart', 'inspMotionInEnd', 'inspMotionOutStart', 'inspMotionOutEnd'].forEach(function(fid) {
                            _forceChangedIds[fid] = true;
                        });
                    }
                }
            });
        }

        // Mutual exclusivity between Type Blur and Cursor
        var inspTypeBlurEl = getDom('inspTypeBlur');
        var inspShowCursorEl = getDom('inspShowCursor');
        var inspBlinkHoldEl = getDom('inspBlinkInHold');
        function syncInspHoldDisabled(disabled) {
            if (!inspBlinkHoldEl) return;
            inspBlinkHoldEl.disabled = !!disabled;
            var hChip = inspBlinkHoldEl.closest('.studio-toggle-chip');
            if (hChip) hChip.classList.toggle('disabled-by-blur', !!disabled);
        }
        if (inspTypeBlurEl) {
            inspTypeBlurEl.addEventListener('input', function() {
                var v = parseFloat(this.value) || 0;
                if (v > 0 && inspShowCursorEl) {
                    if (inspShowCursorEl.checked) _forceChangedIds['inspShowCursor'] = true;
                    inspShowCursorEl.checked = false;
                    inspShowCursorEl.disabled = true;
                    var chip = inspShowCursorEl.closest('.studio-toggle-chip');
                    if (chip) chip.classList.add('disabled-by-blur');
                    syncInspHoldDisabled(true);
                } else if (v <= 0 && inspShowCursorEl) {
                    inspShowCursorEl.disabled = false;
                    var chip = inspShowCursorEl.closest('.studio-toggle-chip');
                    if (chip) chip.classList.remove('disabled-by-blur');
                    syncInspHoldDisabled(!inspShowCursorEl.checked);
                }
            });
        }
        if (inspShowCursorEl) {
            inspShowCursorEl.addEventListener('change', function() {
                if (this.checked && inspTypeBlurEl) {
                    if (parseFloat(inspTypeBlurEl.value) !== 0) _forceChangedIds['inspTypeBlur'] = true;
                    inspTypeBlurEl.value = 0;
                }
                syncInspHoldDisabled(!this.checked);
            });
        }
        
        TEXTORO.log('Inspector Live Edit enabled');
    }
    
    /**
     * Initialize Motion Tabs in Inspector
     */
    function initMotionTabs() {
        var tabs = document.querySelectorAll('.inspector-motion-tab, .soga-motion-tab');
        tabs.forEach(function(tab) {
            tab.addEventListener('click', function() {
                var targetTab = this.getAttribute('data-tab');
                
                tabs.forEach(function(t) { t.classList.remove('active'); });
                this.classList.add('active');
                
                var inContent = getDom('inspMotionInContent');
                var outContent = getDom('inspMotionOutContent');
                
                if (targetTab === 'in') {
                    if (inContent) inContent.style.display = 'block';
                    if (outContent) outContent.style.display = 'none';
                } else {
                    if (inContent) inContent.style.display = 'none';
                    if (outContent) outContent.style.display = 'block';
                }
            });
        });
        
        // Save Motion button
        var btnSave = getDom('btnInspSaveMotion') || getDom('btnSogaSaveMotion');
        if (btnSave) {
            btnSave.addEventListener('click', saveMotionPreset);
        }

        // Inspector 3-State OUT Link Mode buttons
        var linkBtnMap = [
            { id: 'inspPosLinkBtn', ch: 'pos', allowCont: true },
            { id: 'inspScaleLinkBtn', ch: 'scale', allowCont: true },
            { id: 'inspRotLinkBtn', ch: 'rot', allowCont: true },
            { id: 'inspOpacityLinkBtn', ch: 'opacity', allowCont: false }
        ];
        linkBtnMap.forEach(function(cfg) {
            var b = getDom(cfg.id);
            if (!b || b._txLinkBound) return;
            b._txLinkBound = true;
            b.addEventListener('click', function() {
                var cur = motionLinkModes[cfg.ch] || 0;
                var next = cfg.allowCont ? (cur === 0 ? 2 : (cur === 2 ? 1 : 0)) : (cur === 0 ? 1 : 0);
                motionLinkModes[cfg.ch] = next;
                _dirtyLinkModes[cfg.ch] = true;
                syncInspectorLinkButtons();
                // Preview updated computed OUT values when switching to Mirror (0) or Continue (2)
                if (cfg.ch === 'pos' && next !== 1) {
                    var fx = parseFloat(getDom('inspMotionPosFromX') ? getDom('inspMotionPosFromX').value : 0) || 0;
                    var fy = parseFloat(getDom('inspMotionPosFromY') ? getDom('inspMotionPosFromY').value : 0) || 0;
                    var tx = parseFloat(getDom('inspMotionPosToX') ? getDom('inspMotionPosToX').value : 0) || 0;
                    var ty = parseFloat(getDom('inspMotionPosToY') ? getDom('inspMotionPosToY').value : 0) || 0;
                    setValue('inspMotionPosOutFromX', tx); setValue('inspMotionPosOutFromY', ty);
                    setValue('inspMotionPosOutToX', next === 2 ? (2 * tx - fx) : fx);
                    setValue('inspMotionPosOutToY', next === 2 ? (2 * ty - fy) : fy);
                } else if (cfg.ch === 'scale' && next !== 1) {
                    var sf = parseFloat(getDom('inspMotionScaleFrom') ? getDom('inspMotionScaleFrom').value : 100) || 0;
                    var st = parseFloat(getDom('inspMotionScaleTo') ? getDom('inspMotionScaleTo').value : 100) || 0;
                    setValue('inspMotionScaleOutFrom', st);
                    setValue('inspMotionScaleOutTo', next === 2 ? Math.max(0, 2 * st - sf) : sf);
                } else if (cfg.ch === 'rot' && next !== 1) {
                    var rf = parseFloat(getDom('inspMotionRotFrom') ? getDom('inspMotionRotFrom').value : 0) || 0;
                    var rt = parseFloat(getDom('inspMotionRotTo') ? getDom('inspMotionRotTo').value : 0) || 0;
                    setValue('inspMotionRotOutFrom', rt);
                    setValue('inspMotionRotOutTo', next === 2 ? (2 * rt - rf) : rf);
                } else if (cfg.ch === 'opacity' && next !== 1) {
                    var of = parseFloat(getDom('inspMotionOpacityFrom') ? getDom('inspMotionOpacityFrom').value : 0) || 0;
                    var ot = parseFloat(getDom('inspMotionOpacityTo') ? getDom('inspMotionOpacityTo').value : 100) || 0;
                    setValue('inspMotionOpacityOutFrom', ot);
                    setValue('inspMotionOpacityOutTo', of);
                }
                applyChanges();
            });
        });
    }

    function syncInspectorLinkButtons() {
        var defs = [
            { id: 'inspPosLinkBtn', ch: 'pos' },
            { id: 'inspScaleLinkBtn', ch: 'scale' },
            { id: 'inspRotLinkBtn', ch: 'rot' },
            { id: 'inspOpacityLinkBtn', ch: 'opacity' }
        ];
        defs.forEach(function(d) {
            var b = getDom(d.id);
            if (!b) return;
            var m = Math.round(motionLinkModes[d.ch] || 0);
            b.setAttribute('data-mode', String(m));
            b.classList.remove('mode-mirror', 'mode-continue', 'mode-custom');
            if (m === 2) {
                b.classList.add('mode-continue');
                b.textContent = 'CONT';
            } else if (m === 1) {
                b.classList.add('mode-custom');
                b.textContent = 'CUSTOM';
            } else {
                b.classList.add('mode-mirror');
                b.textContent = 'MIRROR';
            }
        });
    }
    
    /**
     * Refresh Inspector Panel values from AE active selection (single IPC call)
     */
    function refresh() {
        cancelPendingUpdates();
        _pendingSnapshot = null;
        var seq = ++_syncSeq;
        TEXTORO.HostBridge.run('getLayerEffectValues', null, function(res) {
            if (seq !== _syncSeq) return;
            if (!res || !res.success || !res.data) {
                var errS = (res && res.error) || 'Unknown error';
                if (res && !res.success && errS.indexOf('Open a composition') === -1) {
                    TEXTORO.error('[InspectorPanel] getLayerEffectValues failed: ' + errS);
                }
                showEmpty();
                return;
            }

            var data = res.data;
            var count = (typeof data.multiCount === 'number') ? data.multiCount : (data.layerName ? 1 : 0);
            multiCount = count;
            _targetCompId = (data.compId !== undefined && data.compId !== null && Number(data.compId) > 0) ? Number(data.compId) : null;

            if (count === 0 || !data.layerName) {
                showEmpty();
                return;
            }

            if (count > 1) {
                _targetLayerIndex = null;
                _targetLayerName = null;
                showMulti(count);
                return;
            }

            _targetLayerIndex = (data.layerIndex !== undefined && data.layerIndex !== null) ? data.layerIndex : null;
            _targetLayerName = data.layerName || null;
            var layerNameEl = getDom('inspLayerName') || getDom('sogaLayerName');
            if (layerNameEl) layerNameEl.textContent = data.layerName;
            var layerTypeEl = getDom('inspLayerType');
            if (layerTypeEl) {
                var tags = [];
                if (data.hasTypewriter) tags.push('T');
                if (data.hasBox) tags.push('B');
                if (data.hasMotion) tags.push('M');
                layerTypeEl.textContent = tags.length ? tags.join(' \u00B7 ') : 'TEXT';
            }
            
            var hasAnyEffect = data.hasTypewriter || data.hasBox || data.hasMotion;
            
            var elEmpty = getDom('inspEmpty') || getDom('sogaEmpty');
            var elQuickTC = getDom('inspQuickTextColor');
            var elTw = getDom('inspTypewriter') || getDom('sogaTypewriter');
            var elBox = getDom('inspBox') || getDom('sogaBox');
            var elMotion = getDom('inspMotion') || getDom('sogaMotion');
            
            var showQuickTC = !!(data.layerName && !data.hasTypewriter);
            if (elEmpty) elEmpty.style.display = (hasAnyEffect || showQuickTC) ? 'none' : 'block';
            if (elQuickTC) elQuickTC.style.display = showQuickTC ? 'block' : 'none';
            if (elTw) elTw.style.display = data.hasTypewriter ? 'block' : 'none';
            if (elBox) elBox.style.display = data.hasBox ? 'block' : 'none';
            if (elMotion) elMotion.style.display = data.hasMotion ? 'block' : 'none';
            
            _isPopulating = true;
            _forceChangedIds = {};
            _dirtyLinkModes = {};
            try {
                if (showQuickTC) {
                    setColor('inspStandaloneTextColor', data.textLayerColor || [1, 1, 1]);
                    if (data.textFontSize > 0) setValue('inspStandaloneFontSize', Math.round(data.textFontSize));
                }
                if (data.hasTypewriter && data.typewriter) {
                    populateTypewriter(data.typewriter);
                }
                
                if (data.hasBox && data.box) {
                    populateBox(data.box);
                }
                
                if (data.hasMotion && data.motion) {
                    populateMotion(data.motion);
                }

                formSnapshot = captureFormSnapshot();
                var stEl = getDom('inspStandaloneTextColor');
                if (stEl) formSnapshot['inspStandaloneTextColor'] = String(stEl.value || '');
                var stFsEl = getDom('inspStandaloneFontSize');
                if (stFsEl) formSnapshot['inspStandaloneFontSize'] = parseFloat(stFsEl.value) || 0;
            } finally {
                _isPopulating = false;
            }
            setButtonsEnabled(hasAnyEffect || showQuickTC);
            if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncInspector === 'function') {
                TEXTORO.UI.SubBar.syncInspector();
            }
        });
    }
    
    /**
     * Show multi-selection state
     */
    function showMulti(count) {
        var layerNameEl = getDom('inspLayerName') || getDom('sogaLayerName');
        if (layerNameEl) layerNameEl.textContent = count + ' layers selected';
        var layerTypeEl = getDom('inspLayerType');
        if (layerTypeEl) layerTypeEl.textContent = 'MULTI';
        
        var elEmpty = getDom('inspEmpty') || getDom('sogaEmpty');
        var elQuickTC = getDom('inspQuickTextColor');
        var elTw = getDom('inspTypewriter') || getDom('sogaTypewriter');
        var elBox = getDom('inspBox') || getDom('sogaBox');
        var elMotion = getDom('inspMotion') || getDom('sogaMotion');

        if (elEmpty) elEmpty.style.display = 'none';
        if (elQuickTC) elQuickTC.style.display = 'none';
        if (elTw) elTw.style.display = 'block';
        if (elBox) elBox.style.display = 'block';
        if (elMotion) elMotion.style.display = 'block';

        _isPopulating = true;
        _forceChangedIds = {};
        _dirtyLinkModes = {};
        try {
            populateTypewriter(TEXTORO.Defaults.typewriter);
            populateBox(TEXTORO.Defaults.box);
            populateMotion(TEXTORO.Defaults.motion);

            formSnapshot = captureFormSnapshot();
        } finally {
            _isPopulating = false;
        }

        setButtonsEnabled(true);
        if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncInspector === 'function') {
            TEXTORO.UI.SubBar.syncInspector();
        }
    }
    
    /**
     * Show empty state (no selection)
     */
    function showEmpty() {
        multiCount = 0;
        _targetCompId = null;
        _targetLayerIndex = null;
        _targetLayerName = null;
        _dirtyLinkModes = {};
        var layerNameEl = getDom('inspLayerName') || getDom('sogaLayerName');
        var layerTypeEl = getDom('inspLayerType');
        var elEmpty = getDom('inspEmpty') || getDom('sogaEmpty');
        var elQuickTC = getDom('inspQuickTextColor');
        var elTw = getDom('inspTypewriter') || getDom('sogaTypewriter');
        var elBox = getDom('inspBox') || getDom('sogaBox');
        var elMotion = getDom('inspMotion') || getDom('sogaMotion');
        
        if (layerNameEl) layerNameEl.textContent = 'No Selection';
        if (layerTypeEl) layerTypeEl.textContent = '';
        if (elEmpty) elEmpty.style.display = 'block';
        if (elQuickTC) elQuickTC.style.display = 'none';
        if (elTw) elTw.style.display = 'none';
        if (elBox) elBox.style.display = 'none';
        if (elMotion) elMotion.style.display = 'none';
        
        setButtonsEnabled(false);
        if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncInspector === 'function') {
            TEXTORO.UI.SubBar.syncInspector();
        }
    }
    
    /**
     * Populate Typewriter controls
     */
    function populateTypewriter(tw) {
        setValue('inspTwProgress', tw.twProgress);
        setChecked('inspTwAuto', tw.twAuto);
        setChecked('inspTwReverse', tw.twReverse);
        setChecked('inspWordMode', tw.wordMode || false);
        setValue('inspRandomSpeed', tw.randomSpeed);
        setValue('inspFontSize', (tw.fontSize != null) ? Math.round(tw.fontSize) : 0);
        var isBlurOn = (tw.typeBlur != null && tw.typeBlur > 0);
        setValue('inspTypeBlur', (tw.typeBlur != null) ? tw.typeBlur : 0);
        setChecked('inspBlurOut', tw.blurOut !== false);
        var curEl = getDom('inspShowCursor');
        if (curEl) {
            if (isBlurOn) {
                curEl.checked = false;
                curEl.disabled = true;
                var chip = curEl.closest('.studio-toggle-chip');
                if (chip) chip.classList.add('disabled-by-blur');
            } else {
                curEl.disabled = false;
                var chip = curEl.closest('.studio-toggle-chip');
                if (chip) chip.classList.remove('disabled-by-blur');
                setChecked('inspShowCursor', tw.showCursor);
            }
        }
        setChecked('inspCursorBefore', tw.cursorBefore);
        var holdEl = getDom('inspBlinkInHold');
        if (holdEl) {
            var holdDis = isBlurOn || !tw.showCursor;
            holdEl.disabled = holdDis;
            var holdChip = holdEl.closest('.studio-toggle-chip');
            if (holdChip) holdChip.classList.toggle('disabled-by-blur', holdDis);
            setChecked('inspBlinkInHold', tw.blinkInHold !== false);
        }
        setColor('inspCursorColor', tw.cursorColor);
        setValue('inspCursorSpacing', tw.cursorSpacing);
        setValue('inspBlinkSpeed', tw.blinkSpeed);
        setColor('inspTextColor', tw.textColor);
        setValue('inspEasingType', (tw.easingType != null) ? tw.easingType : 1);
        setValue('inspEasingStrength', (tw.easingStrength != null) ? tw.easingStrength : 100);
    }
    
    function syncInspCornerPresetsUI() {
        var chkFull = getDom('chkInspCornerFullRound');
        var isFull = !!(chkFull && chkFull.checked);
        var wrap = getDom('inspCornerInputWrap');
        var row4 = getDom('insp4CornersRow');
        var unitTag = getDom('inspCornerUnitTag');
        var btnFull = getDom('btnInspCornerFullRound');
        var chipFull = getDom('chipInspCornerFullRound');

        if (wrap) wrap.classList.toggle('is-full-round', isFull);
        if (row4) row4.classList.toggle('is-full-round', isFull);
        if (unitTag) unitTag.textContent = isFull ? 'AUTO' : 'px';
        if (btnFull) {
            btnFull.classList.toggle('active', isFull);
            btnFull.setAttribute('aria-pressed', isFull ? 'true' : 'false');
        }
        if (chipFull) {
            chipFull.classList.toggle('active', isFull);
            chipFull.setAttribute('aria-pressed', isFull ? 'true' : 'false');
        }

        var activeVal = null;
        if (!isFull) {
            if (boxUse4Corners) {
                var tl = parseFloat((getDom('inspCornerTL') || {}).value);
                var tr = parseFloat((getDom('inspCornerTR') || {}).value);
                var bl = parseFloat((getDom('inspCornerBL') || {}).value);
                var br = parseFloat((getDom('inspCornerBR') || {}).value);
                if (!isNaN(tl) && tl === tr && tl === bl && tl === br) activeVal = tl;
            } else {
                var u = parseFloat((getDom('inspCorner') || {}).value);
                if (!isNaN(u)) activeVal = u;
            }
        }

        var bar = getDom('inspCornerPresets');
        if (bar) {
            bar.querySelectorAll('.corner-preset-chip[data-radius]').forEach(function(chip) {
                var r = chip.getAttribute('data-radius');
                if (r === 'full') return;
                var n = parseFloat(r);
                chip.classList.toggle('active', activeVal !== null && Math.abs(activeVal - n) < 0.01);
            });
        }
    }

    /**
     * Populate Box controls
     */
    function populateBox(bx) {
        setValue('inspPadL', bx.paddingLeft);
        setValue('inspPadR', bx.paddingRight);
        setValue('inspPadT', bx.paddingTop);
        setValue('inspPadB', bx.paddingBottom);
        
        var corners4Row = getDom('insp4CornersRow') || getDom('soga4CornersRow');
        var cornerSingleRow = getDom('inspSingleCornerRow') || getDom('sogaSingleCornerRow');
        
        if (bx.use4Corners) {
            if (corners4Row) corners4Row.style.display = '';
            if (cornerSingleRow) cornerSingleRow.style.display = 'none';
            setValue('inspCornerTL', (bx.cornerTL != null) ? bx.cornerTL : 16);
            setValue('inspCornerTR', (bx.cornerTR != null) ? bx.cornerTR : 16);
            setValue('inspCornerBR', (bx.cornerBR != null) ? bx.cornerBR : 16);
            setValue('inspCornerBL', (bx.cornerBL != null) ? bx.cornerBL : 16);
        } else {
            if (corners4Row) corners4Row.style.display = 'none';
            if (cornerSingleRow) cornerSingleRow.style.display = '';
            setValue('inspCorner', (bx.cornerRadius != null) ? bx.cornerRadius : 16);
        }
        
        boxUse4Corners = bx.use4Corners;
        setChecked('chkInspCornerFullRound', !!bx.cornerFullRound);
        syncInspCornerPresetsUI();
        
        setValue('inspStrokeW', bx.strokeWidth);
        setValue('inspStrokeOp', bx.strokeOpacity);
        var rInspStroke = getDom('rangeInspStrokeOp');
        var vInspStroke = getDom('valInspStrokeOp');
        if (rInspStroke && bx.strokeOpacity != null) rInspStroke.value = bx.strokeOpacity;
        if (vInspStroke && bx.strokeOpacity != null) vInspStroke.textContent = Math.round(bx.strokeOpacity) + '%';
        setColor('inspStrokeColor', bx.strokeColor);
        setChecked('inspStrokeTop', bx.strokeTop !== false);
        setChecked('inspStrokeRight', bx.strokeRight !== false);
        setChecked('inspStrokeBottom', bx.strokeBottom !== false);
        setChecked('inspStrokeLeft', bx.strokeLeft !== false);
        if (TEXTORO.Utils && typeof TEXTORO.Utils.syncSegmentedGroup === 'function') {
            TEXTORO.Utils.syncSegmentedGroup('inspStrokeAlign', (bx.strokeAlign != null) ? bx.strokeAlign : 0);
            TEXTORO.Utils.syncSegmentedGroup('inspStrokeCap', (bx.strokeCap != null) ? bx.strokeCap : 2);
            TEXTORO.Utils.syncSegmentedGroup('inspStrokeJoin', (bx.strokeJoin != null) ? bx.strokeJoin : 2);
        }
        setValue('inspStrokeDash', bx.strokeDash || 0);
        setValue('inspStrokeGap', bx.strokeGap || 0);
        var bOpVal = (bx.boxOpacity != null) ? bx.boxOpacity : 100;
        setValue('inspBoxOp', bOpVal);
        var rInspBox = getDom('rangeInspBoxOp');
        if (rInspBox) rInspBox.value = bOpVal;
        setValue('inspFillOp', bx.fillOpacity);
        var rInspFill = getDom('rangeInspFillOp');
        var vInspFill = getDom('valInspFillOp');
        if (rInspFill && bx.fillOpacity != null) rInspFill.value = bx.fillOpacity;
        if (vInspFill && bx.fillOpacity != null) vInspFill.textContent = Math.round(bx.fillOpacity) + '%';
        setColor('inspFillColor', bx.fillColor);
        setChecked('inspLockSize', bx.lockBoxSize);
    }
    
    function updateMotionTimingLockUI(syncMode) {
        var locked = (Number(syncMode) === 1);
        ['inspMotionInStart', 'inspMotionInEnd', 'inspMotionOutStart', 'inspMotionOutEnd'].forEach(function(id) {
            var el = getDom(id);
            if (!el) return;
            el.disabled = locked;
            var wrapper = el.closest ? el.closest('.precision-input-box, .nw') : null;
            if (wrapper) {
                wrapper.querySelectorAll('.step-up, .step-down').forEach(function(btn) {
                    btn.disabled = locked;
                });
            }
        });
    }

    function enforceInspectorMotionTimingGap(showNotice) {
        if (Number(currentMotionSyncMode) === 1) return { adjusted: false };
        if (!TEXTORO.Time || typeof TEXTORO.Time.enforceMarkerGap !== 'function') return { adjusted: false };
        function rN(id, def) {
            var el = getDom(id);
            var n = el ? parseFloat(el.value) : NaN;
            return isNaN(n) ? def : n;
        }
        var outS = rN('inspMotionOutStart', -1);
        var outE = rN('inspMotionOutEnd', -1);
        var outActive = (outS >= 0 && outE >= 0);
        var items = [
            { id: 'inspMotionInStart', label: 'Motion IN Start', value: rN('inspMotionInStart', 0), active: true },
            { id: 'inspMotionInEnd', label: 'Motion IN End', value: rN('inspMotionInEnd', 0.8), active: true },
            { id: 'inspMotionOutStart', label: 'Motion OUT Start', value: outS, active: outActive },
            { id: 'inspMotionOutEnd', label: 'Motion OUT End', value: outE, active: outActive }
        ];
        var res = TEXTORO.Time.enforceMarkerGap(items);
        if (res.adjusted) {
            res.adjustments.forEach(function(a) { _forceChangedIds[a.id] = true; });
            if (showNotice && TEXTORO.UI && TEXTORO.UI.StatusBar) {
                TEXTORO.UI.StatusBar.warning(res.message);
            }
        }
        return res;
    }

    /**
     * Populate Motion controls
     */
    function populateMotion(mt) {
        var fmtSec = function(v, fb) {
            if (v === null || v === undefined || !isFinite(Number(v))) return fb;
            return Number(Number(v).toFixed(4));
        };
        setValue('inspMotionInStart', fmtSec(mt.inStart, 0));
        setValue('inspMotionInEnd', fmtSec(mt.inEnd, 0.8));
        setValue('inspMotionOutStart', fmtSec(mt.outStart, -1));
        setValue('inspMotionOutEnd', fmtSec(mt.outEnd, -1));
        currentMotionSyncMode = (mt.syncMode != null) ? mt.syncMode : 1;
        setValue('inspMotionSyncMode', currentMotionSyncMode);
        updateMotionTimingLockUI(currentMotionSyncMode);
        
        // Position IN
        setChecked('inspMotionPosEnable', mt.animatePosition || false);
        setValue('inspMotionPosFromX', mt.posFromX || 0);
        setValue('inspMotionPosFromY', mt.posFromY || 0);
        setValue('inspMotionPosToX', mt.posToX || 0);
        setValue('inspMotionPosToY', mt.posToY || 0);
        
        // Position OUT
        motionLinkModes.pos = (mt.posLinkMode != null) ? Math.round(mt.posLinkMode) : 0;
        var posLinkMode = motionLinkModes.pos;
        setValue('inspMotionPosOutFromX', posLinkMode === 1 ? (mt.posOutFromX || 0) : (mt.posToX || 0));
        setValue('inspMotionPosOutFromY', posLinkMode === 1 ? (mt.posOutFromY || 0) : (mt.posToY || 0));
        setValue('inspMotionPosOutToX', posLinkMode === 1 ? (mt.posOutToX || 0) : (posLinkMode === 2 ? (2 * (mt.posToX || 0) - (mt.posFromX || 0)) : (mt.posFromX || 0)));
        setValue('inspMotionPosOutToY', posLinkMode === 1 ? (mt.posOutToY || 0) : (posLinkMode === 2 ? (2 * (mt.posToY || 0) - (mt.posFromY || 0)) : (mt.posFromY || 0)));
        
        // Scale IN
        setChecked('inspMotionScaleEnable', mt.animateScale || false);
        setValue('inspMotionScaleFrom', mt.scaleFrom != null ? mt.scaleFrom : 100);
        setValue('inspMotionScaleTo', mt.scaleTo != null ? mt.scaleTo : 100);
        
        // Scale OUT
        motionLinkModes.scale = (mt.scaleLinkMode != null) ? Math.round(mt.scaleLinkMode) : 0;
        var scaleLinkMode = motionLinkModes.scale;
        var sFVal = (mt.scaleFrom != null) ? mt.scaleFrom : 100;
        var sTVal = (mt.scaleTo != null) ? mt.scaleTo : 100;
        setValue('inspMotionScaleOutFrom', scaleLinkMode === 1 ? (mt.scaleOutFrom != null ? mt.scaleOutFrom : 100) : sTVal);
        setValue('inspMotionScaleOutTo', scaleLinkMode === 1 ? (mt.scaleOutTo != null ? mt.scaleOutTo : 100) : (scaleLinkMode === 2 ? Math.max(0, 2 * sTVal - sFVal) : sFVal));
        
        // Rotation IN
        setChecked('inspMotionRotEnable', mt.animateRotation || false);
        setValue('inspMotionRotFrom', mt.rotFrom || 0);
        setValue('inspMotionRotTo', mt.rotTo || 0);
        
        // Rotation OUT
        motionLinkModes.rot = (mt.rotLinkMode != null) ? Math.round(mt.rotLinkMode) : 0;
        var rotLinkMode = motionLinkModes.rot;
        setValue('inspMotionRotOutFrom', rotLinkMode === 1 ? (mt.rotOutFrom || 0) : (mt.rotTo || 0));
        setValue('inspMotionRotOutTo', rotLinkMode === 1 ? (mt.rotOutTo || 0) : (rotLinkMode === 2 ? (2 * (mt.rotTo || 0) - (mt.rotFrom || 0)) : (mt.rotFrom || 0)));
        
        // Opacity IN
        setChecked('inspMotionOpacityEnable', mt.animateOpacity || false);
        setValue('inspMotionOpacityFrom', mt.opacityFrom != null ? mt.opacityFrom : 0);
        setValue('inspMotionOpacityTo', mt.opacityTo != null ? mt.opacityTo : 100);
        
        // Opacity OUT
        motionLinkModes.opacity = (mt.opacityLinkMode != null) ? Math.round(mt.opacityLinkMode) : 0;
        var opacityLinkMode = motionLinkModes.opacity;
        setValue('inspMotionOpacityOutFrom', opacityLinkMode === 1 ? (mt.opacityOutFrom != null ? mt.opacityOutFrom : 100) : (mt.opacityTo != null ? mt.opacityTo : 100));
        setValue('inspMotionOpacityOutTo', opacityLinkMode === 1 ? (mt.opacityOutTo != null ? mt.opacityOutTo : 0) : (mt.opacityFrom != null ? mt.opacityFrom : 0));
        syncInspectorLinkButtons();
        
        // Easing & Physics
        var eType = mt.easingType != null ? mt.easingType : 1;
        setValue('inspMotionEasingType', eType);
        setValue('inspMotionEasingStrength', mt.easingStrength != null ? mt.easingStrength : 100);
        setValue('inspSpringStiffness', mt.springStiffness != null ? mt.springStiffness : 180);
        setValue('inspSpringDamping', mt.springDamping != null ? mt.springDamping : 18);
        setValue('inspSpringMass', mt.springMass != null ? mt.springMass : 1.0);
        setValue('inspSpringVelocityBoost', mt.springVelocityBoost != null ? mt.springVelocityBoost : 0);
        var physDrawer = getDom('inspPhysicsDrawer') || getDom('sogaPhysicsDrawer');
        if (physDrawer) {
            physDrawer.style.display = (eType === 6 || eType === 7) ? 'block' : 'none';
        }
    }
    
    /**
     * Enable / disable action buttons
     */
    function setButtonsEnabled(enabled) {
        var btnApply = getDom('btnInspApply') || getDom('btnSogaApply');
        if (btnApply) {
            btnApply.disabled = !enabled;
            btnApply.style.opacity = enabled ? '1' : '0.4';
            btnApply.style.pointerEvents = enabled ? 'auto' : 'none';
        }
    }
    
    /**
     * Capture form snapshot to compute diffs during live edit
     */
    function captureFormSnapshot() {
        var snap = {};
        ['typewriter', 'box', 'motion'].forEach(function(section) {
            var ids = INSPECTOR_FIELD_IDS[section];
            if (!ids) return;
            Object.keys(ids).forEach(function(key) {
                var id = ids[key];
                var el = getDom(id);
                if (!el) return;
                if (el.type === 'checkbox') {
                    snap[id] = el.checked;
                } else {
                    var num = parseFloat(el.value);
                    snap[id] = isNaN(num) ? String(el.value == null ? '' : el.value) : num;
                }
            });
        });
        return snap;
    }

    /**
     * Prune unchanged fields to isolate edits strictly to changed properties only
     */
    function pruneToChangedOnly(opts) {
        var baseSnap = _pendingSnapshot || formSnapshot;
        function fieldChanged(id) {
            if (_forceChangedIds[id]) return true;
            var el = getDom(id);
            if (!el || !(id in baseSnap)) return false;
            var cur;
            if (el.type === 'checkbox') {
                cur = el.checked;
            } else {
                var num = parseFloat(el.value);
                cur = isNaN(num) ? String(el.value == null ? '' : el.value) : num;
            }
            return cur !== baseSnap[id];
        }

        ['typewriter', 'box', 'motion'].forEach(function(section) {
            if (!opts[section]) return;
            if (opts[section]._standaloneColor) {
                delete opts[section]._standaloneColor;
                return;
            }
            var ids = INSPECTOR_FIELD_IDS[section];
            if (!ids) return;
            Object.keys(opts[section]).forEach(function(key) {
                var id = ids[key];
                if (id && !fieldChanged(id)) delete opts[section][key];
            });
            if (section === 'motion') {
                if (!_dirtyLinkModes.pos) delete opts.motion.posLinkMode;
                if (!_dirtyLinkModes.scale) delete opts.motion.scaleLinkMode;
                if (!_dirtyLinkModes.rot) delete opts.motion.rotLinkMode;
                if (!_dirtyLinkModes.opacity) delete opts.motion.opacityLinkMode;
            }
        });

        ['typewriter', 'box', 'motion'].forEach(function(section) {
            if (!opts[section]) return;
            var metaKeys = (section === 'motion')
                ? ['usePhysics', 'outEnable']
                : ['use4Corners'];
            var real = Object.keys(opts[section]).filter(function(k) {
                return metaKeys.indexOf(k) === -1 && opts[section][k] !== null && opts[section][k] !== undefined;
            });
            if (!real.length) delete opts[section];
        });
    }

    /**
     * Apply property changes to Host
     */
    function applyChanges() {
        cancelPendingUpdates();
        var opts = {};
        var isMulti = multiCount > 1;
        
        function getNum(id, defaultVal) {
            var el = getDom(id);
            if (!el) return defaultVal;
            var val = el.value;
            if (val === '' || val === null || val === undefined) {
                return isMulti ? defaultVal : 0;
            }
            var num = parseFloat(val);
            return isNaN(num) ? (isMulti ? defaultVal : 0) : num;
        }
        function getChecked(id, def) {
            var el = getDom(id);
            return el ? el.checked : def;
        }
        function getValue(id, def) {
            var el = getDom(id);
            return el ? el.value : def;
        }
        function getInt(id, def) {
            var num = parseInt(getValue(id, ''), 10);
            return isNaN(num) ? def : num;
        }
        
        // Typewriter
        var elTw = getDom('inspTypewriter') || getDom('sogaTypewriter');
        var elQuickTC = getDom('inspQuickTextColor');
        if (elTw && elTw.style.display !== 'none') {
            var twD = TEXTORO.Defaults.typewriter;
            var tbVal = getNum('inspTypeBlur', twD.typeBlur || 0);
            opts.typewriter = {
                twProgress: getNum('inspTwProgress', twD.twProgress),
                twAuto: getChecked('inspTwAuto', false),
                twReverse: getChecked('inspTwReverse', false),
                wordMode: getChecked('inspWordMode', false),
                randomSpeed: getNum('inspRandomSpeed', twD.randomSpeed),
                fontSize: getNum('inspFontSize', twD.fontSize || 0),
                showCursor: (tbVal > 0) ? false : getChecked('inspShowCursor', false),
                cursorBefore: getChecked('inspCursorBefore', false),
                blinkInHold: getChecked('inspBlinkInHold', true),
                cursorColor: hexToRgb(getValue('inspCursorColor', '#ffffff')),
                cursorSpacing: getNum('inspCursorSpacing', twD.cursorSpacing),
                blinkSpeed: getNum('inspBlinkSpeed', twD.blinkSpeed),
                textColor: hexToRgb(getValue('inspTextColor', '#ffffff')),
                easingType: getInt('inspEasingType', 1),
                easingStrength: getNum('inspEasingStrength', 100),
                typeBlur: tbVal,
                blurOut: getChecked('inspBlurOut', true)
            };
        } else if (elQuickTC && elQuickTC.style.display !== 'none') {
            var stEl = getDom('inspStandaloneTextColor');
            var stVal = stEl ? stEl.value : '#ffffff';
            var stFsEl = getDom('inspStandaloneFontSize');
            var stFsVal = stFsEl ? (parseFloat(stFsEl.value) || 0) : 0;
            var colorChanged = _forceChangedIds['inspStandaloneTextColor'] || (stEl && stVal !== formSnapshot['inspStandaloneTextColor']);
            var fsChanged = _forceChangedIds['inspStandaloneFontSize'] || (stFsEl && stFsVal > 0 && stFsVal !== formSnapshot['inspStandaloneFontSize']);
            if (colorChanged || fsChanged) {
                opts.typewriter = { _standaloneColor: true };
                if (colorChanged) {
                    opts.typewriter.applyTextColor = true;
                    opts.typewriter.textColor = hexToRgb(stVal);
                }
                if (fsChanged && stFsVal > 0) {
                    opts.typewriter.fontSize = stFsVal;
                }
            }
        }
        
        // Box
        var elBox = getDom('inspBox') || getDom('sogaBox');
        if (elBox && elBox.style.display !== 'none') {
            var bxD = TEXTORO.Defaults.box;
            var use4Corners = boxUse4Corners !== false;
            
            opts.box = {
                paddingLeft: getNum('inspPadL', bxD.paddingLeft),
                paddingRight: getNum('inspPadR', bxD.paddingRight),
                paddingTop: getNum('inspPadT', bxD.paddingTop),
                paddingBottom: getNum('inspPadB', bxD.paddingBottom),
                cornerFullRound: getChecked('chkInspCornerFullRound', bxD.cornerFullRound === true),
                cornerRadius: use4Corners ? null : getNum('inspCorner', 16),
                cornerTL: use4Corners ? getNum('inspCornerTL', 16) : null,
                cornerTR: use4Corners ? getNum('inspCornerTR', 16) : null,
                cornerBR: use4Corners ? getNum('inspCornerBR', 16) : null,
                cornerBL: use4Corners ? getNum('inspCornerBL', 16) : null,
                strokeWidth: getNum('inspStrokeW', bxD.strokeWidth),
                strokeOpacity: getNum('inspStrokeOp', bxD.strokeOpacity),
                strokeColor: hexToRgb(getValue('inspStrokeColor', '#ffffff')),
                strokeTop: getChecked('inspStrokeTop', true),
                strokeRight: getChecked('inspStrokeRight', true),
                strokeBottom: getChecked('inspStrokeBottom', true),
                strokeLeft: getChecked('inspStrokeLeft', true),
                strokeAlign: getInt('inspStrokeAlign', 0),
                strokeCap: getInt('inspStrokeCap', 2),
                strokeJoin: getInt('inspStrokeJoin', 2),
                strokeDash: getNum('inspStrokeDash', 0),
                strokeGap: getNum('inspStrokeGap', 0),
                boxOpacity: getNum('inspBoxOp', bxD.boxOpacity != null ? bxD.boxOpacity : 100),
                fillOpacity: getNum('inspFillOp', bxD.fillOpacity),
                fillColor: hexToRgb(getValue('inspFillColor', Array.isArray(bxD.fillColor) ? rgbToHex(bxD.fillColor) : (bxD.fillColor || '#10b981'))),
                lockBoxSize: getChecked('inspLockSize', false)
            };
        }
        
        // Motion
        var elMotion = getDom('inspMotion') || getDom('sogaMotion');
        if (elMotion && elMotion.style.display !== 'none') {
            opts.motion = collectMotionValues();
        }

        // Always isolate edits strictly to changed fields only to avoid property clobbering
        pruneToChangedOnly(opts);
        var sentSnapshot = captureFormSnapshot();
        var stSentEl = getDom('inspStandaloneTextColor');
        var sentStandaloneColor = stSentEl ? String(stSentEl.value || '') : null;
        var stFsSentEl = getDom('inspStandaloneFontSize');
        var sentStandaloneFs = stFsSentEl ? (parseFloat(stFsSentEl.value) || 0) : null;
        var sentForced = _forceChangedIds;
        var sentDirtyLinks = _dirtyLinkModes;
        _forceChangedIds = {};
        _dirtyLinkModes = {};
        if (!opts.typewriter && !opts.box && !opts.motion) {
            TEXTORO.log('No changed fields to apply');
            return;
        }

        TEXTORO.log('Inspector Apply, Multi: ' + multiCount);
        
        var funcName = (multiCount > 1) ? 'setLayerEffectValuesMulti' : 'setLayerEffectValues';
        if (_targetCompId !== null && _targetCompId !== undefined) opts.expectedCompId = _targetCompId;
        if (funcName === 'setLayerEffectValues') {
            if (_targetLayerIndex !== null && _targetLayerIndex !== undefined) opts.expectedLayerIndex = _targetLayerIndex;
            if (_targetLayerName) opts.expectedLayerName = _targetLayerName;
        }
        var reqSeq = _syncSeq;
        var wSeq = ++_writeSeq;
        _pendingSnapshot = sentSnapshot;
        var shouldRefreshAfterSyncChange = !!(opts.motion && opts.motion.syncMode !== undefined);
        
        TEXTORO.HostBridge.run(funcName, opts, function(res) {
            if (wSeq === _writeSeq) _pendingSnapshot = null;
            if (res && res.success) {
                if (reqSeq === _syncSeq && wSeq === _writeSeq) {
                    formSnapshot = sentSnapshot;
                    if (sentStandaloneColor !== null) formSnapshot['inspStandaloneTextColor'] = sentStandaloneColor;
                    if (sentStandaloneFs !== null) formSnapshot['inspStandaloneFontSize'] = sentStandaloneFs;
                    if (shouldRefreshAfterSyncChange && multiCount <= 1) {
                        // Targeted refresh of the 4 Motion timing fields only (never wipes concurrent edits in other cards)
                        TEXTORO.HostBridge.run('getLayerEffectValues', null, function(mRes) {
                            if (reqSeq !== _syncSeq || !mRes || !mRes.success || !mRes.data || !mRes.data.motion) return;
                            var mt2 = mRes.data.motion;
                            _isPopulating = true;
                            try {
                                setValue('inspMotionInStart', mt2.inStart != null ? mt2.inStart : 0);
                                setValue('inspMotionInEnd', mt2.inEnd != null ? mt2.inEnd : 0.8);
                                setValue('inspMotionOutStart', mt2.outStart != null ? mt2.outStart : -1);
                                setValue('inspMotionOutEnd', mt2.outEnd != null ? mt2.outEnd : -1);
                                ['inspMotionInStart', 'inspMotionInEnd', 'inspMotionOutStart', 'inspMotionOutEnd'].forEach(function(fid) {
                                    var fEl = getDom(fid);
                                    if (fEl) {
                                        var fv = parseFloat(fEl.value);
                                        formSnapshot[fid] = isNaN(fv) ? String(fEl.value || '') : fv;
                                    }
                                });
                            } finally {
                                _isPopulating = false;
                            }
                        });
                    }
                }
                TEXTORO.UI.StatusBar.success('Changes applied');
            } else if (res && res.staleTarget) {
                refresh();
            } else {
                for (var fk in sentForced) {
                    if (Object.prototype.hasOwnProperty.call(sentForced, fk)) {
                        _forceChangedIds[fk] = sentForced[fk];
                    }
                }
                for (var dlk in sentDirtyLinks) {
                    if (Object.prototype.hasOwnProperty.call(sentDirtyLinks, dlk)) {
                        _dirtyLinkModes[dlk] = sentDirtyLinks[dlk];
                    }
                }
                TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
            }
        });
    }
    
    /**
     * Collect Motion values from Inspector
     */
    function collectMotionValues() {
        function getNumSafe(id, def) {
            var el = getDom(id);
            if (!el) return def;
            var val = parseFloat(el.value);
            return isNaN(val) ? def : val;
        }
        function getCheckedSafe(id, def) {
            var el = getDom(id);
            return el ? el.checked : def;
        }
        
        return {
            inStart: getNumSafe('inspMotionInStart', 0),
            inEnd: getNumSafe('inspMotionInEnd', 0.8),
            outStart: getNumSafe('inspMotionOutStart', -1),
            outEnd: getNumSafe('inspMotionOutEnd', -1),
            syncMode: (function() {
                var smEl = getDom('inspMotionSyncMode');
                var smVal = smEl ? parseInt(smEl.value, 10) : NaN;
                return isNaN(smVal) ? currentMotionSyncMode : smVal;
            })(),
            outEnable: (getNumSafe('inspMotionOutStart', -1) >= 0 && getNumSafe('inspMotionOutEnd', -1) >= 0),
            animatePosition: getCheckedSafe('inspMotionPosEnable', false),
            posFromX: getNumSafe('inspMotionPosFromX', 0),
            posFromY: getNumSafe('inspMotionPosFromY', 0),
            posToX: getNumSafe('inspMotionPosToX', 0),
            posToY: getNumSafe('inspMotionPosToY', 0),
            posLinkMode: motionLinkModes.pos,
            posOutFromX: getNumSafe('inspMotionPosOutFromX', 0),
            posOutFromY: getNumSafe('inspMotionPosOutFromY', 0),
            posOutToX: getNumSafe('inspMotionPosOutToX', 0),
            posOutToY: getNumSafe('inspMotionPosOutToY', 0),
            animateScale: getCheckedSafe('inspMotionScaleEnable', false),
            scaleFrom: getNumSafe('inspMotionScaleFrom', 100),
            scaleTo: getNumSafe('inspMotionScaleTo', 100),
            scaleLinkMode: motionLinkModes.scale,
            scaleOutFrom: getNumSafe('inspMotionScaleOutFrom', 100),
            scaleOutTo: getNumSafe('inspMotionScaleOutTo', 100),
            animateRotation: getCheckedSafe('inspMotionRotEnable', false),
            rotFrom: getNumSafe('inspMotionRotFrom', 0),
            rotTo: getNumSafe('inspMotionRotTo', 0),
            rotLinkMode: motionLinkModes.rot,
            rotOutFrom: getNumSafe('inspMotionRotOutFrom', 0),
            rotOutTo: getNumSafe('inspMotionRotOutTo', 0),
            animateOpacity: getCheckedSafe('inspMotionOpacityEnable', false),
            opacityFrom: getNumSafe('inspMotionOpacityFrom', 0),
            opacityTo: getNumSafe('inspMotionOpacityTo', 100),
            opacityLinkMode: motionLinkModes.opacity,
            opacityOutFrom: getNumSafe('inspMotionOpacityOutFrom', 100),
            opacityOutTo: getNumSafe('inspMotionOpacityOutTo', 0),
            easingType: (function() {
                var easingEl = getDom('inspMotionEasingType');
                var easingVal = parseInt(easingEl ? easingEl.value : '', 10);
                return isNaN(easingVal) ? 1 : easingVal;
            })(),
            easingStrength: getNumSafe('inspMotionEasingStrength', 100),
            springStiffness: getNumSafe('inspSpringStiffness', 180),
            springDamping: getNumSafe('inspSpringDamping', 18),
            springMass: getNumSafe('inspSpringMass', 1.0),
            springVelocityBoost: getNumSafe('inspSpringVelocityBoost', 0),
            usePhysics: (function() {
                var easingEl = getDom('inspMotionEasingType');
                var easingVal = parseInt(easingEl ? easingEl.value : '', 10);
                return (easingVal === 6 || easingVal === 7);
            })()
        };
    }
    
    /**
     * Save Motion Preset from Inspector
     */
    function saveMotionPreset() {
        TEXTORO.UI.Modals.showInput({
            title: 'Save Motion Preset',
            label: 'Preset Name:',
            value: '',
            placeholder: 'My Motion Preset',
            showIcon: false,
            onOK: function(name, icon) {
                if (!name || !name.trim()) return;
                
                name = name.trim();
                var values = collectMotionValues();
                
                var presetData = {
                    category: 'motion',
                    name: name,
                    faIcon: 'ph-bold ph-wave-sine',
                    inLibrary: true,
                    values: values
                };
                
                TEXTORO.HostBridge.run('savePreset', presetData, function(res) {
                    if (res.success) {
                        TEXTORO.UI.StatusBar.success('Motion preset "' + name + '" saved');
                        if (TEXTORO.Panels.Presets && TEXTORO.Panels.Presets.load) {
                            TEXTORO.Panels.Presets.load(true);
                        }
                        if (TEXTORO.Panels.Motion && TEXTORO.Panels.Motion.reloadPresets) {
                            TEXTORO.Panels.Motion.reloadPresets();
                        }
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + res.error);
                    }
                });
            }
        });
    }
    
    // Helper functions
    function setValue(id, value) {
        var el = getDom(id);
        if (el) {
            el.value = value;
            if (el.tagName === 'SELECT' && TEXTORO.UI && TEXTORO.UI.CustomSelect) {
                TEXTORO.UI.CustomSelect.sync(el);
            }
        }
    }
    
    function setChecked(id, checked) {
        var el = getDom(id);
        if (el) el.checked = checked;
    }
    
    function setColor(id, rgbArray) {
        var el = getDom(id);
        if (el && rgbArray) {
            var hex = rgbToHex(rgbArray);
            el.value = hex.toLowerCase();
            if (TEXTORO.UI && TEXTORO.UI.Modals && typeof TEXTORO.UI.Modals.syncColorInput === 'function') {
                TEXTORO.UI.Modals.syncColorInput(el);
            }
        }
    }
    
    function rgbToHex(rgb) {
        return (TEXTORO.Utils && TEXTORO.Utils.rgbToHex) ? TEXTORO.Utils.rgbToHex(rgb) : '#ffffff';
    }

    function hexToRgb(hex) {
        if (Array.isArray(hex)) return hex;
        return (TEXTORO.Utils && TEXTORO.Utils.hexToRgb) ? TEXTORO.Utils.hexToRgb(hex) : [1, 1, 1];
    }
    
    // Public API
    return {
        init: init,
        refresh: refresh,
        applyChanges: applyChanges,
        showEmpty: showEmpty,
        cancelPendingUpdates: cancelPendingUpdates,
        hasPendingWrite: function() { return !!(debounceTimer || _pendingSnapshot); },
        getMultiCount: function() { return multiCount; },
        clearDomCache: clearDomCache
    };
})();

// Backward compatibility aliases
TEXTORO.Panels.Soga = TEXTORO.Panels.Inspector;
window.initInspectorPanel = function() { TEXTORO.Panels.Inspector.init(); };
window.refreshInspectorPanel = function() { TEXTORO.Panels.Inspector.refresh(); };
window.applyInspectorChanges = function() { TEXTORO.Panels.Inspector.applyChanges(); };
window.initSogaPanel = window.initInspectorPanel;
window.refreshSogaPanel = window.refreshInspectorPanel;
window.refreshSogaFromLayer = window.refreshInspectorPanel;
window.applySogaChanges = window.applyInspectorChanges;
window.showSogaEmpty = function() { TEXTORO.Panels.Inspector.showEmpty(); };
var sogaMultiCount = 0;
var sogaDebounceTimer = null;
