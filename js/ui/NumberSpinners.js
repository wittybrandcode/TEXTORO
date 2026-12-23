/**
 * TEXTORO - Number Spinners Module
 * أزرار وتدرجات الأرقام (Studio Precision Steppers)
 * @version 3.6.0
 */

TEXTORO.UI = TEXTORO.UI || {};

TEXTORO.UI.NumberSpinners = (function() {
    'use strict';
    
    /**
     * تهيئة جميع الـ spinners
     */
    function init() {
        var selector = '.precision-input-box, .nw';
        document.querySelectorAll(selector).forEach(function(wrapper) {
            var input = wrapper.querySelector('input[type="number"]');
            if (!input) return;
            
            // Check if already bound
            if (wrapper.dataset.spinnerInit === 'true') return;
            
            // Clean up any legacy horizontal buttons (.spin-down, .spin-up outside stepper-actions)
            wrapper.querySelectorAll('button.spin:not(.step-arrow)').forEach(function(btn) {
                btn.remove();
            });
            
            var actions = wrapper.querySelector('.stepper-actions');
            if (!actions) {
                actions = document.createElement('div');
                actions.className = 'stepper-actions';
                
                var stepUp = document.createElement('button');
                stepUp.type = 'button';
                stepUp.className = 'step-arrow step-up';
                stepUp.setAttribute('tabindex', '-1');
                stepUp.title = 'Increase';
                stepUp.innerHTML = '▲';
                
                var stepDown = document.createElement('button');
                stepDown.type = 'button';
                stepDown.className = 'step-arrow step-down';
                stepDown.setAttribute('tabindex', '-1');
                stepDown.title = 'Decrease';
                stepDown.innerHTML = '▼';
                
                actions.appendChild(stepUp);
                actions.appendChild(stepDown);
                wrapper.appendChild(actions);
            }
            
            wrapper.dataset.spinnerInit = 'true';
            
            var step = parseFloat(input.getAttribute('step')) || 1;
            var min = parseFloat(input.getAttribute('min'));
            var max = parseFloat(input.getAttribute('max'));
            
            var btnUp = actions.querySelector('.step-up');
            var btnDown = actions.querySelector('.step-down');
            
            if (btnUp) {
                setupHold(btnUp, function(isShift, inputOnly) {
                    var mult = isShift ? 10 : 1;
                    return increment(input, step * mult, max, min, step, inputOnly);
                }, input);
            }
            
            if (btnDown) {
                setupHold(btnDown, function(isShift, inputOnly) {
                    var mult = isShift ? 10 : 1;
                    return decrement(input, step * mult, min, max, step, inputOnly);
                }, input);
            }
            
            
            // Label Scrubbing (Click & Drag horizontally on label to adjust value like After Effects)
            var label = wrapper.querySelector('.p-label');
            if (label && !label.dataset.scrubInit) {
                label.dataset.scrubInit = 'true';
                label.style.cursor = 'ew-resize';
                
                label.addEventListener('mousedown', function(e) {
                    if (e.button !== 0 || input.disabled || input.readOnly) return;
                    e.preventDefault();
                    
                    var startX = e.clientX;
                    var startVal = parseFloat(input.value) || 0;
                    var inputStep = parseFloat(input.getAttribute('step')) || 1;
                    var inputMin = parseFloat(input.getAttribute('min'));
                    var inputMax = parseFloat(input.getAttribute('max'));
                    var lastFormatted = String(input.value);
                    var changedDuringDrag = false;
                    
                    function onMouseMove(moveEvent) {
                        moveEvent.preventDefault();
                        var diff = moveEvent.clientX - startX;
                        var isShift = moveEvent.shiftKey;
                        var mult = isShift ? 10 : 1;
                        var stepsDelta = Math.round(diff / 4) * inputStep * mult;
                        var newVal = startVal + stepsDelta;
                        
                        if (!isNaN(inputMin) && newVal < inputMin) newVal = inputMin;
                        if (!isNaN(inputMax) && newVal > inputMax) newVal = inputMax;
                        
                        var formatted = formatValue(newVal, inputStep);
                        if (formatted !== lastFormatted) {
                            lastFormatted = formatted;
                            changedDuringDrag = true;
                            input.value = formatted;
                            input.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                    }
                    
                    function finishDrag() {
                        document.removeEventListener('mousemove', onMouseMove);
                        document.removeEventListener('mouseup', finishDrag);
                        window.removeEventListener('blur', finishDrag);
                        document.body.style.cursor = '';
                        if (changedDuringDrag) {
                            input.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                    }
                    
                    document.body.style.cursor = 'ew-resize';
                    document.addEventListener('mousemove', onMouseMove);
                    document.addEventListener('mouseup', finishDrag);
                    window.addEventListener('blur', finishDrag);
                });
            }

            // Keyboard & Mouse wheel support
            if (!input.dataset.keyboardInit) {
                input.dataset.keyboardInit = 'true';
                input.addEventListener('keydown', function(e) {
                    if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        increment(input, e.shiftKey ? step * 10 : step, max, min, step);
                    } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        decrement(input, e.shiftKey ? step * 10 : step, min, max, step);
                    }
                });
                
                input.addEventListener('wheel', function(e) {
                    if (document.activeElement === input) {
                        e.preventDefault();
                        if (e.deltaY < 0) {
                            increment(input, e.shiftKey ? step * 10 : step, max, min, step);
                        } else {
                            decrement(input, e.shiftKey ? step * 10 : step, min, max, step);
                        }
                    }
                }, { passive: false });
            }
        });
        
        TEXTORO.log('NumberSpinners initialized (Studio Precision Steppers)');
    }
    
    /**
     * إعداد الضغط المستمر (Hold to ramp up/down)
     */
    function setupHold(btn, action, input) {
        var timer = null;
        var interval = null;
        var heldDidChange = false;
        
        function stop() {
            if (timer) { clearTimeout(timer); timer = null; }
            if (interval) { clearInterval(interval); interval = null; }
            window.removeEventListener('mouseup', stop);
            window.removeEventListener('blur', stop);
            window.removeEventListener('contextmenu', stop);
            if (heldDidChange && input && !input.disabled && !input.readOnly) {
                heldDidChange = false;
                input.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }

        function start(e) {
            if (e.button !== 0) return; // Only left click
            e.preventDefault();
            stop();
            heldDidChange = false;
            var isShift = e.shiftKey;
            action(isShift, false);
            
            window.addEventListener('mouseup', stop);
            window.addEventListener('blur', stop);
            window.addEventListener('contextmenu', stop);

            timer = setTimeout(function() {
                interval = setInterval(function() {
                    if (action(isShift, true)) heldDidChange = true;
                }, 60);
            }, 300);
        }
        
        btn.addEventListener('mousedown', start);
        btn.addEventListener('mouseup', stop);
        btn.addEventListener('mouseleave', stop);
    }
    
    /**
     * زيادة القيمة
     */
    function increment(input, step, max, min, baseStep, inputOnly) {
        if (!input || input.disabled || input.readOnly) return false;
        var val = parseFloat(input.value) || 0;
        var newVal = val + step;
        var minBound = (min !== undefined && !isNaN(min)) ? min : parseFloat(input.getAttribute('min'));
        var maxBound = (max !== undefined && !isNaN(max)) ? max : parseFloat(input.getAttribute('max'));
        
        if (!isNaN(minBound) && newVal < minBound) newVal = minBound;
        if (!isNaN(maxBound) && newVal > maxBound) newVal = maxBound;
        
        var fmtStep = (baseStep !== undefined) ? baseStep : (parseFloat(input.getAttribute('step')) || step);
        var formatted = formatValue(newVal, fmtStep);
        if (formatted === String(input.value)) return false;
        input.value = formatted;
        triggerChange(input, inputOnly);
        return true;
    }
    
    /**
     * إنقاص القيمة
     */
    function decrement(input, step, min, max, baseStep, inputOnly) {
        if (!input || input.disabled || input.readOnly) return false;
        var val = parseFloat(input.value) || 0;
        var newVal = val - step;
        var minBound = (min !== undefined && !isNaN(min)) ? min : parseFloat(input.getAttribute('min'));
        var maxBound = (max !== undefined && !isNaN(max)) ? max : parseFloat(input.getAttribute('max'));
        
        if (!isNaN(minBound) && newVal < minBound) newVal = minBound;
        if (!isNaN(maxBound) && newVal > maxBound) newVal = maxBound;
        
        var fmtStep = (baseStep !== undefined) ? baseStep : (parseFloat(input.getAttribute('step')) || step);
        var formatted = formatValue(newVal, fmtStep);
        if (formatted === String(input.value)) return false;
        input.value = formatted;
        triggerChange(input, inputOnly);
        return true;
    }
    
    /**
     * تنسيق القيمة
     */
    function formatValue(val, step) {
        var decimals = 0;
        var stepStr = String(step);
        var dotIndex = stepStr.indexOf('.');
        if (dotIndex > -1) {
            decimals = stepStr.length - dotIndex - 1;
        }
        return val.toFixed(decimals);
    }
    
    /**
     * إطلاق حدث change و input
     */
    function triggerChange(input, inputOnly) {
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (!inputOnly) {
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }
    
    // Public API
    return {
        init: init,
        increment: increment,
        decrement: decrement
    };
})();

// Alias للتوافق
function initNumberSpinners() {
    TEXTORO.UI.NumberSpinners.init();
}
