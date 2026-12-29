(function () {
  const L = {
    en: {
      st: { geruecht: "Rumour", verhandlung: "Negotiating", fix: "Agreed", offiziell: "Official", geplatzt: "Called off" },
      pkRumour: function (c) { return "to " + c + "?"; },
      pkTalks: function (c) { return c + " in talks"; },
      pkDone: function (c) { return "to " + c + "."; },
      pkOff: function (c) { return "to " + c + ": off."; },
      pkLoan: "Loan",
      pkLoanCap: "Loan move, fee not reported",
      locale: "en-GB",
      pct: function (n) { return n + "%"; },
      fee: function (m) { return "€" + m + "<small>m</small>"; },
      feeOpen: "tbc",
      feeOpenCap: "Fee not reported yet",
      feeCap: "Reported fee",
      feeClub: "Fee confirmed by club",
      srcNote: function (name, hint) { return "Source: X post by " + name + ". " + hint + "."; },
      hint: "Link in bio",
      tcKicker: "Transfer check"
    },
    de: {
      st: { geruecht: "Gerücht", verhandlung: "Verhandlung", fix: "Fix", offiziell: "Offiziell", geplatzt: "Geplatzt" },
      pkRumour: function (c) { return "zu " + c + "?"; },
      pkTalks: function (c) { return c + " verhandelt"; },
      pkDone: function (c) { return "zu " + c + "."; },
      pkOff: function (c) { return "zu " + c + ": geplatzt."; },
      pkLoan: "Leihe",
      pkLoanCap: "Leihgeschäft, Gebühr nicht bekannt",
      locale: "de-AT",
      pct: function (n) { return n + " %"; },
      fee: function (m) { return m + "<small>Mio. €</small>"; },
      feeOpen: "offen",
      feeOpenCap: "Ablöse noch nicht gemeldet",
      feeCap: "Ablöse laut Meldung",
      feeClub: "Ablöse laut Verein",
      srcNote: function (name, hint) { return "Quelle: X-Post von " + name + ". " + hint + "."; },
      hint: "Link in der Bio",
      tcKicker: "Transfer-Check",
    }
  };
  let T_ = L.en;

  const STUFEN = {
    geruecht: { n: 1, c: "" },
    verhandlung: { n: 2, c: "" },
    fix: { n: 3, c: "fix" },
    offiziell: { n: 4, c: "" },
    geplatzt: { n: 0, c: "gep" }
  };

  const ICONS = {
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>'
  };

  function ic(name) {
    return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + "</svg>";
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function hex(c) {
    const m = String(c).replace("#", "");
    return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)];
  }

  function lum(c) {
    const v = hex(c).map(function (x) {
      x /= 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }

  function onDark(c) {
    const l = lum(c);
    return (1.05) / (l + 0.05) >= (l + 0.05) / (lum("#14185A") + 0.05);
  }

  function shade(c, f) {
    return "#" + hex(c).map(function (x) {
      return Math.round(x * f).toString(16).padStart(2, "0");
    }).join("");
  }

  function txt(c) {
    return onDark(c) ? "#FFFFFF" : "#14185A";
  }

  function num(n) {
    return T_ === L.de ? String(n).replace(".", ",") : String(n);
  }

  function fdate(v) {
    if (!v || !/^\d{4}-\d{2}-\d{2}/.test(String(v))) return v || "";
    const dt = new Date(v);
    const hasTime = String(v).length > 10;
    const o = { day: "numeric", month: T_ === L.de ? "long" : "short", year: "numeric" };
    if (hasTime) { o.hour = "2-digit"; o.minute = "2-digit"; }
    return new Intl.DateTimeFormat(T_.locale, o).format(dt);
  }

  function stufe(key) {
    const k = STUFEN[key] ? key : "geruecht";
    return { n: STUFEN[k].n, c: STUFEN[k].c, t: T_.st[k] };
  }

  function sbar(key) {
    const s = stufe(key);
    let h = "";
    for (let i = 0; i < 4; i++) h += '<i class="' + (i < s.n ? "f" : "") + '"></i>';
    return '<div class="sbar ' + s.c + '" role="img" aria-label="Status: ' + s.t + '">' + h + "</div>";
  }

  function mark(c) {
    return c.wappen ? '<img class="crest" src="' + esc(c.wappen) + '" alt="">' : "<b>" + esc(c.kurz) + "</b>";
  }

  function band(von, nach, opts) {
    opts = opts || {};
    const nf = opts.shadeTo ? shade(nach.farbe, 0.8) : nach.farbe;
    return '<div class="band' + (opts.muted ? " muted" : "") + '">' +
      '<div style="background:' + von.farbe + ";color:" + txt(von.farbe) + '">' + mark(von) + "<span data-fit=\"auto,20\">" + esc(von.name) + "</span></div>" +
      '<div class="ar">' + ic("arrow") + "</div>" +
      '<div class="to" style="background:' + nf + ";color:" + txt(nf) + '"><span data-fit="auto,20">' + esc(nach.name) + "</span>" + mark(nach) + "</div></div>";
  }

  function fee(a) {
    if (!a || a.mio == null) {
      const loan = a && a.text === "Loan";
      return '<div><span class="fee open">' + (loan ? T_.pkLoan : T_.feeOpen) + '</span><span class="cap">' + (loan ? T_.pkLoanCap : T_.feeOpenCap) + "</span></div>";
    }
    return '<div class="feebox"><span class="fee">' + T_.fee(num(a.mio)) + "</span><span class=\"cap\">" + esc(a.text || T_.feeCap) + "</span></div>";
  }

  function logo(ink) {
    return '<span class="logo"><img class="mark" src="mixzone-icon.svg" alt=""><img src="mixzone-wortmarke-' + (ink ? "dunkel" : "hell") + '.svg" alt="Mixzone"></span>';
  }

  function foot(note, ink) {
    return '<div class="foot">' + logo(ink) + (note ? '<p class="q">' + esc(note) + "</p>" : "") + "</div>";
  }

  function quelleNote(d) {
    if (d.fussnote) return d.fussnote;
    return T_.srcNote(d.quelle.name, d.hinweis || T_.hint);
  }

  function transferCheck(d, f) {
    const s = stufe(d.stufe);
    const plate = d.nach.farbe;
    const pdk = onDark(plate) ? "" : " dk";
    const head = '<div class="head">' + sbar(d.stufe) + '<div class="row"><span class="stw ' + s.c + '">' + s.t + '</span><span class="kicker">' + T_.tcKicker + "<br>" + esc(fdate(d.zeit)) + "</span></div></div>";
    const pl = '<div class="plate' + pdk + '" style="background:' + plate + '"><p class="fn">' + esc(d.spieler.vorname) + '</p><p class="ln" data-fit="' + (f === "x" ? "200,96" : "260,110") + '">' + esc(d.spieler.nachname) + '</p><p class="pos">' + esc(d.spieler.info || "") + "</p></div>";
    const bd = band(d.von, d.nach, { shadeTo: true });
    const src = '<div class="src"><span class="who">' + esc(d.quelle.name) + "</span></div>";
    if (f === "x") {
      return '<div class="post tc fmt-x">' + head + pl + bd + '<div class="side">' + fee(d.abloese) + src + foot(quelleNote(d)) + "</div></div>";
    }
    const sum = f === "story" && d.zusammenfassung ? '<p class="sum">' + esc(d.zusammenfassung) + "</p>" : "";
    return '<div class="post tc fmt-' + f + '">' + head + pl + bd + '<div class="low">' + fee(d.abloese) + src + sum + "</div>" + foot(quelleNote(d)) + "</div>";
  }

  function fit(el) {
    const p = (el.getAttribute("data-fit") || "").split(",").map(Number);
    const max = isNaN(p[0]) ? parseFloat(getComputedStyle(el).fontSize) : p[0];
    const min = p[1] || 40;
    let size = max;
    el.style.fontSize = size + "px";
    while (el.scrollWidth > el.clientWidth + 1 && size > min) {
      size -= 2;
      el.style.fontSize = size + "px";
    }
    if (el.scrollWidth > el.clientWidth + 1 && el.classList.contains("ln")) el.classList.add("wrap");
  }

  function overflowCheck(root) {
    const bad = [];
    root.querySelectorAll(".post *").forEach(function (el) {
      const cs = getComputedStyle(el);
      if (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth) bad.push("truncated: " + el.textContent.trim());
    });
    const post = root.querySelector(".post");
    if (post && post.scrollHeight > post.clientHeight + 1) bad.push("too tall: " + post.scrollHeight + " > " + post.clientHeight);
    if (post) {
      const pr = post.getBoundingClientRect();
      root.querySelectorAll("[data-fit]").forEach(function (el) {
        if (el.scrollWidth > el.clientWidth + 1 && !el.classList.contains("wrap")) bad.push("too wide: " + el.textContent.trim());
      });
      post.querySelectorAll("p, h1, h2, h3, b, span, li").forEach(function (el) {
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > pr.right + 1 || r.bottom > pr.bottom + 1)) bad.push("outside: " + el.textContent.trim().slice(0, 40));
      });
    }
    return bad;
  }

  function params() {
    const q = new URLSearchParams(location.search);
    let o = {};
    if (q.get("data")) {
      try { o = JSON.parse(q.get("data")); } catch (e) { o = {}; }
    }
    return { over: o, slide: Number(q.get("slide")) || null };
  }

  function merge(a, b) {
    const out = Array.isArray(a) ? a.slice() : Object.assign({}, a);
    Object.keys(b || {}).forEach(function (k) {
      if (b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a && typeof a[k] === "object") out[k] = merge(a[k], b[k]);
      else out[k] = b[k];
    });
    return out;
  }

  function plakat(d) {
    const s = stufe(d.stufe);
    const bg = d.nach.farbe;
    const dark = onDark(bg);
    const club = esc(d.nach.name);
    const line = d.stufe === "geruecht" ? T_.pkRumour(club) : d.stufe === "geplatzt" ? T_.pkOff(club) : d.stufe === "verhandlung" ? T_.pkTalks(club) : T_.pkDone(club);
    const a = d.abloese || {};
    const loan = a.text === "Loan";
    const fee = a.mio != null
      ? '<span class="fee">' + T_.fee(num(a.mio)) + '</span><span class="cap">' + esc(a.text || T_.feeCap) + "</span>"
      : '<span class="fee open">' + (loan ? T_.pkLoan : T_.feeOpen) + '</span><span class="cap">' + (loan ? T_.pkLoanCap : T_.feeOpenCap) + "</span>";
    const ph = d.foto && d.foto.url
      ? '<div class="ph"><img src="' + esc(d.foto.url) + '" alt=""><span class="cr">' + esc(d.foto.credit || "") + "</span></div>"
      : "";
    return '<div class="post pk fmt-feed' + (dark ? " ink" : " lt") + (ph ? " has-ph" : "") + '" style="background:' + bg + ";--bg:" + bg + '">' + ph +
      '<div class="top">' + logo(dark) + '<span class="dt">' + esc(fdate(d.zeit)) + "</span></div>" +
      sbar(d.stufe) + '<span class="pill ' + s.c + '">' + s.t + "</span>" +
      '<div class="hl"><p class="fn">' + esc(d.spieler.vorname) + '</p><p class="ln" data-fit="' + (ph ? "220,100" : "300,110") + '">' + esc(d.spieler.nachname) + '</p><p class="tl" data-fit="72,40">' + line + "</p></div>" +
      band(d.von, d.nach, { shadeTo: true }) +
      '<div class="low"><div class="fe">' + fee + '</div><span class="who">' + esc(d.quelle.name) + "</span></div>" +
      '<p class="q">' + esc(quelleNote(d)) + "</p></div>";
  }

  function titel(d) {
    const rows = (d.moves || []).slice(0, 6).map(function (m) {
      const s = stufe(m.stufe);
      return '<li><span class="lft"><span class="nm" data-fit="auto,30">' + esc(m.name) + '</span><span class="to">' + ic("arrow") + '<span data-fit="auto,24">' + esc(m.nach) + '</span></span></span><span class="stw ' + s.c + '">' + s.t + "</span></li>";
    }).join("");
    return '<div class="post ti ink fmt-feed' + ((d.moves || []).length > 4 ? " many" : "") + '"><div class="top">' + logo(true) + '<span class="dt">' + esc(d.datum) + '</span></div>' +
      '<h1>' + esc(d.zeile1) + '<br><em>' + esc(d.zeile2) + '</em></h1><p class="sub">' + esc(d.unterzeile) + '</p><ul class="mv">' + rows + '</ul><p class="sw">' + esc(d.wisch) + " " + ic("arrow") + "</p></div>";
  }

  function folgen(d) {
    return '<div class="post fo fmt-feed"><img class="big" src="mixzone-icon.svg" alt="">' +
      '<h2>' + esc(d.zeile1) + '<br><em>' + esc(d.zeile2) + '</em></h2><p class="lede">' + esc(d.text) + '</p><p class="handle">' + esc(d.handle) + '</p><p class="cta">' + esc(d.aufruf) + "</p></div>";
  }

  const T = {
    "transfer-check": transferCheck,
    "titel": titel,
    "plakat": plakat,
    "folgen": folgen
  };

  function render(template, format, data) {
    const p = params();
    const d = merge(merge(data, window.MIXZONE_DATA || {}), p.over);
    if (p.slide) d.slide = p.slide;
    T_ = L[d.lang] || L.en;
    document.documentElement.lang = L[d.lang] ? d.lang : "en";
    const root = document.getElementById("post");
    root.innerHTML = T[template](d, format);
    const go = function () {
      root.querySelectorAll("[data-fit]").forEach(fit);
      root.querySelectorAll(".band").forEach(function (b) {
        const spans = Array.prototype.slice.call(b.querySelectorAll("span"));
        const min = Math.min.apply(null, spans.map(function (s) { return parseFloat(getComputedStyle(s).fontSize); }));
        spans.forEach(function (s) { s.style.fontSize = min + "px"; });
      });
      const probs = overflowCheck(root);
      document.body.dataset.ready = "1";
      document.body.dataset.problems = probs.join(" | ");
      if (probs.length) console.warn("Mixzone-Vorlage:", probs);
    };
    if (document.fonts && document.fonts.ready) {
      const imgs = Array.prototype.map.call(root.querySelectorAll("img"), function (im) {
        return im.complete ? Promise.resolve() : new Promise(function (res) { im.onload = res; im.onerror = res; });
      });
      Promise.all([document.fonts.load("900 100px 'Schibsted Grotesk'"), document.fonts.load("500 30px 'Schibsted Grotesk'")].concat(imgs)).catch(function () {}).then(function () { return document.fonts.ready; }).then(go);
    } else go();
  }

  window.Mixzone = { render: render, slides: function (d) { return glaubenSlides(d).slides.length; } };
})();
