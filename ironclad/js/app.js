(function () {
  'use strict';

  var $ = function (selector, ctx) { return (ctx || document).querySelector(selector); };
  var $$ = function (selector, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(selector)); };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }

  /* ---------- Booking configuration ---------- */
  Booking.init({
    storageKey: 'ironclad-bookings',
    refPrefix: 'IC',
    brand: 'Ironclad Truck & Fleet Works',
    locationLine: '8850 North Freeway, Houston, TX 77037',
    closedDays: [0],
    openDaysToShow: 8,
    slotTimes: ['06:30', '08:00', '09:30', '11:00', '13:00', '14:30'],
    submitLabel: 'Confirm bay booking',
    confirmedEyebrow: 'Service bay reserved',
    confirmTitle: 'Your bay is reserved',
    confirmText: "We've penciled in a bay and a medium/heavy-duty technician for your unit. Our service advisor will call to confirm scope and drop-off.",
    confirmNote: 'Saved on this device. Need to change something? Call the shop at (713) 555-0177.',
    icsDescription: 'Bring unit number and fault details. After-hours drop-off is available in our secure yard. Call (713) 555-0177 to update this booking.',
    buildBooking: function (booking) {
      var unit = booking.fields.unit || '';
      if (booking.fields.unitNumber) unit += ' · Unit ' + booking.fields.unitNumber;
      booking.vehicleSummary = unit;
      booking.vehicleLabel = 'Unit';
    },
    extraConfirmRows: function (booking) {
      var rows = '';
      if (booking.servicePrice && booking.servicePrice !== '$0') {
        rows += '<div class="confirm__row"><dt>Estimate from</dt><dd>' + esc(booking.servicePrice) + '</dd></div>';
      }
      if (booking.fields.company) {
        rows += '<div class="confirm__row"><dt>Company</dt><dd>' + esc(booking.fields.company) + '</dd></div>';
      }
      return rows;
    }
  });

  /* ---------- Fleet Care 360 plan builder ---------- */
  var fleetUnits = $('[data-fleet-units]');
  var fleetMiles = $('[data-fleet-miles]');
  var fleetAddons = $$('[data-fleet-addon]');
  var fleetRequestBtn = $('[data-fleet-request]');
  var FLEET_ADDON_LABELS = {
    dot: 'DOT annual inspections',
    brakes: 'Brake & tire program',
    roadside: 'Priority roadside',
    trailer: 'Trailer & reefer care'
  };

  function setRangeFill(input) {
    var min = Number(input.min);
    var max = Number(input.max);
    var pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 50;
    input.style.setProperty('--fill', pct.toFixed(1) + '%');
  }

  function computeFleetPlan() {
    var units = Math.max(1, Number(fleetUnits.value) || 1);
    var miles = Number(fleetMiles.value) || 6000;
    var addons = {};
    fleetAddons.forEach(function (box) { addons[box.dataset.fleetAddon] = box.checked; });
    var pmVisits = Math.max(1, Math.ceil((units * miles) / 25000));
    var total = pmVisits * 289;
    if (addons.dot) total += (units * 149) / 12;
    if (addons.brakes) total += units * 42;
    if (addons.roadside) total += Math.max(199, units * 28);
    if (addons.trailer) total += units * 35;
    var low = Math.round((total * 0.9) / 10) * 10;
    var high = Math.round((total * 1.12) / 10) * 10;
    return { units: units, miles: miles, addons: addons, pmVisits: pmVisits, low: low, high: high };
  }

  function updateFleetPlan() {
    if (!fleetUnits || !fleetMiles) return;
    var plan = computeFleetPlan();
    setRangeFill(fleetUnits);
    setRangeFill(fleetMiles);
    var unitsOut = $('[data-fleet-units-out]');
    var milesOut = $('[data-fleet-miles-out]');
    if (unitsOut) unitsOut.textContent = plan.units + (plan.units === 1 ? ' power unit' : ' power units');
    if (milesOut) milesOut.textContent = plan.miles.toLocaleString('en-US') + ' mi';
    var rangeOut = $('[data-fleet-range]');
    if (rangeOut) rangeOut.textContent = money(plan.low) + ' – ' + money(plan.high) + ' / mo';
    var pmOut = $('[data-fleet-pm]');
    if (pmOut) pmOut.textContent = String(plan.pmVisits);
    var dotOut = $('[data-fleet-dot]');
    if (dotOut) dotOut.textContent = plan.addons.dot ? String(plan.units) : '—';
    var roadsideOut = $('[data-fleet-roadside]');
    if (roadsideOut) roadsideOut.textContent = plan.addons.roadside ? 'Priority' : 'Standard';
    return plan;
  }

  function initFleetPlan() {
    if (!fleetUnits || !fleetMiles) return;
    fleetUnits.addEventListener('input', updateFleetPlan);
    fleetMiles.addEventListener('input', updateFleetPlan);
    fleetAddons.forEach(function (box) { box.addEventListener('change', updateFleetPlan); });
    updateFleetPlan();
    if (fleetRequestBtn) {
      fleetRequestBtn.addEventListener('click', function () {
        var plan = computeFleetPlan();
        var options = fleetAddons.filter(function (box) { return box.checked; }).map(function (box) {
          return FLEET_ADDON_LABELS[box.dataset.fleetAddon] || box.dataset.fleetAddon;
        });
        var notes = 'Fleet Care 360 plan builder: ' + plan.units + (plan.units === 1 ? ' power unit' : ' power units') +
          ', ' + plan.miles.toLocaleString('en-US') + ' mi/unit/month. Options: ' + (options.length ? options.join(', ') : 'PM only') +
          '. Indicative range: ' + money(plan.low) + '–' + money(plan.high) + '/mo.';
        Booking.open({ service: 'fleet', notes: notes });
      });
    }
  }

  /* ---------- 24/7 roadside dispatch ---------- */
  var RD_UNITS = {
    class8: 'Class 8 tractor',
    box: 'Box truck / straight truck',
    trailer: 'Trailer',
    reefer: 'Reefer unit',
    other: 'Other heavy-duty'
  };
  var RD_ISSUES = {
    'no-start': { label: 'No-start / electrical', eta: '35–50 min' },
    'air-brake': { label: 'Air leak / brake issue', eta: '25–40 min' },
    'tire': { label: 'Tire / wheel issue', eta: '30–45 min' },
    'overheat': { label: 'Overheating / coolant', eta: '30–45 min' },
    'derate': { label: 'Check engine / derate', eta: '35–50 min' },
    'trailer-reefer': { label: 'Trailer / reefer', eta: '40–55 min' },
    'other': { label: 'Other / unknown issue', eta: '40–55 min' }
  };
  var REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var roadsideModal = $('#roadsideModal');
  var roadsideForm = $('#roadsideForm');
  var roadsideFormWrap = $('#roadsideFormWrap');
  var roadsideSuccess = $('#roadsideSuccess');

  function makeDispatchRef() {
    var out = '';
    var bytes = new Uint8Array(6);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < 6; i++) out += REF_CHARS[bytes[i] % REF_CHARS.length];
    } else {
      for (var j = 0; j < 6; j++) out += REF_CHARS[Math.floor(Math.random() * REF_CHARS.length)];
    }
    return 'RD-' + out;
  }

  function clearRoadsideErrors() {
    if (!roadsideForm) return;
    roadsideForm.querySelectorAll('.has-error').forEach(function (field) { field.classList.remove('has-error'); });
    roadsideForm.querySelectorAll('.field__error').forEach(function (err) { err.textContent = ''; });
    roadsideForm.querySelectorAll('[aria-invalid="true"]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
  }

  function openRoadside(trigger) {
    if (!roadsideModal) return;
    if (roadsideForm) roadsideForm.reset();
    clearRoadsideErrors();
    if (roadsideFormWrap) roadsideFormWrap.hidden = false;
    if (roadsideSuccess) roadsideSuccess.hidden = true;
    UI.openModal(roadsideModal, trigger || document.activeElement);
  }

  function validateRoadside() {
    clearRoadsideErrors();
    var ok = true;
    var firstInvalid = null;
    $$('input, select, textarea', roadsideForm).forEach(function (input) {
      if (!input.required) return;
      var message = '';
      var value = input.type === 'checkbox' ? '' : input.value.trim();
      if (input.type === 'checkbox') {
        if (!input.checked) message = input.dataset.error || 'Please confirm this before sending.';
      } else if (!value) {
        message = input.dataset.error || 'This field is required.';
      } else if (input.type === 'tel' && value.replace(/\D/g, '').length < 7) {
        message = input.dataset.error || 'Enter a valid phone number.';
      } else if (input.minLength > 0 && value.length < input.minLength) {
        message = input.dataset.error || 'This looks too short.';
      }
      if (message) {
        ok = false;
        var field = input.closest('.field');
        if (field) {
          field.classList.add('has-error');
          var err = field.querySelector('.field__error');
          if (err) err.textContent = message;
        }
        input.setAttribute('aria-invalid', 'true');
        if (!firstInvalid) firstInvalid = input;
      }
    });
    if (firstInvalid) {
      try { firstInvalid.focus({ preventScroll: false }); } catch (err) { /* noop */ }
    }
    return ok;
  }

  function submitRoadside() {
    var formData = new FormData(roadsideForm);
    var data = {
      ref: makeDispatchRef(),
      createdAt: new Date().toISOString(),
      name: String(formData.get('name') || '').trim(),
      phone: String(formData.get('phone') || '').trim(),
      company: String(formData.get('company') || '').trim(),
      unitNo: String(formData.get('unitNo') || '').trim(),
      unitType: String(formData.get('unitType') || ''),
      issue: String(formData.get('issue') || ''),
      location: String(formData.get('location') || '').trim(),
      notes: String(formData.get('notes') || '').trim()
    };
    var unitLabel = RD_UNITS[data.unitType] || 'Heavy-duty unit';
    var issue = RD_ISSUES[data.issue] || RD_ISSUES.other;

    try {
      var list = JSON.parse(window.localStorage.getItem('ironclad-roadside') || '[]');
      if (!Array.isArray(list)) list = [];
      list.unshift(data);
      window.localStorage.setItem('ironclad-roadside', JSON.stringify(list));
    } catch (err) { /* storage optional */ }

    if (!roadsideSuccess) return;
    roadsideSuccess.innerHTML =
      '<div class="rd-success">' +
        '<div class="rd-success__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></div>' +
        '<p class="confirm__eyebrow">Request received</p>' +
        '<h3 tabindex="-1">Dispatch ticket <span>' + esc(data.ref) + '</span></h3>' +
        '<p>We\'ve logged your request for a <strong>' + esc(unitLabel) + (data.unitNo ? ' (Unit ' + esc(data.unitNo) + ')' : '') + '</strong> near <strong>' + esc(data.location) + '</strong>. A dispatcher will call <strong>' + esc(data.phone) + '</strong> within 5 minutes to confirm.</p>' +
        '<dl class="confirm__rows">' +
          '<div class="confirm__row"><dt>Issue</dt><dd>' + esc(issue.label) + '</dd></div>' +
          '<div class="confirm__row"><dt>Estimated arrival window</dt><dd>' + esc(issue.eta) + '</dd></div>' +
          '<div class="confirm__row"><dt>Ticket</dt><dd>' + esc(data.ref) + '</dd></div>' +
        '</dl>' +
        '<div class="confirm__actions">' +
          '<a class="btn btn--primary" href="tel:+17135550911"><svg class="icon" aria-hidden="true"><use href="#i-phone"/></svg> Call dispatch now</a>' +
          '<button type="button" class="btn btn--ghost" data-modal-close>Done</button>' +
        '</div>' +
        '<p class="confirm__note">Arrival windows are confirmed by the dispatcher based on your exact location and conditions. This request is saved on this device.</p>' +
      '</div>';
    if (roadsideFormWrap) roadsideFormWrap.hidden = true;
    roadsideSuccess.hidden = false;
    var scroll = roadsideModal.querySelector('.modal__scroll');
    if (scroll) scroll.scrollTop = 0;
    var heading = $('h3', roadsideSuccess);
    if (heading) {
      window.setTimeout(function () {
        try { heading.focus({ preventScroll: true }); } catch (err) { /* noop */ }
      }, UI.reduceMotion ? 0 : 60);
    }
  }

  function initRoadside() {
    if (!roadsideModal || !roadsideForm) return;
    document.addEventListener('click', function (event) {
      var opener = event.target.closest('[data-open-roadside]');
      if (opener) {
        event.preventDefault();
        openRoadside(opener);
      }
    });
    roadsideForm.addEventListener('submit', function (event) {
      event.preventDefault();
      if (validateRoadside()) submitRoadside();
    });
    roadsideForm.addEventListener('input', function (event) {
      var field = event.target.closest('.field');
      if (field && field.classList.contains('has-error')) {
        field.classList.remove('has-error');
        var err = field.querySelector('.field__error');
        if (err) err.textContent = '';
        event.target.removeAttribute('aria-invalid');
      }
    });
    roadsideForm.addEventListener('change', function (event) {
      var field = event.target.closest('.field');
      if (field && field.classList.contains('has-error') && (event.target.tagName === 'SELECT' || event.target.type === 'checkbox')) {
        field.classList.remove('has-error');
        var err = field.querySelector('.field__error');
        if (err) err.textContent = '';
        event.target.removeAttribute('aria-invalid');
      }
    });
  }

  initFleetPlan();
  initRoadside();
})();
