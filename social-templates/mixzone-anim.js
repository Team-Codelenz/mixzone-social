window.MZ = (function () {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fee = (m) => m >= 1000 ? "€" + (m / 1000).toFixed(m % 1000 ? 2 : 0) + "B" : "€" + Math.round(m) + "M";
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const pop = (x) => { x = clamp(x); return x < 0.7 ? 0.4 + 0.72 * ease(x / 0.7) : 1.12 - 0.12 * ease((x - 0.7) / 0.3); };
  const crest = (c, cls) => c && c.wappen
    ? '<img class="' + (cls || "") + '" src="' + esc(c.wappen) + '" data-kurz="' + esc(c.kurz) + '" alt="">'
    : "<b>" + esc(c ? c.kurz : "") + "</b>";
  function fit(el, max, min) {
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > (max || el.clientWidth) && size > (min || 18)) { size -= 1; el.style.fontSize = size + "px"; }
    return el.scrollWidth <= (max || el.clientWidth);
  }
  async function ready(seek, duration, problems) {
    await Promise.all([...document.images].map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
    document.querySelectorAll("img[data-kurz]").forEach((img) => {
      if (img.naturalWidth) return;
      const b = document.createElement("b");
      b.textContent = img.dataset.kurz || "";
      if (img.parentElement) img.parentElement.classList.remove("has");
      img.replaceWith(b);
    });
    document.querySelectorAll("img.face").forEach((img) => { if (!img.naturalWidth) problems.push("photo failed"); });
    window.reelDuration = Number(duration.toFixed(2));
    window.reelSeek = seek;
    seek(window.reelDuration);
    document.body.dataset.problems = problems.join("; ");
    document.body.dataset.ready = "1";
  }
  return { esc, fee, clamp, ease, pop, crest, fit, ready };
})();
