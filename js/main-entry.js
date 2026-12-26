/**
 * TEXTORO - Main Entry Point
 * نقطة الدخول الرئيسية - تهيئة جميع الوحدات
 * @version 1.1.0
 */

(function() {
    'use strict';
    
    /**
     * مزامنة سطوع واجهة After Effects مع سمة اللوحة
     */
    function syncAESkin() {
        try {
            var cs = TEXTORO.HostBridge && TEXTORO.HostBridge.getCS ? TEXTORO.HostBridge.getCS() : null;
            if (!cs) return;
            var env = cs.getHostEnvironment ? cs.getHostEnvironment() : cs.hostEnvironment;
            var bg = env && env.appSkinInfo && env.appSkinInfo.panelBackgroundColor && env.appSkinInfo.panelBackgroundColor.color;
            if (!bg) return;
            var lum = 0.299 * (bg.red || 0) + 0.587 * (bg.green || 0) + 0.114 * (bg.blue || 0);
            var skin = 'dark';
            if (lum < 34) skin = 'darkest';
            else if (lum < 65) skin = 'dark';
            else if (lum < 140) skin = 'medium';
            else skin = 'light';
            document.documentElement.setAttribute('data-ae-skin', skin);
        } catch (_eSkin) {}
    }

    /**
     * تهيئة التطبيق عند تحميل الصفحة
     */
    function initApp() {
        TEXTORO.log('=== TEXTORO Initializing ===');
        
        // 1. تهيئة HostBridge أولاً ومزامنة سمة After Effects
        TEXTORO.HostBridge.init();
        syncAESkin();
        try {
            var csSkin = TEXTORO.HostBridge.getCS ? TEXTORO.HostBridge.getCS() : null;
            if (csSkin && typeof csSkin.addEventListener === 'function') {
                csSkin.addEventListener('com.adobe.csxs.events.ThemeColorChanged', syncAESkin);
            }
        } catch (_eSkinEvt) {}
        
        // 2. تهيئة UI Components + مزامنة حدود المدخلات من عقود المتحكمات (SSOT)
        if (TEXTORO.Contracts && typeof TEXTORO.Contracts.applyBoundsToDOM === 'function') {
            TEXTORO.Contracts.applyBoundsToDOM();
        }
        initUIComponents();
        
        // 3. تهيئة Panels (التبويبات غير النشطة تُحمَّل كسولاً عند أول زيارة)
        initPanels();

        // 3.5 استعادة التبويب المحفوظ بعد تهيئة جميع اللوحات والمكونات
        if (TEXTORO.UI && TEXTORO.UI.TabManager && typeof TEXTORO.UI.TabManager.restoreSavedTab === 'function') {
            TEXTORO.UI.TabManager.restoreSavedTab();
        }
        
        // 4. تهيئة Event Listeners + حراس الأخطاء العامة
        initEventListeners();
        
        // 5. بدء مراقبة التحديد (getWorkspaceSnapshot يزامن FPS وعدد الطبقات في نداء واحد)
        if (TEXTORO.State && TEXTORO.State.SelectionMonitor) {
            TEXTORO.State.SelectionMonitor.start();
            
            // Selection change handlers across panels
            TEXTORO.State.SelectionMonitor.onChange(function(data) {
                var activeEl = document.activeElement;
                var isUserEditingInput = !!(activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT'));
                var hasTextSel = !!(data && data.textLayers && data.textLayers.length > 0);

                // إلغاء أي تعديلات حية مؤجلة فوراً عند تغيير الطبقة لمنع الكتابة فوق الطبقة الجديدة
                if (TEXTORO.Panels) {
                    if (TEXTORO.Panels.Typewriter && TEXTORO.Panels.Typewriter.cancelPendingUpdates) TEXTORO.Panels.Typewriter.cancelPendingUpdates();
                    if (TEXTORO.Panels.Box && TEXTORO.Panels.Box.cancelPendingUpdates) TEXTORO.Panels.Box.cancelPendingUpdates();
                    if (TEXTORO.Panels.Inspector && TEXTORO.Panels.Inspector.cancelPendingUpdates) TEXTORO.Panels.Inspector.cancelPendingUpdates();
                }

                // Sync Typewriter panel if active; avoid clobbering focused inputs when auxiliary non-text layer is clicked
                if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('type')) {
                    if (!hasTextSel && isUserEditingInput) {
                        if (TEXTORO.Panels && TEXTORO.Panels.Typewriter && typeof TEXTORO.Panels.Typewriter.clearLayerSnapshot === 'function') {
                            TEXTORO.Panels.Typewriter.clearLayerSnapshot();
                        }
                    } else if (TEXTORO.Panels && TEXTORO.Panels.Typewriter && typeof TEXTORO.Panels.Typewriter.syncFromLayer === 'function') {
                        TEXTORO.Panels.Typewriter.syncFromLayer();
                    }
                } else if (TEXTORO.Panels && TEXTORO.Panels.Typewriter && typeof TEXTORO.Panels.Typewriter.clearLayerSnapshot === 'function') {
                    TEXTORO.Panels.Typewriter.clearLayerSnapshot();
                }

                // Sync Box panel if active; otherwise clear stale snapshot
                if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('box')) {
                    if (!hasTextSel && isUserEditingInput) {
                        if (TEXTORO.Panels && TEXTORO.Panels.Box && typeof TEXTORO.Panels.Box.clearLayerSnapshot === 'function') {
                            TEXTORO.Panels.Box.clearLayerSnapshot();
                        }
                    } else if (TEXTORO.Panels && TEXTORO.Panels.Box && typeof TEXTORO.Panels.Box.syncFromLayer === 'function') {
                        TEXTORO.Panels.Box.syncFromLayer();
                    }
                } else if (TEXTORO.Panels && TEXTORO.Panels.Box && typeof TEXTORO.Panels.Box.clearLayerSnapshot === 'function') {
                    TEXTORO.Panels.Box.clearLayerSnapshot();
                }

                // Update Inspector panel if active
                if (TEXTORO.UI.TabManager && (TEXTORO.UI.TabManager.isActive('inspector') || TEXTORO.UI.TabManager.isActive('soga'))) {
                    if (TEXTORO.Panels && (TEXTORO.Panels.Inspector || TEXTORO.Panels.Soga)) {
                        (TEXTORO.Panels.Inspector || TEXTORO.Panels.Soga).refresh();
                    }
                }
                
                // Update Motion layer count if active
                if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('motion')) {
                    if (TEXTORO.Panels && TEXTORO.Panels.Motion && typeof TEXTORO.Panels.Motion.updateLayerCount === 'function') {
                        TEXTORO.Panels.Motion.updateLayerCount();
                    }
                }

                // Refresh Markers panel if active and no marker op is in flight
                if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('markers')) {
                    if (TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.refresh === 'function' &&
                        !(TEXTORO.Ops && TEXTORO.Ops.Markers && TEXTORO.Ops.Markers._inFlight)) {
                        TEXTORO.Panels.Markers.refresh(true);
                    }
                }

                // Refresh MOGRT Builder if active
                if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('mogrt')) {
                    if (TEXTORO.Panels && TEXTORO.Panels.Mogrt && typeof TEXTORO.Panels.Mogrt.refresh === 'function') {
                        TEXTORO.Panels.Mogrt.refresh(true);
                    }
                }
            });

            // Re-sync active panel on window focus when no input is focused and no write is pending
            // (captures AE Timeline marker drags or AE Effect Control edits made while panel was blurred)
            if (typeof window !== 'undefined' && window.addEventListener) {
                window.addEventListener('focus', function() {
                    var aeFocusEl = document.activeElement;
                    if (aeFocusEl && (aeFocusEl.tagName === 'INPUT' || aeFocusEl.tagName === 'TEXTAREA' || aeFocusEl.tagName === 'SELECT')) return;
                    if (!TEXTORO.UI || !TEXTORO.UI.TabManager || !TEXTORO.Panels) return;
                    if (TEXTORO.UI.TabManager.isActive('type') && TEXTORO.Panels.Typewriter &&
                        typeof TEXTORO.Panels.Typewriter.syncFromLayer === 'function' &&
                        !(typeof TEXTORO.Panels.Typewriter.hasPendingWrite === 'function' && TEXTORO.Panels.Typewriter.hasPendingWrite())) {
                        TEXTORO.Panels.Typewriter.syncFromLayer();
                    } else if (TEXTORO.UI.TabManager.isActive('box') && TEXTORO.Panels.Box &&
                        typeof TEXTORO.Panels.Box.syncFromLayer === 'function' &&
                        !(typeof TEXTORO.Panels.Box.hasPendingWrite === 'function' && TEXTORO.Panels.Box.hasPendingWrite())) {
                        TEXTORO.Panels.Box.syncFromLayer();
                    } else if ((TEXTORO.UI.TabManager.isActive('inspector') || TEXTORO.UI.TabManager.isActive('soga')) &&
                        TEXTORO.Panels.Inspector && typeof TEXTORO.Panels.Inspector.refresh === 'function' &&
                        !(typeof TEXTORO.Panels.Inspector.hasPendingWrite === 'function' && TEXTORO.Panels.Inspector.hasPendingWrite())) {
                        TEXTORO.Panels.Inspector.refresh();
                    } else if (TEXTORO.UI.TabManager.isActive('markers') &&
                        TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.refresh === 'function' &&
                        !(TEXTORO.Ops && TEXTORO.Ops.Markers && TEXTORO.Ops.Markers._inFlight)) {
                        TEXTORO.Panels.Markers.refresh(true);
                    }
                });
            }

            // F-12: مزامنة FPS عند تبديل التبويبات أيضاً
            if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.onChange) {
                TEXTORO.UI.TabManager.onChange(function() {
                    syncCompFPS(false);
                    if (TEXTORO.UI && TEXTORO.UI.SubBar) {
                        TEXTORO.UI.SubBar.syncAll();
                    }
                });
            }
        }
        
        // 6. مزامنة عرض الإصدار من المصدر المركزي
        syncVersionLabels();
        
        TEXTORO.log('=== TEXTORO Ready ===');
        
        // عرض رسالة ترحيب
        if (TEXTORO.UI && TEXTORO.UI.StatusBar) {
            TEXTORO.UI.StatusBar.success('TEXTORO v' + TEXTORO.Config.VERSION + ' Ready!');
        }
    }
    
    /**
     * تحديث FPS من الكومبوزيشن الحالي
     */
    var lastFpsSync = 0; // F-12
    function updateCompFPS() {
        syncCompFPS(true);
    }

    /**
     * F-12: مزامنة FPS مع throttle لمنع إغراق المضيف بالنداءات
     * @param {boolean} force - تجاوز الـ throttle (للاقلاع الأول)
     */
    function syncCompFPS(force) {
        var now = Date.now();
        if (!force && (now - lastFpsSync) < 500) return;
        lastFpsSync = now;

        TEXTORO.HostBridge.run('getCompInfo', null, function(res) {
            if (res.success && res.data && (res.data.frameDuration || res.data.fps)) {
                var fd = Number(res.data.frameDuration);
                var rawFps = Number(res.data.fps);
                var curFd = TEXTORO.Time.getFrameDuration ? TEXTORO.Time.getFrameDuration() : 0;
                if (TEXTORO.Time.setCompTiming) {
                    if (!isFinite(fd) || Math.abs(curFd - fd) > 1e-9) {
                        TEXTORO.Time.setCompTiming({ frameDuration: fd, fps: rawFps });
                    }
                } else {
                    TEXTORO.Time.setFPS((isFinite(rawFps) && rawFps > 0) ? rawFps : 25);
                }
            }
        });
    }
    
    /**
     * تهيئة مكونات UI
     */
    function initUIComponents() {
        // StatusBar
        try {
            if (TEXTORO.UI && TEXTORO.UI.StatusBar) {
                TEXTORO.UI.StatusBar.init();
            }
        } catch(e) { TEXTORO.error('Failed to init StatusBar: ' + e.message); }
        
        // TabManager (تأجيل التبديل حتى انتهاء تهيئة اللوحات)
        try {
            if (TEXTORO.UI && TEXTORO.UI.TabManager) {
                TEXTORO.UI.TabManager.init(true);
            }
        } catch(e) { TEXTORO.error('Failed to init TabManager: ' + e.message); }
        
        // ActionBar
        try {
            if (TEXTORO.UI && TEXTORO.UI.ActionBar) {
                TEXTORO.UI.ActionBar.init();
            }
        } catch(e) { TEXTORO.error('Failed to init ActionBar: ' + e.message); }
        
        // CollapsibleSections
        try {
            if (TEXTORO.UI && TEXTORO.UI.CollapsibleSection) {
                TEXTORO.UI.CollapsibleSection.initAll();
            }
        } catch(e) { TEXTORO.error('Failed to init CollapsibleSection: ' + e.message); }
        
        // Modals
        try {
            if (TEXTORO.UI && TEXTORO.UI.Modals) {
                TEXTORO.UI.Modals.init();
            }
        } catch(e) { TEXTORO.error('Failed to init Modals: ' + e.message); }
        
        // NumberSpinners
        try {
            if (TEXTORO.UI && TEXTORO.UI.NumberSpinners) {
                TEXTORO.UI.NumberSpinners.init();
            }
        } catch(e) { TEXTORO.error('Failed to init NumberSpinners: ' + e.message); }
        
        // ContextMenu
        try {
            if (TEXTORO.UI && TEXTORO.UI.ContextMenu) {
                TEXTORO.UI.ContextMenu.init();
            }
        } catch(e) { TEXTORO.error('Failed to init ContextMenu: ' + e.message); }
        
        // CustomSelect
        try {
            if (TEXTORO.UI && TEXTORO.UI.CustomSelect) {
                TEXTORO.UI.CustomSelect.initAll();
            }
        } catch(e) { TEXTORO.error('Failed to init CustomSelect: ' + e.message); }

        // SubBar
        try {
            if (TEXTORO.UI && TEXTORO.UI.SubBar) {
                TEXTORO.UI.SubBar.init();
            }
        } catch(e) { TEXTORO.error('Failed to init SubBar: ' + e.message); }
    }
    
    /**
     * تهيئة اللوحات
     */
    function initPanels() {
        // Typewriter Panel
        try {
            if (TEXTORO.Panels && TEXTORO.Panels.Typewriter) {
                TEXTORO.Panels.Typewriter.init();
            }
        } catch(e) { TEXTORO.error('Failed to init TypewriterPanel: ' + e.message); }
        
        // Box Panel
        try {
            if (TEXTORO.Panels && TEXTORO.Panels.Box) {
                TEXTORO.Panels.Box.init();
            }
        } catch(e) { TEXTORO.error('Failed to init BoxPanel: ' + e.message); }
        
        // Inspector Panel
        try {
            if (TEXTORO.Panels && (TEXTORO.Panels.Inspector || TEXTORO.Panels.Soga)) {
                (TEXTORO.Panels.Inspector || TEXTORO.Panels.Soga).init();
            }
        } catch(e) { TEXTORO.error('Failed to init InspectorPanel: ' + e.message); }
        
        // Markers Panel
        try {
            if (TEXTORO.Panels && TEXTORO.Panels.Markers) {
                TEXTORO.Panels.Markers.init();
            }
        } catch(e) { TEXTORO.error('Failed to init MarkersPanel: ' + e.message); }
        
        // Presets Panel
        try {
            if (TEXTORO.Panels && TEXTORO.Panels.Presets) {
                TEXTORO.Panels.Presets.init();
            }
        } catch(e) { TEXTORO.error('Failed to init PresetsPanel: ' + e.message); }
        
        // Motion Panel
        try {
            if (TEXTORO.Panels && TEXTORO.Panels.Motion) {
                TEXTORO.Panels.Motion.init();
            }
        } catch(e) { TEXTORO.error('Failed to init MotionPanel: ' + e.message); }
        
        // Settings Panel
        try {
            if (TEXTORO.Panels && TEXTORO.Panels.Settings) {
                TEXTORO.Panels.Settings.init();
            }
        } catch(e) { TEXTORO.error('Failed to init SettingsPanel: ' + e.message); }
        
        // MultiLines Panel
        try {
            if (TEXTORO.Panels && TEXTORO.Panels.MultiLines) {
                TEXTORO.Panels.MultiLines.init();
            }
        } catch(e) { TEXTORO.error('Failed to init MultiLinesPanel: ' + e.message); }

        // MOGRT Builder Panel
        try {
            if (TEXTORO.Panels && TEXTORO.Panels.Mogrt) {
                TEXTORO.Panels.Mogrt.init();
            }
        } catch(e) { TEXTORO.error('Failed to init MogrtPanel: ' + e.message); }

        // Sync SubBar after all panels are ready
        try {
            if (TEXTORO.UI && TEXTORO.UI.SubBar) {
                TEXTORO.UI.SubBar.syncAll();
            }
        } catch(e) { TEXTORO.error('Failed to sync SubBar: ' + e.message); }
    }
    
    /**
     * تهيئة Event Listeners العامة
     */
    function initEventListeners() {
        // Keyboard shortcuts
        document.addEventListener('keydown', handleKeyboard);

        // Global unhandled error safety net
        window.addEventListener('error', function(ev) {
            if (TEXTORO.ErrorHandler && typeof TEXTORO.ErrorHandler.logError === 'function') {
                TEXTORO.ErrorHandler.logError('Unhandled UI error: ' + (ev && ev.message ? ev.message : 'Unknown'), ev && ev.error);
            }
        });
        window.addEventListener('unhandledrejection', function(ev) {
            if (TEXTORO.ErrorHandler && typeof TEXTORO.ErrorHandler.logError === 'function') {
                var reason = ev && ev.reason;
                TEXTORO.ErrorHandler.logError('Unhandled Promise rejection', reason instanceof Error ? reason : new Error(String(reason || 'Rejected')));
            }
        });
    }

    /**
     * مزامنة الإصدار في الواجهة من TEXTORO.Config.VERSION
     */
    function syncVersionLabels() {
        var version = 'v' + (TEXTORO.Config && TEXTORO.Config.VERSION ? TEXTORO.Config.VERSION : '0.0.0');
        var badge = document.getElementById('verBadge');
        var about = document.getElementById('aboutVersion');

        if (badge) badge.textContent = version;
        if (about) about.textContent = version;
    }
    
    /**
     * معالجة زر Apply
     */
    function handleApply() {
        var activeTab = TEXTORO.UI.TabManager ? TEXTORO.UI.TabManager.getActiveTab() : 'type';
        
        switch(activeTab) {
            case 'type':
                if (TEXTORO.Panels.Typewriter) TEXTORO.Panels.Typewriter.apply();
                break;
            case 'box':
                if (TEXTORO.Panels.Box) TEXTORO.Panels.Box.apply();
                break;
            case 'motion':
                if (TEXTORO.Panels.Motion) TEXTORO.Panels.Motion.apply();
                break;
            case 'inspector':
            case 'soga':
                if (TEXTORO.Panels.Inspector && typeof TEXTORO.Panels.Inspector.applyChanges === 'function') {
                    TEXTORO.Panels.Inspector.applyChanges();
                }
                break;
            case 'presets':
                if (TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.applySelected === 'function') {
                    TEXTORO.Panels.Presets.applySelected();
                }
                break;
            case 'mogrt':
                if (TEXTORO.Panels.Mogrt && typeof TEXTORO.Panels.Mogrt.pushToEgp === 'function') {
                    TEXTORO.Panels.Mogrt.pushToEgp();
                }
                break;
            default:
                TEXTORO.log('Apply not available for tab: ' + activeTab);
        }
    }
    
    /**
     * معالجة زر Remove
     */
    function handleRemove() {
        var activeTab = TEXTORO.UI.TabManager ? TEXTORO.UI.TabManager.getActiveTab() : 'type';
        
        switch(activeTab) {
            case 'type':
                if (TEXTORO.Panels.Typewriter) {
                    TEXTORO.Panels.Typewriter.remove();
                }
                break;
            case 'box':
                if (TEXTORO.Panels.Box) {
                    TEXTORO.Panels.Box.remove();
                }
                break;
            case 'motion':
                if (TEXTORO.Panels.Motion) {
                    TEXTORO.Panels.Motion.remove();
                }
                break;
            default:
                TEXTORO.log('Remove not available for tab: ' + activeTab);
        }
    }
    
    var TAB_SHORTCUT_ORDER = ['type', 'box', 'presets', 'inspector', 'markers', 'motion', 'mogrt', 'settings'];

    /**
     * معالجة اختصارات لوحة المفاتيح
     */
    function handleKeyboard(e) {
        var modalOpen = !!(TEXTORO.UI && TEXTORO.UI.Modals && typeof TEXTORO.UI.Modals.isAnyOpen === 'function' && TEXTORO.UI.Modals.isAnyOpen());

        // Escape = Close modals
        if (e.key === 'Escape') {
            if (TEXTORO.UI && TEXTORO.UI.Modals) {
                TEXTORO.UI.Modals.closeAll();
            }
            return;
        }

        if (modalOpen) return;

        // Ctrl+1..8 = Switch studio tab
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key >= '1' && e.key <= '8') {
            var tabIdx = parseInt(e.key, 10) - 1;
            var targetTab = TAB_SHORTCUT_ORDER[tabIdx];
            if (targetTab && TEXTORO.UI && TEXTORO.UI.TabManager && typeof TEXTORO.UI.TabManager.switchTo === 'function') {
                e.preventDefault();
                TEXTORO.UI.TabManager.switchTo(targetTab);
            }
            return;
        }

        // Ctrl+F on Presets tab = focus preset search
        if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'f' || e.key === 'F')) {
            if (TEXTORO.UI && TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('presets')) {
                var searchEl = document.getElementById('presetsSearchInput');
                if (searchEl) {
                    e.preventDefault();
                    searchEl.focus();
                    searchEl.select();
                }
            }
            return;
        }

        // Ctrl+Enter = Apply active tab action
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            handleApply();
        }
    }
    
    /**
     * تحميل الإعدادات المحفوظة
     */
    function loadSavedSettings() {
        if (TEXTORO.Panels && TEXTORO.Panels.Settings) {
            TEXTORO.Panels.Settings.loadSettings();
        }
    }
    
    // تشغيل التطبيق عند تحميل DOM
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initApp);
    } else {
        initApp();
    }
    
    // تصدير للاستخدام الخارجي
    window.TEXTORO_Init = initApp;
    
})();
