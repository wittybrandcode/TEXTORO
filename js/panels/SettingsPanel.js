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
                if (TEXTORO.UI && TEXTORO.UI.CollapsibleSection && typeof TEXTORO.UI.CollapsibleSection.resetAll === 'function') {
                    TEXTORO.UI.CollapsibleSection.resetAll();
                }
                if (TEXTORO.Panels && TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.resetState === 'function') {
                    TEXTORO.Panels.Presets.resetState();
                }
                if (TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.resetState === 'function') {
                    TEXTORO.Panels.Markers.resetState();
                }
                if (TEXTORO.Panels && TEXTORO.Panels.Mogrt && typeof TEXTORO.Panels.Mogrt.resetState === 'function') {
                    TEXTORO.Panels.Mogrt.resetState();
                }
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

        var btnRepairIndex = document.getElementById('btnRepairPresetIndex');
        if (btnRepairIndex) {
            btnRepairIndex.addEventListener('click', function() {
                TEXTORO.UI.StatusBar.info('Repairing preset index...');
                TEXTORO.HostBridge.run('repairPresetIndex', {}, function(res) {
                    if (res && res.success) {
                        if (TEXTORO.Panels && TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.load === 'function') {
                            TEXTORO.Panels.Presets.load(true);
                        }
                        if (TEXTORO.Panels && TEXTORO.Panels.Motion && typeof TEXTORO.Panels.Motion.reloadPresets === 'function') {
                            TEXTORO.Panels.Motion.reloadPresets();
                        }
                        TEXTORO.UI.StatusBar.success('Preset index repaired safely!');
                    } else {
                        TEXTORO.UI.StatusBar.error('Index repair failed: ' + formatHostError(res));
                    }
                });
            });
        }

        // Dynamically sync About version with Config
        if (TEXTORO.Config && TEXTORO.Config.VERSION) {
            var aboutVer = document.getElementById('aboutVersion');
            if (aboutVer) aboutVer.textContent = 'v' + TEXTORO.Config.VERSION;
        }

        // Open GitHub repository safely in system browser (never hijacks CEP panel)
        var btnGitHub = document.getElementById('btnOpenGitHub');
        if (btnGitHub) {
            btnGitHub.addEventListener('click', function() {
                openExternalUrl(this.getAttribute('data-url') || 'https://github.com/wittybrandcode/TEXTORO');
            });
        }

        TEXTORO.log('SettingsPanel initialized');
    }

    /**
     * Open an external URL in the system default browser via HostBridge (UXP-ready seam).
     */
    function openExternalUrl(url) {
        if (!url) return;
        if (TEXTORO.HostBridge && typeof TEXTORO.HostBridge.openExternalUrl === 'function') {
            if (TEXTORO.HostBridge.openExternalUrl(url)) {
                TEXTORO.UI.StatusBar.success('Opened GitHub in browser');
            }
        }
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
                        pathStatus.textContent = '';
                        pathStatus.className = 'path-status valid';
                        pathStatus.style.display = 'none';
                    } else if (res.data.path && res.data.exists) {
                        pathStatus.textContent = 'Folder not writable';
                        pathStatus.className = 'path-status invalid';
                        pathStatus.style.display = '';
                    } else if (res.data.path) {
                        pathStatus.textContent = 'Will be created on save';
                        pathStatus.className = 'path-status';
                        pathStatus.style.display = '';
                    } else {
                        pathStatus.textContent = 'No folder selected';
                        pathStatus.className = 'path-status invalid';
                        pathStatus.style.display = '';
                    }
                }
                return;
            }

            var loadPathError = formatHostError(res, 'Failed to read presets folder setting');
            TEXTORO.UI.StatusBar.error(loadPathError);

            var status = document.getElementById('pathStatus');
            if (status) {
                status.textContent = 'Read failed';
                status.className = 'path-status invalid';
                status.style.display = '';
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
                                pathStatus.textContent = '';
                                pathStatus.className = 'path-status valid';
                                pathStatus.style.display = 'none';
                            } else {
                                pathStatus.textContent = 'Folder not writable';
                                pathStatus.className = 'path-status invalid';
                                pathStatus.style.display = '';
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
                            pathStatus.textContent = 'Save failed';
                            pathStatus.className = 'path-status invalid';
                            pathStatus.style.display = '';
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
