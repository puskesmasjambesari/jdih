// ==========================================================================
// TQM – RUK – RPK – Perubahan RPK Puskesmas Builder Pro v3.1 by Anwar Hidayat
// FILE 6/9: js-editors.js
// Berisi: Editor Analisis TQM (5W+2H, Pie Chart 100%, Initial Goal), RUK,
//         RPK Tahunan, RPK Bulanan, Perubahan RPK, Multi-Lampiran 5 Dokumen,
//         Integrasi Modul Extras v3.1, Pembaca Excel .xlsx Native,
//         Ikon SVG Tombol, & Mesin AI Gemini 3.5 Cloudflare Workers
// ==========================================================================

var _previewDebounceTimer = null;

function triggerPreviewRefresh(anchorId) {
    if (anchorId) lastFocusAnchor = anchorId;
    updateFinancialDisplays();
    updatePipelineStatus();
    if (typeof updatePreview === 'function') {
        updatePreview(anchorId || lastFocusAnchor);
    }
}

function schedulePreviewUpdate(anchorId) {
    if (anchorId) lastFocusAnchor = anchorId;
    updateFinancialDisplays();
    updatePipelineStatus();
    if (_previewDebounceTimer) clearTimeout(_previewDebounceTimer);
    _previewDebounceTimer = setTimeout(function () {
        if (typeof updatePreview === 'function') {
            updatePreview(anchorId || lastFocusAnchor);
        }
    }, 180);
}

function toggleCardBody(bodyId, headerEl) {
    var body = document.getElementById(bodyId);
    if (!body) return;
    var isHidden = (body.style.display === 'none');
    body.style.display = isHidden ? 'block' : 'none';
    if (headerEl) headerEl.classList.toggle('is-collapsed', !isHidden);
}

function setTqmSubtab(subtabId) {
    currentTqmSubtab = subtabId;
    var btns = document.querySelectorAll('#tqmSubtabBar .subtab-btn');
    for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-subtab') === subtabId);
    }
    var panes = document.querySelectorAll('.tqm-subtab-pane');
    for (var j = 0; j < panes.length; j++) {
        panes[j].style.display = (panes[j].id === 'pane_' + subtabId) ? 'block' : 'none';
    }
    var anchorMap = {
        tqm_umum: 'tqm-bab1',
        tqm_masalah: 'tqm-b2a',
        tqm_akar: 'tqm-b3a',
        tqm_plan: 'tqm-b4a'
    };
    if (anchorMap[subtabId] && typeof focusPreviewAnchor === 'function') {
        focusPreviewAnchor(anchorMap[subtabId], true);
    }
}

function resetToMutuPreset() {
    if (!confirm('Muat ulang Preset Lengkap Masalah Mutu (PMKP / INM hingga SDCA)? Seluruh isian Analisis TQM, Implementasi, RUK, RPK Tahunan, RPK Bulanan, dan Perubahan RPK akan dikembalikan ke preset.')) {
        return;
    }
    state = buildMutuPresetPackage();
    loadAllFormsFromState();
    triggerPreviewRefresh('anchor-kop');
}

function onGlobalYearChange() {
    schedulePreviewUpdate('anchor-kop');
}

// ==========================================================================
// UTILITAS FORM & SINKRONISASI STATE -> SIDEBAR (6 TAB + EXTRAS v3.1)
// ==========================================================================

function setVal(id, val) {
    var el = document.getElementById(id);
    if (el) el.value = (val !== undefined && val !== null) ? val : '';
}

function setChk(id, val) {
    var el = document.getElementById(id);
    if (el) el.checked = !!val;
}

function loadAllFormsFromState() {
    var tqm = state.tqm;
    var ruk = state.ruk;
    var rpkt = state.rpkTahunan;
    var rpkb = state.rpkBulanan;
    var prb = state.perubahanRpk;

    // 1. ANALISIS TQM (DOKUMEN 1: BAB I–IV)
    setVal('tqmJudul', tqm.judul);
    setVal('tqmSubjudul', tqm.subjudul);
    setVal('tqmTanggal', tqm.tanggal);
    setVal('tqmPenyusun', tqm.penyusun);

    setChk('tqmShowCover', tqm.showCover);
    setChk('tqmShowKop', tqm.showKop);
    setChk('tqmShowPengesahan', tqm.showPengesahan);
    setChk('tqmShowDaftarIsi', tqm.showDaftarIsi);
    setChk('tqmShowRingkasan', tqm.showRingkasan);
    setChk('tqmShowImplSection', tqm.showImplSection !== false);
    setChk('tqmShowTtdAkhir', tqm.showTtdAkhir);
    setChk('tqmShowTtdDinkes', tqm.showTtdDinkes);
    setChk('tqmBabNewPage', tqm.babNewPage !== false);
    setChk('tqmShowFooter', tqm.showFooter);

    var app = tqm.approvals || {};
    setChk('tqmAppTema', app.tema !== false);
    setChk('tqmAppAkar', app.akar !== false);
    setChk('tqmAppPlan', app.planning !== false);
    setChk('tqmAppEval', app.evaluasi !== false);
    setChk('tqmAppSdca', app.sdca !== false);

    setVal('tqmLatarBelakang', tqm.pendahuluan.latarBelakang);
    setVal('tqmTujuan', tqm.pendahuluan.tujuan);
    setVal('tqmVisiRegulasi', tqm.pendahuluan.visiRegulasi);
    setVal('tqmProfilSingkat', tqm.pendahuluan.profilSingkat);

    setVal('tqmOrientMasalah', normalizeOrientation(tqm.orientasi.masalah));
    setVal('tqmUsgMethod', tqm.usg.method || 'usgf');
    setVal('tqmUsgFormula', tqm.usg.formula || 'sum');
    setVal('tqmOrientUsg', normalizeOrientation(tqm.orientasi.usg));

    setVal('tqmRumusanMasalah', tqm.perumusan.rumusanMasalah);
    setVal('tqmTemaPerbaikan', tqm.perumusan.temaPerbaikan);
    setVal('tqmJudulPerbaikan', tqm.perumusan.judulPerbaikan);

    setVal('tqmAkarMethod', tqm.akar.method || 'fishbone');
    setVal('tqmOrientAkar', normalizeOrientation(tqm.orientasi.akar));
    setVal('tqmAkarHead', tqm.akar.head);
    setVal('tqmTreeDampak', tqm.akar.treeDampak);
    updateAkarMethodUiLabels();

    setChk('tqmVerifNeedTest', tqm.verifikasi.needTest);
    setVal('tqmVerifMethod', tqm.verifikasi.method || 'lapangan');
    setVal('tqmOrientVerif', normalizeOrientation(tqm.orientasi.verifikasi));
    setVal('tqmKesimpulanAkar', tqm.verifikasi.kesimpulan);
    var wmRow = document.getElementById('wrapVerifMethodRow');
    if (wmRow) wmRow.style.display = tqm.verifikasi.needTest ? 'grid' : 'none';

    setVal('tqmOrientSolusi', normalizeOrientation(tqm.orientasi.solusi));
    setVal('tqmOrient5w2h', normalizeOrientation(tqm.orientasi.plan5w2h));

    var ig = tqm.initialGoal || { smart: {} };
    setVal('tqmGoalBaseline', ig.baselineNum);
    setVal('tqmGoalTarget', ig.targetNum);
    setVal('tqmGoalUnit', ig.unit || '%');
    setVal('tqmGoalLabel', ig.labelIndikator || '');
    setVal('tqmSmartS', (ig.smart && ig.smart.s) || '');
    setVal('tqmSmartM', (ig.smart && ig.smart.m) || '');
    setVal('tqmSmartA', (ig.smart && ig.smart.a) || '');
    setVal('tqmSmartR', (ig.smart && ig.smart.r) || '');
    setVal('tqmSmartT', (ig.smart && ig.smart.t) || '');
    setVal('tqmSmartNarasi', ig.smartNarasi || '');
    setVal('tqmPenutup', tqm.penutup || '');

    // 1B. MODUL EXTRAS v3.1 (Pimpinan Dinamis, Tim, PQCDSME, Time Line, NGT, Prototype, Rapat Tim)
    if (typeof loadExtrasFormsFromState === 'function') {
        loadExtrasFormsFromState();
    }

    // 2. IMPLEMENTASI TQM (dikelola oleh js-tqm-impl.js)
    if (typeof loadImplFormsFromState === 'function') {
        loadImplFormsFromState();
    }

    // 3. RUK (DOKUMEN 2)
    setVal('rukJudul', ruk.judul);
    setVal('rukSubjudul', ruk.subjudul);
    setVal('rukTanggal', ruk.tanggal);
    setVal('rukPenyusun', ruk.penyusun);
    setChk('rukShowCover', ruk.showCover);
    setChk('rukShowKop', ruk.showKop);
    setChk('rukShowPengesahan', ruk.showPengesahan);
    setChk('rukShowDaftarIsi', ruk.showDaftarIsi);
    setChk('rukShowTtdAkhir', ruk.showTtdAkhir);
    setChk('rukShowTtdDinkes', ruk.showTtdDinkes);
    setChk('rukShowFooter', ruk.showFooter);
    setVal('rukPengantar', ruk.pengantar || '');
    setVal('rukOrientMatrix', normalizeOrientation(ruk.orientasi || 'landscape'));
    setVal('rukPenutup', ruk.penutup || '');

    // 4. RPK TAHUNAN (DOKUMEN 3)
    setVal('rpkThnJudul', rpkt.judul);
    setVal('rpkThnSubjudul', rpkt.subjudul);
    setVal('rpkThnTanggal', rpkt.tanggal);
    setVal('rpkThnOrient', normalizeOrientation(rpkt.orientasi));
    setChk('rpkThnShowCover', rpkt.showCover);
    setChk('rpkThnShowKop', rpkt.showKop);
    setChk('rpkThnShowPengesahan', rpkt.showPengesahan);
    setChk('rpkThnShowDaftarIsi', rpkt.showDaftarIsi);
    setChk('rpkThnShowRekap', rpkt.showRekap);
    setChk('rpkThnShowTtdAkhir', rpkt.showTtdAkhir);
    setChk('rpkThnShowTtdDinkes', rpkt.showTtdDinkes);
    setChk('rpkThnShowFooter', rpkt.showFooter);
    setVal('rpkThnPengantar', rpkt.pengantar || '');
    setVal('rpkThnPenutup', rpkt.penutup || '');

    // 5. RPK BULANAN (DOKUMEN 4)
    var selM = parseInt(rpkb.selectedMonth, 10);
    if (isNaN(selM) || selM < 0 || selM > 11) selM = 0;
    rpkb.selectedMonth = selM;
    setVal('rpkBlnSelectedMonth', String(selM));
    setVal('rpkBlnPrintScope', rpkb.printScope || 'all_filled');
    setVal('rpkBlnJudul', rpkb.judul);
    setVal('rpkBlnTanggal', rpkb.tanggal);
    setVal('rpkBlnOrient', normalizeOrientation(rpkb.orientasi));
    setChk('rpkBlnShowCover', rpkb.showCover);
    setChk('rpkBlnShowKop', rpkb.showKop);
    setChk('rpkBlnShowPengesahan', rpkb.showPengesahan);
    setChk('rpkBlnShowDaftarIsi', rpkb.showDaftarIsi);
    setChk('rpkBlnShowTtdAkhir', rpkb.showTtdAkhir);
    setChk('rpkBlnShowFooter', rpkb.showFooter);
    setVal('rpkBlnCatatanLokmin', (rpkb.monthlyNotes && rpkb.monthlyNotes[selM]) || '');
    setVal('rpkBlnPenutup', rpkb.penutup || '');

    // 6. PERUBAHAN RPK BULANAN (DOKUMEN 5)
    var selPM = parseInt(prb.selectedMonth, 10);
    if (isNaN(selPM) || selPM < 0 || selPM > 11) selPM = selM;
    prb.selectedMonth = selPM;
    setVal('perubMonth', String(selPM));
    setVal('perubRevisiKe', prb.revisiKe || 'Revisi ke-1');
    setVal('perubJudul', prb.judul);
    setVal('perubTanggal', prb.tanggal);
    setVal('perubOrient', normalizeOrientation(prb.orientasi));
    setChk('perubShowCover', prb.showCover);
    setChk('perubShowKop', prb.showKop);
    setChk('perubShowPengesahan', prb.showPengesahan);
    setChk('perubShowDaftarIsi', prb.showDaftarIsi);
    setChk('perubShowRekapBiaya', prb.showRekapBiaya);
    setChk('perubShowTtdAkhir', prb.showTtdAkhir);
    setChk('perubShowTtdDinkes', prb.showTtdDinkes);
    setChk('perubShowFooter', prb.showFooter);
    setVal('perubDasar', prb.dasar || '');
    setVal('perubPenutup', prb.penutup || '');

    // Render seluruh builder dinamis
    renderPotensialBuilder();
    renderIdentifikasiBuilder();
    renderUsgBuilder();
    updateRank1Banner();
    renderAkarBranchesBuilder();
    renderVerifikasiBuilder();
    renderSolusiBuilder();
    render5W2HBuilder();
    renderRukMatrixBuilder();
    renderRpkTahunanBuilder();
    renderRpkBulananBuilder();
    populatePerubahanSourceSelect();
    renderPerubahanBuilder();

    renderDocLampiransBuilder('tqm');
    renderDocLampiransBuilder('ruk');
    renderDocLampiransBuilder('rpkTahunan');
    renderDocLampiransBuilder('rpkBulanan');
    renderDocLampiransBuilder('perubahanRpk');

    updateRefCacheLabels();
    updateFinancialDisplays();
    updatePipelineStatus();
}

function updateFinancialDisplays() {
    var implTotal = 0;
    ((state.tqm && state.tqm.implementasi && state.tqm.implementasi.rows) || []).forEach(function (r) {
        implTotal += (parseFloat(r.realisasiBiaya) || 0);
    });
    setVal('implTotalBiayaDisplay', formatRupiah(implTotal));

    var rukTotal = 0;
    (state.ruk.matriks || []).forEach(function (r) { rukTotal += computeRowAmount(r); });
    setVal('rukGrandTotalDisplay', formatRupiah(rukTotal));

    var rpktTotal = 0;
    (state.rpkTahunan.rows || []).forEach(function (r) { rpktTotal += computeRowAmount(r); });
    setVal('rpkThnGrandTotalDisplay', formatRupiah(rpktTotal));

    var selM = state.rpkBulanan.selectedMonth || 0;
    var rpkbTotal = 0;
    ((state.rpkBulanan.monthsData && state.rpkBulanan.monthsData[selM]) || []).forEach(function (r) {
        rpkbTotal += (parseFloat(r.biayaBulan) || 0);
    });
    setVal('rpkBlnGrandTotalDisplay', formatRupiah(rpkbTotal));

    var selPM = state.perubahanRpk.selectedMonth || 0;
    var pRows = (state.perubahanRpk.monthsData && state.perubahanRpk.monthsData[selPM]) ? state.perubahanRpk.monthsData[selPM] : [];
    var totSemula = 0, totMenjadi = 0;
    for (var i = 0; i < pRows.length; i++) {
        totSemula += (parseFloat(pRows[i].semulaBiaya) || 0);
        totMenjadi += (parseFloat(pRows[i].menjadiBiaya) || 0);
    }
    setVal('perubTotalSemulaDisplay', formatRupiah(totSemula));
    setVal('perubTotalMenjadiDisplay', formatRupiah(totMenjadi));
}

function updatePipelineStatus() {
    var planCnt = (state.tqm && state.tqm.plan5w2h) ? state.tqm.plan5w2h.length : 0;
    var sdcaCnt = (state.tqm && state.tqm.standarBaru && state.tqm.standarBaru.rows) ? state.tqm.standarBaru.rows.length : 0;
    var evalOk = (state.tqm && state.tqm.evaluasi && state.tqm.evaluasi.statusBerhasil);

    var rukRows = state.ruk.matriks || [];
    var rukFinalCnt = rukRows.filter(function (r) { return r.statusFinal === 'Disetujui Final'; }).length;
    var rpktCnt = (state.rpkTahunan.rows || []).length;

    var filledMonthsCnt = 0;
    for (var m = 0; m < 12; m++) {
        if (state.rpkBulanan.monthsData && state.rpkBulanan.monthsData[m] && state.rpkBulanan.monthsData[m].length > 0) {
            filledMonthsCnt++;
        }
    }
    var selPM = state.perubahanRpk.selectedMonth || 0;
    var perubCnt = (state.perubahanRpk.monthsData && state.perubahanRpk.monthsData[selPM]) ? state.perubahanRpk.monthsData[selPM].length : 0;

    var e0 = document.getElementById('pipeStatAnalisis');
    var e1 = document.getElementById('pipeStatImpl');
    var e2 = document.getElementById('pipeStatRuk');
    var e3 = document.getElementById('pipeStatRpkThn');
    var e4 = document.getElementById('pipeStatRpkBln');
    var e5 = document.getElementById('pipeStatPerubahan');
    if (e0) e0.textContent = planCnt + ' Plan 5W2H';
    if (e1) e1.textContent = (evalOk ? (sdcaCnt + ' SDCA') : 'Belum Tuntas');
    if (e2) e2.textContent = rukFinalCnt + ' / ' + rukRows.length + ' Keg.';
    if (e3) e3.textContent = rpktCnt + ' Keg.';
    if (e4) e4.textContent = filledMonthsCnt + ' Bln Terisi';
    if (e5) e5.textContent = perubCnt + ' (' + MONTH_SHORT[selPM] + ')';

    var items = document.querySelectorAll('#pipelineStatusBox .pipeline-item');
    var order = ['tqm_analisis', 'tqm_impl', 'ruk', 'rpk_tahunan', 'rpk_bulanan', 'perubahan_rpk'];
    for (var idx = 0; idx < items.length; idx++) {
        items[idx].classList.toggle('is-active', order[idx] === currentDocMode);
    }
}

// ==========================================================================
// TAB 1 — SUB-TAB II: MASALAH POTENSIAL, IDENTIFIKASI & USG/USGF
// ==========================================================================

function addMasalahPotensial() {
    var idx = state.tqm.potensial.length;
    state.tqm.potensial.push({
        id: nextUid('mp'), sumber: SUMBER_MASALAH_OPTS[2], klaster: '', uraian: '',
        target: '', capaian: '', gap: '', masukIdentifikasi: true
    });
    renderPotensialBuilder();
    triggerPreviewRefresh('tqm-pot-' + idx);
}

function removeMasalahPotensial(idx) {
    state.tqm.potensial.splice(idx, 1);
    renderPotensialBuilder();
    triggerPreviewRefresh('tqm-b2a');
}

function moveMasalahPotensial(idx, delta) {
    var arr = state.tqm.potensial;
    var t = idx + delta;
    if (t < 0 || t >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[t]; arr[t] = tmp;
    renderPotensialBuilder();
    triggerPreviewRefresh('tqm-pot-' + t);
}

function renderPotensialBuilder() {
    var el = document.getElementById('tqmPotensialContainer');
    if (!el) return;
    var arr = state.tqm.potensial || [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada daftar masalah potensial. Tambah manual atau gunakan AI di atas.</div>';
        return;
    }
    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var optsHtml = '';
        var matched = false;
        for (var o = 0; o < SUMBER_MASALAH_OPTS.length; o++) {
            var isSel = (r.sumber === SUMBER_MASALAH_OPTS[o]);
            if (isSel) matched = true;
            optsHtml += '<option value="' + escapeHtml(SUMBER_MASALAH_OPTS[o]) + '"' + (isSel ? ' selected' : '') + '>' + escapeHtml(SUMBER_MASALAH_OPTS[o]) + '</option>';
        }
        if (!matched && r.sumber) {
            optsHtml = '<option value="' + escapeHtml(r.sumber) + '" selected>' + escapeHtml(r.sumber) + '</option>' + optsHtml;
        }
        var anc = 'tqm-pot-' + i;
        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header"><span>Potensial #' + (i + 1) + '</span><div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveMasalahPotensial(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < arr.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveMasalahPotensial(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeMasalahPotensial(' + i + ')"><i class="fa-solid fa-trash"></i></button></div></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sumber Data</label><select onchange="state.tqm.potensial[' + i + '].sumber=this.value; triggerPreviewRefresh(\'' + anc + '\')">' + optsHtml + '</select></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Klaster / Unit</label><input type="text" value="' + escapeHtml(r.klaster) + '" oninput="state.tqm.potensial[' + i + '].klaster=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Uraian Masalah Potensial</label><textarea rows="2" oninput="state.tqm.potensial[' + i + '].uraian=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.uraian) + '</textarea></div>';
        html += '<div class="form-row-3" style="margin-bottom:5px;">' +
            '<div><label style="font-size:0.67rem;font-weight:600;">Target</label><input type="text" value="' + escapeHtml(r.target) + '" oninput="state.tqm.potensial[' + i + '].target=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.67rem;font-weight:600;">Capaian</label><input type="text" value="' + escapeHtml(r.capaian) + '" oninput="state.tqm.potensial[' + i + '].capaian=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.67rem;font-weight:600;">Gap</label><input type="text" value="' + escapeHtml(r.gap) + '" oninput="state.tqm.potensial[' + i + '].gap=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<label class="check-option"><input type="checkbox"' + (r.masukIdentifikasi ? ' checked' : '') + ' onchange="state.tqm.potensial[' + i + '].masukIdentifikasi=this.checked; triggerPreviewRefresh(\'' + anc + '\')"><span>Masuk Tahap Identifikasi &amp; Prioritas USG/USGF</span></label>';
        html += '</div>';
    }
    el.innerHTML = html;
}

function syncIdentifikasiFromPotensial() {
    var selected = (state.tqm.potensial || []).filter(function (p) { return p.masukIdentifikasi && (p.uraian || '').trim(); });
    if (selected.length === 0) {
        alert('Tidak ada masalah potensial yang dicentang untuk masuk Identifikasi.');
        return;
    }
    if (!confirm('Tarik ' + selected.length + ' masalah potensial terpilih ke tabel Identifikasi Masalah?')) return;
    state.tqm.identifikasi = selected.map(function (p) {
        return {
            id: nextUid('im'), potensialId: p.id, sumber: p.sumber || '', klaster: p.klaster || '',
            masalah: p.uraian || '', target: p.target || '-', capaian: p.capaian || '-', gap: p.gap || '-',
            dampak: 'Berpotensi menurunkan mutu layanan, keselamatan pasien, atau capaian indikator standar'
        };
    });
    renderIdentifikasiBuilder();
    triggerPreviewRefresh('tqm-b2b');
}

function addIdentifikasiMasalah() {
    var idx = state.tqm.identifikasi.length;
    state.tqm.identifikasi.push({
        id: nextUid('im'), potensialId: '', sumber: 'Mutu / INM', klaster: '', masalah: '', target: '', capaian: '', gap: '', dampak: ''
    });
    renderIdentifikasiBuilder();
    triggerPreviewRefresh('tqm-ident-' + idx);
}

function removeIdentifikasiMasalah(idx) {
    state.tqm.identifikasi.splice(idx, 1);
    renderIdentifikasiBuilder();
    triggerPreviewRefresh('tqm-b2b');
}

function renderIdentifikasiBuilder() {
    var el = document.getElementById('tqmIdentifikasiContainer');
    if (!el) return;
    var arr = state.tqm.identifikasi || [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada identifikasi masalah. Klik "Tarik Potensial".</div>';
        return;
    }
    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'tqm-ident-' + i;
        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header"><span>Identifikasi #' + (i + 1) + '</span><button type="button" class="btn btn-xs btn-danger" onclick="removeIdentifikasiMasalah(' + i + ')"><i class="fa-solid fa-trash"></i></button></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sumber</label><input type="text" value="' + escapeHtml(r.sumber) + '" oninput="state.tqm.identifikasi[' + i + '].sumber=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Klaster / Unit</label><input type="text" value="' + escapeHtml(r.klaster) + '" oninput="state.tqm.identifikasi[' + i + '].klaster=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Pernyataan Masalah Teridentifikasi</label><textarea rows="2" oninput="state.tqm.identifikasi[' + i + '].masalah=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.masalah) + '</textarea></div>';
        html += '<div class="form-row-3" style="margin-bottom:5px;">' +
            '<div><label style="font-size:0.67rem;font-weight:600;">Target</label><input type="text" value="' + escapeHtml(r.target) + '" oninput="state.tqm.identifikasi[' + i + '].target=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.67rem;font-weight:600;">Capaian</label><input type="text" value="' + escapeHtml(r.capaian) + '" oninput="state.tqm.identifikasi[' + i + '].capaian=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.67rem;font-weight:600;">Gap</label><input type="text" value="' + escapeHtml(r.gap) + '" oninput="state.tqm.identifikasi[' + i + '].gap=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:0;"><label>Dampak Jika Tidak Ditangani</label><input type="text" value="' + escapeHtml(r.dampak) + '" oninput="state.tqm.identifikasi[' + i + '].dampak=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

function setUsgMethod(val) {
    state.tqm.usg.method = (val === 'usg') ? 'usg' : 'usgf';
    renderUsgBuilder();
    updateRank1Banner();
    triggerPreviewRefresh('tqm-b2c');
}

function syncUsgFromIdentifikasi() {
    var src = state.tqm.identifikasi || [];
    if (src.length === 0) {
        alert('Daftar Identifikasi Masalah masih kosong.');
        return;
    }
    if (!confirm('Tarik ' + src.length + ' masalah dari Identifikasi ke Matriks Prioritas USG/USGF? Setelah ditarik, Anda dapat mengisi skor manual atau klik "AI Hitung USG/F".')) return;
    state.tqm.usg.rows = src.map(function (im) {
        return {
            id: nextUid('usg'), identId: im.id, klaster: im.klaster || '',
            masalah: (im.masalah || '') + (im.capaian && im.target ? ' (' + im.capaian + ' vs ' + im.target + ')' : ''),
            u: 4, s: 4, g: 4, f: 4, keterangan: im.dampak || ''
        };
    });
    renderUsgBuilder();
    updateRank1Banner();
    triggerPreviewRefresh('tqm-b2c');
}

function addUsgRow() {
    var idx = state.tqm.usg.rows.length;
    state.tqm.usg.rows.push({ id: nextUid('usg'), identId: '', klaster: '', masalah: '', u: 4, s: 4, g: 4, f: 4, keterangan: '' });
    renderUsgBuilder();
    updateRank1Banner();
    triggerPreviewRefresh('tqm-usg-' + idx);
}

function removeUsgRow(idx) {
    state.tqm.usg.rows.splice(idx, 1);
    renderUsgBuilder();
    updateRank1Banner();
    triggerPreviewRefresh('tqm-b2c');
}

function updateUsgScoreField(idx, field, val) {
    var row = state.tqm.usg.rows[idx];
    if (!row) return;
    row[field] = clampScore(val);
    var meta = getUsgRankedMeta(state.tqm.usg);
    for (var i = 0; i < state.tqm.usg.rows.length; i++) {
        var pill = document.getElementById('usgPill_' + i);
        if (pill) {
            var rk = meta.rankByIdx[i];
            pill.textContent = 'Skor: ' + meta.scoreByIdx[i] + ' | Rank #' + rk;
            pill.classList.toggle('is-top', rk === 1);
        }
    }
    updateRank1Banner();
    triggerPreviewRefresh('tqm-usg-' + idx);
}

function renderUsgBuilder() {
    var el = document.getElementById('tqmUsgContainer');
    if (!el) return;
    var usg = state.tqm.usg;
    var rows = usg.rows || [];
    var isUsgf = (usg.method === 'usgf');
    var meta = getUsgRankedMeta(usg);

    if (rows.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada baris pada matriks USG/USGF.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var rk = meta.rankByIdx[i];
        var sc = meta.scoreByIdx[i];
        var anc = 'tqm-usg-' + i;
        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header">' +
            '<span>Masalah #' + (i + 1) + '</span>' +
            '<div class="builder-actions">' +
                '<span id="usgPill_' + i + '" class="score-total-pill' + (rk === 1 ? ' is-top' : '') + '">Skor: ' + sc + ' | Rank #' + rk + '</span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeUsgRow(' + i + ')"><i class="fa-solid fa-trash"></i></button>' +
            '</div></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Klaster / Unit</label><input type="text" value="' + escapeHtml(r.klaster) + '" oninput="state.tqm.usg.rows[' + i + '].klaster=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Uraian Masalah</label><textarea rows="2" oninput="state.tqm.usg.rows[' + i + '].masalah=this.value; updateRank1Banner(); schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.masalah) + '</textarea></div>';

        html += '<div class="' + (isUsgf ? 'score-grid-4' : 'form-row-3') + '">' +
            '<div class="score-box"><label>U (1–5)</label><input type="number" min="1" max="5" value="' + clampScore(r.u) + '" oninput="updateUsgScoreField(' + i + ',\'u\',this.value)"></div>' +
            '<div class="score-box"><label>S (1–5)</label><input type="number" min="1" max="5" value="' + clampScore(r.s) + '" oninput="updateUsgScoreField(' + i + ',\'s\',this.value)"></div>' +
            '<div class="score-box"><label>G (1–5)</label><input type="number" min="1" max="5" value="' + clampScore(r.g) + '" oninput="updateUsgScoreField(' + i + ',\'g\',this.value)"></div>' +
            (isUsgf ? '<div class="score-box"><label>F (1–5)</label><input type="number" min="1" max="5" value="' + clampScore(r.f) + '" oninput="updateUsgScoreField(' + i + ',\'f\',this.value)"></div>' : '') +
        '</div>';

        html += '<div class="form-group" style="margin-top:5px; margin-bottom:0;"><label>Justifikasi Skoring</label><input type="text" value="' + escapeHtml(r.keterangan) + '" oninput="state.tqm.usg.rows[' + i + '].keterangan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// TAB 1 — SUB-TAB III: TEMA, 1 METODE AKAR (5 WHYS) & VERIFIKASI PIE CHART
// ==========================================================================

function updateRank1Banner() {
    var el = document.getElementById('tqmRank1Banner');
    if (!el) return;
    var meta = getUsgRankedMeta(state.tqm.usg);
    if (meta.topIdx < 0) {
        el.innerHTML = '<strong>Peringkat #1 belum tersedia.</strong> Isi Matriks USG/USGF di Sub-Tab II terlebih dahulu.';
        return;
    }
    var top = state.tqm.usg.rows[meta.topIdx];
    var mLbl = state.tqm.usg.method === 'usgf' ? 'USGF' : 'USG';
    el.innerHTML = '<strong><i class="fa-solid fa-crown"></i> Peringkat #1 ' + mLbl + ' (Skor ' + meta.scoreByIdx[meta.topIdx] + '):</strong> ' + escapeHtml(top.masalah);
}

function pullTopUsgToPerumusan() {
    var meta = getUsgRankedMeta(state.tqm.usg);
    if (meta.topIdx < 0) {
        alert('Matriks USG/USGF masih kosong.');
        return;
    }
    var top = state.tqm.usg.rows[meta.topIdx];
    var yrData = getBaseDataYear();
    state.tqm.perumusan.usgTopId = top.id;
    state.tqm.perumusan.rumusanMasalah =
        top.masalah + ' pada unit ' + (top.klaster || 'UPTD Puskesmas') + ' Tahun ' + yrData +
        ' (Peringkat #1 ' + (state.tqm.usg.method === 'usgf' ? 'USGF' : 'USG') + ' dengan skor ' + meta.scoreByIdx[meta.topIdx] + ').';
    state.tqm.akar.head = top.masalah.slice(0, 80);

    setVal('tqmRumusanMasalah', state.tqm.perumusan.rumusanMasalah);
    setVal('tqmAkarHead', state.tqm.akar.head);
    updateRank1Banner();
    triggerPreviewRefresh('tqm-b3a');
}

function updateAkarMethodUiLabels() {
    var m = state.tqm.akar.method || 'fishbone';
    var lbl = document.getElementById('lblAkarHead');
    var treeWrap = document.getElementById('wrapTreeDampak');
    if (m === 'fishbone') {
        if (lbl) lbl.textContent = 'Kepala Ikan (Akibat / Masalah Prioritas #1)';
        if (treeWrap) treeWrap.style.display = 'none';
    } else if (m === 'tree') {
        if (lbl) lbl.textContent = 'Masalah Inti / Batang Pohon (Prioritas #1)';
        if (treeWrap) treeWrap.style.display = 'block';
    } else {
        if (lbl) lbl.textContent = 'Kejadian / Masalah Inti RCA (Prioritas #1)';
        if (treeWrap) treeWrap.style.display = 'none';
    }
}

function setAkarMethod(val) {
    if (val !== 'fishbone' && val !== 'tree' && val !== 'rca') val = 'fishbone';
    state.tqm.akar.method = val;
    updateAkarMethodUiLabels();
    renderAkarBranchesBuilder();
    triggerPreviewRefresh('tqm-b3b');
}

function addAkarBranch() {
    var m = state.tqm.akar.method || 'fishbone';
    var defCat = (m === 'fishbone') ? 'Method' : (m === 'tree' ? 'Penyebab Langsung' : 'Faktor Kontributor');
    var code = assignAutoBranchCode(state.tqm.akar.branches, m, defCat);
    var idx = state.tqm.akar.branches.length;
    state.tqm.akar.branches.push({
        id: nextUid('br'), kode: code, kategori: defCat, faktor: '',
        w1: '', w2: '', w3: '', w4: '', w5: ''
    });
    renderAkarBranchesBuilder();
    triggerPreviewRefresh('tqm-akar-' + idx);
}

function removeAkarBranch(idx) {
    state.tqm.akar.branches.splice(idx, 1);
    renderAkarBranchesBuilder();
    triggerPreviewRefresh('tqm-b3b');
}

function updateAkarWhyInput(idx, field, val) {
    var br = state.tqm.akar.branches[idx];
    if (!br) return;
    br[field] = val;
    var deep = getBranchDeepestWhy(br);
    var prevEl = document.getElementById('duriPrev_' + idx);
    if (prevEl) {
        prevEl.innerHTML = '<strong>Duri Terkecil (Why ' + (deep.level || '-') + ' — Diduga Dominan [' + escapeHtml(br.kode) + ']):</strong> ' + escapeHtml(deep.text || 'Belum diisi');
    }
    schedulePreviewUpdate('tqm-akar-' + idx);
}

function renderAkarBranchesBuilder() {
    var el = document.getElementById('tqmAkarBranchesContainer');
    if (!el) return;
    var m = state.tqm.akar.method || 'fishbone';
    var branches = state.tqm.akar.branches || [];
    if (branches.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada cabang analisis akar penyebab. Klik "+ Tambah Cabang" atau "AI Gali 5 Whys".</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < branches.length; i++) {
        var br = branches[i];
        var deep = getBranchDeepestWhy(br);
        var anc = 'tqm-akar-' + i;

        html += '<div class="akar-branch-card">';
        html += '<div class="builder-item-header">' +
            '<span><span class="status-chip is-code">' + escapeHtml(br.kode || ('A' + (i + 1))) + '</span> Cabang 5 Whys #' + (i + 1) + '</span>' +
            '<div class="builder-actions"><button type="button" class="btn btn-xs btn-danger" onclick="removeAkarBranch(' + i + ')"><i class="fa-solid fa-trash"></i></button></div></div>';

        if (m === 'fishbone') {
            var catOpts = FISHBONE_CATS.map(function (c) {
                return '<option value="' + c + '"' + (br.kategori === c ? ' selected' : '') + '>' + c + '</option>';
            }).join('');
            html += '<div class="form-row" style="margin-bottom:5px;">' +
                '<div class="form-group" style="margin-bottom:0;"><label>Kategori 5M+1E (Duri Besar)</label><select onchange="state.tqm.akar.branches[' + i + '].kategori=this.value; triggerPreviewRefresh(\'' + anc + '\')">' + catOpts + '</select></div>' +
                '<div class="form-group" style="margin-bottom:0;"><label>Kode Duri Terkecil</label><input type="text" value="' + escapeHtml(br.kode) + '" oninput="state.tqm.akar.branches[' + i + '].kode=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '</div>';
        } else {
            var lblKat = (m === 'tree') ? 'Penyebab Langsung (Cabang Akar)' : 'Faktor Kontributor (RCA)';
            html += '<div class="form-row" style="margin-bottom:5px;">' +
                '<div class="form-group" style="margin-bottom:0;"><label>' + lblKat + '</label><input type="text" value="' + escapeHtml(br.faktor || br.kategori || '') + '" oninput="state.tqm.akar.branches[' + i + '].faktor=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
                '<div class="form-group" style="margin-bottom:0;"><label>Kode Akar</label><input type="text" value="' + escapeHtml(br.kode) + '" oninput="state.tqm.akar.branches[' + i + '].kode=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '</div>';
        }

        for (var w = 1; w <= 5; w++) {
            var fld = 'w' + w;
            var isDeepest = (deep.level === w);
            html += '<div class="why-step-row">' +
                '<div class="why-step-lbl' + (isDeepest ? ' is-deepest' : '') + '">Why ' + w + '</div>' +
                '<input type="text" value="' + escapeHtml(br[fld] || '') + '" placeholder="Mengapa ke-' + w + (w === 1 ? ' (duri besar / pangkal)...' : (w === 5 ? ' (duri terkecil / akar terdalam)...' : '...')) + '" oninput="updateAkarWhyInput(' + i + ',\'' + fld + '\',this.value)">' +
            '</div>';
        }

        html += '<div id="duriPrev_' + i + '" class="duri-terkecil-preview">' +
            '<strong>Duri Terkecil (Why ' + (deep.level || '-') + ' — Diduga Dominan [' + escapeHtml(br.kode) + ']):</strong> ' + escapeHtml(deep.text || 'Belum diisi') +
        '</div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// TAHAP 6: VERIFIKASI AKAR DOMINAN & PROPORSI PIE CHART (100%)

function updatePieProporsiBadge() {
    var badge = document.getElementById('pieProporsiTotalBadge');
    if (!badge) return;
    var pd = getDominanProporsiData(state.tqm.verifikasi.rows);
    var isExact = Math.abs(pd.rawSum - 100) < 0.2;
    badge.textContent = 'Total Proporsi Dominan: ' + formatNumberID(pd.rawSum) + '% (' + pd.slices.length + ' Akar)';
    badge.className = 'status-chip ' + (isExact ? 'is-final' : 'is-draft');
}

function normalizeDominanProporsi() {
    var rows = state.tqm.verifikasi.rows || [];
    var doms = rows.filter(function (r) { return !!r.terbuktiDominan; });
    if (doms.length === 0) return;

    var rawSum = 0;
    for (var i = 0; i < doms.length; i++) rawSum += Math.max(0, parseFloat(doms[i].proporsi) || 0);

    var acc = 0;
    for (var j = 0; j < doms.length; j++) {
        if (j === doms.length - 1) {
            doms[j].proporsi = Math.max(0, Math.round((100 - acc) * 10) / 10);
        } else {
            var val = rawSum > 0
                ? Math.round(((Math.max(0, parseFloat(doms[j].proporsi) || 0) / rawSum) * 100) * 10) / 10
                : Math.round((100 / doms.length) * 10) / 10;
            doms[j].proporsi = val;
            acc += val;
        }
    }
    for (var k = 0; k < rows.length; k++) {
        if (!rows[k].terbuktiDominan) rows[k].proporsi = 0;
    }
    renderVerifikasiBuilder();
    triggerPreviewRefresh('tqm-pie-akar');
}

function setVerifNeedTest(checked) {
    state.tqm.verifikasi.needTest = !!checked;
    var wmRow = document.getElementById('wrapVerifMethodRow');
    if (wmRow) wmRow.style.display = state.tqm.verifikasi.needTest ? 'grid' : 'none';
    renderVerifikasiBuilder();
    triggerPreviewRefresh('tqm-b3c');
}

function setVerifMethod(val) {
    var m = (val === 'korelasi') ? 'korelasi' : 'lapangan';
    state.tqm.verifikasi.method = m;
    var opts = VERIF_KESIMPULAN_OPTS[m];
    var rows = state.tqm.verifikasi.rows || [];
    for (var i = 0; i < rows.length; i++) {
        rows[i].kesimpulan = rows[i].terbuktiDominan ? opts[0] : opts[1];
    }
    renderVerifikasiBuilder();
    triggerPreviewRefresh('tqm-b3c');
}

function syncVerifikasiFromAkar() {
    var branches = state.tqm.akar.branches || [];
    if (branches.length === 0) {
        alert('Belum ada cabang analisis akar penyebab di Tahap 5.');
        return;
    }
    var m = state.tqm.verifikasi.method || 'lapangan';
    var defPos = VERIF_KESIMPULAN_OPTS[m][0];

    var existingByBranch = {};
    (state.tqm.verifikasi.rows || []).forEach(function (vr) {
        if (vr.branchId) existingByBranch[vr.branchId] = vr;
    });

    var defWeight = Math.round((100 / branches.length) * 10) / 10;
    state.tqm.verifikasi.rows = branches.map(function (br) {
        var deep = getBranchDeepestWhy(br);
        var prev = existingByBranch[br.id];
        return {
            id: prev ? prev.id : nextUid('vf'),
            branchId: br.id,
            kode: br.kode || '',
            kategori: (state.tqm.akar.method === 'fishbone') ? (br.kategori || 'Method') : (br.faktor || br.kategori || '-'),
            penyebabDiduga: deep.text || '(Belum diisi di Tahap 5)',
            kesimpulan: prev ? prev.kesimpulan : defPos,
            faktaGap: prev ? prev.faktaGap : '',
            terbuktiDominan: prev ? !!prev.terbuktiDominan : true,
            proporsi: prev ? (parseFloat(prev.proporsi) || 0) : defWeight
        };
    });

    normalizeDominanProporsi();
    renderSolusiCoverageBox();
    triggerPreviewRefresh('tqm-b3c');
}

function onVerifKesimpulanChange(idx, val) {
    var r = state.tqm.verifikasi.rows[idx];
    if (!r) return;
    r.kesimpulan = val;
    r.terbuktiDominan = (val === 'Terbukti di Lapangan' || val === 'Ada Korelasi');
    if (!r.terbuktiDominan) r.proporsi = 0;
    else if (!r.proporsi) r.proporsi = 20;
    renderVerifikasiBuilder();
    renderSolusiCoverageBox();
    triggerPreviewRefresh('tqm-verif-' + idx);
}

function renderVerifikasiBuilder() {
    updatePieProporsiBadge();
    var el = document.getElementById('tqmVerifikasiContainer');
    if (!el) return;
    var vf = state.tqm.verifikasi;
    var rows = vf.rows || [];
    if (rows.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Klik "Tarik Duri Terkecil" untuk menarik ujung terdalam 5 Whys dari Tahap 5.</div>';
        return;
    }

    var m = vf.method || 'lapangan';
    var opts = VERIF_KESIMPULAN_OPTS[m] || VERIF_KESIMPULAN_OPTS.lapangan;
    var html = '';

    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var anc = 'tqm-verif-' + i;
        var chipCls = r.terbuktiDominan ? 'is-final' : 'is-tunda';
        var chipTxt = r.terbuktiDominan ? 'Terbukti Dominan' : 'Tidak Dominan';

        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header">' +
            '<span><span class="status-chip is-code">' + escapeHtml(r.kode || ('#' + (i + 1))) + '</span> ' + escapeHtml(r.kategori) + '</span>' +
            '<span class="status-chip ' + chipCls + '">' + chipTxt + '</span></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Penyebab Diduga Dominan (Duri Terkecil)</label>' +
            '<textarea rows="2" oninput="state.tqm.verifikasi.rows[' + i + '].penyebabDiduga=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.penyebabDiduga) + '</textarea></div>';

        if (vf.needTest) {
            var optHtml = opts.map(function (o) {
                return '<option value="' + o + '"' + (r.kesimpulan === o ? ' selected' : '') + '>' + o + '</option>';
            }).join('');
            html += '<div class="form-row" style="margin-bottom:5px;">' +
                '<div class="form-group" style="margin-bottom:0;"><label>Kesimpulan ' + (m === 'korelasi' ? 'Uji Korelasi' : 'Uji Fakta Lapangan') + '</label><select onchange="onVerifKesimpulanChange(' + i + ',this.value)">' + optHtml + '</select></div>' +
                '<div class="form-group" style="margin-bottom:0;"><label>Proporsi Pie Chart (%)</label><input type="number" min="0" max="100" step="0.5" ' + (!r.terbuktiDominan ? 'disabled ' : '') + 'value="' + (r.terbuktiDominan ? (r.proporsi || 0) : 0) + '" oninput="state.tqm.verifikasi.rows[' + i + '].proporsi=parseFloat(this.value)||0; updatePieProporsiBadge(); schedulePreviewUpdate(\'tqm-pie-akar\')"></div>' +
            '</div>';
            html += '<div class="form-group" style="margin-bottom:0;"><label>Fakta Kejadian di Lapangan / Besaran Gap &amp; Kondisinya</label>' +
                '<textarea rows="2" placeholder="Ringkasan fakta lapangan, gap angka/persentase, atau kondisi nyatanya..." oninput="state.tqm.verifikasi.rows[' + i + '].faktaGap=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.faktaGap) + '</textarea></div>';
        } else {
            html += '<div class="form-row" style="align-items:center;">' +
                '<label class="check-option"><input type="checkbox"' + (r.terbuktiDominan ? ' checked' : '') + ' onchange="state.tqm.verifikasi.rows[' + i + '].terbuktiDominan=this.checked; if(!this.checked)state.tqm.verifikasi.rows[' + i + '].proporsi=0; renderVerifikasiBuilder(); renderSolusiCoverageBox(); triggerPreviewRefresh(\'' + anc + '\')"><span><strong>Tetapkan Dominan</strong></span></label>' +
                '<div class="form-group" style="margin-bottom:0;"><label>Proporsi Pie (%)</label><input type="number" min="0" max="100" step="0.5" ' + (!r.terbuktiDominan ? 'disabled ' : '') + 'value="' + (r.terbuktiDominan ? (r.proporsi || 0) : 0) + '" oninput="state.tqm.verifikasi.rows[' + i + '].proporsi=parseFloat(this.value)||0; updatePieProporsiBadge(); schedulePreviewUpdate(\'tqm-pie-akar\')"></div>' +
            '</div>';
        }
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// TAB 1 — SUB-TAB IV: SOLUSI (>=2/AKAR), 5W+2H (INTERMEDIATE TARGET) & GOAL
// ==========================================================================

function renderSolusiCoverageBox() {
    var el = document.getElementById('tqmSolusiCoverageBox');
    if (!el) return;
    var cov = getSolusiCoverageSummary(state.tqm.verifikasi.rows, state.tqm.solusi);
    if (cov.length === 0) {
        el.innerHTML = '';
        return;
    }
    var html = '<div class="rank1-info-banner" style="background:#f8fafc; border-color:#cbd5e1; border-left-color:#2563eb; color:#0f172a; margin-bottom:7px;">' +
        '<div style="font-weight:700; margin-bottom:4px;">Status Cakupan Solusi per Akar Dominan (Wajib &ge; 2 Alt. &amp; &ge; 1 Terpilih):</div>';
    for (var i = 0; i < cov.length; i++) {
        var c = cov[i];
        var cls = c.ok ? 'is-final' : (c.selectedCount === 0 ? 'is-tunda' : 'is-draft');
        var stText = c.ok
            ? (c.altCount + ' Alt, ' + c.selectedCount + ' Terpilih')
            : (c.altCount + ' Alt, ' + c.selectedCount + ' Terpilih (Lengkapi)');
        html += '<div style="display:flex; justify-content:space-between; align-items:center; gap:5px; margin-bottom:3px; flex-wrap:wrap;">' +
            '<span><span class="status-chip is-code">' + escapeHtml(c.kode) + '</span> ' + escapeHtml(c.penyebab.slice(0, 44)) + (c.penyebab.length > 44 ? '..' : '') + '</span>' +
            '<span style="display:inline-flex; gap:4px; align-items:center;">' +
                '<span class="status-chip ' + cls + '">' + stText + '</span>' +
                '<button type="button" class="btn btn-xs btn-outline" style="padding:1px 5px;" onclick="addSolusiForAkar(\'' + escapeHtml(c.verifId) + '\')">+ Alt</button>' +
            '</span></div>';
    }
    html += '</div>';
    el.innerHTML = html;
}

function addSolusiForAkar(verifId) {
    var vf = (state.tqm.verifikasi.rows || []).find(function (v) { return v.id === verifId; });
    if (!vf) return;
    var idx = state.tqm.solusi.length;
    state.tqm.solusi.push({
        id: nextUid('sol'), verifId: vf.id, kodeAkar: vf.kode || '', akarRef: vf.penyebabDiduga || '',
        alternatif: '', c: 4, a: 4, r: 4, l: 4, terpilih: false, alasan: ''
    });
    renderSolusiBuilder();
    triggerPreviewRefresh('tqm-sol-' + idx);
}

function syncSolusiFromDominan() {
    var doms = (state.tqm.verifikasi.rows || []).filter(function (r) { return r.terbuktiDominan; });
    if (doms.length === 0) {
        alert('Belum ada Akar Penyebab Terbukti Dominan di Tahap 6.');
        return;
    }
    if (!confirm('Tarik ' + doms.length + ' Akar Penyebab Terbukti Dominan menjadi masing-masing 2 slot alternatif solusi (1 Terpilih + 1 Pembanding)?')) return;
    var out = [];
    for (var i = 0; i < doms.length; i++) {
        var d = doms[i];
        out.push({
            id: nextUid('sol'), verifId: d.id, kodeAkar: d.kode || '', akarRef: d.penyebabDiduga || '',
            alternatif: 'Alternatif 1 (Prioritas) untuk mengatasi [' + (d.kode || '') + ']: ',
            c: 5, a: 4, r: 5, l: 5, terpilih: true, alasan: 'Solusi paling aplikatif dengan daya ungkit tinggi'
        });
        out.push({
            id: nextUid('sol'), verifId: d.id, kodeAkar: d.kode || '', akarRef: d.penyebabDiduga || '',
            alternatif: 'Alternatif 2 (Pembanding) untuk mengatasi [' + (d.kode || '') + ']: ',
            c: 3, a: 3, r: 3, l: 4, terpilih: false, alasan: 'Alternatif pembanding'
        });
    }
    state.tqm.solusi = out;
    renderSolusiBuilder();
    triggerPreviewRefresh('tqm-b4a');
}

function addSolusiRow() {
    var idx = state.tqm.solusi.length;
    state.tqm.solusi.push({
        id: nextUid('sol'), verifId: '', kodeAkar: '', akarRef: '', alternatif: '',
        c: 4, a: 4, r: 4, l: 4, terpilih: false, alasan: ''
    });
    renderSolusiBuilder();
    triggerPreviewRefresh('tqm-sol-' + idx);
}

function removeSolusiRow(idx) {
    state.tqm.solusi.splice(idx, 1);
    renderSolusiBuilder();
    triggerPreviewRefresh('tqm-b4a');
}

function updateCarlField(idx, field, val) {
    var row = state.tqm.solusi[idx];
    if (!row) return;
    row[field] = clampScore(val);
    var meta = getCarlRankedMeta(state.tqm.solusi);
    for (var i = 0; i < state.tqm.solusi.length; i++) {
        var pill = document.getElementById('carlPill_' + i);
        if (pill) {
            var rk = meta.rankByIdx[i];
            pill.textContent = 'CARL: ' + meta.scoreByIdx[i] + ' | #' + rk;
            pill.classList.toggle('is-top', rk === 1);
        }
    }
    triggerPreviewRefresh('tqm-sol-' + idx);
}

function renderSolusiBuilder() {
    renderSolusiCoverageBox();
    var el = document.getElementById('tqmSolusiContainer');
    if (!el) return;
    var arr = state.tqm.solusi || [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada alternatif solusi. Klik "Tarik Dominan" atau "AI Solusi".</div>';
        return;
    }
    var meta = getCarlRankedMeta(arr);
    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var rk = meta.rankByIdx[i];
        var sc = meta.scoreByIdx[i];
        var anc = 'tqm-sol-' + i;
        html += '<div class="builder-item-white" style="' + (r.terpilih ? 'border-left:3px solid #10b981;' : '') + '">';
        html += '<div class="builder-item-header">' +
            '<span>Alt. #' + (i + 1) + (r.kodeAkar ? ' <span class="status-chip is-code">' + escapeHtml(r.kodeAkar) + '</span>' : '') +
            ' <span class="status-chip ' + (r.terpilih ? 'is-final' : 'is-draft') + '">' + (r.terpilih ? 'TERPILIH' : 'Pembanding') + '</span></span>' +
            '<div class="builder-actions">' +
                '<span id="carlPill_' + i + '" class="score-total-pill' + (rk === 1 ? ' is-top' : '') + '">CARL: ' + sc + ' | #' + rk + '</span>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeSolusiRow(' + i + ')"><i class="fa-solid fa-trash"></i></button>' +
            '</div></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Kode Akar</label><input type="text" value="' + escapeHtml(r.kodeAkar) + '" oninput="state.tqm.solusi[' + i + '].kodeAkar=this.value; renderSolusiCoverageBox(); schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Akar Dominan Acuan</label><input type="text" value="' + escapeHtml(r.akarRef) + '" oninput="state.tqm.solusi[' + i + '].akarRef=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Uraian Alternatif Solusi</label><textarea rows="2" oninput="state.tqm.solusi[' + i + '].alternatif=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.alternatif) + '</textarea></div>';
        html += '<div class="score-grid-4">' +
            '<div class="score-box"><label>C (1–5)</label><input type="number" min="1" max="5" value="' + clampScore(r.c) + '" oninput="updateCarlField(' + i + ',\'c\',this.value)"></div>' +
            '<div class="score-box"><label>A (1–5)</label><input type="number" min="1" max="5" value="' + clampScore(r.a) + '" oninput="updateCarlField(' + i + ',\'a\',this.value)"></div>' +
            '<div class="score-box"><label>R (1–5)</label><input type="number" min="1" max="5" value="' + clampScore(r.r) + '" oninput="updateCarlField(' + i + ',\'r\',this.value)"></div>' +
            '<div class="score-box"><label>L (1–5)</label><input type="number" min="1" max="5" value="' + clampScore(r.l) + '" oninput="updateCarlField(' + i + ',\'l\',this.value)"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-top:5px; margin-bottom:5px;"><label>Alasan Penetapan / Pertimbangan</label><input type="text" value="' + escapeHtml(r.alasan) + '" oninput="state.tqm.solusi[' + i + '].alasan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<label class="check-option"><input type="checkbox"' + (r.terpilih ? ' checked' : '') + ' onchange="state.tqm.solusi[' + i + '].terpilih=this.checked; renderSolusiBuilder(); triggerPreviewRefresh(\'' + anc + '\')"><span><strong>Tetapkan sebagai Solusi Terpilih</strong> (Naik ke Rencana 5W+2H)</span></label>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// TAHAP 8: RENCANA PERBAIKAN 5W + 2H (WHAT = Duri Terkecil, WHY = Duri Terbesar, HOW MUCH + INTERMEDIATE TARGET)

function sync5W2HFromSolusi() {
    var chosen = (state.tqm.solusi || []).filter(function (s) { return s.terpilih && (s.alternatif || '').trim(); });
    if (chosen.length === 0) {
        alert('Belum ada solusi yang dicentang "Tetapkan sebagai Solusi Terpilih".');
        return;
    }
    var cov = getSolusiCoverageSummary(state.tqm.verifikasi.rows, state.tqm.solusi);
    var uncovered = cov.filter(function (c) { return c.selectedCount === 0; });
    if (uncovered.length > 0) {
        var codes = uncovered.map(function (u) { return u.kode; }).join(', ');
        if (!confirm('Perhatian: Akar dominan [' + codes + '] belum memiliki Solusi Terpilih.\nTetap lanjut menarik ' + chosen.length + ' solusi terpilih ke 5W+2H?')) return;
    } else {
        if (!confirm('Buat draf ' + chosen.length + ' baris rencana perbaikan 5W+2H dari Solusi Terpilih?\n(What = perbaikan duri terkecil; Why = duri terbesar 5M+1E/Why 1).')) return;
    }

    var yr = getPlanningYear();
    var vfMap = {};
    (state.tqm.verifikasi.rows || []).forEach(function (v) { if (v.id) vfMap[v.id] = v; });

    state.tqm.plan5w2h = chosen.map(function (s) {
        var vf = vfMap[s.verifId];
        var br = findBranchByKodeOrId(state.tqm.akar.branches, vf ? vf.branchId : '', s.kodeAkar);
        var duriBesar = br ? getBranchBigBoneSummary(br, state.tqm.akar.method) : (s.akarRef || '');
        var isNon = /non[-\s]?anggaran|swadaya/i.test(s.alternatif);
        var isInt = /terintegrasi|lokmin/i.test(s.alternatif);
        var kat = isInt ? 'Terintegrasi' : (isNon ? 'Non-Anggaran' : 'Beranggaran');

        return {
            id: nextUid('p5'),
            solusiId: s.id,
            kodeAkar: s.kodeAkar || '',
            akarRef: s.akarRef || '',
            duriBesarRef: duriBesar,
            solusiRef: s.alternatif || '',
            what: s.alternatif || '',
            why: duriBesar || ('Mengatasi pangkal masalah terkait [' + (s.kodeAkar || '-') + ']'),
            who: 'Ketua Tim Mutu / PJ Terkait',
            when: 'Januari–Juni ' + yr,
            where: (document.getElementById('cfgPuskesmas') && document.getElementById('cfgPuskesmas').value) || 'UPTD Puskesmas Jambesari',
            how: 'Pelaksanaan terstruktur sesuai langkah SOP dan pemantauan rutin PDCA',
            howMuch: kat === 'Beranggaran' ? 'Rp 0 (Lengkapi estimasi biaya)' : ('Rp 0 (' + kat + ')'),
            intermediateTarget: 'Kondisi terkait "' + (s.akarRef || s.alternatif).slice(0, 65) + '" teratasi 100%',
            interSebelum: 40,
            interTarget: 100,
            interSatuan: '%',
            estimasiBiaya: 0,
            sumberDana: kat === 'Beranggaran' ? 'BLUD' : kat,
            kategori: kat,
            jalurEksekusi: kat === 'Beranggaran' ? 'Keduanya (Implementasi & RUK)' : 'Implementasi TQM Segera'
        };
    });
    render5W2HBuilder();
    triggerPreviewRefresh('tqm-b4b');
}

function add5W2HRow() {
    var idx = state.tqm.plan5w2h.length;
    state.tqm.plan5w2h.push({
        id: nextUid('p5'), solusiId: '', kodeAkar: '', akarRef: '', duriBesarRef: '', solusiRef: '',
        what: '', why: '', who: '', when: '', where: '', how: '', howMuch: '',
        intermediateTarget: '', interSebelum: 0, interTarget: 100, interSatuan: '%',
        estimasiBiaya: 0, sumberDana: 'BLUD', kategori: 'Beranggaran', jalurEksekusi: 'Implementasi TQM Segera'
    });
    render5W2HBuilder();
    triggerPreviewRefresh('tqm-5w2h-' + idx);
}

function remove5W2HRow(idx) {
    state.tqm.plan5w2h.splice(idx, 1);
    render5W2HBuilder();
    triggerPreviewRefresh('tqm-b4b');
}

function render5W2HBuilder() {
    var el = document.getElementById('tqm5W2HContainer');
    if (!el) return;
    var arr = state.tqm.plan5w2h || [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada rencana perbaikan 5W+2H. Klik "Tarik Solusi" atau "AI 5W+2H".</div>';
        return;
    }
    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'tqm-5w2h-' + i;
        var katOpts = KATEGORI_RUK_OPTS.map(function (k) {
            return '<option value="' + k + '"' + (r.kategori === k ? ' selected' : '') + '>' + k + '</option>';
        }).join('');
        var jalOpts = JALUR_EKSEKUSI_OPTS.map(function (j) {
            return '<option value="' + j + '"' + ((r.jalurEksekusi || 'Implementasi TQM Segera') === j ? ' selected' : '') + '>' + j + '</option>';
        }).join('');

        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header"><span>5W+2H #' + (i + 1) + (r.kodeAkar ? ' <span class="status-chip is-code">' + escapeHtml(r.kodeAkar) + '</span>' : '') + '</span>' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="remove5W2HRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>1. WHAT (Tindakan Perbaikan pada Duri Terkecil)</label><textarea rows="2" oninput="state.tqm.plan5w2h[' + i + '].what=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.what) + '</textarea></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>2. WHY (Mengacu Duri Paling Besar / Kategori 5M+1E &amp; Why 1)</label><textarea rows="2" oninput="state.tqm.plan5w2h[' + i + '].why=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.why) + '</textarea></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>3. WHO (PJ &amp; Pelaksana)</label><input type="text" value="' + escapeHtml(r.who) + '" oninput="state.tqm.plan5w2h[' + i + '].who=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>4. WHEN (Waktu &amp; Frekuensi)</label><input type="text" value="' + escapeHtml(r.when) + '" oninput="state.tqm.plan5w2h[' + i + '].when=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>5. WHERE (Lokasi Pelaksanaan)</label><input type="text" value="' + escapeHtml(r.where) + '" oninput="state.tqm.plan5w2h[' + i + '].where=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>6. HOW (Metode / Langkah Operasional)</label><textarea rows="2" oninput="state.tqm.plan5w2h[' + i + '].how=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.how) + '</textarea></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>7a. HOW MUCH — Uraian Biaya</label><input type="text" value="' + escapeHtml(r.howMuch) + '" oninput="state.tqm.plan5w2h[' + i + '].howMuch=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Estimasi Angka Biaya (Rp)</label><input type="number" min="0" step="500" value="' + (r.estimasiBiaya || 0) + '" oninput="state.tqm.plan5w2h[' + i + '].estimasiBiaya=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';

        html += '<div class="inter-target-box">' +
            '<div class="form-group" style="margin-bottom:4px;"><label style="color:#065f46;">7b. HOW MUCH — Intermediate Target (Seberapa Besar Perbaikan Akar Penyebab)</label>' +
            '<input type="text" value="' + escapeHtml(r.intermediateTarget || '') + '" placeholder="Mis. Media visual 5 Momen di 14 ruang layanan terpasang 100%" oninput="state.tqm.plan5w2h[' + i + '].intermediateTarget=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-row-3">' +
                '<div><label style="font-size:0.65rem;font-weight:600;color:#065f46;">Baseline Akar</label><input type="number" step="any" value="' + (r.interSebelum || 0) + '" oninput="state.tqm.plan5w2h[' + i + '].interSebelum=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
                '<div><label style="font-size:0.65rem;font-weight:600;color:#065f46;">Target Akar</label><input type="number" step="any" value="' + (r.interTarget || 100) + '" oninput="state.tqm.plan5w2h[' + i + '].interTarget=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
                '<div><label style="font-size:0.65rem;font-weight:600;color:#065f46;">Satuan</label><input type="text" value="' + escapeHtml(r.interSatuan || '%') + '" oninput="state.tqm.plan5w2h[' + i + '].interSatuan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '</div>' +
        '</div>';

        html += '<div class="form-row-3" style="margin-bottom:0;">' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Kategori Biaya</label><select onchange="state.tqm.plan5w2h[' + i + '].kategori=this.value; triggerPreviewRefresh(\'' + anc + '\')">' + katOpts + '</select></div>' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Sumber Dana</label><input type="text" value="' + escapeHtml(r.sumberDana || '') + '" oninput="state.tqm.plan5w2h[' + i + '].sumberDana=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div><label style="font-size:0.66rem;font-weight:600;">Jalur Eksekusi</label><select onchange="state.tqm.plan5w2h[' + i + '].jalurEksekusi=this.value; triggerPreviewRefresh(\'' + anc + '\')">' + jalOpts + '</select></div>' +
        '</div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// TARIK 5W+2H -> RESET MATRIKS RUK (TAB 3)
function push5W2HToRukMatrix() {
    var allPlan = state.tqm.plan5w2h || [];
    if (allPlan.length === 0) {
        alert('Tabel Rencana 5W+2H di Tab 1 masih kosong.');
        return;
    }
    var src = allPlan.filter(function (p) { return p.jalurEksekusi !== 'Implementasi TQM Segera'; });
    if (src.length === 0) src = allPlan;

    if (!confirm('Matriks RUK (Tab 3) akan DIRESET dan diisi ulang dengan ' + src.length + ' kegiatan dari Rencana 5W+2H saat ini.\n(Kegiatan tambahan lain seperti RAB/TOR BOK dapat ditambahkan setelahnya di Tab 3). Lanjutkan?')) {
        return;
    }

    var yr = getPlanningYear();
    var klasterDef = (document.getElementById('cfgKlasterUtama') && document.getElementById('cfgKlasterUtama').value) || 'Program Perbaikan TQM';
    var smartDef = (state.tqm.initialGoal && state.tqm.initialGoal.smartNarasi) ? state.tqm.initialGoal.smartNarasi : 'Tercapainya target Initial Goal SMART';

    state.ruk.matriks = src.map(function (p) {
        var isNon = (p.kategori && p.kategori !== 'Beranggaran');
        var est = isNon ? 0 : (parseFloat(p.estimasiBiaya) || 0);
        return {
            id: nextUid('ruk'),
            planId: p.id,
            asalKegiatan: 'Hasil TQM (5W+2H)',
            upaya: klasterDef,
            kegiatan: p.what || p.solusiRef || '',
            tujuan: (p.why || 'Menyelesaikan akar penyebab [' + (p.kodeAkar || 'Dominan') + ']'),
            sasaran: 'Seluruh unit/sasaran sesuai Target SMART',
            targetSasaran: p.intermediateTarget || '100% Sasaran Terjangkau',
            pj: p.who || 'PJ Terkait',
            kebutuhanSD: p.how || '',
            mitra: 'Lintas Klaster / Lintas Sektor Terkait',
            waktu: p.when || ('Jan–Des ' + yr),
            lokasi: p.where || 'UPTD Puskesmas Jambesari',
            months: [true,true,true,true,true,true,true,true,true,true,true,true],
            volume: 1, satuan: 'Paket', frekuensi: isNon ? 12 : 1, satuanFrek: isNon ? 'Bulan' : 'Tahun',
            hargaSatuan: est,
            sumberDana: isNon ? (p.sumberDana || p.kategori) : (p.sumberDana || 'BLUD'),
            kategoriAnggaran: p.kategori || 'Beranggaran',
            statusFinal: 'Disetujui Final',
            indikatorKinerja: p.intermediateTarget || smartDef
        };
    });

    syncLampiranRukFromAnalysis(true);
    renderRukMatrixBuilder();
    if (typeof setDocMode === 'function') setDocMode('ruk');
    triggerPreviewRefresh('ruk-matriks');
}

// ==========================================================================
// TAB 3: EDITOR RUK MANDIRI, SINKRON LAMPIRAN & INTEGRASI KE RPK TAHUNAN
// ==========================================================================

function syncLampiranTqmFromAnalysis(silent) {
    var synced = buildSyncedLampiranTqm(state.tqm, getPlanningYear(), getBaseDataYear());
    if (!state.tqm.lampirans || state.tqm.lampirans.length === 0) state.tqm.lampirans = [synced];
    else state.tqm.lampirans[0] = synced;
    renderDocLampiransBuilder('tqm');
    if (!silent) triggerPreviewRefresh('tqm-lamp-0');
}

function syncLampiranRukFromAnalysis(silent) {
    var synced = buildSyncedLampiranRuk(state.ruk, state.tqm, getPlanningYear(), getBaseDataYear());
    if (!state.ruk.lampirans || state.ruk.lampirans.length === 0) state.ruk.lampirans = [synced];
    else state.ruk.lampirans[0] = synced;
    renderDocLampiransBuilder('ruk');
    if (!silent) triggerPreviewRefresh('ruk-lamp-0');
}

function addRukMatrixRow() {
    var idx = state.ruk.matriks.length;
    state.ruk.matriks.push({
        id: nextUid('ruk'), planId: '', asalKegiatan: 'Tambahan Manual', upaya: 'Klaster / Program',
        kegiatan: '', tujuan: '', sasaran: '', targetSasaran: '', pj: '', kebutuhanSD: '', mitra: '',
        waktu: 'Jan–Des ' + getPlanningYear(), lokasi: 'UPTD Puskesmas Jambesari',
        months: [true,true,true,true,true,true,true,true,true,true,true,true],
        volume: 1, satuan: 'Paket', frekuensi: 1, satuanFrek: 'Kali', hargaSatuan: 0,
        sumberDana: 'BOK', kategoriAnggaran: 'Beranggaran', statusFinal: 'Disetujui Final', indikatorKinerja: ''
    });
    renderRukMatrixBuilder();
    triggerPreviewRefresh('ruk-mat-' + idx);
}

function removeRukMatrixRow(idx) {
    state.ruk.matriks.splice(idx, 1);
    renderRukMatrixBuilder();
    triggerPreviewRefresh('ruk-matriks');
}

function moveRukMatrixRow(idx, delta) {
    var arr = state.ruk.matriks;
    var t = idx + delta;
    if (t < 0 || t >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[t]; arr[t] = tmp;
    renderRukMatrixBuilder();
    triggerPreviewRefresh('ruk-mat-' + t);
}

function updateRukMatrixCalcField(idx, field, val) {
    var r = state.ruk.matriks[idx];
    if (!r) return;
    if (field === 'volume' || field === 'frekuensi' || field === 'hargaSatuan') r[field] = parseFloat(val) || 0;
    else r[field] = val;
    var subEl = document.getElementById('rukMatSub_' + idx);
    if (subEl) {
        subEl.textContent = r.kategoriAnggaran === 'Beranggaran'
            ? formatRupiah(computeRowAmount(r))
            : ('Rp 0 (' + r.kategoriAnggaran + ')');
    }
    schedulePreviewUpdate('ruk-mat-' + idx);
}

function toggleRukMonth(rowIdx, mIdx, checked) {
    var r = state.ruk.matriks[rowIdx];
    if (!r) return;
    if (!Array.isArray(r.months) || r.months.length !== 12) {
        r.months = [false,false,false,false,false,false,false,false,false,false,false,false];
    }
    r.months[mIdx] = !!checked;
    r.waktu = formatMonthsSummary(r.months) + ' ' + getPlanningYear();
    var pill = document.getElementById('rukMPill_' + rowIdx + '_' + mIdx);
    if (pill) pill.classList.toggle('checked', !!checked);
    triggerPreviewRefresh('ruk-mat-' + rowIdx);
}

function renderRukMatrixBuilder() {
    var el = document.getElementById('rukMatrixContainer');
    if (!el) return;
    var arr = state.ruk.matriks || [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada usulan kegiatan di Matriks RUK.</div>';
        return;
    }
    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'ruk-mat-' + i;
        if (!Array.isArray(r.months) || r.months.length !== 12) {
            r.months = [true,true,true,true,true,true,true,true,true,true,true,true];
        }
        var chipCls = r.statusFinal === 'Disetujui Final' ? 'is-final' : (r.statusFinal === 'Ditunda' ? 'is-tunda' : 'is-draft');
        var asalLbl = r.asalKegiatan || (r.planId ? 'Hasil TQM (5W+2H)' : 'Tambahan (RAB/TOR / Lainnya)');
        var katOpts = KATEGORI_RUK_OPTS.map(function (k) {
            return '<option value="' + k + '"' + (r.kategoriAnggaran === k ? ' selected' : '') + '>' + k + '</option>';
        }).join('');
        var stOpts = STATUS_RUK_OPTS.map(function (s) {
            return '<option value="' + s + '"' + (r.statusFinal === s ? ' selected' : '') + '>' + s + '</option>';
        }).join('');

        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header">' +
            '<span>Usulan #' + (i + 1) + ' <span class="status-chip is-code">' + escapeHtml(asalLbl) + '</span> <span class="status-chip ' + chipCls + '">' + escapeHtml(r.statusFinal) + '</span></span>' +
            '<div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRukMatrixRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < arr.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRukMatrixRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeRukMatrixRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Upaya / Klaster</label><input type="text" value="' + escapeHtml(r.upaya) + '" oninput="state.ruk.matriks[' + i + '].upaya=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Status Persetujuan Final</label><select onchange="state.ruk.matriks[' + i + '].statusFinal=this.value; renderRukMatrixBuilder(); triggerPreviewRefresh(\'' + anc + '\')">' + stOpts + '</select></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Kegiatan Usulan</label><textarea rows="2" oninput="state.ruk.matriks[' + i + '].kegiatan=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.kegiatan) + '</textarea></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Tujuan Kegiatan</label><input type="text" value="' + escapeHtml(r.tujuan) + '" oninput="state.ruk.matriks[' + i + '].tujuan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sasaran</label><input type="text" value="' + escapeHtml(r.sasaran) + '" oninput="state.ruk.matriks[' + i + '].sasaran=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Target Sasaran</label><input type="text" value="' + escapeHtml(r.targetSasaran) + '" oninput="state.ruk.matriks[' + i + '].targetSasaran=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Penanggung Jawab</label><input type="text" value="' + escapeHtml(r.pj) + '" oninput="state.ruk.matriks[' + i + '].pj=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Lokasi Pelaksanaan</label><input type="text" value="' + escapeHtml(r.lokasi) + '" oninput="state.ruk.matriks[' + i + '].lokasi=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Kebutuhan Sumber Daya</label><input type="text" value="' + escapeHtml(r.kebutuhanSD) + '" oninput="state.ruk.matriks[' + i + '].kebutuhanSD=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Mitra Kerja</label><input type="text" value="' + escapeHtml(r.mitra) + '" oninput="state.ruk.matriks[' + i + '].mitra=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Kategori Pembiayaan</label><select onchange="state.ruk.matriks[' + i + '].kategoriAnggaran=this.value; renderRukMatrixBuilder(); triggerPreviewRefresh(\'' + anc + '\')">' + katOpts + '</select></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sumber Dana / Integrasi</label><input type="text" value="' + escapeHtml(r.sumberDana) + '" oninput="state.ruk.matriks[' + i + '].sumberDana=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';

        if (r.kategoriAnggaran === 'Beranggaran') {
            html += '<div class="rab-calc-grid">' +
                '<div><label style="font-size:0.65rem;font-weight:600;">Vol.</label><input type="number" min="0" step="any" value="' + (r.volume || 0) + '" oninput="updateRukMatrixCalcField(' + i + ',\'volume\',this.value)"></div>' +
                '<div><label style="font-size:0.65rem;font-weight:600;">Satuan</label><input type="text" value="' + escapeHtml(r.satuan) + '" oninput="updateRukMatrixCalcField(' + i + ',\'satuan\',this.value)"></div>' +
                '<div><label style="font-size:0.65rem;font-weight:600;">Frek.</label><input type="number" min="0" step="any" value="' + (r.frekuensi || 0) + '" oninput="updateRukMatrixCalcField(' + i + ',\'frekuensi\',this.value)"></div>' +
                '<div><label style="font-size:0.65rem;font-weight:600;">Sat. Frek.</label><input type="text" value="' + escapeHtml(r.satuanFrek) + '" oninput="updateRukMatrixCalcField(' + i + ',\'satuanFrek\',this.value)"></div>' +
            '</div>';
            html += '<div class="form-group" style="margin-top:5px; margin-bottom:5px;"><label>Harga Satuan (Rp)</label><input type="number" min="0" step="500" value="' + (r.hargaSatuan || 0) + '" oninput="updateRukMatrixCalcField(' + i + ',\'hargaSatuan\',this.value)"></div>';
        }

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Indikator Kinerja / Output</label><input type="text" value="' + escapeHtml(r.indikatorKinerja) + '" oninput="state.ruk.matriks[' + i + '].indikatorKinerja=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';

        html += '<label style="font-size:0.67rem;font-weight:600;color:#334155;">Rencana Bulan Pelaksanaan:</label>';
        html += '<div class="gantt-month-grid">';
        for (var m = 0; m < 12; m++) {
            var chk = !!r.months[m];
            html += '<label id="rukMPill_' + i + '_' + m + '" class="gantt-month-pill' + (chk ? ' checked' : '') + '">' +
                '<input type="checkbox"' + (chk ? ' checked' : '') + ' onchange="toggleRukMonth(' + i + ',' + m + ',this.checked)">' +
                '<span>' + MONTH_SHORT[m] + '</span></label>';
        }
        html += '</div>';

        html += '<div class="rab-subtotal-bar"><span>Estimasi Biaya RUK:</span><span id="rukMatSub_' + i + '">' +
            (r.kategoriAnggaran === 'Beranggaran' ? formatRupiah(computeRowAmount(r)) : ('Rp 0 (' + escapeHtml(r.kategoriAnggaran) + ')')) +
            '</span></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// SINKRONISASI PIPELINE: RUK FINAL -> RPK TAHUNAN -> RPK BULANAN -> PERUBAHAN
// ==========================================================================

function syncRukFinalToRpkTahunan() {
    var finals = (state.ruk.matriks || []).filter(function (r) { return r.statusFinal === 'Disetujui Final'; });
    if (finals.length === 0) {
        alert('Tidak ada kegiatan pada Matriks RUK yang berstatus "Disetujui Final".');
        return;
    }
    if (!confirm('Sinkronkan ' + finals.length + ' kegiatan berstatus "Disetujui Final" dari RUK ke RPK Tahunan?')) return;
    state.rpkTahunan.rows = buildDerivedRpkTahunanRows(state.ruk.matriks);
    renderRpkTahunanBuilder();
    if (typeof setDocMode === 'function') setDocMode('rpk_tahunan');
    triggerPreviewRefresh('rpkt-matriks');
}

function breakdownRpkTahunanToBulanan() {
    var src = state.rpkTahunan.rows || [];
    if (src.length === 0) {
        alert('Matriks RPK Tahunan masih kosong.');
        return;
    }
    var mIdx = state.rpkBulanan.selectedMonth || 0;
    var yr = getPlanningYear();
    if (!confirm('Breakdown kegiatan RPK Tahunan untuk Bulan ' + MONTH_FULL[mIdx] + ' ' + yr + ' ke RPK Bulanan?')) return;
    var allDerived = buildDerivedRpkBulananData(src, yr);
    state.rpkBulanan.monthsData[mIdx] = allDerived.monthsData[mIdx];
    renderRpkBulananBuilder();
    populatePerubahanSourceSelect();
    if (typeof setDocMode === 'function') setDocMode('rpk_bulanan');
    triggerPreviewRefresh('rpkb-month-' + mIdx);
}

function breakdownAllMonthsFromRpkTahunan(goToTab) {
    var src = state.rpkTahunan.rows || [];
    if (src.length === 0) {
        alert('Matriks RPK Tahunan masih kosong.');
        return;
    }
    var yr = getPlanningYear();
    if (!confirm('Breakdown otomatis seluruh 12 bulan (Januari–Desember ' + yr + ') dari RPK Tahunan ke RPK Bulanan?')) return;
    var allDerived = buildDerivedRpkBulananData(src, yr);
    state.rpkBulanan.monthsData = allDerived.monthsData;
    state.rpkBulanan.printScope = 'all_filled';
    setVal('rpkBlnPrintScope', 'all_filled');
    renderRpkBulananBuilder();
    populatePerubahanSourceSelect();
    if (goToTab && typeof setDocMode === 'function') setDocMode('rpk_bulanan');
    triggerPreviewRefresh('rpkb-matriks');
}

function openPerubahanForActiveMonth() {
    var mIdx = state.rpkBulanan.selectedMonth || 0;
    state.perubahanRpk.selectedMonth = mIdx;
    setVal('perubMonth', String(mIdx));
    populatePerubahanSourceSelect();
    renderPerubahanBuilder();
    if (typeof setDocMode === 'function') setDocMode('perubahan_rpk');
    triggerPreviewRefresh('perub-matriks');
}

// ==========================================================================
// TAB 4: EDITOR RPK TAHUNAN
// ==========================================================================

function addRpkTahunanRow() {
    var idx = state.rpkTahunan.rows.length;
    state.rpkTahunan.rows.push({
        id: nextUid('rpkt'), rukId: '', upaya: '', kegiatan: '', tujuan: '', sasaran: '', targetSasaran: '',
        pj: '', volumeKegiatan: '', lokasi: '', jadwalText: 'Jan–Des',
        months: [true,true,true,true,true,true,true,true,true,true,true,true],
        volume: 1, satuan: 'Paket', frekuensi: 1, satuanFrek: 'Kali', hargaSatuan: 0, paguRuk: 0,
        sumberDana: 'BLUD', kategoriAnggaran: 'Beranggaran', output: ''
    });
    renderRpkTahunanBuilder();
    triggerPreviewRefresh('rpkt-row-' + idx);
}

function removeRpkTahunanRow(idx) {
    state.rpkTahunan.rows.splice(idx, 1);
    renderRpkTahunanBuilder();
    triggerPreviewRefresh('rpkt-matriks');
}

function moveRpkTahunanRow(idx, delta) {
    var arr = state.rpkTahunan.rows;
    var t = idx + delta;
    if (t < 0 || t >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[t]; arr[t] = tmp;
    renderRpkTahunanBuilder();
    triggerPreviewRefresh('rpkt-row-' + t);
}

function updateRpkThnCalcField(idx, field, val) {
    var r = state.rpkTahunan.rows[idx];
    if (!r) return;
    if (field === 'volume' || field === 'frekuensi' || field === 'hargaSatuan') r[field] = parseFloat(val) || 0;
    else r[field] = val;
    r.volumeKegiatan = formatNumberID(r.volume) + ' ' + (r.satuan || 'Paket') + ' × ' + formatNumberID(r.frekuensi) + ' ' + (r.satuanFrek || 'Kali');
    var subEl = document.getElementById('rpkThnSub_' + idx);
    if (subEl) {
        subEl.textContent = r.kategoriAnggaran === 'Beranggaran'
            ? formatRupiah(computeRowAmount(r))
            : ('Rp 0 (' + r.kategoriAnggaran + ')');
    }
    schedulePreviewUpdate('rpkt-row-' + idx);
}

function toggleRpkThnMonth(rowIdx, mIdx, checked) {
    var r = state.rpkTahunan.rows[rowIdx];
    if (!r) return;
    if (!Array.isArray(r.months) || r.months.length !== 12) {
        r.months = [false,false,false,false,false,false,false,false,false,false,false,false];
    }
    r.months[mIdx] = !!checked;
    r.jadwalText = formatMonthsSummary(r.months);
    var pill = document.getElementById('rpktMPill_' + rowIdx + '_' + mIdx);
    if (pill) pill.classList.toggle('checked', !!checked);
    triggerPreviewRefresh('rpkt-row-' + rowIdx);
}

function renderRpkTahunanBuilder() {
    var el = document.getElementById('rpkTahunanRowsContainer');
    if (!el) return;
    var arr = state.rpkTahunan.rows || [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada kegiatan RPK Tahunan. Klik "Tarik RUK Final" atau gunakan AI di atas.</div>';
        return;
    }
    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'rpkt-row-' + i;
        var katOpts = KATEGORI_RUK_OPTS.map(function (k) {
            return '<option value="' + k + '"' + (r.kategoriAnggaran === k ? ' selected' : '') + '>' + k + '</option>';
        }).join('');
        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header"><span>RPK Thn #' + (i + 1) + '</span><div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRpkTahunanRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < arr.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRpkTahunanRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeRpkTahunanRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Upaya / Klaster</label><input type="text" value="' + escapeHtml(r.upaya) + '" oninput="state.rpkTahunan.rows[' + i + '].upaya=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Penanggung Jawab</label><input type="text" value="' + escapeHtml(r.pj) + '" oninput="state.rpkTahunan.rows[' + i + '].pj=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Kegiatan RPK Tahunan</label><textarea rows="2" oninput="state.rpkTahunan.rows[' + i + '].kegiatan=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.kegiatan) + '</textarea></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Target Sasaran</label><input type="text" value="' + escapeHtml(r.targetSasaran) + '" oninput="state.rpkTahunan.rows[' + i + '].targetSasaran=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Lokasi</label><input type="text" value="' + escapeHtml(r.lokasi) + '" oninput="state.rpkTahunan.rows[' + i + '].lokasi=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Kategori</label><select onchange="state.rpkTahunan.rows[' + i + '].kategoriAnggaran=this.value; renderRpkTahunanBuilder(); triggerPreviewRefresh(\'' + anc + '\')">' + katOpts + '</select></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sumber Dana</label><input type="text" value="' + escapeHtml(r.sumberDana) + '" oninput="state.rpkTahunan.rows[' + i + '].sumberDana=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';

        if (r.kategoriAnggaran === 'Beranggaran') {
            html += '<div class="rab-calc-grid">' +
                '<div><label style="font-size:0.65rem;font-weight:600;">Vol.</label><input type="number" min="0" step="any" value="' + (r.volume || 0) + '" oninput="updateRpkThnCalcField(' + i + ',\'volume\',this.value)"></div>' +
                '<div><label style="font-size:0.65rem;font-weight:600;">Satuan</label><input type="text" value="' + escapeHtml(r.satuan) + '" oninput="updateRpkThnCalcField(' + i + ',\'satuan\',this.value)"></div>' +
                '<div><label style="font-size:0.65rem;font-weight:600;">Frek.</label><input type="number" min="0" step="any" value="' + (r.frekuensi || 0) + '" oninput="updateRpkThnCalcField(' + i + ',\'frekuensi\',this.value)"></div>' +
                '<div><label style="font-size:0.65rem;font-weight:600;">Sat. Frek.</label><input type="text" value="' + escapeHtml(r.satuanFrek) + '" oninput="updateRpkThnCalcField(' + i + ',\'satuanFrek\',this.value)"></div>' +
            '</div>';
            html += '<div class="form-group" style="margin-top:5px; margin-bottom:5px;"><label>Harga Satuan Definitif (Rp)</label><input type="number" min="0" step="500" value="' + (r.hargaSatuan || 0) + '" oninput="updateRpkThnCalcField(' + i + ',\'hargaSatuan\',this.value)"></div>';
        }

        html += '<label style="font-size:0.67rem;font-weight:600;color:#334155;">Jadwal 12 Bulan (Dasar Breakdown RPK Bulanan):</label>';
        html += '<div class="gantt-month-grid">';
        for (var m = 0; m < 12; m++) {
            var chk = !!(r.months && r.months[m]);
            html += '<label id="rpktMPill_' + i + '_' + m + '" class="gantt-month-pill' + (chk ? ' checked' : '') + '">' +
                '<input type="checkbox"' + (chk ? ' checked' : '') + ' onchange="toggleRpkThnMonth(' + i + ',' + m + ',this.checked)">' +
                '<span>' + MONTH_SHORT[m] + '</span></label>';
        }
        html += '</div>';

        html += '<div class="rab-subtotal-bar"><span>Pagu Definitif RPK:</span><span id="rpkThnSub_' + i + '">' +
            (r.kategoriAnggaran === 'Beranggaran' ? formatRupiah(computeRowAmount(r)) : ('Rp 0 (' + escapeHtml(r.kategoriAnggaran) + ')')) +
            '</span></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// TAB 5: EDITOR RPK BULANAN
// ==========================================================================

function onRpkBulanChange(val) {
    var mIdx = parseInt(val, 10);
    if (isNaN(mIdx) || mIdx < 0 || mIdx > 11) mIdx = 0;
    state.rpkBulanan.selectedMonth = mIdx;
    setVal('rpkBlnCatatanLokmin', (state.rpkBulanan.monthlyNotes && state.rpkBulanan.monthlyNotes[mIdx]) || '');
    renderRpkBulananBuilder();
    triggerPreviewRefresh('rpkb-month-' + mIdx);
}

function setActiveMonthNote(val) {
    var mIdx = state.rpkBulanan.selectedMonth || 0;
    if (!Array.isArray(state.rpkBulanan.monthlyNotes)) state.rpkBulanan.monthlyNotes = new Array(12).fill('');
    state.rpkBulanan.monthlyNotes[mIdx] = val;
    schedulePreviewUpdate('rpkb-note-' + mIdx);
}

function addRpkBulananRow() {
    var mIdx = state.rpkBulanan.selectedMonth || 0;
    if (!state.rpkBulanan.monthsData[mIdx]) state.rpkBulanan.monthsData[mIdx] = [];
    var idx = state.rpkBulanan.monthsData[mIdx].length;
    state.rpkBulanan.monthsData[mIdx].push({
        id: nextUid('rpkb'), rpkThnId: '', upaya: '', kegiatan: '', tujuan: '', sasaran: '', targetSasaran: '',
        pj: '', volumeBulan: '1 Kali', tanggalPelaksanaan: 'Minggu ke-2 ' + MONTH_FULL[mIdx] + ' ' + getPlanningYear(),
        lokasi: 'UPTD Puskesmas Jambesari', biayaBulan: 0, sumberDana: 'BLUD', output: ''
    });
    renderRpkBulananBuilder();
    populatePerubahanSourceSelect();
    triggerPreviewRefresh('rpkb-row-' + mIdx + '-' + idx);
}

function removeRpkBulananRow(idx) {
    var mIdx = state.rpkBulanan.selectedMonth || 0;
    state.rpkBulanan.monthsData[mIdx].splice(idx, 1);
    renderRpkBulananBuilder();
    populatePerubahanSourceSelect();
    triggerPreviewRefresh('rpkb-month-' + mIdx);
}

function moveRpkBulananRow(idx, delta) {
    var mIdx = state.rpkBulanan.selectedMonth || 0;
    var arr = state.rpkBulanan.monthsData[mIdx];
    var t = idx + delta;
    if (t < 0 || t >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[t]; arr[t] = tmp;
    renderRpkBulananBuilder();
    triggerPreviewRefresh('rpkb-row-' + mIdx + '-' + t);
}

function renderRpkBulananBuilder() {
    var mIdx = state.rpkBulanan.selectedMonth || 0;
    var lbl = document.getElementById('lblRpkBlnList');
    if (lbl) lbl.innerHTML = '<i class="fa-solid fa-list-check"></i> Rincian Kegiatan Bulan ' + MONTH_FULL[mIdx];

    var el = document.getElementById('rpkBulananRowsContainer');
    if (!el) return;
    var arr = (state.rpkBulanan.monthsData && state.rpkBulanan.monthsData[mIdx]) ? state.rpkBulanan.monthsData[mIdx] : [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada kegiatan terjadwal pada Bulan ' + MONTH_FULL[mIdx] + '.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'rpkb-row-' + mIdx + '-' + i;
        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header"><span>Keg. ' + MONTH_SHORT[mIdx] + ' #' + (i + 1) + '</span><div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRpkBulananRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < arr.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRpkBulananRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeRpkBulananRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Kegiatan Operasional</label><textarea rows="2" oninput="state.rpkBulanan.monthsData[' + mIdx + '][' + i + '].kegiatan=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.kegiatan) + '</textarea></div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Hari / Tanggal / Minggu</label><input type="text" value="' + escapeHtml(r.tanggalPelaksanaan) + '" oninput="state.rpkBulanan.monthsData[' + mIdx + '][' + i + '].tanggalPelaksanaan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Lokasi Spesifik</label><input type="text" value="' + escapeHtml(r.lokasi) + '" oninput="state.rpkBulanan.monthsData[' + mIdx + '][' + i + '].lokasi=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Volume Bulan Ini</label><input type="text" value="' + escapeHtml(r.volumeBulan) + '" oninput="state.rpkBulanan.monthsData[' + mIdx + '][' + i + '].volumeBulan=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Pelaksana / PJ</label><input type="text" value="' + escapeHtml(r.pj) + '" oninput="state.rpkBulanan.monthsData[' + mIdx + '][' + i + '].pj=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Biaya Bulan Ini (Rp)</label><input type="number" min="0" step="500" value="' + (r.biayaBulan || 0) + '" oninput="state.rpkBulanan.monthsData[' + mIdx + '][' + i + '].biayaBulan=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Sumber Dana</label><input type="text" value="' + escapeHtml(r.sumberDana) + '" oninput="state.rpkBulanan.monthsData[' + mIdx + '][' + i + '].sumberDana=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:0;"><label>Target Output Bulanan</label><input type="text" value="' + escapeHtml(r.output) + '" oninput="state.rpkBulanan.monthsData[' + mIdx + '][' + i + '].output=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// TAB 6: EDITOR PERUBAHAN RPK BULANAN (AUDIT TRAIL SEMULA VS MENJADI)
// ==========================================================================

function onPerubahanMonthChange(val) {
    var mIdx = parseInt(val, 10);
    if (isNaN(mIdx) || mIdx < 0 || mIdx > 11) mIdx = 0;
    state.perubahanRpk.selectedMonth = mIdx;
    populatePerubahanSourceSelect();
    renderPerubahanBuilder();
    triggerPreviewRefresh('perub-matriks');
}

function populatePerubahanSourceSelect() {
    var sel = document.getElementById('perubSourceActivitySelect');
    if (!sel) return;
    var mIdx = state.perubahanRpk.selectedMonth || 0;
    var srcRows = (state.rpkBulanan.monthsData && state.rpkBulanan.monthsData[mIdx]) ? state.rpkBulanan.monthsData[mIdx] : [];
    if (srcRows.length === 0) {
        sel.innerHTML = '<option value="">-- Tidak ada kegiatan di RPK Bulan ' + MONTH_FULL[mIdx] + ' --</option>';
        return;
    }
    var html = '<option value="">-- Pilih kegiatan RPK Bulan ' + MONTH_FULL[mIdx] + ' yang mengalami perubahan --</option>';
    for (var i = 0; i < srcRows.length; i++) {
        var r = srcRows[i];
        html += '<option value="' + escapeHtml(r.id) + '">' + (i + 1) + '. ' + escapeHtml((r.kegiatan || '').slice(0, 75)) + ' (' + formatRupiah(r.biayaBulan || 0) + ')</option>';
    }
    sel.innerHTML = html;
}

function pullSelectedRpkToPerubahan() {
    var sel = document.getElementById('perubSourceActivitySelect');
    var srcId = sel ? sel.value : '';
    var mIdx = state.perubahanRpk.selectedMonth || 0;
    var srcRows = (state.rpkBulanan.monthsData && state.rpkBulanan.monthsData[mIdx]) ? state.rpkBulanan.monthsData[mIdx] : [];
    var found = null;
    for (var i = 0; i < srcRows.length; i++) {
        if (srcRows[i].id === srcId) { found = srcRows[i]; break; }
    }
    if (!found) {
        alert('Pilih terlebih dahulu kegiatan dari dropdown RPK Bulan ' + MONTH_FULL[mIdx] + '.');
        return;
    }
    if (!state.perubahanRpk.monthsData[mIdx]) state.perubahanRpk.monthsData[mIdx] = [];
    var idx = state.perubahanRpk.monthsData[mIdx].length;
    state.perubahanRpk.monthsData[mIdx].push({
        id: nextUid('prb'), sourceRpkId: found.id, isIncidental: false,
        upaya: found.upaya || '', kegiatan: found.kegiatan || '', jenisPerubahan: 'Pergeseran Jadwal',
        semulaJadwal: found.tanggalPelaksanaan || '-', semulaLokasi: found.lokasi || '-',
        semulaVolume: found.volumeBulan || '-', semulaBiaya: parseFloat(found.biayaBulan) || 0,
        menjadiJadwal: found.tanggalPelaksanaan || '-', menjadiLokasi: found.lokasi || '-',
        menjadiVolume: found.volumeBulan || '-', menjadiBiaya: parseFloat(found.biayaBulan) || 0,
        alasanPerubahan: '', dampakTarget: '', tindakLanjut: ''
    });
    renderPerubahanBuilder();
    triggerPreviewRefresh('perub-row-' + idx);
}

function addIncidentalPerubahanRow() {
    var mIdx = state.perubahanRpk.selectedMonth || 0;
    if (!state.perubahanRpk.monthsData[mIdx]) state.perubahanRpk.monthsData[mIdx] = [];
    var idx = state.perubahanRpk.monthsData[mIdx].length;
    state.perubahanRpk.monthsData[mIdx].push({
        id: nextUid('prb'), sourceRpkId: '', isIncidental: true,
        upaya: 'Kegiatan Insidentil / Respon Cepat', kegiatan: '', jenisPerubahan: 'Kegiatan Baru Insidentil',
        semulaJadwal: 'Tidak terjadwal di RPK Awal', semulaLokasi: '-', semulaVolume: '-', semulaBiaya: 0,
        menjadiJadwal: 'Minggu ke-3 ' + MONTH_FULL[mIdx] + ' ' + getPlanningYear(),
        menjadiLokasi: 'Wilayah Kerja Puskesmas', menjadiVolume: '1 Kegiatan', menjadiBiaya: 0,
        alasanPerubahan: '', dampakTarget: '', tindakLanjut: ''
    });
    renderPerubahanBuilder();
    triggerPreviewRefresh('perub-row-' + idx);
}

function removePerubahanRow(idx) {
    var mIdx = state.perubahanRpk.selectedMonth || 0;
    state.perubahanRpk.monthsData[mIdx].splice(idx, 1);
    renderPerubahanBuilder();
    triggerPreviewRefresh('perub-matriks');
}

function renderPerubahanBuilder() {
    var el = document.getElementById('perubRowsContainer');
    if (!el) return;
    var mIdx = state.perubahanRpk.selectedMonth || 0;
    var arr = (state.perubahanRpk.monthsData && state.perubahanRpk.monthsData[mIdx]) ? state.perubahanRpk.monthsData[mIdx] : [];
    if (arr.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada catatan perubahan untuk Bulan ' + MONTH_FULL[mIdx] + '.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var anc = 'perub-row-' + i;
        var jenisOpts = JENIS_PERUBAHAN_OPTS.map(function (j) {
            return '<option value="' + j + '"' + (r.jenisPerubahan === j ? ' selected' : '') + '>' + j + '</option>';
        }).join('');

        html += '<div class="builder-item-white">';
        html += '<div class="builder-item-header">' +
            '<span>Perubahan #' + (i + 1) + (r.isIncidental ? ' <span class="status-chip is-draft">Insidentil Baru</span>' : ' <span class="status-chip is-final">Dari RPK Bulanan</span>') + '</span>' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removePerubahanRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Jenis Perubahan</label><select onchange="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].jenisPerubahan=this.value; triggerPreviewRefresh(\'' + anc + '\')">' + jenisOpts + '</select></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Upaya / Klaster</label><input type="text" value="' + escapeHtml(r.upaya) + '" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].upaya=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Nama Kegiatan</label><textarea rows="2" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].kegiatan=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.kegiatan) + '</textarea></div>';

        html += '<div class="perub-semula-box">' +
            '<strong>Rencana SEMULA (Arsip RPK Bulanan):</strong><br>' +
            'Jadwal: ' + escapeHtml(r.semulaJadwal) + ' &bull; Lokasi: ' + escapeHtml(r.semulaLokasi) + '<br>' +
            'Volume: ' + escapeHtml(r.semulaVolume) + ' &bull; Biaya: <strong>' + formatRupiah(r.semulaBiaya || 0) + '</strong>' +
        '</div>';

        html += '<div class="perub-menjadi-box">' +
            '<label style="font-size:0.71rem;font-weight:700;color:#166534;margin-bottom:4px;display:block;">Rencana MENJADI (Setelah Perubahan):</label>' +
            '<div class="form-row" style="margin-bottom:4px;">' +
                '<div><label style="font-size:0.67rem;font-weight:600;">Jadwal Menjadi</label><input type="text" value="' + escapeHtml(r.menjadiJadwal) + '" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].menjadiJadwal=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
                '<div><label style="font-size:0.67rem;font-weight:600;">Lokasi Menjadi</label><input type="text" value="' + escapeHtml(r.menjadiLokasi) + '" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].menjadiLokasi=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '</div>' +
            '<div class="form-row">' +
                '<div><label style="font-size:0.67rem;font-weight:600;">Volume Menjadi</label><input type="text" value="' + escapeHtml(r.menjadiVolume) + '" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].menjadiVolume=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
                '<div><label style="font-size:0.67rem;font-weight:600;">Biaya Menjadi (Rp)</label><input type="number" min="0" step="500" value="' + (r.menjadiBiaya || 0) + '" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].menjadiBiaya=parseFloat(this.value)||0; schedulePreviewUpdate(\'' + anc + '\')"></div>' +
            '</div>' +
        '</div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Alasan / Kejadian Faktual Penyebab Perubahan</label><textarea rows="2" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].alasanPerubahan=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.alasanPerubahan) + '</textarea></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Dampak terhadap Target Bulanan / Tahunan</label><textarea rows="2" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].dampakTarget=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.dampakTarget) + '</textarea></div>';
        html += '<div class="form-group" style="margin-bottom:0;"><label>Tindak Lanjut Pengendalian / Kompensasi</label><textarea rows="2" oninput="state.perubahanRpk.monthsData[' + mIdx + '][' + i + '].tindakLanjut=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(r.tindakLanjut) + '</textarea></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// BUILDER MULTI-LAMPIRAN & TABEL DINAMIS (5 DOKUMEN OUTPUT)
// ==========================================================================

function getLampContainerId(docKey) {
    if (docKey === 'tqm') return 'tqmLampiransContainer';
    if (docKey === 'ruk') return 'rukLampiransContainer';
    if (docKey === 'rpkTahunan') return 'rpkTahunanLampiransContainer';
    if (docKey === 'rpkBulanan') return 'rpkBulananLampiransContainer';
    if (docKey === 'perubahanRpk') return 'perubLampiransContainer';
    return '';
}

function getLampAnchorPrefix(docKey) {
    if (docKey === 'tqm') return 'tqm-lamp';
    if (docKey === 'ruk') return 'ruk-lamp';
    if (docKey === 'rpkTahunan') return 'rpkt-lamp';
    if (docKey === 'rpkBulanan') return 'rpkb-lamp';
    return 'perub-lamp';
}

function addDocLampiran(docKey) {
    if (!state[docKey].lampirans) state[docKey].lampirans = [];
    var idx = state[docKey].lampirans.length;
    state[docKey].lampirans.push({
        judul: 'LAMPIRAN TAMBAHAN ' + (idx + 1),
        intro: '', outro: '', orientation: 'portrait', tables: []
    });
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + idx);
}

function removeDocLampiran(docKey, idx) {
    if (!confirm('Hapus Lampiran ini?')) return;
    state[docKey].lampirans.splice(idx, 1);
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh();
}

function moveDocLampiran(docKey, idx, delta) {
    var arr = state[docKey].lampirans;
    var t = idx + delta;
    if (t < 0 || t >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[t]; arr[t] = tmp;
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + t);
}

function setDocLampiranOrient(docKey, idx, val) {
    state[docKey].lampirans[idx].orientation = normalizeOrientation(val);
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + idx);
}

function addLampTable(docKey, lpIdx) {
    var lp = state[docKey].lampirans[lpIdx];
    if (!lp.tables) lp.tables = [];
    lp.tables.push({ judul: '', cols: ['No', 'Uraian', 'Target', 'Keterangan'], rows: [['1', '', '', '']] });
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + lpIdx);
}

function removeLampTable(docKey, lpIdx, tIdx) {
    state[docKey].lampirans[lpIdx].tables.splice(tIdx, 1);
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + lpIdx);
}

function addLampTableCol(docKey, lpIdx, tIdx) {
    var tbl = state[docKey].lampirans[lpIdx].tables[tIdx];
    tbl.cols.push('Kolom ' + (tbl.cols.length + 1));
    for (var r = 0; r < tbl.rows.length; r++) tbl.rows[r].push('');
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + lpIdx);
}

function removeLampTableCol(docKey, lpIdx, tIdx, cIdx) {
    var tbl = state[docKey].lampirans[lpIdx].tables[tIdx];
    if (tbl.cols.length <= 1) return;
    tbl.cols.splice(cIdx, 1);
    for (var r = 0; r < tbl.rows.length; r++) tbl.rows[r].splice(cIdx, 1);
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + lpIdx);
}

function addLampTableRow(docKey, lpIdx, tIdx) {
    var tbl = state[docKey].lampirans[lpIdx].tables[tIdx];
    tbl.rows.push(tbl.cols.map(function (_, i) { return i === 0 ? String(tbl.rows.length + 1) : ''; }));
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + lpIdx);
}

function removeLampTableRow(docKey, lpIdx, tIdx, rIdx) {
    state[docKey].lampirans[lpIdx].tables[tIdx].rows.splice(rIdx, 1);
    renderDocLampiransBuilder(docKey);
    triggerPreviewRefresh(getLampAnchorPrefix(docKey) + '-' + lpIdx);
}

function renderDocLampiransBuilder(docKey) {
    var el = document.getElementById(getLampContainerId(docKey));
    if (!el) return;
    var lamps = (state[docKey] && state[docKey].lampirans) ? state[docKey].lampirans : [];
    if (lamps.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic; margin-bottom:6px;">Belum ada lampiran. Klik "+ Tambah" bila diperlukan.</div>';
        return;
    }

    var pfx = getLampAnchorPrefix(docKey);
    var html = '';
    for (var i = 0; i < lamps.length; i++) {
        var lp = lamps[i];
        var orient = normalizeOrientation(lp.orientation);
        var lbl = lamps.length === 1 ? 'LAMPIRAN' : ('LAMPIRAN ' + getRoman(i));
        var anc = pfx + '-' + i;
        html += '<div class="builder-item">';
        html += '<div class="builder-item-header"><span>' + lbl + '</span><div class="builder-actions">';
        html += '<select class="orient-select' + (orient === 'landscape' ? ' is-land' : '') + '" onchange="setDocLampiranOrient(\'' + docKey + '\',' + i + ',this.value)">' +
            '<option value="portrait"' + (orient === 'portrait' ? ' selected' : '') + '>Portrait</option>' +
            '<option value="landscape"' + (orient === 'landscape' ? ' selected' : '') + '>Landscape</option>' +
        '</select>';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveDocLampiran(\'' + docKey + '\',' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < lamps.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveDocLampiran(\'' + docKey + '\',' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeDocLampiran(\'' + docKey + '\',' + i + ')"><i class="fa-solid fa-trash"></i></button></div></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Judul ' + lbl + ' (Rata Kiri)</label><input type="text" value="' + escapeHtml(lp.judul) + '" oninput="state.' + docKey + '.lampirans[' + i + '].judul=this.value; schedulePreviewUpdate(\'' + anc + '\')"></div>';
        html += '<div class="form-group" style="margin-bottom:5px;"><label>Narasi Pengantar Lampiran</label><textarea rows="2" oninput="state.' + docKey + '.lampirans[' + i + '].intro=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(lp.intro) + '</textarea></div>';

        var tbls = lp.tables || [];
        for (var t = 0; t < tbls.length; t++) {
            var tb = tbls[t];
            html += '<div class="tbl-builder-card">';
            html += '<div class="builder-item-header" style="margin-bottom:4px;"><span style="color:#0369a1;">Tabel #' + (t + 1) + '</span><div class="builder-actions">' +
                '<button type="button" class="btn btn-xs btn-primary" style="width:auto;" onclick="addLampTableCol(\'' + docKey + '\',' + i + ',' + t + ')">+ Kolom</button>' +
                '<button type="button" class="btn btn-xs btn-primary" style="width:auto;" onclick="addLampTableRow(\'' + docKey + '\',' + i + ',' + t + ')">+ Baris</button>' +
                '<button type="button" class="btn btn-xs btn-danger" onclick="removeLampTable(\'' + docKey + '\',' + i + ',' + t + ')"><i class="fa-solid fa-trash"></i></button>' +
            '</div></div>';
            html += '<input type="text" value="' + escapeHtml(tb.judul || '') + '" placeholder="Judul Tabel..." oninput="state.' + docKey + '.lampirans[' + i + '].tables[' + t + '].judul=this.value; schedulePreviewUpdate(\'' + anc + '\')">';
            html += '<div class="tbl-builder-scroll"><table class="tbl-editor-grid"><thead><tr>';
            for (var c = 0; c < tb.cols.length; c++) {
                html += '<th><div class="tbl-col-head-wrap"><input type="text" value="' + escapeHtml(tb.cols[c]) + '" oninput="state.' + docKey + '.lampirans[' + i + '].tables[' + t + '].cols[' + c + ']=this.value; schedulePreviewUpdate(\'' + anc + '\')">' +
                    '<button type="button" class="btn btn-xs btn-danger" onclick="removeLampTableCol(\'' + docKey + '\',' + i + ',' + t + ',' + c + ')"><i class="fa-solid fa-xmark"></i></button></div></th>';
            }
            html += '<th>Aksi</th></tr></thead><tbody>';
            for (var r = 0; r < tb.rows.length; r++) {
                html += '<tr>';
                for (var c2 = 0; c2 < tb.cols.length; c2++) {
                    var cv = (tb.rows[r] && tb.rows[r][c2] !== undefined) ? tb.rows[r][c2] : '';
                    html += '<td><input type="text" value="' + escapeHtml(cv) + '" oninput="state.' + docKey + '.lampirans[' + i + '].tables[' + t + '].rows[' + r + '][' + c2 + ']=this.value; schedulePreviewUpdate(\'' + anc + '\')"></td>';
                }
                html += '<td style="text-align:center;"><button type="button" class="btn btn-xs btn-danger" onclick="removeLampTableRow(\'' + docKey + '\',' + i + ',' + t + ',' + r + ')"><i class="fa-solid fa-trash"></i></button></td></tr>';
            }
            html += '</tbody></table></div></div>';
        }

        html += '<button type="button" class="btn btn-xs btn-outline" style="width:100%; margin-top:5px;" onclick="addLampTable(\'' + docKey + '\',' + i + ')"><i class="fa-solid fa-table"></i> + Tambah Tabel di ' + lbl + '</button>';
        html += '<div class="form-group" style="margin-top:5px; margin-bottom:0;"><label>Catatan Penutup Lampiran</label><textarea rows="2" oninput="state.' + docKey + '.lampirans[' + i + '].outro=this.value; schedulePreviewUpdate(\'' + anc + '\')">' + escapeHtml(lp.outro) + '</textarea></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// MESIN AI GEMINI 3.5 VIA CLOUDFLARE WORKERS + PEMBACA EXCEL .XLSX NATIVE
// ==========================================================================

var AI_STORAGE_URL_KEY = 'pusk_tqm_worker_url_v2';
var AI_STORAGE_TOKEN_KEY = 'pusk_tqm_worker_token_v2';
var DEFAULT_WORKER_URL = 'https://puskesmas-tqm-ai.sip-puskesmas-jambesari.workers.dev';
var DEFAULT_WORKER_TOKEN = 'Jambesari2027!';
var MAX_AI_FILE_BYTES = 4 * 1024 * 1024; // 4 MB tegas
var _aiToastTimer = null;

function sanitizeWorkerUrl(raw) {
    var s = String(raw || '').trim();
    if (!s) return '';
    var mdMatch = s.match(/\((https?:\/\/[^)\s]+)\)/i);
    if (mdMatch && mdMatch[1]) s = mdMatch[1];
    return s.replace(/^\[|\]$/g, '').trim();
}

function showAiToast(message, mode, autoHideMs) {
    var box = document.getElementById('aiToast');
    var icon = document.getElementById('aiToastIcon');
    var txt = document.getElementById('aiToastText');
    if (!box || !txt) return;
    if (_aiToastTimer) clearTimeout(_aiToastTimer);
    box.className = 'ai-toast no-print' + (mode === 'success' ? ' is-success' : (mode === 'error' ? ' is-error' : ''));
    if (icon) {
        icon.className = mode === 'success'
            ? 'fa-solid fa-circle-check'
            : (mode === 'error' ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-spinner fa-spin');
    }
    txt.textContent = message;
    box.style.display = 'flex';
    if (autoHideMs && autoHideMs > 0) {
        _aiToastTimer = setTimeout(function () { box.style.display = 'none'; }, autoHideMs);
    }
}

function loadAiConfigFromStorage() {
    var url = DEFAULT_WORKER_URL;
    var tok = DEFAULT_WORKER_TOKEN;
    try {
        var savedUrl = sanitizeWorkerUrl(localStorage.getItem(AI_STORAGE_URL_KEY));
        var savedTok = (localStorage.getItem(AI_STORAGE_TOKEN_KEY) || '').trim();
        if (savedUrl && /^https?:\/\//i.test(savedUrl)) {
            url = savedUrl;
            localStorage.setItem(AI_STORAGE_URL_KEY, url);
        }
        if (savedTok) tok = savedTok;
    } catch (e) {}
    setVal('cfgWorkerUrl', url);
    setVal('cfgWorkerToken', tok);
    updateAiStatusChip(Boolean(url), url === DEFAULT_WORKER_URL ? 'Siap (Default)' : 'Tersimpan');
}

function saveAiConfigSilent() {
    try {
        var url = sanitizeWorkerUrl(document.getElementById('cfgWorkerUrl').value);
        var tok = (document.getElementById('cfgWorkerToken').value || '').trim();
        localStorage.setItem(AI_STORAGE_URL_KEY, url);
        localStorage.setItem(AI_STORAGE_TOKEN_KEY, tok);
        updateAiStatusChip(Boolean(url), url ? 'Tersimpan' : 'Belum Disetel');
    } catch (e) {}
}

function resetAiConfigToDefault() {
    try {
        localStorage.removeItem(AI_STORAGE_URL_KEY);
        localStorage.removeItem(AI_STORAGE_TOKEN_KEY);
    } catch (e) {}
    setVal('cfgWorkerUrl', DEFAULT_WORKER_URL);
    setVal('cfgWorkerToken', DEFAULT_WORKER_TOKEN);
    updateAiStatusChip(true, 'Siap (Default)');
    var msg = document.getElementById('aiConnectionMsg');
    if (msg) msg.textContent = 'Setelan AI dikembalikan ke URL default: ' + DEFAULT_WORKER_URL;
}

function updateAiStatusChip(isReady, label) {
    var chip = document.getElementById('aiStatusChip');
    if (!chip) return;
    chip.textContent = label || (isReady ? 'Siap' : 'Belum Disetel');
    chip.className = 'status-chip ' + (isReady ? 'is-final' : 'is-draft');
}

async function testAiWorkerConnection() {
    var url = sanitizeWorkerUrl(document.getElementById('cfgWorkerUrl').value) || DEFAULT_WORKER_URL;
    setVal('cfgWorkerUrl', url);
    saveAiConfigSilent();
    var msg = document.getElementById('aiConnectionMsg');
    showAiToast('Menguji koneksi ke Cloudflare Worker...', 'loading');
    try {
        var resp = await fetch(url, { method: 'GET' });
        var data = await resp.json();
        if (resp.ok && data && data.ok && data.apiKeyConfigured) {
            updateAiStatusChip(true, 'Aktif (' + (data.model || 'Gemini') + ')');
            if (msg) msg.textContent = 'Terhubung ke ' + (data.service || 'Cloudflare Worker') + ' | Model: ' + (data.model || '-') + ' | API Key aktif.';
            showAiToast('Koneksi Cloudflare Worker + ' + (data.model || 'Gemini') + ' berhasil!', 'success', 3200);
        } else {
            updateAiStatusChip(false, 'Cek Secret');
            if (msg) msg.textContent = 'Worker merespons tetapi GEMINI_API_KEY belum terpasang atau bermasalah.';
            showAiToast('Worker aktif, namun GEMINI_API_KEY belum terkonfigurasi.', 'error', 4200);
        }
    } catch (err) {
        updateAiStatusChip(false, 'Gagal');
        if (msg) msg.textContent = 'Gagal terhubung: ' + err.message;
        showAiToast('Gagal terhubung ke Cloudflare Worker.', 'error', 4200);
    }
}

function formatFileSizeID(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2).replace('.', ',') + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

function updateRefCacheLabels() {
    var labels = document.querySelectorAll('.ref-cache-label');
    var cnt = sharedAiRefFiles.length;
    var names = sharedAiRefFiles.map(function (f) { return f.name; }).join(', ');
    var txt = cnt > 0
        ? ('Sertakan ' + cnt + ' file RAB/TOR tersimpan (' + names.slice(0, 60) + (names.length > 60 ? '..' : '') + ')')
        : 'Sertakan file RAB/TOR yang sudah diunggah sebelumnya (Belum ada file tersimpan)';
    for (var i = 0; i < labels.length; i++) labels[i].textContent = txt;
}

// Pembaca Excel .xlsx murni Vanilla JS (Zero-CDN)
function colLettersToIndex(letters) {
    var col = 0;
    for (var i = 0; i < letters.length; i++) col = col * 26 + (letters.charCodeAt(i) - 64);
    return Math.max(0, col - 1);
}

async function inflateRawBytesToText(compressedBytes) {
    if (typeof DecompressionStream === 'undefined') {
        throw new Error('Browser tidak mendukung dekompresi bawaan untuk .xlsx.');
    }
    var stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).text();
}

async function parseXlsxNative(arrayBuffer) {
    var bytes = new Uint8Array(arrayBuffer);
    var dv = new DataView(arrayBuffer);

    var eocdOffset = -1;
    var minOff = Math.max(0, bytes.length - 65557);
    for (var p = bytes.length - 22; p >= minOff; p--) {
        if (dv.getUint32(p, true) === 0x06054b50) { eocdOffset = p; break; }
    }
    if (eocdOffset < 0) throw new Error('Format file bukan arsip .xlsx yang valid.');

    var totalEntries = dv.getUint16(eocdOffset + 10, true);
    var cdOffset = dv.getUint32(eocdOffset + 16, true);
    var decoder = new TextDecoder('utf-8');
    var entries = {};
    var ptr = cdOffset;

    for (var i = 0; i < totalEntries; i++) {
        if (dv.getUint32(ptr, true) !== 0x02014b50) break;
        var method = dv.getUint16(ptr + 10, true);
        var compSize = dv.getUint32(ptr + 20, true);
        var nameLen = dv.getUint16(ptr + 28, true);
        var extraLen = dv.getUint16(ptr + 30, true);
        var commentLen = dv.getUint16(ptr + 32, true);
        var localOff = dv.getUint32(ptr + 42, true);
        var name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
        entries[name] = { method: method, compSize: compSize, localOff: localOff };
        ptr += 46 + nameLen + extraLen + commentLen;
    }

    async function readEntryText(name) {
        var meta = entries[name];
        if (!meta) return '';
        var lo = meta.localOff;
        var lNameLen = dv.getUint16(lo + 26, true);
        var lExtraLen = dv.getUint16(lo + 28, true);
        var start = lo + 30 + lNameLen + lExtraLen;
        var slice = bytes.subarray(start, start + meta.compSize);
        if (meta.method === 0) return decoder.decode(slice);
        if (meta.method === 8) return await inflateRawBytesToText(slice);
        return '';
    }

    var xmlParser = new DOMParser();
    var sharedStrings = [];
    if (entries['xl/sharedStrings.xml']) {
        var ssXml = await readEntryText('xl/sharedStrings.xml');
        var ssDoc = xmlParser.parseFromString(ssXml, 'application/xml');
        var siNodes = ssDoc.getElementsByTagName('si');
        for (var si = 0; si < siNodes.length; si++) {
            var tNodes = siNodes[si].getElementsByTagName('t');
            var combined = '';
            for (var tn = 0; tn < tNodes.length; tn++) combined += (tNodes[tn].textContent || '');
            sharedStrings.push(combined);
        }
    }

    var sheetNames = [];
    if (entries['xl/workbook.xml']) {
        var wbXml = await readEntryText('xl/workbook.xml');
        var wbDoc = xmlParser.parseFromString(wbXml, 'application/xml');
        var sNodes = wbDoc.getElementsByTagName('sheet');
        for (var sn = 0; sn < sNodes.length; sn++) sheetNames.push(sNodes[sn].getAttribute('name') || ('Sheet' + (sn + 1)));
    }

    var sheetKeys = Object.keys(entries).filter(function (k) {
        return /^xl\/worksheets\/sheet\d+\.xml$/i.test(k);
    }).sort(function (a, b) {
        return (parseInt(a.replace(/\D+/g, ''), 10) || 0) - (parseInt(b.replace(/\D+/g, ''), 10) || 0);
    });

    function csvCell(v) {
        var s = String(v === undefined || v === null ? '' : v).trim();
        if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
        return s;
    }

    var chunks = [];
    for (var sk = 0; sk < sheetKeys.length; sk++) {
        var xmlStr = await readEntryText(sheetKeys[sk]);
        var doc = xmlParser.parseFromString(xmlStr, 'application/xml');
        var rowNodes = doc.getElementsByTagName('row');
        var csvLines = [];

        for (var r = 0; r < rowNodes.length; r++) {
            var cNodes = rowNodes[r].getElementsByTagName('c');
            var rowArr = [];
            for (var c = 0; c < cNodes.length; c++) {
                var cell = cNodes[c];
                var ref = cell.getAttribute('r') || '';
                var colMatch = ref.match(/^([A-Z]+)/i);
                var colIdx = colMatch ? colLettersToIndex(colMatch[1].toUpperCase()) : c;
                var type = cell.getAttribute('t') || '';
                var val = '';

                if (type === 's') {
                    var vEl = cell.getElementsByTagName('v')[0];
                    var sIdx = vEl ? parseInt(vEl.textContent, 10) : -1;
                    val = (sIdx >= 0 && sharedStrings[sIdx] !== undefined) ? sharedStrings[sIdx] : '';
                } else if (type === 'inlineStr') {
                    var itNodes = cell.getElementsByTagName('t');
                    for (var it = 0; it < itNodes.length; it++) val += (itNodes[it].textContent || '');
                } else {
                    var vEl2 = cell.getElementsByTagName('v')[0];
                    val = vEl2 ? (vEl2.textContent || '') : '';
                }
                rowArr[colIdx] = val;
            }
            if (rowArr.some(function (x) { return x && String(x).trim() !== ''; })) {
                for (var fi = 0; fi < rowArr.length; fi++) if (rowArr[fi] === undefined) rowArr[fi] = '';
                csvLines.push(rowArr.map(csvCell).join(','));
            }
        }
        if (csvLines.length > 0) {
            chunks.push('[SHEET: ' + (sheetNames[sk] || ('Sheet' + (sk + 1))) + ']\n' + csvLines.join('\n'));
        }
    }
    if (chunks.length === 0) throw new Error('Tidak ditemukan data tabel pada file Excel .xlsx.');
    return chunks.join('\n\n');
}

function readSingleFileForAi(file) {
    return new Promise(function (resolve, reject) {
        if (file.size > MAX_AI_FILE_BYTES) {
            reject(new Error('File "' + file.name + '" (' + formatFileSizeID(file.size) + ') ditolak karena melebihi batas maksimal 4 MB.'));
            return;
        }
        var lower = String(file.name || '').toLowerCase();
        var isXlsx = /\.xlsx$/.test(lower);
        var isXlsOld = /\.xls$/.test(lower);
        var isExcel = isXlsx || isXlsOld;
        var isText = (file.type === 'text/plain' || file.type === 'text/csv' || /\.(txt|csv)$/.test(lower));
        var reader = new FileReader();

        reader.onload = async function (ev) {
            if (isExcel) {
                if (typeof XLSX !== 'undefined') {
                    try {
                        var wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
                        var chunks = [];
                        for (var s = 0; s < wb.SheetNames.length; s++) {
                            var sName = wb.SheetNames[s];
                            var csvText = XLSX.utils.sheet_to_csv(wb.Sheets[sName], { blankrows: false });
                            if (csvText && csvText.trim()) chunks.push('[SHEET: ' + sName + ']\n' + csvText);
                        }
                        resolve({ name: file.name, mimeType: 'text/plain', textContent: chunks.join('\n\n') });
                        return;
                    } catch (ex) {
                        if (!isXlsx) { reject(new Error('Gagal membaca file Excel: ' + ex.message)); return; }
                    }
                }
                if (isXlsx) {
                    try {
                        var nativeText = await parseXlsxNative(ev.target.result);
                        resolve({ name: file.name, mimeType: 'text/plain', textContent: nativeText });
                    } catch (errNative) {
                        reject(new Error('Gagal membaca .xlsx "' + file.name + '": ' + errNative.message));
                    }
                    return;
                }
                reject(new Error('Format lama .xls membutuhkan simpan ulang menjadi .xlsx atau .csv.'));
            } else if (isText) {
                resolve({ name: file.name, mimeType: 'text/plain', textContent: String(ev.target.result || '') });
            } else {
                var dataUrl = String(ev.target.result || '');
                var b64 = dataUrl.indexOf(',') >= 0 ? dataUrl.split(',')[1] : dataUrl;
                resolve({ name: file.name, mimeType: file.type || 'application/pdf', base64: b64 });
            }
        };
        reader.onerror = function () { reject(new Error('Gagal membaca file ' + file.name)); };

        if (isExcel) reader.readAsArrayBuffer(file);
        else if (isText) reader.readAsText(file, 'UTF-8');
        else reader.readAsDataURL(file);
    });
}

async function validateAiFileInput(inputId, infoId, cacheAsRef) {
    var inp = document.getElementById(inputId);
    var infoEl = document.getElementById(infoId);
    if (!inp) return true;
    var files = inp.files ? Array.from(inp.files) : [];
    if (files.length === 0) {
        if (infoEl) { infoEl.textContent = ''; infoEl.className = 'file-info-text'; }
        return true;
    }
    if (files.length > 3) {
        alert('Maksimal 3 file sekaligus agar pemrosesan AI tetap stabil.');
        inp.value = '';
        if (infoEl) { infoEl.textContent = 'Ditolak: maksimal 3 file sekaligus.'; infoEl.className = 'file-info-text is-error'; }
        return false;
    }

    var rejected = [], labels = [];
    for (var i = 0; i < files.length; i++) {
        if (files[i].size > MAX_AI_FILE_BYTES) rejected.push(files[i].name + ' (' + formatFileSizeID(files[i].size) + ')');
        else labels.push(files[i].name + ' (' + formatFileSizeID(files[i].size) + ')');
    }

    if (rejected.length > 0) {
        alert('Upload ditolak karena ukuran file melebihi batas maksimal 4 MB:\n- ' + rejected.join('\n- '));
        inp.value = '';
        if (infoEl) { infoEl.textContent = 'Ditolak (> 4 MB): ' + rejected.join(', '); infoEl.className = 'file-info-text is-error'; }
        return false;
    }

    if (infoEl) {
        infoEl.textContent = 'File siap diproses AI: ' + labels.join(' | ');
        infoEl.className = 'file-info-text is-valid';
    }

    if (cacheAsRef) {
        try {
            var parsed = await Promise.all(files.map(readSingleFileForAi));
            for (var p = 0; p < parsed.length; p++) {
                var existIdx = sharedAiRefFiles.findIndex(function (x) { return x.name === parsed[p].name; });
                if (existIdx >= 0) sharedAiRefFiles[existIdx] = parsed[p];
                else sharedAiRefFiles.push(parsed[p]);
            }
            if (sharedAiRefFiles.length > 4) sharedAiRefFiles = sharedAiRefFiles.slice(-4);
            updateRefCacheLabels();
        } catch (err) {
            alert(err.message);
        }
    }
    return true;
}

function resetAiFileInput(inputId, infoId, clearRefCache) {
    var inp = document.getElementById(inputId);
    var infoEl = document.getElementById(infoId);
    if (inp) inp.value = '';
    if (infoEl) { infoEl.textContent = ''; infoEl.className = 'file-info-text'; }
    if (clearRefCache) {
        sharedAiRefFiles = [];
        updateRefCacheLabels();
    }
}

async function collectFilesForAi(fileInputId, reuseRefCheckboxId) {
    var list = [];
    if (fileInputId) {
        var inp = document.getElementById(fileInputId);
        var files = (inp && inp.files) ? Array.from(inp.files).slice(0, 3) : [];
        if (files.length > 0) list = list.concat(await Promise.all(files.map(readSingleFileForAi)));
    }
    if (reuseRefCheckboxId) {
        var chk = document.getElementById(reuseRefCheckboxId);
        if (chk && chk.checked && sharedAiRefFiles.length > 0) {
            for (var i = 0; i < sharedAiRefFiles.length; i++) {
                var rf = sharedAiRefFiles[i];
                if (!list.some(function (x) { return x.name === rf.name; })) list.push(rf);
            }
        }
    }
    return list.slice(0, 4);
}

async function callAiWorker(task, payload, fileInputId, loadingMsg, reuseRefCheckboxId) {
    var url = sanitizeWorkerUrl(document.getElementById('cfgWorkerUrl') && document.getElementById('cfgWorkerUrl').value) || DEFAULT_WORKER_URL;
    var tok = ((document.getElementById('cfgWorkerToken') && document.getElementById('cfgWorkerToken').value) || '').trim() || DEFAULT_WORKER_TOKEN;

    showAiToast(loadingMsg || 'AI Gemini sedang menganalisis data...', 'loading');
    try {
        var files = await collectFilesForAi(fileInputId, reuseRefCheckboxId);
        var headers = { 'Content-Type': 'application/json' };
        if (tok) headers['X-App-Token'] = tok;

        var resp = await fetch(url, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ task: task, payload: payload, files: files })
        });
        var json = await resp.json();
        if (!resp.ok || !json.ok) throw new Error((json && json.error) || ('HTTP ' + resp.status));
        showAiToast('AI Gemini (' + (json.model || '3.5-flash-lite') + ') selesai memproses!', 'success', 2800);
        return json.data;
    } catch (err) {
        showAiToast('Gagal AI: ' + err.message, 'error', 5000);
        alert('Gagal memproses AI Gemini:\n' + err.message);
        return null;
    }
}

// --- FUNGSI AI UNTUK TAB 1 (ANALISIS TQM) & TAB 3–6 (RUK–RPK–PERUBAHAN) ---

async function aiGenerateBab1Pendahuluan() {
    var narasi = (document.getElementById('aiInputBab1Narasi').value || '').trim();
    var fileInp = document.getElementById('aiFileBab1');
    var hasFile = fileInp && fileInp.files && fileInp.files.length > 0;
    if (!narasi && !hasFile) {
        alert('Isi narasi singkat atau unggah dokumen pendukung (maks 4 MB) terlebih dahulu.');
        return;
    }
    var data = await callAiWorker('pendahuluan_bab1', {
        pemda: document.getElementById('cfgPemda').value,
        puskesmas: document.getElementById('cfgPuskesmas').value,
        klasterUtama: document.getElementById('cfgKlasterUtama').value,
        judulDokumen: state.tqm.judul,
        tahunData: getBaseDataYear(),
        tahunPerencanaan: getPlanningYear(),
        narasi: narasi
    }, 'aiFileBab1', 'AI membaca dokumen & menyusun BAB I Pendahuluan...');

    if (!data) return;
    if (data.found === false) {
        var fb = data.feedback || 'Informasi untuk menyusun BAB I tidak ditemukan pada dokumen atau narasi yang diberikan.';
        showAiToast('Info tidak ditemukan pada dokumen — isian BAB I tidak diubah.', 'error', 4800);
        alert('Informasi Tidak Ditemukan oleh AI:\n\n' + fb + '\n\nIsian BAB I saat ini tetap dipertahankan tanpa perubahan.');
        return;
    }

    if ((data.latarBelakang || '').trim()) state.tqm.pendahuluan.latarBelakang = data.latarBelakang;
    if ((data.tujuan || '').trim()) state.tqm.pendahuluan.tujuan = data.tujuan;
    if ((data.visiRegulasi || '').trim()) state.tqm.pendahuluan.visiRegulasi = data.visiRegulasi;
    if ((data.profilSingkat || '').trim()) state.tqm.pendahuluan.profilSingkat = data.profilSingkat;

    setVal('tqmLatarBelakang', state.tqm.pendahuluan.latarBelakang);
    setVal('tqmTujuan', state.tqm.pendahuluan.tujuan);
    setVal('tqmVisiRegulasi', state.tqm.pendahuluan.visiRegulasi);
    setVal('tqmProfilSingkat', state.tqm.pendahuluan.profilSingkat);
    triggerPreviewRefresh('tqm-bab1');
}

async function aiExtractMasalahPotensial() {
    var narasi = (document.getElementById('aiInputMasalahNarasi').value || '').trim();
    var fileInp = document.getElementById('aiFileMasalah');
    var hasFile = fileInp && fileInp.files && fileInp.files.length > 0;
    if (!narasi && !hasFile) {
        alert('Isi narasi temuan masalah atau unggah dokumen (maks 4 MB) terlebih dahulu.');
        return;
    }
    var data = await callAiWorker('masalah_potensial', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahunData: getBaseDataYear(), narasi: narasi
    }, 'aiFileMasalah', 'AI mengekstrak Masalah Potensial dari narasi & dokumen...');

    if (!data) return;
    if (data.found === false || !Array.isArray(data.items) || data.items.length === 0) {
        alert('Tidak ditemukan potensi masalah pada dokumen/narasi:\n' + (data.feedback || 'Silakan unggah dokumen data capaian atau lengkapi narasi.'));
        return;
    }

    var replace = state.tqm.potensial.length > 0
        ? confirm('Ditemukan ' + data.items.length + ' masalah potensial.\nKlik OK untuk MENGGANTI daftar saat ini, atau Cancel untuk MENAMBAHKAN.')
        : true;
    var mapped = data.items.map(function (it) {
        return {
            id: nextUid('mp'), sumber: it.sumber || SUMBER_MASALAH_OPTS[2], klaster: it.klaster || '',
            uraian: it.uraian || '', target: it.target || '-', capaian: it.capaian || '-',
            gap: it.gap || '-', masukIdentifikasi: it.masukIdentifikasi !== false
        };
    });
    state.tqm.potensial = replace ? mapped : state.tqm.potensial.concat(mapped);
    renderPotensialBuilder();
    triggerPreviewRefresh('tqm-b2a');
}

async function aiGenerateIdentifikasiAndUsg() {
    var selected = (state.tqm.potensial || []).filter(function (p) { return p.masukIdentifikasi && (p.uraian || '').trim(); });
    if (selected.length === 0) { alert('Belum ada Masalah Potensial yang dicentang masuk identifikasi.'); return; }
    var data = await callAiWorker('identifikasi_usg', {
        usgMethod: state.tqm.usg.method, tahunData: getBaseDataYear(), potensialTerpilih: selected
    }, null, 'AI menyusun Identifikasi Masalah & skoring ' + state.tqm.usg.method.toUpperCase() + '...');

    if (!data) return;
    if (Array.isArray(data.identifikasi) && data.identifikasi.length > 0) {
        state.tqm.identifikasi = data.identifikasi.map(function (im) {
            return {
                id: nextUid('im'), potensialId: '', sumber: im.sumber || '', klaster: im.klaster || '',
                masalah: im.masalah || '', target: im.target || '-', capaian: im.capaian || '-',
                gap: im.gap || '-', dampak: im.dampak || ''
            };
        });
    }
    if (Array.isArray(data.usg) && data.usg.length > 0) {
        state.tqm.usg.rows = data.usg.map(function (u) {
            return {
                id: nextUid('usg'), identId: '', klaster: u.klaster || '', masalah: u.masalah || '',
                u: clampScore(u.u), s: clampScore(u.s), g: clampScore(u.g), f: clampScore(u.f),
                keterangan: u.keterangan || ''
            };
        });
    }
    renderIdentifikasiBuilder();
    renderUsgBuilder();
    updateRank1Banner();
    triggerPreviewRefresh('tqm-b2c');
}

async function aiScoreUsgOnly() {
    var rows = state.tqm.usg.rows || [];
    if (rows.length === 0) { alert('Matriks USG/USGF masih kosong. Klik "Tarik USG/F" terlebih dahulu.'); return; }
    var data = await callAiWorker('usg_score', {
        usgMethod: state.tqm.usg.method, formula: state.tqm.usg.formula,
        rows: rows.map(function (r, idx) { return { index: idx, klaster: r.klaster, masalah: r.masalah, dampakSebelumnya: r.keterangan }; })
    }, null, 'AI menghitung skor prioritas ' + state.tqm.usg.method.toUpperCase() + '...');

    if (!data || !Array.isArray(data.rows)) return;
    for (var i = 0; i < data.rows.length; i++) {
        var item = data.rows[i];
        var tIdx = (typeof item.index === 'number' && rows[item.index]) ? item.index : i;
        if (!rows[tIdx]) continue;
        rows[tIdx].u = clampScore(item.u);
        rows[tIdx].s = clampScore(item.s);
        rows[tIdx].g = clampScore(item.g);
        if (item.f !== undefined) rows[tIdx].f = clampScore(item.f);
        if (item.keterangan) rows[tIdx].keterangan = item.keterangan;
    }
    renderUsgBuilder();
    updateRank1Banner();
    triggerPreviewRefresh('tqm-b2c');
}

async function aiGeneratePerumusanSmart() {
    var meta = getUsgRankedMeta(state.tqm.usg);
    if (meta.topIdx < 0) { alert('Matriks USG/USGF masih kosong.'); return; }
    var top = state.tqm.usg.rows[meta.topIdx];
    var data = await callAiWorker('perumusan_smart', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahunData: getBaseDataYear(), tahunPerencanaan: getPlanningYear(), masalahPrioritas1: top
    }, null, 'AI menyusun Rumusan 4W+1H, Tema, Judul & Initial Goal SMART...');

    if (!data) return;
    state.tqm.perumusan.usgTopId = top.id;
    state.tqm.perumusan.rumusanMasalah = data.rumusanMasalah || state.tqm.perumusan.rumusanMasalah;
    state.tqm.perumusan.temaPerbaikan = data.temaPerbaikan || state.tqm.perumusan.temaPerbaikan;
    state.tqm.perumusan.judulPerbaikan = data.judulPerbaikan || state.tqm.perumusan.judulPerbaikan;
    state.tqm.akar.head = top.masalah.slice(0, 80);

    if (data.smart) {
        state.tqm.initialGoal.smart = {
            s: data.smart.s || '', m: data.smart.m || '', a: data.smart.a || '',
            r: data.smart.r || '', t: data.smart.t || ''
        };
    }
    if (data.smartNarasi) state.tqm.initialGoal.smartNarasi = data.smartNarasi;
    if (data.baselineNum !== undefined) state.tqm.initialGoal.baselineNum = parseFloat(data.baselineNum) || 0;
    if (data.targetNum !== undefined) state.tqm.initialGoal.targetNum = parseFloat(data.targetNum) || 0;
    if (data.unit) state.tqm.initialGoal.unit = data.unit;
    state.tqm.initialGoal.labelIndikator = top.masalah.slice(0, 60);

    loadAllFormsFromState();
    triggerPreviewRefresh('tqm-b3a');
}

async function aiGenerateAkarPenyebab() {
    var m = state.tqm.akar.method || 'fishbone';
    var data = await callAiWorker('akar_penyebab', {
        method: m,
        rumusanMasalah: state.tqm.perumusan.rumusanMasalah,
        targetSmart: state.tqm.initialGoal.smartNarasi,
        tema: state.tqm.perumusan.temaPerbaikan
    }, null, 'AI menggali pendalaman 5 Whys hingga duri terkecil (' + m.toUpperCase() + ')...');

    if (!data || !Array.isArray(data.branches) || data.branches.length === 0) return;

    if (m === 'fishbone') {
        if (data.head) state.tqm.akar.head = data.head;
        state.tqm.akar.branches = data.branches.map(function (b, idx) {
            var cat = FISHBONE_CATS.indexOf(b.kategori) >= 0 ? b.kategori : 'Method';
            return {
                id: nextUid('br'), kode: b.kode || ((FISHBONE_CODE_PREFIX[cat] || 'FB') + (idx + 1)),
                kategori: cat, faktor: b.w1 || '',
                w1: b.w1 || '', w2: b.w2 || '', w3: b.w3 || '', w4: b.w4 || '', w5: b.w5 || ''
            };
        });
    } else if (m === 'tree') {
        if (data.inti) state.tqm.akar.head = data.inti;
        if (Array.isArray(data.dampak)) state.tqm.akar.treeDampak = data.dampak.join('\n');
        state.tqm.akar.branches = data.branches.map(function (b, idx) {
            return {
                id: nextUid('br'), kode: b.kode || ('PM' + (idx + 1)), kategori: 'Pohon Masalah',
                faktor: b.penyebabLangsung || b.w1 || '',
                w1: b.w1 || '', w2: b.w2 || '', w3: b.w3 || '', w4: b.w4 || '', w5: b.w5 || ''
            };
        });
    } else {
        if (data.kejadianInti) state.tqm.akar.head = data.kejadianInti;
        state.tqm.akar.branches = data.branches.map(function (b, idx) {
            return {
                id: nextUid('br'), kode: b.kode || ('RC' + (idx + 1)), kategori: 'RCA',
                faktor: b.faktorKontributor || b.w1 || '',
                w1: b.w1 || '', w2: b.w2 || '', w3: b.w3 || '', w4: b.w4 || '', w5: b.w5 || ''
            };
        });
    }

    setVal('tqmAkarHead', state.tqm.akar.head);
    setVal('tqmTreeDampak', state.tqm.akar.treeDampak);
    renderAkarBranchesBuilder();
    if (isTeamExecutionMode() && state.tqm.ngt && state.tqm.ngt.enabled && typeof syncNgtFromAkar === 'function') {
        syncNgtFromAkar(true);
    }
    triggerPreviewRefresh('tqm-b3b');
}

async function aiGenerateVerifikasiAkar() {
    if ((state.tqm.verifikasi.rows || []).length === 0) syncVerifikasiFromAkar();
    var rows = state.tqm.verifikasi.rows || [];
    if (rows.length === 0) return;

    var verifMethod = state.tqm.verifikasi.method || 'lapangan';
    var data = await callAiWorker('verifikasi_akar', {
        verifMethod: verifMethod,
        rumusanMasalah: state.tqm.perumusan.rumusanMasalah,
        penyebabDidugaDominan: rows.map(function (r) {
            return { kode: r.kode, kategori: r.kategori, penyebabDiduga: r.penyebabDiduga };
        })
    }, null, 'AI menyusun verifikasi penyebab dominan & proporsi Pie Chart 100%...');

    if (!data) return;
    if (Array.isArray(data.rows)) {
        var byCode = {};
        data.rows.forEach(function (x) { if (x.kode) byCode[x.kode] = x; });
        var opts = VERIF_KESIMPULAN_OPTS[verifMethod];
        for (var i = 0; i < rows.length; i++) {
            var mObj = byCode[rows[i].kode] || data.rows[i];
            if (mObj) {
                rows[i].terbuktiDominan = mObj.terbuktiDominan !== false;
                rows[i].kesimpulan = mObj.kesimpulan || (rows[i].terbuktiDominan ? opts[0] : opts[1]);
                rows[i].faktaGap = mObj.faktaGap || rows[i].faktaGap;
                rows[i].proporsi = rows[i].terbuktiDominan ? (parseFloat(mObj.proporsi) || 25) : 0;
            }
        }
    }
    if (data.ringkasanDominan) {
        state.tqm.verifikasi.kesimpulan = data.ringkasanDominan;
        setVal('tqmKesimpulanAkar', data.ringkasanDominan);
    }
    normalizeDominanProporsi();
    renderSolusiCoverageBox();
    triggerPreviewRefresh('tqm-b3c');
}

async function aiGenerateSolusiCarl() {
    var doms = (state.tqm.verifikasi.rows || []).filter(function (r) { return r.terbuktiDominan; });
    if (doms.length === 0) { alert('Belum ada Akar Penyebab Terbukti Dominan di Tahap 6.'); return; }
    var data = await callAiWorker('solusi_carl', {
        rumusanMasalah: state.tqm.perumusan.rumusanMasalah,
        targetSmart: state.tqm.initialGoal.smartNarasi,
        akarTerbuktiDominan: doms.map(function (d) {
            return { kode: d.kode, kategori: d.kategori, penyebab: d.penyebabDiduga, faktaGap: d.faktaGap };
        })
    }, null, 'AI menyusun minimal 2 alternatif solusi (CARL) per akar dominan...');

    if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
    var domByCode = {};
    doms.forEach(function (d) { domByCode[String(d.kode || '').toUpperCase()] = d; });

    state.tqm.solusi = data.items.map(function (it) {
        var matchedDom = domByCode[String(it.kodeAkar || '').toUpperCase()];
        return {
            id: nextUid('sol'),
            verifId: matchedDom ? matchedDom.id : '',
            kodeAkar: it.kodeAkar || (matchedDom ? matchedDom.kode : ''),
            akarRef: it.akarRef || (matchedDom ? matchedDom.penyebabDiduga : ''),
            alternatif: it.alternatif || '',
            c: clampScore(it.c), a: clampScore(it.a), r: clampScore(it.r), l: clampScore(it.l),
            terpilih: !!it.terpilih, alasan: it.alasan || ''
        };
    });
    renderSolusiBuilder();
    triggerPreviewRefresh('tqm-b4a');
}

async function aiGenerateRencana5W2H() {
    var chosen = (state.tqm.solusi || []).filter(function (s) { return s.terpilih && (s.alternatif || '').trim(); });
    if (chosen.length === 0) { alert('Belum ada Solusi Terpilih di Tahap 7.'); return; }
    var vfMap = {};
    (state.tqm.verifikasi.rows || []).forEach(function (v) { if (v.id) vfMap[v.id] = v; });

    var data = await callAiWorker('rencana_5w2h', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahunPerencanaan: getPlanningYear(),
        solusiTerpilih: chosen.map(function (s) {
            var vf = vfMap[s.verifId];
            var br = findBranchByKodeOrId(state.tqm.akar.branches, vf ? vf.branchId : '', s.kodeAkar);
            return {
                kodeAkar: s.kodeAkar,
                duriTerkecil: s.akarRef,
                duriTerbesar: br ? getBranchBigBoneSummary(br, state.tqm.akar.method) : '',
                solusi: s.alternatif
            };
        })
    }, null, 'AI menjabarkan Solusi Terpilih menjadi 5W+2H & Intermediate Target...');

    if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
    state.tqm.plan5w2h = data.items.map(function (it) {
        return {
            id: nextUid('p5'), solusiId: '', kodeAkar: it.kodeAkar || '',
            akarRef: it.akarRef || '', duriBesarRef: it.duriBesarRef || '', solusiRef: it.solusiRef || '',
            what: it.what || '', why: it.why || '', who: it.who || '', when: it.when || '',
            where: it.where || '', how: it.how || '', howMuch: it.howMuch || '',
            intermediateTarget: it.intermediateTarget || '',
            interSebelum: parseFloat(it.interSebelum) || 0,
            interTarget: parseFloat(it.interTarget) || 100,
            interSatuan: it.interSatuan || '%',
            estimasiBiaya: parseFloat(it.estimasiBiaya) || 0,
            sumberDana: it.sumberDana || 'BLUD',
            kategori: KATEGORI_RUK_OPTS.indexOf(it.kategori) >= 0 ? it.kategori : 'Beranggaran',
            jalurEksekusi: JALUR_EKSEKUSI_OPTS.indexOf(it.jalurEksekusi) >= 0 ? it.jalurEksekusi : 'Implementasi TQM Segera'
        };
    });
    render5W2HBuilder();
    triggerPreviewRefresh('tqm-b4b');
}

async function aiCompleteRukMatrix() {
    var rows = state.ruk.matriks || [];
    if (rows.length === 0) { alert('Matriks RUK masih kosong.'); return; }
    var narasi = (document.getElementById('aiInputRukExtraNarasi').value || '').trim();
    var data = await callAiWorker('ruk_complete_matrix', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahunPerencanaan: getPlanningYear(),
        targetSmart: state.tqm.initialGoal.smartNarasi,
        catatanUser: narasi,
        matriksSaatIni: rows.map(function (r, idx) {
            return {
                index: idx, upaya: r.upaya, kegiatan: r.kegiatan, tujuan: r.tujuan,
                sasaran: r.sasaran, pj: r.pj, lokasi: r.lokasi, kategoriAnggaran: r.kategoriAnggaran,
                sumberDana: r.sumberDana, volume: r.volume, satuan: r.satuan, frekuensi: r.frekuensi,
                satuanFrek: r.satuanFrek, hargaSatuan: r.hargaSatuan
            };
        })
    }, 'aiFileRukExtra', 'AI melengkapi rincian Matriks RUK...');

    if (!data || !Array.isArray(data.rows)) return;
    for (var i = 0; i < data.rows.length; i++) {
        var it = data.rows[i];
        var tIdx = (typeof it.index === 'number' && rows[it.index]) ? it.index : i;
        if (!rows[tIdx]) continue;
        var tgt = rows[tIdx];
        if (it.upaya) tgt.upaya = it.upaya;
        if (it.kegiatan) tgt.kegiatan = it.kegiatan;
        if (it.tujuan) tgt.tujuan = it.tujuan;
        if (it.sasaran) tgt.sasaran = it.sasaran;
        if (it.targetSasaran) tgt.targetSasaran = it.targetSasaran;
        if (it.pj) tgt.pj = it.pj;
        if (it.kebutuhanSD) tgt.kebutuhanSD = it.kebutuhanSD;
        if (it.mitra) tgt.mitra = it.mitra;
        if (it.lokasi) tgt.lokasi = it.lokasi;
        if (Array.isArray(it.months) && it.months.length === 12) {
            tgt.months = it.months.map(Boolean);
            tgt.waktu = formatMonthsSummary(tgt.months) + ' ' + getPlanningYear();
        }
        if (it.kategoriAnggaran && KATEGORI_RUK_OPTS.indexOf(it.kategoriAnggaran) >= 0) tgt.kategoriAnggaran = it.kategoriAnggaran;
        if (it.sumberDana) tgt.sumberDana = it.sumberDana;
        if (it.volume !== undefined) tgt.volume = parseFloat(it.volume) || tgt.volume;
        if (it.satuan) tgt.satuan = it.satuan;
        if (it.frekuensi !== undefined) tgt.frekuensi = parseFloat(it.frekuensi) || tgt.frekuensi;
        if (it.satuanFrek) tgt.satuanFrek = it.satuanFrek;
        if (it.hargaSatuan !== undefined) tgt.hargaSatuan = parseFloat(it.hargaSatuan) || 0;
        if (it.statusFinal && STATUS_RUK_OPTS.indexOf(it.statusFinal) >= 0) tgt.statusFinal = it.statusFinal;
        if (it.indikatorKinerja) tgt.indikatorKinerja = it.indikatorKinerja;
    }

    syncLampiranRukFromAnalysis(true);
    renderRukMatrixBuilder();
    triggerPreviewRefresh('ruk-matriks');
}

async function aiAddExtraRukActivities() {
    var narasi = (document.getElementById('aiInputRukExtraNarasi').value || '').trim();
    var fileInp = document.getElementById('aiFileRukExtra');
    var hasFile = fileInp && fileInp.files && fileInp.files.length > 0;
    if (!narasi && !hasFile) {
        alert('Isi narasi kegiatan tambahan atau unggah file RAB/TOR BOK (maks 4 MB) terlebih dahulu.');
        return;
    }
    var data = await callAiWorker('ruk_extra_activities', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahunPerencanaan: getPlanningYear(), narasiTambahan: narasi
    }, 'aiFileRukExtra', 'AI mengekstrak kegiatan tambahan dari narasi & file RAB/TOR...');

    if (!data) return;
    if (data.found === false || !Array.isArray(data.rows) || data.rows.length === 0) {
        alert('Tidak ditemukan kegiatan tambahan pada narasi/file:\n' + (data.feedback || 'Periksa kembali dokumen yang diunggah.'));
        return;
    }

    var yr = getPlanningYear();
    for (var i = 0; i < data.rows.length; i++) {
        var it = data.rows[i];
        var mArr = (Array.isArray(it.months) && it.months.length === 12)
            ? it.months.map(Boolean)
            : [true,true,true,true,true,true,true,true,true,true,true,true];
        state.ruk.matriks.push({
            id: nextUid('ruk'), planId: '',
            asalKegiatan: 'Tambahan (RAB/TOR / Lainnya)',
            upaya: it.upaya || 'Kegiatan Tambahan / BOK',
            kegiatan: it.kegiatan || '', tujuan: it.tujuan || '', sasaran: it.sasaran || '',
            targetSasaran: it.targetSasaran || '', pj: it.pj || '', kebutuhanSD: it.kebutuhanSD || '',
            mitra: it.mitra || '', waktu: formatMonthsSummary(mArr) + ' ' + yr,
            lokasi: it.lokasi || 'UPTD Puskesmas & Wilayah Kerja', months: mArr,
            volume: parseFloat(it.volume) || 1, satuan: it.satuan || 'Paket',
            frekuensi: parseFloat(it.frekuensi) || 1, satuanFrek: it.satuanFrek || 'Kali',
            hargaSatuan: parseFloat(it.hargaSatuan) || 0, sumberDana: it.sumberDana || 'BOK',
            kategoriAnggaran: KATEGORI_RUK_OPTS.indexOf(it.kategoriAnggaran) >= 0 ? it.kategoriAnggaran : 'Beranggaran',
            statusFinal: STATUS_RUK_OPTS.indexOf(it.statusFinal) >= 0 ? it.statusFinal : 'Disetujui Final',
            indikatorKinerja: it.indikatorKinerja || ''
        });
    }

    syncLampiranRukFromAnalysis(true);
    renderRukMatrixBuilder();
    triggerPreviewRefresh('ruk-matriks');
}

async function aiGenerateLampiranRuk() {
    var narasi = (document.getElementById('aiInputLampRukNarasi').value || '').trim();
    var meta = getUsgRankedMeta(state.tqm.usg);
    var topProblem = meta.topIdx >= 0 ? state.tqm.usg.rows[meta.topIdx].masalah : '';
    var doms = (state.tqm.verifikasi.rows || []).filter(function (v) { return v.terbuktiDominan; });

    var data = await callAiWorker('lampiran_ruk_ai', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahunData: getBaseDataYear(), tahunPerencanaan: getPlanningYear(),
        masalahPrioritas1: topProblem,
        tema: state.tqm.perumusan.temaPerbaikan,
        targetSmart: state.tqm.initialGoal.smartNarasi,
        akarTerbuktiDominan: doms.map(function (d) { return d.kode + ': ' + d.penyebabDiduga; }),
        kegiatanRukFinal: (state.ruk.matriks || []).map(function (m) {
            return { kegiatan: m.kegiatan, sasaran: m.targetSasaran, pj: m.pj, indikator: m.indikatorKinerja, biaya: computeRowAmount(m), sumber: m.sumberDana };
        }),
        instruksiTambahan: narasi
    }, 'aiFileLampRuk', 'AI menyusun Lampiran RUK sinkron hasil analisis...', 'chkLampRukReuseRef');

    if (!data || !Array.isArray(data.lampirans) || data.lampirans.length === 0) return;
    state.ruk.lampirans = data.lampirans.map(function (lp) {
        return {
            judul: lp.judul || 'LAMPIRAN RUK', intro: lp.intro || '', outro: lp.outro || '',
            orientation: normalizeOrientation(lp.orientation || 'landscape'),
            tables: Array.isArray(lp.tables) ? lp.tables : []
        };
    });
    renderDocLampiransBuilder('ruk');
    triggerPreviewRefresh('ruk-lamp-0');
}

async function aiGenerateRpkTahunan() {
    var finals = (state.ruk.matriks || []).filter(function (r) { return r.statusFinal === 'Disetujui Final'; });
    if (finals.length === 0 && (state.rpkTahunan.rows || []).length === 0) {
        alert('Belum ada kegiatan Disetujui Final pada RUK ataupun baris di RPK Tahunan.');
        return;
    }
    var narasi = (document.getElementById('aiInputRpkThnNarasi').value || '').trim();
    var data = await callAiWorker('rpk_tahunan_ai', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahunPerencanaan: getPlanningYear(), feedbackUser: narasi,
        kegiatanRukFinal: finals.map(function (r) {
            return {
                upaya: r.upaya, kegiatan: r.kegiatan, tujuan: r.tujuan, sasaran: r.sasaran,
                targetSasaran: r.targetSasaran, pj: r.pj, lokasi: r.lokasi, months: r.months,
                volume: r.volume, satuan: r.satuan, frekuensi: r.frekuensi, satuanFrek: r.satuanFrek,
                hargaSatuan: r.hargaSatuan, paguRuk: computeRowAmount(r), sumberDana: r.sumberDana,
                kategoriAnggaran: r.kategoriAnggaran, indikator: r.indikatorKinerja
            };
        })
    }, 'aiFileRpkThn', 'AI menyusun RPK Tahunan (12 bulan) berdasarkan RUK Final & RAB/TOR...', 'chkRpkThnReuseRef');

    if (!data || !Array.isArray(data.rows) || data.rows.length === 0) return;
    if ((data.pengantar || '').trim()) {
        state.rpkTahunan.pengantar = data.pengantar;
        setVal('rpkThnPengantar', data.pengantar);
    }
    state.rpkTahunan.rows = data.rows.map(function (r) {
        var mArr = (Array.isArray(r.months) && r.months.length === 12)
            ? r.months.map(Boolean)
            : [true,true,true,true,true,true,true,true,true,true,true,true];
        var vol = parseFloat(r.volume) || 1;
        var frek = parseFloat(r.frekuensi) || 1;
        var kat = KATEGORI_RUK_OPTS.indexOf(r.kategoriAnggaran) >= 0 ? r.kategoriAnggaran : 'Beranggaran';
        return {
            id: nextUid('rpkt'), rukId: '',
            upaya: r.upaya || '', kegiatan: r.kegiatan || '', tujuan: r.tujuan || '',
            sasaran: r.sasaran || '', targetSasaran: r.targetSasaran || '', pj: r.pj || '',
            volumeKegiatan: kat === 'Beranggaran'
                ? (formatNumberID(vol) + ' ' + (r.satuan || 'Paket') + ' × ' + formatNumberID(frek) + ' ' + (r.satuanFrek || 'Kali'))
                : (formatNumberID(frek) + ' ' + (r.satuanFrek || 'Kali') + ' (' + kat + ')'),
            lokasi: r.lokasi || 'UPTD Puskesmas Jambesari',
            jadwalText: formatMonthsSummary(mArr), months: mArr,
            volume: vol, satuan: r.satuan || 'Paket', frekuensi: frek, satuanFrek: r.satuanFrek || 'Kali',
            hargaSatuan: parseFloat(r.hargaSatuan) || 0, paguRuk: parseFloat(r.paguRuk) || 0,
            sumberDana: r.sumberDana || (kat === 'Beranggaran' ? 'BLUD' : kat),
            kategoriAnggaran: kat, output: r.output || ''
        };
    });

    renderRpkTahunanBuilder();
    triggerPreviewRefresh('rpkt-matriks');
}

async function aiBreakdownRpkBulanan(scope) {
    var rpktRows = state.rpkTahunan.rows || [];
    if (rpktRows.length === 0) { alert('Matriks RPK Tahunan masih kosong.'); return; }
    var mIdx = state.rpkBulanan.selectedMonth || 0;
    var narasi = (document.getElementById('aiInputRpkBlnNarasi').value || '').trim();
    var isAll = (scope === 'all_months');

    var data = await callAiWorker('rpk_bulanan_ai', {
        puskesmas: document.getElementById('cfgPuskesmas').value,
        tahunPerencanaan: getPlanningYear(),
        scope: isAll ? 'all_months' : 'single_month',
        monthIndex: mIdx, monthName: MONTH_FULL[mIdx], feedbackUser: narasi,
        rpkTahunan: rpktRows.map(function (r) {
            return {
                upaya: r.upaya, kegiatan: r.kegiatan, tujuan: r.tujuan, sasaran: r.sasaran,
                targetSasaran: r.targetSasaran, pj: r.pj, lokasi: r.lokasi, months: r.months,
                volumeKegiatan: r.volumeKegiatan, totalBiayaSetahun: computeRowAmount(r),
                sumberDana: r.sumberDana, kategoriAnggaran: r.kategoriAnggaran, output: r.output
            };
        })
    }, 'aiFileRpkBln', 'AI melakukan breakdown RPK Bulanan (' + (isAll ? 'Semua Bulan' : MONTH_FULL[mIdx]) + ')...', 'chkRpkBlnReuseRef');

    if (!data || !Array.isArray(data.months)) return;
    if (isAll) {
        for (var m0 = 0; m0 < 12; m0++) state.rpkBulanan.monthsData[m0] = [];
    }

    for (var i = 0; i < data.months.length; i++) {
        var mObj = data.months[i];
        var targetM = parseInt(mObj.monthIndex, 10);
        if (isNaN(targetM) || targetM < 0 || targetM > 11) continue;
        if (!isAll && targetM !== mIdx) continue;
        if (mObj.note) state.rpkBulanan.monthlyNotes[targetM] = mObj.note;
        state.rpkBulanan.monthsData[targetM] = (Array.isArray(mObj.rows) ? mObj.rows : []).map(function (r) {
            return {
                id: nextUid('rpkb'), rpkThnId: '',
                upaya: r.upaya || '', kegiatan: r.kegiatan || '', tujuan: r.tujuan || '',
                sasaran: r.sasaran || '', targetSasaran: r.targetSasaran || '', pj: r.pj || '',
                volumeBulan: r.volumeBulan || '1 Kali',
                tanggalPelaksanaan: r.tanggalPelaksanaan || ('Minggu ke-2 ' + MONTH_FULL[targetM] + ' ' + getPlanningYear()),
                lokasi: r.lokasi || 'UPTD Puskesmas Jambesari',
                biayaBulan: parseFloat(r.biayaBulan) || 0,
                sumberDana: r.sumberDana || 'BLUD', output: r.output || ''
            };
        });
    }

    setVal('rpkBlnCatatanLokmin', state.rpkBulanan.monthlyNotes[mIdx] || '');
    renderRpkBulananBuilder();
    populatePerubahanSourceSelect();
    triggerPreviewRefresh('rpkb-month-' + mIdx);
}

async function aiDraftPerubahanRpk() {
    var narasi = (document.getElementById('aiInputPerubahanNarasi').value || '').trim();
    var fileInp = document.getElementById('aiFilePerubahan');
    var hasFile = fileInp && fileInp.files && fileInp.files.length > 0;
    if (!narasi && !hasFile) {
        alert('Ceritakan singkat kejadian/alasan perubahan atau unggah surat edaran/notulensi terlebih dahulu.');
        return;
    }

    var mIdx = state.perubahanRpk.selectedMonth || 0;
    var sel = document.getElementById('perubSourceActivitySelect');
    var srcId = sel ? sel.value : '';
    var srcRows = (state.rpkBulanan.monthsData && state.rpkBulanan.monthsData[mIdx]) ? state.rpkBulanan.monthsData[mIdx] : [];
    var found = null;
    for (var i = 0; i < srcRows.length; i++) {
        if (srcRows[i].id === srcId) { found = srcRows[i]; break; }
    }

    var data = await callAiWorker('perubahan_rpk', {
        bulan: MONTH_FULL[mIdx], tahun: getPlanningYear(),
        kegiatanSemula: found || { keterangan: 'Kegiatan baru insidentil (belum ada di RPK Bulanan awal)' },
        kejadianNarasi: narasi
    }, 'aiFilePerubahan', 'AI menyusun draf Perubahan RPK Bulanan (Semula vs Menjadi)...');

    if (!data) return;
    if (!state.perubahanRpk.monthsData[mIdx]) state.perubahanRpk.monthsData[mIdx] = [];
    var newIdx = state.perubahanRpk.monthsData[mIdx].length;
    state.perubahanRpk.monthsData[mIdx].push({
        id: nextUid('prb'), sourceRpkId: found ? found.id : '', isIncidental: !found,
        upaya: found ? found.upaya : 'Kegiatan Insidentil / Respon Lapangan',
        kegiatan: found ? found.kegiatan : (narasi.slice(0, 90) || 'Kegiatan Penyesuaian Lapangan'),
        jenisPerubahan: JENIS_PERUBAHAN_OPTS.indexOf(data.jenisPerubahan) >= 0 ? data.jenisPerubahan : 'Pergeseran Jadwal',
        semulaJadwal: found ? found.tanggalPelaksanaan : 'Tidak terjadwal di RPK Awal',
        semulaLokasi: found ? found.lokasi : '-',
        semulaVolume: found ? found.volumeBulan : '-',
        semulaBiaya: found ? (parseFloat(found.biayaBulan) || 0) : 0,
        menjadiJadwal: data.menjadiJadwal || (found ? found.tanggalPelaksanaan : '-'),
        menjadiLokasi: data.menjadiLokasi || (found ? found.lokasi : '-'),
        menjadiVolume: data.menjadiVolume || (found ? found.volumeBulan : '-'),
        menjadiBiaya: (data.menjadiBiaya !== undefined && data.menjadiBiaya !== null) ? (parseFloat(data.menjadiBiaya) || 0) : (found ? (parseFloat(found.biayaBulan) || 0) : 0),
        alasanPerubahan: data.alasanPerubahan || narasi,
        dampakTarget: data.dampakTarget || '',
        tindakLanjut: data.tindakLanjut || ''
    });
    renderPerubahanBuilder();
    triggerPreviewRefresh('perub-row-' + newIdx);
}

// ==========================================================================
// IKON SVG NATIVE UNTUK TOMBOL URUTAN (PANAH) & HAPUS (KERANJANG SAMPAH)
// ==========================================================================
(function initActionButtonSvgIcons() {
    var SVG_MAP = {
        'fa-arrow-up': '<svg class="btn-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>',
        'fa-arrow-down': '<svg class="btn-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M19 12l-7 7-7-7"/></svg>',
        'fa-trash': '<svg class="btn-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
        'fa-xmark': '<svg class="btn-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>'
    };

    function upgradeIcons(root) {
        if (!root || !root.querySelectorAll) return;
        var icons = root.querySelectorAll('button i.fa-arrow-up, button i.fa-arrow-down, button i.fa-trash, button i.fa-xmark');
        for (var i = 0; i < icons.length; i++) {
            var el = icons[i];
            var keys = Object.keys(SVG_MAP);
            for (var k = 0; k < keys.length; k++) {
                if (el.classList.contains(keys[k])) {
                    var wrap = document.createElement('span');
                    wrap.innerHTML = SVG_MAP[keys[k]];
                    if (el.parentNode && wrap.firstChild) el.parentNode.replaceChild(wrap.firstChild, el);
                    break;
                }
            }
        }
    }

    function startObserver() {
        var sidebar = document.querySelector('.sidebar');
        if (!sidebar) return;
        upgradeIcons(sidebar);
        var obs = new MutationObserver(function () { upgradeIcons(sidebar); });
        obs.observe(sidebar, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObserver);
    else startObserver();
})();
