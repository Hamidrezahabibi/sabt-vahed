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
    const header = ['ردیف', 'نام و نام خانوادگی', 'شماره همراه', 'شهر', 'آدرس', 'رسته شغلی', 'عمده / خرده', 'تاریخ ثبت'];
    const rows = units.map((u, i) => [
      i + 1, u.fullName, String(u.mobile), u.city, u.address || '', u.category, u.type, jalaliLatin(u.createdAt),
    ]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
    // keep phone numbers as text so the leading zero survives
    for (let r = 1; r <= rows.length; r++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c: 2 })];
      if (cell) { cell.t = 's'; cell.z = '@'; }
    }
    ws['!cols'] = [{ wch: 6 }, { wch: 26 }, { wch: 15 }, { wch: 12 }, { wch: 48 }, { wch: 22 }, { wch: 12 }, { wch: 12 }];
    ws['!autofilter'] = { ref: ws['!ref'] };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'واحدها');
    wb.Workbook = { Views: [{ RTL: true }] };
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true });
    return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------------- PDF ----------------
  // Pages are drawn on a canvas (the browser shapes Persian text correctly there)
  // and placed into a landscape A4 PDF as images.
  const PAGE_W = 2339;           // A4 landscape @ 200dpi
  const PAGE_H = 1654;
  const MARGIN = 90;
  const BAND_H = 196;
  const HEAD_H = 62;
  const ROW_H = 70;
  const TABLE_TOP = 244;
  const FOOTER_H = 100;
  const ROWS_PER_PAGE = Math.floor((PAGE_H - TABLE_TOP - HEAD_H - FOOTER_H) / ROW_H);
  const FONT = 'Vazirmatn, Tahoma, sans-serif';
  const FONT_DISPLAY = 'Estedad, Vazirmatn, Tahoma, sans-serif';

  const COLS = [
    { title: 'ردیف', w: 0.045, align: 'center', muted: true, get: (u, i) => toFa(i + 1) },
    { title: 'نام و نام خانوادگی', w: 0.15, align: 'right', get: (u) => u.fullName },
    { title: 'شماره همراه', w: 0.105, align: 'center', get: (u) => toFa(u.mobile) },
    { title: 'شهر', w: 0.08, align: 'right', get: (u) => u.city },
    { title: 'آدرس', w: 0.315, align: 'right', wrap: true, get: (u) => u.address || '' },
    { title: 'رسته شغلی', w: 0.14, align: 'right', get: (u) => u.category },
    { title: 'نوع', w: 0.07, align: 'center', pill: true, get: (u) => u.type },
    { title: 'تاریخ ثبت', w: 0.095, align: 'center', get: (u) => toFa(jalaliLatin(u.createdAt)) },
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

  /** Break text into at most maxLines lines that fit maxW (last line gets an ellipsis). */
  function wrapLines(ctx, text, maxW, maxLines) {
    const words = String(text ?? '').split(' ').filter(Boolean);
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const next = cur ? `${cur} ${words[i]}` : words[i];
      if (ctx.measureText(next).width <= maxW || !cur) { cur = next; continue; }
      lines.push(cur);
      cur = words[i];
      if (lines.length === maxLines - 1) { cur = words.slice(i).join(' '); break; }
    }
    if (cur) lines.push(cur);
    return lines.slice(0, maxLines).map((l) => fitText(ctx, l, maxW));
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
    const band = ctx.createLinearGradient(PAGE_W, 0, 0, BAND_H);
    band.addColorStop(0, C.hero1); band.addColorStop(0.55, C.hero2); band.addColorStop(1, C.hero3);
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, PAGE_W, BAND_H);
    ctx.fillStyle = C.saffron;
    ctx.fillRect(0, BAND_H, PAGE_W, 7);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 48px ${FONT_DISPLAY}`;
    ctx.fillText('لیست واحدهای صنفی ثبت‌شده', right, 82);
    ctx.font = `400 26px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,.82)';
    ctx.fillText(summary, right, 146);

    // column x positions (right to left)
    const xs = [];
    let x = right;
    COLS.forEach((col) => { const w = col.w * tableW; xs.push({ x1: x - w, x2: x, w }); x -= w; });

    const pad = 14;
    const put = (t, i, y) => {
      const { x1, x2 } = xs[i];
      if (COLS[i].align === 'center') { ctx.textAlign = 'center'; ctx.fillText(t, (x1 + x2) / 2, y); }
      else { ctx.textAlign = 'right'; ctx.fillText(t, x2 - pad, y); }
    };
    const cellText = (text, i, y, font, color) => {
      ctx.font = font;
      ctx.fillStyle = color;
      put(fitText(ctx, text, xs[i].w - pad * 2), i, y);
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
      const mid = y + ROW_H / 2 + 2;
      COLS.forEach((col, i) => {
        const text = col.get(u, startIndex + r);
        if (col.wrap) {
          ctx.font = `400 22px ${FONT}`;
          ctx.fillStyle = C.ink;
          const lines = wrapLines(ctx, text, xs[i].w - pad * 2, 2);
          const lh = 29;
          lines.forEach((ln, k) => put(ln, i, mid + (k - (lines.length - 1) / 2) * lh));
          return;
        }
        if (col.pill) {
          const wholesale = u.type === 'عمده';
          const { x1, x2 } = xs[i];
          ctx.fillStyle = wholesale ? C.wholesaleSoft : C.retailSoft;
          rounded(ctx, (x1 + x2) / 2 - 42, mid - 19, 84, 36, 17);
          ctx.fill();
          cellText(text, i, mid, `700 22px ${FONT}`, wholesale ? C.wholesale : C.retail);
          return;
        }
        cellText(text, i, mid, `400 24px ${FONT}`, col.muted ? C.muted : C.ink);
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
    ctx.beginPath(); ctx.moveTo(MARGIN, PAGE_H - 84); ctx.lineTo(right, PAGE_H - 84); ctx.stroke();
    ctx.font = `400 23px ${FONT}`;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.fillText(`صفحهٔ ${toFa(pageIndex + 1)} از ${toFa(pageCount)}`, MARGIN, PAGE_H - 50);
    ctx.textAlign = 'right';
    ctx.font = `700 23px ${FONT_DISPLAY}`;
    ctx.fillText('ثبت واحدهای صنفی', right, PAGE_H - 50);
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
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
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
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
      // yield so the UI stays responsive on long lists
      await new Promise((r) => setTimeout(r, 0));
    }
    return pdf.output('blob');
  }

  window.UnitExport = { buildXlsx, buildPdf, fileStamp, jalaliLatin };
})();
