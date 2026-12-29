/**
 * TEXTORO - Motion Panel Module
 * لوحة Motion - تحميل البريسات من ملفات JSON
 * @version 1.0.0
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Motion = (function() {
    'use strict';
    
    // البريسات المحملة من الملفات
    var loadedPresets = [];
    var presetsLoaded = false;
    var _motionLoadSeq = 0;
    
    // State
    var presetState = {
        activeTab: 'in',
        selectedIn: null,
        selectedOut: null
    };
    var layerCount = 0;
    var _tabsBound = false;
    var _isFillingPreset = false;
    
    /**
     * تهيئة اللوحة
     */
    function updateMotionTimingInputsState() {
        var syncChk = document.getElementById('motionSyncWithText');
        var outChk = document.getElementById('motionOutEnable');
        var synced = !!(syncChk && syncChk.checked);
        var outOn = !!(outChk && outChk.checked);
        var setDis = function(id, dis) {
            var el = document.getElementById(id);
            if (!el) return;
            el.disabled = dis;
            var box = el.closest ? el.closest('.precision-input-box, .nw') : null;
            if (box) {
                box.classList.toggle('is-disabled', dis);
                box.querySelectorAll('.step-up, .step-down').forEach(function(b) { b.disabled = dis; });
            }
        };
        setDis('motionInStart', synced);
        setDis('motionInEnd', synced);
        setDis('motionOutStart', synced || !outOn);
        setDis('motionOutEnd', synced || !outOn);
        setDis('motionStagger', synced);
        var stagEl = document.getElementById('motionStagger');
        if (stagEl && stagEl.parentElement) {
            stagEl.parentElement.title = synced
                ? 'Disabled while Sync with Text Markers is active (stagger follows Text markers)'
                : 'Delay between layers (seconds)';
        }
    }

    function bindTimingGapGuard() {
        ['motionInStart', 'motionInEnd', 'motionOutStart', 'motionOutEnd', 'motionOutEnable', 'motionSyncWithText'].forEach(function(id) {
            var el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('change', function() {
                updateMotionTimingInputsState();
                enforceMotionTimingGap(true);
            });
        });
        updateMotionTimingInputsState();
    }

    function enforceMotionTimingGap(showNotice) {
        if (!TEXTORO.Time || typeof TEXTORO.Time.enforceMarkerGap !== 'function') return { adjusted: false };
        var syncChk = document.getElementById('motionSyncWithText');
        if (syncChk && syncChk.checked) return { adjusted: false };

        var outChk = document.getElementById('motionOutEnable');
        var outOn = outChk ? outChk.checked : false;
        function readF(id, def) {
            var el = document.getElementById(id);
            var n = el ? parseFloat(el.value) : NaN;
            return isNaN(n) ? def : n;
        }
        var ext = [];
        var hasSyncedTW = (TEXTORO.Panels && TEXTORO.Panels.Typewriter && typeof TEXTORO.Panels.Typewriter.hasLayerSnapshot === 'function')
            ? TEXTORO.Panels.Typewriter.hasLayerSnapshot()
            : false;
        if (hasSyncedTW && TEXTORO.Panels.Typewriter && typeof TEXTORO.Panels.Typewriter.getValues === 'function') {
            var twV = TEXTORO.Panels.Typewriter.getValues();
            if (twV) {
                ext.push(twV.inStart, twV.inEnd);
                if (!twV.noOut && twV.outStart >= 0 && twV.outEnd >= 0) ext.push(twV.outStart, twV.outEnd);
                if (twV.showCursor && (twV.typeBlur || 0) <= 0) ext.push(twV.blinkStart, twV.blinkEnd);
            }
        }
        var items = [
            { id: 'motionInStart', label: 'M_IN_START', value: readF('motionInStart', 0), active: true },
            { id: 'motionInEnd', label: 'M_IN_END', value: readF('motionInEnd', 0.8), active: true },
            { id: 'motionOutStart', label: 'M_OUT_START', value: readF('motionOutStart', 4), active: outOn },
            { id: 'motionOutEnd', label: 'M_OUT_END', value: readF('motionOutEnd', 4.8), active: outOn }
        ];
        var gapRes = TEXTORO.Time.enforceMarkerGap(items, { externalTimes: ext });
        if (gapRes.adjusted && showNotice && TEXTORO.UI && TEXTORO.UI.StatusBar) {
            TEXTORO.UI.StatusBar.warning(gapRes.message);
        }
        return gapRes;
    }

    function init() {
        initPresetTabs();
        initLinkButtons();
        initPhysicsTuning();
        bindTimingGapGuard();
        bindManualEditPresetReset();
        // Lazy load motion presets on first visit via ensureLoaded()
        TEXTORO.log('MotionPanel initialized (lazy presets)');
    }

    /**
     * تفريغ حالة البريست العالقة فور تعديل المستخدم لأي حقل يدوي في لوحة Motion
     * حتى لا يقوم زر Apply بمسح تعديلات المستخدم وإعادة تطبيق البريست القديم
     */
    function bindManualEditPresetReset() {
        var panel = document.getElementById('panel-motion');
        if (!panel || panel._txManualResetBound) return;
        panel._txManualResetBound = true;

        function clearIfManual(e) {
            if (_isFillingPreset) return;
            if (presetState.selectedIn === null && presetState.selectedOut === null) return;
            var target = e && e.target;
            if (!target) return;
            if (target.closest && (target.closest('.motion-presets-grid') || target.closest('.motion-presets-tabs') || target.id === 'btnClearPresets')) {
                return;
            }
            presetState.selectedIn = null;
            presetState.selectedOut = null;
            updatePresetGridUI();
            updatePresetSummaryUI();
        }

        panel.addEventListener('input', clearIfManual);
        panel.addEventListener('change', clearIfManual);
        panel.addEventListener('click', function(e) {
            var target = e && e.target;
            if (!target || !target.closest) return;
            if (target.closest('.physics-preset-pill') || target.closest('.link-btn') || target.closest('.subbar-btn') || target.closest('.step-arrow')) {
                clearIfManual(e);
            }
        });
    }

    function ensureLoaded(callback) {
        if (presetsLoaded) {
            if (callback) callback();
            return;
        }
        loadPresetsFromFiles(function() {
            renderPresetButtons();
            bindPresetButtons();
            TEXTORO.log('MotionPanel loaded ' + loadedPresets.length + ' presets');
            if (callback) callback();
        });
    }
    
    /**
     * تحميل البريسات من ملفات JSON
     */
    function loadPresetsFromFiles(callback, forceReload) {
        var maxAttempts = 3;
        var attempt = 1;
        var seq = ++_motionLoadSeq;
        var wantReload = (forceReload === true);

        function isRetryableHostBootError(res) {
            if (!res || !res.error) return false;
            var msg = String(res.error);
            if (msg.indexOf('Empty response from host') === 0) return true;

            // CEP can return a non-JSON "EvalScript error." before host is fully ready.
            if (msg.indexOf('Parse error:') === 0 && res.rawResult) {
                return String(res.rawResult).indexOf('EvalScript error') !== -1;
            }

            return false;
        }

        function handleResult(res) {
            if (seq !== _motionLoadSeq) return;
            if (res && res.success && res.data && res.data.presets) {
                loadedPresets = res.data.presets;
                presetsLoaded = true;
                TEXTORO.log('Loaded ' + loadedPresets.length + ' motion presets from files');
                if (callback) callback();
                return;
            }

            if (attempt < maxAttempts && isRetryableHostBootError(res)) {
                var delay = attempt * 120;
                attempt++;
                window.setTimeout(function() {
                    if (seq !== _motionLoadSeq) return;
                    TEXTORO.HostBridge.run('loadPresets', { category: 'motion', forceReload: true }, handleResult);
                }, delay);
                return;
            }

            var details = (res && res.error) || 'Unknown error';
            if (res && res.bootstrapError) details += ' | bootstrap=' + res.bootstrapError;
            if (res && res.rawResult) details += ' | raw=' + String(res.rawResult);
            TEXTORO.error('Failed to load motion presets: ' + details);
            loadedPresets = [];
            if (callback) callback();
        }

        TEXTORO.HostBridge.run('loadPresets', { category: 'motion', forceReload: wantReload }, handleResult);
    }
    
    /**
     * توليد أزرار البريسات ديناميكياً من ملفات JSON
     */
    function renderPresetButtons() {
        var grid = document.getElementById('motionPresetsGrid');
        if (!grid) return;
        
        // مسح المحتوى الحالي
        grid.innerHTML = '';
        
        if (loadedPresets.length === 0) {
            grid.innerHTML = '<div class="presets-empty">No presets found</div>';
            return;
        }
        
        // توليد زر لكل بريست
        // SEC-01: حقول البريس غير موثوقة (مستوردة) - بناء DOM صريح بلا innerHTML
        var FA_ICON_RE = /^(fa-(solid|regular|brands) fa-[a-z0-9-]+|ph(-bold)? ph-[a-z0-9-]+)$/;

        var MOTION_ICONS = {
            'bounce': 'ph-bold ph-pulse',
            'down': 'ph-bold ph-arrow-down',
            'drop': 'ph-bold ph-arrow-fat-line-down',
            'elastic': 'ph-bold ph-wave-sine',
            'fade': 'ph-bold ph-circle-half',
            'flip': 'ph-bold ph-arrow-clockwise',
            'glide': 'ph-bold ph-flow-arrow',
            'left': 'ph-bold ph-arrow-left',
            'pop': 'ph-bold ph-broadcast',
            'right': 'ph-bold ph-arrow-right',
            'rise': 'ph-bold ph-trend-up',
            'spin': 'ph-bold ph-arrows-clockwise',
            'spring-fluid': 'ph-bold ph-bezier-curve',
            'spring-heavy': 'ph-bold ph-cube',
            'up': 'ph-bold ph-arrow-up',
            'zoom': 'ph-bold ph-arrows-out'
        };

        function getPresetMotionKey(p) {
            var raw = String(p.id || p.fileName || p.name || '').toLowerCase().replace(/\.json$/, '');
            if (raw.indexOf('bounce') !== -1) return 'bounce';
            if (raw.indexOf('down') !== -1) return 'down';
            if (raw.indexOf('drop') !== -1) return 'drop';
            if (raw.indexOf('elastic') !== -1) return 'elastic';
            if (raw.indexOf('fade') !== -1) return 'fade';
            if (raw.indexOf('flip') !== -1) return 'flip';
            if (raw.indexOf('glide') !== -1) return 'glide';
            if (raw.indexOf('slam') !== -1 || raw.indexOf('heavy') !== -1) return 'spring-heavy';
            if (raw.indexOf('fluid') !== -1) return 'spring-fluid';
            if (raw.indexOf('left') !== -1) return 'left';
            if (raw.indexOf('right') !== -1 || raw.indexOf('pass') !== -1) return 'right';
            if (raw.indexOf('whip') !== -1 || raw.indexOf('tilt') !== -1) return 'glide';
            if (raw.indexOf('pop') !== -1) return 'pop';
            if (raw.indexOf('rise') !== -1) return 'rise';
            if (raw.indexOf('spin') !== -1) return 'spin';
            if (raw.indexOf('up') !== -1) return 'up';
            if (raw.indexOf('zoom') !== -1) return 'zoom';
            return 'bounce';
        }

        var libraryPresets = loadedPresets.filter(function(p) {
            if (!p) return false;
            var idStr = (p.id !== undefined && p.id !== null) ? String(p.id) : '';
            return p.inLibrary === true || p.arena === true || p.builtin === false || (Boolean(p.faIcon) && idStr !== '' && idStr.indexOf('-') === -1);
        });

        libraryPresets.forEach(function(preset, index) {
            var origIndex = loadedPresets.indexOf(preset);
            var btn = document.createElement('button');
            btn.className = 'motion-preset-btn';
            btn.setAttribute('data-preset', origIndex >= 0 ? origIndex : index);
            // No title or tooltip: kinematic preview disc conveys the preset dynamics

            var mKey = getPresetMotionKey(preset);
            var iconClass = (preset.faIcon && FA_ICON_RE.test(String(preset.faIcon)) && String(preset.faIcon).indexOf('ph-') !== -1)
                ? String(preset.faIcon)
                : (MOTION_ICONS[mKey] || 'ph-bold ph-play');

            // Interactive preview stage: circular icon container (idle) + kinematic disc (hover)
            var previewWrap = document.createElement('div');
            previewWrap.className = 'preset-motion-preview';

            var iconCircle = document.createElement('div');
            iconCircle.className = 'preset-motion-icon-wrap';

            var iconEl = document.createElement('i');
            iconEl.className = iconClass + ' preset-motion-icon';
            iconCircle.appendChild(iconEl);

            var discEl = document.createElement('span');
            discEl.className = 'preset-motion-disc disc-' + mKey;

            previewWrap.appendChild(iconCircle);
            previewWrap.appendChild(discEl);

            var nameEl = document.createElement('span');
            nameEl.className = 'preset-motion-name';
            nameEl.textContent = String(preset.name || '');

            btn.appendChild(previewWrap);
            btn.appendChild(nameEl);
            grid.appendChild(btn);
        });

        
        TEXTORO.log('Rendered ' + loadedPresets.length + ' preset buttons');
    }
    
    /**
     * الحصول على بريست بواسطة الفهرس
     */
    function getPresetByIndex(index) {
        if (index >= 0 && index < loadedPresets.length) {
            return loadedPresets[index];
        }
        return null;
    }
    
    /**
     * الحصول على اسم البريست بواسطة الفهرس
     */
    function getPresetName(index) {
        var preset = getPresetByIndex(index);
        return preset ? preset.name : 'Unknown';
    }
    
    /**
     * الحصول على قائمة أسماء البريسات
     */
    function getPresetNames() {
        return loadedPresets.map(function(p) { return p.name; });
    }
    
    /**
     * تهيئة تبويبات Presets (مرة واحدة فقط لمنع تكرار المستمعين)
     */
    function initPresetTabs() {
        if (_tabsBound) return;
        _tabsBound = true;
        // Tab buttons
        var tabBtns = document.querySelectorAll('.preset-tab');
        tabBtns.forEach(function(btn) {
            btn.addEventListener('click', function() {
                var tab = this.getAttribute('data-tab');
                switchPresetTab(tab);
            });
        });
        
        // Clear button
        var clearBtn = document.getElementById('btnClearPresets');
        if (clearBtn) {
            clearBtn.addEventListener('click', clearPresetSelection);
        }
    }

    /**
     * ربط أزرار البريسات الديناميكية بعد إعادة التوليد
     */
    function bindPresetButtons() {
        var presetBtns = document.querySelectorAll('.motion-preset-btn');
        presetBtns.forEach(function(btn) {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                var presetIndex = parseInt(this.getAttribute('data-preset'), 10);
                selectPreset(presetIndex);
            });
            
            btn.addEventListener('dblclick', function(e) {
                e.stopPropagation();
                var presetIndex = parseInt(this.getAttribute('data-preset'), 10);
                if (presetState.activeTab === 'out') {
                    presetState.selectedOut = presetIndex;
                } else {
                    presetState.selectedIn = presetIndex;
                }
                updatePresetGridUI();
                updatePresetSummaryUI();
                applySelectedPresets();
            });
        });
    }
    

    
    /**
     * تهيئة أزرار Link/Unlink
     */
    function initLinkButtons() {
        var linkConfigs = [
            { prop: 'Pos', btn: 'motionPosLink', rows: ['motionPosOutRow1', 'motionPosOutRow2'], allowContinue: true },
            { prop: 'Scale', btn: 'motionScaleLink', rows: ['motionScaleOutRow'], allowContinue: true },
            { prop: 'Rot', btn: 'motionRotLink', rows: ['motionRotOutRow'], allowContinue: true },
            { prop: 'Opacity', btn: 'motionOpacityLink', rows: ['motionOpacityOutRow'], allowContinue: false }
        ];
        
        linkConfigs.forEach(function(config) {
            var btn = document.getElementById(config.btn);
            if (btn) {
                btn.addEventListener('click', function() {
                    toggleLink(this, config.rows, config.allowContinue);
                });
            }
        });
    }

    var SPRING_PRESETS = {
        ios: { stiffness: 280, damping: 26, mass: 1.0, boost: 0 },
        bouncy: { stiffness: 190, damping: 11, mass: 0.9, boost: 0 },
        heavy: { stiffness: 340, damping: 19, mass: 2.6, boost: 50 },
        jelly: { stiffness: 110, damping: 7, mass: 0.8, boost: 0 },
        magnetic: { stiffness: 480, damping: 34, mass: 1.1, boost: 0 },
        overdamped: { stiffness: 160, damping: 38, mass: 1.4, boost: 0 }
    };

    function updatePhysicsDrawerVisibility() {
        var easingEl = document.getElementById('motionEasingType');
        var drawer = document.getElementById('motionPhysicsDrawer');
        if (!easingEl || !drawer) return;
        var val = parseInt(easingEl.value, 10);
        var isPhys = (val === 6 || val === 7);
        drawer.style.display = isPhys ? 'block' : 'none';
    }

    function applySpringPreset(presetKey) {
        var preset = SPRING_PRESETS[presetKey];
        if (!preset) return;
        setValue('motionSpringStiffness', preset.stiffness);
        setValue('motionSpringDamping', preset.damping);
        setValue('motionSpringMass', preset.mass);
        setValue('motionSpringVelocityBoost', preset.boost);
        document.querySelectorAll('.physics-preset-pill').forEach(function(b) {
            if (b.getAttribute('data-preset') === presetKey) {
                b.classList.add('active');
            } else {
                b.classList.remove('active');
            }
        });
    }

    /**
     * تهيئة ضوابط معاملات الفيزياء وأزرار القيم السريعة (Spring / Elastic)
     */
    function initPhysicsTuning() {
        var easingEl = document.getElementById('motionEasingType');
        if (easingEl) {
            easingEl.addEventListener('change', updatePhysicsDrawerVisibility);
            updatePhysicsDrawerVisibility();
        }

        document.querySelectorAll('.physics-preset-pill').forEach(function(pill) {
            pill.addEventListener('click', function(e) {
                e.preventDefault();
                applySpringPreset(this.getAttribute('data-preset'));
            });
        });

        ['motionSpringStiffness', 'motionSpringDamping', 'motionSpringMass', 'motionSpringVelocityBoost'].forEach(function(id) {
            var el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('input', function() {
                document.querySelectorAll('.physics-preset-pill.active').forEach(function(b) {
                    b.classList.remove('active');
                });
            });
        });
    }

    function _applyLinkButtonVisual(btn, rowIds, mode) {
        var m = (mode === 2) ? 2 : (mode === 1 ? 1 : 0);
        btn.setAttribute('data-link-mode', String(m));
        btn.classList.remove('linked', 'unlinked', 'continue');
        if (m === 1) {
            btn.classList.add('unlinked');
            btn.innerHTML = '<i class="ph-bold ph-link-break"></i>';
            btn.title = 'OUT Link Mode: Custom (independent OUT values — click for Mirror)';
        } else if (m === 2) {
            btn.classList.add('continue');
            btn.innerHTML = '<i class="ph-bold ph-flow-arrow"></i>';
            btn.title = 'OUT Link Mode: Continue (auto-continue IN direction — click for Custom)';
        } else {
            btn.classList.add('linked');
            btn.innerHTML = '<i class="ph-bold ph-link"></i>';
            btn.title = 'OUT Link Mode: Mirror (reverse IN — click to cycle)';
        }
        rowIds.forEach(function(rowId) {
            var row = document.getElementById(rowId);
            if (row) row.style.display = (m === 1) ? '' : 'none';
        });
    }
    
    /**
     * تبديل حالة Link ثلاثياً: 0 (Mirror) -> 2 (Continue) -> 1 (Custom) -> 0
     */
    function toggleLink(btn, rowIds, allowContinue) {
        var cur = parseInt(btn.getAttribute('data-link-mode'), 10);
        if (isNaN(cur)) cur = btn.classList.contains('unlinked') ? 1 : (btn.classList.contains('continue') ? 2 : 0);
        var next;
        if (allowContinue !== false) {
            next = (cur === 0) ? 2 : (cur === 2 ? 1 : 0);
        } else {
            next = (cur === 0) ? 1 : 0;
        }
        _applyLinkButtonVisual(btn, rowIds, next);
    }
    
    /**
     * ضبط حالة الربط لخاصية معينة (Pos, Scale, Rot, Opacity): يدعم 0|1|2 أو boolean قديم
     */
    function setLinkState(property, modeOrUnlinked) {
        var linkConfigs = {
            'Pos': ['motionPosOutRow1', 'motionPosOutRow2'],
            'Scale': ['motionScaleOutRow'],
            'Rot': ['motionRotOutRow'],
            'Opacity': ['motionOpacityOutRow']
        };
        var btn = document.getElementById('motion' + property + 'Link');
        if (!btn) return;
        var rows = linkConfigs[property] || [];
        var mode = (typeof modeOrUnlinked === 'number') ? modeOrUnlinked : (modeOrUnlinked ? 1 : 0);
        _applyLinkButtonVisual(btn, rows, mode);
    }

    function getLinkMode(property) {
        var linkBtn = document.getElementById('motion' + property + 'Link');
        if (!linkBtn) return 0;
        var attr = parseInt(linkBtn.getAttribute('data-link-mode'), 10);
        if (!isNaN(attr)) return attr;
        if (linkBtn.classList.contains('continue')) return 2;
        if (linkBtn.classList.contains('unlinked')) return 1;
        return 0;
    }
    
    /**
     * التحقق من حالة Unlink
     */
    function isPropertyUnlinked(property) {
        return getLinkMode(property) === 1;
    }
    
    /**
     * تبديل تبويب Preset
     */
    function switchPresetTab(tab) {
        presetState.activeTab = tab;
        
        var tabBtns = document.querySelectorAll('.preset-tab');
        tabBtns.forEach(function(btn) {
            btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
        });
    }
    
    /**
     * اختيار Preset
     */
    function selectPreset(presetIndex) {
        if (presetState.activeTab === 'in') {
            presetState.selectedIn = (presetState.selectedIn === presetIndex) ? null : presetIndex;
        } else {
            presetState.selectedOut = (presetState.selectedOut === presetIndex) ? null : presetIndex;
        }
        
        updatePresetGridUI();
        updatePresetSummaryUI();
    }
    
    /**
     * تحديث واجهة الـ Grid
     */
    function updatePresetGridUI() {
        var presetBtns = document.querySelectorAll('.motion-preset-btn');
        presetBtns.forEach(function(btn) {
            var index = parseInt(btn.getAttribute('data-preset'));
            btn.classList.remove('selected-in', 'selected-out');
            if (presetState.selectedIn === index) btn.classList.add('selected-in');
            if (presetState.selectedOut === index) btn.classList.add('selected-out');
        });
    }
    
    /**
     * تحديث ملخص الاختيار
     */
    function updatePresetSummaryUI() {
        var inSpan = document.getElementById('selectedInPreset');
        var outSpan = document.getElementById('selectedOutPreset');
        
        if (inSpan) {
            inSpan.textContent = presetState.selectedIn !== null ? getPresetName(presetState.selectedIn) : 'None';
        }
        if (outSpan) {
            outSpan.textContent = presetState.selectedOut !== null ? getPresetName(presetState.selectedOut) : 'None';
        }
    }
    
    /**
     * مسح اختيار Presets
     */
    function clearPresetSelection() {
        presetState.selectedIn = null;
        presetState.selectedOut = null;
        updatePresetGridUI();
        updatePresetSummaryUI();
    }
    
    /**
     * تطبيق Presets المحددة
     */
    function applySelectedPresets() {
        var inPreset = presetState.selectedIn;
        var outPreset = presetState.selectedOut;
        
        if (inPreset === null && outPreset === null) {
            TEXTORO.UI.StatusBar.set('Select at least one preset', 'warning');
            return;
        }
        
        _isFillingPreset = true;
        try {
            // إذا لم يتم اختيار IN، نستخدم قيم محايدة (لا حركة IN) حتى لا تتسرب إعدادات قديمة
            if (inPreset === null && outPreset !== null) {
                setChecked('motionPosEnable', false);
                setValue('motionPosFromX', 0);
                setValue('motionPosFromY', 0);
                setValue('motionPosToX', 0);
                setValue('motionPosToY', 0);
                setChecked('motionScaleEnable', false);
                setValue('motionScaleFrom', 100);
                setValue('motionScaleTo', 100);
                setChecked('motionRotEnable', false);
                setValue('motionRotFrom', 0);
                setValue('motionRotTo', 0);
                setChecked('motionOpacityEnable', false);
                setValue('motionOpacityFrom', 100);
                setValue('motionOpacityTo', 100);
            }
            
            if (inPreset !== null) {
                fillUIFromPreset(inPreset, 'in');
            }
            
            if (outPreset !== null) {
                fillUIFromPreset(outPreset, 'out', inPreset === null);
                unlinkAllProperties();
                setChecked('motionOutEnable', true);
                
                var outP = getPresetByIndex(outPreset);
                var outV = (outP && outP.values) ? outP.values : {};
                var outStartEl = document.getElementById('motionOutStart');
                var outEndEl = document.getElementById('motionOutEnd');
                var defOutStart = (outV.outStart !== undefined && outV.outStart !== null && Number(outV.outStart) >= 0) ? String(outV.outStart) : '4';
                var defOutEnd = (outV.outEnd !== undefined && outV.outEnd !== null && Number(outV.outEnd) >= 0) ? String(outV.outEnd) : '4.8';
                if (outStartEl && (outStartEl.value === '' || parseFloat(outStartEl.value) < 0)) {
                    outStartEl.value = defOutStart;
                }
                if (outEndEl && (outEndEl.value === '' || parseFloat(outEndEl.value) < 0)) {
                    outEndEl.value = defOutEnd;
                }
            } else {
                linkAllProperties();
                setChecked('motionOutEnable', false);
            }

            if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncMotion === 'function') {
                TEXTORO.UI.SubBar.syncMotion();
            }
            updateMotionTimingInputsState();
        } finally {
            _isFillingPreset = false;
        }
        
        var appliedInName = inPreset !== null ? getPresetName(inPreset) : '-';
        var appliedOutName = outPreset !== null ? getPresetName(outPreset) : '-';
        applyFromUI(function() {
            TEXTORO.UI.StatusBar.success('Motion applied! IN: ' + appliedInName + ', OUT: ' + appliedOutName);
        });
    }

    
    /**
     * ملء الواجهة من Preset (من ملف JSON)
     */
    function fillUIFromPreset(presetIndex, target, loadOutEasing) {
        var preset = getPresetByIndex(presetIndex);
        if (!preset || !preset.values) return;
        
        var v = preset.values;
        
        if (target === 'in') {
            // Timing
            if (v.inStart !== undefined) setValue('motionInStart', v.inStart);
            if (v.inEnd !== undefined) setValue('motionInEnd', v.inEnd);
            
            // IN: تعيين القيم مباشرة من ملف JSON
            setChecked('motionPosEnable', v.animatePosition);
            setValue('motionPosFromX', v.posFromX);
            setValue('motionPosFromY', v.posFromY);
            setValue('motionPosToX', v.posToX);
            setValue('motionPosToY', v.posToY);
            
            setChecked('motionScaleEnable', v.animateScale);
            setValue('motionScaleFrom', v.scaleFrom);
            setValue('motionScaleTo', v.scaleTo);
            
            setChecked('motionRotEnable', v.animateRotation);
            setValue('motionRotFrom', v.rotFrom);
            setValue('motionRotTo', v.rotTo);
            
            setChecked('motionOpacityEnable', v.animateOpacity);
            setValue('motionOpacityFrom', v.opacityFrom);
            setValue('motionOpacityTo', v.opacityTo);
            
            setValue('motionEasingType', v.easingType);
            setValue('motionEasingStrength', v.easingStrength);
            setValue('motionSpringStiffness', v.springStiffness !== undefined ? v.springStiffness : 180);
            setValue('motionSpringDamping', v.springDamping !== undefined ? v.springDamping : 18);
            setValue('motionSpringMass', v.springMass !== undefined ? v.springMass : 1.0);
            setValue('motionSpringVelocityBoost', v.springVelocityBoost !== undefined ? v.springVelocityBoost : 0);

            document.querySelectorAll('.physics-preset-pill.active').forEach(function(p) {
                p.classList.remove('active');
            });

            var easingEl = document.getElementById('motionEasingType');
            if (easingEl && TEXTORO.UI && TEXTORO.UI.CustomSelect && typeof TEXTORO.UI.CustomSelect.sync === 'function') {
                TEXTORO.UI.CustomSelect.sync(easingEl);
            }
            updatePhysicsDrawerVisibility();
        } else {
            // Timing
            if (v.outStart !== undefined) setValue('motionOutStart', v.outStart);
            if (v.outEnd !== undefined) setValue('motionOutEnd', v.outEnd);
            
            // OUT: حساب قيم الخروج وفق وضع الربط الحقيقي لكل قناة (0=Mirror, 1=Custom, 2=Continue)
            var pLmOut = Number(v.posLinkMode) || 0;
            var pFX = Number(v.posFromX) || 0, pFY = Number(v.posFromY) || 0;
            var pTX = Number(v.posToX) || 0, pTY = Number(v.posToY) || 0;
            setValue('motionPosOutFromX', (pLmOut === 1 && v.posOutFromX !== undefined) ? v.posOutFromX : pTX);
            setValue('motionPosOutFromY', (pLmOut === 1 && v.posOutFromY !== undefined) ? v.posOutFromY : pTY);
            setValue('motionPosOutToX', (pLmOut === 1 && v.posOutToX !== undefined) ? v.posOutToX : (pLmOut === 2 ? (2 * pTX - pFX) : pFX));
            setValue('motionPosOutToY', (pLmOut === 1 && v.posOutToY !== undefined) ? v.posOutToY : (pLmOut === 2 ? (2 * pTY - pFY) : pFY));
            if (v.animatePosition) setChecked('motionPosEnable', true);

            var sLmOut = Number(v.scaleLinkMode) || 0;
            var sF = (v.scaleFrom !== undefined) ? Number(v.scaleFrom) : 100;
            var sT = (v.scaleTo !== undefined) ? Number(v.scaleTo) : 100;
            setValue('motionScaleOutFrom', (sLmOut === 1 && v.scaleOutFrom !== undefined) ? v.scaleOutFrom : sT);
            setValue('motionScaleOutTo', (sLmOut === 1 && v.scaleOutTo !== undefined) ? v.scaleOutTo : (sLmOut === 2 ? Math.max(0, 2 * sT - sF) : sF));
            if (v.animateScale) setChecked('motionScaleEnable', true);

            var rLmOut = Number(v.rotLinkMode) || 0;
            var rF = Number(v.rotFrom) || 0, rT = Number(v.rotTo) || 0;
            setValue('motionRotOutFrom', (rLmOut === 1 && v.rotOutFrom !== undefined) ? v.rotOutFrom : rT);
            setValue('motionRotOutTo', (rLmOut === 1 && v.rotOutTo !== undefined) ? v.rotOutTo : (rLmOut === 2 ? (2 * rT - rF) : rF));
            if (v.animateRotation) setChecked('motionRotEnable', true);

            var oLmOut = Number(v.opacityLinkMode) || 0;
            var oF = (v.opacityFrom !== undefined) ? Number(v.opacityFrom) : 0;
            var oT = (v.opacityTo !== undefined) ? Number(v.opacityTo) : 100;
            setValue('motionOpacityOutFrom', (oLmOut === 1 && v.opacityOutFrom !== undefined) ? v.opacityOutFrom : oT);
            setValue('motionOpacityOutTo', (oLmOut === 1 && v.opacityOutTo !== undefined) ? v.opacityOutTo : oF);
            if (v.animateOpacity) setChecked('motionOpacityEnable', true);

            if (loadOutEasing) {
                if (v.easingType !== undefined) setValue('motionEasingType', v.easingType);
                if (v.easingStrength !== undefined) setValue('motionEasingStrength', v.easingStrength);
                setValue('motionSpringStiffness', v.springStiffness !== undefined ? v.springStiffness : 180);
                setValue('motionSpringDamping', v.springDamping !== undefined ? v.springDamping : 18);
                setValue('motionSpringMass', v.springMass !== undefined ? v.springMass : 1.0);
                setValue('motionSpringVelocityBoost', v.springVelocityBoost !== undefined ? v.springVelocityBoost : 0);
                var outEasingEl = document.getElementById('motionEasingType');
                if (outEasingEl && TEXTORO.UI && TEXTORO.UI.CustomSelect && typeof TEXTORO.UI.CustomSelect.sync === 'function') {
                    TEXTORO.UI.CustomSelect.sync(outEasingEl);
                }
                updatePhysicsDrawerVisibility();
            }
        }

        if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncMotion === 'function') {
            TEXTORO.UI.SubBar.syncMotion();
        }
        updateMotionTimingInputsState();
    }
    
    /**
     * ربط جميع الخصائص (OUT = عكس IN)
     */
    function linkAllProperties() {
        setLinkState('Pos', false);
        setLinkState('Scale', false);
        setLinkState('Rot', false);
        setLinkState('Opacity', false);
    }
    
    /**
     * فك ربط جميع الخصائص إلى الوضع المستقل (Custom = 1) مباشرةً
     */
    function unlinkAllProperties() {
        setLinkState('Pos', 1);
        setLinkState('Scale', 1);
        setLinkState('Rot', 1);
        setLinkState('Opacity', 1);
    }
    
    /**
     * تطبيق Motion من الواجهة
     */
    function applyFromUI(onSuccess) {
        function showTimingError(message, fieldId) {
            TEXTORO.UI.StatusBar.error(message);
            var field = fieldId ? document.getElementById(fieldId) : null;
            if (field && field.focus) {
                field.focus();
            }
        }
        function readTimingValue(id, label) {
            var el = document.getElementById(id);
            var raw = el ? String(el.value).replace(/^\s+|\s+$/g, '') : '';
            if (raw === '') {
                return { ok: false, fieldId: id, message: label + ' is required.' };
            }

            var value = parseFloat(raw);
            if (isNaN(value)) {
                return { ok: false, fieldId: id, message: label + ' must be a valid number (seconds).' };
            }
            if (value < 0) {
                return { ok: false, fieldId: id, message: label + ' cannot be negative.' };
            }

            return { ok: true, value: value };
        }
        function getNumOrDefault(id, def) {
            var el = document.getElementById(id);
            var raw = el ? el.value : '';
            var num = parseFloat(raw);
            return isNaN(num) ? def : num;
        }
        function getChecked(id) {
            var el = document.getElementById(id);
            return el ? el.checked : false;
        }
        function getIntOrDefault(id, def) {
            var el = document.getElementById(id);
            var raw = el ? el.value : '';
            var num = parseInt(raw, 10);
            return isNaN(num) ? def : num;
        }
        
        var syncWithText = getChecked('motionSyncWithText');
        var outEnable = getChecked('motionOutEnable');
        var inStart = 0;
        var inEnd = 0.8;
        var outStart = -1;
        var outEnd = -1;

        if (!syncWithText) {
            enforceMotionTimingGap(true);
            var inStartResult = readTimingValue('motionInStart', 'IN start');
            if (!inStartResult.ok) {
                showTimingError(inStartResult.message, inStartResult.fieldId);
                return false;
            }

            var inEndResult = readTimingValue('motionInEnd', 'IN end');
            if (!inEndResult.ok) {
                showTimingError(inEndResult.message, inEndResult.fieldId);
                return false;
            }

            inStart = inStartResult.value;
            inEnd = inEndResult.value;
            var minGap = (TEXTORO.Time && typeof TEXTORO.Time.getMinMarkerGap === 'function') ? TEXTORO.Time.getMinMarkerGap() : 0.04;

            if (inEnd < inStart + minGap - 0.0005) {
                showTimingError('IN end must be at least 1 frame after IN start.', 'motionInEnd');
                return false;
            }

            if (outEnable) {
                var outStartResult = readTimingValue('motionOutStart', 'OUT start');
                if (!outStartResult.ok) {
                    showTimingError(outStartResult.message, outStartResult.fieldId);
                    return false;
                }

                var outEndResult = readTimingValue('motionOutEnd', 'OUT end');
                if (!outEndResult.ok) {
                    showTimingError(outEndResult.message, outEndResult.fieldId);
                    return false;
                }

                outStart = outStartResult.value;
                outEnd = outEndResult.value;

                if (outStart < inEnd + minGap - 0.0005) {
                    showTimingError('OUT start must be at least 1 frame after IN end.', 'motionOutStart');
                    return false;
                }
                if (outEnd < outStart + minGap - 0.0005) {
                    showTimingError('OUT end must be at least 1 frame after OUT start.', 'motionOutEnd');
                    return false;
                }
            }
        } else {
            inStart = getNumOrDefault('motionInStart', 0);
            inEnd = getNumOrDefault('motionInEnd', 0.8);
            if (outEnable) {
                outStart = getNumOrDefault('motionOutStart', 4);
                outEnd = getNumOrDefault('motionOutEnd', 4.8);
            } else {
                // Explicit OUT disable sentinel (-2) so shared/timing.js suppresses Text OUT_START/OUT_END
                outStart = -2;
                outEnd = -2;
            }
        }
        
        var opts = {
            inStart: inStart,
            inEnd: inEnd,
            outStart: outStart,
            outEnd: outEnd,
            syncMode: getChecked('motionSyncWithText') ? 1 : 2, // 1 = Text IN/OUT, 2 = Dedicated M_* Motion Markers
            
            animatePosition: getChecked('motionPosEnable'),
            posFromX: getNumOrDefault('motionPosFromX', 0),
            posFromY: getNumOrDefault('motionPosFromY', 0),
            posToX: getNumOrDefault('motionPosToX', 0),
            posToY: getNumOrDefault('motionPosToY', 0),
            posLinkMode: getLinkMode('Pos'),
            posOutFromX: getNumOrDefault('motionPosOutFromX', 0),
            posOutFromY: getNumOrDefault('motionPosOutFromY', 0),
            posOutToX: getNumOrDefault('motionPosOutToX', 0),
            posOutToY: getNumOrDefault('motionPosOutToY', 0),
            
            animateScale: getChecked('motionScaleEnable'),
            scaleFrom: getNumOrDefault('motionScaleFrom', 100),
            scaleTo: getNumOrDefault('motionScaleTo', 100),
            scaleLinkMode: getLinkMode('Scale'),
            scaleOutFrom: getNumOrDefault('motionScaleOutFrom', 100),
            scaleOutTo: getNumOrDefault('motionScaleOutTo', 100),
            
            animateRotation: getChecked('motionRotEnable'),
            rotFrom: getNumOrDefault('motionRotFrom', 0),
            rotTo: getNumOrDefault('motionRotTo', 0),
            rotLinkMode: getLinkMode('Rot'),
            rotOutFrom: getNumOrDefault('motionRotOutFrom', 0),
            rotOutTo: getNumOrDefault('motionRotOutTo', 0),
            
            animateOpacity: getChecked('motionOpacityEnable'),
            opacityFrom: getNumOrDefault('motionOpacityFrom', 0),
            opacityTo: getNumOrDefault('motionOpacityTo', 100),
            opacityLinkMode: getLinkMode('Opacity'),
            opacityOutFrom: getNumOrDefault('motionOpacityOutFrom', 100),
            opacityOutTo: getNumOrDefault('motionOpacityOutTo', 0),
            
            easingType: getIntOrDefault('motionEasingType', 1),
            easingStrength: getNumOrDefault('motionEasingStrength', 100),
            springStiffness: getNumOrDefault('motionSpringStiffness', 180),
            springDamping: getNumOrDefault('motionSpringDamping', 18),
            springMass: getNumOrDefault('motionSpringMass', 1.0),
            springVelocityBoost: getNumOrDefault('motionSpringVelocityBoost', 0),
            usePhysics: (function() {
                var et = getIntOrDefault('motionEasingType', 1);
                return (et === 6 || et === 7);
            })()
        };
        
        TEXTORO.HostBridge.run('getMotionSelectionCount', null, function(selRes) {
            var liveCount = (selRes && selRes.success && selRes.data && typeof selRes.data.count === 'number')
                ? selRes.data.count
                : layerCount;
            layerCount = liveCount;

            if (liveCount > 1) {
                opts.stagger = getNumOrDefault('motionStagger', 0);
                TEXTORO.HostBridge.run('applyMotionMulti', opts, function(res) {
                    if (res.success) {
                        if (typeof onSuccess === 'function') onSuccess(res);
                        else TEXTORO.UI.StatusBar.success('Motion applied to ' + liveCount + ' layers!');
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + res.error);
                    }
                });
            } else {
                TEXTORO.HostBridge.run('applyMotion', opts, function(res) {
                    if (res.success) {
                        if (typeof onSuccess === 'function') onSuccess(res);
                        else TEXTORO.UI.StatusBar.success('Motion applied!');
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + res.error);
                    }
                });
            }
        });
        return true;
    }
    
    /**
     * تطبيق Motion (يتحقق من Presets أولاً)
     */
    function apply() {
        if (presetState.selectedIn !== null || presetState.selectedOut !== null) {
            applySelectedPresets();
        } else {
            applyFromUI();
        }
    }
    
    /**
     * إزالة Motion
     */
    function remove() {
        TEXTORO.HostBridge.run('removeMotion', null, function(res) {
            if (res.success) {
                TEXTORO.UI.StatusBar.success('Motion removed!');
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + res.error);
            }
        });
    }
    
    /**
     * جمع قيم Motion الحالية
     */
    function collectValues() {
        function getVal(id, def) {
            var el = document.getElementById(id);
            if (!el) return def;
            var v = parseFloat(el.value);
            return isNaN(v) ? def : v;
        }
        function getChk(id) {
            var el = document.getElementById(id);
            return el ? el.checked : false;
        }
        
        return {
            inStart: getVal('motionInStart', 0),
            inEnd: getVal('motionInEnd', 0.8),
            outEnable: getChk('motionOutEnable'),
            outStart: getVal('motionOutStart', 4),
            outEnd: getVal('motionOutEnd', 4.8),
            syncMode: getChk('motionSyncWithText') ? 1 : 2,
            animatePosition: getChk('motionPosEnable'),
            posFromX: getVal('motionPosFromX', 0),
            posFromY: getVal('motionPosFromY', 0),
            posToX: getVal('motionPosToX', 0),
            posToY: getVal('motionPosToY', 0),
            posLinkMode: getLinkMode('Pos'),
            posOutFromX: getVal('motionPosOutFromX', 0),
            posOutFromY: getVal('motionPosOutFromY', 0),
            posOutToX: getVal('motionPosOutToX', 0),
            posOutToY: getVal('motionPosOutToY', 0),
            animateScale: getChk('motionScaleEnable'),
            scaleFrom: getVal('motionScaleFrom', 100),
            scaleTo: getVal('motionScaleTo', 100),
            scaleLinkMode: getLinkMode('Scale'),
            scaleOutFrom: getVal('motionScaleOutFrom', 100),
            scaleOutTo: getVal('motionScaleOutTo', 100),
            animateRotation: getChk('motionRotEnable'),
            rotFrom: getVal('motionRotFrom', 0),
            rotTo: getVal('motionRotTo', 0),
            rotLinkMode: getLinkMode('Rot'),
            rotOutFrom: getVal('motionRotOutFrom', 0),
            rotOutTo: getVal('motionRotOutTo', 0),
            animateOpacity: getChk('motionOpacityEnable'),
            opacityFrom: getVal('motionOpacityFrom', 0),
            opacityTo: getVal('motionOpacityTo', 100),
            opacityLinkMode: getLinkMode('Opacity'),
            opacityOutFrom: getVal('motionOpacityOutFrom', 100),
            opacityOutTo: getVal('motionOpacityOutTo', 0),
            easingType: (function() {
                var easingEl = document.getElementById('motionEasingType');
                var easingVal = parseInt(easingEl ? easingEl.value : '', 10);
                return isNaN(easingVal) ? 1 : easingVal;
            })(),
            easingStrength: getVal('motionEasingStrength', 100),
            springStiffness: getVal('motionSpringStiffness', 180),
            springDamping: getVal('motionSpringDamping', 18),
            springMass: getVal('motionSpringMass', 1.0),
            springVelocityBoost: getVal('motionSpringVelocityBoost', 0)
        };
    }
    
    /**
     * تطبيق Custom Preset (من Presets Hub)
     */
    function applyCustomPreset(preset) {
        if (!preset || !preset.values) return;
        
        var v = preset.values;
        
        if (v.inStart !== undefined) setValue('motionInStart', v.inStart);
        if (v.inEnd !== undefined) setValue('motionInEnd', v.inEnd);
        if (v.syncMode !== undefined) {
            setChecked('motionSyncWithText', Number(v.syncMode) === 1 || v.syncMode === true);
        }
        var hasValidOut = (v.outEnable !== false) && (v.outStart !== undefined && v.outStart >= 0) && (v.outEnd !== undefined && v.outEnd >= 0);
        setChecked('motionOutEnable', hasValidOut);
        if (hasValidOut) {
            setValue('motionOutStart', v.outStart);
            setValue('motionOutEnd', v.outEnd);
        }
        
        setChecked('motionPosEnable', v.animatePosition);
        setValue('motionPosFromX', v.posFromX);
        setValue('motionPosFromY', v.posFromY);
        setValue('motionPosToX', v.posToX);
        setValue('motionPosToY', v.posToY);
        setValue('motionPosOutFromX', v.posOutFromX);
        setValue('motionPosOutFromY', v.posOutFromY);
        setValue('motionPosOutToX', v.posOutToX);
        setValue('motionPosOutToY', v.posOutToY);
        if (v.posLinkMode !== undefined) {
            setLinkState('Pos', Number(v.posLinkMode) || 0);
        }
        
        setChecked('motionScaleEnable', v.animateScale);
        setValue('motionScaleFrom', v.scaleFrom);
        setValue('motionScaleTo', v.scaleTo);
        setValue('motionScaleOutFrom', v.scaleOutFrom);
        setValue('motionScaleOutTo', v.scaleOutTo);
        if (v.scaleLinkMode !== undefined) {
            setLinkState('Scale', Number(v.scaleLinkMode) || 0);
        }
        
        setChecked('motionRotEnable', v.animateRotation);
        setValue('motionRotFrom', v.rotFrom);
        setValue('motionRotTo', v.rotTo);
        setValue('motionRotOutFrom', v.rotOutFrom);
        setValue('motionRotOutTo', v.rotOutTo);
        if (v.rotLinkMode !== undefined) {
            setLinkState('Rot', Number(v.rotLinkMode) || 0);
        }
        
        setChecked('motionOpacityEnable', v.animateOpacity);
        setValue('motionOpacityFrom', v.opacityFrom);
        setValue('motionOpacityTo', v.opacityTo);
        setValue('motionOpacityOutFrom', v.opacityOutFrom);
        setValue('motionOpacityOutTo', v.opacityOutTo);
        if (v.opacityLinkMode !== undefined) {
            setLinkState('Opacity', Number(v.opacityLinkMode) === 1 ? 1 : 0);
        }
        
        setValue('motionEasingType', v.easingType);
        setValue('motionEasingStrength', v.easingStrength);
        setValue('motionSpringStiffness', v.springStiffness !== undefined ? v.springStiffness : 180);
        setValue('motionSpringDamping', v.springDamping !== undefined ? v.springDamping : 18);
        setValue('motionSpringMass', v.springMass !== undefined ? v.springMass : 1.0);
        setValue('motionSpringVelocityBoost', v.springVelocityBoost !== undefined ? v.springVelocityBoost : 0);

        document.querySelectorAll('.physics-preset-pill.active').forEach(function(p) {
            p.classList.remove('active');
        });

        var easingEl2 = document.getElementById('motionEasingType');
        if (easingEl2 && TEXTORO.UI && TEXTORO.UI.CustomSelect && typeof TEXTORO.UI.CustomSelect.sync === 'function') {
            TEXTORO.UI.CustomSelect.sync(easingEl2);
        }
        updatePhysicsDrawerVisibility();
        updateMotionTimingInputsState();
        if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncMotion === 'function') {
            TEXTORO.UI.SubBar.syncMotion();
        }
        updateMotionTimingInputsState();
        
        applyFromUI(function() {
            TEXTORO.UI.StatusBar.success('Applied preset: ' + preset.name);
        });
    }
    
    /**
     * تحديث عدد الطبقات
     */
    function updateLayerCount() {
        TEXTORO.HostBridge.run('getMotionSelectionCount', null, function(res) {
            if (res.success && res.data) {
                layerCount = res.data.count || 0;
                var multiLayerDiv = document.getElementById('motionMultiLayer');
                var countSpan = document.getElementById('motionLayerCount');
                
                if (multiLayerDiv) {
                    multiLayerDiv.style.display = layerCount > 1 ? 'block' : 'none';
                }
                if (countSpan) {
                    countSpan.textContent = layerCount > 1 ? '(' + layerCount + ' layers)' : '';
                }
            }
        });
    }
    
    /**
     * إعادة تحميل البريسات وتحديث الواجهة
     */
    function reloadPresets(callback) {
        loadPresetsFromFiles(function() {
            renderPresetButtons();
            bindPresetButtons();
            clearPresetSelection();
            if (callback) callback();
        }, true);
    }
    
    // Helper functions
    function setValue(id, value) {
        var el = document.getElementById(id);
        if (el && value !== undefined) el.value = value;
    }
    
    function setChecked(id, checked) {
        var el = document.getElementById(id);
        if (el) el.checked = checked;
    }
    
    // Public API
    return {
        init: init,
        ensureLoaded: ensureLoaded,
        apply: apply,
        remove: remove,
        collectValues: collectValues,
        applyCustomPreset: applyCustomPreset,
        updateLayerCount: updateLayerCount,
        clearPresetSelection: clearPresetSelection,
        reloadPresets: reloadPresets,
        getPresetNames: getPresetNames,
        getPresetByIndex: getPresetByIndex,
        get PRESET_NAMES() { return getPresetNames(); }
    };
})();

// Legacy aliases moved to js/legacy/aliases.js
