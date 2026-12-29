/**
 * TEXTORO - Box Panel Module
 * Box Panel Controller with Live 2-Way Property Binding
 * @version 3.4.0
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Box = (function() {
    'use strict';
    
    var _updateTimer = null;
    var _syncSeq = 0;
    var _writeSeq = 0;
    var _isUpdatingFromHost = false;
    var _layerSnapshot = null;
    var _pendingSnapshot = null;
    var _targetCompId = null;
    var _targetLayerIndex = null;
    var _targetLayerName = null;
    var _multiTextCount = 0;
    var _lastStrokeWidth = 0;

    function cancelPendingUpdates() {
        if (_updateTimer) {
            clearTimeout(_updateTimer);
            _updateTimer = null;
        }
    }

    /**
     * Initialize Box Panel
     */
    function init() {
        bindEvents();
        syncCornerPresetsUI();
        TEXTORO.log('BoxPanel initialized');
    }
    
    /**
     * Bind UI Events & Live Edit Listeners
     */
    function bindEvents() {
        // 4 Corners checkbox - toggle between single/4 corners mode
        var chk4Corners = document.getElementById('chk4Corners');
        if (chk4Corners) {
            chk4Corners.addEventListener('change', function() {
                var use4Corners = this.checked;
                var fourCornersRow = document.getElementById('fourCornersRow');
                var singleCornerRow = document.getElementById('singleCornerRow');
                
                if (use4Corners) {
                    if (!_isUpdatingFromHost) {
                        var chkFull4 = document.getElementById('chkCornerFullRound');
                        if (chkFull4 && chkFull4.checked) chkFull4.checked = false;
                    }
                    if (fourCornersRow) fourCornersRow.style.display = '';
                    if (singleCornerRow) singleCornerRow.style.display = 'none';
                    var radiusEl = document.getElementById('numCorner');
                    var radiusVal = (radiusEl && radiusEl.value !== '') ? radiusEl.value : '16';
                    ['numCornerTL', 'numCornerTR', 'numCornerBL', 'numCornerBR'].forEach(function(id) {
                        var el = document.getElementById(id);
                        if (el) el.value = radiusVal;
                    });
                } else {
                    if (fourCornersRow) fourCornersRow.style.display = 'none';
                    if (singleCornerRow) singleCornerRow.style.display = '';
                    var tlEl = document.getElementById('numCornerTL');
                    var uniEl = document.getElementById('numCorner');
                    if (tlEl && uniEl && tlEl.value !== '') {
                        uniEl.value = tlEl.value;
                    }
                }
                syncCornerPresetsUI();
            });
        }

        // Smart Full-Round (Auto Half-Circle / Pill) + Quick Radius Presets
        function toggleFullRound(forceVal) {
            var chk = document.getElementById('chkCornerFullRound');
            if (!chk) return;
            var next = (typeof forceVal === 'boolean') ? forceVal : !chk.checked;
            chk.checked = next;
            syncCornerPresetsUI();
            if (!_isUpdatingFromHost) {
                debouncedUpdate(50);
            }
        }

        var btnFullRound = document.getElementById('btnCornerFullRound');
        if (btnFullRound) {
            btnFullRound.addEventListener('click', function(e) {
                e.preventDefault();
                toggleFullRound();
            });
        }

        var presetsBar = document.getElementById('boxCornerPresets');
        if (presetsBar) {
            presetsBar.addEventListener('click', function(e) {
                var btn = e.target && e.target.closest ? e.target.closest('.corner-preset-chip') : null;
                if (!btn) return;
                var raw = btn.getAttribute('data-radius');
                if (raw === 'full') {
                    toggleFullRound();
                    return;
                }
                var val = parseFloat(raw);
                if (isNaN(val)) return;
                var chkFull = document.getElementById('chkCornerFullRound');
                if (chkFull) chkFull.checked = false;
                var is4C = TEXTORO.Utils.getChecked('chk4Corners', false);
                if (is4C) {
                    ['numCornerTL', 'numCornerTR', 'numCornerBL', 'numCornerBR'].forEach(function(cid) {
                        var cel = document.getElementById(cid);
                        if (cel) cel.value = val;
                    });
                } else {
                    var cEl = document.getElementById('numCorner');
                    if (cEl) cEl.value = val;
                }
                syncCornerPresetsUI();
                if (!_isUpdatingFromHost) {
                    debouncedUpdate(50);
                }
            });
        }

        // Manual corner numeric edit turns off Smart Full-Round automatically
        ['numCorner', 'numCornerTL', 'numCornerTR', 'numCornerBL', 'numCornerBR'].forEach(function(cid) {
            var cel = document.getElementById(cid);
            if (!cel) return;
            cel.addEventListener('input', function() {
                if (_isUpdatingFromHost) return;
                var chkFull = document.getElementById('chkCornerFullRound');
                if (chkFull && chkFull.checked) chkFull.checked = false;
                syncCornerPresetsUI();
            });
            cel.addEventListener('change', function() {
                if (_isUpdatingFromHost) return;
                var chkFull = document.getElementById('chkCornerFullRound');
                if (chkFull && chkFull.checked) chkFull.checked = false;
                syncCornerPresetsUI();
            });
        });

        // Live input listeners for all numeric & checkbox controls
        var liveControlIds = [
            'numPadL', 'numPadR', 'numPadT', 'numPadB',
            'chk4Corners', 'chkCornerFullRound', 'numCorner', 'numCornerTL', 'numCornerTR', 'numCornerBL', 'numCornerBR',
            'numStrokeW', 'numStrokeOp', 'numStrokeDash', 'numStrokeGap',
            'chkStrokeTop', 'chkStrokeRight', 'chkStrokeBottom', 'chkStrokeLeft',
            'numStrokeAlign', 'numStrokeCap', 'numStrokeJoin',
            'numBoxOp', 'numFillOp', 'numTrimStart', 'numTrimEnd', 'numTrimOffset', 'numPathOffset',
            'chkLockSize'
        ];

        function bindOpacitySliderSync(rangeId, numId, badgeId) {
            var rangeEl = document.getElementById(rangeId);
            var numEl = document.getElementById(numId);
            var badgeEl = badgeId ? document.getElementById(badgeId) : null;
            if (!rangeEl || !numEl) return;

            function syncDisplay(v) {
                var n = parseFloat(v);
                if (isNaN(n)) n = 100;
                n = Math.max(0, Math.min(100, n));
                rangeEl.value = n;
                if (badgeEl) badgeEl.textContent = Math.round(n) + '%';
            }

            rangeEl.addEventListener('input', function() {
                numEl.value = this.value;
                if (badgeEl) badgeEl.textContent = Math.round(parseFloat(this.value) || 0) + '%';
                if (!_isUpdatingFromHost) {
                    debouncedUpdate(150);
                    if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncBox) {
                        TEXTORO.UI.SubBar.syncBox();
                    }
                }
            });
            rangeEl.addEventListener('change', function() {
                numEl.value = this.value;
                if (badgeEl) badgeEl.textContent = Math.round(parseFloat(this.value) || 0) + '%';
                if (!_isUpdatingFromHost) {
                    debouncedUpdate(50);
                    if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncBox) {
                        TEXTORO.UI.SubBar.syncBox();
                    }
                }
            });
            numEl.addEventListener('input', function() { syncDisplay(this.value); });
            numEl.addEventListener('change', function() { syncDisplay(this.value); });
        }

        bindOpacitySliderSync('rangeBoxOp', 'numBoxOp', null);
        bindOpacitySliderSync('rangeStrokeOp', 'numStrokeOp', 'valStrokeOp');
        bindOpacitySliderSync('rangeFillOp', 'numFillOp', 'valFillOp');

        if (TEXTORO.Utils && typeof TEXTORO.Utils.bindSegmentedGroups === 'function') {
            TEXTORO.Utils.bindSegmentedGroups(document.getElementById('panel-box') || document);
        }

        var initSwEl = document.getElementById('numStrokeW');
        _lastStrokeWidth = initSwEl ? (parseFloat(initSwEl.value) || 0) : 0;

        function maybeAutoEnableStrokeOpacity(swInput) {
            var nextW = parseFloat(swInput.value) || 0;
            var prevW = _lastStrokeWidth;
            _lastStrokeWidth = nextW;
            if (prevW <= 0 && nextW > 0) {
                var opEl = document.getElementById('numStrokeOp');
                var curOp = opEl ? (parseFloat(opEl.value) || 0) : 100;
                if (opEl && curOp <= 0) {
                    opEl.value = 100;
                    var rOp = document.getElementById('rangeStrokeOp');
                    var vOp = document.getElementById('valStrokeOp');
                    if (rOp) rOp.value = 100;
                    if (vOp) vOp.textContent = '100%';
                }
            }
        }

        liveControlIds.forEach(function(id) {
            var el = document.getElementById(id);
            if (!el) return;

            el.addEventListener('input', function() {
                if (_isUpdatingFromHost) return;
                if (id === 'numStrokeW') maybeAutoEnableStrokeOpacity(el);
                debouncedUpdate(150);
                if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncBox) {
                    TEXTORO.UI.SubBar.syncBox();
                }
            });

            el.addEventListener('change', function() {
                if (_isUpdatingFromHost) return;
                if (id === 'numStrokeW') maybeAutoEnableStrokeOpacity(el);
                debouncedUpdate(50);
                if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncBox) {
                    TEXTORO.UI.SubBar.syncBox();
                }
            });
        });

        // Color controls
        ['colorStroke', 'colorFill'].forEach(function(id) {
            var el = document.getElementById(id);
            if (!el) return;

            function updateHexDisplay() {
                var box = el.closest('.precision-color-box');
                if (box) {
                    var hexSpan = box.querySelector('.ci-hex-code');
                    if (hexSpan) hexSpan.textContent = el.value.toUpperCase();
                }
            }

            el.addEventListener('input', function() {
                updateHexDisplay();
                if (_isUpdatingFromHost) return;
                debouncedUpdate(150);
            });

            el.addEventListener('change', function() {
                updateHexDisplay();
                if (_isUpdatingFromHost) return;
                debouncedUpdate(50);
            });
        });
    }
    
    function syncCornerPresetsUI() {
        var isFull = TEXTORO.Utils.getChecked('chkCornerFullRound', false);
        var is4C = TEXTORO.Utils.getChecked('chk4Corners', false);
        var wrap = document.getElementById('boxCornerInputWrap');
        var row4 = document.getElementById('fourCornersRow');
        var unitTag = document.getElementById('boxCornerUnitTag');
        var btnFull = document.getElementById('btnCornerFullRound');
        var chipFull = document.getElementById('chipCornerFullRound');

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
            if (is4C) {
                var tl = parseFloat((document.getElementById('numCornerTL') || {}).value);
                var tr = parseFloat((document.getElementById('numCornerTR') || {}).value);
                var bl = parseFloat((document.getElementById('numCornerBL') || {}).value);
                var br = parseFloat((document.getElementById('numCornerBR') || {}).value);
                if (!isNaN(tl) && tl === tr && tl === bl && tl === br) activeVal = tl;
            } else {
                var u = parseFloat((document.getElementById('numCorner') || {}).value);
                if (!isNaN(u)) activeVal = u;
            }
        }

        var bar = document.getElementById('boxCornerPresets');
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
     * Collect Box values from DOM
     */
    function getValues() {
        var use4Corners = TEXTORO.Utils.getChecked('chk4Corners', false);
        var cornerFullRound = TEXTORO.Utils.getChecked('chkCornerFullRound', false);
        var singleRadius = TEXTORO.Utils.getNum('numCorner', 16);
        
        var cornerTL, cornerTR, cornerBL, cornerBR;
        
        if (use4Corners) {
            var tlEl = document.getElementById('numCornerTL');
            var trEl = document.getElementById('numCornerTR');
            var blEl = document.getElementById('numCornerBL');
            var brEl = document.getElementById('numCornerBR');
            
            cornerTL = (tlEl && tlEl.value !== '') ? parseFloat(tlEl.value) : 16;
            cornerTR = (trEl && trEl.value !== '') ? parseFloat(trEl.value) : 16;
            cornerBL = (blEl && blEl.value !== '') ? parseFloat(blEl.value) : 16;
            cornerBR = (brEl && brEl.value !== '') ? parseFloat(brEl.value) : 16;
            
            if (isNaN(cornerTL)) cornerTL = 16;
            if (isNaN(cornerTR)) cornerTR = 16;
            if (isNaN(cornerBL)) cornerBL = 16;
            if (isNaN(cornerBR)) cornerBR = 16;
        }
        
        var colorStrokeEl = document.getElementById('colorStroke');
        var colorFillEl = document.getElementById('colorFill');
        
        return {
            paddingLeft: TEXTORO.Utils.getNum('numPadL', 45),
            paddingRight: TEXTORO.Utils.getNum('numPadR', 45),
            paddingTop: TEXTORO.Utils.getNum('numPadT', 20),
            paddingBottom: TEXTORO.Utils.getNum('numPadB', 20),
            use4Corners: use4Corners,
            cornerFullRound: cornerFullRound,
            cornerRadius: use4Corners ? null : singleRadius,
            cornerTL: use4Corners ? cornerTL : null,
            cornerTR: use4Corners ? cornerTR : null,
            cornerBL: use4Corners ? cornerBL : null,
            cornerBR: use4Corners ? cornerBR : null,
            strokeWidth: TEXTORO.Utils.getNum('numStrokeW', 0),
            strokeOpacity: TEXTORO.Utils.getNum('numStrokeOp', 0),
            strokeColor: TEXTORO.Utils.hexToRgb(colorStrokeEl ? colorStrokeEl.value : '#ffffff'),
            strokeTop: TEXTORO.Utils.getChecked('chkStrokeTop', true),
            strokeRight: TEXTORO.Utils.getChecked('chkStrokeRight', true),
            strokeBottom: TEXTORO.Utils.getChecked('chkStrokeBottom', true),
            strokeLeft: TEXTORO.Utils.getChecked('chkStrokeLeft', true),
            strokeAlign: Math.round(TEXTORO.Utils.getNum('numStrokeAlign', 0)),
            strokeCap: Math.round(TEXTORO.Utils.getNum('numStrokeCap', 2)),
            strokeJoin: Math.round(TEXTORO.Utils.getNum('numStrokeJoin', 2)),
            strokeDash: TEXTORO.Utils.getNum('numStrokeDash', 0),
            strokeGap: TEXTORO.Utils.getNum('numStrokeGap', 0),
            boxOpacity: TEXTORO.Utils.getNum('numBoxOp', 100),
            fillOpacity: TEXTORO.Utils.getNum('numFillOp', 100),
            fillColor: TEXTORO.Utils.hexToRgb(colorFillEl ? colorFillEl.value : '#10b981'),
            trimStart: TEXTORO.Utils.getNum('numTrimStart', 0),
            trimEnd: TEXTORO.Utils.getNum('numTrimEnd', 100),
            trimOffset: TEXTORO.Utils.getNum('numTrimOffset', 0),
            pathOffset: TEXTORO.Utils.getNum('numPathOffset', 0),
            lockBoxSize: TEXTORO.Utils.getChecked('chkLockSize', false),
            parentToText: true,
            autoResize: !TEXTORO.Utils.getChecked('chkLockSize', false),
            hideWhenEmpty: true
        };
    }
    
    /**
     * Debounced live update to active layer
     */
    function debouncedUpdate(delay) {
        _syncSeq++; // Invalidate any older in-flight syncFromLayer response
        if (_updateTimer) clearTimeout(_updateTimer);
        _updateTimer = setTimeout(function() {
            update();
        }, delay || 150);
    }

    /**
     * Update active layer box properties live
     */
    function update(callback) {
        if (_updateTimer) {
            clearTimeout(_updateTimer);
            _updateTimer = null;
        }
        var baseSnap = _pendingSnapshot || _layerSnapshot;
        if (!baseSnap) {
            if (typeof callback === 'function') callback({ success: true });
            return;
        }
        var values = getValues();
        var payload = (TEXTORO.Utils && typeof TEXTORO.Utils.diffObjects === 'function')
            ? TEXTORO.Utils.diffObjects(values, baseSnap, [
                ['use4Corners', 'cornerFullRound', 'cornerRadius', 'cornerTL', 'cornerTR', 'cornerBL', 'cornerBR']
            ])
            : values;

        if (!Object.keys(payload).length) {
            if (typeof callback === 'function') callback({ success: true });
            return;
        }

        var reqSeq = _syncSeq;
        var wSeq = ++_writeSeq;
        _pendingSnapshot = values;
        var writeReq = { box: payload };
        if (_targetCompId !== null && _targetCompId !== undefined) writeReq.expectedCompId = _targetCompId;
        var hostFn = (_multiTextCount > 1) ? 'setLayerEffectValuesMulti' : 'setLayerEffectValues';
        if (hostFn === 'setLayerEffectValues') {
            if (_targetLayerIndex !== null && _targetLayerIndex !== undefined) writeReq.expectedLayerIndex = _targetLayerIndex;
            if (_targetLayerName) writeReq.expectedLayerName = _targetLayerName;
        }
        TEXTORO.HostBridge.run(hostFn, writeReq, function(res) {
            if (wSeq === _writeSeq) _pendingSnapshot = null;
            if (res && res.success) {
                if (reqSeq === _syncSeq && wSeq === _writeSeq) {
                    _layerSnapshot = values;
                }
                TEXTORO.log('Box properties updated on layer');
            } else if (res && res.staleTarget) {
                syncFromLayer();
            } else {
                var errMsg = (res && res.error) ? res.error : 'Update failed';
                TEXTORO.error('[BoxPanel] live update failed: ' + errMsg);
                if (TEXTORO.UI && TEXTORO.UI.StatusBar && errMsg.indexOf('Select a text layer') === -1 && errMsg.indexOf('Open a composition') === -1) {
                    TEXTORO.UI.StatusBar.error('Error: ' + errMsg);
                }
            }
            if (typeof callback === 'function') callback(res);
        });
    }

    /**
     * Synchronize DOM fields from active AE layer
     */
    function syncFromLayer(callback) {
        cancelPendingUpdates();
        _pendingSnapshot = null;
        var seq = ++_syncSeq;
        TEXTORO.HostBridge.run('getLayerEffectValues', null, function(res) {
            if (seq !== _syncSeq) {
                if (typeof callback === 'function') callback(false, res);
                return;
            }
            if (!res || !res.success || !res.data || !res.data.box) {
                _layerSnapshot = null;
                _targetCompId = (res && res.success && res.data && Number(res.data.compId) > 0) ? Number(res.data.compId) : null;
                _targetLayerIndex = null;
                _targetLayerName = null;
                _multiTextCount = 0;
                if (typeof callback === 'function') callback(false, res);
                return;
            }

            var box = res.data.box;
            _targetCompId = (Number(res.data.compId) > 0) ? Number(res.data.compId) : null;
            _targetLayerIndex = (res.data.layerIndex !== undefined && res.data.layerIndex !== null) ? res.data.layerIndex : null;
            _targetLayerName = res.data.layerName || null;
            _multiTextCount = (typeof res.data.multiCount === 'number') ? res.data.multiCount : (res.data.layerName ? 1 : 0);
            _isUpdatingFromHost = true;

            try {
                function setNum(id, val) {
                    var el = document.getElementById(id);
                    if (el && val !== undefined && val !== null) el.value = val;
                }
                function setChk(id, val) {
                    var el = document.getElementById(id);
                    if (el && val !== undefined && val !== null) el.checked = !!val;
                }
                function setColor(id, rgbArr) {
                    var el = document.getElementById(id);
                    if (!el || !rgbArr) return;
                    var hex = TEXTORO.Utils.rgbToHex(rgbArr);
                    el.value = hex.toLowerCase();
                    if (TEXTORO.UI && TEXTORO.UI.Modals && typeof TEXTORO.UI.Modals.syncColorInput === 'function') {
                        TEXTORO.UI.Modals.syncColorInput(el);
                    }
                }

                setNum('numPadL', box.paddingLeft);
                setNum('numPadR', box.paddingRight);
                setNum('numPadT', box.paddingTop);
                setNum('numPadB', box.paddingBottom);

                setChk('chk4Corners', box.use4Corners);
                setChk('chkCornerFullRound', !!box.cornerFullRound);
                var fourCornersRow = document.getElementById('fourCornersRow');
                var singleCornerRow = document.getElementById('singleCornerRow');
                if (box.use4Corners) {
                    if (fourCornersRow) fourCornersRow.style.display = '';
                    if (singleCornerRow) singleCornerRow.style.display = 'none';
                    setNum('numCornerTL', box.cornerTL != null ? box.cornerTL : 16);
                    setNum('numCornerTR', box.cornerTR != null ? box.cornerTR : 16);
                    setNum('numCornerBL', box.cornerBL != null ? box.cornerBL : 16);
                    setNum('numCornerBR', box.cornerBR != null ? box.cornerBR : 16);
                } else {
                    if (fourCornersRow) fourCornersRow.style.display = 'none';
                    if (singleCornerRow) singleCornerRow.style.display = '';
                    setNum('numCorner', box.cornerRadius != null ? box.cornerRadius : 16);
                }
                syncCornerPresetsUI();

                setNum('numStrokeW', box.strokeWidth);
                _lastStrokeWidth = (box.strokeWidth != null) ? (parseFloat(box.strokeWidth) || 0) : 0;
                setNum('numStrokeOp', box.strokeOpacity);
                var rStroke = document.getElementById('rangeStrokeOp');
                var vStroke = document.getElementById('valStrokeOp');
                if (rStroke && box.strokeOpacity != null) rStroke.value = box.strokeOpacity;
                if (vStroke && box.strokeOpacity != null) vStroke.textContent = Math.round(box.strokeOpacity) + '%';
                setColor('colorStroke', box.strokeColor);
                setChk('chkStrokeTop', box.strokeTop !== false);
                setChk('chkStrokeRight', box.strokeRight !== false);
                setChk('chkStrokeBottom', box.strokeBottom !== false);
                setChk('chkStrokeLeft', box.strokeLeft !== false);
                if (TEXTORO.Utils && typeof TEXTORO.Utils.syncSegmentedGroup === 'function') {
                    TEXTORO.Utils.syncSegmentedGroup('numStrokeAlign', (box.strokeAlign != null) ? box.strokeAlign : 0);
                    TEXTORO.Utils.syncSegmentedGroup('numStrokeCap', (box.strokeCap != null) ? box.strokeCap : 2);
                    TEXTORO.Utils.syncSegmentedGroup('numStrokeJoin', (box.strokeJoin != null) ? box.strokeJoin : 2);
                }
                setNum('numStrokeDash', box.strokeDash);
                setNum('numStrokeGap', box.strokeGap);

                var bOpVal = (box.boxOpacity !== undefined && box.boxOpacity !== null) ? box.boxOpacity : 100;
                setNum('numBoxOp', bOpVal);
                var rBox = document.getElementById('rangeBoxOp');
                if (rBox) rBox.value = bOpVal;

                setNum('numFillOp', box.fillOpacity);
                var rFill = document.getElementById('rangeFillOp');
                var vFill = document.getElementById('valFillOp');
                if (rFill && box.fillOpacity != null) rFill.value = box.fillOpacity;
                if (vFill && box.fillOpacity != null) vFill.textContent = Math.round(box.fillOpacity) + '%';
                setColor('colorFill', box.fillColor);

                setNum('numTrimStart', box.trimStart);
                setNum('numTrimEnd', box.trimEnd);
                setNum('numTrimOffset', box.trimOffset);
                setNum('numPathOffset', box.pathOffset);

                setChk('chkLockSize', box.lockBoxSize);

                if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncBox) {
                    TEXTORO.UI.SubBar.syncBox();
                }

                _layerSnapshot = getValues();
                TEXTORO.log('BoxPanel synced from active layer');
            } catch(e) {
                TEXTORO.error('Error syncing BoxPanel from layer: ' + e);
            } finally {
                _isUpdatingFromHost = false;
            }

            if (typeof callback === 'function') callback(true, res.data);
        });
    }

    /**
     * Create Box
     */
    function create() {
        cancelPendingUpdates();
        var reqSeq = ++_syncSeq;
        var values = getValues();
        TEXTORO.UI.StatusBar.set('Creating Box...', '');
        
        TEXTORO.HostBridge.run('getMultiSelectionInfo', null, function(selRes) {
            if (reqSeq !== _syncSeq) return;
            var count = (selRes && selRes.success && selRes.data) ? selRes.data.count : 1;
            var hostFn = (count > 1) ? 'createBoxMulti' : 'createBox';
            TEXTORO.HostBridge.run(hostFn, values, function(res) {
                if (reqSeq !== _syncSeq) return;
                if (res && res.success) {
                    _layerSnapshot = values;
                    _pendingSnapshot = null;
                    TEXTORO.HostBridge.run('getLayerEffectValues', null, function(idRes) {
                        if (reqSeq !== _syncSeq || !idRes || !idRes.success || !idRes.data) return;
                        _targetCompId = (Number(idRes.data.compId) > 0) ? Number(idRes.data.compId) : null;
                        _targetLayerIndex = (idRes.data.layerIndex != null) ? idRes.data.layerIndex : null;
                        _targetLayerName = idRes.data.layerName || null;
                        _multiTextCount = (typeof idRes.data.multiCount === 'number') ? idRes.data.multiCount : (idRes.data.layerName ? 1 : 0);
                    });
                    TEXTORO.UI.StatusBar.success(count > 1 ? ('Box created on ' + count + ' layers!') : 'Box created!');
                } else {
                    TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
                }
            });
        });
    }
    
    /**
     * Remove Box
     */
    function remove() {
        cancelPendingUpdates();
        var reqSeq = ++_syncSeq;
        TEXTORO.HostBridge.run('removeBox', null, function(res) {
            if (reqSeq !== _syncSeq) return;
            if (res && res.success) {
                _layerSnapshot = null;
                _pendingSnapshot = null;
                _targetCompId = null;
                _targetLayerIndex = null;
                _targetLayerName = null;
                _multiTextCount = 0;
                TEXTORO.UI.StatusBar.success('Box removed');
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
            }
        });
    }
    
    // Public API
    return {
        init: init,
        getValues: getValues,
        update: update,
        debouncedUpdate: debouncedUpdate,
        syncFromLayer: syncFromLayer,
        cancelPendingUpdates: cancelPendingUpdates,
        clearLayerSnapshot: function() { cancelPendingUpdates(); _layerSnapshot = null; _pendingSnapshot = null; _targetCompId = null; _targetLayerIndex = null; _targetLayerName = null; _multiTextCount = 0; },
        hasPendingWrite: function() { return !!(_updateTimer || _pendingSnapshot); },
        create: create,
        apply: create,  // Alias
        remove: remove
    };
})();
