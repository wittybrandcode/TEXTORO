/**
 * TEXTORO - Secondary SubBar Controller
 * شريط التحكم الثانوي الثابت للتبويبات
 * @version 1.1.0
 */

TEXTORO.UI = TEXTORO.UI || {};

TEXTORO.UI.SubBar = (function() {
    'use strict';

    function init() {
        bindTypewriterSubbar();
        bindBoxSubbar();
        bindInspectorSubbar();
        bindMarkersSubbar();
        bindMotionSubbar();
        bindUniversalExpandAllButtons();
        syncAll();

        TEXTORO.log('SubBar initialized');
    }

    /**
     * 1. Typewriter Subbar
     */
    function bindTypewriterSubbar() {
        // Toggle Word Mode (chk change event already triggers TypewriterPanel update)
        bindToggle('subTypeWordMode', 'chkWordMode');

        // Toggle Cursor
        bindToggle('subTypeCursor', 'chkCursor', function() {
            var chk = document.getElementById('chkCursor');
            if (chk && chk.checked) {
                var rBlur = document.getElementById('rangeTypeBlur');
                var vBlur = document.getElementById('valTypeBlur');
                if (rBlur && (parseFloat(rBlur.value) || 0) > 0) {
                    rBlur.value = 0;
                    if (vBlur) vBlur.textContent = '0px';
                    rBlur.dispatchEvent(new Event('input', { bubbles: true }));
                }
            }
            syncTypewriter();
        });

        // Toggle Cursor Before Text
        bindToggle('subTypeCursorBefore', 'chkCursorBefore');

        // Toggle Blink In Hold (Stop/Resume cursor between IN and OUT)
        bindToggle('subTypeBlinkInHold', 'chkBlinkInHold');

        // Toggle Reverse
        bindToggle('subTypeReverse', 'chkReverse');

        // Toggle No OUT
        bindToggle('subTypeNoOut', 'chkNoOut', function() {
            syncTypewriter();
        });

        // Toggle Blur Out (Settle)
        bindToggle('subTypeBlurOut', 'chkBlurOut');

        // Toggle Text Color Override
        bindToggle('subTypeTextColor', 'chkTextColor');

        // Toggle Type Blur
        var btnBlur = document.getElementById('subTypeBlur');
        var rangeBlur = document.getElementById('rangeTypeBlur');
        var valBlur = document.getElementById('valTypeBlur');
        if (btnBlur && rangeBlur) {
            btnBlur.addEventListener('click', function() {
                var cur = parseFloat(rangeBlur.value) || 0;
                if (cur > 0) {
                    btnBlur._lastBlur = cur;
                    rangeBlur.value = 0;
                    if (valBlur) valBlur.textContent = '0px';
                } else {
                    var target = btnBlur._lastBlur || 25;
                    rangeBlur.value = target;
                    if (valBlur) valBlur.textContent = target + 'px';
                }
                rangeBlur.dispatchEvent(new Event('input', { bubbles: true }));
                rangeBlur.dispatchEvent(new Event('change', { bubbles: true }));
                syncTypewriter();
            });
        }
    }

    function _setSubBtnDisabled(btn, disabled) {
        if (!btn) return;
        if (disabled) {
            btn.setAttribute('disabled', 'true');
            btn.style.opacity = '0.35';
            btn.style.pointerEvents = 'none';
        } else {
            btn.removeAttribute('disabled');
            btn.style.opacity = '';
            btn.style.pointerEvents = '';
        }
    }

    function syncTypewriter() {
        syncBtnState('subTypeWordMode', 'chkWordMode');
        syncBtnState('subTypeReverse', 'chkReverse');
        syncBtnState('subTypeNoOut', 'chkNoOut');
        syncBtnState('subTypeBlurOut', 'chkBlurOut');
        syncBtnState('subTypeTextColor', 'chkTextColor');
        var btnBlur = document.getElementById('subTypeBlur');
        var rangeBlur = document.getElementById('rangeTypeBlur');
        var isBlurOn = false;
        if (btnBlur && rangeBlur) {
            isBlurOn = (parseFloat(rangeBlur.value) || 0) > 0;
            btnBlur.classList.toggle('active', isBlurOn);
            btnBlur.setAttribute('aria-pressed', isBlurOn ? 'true' : 'false');
        }
        var chkNoOut = document.getElementById('chkNoOut');
        var btnBlurOut = document.getElementById('subTypeBlurOut');
        var blurOutDisabled = !isBlurOn || !!(chkNoOut && chkNoOut.checked);
        _setSubBtnDisabled(btnBlurOut, blurOutDisabled);

        var btnCur = document.getElementById('subTypeCursor');
        var btnCurBefore = document.getElementById('subTypeCursorBefore');
        var chkCur = document.getElementById('chkCursor');
        if (isBlurOn) {
            if (btnCur) {
                btnCur.classList.remove('active');
                btnCur.setAttribute('aria-pressed', 'false');
            }
            _setSubBtnDisabled(btnCur, true);
            _setSubBtnDisabled(btnCurBefore, true);
            if (chkCur) {
                chkCur.checked = false;
                chkCur.disabled = true;
                var chip = chkCur.closest('.studio-toggle-chip');
                if (chip) chip.classList.add('disabled-by-blur');
            }
        } else {
            syncBtnState('subTypeCursor', 'chkCursor');
            syncBtnState('subTypeCursorBefore', 'chkCursorBefore');
            _setSubBtnDisabled(btnCur, false);
            var curOff = chkCur ? !chkCur.checked : false;
            _setSubBtnDisabled(btnCurBefore, curOff);
            if (chkCur) {
                chkCur.disabled = false;
                var chip = chkCur.closest('.studio-toggle-chip');
                if (chip) chip.classList.remove('disabled-by-blur');
            }
        }
        var chkHold = document.getElementById('chkBlinkInHold');
        var btnHold = document.getElementById('subTypeBlinkInHold');
        var holdDisabled = isBlurOn || (chkCur ? !chkCur.checked : false);
        syncBtnState('subTypeBlinkInHold', 'chkBlinkInHold');
        if (chkHold) chkHold.disabled = holdDisabled;
        _setSubBtnDisabled(btnHold, holdDisabled);
    }

    /**
     * 2. Box Subbar
     */
    function bindBoxSubbar() {
        bindToggle('subBox4Corners', 'chk4Corners', function() {
            var row = document.getElementById('fourCornersRow');
            var single = document.getElementById('singleCornerRow');
            var chk = document.getElementById('chk4Corners');
            if (row && chk) row.style.display = chk.checked ? '' : 'none';
            if (single && chk) single.style.display = chk.checked ? 'none' : '';
        });

        bindToggle('subBoxLockSize', 'chkLockSize');

        // Toggle Fill Visibility
        var btnFill = document.getElementById('subBoxToggleFill');
        var fillOp = document.getElementById('numFillOp');
        if (btnFill && fillOp) {
            btnFill.addEventListener('click', function() {
                var cur = parseFloat(fillOp.value) || 0;
                var nextOp;
                if (cur > 0) {
                    btnFill._lastOp = cur;
                    nextOp = 0;
                } else {
                    nextOp = btnFill._lastOp || 100;
                }
                fillOp.value = nextOp;
                var rFill = document.getElementById('rangeFillOp');
                var vFill = document.getElementById('valFillOp');
                if (rFill) rFill.value = nextOp;
                if (vFill) vFill.textContent = Math.round(nextOp) + '%';
                btnFill.classList.toggle('active', nextOp > 0);
                btnFill.setAttribute('aria-pressed', nextOp > 0 ? 'true' : 'false');
                fillOp.dispatchEvent(new Event('change', { bubbles: true }));
            });
        }

        // Toggle Stroke Visibility (checks width > 0 && opacity > 0 && any side enabled)
        var btnStroke = document.getElementById('subBoxToggleStroke');
        var strokeWidth = document.getElementById('numStrokeW');
        if (btnStroke && strokeWidth) {
            btnStroke.addEventListener('click', function() {
                var strokeOp = document.getElementById('numStrokeOp');
                var sideIds = ['chkStrokeTop', 'chkStrokeRight', 'chkStrokeBottom', 'chkStrokeLeft'];
                var sideEls = sideIds.map(function(id) { return document.getElementById(id); }).filter(Boolean);
                var anySide = sideEls.length === 0 || sideEls.some(function(el) { return el.checked; });
                var curW = parseFloat(strokeWidth.value) || 0;
                var curOp = strokeOp ? (parseFloat(strokeOp.value) || 0) : 100;
                var isVis = (curW > 0 && curOp > 0 && anySide);
                if (isVis) {
                    btnStroke._lastWidth = curW;
                    btnStroke._lastOp = curOp;
                    strokeWidth.value = 0;
                } else {
                    if (curW <= 0) strokeWidth.value = btnStroke._lastWidth || 2;
                    if (strokeOp && curOp <= 0) {
                        var restOp = btnStroke._lastOp || 100;
                        strokeOp.value = restOp;
                        var rSt = document.getElementById('rangeStrokeOp');
                        var vSt = document.getElementById('valStrokeOp');
                        if (rSt) rSt.value = restOp;
                        if (vSt) vSt.textContent = Math.round(restOp) + '%';
                    }
                    if (!anySide) {
                        sideEls.forEach(function(el) { el.checked = true; });
                    }
                }
                syncBox();
                strokeWidth.dispatchEvent(new Event('change', { bubbles: true }));
            });
        }
    }

    function syncBox() {
        syncBtnState('subBox4Corners', 'chk4Corners');
        syncBtnState('subBoxLockSize', 'chkLockSize');

        var fillOp = document.getElementById('numFillOp');
        var btnFill = document.getElementById('subBoxToggleFill');
        if (btnFill && fillOp) {
            var fillOn = (parseFloat(fillOp.value) || 0) > 0;
            btnFill.classList.toggle('active', fillOn);
            btnFill.setAttribute('aria-pressed', fillOn ? 'true' : 'false');
        }

        var strokeWidth = document.getElementById('numStrokeW');
        var strokeOp = document.getElementById('numStrokeOp');
        var btnStroke = document.getElementById('subBoxToggleStroke');
        if (btnStroke && strokeWidth) {
            var sideIds = ['chkStrokeTop', 'chkStrokeRight', 'chkStrokeBottom', 'chkStrokeLeft'];
            var sideEls = sideIds.map(function(id) { return document.getElementById(id); }).filter(Boolean);
            var anySide = sideEls.length === 0 || sideEls.some(function(el) { return el.checked; });
            var sw = parseFloat(strokeWidth.value) || 0;
            var sOp = strokeOp ? (parseFloat(strokeOp.value) || 0) : 100;
            var strokeOn = (sw > 0 && sOp > 0 && anySide);
            btnStroke.classList.toggle('active', strokeOn);
            btnStroke.setAttribute('aria-pressed', strokeOn ? 'true' : 'false');
        }
    }

    /**
     * 3. Layer Inspector Subbar
     */
    var INSPECTOR_SECTION_MAP = [
        { btnId: 'subInspScrollType', cardId: 'inspTypewriter', legacyCardId: 'sogaTypewriter', sectionId: 'insp-tw' },
        { btnId: 'subInspScrollBox', cardId: 'inspBox', legacyCardId: 'sogaBox', sectionId: 'insp-box' },
        { btnId: 'subInspScrollMotion', cardId: 'inspMotion', legacyCardId: 'sogaMotion', sectionId: 'insp-motion' }
    ];

    function getVisibleInspectorSections() {
        var visible = [];
        for (var i = 0; i < INSPECTOR_SECTION_MAP.length; i++) {
            var item = INSPECTOR_SECTION_MAP[i];
            var card = document.getElementById(item.cardId) || document.getElementById(item.legacyCardId);
            if (card && card.style.display !== 'none') {
                visible.push(item);
            }
        }
        return visible;
    }

    function bindInspectorSubbar() {
        function scrollToEl(targetId) {
            var target = document.getElementById(targetId);
            if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                return true;
            }
            return false;
        }

        var btnType = document.getElementById('subInspScrollType') || document.getElementById('subSogaScrollType');
        if (btnType) {
            btnType.addEventListener('click', function() { scrollToEl('inspTypewriter') || scrollToEl('sogaTypewriter'); });
        }

        var btnBox = document.getElementById('subInspScrollBox') || document.getElementById('subSogaScrollBox');
        if (btnBox) {
            btnBox.addEventListener('click', function() { scrollToEl('inspBox') || scrollToEl('sogaBox'); });
        }

        var btnMot = document.getElementById('subInspScrollMotion') || document.getElementById('subSogaScrollMotion');
        if (btnMot) {
            btnMot.addEventListener('click', function() { scrollToEl('inspMotion') || scrollToEl('sogaMotion'); });
        }
    }

    /**
     * Universal Expand / Collapse All Sections across all tabs with collapsible cards
     */
    var EXPAND_ALL_CONFIGS = [
        { btnId: 'subTypeExpandAll', sectionIds: ['type-timing', 'type-cursor', 'type-advanced', 'type-multilines'] },
        { btnId: 'subBoxExpandAll', sectionIds: ['box-opacity', 'box-padding', 'box-corner', 'box-stroke', 'box-fill', 'box-trim'] },
        { btnId: 'subInspExpandAll', legacyBtnId: 'subSogaExpandAll', getSectionIds: function() {
            var visible = getVisibleInspectorSections();
            var list = visible.length > 0 ? visible : INSPECTOR_SECTION_MAP;
            return list.map(function(item) { return item.sectionId; });
        } },
        { btnId: 'subMarkersExpandAll', sectionIds: ['markers-filter', 'markers-list', 'markers-ops'] },
        { btnId: 'subMotionExpandAll', sectionIds: ['motion-timing', 'motion-pos', 'motion-scale', 'motion-rot', 'motion-opacity', 'motion-easing', 'motion-presets'] },
        { btnId: 'subMogrtExpandAll', sectionIds: ['mogrt-template', 'mogrt-controls', 'mogrt-regions', 'mogrt-preflight'] },
        { btnId: 'subSettingsExpandAll', sectionIds: ['settings-presets', 'settings-about', 'settings-maint'] }
    ];

    function getExpandTargetIds(cfg) {
        if (typeof cfg.getSectionIds === 'function') return cfg.getSectionIds();
        return cfg.sectionIds || [];
    }

    function updateExpandButtonUI(btn, sectionIds) {
        var cs = TEXTORO.UI && TEXTORO.UI.CollapsibleSection;
        if (!btn || !cs || typeof cs.isCollapsed !== 'function') return;

        var anyCollapsed = false;
        for (var i = 0; i < sectionIds.length; i++) {
            if (cs.isCollapsed(sectionIds[i])) {
                anyCollapsed = true;
                break;
            }
        }
        // When any section is collapsed, next click expands all (caret-double-down + active highlight)
        // When all sections are expanded, next click collapses all (caret-double-up)
        btn.classList.toggle('active', anyCollapsed);
        var ico = btn.querySelector('i');
        if (ico) {
            ico.className = anyCollapsed ? 'ph-bold ph-caret-double-down' : 'ph-bold ph-caret-double-up';
        }
        var tip = anyCollapsed ? 'Expand All Sections' : 'Collapse All Sections';
        if (btn.hasAttribute('data-tip')) {
            btn.setAttribute('data-tip', tip);
        } else {
            btn.setAttribute('title', tip);
        }
        btn.setAttribute('aria-label', tip);
    }

    function bindUniversalExpandAllButtons() {
        EXPAND_ALL_CONFIGS.forEach(function(cfg) {
            var btn = document.getElementById(cfg.btnId) || (cfg.legacyBtnId && document.getElementById(cfg.legacyBtnId));
            if (!btn) return;
            btn.addEventListener('click', function() {
                var cs = TEXTORO.UI && TEXTORO.UI.CollapsibleSection;
                if (!cs) return;

                var targetIds = getExpandTargetIds(cfg);
                var anyCollapsed = false;
                for (var i = 0; i < targetIds.length; i++) {
                    if (typeof cs.isCollapsed === 'function' && cs.isCollapsed(targetIds[i])) {
                        anyCollapsed = true;
                        break;
                    }
                }

                for (var j = 0; j < targetIds.length; j++) {
                    if (anyCollapsed && typeof cs.expand === 'function') {
                        cs.expand(targetIds[j], true);
                    } else if (!anyCollapsed && typeof cs.collapse === 'function') {
                        cs.collapse(targetIds[j], true);
                    }
                }
                updateExpandButtonUI(btn, targetIds);
            });
        });
    }

    function syncExpandAllButtons() {
        EXPAND_ALL_CONFIGS.forEach(function(cfg) {
            var btn = document.getElementById(cfg.btnId) || (cfg.legacyBtnId && document.getElementById(cfg.legacyBtnId));
            if (!btn) return;
            updateExpandButtonUI(btn, getExpandTargetIds(cfg));
        });
    }

    function syncInspector() {
        for (var i = 0; i < INSPECTOR_SECTION_MAP.length; i++) {
            var item = INSPECTOR_SECTION_MAP[i];
            var btn = document.getElementById(item.btnId);
            var card = document.getElementById(item.cardId) || document.getElementById(item.legacyCardId);
            if (!btn) continue;

            var isAvailable = !!(card && card.style.display !== 'none');
            btn.disabled = !isAvailable;
            if (isAvailable) {
                btn.removeAttribute('disabled');
                btn.style.opacity = '';
                btn.style.pointerEvents = '';
            } else {
                btn.setAttribute('disabled', 'true');
                btn.style.opacity = '0.35';
                btn.style.pointerEvents = 'none';
            }
        }
        syncExpandAllButtons();
    }

    /**
     * 4. Markers Subbar
     */
    function bindMarkersSubbar() {
        function bindMarkerFilter(btnId, chk1Id, chk2Id, type1, type2) {
            var btn = document.getElementById(btnId);
            var chk1 = document.getElementById(chk1Id);
            var chk2 = document.getElementById(chk2Id);
            if (!btn || !chk1 || !chk2) return;

            btn.addEventListener('click', function() {
                var nextState = !(chk1.checked || chk2.checked);
                if (TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.setFiltersBatch === 'function') {
                    var batch = {};
                    batch[type1] = nextState;
                    batch[type2] = nextState;
                    TEXTORO.Panels.Markers.setFiltersBatch(batch);
                } else {
                    chk1.checked = nextState;
                    chk2.checked = nextState;
                    chk1.dispatchEvent(new Event('change', { bubbles: true }));
                    chk2.dispatchEvent(new Event('change', { bubbles: true }));
                }
                btn.classList.toggle('active', nextState);
            });

            chk1.addEventListener('change', syncMarkers);
            chk2.addEventListener('change', syncMarkers);
        }

        bindMarkerFilter('subMarkersFilterIn', 'filterInStart', 'filterInEnd', 'IN_START', 'IN_END');
        bindMarkerFilter('subMarkersFilterOut', 'filterOutStart', 'filterOutEnd', 'OUT_START', 'OUT_END');
        bindMarkerFilter('subMarkersFilterBlink', 'filterBlinkStart', 'filterBlinkEnd', 'BLINK_START', 'BLINK_END');

        var btnMotionF = document.getElementById('subMarkersFilterMotion');
        var mFilterIds = ['filterMInStart', 'filterMInEnd', 'filterMOutStart', 'filterMOutEnd'];
        var mFilterTypes = ['M_IN_START', 'M_IN_END', 'M_OUT_START', 'M_OUT_END'];
        var mChks = mFilterIds.map(function(id) { return document.getElementById(id); }).filter(Boolean);
        if (btnMotionF && mChks.length) {
            btnMotionF.addEventListener('click', function() {
                var nextState = !mChks.some(function(c) { return c.checked; });
                if (TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.setFiltersBatch === 'function') {
                    var mBatch = {};
                    for (var mi = 0; mi < mFilterTypes.length; mi++) mBatch[mFilterTypes[mi]] = nextState;
                    TEXTORO.Panels.Markers.setFiltersBatch(mBatch);
                } else {
                    mChks.forEach(function(c) {
                        c.checked = nextState;
                        c.dispatchEvent(new Event('change', { bubbles: true }));
                    });
                }
                btnMotionF.classList.toggle('active', nextState);
            });
            mChks.forEach(function(c) {
                c.addEventListener('change', syncMarkers);
            });
        }

        var btnSelLayer = document.getElementById('subMarkersSelectLayer');
        if (btnSelLayer) {
            btnSelLayer.addEventListener('click', function() {
                if (TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.selectByLayer === 'function') {
                    TEXTORO.Panels.Markers.selectByLayer();
                }
            });
        }

        var btnSelInv = document.getElementById('subMarkersSelectInvert');
        if (btnSelInv) {
            btnSelInv.addEventListener('click', function() {
                if (TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.selectInvert === 'function') {
                    TEXTORO.Panels.Markers.selectInvert();
                }
            });
        }

        var btnSelNone = document.getElementById('subMarkersSelectNone');
        if (btnSelNone) {
            btnSelNone.addEventListener('click', function() {
                if (TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.selectNone === 'function') {
                    TEXTORO.Panels.Markers.selectNone();
                }
            });
        }
    }

    function syncMarkers() {
        var in1 = document.getElementById('filterInStart');
        var in2 = document.getElementById('filterInEnd');
        var btnIn = document.getElementById('subMarkersFilterIn');
        if (btnIn && in1 && in2) btnIn.classList.toggle('active', in1.checked || in2.checked);

        var out1 = document.getElementById('filterOutStart');
        var out2 = document.getElementById('filterOutEnd');
        var btnOut = document.getElementById('subMarkersFilterOut');
        if (btnOut && out1 && out2) btnOut.classList.toggle('active', out1.checked || out2.checked);

        var blk1 = document.getElementById('filterBlinkStart');
        var blk2 = document.getElementById('filterBlinkEnd');
        var btnBlk = document.getElementById('subMarkersFilterBlink');
        if (btnBlk && blk1 && blk2) btnBlk.classList.toggle('active', blk1.checked || blk2.checked);

        var btnMot = document.getElementById('subMarkersFilterMotion');
        if (btnMot) {
            var mAny = ['filterMInStart', 'filterMInEnd', 'filterMOutStart', 'filterMOutEnd'].some(function(id) {
                var el = document.getElementById(id);
                return !!(el && el.checked);
            });
            btnMot.classList.toggle('active', mAny);
        }
    }

    /**
     * 5. Motion Subbar
     */
    function bindMotionSubbar() {
        bindToggle('subMotionOutEnable', 'motionOutEnable');
        bindToggle('subMotionSync', 'motionSyncWithText');
        bindToggle('subMotionTogglePos', 'motionPosEnable');
        bindToggle('subMotionToggleScale', 'motionScaleEnable');
        bindToggle('subMotionToggleRot', 'motionRotEnable');
        bindToggle('subMotionToggleOpacity', 'motionOpacityEnable');
    }

    function syncMotion() {
        syncBtnState('subMotionOutEnable', 'motionOutEnable');
        syncBtnState('subMotionSync', 'motionSyncWithText');
        syncBtnState('subMotionTogglePos', 'motionPosEnable');
        syncBtnState('subMotionToggleScale', 'motionScaleEnable');
        syncBtnState('subMotionToggleRot', 'motionRotEnable');
        syncBtnState('subMotionToggleOpacity', 'motionOpacityEnable');
    }

    /**
     * Helper: 2-way toggle binding between subbar button and source checkbox
     */
    function bindToggle(btnId, chkId, onChangeCallback) {
        var btn = document.getElementById(btnId);
        var chk = document.getElementById(chkId);
        if (!btn || !chk) return;

        btn.addEventListener('click', function() {
            chk.checked = !chk.checked;
            chk.dispatchEvent(new Event('change', { bubbles: true }));
            btn.classList.toggle('active', chk.checked);
            btn.setAttribute('aria-pressed', chk.checked ? 'true' : 'false');
            if (typeof onChangeCallback === 'function') onChangeCallback(chk.checked);
        });

        chk.addEventListener('change', function() {
            btn.classList.toggle('active', chk.checked);
            btn.setAttribute('aria-pressed', chk.checked ? 'true' : 'false');
        });
    }

    function syncBtnState(btnId, chkId) {
        var btn = document.getElementById(btnId);
        var chk = document.getElementById(chkId);
        if (btn && chk) {
            btn.classList.toggle('active', !!chk.checked);
            btn.setAttribute('aria-pressed', chk.checked ? 'true' : 'false');
        }
    }

    function syncAll() {
        syncTypewriter();
        syncBox();
        syncInspector();
        syncMarkers();
        syncMotion();
        syncExpandAllButtons();
    }

    return {
        init: init,
        syncAll: syncAll,
        syncTypewriter: syncTypewriter,
        syncBox: syncBox,
        syncInspector: syncInspector,
        syncSoga: syncInspector,
        syncMarkers: syncMarkers,
        syncMotion: syncMotion,
        syncExpandAllButtons: syncExpandAllButtons
    };
})();
