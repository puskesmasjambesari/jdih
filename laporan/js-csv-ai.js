// ==========================================================================
// Laporan Kegiatan Akreditasi Puskesmas Builder Pro v3.0 by Anwar Hidayat
// Modul 5/5: Simpan & Upload CSV v3.0 (Kompatibel v1/v2 + Bridge KAP/KAK),
//            & AI Assistant v3.0 (Skema JSON Ringkas 3-5 KB, Live Smart Tool
//            Update, Kontinuitas Tabel Utama -> RTL/TL -> Monitoring TL)
// ==========================================================================

// ==========================================================================
// BAGIAN A: SIMPAN & UPLOAD CSV TERSTRUKTUR v3.0
// ==========================================================================

function csvEscape(val) {
    var s = String(val === undefined || val === null ? '' : val);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

function csvRow(cols) {
    return cols.map(csvEscape).join(',');
}

function sanitizeFilename(name) {
    return String(name || 'Laporan')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
}

function saveToCSV() {
    var lap = getActiveLap();
    var pMeta = PERIOD_META[lap.periodType] || PERIOD_META.bulanan;
    var lines = [];
    lines.push(csvRow(['TIPE', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7']));

    var metaPairs = [
        ['app', 'Laporan_Kegiatan_BuilderPro_v3.0'],
        ['paperSize', currentPaperSize],
        ['fontFamily', currentFontFamily],
        ['fontSize', String(currentFontSize)],
        ['lineSpacing', currentLineSpacing],
        ['previewZoom', currentPreviewZoom],
        ['cfgPemda', document.getElementById('cfgPemda').value],
        ['cfgDinas', document.getElementById('cfgDinas').value],
        ['cfgPuskesmas', document.getElementById('cfgPuskesmas').value],
        ['cfgAlamat1', document.getElementById('cfgAlamat1').value],
        ['cfgAlamat2', document.getElementById('cfgAlamat2').value],
        ['cfgKota', document.getElementById('cfgKota').value],
        ['cfgKaPuskesmas', document.getElementById('cfgKaPuskesmas').value],
        ['cfgNipKa', document.getElementById('cfgNipKa').value]
    ];
    for (var m = 0; m < metaPairs.length; m++) {
        lines.push(csvRow(['META', metaPairs[m][0], metaPairs[m][1]]));
    }

    var lapMeta = [
        ['catalogId', lap.catalogId || ''],
        ['periodType', lap.periodType || 'bulanan'],
        ['periodSub', lap.periodSub || ''],
        ['tahunLaporan', lap.tahunLaporan || getDefaultYear()],
        ['periodeLabel', lap.periodeLabel || ''],
        ['isManualPeriode', lap.isManualPeriode ? '1' : '0'],
        ['tanggal', lap.tanggal || getTodayISO()],
        ['judul', lap.judul || ''],
        ['subjudul', lap.subjudul || ''],
        ['nomorLengkap', lap.nomorLengkap || ''],
        ['kodeEP', lap.kodeEP || ''],
        ['kodeRDOWS', lap.kodeRDOWS || ''],
        ['regulasiInti', lap.regulasiInti || ''],
        ['penyusun', lap.penyusun || ''],
        ['lokasi', lap.lokasi || ''],
        ['jabatanPenyusun', lap.jabatanPenyusun || ''],
        ['namaPenyusun', lap.namaPenyusun || ''],
        ['nipPenyusun', lap.nipPenyusun || ''],
        ['showCover', lap.showCover ? '1' : '0'],
        ['showKop', lap.showKop ? '1' : '0'],
        ['sectionNewPage', lap.sectionNewPage ? '1' : '0'],
        ['showTtd', lap.showTtd ? '1' : '0'],
        ['showFooter', lap.showFooter ? '1' : '0'],
        ['activeToolId', lap.activeToolId || activeSmartToolId],
        ['mainTableOrient', normalizeOrientation(lap.mainTableOrient)],
        ['mainTableTitle', lap.mainTableTitle || ''],
        ['narasiAnalisis', lap.narasiAnalisis || ''],
        ['catatanPelaksanaan', lap.catatanPelaksanaan || ''],
        ['useRtl', lap.useRtl ? '1' : '0'],
        ['rtlOrient', normalizeOrientation(lap.rtlOrient)],
        ['rtlJudul', lap.rtlJudul || ''],
        ['useMonev', lap.useMonev ? '1' : '0'],
        ['monevOrient', normalizeOrientation(lap.monevOrient)],
        ['monevJudul', lap.monevJudul || ''],
        ['useFoto', lap.useFoto ? '1' : '0'],
        ['fotoOrient', normalizeOrientation(lap.fotoOrient)],
        ['fotoCols', lap.fotoCols || '2'],
        ['fotoJudul', lap.fotoJudul || '']
    ];
    for (var lm = 0; lm < lapMeta.length; lm++) {
        lines.push(csvRow(['LAP_META', lapMeta[lm][0], lapMeta[lm][1]]));
    }

    // Simpan utuh data Live Smart Tool aktif & sub-tab aktif dalam JSON terstruktur
    var tId = lap.activeToolId || activeSmartToolId;
    var tData = (typeof getToolData === 'function') ? getToolData(tId) : {};
    var tSub = (typeof smartToolSubTabStore !== 'undefined' && smartToolSubTabStore[tId]) ? smartToolSubTabStore[tId] : '';
    lines.push(csvRow(['LAP_SMART_DATA', tId, tSub, JSON.stringify(tData)]));

    // Baris RTL & TL
    var rtlRows = lap.rtlRows || [];
    for (var i = 0; i < rtlRows.length; i++) {
        var r = rtlRows[i];
        lines.push(csvRow(['LAP_RTL_ROW', r.masalah || '', r.akarMasalah || '', r.rtl || '', r.realisasiTL || '', r.pj || '', r.targetWaktu || '']));
    }

    // Baris Monitoring terhadap TL
    var monevRows = lap.monevRows || [];
    for (var j = 0; j < monevRows.length; j++) {
        var mr = monevRows[j];
        lines.push(csvRow(['LAP_MONEV_ROW', mr.tanggalMonev || '', mr.tindakLanjutDimonitor || '', mr.indikatorBukti || '', mr.hasilPascaTL || '', mr.status || '', mr.kesimpulanRekomendasi || '']));
    }

    // Lampiran Foto
    var fotoItems = lap.fotoItems || [];
    for (var fi = 0; fi < fotoItems.length; fi++) {
        var fit = fotoItems[fi];
        lines.push(csvRow(['LAP_FOTO_ITEM', fit.caption || '', fit.tanggal || '', fit.lokasi || '', fit.dataUrl || '']));
    }

    var filenameBase = pMeta.shortKind + ' - ' + (lap.judul || getTodayISO()) + ' (' + (lap.periodeLabel || lap.tanggal) + ')';
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = sanitizeFilename(filenameBase) + '.csv';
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
            var rows = parseRFC4180CSV(e.target.result);
            if (!rows || rows.length < 2) {
                alert('Berkas CSV kosong atau format tidak dikenali.');
                return;
            }

            // Deteksi otomatis berkas ekspor KAP & KAK Builder Pro
            var isKapKakCsv = rows.some(function (r) {
                var t = (r[0] || '').trim().toUpperCase();
                return t === 'KA_META' || t === 'KA_SEC';
            });
            if (isKapKakCsv) {
                if (confirm('Berkas ini adalah ekspor KAP & KAK Builder Pro. Impor otomatis judul & indikator target ke Laporan aktif?')) {
                    applyParsedKAKCsvRows(rows);
                }
                return;
            }

            var meta = {}, lapMeta = {}, smartDataRow = null;
            var rtlRows = [], monevRows = [], fotoItems = [];
            var valid = false;

            for (var r = 0; r < rows.length; r++) {
                var c = rows[r];
                var tipe = (c[0] || '').trim().toUpperCase();

                if (tipe === 'META' && c[1]) { meta[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'LAP_META' && c[1]) { lapMeta[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'LAP_SMART_DATA' && c[1]) {
                    smartDataRow = { toolId: c[1], subTab: c[2] || '', json: c[3] || '' };
                    valid = true;
                }
                else if (tipe === 'LAP_RTL_ROW') {
                    rtlRows.push({
                        masalah: c[1] || '',
                        akarMasalah: c[2] || '',
                        rtl: c[3] || '',
                        realisasiTL: c[4] || '',
                        pj: c[5] || '',
                        targetWaktu: c[6] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'LAP_MONEV_ROW') {
                    monevRows.push({
                        tanggalMonev: c[1] || getTodayISO(),
                        tindakLanjutDimonitor: c[2] || '',
                        indikatorBukti: c[3] || '',
                        hasilPascaTL: c[4] || '',
                        status: c[5] || 'Dalam Pemantauan',
                        kesimpulanRekomendasi: c[6] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'LAP_FOTO_ITEM') {
                    fotoItems.push({ caption: c[1] || '', tanggal: c[2] || '', lokasi: c[3] || '', dataUrl: c[4] || '' });
                    valid = true;
                }
            }

            if (!valid) {
                alert('Berkas CSV bukan format ekspor Laporan Kegiatan Builder Pro.');
                return;
            }

            // Pulihkan Identitas & Preferensi Tampilan
            var idFields = ['cfgPemda', 'cfgDinas', 'cfgPuskesmas', 'cfgAlamat1', 'cfgAlamat2', 'cfgKota', 'cfgKaPuskesmas', 'cfgNipKa'];
            for (var idf = 0; idf < idFields.length; idf++) {
                if (meta[idFields[idf]] !== undefined) {
                    var elId = document.getElementById(idFields[idf]);
                    if (elId) elId.value = meta[idFields[idf]];
                }
            }

            if (meta.paperSize && PAPER_SIZES[meta.paperSize]) {
                currentPaperSize = meta.paperSize;
                applyPaperSizeStyles(currentPaperSize);
                var pBtns = document.querySelectorAll('.paper-btn');
                for (var pb = 0; pb < pBtns.length; pb++) pBtns[pb].classList.toggle('active', pBtns[pb].getAttribute('data-size') === currentPaperSize);
            }
            if (meta.fontFamily && FONT_FAMILIES[meta.fontFamily]) currentFontFamily = meta.fontFamily;
            if (meta.fontSize) currentFontSize = parseInt(meta.fontSize, 10) || 11;
            applyFontStyles();
            if (meta.lineSpacing && LINE_SPACINGS[meta.lineSpacing]) currentLineSpacing = meta.lineSpacing;
            applyLineSpacingStyles(currentLineSpacing);
            if (meta.previewZoom && ZOOM_MODES[meta.previewZoom]) { currentPreviewZoom = meta.previewZoom; syncZoomButtonsUI(); }

            var lap = getActiveLap();
            lap.catalogId = lapMeta.catalogId || lap.catalogId;
            lap.periodType = (lapMeta.periodType && PERIOD_META[lapMeta.periodType]) ? lapMeta.periodType : 'bulanan';
            lap.periodSub = lapMeta.periodSub || getCurrentMonthName();
            lap.tahunLaporan = lapMeta.tahunLaporan || lapMeta.tahunAnggaran || getDefaultYear();
            lap.periodeLabel = lapMeta.periodeLabel || lapMeta.periodePelaksanaan || PERIOD_META[lap.periodType].buildLabel(lap.periodSub, lap.tahunLaporan, lapMeta.tanggal);
            lap.isManualPeriode = (lapMeta.isManualPeriode === '1');
            lap.tanggal = lapMeta.tanggal || getTodayISO();

            lap.judul = lapMeta.judul || '';
            lap.subjudul = lapMeta.subjudul || '';
            lap.nomorLengkap = lapMeta.nomorLengkap || '';
            lap.kodeEP = lapMeta.kodeEP || '';
            lap.kodeRDOWS = lapMeta.kodeRDOWS || 'D, W';
            lap.regulasiInti = lapMeta.regulasiInti || '';
            lap.penyusun = lapMeta.penyusun || '';
            lap.lokasi = lapMeta.lokasi || '';
            lap.jabatanPenyusun = lapMeta.jabatanPenyusun || '';
            lap.namaPenyusun = lapMeta.namaPenyusun || '';
            lap.nipPenyusun = lapMeta.nipPenyusun || '';

            lap.showCover = (lapMeta.showCover !== '0');
            lap.showKop = (lapMeta.showKop !== '0');
            lap.sectionNewPage = (lapMeta.sectionNewPage !== '0');
            lap.showTtd = (lapMeta.showTtd !== '0' && lapMeta.showTtdAkhir !== '0');
            lap.showFooter = (lapMeta.showFooter !== '0');

            if (lapMeta.activeToolId && SMART_TOOLS_DEF[lapMeta.activeToolId]) lap.activeToolId = lapMeta.activeToolId;
            lap.mainTableOrient = normalizeOrientation(lapMeta.mainTableOrient || 'landscape');
            lap.mainTableTitle = lapMeta.mainTableTitle || lap.mainTableTitle;
            lap.narasiAnalisis = lapMeta.narasiAnalisis || '';
            lap.catatanPelaksanaan = lapMeta.catatanPelaksanaan || '';

            lap.useRtl = (lapMeta.useRtl !== '0');
            lap.rtlOrient = normalizeOrientation(lapMeta.rtlOrient || 'landscape');
            lap.rtlJudul = lapMeta.rtlJudul || 'ANALISIS MASALAH, RENCANA TINDAK LANJUT (RTL) DAN TINDAK LANJUT (TL)';
            lap.rtlRows = rtlRows;

            lap.useMonev = (lapMeta.useMonev !== '0' && (monevRows.length > 0 || lapMeta.useMonev === '1'));
            lap.monevOrient = normalizeOrientation(lapMeta.monevOrient || 'landscape');
            lap.monevJudul = lapMeta.monevJudul || 'HASIL MONITORING DAN EVALUASI TERHADAP TINDAK LANJUT (TL)';
            lap.monevRows = monevRows;

            lap.useFoto = (lapMeta.useFoto !== '0');
            lap.fotoOrient = normalizeOrientation(lapMeta.fotoOrient || 'portrait');
            lap.fotoCols = (lapMeta.fotoCols === '1') ? '1' : '2';
            lap.fotoJudul = lapMeta.fotoJudul || 'LAMPIRAN DOKUMENTASI FOTO KEGIATAN';
            lap.fotoItems = fotoItems;

            if (smartDataRow && smartDataRow.toolId && SMART_TOOLS_DEF[smartDataRow.toolId]) {
                try {
                    var parsedTool = JSON.parse(smartDataRow.json);
                    if (parsedTool && typeof parsedTool === 'object') {
                        smartToolStateStore[smartDataRow.toolId] = parsedTool;
                    }
                    if (smartDataRow.subTab) smartToolSubTabStore[smartDataRow.toolId] = smartDataRow.subTab;
                    lap.activeToolId = smartDataRow.toolId;
                } catch (eTool) {}
            }

            selectSmartTool(lap.activeToolId, true);
            syncSmartToolsForActiveCatalog();
            saveDraftToLocalStorage();
            loadLapFormFromState();
            updatePreview('kop-cover');
        } catch (err) {
            alert('Gagal membaca berkas CSV: ' + err.message);
        }
    };
    reader.readAsText(file, 'UTF-8');
    event.target.value = '';
}

// ==========================================================================
// BAGIAN B: BRIDGE IMPOR OTOMATIS DARI CSV KAP & KAK BUILDER PRO
// ==========================================================================

function importFromKAKCSV(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
        try { applyParsedKAKCsvRows(parseRFC4180CSV(e.target.result)); }
        catch (err) { alert('Gagal mengimpor CSV KAP/KAK: ' + err.message); }
    };
    reader.readAsText(file, 'UTF-8');
    event.target.value = '';
}

function applyParsedKAKCsvRows(rows) {
    var meta = {}, kaMeta = {}, rk = {}, indikatorRows = [], isValidKa = false;

    for (var i = 0; i < rows.length; i++) {
        var c = rows[i];
        var tipe = (c[0] || '').trim().toUpperCase();
        if (tipe === 'META' && c[1]) meta[c[1]] = c[2] || '';
        else if (tipe === 'KA_META' && c[1]) { kaMeta[c[1]] = c[2] || ''; isValidKa = true; }
        else if (tipe === 'KA_RINGKASAN' && c[1]) { rk[c[1]] = c[2] || ''; isValidKa = true; }
        else if (tipe === 'KA_LAMP_TBL_ROW') {
            var indName = (c[5] || '').trim(), rawTarget = (c[6] || '').trim();
            if (indName) {
                var numMatch = rawTarget.replace(',', '.').match(/(\d+(?:\.\d+)?)/);
                var isLte = rawTarget.indexOf('<=') >= 0 || rawTarget.indexOf('<') >= 0;
                var isPct = rawTarget.indexOf('%') >= 0;
                indikatorRows.push({
                    nama: indName,
                    num: 0,
                    den: isPct ? 100 : (numMatch ? parseFloat(numMatch[1]) : 100),
                    target: numMatch ? parseFloat(numMatch[1]) : 100,
                    mode: isLte ? (isPct ? 'lte' : 'lte_raw') : 'gte',
                    ket: 'Target ' + (meta.docMode === 'kap' ? 'KAP' : 'KAK') + ': ' + rawTarget
                });
            }
        }
    }

    if (!isValidKa) { alert('Berkas ini bukan ekspor CSV dari aplikasi KAP & KAK Builder Pro.'); return; }

    var lap = getActiveLap();
    var srcKind = (meta.docMode === 'kap') ? 'KAP' : 'KAK';
    lap.judul = (kaMeta.judul || '').replace(/^KERANGKA ACUAN (PROGRAM|KEGIATAN)\s*/i, '').trim().toUpperCase() || lap.judul;
    lap.subjudul = (kaMeta.subjudul ? (kaMeta.subjudul + ' • ') : '') + 'Realisasi Turunan ' + srcKind;
    lap.tahunLaporan = kaMeta.tahunAnggaran || getDefaultYear();
    lap.penyusun = kaMeta.penyusun || kaMeta.klaster || lap.penyusun;
    lap.jabatanPenyusun = kaMeta.jabatanPenyusun || lap.jabatanPenyusun;
    if (kaMeta.namaPenyusun) lap.namaPenyusun = kaMeta.namaPenyusun;
    if (kaMeta.nipPenyusun) lap.nipPenyusun = kaMeta.nipPenyusun;
    if (rk.where) lap.lokasi = rk.where;

    var noKa = kaMeta.nomorLengkap || '';
    lap.catatanPelaksanaan = 'Acuan pelaksanaan: ' + srcKind + (noKa ? (' No. ' + noKa) : '') +
        (rk.when ? ('. Jadwal rencana: ' + rk.when) : '') +
        (rk.who ? ('. Pelaksana/LP-LS: ' + rk.who) : '') + '.';

    if (meta.docMode === 'kak') setPeriodType('insidentil', true);

    if (indikatorRows.length > 0) {
        lap.activeToolId = 'T20_UKM_ESENSIAL_PENG';
        smartToolStateStore['T20_UKM_ESENSIAL_PENG'] = { rows: indikatorRows };
        lap.mainTableTitle = 'Tabel 1. Realisasi Indikator Keberhasilan Turunan ' + srcKind;
        selectSmartTool('T20_UKM_ESENSIAL_PENG', true);
    }

    saveDraftToLocalStorage();
    loadLapFormFromState();
    updatePreview('modul-utama');
    alert('Berhasil mengimpor ' + srcKind + ' (' + indikatorRows.length + ' indikator target dimuat ke Tabel Utama). Silakan isi angka realisasi aktual atau gunakan AI Assistant.');
}

// ==========================================================================
// BAGIAN C: AI ASSISTANT v3.0 (RINGKAS 3-5 KB, CEPAT, ANTI-TRUNCATION)
// ==========================================================================

var aiActionMode = 'revise';
var aiReferenceFiles = [];
var aiUndoSnapshot = null;
var aiIsBusy = false;
var aiActiveCatalogObj = null;

function initAiAssistantUI() {
    var dropzone = document.getElementById('aiDropzone');
    if (dropzone) {
        dropzone.addEventListener('dragover', function (e) { e.preventDefault(); dropzone.classList.add('is-dragover'); });
        dropzone.addEventListener('dragleave', function () { dropzone.classList.remove('is-dragover'); });
        dropzone.addEventListener('drop', function (e) {
            e.preventDefault();
            dropzone.classList.remove('is-dragover');
            if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) addAiReferenceFiles(e.dataTransfer.files);
        });
    }

    var backdrop = document.getElementById('aiAssistantModal');
    if (backdrop) {
        backdrop.addEventListener('click', function (e) { if (e.target === backdrop && !aiIsBusy) closeAiModal(); });
    }

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !aiIsBusy) {
            var modal = document.getElementById('aiAssistantModal');
            if (modal && modal.style.display !== 'none') closeAiModal();
        }
    });
}

function renderAiCatalogContextBox() {
    var box = document.getElementById('aiCatalogContextBox');
    if (!box) return;
    var lap = getActiveLap();
    var cat = aiActiveCatalogObj || findCatalogById(lap.catalogId) || null;
    var exp = (typeof getActiveSmartToolExportData === 'function') ? getActiveSmartToolExportData() : null;
    var gaps = (typeof extractGapsFromActiveSmartTool === 'function') ? extractGapsFromActiveSmartTool() : [];

    var lines = [];
    if (cat) {
        lines.push('<strong><i class="fa-solid fa-book-medical"></i> Standar 12 CSV Aktif:</strong> ' + escapeHtml(cat.bab + ' — ' + cat.ep_kode) + ' (' + escapeHtml(cat.kode_rdows) + ')');
        lines.push('<span style="font-size:0.68rem;"><strong>Regulasi:</strong> ' + escapeHtml(cat.regulasi_inti || cat.regulasi_lengkap) + '</span>');
    } else {
        lines.push('<strong><i class="fa-solid fa-book-medical"></i> Laporan Aktif:</strong> ' + escapeHtml(lap.judul));
    }
    if (exp) {
        lines.push('<span style="font-size:0.69rem; color:#0f766e;"><strong>Tabel Utama (' + escapeHtml(exp.toolId) + '):</strong> ' + escapeHtml(exp.summary) + '</span>');
    }
    if (gaps.length > 0) {
        lines.push('<span style="font-size:0.68rem; color:#b45309;"><strong>Deteksi Otomatis:</strong> ' + gaps.length + ' temuan/gap siap diturunkan ke RTL/TL &amp; Monitoring TL oleh AI.</span>');
    }
    box.innerHTML = lines.join('<br>');
}

function openAiModal(explicitCatalogItem) {
    var modal = document.getElementById('aiAssistantModal');
    if (!modal) return;
    var lap = getActiveLap();
    var pMeta = PERIOD_META[lap.periodType] || PERIOD_META.bulanan;
    aiActiveCatalogObj = explicitCatalogItem || findCatalogById(lap.catalogId) || null;

    var subEl = document.getElementById('aiActiveModeSubtitle');
    if (subEl) {
        subEl.textContent = 'Gemini 3.5 Flash Lite -> Groq GPT-OSS -> Cloudflare AI • Periode: ' + pMeta.label + ' (' + (lap.periodeLabel || '-') + ')';
    }

    renderAiCatalogContextBox();
    setAiActionMode(aiActionMode);
    renderAiFileList();
    updateAiUndoButton();

    modal.style.display = 'flex';
    setTimeout(function () {
        var ta = document.getElementById('aiPromptInput');
        if (ta) ta.focus();
    }, 60);
}

function closeAiModal() {
    if (aiIsBusy) return;
    var modal = document.getElementById('aiAssistantModal');
    if (modal) modal.style.display = 'none';
}

function setAiActionMode(mode) {
    aiActionMode = (mode === 'generate') ? 'generate' : 'revise';
    var tabGen = document.getElementById('tabAiGenerate');
    var tabRev = document.getElementById('tabAiRevise');
    var lblPrompt = document.getElementById('lblAiPrompt');

    if (tabGen) tabGen.classList.toggle('active', aiActionMode === 'generate');
    if (tabRev) tabRev.classList.toggle('active', aiActionMode === 'revise');
    if (lblPrompt) {
        lblPrompt.textContent = (aiActionMode === 'generate')
            ? 'Data Lapangan / File Acuan untuk Menyusun Laporan Baru'
            : 'Arahan Analisis, Penyusunan RTL/TL & Monitoring TL dari Tabel Utama Aktif';
    }
    renderAiQuickPrompts();
}

function renderAiQuickPrompts() {
    var wrap = document.getElementById('aiQuickPrompts');
    var lblCount = document.getElementById('aiQuickCountLabel');
    if (!wrap) return;

    var lap = getActiveLap();
    var cat = aiActiveCatalogObj || findCatalogById(lap.catalogId);
    var chips = [];

    if (aiActionMode === 'generate') {
        if (lblCount) lblCount.textContent = 'Pilihan Cepat — Buat / Isi Laporan Baru:';
        chips = [
            {
                label: '1. Isi Penuh Sesuai Standar EP & Smart Tool Aktif',
                text: 'Susun data realistis pada Tabel Utama (' + lap.activeToolId + '), tulis Ringkasan Analisis tajam, Catatan LP/LS, turunkan RTL & Realisasi TL yang operasional, serta buat Hasil Monitoring terhadap TL sesuai ' + (cat ? (cat.bab + ' ' + cat.ep_kode) : lap.kodeEP) + ' untuk periode ' + lap.periodeLabel + '.'
            },
            {
                label: '2. Ekstrak File Excel/PDF/Foto ke Tabel Utama + RTL',
                text: 'Ekstrak angka riil dari file acuan yang saya unggah ke dalam baris Tabel Utama (' + lap.activeToolId + '), hitung analisisnya, lalu susun RTL/TL dan Monitoring TL yang 100% sesuai angka di file.'
            },
            {
                label: '3. Susun Laporan CKG (Pengganti PIS-PK) 5 Siklus Hidup',
                text: 'Susun laporan Program Cek Kesehatan Gratis (CKG — pengganti resmi PIS-PK pada Standar 2.5) mencakup 5 siklus hidup di wilayah kerja, analisis faktor risiko dominan, RTL percepatan cakupan dewasa, & hasil monitoring tindak lanjutnya.'
            },
            {
                label: '4. Susun Laporan Mutu (INM/IMPP/IMPEL & PDSA)',
                text: 'Susun laporan pengukuran dan validasi indikator mutu (INM, IMPP, IMPEL), analisis indikator yang belum target, lengkapi RTL/TL siklus PDSA, dan uraikan hasil monitoring efektivitas pasca-PDSA.'
            },
            {
                label: '5. Susun Laporan MFK/K3/PPI (HVA/HRA/ICRA)',
                text: 'Susun laporan kajian risiko MFK/K3/PPI berdasarkan instrumen aktif, tetapkan prioritas risiko tertinggi pada RTL/TL mitigasi, serta buat hasil monitoring evaluasi efektivitas pengendalian risikonya.'
            },
            {
                label: '6. Ubah Catatan Lapangan Singkat Jadi Laporan Siap Cetak',
                text: 'Olah catatan singkat lapangan yang saya ketik menjadi Tabel Utama terstruktur, Ringkasan Analisis baku, RTL/TL konkret, dan Monitoring TL siap cetak untuk akreditasi.'
            }
        ];
    } else {
        if (lblCount) lblCount.textContent = 'Pilihan Cepat — Analisis & Lengkapi Laporan Aktif:';
        chips = [
            {
                label: '1. Baca Tabel Utama -> Turunkan RTL, TL & Monitoring TL Nyambung',
                text: 'Baca seluruh angka dan hasil pada Tabel Utama saat ini. Tulis ulang Ringkasan Analisis agar tajam & faktual, lalu pastikan setiap indikator belum target / risiko tinggi / skor terendah otomatis memiliki akar masalah 5 Whys, RTL, Realisasi TL konkret, dan baris Hasil Monitoring terhadap TL yang 100% berkesinambungan.'
            },
            {
                label: '2. Pertajam Akar Masalah (5 Whys) & Solusi RTL/TL Konkret',
                text: 'Perbaiki seluruh baris RTL & TL yang masih terlalu normatif/umum menjadi analisis akar masalah 5 Whys yang spesifik, tindakan perbaikan operasional yang bisa langsung dikerjakan unit, jelas PJ & target waktunya.'
            },
            {
                label: '3. Lengkapi Hasil Monitoring & Evaluasi Efektivitas TL',
                text: 'Berdasarkan seluruh baris RTL & Realisasi TL yang ada, susun tabel Hasil Monitoring terhadap TL yang memuat indikator/bukti verifikasi jelas, hasil capaian pasca-TL yang terukur, status, dan kesimpulan apakah perlu standardisasi SOP/revisi RPK.'
            },
            {
                label: '4. Audit Celah Bukti Kode D & Hindari Jebakan Surveior',
                text: 'Audit laporan aktif ini terhadap standar KMK 165/2023 dan daftar Jebakan Surveior. Perbaiki kekurangan analisis, lengkapi catatan pelaksanaan/dukungan LP-LS, dan pastikan bebas istilah lama PIS-PK (gunakan CKG).'
            },
            {
                label: '5. Sempurnakan Bahasa Kedinasan Formal & Padat',
                text: 'Rapikan seluruh Ringkasan Analisis, Catatan Pelaksanaan, RTL/TL, dan Monitoring TL menjadi bahasa laporan kedinasan Puskesmas yang baku, objektif, padat, dan siap ditandatangani Kepala Puskesmas tanpa mengubah angka Tabel Utama.'
            },
            {
                label: '6. Sinkronkan File Acuan Baru ke Laporan Aktif',
                text: 'Perbarui angka dan analisis laporan aktif menggunakan data terbaru dari file acuan yang saya unggah, lalu sesuaikan RTL/TL dan Monitoring TL-nya.'
            }
        ];
    }

    var html = '';
    for (var i = 0; i < chips.length; i++) {
        html += '<button type="button" class="ai-quick-chip" onclick="applyAiQuickPrompt(' + i + ')">' +
            '<i class="fa-solid fa-bolt"></i> ' + escapeHtml(chips[i].label) + '</button>';
    }
    wrap.innerHTML = html;
    wrap._chipsData = chips;
}

function applyAiQuickPrompt(idx) {
    var wrap = document.getElementById('aiQuickPrompts');
    var promptEl = document.getElementById('aiPromptInput');
    if (!wrap || !wrap._chipsData || !wrap._chipsData[idx] || !promptEl) return;
    promptEl.value = wrap._chipsData[idx].text;
    promptEl.focus();
}

// ==========================================================================
// MANAJEMEN FILE ACUAN MULTIMODAL (MAKS 4 MB)
// ==========================================================================

function formatBytesReadable(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function getAiTotalFileBytes() {
    var sum = 0;
    for (var i = 0; i < aiReferenceFiles.length; i++) sum += (aiReferenceFiles[i].size || 0);
    return sum;
}

function handleAiFilesSelected(event) {
    var files = event.target.files;
    if (files && files.length) addAiReferenceFiles(files);
    event.target.value = '';
}

function addAiReferenceFiles(fileList) {
    var maxTotal = AI_WORKER_CONFIG.maxTotalBytes || (4 * 1024 * 1024);
    var rejected = [];
    for (var i = 0; i < fileList.length; i++) {
        var f = fileList[i];
        if (aiReferenceFiles.some(function (x) { return x.name === f.name && x.size === f.size; })) continue;
        if (getAiTotalFileBytes() + f.size > maxTotal) { rejected.push(f.name); continue; }
        aiReferenceFiles.push(f);
    }
    renderAiFileList();
    if (rejected.length > 0) setAiStatus('is-error', 'File dilewati karena total ukuran melebihi 4 MB: ' + rejected.join(', '));
}

function removeAiReferenceFile(idx) { aiReferenceFiles.splice(idx, 1); renderAiFileList(); }

function resetAiReferenceFiles() {
    aiReferenceFiles = [];
    var inp = document.getElementById('aiRefFilesInput');
    if (inp) inp.value = '';
    renderAiFileList();
}

function renderAiFileList() {
    var el = document.getElementById('aiFileListContainer');
    var btnReset = document.getElementById('btnResetAiFiles');
    if (!el) return;
    if (btnReset) btnReset.style.display = aiReferenceFiles.length > 0 ? 'inline-flex' : 'none';
    if (aiReferenceFiles.length === 0) { el.innerHTML = ''; return; }

    var html = '';
    for (var i = 0; i < aiReferenceFiles.length; i++) {
        var f = aiReferenceFiles[i];
        var ext = (f.name.split('.').pop() || '').toLowerCase();
        var icon = ext === 'pdf' ? 'fa-file-pdf' : ((ext === 'xlsx' || ext === 'xls' || ext === 'csv') ? 'fa-file-excel' : (ext === 'docx' ? 'fa-file-word' : ((ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp') ? 'fa-file-image' : 'fa-file-lines')));
        html += '<div class="ai-file-chip"><div class="ai-file-chip-info"><i class="fa-solid ' + icon + '" style="color:#4f46e5;"></i><span class="ai-file-chip-name">' + escapeHtml(f.name) + '</span><span class="ai-file-chip-meta">(' + formatBytesReadable(f.size) + ')</span></div>' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removeAiReferenceFile(' + i + ')"><i class="fa-solid fa-xmark"></i></button></div>';
    }
    html += '<small class="help-text" style="margin-top:2px;">Total terlampir: <strong>' + formatBytesReadable(getAiTotalFileBytes()) + '</strong> / 4,00 MB</small>';
    el.innerHTML = html;
}

function readFileAsArrayBuffer(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(new Error('Gagal membaca ' + file.name)); }; r.readAsArrayBuffer(file); });
}
function readFileAsText(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result || '')); }; r.onerror = function () { rej(new Error('Gagal membaca ' + file.name)); }; r.readAsText(file, 'UTF-8'); });
}
function readFileAsBase64(file) {
    return new Promise(function (res, rej) {
        var r = new FileReader();
        r.onload = function () { var s = String(r.result || ''); var idx = s.indexOf(','); res(idx >= 0 ? s.slice(idx + 1) : s); };
        r.onerror = function () { rej(new Error('Gagal mengonversi ' + file.name)); };
        r.readAsDataURL(file);
    });
}

function buildAiPartsFromReferenceFiles() {
    return Promise.all(aiReferenceFiles.map(function (file) {
        var name = file.name || 'lampiran';
        var ext = (name.split('.').pop() || '').toLowerCase();

        if (ext === 'xlsx' || ext === 'xls') {
            return readFileAsArrayBuffer(file).then(function (buf) {
                if (typeof XLSX === 'undefined') throw new Error('Pustaka Excel (SheetJS) belum termuat.');
                var wb = XLSX.read(buf, { type: 'array' });
                var chunks = ['=== FILE EXCEL: ' + name + ' ==='];
                for (var s = 0; s < wb.SheetNames.length; s++) {
                    chunks.push('--- Sheet: ' + wb.SheetNames[s] + ' ---\n' + XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[s]]).slice(0, 14000));
                }
                return { text: chunks.join('\n') };
            });
        }
        if (ext === 'docx') {
            return readFileAsArrayBuffer(file).then(function (buf) {
                if (typeof mammoth === 'undefined') throw new Error('Pustaka Word (Mammoth) belum termuat.');
                return mammoth.extractRawText({ arrayBuffer: buf }).then(function (res) {
                    return { text: '=== FILE WORD: ' + name + ' ===\n' + String(res.value || '').slice(0, 22000) };
                });
            });
        }
        if (ext === 'csv' || ext === 'txt' || ext === 'md' || ext === 'json') {
            return readFileAsText(file).then(function (txt) { return { text: '=== FILE TEKS/CSV: ' + name + ' ===\n' + txt.slice(0, 22000) }; });
        }
        if (ext === 'pdf' || ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp') {
            var mime = file.type || (ext === 'pdf' ? 'application/pdf' : (ext === 'png' ? 'image/png' : (ext === 'webp' ? 'image/webp' : 'image/jpeg')));
            return readFileAsBase64(file).then(function (b64) { return { inlineData: { mimeType: mime, data: b64 } }; });
        }
        return readFileAsText(file).then(function (txt) { return { text: '=== FILE: ' + name + ' ===\n' + txt.slice(0, 16000) }; });
    }));
}

// ==========================================================================
// SYSTEM PROMPT RINGKAS v3.0, JSON AUTO-REPAIR & APPLY KE STATE + SMART TOOL
// ==========================================================================

function setAiStatus(cssClass, htmlMsg) {
    var box = document.getElementById('aiStatusBox');
    if (!box) return;
    if (!htmlMsg) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.className = 'ai-status-box ' + cssClass;
    box.innerHTML = htmlMsg;
    box.style.display = 'block';
}

function updateAiUndoButton() {
    var btn = document.getElementById('btnUndoAi');
    if (btn) btn.style.display = aiUndoSnapshot ? 'inline-flex' : 'none';
}

function undoLastAiChange() {
    if (!aiUndoSnapshot) return;
    lapState = JSON.parse(aiUndoSnapshot.lapJson);
    smartToolStateStore = JSON.parse(aiUndoSnapshot.toolJson);
    smartToolSubTabStore = JSON.parse(aiUndoSnapshot.subTabJson);
    aiUndoSnapshot = null;
    updateAiUndoButton();
    selectSmartTool(lapState.activeToolId, true);
    saveDraftToLocalStorage();
    loadLapFormFromState();
    updatePreview('modul-utama');
    setAiStatus('is-success', '<i class="fa-solid fa-check-circle"></i> Laporan &amp; Tabel Utama berhasil dikembalikan ke kondisi sebelum perubahan AI.');
}

function getSmartToolRowSchemaExample(toolId) {
    var def = SMART_TOOLS_DEF[toolId];
    if (!def) return '';
    var st = getToolData(toolId);
    var sample = null;
    var subKey = '';
    if (def.type === 'ikp_budaya') {
        subKey = smartToolSubTabStore[toolId] || 'ikp';
        sample = (st[subKey] && st[subKey][0]) ? st[subKey][0] : null;
    } else if (def.type === 'ppi_icra') {
        subKey = smartToolSubTabStore[toolId] || 'icra';
        sample = (st[subKey] && st[subKey][0]) ? st[subKey][0] : null;
    } else {
        sample = (st.rows && st.rows[0]) ? st.rows[0] : null;
    }
    return 'Skema 1 baris untuk smartToolRows (toolId=' + toolId + (subKey ? (', subTab=' + subKey) : '') + '): ' + JSON.stringify(sample || {});
}

function buildAiSystemInstructionV3(lap, actionMode, catalogObj) {
    var toolId = lap.activeToolId || activeSmartToolId;
    var pMeta = PERIOD_META[lap.periodType] || PERIOD_META.bulanan;

    var catLines = catalogObj ? [
        'RUJUKAN STANDAR AKREDITASI (12 CSV):',
        '- Standar & EP: ' + catalogObj.bab + ' Standar ' + catalogObj.standar + ' Kriteria ' + catalogObj.kriteria + ' — ' + catalogObj.ep_kode + ' (RDOWS: ' + catalogObj.kode_rdows + ')',
        '- Regulasi Luas: ' + (catalogObj.regulasi_lengkap || catalogObj.regulasi_inti),
        '- Standar Ideal: ' + (catalogObj.standar_ideal_operasional || catalogObj.pokok_pikiran_kunci),
        '- Bukti Wajib Kode D: ' + (catalogObj.bukti_d_wajib || []).join('; '),
        '- Jebakan Surveior (Wajib Dihindari): ' + (catalogObj.jebakan_surveior || '-'),
        '- Alur & LP/LS: ' + (catalogObj.alur_pelaporan_dan_tanggungjawab || '') + ' | LP: ' + (catalogObj.klaster_pendukung_lp || []).join(', ') + ' | LS: ' + (catalogObj.mitra_lintas_sektor_ls || []).join(', ')
    ].join('\n') : '';

    return [
        'Anda adalah Konsultan Ahli Akreditasi Puskesmas, Mutu FKTP, dan Integrasi Layanan Primer (ILP) Kemenkes RI.',
        'Format laporan v3.0 adalah RINGKAS & TAJAM: (1) Cover & Identitas Periode (' + pMeta.label + '), (2) Tabel Utama Berbasis Smart Tool + Ringkasan Analisis & Catatan LP/LS, (3) Matriks RTL & Realisasi TL, dan (4) Matriks Hasil Monitoring terhadap TL.',
        'ATURAN WAJIB:',
        '1. Gunakan bahasa Indonesia formal, objektif, padat, dan terukur (tanpa metafora/hiperbola).',
        '2. Program PIS-PK SUDAH DIHAPUS dan DIGANTIKAN Program Cek Kesehatan Gratis (CKG) berbasis 5 siklus hidup ILP (ASIK/SatuSehat).',
        '3. KONTINUITAS PENUH: Ringkasan Analisis wajib mengulas angka aktual di Tabel Utama; setiap indikator belum target / risiko tinggi / skor terendah di Tabel Utama wajib memiliki baris di rtlRows (masalah -> akar 5 Whys -> RTL -> realisasiTL) dan pasangan verifikasi terukur di monevRows.',
        '4. ATURAN KETAT JSON: Dilarang memakai tanda petik ganda (") di dalam isi kalimat string (gunakan petik tunggal \'...\' untuk kutipan). Kembalikan HANYA SATU objek JSON valid tanpa teks pengantar dan tanpa <think>.',
        catLines,
        getSmartToolRowSchemaExample(toolId),
        'Jika mode REVISE dan user TIDAK meminta mengubah angka Tabel Utama, isi "smartToolRows": [] agar angka pengguna pada Tabel Utama tetap utuh.',
        'KELUARAN WAJIB (JSON valid tepat skema berikut):',
        '{',
        '  "summaryNote": "Ringkasan 1-2 kalimat apa yang disusun/disempurnakan AI",',
        '  "judul": "STRING HURUF KAPITAL",',
        '  "subjudul": "STRING",',
        '  "kodeEP": "STRING",',
        '  "regulasiInti": "STRING",',
        '  "mainTableTitle": "STRING",',
        '  "smartToolSubTab": "kosong atau ikp|budaya|icra|konstruksi|klb",',
        '  "smartToolRows": [],',
        '  "narasiAnalisis": "1 paragraf analisis tajam & terukur terhadap hasil Tabel Utama",',
        '  "catatanPelaksanaan": "1 paragraf singkat tentang ketepatan jadwal/metode/lokasi & dukungan/hambatan LP/LS",',
        '  "rtlRows": [',
        '    { "masalah":"", "akarMasalah":"", "rtl":"", "realisasiTL":"", "pj":"", "targetWaktu":"" }',
        '  ],',
        '  "monevRows": [',
        '    { "tanggalMonev":"' + (lap.tanggal || getTodayISO()) + '", "tindakLanjutDimonitor":"", "indikatorBukti":"", "hasilPascaTL":"", "status":"Tuntas / Efektif|Efektif / Lanjutkan|Dalam Pemantauan|Belum Efektif / Revisi", "kesimpulanRekomendasi":"" }',
        '  ]',
        '}'
    ].filter(Boolean).join('\n');
}

function isLikelyJsonClosingQuote(str, quoteIdx) {
    var j = quoteIdx + 1;
    while (j < str.length && /\s/.test(str.charAt(j))) j++;
    if (j >= str.length) return true;
    var ch = str.charAt(j);
    if (ch === ':' || ch === '}' || ch === ']') return true;
    if (ch === ',') {
        var k = j + 1;
        while (k < str.length && /\s/.test(str.charAt(k))) k++;
        if (k >= str.length) return true;
        var nk = str.charAt(k);
        if (nk === '"' || nk === '{' || nk === '[' || nk === '}' || nk === ']' || nk === '-' || (nk >= '0' && nk <= '9')) return true;
        if (/^(true|false|null)(?=[\s,\}\]])/.test(str.slice(k, k + 6))) return true;
        return false;
    }
    return false;
}

function extractJsonFromAiText(rawText) {
    var s = String(rawText || '').trim();
    if (!s) throw new Error('Respons AI kosong.');
    s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    var firstBrace = s.indexOf('{');
    if (firstBrace < 0) throw new Error('Respons AI tidak memuat objek JSON.');
    s = s.slice(firstBrace);

    try { return JSON.parse(s); } catch (e0) {}

    var out = '', inString = false, escaped = false;
    for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i);
        if (inString) {
            if (escaped) { out += ch; escaped = false; }
            else if (ch === '\\') { out += ch; escaped = true; }
            else if (ch === '"') {
                if (isLikelyJsonClosingQuote(s, i)) { out += '"'; inString = false; }
                else { out += '\\"'; }
            }
            else if (ch === '\n') out += '\\n';
            else if (ch === '\r') { /* skip */ }
            else if (ch === '\t') out += '\\t';
            else if (ch.charCodeAt(0) < 32) out += ' ';
            else out += ch;
        } else {
            if (ch === '"') { inString = true; out += '"'; }
            else out += ch;
        }
    }
    if (inString) { if (escaped) out = out.slice(0, -1); out += '"'; }
    out = out.replace(/,\s*([}\]])/g, '$1').trim();

    try { return JSON.parse(out); } catch (e1) {}

    var stack = []; inString = false; escaped = false;
    for (var j = 0; j < out.length; j++) {
        var c = out.charAt(j);
        if (inString) {
            if (escaped) escaped = false;
            else if (c === '\\') escaped = true;
            else if (c === '"') {
                inString = false;
                if (stack.length && stack[stack.length - 1].type === '{' && stack[stack.length - 1].phase === 'key') stack[stack.length - 1].phase = 'colon';
                else if (stack.length) stack[stack.length - 1].phase = 'after_val';
            }
            continue;
        }
        if (/\s/.test(c)) continue;
        if (c === '"') inString = true;
        else if (c === '{') { if (stack.length && stack[stack.length - 1].phase === 'value') stack[stack.length - 1].phase = 'after_val'; stack.push({ type: '{', phase: 'key' }); }
        else if (c === '[') { if (stack.length && stack[stack.length - 1].phase === 'value') stack[stack.length - 1].phase = 'after_val'; stack.push({ type: '[', phase: 'value' }); }
        else if (c === ':') { if (stack.length && stack[stack.length - 1].type === '{') stack[stack.length - 1].phase = 'value'; }
        else if (c === ',') { if (stack.length) stack[stack.length - 1].phase = stack[stack.length - 1].type === '{' ? 'key' : 'value'; }
        else if (c === '}' || c === ']') { if (stack.length) stack.pop(); if (stack.length) stack[stack.length - 1].phase = 'after_val'; }
    }

    var repaired = out.replace(/,\s*$/, '').trim();
    repaired = repaired.replace(/([:\[,]\s*)(t|tr|tru|f|fa|fal|fals|n|nu|nul|-)$/i, '$1null');
    if (repaired.charAt(repaired.length - 1) === ':') repaired += '""';
    else if (stack.length && stack[stack.length - 1].type === '{' && stack[stack.length - 1].phase === 'colon') repaired += ':""';
    while (stack.length > 0) repaired += (stack.pop().type === '{' ? '}' : ']');
    repaired = repaired.replace(/,\s*([}\]])/g, '$1');

    return JSON.parse(repaired);
}

function applyAiJsonToActiveState(aiObj) {
    var lap = getActiveLap();
    var keepIdentity = document.getElementById('aiKeepIdentity') ? document.getElementById('aiKeepIdentity').checked : true;
    var autoEnableFollowUp = document.getElementById('aiAutoEnableFollowUp') ? document.getElementById('aiAutoEnableFollowUp').checked : true;

    aiUndoSnapshot = {
        lapJson: JSON.stringify(lap),
        toolJson: JSON.stringify(smartToolStateStore),
        subTabJson: JSON.stringify(smartToolSubTabStore)
    };
    updateAiUndoButton();

    if (!keepIdentity || aiActionMode === 'generate') {
        if (typeof aiObj.judul === 'string' && aiObj.judul.trim()) lap.judul = aiObj.judul.trim();
        if (typeof aiObj.subjudul === 'string' && aiObj.subjudul.trim()) lap.subjudul = aiObj.subjudul.trim();
        if (typeof aiObj.kodeEP === 'string' && aiObj.kodeEP.trim()) lap.kodeEP = aiObj.kodeEP.trim();
        if (typeof aiObj.regulasiInti === 'string' && aiObj.regulasiInti.trim()) lap.regulasiInti = aiObj.regulasiInti.trim();
    }

    if (typeof aiObj.mainTableTitle === 'string' && aiObj.mainTableTitle.trim()) lap.mainTableTitle = aiObj.mainTableTitle.trim();
    if (typeof aiObj.narasiAnalisis === 'string' && aiObj.narasiAnalisis.trim()) lap.narasiAnalisis = aiObj.narasiAnalisis.trim();
    if (typeof aiObj.catatanPelaksanaan === 'string' && aiObj.catatanPelaksanaan.trim()) lap.catatanPelaksanaan = aiObj.catatanPelaksanaan.trim();

    if (Array.isArray(aiObj.smartToolRows) && aiObj.smartToolRows.length > 0 && typeof applySmartToolDataFromAI === 'function') {
        applySmartToolDataFromAI(lap.activeToolId || activeSmartToolId, aiObj.smartToolRows, aiObj.smartToolSubTab || '');
    }

    if (Array.isArray(aiObj.rtlRows) && aiObj.rtlRows.length > 0) {
        lap.rtlRows = aiObj.rtlRows.map(function (r) {
            return {
                masalah: String((r && r.masalah) || ''),
                akarMasalah: String((r && r.akarMasalah) || ''),
                rtl: String((r && r.rtl) || ''),
                realisasiTL: String((r && r.realisasiTL) || ''),
                pj: String((r && r.pj) || lap.penyusun || ''),
                targetWaktu: String((r && r.targetWaktu) || '')
            };
        });
        if (autoEnableFollowUp) lap.useRtl = true;
    }

    if (Array.isArray(aiObj.monevRows) && aiObj.monevRows.length > 0) {
        lap.monevRows = aiObj.monevRows.map(function (r) {
            return {
                tanggalMonev: String((r && r.tanggalMonev) || lap.tanggal || getTodayISO()),
                tindakLanjutDimonitor: String((r && r.tindakLanjutDimonitor) || ''),
                indikatorBukti: String((r && r.indikatorBukti) || ''),
                hasilPascaTL: String((r && r.hasilPascaTL) || ''),
                status: String((r && r.status) || 'Dalam Pemantauan'),
                kesimpulanRekomendasi: String((r && r.kesimpulanRekomendasi) || '')
            };
        });
        if (autoEnableFollowUp) lap.useMonev = true;
    }

    saveDraftToLocalStorage();
    loadLapFormFromState();
    renderAiCatalogContextBox();
    updatePreview('modul-utama');
}

function runAiAssistant() {
    if (aiIsBusy) return;

    var promptText = (document.getElementById('aiPromptInput').value || '').trim();
    if (!promptText && aiReferenceFiles.length === 0) {
        setAiStatus('is-error', '<i class="fa-solid fa-triangle-exclamation"></i> Mohon isi instruksi atau klik salah satu pilihan cepat terlebih dahulu.');
        return;
    }

    var workerUrl = (AI_WORKER_CONFIG && AI_WORKER_CONFIG.url || '').trim();
    var workerToken = (AI_WORKER_CONFIG && AI_WORKER_CONFIG.token || '').trim();
    if (!workerUrl || !workerToken) {
        setAiStatus('is-error', '<i class="fa-solid fa-triangle-exclamation"></i> Konfigurasi Worker AI belum diisi pada <code>js-core-presets.js</code>.');
        return;
    }

    var lap = getActiveLap();
    var idData = getIdentityData();
    var pMeta = PERIOD_META[lap.periodType] || PERIOD_META.bulanan;
    var catalogObj = aiActiveCatalogObj || findCatalogById(lap.catalogId) || null;
    var providerPref = document.getElementById('aiProviderPref') ? document.getElementById('aiProviderPref').value : 'auto';
    var exp = (typeof getActiveSmartToolExportData === 'function') ? getActiveSmartToolExportData() : null;
    var btnRun = document.getElementById('btnRunAiAssistant');

    aiIsBusy = true;
    if (btnRun) {
        btnRun.disabled = true;
        btnRun.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI Memproses...';
    }
    setAiStatus('is-loading', '<i class="fa-solid fa-circle-notch fa-spin"></i> Mengirim Tabel Utama, rujukan 12 CSV &amp; instruksi ke Worker AI (Gemini 3.5 Flash Lite / Groq / Cloudflare AI)...');

    buildAiPartsFromReferenceFiles()
        .then(function (fileParts) {
            var userHeader = [
                'JENIS & PERIODE LAPORAN: ' + pMeta.docKind + ' (' + (lap.periodeLabel || '-') + ') | Tanggal Laporan: ' + formatTanggalIndo(lap.tanggal),
                'INSTANSI: ' + idData.puskesmas + ' (' + idData.pemda + ')',
                'JUDUL AKTIF: ' + lap.judul,
                'MODE AKSI: ' + (aiActionMode === 'generate' ? 'BUAT / ISI LAPORAN BARU' : 'ANALISIS & LENGKAPI LAPORAN AKTIF'),
                'INSTRUKSI PENGGUNA:\n' + (promptText || 'Analisis data & lengkapi laporan sesuai standar akreditasi.')
            ];

            if (exp) {
                userHeader.push('\n=== DATA TABEL UTAMA SAAT INI (' + exp.toolId + ') ===\nRingkasan: ' + exp.summary + '\nKolom: ' + JSON.stringify(exp.cols) + '\nBaris Terhitung: ' + JSON.stringify(exp.rows));
            }

            if (aiActionMode === 'revise') {
                userHeader.push('\n=== NARASI, RTL & MONITORING SAAT INI ===\n' + JSON.stringify({
                    narasiAnalisis: lap.narasiAnalisis,
                    catatanPelaksanaan: lap.catatanPelaksanaan,
                    rtlRows: lap.rtlRows,
                    monevRows: lap.monevRows
                }));
            }

            var parts = [{ text: userHeader.join('\n') }].concat(fileParts);

            return fetch(workerUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-App-Token': workerToken },
                body: JSON.stringify({
                    providerPreference: providerPref,
                    systemInstruction: buildAiSystemInstructionV3(lap, aiActionMode, catalogObj),
                    parts: parts,
                    temperature: aiActionMode === 'revise' ? 0.22 : 0.28
                })
            });
        })
        .then(function (res) {
            return res.json().then(function (data) {
                if (!res.ok || !data || data.ok === false) throw new Error((data && data.error) ? data.error : ('HTTP ' + res.status));
                return data;
            });
        })
        .then(function (data) {
            var parsed = extractJsonFromAiText(data.text);
            applyAiJsonToActiveState(parsed);
            var note = (parsed && parsed.summaryNote) ? escapeHtml(parsed.summaryNote) : 'Analisis, RTL/TL, dan Monitoring TL berhasil diterapkan ke laporan.';
            var engineBadge = (data.provider || data.model) ? (' <span style="opacity:0.8;">[' + escapeHtml((data.provider || 'AI').toUpperCase()) + ': ' + escapeHtml(data.model || '') + ']</span>') : '';
            setAiStatus('is-success', '<i class="fa-solid fa-circle-check"></i> <strong>Berhasil diterapkan!</strong>' + engineBadge + '<br>' + note);
        })
        .catch(function (err) {
            setAiStatus('is-error', '<i class="fa-solid fa-circle-xmark"></i> <strong>Gagal memproses AI:</strong> ' + escapeHtml((err && err.message) ? err.message : 'Kesalahan jaringan Worker AI.'));
        })
        .finally(function () {
            aiIsBusy = false;
            if (btnRun) {
                btnRun.disabled = false;
                btnRun.innerHTML = '<i class="fa-solid fa-sparkles"></i> Proses dengan AI';
            }
        });
}
