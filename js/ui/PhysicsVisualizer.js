/**
 * TEXTORO Physics Visualizer & Interactive Simulation Component
 * مكون المعاينة الفيزيائية الحية ورسم منحنى الاستجابة اللحظية
 *
 * Version: 2.5.0
 * Architecture: High-DPI HTML5 Canvas (60fps) + Analytical ODE Engine
 */

var TEXTORO = window.TEXTORO || {};
TEXTORO.UI = TEXTORO.UI || {};

TEXTORO.UI.PhysicsVisualizer = (function() {
    'use strict';

    var canvas = null;
    var ctx = null;
    var animFrameId = null;
    var testSimActive = false;
    var testSimStartTime = 0;
    var testSimBoxEl = null;
    var _initialized = false;

    // Default Physical Parameters (including Motion Easing Strength for 1:1 AE runtime parity)
    var currentParams = {
        stiffness: 180,
        damping: 18,
        mass: 1.0,
        boost: 0,
        strength: 100,
        easingType: 6
    };

    // Curated Presets Definition
    var PRESETS = {
        'ios': { name: 'iOS Fluid', stiffness: 280, damping: 26, mass: 1.0, boost: 0 },
        'bouncy': { name: 'Bouncy Dynamic', stiffness: 190, damping: 11, mass: 0.9, boost: 0 },
        'heavy': { name: 'Heavy Slam', stiffness: 340, damping: 19, mass: 2.6, boost: 50 },
        'jelly': { name: 'Jelly Elastic', stiffness: 110, damping: 7, mass: 0.8, boost: 0 },
        'magnetic': { name: 'Magnetic Snap', stiffness: 480, damping: 34, mass: 1.1, boost: 0 },
        'overdamped': { name: 'Overdamped Glide', stiffness: 160, damping: 38, mass: 1.4, boost: 0 }
    };

    /**
     * Apply Motion Easing Strength identically to AE Motion expressions (k*=str^2, c*=str, v0*=str)
     * Delegates directly to the canonical shared/easing.js kernel (zero duplicated ODE math).
     */
    function _getEffectiveParams(k, c, m, boost, strengthPct, easingType) {
        var str = (strengthPct !== undefined && strengthPct !== null && isFinite(strengthPct)) ? (Number(strengthPct) / 100) : 1;
        var kEff = Number(k);
        var cEff = Number(c);
        var vEff = (Number(boost) || 0) / 100;
        if (Number(easingType) === 7) {
            kEff *= 1.5;
            cEff *= 0.6;
        }
        if (str > 0 && str !== 1) {
            kEff *= str * str;
            cEff *= str;
            vEff *= str;
        }
        return { k: kEff, c: cEff, m: Number(m), v0: vEff, str: str };
    }

    function _getLinearDuration() {
        try {
            var sEl = document.getElementById('motionInStart');
            var eEl = document.getElementById('motionInEnd');
            if (sEl && eEl) {
                var s = parseFloat(sEl.value);
                var e = parseFloat(eEl.value);
                if (isFinite(s) && isFinite(e) && e > s) return Math.max(0.05, e - s);
            }
        } catch (_eDur) {}
        return 1.0;
    }

    function solveSpring(t, k, c, m, v0, strengthPct, easingType) {
        var eff = _getEffectiveParams(k, c, m, v0, strengthPct, easingType);
        if (eff.str <= 0) {
            var linDur = _getLinearDuration();
            return (t <= 0) ? 0 : Math.max(0, Math.min(1, t / linDur));
        }
        if (typeof window !== 'undefined' && typeof window.solveSpring === 'function') {
            return window.solveSpring(t, eff.k, eff.c, eff.m, eff.v0);
        }
        if (typeof globalThis !== 'undefined' && typeof globalThis.solveSpring === 'function') {
            return globalThis.solveSpring(t, eff.k, eff.c, eff.m, eff.v0);
        }
        throw new Error('Canonical physics kernel (host/expressions/shared/easing.js) not loaded');
    }

    function solveSettlingTime(k, c, m, v0, strengthPct, easingType) {
        var eff = _getEffectiveParams(k, c, m, v0, strengthPct, easingType);
        if (eff.str <= 0) return _getLinearDuration();
        if (typeof window !== 'undefined' && typeof window.solveSettlingTime === 'function') {
            return window.solveSettlingTime(eff.k, eff.c, eff.m, eff.v0);
        }
        if (typeof globalThis !== 'undefined' && typeof globalThis.solveSettlingTime === 'function') {
            return globalThis.solveSettlingTime(eff.k, eff.c, eff.m, eff.v0);
        }
        throw new Error('Canonical physics kernel (host/expressions/shared/easing.js) not loaded');
    }

    /**
     * Initialize Canvas with device pixel ratio scaling
     */
    function initCanvas() {
        canvas = document.getElementById('physicsCurveCanvas');
        if (!canvas) return false;

        ctx = canvas.getContext('2d');
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
        return true;
    }

    function resizeCanvas() {
        if (!canvas || !ctx) return;
        var motionPanel = document.getElementById('panel-motion');
        if (motionPanel && !motionPanel.classList.contains('active')) return;
        var rect = canvas.getBoundingClientRect();
        var dpr = window.devicePixelRatio || 1;
        var width = rect.width || (canvas.parentElement ? canvas.parentElement.clientWidth : 0) || 260;
        var height = 80;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        render();
    }

    /**
     * Read parameters from UI input fields
     */
    function readParamsFromUI() {
        var kEl = document.getElementById('motionSpringStiffness');
        var cEl = document.getElementById('motionSpringDamping');
        var mEl = document.getElementById('motionSpringMass');
        var vEl = document.getElementById('motionSpringVelocityBoost');
        var strEl = document.getElementById('motionEasingStrength');
        var etEl = document.getElementById('motionEasingType');

        if (kEl) { var kv = parseFloat(kEl.value); if (!isNaN(kv)) currentParams.stiffness = kv; }
        if (cEl) { var cv = parseFloat(cEl.value); if (!isNaN(cv)) currentParams.damping = cv; }
        if (mEl) { var mv = parseFloat(mEl.value); if (!isNaN(mv)) currentParams.mass = mv; }
        if (vEl) { var vv = parseFloat(vEl.value); if (!isNaN(vv)) currentParams.boost = vv; }
        if (strEl) { var sv = parseFloat(strEl.value); if (!isNaN(sv)) currentParams.strength = sv; }
        if (etEl) { var etv = parseInt(etEl.value, 10); if (!isNaN(etv)) currentParams.easingType = etv; }

        return currentParams;
    }

    /**
     * Update telemetry badges in UI
     */
    function updateTelemetry(tSettle, maxOvershoot, freq) {
        var settleEl = document.getElementById('physicsTelemetrySettle');
        var overEl = document.getElementById('physicsTelemetryOvershoot');
        var freqEl = document.getElementById('physicsTelemetryFreq');

        if (settleEl) settleEl.textContent = isFinite(tSettle) ? (tSettle.toFixed(2) + 's') : '\u221E (c=0)';
        if (overEl) {
            var overPercent = Math.max(0, (maxOvershoot - 1) * 100);
            overEl.textContent = (overPercent > 0.5 ? '+' + overPercent.toFixed(1) + '%' : '0%');
            overEl.style.color = overPercent > 0.5 ? '#10b981' : '#94a3b8';
        }
        if (freqEl) freqEl.textContent = freq.toFixed(1) + 'Hz';
    }

    /**
     * Main 60fps Curve Render Loop
     */
    function render() {
        if (!canvas || !ctx) return;
        readParamsFromUI();

        var dpr = window.devicePixelRatio || 1;
        var w = canvas.width / dpr;
        var h = canvas.height / dpr;

        ctx.clearRect(0, 0, w, h);

        // Background
        ctx.fillStyle = '#0f1218';
        ctx.fillRect(0, 0, w, h);

        var p = currentParams;
        var tSettle = solveSettlingTime(p.stiffness, p.damping, p.mass, p.boost, p.strength, p.easingType);
        var displaySettle = isFinite(tSettle) ? Math.min(10.0, tSettle) : 3.0;
        var totalTimeWindow = Math.max(0.6, displaySettle * 1.15);

        var eff = _getEffectiveParams(p.stiffness, p.damping, p.mass, p.boost, p.strength, p.easingType);
        var w0 = Math.sqrt(Math.max(0.01, eff.k) / Math.max(0.001, eff.m));
        var freq = (eff.str <= 0) ? 0 : (w0 / (2 * Math.PI));

        // Coordinate space setup with adaptive Nyquist sampling & auto-fitted Y bounds
        var padLeft = 10;
        var padRight = 10;
        var padTop = 14;
        var padBottom = 14;
        var plotW = w - padLeft - padRight;
        var plotH = h - padTop - padBottom;

        var samples = Math.min(800, Math.max(160, Math.ceil(totalTimeWindow * Math.max(freq, 1) * 24)));
        var sampledVals = new Array(samples + 1);
        var minVal = 0;
        var maxVal = 1.0;
        var maxPeakVal = 1.0;
        var maxPeakIdx = -1;
        for (var si = 0; si <= samples; si++) {
            var tS = (si / samples) * totalTimeWindow;
            var vS = solveSpring(tS, p.stiffness, p.damping, p.mass, p.boost, p.strength, p.easingType);
            sampledVals[si] = vS;
            if (vS < minVal) minVal = vS;
            if (vS > maxVal) maxVal = vS;
            if (vS > maxPeakVal) {
                maxPeakVal = vS;
                maxPeakIdx = si;
            }
        }
        var yMinVal = Math.min(-0.15, minVal - 0.1);
        var yMaxVal = Math.max(1.35, maxVal + 0.15);
        var ySpan = Math.max(0.5, yMaxVal - yMinVal);
        var valToY = function(v) { return padTop + ((yMaxVal - v) / ySpan) * plotH; };

        var yBaseline = valToY(0);
        var yTarget = valToY(1);

        // Grid Lines
        ctx.strokeStyle = '#1e2430';
        ctx.lineWidth = 1;

        // Target Horizon Line (Green dashed)
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
        ctx.moveTo(padLeft, yTarget);
        ctx.lineTo(w - padRight, yTarget);
        ctx.stroke();

        // Baseline (Gray solid)
        ctx.beginPath();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#272f3d';
        ctx.moveTo(padLeft, yBaseline);
        ctx.lineTo(w - padRight, yBaseline);
        ctx.stroke();

        // Settling Vertical Line (only when finite)
        var xSettle = isFinite(tSettle) ? (padLeft + (tSettle / totalTimeWindow) * plotW) : (w + 100);
        if (isFinite(tSettle) && xSettle <= w - padRight) {
            ctx.beginPath();
            ctx.setLineDash([2, 3]);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
            ctx.moveTo(xSettle, padTop);
            ctx.lineTo(xSettle, h - padBottom);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = '#64748b';
            ctx.font = '9px monospace';
            ctx.fillText(tSettle.toFixed(2) + 's', Math.min(w - 35, xSettle + 3), h - 4);
        }

        // Draw Impulse Curve
        var maxPeakX = maxPeakIdx >= 0 ? (padLeft + (maxPeakIdx / samples) * plotW) : 0;
        var maxPeakY = maxPeakIdx >= 0 ? valToY(maxPeakVal) : yTarget;

        ctx.beginPath();
        for (var i = 0; i <= samples; i++) {
            var x = padLeft + (i / samples) * plotW;
            var y = valToY(sampledVals[i]);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }

        // Gradient Stroke for Curve
        var grad = ctx.createLinearGradient(padLeft, 0, w - padRight, 0);
        grad.addColorStop(0, '#10b981');
        grad.addColorStop(0.7, '#34d399');
        grad.addColorStop(1, '#06b6d4');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Overshoot Peak Dot & Annotation
        if (maxPeakVal > 1.02 && maxPeakX > 0) {
            ctx.beginPath();
            ctx.fillStyle = '#10b981';
            ctx.arc(maxPeakX, maxPeakY, 3, 0, Math.PI * 2);
            ctx.fill();

            // Label
            ctx.fillStyle = '#a7f3d0';
            ctx.font = '9px sans-serif';
            var pctText = '+' + ((maxPeakVal - 1) * 100).toFixed(0) + '%';
            ctx.fillText(pctText, Math.max(padLeft, maxPeakX - 10), Math.max(10, maxPeakY - 5));
        }

        // Target Label (1.0)
        ctx.fillStyle = 'rgba(16, 185, 129, 0.7)';
        ctx.font = '9px monospace';
        ctx.fillText('100%', padLeft + 2, yTarget - 3);

        // Update UI Telemetry
        updateTelemetry(tSettle, maxPeakVal, freq);
    }

    var _suppressEvents = false;

    /**
     * Apply a Curated Preset
     */
    function applyPreset(presetKey) {
        var preset = PRESETS[presetKey];
        if (!preset) return;

        currentParams.stiffness = preset.stiffness;
        currentParams.damping = preset.damping;
        currentParams.mass = preset.mass;
        currentParams.boost = preset.boost;

        // Update UI input fields without triggering 4x intermediate render/simulation storms
        var kEl = document.getElementById('motionSpringStiffness');
        var cEl = document.getElementById('motionSpringDamping');
        var mEl = document.getElementById('motionSpringMass');
        var vEl = document.getElementById('motionSpringVelocityBoost');

        _suppressEvents = true;
        try {
            if (kEl) { kEl.value = preset.stiffness; kEl.dispatchEvent(new Event('change', { bubbles: true })); }
            if (cEl) { cEl.value = preset.damping; cEl.dispatchEvent(new Event('change', { bubbles: true })); }
            if (mEl) { mEl.value = preset.mass; mEl.dispatchEvent(new Event('change', { bubbles: true })); }
            if (vEl) { vEl.value = preset.boost; vEl.dispatchEvent(new Event('change', { bubbles: true })); }
        } finally {
            _suppressEvents = false;
        }

        // Highlight active preset button
        var btns = document.querySelectorAll('.physics-preset-pill');
        btns.forEach(function(b) {
            if (b.getAttribute('data-preset') === presetKey) {
                b.classList.add('active');
            } else {
                b.classList.remove('active');
            }
        });

        render();
        triggerTestSimulation();
    }

    /**
     * Interactive Kinetic Test Simulation (Live bounce in CEP)
     */
    function triggerTestSimulation() {
        readParamsFromUI();
        if (!testSimBoxEl) {
            testSimBoxEl = document.getElementById('physicsTestBox');
        }
        if (!testSimBoxEl) return;

        if (animFrameId !== null) {
            cancelAnimationFrame(animFrameId);
            animFrameId = null;
        }

        testSimActive = true;
        testSimStartTime = performance.now();
        var cachedSettle = solveSettlingTime(currentParams.stiffness, currentParams.damping, currentParams.mass, currentParams.boost, currentParams.strength, currentParams.easingType);
        var isUndamped = !isFinite(cachedSettle);
        var maxSimDur = isUndamped ? 3.0 : Math.min(10.0, cachedSettle);

        function simLoop(now) {
            if (!testSimActive) return;
            var elapsedSec = (now - testSimStartTime) / 1000;

            if (elapsedSec > maxSimDur + 0.2) {
                testSimActive = false;
                animFrameId = null;
                testSimBoxEl.style.transform = 'translateX(0px) scale(1)';
                return;
            }

            var progress = solveSpring(elapsedSec, currentParams.stiffness, currentParams.damping, currentParams.mass, currentParams.boost, currentParams.strength, currentParams.easingType);
            var clampedP = Math.max(-2.5, Math.min(2.5, progress));
            var currentX = -40 * (1 - clampedP);
            var currentScale = Math.max(0.05, 0.8 + 0.2 * clampedP);

            testSimBoxEl.style.transform = 'translateX(' + currentX.toFixed(1) + 'px) scale(' + currentScale.toFixed(2) + ')';
            animFrameId = requestAnimationFrame(simLoop);
        }

        animFrameId = requestAnimationFrame(simLoop);
    }

    /**
     * Bind UI event listeners
     */
    function initListeners() {
        var inputIds = [
            'motionSpringStiffness',
            'motionSpringDamping',
            'motionSpringMass',
            'motionSpringVelocityBoost',
            'motionEasingStrength'
        ];

        function clearActivePresetPills() {
            document.querySelectorAll('.physics-preset-pill.active').forEach(function(b) {
                b.classList.remove('active');
            });
        }

        inputIds.forEach(function(id) {
            var el = document.getElementById(id);
            if (!el) return;

            el.addEventListener('input', function() {
                if (_suppressEvents) return;
                clearActivePresetPills();
                readParamsFromUI();
                render();
            });

            el.addEventListener('change', function() {
                if (_suppressEvents) return;
                readParamsFromUI();
                render();
                triggerTestSimulation();
            });
        });

        // Preset Pills
        var pills = document.querySelectorAll('.physics-preset-pill');
        pills.forEach(function(pill) {
            pill.addEventListener('click', function(e) {
                e.preventDefault();
                var key = this.getAttribute('data-preset');
                applyPreset(key);
            });
        });

        // Test Simulation Trigger Button
        var testBtn = document.getElementById('btnPhysicsTestSim');
        if (testBtn) {
            testBtn.addEventListener('click', function(e) {
                e.preventDefault();
                triggerTestSimulation();
            });
        }
    }

    /**
     * Public Initialization Method
     */
    function init() {
        if (_initialized) {
            resizeCanvas();
            return;
        }
        if (!initCanvas()) return;
        _initialized = true;
        readParamsFromUI();
        initListeners();
        render();
    }

    function stop() {
        testSimActive = false;
        if (animFrameId !== null) {
            cancelAnimationFrame(animFrameId);
            animFrameId = null;
        }
        if (testSimBoxEl) {
            testSimBoxEl.style.transform = 'translateX(0px) scale(1)';
        }
    }

    return {
        init: init,
        render: render,
        resize: resizeCanvas,
        stop: stop,
        applyPreset: applyPreset,
        triggerTestSimulation: triggerTestSimulation,
        getParams: function() { return currentParams; },
        solveSpring: solveSpring,
        solveSettlingTime: solveSettlingTime
    };
})();
