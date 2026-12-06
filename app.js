(() => {
  'use strict';

  const STORAGE_KEY = 'thuytinh_hydration_v1';
  const VI_DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const VI_FULL_DAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  const DEFAULT_STATE = {
    theme: 'light',
    profile: {
      weightKg: 60,
      activityBonus: 0,
      weatherBonus: 0,
      goalMl: 2100
    },
    reminder: {
      enabled: true,
      intervalMinutes: 45,
      quietEnabled: true,
      quietStart: '22:30',
      quietEnd: '07:00',
      soundEnabled: true,
      nextReminderAt: null
    },
    history: {}
  };

  let state = loadState();
  let swRegistration = null;
  let deferredInstallPrompt = null;
  let toastTimer = null;
  let audioCtx = null;

  const els = {
    todayDateLabel: document.getElementById('todayDateLabel'),
    installPwaBtn: document.getElementById('installPwaBtn'),
    openGoalModalBtn: document.getElementById('openGoalModalBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIcon: document.getElementById('themeIcon'),
    reminderBanner: document.getElementById('reminderBanner'),
    bannerTitle: document.getElementById('bannerTitle'),
    bannerMessage: document.getElementById('bannerMessage'),
    bannerDrinkBtn: document.getElementById('bannerDrinkBtn'),
    bannerSnoozeBtn: document.getElementById('bannerSnoozeBtn'),
    bannerDismissBtn: document.getElementById('bannerDismissBtn'),
    goalStatusPill: document.getElementById('goalStatusPill'),
    liquidLevelGroup: document.getElementById('liquidLevelGroup'),
    vesselPercentText: document.getElementById('vesselPercentText'),
    currentIntakeText: document.getElementById('currentIntakeText'),
    goalIntakeText: document.getElementById('goalIntakeText'),
    remainingText: document.getElementById('remainingText'),
    goalProgressBar: document.getElementById('goalProgressBar'),
    goalProgressFill: document.getElementById('goalProgressFill'),
    customAddForm: document.getElementById('customAddForm'),
    customMlInput: document.getElementById('customMlInput'),
    undoBtn: document.getElementById('undoBtn'),
    reminderStatePill: document.getElementById('reminderStatePill'),
    countdownDisplay: document.getElementById('countdownDisplay'),
    nextReminderMeta: document.getElementById('nextReminderMeta'),
    reminderEnabledToggle: document.getElementById('reminderEnabledToggle'),
    intervalChips: document.getElementById('intervalChips'),
    quietEnabledToggle: document.getElementById('quietEnabledToggle'),
    quietTimeRow: document.getElementById('quietTimeRow'),
    quietStartInput: document.getElementById('quietStartInput'),
    quietEndInput: document.getElementById('quietEndInput'),
    soundEnabledToggle: document.getElementById('soundEnabledToggle'),
    requestNotifBtn: document.getElementById('requestNotifBtn'),
    testReminderBtn: document.getElementById('testReminderBtn'),
    currentStreakVal: document.getElementById('currentStreakVal'),
    bestStreakVal: document.getElementById('bestStreakVal'),
    avg7DayVal: document.getElementById('avg7DayVal'),
    profileSummaryText: document.getElementById('profileSummaryText'),
    editProfileInlineBtn: document.getElementById('editProfileInlineBtn'),
    weekGoalCountPill: document.getElementById('weekGoalCountPill'),
    historyChartSvg: document.getElementById('historyChartSvg'),
    chartDetailBar: document.getElementById('chartDetailBar'),
    chartDetailValue: document.getElementById('chartDetailValue'),
    todayLogCountPill: document.getElementById('todayLogCountPill'),
    todayLogList: document.getElementById('todayLogList'),
    todayLogEmpty: document.getElementById('todayLogEmpty'),
    goalModal: document.getElementById('goalModal'),
    closeGoalModalBtn: document.getElementById('closeGoalModalBtn'),
    weightRangeInput: document.getElementById('weightRangeInput'),
    weightNumberInput: document.getElementById('weightNumberInput'),
    weightReadout: document.getElementById('weightReadout'),
    activitySelect: document.getElementById('activitySelect'),
    weatherSelect: document.getElementById('weatherSelect'),
    formulaBreakdownText: document.getElementById('formulaBreakdownText'),
    recommendedGoalText: document.getElementById('recommendedGoalText'),
    manualGoalInput: document.getElementById('manualGoalInput'),
    useRecommendedBtn: document.getElementById('useRecommendedBtn'),
    saveGoalBtn: document.getElementById('saveGoalBtn'),
    toastEl: document.getElementById('toastEl')
  };

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatLocalDateKey(date = new Date()) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function formatNumberVi(n) {
    return Math.round(n).toLocaleString('vi-VN');
  }

  function formatTimeHm(timestamp) {
    const d = new Date(timestamp);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function loadState() {
    const base = cloneDefaults();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        profile: { ...base.profile, ...(parsed.profile || {}) },
        reminder: { ...base.reminder, ...(parsed.reminder || {}) },
        history: parsed.history && typeof parsed.history === 'object' ? parsed.history : {}
      };
    } catch {
      return base;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  function getDayRecord(dateKey) {
    if (!state.history[dateKey]) {
      state.history[dateKey] = {
        goalMl: state.profile.goalMl,
        entries: []
      };
    }
    if (!Array.isArray(state.history[dateKey].entries)) {
      state.history[dateKey].entries = [];
    }
    return state.history[dateKey];
  }

  function getDayTotal(dateKey) {
    const rec = state.history[dateKey];
    if (!rec || !Array.isArray(rec.entries)) return 0;
    return rec.entries.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }

  function getDayGoal(dateKey) {
    const rec = state.history[dateKey];
    if (rec && Number(rec.goalMl) > 0) return Number(rec.goalMl);
    return state.profile.goalMl;
  }

  function calculateRecommendedGoal(weightKg, activityBonus, weatherBonus) {
    const raw = weightKg * 35 + activityBonus + weatherBonus;
    return Math.max(800, Math.min(6000, Math.round(raw / 50) * 50));
  }

  function parseHmToMinutes(hmStr) {
    const parts = String(hmStr || '00:00').split(':');
    const h = Number(parts[0]) || 0;
    const m = Number(parts[1]) || 0;
    return h * 60 + m;
  }

  function isTimeInQuietHours(date, startHm, endHm) {
    const cur = date.getHours() * 60 + date.getMinutes();
    const start = parseHmToMinutes(startHm);
    const end = parseHmToMinutes(endHm);
    if (start === end) return false;
    if (start < end) {
      return cur >= start && cur < end;
    }
    // Overnight window, e.g., 22:30 -> 07:00
    return cur >= start || cur < end;
  }

  function getQuietEndTimestamp(now, startHm, endHm) {
    const endMin = parseHmToMinutes(endHm);
    const endHour = Math.floor(endMin / 60);
    const endMinute = endMin % 60;
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHour, endMinute, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    return target.getTime();
  }

  function scheduleNextReminder(customDelayMs) {
    const now = Date.now();
    const delayMs = typeof customDelayMs === 'number'
      ? customDelayMs
      : state.reminder.intervalMinutes * 60 * 1000;
    let target = now + delayMs;
    if (state.reminder.quietEnabled) {
      const targetDate = new Date(target);
      if (isTimeInQuietHours(targetDate, state.reminder.quietStart, state.reminder.quietEnd)) {
        target = getQuietEndTimestamp(targetDate, state.reminder.quietStart, state.reminder.quietEnd);
      }
    }
    state.reminder.nextReminderAt = target;
    saveState();
  }

  function addWater(amount, sourceLabel = 'Bấm nhanh') {
    const ml = Math.round(Number(amount));
    if (!Number.isFinite(ml) || ml < 10 || ml > 5000) {
      showToast('Vui lòng nhập lượng nước hợp lệ (10 – 5.000 ml)');
      return;
    }
    const todayKey = formatLocalDateKey();
    const rec = getDayRecord(todayKey);
    rec.goalMl = state.profile.goalMl;
    rec.entries.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      amount: ml,
      source: sourceLabel,
      ts: Date.now()
    });

    if (state.reminder.enabled) {
      scheduleNextReminder();
    } else {
      saveState();
    }

    els.reminderBanner.classList.add('hidden');
    renderAll();
    showToast(`Đã ghi nhận +${formatNumberVi(ml)} ml nước`);
  }

  function undoLastWater() {
    const todayKey = formatLocalDateKey();
    const rec = getDayRecord(todayKey);
    if (rec.entries.length === 0) return;
    const removed = rec.entries.pop();
    saveState();
    renderAll();
    showToast(`Đã hoàn tác -${formatNumberVi(removed.amount)} ml`);
  }

  function deleteWaterEntry(entryId) {
    const todayKey = formatLocalDateKey();
    const rec = getDayRecord(todayKey);
    const idx = rec.entries.findIndex((item) => item.id === entryId);
    if (idx === -1) return;
    const [removed] = rec.entries.splice(idx, 1);
    saveState();
    renderAll();
    showToast(`Đã xoá mục ${formatNumberVi(removed.amount)} ml`);
  }

  function computeStreaks() {
    const today = new Date();
    const todayKey = formatLocalDateKey(today);
    const todayMet = getDayTotal(todayKey) >= getDayGoal(todayKey);

    let currentStreak = 0;
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!todayMet) {
      cursor.setDate(cursor.getDate() - 1);
    }

    while (true) {
      const k = formatLocalDateKey(cursor);
      const total = getDayTotal(k);
      if (total > 0 && total >= getDayGoal(k)) {
        currentStreak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    // Best streak across recorded dates
    const keys = Object.keys(state.history).sort();
    let bestStreak = currentStreak;
    let running = 0;
    let prevDate = null;

    for (const k of keys) {
      const met = getDayTotal(k) >= getDayGoal(k);
      const parts = k.split('-').map(Number);
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      if (met) {
        if (prevDate) {
          const diffDays = Math.round((d - prevDate) / 86400000);
          running = diffDays === 1 ? running + 1 : 1;
        } else {
          running = 1;
        }
        if (running > bestStreak) bestStreak = running;
        prevDate = d;
      } else {
        running = 0;
        prevDate = null;
      }
    }

    return { currentStreak, bestStreak };
  }

  function getLast7DaysData() {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = formatLocalDateKey(d);
      const total = getDayTotal(key);
      const goal = getDayGoal(key);
      days.push({
        key,
        shortLabel: VI_DAYS[d.getDay()],
        dateLabel: `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`,
        total,
        goal,
        pct: goal > 0 ? Math.round((total / goal) * 100) : 0,
        isToday: i === 0
      });
    }
    return days;
  }

  function renderHeader() {
    const now = new Date();
    const dayName = VI_FULL_DAYS[now.getDay()];
    els.todayDateLabel.textContent = `${dayName}, ${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()}`;
    document.documentElement.setAttribute('data-theme', state.theme);
    els.themeIcon.innerHTML = state.theme === 'dark'
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'
      : '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>';
  }

  function renderHero() {
    const todayKey = formatLocalDateKey();
    const rec = getDayRecord(todayKey);
    rec.goalMl = state.profile.goalMl;
    const total = getDayTotal(todayKey);
    const goal = state.profile.goalMl;
    const pct = goal > 0 ? Math.round((total / goal) * 100) : 0;
    const clampedPct = Math.max(0, Math.min(100, pct));

    els.currentIntakeText.textContent = `${formatNumberVi(total)} ml`;
    els.goalIntakeText.textContent = `/ ${formatNumberVi(goal)} ml`;
    els.vesselPercentText.textContent = `${pct}%`;

    const remaining = Math.max(0, goal - total);
    if (remaining === 0) {
      els.remainingText.textContent = `Đã hoàn thành mục tiêu hôm nay (vượt ${formatNumberVi(total - goal)} ml)`;
      els.goalStatusPill.textContent = 'Đạt mục tiêu';
      els.goalStatusPill.className = 'status-pill is-done';
      els.goalProgressFill.classList.add('is-done');
    } else {
      els.remainingText.textContent = `Còn thiếu ${formatNumberVi(remaining)} ml để đạt mục tiêu hôm nay`;
      els.goalStatusPill.textContent = `${pct}% mục tiêu`;
      els.goalStatusPill.className = 'status-pill is-active';
      els.goalProgressFill.classList.remove('is-done');
    }

    els.goalProgressFill.style.width = `${clampedPct}%`;
    els.goalProgressBar.setAttribute('aria-valuenow', String(clampedPct));

    // Vessel liquid translation: y=208 is empty (0%), y=24 is full (100%)
    const yOffset = Math.round(208 - (clampedPct / 100) * 184);
    els.liquidLevelGroup.setAttribute('transform', `translate(0, ${yOffset})`);

    els.undoBtn.disabled = rec.entries.length === 0;
  }

  function renderTodayLog() {
    const todayKey = formatLocalDateKey();
    const entries = getDayRecord(todayKey).entries;
    els.todayLogCountPill.textContent = `${entries.length} lần`;

    if (entries.length === 0) {
      els.todayLogList.innerHTML = '';
      els.todayLogList.classList.add('hidden');
      els.todayLogEmpty.classList.remove('hidden');
      return;
    }

    els.todayLogEmpty.classList.add('hidden');
    els.todayLogList.classList.remove('hidden');

    const sorted = [...entries].sort((a, b) => b.ts - a.ts);
    els.todayLogList.innerHTML = sorted
      .map(
        (item) => `
        <li class="log-item">
          <div class="log-item-main">
            <span class="log-time">${formatTimeHm(item.ts)}</span>
            <div>
              <div class="log-amount">+${formatNumberVi(item.amount)} ml</div>
              <div class="log-source">${escapeHtml(item.source || 'Uống nước')}</div>
            </div>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-delete-id="${escapeHtml(item.id)}" aria-label="Xoá mục ${formatNumberVi(item.amount)} ml">Xoá</button>
        </li>`
      )
      .join('');
  }

  function renderStatsAndProfile() {
    const { currentStreak, bestStreak } = computeStreaks();
    const days = getLast7DaysData();
    const avg = Math.round(days.reduce((s, d) => s + d.total, 0) / days.length);

    els.currentStreakVal.textContent = `${currentStreak} ngày`;
    els.bestStreakVal.textContent = `${bestStreak} ngày`;
    els.avg7DayVal.textContent = `${formatNumberVi(avg)} ml`;

    const activityText = state.profile.activityBonus === 600
      ? 'Năng động'
      : state.profile.activityBonus === 300
        ? 'Vận động vừa'
        : 'Ít vận động';
    els.profileSummaryText.textContent = `${state.profile.weightKg} kg · ${activityText} · Mục tiêu ${formatNumberVi(state.profile.goalMl)} ml/ngày`;
  }

  function renderChart() {
    const days = getLast7DaysData();
    const goalCount = days.filter((d) => d.total >= d.goal).length;
    els.weekGoalCountPill.textContent = `${goalCount}/7 ngày đạt`;

    const maxVal = Math.max(
      state.profile.goalMl * 1.15,
      ...days.map((d) => Math.max(d.total, d.goal)),
      1000
    );

    const svgW = 600;
    const svgH = 220;
    const padLeft = 48;
    const padRight = 16;
    const padTop = 20;
    const padBottom = 38;
    const plotW = svgW - padLeft - padRight;
    const plotH = svgH - padTop - padBottom;
    const step = plotW / days.length;
    const barW = Math.min(44, step * 0.56);

    const goalY = padTop + plotH - (state.profile.goalMl / maxVal) * plotH;

    let svgHtml = '';

    // Horizontal guide lines (0%, 50%, 100% of max)
    const ticks = [0, Math.round(maxVal / 2), Math.round(maxVal)];
    for (const val of ticks) {
      const y = padTop + plotH - (val / maxVal) * plotH;
      svgHtml += `<line x1="${padLeft}" y1="${y}" x2="${svgW - padRight}" y2="${y}" stroke="var(--border)" stroke-width="1"/>`;
      svgHtml += `<text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-family="JetBrains Mono, monospace" font-size="11">${val === 0 ? '0' : (val / 1000).toFixed(1) + 'L'}</text>`;
    }

    // Target line
    svgHtml += `<line x1="${padLeft}" y1="${goalY}" x2="${svgW - padRight}" y2="${goalY}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="5 5"/>`;
    svgHtml += `<text x="${svgW - padRight}" y="${Math.max(12, goalY - 5)}" text-anchor="end" fill="var(--accent)" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600">Mục tiêu ${formatNumberVi(state.profile.goalMl)} ml</text>`;

    days.forEach((d, idx) => {
      const barH = d.total > 0 ? Math.max(6, (d.total / maxVal) * plotH) : 3;
      const x = padLeft + idx * step + (step - barW) / 2;
      const y = padTop + plotH - barH;
      const met = d.total >= d.goal;
      const fill = met
        ? 'var(--success)'
        : d.isToday
          ? 'var(--accent)'
          : 'var(--accent-2)';
      const opacity = d.total === 0 ? '0.28' : d.isToday || met ? '0.95' : '0.58';

      svgHtml += `
        <g class="chart-bar" data-day-idx="${idx}" tabindex="0" role="button" aria-label="${d.dateLabel}: ${formatNumberVi(d.total)} ml (${d.pct}%)">
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="7" fill="${fill}" fill-opacity="${opacity}"/>
          ${d.isToday ? `<rect x="${x - 2}" y="${y - 2}" width="${barW + 4}" height="${barH + 4}" rx="9" fill="none" stroke="var(--text)" stroke-width="1.4" stroke-opacity="0.35"/>` : ''}
          <text x="${x + barW / 2}" y="${svgH - 18}" text-anchor="middle" fill="${d.isToday ? 'var(--text)' : 'var(--text-muted)'}" font-family="Be Vietnam Pro, sans-serif" font-size="12" font-weight="${d.isToday ? '700' : '500'}">${d.shortLabel}</text>
          <text x="${x + barW / 2}" y="${svgH - 4}" text-anchor="middle" fill="var(--text-muted)" font-family="JetBrains Mono, monospace" font-size="10">${d.dateLabel}</text>
        </g>`;
    });

    els.historyChartSvg.innerHTML = svgHtml;

    const todayItem = days[days.length - 1];
    els.chartDetailValue.textContent = `Hôm nay (${todayItem.dateLabel}): ${formatNumberVi(todayItem.total)} ml (${todayItem.pct}%)`;
  }

  function renderReminderControls() {
    els.reminderEnabledToggle.checked = state.reminder.enabled;
    els.quietEnabledToggle.checked = state.reminder.quietEnabled;
    els.quietStartInput.value = state.reminder.quietStart;
    els.quietEndInput.value = state.reminder.quietEnd;
    els.soundEnabledToggle.checked = state.reminder.soundEnabled;
    els.quietTimeRow.classList.toggle('hidden', !state.reminder.quietEnabled);

    const chips = els.intervalChips.querySelectorAll('.chip-btn');
    chips.forEach((chip) => {
      const val = Number(chip.getAttribute('data-interval'));
      chip.classList.toggle('is-selected', val === state.reminder.intervalMinutes);
    });

    updateNotificationBtnState();
    updateCountdownTick();
  }

  function updateNotificationBtnState() {
    if (!('Notification' in window)) {
      els.requestNotifBtn.textContent = 'Trình duyệt không hỗ trợ thông báo';
      els.requestNotifBtn.disabled = true;
      return;
    }
    if (Notification.permission === 'granted') {
      els.requestNotifBtn.textContent = 'Đã cấp quyền thông báo';
      els.requestNotifBtn.disabled = true;
    } else if (Notification.permission === 'denied') {
      els.requestNotifBtn.textContent = 'Thông báo bị chặn (mở trong cài đặt web)';
      els.requestNotifBtn.disabled = false;
    } else {
      els.requestNotifBtn.textContent = 'Bật thông báo trình duyệt';
      els.requestNotifBtn.disabled = false;
    }
  }

  function updateCountdownTick() {
    if (!state.reminder.enabled) {
      els.reminderStatePill.textContent = 'Đã tắt';
      els.reminderStatePill.className = 'status-pill';
      els.countdownDisplay.textContent = '--:--';
      els.nextReminderMeta.textContent = 'Bật công tắc để nhận nhắc nhở định kỳ';
      return;
    }

    const now = new Date();
    if (state.reminder.quietEnabled && isTimeInQuietHours(now, state.reminder.quietStart, state.reminder.quietEnd)) {
      const wakeAt = getQuietEndTimestamp(now, state.reminder.quietStart, state.reminder.quietEnd);
      if (!state.reminder.nextReminderAt || state.reminder.nextReminderAt < wakeAt) {
        state.reminder.nextReminderAt = wakeAt;
        saveState();
      }
      els.reminderStatePill.textContent = 'Giờ ngủ yên tĩnh';
      els.reminderStatePill.className = 'status-pill is-quiet';
      const diffSec = Math.max(0, Math.floor((wakeAt - now.getTime()) / 1000));
      const h = Math.floor(diffSec / 3600);
      const m = Math.floor((diffSec % 3600) / 60);
      els.countdownDisplay.textContent = `${pad2(h)}:${pad2(m)}`;
      els.nextReminderMeta.textContent = `Tạm nghỉ · Nhắc lại lúc ${state.reminder.quietEnd}`;
      return;
    }

    els.reminderStatePill.textContent = 'Đang bật';
    els.reminderStatePill.className = 'status-pill is-active';

    if (!state.reminder.nextReminderAt) {
      scheduleNextReminder();
    }

    const remainingMs = state.reminder.nextReminderAt - now.getTime();
    if (remainingMs <= 0) {
      triggerReminder(false);
      scheduleNextReminder();
      return;
    }

    const totalSec = Math.ceil(remainingMs / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    els.countdownDisplay.textContent = hrs > 0
      ? `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`
      : `${pad2(mins)}:${pad2(secs)}`;
    els.nextReminderMeta.textContent = `Lần nhắc kế tiếp lúc ${formatTimeHm(state.reminder.nextReminderAt)}`;
  }

  function playWaterChime() {
    if (!state.reminder.soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const now = audioCtx.currentTime;
      const playTone = (freqStart, freqEnd, startOffset, duration) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqStart, now + startOffset);
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + duration);

        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      playTone(587.33, 880, 0, 0.22);
      playTone(783.99, 1046.5, 0.16, 0.28);
    } catch {
      // Ignore audio block if autoplay is restricted
    }
  }

  function sendBrowserNotification(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const options = {
      body,
      icon: './icon.svg',
      badge: './icon.svg',
      tag: 'thuytinh-drink-reminder',
      renotify: true
    };
    if (swRegistration && typeof swRegistration.showNotification === 'function') {
      swRegistration
        .showNotification(title, {
          ...options,
          actions: [{ action: 'drink-250', title: 'Đã uống +250 ml' }]
        })
        .catch(() => {
          new Notification(title, options);
        });
    } else {
      new Notification(title, options);
    }
  }

  function triggerReminder(isManualTest) {
    const todayKey = formatLocalDateKey();
    const total = getDayTotal(todayKey);
    const goal = state.profile.goalMl;
    const remaining = Math.max(0, goal - total);
    const msg = remaining > 0
      ? `Hôm nay bạn đã uống ${formatNumberVi(total)}/${formatNumberVi(goal)} ml (còn thiếu ${formatNumberVi(remaining)} ml).`
      : `Bạn đã đạt mục tiêu ${formatNumberVi(goal)} ml hôm nay — uống thêm một ngụm nhỏ để duy trì nhé.`;

    els.bannerTitle.textContent = isManualTest ? 'Nhắc thử uống nước' : 'Đã đến giờ uống nước';
    els.bannerMessage.textContent = msg;
    els.reminderBanner.classList.remove('hidden');

    playWaterChime();
    sendBrowserNotification('Thuỷ Tĩnh — Nhắc uống nước', msg);
  }

  function openGoalModal() {
    els.weightRangeInput.value = String(state.profile.weightKg);
    els.weightNumberInput.value = String(state.profile.weightKg);
    els.activitySelect.value = String(state.profile.activityBonus);
    els.weatherSelect.value = String(state.profile.weatherBonus);
    els.manualGoalInput.value = String(state.profile.goalMl);
    updateModalPreview(false);
    els.goalModal.classList.remove('hidden');
  }

  function closeGoalModal() {
    els.goalModal.classList.add('hidden');
  }

  function updateModalPreview(syncManual) {
    const weight = Math.max(30, Math.min(180, Number(els.weightNumberInput.value) || 60));
    const activity = Number(els.activitySelect.value) || 0;
    const weather = Number(els.weatherSelect.value) || 0;
    const rec = calculateRecommendedGoal(weight, activity, weather);

    els.weightReadout.textContent = `${weight} kg`;
    els.formulaBreakdownText.textContent = `${weight} kg × 35 ml + ${formatNumberVi(activity + weather)} ml = ${formatNumberVi(weight * 35 + activity + weather)} ml`;
    els.recommendedGoalText.textContent = `Khuyến nghị: ${formatNumberVi(rec)} ml/ngày`;

    if (syncManual) {
      els.manualGoalInput.value = String(rec);
    }
    return rec;
  }

  function showToast(text) {
    els.toastEl.textContent = text;
    els.toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toastEl.classList.add('hidden');
    }, 2600);
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function renderAll() {
    renderHeader();
    renderHero();
    renderTodayLog();
    renderStatsAndProfile();
    renderChart();
    renderReminderControls();
  }

  function bindEvents() {
    document.querySelectorAll('[data-add-ml]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ml = Number(btn.getAttribute('data-add-ml'));
        addWater(ml, 'Bấm nhanh');
      });
    });

    els.customAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = Number(els.customMlInput.value);
      if (!val) {
        showToast('Hãy nhập số ml cần thêm');
        return;
      }
      addWater(val, 'Nhập tay');
      els.customMlInput.value = '';
    });

    els.undoBtn.addEventListener('click', undoLastWater);

    els.todayLogList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-delete-id]');
      if (!btn) return;
      deleteWaterEntry(btn.getAttribute('data-delete-id'));
    });

    els.themeToggleBtn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveState();
      renderHeader();
    });

    // Reminder controls
    els.reminderEnabledToggle.addEventListener('change', () => {
      state.reminder.enabled = els.reminderEnabledToggle.checked;
      if (state.reminder.enabled) {
        scheduleNextReminder();
        showToast(`Đã bật nhắc mỗi ${state.reminder.intervalMinutes} phút`);
      } else {
        saveState();
        showToast('Đã tạm tắt nhắc uống nước');
      }
      renderReminderControls();
    });

    els.intervalChips.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-interval]');
      if (!chip) return;
      state.reminder.intervalMinutes = Number(chip.getAttribute('data-interval'));
      if (state.reminder.enabled) {
        scheduleNextReminder();
      } else {
        saveState();
      }
      renderReminderControls();
      showToast(`Đã đặt chu kỳ nhắc ${state.reminder.intervalMinutes} phút`);
    });

    els.quietEnabledToggle.addEventListener('change', () => {
      state.reminder.quietEnabled = els.quietEnabledToggle.checked;
      if (state.reminder.enabled) {
        scheduleNextReminder();
      } else {
        saveState();
      }
      renderReminderControls();
    });

    const onQuietTimeChange = () => {
      state.reminder.quietStart = els.quietStartInput.value || '22:30';
      state.reminder.quietEnd = els.quietEndInput.value || '07:00';
      if (state.reminder.enabled) {
        scheduleNextReminder();
      } else {
        saveState();
      }
      renderReminderControls();
    };
    els.quietStartInput.addEventListener('change', onQuietTimeChange);
    els.quietEndInput.addEventListener('change', onQuietTimeChange);

    els.soundEnabledToggle.addEventListener('change', () => {
      state.reminder.soundEnabled = els.soundEnabledToggle.checked;
      saveState();
      if (state.reminder.soundEnabled) playWaterChime();
    });

    els.requestNotifBtn.addEventListener('click', async () => {
      if (!('Notification' in window)) return;
      const perm = await Notification.requestPermission();
      updateNotificationBtnState();
      if (perm === 'granted') {
        showToast('Đã bật thông báo trình duyệt');
        sendBrowserNotification('Thuỷ Tĩnh', 'Thông báo nhắc uống nước đã sẵn sàng.');
      } else {
        showToast('Bạn chưa cấp quyền thông báo cho trang này');
      }
    });

    els.testReminderBtn.addEventListener('click', () => {
      triggerReminder(true);
    });

    els.bannerDrinkBtn.addEventListener('click', () => {
      addWater(250, 'Từ lời nhắc');
    });

    els.bannerSnoozeBtn.addEventListener('click', () => {
      state.reminder.enabled = true;
      scheduleNextReminder(10 * 60 * 1000);
      els.reminderBanner.classList.add('hidden');
      renderReminderControls();
      showToast('Sẽ nhắc lại sau 10 phút');
    });

    els.bannerDismissBtn.addEventListener('click', () => {
      els.reminderBanner.classList.add('hidden');
    });

    // Chart detail interaction
    const handleChartSelect = (e) => {
      const bar = e.target.closest('[data-day-idx]');
      if (!bar) return;
      const idx = Number(bar.getAttribute('data-day-idx'));
      const days = getLast7DaysData();
      const item = days[idx];
      if (!item) return;
      els.chartDetailValue.textContent = `${item.shortLabel} (${item.dateLabel}): ${formatNumberVi(item.total)} / ${formatNumberVi(item.goal)} ml (${item.pct}%)`;
    };
    els.historyChartSvg.addEventListener('mouseover', handleChartSelect);
    els.historyChartSvg.addEventListener('click', handleChartSelect);

    // Goal Modal
    els.openGoalModalBtn.addEventListener('click', openGoalModal);
    els.editProfileInlineBtn.addEventListener('click', openGoalModal);
    els.closeGoalModalBtn.addEventListener('click', closeGoalModal);
    els.goalModal.addEventListener('click', (e) => {
      if (e.target === els.goalModal) closeGoalModal();
    });

    els.weightRangeInput.addEventListener('input', () => {
      els.weightNumberInput.value = els.weightRangeInput.value;
      updateModalPreview(true);
    });

    els.weightNumberInput.addEventListener('input', () => {
      const val = Number(els.weightNumberInput.value);
      if (val >= 35 && val <= 150) {
        els.weightRangeInput.value = String(val);
      }
      updateModalPreview(true);
    });

    els.activitySelect.addEventListener('change', () => updateModalPreview(true));
    els.weatherSelect.addEventListener('change', () => updateModalPreview(true));

    els.useRecommendedBtn.addEventListener('click', () => {
      updateModalPreview(true);
    });

    els.saveGoalBtn.addEventListener('click', () => {
      const weight = Math.max(30, Math.min(180, Number(els.weightNumberInput.value) || 60));
      const activity = Number(els.activitySelect.value) || 0;
      const weather = Number(els.weatherSelect.value) || 0;
      const manualGoal = Math.max(800, Math.min(6000, Math.round(Number(els.manualGoalInput.value) || 2100)));

      state.profile.weightKg = weight;
      state.profile.activityBonus = activity;
      state.profile.weatherBonus = weather;
      state.profile.goalMl = manualGoal;

      const todayKey = formatLocalDateKey();
      getDayRecord(todayKey).goalMl = manualGoal;
      saveState();
      closeGoalModal();
      renderAll();
      showToast(`Đã cập nhật mục tiêu ${formatNumberVi(manualGoal)} ml/ngày`);
    });

    // PWA Install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      els.installPwaBtn.classList.remove('hidden');
    });

    els.installPwaBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      els.installPwaBtn.classList.add('hidden');
    });

    // Escape closes modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !els.goalModal.classList.contains('hidden')) {
        closeGoalModal();
      }
    });
  }

  function handleQuickAddQueryParam() {
    const url = new URL(window.location.href);
    const quickAdd = Number(url.searchParams.get('quickAdd'));
    if (quickAdd > 0) {
      addWater(quickAdd, 'Từ thông báo');
      url.searchParams.delete('quickAdd');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        swRegistration = reg;
      })
      .catch(() => {
        // SW registration failed silently on unsupported contexts
      });

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'QUICK_ADD_WATER') {
        addWater(event.data.amount || 250, 'Từ thông báo');
      }
    });
  }

  function init() {
    if (state.reminder.enabled && !state.reminder.nextReminderAt) {
      scheduleNextReminder();
    }
    bindEvents();
    registerServiceWorker();
    renderAll();
    handleQuickAddQueryParam();

    setInterval(() => {
      updateCountdownTick();
    }, 1000);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
