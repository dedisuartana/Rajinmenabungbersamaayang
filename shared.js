(function (global) {
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxLigCBg2-W5a9grqqNAs44Li94HYVXfCMrZeF7SNAErnKyo_8-O_UtGhPLlbvcFUb_VQ/exec';

const STORAGE_KEYS = {
    USER: 'ayang_session_user',
    SCHEDULES: 'ayang_schedules_v2',
    GOALS: 'ayang_goals_v2',
    SETTINGS: 'ayang_settings_v2',
    CACHE_SAVINGS: 'ayang_savings_cache_v2',
    CACHE_TIME: 'ayang_savings_cache_time_v2',
    DEPOSIT_META: 'ayang_deposit_meta_v2'
};

const CATEGORY_META = {
    kencan: { label: 'Kencan & Kuliner', icon: '🍽️', color: '#ec4899' },
    liburan: { label: 'Liburan & Trip', icon: '✈️', color: '#06b6d4' },
    hadiah: { label: 'Belanja & Hadiah', icon: '🎁', color: '#a855f7' },
    olahraga: { label: 'Olahraga & Sehat', icon: '🏃', color: '#10b981' },
    nabung: { label: 'Nabung Bareng', icon: '💰', color: '#f59e0b' },
    lainnya: { label: 'Kegiatan Lain', icon: '✨', color: '#6366f1' }
};

const DEFAULT_SETTINGS = {
    coupleTitle: 'Tabungan & Janjian Kita',
    monthlyTarget: 1000000,
    auroraTheme: 'violetMint'
};

const DEMO_SAVINGS_DATA = [
    { tanggal: offsetDateISO(-28), nama: 'Ayang', jumlah: 150000 },
    { tanggal: offsetDateISO(-26), nama: 'Kamu', jumlah: 200000 },
    { tanggal: offsetDateISO(-21), nama: 'Ayang', jumlah: 100000 },
    { tanggal: offsetDateISO(-18), nama: 'Kamu', jumlah: 150000 },
    { tanggal: offsetDateISO(-14), nama: 'Ayang', jumlah: 250000 },
    { tanggal: offsetDateISO(-10), nama: 'Kamu', jumlah: 100000 },
    { tanggal: offsetDateISO(-5), nama: 'Ayang', jumlah: 200000 },
    { tanggal: offsetDateISO(-2), nama: 'Kamu', jumlah: 300000 },
    { tanggal: offsetDateISO(0), nama: 'Ayang', jumlah: 150000 }
];

function offsetDateISO(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return toLocalISODate(d);
}

function toLocalISODate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function todayISO() {
    return toLocalISODate(new Date());
}

function escapeHTML(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatRupiah(angka) {
    const num = Number(angka) || 0;
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(num);
}

function formatShortRupiah(angka) {
    const n = Number(angka) || 0;
    if (Math.abs(n) >= 1_000_000_000) return `Rp ${(n / 1_000_000_000).toFixed(1)}M`;
    if (Math.abs(n) >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1)}Jt`;
    if (Math.abs(n) >= 1_000) return `Rp ${Math.round(n / 1_000)}rb`;
    return `Rp ${n}`;
}

function parseAmount(raw) {
    if (typeof raw === 'number' && !Number.isNaN(raw)) {
        return Math.max(0, Math.round(raw));
    }
    const str = String(raw ?? '').trim();
    if (!str) return 0;
    // Handle Rp 50.000,00 or 50,000 or 50000
    const cleaned = str.replace(/[^0-9,-]+/g, '');
    const intPart = cleaned.split(',')[0];
    const parsed = parseInt(intPart, 10);
    return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
}

const MONTH_NAMES_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_FULL_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function formatDateDisplay(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '-';
    const [y, m, d] = isoDate.split('-').map(Number);
    return `${d} ${MONTH_NAMES_ID[m - 1]} ${y}`;
}

function formatDateFullID(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '-';
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return `${DAY_NAMES_ID[dt.getDay()]}, ${d} ${MONTH_FULL_ID[m - 1]} ${y}`;
}

function formatMonthLabel(monthKey) {
    if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
    const [y, m] = monthKey.split('-').map(Number);
    return `${MONTH_NAMES_ID[m - 1]} ${y}`;
}

function parseFlexibleDate(val) {
    if (!val) return null;
    const str = String(val).trim();
    if (!str || str === '-') return null;

    // Case 1: YYYY-MM-DD (or starts with YYYY-MM-DD)
    const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
        // If full ISO timestamp with Z, convert to local date carefully
        if (str.includes('T') && (str.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(str))) {
            const parsed = new Date(str);
            if (!Number.isNaN(parsed.getTime())) {
                const iso = toLocalISODate(parsed);
                return {
                    dateObj: new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()),
                    isoDate: iso,
                    monthKey: iso.slice(0, 7),
                    display: formatDateDisplay(iso)
                };
            }
        }
        const y = Number(isoMatch[1]);
        const m = Number(isoMatch[2]);
        const d = Number(isoMatch[3]);
        const iso = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
        return {
            dateObj: new Date(y, m - 1, d),
            isoDate: iso,
            monthKey: iso.slice(0, 7),
            display: formatDateDisplay(iso)
        };
    }

    // Case 2: DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
        const d = Number(dmyMatch[1]);
        const m = Number(dmyMatch[2]);
        const y = Number(dmyMatch[3]);
        const dt = new Date(y, m - 1, d);
        const iso = toLocalISODate(dt);
        return {
            dateObj: dt,
            isoDate: iso,
            monthKey: iso.slice(0, 7),
            display: formatDateDisplay(iso)
        };
    }

    // Case 3: Native Date parse fallback
    const fallback = new Date(str);
    if (!Number.isNaN(fallback.getTime())) {
        const iso = toLocalISODate(fallback);
        return {
            dateObj: new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate()),
            isoDate: iso,
            monthKey: iso.slice(0, 7),
            display: formatDateDisplay(iso)
        };
    }

    return null;
}

function normalizeSavingsRows(rawArray) {
    if (!Array.isArray(rawArray)) return [];
    const metaMap = getDepositMetaMap();

    return rawArray.map((row, idx) => {
        const rawTgl = row.tanggal || row.Tanggal || row.TANGGAL || '';
        const rawNama = row.nama || row.Nama || row.NAMA || 'Anonim';
        const rawJumlah = row.jumlah !== undefined ? row.jumlah : (row.Jumlah !== undefined ? row.Jumlah : (row.JUMLAH !== undefined ? row.JUMLAH : 0));

        const parsedDate = parseFlexibleDate(rawTgl);
        const jumlah = parseAmount(rawJumlah);
        const nama = String(rawNama).trim() || 'Anonim';
        const isoDate = parsedDate ? parsedDate.isoDate : '';
        const metaKey = `${isoDate}|${nama.toLowerCase()}|${jumlah}`;
        const localMeta = metaMap[metaKey] || null;

        return {
            id: `sav_${idx}`,
            isoDate,
            monthKey: parsedDate ? parsedDate.monthKey : '',
            displayDate: parsedDate ? parsedDate.display : (String(rawTgl) || '-'),
            nama,
            jumlah,
            note: localMeta?.note || row.catatan || row.Catatan || '',
            linkedScheduleId: localMeta?.scheduleId || ''
        };
    });
}

/* ---------- Storage Helpers ---------- */
function readJSON(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function writeJSON(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.warn('Gagal menyimpan ke localStorage:', e);
    }
}

function getSessionUser() {
    return sessionStorage.getItem(STORAGE_KEYS.USER) || localStorage.getItem(STORAGE_KEYS.USER) || '';
}

function setSessionUser(username) {
    const clean = String(username || '').trim();
    if (!clean) return;
    sessionStorage.setItem(STORAGE_KEYS.USER, clean);
    localStorage.setItem(STORAGE_KEYS.USER, clean);
}

function clearSessionUser() {
    sessionStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.USER);
}

function getSchedules() {
    return readJSON(STORAGE_KEYS.SCHEDULES, []);
}

function saveSchedules(list) {
    writeJSON(STORAGE_KEYS.SCHEDULES, list);
}

function getGoals() {
    return readJSON(STORAGE_KEYS.GOALS, []);
}

function saveGoals(list) {
    writeJSON(STORAGE_KEYS.GOALS, list);
}

function getSettings() {
    return { ...DEFAULT_SETTINGS, ...readJSON(STORAGE_KEYS.SETTINGS, {}) };
}

function saveSettings(partial) {
    const merged = { ...getSettings(), ...partial };
    writeJSON(STORAGE_KEYS.SETTINGS, merged);
    return merged;
}

function getCachedSavings() {
    return {
        rows: readJSON(STORAGE_KEYS.CACHE_SAVINGS, []),
        cachedAt: localStorage.getItem(STORAGE_KEYS.CACHE_TIME) || ''
    };
}

function setCachedSavings(rawArray) {
    writeJSON(STORAGE_KEYS.CACHE_SAVINGS, rawArray);
    localStorage.setItem(STORAGE_KEYS.CACHE_TIME, new Date().toISOString());
}

function getDepositMetaMap() {
    return readJSON(STORAGE_KEYS.DEPOSIT_META, {});
}

function saveDepositMeta(isoDate, nama, jumlah, meta) {
    const map = getDepositMetaMap();
    const key = `${isoDate}|${String(nama || '').trim().toLowerCase()}|${parseAmount(jumlah)}`;
    map[key] = { ...meta, savedAt: new Date().toISOString() };
    writeJSON(STORAGE_KEYS.DEPOSIT_META, map);
}

function exportAllLocalData() {
    return {
        version: 2,
        exportedAt: new Date().toISOString(),
        schedules: getSchedules(),
        goals: getGoals(),
        settings: getSettings(),
        depositMeta: getDepositMetaMap()
    };
}

function importAllLocalData(payload) {
    if (!payload || typeof payload !== 'object') {
        throw new Error('Format file backup tidak valid.');
    }
    if (Array.isArray(payload.schedules)) saveSchedules(payload.schedules);
    if (Array.isArray(payload.goals)) saveGoals(payload.goals);
    if (payload.settings && typeof payload.settings === 'object') saveSettings(payload.settings);
    if (payload.depositMeta && typeof payload.depositMeta === 'object') {
        writeJSON(STORAGE_KEYS.DEPOSIT_META, payload.depositMeta);
    }
}

/* ---------- Financial & Schedule Alignment Engine ---------- */
function daysBetweenISO(startISO, endISO) {
    if (!startISO || !endISO) return 0;
    const [sy, sm, sd] = startISO.split('-').map(Number);
    const [ey, em, ed] = endISO.split('-').map(Number);
    const s = new Date(sy, sm - 1, sd);
    const e = new Date(ey, em - 1, ed);
    return Math.round((e - s) / 86400000);
}

function formatCountdown(daysLeft) {
    if (daysLeft === 0) return 'Hari Ini!';
    if (daysLeft === 1) return 'Besok';
    if (daysLeft > 1) return `H-${daysLeft}`;
    return `Terlewat ${Math.abs(daysLeft)}h`;
}

function computeDashboardAnalytics(savingsRows, schedules, goals, settings) {
    const today = todayISO();
    const currentMonthKey = today.slice(0, 7);

    // 1. Totals & Contributors
    let grossSavings = 0;
    const contributorMap = new Map();
    const dailyMap = new Map();
    const monthlyMap = new Map();
    let maxDeposit = null;
    let thisMonthSavings = 0;
    let lastMonthSavings = 0;

    const now = new Date();
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthKey = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

    const sortedRows = [...savingsRows].sort((a, b) => (a.isoDate || '').localeCompare(b.isoDate || ''));

    for (const row of sortedRows) {
        grossSavings += row.jumlah;
        if (!maxDeposit || row.jumlah > maxDeposit.jumlah) {
            maxDeposit = row;
        }

        // Contributors
        const nameKey = row.nama;
        if (!contributorMap.has(nameKey)) {
            contributorMap.set(nameKey, { nama: nameKey, total: 0, count: 0, lastDate: '' });
        }
        const c = contributorMap.get(nameKey);
        c.total += row.jumlah;
        c.count += 1;
        if (row.isoDate && row.isoDate > c.lastDate) c.lastDate = row.isoDate;

        // Daily & Monthly
        if (row.isoDate) {
            dailyMap.set(row.isoDate, (dailyMap.get(row.isoDate) || 0) + row.jumlah);
        }
        if (row.monthKey) {
            monthlyMap.set(row.monthKey, (monthlyMap.get(row.monthKey) || 0) + row.jumlah);
            if (row.monthKey === currentMonthKey) thisMonthSavings += row.jumlah;
            if (row.monthKey === prevMonthKey) lastMonthSavings += row.jumlah;
        }
    }

    const contributors = Array.from(contributorMap.values())
        .sort((a, b) => b.total - a.total)
        .map(c => ({
            ...c,
            pct: grossSavings > 0 ? Math.round((c.total / grossSavings) * 100) : 0,
            avg: c.count > 0 ? Math.round(c.total / c.count) : 0
        }));

    // 2. Saving Velocity & Streak
    const uniqueDates = Array.from(dailyMap.keys()).sort();
    let activeSpanDays = 1;
    if (uniqueDates.length >= 2) {
        activeSpanDays = Math.max(1, daysBetweenISO(uniqueDates[0], today) + 1);
    } else if (uniqueDates.length === 1) {
        activeSpanDays = Math.max(1, daysBetweenISO(uniqueDates[0], today) + 1);
    }
    const dailyVelocity = grossSavings > 0 ? Math.round(grossSavings / Math.min(activeSpanDays, 60)) : 0;
    const weeklyVelocity = dailyVelocity * 7;

    // Streak (consecutive days ending today or yesterday)
    let streakDays = 0;
    if (uniqueDates.length > 0) {
        const dateSet = new Set(uniqueDates);
        let cursor = dateSet.has(today) ? today : offsetDateISO(-1);
        while (dateSet.has(cursor)) {
            streakDays += 1;
            const [y, m, d] = cursor.split('-').map(Number);
            const prev = new Date(y, m - 1, d - 1);
            cursor = toLocalISODate(prev);
        }
    }

    // 3. Schedule Alignment (Net Balance, Allocated, Ready Status)
    const completedSchedules = schedules
        .filter(s => s.status === 'completed')
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const realizedSpent = completedSchedules.reduce((sum, s) => {
        if (s.fundingMode === 'free') return sum;
        const cost = Number(s.actualCost) > 0 ? Number(s.actualCost) : (Number(s.budget) || 0);
        return sum + cost;
    }, 0);

    const netBalance = Math.max(0, grossSavings - realizedSpent);

    const plannedSchedules = schedules
        .filter(s => s.status !== 'completed')
        .sort((a, b) => (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31'));

    let remainingPool = netBalance;
    let totalPlannedBudget = 0;
    let totalAllocated = 0;
    let readyCount = 0;

    const alignedPlanned = plannedSchedules.map(s => {
        const budget = s.fundingMode === 'free' ? 0 : (Number(s.budget) || 0);
        const daysLeft = s.date ? daysBetweenISO(today, s.date) : 0;

        let allocated = 0;
        let shortfall = 0;
        let pct = 100;
        let isReady = true;

        if (budget > 0) {
            totalPlannedBudget += budget;
            allocated = Math.min(remainingPool, budget);
            remainingPool = Math.max(0, remainingPool - allocated);
            totalAllocated += allocated;
            shortfall = Math.max(0, budget - allocated);
            pct = Math.min(100, Math.round((allocated / budget) * 100));
            isReady = shortfall === 0;
        }

        if (isReady) readyCount += 1;

        const dailyNeeded = (shortfall > 0 && daysLeft > 0) ? Math.ceil(shortfall / daysLeft) : shortfall;
        let estReadyDate = null;
        if (shortfall > 0 && dailyVelocity > 0) {
            const daysNeeded = Math.ceil(shortfall / dailyVelocity);
            estReadyDate = offsetDateISO(daysNeeded);
        }

        return {
            ...s,
            budget,
            daysLeft,
            countdownLabel: formatCountdown(daysLeft),
            allocated,
            shortfall,
            pct,
            isReady,
            dailyNeeded,
            estReadyDate
        };
    });

    const freeBalance = Math.max(0, netBalance - totalAllocated);
    const nextEvent = alignedPlanned.find(e => e.daysLeft >= 0) || alignedPlanned[0] || null;

    // 4. Goals alignment
    const alignedGoals = goals.map(g => {
        const target = Math.max(1, Number(g.targetAmount) || 1);
        const pct = Math.min(100, Math.round((netBalance / target) * 100));
        const shortfall = Math.max(0, target - netBalance);
        const estDays = (shortfall > 0 && dailyVelocity > 0) ? Math.ceil(shortfall / dailyVelocity) : 0;
        return {
            ...g,
            targetAmount: target,
            currentAmount: Math.min(netBalance, target),
            pct,
            shortfall,
            isReached: netBalance >= target,
            estReadyDate: estDays > 0 ? offsetDateISO(estDays) : null
        };
    });

    // 5. Series for Charts
    const cumulativeSeries = [];
    let running = 0;
    for (const d of uniqueDates) {
        const daySum = dailyMap.get(d) || 0;
        running += daySum;
        cumulativeSeries.push({
            date: d,
            label: formatDateDisplay(d),
            daily: daySum,
            cumulative: running
        });
    }

    const monthlySeries = Array.from(monthlyMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([key, total]) => ({
            monthKey: key,
            label: formatMonthLabel(key),
            total
        }));

    const monthlyTarget = Math.max(1, Number(settings?.monthlyTarget) || 1000000);
    const monthlyTargetPct = Math.min(100, Math.round((thisMonthSavings / monthlyTarget) * 100));

    return {
        grossSavings,
        realizedSpent,
        netBalance,
        totalPlannedBudget,
        totalAllocated,
        freeBalance,
        thisMonthSavings,
        lastMonthSavings,
        monthlyTarget,
        monthlyTargetPct,
        contributors,
        maxDeposit,
        dailyVelocity,
        weeklyVelocity,
        streakDays,
        txCount: sortedRows.length,
        alignedPlanned,
        completedSchedules,
        readyCount,
        nextEvent,
        alignedGoals,
        cumulativeSeries,
        monthlySeries
    };
}

/* ---------- External Share & Calendar Builders ---------- */
function buildGoogleCalendarUrl(event) {
    const title = encodeURIComponent(`💑 ${event.title}`);
    const dateClean = (event.date || todayISO()).replace(/-/g, '');
    const startClean = ((event.startTime || '19:00') + ':00').replace(/:/g, '').slice(0, 6);
    const endClean = ((event.endTime || '21:00') + ':00').replace(/:/g, '').slice(0, 6);
    const dates = `${dateClean}T${startClean}/${dateClean}T${endClean}`;
    const location = encodeURIComponent(event.location || '');
    const budgetText = event.fundingMode === 'free' ? 'Quality Time (Rp 0)' : formatRupiah(event.budget || 0);
    const details = encodeURIComponent(
        `Janjian Kegiatan Pasangan\n` +
        `Kategori: ${(CATEGORY_META[event.category] || CATEGORY_META.lainnya).label}\n` +
        `Estimasi Budget: ${budgetText}\n` +
        `PIC: ${event.pic || 'Berdua'}\n` +
        (event.notes ? `Catatan: ${event.notes}` : '')
    );
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dates}&location=${location}&details=${details}`;
}

function downloadICSFile(event) {
    const dateClean = (event.date || todayISO()).replace(/-/g, '');
    const startClean = ((event.startTime || '19:00') + ':00').replace(/:/g, '').slice(0, 6);
    const endClean = ((event.endTime || '21:00') + ':00').replace(/:/g, '').slice(0, 6);
    const budgetText = event.fundingMode === 'free' ? 'Quality Time (Rp 0)' : formatRupiah(event.budget || 0);
    const desc = `Estimasi Budget: ${budgetText} | PIC: ${event.pic || 'Berdua'}${event.notes ? ' | ' + event.notes : ''}`;

    const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//RajinMenabungBersamaAyang//ID',
        'BEGIN:VEVENT',
        `UID:${event.id || Date.now()}@rajinmenabung`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
        `DTSTART:${dateClean}T${startClean}`,
        `DTEND:${dateClean}T${endClean}`,
        `SUMMARY:${event.title}`,
        `LOCATION:${event.location || ''}`,
        `DESCRIPTION:${desc}`,
        'END:VEVENT',
        'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `janjian-${(event.title || 'kegiatan').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function buildWhatsAppShareUrl(event) {
    const cat = CATEGORY_META[event.category] || CATEGORY_META.lainnya;
    const statusLine = event.fundingMode === 'free'
        ? 'Gratis / Quality Time ✨'
        : (event.isReady
            ? `Dana Tabungan SIAP (${formatRupiah(event.budget)}) ✅`
            : `Terkumpul ${formatRupiah(event.allocated)} dari ${formatRupiah(event.budget)} (Kurang ${formatRupiah(event.shortfall)}) ⏳`);

    const msg =
        `Hai Ayang! 💕 Yuk cek jadwal janjian kita:\n\n` +
        `${cat.icon} *${event.title}*\n` +
        `📅 ${formatDateFullID(event.date)}\n` +
        `⏰ ${event.startTime || '19:00'} - ${event.endTime || '21:00'}\n` +
        `📍 ${event.location || 'Menyusul'}\n` +
        `💰 Status Dana: ${statusLine}\n` +
        (event.notes ? `📝 Catatan: ${event.notes}\n` : '') +
        `\nSemangat nabung bareng terus ya! 🫶`;

    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

function exportSavingsCSV(rows) {
    const header = ['Tanggal', 'Nama Penabung', 'Jumlah (Rp)', 'Catatan'];
    const lines = [header.join(',')];
    rows.forEach(r => {
        const vals = [
            `"${(r.displayDate || '').replace(/"/g, '""')}"`,
            `"${(r.nama || '').replace(/"/g, '""')}"`,
            r.jumlah,
            `"${(r.note || '').replace(/"/g, '""')}"`
        ];
        lines.push(vals.join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tabungan-kita-${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}


global.AppShared = {
    SCRIPT_URL,
    CATEGORY_META,
    DEFAULT_SETTINGS,
    DEMO_SAVINGS_DATA,
    offsetDateISO,
    toLocalISODate,
    todayISO,
    escapeHTML,
    formatRupiah,
    formatShortRupiah,
    parseAmount,
    formatDateDisplay,
    formatDateFullID,
    formatMonthLabel,
    parseFlexibleDate,
    normalizeSavingsRows,
    getSessionUser,
    setSessionUser,
    clearSessionUser,
    getSchedules,
    saveSchedules,
    getGoals,
    saveGoals,
    getSettings,
    saveSettings,
    getCachedSavings,
    setCachedSavings,
    getDepositMetaMap,
    saveDepositMeta,
    exportAllLocalData,
    importAllLocalData,
    daysBetweenISO,
    formatCountdown,
    computeDashboardAnalytics,
    buildGoogleCalendarUrl,
    downloadICSFile,
    buildWhatsAppShareUrl,
    exportSavingsCSV
};
})(typeof window !== 'undefined' ? window : globalThis);
