// ==========================================================================
// TQM – RUK – RPK – Perubahan RPK Puskesmas Builder Pro v3.1 by Anwar Hidayat
// FILE 9/9: script.js
// Berisi: Inisialisasi Aplikasi, Switcher 6 Tab & Kontrol Zoom/Cetak,
//         serta Simpan & Upload 1 CSV Terpadu v3.1 (Kompatibel v2.x & v3.0)
// ==========================================================================

// Bungkus updatePreview agar setiap render ulang juga menyelaraskan ringkasan
// keuangan & pipeline status 6 tahap tanpa kehilangan parameter focusAnchorId
if (typeof updatePreview === 'function') {
    var _origUpdatePreview = updatePreview;
    updatePreview = function (focusAnchorId) {
        if (typeof updateFinancialDisplays === 'function') updateFinancialDisplays();
        if (typeof updatePipelineStatus === 'function') updatePipelineStatus();
        return _origUpdatePreview(focusAnchorId);
    };
}

var _resizeZoomTimer = null;

// ==========================================================================
// INISIALISASI HALAMAN
// ==========================================================================

window.addEventListener('DOMContentLoaded', function () {
    applyPaperSizeStyles(currentPaperSize);
    applyFontStyles();
    applyLineSpacingStyles(currentLineSpacing);

    if (typeof loadAiConfigFromStorage === 'function') {
        loadAiConfigFromStorage();
    }

    if (typeof loadAllFormsFromState === 'function') {
        loadAllFormsFromState();
    }

    // Aktifkan sub-tab awal untuk Tab 1 (Analisis TQM) dan Tab 2 (Implementasi TQM)
    var tqmBtns = document.querySelectorAll('#tqmSubtabBar .subtab-btn');
    for (var i = 0; i < tqmBtns.length; i++) {
        tqmBtns[i].classList.toggle('active', tqmBtns[i].getAttribute('data-subtab') === currentTqmSubtab);
    }
    var tqmPanes = document.querySelectorAll('.tqm-subtab-pane');
    for (var j = 0; j < tqmPanes.length; j++) {
        tqmPanes[j].style.display = (tqmPanes[j].id === 'pane_' + currentTqmSubtab) ? 'block' : 'none';
    }

    var implBtns = document.querySelectorAll('#implSubtabBar .subtab-btn');
    for (var k = 0; k < implBtns.length; k++) {
        implBtns[k].classList.toggle('active', implBtns[k].getAttribute('data-subtab') === currentImplSubtab);
    }
    var implPanes = document.querySelectorAll('.impl-subtab-pane');
    for (var l = 0; l < implPanes.length; l++) {
        implPanes[l].style.display = (implPanes[l].id === 'pane_' + currentImplSubtab) ? 'block' : 'none';
    }

    setDocMode(currentDocMode);
    syncZoomButtonsUI();

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
            updatePreview();
        });
    }
});

// Responsif otomatis saat ukuran jendela berubah pada mode Zoom "Fit Lebar"
window.addEventListener('resize', function () {
    if (_resizeZoomTimer) clearTimeout(_resizeZoomTimer);
    _resizeZoomTimer = setTimeout(function () {
        if (typeof applyPreviewZoom === 'function') {
            applyPreviewZoom();
        }
    }, 120);
});

// ==========================================================================
// SWITCHER 6 TAB INPUT, KERTAS (A4/F4), FONT, SPASI, ZOOM, LOGO & CETAK
// ==========================================================================

function setDocMode(mode) {
    var validModes = ['tqm_analisis', 'tqm_impl', 'ruk', 'rpk_tahunan', 'rpk_bulanan', 'perubahan_rpk'];
    if (validModes.indexOf(mode) < 0) return;
    currentDocMode = mode;
    lastFocusAnchor = '';

    var btns = document.querySelectorAll('.doc-btn');
    for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-doc') === mode);
    }

    var panelMap = {
        tqm_analisis: 'panelTqmAnalisis',
        tqm_impl: 'panelTqmImpl',
        ruk: 'panelRUK',
        rpk_tahunan: 'panelRPKTahunan',
        rpk_bulanan: 'panelRPKBulanan',
        perubahan_rpk: 'panelPerubahanRPK'
    };
    var panels = document.querySelectorAll('.doc-editor-panel');
    for (var p = 0; p < panels.length; p++) {
        panels[p].style.display = (panels[p].id === panelMap[mode]) ? 'block' : 'none';
    }

    if (mode === 'perubahan_rpk' && typeof populatePerubahanSourceSelect === 'function') {
        populatePerubahanSourceSelect();
    }

    var focusOnSwitch = '';
    if (mode === 'tqm_impl') {
        if (state.tqm && state.tqm.showImplSection === false) {
            state.tqm.showImplSection = true;
            if (typeof setChk === 'function') setChk('tqmShowImplSection', true);
        }
        var implAnchorMap = {
            impl_laksana: 'impl-bab5',
            impl_monev: 'impl-bab6',
            impl_eval: 'impl-bab7',
            impl_sdca: 'impl-bab8'
        };
        focusOnSwitch = implAnchorMap[currentImplSubtab] || 'impl-bab5';
    }

    var prevEl = document.getElementById('previewAreaContainer');
    if (prevEl && !focusOnSwitch) {
        prevEl.scrollTop = 0;
        prevEl.scrollLeft = 0;
    }

    var hintEl = document.getElementById('previewFocusHint');
    if (hintEl && !focusOnSwitch) {
        hintEl.innerHTML = '<i class="fa-solid fa-crosshairs"></i> Sorot otomatis ke bagian yang diedit aktif';
    }

    updatePreview(focusOnSwitch);
}

function setPaperSize(sizeKey) {
    if (!PAPER_SIZES[sizeKey]) return;
    currentPaperSize = sizeKey;
    applyPaperSizeStyles(sizeKey);

    var buttons = document.querySelectorAll('.paper-btn');
    for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-size') === sizeKey);
    }
    updatePreview(lastFocusAnchor);
}

function applyPaperSizeStyles(sizeKey) {
    var cfg = PAPER_SIZES[sizeKey] || PAPER_SIZES.a4;
    document.documentElement.style.setProperty('--page-w', cfg.w);
    document.documentElement.style.setProperty('--page-h', cfg.h);

    var printStyleEl = document.getElementById('dynamicPagePrintStyle');
    if (printStyleEl) {
        printStyleEl.textContent =
            '@page { size: ' + cfg.w + ' ' + cfg.h + '; margin: 0; }\n' +
            '@page portrait-page { size: ' + cfg.w + ' ' + cfg.h + '; margin: 0; }\n' +
            '@page landscape-page { size: ' + cfg.h + ' ' + cfg.w + '; margin: 0; }';
    }
}

function setFontFamily(famKey) {
    if (!FONT_FAMILIES[famKey]) return;
    currentFontFamily = famKey;
    applyFontStyles();
    updatePreview(lastFocusAnchor);
}

function setFontSize(ptVal) {
    if (ptVal !== 10 && ptVal !== 11 && ptVal !== 12) return;
    currentFontSize = ptVal;
    applyFontStyles();
    updatePreview(lastFocusAnchor);
}

function applyFontStyles() {
    var fam = FONT_FAMILIES[currentFontFamily] || FONT_FAMILIES.arial;
    document.documentElement.style.setProperty('--doc-font-family', fam.css);
    document.documentElement.style.setProperty('--doc-font-size', currentFontSize + 'pt');

    var sel = document.getElementById('selFontFamily');
    if (sel) sel.value = currentFontFamily;

    var fBtns = document.querySelectorAll('.font-btn:not(.spacing-btn):not(.zoom-btn)');
    for (var i = 0; i < fBtns.length; i++) {
        fBtns[i].classList.toggle('active', parseInt(fBtns[i].getAttribute('data-font'), 10) === currentFontSize);
    }
}

function setLineSpacing(val) {
    if (!LINE_SPACINGS[val]) return;
    currentLineSpacing = val;
    applyLineSpacingStyles(val);
    updatePreview(lastFocusAnchor);
}

function applyLineSpacingStyles(val) {
    var sp = LINE_SPACINGS[val] || LINE_SPACINGS['1.15'];
    document.documentElement.style.setProperty('--doc-line-height', sp.css);

    var sBtns = document.querySelectorAll('.spacing-btn');
    for (var i = 0; i < sBtns.length; i++) {
        sBtns[i].classList.toggle('active', sBtns[i].getAttribute('data-spacing') === val);
    }
}

function syncZoomButtonsUI() {
    var zBtns = document.querySelectorAll('.zoom-btn');
    for (var i = 0; i < zBtns.length; i++) {
        zBtns[i].classList.toggle('active', zBtns[i].getAttribute('data-zoom') === String(currentPreviewZoom));
    }
}

function setPreviewZoom(zoomVal) {
    var allowed = ['fit', '0.75', '0.85', '1'];
    var v = String(zoomVal || 'fit');
    if (allowed.indexOf(v) < 0) v = 'fit';
    currentPreviewZoom = v;
    syncZoomButtonsUI();
    if (typeof applyPreviewZoom === 'function') {
        applyPreviewZoom();
    }
}

function handleLogoUpload(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
        customLogoDataUrl = e.target.result;
        updatePreview('anchor-kop');
    };
    reader.readAsDataURL(file);
}

function printDocument() {
    updatePreview();
    requestAnimationFrame(function () {
        window.print();
    });
}

// ==========================================================================
// SIMPAN & UPLOAD 1 CSV TERPADU v3.1 (5 DOKUMEN OUTPUT / 6 TAB EDITOR)
// ==========================================================================

var IDENTITY_FIELD_IDS = [
    'cfgPemda', 'cfgDinas', 'cfgPuskesmas', 'cfgAlamat1', 'cfgAlamat2',
    'cfgKota', 'cfgKlasterUtama', 'cfgTahunAnggaran', 'cfgTahunData',
    'cfgPimpinanJabatan', 'cfgKaPuskesmas', 'cfgNipKa',
    'cfgPjJabatan', 'cfgPjNama', 'cfgPjNip',
    'cfgKeuJabatan', 'cfgKeuNama', 'cfgKeuNip',
    'cfgKaDinkes', 'cfgNipKaDinkes'
];

function csvEscape(val) {
    var s = String(val === undefined || val === null ? '' : val);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

function csvRow(cols) {
    return cols.map(csvEscape).join(',');
}

function parseCSV(text) {
    if (!text) return [];
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], cur = '', inQuotes = false;

    for (var i = 0; i < text.length; i++) {
        var ch = text[i], next = text[i + 1];
        if (inQuotes) {
            if (ch === '"' && next === '"') { cur += '"'; i++; }
            else if (ch === '"') { inQuotes = false; }
            else { cur += ch; }
        } else {
            if (ch === '"') { inQuotes = true; }
            else if (ch === ',') { row.push(cur); cur = ''; }
            else if (ch === '\r' && next === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; i++; }
            else if (ch === '\n' || ch === '\r') { row.push(cur); rows.push(row); row = []; cur = ''; }
            else { cur += ch; }
        }
    }
    if (cur.length > 0 || row.length > 0) { row.push(cur); rows.push(row); }
    return rows;
}

function encodeMonthMask(months) {
    var out = '';
    for (var i = 0; i < 12; i++) {
        out += (Array.isArray(months) && months[i]) ? '1' : '0';
    }
    return out;
}

function decodeMonthMask(mask) {
    var s = String(mask || '');
    var out = [];
    for (var i = 0; i < 12; i++) out.push(s.charAt(i) === '1');
    return out;
}

function trimTrailingEmpty(arr, minLen) {
    var out = arr.slice();
    while (out.length > minLen && out[out.length - 1] === '') out.pop();
    return out;
}

function sanitizeFilename(name) {
    return String(name || 'Paket_TQM_RUK_RPK_Perubahan')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
}

function saveToCSV() {
    var lines = [];
    lines.push(csvRow(['TIPE', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']));

    // 1. META GLOBAL & IDENTITAS INSTANSI (TERMASUK JABATAN PIMPINAN DINAMIS)
    var metaPairs = [
        ['app', 'TQM_RUK_RPK_PERUBAHAN_BuilderPro_v3.1'],
        ['docMode', currentDocMode],
        ['paperSize', currentPaperSize],
        ['fontFamily', currentFontFamily],
        ['fontSize', String(currentFontSize)],
        ['lineSpacing', currentLineSpacing],
        ['previewZoom', String(currentPreviewZoom)]
    ];
    for (var idI = 0; idI < IDENTITY_FIELD_IDS.length; idI++) {
        var fid = IDENTITY_FIELD_IDS[idI];
        var el = document.getElementById(fid);
        metaPairs.push([fid, el ? el.value : '']);
    }
    for (var m = 0; m < metaPairs.length; m++) {
        lines.push(csvRow(['META', metaPairs[m][0], metaPairs[m][1]]));
    }

    // 2. DOKUMEN 1: ANALISIS MASALAH & IMPLEMENTASI PERBAIKAN TQM (PDCA-SDCA v3.1)
    var tqm = state.tqm;
    var app = tqm.approvals || {};
    var ig = tqm.initialGoal || { smart: {} };
    var mon = tqm.monitoring || {};
    var ev = tqm.evaluasi || { initialGoal: {} };
    var eig = ev.initialGoal || {};
    var sdca = tqm.standarBaru || {};
    var pq = tqm.pqcdsme || {};
    var tl = tqm.timeline || {};
    var ngt = tqm.ngt || {};
    var proto = tqm.prototype || {};
    var mtg = tqm.teamMeetings || {};

    var tqmMeta = [
        ['judul', tqm.judul], ['subjudul', tqm.subjudul],
        ['tanggal', tqm.tanggal], ['penyusun', tqm.penyusun],
        ['executionMode', tqm.executionMode === 'tim' ? 'tim' : 'individu'],
        ['team_namaTim', (tqm.team && tqm.team.namaTim) || ''],
        ['showCover', tqm.showCover ? '1' : '0'], ['showKop', tqm.showKop ? '1' : '0'],
        ['showPengesahan', tqm.showPengesahan ? '1' : '0'], ['showDaftarIsi', tqm.showDaftarIsi ? '1' : '0'],
        ['showRingkasan', tqm.showRingkasan ? '1' : '0'], ['showImplSection', tqm.showImplSection !== false ? '1' : '0'],
        ['showTtdAkhir', tqm.showTtdAkhir ? '1' : '0'], ['showTtdDinkes', tqm.showTtdDinkes ? '1' : '0'],
        ['babNewPage', tqm.babNewPage !== false ? '1' : '0'], ['showFooter', tqm.showFooter ? '1' : '0'],
        ['app_tema', app.tema !== false ? '1' : '0'], ['app_akar', app.akar !== false ? '1' : '0'],
        ['app_planning', app.planning !== false ? '1' : '0'], ['app_evaluasi', app.evaluasi !== false ? '1' : '0'],
        ['app_sdca', app.sdca !== false ? '1' : '0'],
        ['orient_masalah', tqm.orientasi.masalah], ['orient_usg', tqm.orientasi.usg],
        ['orient_timeline', tqm.orientasi.timeline || 'landscape'],
        ['orient_akar', tqm.orientasi.akar], ['orient_ngt', tqm.orientasi.ngt || 'landscape'],
        ['orient_verifikasi', tqm.orientasi.verifikasi], ['orient_solusi', tqm.orientasi.solusi],
        ['orient_plan5w2h', tqm.orientasi.plan5w2h], ['orient_impl', tqm.orientasi.impl],
        ['orient_monev', tqm.orientasi.monev], ['orient_eval', tqm.orientasi.eval],
        ['orient_sdca', tqm.orientasi.sdca], ['orient_prototype', tqm.orientasi.prototype || 'landscape'],
        ['orient_meetings', tqm.orientasi.meetings || 'landscape'],
        ['latarBelakang', tqm.pendahuluan.latarBelakang], ['tujuan', tqm.pendahuluan.tujuan],
        ['visiRegulasi', tqm.pendahuluan.visiRegulasi], ['profilSingkat', tqm.pendahuluan.profilSingkat],
        ['usg_method', tqm.usg.method], ['usg_formula', tqm.usg.formula],
        ['usgTopId', tqm.perumusan.usgTopId || ''], ['rumusanMasalah', tqm.perumusan.rumusanMasalah],
        ['temaPerbaikan', tqm.perumusan.temaPerbaikan], ['judulPerbaikan', tqm.perumusan.judulPerbaikan],
        ['pq_show', pq.show !== false ? '1' : '0'], ['pq_ringkasan', pq.ringkasan || ''],
        ['tl_showPlan', tl.showPlan !== false ? '1' : '0'],
        ['tl_showRealisasi', tl.showRealisasi !== false ? '1' : '0'],
        ['tl_periodLabels', Array.isArray(tl.periodLabels) ? tl.periodLabels.join('||') : 'Jan||Feb||Mar||Apr||Mei||Jun'],
        ['tl_ringkasanRealisasi', tl.ringkasanRealisasi || ''],
        ['akar_method', tqm.akar.method || 'fishbone'], ['akar_head', tqm.akar.head || ''],
        ['akar_treeDampak', tqm.akar.treeDampak || ''],
        ['ngt_enabled', ngt.enabled ? '1' : '0'], ['ngt_pickMode', ngt.pickMode || 'half_n'],
        ['ngt_customCount', String(ngt.customCount || 3)], ['ngt_catatan', ngt.catatan || ''],
        ['verif_needTest', tqm.verifikasi.needTest ? '1' : '0'],
        ['verif_method', tqm.verifikasi.method || 'lapangan'],
        ['verif_kesimpulan', tqm.verifikasi.kesimpulan || ''],
        ['ig_label', ig.labelIndikator || ''], ['ig_baselineNum', String(ig.baselineNum || 0)],
        ['ig_targetNum', String(ig.targetNum || 0)], ['ig_unit', ig.unit || '%'],
        ['smart_s', (ig.smart && ig.smart.s) || ''], ['smart_m', (ig.smart && ig.smart.m) || ''],
        ['smart_a', (ig.smart && ig.smart.a) || ''], ['smart_r', (ig.smart && ig.smart.r) || ''],
        ['smart_t', (ig.smart && ig.smart.t) || ''], ['smartNarasi', ig.smartNarasi || ''],
        ['impl_ringkasan', (tqm.implementasi && tqm.implementasi.ringkasan) || ''],
        ['mon_showChart', mon.showChart !== false ? '1' : '0'], ['mon_chartType', mon.chartType || 'control'],
        ['mon_chartTitle', mon.chartTitle || ''], ['mon_chartUnit', mon.chartUnit || '%'],
        ['mon_kesimpulan', mon.kesimpulan || ''], ['mon_rtl', mon.rtl || ''],
        ['eval_ig_uraian', eig.uraian || ''], ['eval_ig_sebelum', String(eig.sebelum || 0)],
        ['eval_ig_target', String(eig.target || 0)], ['eval_ig_sesudah', String(eig.sesudah || 0)],
        ['eval_ig_satuan', eig.satuan || '%'], ['eval_ig_tercapai', eig.tercapai !== false ? '1' : '0'],
        ['eval_statusBerhasil', ev.statusBerhasil !== false ? '1' : '0'],
        ['eval_hambatanKategori', Array.isArray(ev.hambatanKategori) ? ev.hambatanKategori.join('||') : ''],
        ['eval_hambatanDetail', ev.hambatanDetail || ''], ['eval_rencanaPerbaikanUlang', ev.rencanaPerbaikanUlang || ''],
        ['eval_kesimpulan', ev.kesimpulan || ''], ['eval_dampakPositif', ev.dampakPositif || ''],
        ['eval_peluangPengembangan', ev.peluangPengembangan || ''], ['eval_dampakNegatif', ev.dampakNegatif || ''],
        ['eval_upayaMitigasi', ev.upayaMitigasi || ''],
        ['sdca_pernyataan', sdca.pernyataan || ''],
        ['proto_show', proto.show !== false ? '1' : '0'], ['proto_judul', proto.judul || ''],
        ['proto_inputKondisi', Array.isArray(proto.inputKondisi) ? proto.inputKondisi.join('\n') : ''],
        ['proto_outputMutu', Array.isArray(proto.outputMutu) ? proto.outputMutu.join('\n') : ''],
        ['proto_outcomeDampak', Array.isArray(proto.outcomeDampak) ? proto.outcomeDampak.join('\n') : ''],
        ['proto_narasi', proto.narasi || ''],
        ['mtg_show', mtg.show !== false ? '1' : '0'], ['mtg_catatan', mtg.catatan || ''],
        ['penutup', tqm.penutup || '']
    ];
    for (var tm0 = 0; tm0 < tqmMeta.length; tm0++) lines.push(csvRow(['TQM_META', tqmMeta[tm0][0], tqmMeta[tm0][1]]));

    // Data Tim, PQCDSME, Time Line, NGT, Prototype & Pertemuan Tim (v3.1)
    ((tqm.team && tqm.team.members) || []).forEach(function (mb) {
        lines.push(csvRow(['TQM_TEAM_MEM', mb.id || nextUid('tm'), mb.nama || '', mb.jabatan || '', mb.ikutVoting !== false ? '1' : '0']));
    });
    ((tqm.pqcdsme && tqm.pqcdsme.items) || []).forEach(function (it) {
        lines.push(csvRow(['TQM_PQCDSME', it.kode || '', it.relevansi || '', it.kondisiSaatIni || '', it.targetKontribusi || '']));
    });
    ((tqm.timeline && tqm.timeline.rows) || []).forEach(function (r) {
        lines.push(csvRow([
            'TQM_TIMELINE', r.bab || '', r.tahapan || '', r.pj || '',
            encodeBoolMask(r.planSlots), encodeBoolMask(r.actualSlots),
            r.status || 'Tepat Waktu', r.catatan || '', r.catatanRealisasi || ''
        ]));
    });
    ((tqm.ngt && tqm.ngt.rows) || []).forEach(function (r) {
        lines.push(csvRow([
            'TQM_NGT_ROW', r.id || nextUid('ngt'), r.branchId || '', r.kode || '',
            r.kategori || '', r.penyebab || '', JSON.stringify(r.scores || {})
        ]));
    });
    ((tqm.prototype && tqm.prototype.langkahInovasi) || []).forEach(function (st) {
        lines.push(csvRow(['TQM_PROTO_STEP', st.judul || '', st.uraian || '']));
    });
    ((tqm.teamMeetings && tqm.teamMeetings.rows) || []).forEach(function (r) {
        lines.push(csvRow([
            'TQM_MEETING', r.id || nextUid('mtg'), r.pertemuanKe || '', r.tahapan || '',
            r.jadwalRencana || '', r.realisasiTanggal || '', r.tempat || '',
            r.pesertaHadir || '', r.agenda || '', r.kesimpulanHasil || ''
        ]));
    });

    // Data Analisis & Implementasi TQM Inti
    (tqm.potensial || []).forEach(function (r) {
        lines.push(csvRow(['TQM_POT', r.id, r.sumber, r.klaster, r.uraian, r.target, r.capaian, r.gap, r.masukIdentifikasi ? '1' : '0']));
    });
    (tqm.identifikasi || []).forEach(function (r) {
        lines.push(csvRow(['TQM_IDENT', r.id, r.potensialId || '', r.sumber, r.klaster, r.masalah, r.target, r.capaian, r.gap, r.dampak]));
    });
    (tqm.usg.rows || []).forEach(function (r) {
        lines.push(csvRow(['TQM_USG', r.id, r.identId || '', r.klaster, r.masalah, String(r.u), String(r.s), String(r.g), String(r.f), r.keterangan]));
    });
    (tqm.akar.branches || []).forEach(function (r) {
        lines.push(csvRow(['TQM_AKAR_BR', r.id, r.kode, r.kategori, r.faktor || '', r.w1 || '', r.w2 || '', r.w3 || '', r.w4 || '', r.w5 || '']));
    });
    (tqm.verifikasi.rows || []).forEach(function (r) {
        lines.push(csvRow(['TQM_VERIF', r.id, r.branchId || '', r.kode, r.kategori, r.penyebabDiduga, r.kesimpulan, r.faktaGap, r.terbuktiDominan ? '1' : '0', String(r.proporsi || 0)]));
    });
    (tqm.solusi || []).forEach(function (r) {
        lines.push(csvRow(['TQM_SOL', r.id, r.verifId || '', r.kodeAkar || '', r.akarRef, r.alternatif, String(r.c), String(r.a), String(r.r), String(r.l), r.terpilih ? '1' : '0', r.alasan]));
    });
    (tqm.plan5w2h || []).forEach(function (r) {
        lines.push(csvRow([
            'TQM_5W2H', r.id, r.solusiId || '', r.kodeAkar || '', r.akarRef || '', r.duriBesarRef || '', r.solusiRef || '',
            r.what, r.why, r.who, r.when, r.where, r.how, r.howMuch,
            r.intermediateTarget || '', String(r.interSebelum || 0), String(r.interTarget || 100), r.interSatuan || '%',
            String(r.estimasiBiaya || 0), r.sumberDana || '', r.kategori || 'Beranggaran', r.jalurEksekusi || 'Implementasi TQM Segera'
        ]));
    });
    ((tqm.implementasi && tqm.implementasi.rows) || []).forEach(function (r) {
        lines.push(csvRow([
            'TQM_IMPL', r.id, r.planId || '', r.kodeAkar || '', r.what, r.why, r.when, r.where, r.who, r.how,
            r.frekuensi, String(r.realisasiBiaya || 0), r.sumberDana || '', r.hasilPelaksanaan,
            String(r.capaianAngka || 0), r.capaianSatuan || '%', r.capaianUraian || ''
        ]));
    });
    ((tqm.monitoring && tqm.monitoring.checklist) || []).forEach(function (r) {
        lines.push(csvRow([
            'TQM_MONEV_CHK', r.id, r.implId || '', r.kodeAkar || '', r.kegiatan,
            r.tepatWaktu ? '1' : '0', r.ketWaktu || '', r.tepatSasaran ? '1' : '0', r.ketSasaran || '',
            r.tepatTempat ? '1' : '0', r.ketTempat || '', r.tepatMetode ? '1' : '0', r.ketMetode || '', r.hambatan || ''
        ]));
    });
    ((tqm.monitoring && tqm.monitoring.chartPoints) || []).forEach(function (pt) {
        lines.push(csvRow(['TQM_MONEV_PT', pt.label || '', String(pt.nilai || 0), String(pt.target || 0)]));
    });
    ((tqm.evaluasi && tqm.evaluasi.intermediate) || []).forEach(function (r) {
        lines.push(csvRow([
            'TQM_EVAL_INT', r.id, r.planId || '', r.kodeAkar || '', r.namaAkar,
            String(r.sebelum || 0), String(r.target || 0), String(r.sesudah || 0),
            r.satuan || '%', r.tercapai ? '1' : '0', r.keterangan || ''
        ]));
    });
    ((tqm.standarBaru && tqm.standarBaru.rows) || []).forEach(function (r) {
        lines.push(csvRow([
            'TQM_SDCA', r.id, r.implId || '', r.kodeAkar || '', r.rencanaBerhasil,
            r.jenisDokumen, r.namaDokumen, r.ringkasanStandar, r.pj, r.jadwalMonevSdca, r.status
        ]));
    });

    // 3. DOKUMEN 2: RUK (MANDIRI)
    var ruk = state.ruk;
    var rukMeta = [
        ['judul', ruk.judul], ['subjudul', ruk.subjudul],
        ['tanggal', ruk.tanggal], ['penyusun', ruk.penyusun],
        ['showCover', ruk.showCover ? '1' : '0'], ['showKop', ruk.showKop ? '1' : '0'],
        ['showPengesahan', ruk.showPengesahan ? '1' : '0'], ['showDaftarIsi', ruk.showDaftarIsi ? '1' : '0'],
        ['showTtdAkhir', ruk.showTtdAkhir ? '1' : '0'], ['showTtdDinkes', ruk.showTtdDinkes ? '1' : '0'],
        ['showFooter', ruk.showFooter ? '1' : '0'], ['orientasi', ruk.orientasi || 'landscape'],
        ['pengantar', ruk.pengantar || ''], ['penutup', ruk.penutup || '']
    ];
    for (var rm = 0; rm < rukMeta.length; rm++) lines.push(csvRow(['RUK_META', rukMeta[rm][0], rukMeta[rm][1]]));

    (ruk.matriks || []).forEach(function (r) {
        lines.push(csvRow([
            'RUK_MAT', r.id, r.planId || '', r.upaya, r.kegiatan, r.tujuan, r.sasaran, r.targetSasaran, r.pj,
            r.kebutuhanSD, r.mitra, r.waktu, r.lokasi, encodeMonthMask(r.months),
            String(r.volume || 0), r.satuan, String(r.frekuensi || 0), r.satuanFrek,
            String(r.hargaSatuan || 0), r.sumberDana, r.kategoriAnggaran, r.statusFinal,
            r.indikatorKinerja, r.asalKegiatan || ''
        ]));
    });

    // 4. DOKUMEN 3: RPK TAHUNAN
    var rpkt = state.rpkTahunan;
    var rpktMeta = [
        ['judul', rpkt.judul], ['subjudul', rpkt.subjudul],
        ['tanggal', rpkt.tanggal], ['orientasi', rpkt.orientasi],
        ['showCover', rpkt.showCover ? '1' : '0'], ['showKop', rpkt.showKop ? '1' : '0'],
        ['showPengesahan', rpkt.showPengesahan ? '1' : '0'], ['showDaftarIsi', rpkt.showDaftarIsi ? '1' : '0'],
        ['showRekap', rpkt.showRekap ? '1' : '0'], ['showTtdAkhir', rpkt.showTtdAkhir ? '1' : '0'],
        ['showTtdDinkes', rpkt.showTtdDinkes ? '1' : '0'], ['showFooter', rpkt.showFooter ? '1' : '0'],
        ['pengantar', rpkt.pengantar || ''], ['penutup', rpkt.penutup || '']
    ];
    for (var tm = 0; tm < rpktMeta.length; tm++) lines.push(csvRow(['RPKT_META', rpktMeta[tm][0], rpktMeta[tm][1]]));

    (rpkt.rows || []).forEach(function (r) {
        lines.push(csvRow([
            'RPKT_ROW', r.id, r.rukId || '', r.upaya, r.kegiatan, r.tujuan, r.sasaran, r.targetSasaran,
            r.pj, r.volumeKegiatan, r.lokasi, r.jadwalText, encodeMonthMask(r.months),
            String(r.volume || 0), r.satuan, String(r.frekuensi || 0), r.satuanFrek,
            String(r.hargaSatuan || 0), String(r.paguRuk || 0), r.sumberDana, r.kategoriAnggaran, r.output
        ]));
    });

    // 5. DOKUMEN 4: RPK BULANAN (12 BULAN)
    var rpkb = state.rpkBulanan;
    var rpkbMeta = [
        ['selectedMonth', String(rpkb.selectedMonth || 0)],
        ['printScope', rpkb.printScope || 'all_filled'],
        ['judul', rpkb.judul], ['tanggal', rpkb.tanggal], ['orientasi', rpkb.orientasi],
        ['showCover', rpkb.showCover ? '1' : '0'], ['showKop', rpkb.showKop ? '1' : '0'],
        ['showPengesahan', rpkb.showPengesahan ? '1' : '0'], ['showDaftarIsi', rpkb.showDaftarIsi ? '1' : '0'],
        ['showTtdAkhir', rpkb.showTtdAkhir ? '1' : '0'], ['showFooter', rpkb.showFooter ? '1' : '0'],
        ['penutup', rpkb.penutup || '']
    ];
    for (var bm = 0; bm < rpkbMeta.length; bm++) lines.push(csvRow(['RPKB_META', rpkbMeta[bm][0], rpkbMeta[bm][1]]));

    for (var mo = 0; mo < 12; mo++) {
        var note = (rpkb.monthlyNotes && rpkb.monthlyNotes[mo]) ? rpkb.monthlyNotes[mo] : '';
        lines.push(csvRow(['RPKB_NOTE', String(mo), note]));
        var mRows = (rpkb.monthsData && rpkb.monthsData[mo]) ? rpkb.monthsData[mo] : [];
        for (var mr = 0; mr < mRows.length; mr++) {
            var x = mRows[mr];
            lines.push(csvRow([
                'RPKB_ROW', String(mo), x.id, x.rpkThnId || '', x.upaya, x.kegiatan, x.tujuan,
                x.sasaran, x.targetSasaran, x.pj, x.volumeBulan, x.tanggalPelaksanaan,
                x.lokasi, String(x.biayaBulan || 0), x.sumberDana, x.output
            ]));
        }
    }

    // 6. DOKUMEN 5: PERUBAHAN RPK BULANAN (12 BULAN)
    var prb = state.perubahanRpk;
    var prbMeta = [
        ['selectedMonth', String(prb.selectedMonth || 0)],
        ['revisiKe', prb.revisiKe || 'Revisi ke-1'],
        ['judul', prb.judul], ['tanggal', prb.tanggal], ['orientasi', prb.orientasi],
        ['showCover', prb.showCover ? '1' : '0'], ['showKop', prb.showKop ? '1' : '0'],
        ['showPengesahan', prb.showPengesahan ? '1' : '0'], ['showDaftarIsi', prb.showDaftarIsi ? '1' : '0'],
        ['showRekapBiaya', prb.showRekapBiaya ? '1' : '0'],
        ['showTtdAkhir', prb.showTtdAkhir ? '1' : '0'], ['showTtdDinkes', prb.showTtdDinkes ? '1' : '0'],
        ['showFooter', prb.showFooter ? '1' : '0'],
        ['dasar', prb.dasar || ''], ['penutup', prb.penutup || '']
    ];
    for (var pm = 0; pm < prbMeta.length; pm++) lines.push(csvRow(['PERUB_META', prbMeta[pm][0], prbMeta[pm][1]]));

    for (var pmo = 0; pmo < 12; pmo++) {
        var pRows = (prb.monthsData && prb.monthsData[pmo]) ? prb.monthsData[pmo] : [];
        for (var pr = 0; pr < pRows.length; pr++) {
            var y = pRows[pr];
            lines.push(csvRow([
                'PERUB_ROW', String(pmo), y.id, y.sourceRpkId || '', y.isIncidental ? '1' : '0',
                y.upaya, y.kegiatan, y.jenisPerubahan,
                y.semulaJadwal, y.semulaLokasi, y.semulaVolume, String(y.semulaBiaya || 0),
                y.menjadiJadwal, y.menjadiLokasi, y.menjadiVolume, String(y.menjadiBiaya || 0),
                y.alasanPerubahan, y.dampakTarget, y.tindakLanjut
            ]));
        }
    }

    // 7. MULTI-LAMPIRAN KE-5 DOKUMEN OUTPUT
    var docKeys = ['tqm', 'ruk', 'rpkTahunan', 'rpkBulanan', 'perubahanRpk'];
    for (var dk = 0; dk < docKeys.length; dk++) {
        var key = docKeys[dk];
        var lamps = (state[key] && state[key].lampirans) ? state[key].lampirans : [];
        for (var li = 0; li < lamps.length; li++) {
            var lp = lamps[li];
            lines.push(csvRow(['DOC_LAMP', key, String(li), lp.judul, lp.intro, lp.outro, normalizeOrientation(lp.orientation)]));
            var tbls = lp.tables || [];
            for (var ti = 0; ti < tbls.length; ti++) {
                var tb = tbls[ti];
                lines.push(csvRow(['DOC_LAMP_TBL_HEAD', key, String(li), String(ti), tb.judul || ''].concat(tb.cols || [])));
                var tRows = tb.rows || [];
                for (var tr = 0; tr < tRows.length; tr++) {
                    lines.push(csvRow(['DOC_LAMP_TBL_ROW', key, String(li), String(ti), ''].concat(tRows[tr] || [])));
                }
            }
        }
    }

    var yr = getPlanningYear();
    var pusk = (document.getElementById('cfgPuskesmas') && document.getElementById('cfgPuskesmas').value) || 'Puskesmas';
    var filenameBase = 'Paket TQM-SDCA-RUK-RPK ' + yr + ' - ' + pusk;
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
            var rows = parseCSV(e.target.result);
            if (!rows || rows.length < 2) {
                alert('Berkas CSV kosong atau format tidak valid.');
                return;
            }

            var meta = {}, tqmM = {}, rukM = {}, rpktM = {}, rpkbM = {}, perubM = {};
            var teamMembers = [], pqItems = [], tlRows = [], ngtRows = [], protoSteps = [], mtgRows = [];
            var pot = [], ident = [], usgRows = [], akarBranches = [], verifRows = [], solRows = [], p5Rows = [];
            var implRows = [], monevChk = [], monevPts = [], evalInt = [], sdcaRows = [];
            var rukMat = [], rpktRows = [];
            var rpkbNotes = new Array(12).fill('');
            var rpkbMonths = [], perubMonths = [];
            for (var m0 = 0; m0 < 12; m0++) { rpkbMonths.push([]); perubMonths.push([]); }

            var lampStore = { tqm: {}, ruk: {}, rpkTahunan: {}, rpkBulanan: {}, perubahanRpk: {} };
            var lampOrder = { tqm: [], ruk: [], rpkTahunan: [], rpkBulanan: [], perubahanRpk: [] };
            var valid = false;

            function ensureLamp(docKey, idxKey) {
                if (!lampStore[docKey]) return null;
                if (!lampStore[docKey][idxKey]) {
                    lampStore[docKey][idxKey] = { judul: '', intro: '', outro: '', orientation: 'portrait', tablesMap: {}, tablesOrder: [] };
                    lampOrder[docKey].push(idxKey);
                }
                return lampStore[docKey][idxKey];
            }

            function ensureLampTbl(lpObj, tKey) {
                if (!lpObj.tablesMap[tKey]) {
                    lpObj.tablesMap[tKey] = { judul: '', cols: [], rows: [] };
                    lpObj.tablesOrder.push(tKey);
                }
                return lpObj.tablesMap[tKey];
            }

            for (var r = 0; r < rows.length; r++) {
                var c = rows[r];
                var tipe = (c[0] || '').trim().toUpperCase();

                if (tipe === 'META' && c[1]) { meta[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'TQM_META' && c[1]) { tqmM[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'RUK_META' && c[1]) { rukM[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'RPKT_META' && c[1]) { rpktM[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'RPKB_META' && c[1]) { rpkbM[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }
                else if (tipe === 'PERUB_META' && c[1]) { perubM[c[1]] = c[2] !== undefined ? c[2] : ''; valid = true; }

                // Baris khusus v3.1 (Tim, PQCDSME, Time Line, NGT, Prototype, Pertemuan Tim)
                else if (tipe === 'TQM_TEAM_MEM') {
                    teamMembers.push({
                        id: c[1] || nextUid('tm'), nama: c[2] || '', jabatan: c[3] || 'Anggota',
                        ikutVoting: c[4] !== '0'
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_PQCDSME') {
                    pqItems.push({
                        kode: (c[1] || '').trim().toUpperCase(),
                        relevansi: c[2] || 'Terkait Langsung',
                        kondisiSaatIni: c[3] || '',
                        targetKontribusi: c[4] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_TIMELINE') {
                    tlRows.push({
                        bab: c[1] || '', tahapan: c[2] || '', pj: c[3] || '',
                        planSlots: decodeBoolMask(c[4] || ''),
                        actualSlots: decodeBoolMask(c[5] || c[4] || ''),
                        status: c[6] || 'Tepat Waktu',
                        catatan: c[7] || '', catatanRealisasi: c[8] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_NGT_ROW') {
                    var parsedScores = {};
                    try { parsedScores = JSON.parse(c[6] || '{}') || {}; } catch (exScore) { parsedScores = {}; }
                    ngtRows.push({
                        id: c[1] || nextUid('ngt'), branchId: c[2] || '', kode: c[3] || '',
                        kategori: c[4] || '', penyebab: c[5] || '', scores: parsedScores
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_PROTO_STEP') {
                    protoSteps.push({ judul: c[1] || '', uraian: c[2] || '' });
                    valid = true;
                }
                else if (tipe === 'TQM_MEETING') {
                    mtgRows.push({
                        id: c[1] || nextUid('mtg'), pertemuanKe: c[2] || '', tahapan: c[3] || '',
                        jadwalRencana: c[4] || '', realisasiTanggal: c[5] || '', tempat: c[6] || '',
                        pesertaHadir: c[7] || '', agenda: c[8] || '', kesimpulanHasil: c[9] || ''
                    });
                    valid = true;
                }

                // Mendukung tag v3.x (TQM_*) sekaligus kompatibilitas mundur CSV v2.x (RUK_*)
                else if (tipe === 'TQM_POT' || tipe === 'RUK_POT') {
                    pot.push({ id: c[1] || nextUid('mp'), sumber: c[2] || '', klaster: c[3] || '', uraian: c[4] || '', target: c[5] || '', capaian: c[6] || '', gap: c[7] || '', masukIdentifikasi: c[8] !== '0' });
                    valid = true;
                }
                else if (tipe === 'TQM_IDENT' || tipe === 'RUK_IDENT') {
                    ident.push({ id: c[1] || nextUid('im'), potensialId: c[2] || '', sumber: c[3] || '', klaster: c[4] || '', masalah: c[5] || '', target: c[6] || '', capaian: c[7] || '', gap: c[8] || '', dampak: c[9] || '' });
                    valid = true;
                }
                else if (tipe === 'TQM_USG' || tipe === 'RUK_USG') {
                    usgRows.push({ id: c[1] || nextUid('usg'), identId: c[2] || '', klaster: c[3] || '', masalah: c[4] || '', u: clampScore(c[5]), s: clampScore(c[6]), g: clampScore(c[7]), f: clampScore(c[8]), keterangan: c[9] || '' });
                    valid = true;
                }
                else if (tipe === 'TQM_AKAR_BR' || tipe === 'RUK_AKAR_BR') {
                    akarBranches.push({ id: c[1] || nextUid('br'), kode: c[2] || '', kategori: c[3] || 'Method', faktor: c[4] || '', w1: c[5] || '', w2: c[6] || '', w3: c[7] || '', w4: c[8] || '', w5: c[9] || '' });
                    valid = true;
                }
                else if (tipe === 'TQM_VERIF' || tipe === 'RUK_VERIF') {
                    var domFlag = (c[8] === '1');
                    verifRows.push({
                        id: c[1] || nextUid('vf'), branchId: c[2] || '', kode: c[3] || '', kategori: c[4] || '',
                        penyebabDiduga: c[5] || '', kesimpulan: c[6] || '', faktaGap: c[7] || '',
                        terbuktiDominan: domFlag, proporsi: c[9] !== undefined ? (parseFloat(c[9]) || 0) : (domFlag ? 25 : 0)
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_SOL' || tipe === 'RUK_SOL') {
                    solRows.push({ id: c[1] || nextUid('sol'), verifId: c[2] || '', kodeAkar: c[3] || '', akarRef: c[4] || '', alternatif: c[5] || '', c: clampScore(c[6]), a: clampScore(c[7]), r: clampScore(c[8]), l: clampScore(c[9]), terpilih: c[10] === '1', alasan: c[11] || '' });
                    valid = true;
                }
                else if (tipe === 'TQM_5W2H') {
                    p5Rows.push({
                        id: c[1] || nextUid('p5'), solusiId: c[2] || '', kodeAkar: c[3] || '', akarRef: c[4] || '', duriBesarRef: c[5] || '', solusiRef: c[6] || '',
                        what: c[7] || '', why: c[8] || '', who: c[9] || '', when: c[10] || '', where: c[11] || '', how: c[12] || '', howMuch: c[13] || '',
                        intermediateTarget: c[14] || '', interSebelum: parseFloat(c[15]) || 0, interTarget: parseFloat(c[16]) || 100, interSatuan: c[17] || '%',
                        estimasiBiaya: parseFloat(c[18]) || 0, sumberDana: c[19] || 'BLUD', kategori: c[20] || 'Beranggaran', jalurEksekusi: c[21] || 'Implementasi TQM Segera'
                    });
                    valid = true;
                }
                else if (tipe === 'RUK_4W2H') {
                    p5Rows.push({
                        id: c[1] || nextUid('p5'), solusiId: c[2] || '', kodeAkar: c[3] || '', akarRef: c[4] || '', duriBesarRef: '', solusiRef: c[5] || '',
                        what: c[6] || '', why: c[4] || '', who: c[7] || '', when: c[8] || '', where: c[9] || '', how: c[10] || '', howMuch: c[11] || '',
                        intermediateTarget: 'Akar penyebab [' + (c[3] || '-') + '] teratasi 100%', interSebelum: 40, interTarget: 100, interSatuan: '%',
                        estimasiBiaya: parseFloat(c[12]) || 0, sumberDana: c[13] || 'BLUD', kategori: c[14] || 'Beranggaran', jalurEksekusi: 'Keduanya (Implementasi & RUK)'
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_IMPL') {
                    implRows.push({
                        id: c[1] || nextUid('imp'), planId: c[2] || '', kodeAkar: c[3] || '',
                        what: c[4] || '', why: c[5] || '', when: c[6] || '', where: c[7] || '', who: c[8] || '', how: c[9] || '',
                        frekuensi: c[10] || '1 Kali', realisasiBiaya: parseFloat(c[11]) || 0, sumberDana: c[12] || '',
                        hasilPelaksanaan: c[13] || '', capaianAngka: parseFloat(c[14]) || 0, capaianSatuan: c[15] || '%', capaianUraian: c[16] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_MONEV_CHK') {
                    monevChk.push({
                        id: c[1] || nextUid('chk'), implId: c[2] || '', kodeAkar: c[3] || '', kegiatan: c[4] || '',
                        tepatWaktu: c[5] !== '0', ketWaktu: c[6] || '', tepatSasaran: c[7] !== '0', ketSasaran: c[8] || '',
                        tepatTempat: c[9] !== '0', ketTempat: c[10] || '', tepatMetode: c[11] !== '0', ketMetode: c[12] || '',
                        hambatan: c[13] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_MONEV_PT') {
                    monevPts.push({ label: c[1] || '', nilai: parseFloat(c[2]) || 0, target: parseFloat(c[3]) || 0 });
                    valid = true;
                }
                else if (tipe === 'TQM_EVAL_INT') {
                    evalInt.push({
                        id: c[1] || nextUid('evi'), planId: c[2] || '', kodeAkar: c[3] || '', namaAkar: c[4] || '',
                        sebelum: parseFloat(c[5]) || 0, target: parseFloat(c[6]) || 100, sesudah: parseFloat(c[7]) || 0,
                        satuan: c[8] || '%', tercapai: c[9] !== '0', keterangan: c[10] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'TQM_SDCA') {
                    sdcaRows.push({
                        id: c[1] || nextUid('sdca'), implId: c[2] || '', kodeAkar: c[3] || '', rencanaBerhasil: c[4] || '',
                        jenisDokumen: c[5] || 'SK & SOP Baru', namaDokumen: c[6] || '', ringkasanStandar: c[7] || '',
                        pj: c[8] || '', jadwalMonevSdca: c[9] || 'Bulanan', status: c[10] || 'Ditetapkan'
                    });
                    valid = true;
                }
                else if (tipe === 'RUK_MAT') {
                    rukMat.push({
                        id: c[1] || nextUid('ruk'), planId: c[2] || '', upaya: c[3] || '', kegiatan: c[4] || '', tujuan: c[5] || '',
                        sasaran: c[6] || '', targetSasaran: c[7] || '', pj: c[8] || '', kebutuhanSD: c[9] || '',
                        mitra: c[10] || '', waktu: c[11] || '', lokasi: c[12] || '', months: decodeMonthMask(c[13]),
                        volume: parseFloat(c[14]) || 0, satuan: c[15] || '', frekuensi: parseFloat(c[16]) || 0,
                        satuanFrek: c[17] || '', hargaSatuan: parseFloat(c[18]) || 0, sumberDana: c[19] || '',
                        kategoriAnggaran: c[20] || 'Beranggaran', statusFinal: c[21] || 'Disetujui Final',
                        indikatorKinerja: c[22] || '',
                        asalKegiatan: c[23] || (c[2] ? 'Hasil TQM (5W+2H)' : 'Tambahan (RAB/TOR / Lainnya)')
                    });
                    valid = true;
                }
                else if (tipe === 'RPKT_ROW') {
                    rpktRows.push({
                        id: c[1] || nextUid('rpkt'), rukId: c[2] || '', upaya: c[3] || '', kegiatan: c[4] || '',
                        tujuan: c[5] || '', sasaran: c[6] || '', targetSasaran: c[7] || '', pj: c[8] || '',
                        volumeKegiatan: c[9] || '', lokasi: c[10] || '', jadwalText: c[11] || '', months: decodeMonthMask(c[12]),
                        volume: parseFloat(c[13]) || 0, satuan: c[14] || '', frekuensi: parseFloat(c[15]) || 0,
                        satuanFrek: c[16] || '', hargaSatuan: parseFloat(c[17]) || 0, paguRuk: parseFloat(c[18]) || 0,
                        sumberDana: c[19] || '', kategoriAnggaran: c[20] || 'Beranggaran', output: c[21] || ''
                    });
                    valid = true;
                }
                else if (tipe === 'RPKB_NOTE') {
                    var mn = parseInt(c[1], 10);
                    if (!isNaN(mn) && mn >= 0 && mn < 12) rpkbNotes[mn] = c[2] || '';
                    valid = true;
                }
                else if (tipe === 'RPKB_ROW') {
                    var mrIdx = parseInt(c[1], 10);
                    if (!isNaN(mrIdx) && mrIdx >= 0 && mrIdx < 12) {
                        rpkbMonths[mrIdx].push({
                            id: c[2] || nextUid('rpkb'), rpkThnId: c[3] || '', upaya: c[4] || '', kegiatan: c[5] || '',
                            tujuan: c[6] || '', sasaran: c[7] || '', targetSasaran: c[8] || '', pj: c[9] || '',
                            volumeBulan: c[10] || '', tanggalPelaksanaan: c[11] || '', lokasi: c[12] || '',
                            biayaBulan: parseFloat(c[13]) || 0, sumberDana: c[14] || '', output: c[15] || ''
                        });
                    }
                    valid = true;
                }
                else if (tipe === 'PERUB_ROW') {
                    var pmIdx = parseInt(c[1], 10);
                    if (!isNaN(pmIdx) && pmIdx >= 0 && pmIdx < 12) {
                        perubMonths[pmIdx].push({
                            id: c[2] || nextUid('prb'), sourceRpkId: c[3] || '', isIncidental: c[4] === '1',
                            upaya: c[5] || '', kegiatan: c[6] || '', jenisPerubahan: c[7] || 'Pergeseran Jadwal',
                            semulaJadwal: c[8] || '', semulaLokasi: c[9] || '', semulaVolume: c[10] || '', semulaBiaya: parseFloat(c[11]) || 0,
                            menjadiJadwal: c[12] || '', menjadiLokasi: c[13] || '', menjadiVolume: c[14] || '', menjadiBiaya: parseFloat(c[15]) || 0,
                            alasanPerubahan: c[16] || '', dampakTarget: c[17] || '', tindakLanjut: c[18] || ''
                        });
                    }
                    valid = true;
                }
                else if (tipe === 'DOC_LAMP') {
                    var lpObj = ensureLamp(c[1], c[2] || '0');
                    if (lpObj) {
                        lpObj.judul = c[3] || ''; lpObj.intro = c[4] || ''; lpObj.outro = c[5] || '';
                        lpObj.orientation = normalizeOrientation(c[6]);
                    }
                    valid = true;
                }
                else if (tipe === 'DOC_LAMP_TBL_HEAD') {
                    var lpH = ensureLamp(c[1], c[2] || '0');
                    if (lpH) {
                        var tbH = ensureLampTbl(lpH, c[3] || '0');
                        tbH.judul = c[4] || '';
                        tbH.cols = trimTrailingEmpty(c.slice(5), 1);
                    }
                    valid = true;
                }
                else if (tipe === 'DOC_LAMP_TBL_ROW') {
                    var lpR = ensureLamp(c[1], c[2] || '0');
                    if (lpR) {
                        var tbR = ensureLampTbl(lpR, c[3] || '0');
                        var colLen = Math.max(1, tbR.cols.length);
                        tbR.rows.push(c.slice(5, 5 + colLen));
                    }
                    valid = true;
                }
            }

            if (!valid) {
                alert('Berkas CSV bukan format ekspor TQM – RUK – RPK Builder Pro.');
                return;
            }

            // Pulihkan Identitas Instansi (termasuk Jabatan Pimpinan Dinamis; default 'Kepala Puskesmas' untuk CSV lama)
            for (var ii = 0; ii < IDENTITY_FIELD_IDS.length; ii++) {
                var idf = IDENTITY_FIELD_IDS[ii];
                if (meta[idf] !== undefined) setVal(idf, meta[idf]);
                else if (idf === 'cfgPimpinanJabatan') setVal(idf, 'Kepala Puskesmas');
            }

            // Pulihkan Pengaturan Tampilan
            if (meta.paperSize && PAPER_SIZES[meta.paperSize]) {
                currentPaperSize = meta.paperSize;
                applyPaperSizeStyles(currentPaperSize);
                var pBtns = document.querySelectorAll('.paper-btn');
                for (var pb = 0; pb < pBtns.length; pb++) {
                    pBtns[pb].classList.toggle('active', pBtns[pb].getAttribute('data-size') === currentPaperSize);
                }
            }
            if (meta.fontFamily && FONT_FAMILIES[meta.fontFamily]) currentFontFamily = meta.fontFamily;
            if (meta.fontSize) currentFontSize = parseInt(meta.fontSize, 10) || 11;
            applyFontStyles();
            if (meta.lineSpacing && LINE_SPACINGS[meta.lineSpacing]) currentLineSpacing = meta.lineSpacing;
            applyLineSpacingStyles(currentLineSpacing);
            if (meta.previewZoom) currentPreviewZoom = meta.previewZoom;
            syncZoomButtonsUI();

            function extractLamps(docKey) {
                return (lampOrder[docKey] || []).map(function (k) {
                    var o = lampStore[docKey][k];
                    return {
                        judul: o.judul, intro: o.intro, outro: o.outro, orientation: o.orientation,
                        tables: o.tablesOrder.map(function (tk) { return o.tablesMap[tk]; })
                    };
                });
            }

            function splitLinesNonEmpty(str) {
                return String(str || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
            }

            // Fallback metadata TQM bila file berasal dari CSV v2.x
            var srcT = Object.keys(tqmM).length > 0 ? tqmM : rukM;
            var hambArr = (tqmM.eval_hambatanKategori || '').split('||').map(function (s) { return s.trim(); }).filter(Boolean);
            var tlPeriods = (tqmM.tl_periodLabels || '').split('||').map(function (s) { return s.trim(); }).filter(Boolean);
            if (tlPeriods.length === 0) tlPeriods = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];

            // Normalisasi panjang slot timeline terhadap jumlah periode
            for (var tli = 0; tli < tlRows.length; tli++) {
                tlRows[tli].planSlots = normalizeBoolSlots(tlRows[tli].planSlots, tlPeriods.length);
                tlRows[tli].actualSlots = normalizeBoolSlots(tlRows[tli].actualSlots, tlPeriods.length);
            }

            state = {
                tqm: {
                    judul: srcT.judul || '', subjudul: srcT.subjudul || '',
                    tanggal: srcT.tanggal || getTodayISO(), penyusun: srcT.penyusun || '',
                    executionMode: tqmM.executionMode === 'tim' ? 'tim' : 'individu',
                    team: {
                        namaTim: tqmM.team_namaTim || 'Tim Perbaikan Mutu',
                        members: teamMembers
                    },
                    showCover: srcT.showCover !== '0', showKop: srcT.showKop !== '0',
                    showPengesahan: srcT.showPengesahan !== '0', showDaftarIsi: srcT.showDaftarIsi !== '0',
                    showRingkasan: srcT.showRingkasan !== '0', showImplSection: tqmM.showImplSection !== '0',
                    showTtdAkhir: srcT.showTtdAkhir !== '0', showTtdDinkes: srcT.showTtdDinkes === '1',
                    babNewPage: srcT.babNewPage !== undefined ? (srcT.babNewPage !== '0') : true,
                    showFooter: srcT.showFooter !== '0',
                    approvals: {
                        tema: tqmM.app_tema !== '0', akar: tqmM.app_akar !== '0',
                        planning: tqmM.app_planning !== '0', evaluasi: tqmM.app_evaluasi !== '0', sdca: tqmM.app_sdca !== '0'
                    },
                    orientasi: {
                        masalah: normalizeOrientation(srcT.orient_masalah || 'landscape'),
                        usg: normalizeOrientation(srcT.orient_usg || 'landscape'),
                        timeline: normalizeOrientation(tqmM.orient_timeline || 'landscape'),
                        akar: normalizeOrientation(srcT.orient_akar || 'landscape'),
                        ngt: normalizeOrientation(tqmM.orient_ngt || 'landscape'),
                        verifikasi: normalizeOrientation(srcT.orient_verifikasi || 'landscape'),
                        solusi: normalizeOrientation(srcT.orient_solusi || 'landscape'),
                        plan5w2h: normalizeOrientation(tqmM.orient_plan5w2h || srcT.orient_plan4w2h || 'landscape'),
                        impl: normalizeOrientation(tqmM.orient_impl || 'landscape'),
                        monev: normalizeOrientation(tqmM.orient_monev || 'landscape'),
                        eval: normalizeOrientation(tqmM.orient_eval || 'landscape'),
                        sdca: normalizeOrientation(tqmM.orient_sdca || 'landscape'),
                        prototype: normalizeOrientation(tqmM.orient_prototype || 'landscape'),
                        meetings: normalizeOrientation(tqmM.orient_meetings || 'landscape')
                    },
                    pendahuluan: {
                        latarBelakang: srcT.latarBelakang || '', tujuan: srcT.tujuan || '',
                        visiRegulasi: srcT.visiRegulasi || '', profilSingkat: srcT.profilSingkat || ''
                    },
                    potensial: pot,
                    identifikasi: ident,
                    usg: { method: srcT.usg_method === 'usg' ? 'usg' : 'usgf', formula: srcT.usg_formula === 'mul' ? 'mul' : 'sum', rows: usgRows },
                    perumusan: {
                        usgTopId: srcT.usgTopId || '', rumusanMasalah: srcT.rumusanMasalah || '',
                        temaPerbaikan: srcT.temaPerbaikan || '', judulPerbaikan: srcT.judulPerbaikan || ''
                    },
                    pqcdsme: {
                        show: tqmM.pq_show !== undefined ? (tqmM.pq_show !== '0') : true,
                        ringkasan: tqmM.pq_ringkasan || '',
                        items: pqItems
                    },
                    timeline: {
                        showPlan: tqmM.tl_showPlan !== undefined ? (tqmM.tl_showPlan !== '0') : true,
                        showRealisasi: tqmM.tl_showRealisasi !== undefined ? (tqmM.tl_showRealisasi !== '0') : true,
                        periodLabels: tlPeriods,
                        ringkasanRealisasi: tqmM.tl_ringkasanRealisasi || '',
                        rows: tlRows
                    },
                    akar: {
                        method: (srcT.akar_method === 'tree' || srcT.akar_method === 'rca') ? srcT.akar_method : 'fishbone',
                        head: srcT.akar_head || '', treeDampak: srcT.akar_treeDampak || '', branches: akarBranches
                    },
                    ngt: {
                        enabled: tqmM.ngt_enabled === '1',
                        pickMode: tqmM.ngt_pickMode === 'custom' ? 'custom' : 'half_n',
                        customCount: parseInt(tqmM.ngt_customCount, 10) || 3,
                        rows: ngtRows,
                        catatan: tqmM.ngt_catatan || ''
                    },
                    verifikasi: {
                        needTest: srcT.verif_needTest !== '0',
                        method: srcT.verif_method === 'korelasi' ? 'korelasi' : 'lapangan',
                        rows: verifRows, kesimpulan: srcT.verif_kesimpulan || ''
                    },
                    solusi: solRows,
                    plan5w2h: p5Rows,
                    initialGoal: {
                        labelIndikator: tqmM.ig_label || srcT.akar_head || 'Indikator Masalah Utama',
                        baselineNum: parseFloat(tqmM.ig_baselineNum) || 0,
                        targetNum: parseFloat(tqmM.ig_targetNum) || 100,
                        unit: tqmM.ig_unit || '%',
                        smart: { s: srcT.smart_s || '', m: srcT.smart_m || '', a: srcT.smart_a || '', r: srcT.smart_r || '', t: srcT.smart_t || '' },
                        smartNarasi: srcT.smartNarasi || ''
                    },
                    implementasi: { ringkasan: tqmM.impl_ringkasan || '', rows: implRows },
                    monitoring: {
                        checklist: monevChk,
                        showChart: tqmM.mon_showChart !== '0',
                        chartType: tqmM.mon_chartType === 'run' ? 'run' : 'control',
                        chartTitle: tqmM.mon_chartTitle || 'Grafik Tren Monitoring Implementasi',
                        chartUnit: tqmM.mon_chartUnit || '%',
                        chartPoints: monevPts,
                        kesimpulan: tqmM.mon_kesimpulan || '',
                        rtl: tqmM.mon_rtl || ''
                    },
                    evaluasi: {
                        intermediate: evalInt,
                        initialGoal: {
                            uraian: tqmM.eval_ig_uraian || tqmM.ig_label || '',
                            sebelum: parseFloat(tqmM.eval_ig_sebelum) || 0,
                            target: parseFloat(tqmM.eval_ig_target) || 0,
                            sesudah: parseFloat(tqmM.eval_ig_sesudah) || 0,
                            satuan: tqmM.eval_ig_satuan || '%',
                            tercapai: tqmM.eval_ig_tercapai !== '0'
                        },
                        statusBerhasil: tqmM.eval_statusBerhasil !== '0',
                        hambatanKategori: hambArr,
                        hambatanDetail: tqmM.eval_hambatanDetail || '',
                        rencanaPerbaikanUlang: tqmM.eval_rencanaPerbaikanUlang || '',
                        kesimpulan: tqmM.eval_kesimpulan || '',
                        dampakPositif: tqmM.eval_dampakPositif || '',
                        peluangPengembangan: tqmM.eval_peluangPengembangan || '',
                        dampakNegatif: tqmM.eval_dampakNegatif || '',
                        upayaMitigasi: tqmM.eval_upayaMitigasi || ''
                    },
                    standarBaru: { pernyataan: tqmM.sdca_pernyataan || '', rows: sdcaRows },
                    prototype: {
                        show: tqmM.proto_show !== undefined ? (tqmM.proto_show !== '0') : true,
                        judul: tqmM.proto_judul || 'DIAGRAM PROTOTYPE IMPROVEMENT — ALUR INOVASI & DAMPAK',
                        inputKondisi: splitLinesNonEmpty(tqmM.proto_inputKondisi),
                        langkahInovasi: protoSteps,
                        outputMutu: splitLinesNonEmpty(tqmM.proto_outputMutu),
                        outcomeDampak: splitLinesNonEmpty(tqmM.proto_outcomeDampak),
                        narasi: tqmM.proto_narasi || ''
                    },
                    teamMeetings: {
                        show: tqmM.mtg_show !== undefined ? (tqmM.mtg_show !== '0') : true,
                        catatan: tqmM.mtg_catatan || '',
                        rows: mtgRows
                    },
                    penutup: srcT.penutup || '',
                    lampirans: extractLamps('tqm')
                },
                ruk: {
                    judul: rukM.judul || '', subjudul: rukM.subjudul || '',
                    tanggal: rukM.tanggal || getTodayISO(), penyusun: rukM.penyusun || '',
                    showCover: rukM.showCover !== '0', showKop: rukM.showKop !== '0',
                    showPengesahan: rukM.showPengesahan !== '0', showDaftarIsi: rukM.showDaftarIsi !== '0',
                    showTtdAkhir: rukM.showTtdAkhir !== '0', showTtdDinkes: rukM.showTtdDinkes === '1',
                    showFooter: rukM.showFooter !== '0',
                    orientasi: normalizeOrientation(rukM.orientasi || rukM.orient_matriks || 'landscape'),
                    pengantar: rukM.pengantar || '',
                    matriks: rukMat,
                    penutup: rukM.penutup || '',
                    lampirans: extractLamps('ruk')
                },
                rpkTahunan: {
                    judul: rpktM.judul || '', subjudul: rpktM.subjudul || '',
                    tanggal: rpktM.tanggal || getTodayISO(), orientasi: normalizeOrientation(rpktM.orientasi || 'landscape'),
                    showCover: rpktM.showCover !== '0', showKop: rpktM.showKop !== '0',
                    showPengesahan: rpktM.showPengesahan !== '0', showDaftarIsi: rpktM.showDaftarIsi !== '0',
                    showRekap: rpktM.showRekap !== '0', showTtdAkhir: rpktM.showTtdAkhir !== '0',
                    showTtdDinkes: rpktM.showTtdDinkes === '1', showFooter: rpktM.showFooter !== '0',
                    pengantar: rpktM.pengantar || '', rows: rpktRows, penutup: rpktM.penutup || '',
                    lampirans: extractLamps('rpkTahunan')
                },
                rpkBulanan: {
                    selectedMonth: parseInt(rpkbM.selectedMonth, 10) || 0,
                    printScope: rpkbM.printScope === 'active_month' ? 'active_month' : 'all_filled',
                    judul: rpkbM.judul || '', tanggal: rpkbM.tanggal || getTodayISO(),
                    orientasi: normalizeOrientation(rpkbM.orientasi || 'landscape'),
                    showCover: rpkbM.showCover !== '0', showKop: rpkbM.showKop !== '0',
                    showPengesahan: rpkbM.showPengesahan !== '0', showDaftarIsi: rpkbM.showDaftarIsi !== '0',
                    showTtdAkhir: rpkbM.showTtdAkhir !== '0', showFooter: rpkbM.showFooter !== '0',
                    monthlyNotes: rpkbNotes, monthsData: rpkbMonths, penutup: rpkbM.penutup || '',
                    lampirans: extractLamps('rpkBulanan')
                },
                perubahanRpk: {
                    selectedMonth: parseInt(perubM.selectedMonth, 10) || 0,
                    revisiKe: perubM.revisiKe || 'Revisi ke-1',
                    judul: perubM.judul || '', tanggal: perubM.tanggal || getTodayISO(),
                    orientasi: normalizeOrientation(perubM.orientasi || 'landscape'),
                    showCover: perubM.showCover !== '0', showKop: perubM.showKop !== '0',
                    showPengesahan: perubM.showPengesahan !== '0', showDaftarIsi: perubM.showDaftarIsi !== '0',
                    showRekapBiaya: perubM.showRekapBiaya !== '0', showTtdAkhir: perubM.showTtdAkhir !== '0',
                    showTtdDinkes: perubM.showTtdDinkes === '1', showFooter: perubM.showFooter !== '0',
                    dasar: perubM.dasar || '', monthsData: perubMonths, penutup: perubM.penutup || '',
                    lampirans: extractLamps('perubahanRpk')
                }
            };

            loadAllFormsFromState();
            var allowedModes = ['tqm_analisis', 'tqm_impl', 'ruk', 'rpk_tahunan', 'rpk_bulanan', 'perubahan_rpk'];
            var nextMode = (meta.docMode && allowedModes.indexOf(meta.docMode) >= 0) ? meta.docMode : 'tqm_analisis';
            setDocMode(nextMode);
        } catch (err) {
            alert('Gagal membaca berkas CSV: ' + err.message);
        }
    };
    reader.readAsText(file, 'UTF-8');
    event.target.value = '';
}
