/* Excel and PDF export. Exposes window.UnitExport. */
(() => {
  'use strict';

  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  const toFa = (s) => String(s ?? '').replace(/\d/g, (d) => FA_DIGITS[d]);

  function jalaliParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
      year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(date);
    const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
    return { y: get('year'), m: get('month'), d: get('day') };
  }

  /** 1405/09/10 in Latin digits (or '' for bad input) */
  function jalaliLatin(iso) {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    const { y, m, d } = jalaliParts(dt);
    return `${y}/${m}/${d}`;
  }

  /** 1405-09-10 for file names */
  function fileStamp() {
    const { y, m, d } = jalaliParts();
    return `${y}-${m}-${d}`;
  }

  // ---------------- Excel ----------------
  function buildXlsx(units) {
    const XLSX = window.XLSX;
    const header = ['ردیف', 'نام و نام خانوادگی', 'شماره همراه', 'شهر', 'رسته شغلی', 'عمده / خرده', 'تاریخ ثبت'];
    const rows = units.map((u, i) => [
      i + 1, u.fullName, String(u.mobile), u.city, u.category, u.type, jalaliLatin(u.createdAt),
    ]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
    // keep phone numbers as text so the leading zero survives
    for (let r = 1; r <= rows.length; r++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c: 2 })];
      if (cell) { cell.t = 's'; cell.z = '@'; }
    }
    ws['!cols'] = [{ wch: 6 }, { wch: 28 }, { wch: 15 }, { wch: 12 }, { wch: 24 }, { wch: 12 }, { wch: 12 }];
    ws['!autofilter'] = { ref: ws['!ref'] };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'واحدها');
    wb.Workbook = { Views: [{ RTL: true }] };
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true });
    return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------------- PDF ----------------
  // Pages are drawn on a canvas (the browser shapes Persian text correctly there)
  // and placed into an A4 PDF as images.
  const PAGE_W = 1654;           // A4 @ 200dpi
  const PAGE_H = 2339;
  const MARGIN = 90;
  const HEAD_H = 66;
  const ROW_H = 58;
  const TABLE_TOP = 270;
  const FOOTER_H = 120;
  const ROWS_PER_PAGE = Math.floor((PAGE_H - TABLE_TOP - HEAD_H - FOOTER_H) / ROW_H);
  const FONT = 'Vazirmatn, Tahoma, sans-serif';

  const COLS = [
    { title: 'ردیف', w: 0.07, align: 'center', get: (u, i) => toFa(i + 1) },
    { title: 'نام و نام خانوادگی', w: 0.25, align: 'right', get: (u) => u.fullName },
    { title: 'شماره همراه', w: 0.16, align: 'center', get: (u) => toFa(u.mobile) },
    { title: 'شهر', w: 0.11, align: 'right', get: (u) => u.city },
    { title: 'رسته شغلی', w: 0.21, align: 'right', get: (u) => u.category },
    { title: 'نوع', w: 0.08, align: 'center', get: (u) => u.type },
    { title: 'تاریخ ثبت', w: 0.12, align: 'center', get: (u) => toFa(jalaliLatin(u.createdAt)) },
  ];

  const C = {
    ink: '#17201e', muted: '#5f6b68', line: '#d5dedb',
    head: '#0f766e', headInk: '#ffffff', zebra: '#f2f6f5',
    wholesale: '#6d28d9', retail: '#0f766e',
  };

  function fitText(ctx, text, maxW) {
    text = String(text ?? '');
    if (ctx.measureText(text).width <= maxW) return text;
    let lo = 0, hi = text.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(text.slice(0, mid) + '…').width <= maxW) lo = mid; else hi = mid - 1;
    }
    return text.slice(0, lo) + '…';
  }

  function drawPage(ctx, units, pageIndex, pageCount, startIndex, summary) {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';

    const right = PAGE_W - MARGIN;
    const tableW = PAGE_W - MARGIN * 2;

    // Title block
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'right';
    ctx.font = `700 46px ${FONT}`;
    ctx.fillText('لیست واحدهای صنفی ثبت‌شده', right, 130);
    ctx.font = `400 27px ${FONT}`;
    ctx.fillStyle = C.muted;
    ctx.fillText(summary, right, 196);
    ctx.strokeStyle = C.head;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(MARGIN, 236); ctx.lineTo(right, 236);
    ctx.stroke();

    // column x positions (right to left)
    const xs = [];
    let x = right;
    COLS.forEach((col) => { const w = col.w * tableW; xs.push({ x1: x - w, x2: x, w }); x -= w; });

    const cellText = (text, i, y, font, color) => {
      const { x1, x2, w } = xs[i];
      const pad = 14;
      ctx.font = font;
      ctx.fillStyle = color;
      const t = fitText(ctx, text, w - pad * 2);
      if (COLS[i].align === 'center') { ctx.textAlign = 'center'; ctx.fillText(t, (x1 + x2) / 2, y); }
      else { ctx.textAlign = 'right'; ctx.fillText(t, x2 - pad, y); }
    };

    // header row
    let y = TABLE_TOP;
    ctx.fillStyle = C.head;
    ctx.fillRect(MARGIN, y, tableW, HEAD_H);
    COLS.forEach((col, i) => cellText(col.title, i, y + HEAD_H / 2 + 2, `700 25px ${FONT}`, C.headInk));
    y += HEAD_H;

    // rows
    units.forEach((u, r) => {
      if (r % 2 === 1) { ctx.fillStyle = C.zebra; ctx.fillRect(MARGIN, y, tableW, ROW_H); }
      COLS.forEach((col, i) => {
        let color = C.ink;
        let font = `400 25px ${FONT}`;
        if (i === 5) { color = u.type === 'عمده' ? C.wholesale : C.retail; font = `700 24px ${FONT}`; }
        if (i === 0) color = C.muted;
        cellText(col.get(u, startIndex + r), i, y + ROW_H / 2 + 2, font, color);
      });
      y += ROW_H;
    });

    // grid
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1.5;
    const bottom = y;
    ctx.beginPath();
    for (let ly = TABLE_TOP + HEAD_H; ly <= bottom + 0.5; ly += ROW_H) { ctx.moveTo(MARGIN, ly); ctx.lineTo(right, ly); }
    xs.forEach(({ x1 }) => { ctx.moveTo(x1, TABLE_TOP + HEAD_H); ctx.lineTo(x1, bottom); });
    ctx.moveTo(right, TABLE_TOP + HEAD_H); ctx.lineTo(right, bottom);
    ctx.stroke();

    // footer
    ctx.font = `400 23px ${FONT}`;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'center';
    ctx.fillText(`صفحهٔ ${toFa(pageIndex + 1)} از ${toFa(pageCount)}`, PAGE_W / 2, PAGE_H - 70);
    ctx.restore();
  }

  async function buildPdf(units) {
    if (document.fonts && document.fonts.load) {
      await Promise.all([
        document.fonts.load(`400 25px Vazirmatn`),
        document.fonts.load(`700 25px Vazirmatn`),
      ]).catch(() => {});
    }
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    pdf.setProperties({ title: 'لیست واحدهای صنفی' });

    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');

    const wholesale = units.filter((u) => u.type === 'عمده').length;
    const { y, m, d } = jalaliParts();
    const summary = `تاریخ تهیه: ${toFa(`${y}/${m}/${d}`)}   •   تعداد کل: ${toFa(units.length)} واحد`
      + `   (خرده: ${toFa(units.length - wholesale)} ، عمده: ${toFa(wholesale)})`;

    const pageCount = Math.max(1, Math.ceil(units.length / ROWS_PER_PAGE));
    for (let p = 0; p < pageCount; p++) {
      const start = p * ROWS_PER_PAGE;
      drawPage(ctx, units.slice(start, start + ROWS_PER_PAGE), p, pageCount, start, summary);
      if (p > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      // yield so the UI stays responsive on long lists
      await new Promise((r) => setTimeout(r, 0));
    }
    return pdf.output('blob');
  }

  window.UnitExport = { buildXlsx, buildPdf, fileStamp, jalaliLatin };
})();
