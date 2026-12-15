(function () {
  'use strict';

  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));
  const esc = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const fmtMoney = (n) => {
    const value = Number(n) || 0;
    return '$' + (Number.isInteger(value) ? value.toLocaleString('en-US') : value.toFixed(2));
  };

  /* ------------------------------------------------------------------
     Locations + live waits
  ------------------------------------------------------------------ */
  const LOCATIONS = {
    cactus: { short: 'Cactus Rd', address: '4520 E Cactus Rd, Phoenix, AZ 85032', name: 'Cactus Rd — 4520 E Cactus Rd, Phoenix, AZ 85032' },
    camelback: { short: 'Camelback Rd', address: '1717 W Camelback Rd, Phoenix, AZ 85015', name: 'Camelback Rd — 1717 W Camelback Rd, Phoenix, AZ 85015' }
  };

  function isOpenAt(d) {
    const h = d.getHours() + d.getMinutes() / 60;
    return d.getDay() === 0 ? (h >= 8 && h < 17) : (h >= 7 && h < 19);
  }
  const openTimeLabel = (d) => (d.getDay() === 0 ? '8 AM' : '7 AM');

  function waitMinutes(loc, d) {
    const h = d.getHours();
    let m = loc === 'cactus' ? 8 + ((h * 2) % 5) * 2 : 15 + ((h * 3) % 4) * 3;
    if (h >= 11 && h <= 13) m += 6;
    if (h >= 16 && h <= 18) m += 10;
    return m;
  }

  function waitInfo(loc, d) {
    const now = d || new Date();
    if (isOpenAt(now)) return { open: true, minutes: waitMinutes(loc, now) };
    const h = now.getHours() + now.getMinutes() / 60;
    const openHour = now.getDay() === 0 ? 8 : 7;
    let label;
    if (h < openHour) label = openTimeLabel(now);
    else label = openTimeLabel(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    return { open: false, label };
  }

  function renderWaits() {
    const now = new Date();
    ['cactus', 'camelback'].forEach((loc) => {
      const info = waitInfo(loc, now);
      $$('[data-wait="' + loc + '"]').forEach((el) => {
        const short = el.hasAttribute('data-wait-short');
        el.textContent = info.open
          ? '~' + info.minutes + ' min' + (short ? '' : ' wait')
          : 'Opens ' + info.label;
        el.setAttribute('data-state', info.open ? 'open' : 'closed');
      });
      $$('[data-wait-dot="' + loc + '"]').forEach((dot) => dot.setAttribute('data-state', info.open ? 'open' : 'closed'));
      $$('[data-wait-label="' + loc + '"]').forEach((el) => {
        el.textContent = info.open ? 'Current wait' : 'Next opening';
      });
      $$('[data-wait-status="' + loc + '"]').forEach((el) => {
        el.textContent = info.open
          ? LOCATIONS[loc].short + ' · open now'
          : LOCATIONS[loc].short + ' · opens ' + info.label;
      });
    });
  }

  /* ------------------------------------------------------------------
     Tire finder
  ------------------------------------------------------------------ */
  const TIRE_SIZES = {
    '205/55R16': { mult: 1.0 },
    '225/65R17': { mult: 1.12 },
    '235/60R18': { mult: 1.25 },
    '265/70R17': { mult: 1.12 },
    '235/40R18': { mult: 1.25 },
    '275/55R20': { mult: 1.42 }
  };
  const TIRE_LINES = {
    roadmate: { name: 'Roadmate Touring', base: 95 },
    vantage: { name: 'Vantage All-Season', base: 125 },
    northpeak: { name: 'Northpeak Grand Touring', base: 160 }
  };
  const INSTALL_PER_TIRE = 25;
  const tireSizeEl = $('[data-tire-size]');
  const tireQtyEl = $('[data-tire-qty]');
  const tireSizeOut = $('[data-tire-size-out]');

  function tirePriceFor(lineKey, size, qty) {
    const line = TIRE_LINES[lineKey];
    const sizeInfo = TIRE_SIZES[size] || TIRE_SIZES['225/65R17'];
    const unit = Math.round((line.base + INSTALL_PER_TIRE) * sizeInfo.mult);
    return { unit, total: unit * qty, name: line.name, size, qty };
  }

  function updateTires() {
    if (!tireSizeEl || !tireQtyEl) return;
    const size = tireSizeEl.value;
    const qty = Number(tireQtyEl.value) || 4;
    Object.keys(TIRE_LINES).forEach((key) => {
      const card = $('[data-tire-card="' + key + '"]');
      if (!card) return;
      const price = tirePriceFor(key, size, qty);
      const unitEl = $('[data-tire-unit]', card);
      const totalEl = $('[data-tire-total]', card);
      const labelEl = $('[data-tire-total-label]', card);
      if (unitEl) unitEl.textContent = fmtMoney(price.unit);
      if (totalEl) totalEl.textContent = fmtMoney(price.total);
      if (labelEl) labelEl.textContent = qty === 4 ? 'Set of 4 installed' : qty === 2 ? 'Pair installed' : 'Single tire installed';
    });
    if (tireSizeOut) tireSizeOut.textContent = size;
  }
  if (tireSizeEl) tireSizeEl.addEventListener('change', updateTires);
  if (tireQtyEl) tireQtyEl.addEventListener('change', updateTires);

  document.addEventListener('click', (event) => {
    const reserve = event.target.closest('[data-reserve-tire]');
    if (!reserve || !tireSizeEl || !tireQtyEl) return;
    const key = reserve.getAttribute('data-reserve-tire');
    if (!TIRE_LINES[key]) return;
    const size = tireSizeEl.value;
    const qty = Number(tireQtyEl.value) || 4;
    const price = tirePriceFor(key, size, qty);
    const qtyPhrase = qty === 4 ? 'set of 4' : qty === 2 ? 'pair' : 'single tire';
    const notes = 'Tire reservation: ' + price.name + ' ' + size + ' ×' + qty + ' — ' + fmtMoney(price.total) + ' installed (' + qtyPhrase + ').';
    Booking.open({
      service: 'tires',
      coupon: qty === 4 ? 'TIRES50' : '',
      notes: notes
    });
  });

  /* ------------------------------------------------------------------
     Coupons
  ------------------------------------------------------------------ */
  const COUPONS = {
    SYNTH15: { code: 'SYNTH15', service: 'synthetic', discount: 15, label: '$15 off full synthetic' },
    TIRES50: { code: 'TIRES50', service: 'tires', discount: 50, label: '$50 off a set of 4 tires' },
    WIPER5: { code: 'WIPER5', service: 'wipers', discount: 5, label: 'Free wiper install + $5 off a pair' }
  };
  const SERVICE_BASE = { oil: 59.99, synthetic: 84.99, tires: 100, brakes: 0, battery: 189, wipers: 19 };
  const SERVICE_LABEL = {
    oil: 'Signature Oil Change',
    synthetic: 'Full Synthetic Oil Change',
    tires: 'Tire Installation (set of 4)',
    brakes: 'Brake Check',
    battery: 'Battery Test & Install',
    wipers: 'Wipers & Filters'
  };

  const normalizeCode = (value) => String(value || '').trim().toUpperCase();

  function couponCheck(raw, serviceValue) {
    const code = normalizeCode(raw);
    if (!code) return { code: '', coupon: null, valid: true, error: '' };
    const coupon = COUPONS[code];
    if (!coupon) {
      return { code, coupon: null, valid: false, error: code + " isn't one of our codes. Try SYNTH15, TIRES50 or WIPER5." };
    }
    if (coupon.service !== serviceValue) {
      return { code, coupon: null, valid: false, error: code + ' applies to ' + SERVICE_LABEL[coupon.service] + '. Pick that service or remove the code.' };
    }
    return { code, coupon, valid: true, error: '' };
  }

  function baseFor(serviceValue, fields) {
    if (serviceValue === 'tires' && fields && fields.notes) {
      const match = String(fields.notes).match(/—\s*\$([\d,]+)\s+installed/);
      if (match) return Number(match[1].replace(/,/g, ''));
    }
    return SERVICE_BASE[serviceValue] || 0;
  }

  function totalsFor(serviceValue, couponRaw, fields) {
    const base = baseFor(serviceValue, fields);
    const check = couponCheck(couponRaw, serviceValue);
    const discount = check.valid && check.coupon ? Math.min(check.coupon.discount, base) : 0;
    return {
      base,
      discount,
      total: Math.max(0, base - discount),
      code: check.code,
      coupon: check.coupon,
      valid: check.valid,
      error: check.error,
      baseLabel: base === 0 ? 'FREE' : fmtMoney(base),
      totalLabel: Math.max(0, base - discount) === 0 ? 'FREE' : fmtMoney(Math.max(0, base - discount))
    };
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    if (!ok) throw new Error('copy unavailable');
    return true;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return Promise.resolve().then(() => fallbackCopy(text));
  }

  document.addEventListener('click', (event) => {
    const copyBtn = event.target.closest('[data-copy-coupon]');
    if (copyBtn) {
      const code = copyBtn.getAttribute('data-copy-coupon');
      const original = copyBtn.innerHTML;
      copyText(code).then(() => {
        UI.toast(code + ' copied! Paste it at check-in.');
        copyBtn.textContent = 'Copied!';
        window.setTimeout(() => { copyBtn.innerHTML = original; }, 2000);
      }).catch(() => {
        UI.toast(code + ' — select and copy this code.');
      });
      return;
    }
    const applyBtn = event.target.closest('[data-apply-coupon]');
    if (applyBtn) {
      const coupon = COUPONS[applyBtn.getAttribute('data-apply-coupon')];
      if (!coupon) return;
      Booking.open({ service: coupon.service, coupon: coupon.code });
    }
  });

  /* ------------------------------------------------------------------
     Booking / check-in
  ------------------------------------------------------------------ */
  const REGULAR_SLOTS = ['07:30', '08:30', '09:30', '10:30', '11:30', '12:30', '13:30', '14:30', '15:30', '16:30', '17:30', '18:15'];
  const SUNDAY_SLOTS = ['08:30', '09:30', '10:30', '11:30', '12:30', '13:30', '14:30', '15:30', '16:15'];

  function getSlots(dateKey) {
    const parts = String(dateKey || '').split('-').map(Number);
    const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    return d.getDay() === 0 ? SUNDAY_SLOTS : REGULAR_SLOTS;
  }

  function setCouponError(input, message) {
    if (!input) return;
    const field = input.closest('.field');
    if (!field) return;
    const err = field.querySelector('.field__error');
    if (message) {
      field.classList.add('has-error');
      input.setAttribute('aria-invalid', 'true');
      if (err) err.textContent = message;
    } else {
      field.classList.remove('has-error');
      input.removeAttribute('aria-invalid');
      if (err) err.textContent = '';
    }
  }

  function onSummary(draft, api) {
    const svc = draft.service;
    const totals = totalsFor(svc ? svc.value : '', draft.fields.coupon, draft.fields);

    $$('[data-summary-price]').forEach((node) => {
      node.textContent = svc ? totals.baseLabel : '—';
    });
    const locNode = $('[data-summary-location]');
    if (locNode) locNode.textContent = draft.location ? draft.location.name : 'Pick a location';

    const totalEl = $('[data-qs-total]');
    if (totalEl) totalEl.textContent = svc ? totals.totalLabel : '—';

    const row = $('[data-qs-discount-row]');
    if (row) {
      if (totals.discount > 0) {
        row.hidden = false;
        const label = $('[data-qs-discount-label]');
        const val = $('[data-qs-discount]');
        if (label) label.textContent = 'Coupon · ' + totals.code;
        if (val) val.textContent = '−' + fmtMoney(totals.discount);
      } else {
        row.hidden = true;
      }
    }
  }

  function validateStep(step, api, stepEl) {
    if (step !== 3) return true;
    const input = stepEl.querySelector('[name="coupon"]');
    if (!input) return true;
    const svc = api.getService();
    const check = couponCheck(input.value, svc ? svc.value : '');
    if (!check.valid) {
      setCouponError(input, check.error);
      return false;
    }
    setCouponError(input, '');
    return true;
  }

  function onFormChange(target, api) {
    if (!target) return;
    if (target.name === 'service') {
      const couponInput = $('#bookingForm [name="coupon"]');
      if (couponInput) setCouponError(couponInput, '');
    }
  }

  function buildBooking(booking) {
    const totals = totalsFor(booking.service, booking.fields.coupon, booking.fields);
    booking.fields.coupon = totals.code;
    booking.couponCode = totals.coupon ? totals.code : '';
    booking.couponLabel = totals.coupon ? totals.coupon.label : '';
    booking.discount = totals.discount;
    booking.base = totals.base;
    booking.baseLabel = totals.baseLabel;
    booking.total = totals.total;
    booking.totalLabel = totals.totalLabel;
    booking.vehicleSummary = booking.fields.vehicle || '';
    booking.vehicleLabel = 'Vehicle';
    booking.locationShort = LOCATIONS[booking.location] ? LOCATIONS[booking.location].short : booking.locationName;
    return booking;
  }

  function renderConfirmation(booking, api) {
    const first = booking.fields.firstName || booking.fields.name || 'friend';
    const loc = LOCATIONS[booking.location] || { short: booking.locationName || 'QuickShift', address: '' };
    let rows = '';
    const addRow = (label, value) => {
      if (!value) return;
      rows += '<div class="confirm__row"><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
    };
    addRow('Service', booking.serviceName);
    addRow('When', booking.dateLabel + ' · ' + booking.timeLabel);
    addRow('Where', loc.short + (loc.address ? ' — ' + loc.address : ''));
    addRow('Vehicle', booking.vehicleSummary);
    addRow('Price', booking.baseLabel);
    if (booking.discount > 0) addRow('Coupon ' + booking.couponCode, '−' + fmtMoney(booking.discount));
    addRow('Estimated total', booking.totalLabel + ' + tax');
    addRow('Notes', booking.fields.notes);
    addRow('Reference', booking.ref);

    return '' +
      '<div class="confirm qs-confirm">' +
        '<div class="confirm__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></div>' +
        '<p class="confirm__eyebrow">You\'re checked in</p>' +
        '<h3 class="confirm__title" tabindex="-1" data-step-heading="4">See you soon, ' + esc(first) + '.</h3>' +
        '<p class="confirm__text">Your spot in line is saved at QuickShift ' + esc(loc.short) + '. Roll in a few minutes before your time and we\'ll get you in and out.</p>' +
        '<div class="qs-confirm__ticket">' +
          '<div><small>Check-in code</small><strong>' + esc(booking.ref) + '</strong></div>' +
          '<div><small>Estimated total</small><strong>' + esc(booking.totalLabel) + '</strong></div>' +
        '</div>' +
        '<dl class="confirm__rows">' + rows + '</dl>' +
        '<div class="confirm__actions">' +
          '<button type="button" class="btn btn--dark" data-add-calendar>Add to calendar</button>' +
          '<button type="button" class="btn btn--ghost" data-booking-done>Done</button>' +
        '</div>' +
        '<p class="confirm__note">Saved on this device. Need to change something? Call or text (602) 555-0125 — or just roll in, walk-ins are always welcome.</p>' +
      '</div>';
  }

  Booking.init({
    storageKey: 'quickshift-bookings',
    refPrefix: 'QS',
    brand: 'QuickShift Express Lube & Tire',
    locationLine: 'QuickShift · Phoenix, AZ',
    closedDays: [],
    openDaysToShow: 7,
    slotTimes: REGULAR_SLOTS,
    getSlots,
    submitLabel: 'Confirm check-in',
    onOpen() { renderWaits(); },
    onSummary,
    validateStep,
    onFormChange,
    buildBooking,
    renderConfirmation
  });

  const couponField = $('#qsCoupon');
  if (couponField) {
    couponField.addEventListener('change', () => {
      const svc = Booking.getService();
      const check = couponCheck(couponField.value, svc ? svc.value : '');
      setCouponError(couponField, check.valid ? '' : check.error);
    });
  }

  renderWaits();
  updateTires();
})();
