/**
 * TEXTORO - Markers Panel Module
 * لوحة إدارة الـ Markers
 * @version 3.3.0
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Markers = (function() {
    'use strict';
    
    var data = [];
    var filters = {
        IN_START: true,
        IN_END: true,
        OUT_START: true,
        OUT_END: true,
        BLINK_START: true,
        BLINK_END: true,
        M_IN_START: true,
        M_IN_END: true,
        M_OUT_START: true,
        M_OUT_END: true
    };
    var FILTER_MAP = {
        filterInStart: 'IN_START',
        filterInEnd: 'IN_END',
        filterOutStart: 'OUT_START',
        filterOutEnd: 'OUT_END',
        filterBlinkStart: 'BLINK_START',
        filterBlinkEnd: 'BLINK_END',
        filterMInStart: 'M_IN_START',
        filterMInEnd: 'M_IN_END',
        filterMOutStart: 'M_OUT_START',
        filterMOutEnd: 'M_OUT_END'
    };
    
    var elements = {
        tbody: null,
        selectAll: null,
        countEl: null,
        selectedCountEl: null
    };
    
    // حفظ التحديد للاستعادة بعد التحديث
    var savedSelection = null;
    var _loadSeq = 0;
    var _lastClickedRowIdx = null;
    var _rippleMode = false;
    var _compMeta = {
        compId: null,
        cti: 0,
        duration: 0,
        frameDuration: 1 / 25,
        fps: 25,
        displayStartTime: 0,
        dropFrame: false,
        selectedLayerCount: 0
    };
    
    function loadSavedFilters() {
        try {
            if (!TEXTORO.State || !TEXTORO.State.Manager || !TEXTORO.State.Manager.get) {
                return;
            }
            var saved = TEXTORO.State.Manager.get('markersFilters', null);
            if (!saved) return;
            
            for (var type in filters) {
                if (filters.hasOwnProperty(type) && saved.hasOwnProperty(type)) {
                    filters[type] = !!saved[type];
                }
            }
        } catch (e) {
            TEXTORO.log('MarkersPanel loadSavedFilters failed: ' + e.message);
        }
    }
    
    function persistFilters() {
        try {
            if (!TEXTORO.State || !TEXTORO.State.Manager || !TEXTORO.State.Manager.set) {
                return;
            }
            TEXTORO.State.Manager.set('markersFilters', Object.assign({}, filters));
        } catch (e) {
            TEXTORO.log('MarkersPanel persistFilters failed: ' + e.message);
        }
    }
    
    function applyFiltersToUI() {
        for (var id in FILTER_MAP) {
            if (!FILTER_MAP.hasOwnProperty(id)) continue;
            var el = document.getElementById(id);
            if (el) {
                el.checked = filters[FILTER_MAP[id]] === true;
            }
        }
    }
    
    /**
     * تهيئة اللوحة
     */
    function init() {
        // الحصول على العناصر
        elements.tbody = document.getElementById('markersTableBody');
        elements.selectAll = document.getElementById('markersSelectAll');
        elements.countEl = document.getElementById('markersCount');
        elements.selectedCountEl = document.getElementById('markersSelectedCount');
        
        // ربط الفلاتر
        loadSavedFilters();
        applyFiltersToUI();
        
        for (var id in FILTER_MAP) {
            if (!FILTER_MAP.hasOwnProperty(id)) continue;
            var el = document.getElementById(id);
            if (!el) continue;
            
            (function(filterType) {
                el.addEventListener('change', function() {
                    filters[filterType] = this.checked;
                    persistFilters();
                    saveSelection();
                    render();
                    restoreSelection();
                });
            })(FILTER_MAP[id]);
        }
        
        // Select All
        if (elements.selectAll) {
            elements.selectAll.addEventListener('change', function() {
                if (this.checked) selectAll();
                else selectNone();
            });
        }
        
        // تهيئة خانات الوقت
        initTimeInputs();
        
        // ربط أزرار +/- للوقت
        bindTimeButtons();
        
        // ربط أزرار العمليات
        bindOperationButtons();

        // ربط Ripple و CTI و Repair واختصارات لوحة المفاتيح
        bindStudioMarkerControls();
        
        TEXTORO.log('MarkersPanel initialized');
    }

    function isRippleEnabled() {
        return _rippleMode;
    }

    function setRippleEnabled(val) {
        _rippleMode = !!val;
        var btn = document.getElementById('btnMarkersRipple');
        if (btn) {
            btn.classList.toggle('active', _rippleMode);
            btn.setAttribute('aria-pressed', _rippleMode ? 'true' : 'false');
        }
    }

    function bindStudioMarkerControls() {
        var btnRipple = document.getElementById('btnMarkersRipple');
        if (btnRipple && !btnRipple._txBound) {
            btnRipple._txBound = true;
            btnRipple.addEventListener('click', function() {
                setRippleEnabled(!_rippleMode);
                TEXTORO.UI.StatusBar.info(_rippleMode ? 'Ripple Mode ON — shifts follow downstream cues' : 'Ripple Mode OFF');
            });
        }

        var btnCti = document.getElementById('btnMarkersCaptureCti');
        if (btnCti && !btnCti._txBound) {
            btnCti._txBound = true;
            btnCti.addEventListener('click', function(e) {
                var alignDirectly = !!(e && e.altKey);
                TEXTORO.HostBridge.run('getWorkspaceSnapshot', null, function(res) {
                    if (!res || !res.success || !res.data || !res.data.comp) {
                        TEXTORO.UI.StatusBar.error('Open a composition first');
                        return;
                    }
                    var cti = Number(res.data.comp.time) || 0;
                    _compMeta.cti = cti;
                    if (res.data.comp.frameDuration > 0 && TEXTORO.Time && TEXTORO.Time.setCompTiming) {
                        TEXTORO.Time.setCompTiming({ frameDuration: res.data.comp.frameDuration, fps: res.data.comp.fps });
                    }
                    var alignInp = document.getElementById('markersAlignTime');
                    if (alignInp) {
                        alignInp.value = (_compMeta.dropFrame && TEXTORO.Time.isDropFrameSupported())
                            ? TEXTORO.Time.fromSecondsDropFrame(cti)
                            : TEXTORO.Time.fromSeconds(cti);
                    }
                    if (alignDirectly && TEXTORO.Ops && TEXTORO.Ops.Markers && typeof TEXTORO.Ops.Markers.align === 'function') {
                        TEXTORO.Ops.Markers.align();
                    } else {
                        TEXTORO.UI.StatusBar.info('Captured CTI: ' + (alignInp ? alignInp.value : TEXTORO.Time.fromSeconds(cti)));
                    }
                });
            });
        }

        var btnRepair = document.getElementById('subMarkersRepairCues');
        if (btnRepair && !btnRepair._txBound) {
            btnRepair._txBound = true;
            btnRepair.addEventListener('click', function() {
                if (TEXTORO.Ops && TEXTORO.Ops.Markers && typeof TEXTORO.Ops.Markers.repair === 'function') {
                    TEXTORO.Ops.Markers.repair();
                }
            });
        }

        var panel = document.getElementById('panel-markers');
        if (panel && !panel._txKeysBound) {
            panel._txKeysBound = true;
            document.addEventListener('keydown', function(e) {
                if (!panel.classList.contains('active')) return;
                var ae = document.activeElement;
                if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
                if (e.key === 'Delete' || e.key === 'Backspace') {
                    if (getSelected().length > 0 && TEXTORO.Ops && TEXTORO.Ops.Markers) {
                        e.preventDefault();
                        TEXTORO.Ops.Markers.delete();
                    }
                } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
                    if (getSelected().length > 0 && TEXTORO.Ops && TEXTORO.Ops.Markers && typeof TEXTORO.Ops.Markers.nudgeFrames === 'function') {
                        e.preventDefault();
                        var stepF = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowRight' ? 1 : -1);
                        TEXTORO.Ops.Markers.nudgeFrames(stepF);
                    }
                } else if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
                    e.preventDefault();
                    selectAll();
                }
            });
        }
    }

    function renderPhaseBar() {
        var bar = document.getElementById('markersPhaseBar');
        if (!bar) return;
        bar.textContent = '';

        // Pick active AE selected layer first, otherwise first layer present in data
        var targetLayerIdx = null;
        for (var i = 0; i < data.length; i++) {
            if (data[i].isLayerSelected) { targetLayerIdx = data[i].layerIndex; break; }
        }
        if (targetLayerIdx === null && data.length > 0) targetLayerIdx = data[0].layerIndex;
        if (targetLayerIdx === null) {
            bar.style.display = 'none';
            return;
        }

        var byType = {};
        for (var j = 0; j < data.length; j++) {
            if (data[j].layerIndex === targetLayerIdx) byType[data[j].type] = data[j].time;
        }
        var pfx = (byType.IN_START !== undefined || byType.IN_END !== undefined || byType.OUT_START !== undefined) ? '' : 'M_';
        var inS = byType[pfx + 'IN_START'];
        var inE = byType[pfx + 'IN_END'];
        var outS = byType[pfx + 'OUT_START'];
        var outE = byType[pfx + 'OUT_END'];
        if (inS === undefined && inE === undefined && outS === undefined && outE === undefined) {
            bar.style.display = 'none';
            return;
        }

        bar.style.display = '';
        var warnings = [];
        if (inS !== undefined && inE === undefined) warnings.push('Missing ' + pfx + 'IN_END');
        if (inS !== undefined && inE !== undefined && inE <= inS) warnings.push('Inverted IN');
        if (outS !== undefined && outE === undefined) warnings.push('Missing ' + pfx + 'OUT_END');
        if (outS !== undefined && outE !== undefined && outE <= outS) warnings.push('Inverted OUT');
        if (inE !== undefined && outS !== undefined && outS < inE) warnings.push('OUT < IN');
        if (_compMeta.duration > 0) {
            var allT = [inS, inE, outS, outE].filter(function(v) { return v !== undefined; });
            if (allT.some(function(v) { return v < -0.001 || v > _compMeta.duration + 0.001; })) {
                warnings.push('Out of comp');
            }
        }

        var inDur = (inS !== undefined && inE !== undefined && inE > inS) ? (inE - inS) : 0;
        var holdDur = (inE !== undefined && outS !== undefined && outS > inE) ? (outS - inE) : 0;
        var outDur = (outS !== undefined && outE !== undefined && outE > outS) ? (outE - outS) : 0;
        var total = Math.max(0.001, inDur + holdDur + outDur);

        var track = document.createElement('div');
        track.className = 'markers-phase-track';
        if (inDur > 0) {
            var sIn = document.createElement('div');
            sIn.className = 'markers-phase-seg seg-in';
            sIn.style.width = ((inDur / total) * 100).toFixed(1) + '%';
            track.appendChild(sIn);
        }
        if (holdDur > 0) {
            var sHold = document.createElement('div');
            sHold.className = 'markers-phase-seg seg-hold';
            sHold.style.width = ((holdDur / total) * 100).toFixed(1) + '%';
            track.appendChild(sHold);
        }
        if (outDur > 0) {
            var sOut = document.createElement('div');
            sOut.className = 'markers-phase-seg seg-out';
            sOut.style.width = ((outDur / total) * 100).toFixed(1) + '%';
            track.appendChild(sOut);
        }
        bar.appendChild(track);

        var meta = document.createElement('div');
        meta.className = 'markers-phase-meta';
        var addTag = function(cls, txt) {
            var sp = document.createElement('span');
            sp.className = 'markers-phase-tag ' + cls;
            sp.textContent = txt;
            meta.appendChild(sp);
        };
        if (inDur > 0) addTag('tag-in', 'IN ' + TEXTORO.Time.fromSeconds(inDur));
        if (holdDur > 0) addTag('tag-hold', 'HOLD ' + TEXTORO.Time.fromSeconds(holdDur));
        if (outDur > 0) addTag('tag-out', 'OUT ' + TEXTORO.Time.fromSeconds(outDur));
        if (warnings.length > 0) {
            var wSp = document.createElement('span');
            wSp.className = 'markers-phase-tag tag-warn';
            var wIco = document.createElement('i');
            wIco.className = 'ph-bold ph-warning';
            wSp.appendChild(wIco);
            wSp.appendChild(document.createTextNode(' ' + warnings[0]));
            meta.appendChild(wSp);
        }
        bar.appendChild(meta);
    }
    
    /**
     * تهيئة خانات الوقت
     */
    function initTimeInputs() {
        ['markersOffset', 'markersStagger', 'markersAlignTime'].forEach(function(id) {
            TEXTORO.Time.initInput(id);
        });
    }
    
    /**
     * ربط أزرار +/- للوقت
     */
    function bindTimeButtons() {
        // Offset +/-
        TEXTORO.Utils.bindClick('btnOffsetMinus', function() {
            adjustTimeInput('markersOffset', -1);
        });
        TEXTORO.Utils.bindClick('btnOffsetPlus', function() {
            adjustTimeInput('markersOffset', 1);
        });
        
        // Stagger +/-
        TEXTORO.Utils.bindClick('btnStaggerMinus', function() {
            adjustTimeInput('markersStagger', -1);
        });
        TEXTORO.Utils.bindClick('btnStaggerPlus', function() {
            adjustTimeInput('markersStagger', 1);
        });
        
        // Align +/-
        TEXTORO.Utils.bindClick('btnAlignMinus', function() {
            adjustTimeInput('markersAlignTime', -1);
        });
        TEXTORO.Utils.bindClick('btnAlignPlus', function() {
            adjustTimeInput('markersAlignTime', 1);
        });
    }
    
    /**
     * تعديل خانة وقت بثانية
     */
    function adjustTimeInput(id, delta) {
        var input = document.getElementById(id);
        if (input) {
            var keepDF = String(input.value || '').indexOf(';') !== -1 && TEXTORO.Time.isDropFrameSupported();
            var nextStr = TEXTORO.Time.addSecond(input.value, delta);
            var nextSec = Math.max(0, TEXTORO.Time.toSeconds(nextStr));
            input.value = keepDF ? TEXTORO.Time.fromSecondsDropFrame(nextSec) : TEXTORO.Time.fromSeconds(nextSec);
        }
    }
    
    /**
     * ربط أزرار العمليات
     */
    function bindOperationButtons() {
        // Markers Operations
        TEXTORO.Utils.bindClick('btnMarkersOffsetPlus', function() {
            TEXTORO.Ops.Markers.offset(1);
        });
        TEXTORO.Utils.bindClick('btnMarkersOffsetMinus', function() {
            TEXTORO.Ops.Markers.offset(-1);
        });
        TEXTORO.Utils.bindClick('btnMarkersStaggerPlus', function() {
            TEXTORO.Ops.Markers.stagger(1);
        });
        TEXTORO.Utils.bindClick('btnMarkersStaggerMinus', function() {
            TEXTORO.Ops.Markers.stagger(-1);
        });
        TEXTORO.Utils.bindClick('btnMarkersAlign', function() {
            TEXTORO.Ops.Markers.align();
        });
        
        // Layers Operations
        TEXTORO.Utils.bindClick('btnLayersOffsetPlus', function() {
            TEXTORO.Ops.Layers.offset(1);
        });
        TEXTORO.Utils.bindClick('btnLayersOffsetMinus', function() {
            TEXTORO.Ops.Layers.offset(-1);
        });
        TEXTORO.Utils.bindClick('btnLayersStaggerPlus', function() {
            TEXTORO.Ops.Layers.stagger(1);
        });
        TEXTORO.Utils.bindClick('btnLayersStaggerMinus', function() {
            TEXTORO.Ops.Layers.stagger(-1);
        });
        TEXTORO.Utils.bindClick('btnLayersAlign', function() {
            TEXTORO.Ops.Layers.align();
        });
    }
    
    /**
     * تحميل البيانات من AE
     */
    function load(callback) {
        var mySeq = ++_loadSeq;
        TEXTORO.HostBridge.run('collectTextoroMarkers', {}, function(res) {
            if (mySeq !== _loadSeq) return;
            if (res.success && res.data) {
                data = res.data.markers || [];
                _compMeta.compId = (res.data.compId !== undefined && res.data.compId !== null && Number(res.data.compId) > 0) ? Number(res.data.compId) : null;
                _compMeta.cti = (typeof res.data.cti === 'number') ? res.data.cti : 0;
                _compMeta.duration = (typeof res.data.duration === 'number') ? res.data.duration : 0;
                _compMeta.frameDuration = (typeof res.data.frameDuration === 'number' && res.data.frameDuration > 0) ? res.data.frameDuration : (1 / 25);
                _compMeta.fps = (typeof res.data.fps === 'number' && res.data.fps > 0) ? res.data.fps : 25;
                _compMeta.displayStartTime = (typeof res.data.displayStartTime === 'number') ? res.data.displayStartTime : 0;
                _compMeta.dropFrame = !!res.data.dropFrame;
                _compMeta.selectedLayerCount = (typeof res.data.selectedLayerCount === 'number') ? res.data.selectedLayerCount : 0;
                if (TEXTORO.Time && typeof TEXTORO.Time.setCompTiming === 'function' && res.data.frameDuration > 0) {
                    TEXTORO.Time.setCompTiming({ frameDuration: res.data.frameDuration, fps: res.data.fps });
                }
                render();
                // استعادة التحديد بشكل متزامن مباشرة بعد الرسم
                restoreSelection();
            } else {
                data = [];
                _compMeta.compId = null;
                var loadError = (res && res.error) ? res.error : 'Failed to load markers';
                renderEmpty(loadError);
                TEXTORO.UI.StatusBar.error(loadError);
            }
            if (callback) callback(res);
        });
    }
    
    /**
     * تحديث اللوحة مع الحفاظ على التحديد
     */
    function refresh(keepSelection, selectionOverride) {
        if (keepSelection !== false) {
            if (selectionOverride && selectionOverride.length) {
                setSavedSelection(selectionOverride);
            } else if (selectionOverride && selectionOverride.length === 0) {
                savedSelection = [];
            } else {
                saveSelection();
            }
        }
        load();
    }
    
    /**
     * حفظ التحديد الحالي
     */
    function saveSelection() {
        savedSelection = [];
        if (!elements.tbody) return;
        
        elements.tbody.querySelectorAll('input[type="checkbox"]:checked').forEach(function(cb) {
            savedSelection.push({
                layerIndex: parseInt(cb.dataset.layer, 10),
                markerIndex: parseInt(cb.dataset.marker, 10),
                type: cb.dataset.type || '',
                time: parseFloat(cb.dataset.time) || 0
            });
        });
        
        TEXTORO.log('Saved selection: ' + savedSelection.length + ' markers');
    }
    
    /**
     * استعادة التحديد المحفوظ
     */
    function restoreSelection() {
        if (!savedSelection || savedSelection.length === 0) {
            TEXTORO.log('No saved selection to restore');
            return;
        }
        if (!elements.tbody) return;
        
        var restoredCount = 0;
        var usedRows = {};
        var rows = elements.tbody.querySelectorAll('tr');
        
        savedSelection.forEach(function(sel) {
            var matched = false;
            
            // 1) تطابق دقيق بالفهرس
            rows.forEach(function(tr, rowIndex) {
                if (matched || usedRows[rowIndex]) return;
                var cb = tr.querySelector('input[type="checkbox"]');
                if (!cb) return;
                
                var layerIdx = parseInt(cb.dataset.layer, 10);
                var markerIdx = parseInt(cb.dataset.marker, 10);
                var markerType = cb.dataset.type || '';
                
                if (sel.layerIndex === layerIdx && sel.markerIndex === markerIdx && (!sel.type || sel.type === markerType)) {
                    cb.checked = true;
                    tr.classList.add('selected');
                    usedRows[rowIndex] = true;
                    restoredCount++;
                    matched = true;
                }
            });
            
            // 2) Fallback بنفس layer/type وأقرب time
            if (!matched) {
                rows.forEach(function(tr, rowIndex) {
                    if (matched || usedRows[rowIndex]) return;
                    var cb = tr.querySelector('input[type="checkbox"]');
                    if (!cb) return;
                    
                    var layerIdx = parseInt(cb.dataset.layer, 10);
                    var markerType = cb.dataset.type || '';
                    var markerTime = parseFloat(cb.dataset.time) || 0;
                    
                    var matchTol = Math.min(0.01, (TEXTORO.Time && TEXTORO.Time.getFrameDuration ? TEXTORO.Time.getFrameDuration() : 0.04) * 0.45);
                    if (sel.layerIndex === layerIdx && sel.type === markerType && Math.abs(markerTime - sel.time) < matchTol) {
                        cb.checked = true;
                        tr.classList.add('selected');
                        usedRows[rowIndex] = true;
                        restoredCount++;
                        matched = true;
                    }
                });
            }
        });
        
        TEXTORO.log('Restored selection: ' + restoredCount + '/' + savedSelection.length + ' markers');
        
        // مسح التحديد المحفوظ بعد الاستعادة
        savedSelection = null;
        
        updateSelectedCount();
    }
    
    /**
     * عرض الجدول
     */
    function render() {
        if (!elements.tbody) {
            elements.tbody = document.getElementById('markersTableBody');
        }
        if (!elements.tbody) return;
        
        // فلترة البيانات
        var filtered = data.filter(function(m) {
            return filters[m.type] === true;
        });
        
        // تحديث شريط المراحل للطبقة النشطة
        renderPhaseBar();

        // تحديث العداد
        updateCount(filtered.length);
        
        if (filtered.length === 0) {
            renderEmpty('No markers match filters');
            return;
        }
        
        elements.tbody.innerHTML = '';
        _lastClickedRowIdx = null;
        
        filtered.forEach(function(marker, idx) {
            var tr = createRow(marker, idx);
            elements.tbody.appendChild(tr);
        });
        
        updateSelectedCount();
    }
    
    /**
     * عرض رسالة فارغة
     */
    function renderEmpty(msg) {
        if (!elements.tbody) return;
        elements.tbody.textContent = '';
        var emptyTr = document.createElement('tr');
        var emptyTd = document.createElement('td');
        emptyTd.colSpan = 4;
        emptyTd.className = 'empty-msg';
        emptyTd.textContent = String(msg || 'No markers');
        emptyTr.appendChild(emptyTd);
        elements.tbody.appendChild(emptyTr);
        updateCount(0);
        updateSelectedCount();
    }
    
    /**
     * إنشاء صف
     */
    function createRow(marker, idx) {
        var tr = document.createElement('tr');
        tr.dataset.idx = idx;
        tr.dataset.layerIndex = marker.layerIndex;
        tr.dataset.markerIndex = marker.markerIndex;
        tr.dataset.time = marker.time;
        tr.dataset.type = marker.type;
        
        if (marker.isLayerSelected) {
            tr.classList.add('ae-layer-selected');
        }
        
        var typeClass = getTypeClass(marker.type);
        var timeStr = TEXTORO.Time.fromSeconds(marker.time);

        var cbTd = document.createElement('td');
        cbTd.className = 'cb-cell';
        var cbInput = document.createElement('input');
        cbInput.type = 'checkbox';
        cbInput.dataset.layer = String(marker.layerIndex);
        cbInput.dataset.marker = String(marker.markerIndex);
        cbInput.dataset.time = String(marker.time);
        cbInput.dataset.type = String(marker.type);
        cbTd.appendChild(cbInput);

        var layerTd = document.createElement('td');
        layerTd.className = 'layer-cell';
        layerTd.title = String(marker.layerName || '');
        if (marker.isLayerSelected) {
            var dotSpan = document.createElement('span');
            dotSpan.className = 'ae-selected';
            dotSpan.title = 'Selected in AE';
            dotSpan.textContent = '●';
            layerTd.appendChild(dotSpan);
            layerTd.appendChild(document.createTextNode(' '));
        }
        layerTd.appendChild(document.createTextNode(TEXTORO.Utils.truncate(String(marker.layerName || ''), 15)));

        var typeTd = document.createElement('td');
        typeTd.className = 'type-cell' + (typeClass ? ' ' + typeClass : '');
        typeTd.textContent = String(marker.type || '');

        var timeTd = document.createElement('td');
        timeTd.className = 'time-cell';
        timeTd.title = 'Double-click to edit time directly (s:ff)';
        timeTd.textContent = String(timeStr || '');

        tr.appendChild(cbTd);
        tr.appendChild(layerTd);
        tr.appendChild(typeTd);
        tr.appendChild(timeTd);
        
        // حدث النقر (يدعم Shift+Click لتحديد نطاق)
        tr.addEventListener('click', function(e) {
            if (e.target && e.target.classList && e.target.classList.contains('markers-inline-time')) return;
            var cb = tr.querySelector('input[type="checkbox"]');
            if (e.shiftKey && _lastClickedRowIdx !== null && elements.tbody) {
                var rows = Array.prototype.slice.call(elements.tbody.querySelectorAll('tr'));
                var lo = Math.min(_lastClickedRowIdx, idx);
                var hi = Math.max(_lastClickedRowIdx, idx);
                for (var ri = lo; ri <= hi; ri++) {
                    var rTr = rows[ri];
                    var rCb = rTr && rTr.querySelector('input[type="checkbox"]');
                    if (rCb) {
                        rCb.checked = true;
                        rTr.classList.add('selected');
                    }
                }
            } else {
                if (e.target !== cb) {
                    cb.checked = !cb.checked;
                }
                tr.classList.toggle('selected', cb.checked);
            }
            _lastClickedRowIdx = idx;
            updateSelectedCount();
        });

        // النقر المزدوج على خانة الوقت يفتح تعديلاً مباشراً
        timeTd.addEventListener('dblclick', function(e) {
            e.stopPropagation();
            if (timeTd.querySelector('input')) return;
            var origText = timeTd.textContent;
            var inp = document.createElement('input');
            inp.type = 'text';
            inp.className = 'markers-inline-time';
            inp.value = origText;
            timeTd.textContent = '';
            timeTd.appendChild(inp);
            inp.focus();
            inp.select();

            var committed = false;
            function cancelEdit() {
                if (committed) return;
                committed = true;
                timeTd.textContent = origText;
            }
            function commitEdit() {
                if (committed) return;
                committed = true;
                var newSec = TEXTORO.Time.toSeconds(inp.value);
                timeTd.textContent = TEXTORO.Time.fromSeconds(newSec);
                if (Math.abs(newSec - marker.time) < 1e-6) return;
                if (TEXTORO.Ops && TEXTORO.Ops.Markers && typeof TEXTORO.Ops.Markers.setTime === 'function') {
                    TEXTORO.Ops.Markers.setTime(marker, newSec);
                }
            }
            inp.addEventListener('keydown', function(ke) {
                if (ke.key === 'Enter') { ke.preventDefault(); commitEdit(); }
                else if (ke.key === 'Escape') { ke.preventDefault(); cancelEdit(); }
            });
            inp.addEventListener('blur', commitEdit);
        });

        // النقر المزدوج على الصف يقفز بـ CTI في After Effects مباشرة إلى زمن الماركر
        tr.addEventListener('dblclick', function(e) {
            if (e.target && (e.target === timeTd || (e.target.closest && e.target.closest('.time-cell')))) return;
            if (TEXTORO.Ops && TEXTORO.Ops.Markers && typeof TEXTORO.Ops.Markers.jumpTo === 'function') {
                TEXTORO.Ops.Markers.jumpTo(marker);
            }
        });
        
        return tr;
    }
    
    /**
     * الحصول على class النوع
     */
    function getTypeClass(type) {
        if (type.indexOf('M_') === 0) return 'marker-type-motion';
        if (type.indexOf('IN') === 0) return 'marker-type-in';
        if (type.indexOf('OUT') === 0) return 'marker-type-out';
        if (type.indexOf('BLINK') === 0) return 'marker-type-blink';
        return '';
    }
    
    /**
     * تحديث عداد الإجمالي
     */
    function updateCount(total) {
        if (!elements.countEl) {
            elements.countEl = document.getElementById('markersCount');
        }
        if (elements.countEl) {
            elements.countEl.textContent = '(' + total + ')';
        }
    }
    
    /**
     * تحديث عداد المحدد
     */
    function updateSelectedCount() {
        if (!elements.tbody) return;
        
        var checkboxes = elements.tbody.querySelectorAll('input[type="checkbox"]');
        var checked = elements.tbody.querySelectorAll('input[type="checkbox"]:checked');
        var count = checked.length;
        var total = checkboxes.length;
        
        if (!elements.selectedCountEl) {
            elements.selectedCountEl = document.getElementById('markersSelectedCount');
        }
        if (elements.selectedCountEl) {
            elements.selectedCountEl.textContent = count;
        }
        
        // تحديث Select All
        if (!elements.selectAll) {
            elements.selectAll = document.getElementById('markersSelectAll');
        }
        if (elements.selectAll) {
            if (total === 0) {
                elements.selectAll.checked = false;
                elements.selectAll.indeterminate = false;
            } else if (count === 0) {
                elements.selectAll.checked = false;
                elements.selectAll.indeterminate = false;
            } else if (count === total) {
                elements.selectAll.checked = true;
                elements.selectAll.indeterminate = false;
            } else {
                elements.selectAll.checked = false;
                elements.selectAll.indeterminate = true;
            }
        }
    }
    
    /**
     * الحصول على البيانات المحددة
     */
    function getSelected() {
        var selected = [];
        if (!elements.tbody) return selected;
        
        elements.tbody.querySelectorAll('input[type="checkbox"]:checked').forEach(function(cb) {
            selected.push({
                layerIndex: parseInt(cb.dataset.layer, 10),
                markerIndex: parseInt(cb.dataset.marker, 10),
                time: parseFloat(cb.dataset.time) || 0,
                type: cb.dataset.type || ''
            });
        });
        
        return selected;
    }
    
    /**
     * تحديد الكل
     */
    function selectAll() {
        if (!elements.tbody) return;
        elements.tbody.querySelectorAll('tr').forEach(function(tr) {
            var cb = tr.querySelector('input[type="checkbox"]');
            if (cb) {
                cb.checked = true;
                tr.classList.add('selected');
            }
        });
        updateSelectedCount();
    }
    
    /**
     * إلغاء التحديد
     */
    function selectNone() {
        if (!elements.tbody) return;
        elements.tbody.querySelectorAll('tr').forEach(function(tr) {
            var cb = tr.querySelector('input[type="checkbox"]');
            if (cb) {
                cb.checked = false;
                tr.classList.remove('selected');
            }
        });
        updateSelectedCount();
    }
    
    /**
     * عكس التحديد
     */
    function selectInvert() {
        if (!elements.tbody) return;
        elements.tbody.querySelectorAll('tr').forEach(function(tr) {
            var cb = tr.querySelector('input[type="checkbox"]');
            if (cb) {
                cb.checked = !cb.checked;
                tr.classList.toggle('selected', cb.checked);
            }
        });
        updateSelectedCount();
    }
    
    /**
     * تحديد حسب الطبقة المحددة في AE
     * يُحدّث البيانات أولاً ثم يحدد الـ markers
     */
    function selectByLayer() {
        var mySeq = ++_loadSeq;
        // تحديث البيانات أولاً للحصول على حالة التحديد الحالية في AE
        TEXTORO.HostBridge.run('collectTextoroMarkers', {}, function(res) {
            if (mySeq !== _loadSeq) return;
            if (!res || !res.success || !res.data) {
                var errorMsg = (res && res.error) ? res.error : 'Failed to get markers';
                TEXTORO.UI.StatusBar.error(errorMsg);
                return;
            }
            
            // تحديث البيانات
            data = res.data.markers || [];
            if (res.data.compId !== undefined && Number(res.data.compId) > 0) _compMeta.compId = Number(res.data.compId);
            if (typeof res.data.selectedLayerCount === 'number') _compMeta.selectedLayerCount = res.data.selectedLayerCount;
            
            // إعادة رسم الجدول
            render();
            
            // الآن نحدد الـ markers التي تنتمي للطبقات المحددة
            if (!elements.tbody) return;
            
            var selectedCount = 0;
            elements.tbody.querySelectorAll('tr').forEach(function(tr) {
                var cb = tr.querySelector('input[type="checkbox"]');
                var isAESelected = tr.classList.contains('ae-layer-selected');
                if (cb) {
                    cb.checked = isAESelected;
                    tr.classList.toggle('selected', isAESelected);
                    if (isAESelected) selectedCount++;
                }
            });
            
            updateSelectedCount();
            
            if (selectedCount > 0) {
                TEXTORO.UI.StatusBar.success('Selected ' + selectedCount + ' markers from AE layers');
            } else if (_compMeta.selectedLayerCount > 0) {
                TEXTORO.UI.StatusBar.info('No visible markers on selected layer(s) — check active filters');
            } else {
                TEXTORO.UI.StatusBar.info('No layers selected in AE');
            }
        });
    }
    
    /**
     * تعيين التحديد المحفوظ يدوياً (يستخدم بعد عمليات host)
     */
    function setSavedSelection(selection) {
        if (!selection || !selection.length) {
            savedSelection = [];
            return;
        }
        savedSelection = [];
        for (var i = 0; i < selection.length; i++) {
            savedSelection.push({
                layerIndex: parseInt(selection[i].layerIndex, 10),
                markerIndex: parseInt(selection[i].markerIndex, 10),
                type: selection[i].type || '',
                time: parseFloat(selection[i].time) || 0
            });
        }
    }
    
    /**
     * تعيين فلتر
     */
    function setFilter(type, enabled) {
        if (filters.hasOwnProperty(type)) {
            filters[type] = !!enabled;
            persistFilters();
            applyFiltersToUI();
            saveSelection();
            render();
            restoreSelection();
            if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncMarkers === 'function') {
                TEXTORO.UI.SubBar.syncMarkers();
            }
        }
    }

    function setFiltersBatch(updates) {
        if (!updates || typeof updates !== 'object') return;
        var changed = false;
        for (var type in updates) {
            if (updates.hasOwnProperty(type) && filters.hasOwnProperty(type)) {
                var nextVal = !!updates[type];
                if (filters[type] !== nextVal) {
                    filters[type] = nextVal;
                    changed = true;
                }
            }
        }
        if (!changed) return;
        persistFilters();
        applyFiltersToUI();
        saveSelection();
        render();
        restoreSelection();
        if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncMarkers === 'function') {
            TEXTORO.UI.SubBar.syncMarkers();
        }
    }
    
    /**
     * الحصول على الفلاتر
     */
    function getFilters() {
        return Object.assign({}, filters);
    }

    function getCompId() {
        return _compMeta.compId;
    }

    function getMeta() {
        return Object.assign({}, _compMeta);
    }
    
    function resetState() {
        var defF = (TEXTORO.Defaults && TEXTORO.Defaults.markersFilters) ? TEXTORO.Defaults.markersFilters : {
            IN_START: true, IN_END: true, OUT_START: true, OUT_END: true,
            BLINK_START: true, BLINK_END: true,
            M_IN_START: true, M_IN_END: true, M_OUT_START: true, M_OUT_END: true
        };
        for (var k in filters) {
            if (filters.hasOwnProperty(k)) filters[k] = (defF[k] !== false);
        }
        savedSelection = null;
        applyFiltersToUI();
        render();
        if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncMarkers === 'function') {
            TEXTORO.UI.SubBar.syncMarkers();
        }
    }

    // Public API
    return {
        init: init,
        load: load,
        refresh: refresh,
        render: render,
        resetState: resetState,
        getSelected: getSelected,
        getCompId: getCompId,
        getMeta: getMeta,
        isRippleEnabled: isRippleEnabled,
        setRippleEnabled: setRippleEnabled,
        selectAll: selectAll,
        selectNone: selectNone,
        selectInvert: selectInvert,
        selectByLayer: selectByLayer,
        setSavedSelection: setSavedSelection,
        setFilter: setFilter,
        setFiltersBatch: setFiltersBatch,
        getFilters: getFilters
    };
})();

// Aliases للتوافق مع الكود القديم
var markersData = [];

function initMarkersPanel() {
    TEXTORO.Panels.Markers.init();
}

function refreshMarkersTable(keepSelection) {
    TEXTORO.Panels.Markers.refresh(keepSelection);
}

function updateMarkersSelectedCount() {
    // يتم تلقائياً
}

function getSelectedMarkersData() {
    return TEXTORO.Panels.Markers.getSelected();
}

function selectMarkersByLayer() {
    TEXTORO.Panels.Markers.selectByLayer();
}

function invertMarkersSelection() {
    TEXTORO.Panels.Markers.selectInvert();
}

function clearMarkersSelection() {
    TEXTORO.Panels.Markers.selectNone();
}

function initTimeInputs() {
    // يتم في init
}
