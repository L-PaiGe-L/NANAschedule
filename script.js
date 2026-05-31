// ========== 默认设置 ==========
const DEFAULT_SETTINGS = {
    totalWeeks: 20,
    periodsPerDay: 8,
    periodDuration: 45,
    breakDuration: 5,
    longBreakDuration: 30,
    periodsPerBlock: 2,
    firstPeriodStart: '08:00',
    semesterStartDate: '',
    showSaturday: true,
    showSunday: true,
    cellHeight: 60,
    useCustomTime: false,
    customTimes: []
};

// ========== 新数据结构 ==========
// 课程: { id, name, teacher, color, slots: [{ day, startPeriod, duration, location, weeks }] }
// weeks 为字符串如 "4-11" 或 "12-15"，空字符串表示全部周

let settings = { ...DEFAULT_SETTINGS };
let courses = [];
let detailCourseId = null;
let currentWeek = 1;
let parsedCourses = []; // 文件解析结果暂存

// ========== 初始化 ==========
function init() {
    loadSettings();
    loadCourses();
    migrateOldData();
    if (settings.semesterStartDate) {
        const autoWeek = getCurrentSemesterWeek();
        if (autoWeek >= 1 && autoWeek <= settings.totalWeeks) currentWeek = autoWeek;
    }
    applySettingsToUI();
    renderSchedule();
    initWeekJumpInput();
}

// 迁移旧数据格式
function migrateOldData() {
    let changed = false;
    courses = courses.map(c => {
        if (!c.slots && c.day !== undefined) {
            // 旧格式：单时间段
            changed = true;
            return {
                id: c.id,
                name: c.name,
                teacher: c.teacher,
                color: c.color,
                slots: [{
                    day: c.day,
                    startPeriod: c.startPeriod,
                    duration: c.duration,
                    location: c.location || '',
                    weeks: c.weeks || ''
                }]
            };
        }
        return c;
    });
    if (changed) saveCoursesToStorage();
}

// ========== 设置管理 ==========
function loadSettings() {
    const saved = localStorage.getItem('schedule_settings');
    if (saved) settings = { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
}

function saveSettingsToStorage() {
    localStorage.setItem('schedule_settings', JSON.stringify(settings));
}

function applySettingsToUI() {
    document.getElementById('totalWeeks').value = settings.totalWeeks;
    document.getElementById('periodsPerDay').value = settings.periodsPerDay;
    document.getElementById('periodDuration').value = settings.periodDuration;
    document.getElementById('breakDuration').value = settings.breakDuration;
    document.getElementById('longBreakDuration').value = settings.longBreakDuration;
    document.getElementById('periodsPerBlock').value = settings.periodsPerBlock;
    document.getElementById('firstPeriodStart').value = settings.firstPeriodStart;
    document.getElementById('semesterStartDate').value = settings.semesterStartDate;
    document.getElementById('showSaturday').checked = settings.showSaturday;
    document.getElementById('showSunday').checked = settings.showSunday;
    document.getElementById('cellHeightSlider').value = settings.cellHeight;
    document.getElementById('cellHeightLabel').textContent = settings.cellHeight + 'px';
    document.getElementById('useCustomTime').checked = settings.useCustomTime;
    document.getElementById('totalWeeksDisplay').textContent = settings.totalWeeks;
    document.getElementById('weekJumpInput').max = settings.totalWeeks;
    document.getElementById('customTimeTable').style.display = settings.useCustomTime ? 'block' : 'none';
    if (settings.useCustomTime) renderCustomTimeInputs();
    updateWeekendVisibility();
    updateCellHeight();
}

function openSettings() { applySettingsToUI(); switchSettingsTab('basic'); openModal('settingsModal'); }

function saveSettings() {
    settings.totalWeeks = Math.max(1, Math.min(30, parseInt(document.getElementById('totalWeeks').value) || 20));
    settings.periodsPerDay = Math.max(1, Math.min(15, parseInt(document.getElementById('periodsPerDay').value) || 8));
    settings.periodDuration = Math.max(10, Math.min(120, parseInt(document.getElementById('periodDuration').value) || 45));
    settings.breakDuration = Math.max(1, Math.min(60, parseInt(document.getElementById('breakDuration').value) || 5));
    settings.longBreakDuration = Math.max(5, Math.min(120, parseInt(document.getElementById('longBreakDuration').value) || 30));
    settings.periodsPerBlock = Math.max(1, Math.min(10, parseInt(document.getElementById('periodsPerBlock').value) || 2));
    settings.firstPeriodStart = document.getElementById('firstPeriodStart').value || '08:00';
    settings.semesterStartDate = document.getElementById('semesterStartDate').value;
    settings.showSaturday = document.getElementById('showSaturday').checked;
    settings.showSunday = document.getElementById('showSunday').checked;
    settings.cellHeight = parseInt(document.getElementById('cellHeightSlider').value) || 60;
    settings.useCustomTime = document.getElementById('useCustomTime').checked;
    if (settings.useCustomTime) settings.customTimes = collectCustomTimes();

    if (settings.semesterStartDate) {
        const autoWeek = getCurrentSemesterWeek();
        if (autoWeek >= 1 && autoWeek <= settings.totalWeeks) currentWeek = autoWeek;
    }
    if (currentWeek > settings.totalWeeks) currentWeek = settings.totalWeeks;

    saveSettingsToStorage();
    closeModal('settingsModal');
    document.getElementById('totalWeeksDisplay').textContent = settings.totalWeeks;
    document.getElementById('weekJumpInput').max = settings.totalWeeks;
    updateWeekendVisibility();
    updateCellHeight();
    updateWeekDisplay();
    renderSchedule();
    showToast('设置已保存', 'success');
}

// ========== 设置面板 ==========
function switchSettingsTab(tab) {
    document.querySelectorAll('.settings-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.settings-panel').forEach(p => p.classList.remove('active'));
    const tabMap = { basic: 'settingsBasic', time: 'settingsTime', display: 'settingsDisplay' };
    document.querySelector(`.settings-tab[onclick*="${tab}"]`).classList.add('active');
    document.getElementById(tabMap[tab]).classList.add('active');
    if (tab === 'time') renderCustomTimeInputs();
}

function toggleCustomTime() {
    document.getElementById('customTimeTable').style.display = document.getElementById('useCustomTime').checked ? 'block' : 'none';
    if (document.getElementById('useCustomTime').checked) renderCustomTimeInputs();
}

function renderCustomTimeInputs() {
    const container = document.getElementById('customTimeList');
    let html = '';
    for (let p = 1; p <= settings.periodsPerDay; p++) {
        const custom = (settings.customTimes || []).find(c => c.period === p);
        const startTime = custom ? custom.startTime : getPeriodTime(p);
        let endTime = custom && custom.endTime ? custom.endTime : minutesToTime(timeToMinutes(startTime) + settings.periodDuration);
        html += `<div class="custom-time-row">
            <span class="period-label">第${p}节</span>
            <input type="time" class="custom-start" data-period="${p}" value="${startTime}">
            <span class="time-separator">—</span>
            <input type="time" class="custom-end" data-period="${p}" value="${endTime}">
        </div>`;
    }
    container.innerHTML = html;
}

function collectCustomTimes() {
    const times = [];
    document.querySelectorAll('.custom-time-row').forEach(row => {
        times.push({
            period: parseInt(row.querySelector('.custom-start').dataset.period),
            startTime: row.querySelector('.custom-start').value,
            endTime: row.querySelector('.custom-end').value
        });
    });
    return times;
}

// ========== 周管理 ==========
function changeWeek(delta) {
    const newWeek = currentWeek + delta;
    if (newWeek >= 1 && newWeek <= settings.totalWeeks) { currentWeek = newWeek; updateWeekDisplay(); renderSchedule(); }
}

function goToCurrentWeek() {
    if (settings.semesterStartDate) {
        const autoWeek = getCurrentSemesterWeek();
        if (autoWeek >= 1 && autoWeek <= settings.totalWeeks) currentWeek = autoWeek;
    } else { currentWeek = 1; }
    updateWeekDisplay(); renderSchedule();
}

function updateWeekDisplay() {
    document.getElementById('currentWeekDisplay').textContent = currentWeek;
    document.getElementById('weekJumpInput').value = currentWeek;
    document.getElementById('totalWeeksDisplay').textContent = settings.totalWeeks;
    document.getElementById('weekJumpInput').max = settings.totalWeeks;
    const dateRangeEl = document.getElementById('weekDateRange');
    if (settings.semesterStartDate) {
        const startDate = new Date(settings.semesterStartDate + 'T00:00:00');
        const weekStart = new Date(startDate); weekStart.setDate(weekStart.getDate() + (currentWeek - 1) * 7);
        const weekEnd = new Date(weekStart); weekEnd.setDate(weekEnd.getDate() + 6);
        const fmt = d => `${d.getMonth() + 1}/${d.getDate()}`;
        dateRangeEl.textContent = `${fmt(weekStart)} - ${fmt(weekEnd)}`;
    } else { dateRangeEl.textContent = ''; }
}

function getCurrentSemesterWeek() {
    if (!settings.semesterStartDate) return 1;
    const startDate = new Date(settings.semesterStartDate + 'T00:00:00');
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.floor((now - startDate) / (1000 * 60 * 60 * 24) / 7) + 1;
}

function initWeekJumpInput() {
    const input = document.getElementById('weekJumpInput');
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            let w = parseInt(input.value); if (isNaN(w) || w < 1) w = 1; if (w > settings.totalWeeks) w = settings.totalWeeks;
            currentWeek = w; input.value = w; updateWeekDisplay(); renderSchedule();
        }
    });
    input.addEventListener('change', () => {
        let w = parseInt(input.value); if (isNaN(w) || w < 1) w = 1; if (w > settings.totalWeeks) w = settings.totalWeeks;
        currentWeek = w; input.value = w; updateWeekDisplay(); renderSchedule();
    });
}

// ========== 周末显示 ==========
function updateWeekendVisibility() {
    document.getElementById('saturdayHeader').style.display = settings.showSaturday ? '' : 'none';
    document.getElementById('sundayHeader').style.display = settings.showSunday ? '' : 'none';
    document.querySelectorAll('#scheduleBody td[data-day="5"]').forEach(td => td.style.display = settings.showSaturday ? '' : 'none');
    document.querySelectorAll('#scheduleBody td[data-day="6"]').forEach(td => td.style.display = settings.showSunday ? '' : 'none');
}

function previewWeekend() {
    settings.showSaturday = document.getElementById('showSaturday').checked;
    settings.showSunday = document.getElementById('showSunday').checked;
    updateWeekendVisibility();
}

// ========== 格子高度 ==========
function updateCellHeight() { document.documentElement.style.setProperty('--cell-h', settings.cellHeight + 'px'); }
function updateCellHeightLabel() {
    const val = document.getElementById('cellHeightSlider').value;
    document.getElementById('cellHeightLabel').textContent = val + 'px';
    document.documentElement.style.setProperty('--cell-h', val + 'px');
    setTimeout(renderCourseBlocks, 50);
}

// ========== 周次解析 ==========
function parseWeeksToSet(weeksStr) {
    if (!weeksStr || !weeksStr.trim()) return null; // null = 全部周
    const weeks = new Set();
    const parts = weeksStr.split(',');
    for (const part of parts) {
        const trimmed = part.trim();
        if (trimmed.includes('-')) {
            const [start, end] = trimmed.split('-').map(Number);
            if (!isNaN(start) && !isNaN(end)) {
                for (let w = Math.max(1, start); w <= Math.min(settings.totalWeeks, end); w++) weeks.add(w);
            }
        } else {
            const w = parseInt(trimmed);
            if (!isNaN(w) && w >= 1 && w <= settings.totalWeeks) weeks.add(w);
        }
    }
    return weeks.size > 0 ? weeks : null;
}

function isSlotActiveThisWeek(slot) {
    if (!slot.weeks || !slot.weeks.trim()) return true;
    const weekSet = parseWeeksToSet(slot.weeks);
    return weekSet ? weekSet.has(currentWeek) : true;
}

function getSlotWeeksLabel(slot) {
    if (!slot.weeks || !slot.weeks.trim()) return '全周';
    return slot.weeks;
}

// ========== 多时间段课程管理 ==========
function loadCourses() {
    const saved = localStorage.getItem('schedule_courses');
    if (saved) courses = JSON.parse(saved);
}

function saveCoursesToStorage() { localStorage.setItem('schedule_courses', JSON.stringify(courses)); }

function createEmptySlot() {
    return { day: 0, startPeriod: 1, duration: settings.periodsPerBlock, location: '', weeks: '' };
}

function openAddCourse() {
    document.getElementById('courseModalTitle').textContent = '+ 添加课程';
    document.getElementById('editCourseId').value = '';
    document.getElementById('courseName').value = '';
    document.getElementById('courseTeacher').value = '';
    document.getElementById('courseColor').value = getRandomColor();
    updateColorPresetSelection();
    renderTimeSlots([createEmptySlot()]);
    openModal('courseModal');
}

function openEditCourse(courseId) {
    const course = courses.find(c => c.id === courseId);
    if (!course) return;
    document.getElementById('courseModalTitle').textContent = '✏️ 编辑课程';
    document.getElementById('editCourseId').value = course.id;
    document.getElementById('courseName').value = course.name;
    document.getElementById('courseTeacher').value = course.teacher;
    document.getElementById('courseColor').value = course.color;
    updateColorPresetSelection();
    renderTimeSlots(course.slots && course.slots.length > 0 ? [...course.slots] : [createEmptySlot()]);
    openModal('courseModal');
}

// ========== 时间段 UI ==========
function renderTimeSlots(slots) {
    const container = document.getElementById('timeSlotsContainer');
    let html = '';
    const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const maxPeriod = settings.periodsPerDay;

    slots.forEach((slot, idx) => {
        const dayOptions = dayNames.map((name, i) => `<option value="${i}" ${slot.day === i ? 'selected' : ''}>${name}</option>`).join('');
        html += `
        <div class="time-slot-card" data-slot-index="${idx}">
            <div class="slot-header">
                <span class="slot-title">📌 时间段 ${idx + 1}</span>
                ${slots.length > 1 ? `<button class="slot-remove" onclick="removeTimeSlot(${idx})" title="删除此时间段">×</button>` : ''}
            </div>
            <div class="slot-grid">
                <div class="form-group">
                    <label>星期：</label>
                    <select class="slot-day">${dayOptions}</select>
                </div>
                <div class="form-group">
                    <label>教室：</label>
                    <input type="text" class="slot-location" value="${escapeAttr(slot.location)}" placeholder="教室">
                </div>
                <div class="form-group">
                    <label>开始节次：</label>
                    <input type="number" class="slot-start" value="${slot.startPeriod}" min="1" max="${maxPeriod}">
                </div>
                <div class="form-group">
                    <label>持续节数：</label>
                    <input type="number" class="slot-duration" value="${slot.duration}" min="1" max="${maxPeriod}">
                </div>
                <div class="form-group" style="grid-column: 1 / -1;">
                    <label>适用周次（逗号分隔，留空=全部）：</label>
                    <input type="text" class="slot-weeks" value="${escapeAttr(slot.weeks)}" placeholder="例：4-11 或 4-11,13-15">
                </div>
            </div>
        </div>`;
    });
    container.innerHTML = html;
}

function addTimeSlot() {
    const slots = collectTimeSlotsFromUI();
    slots.push(createEmptySlot());
    renderTimeSlots(slots);
}

function removeTimeSlot(idx) {
    const slots = collectTimeSlotsFromUI();
    if (slots.length <= 1) { showToast('至少保留一个时间段', 'error'); return; }
    slots.splice(idx, 1);
    renderTimeSlots(slots);
}

function collectTimeSlotsFromUI() {
    const slots = [];
    document.querySelectorAll('.time-slot-card').forEach(card => {
        slots.push({
            day: parseInt(card.querySelector('.slot-day').value),
            startPeriod: parseInt(card.querySelector('.slot-start').value),
            duration: parseInt(card.querySelector('.slot-duration').value),
            location: card.querySelector('.slot-location').value.trim(),
            weeks: card.querySelector('.slot-weeks').value.trim()
        });
    });
    return slots;
}

function saveCourse() {
    const name = document.getElementById('courseName').value.trim();
    const teacher = document.getElementById('courseTeacher').value.trim();
    const color = document.getElementById('courseColor').value;
    const editId = document.getElementById('editCourseId').value;
    const slots = collectTimeSlotsFromUI();

    if (!name) { showToast('请输入课程名称', 'error'); return; }
    if (!teacher) { showToast('请输入授课老师', 'error'); return; }

    // 验证时间段
    for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (s.startPeriod + s.duration - 1 > settings.periodsPerDay) {
            showToast(`时间段${i + 1}超出每日节数范围`, 'error'); return;
        }
    }

    if (editId) {
        const idx = courses.findIndex(c => c.id === editId);
        if (idx !== -1) courses[idx] = { id: editId, name, teacher, color, slots };
    } else {
        courses.push({ id: generateId(), name, teacher, color, slots });
    }

    saveCoursesToStorage();
    closeModal('courseModal');
    renderSchedule();
    showToast(editId ? '课程已更新' : '课程已添加', 'success');
}

function deleteCourse(courseId) {
    if (!confirm('确定要删除这门课程吗？')) return;
    courses = courses.filter(c => c.id !== courseId);
    saveCoursesToStorage();
    renderSchedule();
    showToast('课程已删除', 'success');
}

// ========== 课程详情 ==========
function showCourseDetail(courseId) {
    const course = courses.find(c => c.id === courseId);
    if (!course) return;
    detailCourseId = courseId;
    const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

    let slotsHtml = course.slots.map(s => {
        const timeRange = getPeriodTimeRange(s.startPeriod, s.startPeriod + s.duration - 1);
        const weeksLabel = s.weeks ? `第${s.weeks}周` : '全部周次';
        return `<div class="detail-slot">
            <span class="slot-icon">📌</span>
            <span>${dayNames[s.day]} 第${s.startPeriod}-${s.startPeriod + s.duration - 1}节 (${timeRange})</span>
            <span>| ${escapeHtml(s.location) || '未设教室'}</span>
            <span>| ${weeksLabel}</span>
        </div>`;
    }).join('');

    document.getElementById('detailContent').innerHTML = `
        <div class="detail-item"><span class="detail-label">课程名称</span><span class="detail-value" style="font-weight:700;font-size:16px;">${escapeHtml(course.name)}</span></div>
        <div class="detail-item"><span class="detail-label">授课老师</span><span class="detail-value">${escapeHtml(course.teacher)}</span></div>
        <div class="detail-item">
            <span class="detail-label">颜色</span>
            <span class="detail-value"><span style="display:inline-block;width:20px;height:20px;background:${course.color};border-radius:4px;vertical-align:middle;margin-right:6px;"></span>${course.color}</span>
        </div>
        <div class="detail-item"><span class="detail-label">时间段</span><span class="detail-value">共 ${course.slots.length} 个时间段</span></div>
        <div class="detail-slots">${slotsHtml}</div>
    `;

    document.getElementById('detailDeleteBtn').onclick = () => { deleteCourse(courseId); closeModal('detailModal'); };
    document.getElementById('detailEditBtn').onclick = () => { closeModal('detailModal'); openEditCourse(courseId); };
    openModal('detailModal');
}

function deleteCourseFromDetail() { if (detailCourseId) { deleteCourse(detailCourseId); closeModal('detailModal'); } }
function editCourseFromDetail() { if (detailCourseId) { closeModal('detailModal'); openEditCourse(detailCourseId); } }

// ========== 时间计算 ==========
function timeToMinutes(timeStr) { const [h, m] = timeStr.split(':').map(Number); return h * 60 + m; }
function minutesToTime(minutes) { const h = Math.floor(minutes / 60) % 24; const m = minutes % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }

function getPeriodTimeRange(startPeriod, endPeriod) {
    if (settings.useCustomTime && settings.customTimes && settings.customTimes.length > 0) {
        const startCustom = settings.customTimes.find(c => c.period === startPeriod);
        const endCustom = settings.customTimes.find(c => c.period === endPeriod);
        if (startCustom && endCustom) return `${startCustom.startTime} - ${endCustom.endTime}`;
    }
    const startMin = timeToMinutes(settings.firstPeriodStart);
    let periodStartMin = startMin;
    for (let p = 1; p < startPeriod; p++) {
        periodStartMin += settings.periodDuration;
        periodStartMin += (p % settings.periodsPerBlock === 0) ? settings.longBreakDuration : settings.breakDuration;
    }
    let periodEndMin = periodStartMin;
    for (let p = startPeriod; p <= endPeriod; p++) {
        periodEndMin += settings.periodDuration;
        if (p < endPeriod) periodEndMin += (p % settings.periodsPerBlock === 0) ? settings.longBreakDuration : settings.breakDuration;
    }
    return `${minutesToTime(periodStartMin)} - ${minutesToTime(periodEndMin)}`;
}

function getPeriodTime(periodNum) {
    if (settings.useCustomTime && settings.customTimes && settings.customTimes.length > 0) {
        const custom = settings.customTimes.find(c => c.period === periodNum);
        if (custom) return custom.startTime;
    }
    const startMin = timeToMinutes(settings.firstPeriodStart);
    let periodStartMin = startMin;
    for (let p = 1; p < periodNum; p++) {
        periodStartMin += settings.periodDuration;
        periodStartMin += (p % settings.periodsPerBlock === 0) ? settings.longBreakDuration : settings.breakDuration;
    }
    return minutesToTime(periodStartMin);
}

// ========== 渲染课程表 ==========
function renderSchedule() {
    const tbody = document.getElementById('scheduleBody');
    const { periodsPerDay } = settings;
    updateHeaderDates();

    let html = '';
    for (let p = 1; p <= periodsPerDay; p++) {
        const time = getPeriodTime(p);
        html += `<tr><td class="time-cell"><div class="period-num">第${p}节</div><div class="period-time">${time}</div></td>`;
        for (let d = 0; d < 7; d++) {
            const style = ((d === 5 && !settings.showSaturday) || (d === 6 && !settings.showSunday)) ? ' style="display:none"' : '';
            html += `<td data-day="${d}" data-period="${p}"${style}></td>`;
        }
        html += `</tr>`;
    }
    tbody.innerHTML = html;

    updateWeekDisplay();
    updateWeekendVisibility();
    updateCellHeight();
    renderCourseBlocks();
    renderCourseManager();
}

function updateHeaderDates() {
    const headers = document.querySelectorAll('#scheduleTable thead th');
    const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    if (settings.semesterStartDate) {
        const startDate = new Date(settings.semesterStartDate + 'T00:00:00');
        const weekStart = new Date(startDate); weekStart.setDate(weekStart.getDate() + (currentWeek - 1) * 7);
        for (let d = 0; d < 7; d++) {
            const date = new Date(weekStart); date.setDate(date.getDate() + d);
            const headerEl = headers[d + 1];
            if (headerEl) headerEl.innerHTML = `${dayNames[d]}<span class="date-sub">${date.getMonth() + 1}/${date.getDate()}</span>`;
        }
    } else {
        for (let d = 0; d < 7; d++) {
            const headerEl = headers[d + 1];
            if (headerEl) headerEl.textContent = dayNames[d];
        }
    }
}

// ========== 课程管理面板 ==========
function renderCourseManager() {
    const countEl = document.getElementById('courseManagerCount');
    const listEl = document.getElementById('courseManagerList');
    countEl.textContent = `${courses.length} 门课程`;

    if (courses.length === 0) {
        listEl.innerHTML = '<div class="course-manager-empty">暂无课程，点击上方"+ 添加课程"或导入文件开始</div>';
        return;
    }

    const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

    let html = `<table class="course-manager-table">
        <thead>
            <tr>
                <th style="width:28px;">#</th>
                <th>课程名称</th>
                <th>教师</th>
                <th>上课安排</th>
                <th style="width:130px;">操作</th>
            </tr>
        </thead>
        <tbody>`;

    courses.forEach((course, idx) => {
        const slotsTags = course.slots.map(s => {
            const periodLabel = s.duration === 1 ? `第${s.startPeriod}节` : `第${s.startPeriod}-${s.startPeriod + s.duration - 1}节`;
            const locLabel = s.location ? ` ${s.location}` : '';
            const weeksLabel = s.weeks ? ` ${s.weeks}周` : '全周';
            return `<span class="cm-slot-tag">${dayNames[s.day]} ${periodLabel}${locLabel} ${weeksLabel}</span>`;
        }).join('');

        html += `<tr>
            <td style="text-align:center;color:var(--text-secondary);">${idx + 1}</td>
            <td>
                <div class="cm-course-name">
                    <span class="cm-color-dot" style="background:${course.color};"></span>
                    ${escapeHtml(course.name)}
                </div>
            </td>
            <td><span class="cm-teacher">${escapeHtml(course.teacher)}</span></td>
            <td><div class="cm-slots-tags">${slotsTags}</div></td>
            <td>
                <div class="cm-actions">
                    <button class="btn btn-xs btn-outline" onclick="openEditCourse('${course.id}')" title="编辑">✏️</button>
                    <button class="btn btn-xs btn-ghost-danger" onclick="deleteCourseFromManager('${course.id}')" title="删除">🗑️</button>
                </div>
            </td>
        </tr>`;
    });

    html += '</tbody></table>';
    listEl.innerHTML = html;
}

function deleteCourseFromManager(courseId) {
    const course = courses.find(c => c.id === courseId);
    if (!course) return;
    if (!confirm(`确定要删除课程「${course.name}」（${course.teacher}）吗？此操作不可恢复。`)) return;
    courses = courses.filter(c => c.id !== courseId);
    saveCoursesToStorage();
    renderSchedule();
    showToast(`已删除「${course.name}」`, 'success');
}

function renderCourseBlocks() {
    document.querySelectorAll('.course-block').forEach(el => el.remove());

    courses.forEach(course => {
        (course.slots || []).forEach((slot, slotIdx) => {
            // 检查当前周是否适用
            if (!isSlotActiveThisWeek(slot)) return;
            // 检查周末
            if ((slot.day === 5 && !settings.showSaturday) || (slot.day === 6 && !settings.showSunday)) return;

            const startCell = document.querySelector(`#scheduleBody td[data-day="${slot.day}"][data-period="${slot.startPeriod}"]`);
            if (!startCell) return;

            const height = slot.duration * settings.cellHeight;
            const block = document.createElement('div');
            block.className = 'course-block';
            block.style.cssText = `background: ${course.color}; height: ${height - 4}px; top: 2px;`;

            const weeksTag = slot.weeks ? `<span class="course-weeks-tag">${slot.weeks}周</span>` : '';
            const slotLabel = course.slots.length > 1 ? ` [${slotIdx + 1}]` : '';

            block.innerHTML = `
                ${weeksTag}
                <div class="course-name">${escapeHtml(course.name)}${slotLabel}</div>
                <div class="course-info">${escapeHtml(slot.location)}</div>
                <div class="course-info">${escapeHtml(course.teacher)}</div>
            `;

            const weeksInfo = slot.weeks ? ` | 第${slot.weeks}周` : '';
            block.title = `${course.name}\n地点：${slot.location}\n老师：${course.teacher}\n时间：第${slot.startPeriod}-${slot.startPeriod + slot.duration - 1}节${weeksInfo}`;
            block.onclick = (e) => { e.stopPropagation(); showCourseDetail(course.id); };
            block.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); showCourseDetail(course.id); };
            startCell.appendChild(block);
        });
    });
}

// ========== 弹窗 ==========
function openModal(id) { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }
document.addEventListener('click', e => { if (e.target.classList.contains('modal-overlay')) e.target.classList.remove('active'); });
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    if (e.key === 'ArrowLeft') changeWeek(-1);
    else if (e.key === 'ArrowRight') changeWeek(1);
});

// ========== Toast ==========
let toastTimer;
function showToast(message, type = '') {
    const toast = document.getElementById('toast');
    toast.textContent = message; toast.className = 'toast ' + type + ' show';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2000);
}

// ========== 颜色 ==========
function getRandomColor() {
    const colors = ['#5cb878', '#f5d650', '#6ecf8a', '#e8b830', '#a8e6c0', '#7ec8a0', '#f0c060', '#8dd4a0', '#e07060', '#c8e898'];
    return colors[Math.floor(Math.random() * colors.length)];
}
function pickColor(el) { document.getElementById('courseColor').value = el.dataset.color; updateColorPresetSelection(); }
function updateColorPresetSelection() {
    const currentColor = document.getElementById('courseColor').value;
    document.querySelectorAll('.color-preset').forEach(el => el.classList.toggle('selected', el.dataset.color === currentColor));
}

// ========== 工具 ==========
function generateId() { return 'course_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9); }
function escapeHtml(str) { const div = document.createElement('div'); div.textContent = str; return div.innerHTML; }
function escapeAttr(str) { return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// ========== 导入导出 ==========
function exportData() {
    const data = { settings, courses, exportTime: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `课程表备份_${new Date().toLocaleDateString('zh-CN')}.json`; a.click();
    URL.revokeObjectURL(a.href); showToast('数据已导出', 'success');
}

function importData() {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.json';
    input.onchange = e => {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
            try {
                const data = JSON.parse(ev.target.result);
                if (data.settings && data.courses) {
                    if (confirm(`即将导入 ${data.courses.length} 门课程和设置，将覆盖当前数据，是否继续？`)) {
                        settings = { ...DEFAULT_SETTINGS, ...data.settings };
                        courses = data.courses;
                        migrateOldData();
                        saveSettingsToStorage(); saveCoursesToStorage();
                        if (settings.semesterStartDate) {
                            const autoWeek = getCurrentSemesterWeek();
                            if (autoWeek >= 1 && autoWeek <= settings.totalWeeks) currentWeek = autoWeek;
                        }
                        applySettingsToUI(); renderSchedule(); showToast('数据已导入', 'success');
                    }
                } else { showToast('无效的备份文件', 'error'); }
            } catch (err) { showToast('文件解析失败', 'error'); }
        };
        reader.readAsText(file);
    };
    input.click();
}

// =====================================================================
//                        日历导出 (ICS格式)
// =====================================================================
function exportCalendar() {
    if (courses.length === 0) {
        showToast('没有课程数据可导出', 'error');
        return;
    }

    const dayNames = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
    let icsLines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//CourseSchedule//CN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:我的课程表',
        'X-WR-TIMEZONE:Asia/Shanghai',
        'BEGIN:VTIMEZONE',
        'TZID:Asia/Shanghai',
        'BEGIN:STANDARD',
        'TZOFFSETFROM:+0800',
        'TZOFFSETTO:+0800',
        'TZNAME:CST',
        'DTSTART:19700101T000000',
        'END:STANDARD',
        'END:VTIMEZONE'
    ];

    // 如果没有设置学期开始日期，使用当前周一作为起始
    let semesterStart;
    if (settings.semesterStartDate) {
        semesterStart = new Date(settings.semesterStartDate + 'T00:00:00');
    } else {
        semesterStart = new Date();
        const dayOfWeek = semesterStart.getDay();
        const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        semesterStart.setDate(semesterStart.getDate() + mondayOffset);
        semesterStart.setHours(0, 0, 0, 0);
    }

    let eventCount = 0;

    courses.forEach(course => {
        (course.slots || []).forEach((slot, slotIdx) => {
            // 解析周次范围，找出连续的周区间
            let weekList = [];
            if (!slot.weeks || !slot.weeks.trim()) {
                for (let w = 1; w <= settings.totalWeeks; w++) weekList.push(w);
            } else {
                const parts = slot.weeks.split(',');
                for (const part of parts) {
                    const trimmed = part.trim();
                    if (trimmed.includes('-')) {
                        const [start, end] = trimmed.split('-').map(Number);
                        if (!isNaN(start) && !isNaN(end)) {
                            for (let w = Math.max(1, start); w <= Math.min(settings.totalWeeks, end); w++) weekList.push(w);
                        }
                    } else {
                        const w = parseInt(trimmed);
                        if (!isNaN(w) && w >= 1 && w <= settings.totalWeeks) weekList.push(w);
                    }
                }
            }

            if (weekList.length === 0) return;

            // 将周列表按连续区间分组
            weekList.sort((a, b) => a - b);
            const ranges = [];
            let rangeStart = weekList[0];
            let rangeEnd = weekList[0];

            for (let i = 1; i < weekList.length; i++) {
                if (weekList[i] === rangeEnd + 1) {
                    rangeEnd = weekList[i];
                } else {
                    ranges.push({ start: rangeStart, end: rangeEnd });
                    rangeStart = weekList[i];
                    rangeEnd = weekList[i];
                }
            }
            ranges.push({ start: rangeStart, end: rangeEnd });

            // 获取时间
            const startTime = getPeriodTime(slot.startPeriod);
            const timeRange = getPeriodTimeRange(slot.startPeriod, slot.startPeriod + slot.duration - 1);
            const endTime = timeRange.split(' - ')[1] || startTime;

            const summary = course.name;
            const location = slot.location || '';
            const description = `教师：${course.teacher}\\n教室：${location || '未指定'}\\n第${slot.startPeriod}-${slot.startPeriod + slot.duration - 1}节`;

            // 为每个连续区间生成一个VEVENT
            ranges.forEach((range, rangeIdx) => {
                // 计算第一周的日期
                const firstDate = new Date(semesterStart);
                firstDate.setDate(firstDate.getDate() + (range.start - 1) * 7 + slot.day);

                const dateStr = formatICSDate(firstDate);
                const startDateStr = dateStr + 'T' + startTime.replace(':', '') + '00';
                const endDateStr = dateStr + 'T' + endTime.replace(':', '') + '00';

                // 计算最后一周的日期
                const lastDate = new Date(semesterStart);
                lastDate.setDate(lastDate.getDate() + (range.end - 1) * 7 + slot.day);
                const untilDateStr = formatICSDate(lastDate) + 'T235959Z';

                const uid = `${course.id}_s${slotIdx}_r${rangeIdx}`;

                icsLines.push('BEGIN:VEVENT');
                icsLines.push(`UID:${uid}@courseschedule`);
                icsLines.push(`DTSTART;TZID=Asia/Shanghai:${startDateStr}`);
                icsLines.push(`DTEND;TZID=Asia/Shanghai:${endDateStr}`);
                icsLines.push(`SUMMARY:${summary}`);
                if (location) icsLines.push(`LOCATION:${location}`);
                icsLines.push(`DESCRIPTION:${description}`);

                if (range.start === range.end) {
                    // 单周，不需要RRULE
                } else {
                    icsLines.push(`RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=${dayNames[slot.day]};UNTIL=${untilDateStr}`);
                }

                icsLines.push('END:VEVENT');
                eventCount++;
            });
        });
    });

    icsLines.push('END:VCALENDAR');

    const icsContent = icsLines.join('\r\n');
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `课程表日历_${new Date().toLocaleDateString('zh-CN')}.ics`;
    a.click();
    URL.revokeObjectURL(a.href);

    showToast(`已导出 ${eventCount} 个日历事件，可导入到 Google/Apple/Outlook 日历`, 'success');
}

function formatICSDate(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}${mm}${dd}`;
}

// =====================================================================
//                        文件导入与文字解析
// =====================================================================

function openFileImport() {
    document.getElementById('fileStep1').style.display = 'block';
    document.getElementById('fileStep2').style.display = 'none';
    document.getElementById('fileImportInput').value = '';
    document.getElementById('fileTextInput').value = '';
    parsedCourses = [];
    openModal('fileImportModal');
}

function backToFileStep1() {
    document.getElementById('fileStep1').style.display = 'block';
    document.getElementById('fileStep2').style.display = 'none';
}

// 处理文件导入（Excel / TXT）
function handleImportFile(input) {
    const file = input.files[0];
    if (!file) return;

    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'txt') {
        handleTxtFile(file);
    } else if (ext === 'xlsx' || ext === 'xls') {
        handleExcelFile(file);
    } else {
        showToast('不支持的文件格式，请选择 .xlsx、.xls 或 .txt 文件', 'error');
    }
}

// 处理 TXT 文件
function handleTxtFile(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result.trim();
        if (!text) {
            showToast('文件内容为空', 'error');
            return;
        }
        document.getElementById('fileTextInput').value = text;
        showToast('成功读取文件，正在自动解析...', 'success');
        setTimeout(() => parseAndImportText(), 300);
    };
    reader.onerror = function() {
        showToast('文件读取失败', 'error');
    };
    reader.readAsText(file, 'UTF-8');
}

// 处理 Excel 文件
function handleExcelFile(file) {
    // 检查 SheetJS 是否加载
    if (typeof XLSX === 'undefined') {
        showToast('Excel解析库加载失败，请检查网络连接后刷新页面', 'error');
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            showToast('正在解析Excel文件...', 'success');
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });

            // 读取所有sheet的文字内容
            let fullText = '';
            const sheetNames = workbook.SheetNames;

            for (const sheetName of sheetNames) {
                const sheet = workbook.Sheets[sheetName];
                // 先尝试将sheet转为CSV格式文本
                const csvText = XLSX.utils.sheet_to_csv(sheet, { header: 1, defval: '' });
                fullText += (fullText ? '\n' : '') + csvText;
            }

            fullText = fullText.trim();
            if (!fullText) {
                showToast('Excel文件中未读取到内容', 'error');
                return;
            }

            document.getElementById('fileTextInput').value = fullText;
            showToast(`成功读取 ${sheetNames.length} 个工作表，正在自动解析...`, 'success');
            setTimeout(() => parseAndImportText(), 300);
        } catch (err) {
            console.error('Excel解析错误:', err);
            showToast('Excel解析失败：' + (err.message || '未知错误') + '，请尝试粘贴文字', 'error');
        }
    };
    reader.onerror = function() {
        showToast('文件读取失败', 'error');
    };
    reader.readAsArrayBuffer(file);
}

// 核心解析函数：从文字中识别课程
function parseAndImportText() {
    const rawText = document.getElementById('fileTextInput').value.trim();
    if (!rawText) { 
        showToast('请先上传文件提取内容，或手动粘贴课程表文字内容', 'error'); 
        return; 
    }

    parsedCourses = parseCourseText(rawText);

    if (parsedCourses.length === 0) {
        showToast('未能识别到课程信息，请检查文字格式。支持：单行格式 或 多行块格式（时段标题+课程名/教室/周次/教师各一行）', 'error');
        return;
    }

    // 检查是否有课程缺少星期信息（day=0），提示用户
    const hasDefaultDay = parsedCourses.some(c => c.slots.some(s => s.day === 0));
    const skippedCount = parsedCourses._skippedNoPeriod || 0;

    if (hasDefaultDay) {
        let msg = '未识别到星期信息，已默认设为周一，导入后可逐个编辑修改';
        if (skippedCount > 0) msg += `（${skippedCount}条记录因缺少时段标题已跳过）`;
        showToast(msg, 'success');
    } else if (skippedCount > 0) {
        showToast(`解析成功！${skippedCount}条记录因缺少时段标题已跳过`, 'success');
    }

    // 显示预览
    document.getElementById('fileStep1').style.display = 'none';
    document.getElementById('fileStep2').style.display = 'block';
    document.getElementById('parsedCount').textContent = parsedCourses.length;

    let totalSlots = 0;
    parsedCourses.forEach(c => totalSlots += c.slots.length);
    document.getElementById('parsedSlotCount').textContent = totalSlots;

    renderParsedPreview();
}

function renderParsedPreview() {
    const container = document.getElementById('parsedPreview');
    const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    let html = '';

    parsedCourses.forEach((course, ci) => {
        const slotsHtml = course.slots.map(s => {
            const weeksLabel = s.weeks ? `第${s.weeks}周` : '全部周次';
            return `<div class="parsed-slot">
                ▸ ${dayNames[s.day]} 第${s.startPeriod}-${s.startPeriod + s.duration - 1}节 | ${escapeHtml(s.location) || '未设教室'} | ${weeksLabel}
            </div>`;
        }).join('');

        html += `<div class="parsed-course-group">
            <div class="parsed-course-name">
                <span class="color-dot" style="background:${course.color}"></span>
                ${escapeHtml(course.name)} — ${escapeHtml(course.teacher)}
            </div>
            ${slotsHtml}
        </div>`;
    });

    container.innerHTML = html;
}

// 覆盖导入
function clearAllAndImport() {
    if (!confirm(`将清空现有 ${courses.length} 门课程，替换为识别的 ${parsedCourses.length} 门课程，确认？`)) return;
    courses = parsedCourses.map(c => ({
        id: generateId(),
        name: c.name,
        teacher: c.teacher,
        color: c.color,
        slots: c.slots
    }));
    saveCoursesToStorage();
    closeModal('fileImportModal');
    renderSchedule();
    showToast(`成功导入 ${courses.length} 门课程`, 'success');
}

// 合并导入
function mergeAndImport() {
    if (!confirm(`将识别的 ${parsedCourses.length} 门课程追加到现有课程表中，确认？`)) return;

    parsedCourses.forEach(pc => {
        // 检查是否已存在同名课程
        const existing = courses.find(c => c.name === pc.name && c.teacher === pc.teacher);
        if (existing) {
            // 追加时间段
            pc.slots.forEach(s => {
                const dup = existing.slots.find(es =>
                    es.day === s.day && es.startPeriod === s.startPeriod && es.duration === s.duration && es.weeks === s.weeks
                );
                if (!dup) existing.slots.push(s);
            });
        } else {
            courses.push({
                id: generateId(),
                name: pc.name,
                teacher: pc.teacher,
                color: pc.color,
                slots: pc.slots
            });
        }
    });

    saveCoursesToStorage();
    closeModal('fileImportModal');
    renderSchedule();
    showToast(`成功合并导入 ${parsedCourses.length} 门课程`, 'success');
}

// ========== 文字解析引擎 ==========
function parseCourseText(rawText) {
    const courseMap = {}; // key: "课程名|教师" -> { name, teacher, color, slots: [] }

    // 星期映射
    const dayMap = {
        '周一': 0, '星期一': 0, '周1': 0,
        '周二': 1, '星期二': 1, '周2': 1,
        '周三': 2, '星期三': 2, '周3': 2,
        '周四': 3, '星期四': 3, '周4': 3,
        '周五': 4, '星期五': 4, '周5': 4,
        '周六': 5, '星期六': 5, '周6': 5,
        '周日': 6, '星期日': 6, '周7': 6, '周天': 6
    };

    const colors = ['#5cb878', '#f5d650', '#6ecf8a', '#e8b830', '#a8e6c0', '#7ec8a0', '#f0c060', '#8dd4a0', '#e07060', '#c8e898'];
    let colorIdx = 0;

    // 策略1：先尝试按单行格式解析（每行一个时间段，含星期）
    const lines = rawText.split(/[\n\r]+/).map(l => l.trim()).filter(l => l.length > 2);
    const singleLineResults = [];

    for (const line of lines) {
        const parsed = parseOneLine(line, dayMap);
        if (parsed) {
            singleLineResults.push(parsed);
        }
    }

    if (singleLineResults.length > 0) {
        for (const parsed of singleLineResults) {
            addToCourseMap(courseMap, parsed, colors, colorIdx);
            colorIdx++;
        }
        return Object.values(courseMap);
    }

    // 策略2：尝试表格格式解析（适用于Excel/TXT导出的表格文本，含星期）
    const tableResults = parseTableFormat(rawText, dayMap, colors);
    if (tableResults.length > 0) return tableResults;

    // 策略3：尝试多行块格式解析（课程名/教室/周次/教师 各占一行，含时段标题如"上午3-4节"）
    return parseMultiLineBlockFormat(rawText, dayMap, colors);
}

// 表格格式解析：将表格碎片化文本重组成课程
function parseTableFormat(rawText, dayMap, colors) {
    const courseMap = {};
    let colorIdx = 0;

    // 按行分割
    const lines = rawText.split(/[\n\r]+/).map(l => l.trim()).filter(l => l.length > 1);

    // 策略：将所有文本合并，然后用更灵活的方式搜索模式
    const fullText = lines.join(' ');

    // 查找所有包含星期的片段，然后提取上下文
    const dayPatterns = Object.keys(dayMap).sort((a, b) => b.length - a.length); // 长匹配优先
    const allMatches = [];

    for (const dayKey of dayPatterns) {
        let searchFrom = 0;
        while (true) {
            const idx = fullText.indexOf(dayKey, searchFrom);
            if (idx === -1) break;

            // 向前查找课程名和教师（最多往前找50个字符）
            const before = fullText.substring(Math.max(0, idx - 80), idx).trim();
            // 向后查找节次、教室、周次（最多往后找80个字符）
            const after = fullText.substring(idx + dayKey.length, Math.min(fullText.length, idx + dayKey.length + 100)).trim();

            allMatches.push({
                day: dayMap[dayKey],
                dayKey: dayKey,
                idx: idx,
                before: before,
                after: after
            });

            searchFrom = idx + dayKey.length;
        }
    }

    // 按位置排序
    allMatches.sort((a, b) => a.idx - b.idx);

    // 解析每个匹配
    const parsedResults = [];
    for (const match of allMatches) {
        const combined = match.before + ' ' + match.dayKey + ' ' + match.after;
        const parsed = parseOneLineFlexible(combined, match.dayKey, match.day, dayMap);
        if (parsed) {
            parsedResults.push(parsed);
        }
    }

    // 去重：相同课程+教师+星期+节次+教室+周次的合并
    const seen = new Set();
    const uniqueResults = [];
    for (const r of parsedResults) {
        const key = `${r.name}|${r.teacher}|${r.day}|${r.startPeriod}|${r.duration}|${r.location}|${r.weeks}`;
        if (!seen.has(key)) {
            seen.add(key);
            uniqueResults.push(r);
        }
    }

    for (const parsed of uniqueResults) {
        addToCourseMap(courseMap, parsed, colors, colorIdx);
        colorIdx++;
    }

    return Object.values(courseMap);
}

// ========== 多行块格式解析 ==========
// 格式示例：
//   上午3-4节
//   随机过程          ← 课程名
//   3405              ← 教室
//   3-14周            ← 周次
//   陈尧              ← 教师
//   数理统计
//   3305
//   1-12周
//   魏代俊
function parseMultiLineBlockFormat(rawText, dayMap, colors) {
    const courseMap = {};
    let colorIdx = 0;

    // 时段标题映射（上午/下午/晚上 X-Y节 → 节次范围）
    const timeBlockPattern = /(上午|下午|晚上|早上|中午)\s*(\d+)\s*[-–—]\s*(\d+)\s*节/;
    const lines = rawText.split(/[\n\r]+/).map(l => l.trim()).filter(l => l.length > 0);

    let currentPeriodStart = null;
    let currentPeriodEnd = null;
    // 如果整个文本没有任何星期信息，无法确定day，默认留空让用户选择
    let hasDayInfo = false;
    let skippedNoPeriod = 0;

    // 第一遍：检查是否有星期信息
    for (const line of lines) {
        if (dayMap[line] || line.match(/(周一|周二|周三|周四|周五|周六|周日|星期一|星期二|星期三|星期四|星期五|星期六|星期日)/)) {
            hasDayInfo = true;
            break;
        }
    }

    // 遍历行，寻找课程条目块
    let i = 0;
    const courseEntries = []; // { name, location, weeks, teacher, periodStart, periodEnd, day }

    while (i < lines.length) {
        const line = lines[i];

        // 检查是否是时段标题
        const timeMatch = line.match(timeBlockPattern);
        if (timeMatch) {
            currentPeriodStart = parseInt(timeMatch[2]);
            currentPeriodEnd = parseInt(timeMatch[3]);
            i++;
            continue;
        }

        // 检查是否是星期标题
        const dayVal = dayMap[line];
        if (dayVal !== undefined) {
            i++;
            continue;
        }

        // 尝试识别课程条目：需要连续的4行（课程名、教室、周次、教师）
        // 或者3行（课程名、教室、教师，无周次）
        if (i + 2 < lines.length) {
            const line1 = lines[i];       // 候选：课程名
            const line2 = lines[i + 1];   // 候选：教室
            const line3 = lines[i + 2];   // 候选：周次 或 教师

            // 教室格式：通常是数字+可选字母（如3405, 3500A）
            const isLocation = /^[\dA-Za-z]+$/.test(line2) && line2.length >= 3;
            // 周次格式：数字-数字周 或 数字周
            const isWeeks = /^\d+[-–—]\d+周?$/.test(line3) || /^\d+周?$/.test(line3);
            // 教师格式：中文名2-4字
            const isTeacher = /^[\u4e00-\u9fa5]{2,4}$/;
            // 课程名格式：以中文开头，至少2字符，不全是数字
            const isCourseName = /^[\u4e00-\u9fa5a-zA-Z]/.test(line1) && line1.length >= 2 && !/^\d+$/.test(line1);

            if (isCourseName && isLocation) {
                if (currentPeriodStart === null) {
                    // 没有时段信息，跳过
                    skippedNoPeriod++;
                    i++;
                    continue;
                }

                const courseName = line1;
                const location = line2;
                let weeks = '';
                let teacher = '';
                let skipLines = 3; // 默认跳过3行

                if (isWeeks) {
                    weeks = line3.replace('周', '');
                    // 检查第4行是否是教师
                    if (i + 3 < lines.length && isTeacher.test(lines[i + 3])) {
                        teacher = lines[i + 3];
                        skipLines = 4;
                    } else {
                        // 第3行是周次，但没有教师行，跳过这个课程
                        i++;
                        continue;
                    }
                } else if (isTeacher.test(line3)) {
                    teacher = line3;
                    skipLines = 3;
                } else {
                    // 第3行既不是周次也不是教师，跳过
                    i++;
                    continue;
                }

                courseEntries.push({
                    name: courseName,
                    location: location,
                    weeks: weeks,
                    teacher: teacher,
                    periodStart: currentPeriodStart,
                    periodEnd: currentPeriodEnd,
                    day: -1 // 未知星期
                });

                i += skipLines;
                continue;
            }
        }

        i++;
    }

    if (courseEntries.length === 0) {
        // 返回空数组，让调用者知道没有解析到任何课程
        // 把skippedNoPeriod信息通过特殊方式传递
        return [];
    }

    // 将条目转换为课程map
    for (const entry of courseEntries) {
        const key = `${entry.name}|${entry.teacher}`;
        if (!courseMap[key]) {
            courseMap[key] = {
                name: entry.name,
                teacher: entry.teacher,
                color: colors[colorIdx % colors.length],
                slots: [],
                _noDay: entry.day === -1
            };
            colorIdx++;
        }

        const duration = (entry.periodEnd || entry.periodStart) - entry.periodStart + 1;
        courseMap[key].slots.push({
            day: entry.day,
            startPeriod: entry.periodStart,
            duration: duration,
            location: entry.location,
            weeks: entry.weeks
        });
    }

    // 检查是否所有课程都缺少星期信息
    const allNoDay = Object.values(courseMap).every(c => c._noDay);
    if (allNoDay) {
        for (const key in courseMap) {
            courseMap[key].slots.forEach(s => { if (s.day === -1) s.day = 0; });
            delete courseMap[key]._noDay;
        }
    }

    // 将 skippedNoPeriod 存储到结果中以便提示
    const result = Object.values(courseMap);
    if (skippedNoPeriod > 0 && result.length > 0) {
        result._skippedNoPeriod = skippedNoPeriod;
    }

    return result;
}

// 灵活解析：从一段包含课程信息的文本中提取
function parseOneLineFlexible(text, dayKey, day, dayMap) {
    // 在文本中找到星期关键词的位置
    const dayIdx = text.indexOf(dayKey);
    if (dayIdx === -1) return null;

    const beforeDay = text.substring(0, dayIdx).trim();
    const afterDay = text.substring(dayIdx + dayKey.length).trim();

    // 解析节次
    const periodMatch = afterDay.match(/(\d+)\s*[-–—]\s*(\d+)\s*节/);
    if (!periodMatch) return null;

    const startPeriod = parseInt(periodMatch[1]);
    const endPeriod = parseInt(periodMatch[2]);
    const duration = endPeriod - startPeriod + 1;

    // 去掉节次部分
    let remaining = afterDay.replace(periodMatch[0], '').trim();

    // 解析周次
    let weeks = '';
    const weekMatch = remaining.match(/(\d+)\s*[-–—]\s*(\d+)\s*周/);
    if (weekMatch) {
        weeks = `${weekMatch[1]}-${weekMatch[2]}`;
        remaining = remaining.replace(weekMatch[0], '').trim();
    }

    // 剩余部分是教室（去掉"周"、"教室"等字）
    let location = remaining.replace(/周|教室/g, '').trim();
    location = location.replace(/\s+/g, ' ').trim();

    // 解析课程名和教师（星期前部分）
    const nameTeacherParts = beforeDay.split(/\s+/);
    let courseName = '', teacherName = '';
    if (nameTeacherParts.length >= 2) {
        teacherName = nameTeacherParts.pop();
        courseName = nameTeacherParts.join(' ');
    } else if (nameTeacherParts.length === 1) {
        courseName = nameTeacherParts[0];
        teacherName = '';
    } else {
        return null;
    }

    // 过滤掉明显不是课程名/教师的内容
    if (/^\d/.test(courseName) || /^\d/.test(teacherName)) return null;
    if (courseName.length < 2 && teacherName.length < 2) return null;

    return { name: courseName, teacher: teacherName, day, startPeriod, duration, location, weeks };
}

function addToCourseMap(courseMap, parsed, colors, colorIdx) {
    const key = `${parsed.name}|${parsed.teacher}`;
    if (!courseMap[key]) {
        courseMap[key] = {
            name: parsed.name,
            teacher: parsed.teacher,
            color: colors[colorIdx % colors.length],
            slots: []
        };
    }

    // 检查重复slot
    const dup = courseMap[key].slots.find(s =>
        s.day === parsed.day &&
        s.startPeriod === parsed.startPeriod &&
        s.duration === parsed.duration &&
        s.location === parsed.location &&
        s.weeks === parsed.weeks
    );
    if (!dup) {
        courseMap[key].slots.push({
            day: parsed.day,
            startPeriod: parsed.startPeriod,
            duration: parsed.duration,
            location: parsed.location,
            weeks: parsed.weeks
        });
    }
}

function parseOneLine(line, dayMap) {
    // 先提取星期
    let day = -1;
    let dayMatch = null;
    // 长匹配优先，避免"周一"匹配到"周一"后又匹配"周1"
    const sortedDayKeys = Object.keys(dayMap).sort((a, b) => b.length - a.length);
    for (const key of sortedDayKeys) {
        const idx = line.indexOf(key);
        if (idx !== -1 && (dayMatch === null || idx < dayMatch.idx)) {
            dayMatch = { key, val: dayMap[key], idx };
        }
    }
    if (!dayMatch) return null;
    day = dayMatch.val;

    // 星期前面的部分是 "课程名 教师名"
    const beforeDay = line.substring(0, dayMatch.idx).trim();
    // 星期后面的部分是 "节次 教室 周次" 等
    const afterDay = line.substring(dayMatch.idx + dayMatch.key.length).trim();

    // 解析课程名和教师（星期前部分）
    const nameTeacherParts = beforeDay.split(/\s+/);
    let courseName = '', teacherName = '';
    if (nameTeacherParts.length >= 2) {
        teacherName = nameTeacherParts.pop();
        courseName = nameTeacherParts.join(' ');
    } else if (nameTeacherParts.length === 1) {
        courseName = nameTeacherParts[0];
        teacherName = '';
    } else {
        return null;
    }

    // 解析节次（星期后部分）
    const periodMatch = afterDay.match(/(\d+)\s*[-–—]\s*(\d+)\s*节/);
    if (!periodMatch) return null;
    const startPeriod = parseInt(periodMatch[1]);
    const endPeriod = parseInt(periodMatch[2]);
    const duration = endPeriod - startPeriod + 1;

    // 去掉节次部分
    let remaining = afterDay.replace(periodMatch[0], '').trim();

    // 解析周次
    let weeks = '';
    const weekMatch = remaining.match(/(\d+)\s*[-–—]\s*(\d+)\s*周/);
    if (weekMatch) {
        weeks = `${weekMatch[1]}-${weekMatch[2]}`;
        remaining = remaining.replace(weekMatch[0], '').trim();
    }

    // 剩余部分是教室
    let location = remaining.replace(/周|教室/g, '').trim();
    // 去掉末尾可能的杂项
    location = location.replace(/\s+/g, ' ').trim();

    return { name: courseName, teacher: teacherName, day, startPeriod, duration, location, weeks };
}

// ========== 启动 ==========
document.addEventListener('DOMContentLoaded', () => {
    init();
    const colorInput = document.getElementById('courseColor');
    if (colorInput) colorInput.addEventListener('input', updateColorPresetSelection);
});

let resizeDebounce;
window.addEventListener('resize', () => {
    clearTimeout(resizeDebounce);
    resizeDebounce = setTimeout(renderCourseBlocks, 150);
});
