/**
 * TEXTORO - Main Entry Point
 * نقطة الدخول الرئيسية - تهيئة جميع الوحدات
 * @version 1.1.0
 */

(function() {
    'use strict';
    
    /**
     * تهيئة التطبيق عند تحميل الصفحة
     */
    function initApp() {
        TEXTORO.log('=== TEXTORO Initializing ===');
        
        // 1. تهيئة HostBridge أولاً
        TEXTORO.HostBridge.init();
        
        // 2. تحديث FPS من الكومبوزيشن
        updateCompFPS();
        
        // 3. تهيئة UI Components
        initUIComponents();
        
        // 4. تهيئة Panels
        initPanels();

        // 4.5 استعادة التبويب المحفوظ بعد تهيئة جميع اللوحات والمكونات
        if (TEXTORO.UI && TEXTORO.UI.TabManager && typeof TEXTORO.UI.TabManager.restoreSavedTab === 'function') {
            TEXTORO.UI.TabManager.restoreSavedTab();
        }
        
        // 5. تهيئة Event Listeners
        initEventListeners();
        
        // 6. بدء مراقبة التحديد
        if (TEXTORO.State && TEXTORO.State.SelectionMonitor) {
            TEXTORO.State.SelectionMonitor.start();
            
            // Selection change handlers across panels
            TEXTORO.State.SelectionMonitor.onChange(function(data) {
                // إلغاء أي تعديلات حية مؤجلة فوراً عند تغيير الطبقة لمنع الكتابة فوق الطبقة الجديدة
                if (TEXTORO.Panels) {
                    if (TEXTORO.Panels.Typewriter && TEXTORO.Panels.Typewriter.cancelPendingUpdates) TEXTORO.Panels.Typewriter.cancelPendingUpdates();
                    if (TEXTORO.Panels.Box && TEXTORO.Panels.Box.cancelPendingUpdates) TEXTORO.Panels.Box.cancelPendingUpdates();
                    if (TEXTORO.Panels.Inspector && TEXTORO.Panels.Inspector.cancelPendingUpdates) TEXTORO.Panels.Inspector.cancelPendingUpdates();
                }

                // Sync Typewriter panel if active; otherwise clear stale snapshot to avoid cross-layer leak
                if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('type')) {
                    if (TEXTORO.Panels && TEXTORO.Panels.Typewriter && typeof TEXTORO.Panels.Typewriter.syncFromLayer === 'function') {
                        TEXTORO.Panels.Typewriter.syncFromLayer();
                    }
                } else if (TEXTORO.Panels && TEXTORO.Panels.Typewriter && typeof TEXTORO.Panels.Typewriter.clearLayerSnapshot === 'function') {
                    TEXTORO.Panels.Typewriter.clearLayerSnapshot();
                }

                // Sync Box panel if active; otherwise clear stale snapshot
                if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('box')) {
                    if (TEXTORO.Panels && TEXTORO.Panels.Box && typeof TEXTORO.Panels.Box.syncFromLayer === 'function') {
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

                // Refresh MOGRT Builder if active
                if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.isActive('mogrt')) {
                    if (TEXTORO.Panels && TEXTORO.Panels.Mogrt && typeof TEXTORO.Panels.Mogrt.refresh === 'function') {
                        TEXTORO.Panels.Mogrt.refresh(true);
                    }
                }

                // Resync FPS when selection changes
                syncCompFPS(false);
            });

            // F-12: مزامنة FPS عند تبديل التبويبات أيضاً
            if (TEXTORO.UI.TabManager && TEXTORO.UI.TabManager.onChange) {
                TEXTORO.UI.TabManager.onChange(function(activeTab) {
                    syncCompFPS(false);
                    if (TEXTORO.UI && TEXTORO.UI.SubBar) {
                        TEXTORO.UI.SubBar.syncAll();
                    }
                    if (activeTab === 'motion' && TEXTORO.UI && TEXTORO.UI.PhysicsVisualizer) {
                        setTimeout(function() {
                            if (typeof TEXTORO.UI.PhysicsVisualizer.resize === 'function') {
                                TEXTORO.UI.PhysicsVisualizer.resize();
                            } else {
                                TEXTORO.UI.PhysicsVisualizer.render();
                            }
                        }, 50);
                    }
                });
            }
        }
        
        // 7. تحميل الإعدادات المحفوظة
        loadSavedSettings();

        // 8. مزامنة عرض الإصدار من المصدر المركزي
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

        // PhysicsVisualizer
        try {
            if (TEXTORO.UI && TEXTORO.UI.PhysicsVisualizer) {
                TEXTORO.UI.PhysicsVisualizer.init();
            }
        } catch(e) { TEXTORO.error('Failed to init PhysicsVisualizer: ' + e.message); }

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
                if (TEXTORO.Panels.Typewriter) {
                    TEXTORO.Panels.Typewriter.apply();
                }
                break;
            case 'box':
                if (TEXTORO.Panels.Box) {
                    TEXTORO.Panels.Box.apply();
                }
                break;
            case 'motion':
                if (TEXTORO.Panels.Motion) {
                    TEXTORO.Panels.Motion.apply();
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
    
    /**
     * معالجة اختصارات لوحة المفاتيح
     */
    function handleKeyboard(e) {
        // Ctrl+Enter = Apply (معطّل عندما تكون نافذة حوارية مفتوحة)
        if (e.ctrlKey && e.key === 'Enter') {
            if (TEXTORO.UI && TEXTORO.UI.Modals && typeof TEXTORO.UI.Modals.isAnyOpen === 'function' && TEXTORO.UI.Modals.isAnyOpen()) {
                return;
            }
            e.preventDefault();
            handleApply();
        }
        
        // Escape = Close modals
        if (e.key === 'Escape') {
            if (TEXTORO.UI && TEXTORO.UI.Modals) {
                TEXTORO.UI.Modals.closeAll();
            }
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
