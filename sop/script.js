// ==========================================================================
// SOP AP Builder Pro v4.0 by Anwar Hidayat (Build 4.14)
// Standar PermenPANRB No. 35/2012
// - Proteksi anti-meluap 2 lapis di Halaman 1 (compact-meta + headerOnly fallback)
// - Pembatasan ketat koordinat panah & label di dalam batas tabel/halaman
// - Auto-repair & detektor visual langkah yatim (tanpa panah masuk)
// - Blokir PermenPANRB 35/2012, Inline Edit penuh, Anti-Hyphen Header/Mutu Baku/Keterangan
// - Inline Off-Page Connector (Opsi A), Zoom, Landscape, Daftar Tilik, AI Multimodal, & CSV utuh
// ==========================================================================

var PAPER_MODES = {
    'a4-portrait':  { w: '210mm', h: '297mm', landscape: false, label: 'A4 Portrait' },
    'a4-landscape': { w: '297mm', h: '210mm', landscape: true,  label: 'A4 Landscape' },
    'f4-portrait':  { w: '215mm', h: '330mm', landscape: false, label: 'F4 Portrait' },
    'f4-landscape': { w: '330mm', h: '215mm', landscape: true,  label: 'F4 Landscape' }
};

var FONT_PRESETS = {
    10: { body: '10pt', th: '10pt', meta: '10pt', title: '10pt', instansi: '10pt' },
    11: { body: '11pt', th: '11pt', meta: '11pt', title: '11pt', instansi: '11pt' },
    12: { body: '12pt', th: '12pt', meta: '12pt', title: '12pt', instansi: '12pt' }
};

var currentPaperMode = 'a4-portrait';
var currentFontSize = 11;
var currentOffPageStyle = 'none';
var currentZoomMode = '1';
var isManualNomorSOP = false;
var customLogoDataUrl = '';
var totalPages = 1;
var currentCrossPagePlan = null;

var showHistoris = false;
var historisList = [
    { yangDiubah: '', isiPerubahan: '', tglBerlaku: '' }
];

var showDaftarTilik = false;

var editingDasarIdx = -1;
var editingKetIdx = -1;
var editingPelIdx = -1;

// Konfigurasi & State Asisten AI (tertanam di kode — user tidak perlu input di browser)
var AI_WORKER_URL = 'https://puskesmas-sop-ai.sip-puskesmas-jambesari.workers.dev';
var AI_APP_TOKEN  = 'SOP_JAMBESARI_2026';
var currentAIMode = 'create';
var lastAISnapshot = null;
var aiRefFiles = [];
var AI_MAX_FILES = 3;
var AI_MAX_TOTAL_BYTES = 4 * 1024 * 1024;

var dasarHukumList = [
    "Undang-Undang Nomor 17 Tahun 2023 tentang Kesehatan",
    "Peraturan Menteri Kesehatan Nomor 19 Tahun 2024 tentang Penyelenggaraan Pusat Kesehatan Masyarakat"
];

var keterkaitanList = [
    "SOP Pendaftaran Pasien Rawat Jalan",
    "SOP Rekam Medis Pasien"
];

var pelaksanaList = [
    "Pendaftaran",
    "Perawat Ranap",
    "Dokter Jaga"
];

var stepsList = [
    {
        kegiatan: "Menerima kedatangan pemohon beserta berkas persyaratan pendaftaran rawat inap",
        pelaksana: "Pendaftaran",
        jenis: "start",
        waktu: "2 Menit",
        kelengkapan: "KTP / Rujukan",
        output: "Berkas diterima",
        keterangan: "",
        nextTarget: "",
        q1: "", target1: "", q2: "", target2: ""
    },
    {
        kegiatan: "Meneliti kelengkapan berkas persyaratan dan identitas pemohon",
        pelaksana: "Pendaftaran",
        jenis: "decision",
        waktu: "2 Menit",
        kelengkapan: "Berkas & RM",
        output: "Status kelengkapan",
        keterangan: "",
        nextTarget: "",
        q1: "Lengkap", target1: "3", q2: "Tidak", target2: "1"
    },
    {
        kegiatan: "Menginput data rekam medis ke dalam sistem e-Puskesmas/SIMPUS dan membuat kartu rawat inap",
        pelaksana: "Pendaftaran",
        jenis: "process",
        waktu: "5 Menit",
        kelengkapan: "SIMPUS",
        output: "Kartu Rawat Inap",
        keterangan: "",
        nextTarget: "",
        q1: "", target1: "", q2: "", target2: ""
    },
    {
        kegiatan: "Melakukan serah terima pasien dan berkas rekam medis ke ruang perawatan",
        pelaksana: "Perawat Ranap",
        jenis: "end",
        waktu: "5 Menit",
        kelengkapan: "Berkas RM",
        output: "Pasien diterima",
        keterangan: "",
        nextTarget: "",
        q1: "", target1: "", q2: "", target2: ""
    }
];

function getTodayISO() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
}

function getTodayFileStamp() {
    var d = new Date();
    var day = String(d.getDate()).padStart(2, '0');
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var y = d.getFullYear();
    return day + '-' + m + '-' + y;
}

window.addEventListener('DOMContentLoaded', function () {
    var now = new Date();
    var todayISO = getTodayISO();
    var currentYear = String(now.getFullYear());

    var elTglBuat = document.getElementById('inpTglBuat');
    var elTglEfektif = document.getElementById('inpTglEfektif');
    var elTahun = document.getElementById('inpTahun');

    if (elTglBuat && !elTglBuat.value) elTglBuat.value = todayISO;
    if (elTglEfektif && !elTglEfektif.value) elTglEfektif.value = todayISO;
    if (elTahun && !elTahun.value.trim()) elTahun.value = currentYear;

    syncNomorSOPFromParts(true);
    applyPaperModeStyles(currentPaperMode);
    applyFontPreset(currentFontSize);
    renderTags();
    renderStepsBuilder();
    renderHistorisBuilder();
    updatePreview();

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
            updatePreview();
        });
    }
});

window.addEventListener('resize', function () {
    applyPreviewZoom();
    drawConnectors();
});

window.addEventListener('beforeprint', function () {
    drawConnectors(true);
});

window.addEventListener('afterprint', function () {
    var stage = document.getElementById('previewAreaContainer');
    if (stage) stage.classList.remove('zoom-suspended');
    drawConnectors(false);
});

// ==========================================================================
// FILTER LARANGAN PERMENPANRB 35/2012, DETEKTOR & PERBAIKAN LANGKAH YATIM
// ==========================================================================

function isPermenpan35(text) {
    var s = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
    var hasPanrb = /(permenpan|menpan|panrb|pendayagunaan aparatur negara)/.test(s);
    var has35 = /\b35\b/.test(s);
    var has2012 = /\b2012\b/.test(s);
    return hasPanrb && (has35 || (has2012 && /sop|standar operasional/.test(s)));
}

function clearFieldValue(elId) {
    var el = document.getElementById(elId);
    if (!el) return;
    el.value = '';
    el.focus();
    updatePreview();
}

function computeStepInDegrees(list) {
    var n = list.length;
    var inDeg = {};
    for (var k = 1; k <= n; k++) inDeg[k] = 0;

    for (var idx = 0; idx < n; idx++) {
        var u = idx + 1;
        var s = list[idx];
        if (!s || s.jenis === 'end') continue;

        if (s.jenis === 'decision') {
            var t1 = (s.target1 !== undefined && String(s.target1).trim() !== '' && !isNaN(s.target1))
                ? parseInt(s.target1, 10)
                : (u + 1);
            var t2 = (s.target2 !== undefined && String(s.target2).trim() !== '' && !isNaN(s.target2))
                ? parseInt(s.target2, 10)
                : Math.max(1, u - 1);
            if (t1 >= 1 && t1 <= n && t1 !== u) inDeg[t1]++;
            if (t2 >= 1 && t2 <= n && t2 !== u && t2 !== t1) inDeg[t2]++;
        } else {
            var nt = (s.jenis === 'process' && s.nextTarget !== undefined && String(s.nextTarget).trim() !== '' && !isNaN(s.nextTarget))
                ? parseInt(s.nextTarget, 10)
                : (u + 1);
            if (nt >= 1 && nt <= n && nt !== u) inDeg[nt]++;
        }
    }
    return inDeg;
}

function repairOrphanStepsInList(list, allowConvertEnd) {
    var n = list.length;
    var changed = false;

    for (var pass = 0; pass < n; pass++) {
        var inDeg = computeStepInDegrees(list);
        var orphan = -1;
        for (var u = 2; u <= n; u++) {
            if (inDeg[u] === 0) {
                orphan = u;
                break;
            }
        }
        if (orphan === -1) break;

        var fixed = false;

        // 1. Cari belah ketupat sebelumnya yang salah satu cabangnya menumpuk ke target (inDeg >= 2)
        for (var d = orphan - 2; d >= 0; d--) {
            if (list[d].jenis !== 'decision') continue;
            var dNo = d + 1;
            var t2 = (list[d].target2 !== undefined && String(list[d].target2).trim() !== '' && !isNaN(list[d].target2))
                ? parseInt(list[d].target2, 10)
                : Math.max(1, dNo - 1);
            var t1 = (list[d].target1 !== undefined && String(list[d].target1).trim() !== '' && !isNaN(list[d].target1))
                ? parseInt(list[d].target1, 10)
                : (dNo + 1);

            if (t2 >= 1 && t2 <= n && inDeg[t2] >= 2 && t2 !== orphan) {
                list[d].target2 = String(orphan);
                fixed = true;
                changed = true;
                break;
            }
            if (t1 >= 1 && t1 <= n && inDeg[t1] >= 2 && t1 !== orphan) {
                list[d].target1 = String(orphan);
                fixed = true;
                changed = true;
                break;
            }
        }
        if (fixed) continue;

        // 2. Cari langkah process sebelumnya yang melompati orphan ke target dengan inDeg >= 2
        for (var p = orphan - 2; p >= 0; p--) {
            if (list[p].jenis === 'process' && list[p].nextTarget !== undefined && String(list[p].nextTarget).trim() !== '' && !isNaN(list[p].nextTarget)) {
                var nt = parseInt(list[p].nextTarget, 10);
                if (nt >= 1 && nt <= n && inDeg[nt] >= 2) {
                    list[p].nextTarget = (orphan === p + 2) ? '' : String(orphan);
                    fixed = true;
                    changed = true;
                    break;
                }
            }
        }
        if (fixed) continue;

        // 3. Fallback opsional bila langkah tepat sebelum orphan bertipe end tanpa percabangan
        if (allowConvertEnd && orphan >= 2 && list[orphan - 2].jenis === 'end') {
            list[orphan - 2].jenis = 'process';
            list[orphan - 2].nextTarget = '';
            fixed = true;
            changed = true;
        }
        if (!fixed) break;
    }

    return changed;
}

function autoFixOrphanArrows() {
    var fixed = repairOrphanStepsInList(stepsList, true);
    renderStepsBuilder();
    updatePreview();
    if (!fixed) {
        alert('Periksa secara manual nomor target pada langkah Keputusan / Kotak sebelumnya.');
    }
}

// ==========================================================================
// PENGATURAN ZOOM PREVIEW (FIT LEBAR, 75%, 85%, 100% — DEFAULT 100%)
// ==========================================================================

function wrapPageInZoomShell(pageEl) {
    var shell = document.createElement('div');
    shell.className = 'page-zoom-shell';
    shell.appendChild(pageEl);
    return shell;
}

function setPreviewZoom(mode) {
    if (mode !== 'fit' && mode !== '0.75' && mode !== '0.85' && mode !== '1') return;
    currentZoomMode = mode;

    var buttons = document.querySelectorAll('.zoom-btn');
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-zoom') === mode);
    }

    applyPreviewZoom();

    var viewport = document.getElementById('previewViewport');
    if (viewport) viewport.scrollLeft = 0;
}

function applyPreviewZoom() {
    var viewport = document.getElementById('previewViewport');
    var stage = document.getElementById('previewAreaContainer');
    if (!stage) return;

    var shells = stage.querySelectorAll('.page-zoom-shell');
    if (shells.length === 0) return;

    var availW = 0;
    if (viewport) {
        var stageStyle = window.getComputedStyle(stage);
        var padH = (parseFloat(stageStyle.paddingLeft) || 0) + (parseFloat(stageStyle.paddingRight) || 0);
        availW = Math.max(200, viewport.clientWidth - padH - 4);
    }

    for (var i = 0; i < shells.length; i++) {
        var shell = shells[i];
        var pageEl = shell.querySelector('.a4-page');
        if (!pageEl) continue;

        var baseW = pageEl.offsetWidth;
        var baseH = pageEl.offsetHeight;
        if (!baseW || !baseH) continue;

        var scale = 1;
        if (currentZoomMode === 'fit' && availW > 0) {
            scale = availW / baseW;
            scale = Math.max(0.35, Math.min(1.25, scale));
        } else {
            scale = parseFloat(currentZoomMode) || 1;
        }

        if (Math.abs(scale - 1) < 0.002) {
            pageEl.style.transform = '';
            shell.style.width = baseW + 'px';
            shell.style.height = baseH + 'px';
        } else {
            pageEl.style.transform = 'scale(' + scale.toFixed(4) + ')';
            shell.style.width = Math.ceil(baseW * scale) + 'px';
            shell.style.height = Math.ceil(baseH * scale) + 'px';
        }
    }
}

// ==========================================================================
// PENGATURAN NOMOR SOP (OTOMATIS + MANUAL OVERRIDE)
// ==========================================================================

function assembleNomorSOP() {
    var depan = (document.getElementById('inpKodeDepan').value || '').trim();
    var urut = (document.getElementById('inpNoSOP').value || '').trim();
    var unit = (document.getElementById('inpKodeUnit').value || '').trim();
    var tahun = (document.getElementById('inpTahun').value || '').trim() || String(new Date().getFullYear());
    var parts = [];
    if (depan) parts.push(depan);
    if (urut) parts.push(urut);
    if (unit) parts.push(unit);
    if (tahun) parts.push(tahun);
    return parts.join('/');
}

function syncNomorSOPFromParts(skipPreview) {
    isManualNomorSOP = false;
    var elFinal = document.getElementById('inpNomorSOPLengkap');
    if (elFinal) {
        elFinal.value = assembleNomorSOP();
    }
    if (!skipPreview) {
        updatePreview();
    }
}

function onManualNomorSOPInput() {
    isManualNomorSOP = true;
    updatePreview();
}

function resetNomorSOPAuto() {
    var elTahun = document.getElementById('inpTahun');
    if (elTahun && !elTahun.value.trim()) {
        elTahun.value = String(new Date().getFullYear());
    }
    syncNomorSOPFromParts(false);
}

// ==========================================================================
// PENGATURAN KERTAS, ORIENTASI, UKURAN FONT, OFF-PAGE, & LOGO
// ==========================================================================

function setPaperMode(modeKey) {
    if (!PAPER_MODES[modeKey]) return;
    currentPaperMode = modeKey;
    applyPaperModeStyles(modeKey);

    var buttons = document.querySelectorAll('.paper-btn');
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-mode') === modeKey);
    }

    updatePreview();

    var viewport = document.getElementById('previewViewport');
    if (viewport) viewport.scrollLeft = 0;
}

function applyPaperModeStyles(modeKey) {
    var cfg = PAPER_MODES[modeKey];
    document.documentElement.style.setProperty('--page-w', cfg.w);
    document.documentElement.style.setProperty('--page-h', cfg.h);
    document.body.classList.toggle('is-landscape', cfg.landscape);

    var printStyleEl = document.getElementById('dynamicPagePrintStyle');
    if (printStyleEl) {
        printStyleEl.textContent = '@page { size: ' + cfg.w + ' ' + cfg.h + '; margin: 0; }';
    }
}

function setFontSize(ptVal) {
    if (!FONT_PRESETS[ptVal]) return;
    currentFontSize = ptVal;
    applyFontPreset(ptVal);

    var buttons = document.querySelectorAll('.font-btn');
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', parseInt(buttons[i].getAttribute('data-font'), 10) === ptVal);
    }

    updatePreview();
}

function applyFontPreset(ptVal) {
    var p = FONT_PRESETS[ptVal] || FONT_PRESETS[11];
    var root = document.documentElement;
    root.style.setProperty('--sop-font-size', p.body);
    root.style.setProperty('--sop-th-size', p.th);
    root.style.setProperty('--sop-meta-size', p.meta);
    root.style.setProperty('--sop-title-size', p.title);
    root.style.setProperty('--sop-instansi-size', p.instansi);
}

function setOffPageStyle(styleKey) {
    if (styleKey !== 'none' && styleKey !== 'number' && styleKey !== 'letter') return;
    currentOffPageStyle = styleKey;
    var buttons = document.querySelectorAll('.offpage-btn');
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-offpage') === styleKey);
    }
    updatePreview();
}

function formatOffPageCode(idx, styleKey) {
    if (styleKey === 'none') return '';
    if (styleKey === 'number') return String(idx + 1);
    var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (idx < 26) return letters[idx];
    return letters[Math.floor(idx / 26) - 1] + letters[idx % 26];
}

function getConnectorSymbolText(breakIndex) {
    return formatOffPageCode(breakIndex, currentOffPageStyle);
}

function handleLogoUpload(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
        customLogoDataUrl = e.target.result;
        updatePreview();
    };
    reader.readAsDataURL(file);
}

function toggleDaftarTilik(isYes) {
    showDaftarTilik = !!isYes;
    updatePreview();
}

function printSOP() {
    var stage = document.getElementById('previewAreaContainer');
    updatePreview();
    requestAnimationFrame(function () {
        drawConnectors(true);
        requestAnimationFrame(function () {
            window.print();
            if (stage) stage.classList.remove('zoom-suspended');
            applyPreviewZoom();
        });
    });
}

// ==========================================================================
// SIMPAN & UPLOAD DRAF SOP DALAM FORMAT CSV (100% UTUH — TANPA UNSUR BARU)
// ==========================================================================

function csvEscape(val) {
    var s = String(val === undefined || val === null ? '' : val);
    if (/[",\r\n]/.test(s)) {
        return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
}

function csvRow(cols) {
    return cols.map(csvEscape).join(',');
}

function parseCSV(text) {
    if (!text) return [];
    if (text.charCodeAt(0) === 0xFEFF) {
        text = text.slice(1);
    }
    var rows = [];
    var row = [];
    var cur = '';
    var inQuotes = false;

    for (var i = 0; i < text.length; i++) {
        var ch = text[i];
        var next = text[i + 1];

        if (inQuotes) {
            if (ch === '"' && next === '"') {
                cur += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                cur += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === ',') {
                row.push(cur);
                cur = '';
            } else if (ch === '\r' && next === '\n') {
                row.push(cur);
                rows.push(row);
                row = [];
                cur = '';
                i++;
            } else if (ch === '\n' || ch === '\r') {
                row.push(cur);
                rows.push(row);
                row = [];
                cur = '';
            } else {
                cur += ch;
            }
        }
    }

    if (cur.length > 0 || row.length > 0) {
        row.push(cur);
        rows.push(row);
    }
    return rows;
}

function sanitizeFilename(name) {
    return name
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
}

function saveToCSV() {
    var lines = [];
    lines.push(csvRow(['TIPE', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']));

    var metaFields = [
        ['appVersion', '4.3'],
        ['paperMode', currentPaperMode],
        ['fontSize', String(currentFontSize)],
        ['offPageStyle', currentOffPageStyle],
        ['cfgPemda', document.getElementById('cfgPemda').value],
        ['cfgDinas', document.getElementById('cfgDinas').value],
        ['cfgPuskesmas', document.getElementById('cfgPuskesmas').value],
        ['cfgKaPuskesmas', document.getElementById('cfgKaPuskesmas').value],
        ['cfgNipKa', document.getElementById('cfgNipKa').value],
        ['inpJudul', document.getElementById('inpJudul').value],
        ['inpKodeDepan', document.getElementById('inpKodeDepan').value],
        ['inpNoSOP', document.getElementById('inpNoSOP').value],
        ['inpKodeUnit', document.getElementById('inpKodeUnit').value],
        ['inpTahun', document.getElementById('inpTahun').value],
        ['inpNomorSOPLengkap', document.getElementById('inpNomorSOPLengkap').value],
        ['isManualNomorSOP', isManualNomorSOP ? '1' : '0'],
        ['inpTglBuat', document.getElementById('inpTglBuat').value],
        ['inpTglRevisi', document.getElementById('inpTglRevisi').value],
        ['inpTglEfektif', document.getElementById('inpTglEfektif').value],
        ['inpPeringatan', document.getElementById('inpPeringatan').value],
        ['inpKualifikasi', document.getElementById('inpKualifikasi').value],
        ['inpPeralatan', document.getElementById('inpPeralatan').value],
        ['InpPencatatan', document.getElementById('InpPencatatan').value],
        ['showHistoris', showHistoris ? 'ya' : 'tidak']
    ];

    for (var m = 0; m < metaFields.length; m++) {
        lines.push(csvRow(['META', metaFields[m][0], metaFields[m][1]]));
    }

    for (var d = 0; d < dasarHukumList.length; d++) {
        lines.push(csvRow(['DASAR_HUKUM', dasarHukumList[d]]));
    }

    for (var k = 0; k < keterkaitanList.length; k++) {
        lines.push(csvRow(['KETERKAITAN', keterkaitanList[k]]));
    }

    for (var p = 0; p < pelaksanaList.length; p++) {
        lines.push(csvRow(['PELAKSANA', pelaksanaList[p]]));
    }

    for (var s = 0; s < stepsList.length; s++) {
        var st = stepsList[s];
        lines.push(csvRow([
            'LANGKAH',
            st.kegiatan || '',
            st.pelaksana || '',
            st.jenis || 'process',
            st.kelengkapan || '',
            st.waktu || '',
            st.output || '',
            st.keterangan || '',
            st.nextTarget || '',
            st.q1 || '',
            st.target1 || '',
            st.q2 || '',
            st.target2 || ''
        ]));
    }

    for (var h = 0; h < historisList.length; h++) {
        var hi = historisList[h];
        lines.push(csvRow(['HISTORIS', hi.yangDiubah || '', hi.isiPerubahan || '', hi.tglBerlaku || '']));
    }

    var csvContent = '\uFEFF' + lines.join('\r\n');
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);

    var judulRaw = (document.getElementById('inpJudul').value || '').trim();
    var baseName = sanitizeFilename(judulRaw);
    if (!baseName) {
        baseName = getTodayFileStamp();
    }

    var a = document.createElement('a');
    a.href = url;
    a.download = baseName + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function uploadFromCSV(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function (e) {
        try {
            var rows = parseCSV(e.target.result);
            if (!rows || rows.length < 2) {
                alert('Berkas CSV kosong atau format tidak dikenali.');
                return;
            }

            var metaMap = {};
            var newDasar = [];
            var newKet = [];
            var newPel = [];
            var newSteps = [];
            var newHistoris = [];
            var foundValidRecord = false;

            for (var r = 0; r < rows.length; r++) {
                var cols = rows[r];
                var tipe = (cols[0] || '').trim().toUpperCase();
                if (tipe === 'META' && cols[1]) {
                    metaMap[cols[1].trim()] = cols[2] !== undefined ? cols[2] : '';
                    foundValidRecord = true;
                } else if (tipe === 'DASAR_HUKUM' && cols[1] !== undefined) {
                    if (!isPermenpan35(cols[1])) {
                        newDasar.push(cols[1]);
                    }
                    foundValidRecord = true;
                } else if (tipe === 'KETERKAITAN' && cols[1] !== undefined) {
                    newKet.push(cols[1]);
                    foundValidRecord = true;
                } else if (tipe === 'PELAKSANA' && cols[1] !== undefined) {
                    newPel.push(cols[1]);
                    foundValidRecord = true;
                } else if (tipe === 'LANGKAH') {
                    newSteps.push({
                        kegiatan: cols[1] || '',
                        pelaksana: cols[2] || '',
                        jenis: cols[3] || 'process',
                        kelengkapan: cols[4] || '',
                        waktu: cols[5] || '',
                        output: cols[6] || '',
                        keterangan: cols[7] || '',
                        nextTarget: cols[8] || '',
                        q1: cols[9] || '',
                        target1: cols[10] || '',
                        q2: cols[11] || '',
                        target2: cols[12] || ''
                    });
                    foundValidRecord = true;
                } else if (tipe === 'HISTORIS') {
                    newHistoris.push({
                        yangDiubah: cols[1] || '',
                        isiPerubahan: cols[2] || '',
                        tglBerlaku: cols[3] || ''
                    });
                    foundValidRecord = true;
                }
            }

            if (!foundValidRecord) {
                alert('Berkas CSV bukan merupakan format ekspor SOP AP Builder Pro.');
                return;
            }

            var directIds = [
                'cfgPemda', 'cfgDinas', 'cfgPuskesmas', 'cfgKaPuskesmas', 'cfgNipKa',
                'inpJudul', 'inpKodeDepan', 'inpNoSOP', 'inpKodeUnit', 'inpTahun',
                'inpNomorSOPLengkap', 'inpTglBuat', 'inpTglRevisi', 'inpTglEfektif',
                'inpPeringatan', 'inpKualifikasi', 'inpPeralatan', 'InpPencatatan'
            ];

            for (var i = 0; i < directIds.length; i++) {
                var id = directIds[i];
                if (metaMap[id] !== undefined) {
                    var el = document.getElementById(id);
                    if (el) el.value = metaMap[id];
                }
            }

            isManualNomorSOP = (metaMap.isManualNomorSOP === '1');
            if (metaMap.inpNomorSOPLengkap === undefined) {
                syncNomorSOPFromParts(true);
            }

            if (metaMap.paperMode && PAPER_MODES[metaMap.paperMode]) {
                currentPaperMode = metaMap.paperMode;
                applyPaperModeStyles(currentPaperMode);
                var pBtns = document.querySelectorAll('.paper-btn');
                for (var pb = 0; pb < pBtns.length; pb++) {
                    pBtns[pb].classList.toggle('active', pBtns[pb].getAttribute('data-mode') === currentPaperMode);
                }
            }

            if (metaMap.fontSize && FONT_PRESETS[parseInt(metaMap.fontSize, 10)]) {
                currentFontSize = parseInt(metaMap.fontSize, 10);
                applyFontPreset(currentFontSize);
                var fBtns = document.querySelectorAll('.font-btn');
                for (var fb = 0; fb < fBtns.length; fb++) {
                    fBtns[fb].classList.toggle('active', parseInt(fBtns[fb].getAttribute('data-font'), 10) === currentFontSize);
                }
            }

            if (metaMap.offPageStyle && (metaMap.offPageStyle === 'none' || metaMap.offPageStyle === 'number' || metaMap.offPageStyle === 'letter')) {
                currentOffPageStyle = metaMap.offPageStyle;
                var oBtns = document.querySelectorAll('.offpage-btn');
                for (var ob = 0; ob < oBtns.length; ob++) {
                    oBtns[ob].classList.toggle('active', oBtns[ob].getAttribute('data-offpage') === currentOffPageStyle);
                }
            }

            editingDasarIdx = -1;
            editingKetIdx = -1;
            editingPelIdx = -1;

            dasarHukumList = newDasar;
            keterkaitanList = newKet;
            pelaksanaList = newPel.length ? newPel : ['Pelaksana'];
            stepsList = newSteps;

            showHistoris = (metaMap.showHistoris === 'ya');
            historisList = newHistoris.length ? newHistoris : [{ yangDiubah: '', isiPerubahan: '', tglBerlaku: '' }];

            var radYa = document.getElementById('radHistorisYa');
            var radTidak = document.getElementById('radHistorisTidak');
            if (radYa && radTidak) {
                radYa.checked = showHistoris;
                radTidak.checked = !showHistoris;
            }
            var histWrap = document.getElementById('historisBuilderWrapper');
            if (histWrap) {
                histWrap.style.display = showHistoris ? 'block' : 'none';
            }

            renderTags();
            renderStepsBuilder();
            renderHistorisBuilder();
            updatePreview();

            requestAnimationFrame(function () {
                updatePreview();
            });
        } catch (err) {
            alert('Gagal membaca berkas CSV: ' + err.message);
        }
    };
    reader.readAsText(file, 'UTF-8');
    event.target.value = '';
}

// ==========================================================================
// ASISTEN AI GEMINI 3.5 FLASH LITE VIA CLOUDFLARE WORKERS + FILE REFERENSI
// ==========================================================================

function loadAIConfig() {}
function saveAIConfig() {}

function openAIModal() {
    setAIMode(currentAIMode);
    renderAIRefFiles();
    var undoBtn = document.getElementById('btnUndoAI');
    if (undoBtn) undoBtn.style.display = lastAISnapshot ? 'inline-flex' : 'none';
    var overlay = document.getElementById('aiModalOverlay');
    if (overlay) overlay.classList.add('open');
}

function closeAIModal() {
    var overlay = document.getElementById('aiModalOverlay');
    if (overlay) overlay.classList.remove('open');
}

function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function (e) { resolve(e.target.result); };
        reader.onerror = function () { reject(new Error('Gagal membaca file ' + file.name)); };
        reader.readAsDataURL(file);
    });
}

function readFileAsText(file) {
    return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function (e) { resolve(e.target.result); };
        reader.onerror = function () { reject(new Error('Gagal membaca file teks ' + file.name)); };
        reader.readAsText(file, 'UTF-8');
    });
}

function readFileAsArrayBuffer(file) {
    return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function (e) { resolve(e.target.result); };
        reader.onerror = function () { reject(new Error('Gagal membaca file biner ' + file.name)); };
        reader.readAsArrayBuffer(file);
    });
}

async function extractDocxText(arrayBuffer) {
    var bytes = new Uint8Array(arrayBuffer);
    var view = new DataView(arrayBuffer);

    var eocdPos = -1;
    var minSearch = Math.max(0, bytes.length - 65557);
    for (var p = bytes.length - 22; p >= minSearch; p--) {
        if (view.getUint32(p, true) === 0x06054b50) {
            eocdPos = p;
            break;
        }
    }
    if (eocdPos === -1) {
        throw new Error('Struktur berkas .docx tidak valid.');
    }

    var cdEntries = view.getUint16(eocdPos + 10, true);
    var cdOffset = view.getUint32(eocdPos + 16, true);
    var decoder = new TextDecoder('utf-8');

    var targetEntry = null;
    var off = cdOffset;
    for (var i = 0; i < cdEntries; i++) {
        if (off + 46 > bytes.length || view.getUint32(off, true) !== 0x02014b50) break;
        var method = view.getUint16(off + 10, true);
        var compSize = view.getUint32(off + 20, true);
        var nameLen = view.getUint16(off + 28, true);
        var extraLen = view.getUint16(off + 30, true);
        var commentLen = view.getUint16(off + 32, true);
        var localOffset = view.getUint32(off + 42, true);
        var entryName = decoder.decode(bytes.subarray(off + 46, off + 46 + nameLen));

        if (entryName === 'word/document.xml') {
            targetEntry = { method: method, compSize: compSize, localOffset: localOffset };
            break;
        }
        off += 46 + nameLen + extraLen + commentLen;
    }

    if (!targetEntry) {
        throw new Error('Konten word/document.xml tidak ditemukan di dalam file .docx.');
    }

    var lh = targetEntry.localOffset;
    if (view.getUint32(lh, true) !== 0x04034b50) {
        throw new Error('Header lokal file .docx rusak.');
    }
    var lhNameLen = view.getUint16(lh + 26, true);
    var lhExtraLen = view.getUint16(lh + 28, true);
    var dataStart = lh + 30 + lhNameLen + lhExtraLen;
    var compBytes = bytes.subarray(dataStart, dataStart + targetEntry.compSize);

    var xmlText = '';
    if (targetEntry.method === 0) {
        xmlText = decoder.decode(compBytes);
    } else if (targetEntry.method === 8) {
        if (typeof DecompressionStream === 'undefined') {
            throw new Error('Browser ini tidak mendukung ekstraksi .docx langsung. Simpan sebagai PDF terlebih dahulu.');
        }
        var ds = new DecompressionStream('deflate-raw');
        var inflatedResp = new Response(new Blob([compBytes]).stream().pipeThrough(ds));
        xmlText = await inflatedResp.text();
    } else {
        throw new Error('Metode kompresi .docx tidak didukung.');
    }

    var xmlDoc = new DOMParser().parseFromString(xmlText, 'application/xml');
    var bodyNode = xmlDoc.getElementsByTagNameNS('*', 'body')[0] || xmlDoc.documentElement;
    var lines = [];

    function collectText(node) {
        var tNodes = node.getElementsByTagNameNS('*', 't');
        var buf = '';
        for (var k = 0; k < tNodes.length; k++) {
            buf += tNodes[k].textContent || '';
        }
        return buf.replace(/\s+/g, ' ').trim();
    }

    var children = bodyNode.childNodes;
    for (var c = 0; c < children.length; c++) {
        var child = children[c];
        if (child.localName === 'p') {
            var pTxt = collectText(child);
            if (pTxt) lines.push(pTxt);
        } else if (child.localName === 'tbl') {
            var trs = child.getElementsByTagNameNS('*', 'tr');
            for (var r = 0; r < trs.length; r++) {
                var tcs = trs[r].getElementsByTagNameNS('*', 'tc');
                var rowCells = [];
                for (var j = 0; j < tcs.length; j++) {
                    var cTxt = collectText(tcs[j]);
                    if (cTxt) rowCells.push(cTxt);
                }
                if (rowCells.length > 0) lines.push(rowCells.join(' | '));
            }
        }
    }

    var fullText = lines.join('\n').trim();
    if (!fullText) {
        throw new Error('File .docx tidak memiliki teks yang dapat dibaca.');
    }
    return fullText.slice(0, 60000);
}

async function handleAIRefFiles(event) {
    var selected = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    if (selected.length === 0) return;

    var currentBytes = aiRefFiles.reduce(function (sum, f) { return sum + (f.size || 0); }, 0);
    var errors = [];
    var addedCount = 0;

    for (var i = 0; i < selected.length; i++) {
        var file = selected[i];
        if (aiRefFiles.length >= AI_MAX_FILES) {
            errors.push('Maksimal ' + AI_MAX_FILES + ' file referensi.');
            break;
        }
        if (currentBytes + file.size > AI_MAX_TOTAL_BYTES) {
            errors.push('"' + file.name + '" melebihi batas total 4 MB.');
            continue;
        }

        var ext = (file.name.split('.').pop() || '').toLowerCase();
        var mime = (file.type || '').toLowerCase();

        try {
            if (ext === 'pdf' || mime === 'application/pdf') {
                var pdfUrl = await readFileAsDataURL(file);
                var pdfB64 = String(pdfUrl).split(',')[1] || '';
                aiRefFiles.push({ name: file.name, size: file.size, mimeType: 'application/pdf', kind: 'inline', data: pdfB64 });
                currentBytes += file.size;
                addedCount++;
            } else if (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp' || mime.indexOf('image/') === 0) {
                var imgMime = (ext === 'png' || mime === 'image/png') ? 'image/png'
                    : ((ext === 'webp' || mime === 'image/webp') ? 'image/webp' : 'image/jpeg');
                var imgUrl = await readFileAsDataURL(file);
                var imgB64 = String(imgUrl).split(',')[1] || '';
                aiRefFiles.push({ name: file.name, size: file.size, mimeType: imgMime, kind: 'inline', data: imgB64 });
                currentBytes += file.size;
                addedCount++;
            } else if (ext === 'docx') {
                var ab = await readFileAsArrayBuffer(file);
                var docxText = await extractDocxText(ab);
                aiRefFiles.push({ name: file.name, size: file.size, mimeType: 'text/plain', kind: 'text', data: docxText });
                currentBytes += file.size;
                addedCount++;
            } else if (ext === 'txt' || ext === 'csv' || ext === 'md' || ext === 'html' || ext === 'xml' || ext === 'json') {
                var rawTxt = await readFileAsText(file);
                aiRefFiles.push({ name: file.name, size: file.size, mimeType: 'text/plain', kind: 'text', data: String(rawTxt || '').slice(0, 60000) });
                currentBytes += file.size;
                addedCount++;
            } else {
                errors.push('Format "' + file.name + '" belum didukung. Gunakan PDF, JPG/PNG/WEBP, DOCX, TXT, atau CSV.');
            }
        } catch (err) {
            errors.push('"' + file.name + '": ' + (err.message || 'gagal diproses'));
        }
    }

    renderAIRefFiles();

    if (errors.length > 0) {
        showAIStatus('error', '<i class="fa-solid fa-triangle-exclamation"></i> ' + escapeHtml(errors.join(' ')));
    } else if (addedCount > 0) {
        showAIStatus('success', '<i class="fa-solid fa-file-circle-check"></i> ' + addedCount + ' file referensi siap dikirim ke AI Gemini.');
    }
}

function removeAIRefFile(idx) {
    aiRefFiles.splice(idx, 1);
    renderAIRefFiles();
}

function clearAIRefFiles() {
    aiRefFiles = [];
    renderAIRefFiles();
}

function renderAIRefFiles() {
    var listEl = document.getElementById('aiRefFileList');
    var clearBtn = document.getElementById('btnClearAIFiles');
    if (clearBtn) {
        clearBtn.style.display = aiRefFiles.length > 0 ? 'inline-flex' : 'none';
    }
    if (!listEl) return;

    listEl.innerHTML = aiRefFiles.map(function (f, idx) {
        var icon = (f.mimeType === 'application/pdf') ? 'fa-file-pdf'
            : (f.mimeType.indexOf('image/') === 0 ? 'fa-file-image'
            : (f.name.toLowerCase().endsWith('.docx') ? 'fa-file-word' : 'fa-file-lines'));
        return '<div class="ai-file-chip">' +
            '<i class="fa-solid ' + icon + '"></i>' +
            '<span title="' + escapeHtml(f.name) + '">' + escapeHtml(f.name) + '</span>' +
            '<small>(' + formatFileSize(f.size) + ')</small>' +
            '<button type="button" title="Hapus file" onclick="removeAIRefFile(' + idx + ')">&times;</button>' +
        '</div>';
    }).join('');
}

function setAIMode(mode) {
    currentAIMode = (mode === 'revise') ? 'revise' : 'create';
    var btnCreate = document.getElementById('btnModeCreate');
    var btnRevise = document.getElementById('btnModeRevise');
    var lbl = document.getElementById('lblAIPrompt');
    var ta = document.getElementById('inpAIPrompt');
    var chipsEl = document.getElementById('aiQuickChips');

    if (btnCreate) btnCreate.classList.toggle('active', currentAIMode === 'create');
    if (btnRevise) btnRevise.classList.toggle('active', currentAIMode === 'revise');

    if (currentAIMode === 'create') {
        if (lbl) lbl.textContent = 'Permintaan Pembuatan SOP Baru / Konversi Dokumen Referensi';
        if (ta) ta.placeholder = 'Contoh: Konversi SOP format lama pada file terlampir ke format SOP AP terbaru, atau buatkan SOP Pelayanan ANC Terpadu (10T) sesuai ILP dan regulasi kesehatan terbaru.';
        if (chipsEl) {
            var createSamples = [
                'Konversi SOP format lama pada dokumen terlampir ke format SOP AP lengkap sesuai regulasi kesehatan terbaru.',
                'Buatkan SOP Pelayanan Triase Gawat Darurat (IGD) Puskesmas dengan penilaian kegawatdaruratan menyatu pada langkah tindakan.',
                'Buatkan SOP Penemuan & Pengobatan Pasien TB Paru (Klaster 4 ILP) lengkap dengan investigasi kontak.'
            ];
            chipsEl.innerHTML = createSamples.map(function (txt) {
                return '<button type="button" class="ai-chip" onclick="fillAIPrompt(this.dataset.prompt)" data-prompt="' + escapeHtml(txt) + '">' + escapeHtml(txt.slice(0, 56)) + '…</button>';
            }).join('');
        }
    } else {
        if (lbl) lbl.textContent = 'Feedback / Instruksi Revisi terhadap SOP yang Sedang Dibuka';
        if (ta) ta.placeholder = 'Contoh: Sesuaikan langkah SOP aktif dengan pedoman/SOP referensi terlampir, perbarui dasar hukum ke regulasi terbaru, singkat nama pelaksana, serta rapikan alur percabangan.';
        if (chipsEl) {
            var reviseSamples = [
                'Sesuaikan dan lengkapi SOP aktif berdasarkan dokumen referensi terlampir serta regulasi kesehatan terbaru.',
                'Gabungkan langkah pertanyaan belah ketupat ke langkah tindakan sebelumnya dan pastikan semua panah logis tanpa langkah yatim.',
                'Perbarui Dasar Hukum ke regulasi kesehatan terbaru, singkat nama pelaksana, dan lengkapi Mutu Baku.'
            ];
            chipsEl.innerHTML = reviseSamples.map(function (txt) {
                return '<button type="button" class="ai-chip" onclick="fillAIPrompt(this.dataset.prompt)" data-prompt="' + escapeHtml(txt) + '">' + escapeHtml(txt.slice(0, 56)) + '…</button>';
            }).join('');
        }
    }
}

function fillAIPrompt(text) {
    var ta = document.getElementById('inpAIPrompt');
    if (ta) {
        ta.value = text;
        ta.focus();
    }
}

function showAIStatus(type, htmlMessage) {
    var box = document.getElementById('aiStatusBox');
    if (!box) return;
    box.style.display = 'block';
    box.className = 'ai-status-box ai-status-' + type;
    box.innerHTML = htmlMessage;
}

function captureCurrentSOPState() {
    return {
        judul: document.getElementById('inpJudul').value,
        dasarHukum: dasarHukumList.slice(),
        keterkaitan: keterkaitanList.slice(),
        peringatan: document.getElementById('inpPeringatan').value,
        kualifikasi: document.getElementById('inpKualifikasi').value,
        peralatan: document.getElementById('inpPeralatan').value,
        pencatatan: document.getElementById('InpPencatatan').value,
        pelaksana: pelaksanaList.slice(),
        steps: stepsList.map(function (st) { return Object.assign({}, st); })
    };
}

function applySOPState(stateObj) {
    if (!stateObj || typeof stateObj !== 'object') return;

    editingDasarIdx = -1;
    editingKetIdx = -1;
    editingPelIdx = -1;

    if (typeof stateObj.judul === 'string' && stateObj.judul.trim() !== '') {
        document.getElementById('inpJudul').value = stateObj.judul.trim();
    }
    if (Array.isArray(stateObj.dasarHukum) && stateObj.dasarHukum.length > 0) {
        var filteredDasar = stateObj.dasarHukum
            .map(function (x) { return String(x || '').trim(); })
            .filter(function (x) { return x && !isPermenpan35(x); });
        if (filteredDasar.length > 0) {
            dasarHukumList = filteredDasar;
        }
    }
    if (Array.isArray(stateObj.keterkaitan) && stateObj.keterkaitan.length > 0) {
        keterkaitanList = stateObj.keterkaitan.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
    }
    if (typeof stateObj.peringatan === 'string') {
        document.getElementById('inpPeringatan').value = stateObj.peringatan.trim();
    }
    if (typeof stateObj.kualifikasi === 'string') {
        document.getElementById('inpKualifikasi').value = stateObj.kualifikasi.trim();
    }
    if (typeof stateObj.peralatan === 'string') {
        document.getElementById('inpPeralatan').value = stateObj.peralatan.trim();
    }
    if (typeof stateObj.pencatatan === 'string') {
        document.getElementById('InpPencatatan').value = stateObj.pencatatan.trim();
    }

    if (Array.isArray(stateObj.pelaksana) && stateObj.pelaksana.length > 0) {
        var uniqPel = [];
        for (var p = 0; p < stateObj.pelaksana.length; p++) {
            var nm = String(stateObj.pelaksana[p] || '').trim();
            if (nm && uniqPel.indexOf(nm) === -1) uniqPel.push(nm);
        }
        if (uniqPel.length > 0) pelaksanaList = uniqPel;
    }

    if (Array.isArray(stateObj.steps) && stateObj.steps.length > 0) {
        var total = stateObj.steps.length;
        var validJenis = ['start', 'process', 'decision', 'end'];
        var cleanedSteps = [];

        function cleanTargetNum(val, selfNum) {
            if (val === undefined || val === null || String(val).trim() === '') return null;
            var num = parseInt(val, 10);
            if (isNaN(num) || num < 1 || num > total || num === selfNum) return null;
            return num;
        }

        for (var i = 0; i < total; i++) {
            var raw = stateObj.steps[i] || {};
            var pel = String(raw.pelaksana || '').trim();
            if (!pel) {
                pel = pelaksanaList[0] || 'Petugas';
            } else if (pelaksanaList.indexOf(pel) === -1) {
                pelaksanaList.push(pel);
            }

            var jns = String(raw.jenis || 'process').trim().toLowerCase();
            if (validJenis.indexOf(jns) === -1) jns = 'process';
            if (i === 0 && jns !== 'decision') jns = 'start';
            if (i === total - 1 && jns === 'process') jns = 'end';

            var selfNo = i + 1;
            var ntStr = '';
            var q1Str = '';
            var t1Str = '';
            var q2Str = '';
            var t2Str = '';

            if (jns === 'process') {
                var ntNum = cleanTargetNum(raw.nextTarget, selfNo);
                if (ntNum !== null && ntNum !== selfNo + 1) {
                    ntStr = String(ntNum);
                }
            } else if (jns === 'decision') {
                q1Str = String(raw.q1 || 'Sesuai').trim().slice(0, 16) || 'Sesuai';
                q2Str = String(raw.q2 || 'Tidak').trim().slice(0, 16) || 'Tidak';

                var t1Num = cleanTargetNum(raw.target1, selfNo);
                if (t1Num === null) {
                    t1Num = (selfNo < total) ? (selfNo + 1) : (selfNo > 1 ? selfNo - 1 : null);
                }
                var t2Num = cleanTargetNum(raw.target2, selfNo);
                if (t2Num === null || t2Num === t1Num) {
                    if (selfNo > 1 && selfNo - 1 !== t1Num) t2Num = selfNo - 1;
                    else if (selfNo + 2 <= total && selfNo + 2 !== t1Num) t2Num = selfNo + 2;
                    else if (selfNo + 1 <= total && selfNo + 1 !== t1Num) t2Num = selfNo + 1;
                    else t2Num = null;
                }
                t1Str = t1Num ? String(t1Num) : '';
                t2Str = t2Num ? String(t2Num) : '';
            }

            cleanedSteps.push({
                kegiatan: String(raw.kegiatan || '').trim() || ('Melaksanakan langkah kegiatan ' + selfNo),
                pelaksana: pel,
                jenis: jns,
                kelengkapan: String(raw.kelengkapan || '').trim(),
                waktu: String(raw.waktu || '').trim(),
                output: String(raw.output || '').trim(),
                keterangan: String(raw.keterangan || '').trim(),
                nextTarget: ntStr,
                q1: q1Str,
                target1: t1Str,
                q2: q2Str,
                target2: t2Str
            });
        }

        // Pastikan hasil AI tidak memiliki langkah yatim tanpa panah masuk
        repairOrphanStepsInList(cleanedSteps, true);
        stepsList = cleanedSteps;
    }

    renderTags();
    renderStepsBuilder();
    updatePreview();
    requestAnimationFrame(function () {
        updatePreview();
    });
}

function undoLastAIChange() {
    if (!lastAISnapshot) return;
    var snap = lastAISnapshot;
    lastAISnapshot = null;
    applySOPState(snap);
    var undoBtn = document.getElementById('btnUndoAI');
    if (undoBtn) undoBtn.style.display = 'none';
    showAIStatus('success', '<i class="fa-solid fa-rotate-left"></i> Isian SOP berhasil dikembalikan ke kondisi sebelum revisi AI terakhir.');
}

async function runAISOPAssistant() {
    var workerUrl = String(AI_WORKER_URL || '').trim();
    var workerToken = String(AI_APP_TOKEN || '').trim();
    var userPrompt = (document.getElementById('inpAIPrompt').value || '').trim();

    if (!workerUrl) {
        showAIStatus('error', '<i class="fa-solid fa-triangle-exclamation"></i> <code>AI_WORKER_URL</code> pada <strong>script.js</strong> belum diisi.');
        return;
    }

    if (!userPrompt && aiRefFiles.length === 0) {
        showAIStatus('error', '<i class="fa-solid fa-triangle-exclamation"></i> Silakan tuliskan permintaan/feedback atau unggah minimal 1 file referensi SOP.');
        return;
    }

    var btnRun = document.getElementById('btnRunAI');
    if (btnRun) btnRun.disabled = true;

    var fileNote = aiRefFiles.length > 0 ? (' beserta ' + aiRefFiles.length + ' file referensi') : '';
    showAIStatus('loading', '<i class="fa-solid fa-spinner fa-spin"></i> Mengirim permintaan' + fileNote + ' ke Gemini 3.5 Flash Lite melalui Cloudflare Workers… Mohon tunggu beberapa detik.');

    try {
        var headers = { 'Content-Type': 'application/json' };
        if (workerToken) {
            headers['X-App-Token'] = workerToken;
        }

        var bodyPayload = {
            mode: currentAIMode,
            prompt: userPrompt,
            instansi: {
                pemda: document.getElementById('cfgPemda').value,
                dinas: document.getElementById('cfgDinas').value,
                puskesmas: document.getElementById('cfgPuskesmas').value
            },
            currentSop: (currentAIMode === 'revise') ? captureCurrentSOPState() : null,
            attachments: aiRefFiles.map(function (f) {
                return {
                    name: f.name,
                    mimeType: f.mimeType,
                    kind: f.kind,
                    data: f.data
                };
            })
        };

        var resp = await fetch(workerUrl, {
            method: 'POST',
            referrerPolicy: 'no-referrer-when-downgrade',
            headers: headers,
            body: JSON.stringify(bodyPayload)
        });

        var result = await resp.json().catch(function () { return null; });
        if (!resp.ok || !result || !result.ok || !result.data) {
            var errMsg = (result && result.error) ? result.error : ('HTTP ' + resp.status + ' — Gagal memproses permintaan AI.');
            throw new Error(errMsg);
        }

        lastAISnapshot = captureCurrentSOPState();
        applySOPState(result.data);

        var undoBtn = document.getElementById('btnUndoAI');
        if (undoBtn) undoBtn.style.display = 'inline-flex';

        var summaryText = result.data.ringkasan ? ('<br><small>' + escapeHtml(result.data.ringkasan) + '</small>') : '';
        var modelInfo = result.model ? (' (' + escapeHtml(result.model) + ')') : '';
        showAIStatus(
            'success',
            '<i class="fa-solid fa-circle-check"></i> <strong>Berhasil diterapkan' + modelInfo + '!</strong> Seluruh komponen SOP &amp; bagan alir telah diperbarui.' + summaryText
        );
    } catch (err) {
        showAIStatus('error', '<i class="fa-solid fa-circle-xmark"></i> <strong>Gagal:</strong> ' + escapeHtml(err.message || 'Tidak dapat terhubung ke Cloudflare Worker.'));
    } finally {
        if (btnRun) btnRun.disabled = false;
    }
}

// ==========================================================================
// UTILITAS TEKS, PEMENGGALAN SUKU KATA BAHASA INDONESIA (EYD V), & TANGGAL
// ==========================================================================

function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function hyphenateIndoWord(word) {
    if (!word || word.length < 5) return word;
    if (word === word.toUpperCase() && word.length <= 6) return word;

    var lower = word.toLowerCase();
    var vowels = 'aiueo';
    var digraphs = ['ng', 'ny', 'kh', 'sy'];
    var clusters = ['pr', 'tr', 'kr', 'br', 'dr', 'gr', 'fr', 'pl', 'kl', 'bl', 'fl', 'gl', 'sl', 'sp', 'st', 'sk', 'sw', 'sy', 'str', 'spr', 'skr'];
    var diphthongs = ['ai', 'au', 'oi', 'ei'];

    var units = [];
    for (var i = 0; i < word.length; i++) {
        var pair = lower.slice(i, i + 2);
        if (digraphs.indexOf(pair) !== -1) {
            units.push({ text: word.slice(i, i + 2), low: pair, isV: false });
            i++;
        } else {
            var ch = word.charAt(i);
            var lowCh = lower.charAt(i);
            units.push({ text: ch, low: lowCh, isV: vowels.indexOf(lowCh) !== -1 });
        }
    }

    var vIdx = [];
    for (var u = 0; u < units.length; u++) {
        if (units[u].isV) vIdx.push(u);
    }
    if (vIdx.length < 2) return word;

    var breaks = {};
    for (var k = 0; k < vIdx.length - 1; k++) {
        var a = vIdx[k];
        var b = vIdx[k + 1];
        var consCount = b - a - 1;

        if (consCount === 0) {
            var vPair = units[a].low + units[b].low;
            if (diphthongs.indexOf(vPair) === -1) breaks[b] = true;
        } else if (consCount === 1) {
            breaks[a + 1] = true;
        } else if (consCount === 2) {
            breaks[a + 2] = true;
        } else {
            var tailCluster = '';
            for (var t = a + 2; t < b; t++) tailCluster += units[t].low;
            breaks[clusters.indexOf(tailCluster) !== -1 ? (a + 2) : (a + 3)] = true;
        }
    }

    var syllables = [];
    var cur = '';
    for (var m = 0; m < units.length; m++) {
        if (breaks[m] && cur) {
            syllables.push(cur);
            cur = '';
        }
        cur += units[m].text;
    }
    if (cur) syllables.push(cur);
    if (syllables.length < 2) return word;

    var out = syllables[0];
    var leftLen = syllables[0].length;
    var totalLen = word.length;
    for (var s = 1; s < syllables.length; s++) {
        var rightLen = totalLen - leftLen;
        if (leftLen >= 2 && rightLen >= 2) {
            out += '\u00AD';
        }
        out += syllables[s];
        leftLen += syllables[s].length;
    }
    return out;
}

function formatHyphenatedText(text) {
    var processed = String(text === undefined || text === null ? '' : text)
        .replace(/[A-Za-zÀ-ÿ]+/g, function (w) {
            return hyphenateIndoWord(w);
        })
        .replace(/\//g, '/\u200B');
    return escapeHtml(processed);
}

function formatHeaderLabel(text) {
    return formatHyphenatedText(text);
}

function formatTanggalIndo(dateStr) {
    if (!dateStr) return '-';
    var parts = dateStr.split('-');
    if (parts.length !== 3) return escapeHtml(dateStr);
    var bulan = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    var mIdx = parseInt(parts[1], 10) - 1;
    var dNum = parseInt(parts[2], 10);
    if (isNaN(mIdx) || mIdx < 0 || mIdx > 11 || isNaN(dNum)) return escapeHtml(dateStr);
    return (dNum < 10 ? '0' + dNum : dNum) + ' ' + bulan[mIdx] + ' ' + parts[0];
}

// ==========================================================================
// MANAJEMEN TAG DENGAN INLINE EDIT (DASAR HUKUM, KETERKAITAN, PELAKSANA)
// ==========================================================================

function renderTags() {
    var elDasar = document.getElementById('listDasarHukum');
    var elKet = document.getElementById('listKeterkaitan');
    var elPel = document.getElementById('listPelaksana');

    elDasar.innerHTML = dasarHukumList.map(function (item, idx) {
        if (editingDasarIdx === idx) {
            return '<div class="tag-edit-row">' +
                '<input type="text" id="editDasarInput" value="' + escapeHtml(item) + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();saveEditDasar(' + idx + ');}else if(event.key===\'Escape\'){cancelEditDasar();}">' +
                '<button type="button" class="btn btn-sm btn-primary" style="width:auto;" title="Simpan" onclick="saveEditDasar(' + idx + ')"><i class="fa-solid fa-check"></i></button>' +
                '<button type="button" class="btn btn-sm btn-ghost" style="width:auto;" title="Batal" onclick="cancelEditDasar()"><i class="fa-solid fa-xmark"></i></button>' +
            '</div>';
        }
        return '<span class="tag-badge tag-full">' +
            '<span class="tag-text">' + escapeHtml(item) + '</span>' +
            '<span class="tag-actions">' +
                '<i class="fa-solid fa-pen icon-edit" title="Edit Dasar Hukum" onclick="startEditDasar(' + idx + ')"></i>' +
                '<i class="fa-solid fa-xmark icon-del" title="Hapus" onclick="removeDasar(' + idx + ')"></i>' +
            '</span>' +
        '</span>';
    }).join('');

    elKet.innerHTML = keterkaitanList.map(function (item, idx) {
        if (editingKetIdx === idx) {
            return '<div class="tag-edit-row">' +
                '<input type="text" id="editKetInput" value="' + escapeHtml(item) + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();saveEditKeterkaitan(' + idx + ');}else if(event.key===\'Escape\'){cancelEditKeterkaitan();}">' +
                '<button type="button" class="btn btn-sm btn-primary" style="width:auto;" title="Simpan" onclick="saveEditKeterkaitan(' + idx + ')"><i class="fa-solid fa-check"></i></button>' +
                '<button type="button" class="btn btn-sm btn-ghost" style="width:auto;" title="Batal" onclick="cancelEditKeterkaitan()"><i class="fa-solid fa-xmark"></i></button>' +
            '</div>';
        }
        return '<span class="tag-badge tag-full">' +
            '<span class="tag-text">' + escapeHtml(item) + '</span>' +
            '<span class="tag-actions">' +
                '<i class="fa-solid fa-pen icon-edit" title="Edit Keterkaitan" onclick="startEditKeterkaitan(' + idx + ')"></i>' +
                '<i class="fa-solid fa-xmark icon-del" title="Hapus" onclick="removeKeterkaitan(' + idx + ')"></i>' +
            '</span>' +
        '</span>';
    }).join('');

    elPel.innerHTML = pelaksanaList.map(function (item, idx) {
        if (editingPelIdx === idx) {
            return '<div class="tag-edit-row">' +
                '<input type="text" id="editPelInput" value="' + escapeHtml(item) + '" onkeydown="if(event.key===\'Enter\'){event.preventDefault();saveEditPelaksana(' + idx + ');}else if(event.key===\'Escape\'){cancelEditPelaksana();}">' +
                '<button type="button" class="btn btn-sm btn-primary" style="width:auto;" title="Simpan" onclick="saveEditPelaksana(' + idx + ')"><i class="fa-solid fa-check"></i></button>' +
                '<button type="button" class="btn btn-sm btn-ghost" style="width:auto;" title="Batal" onclick="cancelEditPelaksana()"><i class="fa-solid fa-xmark"></i></button>' +
            '</div>';
        }
        return '<span class="tag-badge">' +
            '<span class="tag-text">' + escapeHtml(item) + '</span>' +
            '<span class="tag-actions">' +
                '<i class="fa-solid fa-pen icon-edit" title="Edit Nama Pelaksana" onclick="startEditPelaksana(' + idx + ')"></i>' +
                '<i class="fa-solid fa-xmark icon-del" title="Hapus" onclick="removePelaksana(' + idx + ')"></i>' +
            '</span>' +
        '</span>';
    }).join('');
}

function addDasarHukum() {
    var inputEl = document.getElementById('inpDasarHukum');
    var val = inputEl.value.trim();
    if (val === '') return;
    if (isPermenpan35(val)) {
        alert('PermenPANRB Nomor 35 Tahun 2012 adalah pedoman format penyusunan SOP dan tidak boleh dimasukkan ke dalam Dasar Hukum.');
        return;
    }
    dasarHukumList.push(val);
    inputEl.value = '';
    renderTags();
    updatePreview();
}

function startEditDasar(i) {
    editingDasarIdx = i;
    renderTags();
    var inp = document.getElementById('editDasarInput');
    if (inp) { inp.focus(); inp.select(); }
}

function saveEditDasar(i) {
    var inp = document.getElementById('editDasarInput');
    var val = inp ? inp.value.trim() : '';
    if (!val) {
        alert('Isian Dasar Hukum tidak boleh kosong.');
        return;
    }
    if (isPermenpan35(val)) {
        alert('PermenPANRB Nomor 35 Tahun 2012 tidak boleh dimasukkan ke dalam Dasar Hukum.');
        return;
    }
    dasarHukumList[i] = val;
    editingDasarIdx = -1;
    renderTags();
    updatePreview();
}

function cancelEditDasar() {
    editingDasarIdx = -1;
    renderTags();
}

function removeDasar(i) {
    if (editingDasarIdx === i) editingDasarIdx = -1;
    else if (editingDasarIdx > i) editingDasarIdx--;
    dasarHukumList.splice(i, 1);
    renderTags();
    updatePreview();
}

function addKeterkaitan() {
    var inputEl = document.getElementById('inpKeterkaitan');
    var val = inputEl.value.trim();
    if (val !== '') {
        keterkaitanList.push(val);
        inputEl.value = '';
        renderTags();
        updatePreview();
    }
}

function startEditKeterkaitan(i) {
    editingKetIdx = i;
    renderTags();
    var inp = document.getElementById('editKetInput');
    if (inp) { inp.focus(); inp.select(); }
}

function saveEditKeterkaitan(i) {
    var inp = document.getElementById('editKetInput');
    var val = inp ? inp.value.trim() : '';
    if (!val) {
        alert('Isian Keterkaitan tidak boleh kosong.');
        return;
    }
    keterkaitanList[i] = val;
    editingKetIdx = -1;
    renderTags();
    updatePreview();
}

function cancelEditKeterkaitan() {
    editingKetIdx = -1;
    renderTags();
}

function removeKeterkaitan(i) {
    if (editingKetIdx === i) editingKetIdx = -1;
    else if (editingKetIdx > i) editingKetIdx--;
    keterkaitanList.splice(i, 1);
    renderTags();
    updatePreview();
}

function addPelaksana() {
    var inputEl = document.getElementById('inpNamaPelaksana');
    var val = inputEl.value.trim();
    if (val !== '' && pelaksanaList.indexOf(val) === -1) {
        pelaksanaList.push(val);
        inputEl.value = '';
        renderTags();
        renderStepsBuilder();
        updatePreview();
    }
}

function startEditPelaksana(i) {
    editingPelIdx = i;
    renderTags();
    var inp = document.getElementById('editPelInput');
    if (inp) { inp.focus(); inp.select(); }
}

function saveEditPelaksana(i) {
    var inp = document.getElementById('editPelInput');
    var newVal = inp ? inp.value.trim() : '';
    if (!newVal) {
        alert('Nama Pelaksana tidak boleh kosong.');
        return;
    }
    var oldVal = pelaksanaList[i];
    if (newVal !== oldVal && pelaksanaList.indexOf(newVal) !== -1) {
        alert('Nama Pelaksana "' + newVal + '" sudah ada.');
        return;
    }
    pelaksanaList[i] = newVal;
    for (var s = 0; s < stepsList.length; s++) {
        if (stepsList[s].pelaksana === oldVal) {
            stepsList[s].pelaksana = newVal;
        }
    }
    editingPelIdx = -1;
    renderTags();
    renderStepsBuilder();
    updatePreview();
}

function cancelEditPelaksana() {
    editingPelIdx = -1;
    renderTags();
}

function removePelaksana(i) {
    if (pelaksanaList.length <= 1) {
        alert('Minimal harus ada 1 pelaksana pada tabel SOP.');
        return;
    }
    if (editingPelIdx === i) editingPelIdx = -1;
    else if (editingPelIdx > i) editingPelIdx--;
    var removedName = pelaksanaList[i];
    pelaksanaList.splice(i, 1);
    for (var s = 0; s < stepsList.length; s++) {
        if (stepsList[s].pelaksana === removedName) {
            stepsList[s].pelaksana = pelaksanaList[0];
        }
    }
    renderTags();
    renderStepsBuilder();
    updatePreview();
}

// ==========================================================================
// MANAJEMEN LEMBAR HISTORIS PERUBAHAN (RADIO YA / TIDAK)
// ==========================================================================

function toggleHistoris(isYes) {
    showHistoris = !!isYes;
    var wrap = document.getElementById('historisBuilderWrapper');
    if (wrap) {
        wrap.style.display = showHistoris ? 'block' : 'none';
    }
    if (showHistoris && historisList.length === 0) {
        historisList.push({ yangDiubah: '', isiPerubahan: '', tglBerlaku: '' });
    }
    renderHistorisBuilder();
    updatePreview();
}

function addHistorisRow() {
    historisList.push({ yangDiubah: '', isiPerubahan: '', tglBerlaku: '' });
    renderHistorisBuilder();
    updatePreview();
}

function removeHistorisRow(idx) {
    if (historisList.length <= 1) {
        historisList[0] = { yangDiubah: '', isiPerubahan: '', tglBerlaku: '' };
    } else {
        historisList.splice(idx, 1);
    }
    renderHistorisBuilder();
    updatePreview();
}

function renderHistorisBuilder() {
    var el = document.getElementById('historisBuilderContainer');
    if (!el) return;

    var html = '';
    for (var i = 0; i < historisList.length; i++) {
        var h = historisList[i];
        html += '<div class="step-builder-item">';
        html += '<div class="step-builder-header">';
        html += '<span>Baris Historis #' + (i + 1) + '</span>';
        html += '<button type="button" class="btn btn-sm btn-danger" title="Hapus baris" onclick="removeHistorisRow(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div>';
        html += '<div class="form-group" style="margin-bottom:6px;"><label>Yang Diubah</label>' +
            '<input type="text" value="' + escapeHtml(h.yangDiubah || '') + '" placeholder="Bagian / poin SOP yang diubah" oninput="historisList[' + i + '].yangDiubah=this.value; updatePreview()"></div>';
        html += '<div class="form-group" style="margin-bottom:6px;"><label>Isi Perubahan</label>' +
            '<textarea rows="2" placeholder="Uraian isi perubahan..." oninput="historisList[' + i + '].isiPerubahan=this.value; updatePreview()">' + escapeHtml(h.isiPerubahan || '') + '</textarea></div>';
        html += '<div class="form-group" style="margin-bottom:2px;"><label>Tanggal Mulai Diberlakukan</label>' +
            '<input type="date" value="' + escapeHtml(h.tglBerlaku || '') + '" oninput="historisList[' + i + '].tglBerlaku=this.value; updatePreview()"></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// MANAJEMEN LANGKAH-LANGKAH SOP (ANTI SELF-LOOP + DETEKTOR LANGKAH YATIM)
// ==========================================================================

function setStepNextTarget(idx, val, inputEl) {
    var trimmed = String(val || '').trim();
    var selfNo = idx + 1;
    if (trimmed !== '' && parseInt(trimmed, 10) === selfNo) {
        alert('Langkah #' + selfNo + ' tidak boleh mengarahkan panah ke dirinya sendiri.');
        stepsList[idx].nextTarget = '';
        if (inputEl) inputEl.value = (idx + 1 < stepsList.length) ? String(idx + 2) : '';
        renderStepsBuilder();
        updatePreview();
        return;
    }
    var autoNext = (idx + 1 < stepsList.length) ? String(idx + 2) : '';
    stepsList[idx].nextTarget = (trimmed === '' || trimmed === autoNext) ? '' : trimmed;
    renderStepsBuilder();
    updatePreview();
}

function setDecisionTarget(idx, branchNum, val, inputEl) {
    var trimmed = String(val || '').trim();
    var selfNo = idx + 1;
    var key = (branchNum === 1) ? 'target1' : 'target2';
    if (trimmed !== '' && parseInt(trimmed, 10) === selfNo) {
        alert('Panah keputusan pada Langkah #' + selfNo + ' tidak boleh mengarah ke dirinya sendiri.');
        stepsList[idx][key] = '';
        if (inputEl) inputEl.value = '';
        renderStepsBuilder();
        updatePreview();
        return;
    }
    stepsList[idx][key] = trimmed;
    renderStepsBuilder();
    updatePreview();
}

function addStepRow() {
    var defaultJenis = (stepsList.length === 0) ? 'start' : 'process';
    stepsList.push({
        kegiatan: "Uraian kegiatan baru...",
        pelaksana: pelaksanaList[0] || "Petugas",
        jenis: defaultJenis,
        waktu: "5 Menit",
        kelengkapan: "Dokumen",
        output: "Hasil",
        keterangan: "",
        nextTarget: "",
        q1: "",
        target1: "",
        q2: "",
        target2: ""
    });
    renderStepsBuilder();
    updatePreview();
}

function removeStep(i) {
    stepsList.splice(i, 1);
    renderStepsBuilder();
    updatePreview();
}

function moveStep(i, delta) {
    var target = i + delta;
    if (target < 0 || target >= stepsList.length) return;
    var temp = stepsList[i];
    stepsList[i] = stepsList[target];
    stepsList[target] = temp;
    renderStepsBuilder();
    updatePreview();
}

function clearSteps() {
    if (confirm("Apakah Anda yakin ingin menghapus semua langkah SOP?")) {
        stepsList = [];
        renderStepsBuilder();
        updatePreview();
    }
}

function renderStepsBuilder() {
    var inDeg = computeStepInDegrees(stepsList);
    var html = '';
    for (var i = 0; i < stepsList.length; i++) {
        var s = stepsList[i];
        var stepNo = i + 1;
        var options = '';
        for (var p = 0; p < pelaksanaList.length; p++) {
            var selected = (s.pelaksana === pelaksanaList[p]) ? 'selected' : '';
            options += '<option value="' + escapeHtml(pelaksanaList[p]) + '" ' + selected + '>' + escapeHtml(pelaksanaList[p]) + '</option>';
        }

        html += '<div class="step-builder-item">';
        html += '<div class="step-builder-header">';
        html += '<span>Langkah #' + stepNo + '</span>';
        html += '<div class="step-actions">';
        if (i > 0) {
            html += '<button type="button" class="btn btn-sm btn-ghost" title="Pindah ke atas" onclick="moveStep(' + i + ', -1)"><i class="fa-solid fa-arrow-up"></i></button>';
        }
        if (i < stepsList.length - 1) {
            html += '<button type="button" class="btn btn-sm btn-ghost" title="Pindah ke bawah" onclick="moveStep(' + i + ', 1)"><i class="fa-solid fa-arrow-down"></i></button>';
        }
        html += '<button type="button" class="btn btn-sm btn-danger" title="Hapus langkah" onclick="removeStep(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        // Peringatan jika langkah #2..N tidak memiliki panah masuk (terisolasi)
        if (i > 0 && inDeg[stepNo] === 0) {
            html += '<div class="step-orphan-alert">' +
                '<span><i class="fa-solid fa-triangle-exclamation"></i> <strong>Langkah #' + stepNo + ' belum memiliki panah masuk.</strong> Cek Target Langkah / Keputusan sebelumnya agar langkah ini terhubung.</span>' +
                '<button type="button" onclick="autoFixOrphanArrows()"><i class="fa-solid fa-wand-sparkles"></i> Perbaiki Arah Panah Otomatis</button>' +
            '</div>';
        }

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Uraian Kegiatan</label>' +
            '<textarea rows="2" oninput="stepsList[' + i + '].kegiatan=this.value; updatePreview()">' + escapeHtml(s.kegiatan) + '</textarea></div>';

        html += '<div class="form-row" style="margin-bottom:6px;">';
        html += '<div><label>Pelaksana</label><select onchange="stepsList[' + i + '].pelaksana=this.value; updatePreview()">' + options + '</select></div>';

        html += '<div><label>Simbol</label><select onchange="stepsList[' + i + '].jenis=this.value; renderStepsBuilder(); updatePreview()">';
        html += '<option value="start" ' + (s.jenis === 'start' ? 'selected' : '') + '>Terminator - Mulai (Kapsul)</option>';
        html += '<option value="process" ' + (s.jenis === 'process' ? 'selected' : '') + '>Proses (Kotak)</option>';
        html += '<option value="decision" ' + (s.jenis === 'decision' ? 'selected' : '') + '>Keputusan (Belah Ketupat)</option>';
        html += '<option value="end" ' + (s.jenis === 'end' ? 'selected' : '') + '>Terminator - Selesai / Berhenti (Kapsul)</option>';
        html += '</select></div>';
        html += '</div>';

        html += '<div class="form-row-3" style="margin-bottom:6px;">';
        html += '<div><label>Kelengkapan</label><input type="text" value="' + escapeHtml(s.kelengkapan || '') + '" oninput="stepsList[' + i + '].kelengkapan=this.value; updatePreview()"></div>';
        html += '<div><label>Waktu</label><input type="text" value="' + escapeHtml(s.waktu || '') + '" oninput="stepsList[' + i + '].waktu=this.value; updatePreview()"></div>';
        html += '<div><label>Output</label><input type="text" value="' + escapeHtml(s.output || '') + '" oninput="stepsList[' + i + '].output=this.value; updatePreview()"></div>';
        html += '</div>';

        html += '<div class="form-group" style="margin-bottom:4px;"><label>Keterangan</label>' +
            '<textarea rows="2" placeholder="Isi keterangan (opsional)..." oninput="stepsList[' + i + '].keterangan=this.value; updatePreview()">' + escapeHtml(s.keterangan || '') + '</textarea></div>';

        if (s.jenis === 'process') {
            var autoNext = (i + 1 < stepsList.length) ? String(i + 2) : '';
            var displayNext = (s.nextTarget !== undefined && String(s.nextTarget).trim() !== '') ? String(s.nextTarget).trim() : autoNext;
            html += '<div class="next-step-box">';
            html += '<div class="form-group" style="margin-bottom:0;">';
            html += '<label style="color:#166534;">Langkah Berikutnya (Default: Langkah ' + (autoNext || 'Akhir') + ')</label>';
            html += '<input type="number" min="1" max="' + Math.max(1, stepsList.length) + '" value="' + escapeHtml(displayNext) + '" placeholder="Langkah berikutnya..." onchange="setStepNextTarget(' + i + ', this.value, this)">';
            html += '</div></div>';
        }

        if (s.jenis === 'decision') {
            html += '<div class="decision-box">';
            html += '<div style="font-size:0.72rem; font-weight:700; color:#1d4ed8; margin-bottom:5px;">Pengaturan Arah Panah Keputusan</div>';
            html += '<div class="form-row" style="margin-bottom:6px;">';
            html += '<div><label>Label Panah 1 (Pangkal)</label><input type="text" value="' + escapeHtml(s.q1 || '') + '" oninput="stepsList[' + i + '].q1=this.value; updatePreview()" placeholder="Cth: Lengkap / Sesuai"></div>';
            html += '<div><label>Target No. Langkah 1</label><input type="number" min="1" max="' + stepsList.length + '" value="' + escapeHtml(s.target1 || '') + '" onchange="setDecisionTarget(' + i + ', 1, this.value, this)" placeholder="Default: ' + (i + 2) + '"></div>';
            html += '</div>';
            html += '<div class="form-row">';
            html += '<div><label>Label Panah 2 (Ujung)</label><input type="text" value="' + escapeHtml(s.q2 || '') + '" oninput="stepsList[' + i + '].q2=this.value; updatePreview()" placeholder="Cth: Tidak"></div>';
            html += '<div><label>Target No. Langkah 2</label><input type="number" min="1" max="' + stepsList.length + '" value="' + escapeHtml(s.target2 || '') + '" onchange="setDecisionTarget(' + i + ', 2, this.value, this)" placeholder="Default: ' + Math.max(1, i) + '"></div>';
            html += '</div>';
            html += '</div>';
        }

        html += '</div>';
    }
    document.getElementById('stepsBuilderContainer').innerHTML = html;
}

// ==========================================================================
// PEMETAAN KONEKTOR LINTAS HALAMAN (OPSI A: INLINE OFF-PAGE CONNECTOR)
// ==========================================================================

function resolveStepTargets(i, s) {
    var total = stepsList.length;
    if (!s || s.jenis === 'end') return [];

    if (s.jenis === 'decision') {
        var t1 = (s.target1 !== undefined && String(s.target1).trim() !== '' && !isNaN(s.target1))
            ? parseInt(s.target1, 10) - 1
            : (i + 1);
        var lbl1 = (s.q1 && s.q1.trim()) ? s.q1.trim() : 'Ya';

        var t2 = (s.target2 !== undefined && String(s.target2).trim() !== '' && !isNaN(s.target2))
            ? parseInt(s.target2, 10) - 1
            : Math.max(0, i - 1);
        var lbl2 = (s.q2 && s.q2.trim()) ? s.q2.trim() : 'Tidak';

        var out = [];
        if (t1 >= 0 && t1 < total && t1 !== i) {
            out.push({ toIdx: t1, label: lbl1, branch: 1 });
        }
        if (t2 >= 0 && t2 < total && t2 !== i && t2 !== t1) {
            out.push({ toIdx: t2, label: lbl2, branch: 2 });
        }
        return out;
    }

    var nextIdx = i + 1;
    if (s.jenis === 'process' && s.nextTarget !== undefined && String(s.nextTarget).trim() !== '' && !isNaN(s.nextTarget)) {
        nextIdx = parseInt(s.nextTarget, 10) - 1;
    }
    if (nextIdx >= 0 && nextIdx < total && nextIdx !== i) {
        return [{ toIdx: nextIdx, label: '', branch: 0 }];
    }
    return [];
}

function buildCrossPagePlan(pageRanges) {
    var stepToPage = {};
    for (var p = 0; p < pageRanges.length; p++) {
        var r = pageRanges[p];
        if (r.headerOnly) continue;
        for (var k = r.start; k < r.start + r.count; k++) {
            stepToPage[k] = p;
        }
    }

    var allLinks = [];
    var primaryByBreak = {};
    var inlineByFrom = {};

    for (var i = 0; i < stepsList.length; i++) {
        var fromPage = stepToPage[i];
        if (fromPage === undefined) continue;

        var pageEndIdx = pageRanges[fromPage].start + pageRanges[fromPage].count;
        var targets = resolveStepTargets(i, stepsList[i]);

        for (var t = 0; t < targets.length; t++) {
            var tr = targets[t];
            var toPage = stepToPage[tr.toIdx];
            if (toPage === undefined || toPage === fromPage) continue;

            var isPrimary = (
                toPage === fromPage + 1 &&
                i === pageEndIdx - 1 &&
                tr.toIdx === pageEndIdx &&
                !primaryByBreak[fromPage]
            );

            var link = {
                isPrimary: isPrimary,
                breakIdx: isPrimary ? fromPage : -1,
                fromIdx: i,
                toIdx: tr.toIdx,
                fromPage: fromPage,
                toPage: toPage,
                label: tr.label,
                branch: tr.branch,
                code: ''
            };

            allLinks.push(link);
            if (isPrimary) {
                primaryByBreak[fromPage] = link;
            } else {
                if (!inlineByFrom[i]) inlineByFrom[i] = [];
                inlineByFrom[i].push(link);
            }
        }
    }

    var inlineLinks = allLinks.filter(function (l) { return !l.isPrimary; });

    var effectiveStyle = currentOffPageStyle;
    if (effectiveStyle === 'none' && inlineLinks.length > 0) {
        effectiveStyle = 'letter';
    }

    for (var idx = 0; idx < allLinks.length; idx++) {
        allLinks[idx].code = formatOffPageCode(idx, effectiveStyle);
    }

    return {
        stepToPage: stepToPage,
        primaryByBreak: primaryByBreak,
        inlineLinks: inlineLinks,
        inlineByFrom: inlineByFrom,
        effectiveStyle: effectiveStyle
    };
}

// ==========================================================================
// PEMBENTUK HTML SIMBOL SVG, IDENTITAS SOP, COLGROUP, BARIS, HISTORIS, & TILIK
// ==========================================================================

function getFormData() {
    var nomorFinal = (document.getElementById('inpNomorSOPLengkap').value || '').trim();
    if (!nomorFinal) nomorFinal = assembleNomorSOP();

    return {
        pemda: document.getElementById('cfgPemda').value,
        dinas: document.getElementById('cfgDinas').value,
        puskesmas: document.getElementById('cfgPuskesmas').value,
        kaPuskesmas: document.getElementById('cfgKaPuskesmas').value,
        nipKa: document.getElementById('cfgNipKa').value,
        judul: document.getElementById('inpJudul').value,
        formatNoSOP: nomorFinal,
        tglBuat: formatTanggalIndo(document.getElementById('inpTglBuat').value),
        tglRevisi: formatTanggalIndo(document.getElementById('inpTglRevisi').value),
        tglEfektif: formatTanggalIndo(document.getElementById('inpTglEfektif').value),
        peringatan: document.getElementById('inpPeringatan').value,
        kualifikasi: document.getElementById('inpKualifikasi').value,
        peralatan: document.getElementById('inpPeralatan').value,
        pencatatan: document.getElementById('InpPencatatan').value
    };
}

function buildColgroupHtml() {
    var isLandscape = PAPER_MODES[currentPaperMode].landscape;
    var n = Math.max(1, pelaksanaList.length);

    var wNo, wUraian, wPelTotal, wKel, wWaktu, wOut, wKet;
    if (isLandscape) {
        wNo = 3.5;
        wPelTotal = n >= 5 ? 38 : (n === 4 ? 34 : 30);
        wUraian = n >= 5 ? 24.5 : (n === 4 ? 26.5 : 28.5);
        wKel = 11;
        wWaktu = 6.5;
        wOut = 10.5;
        wKet = 100 - (wNo + wUraian + wPelTotal + wKel + wWaktu + wOut);
    } else {
        if (n <= 3) {
            wNo = 4;
            wUraian = 27.5;
            wPelTotal = 27;
            wKel = 12.5;
            wWaktu = 6.5;
            wOut = 11;
            wKet = 11.5;
        } else if (n === 4) {
            wNo = 3.8;
            wUraian = 25.2;
            wPelTotal = 31;
            wKel = 12;
            wWaktu = 6.5;
            wOut = 10.5;
            wKet = 11;
        } else {
            wNo = 3.5;
            wUraian = 23.5;
            wPelTotal = 35;
            wKel = 11.5;
            wWaktu = 6;
            wOut = 10;
            wKet = 10.5;
        }
    }

    var eachPel = (wPelTotal / n).toFixed(3);
    var cols = '<colgroup>' +
        '<col style="width:' + wNo + '%">' +
        '<col style="width:' + wUraian + '%">';
    for (var i = 0; i < n; i++) {
        cols += '<col style="width:' + eachPel + '%">';
    }
    cols += '<col style="width:' + wKel + '%">' +
        '<col style="width:' + wWaktu + '%">' +
        '<col style="width:' + wOut + '%">' +
        '<col style="width:' + wKet.toFixed(2) + '%">' +
        '</colgroup>';
    return cols;
}

function buildShapeSvg(jenis, shapeId) {
    if (jenis === 'start' || jenis === 'end') {
        return '<svg class="flow-svg" id="' + shapeId + '" data-shape="' + jenis + '" width="34" height="17" viewBox="0 0 34 17">' +
            '<rect x="1" y="1" width="32" height="15" rx="7.5" ry="7.5" fill="#ffffff" stroke="#000000" stroke-width="1.4"/>' +
            '</svg>';
    }
    if (jenis === 'decision') {
        return '<svg class="flow-svg" id="' + shapeId + '" data-shape="decision" width="26" height="24" viewBox="0 0 26 24">' +
            '<polygon points="13,1 25,12 13,23 1,12" fill="#ffffff" stroke="#000000" stroke-width="1.4"/>' +
            '</svg>';
    }
    return '<svg class="flow-svg" id="' + shapeId + '" data-shape="process" width="30" height="17" viewBox="0 0 30 17">' +
        '<rect x="1" y="1" width="28" height="15" fill="#ffffff" stroke="#000000" stroke-width="1.4"/>' +
        '</svg>';
}

function buildOffPageSvg(symbolText, shapeId) {
    var fontSz = (symbolText && symbolText.length > 1) ? '7.5' : '9';
    var innerText = symbolText
        ? '<text x="11" y="11.5" text-anchor="middle" font-size="' + fontSz + '" font-weight="bold" font-family="Arial" fill="#000000">' + escapeHtml(symbolText) + '</text>'
        : '';
    return '<svg class="flow-svg" id="' + shapeId + '" data-shape="offpage" width="22" height="21" viewBox="0 0 22 21">' +
        '<polygon points="1,1 21,1 21,12 11,20 1,12" fill="#ffffff" stroke="#000000" stroke-width="1.4"/>' +
        innerText +
        '</svg>';
}

function buildHeaderPageOne(data) {
    var logoSrc = customLogoDataUrl || 'Lambang_Bondowoso.jpg';
    var htmlDasar = dasarHukumList.map(function (d) { return '<li>' + escapeHtml(d) + '</li>'; }).join('');
    var htmlKet = keterkaitanList.map(function (k) { return '<li>' + escapeHtml(k) + '</li>'; }).join('');

    return '<table class="sop-header-table">' +
        '<tr>' +
            '<td rowspan="6" class="logo-cell">' +
                '<img src="' + logoSrc + '" alt="Logo Daerah" class="sop-logo-img" onload="drawConnectors()" onerror="if(!this.dataset.tried){this.dataset.tried=1;this.src=\'Lambang_Bondowoso (1).jpg\';}else{this.style.visibility=\'hidden\';}" />' +
                '<div class="instansi-text">' + escapeHtml(data.pemda) + '<br>' + escapeHtml(data.dinas) + '<br>' + escapeHtml(data.puskesmas) + '</div>' +
            '</td>' +
            '<td class="meta-lbl">NOMOR SOP</td>' +
            '<td class="meta-val">' + escapeHtml(data.formatNoSOP) + '</td>' +
        '</tr>' +
        '<tr><td class="meta-lbl">TGL. PEMBUATAN</td><td class="meta-val">' + data.tglBuat + '</td></tr>' +
        '<tr><td class="meta-lbl">TGL. REVISI</td><td class="meta-val">' + data.tglRevisi + '</td></tr>' +
        '<tr><td class="meta-lbl">TGL. EFEKTIF</td><td class="meta-val">' + data.tglEfektif + '</td></tr>' +
        '<tr>' +
            '<td class="meta-lbl">DISAHKAN OLEH</td>' +
            '<td class="sig-cell">' +
                '<div>KEPALA ' + escapeHtml(data.puskesmas).toUpperCase() + '</div>' +
                '<div class="sig-space"></div>' +
                '<div class="sig-nama">' + escapeHtml(data.kaPuskesmas) + '</div>' +
                '<div>NIP. ' + escapeHtml(data.nipKa) + '</div>' +
            '</td>' +
        '</tr>' +
        '<tr>' +
            '<td class="meta-lbl">NAMA SOP</td>' +
            '<td class="meta-val nama-sop-val">' + escapeHtml(data.judul) + '</td>' +
        '</tr>' +
    '</table>' +
    '<table class="sop-meta-grid">' +
        '<tr>' +
            '<td><div class="section-box-title">DASAR HUKUM</div><ol class="meta-list-ol">' + htmlDasar + '</ol></td>' +
            '<td><div class="section-box-title">KUALIFIKASI PELAKSANA</div><div class="meta-text-body">' + escapeHtml(data.kualifikasi) + '</div></td>' +
        '</tr>' +
        '<tr>' +
            '<td><div class="section-box-title">KETERKAITAN</div><ul class="meta-list-ul">' + htmlKet + '</ul></td>' +
            '<td><div class="section-box-title">PERALATAN / PERLENGKAPAN</div><div class="meta-text-body">' + escapeHtml(data.peralatan) + '</div></td>' +
        '</tr>' +
        '<tr>' +
            '<td><div class="section-box-title">PERINGATAN</div><div class="meta-text-body">' + escapeHtml(data.peringatan) + '</div></td>' +
            '<td><div class="section-box-title">PENCATATAN DAN PENDATAAN</div><div class="meta-text-body">' + escapeHtml(data.pencatatan) + '</div></td>' +
        '</tr>' +
    '</table>';
}

function buildTableHeadHtml() {
    var activeActors = pelaksanaList.length ? pelaksanaList : ['Pelaksana'];
    var pelaksanaTh = activeActors.map(function (name) {
        return '<th>' + formatHeaderLabel(name) + '</th>';
    }).join('');

    return buildColgroupHtml() +
        '<thead>' +
            '<tr>' +
                '<th rowspan="2">No</th>' +
                '<th rowspan="2">' + formatHeaderLabel('Uraian Kegiatan') + '</th>' +
                '<th colspan="' + activeActors.length + '">' + formatHeaderLabel('Pelaksana') + '</th>' +
                '<th colspan="3">' + formatHeaderLabel('Mutu Baku') + '</th>' +
                '<th rowspan="2">' + formatHeaderLabel('Keterangan') + '</th>' +
            '</tr>' +
            '<tr>' +
                pelaksanaTh +
                '<th>' + formatHeaderLabel('Kelengkapan') + '</th>' +
                '<th>' + formatHeaderLabel('Waktu') + '</th>' +
                '<th>' + formatHeaderLabel('Output') + '</th>' +
            '</tr>' +
        '</thead>';
}

function buildStepRowHtml(globalIdx, sItem, assignIds) {
    var activeActors = pelaksanaList.length ? pelaksanaList : ['Pelaksana'];
    var pelaksanaCells = '';
    var matched = false;

    for (var pc = 0; pc < activeActors.length; pc++) {
        var isMatch = (sItem.pelaksana === activeActors[pc]) ||
            (!matched && pc === activeActors.length - 1 && activeActors.indexOf(sItem.pelaksana) === -1);
        if (isMatch) {
            matched = true;
            var shapeId = assignIds ? ('shape-' + globalIdx) : ('tmp-shape-' + globalIdx);
            pelaksanaCells += '<td class="flow-cell" data-step-idx="' + globalIdx + '" data-pelaksana-idx="' + pc + '">' +
                buildShapeSvg(sItem.jenis, shapeId) +
                '</td>';
        } else {
            pelaksanaCells += '<td class="flow-cell"></td>';
        }
    }

    var ketText = (sItem.keterangan && sItem.keterangan.trim() !== '') ? formatHyphenatedText(sItem.keterangan.trim()) : '';

    return '<tr class="step-row">' +
        '<td class="col-no">' + (globalIdx + 1) + '</td>' +
        '<td class="col-uraian">' + escapeHtml(sItem.kegiatan) + '</td>' +
        pelaksanaCells +
        '<td class="col-mutu">' + formatHyphenatedText(sItem.kelengkapan || '') + '</td>' +
        '<td class="col-waktu">' + formatHyphenatedText(sItem.waktu || '') + '</td>' +
        '<td class="col-mutu">' + formatHyphenatedText(sItem.output || '') + '</td>' +
        '<td class="col-ket">' + ketText + '</td>' +
    '</tr>';
}

function buildConnectorRowHtml(pelaksanaName, symbolText, shapeId) {
    var activeActors = pelaksanaList.length ? pelaksanaList : ['Pelaksana'];
    var targetIdx = activeActors.indexOf(pelaksanaName);
    if (targetIdx === -1) targetIdx = 0;

    var cells = '';
    for (var pc = 0; pc < activeActors.length; pc++) {
        if (pc === targetIdx) {
            cells += '<td class="flow-cell">' + buildOffPageSvg(symbolText, shapeId) + '</td>';
        } else {
            cells += '<td class="flow-cell"></td>';
        }
    }

    return '<tr class="connector-row">' +
        '<td></td><td></td>' +
        cells +
        '<td></td><td></td><td></td><td></td>' +
    '</tr>';
}

function buildHistorisTableHtml(isStandalone) {
    var rows = historisList.length ? historisList : [{ yangDiubah: '', isiPerubahan: '', tglBerlaku: '' }];
    var bodyHtml = '';
    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var tglDisplay = r.tglBerlaku ? formatTanggalIndo(r.tglBerlaku) : '';
        bodyHtml += '<tr>' +
            '<td class="col-no">' + (i + 1) + '</td>' +
            '<td>' + escapeHtml(r.yangDiubah || '') + '</td>' +
            '<td>' + escapeHtml(r.isiPerubahan || '') + '</td>' +
            '<td style="text-align:center;">' + tglDisplay + '</td>' +
        '</tr>';
    }

    return '<div class="historis-section' + (isStandalone ? ' standalone' : '') + '">' +
        '<div class="historis-title">REKAMAN HISTORIS PERUBAHAN</div>' +
        '<table class="historis-table">' +
            '<colgroup>' +
                '<col style="width: 6%">' +
                '<col style="width: 28%">' +
                '<col style="width: 44%">' +
                '<col style="width: 22%">' +
            '</colgroup>' +
            '<thead>' +
                '<tr>' +
                    '<th>No</th>' +
                    '<th>Yang Diubah</th>' +
                    '<th>Isi Perubahan</th>' +
                    '<th>Tanggal Mulai Diberlakukan</th>' +
                '</tr>' +
            '</thead>' +
            '<tbody>' + bodyHtml + '</tbody>' +
        '</table>' +
    '</div>';
}

// ==========================================================================
// PEMBENTUK & PAGINASI OTOMATIS DAFTAR TILIK (MENGGUNAKAN stepsList LANGSUNG)
// ==========================================================================

function buildDaftarTilikHeaderHtml(data) {
    var logoSrc = customLogoDataUrl || 'Lambang_Bondowoso.jpg';
    return '<table class="sop-header-table">' +
        '<tr>' +
            '<td rowspan="4" class="logo-cell">' +
                '<img src="' + logoSrc + '" alt="Logo Daerah" class="sop-logo-img" onerror="if(!this.dataset.tried){this.dataset.tried=1;this.src=\'Lambang_Bondowoso (1).jpg\';}else{this.style.visibility=\'hidden\';}" />' +
                '<div class="instansi-text">' + escapeHtml(data.pemda) + '<br>' + escapeHtml(data.dinas) + '<br>' + escapeHtml(data.puskesmas) + '</div>' +
            '</td>' +
            '<td class="meta-lbl">DOKUMEN</td>' +
            '<td class="meta-val nama-sop-val">DAFTAR TILIK SOP</td>' +
        '</tr>' +
        '<tr>' +
            '<td class="meta-lbl">NAMA SOP</td>' +
            '<td class="meta-val nama-sop-val">' + escapeHtml(data.judul) + '</td>' +
        '</tr>' +
        '<tr>' +
            '<td class="meta-lbl">NOMOR SOP</td>' +
            '<td class="meta-val">' + escapeHtml(data.formatNoSOP) + '</td>' +
        '</tr>' +
        '<tr>' +
            '<td class="meta-lbl">TGL. EFEKTIF</td>' +
            '<td class="meta-val">' + data.tglEfektif + '</td>' +
        '</tr>' +
    '</table>' +
    '<table class="tilik-info-table">' +
        '<tr>' +
            '<td class="tilik-info-lbl">Unit / Layanan</td><td class="tilik-info-val"></td>' +
            '<td class="tilik-info-lbl">Tanggal Pelaksanaan</td><td class="tilik-info-val"></td>' +
        '</tr>' +
        '<tr>' +
            '<td class="tilik-info-lbl">Nama Petugas</td><td class="tilik-info-val"></td>' +
            '<td class="tilik-info-lbl">Auditor / Observer</td><td class="tilik-info-val"></td>' +
        '</tr>' +
    '</table>';
}

function buildDaftarTilikHeadHtml() {
    return '<colgroup>' +
        '<col style="width: 6%">' +
        '<col style="width: 64%">' +
        '<col style="width: 9%">' +
        '<col style="width: 10%">' +
        '<col style="width: 11%">' +
    '</colgroup>' +
    '<thead>' +
        '<tr>' +
            '<th>No</th>' +
            '<th>Langkah Kegiatan</th>' +
            '<th>Ya</th>' +
            '<th>Tidak</th>' +
            '<th>Tidak Berlaku</th>' +
        '</tr>' +
    '</thead>';
}

function formatTilikStepText(stepObj) {
    var txt = (stepObj && stepObj.kegiatan ? String(stepObj.kegiatan).trim() : '');
    if (!txt) return '-';
    var pel = (stepObj && stepObj.pelaksana ? String(stepObj.pelaksana).trim() : '');
    if (txt.slice(-1) === '?') {
        return escapeHtml(txt);
    }
    var lowerStart = txt.charAt(0).toLowerCase() + txt.slice(1);
    if (lowerStart.slice(-1) === '.') {
        lowerStart = lowerStart.slice(0, -1);
    }
    var aktor = pel ? ('petugas (' + pel + ')') : 'petugas';
    return 'Apakah ' + escapeHtml(aktor) + ' ' + escapeHtml(lowerStart) + '?';
}

function buildDaftarTilikRowHtml(idx, stepObj) {
    return '<tr>' +
        '<td class="col-no">' + (idx + 1) + '</td>' +
        '<td class="col-uraian">' + formatTilikStepText(stepObj) + '</td>' +
        '<td></td>' +
        '<td></td>' +
        '<td></td>' +
    '</tr>';
}

function buildDaftarTilikSumRowHtml() {
    return '<tr class="tilik-sum-row">' +
        '<td colspan="2" style="text-align:right;">Jumlah</td>' +
        '<td></td>' +
        '<td></td>' +
        '<td></td>' +
    '</tr>';
}

function buildDaftarTilikFooterHtml() {
    return '<div class="tilik-footer-block">' +
        '<div class="tilik-cr-box">' +
            '<div class="tilik-cr-title">Compliance Rate (CR):</div>' +
            '<div class="tilik-cr-formula">' +
                'CR = [ &Sigma; Ya / (&Sigma; Ya + &Sigma; Tidak) ] &times; 100%<br>' +
                'CR = ........................... %' +
            '</div>' +
        '</div>' +
        '<div class="tilik-sign-box">' +
            '<div>Bondowoso, .................................. 20......</div>' +
            '<div style="font-weight:bold; margin-top:2px;">Pelaksana / Auditor</div>' +
            '<div class="sig-space"></div>' +
            '<div>( .......................................................... )</div>' +
        '</div>' +
    '</div>';
}

function appendDaftarTilikPages(container, data, startPageIdx) {
    var addedPages = 0;
    var cursor = 0;
    var totalItems = stepsList.length;

    while (cursor < totalItems || addedPages === 0) {
        var tilikPage = document.createElement('div');
        tilikPage.className = 'a4-page page-last';
        tilikPage.setAttribute('data-page-idx', startPageIdx + addedPages);
        tilikPage.setAttribute('data-has-flow', '0');

        var headerHtml = (addedPages === 0) ? buildDaftarTilikHeaderHtml(data) : '';
        tilikPage.innerHTML =
            '<div class="page-body">' +
                headerHtml +
                '<table class="tilik-table">' +
                    buildDaftarTilikHeadHtml() +
                    '<tbody></tbody>' +
                '</table>' +
            '</div>';

        container.appendChild(wrapPageInZoomShell(tilikPage));

        var maxH = getPageMaxContentHeight(tilikPage);
        var pageBody = tilikPage.querySelector('.page-body');
        var tbody = tilikPage.querySelector('.tilik-table tbody');

        if (totalItems === 0) {
            tbody.insertAdjacentHTML('beforeend', '<tr><td colspan="5" style="text-align:center;">Belum ada langkah kegiatan SOP.</td></tr>');
        } else {
            var count = 0;
            while (cursor < totalItems) {
                tbody.insertAdjacentHTML('beforeend', buildDaftarTilikRowHtml(cursor, stepsList[cursor]));
                if (pageBody.offsetHeight + 4 > maxH) {
                    if (count === 0) {
                        cursor++;
                        count++;
                        break;
                    } else {
                        tbody.removeChild(tbody.lastElementChild);
                        break;
                    }
                }
                cursor++;
                count++;
            }
        }

        if (cursor >= totalItems) {
            tbody.insertAdjacentHTML('beforeend', buildDaftarTilikSumRowHtml());
            if (pageBody.offsetHeight > maxH) {
                var sumRow = tbody.lastElementChild;
                if (sumRow) sumRow.remove();
                if (tbody.children.length > 1) {
                    tbody.removeChild(tbody.lastElementChild);
                    cursor--;
                    addedPages++;
                    continue;
                }
            }

            pageBody.insertAdjacentHTML('beforeend', buildDaftarTilikFooterHtml());
            if (pageBody.offsetHeight > maxH) {
                var footEl = pageBody.querySelector('.tilik-footer-block');
                if (footEl) footEl.remove();

                addedPages++;
                var signPage = document.createElement('div');
                signPage.className = 'a4-page page-last';
                signPage.setAttribute('data-page-idx', startPageIdx + addedPages);
                signPage.setAttribute('data-has-flow', '0');
                signPage.innerHTML = '<div class="page-body">' + buildDaftarTilikFooterHtml() + '</div>';
                container.appendChild(wrapPageInZoomShell(signPage));
            }
        }

        addedPages++;
        if (addedPages > 20) break;
    }

    return addedPages;
}

// ==========================================================================
// PAGINASI DINAMIS ANTI-MELUAP 2 LAPIS + PENGUNCIAN TINGGI BARIS PRESISI
// ==========================================================================

function getPageMaxContentHeight(pageEl) {
    var computed = window.getComputedStyle(pageEl);
    var padTop = parseFloat(computed.paddingTop) || 0;
    var padBottom = parseFloat(computed.paddingBottom) || 0;
    return Math.floor(pageEl.clientHeight - padTop - padBottom);
}

function computeDynamicPageRanges(container, data) {
    if (stepsList.length === 0) {
        return [{ start: 0, count: 0, compactMeta: false, headerOnly: false }];
    }

    var ranges = [];
    var cursor = 0;
    var pageIdx = 0;
    var PRINT_ROW_BUFFER = 4;
    var SAFETY_MARGIN_PX = 6;

    while (cursor < stepsList.length) {
        var tempPage = document.createElement('div');
        tempPage.className = 'a4-page';
        tempPage.setAttribute('data-page-idx', pageIdx);
        tempPage.style.visibility = 'hidden';

        var isFirstPage = (pageIdx === 0);
        var headerHtml = isFirstPage ? buildHeaderPageOne(data) : '';
        tempPage.innerHTML =
            '<div class="page-body">' +
                headerHtml +
                '<div class="sop-table-wrap"><table class="sop-table">' + buildTableHeadHtml() + '<tbody></tbody></table></div>' +
            '</div>';

        container.appendChild(tempPage);

        var maxBodyHeight = getPageMaxContentHeight(tempPage);
        var pageBody = tempPage.querySelector('.page-body');
        var tbody = tempPage.querySelector('.sop-table tbody');

        // Hanya tambahkan baris offpage-in bila ini bukan langkah paling pertama (cursor > 0)
        if (cursor > 0) {
            var prevPelaksana = stepsList[cursor - 1] ? stepsList[cursor - 1].pelaksana : pelaksanaList[0];
            tbody.insertAdjacentHTML('beforeend', buildConnectorRowHtml(prevPelaksana, getConnectorSymbolText(pageIdx - 1), 'tmp-in-' + pageIdx));
        }

        var testOutRow = document.createElement('tbody');
        testOutRow.innerHTML = buildConnectorRowHtml(pelaksanaList[0] || 'Pelaksana', getConnectorSymbolText(pageIdx), 'tmp-measure-out');
        var probeTr = testOutRow.firstElementChild;
        tbody.appendChild(probeTr);
        var offPageRowHeight = probeTr.offsetHeight || 27;
        tbody.removeChild(probeTr);

        var useCompactMeta = false;
        var count = 0;

        while (cursor + count < stepsList.length) {
            var stepIdx = cursor + count;
            tbody.insertAdjacentHTML('beforeend', buildStepRowHtml(stepIdx, stepsList[stepIdx], false));

            var isLastGlobalStep = (stepIdx === stepsList.length - 1);
            var reserve = isLastGlobalStep ? 0 : offPageRowHeight;
            var projectedBuffer = (count + 1) * PRINT_ROW_BUFFER + SAFETY_MARGIN_PX;

            if (pageBody.offsetHeight + reserve + projectedBuffer > maxBodyHeight) {
                // Lapis 1 (Khusus Halaman 1, Langkah 1): coba mode padat halus tanpa mengecilkan font
                if (isFirstPage && count === 0 && !useCompactMeta) {
                    tempPage.classList.add('compact-meta');
                    useCompactMeta = true;
                    if (pageBody.offsetHeight + reserve + projectedBuffer <= maxBodyHeight) {
                        count++;
                        continue;
                    }
                }

                // Lapis 2 (Khusus Halaman 1): bila Langkah 1 tetap tidak muat, jadikan Halaman 1 khusus Identitas SOP
                // agar TIDAK PERNAH ada teks, baris, atau panah yang terpotong keluar batas bawah kertas
                if (isFirstPage && count === 0) {
                    tbody.removeChild(tbody.lastElementChild);
                    break;
                }

                if (count === 0) {
                    count = 1;
                    break;
                } else {
                    tbody.removeChild(tbody.lastElementChild);
                    break;
                }
            }
            count++;
        }

        container.removeChild(tempPage);

        if (isFirstPage && count === 0) {
            ranges.push({ start: 0, count: 0, compactMeta: false, headerOnly: true });
            pageIdx++;
            continue;
        }

        ranges.push({ start: cursor, count: count, compactMeta: useCompactMeta, headerOnly: false });
        cursor += count;
        pageIdx++;

        if (pageIdx > 30) break;
    }

    // Aturan anti-yatim halaman: jangan biarkan halaman terakhir hanya berisi 1 langkah
    if (ranges.length > 1) {
        var lastRange = ranges[ranges.length - 1];
        var prevRange = ranges[ranges.length - 2];
        if (!prevRange.headerOnly && lastRange.count === 1 && prevRange.count > 2) {
            prevRange.count -= 1;
            lastRange.start -= 1;
            lastRange.count += 1;
        }
    }

    return ranges;
}

function lockRowExactHeight(tr, hPx) {
    tr.style.height = hPx + 'px';
    var cells = tr.children;
    for (var c = 0; c < cells.length; c++) {
        cells[c].style.height = hPx + 'px';
    }
}

function lockStaticTableRows(pageDiv) {
    var headRows = pageDiv.querySelectorAll('.sop-table thead tr');
    for (var h = 0; h < headRows.length; h++) {
        var hh = Math.ceil(headRows[h].getBoundingClientRect().height);
        headRows[h].style.height = hh + 'px';
    }
    var connRows = pageDiv.querySelectorAll('.sop-table tbody tr.connector-row');
    for (var c = 0; c < connRows.length; c++) {
        var ch = Math.ceil(connRows[c].getBoundingClientRect().height);
        lockRowExactHeight(connRows[c], ch);
    }
}

function balanceFullPageTableHeight(pageDiv) {
    lockStaticTableRows(pageDiv);
    var maxBodyHeight = getPageMaxContentHeight(pageDiv) - 2;
    var pageBody = pageDiv.querySelector('.page-body');
    if (!pageBody) return;

    var stepRows = pageDiv.querySelectorAll('.sop-table tbody tr.step-row');
    if (stepRows.length === 0) return;

    var baseHeights = [];
    for (var i = 0; i < stepRows.length; i++) {
        baseHeights.push(Math.ceil(stepRows[i].getBoundingClientRect().height));
    }

    var slack = Math.floor(maxBodyHeight - pageBody.offsetHeight);
    if (slack > 1) {
        var addPerRow = Math.floor(slack / stepRows.length);
        var remainder = slack % stepRows.length;

        for (var j = 0; j < stepRows.length; j++) {
            var targetH = baseHeights[j] + addPerRow + (j < remainder ? 1 : 0);
            lockRowExactHeight(stepRows[j], targetH);
        }

        var residual = Math.floor(maxBodyHeight - pageBody.offsetHeight);
        if (residual !== 0) {
            var lastRow = stepRows[stepRows.length - 1];
            var curLastH = Math.floor(lastRow.getBoundingClientRect().height);
            lockRowExactHeight(lastRow, Math.max(30, curLastH + residual));
        }
    } else {
        for (var m = 0; m < stepRows.length; m++) {
            lockRowExactHeight(stepRows[m], baseHeights[m]);
        }
    }
}

function stabilizeLastPageRowHeights(pageDiv) {
    lockStaticTableRows(pageDiv);
    var maxBodyHeight = getPageMaxContentHeight(pageDiv) - 4;
    var pageBody = pageDiv.querySelector('.page-body');
    if (!pageBody) return;

    var stepRows = pageDiv.querySelectorAll('.sop-table tbody tr.step-row');
    if (stepRows.length === 0) return;

    var availSlack = Math.max(0, Math.floor(maxBodyHeight - pageBody.offsetHeight));
    var safeExtra = Math.min(3, Math.floor(availSlack / stepRows.length));

    var heights = [];
    for (var i = 0; i < stepRows.length; i++) {
        heights.push(Math.ceil(stepRows[i].getBoundingClientRect().height) + safeExtra);
    }
    for (var j = 0; j < stepRows.length; j++) {
        lockRowExactHeight(stepRows[j], heights[j]);
    }
}

// ==========================================================================
// RENDER PREVIEW MULTI-HALAMAN + LEMBAR HISTORIS + DAFTAR TILIK + ZOOM
// ==========================================================================

function updatePreview() {
    var data = getFormData();
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;

    container.classList.add('zoom-suspended');
    container.innerHTML = '';

    var pageRanges = computeDynamicPageRanges(container, data);
    var flowPagesCount = pageRanges.length;
    currentCrossPagePlan = buildCrossPagePlan(pageRanges);
    var lastFlowPage = null;

    for (var pageIdx = 0; pageIdx < flowPagesCount; pageIdx++) {
        var range = pageRanges[pageIdx];
        var startIdx = range.start;
        var endIdx = startIdx + range.count;
        var isFullFlowPage = (pageIdx < flowPagesCount - 1) && !range.headerOnly;

        var pageDiv = document.createElement('div');
        pageDiv.className = 'a4-page' +
            (isFullFlowPage ? ' page-full' : ' page-last') +
            (range.compactMeta ? ' compact-meta' : '');
        pageDiv.setAttribute('data-page-idx', pageIdx);
        pageDiv.setAttribute('data-start-idx', startIdx);
        pageDiv.setAttribute('data-end-idx', endIdx);

        // Halaman 1 khusus Identitas SOP (jika langkah 1 tidak muat tanpa terpotong)
        if (range.headerOnly) {
            pageDiv.setAttribute('data-has-flow', '0');
            pageDiv.innerHTML = '<div class="page-body">' + buildHeaderPageOne(data) + '</div>';
            container.appendChild(wrapPageInZoomShell(pageDiv));
            continue;
        }

        pageDiv.setAttribute('data-has-flow', '1');
        var headerHtml = (pageIdx === 0) ? buildHeaderPageOne(data) : '';
        var rowsHtml = '';

        var incomingPrimary = (pageIdx > 0) ? currentCrossPagePlan.primaryByBreak[pageIdx - 1] : null;
        if (incomingPrimary && startIdx > 0) {
            var prevStepPelaksana = stepsList[startIdx - 1].pelaksana;
            rowsHtml += buildConnectorRowHtml(prevStepPelaksana, incomingPrimary.code, 'offpage-in-' + pageIdx);
        }

        for (var idx = startIdx; idx < endIdx; idx++) {
            rowsHtml += buildStepRowHtml(idx, stepsList[idx], true);
        }

        var outgoingPrimary = isFullFlowPage ? currentCrossPagePlan.primaryByBreak[pageIdx] : null;
        if (outgoingPrimary && endIdx > startIdx) {
            var lastStepPelaksana = stepsList[endIdx - 1].pelaksana;
            rowsHtml += buildConnectorRowHtml(lastStepPelaksana, outgoingPrimary.code, 'offpage-out-' + pageIdx);
        }

        pageDiv.innerHTML =
            '<div class="page-body">' +
                headerHtml +
                '<div class="sop-table-wrap">' +
                    '<table class="sop-table" id="table-page-' + pageIdx + '">' +
                        buildTableHeadHtml() +
                        '<tbody>' + rowsHtml + '</tbody>' +
                    '</table>' +
                '</div>' +
            '</div>';

        container.appendChild(wrapPageInZoomShell(pageDiv));
        lastFlowPage = pageDiv;

        if (isFullFlowPage) {
            balanceFullPageTableHeight(pageDiv);
        } else {
            stabilizeLastPageRowHeights(pageDiv);
        }
    }

    totalPages = flowPagesCount;
    if (showHistoris && lastFlowPage) {
        var lastBody = lastFlowPage.querySelector('.page-body');
        var maxH = getPageMaxContentHeight(lastFlowPage);
        lastBody.insertAdjacentHTML('beforeend', buildHistorisTableHtml(false));

        if (lastBody.offsetHeight > maxH) {
            var appended = lastBody.querySelector('.historis-section');
            if (appended) appended.remove();

            var histPage = document.createElement('div');
            histPage.className = 'a4-page page-last';
            histPage.setAttribute('data-page-idx', totalPages);
            histPage.setAttribute('data-has-flow', '0');
            histPage.innerHTML = '<div class="page-body">' + buildHistorisTableHtml(true) + '</div>';
            container.appendChild(wrapPageInZoomShell(histPage));
            totalPages++;
        }
    }

    if (showDaftarTilik) {
        var tilikCount = appendDaftarTilikPages(container, data, totalPages);
        totalPages += tilikCount;
    }

    var badgeEl = document.getElementById('pageSummaryBadge');
    if (badgeEl) {
        badgeEl.innerHTML = '<i class="fa-solid fa-layer-group"></i> ' + totalPages +
            ' Hal. (' + PAPER_MODES[currentPaperMode].label + ' • Arial ' + currentFontSize + ' pt)';
    }

    drawConnectors(false);
    requestAnimationFrame(function () {
        drawConnectors(false);
    });
}

// ==========================================================================
// MESIN PANAH SVG PRESISI + INLINE OFF-PAGE CONNECTOR + CLAMPING KETAT
// ==========================================================================
function drawConnectors(skipRezoom) {
    var stage = document.getElementById('previewAreaContainer');
    if (stage) stage.classList.add('zoom-suspended');

    var oldSvgs = document.querySelectorAll('.connectorSvgOverlay');
    for (var o = 0; o < oldSvgs.length; o++) {
        oldSvgs[o].remove();
    }

    var pages = document.querySelectorAll('.a4-page[data-has-flow="1"]');
    var svgNS = 'http://www.w3.org/2000/svg';
    var plan = currentCrossPagePlan || { stepToPage: {}, primaryByBreak: {}, inlineLinks: [], inlineByFrom: {} };

    for (var p = 0; p < pages.length; p++) {
        var pageDiv = pages[p];
        var pageIdx = parseInt(pageDiv.getAttribute('data-page-idx'), 10);
        var tableWrap = pageDiv.querySelector('.sop-table-wrap');
        if (!tableWrap) continue;

        var wrapRect = tableWrap.getBoundingClientRect();
        if (wrapRect.width === 0 || wrapRect.height === 0) continue;

        var startIdx = parseInt(pageDiv.getAttribute('data-start-idx'), 10);
        var endIdx = parseInt(pageDiv.getAttribute('data-end-idx'), 10);

        var pelZoneLeft = 0;
        var pelZoneRight = wrapRect.width;
        var firstFlowRow = tableWrap.querySelector('tbody tr.step-row');
        if (firstFlowRow) {
            var flowCells = firstFlowRow.querySelectorAll('td.flow-cell');
            if (flowCells.length > 0) {
                var firstRect = flowCells[0].getBoundingClientRect();
                var lastRect = flowCells[flowCells.length - 1].getBoundingClientRect();
                pelZoneLeft = (firstRect.left - wrapRect.left) + 2;
                pelZoneRight = (lastRect.right - wrapRect.left) - 2;
            }
        }
        var theadEl = tableWrap.querySelector('thead');
        var theadBottom = theadEl ? (theadEl.getBoundingClientRect().bottom - wrapRect.top) : 0;

        var svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('class', 'connectorSvgOverlay');
        svg.setAttribute('viewBox', '0 0 ' + wrapRect.width.toFixed(2) + ' ' + wrapRect.height.toFixed(2));
        svg.setAttribute('preserveAspectRatio', 'none');

        var defs = document.createElementNS(svgNS, 'defs');
        var marker = document.createElementNS(svgNS, 'marker');
        marker.setAttribute('id', 'arrowhead-' + pageIdx);
        marker.setAttribute('markerWidth', '7');
        marker.setAttribute('markerHeight', '7');
        marker.setAttribute('refX', '6.5');
        marker.setAttribute('refY', '3.5');
        marker.setAttribute('orient', 'auto');
        marker.setAttribute('markerUnits', 'userSpaceOnUse');

        var markerPath = document.createElementNS(svgNS, 'path');
        markerPath.setAttribute('d', 'M0,0.5 L6.5,3.5 L0,6.5 Z');
        markerPath.setAttribute('fill', '#000000');
        marker.appendChild(markerPath);
        defs.appendChild(marker);
        svg.appendChild(defs);

        var usedVerticalLanes = [];
        var usedHorizontalLanes = [];
        var placedLabelBoxes = [];
        var allShapeBoxes = [];
        var usedEntryCounts = {};
        var usedNodeSides = {};
        var reservedForInlineIn = {};

        var INLINE_PW = 20;
        var INLINE_PH = 19;
        var INLINE_MIN_NEED = INLINE_PW + 14;

        function clampX(x) {
            return Math.max(pelZoneLeft + 2, Math.min(pelZoneRight - 2, x));
        }

        function clampY(y) {
            return Math.max(theadBottom + 2, Math.min(wrapRect.height - 2, y));
        }

        function markNodeSide(nodeId, side) {
            if (!nodeId || !side) return;
            if (!usedNodeSides[nodeId]) usedNodeSides[nodeId] = {};
            usedNodeSides[nodeId][side] = true;
        }

        function getBox(el) {
            var r = el.getBoundingClientRect();
            var td = el.closest('td');
            var tdRect = td ? td.getBoundingClientRect() : r;
            var inset = 1;
            return {
                id: el.id || '',
                shape: el.getAttribute('data-shape') || '',
                left: (r.left - wrapRect.left) + inset,
                right: (r.right - wrapRect.left) - inset,
                top: (r.top - wrapRect.top) + inset,
                bottom: (r.bottom - wrapRect.top) - inset,
                cx: r.left + r.width / 2 - wrapRect.left,
                cy: r.top + r.height / 2 - wrapRect.top,
                w: r.width - inset * 2,
                h: r.height - inset * 2,
                tdLeft: tdRect.left - wrapRect.left,
                tdRight: tdRect.right - wrapRect.left,
                tdTop: tdRect.top - wrapRect.top,
                tdBottom: tdRect.bottom - wrapRect.top
            };
        }

        // Titik dinding kiri/kanan persis di tepi shape (termasuk kemiringan belah ketupat)
        function getSideWallX(box, side, y) {
            var base = (side === 'right') ? box.right : box.left;
            if (box.shape === 'decision' && box.h > 0 && Math.abs(y - box.cy) > 0.5) {
                var inset = Math.min(box.w * 0.38, Math.abs(y - box.cy) * (box.w / box.h));
                return (side === 'right') ? (base - inset) : (base + inset);
            }
            return base;
        }

        var pageShapes = tableWrap.querySelectorAll('.flow-svg');
        for (var ps = 0; ps < pageShapes.length; ps++) {
            var sb = getBox(pageShapes[ps]);
            allShapeBoxes.push({
                id: sb.id,
                left: sb.left - 3,
                right: sb.right + 3,
                top: sb.top - 3,
                bottom: sb.bottom + 3
            });
        }

        // Pra-reservasi sisi masuk bagi langkah yang menerima konektor inline lintas halaman
        for (var pre = 0; pre < plan.inlineLinks.length; pre++) {
            var preLink = plan.inlineLinks[pre];
            if (preLink.toPage !== pageIdx) continue;
            var preTargetEl = document.getElementById('shape-' + preLink.toIdx);
            if (!preTargetEl) continue;
            var pb = getBox(preTargetEl);
            var spLeft = pb.left - pelZoneLeft;
            var spRight = pelZoneRight - pb.right;
            if (spLeft < INLINE_MIN_NEED && spRight >= INLINE_MIN_NEED) {
                reservedForInlineIn[pb.id] = 'right';
            } else if (spRight < INLINE_MIN_NEED && spLeft >= INLINE_MIN_NEED) {
                reservedForInlineIn[pb.id] = 'left';
            }
        }

        function intervalsOverlap(a1, a2, b1, b2, pad) {
            var minA = Math.min(a1, a2) - pad;
            var maxA = Math.max(a1, a2) + pad;
            var minB = Math.min(b1, b2);
            var maxB = Math.max(b1, b2);
            return maxA >= minB && maxB >= minA;
        }

        function segmentHitsAnyShape(x1, y1, x2, y2, ignoreIds) {
            var minX = Math.min(x1, x2);
            var maxX = Math.max(x1, x2);
            var minY = Math.min(y1, y2);
            var maxY = Math.max(y1, y2);
            for (var i = 0; i < allShapeBoxes.length; i++) {
                var box = allShapeBoxes[i];
                if (ignoreIds && box.id && ignoreIds.indexOf(box.id) !== -1) continue;
                if (!(maxX < box.left || minX > box.right || maxY < box.top || minY > box.bottom)) {
                    return true;
                }
            }
            return false;
        }

        function segmentOverlapsSameAxisLane(x1, y1, x2, y2) {
            if (Math.abs(x1 - x2) < 1.2) {
                for (var v = 0; v < usedVerticalLanes.length; v++) {
                    var vl = usedVerticalLanes[v];
                    if (Math.abs(vl.x - x1) < 5.5 && intervalsOverlap(y1, y2, vl.y1, vl.y2, 3)) {
                        return true;
                    }
                }
            } else if (Math.abs(y1 - y2) < 1.2) {
                for (var h = 0; h < usedHorizontalLanes.length; h++) {
                    var hl = usedHorizontalLanes[h];
                    if (Math.abs(hl.y - y1) < 5.5 && intervalsOverlap(x1, x2, hl.x1, hl.x2, 3)) {
                        return true;
                    }
                }
            }
            return false;
        }

        function boxHitsAnyLane(box) {
            for (var v = 0; v < usedVerticalLanes.length; v++) {
                var vl = usedVerticalLanes[v];
                if (vl.x >= box.left && vl.x <= box.right && intervalsOverlap(vl.y1, vl.y2, box.top, box.bottom, 1)) {
                    return true;
                }
            }
            for (var h = 0; h < usedHorizontalLanes.length; h++) {
                var hl = usedHorizontalLanes[h];
                if (hl.y >= box.top && hl.y <= box.bottom && intervalsOverlap(hl.x1, hl.x2, box.left, box.right, 1)) {
                    return true;
                }
            }
            return false;
        }

        // Mencari jalur vertikal bebas secara KETAT di dalam rentang [minBound, maxBound]
        function tryAllocateVerticalXOnSide(preferredX, y1, y2, stepDir, minBound, maxBound, ignoreIds) {
            var lo = Math.max(pelZoneLeft + 2, minBound);
            var hi = Math.min(pelZoneRight - 2, maxBound);
            if (lo > hi) return null;

            var base = Math.max(lo, Math.min(hi, preferredX));
            var dir = stepDir >= 0 ? 1 : -1;
            var candidates = [base];
            for (var k = 1; k <= 30; k++) {
                var c1 = base + dir * 7 * k;
                var c2 = base - dir * 7 * k;
                if (c1 >= lo && c1 <= hi) candidates.push(c1);
                if (c2 >= lo && c2 <= hi) candidates.push(c2);
            }

            for (var c = 0; c < candidates.length; c++) {
                var x = candidates[c];
                var clash = false;
                for (var u = 0; u < usedVerticalLanes.length; u++) {
                    var lane = usedVerticalLanes[u];
                    if (Math.abs(lane.x - x) < 6.5 && intervalsOverlap(y1, y2, lane.y1, lane.y2, 4)) {
                        clash = true;
                        break;
                    }
                }
                if (!clash && segmentHitsAnyShape(x, y1, x, y2, ignoreIds)) {
                    clash = true;
                }
                if (!clash) return x;
            }
            return null;
        }

        // Memilih koridor vertikal paling bersih yang DIJAMIN berada di luar badan b1 maupun b2
        function chooseVerticalCorridor(b1, b2, preferSide, sameCol) {
            var y1 = Math.min(b1.cy, b2.cy);
            var y2 = Math.max(b1.cy, b2.cy);
            var minLeftEdge = Math.min(b1.left, b2.left);
            var maxRightEdge = Math.max(b1.right, b2.right);

            var leftZone = {
                lo: pelZoneLeft + 3,
                hi: minLeftEdge - 6,
                pref: Math.max(Math.min(b1.tdLeft, b2.tdLeft) + 4, minLeftEdge - 10),
                dir: -1
            };
            var rightZone = {
                lo: maxRightEdge + 6,
                hi: pelZoneRight - 3,
                pref: Math.min(Math.max(b1.tdRight, b2.tdRight) - 4, maxRightEdge + 10),
                dir: 1
            };

            var zones = [];
            if (!sameCol) {
                var toRight = b2.cx > b1.cx;
                var midLo = (toRight ? b1.right : b2.right) + 6;
                var midHi = (toRight ? b2.left : b1.left) - 6;
                var midZone = (midLo <= midHi) ? {
                    lo: midLo,
                    hi: midHi,
                    pref: toRight ? Math.min(b2.left - 9, b2.tdLeft + 6) : Math.max(b2.right + 9, b2.tdRight - 6),
                    dir: toRight ? -1 : 1
                } : null;

                if (preferSide === 'left') {
                    if (!toRight && midZone) zones.push(midZone);
                    zones.push(leftZone);
                    if (toRight && midZone) zones.push(midZone);
                    zones.push(rightZone);
                } else if (preferSide === 'right') {
                    if (toRight && midZone) zones.push(midZone);
                    zones.push(rightZone);
                    if (!toRight && midZone) zones.push(midZone);
                    zones.push(leftZone);
                } else {
                    if (midZone) zones.push(midZone);
                    zones.push(toRight ? rightZone : leftZone);
                    zones.push(toRight ? leftZone : rightZone);
                }
            } else {
                if (preferSide === 'right') {
                    zones = [rightZone, leftZone];
                } else {
                    zones = [leftZone, rightZone];
                }
            }

            // Jangan abaikan b1/b2 agar koridor vertikal tidak pernah menembus badan shape mana pun
            for (var z = 0; z < zones.length; z++) {
                var cand = tryAllocateVerticalXOnSide(zones[z].pref, y1, y2, zones[z].dir, zones[z].lo, zones[z].hi, null);
                if (cand !== null) return cand;
            }

            // Fallback aman bila ruang sangat padat: pilih zona dengan ruang tersedia terluas
            var bestZone = zones[0];
            var bestSpan = -99999;
            for (var f = 0; f < zones.length; f++) {
                var span = zones[f].hi - zones[f].lo;
                if (span > bestSpan) {
                    bestSpan = span;
                    bestZone = zones[f];
                }
            }
            return clampX(Math.max(bestZone.lo, Math.min(bestZone.hi, bestZone.pref)));
        }

        function allocateHorizontalY(preferredY, x1, x2, stepDir, ignoreIds) {
            var y = clampY(preferredY);
            var dir = stepDir >= 0 ? 1 : -1;
            for (var attempt = 0; attempt < 18; attempt++) {
                var clash = false;
                for (var u = 0; u < usedHorizontalLanes.length; u++) {
                    var lane = usedHorizontalLanes[u];
                    if (Math.abs(lane.y - y) < 6 && intervalsOverlap(x1, x2, lane.x1, lane.x2, 4)) {
                        clash = true;
                        break;
                    }
                }
                if (!clash && segmentHitsAnyShape(x1, y, x2, y, ignoreIds)) {
                    clash = true;
                }
                if (!clash) break;
                var nextY = y + dir * 6;
                if (nextY < theadBottom + 3 || nextY > wrapRect.height - 3) {
                    dir = -dir;
                    nextY = clampY(preferredY + dir * 6 * (attempt + 1));
                }
                y = clampY(nextY);
            }
            return y;
        }

        function registerPolylineLanes(pts) {
            for (var i = 0; i < pts.length - 1; i++) {
                var p1 = pts[i];
                var p2 = pts[i + 1];
                if (Math.abs(p1.x - p2.x) < 1.2 && Math.abs(p1.y - p2.y) > 2) {
                    usedVerticalLanes.push({ x: p1.x, y1: Math.min(p1.y, p2.y), y2: Math.max(p1.y, p2.y) });
                } else if (Math.abs(p1.y - p2.y) < 1.2 && Math.abs(p1.x - p2.x) > 2) {
                    usedHorizontalLanes.push({ y: p1.y, x1: Math.min(p1.x, p2.x), x2: Math.max(p1.x, p2.x) });
                }
            }
        }

        function boxesOverlap(a, b) {
            return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
        }

        function computeLabelBox(textStr, x, y, anchor) {
            var estW = Math.max(14, textStr.length * 4.9 + 5);
            var estH = 10.5;
            var left = x;
            if (anchor === 'end') left = x - estW;
            else if (anchor === 'middle') left = x - estW / 2;
            return {
                left: left,
                right: left + estW,
                top: y - estH + 2,
                bottom: y + 2
            };
        }

        function appendLabelSvg(textStr, x, y, anchor, finalBox) {
            placedLabelBoxes.push({
                left: finalBox.left - 3,
                right: finalBox.right + 3,
                top: finalBox.top - 2,
                bottom: finalBox.bottom + 2
            });

            var txt = document.createElementNS(svgNS, 'text');
            txt.textContent = textStr;
            txt.setAttribute('x', x.toFixed(1));
            txt.setAttribute('y', y.toFixed(1));
            txt.setAttribute('text-anchor', anchor || 'start');
            txt.setAttribute('font-size', '7.8pt');
            txt.setAttribute('font-family', 'Arial, Helvetica, sans-serif');
            txt.setAttribute('font-weight', 'bold');
            txt.setAttribute('fill', '#000000');
            txt.setAttribute('stroke', '#ffffff');
            txt.setAttribute('stroke-width', '3.4');
            txt.setAttribute('paint-order', 'stroke');
            svg.appendChild(txt);
        }

        function placeSmartLabel(textStr, pts, preferEnd) {
            if (!textStr || pts.length < 2) return;

            var s0 = pts[0], s1 = pts[1];
            var startCands = [];
            if (Math.abs(s0.x - s1.x) < 1.5) {
                var sy = s0.y + Math.min(13, Math.max(9, Math.abs(s1.y - s0.y) * 0.42)) * (s1.y >= s0.y ? 1 : -1);
                startCands.push({ x: s0.x + 5, y: sy, anchor: 'start' });
                startCands.push({ x: s0.x - 5, y: sy, anchor: 'end' });
            } else {
                var goR = s1.x >= s0.x;
                startCands.push({ x: s0.x + (goR ? 5 : -5), y: s0.y - 4, anchor: goR ? 'start' : 'end' });
                startCands.push({ x: s0.x + (goR ? 5 : -5), y: s0.y + 11, anchor: goR ? 'start' : 'end' });
            }

            var e0 = pts[pts.length - 2], e1 = pts[pts.length - 1];
            var endCands = [];
            if (Math.abs(e0.x - e1.x) < 1.5) {
                var ey = e1.y - (e1.y >= e0.y ? 7 : -12);
                endCands.push({ x: e1.x + 5, y: ey, anchor: 'start' });
                endCands.push({ x: e1.x - 5, y: ey, anchor: 'end' });
            } else {
                var enterFromRight = e0.x > e1.x;
                var ex = enterFromRight ? (e1.x + 7) : (e1.x - 7);
                endCands.push({ x: ex, y: e1.y - 4, anchor: enterFromRight ? 'start' : 'end' });
                endCands.push({ x: ex, y: e1.y + 11, anchor: enterFromRight ? 'start' : 'end' });
            }

            var midCands = [];
            if (pts.length >= 3) {
                var m0 = pts[1], m1 = pts[2];
                var mx = (m0.x + m1.x) / 2;
                var my = (m0.y + m1.y) / 2;
                if (Math.abs(m0.x - m1.x) < 1.5) {
                    midCands.push({ x: mx + 5, y: my, anchor: 'start' });
                    midCands.push({ x: mx - 5, y: my, anchor: 'end' });
                } else {
                    midCands.push({ x: mx, y: my - 4, anchor: 'middle' });
                    midCands.push({ x: mx, y: my + 11, anchor: 'middle' });
                }
            }

            var candidates = preferEnd
                ? endCands.concat(midCands, startCands)
                : startCands.concat(midCands, endCands);

            var best = candidates[0];
            var bestScore = 999999;

            for (var c = 0; c < candidates.length; c++) {
                var cand = { x: candidates[c].x, y: candidates[c].y, anchor: candidates[c].anchor };
                cand.y = Math.max(theadBottom + 10, Math.min(wrapRect.height - 3, cand.y));
                var box = computeLabelBox(textStr, cand.x, cand.y, cand.anchor);

                if (box.left < pelZoneLeft) {
                    cand.x += (pelZoneLeft - box.left);
                    box = computeLabelBox(textStr, cand.x, cand.y, cand.anchor);
                }
                if (box.right > pelZoneRight) {
                    cand.x -= (box.right - pelZoneRight);
                    box = computeLabelBox(textStr, cand.x, cand.y, cand.anchor);
                }

                var score = c * 0.1;
                if (box.top < theadBottom + 1 || box.bottom > wrapRect.height - 1) score += 90;
                for (var lb = 0; lb < placedLabelBoxes.length; lb++) {
                    if (boxesOverlap(box, placedLabelBoxes[lb])) score += 120;
                }
                for (var sbIdx = 0; sbIdx < allShapeBoxes.length; sbIdx++) {
                    if (boxesOverlap(box, allShapeBoxes[sbIdx])) score += 60;
                }

                if (score < bestScore) {
                    bestScore = score;
                    best = cand;
                    best._box = box;
                }
                if (score < 1) break;
            }

            var finalBox = best._box || computeLabelBox(textStr, best.x, best.y, best.anchor);
            appendLabelSvg(textStr, best.x, best.y, best.anchor, finalBox);
        }

        function placeInlineArrowLabel(textStr, x1, y1, x2, y2) {
            if (!textStr) return;
            var midX = (x1 + x2) / 2;
            var topY = Math.max(theadBottom + 10, Math.min(y1, y2) - 4);
            var botY = Math.min(wrapRect.height - 3, Math.max(y1, y2) + 11);
            var candidates = [
                { x: midX, y: topY, anchor: 'middle' },
                { x: midX, y: botY, anchor: 'middle' }
            ];

            var best = candidates[0];
            var bestScore = 999999;

            for (var c = 0; c < candidates.length; c++) {
                var cand = { x: candidates[c].x, y: candidates[c].y, anchor: candidates[c].anchor };
                var box = computeLabelBox(textStr, cand.x, cand.y, cand.anchor);

                if (box.left < pelZoneLeft) {
                    cand.x += (pelZoneLeft - box.left);
                    box = computeLabelBox(textStr, cand.x, cand.y, cand.anchor);
                }
                if (box.right > pelZoneRight) {
                    cand.x -= (box.right - pelZoneRight);
                    box = computeLabelBox(textStr, cand.x, cand.y, cand.anchor);
                }

                var score = c * 0.1;
                if (box.top < theadBottom + 1 || box.bottom > wrapRect.height - 1) score += 90;
                for (var lb = 0; lb < placedLabelBoxes.length; lb++) {
                    if (boxesOverlap(box, placedLabelBoxes[lb])) score += 120;
                }
                for (var sbIdx = 0; sbIdx < allShapeBoxes.length; sbIdx++) {
                    if (boxesOverlap(box, allShapeBoxes[sbIdx])) score += 60;
                }

                if (score < bestScore) {
                    bestScore = score;
                    best = cand;
                    best._box = box;
                }
                if (score < 1) break;
            }

            var finalBox = best._box || computeLabelBox(textStr, best.x, best.y, best.anchor);
            appendLabelSvg(textStr, best.x, best.y, best.anchor, finalBox);
        }

        function drawInlinePentagon(px, py, codeText) {
            var g = document.createElementNS(svgNS, 'g');
            var poly = document.createElementNS(svgNS, 'polygon');
            var ptsStr = [
                px.toFixed(1) + ',' + py.toFixed(1),
                (px + INLINE_PW).toFixed(1) + ',' + py.toFixed(1),
                (px + INLINE_PW).toFixed(1) + ',' + (py + 12).toFixed(1),
                (px + INLINE_PW / 2).toFixed(1) + ',' + (py + INLINE_PH).toFixed(1),
                px.toFixed(1) + ',' + (py + 12).toFixed(1)
            ].join(' ');
            poly.setAttribute('points', ptsStr);
            poly.setAttribute('fill', '#ffffff');
            poly.setAttribute('stroke', '#000000');
            poly.setAttribute('stroke-width', '1.35');
            g.appendChild(poly);

            if (codeText) {
                var t = document.createElementNS(svgNS, 'text');
                t.textContent = codeText;
                t.setAttribute('x', (px + INLINE_PW / 2).toFixed(1));
                t.setAttribute('y', (py + 10.5).toFixed(1));
                t.setAttribute('text-anchor', 'middle');
                t.setAttribute('font-size', codeText.length > 1 ? '7pt' : '8pt');
                t.setAttribute('font-family', 'Arial, Helvetica, sans-serif');
                t.setAttribute('font-weight', 'bold');
                t.setAttribute('fill', '#000000');
                g.appendChild(t);
            }

            svg.appendChild(g);
            allShapeBoxes.push({
                id: 'inline-pent-' + allShapeBoxes.length,
                left: px - 2,
                right: px + INLINE_PW + 2,
                top: py - 2,
                bottom: py + INLINE_PH + 2
            });

            return {
                left: px,
                right: px + INLINE_PW,
                top: py,
                bottom: py + INLINE_PH,
                cx: px + INLINE_PW / 2,
                cy: py + 8.5
            };
        }

        function findFreeInlinePosition(anchorBox, side, gap, customBasePy) {
            var px = (side === 'right')
                ? (anchorBox.right + gap)
                : (anchorBox.left - gap - INLINE_PW);

            if (side === 'right' && px + INLINE_PW > pelZoneRight) {
                px = Math.max(anchorBox.right + 10, pelZoneRight - INLINE_PW);
            }
            if (side === 'left' && px < pelZoneLeft) {
                px = Math.min(anchorBox.left - INLINE_PW - 10, pelZoneLeft);
            }

            var basePy = (typeof customBasePy === 'number') ? customBasePy : (anchorBox.cy - 8.5);
            var dyOffsets = [0, -16, 16, -26, 26, -36, 36];
            var dxShifts = [0, (side === 'right' ? 14 : -14), (side === 'right' ? 26 : -26)];
            var minPy = theadBottom + 2;
            var maxPy = Math.max(minPy, wrapRect.height - INLINE_PH - 2);

            var bestPos = { px: px, py: Math.max(minPy, Math.min(maxPy, basePy)) };
            var bestScore = 999999;

            for (var xIdx = 0; xIdx < dxShifts.length; xIdx++) {
                var candPx = px + dxShifts[xIdx];
                if (candPx < pelZoneLeft || candPx + INLINE_PW > pelZoneRight) continue;
                if (side === 'right' && candPx < anchorBox.right + 10) continue;
                if (side === 'left' && candPx + INLINE_PW > anchorBox.left - 10) continue;

                for (var d = 0; d < dyOffsets.length; d++) {
                    var candPy = Math.max(minPy, Math.min(maxPy, basePy + dyOffsets[d]));
                    var candBox = {
                        left: candPx - 2,
                        right: candPx + INLINE_PW + 2,
                        top: candPy - 2,
                        bottom: candPy + INLINE_PH + 2
                    };

                    var score = xIdx * 10 + d * 2;
                    for (var sIdx = 0; sIdx < allShapeBoxes.length; sIdx++) {
                        if (boxesOverlap(candBox, allShapeBoxes[sIdx])) score += 200;
                    }
                    if (boxHitsAnyLane(candBox)) score += 100;

                    if (score < bestScore) {
                        bestScore = score;
                        bestPos = { px: candPx, py: candPy };
                    }
                    if (score === 0) return bestPos;
                }
            }

            return bestPos;
        }

        function appendArrowPath(pts) {
            if (pts.length < 2) return;
            registerPolylineLanes(pts);

            var dParts = ['M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1)];
            for (var k = 1; k < pts.length; k++) {
                dParts.push('L ' + pts[k].x.toFixed(1) + ' ' + pts[k].y.toFixed(1));
            }

            var path = document.createElementNS(svgNS, 'path');
            path.setAttribute('d', dParts.join(' '));
            path.setAttribute('stroke', '#000000');
            path.setAttribute('stroke-width', '1.15');
            path.setAttribute('stroke-linejoin', 'miter');
            path.setAttribute('fill', 'none');
            path.setAttribute('marker-end', 'url(#arrowhead-' + pageIdx + ')');
            svg.appendChild(path);
        }

        function claimEntryOffset(nodeId, side) {
            var key = nodeId + ':' + side;
            var count = usedEntryCounts[key] || 0;
            usedEntryCounts[key] = count + 1;
            if (count === 0) return 0;
            var mag = Math.min(4.5, Math.ceil(count / 2) * 3.5);
            return (count % 2 === 1 ? 1 : -1) * mag;
        }

        // Bangun rute samping-ke-samping dengan JAMINAN dinding keluar & masuk selalu sesuai arah koridor
        function routeSideToSide(b1, b2, corridorX, ignoreIds) {
            var exitSide = (corridorX >= b1.cx) ? 'right' : 'left';
            var entrySide = (corridorX >= b2.cx) ? 'right' : 'left';
            var sX = getSideWallX(b1, exitSide, b1.cy);
            var eY = b2.cy + claimEntryOffset(b2.id, entrySide);
            var eX = getSideWallX(b2, entrySide, eY);

            var spanOut = Math.abs(corridorX - sX);
            if (spanOut > 9 && segmentOverlapsSameAxisLane(sX, b1.cy, corridorX, b1.cy)) {
                var hExitY = allocateHorizontalY(b1.cy, sX, corridorX, 1, ignoreIds);
                if (Math.abs(hExitY - b1.cy) >= 1.5) {
                    var stubX = (exitSide === 'right')
                        ? Math.min(corridorX - 2, sX + 6)
                        : Math.max(corridorX + 2, sX - 6);
                    return [
                        { x: sX, y: b1.cy },
                        { x: stubX, y: b1.cy },
                        { x: stubX, y: hExitY },
                        { x: corridorX, y: hExitY },
                        { x: corridorX, y: eY },
                        { x: eX, y: eY }
                    ];
                }
            }

            return [
                { x: sX, y: b1.cy },
                { x: corridorX, y: b1.cy },
                { x: corridorX, y: eY },
                { x: eX, y: eY }
            ];
        }

        function drawInlineOutgoing(curEl, link, preferredSide) {
            if (!curEl || !link) return;
            var b = getBox(curEl);
            var spaceRight = pelZoneRight - b.right;
            var spaceLeft = b.left - pelZoneLeft;

            var side = preferredSide;
            if (side === 'right' && spaceRight < INLINE_MIN_NEED && spaceLeft >= INLINE_MIN_NEED) side = 'left';
            else if (side === 'left' && spaceLeft < INLINE_MIN_NEED && spaceRight >= INLINE_MIN_NEED) side = 'right';
            else if (side !== 'left' && side !== 'right') {
                side = (spaceRight >= INLINE_MIN_NEED || spaceRight >= spaceLeft) ? 'right' : 'left';
            }

            var avail = (side === 'right') ? spaceRight : spaceLeft;
            var idealGap = link.label ? Math.max(24, link.label.length * 4.8 + 10) : 18;
            var gap = Math.max(12, Math.min(idealGap, avail - INLINE_PW - 2));

            var pos = findFreeInlinePosition(b, side, gap);
            var pBox = drawInlinePentagon(pos.px, pos.py, link.code);

            var startX = (side === 'right') ? b.right : b.left;
            var endX = (side === 'right') ? pBox.left : pBox.right;
            var pts;

            if (Math.abs(pBox.cy - b.cy) < 1.5 && !segmentOverlapsSameAxisLane(startX, b.cy, endX, b.cy)) {
                pts = [
                    { x: startX, y: b.cy },
                    { x: endX, y: b.cy }
                ];
            } else {
                var midX = (startX + endX) / 2;
                pts = [
                    { x: startX, y: b.cy },
                    { x: midX, y: b.cy },
                    { x: midX, y: pBox.cy },
                    { x: endX, y: pBox.cy }
                ];
            }

            appendArrowPath(pts);
            markNodeSide(b.id, side);

            if (link.label) {
                placeInlineArrowLabel(link.label, startX, b.cy, endX, pBox.cy);
            }
        }

        function drawInlineIncoming(targetEl, link) {
            if (!targetEl || !link) return;
            var b = getBox(targetEl);
            var spaceRight = pelZoneRight - b.right;
            var spaceLeft = b.left - pelZoneLeft;
            var nodeUsed = usedNodeSides[b.id] || {};

            var entryMode = 'left';
            var placeSide = 'left';

            if (!nodeUsed.left && spaceLeft >= INLINE_MIN_NEED) {
                entryMode = 'left';
                placeSide = 'left';
            } else if (!nodeUsed.right && spaceRight >= INLINE_MIN_NEED) {
                entryMode = 'right';
                placeSide = 'right';
            } else if (!nodeUsed.top) {
                entryMode = 'top';
                placeSide = (spaceRight >= spaceLeft) ? 'right' : 'left';
            } else if (spaceLeft >= spaceRight) {
                entryMode = 'left';
                placeSide = 'left';
            } else {
                entryMode = 'right';
                placeSide = 'right';
            }

            var avail = (placeSide === 'right') ? spaceRight : spaceLeft;
            var gap = Math.max(12, Math.min(18, avail - INLINE_PW - 2));

            if (entryMode === 'top') {
                var baseTopPy = Math.max(theadBottom + 2, b.top - INLINE_PH - 4);
                var posTop = findFreeInlinePosition(b, placeSide, gap, baseTopPy);
                var pBoxTop = drawInlinePentagon(posTop.px, posTop.py, link.code);
                var sXTop = (placeSide === 'right') ? pBoxTop.left : pBoxTop.right;
                var enterXTop = b.cx + claimEntryOffset(b.id, 'top');
                var routeY = allocateHorizontalY(Math.min(pBoxTop.cy, b.top - 7), sXTop, enterXTop, -1, [b.id]);

                var ptsTop;
                if (Math.abs(routeY - pBoxTop.cy) < 1.5) {
                    ptsTop = [
                        { x: sXTop, y: pBoxTop.cy },
                        { x: enterXTop, y: pBoxTop.cy },
                        { x: enterXTop, y: b.top }
                    ];
                } else {
                    var stepX = (placeSide === 'right') ? (sXTop - 5) : (sXTop + 5);
                    ptsTop = [
                        { x: sXTop, y: pBoxTop.cy },
                        { x: stepX, y: pBoxTop.cy },
                        { x: stepX, y: routeY },
                        { x: enterXTop, y: routeY },
                        { x: enterXTop, y: b.top }
                    ];
                }

                appendArrowPath(ptsTop);
                markNodeSide(b.id, 'top');
                return;
            }

            var pos = findFreeInlinePosition(b, placeSide, gap);
            var pBox = drawInlinePentagon(pos.px, pos.py, link.code);

            var startX = (placeSide === 'left') ? pBox.right : pBox.left;
            var endY = b.cy + claimEntryOffset(b.id, placeSide);
            var endX = getSideWallX(b, placeSide, endY);
            var pts;

            if (Math.abs(pBox.cy - endY) < 1.5 && !segmentOverlapsSameAxisLane(startX, endY, endX, endY)) {
                pts = [
                    { x: startX, y: endY },
                    { x: endX, y: endY }
                ];
            } else {
                var midX = (startX + endX) / 2;
                pts = [
                    { x: startX, y: pBox.cy },
                    { x: midX, y: pBox.cy },
                    { x: midX, y: endY },
                    { x: endX, y: endY }
                ];
            }

            appendArrowPath(pts);
            markNodeSide(b.id, placeSide);
        }

        function connectElements(el1, el2, opts) {
            if (!el1 || !el2) return;
            opts = opts || {};

            var b1 = getBox(el1);
            var b2 = getBox(el2);
            var ignoreIds = [b1.id, b2.id];
            var sameCol = Math.abs(b1.cx - b2.cx) < 2.5;
            var isBackward = b2.cy <= b1.cy;
            var isAdjacent = !!opts.isAdjacent;
            var labelText = opts.label || '';
            var preferEndLabel = !!opts.preferEndLabel;
            var forceExitPort = opts.exitPort || '';

            var pts = [];

            if (!isBackward) {
                if (sameCol && isAdjacent && (!forceExitPort || forceExitPort === 'bottom')) {
                    pts = [
                        { x: b1.cx, y: b1.bottom },
                        { x: b2.cx, y: b2.top }
                    ];
                } else if (!sameCol && isAdjacent && forceExitPort === 'bottom') {
                    var gapMidY = allocateHorizontalY((b1.bottom + b2.top) / 2, b1.cx, b2.cx, 1, ignoreIds);
                    var targetX = b2.cx + claimEntryOffset(b2.id, 'top');
                    pts = [
                        { x: b1.cx, y: b1.bottom },
                        { x: b1.cx, y: gapMidY },
                        { x: targetX, y: gapMidY },
                        { x: targetX, y: b2.top }
                    ];
                } else if (!sameCol && isAdjacent && (forceExitPort === 'right' || forceExitPort === 'left' || !forceExitPort)) {
                    var goRight = (forceExitPort === 'right') || (!forceExitPort && b2.cx > b1.cx);
                    var startX = goRight ? b1.right : b1.left;
                    var enterX = b2.cx + claimEntryOffset(b2.id, 'top');

                    if ((goRight && enterX < startX + 4) || (!goRight && enterX > startX - 4)) {
                        var turnX = goRight
                            ? tryAllocateVerticalXOnSide(b1.right + 10, b1.cy, b2.top, 1, b1.right + 6, pelZoneRight - 3, null)
                            : tryAllocateVerticalXOnSide(b1.left - 10, b1.cy, b2.top, -1, pelZoneLeft + 3, b1.left - 6, null);

                        if (turnX === null) {
                            // Sisi paksa penuh -> balikkan ke sisi tujuan agar tidak melintasi shape
                            goRight = !goRight;
                            startX = goRight ? b1.right : b1.left;
                            pts = [
                                { x: startX, y: b1.cy },
                                { x: enterX, y: b1.cy },
                                { x: enterX, y: b2.top }
                            ];
                        } else {
                            var midTurnY = allocateHorizontalY((b1.bottom + b2.top) / 2, turnX, enterX, 1, ignoreIds);
                            pts = [
                                { x: startX, y: b1.cy },
                                { x: turnX, y: b1.cy },
                                { x: turnX, y: midTurnY },
                                { x: enterX, y: midTurnY },
                                { x: enterX, y: b2.top }
                            ];
                        }
                    } else {
                        var exitY = allocateHorizontalY(b1.cy, startX, enterX, 1, ignoreIds);
                        if (Math.abs(exitY - b1.cy) < 0.8) {
                            pts = [
                                { x: startX, y: b1.cy },
                                { x: enterX, y: b1.cy },
                                { x: enterX, y: b2.top }
                            ];
                        } else {
                            var stubX = goRight
                                ? Math.min(enterX - 2, startX + 6)
                                : Math.max(enterX + 2, startX - 6);
                            pts = [
                                { x: startX, y: b1.cy },
                                { x: stubX, y: b1.cy },
                                { x: stubX, y: exitY },
                                { x: enterX, y: exitY },
                                { x: enterX, y: b2.top }
                            ];
                        }
                    }
                } else if (sameCol && !isAdjacent) {
                    // Bypass vertikal di kolom yang sama -> koridor terkunci per sisi + dinding keluar/masuk selalu cocok
                    var prefSameSide = (forceExitPort === 'right' || forceExitPort === 'left') ? forceExitPort : 'left';
                    var sameCorridorX = chooseVerticalCorridor(b1, b2, prefSameSide, true);
                    pts = routeSideToSide(b1, b2, sameCorridorX, ignoreIds);
                } else {
                    // Melompati baris ke kolom berbeda
                    var toRight = b2.cx > b1.cx;
                    if (forceExitPort === 'bottom') {
                        var lSideB = toRight ? 'left' : 'right';
                        var ey = b2.cy + claimEntryOffset(b2.id, lSideB);
                        var targetEdgeX = getSideWallX(b2, lSideB, ey);

                        var lVertFree = !segmentHitsAnyShape(b1.cx, b1.bottom + 2, b1.cx, ey, ignoreIds) &&
                            !segmentOverlapsSameAxisLane(b1.cx, b1.bottom + 2, b1.cx, ey);
                        var lHorzFree = !segmentHitsAnyShape(b1.cx, ey, targetEdgeX, ey, ignoreIds) &&
                            !segmentOverlapsSameAxisLane(b1.cx, ey, targetEdgeX, ey);

                        if (lVertFree && lHorzFree) {
                            pts = [
                                { x: b1.cx, y: b1.bottom },
                                { x: b1.cx, y: ey },
                                { x: targetEdgeX, y: ey }
                            ];
                        } else {
                            var dropY = allocateHorizontalY(b1.bottom + 8, b1.cx, b2.cx, 1, ignoreIds);
                            var cxLane = chooseVerticalCorridor(b1, b2, toRight ? 'right' : 'left', false);
                            var botEntrySide = (cxLane >= b2.cx) ? 'right' : 'left';
                            var botEy = (botEntrySide === lSideB) ? ey : (b2.cy + claimEntryOffset(b2.id, botEntrySide));
                            var botEdgeX = getSideWallX(b2, botEntrySide, botEy);
                            pts = [
                                { x: b1.cx, y: b1.bottom },
                                { x: b1.cx, y: dropY },
                                { x: cxLane, y: dropY },
                                { x: cxLane, y: botEy },
                                { x: botEdgeX, y: botEy }
                            ];
                        }
                    } else {
                        var prefCrossSide = (forceExitPort === 'right' || forceExitPort === 'left')
                            ? forceExitPort
                            : (toRight ? 'right' : 'left');
                        var crossCorridorX = chooseVerticalCorridor(b1, b2, prefCrossSide, false);
                        pts = routeSideToSide(b1, b2, crossCorridorX, ignoreIds);
                    }
                }
            } else {
                // Alur balik ke atas (loopback) -> dinding keluar & masuk selalu sesuai koridor vertikal final
                var prefBackSide = (forceExitPort === 'right' || forceExitPort === 'left')
                    ? forceExitPort
                    : (b2.cx < b1.cx - 3 ? 'left' : 'right');
                var backCorridorX = chooseVerticalCorridor(b1, b2, prefBackSide, sameCol);
                pts = routeSideToSide(b1, b2, backCorridorX, ignoreIds);
            }

            if (pts.length < 2) return;

            appendArrowPath(pts);

            var pStart = pts[0];
            if (Math.abs(pStart.y - b1.bottom) < 2 && Math.abs(pStart.x - b1.cx) < 2) markNodeSide(b1.id, 'bottom');
            else if (pStart.x >= b1.cx) markNodeSide(b1.id, 'right');
            else markNodeSide(b1.id, 'left');

            var pEnd = pts[pts.length - 1];
            if (Math.abs(pEnd.y - b2.top) < 2 && Math.abs(pEnd.x - b2.cx) < 6) markNodeSide(b2.id, 'top');
            else if (pEnd.x >= b2.cx) markNodeSide(b2.id, 'right');
            else markNodeSide(b2.id, 'left');

            if (labelText) {
                placeSmartLabel(labelText, pts, preferEndLabel);
            }
        }

        function chooseDecisionPorts(curEl, el1, el2, isAdj1, isAdj2) {
            var p1 = 'bottom';
            var p2 = 'right';
            if (!curEl) return { p1: p1, p2: p2 };

            var bc = getBox(curEl);
            var b1 = el1 ? getBox(el1) : null;
            var b2 = el2 ? getBox(el2) : null;
            var reservedSide = reservedForInlineIn[bc.id] || '';

            function relPos(b) {
                if (!b) return 'none';
                var dx = b.cx - bc.cx;
                var dy = b.cy - bc.cy;
                if (Math.abs(dx) < 3) return dy > 0 ? 'down' : 'up';
                if (dx > 0) return dy > 0 ? 'down-right' : 'up-right';
                return dy > 0 ? 'down-left' : 'up-left';
            }

            var r1 = relPos(b1);
            var r2 = relPos(b2);

            if (r1 === 'down' && r2 === 'up') { p1 = 'bottom'; p2 = 'right'; }
            else if (r1 === 'up' && r2 === 'down') { p1 = 'right'; p2 = 'bottom'; }
            else if (r1 === 'down' && (r2 === 'down-right' || r2 === 'up-right')) { p1 = 'bottom'; p2 = 'right'; }
            else if (r1 === 'down' && (r2 === 'down-left' || r2 === 'up-left')) { p1 = 'bottom'; p2 = 'left'; }
            else if ((r1 === 'down-right' || r1 === 'up-right') && r2 === 'down') { p1 = 'right'; p2 = 'bottom'; }
            else if ((r1 === 'down-left' || r1 === 'up-left') && r2 === 'down') { p1 = 'left'; p2 = 'bottom'; }
            else if ((r1 === 'down-right' || r1 === 'up-right') && (r2 === 'down-left' || r2 === 'up-left')) { p1 = 'right'; p2 = 'left'; }
            else if ((r1 === 'down-left' || r1 === 'up-left') && (r2 === 'down-right' || r2 === 'up-right')) { p1 = 'left'; p2 = 'right'; }
            else if (r1 === 'down' && r2 === 'down') {
                if (isAdj1) { p1 = 'bottom'; p2 = 'left'; }
                else if (isAdj2) { p1 = 'left'; p2 = 'bottom'; }
                else { p1 = 'left'; p2 = 'right'; }
            }
            else if (r1 === 'up' && r2 === 'up') { p1 = 'left'; p2 = 'right'; }
            else if ((r1 === 'down-right' || r1 === 'up-right') && (r2 === 'down-right' || r2 === 'up-right')) {
                p1 = isAdj1 ? 'right' : 'bottom';
                p2 = (p1 === 'right') ? 'bottom' : 'right';
            }
            else if ((r1 === 'down-left' || r1 === 'up-left') && (r2 === 'down-left' || r2 === 'up-left')) {
                p1 = isAdj1 ? 'left' : 'bottom';
                p2 = (p1 === 'left') ? 'bottom' : 'left';
            }
            else {
                if (r1 === 'down-left' || r1 === 'up-left') p1 = 'left';
                else if (r1 === 'down-right' || r1 === 'up-right') p1 = 'right';
                else p1 = 'bottom';

                if (r2 === 'down-right' || r2 === 'up-right' || r2 === 'up') p2 = (p1 !== 'right') ? 'right' : 'left';
                else if (r2 === 'down-left' || r2 === 'up-left') p2 = (p1 !== 'left') ? 'left' : 'right';
                else p2 = (p1 !== 'bottom') ? 'bottom' : 'right';
            }

            if (reservedSide) {
                var altPorts = ['bottom', 'left', 'right'].filter(function (pt) { return pt !== reservedSide; });
                if (p1 === reservedSide && p2 !== reservedSide) {
                    p1 = (altPorts[0] !== p2) ? altPorts[0] : altPorts[1];
                } else if (p2 === reservedSide && p1 !== reservedSide) {
                    p2 = (altPorts[0] !== p1) ? altPorts[0] : altPorts[1];
                }
            }

            if (p1 === p2) {
                p2 = (p1 === 'bottom') ? 'right' : 'bottom';
            }
            return { p1: p1, p2: p2 };
        }

        function chooseMixedDecisionPorts(curEl, elSame) {
            var bc = getBox(curEl);
            var bs = getBox(elSame);
            var spaceRight = pelZoneRight - bc.right;
            var spaceLeft = bc.left - pelZoneLeft;

            var dx = bs.cx - bc.cx;
            var dy = bs.cy - bc.cy;

            if (Math.abs(dx) < 3 && dy > 0) {
                return {
                    pSame: 'bottom',
                    pInline: (spaceRight >= INLINE_MIN_NEED || spaceRight >= spaceLeft) ? 'right' : 'left'
                };
            }
            if (Math.abs(dx) < 3 && dy <= 0) {
                if (spaceLeft >= INLINE_MIN_NEED) return { pSame: 'right', pInline: 'left' };
                return { pSame: 'left', pInline: 'right' };
            }
            if (dx > 0) {
                if (spaceLeft >= INLINE_MIN_NEED) return { pSame: 'right', pInline: 'left' };
                return { pSame: 'bottom', pInline: 'right' };
            }
            if (spaceRight >= INLINE_MIN_NEED) return { pSame: 'left', pInline: 'right' };
            return { pSame: 'bottom', pInline: 'left' };
        }

        function findInlineLinkFor(fromIdx, branchNum) {
            var list = plan.inlineByFrom[fromIdx] || [];
            for (var x = 0; x < list.length; x++) {
                if (list[x].branch === branchNum) return list[x];
            }
            return null;
        }

        // 1. Panah dari Off-Page Connector MASUK (primer) -> langkah pertama halaman ini
        if (pageIdx > 0 && endIdx > startIdx) {
            var inEl = document.getElementById('offpage-in-' + pageIdx);
            var firstStepEl = document.getElementById('shape-' + startIdx);
            if (inEl && firstStepEl) {
                connectElements(inEl, firstStepEl, { isAdjacent: true, exitPort: 'bottom' });
            }
        }

        // 2. Panah antar langkah & Off-Page Connector KELUAR pada halaman ini
        for (var i = startIdx; i < endIdx; i++) {
            var s = stepsList[i];
            var curEl = document.getElementById('shape-' + i);
            if (!curEl || s.jenis === 'end') continue;

            if (s.jenis === 'decision') {
                var t1 = (s.target1 !== undefined && String(s.target1).trim() !== '' && !isNaN(s.target1))
                    ? parseInt(s.target1, 10) - 1
                    : (i + 1);
                var lbl1 = (s.q1 && s.q1.trim()) ? s.q1.trim() : 'Ya';

                var t2 = (s.target2 !== undefined && String(s.target2).trim() !== '' && !isNaN(s.target2))
                    ? parseInt(s.target2, 10) - 1
                    : Math.max(0, i - 1);
                var lbl2 = (s.q2 && s.q2.trim()) ? s.q2.trim() : 'Tidak';

                var primaryOut = plan.primaryByBreak[pageIdx] || null;
                var el1 = null;
                if (t1 >= startIdx && t1 < endIdx && t1 !== i) {
                    el1 = document.getElementById('shape-' + t1);
                } else if (primaryOut && primaryOut.fromIdx === i && primaryOut.branch === 1) {
                    el1 = document.getElementById('offpage-out-' + pageIdx);
                }
                var inLink1 = el1 ? null : findInlineLinkFor(i, 1);

                var el2 = null;
                if (t2 >= startIdx && t2 < endIdx && t2 !== i && t2 !== t1) {
                    el2 = document.getElementById('shape-' + t2);
                } else if (primaryOut && primaryOut.fromIdx === i && primaryOut.branch === 2) {
                    el2 = document.getElementById('offpage-out-' + pageIdx);
                }
                var inLink2 = el2 ? null : findInlineLinkFor(i, 2);

                var isAdj1 = (t1 === i + 1) || (el1 && el1.id === 'offpage-out-' + pageIdx);
                var isAdj2 = (t2 === i + 1) || (el2 && el2.id === 'offpage-out-' + pageIdx);

                if (el1 && el2) {
                    var ports = chooseDecisionPorts(curEl, el1, el2, isAdj1, isAdj2);
                    connectElements(curEl, el1, {
                        isAdjacent: isAdj1,
                        label: lbl1,
                        exitPort: ports.p1,
                        preferEndLabel: false
                    });
                    connectElements(curEl, el2, {
                        isAdjacent: isAdj2,
                        label: lbl2,
                        exitPort: ports.p2,
                        preferEndLabel: true
                    });
                } else if (el1 && inLink2) {
                    var mix1 = chooseMixedDecisionPorts(curEl, el1);
                    connectElements(curEl, el1, {
                        isAdjacent: isAdj1,
                        label: lbl1,
                        exitPort: mix1.pSame,
                        preferEndLabel: false
                    });
                    drawInlineOutgoing(curEl, inLink2, mix1.pInline);
                } else if (inLink1 && el2) {
                    var mix2 = chooseMixedDecisionPorts(curEl, el2);
                    connectElements(curEl, el2, {
                        isAdjacent: isAdj2,
                        label: lbl2,
                        exitPort: mix2.pSame,
                        preferEndLabel: false
                    });
                    drawInlineOutgoing(curEl, inLink1, mix2.pInline);
                } else if (inLink1 && inLink2) {
                    var bcBoth = getBox(curEl);
                    var canR = (pelZoneRight - bcBoth.right) >= INLINE_MIN_NEED;
                    var canL = (bcBoth.left - pelZoneLeft) >= INLINE_MIN_NEED;
                    if (canR && canL) {
                        drawInlineOutgoing(curEl, inLink1, 'right');
                        drawInlineOutgoing(curEl, inLink2, 'left');
                    } else if (canR) {
                        drawInlineOutgoing(curEl, inLink1, 'right');
                        drawInlineOutgoing(curEl, inLink2, 'right');
                    } else {
                        drawInlineOutgoing(curEl, inLink1, 'left');
                        drawInlineOutgoing(curEl, inLink2, 'left');
                    }
                } else if (el1) {
                    connectElements(curEl, el1, { isAdjacent: isAdj1, label: lbl1, preferEndLabel: false });
                } else if (el2) {
                    connectElements(curEl, el2, { isAdjacent: isAdj2, label: lbl2, preferEndLabel: false });
                } else if (inLink1) {
                    drawInlineOutgoing(curEl, inLink1, 'right');
                } else if (inLink2) {
                    drawInlineOutgoing(curEl, inLink2, 'right');
                }
            } else {
                var nextIdx = i + 1;
                if (s.jenis === 'process' && s.nextTarget !== undefined && String(s.nextTarget).trim() !== '' && !isNaN(s.nextTarget)) {
                    nextIdx = parseInt(s.nextTarget, 10) - 1;
                }

                var primaryStepOut = plan.primaryByBreak[pageIdx] || null;
                if (nextIdx >= startIdx && nextIdx < endIdx && nextIdx !== i) {
                    var targetNodeEl = document.getElementById('shape-' + nextIdx);
                    var chosenExit = '';
                    var reservedOnCur = reservedForInlineIn[curEl.id] || '';

                    if (reservedOnCur && targetNodeEl) {
                        var bCur = getBox(curEl);
                        var bTar = getBox(targetNodeEl);
                        var targetBelow = bTar.cy > bCur.cy + 2;
                        var defaultSide = (Math.abs(bTar.cx - bCur.cx) < 2.5)
                            ? (targetBelow ? 'bottom' : 'right')
                            : (bTar.cx > bCur.cx ? 'right' : 'left');

                        if (defaultSide === reservedOnCur) {
                            if (targetBelow) {
                                chosenExit = 'bottom';
                            } else {
                                chosenExit = (reservedOnCur === 'right') ? 'left' : 'right';
                            }
                        }
                    }

                    connectElements(curEl, targetNodeEl, {
                        isAdjacent: (nextIdx === i + 1),
                        exitPort: chosenExit
                    });
                } else if (primaryStepOut && primaryStepOut.fromIdx === i && primaryStepOut.branch === 0) {
                    var outEl = document.getElementById('offpage-out-' + pageIdx);
                    if (outEl) {
                        connectElements(curEl, outEl, { isAdjacent: true, exitPort: 'bottom' });
                    }
                } else {
                    var procInline = findInlineLinkFor(i, 0);
                    if (procInline) {
                        var prefOutSide = (reservedForInlineIn[curEl.id] === 'right') ? 'left' : 'right';
                        drawInlineOutgoing(curEl, procInline, prefOutSide);
                    }
                }
            }
        }

        // 3. Off-Page Connector INLINE MASUK dari halaman lain menuju langkah pada halaman ini
        for (var il = 0; il < plan.inlineLinks.length; il++) {
            var incLink = plan.inlineLinks[il];
            if (incLink.toPage === pageIdx) {
                var targetEl = document.getElementById('shape-' + incLink.toIdx);
                if (targetEl) {
                    drawInlineIncoming(targetEl, incLink);
                }
            }
        }

        tableWrap.appendChild(svg);
    }

    if (!skipRezoom) {
        if (stage) stage.classList.remove('zoom-suspended');
        applyPreviewZoom();
    }
}
