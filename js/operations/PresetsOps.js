/**
 * TEXTORO - Presets Operations Module
 * عمليات Presets الموحدة (Single Apply / Save / Delete Pipeline)
 * @version 3.4.0
 */

TEXTORO.Ops = TEXTORO.Ops || {};

TEXTORO.Ops.Presets = (function() {
    'use strict';

    /**
     * تطبيع اسم فئة البريست إلى الفئات القياسية الخمس (type | box | motion | compound | templates)
     */
    function normalizeCategory(cat) {
        var c = String(cat || '').toLowerCase().trim();
        if (c === 'toro') return 'templates';
        if (c === 'mix') return 'compound';
        if (c === 'motion-full') return 'motion';
        return c;
    }

    /**
     * بوابة التطبيق الموحدة لجميع البريسات (تحترم syncMode المحفوظ وتمر عبر معاملات applyPreset)
     * @param {Object} preset
     * @param {Object} [extraOpts] - { onlyModule, withTypewriter }
     */
    function applyPreset(preset, extraOpts) {
        if (!preset) {
            TEXTORO.UI.StatusBar.error('Error: No preset selected');
            return;
        }
        var category = preset.category;
        if (!category) {
            TEXTORO.UI.StatusBar.error('Error: Preset has no category');
            return;
        }
        var opts = { category: category };
        if (preset.fileName) {
            opts.fileName = preset.fileName;
        } else if (preset.id) {
            opts.id = preset.id;
        } else {
            TEXTORO.UI.StatusBar.error('Error: Preset has no identifier');
            return;
        }

        extraOpts = extraOpts || {};
        var normCat = normalizeCategory(category);
        var onlyModule = extraOpts.onlyModule || null;

        if (extraOpts.preferredDirection === 'rtl' || extraOpts.preferredDirection === 'ltr') {
            opts.preferredDirection = extraOpts.preferredDirection;
        } else if (TEXTORO.Panels && TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.getPreviewLang === 'function') {
            opts.preferredDirection = TEXTORO.Panels.Presets.getPreviewLang();
        }

        if (onlyModule) {
            opts.onlyModule = onlyModule;
            opts.withTypewriter = false;
            opts.syncWithMarkers = false;
        } else {
            if (normCat === 'box') {
                if (extraOpts.withTypewriter !== undefined) {
                    opts.withTypewriter = !!extraOpts.withTypewriter;
                } else if (TEXTORO.Panels && TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.getWithTypewriter === 'function') {
                    opts.withTypewriter = !!TEXTORO.Panels.Presets.getWithTypewriter();
                } else {
                    opts.withTypewriter = false;
                }
            }
            if (normCat === 'motion') {
                var savedSync = (preset.values && preset.values.syncMode !== undefined && preset.values.syncMode !== null)
                    ? Number(preset.values.syncMode) : 2;
                opts.syncMode = isNaN(savedSync) ? 2 : savedSync;
                opts.syncWithMarkers = (opts.syncMode === 1 || opts.syncMode === 2);
                opts.syncWithText = (opts.syncMode === 1);
            }
        }

        var label = onlyModule
            ? ((onlyModule === 'type') ? 'Text' : ((onlyModule === 'box') ? 'Box' : 'Motion'))
            : '';
        var pName = preset.name || 'preset';
        TEXTORO.UI.StatusBar.set(
            onlyModule ? ('Transferring ' + label + ' from ' + pName + '...') : ('Applying ' + pName + '...'),
            ''
        );

        TEXTORO.log('applyPreset unified: opts=' + JSON.stringify(opts));

        TEXTORO.HostBridge.run('applyPreset', opts, function(res) {
            if (res && res.success) {
                TEXTORO.UI.StatusBar.success(
                    onlyModule ? ('Transferred ' + label + ' from: ' + pName) : ('Applied: ' + pName)
                );
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed to apply'));
            }
        });
    }

    /**
     * Alias للتوافق الخلفي مع الاستدعاءات القديمة
     */
    function applyFromHub(preset) {
        applyPreset(preset);
    }

    /**
     * تأكيد وحذف Preset
     */
    function confirmDelete(preset) {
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
                        if (TEXTORO.Panels.Presets && TEXTORO.Panels.Presets.load) {
                            TEXTORO.Panels.Presets.load(true);
                        }
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + (res.error || 'Failed to delete'));
                    }
                });
            }
        });
    }

    /**
     * حفظ Preset من الطبقة بنظام المعاينة الذكي
     */
    function saveFromLayer(preferredCategory) {
        TEXTORO.log('savePresetFromLayer: preferredCategory=' + preferredCategory);
        TEXTORO.UI.StatusBar.set('Inspecting selected layer...', '');

        TEXTORO.HostBridge.run('inspectLayerForPreset', null, function(res) {
            if (!res.success) {
                TEXTORO.UI.StatusBar.warning(res.error || 'Please select a text layer with Type, Box, or Motion effects');
                return;
            }

            var inspectData = res.data;
            if (!inspectData) {
                TEXTORO.UI.StatusBar.error('Error: No layer inspection data returned');
                return;
            }

            TEXTORO.UI.StatusBar.set('', '');

            TEXTORO.UI.Modals.showPresetSave(inspectData, function(savePayload) {
                if (!savePayload) return;

                TEXTORO.UI.StatusBar.set('Saving preset "' + savePayload.name + '"...', '');

                TEXTORO.HostBridge.run('savePreset', savePayload, function(saveRes) {
                    if (saveRes.success) {
                        TEXTORO.UI.StatusBar.success('Preset saved: ' + savePayload.name);

                        if (TEXTORO.UI && TEXTORO.UI.TabManager && typeof TEXTORO.UI.TabManager.switchTo === 'function') {
                            TEXTORO.UI.TabManager.switchTo('presets');
                        }
                        if (TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.clearSearch === 'function') {
                            TEXTORO.Panels.Presets.clearSearch();
                        }
                        if (TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.setFilter === 'function') {
                            TEXTORO.Panels.Presets.setFilter(savePayload.category);
                        }
                        if (TEXTORO.Panels.Presets && typeof TEXTORO.Panels.Presets.load === 'function') {
                            TEXTORO.Panels.Presets.load(true, savePayload.name);
                        }
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + (saveRes.error || 'Failed to save preset'));
                    }
                });
            }, preferredCategory);
        });
    }

    /**
     * إعادة تسمية Preset مخصص
     */
    function renamePreset(preset) {
        if (!preset || !preset.id || preset.builtin) {
            TEXTORO.UI.StatusBar.error(preset && preset.builtin ? 'Cannot rename built-in preset' : 'Invalid preset');
            return;
        }
        TEXTORO.UI.Modals.showInput({
            title: 'Rename Preset',
            placeholder: 'Enter new preset name...',
            defaultValue: preset.name || '',
            onConfirm: function(newName) {
                var trimmed = String(newName || '').trim();
                if (!trimmed || trimmed === preset.name) return;
                TEXTORO.HostBridge.run('renamePreset', {
                    category: preset.category,
                    id: preset.id,
                    newName: trimmed
                }, function(res) {
                    if (res && res.success) {
                        TEXTORO.UI.StatusBar.success('Renamed to: ' + trimmed);
                        if (TEXTORO.Panels.Presets && TEXTORO.Panels.Presets.load) {
                            TEXTORO.Panels.Presets.load(true, trimmed);
                        }
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed to rename'));
                    }
                });
            }
        });
    }

    /**
     * تصدير Preset واحد (.txpreset)
     */
    function exportPreset(preset) {
        if (!preset || !preset.category) {
            TEXTORO.UI.StatusBar.error('Invalid preset');
            return;
        }
        var fn = preset.fileName ? 'exportPresetByFileName' : 'exportPreset';
        var payload = preset.fileName
            ? { category: preset.category, fileName: preset.fileName }
            : { category: preset.category, id: preset.id };
        TEXTORO.HostBridge.run(fn, payload, function(res) {
            if (res && res.success) {
                TEXTORO.UI.StatusBar.success('Exported: ' + (preset.name || 'preset'));
            } else if (res && res.error && String(res.error).toLowerCase().indexOf('cancel') !== -1) {
                TEXTORO.UI.StatusBar.set('Export cancelled', '');
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Export failed'));
            }
        });
    }

    /**
     * تصدير كل البريسات المخصصة (.txpack)
     */
    function exportAll() {
        TEXTORO.HostBridge.run('exportAllPresets', null, function(res) {
            if (res && res.success) {
                TEXTORO.UI.StatusBar.success(res.message || 'Presets exported');
            } else if (res && res.error && String(res.error).toLowerCase().indexOf('cancel') !== -1) {
                TEXTORO.UI.StatusBar.set('Export cancelled', '');
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Export failed'));
            }
        });
    }

    /**
     * استيراد Preset أو حزمة (.txpreset / .txpack)
     */
    function importPresets() {
        TEXTORO.HostBridge.run('importPresets', null, function(res) {
            if (res && res.success) {
                TEXTORO.UI.StatusBar.success(res.message || 'Presets imported');
                if (TEXTORO.Panels.Presets && TEXTORO.Panels.Presets.load) {
                    TEXTORO.Panels.Presets.load(true);
                }
            } else if (res && res.error && String(res.error).toLowerCase().indexOf('cancel') !== -1) {
                TEXTORO.UI.StatusBar.set('Import cancelled', '');
            } else {
                TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Import failed'));
            }
        });
    }

    return {
        normalizeCategory: normalizeCategory,
        applyPreset: applyPreset,
        applyFromHub: applyFromHub,
        confirmDelete: confirmDelete,
        renamePreset: renamePreset,
        exportPreset: exportPreset,
        exportAll: exportAll,
        importPresets: importPresets,
        saveFromLayer: saveFromLayer
    };
})();

function applyPresetFromHub(preset) { TEXTORO.Ops.Presets.applyFromHub(preset); }
function confirmDeletePreset(preset) { TEXTORO.Ops.Presets.confirmDelete(preset); }
function savePresetFromLayer(category) { TEXTORO.Ops.Presets.saveFromLayer(category); }
