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
    
    /**
     * إزاحة الـ markers (متسلسلة لمنع فقدان النقرات السريعة)
     * @param {number} direction - 1 أو -1
     * @param {Function} callback
     */
    offset: function(direction, callback) {
        var self = this;
        var seconds = TEXTORO.Time.getInputSeconds('markersOffset') * direction;
        self._enqueue(function(done) {
            var selected = self._validateSelection();
            if (!selected) { done(undefined); return; }
            TEXTORO.HostBridge.run('offsetTextoroMarkers', {
                markers: selected,
                offset: seconds
            }, function(res) {
                var nextSel = null;
                if (res && res.success) {
                    var cnt = (res.data && res.data.count != null) ? res.data.count : 0;
                    var signedOffset = (seconds >= 0 ? '+' : '-') + TEXTORO.Time.fromSeconds(Math.abs(seconds));
                    TEXTORO.UI.StatusBar.success('Offset ' + signedOffset + ' → ' + cnt + ' markers');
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
     * تطبيق Stagger على الـ markers
     * @param {number} direction - 1 أو -1
     * @param {Function} callback
     */
    stagger: function(direction, callback) {
        var self = this;
        var delay = TEXTORO.Time.getInputSeconds('markersStagger') * direction;
        if (Math.abs(delay) < 1e-6) {
            TEXTORO.UI.StatusBar.warning('Stagger delay must be at least 1 frame so markers do not overlap.');
            return;
        }
        var order = TEXTORO.Utils.getSelectValue('markersStaggerOrder', 'asc');
        self._enqueue(function(done) {
            var selected = self._validateSelection();
            if (!selected) { done(undefined); return; }
            TEXTORO.log('Stagger: delay=' + delay + 's, order=' + order + ', markers=' + selected.length);
            TEXTORO.HostBridge.run('staggerTextoroMarkers', {
                markers: selected,
                delay: delay,
                order: order
            }, function(res) {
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
            TEXTORO.HostBridge.run('alignTextoroMarkers', {
                markers: selected,
                targetTime: targetTime
            }, function(res) {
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
     * حذف الـ markers المحددة
     * @param {Function} callback
     */
    delete: function(callback) {
        var selected = this._validateSelection();
        if (!selected) return;

        function executeDelete() {
            TEXTORO.HostBridge.run('deleteTextoroMarkers', {
                markers: selected
            }, function(res) {
                if (res.success) {
                    var cnt = (res.data && res.data.count != null) ? res.data.count : 0;
                    TEXTORO.UI.StatusBar.success('Deleted ' + cnt + ' markers');
                    TEXTORO.Ops.Markers._refresh([]);
                } else {
                    TEXTORO.UI.StatusBar.error('Error: ' + res.error);
                }
                if (callback) callback(res);
            });
        }

        if (TEXTORO.UI && TEXTORO.UI.Modals && typeof TEXTORO.UI.Modals.showConfirm === 'function') {
            TEXTORO.UI.Modals.showConfirm({
                title: 'Delete Markers',
                message: 'Delete ' + selected.length + ' selected marker(s)?',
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

