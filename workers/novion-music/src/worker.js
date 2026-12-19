// Novion Music — catalog + licensing desk for Kundert Records.
// Separate worker (novion-music). Owner-only behind Cloudflare Access.
// Set to the owner's sign-in emails before deploying (the live Worker has the real list).
const ALLOWED = ["owner@example.com"];
const EDITABLE = ["title","category","bpm","music_key","genre","mood","tags","flags","notes","main_file","sellable","status","price_mp3","price_wav","price_unlimited","price_exclusive"];
const DEFAULTS = { price_mp3: "29.99", price_wav: "49.99", price_unlimited: "149.99", price_exclusive: "499", label: "Kundert Records" };

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function settings(env) {
  const { results } = await env.DB.prepare("SELECT k, v FROM settings").all();
  const s = { ...DEFAULTS };
  for (const r of results) s[r.k] = r.v;
  return s;
}

function csvCell(v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const who = (req.headers.get("cf-access-authenticated-user-email") || "").toLowerCase();
    if (!ALLOWED.includes(who)) return new Response("Not authorized", { status: 403 });

    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
    if (url.pathname === "/api/catalog" && req.method === "GET") {
      const t = await env.DB.prepare("SELECT * FROM tracks ORDER BY category, title COLLATE NOCASE").all();
      const f = await env.DB.prepare("SELECT * FROM files ORDER BY created DESC, title").all();
      return json({ tracks: t.results, files: f.results, settings: await settings(env), user: who });
    }
    const m = url.pathname.match(/^\/api\/tracks\/([a-z0-9]+)$/);
    if (m && req.method === "PATCH") {
      const body = await req.json().catch(() => ({}));
      const keys = Object.keys(body).filter(k => EDITABLE.includes(k));
      if (!keys.length) return json({ error: "nothing to update" }, 400);
      const vals = keys.map(k => {
        let v = body[k];
        if (k.startsWith("price_")) v = v === "" || v == null ? null : Number(v);
        if (k === "sellable") v = v ? 1 : 0;
        if (k === "status" && !["Draft","Ready","Listed"].includes(v)) v = "Draft";
        return v == null ? null : (typeof v === "string" ? v.slice(0, 2000) : v);
      });
      const sql = `UPDATE tracks SET ${keys.map(k => k + " = ?").join(", ")}, updated_at = ? WHERE id = ?`;
      await env.DB.prepare(sql).bind(...vals, new Date().toISOString(), m[1]).run();
      const row = await env.DB.prepare("SELECT * FROM tracks WHERE id = ?").bind(m[1]).first();
      return row ? json(row) : json({ error: "not found" }, 404);
    }
    if (url.pathname === "/api/settings" && req.method === "PUT") {
      const body = await req.json().catch(() => ({}));
      const stmts = Object.keys(DEFAULTS).filter(k => k in body).map(k =>
        env.DB.prepare("INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, String(body[k]).slice(0, 200)));
      if (stmts.length) await env.DB.batch(stmts);
      return json(await settings(env));
    }
    if (url.pathname === "/api/export.csv") {
      const s = await settings(env);
      const t = await env.DB.prepare("SELECT * FROM tracks WHERE sellable = 1 ORDER BY title COLLATE NOCASE").all();
      const head = ["Title","Category","BPM","Key","Genre","Mood","Tags","Status","MP3 lease","WAV lease","Unlimited","Exclusive","Main file","Stems"];
      const lines = [head.join(",")];
      for (const r of t.results) {
        lines.push([r.title, r.category, r.bpm, r.music_key, r.genre, r.mood, r.tags, r.status,
          r.price_mp3 ?? s.price_mp3, r.price_wav ?? s.price_wav, r.price_unlimited ?? s.price_unlimited, r.price_exclusive ?? s.price_exclusive,
          r.main_file ? "https://drive.google.com/file/d/" + r.main_file + "/view" : "", r.stem_files ? "yes" : "no"].map(csvCell).join(","));
      }
      return new Response(lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="kundert-records-catalog.csv"' } });
    }
    return json({ error: "not found" }, 404);
  }
};

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Novion Music</title>
<style>
:root{--bg:#0b0f14;--panel:#121821;--panel2:#18202b;--line:#243042;--text:#e8eef6;--muted:#8a99ad;--accent:#38d9f5;--accent2:#7cc4ff;--good:#3ddc97;--warn:#f5b941;--bad:#ff6b6b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line);position:sticky;top:0;background:rgba(11,15,20,.94);backdrop-filter:blur(6px);z-index:5}
.ring{width:30px;height:30px;border-radius:50%;background:conic-gradient(from 200deg,var(--accent2),var(--accent),transparent 85%);display:grid;place-items:center}
.ring:after{content:"";width:20px;height:20px;border-radius:50%;background:var(--bg);box-shadow:inset 0 0 0 5px var(--bg),0 0 0 0}
.ring i{position:absolute;width:6px;height:6px;border-radius:50%;background:var(--accent)}
.brand b{font-size:17px}.brand small{display:block;color:var(--muted);font-size:12px}
header .sp{flex:1}button,.btn{background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:7px 12px;font:inherit;cursor:pointer;text-decoration:none}
button.pri{background:linear-gradient(90deg,var(--accent2),var(--accent));color:#04121a;border:0;font-weight:600}
main{max-width:1200px;margin:0 auto;padding:16px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:14px}
.stat{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px}.stat b{font-size:22px;display:block}.stat span{color:var(--muted);font-size:12px}
.bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;align-items:center}
input,select,textarea{background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:8px 10px;font:inherit;width:100%}
.bar input{flex:1;min-width:180px;width:auto}.bar select{width:auto}
.chip{border-radius:999px;padding:5px 11px;font-size:13px}.chip.on{border-color:var(--accent);color:var(--accent)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;cursor:pointer}
.card:hover{border-color:var(--accent)}.card h3{margin:0 0 4px;font-size:15px}
.meta{color:var(--muted);font-size:12px}.tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.tag{font-size:11px;padding:2px 7px;border-radius:999px;background:var(--panel2);border:1px solid var(--line);color:var(--muted)}
.tag.warn{color:var(--warn);border-color:#5a4718}.tag.bad{color:var(--bad);border-color:#5a2424}.tag.good{color:var(--good);border-color:#1d4d39}
#side{position:fixed;top:0;right:0;width:min(560px,100%);height:100%;background:var(--panel);border-left:1px solid var(--line);transform:translateX(100%);transition:transform .2s;z-index:10;overflow:auto;padding:16px}
#side.open{transform:none}.row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}.row.four{grid-template-columns:repeat(4,1fr)}
label{font-size:12px;color:var(--muted);display:block}label input,label select,label textarea{margin-top:3px}
iframe{width:100%;height:110px;border:0;border-radius:10px;background:#000}
.files{margin-top:10px;max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:10px}
.files div{display:flex;justify-content:space-between;gap:8px;padding:7px 10px;border-bottom:1px solid var(--line);font-size:13px}
.files a{color:var(--accent2)}.note{color:var(--muted);font-size:12px;margin:6px 0}
#toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:var(--panel2);border:1px solid var(--line);padding:8px 14px;border-radius:10px;opacity:0;transition:opacity .2s}
dialog{background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:14px;max-width:420px;width:92%}
@media(max-width:600px){.row.four{grid-template-columns:1fr 1fr}header{flex-wrap:wrap}}
</style></head><body>
<header><div class="ring" style="position:relative"><i></i></div><div class="brand"><b>Novion Music</b><small id="lbl">Kundert Records catalog</small></div><div class="sp"></div>
<button onclick="openSettings()">License prices</button><a class="btn" href="/api/export.csv">Export CSV</a></header>
<main>
<div class="stats" id="stats"></div>
<div class="bar"><input id="q" placeholder="Search titles, tags, genre…" oninput="render()">
<select id="st" onchange="render()"><option value="">Any status</option><option>Draft</option><option>Ready</option><option>Listed</option></select>
<select id="sell" onchange="render()"><option value="">All items</option><option value="1">Sellable</option><option value="0">Not sellable</option></select></div>
<div class="bar" id="cats"></div>
<div class="grid" id="grid"></div>
</main>
<aside id="side"></aside>
<dialog id="dlg"><h3 style="margin-top:0">Default license prices</h3><p class="note">Used for any track without its own price.</p>
<div class="row"><label>MP3 lease ($)<input id="d_mp3"></label><label>WAV lease ($)<input id="d_wav"></label></div>
<div class="row"><label>Unlimited ($)<input id="d_unl"></label><label>Exclusive ($)<input id="d_exc"></label></div>
<label>Label name<input id="d_label"></label>
<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button onclick="dlg.close()">Cancel</button><button class="pri" onclick="saveSettings()">Save</button></div></dialog>
<div id="toast"></div>
<script>
let D={tracks:[],files:[],settings:{}},cat="",cur=null;
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast=m=>{const t=$("#toast");t.textContent=m;t.style.opacity=1;setTimeout(()=>t.style.opacity=0,1600)};
async function load(){const r=await fetch("/api/catalog");D=await r.json();$("#lbl").textContent=(D.settings.label||"Kundert Records")+" catalog";render()}
function fmtGB(b){return (b/1e9).toFixed(1)+" GB"}
function render(){
  const T=D.tracks;const cats=[...new Set(T.map(t=>t.category))];
  $("#stats").innerHTML=[["Catalog items",T.length],["Audio files",D.files.length],["Sellable",T.filter(t=>t.sellable).length],["Ready / Listed",T.filter(t=>t.status!=="Draft").length],["Total size",fmtGB(D.files.reduce((a,f)=>a+f.size,0))]].map(([k,v])=>'<div class="stat"><b>'+v+'</b><span>'+k+'</span></div>').join("");
  $("#cats").innerHTML=['<button class="chip '+(cat?"":"on")+'" onclick="cat=\\'\\';render()">All</button>'].concat(cats.map(c=>'<button class="chip '+(cat===c?"on":"")+'" onclick="cat=\\''+esc(c)+'\\';render()">'+esc(c)+' ('+T.filter(t=>t.category===c).length+')</button>')).join("");
  const q=$("#q").value.toLowerCase(),st=$("#st").value,se=$("#sell").value;
  const rows=T.filter(t=>(!cat||t.category===cat)&&(!st||t.status===st)&&(se===""||String(t.sellable)===se)&&(!q||[t.title,t.tags,t.genre,t.mood,t.flags,t.notes].join(" ").toLowerCase().includes(q)));
  $("#grid").innerHTML=rows.map(t=>'<div class="card" onclick="openT(\\''+t.id+'\\')"><h3>'+esc(t.title)+'</h3><div class="meta">'+esc(t.category)+' · '+t.files+' file'+(t.files>1?"s":"")+(t.bpm?' · '+esc(t.bpm)+' BPM':'')+(t.music_key?' · '+esc(t.music_key):'')+'</div><div class="tags">'+tagsFor(t)+'</div></div>').join("")||'<p class="note">Nothing matches.</p>';
}
function tagsFor(t){let h='<span class="tag '+(t.status==="Listed"?"good":"")+'">'+esc(t.status)+'</span>';
  (t.flags||"").split(",").filter(Boolean).forEach(f=>h+='<span class="tag '+(f==="cover"?"bad":"warn")+'">'+esc({cover:"Cover: can't license","ai-written":"AI-written","check-credits":"Check credits"}[f]||f)+'</span>');
  if(!t.sellable)h+='<span class="tag bad">Not sellable</span>';
  (t.tags||"").split(",").filter(Boolean).forEach(x=>h+='<span class="tag">'+esc(x.trim())+'</span>');return h}
function openT(id){cur=D.tracks.find(t=>t.id===id);const t=cur,s=D.settings;const fs=D.files.filter(f=>f.track_id===id);
  const opt=fs.map(f=>'<option value="'+f.id+'" '+(f.id===t.main_file?"selected":"")+'>'+esc(f.title)+(f.is_stem?" (stem)":"")+'</option>').join("");
  $("#side").innerHTML='<div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0;font-size:18px">'+esc(t.title)+'</h2><button onclick="closeT()">Close</button></div>'+
  '<p class="note">'+esc(t.category)+' · first saved '+esc(t.first)+', latest '+esc(t.last)+'</p>'+
  '<iframe id="pv" src="https://drive.google.com/file/d/'+t.main_file+'/preview" allow="autoplay"></iframe><p class="note">Preview plays from your Google Drive, so you need to be signed in to Google in this browser.</p>'+
  '<label>Main version (preview and export)<select id="f_main_file" onchange="$(\\'#pv\\').src=\\'https://drive.google.com/file/d/\\'+this.value+\\'/preview\\'">'+opt+'</select></label>'+
  '<div class="row"><label>Title<input id="f_title" value="'+esc(t.title)+'"></label><label>Status<select id="f_status">'+["Draft","Ready","Listed"].map(x=>'<option '+(t.status===x?"selected":"")+'>'+x+'</option>').join("")+'</select></label></div>'+
  '<div class="row four"><label>BPM<input id="f_bpm" value="'+esc(t.bpm)+'" inputmode="numeric"></label><label>Key<input id="f_music_key" value="'+esc(t.music_key)+'" placeholder="F#m"></label><label>Genre<input id="f_genre" value="'+esc(t.genre)+'" placeholder="R&B"></label><label>Mood<input id="f_mood" value="'+esc(t.mood)+'" placeholder="Dark"></label></div>'+
  '<label>Tags (comma separated)<input id="f_tags" value="'+esc(t.tags)+'"></label>'+
  '<div class="row"><label>Category<input id="f_category" value="'+esc(t.category)+'"></label><label>Rights<select id="f_sellable"><option value="1" '+(t.sellable?"selected":"")+'>Mine to sell</option><option value="0" '+(t.sellable?"":"selected")+'>Not sellable</option></select></label></div>'+
  '<p class="note" style="margin-top:12px">License prices (blank uses your defaults)</p>'+
  '<div class="row four"><label>MP3 lease<input id="f_price_mp3" value="'+(t.price_mp3??"")+'" placeholder="'+esc(s.price_mp3)+'"></label><label>WAV lease<input id="f_price_wav" value="'+(t.price_wav??"")+'" placeholder="'+esc(s.price_wav)+'"></label><label>Unlimited<input id="f_price_unlimited" value="'+(t.price_unlimited??"")+'" placeholder="'+esc(s.price_unlimited)+'"></label><label>Exclusive<input id="f_price_exclusive" value="'+(t.price_exclusive??"")+'" placeholder="'+esc(s.price_exclusive)+'"></label></div>'+
  '<label>Notes<textarea id="f_notes" rows="3">'+esc(t.notes)+'</textarea></label>'+
  '<div style="display:flex;gap:8px;margin-top:10px"><button class="pri" onclick="saveT()">Save</button></div>'+
  '<p class="note" style="margin-top:14px">'+fs.length+' files ('+t.stem_files+' stems)</p><div class="files">'+fs.map(f=>'<div><span>'+esc(f.title)+' <span class="meta">'+esc(f.ext)+' · '+(f.size/1e6).toFixed(1)+' MB · '+esc(f.folder)+'</span></span><a target="_blank" rel="noopener" href="https://drive.google.com/file/d/'+f.id+'/view">Open</a></div>').join("")+'</div>';
  $("#side").classList.add("open")}
function closeT(){$("#side").classList.remove("open");$("#pv")&&($("#pv").src="about:blank")}
async function saveT(){const body={};["title","status","bpm","music_key","genre","mood","tags","category","notes","main_file","price_mp3","price_wav","price_unlimited","price_exclusive"].forEach(k=>body[k]=$("#f_"+k).value.trim());body.sellable=$("#f_sellable").value==="1";
  const r=await fetch("/api/tracks/"+cur.id,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  if(!r.ok)return toast("Couldn't save");const row=await r.json();D.tracks[D.tracks.findIndex(t=>t.id===row.id)]=row;cur=row;render();toast("Saved")}
function openSettings(){const s=D.settings;$("#d_mp3").value=s.price_mp3;$("#d_wav").value=s.price_wav;$("#d_unl").value=s.price_unlimited;$("#d_exc").value=s.price_exclusive;$("#d_label").value=s.label;dlg.showModal()}
async function saveSettings(){const r=await fetch("/api/settings",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({price_mp3:$("#d_mp3").value,price_wav:$("#d_wav").value,price_unlimited:$("#d_unl").value,price_exclusive:$("#d_exc").value,label:$("#d_label").value})});D.settings=await r.json();dlg.close();load();toast("Prices saved")}
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeT()});
load();
</script></body></html>`;
