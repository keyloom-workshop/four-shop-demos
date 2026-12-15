(function () {
  'use strict';

  var doc = document;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var modalStack = [];

  function focusables(container) {
    if (!container) return [];
    return Array.prototype.slice
      .call(
        container.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      )
      .filter(function (el) {
        return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
      });
  }

  function lockScroll() {
    doc.body.classList.toggle('no-scroll', modalStack.length > 0);
  }

  function openModal(modal, trigger) {
    if (!modal || modalStack.some(function (item) { return item.modal === modal; })) return;
    var panel = modal.querySelector('.modal__panel') || modal;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    void modal.offsetWidth;
    modal.classList.add('is-open');
    modalStack.push({ modal: modal, trigger: trigger || doc.activeElement });
    lockScroll();
    var target = panel.querySelector('[data-autofocus]') || focusables(panel)[0];
    if (target) {
      window.setTimeout(function () {
        target.focus({ preventScroll: true });
      }, reduceMotion ? 0 : 40);
    }
  }

  function closeModal(modal) {
    if (!modal) return;
    var index = -1;
    for (var i = 0; i < modalStack.length; i++) {
      if (modalStack[i].modal === modal) { index = i; break; }
    }
    if (index === -1) {
      modal.classList.remove('is-open');
      modal.hidden = true;
      modal.setAttribute('aria-hidden', 'true');
      return;
    }
    var entry = modalStack.splice(index, 1)[0];
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    window.setTimeout(function () {
      if (!modal.classList.contains('is-open')) modal.hidden = true;
    }, reduceMotion ? 0 : 220);
    lockScroll();
    if (entry.trigger && doc.contains(entry.trigger)) {
      window.setTimeout(function () {
        try { entry.trigger.focus({ preventScroll: true }); } catch (err) { /* noop */ }
      }, reduceMotion ? 0 : 40);
    }
  }

  function topModal() {
    return modalStack.length ? modalStack[modalStack.length - 1].modal : null;
  }

  doc.addEventListener('keydown', function (event) {
    var modal = topModal();
    if (!modal) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal(modal);
      return;
    }
    if (event.key === 'Tab') {
      var list = focusables(modal.querySelector('.modal__panel') || modal);
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      if (event.shiftKey && (doc.activeElement === first || !modal.contains(doc.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (doc.activeElement === last || !modal.contains(doc.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  doc.addEventListener('click', function (event) {
    var closer = event.target.closest('[data-modal-close]');
    if (closer) {
      var modal = closer.closest('.modal');
      if (modal) closeModal(modal);
      return;
    }
    if (event.target.classList && event.target.classList.contains('modal__backdrop')) {
      var backdropModal = event.target.closest('.modal');
      if (backdropModal) closeModal(backdropModal);
      return;
    }
    var opener = event.target.closest('[data-modal-open]');
    if (opener) {
      var target = doc.getElementById(opener.getAttribute('data-modal-open'));
      if (target) openModal(target, opener);
    }
  });

  function toast(message) {
    var region = doc.getElementById('toastRegion');
    if (!region) {
      region = doc.createElement('div');
      region.id = 'toastRegion';
      region.className = 'toast-region';
      region.setAttribute('role', 'status');
      region.setAttribute('aria-live', 'polite');
      doc.body.appendChild(region);
    }
    var item = doc.createElement('div');
    item.className = 'toast';
    item.textContent = message;
    region.appendChild(item);
    window.requestAnimationFrame(function () { item.classList.add('is-visible'); });
    window.setTimeout(function () {
      item.classList.remove('is-visible');
      window.setTimeout(function () { item.remove(); }, 300);
    }, 3200);
  }

  // Sticky header state
  var headers = doc.querySelectorAll('[data-header]');
  function onScroll() {
    var scrolled = window.scrollY > 16;
    headers.forEach(function (header) { header.classList.toggle('is-scrolled', scrolled); });
  }
  if (headers.length) {
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Mobile navigation
  doc.querySelectorAll('[data-nav-toggle]').forEach(function (button) {
    var nav = doc.getElementById(button.getAttribute('aria-controls'));
    if (!nav) return;
    function setNav(open) {
      button.setAttribute('aria-expanded', String(open));
      button.classList.toggle('is-active', open);
      nav.classList.toggle('is-open', open);
      nav.hidden = !open;
      doc.body.classList.toggle('nav-open', open);
    }
    button.addEventListener('click', function () {
      setNav(button.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (event) {
      if (event.target.closest('a, button')) setNav(false);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 960 && button.getAttribute('aria-expanded') === 'true') setNav(false);
    });
  });

  // Accordions
  doc.querySelectorAll('[data-accordion]').forEach(function (accordion) {
    var single = accordion.getAttribute('data-accordion') === 'single';
    accordion.querySelectorAll('.acc-trigger').forEach(function (trigger) {
      trigger.addEventListener('click', function () {
        var item = trigger.closest('.acc-item');
        var panel = doc.getElementById(trigger.getAttribute('aria-controls'));
        var isOpen = trigger.getAttribute('aria-expanded') === 'true';
        if (single) {
          accordion.querySelectorAll('.acc-item.is-open').forEach(function (other) {
            if (other === item) return;
            other.classList.remove('is-open');
            var otherTrigger = other.querySelector('.acc-trigger');
            var otherPanel = doc.getElementById(otherTrigger.getAttribute('aria-controls'));
            if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
            if (otherPanel) otherPanel.hidden = true;
          });
        }
        trigger.setAttribute('aria-expanded', String(!isOpen));
        item.classList.toggle('is-open', !isOpen);
        if (panel) panel.hidden = isOpen;
      });
    });
  });

  // Reveal on scroll
  var revealEls = doc.querySelectorAll('[data-reveal]');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) { el.classList.add('is-revealed'); });
  } else {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });
    revealEls.forEach(function (el) { observer.observe(el); });
  }

  // Newsletter forms (front-end demo)
  doc.querySelectorAll('[data-newsletter]').forEach(function (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var input = form.querySelector('input[type="email"]');
      var msg = form.querySelector('[data-form-msg]') || (form.parentElement && form.parentElement.querySelector('[data-form-msg]'));
      if (!input) return;
      var value = input.value.trim();
      var valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
      if (!valid) {
        input.setAttribute('aria-invalid', 'true');
        if (msg) {
          msg.textContent = 'Please enter a valid email address.';
          msg.classList.add('is-error');
          msg.classList.remove('is-success');
        }
        input.focus();
        return;
      }
      input.removeAttribute('aria-invalid');
      if (msg) {
        msg.textContent = form.getAttribute('data-success') || "You're on the list. Watch your inbox.";
        msg.classList.remove('is-error');
        msg.classList.add('is-success');
      }
      form.reset();
    });
  });

  // Current year
  doc.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  window.UI = {
    openModal: openModal,
    closeModal: closeModal,
    focusables: focusables,
    toast: toast,
    reduceMotion: reduceMotion
  };
})();
