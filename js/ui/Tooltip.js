/**
 * TEXTORO - Smart Tooltip System
 * Single DOM element, delay, smart positioning, ES5 & XSS safe
 * @version 1.1.0
 */
var Tooltip = (function() {
    'use strict';
    
    var el = null;
    var showTimer = null;
    var autoHideTimer = null;
    var rafId = null;
    var currentTarget = null;
    var DELAY = 350; // ms before showing
    
    /**
     * Initialize tooltip system
     */
    function init() {
        el = document.getElementById('tooltip');
        if (!el) {
            el = document.createElement('div');
            el.id = 'tooltip';
            el.className = 'tt';
            el.setAttribute('role', 'tooltip');
            document.body.appendChild(el);
        }
        
        // Event delegation - mouse + keyboard focus accessibility
        document.addEventListener('mouseover', handleMouseOver);
        document.addEventListener('mouseout', handleMouseOut);
        document.addEventListener('focusin', handleFocusIn);
        document.addEventListener('focusout', hide);
        document.addEventListener('scroll', hide, true);
        document.addEventListener('click', hide);
        document.addEventListener('mousedown', hide);
        document.addEventListener('mouseleave', hide);
        window.addEventListener('blur', hide);
        
        if (typeof TEXTORO !== 'undefined' && TEXTORO.log) {
            TEXTORO.log('[Tooltip] Initialized');
        }
    }
    
    /**
     * Handle mouse over - start delay timer
     */
    function handleMouseOver(e) {
        var target = e.target ? e.target.closest('[data-tip], [title]') : null;
        if (!target) {
            hide();
            return;
        }
        
        // Never show tooltips on motion preset buttons (kinematic disc preview suffices)
        if (target.classList.contains('motion-preset-btn') || (target.closest && target.closest('.motion-preset-btn'))) {
            hide();
            return;
        }

        // Never show tooltips on preset cards or preview windows
        if (target.classList.contains('preset-item') || target.classList.contains('preset-preview-window')) {
            hide();
            return;
        }
        
        if (target === currentTarget) return;
        
        // Migrate native title to data-tip so the OS tooltip doesn't clash
        if (target.hasAttribute('title')) {
            var nativeTitle = target.getAttribute('title');
            if (nativeTitle) {
                target.setAttribute('data-tip', nativeTitle);
            }
            target.removeAttribute('title');
        }
        
        currentTarget = target;
        clearTimeout(showTimer);
        
        showTimer = setTimeout(function() {
            show(target);
        }, DELAY);
    }

    function handleFocusIn(e) {
        var target = e.target ? e.target.closest('[data-tip], [title]') : null;
        if (!target) return;
        if (target.classList.contains('motion-preset-btn') || (target.closest && target.closest('.motion-preset-btn'))) return;
        if (target.classList.contains('preset-item') || target.classList.contains('preset-preview-window')) return;
        if (target.hasAttribute('title')) {
            var nativeTitle = target.getAttribute('title');
            if (nativeTitle) target.setAttribute('data-tip', nativeTitle);
            target.removeAttribute('title');
        }
        currentTarget = target;
        clearTimeout(showTimer);
        showTimer = setTimeout(function() { show(target); }, 250);
    }
    
    /**
     * Handle mouse out - cancel timer and hide immediately
     */
    function handleMouseOut(e) {
        var target = e.target ? e.target.closest('[data-tip]') : null;
        if (!target) {
            hide();
            return;
        }
        
        // If the mouse moved into a child element inside the SAME target, do not hide
        if (e.relatedTarget && target.contains(e.relatedTarget)) {
            return;
        }
        
        hide();
    }
    
    /**
     * Show tooltip for target element
     */
    function show(target) {
        // Guard against stale triggers or disconnected elements
        if (!target || target !== currentTarget || !target.isConnected) return;
        
        var text = target.getAttribute('data-tip');
        var key = target.getAttribute('data-key');
        
        if (!text) return;
        
        // Build content securely without innerHTML
        while (el.firstChild) {
            el.removeChild(el.firstChild);
        }
        el.appendChild(document.createTextNode(text));
        
        if (key) {
            var keySpan = document.createElement('span');
            keySpan.className = 'tt-key';
            keySpan.textContent = key;
            el.appendChild(keySpan);
        }
        
        // Make visible at (0,0) to measure accurately without prior left clamping distorting width
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        el.style.visibility = 'hidden';
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.display = 'block';
        el.classList.remove('show', 'pos-top', 'pos-bottom');
        
        // Get dimensions
        var rect = target.getBoundingClientRect();
        var ttRect = el.getBoundingClientRect();
        
        // Calculate position
        var top = rect.top - ttRect.height - 8;
        var left = rect.left + (rect.width / 2) - (ttRect.width / 2);
        
        // Flip if too high
        if (top < 8) {
            top = rect.bottom + 8;
            el.classList.add('pos-bottom');
        } else {
            el.classList.add('pos-top');
        }
        
        // Keep in viewport horizontally & point arrow directly at clamped target center
        left = Math.max(8, Math.min(left, window.innerWidth - ttRect.width - 8));
        var targetCenterX = rect.left + (rect.width / 2);
        var arrowOffset = Math.max(10, Math.min(ttRect.width - 10, targetCenterX - left));
        el.style.setProperty('--tt-arrow-x', arrowOffset.toFixed(1) + 'px');
        
        // Apply position
        el.style.top = top + 'px';
        el.style.left = left + 'px';
        el.style.visibility = 'visible';
        
        // Show with animation (guarded against hide() firing before rAF)
        if (typeof requestAnimationFrame === 'function') {
            var expectedTarget = target;
            rafId = requestAnimationFrame(function() {
                rafId = null;
                if (currentTarget === expectedTarget && el) {
                    el.classList.add('show');
                }
            });
        } else {
            el.classList.add('show');
        }
        
        // Safety: auto-hide after 3 seconds so tooltips never get stuck indefinitely
        clearTimeout(autoHideTimer);
        autoHideTimer = setTimeout(hide, 3000);
    }
    
    /**
     * Hide tooltip and cancel any pending timers / rAF
     */
    function hide() {
        if (!showTimer && !autoHideTimer && rafId === null && !currentTarget && (!el || el.style.display === 'none')) {
            return;
        }
        clearTimeout(showTimer);
        clearTimeout(autoHideTimer);
        showTimer = null;
        autoHideTimer = null;
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        currentTarget = null;
        if (el) {
            el.classList.remove('show');
            el.style.display = 'none';
        }
    }
    
    /**
     * Manually show tooltip for element
     */
    function showFor(element, text, key) {
        if (!element) return;
        currentTarget = element;
        element.setAttribute('data-tip', text);
        if (key) element.setAttribute('data-key', key);
        show(element);
    }
    
    return {
        init: init,
        show: show,
        hide: hide,
        showFor: showFor
    };
})();

// Attach to TEXTORO namespace if available
if (typeof TEXTORO !== 'undefined') {
    TEXTORO.UI = TEXTORO.UI || {};
    TEXTORO.UI.Tooltip = Tooltip;
}

// Auto-init when DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', Tooltip.init);
} else {
    Tooltip.init();
}
