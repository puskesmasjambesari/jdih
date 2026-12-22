// ==========================================================================
// TQM – RUK – RPK – Perubahan RPK Puskesmas Builder Pro v3.1 by Anwar Hidayat
// FILE 5/9: js-tqm-extras.js (BARU)
// Berisi: Jabatan Pimpinan Dinamis, Mode Pelaksana (Individu/Tim), PQCDSME,
//         Time Line Berwarna Rencana & Realisasi (Bab I-VIII), Voting NGT Tim,
//         Diagram Prototype Improvement SVG, Lampiran Pertemuan Tim & 6 AI
// ==========================================================================

// ==========================================================================
// 1. JABATAN PIMPINAN DINAMIS (FLEKSIBEL LINTAS INSTANSI)
// ==========================================================================

function onPimpinanJabatanPresetChange(val) {
    var inp = document.getElementById('cfgPimpinanJabatan');
    if (val === '__custom__') {
        if (inp) {
            inp.focus();
            inp.select();
        }
        return;
    }
    if (inp) inp.value = val;
    schedulePreviewUpdate('anchor-ttd');
}

function onPimpinanJabatanManualInput(val) {
    var sel = document.getElementById('cfgPimpinanJabatanPreset');
    if (sel) {
        var clean = String(val || '').trim();
        sel.value = PIMPINAN_JABATAN_PRESETS.indexOf(clean) >= 0 ? clean : '__custom__';
    }
    schedulePreviewUpdate('anchor-ttd');
}

function syncPimpinanJabatanUi() {
    var inp = document.getElementById('cfgPimpinanJabatan');
    var sel = document.getElementById('cfgPimpinanJabatanPreset');
    if (!inp || !sel) return;
    var val = (inp.value || '').trim() || 'Kepala Puskesmas';
    inp.value = val;
    sel.value = PIMPINAN_JABATAN_PRESETS.indexOf(val) >= 0 ? val : '__custom__';
}

// ==========================================================================
// 2. MODE PELAKSANA: KINERJA SENDIRI (DEFAULT) VS KINERJA TIM + ANGGOTA
// ==========================================================================

function setExecutionMode(mode) {
    var isTim = (mode === 'tim');
    state.tqm.executionMode = isTim ? 'tim' : 'individu';

    // Saat beralih ke mode Tim, default Lampiran Pertemuan Tim langsung tercentang
    if (isTim) {
        if (!state.tqm.teamMeetings) state.tqm.teamMeetings = { show: true, catatan: '', rows: [] };
        state.tqm.teamMeetings.show = true;
        setChk('tqmShowTeamMeetings', true);
    }

    updateTeamVisibilityUI();
    renderTeamMembersBuilder();
    renderNgtVotersBuilder();
    renderNgtTableBuilder();
    renderTeamMeetingsBuilder();
    triggerPreviewRefresh(isTim ? 'tqm-team-profile' : 'tqm-bab1');
}

function updateTeamVisibilityUI() {
    var isTim = isTeamExecutionMode();
    var wTeam = document.getElementById('wrapTqmTeamBuilder');
    var wNgtSec = document.getElementById('wrapNgtSection');
    var wMtgSec = document.getElementById('wrapTeamMeetingsSection');

    if (wTeam) wTeam.style.display = isTim ? 'block' : 'none';
    if (wNgtSec) wNgtSec.style.display = isTim ? 'block' : 'none';
    if (wMtgSec) wMtgSec.style.display = isTim ? 'block' : 'none';

    var wNgtBody = document.getElementById('wrapNgtBody');
    if (wNgtBody) wNgtBody.style.display = (isTim && state.tqm.ngt && state.tqm.ngt.enabled) ? 'block' : 'none';

    toggleTeamMeetingsBody();
}

function addTeamMember() {
    if (!state.tqm.team) state.tqm.team = { namaTim: '', members: [] };
    if (!Array.isArray(state.tqm.team.members)) state.tqm.team.members = [];
    var idx = state.tqm.team.members.length;
    state.tqm.team.members.push({
        id: nextUid('tm'),
        nama: 'Anggota ' + (idx + 1),
        jabatan: idx === 0 ? 'Ketua Tim' : 'Anggota',
        ikutVoting: true
    });
    renderTeamMembersBuilder();
    renderNgtVotersBuilder();
    renderNgtTableBuilder();
    triggerPreviewRefresh('tqm-team-profile');
}

function removeTeamMember(idx) {
    if (!state.tqm.team || !Array.isArray(state.tqm.team.members)) return;
    state.tqm.team.members.splice(idx, 1);
    renderTeamMembersBuilder();
    renderNgtVotersBuilder();
    renderNgtTableBuilder();
    triggerPreviewRefresh('tqm-team-profile');
}

function renderTeamMembersBuilder() {
    var el = document.getElementById('tqmTeamMembersContainer');
    if (!el) return;
    var members = (state.tqm.team && Array.isArray(state.tqm.team.members)) ? state.tqm.team.members : [];
    if (members.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada anggota tim. Klik "+ Anggota" untuk menambahkan.</div>';
        return;
    }

    var html = '<div style="display:grid; grid-template-columns:1.2fr 1fr 26px; gap:5px; font-size:0.65rem; font-weight:700; color:#475569; padding:0 5px 3px;">' +
        '<span>Nama Anggota Tim</span><span>Jabatan dalam Tim</span><span></span></div>';
    for (var i = 0; i < members.length; i++) {
        var m = members[i];
        html += '<div class="team-member-row">' +
            '<input type="text" value="' + escapeHtml(m.nama) + '" placeholder="Nama lengkap..." oninput="state.tqm.team.members[' + i + '].nama=this.value; renderNgtVotersBuilder(); renderNgtTableBuilder(); schedulePreviewUpdate(\'tqm-team-profile\')">' +
            '<input type="text" value="' + escapeHtml(m.jabatan) + '" placeholder="Ketua / Sekretaris / Anggota..." oninput="state.tqm.team.members[' + i + '].jabatan=this.value; schedulePreviewUpdate(\'tqm-team-profile\')">' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removeTeamMember(' + i + ')"><i class="fa-solid fa-trash"></i></button>' +
        '</div>';
    }
    el.innerHTML = html;
}

// ==========================================================================
// 3. ANALISIS UNSUR PQCDSME PADA PEMILIHAN TEMA (+ AI)
// ==========================================================================

function togglePqcdsmeBody() {
    var body = document.getElementById('wrapPqcdsmeBody');
    if (body) body.style.display = (state.tqm.pqcdsme && state.tqm.pqcdsme.show) ? 'block' : 'none';
}

function ensurePqcdsmeItems() {
    if (!state.tqm.pqcdsme) state.tqm.pqcdsme = { show: true, ringkasan: '', items: [] };
    var byCode = {};
    (state.tqm.pqcdsme.items || []).forEach(function (it) {
        if (it && it.kode) byCode[String(it.kode).toUpperCase()] = it;
    });
    state.tqm.pqcdsme.items = PQCDSME_DEFS.map(function (def) {
        var prev = byCode[def.kode];
        return {
            kode: def.kode,
            relevansi: (prev && PQCDSME_RELEVANSI_OPTS.indexOf(prev.relevansi) >= 0) ? prev.relevansi : 'Terkait Langsung',
            kondisiSaatIni: (prev && prev.kondisiSaatIni) ? prev.kondisiSaatIni : '',
            targetKontribusi: (prev && prev.targetKontribusi) ? prev.targetKontribusi : ''
        };
    });
}

function renderPqcdsmeBuilder() {
    ensurePqcdsmeItems();
    togglePqcdsmeBody();
    var el = document.getElementById('tqmPqcdsmeContainer');
    if (!el) return;

    var items = state.tqm.pqcdsme.items || [];
    var html = '';
    for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var def = PQCDSME_DEFS[i] || { kode: it.kode, nama: it.kode };
        var relOpts = PQCDSME_RELEVANSI_OPTS.map(function (o) {
            return '<option value="' + o + '"' + (it.relevansi === o ? ' selected' : '') + '>' + o + '</option>';
        }).join('');

        html += '<div class="pq-card">' +
            '<div class="builder-item-header" style="margin-bottom:4px;">' +
                '<span><span class="pq-badge">' + escapeHtml(def.kode) + '</span> ' + escapeHtml(def.nama) + '</span>' +
                '<select style="width:auto; padding:2px 5px; font-size:0.67rem;" onchange="state.tqm.pqcdsme.items[' + i + '].relevansi=this.value; triggerPreviewRefresh(\'tqm-pqcdsme\')">' + relOpts + '</select>' +
            '</div>' +
            '<div class="form-row" style="margin-bottom:0;">' +
                '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.66rem;">Kondisi Saat Ini</label><textarea rows="2" oninput="state.tqm.pqcdsme.items[' + i + '].kondisiSaatIni=this.value; schedulePreviewUpdate(\'tqm-pqcdsme\')">' + escapeHtml(it.kondisiSaatIni) + '</textarea></div>' +
                '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.66rem;">Target Kontribusi Tema</label><textarea rows="2" oninput="state.tqm.pqcdsme.items[' + i + '].targetKontribusi=this.value; schedulePreviewUpdate(\'tqm-pqcdsme\')">' + escapeHtml(it.targetKontribusi) + '</textarea></div>' +
            '</div>' +
        '</div>';
    }
    el.innerHTML = html;
}

async function aiGeneratePqcdsme() {
    var meta = getUsgRankedMeta(state.tqm.usg);
    var topProblem = meta.topIdx >= 0 ? state.tqm.usg.rows[meta.topIdx].masalah : state.tqm.perumusan.rumusanMasalah;
    var data = await callAiWorker('tqm_pqcdsme_ai', {
        instansi: document.getElementById('cfgPuskesmas').value,
        masalahPrioritas: topProblem,
        rumusanMasalah: state.tqm.perumusan.rumusanMasalah,
        temaPerbaikan: state.tqm.perumusan.temaPerbaikan,
        judulPerbaikan: state.tqm.perumusan.judulPerbaikan
    }, null, 'AI menganalisis 7 unsur PQCDSME untuk pemilihan tema...');

    if (!data) return;
    ensurePqcdsmeItems();
    if (data.ringkasan) {
        state.tqm.pqcdsme.ringkasan = data.ringkasan;
        setVal('tqmPqcdsmeRingkasan', data.ringkasan);
    }
    if (Array.isArray(data.items)) {
        var mapByCode = {};
        data.items.forEach(function (x) { if (x && x.kode) mapByCode[String(x.kode).toUpperCase()] = x; });
        for (var i = 0; i < state.tqm.pqcdsme.items.length; i++) {
            var cur = state.tqm.pqcdsme.items[i];
            var found = mapByCode[cur.kode];
            if (found) {
                if (PQCDSME_RELEVANSI_OPTS.indexOf(found.relevansi) >= 0) cur.relevansi = found.relevansi;
                if (found.kondisiSaatIni) cur.kondisiSaatIni = found.kondisiSaatIni;
                if (found.targetKontribusi) cur.targetKontribusi = found.targetKontribusi;
            }
        }
    }
    state.tqm.pqcdsme.show = true;
    setChk('tqmShowPqcdsme', true);
    renderPqcdsmeBuilder();
    triggerPreviewRefresh('tqm-pqcdsme');
}

// ==========================================================================
// 4. TIME LINE BERWARNA RENCANA (BAB III) & REALISASI (LAMPIRAN PASCA BAB VIII)
// ==========================================================================

function ensureTimelineRows() {
    if (!state.tqm.timeline) {
        state.tqm.timeline = {
            showPlan: true, showRealisasi: true,
            periodLabels: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'],
            ringkasanRealisasi: '', rows: []
        };
    }
    var tl = state.tqm.timeline;
    if (!Array.isArray(tl.periodLabels) || tl.periodLabels.length === 0) {
        tl.periodLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];
    }
    var pLen = tl.periodLabels.length;
    var defaultBabs = [
        { bab: 'Bab I', tahapan: 'Pendahuluan & Pengumpulan Data Dasar' },
        { bab: 'Bab II', tahapan: 'Identifikasi & Penetapan Prioritas Masalah' },
        { bab: 'Bab III', tahapan: 'Penetapan Tema, Akar Penyebab & Verifikasi' },
        { bab: 'Bab IV', tahapan: 'Pemilihan Solusi, 5W+2H & Initial Goal' },
        { bab: 'Bab V', tahapan: 'Implementasi Perbaikan' },
        { bab: 'Bab VI', tahapan: 'Monitoring Terhadap Implementasi' },
        { bab: 'Bab VII', tahapan: 'Evaluasi Kegiatan Perbaikan' },
        { bab: 'Bab VIII', tahapan: 'Penetapan Standar Baru (SDCA) & Prototype' }
    ];
    if (!Array.isArray(tl.rows) || tl.rows.length === 0) {
        tl.rows = defaultBabs.map(function (d, idx) {
            var sl = new Array(pLen).fill(false);
            sl[Math.min(pLen - 1, Math.floor((idx / 8) * pLen))] = true;
            return {
                bab: d.bab, tahapan: d.tahapan, pj: 'Ketua Tim / PJ',
                planSlots: sl.slice(), actualSlots: sl.slice(),
                status: 'Tepat Waktu', catatan: '', catatanRealisasi: ''
            };
        });
    } else {
        for (var i = 0; i < tl.rows.length; i++) {
            tl.rows[i].planSlots = normalizeBoolSlots(tl.rows[i].planSlots, pLen);
            tl.rows[i].actualSlots = normalizeBoolSlots(tl.rows[i].actualSlots, pLen);
        }
    }
}

function toggleTimelinePlanBody() {
    var el = document.getElementById('wrapTimelinePlanBody');
    if (el) el.style.display = (state.tqm.timeline && state.tqm.timeline.showPlan) ? 'block' : 'none';
}

function toggleTimelineRealBody() {
    var el = document.getElementById('wrapTimelineRealBody');
    if (el) el.style.display = (state.tqm.timeline && state.tqm.timeline.showRealisasi) ? 'block' : 'none';
}

function onTimelinePeriodsInput(raw) {
    var labels = String(raw || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 12);
    if (labels.length === 0) labels = ['Bln 1', 'Bln 2', 'Bln 3', 'Bln 4', 'Bln 5', 'Bln 6'];
    state.tqm.timeline.periodLabels = labels;
    ensureTimelineRows();
    renderTimelinePlanBuilder();
    renderTimelineRealisasiBuilder();
    schedulePreviewUpdate('tqm-timeline-plan');
}

function toggleTimelineSlot(rowIdx, slotIdx, isActual, checked) {
    ensureTimelineRows();
    var r = state.tqm.timeline.rows[rowIdx];
    if (!r) return;
    if (isActual) {
        r.actualSlots[slotIdx] = !!checked;
        var pillA = document.getElementById('tlActPill_' + rowIdx + '_' + slotIdx);
        if (pillA) pillA.classList.toggle('is-actual', !!checked);
        triggerPreviewRefresh('tqm-lamp-timeline');
    } else {
        r.planSlots[slotIdx] = !!checked;
        var pillP = document.getElementById('tlPlanPill_' + rowIdx + '_' + slotIdx);
        if (pillP) pillP.classList.toggle('is-plan', !!checked);
        triggerPreviewRefresh('tqm-timeline-plan');
    }
}

function renderTimelinePlanBuilder() {
    ensureTimelineRows();
    toggleTimelinePlanBody();
    var el = document.getElementById('tqmTimelinePlanContainer');
    if (!el) return;

    var tl = state.tqm.timeline;
    var periods = tl.periodLabels;
    var rows = tl.rows;
    var html = '';

    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        html += '<div class="builder-item-white" style="padding:6px 7px; margin-bottom:5px;">' +
            '<div class="builder-item-header" style="margin-bottom:4px;">' +
                '<span><span class="status-chip is-code">' + escapeHtml(r.bab) + '</span> ' + escapeHtml(r.tahapan) + '</span>' +
            '</div>' +
            '<div class="form-row" style="margin-bottom:4px;">' +
                '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Uraian Tahapan</label><input type="text" value="' + escapeHtml(r.tahapan) + '" oninput="state.tqm.timeline.rows[' + i + '].tahapan=this.value; schedulePreviewUpdate(\'tqm-timeline-plan\')"></div>' +
                '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Penanggung Jawab</label><input type="text" value="' + escapeHtml(r.pj || '') + '" oninput="state.tqm.timeline.rows[' + i + '].pj=this.value; schedulePreviewUpdate(\'tqm-timeline-plan\')"></div>' +
            '</div>' +
            '<div class="tl-slot-grid">';
        for (var p = 0; p < periods.length; p++) {
            var chk = !!r.planSlots[p];
            html += '<label id="tlPlanPill_' + i + '_' + p + '" class="tl-slot-pill' + (chk ? ' is-plan' : '') + '">' +
                '<input type="checkbox"' + (chk ? ' checked' : '') + ' onchange="toggleTimelineSlot(' + i + ',' + p + ',false,this.checked)">' +
                '<span>' + escapeHtml(periods[p]) + '</span></label>';
        }
        html += '</div>' +
            '<div class="form-group" style="margin-top:4px; margin-bottom:0;"><label style="font-size:0.64rem;">Catatan Rencana</label><input type="text" value="' + escapeHtml(r.catatan || '') + '" oninput="state.tqm.timeline.rows[' + i + '].catatan=this.value; schedulePreviewUpdate(\'tqm-timeline-plan\')"></div>' +
        '</div>';
    }
    el.innerHTML = html;
}

function syncTimelineRealisasiFromPlan() {
    ensureTimelineRows();
    var rows = state.tqm.timeline.rows;
    for (var i = 0; i < rows.length; i++) {
        rows[i].actualSlots = rows[i].planSlots.slice();
        rows[i].status = 'Tepat Waktu';
        if (!rows[i].catatanRealisasi) rows[i].catatanRealisasi = 'Terlaksana sesuai rencana';
    }
    renderTimelineRealisasiBuilder();
    triggerPreviewRefresh('tqm-lamp-timeline');
}

function renderTimelineRealisasiBuilder() {
    ensureTimelineRows();
    toggleTimelineRealBody();
    var el = document.getElementById('tqmTimelineRealContainer');
    if (!el) return;

    var tl = state.tqm.timeline;
    var periods = tl.periodLabels;
    var rows = tl.rows;
    var html = '';

    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var stOpts = TIMELINE_STATUS_OPTS.map(function (s) {
            return '<option value="' + s + '"' + (r.status === s ? ' selected' : '') + '>' + s + '</option>';
        }).join('');

        html += '<div class="builder-item-white" style="padding:6px 7px; margin-bottom:5px;">' +
            '<div class="builder-item-header" style="margin-bottom:4px;">' +
                '<span><span class="status-chip is-code">' + escapeHtml(r.bab) + '</span> ' + escapeHtml(r.tahapan) + '</span>' +
                '<select style="width:auto; padding:2px 5px; font-size:0.66rem;" onchange="state.tqm.timeline.rows[' + i + '].status=this.value; triggerPreviewRefresh(\'tqm-lamp-timeline\')">' + stOpts + '</select>' +
            '</div>' +
            '<label style="font-size:0.64rem; font-weight:600; color:#065f46;">Periode Realisasi Aktual (Hijau = Sesuai, Oranye = Bergeser):</label>' +
            '<div class="tl-slot-grid">';
        for (var p = 0; p < periods.length; p++) {
            var chk = !!r.actualSlots[p];
            html += '<label id="tlActPill_' + i + '_' + p + '" class="tl-slot-pill' + (chk ? ' is-actual' : '') + '">' +
                '<input type="checkbox"' + (chk ? ' checked' : '') + ' onchange="toggleTimelineSlot(' + i + ',' + p + ',true,this.checked)">' +
                '<span>' + escapeHtml(periods[p]) + '</span></label>';
        }
        html += '</div>' +
            '<div class="form-group" style="margin-top:4px; margin-bottom:0;"><label style="font-size:0.64rem;">Catatan Realisasi / Bukti Penyelesaian</label><input type="text" value="' + escapeHtml(r.catatanRealisasi || '') + '" oninput="state.tqm.timeline.rows[' + i + '].catatanRealisasi=this.value; schedulePreviewUpdate(\'tqm-lamp-timeline\')"></div>' +
        '</div>';
    }
    el.innerHTML = html;
}

async function aiGenerateTimelineRencana() {
    ensureTimelineRows();
    var periods = state.tqm.timeline.periodLabels;
    var data = await callAiWorker('tqm_timeline_rencana_ai', {
        tahun: getPlanningYear(),
        tema: state.tqm.perumusan.temaPerbaikan,
        judul: state.tqm.perumusan.judulPerbaikan,
        periodLabels: periods,
        pjUtama: document.getElementById('cfgPjJabatan').value
    }, null, 'AI menyusun Time Line Rencana Perbaikan Bab I s.d. Bab VIII...');

    if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
    if (Array.isArray(data.periodLabels) && data.periodLabels.length > 0) {
        state.tqm.timeline.periodLabels = data.periodLabels.slice(0, 12);
        setVal('tqmTimelinePeriods', state.tqm.timeline.periodLabels.join(', '));
    }
    var pLen = state.tqm.timeline.periodLabels.length;
    state.tqm.timeline.rows = data.items.map(function (it, idx) {
        var prev = state.tqm.timeline.rows[idx] || {};
        var pSlots = normalizeBoolSlots(it.planSlots, pLen);
        return {
            bab: it.bab || ('Bab ' + getRoman(idx)),
            tahapan: it.tahapan || prev.tahapan || '',
            pj: it.pj || prev.pj || 'Ketua Tim / PJ',
            planSlots: pSlots,
            actualSlots: Array.isArray(prev.actualSlots) ? normalizeBoolSlots(prev.actualSlots, pLen) : pSlots.slice(),
            status: prev.status || 'Tepat Waktu',
            catatan: it.catatan || '',
            catatanRealisasi: prev.catatanRealisasi || ''
        };
    });
    state.tqm.timeline.showPlan = true;
    setChk('tqmShowTimelinePlan', true);
    renderTimelinePlanBuilder();
    renderTimelineRealisasiBuilder();
    triggerPreviewRefresh('tqm-timeline-plan');
}

async function aiGenerateTimelineRealisasi() {
    ensureTimelineRows();
    var tl = state.tqm.timeline;
    var data = await callAiWorker('tqm_timeline_realisasi_ai', {
        periodLabels: tl.periodLabels,
        rencana: tl.rows.map(function (r) { return { bab: r.bab, tahapan: r.tahapan, planSlots: r.planSlots, catatan: r.catatan }; }),
        implementasi: state.tqm.implementasi.rows,
        monitoringKesimpulan: state.tqm.monitoring.kesimpulan,
        evaluasiKesimpulan: state.tqm.evaluasi.kesimpulan,
        standarBaruCount: (state.tqm.standarBaru.rows || []).length
    }, null, 'AI menyusun Time Line Realisasi Bab I s.d. Bab VIII...');

    if (!data) return;
    if (data.ringkasan) {
        tl.ringkasanRealisasi = data.ringkasan;
        setVal('tqmTimelineRealRingkasan', data.ringkasan);
    }
    if (Array.isArray(data.items)) {
        var pLen = tl.periodLabels.length;
        for (var i = 0; i < tl.rows.length; i++) {
            var m = data.items.find(function (x) { return String(x.bab || '').toLowerCase() === String(tl.rows[i].bab || '').toLowerCase(); }) || data.items[i];
            if (m) {
                tl.rows[i].actualSlots = normalizeBoolSlots(m.actualSlots, pLen);
                tl.rows[i].status = TIMELINE_STATUS_OPTS.indexOf(m.status) >= 0 ? m.status : 'Tepat Waktu';
                if (m.catatanRealisasi) tl.rows[i].catatanRealisasi = m.catatanRealisasi;
            }
        }
    }
    tl.showRealisasi = true;
    setChk('tqmShowTimelineReal', true);
    renderTimelineRealisasiBuilder();
    triggerPreviewRefresh('tqm-lamp-timeline');
}

// ==========================================================================
// 5. NOMINAL GROUP TECHNIQUE — NGT VOTING (KHUSUS MODE TIM + AI)
// ==========================================================================

function setUseNgt(checked) {
    if (!state.tqm.ngt) state.tqm.ngt = { enabled: false, pickMode: 'half_n', customCount: 3, rows: [], catatan: '' };
    state.tqm.ngt.enabled = !!checked;
    updateTeamVisibilityUI();
    if (checked && (!state.tqm.ngt.rows || state.tqm.ngt.rows.length === 0)) {
        syncNgtFromAkar(true);
    }
    renderNgtVotersBuilder();
    renderNgtTableBuilder();
    triggerPreviewRefresh('tqm-ngt');
}

function onNgtPickConfigChange() {
    var modeEl = document.getElementById('tqmNgtPickMode');
    var cntWrap = document.getElementById('wrapNgtCustomCount');
    var cntEl = document.getElementById('tqmNgtCustomCount');
    if (!state.tqm.ngt) return;

    state.tqm.ngt.pickMode = (modeEl && modeEl.value === 'custom') ? 'custom' : 'half_n';
    if (cntWrap) cntWrap.style.display = state.tqm.ngt.pickMode === 'custom' ? 'block' : 'none';
    if (cntEl) state.tqm.ngt.customCount = Math.max(1, parseInt(cntEl.value, 10) || 1);

    renderNgtTableBuilder();
    triggerPreviewRefresh('tqm-ngt');
}

function toggleNgtVoter(memberIdx, checked) {
    if (!state.tqm.team || !state.tqm.team.members[memberIdx]) return;
    state.tqm.team.members[memberIdx].ikutVoting = !!checked;
    renderNgtTableBuilder();
    triggerPreviewRefresh('tqm-ngt');
}

function renderNgtVotersBuilder() {
    var el = document.getElementById('tqmNgtVotersContainer');
    if (!el) return;
    var members = (state.tqm.team && Array.isArray(state.tqm.team.members)) ? state.tqm.team.members : [];
    if (members.length === 0) {
        el.innerHTML = '<small class="help-text">Tambahkan anggota tim di Sub-Tab I terlebih dahulu.</small>';
        return;
    }
    var html = '';
    for (var i = 0; i < members.length; i++) {
        var m = members[i];
        html += '<label class="check-option"><input type="checkbox"' + (m.ikutVoting !== false ? ' checked' : '') +
            ' onchange="toggleNgtVoter(' + i + ',this.checked)"><span>' + escapeHtml(m.nama || ('Anggota ' + (i + 1))) +
            (m.jabatan ? ' <small style="color:#64748b;">(' + escapeHtml(m.jabatan) + ')</small>' : '') + '</span></label>';
    }
    el.innerHTML = html;
}

function syncNgtFromAkar(silent) {
    var branches = state.tqm.akar.branches || [];
    if (branches.length === 0) {
        if (!silent) alert('Belum ada cabang analisis akar penyebab di Tahap 5.');
        return;
    }
    var existingByBranch = {};
    ((state.tqm.ngt && state.tqm.ngt.rows) || []).forEach(function (r) {
        if (r.branchId) existingByBranch[r.branchId] = r;
    });
    var voters = ((state.tqm.team && state.tqm.team.members) || []).filter(function (m) { return m.ikutVoting !== false; });
    var n = branches.length;

    state.tqm.ngt.rows = branches.map(function (br, idx) {
        var deep = getBranchDeepestWhy(br);
        var prev = existingByBranch[br.id];
        var scMap = (prev && prev.scores) ? Object.assign({}, prev.scores) : {};
        for (var v = 0; v < voters.length; v++) {
            if (scMap[voters[v].id] === undefined) scMap[voters[v].id] = Math.max(1, n - idx);
        }
        return {
            id: prev ? prev.id : nextUid('ngt'),
            branchId: br.id,
            kode: br.kode || ('A' + (idx + 1)),
            kategori: (state.tqm.akar.method === 'fishbone') ? (br.kategori || 'Method') : (br.faktor || br.kategori || '-'),
            penyebab: deep.text || '(Belum diisi)',
            scores: scMap
        };
    });

    renderNgtTableBuilder();
    if (!silent) triggerPreviewRefresh('tqm-ngt');
}

function updateNgtScoreCell(rowIdx, memberId, val) {
    var row = state.tqm.ngt.rows[rowIdx];
    if (!row) return;
    if (!row.scores) row.scores = {};
    row.scores[memberId] = Math.max(0, parseInt(val, 10) || 0);
    renderNgtTableBuilder();
    schedulePreviewUpdate('tqm-ngt');
}

function renderNgtTableBuilder() {
    var el = document.getElementById('tqmNgtTableContainer');
    if (!el) return;
    var rows = (state.tqm.ngt && Array.isArray(state.tqm.ngt.rows)) ? state.tqm.ngt.rows : [];
    if (rows.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Klik "Tarik Duri Terkecil ke NGT" untuk memulai voting tim.</div>';
        return;
    }

    var meta = computeNgtRanking(state.tqm.ngt, state.tqm.team);
    var voters = meta.voters;
    var ruleLabel = state.tqm.ngt.pickMode === 'custom'
        ? ('Kesepakatan Tim: ' + meta.pickCount + ' dari ' + rows.length + ' kandidat')
        : ('Aturan NGT 1/2 N: ' + meta.pickCount + ' dari ' + rows.length + ' kandidat teratas');

    var html = '<div style="font-size:0.68rem; font-weight:700; color:#92400e; margin-bottom:4px;">' + escapeHtml(ruleLabel) + ' (' + voters.length + ' Pemilih Aktif)</div>';
    html += '<div class="ngt-editor-scroll"><table class="ngt-editor-table"><thead><tr><th>Kode</th><th>Penyebab Diduga (Duri Terkecil)</th>';
    for (var v = 0; v < voters.length; v++) {
        var shortNm = String(voters[v].nama || ('P' + (v + 1))).split(' ')[0].slice(0, 10);
        html += '<th title="' + escapeHtml(voters[v].nama) + '">' + escapeHtml(shortNm) + '</th>';
    }
    html += '<th>Total</th><th>Rank</th><th>Hasil</th></tr></thead><tbody>';

    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var isWin = !!meta.selectedByIdx[i];
        html += '<tr class="' + (isWin ? 'is-ngt-win' : '') + '">' +
            '<td style="text-align:center; font-weight:700;">' + escapeHtml(r.kode) + '</td>' +
            '<td>' + escapeHtml(r.penyebab.slice(0, 65)) + (r.penyebab.length > 65 ? '..' : '') + '</td>';
        for (var v2 = 0; v2 < voters.length; v2++) {
            var mid = voters[v2].id;
            var scVal = (r.scores && r.scores[mid] !== undefined) ? r.scores[mid] : 0;
            html += '<td style="text-align:center;"><input type="number" min="0" max="20" value="' + scVal + '" oninput="updateNgtScoreCell(' + i + ',\'' + escapeHtml(mid) + '\',this.value)"></td>';
        }
        html += '<td style="text-align:center; font-weight:700;">' + meta.totalByIdx[i] + '</td>' +
            '<td style="text-align:center;">#' + meta.rankByIdx[i] + '</td>' +
            '<td style="text-align:center;"><span class="status-chip ' + (isWin ? 'is-final' : 'is-draft') + '">' + (isWin ? 'Terpilih' : 'Tidak') + '</span></td>' +
        '</tr>';
    }
    html += '</tbody></table></div>';
    el.innerHTML = html;
}

function applyNgtWinnersToVerifikasi() {
    var rows = (state.tqm.ngt && Array.isArray(state.tqm.ngt.rows)) ? state.tqm.ngt.rows : [];
    if (rows.length === 0) { alert('Daftar kandidat NGT masih kosong.'); return; }
    var meta = computeNgtRanking(state.tqm.ngt, state.tqm.team);
    var winners = rows.filter(function (_, idx) { return !!meta.selectedByIdx[idx]; });
    if (winners.length === 0) { alert('Tidak ada kandidat terpilih dari NGT.'); return; }

    if (!confirm('Terapkan ' + winners.length + ' penyebab terpilih hasil Voting NGT ke Tahap 6 Verifikasi Akar Dominan?')) return;

    var m = state.tqm.verifikasi.method || 'lapangan';
    var defPos = VERIF_KESIMPULAN_OPTS[m][0];
    var existingByBranch = {};
    (state.tqm.verifikasi.rows || []).forEach(function (vr) {
        if (vr.branchId) existingByBranch[vr.branchId] = vr;
    });

    var defWeight = Math.round((100 / winners.length) * 10) / 10;
    state.tqm.verifikasi.rows = winners.map(function (w) {
        var prev = existingByBranch[w.branchId];
        return {
            id: prev ? prev.id : nextUid('vf'),
            branchId: w.branchId,
            kode: w.kode,
            kategori: w.kategori,
            penyebabDiduga: w.penyebab,
            kesimpulan: prev ? prev.kesimpulan : defPos,
            faktaGap: prev ? prev.faktaGap : '',
            terbuktiDominan: prev ? !!prev.terbuktiDominan : true,
            proporsi: prev ? (parseFloat(prev.proporsi) || defWeight) : defWeight
        };
    });

    normalizeDominanProporsi();
    renderSolusiCoverageBox();
    triggerPreviewRefresh('tqm-b3c');
}

async function aiGenerateNgtVoting() {
    if (!state.tqm.ngt.rows || state.tqm.ngt.rows.length === 0) syncNgtFromAkar(true);
    var meta = computeNgtRanking(state.tqm.ngt, state.tqm.team);
    if (state.tqm.ngt.rows.length === 0) { alert('Belum ada kandidat akar penyebab di Tahap 5.'); return; }
    if (meta.voters.length === 0) { alert('Centang minimal 1 anggota tim sebagai pemilih voting NGT.'); return; }

    var data = await callAiWorker('tqm_ngt_ai', {
        rumusanMasalah: state.tqm.perumusan.rumusanMasalah,
        pickCount: meta.pickCount,
        voters: meta.voters.map(function (v) { return { nama: v.nama, jabatan: v.jabatan }; }),
        kandidat: state.tqm.ngt.rows.map(function (r) { return { kode: r.kode, kategori: r.kategori, penyebab: r.penyebab }; })
    }, null, 'AI membantu simulasi & rekap skor Voting NGT Tim...');

    if (!data) return;
    if (data.catatanKesepakatan) {
        state.tqm.ngt.catatan = data.catatanKesepakatan;
        setVal('tqmNgtCatatan', data.catatanKesepakatan);
    }
    if (Array.isArray(data.rows)) {
        var byCode = {};
        data.rows.forEach(function (x) { if (x && x.kode) byCode[String(x.kode).toUpperCase()] = x; });
        for (var i = 0; i < state.tqm.ngt.rows.length; i++) {
            var tgt = state.tqm.ngt.rows[i];
            var found = byCode[String(tgt.kode || '').toUpperCase()] || data.rows[i];
            if (found && Array.isArray(found.scores)) {
                if (!tgt.scores) tgt.scores = {};
                for (var v = 0; v < meta.voters.length; v++) {
                    var val = parseInt(found.scores[v], 10);
                    if (!isNaN(val)) tgt.scores[meta.voters[v].id] = Math.max(1, val);
                }
            }
        }
    }
    renderNgtTableBuilder();
    triggerPreviewRefresh('tqm-ngt');
}

// ==========================================================================
// 6. DIAGRAM PROTOTYPE IMPROVEMENT (SETELAH BAB VIII + AI)
// ==========================================================================

function togglePrototypeBody() {
    var el = document.getElementById('wrapPrototypeBody');
    if (el) el.style.display = (state.tqm.prototype && state.tqm.prototype.show) ? 'block' : 'none';
}

function onPrototypeLinesChange(field, val) {
    if (!state.tqm.prototype) return;
    state.tqm.prototype[field] = String(val || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    schedulePreviewUpdate('impl-prototype');
}

function addPrototypeStep() {
    if (!state.tqm.prototype) state.tqm.prototype = { show: true, judul: '', inputKondisi: [], langkahInovasi: [], outputMutu: [], outcomeDampak: [], narasi: '' };
    if (!Array.isArray(state.tqm.prototype.langkahInovasi)) state.tqm.prototype.langkahInovasi = [];
    var idx = state.tqm.prototype.langkahInovasi.length;
    state.tqm.prototype.langkahInovasi.push({ judul: (idx + 1) + '. Langkah Inovasi Baru', uraian: '' });
    renderPrototypeStepsBuilder();
    triggerPreviewRefresh('impl-prototype');
}

function removePrototypeStep(idx) {
    state.tqm.prototype.langkahInovasi.splice(idx, 1);
    renderPrototypeStepsBuilder();
    triggerPreviewRefresh('impl-prototype');
}

function renderPrototypeStepsBuilder() {
    togglePrototypeBody();
    var el = document.getElementById('protoLangkahContainer');
    if (!el) return;
    var steps = (state.tqm.prototype && Array.isArray(state.tqm.prototype.langkahInovasi)) ? state.tqm.prototype.langkahInovasi : [];
    if (steps.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada langkah inovasi. Klik "+ Langkah" atau tombol AI.</div>';
        return;
    }
    var html = '';
    for (var i = 0; i < steps.length; i++) {
        var st = steps[i];
        html += '<div class="proto-step-card">' +
            '<div class="builder-item-header" style="margin-bottom:4px;"><span>Proses #' + (i + 1) + '</span>' +
            '<button type="button" class="btn btn-xs btn-danger" onclick="removePrototypeStep(' + i + ')"><i class="fa-solid fa-trash"></i></button></div>' +
            '<div class="form-group" style="margin-bottom:4px;"><input type="text" value="' + escapeHtml(st.judul) + '" placeholder="Judul langkah inovasi..." oninput="state.tqm.prototype.langkahInovasi[' + i + '].judul=this.value; schedulePreviewUpdate(\'impl-prototype\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><textarea rows="2" placeholder="Uraian cara kerja inovasi..." oninput="state.tqm.prototype.langkahInovasi[' + i + '].uraian=this.value; schedulePreviewUpdate(\'impl-prototype\')">' + escapeHtml(st.uraian) + '</textarea></div>' +
        '</div>';
    }
    el.innerHTML = html;
}

async function aiGeneratePrototypeDiagram() {
    var narasi = (document.getElementById('aiInputPrototypeNarasi').value || '').trim();
    var data = await callAiWorker('tqm_prototype_ai', {
        instansi: document.getElementById('cfgPuskesmas').value,
        masalahUtama: state.tqm.perumusan.rumusanMasalah,
        tema: state.tqm.perumusan.temaPerbaikan,
        judulPerbaikan: state.tqm.perumusan.judulPerbaikan,
        rencana5w2h: state.tqm.plan5w2h,
        evaluasi: state.tqm.evaluasi,
        standarBaru: state.tqm.standarBaru.rows,
        instruksiUser: narasi
    }, null, 'AI merancang Diagram Prototype Improvement (Alur Inovasi & Dampak)...');

    if (!data) return;
    var pr = state.tqm.prototype;
    pr.show = true;
    if (data.judulDiagram) pr.judul = data.judulDiagram;
    if (Array.isArray(data.inputKondisi)) pr.inputKondisi = data.inputKondisi;
    if (Array.isArray(data.langkahInovasi)) pr.langkahInovasi = data.langkahInovasi;
    if (Array.isArray(data.outputMutu)) pr.outputMutu = data.outputMutu;
    if (Array.isArray(data.outcomeDampak)) pr.outcomeDampak = data.outcomeDampak;
    if (data.narasiAlur) pr.narasi = data.narasiAlur;

    setChk('tqmShowPrototype', true);
    setVal('protoJudul', pr.judul);
    setVal('protoInputKondisi', (pr.inputKondisi || []).join('\n'));
    setVal('protoOutputMutu', (pr.outputMutu || []).join('\n'));
    setVal('protoOutcomeDampak', (pr.outcomeDampak || []).join('\n'));
    setVal('protoNarasiAlur', pr.narasi);
    renderPrototypeStepsBuilder();
    triggerPreviewRefresh('impl-prototype');
}

// ==========================================================================
// 7. LAMPIRAN JADWAL, REALISASI & KESIMPULAN PERTEMUAN TIM (KHUSUS TIM + AI)
// ==========================================================================

function toggleTeamMeetingsBody() {
    var el = document.getElementById('wrapTeamMeetingsBody');
    if (el) el.style.display = (isTeamExecutionMode() && state.tqm.teamMeetings && state.tqm.teamMeetings.show) ? 'block' : 'none';
}

function addTeamMeetingRow() {
    if (!state.tqm.teamMeetings) state.tqm.teamMeetings = { show: true, catatan: '', rows: [] };
    var idx = state.tqm.teamMeetings.rows.length;
    var yr = getPlanningYear();
    var mCount = ((state.tqm.team && state.tqm.team.members) || []).length;
    state.tqm.teamMeetings.rows.push({
        id: nextUid('mtg'),
        pertemuanKe: 'Pertemuan ' + (idx + 1),
        tahapan: 'Bab ' + getRoman(Math.min(7, idx)),
        jadwalRencana: 'Minggu ke-2 ' + yr,
        realisasiTanggal: 'Minggu ke-2 ' + yr,
        tempat: 'Ruang Rapat Mutu',
        pesertaHadir: mCount + ' / ' + mCount + ' Anggota',
        agenda: '',
        kesimpulanHasil: ''
    });
    renderTeamMeetingsBuilder();
    triggerPreviewRefresh('tqm-lamp-meetings');
}

function removeTeamMeetingRow(idx) {
    state.tqm.teamMeetings.rows.splice(idx, 1);
    renderTeamMeetingsBuilder();
    triggerPreviewRefresh('tqm-lamp-meetings');
}

function moveTeamMeetingRow(idx, delta) {
    var arr = state.tqm.teamMeetings.rows;
    var t = idx + delta;
    if (t < 0 || t >= arr.length) return;
    var tmp = arr[idx]; arr[idx] = arr[t]; arr[t] = tmp;
    renderTeamMeetingsBuilder();
    triggerPreviewRefresh('tqm-lamp-meetings');
}

function renderTeamMeetingsBuilder() {
    toggleTeamMeetingsBody();
    var el = document.getElementById('tqmTeamMeetingsContainer');
    if (!el) return;
    var rows = (state.tqm.teamMeetings && Array.isArray(state.tqm.teamMeetings.rows)) ? state.tqm.teamMeetings.rows : [];
    if (rows.length === 0) {
        el.innerHTML = '<div class="help-text" style="font-style:italic;">Belum ada catatan pertemuan tim. Klik "+ Rapat" atau gunakan tombol AI di atas.</div>';
        return;
    }

    var html = '';
    for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        html += '<div class="builder-item-white" style="padding:6px 7px; margin-bottom:6px;">' +
            '<div class="builder-item-header"><span>' + escapeHtml(r.pertemuanKe || ('Pertemuan ' + (i + 1))) + '</span><div class="builder-actions">';
        if (i > 0) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveTeamMeetingRow(' + i + ',-1)"><i class="fa-solid fa-arrow-up"></i></button>';
        if (i < rows.length - 1) html += '<button type="button" class="btn btn-xs btn-ghost" onclick="moveTeamMeetingRow(' + i + ',1)"><i class="fa-solid fa-arrow-down"></i></button>';
        html += '<button type="button" class="btn btn-xs btn-danger" onclick="removeTeamMeetingRow(' + i + ')"><i class="fa-solid fa-trash"></i></button></div></div>';

        html += '<div class="form-row" style="margin-bottom:4px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Pertemuan Ke-</label><input type="text" value="' + escapeHtml(r.pertemuanKe) + '" oninput="state.tqm.teamMeetings.rows[' + i + '].pertemuanKe=this.value; schedulePreviewUpdate(\'tqm-lamp-meetings\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Tahapan / Bab Terkait</label><input type="text" value="' + escapeHtml(r.tahapan) + '" oninput="state.tqm.teamMeetings.rows[' + i + '].tahapan=this.value; schedulePreviewUpdate(\'tqm-lamp-meetings\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:4px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Jadwal Rencana</label><input type="text" value="' + escapeHtml(r.jadwalRencana) + '" oninput="state.tqm.teamMeetings.rows[' + i + '].jadwalRencana=this.value; schedulePreviewUpdate(\'tqm-lamp-meetings\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Realisasi Tanggal</label><input type="text" value="' + escapeHtml(r.realisasiTanggal) + '" oninput="state.tqm.teamMeetings.rows[' + i + '].realisasiTanggal=this.value; schedulePreviewUpdate(\'tqm-lamp-meetings\')"></div>' +
        '</div>';
        html += '<div class="form-row" style="margin-bottom:4px;">' +
            '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Tempat</label><input type="text" value="' + escapeHtml(r.tempat) + '" oninput="state.tqm.teamMeetings.rows[' + i + '].tempat=this.value; schedulePreviewUpdate(\'tqm-lamp-meetings\')"></div>' +
            '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Kehadiran Peserta</label><input type="text" value="' + escapeHtml(r.pesertaHadir) + '" oninput="state.tqm.teamMeetings.rows[' + i + '].pesertaHadir=this.value; schedulePreviewUpdate(\'tqm-lamp-meetings\')"></div>' +
        '</div>';
        html += '<div class="form-group" style="margin-bottom:4px;"><label style="font-size:0.65rem;">Agenda Pembahasan</label><input type="text" value="' + escapeHtml(r.agenda) + '" oninput="state.tqm.teamMeetings.rows[' + i + '].agenda=this.value; schedulePreviewUpdate(\'tqm-lamp-meetings\')"></div>';
        html += '<div class="form-group" style="margin-bottom:0;"><label style="font-size:0.65rem;">Kesimpulan &amp; Keputusan Hasil Pertemuan</label><textarea rows="2" oninput="state.tqm.teamMeetings.rows[' + i + '].kesimpulanHasil=this.value; schedulePreviewUpdate(\'tqm-lamp-meetings\')">' + escapeHtml(r.kesimpulanHasil) + '</textarea></div>';
        html += '</div>';
    }
    el.innerHTML = html;
}

async function aiGenerateTeamMeetings() {
    var narasi = (document.getElementById('aiInputRapatTimNarasi').value || '').trim();
    var data = await callAiWorker('tqm_rapat_tim_ai', {
        tahun: getPlanningYear(),
        namaTim: (state.tqm.team && state.tqm.team.namaTim) || 'Tim Perbaikan Mutu',
        anggotaTim: (state.tqm.team && state.tqm.team.members) || [],
        tema: state.tqm.perumusan.temaPerbaikan,
        timeline: state.tqm.timeline,
        evaluasiKesimpulan: state.tqm.evaluasi.kesimpulan,
        standarBaruCount: (state.tqm.standarBaru.rows || []).length,
        catatanUser: narasi
    }, null, 'AI menyusun jadwal, realisasi & kesimpulan pertemuan tim...');

    if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
    if (data.catatanUmum) {
        state.tqm.teamMeetings.catatan = data.catatanUmum;
        setVal('tqmMeetingsCatatan', data.catatanUmum);
    }
    state.tqm.teamMeetings.rows = data.items.map(function (it, idx) {
        return {
            id: nextUid('mtg'),
            pertemuanKe: it.pertemuanKe || ('Pertemuan ' + (idx + 1)),
            tahapan: it.tahapan || '',
            jadwalRencana: it.jadwalRencana || '',
            realisasiTanggal: it.realisasiTanggal || '',
            tempat: it.tempat || 'Ruang Rapat Mutu',
            pesertaHadir: it.pesertaHadir || '',
            agenda: it.agenda || '',
            kesimpulanHasil: it.kesimpulanHasil || ''
        };
    });
    state.tqm.teamMeetings.show = true;
    setChk('tqmShowTeamMeetings', true);
    renderTeamMeetingsBuilder();
    triggerPreviewRefresh('tqm-lamp-meetings');
}

// ==========================================================================
// 8. LOADER MASTER FORM v3.1 (DIPANGGIL DARI loadAllFormsFromState)
// ==========================================================================

function loadExtrasFormsFromState() {
    var tqm = state.tqm;
    if (!tqm) return;

    syncPimpinanJabatanUi();

    // Mode Pelaksana & Tim
    setVal('tqmExecutionMode', tqm.executionMode === 'tim' ? 'tim' : 'individu');
    setVal('tqmTeamName', (tqm.team && tqm.team.namaTim) || '');

    // PQCDSME
    ensurePqcdsmeItems();
    setChk('tqmShowPqcdsme', tqm.pqcdsme.show !== false);
    setVal('tqmPqcdsmeRingkasan', tqm.pqcdsme.ringkasan || '');

    // Time Line Rencana & Realisasi
    ensureTimelineRows();
    setChk('tqmShowTimelinePlan', tqm.timeline.showPlan !== false);
    setChk('tqmShowTimelineReal', tqm.timeline.showRealisasi !== false);
    setVal('tqmTimelinePeriods', (tqm.timeline.periodLabels || []).join(', '));
    setVal('tqmOrientTimeline', normalizeOrientation((tqm.orientasi && tqm.orientasi.timeline) || 'landscape'));
    setVal('tqmTimelineRealRingkasan', tqm.timeline.ringkasanRealisasi || '');

    // NGT Voting (Tim)
    var ngt = tqm.ngt || { enabled: false, pickMode: 'half_n', customCount: 3, rows: [], catatan: '' };
    setChk('tqmUseNgt', !!ngt.enabled);
    setVal('tqmNgtPickMode', ngt.pickMode === 'custom' ? 'custom' : 'half_n');
    setVal('tqmNgtCustomCount', ngt.customCount || 3);
    var wCust = document.getElementById('wrapNgtCustomCount');
    if (wCust) wCust.style.display = ngt.pickMode === 'custom' ? 'block' : 'none';
    setVal('tqmOrientNgt', normalizeOrientation((tqm.orientasi && tqm.orientasi.ngt) || 'landscape'));
    setVal('tqmNgtCatatan', ngt.catatan || '');

    // Diagram Prototype Improvement
    var pr = tqm.prototype || { show: true, judul: '', inputKondisi: [], langkahInovasi: [], outputMutu: [], outcomeDampak: [], narasi: '' };
    setChk('tqmShowPrototype', pr.show !== false);
    setVal('protoJudul', pr.judul || '');
    setVal('tqmOrientPrototype', normalizeOrientation((tqm.orientasi && tqm.orientasi.prototype) || 'landscape'));
    setVal('protoInputKondisi', (pr.inputKondisi || []).join('\n'));
    setVal('protoOutputMutu', (pr.outputMutu || []).join('\n'));
    setVal('protoOutcomeDampak', (pr.outcomeDampak || []).join('\n'));
    setVal('protoNarasiAlur', pr.narasi || '');

    // Pertemuan Tim
    var tm = tqm.teamMeetings || { show: true, catatan: '', rows: [] };
    setChk('tqmShowTeamMeetings', tm.show !== false);
    setVal('tqmOrientMeetings', normalizeOrientation((tqm.orientasi && tqm.orientasi.meetings) || 'landscape'));
    setVal('tqmMeetingsCatatan', tm.catatan || '');

    updateTeamVisibilityUI();
    renderTeamMembersBuilder();
    renderPqcdsmeBuilder();
    renderTimelinePlanBuilder();
    renderTimelineRealisasiBuilder();
    renderNgtVotersBuilder();
    renderNgtTableBuilder();
    renderPrototypeStepsBuilder();
    renderTeamMeetingsBuilder();
}

// ==========================================================================
// 9. GENERATOR VISUAL CETAK UNTUK js-renderer.js
//    (Time Line Berwarna, PQCDSME, NGT, Diagram Prototype SVG, Pertemuan Tim)
// ==========================================================================

function wrapExtraSvgLines(str, maxChars, maxLines) {
    var words = String(str || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return ['-'];
    var lines = [];
    var cur = '';
    for (var i = 0; i < words.length; i++) {
        var test = cur ? (cur + ' ' + words[i]) : words[i];
        if (test.length <= maxChars) {
            cur = test;
        } else {
            if (cur) lines.push(cur);
            cur = words[i].length > maxChars ? words[i].slice(0, maxChars - 1) : words[i];
            if (lines.length >= maxLines - 1) break;
        }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 3) {
        lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(4, maxChars - 2)) + '..';
    }
    return lines;
}

// A. TABEL BERWARNA TIME LINE RENCANA & REALISASI (BAB I - VIII)
function buildTimelineDocBlocks(tlObj, mode, orient, tableTitle, anchorId) {
    ensureTimelineRows();
    var periods = tlObj.periodLabels || [];
    var rows = tlObj.rows || [];
    var isReal = (mode === 'realisasi');

    var cols = ['No', 'Bab', 'Tahapan Penyelesaian Perbaikan', 'PJ'].concat(periods).concat(isReal ? ['Status', 'Catatan Realisasi'] : ['Catatan Rencana']);
    var tRows = rows.map(function (r, idx) {
        var lastPlanIdx = -1;
        for (var lp = 0; lp < periods.length; lp++) {
            if (r.planSlots && r.planSlots[lp]) lastPlanIdx = lp;
        }
        var cells = [
            { text: String(idx + 1), className: 'center-cell' },
            { text: r.bab || '-', className: 'center-cell', style: 'font-weight:bold; white-space:nowrap;' },
            { text: r.tahapan || '-' },
            { text: r.pj || '-' }
        ];
        for (var p = 0; p < periods.length; p++) {
            var isP = !!(r.planSlots && r.planSlots[p]);
            var isA = !!(r.actualSlots && r.actualSlots[p]);
            if (!isReal) {
                cells.push({
                    rawHtml: isP ? '<span class="tl-bar-plan">R</span>' : '',
                    className: 'tl-cell'
                });
            } else {
                var inner = '';
                if (isP || isA) {
                    var isDelay = isA && !isP && (lastPlanIdx >= 0 && p > lastPlanIdx);
                    inner = '<div class="tl-dual-stack">' +
                        (isP ? '<span class="tl-bar-plan">R</span>' : '') +
                        (isA ? ('<span class="' + (isDelay ? 'tl-bar-delay' : 'tl-bar-actual') + '">A</span>') : '') +
                    '</div>';
                }
                cells.push({ rawHtml: inner, className: 'tl-cell' });
            }
        }
        if (isReal) {
            cells.push({ text: r.status || '-', className: 'center-cell', style: 'font-weight:bold;' });
            cells.push({ text: r.catatanRealisasi || '-' });
        } else {
            cells.push({ text: r.catatan || '-' });
        }
        return { cells: cells };
    });

    var legendHtml = '<div class="tl-legend-row">' +
        '<span class="tl-legend-item"><span class="tl-swatch is-plan"></span> R = Jadwal Rencana</span>' +
        (isReal
            ? ('<span class="tl-legend-item"><span class="tl-swatch is-actual"></span> A = Realisasi Tepat / Lebih Cepat</span>' +
               '<span class="tl-legend-item"><span class="tl-swatch is-delay"></span> A = Realisasi Bergeser / Perpanjangan</span>')
            : '') +
    '</div>';

    return [
        {
            anchorId: anchorId || '',
            isTable: true,
            orientation: orient,
            tableClass: 'doc-timeline-table',
            tableTitle: tableTitle,
            cols: cols,
            rows: tRows
        },
        {
            orientation: orient,
            keepWithNext: false,
            html: legendHtml
        }
    ];
}

// B. DIAGRAM PROTOTYPE IMPROVEMENT SVG (4 KOLOM ALUR INOVASI -> KINERJA -> DAMPAK)
function buildPrototypeImprovementSvgHtml(proto) {
    proto = proto || {};
    var inputs = (proto.inputKondisi || []).slice(0, 4);
    var steps = (proto.langkahInovasi || []).slice(0, 4);
    var outputs = (proto.outputMutu || []).slice(0, 4);
    var outcomes = (proto.outcomeDampak || []).slice(0, 4);
    if (inputs.length === 0) inputs = ['Kondisi awal / kesenjangan masalah prioritas'];
    if (steps.length === 0) steps = [{ judul: 'Langkah Inovasi Utama', uraian: 'Implementasi solusi perbaikan 5W+2H' }];
    if (outputs.length === 0) outputs = ['Peningkatan capaian kinerja & mutu sesuai Initial Goal'];
    if (outcomes.length === 0) outcomes = ['Dampak positif berkelanjutan & Standar Baru (SDCA)'];

    var W = 980, H = 370;
    var svg = '<svg class="tqm-chart-svg" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#ffffff"/>';

    // Banner Judul
    svg += '<rect x="10" y="8" width="960" height="30" rx="4" fill="#0f172a"/>';
    svg += '<text x="490" y="27" text-anchor="middle" font-size="11.2" font-weight="bold" fill="#ffffff">' +
        escapeHtml((proto.judul || 'DIAGRAM PROTOTYPE IMPROVEMENT — ALUR INOVASI & DAMPAK').toUpperCase().slice(0, 96)) + '</text>';

    var cols = [
        { x: 12,  w: 205, title: '1. INPUT (KONDISI AWAL)',    hdrBg: '#475569', boxBg: '#f8fafc', brd: '#64748b' },
        { x: 245, w: 265, title: '2. PROSES INOVASI (PROTOTYPE)', hdrBg: '#1d4ed8', boxBg: '#eff6ff', brd: '#2563eb' },
        { x: 538, w: 205, title: '3. OUTPUT (MUTU & KINERJA)', hdrBg: '#0f766e', boxBg: '#f0fdfa', brd: '#0d9488' },
        { x: 771, w: 197, title: '4. OUTCOME (DAMPAK & SDCA)', hdrBg: '#065f46', boxBg: '#ecfdf5', brd: '#059669' }
    ];

    var topY = 50, bodyH = 282;

    // Panah Penghubung Antar 4 Kolom
    var arrowXs = [219, 512, 745];
    for (var a = 0; a < arrowXs.length; a++) {
        var ax = arrowXs[a], ay = topY + bodyH / 2 + 6;
        svg += '<line x1="' + ax + '" y1="' + ay + '" x2="' + (ax + 18) + '" y2="' + ay + '" stroke="#0f172a" stroke-width="2.4"/>';
        svg += '<polygon points="' + (ax + 16) + ',' + (ay - 6) + ' ' + (ax + 25) + ',' + ay + ' ' + (ax + 16) + ',' + (ay + 6) + '" fill="#0f172a"/>';
    }

    function drawColumnFrame(c) {
        svg += '<rect x="' + c.x + '" y="' + topY + '" width="' + c.w + '" height="' + bodyH + '" rx="5" fill="' + c.boxBg + '" stroke="' + c.brd + '" stroke-width="1.4"/>';
        svg += '<rect x="' + c.x + '" y="' + topY + '" width="' + c.w + '" height="26" rx="4" fill="' + c.hdrBg + '"/>';
        svg += '<text x="' + (c.x + c.w / 2) + '" y="' + (topY + 17) + '" text-anchor="middle" font-size="9.4" font-weight="bold" fill="#ffffff">' + escapeHtml(c.title) + '</text>';
    }

    function drawBulletBoxes(col, items, maxChars) {
        var padTop = topY + 34;
        var availH = bodyH - 42;
        var gap = 7;
        var cardH = Math.min(72, Math.floor((availH - gap * (items.length - 1)) / items.length));
        for (var i = 0; i < items.length; i++) {
            var cy = padTop + i * (cardH + gap);
            svg += '<rect x="' + (col.x + 7) + '" y="' + cy + '" width="' + (col.w - 14) + '" height="' + cardH + '" rx="4" fill="#ffffff" stroke="' + col.brd + '" stroke-width="0.9"/>';
            var lines = wrapExtraSvgLines(items[i], maxChars, cardH >= 58 ? 4 : 3);
            var startTextY = cy + Math.max(13, Math.floor((cardH - lines.length * 11.5) / 2) + 9);
            for (var l = 0; l < lines.length; l++) {
                svg += '<text x="' + (col.x + 13) + '" y="' + (startTextY + l * 11.5) + '" font-size="8.4" fill="#0f172a">' + escapeHtml(lines[l]) + '</text>';
            }
        }
    }

    for (var c = 0; c < cols.length; c++) drawColumnFrame(cols[c]);

    drawBulletBoxes(cols[0], inputs, 27);
    drawBulletBoxes(cols[2], outputs, 27);
    drawBulletBoxes(cols[3], outcomes, 26);

    // Kolom 2 (Proses Inovasi): Kartu langkah bertingkat dengan panah vertikal
    var pCol = cols[1];
    var pTop = topY + 34;
    var pAvail = bodyH - 42;
    var pGap = 9;
    var pCardH = Math.min(60, Math.floor((pAvail - pGap * (steps.length - 1)) / steps.length));
    for (var s = 0; s < steps.length; s++) {
        var sy = pTop + s * (pCardH + pGap);
        svg += '<rect x="' + (pCol.x + 8) + '" y="' + sy + '" width="' + (pCol.w - 16) + '" height="' + pCardH + '" rx="4" fill="#ffffff" stroke="#2563eb" stroke-width="1.2"/>';
        var titleLine = wrapExtraSvgLines(steps[s].judul || ('Langkah ' + (s + 1)), 35, 1)[0];
        svg += '<text x="' + (pCol.x + 14) + '" y="' + (sy + 14) + '" font-size="8.8" font-weight="bold" fill="#1e3a8a">' + escapeHtml(titleLine) + '</text>';
        var descLines = wrapExtraSvgLines(steps[s].uraian || '', 38, pCardH >= 52 ? 3 : 2);
        for (var dl = 0; dl < descLines.length; dl++) {
            svg += '<text x="' + (pCol.x + 14) + '" y="' + (sy + 26 + dl * 10.5) + '" font-size="8" fill="#1e293b">' + escapeHtml(descLines[dl]) + '</text>';
        }
        if (s < steps.length - 1) {
            var midX = pCol.x + pCol.w / 2;
            var arrY1 = sy + pCardH + 1;
            var arrY2 = sy + pCardH + pGap - 1;
            svg += '<line x1="' + midX + '" y1="' + arrY1 + '" x2="' + midX + '" y2="' + arrY2 + '" stroke="#2563eb" stroke-width="1.5"/>';
            svg += '<polygon points="' + (midX - 4) + ',' + (arrY2 - 3) + ' ' + midX + ',' + arrY2 + ' ' + (midX + 4) + ',' + (arrY2 - 3) + '" fill="#2563eb"/>';
        }
    }

    // Garis Umpan Balik SDCA di bagian bawah (Outcome -> Proses Inovasi)
    svg += '<path d="M 869 332 L 869 354 L 377 354 L 377 336" fill="none" stroke="#0f766e" stroke-width="1.6" stroke-dasharray="5,3"/>';
    svg += '<polygon points="373,339 377,332 381,339" fill="#0f766e"/>';
    svg += '<rect x="520" y="344" width="225" height="17" rx="3" fill="#f0fdfa" stroke="#0f766e" stroke-width="0.8"/>';
    svg += '<text x="632" y="355.5" text-anchor="middle" font-size="8.2" font-weight="bold" fill="#115e59">SIKLUS SDCA: STANDARDISASI &amp; REVISI SOP</text>';

    svg += '</svg>';
    return '<div class="tqm-chart-wrap">' + svg +
        ((proto.narasi || '').trim() ? ('<div class="tqm-chart-note"><strong>Penjelasan Alur Prototype Improvement:</strong> ' + escapeHtml(proto.narasi) + '</div>') : '') +
    '</div>';
}
