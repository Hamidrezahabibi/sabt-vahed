(() => {
  'use strict';

  const APP_VERSION = '6'; // keep equal to VERSION in sw.js
  const STORE_KEY = 'sabt-vahed:units:v1';
  const DEFAULT_CITY = { name: 'قم', province: 'قم' };
  const DEFAULT_CATEGORIES = [
    'سوپرمارکت و خواربار', 'میوه و تره‌بار', 'نانوایی', 'قنادی و شیرینی', 'سوهان و سوغات',
    'قصابی', 'مرغ و ماهی', 'لبنیات', 'آجیل و خشکبار', 'عطاری', 'دخانیات', 'رستوران و اغذیه', 'کافه',
    'پوشاک', 'کیف و کفش', 'پارچه‌فروشی', 'طلا و جواهر', 'لوازم خانگی', 'موبایل و لوازم جانبی',
    'کامپیوتر و لپ‌تاپ', 'لوازم‌التحریر', 'کتاب‌فروشی', 'اسباب‌بازی', 'لوازم آرایشی و بهداشتی',
    'داروخانه', 'عینک‌فروشی', 'ابزار و یراق', 'مصالح ساختمانی', 'کاشی و سرامیک', 'شیرآلات و تأسیسات',
    'رنگ‌فروشی', 'برق و روشنایی', 'لوازم یدکی خودرو', 'تعمیرگاه خودرو', 'لاستیک‌فروشی', 'کارواش',
    'مبلمان', 'فرش و موکت', 'پرده', 'ظروف و لوازم آشپزخانه', 'آرایشگاه', 'خیاطی', 'خشک‌شویی',
    'چاپ و تبلیغات', 'گل‌فروشی', 'بنکداری'
  ];
  const KINDS = {
    sms: { label: 'ارسال پیامک', icon: 'sms' },
    call: { label: 'تماس تلفنی', icon: 'call' },
    visit: { label: 'مراجعهٔ حضوری', icon: 'visit' },
  };
  const QUICK_FEEDBACK = [
    'پاسخ نداد', 'در دسترس نبود', 'استقبال کرد', 'نیاز به پیگیری مجدد',
    'قرار مراجعه گذاشته شد', 'عدم تمایل', 'پیامک ارسال شد',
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
  const searchKey = (s) => toEnDigits(cleanText(s))
    .replace(/[آأإ]/g, 'ا').replace(/ة/g, 'ه').replace(/ؤ/g, 'و')
    .replace(/[‌‏\s\-_.]/g, '').toLowerCase();
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const icon = (id, cls = '') => `<svg class="${cls}"><use href="#i-${id}"/></svg>`;
  const uniq = (arr) => Array.from(new Set(arr.filter(Boolean)));

  function normalizeMobile(raw) {
    let d = toEnDigits(raw).replace(/\D/g, '');
    if (d.startsWith('0098')) d = '0' + d.slice(4);
    else if (d.startsWith('98') && d.length === 12) d = '0' + d.slice(2);
    else if (d.startsWith('9') && d.length === 10) d = '0' + d;
    return d;
  }
  const isValidMobile = (m) => /^09\d{9}$/.test(m);

  const fmtShort = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const fmtLong = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtToday = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const fmtTime = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false });
  const safeFmt = (f, iso) => { try { return f.format(new Date(iso)); } catch { return ''; } };
  function todayText() {
    try {
      const parts = fmtToday.formatToParts(new Date());
      const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
      return `${get('weekday')}، ${get('day')} ${get('month')} ${get('year')}`;
    } catch { return ''; }
  }
  const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };

  const newId = () => (crypto.randomUUID ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

  // ---------- cities ----------
  const PROVINCES = (window.IRAN_CITIES || [[DEFAULT_CITY.province, [DEFAULT_CITY.name]]])
    .map(([prov, cities]) => ({ name: prov, key: searchKey(prov), cities: cities.map((c) => ({ name: c, key: searchKey(c) })) }));
  const provinceOf = new Map();
  PROVINCES.forEach((p) => p.cities.forEach((c) => { if (!provinceOf.has(c.name)) provinceOf.set(c.name, p.name); }));
  provinceOf.set(DEFAULT_CITY.name, DEFAULT_CITY.province);

  // ---------- storage ----------
  const state = {
    units: [], editingId: null, editFrom: null, viewingId: null, filter: 'all', query: '',
    formCity: { ...DEFAULT_CITY },
  };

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

  // ---------- toast / dialogs / busy ----------
  let toastTimer;
  function toast(msg, isError = false) {
    const el = $('#toast');
    $('#toastText').textContent = msg;
    $('#toastIcon use').setAttribute('href', isError ? '#i-alert' : '#i-check');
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
    $('#confirmIcon use').setAttribute('href', danger ? '#i-trash' : '#i-alert');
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
    const tabName = name === 'unit' ? 'list' : name; // unit details live under the list tab
    $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === tabName));
    if (name === 'list') renderList();
    if (name === 'export') renderStats();
    window.scrollTo({ top: 0 });
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

  // ---------- form ----------
  const form = $('#unitForm');
  const fields = {
    fullName: $('#fullName'),
    mobile: $('#mobile'),
    address: $('#address'),
    category: $('#category'),
  };

  // let the address box grow with its text
  const autoGrow = () => {
    fields.address.style.height = 'auto';
    const h = fields.address.scrollHeight; // 0 while the form is hidden
    fields.address.style.height = h ? `${Math.min(h, 160)}px` : '';
  };
  fields.address.addEventListener('input', autoGrow);

  function setError(name, msg) {
    const p = $(`[data-error-for="${name}"]`);
    if (p) p.textContent = msg || '';
    const field = p && p.closest('.field');
    if (field) field.classList.toggle('has-error', !!msg);
  }
  function clearErrors() { ['fullName', 'mobile', 'city', 'address', 'category', 'type'].forEach((n) => setError(n, '')); }

  function readForm() {
    const typeInput = form.querySelector('input[name="type"]:checked');
    return {
      fullName: cleanText(fields.fullName.value),
      mobile: normalizeMobile(fields.mobile.value),
      city: cleanText(state.formCity.name),
      province: cleanText(state.formCity.province),
      address: cleanText(fields.address.value),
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
    if (!data.city) fail('city', 'شهر را انتخاب کنید.');
    if (!data.address) fail('address', 'آدرس واحد را وارد کنید.');
    if (!data.category) fail('category', 'رسته شغلی را وارد کنید.');
    if (!data.type) fail('type', 'عمده یا خرده بودن را انتخاب کنید.');
    if (firstBad) {
      const el = fields[firstBad] || (firstBad === 'city' ? $('#cityBtn') : form.querySelector('input[name="type"]'));
      el.focus({ preventScroll: true });
      el.closest('.field').scrollIntoView({ block: 'center', behavior: 'smooth' });
      return false;
    }
    return true;
  }

  function setFormCity(name, province) {
    state.formCity = { name: cleanText(name), province: cleanText(province) };
    $('#cityValue').textContent = state.formCity.name || 'انتخاب شهر';
    $('#cityProvince').textContent = state.formCity.province ? `استان ${state.formCity.province}` : '';
    setError('city', '');
  }

  function fillForm(u) {
    fields.fullName.value = u.fullName;
    fields.mobile.value = u.mobile;
    fields.address.value = u.address || '';
    fields.category.value = u.category;
    setFormCity(u.city, u.province || provinceOf.get(u.city) || '');
    form.querySelectorAll('input[name="type"]').forEach((r) => { r.checked = r.value === u.type; });
    renderCategorySuggest();
    requestAnimationFrame(autoGrow);
  }

  function resetForm() {
    form.reset();
    setFormCity(DEFAULT_CITY.name, DEFAULT_CITY.province);
    clearErrors();
    renderCategorySuggest();
    autoGrow();
  }

  function setEditUi(unit) {
    const editing = !!unit;
    $('#formTitle').textContent = editing ? 'ویرایش واحد' : 'ثبت واحد جدید';
    $('#formSub').textContent = editing ? unit.fullName : 'اطلاعات واحد تازه‌تأسیس را وارد کنید';
    $('#editChip').hidden = !editing;
    $('#editActions').hidden = !editing;
    $('#submitLabel').textContent = editing ? 'ذخیره تغییرات' : 'ثبت واحد';
    $('#tabFormLabel').textContent = editing ? 'ویرایش' : 'ثبت واحد';
  }

  function enterEdit(id, from = null) {
    const u = state.units.find((x) => x.id === id);
    if (!u) return;
    state.editingId = id;
    state.editFrom = from;
    fillForm(u);
    clearErrors();
    setEditUi(u);
    showTab('form');
  }

  function exitEdit() {
    state.editingId = null;
    state.editFrom = null;
    setEditUi(null);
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
      const back = state.editFrom === 'unit' ? state.editingId : null;
      exitEdit();
      refreshAll();
      if (back) showUnit(back); else showTab('list');
    } else {
      const unit = { id: newId(), ...data, createdAt: now, updatedAt: now };
      state.units.push(unit);
      if (!saveUnits()) { state.units.pop(); return; }
      if (navigator.vibrate) navigator.vibrate(15);
      toast(`«${unit.fullName}» ثبت شد`);
      resetForm();
      refreshAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      fields.fullName.focus({ preventScroll: true });
    }
  });

  $('#cancelEditBtn').addEventListener('click', () => {
    const back = state.editFrom === 'unit' ? state.editingId : null;
    exitEdit();
    if (back) showUnit(back); else showTab('list');
  });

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
    if (state.viewingId === u.id) state.viewingId = null;
    exitEdit();
    refreshAll();
    showTab('list');
  });

  // Enter key moves to the next field instead of submitting early
  const order = [fields.fullName, fields.mobile, fields.address, fields.category];
  order.forEach((input, i) => {
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const next = order[i + 1];
      if (next) next.focus(); else input.blur();
    });
    input.addEventListener('input', () => setError(input.name, ''));
  });
  form.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', () => setError('type', '')));
  fields.mobile.addEventListener('blur', () => {
    const m = normalizeMobile(fields.mobile.value);
    if (m) fields.mobile.value = m;
  });

  // ---------- category suggestions ----------
  function usedValues(key) {
    const counts = new Map();
    state.units.forEach((u) => { if (u[key]) counts.set(u[key], (counts.get(u[key]) || 0) + 1); });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([v]) => v);
  }

  function renderCategorySuggest() {
    const q = searchKey(fields.category.value);
    const all = uniq([...usedValues('category'), ...DEFAULT_CATEGORIES]);
    const list = (q ? all.filter((c) => { const k = searchKey(c); return k.includes(q) && k !== q; }) : all).slice(0, 14);
    $('#categorySuggest').innerHTML = list
      .map((c) => `<button type="button" class="suggest__chip" data-value="${escapeHtml(c)}">${escapeHtml(c)}</button>`)
      .join('');
    $('#categorySuggest').scrollLeft = 0;
  }
  fields.category.addEventListener('input', renderCategorySuggest);
  $('#categorySuggest').addEventListener('click', (e) => {
    const chip = e.target.closest('.suggest__chip');
    if (!chip) return;
    fields.category.value = chip.dataset.value;
    setError('category', '');
    renderCategorySuggest();
  });

  // ---------- city picker ----------
  const citySheet = $('#citySheet');
  const citySearch = $('#citySearch');

  function cityOptionHtml(name, province, withProvince) {
    const sel = state.formCity.name === name && (!state.formCity.province || state.formCity.province === province);
    return `<button type="button" class="city-opt${sel ? ' is-selected' : ''}" data-city="${escapeHtml(name)}" data-province="${escapeHtml(province)}">
      <span class="city-opt__name">${escapeHtml(name)}${withProvince ? `<small>استان ${escapeHtml(province)}</small>` : ''}</span>
      ${icon('check', 'tick')}
    </button>`;
  }

  function renderCityQuick() {
    const recent = usedValues('city').filter((c) => c !== DEFAULT_CITY.name).slice(0, 5);
    const chips = [DEFAULT_CITY.name, ...recent].map((name) => {
      const prov = name === DEFAULT_CITY.name ? DEFAULT_CITY.province : (provinceOf.get(name) || '');
      const sel = state.formCity.name === name;
      return `<button type="button" class="quick-chip${sel ? ' is-selected' : ''}" data-city="${escapeHtml(name)}" data-province="${escapeHtml(prov)}">${icon('pin')}${escapeHtml(name)}</button>`;
    });
    $('#cityQuick').innerHTML = chips.join('');
  }

  function renderCityOptions() {
    const raw = cleanText(citySearch.value);
    const q = searchKey(raw);
    let html = '';
    let exact = false;
    let shown = 0;
    PROVINCES.forEach((p) => {
      let cities = p.cities;
      if (q) {
        cities = p.key.includes(q) ? p.cities : p.cities.filter((c) => c.key.includes(q));
        if (cities.some((c) => c.key === q)) exact = true;
      }
      if (!cities.length) return;
      shown += cities.length;
      html += `<div class="prov"><div class="prov__label">استان ${escapeHtml(p.name)} <b>${toFaDigits(cities.length)} شهر</b></div>`
        + cities.map((c) => cityOptionHtml(c.name, p.name, false)).join('') + '</div>';
    });
    let custom = '';
    if (q && !exact) {
      custom = `<button type="button" class="city-opt city-opt--custom" data-city="${escapeHtml(raw)}" data-province="">${icon('plus')}ثبت «${escapeHtml(raw)}» به‌عنوان شهر</button>`;
    }
    if (!shown && !custom) html = '<p class="sheet__empty">شهری پیدا نشد.</p>';
    $('#cityOptions').innerHTML = custom + html;
  }

  function openCityPicker() {
    citySearch.value = '';
    renderCityQuick();
    renderCityOptions();
    citySheet.showModal();
    const list = $('#cityOptions');
    list.scrollTop = 0;
    // bring the selected city into view
    const sel = list.querySelector('.city-opt.is-selected');
    if (sel && state.formCity.name !== DEFAULT_CITY.name) sel.scrollIntoView({ block: 'center' });
  }

  function chooseCity(btn) {
    setFormCity(btn.dataset.city, btn.dataset.province || provinceOf.get(btn.dataset.city) || '');
    citySheet.close();
    $('#cityBtn').focus({ preventScroll: true });
  }

  $('#cityBtn').addEventListener('click', openCityPicker);
  $('#citySheetClose').addEventListener('click', () => citySheet.close());
  citySheet.addEventListener('click', (e) => { if (e.target === citySheet) citySheet.close(); });
  citySearch.addEventListener('input', () => { renderCityOptions(); $('#cityOptions').scrollTop = 0; });
  citySearch.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const first = $('#cityOptions .city-opt:not(.city-opt--custom)') || $('#cityOptions .city-opt');
    if (first && cleanText(citySearch.value)) chooseCity(first);
  });
  $('#cityOptions').addEventListener('click', (e) => { const b = e.target.closest('.city-opt'); if (b) chooseCity(b); });
  $('#cityQuick').addEventListener('click', (e) => { const b = e.target.closest('.quick-chip'); if (b) chooseCity(b); });

  // ---------- list ----------
  function filteredUnits() {
    const q = searchKey(state.query);
    return state.units
      .filter((u) => state.filter === 'all' || u.type === state.filter)
      .filter((u) => !q || [u.fullName, u.mobile, u.city, u.address, u.category, u.province,
        ...(u.activities || []).map((a) => a.feedback)].some((v) => v && searchKey(v).includes(q)))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  function dayLabel(iso) {
    const now = new Date();
    const yest = new Date(now); yest.setDate(now.getDate() - 1);
    const k = dayKey(iso);
    if (k === dayKey(now)) return 'امروز';
    if (k === dayKey(yest)) return 'دیروز';
    return safeFmt(fmtLong, iso);
  }

  const sortedActs = (u) => (u.activities || []).slice().sort((a, b) => (a.at || '').localeCompare(b.at || ''));
  function followChip(u) {
    const acts = sortedActs(u);
    if (!acts.length) return '';
    const last = KINDS[acts[acts.length - 1].kind] || KINDS.call;
    return `<span class="unit__follow">${icon(last.icon)}${toFaDigits(acts.length)} پیگیری</span>`;
  }

  function unitHtml(u) {
    const wholesale = u.type === 'عمده';
    const letter = Array.from(u.fullName || '؟')[0];
    return `<button type="button" class="unit ${wholesale ? 'unit--wholesale' : 'unit--retail'}" data-id="${escapeHtml(u.id)}">
      <span class="unit__avatar">${escapeHtml(letter)}</span>
      <span class="unit__body">
        <span class="unit__row"><span class="unit__name">${escapeHtml(u.fullName)}</span>
          <span class="badge ${wholesale ? 'badge--wholesale' : 'badge--retail'}">${escapeHtml(u.type)}</span></span>
        <span class="unit__meta">${escapeHtml(u.category)} · ${escapeHtml(u.city)}</span>
        ${u.address ? `<span class="unit__addr">${escapeHtml(u.address)}</span>` : ''}
        <span class="unit__foot">
          <span class="unit__phone">${toFaDigits(escapeHtml(u.mobile))}</span>
          ${followChip(u)}
        </span>
      </span>
      ${icon('chevron-left', 'unit__go')}
    </button>`;
  }

  function renderList() {
    const list = filteredUnits();
    let html = '';
    let lastKey = null;
    const groups = [];
    list.forEach((u) => {
      const k = dayKey(u.createdAt);
      if (k !== lastKey) { groups.push({ label: dayLabel(u.createdAt), items: [] }); lastKey = k; }
      groups[groups.length - 1].items.push(u);
    });
    groups.forEach((g) => {
      html += `<div class="group-label">${escapeHtml(g.label)} <b>${toFaDigits(g.items.length)} واحد</b></div>`;
      html += g.items.map(unitHtml).join('');
    });
    $('#unitList').innerHTML = html;

    const total = state.units.length;
    $('#emptyState').hidden = list.length > 0;
    $('#emptyTitle').textContent = total === 0 ? 'هنوز واحدی ثبت نشده' : 'نتیجه‌ای پیدا نشد';
    $('#emptyText').textContent = total === 0 ? 'از بخش «ثبت واحد» اولین واحد را اضافه کنید.' : 'عبارت جستجو یا فیلتر را تغییر دهید.';
  }

  $('#unitList').addEventListener('click', (e) => {
    const card = e.target.closest('.unit');
    if (card) openUnit(card.dataset.id);
  });
  $('#searchInput').addEventListener('input', (e) => { state.query = e.target.value; renderList(); });
  $('#filterChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-filter__btn');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    $$('.seg-filter__btn').forEach((c) => c.classList.toggle('is-active', c === btn));
    renderList();
  });

  // ---------- unit details & follow-ups ----------
  const currentUnit = () => state.units.find((x) => x.id === state.viewingId);
  const whenText = (iso) => `${dayLabel(iso)}، ساعت ${safeFmt(fmtTime, iso)}`;

  function showUnit(id) {
    state.viewingId = id;
    if (!currentUnit()) { showTab('list'); return; }
    renderUnitDetail();
    showTab('unit');
  }
  function openUnit(id) {
    showUnit(id);
    try { history.pushState({ view: 'unit' }, ''); } catch { /* ignore */ }
  }
  window.addEventListener('popstate', () => { if (currentTab === 'unit') showTab('list'); });
  $('#unitBackBtn').addEventListener('click', () => {
    if (history.state && history.state.view === 'unit') history.back(); else showTab('list');
  });

  function actHtml(a) {
    const k = KINDS[a.kind] || KINDS.call;
    return `<button type="button" class="act act--${escapeHtml(a.kind)}" data-act="${escapeHtml(a.id)}">
      <span class="act__icon">${icon(k.icon)}</span>
      <span class="act__body">
        <span class="act__top"><span class="act__kind">${k.label}</span><span class="act__time">${escapeHtml(whenText(a.at))}</span></span>
        <span class="act__text${a.feedback ? '' : ' act__text--empty'}">${a.feedback ? escapeHtml(a.feedback) : 'بدون توضیح'}</span>
      </span>
    </button>`;
  }

  function renderUnitDetail() {
    const u = currentUnit();
    if (!u) return;
    const wholesale = u.type === 'عمده';
    $('#view-unit .ud').className = `card ud ${wholesale ? 'ud--wholesale' : 'ud--retail'}`;
    $('#udAvatar').textContent = Array.from(u.fullName || '؟')[0];
    $('#udName').textContent = u.fullName;
    const badge = $('#udType');
    badge.textContent = u.type;
    badge.className = `badge ${wholesale ? 'badge--wholesale' : 'badge--retail'}`;
    $('#udMobile').textContent = toFaDigits(u.mobile);
    $('#udCity').textContent = u.province && u.province !== u.city ? `${u.city} (استان ${u.province})` : u.city;
    $('#udAddress').textContent = u.address || '—';
    $('#udCategory').textContent = u.category;
    $('#udDate').textContent = safeFmt(fmtLong, u.createdAt);
    $('#udCall').href = `tel:${u.mobile}`;
    $('#udSms').href = `sms:${u.mobile}`;
    const acts = sortedActs(u).reverse(); // newest first
    $('#udActCount').textContent = acts.length ? `(${toFaDigits(acts.length)})` : '';
    $('#activityList').innerHTML = acts.map(actHtml).join('');
    $('#activityEmpty').hidden = acts.length > 0;
  }

  $('#udEdit').addEventListener('click', () => { if (state.viewingId) enterEdit(state.viewingId, 'unit'); });
  // After opening the dialer / SMS app, have the follow-up form ready for when the user comes back.
  $('#udCall').addEventListener('click', () => setTimeout(() => openActivitySheet({ kind: 'call' }), 700));
  $('#udSms').addEventListener('click', () => setTimeout(() => openActivitySheet({ kind: 'sms' }), 700));
  $('#addActivityBtn').addEventListener('click', () => openActivitySheet());
  $('#activityList').addEventListener('click', (e) => {
    const b = e.target.closest('.act');
    if (b) openActivitySheet({ actId: b.dataset.act });
  });

  const actSheet = $('#activitySheet');
  const actForm = $('#activityForm');
  const actFeedback = $('#actFeedback');
  let actEditing = null;

  const growFeedback = () => {
    actFeedback.style.height = 'auto';
    const h = actFeedback.scrollHeight;
    actFeedback.style.height = h ? `${Math.min(h, 200)}px` : '';
  };
  actFeedback.addEventListener('input', growFeedback);

  $('#feedbackChips').innerHTML = QUICK_FEEDBACK
    .map((t) => `<button type="button" class="suggest__chip" data-value="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('');
  $('#feedbackChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.suggest__chip');
    if (!chip) return;
    const cur = actFeedback.value.trim();
    if (!cur.includes(chip.dataset.value)) actFeedback.value = cur ? `${cur}، ${chip.dataset.value}` : chip.dataset.value;
    growFeedback();
  });

  function openActivitySheet({ kind = null, actId = null } = {}) {
    const u = currentUnit();
    if (!u || actSheet.open) return;
    const a = actId ? (u.activities || []).find((x) => x.id === actId) : null;
    actEditing = a ? a.id : null;
    actForm.reset();
    setError('kind', '');
    const chosen = a ? a.kind : kind;
    actForm.querySelectorAll('input[name="kind"]').forEach((r) => { r.checked = r.value === chosen; });
    actFeedback.value = a ? (a.feedback || '') : '';
    $('#actTitle').textContent = a ? 'ویرایش پیگیری' : 'ثبت پیگیری';
    $('#actSub').textContent = `${u.fullName} · ${toFaDigits(u.mobile)}`;
    $('#actSubmitLabel').textContent = a ? 'ذخیرهٔ تغییرات' : 'ذخیرهٔ پیگیری';
    $('#actDeleteBtn').hidden = !a;
    $('#actTime').textContent = a ? `ثبت‌شده: ${whenText(a.at)}` : 'زمان ثبت: همین الان (خودکار)';
    actSheet.showModal();
    growFeedback();
  }

  $('#actCloseBtn').addEventListener('click', () => actSheet.close());
  actSheet.addEventListener('click', (e) => { if (e.target === actSheet) actSheet.close(); });
  actForm.querySelectorAll('input[name="kind"]').forEach((r) => r.addEventListener('change', () => setError('kind', '')));

  actForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const u = currentUnit();
    if (!u) return;
    const kindInput = actForm.querySelector('input[name="kind"]:checked');
    if (!kindInput) { setError('kind', 'نوع پیگیری را انتخاب کنید.'); return; }
    const feedback = cleanText(actFeedback.value);
    const now = new Date().toISOString();
    const prevActs = u.activities || [];
    const prevUpdated = u.updatedAt;
    u.activities = actEditing
      ? prevActs.map((a) => (a.id === actEditing ? { ...a, kind: kindInput.value, feedback, updatedAt: now } : a))
      : [...prevActs, { id: newId(), kind: kindInput.value, at: now, feedback, createdAt: now, updatedAt: now }];
    u.updatedAt = now;
    if (!saveUnits()) { u.activities = prevActs; u.updatedAt = prevUpdated; return; }
    const wasEdit = !!actEditing;
    actSheet.close();
    if (navigator.vibrate) navigator.vibrate(15);
    toast(wasEdit ? 'پیگیری ویرایش شد' : 'پیگیری ثبت شد');
    refreshAll();
  });

  $('#actDeleteBtn').addEventListener('click', async () => {
    const u = currentUnit();
    if (!u || !actEditing) return;
    const ok = await confirmBox({ title: 'حذف پیگیری', text: 'این پیگیری برای همیشه حذف شود؟', okText: 'حذف', danger: true });
    if (!ok) return;
    const prev = u.activities || [];
    u.activities = prev.filter((a) => a.id !== actEditing);
    if (!saveUnits()) { u.activities = prev; return; }
    actSheet.close();
    toast('پیگیری حذف شد');
    refreshAll();
  });

  // ---------- header / stats ----------
  function counts() {
    const total = state.units.length;
    const wholesale = state.units.filter((u) => u.type === 'عمده').length;
    const todayK = dayKey(new Date());
    const today = state.units.filter((u) => dayKey(u.createdAt) === todayK).length;
    const follow = state.units.reduce((n, u) => n + (u.activities || []).length, 0);
    return { total, wholesale, retail: total - wholesale, today, follow };
  }

  function renderHeader() {
    const c = counts();
    $('#todayLabel').textContent = todayText();
    $('#heroToday').textContent = toFaDigits(c.today);
    $('#heroTotal').textContent = toFaDigits(c.total);
    $('#countAll').textContent = toFaDigits(c.total);
    $('#countRetail').textContent = toFaDigits(c.retail);
    $('#countWholesale').textContent = toFaDigits(c.wholesale);
  }

  function renderStats() {
    const c = counts();
    $('#statTotal').textContent = toFaDigits(c.total);
    $('#statRetail').textContent = toFaDigits(c.retail);
    $('#statWholesale').textContent = toFaDigits(c.wholesale);
    $('#statFollow').textContent = toFaDigits(c.follow);
    const r = c.total ? (c.retail / c.total) * 100 : 0;
    const w = c.total ? 100 - r : 0;
    $('#splitRetail').style.width = `${r}%`;
    $('#splitWholesale').style.width = `${w}%`;
    $('#splitRetail').hidden = !c.retail;
    $('#splitWholesale').hidden = !c.wholesale;
  }

  function refreshAll() {
    renderHeader();
    renderStats();
    renderCategorySuggest();
    if (currentTab === 'list') renderList();
    if (currentTab === 'unit') renderUnitDetail();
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
    await new Promise((r) => setTimeout(r, 50)); // let the spinner paint
    try {
      const units = exportUnitsSorted();
      const stamp = window.UnitExport.fileStamp();
      if (kind === 'pdf') {
        offerFile(await window.UnitExport.buildPdf(units), `vahedha-${stamp}.pdf`);
      } else {
        offerFile(window.UnitExport.buildXlsx(units), `vahedha-${stamp}.xlsx`);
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
      .map((u) => {
        const city = cleanText(u.city) || DEFAULT_CITY.name;
        return {
          id: String(u.id || newId()),
          fullName: cleanText(u.fullName),
          mobile: normalizeMobile(u.mobile),
          city,
          province: cleanText(u.province) || provinceOf.get(city) || '',
          address: cleanText(u.address),
          category: cleanText(u.category),
          type: u.type === 'عمده' ? 'عمده' : 'خرده',
          activities: (Array.isArray(u.activities) ? u.activities : [])
            .filter((a) => a && KINDS[a.kind])
            .map((a) => {
              const at = a.at || a.createdAt || new Date().toISOString();
              return { id: String(a.id || newId()), kind: a.kind, at, feedback: cleanText(a.feedback), createdAt: a.createdAt || at, updatedAt: a.updatedAt || at };
            }),
          createdAt: u.createdAt || new Date().toISOString(),
          updatedAt: u.updatedAt || u.createdAt || new Date().toISOString(),
        };
      });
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

  $('#appVersion').textContent = toFaDigits(APP_VERSION);

  // a half-filled form should not be wiped by an automatic reload
  const formIsBlank = () => !state.editingId
    && !fields.fullName.value.trim() && !fields.mobile.value.trim()
    && !fields.address.value.trim() && !fields.category.value.trim()
    && !($('#activitySheet').open && $('#actFeedback').value.trim());

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    const regPromise = navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .catch((err) => { console.warn('SW registration failed', err); return null; });

    // A newly activated worker announces its version. Pages loaded from the network are
    // usually already that version; only an out-of-date page needs to reload.
    navigator.serviceWorker.addEventListener('message', (e) => {
      const msg = e.data || {};
      if (msg.type !== 'sw-activated' || msg.version === APP_VERSION || !hadController || reloading) return;
      if (formIsBlank()) { reloading = true; location.reload(); } else { $('#updateBar').hidden = false; }
    });
    $('#updateBtn').addEventListener('click', () => location.reload());

    // look for a new version whenever the app comes back to the foreground
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') regPromise.then((reg) => reg && reg.update().catch(() => {}));
    });

    $('#checkUpdateBtn').addEventListener('click', async () => {
      if (!navigator.onLine) { toast('برای بررسی به‌روزرسانی به اینترنت وصل شوید.', true); return; }
      const reg = await regPromise;
      if (!reg) { location.reload(); return; }
      setBusy(true, 'در حال بررسی نسخهٔ جدید…');
      try {
        await reg.update();
        const incoming = reg.installing || reg.waiting;
        if (!incoming) { setBusy(false); toast('برنامه به‌روز است'); return; }
        // the new worker activates itself and the page reloads on controllerchange
        setTimeout(() => location.reload(), 8000);
      } catch {
        setBusy(false);
        toast('بررسی به‌روزرسانی انجام نشد.', true);
      }
    });
  } else {
    $('#checkUpdateBtn').hidden = true;
  }

  // ---------- init ----------
  loadUnits();
  resetForm();
  refreshAll();
  updateOnline();
})();
