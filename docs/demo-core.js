// Shared client-side demo UI for the paste-and-scan landing page demos.
// 100% client-side: the pasted text is scanned in this tab and is never uploaded.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function mountDemo(cfg) {
  const $ = (id) => document.getElementById(id);
  const code = $("qx-code"), lang = $("qx-lang"), out = $("qx-results"), status = $("qx-status");
  if (!code || !out) return;
  const loadSample = () => {
    code.value = cfg.sample.code;
    if (lang) lang.value = cfg.sample.lang;
    status.textContent = "Broken sample loaded. Click \"Run Live Scan\".";
    out.innerHTML = "";
  };
  const run = () => {
    const text = code.value;
    if (!text.trim()) { status.textContent = "Paste some code first, or load the broken sample."; out.innerHTML = ""; return; }
    const t0 = performance.now();
    let res;
    try { res = cfg.scan(text, lang ? lang.value : cfg.sample.lang); }
    catch (e) { status.textContent = "Scan failed: " + (e && e.message ? e.message : e); return; }
    const ms = Math.max(0, performance.now() - t0);
    const findings = res.findings || [];
    const lines = text.split("\n");
    const count = { error: 0, warning: 0, note: 0 };
    for (const f of findings) count[f.severity] = (count[f.severity] || 0) + 1;
    status.textContent = "Scanned " + lines.length + " line(s) in " + ms.toFixed(1) + " ms, entirely in your browser.";
    let html = '<div class="qx-summary">' +
      '<span class="qx-badge qx-error">' + count.error + " error" + (count.error === 1 ? "" : "s") + "</span>" +
      '<span class="qx-badge qx-warning">' + count.warning + " warning" + (count.warning === 1 ? "" : "s") + "</span>" +
      '<span class="qx-badge qx-note">' + count.note + " note" + (count.note === 1 ? "" : "s") + "</span></div>";
    html += '<div class="qx-impact">' + cfg.impact(findings, res) + "</div>";
    if (!findings.length) {
      html += '<p class="qx-clean">No findings from the ' + esc(cfg.toolName) + " rules in this snippet.</p>";
    } else {
      html += '<ol class="qx-findings">';
      for (const f of findings) {
        const src = (lines[f.line - 1] ?? f.snippet ?? "").replace(/\t/g, "  ");
        html += '<li class="qx-finding qx-sev-' + esc(f.severity) + '">' +
          '<div class="qx-head"><span class="qx-badge qx-' + esc(f.severity) + '">' + esc(f.severity) + "</span> " +
          '<span class="qx-loc">line ' + esc(f.line) + ":" + esc(f.column) + "</span> " +
          "<code>" + esc(f.ruleId) + "</code>" + (f.invariant ? " <span class=\"qx-inv\">[" + esc(f.invariant) + "]</span>" : "") + "</div>" +
          '<pre class="qx-src"><span class="qx-ln">' + esc(f.line) + " |</span> " + esc(src) + "</pre>" +
          '<div class="qx-msg">' + esc(f.message) + "</div>" +
          (f.fix ? '<div class="qx-fix"><b>Fix:</b> ' + esc(f.fix) + "</div>" : "") +
          "</li>";
      }
      html += "</ol>";
    }
    html += '<div class="qx-cta"><p>' + cfg.ctaText(findings) + "</p>" + cfg.ctaLinks + "</div>";
    out.innerHTML = html;
  };
  $("qx-load").addEventListener("click", loadSample);
  $("qx-run").addEventListener("click", run);
  code.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run(); });
}
