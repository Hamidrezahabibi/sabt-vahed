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
  const TABLE_TOP = 300;
  const FOOTER_H = 120;
  const ROWS_PER_PAGE = Math.floor((PAGE_H - TABLE_TOP - HEAD_H - FOOTER_H) / ROW_H);
  const FONT = 'Vazirmatn, Tahoma, sans-serif';
  const FONT_DISPLAY = 'Estedad, Vazirmatn, Tahoma, sans-serif';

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
    ink: '#121735', muted: '#6b7191', line: '#e3e6f0',
    hero1: '#121a4a', hero2: '#22307f', hero3: '#3446c0', saffron: '#e59a1c',
    head: '#e8ebfc', headInk: '#24318a', zebra: '#f7f8fc',
    wholesale: '#b8680a', wholesaleSoft: '#fcf0da', retail: '#0b8f85', retailSoft: '#dcf4f0',
  };

  function rounded(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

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

    // Title band
    const band = ctx.createLinearGradient(PAGE_W, 0, 0, 240);
    band.addColorStop(0, C.hero1); band.addColorStop(0.55, C.hero2); band.addColorStop(1, C.hero3);
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, PAGE_W, 236);
    ctx.fillStyle = C.saffron;
    ctx.fillRect(0, 236, PAGE_W, 7);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 50px ${FONT_DISPLAY}`;
    ctx.fillText('لیست واحدهای صنفی ثبت‌شده', right, 104);
    ctx.font = `400 27px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,.82)';
    ctx.fillText(summary, right, 172);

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
    rounded(ctx, MARGIN, y, tableW, HEAD_H, 14);
    ctx.fill();
    COLS.forEach((col, i) => cellText(col.title, i, y + HEAD_H / 2 + 2, `700 25px ${FONT}`, C.headInk));
    y += HEAD_H;

    // rows
    units.forEach((u, r) => {
      if (r % 2 === 1) { ctx.fillStyle = C.zebra; ctx.fillRect(MARGIN, y, tableW, ROW_H); }
      COLS.forEach((col, i) => {
        let color = C.ink;
        let font = `400 25px ${FONT}`;
        if (i === 5) {
          const wholesale = u.type === 'عمده';
          const { x1, x2 } = xs[i];
          ctx.fillStyle = wholesale ? C.wholesaleSoft : C.retailSoft;
          rounded(ctx, (x1 + x2) / 2 - 42, y + 12, 84, ROW_H - 24, 17);
          ctx.fill();
          color = wholesale ? C.wholesale : C.retail;
          font = `700 22px ${FONT}`;
        }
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
    for (let ly = TABLE_TOP + HEAD_H + ROW_H; ly <= bottom + 0.5; ly += ROW_H) { ctx.moveTo(MARGIN, ly); ctx.lineTo(right, ly); }
    ctx.stroke();

    // footer
    ctx.strokeStyle = C.line;
    ctx.beginPath(); ctx.moveTo(MARGIN, PAGE_H - 104); ctx.lineTo(right, PAGE_H - 104); ctx.stroke();
    ctx.font = `400 23px ${FONT}`;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.fillText(`صفحهٔ ${toFa(pageIndex + 1)} از ${toFa(pageCount)}`, MARGIN, PAGE_H - 70);
    ctx.textAlign = 'right';
    ctx.font = `700 23px ${FONT_DISPLAY}`;
    ctx.fillText('ثبت واحدهای صنفی', right, PAGE_H - 70);
    ctx.restore();
  }

  async function buildPdf(units) {
    if (document.fonts && document.fonts.load) {
      await Promise.all([
        document.fonts.load(`400 25px Vazirmatn`),
        document.fonts.load(`700 25px Vazirmatn`),
        document.fonts.load(`800 50px Estedad`),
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
