/**
 * TEXTORO - Preset Manager Module
 * إدارة البريسات: تحميل، حفظ، حذف، تطبيق
 * v1.1.0 - ControllerManager Integration
 * 
 * التبعيات:
 * - Config.jsx
 * - Utilities.jsx
 * - ControllerManager.jsx
 * - TypewriterManager.jsx
 * - BoxManager.jsx
 * 
 * Changes in v1.1.0:
 * - Can use Controller Registry for preset validation
 * - Can use getControllerDefaults() for missing values
 */

_debugLog("[TEXTORO] Loading PresetManager module...");

var CONFIG = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : (typeof CONFIG !== "undefined" ? CONFIG : { DEBUG: false, TEXT: { RTL: "", LTR: "" } });
var BOX_CONFIG = (typeof $.global !== "undefined" && $.global.BOX_CONFIG) ? $.global.BOX_CONFIG : (typeof BOX_CONFIG !== "undefined" ? BOX_CONFIG : {});


// Module load flag
var PRESETMANAGER_MODULE_LOADED = true;

// ═══════════════════════════════════════════════════════════════════
// SETTINGS MANAGEMENT - إدارة الإعدادات
// ═══════════════════════════════════════════════════════════════════

// متغير لتخزين مسار الـ Presets المخصص
var _customPresetsPath = null;

/**
 * الحصول على مسار ملف الإعدادات
 * Note: _normalizePath is provided by Utilities.jsx (loaded first)
 */
function _getSettingsFilePath() {
    var docPath = _normalizePath(Folder.myDocuments.fsName) + "/TEXTORO/settings.json";
    var docFile = new File(docPath);
    if (docFile.exists) return docPath;
    
    var oldPath = _normalizePath(Folder.userData.fsName) + "/TEXTORO/settings.json";
    var oldFile = new File(oldPath);
    if (oldFile.exists) return oldPath;
    
    return docPath;
}

/**
 * تحميل الإعدادات من الملف
 */
function _loadSettings() {
    try {
        var settingsFile = new File(_getSettingsFilePath());
        if (typeof _recoverAtomicFile === "function") {
            _recoverAtomicFile(settingsFile);
        }
        if (settingsFile.exists) {
            settingsFile.encoding = "UTF-8";
            settingsFile.open("r");
            var content = settingsFile.read();
            settingsFile.close();
            var parsed = safeJSONParse(content, {});
            // Self-heal legacy double-stringified settings.json
            if (typeof parsed === "string") {
                var unwrapped = safeJSONParse(parsed, {});
                if (unwrapped && typeof unwrapped === "object") {
                    parsed = unwrapped;
                    try { _saveSettings(parsed); } catch(_eHealS) {}
                } else {
                    parsed = {};
                }
            }
            return (parsed && typeof parsed === "object") ? parsed : {};
        }
    } catch(e) {
        _debugLog("[TEXTORO] _loadSettings error: " + e.toString());
    }
    return {};
}

/**
 * حفظ الإعدادات في الملف
 */
function _saveSettings(settings) {
    try {
        if (!settings || typeof settings !== "object") return false;
        var textoroFolder = new Folder(_normalizePath(Folder.myDocuments.fsName) + "/TEXTORO/");
        if (!textoroFolder.exists) {
            textoroFolder.create();
        }
        
        var settingsFile = new File(_normalizePath(Folder.myDocuments.fsName) + "/TEXTORO/settings.json");
        if (typeof _atomicWriteJsonFile === "function") {
            return _atomicWriteJsonFile(settingsFile, settings);
        }
        var serialized = JSON.stringify(settings, null, 2);
        settingsFile.encoding = "UTF-8";
        if (!settingsFile.open("w")) return false;
        try { settingsFile.write(serialized); } finally { try { settingsFile.close(); } catch(_eSC) {} }
        return true;
    } catch(e) {
        _debugLog("[TEXTORO] _saveSettings error: " + e.toString());
        return false;
    }
}

// ═══════════════════════════════════════════════════════════════════
// PRESET CACHE SYSTEM - نظام الـ Cache للبريسات
// ═══════════════════════════════════════════════════════════════════

var _presetCache = {};

/**
 * الحصول على البريسات من الـ Cache
 */
function getCachedPresets(category) {
    return _presetCache[category] || null;
}

/**
 * حفظ البريسات في الـ Cache
 */
function setCachedPresets(category, presets) {
    _presetCache[category] = presets;
}

/**
 * مسح الـ Cache
 */
function clearPresetCache(category) {
    if (category) {
        delete _presetCache[category];
    } else {
        _presetCache = {};
    }
    return success("Cache cleared");
}

// ═══════════════════════════════════════════════════════════════════
// PRESET PATHS - مسارات البريسات
// ═══════════════════════════════════════════════════════════════════

var _resolvedPresetsPath = null;
var _foldersEnsuredForPath = null;
var _builtinPresetsPathCache = null;

/**
 * الحصول على مسار مجلد الـ Presets المخصصة
 * المجلد الافتراضي الكنسي هو Documents/TEXTORO/Presets لضمان الصلاحيات وسهولة التعديل اليدوي
 */
function getPresetsPath() {
    if (_resolvedPresetsPath && _foldersEnsuredForPath === _resolvedPresetsPath) {
        return _resolvedPresetsPath;
    }
    var settings = _loadSettings();
    
    if (settings.presetsPath) {
        var normalizedPath = _normalizePath(settings.presetsPath);
        var customFolder = new Folder(normalizedPath);
        if (customFolder.exists) {
            var pathWithSlash = normalizedPath + (normalizedPath.slice(-1) === "/" ? "" : "/");
            if (_foldersEnsuredForPath !== pathWithSlash) {
                _ensurePresetsFolders(pathWithSlash);
                _foldersEnsuredForPath = pathWithSlash;
            }
            _resolvedPresetsPath = pathWithSlash;
            return pathWithSlash;
        }
    }
    
    // المسار الموثوق والمرئي للمستخدم: Documents/TEXTORO/Presets/
    var docPath = _normalizePath(Folder.myDocuments.fsName) + "/TEXTORO/Presets/";
    var docFolder = new Folder(docPath);
    
    if (!docFolder.exists) {
        var textoroDocFolder = new Folder(_normalizePath(Folder.myDocuments.fsName) + "/TEXTORO/");
        if (!textoroDocFolder.exists) {
            try { textoroDocFolder.create(); } catch(_eDocParent) {}
        }
        try { docFolder.create(); } catch(_eDoc) {}
    }
    
    // ترحيل تلقائي لمرة واحدة لأي بريسات قديمة كانت في AppData/Roaming إن وجدت
    var oldAppDataSentinel = new File(docPath + ".migrated_appdata");
    if (!oldAppDataSentinel.exists) {
        var oldAppDataPath = _normalizePath(Folder.userData.fsName) + "/TEXTORO/presets/";
        var oldAppDataFolder = new Folder(oldAppDataPath);
        if (oldAppDataFolder.exists) {
            try {
                var subCats = ["type", "box", "motion", "compound", "templates"];
                for (var sc = 0; sc < subCats.length; sc++) {
                    var oSub = new Folder(oldAppDataPath + subCats[sc] + "/");
                    var nSub = new Folder(docPath + subCats[sc] + "/");
                    if (oSub.exists) {
                        if (!nSub.exists) nSub.create();
                        var oFiles = oSub.getFiles("*.json");
                        for (var ofi = 0; ofi < oFiles.length; ofi++) {
                            var oF = oFiles[ofi];
                            if (oF.name.charAt(0) !== '_') {
                                var destFile = new File(nSub.fsName + "/" + oF.name);
                                if (!destFile.exists) {
                                    oF.copy(destFile.fsName);
                                }
                            }
                        }
                    }
                }
            } catch (_eMigrate) {}
        }
        try {
            oldAppDataSentinel.encoding = "UTF-8";
            if (oldAppDataSentinel.open("w")) {
                oldAppDataSentinel.write("1");
                oldAppDataSentinel.close();
            }
        } catch (_eSentinel) {}
    }
    
    if (_foldersEnsuredForPath !== docPath) {
        _ensurePresetsFolders(docPath);
        _foldersEnsuredForPath = docPath;
    }
    _resolvedPresetsPath = docPath;
    return docPath;
}

/**
 * التأكد من وجود المجلدات الفرعية للـ Presets
 */
function _ensurePresetsFolders(basePath) {
    var path = basePath + (basePath.slice(-1) === "/" ? "" : "/");
    
    var folders = ["type", "box", "motion", "compound", "templates"];
    // Automatic one-time migration from legacy folders without overwriting user edits or resurrecting deleted presets
    var settings = null;
    try { settings = _loadSettings(); } catch(_eLoadMig) {}
    if (!settings || !settings.migratedLegacyFolders) {
        var legacyMap = { "toro": "templates", "mix": "compound", "motion-full": "motion" };
        for (var leg in legacyMap) {
            if (!legacyMap.hasOwnProperty(leg)) continue;
            var oldDir = new Folder(path + leg + "/");
            var targetDir = new Folder(path + legacyMap[leg] + "/");
            if (oldDir.exists) {
                try {
                    if (!targetDir.exists) targetDir.create();
                    var oldFiles = oldDir.getFiles("*.json");
                    for (var oi = 0; oi < oldFiles.length; oi++) {
                        var of = oldFiles[oi];
                        if (of.name !== "_index.json") {
                            var destFile = new File(targetDir.fsName + "/" + of.name);
                            if (!destFile.exists) {
                                of.copy(destFile.fsName);
                            }
                        }
                    }
                } catch(_eMig) {}
            }
        }
        try {
            if (!settings) settings = {};
            settings.migratedLegacyFolders = true;
            _saveSettings(settings);
        } catch(_eSaveMig) {}
    }
    for (var i = 0; i < folders.length; i++) {
        var f = new Folder(path + folders[i] + "/");
        if (!f.exists) f.create();
        _ensureIndexFile(path + folders[i] + "/");
    }
}

/**
 * التأكد من وجود ملف _index.json وصلاحيته
 */
function _ensureIndexFile(folderPath) {
    var indexFile = new File(folderPath + "_index.json");
    // CRITICAL: Recover any interrupted atomic NTFS commit (.bak/.journal) BEFORE deciding index is missing!
    if (typeof _recoverAtomicFile === "function") {
        _recoverAtomicFile(indexFile);
    }
    var needsCreate = false;
    
    if (!indexFile.exists) {
        needsCreate = true;
    } else {
        try {
            indexFile.encoding = "UTF-8";
            indexFile.open("r");
            var content = indexFile.read();
            indexFile.close();
            
            if (!content || content.length < 2) {
                needsCreate = true;
            } else {
                var parsed = safeJSONParse(content, null);
                if (!parsed || !parsed.presets) {
                    needsCreate = true;
                }
            }
        } catch(e) {
            needsCreate = true;
        }
    }
    
    if (needsCreate) {
        var rebuilt = { presets: [] };
        // Rebuild entries from valid JSON preset files on disk instead of wiping index to empty
        try {
            var dirF = new Folder(folderPath);
            if (dirF.exists) {
                var jsonFiles = dirF.getFiles("*.json");
                for (var jf = 0; jf < jsonFiles.length; jf++) {
                    var candF = jsonFiles[jf];
                    if (!(candF instanceof File)) continue;
                    var cName = (typeof txDecodeFileName === "function") ? txDecodeFileName(candF) : String(candF.displayName || candF.name || "");
                    if (cName === "_index.json" || cName.charAt(0) === "_") continue;
                    var loadedC = loadPresetSafe(candF);
                    if (loadedC && loadedC.success && loadedC.preset) {
                        var pr = loadedC.preset;
                        rebuilt.presets.push({
                            id: pr.id || cName.replace(/\.json$/i, ""),
                            file: cName,
                            name: pr.name,
                            icon: pr.icon || "📄",
                            faIcon: pr.faIcon || pr.icon || "ph-bold ph-cards-three",
                            modules: pr.modules || [],
                            tags: pr.tags || pr.modules || [],
                            builtin: false
                        });
                    }
                }
            }
        } catch(_eRebIdx) {}
        if (typeof _atomicWriteJsonFile === "function") {
            _atomicWriteJsonFile(indexFile, rebuilt);
        } else {
            indexFile.encoding = "UTF-8";
            if (indexFile.open("w")) {
                try { indexFile.write(JSON.stringify(rebuilt, null, 2)); } finally { try { indexFile.close(); } catch(_eIC) {} }
            }
        }
    }
}

/**
 * الحصول على مسار الـ Presets المدمجة
 * يستخدم getExtensionPath() من Utilities.jsx للكشف الديناميكي
 */
function getBuiltinPresetsPath() {
    if (_builtinPresetsPathCache) return _builtinPresetsPathCache;
    // Method 1: Use dynamic path detection from Utilities
    var basePath = getExtensionPath();
    if (basePath) {
        var testPath = basePath + "config/presets/";
        var testFolder = new Folder(testPath);
        if (testFolder.exists) {
            _builtinPresetsPathCache = testPath;
            return testPath;
        }
    }
    
    // Method 2: Try from script file location
    try {
        var scriptFile = new File($.fileName);
        if (scriptFile.exists && scriptFile.parent && scriptFile.parent.parent) {
            var rootDir = (scriptFile.parent.name === "modules" && scriptFile.parent.parent.parent)
                ? scriptFile.parent.parent.parent
                : scriptFile.parent.parent;
            var testPath2 = _normalizePath(rootDir.fsName) + "/config/presets/";
            var testFolder2 = new Folder(testPath2);
            if (testFolder2.exists) {
                _builtinPresetsPathCache = testPath2;
                return testPath2;
            }
        }
    } catch(e) {
        _debugLog("[TEXTORO] getBuiltinPresetsPath error: " + e.toString());
    }
    
    // Method 3: Platform-specific fallbacks
    var platform = $.os.indexOf("Windows") !== -1 ? "win" : "mac";
    
    if (platform === "win") {
        var winPaths = [
            "C:/Program Files (x86)/Common Files/Adobe/CEP/extensions/TEXTORO/config/presets/",
            "C:/Program Files/Common Files/Adobe/CEP/extensions/TEXTORO/config/presets/"
        ];
        if (typeof Folder !== "undefined" && Folder.userData) {
            winPaths.push(_normalizePath(Folder.userData.fsName) + "/Adobe/CEP/extensions/TEXTORO/config/presets/");
        }
        for (var i = 0; i < winPaths.length; i++) {
            var folder = new Folder(winPaths[i]);
            if (folder.exists) { _builtinPresetsPathCache = winPaths[i]; return winPaths[i]; }
        }
        return winPaths[0];
    } else {
        var macPaths = [
            "~/Library/Application Support/Adobe/CEP/extensions/TEXTORO/config/presets/",
            "/Library/Application Support/Adobe/CEP/extensions/TEXTORO/config/presets/"
        ];
        for (var j = 0; j < macPaths.length; j++) {
            var folder = new Folder(macPaths[j]);
            if (folder.exists) { _builtinPresetsPathCache = macPaths[j]; return macPaths[j]; }
        }
        return macPaths[0];
    }
}

// ═══════════════════════════════════════════════════════════════════
// PRESET LOADING - تحميل البريسات
// ═══════════════════════════════════════════════════════════════════

/**
 * تطبيع وترحيل بنية البريست داخلياً (v1 -> v2) بدون تعديل الملفات المدمجة على القرص
 */
function _normalizePresetSchema(preset) {
    if (!preset || typeof preset !== "object") return preset;
    if (preset.schemaVersion === undefined || preset.schemaVersion === null) {
        preset.schemaVersion = 1;
    }
    if (preset.category) {
        var normC = _normalizePresetCategory(preset.category);
        if (normC) preset.category = normC;
    }
    if (!preset.modules || !(preset.modules instanceof Array) || preset.modules.length === 0) {
        var inferred = [];
        var vals = preset.values || {};
        if (preset.category === "type") inferred.push("type");
        else if (preset.category === "box") inferred.push("box");
        else if (preset.category === "motion") inferred.push("motion");
        else {
            if (vals.type && typeof vals.type === "object") inferred.push("type");
            if (vals.box && typeof vals.box === "object") inferred.push("box");
            if (vals.motion && typeof vals.motion === "object") inferred.push("motion");
        }
        if (inferred.length > 0) preset.modules = inferred;
    }
    return preset;
}

/**
 * تحميل Preset بشكل آمن مع معالجة الأخطاء
 */
function loadPresetSafe(file) {
    try {
        if (typeof _recoverAtomicFile === "function") {
            _recoverAtomicFile(file);
        }
        file.encoding = "UTF-8";
        if (!file.open("r")) {
            throw new Error("Cannot open file");
        }
        
        var content = file.read();
        file.close();
        
        if (!content || content.length < 2) {
            throw new Error("Empty file");
        }
        
        var preset = safeJSONParse(content, null);
        // Self-heal legacy double-stringified user preset files
        if (typeof preset === "string") {
            var unwrappedP = safeJSONParse(preset, null);
            if (unwrappedP && typeof unwrappedP === "object" && unwrappedP.name) {
                preset = unwrappedP;
                try {
                    if (typeof _atomicWriteJsonFile === "function") _atomicWriteJsonFile(file, preset);
                } catch(_eHealP) {}
            } else {
                preset = null;
            }
        }
        if (!preset || typeof preset !== "object") {
            throw new Error("Invalid preset JSON");
        }
        
        if (!preset.name) {
            throw new Error("Missing 'name' field");
        }
        
        preset = _normalizePresetSchema(preset);
        return { success: true, preset: preset };
        
    } catch(e) {
        _debugLog("[TEXTORO] Preset error (" + file.name + "): " + e.message);
        return { success: false, error: e.message };
    }
}

/**
 * تحميل Preset بواسطة اسم الملف (Auto-Discovery)
 */
function _loadPresetByFileName(category, fileName) {
    if (!_isAllowedPresetCategory(category)) {
        _debugLog("[TEXTORO] _loadPresetByFileName - unsupported category: " + category);
        return null;
    }
    category = _normalizePresetCategory(category) || category;
    if (!_isSafePresetFileName(fileName)) {
        _debugLog("[TEXTORO] _loadPresetByFileName - unsafe fileName: " + fileName);
        return null;
    }
    // البحث في البريسات المدمجة أولاً
    var builtinPath = getBuiltinPresetsPath() + category + "/" + fileName;
    var builtinFile = new File(builtinPath);
    
    if (builtinFile.exists) {
        var result = loadPresetSafe(builtinFile);
        if (result.success) {
            result.preset.fileName = fileName;
            result.preset.source = "builtin";
            result.preset.builtin = true;
            return result.preset;
        }
    }
    
    // البحث في البريسات المخصصة
    var userPath = getPresetsPath() + category + "/" + fileName;
    var userFile = new File(userPath);
    
    if (userFile.exists) {
        var uResult = loadPresetSafe(userFile);
        if (uResult.success) {
            uResult.preset.fileName = fileName;
            uResult.preset.source = "user";
            uResult.preset.builtin = false;
            return uResult.preset;
        }
    }
    
    _debugLog("[TEXTORO] _loadPresetByFileName - not found: " + category + "/" + fileName);
    return null;
}

// ═══════════════════════════════════════════════════════════════════
// SEC-02: PRESET SECURITY BOUNDARIES - حدود أمان البريسات
// allowlist للفئات + حراسة أسماء الملفات والمسارات
// ═══════════════════════════════════════════════════════════════════

var PRESET_CATEGORIES_ALLOWED = {
    "templates": true,
    "compound": true,
    "type": true,
    "box": true,
    "motion": true,
    // Legacy backward compatibility
    "toro": true,
    "mix": true,
    "motion-full": true
};

function _isAllowedPresetCategory(category) {
    return typeof category === "string" && PRESET_CATEGORIES_ALLOWED[category] === true;
}

function _normalizePresetCategory(category) {
    if (typeof category !== "string") return null;
    var c = category.toLowerCase();
    if (c === "toro") return "templates";
    if (c === "mix") return "compound";
    if (c === "motion-full") return "motion";
    return PRESET_CATEGORIES_ALLOWED[c] === true ? c : null;
}

function _isSafePresetFileName(fileName) {
    if (typeof fileName !== "string" || fileName.length === 0 || fileName.length > 128) return false;
    if (fileName.indexOf("/") !== -1 || fileName.indexOf("\\") !== -1 || fileName.indexOf(":") !== -1) return false;
    if (fileName.indexOf("..") !== -1 || fileName.charAt(0) === ".") return false;
    if (/[\x00-\x1F<>|?*"]/.test(fileName)) return false;
    if (!/\.json$/i.test(fileName)) return false;
    var lower = fileName.toLowerCase();
    if (lower === "_index.json") return false;
    var stem = lower.replace(/\.json$/i, "").replace(/^\s+|\s+$/g, "");
    if (!stem) return false;
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)) return false;
    return true;
}

function _getUserPresetCategoryFolder(category) {
    var norm = _normalizePresetCategory(category);
    if (!norm) return null;
    var base = getPresetsPath();
    if (!base) return null;
    return base + norm + "/";
}

function _getUserPresetFile(category, fileName) {
    var catPath = _getUserPresetCategoryFolder(category);
    if (!catPath) return null;
    if (!_isSafePresetFileName(fileName)) return null;
    return new File(catPath + fileName);
}

// DATA-02: اسم ملف فريد دائماً - لا overwrite أبداً (يلحق -2، -3...) ويفحص المدمج والمخصص
function _createUniquePresetFileName(category, displayName, preferredId) {
    var base = String(displayName || "").toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
    if (!base) base = String(preferredId || "preset");
    if (base.length > 80) base = base.substring(0, 80).replace(/-+$/, "");
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(base) || base === "_index") {
        base = "preset-" + base;
    }
    var norm = _normalizePresetCategory(category) || category;
    var catPath = _getUserPresetCategoryFolder(norm);
    var builtinPath = getBuiltinPresetsPath() + norm + "/";
    var candidate = base + ".json";
    if (!catPath) return candidate;
    var n = 2;
    while (((new File(catPath + candidate)).exists || (new File(builtinPath + candidate)).exists) && n < 1000) {
        candidate = base + "-" + n + ".json";
        n++;
    }
    return candidate;
}

function _findUserPresetDiskFileById(category, id) {
    var catPath = _getUserPresetCategoryFolder(category);
    if (!catPath) return null;
    var folder = new Folder(catPath);
    if (!folder.exists) return null;
    var files = folder.getFiles("*.json");
    for (var fi = 0; fi < files.length; fi++) {
        var f = files[fi];
        var decFName = (typeof txDecodeFileName === "function") ? txDecodeFileName(f) : String((f && (f.displayName || f.name)) || "");
        if (!f || !_isSafePresetFileName(decFName)) continue;
        try {
            f.encoding = "UTF-8";
            if (!f.open("r")) continue;
            var raw = "";
            try { raw = f.read(); } finally { try { f.close(); } catch(_eFC) {} }
            var obj = safeJSONParse(raw, null);
            if (obj && obj.id === id) return { file: f, fileName: decFName, preset: obj };
        } catch(_eDF) {}
    }
    return null;
}

// Shared CRUD helpers - Phase 3 (§4.4 atomic policy)
function _readUserPresetIndex(category) {
    var catPath = _getUserPresetCategoryFolder(category);
    if (!catPath) return { presets: [] };
    var indexFile = new File(catPath + "_index.json");
    if (typeof _recoverAtomicFile === "function") {
        _recoverAtomicFile(indexFile);
    }
    if (!indexFile.exists) return { presets: [] };
    try {
        indexFile.encoding = "UTF-8";
        if (!indexFile.open("r")) return { presets: [] };
        var raw = indexFile.read();
        indexFile.close();
        var parsed = safeJSONParse(raw, null);
        if (!parsed || !parsed.presets || !(parsed.presets instanceof Array)) return { presets: [] };
        return parsed;
    } catch (e) {
        return { presets: [] };
    }
}

function _writeUserPresetIndex(category, indexObj) {
    var catPath = _getUserPresetCategoryFolder(category);
    if (!catPath) return false;
    var catFolder = new Folder(catPath);
    if (!catFolder.exists) {
        try { catFolder.create(); } catch (_eDir) {}
    }
    var target = new File(catPath + "_index.json");
    if (typeof _atomicWriteJsonFile === "function") {
        return _atomicWriteJsonFile(target, indexObj);
    }
    try {
        var payload = JSON.stringify(indexObj, null, 2);
        target.encoding = "UTF-8";
        if (!target.open("w")) return false;
        var ok = target.write(payload);
        target.close();
        return ok !== false;
    } catch (e) {
        return false;
    }
}

function _findIndexEntryById(indexObj, id) {
    if (!indexObj || !indexObj.presets) return -1;
    for (var i = 0; i < indexObj.presets.length; i++) {
        if (indexObj.presets[i].id === id) return i;
    }
    return -1;
}

function _writeUserPreset(category, presetObj) {
    if (!presetObj || typeof presetObj !== "object") return null;
    if (typeof presetObj.name !== "string" || !presetObj.name.replace(/^\s+|\s+$/g, "")) {
        presetObj.name = String(presetObj.id || "Untitled Preset");
    }
    var fileName = presetObj.file || _createUniquePresetFileName(category, presetObj.name, presetObj.id);
    if (!_isSafePresetFileName(fileName)) return null;
    var catPath = _getUserPresetCategoryFolder(category);
    if (!catPath) return null;
    var catFolder = new Folder(catPath);
    if (!catFolder.exists) {
        try { catFolder.create(); } catch (_eDir2) {}
    }
    var target = new File(catPath + fileName);
    if (typeof _atomicWriteJsonFile === "function") {
        if (!_atomicWriteJsonFile(target, presetObj)) return null;
        presetObj.file = fileName;
        return fileName;
    }
    try {
        var payload = JSON.stringify(presetObj, null, 2);
        target.encoding = "UTF-8";
        if (!target.open("w")) return null;
        var ok = target.write(payload);
        target.close();
        if (ok === false) return null;
        presetObj.file = fileName;
        return fileName;
    } catch (e) {
        return null;
    }
}

function _deleteUserPreset(category, id) {
    var indexObj = _readUserPresetIndex(category);
    var idx = _findIndexEntryById(indexObj, id);
    if (idx === -1) return false;
    var entry = indexObj.presets[idx];
    if (entry.builtin) return false;
    var fileName = entry.file;
    if (!_isSafePresetFileName(fileName)) return false;
    var file = _getUserPresetFile(category, fileName);
    var existedBefore = file && file.exists;
    if (file && file.exists) file.remove();
    indexObj.presets.splice(idx, 1);
    if (!_writeUserPresetIndex(category, indexObj)) {
        return false;
    }
    clearPresetCache(category);
    return true;
}

/**
 * تحميل مصفوفة البريسات داخلياً بدون تسلسل JSON مزدوج (Zero-Serialization Internal API)
 */
function _loadPresetsData(category, forceReload) {
    if (!category || !_isAllowedPresetCategory(category)) return null;
    category = _normalizePresetCategory(category) || category;

    if (!forceReload) {
        var cached = getCachedPresets(category);
        if (cached) return { presets: cached, fromCache: true };
    }

    var presets = [];
    // 1. قراءة البريسات المدمجة
    var builtinPath = getBuiltinPresetsPath() + category + "/";
    var builtinFolder = new Folder(builtinPath);

    if (builtinFolder.exists) {
        var builtinFiles = builtinFolder.getFiles("*.json");
        for (var i = 0; i < builtinFiles.length; i++) {
            var file = builtinFiles[i];
            var bName = (typeof txDecodeFileName === "function") ? txDecodeFileName(file) : String(file.displayName || file.name || "");
            if (bName.charAt(0) === '_') continue;
            var result = loadPresetSafe(file);
            if (result.success) {
                result.preset.fileName = bName;
                result.preset.filePath = file.fsName;
                result.preset.source = "builtin";
                if (result.preset.builtin === undefined) result.preset.builtin = true;
                presets.push(result.preset);
            }
        }
    }

    // 2. قراءة البريسات المخصصة
    var userPath = getPresetsPath() + category + "/";
    var userFolder = new Folder(userPath);

    if (userFolder.exists) {
        var userFiles = userFolder.getFiles("*.json");
        for (var j = 0; j < userFiles.length; j++) {
            var uFile = userFiles[j];
            var uName = (typeof txDecodeFileName === "function") ? txDecodeFileName(uFile) : String(uFile.displayName || uFile.name || "");
            if (uName.charAt(0) === '_') continue;
            var uResult = loadPresetSafe(uFile);
            if (uResult.success) {
                uResult.preset.fileName = uName;
                uResult.preset.filePath = uFile.fsName;
                uResult.preset.source = "user";
                if (uResult.preset.builtin === undefined) uResult.preset.builtin = false;
                presets.push(uResult.preset);
            }
        }
    }

    // 3. ترتيب البريسات
    presets.sort(function(a, b) {
        if (a.builtin && !b.builtin) return -1;
        if (!a.builtin && b.builtin) return 1;
        return (a.name || "").localeCompare(b.name || "");
    });

    // 4. حفظ في الـ Cache
    setCachedPresets(category, presets);
    return { presets: presets, fromCache: false };
}

/**
 * تحميل Presets حسب الفئة (Auto-Discovery)
 */
function loadPresets(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var category = opts.category;
        var forceReload = opts.forceReload || false;
        
        if (!category) return error("No category provided");
        if (!_isAllowedPresetCategory(category)) return error("Unsupported preset category: " + category);
        
        var data = _loadPresetsData(category, forceReload);
        if (!data) return error("Failed to load presets");
        return success("", data);
        
    } catch(e) {
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// PRESET CRUD - إنشاء، قراءة، تحديث، حذف
// ═══════════════════════════════════════════════════════════════════

/**
 * إنشاء معرف فريد للـ Preset
 */
function generatePresetId(category) {
    return category + "_user_" + (new Date()).getTime().toString(36) + Math.random().toString(36).substring(2, 6);
}

/**
 * اكتشاف البريسات المدمجة تلقائياً لفئة موحدة (بدون الاعتماد على _index.json)
 */
function _discoverBuiltinPresets(normCat) {
    var list = [];
    var builtinDir = new Folder(getBuiltinPresetsPath() + normCat + "/");
    if (!builtinDir.exists) return list;
    var files = builtinDir.getFiles("*.json");
    for (var i = 0; i < files.length; i++) {
        var f = files[i];
        var bfName = (typeof txDecodeFileName === "function") ? txDecodeFileName(f) : String((f && (f.displayName || f.name)) || "");
        if (!f || bfName.charAt(0) === "_") continue;
        var loaded = loadPresetSafe(f);
        if (loaded.success && loaded.preset) {
            var bp = loaded.preset;
            bp.file = bfName;
            bp.fileName = bfName;
            bp.category = normCat;
            bp.source = "builtin";
            bp.builtin = true;
            list.push(bp);
        }
    }
    return list;
}

/**
 * قراءة قائمة الـ Presets لفئة معينة
 */
function _discoverUserPresets(category) {
    var list = [];
    var seenFiles = {};
    var userDirPath = getPresetsPath() + category + "/";
    var userIndexFile = new File(userDirPath + "_index.json");

    if (userIndexFile.exists) {
        try {
            userIndexFile.encoding = "UTF-8";
            if (userIndexFile.open("r")) {
                var userContent = "";
                try { userContent = userIndexFile.read(); } finally { try { userIndexFile.close(); } catch(_eUc) {} }
                if (userContent && userContent.length > 2) {
                    var userIndex = safeJSONParse(userContent, null);
                    if (userIndex && userIndex.presets) {
                        for (var j = 0; j < userIndex.presets.length; j++) {
                            var up = userIndex.presets[j];
                            if (!up || !_isSafePresetFileName(up.file)) continue;
                            var chkF = new File(userDirPath + up.file);
                            if (!chkF.exists) continue;
                            up.category = category;
                            up.source = "user";
                            list.push(up);
                            seenFiles[up.file] = true;
                        }
                    }
                }
            }
        } catch(userErr) {}
    }

    try {
        var userFolder = new Folder(userDirPath);
        if (userFolder.exists) {
            var files = userFolder.getFiles("*.json");
            for (var fi = 0; fi < files.length; fi++) {
                var f = files[fi];
                var ufName = (typeof txDecodeFileName === "function") ? txDecodeFileName(f) : String((f && (f.displayName || f.name)) || "");
                if (!f || ufName.charAt(0) === "_" || ufName.indexOf(".bak-") !== -1 || ufName.indexOf(".tmp") !== -1) continue;
                if (seenFiles.hasOwnProperty(ufName)) continue;
                var loaded = loadPresetSafe(f);
                if (loaded.success && loaded.preset && !loaded.preset.builtin) {
                    var p = loaded.preset;
                    list.push({
                        id: p.id || ("user_" + ufName.replace(/\.json$/i, "")),
                        file: ufName,
                        name: p.name || ufName.replace(/\.json$/i, ""),
                        icon: p.icon || "\uD83D\uDCC4",
                        faIcon: p.faIcon || p.icon || "ph-bold ph-cards-three",
                        modules: p.modules || [category],
                        tags: p.tags || p.modules || [category],
                        builtin: false,
                        category: category,
                        source: "user"
                    });
                    seenFiles[ufName] = true;
                }
            }
        }
    } catch(_eScanU) {}

    return list;
}

function getPresetList(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var category = opts.category;
        if (!_isAllowedPresetCategory(category)) {
            return error("Unsupported preset category: " + category);
        }
        category = _normalizePresetCategory(category) || category;
        var allPresets = [];
        
        // 1. الـ Presets المدمجة (Auto-Discovery)
        var builtinList = _discoverBuiltinPresets(category);
        for (var i = 0; i < builtinList.length; i++) {
            allPresets.push(builtinList[i]);
        }
        
        // 2. الـ Presets المخصصة (Index + Disk Auto-Discovery)
        var userList = _discoverUserPresets(category);
        for (var j = 0; j < userList.length; j++) {
            allPresets.push(userList[j]);
        }
        
        return success("", { presets: allPresets });
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * قراءة جميع الـ Presets من كل الفئات
 */
function getAllPresets(optsJSON) {
    try {
        var opts = optsJSON ? safeJSONParse(optsJSON, {}) : {};
        var forceReload = !!(opts && opts.forceReload);
        var allPresets = [];
        var categories = ["templates", "type", "box", "compound", "motion"];
        
        for (var c = 0; c < categories.length; c++) {
            var category = categories[c];
            var catData = _loadPresetsData(category, forceReload);
            if (catData && catData.presets) {
                var list = catData.presets;
                for (var i = 0; i < list.length; i++) {
                    list[i].category = category;
                    allPresets.push(list[i]);
                }
            }
        }
        
        return success("", { presets: allPresets });
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * قراءة Preset كامل داخلياً بدون تسلسل JSON مزدوج (مع فحص الذاكرة المؤقتة أولاً)
 */
function _getPresetData(category, id) {
    if (!_isAllowedPresetCategory(category)) return { error: "Unsupported preset category: " + category };
    category = _normalizePresetCategory(category) || category;
    if (!id || typeof id !== "string") return { error: "Preset id required" };

    // 1. Fast path: check already-cached category in RAM (0 disk reads!)
    var cached = getCachedPresets(category);
    if (cached && cached.length > 0) {
        for (var ci = 0; ci < cached.length; ci++) {
            if (cached[ci] && cached[ci].id === id) return { preset: cached[ci] };
        }
    }

    var fileName = null;
    var presetBasePath = null;
    var isBuiltin = id.indexOf("_builtin_") !== -1;

    if (isBuiltin) {
        var builtinList = _discoverBuiltinPresets(category);
        for (var bi = 0; bi < builtinList.length; bi++) {
            if (builtinList[bi].id === id) return { preset: builtinList[bi] };
        }
    } else {
        var userIndex = _readUserPresetIndex(category);
        for (var j = 0; userIndex && userIndex.presets && j < userIndex.presets.length; j++) {
            if (userIndex.presets[j].id === id) {
                fileName = userIndex.presets[j].file;
                presetBasePath = getPresetsPath();
                break;
            }
        }
        if (!fileName) {
            var diskHit = _findUserPresetDiskFileById(category, id);
            if (diskHit && diskHit.preset) return { preset: diskHit.preset };
        }
        if (!fileName) {
            var builtinFallback = _discoverBuiltinPresets(category);
            for (var bf = 0; bf < builtinFallback.length; bf++) {
                if (builtinFallback[bf].id === id) return { preset: builtinFallback[bf] };
            }
        }
    }

    if (!fileName || !presetBasePath) return { error: "Preset not found: " + id };
    if (!_isSafePresetFileName(fileName)) return { error: "Invalid preset file name: " + fileName };

    var presetPath = presetBasePath + category + "/" + fileName;
    var presetFile = new File(presetPath);
    if (!presetFile.exists) return { error: "Preset file not found: " + presetPath };

    var loaded = loadPresetSafe(presetFile);
    if (!loaded || !loaded.success || !loaded.preset) return { error: "Invalid preset JSON" };
    return { preset: loaded.preset };
}

/**
 * قراءة Preset كامل
 */
function getPreset(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        var res = _getPresetData(opts.category, opts.id);
        if (res.error) return error(res.error);
        return success("", res.preset);
    } catch(e) {
        return error(e.toString());
    }
}


/**
 * حفظ Preset جديد
 */
function savePreset(optsJSON) {
    try {
        _debugLog("[TEXTORO] savePreset called with: " + optsJSON);
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var category = opts.category;
        var name = (opts.name !== undefined && opts.name !== null) ? txTrim(String(opts.name)) : "";
        var icon = opts.faIcon || opts.icon || "ph-bold ph-cards-three";
        var values = opts.values;
        
        if (!values || typeof values !== "object" || (values instanceof Array)) {
            return error("No valid values object provided for preset");
        }
        if (!category) {
            return error("No category provided");
        }
        if (!name) {
            return error("No name provided");
        }
        
        // SEC-02/DATA-02: فئة موثقة واسم ملف فريد - لا overwrite أبداً (§4.3)
        if (!_isAllowedPresetCategory(category)) {
            return error("Unsupported preset category: " + category);
        }
        category = _normalizePresetCategory(category) || category;
        var id = generatePresetId(category);
        var fileName = _createUniquePresetFileName(category, name, id);
        var modules = opts.modules || [category];
        var tags = opts.tags || modules;
        
        var defaultFaIcon = (category === "motion") ? "ph-bold ph-wave-sine" : "ph-bold ph-cards-three";
        var resolvedFaIcon = opts.faIcon || opts.icon || defaultFaIcon;
        // إنشاء كائن الـ Preset (Schema v2)
        var preset = {
            schemaVersion: 2,
            id: id,
            name: name,
            icon: icon,
            faIcon: resolvedFaIcon,
            category: category,
            modules: modules,
            tags: tags,
            builtin: false,
            inLibrary: (opts.inLibrary === true || category === "motion"),
            created: _getISODate(),
            values: values
        };
        
        // الحصول على مسار الـ Presets - عبر helper موثق
        var categoryPath = _getUserPresetCategoryFolder(category);
        if (!categoryPath) {
            return error("Unsupported preset category: " + category);
        }
        
        // التأكد من وجود مجلد الفئة
        var categoryFolder = new Folder(categoryPath);
        if (!categoryFolder.exists) {
            var created = categoryFolder.create();
            if (!created) {
                return error("Cannot create category folder: " + categoryPath);
            }
        }
        
        // حفظ ملف الـ Preset - عبر helper موثق (يضمن عدم traversal)
        var presetFile = _getUserPresetFile(category, fileName);
        if (!presetFile) {
            return error("Invalid preset file name: " + fileName);
        }

        // §4.4 atomic: كتابة الملف ثم الـ index مع rollback عند فشل الـ index
        preset.file = fileName;
        var writtenName = _writeUserPreset(category, preset);
        if (!writtenName) {
            return error("Failed to save preset file");
        }
        
        // مسح الـ Cache
        clearPresetCache(category);
        
        // تحديث الـ index مع rollback عند الفشل
        var index = _readUserPresetIndex(category);
        if (!index.presets) index.presets = [];
        index.presets.push({ id: id, file: writtenName, name: name, icon: icon || "📄", faIcon: opts.faIcon || icon, modules: modules, tags: tags, builtin: false });
        if (!_writeUserPresetIndex(category, index)) {
            try {
                var rbFile = _getUserPresetFile(category, writtenName);
                if (rbFile && rbFile.exists) rbFile.remove();
            } catch (_eRbSave) {}
            return error("Failed to update preset index");
        }
        clearPresetCache(category);
        return success("Preset saved", { id: id, file: writtenName, path: _getUserPresetCategoryFolder(category) + writtenName, category: category, name: name });
        
    } catch(e) {
        return error("savePreset error: " + e.toString());
    }
}

/**
 * حذف Preset
 */
function deletePreset(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var category = opts.category;
        var id = opts.id;
        var name = opts.name;
        
        if (!category) {
            return error("Category required");
        }
        // SEC-02: فئة موثقة فقط
        if (!_isAllowedPresetCategory(category)) {
            return error("Unsupported preset category: " + category);
        }
        category = _normalizePresetCategory(category) || category;
        
        var userPresetsPath = getPresetsPath();
        
        // Phase 3 §3 - الحذف الآن بالـ id فقط (المسار القديم بالـ name أُزيل بعد ترحيل كل مستدعيات الواجهة)
        if (name && !id) {
            return error("Delete by name is no longer supported - please update the panel and use id");
        }
        
        // البحث بواسطة id (مع دعم البريسات المكتشفة تلقائياً على القرص خارج _index.json)
        var index = _readUserPresetIndex(category);
        if (!index.presets) index.presets = [];
        
        var fileName = null;
        var presetIndex = -1;
        
        for (var j = 0; j < index.presets.length; j++) {
            if (index.presets[j].id === id) {
                if (index.presets[j].builtin) return error("Cannot delete built-in preset");
                fileName = index.presets[j].file;
                presetIndex = j;
                break;
            }
        }
        
        if (presetIndex === -1) {
            var diskDelHit = _findUserPresetDiskFileById(category, id);
            if (!diskDelHit) return error("Preset not found");
            if (diskDelHit.preset && diskDelHit.preset.builtin) return error("Cannot delete built-in preset");
            fileName = diskDelHit.fileName;
        }

        // SEC-02: حراسة اسم الملف القادم من الـ index أو القرص
        if (!_isSafePresetFileName(fileName)) {
            return error("Invalid file name in index: " + fileName);
        }
        var presetFile = _getUserPresetFile(category, fileName);
        if (!presetFile) return error("Invalid preset path");

        // Update index BEFORE deleting preset file so index failure never leaves dangling orphan!
        var removedEntry = null;
        if (presetIndex !== -1) {
            removedEntry = index.presets.splice(presetIndex, 1)[0];
            if (!_writeUserPresetIndex(category, index)) {
                return error("Failed to update preset index");
            }
        }
        
        if (presetFile.exists) {
            if (!presetFile.remove()) {
                // Roll back index removal if file could not be deleted
                if (removedEntry) {
                    index.presets.splice(presetIndex, 0, removedEntry);
                    _writeUserPresetIndex(category, index);
                }
                return error("Failed to delete preset file from disk");
            }
        }
        
        clearPresetCache(category);
        return success("Preset deleted");
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * إصلاح index فاسد أو قديم (Phase 3 §3.8 - اختياري للتركيبات الحالية)
 * يعيد بناء user index عبر مسح *.json والتحقق من كل ملف، مع نسخ احتياطي.
 */
function repairPresetIndex(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, {});
        var category = opts ? opts.category : null;
        if (!category) {
            var cats = ["type", "box", "compound", "motion", "templates"];
            var results = {};
            for (var ci = 0; ci < cats.length; ci++) {
                var r = safeJSONParse(repairPresetIndex(JSON.stringify({ category: cats[ci] })), { success: false });
                results[cats[ci]] = r;
            }
            return success("Repaired all categories", results);
        }
        if (!_isAllowedPresetCategory(category)) return error("Unsupported preset category: " + category);
        category = _normalizePresetCategory(category) || category;
        var catPath = _getUserPresetCategoryFolder(category);
        if (!catPath) return error("Invalid category path");
        var indexFile = new File(catPath + "_index.json");
        if (indexFile.exists) {
            try {
                var stamp = _getISODate().replace(/[:\.]/g, "-");
                var bak = new File(catPath + "_index.json.bak-" + stamp);
                indexFile.copy(bak.fsName);
            } catch (_eBak) {}
        }
        var folder = new Folder(catPath);
        if (!folder.exists) return success("No user folder, nothing to repair", { category: category, count: 0 });
        var files = folder.getFiles("*.json");
        var newIndex = { presets: [] };
        var skipped = 0;
        for (var i = 0; i < files.length; i++) {
            var f = files[i];
            var rfName = (typeof txDecodeFileName === "function") ? txDecodeFileName(f) : String((f && (f.displayName || f.name)) || "");
            if (rfName === "_index.json" || rfName.indexOf(".bak-") !== -1) continue;
            if (rfName.indexOf(".tmp") !== -1) continue;
            try {
                f.encoding = "UTF-8";
                if (!f.open("r")) { skipped++; continue; }
                var raw = f.read();
                f.close();
                var obj = safeJSONParse(raw, null);
                if (!obj || typeof obj.id !== "string" || typeof obj.name !== "string" || typeof obj.values !== "object" || obj.values === null) { skipped++; continue; }
                if (obj.builtin) continue;
                newIndex.presets.push({
                    id: obj.id,
                    file: rfName,
                    name: obj.name,
                    icon: obj.icon || "📄",
                    faIcon: obj.faIcon || obj.icon || "ph-bold ph-cards-three",
                    modules: obj.modules || [category],
                    tags: obj.tags || obj.modules || [category],
                    builtin: false
                });
            } catch (_eSkip) { try { f.close(); } catch (_e2) {} skipped++; }
        }
        if (!_writeUserPresetIndex(category, newIndex)) return error("Failed to write repaired index");
        clearPresetCache(category);
        return success("Repaired index", { category: category, count: newIndex.presets.length, skipped: skipped });
    } catch (e) {
        return error(e.toString());
    }
}

/**
 * إعادة تسمية Preset
 */
function renamePreset(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var category = opts.category;
        if (!_isAllowedPresetCategory(category)) return error("Unsupported preset category: " + category);
        category = _normalizePresetCategory(category) || category;
        var id = opts.id;
        var newName = (opts.newName !== undefined && opts.newName !== null) ? txTrim(String(opts.newName)) : "";
        if (!newName) return error("New preset name is required");
        
        var index = _readUserPresetIndex(category);
        if (!index.presets) index.presets = [];
        
        var presetEntry = null;
        var presetIndex = -1;
        var targetFileName = null;
        
        for (var i = 0; i < index.presets.length; i++) {
            if (index.presets[i].id === id) {
                if (index.presets[i].builtin) {
                    return error("Cannot rename built-in preset");
                }
                presetEntry = index.presets[i];
                presetIndex = i;
                targetFileName = presetEntry.file;
                break;
            }
        }
        
        if (presetIndex === -1) {
            var diskRenHit = _findUserPresetDiskFileById(category, id);
            if (!diskRenHit) return error("Preset not found");
            if (diskRenHit.preset && diskRenHit.preset.builtin) return error("Cannot rename built-in preset");
            targetFileName = diskRenHit.fileName;
        }
        if (!_isSafePresetFileName(targetFileName)) {
            return error("Invalid file name in index: " + targetFileName);
        }
        
        var presetFile = _getUserPresetFile(category, targetFileName);
        if (!presetFile || !presetFile.exists) {
            return error("Preset file not found");
        }
        
        presetFile.encoding = "UTF-8";
        if (!presetFile.open("r")) return error("Cannot read preset file");
        var pRawRename = "";
        try { pRawRename = presetFile.read(); } finally { try { presetFile.close(); } catch(_eRpc) {} }
        var preset = safeJSONParse(pRawRename, null);
        if (!preset) return error("Invalid preset JSON");
        
        var prevName = preset.name;
        preset.name = newName;
        var wroteOk = false;
        if (typeof _atomicWriteJsonFile === "function") {
            wroteOk = _atomicWriteJsonFile(presetFile, preset);
        } else {
            presetFile.encoding = "UTF-8";
            if (presetFile.open("w")) {
                try { wroteOk = (presetFile.write(JSON.stringify(preset, null, 2)) !== false); } finally { try { presetFile.close(); } catch(_eWrc) {} }
            }
        }
        if (!wroteOk) return error("Failed to write renamed preset file");
        
        if (presetIndex !== -1) {
            index.presets[presetIndex].name = newName;
        } else {
            index.presets.push({
                id: preset.id,
                file: targetFileName,
                name: newName,
                icon: preset.icon || "📄",
                faIcon: preset.faIcon || preset.icon || "ph-bold ph-cards-three",
                modules: preset.modules || [category],
                tags: preset.tags || preset.modules || [category],
                builtin: false
            });
        }
        if (!_writeUserPresetIndex(category, index)) {
            // Compensating rollback of preset JSON name on index failure
            preset.name = prevName;
            try { if (typeof _atomicWriteJsonFile === "function") _atomicWriteJsonFile(presetFile, preset); } catch(_eRbRen) {}
            return error("Failed to update preset index");
        }
        
        clearPresetCache(category);
        return success("Preset renamed");
        
    } catch(e) {
        return error(e.toString());
    }
}

// ═══════════════════════════════════════════════════════════════════
// PRESET PATH SETTINGS - إعدادات مسار البريسات
// ═══════════════════════════════════════════════════════════════════

/**
 * الحصول على إعداد مسار الـ Presets
 */
function getPresetsPathSetting() {
    try {
        var settings = _loadSettings();
        var isDefault = !settings.presetsPath;
        var path = settings.presetsPath
            ? _normalizePath(settings.presetsPath)
            : _normalizePath(getPresetsPath()).replace(/\/+$/, "");
        
        var result = {
            path: path,
            isDefault: isDefault,
            exists: false,
            writable: false
        };
        
        if (path) {
            var folder = new Folder(path);
            result.exists = folder.exists;
            
            if (folder.exists) {
                var testFile = new File(path + "/_write_test.tmp");
                result.writable = testFile.open("w");
                if (result.writable) {
                    testFile.close();
                    testFile.remove();
                }
            }
        }
        
        return success("", result);
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * تعيين مسار الـ Presets
 */
function setPresetsPathSetting(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var path = opts.path;
        
        if (!path || typeof path !== "string") {
            return error("No path provided");
        }
        if (/[\x00-\x1F<>|?*]/.test(path) || /(^|[\\\/])\.\.([\\\/]|$)/.test(path)) {
            return error("Invalid presets folder path");
        }
        
        path = _normalizePath(path);
        
        var folder = new Folder(path);
        if (!folder.exists) {
            var created = folder.create();
            if (!created) {
                return error("Cannot create folder: " + path);
            }
        }
        // Verify write permissions before saving path setting
        var probeFile = new File(path + (path.slice(-1) === "/" ? "" : "/") + ".tx_write_probe");
        try {
            probeFile.encoding = "UTF-8";
            if (!probeFile.open("w")) return error("Presets folder is not writable: " + path);
            probeFile.write("ok");
            probeFile.close();
            try { probeFile.remove(); } catch(_ePrRm) {}
        } catch(_ePr) {
            return error("Presets folder is not writable: " + path);
        }
        
        var pathWithSlash = path + (path.slice(-1) === "/" ? "" : "/");
        _ensurePresetsFolders(pathWithSlash);
        _resolvedPresetsPath = pathWithSlash;
        _foldersEnsuredForPath = pathWithSlash;
        
        var settings = _loadSettings();
        settings.presetsPath = path;
        
        if (_saveSettings(settings)) {
            clearPresetCache();
            return success("Presets path saved", { path: path });
        } else {
            return error("Failed to save settings");
        }
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * فتح نافذة اختيار المجلد
 */
function browseForPresetsFolder() {
    try {
        var folder = Folder.selectDialog("Select Presets Folder");
        
        if (folder) {
            var path = _normalizePath(folder.fsName);
            
            var testFile = new File(path + "/_write_test.tmp");
            var writable = testFile.open("w");
            if (writable) {
                testFile.close();
                testFile.remove();
            }
            
            return success("", { path: path, writable: writable });
        } else {
            return success("", { path: null, cancelled: true });
        }
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * فتح مجلد الـ Presets
 */
function openPresetsFolder() {
    try {
        var presetsPath = getPresetsPath();
        var folder = new Folder(presetsPath);
        
        if (!folder.exists) {
            folder.create();
        }
        
        folder.execute();
        return success("Folder opened");
        
    } catch(e) {
        return error(e.toString());
    }
}

_debugLog("[TEXTORO] PresetManager module loaded (Part 1)");


// ═══════════════════════════════════════════════════════════════════
// PRESET APPLICATION - تطبيق البريسات
// ═══════════════════════════════════════════════════════════════════

/**
 * استخراج قيم Type من الطبقة المحددة
 */
function _extractTypeValues(layer) {
    if (!hasTypewriter(layer)) return null;
    
    var fx = layer.property("ADBE Effect Parade");
    var fxMap = getEffectControlMap(fx);
    var markers = layer.property("ADBE Marker");
    var inPoint = layer.inPoint;
    
    var hasTextColor = !!fxMap["Text Color"];
    var actualFillColor = null;
    try {
        var tpCol = layer.property("ADBE Text Properties").property("ADBE Text Document");
        if (tpCol) {
            var docCol = (typeof readPreExpressionTextDoc === "function")
                ? readPreExpressionTextDoc(tpCol, layer.containingComp ? layer.containingComp.time : 0)
                : tpCol.valueAtTime(layer.containingComp ? layer.containingComp.time : 0, true);
            if (docCol && docCol.applyFill && docCol.fillColor && docCol.fillColor.length >= 3) {
                actualFillColor = [docCol.fillColor[0], docCol.fillColor[1], docCol.fillColor[2]];
            }
        }
    } catch(_eReadCol) {}
    var hasTrackingFx = !!fxMap["Tracking"];
    var hasLeadingFx = !!fxMap["Line Spacing"];
    function _mNum(n, def) { var c = fxMap[n]; if (!c) return def; try { return c.property(1).value; } catch(e) { return def; } }
    function _mBool(n, def) { var c = fxMap[n]; if (!c) return def; try { return c.property(1).value === 1; } catch(e) { return def; } }
    function _mCol(n, def) { var c = fxMap[n]; if (!c) return def; try { var v = c.property(1).value; return [v[0], v[1], v[2]]; } catch(e) { return def; } }
    var values = {
        twProgress: _mNum("TW Progress", 0),
        twAuto: _mBool("TW Auto", true),
        twReverse: _mBool("TW Reverse", false),
        wordMode: _mBool("Word Mode", false),
        randomSpeed: _mNum("Random Speed", 0),
        fontSize: _mNum("Font Size", 0),
        tracking: hasTrackingFx ? _mNum("Tracking", 0) : null,
        lineSpacing: hasLeadingFx ? _mNum("Line Spacing", 0) : 0,
        typeBlur: _mNum("Type Blur", 0),
        blurOut: _mBool("Blur Out", true),
        showCursor: _mBool("Show Cursor", true),
        cursorBefore: _mBool("Cursor Before Text", false),
        cursorType: _mNum("Cursor Type", 0),
        customCursor: "",
        cursorColor: _mCol("Cursor Color", [1, 1, 1]),
        cursorSpacing: _mNum("Cursor Spacing", 0),
        blinkSpeed: _mNum("Blink Speed", 2),
        blinkInHold: _mBool("Blink In Hold", true),
        boxRTL: _mBool("Box RTL", false),
        liveText: _mBool("Live Text", true), // N-04
        applyTextColor: hasTextColor,
        textColor: hasTextColor ? _mCol("Text Color", [1, 1, 1]) : actualFillColor,
        applyTypography: false,
        typography: (typeof extractLayerTypography === "function") ? extractLayerTypography(layer) : null,
        easingType: _mNum("Easing Type", 1),
        easingStrength: _mNum("Easing Strength", 100),
        inStart: null,
        inEnd: null,
        outStart: null,
        outEnd: null,
        noOut: false,
        blinkStart: null,
        blinkEnd: null
    };
    
    // قراءة Markers بأمان تام
    if (markers && typeof markers.numKeys !== "undefined" && markers.numKeys > 0) {
        for (var i = 1; i <= markers.numKeys; i++) {
            var comment = markers.keyValue(i).comment;
            var time = markers.keyTime(i) - inPoint;
            
            if (comment === "IN_START") values.inStart = time;
            else if (comment === "IN_END") values.inEnd = time;
            else if (comment === "OUT_START") values.outStart = time;
            else if (comment === "OUT_END") values.outEnd = time;
            else if (comment === "BLINK_START") values.blinkStart = time;
            else if (comment === "BLINK_END") values.blinkEnd = time;
            else if (comment && comment.indexOf("CURSOR_CHAR:") === 0) values.customCursor = comment.substring(12);
        }
    }
    if (values.outStart === null || values.outEnd === null || values.outStart < 0 || values.outEnd < 0) {
        values.noOut = true;
    }
    return values;
}

/**
 * استخراج قيم Box من الطبقة المحددة
 */
function _extractBoxValues(layer, comp) {
    if (!hasBox(layer, comp)) return null;
    
    var fx = layer.property("ADBE Effect Parade");
    var fxMap = getEffectControlMap(fx);
    function _bNum(n, def) { var c = fxMap[n]; if (!c) return def; try { return c.property(1).value; } catch(e) { return def; } }
    function _bBool(n, def) { var c = fxMap[n]; if (!c) return def; try { return c.property(1).value === 1; } catch(e) { return def; } }
    function _bCol(n, def) { var c = fxMap[n]; if (!c) return def; try { var v = c.property(1).value; return [v[0], v[1], v[2]]; } catch(e) { return def; } }
    
    var hasCornerTL = !!fxMap["Corner TL"];
    var use4Corners = hasCornerTL;
    var isLocked = _bBool("Lock Box Size", false);
    
    var extSW = _bNum("Stroke Width", 0);
    var values = {
        paddingLeft: _bNum("Padding Left", 45),
        paddingRight: _bNum("Padding Right", 45),
        paddingTop: _bNum("Padding Top", 20),
        paddingBottom: _bNum("Padding Bottom", 20),
        use4Corners: use4Corners,
        cornerFullRound: _bBool("Corner Full Round", false),
        strokeWidth: extSW,
        strokeOpacity: _bNum("Stroke Opacity", extSW > 0 ? 100 : 0),
        strokeColor: _bCol("Stroke Color", [1, 1, 1]),
        strokeTop: _bBool("Stroke Top", true),
        strokeRight: _bBool("Stroke Right", true),
        strokeBottom: _bBool("Stroke Bottom", true),
        strokeLeft: _bBool("Stroke Left", true),
        strokeAlign: Math.round(_bNum("Stroke Align", 0)),
        strokeCap: Math.round(_bNum("Stroke Cap", 2)),
        strokeJoin: Math.round(_bNum("Stroke Join", 2)),
        strokeDash: _bNum("Stroke Dash", 0),
        strokeGap: _bNum("Stroke Gap", 0),
        boxOpacity: _bNum("Box Opacity", 100),
        fillOpacity: _bNum("Fill Opacity", 100),
        fillColor: _bCol("Fill Color", [0.0627, 0.7255, 0.5059]),
        trimStart: _bNum("Trim Start", 0),
        trimEnd: _bNum("Trim End", 100),
        trimOffset: _bNum("Trim Offset", 0),
        pathOffset: _bNum("Path Offset", 0),
        lockBoxSize: isLocked,
        parentToText: true,
        autoResize: !isLocked,
        hideWhenEmpty: true
    };
    try {
        var bIdExt = getBaseId(layer);
        var bLayerExt = (typeof _findAssociatedBoxLayer === "function")
            ? _findAssociatedBoxLayer(layer, comp)
            : (bIdExt ? findBoxLayerById(comp, bIdExt) : null);
        if (bLayerExt) {
            values.parentToText = (bLayerExt.parent === layer);
            // اكتشاف hideWhenEmpty الحقيقي من تعبير Fill Opacity على طبقة الصندوق
            try {
                var fillOpProp = bLayerExt.property("ADBE Root Vectors Group")
                    .property("Box").property("ADBE Vectors Group")
                    .property("Fill").property("ADBE Vectors Group")
                    .property("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Opacity");
                if (fillOpProp && fillOpProp.expression) {
                    var exprStr = String(fillOpProp.expression);
                    values.hideWhenEmpty = (
                        exprStr.indexOf("sourceText") !== -1 ||
                        exprStr.indexOf("Hide When Empty") !== -1 ||
                        exprStr.indexOf("txt.length") !== -1 ||
                        exprStr.indexOf("sourceRectAtTime") !== -1 ||
                        exprStr.indexOf("hideWhenEmpty") !== -1 ||
                        exprStr.indexOf("isEmpty") !== -1
                    );
                }
            } catch(_eHwe) {}
        }
    } catch(_eExP) {}
    
    if (use4Corners) {
        values.cornerTL = _bNum("Corner TL", 15);
        values.cornerTR = _bNum("Corner TR", 15);
        values.cornerBR = _bNum("Corner BR", 15);
        values.cornerBL = _bNum("Corner BL", 15);
    } else {
        values.cornerRadius = _bNum("Corner Radius", 15);
    }
    
    return values;
}

/**
 * استخراج قيم الطبقة لحفظها كـ Preset
 */
function getLayerValuesForPreset(optsJSON) {
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var category = _normalizePresetCategory(opts.category) || opts.category;
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layer = getSelectedTextLayer(comp);
        if (!layer) return error("Select a text layer");
        
        var values = null;
        
        if (category === "type") {
            values = _extractTypeValues(layer);
            if (!values) return error("Layer does not contain Typewriter");
        } else if (category === "box") {
            values = _extractBoxValues(layer, comp);
            if (!values) return error("Layer does not contain Box");
        } else if (category === "motion") {
            values = _extractMotionValues(layer);
            if (!values) return error("Layer does not contain Motion");
        } else if (category === "compound" || category === "templates") {
            var typeValues = _extractTypeValues(layer);
            var boxValues = _extractBoxValues(layer, comp);
            var motionValues = _extractMotionValues(layer);
            
            if (!typeValues && !boxValues && !motionValues) {
                return error("Layer does not contain Typewriter, Box, or Motion");
            }
            
            values = {
                type: typeValues,
                box: boxValues,
                motion: motionValues
            };
        } else {
            return error("Unsupported preset category: " + opts.category);
        }
        
        return success("", { values: values });
        
    } catch(e) {
        return error(e.toString());
    }
}

function _extractMotionValues(layer) {
    try {
        var fx = layer.property("ADBE Effect Parade");
        if (!fx) return null;
        var fxMap = getEffectControlMap(fx);
        if (!fxMap["Motion In Start"] && !fxMap["Animate Position"]) return null;
        function _mv(n, def) { var c = fxMap[n]; if (!c) return def; try { return c.property(1).value; } catch(e) { return def; } }
        var mInS = _mv("Motion In Start", 0);
        var mInE = _mv("Motion In End", 1);
        var mOutS = _mv("Motion Out Start", -1);
        var mOutE = _mv("Motion Out End", -1);
        var mSync = Math.round(_mv("Motion Sync Mode", 0));
        var mExplicitOutOff = (mSync === 1 && mOutS <= -2);
        if ((mSync === 1 || mSync === 2) && typeof txReadLayerMarkers === "function") {
            var mkRead = txReadLayerMarkers(layer, (mSync === 2) ? "M_" : "");
            if (mkRead.hasInStart || mkRead.hasInEnd || mkRead.hasOutStart || mkRead.hasOutEnd) {
                if (mkRead.hasInStart) mInS = mkRead.inStart;
                if (mkRead.hasInEnd) mInE = mkRead.inEnd;
                if (mExplicitOutOff) {
                    mOutS = -2;
                    mOutE = -2;
                } else {
                    if (mkRead.hasOutStart) mOutS = mkRead.outStart;
                    if (mkRead.hasOutEnd) mOutE = mkRead.outEnd;
                    if ((mkRead.hasInStart || mkRead.hasInEnd) && !mkRead.hasOutStart && !mkRead.hasOutEnd) {
                        mOutS = -1;
                        mOutE = -1;
                    }
                }
            }
        }
        return {
            inStart: mInS,
            inEnd: mInE,
            outEnable: (mOutS >= 0 && mOutE >= 0),
            outStart: mOutS,
            outEnd: mOutE,
            syncMode: mSync,
            
            // Position IN & OUT
            animatePosition: _mv("Animate Position", 0) == 1,
            posFromX: _mv("Pos From X", 0),
            posFromY: _mv("Pos From Y", 0),
            posToX: _mv("Pos To X", 0),
            posToY: _mv("Pos To Y", 0),
            posLinkMode: _mv("Pos Link Mode", 0),
            posOutFromX: _mv("Pos Out From X", 0),
            posOutFromY: _mv("Pos Out From Y", 0),
            posOutToX: _mv("Pos Out To X", 0),
            posOutToY: _mv("Pos Out To Y", 0),
            
            // Scale IN & OUT
            animateScale: _mv("Animate Scale", 0) == 1,
            scaleFrom: _mv("Scale From", 100),
            scaleTo: _mv("Scale To", 100),
            scaleLinkMode: _mv("Scale Link Mode", 0),
            scaleOutFrom: _mv("Scale Out From", 100),
            scaleOutTo: _mv("Scale Out To", 100),
            
            // Rotation IN & OUT
            animateRotation: _mv("Animate Rotation", 0) == 1,
            rotFrom: _mv("Rot From", 0),
            rotTo: _mv("Rot To", 0),
            rotLinkMode: _mv("Rot Link Mode", 0),
            rotOutFrom: _mv("Rot Out From", 0),
            rotOutTo: _mv("Rot Out To", 0),
            
            // Opacity IN & OUT
            animateOpacity: _mv("Animate Opacity", 0) == 1,
            opacityFrom: _mv("Opacity From", 0),
            opacityTo: _mv("Opacity To", 100),
            opacityLinkMode: _mv("Opacity Link Mode", 0),
            opacityOutFrom: _mv("Opacity Out From", 100),
            opacityOutTo: _mv("Opacity Out To", 0),
            
            // Easing & Physics
            easingType: _mv("Motion Easing Type", 1),
            easingStrength: _mv("Motion Easing Strength", 100),
            springStiffness: _mv("Spring Stiffness", 180),
            springDamping: _mv("Spring Damping", 18),
            springMass: _mv("Spring Mass", 1.0),
            springVelocityBoost: _mv("Spring Velocity Boost", 0)
        };
    } catch(e) {
        return null;
    }
}

/**
 * فحص الطبقة المحددة واستخراج تأثيراتها لحفظ Preset ذكي
 */
function inspectLayerForPreset() {
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layer = getSelectedTextLayer(comp);
        if (!layer) return error("Select a text layer first");
        
        var typeValues = _extractTypeValues(layer);
        var boxValues = _extractBoxValues(layer, comp);
        var motionValues = _extractMotionValues(layer);
        
        var hasType = typeValues !== null;
        var hasBox = boxValues !== null;
        var hasMotion = motionValues !== null;
        
        if (!hasType && !hasBox && !hasMotion) {
            return error("Selected layer has no Typewriter, Box, or Motion effects");
        }
        
        return success("", {
            layerName: layer.name,
            hasType: hasType,
            hasBox: hasBox,
            hasMotion: hasMotion,
            values: {
                type: typeValues,
                box: boxValues,
                motion: motionValues
            }
        });
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * الحصول على قيم Motion من الطبقة المحددة
 */
function getMotionValuesForPreset() {
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layer = getSelectedTextLayer(comp);
        if (!layer) return error("Select a text layer");
        
        var values = _extractMotionValues(layer);
        if (!values) return error("Layer does not contain Motion");
        
        return success("", { values: values });
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * الحصول على قيم TORO الكاملة (Type + Box + Motion)
 */
function getToroValuesForPreset() {
    try {
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var layer = getSelectedTextLayer(comp);
        if (!layer) return error("Select a text layer");
        
        var values = {
            type: _extractTypeValues(layer),
            box: _extractBoxValues(layer, comp),
            motion: _extractMotionValues(layer)
        };
        
        if (!values.type && !values.box && !values.motion) {
            return error("Layer does not contain Type, Box, or Motion");
        }
        
        return success("", { values: values });
        
    } catch(e) {
        return error(e.toString());
    }
}

/**
 * Helper: Get effect color control value
 */
function _getEffectColorValue(fx, name, defaultVal) {
    try {
        for (var i = 1; i <= fx.numProperties; i++) {
            if (fx.property(i).name === name) {
                return fx.property(i).property(1).value;
            }
        }
    } catch(e) {}
    return defaultVal;
}

/**
 * Helper: Get effect control value
 */
function _getEffectValue(fx, name, defaultVal) {
    try {
        for (var i = 1; i <= fx.numProperties; i++) {
            if (fx.property(i).name === name) {
                return fx.property(i).property(1).value;
            }
        }
    } catch(e) {}
    return defaultVal;
}

_debugLog("[TEXTORO] PresetManager module loaded (Part 2)");


// ═══════════════════════════════════════════════════════════════════
// TWO-PHASE MULTI-LAYER TRANSACTION SNAPSHOT & COMPENSATING ROLLBACK (PRE-006)
// Top-level ES3 function declarations (hoisted out of applyPreset try-block)
// ═══════════════════════════════════════════════════════════════════

function _captureLayerPresetSnapshot(layer, comp) {
    var snap = {
        layer: layer,
        name: "",
        comment: "",
        markers: [],
        sourceTextExpr: "",
        sourceTextExprEnabled: false,
        textDoc: null,
        posSeparated: false,
        posExpr: "",
        posExprEnabled: false,
        posXExpr: "",
        posXExprEnabled: false,
        posYExpr: "",
        posYExprEnabled: false,
        posZExpr: "",
        posZExprEnabled: false,
        scaleExpr: "",
        scaleExprEnabled: false,
        rotExpr: "",
        rotExprEnabled: false,
        opExpr: "",
        opExprEnabled: false,
        effectNames: [],
        animatorNames: [],
        prevTypeValues: null,
        prevBoxValues: null,
        prevMotionValues: null
    };
    if (!layer) return snap;
    try { snap.name = layer.name; } catch(_e1) {}
    try { snap.comment = layer.comment; } catch(_e2) {}
    try {
        var mk = layer.property("ADBE Marker");
        if (mk && mk.numKeys > 0) {
            for (var i = 1; i <= mk.numKeys; i++) {
                snap.markers.push({ time: mk.keyTime(i), value: mk.keyValue(i) });
            }
        }
    } catch(_e3) {}
    try {
        var tp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        if (tp) {
            snap.sourceTextExpr = tp.expression || "";
            snap.sourceTextExprEnabled = !!tp.expressionEnabled;
            snap.textDoc = (typeof readPreExpressionTextDoc === "function")
                ? readPreExpressionTextDoc(tp, layer.containingComp ? layer.containingComp.time : 0)
                : tp.valueAtTime(layer.containingComp ? layer.containingComp.time : 0, true);
        }
    } catch(_e4) {}
    try {
        var tr = layer.property("ADBE Transform Group");
        var pp = tr.property("ADBE Position");
        snap.posSeparated = !!(pp && pp.dimensionsSeparated);
        if (pp && !snap.posSeparated) {
            snap.posExpr = pp.expression || "";
            snap.posExprEnabled = !!pp.expressionEnabled;
        } else if (snap.posSeparated) {
            try { var px = tr.property("ADBE Position_0"); if (px) { snap.posXExpr = px.expression || ""; snap.posXExprEnabled = !!px.expressionEnabled; } } catch(_ePX) {}
            try { var py = tr.property("ADBE Position_1"); if (py) { snap.posYExpr = py.expression || ""; snap.posYExprEnabled = !!py.expressionEnabled; } } catch(_ePY) {}
            try { var pz = tr.property("ADBE Position_2"); if (pz) { snap.posZExpr = pz.expression || ""; snap.posZExprEnabled = !!pz.expressionEnabled; } } catch(_ePZ) {}
        }
        var scP = tr.property("ADBE Scale");
        if (scP) { snap.scaleExpr = scP.expression || ""; snap.scaleExprEnabled = !!scP.expressionEnabled; }
        var rtP = tr.property("ADBE Rotate Z");
        if (rtP) { snap.rotExpr = rtP.expression || ""; snap.rotExprEnabled = !!rtP.expressionEnabled; }
        var opP = tr.property("ADBE Opacity");
        if (opP) { snap.opExpr = opP.expression || ""; snap.opExprEnabled = !!opP.expressionEnabled; }
    } catch(_e5) {}
    try {
        var fxS = layer.property("ADBE Effect Parade");
        if (fxS) {
            for (var fi = 1; fi <= fxS.numProperties; fi++) snap.effectNames.push(fxS.property(fi).name);
        }
    } catch(_e6) {}
    try {
        var anS = layer.property("ADBE Text Properties").property("ADBE Text Animators");
        if (anS) {
            for (var ai = 1; ai <= anS.numProperties; ai++) snap.animatorNames.push(anS.property(ai).name);
        }
    } catch(_e7) {}
    try {
        if (typeof hasTypewriter === "function" && hasTypewriter(layer)) snap.prevTypeValues = _extractTypeValues(layer);
    } catch(_e8t) {}
    try {
        if (comp && hasBox(layer, comp)) snap.prevBoxValues = _extractBoxValues(layer, comp);
    } catch(_e8) {}
    try {
        if (typeof hasMotion === "function" && hasMotion(layer)) snap.prevMotionValues = _extractMotionValues(layer);
    } catch(_e8m) {}
    return snap;
}

function _restoreLayerPresetSnapshot(snap, comp) {
    if (!snap || !snap.layer) return;
    var layer = snap.layer;
    try { layer.name = snap.name; } catch(_r1) {}
    try { layer.comment = snap.comment; } catch(_r2) {}
    try {
        var mk = layer.property("ADBE Marker");
        if (mk) {
            for (var i = mk.numKeys; i >= 1; i--) mk.removeKey(i);
            for (var j = 0; j < snap.markers.length; j++) {
                mk.setValueAtTime(snap.markers[j].time, snap.markers[j].value);
            }
        }
    } catch(_r3) {}
    try {
        var fxR = layer.property("ADBE Effect Parade");
        if (fxR) {
            var keepFx = {};
            for (var kfi = 0; kfi < snap.effectNames.length; kfi++) keepFx[snap.effectNames[kfi]] = true;
            for (var rfi = fxR.numProperties; rfi >= 1; rfi--) {
                if (!keepFx[fxR.property(rfi).name]) {
                    try { fxR.property(rfi).remove(); } catch(_eRmFx) {}
                }
            }
        }
    } catch(_r3b) {}
    try {
        var anR = layer.property("ADBE Text Properties").property("ADBE Text Animators");
        if (anR) {
            var keepAn = {};
            for (var kai = 0; kai < snap.animatorNames.length; kai++) keepAn[snap.animatorNames[kai]] = true;
            for (var rai = anR.numProperties; rai >= 1; rai--) {
                if (!keepAn[anR.property(rai).name]) {
                    try { anR.property(rai).remove(); } catch(_eRmAn) {}
                }
            }
        }
    } catch(_r3c) {}
    try {
        var tp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        if (tp) {
            tp.expression = snap.sourceTextExpr || "";
            if (snap.sourceTextExpr) tp.expressionEnabled = !!snap.sourceTextExprEnabled;
            if (snap.textDoc) {
                var rt = layer.containingComp ? layer.containingComp.time : 0;
                if (typeof setTextDocumentSafe === "function") setTextDocumentSafe(tp, snap.textDoc, rt);
                else if (tp.numKeys > 0) tp.setValueAtTime(rt, snap.textDoc);
                else tp.setValue(snap.textDoc);
            }
        }
    } catch(_r4) {}
    try {
        var tr = layer.property("ADBE Transform Group");
        var pp = tr.property("ADBE Position");
        if (pp) {
            if (snap.posSeparated) {
                try { pp.dimensionsSeparated = true; } catch(_rSep) {}
                try { var pxR = tr.property("ADBE Position_0"); if (pxR) { pxR.expression = snap.posXExpr || ""; if (snap.posXExpr) pxR.expressionEnabled = !!snap.posXExprEnabled; } } catch(_rPX) {}
                try { var pyR = tr.property("ADBE Position_1"); if (pyR) { pyR.expression = snap.posYExpr || ""; if (snap.posYExpr) pyR.expressionEnabled = !!snap.posYExprEnabled; } } catch(_rPY) {}
                try { var pzR = tr.property("ADBE Position_2"); if (pzR) { pzR.expression = snap.posZExpr || ""; if (snap.posZExpr) pzR.expressionEnabled = !!snap.posZExprEnabled; } } catch(_rPZ) {}
            } else {
                try { pp.dimensionsSeparated = false; } catch(_rSep2) {}
                pp.expression = snap.posExpr || "";
                if (snap.posExpr) pp.expressionEnabled = !!snap.posExprEnabled;
            }
        }
        var scPR = tr.property("ADBE Scale");
        if (scPR) { scPR.expression = snap.scaleExpr || ""; if (snap.scaleExpr) scPR.expressionEnabled = !!snap.scaleExprEnabled; }
        var rtPR = tr.property("ADBE Rotate Z");
        if (rtPR) { rtPR.expression = snap.rotExpr || ""; if (snap.rotExpr) rtPR.expressionEnabled = !!snap.rotExprEnabled; }
        var opPR = tr.property("ADBE Opacity");
        if (opPR) { opPR.expression = snap.opExpr || ""; if (snap.opExpr) opPR.expressionEnabled = !!snap.opExprEnabled; }
    } catch(_r5) {}
    try {
        if (snap.prevTypeValues && typeof _applyTypePreset === "function") {
            _applyTypePreset(layer, snap.prevTypeValues, null);
        }
    } catch(_r6t) {}
    try {
        if (snap.prevMotionValues && typeof _applyMotionPreset === "function") {
            _applyMotionPreset(layer, snap.prevMotionValues, null);
        }
    } catch(_r6m) {}
    try {
        if (comp && snap.prevBoxValues && !hasBox(layer, comp) && typeof _createBox === "function") {
            _createBox(layer, comp, snap.prevBoxValues);
        }
    } catch(_r6) {}
    // Re-apply exact original name, comment, markers & SourceText/Transform expressions last so custom expressions survive rollback
    try { layer.name = snap.name; } catch(_r1b) {}
    try { layer.comment = snap.comment; } catch(_r2b) {}
    try {
        var mkB = layer.property("ADBE Marker");
        if (mkB) {
            for (var ib = mkB.numKeys; ib >= 1; ib--) mkB.removeKey(ib);
            for (var jb = 0; jb < snap.markers.length; jb++) {
                mkB.setValueAtTime(snap.markers[jb].time, snap.markers[jb].value);
            }
        }
    } catch(_r3b2) {}
    try {
        var tpB = layer.property("ADBE Text Properties").property("ADBE Text Document");
        if (tpB) {
            tpB.expression = snap.sourceTextExpr || "";
            if (snap.sourceTextExpr) tpB.expressionEnabled = !!snap.sourceTextExprEnabled;
        }
    } catch(_r4b) {}
}

// ═══════════════════════════════════════════════════════════════════
// APPLY PRESET - تطبيق البريست على الطبقة
// ═══════════════════════════════════════════════════════════════════

/**
 * تطبيق Preset على الطبقة المحددة أو إنشاء طبقة جديدة
 */
function applyPreset(optsJSON) {
    var undoStarted = false; // F-05
    try {
        var opts = safeJSONParse(optsJSON, null);
        if (!opts) return error("Invalid options JSON");
        
        var category = opts.category;
        var id = opts.id;
        var fileName = opts.fileName;
        var onlyModule = opts.onlyModule || null; // 'type', 'box', or 'motion'
        
        _debugLog("[TEXTORO] applyPreset called - category: " + category + ", id: " + id + ", fileName: " + fileName + (onlyModule ? ", onlyModule: " + onlyModule : ""));
        
        var comp = getActiveComp();
        if (!comp) return error("Open a composition first");
        
        var preset = null;
        
        // إذا كان لدينا fileName، نقرأ الملف مباشرة
        if (fileName) {
            preset = _loadPresetByFileName(category, fileName);
            if (!preset) {
                return error("Preset file not found: " + fileName);
            }
        } else if (id) {
            var presetRes = _getPresetData(category, id);
            if (!presetRes || presetRes.error || !presetRes.preset) {
                return error((presetRes && presetRes.error) || "Failed to load preset");
            }
            preset = presetRes.preset;
        } else {
            return error("No preset identifier provided (id or fileName)");
        }
        
        _debugLog("[TEXTORO] applyPreset - preset loaded: " + preset.name);

        // Phase 0 (Preflight Schema & Module Validation): تحقق قبل فتح Undo Group أو إنشاء طبقة جديدة
        if (!preset.values || typeof preset.values !== "object" || (preset.values instanceof Array)) {
            return error("Preset \"" + (preset.name || "") + "\" has invalid values payload");
        }
        var preNormCat = _normalizePresetCategory(category) || category;
        if (onlyModule) {
            var prePv = preset.values;
            var preMulti = (preNormCat === "compound" || preNormCat === "templates" || preNormCat === "mix" || preNormCat === "toro" ||
                prePv.type !== undefined || prePv.box !== undefined || prePv.motion !== undefined);
            var hasTargetMod = false;
            if (onlyModule === "type") hasTargetMod = !!(prePv.type || (!preMulti && preNormCat === "type"));
            else if (onlyModule === "box") hasTargetMod = !!(prePv.box || (!preMulti && preNormCat === "box"));
            else if (onlyModule === "motion") hasTargetMod = !!(prePv.motion || (!preMulti && (preNormCat === "motion" || preNormCat === "motion-full")));
            if (!hasTargetMod) {
                return error("Preset \"" + (preset.name || "") + "\" does not contain " + onlyModule + " data");
            }
        }
        
        var layers = getSelectedTextLayers(comp);
        var createdNew = false;
        
        app.beginUndoGroup("TEXTORO - Apply Preset");
        undoStarted = true;
        // إذا لم يكن هناك نص محدد، ننشئ طبقة جديدة (مع احترام preferredDirection عند اختيار العربية/الإنجليزية)
        var createdDirOverride = null;
        if (layers.length === 0) {
            var isRTL = false;
            var pv = preset.values || {};
            if (opts.preferredDirection === "rtl") {
                isRTL = true;
                createdDirOverride = "rtl";
            } else if (opts.preferredDirection === "ltr") {
                isRTL = false;
                createdDirOverride = "ltr";
            } else if (category === "type" && pv.boxRTL) {
                isRTL = pv.boxRTL;
            } else if ((category === "compound" || category === "mix") && pv.type && pv.type.boxRTL) {
                isRTL = pv.type.boxRTL;
            } else if ((category === "templates" || category === "toro") && pv.type && pv.type.boxRTL) {
                isRTL = pv.type.boxRTL;
            }
            
            var cfg = (typeof $.global !== "undefined" && $.global.CONFIG) ? $.global.CONFIG : ((typeof CONFIG !== "undefined" && CONFIG) ? CONFIG : null);
    var rtlDefault = (cfg && cfg.TEXT && cfg.TEXT.RTL) ? cfg.TEXT.RTL : "\u0623\u0637\u0644\u0642 \u0627\u0644\u0646\u0635 \u0623\u0637\u0644\u0642 \u0627\u0644\u062B\u0648\u0631";
    var ltrDefault = (cfg && cfg.TEXT && cfg.TEXT.LTR) ? cfg.TEXT.LTR : "Unleash the Text";
    var defaultText = isRTL ? rtlDefault : ltrDefault;
            
            var newLayer = comp.layers.addText(defaultText);
            newLayer.name = "TEXTORO";
            newLayer.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width/2, comp.height/2]);
            var presetNewColor = "#ffffff";
            if (category === "type" && pv.applyTextColor === true && pv.textColor) presetNewColor = pv.textColor;
            else if (pv.type && pv.type.applyTextColor === true && pv.type.textColor) presetNewColor = pv.type.textColor;
            var presetNewFs = (CONFIG && CONFIG.DEFAULTS && CONFIG.DEFAULTS.FONT_SIZE > 0) ? CONFIG.DEFAULTS.FONT_SIZE : 64;
            if (category === "type" && pv.fontSize > 0) presetNewFs = Number(pv.fontSize);
            else if (pv.type && pv.type.fontSize > 0) presetNewFs = Number(pv.type.fontSize);
            if (typeof enforceTextDocumentProperties === "function") {
                enforceTextDocumentProperties(newLayer, {
                    isNewLayer: true,
                    direction: isRTL ? "rtl" : "ltr",
                    enforceJustification: true,
                    fontSize: presetNewFs,
                    applyTextColor: true,
                    textColor: presetNewColor
                });
            }
            layers = [newLayer];
            createdNew = true;
        }
        
        // Phase 1 (Preflight): التقاط Snapshots لجميع الطبقات المستهدفة قبل أي تعديل
        var withTypewriter = (onlyModule === "box") ? false : (opts.withTypewriter === true);
        var snapshots = [];
        var validLayers = [];
        // Track pre-existing comp layers by object reference (AE 17.0 CC 2020 compatible — does not rely on AE 22+ Layer.id)
        var preExistingLayers = [];
        for (var ciPre = 1; ciPre <= comp.numLayers; ciPre++) {
            try { preExistingLayers.push(comp.layer(ciPre)); } catch(_ePL) {}
        }
        for (var pIdx = 0; pIdx < layers.length; pIdx++) {
            var pLayer = layers[pIdx];
            if (!pLayer || pLayer.locked) continue;
            validLayers.push(pLayer);
            snapshots.push(_captureLayerPresetSnapshot(pLayer, comp));
        }

        if (validLayers.length === 0) {
            app.endUndoGroup();
            undoStarted = false;
            return error("All selected text layers are locked");
        }

        // Phase 2 (Apply + Verify) مع Compensating Rollback عند فشل أي طبقة في المنتصف
        var appliedCount = 0;
        try {
            for (var i = 0; i < validLayers.length; i++) {
                var layer = validLayers[i];
                if (_applyPresetToSingleLayer(layer, comp, category, preset, onlyModule, withTypewriter, createdNew ? createdDirOverride : null, opts) !== false) {
                    appliedCount++;
                }
            }
        } catch (applyErr) {
            // Remove any newly created Box shape layers from partial apply before restoring snapshots
            for (var ciPost = comp.numLayers; ciPost >= 1; ciPost--) {
                try {
                    var cand = comp.layer(ciPost);
                    var wasPreExisting = false;
                    for (var pei = 0; pei < preExistingLayers.length; pei++) {
                        if (preExistingLayers[pei] === cand) { wasPreExisting = true; break; }
                    }
                    if (!wasPreExisting && cand.name && cand.name.indexOf("_Box") !== -1) {
                        var wasL = cand.locked;
                        if (wasL) cand.locked = false;
                        cand.remove();
                    }
                } catch(_eRmBPost) {}
            }
            for (var rb = snapshots.length - 1; rb >= 0; rb--) {
                _restoreLayerPresetSnapshot(snapshots[rb], comp);
            }
            if (createdNew && layers.length === 1) {
                try { layers[0].remove(); } catch(_eRmNew) {}
            }
            throw applyErr;
        }
        
        app.endUndoGroup();
        undoStarted = false;

        if (onlyModule && appliedCount === 0) {
            return error("Preset \"" + (preset.name || "") + "\" does not contain " + onlyModule + " data");
        }
        var modLabel = (onlyModule === "type") ? "Text" : ((onlyModule === "box") ? "Box" : ((onlyModule === "motion") ? "Motion" : ""));
        var msg = onlyModule 
            ? ("Transferred " + modLabel + " from " + preset.name)
            : (createdNew ? "Created text layer and applied preset" : "Applied preset to " + appliedCount + " layer(s)");
        return success(msg, { createdNew: createdNew, count: appliedCount });

    } catch(e) {
        if (undoStarted) {
            try { app.endUndoGroup(); } catch(_e) {}
        }
        return error(e.toString());
    }
}

/**
 * تطبيق Preset على طبقة واحدة
 */
function _ensureOptionalTypewriterForBox(layer) {
    if (hasTypewriter(layer)) return;
    var layerText = "";
    try { layerText = layer.property("ADBE Text Properties").property("ADBE Text Document").value.text; } catch(e) {}
    var isRtl = (typeof isArabicText === "function") && isArabicText(layerText);
    _applyTypewriter(layer, {
        direction: isRtl ? "rtl" : "ltr",
        wordMode: false,
        showCursor: true,
        cursorBefore: false,
        cursorSpacing: 0,
        blinkSpeed: 2,
        blinkInHold: true,
        inStart: 2,
        inEnd: 3,
        outStart: 6,
        outEnd: 7,
        noOut: false,
        blinkStart: 1,
        blinkEnd: 10,
        reverse: false,
        randomSpeed: 0
    });
}

function _applyPresetToSingleLayer(layer, comp, category, preset, onlyModule, withTypewriter, dirOverride, applyOpts) {
    if (!preset || !preset.values || typeof preset.values !== "object" || (preset.values instanceof Array)) {
        return false;
    }
    var normCat = _normalizePresetCategory(category) || category;
    _debugLog("[TEXTORO] _applyPresetToSingleLayer - category: " + normCat + (onlyModule ? ", onlyModule: " + onlyModule : "") + (withTypewriter ? ", withTypewriter: true" : ""));
    
    // إذا طُلب تطبيق وحدة معينة فقط (نقل خاصية مفردة: Typewriter, Box, أو Motion)
    if (onlyModule) {
        var pvObj = preset.values || {};
        var isMultiModule = (normCat === "compound" || normCat === "templates" || normCat === "mix" || normCat === "toro" ||
            pvObj.type !== undefined || pvObj.box !== undefined || pvObj.motion !== undefined);
        if (onlyModule === "type") {
            var typeVals = pvObj.type || (!isMultiModule && normCat === "type" ? pvObj : null);
            if (!typeVals) return false;
            _applyTypePreset(layer, typeVals, dirOverride);
        } else if (onlyModule === "box") {
            var boxVals = pvObj.box || (!isMultiModule && normCat === "box" ? pvObj : null);
            if (!boxVals) return false;
            _applyBoxPreset(layer, comp, boxVals);
        } else if (onlyModule === "motion") {
            var motionVals = pvObj.motion || (!isMultiModule && (normCat === "motion" || normCat === "motion-full") ? pvObj : null);
            if (!motionVals) return false;
            _applyMotionPreset(layer, motionVals, applyOpts);
        } else {
            return false;
        }
        return true;
    }
    
    if (normCat === "type") {
        _applyTypePreset(layer, preset.values, dirOverride);
    } else if (normCat === "box") {
        if (withTypewriter === true) {
            _ensureOptionalTypewriterForBox(layer);
        }
        _applyBoxPreset(layer, comp, preset.values);
    } else if (normCat === "compound" || normCat === "mix") {
        if (preset.values.type) {
            _applyTypePreset(layer, preset.values.type, dirOverride);
        }
        if (preset.values.box) {
            _applyBoxPreset(layer, comp, preset.values.box);
        }
        if (preset.values.motion) {
            _applyMotionPreset(layer, preset.values.motion, applyOpts);
        }
    } else if (normCat === "motion" || normCat === "motion-full") {
        _debugLog("[TEXTORO] Applying Motion preset: " + preset.name);
        _applyMotionPreset(layer, preset.values, applyOpts);
    } else if (normCat === "templates" || normCat === "toro") {
        _debugLog("[TEXTORO] Applying Template preset: " + preset.name);
        if (preset.values.type) {
            _applyTypePreset(layer, preset.values.type, dirOverride);
        }
        if (preset.values.box) {
            _applyBoxPreset(layer, comp, preset.values.box);
        }
        if (preset.values.motion) {
            _applyMotionPreset(layer, preset.values.motion, applyOpts);
        }
    }
}

/**
 * تطبيق قيم Motion على الطبقة
 */
function _applyMotionPreset(layer, values, applyOpts) {
    _debugLog("[TEXTORO] _applyMotionPreset START");
    
    // إزالة Motion القديم إن وجد
    if (typeof _removeMotion === "function") {
        _removeMotion(layer);
    }
    
    // نسخ القيم وتوحيد الصيغة المتداخلة { in, out } مع الصيغة المسطحة لعدم فقدان أي خاصية
    var motionVals = {};
    if (values) {
        if (values["in"] && typeof values["in"] === "object") {
            for (var ik in values["in"]) {
                if (values["in"].hasOwnProperty(ik)) motionVals[ik] = values["in"][ik];
            }
        }
        if (values["out"] && typeof values["out"] === "object") {
            var ov = values["out"];
            if (ov.enabled === false) motionVals.outEnable = false;
            for (var ok in ov) {
                if (ov.hasOwnProperty(ok) && ok !== "enabled") motionVals[ok] = ov[ok];
            }
        }
        for (var mk in values) {
            if (values.hasOwnProperty(mk) && mk !== "in" && mk !== "out") motionVals[mk] = values[mk];
        }
    }
    // احترام وضع المزامنة مع العزل التام لنطاق الماركرز:
    // syncMode == 1 (مزامنة مع النص) قراءة فقط - لا يكتب أبداً في نطاق Typewriter ""!
    // syncMode == 2 (علامات الحركة) يكتب فقط في نطاق M_*
    var rawSync = (motionVals.syncMode !== undefined && motionVals.syncMode !== null)
        ? motionVals.syncMode
        : ((applyOpts && applyOpts.syncMode !== undefined && applyOpts.syncMode !== null) ? applyOpts.syncMode : 0);
    var numSync = (rawSync === true) ? 1 : parseInt(rawSync, 10);
    var resolvedSync = (numSync === 2) ? 2 : ((numSync === 1) ? 1 : 0);
    motionVals.syncMode = resolvedSync;
    if (motionVals.outEnable === false) {
        motionVals.outStart = (resolvedSync === 1) ? -2 : -1;
        motionVals.outEnd = (resolvedSync === 1) ? -2 : -1;
    }
    var wantSync = (resolvedSync === 2);
    var placedPresetM = null;
    if (wantSync && typeof _ensureLayerMarkers === "function") {
        var hasOutCfg = (motionVals.outEnable !== false) && (motionVals.outStart === undefined || motionVals.outStart === null || motionVals.outStart >= 0);
        var mkMode = hasOutCfg ? "both" : "in";
        placedPresetM = _ensureLayerMarkers(layer, mkMode, motionVals, "M_");
    }
    
    // تطبيق Motion الجديد
    if (typeof _applyMotion === "function") {
        _applyMotion(layer, motionVals);
        if (placedPresetM && typeof _syncMotionSlidersToMarkers === "function") {
            _syncMotionSlidersToMarkers(layer, placedPresetM);
        }
        _updateMotionFlag(layer, true);
    } else {
        _debugLog("[TEXTORO] WARNING: _applyMotion function not found");
    }
    
    _debugLog("[TEXTORO] _applyMotionPreset END");
}

/**
 * تحديث Markers للـ Typewriter
 */
function _updateTypewriterMarkers(layer, values) {
    if (!layer || !values) return;
    var hasCur = (values.typeBlur == null || values.typeBlur <= 0) && (values.showCursor !== false);
    if (typeof txNormalizeTiming === "function" && typeof txWriteLayerMarkers === "function") {
        var timing = txNormalizeTiming({
            inStart: values.inStart,
            inEnd: values.inEnd,
            outStart: values.outStart,
            outEnd: values.outEnd,
            blinkStart: values.blinkStart,
            blinkEnd: values.blinkEnd,
            noOut: (values.noOut === true || values.outStart == null || values.outStart < 0 || values.outEnd == null || values.outEnd < 0)
        }, hasCur);
        txWriteLayerMarkers(layer, {
            timing: timing,
            prefix: "",
            includeBlink: hasCur,
            clearBlink: !hasCur
        });
        return;
    }

    var markers = layer.property("ADBE Marker");
    var inPoint = layer.inPoint;
    
    var timingMarkers = ["IN_START", "IN_END", "OUT_START", "OUT_END", "BLINK_START", "BLINK_END"];
    for (var i = markers.numKeys; i >= 1; i--) {
        var comment = markers.keyValue(i).comment;
        for (var j = 0; j < timingMarkers.length; j++) {
            if (comment === timingMarkers[j]) {
                markers.removeKey(i);
                break;
            }
        }
    }
    
    var GAP = (typeof txGetCompFrameStep === "function" && layer && layer.containingComp) ? txGetCompFrameStep(layer.containingComp) : (1 / 24);
    var inStartTime = (values.inStart != null && values.inStart !== "") ? parseFloat(values.inStart) : 2;
    var inEndTime = (values.inEnd != null && values.inEnd !== "") ? parseFloat(values.inEnd) : 3;
    var outStartTime = (values.outStart != null && values.outStart !== "") ? parseFloat(values.outStart) : -1;
    var outEndTime = (values.outEnd != null && values.outEnd !== "") ? parseFloat(values.outEnd) : -1;
    var blinkStartTime = (values.blinkStart != null && values.blinkStart !== "") ? parseFloat(values.blinkStart) : 1;
    var blinkEndTime = (values.blinkEnd != null && values.blinkEnd !== "") ? parseFloat(values.blinkEnd) : 10;
    if (isNaN(inStartTime)) inStartTime = 2;
    if (isNaN(inEndTime)) inEndTime = 3;
    if (isNaN(blinkStartTime)) blinkStartTime = 1;
    if (isNaN(blinkEndTime)) blinkEndTime = 10;
    blinkStartTime = Math.max(0, blinkStartTime);
    inStartTime = hasCur ? Math.max(inStartTime, blinkStartTime + GAP) : Math.max(inStartTime, 0);
    inEndTime = Math.max(inEndTime, inStartTime + GAP);

    var MARKER_COLORS = { IN: 3, OUT: 1, BLINK: 9 };
    if (hasCur) {
        var blinkStartM = new MarkerValue("BLINK_START");
        blinkStartM.label = MARKER_COLORS.BLINK;
        markers.setValueAtTime(inPoint + blinkStartTime, blinkStartM);
    }
    var inStartM = new MarkerValue("IN_START");
    inStartM.label = MARKER_COLORS.IN;
    markers.setValueAtTime(inPoint + inStartTime, inStartM);
    var inEndM = new MarkerValue("IN_END");
    inEndM.label = MARKER_COLORS.IN;
    markers.setValueAtTime(inPoint + inEndTime, inEndM);
    if (!isNaN(outStartTime) && !isNaN(outEndTime) && outStartTime >= 0 && outEndTime >= 0) {
        outStartTime = Math.max(outStartTime, inEndTime + GAP);
        outEndTime = Math.max(outEndTime, outStartTime + GAP);
        var outStartM = new MarkerValue("OUT_START");
        outStartM.label = MARKER_COLORS.OUT;
        markers.setValueAtTime(inPoint + outStartTime, outStartM);
        var outEndM = new MarkerValue("OUT_END");
        outEndM.label = MARKER_COLORS.OUT;
        markers.setValueAtTime(inPoint + outEndTime, outEndM);
        blinkEndTime = Math.max(blinkEndTime, outEndTime + GAP);
    } else {
        blinkEndTime = Math.max(blinkEndTime, inEndTime + GAP);
    }
    if (hasCur) {
        var blinkEndM = new MarkerValue("BLINK_END");
        blinkEndM.label = MARKER_COLORS.BLINK;
        markers.setValueAtTime(inPoint + blinkEndTime, blinkEndM);
    }
}

/**
 * تطبيق قيم Type على الطبقة
 */
function _applyTypePreset(layer, values, dirOverride) {
    _debugLog("[TEXTORO] ========== _applyTypePreset START ==========");
    _debugLog("[TEXTORO] values: " + JSON.stringify(values));
    
    var hasTW = hasTypewriter(layer);
    _debugLog("[TEXTORO] hasTypewriter: " + hasTW);
    
    // استرجاع النص الأصلي مع حماية التعديلات الحية (Live Text) ولون النص السابق للطبقة
    var fxParade = layer.property("ADBE Effect Parade");
    var wasLive = _getCheckboxValue(fxParade, "Live Text", false);
    var hadTextColor = findEffectControl(fxParade, "Text Color") !== null;
    var prevTextColor = hadTextColor ? _getColorValue(fxParade, "Text Color", [1, 1, 1]) : null;
    var prevRTL = hasTW
        ? _getCheckboxValue(fxParade, "Box RTL", false)
        : ((typeof getLayerTextDirection === "function") ? (getLayerTextDirection(layer) === "rtl") : false);

    var originalText = "";
    try {
        var textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        if (wasLive && textProp.expressionEnabled) {
            textProp.expressionEnabled = false;
            originalText = textProp.value.text;
        } else if (!hasTW) {
            originalText = textProp.value.text;
        }
    } catch(e) {}
    if (!originalText) originalText = getOriginalText(layer) || "";
    if (!originalText) {
        try {
            var markers = layer.property("ADBE Marker");
            if (markers) originalText = getTextFromMarker(markers) || "";
        } catch(e) {}
    }

    var isArabic = (typeof isArabicText === "function") ? isArabicText(originalText) : false;
    var isRTL;
    if (dirOverride === "rtl") {
        isRTL = true;
    } else if (dirOverride === "ltr") {
        isRTL = isArabic;
    } else {
        isRTL = (values.boxRTL !== undefined)
            ? (isArabic || values.boxRTL === true)
            : (isArabic || prevRTL);
    }
    var wordMode = (values.wordMode === true);
    // Preserve preset's explicit cursorBefore preference (both LTR and RTL honor Cursor Before Text)
    var resolvedCursorBefore = (values.cursorBefore !== undefined && values.cursorBefore !== null) ? !!values.cursorBefore : false;

    _removeTypewriter(layer);
    
    // حماية لون النص: لا يُطبَّق textColor إلا بموافقة صريحة applyTextColor === true
    var presetWantsColor = (values.applyTextColor === true);
    var keepPrevColor = (!presetWantsColor && hadTextColor);
    var presetWantsTypo = (values.applyTypography === true);
    var resolvedPresetFontSize = (presetWantsTypo && values.typography && values.typography.fontSize > 0)
        ? values.typography.fontSize
        : ((values.fontSize != null && values.fontSize > 0) ? values.fontSize : 0);

    var opts = {
        direction: isRTL ? "rtl" : "ltr",
        preserveJustification: (!presetWantsTypo && !dirOverride && (isRTL === prevRTL)),
        wordMode: wordMode,
        twAuto: (values.twAuto !== undefined) ? values.twAuto : true,
        twProgress: (values.twProgress !== undefined) ? values.twProgress : 0,
        showCursor: values.showCursor,
        cursorBefore: resolvedCursorBefore,
        cursorType: (values.cursorType != null) ? values.cursorType : 0,
        customCursor: values.customCursor || "",
        cursorColor: values.cursorColor,
        cursorSpacing: values.cursorSpacing,
        blinkSpeed: values.blinkSpeed,
        blinkInHold: values.blinkInHold,
        reverse: (values.twReverse !== undefined) ? values.twReverse : values.reverse,
        randomSpeed: values.randomSpeed,
        fontSize: resolvedPresetFontSize,
        tracking: (values.tracking !== undefined && values.tracking !== null) ? values.tracking : null,
        lineSpacing: (values.lineSpacing != null && values.lineSpacing > 0) ? values.lineSpacing : 0,
        typeBlur: (values.typeBlur != null) ? values.typeBlur : 0,
        blurOut: (values.blurOut !== false),
        liveText: (values.liveText !== undefined) ? values.liveText : true,
        applyTextColor: presetWantsColor ? true : keepPrevColor,
        textColor: presetWantsColor ? (values.textColor || null) : (keepPrevColor ? prevTextColor : null),
        applyTypography: presetWantsTypo,
        typography: (presetWantsTypo && values.typography) ? values.typography : null,
        easingType: (values.easingType != null) ? values.easingType : 1,
        easingStrength: (values.easingStrength != null) ? values.easingStrength : 100,
        inStart: values.inStart,
        inEnd: values.inEnd,
        outStart: values.outStart,
        outEnd: values.outEnd,
        noOut: (values.noOut === true || values.outStart === null || values.outStart === undefined || values.outStart < 0),
        blinkStart: values.blinkStart,
        blinkEnd: values.blinkEnd
    };
    
    _applyTypewriter(layer, opts);
    try {
        if (typeof _updateBoxLockValues === "function") _updateBoxLockValues(layer);
    } catch(_eUpdLock) {}
    _debugLog("[TEXTORO] ========== _applyTypePreset END ==========");
}

/**
 * تطبيق قيم Box فقط على الطبقة (عزل تام عن النص ولون النص)
 */
function _applyBoxPreset(layer, comp, values) {
    var cleanBoxVals = {};
    if (values) {
        for (var bk in values) {
            if (values.hasOwnProperty(bk) && bk !== "applyTextColor" && bk !== "textColor") {
                cleanBoxVals[bk] = values[bk];
            }
        }
    }
    _removeBox(layer, comp);
    _createBox(layer, comp, cleanBoxVals);
}

_debugLog("[TEXTORO] PresetManager module loaded (Part 3 - Apply)");
