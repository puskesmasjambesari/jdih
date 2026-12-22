// ==========================================================================
// Laporan Kegiatan Akreditasi Puskesmas Builder Pro v3.0 by Anwar Hidayat
// Modul 3/5: Navigator 3-Arah (12 CSV Relasional), Sinkronisasi Form Ringkas
//            4 Langkah, Builder RTL/TL (Auto-Tarik Gap), Builder Monitoring
//            terhadap TL (Auto-Salin dari RTL), & Kompresor Foto Canvas
// ==========================================================================

var TOOL_GROUP_MAP = {
    mutu_risk: ['T25_INM_IMPP_IMPEL', 'T26_MR_FMEA', 'T27_AUDIT_6SKP', 'T28_IKP_BUDAYA_KP', 'T29_PPI_ICRA_KLB', 'T17_PKP_AUDIT_RTM_TPCB'],
    mfk_k3: ['T12_HRA_K3', 'T13_MFK_INSPEKSI', 'T14_B3_IPAL', 'T15_HVA_APAR', 'T16_ASPAK_UTILITAS'],
    sdm_doc: ['T01_USG_PKP', 'T02_SKM_IKM', 'T03_KODE_ETIK', 'T04_DOC_CTRL', 'T05_JARINGAN', 'T06_SIP_AUDIT', 'T07_DILEMA_ETIK', 'T08_ABK_KREDENSIAL', 'T09_SKP_KEPUASAN_PEG', 'T10_FILE_KEPEGAWAIAN', 'T11_ORIENTASI'],
    ilp_ckg_ppn: ['T18_SMD_SUPERVISI', 'T19_CKG_WILAYAH', 'T20_UKM_ESENSIAL_PENG', 'T24_PPN_EPIDEMIOLOGI'],
    ukp_lab_farm: ['T21_AUDIT_UKP_KLINIS', 'T22_AUDIT_RME', 'T23_LAB_FARMASI']
};

// ==========================================================================
// BAGIAN 1: NAVIGATOR 3-ARAH (12 FILE CSV RELASIONAL)
// ==========================================================================

function setGuidanceDirection(dir) {
    if (dir !== 'by_ep' && dir !== 'by_map') dir = 'by_klaster';
    currentGuidanceDir = dir;

    var tabK = document.getElementById('tabDirByKlaster');
    var tabE = document.getElementById('tabDirByEP');
    var tabM = document.getElementById('tabDirByMap');
    var wrapK = document.getElementById('filterByKlasterWrap');
    var wrapE = document.getElementById('filterByBabWrap');
    var wrapM = document.getElementById('filterByMapWrap');

    if (tabK) tabK.classList.toggle('active', dir === 'by_klaster');
    if (tabE) tabE.classList.toggle('active', dir === 'by_ep');
    if (tabM) tabM.classList.toggle('active', dir === 'by_map');

    if (wrapK) wrapK.style.display = (dir === 'by_klaster') ? 'block' : 'none';
    if (wrapE) wrapE.style.display = (dir === 'by_ep') ? 'block' : 'none';
    if (wrapM) wrapM.style.display = (dir === 'by_map') ? 'block' : 'none';

    onCatalogFilterChange();
}

function clearCatalogSearch() {
    var inp = document.getElementById('catalogSearchInput');
    if (inp) inp.value = '';
    onCatalogFilterChange();
    if (inp) inp.focus();
}

function getFilteredCatalogItems() {
    var source = getAllUnifiedCatalogRecords();
    var q = (document.getElementById('catalogSearchInput') ? document.getElementById('catalogSearchInput').value : '').trim().toLowerCase();
    var klasterVal = document.getElementById('lapBidangFilter') ? document.getElementById('lapBidangFilter').value : 'all';
    var babVal = document.getElementById('lapBabFilter') ? document.getElementById('lapBabFilter').value : 'all';
    var toolGroupVal = document.getElementById('lapToolFilter') ? document.getElementById('lapToolFilter').value : 'all';

    var clearBtn = document.getElementById('btnClearCatalogSearch');
    if (clearBtn) clearBtn.style.display = q ? 'inline-flex' : 'none';

    var tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    return source.filter(function (item) {
        if (currentGuidanceDir === 'by_klaster' && klasterVal !== 'all') {
            if (item.klaster_ilp !== klasterVal) return false;
        }
        if (currentGuidanceDir === 'by_ep' && babVal !== 'all') {
            if (String(item.bab || '') !== babVal) return false;
        }
        if (currentGuidanceDir === 'by_map' && toolGroupVal !== 'all') {
            var allowedTools = TOOL_GROUP_MAP[toolGroupVal] || [];
            if (allowedTools.indexOf(item.id_tool_utama) === -1) return false;
        }
        if (tokens.length > 0) {
            var haystack = [
                item.id_katalog, item.bab, item.standar, item.kriteria, item.ep_kode,
                item.label_klaster, item.unit_tim, item.nama_laporan, item.id_tool_utama,
                (item.id_tool_pendukung || []).join(' '), item.regulasi_inti, item.regulasi_lengkap,
                item.bab_ep_pendukung, item.jenis_relasi, item.kata_kunci_cari
            ].join(' ').toLowerCase();
            for (var t = 0; t < tokens.length; t++) {
                if (haystack.indexOf(tokens[t]) === -1) return false;
            }
        }
        return true;
    });
}

function onCatalogFilterChange() {
    var sel = document.getElementById('lapTopikPanduan');
    var countEl = document.getElementById('catalogMatchCount');
    if (!sel) return;

    var prevSelectedId = sel.value || (getActiveLap().catalogId || '');
    var items = getFilteredCatalogItems();

    if (countEl) countEl.textContent = String(items.length);

    if (items.length === 0) {
        sel.innerHTML = '<option value="">-- Tidak ada katalog yang cocok --</option>';
        renderGuidanceDetails();
        return;
    }

    var html = '';
    var hasPrev = false;
    for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.id_katalog === prevSelectedId) hasPrev = true;
        var optLabel = '';
        if (currentGuidanceDir === 'by_ep') {
            optLabel = '[' + it.bab + ' • ' + it.ep_kode + '] ' + it.nama_laporan;
        } else if (currentGuidanceDir === 'by_map') {
            optLabel = '[' + (it.id_tool_utama || '').split('_')[0] + ' • ' + it.bab + ' ' + it.kriteria + '] ' + it.nama_laporan;
        } else {
            optLabel = '[' + it.label_klaster.split('—')[0].trim() + '] ' + it.nama_laporan + ' (' + it.kriteria + ')';
        }
        html += '<option value="' + escapeHtml(it.id_katalog) + '">' + escapeHtml(optLabel) + '</option>';
    }
    sel.innerHTML = html;

    if (hasPrev) sel.value = prevSelectedId;
    else sel.selectedIndex = 0;

    renderGuidanceDetails();
}

function getSelectedCatalogItem() {
    var sel = document.getElementById('lapTopikPanduan');
    if (!sel || !sel.value) return null;
    return findCatalogById(sel.value);
}

function renderGuidanceDetails() {
    var box = document.getElementById('lapGuidanceBox');
    if (!box) return;
    var item = getSelectedCatalogItem();

    if (!item) {
        box.innerHTML = '<div class="help-text" style="text-align:center; padding:10px 6px;">Tidak ada standar yang cocok. Bersihkan kata kunci atau ubah filter.</div>';
        return;
    }

    var toolDef = (typeof SMART_TOOLS_DEF !== 'undefined' && SMART_TOOLS_DEF[item.id_tool_utama]) ? SMART_TOOLS_DEF[item.id_tool_utama] : null;
    var toolLabel = toolDef ? (toolDef.id.split('_')[0] + ': ' + toolDef.name) : (item.id_tool_utama || '-');

    var buktiHtml = (item.bukti_d_wajib || []).map(function (b) {
        return '<li>' + escapeHtml(b) + '</li>';
    }).join('');

    box.innerHTML =
        '<div class="bp-badges">' +
            '<span class="bp-badge bp-badge-ep"><i class="fa-solid fa-bookmark"></i> ' + escapeHtml(item.bab + ' • ' + item.ep_kode) + '</span>' +
            '<span class="bp-badge bp-badge-rdows">RDOWS: ' + escapeHtml(item.kode_rdows) + '</span>' +
            '<span class="bp-badge bp-badge-klaster">' + escapeHtml(item.label_klaster) + '</span>' +
            '<span class="bp-badge bp-badge-tool"><i class="fa-solid fa-calculator"></i> ' + escapeHtml(toolLabel) + '</span>' +
        '</div>' +
        '<div class="bp-title">' + escapeHtml(item.nama_laporan) + '</div>' +
        '<div class="bp-summary"><strong>Standar Ideal:</strong> ' + escapeHtml(item.standar_ideal_operasional || item.pokok_pikiran_kunci) + '</div>' +

        '<div class="bp-section">' +
            '<div class="bp-section-title"><i class="fa-solid fa-scale-balanced"></i> Regulasi &amp; EP Pendukung</div>' +
            '<div class="bp-reg-box">' +
                '<div>' + escapeHtml(item.regulasi_lengkap || item.regulasi_inti) + '</div>' +
                (item.bab_ep_pendukung ? '<div style="margin-top:3px;"><strong>EP Pendukung:</strong> ' + escapeHtml(item.bab_ep_pendukung) + '</div>' : '') +
            '</div>' +
        '</div>' +

        '<div class="bp-section">' +
            '<div class="bp-section-title"><i class="fa-solid fa-list-check"></i> Bukti Wajib (Kode D)</div>' +
            '<ul class="bp-list">' + buktiHtml + '</ul>' +
        '</div>' +

        (item.jebakan_surveior ? (
            '<div class="bp-section">' +
                '<div class="bp-section-title" style="color:#b91c1c;"><i class="fa-solid fa-triangle-exclamation"></i> Jebakan Surveior</div>' +
                '<div class="bp-warn-box">' + escapeHtml(item.jebakan_surveior) + '</div>' +
            '</div>'
        ) : '') +

        '<div class="bp-section">' +
            '<div class="bp-section-title"><i class="fa-solid fa-route"></i> Alur Pelaporan &amp; LP/LS</div>' +
            '<div class="bp-flow-box">' +
                '<div>' + escapeHtml(item.alur_pelaporan_dan_tanggungjawab) + '</div>' +
                (item.mitra_lintas_sektor_ls && item.mitra_lintas_sektor_ls.length ? '<div style="margin-top:2px;"><strong>LP/LS:</strong> ' + escapeHtml((item.klaster_pendukung_lp || []).join(', ') + ' | ' + item.mitra_lintas_sektor_ls.join(', ')) + '</div>' : '') +
            '</div>' +
        '</div>';
}

function applySelectedGuidanceToReport(skipConfirm) {
    var item = getSelectedCatalogItem();
    if (!item) {
        alert('Pilih terlebih dahulu salah satu laporan / standar EP pada Langkah 1.');
        return false;
    }

    if (!skipConfirm) {
        if (!confirm('Terapkan standar "' + item.nama_laporan + '" (' + item.bab + ' — ' + item.ep_kode + ') ke laporan aktif?\n\nCover, Rujukan EP, Tabel Utama (Smart Tool ' + item.id_tool_utama + '), & ringkasan akan disesuaikan otomatis.')) {
            return false;
        }
    }

    var lap = getActiveLap();
    lap.catalogId = item.id_katalog;
    lap.judul = String(item.nama_laporan || '').replace(/^LAPORAN\s+/i, '').trim().toUpperCase();
    lap.subjudul = item.label_klaster + (item.jenis_relasi ? (' • ' + item.jenis_relasi) : '');
    lap.kodeEP = item.bab + ' — Standar ' + item.standar + ', Kriteria ' + item.kriteria + ' • ' + item.ep_kode;
    lap.kodeRDOWS = item.kode_rdows || 'D, W';
    lap.regulasiInti = item.regulasi_inti || '';
    lap.penyusun = item.unit_tim || item.label_klaster;
    lap.jabatanPenyusun = 'Penanggung Jawab ' + (item.unit_tim || item.label_klaster.split('—')[0].trim());

    // Sesuaikan saran periode otomatis bila standar bersifat insidentil/khusus (user tetap bebas mengubah)
    if (item.mode_laporan === 'khusus' && !lap.isManualPeriode) {
        setPeriodType('insidentil', true);
    }

    // Aktifkan Smart Tool Utama dari CSV secara Live-Sync
    if (typeof selectSmartTool === 'function' && item.id_tool_utama && SMART_TOOLS_DEF[item.id_tool_utama]) {
        selectSmartTool(item.id_tool_utama, true);
        var exp = buildSmartToolExport(item.id_tool_utama);
        lap.mainTableTitle = (exp && exp.title) ? exp.title : SMART_TOOLS_DEF[item.id_tool_utama].tableTitle;
        lap.narasiAnalisis = (exp && exp.summary) ? exp.summary : '';
    }

    var lpStr = (item.klaster_pendukung_lp || []).join(', ');
    var lsStr = (item.mitra_lintas_sektor_ls || []).join(', ');
    lap.catatanPelaksanaan = 'Alur pelaporan: ' + (item.alur_pelaporan_dan_tanggungjawab || 'Kepala Puskesmas & Lokmin') +
        (lpStr ? (' | Lintas Program: ' + lpStr) : '') +
        (lsStr ? (' | Lintas Sektor: ' + lsStr) : '') + '.';

    lap.fotoJudul = 'LAMPIRAN DOKUMENTASI FOTO — ' + lap.judul;

    // Jika RTL aktif, perbarui saran gap awal dari Smart Tool terpilih
    if (lap.useRtl && typeof extractGapsFromActiveSmartTool === 'function') {
        var gaps = extractGapsFromActiveSmartTool();
        if (gaps.length > 0) {
            lap.rtlRows = gaps;
            if (lap.useMonev) {
                lap.monevRows = gaps.map(function (g) {
                    return {
                        tanggalMonev: lap.tanggal || getTodayISO(),
                        tindakLanjutDimonitor: g.realisasiTL || g.rtl,
                        indikatorBukti: 'Verifikasi ulang data pada periode berikutnya',
                        hasilPascaTL: 'Dalam pemantauan efektivitas pasca-tindak lanjut',
                        status: 'Dalam Pemantauan',
                        kesimpulanRekomendasi: 'Pantau konsistensi pelaksanaan pada Lokmin/RTM berikutnya'
                    };
                });
            }
        }
    }

    syncSmartToolsForActiveCatalog(item);
    scheduleAutoSave();
    loadLapFormFromState();
    updatePreview('modul-utama');
    return true;
}

function openAiModalWithSelectedCatalog() {
    var item = getSelectedCatalogItem();
    var lap = getActiveLap();
    if (item && lap.catalogId !== item.id_katalog) {
        if (!applySelectedGuidanceToReport(false)) return;
    }
    if (typeof openAiModal === 'function') {
        openAiModal(item || findCatalogById(getActiveLap().catalogId));
    }
}

// ==========================================================================
// BAGIAN 2: SINKRONISASI FORM SIDEBAR (LANGKAH 2, 3, & 4)
// ==========================================================================

function loadLapFormFromState() {
    var lap = getActiveLap();

    syncPeriodButtonsUI();
    renderPeriodSubOptionsUI();

    document.getElementById('lapTanggal').value = lap.tanggal || getTodayISO();
    document.getElementById('lapPeriodeLabel').value = lap.periodeLabel || '';
    document.getElementById('lapJudul').value = lap.judul || '';
    document.getElementById('lapSubjudul').value = lap.subjudul || '';
    document.getElementById('lapNomorLengkap').value = lap.nomorLengkap || '';
    document.getElementById('lapKodeEP').value = lap.kodeEP || '';
    document.getElementById('lapPenyusun').value = lap.penyusun || '';
    document.getElementById('lapLokasi').value = lap.lokasi || '';
    document.getElementById('lapJabatanPenyusun').value = lap.jabatanPenyusun || '';
    document.getElementById('lapNamaPenyusun').value = lap.namaPenyusun || '';
    document.getElementById('lapNipPenyusun').value = lap.nipPenyusun || '';

    document.getElementById('lapShowCover').checked = !!lap.showCover;
    document.getElementById('lapShowKop').checked = !!lap.showKop;
    document.getElementById('lapSectionNewPage').checked = !!lap.sectionNewPage;
    document.getElementById('lapShowTtd').checked = !!lap.showTtd;
    document.getElementById('lapShowFooter').checked = !!lap.showFooter;

    // Langkah 3: Tabel Utama
    document.getElementById('lapMainTableOrient').value = normalizeOrientation(lap.mainTableOrient);
    document.getElementById('lapMainTableTitle').value = lap.mainTableTitle || '';
    document.getElementById('lapNarasiAnalisis').value = lap.narasiAnalisis || '';
    document.getElementById('lapCatatanPelaksanaan').value = lap.catatanPelaksanaan || '';

    if (typeof selectSmartTool === 'function' && lap.activeToolId && lap.activeToolId !== activeSmartToolId) {
        selectSmartTool(lap.activeToolId, true);
    }

    // Langkah 4: Opsi Lanjutan
    document.getElementById('lapUseRtl').checked = !!lap.useRtl;
    document.getElementById('lapRtlOrient').value = normalizeOrientation(lap.rtlOrient);
    document.getElementById('lapRtlJudul').value = lap.rtlJudul || '';

    document.getElementById('lapUseMonev').checked = !!lap.useMonev;
    document.getElementById('lapMonevOrient').value = normalizeOrientation(lap.monevOrient);
    document.getElementById('lapMonevJudul').value = lap.monevJudul || '';

    document.getElementById('lapUseFoto').checked = !!lap.useFoto;
    document.getElementById('lapFotoOrient').value = normalizeOrientation(lap.fotoOrient);
    document.getElementById('lapFotoCols').value = (lap.fotoCols === '1') ? '1' : '2';
    document.getElementById('lapFotoJudul').value = lap.fotoJudul || '';

    toggleFollowUpVisibility();
    renderRtlRowsBuilder();
    renderMonevRowsBuilder();
    renderFotoItemsBuilder();
}

function toggleFollowUpVisibility() {
    var lap = getActiveLap();
    document.getElementById('lapRtlWrap').style.display = lap.useRtl ? 'block' : 'none';
    document.getElementById('lapMonevWrap').style.display = lap.useMonev ? 'block' : 'none';
    document.getElementById('lapFotoWrap').style.display = lap.useFoto ? 'block' : 'none';
}

function updateActiveField(field, val, focusTarget) {
    var lap = getActiveLap();
    lap[field] = val;

    // Jika periode Insidentil & belum diedit manual, ikuti perubahan Tanggal Laporan otomatis
    if (field === 'tanggal' && lap.periodType === 'insidentil' && !lap.isManualPeriode) {
        lap.periodeLabel = PERIOD_META.insidentil.buildLabel('', lap.tahunLaporan, val);
        var inpP = document.getElementById('lapPeriodeLabel');
        if (inpP) inpP.value = lap.periodeLabel;
    }

    scheduleAutoSave();
    updatePreview(focusTarget);
}

function toggleLapFlag(flag, checked, focusTarget) {
    getActiveLap()[flag] = !!checked;
    scheduleAutoSave();
    updatePreview(focusTarget);
}

function toggleFollowUpOption(flag, checked, focusTarget) {
    getActiveLap()[flag] = !!checked;
    toggleFollowUpVisibility();
    scheduleAutoSave();
    updatePreview(checked ? focusTarget : 'modul-utama');
}

function syncAutoSummaryToNarasi() {
    var exp = (typeof getActiveSmartToolExportData === 'function') ? getActiveSmartToolExportData() : null;
    if (!exp || !exp.summary) return;
    var lap = getActiveLap();
    lap.narasiAnalisis = exp.summary;
    var ta = document.getElementById('lapNarasiAnalisis');
    if (ta) ta.value = lap.narasiAnalisis;
    scheduleAutoSave();
    updatePreview('ringkasan-analisis');
}

// ==========================================================================
// BAGIAN 3: BUILDER OPSI 4A — ANALISIS MASALAH, RTL & TINDAK LANJUT (TL)
// ==========================================================================

function autoPullGapsToRtl() {
    if (typeof extractGapsFromActiveSmartTool !== 'function') return;
    var gaps = extractGapsFromActiveSmartTool();
    if (!gaps || gaps.length === 0) {
        alert('Seluruh indikator pada Tabel Utama sudah memenuhi target / tidak ditemukan gap risiko tinggi.\n\nAnda tetap dapat menambahkan baris RTL/TL secara manual.');
        return;
    }

    var lap = getActiveLap();
    if (lap.rtlRows && lap.rtlRows.length > 0) {
        if (!confirm('Ditemukan ' + gaps.length + ' temuan/gap dari Tabel Utama. Ganti daftar RTL/TL saat ini dengan temuan tersebut? (Klik Cancel untuk menambahkan di bawahnya)')) {
            lap.rtlRows = lap.rtlRows.concat(gaps);
        } else {
            lap.rtlRows = gaps;
        }
    } else {
        lap.rtlRows = gaps;
    }

    lap.useRtl = true;
    var chk = document.getElementById('lapUseRtl');
    if (chk) chk.checked = true;
    toggleFollowUpVisibility();
    scheduleAutoSave();
    renderRtlRowsBuilder();
    updatePreview('modul-rtl');
}

function addRtlRow() {
    var lap = getActiveLap();
    if (!lap.rtlRows) lap.rtlRows = [];
    lap.rtlRows.push({
        masalah: '',
        akarMasalah: '',
        rtl: '',
        realisasiTL: '',
        pj: lap.penyusun || '',
        targetWaktu: ''
    });
    scheduleAutoSave();
    renderRtlRowsBuilder();
    updatePreview('modul-rtl-row-' + (lap.rtlRows.length - 1));
}

function removeRtlRow(idx) {
    var arr = getActiveLap().rtlRows;
    arr.splice(idx, 1);
    scheduleAutoSave();
    renderRtlRowsBuilder();
    updatePreview(arr.length > 0 ? ('modul-rtl-row-' + Math.min(idx, arr.length - 1)) : 'modul-rtl');
}

function moveRtlRow(idx, delta) {
    var arr = getActiveLap().rtlRows;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    scheduleAutoSave();
    renderRtlRowsBuilder();
    updatePreview('modul-rtl-row-' + target);
}

function updateRtlRowField(idx, field, val) {
    var row = getActiveLap().rtlRows[idx];
    if (!row) return;
    row[field] = val;
    scheduleAutoSave();
    updatePreview('modul-rtl-row-' + idx);
}

function renderRtlRowsBuilder() {
    var el = document.getElementById('lapRtlRowsContainer');
    if (!el) return;
    var rows = getActiveLap().rtlRows || [];
    if (rows.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada baris RTL/TL. Klik "Tarik Gap dari Tabel Utama" atau "+ Tambah Baris RTL/TL".</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var tId = 'modul-rtl-row-' + i;
        html += '<div class="rtl-row-card" data-focus-target="' + tId + '">';
        html += '<div class="builder-item-header"><span>RTL &amp; TL #' + (i + 1) + '</span><div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRtlRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < rows.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveRtlRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeRtlRow(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Masalah / Temuan / Gap</label><textarea rows="2" data-focus-target="' + tId + '" oninput="updateRtlRowField(' + i + ',\'masalah\',this.value)">' + escapeHtml(r.masalah || '') + '</textarea></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Akar Masalah (5 Whys)</label><textarea rows="2" data-focus-target="' + tId + '" oninput="updateRtlRowField(' + i + ',\'akarMasalah\',this.value)">' + escapeHtml(r.akarMasalah || '') + '</textarea></div></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Rencana Tindak Lanjut (RTL)</label><textarea rows="2" data-focus-target="' + tId + '" oninput="updateRtlRowField(' + i + ',\'rtl\',this.value)">' + escapeHtml(r.rtl || '') + '</textarea></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Realisasi Tindak Lanjut (TL)</label><textarea rows="2" data-focus-target="' + tId + '" placeholder="Tindakan nyata yang sudah dikerjakan..." oninput="updateRtlRowField(' + i + ',\'realisasiTL\',this.value)">' + escapeHtml(r.realisasiTL || '') + '</textarea></div></div>';

        html += '<div class="form-row" style="margin-bottom:0;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>PJ Pelaksana</label><input type="text" data-focus-target="' + tId + '" value="' + escapeHtml(r.pj || '') + '" oninput="updateRtlRowField(' + i + ',\'pj\',this.value)"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Target Waktu</label><input type="text" data-focus-target="' + tId + '" value="' + escapeHtml(r.targetWaktu || '') + '" oninput="updateRtlRowField(' + i + ',\'targetWaktu\',this.value)"></div></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// BAGIAN 4: BUILDER OPSI 4B — HASIL MONITORING & EVALUASI TERHADAP TL
// ==========================================================================

function autoSyncMonevFromRtl() {
    var lap = getActiveLap();
    var rtls = lap.rtlRows || [];
    if (rtls.length === 0) {
        alert('Belum ada baris pada bagian RTL & TL di atas untuk disalin.');
        return;
    }

    var generated = rtls.map(function (r) {
        return {
            tanggalMonev: lap.tanggal || getTodayISO(),
            tindakLanjutDimonitor: (r.realisasiTL || r.rtl || r.masalah || '').trim(),
            indikatorBukti: 'Verifikasi capaian ulang / daftar tilik / bukti dokumen perbaikan',
            hasilPascaTL: '',
            status: 'Tuntas / Efektif',
            kesimpulanRekomendasi: 'Pertahankan & standardisasi pada siklus berikutnya'
        };
    });

    if (lap.monevRows && lap.monevRows.length > 0) {
        if (!confirm('Salin ' + generated.length + ' baris TL dari Bagian A menggantikan daftar Monitoring TL saat ini?')) return;
    }

    lap.monevRows = generated;
    lap.useMonev = true;
    var chk = document.getElementById('lapUseMonev');
    if (chk) chk.checked = true;
    toggleFollowUpVisibility();
    scheduleAutoSave();
    renderMonevRowsBuilder();
    updatePreview('modul-monev');
}

function addMonevRow() {
    var lap = getActiveLap();
    if (!lap.monevRows) lap.monevRows = [];
    lap.monevRows.push({
        tanggalMonev: lap.tanggal || getTodayISO(),
        tindakLanjutDimonitor: '',
        indikatorBukti: '',
        hasilPascaTL: '',
        status: 'Tuntas / Efektif',
        kesimpulanRekomendasi: ''
    });
    scheduleAutoSave();
    renderMonevRowsBuilder();
    updatePreview('modul-monev-row-' + (lap.monevRows.length - 1));
}

function removeMonevRow(idx) {
    var arr = getActiveLap().monevRows;
    arr.splice(idx, 1);
    scheduleAutoSave();
    renderMonevRowsBuilder();
    updatePreview(arr.length > 0 ? ('modul-monev-row-' + Math.min(idx, arr.length - 1)) : 'modul-monev');
}

function moveMonevRow(idx, delta) {
    var arr = getActiveLap().monevRows;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    scheduleAutoSave();
    renderMonevRowsBuilder();
    updatePreview('modul-monev-row-' + target);
}

function updateMonevRowField(idx, field, val) {
    var row = getActiveLap().monevRows[idx];
    if (!row) return;
    row[field] = val;
    scheduleAutoSave();
    updatePreview('modul-monev-row-' + idx);
}

function renderMonevRowsBuilder() {
    var el = document.getElementById('lapMonevRowsContainer');
    if (!el) return;
    var rows = getActiveLap().monevRows || [];
    if (rows.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada baris Monitoring TL. Klik "Salin Daftar TL dari Atas" atau "+ Tambah Baris Monitoring".</div>';
        return;
    }

    var statusOpts = ['Tuntas / Efektif', 'Efektif / Lanjutkan', 'Dalam Pemantauan', 'Belum Efektif / Revisi'];
    var html = '';
    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var tId = 'modul-monev-row-' + i;
        html += '<div class="monev-row-card" data-focus-target="' + tId + '">';
        html += '<div class="builder-item-header"><span>Monitoring TL #' + (i + 1) + '</span><div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveMonevRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < rows.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveMonevRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeMonevRow(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Tanggal Monitoring</label><input type="date" data-focus-target="' + tId + '" value="' + escapeHtml(r.tanggalMonev || '') + '" oninput="updateMonevRowField(' + i + ',\'tanggalMonev\',this.value)"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Status Hasil Monitoring</label>' +
            '<select data-focus-target="' + tId + '" onchange="updateMonevRowField(' + i + ',\'status\',this.value)">' +
                statusOpts.map(function (opt) { return '<option value="' + opt + '"' + ((r.status || '') === opt ? ' selected' : '') + '>' + opt + '</option>'; }).join('') +
            '</select></div></div>';

        html += '<div class="form-group" style="margin-bottom:5px;"><label>Tindak Lanjut (TL) yang Dimonitor</label>' +
            '<textarea rows="2" data-focus-target="' + tId + '" oninput="updateMonevRowField(' + i + ',\'tindakLanjutDimonitor\',this.value)">' + escapeHtml(r.tindakLanjutDimonitor || '') + '</textarea></div>';

        html += '<div class="form-row" style="margin-bottom:5px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label>Indikator / Bukti Verifikasi</label><textarea rows="2" data-focus-target="' + tId + '" oninput="updateMonevRowField(' + i + ',\'indikatorBukti\',this.value)">' + escapeHtml(r.indikatorBukti || '') + '</textarea></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label>Hasil Pengukuran Pasca-TL</label><textarea rows="2" data-focus-target="' + tId + '" placeholder="Mis. Capaian naik dari 64% menjadi 82%..." oninput="updateMonevRowField(' + i + ',\'hasilPascaTL\',this.value)">' + escapeHtml(r.hasilPascaTL || '') + '</textarea></div></div>';

        html += '<div class="form-group" style="margin-bottom:0;"><label>Kesimpulan Efektivitas &amp; Rekomendasi Lanjutan</label>' +
            '<textarea rows="2" data-focus-target="' + tId + '" oninput="updateMonevRowField(' + i + ',\'kesimpulanRekomendasi\',this.value)">' + escapeHtml(r.kesimpulanRekomendasi || '') + '</textarea></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// BAGIAN 5: BUILDER OPSI 4C — KOMPRESOR & DOKUMENTASI FOTO KEGIATAN
// ==========================================================================

function compressImageFileToDataUrl(file, maxWidth, quality) {
    return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function (e) {
            var img = new Image();
            img.onload = function () {
                var w = img.naturalWidth || img.width;
                var h = img.naturalHeight || img.height;
                if (w > maxWidth) { h = Math.round((h * maxWidth) / w); w = maxWidth; }
                var canvas = document.createElement('canvas');
                canvas.width = w; canvas.height = h;
                var ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                try { resolve(canvas.toDataURL('image/jpeg', quality || 0.78)); }
                catch (err) { resolve(e.target.result); }
            };
            img.onerror = function () { reject(new Error('Gagal memproses gambar ' + file.name)); };
            img.src = e.target.result;
        };
        reader.onerror = function () { reject(new Error('Gagal membaca berkas ' + file.name)); };
        reader.readAsDataURL(file);
    });
}

function handleActivityFotosUpload(event) {
    var files = event.target.files;
    if (!files || !files.length) return;
    var lap = getActiveLap();
    if (!lap.fotoItems) lap.fotoItems = [];

    var tasks = [];
    for (var i = 0; i < files.length; i++) {
        (function (f) {
            tasks.push(compressImageFileToDataUrl(f, 960, 0.78).then(function (dataUrl) {
                var cleanName = String(f.name || 'Foto Kegiatan').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
                lap.fotoItems.push({
                    caption: cleanName,
                    tanggal: formatTanggalIndo(lap.tanggal || getTodayISO()),
                    lokasi: lap.lokasi || '',
                    dataUrl: dataUrl
                });
            }));
        })(files[i]);
    }

    Promise.all(tasks).then(function () {
        lap.useFoto = true;
        var chk = document.getElementById('lapUseFoto');
        if (chk) chk.checked = true;
        toggleFollowUpVisibility();
        scheduleAutoSave();
        renderFotoItemsBuilder();
        updatePreview('modul-foto');
    }).catch(function (err) {
        alert('Sebagian foto gagal dimuat: ' + err.message);
    });

    event.target.value = '';
}

function removeFotoItem(idx) {
    getActiveLap().fotoItems.splice(idx, 1);
    scheduleAutoSave();
    renderFotoItemsBuilder();
    updatePreview('modul-foto');
}

function moveFotoItem(idx, delta) {
    var arr = getActiveLap().fotoItems;
    var target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[target]; arr[target] = tmp;
    scheduleAutoSave();
    renderFotoItemsBuilder();
    updatePreview('modul-foto');
}

function updateFotoItemField(idx, field, val) {
    var item = getActiveLap().fotoItems[idx];
    if (!item) return;
    item[field] = val;
    scheduleAutoSave();
    updatePreview('modul-foto');
}

function renderFotoItemsBuilder() {
    var el = document.getElementById('lapFotoItemsContainer');
    if (!el) return;
    var items = getActiveLap().fotoItems || [];
    if (items.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada foto diunggah. Klik "Pilih / Tambah Foto Kegiatan" di atas.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
        var it = items[i];
        html += '<div class="foto-item-card" data-focus-target="modul-foto">';
        html += '<div class="builder-item-header"><span>Foto #' + (i + 1) + '</span><div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveFotoItem(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < items.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveFotoItem(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeFotoItem(' + i + ')"><i class="fa-solid fa-trash"></i></button>';
        html += '</div></div>';

        html += '<div class="foto-item-layout">' +
            '<div class="foto-thumb-wrap">' + (it.dataUrl ? ('<img src="' + it.dataUrl + '" alt="Foto" class="foto-thumb-img">') : '<i class="fa-solid fa-image" style="color:#94a3b8;"></i>') + '</div>' +
            '<div>' +
                '<div class="form-group" style="margin-bottom:4px;"><label>Keterangan Foto</label><input type="text" data-focus-target="modul-foto" value="' + escapeHtml(it.caption || '') + '" oninput="updateFotoItemField(' + i + ',\'caption\',this.value)"></div>' +
                '<div class="form-row">' +
                    '<input type="text" data-focus-target="modul-foto" value="' + escapeHtml(it.tanggal || '') + '" placeholder="Tanggal" oninput="updateFotoItemField(' + i + ',\'tanggal\',this.value)">' +
                    '<input type="text" data-focus-target="modul-foto" value="' + escapeHtml(it.lokasi || '') + '" placeholder="Lokasi" oninput="updateFotoItemField(' + i + ',\'lokasi\',this.value)">' +
                '</div></div></div></div>';
    }
    el.innerHTML = html;
}
