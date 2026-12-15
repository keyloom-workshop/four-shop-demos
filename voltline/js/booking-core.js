(function () {
  'use strict';

  var doc = document;
  var config = null;
  var el = {};
  var state = { step: 1, selectedDate: null, selectedTime: null, currentBooking: null, opened: false };
  var READY = false;

  var REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function pad(n) { return String(n).padStart(2, '0'); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function makeRef() {
    var out = '';
    var bytes = new Uint8Array(6);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < 6; i++) out += REF_CHARS[bytes[i] % REF_CHARS.length];
    } else {
      for (var j = 0; j < 6; j++) out += REF_CHARS[Math.floor(Math.random() * REF_CHARS.length)];
    }
    return (config.refPrefix || 'BK') + '-' + out;
  }

  function toKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function parseKey(key) {
    var parts = String(key).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function formatTime(time) {
    if (!time) return '';
    var parts = String(time).split(':').map(Number);
    var h = parts[0];
    var m = parts[1] || 0;
    var suffix = h >= 12 ? 'PM' : 'AM';
    var hour12 = h % 12 === 0 ? 12 : h % 12;
    return hour12 + ':' + pad(m) + ' ' + suffix;
  }

  function formatDateLong(key) {
    if (!key) return '';
    return parseKey(key).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  function formatDateMedium(key) {
    if (!key) return '';
    return parseKey(key).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function getBookings() {
    try {
      var raw = window.localStorage.getItem(config.storageKey);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function saveBookings(list) {
    try {
      window.localStorage.setItem(config.storageKey, JSON.stringify(list));
    } catch (err) {
      /* storage can be unavailable in private mode; the flow still works in-memory */
    }
    updateBadges();
  }

  function updateBadges() {
    var count = getBookings().length;
    doc.querySelectorAll('[data-booking-count]').forEach(function (badge) {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    });
  }

  function getSelected(name) {
    return el.form.querySelector('input[name="' + name + '"]:checked');
  }

  function getService() {
    var input = getSelected('service');
    if (!input) return null;
    return {
      value: input.value,
      name: input.dataset.name || input.value,
      price: input.dataset.price || '',
      duration: Number(input.dataset.duration) || 60,
      meta: input.dataset.meta || ''
    };
  }

  function getLocation() {
    var input = getSelected('location');
    if (!input) return null;
    return { value: input.value, name: input.dataset.name || input.value };
  }

  function collectFields() {
    var fields = {};
    el.form.querySelectorAll('input, select, textarea').forEach(function (input) {
      if (!input.name || input.name === 'service' || input.name === 'location' || input.type === 'file') return;
      if (input.type === 'checkbox') fields[input.name] = input.checked;
      else if (input.type === 'radio') { if (input.checked) fields[input.name] = input.value; }
      else fields[input.name] = input.value.trim();
    });
    return fields;
  }

  function getDraft() {
    return {
      service: getService(),
      location: getLocation(),
      date: state.selectedDate,
      time: state.selectedTime,
      fields: collectFields()
    };
  }

  function detectClosed(date) {
    var closed = config.closedDays || [0];
    return closed.indexOf(date.getDay()) !== -1;
  }

  function renderDates() {
    if (!el.dateList) return;
    el.dateList.innerHTML = '';
    var now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (now.getHours() >= 14) start.setDate(start.getDate() + 1);
    var wanted = config.openDaysToShow || 8;
    var count = 0;
    var firstKey = null;
    for (var i = 0; i < 45 && count < wanted; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (detectClosed(d)) continue;
      var key = toKey(d);
      var button = doc.createElement('button');
      button.type = 'button';
      button.className = 'date-chip';
      button.dataset.date = key;
      button.setAttribute('aria-pressed', 'false');
      var dayLabel = (i === 0) ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' });
      button.innerHTML = '<span class="date-chip__dow">' + esc(dayLabel) + '</span><span class="date-chip__day">' + d.getDate() + '</span><span class="date-chip__mon">' + esc(d.toLocaleDateString('en-US', { month: 'short' })) + '</span>';
      button.setAttribute('aria-label', formatDateLong(key));
      el.dateList.appendChild(button);
      if (!firstKey) firstKey = key;
      count++;
    }
    if (firstKey) selectDate(firstKey);
  }

  function selectDate(key) {
    state.selectedDate = key;
    state.selectedTime = null;
    if (el.dateList) {
      el.dateList.querySelectorAll('.date-chip').forEach(function (chip) {
        var active = chip.dataset.date === key;
        chip.classList.toggle('is-selected', active);
        chip.setAttribute('aria-pressed', String(active));
      });
    }
    clearScheduleError();
    renderSlots();
    updateSummary();
  }

  function slotsFor(key) {
    if (typeof config.getSlots === 'function') {
      var custom = config.getSlots(key);
      if (Array.isArray(custom)) return custom;
    }
    return config.slotTimes || ['08:00', '09:30', '11:00', '13:00', '14:30', '16:00'];
  }

  function isTaken(time) {
    var location = getLocation();
    var locationValue = location ? location.value : '';
    return getBookings().some(function (b) {
      if (b.date !== state.selectedDate || b.time !== time) return false;
      if (!locationValue) return true;
      return !b.location || b.location === locationValue;
    });
  }

  function renderSlots() {
    if (!el.slotList) return;
    el.slotList.innerHTML = '';
    if (!state.selectedDate) {
      el.slotList.innerHTML = '<p class="slot-empty">Select a date to see available times.</p>';
      return;
    }
    var times = slotsFor(state.selectedDate);
    var available = 0;
    times.forEach(function (time) {
      var taken = isTaken(time);
      var button = doc.createElement('button');
      button.type = 'button';
      button.className = 'slot' + (taken ? ' is-taken' : '');
      button.dataset.time = time;
      button.disabled = taken;
      button.setAttribute('aria-pressed', String(state.selectedTime === time));
      button.innerHTML = '<span>' + esc(formatTime(time)) + '</span>' + (taken ? '<small>Booked</small>' : '');
      if (taken) button.setAttribute('aria-label', formatTime(time) + ' — already booked');
      el.slotList.appendChild(button);
      if (!taken) available++;
    });
    if (!available) {
      var note = doc.createElement('p');
      note.className = 'slot-empty';
      note.textContent = 'Fully booked on this day — please pick another date.';
      el.slotList.appendChild(note);
    }
  }

  function selectSlot(time) {
    if (isTaken(time)) return;
    state.selectedTime = time;
    if (el.slotList) {
      el.slotList.querySelectorAll('.slot').forEach(function (slot) {
        var active = slot.dataset.time === time;
        slot.classList.toggle('is-selected', active);
        slot.setAttribute('aria-pressed', String(active));
      });
    }
    clearScheduleError();
    updateSummary();
  }

  function clearScheduleError() {
    if (!el.form) return;
    var err = el.form.querySelector('[data-schedule-error]');
    if (err) { err.textContent = ''; err.classList.remove('is-visible'); }
  }

  function showScheduleError(message) {
    var err = el.form.querySelector('[data-schedule-error]');
    if (err) {
      err.textContent = message;
      err.classList.add('is-visible');
    }
  }

  function updateSummary() {
    var draft = getDraft();
    doc.querySelectorAll('[data-summary-service]').forEach(function (node) {
      node.textContent = draft.service ? draft.service.name : 'Not selected yet';
    });
    doc.querySelectorAll('[data-summary-datetime]').forEach(function (node) {
      node.textContent = (draft.date && draft.time)
        ? formatDateMedium(draft.date) + ' · ' + formatTime(draft.time)
        : 'Choose a date & time';
    });
    doc.querySelectorAll('[data-summary-location]').forEach(function (node) {
      node.textContent = draft.location ? draft.location.name : (config.defaultLocationName || '');
    });
    doc.querySelectorAll('[data-summary-price]').forEach(function (node) {
      node.textContent = draft.service && draft.service.price ? draft.service.price : '';
    });
    if (typeof config.onSummary === 'function') config.onSummary(draft, api);
  }

  function clearErrors(stepEl) {
    stepEl.querySelectorAll('.has-error').forEach(function (node) { node.classList.remove('has-error'); });
    stepEl.querySelectorAll('.field__error').forEach(function (node) { node.textContent = ''; });
    stepEl.querySelectorAll('[aria-invalid="true"]').forEach(function (node) { node.removeAttribute('aria-invalid'); });
  }

  function setFieldError(input, message) {
    var field = input.closest('.field') || input.closest('.check-field');
    if (!field) return;
    field.classList.add('has-error');
    input.setAttribute('aria-invalid', 'true');
    var err = field.querySelector('.field__error');
    if (err) err.textContent = message;
  }

  function validateChoiceGroups(stepEl) {
    var ok = true;
    stepEl.querySelectorAll('.choice-group[data-required]').forEach(function (group) {
      var checked = group.querySelector('input:checked');
      var err = group.querySelector('[data-group-error]');
      if (!checked) {
        ok = false;
        group.classList.add('has-error');
        if (err) err.textContent = group.dataset.error || 'Please choose an option to continue.';
      } else {
        group.classList.remove('has-error');
        if (err) err.textContent = '';
      }
    });
    return ok;
  }

  function firstErrorFocus(stepEl) {
    var target = stepEl.querySelector('.has-error input, .has-error select, .has-error textarea, .choice-group.has-error input');
    if (target) {
      try { target.focus({ preventScroll: false }); } catch (err) { /* noop */ }
    }
  }

  function validateStep(step) {
    var stepEl = el.form.querySelector('[data-bstep="' + step + '"]');
    if (!stepEl) return true;
    clearErrors(stepEl);
    var ok = true;
    if (step === 1) {
      ok = validateChoiceGroups(stepEl);
    } else if (step === 2) {
      var groupsOk = validateChoiceGroups(stepEl);
      ok = groupsOk;
      if (!state.selectedDate || !state.selectedTime) {
        ok = false;
        showScheduleError('Pick a date and an available time to continue.');
      }
    } else if (step === 3) {
      ok = validateChoiceGroups(stepEl);
      var inputs = stepEl.querySelectorAll('input, select, textarea');
      inputs.forEach(function (input) {
        if (input.disabled || input.type === 'hidden' || input.type === 'file' || input.type === 'radio') return;
        if (input.closest('[hidden]')) return;
        var value = input.type === 'checkbox' ? '' : input.value.trim();
        var message = '';
        if (input.type === 'checkbox') {
          if (input.required && !input.checked) message = input.dataset.error || 'Please tick this box to continue.';
        } else if (input.required && !value) {
          message = input.dataset.error || (input.tagName === 'SELECT' ? 'Please choose an option.' : 'This field is required.');
        } else if (value) {
          if (input.type === 'email' && !EMAIL_RE.test(value)) {
            message = input.dataset.error || 'Enter a valid email address.';
          } else if (input.type === 'tel' && value.replace(/\D/g, '').length < 7) {
            message = input.dataset.error || 'Enter a valid phone number.';
          } else if (input.minLength > 0 && value.length < input.minLength) {
            message = input.dataset.error || 'This looks a little short.';
          }
        }
        if (message) {
          ok = false;
          setFieldError(input, message);
        }
      });
    }
    if (ok && typeof config.validateStep === 'function') {
      var hookOk = config.validateStep(step, api, stepEl);
      if (hookOk === false) ok = false;
    }
    if (!ok) firstErrorFocus(stepEl);
    return ok;
  }

  function setFooter() {
    if (!el.foot) return;
    el.foot.hidden = state.step === 4;
    if (el.backBtn) el.backBtn.hidden = state.step === 1 || state.step === 4;
    if (el.nextBtn) {
      el.nextBtn.hidden = state.step === 4;
      el.nextBtn.textContent = state.step === 3 ? (config.submitLabel || 'Confirm booking') : 'Continue';
    }
    if (el.doneBtn) el.doneBtn.hidden = state.step !== 4;
    if (el.stepCount) {
      el.stepCount.textContent = state.step === 4 ? 'Complete' : 'Step ' + state.step + ' of 3';
    }
  }

  function goTo(step) {
    state.step = step;
    el.form.querySelectorAll('[data-bstep]').forEach(function (section) {
      section.hidden = Number(section.dataset.bstep) !== step;
    });
    el.modal.querySelectorAll('[data-step-dot]').forEach(function (dot) {
      var n = Number(dot.dataset.stepDot);
      dot.classList.toggle('is-active', n === step);
      dot.classList.toggle('is-done', n < step);
      if (n === step) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
    });
    setFooter();
    if (el.scroll) el.scroll.scrollTop = 0;
    var heading = el.form.querySelector('[data-step-heading="' + step + '"]');
    if (heading && step !== 4) {
      window.setTimeout(function () {
        try { heading.focus({ preventScroll: true }); } catch (err) { /* noop */ }
      }, UI.reduceMotion ? 0 : 60);
    }
    if (typeof config.onStepChange === 'function') config.onStepChange(step, api);
  }

  function next() {
    if (!validateStep(state.step)) return;
    if (state.step < 3) {
      if (state.step === 2 && typeof config.onScheduleConfirmed === 'function') config.onScheduleConfirmed(getDraft(), api);
      goTo(state.step + 1);
      updateSummary();
    } else {
      submit();
    }
  }

  function back() {
    if (state.step > 1) goTo(state.step - 1);
  }

  function icsEscape(str) {
    return String(str || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  function icsDate(date) {
    return date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) + 'T' + pad(date.getHours()) + pad(date.getMinutes()) + '00';
  }

  function downloadICS(booking) {
    if (!booking) return;
    var dateParts = booking.date.split('-').map(Number);
    var timeParts = (booking.time || '09:00').split(':').map(Number);
    var start = new Date(dateParts[0], dateParts[1] - 1, dateParts[2], timeParts[0], timeParts[1] || 0, 0);
    var end = new Date(start.getTime() + (Number(booking.serviceDuration) || 60) * 60000);
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    var summary = booking.serviceName + ' - ' + (config.brand || 'Appointment');
    var location = booking.locationName || config.locationLine || '';
    var description = 'Confirmation ' + booking.ref + '. ' + (config.icsDescription || 'Please arrive 10 minutes early. Call us if you need to reschedule.');
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//' + icsEscape(config.brand || 'AutoCare') + '//Booking//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:' + booking.ref + '@booking.local',
      'DTSTAMP:' + stamp,
      'DTSTART:' + icsDate(start),
      'DTEND:' + icsDate(end),
      'SUMMARY:' + icsEscape(summary),
      'LOCATION:' + icsEscape(location),
      'DESCRIPTION:' + icsEscape(description),
      'BEGIN:VALARM',
      'TRIGGER:-PT2H',
      'ACTION:DISPLAY',
      'DESCRIPTION:Appointment reminder',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ];
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = doc.createElement('a');
    link.href = url;
    link.download = 'appointment-' + booking.ref + '.ics';
    doc.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    UI.toast('Calendar invite downloaded');
  }

  function checkRow(label, value) {
    if (!value) return '';
    return '<div class="confirm__row"><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  }

  function renderConfirmation(booking) {
    var name = booking.fields.firstName || booking.fields.name || '';
    var firstName = name ? name.split(' ')[0] : 'friend';
    var rows = checkRow('Service', booking.serviceName) +
      checkRow('When', booking.dateLabel + ' · ' + booking.timeLabel) +
      checkRow(booking.locationLabel || 'Location', booking.locationName) +
      checkRow(booking.vehicleLabel || 'Vehicle', booking.vehicleSummary) +
      checkRow('Reference', booking.ref);
    if (typeof config.extraConfirmRows === 'function') {
      rows += config.extraConfirmRows(booking) || '';
    }
    return '' +
      '<div class="confirm">' +
        '<div class="confirm__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></div>' +
        '<p class="confirm__eyebrow">' + esc(config.confirmedEyebrow || 'Appointment confirmed') + '</p>' +
        '<h3 class="confirm__title" tabindex="-1" data-step-heading="4">' + esc(config.confirmTitle || "You're on the schedule") + ', ' + esc(firstName) + '.</h3>' +
        '<p class="confirm__text">' + esc(config.confirmText || 'We have your details and will send a reminder before your visit.') + '</p>' +
        '<dl class="confirm__rows">' + rows + '</dl>' +
        '<div class="confirm__actions">' +
          '<button type="button" class="btn btn--primary" data-add-calendar>Add to calendar</button>' +
          '<button type="button" class="btn btn--ghost" data-booking-done>Done</button>' +
        '</div>' +
        '<p class="confirm__note">' + esc(config.confirmNote || 'This booking is saved on this device. Need to change something? Give us a call.') + '</p>' +
      '</div>';
  }

  function buildBooking() {
    var service = getService();
    var location = getLocation();
    var fields = collectFields();
    var booking = {
      ref: makeRef(),
      createdAt: new Date().toISOString(),
      service: service ? service.value : '',
      serviceName: service ? service.name : '',
      servicePrice: service ? service.price : '',
      serviceDuration: service ? service.duration : 60,
      date: state.selectedDate,
      time: state.selectedTime,
      timeLabel: formatTime(state.selectedTime),
      dateLabel: formatDateLong(state.selectedDate),
      location: location ? location.value : '',
      locationName: location ? location.name : '',
      locationLabel: location ? 'Location' : '',
      fields: fields
    };
    if (typeof config.buildBooking === 'function') config.buildBooking(booking, api);
    return booking;
  }

  function submit() {
    var booking = buildBooking();
    var list = getBookings();
    list.unshift(booking);
    try {
      window.localStorage.setItem(config.storageKey, JSON.stringify(list));
    } catch (err) { /* ignore storage errors */ }
    updateBadges();
    state.currentBooking = booking;
    if (el.confirmation) {
      el.confirmation.innerHTML = (typeof config.renderConfirmation === 'function')
        ? config.renderConfirmation(booking, api)
        : renderConfirmation(booking);
    }
    goTo(4);
    var confirmHeading = el.form.querySelector('[data-step-heading="4"]');
    if (confirmHeading) {
      window.setTimeout(function () {
        try { confirmHeading.focus({ preventScroll: true }); } catch (err) { /* noop */ }
      }, UI.reduceMotion ? 0 : 80);
    }
    if (typeof config.onBooked === 'function') config.onBooked(booking, api);
  }

  function open(prefill) {
    prefill = prefill || {};
    if (!el.modal) return;
    state.currentBooking = null;
    state.opened = true;
    el.form.reset();
    el.form.querySelectorAll('[data-bstep]').forEach(function (section) { clearErrors(section); });
    clearScheduleError();
    if (prefill.service) {
      var serviceInput = el.form.querySelector('input[name="service"][value="' + String(prefill.service).replace(/"/g, '\\"') + '"]');
      if (serviceInput) serviceInput.checked = true;
    }
    if (prefill.location) {
      var locInput = el.form.querySelector('input[name="location"][value="' + String(prefill.location).replace(/"/g, '\\"') + '"]');
      if (locInput) locInput.checked = true;
    }
    if (prefill.coupon) {
      var couponInput = el.form.querySelector('[name="coupon"]');
      if (couponInput) couponInput.value = String(prefill.coupon).toUpperCase();
    }
    if (prefill.notes) {
      var notesInput = el.form.querySelector('[name="notes"]');
      if (notesInput) {
        notesInput.value = notesInput.value ? notesInput.value + '\n' + prefill.notes : prefill.notes;
      }
    }
    if (prefill.fields && typeof prefill.fields === 'object') {
      Object.keys(prefill.fields).forEach(function (name) {
        var input = el.form.querySelector('[name="' + name + '"]');
        if (!input) return;
        if (input.type === 'checkbox') input.checked = Boolean(prefill.fields[name]);
        else input.value = prefill.fields[name];
      });
    }
    renderDates();
    updateSummary();
    goTo(1);
    if (typeof config.onOpen === 'function') config.onOpen(prefill, api);
    UI.openModal(el.modal);
  }

  function close() {
    if (el.modal) UI.closeModal(el.modal);
  }

  function renderBookingsList() {
    if (!el.bookingsList) return;
    var list = getBookings();
    if (!list.length) {
      el.bookingsList.innerHTML = '' +
        '<div class="empty-state">' +
          '<div class="empty-state__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></div>' +
          '<h3>No bookings yet</h3>' +
          '<p>When you reserve a visit, it will show up here on this device.</p>' +
          '<button type="button" class="btn btn--primary" data-open-booking data-from-bookings>Book a visit</button>' +
        '</div>';
      return;
    }
    el.bookingsList.innerHTML = list.map(function (b) {
      var name = b.fields && (b.fields.firstName || b.fields.name) ? (b.fields.firstName || b.fields.name) : '';
      return '' +
        '<article class="booking-card" data-booking-ref="' + esc(b.ref) + '">' +
          '<div class="booking-card__top">' +
            '<span class="booking-card__ref">' + esc(b.ref) + '</span>' +
            '<span class="status-pill">Confirmed</span>' +
          '</div>' +
          '<h3 class="booking-card__title">' + esc(b.serviceName) + '</h3>' +
          '<p class="booking-card__meta">' + esc(b.dateLabel) + ' · ' + esc(b.timeLabel) + '</p>' +
          (b.locationName ? '<p class="booking-card__meta">' + esc(b.locationName) + '</p>' : '') +
          (b.vehicleSummary ? '<p class="booking-card__meta">' + esc(b.vehicleSummary) + '</p>' : '') +
          (name ? '<p class="booking-card__meta">Booked for ' + esc(name) + '</p>' : '') +
          '<div class="booking-card__actions">' +
            '<button type="button" class="btn btn--sm btn--ghost" data-add-calendar-for="' + esc(b.ref) + '">Add to calendar</button>' +
            '<button type="button" class="link-btn link-btn--danger" data-cancel-booking="' + esc(b.ref) + '">Cancel booking</button>' +
          '</div>' +
        '</article>';
    }).join('');
  }

  function openBookings() {
    if (!el.bookingsModal) return;
    renderBookingsList();
    UI.openModal(el.bookingsModal);
  }

  function cancelBooking(ref) {
    var list = getBookings().filter(function (b) { return b.ref !== ref; });
    saveBookings(list);
    renderBookingsList();
    UI.toast('Booking cancelled');
  }

  function init(userConfig) {
    config = Object.assign({
      storageKey: 'autocare-bookings',
      refPrefix: 'BK',
      brand: 'Auto Care',
      closedDays: [0],
      openDaysToShow: 8,
      slotTimes: ['08:00', '09:30', '11:00', '13:00', '14:30', '16:00']
    }, userConfig || {});

    el.modal = doc.getElementById('bookingModal');
    if (!el.modal) return;
    el.form = doc.getElementById('bookingForm');
    el.dateList = el.modal.querySelector('[data-date-list]');
    el.slotList = el.modal.querySelector('[data-slot-list]');
    el.confirmation = el.modal.querySelector('[data-confirmation]');
    el.scroll = el.modal.querySelector('.modal__scroll');
    el.foot = el.modal.querySelector('.modal__foot');
    el.backBtn = el.modal.querySelector('[data-booking-back]');
    el.nextBtn = el.modal.querySelector('[data-booking-next]');
    el.doneBtn = el.modal.querySelector('[data-booking-done]');
    el.stepCount = el.modal.querySelector('[data-step-count]');
    el.bookingsModal = doc.getElementById('bookingsModal');
    el.bookingsList = doc.querySelector('[data-bookings-list]');

    // Date and slot selection
    if (el.dateList) {
      el.dateList.addEventListener('click', function (event) {
        var chip = event.target.closest('.date-chip');
        if (chip && !chip.disabled) selectDate(chip.dataset.date);
      });
    }
    if (el.slotList) {
      el.slotList.addEventListener('click', function (event) {
        var slot = event.target.closest('.slot');
        if (slot && !slot.disabled) selectSlot(slot.dataset.time);
      });
    }

    // Form changes: clear errors, update slots when location changes, refresh summary
    if (el.form) {
      el.form.addEventListener('change', function (event) {
        var target = event.target;
        var group = target.closest('.choice-group');
        if (group) {
          group.classList.remove('has-error');
          var err = group.querySelector('[data-group-error]');
          if (err) err.textContent = '';
        }
        if (target.name === 'location') {
          state.selectedTime = null;
          clearScheduleError();
          renderSlots();
        }
        updateSummary();
        if (typeof config.onFormChange === 'function') config.onFormChange(target, api);
      });
      el.form.addEventListener('input', function (event) {
        var target = event.target;
        var field = target.closest('.field');
        if (field && field.classList.contains('has-error')) {
          field.classList.remove('has-error');
          var err = field.querySelector('.field__error');
          if (err) err.textContent = '';
          target.removeAttribute('aria-invalid');
        }
        updateSummary();
        if (typeof config.onFormChange === 'function') config.onFormChange(target, api);
      });
      el.form.addEventListener('submit', function (event) {
        event.preventDefault();
        next();
      });
    }

    if (el.nextBtn) el.nextBtn.addEventListener('click', next);
    if (el.backBtn) el.backBtn.addEventListener('click', back);
    el.modal.addEventListener('click', function (event) {
      var done = event.target.closest('[data-booking-done]');
      if (done) close();
    });

    if (el.confirmation) {
      el.confirmation.addEventListener('click', function (event) {
        if (event.target.closest('[data-add-calendar]')) downloadICS(state.currentBooking);
      });
    }

    if (el.bookingsList) {
      el.bookingsList.addEventListener('click', function (event) {
        var cancel = event.target.closest('[data-cancel-booking]');
        if (cancel) { cancelBooking(cancel.dataset.cancelBooking); return; }
        var cal = event.target.closest('[data-add-calendar-for]');
        if (cal) {
          var found = getBookings().filter(function (b) { return b.ref === cal.dataset.addCalendarFor; })[0];
          if (found) downloadICS(found);
        }
      });
    }

    // Global delegated openers
    doc.addEventListener('click', function (event) {
      var bookingsBtn = event.target.closest('[data-open-bookings]');
      if (bookingsBtn) {
        event.preventDefault();
        openBookings();
        return;
      }
      var opener = event.target.closest('[data-open-booking]');
      if (opener) {
        event.preventDefault();
        var prefill = {
          service: opener.dataset.service || '',
          location: opener.dataset.location || '',
          coupon: opener.dataset.coupon || '',
          notes: opener.dataset.notes || ''
        };
        var fromBookings = opener.closest('#bookingsModal');
        if (fromBookings) {
          UI.closeModal(el.bookingsModal);
          window.setTimeout(function () { open(prefill); }, UI.reduceMotion ? 0 : 120);
        } else {
          open(prefill);
        }
      }
    });

    updateBadges();
    READY = true;
    if (typeof config.onInit === 'function') config.onInit(api);
  }

  var api = {
    init: init,
    open: open,
    close: close,
    openBookings: openBookings,
    downloadICS: downloadICS,
    getBookings: getBookings,
    getDraft: getDraft,
    getService: getService,
    getLocation: getLocation,
    updateSummary: updateSummary,
    formatTime: formatTime,
    formatDateLong: formatDateLong,
    formatDateMedium: formatDateMedium,
    toast: function (msg) { UI.toast(msg); }
  };

  window.Booking = api;
})();
