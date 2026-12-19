/**
 * TEXTORO - Settings Panel Module
 * Settings panel behavior and host bridge wiring.
 * @version 3.3.1
 */

TEXTORO.Panels = TEXTORO.Panels || {};

TEXTORO.Panels.Settings = (function() {
    'use strict';

    function formatHostError(res, fallback) {
        var details = fallback || 'Unknown host error';
        if (res && res.error) details = res.error;
        if (res && res.bootstrapError) details += ' | bootstrap=' + res.bootstrapError;
        if (res && res.rawResult) details += ' | raw=' + String(res.rawResult);
        return details;
    }

    /**
     * Initialize panel events.
     */
    function init() {
        var btnBrowse = document.getElementById('btnBrowsePresets');
        var btnOpenFolder = document.getElementById('btnOpenPresetsFolder');
        var txtPath = document.getElementById('txtPresetsPath');
        if (btnBrowse) btnBrowse.addEventListener('click', browsePresetsFolder);
        if (txtPath) txtPath.addEventListener('click', browsePresetsFolder);
        if (btnOpenFolder) {
            btnOpenFolder.addEventListener('click', function() {
                TEXTORO.HostBridge.run('openPresetsFolder', null, function(res) {
                    if (res && res.success) {
                        TEXTORO.UI.StatusBar.success('Folder opened');
                    } else {
                        TEXTORO.UI.StatusBar.error('Failed to open folder: ' + formatHostError(res));
                    }
                });
            });
        }

        var btnClearCache = document.getElementById('btnClearCache');
        if (btnClearCache) {
            btnClearCache.addEventListener('click', function() {
                if (TEXTORO.State && TEXTORO.State.Manager && typeof TEXTORO.State.Manager.clearAll === 'function') {
                    TEXTORO.State.Manager.clearAll();
                }
                try { localStorage.removeItem('textoro_recent_colors'); } catch(_eClr) {}
                TEXTORO.HostBridge.run('clearExpressionCache', null, function(res) {
                    if (res && res.success) {
                        if (TEXTORO.Panels && TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.load === 'function') {
                            TEXTORO.Panels.Presets.load(true);
                        }
                        if (TEXTORO.Panels && TEXTORO.Panels.Motion && typeof TEXTORO.Panels.Motion.reloadPresets === 'function') {
                            TEXTORO.Panels.Motion.reloadPresets();
                        }
                        TEXTORO.UI.StatusBar.success('Cache & UI state cleared!');
                    } else {
                        TEXTORO.UI.StatusBar.error('Failed to clear cache: ' + formatHostError(res));
                    }
                });
            });
        }

        var btnReload = document.getElementById('btnReloadPanel');
        if (btnReload) {
            btnReload.addEventListener('click', function() {
                location.reload();
            });
        }

        // Dynamically sync About version with Config
        if (TEXTORO.Config && TEXTORO.Config.VERSION) {
            var aboutVer = document.getElementById('aboutVersion');
            if (aboutVer) aboutVer.textContent = 'v' + TEXTORO.Config.VERSION;
        }

        initExpressionVersions();
        TEXTORO.log('SettingsPanel initialized');
    }

    /**
     * Initialize expression version indicators.
     */
    function initExpressionVersions() {
        var categories = ['typewriter', 'cursor', 'box', 'motion'];

        categories.forEach(function(category) {
            var selectId = 'selExpr' + category.charAt(0).toUpperCase() + category.slice(1);
            var element = document.getElementById(selectId);

            if (element) {
                loadExpressionVersions(category, element);
            }
        });
    }

    /**
     * Map UI category to host expression name.
     */
    function getExpressionName(category) {
        if (category === 'cursor') return 'blink';
        if (category === 'box') return 'path4corners';
        if (category === 'motion') return 'opacity';
        return 'sourceText';
    }

    /**
     * Load available expression versions from host and display active status.
     */
    function loadExpressionVersions(category, element) {
        if (category === 'motion') {
            return;
        }

        var params = {
            category: category,
            name: getExpressionName(category)
        };

        TEXTORO.HostBridge.run('getAvailableVersionsJS', params, function(res) {
            if (res.success && res.data) {
                var current = res.data.current || (category === 'typewriter' ? 'v1.4' : 'v1.0');
                var descEl = element.querySelector ? element.querySelector('.engine-ver-desc') : null;
                if (descEl) {
                    var subtitle = '';
                    if (category === 'typewriter') subtitle = ' (RTL & Live Text)';
                    else if (category === 'cursor') subtitle = ' (Adaptive Blink)';
                    else if (category === 'box') subtitle = ' (4-Corner Bezier)';
                    descEl.textContent = current + subtitle;
                } else if (element.tagName === 'SELECT') {
                    element.textContent = '';
                    var optEl = document.createElement('option');
                    optEl.value = String(current);
                    optEl.textContent = String(current) + ' (active)';
                    element.appendChild(optEl);
                    element.disabled = true;
                }
            } else if (!res.success) {
                TEXTORO.log('Notice: using default engine versions: ' + formatHostError(res));
            }
        });
    }

    /**
     * Save selected expression version (internal programmatic utility).
     */
    function saveExpressionVersion(category, version) {
        var params = {
            category: category,
            name: getExpressionName(category),
            version: version
        };

        TEXTORO.HostBridge.run('setActiveVersionJS', params, function(res) {
            if (res.success) {
                TEXTORO.UI.StatusBar.success('Expression version updated. Reload panel to apply.');
            } else {
                TEXTORO.UI.StatusBar.error('Failed to update version: ' + formatHostError(res));
            }
        });
    }

    /**
     * Refresh panel values.
     */
    function refresh() {
        loadCurrentPresetsPath();
    }

    /**
     * Load current presets folder path setting.
     */
    function loadCurrentPresetsPath() {
        TEXTORO.HostBridge.run('getPresetsPathSetting', null, function(res) {
            if (res.success && res.data) {
                var pathInput = document.getElementById('txtPresetsPath');
                var pathStatus = document.getElementById('pathStatus');

                if (pathInput) pathInput.value = res.data.path || '';

                if (pathStatus) {
                    if (res.data.path && res.data.exists && res.data.writable) {
                        pathStatus.textContent = 'Folder is ready';
                        pathStatus.className = 'path-status valid';
                    } else if (res.data.path && res.data.exists) {
                        pathStatus.textContent = 'Folder exists but may not be writable';
                        pathStatus.className = 'path-status invalid';
                    } else if (res.data.path) {
                        pathStatus.textContent = 'Folder does not exist (will be created)';
                        pathStatus.className = 'path-status';
                    } else {
                        pathStatus.textContent = 'No folder selected - click Browse';
                        pathStatus.className = 'path-status invalid';
                    }
                }
                return;
            }

            var loadPathError = formatHostError(res, 'Failed to read presets folder setting');
            TEXTORO.UI.StatusBar.error(loadPathError);

            var status = document.getElementById('pathStatus');
            if (status) {
                status.textContent = 'Failed to read presets folder setting';
                status.className = 'path-status invalid';
            }
        });
    }

    /**
     * Open folder chooser for custom presets location.
     */
    function browsePresetsFolder() {
        TEXTORO.HostBridge.run('browseForPresetsFolder', null, function(res) {
            if (res.success && res.data && res.data.path) {
                var chosenPath = res.data.path;
                var isWritable = !!res.data.writable;
                var pathInput = document.getElementById('txtPresetsPath');
                var pathStatus = document.getElementById('pathStatus');

                if (pathInput) pathInput.value = chosenPath;

                TEXTORO.HostBridge.run('setPresetsPathSetting', { path: chosenPath }, function(saveRes) {
                    if (saveRes && saveRes.success) {
                        if (pathStatus) {
                            if (isWritable) {
                                pathStatus.textContent = 'Folder saved and ready';
                                pathStatus.className = 'path-status valid';
                            } else {
                                pathStatus.textContent = 'Folder saved, but may not be writable';
                                pathStatus.className = 'path-status invalid';
                            }
                        }
                        TEXTORO.UI.StatusBar.success('Presets folder saved');
                        if (TEXTORO.Panels && TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.load === 'function') {
                            TEXTORO.Panels.Presets.load(true);
                        }
                        if (TEXTORO.Panels && TEXTORO.Panels.Motion && typeof TEXTORO.Panels.Motion.reloadPresets === 'function') {
                            TEXTORO.Panels.Motion.reloadPresets();
                        }
                    } else {
                        if (pathStatus) {
                            pathStatus.textContent = 'Failed to save presets folder';
                            pathStatus.className = 'path-status invalid';
                        }
                        TEXTORO.UI.StatusBar.error(formatHostError(saveRes, 'Failed to save presets folder'));
                    }
                });
                return;
            }

            if (res && res.success && res.data && res.data.cancelled) {
                TEXTORO.UI.StatusBar.set('Folder selection cancelled', 'warning');
                return;
            }

            TEXTORO.UI.StatusBar.error(formatHostError(res, 'Failed to browse presets folder'));
        });
    }

    /**
     * Load stored settings.
     */
    function loadSettings() {
        loadCurrentPresetsPath();
    }

    return {
        init: init,
        refresh: refresh,
        loadSettings: loadSettings,
        loadCurrentPresetsPath: loadCurrentPresetsPath,
        browsePresetsFolder: browsePresetsFolder
    };
})();

// Backward-compatible aliases
function initSettingsPanel() { TEXTORO.Panels.Settings.init(); }
function refreshSettingsPanel() { TEXTORO.Panels.Settings.refresh(); }
function loadCurrentPresetsPath() { TEXTORO.Panels.Settings.loadCurrentPresetsPath(); }
function browsePresetsFolder() { TEXTORO.Panels.Settings.browsePresetsFolder(); }
