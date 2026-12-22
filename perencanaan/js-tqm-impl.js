// ==========================================================================
// TQM – RUK – RPK – Perubahan RPK Puskesmas Builder Pro v3.1 by Anwar Hidayat
// FILE 7/9: js-tqm-impl.js
// Berisi: Editor Lengkap 4 Sub-Tab Implementasi Perbaikan TQM (Bab V–VIII):
//         - Bab V   : Implementasi Perbaikan (Do)
//         - Bab VI  : Monitoring Terhadap Implementasi (Checklist + Run/Control Chart + RTL)
//         - Bab VII : Evaluasi Kegiatan (Intermediate & Initial Goal + Pareto + Dampak)
//         - Bab VIII: Penetapan Standar Baru (SDCA + Validasi 100% Rencana Berhasil)
//         serta 4 Fungsi Asisten AI Gemini (Cloudflare Workers)
// ==========================================================================

function setImplSubtab(subtabId) {
    currentImplSubtab = subtabId;
    var btns = document.querySelectorAll('#implSubtabBar .subtab-btn');
    for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-subtab') === subtabId);
    }
    var panes = document.querySelectorAll('.impl-subtab-pane');
    for (var j = 0; j < panes.length; j++) {
        panes[j].style.display = (panes[j].id === 'pane_' + subtabId) ? 'block' : 'none';
    }
    var anchorMap = {
        impl_laksana: 'impl-bab5',
        impl_monev: 'impl-bab6',
        impl_eval: 'impl-bab7',
        impl_sdca: 'impl-bab8'
    };
    if (anchorMap[subtabId] && typeof focusPreviewAnchor === 'function') {
        focusPreviewAnchor(anchorMap[subtabId], true);
    }
}

function loadImplFormsFromState() {
    var tqm = state.tqm;
    if (!tqm) return;

    // Bab V: Implementasi Perbaikan
    setVal('implOrientLaksana', normalizeOrientation(tqm.orientasi.impl || 'landscape'));
    setVal('implRingkasan', (tqm.implementasi && tqm.implementasi.ringkasan) || '');

    // Bab VI: Monitoring Terhadap Implementasi
    setVal('implOrientMonev', normalizeOrientation(tqm.orientasi.monev || 'landscape'));
    setChk('monevShowChart', tqm.monitoring && tqm.monitoring.showChart !== false);
    setVal('monevChartType', (tqm.monitoring && tqm.monitoring.chartType) || 'control');
    setVal('monevChartTitle', (tqm.monitoring && tqm.monitoring.chartTitle) || '');
    setVal('monevChartUnit', (tqm.monitoring && tqm.monitoring.chartUnit) || '%');
    setVal('monevKesimpulan', (tqm.monitoring && tqm.monitoring.kesimpulan) || '');
    setVal('monevRtl', (tqm.monitoring && tqm.monitoring.rtl) || '');

    // Bab VII: Evaluasi Kegiatan Perbaikan
    setVal('implOrientEval', normalizeOrientation(tqm.orientasi.eval || 'landscape'));
    var ev = tqm.evaluasi || {};
    var eg = ev.initialGoal || {};
    setVal('evalGoalUraian', eg.uraian || '');
    setVal('evalGoalSebelum', eg.sebelum !== undefined ? eg.sebelum : 0);
    setVal('evalGoalTarget', eg.target !== undefined ? eg.target : 0);
    setVal('evalGoalSesudah', eg.sesudah !== undefined ? eg.sesudah : 0);
    setVal('evalGoalSatuan', eg.satuan || '%');
    setVal('evalStatusBerhasil', ev.statusBerhasil !== false ? 'berhasil' : 'belum');

    var hambList = Array.isArray(ev.hambatanKategori) ? ev.hambatanKategori : [];
    var chks = document.querySelectorAll('#evalHambatanCheckStack input[type="checkbox"]');
    for (var c = 0; c < chks.length; c++) {
        chks[c].checked = hambList.indexOf(chks[c].value) >= 0;
    }
    setVal('evalHambatanDetail', ev.hambatanDetail || '');
    setVal('evalRencanaUlang', ev.rencanaPerbaikanUlang || '');
    setVal('evalKesimpulan', ev.kesimpulan || '');
    setVal('evalDampakPositif', ev.dampakPositif || '');
    setVal('evalPeluangPositif', ev.peluangPengembangan || '');
    setVal('evalDampakNegatif', ev.dampakNegatif || '');
    setVal('evalMitigasiNegatif', ev.upayaMitigasi || '');
    updateEvalStatusUi();

    // Bab VIII: Penetapan Standar Baru (SDCA)
    setVal('implOrientSdca', normalizeOrientation(tqm.orientasi.sdca || 'landscape'));
    setVal('sdcaPernyataan', (tqm.standarBaru && tqm.standarBaru.pernyataan) || '');

    renderImplRowsBuilder();
    renderMonevChecklistBuilder();
    renderMonevChartPointsBuilder();
    renderEvalIntermediateBuilder();
    renderSdcaRowsBuilder();
}

// ==========================================================================
// SUB-TAB 1: BAB V — IMPLEMENTASI PERBAIKAN (DO)
// ==========================================================================

function push5W2HToImplementasi() {
    var src = state.tqm.plan5w2h || [];
    if (src.length === 0) {
        alert('Tabel Rencana 5W+2H di Tab 1 masih kosong.');
        return;
    }
    var derived = buildDerivedImplementasiRows(src);
    if (!confirm('Tarik ' + derived.length + ' rencana perbaikan 5W+2H ke Bab V Implementasi Perbaikan (Tab 2)? Daftar Implementasi saat ini akan diperbarui.')) {
        return;
    }

    state.tqm.implementasi.rows = derived;
    state.tqm.showImplSection = true;
    setChk('tqmShowImplSection', true);

    renderImplRowsBuilder();
    updateSdcaCoverageBanner();
    if (typeof setDocMode === 'function') setDocMode('tqm_impl');
    setImplSubtab('impl_laksana');
    triggerPreviewRefresh('impl-bab5');
}

function addImplRow() {
    var idx = state.tqm.implementasi.rows.length;
    state.tqm.implementasi.rows.push({
        id: nextUid('imp'), planId: '', kodeAkar: '',
        what: '', why: '', when: '', where: '', who: '', how: '',
        frekuensi: '1 Kali', realisasiBiaya: 0, sumberDana: 'Swadaya / Non-Anggaran',
        hasilPelaksanaan: '', capaianAngka: 100, capaianSatuan: '%', capaianUraian: ''
    });
    renderImplRowsBuilder();
    updateSdcaCoverageBanner();
    triggerPreviewRefresh('impl-row-' + idx);
}

function removeImplRow(idx) {
    state.tqm.implementasi.rows.splice(idx, 1);
    renderImplRowsBuilder();
    updateSdcaCoverageBanner();
    triggerPreviewRefresh('impl-bab5');
}

function moveImplRow(idx, delta) {
    var arr = state.tqm.implementasi.rows;
    var t = idx + delta;
    if (t < 0 || t >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[t]; arr[t] = tmp;
    renderImplRowsBuilder();
    triggerPreviewRefresh('impl-row-' + t);
}

function renderImplRowsBuilder() {
    var el = document.getElementById('implRowsContainer');
    if (!el) return;
    var arr = (state.tqm.implementasi && state.tqm.implementasi.rows) ? state.tqm.implementasi.rows : [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada catatan implementasi. Klik "Tarik 5W+2H" di atas.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'impl-row-' + i;
        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header">' +
            '<span>Impl. #' + (i + 1) + (r.kodeAkar ? ' <span class="status-chip is-code">' + escapeHtml(r.kodeAkar) + '</span>' : '') + '</span>' +
            '<div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveImplRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < arr.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveImplRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeImplRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Apa yang Dilakukan (What)</label><textarea rows="2" oninput="state.tqm.implementasi.rows[' + i + '].what=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.what) + '</textarea></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Mengapa Dilakukan (Why)</label><input type="text" value="' + escapeHtml(r.why) + '" oninput="state.tqm.implementasi.rows[' + i + '].why=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Kapan (When)</label><input type="text" value="' + escapeHtml(r.when) + '" oninput="state.tqm.implementasi.rows[' + i + '].when=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Dimana (Where)</label><input type="text" value="' + escapeHtml(r.where) + '" oninput="state.tqm.implementasi.rows[' + i + '].where=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Oleh Siapa (Who)</label><input type="text" value="' + escapeHtml(r.who) + '" oninput="state.tqm.implementasi.rows[' + i + '].who=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Berapa Kali (Frekuensi)</label><input type="text" value="' + escapeHtml(r.frekuensi) + '" oninput="state.tqm.implementasi.rows[' + i + '].frekuensi=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Bagaimana Dilakukan (How)</label><textarea rows="2" oninput="state.tqm.implementasi.rows[' + i + '].how=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.how) + '</textarea></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Realisasi Biaya (Rp)</label><input type="number" min="0" step="500" value="' + (r.realisasiBiaya || 0) + '" oninput="state.tqm.implementasi.rows[' + i + '].realisasiBiaya=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sumber Dana</label><input type="text" value="' + escapeHtml(r.sumberDana) + '" oninput="state.tqm.implementasi.rows[' + i + '].sumberDana=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Hasil Pelaksanaan Nyata</label><textarea rows="2" oninput="state.tqm.implementasi.rows[' + i + '].hasilPelaksanaan=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.hasilPelaksanaan) + '</textarea></div>';
        html += '<div class="form-row-3" style="margin-bottom:0;">' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Angka Capaian</label><input type="number" step="any" value="' + (r.capaianAngka || 0) + '" oninput="state.tqm.implementasi.rows[' + i + '].capaianAngka=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Satuan</label><input type="text" value="' + escapeHtml(r.capaianSatuan || '%') + '" oninput="state.tqm.implementasi.rows[' + i + '].capaianSatuan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Uraian Capaian</label><input type="text" value="' + escapeHtml(r.capaianUraian || '') + '" oninput="state.tqm.implementasi.rows[' + i + '].capaianUraian=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// SUB-TAB 2: BAB VI — MONITORING TERHADAP IMPLEMENTASI (CHECKLIST & GRAFIK)
// ==========================================================================

function syncMonitoringFromImpl() {
    var src = (state.tqm.implementasi && state.tqm.implementasi.rows) ? state.tqm.implementasi.rows : [];
    if (src.length === 0) {
        alert('Daftar Bab V Implementasi Perbaikan masih kosong.');
        return;
    }
    if (!confirm('Tarik ' + src.length + ' kegiatan Implementasi ke Checklist Monitoring?')) return;
    state.tqm.monitoring.checklist = buildDerivedMonitoringChecklist(src);
    renderMonevChecklistBuilder();
    triggerPreviewRefresh('impl-bab6');
}

function addMonevCheckRow() {
    var idx = state.tqm.monitoring.checklist.length;
    state.tqm.monitoring.checklist.push({
        id: nextUid('chk'), implId: '', kodeAkar: '', kegiatan: '',
        tepatWaktu: true, ketWaktu: 'Tepat waktu',
        tepatSasaran: true, ketSasaran: 'Tepat sasaran',
        tepatTempat: true, ketTempat: 'Tepat tempat',
        tepatMetode: true, ketMetode: 'Tepat metode',
        hambatan: ''
    });
    renderMonevChecklistBuilder();
    triggerPreviewRefresh('impl-chk-' + idx);
}

function removeMonevCheckRow(idx) {
    state.tqm.monitoring.checklist.splice(idx, 1);
    renderMonevChecklistBuilder();
    triggerPreviewRefresh('impl-bab6');
}

function renderMonevChecklistBuilder() {
    var el = document.getElementById('monevChecklistContainer');
    if (!el) return;
    var arr = (state.tqm.monitoring && state.tqm.monitoring.checklist) ? state.tqm.monitoring.checklist : [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada baris checklist monitoring. Klik "Tarik Impl." di atas.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'impl-chk-' + i;
        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header">' +
            '<span>Monev #' + (i + 1) + (r.kodeAkar ? ' <span class="status-chip is-code">' + escapeHtml(r.kodeAkar) + '</span>' : '') + '</span>' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removeMonevCheckRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Kegiatan yang Dimonitor</label><input type="text" value="' + escapeHtml(r.kegiatan) + '" oninput="state.tqm.monitoring.checklist[' + i + '].kegiatan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';

        html += '<div class="monev-check-grid">' +
            '<div class="monev-check-cell">' +
                '<label class="check-option"><input type="checkbox"' + (r.tepatWaktu ? ' checked' : '') + ' onchange="state.tqm.monitoring.checklist[' + i + '].tepatWaktu=this.checked; triggerPreviewRefresh(\'' + anc + '\')"><span><strong>Ketepatan Waktu</strong></span></label>' +
                '<input type="text" value="' + escapeHtml(r.ketWaktu || '') + '" placeholder="Catatan waktu..." oninput="state.tqm.monitoring.checklist[' + i + '].ketWaktu=this.value; schedulePreviewUpdate(\'' + anc + '\')">' +
            '</div>' +
            '<div class="monev-check-cell">' +
                '<label class="check-option"><input type="checkbox"' + (r.tepatSasaran ? ' checked' : '') + ' onchange="state.tqm.monitoring.checklist[' + i + '].tepatSasaran=this.checked; triggerPreviewRefresh(\'' + anc + '\')"><span><strong>Ketepatan Sasaran</strong></span></label>' +
                '<input type="text" value="' + escapeHtml(r.ketSasaran || '') + '" placeholder="Catatan sasaran..." oninput="state.tqm.monitoring.checklist[' + i + '].ketSasaran=this.value; schedulePreviewUpdate(\'' + anc + '\')">' +
            '</div>' +
            '<div class="monev-check-cell">' +
                '<label class="check-option"><input type="checkbox"' + (r.tepatTempat ? ' checked' : '') + ' onchange="state.tqm.monitoring.checklist[' + i + '].tepatTempat=this.checked; triggerPreviewRefresh(\'' + anc + '\')"><span><strong>Ketepatan Tempat</strong></span></label>' +
                '<input type="text" value="' + escapeHtml(r.ketTempat || '') + '" placeholder="Catatan tempat..." oninput="state.tqm.monitoring.checklist[' + i + '].ketTempat=this.value; schedulePreviewUpdate(\'' + anc + '\')">' +
            '</div>' +
            '<div class="monev-check-cell">' +
                '<label class="check-option"><input type="checkbox"' + (r.tepatMetode ? ' checked' : '') + ' onchange="state.tqm.monitoring.checklist[' + i + '].tepatMetode=this.checked; triggerPreviewRefresh(\'' + anc + '\')"><span><strong>Ketepatan Metode</strong></span></label>' +
                '<input type="text" value="' + escapeHtml(r.ketMetode || '') + '" placeholder="Catatan metode..." oninput="state.tqm.monitoring.checklist[' + i + '].ketMetode=this.value; schedulePreviewUpdate(\'' + anc + '\')">' +
            '</div>' +
        '</div>';

        html += '<div class="form-group" style="margin-bottom:0;"><label>Hambatan yang Ditemukan Saat Monitoring</label><textarea rows="2" oninput="state.tqm.monitoring.checklist[' + i + '].hambatan=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.hambatan || '') + '</textarea></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// Titik Data Run Chart / Control Chart
function addMonevChartPoint() {
    var pts = state.tqm.monitoring.chartPoints;
    var defTarget = (state.tqm.initialGoal && state.tqm.initialGoal.targetNum) ? state.tqm.initialGoal.targetNum : 85;
    pts.push({ label: 'Periode ' + (pts.length + 1), nilai: defTarget, target: defTarget });
    renderMonevChartPointsBuilder();
    triggerPreviewRefresh('impl-monev-chart');
}

function removeMonevChartPoint(idx) {
    state.tqm.monitoring.chartPoints.splice(idx, 1);
    renderMonevChartPointsBuilder();
    triggerPreviewRefresh('impl-monev-chart');
}

function renderMonevChartPointsBuilder() {
    var el = document.getElementById('monevChartPointsContainer');
    if (!el) return;
    var pts = (state.tqm.monitoring && state.tqm.monitoring.chartPoints) ? state.tqm.monitoring.chartPoints : [];
    if (pts.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada titik data grafik. Klik "+ Titik Data".</div>';
        return;
    }
    var html = '<div style="display:grid; grid-template-columns:1.2fr 0.9fr 0.9fr 28px; gap:5px; font-size:0.65rem; font-weight:700; color:#64748b; padding:0 5px 3px;">' +
        '<span>Periode (Sumbu X)</span><span>Capaian Aktual</span><span>Garis Target</span><span></span></div>';
    for (var i = 0; i < pts.length; i++) {
        var pt = pts[i];
        html += '<div class="chart-pt-row">' +
            '<input type="text" value="' + escapeHtml(pt.label) + '" oninput="state.tqm.monitoring.chartPoints[' + i + '].label=this.value; schedulePreviewUpdate(\'impl-monev-chart\')">' +
            '<input type="number" step="any" value="' + (pt.nilai || 0) + '" oninput="state.tqm.monitoring.chartPoints[' + i + '].nilai=parseFloat(this.value)||0; schedulePreviewUpdate(\'impl-monev-chart\')">' +
            '<input type="number" step="any" value="' + (pt.target || 0) + '" oninput="state.tqm.monitoring.chartPoints[' + i + '].target=parseFloat(this.value)||0; schedulePreviewUpdate(\'impl-monev-chart\')">' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removeMonevChartPoint(' + i + ')"><i class="fa-solid fa-trash"></i></button>' +
        '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// SUB-TAB 3: BAB VII — EVALUASI KEGIATAN (PARETO INTERMEDIATE & INITIAL GOAL)
// ==========================================================================

function syncEvaluasiFromPlanningAndImpl() {
    var plan = state.tqm.plan5w2h || [];
    var impl = (state.tqm.implementasi && state.tqm.implementasi.rows) ? state.tqm.implementasi.rows : [];
    if (plan.length === 0) {
        alert('Rencana 5W+2H di Tab 1 masih kosong.');
        return;
    }
    if (!confirm('Tarik Intermediate Target (dari 5W+2H), capaian akhir (dari Implementasi), serta Initial Goal ke Bab VII Evaluasi Kegiatan?')) return;

    state.tqm.evaluasi.intermediate = buildDerivedEvaluasiIntermediate(plan, impl);
    var ig = state.tqm.initialGoal || {};
    var pts = (state.tqm.monitoring && state.tqm.monitoring.chartPoints) ? state.tqm.monitoring.chartPoints : [];
    var lastPt = pts.length > 0 ? pts[pts.length - 1].nilai : ig.targetNum;

    state.tqm.evaluasi.initialGoal = {
        uraian: ig.labelIndikator || ig.smartNarasi || 'Initial Goal Masalah Utama',
        sebelum: parseFloat(ig.baselineNum) || 0,
        target: parseFloat(ig.targetNum) || 0,
        sesudah: parseFloat(lastPt) || 0,
        satuan: ig.unit || '%',
        tercapai: (parseFloat(lastPt) || 0) >= (parseFloat(ig.targetNum) || 0)
    };
    state.tqm.evaluasi.statusBerhasil = state.tqm.evaluasi.initialGoal.tercapai;

    loadImplFormsFromState();
    triggerPreviewRefresh('impl-bab7');
}

function addEvalIntermediateRow() {
    var idx = state.tqm.evaluasi.intermediate.length;
    state.tqm.evaluasi.intermediate.push({
        id: nextUid('evi'), planId: '', kodeAkar: '', namaAkar: '',
        sebelum: 50, target: 100, sesudah: 100, satuan: '%', tercapai: true, keterangan: ''
    });
    renderEvalIntermediateBuilder();
    triggerPreviewRefresh('impl-evi-' + idx);
}

function removeEvalIntermediateRow(idx) {
    state.tqm.evaluasi.intermediate.splice(idx, 1);
    renderEvalIntermediateBuilder();
    triggerPreviewRefresh('impl-bab7');
}

function updateEvalStatusUi() {
    var isOk = (state.tqm.evaluasi && state.tqm.evaluasi.statusBerhasil !== false);
    var wrap = document.getElementById('wrapEvalBelumTercapai');
    if (wrap) {
        wrap.style.background = isOk ? '#f8fafc' : '#fef2f2';
        wrap.style.borderColor = isOk ? '#cbd5e1' : '#fca5a5';
    }
}

function setEvalStatusBerhasil(val) {
    var ok = (val === 'berhasil');
    state.tqm.evaluasi.statusBerhasil = ok;
    if (state.tqm.evaluasi.initialGoal) state.tqm.evaluasi.initialGoal.tercapai = ok;
    updateEvalStatusUi();
    updateSdcaCoverageBanner();
    triggerPreviewRefresh('impl-app-eval');
}

function toggleEvalHambatan(chkEl) {
    if (!Array.isArray(state.tqm.evaluasi.hambatanKategori)) state.tqm.evaluasi.hambatanKategori = [];
    var arr = state.tqm.evaluasi.hambatanKategori;
    var val = chkEl.value;
    var idx = arr.indexOf(val);
    if (chkEl.checked && idx < 0) arr.push(val);
    else if (!chkEl.checked && idx >= 0) arr.splice(idx, 1);
    triggerPreviewRefresh('impl-eval-kesimpulan');
}

function renderEvalIntermediateBuilder() {
    var el = document.getElementById('evalIntermediateContainer');
    if (!el) return;
    var arr = (state.tqm.evaluasi && state.tqm.evaluasi.intermediate) ? state.tqm.evaluasi.intermediate : [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada baris evaluasi Intermediate Target. Klik "Tarik Target &amp; Hasil".</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'impl-evi-' + i;
        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header">' +
            '<span>Target #' + (i + 1) + (r.kodeAkar ? ' <span class="status-chip is-code">' + escapeHtml(r.kodeAkar) + '</span>' : '') +
            ' <span class="status-chip ' + (r.tercapai ? 'is-final' : 'is-tunda') + '">' + (r.tercapai ? 'Tercapai' : 'Belum Tercapai') + '</span></span>' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removeEvalIntermediateRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Kode Akar</label><input type="text" value="' + escapeHtml(r.kodeAkar) + '" oninput="state.tqm.evaluasi.intermediate[' + i + '].kodeAkar=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Satuan</label><input type="text" value="' + escapeHtml(r.satuan || '%') + '" oninput="state.tqm.evaluasi.intermediate[' + i + '].satuan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Intermediate Target / Akar Penyebab Dievaluasi</label><input type="text" value="' + escapeHtml(r.namaAkar) + '" oninput="state.tqm.evaluasi.intermediate[' + i + '].namaAkar=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<div class="form-row-3" style="margin-bottom:5px;">' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Sebelum</label><input type="number" step="any" value="' + (r.sebelum || 0) + '" oninput="state.tqm.evaluasi.intermediate[' + i + '].sebelum=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Target</label><input type="number" step="any" value="' + (r.target || 0) + '" oninput="state.tqm.evaluasi.intermediate[' + i + '].target=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Sesudah</label><input type="number" step="any" value="' + (r.sesudah || 0) + '" oninput="state.tqm.evaluasi.intermediate[' + i + '].sesudah=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Keterangan Pencapaian</label><input type="text" value="' + escapeHtml(r.keterangan || '') + '" oninput="state.tqm.evaluasi.intermediate[' + i + '].keterangan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<label class="check-option"><input type="checkbox"' + (r.tercapai ? ' checked' : '') + ' onchange="state.tqm.evaluasi.intermediate[' + i + '].tercapai=this.checked; renderEvalIntermediateBuilder(); triggerPreviewRefresh(\'' + anc + '\')"><span>Intermediate Target Tercapai</span></label>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// SUB-TAB 4: BAB VIII — PENETAPAN STANDAR BARU (SDCA)
// ==========================================================================

function updateSdcaCoverageBanner() {
    var el = document.getElementById('sdcaCoverageBanner');
    if (!el) return;
    var implRows = (state.tqm.implementasi && state.tqm.implementasi.rows) ? state.tqm.implementasi.rows : [];
    var sdcaRows = (state.tqm.standarBaru && state.tqm.standarBaru.rows) ? state.tqm.standarBaru.rows : [];
    var evalOk = (state.tqm.evaluasi && state.tqm.evaluasi.statusBerhasil !== false);

    if (!evalOk) {
        el.style.background = '#fef2f2';
        el.style.borderColor = '#fca5a5';
        el.style.borderLeftColor = '#ef4444';
        el.style.color = '#991b1b';
        el.innerHTML = '<strong>Perhatian:</strong> Status Evaluasi saat ini adalah <em>BELUM TERATASI</em>. Standar Baru (SDCA) baru ditetapkan setelah perbaikan dinyatakan berhasil.';
        return;
    }

    var allCovered = (implRows.length > 0 && sdcaRows.length >= implRows.length);
    el.style.background = allCovered ? '#ecfdf5' : '#fffbeb';
    el.style.borderColor = allCovered ? '#86efac' : '#fcd34d';
    el.style.borderLeftColor = allCovered ? '#10b981' : '#d97706';
    el.style.color = allCovered ? '#065f46' : '#78350f';
    el.innerHTML = '<strong>Prinsip SDCA:</strong> ' + sdcaRows.length + ' dari ' + implRows.length + ' rencana perbaikan berhasil telah memiliki penetapan SK/SOP Standar Baru.' +
        (allCovered ? ' (100% Terstandardisasi)' : ' (Klik "Tarik Semua Berhasil" agar 100% rencana berhasil dibakukan).');
}

function syncSdcaFromSuccessPlans() {
    var implRows = (state.tqm.implementasi && state.tqm.implementasi.rows) ? state.tqm.implementasi.rows : [];
    if (implRows.length === 0) {
        alert('Daftar Bab V Implementasi Perbaikan masih kosong.');
        return;
    }
    if (!confirm('Tarik seluruh rencana perbaikan yang berhasil ke Bab VIII Penetapan Standar Baru (SDCA) dengan format penamaan SK & SOP otomatis?')) return;
    state.tqm.standarBaru.rows = buildDerivedSdcaRows(implRows, state.tqm.evaluasi);
    renderSdcaRowsBuilder();
    triggerPreviewRefresh('impl-bab8');
}

function addSdcaRow() {
    var idx = state.tqm.standarBaru.rows.length;
    state.tqm.standarBaru.rows.push({
        id: nextUid('sdca'), implId: '', kodeAkar: '',
        rencanaBerhasil: '', jenisDokumen: 'SK & SOP Baru', namaDokumen: 'SK dan SOP ',
        ringkasanStandar: '', pj: 'Ketua Tim Mutu', jadwalMonevSdca: 'Bulanan', status: 'Ditetapkan'
    });
    renderSdcaRowsBuilder();
    triggerPreviewRefresh('impl-sdca-' + idx);
}

function removeSdcaRow(idx) {
    state.tqm.standarBaru.rows.splice(idx, 1);
    renderSdcaRowsBuilder();
    triggerPreviewRefresh('impl-bab8');
}

function renderSdcaRowsBuilder() {
    updateSdcaCoverageBanner();
    var el = document.getElementById('sdcaRowsContainer');
    if (!el) return;
    var arr = (state.tqm.standarBaru && state.tqm.standarBaru.rows) ? state.tqm.standarBaru.rows : [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada penetapan standar baru SDCA. Klik "Tarik Semua Berhasil" atau tombol AI di atas.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'impl-sdca-' + i;
        var jenisOpts = SDCA_DOC_TYPES.map(function (j) {
            return '<option value="' + j + '"' + (r.jenisDokumen === j ? ' selected' : '') + '>' + j + '</option>';
        }).join('');
        var stOpts = SDCA_STATUS_OPTS.map(function (s) {
            return '<option value="' + s + '"' + (r.status === s ? ' selected' : '') + '>' + s + '</option>';
        }).join('');

        html += '<div class="sdca-card">';
        html += '<div class="builder-item-header">' +
            '<span>Standar #' + (i + 1) + (r.kodeAkar ? ' <span class="status-chip is-code">' + escapeHtml(r.kodeAkar) + '</span>' : '') + ' <span class="status-chip is-final">' + escapeHtml(r.jenisDokumen) + '</span></span>' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removeSdcaRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Rencana Perbaikan yang Berhasil</label><textarea rows="2" oninput="state.tqm.standarBaru.rows[' + i + '].rencanaBerhasil=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.rencanaBerhasil) + '</textarea></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Jenis Regulasi SDCA</label><select onchange="state.tqm.standarBaru.rows[' + i + '].jenisDokumen=this.value; renderSdcaRowsBuilder(); triggerPreviewRefresh(\'' + anc + '\')">' + jenisOpts + '</select></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Status Penetapan</label><select onchange="state.tqm.standarBaru.rows[' + i + '].status=this.value; triggerPreviewRefresh(\'' + anc + '\')">' + stOpts + '</select></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Judul SK / SOP Baru atau Perubahan SOP</label><input type="text" value="' + escapeHtml(r.namaDokumen) + '" placeholder="Mis. SK dan SOP Melakukan Audit PPI Di Rawat Inap Setiap Bulan" oninput="state.tqm.standarBaru.rows[' + i + '].namaDokumen=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Ringkasan Isi Standar Baru (Mekanisme Pengendalian)</label><textarea rows="2" oninput="state.tqm.standarBaru.rows[' + i + '].ringkasanStandar=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.ringkasanStandar) + '</textarea></div>';
        html += '<div class="form-row" style="margin-bottom:0;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Penanggung Jawab SDCA</label><input type="text" value="' + escapeHtml(r.pj) + '" oninput="state.tqm.standarBaru.rows[' + i + '].pj=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Jadwal Monev Rutin</label><input type="text" value="' + escapeHtml(r.jadwalMonevSdca) + '" oninput="state.tqm.standarBaru.rows[' + i + '].jadwalMonevSdca=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// 4 FUNGSI ASISTEN AI GEMINI UNTUK TAB 2 (BAB V – BAB VIII)
// ==========================================================================

async function aiGenerateTqmImplementasi() {
    var plan = state.tqm.plan5w2h || [];
    if (plan.length === 0) {
        alert('Rencana 5W+2H di Tab 1 masih kosong.');
        return;
    }
    var narasi = (document.getElementById('aiInputImplNarasi').value || '').trim();
    var data = await callAiWorker('tqm_implementasi_ai', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahun: getPlanningYear(),
        tema: state.tqm.perumusan.temaPerbaikan,
        catatanPelaksanaan: narasi,
        rencana5w2h: plan
    }, 'aiFileImpl', 'AI menyusun laporan Bab V Implementasi Perbaikan (Do)...');

    if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
    if (data.ringkasanPelaksanaan) {
        state.tqm.implementasi.ringkasan = data.ringkasanPelaksanaan;
        setVal('implRingkasan', data.ringkasanPelaksanaan);
    }
    state.tqm.implementasi.rows = data.items.map(function (it) {
        return {
            id: nextUid('imp'), planId: '', kodeAkar: it.kodeAkar || '',
            what: it.what || '', why: it.why || '', when: it.when || '',
            where: it.where || '', who: it.who || '', how: it.how || '',
            frekuensi: it.frekuensi || '1 Kali',
            realisasiBiaya: parseFloat(it.realisasiBiaya) || 0,
            sumberDana: it.sumberDana || 'Swadaya / BLUD',
            hasilPelaksanaan: it.hasilPelaksanaan || '',
            capaianAngka: parseFloat(it.capaianAngka) || 0,
            capaianSatuan: it.capaianSatuan || '%',
            capaianUraian: it.capaianUraian || ''
        };
    });
    state.tqm.showImplSection = true;
    setChk('tqmShowImplSection', true);
    renderImplRowsBuilder();
    updateSdcaCoverageBanner();
    triggerPreviewRefresh('impl-bab5');
}

async function aiGenerateTqmMonitoring() {
    var implRows = (state.tqm.implementasi && state.tqm.implementasi.rows) ? state.tqm.implementasi.rows : [];
    if (implRows.length === 0) {
        alert('Bab V Implementasi Perbaikan masih kosong.');
        return;
    }
    var narasi = (document.getElementById('aiInputMonevNarasi').value || '').trim();
    var data = await callAiWorker('tqm_monitoring_ai', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        initialGoal: state.tqm.initialGoal,
        catatanMonitoring: narasi,
        implementasi: implRows
    }, 'aiFileMonev', 'AI menyusun Checklist Monitoring, Tren Control Chart & RTL...');

    if (!data) return;
    if (Array.isArray(data.checklist) && data.checklist.length > 0) {
        state.tqm.monitoring.checklist = data.checklist.map(function (c) {
            return {
                id: nextUid('chk'), implId: '', kodeAkar: c.kodeAkar || '', kegiatan: c.kegiatan || '',
                tepatWaktu: c.tepatWaktu !== false, ketWaktu: c.ketWaktu || '',
                tepatSasaran: c.tepatSasaran !== false, ketSasaran: c.ketSasaran || '',
                tepatTempat: c.tepatTempat !== false, ketTempat: c.ketTempat || '',
                tepatMetode: c.tepatMetode !== false, ketMetode: c.ketMetode || '',
                hambatan: c.hambatan || ''
            };
        });
    }
    if (data.runChartTitle) state.tqm.monitoring.chartTitle = data.runChartTitle;
    if (data.runChartUnit) state.tqm.monitoring.chartUnit = data.runChartUnit;
    if (Array.isArray(data.runChartPoints) && data.runChartPoints.length > 0) {
        state.tqm.monitoring.chartPoints = data.runChartPoints.map(function (p) {
            return { label: p.label || '', nilai: parseFloat(p.nilai) || 0, target: parseFloat(p.target) || 0 };
        });
    }
    if (data.kesimpulan) state.tqm.monitoring.kesimpulan = data.kesimpulan;
    if (data.rtl) state.tqm.monitoring.rtl = data.rtl;

    loadImplFormsFromState();
    triggerPreviewRefresh('impl-bab6');
}

async function aiGenerateTqmEvaluasi() {
    var narasi = (document.getElementById('aiInputEvalNarasi').value || '').trim();
    var data = await callAiWorker('tqm_evaluasi_ai', {
        masalahUtama: state.tqm.perumusan.rumusanMasalah,
        initialGoal: state.tqm.initialGoal,
        rencana5w2h: state.tqm.plan5w2h,
        implementasi: state.tqm.implementasi.rows,
        monitoring: state.tqm.monitoring,
        catatanEvaluasiUser: narasi
    }, 'aiFileEval', 'AI menyusun Evaluasi Intermediate Target, Initial Goal, Pareto & Dampak...');

    if (!data) return;
    if (Array.isArray(data.intermediateEval) && data.intermediateEval.length > 0) {
        state.tqm.evaluasi.intermediate = data.intermediateEval.map(function (e) {
            return {
                id: nextUid('evi'), planId: '', kodeAkar: e.kodeAkar || '', namaAkar: e.namaAkar || '',
                sebelum: parseFloat(e.sebelum) || 0, target: parseFloat(e.target) || 100,
                sesudah: parseFloat(e.sesudah) || 0, satuan: e.satuan || '%',
                tercapai: e.tercapai !== false, keterangan: e.keterangan || ''
            };
        });
    }
    if (data.initialGoalEval) {
        var eg = data.initialGoalEval;
        state.tqm.evaluasi.initialGoal = {
            uraian: eg.uraian || state.tqm.initialGoal.labelIndikator,
            sebelum: parseFloat(eg.sebelum) || 0,
            target: parseFloat(eg.target) || 0,
            sesudah: parseFloat(eg.sesudah) || 0,
            satuan: eg.satuan || state.tqm.initialGoal.unit || '%',
            tercapai: eg.tercapai !== false
        };
    }
    state.tqm.evaluasi.statusBerhasil = data.statusBerhasil !== false;
    state.tqm.evaluasi.hambatanKategori = Array.isArray(data.hambatanKategori) ? data.hambatanKategori : [];
    state.tqm.evaluasi.hambatanDetail = data.hambatanDetail || '';
    state.tqm.evaluasi.rencanaPerbaikanUlang = data.rencanaPerbaikanUlang || '';
    state.tqm.evaluasi.kesimpulan = data.kesimpulanEvaluasi || state.tqm.evaluasi.kesimpulan;
    state.tqm.evaluasi.dampakPositif = data.dampakPositif || '';
    state.tqm.evaluasi.peluangPengembangan = data.peluangPengembangan || '';
    state.tqm.evaluasi.dampakNegatif = data.dampakNegatif || '';
    state.tqm.evaluasi.upayaMitigasi = data.upayaMitigasi || '';

    loadImplFormsFromState();
    triggerPreviewRefresh('impl-bab7');
}

async function aiGenerateTqmStandarBaru() {
    var implRows = (state.tqm.implementasi && state.tqm.implementasi.rows) ? state.tqm.implementasi.rows : [];
    if (implRows.length === 0) {
        alert('Daftar Bab V Implementasi Perbaikan masih kosong.');
        return;
    }
    var narasi = (document.getElementById('aiInputSdcaNarasi').value || '').trim();
    var data = await callAiWorker('tqm_standar_baru_ai', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        masalahUtama: state.tqm.perumusan.rumusanMasalah,
        tema: state.tqm.perumusan.temaPerbaikan,
        evaluasi: state.tqm.evaluasi,
        rencanaBerhasil: implRows.map(function (r) {
            return { kodeAkar: r.kodeAkar, what: r.what, how: r.how, who: r.who, capaian: r.capaianUraian };
        }),
        instruksiTambahan: narasi
    }, null, 'AI menyusun Pernyataan Standar Baru & daftar SK/SOP (SDCA)...');

    if (!data) return;
    if (data.pernyataanStandarBaru) {
        state.tqm.standarBaru.pernyataan = data.pernyataanStandarBaru;
        setVal('sdcaPernyataan', data.pernyataanStandarBaru);
    }
    if (Array.isArray(data.items) && data.items.length > 0) {
        state.tqm.standarBaru.rows = data.items.map(function (it) {
            return {
                id: nextUid('sdca'), implId: '', kodeAkar: it.kodeAkar || '',
                rencanaBerhasil: it.rencanaBerhasil || '',
                jenisDokumen: SDCA_DOC_TYPES.indexOf(it.jenisDokumen) >= 0 ? it.jenisDokumen : 'SK & SOP Baru',
                namaDokumen: it.namaDokumen || ('SK dan SOP ' + (it.rencanaBerhasil || '')),
                ringkasanStandar: it.ringkasanStandar || '',
                pj: it.pj || 'Ketua Tim Mutu',
                jadwalMonevSdca: it.jadwalMonevSdca || 'Bulanan',
                status: SDCA_STATUS_OPTS.indexOf(it.status) >= 0 ? it.status : 'Ditetapkan'
            };
        });
    }
    renderSdcaRowsBuilder();
    triggerPreviewRefresh('impl-bab8');
}
