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
      quoteCap: "Hit rate, last 10 reports",
      sample: "sample value",
      noData: function (n) { return "Not enough data yet, " + n + " of 10 rated"; },
      noDataShort: function (n) { return "Not enough data yet, " + n + " of 10"; },
      ticksAria: function (n, t) { return "Last " + n + " reports: " + t + " correct"; },
      srcNote: function (name, hint) { return "Source: X post by " + name + ". " + hint + "."; },
      hint: "Link in bio",
      tcKicker: "Transfer check",
      rated: function (n) { return n + " rated"; },
      sameWeek: "same as last week",
      lastWeek: function (n) { return "last week: " + n; },
      isNew: "new",
      legend: ["Correct", "Wrong", "last 10 rated reports, newest on the right"],
      noteSample: "<b>Sample values.</b> We only count what the person reported themselves.",
      note: "We only count what the person reported themselves.",
      trust: "Who can you trust?",
      trustLedeX: "Hit rates of the transfer insiders",
      trustLede: "The hit rates of transfer insiders. Measured, not guessed.",
      ranking: "Ranking",
      places: function (w, a, b) { return w + ", positions " + a + (b > a ? "–" + b : ""); },
      how: "How we measure",
      howRows: ["A rumour counts as correct if the move is official by the end of the transfer window.", "If the move collapses, it counts as wrong. Until then it stays open.", "We only show a hit rate after 10 rated reports.", "We only count what the person reported themselves, nothing added."],
      howEx: "Example: 9 of 10 rated reports correct makes 90%.",
      endH: "Back next week.",
      endP: "A new ranking every Monday, transfer checks with hit rates every day.",
      keys: "How to read the bar",
      ffTitle: "Real or fake?",
      ffQ: function (n, c) { return "Will " + n + " join " + c + "? Vote now."; },
      ffSticker: "Space for the poll sticker<br>Real or Fake",
      ffYes: "Real",
      ffNo: "Fake",
      ffKicker: "Real or fake? The answer",
      official: "Official",
      calledOff: "Called off",
      right: function (n) { return "Source was right, " + n + " days early."; },
      first: function (name, date) { return name + " first reported the move on " + date + "."; },
      offH: "Not happening.",
      offP: function (p, c) { return p + " will not join " + c + ". All reports on this move count towards the hit rate."; },
      votes: "Your votes",
      votesRight: function (p) { return p + "% of you got it right."; },
      srcOfficial: function (c) { return "Source: official confirmation by " + c + "."; },
      srcClubs: "Source: official club statements.",
      suKicker: "Status update",
      suOffMsg: "The move is off.",
      suOffSub: "All reports on this move will now be rated and count towards the hit rate.",
      suNote: function (c, n) { return "Source: official confirmation by " + c + ". First report: X post by " + n + "."; },
      vxPts: [["Fast", "Reports from the top insiders, minutes after the original."], ["Status bar", "Rumour, negotiating, agreed, official. At a glance."], ["Hit rate", "We track how often insiders get it right. Open rules."]],
      v2h: "Transfer news, minutes after the original.",
      v2p: "From the top insiders, laid out plainly: fee, status, our take and a link to the source.",
      v2hint: "Example with a made-up player and club.",
      v3h: "One look tells you how far a move has got.",
      v3rows: { geruecht: "First report, a club is interested.", verhandlung: "Clubs or player are in talks.", fix: "Deal agreed, not yet official.", offiziell: "The club has confirmed it.", geplatzt: "The move is not happening." },
      v4p: "We log every report and check at the end of the transfer window whether the move happened. That gives each insider a hit rate.",
      v4cap: "Hit rate from the last 10 reports, sample value",
      v4rules: ["We only count what someone reported themselves.", "A hit rate only appears after 10 rated reports.", "Open rules, a new ranking every week."],
      v5h: "Follow so you never miss a move.",
      v5p: "Transfer checks every day, the insider ranking every Monday.",
      safe: "safe zone in the circle"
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
      quoteCap: "Trefferquote, letzte 10 Meldungen",
      sample: "Beispielwert",
      noData: function (n) { return "Noch zu wenig Daten, " + n + " von 10 bewertet"; },
      noDataShort: function (n) { return "Noch zu wenig Daten, " + n + " von 10"; },
      ticksAria: function (n, t) { return "Letzte " + n + " Meldungen: " + t + " Treffer"; },
      srcNote: function (name, hint) { return "Quelle: X-Post von " + name + ". " + hint + "."; },
      hint: "Link in der Bio",
      tcKicker: "Transfer-Check",
      rated: function (n) { return n + " bewertet"; },
      sameWeek: "wie Vorwoche",
      lastWeek: function (n) { return "Vorwoche " + n + "."; },
      isNew: "neu",
      legend: ["Treffer", "Fehler", "letzte 10 bewertete Meldungen, die neueste rechts"],
      noteSample: "<b>Beispielwerte.</b> Gezählt wird nur, was die Person selbst gemeldet hat.",
      note: "Gezählt wird nur, was die Person selbst gemeldet hat.",
      trust: "Wem kannst du glauben?",
      trustLedeX: "Trefferquote der Transfer-Insider",
      trustLede: "Die Trefferquote der Transfer-Insider, gemessen statt geschätzt.",
      ranking: "Rangliste",
      places: function (w, a, b) { return w + ", Platz " + a + (b > a ? " bis " + b : ""); },
      how: "So messen wir",
      howRows: ["Ein Gerücht ist ein Treffer, wenn der Wechsel bis Ende der Transferphase offiziell ist.", "Platzt der Wechsel, zählt das Gerücht als Fehler. Bis dahin bleibt es offen.", "Eine Quote zeigen wir erst ab 10 bewerteten Meldungen.", "Gezählt wird nur, was die Person selbst gemeldet hat, ohne Zuspitzung."],
      howEx: "Beispiel: 9 von 10 bewerteten Meldungen richtig ergibt 90 %.",
      endH: "Nächste Woche wieder.",
      endP: "Jeden Montag die neue Rangliste, jeden Tag die Transfer-Checks mit Trefferquote.",
      keys: "So liest du den Balken",
      ffTitle: "Fix oder Fake?",
      ffQ: function (n, c) { return "Wechselt " + n + " zu " + c + "? Stimm ab."; },
      ffSticker: "Platz für den Umfrage-Sticker<br>Fix oder Fake",
      ffYes: "Fix",
      ffNo: "Fake",
      ffKicker: "Auflösung zu Fix oder Fake",
      official: "Offiziell",
      calledOff: "Wechsel abgesagt",
      right: function (n) { return "Quelle lag richtig, " + n + " Tage vorher."; },
      first: function (name, date) { return name + " meldete den Wechsel erstmals am " + date + "."; },
      offH: "Kommt nicht zustande.",
      offP: function (p, c) { return p + " wechselt nicht zu " + c + ". Alle Meldungen dazu fließen in die Trefferquote ein."; },
      votes: "Eure Stimmen",
      votesRight: function (p) { return p + " % von euch lagen richtig."; },
      srcOfficial: function (c) { return "Quelle: offizielle Bestätigung " + c + "."; },
      srcClubs: "Quelle: offizielle Vereinsangaben.",
      suKicker: "Status-Update",
      suOffMsg: "Der Wechsel kommt nicht zustande.",
      suOffSub: "Alle Meldungen dazu werden jetzt bewertet und fließen in die Trefferquote ein.",
      suNote: function (c, n) { return "Quelle: offizielle Bestätigung " + c + ". Erste Meldung: X-Post von " + n + "."; },
      vxPts: [["Schnell", "Meldungen der wichtigsten Insider, wenige Minuten nach dem Original."], ["Status-Balken", "Gerücht, Verhandlung, fix, offiziell. Auf einen Blick."], ["Trefferquote", "Wir messen, wie oft Insider richtig liegen. Mit offenen Regeln."]],
      v2h: "Transfer-Meldungen, wenige Minuten nach dem Original.",
      v2p: "Von den wichtigsten Insidern, sachlich aufbereitet: Ablöse, Status, Einschätzung und der Link zur Quelle.",
      v2hint: "Beispiel mit erfundenem Spieler und Verein.",
      v3h: "Ein Blick, und du weißt, wie weit ein Wechsel ist.",
      v3rows: { geruecht: "Erste Meldung, ein Verein zeigt Interesse.", verhandlung: "Vereine oder Spieler verhandeln.", fix: "Einigung gemeldet, offiziell fehlt noch.", offiziell: "Der Verein hat bestätigt.", geplatzt: "Der Wechsel kommt nicht zustande." },
      v4p: "Wir speichern jede Meldung und prüfen am Ende der Transferphase, ob der Wechsel wirklich kam. So entsteht die Trefferquote jedes Insiders.",
      v4cap: "Trefferquote aus den letzten 10 Meldungen, Beispielwert",
      v4rules: ["Gezählt wird nur, was jemand selbst gemeldet hat.", "Eine Quote gibt es erst ab 10 bewerteten Meldungen.", "Die Regeln stehen offen, jede Woche eine neue Rangliste."],
      v5h: "Folgen und nichts verpassen.",
      v5p: "Jeden Tag die Transfer-Checks, jeden Montag die Rangliste der Insider.",
      safe: "sichere Zone im Kreis"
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

  function ticks(str) {
    const s = String(str || "").toUpperCase().slice(-10);
    let h = "";
    let t = 0;
    for (const ch of s) {
      h += ch === "T" ? "<i></i>" : '<i class="x"></i>';
      if (ch === "T") t++;
    }
    return '<span class="ticks" role="img" aria-label="' + T_.ticksAria(s.length, t) + '">' + h + "</span>";
  }

  function band(von, nach, opts) {
    opts = opts || {};
    const nf = opts.shadeTo ? shade(nach.farbe, 0.8) : nach.farbe;
    return '<div class="band' + (opts.muted ? " muted" : "") + '">' +
      '<div style="background:' + von.farbe + ";color:" + txt(von.farbe) + '"><b>' + esc(von.kurz) + "</b><span data-fit=\"auto,20\">" + esc(von.name) + "</span></div>" +
      '<div class="ar">' + ic("arrow") + "</div>" +
      '<div class="to" style="background:' + nf + ";color:" + txt(nf) + '"><span data-fit="auto,20">' + esc(nach.name) + "</span><b>" + esc(nach.kurz) + "</b></div></div>";
  }

  function fee(a) {
    if (!a || a.mio == null) {
      return '<div><span class="fee open">' + T_.feeOpen + '</span><span class="cap">' + esc((a && a.text) || T_.feeOpenCap) + "</span></div>";
    }
    return '<div class="feebox"><span class="fee">' + T_.fee(num(a.mio)) + "</span><span class=\"cap\">" + esc(a.text || T_.feeCap) + "</span></div>";
  }

  function quote(q) {
    if (q.medium) return "";
    const label = T_.quoteCap + (q.beispielwert ? ", " + T_.sample : "");
    if (q.quote == null) {
      return '<div class="tq"><span class="na">' + T_.noData(esc(q.bewertet || 0)) + "</span></div>";
    }
    return '<div class="tq"><span class="p">' + esc(q.quote) + "<small>%</small></span>" + ticks(q.letzte10) + '</div><span class="cap">' + label + "</span>";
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
    const src = '<div class="src"><span class="who">' + esc(d.quelle.name) + "</span>" + quote(d.quelle) + "</div>";
    if (f === "x") {
      return '<div class="post tc fmt-x">' + head + pl + bd + '<div class="side">' + fee(d.abloese) + src + foot(quelleNote(d)) + "</div></div>";
    }
    const sum = f === "story" && d.zusammenfassung ? '<p class="sum">' + esc(d.zusammenfassung) + "</p>" : "";
    return '<div class="post tc fmt-' + f + '">' + head + pl + bd + '<div class="low">' + fee(d.abloese) + src + sum + "</div>" + foot(quelleNote(d)) + "</div>";
  }

  function rankRows(list, startIndex) {
    return list.map(function (r, i) {
      const pos = startIndex + i + 1;
      if (r.quote == null) {
        return '<li class="nd"><span class="no">–</span><span class="nm"><b>' + esc(r.name) + "</b><small>" + esc(r.bereich) + '</small></span><span class="pc"><span class="na">' + T_.noDataShort(esc(r.bewertet || 0)) + "</span></span></li>";
      }
      let vw = "";
      if (r.vorwoche != null) vw = '<span class="vw">' + (r.vorwoche === pos ? T_.sameWeek : T_.lastWeek(r.vorwoche)) + "</span>";
      if (r.vorwoche === null) vw = '<span class="vw">' + T_.isNew + "</span>";
      return '<li class="' + (pos === 1 ? "first" : "") + '"><span class="no">' + pos + '</span><span class="nm"><b>' + esc(r.name) + "</b><small>" + esc(r.bereich) + ", " + T_.rated(esc(r.bewertet)) + "</small>" + ticks(r.letzte10) + '</span><span class="pc"><span class="v">' + esc(r.quote) + "<small>%</small></span>" + vw + "</span></li>";
    }).join("");
  }

  function glaubenSlides(d) {
    const per = d.proSeite || 3;
    const rated = d.rangliste.filter(function (r) { return r.quote != null; }).sort(function (a, b) { return b.quote - a.quote; });
    const unrated = d.rangliste.filter(function (r) { return r.quote == null; });
    const all = rated.concat(unrated);
    const pages = [];
    for (let i = 0; i < all.length; i += per) pages.push({ items: all.slice(i, i + per), start: i });
    const slides = [{ k: "title" }];
    pages.forEach(function (p) { slides.push({ k: "rank", p: p }); });
    slides.push({ k: "how" }, { k: "end" });
    return { slides: slides, ranked: all };
  }

  function legend() {
    return '<div class="legend"><span><span class="ticks"><i></i></span>' + T_.legend[0] + '</span><span><span class="ticks"><i class="x"></i></span>' + T_.legend[1] + "</span><span>" + T_.legend[2] + "</span></div>";
  }

  function glNote(d) {
    return '<p class="note">' + (d.beispielwerte ? T_.noteSample : T_.note) + "</p>";
  }

  function glauben(d, f, slideNo) {
    const g = glaubenSlides(d);
    if (f === "x") {
      const top = g.ranked.slice(0, d.xAnzahl || 5);
      return '<div class="post ink glx fmt-x"><div class="l">' + logo(true) + "<h1>" + T_.trust + "</h1>" +
        '<p class="lede">' + T_.trustLedeX + '</p><p class="meta">' + esc(d.woche) + ", " + esc(d.zeitraum) + "<br>" + esc(d.stand) + "</p>" + glNote(d) +
        '</div><div class="r"><ol class="rl">' + rankRows(top, 0) + "</ol></div></div>";
    }
    const n = Math.min(Math.max(1, slideNo || 1), g.slides.length);
    const sl = g.slides[n - 1];
    const top = '<div class="top">' + logo(true) + '<span class="pg">' + n + " / " + g.slides.length + "</span></div>";
    let body = "";
    let cls = "";
    if (sl.k === "title") {
      cls = "s-title";
      body = ticks(d.titelMuster || "TTFTTTTFTT") + "<h1>" + T_.trust + "</h1>" +
        '<p class="lede">' + T_.trustLede + "</p>" +
        '<p class="meta">' + esc(d.woche) + ", " + esc(d.zeitraum) + "<br>" + esc(d.stand) + "</p>";
    } else if (sl.k === "rank") {
      cls = "s-rank";
      const a = sl.p.start + 1;
      const b = sl.p.start + sl.p.items.length;
      body = '<div class="rh"><h2>' + T_.ranking + "</h2><span>" + T_.places(esc(d.woche), a, b) + '</span></div><ol class="rl">' + rankRows(sl.p.items, sl.p.start) + "</ol>" + legend();
    } else if (sl.k === "how") {
      cls = "s-how";
      body = "<h2>" + T_.how + "</h2><ul class=\"how\">" +
        '<li><span class="ticks" style="--ts:56px"><i></i></span><span>' + T_.howRows[0] + "</span></li>" +
        '<li><span class="ticks" style="--ts:56px"><i class="x"></i></span><span>' + T_.howRows[1] + "</span></li>" +
        '<li><span class="mn">10+</span><span>' + T_.howRows[2] + "</span></li>" +
        '<li><span class="mn">1:1</span><span>' + T_.howRows[3] + "</span></li></ul>" +
        '<div class="ex">' + ticks("TTTTFTTTTT") + "<p>" + T_.howEx + "</p></div>";
    } else {
      cls = "s-end";
      body = "<h2>" + T_.endH + "</h2><p>" + T_.endP + "</p>" +
        '<p class="handle">' + esc(d.handle || "@mixzone") + "</p>" +
        '<div class="keys"><h3>' + T_.keys + "</h3>" + ["geruecht", "verhandlung", "fix", "offiziell", "geplatzt"].map(function (k) {
          return "<div>" + sbar(k) + "<span>" + stufe(k).t + "</span></div>";
        }).join("") + "</div>";
    }
    return '<div class="post ink gl fmt-feed ' + cls + '">' + top + '<div class="body">' + body + "</div>" + (sl.k === "how" || sl.k === "end" ? "" : glNote(d)) + "</div>";
  }

  function card(d, inner, opts) {
    opts = opts || {};
    const plate = d.nach.farbe;
    const pdk = onDark(plate) ? "" : " dk";
    return '<div class="card' + (opts.muted ? " muted" : "") + '"><div class="plate' + pdk + '" style="background:' + plate + '">' + (opts.bar ? sbar(d.stufe) : "") +
      '<p class="fn">' + esc(d.spieler.vorname) + '</p><p class="ln" data-fit="' + (opts.max || 170) + ',90">' + esc(d.spieler.nachname) + "</p></div>" +
      band(d.von, d.nach, { shadeTo: true, muted: opts.muted }) + inner + "</div>";
  }

  function fixFrage(d) {
    const claim = '<div class="claim"><span><span class="who">' + esc(d.quelle.name) + '</span></span><div class="src">' + quote(d.quelle) + '</div><p class="says">' + esc(d.meldung) + "</p></div>";
    const st = '<div class="sticker' + (d.stickerRahmen === false ? "" : " mark") + '">' + (d.stickerRahmen === false ? "" : "<span>" + T_.ffSticker + "</span>") + "</div>";
    return '<div class="post ff fmt-story"><h1 data-fit="140,96">' + T_.ffTitle + '</h1><p class="lede">' + esc(d.frage || T_.ffQ(d.spieler.nachname, d.nach.name)) + "</p>" +
      card(d, claim, { bar: true }) + st + foot(quelleNote(d)) + "</div>";
  }

  function fixAufloesung(d) {
    const ok = d.ergebnis === "offiziell";
    const key = ok ? "offiziell" : "geplatzt";
    const verdict = ok
      ? '<div class="verdict"><b>' + T_.right(esc(d.quelle.tageVorher)) + "</b>" + esc(T_.first(d.quelle.name, fdate(d.quelle.ersteMeldung))) + "</div>"
      : '<div class="verdict"><b>' + T_.offH + "</b>" + esc(T_.offP(d.spieler.vorname + " " + d.spieler.nachname, d.nach.name)) + "</div>";
    const u = d.umfrage || { fix: 50, fake: 50 };
    function opt(label, pct, right) {
      const lo = (pct < 22 ? " lo" : "") + (pct > 84 ? " hi" : "");
      return '<div class="opt' + (right ? " ok" + lo : "") + '"><i style="width:' + pct + '%"></i><span class="lb">' + (right ? ic("check") : "") + label + '</span><span class="pct">' + T_.pct(pct) + "</span></div>";
    }
    const right = ok ? u.fix : u.fake;
    const poll = '<div class="poll"><h3>' + T_.votes + "</h3>" + opt(T_.ffYes, u.fix, ok) + opt(T_.ffNo, u.fake, !ok) + "<p>" + T_.votesRight(right) + "</p></div>";
    const dd = Object.assign({}, d, { stufe: key });
    return '<div class="post ff ffa fmt-story">' + sbar(key) + '<p class="kicker">' + T_.ffKicker + '</p><h1 data-fit="150,80">' + (ok ? T_.official : T_.calledOff) + ".</h1>" +
      card(dd, verdict, { muted: !ok, max: 140 }) + poll + '<div style="flex:1"></div>' + foot(d.fussnote || (ok ? T_.srcOfficial(d.nach.name) : T_.srcClubs)) + "</div>";
  }

  function statusUpdate(d, f) {
    const ok = d.ergebnis === "offiziell";
    const key = ok ? "offiziell" : "geplatzt";
    const s = stufe(key);
    const name = esc(d.spieler.vorname) + '<b data-fit="' + (f === "x" ? "150,70" : "150,64") + '">' + esc(d.spieler.nachname) + "</b>";
    const msg = ok
      ? '<div><p class="msg">' + T_.right(esc(d.quelle.tageVorher)) + '</p><p class="sub">' + esc(T_.first(d.quelle.name, fdate(d.quelle.ersteMeldung))) + "</p></div>"
      : '<div><p class="msg">' + T_.suOffMsg + '</p><p class="sub">' + T_.suOffSub + "</p></div>";
    const fe = ok && d.abloese ? fee(Object.assign({ text: T_.feeClub }, d.abloese)) : "";
    const note = d.fussnote || (ok ? T_.suNote(d.nach.name, d.quelle.name) : T_.srcClubs);
    const bd = band(d.von, d.nach, { muted: !ok });
    const kick = '<span class="kicker">' + T_.suKicker + "<br>" + esc(fdate(d.datum)) + "</span>";
    if (f === "x") {
      return '<div class="post su fmt-x">' + sbar(key) + '<div class="row"><span class="stw ' + s.c + '">' + (ok ? T_.official : T_.calledOff) + "</span>" + kick + "</div>" +
        '<div class="mid"><p class="who2">' + name + '</p><div class="res">' + msg + fe + "</div></div>" + bd + foot(note) + "</div>";
    }
    return '<div class="post su fmt-feed">' + sbar(key) + '<div class="row"><span class="stw ' + s.c + '">' + (ok ? T_.official : T_.calledOff) + "</span>" + kick + "</div>" +
      '<p class="who2">' + name + "</p>" + bd + '<div class="res">' + msg + fe + "</div>" + foot(note) + "</div>";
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

  function nob(t) {
    return esc(t).split(" ").map(function (w) { return w.indexOf("-") > 0 ? '<span style="white-space:nowrap">' + w + "</span>" : w; }).join(" ");
  }

  function vorstellung(d, f) {
    const kern = '<span>' + nob(d.kern1) + '</span> <span>' + nob(d.kern2) + '</span>';
    const stair = ["geruecht", "verhandlung", "fix", "offiziell"].map(function (k) { return sbar(k); }).join("");
    if (f === "profil") {
      return '<div class="post pf fmt-profil"><img src="mixzone-icon.svg" alt="Mixzone">' + (d.markierung === false ? "" : '<i class="safe"></i><span class="safel">' + T_.safe + "</span>") + "</div>";
    }
    if (f === "x") {
      return '<div class="post vx fmt-x"><div class="l"><span class="logo big">' + '<img class="mark" src="mixzone-icon.svg" alt=""><img src="mixzone-wortmarke-hell.svg" alt="Mixzone"></span>' +
        '<h1>' + kern + '</h1><p class="lede">' + esc(d.unterzeile) + '</p><p class="handle">' + esc(d.handle) + '</p></div>' +
        '<ul class="pts">' +
        [ic("timer"), sbar("fix"), ticks("TTTTFTTTTT")].map(function (v, i) {
          return '<li><span class="vis">' + v + "</span><span><b>" + T_.vxPts[i][0] + "</b>" + T_.vxPts[i][1] + "</span></li>";
        }).join("") +
        "</ul></div>";
    }
    const total = 5;
    const n = Math.min(Math.max(1, d.slide || 1), total);
    const inkSlide = n === 4;
    const top = '<div class="top">' + logo(inkSlide) + '<span class="pg">' + n + " / " + total + "</span></div>";
    let body = "";
    if (n === 1) {
      body = '<div class="stair">' + stair + '</div><h1>' + nob(d.kern1) + '</h1><h1 class="k2">' + nob(d.kern2) + '</h1><p class="lede">' + esc(d.unterzeile) + "</p>";
    } else if (n === 2) {
      const b = d.beispiel;
      const claim = '<div class="claim"><span class="who">' + esc(b.quelle.name) + '</span><div class="src">' + quote(b.quelle) + '</div><p class="says">' + esc(b.meldung) + "</p></div>";
      body = "<h2>" + T_.v2h + '</h2><p class="lede">' + T_.v2p + "</p>" +
        card(b, claim, { bar: true, max: 150 }) + '<p class="hint">' + T_.v2hint + "</p>";
    } else if (n === 3) {
      const rows = ["geruecht", "verhandlung", "fix", "offiziell", "geplatzt"].map(function (k) { return [k, T_.v3rows[k]]; });
      body = "<h2>" + T_.v3h + '</h2><ul class="keys2">' + rows.map(function (r) {
        return "<li>" + sbar(r[0]) + '<span><b class="' + stufe(r[0]).c + '">' + stufe(r[0]).t + "</b>" + esc(r[1]) + "</span></li>";
      }).join("") + "</ul>";
    } else if (n === 4) {
      body = "<h2>" + T_.trust + '</h2><p class="lede">' + T_.v4p + "</p>" +
        '<div class="demo"><span class="p">86<small>%</small></span><div>' + ticks("TTTTTFTTTT") + '<span class="cap">' + T_.v4cap + "</span></div></div>" +
        '<ul class="rules">' + T_.v4rules.map(function (r) { return "<li>" + r + "</li>"; }).join("") + "</ul>";
    } else {
      body = '<div class="stair">' + stair + '</div><h2 class="big">' + T_.v5h + '</h2><p class="lede">' + T_.v5p + "</p>" + '<p class="handle">' + esc(d.handle) + '</p><p class="app">' + esc(d.appHinweis) + "</p>";
    }
    return '<div class="post vk fmt-feed s' + n + (inkSlide ? " ink" : "") + '">' + top + '<div class="body">' + body + "</div></div>";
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
    return '<div class="post pk fmt-feed' + (dark ? " ink" : " lt") + '" style="background:' + bg + '">' +
      '<div class="top">' + logo(dark) + '<span class="dt">' + esc(fdate(d.zeit)) + "</span></div>" +
      sbar(d.stufe) + '<span class="pill ' + s.c + '">' + s.t + "</span>" +
      '<div class="hl"><p class="fn">' + esc(d.spieler.vorname) + '</p><p class="ln" data-fit="300,110">' + esc(d.spieler.nachname) + '</p><p class="tl" data-fit="72,40">' + line + "</p></div>" +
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
    "folgen": folgen,
    "glauben": function (d, f) { return glauben(d, f, d.slide); },
    "fix-oder-fake": function (d, f) { return f === "aufloesung" ? fixAufloesung(d) : fixFrage(d); },
    "status-update": statusUpdate,
    "vorstellung": vorstellung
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
      const probs = overflowCheck(root);
      document.body.dataset.ready = "1";
      document.body.dataset.problems = probs.join(" | ");
      if (probs.length) console.warn("Mixzone-Vorlage:", probs);
    };
    if (document.fonts && document.fonts.ready) {
      Promise.all([document.fonts.load("900 100px 'Schibsted Grotesk'"), document.fonts.load("500 30px 'Schibsted Grotesk'")]).catch(function () {}).then(function () { return document.fonts.ready; }).then(go);
    } else go();
  }

  window.Mixzone = { render: render, slides: function (d) { return glaubenSlides(d).slides.length; } };
})();
