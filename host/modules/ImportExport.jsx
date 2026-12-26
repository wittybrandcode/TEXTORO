/**
 * TEXTORO - Import/Export Module
 * استيراد وتصدير البريسات
 * v1.0.0
 * 
 * التبعيات:
 * - Config.jsx
 * - Utilities.jsx
 * - PresetManager.jsx
 */

_debugLog("[TEXTORO] Loading ImportExport module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// Module load flag
var IMPORTEXPORT_MODULE_LOADED = true;

// ═══════════════════════════════════════════════════════════════════
// EXPORT FUNCTIONS - دوال التصدير
// ═══════════════════════════════════════════════════════════════════

/**
 * تصدير بريست واحد
 * @param {string} optsJSON - {category, id}
 * @returns {string} JSON response with preset data
 */
/**
 * قراءة ملف UTF-8 بأمان وإغلاقه دائماً عبر try/finally
 * @param {File} fileObj
 * @returns {string|null}
 */
function _readUtf8FileSafe(fileObj) {
    if (!fileObj || !fileObj.exists || (fileObj instanceof Folder)) return null;
    fileObj.encoding = "UTF-8";
    if (!fileObj.open("r")) return null;
    try {
        return fileObj.read();
    } finally {
        fileObj.close();
    }
}

/**
 * كتابة ملف UTF-8 بأمان وإغلاقه دائماً عبر try/finally
 * @param {File} fileObj
 * @param {string} content
 * @returns {boolean}
 */
function _writeUtf8FileSafe(fileObj, content) {
    if (!fileObj || (fileObj instanceof Folder)) return false;
    fileObj.encoding = "UTF-8";
    if (!fileObj.open("w")) return false;
    try {
        return !!fileObj.write(content);
    } finally {
        fileObj.close();
    }
}
function exportPreset(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts || !opts.category || !opts.id) return error("Missing category or preset id");
        if (typeof _isAllowedPresetCategory === "function" && !_isAllowedPresetCategory(opts.category)) {
            return error("Invalid preset category: " + opts.category);
        }
        
        var category = (typeof _normalizePresetCategory === "function") ? (_normalizePresetCategory(opts.category) || opts.category) : opts.category;
        var id = opts.id;
        
        var builtinPath = getBuiltinPresetsPath();
        var userPath = getPresetsPath();
        
        var preset = null;
        var paths = [userPath, builtinPath];
        
        for (var p = 0; p < paths.length; p++) {
            var indexPath = paths[p] + category + "/_index.json";
            var indexFile = new File(indexPath);
            
            if (indexFile.exists) {
                var indexContent = _readUtf8FileSafe(indexFile);
                if (indexContent !== null) {
                    var index = safeJSONParse(indexContent, null);
                    if (index && index.presets && (typeof txIsArray === "function" ? txIsArray(index.presets) : (index.presets instanceof Array))) {
                        for (var i = 0; i < index.presets.length; i++) {
                            if (index.presets[i].id === id) {
                                var presetFileName = index.presets[i].file;
                                if (typeof _isSafePresetFileName === "function" && !_isSafePresetFileName(presetFileName)) continue;
                                var presetPath = paths[p] + category + "/" + presetFileName;
                                var presetFile = new File(presetPath);
                                
                                var presetContent = _readUtf8FileSafe(presetFile);
                                if (presetContent !== null) {
                                    preset = safeJSONParse(presetContent, null);
                                }
                                break;
                            }
                        }
                    }
                }
            }
            if (!preset) {
                // Disk-scan fallback for auto-discovered user & builtin presets
                var scanDir = new Folder(paths[p] + category + "/");
                if (scanDir.exists) {
                    var sFiles = scanDir.getFiles("*.json");
                    for (var si = 0; si < sFiles.length; si++) {
                        var sf = sFiles[si];
                        if (!sf || sf.name.charAt(0) === "_") continue;
                        var sRaw = _readUtf8FileSafe(sf);
                        if (sRaw === null) continue;
                        var sObj = safeJSONParse(sRaw, null);
                        if (sObj && sObj.id === id) {
                            preset = sObj;
                            break;
                        }
                    }
                }
            }
            
            if (preset) break;
        }
        
        if (!preset) {
            return error("Preset not found: " + id);
        }
        
        // فتح نافذة حفظ الملف
        var saveFile = File.saveDialog("Export Preset", "TEXTORO Preset:*.txpreset");
        if (!saveFile) {
            return error("Export cancelled");
        }
        
        // إضافة الامتداد إذا لم يكن موجوداً (غير حساس لحالة الأحرف)
        if (!/\.txpreset$/i.test(saveFile.name)) {
            saveFile = new File(saveFile.fsName + ".txpreset");
        }
        
        // إضافة metadata للتصدير
        preset.exportedAt = _getISODate();
        preset.exportVersion = CONFIG.VERSION;
        
        if (typeof JSON === "undefined" || typeof JSON.stringify !== "function") {
            return error("JSON serializer is unavailable");
        }
        var jsonOutput = JSON.stringify(preset, null, 2);
        if (!_writeUtf8FileSafe(saveFile, jsonOutput)) {
            return error("Failed to write preset data to disk: " + saveFile.fsName);
        }
        
        return success("Preset exported", { path: saveFile.fsName });
        
    } catch(e) {
        return error("exportPreset error: " + e.toString());
    }
}

/**
 * تصدير كل البريسات
 * @returns {string} JSON response
 */
function exportAllPresets() {
    try {
        var allPresets = {
            version: CONFIG.VERSION,
            exportedAt: _getISODate(),
            presets: {
                type: [],
                box: [],
                compound: [],
                motion: [],
                templates: []
            }
        };

        // تصدير جميع الفئات الرسمية المعتمدة (مع دعم استيراد الفئات القديمة أيضاً)
        var categories = ["type", "box", "compound", "motion", "templates"];
        var userPath = getPresetsPath();
        
        for (var c = 0; c < categories.length; c++) {
            var category = categories[c];
            var seenExportIds = {};
            var indexPath = userPath + category + "/_index.json";
            var indexFile = new File(indexPath);
            
            if (indexFile.exists) {
                var idxRaw = _readUtf8FileSafe(indexFile);
                var index = (idxRaw !== null) ? safeJSONParse(idxRaw, null) : null;
                if (index && index.presets) {
                    for (var i = 0; i < index.presets.length; i++) {
                        var entry = index.presets[i];
                        if (entry.builtin) continue; // تخطي المدمجة
                        if (typeof _isSafePresetFileName === "function" && !_isSafePresetFileName(entry.file)) continue;
                        var presetPath = userPath + category + "/" + entry.file;
                        var presetRaw = _readUtf8FileSafe(new File(presetPath));
                        if (presetRaw !== null) {
                            var preset = safeJSONParse(presetRaw, null);
                            if (preset) {
                                allPresets.presets[category].push(preset);
                                if (preset.id) seenExportIds[preset.id] = true;
                            }
                        }
                    }
                }
            }
            // Include auto-discovered user JSON presets not yet listed in _index.json
            var catDir = new Folder(userPath + category + "/");
            if (catDir.exists) {
                var diskFiles = catDir.getFiles("*.json");
                for (var di = 0; di < diskFiles.length; di++) {
                    var df = diskFiles[di];
                    if (!df || df.name.charAt(0) === "_" || df.name.indexOf(".bak-") !== -1 || df.name.indexOf(".tmp") !== -1) continue;
                    var dRaw = _readUtf8FileSafe(df);
                    if (dRaw === null) continue;
                    var dObj = safeJSONParse(dRaw, null);
                    if (dObj && !dObj.builtin && dObj.values && (!dObj.id || !seenExportIds[dObj.id])) {
                        allPresets.presets[category].push(dObj);
                        if (dObj.id) seenExportIds[dObj.id] = true;
                    }
                }
            }
        }
        
        // فتح نافذة حفظ الملف
        var saveFile = File.saveDialog("Export All Presets", "TEXTORO Pack:*.txpack");
        if (!saveFile) {
            return error("Export cancelled");
        }
        
        // إضافة الامتداد إذا لم يكن موجوداً (غير حساس لحالة الأحرف)
        if (!/\.txpack$/i.test(saveFile.name)) {
            saveFile = new File(saveFile.fsName + ".txpack");
        }
        
        if (!_writeUtf8FileSafe(saveFile, JSON.stringify(allPresets, null, 2))) {
            return error("Failed to write presets pack to disk: " + saveFile.fsName);
        }
        
        // E-04: عدّ كل الفئات ديناميكياً
        var totalCount = 0;
        for (var ck in allPresets.presets) {
            if (allPresets.presets.hasOwnProperty(ck)) {
                totalCount += allPresets.presets[ck].length;
            }
        }
        return success("Exported " + totalCount + " presets", { path: saveFile.fsName, count: totalCount });
        
    } catch(e) {
        return error("exportAllPresets error: " + e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// IMPORT FUNCTIONS - دوال الاستيراد
// ═══════════════════════════════════════════════════════════════════

/**
 * استيراد بريست أو حزمة
 * @returns {string} JSON response
 */
function importPresets() {
    try {
        // فتح نافذة اختيار الملف
        var importFile = File.openDialog("Import Presets", "TEXTORO Files:*.txpreset;*.txpack,All Files:*.*");
        if (!importFile) {
            return error("Import cancelled");
        }
        
        var content = _readUtf8FileSafe(importFile);
        if (content === null) {
            return error("Cannot open import file: " + importFile.fsName);
        }
        
        var data = safeJSONParse(content, null);
        if (!data) return error("Invalid preset JSON file");
        var imported = 0;
        
        // التحقق من نوع الملف (دعم الفئات الرسمية + القديمة للتوافق العكسي)
        if (data.presets && (data.presets.type || data.presets.box || data.presets.compound || data.presets.templates ||
                             data.presets.mix || data.presets.motion || data.presets["motion-full"] || data.presets.toro)) {
            // ملف حزمة (.txpack) - كل الفئات
            var categories = ["type", "box", "compound", "motion", "templates", "mix", "motion-full", "toro"];
            
            for (var c = 0; c < categories.length; c++) {
                var category = categories[c];
                var presets = data.presets[category];
                
                if (!presets || !presets.length) continue;
                
                for (var i = 0; i < presets.length; i++) {
                    var preset = presets[i];
                    var result = _importSinglePreset(preset, category);
                    if (result) imported++;
                }
            }
        } else if (data.name && data.category && data.values) {
            // ملف بريست واحد (.txpreset) - SEC-02: فئة موثقة فقط (id اختياري حسب _schema.json)
            if (!_isAllowedPresetCategory(data.category)) {
                return error("Unsupported preset category: " + data.category);
            }
            var result = _importSinglePreset(data, data.category);
            if (result) imported = 1;
        } else {
            return error("Invalid preset file format");
        }
        
        if (imported === 0) {
            return error("No valid presets could be imported from file");
        }
        return success("Imported " + imported + " preset(s)", { count: imported });
        
    } catch(e) {
        return error("importPresets error: " + e.toString());
    }
}

/**
 * استيراد بريست واحد (دالة داخلية)
 * @param {Object} preset - كائن البريست
 * @param {string} category - الفئة
 * @returns {boolean} - نجاح أو فشل
 */
function _importSinglePreset(preset, category) {
    try {
        // SEC-02 + DATA-02: تحقق من شكل البريست والفئة قبل أي IO
        if (typeof preset !== "object" || preset === null) return false;
        if (typeof preset.name !== "string" || preset.name.replace(/\s/g, "") === "") return false;
        if (typeof preset.values !== "object" || preset.values === null || (preset.values instanceof Array)) return false;
        if (!_isAllowedPresetCategory(category)) return false;
        if (preset.category && !_isAllowedPresetCategory(preset.category)) return false;
        var normBucket = (typeof _normalizePresetCategory === "function") ? (_normalizePresetCategory(category) || category) : category;
        var normPresetCat = preset.category ? ((typeof _normalizePresetCategory === "function") ? (_normalizePresetCategory(preset.category) || preset.category) : preset.category) : normBucket;
        category = normPresetCat;
        preset.category = category;

        // إنشاء ID جديد واسم ملف فريد (لا overwrite أبداً)
        var newId = generatePresetId(category);
        var fileName = _createUniquePresetFileName(category, preset.name, newId);
        if (!_isSafePresetFileName(fileName)) return false;
        
        // تحديث البريست
        preset.id = newId;
        preset.builtin = false;
        preset.imported = true;
        preset.importedAt = _getISODate();
        
        // الحصول على مسار الـ Presets - عبر helper موثق
        var categoryPath = _getUserPresetCategoryFolder(category);
        if (!categoryPath) return false;
        
        // التأكد من وجود المجلد
        var categoryFolder = new Folder(categoryPath);
        if (!categoryFolder.exists) {
            categoryFolder.create();
        }
        
        // §4.4 atomic: كتابة الملف والـ index مع rollback
        preset.file = fileName;
        var written = _writeUserPreset(category, preset);
        if (!written) return false;
        var index = _readUserPresetIndex(category);
        if (!index.presets) index.presets = [];
        index.presets.push({
            id: newId,
            file: written,
            name: preset.name,
            icon: preset.icon || "📄",
            faIcon: preset.faIcon || preset.icon || "ph-bold ph-cards-three",
            modules: preset.modules || [category],
            tags: preset.tags || preset.modules || [category],
            builtin: false
        });
        if (!_writeUserPresetIndex(category, index)) {
            try { var _rb2 = _getUserPresetFile(category, written); if (_rb2 && _rb2.exists) _rb2.remove(); } catch (_eRb3) {}
            return false;
        }
        clearPresetCache(category);
        return true;
        
    } catch(e) {
        _debugLog("[TEXTORO] _importSinglePreset error: " + e.toString());
        return false;
    }
}

// ═══════════════════════════════════════════════════════════════════
// EXPORT BY FILENAME - تصدير بواسطة اسم الملف
// ═══════════════════════════════════════════════════════════════════

/**
 * تصدير بريست بواسطة اسم الملف (للنظام الجديد Auto-Discovery)
 * @param {string} optsJSON - {category, fileName}
 * @returns {string} JSON response
 */
function exportPresetByFileName(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var category = opts.category;
        var fileName = opts.fileName;
        
        if (!category || !fileName) {
            return error("Category and fileName required");
        }

        // SEC-02: حراسة الفئة واسم الملف قبل أي IO
        if (!_isAllowedPresetCategory(category)) {
            return error("Unsupported preset category: " + category);
        }
        if (!_isSafePresetFileName(fileName)) {
            return error("Invalid file name: " + fileName);
        }
        
        // تحميل البريست
        var preset = _loadPresetByFileName(category, fileName);
        if (!preset) {
            return error("Preset not found: " + fileName);
        }
        
        // فتح نافذة حفظ الملف مع الاسم المقترح عبر saveDlg (File.saveDialog يقبل وسيطين فقط)
        var defaultName = fileName.replace(/\.json$/i, ".txpreset");
        var saveFile = (new File(defaultName)).saveDlg("Export Preset", "TEXTORO Preset:*.txpreset");
        if (!saveFile) {
            return error("Export cancelled");
        }
        
        // إضافة الامتداد إذا لم يكن موجوداً (غير حساس لحالة الأحرف)
        if (!/\.txpreset$/i.test(saveFile.name)) {
            saveFile = new File(saveFile.fsName + ".txpreset");
        }
        
        // إنشاء نسخة نظيفة للتصدير بدون حقول وقت التشغيل (builtin / source / fileName)
        var exportPayload = {};
        for (var pk in preset) {
            if (!preset.hasOwnProperty(pk)) continue;
            if (pk === "builtin" || pk === "source" || pk === "fileName") continue;
            exportPayload[pk] = preset[pk];
        }
        exportPayload.exportedAt = _getISODate();
        exportPayload.exportVersion = CONFIG.VERSION;
        
        if (typeof JSON === "undefined" || typeof JSON.stringify !== "function") {
            return error("JSON serializer is unavailable");
        }
        var jsonOutputByFile = JSON.stringify(exportPayload, null, 2);
        if (!_writeUtf8FileSafe(saveFile, jsonOutputByFile)) {
            return error("Failed to write preset data to disk: " + saveFile.fsName);
        }
        
        return success("Preset exported", { path: saveFile.fsName });
        
    } catch(e) {
        return error("exportPresetByFileName error: " + e.toString());
    }
}

/**
 * استيراد بريست من مسار محدد (بدون نافذة)
 * @param {string} optsJSON - {filePath, category}
 * @returns {string} JSON response
 */
function importPresetFromPath(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var filePath = opts.filePath;
        var category = opts.category;
        
        if (typeof filePath !== "string" || !filePath) {
            return error("File path required");
        }
        
        if (filePath.indexOf("\0") !== -1 || filePath.indexOf("..") !== -1) {
            return error("Invalid preset file path");
        }
        if (!/\.(txpreset|json)$/i.test(filePath)) {
            return error("Unsupported preset file extension");
        }
        var importFile = new File(filePath);
        var content = _readUtf8FileSafe(importFile);
        if (content === null) {
            return error("Cannot open import file: " + importFile.fsName);
        }
        
        var preset = safeJSONParse(content, null);
        if (!preset) {
            return error("Invalid JSON in preset file");
        }
        
        // تحديد الفئة من البريست إذا لم تُحدد
        if (!category && preset.category) {
            category = preset.category;
        }
        
        if (!category) {
            return error("Category not specified");
        }

        // SEC-02: فئة موثقة فقط - يمنع traversal عبر payload
        if (!_isAllowedPresetCategory(category)) {
            return error("Unsupported preset category: " + category);
        }
        if (preset.category && !_isAllowedPresetCategory(preset.category)) {
            return error("Unsupported preset category in file: " + preset.category);
        }
        
        var result = _importSinglePreset(preset, category);
        if (result) {
            return success("Preset imported", { name: preset.name });
        } else {
            return error("Failed to import preset");
        }
        
    } catch(e) {
        return error("importPresetFromPath error: " + e.toString());
    }
}

_debugLog("[TEXTORO] ImportExport module loaded");
