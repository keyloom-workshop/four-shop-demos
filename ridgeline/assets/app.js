/* Ridgeline Auto Works — site behaviour. No dependencies. */
(function () {
  "use strict";

  /* ---------- shop data ---------- */
  var SHOP = {
    phone: "(520) 555-0134",
    tel: "+15205550134",
    hours: [
      { day: "Sunday", open: null, close: null },
      { day: "Monday", open: 7.5, close: 17.5 },
      { day: "Tuesday", open: 7.5, close: 17.5 },
      { day: "Wednesday", open: 7.5, close: 17.5 },
      { day: "Thursday", open: 7.5, close: 17.5 },
      { day: "Friday", open: 7.5, close: 17.5 },
      { day: "Saturday", open: 8, close: 13 }
    ]
  };

  function fmtHour(h) {
    var hh = Math.floor(h);
    var mm = Math.round((h - hh) * 60);
    var suffix = hh >= 12 ? "PM" : "AM";
    var disp = hh % 12 === 0 ? 12 : hh % 12;
    return disp + (mm ? ":" + (mm < 10 ? "0" + mm : mm) : "") + " " + suffix;
  }

  function dayInfo(date) {
    return SHOP.hours[date.getDay()];
  }

  function nowHours(d) {
    return d.getHours() + d.getMinutes() / 60;
  }

  /* open / closed / next opening, from the real clock */
  function shopState(now) {
    now = now || new Date();
    var today = dayInfo(now);
    var t = nowHours(now);
    if (today.open !== null && t >= today.open && t < today.close) {
      return { open: true, text: "Open now until " + fmtHour(today.close) };
    }
    if (today.open !== null && t < today.open) {
      return { open: false, text: "Opens today at " + fmtHour(today.open) };
    }
    for (var i = 1; i <= 7; i++) {
      var d = new Date(now.getTime() + i * 86400000);
      var info = dayInfo(d);
      if (info.open !== null) {
        var label = i === 1 ? "tomorrow" : SHOP.hours[d.getDay()].day;
        return { open: false, text: "Closed. Opens " + label + " at " + fmtHour(info.open) };
      }
    }
    return { open: false, text: "Closed" };
  }

  /* ---------- status chips + hours list ---------- */
  var state = shopState();
  var statusText = document.getElementById("statusText");
  var statusDot = document.getElementById("statusDot");
  var heroStatus = document.getElementById("heroStatus");
  if (statusText) statusText.textContent = state.text;
  if (statusDot && !state.open) statusDot.classList.add("closed");
  if (heroStatus) heroStatus.textContent = state.text;

  var hoursList = document.getElementById("hoursList");
  if (hoursList) {
    var todayIdx = new Date().getDay();
    var order = [1, 2, 3, 4, 5, 6, 0];
    order.forEach(function (idx) {
      var info = SHOP.hours[idx];
      var li = document.createElement("li");
      if (idx === todayIdx) li.className = "today";
      var label = document.createElement("span");
      label.textContent = info.day;
      var val = document.createElement("span");
      val.textContent = info.open === null ? "Closed" : fmtHour(info.open) + " – " + fmtHour(info.close);
      li.appendChild(label);
      li.appendChild(val);
      hoursList.appendChild(li);
    });
  }

  /* ---------- mobile menu ---------- */
  var burger = document.querySelector("[data-menu]");
  if (burger) {
    burger.addEventListener("click", function () {
      var nav = document.querySelector(".nav");
      if (!nav) return;
      var open = burger.getAttribute("aria-expanded") === "true";
      burger.setAttribute("aria-expanded", String(!open));
      nav.classList.toggle("open", !open);
    });
  }

  /* ---------- symptom finder ---------- */
  var SYMPTOMS = [
    {
      key: "grinding",
      label: "Grinding when I brake",
      title: "Metal on metal when braking",
      what: "The pad lining is gone and the backing plate is cutting into the rotor. It gets expensive fast once a rotor is below its minimum thickness.",
      check: "Pads and rotors on both sides, rotor thickness with a micrometer, caliper slide pins, brake fluid level and colour.",
      price: "$340 – $520 for the front axle",
      urgency: "stop",
      urgencyText: "Stop driving it. A caliper can seize or a rotor can crack. Call the shop and we will get you in today if we can."
    },
    {
      key: "squeal",
      label: "Squealing that comes and goes",
      title: "Squeal that stops after a few pedal pushes",
      what: "Usually a wear indicator touching the rotor, or glazed pads from a lot of short trips around town. Sometimes just surface rust after a car wash.",
      check: "Pad thickness at all four corners, rotor surface, and a road test to hear it under load.",
      price: "No charge to look if the car is already here. Front pads and rotors $340 – $460 if they are due.",
      urgency: "watch",
      urgencyText: "Safe to drive, worth booking in the next few weeks. If it turns into grinding, stop driving."
    },
    {
      key: "pedal",
      label: "The pedal feels soft or sinks",
      title: "A pedal that goes down further than it used to",
      what: "Air in the hydraulic system, a tired master cylinder, or a rubber hose that is bulging under pressure. This is not a wear item you can postpone.",
      check: "Fluid level and colour, every hard line and flex hose, master cylinder for bypass, then a full bleed.",
      price: "$120 for a flush. $380 – $520 if the master cylinder or a line needs replacing.",
      urgency: "stop",
      urgencyText: "Stop driving it. A soft pedal can go to the floor without warning. Call us before you move the car."
    },
    {
      key: "pull",
      label: "It pulls to one side",
      title: "Pulling left or right on a straight road",
      what: "Tire pressure first, then a sticking caliper, a worn control arm bushing, or an alignment knocked out by a curb or a pothole.",
      check: "Pressures and tread wear pattern, brake drag at each wheel, play in the tie rods and control arms, then a four-wheel alignment.",
      price: "$120 alignment. $320 – $460 if a caliper or a front end part is the cause.",
      urgency: "soon",
      urgencyText: "Book it this week. Keep both hands on the wheel and watch the tire wear in the meantime."
    },
    {
      key: "shake",
      label: "It shakes at highway speed",
      title: "A shimmy that shows up above 50 mph",
      what: "Wheel balance or a bent wheel most of the time, then a worn tie rod, a wheel bearing, or a tire with a shifted belt.",
      check: "Balance all four, spin each wheel for runout, check bearing play and tie rod ends, road test at speed.",
      price: "$30 a wheel to balance. $380 – $520 if a bearing or a tie rod end is worn.",
      urgency: "soon",
      urgencyText: "Book it before a road trip. A worn front end part can get worse quickly at highway speed."
    },
    {
      key: "clunk",
      label: "Clunking over bumps",
      title: "A clunk going over speed bumps or driveway lips",
      what: "Sway bar links are the usual suspect on a car over 100,000 miles, then struts, strut mounts and ball joints.",
      check: "Sway bar links and bushings, strut mounts, ball joint play, and a test drive over the alley behind the shop.",
      price: "$180 – $320 for links. $520 – $880 if struts or a ball joint are due.",
      urgency: "watch",
      urgencyText: "Fine to drive for now. If the steering starts to feel loose or the car wanders, call us instead of booking."
    },
    {
      key: "cel",
      label: "Check-engine light is on, car runs fine",
      title: "A steady check-engine light with no change in how it drives",
      what: "A small evaporative leak, an oxygen sensor getting lazy, or a vacuum line. The code tells you the system, not the part, which is why we diagnose rather than swap.",
      check: "Scan tool with live data, freeze frame, a smoke test on the evap system, and a road test with the data recording.",
      price: "$145 diagnostic, credited against the repair if you have us do the work.",
      urgency: "watch",
      urgencyText: "Book it in the next week or two. If the light starts flashing, stop driving and call."
    },
    {
      key: "cel-flash",
      label: "Check-engine light is flashing",
      title: "A flashing check-engine light",
      what: "A misfire that is dumping raw fuel into the exhaust. It can destroy a catalytic converter in a short drive.",
      check: "We come to the car, or you get it here without loading the engine. Scan, compression and spark check.",
      price: "$145 diagnostic plus the repair: $260 – $680 depending on coils, plugs or an injector.",
      urgency: "stop",
      urgencyText: "Stop driving it. Pull over somewhere safe and call the shop."
    },
    {
      key: "ac",
      label: "The A/C blows warm",
      title: "Air that never gets cold",
      what: "Low refrigerant from a leak, a compressor that is not engaging, or a blend door stuck on heat. In Tucson this is a same-week job, not a next-summer job.",
      check: "Static and running pressures, vent temperature, a dye and electronic leak test, compressor clutch operation.",
      price: "$180 service once the system holds. $260 – $720 if a line, condenser or compressor needs replacing.",
      urgency: "soon",
      urgencyText: "Book it. Driving with the windows down in July is not a plan."
    }
  ];

  var finderList = document.getElementById("finderList");
  var finderOut = document.getElementById("finderOut");

  function renderSymptom(s) {
    var urgent = s.urgency === "stop";
    var html = "";
    html += "<h3>" + s.title + "</h3>";
    html += '<p class="lede">' + s.what + "</p>";
    html += "<dl>";
    html += "<dt>What we check</dt><dd>" + s.check + "</dd>";
    html += "<dt>What it runs</dt><dd>" + s.price + "</dd>";
    html += "</dl>";
    html += '<div class="urgent"' + (urgent ? "" : ' style="background:#f4f1ea;border-left-color:#5d6773"') + ">";
    html += "<strong>" + (urgent ? "Stop and call" : "Safe to book") + "</strong>";
    html += "<p>" + s.urgencyText + "</p></div>";
    html += '<div class="finder-cta">';
    html += urgent
      ? '<a class="btn btn-primary" href="tel:' + SHOP.tel + '">Call <span class="tel-inline">' + SHOP.phone + "</span></a>"
      : '<a class="btn btn-primary arrow" href="book.html">Request a drop-off</a>';
    html += '<a class="btn btn-ghost" href="tel:' + SHOP.tel + '">Ask a question</a>';
    html += "</div>";
    finderOut.innerHTML = html;
  }

  if (finderList && finderOut) {
    SYMPTOMS.forEach(function (s, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = s.label;
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(finderList.children, function (c) {
          c.setAttribute("aria-pressed", "false");
        });
        b.setAttribute("aria-pressed", "true");
        renderSymptom(s);
      });
      finderList.appendChild(b);
      if (i === 0) {
        b.setAttribute("aria-pressed", "true");
        renderSymptom(s);
      }
    });
  }

  /* ---------- booking ---------- */
  var form = document.getElementById("bookForm");
  if (form) {
    var daySelect = document.getElementById("bkDay");
    var slotWrap = document.getElementById("bkSlots");
    var summary = document.getElementById("bkSummary");
    var days = [];

    (function buildDays() {
      var d = new Date();
      d.setHours(0, 0, 0, 0);
      var count = 0;
      while (count < 10) {
        d = new Date(d.getTime() + 86400000);
        var info = dayInfo(d);
        if (info.open !== null) {
          days.push(new Date(d));
          count++;
        }
      }
      days.forEach(function (date, i) {
        var opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent =
          date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
        daySelect.appendChild(opt);
      });
    })();

    function windowsFor(date) {
      var info = dayInfo(date);
      var out = [];
      for (var t = info.open; t + 2 <= info.close; t += 2) {
        out.push({ start: t, end: t + 2 });
      }
      return out;
    }

    function buildSlots() {
      var date = days[Number(daySelect.value) || 0];
      slotWrap.innerHTML = "";
      windowsFor(date).forEach(function (w, i) {
        var label = document.createElement("label");
        var input = document.createElement("input");
        input.type = "radio";
        input.name = "bkSlot";
        input.value = fmtHour(w.start) + " – " + fmtHour(w.end);
        var today = new Date();
        var isToday = date.toDateString() === today.toDateString();
        if (isToday && nowHours(today) > w.start) input.disabled = true;
        var span = document.createElement("span");
        span.textContent = input.value;
        label.appendChild(input);
        label.appendChild(span);
        slotWrap.appendChild(label);
        if (i === 0 && !input.disabled) input.checked = true;
      });
      updateSummary();
    }

    function val(id) {
      var el = document.getElementById(id);
      return el && el.value ? el.value.trim() : "";
    }

    function fmtPhone(raw) {
      var d = String(raw || "").replace(/\D/g, "");
      if (d.length === 11 && d.charAt(0) === "1") d = d.slice(1);
      if (d.length === 10) {
        return "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6);
      }
      return String(raw || "").trim();
    }

    function updateSummary() {
      var picked = form.querySelector('input[name="bkSlot"]:checked');
      var date = days[Number(daySelect.value) || 0];
      var rows = [
        ["Car", [val("bkYear"), val("bkMake"), val("bkModel")].filter(Boolean).join(" ")],
        ["Concern", val("bkConcern")],
        ["Day", date ? date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) : ""],
        ["Window", picked ? picked.value : "Choose one"],
        ["Name", val("bkName")],
        ["Phone", val("bkPhone")]
      ];
      var html = "<h3>Your request</h3><dl>";
      rows.forEach(function (r) {
        html +=
          "<div><dt>" + r[0] + "</dt><dd" + (r[1] ? "" : ' class="empty"') + ">" +
          (r[1] || "Not yet") + "</dd></div>";
      });
      html += "</dl>";
      html += '<p class="note">This sends a request, not a confirmed appointment. We call or text back the same day, usually within the hour, to confirm the window.</p>';
      html += '<button class="btn btn-primary btn-block arrow" type="submit">Send the request</button>';
      summary.innerHTML = html;
    }

    daySelect.addEventListener("change", buildSlots);
    form.addEventListener("input", updateSummary);
    form.addEventListener("change", updateSummary);
    buildSlots();

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var picked = form.querySelector('input[name="bkSlot"]:checked');
      if (!picked) {
        alert("Pick a two-hour window first.");
        return;
      }
      var concernEl = document.getElementById("bkConcern");
      var concernErr = document.getElementById("bkConcernError");
      if (!concernEl || !concernEl.value.trim()) {
        if (concernErr) concernErr.hidden = false;
        if (concernEl) {
          concernEl.setAttribute("aria-invalid", "true");
          concernEl.focus();
          concernEl.scrollIntoView({ block: "center", behavior: "smooth" });
        }
        return;
      }
      if (concernErr) concernErr.hidden = true;
      var date = days[Number(daySelect.value) || 0];
      var ref =
        "RID-" +
        String(date.getFullYear()).slice(2) +
        String(date.getMonth() + 1).padStart(2, "0") +
        String(date.getDate()).padStart(2, "0") +
        "-" +
        String(Math.floor(Math.random() * 900) + 100);
      var rows = [
        ["Reference", ref],
        ["Car", [val("bkYear"), val("bkMake"), val("bkModel")].filter(Boolean).join(" ") || "Not given"],
        ["Concern", val("bkConcern") || "Not given"],
        ["Day", date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })],
        ["Window", picked.value],
        ["Name", val("bkName") || "Not given"],
        ["Phone", fmtPhone(val("bkPhone")) || "Not given"]
      ];
      var html = '<p class="ref">Request ' + ref + "</p>";
      html += "<h2>We have it</h2>";
      var custPhone = fmtPhone(val("bkPhone"));
      html += "<p>Someone will call you at " +
        (custPhone ? '<span class="tel-inline">' + custPhone + "</span>" : "the number you left") +
        ' to confirm the window. If you need the car looked at sooner, call the shop on <a class="tel-inline" href="tel:' +
        SHOP.tel + '">' + SHOP.phone + "</a>.</p>";
      html += "<dl>";
      rows.forEach(function (r) {
        html += "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>";
      });
      html += "</dl>";
      html += '<div class="notice"><strong>This is a request, not a confirmed appointment.</strong> The window is held for you once we call back. Nothing has been charged and no repair has been authorised.</div>';
      html += '<p style="margin-top:22px"><a class="btn btn-dark" href="index.html">Back to the site</a></p>';
      var slip = document.getElementById("slip");
      slip.innerHTML = html;
      slip.hidden = false;
      form.hidden = true;
      var heading = document.getElementById("bookHeading");
      if (heading) heading.textContent = "Request received";
      var lede = document.querySelector(".page-head p:last-of-type");
      if (lede) lede.textContent = "What we have is below. Keep the reference number if you call the shop about it.";
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ---------- mileage schedule ---------- */
  var mileForm = document.getElementById("mileForm");
  if (mileForm) {
    mileForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var odo = parseInt(document.getElementById("mileInput").value, 10);
      var out = document.getElementById("mileOut");
      if (!odo || odo < 0) {
        out.innerHTML = "<p>Enter the odometer reading in miles.</p>";
        return;
      }
      var items = [
        { name: "Oil &amp; filter", every: 5000 },
        { name: "Tire rotation", every: 5000 },
        { name: "Cabin air filter", every: 20000 },
        { name: "Engine air filter", every: 30000 },
        { name: "Brake fluid flush", every: 30000 },
        { name: "Spark plugs", every: 60000 },
        { name: "Transmission fluid", every: 60000 },
        { name: "Coolant", every: 100000 }
      ];
      var rows = items
        .map(function (it) {
          var next = Math.ceil((odo + 1) / it.every) * it.every;
          return { name: it.name, next: next, due: next - odo };
        })
        .sort(function (a, b) { return a.due - b.due; });
      var html = "<h3>What is coming up at " + odo.toLocaleString("en-US") + " miles</h3><ul class='tick-list'>";
      rows.forEach(function (r) {
        var when = r.due <= 500 ? "<b>due now</b>" : "in " + r.due.toLocaleString("en-US") + " miles";
        html += "<li>" + r.name + " &mdash; " + when + "</li>";
      });
      html += "</ul><p style='margin-top:16px;color:#5d6773'>This is the shop interval table, not your owner's manual. Bring the book in and we will follow that instead if it is shorter.</p>";
      out.innerHTML = html;
    });
  }
})();
