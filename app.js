(() => {
  'use strict';

  const STORE_KEY = 'sabt-vahed:units:v1';
  const DEFAULT_CITY = 'قم';
  const DEFAULT_CATEGORIES = [
    'سوپرمارکت و خواربار', 'میوه و تره‌بار', 'نانوایی', 'قنادی و شیرینی', 'سوهان و سوغات',
    'قصابی', 'مرغ و ماهی', 'لبنیات', 'آجیل و خشکبار', 'عطاری', 'رستوران و اغذیه', 'کافه',
    'پوشاک', 'کیف و کفش', 'پارچه‌فروشی', 'طلا و جواهر', 'لوازم خانگی', 'موبایل و لوازم جانبی',
    'کامپیوتر و لپ‌تاپ', 'لوازم‌التحریر', 'کتاب‌فروشی', 'اسباب‌بازی', 'لوازم آرایشی و بهداشتی',
    'داروخانه', 'عینک‌فروشی', 'ابزار و یراق', 'مصالح ساختمانی', 'کاشی و سرامیک', 'شیرآلات و تأسیسات',
    'رنگ‌فروشی', 'برق و روشنایی', 'لوازم یدکی خودرو', 'تعمیرگاه خودرو', 'لاستیک‌فروشی', 'کارواش',
    'مبلمان', 'فرش و موکت', 'پرده', 'ظروف و لوازم آشپزخانه', 'آرایشگاه', 'خیاطی', 'خشک‌شویی',
    'چاپ و تبلیغات', 'گل‌فروشی', 'بنکداری'
  ];

  // ---------- helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const toEnDigits = (s) => String(s ?? '')
    .replace(/[۰-۹]/g, (d) => FA_DIGITS.indexOf(d))
    .replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d));
  const toFaDigits = (s) => String(s ?? '').replace(/\d/g, (d) => FA_DIGITS[d]);
  const cleanText = (s) => String(s ?? '')
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ').trim();
  const searchKey = (s) => toEnDigits(cleanText(s)).replace(/[‌\s]/g, '').toLowerCase();
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  function normalizeMobile(raw) {
    let d = toEnDigits(raw).replace(/\D/g, '');
    if (d.startsWith('0098')) d = '0' + d.slice(4);
    else if (d.startsWith('98') && d.length === 12) d = '0' + d.slice(2);
    else if (d.startsWith('9') && d.length === 10) d = '0' + d;
    return d;
  }
  const isValidMobile = (m) => /^09\d{9}$/.test(m);

  const jalaliFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const jalali = (iso) => { try { return jalaliFmt.format(new Date(iso)); } catch { return ''; } };

  const newId = () => (crypto.randomUUID ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

  // ---------- storage ----------
  const state = { units: [], editingId: null, filter: 'all', query: '' };

  function loadUnits() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      state.units = Array.isArray(parsed) ? parsed : [];
    } catch {
      state.units = [];
    }
  }

  function saveUnits() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state.units));
      return true;
    } catch (err) {
      console.error(err);
      toast('ذخیره انجام نشد؛ حافظهٔ مرورگر در دسترس نیست.', true);
      return false;
    }
  }

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  // ---------- UI: toast / dialogs / busy ----------
  let toastTimer;
  function toast(msg, isError = false) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.toggle('is-error', isError);
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
  }

  function confirmBox({ title, text, okText = 'تأیید', danger = false }) {
    const dlg = $('#confirmDialog');
    $('#confirmTitle').textContent = title;
    $('#confirmText').textContent = text || '';
    $('#confirmOk').textContent = okText;
    dlg.classList.toggle('dialog--danger', danger);
    return new Promise((resolve) => {
      const onClose = () => { dlg.removeEventListener('close', onClose); resolve(dlg.returnValue === 'ok'); };
      dlg.returnValue = '';
      dlg.addEventListener('close', onClose);
      dlg.showModal();
    });
  }

  function setBusy(on, text) {
    $('#busyText').textContent = text || 'در حال ساخت فایل…';
    $('#busy').hidden = !on;
  }

  // ---------- tabs ----------
  let currentTab = 'form';
  function showTab(name) {
    currentTab = name;
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
    $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === name));
    if (name === 'list') renderList();
    if (name === 'export') renderStats();
    window.scrollTo({ top: 0 });
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => {
    if (t.dataset.tab === 'form' && state.editingId && currentTab === 'form') return;
    showTab(t.dataset.tab);
  }));

  // ---------- form ----------
  const form = $('#unitForm');
  const fields = {
    fullName: $('#fullName'),
    mobile: $('#mobile'),
    city: $('#city'),
    category: $('#category'),
  };

  function setError(name, msg) {
    const p = $(`[data-error-for="${name}"]`);
    if (p) p.textContent = msg || '';
    const field = p && p.closest('.field');
    if (field) field.classList.toggle('has-error', !!msg);
  }
  function clearErrors() { ['fullName', 'mobile', 'city', 'category', 'type'].forEach((n) => setError(n, '')); }

  function readForm() {
    const typeInput = form.querySelector('input[name="type"]:checked');
    return {
      fullName: cleanText(fields.fullName.value),
      mobile: normalizeMobile(fields.mobile.value),
      city: cleanText(fields.city.value),
      category: cleanText(fields.category.value),
      type: typeInput ? typeInput.value : '',
    };
  }

  function validate(data) {
    clearErrors();
    let firstBad = null;
    const fail = (name, msg) => { setError(name, msg); if (!firstBad) firstBad = name; };
    if (!data.fullName) fail('fullName', 'نام و نام خانوادگی را وارد کنید.');
    if (!data.mobile) fail('mobile', 'شماره همراه را وارد کنید.');
    else if (!isValidMobile(data.mobile)) fail('mobile', 'شماره همراه باید ۱۱ رقم و با ۰۹ شروع شود.');
    if (!data.city) fail('city', 'شهر را وارد کنید.');
    if (!data.category) fail('category', 'رسته شغلی را وارد کنید.');
    if (!data.type) fail('type', 'عمده یا خرده بودن را انتخاب کنید.');
    if (firstBad) {
      const el = fields[firstBad] || form.querySelector('input[name="type"]');
      el.focus({ preventScroll: true });
      el.closest('.field').scrollIntoView({ block: 'center', behavior: 'smooth' });
      return false;
    }
    return true;
  }

  function fillForm(u) {
    fields.fullName.value = u.fullName;
    fields.mobile.value = u.mobile;
    fields.city.value = u.city;
    fields.category.value = u.category;
    form.querySelectorAll('input[name="type"]').forEach((r) => { r.checked = r.value === u.type; });
  }

  function resetForm() {
    form.reset();
    fields.city.value = DEFAULT_CITY;
    clearErrors();
  }

  function enterEdit(id) {
    const u = state.units.find((x) => x.id === id);
    if (!u) return;
    state.editingId = id;
    fillForm(u);
    clearErrors();
    $('#editName').textContent = u.fullName;
    $('#editBanner').hidden = false;
    $('#editActions').hidden = false;
    $('#submitBtn').textContent = 'ذخیره تغییرات';
    $('#tabFormLabel').textContent = 'ویرایش';
    showTab('form');
  }

  function exitEdit() {
    state.editingId = null;
    $('#editBanner').hidden = true;
    $('#editActions').hidden = true;
    $('#submitBtn').textContent = 'ثبت واحد';
    $('#tabFormLabel').textContent = 'ثبت واحد';
    resetForm();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = readForm();
    if (!validate(data)) return;

    const dup = state.units.find((u) => u.mobile === data.mobile && u.id !== state.editingId);
    if (dup) {
      const ok = await confirmBox({
        title: 'شماره تکراری است',
        text: `این شماره قبلاً برای «${dup.fullName}» ثبت شده است. باز هم ذخیره شود؟`,
        okText: 'بله، ذخیره کن',
      });
      if (!ok) { fields.mobile.focus(); return; }
    }

    const now = new Date().toISOString();
    if (state.editingId) {
      const idx = state.units.findIndex((u) => u.id === state.editingId);
      if (idx === -1) { exitEdit(); return; }
      const prev = state.units[idx];
      state.units[idx] = { ...prev, ...data, updatedAt: now };
      if (!saveUnits()) { state.units[idx] = prev; return; }
      toast('تغییرات ذخیره شد');
      exitEdit();
      refreshAll();
      showTab('list');
    } else {
      const unit = { id: newId(), ...data, createdAt: now, updatedAt: now };
      state.units.push(unit);
      if (!saveUnits()) { state.units.pop(); return; }
      toast(`«${unit.fullName}» ثبت شد`);
      resetForm();
      refreshAll();
      fields.fullName.focus();
    }
  });

  $('#cancelEditBtn').addEventListener('click', () => { exitEdit(); showTab('list'); });

  $('#deleteBtn').addEventListener('click', async () => {
    const u = state.units.find((x) => x.id === state.editingId);
    if (!u) return;
    const ok = await confirmBox({
      title: 'حذف واحد',
      text: `«${u.fullName}» برای همیشه حذف شود؟`,
      okText: 'حذف',
      danger: true,
    });
    if (!ok) return;
    const before = state.units;
    state.units = state.units.filter((x) => x.id !== u.id);
    if (!saveUnits()) { state.units = before; return; }
    toast('واحد حذف شد');
    exitEdit();
    refreshAll();
    showTab('list');
  });

  // Enter key moves to next field instead of submitting early
  Object.values(fields).forEach((input, i, arr) => {
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const next = arr[i + 1];
      if (next) next.focus(); else input.blur();
    });
    input.addEventListener('input', () => setError(input.name, ''));
  });
  form.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', () => setError('type', '')));
  fields.mobile.addEventListener('blur', () => {
    const m = normalizeMobile(fields.mobile.value);
    if (m) fields.mobile.value = m;
  });

  // ---------- list ----------
  const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>';

  function filteredUnits() {
    const q = searchKey(state.query);
    return state.units
      .filter((u) => state.filter === 'all' || u.type === state.filter)
      .filter((u) => !q || [u.fullName, u.mobile, u.city, u.category].some((v) => searchKey(v).includes(q)))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  function renderList() {
    const list = filteredUnits();
    const box = $('#unitList');
    box.innerHTML = list.map((u) => `
      <button type="button" class="unit-card" data-id="${escapeHtml(u.id)}">
        <div class="unit-card__body">
          <div class="unit-card__top">
            <span class="unit-card__name">${escapeHtml(u.fullName)}</span>
            <span class="badge ${u.type === 'عمده' ? 'badge--wholesale' : 'badge--retail'}">${escapeHtml(u.type)}</span>
          </div>
          <div class="unit-card__meta">${escapeHtml(u.category)} · ${escapeHtml(u.city)}</div>
          <div class="unit-card__bottom">
            <span class="unit-card__phone">${toFaDigits(escapeHtml(u.mobile))}</span>
            <span>${escapeHtml(jalali(u.createdAt))}</span>
          </div>
        </div>
        <span class="unit-card__edit">${PENCIL}</span>
      </button>`).join('');

    const total = state.units.length;
    const empty = list.length === 0;
    $('#emptyState').hidden = !empty;
    $('#emptyText').textContent = total === 0 ? 'هنوز واحدی ثبت نشده است.' : 'موردی با این جستجو پیدا نشد.';
    $('#listCount').textContent = total === 0 ? ''
      : (list.length === total ? `${toFaDigits(total)} واحد` : `${toFaDigits(list.length)} از ${toFaDigits(total)} واحد`);
  }

  $('#unitList').addEventListener('click', (e) => {
    const card = e.target.closest('.unit-card');
    if (card) enterEdit(card.dataset.id);
  });
  $('#searchInput').addEventListener('input', (e) => { state.query = e.target.value; renderList(); });
  $('#filterChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.filter = chip.dataset.filter;
    $$('.chip').forEach((c) => c.classList.toggle('is-active', c === chip));
    renderList();
  });

  // ---------- header / stats / suggestions ----------
  function renderHeader() {
    const n = state.units.length;
    $('#headerCount').textContent = n ? `${toFaDigits(n)} واحد ثبت شده` : 'هنوز واحدی ثبت نشده';
  }

  function renderStats() {
    const n = state.units.length;
    const w = state.units.filter((u) => u.type === 'عمده').length;
    $('#statTotal').textContent = toFaDigits(n);
    $('#statWholesale').textContent = toFaDigits(w);
    $('#statRetail').textContent = toFaDigits(n - w);
  }

  function renderSuggestions() {
    const uniq = (arr) => Array.from(new Set(arr.filter(Boolean)));
    const used = (key) => {
      const counts = new Map();
      state.units.forEach((u) => counts.set(u[key], (counts.get(u[key]) || 0) + 1));
      return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([v]) => v);
    };
    const opts = (arr) => arr.map((v) => `<option value="${escapeHtml(v)}"></option>`).join('');
    $('#categoryList').innerHTML = opts(uniq([...used('category'), ...DEFAULT_CATEGORIES]));
    $('#cityList').innerHTML = opts(uniq([DEFAULT_CITY, ...used('city')]));
  }

  function refreshAll() {
    renderHeader();
    renderSuggestions();
    renderStats();
    if (currentTab === 'list') renderList();
  }

  // ---------- export ----------
  let pendingFile = null;

  function offerFile(blob, filename) {
    pendingFile = { blob, filename };
    $('#fileDialogName').textContent = filename;
    let canShare = false;
    try {
      const f = new File([blob], filename, { type: blob.type });
      canShare = !!(navigator.canShare && navigator.canShare({ files: [f] }));
    } catch { canShare = false; }
    $('#fileShareBtn').hidden = !canShare;
    $('#fileDialog').showModal();
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  $('#fileDownloadBtn').addEventListener('click', () => {
    if (!pendingFile) return;
    downloadBlob(pendingFile.blob, pendingFile.filename);
    $('#fileDialog').close();
  });
  $('#fileShareBtn').addEventListener('click', async () => {
    if (!pendingFile) return;
    const file = new File([pendingFile.blob], pendingFile.filename, { type: pendingFile.blob.type });
    try {
      await navigator.share({ files: [file], title: pendingFile.filename });
      $('#fileDialog').close();
    } catch (err) {
      if (err && err.name !== 'AbortError') toast('اشتراک‌گذاری انجام نشد؛ از «دانلود» استفاده کنید.', true);
    }
  });
  $('#fileCloseBtn').addEventListener('click', () => $('#fileDialog').close());

  function exportUnitsSorted() {
    return [...state.units].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }

  async function runExport(kind) {
    if (!state.units.length) { toast('هنوز واحدی برای خروجی گرفتن ثبت نشده است.', true); return; }
    setBusy(true, kind === 'pdf' ? 'در حال ساخت PDF…' : 'در حال ساخت فایل اکسل…');
    // let the spinner paint before heavy work
    await new Promise((r) => setTimeout(r, 50));
    try {
      const units = exportUnitsSorted();
      const stamp = window.UnitExport.fileStamp();
      if (kind === 'pdf') {
        const blob = await window.UnitExport.buildPdf(units);
        offerFile(blob, `vahedha-${stamp}.pdf`);
      } else {
        const blob = window.UnitExport.buildXlsx(units);
        offerFile(blob, `vahedha-${stamp}.xlsx`);
      }
    } catch (err) {
      console.error(err);
      toast('ساخت فایل با خطا روبه‌رو شد.', true);
    } finally {
      setBusy(false);
    }
  }

  $('#exportXlsxBtn').addEventListener('click', () => runExport('xlsx'));
  $('#exportPdfBtn').addEventListener('click', () => runExport('pdf'));

  // ---------- backup / restore ----------
  $('#backupBtn').addEventListener('click', () => {
    if (!state.units.length) { toast('هنوز اطلاعاتی برای پشتیبان‌گیری وجود ندارد.', true); return; }
    const payload = { app: 'sabt-vahed', version: 1, exportedAt: new Date().toISOString(), units: state.units };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    offerFile(blob, `sabt-vahed-backup-${window.UnitExport.fileStamp()}.json`);
  });

  $('#restoreBtn').addEventListener('click', () => $('#restoreInput').click());
  $('#restoreInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let incoming;
    try {
      const parsed = JSON.parse(await file.text());
      incoming = Array.isArray(parsed) ? parsed : parsed.units;
      if (!Array.isArray(incoming)) throw new Error('bad format');
    } catch {
      toast('فایل پشتیبان معتبر نیست.', true);
      return;
    }
    const valid = incoming
      .filter((u) => u && typeof u === 'object' && u.fullName)
      .map((u) => ({
        id: String(u.id || newId()),
        fullName: cleanText(u.fullName),
        mobile: normalizeMobile(u.mobile),
        city: cleanText(u.city) || DEFAULT_CITY,
        category: cleanText(u.category),
        type: u.type === 'عمده' ? 'عمده' : 'خرده',
        createdAt: u.createdAt || new Date().toISOString(),
        updatedAt: u.updatedAt || u.createdAt || new Date().toISOString(),
      }));
    if (!valid.length) { toast('در این فایل واحدی پیدا نشد.', true); return; }

    const byId = new Map(state.units.map((u) => [u.id, u]));
    const added = valid.filter((u) => !byId.has(u.id)).length;
    const replaced = valid.length - added;
    const ok = await confirmBox({
      title: 'بازگردانی از پشتیبان',
      text: `${toFaDigits(valid.length)} واحد در فایل پیدا شد: ${toFaDigits(added)} مورد جدید اضافه می‌شود`
        + (replaced ? ` و ${toFaDigits(replaced)} مورد موجود با نسخهٔ فایل جایگزین می‌شود.` : '.'),
      okText: 'بازگردانی',
    });
    if (!ok) return;
    const before = state.units;
    valid.forEach((u) => byId.set(u.id, u));
    state.units = Array.from(byId.values());
    if (!saveUnits()) { state.units = before; return; }
    refreshAll();
    toast('اطلاعات بازگردانی شد');
  });

  // ---------- install / offline / service worker ----------
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    $('#installBtn').hidden = false;
  });
  $('#installBtn').addEventListener('click', async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice.catch(() => {});
    deferredInstall = null;
    $('#installBtn').hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; });

  const updateOnline = () => { $('#offlinePill').hidden = navigator.onLine; };
  window.addEventListener('online', updateOnline);
  window.addEventListener('offline', updateOnline);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW registration failed', err));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) $('#updateBar').hidden = false;
    });
    $('#updateBtn').addEventListener('click', () => location.reload());
  }

  // ---------- init ----------
  loadUnits();
  resetForm();
  refreshAll();
  updateOnline();
})();
