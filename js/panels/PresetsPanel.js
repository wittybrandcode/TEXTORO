/**
 * TEXTORO - Presets Panel Module
 * لوحة البريسات
 * @version 1.1.0
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Presets = (function() {
    'use strict';
    
    var cache = [];
    var currentFilter = 'all';
    var activeModuleFilters = [];
    var currentSort = 'name-asc';
    var searchQuery = '';
    var favorites = [];
    var selectedPreset = null;
    var withTypewriter = false;
    var previewLang = 'ltr'; // 'ltr' (EN) | 'rtl' (AR)
    var _loadSeq = 0;
    var _hasLoadedOnce = false;
    var _activeHoverRafs = [];

    function clearActiveHoverAnimations() {
        for (var i = 0; i < _activeHoverRafs.length; i++) {
            cancelAnimationFrame(_activeHoverRafs[i]);
        }
        _activeHoverRafs = [];
    }

    function _trackRaf(id) {
        if (id != null) _activeHoverRafs.push(id);
        return id;
    }

    function _untrackRaf(id) {
        if (id == null) return;
        var idx = _activeHoverRafs.indexOf(id);
        if (idx !== -1) _activeHoverRafs.splice(idx, 1);
    }

    function getPresetKey(preset) {
        if (!preset) return '';
        return String(preset.category || '') + '::' + String(preset.fileName || preset.id || preset.name || '');
    }

    function getLegacyPresetKey(preset) {
        if (!preset) return '';
        return String(preset.fileName || preset.id || preset.name || '');
    }
    
    var elements = {
        container: null,
        searchInput: null,
        searchClear: null,
        sortSelect: null,
        withTypewriterBtn: null,
        previewLangBtn: null
    };
    
    /**
     * تهيئة اللوحة
     */
    function init() {
        elements.container = document.getElementById('presetsListContainer');
        elements.searchInput = document.getElementById('presetsSearchInput');
        elements.searchClear = document.getElementById('presetsSearchClear');
        elements.sortToggle = document.getElementById('presetsSortToggle');
        elements.withTypewriterBtn = document.getElementById('presetsWithTypewriterBtn');
        elements.previewLangBtn = document.getElementById('presetsPreviewLangBtn');
        
        // تحميل المفضلة
        loadFavorites();
        
        // استعادة الإعدادات
        currentFilter = (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.get === 'function') ? TEXTORO.State.Manager.get('presetsFilter', 'all') : 'all';
        activeModuleFilters = (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.get === 'function') ? TEXTORO.State.Manager.get('presetsActiveModules', []) : [];
        if (['type', 'box', 'motion'].indexOf(currentFilter) !== -1 && activeModuleFilters.length === 0) {
            activeModuleFilters = [currentFilter];
            currentFilter = 'modules';
        }
        currentSort = (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.get === 'function') ? TEXTORO.State.Manager.get('presetsSort', 'name-asc') : 'name-asc';
        withTypewriter = (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.get === 'function') ? !!TEXTORO.State.Manager.get('presetsWithTypewriter', false) : false;
        var savedLang = (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.get === 'function') ? TEXTORO.State.Manager.get('presetsPreviewLang', 'ltr') : 'ltr';
        previewLang = (savedLang === 'rtl') ? 'rtl' : 'ltr';

        syncPreviewLangUI();
        if (elements.previewLangBtn) {
            elements.previewLangBtn.addEventListener('click', function() {
                setPreviewLang(previewLang === 'rtl' ? 'ltr' : 'rtl');
            });
        }

        syncWithTypewriterUI();
        if (elements.withTypewriterBtn) {
            elements.withTypewriterBtn.addEventListener('click', function() {
                withTypewriter = !withTypewriter;
                syncWithTypewriterUI();
                if (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.set === 'function') {
                    TEXTORO.State.Manager.set('presetsWithTypewriter', withTypewriter);
                }
                TEXTORO.UI.StatusBar.set(withTypewriter ? 'Box presets: Typewriter ON (Optional)' : 'Box presets: Box Only', '');
            });
        }
        
        syncSortToggleUI();
        
        // ربط أزرار الفلتر (دعم الفلترة المتعددة للوحدات 3-Pillar Multi-Module Filter والبريسات المحفوظة)
        document.querySelectorAll('.filter-btn').forEach(function(btn) {
            btn.addEventListener('click', function() {
                var filterVal = this.dataset.filter;
                handleFilterBtnClick(filterVal);
            });
        });
        
        syncFilterButtonsUI();
        
        // ربط زر التبديل السريع للترتيب A-Z / Z-A
        if (elements.sortToggle) {
            elements.sortToggle.addEventListener('click', function() {
                currentSort = (currentSort === 'name-asc') ? 'name-desc' : 'name-asc';
                syncSortToggleUI();
                if (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.set === 'function') {
                    TEXTORO.State.Manager.set('presetsSort', currentSort);
                }
                TEXTORO.UI.StatusBar.set(currentSort === 'name-asc' ? 'Sorted: Name A-Z' : 'Sorted: Name Z-A', '');
                render();
            });
        }
        
        // ربط البحث المطور
        if (elements.searchInput) {
            var debouncedSearch = TEXTORO.Utils.debounce(function() {
                render();
            }, TEXTORO.Config.TIMING.SEARCH_DEBOUNCE_DELAY);
            
            elements.searchInput.addEventListener('input', function() {
                searchQuery = this.value.toLowerCase().trim();
                if (elements.searchClear) {
                    elements.searchClear.style.display = searchQuery ? 'flex' : 'none';
                }
                debouncedSearch();
            });

            elements.searchInput.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') {
                    this.value = '';
                    searchQuery = '';
                    if (elements.searchClear) elements.searchClear.style.display = 'none';
                    render();
                    this.blur();
                }
            });
        }
        
        if (elements.searchClear) {
            elements.searchClear.addEventListener('click', function() {
                if (elements.searchInput) elements.searchInput.value = '';
                searchQuery = '';
                this.style.display = 'none';
                render();
            });
        }
        
        // زر التحديث
        TEXTORO.Utils.bindClick('presetsRefreshBtn', function() {
            load(true);
        });

        // زر استيراد البريسات
        TEXTORO.Utils.bindClick('btnImportPresets', function() {
            if (TEXTORO.Ops && TEXTORO.Ops.Presets && typeof TEXTORO.Ops.Presets.importPresets === 'function') {
                TEXTORO.Ops.Presets.importPresets();
            }
        });

        // زر تصدير كل البريسات المخصصة
        TEXTORO.Utils.bindClick('btnExportAllPresets', function() {
            if (TEXTORO.Ops && TEXTORO.Ops.Presets && typeof TEXTORO.Ops.Presets.exportAll === 'function') {
                TEXTORO.Ops.Presets.exportAll();
            }
        });
        
        // زر فتح المجلد
        TEXTORO.Utils.bindClick('openPresetsFolderBtn', function() {
            TEXTORO.HostBridge.run('openPresetsFolder', null, function(res) {
                if (res.success) {
                    TEXTORO.UI.StatusBar.success('Folder opened');
                } else {
                    TEXTORO.UI.StatusBar.error('Cannot open folder');
                }
            });
        });
        
        // Lazy load on first tab visit (ensureLoaded triggered by TabManager)
        TEXTORO.log('PresetsPanel initialized');
    }

    function ensureLoaded() {
        if (!_hasLoadedOnce) {
            load(false);
        }
    }

    /**
     * الحصول على وحدات البريست ديناميكياً (Text, Box, Motion)
     */
    function getPresetModules(preset) {
        if (!preset) return [];
        var mods = [];

        // 1. فحص مصفوفة modules الصريحة
        if (Array.isArray(preset.modules) && preset.modules.length > 0) {
            preset.modules.forEach(function(m) {
                var norm = String(m).toLowerCase().trim();
                if (norm === 'typewriter' || norm === 'text') norm = 'type';
                if (norm === 'shape') norm = 'box';
                if (norm === 'kinematics' || norm === 'motion-full') norm = 'motion';
                if (['type', 'box', 'motion'].indexOf(norm) !== -1 && mods.indexOf(norm) === -1) {
                    mods.push(norm);
                }
            });
            if (mods.length > 0) return mods;
        }

        // 2. فحص مصفوفة tags الصريحة
        if (Array.isArray(preset.tags) && preset.tags.length > 0) {
            preset.tags.forEach(function(t) {
                var norm = String(t).toLowerCase().trim();
                if (norm === 'typewriter' || norm === 'text') norm = 'type';
                if (norm === 'shape') norm = 'box';
                if (norm === 'kinematics' || norm === 'motion-full') norm = 'motion';
                if (['type', 'box', 'motion'].indexOf(norm) !== -1 && mods.indexOf(norm) === -1) {
                    mods.push(norm);
                }
            });
            if (mods.length > 0) return mods;
        }

        // 3. فحص بنية قيم البريست (Values Inspection)
        var vals = preset.values || {};
        var hasTypeVal = vals.type && typeof vals.type === 'object' && Object.keys(vals.type).length > 0;
        var hasBoxVal = vals.box && typeof vals.box === 'object' && Object.keys(vals.box).length > 0;
        var hasMotionVal = vals.motion && typeof vals.motion === 'object' && Object.keys(vals.motion).length > 0;

        if (hasTypeVal) mods.push('type');
        if (hasBoxVal) mods.push('box');
        if (hasMotionVal) mods.push('motion');
        if (mods.length > 0) return mods;

        // 4. Fallback حسب الفئة
        var cat = String(preset.category || '').toLowerCase().trim();
        if (cat === 'toro' || cat === 'templates') {
            return ['type', 'box', 'motion'];
        }
        if (cat === 'mix' || cat === 'compound') {
            return ['type', 'box'];
        }
        if (cat === 'type' || cat === 'typewriter') {
            return ['type'];
        }
        if (cat === 'box' || cat === 'shape') {
            return ['box'];
        }
        if (cat === 'motion' || cat === 'motion-full') {
            return ['motion'];
        }

        return ['type'];
    }

    function syncPreviewLangUI() {
        if (!elements.previewLangBtn) return;
        var isAr = (previewLang === 'rtl');
        elements.previewLangBtn.textContent = isAr ? '\u0639' : 'EN';
        elements.previewLangBtn.classList.toggle('active', isAr);
        elements.previewLangBtn.setAttribute('aria-pressed', isAr ? 'true' : 'false');
        elements.previewLangBtn.title = isAr
            ? 'Preview & New-Layer Language: Arabic (RTL) — click for English (LTR)'
            : 'Preview & New-Layer Language: English (LTR) — click for Arabic (RTL)';
    }

    function setPreviewLang(lang) {
        previewLang = (lang === 'rtl') ? 'rtl' : 'ltr';
        syncPreviewLangUI();
        if (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.set === 'function') {
            TEXTORO.State.Manager.set('presetsPreviewLang', previewLang);
        }
        TEXTORO.UI.StatusBar.set(
            previewLang === 'rtl'
                ? 'Presets preview & new layers: Arabic (RTL)'
                : 'Presets preview & new layers: English (LTR)',
            ''
        );
        render();
    }

    function syncWithTypewriterUI() {
        if (!elements.withTypewriterBtn) return;
        elements.withTypewriterBtn.classList.toggle('active', !!withTypewriter);
        elements.withTypewriterBtn.setAttribute('aria-pressed', withTypewriter ? 'true' : 'false');
    }

    /**
     * مزامنة حالة زر الترتيب بصرياً
     */
    function syncSortToggleUI() {
        if (!elements.sortToggle) return;
        var isAsc = (currentSort === 'name-asc');
        elements.sortToggle.innerHTML = isAsc 
            ? '<i class="ph-bold ph-sort-ascending"></i>' 
            : '<i class="ph-bold ph-sort-descending"></i>';
        elements.sortToggle.title = isAsc 
            ? 'Sort: Name A-Z (click for Z-A)' 
            : 'Sort: Name Z-A (click for A-Z)';
        elements.sortToggle.classList.toggle('active', !isAsc);
    }

    /**
     * تحديث أزرار الفلتر بصرياً
     */
    function syncFilterButtonsUI() {
        var allBtn = document.querySelector('.filter-btn[data-filter="all"]');
        var favBtn = document.querySelector('.filter-btn[data-filter="favorites"]');
        var customBtn = document.querySelector('.filter-btn[data-filter="custom"]');
        var typeBtn = document.querySelector('.filter-btn[data-filter="type"]');
        var boxBtn = document.querySelector('.filter-btn[data-filter="box"]');
        var motionBtn = document.querySelector('.filter-btn[data-filter="motion"]');

        if (currentFilter === 'all') {
            if (allBtn) allBtn.classList.add('active');
            if (favBtn) favBtn.classList.remove('active');
            if (customBtn) customBtn.classList.remove('active');
            if (typeBtn) typeBtn.classList.remove('active');
            if (boxBtn) boxBtn.classList.remove('active');
            if (motionBtn) motionBtn.classList.remove('active');
        } else if (currentFilter === 'favorites') {
            if (allBtn) allBtn.classList.remove('active');
            if (favBtn) favBtn.classList.add('active');
            if (customBtn) customBtn.classList.remove('active');
            if (typeBtn) typeBtn.classList.remove('active');
            if (boxBtn) boxBtn.classList.remove('active');
            if (motionBtn) motionBtn.classList.remove('active');
        } else if (currentFilter === 'custom') {
            if (allBtn) allBtn.classList.remove('active');
            if (favBtn) favBtn.classList.remove('active');
            if (customBtn) customBtn.classList.add('active');
            if (typeBtn) typeBtn.classList.remove('active');
            if (boxBtn) boxBtn.classList.remove('active');
            if (motionBtn) motionBtn.classList.remove('active');
        } else {
            if (allBtn) allBtn.classList.remove('active');
            if (favBtn) favBtn.classList.remove('active');
            if (customBtn) customBtn.classList.remove('active');
            if (typeBtn) typeBtn.classList.toggle('active', activeModuleFilters.indexOf('type') !== -1);
            if (boxBtn) boxBtn.classList.toggle('active', activeModuleFilters.indexOf('box') !== -1);
            if (motionBtn) motionBtn.classList.toggle('active', activeModuleFilters.indexOf('motion') !== -1);
        }
    }

    /**
     * معالجة النقر على أزرار الفلتر المتعددة
     */
    function handleFilterBtnClick(filterVal) {
        if (filterVal === 'all') {
            currentFilter = 'all';
            activeModuleFilters = [];
        } else if (filterVal === 'favorites') {
            currentFilter = 'favorites';
            activeModuleFilters = [];
        } else if (filterVal === 'custom') {
            currentFilter = 'custom';
            activeModuleFilters = [];
        } else if (filterVal === 'type' || filterVal === 'box' || filterVal === 'motion') {
            var idx = activeModuleFilters.indexOf(filterVal);
            if (idx > -1) {
                activeModuleFilters.splice(idx, 1);
            } else {
                activeModuleFilters.push(filterVal);
            }

            if (activeModuleFilters.length === 0) {
                currentFilter = 'all';
            } else {
                currentFilter = 'modules';
            }
        }

        syncFilterButtonsUI();

        if (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.set === 'function') {
            TEXTORO.State.Manager.set('presetsFilter', currentFilter);
            TEXTORO.State.Manager.set('presetsActiveModules', activeModuleFilters);
        }

        render();
    }
    
    /**
     * تحميل المفضلة من localStorage
     */
    function loadFavorites() {
        if (TEXTORO.State && TEXTORO.State.Manager) {
            favorites = TEXTORO.State.Manager.get('favorites', []);
        } else {
            try {
                var stored = localStorage.getItem('textoro_favorites');
                favorites = stored ? JSON.parse(stored) : [];
            } catch(e) {
                favorites = [];
            }
        }
    }
    
    /**
     * حفظ المفضلة
     */
    function saveFavorites() {
        if (TEXTORO.State && TEXTORO.State.Manager) {
            TEXTORO.State.Manager.set('favorites', favorites);
        } else {
            try {
                localStorage.setItem('textoro_favorites', JSON.stringify(favorites));
            } catch(e) {
                TEXTORO.error('Error saving favorites');
            }
        }
    }
    
    /**
     * التحقق من المفضلة
     */
    function isFavorite(preset) {
        var key = getPresetKey(preset);
        var legacyKey = getLegacyPresetKey(preset);
        return favorites.indexOf(key) > -1 || (legacyKey !== '' && favorites.indexOf(legacyKey) > -1);
    }
    
    /**
     * تبديل المفضلة
     */
    function toggleFavorite(preset) {
        var key = getPresetKey(preset);
        var legacyKey = getLegacyPresetKey(preset);
        var idx = favorites.indexOf(key);
        var legacyIdx = legacyKey ? favorites.indexOf(legacyKey) : -1;
        var nowFav = false;
        if (idx > -1 || legacyIdx > -1) {
            if (idx > -1) favorites.splice(idx, 1);
            var legIdxAfter = legacyKey ? favorites.indexOf(legacyKey) : -1;
            if (legIdxAfter > -1) favorites.splice(legIdxAfter, 1);
            nowFav = false;
        } else {
            favorites.push(key);
            nowFav = true;
        }
        saveFavorites();
        if (currentFilter === 'favorites' || currentSort === 'favorites') {
            render();
            return;
        }
        // In-place DOM update: avoids destroying & rebuilding all preset cards + SVG previews
        if (elements.container) {
            var cards = elements.container.querySelectorAll('.preset-item');
            for (var ci = 0; ci < cards.length; ci++) {
                if (cards[ci].dataset && cards[ci].dataset.key === key) {
                    var favBtn = cards[ci].querySelector('.preset-fav-btn');
                    if (favBtn) {
                        favBtn.classList.toggle('active', nowFav);
                        favBtn.title = nowFav ? 'Remove from favorites' : 'Add to favorites';
                    }
                    break;
                }
            }
        }
    }
    
    /**
     * تحميل البريسات (رحلة واحدة عبر getAllPresets لتقليل حمل ExtendScript)
     */
    function _selectPresetTargetInDOM(selectTargetName) {
        if (!selectTargetName || !elements.container) return;
        var targetEl = null;
        var items = elements.container.querySelectorAll('.preset-item');
        for (var it = 0; it < items.length; it++) {
            var pName = items[it].querySelector('.preset-name');
            if (pName && pName.textContent.trim().indexOf(selectTargetName) !== -1) {
                targetEl = items[it];
                break;
            }
        }
        if (targetEl) {
            items.forEach(function(el) { el.classList.remove('selected'); });
            targetEl.classList.add('selected');
            var tKey = targetEl.dataset.key;
            selectedPreset = cache.find(function(p) { return getPresetKey(p) === tKey; }) || selectedPreset;
            try { targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(e) {}
        }
    }

    function _renderPresetsLoadError(msg) {
        if (!elements.container) return;
        elements.container.textContent = '';
        var errBox = document.createElement('div');
        errBox.className = 'presets-loading';
        var errIcon = document.createElement('i');
        errIcon.className = 'ph-bold ph-warning';
        var errP = document.createElement('p');
        errP.appendChild(document.createTextNode('Failed to load presets'));
        errP.appendChild(document.createElement('br'));
        var errSmall = document.createElement('small');
        errSmall.textContent = String(msg || 'Unknown error');
        errP.appendChild(errSmall);
        var retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'ab ab-s';
        retryBtn.textContent = 'Retry';
        retryBtn.addEventListener('click', function() { load(true); });
        errBox.appendChild(errIcon);
        errBox.appendChild(errP);
        errBox.appendChild(retryBtn);
        elements.container.appendChild(errBox);
    }

    function load(forceReload, selectTargetName) {
        if (!elements.container) {
            elements.container = document.getElementById('presetsListContainer');
        }
        if (!elements.container) return;

        _hasLoadedOnce = true;
        var mySeq = ++_loadSeq;
        clearActiveHoverAnimations();
        elements.container.innerHTML = '<div class="presets-loading"><i class="ph-bold ph-spinner ph-spin"></i><p>Loading...</p></div>';

        TEXTORO.HostBridge.run('getAllPresets', { forceReload: forceReload || false }, function(res) {
            if (mySeq !== _loadSeq) return;
            if (res && res.success && res.data && Array.isArray(res.data.presets)) {
                cache = res.data.presets;
                render();
                _selectPresetTargetInDOM(selectTargetName);
                if (forceReload) {
                    TEXTORO.UI.StatusBar.success('Presets refreshed!');
                }
                return;
            }

            // Fallback آمن إذا لم يستجب getAllPresets
            var errMsg = (res && res.error) || 'Unknown error';
            TEXTORO.error('[PresetsPanel] getAllPresets failed: ' + errMsg);
            TEXTORO.UI.StatusBar.error('Presets failed to load: ' + errMsg);
            _renderPresetsLoadError(errMsg);
        });
    }
    
    /**
     * ترتيب البريسات
     */
    function sortPresets(presets, sortType) {
        var sorted = presets.slice();
        
        switch(sortType) {
            case 'name-asc':
                sorted.sort(function(a, b) {
                    return String((a && a.name) || '').toLowerCase().localeCompare(String((b && b.name) || '').toLowerCase());
                });
                break;
            case 'name-desc':
                sorted.sort(function(a, b) {
                    return String((b && b.name) || '').toLowerCase().localeCompare(String((a && a.name) || '').toLowerCase());
                });
                break;
            case 'category':
                sorted.sort(function(a, b) {
                    var catOrder = ['type', 'box', 'motion', 'compound', 'templates'];
                    var aNorm = (a.category === 'toro') ? 'templates' : (a.category === 'mix' ? 'compound' : (a.category === 'motion-full' ? 'motion' : a.category));
                    var bNorm = (b.category === 'toro') ? 'templates' : (b.category === 'mix' ? 'compound' : (b.category === 'motion-full' ? 'motion' : b.category));
                    var aIdx = catOrder.indexOf(aNorm);
                    var bIdx = catOrder.indexOf(bNorm);
                    if (aIdx !== -1 && bIdx !== -1 && aIdx !== bIdx) return aIdx - bIdx;
                    return String((a && a.name) || '').toLowerCase().localeCompare(String((b && b.name) || '').toLowerCase());
                });
                break;
            case 'favorites':
                sorted.sort(function(a, b) {
                    var aFav = isFavorite(a) ? 0 : 1;
                    var bFav = isFavorite(b) ? 0 : 1;
                    if (aFav !== bFav) return aFav - bFav;
                    return String((a && a.name) || '').toLowerCase().localeCompare(String((b && b.name) || '').toLowerCase());
                });
                break;
        }
        
        return sorted;
    }
    
    /**
     * عرض البريسات
     */
    function render() {
        if (!elements.container) return;
        clearActiveHoverAnimations();
        
        // فلترة
        var filtered = cache.filter(function(preset) {
            if (currentFilter === 'favorites') {
                return isFavorite(preset);
            }
            if (currentFilter === 'custom') {
                return !preset.builtin;
            }
            if (currentFilter === 'modules' && activeModuleFilters.length > 0) {
                var pMods = getPresetModules(preset);
                var matchesAll = activeModuleFilters.every(function(m) {
                    return pMods.indexOf(m) !== -1;
                });
                if (!matchesAll) return false;
            } else if (currentFilter !== 'all') {
                var pMods = getPresetModules(preset);
                if (pMods.indexOf(currentFilter) === -1) return false;
            }
            if (searchQuery) {
                var q = searchQuery;
                var matchName = (preset.name || '').toLowerCase().indexOf(q) !== -1;
                var matchCat = (preset.category || '').toLowerCase().indexOf(q) !== -1;
                var iconStr = (preset.faIcon || preset.icon || '').toLowerCase();
                var matchIcon = iconStr.indexOf(q) !== -1;
                var matchMods = getPresetModules(preset).some(function(m) { return m.indexOf(q) !== -1; });
                var matchTags = Array.isArray(preset.tags) && preset.tags.some(function(t) { return String(t).toLowerCase().indexOf(q) !== -1; });
                var matchSaved = (!preset.builtin && q.length >= 3 && ('saved'.indexOf(q) === 0 || 'custom'.indexOf(q) === 0 || 'user'.indexOf(q) === 0));
                var matchFav = (isFavorite(preset) && q.length >= 3 && 'favorite'.indexOf(q) === 0);
                if (!matchName && !matchCat && !matchIcon && !matchMods && !matchTags && !matchSaved && !matchFav) {
                    return false;
                }
            }
            return true;
        });
        
        // ترتيب
        filtered = sortPresets(filtered, currentSort);
        
        elements.container.textContent = '';
        
        if (filtered.length === 0) {
            var emptyMsg = currentFilter === 'favorites'
                ? 'No favorite presets yet. Click ⭐ to add.'
                : (currentFilter === 'custom'
                    ? 'No saved presets yet. Click [+] to save a new preset from layer.'
                    : (searchQuery
                        ? 'No presets match "' + String(searchQuery) + '"'
                        : 'No presets in this category'));
            var emptyDiv = document.createElement('div');
            emptyDiv.className = 'presets-empty';
            var emptyIco = document.createElement('i');
            emptyIco.className = 'ph-bold ph-package';
            var emptyP = document.createElement('p');
            emptyP.textContent = emptyMsg;
            emptyDiv.appendChild(emptyIco);
            emptyDiv.appendChild(emptyP);
            elements.container.appendChild(emptyDiv);
            return;
        }
        
        var frag = document.createDocumentFragment();
        filtered.forEach(function(preset) {
            var item = createPresetItem(preset);
            frag.appendChild(item);
        });
        elements.container.appendChild(frag);
    }
    
    /**
     * Typewriter WYSIWYG Animation Controller (rAF + real Easing / Blur / Reverse / Word Mode + dynamic SVG sync)
     */
    function _cancelElRaf(el, prop) {
        if (el && el[prop]) {
            cancelAnimationFrame(el[prop]);
            _untrackRaf(el[prop]);
            el[prop] = null;
        }
    }

    function playTypewriterHover(textEl, fullText, typeVals, onStep) {
        if (!textEl) return;
        _cancelElRaf(textEl, '_twRaf');

        typeVals = typeVals || {};
        var isWordMode = !!typeVals.wordMode;
        var isReverse = !!(typeVals.twReverse || typeVals.reverse);
        var eType = (typeVals.easingType != null) ? Number(typeVals.easingType) : 1;
        var eStr = (typeVals.easingStrength != null) ? Number(typeVals.easingStrength) : 100;
        var blurPx = (typeVals.typeBlur != null && typeVals.typeBlur > 0) ? Math.min(12, typeVals.typeBlur * 0.25) : 0;

        var rawDur = (typeVals.inStart != null && typeVals.inEnd != null && typeVals.inEnd > typeVals.inStart)
            ? (typeVals.inEnd - typeVals.inStart) : 0.9;
        var durMs = Math.max(350, Math.min(1800, rawDur * 550));
        var units = isWordMode ? fullText.split(' ') : fullText.split('');
        var total = units.length;
        var startTs = null;
        var lastCount = -1;

        function step(ts) {
            _untrackRaf(textEl._twRaf);
            if (startTs === null) startTs = ts;
            var tNorm = Math.min(1, (ts - startTs) / durMs);
            var rawEase = (typeof window !== 'undefined' && typeof window.easeVal === 'function')
                ? window.easeVal(tNorm, eType)
                : tNorm;
            var strFrac = Math.max(0, Math.min(1, eStr / 100));
            var p = tNorm + (rawEase - tNorm) * strFrac;
            p = Math.max(0, Math.min(1, p));

            var count = isReverse
                ? Math.max(0, Math.round(total * (1 - p)))
                : Math.min(total, Math.round(total * p));
            if (count !== lastCount) {
                lastCount = count;
                textEl.textContent = isWordMode ? units.slice(0, count).join(' ') : units.slice(0, count).join('');
                if (typeof onStep === 'function') onStep();
            }

            if (blurPx > 0) {
                var curB = isReverse ? (blurPx * p) : (blurPx * (1 - p));
                textEl.style.filter = curB > 0.15 ? ('blur(' + curB.toFixed(1) + 'px)') : '';
            }

            if (tNorm < 1) {
                textEl._twRaf = _trackRaf(requestAnimationFrame(step));
            } else {
                textEl._twRaf = null;
                textEl.style.filter = '';
            }
        }
        textEl._twRaf = _trackRaf(requestAnimationFrame(step));
    }

    function stopTypewriterHover(textEl, fullText, onStep) {
        if (!textEl) return;
        _cancelElRaf(textEl, '_twRaf');
        textEl.textContent = fullText;
        textEl.style.filter = '';
        if (typeof onStep === 'function') onStep();
    }

    /**
     * Helper to parse color values from preset
     */
    function parsePresetColor(c, defaultR, defaultG, defaultB) {
        if (Array.isArray(c)) {
            return [
                Math.round((c[0] != null ? c[0] : defaultR) * 255),
                Math.round((c[1] != null ? c[1] : defaultG) * 255),
                Math.round((c[2] != null ? c[2] : defaultB) * 255)
            ];
        }
        if (typeof c === 'string' && c.indexOf('#') === 0) {
            var rgb = (TEXTORO.Utils && typeof TEXTORO.Utils.hexToRgb === 'function') ? TEXTORO.Utils.hexToRgb(c) : [1, 1, 1];
            return [Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255)];
        }
        return [defaultR, defaultG, defaultB];
    }

    /**
     * Build SVG rounded rectangle path with CSS-clamped independent 4 corners
     */
    function _buildSvgRoundedRectPath(x, y, w, h, rtl, rtr, rbr, rbl) {
        if (w <= 0 || h <= 0) return '';
        var s = 1;
        if (rtl + rtr > w) s = Math.min(s, w / (rtl + rtr));
        if (rbl + rbr > w) s = Math.min(s, w / (rbl + rbr));
        if (rtl + rbl > h) s = Math.min(s, h / (rtl + rbl));
        if (rtr + rbr > h) s = Math.min(s, h / (rtr + rbr));
        rtl = Math.max(0, rtl * s);
        rtr = Math.max(0, rtr * s);
        rbr = Math.max(0, rbr * s);
        rbl = Math.max(0, rbl * s);
        var x2 = x + w, y2 = y + h;
        return 'M ' + (x + rtl).toFixed(2) + ' ' + y.toFixed(2) +
            ' L ' + (x2 - rtr).toFixed(2) + ' ' + y.toFixed(2) +
            (rtr > 0 ? (' A ' + rtr.toFixed(2) + ' ' + rtr.toFixed(2) + ' 0 0 1 ' + x2.toFixed(2) + ' ' + (y + rtr).toFixed(2)) : '') +
            ' L ' + x2.toFixed(2) + ' ' + (y2 - rbr).toFixed(2) +
            (rbr > 0 ? (' A ' + rbr.toFixed(2) + ' ' + rbr.toFixed(2) + ' 0 0 1 ' + (x2 - rbr).toFixed(2) + ' ' + y2.toFixed(2)) : '') +
            ' L ' + (x + rbl).toFixed(2) + ' ' + y2.toFixed(2) +
            (rbl > 0 ? (' A ' + rbl.toFixed(2) + ' ' + rbl.toFixed(2) + ' 0 0 1 ' + x.toFixed(2) + ' ' + (y2 - rbl).toFixed(2)) : '') +
            ' L ' + x.toFixed(2) + ' ' + (y + rtl).toFixed(2) +
            (rtl > 0 ? (' A ' + rtl.toFixed(2) + ' ' + rtl.toFixed(2) + ' 0 0 1 ' + (x + rtl).toFixed(2) + ' ' + y.toFixed(2)) : '') +
            ' Z';
    }

    function _renderSvgBoxGeometry(svgEl, w, h, vals) {
        var SVG_NS = 'http://www.w3.org/2000/svg';
        svgEl.textContent = '';
        if (w <= 0 || h <= 0) return;

        var scaleRad = 0.42;
        var po = (vals.pathOffset != null) ? Number(vals.pathOffset) * scaleRad : 0;
        var fw = Math.max(0, w + 2 * po);
        var fh = Math.max(0, h + 2 * po);
        var fx = (w - fw) / 2;
        var fy = (h - fh) / 2;

        // Pre-clamp raw corner radii to base (w, h) BEFORE applying Path Offset (matches AE strokePath.js)
        var rawTL, rawTR, rawBR, rawBL;
        if (vals.cornerFullRound === true) {
            var pillR = Math.min(w, h) / 2;
            rawTL = rawTR = rawBR = rawBL = pillR;
        } else if (vals.use4Corners) {
            rawTL = Math.max(0, (vals.cornerTL != null ? Number(vals.cornerTL) : 0) * scaleRad);
            rawTR = Math.max(0, (vals.cornerTR != null ? Number(vals.cornerTR) : 0) * scaleRad);
            rawBR = Math.max(0, (vals.cornerBR != null ? Number(vals.cornerBR) : 0) * scaleRad);
            rawBL = Math.max(0, (vals.cornerBL != null ? Number(vals.cornerBL) : 0) * scaleRad);
        } else {
            var uRaw = Math.max(0, (vals.cornerRadius != null ? Number(vals.cornerRadius) : 0) * scaleRad);
            rawTL = rawTR = rawBR = rawBL = uRaw;
        }
        var preK = 1;
        if (rawTL + rawTR > w && rawTL + rawTR > 0) preK = Math.min(preK, w / (rawTL + rawTR));
        if (rawBL + rawBR > w && rawBL + rawBR > 0) preK = Math.min(preK, w / (rawBL + rawBR));
        if (rawTL + rawBL > h && rawTL + rawBL > 0) preK = Math.min(preK, h / (rawTL + rawBL));
        if (rawTR + rawBR > h && rawTR + rawBR > 0) preK = Math.min(preK, h / (rawTR + rawBR));
        rawTL *= preK; rawTR *= preK; rawBR *= preK; rawBL *= preK;

        var rTL = (rawTL > 0) ? Math.max(0, rawTL + po) : 0;
        var rTR = (rawTR > 0) ? Math.max(0, rawTR + po) : 0;
        var rBR = (rawBR > 0) ? Math.max(0, rawBR + po) : 0;
        var rBL = (rawBL > 0) ? Math.max(0, rawBL + po) : 0;

        svgEl.setAttribute('viewBox', '0 0 ' + w.toFixed(1) + ' ' + h.toFixed(1));

        // 1. Fill Layer
        var rgb = parsePresetColor(vals.fillColor, 20, 20, 28);
        var fillOp = (vals.fillOpacity != null) ? Math.max(0, Math.min(100, Number(vals.fillOpacity))) / 100 : 0.85;
        if (fw > 0 && fh > 0 && fillOp > 0.02) {
            var fillPath = document.createElementNS(SVG_NS, 'path');
            fillPath.setAttribute('d', _buildSvgRoundedRectPath(fx, fy, fw, fh, rTL, rTR, rBR, rBL));
            fillPath.setAttribute('fill', 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + fillOp.toFixed(3) + ')');
            svgEl.appendChild(fillPath);
        }

        // 2. Stroke Layer (Sequential Path Offset -> Fill Collapse -> Clamped Align + Sides + Dash/Trim + Cap/Join)
        var rawSw = (vals.strokeWidth != null) ? Math.max(0, Number(vals.strokeWidth)) : 0;
        var sw = rawSw > 0 ? Math.min(10, Math.max(1.2, rawSw * 0.55)) : 0;
        var sOp = (vals.strokeOpacity != null) ? Math.max(0, Math.min(100, Number(vals.strokeOpacity))) / 100 : 1;
        var sT = (vals.strokeTop !== false);
        var sR = (vals.strokeRight !== false);
        var sB = (vals.strokeBottom !== false);
        var sL = (vals.strokeLeft !== false);
        var hasAnySide = sT || sR || sB || sL;

        if (fw > 0 && fh > 0 && sw > 0 && sOp > 0.02 && hasAnySide) {
            var sAlign = (vals.strokeAlign != null) ? Math.round(Number(vals.strokeAlign)) : 0;
            var effSw = (sAlign === 1) ? Math.min(sw, Math.min(fw, fh)) : sw;
            var shift = (sAlign === 1) ? (-effSw / 2) : ((sAlign === 2) ? (effSw / 2) : 0);
            var allSides = (sT && sR && sB && sL);
            var sx = fx - ((allSides || sL) ? shift : 0);
            var sxEnd = fx + fw + ((allSides || sR) ? shift : 0);
            var sy = fy - ((allSides || sT) ? shift : 0);
            var syEnd = fy + fh + ((allSides || sB) ? shift : 0);
            var swW = Math.max(0, sxEnd - sx);
            var swH = Math.max(0, syEnd - sy);
            var srTL = (rTL > 0) ? Math.max(0, rTL + shift) : 0;
            var srTR = (rTR > 0) ? Math.max(0, rTR + shift) : 0;
            var srBR = (rBR > 0) ? Math.max(0, rBR + shift) : 0;
            var srBL = (rBL > 0) ? Math.max(0, rBL + shift) : 0;

            var sRgb = parsePresetColor(vals.strokeColor, 255, 255, 255);
            var sCol = 'rgba(' + sRgb[0] + ',' + sRgb[1] + ',' + sRgb[2] + ',' + sOp.toFixed(3) + ')';
            var capMap = { 1: 'butt', 2: 'round', 3: 'square' };
            var joinMap = { 1: 'miter', 2: 'round', 3: 'bevel' };
            var lineCap = capMap[Math.round(vals.strokeCap || 1)] || 'butt';
            var lineJoin = joinMap[Math.round(vals.strokeJoin || 1)] || 'miter';

            var pathsD = [];
            if (sT && sR && sB && sL) {
                pathsD.push(_buildSvgRoundedRectPath(sx, sy, swW, swH, srTL, srTR, srBR, srBL));
            } else {
                var sx2 = sx + swW, sy2 = sy + swH;
                var clampS = 1;
                if (srTL + srTR > swW && srTL + srTR > 0) clampS = Math.min(clampS, swW / (srTL + srTR));
                if (srBL + srBR > swW && srBL + srBR > 0) clampS = Math.min(clampS, swW / (srBL + srBR));
                if (srTL + srBL > swH && srTL + srBL > 0) clampS = Math.min(clampS, swH / (srTL + srBL));
                if (srTR + srBR > swH && srTR + srBR > 0) clampS = Math.min(clampS, swH / (srTR + srBR));
                srTL *= clampS; srTR *= clampS; srBR *= clampS; srBL *= clampS;
                // Build continuous SVG subpaths with true corner arcs when adjacent sides meet (matches AE strokePath.js)
                var sides = [sT, sR, sB, sL];
                var runs = [];
                if ((sT && sB && !sR && !sL) || (sR && sL && !sT && !sB)) {
                    if (sT) { runs.push([0]); runs.push([2]); }
                    else { runs.push([1]); runs.push([3]); }
                } else {
                    var startSide = 0;
                    for (var si = 0; si < 4; si++) {
                        if (sides[si] && !sides[(si + 3) % 4]) { startSide = si; break; }
                    }
                    var run = [];
                    for (var stepS = 0; stepS < 4; stepS++) {
                        var curS = (startSide + stepS) % 4;
                        if (sides[curS]) run.push(curS);
                        else if (run.length > 0) break;
                    }
                    if (run.length > 0) runs.push(run);
                }
                for (var ri = 0; ri < runs.length; ri++) {
                    var rSides = runs[ri];
                    var segD = '';
                    for (var k = 0; k < rSides.length; k++) {
                        var sid = rSides[k];
                        var hasPrev = (k > 0);
                        var hasNext = (k < rSides.length - 1);
                        if (sid === 0) {
                            var xA = sx + (hasPrev ? srTL : (srTL > 0 && srTL + srBL >= swH - 0.1 ? srTL * 0.293 : srTL));
                            var xB = sx2 - (hasNext ? srTR : (srTR > 0 && srTR + srBR >= swH - 0.1 ? srTR * 0.293 : srTR));
                            segD += (k === 0 ? ('M ' + xA.toFixed(2) + ' ' + sy.toFixed(2)) : (' A ' + srTL.toFixed(2) + ' ' + srTL.toFixed(2) + ' 0 0 1 ' + (sx + srTL).toFixed(2) + ' ' + sy.toFixed(2))) +
                                ' L ' + xB.toFixed(2) + ' ' + sy.toFixed(2);
                        } else if (sid === 1) {
                            var yA = sy + (hasPrev ? srTR : 0);
                            var yB = sy2 - (hasNext ? srBR : 0);
                            if (k === 0) segD += 'M ' + sx2.toFixed(2) + ' ' + (sy + srTR).toFixed(2) + ' L ' + sx2.toFixed(2) + ' ' + Math.max(sy + srTR + 0.5, sy2 - srBR).toFixed(2);
                            else segD += (srTR > 0 ? (' A ' + srTR.toFixed(2) + ' ' + srTR.toFixed(2) + ' 0 0 1 ' + sx2.toFixed(2) + ' ' + (sy + srTR).toFixed(2)) : '') +
                                ' L ' + sx2.toFixed(2) + ' ' + (hasNext ? (sy2 - srBR) : yB).toFixed(2);
                        } else if (sid === 2) {
                            var xC = sx2 - (hasPrev ? srBR : srBR);
                            var xD = sx + (hasNext ? srBL : srBL);
                            if (k === 0) segD += 'M ' + xC.toFixed(2) + ' ' + sy2.toFixed(2) + ' L ' + xD.toFixed(2) + ' ' + sy2.toFixed(2);
                            else segD += (srBR > 0 ? (' A ' + srBR.toFixed(2) + ' ' + srBR.toFixed(2) + ' 0 0 1 ' + (sx2 - srBR).toFixed(2) + ' ' + sy2.toFixed(2)) : '') +
                                ' L ' + xD.toFixed(2) + ' ' + sy2.toFixed(2);
                        } else if (sid === 3) {
                            var yC = sy2 - (hasPrev ? srBL : 0);
                            var yD = sy + (hasNext ? srTL : 0);
                            if (k === 0) segD += 'M ' + sx.toFixed(2) + ' ' + (sy2 - srBL).toFixed(2) + ' L ' + sx.toFixed(2) + ' ' + Math.min(sy2 - srBL - 0.5, sy + srTL).toFixed(2);
                            else segD += (srBL > 0 ? (' A ' + srBL.toFixed(2) + ' ' + srBL.toFixed(2) + ' 0 0 1 ' + sx.toFixed(2) + ' ' + (sy2 - srBL).toFixed(2)) : '') +
                                ' L ' + sx.toFixed(2) + ' ' + (hasNext ? (sy + srTL) : yD).toFixed(2);
                        }
                    }
                    if (segD) pathsD.push(segD);
                }
            }

            var tStart = (vals.trimStart != null) ? Math.max(0, Math.min(100, Number(vals.trimStart))) : 0;
            var tEnd = (vals.trimEnd != null) ? Math.max(0, Math.min(100, Number(vals.trimEnd))) : 100;
            var tOff = (vals.trimOffset != null) ? ((Number(vals.trimOffset) / 360) * 100) : 0;
            var hasTrim = (tStart > 0.01 || tEnd < 99.99);
            var dashLen = (vals.strokeDash != null) ? Math.max(0, Number(vals.strokeDash) * 0.5) : 0;
            var gapLen = (vals.strokeGap != null && vals.strokeGap > 0) ? Math.max(1, Number(vals.strokeGap) * 0.5) : dashLen;

            for (var pi = 0; pi < pathsD.length; pi++) {
                if (!pathsD[pi]) continue;
                var sp = document.createElementNS(SVG_NS, 'path');
                sp.setAttribute('d', pathsD[pi]);
                sp.setAttribute('fill', 'none');
                sp.setAttribute('stroke', sCol);
                sp.setAttribute('stroke-width', effSw.toFixed(2));
                sp.setAttribute('stroke-linecap', lineCap);
                sp.setAttribute('stroke-linejoin', lineJoin);
                if (hasTrim) {
                    var lo = Math.min(tStart, tEnd);
                    var hi = Math.max(tStart, tEnd);
                    var span = Math.max(0, hi - lo);
                    sp.setAttribute('pathLength', '100');
                    sp.setAttribute('stroke-dasharray', span.toFixed(2) + ' ' + (100 - span + 0.01).toFixed(2));
                    sp.setAttribute('stroke-dashoffset', (-(lo + tOff)).toFixed(2));
                } else if (dashLen > 0) {
                    sp.setAttribute('stroke-dasharray', dashLen.toFixed(1) + ' ' + gapLen.toFixed(1));
                }
                svgEl.appendChild(sp);
            }
        } else if (fillOp <= 0.02) {
            // Subtle dashed guide when both fill and stroke are invisible
            var guide = document.createElementNS(SVG_NS, 'path');
            guide.setAttribute('d', _buildSvgRoundedRectPath(1, 1, Math.max(0, w - 2), Math.max(0, h - 2), rTL, rTR, rBR, rBL));
            guide.setAttribute('fill', 'none');
            guide.setAttribute('stroke', 'rgba(255,255,255,0.28)');
            guide.setAttribute('stroke-width', '1.2');
            guide.setAttribute('stroke-dasharray', '4 3');
            svgEl.appendChild(guide);
        }
    }

    /**
     * Helper to apply realistic SVG parametric box styling (never mutates textEl)
     */
    function applyBoxStyles(el, vals, textEl) {
        if (!vals) return;
        var SVG_NS = 'http://www.w3.org/2000/svg';
        var scalePadY = 0.52;
        var scalePadX = 0.62;

        var pTop = vals.paddingTop != null ? Math.min(Math.max(vals.paddingTop * scalePadY, 6), 20) : 9;
        var pBottom = vals.paddingBottom != null ? Math.min(Math.max(vals.paddingBottom * scalePadY, 6), 20) : 9;
        var pLeft = vals.paddingLeft != null ? Math.min(Math.max(vals.paddingLeft * scalePadX, 12), 48) : 22;
        var pRight = vals.paddingRight != null ? Math.min(Math.max(vals.paddingRight * scalePadX, 12), 48) : 22;
        el.style.setProperty('padding', Math.round(pTop) + 'px ' + Math.round(pRight) + 'px ' + Math.round(pBottom) + 'px ' + Math.round(pLeft) + 'px', 'important');

        var boxOp = (vals.boxOpacity != null) ? Math.max(0, Math.min(100, Number(vals.boxOpacity))) / 100 : 1;
        el.style.setProperty('opacity', '1', 'important');
        el.style.setProperty('background-color', 'transparent', 'important');
        el.style.setProperty('border', 'none', 'important');

        var svgEl = document.createElementNS(SVG_NS, 'svg');
        svgEl.setAttribute('class', 'preview-box-svg');
        svgEl.style.opacity = String(boxOp.toFixed(3));
        el.insertBefore(svgEl, el.firstChild);

        var estW = 92 + pLeft + pRight;
        var estH = 22.2 + pTop + pBottom;
        _renderSvgBoxGeometry(svgEl, estW, estH, vals);

        function syncSvgGeometry() {
            if (el.offsetWidth > 4 && el.offsetHeight > 4) {
                if (vals.lockBoxSize === true && !el.style.minWidth) {
                    el.style.minWidth = el.offsetWidth + 'px';
                    el.style.minHeight = el.offsetHeight + 'px';
                }
                _renderSvgBoxGeometry(svgEl, el.offsetWidth, el.offsetHeight, vals);
            }
        }

        el._syncSvg = syncSvgGeometry;
        var initRafId = _trackRaf(requestAnimationFrame(function() {
            _untrackRaf(initRafId);
            if (el.offsetWidth > 4 && el.offsetHeight > 4) {
                if (vals.lockBoxSize === true) {
                    el.style.minWidth = el.offsetWidth + 'px';
                    el.style.minHeight = el.offsetHeight + 'px';
                }
                _renderSvgBoxGeometry(svgEl, el.offsetWidth, el.offsetHeight, vals);
            }
        }));
    }

    /**
     * استخراج وتطبيع الحزم الفرعية من أي بريست (Type, Box, Motion)
     */
    function extractPresetSubValues(preset) {
        var rawVals = (preset && preset.values) || {};
        var cat = String(preset.category || '').toLowerCase();
        
        var boxVals = null;
        var typeVals = null;
        var motVals = null;

        if (rawVals.box && typeof rawVals.box === 'object') {
            boxVals = rawVals.box;
        } else if (cat === 'box' || rawVals.cornerRadius != null || rawVals.fillColor != null || rawVals.strokeWidth != null) {
            boxVals = rawVals;
        }

        if (rawVals.type && typeof rawVals.type === 'object') {
            typeVals = rawVals.type;
        } else if (cat === 'type' || rawVals.twAuto != null || rawVals.cursorType != null || rawVals.showCursor != null) {
            typeVals = rawVals;
        }

        if (rawVals.motion && typeof rawVals.motion === 'object') {
            motVals = rawVals.motion;
        } else if (cat === 'motion' || cat === 'motion-full' || rawVals.animatePosition != null || rawVals.animateScale != null || rawVals.in || rawVals.out) {
            motVals = rawVals;
        }

        return {
            box: boxVals,
            type: typeVals,
            motion: motVals
        };
    }

    /**
     * تطبيق تنسيقات النصوص ومؤشر الآلة الكاتبة (WYSIWYG صارم مطابق لـ AE)
     */
    function applyTypewriterStyles(textEl, cursorEl, typeVals, isRTL) {
        if (!typeVals) return;

        // مطابقة حرفية لـ PresetManager._applyTypePreset: لا تلوين إلا عند applyTextColor === true
        if (textEl && typeVals.applyTextColor === true && typeVals.textColor) {
            var tRgb = parsePresetColor(typeVals.textColor, 255, 255, 255);
            textEl.style.setProperty('color', 'rgb(' + tRgb[0] + ',' + tRgb[1] + ',' + tRgb[2] + ')', 'important');
        }
        if (textEl && isRTL) {
            textEl.dir = 'rtl';
        }
        if (textEl && typeVals.applyTypography === true && typeVals.typography) {
            var typ = typeVals.typography;
            if (typ.fauxItalic) textEl.style.fontStyle = 'italic';
            if (typ.allCaps && !isRTL) textEl.style.textTransform = 'uppercase';
            if (typ.tracking != null && !isRTL) textEl.style.letterSpacing = (Math.max(-2, Math.min(8, Number(typ.tracking) * 0.02))) + 'px';
        }

        if (cursorEl) {
            if (typeVals.typeBlur != null && typeVals.typeBlur > 0) {
                cursorEl.style.display = 'none';
            }
            if (typeVals.cursorColor) {
                var cRgb = parsePresetColor(typeVals.cursorColor, 16, 185, 129);
                cursorEl.style.setProperty('color', 'rgb(' + cRgb[0] + ',' + cRgb[1] + ',' + cRgb[2] + ')', 'important');
            }
            if (typeVals.cursorSpacing != null) {
                var rawSp = Math.max(0, Number(typeVals.cursorSpacing) || 0);
                var sp = Math.min(rawSp, 10);
                var curIsFirst = !!typeVals.cursorBefore;
                var marginSide = isRTL
                    ? (curIsFirst ? 'margin-left' : 'margin-right')
                    : (curIsFirst ? 'margin-right' : 'margin-left');
                var otherSide = (marginSide === 'margin-left') ? 'margin-right' : 'margin-left';
                cursorEl.style.setProperty(marginSide, sp + 'px', 'important');
                cursorEl.style.setProperty(otherSide, '0px', 'important');
            }
            if (typeVals.blinkSpeed != null && typeVals.blinkSpeed > 0) {
                var freq = Math.min(Math.max(typeVals.blinkSpeed, 0.5), 8);
                var dur = (1 / freq).toFixed(2);
                cursorEl.style.setProperty('animation-duration', dur + 's', 'important');
            }
        }
    }

    /**
     * Normalize flat or nested { in, out } motion preset values & compute real kinematics
     */
    function _normalizeMotionValues(raw) {
        var m = {};
        if (!raw || typeof raw !== 'object') return m;
        if (raw.in && typeof raw.in === 'object') {
            for (var ik in raw.in) if (Object.prototype.hasOwnProperty.call(raw.in, ik)) m[ik] = raw.in[ik];
        }
        if (raw.out && typeof raw.out === 'object') {
            if (raw.out.enabled === false) m.outEnable = false;
            for (var ok in raw.out) if (Object.prototype.hasOwnProperty.call(raw.out, ok) && ok !== 'enabled') m[ok] = raw.out[ok];
        }
        for (var k in raw) if (Object.prototype.hasOwnProperty.call(raw, k) && k !== 'in' && k !== 'out') m[k] = raw[k];
        return m;
    }

    function getMotionKinematics(rawVals) {
        var vals = _normalizeMotionValues(rawVals);
        var scalePos = function(v, lim) { return Math.max(-lim, Math.min(lim, (Number(v) || 0) * 0.45)); };
        var duration = (vals.inStart != null && vals.inEnd != null && vals.inEnd > vals.inStart)
            ? Math.min(Math.max(vals.inEnd - vals.inStart, 0.35), 1.4) : 0.75;
        var outDuration = (vals.outStart != null && vals.outEnd != null && vals.outEnd > vals.outStart)
            ? Math.min(Math.max(vals.outEnd - vals.outStart, 0.25), 0.9) : 0.4;

        var fromX = vals.animatePosition ? scalePos(vals.posFromX, 90) : 0;
        var fromY = vals.animatePosition ? scalePos(vals.posFromY, 44) : 0;
        var toX = vals.animatePosition ? scalePos(vals.posToX, 90) : 0;
        var toY = vals.animatePosition ? scalePos(vals.posToY, 44) : 0;
        var posLm = Number(vals.posLinkMode) || 0;
        var outFromX = vals.animatePosition ? (posLm === 1 ? scalePos(vals.posOutFromX, 90) : toX) : 0;
        var outFromY = vals.animatePosition ? (posLm === 1 ? scalePos(vals.posOutFromY, 44) : toY) : 0;
        var outToX = vals.animatePosition ? (posLm === 1 ? scalePos(vals.posOutToX, 90) : (posLm === 2 ? Math.max(-90, Math.min(90, 2 * toX - fromX)) : fromX)) : 0;
        var outToY = vals.animatePosition ? (posLm === 1 ? scalePos(vals.posOutToY, 44) : (posLm === 2 ? Math.max(-44, Math.min(44, 2 * toY - fromY)) : fromY)) : 0;

        var fromScale = vals.animateScale ? ((vals.scaleFrom != null ? Number(vals.scaleFrom) : 100) / 100) : 1;
        var toScale = vals.animateScale ? ((vals.scaleTo != null ? Number(vals.scaleTo) : 100) / 100) : 1;
        var scaleLm = Number(vals.scaleLinkMode) || 0;
        var outFromScale = vals.animateScale ? (scaleLm === 1 ? ((vals.scaleOutFrom != null ? Number(vals.scaleOutFrom) : 100) / 100) : toScale) : 1;
        var outToScale = vals.animateScale ? (scaleLm === 1 ? ((vals.scaleOutTo != null ? Number(vals.scaleOutTo) : 100) / 100) : (scaleLm === 2 ? Math.max(0, 2 * toScale - fromScale) : fromScale)) : 1;

        var fromRot = vals.animateRotation ? (Number(vals.rotFrom) || 0) : 0;
        var toRot = vals.animateRotation ? (Number(vals.rotTo) || 0) : 0;
        var rotLm = Number(vals.rotLinkMode) || 0;
        var outFromRot = vals.animateRotation ? (rotLm === 1 ? (Number(vals.rotOutFrom) || 0) : toRot) : 0;
        var outToRot = vals.animateRotation ? (rotLm === 1 ? (Number(vals.rotOutTo) || 0) : (rotLm === 2 ? (2 * toRot - fromRot) : fromRot)) : 0;

        var fromOp = vals.animateOpacity ? (Math.max(0, Math.min(100, vals.opacityFrom != null ? Number(vals.opacityFrom) : 0)) / 100) : 1;
        var toOp = vals.animateOpacity ? (Math.max(0, Math.min(100, vals.opacityTo != null ? Number(vals.opacityTo) : 100)) / 100) : 1;
        var opUnlinked = (Number(vals.opacityLinkMode) === 1);
        var outFromOp = vals.animateOpacity ? (opUnlinked ? (Math.max(0, Math.min(100, vals.opacityOutFrom != null ? Number(vals.opacityOutFrom) : 100)) / 100) : toOp) : 1;
        var outToOp = vals.animateOpacity ? (opUnlinked ? (Math.max(0, Math.min(100, vals.opacityOutTo != null ? Number(vals.opacityOutTo) : 0)) / 100) : fromOp) : 1;

        var hasOut = (vals.outEnable !== false) && (vals.outStart == null || Number(vals.outStart) >= 0);

        return {
            fromX: fromX, fromY: fromY, toX: toX, toY: toY,
            outFromX: outFromX, outFromY: outFromY, outToX: outToX, outToY: outToY,
            fromScale: fromScale, toScale: toScale,
            outFromScale: outFromScale, outToScale: outToScale,
            fromRot: fromRot, toRot: toRot,
            outFromRot: outFromRot, outToRot: outToRot,
            fromOp: fromOp, toOp: toOp,
            outFromOp: outFromOp, outToOp: outToOp,
            duration: duration,
            outDuration: outDuration,
            hasOut: hasOut,
            eType: (vals.easingType != null) ? Number(vals.easingType) : 1,
            eStr: (vals.easingStrength != null) ? Number(vals.easingStrength) : 100,
            spK: (vals.springStiffness != null) ? Number(vals.springStiffness) : 180,
            spC: (vals.springDamping != null) ? Number(vals.springDamping) : 18,
            spM: (vals.springMass != null) ? Number(vals.springMass) : 1.0,
            spV: (vals.springVelocityBoost != null) ? Number(vals.springVelocityBoost) : 0
        };
    }

    function _playCanonicalMotion(motionWrap, k, reverseOut) {
        _cancelElRaf(motionWrap, '_motRaf');
        var isSpring = (k.eType === 6 || k.eType === 7);
        var strRaw = (k.eStr != null && isFinite(k.eStr)) ? (k.eStr / 100) : 1;
        var hasSpringPhysics = isSpring && strRaw > 0 && typeof window !== 'undefined' && typeof window.solveSpring === 'function';
        var kBase = (k.eType === 7) ? (k.spK * 1.5) : k.spK;
        var cBase = (k.eType === 7) ? (k.spC * 0.6) : k.spC;
        var kEff = kBase * strRaw * strRaw;
        var cEff = cBase * strRaw;
        var vEff = ((k.spV || 0) / 100) * strRaw;
        var isUndamped = hasSpringPhysics && cEff <= 0 && !reverseOut;
        var durSec = reverseOut ? k.outDuration : k.duration;
        if (hasSpringPhysics && !isUndamped && typeof window.solveSettlingTime === 'function') {
            var st = window.solveSettlingTime(kEff, cEff, k.spM, vEff);
            if (isFinite(st) && st > 0) durSec = Math.min(2.4, Math.max(0.25, st));
        }
        var startTs = null;

        function applyFrame(p) {
            var x = reverseOut ? (k.outFromX + (k.outToX - k.outFromX) * p) : (k.fromX + (k.toX - k.fromX) * p);
            var y = reverseOut ? (k.outFromY + (k.outToY - k.outFromY) * p) : (k.fromY + (k.toY - k.fromY) * p);
            var sc = reverseOut ? (k.outFromScale + (k.outToScale - k.outFromScale) * p) : (k.fromScale + (k.toScale - k.fromScale) * p);
            var rt = reverseOut ? (k.outFromRot + (k.outToRot - k.outFromRot) * p) : (k.fromRot + (k.toRot - k.fromRot) * p);
            var op = reverseOut ? (k.outFromOp + (k.outToOp - k.outFromOp) * p) : (k.fromOp + (k.toOp - k.fromOp) * p);
            motionWrap.style.transform = 'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px) scale(' + Math.max(0.01, sc).toFixed(3) + ') rotate(' + rt.toFixed(2) + 'deg)';
            motionWrap.style.opacity = String(Math.max(0, Math.min(1, op)).toFixed(3));
        }

        function tick(ts) {
            _untrackRaf(motionWrap._motRaf);
            if (!motionWrap.isConnected) {
                motionWrap._motRaf = null;
                return;
            }
            if (startTs === null) startTs = ts;
            var elapsedSec = (ts - startTs) / 1000;
            var p;
            if (isUndamped) {
                p = window.solveSpring(elapsedSec, kEff, 0, k.spM, vEff);
                applyFrame(p);
                motionWrap._motRaf = _trackRaf(requestAnimationFrame(tick));
                return;
            }
            var tNorm = Math.min(1, elapsedSec / Math.max(0.05, durSec));
            if (hasSpringPhysics) {
                p = (tNorm >= 1) ? 1 : window.solveSpring(elapsedSec, kEff, cEff, k.spM, vEff);
            } else if (isSpring && strRaw <= 0) {
                p = tNorm;
            } else if (typeof window !== 'undefined' && typeof window.applyEaseStrength === 'function') {
                p = window.applyEaseStrength(tNorm, k.eType, strRaw);
            } else if (typeof window !== 'undefined' && typeof window.easeVal === 'function') {
                var eased = window.easeVal(tNorm, k.eType);
                var blend = (k.eType === 4) ? Math.max(0, Math.min(1, strRaw)) : strRaw;
                p = tNorm + (eased - tNorm) * blend;
            } else {
                p = 1 - Math.pow(1 - tNorm, 3);
            }
            applyFrame(p);
            if (tNorm < 1) {
                motionWrap._motRaf = _trackRaf(requestAnimationFrame(tick));
            } else {
                motionWrap._motRaf = null;
                if (reverseOut) {
                    // Return gently to idle presentation pose after showing OUT
                    motionWrap.style.transform = 'translate(0px, 0px) scale(1) rotate(0deg)';
                    motionWrap.style.opacity = '1';
                }
            }
        }
        motionWrap._motRaf = _trackRaf(requestAnimationFrame(tick));
    }

    /**
     * Map cursor type number to visual glyph
     */
    function getCursorGlyph(type, customChar) {
        if (type === -1 || type === 'custom') return customChar || '▶';
        var map = {
            0: '|',
            1: '_',
            2: '█',
            3: '▌',
            4: '▎',
            5: '●',
            6: '◆'
        };
        return map[type] || '|';
    }

    /**
     * Build realistic live WYSIWYG preview window stage (SVG Box + Canonical Physics + True TW + Bilingual AR/EN)
     */
    function buildPresetPreview(preset, onHover, previewOpts) {
        var stage = document.createElement('div');
        stage.className = 'preset-preview-stage';
        
        var subVals = extractPresetSubValues(preset);
        var typeVals = subVals.type;
        var boxVals = subVals.box;
        var motionVals = subVals.motion;

        // 1. Text & Typewriter Element (Explicit AR/EN toggle aware across all categories)
        var isWordMode = !!(typeVals && typeVals.wordMode);
        var activeLang = (previewOpts && (previewOpts.lang === 'rtl' || previewOpts.lang === 'ltr'))
            ? previewOpts.lang : previewLang;
        var isRTL = (activeLang === 'rtl');
        var fullText = isRTL
            ? (isWordMode ? '\u0623\u0637\u0644\u0642 \u0627\u0644\u0646\u0635' : '\u062A\u064A\u0643\u0633\u062A\u0648\u0631\u0648')
            : (isWordMode ? 'TEXT ORO' : 'TEXTORO');
        
        var textEl = document.createElement('span');
        textEl.className = 'preview-type-text';
        textEl.dir = isRTL ? 'rtl' : 'ltr';
        textEl.textContent = fullText;

        var cursorEl = null;
        var hasBlur = !!(typeVals && typeVals.typeBlur != null && typeVals.typeBlur > 0);
        var showCursor = typeVals ? (!hasBlur && typeVals.showCursor !== false) : false;
        if (showCursor) {
            cursorEl = document.createElement('span');
            cursorEl.className = 'preview-cursor';
            cursorEl.textContent = getCursorGlyph(typeVals.cursorType, typeVals.customCursor);
        }

        if (typeVals) {
            applyTypewriterStyles(textEl, cursorEl, typeVals, isRTL);
        }

        var textContainer = document.createElement('div');
        textContainer.className = 'preview-type-wrap';
        textContainer.dir = isRTL ? 'rtl' : 'ltr';
        // Honor Cursor Before Text consistently in BOTH LTR and RTL (matches AE sourceText.js:261)
        if (typeVals && typeVals.cursorBefore && cursorEl) {
            textContainer.appendChild(cursorEl);
            textContainer.appendChild(textEl);
        } else {
            textContainer.appendChild(textEl);
            if (cursorEl) textContainer.appendChild(cursorEl);
        }

        var hasTwAnimation = !!typeVals;

        // 2. Parametric SVG Box Decorator (with live dynamic SVG sync during Typewriter hover)
        var coreElement = textContainer;
        var onBoxStep = null;
        if (boxVals) {
            if (!typeVals && boxVals.fillColor) {
                var boxFillOp = (boxVals.fillOpacity != null) ? Number(boxVals.fillOpacity) : 100;
                if (boxFillOp >= 40) {
                    var boxFillRgb = parsePresetColor(boxVals.fillColor, 16, 185, 129);
                    var boxLum = (0.299 * boxFillRgb[0] + 0.587 * boxFillRgb[1] + 0.114 * boxFillRgb[2]) / 255;
                    if (boxLum > 0.65) {
                        textEl.style.setProperty('color', '#10b981', 'important');
                    }
                }
            }
            var boxEl = document.createElement('div');
            boxEl.className = 'preview-box-shape';
            var contentWrap = document.createElement('div');
            contentWrap.className = 'preview-box-content';
            contentWrap.appendChild(textContainer);
            boxEl.appendChild(contentWrap);
            applyBoxStyles(boxEl, boxVals, textEl);
            if (boxVals.lockBoxSize !== true && typeof boxEl._syncSvg === 'function') {
                onBoxStep = boxEl._syncSvg;
            }
            coreElement = boxEl;
        }

        // 3. Canonical Physics Motion Wrapper (rAF driven by shared/easing.js with independent OUT support)
        if (motionVals) {
            var k = getMotionKinematics(motionVals);
            var motionWrap = document.createElement('div');
            motionWrap.className = 'preview-motion-wrap';
            motionWrap.appendChild(coreElement);
            stage.appendChild(motionWrap);

            onHover.enter = function() {
                if (hasTwAnimation) playTypewriterHover(textEl, fullText, typeVals, onBoxStep);
                _playCanonicalMotion(motionWrap, k, false);
            };

            onHover.leave = function() {
                if (hasTwAnimation) stopTypewriterHover(textEl, fullText, onBoxStep);
                if (k.hasOut) {
                    _playCanonicalMotion(motionWrap, k, true);
                } else {
                    _cancelElRaf(motionWrap, '_motRaf');
                    motionWrap.style.transform = 'translate(0px, 0px) scale(1) rotate(0deg)';
                    motionWrap.style.opacity = '1';
                }
            };
        } else {
            stage.appendChild(coreElement);

            if (hasTwAnimation) {
                onHover.enter = function() {
                    playTypewriterHover(textEl, fullText, typeVals, onBoxStep);
                };
                onHover.leave = function() {
                    stopTypewriterHover(textEl, fullText, onBoxStep);
                };
            }
        }

        return stage;
    }

    function createPresetItem(preset) {
        var item = document.createElement('div');
        item.className = 'preset-item' + (preset.builtin ? ' builtin' : '');
        item.setAttribute('tabindex', '0');
        item.setAttribute('role', 'option');
        var pKey = getPresetKey(preset);
        var isSelInit = !!(selectedPreset && getPresetKey(selectedPreset) === pKey);
        if (isSelInit) {
            item.classList.add('selected');
        }
        item.setAttribute('aria-selected', isSelInit ? 'true' : 'false');
        item.dataset.key = pKey;
        item.dataset.category = preset.category;
        item.dataset.filename = preset.fileName || '';
        item.dataset.name = preset.name || '';
        
        // Callback container for hover interactions
        var onHover = { enter: null, leave: null };
        
        // 1. Realistic Preview Window (Upper Viewport)
        var previewWindow = document.createElement('div');
        previewWindow.className = 'preset-preview-window';
        
        var previewStage = buildPresetPreview(preset, onHover);
        previewWindow.appendChild(previewStage);
        
        // Hover listeners for live preview playback
        item.addEventListener('mouseenter', function() {
            if (typeof onHover.enter === 'function') {
                onHover.enter();
            }
        });
        item.addEventListener('mouseleave', function() {
            if (typeof onHover.leave === 'function') {
                onHover.leave();
            }
        });
        
        // Apply Button in Preview Window
        var applyBtn = document.createElement('button');
        applyBtn.className = 'preset-apply-btn';
        applyBtn.innerHTML = '<i class="ph-bold ph-check"></i>';
        applyBtn.title = 'Apply to selected text layer';
        applyBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            apply(preset);
        });
        previewWindow.appendChild(applyBtn);
        item.appendChild(previewWindow);
        
        // 2. Bottom Meta Bar (Name with Module Icons, Badges, Star, Delete)
        var metaBar = document.createElement('div');
        metaBar.className = 'preset-meta-bar';
        
        var nameSpan = document.createElement('span');
        nameSpan.className = 'preset-name';
        
        var pMods = getPresetModules(preset);
        var iconsWrap = document.createElement('span');
        iconsWrap.className = 'preset-modules-icons';
        var primaryIco = document.createElement('i');
        if (pMods.length >= 3) {
            primaryIco.className = 'ph-bold ph-cards-three preset-icon-type';
        } else if (pMods.length > 1) {
            primaryIco.className = 'ph-bold ph-stack preset-icon-type';
        } else if (pMods[0] === 'box') {
            primaryIco.className = 'ph-bold ph-bounding-box preset-icon-box';
        } else if (pMods[0] === 'motion') {
            primaryIco.className = 'ph-bold ph-wave-sine preset-icon-motion';
        } else {
            primaryIco.className = 'ph-bold ph-textbox preset-icon-type';
        }
        iconsWrap.appendChild(primaryIco);
        nameSpan.appendChild(iconsWrap);

        var textNode = document.createTextNode(String(preset.name || ''));
        nameSpan.appendChild(textNode);
        metaBar.appendChild(nameSpan);
        
        var metaRight = document.createElement('div');
        metaRight.className = 'preset-meta-right';
        
        var badgesWrap = document.createElement('div');
        badgesWrap.className = 'preset-module-badges';
        pMods.forEach(function(m) {
            var pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'preset-mod-pill ' + m;
            var label = (m === 'type') ? 'TEXT' : (m === 'box' ? 'BOX' : 'MOTION');
            pill.textContent = label;
            pill.title = 'Transfer ' + label + ' only to layer';
            pill.addEventListener('click', function(e) {
                e.stopPropagation();
                applyModule(preset, m);
            });
            badgesWrap.appendChild(pill);
        });
        metaRight.appendChild(badgesWrap);
        
        var favBtn = document.createElement('button');
        favBtn.className = 'preset-fav-btn' + (isFavorite(preset) ? ' active' : '');
        favBtn.innerHTML = '<i class="ph-bold ph-star"></i>';
        favBtn.title = isFavorite(preset) ? 'Remove from favorites' : 'Add to favorites';
        favBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            toggleFavorite(preset);
        });
        metaRight.appendChild(favBtn);
        
        if (!preset.builtin) {
            var delBtn = document.createElement('button');
            delBtn.className = 'preset-delete-btn';
            delBtn.innerHTML = '<i class="ph-bold ph-trash"></i>';
            delBtn.title = 'Delete preset';
            delBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                confirmDelete(preset);
            });
            metaRight.appendChild(delBtn);
        }
        
        metaBar.appendChild(metaRight);
        item.appendChild(metaBar);
        
        // Click to select
        function selectCard() {
            document.querySelectorAll('.preset-item.selected').forEach(function(el) {
                el.classList.remove('selected');
                el.setAttribute('aria-selected', 'false');
            });
            item.classList.add('selected');
            item.setAttribute('aria-selected', 'true');
            selectedPreset = preset;
        }
        item.addEventListener('click', selectCard);
        item.addEventListener('keydown', function(e) {
            if (e.target !== item) return;
            if (e.key === 'Enter') {
                e.preventDefault();
                selectCard();
                apply(preset);
            } else if (e.key === ' ') {
                e.preventDefault();
                selectCard();
            }
        });
        
        // Double click to apply
        item.addEventListener('dblclick', function() {
            apply(preset);
        });
        
        // Context menu
        item.addEventListener('contextmenu', function(e) {
            e.preventDefault();
            showContextMenu(e, preset);
        });
        
        return item;
    }
    
    /**
     * تطبيق خاصية وحدة معينة فقط (Text أو Box أو Motion) من القالب عبر بوابة التطبيق الموحدة
     */
    function applyModule(preset, moduleType) {
        if (!preset) {
            TEXTORO.UI.StatusBar.error('No preset selected');
            return;
        }
        if (TEXTORO.Ops && TEXTORO.Ops.Presets && typeof TEXTORO.Ops.Presets.applyPreset === 'function') {
            TEXTORO.Ops.Presets.applyPreset(preset, { onlyModule: moduleType, withTypewriter: false });
            return;
        }
        TEXTORO.HostBridge.run('applyPreset', {
            category: preset.category,
            fileName: preset.fileName || undefined,
            id: preset.fileName ? undefined : preset.id,
            onlyModule: moduleType,
            withTypewriter: false
        }, function(res) {
            if (res && res.success) TEXTORO.UI.StatusBar.success('Transferred ' + moduleType);
            else TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
        });
    }

    /**
     * تطبيق بريست عبر بوابة التطبيق الموحدة
     */
    function apply(preset) {
        if (!preset) {
            TEXTORO.UI.StatusBar.error('No preset selected');
            return;
        }
        if (TEXTORO.Ops && TEXTORO.Ops.Presets && typeof TEXTORO.Ops.Presets.applyPreset === 'function') {
            TEXTORO.Ops.Presets.applyPreset(preset, { withTypewriter: withTypewriter });
            return;
        }
        TEXTORO.HostBridge.run('applyPreset', {
            category: preset.category,
            fileName: preset.fileName || undefined,
            id: preset.fileName ? undefined : preset.id,
            withTypewriter: withTypewriter
        }, function(res) {
            if (res && res.success) TEXTORO.UI.StatusBar.success('Applied: ' + preset.name);
            else TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
        });
    }
    
    /**
     * تأكيد الحذف
     */
    function confirmDelete(preset) {
        // DATA-01: الحذف بالـ id فقط (§4.2)
        if (!preset.id || preset.builtin) {
            TEXTORO.UI.StatusBar.error(preset.builtin ? 'Cannot delete built-in preset' : 'Invalid preset id');
            return;
        }
        TEXTORO.UI.Modals.showConfirm({
            title: 'Delete Preset',
            message: 'Delete "' + preset.name + '"?',
            onConfirm: function() {
                TEXTORO.HostBridge.run('deletePreset', {
                    category: preset.category,
                    id: preset.id
                }, function(res) {
                    if (res.success) {
                        TEXTORO.UI.StatusBar.success('Deleted: ' + preset.name);
                        load(true);
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + (res.error || 'Failed'));
                    }
                });
            }
        });
    }
    
    /**
     * عرض قائمة السياق الكاملة (Apply / Export / Rename / Delete)
     */
    function showContextMenu(e, preset) {
        TEXTORO.UI.ContextMenu.show(e, [
            {
                label: 'Apply',
                icon: 'ph-bold ph-play',
                action: function() { apply(preset); }
            },
            {
                label: 'Export (.txpreset)',
                icon: 'ph-bold ph-upload-simple',
                action: function() {
                    if (TEXTORO.Ops && TEXTORO.Ops.Presets && typeof TEXTORO.Ops.Presets.exportPreset === 'function') {
                        TEXTORO.Ops.Presets.exportPreset(preset);
                    }
                }
            },
            { separator: true },
            {
                label: preset.builtin ? 'Rename (Built-in)' : 'Rename',
                icon: 'ph-bold ph-pencil-simple',
                disabled: !!preset.builtin,
                action: function() {
                    if (TEXTORO.Ops && TEXTORO.Ops.Presets && typeof TEXTORO.Ops.Presets.renamePreset === 'function') {
                        TEXTORO.Ops.Presets.renamePreset(preset);
                    }
                }
            },
            {
                label: preset.builtin ? 'Delete (Built-in)' : 'Delete',
                icon: 'ph-bold ph-trash',
                disabled: !!preset.builtin,
                danger: !preset.builtin,
                action: function() { confirmDelete(preset); }
            }
        ]);
    }
    
    /**
     * تطبيق البريست المحدد حالياً
     */
    function applySelected() {
        if (!selectedPreset) {
            var firstItem = elements.container ? elements.container.querySelector('.preset-item') : null;
            if (firstItem && cache.length > 0) {
                var key = firstItem.dataset.key;
                selectedPreset = cache.find(function(p) { return getPresetKey(p) === key; }) || cache[0];
                if (firstItem) firstItem.classList.add('selected');
            }
        }
        
        if (!selectedPreset) {
            TEXTORO.UI.StatusBar.warning('Select a preset to apply');
            return;
        }
        
        apply(selectedPreset);
    }
    
    /**
     * تغيير الفلتر النشط برمجياً ومزامنة الأزرار
     */
    function setFilter(category) {
        if (!category) return;
        var norm = String(category).toLowerCase();
        if (norm === 'toro') norm = 'templates';
        if (norm === 'mix') norm = 'compound';
        if (norm === 'motion-full') norm = 'motion';
        
        if (norm === 'type' || norm === 'box' || norm === 'motion') {
            currentFilter = 'modules';
            activeModuleFilters = [norm];
        } else if (norm === 'compound' || norm === 'templates' || norm === 'custom') {
            currentFilter = 'custom';
            activeModuleFilters = [];
        } else if (norm === 'favorites') {
            currentFilter = 'favorites';
            activeModuleFilters = [];
        } else {
            currentFilter = 'all';
            activeModuleFilters = [];
        }

        if (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.set === 'function') {
            TEXTORO.State.Manager.set('presetsFilter', currentFilter);
            TEXTORO.State.Manager.set('presetsActiveModules', activeModuleFilters);
        }
        
        syncFilterButtonsUI();
        render();
    }

    /**
     * مسح استعلام البحث
     */
    function clearSearch() {
        if (elements.searchInput) elements.searchInput.value = '';
        searchQuery = '';
        if (elements.searchClear) elements.searchClear.style.display = 'none';
    }

    /**
     * إنشاء بريست جديد من الطبقة النشطة
     */
    function createFromLayer() {
        if (TEXTORO.Ops && TEXTORO.Ops.Presets && typeof TEXTORO.Ops.Presets.saveFromLayer === 'function') {
            var prefCat = null;
            if (currentFilter === 'modules' && activeModuleFilters.length === 1) {
                prefCat = activeModuleFilters[0];
            } else if (['type', 'box', 'motion'].indexOf(currentFilter) !== -1) {
                prefCat = currentFilter;
            }
            TEXTORO.Ops.Presets.saveFromLayer(prefCat);
        } else {
            TEXTORO.UI.StatusBar.error('Preset save operation unavailable');
        }
    }
    
    function resyncVisibleBoxes() {
        if (!elements.container) return;
        var boxes = elements.container.querySelectorAll('.preview-box-shape');
        for (var bi = 0; bi < boxes.length; bi++) {
            if (typeof boxes[bi]._syncSvg === 'function') boxes[bi]._syncSvg();
        }
    }

    function resetInMemoryState() {
        clearActiveHoverAnimations();
        favorites = [];
        currentFilter = 'all';
        activeModuleFilters = [];
        currentSort = 'name-asc';
        withTypewriter = false;
        previewLang = 'ltr';
        searchQuery = '';
        selectedPreset = null;
        if (elements.searchInput) elements.searchInput.value = '';
        if (elements.searchClear) elements.searchClear.style.display = 'none';
        if (typeof syncSortToggleUI === 'function') syncSortToggleUI();
        if (typeof syncPreviewLangUI === 'function') syncPreviewLangUI();
        if (typeof syncWithTypewriterUI === 'function') syncWithTypewriterUI();
        syncFilterButtonsUI();
    }

    // Public API
    return {
        init: init,
        load: load,
        ensureLoaded: ensureLoaded,
        render: render,
        buildPresetPreview: buildPresetPreview,
        stopAnimations: clearActiveHoverAnimations,
        resyncVisibleBoxes: resyncVisibleBoxes,
        resetState: resetInMemoryState,
        apply: apply,
        applySelected: applySelected,
        createFromLayer: createFromLayer,
        setFilter: setFilter,
        clearSearch: clearSearch,
        isFavorite: isFavorite,
        toggleFavorite: toggleFavorite,
        getWithTypewriter: function() { return withTypewriter; },
        getPreviewLang: function() { return previewLang; },
        setPreviewLang: setPreviewLang
    };
})();

// Legacy aliases moved to js/legacy/aliases.js
