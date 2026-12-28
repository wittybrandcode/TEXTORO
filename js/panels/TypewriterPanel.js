/**
 * TEXTORO - Typewriter Panel Module
 * Typewriter Panel Controller with Live 2-Way Property Binding
 * @version 3.4.0
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Typewriter = (function() {
    'use strict';

    var _updateTimer = null;
    var _textDebounce = null;
    var _syncSeq = 0;
    var _writeSeq = 0;
    var _isUpdatingFromHost = false;
    var _layerSnapshot = null;
    var _pendingSnapshot = null;
    var _targetCompId = null;
    var _targetLayerIndex = null;
    var _targetLayerName = null;
    var _multiTextCount = 0;
    var _forceColorApply = false;
    var _forceDirectionApply = false;
    var _forceFontSizeApply = false;
    var _txtInputFromSync = false;
    var _manualDirectionLock = false;

    function cancelPendingUpdates() {
        if (_updateTimer) {
            clearTimeout(_updateTimer);
            _updateTimer = null;
        }
        if (_textDebounce) {
            clearTimeout(_textDebounce);
            _textDebounce = null;
        }
    }

    var ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/;
    var DEFAULT_LTR_TEXT = 'Unleash the Text';
    var DEFAULT_RTL_TEXT = '\u0623\u0637\u0644\u0642 \u0627\u0644\u0646\u0635 \u0623\u0637\u0644\u0642 \u0627\u0644\u062B\u0648\u0631';

    function buildPayload(values) {
        return {
            twReverse: values.reverse,
            reverse: values.reverse,
            twWordByWord: values.wordMode,
            wordMode: values.wordMode,
            boxRTL: values.direction === 'rtl',
            direction: values.direction,
            showCursor: values.showCursor,
            cursorBefore: values.cursorBefore,
            cursorType: values.cursorType,
            customCursor: values.customCursor,
            cursorColor: values.cursorColor,
            cursorSpacing: values.cursorSpacing,
            blinkSpeed: values.blinkSpeed,
            blinkInHold: values.blinkInHold,
            randomSpeed: values.randomSpeed,
            fontSize: values.fontSize,
            typeBlur: values.typeBlur,
            blurOut: values.blurOut,
            easingType: values.easingType,
            easingStrength: values.easingStrength,
            applyTextColor: values.applyTextColor,
            textColor: values.applyTextColor ? values.textColor : undefined,
            customText: values.customText,
            inStart: values.inStart,
            inEnd: values.inEnd,
            outStart: values.outStart,
            outEnd: values.outEnd,
            noOut: values.noOut,
            blinkStart: values.blinkStart,
            blinkEnd: values.blinkEnd
        };
    }

    function formatHostError(res, fallback) {
        var msg = (res && res.error) || fallback || 'Unknown error';
        if (res && res.bootstrapError) msg += ' | bootstrap=' + res.bootstrapError;
        if (res && res.rawResult) msg += ' | raw=' + String(res.rawResult);
        return msg;
    }
    
    function syncBlinkInHoldUI() {
        var chk = document.getElementById('chkBlinkInHold');
        var btnHold = document.getElementById('subTypeBlinkInHold');
        var chkCur = document.getElementById('chkCursor');
        var blurEl = document.getElementById('rangeTypeBlur');
        var isBlurOn = blurEl ? ((parseFloat(blurEl.value) || 0) > 0) : false;
        var curDisabled = isBlurOn || (chkCur ? !chkCur.checked : false);
        if (chk) chk.disabled = curDisabled;
        if (btnHold) {
            btnHold.classList.toggle('active', !!(chk && chk.checked));
            if (curDisabled) {
                btnHold.setAttribute('disabled', 'true');
                btnHold.style.opacity = '0.35';
                btnHold.style.pointerEvents = 'none';
            } else {
                btnHold.removeAttribute('disabled');
                btnHold.style.opacity = '';
                btnHold.style.pointerEvents = '';
            }
        }
    }

    /**
     * Initialize Typewriter Panel
     */
    function init() {
        bindEvents();
        syncBlinkInHoldUI();
        TEXTORO.log('TypewriterPanel initialized');
    }
    
    /**
     * Bind UI Events & Live Edit Listeners
     */
    function bindEvents() {
        // Direction buttons
        var btnLTR = document.getElementById('btnLTR');
        var btnRTL = document.getElementById('btnRTL');
        
        if (btnLTR) {
            btnLTR.addEventListener('click', function() {
                _manualDirectionLock = true;
                setDirection('ltr');
                if (!_isUpdatingFromHost) {
                    _forceDirectionApply = true;
                    debouncedUpdate(50);
                    if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncTypewriter) {
                        TEXTORO.UI.SubBar.syncTypewriter();
                    }
                }
            });
        }
        if (btnRTL) {
            btnRTL.addEventListener('click', function() {
                _manualDirectionLock = true;
                setDirection('rtl');
                if (!_isUpdatingFromHost) {
                    _forceDirectionApply = true;
                    debouncedUpdate(50);
                    if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncTypewriter) {
                        TEXTORO.UI.SubBar.syncTypewriter();
                    }
                }
            });
        }
        
        // Cursor type change - show/hide custom cursor input & live sync
        var cursorType = document.getElementById('selCursorType');
        var customInput = document.getElementById('txtCustomCursor');
        
        if (cursorType) {
            cursorType.addEventListener('change', function() {
                if (customInput) {
                    customInput.style.display = this.value === 'custom' ? 'inline-block' : 'none';
                    if (this.value === 'custom') {
                        customInput.focus();
                    }
                }
                if (!_isUpdatingFromHost) debouncedUpdate(50);
            });
        }
        
        // Random speed slider value display
        var rangeRandom = document.getElementById('rangeRandom');
        var valRandom = document.getElementById('valRandom');
        if (rangeRandom && valRandom) {
            rangeRandom.addEventListener('input', function() {
                valRandom.textContent = this.value + '%';
            });
        }

        // Type blur slider value display & subbar sync & cursor mutual exclusivity
        var rangeTypeBlur = document.getElementById('rangeTypeBlur');
        var valTypeBlur = document.getElementById('valTypeBlur');
        var subTypeBlur = document.getElementById('subTypeBlur');
        if (rangeTypeBlur && valTypeBlur) {
            rangeTypeBlur.addEventListener('input', function() {
                var curB = parseFloat(this.value) || 0;
                valTypeBlur.textContent = curB + 'px';
                if (subTypeBlur) {
                    subTypeBlur.classList.toggle('active', curB > 0);
                }
                var chkCur = document.getElementById('chkCursor');
                var subCur = document.getElementById('subTypeCursor');
                var subCurBefore = document.getElementById('subTypeCursorBefore');
                if (curB > 0) {
                    if (chkCur && chkCur.checked) {
                        chkCur.checked = false;
                    }
                    if (chkCur) {
                        chkCur.disabled = true;
                        var chip = chkCur.closest('.studio-toggle-chip');
                        if (chip) chip.classList.add('disabled-by-blur');
                    }
                    if (subCur) {
                        subCur.classList.remove('active');
                        subCur.setAttribute('disabled', 'true');
                        subCur.style.opacity = '0.35';
                        subCur.style.pointerEvents = 'none';
                    }
                    if (subCurBefore) {
                        subCurBefore.setAttribute('disabled', 'true');
                        subCurBefore.style.opacity = '0.35';
                        subCurBefore.style.pointerEvents = 'none';
                    }
                } else {
                    if (chkCur) {
                        chkCur.disabled = false;
                        var chip = chkCur.closest('.studio-toggle-chip');
                        if (chip) chip.classList.remove('disabled-by-blur');
                    }
                    if (subCur) {
                        subCur.removeAttribute('disabled');
                        subCur.style.opacity = '';
                        subCur.style.pointerEvents = '';
                    }
                    if (subCurBefore) {
                        subCurBefore.removeAttribute('disabled');
                        subCurBefore.style.opacity = '';
                        subCurBefore.style.pointerEvents = '';
                    }
                }
                syncBlinkInHoldUI();
            });
        }

        // Mutual exclusivity: Checking cursor resets Type Blur to 0
        var chkCursorEl = document.getElementById('chkCursor');
        if (chkCursorEl) {
            chkCursorEl.addEventListener('change', function() {
                if (this.checked && rangeTypeBlur) {
                    rangeTypeBlur.value = 0;
                    if (valTypeBlur) valTypeBlur.textContent = '0px';
                    if (subTypeBlur) subTypeBlur.classList.remove('active');
                }
                syncBlinkInHoldUI();
            });
        }

        var chkBlinkHoldEl = document.getElementById('chkBlinkInHold');
        if (chkBlinkHoldEl) {
            chkBlinkHoldEl.addEventListener('change', function() {
                syncBlinkInHoldUI();
            });
        }
        
        // Get text from layer button
        var btnGetText = document.getElementById('btnGetText');
        if (btnGetText) {
            btnGetText.addEventListener('click', getTextFromLayer);
        }
        
        // Update text in layer button
        var btnUpdateText = document.getElementById('btnUpdateText');
        if (btnUpdateText) {
            btnUpdateText.addEventListener('click', updateTextInLayer);
        }

        // Live typing text update & Arabic auto-direction with gentle debounce
        var txtInput = document.getElementById('txtInput');
        if (txtInput) {
            txtInput.addEventListener('input', function() {
                if (_isUpdatingFromHost) return;
                _txtInputFromSync = false;

                var rawVal = txtInput.value || '';
                if (!rawVal.trim()) _manualDirectionLock = false;
                if (!_manualDirectionLock) {
                    var arabicHits = (rawVal.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/g) || []).length;
                    var latinHits = (rawVal.match(/[A-Za-z\u00C0-\u024F\u0370-\u04FF]/g) || []).length;
                    if (arabicHits > 0 && arabicHits >= latinHits) {
                        txtInput.dir = 'rtl';
                        if (getDirection() !== 'rtl') {
                            setDirection('rtl');
                        }
                    } else if (latinHits > arabicHits) {
                        txtInput.dir = 'ltr';
                        if (!_layerSnapshot && getDirection() !== 'ltr') {
                            setDirection('ltr');
                        }
                    }
                }

                if (_textDebounce) clearTimeout(_textDebounce);
                _textDebounce = setTimeout(function() {
                    _textDebounce = null;
                    if (!_layerSnapshot) return;
                    var val = txtInput.value.trim();
                    if (val.length > 0) {
                        debouncedUpdate(100);
                    }
                }, 500);
            });
        }

        // Live input listeners for all numeric, select & checkbox controls
        var numFontSizeEl = document.getElementById('numFontSize');
        if (numFontSizeEl) {
            var onFontSizeEdit = function() {
                if (_isUpdatingFromHost) return;
                _forceFontSizeApply = true;
                debouncedUpdate(120);
            };
            numFontSizeEl.addEventListener('change', onFontSizeEdit);
            numFontSizeEl.addEventListener('input', onFontSizeEdit);
        }

        var liveControlIds = [
            'numInStart', 'numInEnd', 'numOutStart', 'numOutEnd', 'chkNoOut',
            'chkCursor', 'chkCursorBefore', 'chkBlinkInHold', 'selCursorType', 'txtCustomCursor',
            'numCursorSpacing', 'numBlinkSpeed', 'numBlinkStart', 'numBlinkEnd',
            'chkReverse', 'chkWordMode', 'rangeRandom', 'rangeTypeBlur', 'chkBlurOut',
            'chkTextColor', 'selEasingType', 'numEasingStrength'
        ];

        var timingFieldIds = ['numInStart', 'numInEnd', 'numOutStart', 'numOutEnd', 'numBlinkStart', 'numBlinkEnd'];
        liveControlIds.forEach(function(id) {
            var el = document.getElementById(id);
            if (!el) return;
            var isTimingField = timingFieldIds.indexOf(id) !== -1;

            if (!isTimingField) {
                el.addEventListener('input', function() {
                    if (_isUpdatingFromHost) return;
                    debouncedUpdate(150);
                    if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncTypewriter) {
                        TEXTORO.UI.SubBar.syncTypewriter();
                    }
                });
            }

            el.addEventListener('change', function() {
                if (_isUpdatingFromHost) return;
                if (id === 'chkTextColor') {
                    _forceColorApply = true;
                }
                if (['numInStart', 'numInEnd', 'numOutStart', 'numOutEnd', 'chkNoOut', 'chkCursor', 'numBlinkStart', 'numBlinkEnd', 'rangeTypeBlur'].indexOf(id) !== -1) {
                    enforceTimingGap(true);
                }
                debouncedUpdate(50);
                if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncTypewriter) {
                    TEXTORO.UI.SubBar.syncTypewriter();
                }
            });
        });

        // Color controls
        ['colorCursor', 'colorText'].forEach(function(id) {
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
                if (id === 'colorText') {
                    var chkTC = document.getElementById('chkTextColor');
                    if (chkTC) chkTC.checked = true;
                    if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncTypewriter === 'function') {
                        TEXTORO.UI.SubBar.syncTypewriter();
                    }
                }
                debouncedUpdate(150);
            });

            el.addEventListener('change', function() {
                updateHexDisplay();
                if (_isUpdatingFromHost) return;
                if (id === 'colorText') {
                    var chkTC = document.getElementById('chkTextColor');
                    if (chkTC) chkTC.checked = true;
                    if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncTypewriter === 'function') {
                        TEXTORO.UI.SubBar.syncTypewriter();
                    }
                    _forceColorApply = true;
                }
                debouncedUpdate(50);
            });
        });
    }
    
    /**
     * Set Direction
     */
    function setDirection(dir) {
        var btnLTR = document.getElementById('btnLTR');
        var btnRTL = document.getElementById('btnRTL');
        
        if (btnLTR) btnLTR.classList.toggle('active', dir === 'ltr');
        if (btnRTL) btnRTL.classList.toggle('active', dir === 'rtl');
        
        // Under real AE ParagraphDirection.DIRECTION_RIGHT_TO_LEFT, cursorBefore=false places the cursor
        // at logical end = visual left (typing front). Do not force cursorBefore=true on RTL switch.

        var txtInput = document.getElementById('txtInput');
        if (txtInput) {
            txtInput.dir = (dir === 'rtl') ? 'rtl' : 'ltr';
            txtInput.placeholder = (dir === 'rtl') ? '\u0627\u0643\u062A\u0628 \u0627\u0644\u0646\u0635 \u0647\u0646\u0627...' : 'Type text here...';
            if (!_isUpdatingFromHost && !_layerSnapshot) {
                var curTrim = (txtInput.value || '').trim();
                var isOppositeDefault = (dir === 'rtl' && curTrim === DEFAULT_LTR_TEXT) ||
                                        (dir === 'ltr' && curTrim === DEFAULT_RTL_TEXT);
                if (_txtInputFromSync || isOppositeDefault) {
                    txtInput.value = '';
                    _txtInputFromSync = false;
                }
            }
        }
        
        TEXTORO.log('Direction set to: ' + dir);
    }
    
    /**
     * Get Direction
     */
    function getDirection() {
        var btnRTL = document.getElementById('btnRTL');
        return (btnRTL && btnRTL.classList.contains('active')) ? 'rtl' : 'ltr';
    }
    
    /**
     * Get Cursor Type
     */
    function getCursorType() {
        var sel = document.getElementById('selCursorType');
        if (!sel) return 0;
        if (sel.value === 'custom') return -1;
        return parseInt(sel.value, 10) || 0;
    }
    
    /**
     * Helper to strip cursor symbols and ZWJ from text
     */
    function stripCursorFromText(text) {
        if (!text) return '';
        var cursors = ['|', '_', '\u2588', '\u258C', '\u258E', '\u25CF', '\u25C6', '\u200D'];
        var s = String(text).trim();
        for (var i = 0; i < cursors.length; i++) {
            if (s === cursors[i]) return '';
        }
        for (var j = 0; j < cursors.length; j++) {
            var c = cursors[j];
            if (s.length > c.length && s.slice(-c.length) === c) {
                s = s.slice(0, -c.length).trim();
            }
            if (s.length > c.length && s.slice(0, c.length) === c) {
                s = s.slice(c.length).trim();
            }
        }
        return s;
    }

    /**
     * Get Layer Text
     */
    function getTextFromLayer() {
        TEXTORO.HostBridge.run('getLayerText', null, function(res) {
            if (res.success && res.data !== undefined && res.data !== null) {
                var clean = String(res.data);
                if (clean.trim().length > 0) {
                    var txtInput = document.getElementById('txtInput');
                    if (txtInput) {
                        txtInput.value = clean;
                        txtInput.dir = ARABIC_CHAR_RE.test(clean) ? 'rtl' : getDirection();
                    }
                    _txtInputFromSync = false;
                    TEXTORO.UI.StatusBar.success('Text loaded');
                } else {
                    TEXTORO.UI.StatusBar.warning('No text content on selected layer');
                }
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + formatHostError(res, 'No text layer selected'));
            }
        });
    }
    
    /**
     * Update Layer Text
     */
    function updateTextInLayer() {
        var txtEl = document.getElementById('txtInput');
        var newText = txtEl ? txtEl.value.trim() : '';
        if (!newText) {
            TEXTORO.UI.StatusBar.error('Enter text first');
            return;
        }
        
        TEXTORO.HostBridge.run('updateLayerText', { text: newText, direction: getDirection() }, function(res) {
            if (res.success) {
                TEXTORO.UI.StatusBar.success('Text updated');
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + formatHostError(res, 'Failed'));
            }
        });
    }
    
    /**
     * Get Time Value in seconds
     */
    function getTimeNum(inputId, defaultVal) {
        return TEXTORO.Time.getInputSeconds(inputId, defaultVal);
    }
    
    function enforceTimingGap(showNotice) {
        if (!TEXTORO.Time || typeof TEXTORO.Time.enforceMarkerGap !== 'function') return { adjusted: false };
        var chkNoOutEl = document.getElementById('chkNoOut');
        var noOut = chkNoOutEl ? chkNoOutEl.checked : false;
        var chkCurEl = document.getElementById('chkCursor');
        var blurEl = document.getElementById('rangeTypeBlur');
        var blurVal = blurEl ? (parseFloat(blurEl.value) || 0) : 0;
        var cursorActive = (blurVal <= 0) && (chkCurEl ? chkCurEl.checked : true);

        var _clampNonNeg = function(id, def) {
            var v = getTimeNum(id, def);
            if (v < 0) {
                v = 0;
                var elC = document.getElementById(id);
                if (elC) elC.value = '0';
            }
            return v;
        };
        var items = [
            { id: 'numBlinkStart', label: 'BLINK_START', value: _clampNonNeg('numBlinkStart', 0.2), active: cursorActive },
            { id: 'numInStart', label: 'IN_START', value: _clampNonNeg('numInStart', 0.5), active: true },
            { id: 'numInEnd', label: 'IN_END', value: _clampNonNeg('numInEnd', 2), active: true },
            { id: 'numOutStart', label: 'OUT_START', value: _clampNonNeg('numOutStart', 5), active: !noOut },
            { id: 'numOutEnd', label: 'OUT_END', value: _clampNonNeg('numOutEnd', 6), active: !noOut },
            { id: 'numBlinkEnd', label: 'BLINK_END', value: _clampNonNeg('numBlinkEnd', 8), active: cursorActive }
        ];
        var res = TEXTORO.Time.enforceMarkerGap(items);
        if (res.adjusted && showNotice && TEXTORO.UI && TEXTORO.UI.StatusBar) {
            TEXTORO.UI.StatusBar.warning(res.message);
        }
        return res;
    }

    /**
     * Collect Typewriter values from DOM
     */
    function getValues() {
        var txtInputEl = document.getElementById('txtInput');
        var chkNoOutEl = document.getElementById('chkNoOut');
        var txtCustomCursorEl = document.getElementById('txtCustomCursor');
        var colorCursorEl = document.getElementById('colorCursor');
        var colorTextEl = document.getElementById('colorText');
        
        var customText = (txtInputEl && txtInputEl.value) ? txtInputEl.value.trim() : '';
        var noOut = chkNoOutEl ? chkNoOutEl.checked : false;
        
        function getNum(id, def) {
            var el = document.getElementById(id);
            if (!el) return def;
            var val = parseFloat(el.value);
            return isNaN(val) ? def : val;
        }
        
        function getChk(id) {
            var el = document.getElementById(id);
            return el ? el.checked : false;
        }
        
        function getInt(id, def) {
            var el = document.getElementById(id);
            if (!el) return def;
            var val = parseInt(el.value, 10);
            return isNaN(val) ? def : val;
        }
        
        return {
            direction: getDirection(),
            customText: (customText.length > 0) ? customText : null,
            // Timing - 4 markers
            inStart: getTimeNum('numInStart', 0.5),
            inEnd: getTimeNum('numInEnd', 2),
            outStart: noOut ? -1 : getTimeNum('numOutStart', 5),
            outEnd: noOut ? -1 : getTimeNum('numOutEnd', 6),
            noOut: noOut,
            // Cursor options
            showCursor: getChk('chkCursor'),
            cursorBefore: getChk('chkCursorBefore'),
            cursorType: getCursorType(),
            customCursor: txtCustomCursorEl ? txtCustomCursorEl.value : '',
            cursorColor: colorCursorEl ? colorCursorEl.value : '#ffffff',
            cursorSpacing: getNum('numCursorSpacing', 0),
            blinkSpeed: getNum('numBlinkSpeed', 2),
            // Cursor Blink Timing & Hold Pause
            blinkStart: getTimeNum('numBlinkStart', 0.2),
            blinkEnd: getTimeNum('numBlinkEnd', 8),
            blinkInHold: (function() { var bhEl = document.getElementById('chkBlinkInHold'); return bhEl ? bhEl.checked : true; })(),
            // Advanced options
            reverse: getChk('chkReverse'),
            wordMode: getChk('chkWordMode'),
            randomSpeed: getNum('rangeRandom', 0),
            fontSize: getNum('numFontSize', 64),
            typeBlur: getNum('rangeTypeBlur', 0),
            blurOut: (function() { var bEl = document.getElementById('chkBlurOut'); return bEl ? bEl.checked : true; })(),
            // Easing options
            easingType: getInt('selEasingType', 1),
            easingStrength: getNum('numEasingStrength', 100),
            // Text Color
            applyTextColor: getChk('chkTextColor'),
            textColor: colorTextEl ? colorTextEl.value : '#ffffff',
            // Multi-selection stagger
            stagger: getTimeNum('numStagger', 0.5)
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
     * Update active layer typewriter properties live
     */
    function update(callback) {
        if (_updateTimer) {
            clearTimeout(_updateTimer);
            _updateTimer = null;
        }
        var values = getValues();
        var fullPayload = buildPayload(values);
        var payload;
        var savedForceColor = _forceColorApply;
        var savedForceDir = _forceDirectionApply;
        var savedForceFs = _forceFontSizeApply;
        var baseSnap = _pendingSnapshot || _layerSnapshot;

        if (!baseSnap) {
            // على الطبقات النصية العادية (بدون Typewriter)، نفرض فقط خصائص النص الصريحة (اللون و/أو الاتجاه) دون تلويث الطبقة بكنترولات Typewriter
            payload = {};
            if (_forceColorApply) {
                var chkTCNow = document.getElementById('chkTextColor');
                var wantTC = chkTCNow ? !!chkTCNow.checked : true;
                payload.applyTextColor = wantTC;
                if (wantTC) payload.textColor = colorTextValSafe();
                _forceColorApply = false;
            }
            if (_forceDirectionApply) {
                var dirNow = getDirection();
                payload.direction = dirNow;
                payload.boxRTL = (dirNow === 'rtl');
                _forceDirectionApply = false;
            }
            if (_forceFontSizeApply) {
                var fsNow = values.fontSize;
                if (fsNow > 0) payload.fontSize = fsNow;
                _forceFontSizeApply = false;
            }
            if (!Object.keys(payload).length) {
                if (typeof callback === 'function') callback({ success: true });
                return;
            }
        } else {
            payload = (TEXTORO.Utils && typeof TEXTORO.Utils.diffObjects === 'function')
                ? TEXTORO.Utils.diffObjects(fullPayload, baseSnap, [
                    ['inStart', 'inEnd', 'outStart', 'outEnd', 'noOut', 'blinkStart', 'blinkEnd'],
                    ['showCursor', 'blinkStart', 'blinkEnd'],
                    ['cursorType', 'customCursor'],
                    ['applyTextColor', 'textColor'],
                    ['direction', 'boxRTL']
                ])
                : fullPayload;

            if (_forceColorApply) {
                var chkTCExist = document.getElementById('chkTextColor');
                var wantTCExist = chkTCExist ? !!chkTCExist.checked : true;
                payload.applyTextColor = wantTCExist;
                if (wantTCExist) payload.textColor = colorTextValSafe();
                _forceColorApply = false;
            }
            if (_forceDirectionApply) {
                var dirExist = getDirection();
                payload.direction = dirExist;
                payload.boxRTL = (dirExist === 'rtl');
                _forceDirectionApply = false;
            }
            if (_forceFontSizeApply) {
                payload.fontSize = values.fontSize;
                _forceFontSizeApply = false;
            }
        }

        function colorTextValSafe() {
            var el = document.getElementById('colorText');
            return el ? el.value : '#ffffff';
        }

        if (!Object.keys(payload).length) {
            if (typeof callback === 'function') callback({ success: true });
            return;
        }

        var reqSeq = _syncSeq;
        var wSeq = ++_writeSeq;
        var hadSnapshot = !!baseSnap;
        if (hadSnapshot) _pendingSnapshot = fullPayload;
        var writeReq = { typewriter: payload };
        if (_targetCompId !== null && _targetCompId !== undefined) writeReq.expectedCompId = _targetCompId;
        var hostFn = (_multiTextCount > 1) ? 'setLayerEffectValuesMulti' : 'setLayerEffectValues';
        if (hostFn === 'setLayerEffectValues') {
            if (_targetLayerIndex !== null && _targetLayerIndex !== undefined) writeReq.expectedLayerIndex = _targetLayerIndex;
            if (_targetLayerName) writeReq.expectedLayerName = _targetLayerName;
        }
        TEXTORO.HostBridge.run(hostFn, writeReq, function(res) {
            if (wSeq === _writeSeq) _pendingSnapshot = null;
            if (res && res.success) {
                if (reqSeq === _syncSeq && wSeq === _writeSeq && hadSnapshot) {
                    _layerSnapshot = fullPayload;
                }
                TEXTORO.log('Typewriter properties updated on layer');
            } else if (res && res.staleTarget) {
                syncFromLayer();
            } else {
                // Restore force flags so failed live edit can retry cleanly on next action
                if (savedForceColor) _forceColorApply = true;
                if (savedForceDir) _forceDirectionApply = true;
                if (savedForceFs) _forceFontSizeApply = true;
                var errMsg = formatHostError(res, 'Update failed');
                TEXTORO.error('[TypewriterPanel] live update failed: ' + errMsg);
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
            var prevKey = String(_targetCompId || '') + '|' + String(_targetLayerIndex || '') + '|' + String(_targetLayerName || '');
            var nextCid = (res && res.success && res.data && Number(res.data.compId) > 0) ? Number(res.data.compId) : null;
            var nextIdx = (res && res.success && res.data && res.data.layerIndex != null) ? res.data.layerIndex : null;
            var nextName = (res && res.success && res.data && res.data.layerName) ? res.data.layerName : null;
            var nextKey = String(nextCid || '') + '|' + String(nextIdx || '') + '|' + String(nextName || '');
            if (nextKey !== prevKey) {
                _manualDirectionLock = false;
            }
            _targetCompId = nextCid;
            _multiTextCount = (res && res.success && res.data && typeof res.data.multiCount === 'number') ? res.data.multiCount : (nextName ? 1 : 0);

            if (!res || !res.success || !res.data || !res.data.typewriter) {
                _layerSnapshot = null;
                _targetLayerIndex = nextIdx;
                _targetLayerName = nextName;
                if (_txtInputFromSync) {
                    _isUpdatingFromHost = true;
                    try {
                        var staleInput = document.getElementById('txtInput');
                        if (staleInput) staleInput.value = '';
                        _txtInputFromSync = false;
                    } finally {
                        _isUpdatingFromHost = false;
                    }
                }
                if (res && res.success && res.data && res.data.layerName) {
                    _isUpdatingFromHost = true;
                    try {
                        if (res.data.textDirection === 'rtl' || res.data.textDirection === 'ltr') {
                            setDirection(res.data.textDirection);
                        }
                        var numFsPlain = document.getElementById('numFontSize');
                        if (numFsPlain && res.data.textFontSize > 0) {
                            numFsPlain.value = Math.round(res.data.textFontSize);
                        }
                        var chkTC = document.getElementById('chkTextColor');
                        if (chkTC) chkTC.checked = !!res.data.hasTextColor;
                        var colorEl = document.getElementById('colorText');
                        if (colorEl && res.data.textLayerColor) {
                            var hexC = TEXTORO.Utils.rgbToHex(res.data.textLayerColor);
                            colorEl.value = hexC.toLowerCase();
                            if (TEXTORO.UI && TEXTORO.UI.Modals && typeof TEXTORO.UI.Modals.syncColorInput === 'function') {
                                TEXTORO.UI.Modals.syncColorInput(colorEl);
                            }
                        }
                        if (TEXTORO.UI && TEXTORO.UI.SubBar && typeof TEXTORO.UI.SubBar.syncTypewriter === 'function') {
                            TEXTORO.UI.SubBar.syncTypewriter();
                        }
                    } catch(_eSyncTC) {} finally {
                        _isUpdatingFromHost = false;
                    }
                }
                if (typeof callback === 'function') callback(false, res);
                return;
            }

            var tw = res.data.typewriter;
            _targetLayerIndex = (res.data.layerIndex !== undefined && res.data.layerIndex !== null) ? res.data.layerIndex : null;
            _targetLayerName = res.data.layerName || null;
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

                if (tw.text !== undefined && tw.text !== null) {
                    var cleanTwText = String(tw.text);
                    var txtInput = document.getElementById('txtInput');
                    if (cleanTwText.trim().length > 0) {
                        if (txtInput) {
                            txtInput.value = cleanTwText;
                            _txtInputFromSync = true;
                        }
                    } else if (_txtInputFromSync && txtInput) {
                        txtInput.value = '';
                        _txtInputFromSync = false;
                    }
                }

                setDirection(tw.boxRTL ? 'rtl' : 'ltr');
                if (tw.fontSize !== undefined && tw.fontSize !== null) {
                    setNum('numFontSize', Math.round(tw.fontSize));
                }
                setChk('chkReverse', tw.twReverse);
                setChk('chkWordMode', tw.twWordByWord);

                var rangeRandom = document.getElementById('rangeRandom');
                var valRandom = document.getElementById('valRandom');
                if (rangeRandom && valRandom && tw.randomSpeed !== undefined) {
                    rangeRandom.value = tw.randomSpeed;
                    valRandom.textContent = tw.randomSpeed + '%';
                }

                var rangeTypeBlur = document.getElementById('rangeTypeBlur');
                var valTypeBlur = document.getElementById('valTypeBlur');
                var subTypeBlur = document.getElementById('subTypeBlur');
                var chkCur = document.getElementById('chkCursor');
                var subCur = document.getElementById('subTypeCursor');
                if (rangeTypeBlur && valTypeBlur && tw.typeBlur !== undefined) {
                    var curB = tw.typeBlur || 0;
                    rangeTypeBlur.value = curB;
                    valTypeBlur.textContent = curB + 'px';
                    if (subTypeBlur) {
                        subTypeBlur.classList.toggle('active', curB > 0);
                    }
                    if (curB > 0) {
                        if (chkCur) {
                            chkCur.checked = false;
                            chkCur.disabled = true;
                            var chip = chkCur.closest('.studio-toggle-chip');
                            if (chip) chip.classList.add('disabled-by-blur');
                        }
                        if (subCur) {
                            subCur.classList.remove('active');
                            subCur.setAttribute('disabled', 'true');
                            subCur.style.opacity = '0.35';
                            subCur.style.pointerEvents = 'none';
                        }
                    } else {
                        if (chkCur) {
                            chkCur.disabled = false;
                            var chip = chkCur.closest('.studio-toggle-chip');
                            if (chip) chip.classList.remove('disabled-by-blur');
                        }
                        if (subCur) {
                            subCur.removeAttribute('disabled');
                            subCur.style.opacity = '';
                            subCur.style.pointerEvents = '';
                        }
                    }
                }

                setChk('chkBlurOut', tw.blurOut !== false);

                if ((tw.typeBlur || 0) <= 0) {
                    setChk('chkCursor', tw.showCursor);
                } else {
                    setChk('chkCursor', false);
                }
                setChk('chkCursorBefore', tw.cursorBefore);

                var selCursor = document.getElementById('selCursorType');
                var txtCustom = document.getElementById('txtCustomCursor');
                if (selCursor) {
                    if (tw.cursorType === -1) {
                        selCursor.value = 'custom';
                        if (txtCustom) {
                            txtCustom.value = tw.customCursor || '';
                            txtCustom.style.display = 'inline-block';
                        }
                    } else {
                        selCursor.value = String(Math.round(tw.cursorType || 0));
                        if (txtCustom) txtCustom.style.display = 'none';
                    }
                    if (TEXTORO.UI && TEXTORO.UI.CustomSelect) {
                        TEXTORO.UI.CustomSelect.sync(selCursor);
                    }
                }

                setColor('colorCursor', tw.cursorColor);
                setNum('numCursorSpacing', tw.cursorSpacing);
                setNum('numBlinkSpeed', tw.blinkSpeed);
                setChk('chkBlinkInHold', tw.blinkInHold !== false);
                syncBlinkInHoldUI();

                setChk('chkTextColor', !!tw.applyTextColor);
                setColor('colorText', tw.textColor);

                var selEase = document.getElementById('selEasingType');
                if (selEase && tw.easingType !== undefined) {
                    selEase.value = String(Math.round(tw.easingType));
                    if (TEXTORO.UI && TEXTORO.UI.CustomSelect) {
                        TEXTORO.UI.CustomSelect.sync(selEase);
                    }
                }
                setNum('numEasingStrength', tw.easingStrength);

                if (tw.timing) {
                    var fmtT = function(v) { return (v !== undefined && v !== null && isFinite(Number(v))) ? Number(Number(v).toFixed(4)) : v; };
                    setNum('numInStart', fmtT(tw.timing.inStart));
                    setNum('numInEnd', fmtT(tw.timing.inEnd));
                    setChk('chkNoOut', tw.timing.noOut);
                    if (!tw.timing.noOut) {
                        setNum('numOutStart', fmtT(tw.timing.outStart));
                        setNum('numOutEnd', fmtT(tw.timing.outEnd));
                    }
                    setNum('numBlinkStart', fmtT(tw.timing.blinkStart));
                    setNum('numBlinkEnd', fmtT(tw.timing.blinkEnd));
                }

                if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncTypewriter) {
                    TEXTORO.UI.SubBar.syncTypewriter();
                }

                _layerSnapshot = buildPayload(getValues());
                TEXTORO.log('TypewriterPanel synced from active layer');
            } catch(e) {
                TEXTORO.error('Error syncing TypewriterPanel from layer: ' + e);
            } finally {
                _isUpdatingFromHost = false;
            }

            if (typeof callback === 'function') callback(true, res.data);
        });
    }

    /**
     * Apply Typewriter
     */
    function apply() {
        cancelPendingUpdates();
        var reqSeq = ++_syncSeq;
        enforceTimingGap(true);
        var opts = getValues();
        TEXTORO.log('applyTypewriter opts: ' + JSON.stringify(opts));
        
        TEXTORO.HostBridge.run('getMultiSelectionInfo', null, function(selRes) {
            if (reqSeq !== _syncSeq) return;
            if (!selRes || !selRes.success) {
                var errT = (selRes && selRes.error) || 'Unknown error';
                TEXTORO.error('[TypewriterPanel] getMultiSelectionInfo failed: ' + errT);
                TEXTORO.UI.StatusBar.warning('Type: ' + errT);
            }
            var count = (selRes && selRes.success && selRes.data) ? selRes.data.count : 1;
            
            var refreshTargetIdentity = function() {
                TEXTORO.HostBridge.run('getLayerEffectValues', null, function(idRes) {
                    if (reqSeq !== _syncSeq || !idRes || !idRes.success || !idRes.data) return;
                    _targetCompId = (Number(idRes.data.compId) > 0) ? Number(idRes.data.compId) : null;
                    _targetLayerIndex = (idRes.data.layerIndex != null) ? idRes.data.layerIndex : null;
                    _targetLayerName = idRes.data.layerName || null;
                    _multiTextCount = (typeof idRes.data.multiCount === 'number') ? idRes.data.multiCount : (idRes.data.layerName ? 1 : 0);
                });
            };

            if (count > 1) {
                TEXTORO.log('Multi Apply: ' + count + ' layers');
                TEXTORO.HostBridge.run('applyTypewriterMulti', opts, function(res) {
                    if (reqSeq !== _syncSeq) return;
                    if (res && res.success) {
                        _layerSnapshot = buildPayload(opts);
                        _pendingSnapshot = null;
                        refreshTargetIdentity();
                        TEXTORO.UI.StatusBar.success('Typewriter applied to ' + count + ' layers!');
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + formatHostError(res));
                    }
                });
            } else {
                TEXTORO.log('Single Apply');
                TEXTORO.HostBridge.run('applyTypewriter', opts, function(res) {
                    if (reqSeq !== _syncSeq) return;
                    if (res && res.success) {
                        _layerSnapshot = buildPayload(opts);
                        _pendingSnapshot = null;
                        if (!opts.customText) _txtInputFromSync = true;
                        refreshTargetIdentity();
                        TEXTORO.UI.StatusBar.success('Typewriter applied!');
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + formatHostError(res));
                    }
                });
            }
        });
    }
    
    /**
     * Remove Typewriter
     */
    function remove() {
        cancelPendingUpdates();
        var reqSeq = ++_syncSeq;
        TEXTORO.HostBridge.run('removeTypewriter', null, function(res) {
            if (reqSeq !== _syncSeq) return;
            if (res && res.success) {
                _layerSnapshot = null;
                _pendingSnapshot = null;
                _targetCompId = null;
                _targetLayerIndex = null;
                _targetLayerName = null;
                _multiTextCount = 0;
                if (_txtInputFromSync) {
                    var txtEl = document.getElementById('txtInput');
                    if (txtEl) txtEl.value = '';
                    _txtInputFromSync = false;
                }
                TEXTORO.UI.StatusBar.success('Typewriter removed');
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + formatHostError(res));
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
        hasLayerSnapshot: function() { return _layerSnapshot !== null; },
        hasPendingWrite: function() { return !!(_updateTimer || _textDebounce || _pendingSnapshot); },
        apply: apply,
        remove: remove,
        setDirection: setDirection,
        getDirection: getDirection,
        getCursorType: getCursorType,
        getTextFromLayer: getTextFromLayer,
        updateTextInLayer: updateTextInLayer
    };
})();
