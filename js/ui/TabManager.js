/**
 * TEXTORO - Tab Manager Module
 * إدارة التبويبات
 * @version 3.3.0
 */

TEXTORO.UI = TEXTORO.UI || {};

TEXTORO.UI.TabManager = (function() {
    'use strict';
    
    var activeTab = 'type';
    var callbacks = [];
    var TAB_LABELS = {
        type: 'TYPE',
        box: 'BOX',
        presets: 'PRESETS',
        inspector: 'INSPECTOR',
        soga: 'INSPECTOR',
        markers: 'MARKERS',
        motion: 'MOTION',
        mogrt: 'MOGRT',
        settings: 'CONFIG'
    };
    
    /**
     * التبديل إلى تبويب
     * @param {string} tabName
     */
    function switchTo(tabName) {
        // Normalize alias for inspector / soga BEFORE checking background rAF cleanup
        var canonicalTab = (tabName === 'soga') ? 'inspector' : tabName;

        // إخفاء أي تلميح نشط فوراً
        if (typeof Tooltip !== 'undefined' && Tooltip.hide) {
            Tooltip.hide();
        } else if (typeof TEXTORO !== 'undefined' && TEXTORO.UI && TEXTORO.UI.Tooltip && TEXTORO.UI.Tooltip.hide) {
            TEXTORO.UI.Tooltip.hide();
        }

        // إيقاف أي حلقات rAF نشطة في تبويبات الخلفية لمنع تسرب CPU/GPU
        if (canonicalTab !== 'presets' && TEXTORO.Panels && TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.stopAnimations === 'function') {
            TEXTORO.Panels.Presets.stopAnimations();
        }
        if (canonicalTab !== 'motion' && TEXTORO.UI && TEXTORO.UI.PhysicsVisualizer && typeof TEXTORO.UI.PhysicsVisualizer.stop === 'function') {
            TEXTORO.UI.PhysicsVisualizer.stop();
        }

        // إخفاء كل التبويبات
        document.querySelectorAll('.tab').forEach(function(t) {
            t.classList.remove('active');
            t.setAttribute('aria-selected', 'false');
        });
        document.querySelectorAll('.panel').forEach(function(p) {
            p.classList.remove('active');
        });

        // إظهار التبويب المطلوب
        var tab = document.querySelector('.tab[data-tab="' + canonicalTab + '"]') || document.querySelector('.tab[data-tab="' + tabName + '"]');
        var panel = document.getElementById('panel-' + canonicalTab) || document.getElementById('panel-' + tabName);
        
        if (tab) {
            tab.classList.add('active');
            tab.setAttribute('aria-selected', 'true');
        }
        if (panel) panel.classList.add('active');
        
        activeTab = canonicalTab;
        
        // حفظ الحالة
        if (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.set === 'function') {
            TEXTORO.State.Manager.set('activeTab', canonicalTab);
        }
        
        // تحديث ActionBar
        if (TEXTORO.UI.ActionBar && TEXTORO.UI.ActionBar.update) {
            TEXTORO.UI.ActionBar.update(canonicalTab);
        }
        
        // تنفيذ إجراءات خاصة بالتبويب
        onTabSwitch(canonicalTab);
        
        // إشعار المستمعين
        callbacks.forEach(function(cb) {
            try { cb(canonicalTab); } catch(e) {
                if (typeof TEXTORO.warn === 'function') TEXTORO.warn('TabManager callback error: ' + e.message);
            }
        });
        
        TEXTORO.log('Switched to tab: ' + (TAB_LABELS[canonicalTab] || TAB_LABELS[tabName] || canonicalTab));
    }
    
    /**
     * إجراءات خاصة عند التبديل
     * @param {string} tabName
     */
    function onTabSwitch(tabName) {
        switch(tabName) {
            case 'type':
                if (TEXTORO.Panels && TEXTORO.Panels.Typewriter && TEXTORO.Panels.Typewriter.syncFromLayer) {
                    TEXTORO.Panels.Typewriter.syncFromLayer();
                }
                if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncTypewriter) {
                    TEXTORO.UI.SubBar.syncTypewriter();
                }
                break;

            case 'box':
                if (TEXTORO.Panels && TEXTORO.Panels.Box && TEXTORO.Panels.Box.syncFromLayer) {
                    TEXTORO.Panels.Box.syncFromLayer();
                }
                if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncBox) {
                    TEXTORO.UI.SubBar.syncBox();
                }
                break;

            case 'markers':
                // تحديث جدول الـ markers
                if (TEXTORO.Panels && TEXTORO.Panels.Markers) {
                    TEXTORO.Panels.Markers.refresh();
                } else if (typeof refreshMarkersTable === 'function') {
                    refreshMarkersTable(true);
                }
                break;
                
            case 'presets':
                if (TEXTORO.Panels && TEXTORO.Panels.Presets) {
                    if (typeof TEXTORO.Panels.Presets.ensureLoaded === 'function') {
                        TEXTORO.Panels.Presets.ensureLoaded();
                    }
                    // إعادة قياس SVG للصناديق التي رُسمت أثناء إخفاء التبويب
                    if (typeof TEXTORO.Panels.Presets.resyncVisibleBoxes === 'function') {
                        requestAnimationFrame(function() {
                            TEXTORO.Panels.Presets.resyncVisibleBoxes();
                        });
                    }
                }
                break;
                
            case 'motion':
                if (TEXTORO.Panels && TEXTORO.Panels.Motion) {
                    if (typeof TEXTORO.Panels.Motion.ensureLoaded === 'function') {
                        TEXTORO.Panels.Motion.ensureLoaded();
                    }
                    // F-01: تحديث عدد الطبقات المحددة لإظهار خيار Multi-layer
                    if (typeof TEXTORO.Panels.Motion.updateLayerCount === 'function') {
                        TEXTORO.Panels.Motion.updateLayerCount();
                    }
                }
                break;

            case 'mogrt':
                if (TEXTORO.Panels && TEXTORO.Panels.Mogrt && typeof TEXTORO.Panels.Mogrt.refresh === 'function') {
                    TEXTORO.Panels.Mogrt.refresh(true);
                }
                break;
                
            case 'inspector':
            case 'soga':
                if (TEXTORO.Panels && TEXTORO.Panels.Inspector) {
                    TEXTORO.Panels.Inspector.refresh();
                } else if (TEXTORO.Panels && TEXTORO.Panels.Soga) {
                    TEXTORO.Panels.Soga.refresh();
                } else if (typeof refreshInspectorPanel === 'function') {
                    refreshInspectorPanel();
                } else if (typeof refreshSogaFromLayer === 'function') {
                    refreshSogaFromLayer();
                }
                if (TEXTORO.UI && TEXTORO.UI.SubBar && TEXTORO.UI.SubBar.syncInspector) {
                    TEXTORO.UI.SubBar.syncInspector();
                }
                break;
                
            case 'settings':
                // تحديث الإعدادات
                if (TEXTORO.Panels && TEXTORO.Panels.Settings && typeof TEXTORO.Panels.Settings.refresh === 'function') {
                    TEXTORO.Panels.Settings.refresh();
                } else if (typeof refreshSettingsPanel === 'function') {
                    refreshSettingsPanel();
                }
                break;
        }
    }
    
    /**
     * استعادة التبويب المحفوظ بعد اكتمال تهيئة اللوحات
     */
    function restoreSavedTab() {
        var saved = 'type';
        if (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.get === 'function') {
            try {
                saved = TEXTORO.State.Manager.get('activeTab', 'type') || 'type';
            } catch(e) {
                saved = 'type';
            }
        }
        switchTo(saved);
    }

    /**
     * تهيئة التبويبات
     * @param {boolean} [deferSwitch] - تأجيل التبديل حتى انتهاء تهيئة اللوحات
     */
    function init(deferSwitch) {
        var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
        tabs.forEach(function(tab, idx) {
            tab.addEventListener('click', function() {
                switchTo(this.dataset.tab);
            });
            tab.addEventListener('keydown', function(e) {
                var targetIdx = -1;
                if (e.key === 'ArrowRight') targetIdx = (idx + 1) % tabs.length;
                else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + tabs.length) % tabs.length;
                else if (e.key === 'Home') targetIdx = 0;
                else if (e.key === 'End') targetIdx = tabs.length - 1;
                if (targetIdx !== -1 && tabs[targetIdx]) {
                    e.preventDefault();
                    tabs[targetIdx].focus();
                    switchTo(tabs[targetIdx].dataset.tab);
                }
            });
        });
        
        if (!deferSwitch) {
            restoreSavedTab();
        }
        
        TEXTORO.log('TabManager initialized');
    }
    
    /**
     * الحصول على التبويب النشط
     * @returns {string}
     */
    function getActive() {
        return activeTab;
    }
    
    /**
     * Alias لـ getActive
     * @returns {string}
     */
    function getActiveTab() {
        return activeTab;
    }
    
    /**
     * الاشتراك في تغيير التبويب
     * @param {Function} callback
     */
    function onChange(callback) {
        if (typeof callback === 'function') {
            callbacks.push(callback);
        }
    }
    
    /**
     * التحقق من أن تبويب معين نشط
     * @param {string} tabName
     * @returns {boolean}
     */
    function isActive(tabName) {
        if ((tabName === 'soga' || tabName === 'inspector') && (activeTab === 'soga' || activeTab === 'inspector')) {
            return true;
        }
        return activeTab === tabName;
    }
    
    // Public API
    return {
        init: init,
        restoreSavedTab: restoreSavedTab,
        switchTo: switchTo,
        getActive: getActive,
        getActiveTab: getActiveTab,
        getTabLabel: function(tabName) {
            return TAB_LABELS[tabName || activeTab] || tabName;
        },
        TAB_LABELS: TAB_LABELS,
        onChange: onChange,
        isActive: isActive
    };
})();

// Legacy aliases moved to js/legacy/aliases.js
