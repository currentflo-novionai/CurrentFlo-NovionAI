// ------------------------------------------------------------------ markdown
function inline(s) {
  var codes = [];
  s = s.replace(new RegExp(BT + "([^" + BT + "]+)" + BT, "g"), function (_, c) { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
  s = esc(s);
  s = s.replace(/!\[([^\]]*)\]\(((?:https?:\/\/|\/api\/)[^)\s]+)\)/g, "<img alt=\"$1\" src=\"$2\" loading=\"lazy\">");
  s = s.replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|mailto:)[^)\s]+)\)/g, "<a href=\"$2\" target=\"_blank\" rel=\"noopener\">$1</a>");
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?'"])/g, "$1<a href=\"$2\" target=\"_blank\" rel=\"noopener\">$2</a>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>").replace(/~~([^~]+)~~/g, "<del>$1</del>");
  s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return "<code>" + esc(codes[+i]) + "</code>"; });
  return s;
}
// ---- rich blocks: mermaid diagrams, display math, maps (Claude-style visuals inside replies)
var RICH = { loading: {}, cache: {} };
function loadScript(src) { if (RICH.loading[src]) return RICH.loading[src]; RICH.loading[src] = new Promise(function (res, rej) { var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); return RICH.loading[src]; }
function loadCss(href) { if (document.querySelector("link[data-href=\"" + href + "\"]")) return; var l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.setAttribute("data-href", href); document.head.appendChild(l); }
function renderRich() {
  Array.prototype.forEach.call(document.querySelectorAll(".rich[data-done=\"1\"]:not([data-ok])"), function (el) {
    el.setAttribute("data-ok", "1");
    var pre = el.querySelector("pre"), src = pre ? pre.textContent : "", kind = el.getAttribute("data-kind"), key = kind + "|" + src;
    if (RICH.cache[key]) { el.innerHTML = RICH.cache[key]; el.classList.add("on"); return; }
    if (kind === "mermaid") {
      loadScript("https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js").then(function () {
        if (!RICH.mm) { window.mermaid.initialize({ startOnLoad: false, theme: "dark", securityLevel: "strict", fontFamily: "ui-sans-serif, -apple-system, sans-serif", themeVariables: { primaryColor: "#30302e", primaryTextColor: "#f3f2ec", primaryBorderColor: "#b4b4b4", lineColor: "#b5b3a8", secondaryColor: "#3a3936", tertiaryColor: "#262624" } }); RICH.mm = 1; }
        RICH.n = (RICH.n || 0) + 1;
        return window.mermaid.render("mmd" + RICH.n + "x" + Date.now(), src);
      }).then(function (r) { RICH.cache[key] = r.svg; el.innerHTML = r.svg; el.classList.add("on"); }).catch(function () { el.classList.add("bad"); });
    } else if (kind === "math") {
      loadCss("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css");
      loadScript("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js").then(function () { var html = window.katex.renderToString(src, { displayMode: true, throwOnError: false }); RICH.cache[key] = html; el.innerHTML = html; el.classList.add("on"); }).catch(function () { el.classList.add("bad"); });
    }
  });
}
function inlineMath() {
  Array.prototype.forEach.call(document.querySelectorAll(".msg.ai .body:not(.cursor):not([data-im])"), function (el) {
    if (el.textContent.indexOf("\\(") < 0) return;
    el.setAttribute("data-im", "1");
    loadCss("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css");
    loadScript("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js").then(function () { return loadScript("https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"); }).then(function () { window.renderMathInElement(el, { delimiters: [{ left: "\\(", right: "\\)", display: false }, { left: "\\[", right: "\\]", display: true }], throwOnError: false, ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"] }); }).catch(function () {});
  });
}
function richInit() {
  if (RICH.obs || !window.MutationObserver) return;
  var t = null;
  RICH.obs = new MutationObserver(function () { if (t) return; t = setTimeout(function () { t = null; renderRich(); inlineMath(); }, 200); });
  RICH.obs.observe(document.body, { childList: true, subtree: true });
}
function mapHtml(src) {
  var d; try { d = JSON.parse(src); } catch (e) { return "<div class=\"code\"><pre><code>" + esc(src) + "</code></pre></div>"; }
  var raw = d.places || d.points || d.markers || (d.lat != null ? [d] : []);
  var pts = raw.map(function (p) { return { lat: Number(p.lat), lon: Number(p.lon != null ? p.lon : p.lng), name: p.name || p.label || "", note: p.note || p.address || "" }; }).filter(function (p) { return isFinite(p.lat) && isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180; }).slice(0, 20);
  if (!pts.length) return "";
  var la = pts.map(function (p) { return p.lat; }), lo = pts.map(function (p) { return p.lon; });
  var minLa = Math.min.apply(null, la), maxLa = Math.max.apply(null, la), minLo = Math.min.apply(null, lo), maxLo = Math.max.apply(null, lo);
  var dLa = Math.max((maxLa - minLa) * 0.18, 0.006), dLo = Math.max((maxLo - minLo) * 0.18, 0.009);
  var bbox = [minLo - dLo, minLa - dLa, maxLo + dLo, maxLa + dLa].map(function (x) { return x.toFixed(5); }).join("%2C");
  var url = "https://www.openstreetmap.org/export/embed.html?bbox=" + bbox + "&layer=mapnik&marker=" + pts[0].lat.toFixed(5) + "%2C" + pts[0].lon.toFixed(5);
  var list = (pts.length > 1 || pts[0].name) ? "<ol class=\"maplist\">" + pts.map(function (p) { return "<li><a target=\"_blank\" rel=\"noopener\" href=\"https://www.openstreetmap.org/?mlat=" + p.lat + "&mlon=" + p.lon + "#map=17/" + p.lat + "/" + p.lon + "\">" + esc(p.name || (p.lat.toFixed(4) + ", " + p.lon.toFixed(4))) + "</a>" + (p.note ? "<span> · " + esc(p.note) + "</span>" : "") + "</li>"; }).join("") + "</ol>" : "";
  return "<div class=\"mapcard\">" + (d.title ? "<div class=\"maptitle\">" + esc(d.title) + "</div>" : "") + "<iframe loading=\"lazy\" referrerpolicy=\"no-referrer\" src=\"" + url + "\"></iframe>" + list + "</div>";
}
function md(src) {
  var lines = String(src || "").replace(/\r/g, "").split("\n"), out = [], i = 0, para = [];
  function flush() { if (para.length) { out.push("<p>" + inline(para.join("\n")).replace(/\n/g, "<br>") + "</p>"); para = []; } }
  while (i < lines.length) {
    var l = lines[i];
    if (l.trim().indexOf(FENCE) === 0) {
      flush();
      var lang = l.trim().slice(3).trim(), buf = []; i++;
      while (i < lines.length && lines[i].trim().indexOf(FENCE) !== 0) { buf.push(lines[i]); i++; }
      var closed = i < lines.length; i++;
      if (lang === "mermaid") { out.push("<div class=\"rich mm\" data-kind=\"mermaid\" data-done=\"" + (closed ? "1" : "0") + "\"><pre>" + esc(buf.join("\n")) + "</pre></div>"); continue; }
      if (lang === "map") { out.push(closed ? mapHtml(buf.join("\n")) : "<div class=\"rich\"><pre>Loading map…</pre></div>"); continue; }
      if (lang === "math" || lang === "latex" || lang === "tex") { out.push("<div class=\"rich mathblock\" data-kind=\"math\" data-done=\"" + (closed ? "1" : "0") + "\"><pre>" + esc(buf.join("\n")) + "</pre></div>"); continue; }
      if (lang === "chart") { out.push(chartHtml(buf.join("\n"))); continue; }
      if (lang === "choices") { out.push(choicesHtml(buf.join("\n"))); continue; }
      out.push("<div class=\"code\"><div class=\"bar\"><span>" + esc(lang || "text") + "</span><button data-copy>" + "Copy" + "</button></div><pre><code>" + esc(buf.join("\n")) + "</code></pre></div>");
      continue;
    }
    var mopen = l.trim().indexOf("$$") === 0 ? "$$" : l.trim().indexOf("\\[") === 0 ? "\\[" : "";
    if (mopen) {
      flush();
      var mclose = mopen === "$$" ? "$$" : "\\]";
      var t0 = l.trim().slice(2), mbuf = [], mclosed = false;
      if (t0.length >= 2 && t0.slice(-2) === mclose) { mbuf.push(t0.slice(0, -2)); mclosed = true; i++; }
      else { if (t0) mbuf.push(t0); i++; while (i < lines.length) { var lt = lines[i].trim(); if (lt.slice(-2) === mclose) { mbuf.push(lt.slice(0, -2)); mclosed = true; i++; break; } mbuf.push(lines[i]); i++; } }
      out.push("<div class=\"rich mathblock\" data-kind=\"math\" data-done=\"" + (mclosed ? "1" : "0") + "\"><pre>" + esc(mbuf.join("\n")) + "</pre></div>");
      continue;
    }
    var hm = l.match(/^(#{1,4})\s+(.*)$/);
    if (hm) { flush(); out.push("<h" + hm[1].length + ">" + inline(hm[2]) + "</h" + hm[1].length + ">"); i++; continue; }
    if (/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(l)) { flush(); out.push("<hr>"); i++; continue; }
    if (/^\s*>/.test(l)) { flush(); var q = []; while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, "")); i++; } out.push("<blockquote>" + md(q.join("\n")) + "</blockquote>"); continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flush();
      var cells = function (r) { return r.trim().replace(/^\||\|$/g, "").split("|").map(function (c) { return c.trim(); }); };
      var head = cells(l); i += 2;
      var t = "<table><thead><tr>" + head.map(function (c) { return "<th>" + inline(c) + "</th>"; }).join("") + "</tr></thead><tbody>";
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { t += "<tr>" + cells(lines[i]).map(function (c) { return "<td>" + inline(c) + "</td>"; }).join("") + "</tr>"; i++; }
      out.push(t + "</tbody></table>"); continue;
    }
    var lm = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (lm) {
      flush();
      var ordered = /\d/.test(lm[2]), items = [], cur = null;
      while (i < lines.length) {
        var m2 = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (m2 && m2[1].length <= lm[1].length + 1) { cur = [m2[3]]; items.push(cur); i++; }
        else if (cur && lines[i].trim() && /^\s{2,}/.test(lines[i])) { cur.push(lines[i].replace(/^\s{2,4}/, "")); i++; }
        else break;
      }
      out.push((ordered ? "<ol>" : "<ul>") + items.map(function (it) { var sub = it.slice(1).join("\n"); return "<li>" + inline(it[0]) + (sub.trim() ? md(sub) : "") + "</li>"; }).join("") + (ordered ? "</ol>" : "</ul>"));
      continue;
    }
    if (!l.trim()) { flush(); i++; continue; }
    para.push(l); i++;
  }
  flush();
  return out.join("");
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-copy]");
  if (b) { var pre = b.closest(".code").querySelector("code"); copy(pre.textContent); b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1400); }
});

