/**
 * TEXTORO - Exact Integer-Frame Time Utilities Module
 * نظام الوقت الدقيق المعتمد على Integer Frame Index و comp.frameDuration
 * @version 4.0.0
 */

TEXTORO.Time = (function() {
    'use strict';

    var STANDARD_RATIONALS = [
        { num: 24000, den: 1001 },
        { num: 30000, den: 1001 },
        { num: 60000, den: 1001 },
        { num: 120000, den: 1001 },
        { num: 12, den: 1 },
        { num: 15, den: 1 },
        { num: 24, den: 1 },
        { num: 25, den: 1 },
        { num: 30, den: 1 },
        { num: 48, den: 1 },
        { num: 50, den: 1 },
        { num: 60, den: 1 },
        { num: 120, den: 1 }
    ];

    /** المرجع الفيزيائي للـ Composition: frameDuration (بالثواني) */
    var frameDuration = 1 / 25;
    var fps = 25;
    var rational = { num: 25, den: 1 }; // null للمعدلات غير القياسية (لا نفرض تقريباً كسرياً مصطنعاً)
    var _trackedInputs = [];

    function _matchStandardRational(exactFps) {
        for (var i = 0; i < STANDARD_RATIONALS.length; i++) {
            var r = STANDARD_RATIONALS[i];
            var rf = r.num / r.den;
            if (Math.abs(exactFps - rf) / rf < 1e-4) {
                return { num: r.num, den: r.den };
            }
        }
        return null;
    }

    function _formatFpsLabel() {
        if (rational && rational.den === 1) return String(rational.num);
        return (Math.round(fps * 1000) / 1000).toString();
    }

    function _updateTrackedTitles() {
        var label = _formatFpsLabel();
        for (var i = 0; i < _trackedInputs.length; i++) {
            var inp = _trackedInputs[i];
            if (!inp || !inp.isConnected) continue;
            var hasDataTip = inp.hasAttribute('data-tip');
            var attrName = hasDataTip ? 'data-tip' : 'title';
            var t = inp.getAttribute(attrName) || '';
            if (/\[[\d.]+fps\]/.test(t)) {
                inp.setAttribute(attrName, t.replace(/\[[\d.]+fps\]/, '[' + label + 'fps]'));
            } else if (t) {
                inp.setAttribute(attrName, t + ' [' + label + 'fps]');
            }
        }
    }

    /**
     * تعيين توقيت الكومبوزيشن بدقة كاملة من comp.frameDuration و fps
     * @param {Object} info - { frameDuration, fps }
     */
    var _lastRawFd = NaN;
    var _lastRawFps = NaN;

    function setCompTiming(info) {
        info = info || {};
        var fd = Number(info.frameDuration);
        var rawFps = Number(info.fps);
        var hasFd = isFinite(fd) && fd > 0;
        var hasFps = isFinite(rawFps) && rawFps > 0;
        if (hasFd && isFinite(_lastRawFd) && Math.abs(fd - _lastRawFd) < 1e-12) {
            return;
        }
        if (!hasFd && hasFps && isFinite(_lastRawFps) && Math.abs(rawFps - _lastRawFps) < 1e-12) {
            return;
        }
        _lastRawFd = hasFd ? fd : NaN;
        _lastRawFps = hasFps ? rawFps : NaN;

        if (hasFd) {
            frameDuration = fd;
            fps = 1 / fd;
        } else if (hasFps) {
            fps = rawFps;
            frameDuration = 1 / rawFps;
        } else {
            fps = 25;
            frameDuration = 1 / 25;
        }
        rational = _matchStandardRational(fps);
        if (rational) {
            frameDuration = rational.den / rational.num;
            fps = rational.num / rational.den;
        }
        if (typeof window !== 'undefined') window.currentCompFPS = fps;
        _updateTrackedTitles();
        TEXTORO.log('Comp timing set: fps=' + _formatFpsLabel() + ', fd=' + frameDuration.toFixed(9));
    }

    /**
     * تعيين FPS (يحافظ على التوافق مع الاستدعاءات القديمة دون Math.round)
     * @param {number} newFPS
     */
    function setFPS(newFPS) {
        var parsed = Number(newFPS);
        if (isFinite(parsed) && parsed > 0) {
            setCompTiming({ fps: parsed });
        } else {
            setCompTiming({ fps: 25 });
        }
    }

    function getFPS() {
        return fps;
    }

    function getFrameDuration() {
        return frameDuration;
    }

    function getRationalFPS() {
        return rational ? { num: rational.num, den: rational.den } : null;
    }

    /**
     * تحويل الثواني إلى Integer Frame Index (يدعم القيم السالبة وحدود نصف الفريم بدقة)
     * @param {number} sec
     * @returns {number}
     */
    function secondsToFrame(sec) {
        var s = Number(sec);
        if (!isFinite(s)) return 0;
        var exact = rational ? ((s * rational.num) / rational.den) : (s / frameDuration);
        // معالجة متماثلة لحدود نصف الفريم (±0.5) دون انحياز
        return exact >= 0 ? Math.floor(exact + 0.5 + 1e-12) : Math.ceil(exact - 0.5 - 1e-12);
    }

    /**
     * تحويل Integer Frame Index إلى ثوانٍ دقيقة
     * @param {number} frameIndex
     * @returns {number}
     */
    function frameToSeconds(frameIndex) {
        var k = Math.round(Number(frameIndex) || 0);
        return rational ? ((k * rational.den) / rational.num) : (k * frameDuration);
    }

    function snapToFrame(sec) {
        return frameToSeconds(secondsToFrame(sec));
    }

    /**
     * تحريك زمن بالثواني بمقدار deltaFrames فريم صحيح بلا أي Drift تراكمي
     */
    function addFrames(seconds, deltaFrames) {
        var k = secondsToFrame(seconds);
        return frameToSeconds(k + (Math.round(deltaFrames) || 0));
    }

    function getTimecodeBase() {
        var b = rational ? Math.round(rational.num / rational.den) : Math.round(fps);
        return b < 1 ? 25 : b;
    }

    function _getDropFrameCount() {
        if (!rational || rational.den !== 1001) return 0;
        if (rational.num === 30000) return 2;
        if (rational.num === 60000) return 4;
        return 0;
    }

    function isDropFrameSupported() {
        return _getDropFrameCount() > 0;
    }

    /**
     * تحويل من صيغة s:ff (NDF) أو MM:SS;FF / HH:MM:SS;FF (SMPTE Drop-Frame) إلى ثوانٍ دقيقة
     * ملاحظة: في معدلات NTSC (23.976/29.97/59.94)، صيغة `:` تمثل SMPTE Non-Drop-Frame (1:00 = 24/30/60 فريم = 1.001 ثانية)
     * بينما صيغة `;` تمثل SMPTE 12M Drop-Frame (لـ 29.97 و 59.94).
     * @param {string|number} timeStr
     * @returns {number}
     */
    function toSeconds(timeStr) {
        if (timeStr === null || timeStr === undefined || timeStr === '') return 0;
        if (typeof timeStr === 'number') return isFinite(timeStr) ? timeStr : 0;

        var str = String(timeStr).trim();
        var neg = false;
        if (str.charAt(0) === '-') {
            neg = true;
            str = str.slice(1);
        }
        var sign = neg ? -1 : 1;
        var isDropSyntax = str.indexOf(';') !== -1;
        var parts = str.split(/[:;]/);
        var nomBase = getTimecodeBase();

        if (parts.length === 1) {
            var n = parseFloat(parts[0]);
            return isFinite(n) ? sign * n : 0;
        }

        var h = 0, m = 0, s = 0, f = 0;
        if (parts.length === 2) {
            s = parseInt(parts[0], 10) || 0;
            f = parseInt(parts[1], 10) || 0;
        } else if (parts.length === 3) {
            m = parseInt(parts[0], 10) || 0;
            s = parseInt(parts[1], 10) || 0;
            f = parseInt(parts[2], 10) || 0;
        } else if (parts.length === 4) {
            h = parseInt(parts[0], 10) || 0;
            m = parseInt(parts[1], 10) || 0;
            s = parseInt(parts[2], 10) || 0;
            f = parseInt(parts[3], 10) || 0;
        } else {
            return 0;
        }

        var df = isDropSyntax ? _getDropFrameCount() : 0;
        if (df > 0) {
            // SMPTE 12M Drop-Frame: خصم df فريم لكل دقيقة باستثناء مضاعفات 10 دقائق
            // وحماية الإدخال غير القانوني (مثل 00:01:00;00) من القفز للخلف بتصحيح f < df -> f = df
            var totalMin = (h * 60) + m + Math.floor(s / 60);
            var remSec = s % 60;
            if (remSec === 0 && (totalMin % 10) !== 0 && f >= 0 && f < df) {
                f = df;
            }
            var dropped = df * (totalMin - Math.floor(totalMin / 10));
            var totalKdf = (((totalMin * 60) + remSec) * nomBase) + f - dropped;
            return sign * frameToSeconds(totalKdf);
        }

        var totalK = (((h * 3600) + (m * 60) + s) * nomBase) + f;
        return sign * frameToSeconds(totalK);
    }

    /**
     * تحويل من ثوانٍ إلى صيغة s:ff (SMPTE Non-Drop-Frame مبنية على Integer Frame Index)
     * @param {number} seconds
     * @returns {string}
     */
    function fromSeconds(seconds) {
        var k = secondsToFrame(seconds || 0);
        var neg = k < 0;
        var absK = Math.abs(k);
        var nomBase = getTimecodeBase();

        var s = Math.floor(absK / nomBase);
        var f = absK % nomBase;
        return (neg ? '-' : '') + s + ':' + (f < 10 ? '0' : '') + f;
    }

    /**
     * تنسيق SMPTE NDF الكامل (HH:MM:SS:FF) مطابقاً لدالة After Effects timeToCurrentFormat(..., false)
     */
    function formatTimecodeNDF(seconds) {
        var k = secondsToFrame(seconds || 0);
        var neg = k < 0;
        var absK = Math.abs(k);
        var nomBase = getTimecodeBase();
        var f = absK % nomBase;
        var totalS = Math.floor(absK / nomBase);
        var s = totalS % 60;
        var m = Math.floor(totalS / 60) % 60;
        var h = Math.floor(totalS / 3600);
        function p2(v) { return v < 10 ? '0' + v : String(v); }
        return (neg ? '-' : '') + h + ':' + p2(m) + ':' + p2(s) + ':' + p2(f);
    }

    /**
     * تنسيق SMPTE 12M Drop-Frame (H:MM:SS;FF) لمعدلات 29.97 و 59.94 مطابقاً لـ timeToCurrentFormat(..., true)
     */
    function fromSecondsDropFrame(seconds) {
        var df = _getDropFrameCount();
        if (df === 0) return formatTimecodeNDF(seconds);
        var k = secondsToFrame(seconds || 0);
        var neg = k < 0;
        var absK = Math.abs(k);
        var tb = getTimecodeBase();
        var framesPerMin = tb * 60 - df;
        var framesPer10Min = tb * 600 - (9 * df);
        var d = Math.floor(absK / framesPer10Min);
        var rem = absK % framesPer10Min;
        var extra = (rem >= df) ? df * Math.floor((rem - df) / framesPerMin) : 0;
        var adjK = absK + (9 * df * d) + extra;
        var f = adjK % tb;
        var totalS = Math.floor(adjK / tb);
        var s = totalS % 60;
        var m = Math.floor(totalS / 60) % 60;
        var h = Math.floor(totalS / 3600);
        function p2(v) { return v < 10 ? '0' + v : String(v); }
        return (neg ? '-' : '') + h + ':' + p2(m) + ':' + p2(s) + ';' + p2(f);
    }

    function addFrame(timeStr, count) {
        var delta = (count === undefined || count === null) ? 1 : Math.round(count);
        var k = secondsToFrame(toSeconds(timeStr));
        var nextSec = frameToSeconds(k + delta);
        if (String(timeStr || '').indexOf(';') !== -1 && isDropFrameSupported()) {
            return fromSecondsDropFrame(nextSec);
        }
        return fromSeconds(nextSec);
    }

    function addSecond(timeStr, count) {
        var delta = (count === undefined || count === null) ? 1 : Number(count);
        if (!isFinite(delta)) delta = 1;
        var k = secondsToFrame(toSeconds(timeStr));
        var nomBase = getTimecodeBase();
        // التقدم بعدد صحيح من ثواني Timecode (delta * nomBase فريم) يمنع الانحراف التراكمي عند 29.97/23.976/59.94
        var nextSec = frameToSeconds(k + Math.round(delta * nomBase));
        if (String(timeStr || '').indexOf(';') !== -1 && isDropFrameSupported()) {
            return fromSecondsDropFrame(nextSec);
        }
        return fromSeconds(nextSec);
    }

    function normalize(timeStr) {
        return fromSeconds(toSeconds(timeStr));
    }

    function initInput(input) {
        if (typeof input === 'string') {
            input = document.getElementById(input);
        }
        if (!input) return;
        if (input.dataset && input.dataset.txTimeInit === '1') return;
        if (input.dataset) input.dataset.txTimeInit = '1';

        function _formatPreservingMode(rawStr, secVal) {
            var clampedSec = Math.max(0, secVal);
            if (String(rawStr || '').indexOf(';') !== -1 && isDropFrameSupported()) {
                return fromSecondsDropFrame(clampedSec);
            }
            return fromSeconds(clampedSec);
        }

        input.addEventListener('blur', function() {
            this.value = _formatPreservingMode(this.value, toSeconds(this.value));
        });

        input.addEventListener('keydown', function(e) {
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                var kUp = Math.max(0, secondsToFrame(toSeconds(this.value)) + 1);
                this.value = _formatPreservingMode(this.value, frameToSeconds(kUp));
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                var kDn = Math.max(0, secondsToFrame(toSeconds(this.value)) - 1);
                this.value = _formatPreservingMode(this.value, frameToSeconds(kDn));
            } else if (e.key === 'Enter') {
                e.preventDefault();
                this.value = _formatPreservingMode(this.value, toSeconds(this.value));
                this.blur();
            }
        });

        var hasTip = input.hasAttribute('data-tip');
        var attrN = hasTip ? 'data-tip' : 'title';
        var title = input.getAttribute(attrN) || '';
        if (title.indexOf('fps') === -1) {
            input.setAttribute(attrN, title + ' [' + _formatFpsLabel() + 'fps]');
        }
        if (_trackedInputs.indexOf(input) === -1) {
            _trackedInputs.push(input);
        }
    }

    function getInputSeconds(inputId, defaultVal) {
        var def = (typeof defaultVal === 'number') ? defaultVal : 0;
        var input = typeof inputId === 'string' ? document.getElementById(inputId) : inputId;
        if (!input) return def;

        var value = input.value;
        if (value === '' || value === undefined || value === null) return def;

        if (String(value).indexOf(':') !== -1 || String(value).indexOf(';') !== -1) {
            return toSeconds(value);
        }

        var decVal = parseFloat(value);
        if (isNaN(decVal) || !isFinite(decVal)) return def;
        return decVal;
    }

    function setInputSeconds(inputId, seconds) {
        var input = document.getElementById(inputId);
        if (input) {
            input.value = fromSeconds(seconds);
        }
    }

    /**
     * أصغر فجوة زمنية مسموحة بين أي علامتي Marker = فريم واحد دقيق بالضبط (comp.frameDuration)
     * @returns {number}
     */
    function getMinMarkerGap() {
        return frameDuration;
    }

    /**
     * ضمان عدم تموقع أي علامتين على نفس الفريم (بناءً على Integer Frame Index بلا Centisecond Rounding)
     * @param {Array} items - [{ id, label, value, active }]
     * @param {Object} [opts] - { minGap, externalTimes }
     * @returns {Object}
     */
    function enforceMarkerGap(items, opts) {
        opts = opts || {};
        var minGapFrames = 1;
        if (typeof opts.minGap === 'number' && opts.minGap > 0) {
            minGapFrames = Math.max(1, Math.ceil((opts.minGap / frameDuration) - 1e-9));
        }
        var minGap = frameToSeconds(minGapFrames);
        var externalFrames = [];
        if (Array.isArray(opts.externalTimes)) {
            for (var ei = 0; ei < opts.externalTimes.length; ei++) {
                var et = Number(opts.externalTimes[ei]);
                if (isFinite(et)) externalFrames.push(secondsToFrame(et));
            }
        }

        var adjustments = [];
        var prevFrame = null;

        function bumpAgainstExternalFrame(k) {
            var curK = k;
            for (var guard = 0; guard < 120; guard++) {
                var hit = false;
                for (var j = 0; j < externalFrames.length; j++) {
                    if (Math.abs(curK - externalFrames[j]) < minGapFrames) {
                        curK = Math.max(curK + minGapFrames, externalFrames[j] + minGapFrames);
                        hit = true;
                        break;
                    }
                }
                if (!hit) break;
            }
            return curK;
        }

        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (!it || it.active === false) continue;
            var rawVal = Number(it.value);
            if (!isFinite(rawVal)) rawVal = 0;
            var origK = secondsToFrame(rawVal);
            var curK = origK;

            if (prevFrame !== null && curK < prevFrame + minGapFrames) {
                curK = prevFrame + minGapFrames;
            }
            curK = bumpAgainstExternalFrame(curK);
            if (prevFrame !== null && curK < prevFrame + minGapFrames) {
                curK = prevFrame + minGapFrames;
            }

            var snappedSec = frameToSeconds(curK);
            if (curK !== origK) {
                it.value = snappedSec;
                adjustments.push({ id: it.id, label: it.label || it.id, from: rawVal, to: snappedSec, fromFrame: origK, toFrame: curK });
                if (typeof document !== 'undefined' && it.id) {
                    var domEl = document.getElementById(it.id);
                    if (domEl) domEl.value = String(Number(snappedSec.toFixed(4)));
                }
            }
            prevFrame = curK;
        }

        var msg = '';
        if (adjustments.length > 0) {
            var names = adjustments.map(function(a) { return a.label + ' (' + (Math.round(a.to * 1000) / 1000) + 's)'; }).join(', ');
            msg = 'Markers cannot share the same frame — adjusted ' + names;
        }
        return { adjusted: adjustments.length > 0, adjustments: adjustments, message: msg, minGap: minGap };
    }

    return {
        setCompTiming: setCompTiming,
        setFPS: setFPS,
        getFPS: getFPS,
        getFrameDuration: getFrameDuration,
        getRationalFPS: getRationalFPS,
        getTimecodeBase: getTimecodeBase,
        isDropFrameSupported: isDropFrameSupported,
        secondsToFrame: secondsToFrame,
        frameToSeconds: frameToSeconds,
        snapToFrame: snapToFrame,
        addFrames: addFrames,
        getMinMarkerGap: getMinMarkerGap,
        enforceMarkerGap: enforceMarkerGap,
        toSeconds: toSeconds,
        fromSeconds: fromSeconds,
        formatTimecodeNDF: formatTimecodeNDF,
        fromSecondsDropFrame: fromSecondsDropFrame,
        addFrame: addFrame,
        addSecond: addSecond,
        normalize: normalize,
        initInput: initInput,
        getInputSeconds: getInputSeconds,
        setInputSeconds: setInputSeconds,
        format: fromSeconds,
        parse: toSeconds
    };
})();

var currentCompFPS = 25;

function timeToSeconds(str) { return TEXTORO.Time.toSeconds(str); }
function secondsToTime(sec) { return TEXTORO.Time.fromSeconds(sec); }
function normalizeTimeInput(val) { return TEXTORO.Time.normalize(val); }
function adjustTimeValue(val, delta) { return TEXTORO.Time.addFrame(val, delta); }
function adjustTimeValueSeconds(val, delta) { return TEXTORO.Time.addSecond(val, delta); }
function getTimeInputSeconds(id) { return TEXTORO.Time.getInputSeconds(id); }

function updateTimeInputSteps() {
    TEXTORO.HostBridge.run('getCompInfo', null, function(res) {
        if (res.success && res.data) {
            if (TEXTORO.Time.setCompTiming) {
                TEXTORO.Time.setCompTiming({ frameDuration: res.data.frameDuration, fps: res.data.fps });
            } else {
                TEXTORO.Time.setFPS(res.data.fps || 25);
            }
            currentCompFPS = TEXTORO.Time.getFPS();
        }
    });
}
