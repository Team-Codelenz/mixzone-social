(function () {
  const D = window.MIXZONE_DATA || DATA;
  const BREAK = D.hookless ? (D.cd ? 8 : D.v2 ? 4.8 : 7) : 3.2;
  const HOOK = D.hookless ? (D.moves && D.moves.length ? BREAK : 0) : D.hookSeconds || (D.mode === "countdown" ? 3.0 : 2.4);
  const MOVE = 4.5;
  const LEAD = 1.4;
  const OUTRO = 2.8;
  const WIPE = 0.36;
  const STAGES = {
    geruecht: { n: 1, c: "", t: "Rumour" },
    verhandlung: { n: 2, c: "", t: "Negotiating" },
    fix: { n: 3, c: "fix", t: "Agreed" },
    offiziell: { n: 4, c: "", t: "Official" },
    geplatzt: { n: 0, c: "gep", t: "Called off" }
  };
  function mark(c) {
    return c.wappen ? '<img class="crest" src="' + esc(c.wappen) + '" alt="">' : "<b>" + esc(c.kurz) + "</b>";
  }
  const ARROW = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
  const moves = (D.moves || []).slice(0, D.mode === "countdown" ? 5 : 4);
  const TAIL = D.hookless ? 0 : OUTRO;
  const FOLLOW = D.hookless && !D.noFollow ? (D.cd ? 1.7 : D.v2 ? 1.2 : 1.4) : 0;
  const cards = D.hookless ? [] : moves;
  const total = HOOK + cards.length * MOVE + TAIL + FOLLOW;
  const root = document.getElementById("reel");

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
  function txt(c) {
    const l = lum(c);
    return 1.05 / (l + 0.05) >= (l + 0.05) / (lum("#14185A") + 0.05) ? "#FFFFFF" : "#14185A";
  }
  function shade(c, f) {
    return "#" + hex(c).map(function (x) { return Math.round(x * f).toString(16).padStart(2, "0"); }).join("");
  }
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function prog(t, a, d) { return clamp((t - a) / d); }
  function outCubic(x) { return 1 - Math.pow(1 - x, 3); }
  function outQuint(x) { return 1 - Math.pow(1 - x, 5); }
  function outBack(x) { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  function inOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function set(el, tx, ty, s, o) {
    el.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + s + ")";
    el.style.opacity = o;
  }

  function headline(m) {
    const c = m.nach.name;
    if (m.stufe === "geruecht") return "to " + c + "?";
    if (m.stufe === "verhandlung") return c + " in talks";
    if (m.stufe === "geplatzt") return "to " + c + ": off.";
    return "to " + c + ".";
  }

  const KICK = { geruecht: "Transfer rumour", verhandlung: "Talks underway", fix: "Deal agreed", offiziell: "Official", geplatzt: "Deal off" };
  function frage(m) {
    const n = "<em>" + esc(m.spieler.nachname) + "</em>";
    if (m.stufe === "geruecht") return "Is " + n + " on the move?";
    if (m.stufe === "verhandlung") return "Who wants " + n + "?";
    if (m.stufe === "geplatzt") return "Is " + n + "'s move off?";
    return "Where is " + n + " going?";
  }
  function breaking(m) {
    const n = esc(m.spieler.nachname), c = "<em>" + esc(m.nach.name) + "</em>";
    if (m.stufe === "verhandlung") return c + " in talks for " + n;
    if (m.stufe === "fix") return n + " to " + c + ": agreed";
    if (m.stufe === "offiziell") return n + " joins " + c;
    if (m.stufe === "geplatzt") return n + " to " + esc(m.nach.name) + ": <em>off</em>";
    return n + " to " + c + "?";
  }
  function feeText(m) {
    if (m.abloese && m.abloese.mio != null) return "€" + m.abloese.mio + "m";
    if (m.abloese && m.abloese.text === "Loan") return "Loan";
    if (m.abloese && m.abloese.text === "Free") return "Free";
    return "tbc";
  }
  function feeCap(m) {
    return m.abloese && m.abloese.mio != null ? "Reported fee" : m.abloese && (m.abloese.text === "Loan" || m.abloese.text === "Free") ? "Deal type" : "Fee";
  }
  function side(c) {
    const inner = c.wappen ? '<img src="' + esc(c.wappen) + '" alt="">' : '<b style="color:' + txt(c.farbe) + '">' + esc(c.kurz) + "</b>";
    return '<div class="br-side"><div class="br-crest" style="background:' + (c.wappen ? "#fff" : c.farbe) + '">' + inner + "</div><span>" + esc(c.name) + "</span></div>";
  }

  function cdRow(r) {
    const c = r.club;
    const inner = c.wappen ? '<img src="' + esc(c.wappen) + '" alt="">' : '<b style="color:' + txt(c.farbe) + '">' + esc(c.kurz) + "</b>";
    return '<div class="cd-row"><div class="br-crest" style="background:' + (c.wappen ? "#fff" : c.farbe) + '">' + inner + "</div><span>" + esc(c.name) + "</span><b>" + esc(r.n) + "<small>" + (r.n === 1 ? "target" : "targets") + "</small></b></div>";
  }

  let html = "";
  if (D.cd && HOOK > 0) {
    html += '<section class="scene ink cd" data-s="hook">' +
      '<div class="abs br-bar"><i></i><span>' + esc(D.cd.label) + "</span></div>" +
      '<div class="abs br-mid"><p class="br-head"><em>' + esc(D.cd.days) + " " + (D.cd.days === 1 ? "day" : "days") + "</em> to go</p></div>" +
      (D.cd.line ? '<p class="abs br-ctx">' + D.cd.line + "</p>" : "") +
      '<p class="abs cd-cap">Most linked clubs this week</p>' +
      '<div class="abs cd-list">' + (D.cd.clubs || []).slice(0, 3).map(cdRow).join("") + "</div>" +
      '<div class="abs br-mark"><img src="mixzone-icon.svg" alt=""><img src="mixzone-wortmarke-dunkel.svg" alt="Mixzone"></div>' +
      "</section>";
  } else if (D.hookless && HOOK > 0) {
    const m0 = moves[0];
    const ph = m0.foto && m0.foto.url;
    html += '<section class="scene ink' + (ph ? " br-ph" : "") + '" data-s="hook">' +
      (ph ? '<div class="abs br-photo"><img src="' + esc(m0.foto.url) + '" alt=""></div><div class="abs br-shade"></div>' + (m0.foto.credit ? '<p class="abs br-credit">' + esc(m0.foto.credit) + "</p>" : "") : "") +
      '<div class="abs br-bar' + (m0.stufe === "geplatzt" ? " off" : "") + '"><i></i><span>' + esc(KICK[m0.stufe] || KICK.geruecht) + "</span></div>" +
      '<div class="abs br-mid"><p class="br-head">' + breaking(m0) + "</p></div>" +
      (D.v2 ? '<div class="abs br-q"><p>' + frage(m0) + "</p></div>" : "") +
      (D.v2 && (m0.warum || m0.kontext) ? '<p class="abs br-ctx br-why"><small>' + (m0.warum ? "Why it matters" : "The details") + "</small>" + esc(m0.warum || m0.kontext) + "</p>" : "") +
      (!D.v2 && m0.kontext ? '<p class="abs br-ctx">' + String(m0.kontext).split(/\s+/).map(function (w) { return "<span>" + esc(w) + "</span>"; }).join(" ") + "</p>" : "") +
      '<div class="abs br-clubs">' + side(m0.von) + '<div class="br-fee"><b>' + esc(feeText(m0)) + "</b><small>" + esc(feeCap(m0)) + "</small></div>" + side(m0.nach) + "</div>" +
      '<p class="abs br-src">Reported by <b>' + esc(m0.quelle) + "</b></p>" +
      '<div class="abs br-mark"><img src="mixzone-icon.svg" alt=""><img src="mixzone-wortmarke-dunkel.svg" alt="Mixzone"></div>' +
      "</section>";
  } else if (HOOK > 0) html += '<section class="scene ink" data-s="hook">' +
    '<p class="abs hk-kicker">' + esc(D.datum || "Today") + '</p>' +
    '<p class="abs hk-word hk-w1">' + esc(D.hook1 || "Transfer") + '</p>' +
    '<p class="abs hk-word hk-w2">' + esc(D.hook2 || "update") + '</p>' +
    '<div class="abs hk-line"></div>' +
    '<p class="abs hk-sub">' + (D.sub ? D.sub : moves.length === 1 ? "The <em>one move</em> you need to know." : "<em>" + moves.length + " moves</em> you need to know.") + "</p>" +
    '<div class="abs hk-mark"><img src="mixzone-icon.svg" alt=""><img src="mixzone-wortmarke-dunkel.svg" alt="Mixzone"></div>' +
    "</section>";

  cards.forEach(function (m, i) {
    const st = STAGES[m.stufe] || STAGES.geruecht;
    const plate = m.nach.farbe;
    let bar = "";
    for (let k = 1; k <= 4; k++) bar += "<i" + (k <= st.n ? ' class="f"' : "") + "></i>";
    const fee = m.abloese && m.abloese.mio != null
      ? '<p class="fee">€' + esc(m.abloese.mio) + "<small>m</small></p>"
      : '<p class="fee open">' + (m.abloese && m.abloese.text === "Loan" ? "Loan" : "tbc") + "</p>";
    const cap = m.abloese && m.abloese.mio != null ? "Reported fee" : "Fee not reported";
    html += '<section class="scene paper" data-s="move">' +
      '<div class="abs mv-top"><div class="sbar ' + st.c + '">' + bar + "</div></div>" +
      '<p class="abs mv-stage ' + st.c + '">' + st.t + "</p>" +
      '<p class="abs mv-count">' + (m.rang ? "#" + m.rang : moves.length > 1 ? (i + 1) + " / " + moves.length : "") + "</p>" +
      '<div class="abs mv-plate" style="background:' + plate + ";color:" + txt(plate) + '"><div class="pin">' +
      '<p class="mv-fn">' + esc(m.spieler.vorname) + "</p>" +
      '<p class="mv-ln">' + esc(m.spieler.nachname) + "</p>" +
      (D.hookless ? '<p class="mv-hl">' + esc(headline(m)) + "</p>" : m.spieler.info ? '<p class="mv-pos">' + esc(m.spieler.info) + "</p>" : "") +
      "</div></div>" +
      '<div class="abs mv-band"><div class="band">' +
      '<div style="background:' + m.von.farbe + ";color:" + txt(m.von.farbe) + '">' + mark(m.von) + "<span>" + esc(m.von.name) + "</span></div>" +
      '<div class="ar">' + ARROW + "</div>" +
      '<div class="to" style="background:' + shade(plate, 0.82) + ";color:" + txt(shade(plate, 0.82)) + '"><span>' + esc(m.nach.name) + "</span>" + mark(m.nach) + "</div>" +
      "</div></div>" +
      '<div class="abs mv-fee">' + fee + '<span class="cap">' + cap + "</span></div>" +
      '<p class="abs mv-src">Reported by <b>' + esc(m.quelle) + "</b></p>" +
      '<div class="abs mv-foot"><div class="lg"><img src="mixzone-icon.svg" alt=""><img src="mixzone-wortmarke-hell.svg" alt="Mixzone"></div><span>Summary by Mixzone</span></div>' +
      '<div class="wipe"></div>' +
      "</section>";
  });

  if (TAIL > 0) html += '<section class="scene ink" data-s="outro">' +
    '<div class="abs ot-icon"><img src="mixzone-icon.svg" alt=""></div>' +
    '<p class="abs ot-big">Every move.<br>Plainly.</p>' +
    '<p class="abs ot-sub">Follow for the whole window</p>' +
    '<p class="abs ot-handle">@mixzone_transfer</p>' +
    '<div class="wipe"></div>' +
    "</section>";
  if (FOLLOW > 0) html += '<div class="fw"><div class="fw-dim"></div>' +
    '<div class="fw-bell"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg></div>' +
    '<p class="fw-big">Follow</p><p class="fw-sub">for daily transfer news</p><p class="fw-handle">@mixzone_transfer</p>' +
    '<svg class="fw-arrow" viewBox="0 0 400 300" aria-hidden="true"><path d="M360 20 C 300 160, 160 230, 40 260"/><path d="M40 260 l 46 -34 M40 260 l 54 12"/></svg>' +
    "</div>";
  root.innerHTML = html;

  const scenes = Array.prototype.slice.call(root.querySelectorAll(".scene"));
  const problems = [];

  function evenBand(b) {
    const spans = Array.prototype.filter.call(b.querySelectorAll("span"), function (s) { return s.style.display !== "none"; });
    const min = Math.min.apply(null, spans.map(function (s) { return parseFloat(getComputedStyle(s).fontSize); }));
    spans.forEach(function (s) { s.style.fontSize = min + "px"; });
  }

  function fit() {
    scenes.forEach(function (sc) {
      sc.classList.add("on");
      const ln = sc.querySelector(".mv-ln");
      if (ln) {
        let size = 300;
        ln.style.fontSize = size + "px";
        while (size > 96 && ln.getBoundingClientRect().width > 936) {
          size -= 4;
          ln.style.fontSize = size + "px";
        }
        if (ln.getBoundingClientRect().width > 936) problems.push("name too long");
      }
      const bh = sc.querySelector(".br-head");
      if (bh) {
        const box = sc.querySelector(".br-mid");
        let z = 210;
        bh.style.fontSize = z + "px";
        while (z > 90 && (bh.scrollWidth > 936 || bh.getBoundingClientRect().height > box.clientHeight)) {
          z -= 4;
          bh.style.fontSize = z + "px";
        }
      }
      const bq = sc.querySelector(".br-q p");
      if (bq) {
        let z = 150;
        bq.style.fontSize = z + "px";
        while (z > 80 && (bq.scrollWidth > 936 || bq.getBoundingClientRect().height > 520)) {
          z -= 4;
          bq.style.fontSize = z + "px";
        }
      }
      const cx = sc.querySelector(".br-ctx");
      if (cx) {
        let z = 48;
        cx.style.fontSize = z + "px";
        const lab = cx.querySelector("small");
        const extra = lab ? lab.getBoundingClientRect().height + 12 : 0;
        while (z > 32 && cx.getBoundingClientRect().height - extra > z * 1.3 * 3 + 4) {
          z -= 2;
          cx.style.fontSize = z + "px";
        }
      }
      sc.querySelectorAll(".cd-row span").forEach(function (sp) {
        let z = 52;
        sp.style.fontSize = z + "px";
        while (z > 30 && sp.scrollWidth > sp.clientWidth) {
          z -= 2;
          sp.style.fontSize = z + "px";
        }
      });
      sc.querySelectorAll(".br-side span").forEach(function (sp) {
        let z = 46;
        sp.style.fontSize = z + "px";
        while (z > 28 && sp.scrollWidth > sp.clientWidth) {
          z -= 2;
          sp.style.fontSize = z + "px";
        }
      });
      const names = Array.prototype.slice.call(sc.querySelectorAll(".br-side span"));
      if (names.length) {
        const mn = Math.min.apply(null, names.map(function (n) { return parseFloat(n.style.fontSize); }));
        names.forEach(function (n) { n.style.fontSize = mn + "px"; });
      }
      const hl = sc.querySelector(".mv-hl");
      if (hl) {
        let hs = 76;
        hl.style.fontSize = hs + "px";
        while (hs > 44 && hl.scrollWidth > 936) {
          hs -= 2;
          hl.style.fontSize = hs + "px";
        }
      }
      sc.querySelectorAll(".band span").forEach(function (s) {
        let px = parseFloat(getComputedStyle(s).fontSize);
        while (px > 26 && s.scrollWidth > s.clientWidth) {
          px -= 2;
          s.style.fontSize = px + "px";
        }
        if (s.scrollWidth > s.clientWidth) s.style.display = "none";
      });
      sc.querySelectorAll(".band").forEach(evenBand);
      sc.classList.remove("on");
    });
  }

  function q(sc, sel) { return sc.querySelector(sel); }

  function brkV2(sc, t) {
    const qb = q(sc, ".br-q");
    let p = outBack(prog(t, 0, 0.3));
    const out = clamp(prog(t, 0.95, 0.2));
    if (qb) set(qb, 0, -60 * out, 0.86 + 0.14 * Math.max(0, p), clamp(prog(t, 0, 0.12)) * (1 - out));
    const im = q(sc, ".br-photo img");
    if (im) im.style.transform = "scale(" + (1.18 - 0.08 * outCubic(prog(t, 0, 0.5)) + 0.08 * clamp(t / BREAK)) + ")";
    const bar = q(sc, ".br-bar");
    p = outQuint(prog(t, 1.0, 0.35));
    bar.style.transform = "translateY(" + (-160 * (1 - p)) + "px)";
    bar.style.opacity = clamp(p * 1.4);
    q(sc, ".br-bar i").style.opacity = 0.35 + 0.65 * Math.abs(Math.cos(t * 5));
    const head = q(sc, ".br-head");
    p = outBack(prog(t, 1.1, 0.3));
    head.style.opacity = clamp(prog(t, 1.1, 0.1));
    head.style.transform = "scale(" + (0.8 + 0.2 * Math.max(0, p)) + ")";
    const cr = q(sc, ".br-credit");
    if (cr) cr.style.opacity = clamp(prog(t, 1.1, 0.3));
    const sides = sc.querySelectorAll(".br-side");
    if (sides.length === 2) {
      p = outQuint(prog(t, 1.55, 0.4));
      set(sides[0], -520 * (1 - p), 0, 1, clamp(p * 1.5));
      p = outQuint(prog(t, 1.7, 0.4));
      set(sides[1], 520 * (1 - p), 0, 1, clamp(p * 1.5));
    }
    const fee = q(sc, ".br-fee");
    if (fee) {
      p = outBack(prog(t, 2.15, 0.35));
      set(fee, 0, 0, 0.4 + 0.6 * Math.max(0, p), clamp(prog(t, 2.15, 0.12)));
      const b = q(fee, "b");
      const target = Number(b.dataset.v || (/^€[0-9.]+m$/.test(b.textContent) ? b.textContent.replace(/[^0-9.]/g, "") : NaN));
      if (!isNaN(target)) {
        b.dataset.v = target;
        const val = target * outCubic(prog(t, 2.15, 0.7));
        b.textContent = "€" + (target % 1 === 0 ? Math.round(val) : Math.round(val * 10) / 10) + "m";
      }
    }
    p = outCubic(prog(t, 3.0, 0.35));
    const why = q(sc, ".br-ctx");
    if (why) set(why, 0, 30 * (1 - p), 1, p);
    set(q(sc, ".br-src"), 0, 24 * (1 - p), 1, p);
    const mk = q(sc, ".br-mark");
    if (mk) mk.style.opacity = outCubic(prog(t, 1.1, 0.4));
  }

  function brk(sc, t) {
    if (sc.classList.contains("cd")) return brkStill(sc, t);
    if (D.v2) return brkV2(sc, t);
    const bar = q(sc, ".br-bar");
    const ph = !!q(sc, ".br-photo");
    const barTop = parseFloat(getComputedStyle(bar).top) + bar.offsetHeight / 2;
    const startY = ph ? 630 : 960;
    let p = inOut(prog(t, 1.2, 0.5));
    bar.style.transform = "translateY(" + ((startY - barTop) * (1 - p)) + "px) scale(" + (1.5 - 0.5 * p + 0.05 * Math.sin(Math.min(t, 1.2) * Math.PI * 4) * (1 - p)) + ")";
    q(sc, ".br-bar i").style.opacity = 0.35 + 0.65 * Math.abs(Math.cos(t * 5));
    const im = q(sc, ".br-photo img");
    if (im) im.style.transform = "scale(" + (1.16 - 0.06 * outCubic(prog(t, 0, 0.6)) + 0.07 * clamp(t / BREAK)) + ")";
    const cr = q(sc, ".br-credit");
    if (cr) cr.style.opacity = clamp(prog(t, 1.7, 0.3));
    const head = q(sc, ".br-head");
    p = outBack(prog(t, 0.4, 0.35));
    head.style.opacity = clamp(prog(t, 0.4, 0.1));
    head.style.transform = "scale(" + (0.82 + 0.18 * Math.max(0, p)) + ")";
    const sides = sc.querySelectorAll(".br-side");
    if (sides.length === 2) {
      p = outQuint(prog(t, 1.9, 0.5));
      set(sides[0], -520 * (1 - p), 0, 1, clamp(p * 1.5));
      p = outQuint(prog(t, 2.1, 0.5));
      set(sides[1], 520 * (1 - p), 0, 1, clamp(p * 1.5));
    }
    const fee = q(sc, ".br-fee");
    if (fee) {
      p = outBack(prog(t, 2.6, 0.4));
      set(fee, 0, 0, 0.4 + 0.6 * Math.max(0, p), clamp(prog(t, 2.6, 0.15)));
      const b = q(fee, "b");
      const target = Number(b.dataset.v || (/^€[0-9.]+m$/.test(b.textContent) ? b.textContent.replace(/[^0-9.]/g, "") : NaN));
      if (!isNaN(target)) {
        b.dataset.v = target;
        const val = target * outCubic(prog(t, 2.6, 1.1));
        b.textContent = "€" + (target % 1 === 0 ? Math.round(val) : Math.round(val * 10) / 10) + "m";
      }
    }
    const words = sc.querySelectorAll(".br-ctx span");
    const ctxEnd = words.length ? 5.3 : 3.9;
    words.forEach(function (w, i) {
      const a = 3.7 + (1.4 * i) / Math.max(1, words.length);
      const pw = outCubic(prog(t, a, 0.25));
      set(w, 0, 18 * (1 - pw), 1, pw);
      w.style.display = "inline-block";
    });
    p = outCubic(prog(t, ctxEnd, 0.4));
    set(q(sc, ".br-src"), 0, 24 * (1 - p), 1, p);
    p = outCubic(prog(t, 1.7, 0.4));
    const mk = q(sc, ".br-mark");
    if (mk) mk.style.opacity = p;
  }

  function brkStill(sc, t) {
    const wave = Math.sin(Math.PI * Math.min(t, BREAK) / BREAK);
    const z = 1 + 0.03 * wave;
    const im = q(sc, ".br-photo img");
    if (im) im.style.transform = "scale(" + (1.02 + 0.06 * wave) + ")";
    q(sc, ".br-head").style.transform = "scale(" + z + ")";
    q(sc, ".br-bar i").style.opacity = 0.35 + 0.65 * Math.abs(Math.cos(t * 4));
    const sides = sc.querySelectorAll(".br-crest");
    sides.forEach(function (c) { c.style.transform = "scale(" + (1 + 0.04 * Math.sin(t * 2.2)) + ")"; });
  }

  function hook(sc, t) {
    if (q(sc, ".br-head")) return brk(sc, t);
    const k = q(sc, ".hk-kicker"), w1 = q(sc, ".hk-w1"), w2 = q(sc, ".hk-w2"), line = q(sc, ".hk-line"), sub = q(sc, ".hk-sub"), mark = q(sc, ".hk-mark");
    let p = outCubic(prog(t, 0.05, 0.35));
    set(k, 0, 30 * (1 - p), 1, p);
    p = prog(t, 0.12, 0.42);
    set(w1, -120 * (1 - outQuint(p)), 0, 1, clamp(p * 2));
    p = prog(t, 0.26, 0.42);
    set(w2, 120 * (1 - outQuint(p)), 0, 1, clamp(p * 2));
    p = outQuint(prog(t, 0.5, 0.5));
    line.style.transform = "scaleX(" + p + ")";
    p = outCubic(prog(t, 0.78, 0.4));
    set(sub, 0, 40 * (1 - p), 1, p);
    p = outCubic(prog(t, 0.9, 0.4));
    set(mark, 0, 0, 1, p);
    const z = 1 + 0.025 * (t / HOOK);
    w1.style.transform += " scale(" + z + ")";
    w2.style.transform += " scale(" + z + ")";
  }

  function wipeIn(sc, t) {
    const w = q(sc, ".wipe");
    const p = inOut(prog(t, 0, WIPE));
    w.style.transform = "translateX(" + (p * 2360) + "px)";
  }

  function move(sc, t, first) {
    wipeIn(sc, first ? t + LEAD : t);
    const s = (first ? t + LEAD : t) - 0.04;
    const bars = sc.querySelectorAll(".sbar i");
    bars.forEach(function (b, i) {
      const p = outCubic(prog(s, 0.15 + i * 0.07, 0.3));
      b.style.transform = "scaleX(" + p + ")";
    });
    let p = outBack(prog(s, 0.2, 0.45));
    set(q(sc, ".mv-stage"), 0, 0, 0.6 + 0.4 * p, clamp(prog(s, 0.2, 0.2)));
    p = outCubic(prog(s, 0.3, 0.4));
    set(q(sc, ".mv-count"), 0, 0, 1, p);
    const plate = q(sc, ".mv-plate");
    p = outQuint(prog(s, 0.18, 0.55));
    plate.style.clipPath = "inset(" + (100 - p * 100) + "% 0 0 0)";
    p = outQuint(prog(s, 0.42, 0.5));
    set(q(sc, ".mv-fn"), 0, 50 * (1 - p), 1, p);
    const ln = q(sc, ".mv-ln");
    p = outQuint(prog(s, 0.5, 0.6));
    set(ln, 0, 120 * (1 - p), 1, clamp(p * 1.6));
    ln.style.transform += " scale(" + (1 + 0.02 * clamp((s - 1.1) / 3)) + ")";
    const pos = q(sc, ".mv-pos");
    if (pos) { p = outCubic(prog(s, 0.75, 0.4)); set(pos, 0, 30 * (1 - p), 1, p * 0.86); }
    const hl = q(sc, ".mv-hl");
    if (hl) { p = outCubic(prog(s, 0.7, 0.45)); set(hl, 0, 30 * (1 - p), 1, p); }
    const band = sc.querySelectorAll(".band > div");
    p = outQuint(prog(s, 0.8, 0.5));
    set(band[0], -600 * (1 - p), 0, 1, 1);
    set(band[2], 600 * (1 - p), 0, 1, 1);
    p = outBack(prog(s, 1.05, 0.4));
    set(band[1], 0, 0, Math.max(0, p), clamp(prog(s, 1.05, 0.1)));
    const feeBox = q(sc, ".mv-fee");
    p = outCubic(prog(s, 1.25, 0.45));
    set(feeBox, 0, 40 * (1 - p), 1, p);
    const fee = q(sc, ".mv-fee .fee:not(.open)");
    if (fee) {
      const target = Number(fee.dataset.v || fee.textContent.replace(/[^0-9.]/g, ""));
      fee.dataset.v = target;
      const c = outCubic(prog(s, 1.25, 0.9));
      const val = target * c;
      const shown = target % 1 === 0 ? Math.round(val) : Math.round(val * 10) / 10;
      fee.innerHTML = "€" + shown + "<small>m</small>";
    }
    p = outCubic(prog(s, 1.5, 0.45));
    set(q(sc, ".mv-src"), 0, 30 * (1 - p), 1, p);
    p = outCubic(prog(s, 1.6, 0.45));
    set(q(sc, ".mv-foot"), 0, 0, 1, p);
  }

  function outro(sc, t) {
    wipeIn(sc, t);
    const s = t - 0.04;
    let p = outBack(prog(s, 0.2, 0.55));
    set(q(sc, ".ot-icon"), 0, 0, Math.max(0, p), clamp(prog(s, 0.2, 0.15)));
    p = outQuint(prog(s, 0.45, 0.55));
    set(q(sc, ".ot-big"), 0, 60 * (1 - p), 1, p);
    p = outCubic(prog(s, 0.75, 0.45));
    set(q(sc, ".ot-sub"), 0, 30 * (1 - p), 1, p);
    p = outCubic(prog(s, 0.9, 0.45));
    set(q(sc, ".ot-handle"), 0, 30 * (1 - p), 1, p);
  }

  function follow(t) {
    const fw = root.querySelector(".fw");
    if (!fw) return;
    const s = t - (total - FOLLOW);
    fw.style.display = s < 0 ? "none" : "block";
    if (s < 0) return;
    set(q(fw, ".fw-dim"), 0, 0, 1, clamp(prog(s, 0, 0.25)));
    let p = outBack(prog(s, 0.05, 0.45));
    const ring = s > 0.5 ? 14 * Math.sin((s - 0.5) * 22) * Math.exp(-(s - 0.5) * 4) : 0;
    const bell = q(fw, ".fw-bell");
    bell.style.opacity = clamp(prog(s, 0.05, 0.15));
    bell.style.transform = "scale(" + Math.max(0, p) + ") rotate(" + ring + "deg)";
    p = outCubic(prog(s, 0.15, 0.35));
    set(q(fw, ".fw-big"), 0, 50 * (1 - p), 1, p);
    p = outCubic(prog(s, 0.28, 0.35));
    set(q(fw, ".fw-sub"), 0, 40 * (1 - p), 1, p);
    p = outCubic(prog(s, 0.38, 0.35));
    set(q(fw, ".fw-handle"), 0, 30 * (1 - p), 1, p);
    const path = fw.querySelectorAll(".fw-arrow path");
    p = outCubic(prog(s, 0.5, 0.5));
    path[0].style.strokeDashoffset = String(520 * (1 - p));
    path[1].style.opacity = String(clamp(prog(s, 0.95, 0.1)));
  }

  function seek(t) {
    follow(t);
    if (FOLLOW > 0 && t >= total - FOLLOW) t = total - FOLLOW - 0.001;
    let idx, local;
    const off = HOOK > 0 ? 1 : 0;
    if (t < HOOK) { idx = 0; local = t; }
    else if (t < HOOK + cards.length * MOVE) { idx = off + Math.floor((t - HOOK) / MOVE); local = (t - HOOK) % MOVE; }
    else if (TAIL > 0) { idx = scenes.length - 1; local = t - HOOK - cards.length * MOVE; }
    else { idx = scenes.length - 1; local = cards.length ? MOVE - 0.001 : t; }
    scenes.forEach(function (sc, i) { sc.classList.toggle("on", i === idx); });
    const sc = scenes[idx];
    const kind = sc.dataset.s;
    if (kind === "hook") hook(sc, local);
    else if (kind === "move") move(sc, local, HOOK === 0 && idx === 0);
    else outro(sc, local);
    return idx;
  }

  window.reelDuration = total;
  window.reelScenes = scenes.map(function (sc, i) { return { kind: sc.dataset.s, start: sc.dataset.s === "hook" ? 0 : (sc.dataset.s === "move" ? HOOK + (i - (HOOK > 0 ? 1 : 0)) * MOVE : HOOK + cards.length * MOVE) }; });
  window.reelSeek = seek;

  function go() {
    fit();
    seek(D.hookless ? 0.5 : Math.min(total, 1.2));
    document.body.dataset.problems = problems.join("; ");
    document.body.dataset.ready = "1";
  }
  const params = new URLSearchParams(location.search);
  const preview = params.get("t");
  if (document.fonts && document.fonts.ready) {
    const imgs = Array.prototype.map.call(document.querySelectorAll("img"), function (im) {
      return im.complete ? Promise.resolve() : new Promise(function (res) { im.onload = res; im.onerror = res; });
    });
    Promise.all([document.fonts.load("900 100px 'Schibsted Grotesk'"), document.fonts.load("500 30px 'Schibsted Grotesk'")].concat(imgs))
      .catch(function () {})
      .then(function () { return document.fonts.ready; })
      .then(function () {
        go();
        if (preview) seek(Number(preview));
      });
  } else {
    go();
  }
})();
