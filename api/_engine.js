// Generated from src/engine.js by build.mjs: do not edit here.
/* ==========================================================================
   COOP — computation engine
   A faithful JavaScript port of the original coop workbook formulas.
   Pure functions, no DOM, no network: the same code runs in the app and in tests.
   ========================================================================== */
var GWEngine = (function () {
  'use strict';

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DEFAULTS = {
    coopName: "Your Cooperative", year: new Date().getFullYear(), maintenance: false,
    osfStart: '', osfAmount: 10, interestRate: 5, personalShare: 60, penaltyPer30: 50,
    loanTermDays: 30, enterpriseTermDays: 90, minContribution: 1000, rotationalAmount: 2000, note: '', contactEmail: '', messengerUrl: '',
    // late penalty: a fixed amount, or a percent of the whole loan, or a percent of what is still unpaid (each 30 days late)
    penaltyMode: 'fixed', penaltyPct: 5,
    // taken off every member's earnings (ROI) when it is distributed: tithes, and the sustainability fund the coop keeps (a percent of the earnings, or a fixed amount)
    tithesOn: false, tithesMode: 'pct', tithesPct: 10, tithesAmt: 0, sfOn: false, sfMode: 'pct', sfPct: 20, sfAmt: 0
  };
  var COLL_TYPES = ['COLLECTION', 'OSF', 'WITHDRAWAL', 'YIELD', 'I EARNED', 'REFERRAL BONUS', 'COOP EARNINGS'];
  var LOAN_TYPES = ['FIRST LOAN (100%)', 'SECOND LOAN (120%)', 'THIRD LOAN (150%)', 'LOAN', 'ROTATIONAL LOAN', 'ENTERPRISE LOAN'];
  var LOAN_TIERS = [
    { label: 'First Loan', type: 'FIRST LOAN (100%)', pct: 100 },
    { label: 'Second Loan', type: 'SECOND LOAN (120%)', pct: 120 },
    { label: 'Third Loan', type: 'THIRD LOAN (150%)', pct: 150 },
    { label: 'Loan', type: 'LOAN', pct: 200 }
  ];

  /* ---------- small helpers ---------- */
  function up(s) { return String(s == null ? '' : s).toUpperCase().trim(); }
  function n(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function r2(v) { return Math.round((v + Number.EPSILON) * 100) / 100; }
  function fmtInt(v) { return Math.round(n(v)).toLocaleString('en-US'); }
  function list(x) { return Array.isArray(x) ? x.filter(function (v) { return v != null; }) : (x && typeof x === 'object' ? Object.keys(x).map(function (k) { return x[k]; }) : []); }
  function isISO(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function toUTC(iso) { return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); }
  function fromUTC(ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }
  function addDays(iso, days) { return fromUTC(toUTC(iso) + days * 86400000); }
  function dayDiff(a, b) { return Math.round((toUTC(a) - toUTC(b)) / 86400000); }
  function monthOf(iso) { return isISO(iso) ? +iso.slice(5, 7) : 0; }
  function yearOf(iso) { return isISO(iso) ? +iso.slice(0, 4) : 0; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function byDateId(a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }

  /* ---------- transaction classifiers (same wildcard logic as the sheet) ---------- */
  function isLoanRow(p) { return up(p).indexOf('LOAN') >= 0; }                 // "*LOAN*"
  function isAnyPay(p) { return up(p).indexOf('PAY') >= 0; }                   // "*PAY*"  -> PAYMENT, INTEREST PAY, EL …
  function isPrincipalPay(p) { return up(p).indexOf('PAYMENT') >= 0; }         // "*PAYMENT*"
  function isInterestPay(p) { return up(p).indexOf('INTEREST PAY') >= 0; }     // "*INTEREST PAY*"
  function isPenaltyRow(p) { return up(p) === 'PENALTY'; }
  function isRotational(p) { return up(p) === 'ROTATIONAL LOAN'; }
  function isEnterprise(p) { return up(p) === 'ENTERPRISE LOAN'; }

  function settingsOf(raw) {
    var s = {}, k;
    for (k in DEFAULTS) s[k] = DEFAULTS[k];
    raw = raw || {};
    for (k in raw) if (raw[k] !== undefined && raw[k] !== null) s[k] = raw[k];
    ['year', 'osfAmount', 'interestRate', 'personalShare', 'penaltyPer30', 'loanTermDays', 'enterpriseTermDays', 'minContribution', 'rotationalAmount', 'penaltyPct', 'tithesPct', 'tithesAmt', 'sfPct', 'sfAmt'].forEach(function (key) { s[key] = n(s[key]); });
    s.penaltyMode = s.penaltyMode === 'pctTotal' || s.penaltyMode === 'pctBalance' ? s.penaltyMode : 'fixed';
    s.tithesMode = s.tithesMode === 'amt' ? 'amt' : 'pct'; s.sfMode = s.sfMode === 'amt' ? 'amt' : 'pct';
    s.tithesOn = s.tithesOn === true; s.sfOn = s.sfOn === true;
    return s;
  }

  /* Due date of a loan row.  Sheet: numbered loans = release + 30 days, enterprise = + 90, rotational / plain LOAN = none. */
  function dueDateFor(type, released, s) {
    var t = up(type);
    if (isEnterprise(t)) return addDays(released, s.enterpriseTermDays);
    if (t.indexOf('LOAN ') >= 0) return addDays(released, s.loanTermDays);       // "*LOAN *"  (FIRST/SECOND/THIRD LOAN (…%))
    return null;
  }

  /* What one 30-day period of lateness costs on this loan: a fixed amount, a percent of the whole loan, or a percent of what is still unpaid. */
  function penaltyUnit(L, outstanding, s) {
    if (s.penaltyMode === 'pctTotal') return r2(n(L.amount) * n(s.penaltyPct) / 100);
    if (s.penaltyMode === 'pctBalance') return r2(Math.max(0, outstanding) * n(s.penaltyPct) / 100);
    return n(s.penaltyPer30);
  }
  /* What a member who did not complete a strict voucher pays: a fixed amount, or a percent of their earnings or of their contribution. */
  function voucherFine(v, earnings, collection) {
    if (!v || !(n(v.fv) > 0) || v.done || !v.late) return 0;
    var base = v.fb === 'coll' ? Math.max(0, n(collection)) : Math.max(0, n(earnings));
    return r2(Math.max(0, v.fm === 'pct' ? base * Math.min(100, n(v.fv)) / 100 : n(v.fv)));
  }
  /* Tithes or the sustainability fund taken from a member's earnings. */
  function fundCut(s, which, earnings) {
    if (!s || !s[which + 'On']) return 0;
    var e = Math.max(0, n(earnings));
    return r2(Math.min(e, s[which + 'Mode'] === 'amt' ? Math.max(0, n(s[which + 'Amt'])) : e * Math.max(0, Math.min(100, n(s[which + 'Pct']))) / 100));
  }

  /* Status + penalty of one loan as of `today` (LOAN!J, LOAN!G). Works on freshly computed and on published loans. */
  function loanDerive(L, today, s) {
    var outstanding = r2(n(L.amount) - n(L.paid) + n(L.interest));
    var penalty = 0;
    if (Math.abs(n(L.principalPaid) - n(L.amount)) > 0.004 && L.due && isISO(today)) {
      var periods = Math.round(dayDiff(today, L.due) / 30);
      penalty = (periods > 0 ? periods * penaltyUnit(L, outstanding, s) : 0) - n(L.penaltyPaid);
      penalty = r2(penalty);
    }
    var paid = Math.abs(outstanding) < 0.005;
    var status = paid ? 'PAID' : 'W/ BALANCE (' + fmtInt(outstanding) + ')' + (penalty > 0 ? ' (PENALTY ' + fmtInt(penalty) + ')' : '');
    return {
      outstanding: paid ? 0 : outstanding, penalty: penalty > 0 ? penalty : 0, isPaid: paid, status: status,
      dueShown: (!paid && outstanding > 0 && L.due) ? L.due : null,
      overdue: !paid && !!L.due && isISO(today) && dayDiff(today, L.due) > 0,
      daysToDue: (!paid && L.due && isISO(today)) ? dayDiff(L.due, today) : null
    };
  }

  /* MEMBER!N — loanability text + structured info. */
  function loanability(name, collection, loanCount, existingLoan, lastOpenStatus, s) {
    var out = { text: 'Not Eligible', state: 'none', pct: 0, limit: 0, tier: null };
    if (!name) { out.text = ''; return out; }
    if (existingLoan > 0) { out.text = lastOpenStatus || 'W/ BALANCE (' + fmtInt(existingLoan) + ')'; out.state = 'balance'; return out; }
    var idx = -1;
    if (loanCount === 0) { if (collection >= s.minContribution) idx = 0; }
    else idx = Math.min(loanCount, LOAN_TIERS.length - 1);       // 1 -> second, 2 -> third, 3+ -> 200 %
    if (idx < 0) return out;
    var tier = LOAN_TIERS[idx];
    out.pct = tier.pct; out.limit = collection * tier.pct / 100; out.tier = tier; out.state = 'eligible';
    out.text = 'Eligible for ' + tier.label + ' ' + tier.pct + '% (' + fmtInt(out.limit) + ')';
    return out;
  }
  /* MEMBER!O */
  function rotationalText(collection, hasRotational, s) {
    if (collection < s.minContribution) return { text: 'Need atleast 1k', state: 'need' };
    if (hasRotational) return { text: 'Done', state: 'done' };
    return { text: 'No Rotational Loan Yet', state: 'open' };
  }

  function osfWeeks(s) {
    var out = [];
    if (!isISO(s.osfStart)) return out;
    var y = yearOf(s.osfStart), d = s.osfStart, guard = 0;
    while (yearOf(d) === y && guard++ < 60) { out.push(d); d = addDays(d, 7); }
    return out;
  }

  /* ======================================================================
     compute(db, today) — everything the workbook derives, from raw records.
     db = { settings, members, membersPrivate, coll, loanTrans, expenses }
     ====================================================================== */
  function compute(db, today) {
    db = db || {};
    today = isISO(today) ? today : todayISO();
    var s = settingsOf(db.settings), year = s.year;
    var rawMembers = db.members || {}, priv = db.membersPrivate || {};

    function rows(obj) {
      return Object.keys(obj || {}).map(function (id) {
        var r = obj[id] || {};
        var o = { id: id, m: r.m || '-', d: isISO(r.d) ? r.d : '', p: up(r.p), a: n(r.a), o: isISO(r.o) ? r.o : '', l: r.l || '', r: r.r || '' };
        // how it was paid (GCash, bank…), its reference number, a proof photo, and which payment (receipt) it belongs to
        if (r.via) o.via = String(r.via); if (r.ref) o.ref = String(r.ref); if (r.pf) o.pf = String(r.pf); if (r.b) o.b = String(r.b);
        if (r.bf) o.bf = true;                                                   // opening balance brought forward from last year
        if (r.cf) { o.cf = true; o.pr = n(r.pr); o.ip = n(r['in']); o.pp = n(r.pe); }   // a loan carried over from last year, with what was already paid on it
        return o;
      }).filter(function (r) { return r.d; }).sort(byDateId);
    }
    var coll = rows(db.coll), lt = rows(db.loanTrans);
    var expenses = Object.keys(db.expenses || {}).map(function (id) { var e = db.expenses[id] || {}; return { id: id, d: isISO(e.d) ? e.d : '', p: e.p || '', a: n(e.a), r: e.r || '' }; }).filter(function (e) { return e.d; }).sort(byDateId);

    /* ----- members ----- */
    var byId = {}, members = Object.keys(rawMembers).sort().map(function (id) {
      var m = rawMembers[id] || {};
      var M = {
        id: id, name: m.name || id, joined: m.joined || '', terms: m.terms || '', contrib: m.contrib || '', bm: n(m.bm), bd: n(m.bd),
        priv: priv[id] || null, collection: 0, monthly: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], withdrawn: 0,
        osfTotal: 0, osfPaid: {}, osfLast: '', loans: [], loanCount: n(m.lb), existingLoan: 0, hasRotational: false,     // lb = loans fully paid in earlier years (keeps the loan tier across years)
        share: 0, personal: 0, bonus: 0, earnings: 0, roi: 0, hist: {}, trans: [], loanTrans: [], lastTxn: '', left: isISO(m.left) ? m.left : ''
      };
      byId[id] = M; return M;
    });

    /* ----- collections, withdrawals, OSF ----- */
    var contribEvents = [];                      // {d, m, a}  (+collection / -withdrawal), for the earnings share
    coll.forEach(function (t) {
      var M = byId[t.m];
      if (M) { M.trans.push(t); if (t.d > M.lastTxn) M.lastTxn = t.d; }
      if (t.p === 'COLLECTION' || t.p === 'WITHDRAWAL') {
        var sign = t.p === 'COLLECTION' ? 1 : -1;
        contribEvents.push({ d: t.d, m: t.m, a: sign * t.a });
        if (M) {
          M.collection += sign * t.a;
          if (sign < 0) M.withdrawn += t.a;
          if (yearOf(t.d) === year) M.monthly[monthOf(t.d) - 1] += sign * t.a;
        }
      } else if (t.p === 'OSF' && M) {
        M.osfTotal += t.a;
        if (t.o) { M.osfPaid[t.o] = (M.osfPaid[t.o] || 0) + 1; if (t.o > M.osfLast) M.osfLast = t.o; }
      } else if ((t.p === 'I EARNED' || t.p === 'REFERRAL BONUS') && M) {
        M.bonus += t.a; M.hist[t.d] = (M.hist[t.d] || 0) + t.a;
      }
    });

    /* ----- loans (LOAN sheet) ----- */
    var loanById = {}, loans = [];
    lt.forEach(function (t) {
      var M = byId[t.m]; if (M) M.loanTrans.push(t);
      if (!isLoanRow(t.p)) return;
      var L = {
        id: t.id, memberId: t.m, name: M ? M.name : '—', released: t.d, type: t.p, amount: t.a,
        interest: r2(t.a * s.interestRate / 100), due: isISO(t.du) ? t.du : dueDateFor(t.p, t.d, s),      // a due date the admin set when releasing it wins
        principalPaid: 0, interestPaid: 0, paid: 0, penaltyPaid: 0, personalY: 0, shareableY: 0, updatedOn: '', rows: [t]
      };
      // carried over from last year: what was paid then still counts against the balance and penalty, but earns nothing again this year
      if (t.cf) { L.carried = true; L.prev = { pr: t.pr, ip: t.ip, pp: t.pp }; L.principalPaid = t.pr; L.interestPaid = t.ip; L.paid = r2(t.pr + t.ip); L.penaltyPaid = t.pp; }
      loanById[t.id] = L; loans.push(L);
      if (M) { M.loans.push(L); M.loanCount++; if (isRotational(t.p)) M.hasRotational = true; }
    });
    var pools = {};                              // shareable pool by date
    function pool(d) { return pools[d] || (pools[d] = { d: d, yield: 0, interest: 0, penalty: 0, total: 0 }); }
    lt.forEach(function (t) {
      if (isLoanRow(t.p)) return;
      var L = loanById[t.l], payer = byId[t.m];
      if (L) L.rows.push(t);
      if (isAnyPay(t.p) && L) L.paid += t.a;
      if (isPrincipalPay(t.p) && L) L.principalPaid += t.a;
      if (isInterestPay(t.p)) {
        var mine = r2(t.a * s.personalShare / 100), shared = r2(t.a - mine);
        if (L) { L.interestPaid += t.a; L.personalY += mine; L.shareableY += shared; if (t.d > L.updatedOn) L.updatedOn = t.d; }
        if (payer) payer.hist[t.d] = (payer.hist[t.d] || 0) + mine;
        pool(t.d).interest += shared;
      }
      if (isPenaltyRow(t.p)) { if (L) L.penaltyPaid += t.a; pool(t.d).penalty += t.a; }
    });
    coll.forEach(function (t) { if (t.p.indexOf('YIELD') >= 0) pool(t.d).yield += t.a; });

    var cashOnLoan = 0;
    loans.forEach(function (L) {
      var dv = loanDerive(L, today, s), k;
      for (k in dv) L[k] = dv[k];
      cashOnLoan += L.outstanding;
      var M = byId[L.memberId];
      if (M) { M.existingLoan += L.outstanding; M.personal += L.personalY; }
    });

    /* ----- earnings distribution (EARNINGS + MON_EARNINGS) ----- */
    contribEvents.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    var poolList = Object.keys(pools).sort().map(function (d) { var p = pools[d]; p.total = r2(p.yield + p.interest + p.penalty); return p; });
    var running = {}, runTotal = 0, ci = 0, yieldShared = 0;
    poolList.forEach(function (p) {
      while (ci < contribEvents.length && contribEvents[ci].d <= p.d) {
        var e = contribEvents[ci++]; running[e.m] = (running[e.m] || 0) + e.a; runTotal += e.a;
      }
      p.base = runTotal;
      if (!(runTotal > 0) || !p.total) return;
      members.forEach(function (M) {
        var c = running[M.id] || 0; if (!c) return;
        var sh = c / runTotal * p.total;
        M.share += sh; M.hist[p.d] = (M.hist[p.d] || 0) + sh;
      });
    });

    /* ----- per-member roll-up ----- */
    var subscribed = 0, osfTotal = 0, active = 0, earningsTotal = 0, personalTotal = 0;
    members.forEach(function (M) {
      M.personal += M.bonus;
      M.earnings = M.share + M.personal;
      M.roi = M.collection ? M.earnings / M.collection : 0;
      M.active = M.collection > 0;
      var open = M.loans.filter(function (L) { return !L.isPaid; });
      M.openLoan = open.length ? open[open.length - 1] : null;
      M.existingLoan = r2(M.existingLoan);
      M.loan = loanability(M.name, M.collection, M.loanCount, M.existingLoan, M.openLoan ? M.openLoan.status : '', s);
      M.rot = rotationalText(M.collection, M.hasRotational, s);
      var dues = M.loans.map(function (L) { return L.dueShown; }).filter(Boolean).sort();
      M.dueDate = dues.length ? dues[dues.length - 1] : '';
      M.receivables = M.earnings + M.collection + M.osfTotal;
      M.history = Object.keys(M.hist).sort().map(function (d) { return { d: d, a: M.hist[d] }; }).filter(function (h) { return Math.abs(h.a) > 1e-9; });
      subscribed += M.collection; osfTotal += M.osfTotal; yieldShared += M.share; earningsTotal += M.earnings; personalTotal += M.personal;
      if (M.active) active++;
    });

    /* ----- OSF schedule ----- */
    var weeks = osfWeeks(s), dueWeeks = weeks.filter(function (w) { return w <= today; });
    members.forEach(function (M) {
      M.osfBehind = M.active ? dueWeeks.filter(function (w) { return !M.osfPaid[w]; }).length : 0;
      M.osfNext = nextOsfDates(M.osfPaid, weeks, 1)[0] || '';
    });

    /* ----- cash flow (by month of the book year) ----- */
    var expTotal = 0, cf = [], i;
    for (i = 0; i < 12; i++) cf.push({ month: MONTHS[i], open: 0, coll: 0, osf: 0, exp: 0, loan: 0, withdrawn: 0, yield: 0, payment: 0, penalty: 0, coop: 0, interest: 0, held: 0, cash: 0 });
    var all = { open: 0, coll: 0, osf: 0, exp: 0, loan: 0, withdrawn: 0, yield: 0, payment: 0, penalty: 0, coop: 0, interest: 0, held: 0, cash: 0 };
    function put(d, key, a) { all[key] += a; if (yearOf(d) === year) cf[monthOf(d) - 1][key] += a; }
    // Opening balances brought forward from a closed year are not this year's money in or out: they sit in their own "open" bucket
    // (members' opening contributions + the coop's own fund - what is still out on carried loans = the cash box on day one).
    // Tithes and the sustainability fund are taken from members' earnings and set aside: they are in the cash box but not part of the cash on hand ("held").
    // They are recorded as TITHES / SUSTAINABILITY, and TITHES GIVEN / SUSTAINABILITY USED when the coop hands them out.
    var coopOpen = 0, coopEarn = 0, jan1 = year + '-01-01', funds = { tithes: 0, sustain: 0 };
    coll.forEach(function (t) {
      if (t.bf && (t.p === 'COLLECTION' || t.p === 'COOP EARNINGS' || t.p === 'COOP SHORTFALL')) {
        var sg = t.p === 'COOP SHORTFALL' ? -1 : 1; put(t.d, 'open', sg * t.a); if (t.p !== 'COLLECTION') coopOpen += sg * t.a; return;
      }
      if (t.p === 'TITHES' || t.p === 'SUSTAINABILITY') { put(t.d, 'held', t.a); funds[t.p === 'TITHES' ? 'tithes' : 'sustain'] += t.a; return; }
      if (t.p === 'TITHES GIVEN' || t.p === 'SUSTAINABILITY USED') { put(t.d, 'held', -t.a); funds[t.p === 'TITHES GIVEN' ? 'tithes' : 'sustain'] -= t.a; return; }
      if (t.p === 'CARRIED') { put(t.d, 'coop', t.a); return; }
      if (t.p === 'COOP SHORTFALL') { put(t.d, 'coop', -t.a); coopEarn -= t.a; return; }
      if (t.p === 'COLLECTION') put(t.d, 'coll', t.a);
      else if (t.p === 'OSF') put(t.d, 'osf', t.a);
      else if (t.p.indexOf('WITHDRAWAL') >= 0) put(t.d, 'withdrawn', t.a);
      else if (t.p === 'YIELD' || t.p === 'I EARNED') put(t.d, 'yield', t.a);
      else if (t.p === 'COOP EARNINGS') { put(t.d, 'coop', t.a); coopEarn += t.a; }
    });
    lt.forEach(function (t) {
      if (isLoanRow(t.p)) { if (t.cf) put(jan1, 'open', -r2(t.a - t.pr)); else put(t.d, 'loan', t.a); }     // a carried loan is out of the cash box only by what is still unpaid
      if (isPrincipalPay(t.p)) put(t.d, 'payment', t.a);
      if (t.p.indexOf('PENALTY') >= 0) put(t.d, 'penalty', t.a);
      if (t.p.indexOf('INTEREST') >= 0) put(t.d, 'interest', t.a);
    });
    expenses.forEach(function (e) { expTotal += e.a; put(e.d, 'exp', e.a); });
    function cash(c) { return c.open + c.coll + c.osf - c.exp - c.loan + c.yield + c.payment + c.penalty + c.interest - c.withdrawn + c.coop; }       // the cash on hand: what is set aside ("held") is not in it
    var runCash = 0;
    cf.forEach(function (c) { c.cash = cash(c); runCash += c.cash; c.balance = runCash; });
    all.cash = cash(all);

    /* ----- dividend / take-home breakdown ----- */
    // a member who has already been released took their own share of the expenses with them: the others share what is left
    var leaverExp = 0, distYear = (db.dist || {})[year] || {};
    Object.keys(distYear).forEach(function (id) {
      var rec = distYear[id] || {}, M = byId[id]; if (!rec.rel || !rec.st || !M || M.active) return;
      try { var st = JSON.parse(rec.st); if (n(st.expenseShare) < 0) leaverExp += -n(st.expenseShare); } catch (e) { /* an unreadable statement counts for nothing */ }
    });
    var expShared = Math.max(0, r2(expTotal - leaverExp));
    var divRows = members.filter(function (M) { return M.active; }).map(function (M) {
      var share = active ? -expShared / active : 0;
      return { id: M.id, name: M.name, collection: M.collection, osf: M.osfTotal, earnings: M.earnings, expenseShare: share, takeHome: M.collection + M.osfTotal + M.earnings + share };
    });

    /* ----- programs: each has its own ledger of releases (utang) and payments (hulog); kept apart from the main fund ----- */
    var progById = {}, programs = Object.keys(db.programs || {}).sort().map(function (id) {
      var g = db.programs[id] || {};
      var P = { id: id, name: g.name || id, unit: g.unit || '', kind: g.kind === 'cash' ? 'cash' : 'item', prep: 0, ready: 0, price: n(g.price), cost: n(g.cost), interest: n(g.interest), note: g.note || '', order: n(g.order), released: 0, charge: 0, paid: 0, balance: 0, margin: 0, profit: 0, earned: 0, rows: [], byMember: {}, members: [] };
      progById[id] = P; return P;
    }).sort(function (a, b) { return (a.order - b.order) || (a.id < b.id ? -1 : 1); });
    Object.keys(db.programTrans || {}).map(function (id) {
      var r = db.programTrans[id] || {};
      var o = { id: id, g: r.g || '', m: r.m || '-', d: isISO(r.d) ? r.d : '', p: up(r.p) === 'PAYMENT' ? 'PAYMENT' : 'RELEASE', q: n(r.q), a: n(r.a), r: r.r || '', bf: !!r.bf };
      if (r.via) o.via = String(r.via); if (r.ref) o.ref = String(r.ref); if (r.pf) o.pf = String(r.pf); if (r.b) o.b = String(r.b);
      if (o.p === 'RELEASE' && (r.st === 'prep' || r.st === 'ready' || r.st === 'done')) o.st = r.st;      // being prepared, ready to be picked up, or handed over; none on older entries
      return o;
    }).filter(function (r) { return r.d && progById[r.g]; }).sort(byDateId).forEach(function (r) {
      var P = progById[r.g], B = P.byMember[r.m] || (P.byMember[r.m] = { id: r.m, name: byId[r.m] ? byId[r.m].name : r.m, released: 0, charge: 0, paid: 0, balance: 0, qty: 0, margin: 0, profit: 0, earned: 0, rows: [] });
      P.rows.push(r); B.rows.push(r); if (r.st === 'prep') P.prep++; else if (r.st === 'ready') P.ready++;
      if (r.p === 'RELEASE') { var ch = r.bf ? 0 : r2(r.a * P.interest / 100); B.released += r.a; B.charge += ch; B.qty += r.q; P.released += r.a; P.charge += ch; if (!r.bf && P.cost > 0 && r.q > 0) { var mg = Math.max(0, r2(r.a - r.q * P.cost)); P.margin += mg; B.margin += mg; } }     // a balance brought forward already includes last year's charge
      else { B.paid += r.a; P.paid += r.a; }
    });
    programs.forEach(function (P) {
      P.balance = r2(P.released + P.charge - P.paid);
      // what the coop makes on this program: the interest charged plus the mark-up over cost; counted as earned in step with what has been paid
      // each member's part is earned as that member pays, so the program's total is the sum of what its members' payments have earned
      P.profit = r2(P.charge + P.margin); var earned = 0;
      P.members = Object.keys(P.byMember).map(function (k) {
        var B = P.byMember[k], owed = B.released + B.charge; B.balance = r2(owed - B.paid);
        B.profit = r2(B.charge + B.margin); B.earned = owed > 0 ? r2(B.profit * Math.max(0, Math.min(1, B.paid / owed))) : 0; earned += B.earned; return B;
      }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
      P.earned = r2(earned);
    });
    members.forEach(function (M) {
      M.programs = programs.filter(function (P) { return P.byMember[M.id]; }).map(function (P) { var B = P.byMember[M.id]; return { id: P.id, name: P.name, unit: P.unit, kind: P.kind, released: B.released, charge: B.charge, paid: B.paid, balance: B.balance, qty: B.qty, rows: B.rows }; });
    });

    /* ----- yearly plan: vouchers each member is asked to complete this year (a program to avail, the rotational loan, or a task the admin ticks) ----- */
    var planDone = db.planDone || {}, planById = {}, plans = Object.keys(db.plans || {}).sort().map(function (id) {
      var g = db.plans[id] || {}, kind = g.kind === 'rotational' ? 'rotational' : g.kind === 'custom' ? 'custom' : 'program', P = kind === 'program' ? progById[g.g] : null;
      var V = { id: id, name: g.name || id, note: g.note || '', kind: kind, g: P ? P.id : '', program: P ? P.name : '', unit: P ? P.unit : '', price: P ? P.price : 0,
        target: kind === 'program' ? Math.max(1, Math.round(n(g.target)) || 1) : 1, due: isISO(g.due) ? g.due : '', all: g.all !== false, who: g.who || {}, order: n(g.order), off: !!g.off,
        req: !!g.req, ps: kind === 'program' ? Math.max(0, Math.min(100, n(g.ps))) : 0,
        fv: n(g.fv) > 0 ? n(g.fv) : 0, fm: g.fm === 'pct' ? 'pct' : 'amt', fb: g.fb === 'coll' ? 'coll' : 'earn',      // strict rule: what is taken from a member who has not completed it by its due date
        broken: kind === 'program' && !P, rows: [], assigned: 0, done: 0 };
      planById[id] = V; return V;
    }).sort(function (a, b) { return (a.order - b.order) || (a.id < b.id ? -1 : 1); });
    members.forEach(function (M) {
      M.vouchers = [];
      plans.forEach(function (V) {
        if (V.off || V.broken || !(V.all || V.who[M.id])) return;
        var prog = 0, last = '';
        if (V.kind === 'rotational') { M.loans.forEach(function (L) { if (isRotational(L.type) && !L.carried) { prog = 1; if (L.released > last) last = L.released; } }); }     // last year's unpaid rotational loan does not count for this year
        else if (V.kind === 'program') { var B = progById[V.g].byMember[M.id]; if (B) B.rows.forEach(function (r) { if (r.p === 'RELEASE' && !r.bf) { prog += V.unit ? (r.q > 0 ? r.q : 1) : 1; if (r.d > last) last = r.d; } }); }
        else if (planDone[V.id] && planDone[V.id][M.id]) { prog = 1; last = isISO(planDone[V.id][M.id].d) ? planDone[V.id][M.id].d : ''; }
        var o = { id: V.id, name: V.name, note: V.note, kind: V.kind, g: V.g, program: V.program, unit: V.unit, price: V.price, target: V.target, progress: r2(prog), done: prog >= V.target, due: V.due, last: last, req: V.req, ps: V.ps, fv: V.fv, fm: V.fm, fb: V.fb };
        o.late = !o.done && !!V.due && V.due < today;
        o.fine = M.active ? voucherFine(o, M.earnings, M.collection) : 0;
        M.vouchers.push(o); V.assigned++; if (o.done) V.done++;
        V.rows.push({ id: M.id, name: M.name, progress: o.progress, done: o.done, late: o.late, last: last });
      });
    });

    members.forEach(function (M) { M.fines = (M.vouchers || []).filter(function (v) { return v.fine > 0; }).map(function (v) { return { id: v.id, name: v.name, a: v.fine }; }); M.fineTotal = r2(M.fines.reduce(function (a, f) { return a + f.a; }, 0)); });
    var cur = monthOf(today);
    return {
      today: today, settings: s, year: year, months: MONTHS, programs: programs, progById: progById, plans: plans, planById: planById, pastYears: db.pastYears || {},
      members: members, byId: byId, loans: loans, loanById: loanById, coll: coll, loanTrans: lt, expenses: expenses,
      pools: poolList, osfWeeks: weeks, cashflow: cf, cashflowTotal: all,
      dividend: { rows: divRows, coopEarnings: coopEarn + coopOpen, expenses: expTotal, expenseShared: expShared, total: divRows.reduce(function (a, r) { return a + r.takeHome; }, 0) },
      eligibleLoan: members.filter(function (M) { return M.loan.state === 'eligible'; }),
      eligibleRot: members.filter(function (M) { return M.rot.state === 'open'; }),
      birthdays: members.filter(function (M) { return M.bm === cur && M.bd; }).sort(function (a, b) { return a.bd - b.bd; }),
      totals: {
        subscribed: subscribed, osf: osfTotal, expenses: expTotal, yield: yieldShared, roi: subscribed ? yieldShared / subscribed : 0,
        cashOnLoan: r2(cashOnLoan), active: active, memberCount: members.length, earnings: earningsTotal, personal: personalTotal,
        cashOnHand: all.cash, cashBox: r2(all.cash + all.held), funds: { tithes: r2(funds.tithes), sustain: r2(funds.sustain), total: r2(funds.tithes + funds.sustain) }, expenseShared: expShared, openLoans: loans.filter(function (L) { return !L.isPaid; }).length,
        overdueLoans: loans.filter(function (L) { return L.overdue; }).length
      }
    };
  }

  /* Next N unpaid OSF week dates for a member (the "Recent OSF" helper column). */
  function nextOsfDates(paid, weeks, count) {
    var out = [], i;
    paid = paid || {};
    for (i = 0; i < weeks.length && out.length < count; i++) if (!paid[weeks[i]]) out.push(weeks[i]);
    return out;
  }

  /* ======================================================================
     Account book — the member-facing view.
     buildAccount() makes a plain JSON object (safe to publish for one member);
     hydrateAccount() adds the date-dependent parts (penalty, status, due date).
     ====================================================================== */
  function buildAccount(c, id) {
    var M = c.byId[id]; if (!M) return null;
    function pay(t, o) { if (t.via) o.via = t.via; if (t.ref) o.ref = t.ref; if (t.pf) o.pf = t.pf; if (t.b) o.b = t.b; }
    return {
      id: M.id, name: M.name, joined: M.joined, terms: M.terms, contrib: M.contrib, bm: M.bm, bd: M.bd, left: M.left || '',
      birthdate: M.priv && M.priv.birthdate ? M.priv.birthdate : '',
      year: c.year, collection: r2(M.collection), monthly: M.monthly.slice(), osfTotal: M.osfTotal,
      osfPaid: Object.keys(M.osfPaid).sort(), earnings: M.earnings, share: M.share, personal: M.personal,
      loanCount: M.loanCount, hasRotational: M.hasRotational,
      loans: M.loans.map(function (L) {
        var o = { id: L.id, type: L.type, released: L.released, due: L.due || '', amount: L.amount, interest: L.interest, paid: L.paid, principalPaid: L.principalPaid, interestPaid: L.interestPaid, penaltyPaid: L.penaltyPaid, personalY: L.personalY }; if (L.carried) o.carried = true; return o;
      }),
      trans: M.trans.map(function (t) { var o = { id: t.id, d: t.d, p: t.p, a: t.a }; if (t.o) o.o = t.o; if (t.r) o.r = t.r; pay(t, o); if (t.bf) o.bf = true; return o; }),
      loanTrans: M.loanTrans.map(function (t) { var o = { id: t.id, d: t.d, p: t.p, a: t.a }; if (t.l) o.l = t.l; pay(t, o); return o; }),
      past: Object.keys(c.pastYears || {}).sort().reverse().map(function (y) { var x = (c.pastYears[y] || {})[M.id]; if (!x) return null; var o = { year: y }, k; for (k in x) o[k] = n(x[k]); return o; }).filter(Boolean),
      history: M.history.map(function (h) { return { d: h.d, a: Math.round(h.a * 10000) / 10000 }; }),
      vouchers: (M.vouchers || []).map(function (v) { var o = { id: v.id, name: v.name, note: v.note, kind: v.kind, g: v.g, program: v.program, unit: v.unit, price: v.price, target: v.target, progress: v.progress, done: v.done, due: v.due, last: v.last }; if (v.req) o.req = true; if (v.ps) o.ps = v.ps; if (v.fv > 0) { o.fv = v.fv; o.fm = v.fm; o.fb = v.fb; } return o; }),
      programs: (M.programs || []).map(function (P) {
        return { id: P.id, name: P.name, unit: P.unit, kind: P.kind, released: P.released, charge: P.charge, paid: P.paid, balance: P.balance, qty: P.qty,
          rows: P.rows.map(function (r) { var o = { id: r.id, d: r.d, p: r.p, a: r.a }; if (r.q) o.q = r.q; if (r.r) o.r = r.r; if (r.bf) o.bf = true; if (r.st) o.st = r.st; pay(r, o); return o; }) };
      })
    };
  }

  function hydrateAccount(acc, today, rawSettings) {
    if (!acc) return null;
    var s = settingsOf(rawSettings), A = {}, k;
    today = isISO(today) ? today : todayISO();
    for (k in acc) A[k] = acc[k];
    A.monthly = list(acc.monthly); while (A.monthly.length < 12) A.monthly.push(0);
    A.osfPaid = list(acc.osfPaid); A.trans = list(acc.trans); A.loanTrans = list(acc.loanTrans); A.history = list(acc.history);
    A.past = list(acc.past);
    A.vouchers = list(acc.vouchers).map(function (v) { var o = {}, key; for (key in v) o[key] = v[key]; o.target = Math.max(1, n(v.target)); o.progress = n(v.progress); o.done = !!v.done; o.due = isISO(v.due) ? v.due : ''; o.late = !o.done && !!o.due && o.due < today; return o; });
    A.programs = list(acc.programs).map(function (P) { var o = {}, key; for (key in P) o[key] = P[key]; o.rows = list(P.rows); o.released = n(P.released); o.charge = n(P.charge); o.paid = n(P.paid); o.balance = n(P.balance); o.qty = n(P.qty); return o; });
    A.collection = n(acc.collection); A.osfTotal = n(acc.osfTotal); A.earnings = n(acc.earnings); A.share = n(acc.share); A.personal = n(acc.personal);
    var existing = 0;
    A.loans = list(acc.loans).map(function (L) {
      var o = {}, key; for (key in L) o[key] = L[key];
      o.due = L.due || null;
      var dv = loanDerive(o, today, s); for (key in dv) o[key] = dv[key];
      existing += o.outstanding; return o;
    });
    var open = A.loans.filter(function (L) { return !L.isPaid; });
    A.openLoan = open.length ? open[open.length - 1] : null;
    A.existingLoan = r2(existing);
    A.loan = loanability(A.name, A.collection, n(acc.loanCount), A.existingLoan, A.openLoan ? A.openLoan.status : '', s);
    A.rot = rotationalText(A.collection, !!acc.hasRotational, s);
    var dues = A.loans.map(function (L) { return L.dueShown; }).filter(Boolean).sort();
    A.dueDate = dues.length ? dues[dues.length - 1] : '';
    A.roi = A.collection ? A.earnings / A.collection : 0;
    A.receivables = A.earnings + A.collection + A.osfTotal;
    var weeks = osfWeeks(s), paid = {};
    A.osfPaid.forEach(function (d) { paid[d] = 1; });
    A.osfPaidMap = paid; A.osfWeeks = weeks;
    A.osfBehind = A.collection > 0 ? weeks.filter(function (w) { return w <= today && !paid[w]; }).length : 0;
    A.osfNext = nextOsfDates(paid, weeks, 1)[0] || '';
    return A;
  }

  /* Coop-wide figures every signed-in member may see (the ANNOUNCEMENT sheet). */
  function buildPublic(c) {
    var monthly = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    c.cashflow.forEach(function (m, i) { monthly[i] = m.coll - m.withdrawn; });
    return {
      year: c.year,
      summary: { subscribed: c.totals.subscribed, osf: c.totals.osf, expenses: c.totals.expenses, expShare: c.totals.expenseShared, yield: Math.round(c.totals.yield * 100) / 100, roi: Math.round(c.totals.roi * 1e6) / 1e6, cashOnLoan: c.totals.cashOnLoan, active: c.totals.active },
      monthly: monthly,
      cash: c.cashflow.map(function (m) { return [m.coll, m.osf, m['yield'], m.payment, m.interest, m.penalty, m.coop, m.loan, m.withdrawn, m.exp, m.open]; }),
      cashOnHand: c.totals.cashOnHand, programs: c.programs.map(function (P) { return P.name; }),
      eligibleLoan: c.eligibleLoan.map(function (M) { return M.name; }),
      eligibleRot: c.eligibleRot.map(function (M) { return M.name; }),
      birthdays: c.members.filter(function (M) { return M.bm && M.bd; }).map(function (M) { return { n: M.name, m: M.bm, d: M.bd }; })
    };
  }
  function hydratePublic(pub, today) {
    pub = pub || {};
    var cur = monthOf(isISO(today) ? today : todayISO()), sm = pub.summary || {};
    return {
      year: pub.year, summary: { subscribed: n(sm.subscribed), osf: n(sm.osf), expenses: n(sm.expenses), expShare: sm.expShare != null ? n(sm.expShare) : n(sm.expenses), yield: n(sm.yield), roi: n(sm.roi), cashOnLoan: n(sm.cashOnLoan), active: n(sm.active) },
      monthly: (function (a) { while (a.length < 12) a.push(0); return a.map(n); })(list(pub.monthly)),
      eligibleLoan: list(pub.eligibleLoan), eligibleRot: list(pub.eligibleRot), cashOnHand: n(pub.cashOnHand), programs: list(pub.programs),
      cashflow: (function (rows) {
        var keys = ['coll', 'osf', 'yield', 'payment', 'interest', 'penalty', 'coop', 'loan', 'withdrawn', 'exp', 'open'], out = [], i;
        for (i = 0; i < 12; i++) { var r = list(rows[i]), o = { month: MONTHS[i] }; keys.forEach(function (k, j) { o[k] = n(r[j]); }); o.cash = o.open + o.coll + o.osf - o.exp - o.loan + o['yield'] + o.payment + o.penalty + o.interest - o.withdrawn + o.coop; out.push(o); }
        return out;
      })(list(pub.cash)),
      birthdays: list(pub.birthdays).filter(function (b) { return n(b.m) === cur; }).sort(function (a, b) { return a.d - b.d; }).map(function (b) { return { name: b.n, bd: b.d }; })
    };
  }

  /* ======================================================================
     Sharing a program's tubo (what the coop earned from it).
     The rule comes from the program's voucher in the yearly plan (the first active one, if there are several):
       ps   – this percent of the tubo made on a member's own avail goes to that member
       req  – the voucher is required: a member who was asked to complete it and has not gets no part of the rest
     The rest goes to everyone by contribution (one YIELD entry), or, when someone is left out, to the others by contribution.
     Entries already made are recognised by the tag at the end of their remark: [P-01:own], [P-01:pool], or [P-01] on a YIELD entry.
     ====================================================================== */
  function tuboRule(c, pid) {
    var V = null; c.plans.forEach(function (x) { if (!V && !x.off && !x.broken && x.kind === 'program' && x.g === pid) V = x; });
    return { voucher: V ? V.id : '', name: V ? V.name : '', req: !!(V && V.req), ps: V ? V.ps : 0, due: V ? V.due : '' };
  }
  function tuboCredited(c, pid) {
    var own = {}, pool = 0, ownTotal = 0, tO = '[' + pid + ':own]', tP = '[' + pid + ':pool]', tY = '[' + pid + ']';
    c.coll.forEach(function (t) {
      var r = t.r || '';
      if (t.p === 'I EARNED' && r.indexOf(tO) >= 0) { own[t.m] = r2((own[t.m] || 0) + t.a); ownTotal += t.a; }
      else if ((t.p === 'I EARNED' && r.indexOf(tP) >= 0) || (t.p === 'YIELD' && r.indexOf(tY) >= 0)) pool += t.a;
    });
    return { own: own, ownTotal: r2(ownTotal), pool: r2(pool), total: r2(ownTotal + pool) };
  }
  function tuboSplit(c, pid) {
    var P = c.progById[pid]; if (!P) return null;
    var rule = tuboRule(c, pid), cr = tuboCredited(c, pid), V = rule.voucher ? c.planById[rule.voucher] : null;
    var left = Math.max(0, r2(P.earned - cr.total)), own = [], ownAll = 0, ownNow = 0;
    P.members.forEach(function (B) {
      if (!byMember(c, B.id) || !(B.earned > 0) || !(rule.ps > 0)) return;
      var full = r2(B.earned * rule.ps / 100); ownAll = r2(ownAll + full);
      var now = Math.min(r2(full - (cr.own[B.id] || 0)), r2(left - ownNow)); if (now > 0.004) { own.push({ m: B.id, name: B.name, a: r2(now) }); ownNow = r2(ownNow + now); }
    });
    var pool = Math.max(0, Math.min(r2(P.earned - ownAll - cr.pool), r2(left - ownNow)));
    var excluded = []; if (V && rule.req) V.rows.forEach(function (r) { if (!r.done) excluded.push({ m: r.id, name: r.name }); });
    var out = { program: pid, rule: rule, earned: P.earned, credited: cr, own: own, ownTotal: ownNow, pool: r2(pool), mode: excluded.length ? 'done' : 'all', excluded: excluded, shares: [], waiting: false };
    out.early = excluded.length > 0 && !!rule.due && rule.due >= c.today;          // the voucher is not due yet: those members may still complete it
    if (excluded.length && pool > 0.004) {
      var ex = {}; excluded.forEach(function (x) { ex[x.m] = 1; });
      var elig = c.members.filter(function (M) { return M.active && !ex[M.id]; }), base = elig.reduce(function (a, M) { return a + M.collection; }, 0), given = 0, top = null;
      if (!elig.length || !(base > 0)) { out.waiting = true; out.pool = 0; }       // nobody qualifies yet: the rest waits
      else {
        elig.forEach(function (M) { var a = r2(pool * M.collection / base); if (a > 0.004) { var row = { m: M.id, name: M.name, a: a }; out.shares.push(row); given = r2(given + a); if (!top || a > top.a) top = row; } });
        if (top) top.a = r2(top.a + (pool - given));                               // cents left by rounding go to the largest share
      }
    }
    out.total = r2(out.ownTotal + out.pool);
    return out;
  }
  function byMember(c, id) { return c.byId[id]; }

  /* ======================================================================
     Year-end close.  closePlan() works out, for every member, what they end the year with and what goes into next year;
     closeBuild() turns that into the records of the new year.  Both are pure: nothing is written here.
       modes[memberId] (or mode for everyone):  'carry'   – the whole take-home becomes next year's opening contribution
                                                'capital' – only the contribution is carried; earnings and OSF are paid out
                                                'payout'  – everything is paid out; the member starts next year at zero
     Unpaid loans and unpaid program balances always go into the new year as they are.
     ====================================================================== */
  function firstSameWeekday(iso, year) {
    if (!isISO(iso)) return '';
    var wd = new Date(toUTC(iso)).getUTCDay(), d = year + '-01-01', i;
    for (i = 0; i < 7; i++) { if (new Date(toUTC(d)).getUTCDay() === wd) return d; d = addDays(d, 1); }
    return '';
  }
  function closePlan(c, opts) {
    opts = opts || {};
    var okMode = function (m) { return m === 'payout' || m === 'capital' || m === 'carry' || m === 'keep'; };
    var modes = opts.modes || {}, keeps = opts.keeps || {}, offs = opts.offsets || {}, offAll = !!opts.offset, step = n(opts.round), def = opts.mode === 'payout' || opts.mode === 'capital' ? opts.mode : 'carry';
    var paidPr = 0, settled = 0, ptx = 0, frozen = opts.frozen || {};
    var rows = c.members.map(function (M) {
      // a member whose money was already released: their statement is closed as it was, they take no further part and nothing more is paid
      if (frozen[M.id]) {
        var fz = frozen[M.id], open0 = M.loans.filter(function (L) { return !L.isPaid; });
        return {
          id: M.id, name: M.name, active: false, released: true, collection: n(fz.collection), osf: n(fz.osf), earnings: n(fz.earnings), expenseShare: n(fz.expenseShare), takeHome: n(fz.takeHome),
          offset: n(fz.deducted), rebate: n(fz.rebate), net: n(fz.net), mode: fz.mode || 'payout', carry: r2(n(fz.carry)), payout: r2(n(fz.payout)), rounding: r2(n(fz.rounding)), tithes: n(fz.tithes), sustain: n(fz.sustain), fundT: 0, fundS: 0,
          loans: open0.length, loan: r2(open0.reduce(function (a, L) { return a + L.outstanding; }, 0)), penalty: r2(open0.reduce(function (a, L) { return a + L.penalty; }, 0)),
          programs: r2((M.programs || []).reduce(function (a, P) { return a + Math.max(0, P.balance); }, 0)), paidLoans: M.loanCount - open0.length, st: fz
        };
      }
      // what the member is owed, and (when asked) what is taken off it for unpaid loans and program balances: the coop's "offsetting"
      var st = settle(settleInput(c, M.id), { offset: offs[M.id] != null ? !!offs[M.id] : offAll, personalShare: c.settings.personalShare, s: c.settings });
      var mode = okMode(modes[M.id]) ? modes[M.id] : def, avail = st.net;
      var sp = distSplit(avail, st.collection, mode, keeps[M.id], step), carry = sp.carry, pay = sp.payout;
      var open = st.loans.filter(function (L) { return !L.settled; }), done = st.loans.length - open.length;
      st.loans.forEach(function (L) { paidPr += L.paid.principal; }); settled += done;
      st.programs.forEach(function (P) { if (P.left > 0.004) ptx++; });
      return {
        id: M.id, name: M.name, active: st.active, collection: st.collection, osf: st.osf, earnings: st.earnings, expenseShare: st.expenseShare,
        takeHome: st.takeHome, offset: st.deducted, rebate: st.rebate, net: st.net, mode: mode, carry: r2(carry), payout: r2(pay), rounding: r2(avail - carry - pay), tithes: st.tithes, sustain: st.sustain, fines: st.fineTotal, fundT: st.tithes, fundS: st.sustain,
        loans: open.length, loan: r2(open.reduce(function (a, L) { return a + L.interest + L.principal - L.paid.interest - L.paid.principal; }, 0)),
        penalty: r2(open.reduce(function (a, L) { return a + L.penalty - L.paid.penalty; }, 0)), programs: r2(st.programs.reduce(function (a, P) { return a + P.left; }, 0)),
        paidLoans: M.loanCount - st.loans.length + done, st: st
      };
    });
    var sum = function (k) { return r2(rows.reduce(function (a, r) { return a + r[k]; }, 0)); };
    var sumNow = function (k) { return r2(rows.reduce(function (a, r) { return a + (r.released ? 0 : r[k]); }, 0)); };      // what is still to be handed out: released members are already paid
    var carried = c.loans.filter(function (L) { return !L.isPaid; }), principalOut = r2(carried.reduce(function (a, L) { return a + Math.max(0, L.amount - L.principalPaid); }, 0) - paidPr);
    // what is taken from earnings at this close (tithes, sustainability fund) is set aside with what was set aside before: it is no longer part of the cash on hand
    var funds = { tithes: r2(c.totals.funds.tithes + sumNow('fundT')), sustain: r2(c.totals.funds.sustain + sumNow('fundS')) };
    var cashClose = r2(c.totals.cashOnHand), cashOpen = r2(cashClose - sumNow('payout') - sumNow('fundT') - sumNow('fundS'));
    // whatever is in the cash box that is not a member's opening balance belongs to the coop itself (its own earnings, cents left by rounding)
    var coopFund = r2(cashOpen - sum('carry') + principalOut);
    // bonuses credited to members' earnings that were never money received (the workbook does not count them in the cash flow)
    var referral = r2(c.coll.reduce(function (a, t) { return a + (t.p === 'REFERRAL BONUS' && !t.bf ? t.a : 0); }, 0));
    return {
      referral: referral,
      year: c.year, next: c.year + 1, rows: rows, funds: funds, carry: sum('carry'), payout: sumNow('payout'), takeHome: sum('takeHome'), offset: sum('offset'), rebate: sum('rebate'), net: sum('net'), rounding: sum('rounding'),
      loans: carried.length - settled, loanOut: sum('loan'), principalOut: principalOut,
      programs: sum('programs'), cashClose: cashClose, cashOpen: cashOpen, coopFund: coopFund,
      need: { coll: rows.filter(function (r) { return r.carry > 0.004; }).length + (Math.abs(coopFund) > 0.004 ? 1 : 0) + (funds.tithes > 0.004 ? 1 : 0) + (funds.sustain > 0.004 ? 1 : 0), ptx: ptx }
    };
  }
  /* ids = { coll: [...], ptx: [...] } with at least plan.need of each;  meta = { at: ms, by: name, keepPlans: bool }.  Returns the multi-path update. */
  function closeBuild(db, c, plan, ids, meta) {
    db = db || {}; meta = meta || {};
    var y = plan.year, ny = plan.next, jan1 = ny + '-01-01', note = 'Balance forward from ' + y, up = {}, ci = 0, pi = 0, coll = {}, lt = {}, ptx = {}, past = {}, offL = {}, offP = {};
    plan.rows.forEach(function (r) {
      if (r.carry > 0.004) coll[ids.coll[ci++]] = { m: r.id, d: jan1, p: 'COLLECTION', a: r.carry, r: note, bf: true };
      past[r.id] = { collection: r.collection, osf: r.osf, earnings: r.earnings, expenseShare: r.expenseShare, takeHome: r.takeHome, paidOut: r.payout, carried: r.carry, loan: r.loan, programs: r.programs };
      if (n(r.tithes) > 0.004) past[r.id].tithes = r.tithes; if (n(r.sustain) > 0.004) past[r.id].sustain = r.sustain;
      if (r.offset > 0.004) past[r.id].deducted = r.offset; if (r.rebate > 0.004) past[r.id].rebate = r.rebate; if (Math.abs(r.rounding) > 0.004) past[r.id].rounding = r.rounding;
      if (!r.released) { r.st.loans.forEach(function (L) { if (L.paidTotal > 0.004) offL[L.id] = L; }); r.st.programs.forEach(function (P) { if (P.paid > 0.004) offP[P.id + '|' + r.id] = P.paid; }); }      // a released member's deductions are already in the book
      // the statement behind each member's final receipt, kept with the year (a release already recorded keeps its own)
      if (meta.dist && !(meta.released || {})[r.id]) { up['dist/' + y + '/' + r.id + '/st'] = JSON.stringify(distStatement(r, plan)); up['dist/' + y + '/' + r.id + '/mode'] = r.mode; }
      up['members/' + r.id + '/lb'] = Math.max(0, r.paidLoans);
    });
    if (plan.funds && plan.funds.tithes > 0.004) coll[ids.coll[ci++]] = { m: '-', d: jan1, p: 'TITHES', a: plan.funds.tithes, r: 'Tithes held, brought forward from ' + y, bf: true };
    if (plan.funds && plan.funds.sustain > 0.004) coll[ids.coll[ci++]] = { m: '-', d: jan1, p: 'SUSTAINABILITY', a: plan.funds.sustain, r: 'Sustainability fund, brought forward from ' + y, bf: true };
    if (Math.abs(plan.coopFund) > 0.004) coll[ids.coll[ci++]] = { m: '-', d: jan1, p: plan.coopFund > 0 ? 'COOP EARNINGS' : 'COOP SHORTFALL', a: Math.abs(plan.coopFund), r: (Math.abs(plan.coopFund) < 1 ? 'Rounding difference carried from ' : 'Coop fund brought forward from ') + y, bf: true };
    c.loans.forEach(function (L) {
      if (L.isPaid) return;
      var x = offL[L.id]; if (x && x.settled) return;                          // paid off out of the member's take-home
      var src = (db.loanTrans || {})[L.id] || {}, o = { m: L.memberId, d: L.released, p: L.type, a: L.amount, cf: true, pr: r2(L.principalPaid + (x ? x.paid.principal : 0)), 'in': r2(L.interestPaid + (x ? x.paid.interest : 0)), pe: r2(L.penaltyPaid + (x ? x.paid.penalty : 0)) };
      if (isISO(src.du)) o.du = src.du;
      if (src.r) o.r = src.r; lt[L.id] = o;
    });
    c.programs.forEach(function (P) {
      P.members.forEach(function (B) {
        var bal = r2(B.balance - (offP[P.id + '|' + B.id] || 0)); if (Math.abs(bal) < 0.005) return;
        ptx[ids.ptx[pi++]] = { g: P.id, m: B.id, d: jan1, p: bal > 0 ? 'RELEASE' : 'PAYMENT', a: Math.abs(bal), r: note, bf: true };
      });
    });
    var snap = {}; ['settings', 'members', 'coll', 'loanTrans', 'expenses', 'programs', 'programTrans', 'plans', 'planDone'].forEach(function (k) { if (db[k] && Object.keys(db[k]).length) snap[k] = db[k]; });
    up['archive/' + y] = { closedAt: n(meta.at), by: String(meta.by || '').slice(0, 80), next: ny,
      summary: { members: plan.rows.length, takeHome: plan.takeHome, carried: plan.carry, paidOut: plan.payout, loans: plan.loans, loanOut: plan.loanOut, programs: plan.programs, cashClose: plan.cashClose, cashOpen: plan.cashOpen, coopFund: plan.coopFund },
      data: snap };
    up['pastYears/' + y] = past;
    up.coll = coll; up.loanTrans = lt; up.expenses = null; up.programTrans = ptx; up.planDone = null;
    up['settings/year'] = ny;
    var os = firstSameWeekday(settingsOf(db.settings).osfStart, ny); if (os) up['settings/osfStart'] = os;
    Object.keys(db.plans || {}).forEach(function (id) {
      var g = db.plans[id] || {};
      if (!meta.keepPlans) { up['plans/' + id] = null; return; }
      if (isISO(g.due)) { var nd = (yearOf(g.due) + 1) + g.due.slice(4); up['plans/' + id + '/due'] = isISO(nd) && fromUTC(toUTC(nd)) === nd ? nd : addDays(g.due, 365); }
    });
    return up;
  }
  /* Undo of a close: puts the archived year back exactly as it was. */
  function reopenBuild(db, year, arch) {
    var d = (arch && arch.data) || {}, up = {}, old = d.members || {};
    ['coll', 'loanTrans', 'expenses', 'programTrans', 'plans', 'planDone'].forEach(function (k) { up[k] = d[k] || null; });
    up['settings/year'] = n((d.settings || {}).year) || year;
    up['settings/osfStart'] = isISO((d.settings || {}).osfStart) ? d.settings.osfStart : null;
    Object.keys(db.members || {}).forEach(function (id) { up['members/' + id + '/lb'] = old[id] && n(old[id].lb) ? n(old[id].lb) : null; });
    up['pastYears/' + year] = null; up['archive/' + year] = null;
    return up;
  }

  /* ======================================================================
     Distribution (bigayan) and settlement: what one member is owed, less what they still owe the coop.
       settleInput(c, id) / settleInputAccount(A, pub)  – the figures of one member, from the whole book or from their published account book
       settle(x, o)   – the statement: contribution + OSF + earnings - expense share = take-home; then, when o.offset is not false,
                        unpaid loans (interest first, then principal, then penalty) and program balances are taken off it.
                        Interest paid this way earns the borrower their usual part back (o.personalShare %), as any interest payment does.
       exitBuild()    – the records for a member who leaves before the year ends.
     All pure: nothing is written here.
     ====================================================================== */
  function roundTo(v, step) { step = n(step); return step > 0 ? r2(Math.round((n(v) + 1e-9) / step) * step) : r2(v); }
  /* How a net amount is split between next year's beginning balance and what is handed out now. */
  function distSplit(net, collection, mode, keep, step) {
    net = Math.max(0, n(net));
    var carry = mode === 'carry' ? net : mode === 'capital' ? Math.min(net, Math.max(0, n(collection))) : mode === 'keep' ? Math.min(net, Math.max(0, r2(n(keep)))) : 0;
    var pay = Math.max(0, roundTo(net - carry, step));
    return { carry: r2(carry), payout: r2(pay), rounding: r2(net - carry - pay) };
  }
  function loanDues(L) {
    var out = Math.max(0, r2(n(L.outstanding))), pr = Math.min(out, Math.max(0, r2(n(L.amount) - n(L.principalPaid))));
    return { id: L.id, type: L.type, released: L.released || '', due: L.due || '', amount: n(L.amount), interest: r2(out - pr), principal: pr, penalty: Math.max(0, r2(n(L.penalty))) };
  }
  function byMonthOf(hist, year) { var out = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; list(hist).forEach(function (h) { if (h && yearOf(h.d) === year) out[monthOf(h.d) - 1] += n(h.a); }); return out.map(r2); }
  function settleShape(M, year, trans) {
    var pays = 0, opening = 0, bonus = 0;
    list(trans).forEach(function (t) { if (t.p === 'COLLECTION') { if (t.bf) opening += n(t.a); else pays++; } if (t.p === 'I EARNED' || t.p === 'REFERRAL BONUS') bonus += n(t.a); });
    return { id: M.id, name: M.name, year: year, joined: M.joined || '', terms: M.terms || '', left: M.left || '', collection: r2(M.collection), monthly: list(M.monthly).map(r2), payments: pays, opening: r2(opening), bonus: bonus };
  }
  function settleInput(c, id) {
    var M = c.byId[id]; if (!M) return null;
    var d = null; c.dividend.rows.forEach(function (r) { if (r.id === id) d = r; });
    var x = settleShape(M, c.year, M.trans);
    x.asOf = c.today; x.active = !!d; x.osf = M.osfTotal; x.osfWeeks = Object.keys(M.osfPaid).length; x.share = M.share; x.own = M.personal - x.bonus; x.earnMonthly = byMonthOf(M.history, c.year);
    x.expenseShare = d ? d.expenseShare : 0;
    x.fines = x.active ? (M.fines || []).map(function (f) { return { id: f.id, name: f.name, a: f.a }; }) : [];
    x.loans = M.loans.filter(function (L) { return !L.isPaid; }).map(loanDues);
    x.programs = (M.programs || []).filter(function (P) { return P.balance > 0.004; }).map(function (P) { return { id: P.id, name: P.name, balance: r2(P.balance) }; });
    return x;
  }
  /* The same from a member's own (hydrated) account book and the coop summary every member may read. */
  function settleInputAccount(A, pub, today) {
    if (!A) return null;
    var sm = (pub && pub.summary) || {}, x = settleShape(A, n(A.year), A.trans);
    x.asOf = isISO(today) ? today : todayISO(); x.active = n(A.collection) > 0; x.osf = n(A.osfTotal); x.osfWeeks = list(A.osfPaid).length; x.share = n(A.share); x.own = n(A.personal) - x.bonus; x.earnMonthly = byMonthOf(A.history, n(A.year));
    x.expenseShare = x.active && n(sm.active) > 0 ? -(sm.expShare != null ? n(sm.expShare) : n(sm.expenses)) / n(sm.active) : 0;
    x.fines = x.active ? list(A.vouchers).map(function (v) { return { id: v.id, name: v.name, a: voucherFine(v, A.earnings, A.collection) }; }).filter(function (f) { return f.a > 0; }) : [];
    x.loans = list(A.loans).filter(function (L) { return !L.isPaid; }).map(loanDues);
    x.programs = list(A.programs).filter(function (P) { return n(P.balance) > 0.004; }).map(function (P) { return { id: P.id, name: P.name, balance: r2(n(P.balance)) }; });
    return x;
  }
  function settle(x, o) {
    o = o || {};
    var inE = o.earnings !== false, inO = o.osf !== false, inX = o.expenses !== false, off = o.offset !== false, p = Math.max(0, Math.min(100, n(o.personalShare))) / 100;
    var coll = r2(x.collection), osf = inO ? r2(x.osf) : 0, eRaw = inE ? n(x.share) + n(x.own) + n(x.bonus) : 0, earnings = r2(eRaw);
    // taken off the earnings (ROI) first: tithes and the sustainability fund; then what a member owes for strict vouchers they did not complete
    var tithes = x.active && inE ? fundCut(o.s, 'tithes', eRaw) : 0, sustain = x.active && inE ? fundCut(o.s, 'sf', eRaw) : 0, xe = x.active && inX ? n(x.expenseShare) : 0;
    var pre = n(x.collection) + (inO ? n(x.osf) : 0) + eRaw - tithes - sustain + xe, room = Math.max(0, pre), fines = x.active ? list(x.fines).map(function (f) { var a = r2(Math.min(Math.max(0, n(f.a)), room)); room = r2(room - a); return { id: f.id, name: f.name, a: a }; }).filter(function (f) { return f.a > 0.004; }) : [];
    var fineTotal = r2(fines.reduce(function (a, f) { return a + f.a; }, 0));
    var take = x.active ? r2(pre - fineTotal) : 0, g0 = Math.max(0, take);
    var shared = inE ? r2(x.share) : 0, bonus = inE ? r2(x.bonus) : 0;
    var loans = list(x.loans).map(function (L) { var c = {}, k; for (k in L) c[k] = L[k]; c.paid = { interest: 0, principal: 0, penalty: 0 }; return c; });
    var progs = list(x.programs).map(function (P) { return { id: P.id, name: P.name, balance: r2(P.balance), paid: 0 }; });
    var owed = r2(loans.reduce(function (a, L) { return a + L.interest + L.principal + L.penalty; }, 0) + progs.reduce(function (a, P) { return a + P.balance; }, 0));
    var rebate = 0, avail = g0;
    if (off && owed > 0.004 && g0 > 0.004) {
      var I = r2(loans.reduce(function (a, L) { return a + L.interest; }, 0)), q = inE ? p : 0;
      // interest first: the borrower's own part of it comes straight back, so slightly more interest can be covered than what is on hand
      var budget = I <= 0.004 ? 0 : (q >= 1 || g0 >= (1 - q) * I) ? I : Math.min(I, r2(g0 / (1 - q))), guard = 0;
      var spread = function (b) { var left = b, back = 0; loans.forEach(function (L) { var a = r2(Math.min(L.interest, left)); L.paid.interest = a; left = r2(left - a); back += r2(a * q); }); return r2(back); };
      rebate = spread(budget);
      while (r2(budget - rebate) > g0 + 1e-9 && guard++ < 200) { budget = r2(budget - 0.01); rebate = spread(budget); }
      avail = r2(g0 + rebate - budget);
      ['principal', 'penalty'].forEach(function (k) { loans.forEach(function (L) { var a = r2(Math.min(L[k], avail)); L.paid[k] = a; avail = r2(avail - a); }); });
      progs.forEach(function (P) { var a = r2(Math.min(P.balance, avail)); P.paid = a; avail = r2(avail - a); });
    }
    var deducted = 0;
    loans.forEach(function (L) {
      L.paidTotal = r2(L.paid.interest + L.paid.principal + L.paid.penalty); L.left = r2(L.interest + L.principal + L.penalty - L.paidTotal); deducted += L.paidTotal;
      L.settled = L.paidTotal > 0.004 && r2(L.interest + L.principal - L.paid.interest - L.paid.principal) < 0.005;
    });
    progs.forEach(function (P) { P.left = r2(P.balance - P.paid); deducted += P.paid; });
    deducted = r2(deducted);
    return {
      id: x.id, name: x.name, year: x.year, asOf: x.asOf || '', active: !!x.active, joined: x.joined || '', terms: x.terms || '', monthly: list(x.monthly), payments: n(x.payments), opening: n(x.opening), osfWeeks: n(x.osfWeeks), earnMonthly: list(x.earnMonthly),
      collection: coll, osf: osf, osfPaid: r2(x.osf), shared: shared, bonus: bonus, own: r2(earnings - shared - bonus), earnings: earnings,
      expenseShare: x.active ? r2(xe) : 0, tithes: tithes, sustain: sustain, fines: fines, fineTotal: fineTotal, takeHome: take, rebate: rebate, loans: loans, programs: progs,
      owed: owed, deducted: deducted, unpaid: r2(owed - deducted), net: r2(g0 + rebate - deducted), opts: { earnings: inE, osf: inO, expenses: inX, offset: off }
    };
  }
  /* The statement kept with a distribution: the figures plus what the member chose. */
  function distStatement(row, plan) {
    var o = {}, k; for (k in row.st) o[k] = row.st[k];
    o.kind = 'year'; o.mode = row.mode; o.carry = row.carry; o.payout = row.payout; o.rounding = row.rounding; o.next = plan.next;
    return o;
  }
  /* Putting a release in the book.  A member who is paid out (at the distribution, or on leaving early) is closed in the book that day:
       – their contribution is withdrawn, so they take no part in anything the coop earns afterwards;
       – the OSF and earnings that go with it are recorded as paid out (EARNINGS WITHDRAWAL);
       – what the coop keeps back is recorded for what it is: CARRIED (next year's beginning balance), TITHES and SUSTAINABILITY (set aside, not in the cash on hand),
         and COOP EARNINGS for the rest (their share of expenses, fines for missed vouchers, rounding);
       – loans and program balances that were deducted are recorded as paid.
     The cash on hand therefore goes down by exactly what was handed over and what was set aside.
     st = the statement, paid = what is handed to them, meta = { d, W (contribution to withdraw, default the statement's), left, note }. */
  function bookParts(st, paid, meta) {
    meta = meta || {};
    var W = meta.W != null ? Math.max(0, n(meta.W)) : Math.max(0, n(st.collection)), Y = r2(n(st.osf) + n(st.earnings)), c = r2(Math.max(0, n(st.carry))), t = r2(Math.max(0, n(st.tithes))), f = r2(Math.max(0, n(st.sustain))), paidL = 0;
    list(st.loans).forEach(function (L) { ['interest', 'principal', 'penalty'].forEach(function (k) { if (n(L.paid && L.paid[k]) > 0.004) paidL += n(L.paid[k]); }); });
    return { W: r2(W), Y: Y, c: c, t: t, f: f, paidL: r2(paidL), o: r2(W + Y - c - t - f - n(paid) - paidL) };
  }
  function exitNeed(st, paid, meta) {
    var loan = 0, ptx = 0, P = bookParts(st, paid, meta);
    list(st.loans).forEach(function (L) { ['interest', 'principal', 'penalty'].forEach(function (k) { if (n(L.paid && L.paid[k]) > 0.004) loan++; }); });
    list(st.programs).forEach(function (g) { if (n(g.paid) > 0.004) ptx++; });
    return { coll: [P.W, P.Y, P.c, P.t, P.f].filter(function (v) { return v > 0.004; }).length + (Math.abs(P.o) > 0.004 ? 1 : 0), loan: loan, ptx: ptx };
  }
  function exitBuild(st, paid, ids, meta) {
    meta = meta || {};
    var d = meta.d, up = {}, ci = 0, li = 0, pi = 0, note = meta.note || 'Deducted on leaving the coop', why = meta.why || 'leaving the coop', P = bookParts(st, paid, meta);
    list(st.loans).forEach(function (L) {
      [['INTEREST PAY', 'interest'], ['PAYMENT', 'principal'], ['PENALTY', 'penalty']].forEach(function (k) {
        var a = n(L.paid && L.paid[k[1]]); if (!(a > 0.004)) return;
        up['loanTrans/' + ids.loan[li++]] = { m: st.id, d: d, p: k[0], a: a, l: L.id, r: note };
      });
    });
    list(st.programs).forEach(function (g) { if (n(g.paid) > 0.004) up['programTrans/' + ids.ptx[pi++]] = { g: g.id, m: st.id, d: d, p: 'PAYMENT', a: g.paid, r: note }; });
    function row(p, a, r) { if (a > 0.004) up['coll/' + ids.coll[ci++]] = { m: st.id, d: d, p: p, a: a, r: r }; }
    row('WITHDRAWAL', P.W, 'Contribution returned on ' + why);
    row('EARNINGS WITHDRAWAL', P.Y, 'OSF and earnings paid out on ' + why);
    row('CARRIED', P.c, 'Kept as the beginning balance of next year');
    row('TITHES', P.t, 'Tithes taken from earnings');
    row('SUSTAINABILITY', P.f, 'Sustainability fund taken from earnings');
    if (P.o > 0.004) up['coll/' + ids.coll[ci++]] = { m: st.id, d: d, p: 'COOP EARNINGS', a: P.o, r: clipText('Kept by the coop on ' + why + ': ' + st.id + (n(st.fineTotal) > 0.004 ? ' (incl. ' + fmtInt(st.fineTotal) + ' for missed vouchers)' : ''), 200) };
    else if (P.o < -0.004) up['coll/' + ids.coll[ci++]] = { m: '-', d: d, p: 'COOP SHORTFALL', a: -P.o, r: 'Paid out more than the book held when ' + st.id + ' was released' };
    if (meta.left) up['members/' + st.id + '/left'] = d;
    return up;
  }
  function clipText(v, k) { return String(v == null ? '' : v).slice(0, k); }

  /* Next sequential ID such as C-0763 / L-0036 / E-002 / ID-021. */
  function nextId(prefix, pad, existing) {
    var max = 0, re = new RegExp('^' + prefix + '-(\\d+)');
    (existing || []).forEach(function (id) { var m = re.exec(id); if (m && +m[1] > max) max = +m[1]; });
    return function () { max += 1; return prefix + '-' + String(max).padStart(pad, '0'); };
  }

  return {
    MONTHS: MONTHS, DEFAULTS: DEFAULTS, COLL_TYPES: COLL_TYPES, LOAN_TYPES: LOAN_TYPES, LOAN_TIERS: LOAN_TIERS,
    compute: compute, buildAccount: buildAccount, hydrateAccount: hydrateAccount, buildPublic: buildPublic, hydratePublic: hydratePublic,
    tuboRule: tuboRule, tuboCredited: tuboCredited, tuboSplit: tuboSplit,
    closePlan: closePlan, closeBuild: closeBuild, reopenBuild: reopenBuild, firstSameWeekday: firstSameWeekday,
    settle: settle, settleInput: settleInput, settleInputAccount: settleInputAccount, distStatement: distStatement, distSplit: distSplit, exitNeed: exitNeed, exitBuild: exitBuild, bookParts: bookParts, voucherFine: voucherFine, fundCut: fundCut, penaltyUnit: penaltyUnit, roundTo: roundTo,
    settingsOf: settingsOf, loanDerive: loanDerive, dueDateFor: dueDateFor, osfWeeks: osfWeeks, nextOsfDates: nextOsfDates, nextId: nextId,
    isLoanRow: isLoanRow, isInterestPay: isInterestPay, isPrincipalPay: isPrincipalPay, isPenaltyRow: isPenaltyRow, isRotational: isRotational,
    addDays: addDays, dayDiff: dayDiff, monthOf: monthOf, yearOf: yearOf, todayISO: todayISO, isISO: isISO, fmtInt: fmtInt, list: list, r2: r2
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GWEngine;
