// ==========================================================================
// KAP & KAK Akreditasi Puskesmas Builder Pro v1.2 by Anwar Hidayat
// Modul 2/4: Sinkronisasi Form Sidebar, Builder Bagian/Sub-Bagian, Tabel,
//            Modul Jadwal (Gantt/Detail), Modul RAB, & Multi-Lampiran
//            (Terintegrasi Penyorotan Fokus Otomatis ke Area Preview)
// ==========================================================================

// ==========================================================================
// SINKRONISASI FORM SIDEBAR & PRESET LENGKAP
// ==========================================================================

function loadKAFormFromState() {
    var ka = getActiveKA();
    var isKAK = (currentDocMode === 'kak');

    syncSlotSectionOrientationsFromModules(ka);

    document.getElementById('panelKAHeader').innerHTML = isKAK
        ? '<i class="fa-solid fa-list-check"></i> Konten Kerangka Acuan Kegiatan (KAK)'
        : '<i class="fa-solid fa-layer-group"></i> Konten Kerangka Acuan Program (KAP)';

    document.getElementById('lblKAJudul').textContent = isKAK
        ? 'Judul Kerangka Acuan Kegiatan (KAK)'
        : 'Judul Kerangka Acuan Program (KAP)';

    document.getElementById('lblKASubjudul').textContent = isKAK
        ? 'Program Induk (KAP) / Klaster ILP'
        : 'Klaster ILP / Unit Kerja / Ruang Lingkup Program';

    document.getElementById('lblKANomor').textContent =
        'Pengaturan Nomor ' + ka.shortKind + ' (Default: 400.7/{no}/430.9.3.15/' + getDefaultYear() + ')';

    var presetHtml = '';
    if (!isKAK) {
        presetHtml =
            '<button type="button" class="btn btn-sm btn-outline" style="width:auto;" onclick="applyKAPreset(\'kap-mutu\')"><i class="fa-solid fa-shield-halved"></i> Preset KAP Mutu (PMKP)</button>' +
            '<button type="button" class="btn btn-sm btn-outline" style="width:auto;" onclick="applyKAPreset(\'kap-ilp-k2\')"><i class="fa-solid fa-heart-pulse"></i> Preset KAP Klaster ILP (Ibu, Anak &amp; Remaja)</button>';
    } else {
        presetHtml =
            '<button type="button" class="btn btn-sm btn-outline" style="width:auto;" onclick="applyKAPreset(\'kak-audit\')"><i class="fa-solid fa-magnifying-glass-chart"></i> Preset Kegiatan Mutu (Audit Internal)</button>' +
            '<button type="button" class="btn btn-sm btn-outline" style="width:auto;" onclick="applyKAPreset(\'kak-ilp-kih\')"><i class="fa-solid fa-person-pregnant"></i> Preset Kegiatan ILP (Kelas Ibu Hamil)</button>';
    }
    document.getElementById('kaPresetBar').innerHTML = presetHtml;

    document.getElementById('kaJudul').value = ka.judul || '';
    document.getElementById('kaSubjudul').value = ka.subjudul || '';
    document.getElementById('kaKodeDepan').value = ka.kodeDepan || '';
    document.getElementById('kaNoUrut').value = ka.noUrut || '';
    document.getElementById('kaKodeUnit').value = ka.kodeUnit || '';
    document.getElementById('kaTahun').value = ka.tahun || '';
    document.getElementById('kaNomorLengkap').value = ka.nomorLengkap || assembleNomor(ka.kodeDepan, ka.noUrut, ka.kodeUnit, ka.tahun);
    document.getElementById('kaTahunAnggaran').value = ka.tahunAnggaran || getDefaultYear();
    document.getElementById('kaTanggal').value = ka.tanggal || getTodayISO();
    document.getElementById('kaKlaster').value = ka.klaster || '';
    document.getElementById('kaSumberDana').value = ka.sumberDana || '';
    document.getElementById('kaPenyusun').value = ka.penyusun || '';
    document.getElementById('kaJabatanPenyusun').value = ka.jabatanPenyusun || '';
    document.getElementById('kaNamaPenyusun').value = ka.namaPenyusun || '';
    document.getElementById('kaNipPenyusun').value = ka.nipPenyusun || '';

    document.getElementById('kaHeadingStyle').value = ka.headingStyle || 'huruf';
    document.getElementById('kaShowCover').checked = !!ka.showCover;
    document.getElementById('kaShowKop').checked = !!ka.showKop;
    document.getElementById('kaShowPengesahan').checked = !!ka.showPengesahan;
    document.getElementById('kaShowDaftarIsi').checked = !!ka.showDaftarIsi;
    document.getElementById('kaShowRingkasan').checked = !!ka.showRingkasan;
    document.getElementById('kaShowTtdAkhir').checked = !!ka.showTtdAkhir;
    document.getElementById('kaBabNewPage').checked = !!ka.babNewPage;
    document.getElementById('kaShowFooter').checked = !!ka.showFooter;

    var rk = ka.ringkasan || {};
    document.getElementById('kaSumWhy').value = rk.why || '';
    document.getElementById('kaSumWhatOutput').value = rk.whatOutput || '';
    document.getElementById('kaSumWho').value = rk.who || '';
    document.getElementById('kaSumWhom').value = rk.whom || '';
    document.getElementById('kaSumWhen').value = rk.when || '';
    document.getElementById('kaSumWhere').value = rk.where || '';
    document.getElementById('kaSumHow').value = rk.how || '';
    document.getElementById('kaSumBudget').value = rk.budget || '';

    document.getElementById('kaUseJadwalModule').checked = !!(ka.jadwalModule && ka.jadwalModule.enabled);
    document.getElementById('kaJadwalMode').value = (ka.jadwalModule && ka.jadwalModule.mode) || 'gantt12';
    document.getElementById('kaJadwalOrient').value = normalizeOrientation(ka.jadwalModule && ka.jadwalModule.orientation, false);
    document.getElementById('kaJadwalJudul').value = (ka.jadwalModule && ka.jadwalModule.judul) || '';

    document.getElementById('kaUseRabModule').checked = !!(ka.rabModule && ka.rabModule.enabled);
    document.getElementById('kaRabOrient').value = normalizeOrientation(ka.rabModule && ka.rabModule.orientation, false);
    document.getElementById('kaRabJudul').value = (ka.rabModule && ka.rabModule.judul) || '';
    document.getElementById('kaRabCatatan').value = (ka.rabModule && ka.rabModule.catatan) || '';

    toggleKAExtraSections();
    renderKASectionsBuilder();
    renderJadwalRowsBuilder();
    renderRabRowsBuilder();
    renderKALampiransBuilder();
    updateRabGrandTotalDisplay();
}

function syncSlotSectionOrientationsFromModules(ka) {
    var secs = ka.sections || [];
    for (var i = 0; i < secs.length; i++) {
        if (secs[i].role === 'jadwal' && ka.jadwalModule && ka.jadwalModule.enabled) {
            secs[i].orientation = normalizeOrientation(ka.jadwalModule.orientation, false);
        } else if (secs[i].role === 'rab' && ka.rabModule && ka.rabModule.enabled) {
            secs[i].orientation = normalizeOrientation(ka.rabModule.orientation, false);
        }
    }
}

function toggleKAExtraSections() {
    var ka = getActiveKA();
    document.getElementById('kaRingkasanWrap').style.display = ka.showRingkasan ? 'block' : 'none';
    document.getElementById('kaJadwalModuleWrap').style.display = (ka.jadwalModule && ka.jadwalModule.enabled) ? 'block' : 'none';
    document.getElementById('kaRabModuleWrap').style.display = (ka.rabModule && ka.rabModule.enabled) ? 'block' : 'none';
}

function syncNomorKAFromParts() {
    var ka = getActiveKA();
    ka.kodeDepan = document.getElementById('kaKodeDepan').value;
    ka.noUrut = document.getElementById('kaNoUrut').value;
    ka.kodeUnit = document.getElementById('kaKodeUnit').value;
    ka.tahun = document.getElementById('kaTahun').value;
    ka.isManualNomor = false;
    ka.nomorLengkap = assembleNomor(ka.kodeDepan, ka.noUrut, ka.kodeUnit, ka.tahun);
    document.getElementById('kaNomorLengkap').value = ka.nomorLengkap;
    updatePreview('kop-cover');
}

function onManualNomorKAInput() {
    var ka = getActiveKA();
    ka.isManualNomor = true;
    ka.nomorLengkap = document.getElementById('kaNomorLengkap').value;
    updatePreview('kop-cover');
}

function resetNomorKAAuto() {
    var ka = getActiveKA();
    if (!(ka.tahun || '').trim()) ka.tahun = getDefaultYear();
    document.getElementById('kaTahun').value = ka.tahun;
    syncNomorKAFromParts();
}

function applyKAPreset(presetName) {
    if (!confirm('Muat preset lengkap ini? Judul, Ringkasan Eksekutif, seluruh Bagian/Isi, Jadwal, RAB, dan Lampiran akan diganti sesuai preset.')) return;
    var ka = getActiveKA();
    var data = null;

    if (presetName === 'kap-mutu') data = buildPresetKAPMutu();
    else if (presetName === 'kap-ilp-k2') data = buildPresetKAPIlpKlaster2();
    else if (presetName === 'kak-audit') data = buildPresetKAKAuditInternal();
    else if (presetName === 'kak-ilp-kih') data = buildPresetKAKIlpKelasBumil();
    if (!data) return;

    ka.judul = data.judul;
    ka.subjudul = data.subjudul;
    ka.klaster = data.klaster;
    ka.sumberDana = data.sumberDana;
    ka.penyusun = data.penyusun;
    ka.jabatanPenyusun = data.jabatanPenyusun;
    ka.ringkasan = data.ringkasan;
    ka.sections = data.sections;
    ka.jadwalModule = data.jadwalModule;
    ka.rabModule = data.rabModule;
    ka.lampirans = data.lampirans;

    loadKAFormFromState();
    updatePreview('kop-cover');
}

// ==========================================================================
// HELPER UNIVERSAL BUILDER TABEL DINAMIS (BAGIAN, SUB-BAGIAN, & LAMPIRAN)
// ==========================================================================

function resolveTableArray(scope, a, b) {
    var ka = getActiveKA();
    if (scope === 'kasect') {
        var sec = ka.sections[a];
        if (!sec) return null;
        if (!sec.tables) sec.tables = [];
        return sec.tables;
    }
    if (scope === 'kasub') {
        var sec2 = ka.sections[a];
        if (!sec2 || !sec2.subs || !sec2.subs[b]) return null;
        if (!sec2.subs[b].tables) sec2.subs[b].tables = [];
        return sec2.subs[b].tables;
    }
    if (scope === 'kalamp') {
        var lp = ka.lampirans[a];
        if (!lp) return null;
        if (!lp.tables) lp.tables = [];
        return lp.tables;
    }
    return null;
}

function getDynamicTableFocusTarget(scope, a, b, tIdx) {
    if (scope === 'kasect') return 'sec-tbl-' + a + '-' + tIdx;
    if (scope === 'kasub') return 'sub-tbl-' + a + '-' + b + '-' + tIdx;
    if (scope === 'kalamp') return 'lamp-tbl-' + a + '-' + tIdx;
    return null;
}

function getDynamicParentFocusTarget(scope, a, b) {
    if (scope === 'kasect') return 'sec-' + a;
    if (scope === 'kasub') return 'sub-' + a + '-' + b;
    if (scope === 'kalamp') return 'lamp-' + a;
    return null;
}

function rerenderScopeBuilder(scope) {
    if (scope === 'kasect' || scope === 'kasub') renderKASectionsBuilder();
    else if (scope === 'kalamp') renderKALampiransBuilder();
}

function addDynamicTable(scope, a, b) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr) return;
    var defaultCols = ['No', 'Uraian', 'Target / Output', 'Keterangan'];
    var emptyRow = defaultCols.map(function (_, idx) { return idx === 0 ? '1' : ''; });
    arr.push({ judul: '', cols: defaultCols, rows: [emptyRow] });
    rerenderScopeBuilder(scope);
    updatePreview(getDynamicTableFocusTarget(scope, a, b, arr.length - 1));
}

function removeDynamicTable(scope, a, b, tIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr) return;
    arr.splice(tIdx, 1);
    rerenderScopeBuilder(scope);
    updatePreview(getDynamicParentFocusTarget(scope, a, b));
}

function updateDynamicTableTitle(scope, a, b, tIdx, val) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    arr[tIdx].judul = val;
    updatePreview(getDynamicTableFocusTarget(scope, a, b, tIdx));
}

function addDynamicTableCol(scope, a, b, tIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    var tbl = arr[tIdx];
    tbl.cols.push('Kolom ' + (tbl.cols.length + 1));
    for (var r = 0; r < tbl.rows.length; r++) tbl.rows[r].push('');
    rerenderScopeBuilder(scope);
    updatePreview(getDynamicTableFocusTarget(scope, a, b, tIdx));
}

function removeDynamicTableCol(scope, a, b, tIdx, cIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    var tbl = arr[tIdx];
    if (tbl.cols.length <= 1) {
        alert('Minimal harus ada 1 kolom dalam tabel.');
        return;
    }
    tbl.cols.splice(cIdx, 1);
    for (var r = 0; r < tbl.rows.length; r++) tbl.rows[r].splice(cIdx, 1);
    rerenderScopeBuilder(scope);
    updatePreview(getDynamicTableFocusTarget(scope, a, b, tIdx));
}

function updateDynamicTableColName(scope, a, b, tIdx, cIdx, val) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    arr[tIdx].cols[cIdx] = val;
    updatePreview(getDynamicTableFocusTarget(scope, a, b, tIdx));
}

function addDynamicTableRow(scope, a, b, tIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    var tbl = arr[tIdx];
    var newRow = tbl.cols.map(function (_, idx) { return idx === 0 ? String(tbl.rows.length + 1) : ''; });
    tbl.rows.push(newRow);
    rerenderScopeBuilder(scope);
    updatePreview(getDynamicTableFocusTarget(scope, a, b, tIdx));
}

function removeDynamicTableRow(scope, a, b, tIdx, rIdx) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx]) return;
    arr[tIdx].rows.splice(rIdx, 1);
    rerenderScopeBuilder(scope);
    updatePreview(getDynamicTableFocusTarget(scope, a, b, tIdx));
}

function updateDynamicTableCell(scope, a, b, tIdx, rIdx, cIdx, val) {
    var arr = resolveTableArray(scope, a, b);
    if (!arr || !arr[tIdx] || !arr[tIdx].rows[rIdx]) return;
    arr[tIdx].rows[rIdx][cIdx] = val;
    updatePreview(getDynamicTableFocusTarget(scope, a, b, tIdx));
}

function renderDynamicTablesHtml(scope, a, b, tables) {
    if (!tables || tables.length === 0) return '';
    var html = '';
    for (var t = 0; t < tables.length; t++) {
        var tbl = tables[t];
        var cols = tbl.cols || [];
        var rows = tbl.rows || [];
        var tblTarget = getDynamicTableFocusTarget(scope, a, b, t);

        html += '<div class="tbl-builder-card" data-focus-target="' + escapeHtml(tblTarget) + '">';
        html += '<div class="builder-item-header" style="margin-bottom:5px;">';
        html += '<span style="color:#0369a1;"><i class="fa-solid fa-table"></i> Tabel #' + (t + 1) + ' (' + cols.length + ' Kolom &times; ' + rows.length + ' Baris)</span>';
        html += '<div class="builder-actions">';
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:auto;" onclick="addDynamicTableCol(\'' + scope + '\',' + a + ',' + b + ',' + t + ')" title="Tambah Kolom"><i class="fa-solid fa-plus"></i> Kolom</button>';
        html += '<button type="button" class="btn btn-xs btn-primary" style="width:auto;" onclick="addDynamicTableRow(\'' + scope + '\',' + a + ',' + b + ',' + t + ')" title="Tambah Baris"><i class="fa-solid fa-plus"></i> Baris</button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeDynamicTable(\'' + scope + '\',' + a + ',' + b + ',' + t + ')" title="Hapus Tabel"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<input type="text" data-focus-target="' + escapeHtml(tblTarget) + '" value="' + escapeHtml(tbl.judul || '') + '" placeholder="Judul / Keterangan Tabel (Opsional)..." oninput="updateDynamicTableTitle(\'' + scope + '\',' + a + ',' + b + ',' + t + ',this.value)">';

        html += '<div class="tbl-builder-scroll"><table class="tbl-editor-grid"><thead><tr>';
        for (var c = 0; c < cols.length; c++) {
            html += '<th><div class="tbl-col-head-wrap">' +
                '<input type="text" data-focus-target="' + escapeHtml(tblTarget) + '" value="' + escapeHtml(cols[c]) + '" placeholder="Kolom" oninput="updateDynamicTableColName(\'' + scope + '\',' + a + ',' + b + ',' + t + ',' + c + ',this.value)">' +
                '<button type="button" class="btn btn-xs btn-danger" title="Hapus Kolom" onclick="removeDynamicTableCol(\'' + scope + '\',' + a + ',' + b + ',' + t + ',' + c + ')"><i class="fa-solid fa-xmark"></i></button>' +
                '</div></th>';
        }
        html += '<th style="width:28px; text-align:center;">Aksi</th></tr></thead><tbody>';

        for (var r = 0; r < rows.length; r++) {
            html += '<tr>';
            for (var c2 = 0; c2 < cols.length; c2++) {
                var cellVal = (rows[r] && rows[r][c2] !== undefined) ? rows[r][c2] : '';
                html += '<td><textarea rows="2" data-focus-target="' + escapeHtml(tblTarget) + '" style="padding:3px 5px; font-size:0.73rem; border:1px solid #cbd5e1; border-radius:4px; min-width:85px; resize:vertical;" oninput="updateDynamicTableCell(\'' + scope + '\',' + a + ',' + b + ',' + t + ',' + r + ',' + c2 + ',this.value)">' + escapeHtml(cellVal) + '</textarea></td>';
            }
            html += '<td style="text-align:center;"><button type="button" class="btn btn-xs btn-danger" title="Hapus Baris" onclick="removeDynamicTableRow(\'' + scope + '\',' + a + ',' + b + ',' + t + ',' + r + ')"><i class="fa-solid fa-trash"></i></button></td>';
            html += '</tr>';
        }
        html += '</tbody></table></div></div>';
    }
    return html;
}

// ==========================================================================
// BUILDER SISTEMATIKA BAGIAN & SUB-BAGIAN (SINKRON ORIENTASI + FOKUS PREVIEW)
// ==========================================================================

function formatSectionPrefix(idx, style) {
    if (style === 'romawi') return getRoman(idx) + '.';
    if (style === 'bab') return 'BAB ' + getRoman(idx);
    return getUpperAlpha(idx) + '.';
}

function formatSubPrefix(subIdx, style) {
    if (style === 'huruf') return (subIdx + 1) + '.';
    return getUpperAlpha(subIdx) + '.';
}

function setKASectionOrientation(secIdx, val) {
    var ka = getActiveKA();
    var sec = ka.sections[secIdx];
    if (!sec) return;
    var orient = normalizeOrientation(val, false);
    sec.orientation = orient;

    if (sec.role === 'jadwal' && ka.jadwalModule) {
        ka.jadwalModule.orientation = orient;
        var jSel = document.getElementById('kaJadwalOrient');
        if (jSel) jSel.value = orient;
    } else if (sec.role === 'rab' && ka.rabModule) {
        ka.rabModule.orientation = orient;
        var rSel = document.getElementById('kaRabOrient');
        if (rSel) rSel.value = orient;
    }

    renderKASectionsBuilder();
    updatePreview('sec-' + secIdx);
}

function setKASectionRole(secIdx, val) {
    var ka = getActiveKA();
    if (!ka.sections[secIdx]) return;
    if (val === 'jadwal' || val === 'rab') {
        for (var i = 0; i < ka.sections.length; i++) {
            if (i !== secIdx && ka.sections[i].role === val) ka.sections[i].role = 'normal';
        }
    }
    ka.sections[secIdx].role = val;
    syncSlotSectionOrientationsFromModules(ka);
    renderKASectionsBuilder();
    updatePreview('sec-' + secIdx);
}

function setKASubOrientation(secIdx, subIdx, val) {
    var sec = getActiveKA().sections[secIdx];
    if (!sec || !sec.subs || !sec.subs[subIdx]) return;
    sec.subs[subIdx].orientation = normalizeOrientation(val, true);
    renderKASectionsBuilder();
    updatePreview('sub-' + secIdx + '-' + subIdx);
}

function addKASection() {
    var secs = getActiveKA().sections;
    secs.push({
        judul: 'BAGIAN BARU',
        intro: '',
        orientation: 'portrait',
        role: 'normal',
        tables: [],
        subs: []
    });
    renderKASectionsBuilder();
    updatePreview('sec-' + (secs.length - 1));
}

function removeKASection(idx) {
    if (!confirm('Hapus bagian ini beserta seluruh sub-bagiannya?')) return;
    var secs = getActiveKA().sections;
    secs.splice(idx, 1);
    renderKASectionsBuilder();
    var nextTarget = secs.length > 0 ? ('sec-' + Math.min(idx, secs.length - 1)) : 'kop-naskah';
    updatePreview(nextTarget);
}

function moveKASection(idx, delta) {
    var arr = getActiveKA().sections;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    renderKASectionsBuilder();
    updatePreview('sec-' + target);
}

function addKASub(secIdx) {
    var sec = getActiveKA().sections[secIdx];
    if (!sec.subs) sec.subs = [];
    sec.subs.push({ judul: 'Sub-Bagian Baru', isi: '', orientation: 'inherit', tables: [] });
    renderKASectionsBuilder();
    updatePreview('sub-' + secIdx + '-' + (sec.subs.length - 1));
}

function removeKASub(secIdx, subIdx) {
    var sec = getActiveKA().sections[secIdx];
    if (!sec || !sec.subs) return;
    sec.subs.splice(subIdx, 1);
    renderKASectionsBuilder();
    var nextTarget = sec.subs.length > 0
        ? ('sub-' + secIdx + '-' + Math.min(subIdx, sec.subs.length - 1))
        : ('sec-' + secIdx);
    updatePreview(nextTarget);
}

function renderKASectionsBuilder() {
    var el = document.getElementById('kaSectionsContainer');
    if (!el) return;
    var ka = getActiveKA();
    var sections = ka.sections || [];
    var hStyle = ka.headingStyle || 'huruf';
    var html = '';

    for (var i = 0; i < sections.length; i++) {
        var sec = sections[i];
        if (!sec.tables) sec.tables = [];
        if (!sec.subs) sec.subs = [];
        var secOrient = normalizeOrientation(sec.orientation, false);
        var role = sec.role || 'normal';
        var secTarget = 'sec-' + i;
        var badgeHtml = '';
        if (role === 'jadwal') badgeHtml = ' <span class="section-auto-badge"><i class="fa-solid fa-calendar-days"></i> Slot Matriks Jadwal</span>';
        else if (role === 'rab') badgeHtml = ' <span class="section-auto-badge"><i class="fa-solid fa-coins"></i> Slot Tabel RAB</span>';

        html += '<div class="builder-item" data-focus-target="' + secTarget + '">';
        html += '<div class="builder-item-header">';
        html += '<span>' + escapeHtml(formatSectionPrefix(i, hStyle)) + badgeHtml + '</span>';
        html += '<div class="builder-actions">';
        html += '<select class="orient-select' + (secOrient === 'landscape' ? ' is-land' : '') + '" data-focus-target="' + secTarget + '" title="Orientasi Halaman Bagian &amp; Tabelnya" onchange="setKASectionOrientation(' + i + ',this.value)">' +
            '<option value="portrait"' + (secOrient === 'portrait' ? ' selected' : '') + '>Portrait</option>' +
            '<option value="landscape"' + (secOrient === 'landscape' ? ' selected' : '') + '>Landscape</option>' +
            '</select>';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveKASection(' + i + ',-1)" title="Geser ke Atas"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < sections.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveKASection(' + i + ',1)" title="Geser ke Bawah"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeKASection(' + i + ')" title="Hapus Bagian"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-row" style="margin-bottom:6px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Judul Bagian</label>' +
            '<input type="text" data-focus-target="' + secTarget + '" value="' + escapeHtml(sec.judul || '') + '" oninput="getActiveKA().sections[' + i + '].judul=this.value; updatePreview(\'' + secTarget + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sisipan Modul Otomatis</label>' +
            '<select data-focus-target="' + secTarget + '" onchange="setKASectionRole(' + i + ',this.value)">' +
                '<option value="normal"' + (role === 'normal' ? ' selected' : '') + '>Bagian Normal</option>' +
                '<option value="jadwal"' + (role === 'jadwal' ? ' selected' : '') + '>Sisipkan Matriks Jadwal</option>' +
                '<option value="rab"' + (role === 'rab' ? ' selected' : '') + '>Sisipkan Tabel RAB</option>' +
            '</select></div>' +
        '</div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Isi / Narasi Bagian</label>' +
            '<textarea rows="3" data-focus-target="' + secTarget + '" placeholder="Tulis paragraf atau daftar bernomor (1. , a. , - )..." oninput="getActiveKA().sections[' + i + '].intro=this.value; updatePreview(\'' + secTarget + '\')">' + escapeHtml(sec.intro || '') + '</textarea></div>';

        html += renderDynamicTablesHtml('kasect', i, 0, sec.tables);

        html += '<button type="button" class="btn btn-xs btn-outline" style="width:100%; margin-top:4px; margin-bottom:5px;" onclick="addDynamicTable(\'kasect\',' + i + ',0)">' +
            '<i class="fa-solid fa-table"></i> + Tambah Tabel di Bagian ' + escapeHtml(formatSectionPrefix(i, hStyle)) + '</button>';

        for (var s = 0; s < sec.subs.length; s++) {
            var sub = sec.subs[s];
            if (!sub.tables) sub.tables = [];
            var subOrient = normalizeOrientation(sub.orientation, true);
            var effOrient = (subOrient === 'inherit') ? secOrient : subOrient;
            var subLbl = formatSubPrefix(s, hStyle);
            var subTarget = 'sub-' + i + '-' + s;

            html += '<div class="subchapter-box" data-focus-target="' + subTarget + '">';
            html += '<div class="builder-item-header" style="margin-bottom:5px;">';
            html += '<span style="color:#1d4ed8;">Sub-Bagian ' + escapeHtml(subLbl) + '</span>';
            html += '<div class="builder-actions">';
            html += '<select class="orient-select' + (effOrient === 'landscape' ? ' is-land' : '') + '" data-focus-target="' + subTarget + '" title="Orientasi Sub-Bagian &amp; Tabelnya" onchange="setKASubOrientation(' + i + ',' + s + ',this.value)">' +
                '<option value="inherit"' + (subOrient === 'inherit' ? ' selected' : '') + '>Ikuti Bagian (' + (secOrient === 'landscape' ? 'L' : 'P') + ')</option>' +
                '<option value="portrait"' + (subOrient === 'portrait' ? ' selected' : '') + '>Portrait</option>' +
                '<option value="landscape"' + (subOrient === 'landscape' ? ' selected' : '') + '>Landscape</option>' +
                '</select>';
            html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeKASub(' + i + ',' + s + ')" title="Hapus Sub-Bagian"><i class="fa-solid fa-xmark"></i></button>';
            html += '</div></div>';

            html += '<div class="form-group" style="margin-bottom:5px;"><label>Judul Sub-Bagian</label>' +
                '<input type="text" data-focus-target="' + subTarget + '" value="' + escapeHtml(sub.judul || '') + '" oninput="getActiveKA().sections[' + i + '].subs[' + s + '].judul=this.value; updatePreview(\'' + subTarget + '\')"></div>';
            html += '<div class="form-group" style="margin-bottom:4px;"><label>Isi Sub-Bagian</label>' +
                '<textarea rows="3" data-focus-target="' + subTarget + '" oninput="getActiveKA().sections[' + i + '].subs[' + s + '].isi=this.value; updatePreview(\'' + subTarget + '\')">' + escapeHtml(sub.isi || '') + '</textarea></div>';

            html += renderDynamicTablesHtml('kasub', i, s, sub.tables);

            html += '<button type="button" class="btn btn-xs btn-outline" style="width:100%; margin-top:5px;" onclick="addDynamicTable(\'kasub\',' + i + ',' + s + ')">' +
                '<i class="fa-solid fa-table"></i> + Tambah Tabel di Sub-Bagian ' + escapeHtml(subLbl) + '</button>';
            html += '</div>';
        }

        html += '<button type="button" class="btn btn-xs btn-ghost" style="width:100%; margin-top:7px;" onclick="addKASub(' + i + ')">' +
            '<i class="fa-solid fa-plus"></i> Tambah Sub-Bagian</button>';
        html += '</div>';
    }

    el.innerHTML = html;
}

// ==========================================================================
// BUILDER MODUL 1: MATRIKS JADWAL (GANTT 12 BULAN & DETAIL OPERASIONAL)
// ==========================================================================

function setJadwalMode(mode) {
    var jm = getActiveKA().jadwalModule;
    jm.mode = (mode === 'detail') ? 'detail' : 'gantt12';
    renderJadwalRowsBuilder();
    updatePreview('modul-jadwal');
}

function setJadwalOrientation(val) {
    var ka = getActiveKA();
    var orient = normalizeOrientation(val, false);
    ka.jadwalModule.orientation = orient;
    for (var i = 0; i < ka.sections.length; i++) {
        if (ka.sections[i].role === 'jadwal') ka.sections[i].orientation = orient;
    }
    renderKASectionsBuilder();
    updatePreview('modul-jadwal');
}

function addJadwalRow() {
    var jm = getActiveKA().jadwalModule;
    jm.rows.push({
        kegiatan: '',
        sasaran: '',
        pelaksana: '',
        lokasi: '',
        frekuensi: '1 Kali',
        tanggalWaktu: '',
        months: [false,false,false,false,false,false,false,false,false,false,false,false],
        output: ''
    });
    renderJadwalRowsBuilder();
    updatePreview('modul-jadwal-row-' + (jm.rows.length - 1));
}

function removeJadwalRow(idx) {
    var arr = getActiveKA().jadwalModule.rows;
    arr.splice(idx, 1);
    renderJadwalRowsBuilder();
    updatePreview(arr.length > 0 ? ('modul-jadwal-row-' + Math.min(idx, arr.length - 1)) : 'modul-jadwal');
}

function moveJadwalRow(idx, delta) {
    var arr = getActiveKA().jadwalModule.rows;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    renderJadwalRowsBuilder();
    updatePreview('modul-jadwal-row-' + target);
}

function toggleGanttMonth(rowIdx, mIdx, checked) {
    var row = getActiveKA().jadwalModule.rows[rowIdx];
    if (!row) return;
    if (!row.months || row.months.length !== 12) {
        row.months = [false,false,false,false,false,false,false,false,false,false,false,false];
    }
    row.months[mIdx] = !!checked;
    var pill = document.getElementById('ganttPill_' + rowIdx + '_' + mIdx);
    if (pill) pill.classList.toggle('checked', !!checked);
    updatePreview('modul-jadwal-row-' + rowIdx);
}

function renderJadwalRowsBuilder() {
    var el = document.getElementById('kaJadwalRowsContainer');
    if (!el) return;
    var jm = getActiveKA().jadwalModule;
    var rows = (jm && jm.rows) ? jm.rows : [];
    var isGantt = (!jm || jm.mode !== 'detail');

    if (rows.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic; margin-bottom:6px;">Belum ada baris jadwal. Klik "+ Tambah Baris Jadwal Kegiatan".</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var rowTarget = 'modul-jadwal-row-' + i;
        if (!row.months || row.months.length !== 12) {
            row.months = [false,false,false,false,false,false,false,false,false,false,false,false];
        }

        html += '<div class="jadwal-row-card" data-focus-target="' + rowTarget + '">';
        html += '<div class="builder-item-header" style="margin-bottom:5px;">';
        html += '<span>Jadwal #' + (i + 1) + '</span>';
        html += '<div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveJadwalRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < rows.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveJadwalRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeJadwalRow(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Kegiatan / Tahapan</label>' +
            '<input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(row.kegiatan || '') + '" placeholder="Nama kegiatan..." oninput="getActiveKA().jadwalModule.rows[' + i + '].kegiatan=this.value; updatePreview(\'' + rowTarget + '\')"></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sasaran &amp; Jumlah</label>' +
            '<input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(row.sasaran || '') + '" placeholder="Mis. 5 Klaster / 30 Org" oninput="getActiveKA().jadwalModule.rows[' + i + '].sasaran=this.value; updatePreview(\'' + rowTarget + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Pelaksana / PJ</label>' +
            '<input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(row.pelaksana || '') + '" placeholder="Mis. Tim Mutu" oninput="getActiveKA().jadwalModule.rows[' + i + '].pelaksana=this.value; updatePreview(\'' + rowTarget + '\')"></div>' +
        '</div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Lokasi / Tempat</label>' +
            '<input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(row.lokasi || '') + '" placeholder="Mis. Aula / Semua Unit" oninput="getActiveKA().jadwalModule.rows[' + i + '].lokasi=this.value; updatePreview(\'' + rowTarget + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>' + (isGantt ? 'Frekuensi' : 'Hari, Tanggal &amp; Jam') + '</label>' +
            (isGantt
                ? '<input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(row.frekuensi || '') + '" placeholder="Mis. 12 Kali/Thn" oninput="getActiveKA().jadwalModule.rows[' + i + '].frekuensi=this.value; updatePreview(\'' + rowTarget + '\')">'
                : '<textarea rows="2" data-focus-target="' + rowTarget + '" placeholder="Senin, 18 Mei... 08.00 WIB" oninput="getActiveKA().jadwalModule.rows[' + i + '].tanggalWaktu=this.value; updatePreview(\'' + rowTarget + '\')">' + escapeHtml(row.tanggalWaktu || '') + '</textarea>'
            ) +
            '</div>' +
        '</div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Output / Hasil yang Dicapai</label>' +
            '<input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(row.output || '') + '" placeholder="Mis. 12 Laporan INM tervalidasi" oninput="getActiveKA().jadwalModule.rows[' + i + '].output=this.value; updatePreview(\'' + rowTarget + '\')"></div>';

        if (isGantt) {
            html += '<label style="font-size:0.72rem; font-weight:600; color:#334155;">Bulan Pelaksanaan (Centang):</label>';
            html += '<div class="gantt-month-grid">';
            for (var m = 0; m < 12; m++) {
                var chk = !!row.months[m];
                html += '<label id="ganttPill_' + i + '_' + m + '" class="gantt-month-pill' + (chk ? ' checked' : '') + '">' +
                    '<input type="checkbox" data-focus-target="' + rowTarget + '"' + (chk ? ' checked' : '') + ' onchange="toggleGanttMonth(' + i + ',' + m + ',this.checked)">' +
                    '<span>' + MONTH_SHORT[m] + '</span></label>';
            }
            html += '</div>';
        }

        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// BUILDER MODUL 2: RENCANA ANGGARAN BIAYA (RAB) OTOMATIS
// ==========================================================================

function setRabOrientation(val) {
    var ka = getActiveKA();
    var orient = normalizeOrientation(val, false);
    ka.rabModule.orientation = orient;
    for (var i = 0; i < ka.sections.length; i++) {
        if (ka.sections[i].role === 'rab') ka.sections[i].orientation = orient;
    }
    renderKASectionsBuilder();
    updatePreview('modul-rab');
}

function computeRabRowTotal(row) {
    var vol = parseFloat(row.volume) || 0;
    var frek = parseFloat(row.frekuensi) || 0;
    var hrg = parseFloat(row.hargaSatuan) || 0;
    return Math.round(vol * frek * hrg);
}

function computeRabGrandTotal(ka) {
    var rows = (ka.rabModule && ka.rabModule.rows) ? ka.rabModule.rows : [];
    var sum = 0;
    for (var i = 0; i < rows.length; i++) sum += computeRabRowTotal(rows[i]);
    return sum;
}

function updateRabGrandTotalDisplay() {
    var el = document.getElementById('kaRabGrandTotalDisplay');
    if (el) el.value = formatRupiah(computeRabGrandTotal(getActiveKA()));
}

function syncRabTotalToRingkasan(silentFocus) {
    var ka = getActiveKA();
    var total = computeRabGrandTotal(ka);
    var sumber = (ka.sumberDana || 'BLUD / BOK').trim();
    var txt = 'Total ' + formatRupiah(total) + ' (' + terbilangAngka(total) + ' Rupiah) bersumber dari ' + sumber + ' Tahun Anggaran ' + (ka.tahunAnggaran || getDefaultYear()) + '.';
    ka.ringkasan.budget = txt;
    var inp = document.getElementById('kaSumBudget');
    if (inp) inp.value = txt;
    if (!silentFocus) updatePreview('ringkasan-pdca');
}

function addRabRow() {
    var ka = getActiveKA();
    ka.rabModule.rows.push({
        uraian: '',
        volume: 1,
        satuan: 'Paket',
        frekuensi: 1,
        satuanFrek: 'Kali',
        hargaSatuan: 0,
        sumberDana: (ka.sumberDana || 'BLUD').split(' ')[0] || 'BLUD'
    });
    renderRabRowsBuilder();
    updateRabGrandTotalDisplay();
    updatePreview('modul-rab-row-' + (ka.rabModule.rows.length - 1));
}

function removeRabRow(idx) {
    var arr = getActiveKA().rabModule.rows;
    arr.splice(idx, 1);
    renderRabRowsBuilder();
    updateRabGrandTotalDisplay();
    updatePreview(arr.length > 0 ? ('modul-rab-row-' + Math.min(idx, arr.length - 1)) : 'modul-rab');
}

function moveRabRow(idx, delta) {
    var arr = getActiveKA().rabModule.rows;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    renderRabRowsBuilder();
    updatePreview('modul-rab-row-' + target);
}

function updateRabRowField(idx, field, val) {
    var row = getActiveKA().rabModule.rows[idx];
    if (!row) return;
    if (field === 'volume' || field === 'frekuensi' || field === 'hargaSatuan') {
        row[field] = parseFloat(val) || 0;
    } else {
        row[field] = val;
    }
    var subEl = document.getElementById('rabRowSub_' + idx);
    if (subEl) subEl.textContent = formatRupiah(computeRabRowTotal(row));
    updateRabGrandTotalDisplay();
    updatePreview('modul-rab-row-' + idx);
}

function renderRabRowsBuilder() {
    var el = document.getElementById('kaRabRowsContainer');
    if (!el) return;
    var rows = (getActiveKA().rabModule && getActiveKA().rabModule.rows) ? getActiveKA().rabModule.rows : [];
    if (rows.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic; margin-bottom:6px;">Belum ada komponen biaya. Klik "+ Tambah Komponen Biaya RAB".</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var sub = computeRabRowTotal(r);
        var rowTarget = 'modul-rab-row-' + i;

        html += '<div class="rab-row-card" data-focus-target="' + rowTarget + '">';
        html += '<div class="builder-item-header" style="margin-bottom:5px;">';
        html += '<span>Komponen #' + (i + 1) + '</span>';
        html += '<div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRabRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < rows.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRabRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeRabRow(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Uraian Belanja / Komponen Kegiatan</label>' +
            '<input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(r.uraian || '') + '" placeholder="Mis. Konsumsi Rapat / Transport Petugas" oninput="updateRabRowField(' + i + ',\'uraian\',this.value)"></div>';

        html += '<div class="rab-calc-grid">' +
            '<div><label style="font-size:0.68rem;font-weight:600;">Volume</label><input type="number" min="0" step="any" data-focus-target="' + rowTarget + '" value="' + (r.volume || 0) + '" oninput="updateRabRowField(' + i + ',\'volume\',this.value)"></div>' +
            '<div><label style="font-size:0.68rem;font-weight:600;">Satuan</label><input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(r.satuan || '') + '" placeholder="Org/Pkt" oninput="updateRabRowField(' + i + ',\'satuan\',this.value)"></div>' +
            '<div><label style="font-size:0.68rem;font-weight:600;">Frek.</label><input type="number" min="0" step="any" data-focus-target="' + rowTarget + '" value="' + (r.frekuensi || 0) + '" oninput="updateRabRowField(' + i + ',\'frekuensi\',this.value)"></div>' +
            '<div><label style="font-size:0.68rem;font-weight:600;">Sat. Frek.</label><input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(r.satuanFrek || '') + '" placeholder="Kali/Bln" oninput="updateRabRowField(' + i + ',\'satuanFrek\',this.value)"></div>' +
        '</div>';

        html += '<div class="form-row" style="margin-top:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Harga Satuan (Rp)</label>' +
            '<input type="number" min="0" step="500" data-focus-target="' + rowTarget + '" value="' + (r.hargaSatuan || 0) + '" oninput="updateRabRowField(' + i + ',\'hargaSatuan\',this.value)"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sumber Dana</label>' +
            '<input type="text" data-focus-target="' + rowTarget + '" value="' + escapeHtml(r.sumberDana || '') + '" placeholder="BOK / BLUD" oninput="updateRabRowField(' + i + ',\'sumberDana\',this.value)"></div>' +
        '</div>';

        html += '<div class="rab-subtotal-bar"><span>Subtotal:</span><span id="rabRowSub_' + i + '">' + formatRupiah(sub) + '</span></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// BUILDER MULTI-LAMPIRAN (ORIENTASI MENYATU PER LAMPIRAN + FOKUS PREVIEW)
// ==========================================================================

function setKALampiranOrientation(idx, val) {
    var lp = getActiveKA().lampirans[idx];
    if (!lp) return;
    lp.orientation = normalizeOrientation(val, false);
    renderKALampiransBuilder();
    updatePreview('lamp-' + idx);
}

function addKALampiran() {
    var ka = getActiveKA();
    if (!ka.lampirans) ka.lampirans = [];
    ka.lampirans.push({
        judul: 'INSTRUMEN MONITORING DAN EVALUASI TAMBAHAN ' + (ka.lampirans.length + 1),
        intro: '',
        orientation: 'portrait',
        tables: [],
        outro: ''
    });
    renderKALampiransBuilder();
    updatePreview('lamp-' + (ka.lampirans.length - 1));
}

function removeKALampiran(idx) {
    if (!confirm('Hapus Lampiran ' + getRoman(idx) + '?')) return;
    var lamps = getActiveKA().lampirans;
    lamps.splice(idx, 1);
    renderKALampiransBuilder();
    var nextTarget = lamps.length > 0 ? ('lamp-' + Math.min(idx, lamps.length - 1)) : 'ttd-akhir';
    updatePreview(nextTarget);
}

function moveKALampiran(idx, delta) {
    var arr = getActiveKA().lampirans;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    renderKALampiransBuilder();
    updatePreview('lamp-' + target);
}

function renderKALampiransBuilder() {
    var el = document.getElementById('kaLampiransContainer');
    if (!el) return;
    var lamps = getActiveKA().lampirans || [];
    if (lamps.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic; margin-bottom:6px;">Belum ada lampiran. Klik "+ Tambah Lampiran" jika diperlukan.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < lamps.length; i++) {
        var lp = lamps[i];
        var orient = normalizeOrientation(lp.orientation, false);
        var lbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(i));
        var lpTarget = 'lamp-' + i;

        html += '<div class="builder-item" data-focus-target="' + lpTarget + '">';
        html += '<div class="builder-item-header">';
        html += '<span>' + lbl + '</span>';
        html += '<div class="builder-actions">';
        html += '<select class="orient-select' + (orient === 'landscape' ? ' is-land' : '') + '" data-focus-target="' + lpTarget + '" title="Orientasi Halaman Lampiran &amp; Tabelnya" onchange="setKALampiranOrientation(' + i + ',this.value)">' +
            '<option value="portrait"' + (orient === 'portrait' ? ' selected' : '') + '>Portrait</option>' +
            '<option value="landscape"' + (orient === 'landscape' ? ' selected' : '') + '>Landscape</option>' +
            '</select>';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveKALampiran(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < lamps.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveKALampiran(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeKALampiran(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Judul ' + lbl + ' (Rata Kiri)</label>' +
            '<input type="text" data-focus-target="' + lpTarget + '" value="' + escapeHtml(lp.judul || '') + '" oninput="getActiveKA().lampirans[' + i + '].judul=this.value; updatePreview(\'' + lpTarget + '\')"></div>';

        html += '<div class="form-group" style="margin-bottom:6px;"><label>Isi / Narasi Lampiran (Opsional)</label>' +
            '<textarea rows="2" data-focus-target="' + lpTarget + '" placeholder="Teks pengantar atau isi lampiran..." oninput="getActiveKA().lampirans[' + i + '].intro=this.value; updatePreview(\'' + lpTarget + '\')">' + escapeHtml(lp.intro || '') + '</textarea></div>';

        html += renderDynamicTablesHtml('kalamp', i, 0, lp.tables || []);

        html += '<button type="button" class="btn btn-xs btn-outline" style="width:100%; margin-top:6px;" onclick="addDynamicTable(\'kalamp\',' + i + ',0)">' +
            '<i class="fa-solid fa-table"></i> + Tambah Tabel pada ' + lbl + '</button>';

        html += '<div class="form-group" style="margin-top:6px; margin-bottom:0;"><label>Catatan Penutup Lampiran (Opsional)</label>' +
            '<textarea rows="2" data-focus-target="' + lpTarget + '" placeholder="Catatan tambahan di bawah tabel..." oninput="getActiveKA().lampirans[' + i + '].outro=this.value; updatePreview(\'' + lpTarget + '\')">' + escapeHtml(lp.outro || '') + '</textarea></div>';

        html += '</div>';
    }
    el.innerHTML = html;
}
