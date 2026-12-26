/**
 * TEXTORO - Markers Operations Module
 * عمليات على الـ markers
 * @version 3.3.0
 */

TEXTORO.Ops = TEXTORO.Ops || {};

TEXTORO.Ops.Markers = {
    _inFlight: false,
    _queue: [],
    _chainedSelection: null,

    _enqueue: function(taskFn) {
        this._queue.push(taskFn);
        if (!this._inFlight) this._drain();
    },

    _drain: function() {
        var self = this;
        if (self._queue.length === 0) {
            self._inFlight = false;
            self._chainedSelection = null;
            return;
        }
        self._inFlight = true;
        var nextTask = self._queue.shift();
        nextTask(function(nextSel) {
            if (nextSel !== undefined) self._chainedSelection = nextSel;
            if (self._queue.length > 0) {
                self._drain();
            } else {
                var finalSel = self._chainedSelection;
                self._inFlight = false;
                self._chainedSelection = null;
                self._refresh(finalSel);
            }
        });
    },

    /**
     * التحقق من وجود تحديد
     * @returns {Array|null}
     */
    _validateSelection: function() {
        if (this._chainedSelection && this._chainedSelection.length > 0) {
            return this._chainedSelection;
        }
        var selected = [];
        
        // محاولة الحصول من الـ Panel الجديد
        if (TEXTORO.Panels && TEXTORO.Panels.Markers && TEXTORO.Panels.Markers.getSelected) {
            selected = TEXTORO.Panels.Markers.getSelected();
        } else if (typeof getSelectedMarkersData === 'function') {
            // Fallback للدالة القديمة
            selected = getSelectedMarkersData();
        }
        
        if (!selected || selected.length === 0) {
            TEXTORO.UI.StatusBar.error('Select markers first');
            return null;
        }
        
        return selected;
    },
    
    /**
     * تحديث الجدول بعد العملية مع الحفاظ على التحديد
     */
    _refresh: function(nextSelection) {
        if (TEXTORO.Panels && TEXTORO.Panels.Markers && TEXTORO.Panels.Markers.refresh) {
            // Preserve [] so delete can explicitly clear restored selection.
            TEXTORO.Panels.Markers.refresh(true, nextSelection === undefined ? null : nextSelection); // keepSelection = true
        } else if (typeof refreshMarkersTable === 'function') {
            refreshMarkersTable(true);
        }
        if (TEXTORO.Panels && TEXTORO.Panels.Inspector && typeof TEXTORO.Panels.Inspector.refresh === 'function') {
            TEXTORO.Panels.Inspector.refresh();
        }
    },
    
    _getExpectedCompId: function() {
        if (TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.getCompId === 'function') {
            return TEXTORO.Panels.Markers.getCompId();
        }
        return null;
    },

    _isRipple: function() {
        return !!(TEXTORO.Panels && TEXTORO.Panels.Markers && typeof TEXTORO.Panels.Markers.isRippleEnabled === 'function' && TEXTORO.Panels.Markers.isRippleEnabled());
    },

    /**
     * إزاحة الـ markers (متسلسلة لمنع فقدان النقرات السريعة، وتدعم Ripple)
     * @param {number} direction - 1 أو -1
     * @param {Function} callback
     */
    offset: function(direction, callback) {
        var self = this;
        var seconds = TEXTORO.Time.getInputSeconds('markersOffset') * direction;
        var ripple = self._isRipple();
        self._enqueue(function(done) {
            var selected = self._validateSelection();
            if (!selected) { done(undefined); return; }
            var payload = {
                markers: selected,
                offset: seconds,
                ripple: ripple
            };
            var expComp = self._getExpectedCompId();
            if (expComp) payload.expectedCompId = expComp;
            TEXTORO.HostBridge.run('offsetTextoroMarkers', payload, function(res) {
                var nextSel = null;
                if (res && res.success) {
                    var cnt = (res.data && res.data.count != null) ? res.data.count : 0;
                    var signedOffset = (seconds >= 0 ? '+' : '-') + TEXTORO.Time.fromSeconds(Math.abs(seconds));
                    TEXTORO.UI.StatusBar.success((ripple ? 'Ripple ' : 'Offset ') + signedOffset + ' → ' + cnt + ' markers');
                    nextSel = (cnt > 0 && res.data && Array.isArray(res.data.markers) && res.data.markers.length > 0) ? res.data.markers : null;
                } else {
                    TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
                }
                if (callback) callback(res);
                done(nextSel);
            });
        });
    },

    /**
     * تحريك الـ markers بعدد محدد من الفريمات الدقيقة (اختصارات Alt+←/→)
     */
    nudgeFrames: function(deltaFrames, callback) {
        var self = this;
        var fd = (TEXTORO.Time && typeof TEXTORO.Time.getFrameDuration === 'function') ? TEXTORO.Time.getFrameDuration() : (1 / 25);
        var seconds = (Math.round(deltaFrames) || 0) * fd;
        if (seconds === 0) return;
        var ripple = self._isRipple();
        self._enqueue(function(done) {
            var selected = self._validateSelection();
            if (!selected) { done(undefined); return; }
            var payload = { markers: selected, offset: seconds, ripple: ripple };
            var expComp = self._getExpectedCompId();
            if (expComp) payload.expectedCompId = expComp;
            TEXTORO.HostBridge.run('offsetTextoroMarkers', payload, function(res) {
                var nextSel = null;
                if (res && res.success) {
                    var cnt = (res.data && res.data.count != null) ? res.data.count : 0;
                    TEXTORO.UI.StatusBar.success((ripple ? 'Ripple ' : 'Nudge ') + (deltaFrames > 0 ? '+' : '') + deltaFrames + 'f → ' + cnt + ' markers');
                    nextSel = (cnt > 0 && res.data && Array.isArray(res.data.markers) && res.data.markers.length > 0) ? res.data.markers : null;
                } else {
                    TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
                }
                if (callback) callback(res);
                done(nextSel);
            });
        });
    },

    /**
     * قفز مؤشر التشغيل (CTI) إلى زمن ماركر
     */
    jumpTo: function(marker, callback) {
        if (!marker) return;
        var payload = { time: marker.time, layerIndex: marker.layerIndex };
        var expComp = this._getExpectedCompId();
        if (expComp) payload.expectedCompId = expComp;
        TEXTORO.HostBridge.run('jumpToMarkerTime', payload, function(res) {
            if (res && res.success) {
                TEXTORO.UI.StatusBar.info('CTI → ' + marker.type + ' (' + TEXTORO.Time.fromSeconds(marker.time) + ')');
            } else if (res && res.error) {
                TEXTORO.UI.StatusBar.error(res.error);
            }
            if (callback) callback(res);
        });
    },

    /**
     * تعديل زمن ماركر واحد مباشرة من الجدول
     */
    setTime: function(marker, newTime, callback) {
        var self = this;
        if (!marker) return;
        var ripple = self._isRipple();
        self._enqueue(function(done) {
            var payload = {
                layerIndex: marker.layerIndex,
                markerIndex: marker.markerIndex,
                type: marker.type,
                time: marker.time,
                newTime: newTime,
                ripple: ripple
            };
            var expComp = self._getExpectedCompId();
            if (expComp) payload.expectedCompId = expComp;
            TEXTORO.HostBridge.run('setTextoroMarkerTime', payload, function(res) {
                var nextSel = null;
                if (res && res.success) {
                    TEXTORO.UI.StatusBar.success('Set ' + marker.type + ' → ' + TEXTORO.Time.fromSeconds(newTime));
                    nextSel = (res.data && Array.isArray(res.data.markers) && res.data.markers.length > 0) ? res.data.markers : null;
                } else {
                    TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
                }
                if (callback) callback(res);
                done(nextSel);
            });
        });
    },

    /**
     * إصلاح / استعادة أزواج الماركرز المقلوبة أو الناقصة على الطبقات المحددة
     */
    repair: function(callback) {
        var self = this;
        self._enqueue(function(done) {
            var payload = {};
            var expComp = self._getExpectedCompId();
            if (expComp) payload.expectedCompId = expComp;
            TEXTORO.HostBridge.run('repairTextoroMarkers', payload, function(res) {
                if (res && res.success) {
                    TEXTORO.UI.StatusBar.success(res.message || 'Repaired markers');
                } else {
                    TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
                }
                if (callback) callback(res);
                done(undefined);
            });
        });
    },
    
    /**
     * تطبيق Stagger على الـ markers
     * @param {number} direction - 1 أو -1
     * @param {Function} callback
     */
    stagger: function(direction, callback) {
        var self = this;
        var delay = TEXTORO.Time.getInputSeconds('markersStagger') * direction;
        var minDelay = (TEXTORO.Time && typeof TEXTORO.Time.getFrameDuration === 'function')
            ? (TEXTORO.Time.getFrameDuration() * 0.5)
            : 1e-6;
        if (Math.abs(delay) < minDelay) {
            TEXTORO.UI.StatusBar.warning('Stagger delay must be at least 1 frame so markers do not overlap.');
            return;
        }
        var order = TEXTORO.Utils.getSelectValue('markersStaggerOrder', 'asc');
        self._enqueue(function(done) {
            var selected = self._validateSelection();
            if (!selected) { done(undefined); return; }
            if (selected.length < 2) {
                TEXTORO.UI.StatusBar.warning('Select at least 2 markers to stagger.');
                done(undefined);
                return;
            }
            TEXTORO.log('Stagger: delay=' + delay + 's, order=' + order + ', markers=' + selected.length);
            var payload = {
                markers: selected,
                delay: delay,
                order: order
            };
            var expComp = self._getExpectedCompId();
            if (expComp) payload.expectedCompId = expComp;
            TEXTORO.HostBridge.run('staggerTextoroMarkers', payload, function(res) {
                var nextSel = null;
                if (res && res.success) {
                    var cnt = (res.data && res.data.count != null) ? res.data.count : 0;
                    var signedDelay = (delay >= 0 ? '+' : '-') + TEXTORO.Time.fromSeconds(Math.abs(delay));
                    TEXTORO.UI.StatusBar.success('Stagger ' + signedDelay + ' (' + order + ') → ' + cnt + ' markers');
                    nextSel = (cnt > 0 && res.data && Array.isArray(res.data.markers) && res.data.markers.length > 0) ? res.data.markers : null;
                } else {
                    TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
                }
                if (callback) callback(res);
                done(nextSel);
            });
        });
    },
    
    /**
     * محاذاة الـ markers لوقت محدد
     * @param {Function} callback
     */
    align: function(callback) {
        var self = this;
        var targetTime = TEXTORO.Time.getInputSeconds('markersAlignTime');
        self._enqueue(function(done) {
            var selected = self._validateSelection();
            if (!selected) { done(undefined); return; }
            var payload = {
                markers: selected,
                targetTime: targetTime
            };
            var expComp = self._getExpectedCompId();
            if (expComp) payload.expectedCompId = expComp;
            TEXTORO.HostBridge.run('alignTextoroMarkers', payload, function(res) {
                var nextSel = null;
                if (res && res.success) {
                    var cnt = (res.data && res.data.count != null) ? res.data.count : 0;
                    TEXTORO.UI.StatusBar.success('Aligned ' + cnt + ' markers → ' + TEXTORO.Time.fromSeconds(targetTime));
                    nextSel = (cnt > 0 && res.data && Array.isArray(res.data.markers) && res.data.markers.length > 0) ? res.data.markers : null;
                } else {
                    TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
                }
                if (callback) callback(res);
                done(nextSel);
            });
        });
    },
    
    /**
     * حذف الـ markers المحددة (متسلسلة عبر الطابور لمنع السباق مع Offset/Align)
     * @param {Function} callback
     */
    delete: function(callback) {
        var self = this;
        var previewSelected = self._validateSelection();
        if (!previewSelected) return;

        function executeDelete() {
            self._enqueue(function(done) {
                var selected = self._validateSelection();
                if (!selected) { done(undefined); return; }
                var payload = { markers: selected };
                var expComp = self._getExpectedCompId();
                if (expComp) payload.expectedCompId = expComp;
                TEXTORO.HostBridge.run('deleteTextoroMarkers', payload, function(res) {
                    var nextSel = undefined;
                    if (res && res.success) {
                        var cnt = (res.data && res.data.count != null) ? res.data.count : 0;
                        TEXTORO.UI.StatusBar.success('Deleted ' + cnt + ' markers');
                        nextSel = (cnt > 0) ? [] : undefined;
                    } else {
                        TEXTORO.UI.StatusBar.error('Error: ' + ((res && res.error) || 'Failed'));
                    }
                    if (callback) callback(res);
                    done(nextSel);
                });
            });
        }

        if (TEXTORO.UI && TEXTORO.UI.Modals && typeof TEXTORO.UI.Modals.showConfirm === 'function') {
            TEXTORO.UI.Modals.showConfirm({
                title: 'Delete Markers',
                message: 'Delete ' + previewSelected.length + ' selected marker(s)?',
                onConfirm: executeDelete
            });
        } else {
            executeDelete();
        }
    }
};

// Aliases للتوافق مع الكود القديم
function applyMarkersOffset(direction) {
    TEXTORO.Ops.Markers.offset(direction);
}

function applyMarkersStagger(direction) {
    TEXTORO.Ops.Markers.stagger(direction);
}

function applyMarkersAlign() {
    TEXTORO.Ops.Markers.align();
}

function deleteSelectedMarkers() {
    TEXTORO.Ops.Markers.delete();
}

