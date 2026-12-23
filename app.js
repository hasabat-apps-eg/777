/* حسابات 777 - app */
(function () {
  'use strict';

  var KEY = 'hasabat_hallaaq_v1';
  var META_KEY = 'hasabat_hallaaq_meta';
  var DEFAULT_TYPES = ['إيجار', 'عمالة', 'كهربا', 'مياه', 'أدوات ومستلزمات', 'صيانة معدات', 'أخرى'];
  var MONTHLY_TYPES = ['إيجار', 'عمالة'];
  var QUICK_PRICES = [50, 60, 70, 80, 100];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  /* ---------------- state ---------------- */
  function blank() { return { income: [], expenses: [], types: DEFAULT_TYPES.slice(), seq: 1, payments: [], sheet: { name: '', start: '' } }; }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return blank();
      s.income = Array.isArray(s.income) ? s.income : [];
      s.expenses = Array.isArray(s.expenses) ? s.expenses : [];
      s.types = Array.isArray(s.types) && s.types.length ? s.types : DEFAULT_TYPES.slice();
      s.seq = typeof s.seq === 'number' ? s.seq : 1;
      s.payments = Array.isArray(s.payments) ? s.payments : [];
      s.sheet = (s.sheet && typeof s.sheet === 'object') ? s.sheet : {};
      return s;
    } catch (e) { return blank(); }
  }
  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('مش قادر يحفظ، المساحة مليانة'); } }
  function uid() { state.seq = (state.seq || 1) + 1; return 'h' + Date.now().toString(36) + state.seq; }
  function readMeta() { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function writeMeta(m) { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {} }

  /* ---------------- helpers ---------------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return iso(new Date()); }
  function dmy(s) { if (!s) return ''; var p = String(s).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; }
  function money(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num0(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 0 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sum(a, f) { var t = 0; for (var i = 0; i < a.length; i++) t += f(a[i]) || 0; return t; }
  function incomeOf(list) { return sum(list, function (e) { return e.total || 0; }); }
  function expenseOf(list) { return sum(list, function (e) { return e.amount || 0; }); }
  function headsOf(list) { return sum(list, function (e) { return e.heads || 0; }); }
  function periodStart(p) {
    var d = new Date();
    if (p === 'day') return today();
    if (p === 'week') return iso(new Date(d.getTime() - 6 * 86400000));
    if (p === 'month') return iso(new Date(d.getFullYear(), d.getMonth(), 1));
    if (p === 'year') return iso(new Date(d.getFullYear(), 0, 1));
    return '0000-00-00';
  }
  function periodLabel(p) {
    var d = new Date();
    if (p === 'day') return 'النهارده ' + dmy(today());
    if (p === 'week') return 'آخر ٧ أيام';
    if (p === 'month') return MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    return 'كل الفترات';
  }
  function inPeriod(dateStr, p) { return p === 'all' ? true : (dateStr >= periodStart(p) && dateStr <= today()); }
  function monthKey(d) { return String(d).slice(0, 7); }
  function totalsFor(p) {
    var inc = incomeOf(state.income.filter(function (e) { return inPeriod(e.date, p); }));
    var exp = expenseOf(state.expenses.filter(function (e) { return inPeriod(e.date, p); }));
    return { income: inc, exp: exp, profit: inc - exp, heads: headsOf(state.income.filter(function (e) { return inPeriod(e.date, p); })) };
  }
  function monthTypeTotal(type) {
    var ym = monthKey(today());
    return sum(state.expenses.filter(function (e) { return e.type === type && monthKey(e.date) === ym; }), function (e) { return e.amount; });
  }
  function daysSince(isoStr) {
    if (!isoStr) return 999;
    return Math.round((new Date(today() + 'T00:00:00') - new Date(isoStr + 'T00:00:00')) / 86400000);
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ---------------- nav ---------------- */
  var VIEWS = ['home', 'ops', 'reports', 'more', 'debt', 'statement', 'sheets', 'sheetview'];
  function show(v) {
    if (VIEWS.indexOf(v) === -1) v = 'home';
    VIEWS.forEach(function (x) { var el = document.getElementById('view-' + x); if (el) el.hidden = (x !== v); });
    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === v); });
    window.scrollTo(0, 0);
    render();
  }

  /* ---------------- rows ---------------- */
  function opRow(item) {
    var k = item.kind, e = item.e;
    var isIncome = k === 'income';
    var name = isIncome ? (e.heads ? e.heads + ' حلاقة' : 'دخل') : e.type;
    var sub = dmy(e.date);
    if (isIncome && e.heads) sub += ' · ' + e.heads + ' × ' + money(e.price);
    if (!isIncome && e.monthly) sub += ' · شهري';
    if (e.note) sub += ' · ' + esc(e.note);
    return '<div class="op" data-id="' + esc(e.id) + '" data-kind="' + k + '">' +
      '<div class="op-ico ' + (isIncome ? 'sales' : 'expenses') + '">' + (isIncome ? '↑' : '↓') + '</div>' +
      '<div class="op-main"><div class="op-name">' + esc(name) + (e.monthly ? '<span class="tag">شهري</span>' : '') + '</div>' +
      '<div class="op-sub">' + sub + '</div></div>' +
      '<div class="op-amt ' + (isIncome ? 'in' : 'out') + '">' + (isIncome ? '+' : '−') + money(isIncome ? e.total : e.amount) + '</div>' +
      '<button class="op-del" data-del="' + esc(e.id) + '" data-kind="' + k + '" aria-label="امسح">✕</button>' +
      '</div>';
  }
  function allOps() {
    var out = [];
    state.income.forEach(function (e) { out.push({ kind: 'income', e: e }); });
    state.expenses.forEach(function (e) { out.push({ kind: 'expenses', e: e }); });
    out.sort(function (a, b) {
      if (a.e.date === b.e.date) return String(a.e.id) < String(b.e.id) ? 1 : -1;
      return a.e.date < b.e.date ? 1 : -1;
    });
    return out;
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    var d = new Date();
    var mon = totalsFor('month');
    var day = totalsFor('day');
    $('#date-chip').textContent = 'اليوم ' + dmy(today());
    $('#topbar-sub').textContent = MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    $('#home-balance').textContent = money(mon.profit);
    $('#home-income').textContent = money(mon.income);
    $('#home-exp').textContent = money(mon.exp);
    $('#home-heads').textContent = mon.heads;
    $('#home-today-date').textContent = dmy(today());
    $('#home-today-income').textContent = money(day.income);
    $('#home-today-exp').textContent = money(day.exp);
    $('#home-today-profit').textContent = money(day.profit);
    $('#home-month-label').textContent = MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    $('#home-month-income').textContent = money(mon.income);
    $('#home-month-exp').textContent = money(mon.exp);
    $('#home-month-profit').textContent = money(mon.profit);
    var rent = monthTypeTotal('إيجار'), wages = monthTypeTotal('عمالة');
    $('#home-rent').textContent = money(rent);
    $('#home-wages').textContent = money(wages);
    $('#home-fixed').textContent = money(rent + wages);
    var owing = owingParties();
    $('#home-bal-credit-out').textContent = money(debtsTotalOut());
    var cs = cashSummary();
    var cashEl = $('#home-bal-cash');
    cashEl.textContent = money(cs.net);
    cashEl.className = cs.net < 0 ? 'neg' : '';
    $('#home-debt-out').textContent = money(debtsTotalOut());
    $('#home-debt-count').textContent = owing.length + ' عميل';
    var todayOps = allOps().filter(function (x) { return x.e.date === today(); }).slice(0, 6);
    $('#home-ops').innerHTML = todayOps.length ? todayOps.map(opRow).join('') : '<div class="empty">مفيش حركة النهارده. اضغط «دخل جديد» بعد أول حلاقة.</div>';
  }

  /* ---------------- ops ---------------- */
  var opsType = 'all', opsPeriod = 'all';
  function renderOps() {
    var list = allOps().filter(function (x) {
      if (opsType !== 'all' && x.kind !== opsType) return false;
      return inPeriod(x.e.date, opsPeriod);
    });
    var inc = sum(list.filter(function (x) { return x.kind === 'income'; }), function (x) { return x.e.total; });
    var exp = sum(list.filter(function (x) { return x.kind === 'expenses'; }), function (x) { return x.e.amount; });
    $('#ops-sum').textContent = list.length + ' عملية · دخل ' + money(inc) + ' · مصاريف ' + money(exp) + ' · المكسب ' + money(inc - exp);
    $('#ops-list').innerHTML = list.length ? list.map(opRow).join('') : '<div class="empty">مفيش عمليات في الفلتر ده.</div>';
  }

  /* ---------------- reports ---------------- */
  var repPeriod = 'month';
  function renderReports() {
    var t = totalsFor(repPeriod);
    $('#rep-label').textContent = periodLabel(repPeriod);
    $('#rep-profit').textContent = money(t.profit);
    $('#rep-income').textContent = money(t.income);
    $('#rep-exp').textContent = money(t.exp);
    $('#rep-heads').textContent = t.heads;
    var cnt = state.income.concat(state.expenses).filter(function (e) { return inPeriod(e.date, repPeriod); }).length;
    $('#rep-count').textContent = cnt;

    var bars = [];
    for (var i = 13; i >= 0; i--) {
      var dt = new Date(Date.now() - i * 86400000);
      var k = iso(dt);
      var v = sum(state.income.filter(function (e) { return e.date === k; }), function (e) { return e.total; });
      bars.push({ label: String(dt.getDate()), v: v });
    }
    var max = Math.max.apply(null, bars.map(function (b) { return b.v; }).concat([1]));
    $('#rep-bars').innerHTML = bars.map(function (b) {
      return '<div class="bar-wrap"><div class="bar" style="height:' + Math.max(3, Math.round(b.v / max * 100)) + '%" title="' + money(b.v) + '"></div><span class="bar-label">' + b.label + '</span></div>';
    }).join('');

    var byType = {};
    state.expenses.filter(function (e) { return inPeriod(e.date, repPeriod); }).forEach(function (e) {
      byType[e.type] = (byType[e.type] || 0) + (e.amount || 0);
    });
    var top = Object.keys(byType).map(function (k) { return { name: k, v: byType[k] }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 5);
    var tmax = top.length ? top[0].v : 1;
    $('#rep-top').innerHTML = top.length ? top.map(function (x) {
      return '<div class="top-row"><span class="nm">' + esc(x.name) + '</span><span class="bar-bg"><span class="bar-fill" style="width:' + Math.round(x.v / tmax * 100) + '%"></span></span><span class="val">' + money(x.v) + '</span></div>';
    }).join('') : '<div class="empty">مفيش مصاريف في الفترة دي.</div>';
  }
  function reportText() {
    var t = totalsFor(repPeriod);
    var L = [];
    L.push('حسابات 777');
    L.push('الفترة: ' + periodLabel(repPeriod));
    L.push('تاريخ التقرير: ' + dmy(today()));
    L.push('');
    L.push('الدخل: ' + money(t.income));
    L.push('عدد الحلاقات: ' + t.heads);
    L.push('المصاريف: ' + money(t.exp));
    L.push('المكسب: ' + money(t.profit));
    L.push('');
    L.push('مصاريف الشهر الثابتة:');
    L.push('  إيجار: ' + money(monthTypeTotal('إيجار')));
    L.push('  عمالة: ' + money(monthTypeTotal('عمالة')));
    return L.join('\n');
  }

  /* ---------------- more ---------------- */
  function renderMore() {
    $('#more-cats-count').textContent = state.types.length + ' تصنيف';
    var last = readMeta().lastBackup || '';
    $('#more-backup-status').textContent = last ? 'آخر نسخة ' + dmy(last) : 'لسه مفيش نسخة';
    var box = $('#backup-reminder');
    var hasData = (state.income.length + state.expenses.length) > 0;
    if (!hasData) { box.hidden = true; return; }
    box.hidden = false;
    var d = daysSince(last);
    if (!last) {
      box.className = 'card reminder';
      box.innerHTML = '<h2>خد نسخة احتياطية</h2><p>لسه معملتش ولا نسخة. لو التطبيق اتمسح أو الموبايل اتغير، شغل الشهر كله هيضيع. النسخة ملف بيتحفظ في ملفات الموبايل بتاعتك.</p><button class="btn" id="btn-backup-now">اعمل نسخة دلوقتي</button>';
    } else if (d >= 7) {
      box.className = 'card reminder';
      box.innerHTML = '<h2>بقالك ' + d + ' أيام من غير نسخة</h2><p>آخر نسخة كانت ' + dmy(last) + '. خد نسخة جديدة عشان لو التطبيق اتمسح تقدر ترجع البيانات.</p><button class="btn" id="btn-backup-now">اعمل نسخة دلوقتي</button>';
    } else {
      box.className = 'card reminder backup-ok';
      box.innerHTML = '<h2>النسخة الأخيرة ' + dmy(last) + '</h2><p>تمام، آخر نسخة قريبة. خد نسخة جديدة في آخر كل أسبوع.</p>';
    }
  }
  function openPanel(which) {
    var box = $('#more-panel');
    box.hidden = false;
    if (which === 'cats') {
      box.innerHTML = '<h3 class="panel-title">تصنيفات المصاريف</h3>' +
        state.types.map(function (t) {
          return '<div class="panel-row"><span class="grow">' + esc(t) + (MONTHLY_TYPES.indexOf(t) > -1 ? ' <span class="tag">شهري</span>' : '') + '</span><button class="btn btn-danger btn-sm" data-rm-cat="' + esc(t) + '">امسح</button></div>';
        }).join('') +
        '<div class="panel-row"><input id="new-cat" type="text" placeholder="تصنيف جديد" style="flex:1 1 auto;padding:9px 11px;border:1px solid var(--line);border-radius:10px;font:inherit"><button class="btn btn-primary btn-sm" id="add-cat">ضيف</button></div>';
    } else if (which === 'backup') {
      var lastB = readMeta().lastBackup || '';
      box.innerHTML = '<h3 class="panel-title">النسخ الاحتياطي</h3>' +
        '<p class="panel-note">النسخة الاحتياطية ملف بيتحفظ على جهازك إنت: على الآيفون في تطبيق «الملفات» (أو iCloud لو مفعّل)، وعلى الأندرويد في مجلد التنزيلات. الملف اسمه زي hasabat-777-' + today() + '.json.</p>' +
        '<p class="panel-note">دي مش مزامنة. مفيش حاجة بتروح لسيرفر، ومفيش حاجة بتنتقل لوحدها بين موبايلين. الملف هو اللي ينقلك من موبايل لموبايل، أو يرجعك لو التطبيق اتمسح.</p>' +
        '<p class="panel-note">آخر نسخة: ' + (lastB ? dmy(lastB) : 'لسه مفيش') + '</p>' +
        '<div class="panel-row"><button class="btn btn-primary btn-sm" id="btn-backup">نسخ احتياطي</button>' +
        '<button class="btn btn-ghost btn-sm" id="btn-restore">استعادة من ملف</button>' +
        '<input type="file" id="file-restore" accept="application/json,.json" hidden></div>' +
        '<p class="panel-note" style="margin-top:8px">الاستعادة بتستبدل اللي على الموبايل باللي في الملف، وهنسألك قبل ما نمسح.</p>' +
        '<div class="panel-row"><button class="btn btn-danger btn-sm" id="btn-wipe">مسح كل البيانات</button></div>';
    } else if (which === 'about') {
      box.innerHTML = '<h3 class="panel-title">عن التطبيق</h3>' +
        '<p class="panel-note">حسابات 777: دخل الحلاقات ومصاريف المحل، والمكسب بيطلع لوحده. البيانات محفوظة على الموبايل، والتطبيق شغال من غير نت بعد أول فتح.</p>' +
        '<p class="panel-note">المكسب = الدخل ناقص المصاريف. الإيجار والعمالة بيتسجلوا مرة واحدة كل شهر وبيتحسبوا على الشهر كله.</p>' +
        '<p class="panel-note">الإصدار ١.٠</p>';
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------------- form ---------------- */
  var draftKind = 'income', draftMode = 'calc';
  function openSheet(kind, entry) {
    var editing = !!entry;
    draftKind = kind;
    $('#f-id').value = editing ? entry.id : '';
    $('#sheet-title').textContent = editing ? 'تعديل العملية' : (kind === 'income' ? 'دخل جديد' : 'مصروف جديد');
    $('#wrap-income').hidden = kind !== 'income';
    $('#wrap-expense').hidden = kind !== 'expenses';
    $('#wrap-credit').hidden = kind !== 'income';

    $('#f-date').value = editing ? entry.date : today();
    $('#f-note').value = (editing && entry.note) ? entry.note : '';
    if (kind === 'income') {
      draftMode = (editing && entry.heads) ? 'calc' : (editing ? 'flat' : 'calc');
      $$('#f-mode button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === draftMode); });
      $('#wrap-heads').hidden = draftMode !== 'calc';
      $('#wrap-amount').hidden = draftMode !== 'flat';
      $('#f-heads').value = (editing && entry.heads) ? entry.heads : 1;
      $('#f-price').value = (editing && entry.price) ? entry.price : (state.lastPrice || 60);
      $('#f-amount').value = (editing && !entry.heads) ? entry.total : '';
      $('#f-credit').checked = editing ? !!entry.credit : false;
      $('#f-cust').value = (editing && entry.customer) ? entry.customer : '';
      $('#wrap-credit').hidden = false;
      $('#wrap-cust').hidden = !$('#f-credit').checked;
    } else {
      $('#f-type-exp').value = (editing && entry.type) ? entry.type : state.types[0];
      $('#f-exp-amount').value = (editing && entry.amount != null) ? entry.amount : '';
      $('#f-monthly').checked = editing ? !!entry.monthly : MONTHLY_TYPES.indexOf($('#f-type-exp').value) > -1;
    }
    $('#form-error').hidden = true;
    updateAmount();
    $('#sheet-backdrop').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() { $('#sheet-backdrop').hidden = true; document.body.style.overflow = ''; }
  function updateAmount() {
    var v = 0;
    if (draftKind === 'income') {
      v = draftMode === 'calc' ? (Number($('#f-heads').value) || 0) * (Number($('#f-price').value) || 0) : (Number($('#f-amount').value) || 0);
    } else {
      v = Number($('#f-exp-amount').value) || 0;
    }
    $('#f-total').textContent = money(v);
  }
  function formError(m) { var el = $('#form-error'); el.textContent = m; el.hidden = false; }

  function submitForm(ev) {
    ev.preventDefault();
    var id = $('#f-id').value;
    var date = $('#f-date').value || today();
    var note = $('#f-note').value.trim();
    if (draftKind === 'income') {
      var rec;
      if (draftMode === 'calc') {
        var heads = Number($('#f-heads').value);
        var price = Number($('#f-price').value);
        if (!isFinite(heads) || heads <= 0) { formError('اكتب عدد الحلاقات.'); return; }
        if (!isFinite(price) || price <= 0) { formError('اكتب سعر الحلاقة.'); return; }
        rec = { id: id || uid(), date: date, heads: heads, price: price, total: Math.round(heads * price * 100) / 100, note: note };
        state.lastPrice = price;
      } else {
        var amt = Number($('#f-amount').value);
        if (!isFinite(amt) || amt <= 0) { formError('اكتب المبلغ.'); return; }
        rec = { id: id || uid(), date: date, heads: 0, price: 0, total: Math.round(amt * 100) / 100, note: note };
      }
      if ($('#f-credit').checked) {
        var cust = $('#f-cust').value.trim();
        if (!cust) { formError('اكتب اسم العميل اللي عليه الحساب.'); return; }
        rec.credit = true;
        rec.customer = cust;
      }
      var list = state.income, idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i].id === rec.id) { idx = i; break; }
      if (idx >= 0) list[idx] = rec; else list.push(rec);
      save(); closeSheet(); render(); toast(idx >= 0 ? 'اتعدل' : 'الدخل اتحفظ');
      return;
    }

    var eAmt = Number($('#f-exp-amount').value);
    if (!isFinite(eAmt) || eAmt <= 0) { formError('اكتب مبلغ المصروف.'); return; }
    var type = $('#f-type-exp').value;
    var monthly = $('#f-monthly').checked || MONTHLY_TYPES.indexOf(type) > -1;
    var rec2 = { id: id || uid(), date: date, type: type, amount: Math.round(eAmt * 100) / 100, monthly: monthly, note: note };
    if (monthly) {
      var dup = state.expenses.filter(function (e) { return e.type === type && monthKey(e.date) === monthKey(date) && e.id !== rec2.id; });
      if (dup.length) {
        state.expenses = state.expenses.filter(function (e) { return dup.indexOf(e) === -1; });
        toast('الشهر ده كان متسجل، اتعدل');
      }
    }
    var l2 = state.expenses, j = -1;
    for (var k = 0; k < l2.length; k++) if (l2[k].id === rec2.id) { j = k; break; }
    if (j >= 0) l2[j] = rec2; else l2.push(rec2);
    save(); closeSheet(); render();
    toast(j >= 0 ? 'اتعدل' : 'المصروف اتحفظ');
  }

  function findEntry(kind, id) {
    var l = kind === 'income' ? state.income : state.expenses;
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return null;
  }
  var pendingDel = '';
  function askDelete(kind, id) {
    if (pendingDel !== id) { pendingDel = id; toast('اضغط ✕ تاني عشان تمسح'); return; }
    if (kind === 'income') state.income = state.income.filter(function (x) { return x.id !== id; });
    else state.expenses = state.expenses.filter(function (x) { return x.id !== id; });
    pendingDel = ''; save(); render(); toast('اتمسح');
  }

  /* ---------------- export / backup ---------------- */
  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function csvRow(a) { return a.map(csvCell).join(','); }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  }
  function exportCSV() {
    var L = [];
    L.push(csvRow(['حسابات 777']));
    L.push(csvRow(['تاريخ التصدير', dmy(today())]));
    L.push('');
    L.push(csvRow(['الدخل']));
    L.push(csvRow(['التاريخ', 'عدد الحلاقات', 'سعر الحلاقة', 'الإجمالي', 'ملاحظات']));
    state.income.forEach(function (e) { L.push(csvRow([dmy(e.date), e.heads || '', e.price || '', e.total, e.note || ''])); });
    L.push('');
    L.push(csvRow(['المصاريف']));
    L.push(csvRow(['التاريخ', 'التصنيف', 'المبلغ', 'شهري', 'ملاحظات']));
    state.expenses.forEach(function (e) { L.push(csvRow([dmy(e.date), e.type, e.amount, e.monthly ? 'نعم' : 'لا', e.note || ''])); });
    L.push('');
    L.push(csvRow(['الديون (آجل على العملاء)']));
    L.push(csvRow(['العميل', 'إجمالي الآجل', 'المدفوع', 'الباقي']));
    buildParties().forEach(function (p) { L.push(csvRow([p.name, p.credit, p.paid, p.balance])); });
    L.push(csvRow(['إجمالي اللي ليك', debtsTotalOut()]));
    L.push('');
    L.push(csvRow(['الدفعات']));
    L.push(csvRow(['التاريخ', 'العميل', 'المبلغ', 'ملاحظات']));
    (state.payments || []).forEach(function (pm) { L.push(csvRow([dmy(pm.date), pm.party || '', pm.amount, pm.note || ''])); });
    L.push('');
    L.push(csvRow(['الملخص']));
    ['day', 'week', 'month'].forEach(function (p) {
      var t = totalsFor(p);
      L.push(csvRow([periodLabel(p), t.income, t.exp, t.profit]));
    });
    download('hasabat-777-' + today() + '.csv', '\ufeff' + L.join('\r\n'), 'text/csv;charset=utf-8');
    toast('الملف اتحمّل');
  }
  function backup() {
    var name = 'hasabat-777-' + today() + '.json';
    download(name, JSON.stringify({ app: 'hasabat-777', version: 2, exported_at: new Date().toISOString(), data: state, closed: closedSheets }, null, 2), 'application/json');
    var m = readMeta(); m.lastBackup = today(); writeMeta(m);
    renderMore();
    toast('النسخة اتحمّلت: ' + name);
  }
  function restore(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var p = JSON.parse(String(r.result));
        var d = p && p.data ? p.data : p;
        if (!d || !Array.isArray(d.income) || !Array.isArray(d.expenses)) throw new Error('bad');
        var cnt = d.income.length + d.expenses.length;
        var closed = Array.isArray(p && p.closed) ? p.closed.filter(function (x) { return x && typeof x === 'object' && x.id; }) : null;
        var ccnt = closed ? (' و' + closed.length + ' شيت مقفول') : '';
        if (!window.confirm('هيتم استبدال كل البيانات اللي على الموبايل بالنسخة دي (' + cnt + ' عملية' + ccnt + '). نكمل؟')) return;
        state = { income: d.income, expenses: d.expenses, types: Array.isArray(d.types) && d.types.length ? d.types : DEFAULT_TYPES.slice(), seq: d.seq || 1, lastPrice: d.lastPrice, payments: Array.isArray(d.payments) ? d.payments : [], sheet: (d.sheet && typeof d.sheet === 'object') ? d.sheet : {} };
        save();
        if (closed) { closedSheets = closed; writeClosed(); }
        var mm = readMeta(); mm.lastRestore = today(); writeMeta(mm);
        render(); toast('البيانات رجعت من النسخة');
      } catch (e) { window.alert('الملف مش مقروء.'); }
    };
    r.readAsText(file);
  }


  /* ---------------- الديون: الأطراف والدفعات ---------------- */
  var NO_NAME = 'عميل بدون اسم';
  var openPartyKey = '', payKey = '', stmtKey = '', pendingPayDel = '';
  function pkey(name) { return String(name == null ? '' : name).trim(); }
  function plabel(k) { return k || NO_NAME; }
  function creditEntries() { return state.income.filter(function (e) { return !!e.credit; }); }
  function lineDesc(e) { return (e.heads ? e.heads + ' حلاقة × ' + money(e.price) : 'دخل'); }
  function buildParties() {
    var map = {}, order = [];
    function slot(k) {
      if (!map[k]) { map[k] = { key: k, name: plabel(k), credit: 0, paid: 0, entries: [], payments: [] }; order.push(k); }
      return map[k];
    }
    creditEntries().forEach(function (e) {
      var p = slot(pkey(e.customer));
      p.entries.push(e);
      p.credit += Number(e.total) || 0;
      if (e.settled) p.paid += Number(e.total) || 0;
    });
    (state.payments || []).forEach(function (pm) {
      var p = slot(pkey(pm.party));
      p.payments.push(pm);
      p.paid += Number(pm.amount) || 0;
    });
    return order.map(function (k) {
      var p = map[k];
      p.credit = Math.round(p.credit * 100) / 100;
      p.paid = Math.round(p.paid * 100) / 100;
      p.balance = Math.round((p.credit - p.paid) * 100) / 100;
      if (p.balance < 0) p.balance = 0;
      return p;
    });
  }
  function partyByKey(k) {
    var all = buildParties();
    for (var i = 0; i < all.length; i++) if (all[i].key === k) return all[i];
    return null;
  }
  function owingParties() {
    return buildParties().filter(function (p) { return p.balance > 0.004; })
      .sort(function (a, b) { if (b.balance !== a.balance) return b.balance - a.balance; return a.name < b.name ? -1 : 1; });
  }
  function settledParties() {
    return buildParties().filter(function (p) { return p.balance <= 0.004 && (p.payments.length || p.entries.length); })
      .sort(function (a, b) { return a.name < b.name ? -1 : 1; });
  }
  function debtsTotalOut() { return Math.round(sum(owingParties(), function (p) { return p.balance; }) * 100) / 100; }

  /* ---------------- الكاش في الإيد (من أول يوم) ---------------- */
  function cashSummary() {
    var cashIn = 0, cashOut = 0;
    state.income.forEach(function (e) {
      if (e.credit) { if (e.settled) cashIn += Number(e.total) || 0; }
      else cashIn += Number(e.total) || 0;
    });
    (state.payments || []).forEach(function (pm) { cashIn += Number(pm.amount) || 0; });
    state.expenses.forEach(function (e) { cashOut += Number(e.amount) || 0; });
    return { cashIn: cashIn, cashOut: cashOut, net: Math.round((cashIn - cashOut) * 100) / 100 };
  }
  function partyLines(p) {
    var lines = [];
    p.entries.forEach(function (e) {
      lines.push({ id: e.id, date: e.date, sort: String(e.date) + '1', text: lineDesc(e), credit: Number(e.total) || 0, payment: 0, settled: !!e.settled });
    });
    p.payments.forEach(function (pm) {
      lines.push({ id: pm.id, date: pm.date, sort: String(pm.date) + '2', text: 'دفعة' + (pm.note ? ' · ' + pm.note : ''), credit: 0, payment: Number(pm.amount) || 0, settled: false });
    });
    lines.sort(function (a, b) { return a.sort < b.sort ? -1 : (a.sort > b.sort ? 1 : 0); });
    return lines;
  }
  function linesHtml(p, withDel) {
    var ls = partyLines(p);
    if (!ls.length) return '<div class="empty">مفيش حركة على الحساب.</div>';
    return ls.map(function (l) {
      var val = l.payment ? ('−' + money(l.payment)) : ('+' + money(l.credit));
      return '<div class="stmt-line">' +
        '<span class="d">' + dmy(l.date) + '</span>' +
        '<span class="t">' + esc(l.text) + (l.settled ? ' <span class="tag">مسددة</span>' : '') + '</span>' +
        '<span class="v ' + (l.payment ? 'dr' : 'cr') + '">' + val + '</span>' +
        (withDel && l.payment ? '<button class="pay-del" data-del-pay="' + esc(l.id) + '" aria-label="امسح الدفعة">✕</button>' : '') +
        '</div>';
    }).join('');
  }

  function renderDebtOut() {
    var list = owingParties(), done = settledParties();
    $('#debt-title').textContent = 'الديون';
    $('#debt-sub').textContent = 'إجمالي اللي ليك عند الناس';
    $('#debt-total').textContent = money(debtsTotalOut());
    $('#debt-note').textContent = list.length ? (list.length + ' ' + 'عميل عليه فلوس' + (done.length ? ' · ' + done.length + ' مسددين' : '')) : 'مفيش ديون على حد.';
    $('#debt-list').innerHTML = list.length ? list.map(function (p) {
      return '<div class="party-row">' +
        '<div class="party-main" data-party="' + esc(p.key) + '">' +
          '<div class="party-name">' + esc(p.name) + '</div>' +
          '<div class="party-sub">آجل ' + money(p.credit) + ' · مدفوع ' + money(p.paid) + '</div>' +
        '</div>' +
        '<div class="party-amt">' + money(p.balance) + '</div>' +
        '<button class="btn-pay" data-pay="' + esc(p.key) + '">دفعة</button>' +
        '</div>';
    }).join('') : '<div class="empty">' + 'مفيش ديون على حد.' + '</div>';
    var card = $('#debt-settled-card');
    if (card) {
      card.hidden = !done.length;
      $('#debt-settled').innerHTML = done.map(function (p) {
        return '<div class="party-row">' +
          '<div class="party-main" data-party="' + esc(p.key) + '">' +
            '<div class="party-name">' + esc(p.name) + '</div>' +
            '<div class="party-sub">آجل ' + money(p.credit) + ' · مدفوع ' + money(p.paid) + '</div>' +
          '</div>' +
          '<div class="party-amt done">مسدد</div>' +
          '<button class="btn-pay" data-stmt="' + esc(p.key) + '">كشف</button>' +
          '</div>';
      }).join('');
    }
  }

  function openParty(key) {
    var p = partyByKey(key);
    if (!p) return;
    openPartyKey = key;
    $('#party-title').textContent = p.name;
    $('#party-credit').textContent = money(p.credit);
    $('#party-paid').textContent = money(p.paid);
    $('#party-balance').textContent = money(p.balance);
    $('#party-lines').innerHTML = linesHtml(p, true);
    $('#party-backdrop').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeParty() { $('#party-backdrop').hidden = true; document.body.style.overflow = ''; }

  function openPay(key) {
    var p = partyByKey(key);
    if (!p) return;
    payKey = key;
    $('#pay-who').textContent = p.name + ' · الباقي ' + money(p.balance);
    $('#pay-amount').value = p.balance > 0 ? p.balance : '';
    $('#pay-date').value = today();
    $('#pay-note').value = '';
    $('#pay-error').hidden = true;
    $('#pay-backdrop').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closePay() { $('#pay-backdrop').hidden = true; document.body.style.overflow = ''; }
  function submitPay(ev) {
    ev.preventDefault();
    var amt = Number($('#pay-amount').value);
    if (!isFinite(amt) || amt <= 0) { $('#pay-error').textContent = 'اكتب مبلغ الدفعة.'; $('#pay-error').hidden = false; return; }
    state.payments = state.payments || [];
    state.payments.push({ id: uid(), date: $('#pay-date').value || today(), party: payKey, amount: Math.round(amt * 100) / 100, note: $('#pay-note').value.trim() });
    save(); closePay();
    if (openPartyKey === payKey) openParty(payKey);
    render();
    toast('الدفعة اتسجلت');
  }
  function askDeletePayment(id) {
    if (pendingPayDel !== id) { pendingPayDel = id; toast('اضغط ✕ تاني عشان تمسح الدفعة'); return; }
    state.payments = (state.payments || []).filter(function (x) { return x.id !== id; });
    pendingPayDel = ''; save();
    if (openPartyKey) openParty(openPartyKey);
    render();
    toast('الدفعة اتمسحت');
  }

  function openStatement(key) {
    stmtKey = key;
    closeParty();
    show('statement');
    renderStatement();
  }
  function renderStatement() {
    var p = partyByKey(stmtKey);
    if (!p) {
      $('#stmt-name').textContent = '—';
      $('#stmt-lines').innerHTML = '<div class="empty">مفيش بيانات.</div>';
      return;
    }
    $('#stmt-name').textContent = p.name;
    $('#stmt-date').textContent = 'التاريخ ' + dmy(today());
    $('#stmt-lines').innerHTML = linesHtml(p, false);
    $('#stmt-credit').textContent = money(p.credit);
    $('#stmt-paid').textContent = money(p.paid);
    $('#stmt-due').textContent = money(p.balance);
    $('#stmt-due2').textContent = money(p.balance);
    $('#stmt-state').textContent = p.balance > 0 ? 'الباقي على العميل' : 'الحساب مسدد بالكامل';
    $('#stmt-foot').textContent = 'كشف حساب من التطبيق · ' + dmy(today());
  }
  function bindDebts() {
    document.addEventListener('click', function (ev) {
      var party = ev.target.closest('[data-party]');
      if (party) { openParty(party.getAttribute('data-party')); return; }
      var pay = ev.target.closest('[data-pay]');
      if (pay) { openPay(pay.getAttribute('data-pay')); return; }
      var stm = ev.target.closest('[data-stmt]');
      if (stm) { openStatement(stm.getAttribute('data-stmt')); return; }
      var delp = ev.target.closest('[data-del-pay]');
      if (delp) { askDeletePayment(delp.getAttribute('data-del-pay')); return; }
    });
    $('#party-close').addEventListener('click', closeParty);
    $('#party-pay').addEventListener('click', function () { closeParty(); openPay(openPartyKey); });
    $('#party-stmt').addEventListener('click', function () { openStatement(openPartyKey); });
    $('#pay-close').addEventListener('click', closePay);
    $('#pay-cancel').addEventListener('click', closePay);
    $('#pay-form').addEventListener('submit', submitPay);
    $('#pay-backdrop').addEventListener('click', function (ev) { if (ev.target === this) closePay(); });
    $('#party-backdrop').addEventListener('click', function (ev) { if (ev.target === this) closeParty(); });
    $('#stmt-back').addEventListener('click', function () { show('debt'); });
    $('#stmt-back2').addEventListener('click', function () { show('debt'); });
    $('#stmt-print').addEventListener('click', function () { window.print(); });
  }

  function renderDebt() { renderDebtOut(); }


  /* ---------------- إقفال الشيت والشيتات المقفولة ---------------- */
  var CLOSED_KEY = 'hasabat_hallaaq_closed_v1';
  var closedSheets = readClosed();
  var openSheetId = '';

  function readClosed() {
    try {
      var raw = localStorage.getItem(CLOSED_KEY);
      if (!raw) return [];
      var a = JSON.parse(raw);
      if (!Array.isArray(a)) return [];
      return a.filter(function (x) { return x && typeof x === 'object' && x.id; });
    } catch (e) { return []; }
  }
  function writeClosed() {
    try { localStorage.setItem(CLOSED_KEY, JSON.stringify(closedSheets)); }
    catch (e) { toast('مش قادر يحفظ الشيت المقفول، المساحة مليانة'); }
  }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function firstOpDate() {
    var ops = allOps();
    return ops.length ? ops[ops.length - 1].e.date : '';
  }
  function sheetStart() {
    if (state.sheet && state.sheet.start) return state.sheet.start;
    return firstOpDate() || today();
  }
  function sheetCounts() {
    return { income: state.income.length, expenses: state.expenses.length, payments: (state.payments || []).length };
  }
  function liveTotals() {
    var inc = r2(sum(state.income, function (e) { return e.total; }));
    var exp = r2(sum(state.expenses, function (e) { return e.amount; }));
    var t = {
      income: inc,
      exp: exp,
      heads: sum(state.income, function (e) { return e.heads || 0; }),
      creditOut: debtsTotalOut(),
      cash: cashSummary().net
    };
    t.net = r2(inc - exp);
    return t;
  }
  function partiesSnap() {
    return buildParties().filter(function (p) { return p.credit > 0 || p.paid > 0; })
      .map(function (p) { return { name: p.name, credit: p.credit, paid: p.paid, balance: p.balance }; });
  }
  function findClosed(id) {
    for (var i = 0; i < closedSheets.length; i++) if (closedSheets[i].id === id) return closedSheets[i];
    return null;
  }

  function openCloseSheet() {
    var c = sheetCounts();
    if (!(c.income + c.expenses)) { toast('الشيت فاضي، مفيش حاجة تتقفل'); return; }
    var t = liveTotals();
    $('#close-name').value = (state.sheet && state.sheet.name) || ('شيت ' + (closedSheets.length + 1));
    $('#close-from').textContent = dmy(sheetStart());
    $('#close-to').textContent = dmy(today());
    $('#close-income').textContent = money(t.income);
    $('#close-exp').textContent = money(t.exp);
    $('#close-credit-out').textContent = money(t.creditOut);
    $('#close-net').textContent = money(t.net);
    $('#close-cash').textContent = money(t.cash);
    var warn = $('#close-warn');
    if (t.creditOut > 0.004) {
      warn.hidden = false;
      warn.innerHTML = 'فيه آجل لسه مفتوح عند العملاء: ' + money(t.creditOut) +
        '. لما تقفل الشيت الحسابات دي بتتقفل معاه، وتفضل مقروءة جوه الشيت المقفول، والشيت الجديد بيبدأ من غيرها.';
    } else { warn.hidden = true; }
    $('#close-error').hidden = true;
    $('#close-backdrop').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeCloseSheet() {
    $('#close-backdrop').hidden = true;
    document.body.style.overflow = '';
  }
  function confirmCloseSheet() {
    var c = sheetCounts();
    if (!(c.income + c.expenses)) { closeCloseSheet(); toast('الشيت فاضي، مفيش حاجة تتقفل'); return; }
    var t = liveTotals();
    var name = ($('#close-name').value || '').trim() || ('شيت ' + (closedSheets.length + 1));
    var rec = {
      id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1000),
      name: name,
      from: sheetStart(),
      to: today(),
      closed_at: new Date().toISOString(),
      totals: t,
      counts: c,
      debts: { out: partiesSnap() },
      data: {
        income: state.income.slice(),
        expenses: state.expenses.slice(),
        payments: (state.payments || []).slice(),
        types: state.types.slice()
      }
    };
    closedSheets.unshift(rec);
    writeClosed();
    state = blank();
    state.sheet = { name: '', start: today() };
    save();
    closeCloseSheet();
    render();
    openSheetRecord(rec.id);
    toast('الشيت اتقفل واتحفظ');
  }

  function renderSheets() {
    var cur = $('#sheets-current');
    if (!cur) return;
    var c = sheetCounts();
    var n = c.income + c.expenses;
    var t = liveTotals();
    $('#sheets-current-count').textContent = n ? (n + ' عملية') : 'لسه مفيش عمليات';
    $('#sheets-current-from').textContent = dmy(sheetStart());
    $('#sheets-current-income').textContent = money(t.income);
    $('#sheets-current-exp').textContent = money(t.exp);
    $('#sheets-current-heads').textContent = t.heads;
    var netEl = $('#sheets-current-net');
    netEl.textContent = money(t.net);
    netEl.className = t.net < 0 ? 'neg' : '';
    $('#sheets-list').innerHTML = closedSheets.length ? closedSheets.map(sheetRow).join('')
      : '<div class="empty">مفيش شيتات مقفولة لسه. لما تقفل شيت، هتلاقيه هنا بأرقامه.</div>';
    var mc = $('#more-sheets-count');
    if (mc) mc.textContent = closedSheets.length ? (closedSheets.length + ' شيت') : 'لسه مفيش';
    var hf = $('#home-sheet-from');
    if (hf) hf.textContent = dmy(sheetStart());
  }
  function sheetRow(s) {
    var t = s.totals || {};
    var net = Number(t.net) || 0;
    return '<div class="sheet-row" data-sheet="' + esc(s.id) + '" role="button" tabindex="0">' +
      '<div class="sheet-row-main">' +
        '<div class="sheet-row-name">' + esc(s.name || 'شيت') + '</div>' +
        '<div class="sheet-row-sub">من ' + dmy(s.from) + ' إلى ' + dmy(s.to) + '</div>' +
      '</div>' +
      '<div class="sheet-row-net' + (net < 0 ? ' neg' : '') + '">' + money(net) + '</div>' +
      '</div>';
  }

  function openSheetRecord(id) { openSheetId = id; show('sheetview'); }

  function totalsHtml(t) {
    var rows = [
      ['دخل الشيت', t.income], ['مصاريف الشيت', t.exp], ['عدد الحلاقات', t.heads],
      ['آجل عند العملاء', t.creditOut], ['صافي الكاش', t.cash]
    ];
    return '<div class="card"><div class="card-head"><h2>أرقام الشيت</h2></div><div class="ro-tot">' +
      rows.map(function (r) { return '<div class="mini"><span>' + r[0] + '</span><b>' + money(r[1]) + '</b></div>'; }).join('') +
      '<div class="mini profit"><span>صافي الرصيد</span><b>' + money(t.net) + '</b></div>' +
      '</div></div>';
  }
  function recordOps(s) {
    var d = s.data || {};
    var out = [];
    ['income', 'expenses'].forEach(function (k) {
      (Array.isArray(d[k]) ? d[k] : []).forEach(function (e) { out.push({ kind: k, e: e }); });
    });
    out.sort(function (a, b) {
      if (a.e.date === b.e.date) return String(a.e.id) < String(b.e.id) ? 1 : -1;
      return a.e.date < b.e.date ? 1 : -1;
    });
    return out;
  }
  function sheetOpRow(item) {
    var k = item.kind, e = item.e, isIncome = k === 'income';
    var name = isIncome ? (e.heads ? e.heads + ' حلاقة' : 'دخل') : e.type;
    var sub = dmy(e.date);
    if (isIncome && e.heads) sub += ' · ' + e.heads + ' × ' + money(e.price);
    if (!isIncome && e.monthly) sub += ' · شهري';
    if (e.note) sub += ' · ' + esc(e.note);
    return '<div class="op-ro">' +
      '<div class="op-ico ' + (isIncome ? 'sales' : 'expenses') + '">' + (isIncome ? '↑' : '↓') + '</div>' +
      '<div class="op-txt"><div class="op-name">' + esc(name) + (isIncome && e.credit ? '<span class="tag credit">آجل</span>' : '') + '</div>' +
      '<div class="op-sub">' + sub + '</div></div>' +
      '<div class="op-amt ' + (isIncome ? 'in' : 'out') + '">' + (isIncome ? '+' : '−') + money(isIncome ? e.total : e.amount) + '</div>' +
      '</div>';
  }
  function debtsHtml(s) {
    var d = s.debts || {};
    var o = (Array.isArray(d.out) ? d.out : []).filter(function (p) { return p.balance > 0.004; });
    if (!o.length) {
      return '<div class="card"><div class="card-head"><h2>الآجل وقت الإقفال</h2></div>' +
        '<p class="panel-note" style="margin:0">مفيش آجل مفتوح وقت الإقفال. تمام.</p></div>';
    }
    return '<div class="card"><div class="card-head"><h2>الآجل وقت الإقفال</h2></div>' +
      '<div class="ro-sub">ليك عند الناس</div>' +
      o.map(function (p) {
        return '<div class="party-row">' +
          '<div class="op-txt"><div class="party-name">' + esc(p.name) + '</div>' +
          '<div class="party-sub">آجل ' + money(p.credit) + ' · مدفوع ' + money(p.paid) + '</div></div>' +
          '<div class="party-amt">' + money(p.balance) + '</div></div>';
      }).join('') + '</div>';
  }
  function renderSheetView() {
    var box = $('#sheetview-body');
    if (!box) return;
    var s = findClosed(openSheetId);
    if (!s) {
      $('#sheetview-title').textContent = 'شيت مقفول';
      box.innerHTML = '<div class="card"><div class="empty">مفيش بيانات للشيت ده.</div></div>';
      return;
    }
    var t = s.totals || {}, c = s.counts || {};
    var cnt = (c.income || 0) + (c.expenses || 0);
    $('#sheetview-title').textContent = s.name || 'شيت مقفول';
    var head = '<div class="card">' +
      '<div class="card-head"><h2>' + esc(s.name || 'شيت') + '</h2><span class="pill">مقفول</span></div>' +
      '<div class="balance-sub">من ' + dmy(s.from) + ' إلى ' + dmy(s.to) + ' · ' + cnt + ' عملية</div>' +
      '<div class="cash-row"><span>صافي الرصيد</span><b class="' + ((Number(t.net) || 0) < 0 ? 'neg' : '') + '">' + money(t.net) + '</b></div>' +
      '<p class="sheet-note">الشيت ده مقفول ومحفوظ. أرقامه مش بتتغير ومش بتأثر على الشيت الحالي.</p>' +
      '</div>';
    var ops = recordOps(s);
    var opsHtml = '<div class="card"><div class="card-head"><h2>عمليات الشيت</h2></div>' +
      (ops.length ? ops.map(sheetOpRow).join('') : '<div class="empty">مفيش عمليات.</div>') + '</div>';
    box.innerHTML = head + totalsHtml(t) + opsHtml + debtsHtml(s);
  }

  function bindSheets() {
    document.addEventListener('click', function (ev) {
      var op = ev.target.closest('[data-sheet]');
      if (op) { openSheetRecord(op.getAttribute('data-sheet')); return; }
      if (ev.target.closest('#btn-close-sheet')) { openCloseSheet(); return; }
      if (ev.target.closest('#btn-close-confirm')) { confirmCloseSheet(); return; }
      if (ev.target.closest('#btn-close-cancel') || ev.target.closest('#close-x')) { closeCloseSheet(); return; }
      if (ev.target.closest('#sheetview-back')) { show('sheets'); return; }
      if (ev.target.closest('#sheetview-home')) { show('home'); return; }
    });
    var bd = $('#close-backdrop');
    if (bd) bd.addEventListener('click', function (ev) { if (ev.target === this) closeCloseSheet(); });
  }

  /* ---------------- render ---------------- */
  function render() {
    renderHome(); renderOps(); renderReports(); renderMore(); renderDebt();
    renderSheets(); renderSheetView();
    $('#f-type-exp').innerHTML = state.types.map(function (t) { return '<option value="' + esc(t) + '">' + esc(t) + '</option>'; }).join('');
    $('#quick-prices').innerHTML = QUICK_PRICES.map(function (p) { return '<button type="button" class="qp" data-price="' + p + '">' + p + '</button>'; }).join('');
  }

  /* ---------------- events ---------------- */
  function bind() {
    $$('.tab').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-view')); }); });
    $$('[data-goto]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-goto')); }); });
    $('#btn-settings').addEventListener('click', function () { show('more'); });

    document.addEventListener('click', function (ev) {
      var add = ev.target.closest('[data-add]');
      if (add) {
        var k = add.getAttribute('data-add');
        if (k === 'menu') { $('#pick-backdrop').hidden = false; return; }
        $('#pick-backdrop').hidden = true;
        openSheet(k, null);
        return;
      }
      var del = ev.target.closest('[data-del]');
      if (del) { askDelete(del.getAttribute('data-kind'), del.getAttribute('data-del')); return; }
      var main = ev.target.closest('.op-main');
      if (main) {
        var row = main.closest('.op');
        var kind = row.getAttribute('data-kind');
        var e = findEntry(kind, row.getAttribute('data-id'));
        if (e) openSheet(kind, e);
        return;
      }
      var per = ev.target.closest('[data-period]');
      if (per) {
        repPeriod = per.getAttribute('data-period');
        $$('#rep-period button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-period') === repPeriod); });
        show('reports');
        return;
      }
      var qp = ev.target.closest('[data-price]');
      if (qp) {
        $('#f-price').value = qp.getAttribute('data-price');
        updateAmount();
        return;
      }
      var debtGo = ev.target.closest('[data-debt]');
      if (debtGo) { show('debt'); return; }
      var more = ev.target.closest('[data-more]');
      if (more) { openPanel(more.getAttribute('data-more')); return; }
      var rmCat = ev.target.closest('[data-rm-cat]');
      if (rmCat) {
        var c = rmCat.getAttribute('data-rm-cat');
        state.types = state.types.filter(function (x) { return x !== c; });
        save(); render(); openPanel('cats'); toast('اتمسح');
        return;
      }
      if (ev.target.id === 'add-cat') {
        var v = ($('#new-cat').value || '').trim();
        if (v && state.types.indexOf(v) === -1) { state.types.push(v); save(); render(); openPanel('cats'); toast('اتضاف'); }
        return;
      }
      if (ev.target.id === 'btn-backup' || ev.target.id === 'btn-backup-now') { backup(); return; }
      if (ev.target.id === 'btn-restore') { $('#file-restore').click(); return; }
      if (ev.target.id === 'btn-wipe') {
        if (window.confirm('هيتم مسح كل البيانات نهائيًا، والشيتات المقفولة كمان. متأكد؟')) { state = blank(); save(); closedSheets = []; writeClosed(); render(); openPanel('backup'); toast('اتمسح كله'); }
        return;
      }
    });

    document.addEventListener('change', function (ev) {
      if (ev.target.id === 'f-credit') {
        $('#wrap-cust').hidden = !ev.target.checked;
        return;
      }
      if (ev.target.id === 'f-type-exp') {
        if (MONTHLY_TYPES.indexOf(ev.target.value) > -1) $('#f-monthly').checked = true;
        return;
      }
      if (ev.target.id === 'file-restore' && ev.target.files && ev.target.files[0]) {
        restore(ev.target.files[0]); ev.target.value = '';
      }
    });

    $('#ops-type-filter').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ops-type]'); if (!b) return;
      opsType = b.getAttribute('data-ops-type');
      $$('#ops-type-filter .chip').forEach(function (x) { x.classList.toggle('on', x === b); });
      renderOps();
    });
    $('#ops-period-filter').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ops-period]'); if (!b) return;
      opsPeriod = b.getAttribute('data-ops-period');
      $$('#ops-period-filter .chip').forEach(function (x) { x.classList.toggle('on', x === b); });
      renderOps();
    });
    $('#rep-period').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-period]'); if (!b) return;
      repPeriod = b.getAttribute('data-period');
      $$('#rep-period button').forEach(function (x) { x.classList.toggle('on', x === b); });
      renderReports();
    });
    $('#btn-csv').addEventListener('click', exportCSV);
    $('#btn-pdf').addEventListener('click', function () {
      $('#rep-print-text').textContent = reportText();
      $('#rep-print-area').hidden = false;
      setTimeout(function () { window.print(); }, 120);
    });

    $('#fab').addEventListener('click', function () { $('#pick-backdrop').hidden = false; });
    $('#pick-close').addEventListener('click', function () { $('#pick-backdrop').hidden = true; });
    $('#pick-backdrop').addEventListener('click', function (ev) { if (ev.target === this) this.hidden = true; });

    $('#entry-form').addEventListener('submit', submitForm);
    $('#sheet-close').addEventListener('click', closeSheet);
    $('#btn-cancel').addEventListener('click', closeSheet);
    $('#sheet-backdrop').addEventListener('click', function (ev) { if (ev.target === this) closeSheet(); });
    ['#f-heads', '#f-price', '#f-amount', '#f-exp-amount'].forEach(function (sel) {
      $(sel).addEventListener('input', updateAmount);
    });
    $('#f-mode').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-mode]'); if (!b) return;
      draftMode = b.getAttribute('data-mode');
      $$('#f-mode button').forEach(function (x) { x.classList.toggle('on', x === b); });
      $('#wrap-heads').hidden = draftMode !== 'calc';
      $('#wrap-amount').hidden = draftMode !== 'flat';
      updateAmount();
    });
  }

  bindDebts();
  bindSheets();
  bind();
  render();
  show('home');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () {}); });
  }
  window.__app = { state: function () { return state; }, totals: totalsFor, today: today };
})();
