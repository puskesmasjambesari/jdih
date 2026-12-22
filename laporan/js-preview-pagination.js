// ==========================================================================
// Laporan Kegiatan Akreditasi Puskesmas Builder Pro v3.0 by Anwar Hidayat
// Modul 4/5: Mesin Paginasi Multi-Orientasi Ringkas (Cover -> Tabel Utama
//            Live Smart Tool -> Opsi RTL/TL -> Opsi Monitoring TL -> TTD
//            -> Opsi Foto), Sistem Zoom Anti-Terpotong & Auto-Highlight
// ==========================================================================

var effectiveZoomScale = 1;
var lastHighlightTimer = null;

// ==========================================================================
// MESIN PAGINASI MULTI-ORIENTASI (KEEP-WITH-TABLE & ANCHOR TRACKING)
// ==========================================================================

function createDocPageShell(options) {
    options = options || {};
    var isLand = (options.orientation === 'landscape');
    var page = document.createElement('div');
    page.className = 'doc-page' +
        (options.isCover ? ' cover-page' : '') +
        (isLand ? ' is-landscape' : '');
    page.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
    if (options.pageAnchor) page.setAttribute('data-anchor', options.pageAnchor);

    var innerHtml = '<div class="page-body"></div>';
    if (options.footerHtml) {
        innerHtml += '<div class="page-bottom-meta"><div class="page-running-footer book-footer">' + options.footerHtml + '</div></div>';
    }
    page.innerHTML = innerHtml;
    return page;
}

function getAvailableBodyHeight(pageEl) {
    var comp = window.getComputedStyle(pageEl);
    var padT = parseFloat(comp.paddingTop) || 0;
    var padB = parseFloat(comp.paddingBottom) || 0;
    var bottomMeta = pageEl.querySelector('.page-bottom-meta');
    var bottomH = bottomMeta ? Math.ceil(bottomMeta.getBoundingClientRect().height) : 0;
    return Math.floor(pageEl.clientHeight - padT - padB - bottomH) - 4;
}

function getCurrentBodyHeight(bodyEl) {
    return Math.ceil(bodyEl.getBoundingClientRect().height);
}

function createTableElementSkeleton(cols, tableClass) {
    var tbl = document.createElement('table');
    tbl.className = 'doc-content-table' + (tableClass ? (' ' + tableClass) : '');
    var thead = '<thead><tr>';
    for (var c = 0; c < cols.length; c++) {
        thead += '<th>' + escapeHtml(cols[c]) + '</th>';
    }
    thead += '</tr></thead><tbody></tbody>';
    tbl.innerHTML = thead;
    return tbl;
}

function createTableRowElement(rowSpec, colCount) {
    var tr = document.createElement('tr');
    var cells = Array.isArray(rowSpec) ? rowSpec : (rowSpec.cells || []);
    if (!Array.isArray(rowSpec)) {
        if (rowSpec.rowClass) tr.className = rowSpec.rowClass;
        if (rowSpec.rowAnchor) tr.setAttribute('data-anchor', rowSpec.rowAnchor);
    }

    var html = '';
    if (Array.isArray(rowSpec)) {
        for (var c = 0; c < colCount; c++) {
            var val = (cells[c] !== undefined) ? cells[c] : '';
            var align = (c === 0) ? ' style="text-align:center;"' : '';
            html += '<td' + align + '>' + escapeHtmlWithBr(val) + '</td>';
        }
    } else {
        for (var i = 0; i < cells.length; i++) {
            var cell = cells[i];
            if (typeof cell === 'object' && cell !== null) {
                var attrs = '';
                if (cell.className) attrs += ' class="' + cell.className + '"';
                if (cell.colSpan && cell.colSpan > 1) attrs += ' colspan="' + cell.colSpan + '"';
                if (cell.style) attrs += ' style="' + cell.style + '"';
                var content = (cell.html !== undefined) ? cell.html : escapeHtmlWithBr(cell.text !== undefined ? cell.text : '');
                html += '<td' + attrs + '>' + content + '</td>';
            } else {
                html += '<td>' + escapeHtmlWithBr(cell !== undefined ? cell : '') + '</td>';
            }
        }
    }
    tr.innerHTML = html;
    return tr;
}

function setPageOrientationState(pageEl, orient) {
    var isLand = (orient === 'landscape');
    pageEl.classList.toggle('is-landscape', isLand);
    pageEl.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
}

function markFirstOnPageClass(node) {
    if (node && node.classList && node.classList.contains('doc-sec-header')) {
        node.classList.add('is-first-on-page');
    }
}

function paginateFlowBlocks(container, blocks, pageFactory) {
    var pages = [];
    var currentPage = null;
    var currentBody = null;
    var maxH = 0;
    var currentOrient = (blocks.length > 0 && blocks[0].orientation === 'landscape') ? 'landscape' : 'portrait';

    function openNewPage(orient) {
        currentOrient = (orient === 'landscape') ? 'landscape' : 'portrait';
        currentPage = pageFactory(pages.length, currentOrient);
        setPageOrientationState(currentPage, currentOrient);
        container.appendChild(currentPage);
        currentBody = currentPage.querySelector('.page-body');
        maxH = getAvailableBodyHeight(currentPage);
        pages.push(currentPage);
    }

    openNewPage(currentOrient);

    for (var i = 0; i < blocks.length; i++) {
        var blk = blocks[i];
        var blkOrient = (blk.orientation === 'landscape' || blk.orientation === 'portrait') ? blk.orientation : currentOrient;
        var orientChanged = (blkOrient !== currentOrient);

        if (blk.pageBreakBefore || orientChanged) {
            if (currentBody.children.length > 0) {
                openNewPage(blkOrient);
            } else {
                currentOrient = blkOrient;
                setPageOrientationState(currentPage, currentOrient);
                maxH = getAvailableBodyHeight(currentPage);
            }
        }

        if (blk.isTable) {
            var cols = blk.cols || [];
            var rows = blk.rows || [];
            if (cols.length === 0) continue;

            var capNode = null;
            if (blk.tableTitle) {
                capNode = document.createElement('div');
                capNode.className = 'doc-table-caption';
                capNode.textContent = blk.tableTitle;
                currentBody.appendChild(capNode);
            }

            var tblEl = createTableElementSkeleton(cols, blk.tableClass);
            var tbodyEl = tblEl.querySelector('tbody');
            currentBody.appendChild(tblEl);

            if (blk.anchorId) {
                (capNode || tblEl).setAttribute('data-anchor', blk.anchorId);
            }

            if (rows.length === 0) {
                if (getCurrentBodyHeight(currentBody) > maxH && currentBody.children.length > (capNode ? 2 : 1)) {
                    if (capNode) currentBody.removeChild(capNode);
                    currentBody.removeChild(tblEl);
                    openNewPage(currentOrient);
                    if (capNode) currentBody.appendChild(capNode);
                    currentBody.appendChild(tblEl);
                }
                continue;
            }

            for (var r = 0; r < rows.length; r++) {
                var tr = createTableRowElement(rows[r], cols.length);
                tbodyEl.appendChild(tr);

                if (getCurrentBodyHeight(currentBody) > maxH) {
                    if (tbodyEl.children.length === 1) {
                        var prevCount = currentBody.children.length - (capNode ? 2 : 1);
                        if (prevCount > 0) {
                            if (capNode) currentBody.removeChild(capNode);
                            currentBody.removeChild(tblEl);
                            openNewPage(currentOrient);
                            if (capNode) currentBody.appendChild(capNode);
                            currentBody.appendChild(tblEl);
                        }
                    } else {
                        tbodyEl.removeChild(tr);
                        openNewPage(currentOrient);
                        tblEl = createTableElementSkeleton(cols, blk.tableClass);
                        tbodyEl = tblEl.querySelector('tbody');
                        tbodyEl.appendChild(tr);
                        currentBody.appendChild(tblEl);
                    }
                }
            }
            continue;
        }

        // Kumpulkan blok keepWithNext non-tabel
        var groupEnd = i;
        while (
            blocks[groupEnd].keepWithNext &&
            groupEnd + 1 < blocks.length &&
            !blocks[groupEnd + 1].pageBreakBefore &&
            !blocks[groupEnd + 1].isTable &&
            ((blocks[groupEnd + 1].orientation || currentOrient) === currentOrient)
        ) {
            groupEnd++;
            if (groupEnd - i >= 3) break;
        }

        var nextIdx = groupEnd + 1;
        var leadsIntoTable = (
            blocks[groupEnd].keepWithNext &&
            nextIdx < blocks.length &&
            blocks[nextIdx].isTable &&
            !blocks[nextIdx].pageBreakBefore &&
            ((blocks[nextIdx].orientation || currentOrient) === currentOrient)
        );

        var priorCount = currentBody.children.length;
        var insertedNodes = [];
        for (var g = i; g <= groupEnd; g++) {
            var wrap = document.createElement('div');
            wrap.innerHTML = blocks[g].html;
            var node = wrap.firstElementChild || wrap;
            if (blocks[g].anchorId) node.setAttribute('data-anchor', blocks[g].anchorId);
            if (priorCount === 0 && g === i) markFirstOnPageClass(node);
            currentBody.appendChild(node);
            insertedNodes.push(node);
        }

        var probeNodes = [];
        if (leadsIntoTable) {
            var nextTbl = blocks[nextIdx];
            if (nextTbl.cols && nextTbl.cols.length > 0) {
                if (nextTbl.tableTitle) {
                    var pCap = document.createElement('div');
                    pCap.className = 'doc-table-caption';
                    pCap.textContent = nextTbl.tableTitle;
                    currentBody.appendChild(pCap);
                    probeNodes.push(pCap);
                }
                var pTbl = createTableElementSkeleton(nextTbl.cols, nextTbl.tableClass);
                if (nextTbl.rows && nextTbl.rows.length > 0) {
                    pTbl.querySelector('tbody').appendChild(createTableRowElement(nextTbl.rows[0], nextTbl.cols.length));
                }
                currentBody.appendChild(pTbl);
                probeNodes.push(pTbl);
            }
        }

        var overflowed = getCurrentBodyHeight(currentBody) > maxH;
        for (var pn = 0; pn < probeNodes.length; pn++) currentBody.removeChild(probeNodes[pn]);

        if (overflowed && priorCount > 0) {
            for (var rm = 0; rm < insertedNodes.length; rm++) currentBody.removeChild(insertedNodes[rm]);
            openNewPage(currentOrient);
            for (var ad = 0; ad < insertedNodes.length; ad++) {
                if (ad === 0) markFirstOnPageClass(insertedNodes[ad]);
                currentBody.appendChild(insertedNodes[ad]);
            }
        }

        i = groupEnd;
    }

    return pages;
}

// ==========================================================================
// KOMPONEN DOKUMEN v3.0: COVER, KOP, TABEL UTAMA, RTL/TL, MONITORING & FOTO
// ==========================================================================

function buildCoverPage(lap, idData) {
    var pMeta = PERIOD_META[lap.periodType] || PERIOD_META.bulanan;
    var page = createDocPageShell({ isCover: true, orientation: 'portrait', pageAnchor: 'cover-page' });
    var body = page.querySelector('.page-body');

    var subHtml = (lap.subjudul || '').trim() ? '<div class="cover-doc-subtitle">' + escapeHtml(lap.subjudul.trim()) + '</div>' : '';
    var periodHtml = (lap.periodeLabel || '').trim() ? '<div class="cover-doc-period">' + escapeHtml(lap.periodeLabel.trim()) + '</div>' : '';
    var nomorHtml = (lap.nomorLengkap || '').trim() ? '<div class="cover-doc-nomor">Nomor : ' + escapeHtml(lap.nomorLengkap.trim()) + '</div>' : '';
    var epHtml = (lap.kodeEP || '').trim() ? '<div class="cover-doc-ep">Rujukan Akreditasi: ' + escapeHtml(lap.kodeEP.trim()) + '</div>' : '';
    var penyusunHtml = (lap.penyusun || '').trim()
        ? '<div class="cover-penyusun-lbl">Disusun Oleh :</div><div class="cover-penyusun-val">' + escapeHtml(lap.penyusun.trim()) + '</div>'
        : '';

    body.innerHTML =
        '<div class="book-cover-frame" data-anchor="kop-cover">' +
            '<div class="book-cover-inner">' +
                '<div class="cover-top">' +
                    '<div class="cover-doc-type">' + escapeHtml(pMeta.docKind) + '</div>' +
                    '<div class="cover-doc-title">' + escapeHtml((lap.judul || '').trim().toUpperCase()) + '</div>' +
                    subHtml +
                    periodHtml +
                    nomorHtml +
                    epHtml +
                '</div>' +
                '<div class="cover-middle">' +
                    logoImgHtml('cover-logo', idData.logoSrc) +
                    penyusunHtml +
                '</div>' +
                '<div class="cover-bottom">' +
                    '<div>' + escapeHtml(idData.pemda) + '</div>' +
                    '<div>' + escapeHtml(idData.dinas) + '</div>' +
                    '<div>' + escapeHtml(idData.puskesmas) + '</div>' +
                    '<div class="cover-tahun">TAHUN ' + escapeHtml((lap.tahunLaporan || getDefaultYear()).trim()) + '</div>' +
                '</div>' +
            '</div>' +
        '</div>';

    return page;
}

function buildSignatureGridHtml(lap, idData) {
    return '<table class="pengesahan-sig-grid">' +
        '<tr>' +
            '<td>Mengetahui,</td>' +
            '<td>' + escapeHtml(idData.kota) + ', ' + escapeHtml(formatTanggalIndo(lap.tanggal)) + '</td>' +
        '</tr>' +
        '<tr>' +
            '<td style="font-weight:bold;">Kepala ' + escapeHtml(idData.puskesmas) + '</td>' +
            '<td style="font-weight:bold;">' + escapeHtml(lap.jabatanPenyusun || 'Penanggung Jawab') + '</td>' +
        '</tr>' +
        '<tr><td class="pengesahan-sig-space"></td><td class="pengesahan-sig-space"></td></tr>' +
        '<tr>' +
            '<td class="pengesahan-sig-nama">' + escapeHtml(idData.kaPuskesmas) + '</td>' +
            '<td class="pengesahan-sig-nama">' + escapeHtml(lap.namaPenyusun || '-') + '</td>' +
        '</tr>' +
        '<tr>' +
            '<td>NIP. ' + escapeHtml(idData.nipKa) + '</td>' +
            '<td>' + (lap.nipPenyusun ? 'NIP. ' + escapeHtml(lap.nipPenyusun) : '') + '</td>' +
        '</tr>' +
    '</table>';
}

function buildMainBodyBlocks(lap, idData) {
    var blocks = [];
    var pMeta = PERIOD_META[lap.periodType] || PERIOD_META.bulanan;
    var mainOrient = normalizeOrientation(lap.mainTableOrient);
    var lastContentOrient = mainOrient;

    // 1. KOP SURAT RESMI DI ATAS TABEL UTAMA
    if (lap.showKop) {
        var addrHtml = '';
        if (idData.alamat1) addrHtml += '<div class="ka-kop-addr">' + escapeHtml(idData.alamat1) + '</div>';
        if (idData.alamat2) addrHtml += '<div class="ka-kop-addr">' + escapeHtml(idData.alamat2) + '</div>';

        blocks.push({
            anchorId: 'kop-naskah',
            orientation: mainOrient,
            keepWithNext: true,
            html: '<div>' +
                '<div class="ka-kop-wrap">' +
                    logoImgHtml('ka-kop-logo', idData.logoSrc) +
                    '<div class="ka-kop-text">' +
                        '<div class="ka-kop-pemda">' + escapeHtml(idData.pemda) + '</div>' +
                        '<div class="ka-kop-dinas">' + escapeHtml(idData.dinas) + '</div>' +
                        '<div class="ka-kop-pusk">' + escapeHtml(idData.puskesmas) + '</div>' +
                        addrHtml +
                    '</div>' +
                '</div>' +
                '<div class="ka-kop-double-line"></div>' +
            '</div>'
        });
    }

    // 2. JUDUL LAPORAN & STRIP IDENTITAS RINGKAS (PERIODE, TANGGAL, EP, LOKASI)
    blocks.push({
        anchorId: lap.showKop ? '' : 'kop-naskah',
        orientation: mainOrient,
        keepWithNext: true,
        html: '<div class="ka-header-title-block">' +
            '<div class="ka-header-kind">' + escapeHtml(pMeta.docKind) + '</div>' +
            '<div class="ka-header-title">' + escapeHtml((lap.judul || '').trim().toUpperCase()) + '</div>' +
            ((lap.subjudul || '').trim() ? '<div class="ka-header-sub">' + escapeHtml(lap.subjudul.trim()) + '</div>' : '') +
        '</div>'
    });

    blocks.push({
        orientation: mainOrient,
        keepWithNext: true,
        html: '<table class="ka-meta-strip">' +
            '<tr>' +
                '<td style="width:52%;"><strong>Periode Laporan:</strong> ' + escapeHtml(lap.periodeLabel || '-') + '</td>' +
                '<td style="width:48%;"><strong>Tanggal Laporan:</strong> ' + escapeHtml(formatTanggalIndo(lap.tanggal)) + ((lap.nomorLengkap || '').trim() ? (' &nbsp;|&nbsp; <strong>No:</strong> ' + escapeHtml(lap.nomorLengkap.trim())) : '') + '</td>' +
            '</tr>' +
            '<tr>' +
                '<td><strong>Standar / EP:</strong> ' + escapeHtml(lap.kodeEP || '-') + (lap.kodeRDOWS ? (' (' + escapeHtml(lap.kodeRDOWS) + ')') : '') + '</td>' +
                '<td><strong>Unit / Lokasi:</strong> ' + escapeHtml((lap.penyusun || '-') + (lap.lokasi ? (' — ' + lap.lokasi) : '')) + '</td>' +
            '</tr>' +
            ((lap.regulasiInti || '').trim() ? '<tr><td colspan="2"><strong>Acuan Regulasi:</strong> ' + escapeHtml(lap.regulasiInti.trim()) + '</td></tr>' : '') +
        '</table>'
    });

    // 3. TABEL UTAMA LAPORAN (LANGSUNG DARI LIVE SMART TOOL)
    var exp = (typeof buildSmartToolExport === 'function') ? buildSmartToolExport(lap.activeToolId) : null;
    if (exp && exp.cols && exp.cols.length > 0) {
        blocks.push({
            isTable: true,
            anchorId: 'modul-utama',
            orientation: mainOrient,
            tableTitle: (lap.mainTableTitle || exp.title || '').trim(),
            cols: exp.cols,
            rows: exp.rows || []
        });
    }

    // 4. RINGKASAN ANALISIS HASIL & CATATAN PELAKSANAAN / LP-LS
    var narasi = (lap.narasiAnalisis || '').trim() || (exp ? exp.summary : '');
    if (narasi) {
        blocks.push({
            anchorId: 'ringkasan-analisis',
            orientation: mainOrient,
            keepWithNext: false,
            html: '<div class="doc-analysis-box"><strong>Ringkasan Analisis Hasil:</strong> ' + escapeHtmlWithBr(narasi) + '</div>'
        });
    }

    if ((lap.catatanPelaksanaan || '').trim()) {
        blocks.push({
            orientation: mainOrient,
            keepWithNext: false,
            html: '<div class="doc-note-box"><strong>Catatan Pelaksanaan &amp; Koordinasi LP/LS:</strong> ' + escapeHtmlWithBr(lap.catatanPelaksanaan.trim()) + '</div>'
        });
    }

    // 5. OPSI LANJUTAN A: ANALISIS MASALAH, RTL & TINDAK LANJUT (TL)
    if (lap.useRtl) {
        var rtlOrient = normalizeOrientation(lap.rtlOrient);
        lastContentOrient = rtlOrient;
        var rtlRows = lap.rtlRows || [];

        blocks.push({
            anchorId: 'modul-rtl',
            orientation: rtlOrient,
            pageBreakBefore: !!lap.sectionNewPage,
            keepWithNext: true,
            html: '<div class="doc-sec-header">' + escapeHtml((lap.rtlJudul || 'ANALISIS MASALAH, RTL DAN TINDAK LANJUT (TL)').trim()) + '</div>'
        });

        var rtlBody = [];
        for (var i = 0; i < rtlRows.length; i++) {
            var rr = rtlRows[i];
            var pjWkt = [rr.pj || '', rr.targetWaktu || ''].filter(Boolean).join('\n');
            rtlBody.push({
                rowAnchor: 'modul-rtl-row-' + i,
                cells: [
                    { text: String(i + 1), className: 'cell-center' },
                    { text: rr.masalah || '' },
                    { text: rr.akarMasalah || '' },
                    { text: rr.rtl || '' },
                    { text: rr.realisasiTL || '' },
                    { text: pjWkt }
                ]
            });
        }

        blocks.push({
            isTable: true,
            orientation: rtlOrient,
            tableTitle: '',
            cols: ['No', 'Masalah / Temuan / Gap', 'Akar Masalah', 'Rencana Tindak Lanjut (RTL)', 'Realisasi Tindak Lanjut (TL)', 'PJ & Target Waktu'],
            rows: rtlBody
        });
    }

    // 6. OPSI LANJUTAN B: HASIL MONITORING & EVALUASI TERHADAP TL
    if (lap.useMonev) {
        var monevOrient = normalizeOrientation(lap.monevOrient);
        lastContentOrient = monevOrient;
        var mRows = lap.monevRows || [];

        blocks.push({
            anchorId: 'modul-monev',
            orientation: monevOrient,
            pageBreakBefore: !!lap.sectionNewPage,
            keepWithNext: true,
            html: '<div class="doc-sec-header">' + escapeHtml((lap.monevJudul || 'HASIL MONITORING DAN EVALUASI TERHADAP TINDAK LANJUT (TL)').trim()) + '</div>'
        });

        var mBody = [];
        for (var j = 0; j < mRows.length; j++) {
            var mr = mRows[j];
            var stTxt = (mr.status || 'Dalam Pemantauan').trim();
            var pillCls = (stTxt.indexOf('Tuntas') >= 0 || stTxt.indexOf('Efektif') === 0) ? 'is-tercapai'
                : (stTxt.indexOf('Belum') >= 0 ? 'is-belum' : 'is-proses');
            mBody.push({
                rowAnchor: 'modul-monev-row-' + j,
                cells: [
                    { text: String(j + 1), className: 'cell-center' },
                    { text: formatTanggalIndo(mr.tanggalMonev), className: 'cell-center' },
                    { text: mr.tindakLanjutDimonitor || '' },
                    { text: mr.indikatorBukti || '' },
                    { text: mr.hasilPascaTL || '' },
                    { html: '<span class="doc-status-pill ' + pillCls + '">' + escapeHtml(stTxt) + '</span>', className: 'cell-center' },
                    { text: mr.kesimpulanRekomendasi || '' }
                ]
            });
        }

        blocks.push({
            isTable: true,
            orientation: monevOrient,
            tableTitle: '',
            cols: ['No', 'Tgl Monev', 'Tindak Lanjut yang Dimonitor', 'Indikator / Bukti Verifikasi', 'Hasil Pasca-TL', 'Status', 'Kesimpulan & Rekomendasi'],
            rows: mBody
        });
    }

    // 7. BLOK TANDA TANGAN SEJAJAR DI AKHIR BAGIAN SUBSTANTIF
    if (lap.showTtd) {
        blocks.push({
            anchorId: 'ttd-akhir',
            orientation: lastContentOrient,
            keepWithNext: false,
            html: '<div class="ka-end-sig-wrap">' + buildSignatureGridHtml(lap, idData) + '</div>'
        });
    }

    // 8. OPSI LANJUTAN C: LAMPIRAN DOKUMENTASI FOTO KEGIATAN
    if (lap.useFoto) {
        var fOrient = normalizeOrientation(lap.fotoOrient);
        var colsCount = (lap.fotoCols === '1') ? 1 : 2;
        var fItems = lap.fotoItems || [];

        blocks.push({
            anchorId: 'modul-foto',
            orientation: fOrient,
            pageBreakBefore: true,
            keepWithNext: true,
            html: '<div class="doc-sec-header">' + escapeHtml((lap.fotoJudul || 'LAMPIRAN DOKUMENTASI FOTO KEGIATAN').trim()) + '</div>'
        });

        if (fItems.length === 0) {
            blocks.push({
                orientation: fOrient,
                keepWithNext: false,
                html: '<p class="doc-para" style="font-style:italic; border:0.8pt dashed #666; padding:6mm; text-align:center;">Belum ada foto kegiatan yang diunggah. Klik <strong>"Pilih / Tambah Foto Kegiatan"</strong> pada Langkah 4C di sidebar, atau hapus centang opsi Foto bila tidak diperlukan.</p>'
            });
        } else {
            for (var fi = 0; fi < fItems.length; fi += colsCount) {
                var rowHtml = '<div class="doc-foto-row cols-' + colsCount + '">';
                for (var fc = 0; fc < colsCount; fc++) {
                    var idxF = fi + fc;
                    if (idxF >= fItems.length) { rowHtml += '<div></div>'; continue; }
                    var it = fItems[idxF];
                    var metaLine = [it.tanggal || '', it.lokasi || ''].filter(Boolean).join(' • ');
                    var imgTag = it.dataUrl
                        ? '<img src="' + it.dataUrl + '" alt="Foto ' + (idxF + 1) + '" class="doc-foto-img">'
                        : '<span style="font-size:8.5pt; color:#666;">[Foto belum dimuat]</span>';
                    rowHtml += '<div class="doc-foto-card">' +
                        '<div class="doc-foto-img-box">' + imgTag + '</div>' +
                        '<div class="doc-foto-caption">Gambar ' + (idxF + 1) + '. ' + escapeHtml(it.caption || 'Dokumentasi Kegiatan') + '</div>' +
                        (metaLine ? '<div class="doc-foto-meta">' + escapeHtml(metaLine) + '</div>' : '') +
                    '</div>';
                }
                rowHtml += '</div>';
                blocks.push({ orientation: fOrient, keepWithNext: false, html: rowHtml });
            }
        }
    }

    return blocks;
}

function renderLapPreview(container, lap, idData) {
    var pageCount = 0;
    if (lap.showCover) {
        container.appendChild(buildCoverPage(lap, idData));
        pageCount++;
    }

    var pMeta = PERIOD_META[lap.periodType] || PERIOD_META.bulanan;
    var footerLeft = escapeHtml(pMeta.shortKind + ' — ' + (lap.judul || '').trim().toUpperCase());
    var footerMid = escapeHtml(lap.periodeLabel || formatTanggalIndo(lap.tanggal));

    var bodyBlocks = buildMainBodyBlocks(lap, idData);
    var bodyPages = paginateFlowBlocks(container, bodyBlocks, function (idx, orient) {
        if (lap.showFooter) {
            return createDocPageShell({
                orientation: orient,
                footerHtml:
                    '<span class="footer-doc-title">' + footerLeft + '</span>' +
                    '<span class="footer-doc-right">' +
                        '<span class="footer-doc-nomor">' + footerMid + '</span>' +
                        '<span class="footer-page-num">' + (idx + 1) + '</span>' +
                    '</span>'
            });
        }
        return createDocPageShell({ orientation: orient });
    });

    pageCount += bodyPages.length;
    return pageCount;
}

// ==========================================================================
// ZOOM PREVIEW ANTI-TERPOTONG LANDSCAPE & AUTO-HIGHLIGHT SIDEBAR
// ==========================================================================

function wrapPagesIntoZoomSlots(container) {
    var directPages = [];
    for (var i = 0; i < container.children.length; i++) {
        var child = container.children[i];
        if (child.classList && child.classList.contains('doc-page')) directPages.push(child);
    }
    for (var j = 0; j < directPages.length; j++) {
        var page = directPages[j];
        var slot = document.createElement('div');
        slot.className = 'preview-page-slot';
        container.insertBefore(slot, page);
        slot.appendChild(page);
    }
}

function applyPreviewZoom() {
    var vp = document.getElementById('previewViewport');
    var container = document.getElementById('previewAreaContainer');
    if (!vp || !container) return;

    var slots = container.querySelectorAll('.preview-page-slot');
    if (!slots.length) return;

    var vpStyle = window.getComputedStyle(vp);
    var padL = parseFloat(vpStyle.paddingLeft) || 0;
    var padR = parseFloat(vpStyle.paddingRight) || 0;
    var availW = Math.max(280, vp.clientWidth - padL - padR - 6);

    var maxNaturalW = 0, pageDims = [];
    for (var i = 0; i < slots.length; i++) {
        var page = slots[i].querySelector('.doc-page');
        if (!page) continue;
        var natW = page.offsetWidth || 794, natH = page.offsetHeight || 1123;
        if (natW > maxNaturalW) maxNaturalW = natW;
        pageDims.push({ slot: slots[i], page: page, w: natW, h: natH });
    }

    var scale = 1.0;
    if (currentPreviewZoom === 'fit') {
        scale = maxNaturalW > 0 ? Math.max(0.35, Math.min(1.25, availW / maxNaturalW)) : 1.0;
    } else if (ZOOM_MODES[currentPreviewZoom] && ZOOM_MODES[currentPreviewZoom].scale) {
        scale = ZOOM_MODES[currentPreviewZoom].scale;
    }
    effectiveZoomScale = scale;

    for (var j = 0; j < pageDims.length; j++) {
        var item = pageDims[j];
        item.slot.style.width = Math.ceil(item.w * scale) + 'px';
        item.slot.style.height = Math.ceil(item.h * scale) + 'px';
        item.page.style.transform = (Math.abs(scale - 1.0) < 0.001) ? '' : ('scale(' + scale + ')');
    }
}

function updateSummaryBadge() {
    var container = document.getElementById('previewAreaContainer');
    var badgeEl = document.getElementById('pageSummaryBadge');
    if (!container || !badgeEl) return;

    var lap = getActiveLap();
    var pMeta = PERIOD_META[lap.periodType] || PERIOD_META.bulanan;
    var landCount = container.querySelectorAll('.doc-page.is-landscape').length;
    var fontInfo = (FONT_FAMILIES[currentFontFamily] || FONT_FAMILIES.arial).label + ' ' + currentFontSize + 'pt';
    var landInfo = landCount > 0 ? (' &bull; ' + landCount + ' Land.') : '';
    var zoomPct = Math.round((effectiveZoomScale || 1) * 100);
    var zoomInfo = currentPreviewZoom === 'fit' ? ('Fit ' + zoomPct + '%') : (zoomPct + '%');

    badgeEl.innerHTML = '<i class="fa-solid fa-layer-group"></i> ' + totalRenderedPages +
        ' Hal. (' + pMeta.label + ' &bull; ' + PAPER_SIZES[currentPaperSize].label + landInfo + ' &bull; ' + fontInfo + ' &bull; ' + zoomInfo + ')';
}

function resolvePreviewAnchorElement(targetId) {
    var container = document.getElementById('previewAreaContainer');
    if (!container || !targetId) return null;

    var candidates = [targetId];
    if (targetId === 'kop-cover') candidates.push('cover-page', 'kop-naskah', 'modul-utama');
    else if (targetId === 'cover-page') candidates.push('kop-cover', 'kop-naskah');
    else if (targetId === 'kop-naskah') candidates.push('modul-utama', 'kop-cover');
    else if (targetId.indexOf('modul-rtl-row-') === 0) candidates.push('modul-rtl');
    else if (targetId.indexOf('modul-monev-row-') === 0) candidates.push('modul-monev');

    for (var i = 0; i < candidates.length; i++) {
        var found = container.querySelector('[data-anchor="' + candidates[i] + '"]');
        if (found) return found;
    }
    return null;
}

function clearPreviewHighlights() {
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;
    var activePages = container.querySelectorAll('.doc-page.preview-page-active');
    for (var i = 0; i < activePages.length; i++) activePages[i].classList.remove('preview-page-active');
    var highlighted = container.querySelectorAll('.preview-focus-highlight');
    for (var j = 0; j < highlighted.length; j++) highlighted[j].classList.remove('preview-focus-highlight');
}

function scrollToPreviewTarget(targetId, forceScroll) {
    if (!targetId) return;
    var vp = document.getElementById('previewViewport');
    var el = resolvePreviewAnchorElement(targetId);
    if (!vp || !el) return;

    clearPreviewHighlights();
    var pageEl = el.classList.contains('doc-page') ? el : el.closest('.doc-page');
    if (pageEl) pageEl.classList.add('preview-page-active');

    var hlEl = el.classList.contains('doc-page') ? null : el;
    if (hlEl) {
        hlEl.classList.add('preview-focus-highlight');
        clearTimeout(lastHighlightTimer);
        lastHighlightTimer = setTimeout(function () {
            if (hlEl) hlEl.classList.remove('preview-focus-highlight');
        }, 2000);
    }

    var vpRect = vp.getBoundingClientRect();
    var elRect = el.getBoundingClientRect();
    var isVertVisible = (elRect.top >= vpRect.top + 16) && (elRect.bottom <= vpRect.bottom - 16);
    var isHorizVisible = (elRect.left >= vpRect.left + 8) && (elRect.right <= vpRect.right - 8);

    if (forceScroll || !isVertVisible || !isHorizVisible) {
        var desiredTop = vp.scrollTop + (elRect.top - vpRect.top) - Math.max(24, Math.min(110, vpRect.height * 0.2));
        var desiredLeft = vp.scrollLeft;
        if (pageEl) {
            var pRect = pageEl.getBoundingClientRect();
            if (pRect.width <= vpRect.width - 24) desiredLeft = 0;
            else if (!isHorizVisible) desiredLeft = Math.max(0, vp.scrollLeft + (elRect.left - vpRect.left) - 24);
        }
        vp.scrollTo({ top: Math.max(0, Math.round(desiredTop)), left: Math.max(0, Math.round(desiredLeft)), behavior: forceScroll ? 'smooth' : 'auto' });
    }
}

function initSidebarFocusTracking() {
    var sidebar = document.getElementById('editorSidebar');
    if (!sidebar) return;
    function handleInteract(evt) {
        var node = evt.target && evt.target.closest ? evt.target.closest('[data-focus-target]') : null;
        if (!node) return;
        var targetId = node.getAttribute('data-focus-target');
        if (!targetId) return;
        lastFocusedTarget = targetId;
        scrollToPreviewTarget(targetId, true);
    }
    sidebar.addEventListener('focusin', handleInteract);
    sidebar.addEventListener('change', handleInteract);
}

function updatePreview(focusTarget) {
    var vp = document.getElementById('previewViewport');
    var container = document.getElementById('previewAreaContainer');
    if (!container) return;

    var prevScrollTop = vp ? vp.scrollTop : 0;
    var prevScrollLeft = vp ? vp.scrollLeft : 0;
    if (focusTarget) lastFocusedTarget = focusTarget;

    container.innerHTML = '';
    var idData = getIdentityData();
    var lap = getActiveLap();

    totalRenderedPages = renderLapPreview(container, lap, idData);
    wrapPagesIntoZoomSlots(container);
    applyPreviewZoom();
    updateSummaryBadge();

    if (focusTarget) scrollToPreviewTarget(focusTarget, false);
    else if (vp) { vp.scrollTop = prevScrollTop; vp.scrollLeft = prevScrollLeft; }
}
