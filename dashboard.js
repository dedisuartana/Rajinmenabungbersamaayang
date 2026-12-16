(function () {
const {
    SCRIPT_URL,
    CATEGORY_META,
    DEMO_SAVINGS_DATA,
    todayISO,
    offsetDateISO,
    escapeHTML,
    formatRupiah,
    formatShortRupiah,
    formatDateDisplay,
    formatDateFullID,
    formatMonthLabel,
    normalizeSavingsRows,
    getSessionUser,
    clearSessionUser,
    getSchedules,
    saveSchedules,
    getGoals,
    saveGoals,
    getSettings,
    saveSettings,
    getCachedSavings,
    setCachedSavings,
    saveDepositMeta,
    exportAllLocalData,
    importAllLocalData,
    computeDashboardAnalytics,
    buildGoogleCalendarUrl,
    downloadICSFile,
    buildWhatsAppShareUrl,
    exportSavingsCSV
} = window.AppShared;

const state = {
    rawSavings: [],
    savingsRows: [],
    schedules: getSchedules(),
    goals: getGoals(),
    settings: getSettings(),
    analytics: null,
    activeTab: 'overview',
    connectionStatus: 'loading', // 'online' | 'demo' | 'offline' | 'loading'
    lastSyncedAt: null,
    chartMode: 'cumulative', // 'cumulative' | 'monthly'
    calendarMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    selectedCalendarDate: '',
    scheduleFilter: 'all', // 'all' | 'upcoming' | 'ready' | 'short' | 'completed'
    scheduleSearch: '',
    historySearch: '',
    historyPerson: 'all',
    historyMonth: 'all',
    historySort: 'newest',
    chartPoints: [],
    demoMode: false
};

/* ---------- Utilities ---------- */
function showToast(msg, type = 'info') {
    const ctn = document.getElementById('toast-container');
    if (!ctn) return;
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = msg;
    ctn.appendChild(t);
    setTimeout(() => t.remove(), 3600);
}

function uid(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const AVATAR_COLORS = ['#7c3aed', '#ec4899', '#10b981', '#06b6d4', '#f59e0b', '#6366f1'];
function colorForName(name) {
    let hash = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) | 0;
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

/* ---------- Data Loading ---------- */
async function loadSavingsData() {
    if (state.demoMode) {
        state.rawSavings = DEMO_SAVINGS_DATA;
        state.connectionStatus = 'demo';
        state.lastSyncedAt = new Date();
        recomputeAndRender();
        return;
    }

    state.connectionStatus = 'loading';
    renderHeaderStatus();

    const getURL = `${SCRIPT_URL}?action=getData`;
    try {
        const res = await fetch(getURL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data)) {
            throw new Error('Format JSON tidak sesuai array.');
        }

        state.rawSavings = data;
        setCachedSavings(data);
        state.connectionStatus = 'online';
        state.lastSyncedAt = new Date();
        document.getElementById('offline-banner')?.classList.add('hidden');
        recomputeAndRender();
    } catch (err) {
        console.warn('Gagal mengambil data dari server:', err);
        const cached = getCachedSavings();
        if (cached.rows && cached.rows.length > 0) {
            state.rawSavings = cached.rows;
            state.connectionStatus = 'offline';
            state.lastSyncedAt = cached.cachedAt ? new Date(cached.cachedAt) : null;
            showOfflineBanner(`Gagal terhubung ke server (${err.message}). Menampilkan data cache terakhir.`);
        } else {
            state.rawSavings = [];
            state.connectionStatus = 'offline';
            showOfflineBanner(`Gagal terhubung ke server (${err.message}). Kamu bisa coba lagi atau aktifkan Mode Demo untuk mencoba semua fitur.`);
        }
        recomputeAndRender();
    }
}

function showOfflineBanner(msg) {
    const banner = document.getElementById('offline-banner');
    const text = document.getElementById('offline-banner-text');
    if (banner && text) {
        text.textContent = msg;
        banner.classList.remove('hidden');
    }
}

function recomputeAndRender() {
    state.savingsRows = normalizeSavingsRows(state.rawSavings);
    state.analytics = computeDashboardAnalytics(
        state.savingsRows,
        state.schedules,
        state.goals,
        state.settings
    );
    renderAll();
}

/* ---------- Rendering ---------- */
function renderAll() {
    renderHeaderStatus();
    renderKPIs();
    renderAlignmentStrip();
    renderTabBadges();

    if (state.activeTab === 'overview') {
        renderOverviewTab();
    } else if (state.activeTab === 'schedule') {
        renderScheduleTab();
    } else if (state.activeTab === 'history') {
        renderHistoryTab();
    } else if (state.activeTab === 'settings') {
        renderSettingsTab();
    }
}

function renderHeaderStatus() {
    const titleEl = document.getElementById('dash-main-title');
    if (titleEl) titleEl.textContent = state.settings.coupleTitle || 'Tabungan & Janjian Kita 😍';

    const userBadge = document.getElementById('dash-user-badge');
    const user = getSessionUser();
    if (userBadge) {
        if (user) {
            userBadge.textContent = `👤 ${user}`;
            userBadge.classList.remove('hidden');
        } else {
            userBadge.classList.add('hidden');
        }
    }

    const badge = document.getElementById('sync-status-badge');
    if (badge) {
        if (state.connectionStatus === 'online') {
            badge.className = 'status-badge status-online';
            badge.innerHTML = '<span class="dot-pulse"></span> Terhubung Server';
        } else if (state.connectionStatus === 'demo') {
            badge.className = 'status-badge status-demo';
            badge.innerHTML = '<span class="dot-pulse"></span> Mode Demo';
        } else if (state.connectionStatus === 'loading') {
            badge.className = 'status-badge status-demo';
            badge.innerHTML = '<span class="dot-pulse"></span> Menyinkronkan...';
        } else {
            badge.className = 'status-badge status-offline';
            badge.innerHTML = '<span class="dot-pulse"></span> Offline / Cache';
        }
    }

    const timeEl = document.getElementById('last-sync-time');
    if (timeEl) {
        timeEl.textContent = state.lastSyncedAt
            ? `Update: ${state.lastSyncedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
            : 'Belum tersinkron';
    }
}

function renderTabBadges() {
    const badgeSch = document.getElementById('badge-schedule-count');
    if (badgeSch) badgeSch.textContent = state.analytics.alignedPlanned.length;
    const badgeTx = document.getElementById('badge-tx-count');
    if (badgeTx) badgeTx.textContent = state.analytics.txCount;
}

function renderKPIs() {
    const a = state.analytics;
    const kpiGrid = document.getElementById('kpi-grid');
    if (!kpiGrid || !a) return;

    const contribText = a.contributors.length
        ? a.contributors.slice(0, 2).map(c => `${escapeHTML(c.nama)} ${c.pct}%`).join(' • ')
        : 'Belum ada setoran';

    const next = a.nextEvent;
    const nextTitle = next ? escapeHTML(next.title) : 'Belum ada jadwal';
    const nextSub = next
        ? (next.fundingMode === 'free'
            ? `${formatDateDisplay(next.date)} (${next.countdownLabel}) • Quality Time ✨`
            : (next.isReady
                ? `${formatDateDisplay(next.date)} (${next.countdownLabel}) • Dana Siap ✅`
                : `${formatDateDisplay(next.date)} (${next.countdownLabel}) • Kurang ${formatRupiah(next.shortfall)}`))
        : 'Klik "Buat Janjian" untuk merencanakan kegiatan berdua.';

    const monthDiff = a.thisMonthSavings - a.lastMonthSavings;
    const monthTrend = a.lastMonthSavings > 0
        ? `${monthDiff >= 0 ? '▲' : '▼'} ${formatShortRupiah(Math.abs(monthDiff))} vs bln lalu`
        : `${a.txCount} transaksi tercatat`;

    kpiGrid.innerHTML = `
        <article class="glass-panel kpi-card">
            <div class="kpi-top">
                <span class="kpi-label">Total Tabungan Masuk</span>
                <span class="kpi-icon">💰</span>
            </div>
            <div class="kpi-value text-emerald">${formatRupiah(a.grossSavings)}</div>
            <div class="kpi-sub">Bulan ini: <strong>${formatRupiah(a.thisMonthSavings)}</strong> (${monthTrend})</div>
        </article>

        <article class="glass-panel kpi-card">
            <div class="kpi-top">
                <span class="kpi-label">Saldo Bersih &amp; Bebas</span>
                <span class="kpi-icon">🛡️</span>
            </div>
            <div class="kpi-value">${formatRupiah(a.netBalance)}</div>
            <div class="kpi-sub">
                Dialokasikan: <strong>${formatShortRupiah(a.totalAllocated)}</strong> • Dana bebas: <strong class="text-emerald">${formatShortRupiah(a.freeBalance)}</strong>
            </div>
        </article>

        <article class="glass-panel kpi-card">
            <div class="kpi-top">
                <span class="kpi-label">Kekompakan &amp; Laju</span>
                <span class="kpi-icon">⚡</span>
            </div>
            <div class="kpi-value" style="font-size:1.25rem;">${contribText}</div>
            <div class="kpi-sub">Laju: <strong>${formatShortRupiah(a.weeklyVelocity)}/minggu</strong> • Streak: <strong>${a.streakDays} hari</strong></div>
        </article>

        <article class="glass-panel kpi-card">
            <div class="kpi-top">
                <span class="kpi-label">Janjian Terdekat</span>
                <span class="kpi-icon">📅</span>
            </div>
            <div class="kpi-value" style="font-size:1.15rem; line-height:1.3;">${nextTitle}</div>
            <div class="kpi-sub">${nextSub}</div>
        </article>
    `;
}

function renderAlignmentStrip() {
    const a = state.analytics;
    const textEl = document.getElementById('alignment-summary-text');
    const suggestBtn = document.getElementById('btn-suggest-from-balance');
    if (!textEl || !a) return;

    const plannedCount = a.alignedPlanned.length;
    if (plannedCount === 0) {
        textEl.innerHTML = `Saldo bersih kita saat ini <strong>${formatRupiah(a.netBalance)}</strong> belum dialokasikan ke jadwal kegiatan apa pun. Yuk buat janjian dan selaraskan budget-nya!`;
    } else {
        textEl.innerHTML = `Dari saldo bersih <strong>${formatRupiah(a.netBalance)}</strong>, sebanyak <strong>${formatRupiah(a.totalAllocated)}</strong> telah mengamankan <strong>${a.readyCount} dari ${plannedCount}</strong> jadwal janjian mendatang. Sisa dana bebas: <strong class="text-emerald">${formatRupiah(a.freeBalance)}</strong>.`;
    }

    if (suggestBtn) {
        suggestBtn.textContent = a.freeBalance >= 50000
            ? `✨ Rekomendasi Kegiatan (Dana Bebas ${formatShortRupiah(a.freeBalance)})`
            : '💡 Ide Janjian Hemat / Gratis';
    }
}

/* ---------- Tab 1: Overview & Analytics ---------- */
function renderOverviewTab() {
    renderSavingsChart();
    renderContributors();
    renderInsights();
    renderGoals();
    renderOverviewSchedules();
}

function renderOverviewSchedules() {
    const ctn = document.getElementById('overview-schedules-list');
    const countBadge = document.getElementById('overview-schedule-count');
    if (!ctn || !state.analytics) return;

    const a = state.analytics;
    const allCombined = [
        ...a.alignedPlanned,
        ...a.completedSchedules.map(s => ({
            ...s,
            isReady: true,
            pct: 100,
            allocated: s.actualCost || s.budget || 0,
            shortfall: 0,
            countdownLabel: 'Selesai'
        }))
    ];

    if (countBadge) countBadge.textContent = allCombined.length;

    if (allCombined.length === 0) {
        ctn.innerHTML = `
            <div class="glass-card empty-state">
                <div style="font-size:1.8rem; margin-bottom:6px;">📅</div>
                <div>Belum ada agenda jadwal yang dibuat.</div>
                <div style="display:flex; justify-content:center; gap:8px; margin-top:12px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary btn-sm" data-empty-new-sch="1">+ Buat Janjian Pertama</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-empty-load-ideas="1">💡 Muat Ide Janjian</button>
                </div>
            </div>
        `;
        return;
    }

    ctn.innerHTML = allCombined.map(renderScheduleCardHTML).join('');
}

function renderContributors() {
    const ctn = document.getElementById('contributors-list');
    if (!ctn) return;
    const list = state.analytics.contributors;

    if (list.length === 0) {
        ctn.innerHTML = '<div class="empty-state">Belum ada data penabung.</div>';
        return;
    }

    ctn.innerHTML = list.map(c => `
        <div class="glass-card contributor-item">
            <div class="contributor-top">
                <div style="display:flex; align-items:center; gap:10px;">
                    <div class="avatar-dot" style="background:${colorForName(c.nama)};">${escapeHTML(c.nama.charAt(0).toUpperCase())}</div>
                    <div>
                        <div style="font-weight:700; font-size:0.94rem;">${escapeHTML(c.nama)}</div>
                        <div class="text-muted" style="font-size:0.76rem;">${c.count}x setor • Rata-rata ${formatShortRupiah(c.avg)}</div>
                    </div>
                </div>
                <div style="text-align:right;">
                    <div style="font-weight:800; font-size:0.95rem;">${formatRupiah(c.total)}</div>
                    <div class="text-emerald" style="font-size:0.76rem; font-weight:700;">${c.pct}% porsi</div>
                </div>
            </div>
            <div class="progress-track">
                <div class="progress-fill" style="width:${c.pct}%;"></div>
            </div>
        </div>
    `).join('');
}

function renderInsights() {
    const ctn = document.getElementById('insights-list');
    if (!ctn) return;
    const a = state.analytics;

    const insights = [];

    // Monthly target
    insights.push({
        emoji: a.monthlyTargetPct >= 100 ? '🏆' : '🎯',
        title: `Target Bulan Ini: ${a.monthlyTargetPct}% (${formatRupiah(a.thisMonthSavings)} / ${formatRupiah(a.monthlyTarget)})`,
        desc: a.monthlyTargetPct >= 100
            ? 'Target tabungan bulanan kalian sudah tercapai! Pertahankan ya!'
            : `Kurang ${formatRupiah(Math.max(0, a.monthlyTarget - a.thisMonthSavings))} lagi untuk mencapai target bulan ini.`
    });

    // Next unfunded schedule prediction
    const nextUnfunded = a.alignedPlanned.find(e => !e.isReady && e.fundingMode !== 'free');
    if (nextUnfunded) {
        const estText = nextUnfunded.estReadyDate
            ? `Dengan laju saat ini (${formatShortRupiah(a.dailyVelocity)}/hari), estimasi dana siap pada ${formatDateDisplay(nextUnfunded.estReadyDate)}.`
            : 'Mulai catat tabungan rutin untuk menghitung estimasi tanggal siap.';
        insights.push({
            emoji: '🗓️',
            title: `Fokus Janjian: "${nextUnfunded.title}" kurang ${formatRupiah(nextUnfunded.shortfall)}`,
            desc: nextUnfunded.daysLeft > 0
                ? `Butuh sekitar ${formatRupiah(nextUnfunded.dailyNeeded)}/hari menjelang ${formatDateDisplay(nextUnfunded.date)}. ${estText}`
                : estText
        });
    } else if (a.alignedPlanned.length > 0) {
        insights.push({
            emoji: '💚',
            title: 'Semua Janjian Mendatang Sudah Terdanai!',
            desc: `Total ${a.alignedPlanned.length} rencana kegiatan aman 100%, masih tersisa dana bebas ${formatRupiah(a.freeBalance)}.`
        });
    }

    // Biggest deposit
    if (a.maxDeposit) {
        insights.push({
            emoji: '💎',
            title: `Setoran Terbesar: ${formatRupiah(a.maxDeposit.jumlah)} oleh ${a.maxDeposit.nama}`,
            desc: `Dicatat pada ${a.maxDeposit.displayDate}. Total kontribusi keseluruhan ${a.txCount} kali setoran.`
        });
    }

    // Realized spent
    if (a.realizedSpent > 0) {
        insights.push({
            emoji: '🧾',
            title: `Total Terpakai untuk Kegiatan Selesai: ${formatRupiah(a.realizedSpent)}`,
            desc: `Saldo bersih dihitung otomatis dari Total Tabungan Masuk dikurangi realisasi biaya kegiatan yang sudah selesai.`
        });
    }

    ctn.innerHTML = insights.map(item => `
        <div class="glass-card insight-item">
            <div class="insight-emoji">${item.emoji}</div>
            <div>
                <strong>${escapeHTML(item.title)}</strong>
                <span>${escapeHTML(item.desc)}</span>
            </div>
        </div>
    `).join('');
}

function renderGoals() {
    const ctn = document.getElementById('goals-grid');
    if (!ctn) return;
    const goals = state.analytics.alignedGoals;

    if (goals.length === 0) {
        ctn.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                Belum ada Target Impian bersama. Klik <strong>"+ Tambah Target"</strong> untuk membuat target seperti Liburan, Staycation, atau Dana Masa Depan!
            </div>`;
        return;
    }

    ctn.innerHTML = goals.map(g => `
        <div class="glass-card goal-card">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:8px;">
                <div>
                    <div style="font-weight:800; font-size:0.96rem;">${escapeHTML(g.icon || '🎯')} ${escapeHTML(g.title)}</div>
                    <div class="text-muted" style="font-size:0.76rem;">
                        ${g.targetDate ? `Target: ${formatDateDisplay(g.targetDate)}` : 'Tanpa batas waktu'}
                    </div>
                </div>
                <div style="display:flex; gap:5px;">
                    <button class="btn btn-ghost btn-xs" data-goal-edit="${escapeHTML(g.id)}" title="Edit">✏️</button>
                    <button class="btn btn-danger btn-xs" data-goal-del="${escapeHTML(g.id)}" title="Hapus">🗑️</button>
                </div>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:6px;">
                <span>${formatRupiah(g.currentAmount)}</span>
                <strong>${formatRupiah(g.targetAmount)} (${g.pct}%)</strong>
            </div>
            <div class="progress-track">
                <div class="progress-fill ${g.isReached ? '' : 'pink'}" style="width:${g.pct}%;"></div>
            </div>
            <div class="text-muted" style="font-size:0.75rem; margin-top:8px;">
                ${g.isReached
                    ? '<span class="text-emerald">Target tercapai oleh saldo bersih saat ini! 🎉</span>'
                    : `Kurang ${formatRupiah(g.shortfall)}${g.estReadyDate ? ` • Est. tercapai ${formatDateDisplay(g.estReadyDate)}` : ''}`}
            </div>
        </div>
    `).join('');
}

function renderSavingsChart() {
    const canvas = document.getElementById('savings-chart');
    if (!canvas || !state.analytics) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, rect.width || 600);
    const height = 250;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const series = state.chartMode === 'monthly'
        ? state.analytics.monthlySeries.map(m => ({ label: m.label, value: m.total, sub: 'Total Bulan' }))
        : state.analytics.cumulativeSeries.map(d => ({ label: d.label, value: d.cumulative, sub: `Setoran hari ini: ${formatRupiah(d.daily)}` }));

    state.chartPoints = [];

    if (series.length === 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Belum ada data tabungan untuk ditampilkan pada grafik.', width / 2, height / 2);
        return;
    }

    const pad = { top: 20, right: 20, bottom: 34, left: 62 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const maxVal = Math.max(...series.map(s => s.value), 10000);

    // Horizontal gridlines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';

    const steps = 4;
    for (let i = 0; i <= steps; i++) {
        const y = pad.top + (plotH * i) / steps;
        const val = maxVal * (1 - i / steps);
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(width - pad.right, y);
        ctx.stroke();
        ctx.fillText(formatShortRupiah(val), pad.left - 8, y + 4);
    }

    if (state.chartMode === 'monthly') {
        const barSlot = plotW / series.length;
        const barW = Math.min(44, barSlot * 0.56);

        series.forEach((pt, idx) => {
            const x = pad.left + idx * barSlot + (barSlot - barW) / 2;
            const barH = (pt.value / maxVal) * plotH;
            const y = pad.top + plotH - barH;

            const grad = ctx.createLinearGradient(0, y, 0, pad.top + plotH);
            grad.addColorStop(0, '#8b5cf6');
            grad.addColorStop(1, '#10b981');
            ctx.fillStyle = grad;

            ctx.beginPath();
            ctx.roundRect(x, y, barW, Math.max(4, barH), [6, 6, 0, 0]);
            ctx.fill();

            ctx.fillStyle = '#cbd5e1';
            ctx.textAlign = 'center';
            ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(pt.label, x + barW / 2, height - 10);

            state.chartPoints.push({
                x: x + barW / 2,
                y,
                w: barW,
                label: pt.label,
                value: pt.value,
                sub: pt.sub
            });
        });
    } else {
        const coords = series.map((pt, idx) => {
            const x = series.length === 1
                ? pad.left + plotW / 2
                : pad.left + (idx / (series.length - 1)) * plotW;
            const y = pad.top + plotH - (pt.value / maxVal) * plotH;
            return { x, y, ...pt };
        });

        // Area fill
        const areaGrad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
        areaGrad.addColorStop(0, 'rgba(124, 58, 237, 0.42)');
        areaGrad.addColorStop(1, 'rgba(16, 185, 129, 0.02)');

        ctx.beginPath();
        ctx.moveTo(coords[0].x, pad.top + plotH);
        coords.forEach(c => ctx.lineTo(c.x, c.y));
        ctx.lineTo(coords[coords.length - 1].x, pad.top + plotH);
        ctx.closePath();
        ctx.fillStyle = areaGrad;
        ctx.fill();

        // Line
        const lineGrad = ctx.createLinearGradient(pad.left, 0, width - pad.right, 0);
        lineGrad.addColorStop(0, '#a78bfa');
        lineGrad.addColorStop(1, '#34d399');
        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 3;
        ctx.beginPath();
        coords.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
        ctx.stroke();

        // Points & sparse x-labels
        const stepLabel = Math.max(1, Math.ceil(coords.length / 5));
        coords.forEach((c, i) => {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#7c3aed';
            ctx.lineWidth = 2;
            ctx.stroke();

            if (i % stepLabel === 0 || i === coords.length - 1) {
                ctx.fillStyle = '#cbd5e1';
                ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(c.label, c.x, height - 10);
            }

            state.chartPoints.push(c);
        });
    }
}

/* ---------- Tab 2: Schedule & Calendar ---------- */
function renderScheduleTab() {
    renderCalendar();
    renderScheduleList();
}

function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    const monthLabel = document.getElementById('calendar-month-label');
    if (!grid || !monthLabel) return;

    const year = state.calendarMonth.getFullYear();
    const month = state.calendarMonth.getMonth();
    const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    monthLabel.textContent = formatMonthLabel(monthKey);

    const firstDayOfMonth = new Date(year, month, 1);
    const startOffset = firstDayOfMonth.getDay(); // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    // Map all events by date
    const eventsByDate = new Map();
    const allEvents = [...state.analytics.alignedPlanned, ...state.analytics.completedSchedules];
    allEvents.forEach(ev => {
        if (!ev.date) return;
        if (!eventsByDate.has(ev.date)) eventsByDate.set(ev.date, []);
        eventsByDate.get(ev.date).push(ev);
    });

    const weekdays = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    let html = weekdays.map(w => `<div class="cal-weekday">${w}</div>`).join('');

    const today = todayISO();

    // Leading days from previous month
    for (let i = startOffset - 1; i >= 0; i--) {
        const dNum = prevMonthDays - i;
        html += `<div class="cal-day other-month"><span>${dNum}</span></div>`;
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
        const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dayEvents = eventsByDate.get(iso) || [];
        const isToday = iso === today;
        const isSelected = iso === state.selectedCalendarDate;

        const dots = dayEvents.slice(0, 3).map(ev => {
            const cls = ev.status === 'completed' ? 'done' : (ev.isReady ? 'ready' : 'pending');
            return `<span class="cal-dot ${cls}"></span>`;
        }).join('');

        html += `
            <button type="button" class="cal-day ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}" data-cal-date="${iso}">
                <span>${day}</span>
                <div class="cal-dots">${dots}</div>
            </button>
        `;
    }

    grid.innerHTML = html;

    const filterNote = document.getElementById('calendar-selected-note');
    if (filterNote) {
        if (state.selectedCalendarDate) {
            filterNote.classList.remove('hidden');
            filterNote.innerHTML = `
                <span>Filter tanggal: <strong>${formatDateFullID(state.selectedCalendarDate)}</strong></span>
                <div style="display:flex; gap:6px;">
                    <button type="button" class="btn btn-emerald btn-xs" id="btn-add-on-selected">+ Janjian Tgl Ini</button>
                    <button type="button" class="btn btn-ghost btn-xs" id="btn-clear-cal-date">Semua</button>
                </div>
            `;
        } else {
            filterNote.classList.add('hidden');
        }
    }
}

function renderScheduleList() {
    const ctn = document.getElementById('schedule-list');
    if (!ctn) return;

    const a = state.analytics;
    const allCombined = [
        ...a.alignedPlanned,
        ...a.completedSchedules.map(s => ({ ...s, isReady: true, pct: 100, allocated: s.actualCost || s.budget || 0, shortfall: 0, countdownLabel: 'Selesai' }))
    ];

    const q = state.scheduleSearch.trim().toLowerCase();
    const filtered = allCombined.filter(ev => {
        if (state.selectedCalendarDate && ev.date !== state.selectedCalendarDate) return false;
        if (state.scheduleFilter === 'upcoming' && ev.status === 'completed') return false;
        if (state.scheduleFilter === 'ready' && (ev.status === 'completed' || !ev.isReady)) return false;
        if (state.scheduleFilter === 'short' && (ev.status === 'completed' || ev.isReady)) return false;
        if (state.scheduleFilter === 'completed' && ev.status !== 'completed') return false;

        if (q) {
            const hay = `${ev.title} ${ev.location || ''} ${ev.notes || ''} ${ev.pic || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    if (filtered.length === 0) {
        ctn.innerHTML = `
            <div class="glass-card empty-state">
                <div style="font-size:2rem; margin-bottom:8px;">📅</div>
                <div>Tidak ada jadwal janjian pada filter ini.</div>
                <div style="display:flex; justify-content:center; gap:8px; margin-top:14px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-primary btn-sm" data-empty-new-sch="1">+ Buat Janjian Baru</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-empty-load-ideas="1">💡 Muat Ide Janjian</button>
                </div>
            </div>
        `;
        return;
    }

    ctn.innerHTML = filtered.map(renderScheduleCardHTML).join('');
}

function renderScheduleCardHTML(ev) {
    const cat = CATEGORY_META[ev.category] || CATEGORY_META.lainnya;
    const isDone = ev.status === 'completed';

    const statusPill = isDone
        ? '<span class="pill pill-done">✅ Selesai</span>'
        : (ev.fundingMode === 'free'
            ? '<span class="pill pill-ready">✨ Quality Time</span>'
            : (ev.isReady
                ? '<span class="pill pill-ready">💚 Dana Siap 100%</span>'
                : `<span class="pill pill-short">⏳ Kurang ${formatShortRupiah(ev.shortfall)}</span>`));

    const fundingBox = isDone
        ? `<div class="event-funding-box">
                <div class="event-funding-head">
                    <span>Realisasi Biaya Kegiatan</span>
                    <strong>${ev.fundingMode === 'free' ? 'Rp 0 (Gratis)' : formatRupiah(ev.actualCost || ev.budget || 0)}</strong>
                </div>
           </div>`
        : (ev.fundingMode === 'free' || ev.budget <= 0
            ? `<div class="event-funding-box">
                    <div class="event-funding-head">
                        <span>Sumber Dana</span>
                        <span class="text-emerald">Gratis / Tanpa Potong Tabungan ✨</span>
                    </div>
               </div>`
            : `<div class="event-funding-box">
                    <div class="event-funding-head">
                        <span>Keselarasan Tabungan: <strong>${formatRupiah(ev.allocated)}</strong> / ${formatRupiah(ev.budget)}</span>
                        <strong>${ev.pct}%</strong>
                    </div>
                    <div class="progress-track">
                        <div class="progress-fill ${ev.isReady ? '' : 'warn'}" style="width:${ev.pct}%;"></div>
                    </div>
                    <div class="text-muted" style="font-size:0.75rem; margin-top:6px;">
                        ${ev.isReady
                            ? 'Mantap! Saldo tabungan kita cukup untuk kegiatan ini tanpa mengganggu jadwal sebelumnya.'
                            : `Butuh ${formatRupiah(ev.shortfall)} lagi${ev.daysLeft > 0 ? ` (~${formatRupiah(ev.dailyNeeded)}/hari menjelang H-0)` : ''}${ev.estReadyDate ? ` • Est. siap ${formatDateDisplay(ev.estReadyDate)}` : ''}.`}
                    </div>
               </div>`);

    const checklist = Array.isArray(ev.checklist) ? ev.checklist : [];
    const doneCount = checklist.filter(c => c.done).length;
    const checklistHtml = checklist.length > 0
        ? `<div class="checklist-mini">
                <div class="text-muted" style="font-size:0.75rem; font-weight:700;">Checklist Persiapan (${doneCount}/${checklist.length})</div>
                ${checklist.map(c => `
                    <label class="check-row ${c.done ? 'done' : ''}">
                        <input type="checkbox" data-toggle-check="${escapeHTML(ev.id)}:${escapeHTML(c.id)}" ${c.done ? 'checked' : ''}>
                        <span>${escapeHTML(c.text)}</span>
                    </label>
                `).join('')}
           </div>`
        : '';

    const mapLink = ev.mapsUrl
        ? `<a href="${escapeHTML(ev.mapsUrl)}" target="_blank" rel="noopener noreferrer" style="color:#67e8f9; text-decoration:none;">📍 ${escapeHTML(ev.location || 'Buka Maps')} ↗</a>`
        : (ev.location
            ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.location)}" target="_blank" rel="noopener noreferrer" style="color:#cbd5e1; text-decoration:none;">📍 ${escapeHTML(ev.location)} ↗</a>`
            : '<span>📍 Lokasi menyusul</span>');

    return `
        <article class="event-card ${isDone ? 'completed' : ''}">
            <div class="event-top">
                <div class="event-title-wrap">
                    <h4>${cat.icon} ${escapeHTML(ev.title)}</h4>
                    <div class="event-meta">
                        <span>🗓️ ${formatDateFullID(ev.date)}</span>
                        <span>⏰ ${escapeHTML(ev.startTime || '19:00')} - ${escapeHTML(ev.endTime || '21:00')}</span>
                        <span>${mapLink}</span>
                        <span>👤 PIC: ${escapeHTML(ev.pic || 'Berdua')}</span>
                    </div>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
                    <span class="pill pill-cat">${escapeHTML(ev.countdownLabel || '')}</span>
                    ${statusPill}
                </div>
            </div>

            ${ev.notes ? `<p class="text-muted" style="font-size:0.83rem; margin:6px 0 8px; line-height:1.45;">📝 ${escapeHTML(ev.notes)}</p>` : ''}

            ${fundingBox}
            ${checklistHtml}

            <div class="event-actions">
                ${isDone
                    ? `<button type="button" class="btn btn-ghost btn-xs" data-sch-reopen="${escapeHTML(ev.id)}">↩ Buka Lagi</button>`
                    : `<button type="button" class="btn btn-emerald btn-xs" data-sch-complete="${escapeHTML(ev.id)}">✅ Tandai Selesai</button>`}
                <a class="btn btn-ghost btn-xs" href="${buildGoogleCalendarUrl(ev)}" target="_blank" rel="noopener noreferrer">📅 Google Cal</a>
                <button type="button" class="btn btn-ghost btn-xs" data-sch-ics="${escapeHTML(ev.id)}">📥 .ICS</button>
                <a class="btn btn-ghost btn-xs" href="${buildWhatsAppShareUrl(ev)}" target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>
                <button type="button" class="btn btn-ghost btn-xs" data-sch-edit="${escapeHTML(ev.id)}">✏️ Edit</button>
                <button type="button" class="btn btn-danger btn-xs" data-sch-del="${escapeHTML(ev.id)}">🗑️</button>
            </div>
        </article>
    `;
}

/* ---------- Tab 3: History & Filters ---------- */
function renderHistoryTab() {
    const personSelect = document.getElementById('filter-person');
    const monthSelect = document.getElementById('filter-month');
    const rows = state.savingsRows;

    if (personSelect) {
        const names = Array.from(new Set(rows.map(r => r.nama))).sort();
        const prev = state.historyPerson;
        personSelect.innerHTML = '<option value="all">Semua Penabung</option>' +
            names.map(n => `<option value="${escapeHTML(n)}">${escapeHTML(n)}</option>`).join('');
        personSelect.value = names.includes(prev) ? prev : 'all';
    }

    if (monthSelect) {
        const months = Array.from(new Set(rows.map(r => r.monthKey).filter(Boolean))).sort().reverse();
        const prev = state.historyMonth;
        monthSelect.innerHTML = '<option value="all">Semua Bulan</option>' +
            months.map(m => `<option value="${m}">${formatMonthLabel(m)}</option>`).join('');
        monthSelect.value = months.includes(prev) ? prev : 'all';
    }

    const filtered = getFilteredHistoryRows();
    const totalFiltered = filtered.reduce((sum, r) => sum + r.jumlah, 0);

    const summaryEl = document.getElementById('history-summary');
    if (summaryEl) {
        summaryEl.textContent = `Menampilkan ${filtered.length} transaksi • Total terfilter: ${formatRupiah(totalFiltered)}`;
    }

    const tbody = document.getElementById('body-tabel');
    const totalEl = document.getElementById('total-uang-filtered');
    if (!tbody || !totalEl) return;

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:26px; color:#94a3b8;">Belum ada transaksi tabungan yang sesuai filter.</td></tr>';
    } else {
        tbody.innerHTML = filtered.map(r => `
            <tr>
                <td>${escapeHTML(r.displayDate)}</td>
                <td>
                    <span style="display:inline-flex; align-items:center; gap:7px;">
                        <span class="avatar-dot" style="width:22px; height:22px; font-size:0.7rem; background:${colorForName(r.nama)};">${escapeHTML(r.nama.charAt(0).toUpperCase())}</span>
                        <strong>${escapeHTML(r.nama)}</strong>
                    </span>
                </td>
                <td class="text-muted">${r.note ? escapeHTML(r.note) : '<span style="opacity:0.5;">—</span>'}</td>
                <td class="text-emerald" style="font-weight:700;">${formatRupiah(r.jumlah)}</td>
            </tr>
        `).join('');
    }
    totalEl.textContent = formatRupiah(totalFiltered);
}

function getFilteredHistoryRows() {
    const q = state.historySearch.trim().toLowerCase();
    const list = state.savingsRows.filter(r => {
        if (state.historyPerson !== 'all' && r.nama !== state.historyPerson) return false;
        if (state.historyMonth !== 'all' && r.monthKey !== state.historyMonth) return false;
        if (q) {
            const hay = `${r.displayDate} ${r.nama} ${r.note} ${r.jumlah}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    return list.sort((a, b) => {
        if (state.historySort === 'oldest') return (a.isoDate || '').localeCompare(b.isoDate || '');
        if (state.historySort === 'highest') return b.jumlah - a.jumlah;
        if (state.historySort === 'lowest') return a.jumlah - b.jumlah;
        return (b.isoDate || '').localeCompare(a.isoDate || '');
    });
}

/* ---------- Tab 4: Settings ---------- */
function renderSettingsTab() {
    document.getElementById('set-couple-title').value = state.settings.coupleTitle || '';
    document.getElementById('set-monthly-target').value = state.settings.monthlyTarget || 1000000;
    document.getElementById('set-aurora-theme').value = state.settings.auroraTheme || 'violetMint';
    const demoBtn = document.getElementById('btn-toggle-demo');
    if (demoBtn) {
        demoBtn.textContent = state.demoMode ? '🔴 Matikan Mode Demo (Kembali ke Server)' : '🧪 Aktifkan Mode Simulasi / Demo';
    }
}

/* ---------- Modals: Schedule, Complete, Goal, Deposit, Suggestions ---------- */
function openModal(id) {
    document.getElementById(id)?.classList.remove('hidden');
}

function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
}

function openScheduleModal(editId = null, presetDate = '') {
    const form = document.getElementById('schedule-form');
    form.reset();
    document.getElementById('sch-id').value = editId || '';
    document.getElementById('schedule-modal-title').textContent = editId ? '✏️ Edit Jadwal Janjian' : '📅 Buat Janjian Kegiatan Baru';

    if (editId) {
        const ev = state.schedules.find(s => s.id === editId);
        if (!ev) return;
        document.getElementById('sch-title').value = ev.title || '';
        document.getElementById('sch-category').value = ev.category || 'kencan';
        document.getElementById('sch-date').value = ev.date || todayISO();
        document.getElementById('sch-start').value = ev.startTime || '19:00';
        document.getElementById('sch-end').value = ev.endTime || '21:00';
        document.getElementById('sch-location').value = ev.location || '';
        document.getElementById('sch-maps').value = ev.mapsUrl || '';
        document.getElementById('sch-pic').value = ev.pic || 'Berdua';
        document.getElementById('sch-funding').value = ev.fundingMode || 'savings';
        document.getElementById('sch-budget').value = ev.budget || 0;
        document.getElementById('sch-notes').value = ev.notes || '';
        document.getElementById('sch-checklist').value = (ev.checklist || []).map(c => c.text).join('\n');
    } else {
        document.getElementById('sch-date').value = presetDate || offsetDateISO(3);
        document.getElementById('sch-start').value = '19:00';
        document.getElementById('sch-end').value = '21:30';
        document.getElementById('sch-pic').value = 'Berdua';
        document.getElementById('sch-funding').value = 'savings';
        document.getElementById('sch-budget').value = '150000';
    }
    toggleBudgetFieldVisibility();
    openModal('modal-schedule');
}

function toggleBudgetFieldVisibility() {
    const mode = document.getElementById('sch-funding').value;
    const wrap = document.getElementById('sch-budget-wrap');
    if (wrap) wrap.style.opacity = mode === 'free' ? '0.45' : '1';
}

function openCompleteModal(schId) {
    const ev = state.schedules.find(s => s.id === schId);
    if (!ev) return;
    document.getElementById('complete-sch-id').value = schId;
    document.getElementById('complete-sch-name').textContent = ev.title;
    document.getElementById('complete-actual-cost').value = ev.fundingMode === 'free' ? 0 : (ev.budget || 0);
    openModal('modal-complete');
}

function openGoalModal(editId = null) {
    const form = document.getElementById('goal-form');
    form.reset();
    document.getElementById('goal-id').value = editId || '';
    document.getElementById('goal-modal-title').textContent = editId ? '✏️ Edit Target Impian' : '🎯 Tambah Target Impian Bersama';

    if (editId) {
        const g = state.goals.find(item => item.id === editId);
        if (!g) return;
        document.getElementById('goal-title').value = g.title || '';
        document.getElementById('goal-icon').value = g.icon || '🏖️';
        document.getElementById('goal-amount').value = g.targetAmount || 0;
        document.getElementById('goal-date').value = g.targetDate || '';
    } else {
        document.getElementById('goal-icon').value = '🏖️';
    }
    openModal('modal-goal');
}

function openDepositModal() {
    const form = document.getElementById('quick-deposit-form');
    form.reset();
    document.getElementById('dep-date').value = todayISO();
    document.getElementById('dep-name').value = getSessionUser() || '';

    const sel = document.getElementById('dep-schedule');
    sel.innerHTML = '<option value="">💰 Tabungan Umum Bersama</option>';
    state.analytics.alignedPlanned.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `${s.title} (${s.isReady ? 'Siap' : 'Kurang ' + formatShortRupiah(s.shortfall)})`;
        sel.appendChild(opt);
    });
    openModal('modal-deposit');
}

function openIdeasModal() {
    const free = state.analytics?.freeBalance || 0;
    const ideas = [
        { title: 'Sunset Walk & Es Krim Berdua', category: 'kencan', budget: 50000, fundingMode: 'savings', location: 'Taman Kota / Coffee Spot', notes: 'Jalan sore santai sambil ngobrol rencana ke depan.', checklist: ['Pilih jam sore cerah', 'Bawa kamera/HP full baterai'] },
        { title: 'Nonton Bioskop + Dinner Favorit', category: 'kencan', budget: 250000, fundingMode: 'savings', location: 'Mall & Resto Favorit', notes: 'Quality time weekend berdua.', checklist: ['Pesan tiket bioskop', 'Reservasi tempat makan'] },
        { title: 'Olahraga Pagi & Sarapan Sehat', category: 'olahraga', budget: 0, fundingMode: 'free', location: 'Car Free Day / Taman', notes: 'Kegiatan sehat tanpa keluar biaya besar.', checklist: ['Siapkan baju olahraga', 'Bawa botol minum'] },
        { title: 'Weekend Staycation / Short Escape', category: 'liburan', budget: 750000, fundingMode: 'savings', location: 'Villa / Hotel Nyaman', notes: 'Liburan singkat biar makin recharge bareng.', checklist: ['Cari penginapan promo', 'Susun itinerary santai', 'Packing barang berdua'] }
    ];

    const listEl = document.getElementById('ideas-list');
    listEl.innerHTML = ideas.map((idea, idx) => {
        const affordable = idea.budget <= free;
        const cat = CATEGORY_META[idea.category] || CATEGORY_META.lainnya;
        return `
            <div class="glass-card" style="padding:14px; display:flex; justify-content:space-between; align-items:center; gap:12px;">
                <div>
                    <div style="font-weight:700; font-size:0.94rem;">${cat.icon} ${escapeHTML(idea.title)}</div>
                    <div class="text-muted" style="font-size:0.78rem; margin-top:3px;">
                        Budget: <strong>${idea.budget === 0 ? 'Gratis' : formatRupiah(idea.budget)}</strong> •
                        ${affordable
                            ? '<span class="text-emerald">Dana bebas cukup sekarang ✅</span>'
                            : `<span class="text-amber">Perlu nabung ${formatRupiah(idea.budget - free)} lagi</span>`}
                    </div>
                </div>
                <button type="button" class="btn btn-primary btn-sm" data-pick-idea="${idx}">+ Jadwalkan</button>
            </div>
        `;
    }).join('');

    listEl.dataset.ideas = JSON.stringify(ideas);
    openModal('modal-ideas');
}

/* ---------- Event Listeners & Initialization ---------- */
function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.nav-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-section').forEach(sec => {
        sec.classList.toggle('hidden', sec.id !== `tab-${tabName}`);
    });
    renderAll();
}

function bindEvents() {
    // Tab switching
    document.querySelectorAll('.nav-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            history.replaceState(null, '', `#${tab}`);
            switchTab(tab);
        });
    });

    // Header actions
    document.getElementById('btn-refresh-data').addEventListener('click', loadSavingsData);
    document.getElementById('btn-open-deposit').addEventListener('click', openDepositModal);
    document.getElementById('btn-open-new-schedule').addEventListener('click', () => openScheduleModal());
    document.getElementById('btn-suggest-from-balance').addEventListener('click', openIdeasModal);

    // Offline banner actions
    document.getElementById('btn-retry-fetch')?.addEventListener('click', loadSavingsData);
    document.getElementById('btn-enable-demo-offline')?.addEventListener('click', () => {
        state.demoMode = true;
        if (state.schedules.length === 0) {
            state.schedules = [
                {
                    id: uid('sch'),
                    title: 'Coffee & Sunset Date',
                    category: 'kencan',
                    date: offsetDateISO(3),
                    startTime: '16:30',
                    endTime: '19:00',
                    location: 'Kopi Tepi Danau',
                    pic: 'Berdua',
                    budget: 150000,
                    fundingMode: 'savings',
                    notes: 'Ngobrolin target liburan akhir tahun!',
                    checklist: [
                        { id: uid('c'), text: 'Pastikan jadwal kosong sore hari', done: true },
                        { id: uid('c'), text: 'Bawa jaket hangat', done: false }
                    ],
                    status: 'planned',
                    actualCost: 0
                },
                {
                    id: uid('sch'),
                    title: 'Staycation & Kuliner Akhir Bulan',
                    category: 'liburan',
                    date: offsetDateISO(14),
                    startTime: '14:00',
                    endTime: '21:00',
                    location: 'Bandung / Puncak',
                    pic: 'Berdua',
                    budget: 1200000,
                    fundingMode: 'savings',
                    notes: 'Recharge bareng setelah kerja keras sebulan.',
                    checklist: [
                        { id: uid('c'), text: 'Booking penginapan', done: false },
                        { id: uid('c'), text: 'List tempat makan viral', done: false }
                    ],
                    status: 'planned',
                    actualCost: 0
                }
            ];
            saveSchedules(state.schedules);
        }
        document.getElementById('offline-banner')?.classList.add('hidden');
        loadSavingsData();
        showToast('Mode Demo aktif! Semua fitur bisa langsung dicoba.', 'info');
    });

    // Chart mode switch
    document.getElementById('chart-mode-group').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-chart-mode]');
        if (!btn) return;
        state.chartMode = btn.dataset.chartMode;
        document.querySelectorAll('[data-chart-mode]').forEach(b => b.classList.toggle('active', b === btn));
        renderSavingsChart();
    });

    // Chart hover tooltip
    const chartCanvas = document.getElementById('savings-chart');
    const tooltip = document.getElementById('chart-tooltip');
    chartCanvas.addEventListener('mousemove', (e) => {
        const rect = chartCanvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        let nearest = null;
        let minDist = 32;
        for (const p of state.chartPoints) {
            const dist = Math.hypot(mx - p.x, my - p.y);
            if (dist < minDist) {
                minDist = dist;
                nearest = p;
            }
        }

        if (nearest) {
            tooltip.classList.remove('hidden');
            tooltip.innerHTML = `<strong>${escapeHTML(nearest.label)}</strong><br>${formatRupiah(nearest.value)}<br><span style="color:#94a3b8;">${escapeHTML(nearest.sub)}</span>`;
            tooltip.style.left = `${Math.min(rect.width - 170, Math.max(8, nearest.x + 10))}px`;
            tooltip.style.top = `${Math.max(8, nearest.y - 45)}px`;
        } else {
            tooltip.classList.add('hidden');
        }
    });
    chartCanvas.addEventListener('mouseleave', () => tooltip.classList.add('hidden'));

    window.addEventListener('resize', () => {
        if (state.activeTab === 'overview') renderSavingsChart();
    });

    // Goals actions
    document.getElementById('btn-add-goal').addEventListener('click', () => openGoalModal());
    document.getElementById('goals-grid').addEventListener('click', (e) => {
        const editBtn = e.target.closest('[data-goal-edit]');
        const delBtn = e.target.closest('[data-goal-del]');
        if (editBtn) openGoalModal(editBtn.dataset.goalEdit);
        if (delBtn) {
            const id = delBtn.dataset.goalDel;
            if (confirm('Hapus target impian ini?')) {
                state.goals = state.goals.filter(g => g.id !== id);
                saveGoals(state.goals);
                recomputeAndRender();
                showToast('Target impian dihapus.', 'info');
            }
        }
    });

    // Goal form submit
    document.getElementById('goal-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('goal-id').value;
        const goalObj = {
            id: id || uid('goal'),
            title: document.getElementById('goal-title').value.trim(),
            icon: document.getElementById('goal-icon').value.trim() || '🎯',
            targetAmount: Math.max(1, Number(document.getElementById('goal-amount').value) || 0),
            targetDate: document.getElementById('goal-date').value
        };
        if (id) {
            state.goals = state.goals.map(g => g.id === id ? goalObj : g);
            showToast('Target impian diperbarui!', 'success');
        } else {
            state.goals.push(goalObj);
            showToast('Target impian ditambahkan! 🎯', 'success');
        }
        saveGoals(state.goals);
        closeModal('modal-goal');
        recomputeAndRender();
    });

    // Calendar navigation & day selection
    document.getElementById('cal-prev').addEventListener('click', () => {
        state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() - 1, 1);
        renderCalendar();
    });
    document.getElementById('cal-next').addEventListener('click', () => {
        state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() + 1, 1);
        renderCalendar();
    });
    document.getElementById('cal-today').addEventListener('click', () => {
        const now = new Date();
        state.calendarMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        state.selectedCalendarDate = '';
        renderScheduleTab();
    });
    document.getElementById('calendar-grid').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cal-date]');
        if (!btn) return;
        const d = btn.dataset.calDate;
        state.selectedCalendarDate = state.selectedCalendarDate === d ? '' : d;
        renderScheduleTab();
    });
    document.getElementById('calendar-selected-note').addEventListener('click', (e) => {
        if (e.target.id === 'btn-clear-cal-date') {
            state.selectedCalendarDate = '';
            renderScheduleTab();
        }
        if (e.target.id === 'btn-add-on-selected') {
            openScheduleModal(null, state.selectedCalendarDate);
        }
    });

    // Schedule filters & search
    document.getElementById('schedule-filter-chips').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sch-filter]');
        if (!btn) return;
        state.scheduleFilter = btn.dataset.schFilter;
        document.querySelectorAll('[data-sch-filter]').forEach(b => b.classList.toggle('active', b === btn));
        renderScheduleList();
    });
    document.getElementById('schedule-search').addEventListener('input', (e) => {
        state.scheduleSearch = e.target.value;
        renderScheduleList();
    });
    document.getElementById('btn-tab-new-schedule').addEventListener('click', () => openScheduleModal(null, state.selectedCalendarDate));
    document.getElementById('btn-open-ideas').addEventListener('click', openIdeasModal);
    document.getElementById('btn-overview-new-schedule')?.addEventListener('click', () => openScheduleModal());
    document.getElementById('btn-overview-open-calendar')?.addEventListener('click', () => {
        history.replaceState(null, '', '#schedule');
        switchTab('schedule');
    });

    function bindScheduleContainerEvents(containerEl) {
        if (!containerEl) return;
        containerEl.addEventListener('click', (e) => {
            if (e.target.closest('[data-empty-new-sch]')) openScheduleModal(null, state.selectedCalendarDate);
            if (e.target.closest('[data-empty-load-ideas]')) openIdeasModal();

            const editBtn = e.target.closest('[data-sch-edit]');
            if (editBtn) openScheduleModal(editBtn.dataset.schEdit);

            const delBtn = e.target.closest('[data-sch-del]');
            if (delBtn) {
                const id = delBtn.dataset.schDel;
                if (confirm('Hapus jadwal janjian ini?')) {
                    state.schedules = state.schedules.filter(s => s.id !== id);
                    saveSchedules(state.schedules);
                    recomputeAndRender();
                    showToast('Jadwal janjian dihapus.', 'info');
                }
            }

            const completeBtn = e.target.closest('[data-sch-complete]');
            if (completeBtn) openCompleteModal(completeBtn.dataset.schComplete);

            const reopenBtn = e.target.closest('[data-sch-reopen]');
            if (reopenBtn) {
                const id = reopenBtn.dataset.schReopen;
                state.schedules = state.schedules.map(s => s.id === id ? { ...s, status: 'planned', completedAt: null } : s);
                saveSchedules(state.schedules);
                recomputeAndRender();
                showToast('Jadwal dibuka kembali ke daftar rencana.', 'info');
            }

            const icsBtn = e.target.closest('[data-sch-ics]');
            if (icsBtn) {
                const ev = state.schedules.find(s => s.id === icsBtn.dataset.schIcs);
                if (ev) downloadICSFile(ev);
            }
        });

        containerEl.addEventListener('change', (e) => {
            const chk = e.target.closest('[data-toggle-check]');
            if (!chk) return;
            const [schId, checkId] = chk.dataset.toggleCheck.split(':');
            state.schedules = state.schedules.map(s => {
                if (s.id !== schId) return s;
                return {
                    ...s,
                    checklist: (s.checklist || []).map(c => c.id === checkId ? { ...c, done: chk.checked } : c)
                };
            });
            saveSchedules(state.schedules);
            recomputeAndRender();
        });
    }

    bindScheduleContainerEvents(document.getElementById('schedule-list'));
    bindScheduleContainerEvents(document.getElementById('overview-schedules-list'));

    // Schedule form submit
    document.getElementById('sch-funding').addEventListener('change', toggleBudgetFieldVisibility);
    document.getElementById('schedule-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('sch-id').value;
        const fundingMode = document.getElementById('sch-funding').value;
        const existing = id ? state.schedules.find(s => s.id === id) : null;

        const checklistLines = document.getElementById('sch-checklist').value
            .split('\n')
            .map(l => l.trim())
            .filter(Boolean);

        const checklist = checklistLines.map(text => {
            const prev = existing?.checklist?.find(c => c.text === text);
            return prev ? prev : { id: uid('chk'), text, done: false };
        });

        const obj = {
            id: id || uid('sch'),
            title: document.getElementById('sch-title').value.trim(),
            category: document.getElementById('sch-category').value,
            date: document.getElementById('sch-date').value,
            startTime: document.getElementById('sch-start').value,
            endTime: document.getElementById('sch-end').value,
            location: document.getElementById('sch-location').value.trim(),
            mapsUrl: document.getElementById('sch-maps').value.trim(),
            pic: document.getElementById('sch-pic').value.trim() || 'Berdua',
            fundingMode,
            budget: fundingMode === 'free' ? 0 : Math.max(0, Number(document.getElementById('sch-budget').value) || 0),
            notes: document.getElementById('sch-notes').value.trim(),
            checklist,
            status: existing?.status || 'planned',
            actualCost: existing?.actualCost || 0,
            completedAt: existing?.completedAt || null,
            createdAt: existing?.createdAt || new Date().toISOString()
        };

        if (id) {
            state.schedules = state.schedules.map(s => s.id === id ? obj : s);
            showToast('Jadwal janjian berhasil diperbarui! ✨', 'success');
        } else {
            state.schedules.push(obj);
            showToast('Janjian baru berhasil dijadwalkan! 💕', 'success');
        }
        saveSchedules(state.schedules);
        closeModal('modal-schedule');
        recomputeAndRender();
    });

    // Complete modal submit
    document.getElementById('complete-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('complete-sch-id').value;
        const actualCost = Math.max(0, Number(document.getElementById('complete-actual-cost').value) || 0);
        state.schedules = state.schedules.map(s => s.id === id
            ? { ...s, status: 'completed', actualCost, completedAt: new Date().toISOString() }
            : s);
        saveSchedules(state.schedules);
        closeModal('modal-complete');
        recomputeAndRender();
        showToast('Yeay! Kegiatan selesai dan saldo bersih diperbarui ✅', 'success');
    });

    // Pick idea -> prefill schedule
    document.getElementById('ideas-list').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pick-idea]');
        if (!btn) return;
        const ideas = JSON.parse(document.getElementById('ideas-list').dataset.ideas || '[]');
        const idea = ideas[Number(btn.dataset.pickIdea)];
        if (!idea) return;

        closeModal('modal-ideas');
        openScheduleModal();
        document.getElementById('sch-title').value = idea.title;
        document.getElementById('sch-category').value = idea.category;
        document.getElementById('sch-location').value = idea.location;
        document.getElementById('sch-funding').value = idea.fundingMode;
        document.getElementById('sch-budget').value = idea.budget;
        document.getElementById('sch-notes').value = idea.notes;
        document.getElementById('sch-checklist').value = idea.checklist.join('\n');
        toggleBudgetFieldVisibility();
    });

    // Quick Deposit modal submit
    document.getElementById('quick-deposit-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btn-dep-submit');
        const tgl = document.getElementById('dep-date').value;
        const nama = document.getElementById('dep-name').value.trim();
        const jumlah = Math.max(1, Number(document.getElementById('dep-amount').value) || 0);
        const schSelect = document.getElementById('dep-schedule');
        const schId = schSelect.value;
        const note = document.getElementById('dep-note').value.trim();

        const combinedNote = [
            schId ? `Untuk: ${schSelect.options[schSelect.selectedIndex]?.textContent}` : '',
            note
        ].filter(Boolean).join(' • ');

        if (combinedNote || schId) {
            saveDepositMeta(tgl, nama, jumlah, { scheduleId: schId, note: combinedNote });
        }

        if (state.demoMode) {
            state.rawSavings.push({ tanggal: tgl, nama, jumlah });
            closeModal('modal-deposit');
            recomputeAndRender();
            showToast(`Setoran demo ${formatRupiah(jumlah)} ditambahkan!`, 'success');
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<div class="spinner"></div> Menyimpan...';
        try {
            const fd = new FormData();
            fd.append('tanggal', tgl);
            fd.append('nama', nama);
            fd.append('jumlah', String(jumlah));
            fd.append('action', 'saveData');
            await fetch(SCRIPT_URL, { method: 'POST', body: fd });
            closeModal('modal-deposit');
            showToast(`Setoran ${formatRupiah(jumlah)} berhasil dicatat ke server! 🎉`, 'success');
            await loadSavingsData();
        } catch (err) {
            console.error(err);
            showToast('Gagal menyimpan setoran ke server.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '💾 Simpan Setoran';
        }
    });

    // History filters & CSV
    document.getElementById('history-search').addEventListener('input', (e) => {
        state.historySearch = e.target.value;
        renderHistoryTab();
    });
    document.getElementById('filter-person').addEventListener('change', (e) => {
        state.historyPerson = e.target.value;
        renderHistoryTab();
    });
    document.getElementById('filter-month').addEventListener('change', (e) => {
        state.historyMonth = e.target.value;
        renderHistoryTab();
    });
    document.getElementById('filter-sort').addEventListener('change', (e) => {
        state.historySort = e.target.value;
        renderHistoryTab();
    });
    document.getElementById('btn-export-csv').addEventListener('click', () => {
        exportSavingsCSV(getFilteredHistoryRows());
        showToast('Laporan CSV berhasil diunduh.', 'success');
    });

    // Settings form & backup
    document.getElementById('settings-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const theme = document.getElementById('set-aurora-theme').value;
        state.settings = saveSettings({
            coupleTitle: document.getElementById('set-couple-title').value.trim() || 'Tabungan & Janjian Kita',
            monthlyTarget: Math.max(10000, Number(document.getElementById('set-monthly-target').value) || 1000000),
            auroraTheme: theme
        });
        if (typeof window.setAuroraTheme === 'function') {
            window.setAuroraTheme(theme);
        }
        recomputeAndRender();
        showToast('Pengaturan berhasil disimpan!', 'success');
    });

    document.getElementById('btn-export-json').addEventListener('click', () => {
        const data = exportAllLocalData();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `backup-tabungan-janjian-${todayISO()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('File backup JSON berhasil diunduh.', 'success');
    });

    document.getElementById('import-json-input').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            importAllLocalData(JSON.parse(text));
            state.schedules = getSchedules();
            state.goals = getGoals();
            state.settings = getSettings();
            if (typeof window.setAuroraTheme === 'function') {
                window.setAuroraTheme(state.settings.auroraTheme);
            }
            recomputeAndRender();
            showToast('Backup JSON berhasil diimpor!', 'success');
        } catch (err) {
            showToast(`Gagal impor: ${err.message}`, 'error');
        } finally {
            e.target.value = '';
        }
    });

    document.getElementById('btn-toggle-demo').addEventListener('click', () => {
        state.demoMode = !state.demoMode;
        loadSavingsData();
        showToast(state.demoMode ? 'Mode Demo diaktifkan.' : 'Kembali ke data server asli.', 'info');
    });

    document.getElementById('btn-reset-local').addEventListener('click', () => {
        if (!confirm('Hapus semua jadwal janjian, target impian, dan catatan lokal? (Data di Google Sheet tetap aman)')) return;
        state.schedules = [];
        state.goals = [];
        saveSchedules([]);
        saveGoals([]);
        recomputeAndRender();
        showToast('Data lokal berhasil direset.', 'info');
    });

    document.getElementById('btn-copy-gas')?.addEventListener('click', async () => {
        const code = document.getElementById('gas-snippet')?.textContent || '';
        try {
            await navigator.clipboard.writeText(code);
            showToast('Contoh kode Apps Script disalin!', 'success');
        } catch {
            showToast('Silakan salin kode secara manual dari kotak di bawah.', 'info');
        }
    });

    // Close modals via [data-close-modal] or backdrop click
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
        btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach(bd => {
        bd.addEventListener('click', (e) => {
            if (e.target === bd) bd.classList.add('hidden');
        });
    });

    document.getElementById('btn-dash-logout')?.addEventListener('click', () => {
        clearSessionUser();
        window.location.replace('index.html');
    });
}

function init() {
    if (!getSessionUser()) {
        window.location.replace('index.html');
        return;
    }
    const hash = window.location.hash.replace('#', '');
    if (['overview', 'schedule', 'history', 'settings'].includes(hash)) {
        state.activeTab = hash;
    }
    bindEvents();
    switchTab(state.activeTab);
    loadSavingsData();
}

window.addEventListener('DOMContentLoaded', init);

})();
