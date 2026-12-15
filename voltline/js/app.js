(function () {
  'use strict';

  var $ = function (selector, ctx) { return (ctx || document).querySelector(selector); };
  var $$ = function (selector, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(selector)); };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------- Booking configuration ---------- */
  Booking.init({
    storageKey: 'voltline-bookings',
    refPrefix: 'VL',
    brand: 'Voltline EV & Hybrid',
    locationLine: '1420 Elliott Ave W, Seattle, WA 98119',
    closedDays: [0],
    openDaysToShow: 8,
    slotTimes: ['08:00', '09:30', '11:00', '13:30', '15:00', '16:30'],
    submitLabel: 'Confirm booking',
    confirmedEyebrow: 'Service reserved',
    confirmTitle: "You're on the schedule",
    confirmText: "We've reserved a high-voltage-safe bay and a certified EV technician for your visit. We'll send a reminder before you arrive.",
    confirmNote: 'This booking is saved on this device. Need to change something? Call (206) 555-0182.',
    icsDescription: 'Please arrive 10 minutes early and bring both keys. Call Voltline at (206) 555-0182 if you need to reschedule.',
    buildBooking: function (booking) {
      booking.vehicleSummary = booking.fields.vehicle || '';
      booking.vehicleLabel = 'Vehicle';
    },
    extraConfirmRows: function (booking) {
      var rows = '';
      if (booking.servicePrice && booking.servicePrice !== '$0') {
        rows += '<div class="confirm__row"><dt>Estimate from</dt><dd>' + esc(booking.servicePrice) + '</dd></div>';
      }
      if (booking.fields.loaner) {
        rows += '<div class="confirm__row"><dt>Loaner EV</dt><dd>Requested, subject to availability</dd></div>';
      }
      return rows;
    }
  });

  /* ---------- Battery health check ---------- */
  var BH_QUESTIONS = [
    {
      key: 'vehicle',
      title: 'What are you driving?',
      options: [
        { value: 'ev-new', label: 'Full EV — 2020 or newer', sub: 'Battery-electric, recent model year' },
        { value: 'ev-old', label: 'Full EV — 2019 or older', sub: 'Battery-electric, earlier generation' },
        { value: 'phev', label: 'Plug-in hybrid', sub: 'Has both a charge port and a gas engine' },
        { value: 'hybrid', label: 'Hybrid (not plug-in)', sub: 'Self-charging hybrid' }
      ]
    },
    {
      key: 'range',
      title: 'How does your range compare with when it was new?',
      options: [
        { value: 'same', label: 'About the same', sub: 'Little or no noticeable change' },
        { value: 'slight', label: '5–10% less', sub: 'A small, gradual drop' },
        { value: 'noticeable', label: '10–20% less', sub: 'Clearly shorter than it used to be' },
        { value: 'steep', label: 'More than 20% less, or a sudden drop', sub: 'Big change, or it happened quickly' }
      ]
    },
    {
      key: 'charging',
      title: 'How do you usually charge?',
      options: [
        { value: 'l2', label: 'Mostly home Level 2', sub: '240V wall charger' },
        { value: 'mix', label: 'A mix of home & public', sub: 'Level 2 at home plus fast chargers on trips' },
        { value: 'dc', label: 'Mostly DC fast charging', sub: 'Public fast chargers most weeks' },
        { value: 'l1', label: 'Mostly a standard 120V outlet', sub: 'Level 1 trickle charging' }
      ]
    },
    {
      key: 'symptoms',
      title: 'Any warning signs right now?',
      options: [
        { value: 'none', label: 'None — just checking', sub: 'Everything feels normal' },
        { value: 'charging', label: 'Slow charging or charge-port issues', sub: 'Charging stops, errors or gets noticeably slower' },
        { value: 'power', label: 'Reduced power or turtle mode', sub: 'Limited acceleration or power output' },
        { value: 'light', label: 'Warning light or service message', sub: 'Battery, high-voltage or service alert' }
      ]
    }
  ];

  var BH_RULES = {
    vehicle: { 'ev-new': 0, 'ev-old': -6, phev: -4, hybrid: -5 },
    range: { same: 0, slight: -5, noticeable: -13, steep: -24 },
    charging: { l2: 0, mix: -3, dc: -8, l1: -5 },
    symptoms: { none: 0, charging: -16, power: -32, light: -20 }
  };

  var BH_BANDS = {
    strong: {
      tag: 'Strong health',
      title: 'Your pack is aging gracefully.',
      color: 'var(--lime)',
      text: 'Nothing in your answers waves a red flag. Keep daily charging in the 20–80% band, avoid leaving it parked at 100% in the heat, and book a baseline scan if it has been more than a year.'
    },
    watch: {
      tag: 'Keep an eye on it',
      title: 'Worth a closer look.',
      color: 'var(--amber)',
      text: 'Some answers point to normal aging — or to a module drifting out of balance. A module-level scan will tell you which, and whether a rebalance or repair is worth doing now rather than later.'
    },
    soon: {
      tag: 'Book a diagnostic',
      title: 'Time for a proper battery check.',
      color: 'var(--coral)',
      text: 'Sudden range drops, charging trouble or reduced power are worth diagnosing early. We test module balance, insulation and charging health, then give you a written plan before any repair.'
    }
  };

  var bhIndex = 0;
  var bhAnswers = {};
  var bhCard = $('[data-bh-card]');
  var bhBody = $('[data-bh-body]');
  var bhStep = $('[data-bh-step]');
  var bhProgress = $('[data-bh-progress]');

  function renderBhProgress() {
    if (!bhProgress) return;
    $$('span', bhProgress).forEach(function (bar, i) {
      bar.classList.toggle('is-done', i <= bhIndex);
    });
  }

  function renderBhQuestion() {
    if (!bhCard || !bhBody) return;
    var q = BH_QUESTIONS[bhIndex];
    renderBhProgress();
    if (bhStep) bhStep.textContent = 'Question ' + (bhIndex + 1) + ' of 4';
    bhBody.innerHTML =
      '<h3 class="bh-question" tabindex="-1" data-bh-heading>' + esc(q.title) + '</h3>' +
      '<div class="bh-options">' +
        q.options.map(function (opt) {
          return '<button type="button" class="bh-option" data-bh-choice="' + esc(opt.value) + '">' +
            '<span><strong>' + esc(opt.label) + '</strong><small>' + esc(opt.sub) + '</small></span>' +
            '<svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>';
        }).join('') +
      '</div>' +
      (bhIndex > 0 ? '<button type="button" class="bh-back" data-bh-back>← Previous question</button>' : '');
    var heading = $('[data-bh-heading]', bhBody);
    if (heading) heading.focus({ preventScroll: true });
  }

  function computeBhResult() {
    var score = 100;
    Object.keys(BH_RULES).forEach(function (key) {
      score += BH_RULES[key][bhAnswers[key]] || 0;
    });
    if (bhAnswers.symptoms === 'power' && score >= 70) score = 69;
    if ((bhAnswers.symptoms !== 'none' || bhAnswers.range === 'steep') && score >= 88) score = 84;
    score = Math.max(25, Math.min(100, Math.round(score)));
    var bandKey = score >= 88 ? 'strong' : (score >= 70 ? 'watch' : 'soon');
    return { score: score, band: BH_BANDS[bandKey] };
  }

  function renderBhResult() {
    if (!bhCard || !bhBody) return;
    var result = computeBhResult();
    var band = result.band;
    renderBhProgress();
    if (bhStep) bhStep.textContent = 'Your result';
    var circumference = 364.42;
    var offset = circumference * (1 - result.score / 100);
    bhBody.innerHTML =
      '<div class="bh-result">' +
        '<div class="bh-gauge" role="img" aria-label="Estimated battery health score: ' + result.score + ' out of 100">' +
          '<svg viewBox="0 0 150 150" aria-hidden="true">' +
            '<circle class="track" cx="75" cy="75" r="58"></circle>' +
            '<circle class="value" cx="75" cy="75" r="58" stroke-dasharray="' + circumference + '" stroke-dashoffset="' + circumference + '" style="stroke:' + band.color + '"></circle>' +
          '</svg>' +
          '<div class="bh-gauge__num"><strong>' + result.score + '</strong><span>Health score</span></div>' +
        '</div>' +
        '<span class="bh-band" style="color:' + band.color + '">' + esc(band.tag) + '</span>' +
        '<h3 tabindex="-1" data-bh-result-heading>' + esc(band.title) + '</h3>' +
        '<p>' + esc(band.text) + '</p>' +
        '<div class="bh-result__actions">' +
          '<button type="button" class="btn btn--primary" data-open-booking data-service="battery">Book a battery check <svg class="icon icon--arrow" aria-hidden="true"><use href="#i-arrow"/></svg></button>' +
          '<button type="button" class="btn btn--ghost" data-bh-retake>Retake check</button>' +
        '</div>' +
      '</div>';
    var ring = $('.bh-gauge .value', bhBody);
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        if (ring) ring.style.strokeDashoffset = String(offset);
      });
    });
    var heading = $('[data-bh-result-heading]', bhBody);
    if (heading) heading.focus({ preventScroll: true });
  }

  function initBatteryCheck() {
    if (!bhCard || !bhBody) return;
    bhCard.addEventListener('click', function (event) {
      var choice = event.target.closest('[data-bh-choice]');
      if (choice) {
        var q = BH_QUESTIONS[bhIndex];
        bhAnswers[q.key] = choice.dataset.bhChoice;
        if (bhIndex >= BH_QUESTIONS.length - 1) {
          renderBhResult();
        } else {
          bhIndex++;
          renderBhQuestion();
        }
        return;
      }
      if (event.target.closest('[data-bh-back]')) {
        if (bhIndex > 0) { bhIndex--; renderBhQuestion(); }
        return;
      }
      if (event.target.closest('[data-bh-retake]')) {
        bhIndex = 0;
        bhAnswers = {};
        renderBhQuestion();
      }
    });
    renderBhQuestion();
  }

  /* ---------- EV savings calculator ---------- */
  var SAVINGS_DEFAULTS = { miles: 1100, gasPrice: 4.30, mpg: 27, rate: 14, eff: 3.2 };
  var CALC_FORMATS = {
    miles: function (v) { return Math.round(v).toLocaleString('en-US') + ' mi'; },
    gasPrice: function (v) { return '$' + Number(v).toFixed(2); },
    mpg: function (v) { return Math.round(v) + ' mpg'; },
    rate: function (v) { return Math.round(v) + '¢/kWh'; },
    eff: function (v) { return Number(v).toFixed(1) + ' mi/kWh'; }
  };

  function dollars(n) { return '$' + Math.round(Math.abs(n)).toLocaleString('en-US'); }
  function signedDollars(n) { return (n < 0 ? '−' : '') + dollars(n); }
  function setText(selector, value) { $$(selector).forEach(function (el) { el.textContent = value; }); }

  function updateSavings() {
    var inputs = $$('[data-calc]');
    if (!inputs.length) return;
    var values = {};
    inputs.forEach(function (input) {
      var key = input.dataset.calc;
      var value = Number(input.value);
      values[key] = value;
      var min = Number(input.min);
      var max = Number(input.max);
      var pct = max > min ? ((value - min) / (max - min)) * 100 : 50;
      input.style.setProperty('--fill', pct.toFixed(1) + '%');
      var out = $('[data-calc-out="' + key + '"]');
      if (out) out.textContent = CALC_FORMATS[key](value);
    });
    var gasMonthly = (values.miles / values.mpg) * values.gasPrice;
    var evMonthly = (values.miles / values.eff) * (values.rate / 100);
    var savings = gasMonthly - evMonthly;
    var annual = savings * 12;
    var fiveYear = annual * 5;
    var gallonsPerYear = (values.miles * 12) / values.mpg;
    var co2Tons = (gallonsPerYear * 19.6) / 2000;
    var maxCost = Math.max(gasMonthly, evMonthly, 1);

    var savingsEl = $('[data-calc-savings]');
    var periodEl = $('[data-calc-savings-period]');
    var labelEl = $('[data-calc-savings-label]');
    if (savingsEl) savingsEl.textContent = (savings < 0 ? '−' : '') + dollars(savings);
    if (periodEl) periodEl.textContent = savings < 0 ? '/ month more' : '/ month';
    if (labelEl) {
      labelEl.textContent = savings < 0
        ? 'At these inputs, the gasoline car costs less to fuel each month.'
        : 'Estimated monthly fuel savings compared with a gasoline car.';
    }
    setText('[data-calc-gas]', dollars(gasMonthly));
    setText('[data-calc-ev]', dollars(evMonthly));
    setText('[data-calc-ev2]', dollars(evMonthly));
    setText('[data-calc-annual]', signedDollars(annual));
    setText('[data-calc-five]', signedDollars(fiveYear));
    setText('[data-calc-co2]', co2Tons >= 1 ? co2Tons.toFixed(1) + ' tons/yr' : Math.round(co2Tons * 2000).toLocaleString('en-US') + ' lb/yr');
    var gasBar = $('[data-calc-gas-bar]');
    var evBar = $('[data-calc-ev-bar]');
    if (gasBar) gasBar.style.width = Math.round((gasMonthly / maxCost) * 100) + '%';
    if (evBar) evBar.style.width = Math.round((evMonthly / maxCost) * 100) + '%';
  }

  function initSavings() {
    var inputs = $$('[data-calc]');
    if (!inputs.length) return;
    inputs.forEach(function (input) {
      input.addEventListener('input', updateSavings);
    });
    var reset = $('[data-calc-reset]');
    if (reset) {
      reset.addEventListener('click', function () {
        inputs.forEach(function (input) {
          var key = input.dataset.calc;
          if (key in SAVINGS_DEFAULTS) input.value = SAVINGS_DEFAULTS[key];
        });
        updateSavings();
      });
    }
    updateSavings();
  }

  initBatteryCheck();
  initSavings();
})();
