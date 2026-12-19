const PAGE = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\"><title>Novion Trader AI8 (Beta)</title><meta name=\"theme-color\" content=\"#000000\">\n<style>\n/* tables */\n.tw{overflow-x:auto;-webkit-overflow-scrolling:touch}\ntable{width:100%;border-collapse:collapse;font-size:14px}\nth{color:var(--muted);font-weight:600;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;text-align:left;padding:7px 10px;border-bottom:1px solid var(--line2);white-space:nowrap}\ntd{padding:11px 10px;border-bottom:1px solid rgba(125,211,252,.08);white-space:nowrap}\ntd.sym{font-weight:750;letter-spacing:.02em}\ntr.click{cursor:pointer}tr.click:hover td{background:rgba(125,211,252,.05)}\ntr.ex td{white-space:normal;color:var(--muted);font-size:13px;background:#0a1122}\n#ordBox th:nth-child(4),#ordBox td:nth-child(4),#ordBox th:nth-child(5),#ordBox td:nth-child(5),#ordBox th:nth-child(7),#ordBox td:nth-child(7){text-align:right}\n.st{font-size:10.5px;font-weight:800;letter-spacing:.05em;border-radius:7px;padding:2px 8px}\n.st.ok{background:rgba(74,222,128,.14);color:#bbf7d0}.st.bad{background:rgba(251,113,133,.14);color:#fecdd3}.st.wait{background:rgba(252,211,77,.14);color:#fde68a}\n.empty{color:var(--muted);margin:4px 0;padding:14px;text-align:center;border:1px dashed var(--line2);border-radius:12px;font-size:14px}\n.sub{color:var(--muted);font-size:13px;margin:4px 0}\n.dh{display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap}\n.view{font-size:15px;line-height:1.6;margin:6px 0 12px;color:var(--soft)}\n.note{font-size:13px;color:var(--warn);margin:4px 0}\n.err{color:#fecdd3;background:rgba(251,113,133,.08);border:1px solid rgba(251,113,133,.3);border-radius:12px;padding:9px 12px;font-size:14px}\n\n/* decisions */\n.prop{border:1px solid var(--line);border-left:3px solid var(--line2);border-radius:12px;padding:11px 13px;margin:9px 0;background:#0a1122}\n.prop.ok{border-left-color:var(--up)}.prop.no{border-left-color:var(--down)}.prop.held{border-left-color:var(--warn)}\n.prop p{margin:6px 0;font-size:14px;color:var(--soft)}\n.pt{display:flex;gap:8px;align-items:center;flex-wrap:wrap}\n.side{font-size:10.5px;font-weight:800;letter-spacing:.07em;border-radius:7px;padding:2px 8px}.side.buy{background:rgba(74,222,128,.14);color:#bbf7d0}.side.sell{background:rgba(251,113,133,.14);color:#fecdd3}\n.verdict{font-size:13px;color:var(--muted)}\n.les{margin:8px 0 0;padding-left:20px}.les li{margin:7px 0;font-size:14px;color:var(--soft)}\n.run{display:flex;gap:11px;align-items:center;width:100%;text-align:left;background:transparent;border:0;border-radius:11px;padding:9px 10px;cursor:pointer}.run:hover,.run.on{background:rgba(125,211,252,.08)}\n.dotx{width:9px;height:9px;border-radius:50%;background:#3a4052;flex:none}.dotx.ok{background:var(--up)}.dotx.bad{background:var(--down)}.dotx.rev{background:var(--accent)}\n.rt b{display:block;font-size:14px;font-weight:600}.rt small{color:var(--muted);font-size:12px}\n#runBox{max-height:420px;overflow-y:auto}\n\n/* positions */\n.possum{display:flex;gap:8px;align-items:baseline;margin:0 0 12px;flex-wrap:wrap}.possum b{font-size:22px;letter-spacing:-.01em}\n.pcard{border:1px solid var(--line);border-radius:14px;padding:14px;margin:0 0 10px;background:linear-gradient(180deg,#121b33,#0c1424)}\n.ptop{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.pl,.pr{display:grid;gap:1px}.pr{text-align:right}\n.psym{font-size:18px;letter-spacing:.03em}.pr b{font-size:20px}\n.gauge{position:relative;height:8px;border-radius:999px;background:#16213a;margin:16px 0 5px}\n.gauge .gf{position:absolute;top:0;bottom:0;border-radius:999px}.gf.up{background:linear-gradient(90deg,#14794a,#34d399)}.gf.down{background:linear-gradient(90deg,#fb7185,#c0392b)}\n.gauge .gz{position:absolute;top:-3px;bottom:-3px;width:2px;background:#6b7288;text-decoration:none}\n.gauge .gt{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--warn);text-decoration:none;opacity:.85}\n.gauge .gm{position:absolute;top:-4px;width:4px;height:16px;margin-left:-2px;background:#fff;border-radius:2px;box-shadow:0 0 10px #fffa;text-decoration:none}\n.gl{display:flex;justify-content:space-between;font-size:11px;color:var(--muted)}\n.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.chips .chip{font-size:11.5px}\n\n/* trade history */\n.hfl{display:flex;gap:6px;margin:0 0 12px;flex-wrap:wrap}\n.hfb{border:1px solid var(--line2);background:transparent;color:var(--muted);border-radius:999px;padding:5px 14px;font-size:13px;cursor:pointer;transition:all .15s}\n.hfb:hover{color:var(--ink)}.hfb.on{background:rgba(56,189,248,.14);color:var(--ink);border-color:rgba(56,189,248,.45)}\n.tlist{display:grid;gap:8px}\n.trow{border:1px solid var(--line);border-radius:13px;padding:11px 14px;background:#0a1122;cursor:pointer;display:grid;gap:3px;transition:border-color .15s,background .15s}.trow:hover{border-color:var(--line2);background:#0d1629}\n.ttop{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.tl{display:grid}.tln{display:flex;gap:8px;align-items:center}\n.twhy{margin-top:7px;padding-top:9px;border-top:1px solid var(--line);color:var(--muted);font-size:13px;white-space:normal}\n\n/* forms + settings */\n.form{display:grid;gap:9px;max-width:460px}\n.fld{display:grid;gap:5px;font-size:13px;color:var(--muted)}\n.in{background:#0a1122;border:1px solid var(--line2);color:var(--ink);border-radius:11px;padding:9px 11px;font:inherit;font-size:14px;width:100%;transition:border-color .15s}\n.in:focus{border-color:var(--accent);outline:none}\n.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}\n.drawer{position:fixed;top:0;right:0;bottom:0;width:min(460px,100%);background:#0a1020;border-left:1px solid var(--line);z-index:40;transform:translateX(100%);transition:transform .25s ease;display:flex;flex-direction:column;padding-top:env(safe-area-inset-top,0px);box-shadow:-20px 0 60px #000a}\n.drawer.open{transform:none}\n.dhd{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid var(--line)}.dhd b{font-size:16px}\n#setBody{overflow-y:auto;padding:4px 18px calc(28px + env(safe-area-inset-bottom,0px));display:grid;gap:10px;align-content:start}\n#setBody h3{margin:16px 0 0;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}\n.seg{display:flex;border:1px solid var(--line2);border-radius:11px;overflow:hidden}.seg button{flex:1;border:0;background:transparent;padding:8px;cursor:pointer;color:var(--muted);transition:background .15s}.seg button.on{background:rgba(56,189,248,.14);color:var(--ink)}\n.chk{display:flex;gap:8px;align-items:center;font-size:14px}\ndetails.conn{border:1px solid var(--line);border-radius:13px;padding:0 13px;background:#0a1122}details.conn summary{cursor:pointer;padding:11px 0;display:flex;justify-content:space-between;gap:8px;align-items:center;list-style:none}details.conn summary::-webkit-details-marker{display:none}details.conn[open]{padding-bottom:13px}\n.wide{width:100%;margin-top:12px}\n#scrim{position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);z-index:35;display:none}#scrim.show{display:block}\n.toast{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);background:#0f1729;border:1px solid var(--line2);border-radius:13px;padding:11px 16px;font-size:14px;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:60;max-width:min(92vw,520px);box-shadow:0 12px 40px #000a}.toast.show{opacity:1;transform:translate(-50%,0)}.toast.bad{border-color:rgba(251,113,133,.4)}\n\n/* radar cards */\n.ms{border-color:rgba(129,140,248,.28);background:linear-gradient(180deg,rgba(24,30,66,.7),rgba(10,16,32,.7))}\n.sr{border-color:rgba(252,211,77,.22);background:linear-gradient(180deg,rgba(40,30,10,.55),rgba(10,16,32,.7))}\n.msh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px}\n.msb,.srb{font-weight:800;font-size:18px;letter-spacing:.01em}\n.ver{font-size:11px;font-weight:800;color:#04121a;background:var(--flow);border-radius:999px;padding:1px 9px;margin-left:6px;vertical-align:2px}\n.srb .ver{color:#1a0f00;background:linear-gradient(90deg,#ffb86b,#ffe08a)}\n.msprog{display:flex;align-items:center;gap:10px;margin:6px 0 10px}.msprog .bar{flex:1;height:6px;background:#16213a;border-radius:999px;overflow:hidden}.msprog .bar i{display:block;height:100%;width:0;background:var(--flow);transition:width .4s}\n.mst td.drv{white-space:normal;min-width:220px;max-width:380px;color:var(--soft);font-size:13px}\n.mst .num{text-align:right}.mst td.rk{color:var(--muted)}.mst td.sc{font-weight:800}.sc.hot{color:var(--up)}.sc.warm{color:var(--accent)}\n.flag{font-size:9.5px;font-weight:800;color:#fecdd3;border:1px solid rgba(251,113,133,.4);border-radius:5px;padding:0 5px;margin-left:6px;vertical-align:1px}\n.msd{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:20px;padding:8px 4px;color:var(--ink)}.msd h4{margin:12px 0 5px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}\n.pbar{display:grid;grid-template-columns:150px 1fr 48px;gap:8px;align-items:center;font-size:12.5px;margin:4px 0}.pbar .pb{height:6px;background:#16213a;border-radius:999px;overflow:hidden}.pbar .pb i{display:block;height:100%;background:var(--flow)}.pbar b{text-align:right;font-weight:600;color:var(--soft)}\nul.news{margin:4px 0;padding-left:18px;font-size:13px}ul.news li{margin:4px 0}\n.spk{font-weight:800}.spk.hot{color:#ffb86b}.spk.warm{color:#ffe08a}\n.pk{font-size:9.5px;font-weight:800;color:#04121a;background:var(--up);border-radius:5px;padding:1px 6px;margin-left:6px;vertical-align:1px}\n.tvb{font-size:9.5px;font-weight:700;color:var(--accent);border:1px solid rgba(56,189,248,.30);border-radius:5px;padding:0 5px;margin-left:6px}\ncode.hk{display:block;word-break:break-all;background:#0a1122;border:1px solid var(--line2);border-radius:9px;padding:9px;font-size:12px;color:var(--soft)}\n.mslive{margin:2px 0 10px}.mslive .row{margin-top:7px}.lchg{font-size:11.5px;margin-left:5px}\n.rbar{height:8px;border-radius:999px;background:#16213a;overflow:hidden;margin:14px 0 0}.rbar i{display:block;height:100%;background:var(--flow);transition:width .4s}\n.insight{margin:9px 0;padding:11px 14px;border-left:3px solid rgba(56,189,248,.45);background:#0a1122;border-radius:0 12px 12px 0;font-size:14px;color:var(--soft)}\n\n\n/* phone: tables become cards */\n@media (max-width:700px){\n#srCard .mst,#srCard .mst tbody,#msCard .mst,#msCard .mst tbody{display:block}\n#srCard .mst tr:first-child,#msCard .mst tr:first-child{display:none}\n#srCard .mst tr.click,#msCard .mst tr.click{display:grid;gap:2px 10px;align-items:center;padding:11px 13px;margin:0 0 8px;border:1px solid var(--line);border-radius:13px;background:#0a1122}\n#srCard .mst tr.click{grid-template-columns:1.1fr 1fr 1fr}\n#srCard .mst tr.click td,#msCard .mst tr.click td{border:0;padding:1px 0;white-space:normal;background:none!important}\n#srCard .mst tr.click td:nth-child(5),#srCard .mst tr.click td:nth-child(6),#srCard .mst tr.click td:nth-child(7){display:none}\n#srCard .mst tr.click td:nth-child(4)::before{content:\"Spike \";color:var(--muted);font-weight:400;font-size:12px}\n#srCard .mst tr.click td:nth-child(9)::before{content:\"Score \";color:var(--muted);font-weight:400;font-size:12px}\n#srCard .mst td.num,#msCard .mst td.num{text-align:left}\n#srCard .mst td.sym{font-size:16px}\n#msCard .mst tr.click{grid-template-columns:auto 1.2fr 1fr auto}\n#msCard .mst tr.click td:nth-child(5),#msCard .mst tr.click td:nth-child(6),#msCard .mst tr.click td:nth-child(8),#msCard .mst tr.click td:nth-child(9),#msCard .mst tr.click td:nth-child(10){display:none}\n#msCard .mst tr.click td:nth-child(4){grid-column:1/-1;order:5;font-size:12.5px;color:var(--muted);max-width:none;min-width:0}\n#msCard .mst td.sym{font-size:16px}\n#srCard .mst tr.ex,#msCard .mst tr.ex{display:block;margin:-4px 0 8px}#srCard .mst tr.ex td,#msCard .mst tr.ex td{display:block}\n#ordBox table,#ordBox tbody{display:block}#ordBox tr:first-child{display:none}\n#ordBox tr.click{display:grid;grid-template-columns:1fr auto auto;grid-template-areas:\"a b c\" \"d e f\";gap:2px 10px;align-items:center;padding:11px 13px;margin:0 0 8px;border:1px solid var(--line);border-radius:13px;background:#0a1122}\n#ordBox tr.click td{border:0;padding:1px 0;white-space:normal;text-align:left!important;background:none!important}\n#ordBox tr.click td:nth-child(2){grid-area:a;font-size:16px}#ordBox tr.click td:nth-child(3){grid-area:b;font-weight:700}#ordBox tr.click td:nth-child(6){grid-area:c}\n#ordBox tr.click td:nth-child(1){grid-area:d;color:var(--muted);font-size:12px}#ordBox tr.click td:nth-child(4){grid-area:e;font-size:13px}#ordBox tr.click td:nth-child(7){grid-area:f;font-size:13px}\n#ordBox tr.click td:nth-child(5),#ordBox tr.click td:nth-child(8){display:none}\n#ordBox tr.ex{display:block;margin:-4px 0 8px}#ordBox tr.ex td{display:block}\n}\n\n/* Novion \"Aurora\" identity — shared with the Novion App: midnight navy, cyan light, Space Grotesk headings */\n:root{--bg:#070b16;--bg2:#0a1020;--s1:rgba(15,23,41,.66);--s2:#0f1729;--s3:#152037;--panel:#0f1729;--panel2:#152037;--line:rgba(125,211,252,.10);--line2:rgba(125,211,252,.20);--ink:#e6f0ff;--text:#e6f0ff;--soft:#c8d6ee;--muted:#94a6c6;--dim:#62759a;--accent:#38bdf8;--accent2:#22d3ee;--up:#4ade80;--down:#fb7185;--warn:#fcd34d;--grad:linear-gradient(135deg,#7dd3fc 0%,#22d3ee 55%,#2dd4bf 100%);--flow:var(--grad);--glow:0 0 0 1px rgba(34,211,238,.06),0 12px 40px rgba(2,6,23,.55);--r:16px;--toph:52px;--display:\"Space Grotesk\",\"Inter\",ui-sans-serif,-apple-system,\"Segoe UI\",sans-serif;--read:\"Inter\",\"SF Pro Text\",ui-sans-serif,-apple-system,\"Segoe UI\",Roboto,sans-serif;color-scheme:dark}\n*{box-sizing:border-box}[hidden]{display:none!important}\nhtml,body{margin:0;color:var(--ink);font:15px/1.55 var(--read);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}\nhtml{background:var(--bg)}\nbody{background:radial-gradient(1100px 620px at 78% -8%,rgba(34,211,238,.10),transparent 62%),radial-gradient(900px 520px at -12% 108%,rgba(56,189,248,.08),transparent 60%),var(--bg);background-attachment:fixed;min-height:100vh}\nbutton{font:inherit;color:inherit}a{color:#7dd3fc}\nbutton:disabled{opacity:.55;cursor:default}\n::selection{background:rgba(34,211,238,.30)}\n::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-thumb{background:#1c2a45;border-radius:10px;border:3px solid transparent;background-clip:padding-box}\nbutton:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,a:focus-visible,summary:focus-visible,.trow:focus-visible,tr.click:focus-visible{outline:2px solid var(--accent2);outline-offset:2px}\n.svg,.actrow svg,.srun>svg,.tabs svg{width:18px;height:18px;flex:none;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}\n\n/* shell: glass sidebar + main column */\n.shell{display:flex;min-height:100vh;min-height:100dvh}\n.nvside{width:264px;flex:none;position:sticky;top:0;height:100vh;height:100dvh;overflow-y:auto;display:flex;flex-direction:column;background:rgba(10,16,32,.82);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-right:1px solid var(--line);z-index:30}\n.mainc{flex:1;min-width:0;display:flex;flex-direction:column}\n.sbrand{display:flex;align-items:center;gap:10px;padding:16px 16px 8px}\n.sbrand b{font-family:var(--display);font-weight:700;font-size:20px;letter-spacing:-.2px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent}\n.sbrand em{font-style:normal;font-size:10.5px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--dim);border:1px solid var(--line2);border-radius:999px;padding:1px 9px}\n.sbrand .sclose{margin-left:auto;display:none}\n.logo{width:28px;height:28px;flex:none;filter:drop-shadow(0 0 10px rgba(34,211,238,.45))}\n.srun{display:flex;align-items:center;gap:8px;margin:8px 12px 10px;padding:0 6px 0 14px;border-radius:12px;background:var(--grad);color:#03131c;box-shadow:0 6px 22px rgba(34,211,238,.25)}\n.srun:hover{filter:brightness(1.07)}\n.srun button{flex:1;border:0;background:transparent;color:#03131c;font-weight:700;font-size:15px;text-align:left;padding:11px 8px 11px 2px;cursor:pointer}\n.sect{padding:12px 22px 4px;font-size:11px;color:var(--dim);font-weight:600;letter-spacing:1.2px;text-transform:uppercase}\n.tabs{display:flex;flex-direction:column;gap:2px;margin:0;padding:0}\n.tabs button{position:relative;display:flex;align-items:center;gap:10px;margin:0 10px;border:0;background:transparent;color:var(--muted);padding:8px 12px;border-radius:10px;cursor:pointer;font-weight:500;font-size:14.5px;text-align:left;transition:color .15s,background .15s}\n.tabs button:hover{color:var(--ink);background:rgba(125,211,252,.07)}\n.tabs button.on{color:#fff;background:linear-gradient(90deg,rgba(34,211,238,.16),rgba(34,211,238,0));box-shadow:inset 3px 0 0 #22d3ee}\n.tabs button i{font-style:normal;display:grid;place-items:center;width:20px;height:20px;flex:none}\n.tabs .cnt{margin-left:auto;font-style:normal;font-size:11px;font-weight:700;background:rgba(34,211,238,.16);color:#a5f3fc;border-radius:999px;padding:0 7px;min-width:20px;text-align:center}\n.actrow{display:flex;align-items:center;gap:10px;margin:0 10px;padding:0 12px;border-radius:10px;color:var(--muted);transition:background .15s,color .15s}\n.actrow:hover{background:rgba(125,211,252,.07);color:var(--ink)}\n.actrow button{flex:1;border:0;background:transparent;color:inherit;font-size:14px;text-align:left;padding:7px 0;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.actrow.danger:hover{color:#fda4af}\n.grow{flex:1;min-height:12px}\n.me{display:flex;align-items:center;gap:10px;margin:8px;padding:10px;border-radius:12px;border-top:1px solid var(--line);cursor:pointer}\n.me:hover{background:rgba(125,211,252,.06)}\n.avatar{width:32px;height:32px;border-radius:50%;background:var(--grad);display:grid;place-items:center;font-weight:700;font-size:13px;color:#03131c;flex:none}\n.me .who{flex:1;min-width:0;font-size:14px;line-height:1.3}.me .who small{display:block;color:var(--dim);font-size:12px}\n\n/* top bar */\n.top{position:sticky;top:0;z-index:20;height:52px;display:flex;align-items:center;gap:10px;padding:0 24px;background:rgba(7,11,22,.55);backdrop-filter:blur(10px) saturate(1.3);-webkit-backdrop-filter:blur(10px) saturate(1.3);border-bottom:1px solid var(--line)}\n.top .ttl{font-family:var(--display);font-weight:600;font-size:17px;letter-spacing:-.2px}\n.top .menu{display:none}\n.badge{font-size:10.5px;font-weight:800;letter-spacing:.12em;border-radius:999px;padding:3px 10px;border:1px solid}\n.badge.paper{color:var(--warn);border-color:rgba(252,211,77,.35);background:rgba(252,211,77,.08)}\n.badge.live{color:#fff;background:#c0392b;border-color:#e05a4a;animation:pulse 2s infinite}\n@keyframes pulse{0%,100%{box-shadow:0 0 0 0 #e74c3c55}50%{box-shadow:0 0 0 6px #e74c3c00}}\n.chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted);border:1px solid var(--line2);border-radius:999px;padding:2px 10px;white-space:nowrap;background:rgba(15,23,41,.7)}\n.chip.on{color:#99f6e4;border-color:rgba(45,212,191,.4);background:rgba(45,212,191,.10)}\n.chip.on::before{content:\"\";width:6px;height:6px;border-radius:50%;background:#2dd4bf;animation:live 2s infinite}\n.chip.bad{color:#fecdd3;border-color:rgba(251,113,133,.4);background:rgba(251,113,133,.10)}\n@keyframes live{0%{box-shadow:0 0 0 0 rgba(45,212,191,.55)}70%{box-shadow:0 0 0 6px rgba(45,212,191,0)}100%{box-shadow:0 0 0 0 rgba(45,212,191,0)}}\n.sp{flex:1}\n.swrap{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted)}\n.sw{width:40px;height:23px;border-radius:999px;border:1px solid var(--line2);background:#122039;position:relative;cursor:pointer;padding:0;transition:background .2s,border-color .2s;flex:none}\n.sw::after{content:\"\";position:absolute;top:3px;left:3px;width:15px;height:15px;border-radius:50%;background:#7d8fb0;transition:transform .2s,background .2s}\n.sw.on{background:#22d3ee;border-color:#22d3ee}.sw.on::after{transform:translateX(17px);background:#03131c}\n.go{border:0;background:var(--grad);color:#03131c;font-weight:700;padding:8px 15px;border-radius:12px;cursor:pointer;box-shadow:0 4px 16px rgba(34,211,238,.22);transition:filter .15s,transform .1s}\n.go:hover{filter:brightness(1.07)}.go:active{transform:translateY(1px)}\n.btn{border:1px solid var(--line2);background:transparent;color:var(--ink);padding:7px 13px;border-radius:12px;cursor:pointer;font-size:14px;transition:border-color .15s,background .15s}\n.btn:hover{border-color:rgba(34,211,238,.5);background:rgba(34,211,238,.05)}\n.btn.sm{padding:4px 11px;font-size:12.5px;border-radius:10px}\n.icon{border:0;background:transparent;cursor:pointer;font-size:18px;padding:5px 9px;border-radius:10px;color:var(--muted);display:inline-grid;place-items:center}.icon:hover{color:var(--ink);background:rgba(125,211,252,.08)}\n.icon svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}\n\n/* content */\n.wrap{width:100%;max-width:1180px;margin:0 auto;padding:20px 24px 56px;display:grid;gap:16px;align-content:start}\n.card{background:var(--s1);border:1px solid var(--line);border-radius:var(--r);padding:18px;min-width:0;box-shadow:var(--glow)}\n.card h2{margin:0 0 12px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);font-weight:600}\n.ch{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.ch h2{margin:0}\n.pane{display:none;gap:16px;align-content:start;animation:fi .18s ease-out}.pane.on{display:grid}\n@keyframes fi{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}\n.foot{text-align:center;font-size:12px;color:var(--dim);max-width:760px;margin:8px auto 0}\n.pmrow{display:flex;justify-content:flex-end;align-items:center;gap:8px;font-size:12px;color:var(--muted);margin:-6px 0 -6px}\n.pmrow .seg{width:104px}.pmrow .seg button{padding:4px 8px;font-weight:700}\n\n/* tiles */\n.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}\n.tile{position:relative;background:var(--s1);border:1px solid var(--line);border-radius:var(--r);padding:14px 16px;min-width:0;box-shadow:var(--glow)}\n.tile small{display:block;color:var(--muted);font-size:11px;letter-spacing:.07em;text-transform:uppercase;font-weight:600}\n.tile b{display:block;font-family:var(--display);font-size:23px;line-height:1.2;font-weight:600;letter-spacing:-.02em;margin:4px 0 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.tile span{display:block;color:var(--muted);font-size:12px}\n#tiles{grid-template-columns:repeat(4,minmax(0,1fr))}\n#tiles .tile.hero{grid-column:span 2;grid-row:span 2;padding:22px 24px;display:flex;flex-direction:column;justify-content:flex-end;min-height:178px;border-color:rgba(56,189,248,.28);background:radial-gradient(520px 240px at 0 0,rgba(56,189,248,.22) 0,transparent 70%),radial-gradient(360px 200px at 100% 100%,rgba(45,212,191,.16) 0,transparent 70%),linear-gradient(180deg,#0f1a33,#09101f)}\n#tiles .tile.hero small{font-size:12px;position:absolute;top:20px;left:24px}\n#tiles .tile.hero b{font-size:clamp(34px,4.4vw,54px);line-height:1.05;font-weight:700;letter-spacing:-.04em;background:linear-gradient(120deg,#e6f0ff 10%,#7dd3fc 55%,#22d3ee 90%);-webkit-background-clip:text;background-clip:text;color:transparent;margin:0 0 6px}\n#tiles .tile.hero span{font-size:13px}\n.pill{position:absolute;top:16px;right:18px;font-style:normal;font-size:12.5px;font-weight:700;border-radius:999px;padding:4px 12px;border:1px solid var(--line2);background:rgba(7,11,22,.55);color:var(--soft)}\n.pill.up{color:#bbf7d0;border-color:rgba(74,222,128,.4);background:rgba(74,222,128,.10)}.pill.down{color:#fecdd3;border-color:rgba(251,113,133,.4);background:rgba(251,113,133,.10)}\n.up{color:var(--up)}.down{color:var(--down)}\n.tile b.up{color:var(--up)}.tile b.down{color:var(--down)}\n#tiles .tile.hero b.up,#tiles .tile.hero b.down{color:transparent}\n.rst{grid-template-columns:repeat(3,minmax(0,1fr))}\n.grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}\n.grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:14px}\n\n/* overview layout */\n#pane-overview.on{grid-template-columns:repeat(12,minmax(0,1fr));align-items:start}\n#pane-overview>*{grid-column:1/-1}\n#pane-overview>.c-chart{grid-column:span 8}\n#pane-overview>.c-pos{grid-column:span 4;grid-row:span 2}\n#pane-overview>.c-dec{grid-column:span 8}\n#chart{width:100%;height:250px;display:block;touch-action:none}\n\n/* sheet (modal / bottom sheet) */\n.sheet{position:fixed;inset:0;z-index:55;display:grid;place-items:center;padding:16px;background:rgba(2,6,15,.68);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}\n.sheetbox{width:min(660px,100%);max-height:86vh;max-height:86dvh;overflow:auto;background:rgba(10,16,32,.97);border:1px solid var(--line2);border-radius:20px;box-shadow:0 30px 80px rgba(0,0,0,.6);padding:18px 18px 22px}\n.shhd{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.shhd b{font-family:var(--display);font-size:18px;letter-spacing:-.3px}\n.gstat{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}\n.gitem{border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:0 0 9px;background:rgba(15,23,41,.6)}\n.gitem .gt1{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.gitem b{font-family:var(--display);font-size:17px}\n.gitem p{margin:6px 0 0;font-size:13.5px;color:var(--soft)}\n.ghead{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}\nhtml.noscroll,html.noscroll body{overflow:hidden}\n.btabs{display:none}\n#sscrim{position:fixed;inset:0;background:rgba(2,6,15,.6);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);z-index:44;display:none}\n.pact{display:flex;gap:8px;margin-top:10px}\n.tchart{margin-top:10px}.tchart svg{width:100%;height:auto;display:block}.tchart .sub{padding:8px 0}\n\n/* login */\n.login{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px}\n.login .card{width:min(400px,100%);display:grid;gap:14px;text-align:center;padding:30px 26px;background:rgba(15,23,41,.8);box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 1px rgba(34,211,238,.14)}\n.login .brandrow{display:flex;align-items:center;justify-content:center;gap:12px}\n.login .logo{width:48px;height:48px}\n.login .brand{font-family:var(--display);font-weight:700;font-size:26px;letter-spacing:-.5px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent}\n.setupc{border-color:rgba(56,189,248,.28);background:linear-gradient(180deg,rgba(17,32,64,.8),rgba(10,16,32,.8))}.setupc h2{color:var(--ink);text-transform:none;letter-spacing:0;font-size:17px;font-family:var(--display)}\n\n/* layout responsive */\n@media (max-width:1180px){\n#pane-overview>.c-chart,#pane-overview>.c-pos,#pane-overview>.c-dec{grid-column:1/-1;grid-row:auto}\n#pane-overview>.c-pos{order:3}#pane-overview>.c-chart{order:4}#pane-overview>.c-dec{order:5}\n}\n@media (max-width:980px){.grid2{grid-template-columns:1fr}.msd{grid-template-columns:1fr}.grid4{grid-template-columns:repeat(2,minmax(0,1fr))}.pbar{grid-template-columns:120px 1fr 44px}}\n@media (max-width:860px){\n.nvside{position:fixed;z-index:46;left:0;top:0;bottom:0;width:min(300px,86vw);transform:translateX(-102%);transition:transform .25s ease;box-shadow:20px 0 60px rgba(0,0,0,.6)}\nhtml.sideopen .nvside{transform:none}html.sideopen #sscrim{display:block}\n.sbrand .sclose{display:inline-grid}\n.top{padding:0 12px;gap:8px}.top .menu{display:inline-grid}\n.top .ttl{font-size:16px}\n.wrap{padding:14px 14px calc(88px + env(safe-area-inset-bottom,0px));gap:14px}\n.btabs{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:40;gap:2px;padding:6px 8px calc(6px + env(safe-area-inset-bottom,0px));background:rgba(8,13,26,.9);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4);border-top:1px solid var(--line)}\n.btabs button{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;border:0;background:transparent;color:var(--muted);padding:7px 4px 6px;font-size:11px;border-radius:12px;cursor:pointer}\n.btabs button svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}\n.btabs button.on{color:#fff;background:rgba(34,211,238,.10)}.btabs button.on svg{stroke:#22d3ee}\n.btabs button.on::before{content:\"\";position:absolute;left:30%;right:30%;top:0;height:2px;border-radius:2px;background:var(--grad)}\n.toast{bottom:calc(84px + env(safe-area-inset-bottom,0px))}\n.card{padding:15px;border-radius:16px}\n.tile b{font-size:20px}\n#tiles{grid-template-columns:repeat(2,minmax(0,1fr))}\n#tiles .tile.hero{grid-column:1/-1;grid-row:auto;min-height:150px;padding:20px}\n#tiles .tile.hero small{top:18px;left:20px}\n.rst{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.rst .tile{padding:10px}.rst .tile b{font-size:18px}.rst .tile span{font-size:11px}\n#chart{height:210px}\n#mkt,#runLbl{display:none}\n.sheet{align-items:end;padding:0}.sheetbox{width:100%;border-radius:20px 20px 0 0;max-height:88dvh;padding-bottom:calc(22px + env(safe-area-inset-bottom,0px))}\n}\n@media (max-width:520px){.go{padding:7px 12px}}\n\n/* P&L tab */\n.pnlhero{padding:6px 2px 2px;display:grid;gap:2px}.pnlhero small{color:var(--muted);font-size:12px;letter-spacing:.07em;text-transform:uppercase;font-weight:600}\n.pnlhero b{font-family:var(--display);font-size:clamp(34px,5vw,52px);letter-spacing:-.04em;line-height:1.05}.pnlhero b.up{color:var(--up)}.pnlhero b.down{color:var(--down)}.pnlhero span{color:var(--muted);font-size:13px}\n.pnlstats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-top:14px}\n.pnlstats .tile{padding:12px 14px}.pnlstats .tile b{font-size:19px}\n.pnlcard{margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}\n.pnlbars{width:100%;height:auto;display:block;margin-top:6px}\n.pnlnav{display:flex;align-items:center;gap:6px}.pnlnav b{font-family:var(--display);font-size:17px;min-width:150px;text-align:center}\n.pnlmt{font-weight:700;font-size:14px}.pnlmt.up{color:var(--up)}.pnlmt.down{color:var(--down)}\n.calg{display:grid;grid-template-columns:repeat(7,minmax(0,1fr)) 78px;gap:6px;margin-top:12px}\n.calh{font-size:11px;color:var(--dim);text-transform:uppercase;letter-spacing:.08em;text-align:center;padding:2px 0}\n.calc{min-height:74px;border:1px solid var(--line);border-radius:12px;padding:7px 8px;display:flex;flex-direction:column;gap:2px;background:rgba(15,23,41,.45);min-width:0}\n.calc.off{border-color:transparent;background:none}.calc .cd{font-size:11.5px;color:var(--muted)}\n.calc b{font-family:var(--display);font-size:15px;letter-spacing:-.02em}.calc small{font-size:10.5px;color:var(--muted)}\n.calc.g{background:rgba(74,222,128,.12);border-color:rgba(74,222,128,.34);cursor:pointer}.calc.g b{color:#86efac}\n.calc.r{background:rgba(251,113,133,.12);border-color:rgba(251,113,133,.34);cursor:pointer}.calc.r b{color:#fda4af}\n.calc.today{box-shadow:inset 0 0 0 1.5px var(--accent2)}.calc.sel{outline:2px solid var(--accent2);outline-offset:1px}\n.calw{display:grid;place-items:center;font-weight:700;font-size:13px;border-radius:12px;background:rgba(15,23,41,.45);border:1px dashed var(--line2)}.calw.up{color:var(--up)}.calw.down{color:var(--down)}\n@media (max-width:980px){.pnlstats{grid-template-columns:repeat(3,minmax(0,1fr))}}\n@media (max-width:860px){.pnlstats{grid-template-columns:repeat(2,minmax(0,1fr))}.calg{grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.wkh,.calw{display:none}.calc{min-height:54px;padding:4px 5px;border-radius:9px}.calc b{font-size:11.5px}.calc small{display:none}.pnlnav b{min-width:120px;font-size:15px}}\n@media (max-width:860px){#pnlCal table th:nth-child(3),#pnlCal table td:nth-child(3),#pnlCal table th:nth-child(4),#pnlCal table td:nth-child(4){display:none}#pnlCal td,#pnlCal th{padding:10px 6px}}\n\n/* brand + webull chip */\n.sbrand .bt{display:grid;line-height:1.15;min-width:0}.sbrand .bt b{font-size:17px}.sbrand .bt em{border:0;padding:0;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--accent2);font-weight:600}\n.login .brand{font-size:22px;line-height:1.15}\n@media (max-width:640px){#wbChip{max-width:150px;overflow:hidden;text-overflow:ellipsis;font-size:11px;padding:2px 8px}}\n@media (max-width:420px){#wbChip{display:none}}\n</style><meta name=\"theme-color\" content=\"#070b16\"><link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap\"></head><body>\n<div id=\"login\" class=\"login\" hidden><div class=\"card\"><div class=\"brandrow\"><svg class=\"logo\" viewBox=\"0 0 32 32\" aria-hidden=\"true\"><defs><linearGradient id=\"nvg1\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#c7d2fe\"/><stop offset=\"1\" stop-color=\"#22d3ee\"/></linearGradient></defs><circle cx=\"16\" cy=\"16\" r=\"10.5\" fill=\"none\" stroke=\"url(#nvg1)\" stroke-width=\"3\" stroke-dasharray=\"52 14\" stroke-linecap=\"round\"/><circle cx=\"16\" cy=\"16\" r=\"3.4\" fill=\"#e0e7ff\"/></svg><span class=\"brand\">Novion Trader AI8 (Beta)</span></div><p class=\"sub\">Enter your passcode</p><input class=\"in\" id=\"pass\" type=\"password\" autocomplete=\"current-password\" aria-label=\"Passcode\"><button class=\"go\" id=\"loginBtn\" type=\"button\">Sign in</button><p class=\"sub\" id=\"loginMsg\"></p></div></div>\n<div id=\"app\" hidden><div class=\"shell\"><aside class=\"nvside\" id=\"side\"><div class=\"sbrand\"><svg class=\"logo\" viewBox=\"0 0 32 32\" aria-hidden=\"true\"><defs><linearGradient id=\"nvgS\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#c7d2fe\"/><stop offset=\"1\" stop-color=\"#22d3ee\"/></linearGradient></defs><circle cx=\"16\" cy=\"16\" r=\"10.5\" fill=\"none\" stroke=\"url(#nvgS)\" stroke-width=\"3\" stroke-dasharray=\"52 14\" stroke-linecap=\"round\"/><circle cx=\"16\" cy=\"16\" r=\"3.4\" fill=\"#e0e7ff\"/></svg><span class=\"bt\"><b>Novion Trader AI8</b><em>(Beta)</em></span><button class=\"icon sclose\" id=\"sclose\" type=\"button\" aria-label=\"Close menu\"></button></div><div class=\"srun\" id=\"srun\"></div><nav id=\"sideNav\" aria-label=\"Sections\"></nav><div id=\"acts\"></div><div class=\"grow\"></div><div class=\"me\" id=\"me\"><span class=\"avatar\">N</span><span class=\"who\"><b>Novion Account</b><small id=\"meSub\">Paper</small></span></div></aside><div class=\"mainc\">\n<header class=\"top\"><button class=\"icon menu\" id=\"menuBtn\" type=\"button\" aria-label=\"Open menu\"></button><span class=\"ttl\" id=\"ttl\">Overview</span><span class=\"badge paper\" id=\"modeBadge\">PAPER</span><span class=\"chip\" id=\"mkt\"></span><span class=\"sp\"></span>\n<div class=\"swrap\"><span id=\"runLbl\">Bot on</span><button class=\"sw\" id=\"runSw\" type=\"button\" role=\"switch\" aria-label=\"Turn the bot on or off\"></button></div>\n<button class=\"btn\" id=\"learnNow\" type=\"button\">Learn now</button><button class=\"go\" id=\"runNow\" type=\"button\">Run now</button><button class=\"icon\" id=\"gear\" type=\"button\" aria-label=\"Settings\">⚙</button></header>\n<main class=\"wrap\">\n<section class=\"card setupc\" id=\"setup\" hidden></section>\n<section class=\"tiles\" id=\"tiles\"></section>\n<section class=\"card sr\" id=\"srCard\"><div class=\"msh\"><div><div class=\"srb\">Spike Radar⚡ <span class=\"ver\">volume spikes</span></div><div class=\"sub\" id=\"srMeta\"></div></div><div class=\"row\"><button class=\"go\" id=\"srScan\" type=\"button\">Scan spikes now</button></div></div><div id=\"srBox\"></div><div class=\"grid4\" id=\"srTrack\"></div></section>\n<section class=\"card ms\" id=\"msCard\"><div class=\"msh\"><div><div class=\"msb\">Moonshot Supernova📈 <span class=\"ver\">2.8</span></div><div class=\"sub\" id=\"msMeta\"></div></div><div class=\"row\"><span class=\"chip\" id=\"msRegime\"></span><button class=\"btn\" id=\"msCheck\" type=\"button\">Check prices</button><button class=\"go\" id=\"msScan\" type=\"button\">Scan now</button></div></div><div class=\"msprog\" id=\"msProg\" hidden><div class=\"bar\"><i id=\"msBar\"></i></div><span class=\"sub\" id=\"msStage\"></span></div><div class=\"mslive\" id=\"msLive\"></div><div id=\"msBox\"></div><div class=\"grid4\" id=\"msTrack\"></div></section>\n<section class=\"card c-chart\"><div class=\"ch\"><h2>Equity curve</h2><span class=\"sub\" id=\"eqTip\"></span></div><svg id=\"chart\" role=\"img\" aria-label=\"Account value over time\"></svg><div class=\"ch\"><span class=\"sub\" id=\"eqChg\"></span><button class=\"btn\" id=\"refresh\" type=\"button\">Refresh account</button></div></section>\n<section class=\"card c-pos\"><h2>Positions</h2><div id=\"posBox\"></div></section><section class=\"card c-dec\"><h2>Latest decision</h2><div id=\"decBox\"></div></section>\n<section class=\"card\"><div class=\"ch\"><h2>Profit &amp; loss</h2><span class=\"sub\" id=\"pnlNote\"></span></div><div class=\"tiles\" id=\"pnlTiles\"></div></section> <section class=\"card\"><div class=\"ch\"><h2>Trade history</h2><button class=\"btn sm\" id=\"exportCsv\" type=\"button\">Export CSV</button></div><div id=\"pnlBox\" style=\"margin-top:12px\"></div></section> <section class=\"card\"><h2>Orders</h2><div id=\"ordBox\"></div></section>\n<section class=\"card\"><div class=\"ch\"><h2>Runner history study</h2><span class=\"sub\" id=\"rsNote\"></span></div><div id=\"rsBox\"></div></section> <div class=\"grid2\"><section class=\"card\"><div class=\"ch\"><h2>What it has learned</h2><span class=\"sub\" id=\"aiEngine\"></span></div><div id=\"lesBox\"></div></section><section class=\"card\"><h2>Run history</h2><div id=\"runBox\"></div></section></div>\n<p class=\"sub foot\">Not financial advice. Automated trading can lose money, and stocks under $5 are especially risky. Moonshot rankings are a research screen, not a promise. Start small and watch it closely.</p>\n<section class=\"card\" id=\"pnlCal\"></section></main></div></div>\n<div id=\"scrim\"></div><div id=\"sscrim\"></div>\n<aside class=\"drawer\" id=\"drawer\" aria-label=\"Settings\"><div class=\"dhd\"><b>Settings</b><button class=\"icon\" id=\"closeSet\" type=\"button\" aria-label=\"Close settings\">✕</button></div><div id=\"setBody\"></div></aside>\n<div class=\"toast\" id=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n</div>\n<script>\n(function () {\nvar $ = function (id) { return document.getElementById(id); };\nfunction el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; }\nvar USD = new Intl.NumberFormat(\"en-US\", { style: \"currency\", currency: \"USD\" });\nfunction money(n) { return n === null || n === undefined || !isFinite(n) ? \"—\" : USD.format(n); }\nfunction pct(n, d) { return n === null || n === undefined || !isFinite(n) ? \"—\" : (n > 0 ? \"+\" : \"\") + Number(n).toFixed(d === undefined ? 1 : d) + \"%\"; }\nfunction when(ts) { var s = (Date.now() - ts) / 1000; if (s < 60) return \"just now\"; if (s < 3600) return Math.round(s / 60) + \"m ago\"; if (s < 86400) return Math.round(s / 3600) + \"h ago\"; var d = new Date(ts); return d.toLocaleDateString(undefined, { month: \"short\", day: \"numeric\" }) + \" \" + d.toLocaleTimeString(undefined, { hour: \"numeric\", minute: \"2-digit\" }); }\nfunction qtyTxt(q) { return String(Math.round(Number(q) * 10000) / 10000); }\nfunction toast(m, bad) { var t = $(\"toast\"); t.textContent = m; t.className = \"toast show\" + (bad ? \" bad\" : \"\"); clearTimeout(toast.h); toast.h = setTimeout(function () { t.className = \"toast\"; }, 4500); }\nfunction btn(t, c, fn) { var b = el(\"button\", c, t); b.type = \"button\"; b.addEventListener(\"click\", fn); return b; }\nfunction field(label, inp) { var w = el(\"label\", \"fld\"); w.appendChild(el(\"span\", \"\", label)); w.appendChild(inp); return w; }\nfunction input(type, ph, val) { var i = el(\"input\", \"in\"); i.type = type; if (ph) i.placeholder = ph; if (val !== undefined && val !== null) i.value = val; i.autocomplete = \"off\"; i.spellcheck = false; return i; }\nfunction api(path, body) {\n  var o = { headers: { \"x-tr\": \"1\" } };\n  if (body !== undefined) { o.method = \"POST\"; o.headers[\"content-type\"] = \"application/json\"; o.body = JSON.stringify(body); }\n  return fetch(path, o).then(function (r) {\n    return r.json().catch(function () { return {}; }).then(function (d) {\n      if (r.status === 401 && path !== \"/api/login\") { showLogin(); throw new Error(\"Please sign in.\"); }\n      if (!r.ok) throw new Error(d.error || (\"Error \" + r.status));\n      return d;\n    });\n  });\n}\nvar S = null, curCycle = null; window.__S = function () { return S; };\nfunction showLogin() { $(\"app\").hidden = true; $(\"login\").hidden = false; $(\"pass\").focus(); }\nfunction doLogin() {\n  var p = $(\"pass\").value; if (!p) return;\n  $(\"loginBtn\").disabled = true; $(\"loginMsg\").textContent = \"\";\n  api(\"/api/login\", { pass: p }).then(function () { $(\"login\").hidden = true; $(\"pass\").value = \"\"; load(); })\n    .catch(function (e) { $(\"loginMsg\").textContent = e.message; }).then(function () { $(\"loginBtn\").disabled = false; });\n}\n$(\"loginBtn\").addEventListener(\"click\", doLogin);\n$(\"pass\").addEventListener(\"keydown\", function (e) { if (e.key === \"Enter\") doLogin(); });\nfunction load() { return api(\"/api/state\").then(function (d) { S = d; $(\"login\").hidden = true; $(\"app\").hidden = false; render(); }).catch(function (e) { if (e.message !== \"Please sign in.\") toast(e.message, true); }); }\nfunction render() {\n  var c = S.cfg, live = c.mode === \"live\";\n  $(\"modeBadge\").textContent = live ? \"LIVE\" : \"PAPER\"; $(\"modeBadge\").className = \"badge \" + (live ? \"live\" : \"paper\");\n  $(\"mkt\").textContent = S.market_open ? \"Market open\" : \"Market closed\"; $(\"mkt\").className = \"chip\" + (S.market_open ? \" on\" : \"\");\n  $(\"runSw\").className = \"sw\" + (c.running ? \" on\" : \"\"); $(\"runSw\").setAttribute(\"aria-checked\", c.running ? \"true\" : \"false\");\n  $(\"runLbl\").textContent = c.running ? \"Bot on\" : \"Bot off\";\n  $(\"aiEngine\").textContent = \"AI: \" + S.ai_engine;\n  if (curCycle) { var still = S.cycles.filter(function (x) { return x.id === curCycle.id; })[0]; curCycle = still || null; }\n  renderSetup(); renderTiles(); renderSpikes(); renderMoon(); renderChart(); renderPositions();\n  renderDecision(curCycle || S.cycles.filter(function (x) { return x.kind === \"trade\"; })[0] || S.cycles[0]);\n  renderOrders(); try { renderPnl(); } catch (e) {} try { renderRs(); } catch (e) {} renderLessons(); renderRuns();\n}\nfunction keyForm(m) {\n  var f = el(\"div\", \"form\"), k = input(\"text\", \"App Key\"), s = input(\"password\", \"App Secret\"), msg = el(\"p\", \"sub\");\n  f.appendChild(field(\"App Key\", k)); f.appendChild(field(\"App Secret\", s));\n  var b = btn(\"Connect\", \"go\", function () {\n    if (!k.value.trim() || !s.value.trim()) { msg.textContent = \"Enter both the App Key and the App Secret.\"; return; }\n    b.disabled = true; msg.textContent = \"Connecting to Webull...\";\n    api(\"/api/creds\", { mode: m, app_key: k.value.trim(), app_secret: s.value.trim() })\n      .then(function (r) { s.value = \"\"; msg.textContent = r.message || \"Connected.\"; toast(r.message || \"Connected.\"); load(); })\n      .catch(function (e) { msg.textContent = e.message; }).then(function () { b.disabled = false; });\n  });\n  f.appendChild(b); f.appendChild(msg); return f;\n}\nfunction renderSetup() {\n  var box = $(\"setup\"), m = S.cfg.mode, conn = S.connected[m], tok = S.token[m];\n  var needVerify = conn && tok && tok.status && tok.status !== \"NORMAL\" && tok.status !== \"NOT_REQUIRED\";\n  box.hidden = conn && !needVerify; box.textContent = \"\";\n  if (box.hidden) return;\n  box.appendChild(el(\"h2\", \"\", m === \"paper\" ? \"Connect your Webull paper account\" : \"Connect your Webull live account\"));\n  if (!conn) {\n    var p = el(\"p\", \"sub\");\n    p.appendChild(document.createTextNode(\"In Webull on the web, open the Developer Management Center, apply for the \" + (m === \"paper\" ? \"Sandbox Trading API (approved within minutes)\" : \"Trading API (approved in 1–2 business days)\") + \", then generate an App Key and App Secret. \"));\n    var a = el(\"a\", \"\", \"Webull's steps\"); a.href = \"https://developer.webull.com/apis/docs/authentication/IndividualApplicationAPI/\"; a.target = \"_blank\"; a.rel = \"noopener\"; p.appendChild(a);\n    box.appendChild(p); box.appendChild(keyForm(m));\n  } else {\n    box.appendChild(el(\"p\", \"sub\", \"Webull wants you to approve this connection. In the Webull app, go to Menu → Messages → OpenAPI Notifications, tap Check Now, and enter the SMS code within 5 minutes.\"));\n    var row = el(\"div\", \"row\");\n    var b1 = btn(\"I've approved it\", \"go\", function () { b1.disabled = true; api(\"/api/token/check\", { mode: m }).then(function (r) { toast(r.status === \"NORMAL\" ? \"Connected.\" : \"Webull still shows: \" + r.status); load(); }).catch(function (e) { toast(e.message, true); }).then(function () { b1.disabled = false; }); });\n    row.appendChild(b1);\n    row.appendChild(btn(\"Send a new code\", \"btn\", function () { api(\"/api/token/start\", { mode: m }).then(function () { toast(\"Webull sent a new code.\"); load(); }).catch(function (e) { toast(e.message, true); }); }));\n    box.appendChild(row);\n  }\n}\nfunction renderTiles() {\n  var sn = S.snap || {}, box = $(\"tiles\"), ps = sn.positions || []; box.textContent = \"\";\n  var pnl = ps.reduce(function (a, p) { return a + (p.pnl || 0); }, 0);\n  var tiles = [[\"Account value\", money(sn.equity), sn.ts ? \"updated \" + when(sn.ts) : \"not loaded yet\"], [\"Buying power\", money(sn.buying_power), \"cash \" + money(sn.cash)], [\"Invested\", money(sn.invested), (S.cfg.no_limits ? \"no limit\" : \"limit \" + money(S.cfg.max_total_usd))], [\"Open P&L\", ps.length ? money(pnl) : \"—\", ps.length + \" position\" + (ps.length === 1 ? \"\" : \"s\"), ps.length ? (pnl >= 0 ? \"up\" : \"down\") : \"\"], [\"Trades today\", S.trades_today + (S.cfg.no_limits ? \" / no limit\" : \" / \" + S.cfg.max_trades_day), (S.cfg.no_limits ? \"any size\" : \"up to \" + money(S.cfg.max_trade_usd) + \" each\")]];\n  tiles.forEach(function (t, i) { var d = el(\"div\", i === 0 ? \"tile hero\" : \"tile\"); d.appendChild(el(\"small\", \"\", t[0])); d.appendChild(el(\"b\", t[3] || \"\", t[1])); d.appendChild(el(\"span\", \"\", t[2])); if (i === 0) d.appendChild(el(\"em\", \"pill \" + (ps.length ? (pnl >= 0 ? \"up\" : \"down\") : \"\"), ps.length ? (pnl >= 0 ? \"▲ \" : \"▼ \") + money(Math.abs(pnl)) + \" open\" : \"No open positions\")); box.appendChild(d); });\n  try { if (sn.equity) document.title = \"Novion Trader AI8 (Beta) · \" + money(sn.equity); } catch (e) {}\n}\nvar NS = \"http://www.w3.org/2000/svg\";\nfunction sv(t, a) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); return e; }\nfunction renderChart() {\n  var svg = $(\"chart\"), pts = S.equity || []; svg.textContent = \"\";\n  var W = svg.clientWidth || 700, H = 220; svg.setAttribute(\"viewBox\", \"0 0 \" + W + \" \" + H);\n  svg.onpointermove = null; svg.onpointerleave = null;\n  if (pts.length < 2) { var t = sv(\"text\", { x: W / 2, y: H / 2, \"text-anchor\": \"middle\", fill: \"#8b8b94\", \"font-size\": \"14\" }); t.textContent = \"The chart fills in as the bot runs.\"; svg.appendChild(t); $(\"eqChg\").textContent = \"\"; return; }\n  var vs = pts.map(function (p) { return p.v; }), mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs);\n  if (mx - mn < 0.01) { mx += 1; mn -= 1; }\n  var pad = (mx - mn) * 0.12, lo = mn - pad, hi = mx + pad, t0 = pts[0].t, t1 = pts[pts.length - 1].t;\n  function X(t) { return 8 + (W - 16) * (t - t0) / Math.max(1, t1 - t0); }\n  function Y(v) { return 12 + (H - 30) * (1 - (v - lo) / (hi - lo)); }\n  var d = pts.map(function (p, i) { return (i ? \"L\" : \"M\") + X(p.t).toFixed(1) + \" \" + Y(p.v).toFixed(1); }).join(\" \");\n  var last = vs[vs.length - 1], up = last >= vs[0], col = up ? \"#4ade80\" : \"#ff6b6b\";\n  var defs = sv(\"defs\", {}), g = sv(\"linearGradient\", { id: \"eg\", x1: 0, y1: 0, x2: 0, y2: 1 });\n  g.appendChild(sv(\"stop\", { offset: \"0\", \"stop-color\": col, \"stop-opacity\": \".28\" })); g.appendChild(sv(\"stop\", { offset: \"1\", \"stop-color\": col, \"stop-opacity\": \"0\" })); defs.appendChild(g); svg.appendChild(defs);\n  svg.appendChild(sv(\"path\", { d: d + \" L\" + X(t1).toFixed(1) + \" \" + (H - 18) + \" L\" + X(t0).toFixed(1) + \" \" + (H - 18) + \" Z\", fill: \"url(#eg)\" }));\n  svg.appendChild(sv(\"path\", { d: d, fill: \"none\", stroke: col, \"stroke-width\": \"2\", \"stroke-linejoin\": \"round\", \"stroke-linecap\": \"round\" }));\n  [mx, mn].forEach(function (v) { var tx = sv(\"text\", { x: W - 8, y: Y(v) - 5, \"text-anchor\": \"end\", fill: \"#62759a\", \"font-size\": \"11\" }); tx.textContent = money(v); svg.appendChild(tx); });\n  var dot = sv(\"circle\", { r: 4, fill: col, cx: X(t1), cy: Y(last) }); svg.appendChild(dot);\n  $(\"eqChg\").textContent = money(last) + \"  \" + pct((last / vs[0] - 1) * 100, 2) + \" since \" + when(t0); $(\"eqChg\").className = \"sub \" + (up ? \"up\" : \"down\");\n  svg.onpointermove = function (e) { var r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, best = pts[0]; pts.forEach(function (p) { if (Math.abs(X(p.t) - x) < Math.abs(X(best.t) - x)) best = p; }); dot.setAttribute(\"cx\", X(best.t)); dot.setAttribute(\"cy\", Y(best.v)); $(\"eqTip\").textContent = money(best.v) + \" · \" + new Date(best.t).toLocaleString(undefined, { month: \"short\", day: \"numeric\", hour: \"numeric\", minute: \"2-digit\" }); };\n  svg.onpointerleave = function () { dot.setAttribute(\"cx\", X(t1)); dot.setAttribute(\"cy\", Y(last)); $(\"eqTip\").textContent = \"\"; };\n}\nfunction planFor(p) {\n  var pn = (S.plans || {})[p.symbol];\n  if (pn && pn.pct) { var ff = function (x) { return money(p.cost * (1 + x / 100)); }, ho = null, os = S.orders || []; for (var qi = 0; qi < os.length; qi++) { var oo = os[qi]; if (oo.symbol === p.symbol && oo.side === \"BUY\" && oo.status !== \"REJECTED\" && (ho === null || oo.ts > ho)) ho = oo.ts; } var hm = ho ? (Date.now() - ho) / 60000 : null, qp = hm !== null && hm < 60 ? [\"Quick profit \" + ff(3) + \" (\" + Math.max(1, Math.ceil(60 - hm)) + \"m left)\"] : []; return { held: hm, text: \"\", parts: [\"Stop \" + ff(-pn.pct), \"Target \" + ff(pn.pct)].concat(qp, [\"Set by \" + (pn.src || \"AI\")]), lo: -pn.pct, hi: pn.pct, tp: pn.pct }; }\n  var c = S.cfg || {}, cost = p.cost, f = function (x) { return money(cost * (1 + x / 100)); }, bo = null, ords = S.orders || [];\n  for (var i = 0; i < ords.length; i++) { var o = ords[i]; if (o.symbol === p.symbol && o.side === \"BUY\" && o.status !== \"REJECTED\" && (!bo || o.ts > bo.ts)) bo = o; }\n  var held = bo ? (Date.now() - bo.ts) / 60000 : null, parts = [];\n  if (bo && bo.source === \"t3\") { parts.push(\"Stop \" + f(-(c.t3_stop || 8))); parts.push(\"Trail from \" + f(c.t3_min_gain || 20)); parts.push(\"Sell by \" + f(c.t3_max_gain || 30)); }\n  else { parts.push(\"Stop \" + f(-(c.sc_stop || 4))); var pm = Number(c.pop_min) || 5; if (c.pop_on !== false && held !== null && held < pm) parts.push(\"Quick pop \" + f(Number(c.pop_pct) || 5) + \" (\" + Math.max(0, pm - held).toFixed(1) + \"m left)\"); parts.push(\"Sell half \" + f(c.sc_target || 20)); parts.push(\"Sell all \" + f(c.sc_max || 30)); }\n  var t3 = !!(bo && bo.source === \"t3\"); return { held: held, text: parts.join(\" · \"), parts: parts, lo: -(t3 ? (c.t3_stop || 8) : (c.sc_stop || 4)), hi: t3 ? (c.t3_max_gain || 30) : (c.sc_max || 30), tp: t3 ? (c.t3_min_gain || 20) : (c.sc_target || 20) };\n}\nvar PM = (function () { try { return localStorage.getItem(\"pm\") === \"pct\" ? \"pct\" : \"usd\"; } catch (e) { return \"usd\"; } })();\nfunction pmv(usd, p, d) { return PM === \"pct\" ? pct(p, d === undefined ? 2 : d) : money(usd); }\nfunction pma(usd, p, d) { return PM === \"pct\" ? money(usd) : pct(p, d === undefined ? 2 : d); }\nwindow.__pm = { get: function () { return PM; }, set: function (m) { PM = m; try { localStorage.setItem(\"pm\", m); } catch (e) {} try { renderPositions(); } catch (e) {} try { renderPnl(); } catch (e) {} } };\nfunction renderPositions() {\n  var box = $(\"posBox\"), ps = (S.snap && S.snap.positions) || []; box.textContent = \"\";\n  if (!ps.length) { box.appendChild(el(\"p\", \"empty\", S.connected[S.cfg.mode] ? \"No positions yet.\" : \"Connect Webull to see positions.\")); return; }\n  var tot = 0, totc = 0; ps.forEach(function (p) { tot += (p.last - p.cost) * p.qty; totc += p.cost * p.qty; });\n  var sum = el(\"div\", \"possum\"); sum.appendChild(el(\"span\", \"sub\", ps.length + \" open · total\")); sum.appendChild(el(\"b\", tot >= 0 ? \"up\" : \"down\", pmv(tot, totc ? tot / totc * 100 : null, 1))); sum.appendChild(el(\"span\", \"sub\", pma(tot, totc ? tot / totc * 100 : null, 1))); box.appendChild(sum);\n  ps.forEach(function (p) {\n    var pl = planFor(p), pu = (p.last - p.cost) * p.qty, up = p.pnl_pct >= 0, card = el(\"div\", \"pcard\");\n    var top = el(\"div\", \"ptop\"), l = el(\"div\", \"pl\"); l.appendChild(el(\"b\", \"psym\", p.symbol)); l.appendChild(el(\"span\", \"sub\", qtyTxt(p.qty) + \" sh @ \" + money(p.cost) + \" → \" + money(p.last))); top.appendChild(l);\n    var r = el(\"div\", \"pr\"); r.appendChild(el(\"b\", up ? \"up\" : \"down\", pmv(pu, p.pnl_pct, 1))); r.appendChild(el(\"span\", \"sub\", pma(pu, p.pnl_pct, 1))); top.appendChild(r); card.appendChild(top);\n    var span = pl.hi - pl.lo, pos = Math.max(0, Math.min(100, (p.pnl_pct - pl.lo) / span * 100)), zero = (0 - pl.lo) / span * 100, tpp = (pl.tp - pl.lo) / span * 100;\n    var g = el(\"div\", \"gauge\"); var fill = el(\"i\", up ? \"gf up\" : \"gf down\"); fill.style.left = Math.min(zero, pos) + \"%\"; fill.style.width = Math.abs(pos - zero) + \"%\"; g.appendChild(fill);\n    var z = el(\"u\", \"gz\"); z.style.left = zero + \"%\"; g.appendChild(z); var t = el(\"u\", \"gt\"); t.style.left = tpp + \"%\"; g.appendChild(t); var m = el(\"s\", \"gm\"); m.style.left = pos + \"%\"; g.appendChild(m); card.appendChild(g);\n    var gl = el(\"div\", \"gl\"); gl.appendChild(el(\"span\", \"down\", \"Stop \" + pct(pl.lo, 0))); gl.appendChild(el(\"span\", \"up\", \"Target \" + pct(pl.hi, 0))); card.appendChild(gl);\n    var chips = el(\"div\", \"chips\"); chips.appendChild(el(\"span\", \"chip\", pl.held === null ? \"Held —\" : \"Held \" + Math.round(pl.held) + \"m\")); pl.parts.forEach(function (x) { chips.appendChild(el(\"span\", \"chip\", x)); }); card.appendChild(chips);\n    var CHS = window.__ch = window.__ch || {}, cst = CHS[p.symbol] || (CHS[p.symbol] = {}), pact = el(\"div\", \"pact\"), cbox = el(\"div\", \"tchart\");\n    function drawC(force) { if (cst.html) cbox.innerHTML = cst.html; if (force || !cst.html || Date.now() - cst.at > 60000) { cst.at = Date.now(); tradeChart(cbox, { symbol: p.symbol, entry: p.cost, exit: p.last, open: true, ts: Date.now(), holdMin: Math.max(5, pl.held || 5), done: function (bx) { cst.html = bx.innerHTML; } }); } }\n    var cb = btn(cst.open ? \"Hide chart\" : \"Chart\", \"btn sm\", function () { cst.open = !cst.open; cb.textContent = cst.open ? \"Hide chart\" : \"Chart\"; if (cst.open) drawC(true); else cbox.textContent = \"\"; }); pact.appendChild(cb); card.appendChild(pact); card.appendChild(cbox); if (cst.open) drawC(false);\n    box.appendChild(card);\n  });\n}\nfunction renderDecision(cy) {\n  var box = $(\"decBox\"); box.textContent = \"\";\n  if (!cy) { box.appendChild(el(\"p\", \"empty\", \"No runs yet. Tap Run now to watch the bot think.\")); return; }\n  var hd = el(\"div\", \"dh\");\n  hd.appendChild(el(\"span\", \"chip\" + (cy.status === \"error\" ? \" bad\" : \"\"), cy.kind === \"review\" ? \"Learning review\" : \"Trade check\"));\n  hd.appendChild(el(\"span\", \"sub\", when(cy.ts) + (cy.engine ? \" · \" + cy.engine : \"\") + (cy.mode === \"live\" ? \" · LIVE\" : \"\")));\n  box.appendChild(hd);\n  if (cy.status === \"running\") box.appendChild(el(\"p\", \"note\", \"This run is still going, or it stopped partway.\"));\n  if (cy.error) box.appendChild(el(\"p\", \"err\", cy.error));\n  if (cy.view) box.appendChild(el(\"p\", \"view\", cy.view));\n  var d = cy.data || {};\n  (d.notes || []).forEach(function (n) { box.appendChild(el(\"p\", \"note\", n)); });\n  var props = d.proposals || [];\n  if (cy.kind === \"trade\" && cy.status === \"ok\" && !props.length) box.appendChild(el(\"p\", \"empty\", \"No trades proposed. Sitting this one out.\"));\n  props.forEach(function (p) {\n    var rej = p.order_status === \"REJECTED\";\n    var it = el(\"div\", \"prop \" + (!p.ok || rej ? \"no\" : p.sent === false ? \"held\" : \"ok\"));\n    var top = el(\"div\", \"pt\");\n    top.appendChild(el(\"span\", \"side \" + (p.side === \"BUY\" ? \"buy\" : \"sell\"), p.side || \"?\"));\n    top.appendChild(el(\"b\", \"\", p.symbol || \"?\"));\n    if (p.source === \"rule\") top.appendChild(el(\"span\", \"chip\", \"Safety rule\")); else if (p.confidence) top.appendChild(el(\"span\", \"sub\", Math.round(p.confidence * 100) + \"% confident\"));\n    it.appendChild(top);\n    if (p.thesis) it.appendChild(el(\"p\", \"\", p.thesis));\n    if (p.exit_plan) it.appendChild(el(\"p\", \"sub\", \"Exit plan: \" + p.exit_plan));\n    var v = !p.ok ? \"Blocked by your rules: \" + p.why : p.sent === false ? \"Not sent: \" + (p.why || \"\") : rej ? \"Webull rejected it: \" + (p.order_error || \"\") : \"Order sent: \" + (p.side === \"BUY\" ? \"buy \" : \"sell \") + qtyTxt(p.qty) + \" shares, limit \" + money(p.limit);\n    it.appendChild(el(\"div\", \"verdict\", v)); box.appendChild(it);\n  });\n  if (cy.kind === \"review\" && d.stats) box.appendChild(el(\"p\", \"sub\", \"Looked at \" + d.stats.orders + \" orders. \" + d.stats.filled + \" filled, and \" + d.stats.good + \" of those have moved the right way since.\"));\n}\nfunction stCls(s) { s = String(s || \"\").toUpperCase(); if (s === \"FILLED\") return \"ok\"; if ([\"REJECTED\", \"FAILED\", \"CANCELLED\", \"CANCELED\", \"EXPIRED\"].indexOf(s) >= 0) return \"bad\"; return \"wait\"; }\nfunction tradeChart(box, o) {\n  box.textContent = \"\"; box.appendChild(el(\"p\", \"sub\", \"Loading chart…\"));\n  var endTs = o.open ? Date.now() : o.ts, startTs = endTs - Math.max(o.holdMin || 0, 1) * 60000;\n  api(\"/api/trade-chart?symbol=\" + encodeURIComponent(o.symbol) + \"&from=\" + Math.round(startTs) + \"&to=\" + Math.round(endTs)).then(function (d) {\n    box.textContent = \"\"; var bars = d.bars || [];\n    if (bars.length < 2) { box.appendChild(el(\"p\", \"sub\", \"No minute-by-minute prices were available for this trade.\")); return; }\n    var NS = \"http://www.w3.org/2000/svg\", W = 640, Hh = 240, L = 8, R = 62, T = 14, B = 24, pn = d.plan && d.plan.pct ? d.plan.pct : null;\n    function sv(n, a) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); return e; }\n    function tx(n, a, s) { var e = sv(n, a); e.textContent = s; return e; }\n    var t0 = Math.min(bars[0][0], startTs), t1 = Math.max(bars[bars.length - 1][0], endTs), lo = Infinity, hi = -Infinity;\n    bars.forEach(function (b) { lo = Math.min(lo, b[1]); hi = Math.max(hi, b[1]); });\n    var lv = [o.entry]; if (o.exit !== null && o.exit !== undefined) lv.push(o.exit); var tp = null, sl = null;\n    if (pn) { tp = o.entry * (1 + pn / 100); sl = o.entry * (1 - pn / 100); lv.push(tp, sl); }\n    lv.forEach(function (v) { lo = Math.min(lo, v); hi = Math.max(hi, v); });\n    var pad = (hi - lo) * 0.06 || hi * 0.01; lo -= pad; hi += pad;\n    function X(t) { return L + (t - t0) / (t1 - t0 || 1) * (W - L - R); }\n    function Y(v) { return T + (hi - v) / (hi - lo || 1) * (Hh - T - B); }\n    function p(v) { return \"$\" + (v < 1 ? v.toFixed(3) : v.toFixed(2)); }\n    var s = sv(\"svg\", { viewBox: \"0 0 \" + W + \" \" + Hh, role: \"img\", \"aria-label\": o.symbol + \" price with buy and sell points\" });\n    s.appendChild(sv(\"rect\", { x: X(startTs), y: T, width: Math.max(2, X(endTs) - X(startTs)), height: Hh - T - B, fill: \"rgba(56,189,248,0.10)\" }));\n    for (var gi = 0; gi <= 4; gi++) { var gv = lo + (hi - lo) * gi / 4; s.appendChild(sv(\"line\", { x1: L, x2: W - R, y1: Y(gv), y2: Y(gv), stroke: \"rgba(140,147,166,0.18)\", \"stroke-width\": 1 })); s.appendChild(tx(\"text\", { x: W - R + 6, y: Y(gv) + 4, fill: \"#94a6c6\", \"font-size\": 11 }, p(gv))); }\n    for (var xi = 0; xi <= 4; xi++) { var xt = t0 + (t1 - t0) * xi / 4; s.appendChild(tx(\"text\", { x: X(xt), y: Hh - 6, fill: \"#94a6c6\", \"font-size\": 11, \"text-anchor\": xi === 0 ? \"start\" : xi === 4 ? \"end\" : \"middle\" }, new Date(xt).toLocaleTimeString(undefined, { hour: \"numeric\", minute: \"2-digit\" }))); }\n    function hl(v, col, lab) { s.appendChild(sv(\"line\", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: col, \"stroke-width\": 1, \"stroke-dasharray\": \"5 4\" })); s.appendChild(tx(\"text\", { x: L + 4, y: Y(v) - 4, fill: col, \"font-size\": 11 }, lab + \" \" + p(v))); }\n    hl(o.entry, \"#38bdf8\", \"Entry\"); if (tp !== null) { hl(tp, \"#4ade80\", \"Target +\" + pn + \"%\"); hl(sl, \"#fb7185\", \"Stop -\" + pn + \"%\"); }\n    var pts = bars.map(function (b) { return X(b[0]).toFixed(1) + \",\" + Y(b[1]).toFixed(1); }).join(\" \");\n    s.appendChild(sv(\"polyline\", { points: pts, fill: \"none\", stroke: \"#e6f0ff\", \"stroke-width\": 1.6, \"stroke-linejoin\": \"round\" }));\n    var ex1 = X(startTs), ey1 = Y(o.entry);\n    s.appendChild(sv(\"polygon\", { points: (ex1 - 7) + \",\" + (ey1 + 12) + \" \" + (ex1 + 7) + \",\" + (ey1 + 12) + \" \" + ex1 + \",\" + (ey1 + 1), fill: \"#4ade80\", stroke: \"#070b16\", \"stroke-width\": 1 }));\n    s.appendChild(tx(\"text\", { x: Math.min(ex1 + 10, W - R - 70), y: ey1 + 24, fill: \"#4ade80\", \"font-size\": 12, \"font-weight\": 600 }, \"BUY \" + p(o.entry)));\n    if (o.exit !== null && o.exit !== undefined) {\n      var ex2 = X(endTs), ey2 = Y(o.exit);\n      s.appendChild(sv(\"polygon\", { points: (ex2 - 7) + \",\" + (ey2 - 12) + \" \" + (ex2 + 7) + \",\" + (ey2 - 12) + \" \" + ex2 + \",\" + (ey2 - 1), fill: o.open ? \"#fbbf24\" : \"#fb7185\", stroke: \"#070b16\", \"stroke-width\": 1 }));\n      s.appendChild(tx(\"text\", { x: Math.max(ex2 - 10, L + 70), y: ey2 - 18, fill: o.open ? \"#fbbf24\" : \"#fb7185\", \"font-size\": 12, \"font-weight\": 600, \"text-anchor\": \"end\" }, (o.open ? \"NOW \" : \"SELL \") + p(o.exit)));\n    }\n    box.appendChild(s);\n    var cap = o.symbol + \" · 1-minute prices · bought \" + new Date(startTs).toLocaleTimeString(undefined, { hour: \"numeric\", minute: \"2-digit\" }) + (o.open ? \", still open\" : \", sold \" + new Date(endTs).toLocaleTimeString(undefined, { hour: \"numeric\", minute: \"2-digit\" })) + (pn ? \" · stop and target \" + pn + \"% each (\" + (d.plan.src || \"AI\") + \")\" : \"\") + (o.est ? \" · entry and exit prices are estimates\" : \"\");\n    box.appendChild(el(\"div\", \"sub\", cap)); if (typeof o.done === \"function\") o.done(box);\n  }).catch(function (e) { box.textContent = \"\"; box.appendChild(el(\"p\", \"sub\", e.message || \"Chart unavailable.\")); });\n}\nfunction renderPnl() {\n  var P = S.pnl, tiles = $(\"pnlTiles\"), box = $(\"pnlBox\"); tiles.textContent = \"\"; box.textContent = \"\";\n  if (!P) { box.appendChild(el(\"p\", \"empty\", \"P&L is not available right now.\")); return; }\n  var ps = (S.snap && S.snap.positions) || [], sm = P.summary, open = P.open || [];\n  function lastOf(sym) { var p = ps.filter(function (x) { return x.symbol === sym; })[0]; return p && p.last ? p.last : null; }\n  var unreal = null;\n  open.forEach(function (l) { var lp = lastOf(l.symbol); if (lp !== null) unreal = (unreal || 0) + (lp - l.entry) * l.qty; });\n  var real = sm ? sm.realized : 0, total = real + (unreal || 0);\n  var cCost = 0, oCost = 0, bestP = null, worstP = null; (P.trades || []).forEach(function (t) { cCost += t.entry * t.qty; if (t.pct !== null && t.pct !== undefined) { bestP = bestP === null ? t.pct : Math.max(bestP, t.pct); worstP = worstP === null ? t.pct : Math.min(worstP, t.pct); } }); open.forEach(function (l) { if (lastOf(l.symbol) !== null) oCost += l.entry * l.qty; });\n  var realP = cCost ? real / cCost * 100 : null, unrP = oCost && unreal !== null ? unreal / oCost * 100 : null, totP = cCost + oCost ? total / (cCost + oCost) * 100 : null;\n  function cls(v) { return v > 0 ? \"up\" : v < 0 ? \"down\" : \"\"; }\n  function tile(a, b, c, k) { var t = el(\"div\", \"tile\"); t.appendChild(el(\"small\", \"\", a)); t.appendChild(el(\"b\", k || \"\", b)); t.appendChild(el(\"span\", \"\", c)); tiles.appendChild(t); }\n  tile(\"Realized P&L\", pmv(real, realP), (realP === null ? \"\" : pma(real, realP) + \" · \") + (sm ? sm.n + \" closed trade\" + (sm.n === 1 ? \"\" : \"s\") : \"No closed trades yet\"), cls(real));\n  tile(\"Open P&L\", unreal === null ? \"—\" : pmv(unreal, unrP), (unrP === null ? \"\" : pma(unreal, unrP) + \" · \") + open.length + \" open position\" + (open.length === 1 ? \"\" : \"s\"), unreal === null ? \"\" : cls(unreal));\n  tile(\"Total P&L\", pmv(total, totP), (totP === null ? \"\" : pma(total, totP) + \" · \") + \"Realized + open\", cls(total));\n  tile(\"Win rate\", sm ? Math.round(sm.winRate) + \"%\" : \"—\", sm ? sm.wins + \" won / \" + sm.losses + \" lost\" : \"No closed trades yet\");\n  tile(\"Best / worst\", sm ? (PM === \"pct\" && bestP !== null ? pct(bestP, 1) : money(sm.best)) : \"—\", sm ? \"Worst \" + (PM === \"pct\" && worstP !== null ? pct(worstP, 1) : money(sm.worst)) : \"\");\n  if (P.acct && P.acct.dayPl !== null && P.acct.dayPl !== undefined) var dEq = P.acct.equity ? P.acct.equity - P.acct.dayPl : 0, dP = dEq > 0 ? P.acct.dayPl / dEq * 100 : null; tile(\"Webull day P&L\", pmv(P.acct.dayPl, dP), (dP === null ? \"\" : pma(P.acct.dayPl, dP) + \" · \") + \"Your account today\", cls(P.acct.dayPl));\n  $(\"pnlNote\").textContent = P.anyEst ? \"~ = estimated from order price until Webull reports the fill\" : \"\";\n  if (P.stuck) $(\"pnlNote\").textContent += (P.anyEst ? \" · \" : \"\") + P.stuck + \" order\" + (P.stuck === 1 ? \"\" : \"s\") + \" still waiting on a fill report\";\n  var rows = [];\n  open.forEach(function (l) { var lp = lastOf(l.symbol); rows.push({ open: true, ts: l.ts, symbol: l.symbol, qty: l.qty, entry: l.entry, exit: lp, pnl: lp === null ? null : (lp - l.entry) * l.qty, pct: lp === null ? null : (lp / l.entry - 1) * 100, holdMin: (Date.now() - l.ts) / 60000, est: l.est, why: \"Still open. Marked at the latest account price.\" }); });\n  (P.trades || []).forEach(function (t) { rows.push({ open: false, ts: t.closedTs, symbol: t.symbol, qty: t.qty, entry: t.entry, exit: t.exit, pnl: t.pnl, pct: t.pct, holdMin: t.holdMin, est: t.est, why: t.why }); });\n  if (!rows.length) { box.appendChild(el(\"p\", \"empty\", \"No trades yet. Buys and sells will show up here as they happen.\")); return; }\n  function hold(m) { return m < 60 ? Math.round(m) + \"m\" : (m / 60).toFixed(1) + \"h\"; }\n  var HF = window.__hf || \"all\", fl = el(\"div\", \"hfl\");\n  [[\"all\", \"All\"], [\"win\", \"Wins\"], [\"loss\", \"Losses\"], [\"open\", \"Open\"]].forEach(function (f) { var bt = el(\"button\", \"hfb\" + (HF === f[0] ? \" on\" : \"\"), f[1]); bt.type = \"button\"; bt.addEventListener(\"click\", function () { window.__hf = f[0]; renderPnl(); }); fl.appendChild(bt); });\n  box.appendChild(fl);\n  var shown = rows.filter(function (o) { return HF === \"all\" || (HF === \"open\" && o.open) || (HF === \"win\" && !o.open && o.pnl > 0) || (HF === \"loss\" && !o.open && o.pnl <= 0); });\n  if (!shown.length) box.appendChild(el(\"p\", \"empty\", \"Nothing matches this filter.\"));\n  var tb = el(\"div\", \"tlist\");\n  shown.forEach(function (o) {\n    var tilde = o.est ? \"~\" : \"\", row = el(\"div\", \"trow\"); row.tabIndex = 0;\n    var top = el(\"div\", \"ttop\"), l = el(\"div\", \"tl\"), ln = el(\"div\", \"tln\"); ln.appendChild(el(\"b\", \"psym\", o.symbol)); if (o.open) ln.appendChild(el(\"span\", \"chip on\", \"Open\")); l.appendChild(ln);\n    l.appendChild(el(\"span\", \"sub\", (o.open ? \"Bought \" : \"\") + when(o.ts) + \" · held \" + hold(o.holdMin))); top.appendChild(l);\n    var r = el(\"div\", \"pr\"); r.appendChild(el(\"b\", cls(o.pnl), o.pnl === null ? \"—\" : pmv(o.pnl, o.pct, 1))); r.appendChild(el(\"span\", \"sub\", o.pnl === null ? \"\" : pma(o.pnl, o.pct, 1))); top.appendChild(r); row.appendChild(top);\n    row.appendChild(el(\"div\", \"sub\", qtyTxt(o.qty) + \" sh · \" + tilde + money(o.entry) + \" → \" + (o.exit === null ? \"—\" : tilde + money(o.exit))));\n    var ex = el(\"div\", \"twhy\", o.why || \"No reason recorded.\"); ex.hidden = true; row.appendChild(ex);\n    var cbox = el(\"div\", \"tchart\"); cbox.hidden = true; row.appendChild(cbox); var cdone = false;\n    cbox.addEventListener(\"click\", function (ev) { ev.stopPropagation(); });\n    function tog() { ex.hidden = !ex.hidden; cbox.hidden = ex.hidden; if (!ex.hidden && !cdone) { cdone = true; tradeChart(cbox, o); } }\n    row.addEventListener(\"click\", tog); row.addEventListener(\"keydown\", function (e) { if (e.key === \"Enter\" || e.key === \" \") { e.preventDefault(); tog(); } });\n    tb.appendChild(row);\n  });\n  var w = el(\"div\", \"tw\"); w.appendChild(tb); box.appendChild(w);\n  if (P.byExit && P.byExit.length) { var eh = el(\"h2\", \"\", \"By exit type\"); eh.style.marginTop = \"16px\"; box.appendChild(eh); var et = el(\"table\"), er = el(\"tr\"); [\"Exit\", \"Trades\", \"Win rate\", \"Avg %\", \"P&L\"].forEach(function (x) { er.appendChild(el(\"th\", \"\", x)); }); et.appendChild(er); P.byExit.forEach(function (g) { var r2 = el(\"tr\"); r2.appendChild(el(\"td\", \"sym\", g.label)); r2.appendChild(el(\"td\", \"\", g.n)); r2.appendChild(el(\"td\", \"\", Math.round(g.winRate) + \"%\")); r2.appendChild(el(\"td\", cls(g.avgPct), pct(g.avgPct, 2))); r2.appendChild(el(\"td\", cls(g.pnl), money(g.pnl))); et.appendChild(r2); }); var w2 = el(\"div\", \"tw\"); w2.appendChild(et); box.appendChild(w2); }\n}\nfunction renderRs() {\n  var R = S.rs, box = $(\"rsBox\"); box.textContent = \"\";\n  if (!R) { box.appendChild(el(\"p\", \"empty\", \"The study is not available right now.\")); return; }\n  var done = R.phase === \"done\", pctDone = R.total ? Math.round(R.i / R.total * 100) : 0;\n  $(\"rsNote\").textContent = done ? \"Complete\" : R.total ? pctDone + \"% scanned\" : \"Starting\";\n  var tl = el(\"div\", \"tiles rst\");\n  [[\"Big-gain days found\", String(R.events || 0), \"100%+ in one day\"], [\"Stocks checked\", String(R.i || 0), \"of \" + (R.total || \"?\")], [\"Progress\", done ? \"Done\" : pctDone + \"%\", done ? \"Feeding the trading brain\" : \"Scans after the close\"]].forEach(function (x) { var t = el(\"div\", \"tile\"); t.appendChild(el(\"small\", \"\", x[0])); t.appendChild(el(\"b\", \"\", x[1])); t.appendChild(el(\"span\", \"\", x[2])); tl.appendChild(t); });\n  box.appendChild(tl);\n  var pb = el(\"div\", \"rbar\"); var pi = el(\"i\"); pi.style.width = (done ? 100 : pctDone) + \"%\"; pb.appendChild(pi); box.appendChild(pb);\n  if (R.err) box.appendChild(el(\"p\", \"note\", R.err));\n  if ((R.lines || []).length) { var h1 = el(\"h2\", \"\", \"What the history says\"); h1.style.marginTop = \"16px\"; box.appendChild(h1); (R.lines || []).forEach(function (t) { box.appendChild(el(\"p\", \"insight\", t)); }); }\n  if (R.ta && R.ta.length) { var th = el(\"h2\", \"\", \"Chart patterns, measured on the same history\"); th.style.marginTop = \"16px\"; box.appendChild(th); R.ta.forEach(function (t) { box.appendChild(el(\"p\", \"insight\", t)); }); }\n}\nfunction renderOrders() {\n  var box = $(\"ordBox\"), os = S.orders || []; box.textContent = \"\";\n  if (!os.length) { box.appendChild(el(\"p\", \"empty\", \"No orders yet.\")); return; }\n  var t = el(\"table\"), h = el(\"tr\");\n  [\"When\", \"Symbol\", \"Side\", \"Shares\", \"Limit\", \"Status\", \"Filled at\", \"By\"].forEach(function (x) { h.appendChild(el(\"th\", \"\", x)); }); t.appendChild(h);\n  os.forEach(function (o) {\n    var r = el(\"tr\", \"click\"); r.tabIndex = 0;\n    r.appendChild(el(\"td\", \"\", when(o.ts))); r.appendChild(el(\"td\", \"sym\", o.symbol)); r.appendChild(el(\"td\", o.side === \"BUY\" ? \"up\" : \"down\", o.side));\n    r.appendChild(el(\"td\", \"\", qtyTxt(o.qty))); r.appendChild(el(\"td\", \"\", money(o.limit_price)));\n    var sc = el(\"td\"); sc.appendChild(el(\"span\", \"st \" + stCls(o.status), o.status)); r.appendChild(sc);\n    r.appendChild(el(\"td\", \"\", o.filled_price ? money(o.filled_price) : \"—\")); r.appendChild(el(\"td\", \"sub\", o.source === \"rule\" ? \"Rule\" : \"AI\"));\n    var ex = el(\"tr\", \"ex\"); ex.hidden = true; var td = el(\"td\", \"\", (o.reason || \"No reason recorded.\") + (o.error ? \"  Error: \" + o.error : \"\")); td.colSpan = 8; ex.appendChild(td);\n    function tog() { ex.hidden = !ex.hidden; }\n    r.addEventListener(\"click\", tog); r.addEventListener(\"keydown\", function (e) { if (e.key === \"Enter\" || e.key === \" \") { e.preventDefault(); tog(); } });\n    t.appendChild(r); t.appendChild(ex);\n  });\n  var w = el(\"div\", \"tw\"); w.appendChild(t); box.appendChild(w);\n}\nfunction renderLessons() {\n  var box = $(\"lesBox\"), rv = S.last_review; box.textContent = \"\";\n  if (rv && rv.view) { box.appendChild(el(\"p\", \"view\", rv.view)); box.appendChild(el(\"p\", \"sub\", \"Last review \" + when(rv.ts))); }\n  if (!S.lessons.length) { box.appendChild(el(\"p\", \"empty\", \"Nothing yet. After each trading day the bot reviews its trades and writes down what worked. Those lessons shape its next decisions.\")); return; }\n  var ol = el(\"ol\", \"les\"); S.lessons.forEach(function (l) { ol.appendChild(el(\"li\", \"\", l.text)); }); box.appendChild(ol);\n}\nfunction renderRuns() {\n  var box = $(\"runBox\"); box.textContent = \"\";\n  if (!S.cycles.length) { box.appendChild(el(\"p\", \"empty\", \"No runs yet.\")); return; }\n  S.cycles.forEach(function (c) {\n    var d = c.data || {}, ps = d.proposals || [], sent = ps.filter(function (p) { return p.ok && p.sent && p.order_status !== \"REJECTED\"; }).length;\n    var b = el(\"button\", \"run\" + (curCycle && curCycle.id === c.id ? \" on\" : \"\")); b.type = \"button\";\n    b.appendChild(el(\"span\", \"dotx \" + (c.status === \"error\" ? \"bad\" : c.kind === \"review\" ? \"rev\" : sent ? \"ok\" : \"\")));\n    var tx = el(\"span\", \"rt\");\n    tx.appendChild(el(\"b\", \"\", c.kind === \"review\" ? \"Learning review\" : c.status === \"error\" ? \"Run failed\" : c.status === \"running\" ? \"Running...\" : sent ? sent + \" order\" + (sent > 1 ? \"s\" : \"\") + \" sent\" : \"No trades\"));\n    tx.appendChild(el(\"small\", \"\", when(c.ts) + (c.mode === \"live\" ? \" · LIVE\" : \"\")));\n    b.appendChild(tx);\n    b.addEventListener(\"click\", function () { curCycle = c; renderDecision(c); renderRuns(); $(\"decBox\").scrollIntoView({ behavior: \"smooth\", block: \"nearest\" }); });\n    box.appendChild(b);\n  });\n}\n$(\"runSw\").addEventListener(\"click\", function () {\n  var on = !S.cfg.running;\n  api(\"/api/config\", { running: on }).then(function () { toast(on ? \"Bot on. It checks prices \" + (1 + S.cfg.ck_pre + S.cfg.ck_day + S.cfg.ck_post) + \" times each weekday and can trade at each regular-hours check.\" : \"Bot off. It won't trade on its own.\"); load(); }).catch(function (e) { toast(e.message, true); });\n});\nfunction runNow(kind, b, label) {\n  var old = b.textContent; b.disabled = true; b.textContent = label;\n  api(\"/api/run\", { kind: kind }).then(function (r) { curCycle = null; var c = r.cycle || {}; toast(c.status === \"error\" ? c.error : kind === \"review\" ? \"Review finished.\" : \"Run finished.\", c.status === \"error\"); return load(); })\n    .catch(function (e) { toast(e.message, true); }).then(function () { b.disabled = false; b.textContent = old; });\n}\n$(\"runNow\").addEventListener(\"click\", function () { runNow(\"trade\", this, \"Thinking...\"); });\n$(\"learnNow\").addEventListener(\"click\", function () { runNow(\"review\", this, \"Reviewing...\"); });\n$(\"refresh\").addEventListener(\"click\", function () { var b = this; b.disabled = true; api(\"/api/refresh\", {}).then(load).catch(function (e) { toast(e.message, true); }).then(function () { b.disabled = false; }); });\nfunction closeSettings() { $(\"drawer\").classList.remove(\"open\"); $(\"scrim\").classList.remove(\"show\"); }\n$(\"gear\").addEventListener(\"click\", function () { openSettings(); });\n$(\"scrim\").addEventListener(\"click\", closeSettings); $(\"closeSet\").addEventListener(\"click\", closeSettings);\ndocument.addEventListener(\"keydown\", function (e) { if (e.key === \"Escape\") closeSettings(); });\nfunction mask(a) { a = String(a || \"\"); return a.length > 4 ? \"••\" + a.slice(-4) : a; }\nfunction switchMode(m) {\n  if (m === S.cfg.mode) return;\n  var body = { mode: m };\n  if (m === \"live\") {\n    if (!S.connected.live) { toast(\"Connect your live Webull keys first, under Connections.\", true); return; }\n    var t = prompt(\"This switches the bot to REAL money. Type LIVE to confirm.\");\n    if (t !== \"LIVE\") { toast(\"Stayed on paper money.\"); return; }\n    body.confirm = \"LIVE\";\n  }\n  api(\"/api/config\", body).then(function () { toast(m === \"live\" ? \"Switched to real money.\" : \"Switched to paper money.\"); return load(); }).then(openSettings).catch(function (e) { toast(e.message, true); });\n}\nfunction openSettings() {\n  var c = S.cfg, box = $(\"setBody\"); box.textContent = \"\";\n  box.appendChild(el(\"h3\", \"\", \"Account\"));\n  var seg = el(\"div\", \"seg\"); [\"paper\", \"live\"].forEach(function (m) { seg.appendChild(btn(m === \"paper\" ? \"Paper money\" : \"Real money\", c.mode === m ? \"on\" : \"\", function () { switchMode(m); })); }); box.appendChild(seg);\n  box.appendChild(el(\"p\", \"sub\", c.mode === \"paper\" ? \"Trading in Webull's sandbox. Nothing here touches real money.\" : \"LIVE: orders use real money in your Webull account.\"));\n  box.appendChild(el(\"h3\", \"\", \"Brain\"));\n  var brainSel = el(\"select\", \"in\"); [[\"moonshot\", \"Moonshot 2.8 (stocks under $5)\"], [\"classic\", \"Classic (your watchlist)\"]].forEach(function (o) { var op = el(\"option\", \"\", o[1]); op.value = o[0]; if ((c.brain || \"moonshot\") === o[0]) op.selected = true; brainSel.appendChild(op); });\n  box.appendChild(field(\"Which strategy picks the trades\", brainSel));\n  var M = {};\n  [[\"ms_min_price\", \"Moonshot: lowest price ($)\"], [\"ms_max_price\", \"Moonshot: highest price ($)\"], [\"ms_min_dollar_vol\", \"Moonshot: minimum daily dollar volume ($)\"], [\"ms_min_score\", \"Moonshot: minimum score to trade (0 to 300)\"], [\"ms_top\", \"Moonshot: only trade the top N ranks\"]].forEach(function (f) { var i = input(\"number\", \"\", c[f[0]]); i.step = \"any\"; i.min = \"0\"; M[f[0]] = i; box.appendChild(field(f[1], i)); });\n  var em = input(\"email\", \"you@example.com\", c.sec_email || \"\"); box.appendChild(field(\"Contact email for SEC filing checks (the SEC requires one; optional)\", em));\n  box.appendChild(el(\"h3\", \"\", \"Novion Brain (AI minds)\"));\n  var B = S.brain || { engines: [] };\n  box.appendChild(el(\"p\", \"sub\", \"One brain, many minds. Every model gets the same memory (playbook, spike and Moonshot records, past scalps), so whichever one answers thinks as Novion. Models take turns, and any model that hits a limit rests while the next one steps in.\"));\n  var aim = el(\"select\", \"in\"); [[\"rotate\", \"Rotate through every mind (spreads usage)\"], [\"claude_first\", \"Claude first, free minds as backup\"], [\"free_only\", \"Cloudflare minds only (no Anthropic charges)\"], [\"claude_only\", \"Claude only\"]].forEach(function (o) { var op = el(\"option\", \"\", o[1]); op.value = o[0]; if ((c.ai_mode || \"rotate\") === o[0]) op.selected = true; aim.appendChild(op); });\n  box.appendChild(field(\"How the minds are used\", aim));\n  var AO = {}, et = el(\"table\", \"mst\"), eh = el(\"tr\");\n  [\"Use\", \"Mind\", \"Source\", \"Role\", \"Status\", \"Calls today\", \"Avg time\"].forEach(function (x) { eh.appendChild(el(\"th\", \"\", x)); }); et.appendChild(eh);\n  B.engines.forEach(function (g) {\n    var tr = el(\"tr\"), td0 = el(\"td\"), cb = el(\"input\"); cb.type = \"checkbox\"; cb.checked = g.on; AO[g.id] = cb; td0.appendChild(cb); tr.appendChild(td0);\n    tr.appendChild(el(\"td\", \"sym\", g.label)); tr.appendChild(el(\"td\", \"\", g.p === \"anthropic\" ? \"Anthropic key\" : \"Cloudflare\"));\n    tr.appendChild(el(\"td\", \"\", g.tier === \"deep\" ? \"trading, review\" : \"news, backup\"));\n    var stx = !g.ready ? (g.p === \"anthropic\" ? \"needs API key\" : \"not available\") : g.cool ? \"resting until \" + new Date(g.cool).toLocaleTimeString([], { hour: \"numeric\", minute: \"2-digit\" }) : \"ready\";\n    var sc = el(\"td\", g.cool ? \"down\" : g.ready ? \"up\" : \"\", stx); if (g.why) sc.title = g.why; tr.appendChild(sc);\n    tr.appendChild(el(\"td\", \"\", String(g.today))); tr.appendChild(el(\"td\", \"\", g.ms ? (g.ms / 1000).toFixed(1) + \"s\" : \"—\"));\n    et.appendChild(tr);\n  });\n  var etw = el(\"div\", \"tw\"); etw.appendChild(et); box.appendChild(etw);\n  var bm = el(\"code\", \"hk\"); bm.hidden = true; bm.style.whiteSpace = \"pre-wrap\";\n  box.appendChild(btn(\"Show the brain's memory\", \"btn\", function () { bm.hidden = false; bm.textContent = \"Loading...\"; api(\"/api/brain\", {}).then(function (r) { bm.textContent = r.text; }).catch(function (e) { bm.textContent = e.message; }); })); box.appendChild(bm);\n  box.appendChild(el(\"h3\", \"\", \"Scalping\"));\n  var SCB = {};\n  [[\"scalp\", \"Scalping on: quick same-day exits, checked every minute\"], [\"sc_flatten\", \"Sell everything before the close (3:45 PM ET)\"], [\"no_limits\", \"No limits: ignore the size, position and daily trade caps (high risk)\"], [\"all_in\", \"All-in: put your whole buying power into the best confirmed breakout (very high risk)\"], [\"bo_gate\", \"Only buy confirmed breakouts (volume burst through the recent high)\"]].forEach(function (f) { var cb = el(\"input\"); cb.type = \"checkbox\"; cb.checked = c[f[0]] !== false; SCB[f[0]] = cb; var l = el(\"label\", \"chk\"); l.appendChild(cb); l.appendChild(el(\"span\", \"\", f[1])); box.appendChild(l); });\n  var SCN = {};\n  [[\"sc_stop\", \"Scalp stop-loss (%)\"], [\"sc_target\", \"Scalp profit target (%)\"], [\"sc_trail_arm\", \"Start the trailing stop once up (%)\"], [\"sc_trail\", \"Trailing stop distance from the high (%)\"], [\"sc_hold_min\", \"Time stop: sell if no move after (minutes)\"]].forEach(function (f) { var i = input(\"number\", \"\", c[f[0]]); i.step = \"any\"; i.min = \"0\"; SCN[f[0]] = i; box.appendChild(field(f[1], i)); });\n  box.appendChild(el(\"p\", \"sub\", \"Scalping sells the same day it buys. Under the old pattern day trader rule, an account under $25,000 got 3 day trades per 5 days; that rule ended June 4, 2026, but brokers have until October 2027 to switch, so check Webull before going live.\"));\n  box.appendChild(el(\"h3\", \"\", \"Where the autopilot runs\"));\n  var rs = el(\"select\", \"in\"); [[\"cloud\", \"Cloudflare (always on)\"], [\"local\", \"My computer (local copy)\"]].forEach(function (o) { var op = el(\"option\", \"\", o[1]); op.value = o[0]; if ((c.runner || \"cloud\") === o[0]) op.selected = true; rs.appendChild(op); });\n  box.appendChild(field(\"Only this copy trades on its own, so the two never double up\", rs));\n  box.appendChild(el(\"p\", \"sub\", \"This dashboard is being served by the \" + (B.here === \"cloud\" ? \"Cloudflare\" : \"local (\" + B.here + \")\") + \" copy. Both copies share one database, so they share one brain.\"));\n  box.appendChild(el(\"h3\", \"\", \"Spike Radar (volume spikes)\"));\n  var SRC = {};\n  [[\"sr_on\", \"Spike Radar on (checks every minute, 4 AM to 8 PM ET)\"], [\"sr_autotrade\", \"Let new spike picks trigger a trade run right away\"], [\"sr_any_price\", \"Allow spike picks above your Moonshot price range\"]].forEach(function (f) { var cb = el(\"input\"); cb.type = \"checkbox\"; cb.checked = f[0] === \"sr_any_price\" ? !!c[f[0]] : c[f[0]] !== false; SRC[f[0]] = cb; var l = el(\"label\", \"chk\"); l.appendChild(cb); l.appendChild(el(\"span\", \"\", f[1])); box.appendChild(l); });\n  var SRN = {};\n  [[\"sr_min_spike\", \"Minimum spike strength for a pick (20 to 100)\"], [\"sr_max_day_chg\", \"Skip spikes already up more than this % today\"]].forEach(function (f) { var i = input(\"number\", \"\", c[f[0]]); i.step = \"any\"; i.min = \"0\"; SRN[f[0]] = i; box.appendChild(field(f[1], i)); });\n  var au = input(\"url\", \"https://discord.com/api/webhooks/... or https://ntfy.sh/your-topic\", c.sr_alert_url || \"\"); box.appendChild(field(\"Phone or chat alerts for new picks (Discord, Slack, or ntfy link; optional)\", au));\n  box.appendChild(el(\"h3\", \"\", \"Connections\"));\n  var R = S.sr || {};\n  var tvd = el(\"details\", \"conn\"), tvs = el(\"summary\"); tvs.appendChild(el(\"b\", \"\", \"TradingView alerts\")); tvs.appendChild(el(\"span\", \"chip\" + (R.tv && R.tv.length ? \" on\" : \"\"), R.tv && R.tv.length ? R.tv.length + \" recent\" : \"Webhook ready\")); tvd.appendChild(tvs);\n  tvd.appendChild(el(\"p\", \"sub\", \"In TradingView, create an alert (for example a volume spike or Pine Script signal), turn on Webhook URL and paste this link. Tickers it sends get checked by Spike Radar every minute for 2 hours and get +5 spike points. Needs a paid TradingView plan with 2-factor sign-in on.\"));\n  var hk = location.origin + (R.hook_path || \"\"); tvd.appendChild(el(\"code\", \"hk\", hk));\n  tvd.appendChild(btn(\"Copy webhook link\", \"btn\", function () { (navigator.clipboard ? navigator.clipboard.writeText(hk) : Promise.reject()).then(function () { toast(\"Copied.\"); }).catch(function () { toast(\"Couldn't copy. Select the link and copy it.\", true); }); }));\n  tvd.appendChild(el(\"p\", \"sub\", \"Alert message to paste:\")); tvd.appendChild(el(\"code\", \"hk\", '{\"ticker\":\"{{ticker}}\",\"close\":\"{{close}}\",\"volume\":\"{{volume}}\",\"note\":\"{{interval}} volume alert\"}'));\n  box.appendChild(tvd);\n  var apd = el(\"details\", \"conn\"), aps = el(\"summary\"); aps.appendChild(el(\"b\", \"\", \"Alpaca market data\")); aps.appendChild(el(\"span\", \"chip\" + (R.alpaca ? \" on\" : \"\"), R.alpaca ? \"Connected\" : \"Optional\")); apd.appendChild(aps);\n  apd.appendChild(el(\"p\", \"sub\", \"Free Alpaca keys let Spike Radar sweep up to 180 of the most active stocks at once and read 1-minute volume for 30 stocks a minute, instead of 12 from Yahoo. Make a free account at alpaca.markets, then copy the API key ID and secret.\"));\n  var apk = input(\"text\", \"API key ID\"), aps2 = input(\"password\", \"API secret\"), apm = el(\"p\", \"sub\"); apd.appendChild(apk); apd.appendChild(aps2);\n  var apr = el(\"div\", \"row\"); apr.appendChild(btn(\"Connect Alpaca\", \"go\", function () { apm.textContent = \"Checking...\"; api(\"/api/alpaca\", { key: apk.value.trim(), secret: aps2.value.trim() }).then(function (r) { aps2.value = \"\"; apm.textContent = r.message; load(); }).catch(function (e) { apm.textContent = e.message; }); }));\n  if (R.alpaca) apr.appendChild(btn(\"Remove\", \"btn\", function () { api(\"/api/alpaca\", {}).then(function (r) { apm.textContent = r.message; load(); }).catch(function (e) { apm.textContent = e.message; }); }));\n  apd.appendChild(apr); apd.appendChild(apm); box.appendChild(apd);\n  box.appendChild(el(\"h3\", \"\", \"Classic watchlist\"));\n  var wl = el(\"textarea\", \"in\"); wl.rows = 3; wl.value = c.watchlist.join(\", \"); box.appendChild(field(\"Symbols the Classic brain may buy\", wl));\n  box.appendChild(el(\"h3\", \"\", \"Limits\"));\n  var F = {};\n  [[\"max_trade_usd\", \"Max per trade ($)\"], [\"max_total_usd\", \"Max invested in total ($)\"], [\"max_positions\", \"Max positions\"], [\"max_trades_day\", \"Max AI trades per day\"], [\"min_confidence\", \"Minimum AI confidence (0 to 1)\"], [\"stop_loss_pct\", \"Stop-loss (%)\"], [\"take_profit_pct\", \"Take-profit (%)\"]].forEach(function (f) { var i = input(\"number\", \"\", c[f[0]]); i.step = \"any\"; i.min = \"0\"; F[f[0]] = i; box.appendChild(field(f[1], i)); });\n  box.appendChild(el(\"h3\", \"\", \"Price checks\"));\n  var CK = {};\n  [[\"ck_pre\", \"Pre-market checks after the 4:00 AM open check (3 to 5)\"], [\"ck_day\", \"Regular-hours checks; each one can lead to trades (10 to 15)\"], [\"ck_post\", \"After-hours checks (3 to 5)\"]].forEach(function (f) { var i = input(\"number\", \"\", c[f[0]]); i.step = \"1\"; i.min = \"3\"; CK[f[0]] = i; box.appendChild(field(f[1], i)); });\n  var iv = { value: String(c.interval_min || 30) };\n  var fr = el(\"input\"); fr.type = \"checkbox\"; fr.checked = !!c.fractional; var fl = el(\"label\", \"chk\"); fl.appendChild(fr); fl.appendChild(el(\"span\", \"\", \"Allow fractional shares (experimental)\")); box.appendChild(fl);\n  var msg = el(\"p\", \"sub\");\n  var save = btn(\"Save settings\", \"go\", function () {\n    var body = { watchlist: wl.value, interval_min: Number(iv.value), fractional: fr.checked, brain: brainSel.value, sec_email: em.value.trim() };\n    Object.keys(M).forEach(function (k) { body[k] = M[k].value; });\n    Object.keys(CK).forEach(function (k) { body[k] = CK[k].value; });\n    Object.keys(SRC).forEach(function (k) { body[k] = SRC[k].checked; }); Object.keys(SRN).forEach(function (k) { body[k] = SRN[k].value; }); body.sr_alert_url = au.value.trim();\n    body.ai_mode = aim.value; body.ai_off = Object.keys(AO).filter(function (k) { return !AO[k].checked; }); Object.keys(SCB).forEach(function (k) { body[k] = SCB[k].checked; }); Object.keys(SCN).forEach(function (k) { body[k] = SCN[k].value; }); body.runner = rs.value;\n    Object.keys(F).forEach(function (k) { body[k] = F[k].value; });\n    save.disabled = true;\n    api(\"/api/config\", body).then(function () { msg.textContent = \"Saved.\"; toast(\"Settings saved.\"); load(); }).catch(function (e) { msg.textContent = e.message; }).then(function () { save.disabled = false; });\n  });\n  box.appendChild(save); box.appendChild(msg);\n  box.appendChild(el(\"h3\", \"\", \"Connections\"));\n  [\"paper\", \"live\"].forEach(function (m) {\n    var d = el(\"details\", \"conn\"), s = el(\"summary\");\n    s.appendChild(el(\"span\", \"\", \"Webull \" + (m === \"paper\" ? \"paper (sandbox)\" : \"live\") + \" keys\"));\n    s.appendChild(el(\"span\", \"chip\" + (S.connected[m] ? \" on\" : \"\"), S.connected[m] ? \"Connected\" + (S.accounts[m] ? \" \" + mask(S.accounts[m]) : \"\") : \"Not connected\"));\n    d.appendChild(s);\n    if (m === \"live\") d.appendChild(el(\"p\", \"sub\", \"Live keys sit unused until you switch to Real money.\"));\n    d.appendChild(keyForm(m)); box.appendChild(d);\n  });\n  var ad = el(\"details\", \"conn\"), as = el(\"summary\"); as.appendChild(el(\"span\", \"\", \"AI engine\")); as.appendChild(el(\"span\", \"chip on\", S.ai_engine)); ad.appendChild(as);\n  ad.appendChild(el(\"p\", \"sub\", \"Without a key, the bot uses GPT-OSS 120B on Cloudflare Workers AI. Add an Anthropic API key to use Claude Sonnet 5.5 instead.\"));\n  var ak = input(\"password\", \"sk-ant-...\"), am = el(\"p\", \"sub\"), row = el(\"div\", \"row\");\n  ad.appendChild(field(\"Anthropic API key\", ak));\n  row.appendChild(btn(\"Save key\", \"go\", function () { if (!ak.value.trim()) return; api(\"/api/aikey\", { key: ak.value.trim() }).then(function (r) { ak.value = \"\"; am.textContent = r.agent ? (String(r.agent).indexOf(\"error:\") === 0 ? \"Key saved, but your agent could not be reached: \" + String(r.agent).slice(7) : \"Saved. Your agent \" + r.agent + \" is connected, with Claude as backup.\") : \"Saved. The bot will use Claude.\"; load(); }).catch(function (e) { am.textContent = e.message; }); }));\n  if (S.has_ai_key) row.appendChild(btn(\"Remove key\", \"btn\", function () { api(\"/api/aikey\", { key: \"\" }).then(function () { am.textContent = \"Removed.\"; load(); }).catch(function (e) { am.textContent = e.message; }); }));\n  ad.appendChild(row); ad.appendChild(am); box.appendChild(ad);\n  var gd = el(\"details\", \"conn\"), gs = el(\"summary\");\n  gs.appendChild(el(\"span\", \"\", \"Your Claude Console agent\"));\n  gs.appendChild(el(\"span\", \"chip\" + (c.agent_id && S.has_ai_key ? \" on\" : \"\"), c.agent_id ? (c.agent_name || \"Saved\") + (S.has_ai_key ? \"\" : \" · needs API key\") : \"Not connected\"));\n  gd.appendChild(gs);\n  gd.appendChild(el(\"p\", \"sub\", \"Your agent from the Claude Console can take over the bot's AI work. Each job opens a session in your Console account, so you can read every run there. If the agent fails or takes too long, the backup AI answers instead. The API key under AI engine must come from the same Console workspace as the agent.\"));\n  var gi = input(\"text\", \"agent_...\", c.agent_id || \"\"); gd.appendChild(field(\"Agent ID\", gi));\n  var U = {}, use = c.agent_use || {};\n  [[\"analysis\", \"Moonshot news and catalyst analysis\"], [\"trade\", \"Trade decisions\"], [\"review\", \"Daily learning review\"]].forEach(function (u) { var cb = el(\"input\"); cb.type = \"checkbox\"; cb.checked = use[u[0]] !== false; U[u[0]] = cb; var l = el(\"label\", \"chk\"); l.appendChild(cb); l.appendChild(el(\"span\", \"\", u[1])); gd.appendChild(l); });\n  if (S.agent_last) gd.appendChild(el(\"p\", \"sub\", \"Last agent run: \" + S.agent_last.task + \", \" + when(S.agent_last.ts) + (S.agent_last.err ? \" (error: \" + S.agent_last.err + \")\" : \"\") + \". Session \" + S.agent_last.session));\n  var gm = el(\"p\", \"sub\"), grow = el(\"div\", \"row\");\n  grow.appendChild(btn(\"Save agent\", \"go\", function () { gm.textContent = \"Saving...\"; api(\"/api/agent\", { agent_id: gi.value.trim(), use: { analysis: U.analysis.checked, trade: U.trade.checked, review: U.review.checked } }).then(function (r) { gm.textContent = r.message; load(); }).catch(function (e) { gm.textContent = e.message; }); }));\n  grow.appendChild(btn(\"Test agent\", \"btn\", function () { gm.textContent = \"Starting a session with your agent. This can take a minute...\"; api(\"/api/agent/test\", {}).then(function (r) { gm.textContent = \"Your agent said: \" + r.text; }).catch(function (e) { gm.textContent = e.message; }); }));\n  gd.appendChild(grow); gd.appendChild(gm); box.appendChild(gd);\n  box.appendChild(btn(\"Sign out\", \"btn wide\", function () { api(\"/api/logout\", {}).then(function () { closeSettings(); showLogin(); }); }));\n  $(\"drawer\").classList.add(\"open\"); $(\"scrim\").classList.add(\"show\");\n}\n\nvar MS_STAGE = { universe: \"Finding stocks under $5\", bars: \"Reading price charts\", macro: \"Market regime and short data\", news: \"Reading the news\", shortint: \"Checking short interest\", secmap: \"Loading the SEC ticker list\", sec: \"Reading SEC filings\", ai: \"AI catalyst analysis\", score: \"Scoring and ranking\" };\nvar msBusy = false, msAll = false;\nfunction px(n) { return n === null || n === undefined || !isFinite(n) ? \"—\" : n < 1 ? \"$\" + Number(n).toFixed(3) : USD.format(n); }\nfunction stageName(s) { return MS_STAGE[String(s || \"\").split(\":\")[0]] || s; }\nfunction renderMoonProg() {\n  var sc = S.ms && S.ms.scan, running = !!(sc && sc.status === \"running\");\n  $(\"msProg\").hidden = !running;\n  if (running) { $(\"msBar\").style.width = Math.round(100 * sc.idx / sc.stages.length) + \"%\"; $(\"msStage\").textContent = \"Step \" + Math.min(sc.idx + 1, sc.stages.length) + \" of \" + sc.stages.length + \": \" + stageName(sc.stages[sc.idx]); }\n  $(\"msScan\").disabled = msBusy; $(\"msScan\").textContent = msBusy ? \"Scanning...\" : running ? \"Continue scan\" : \"Scan now\";\n}\nvar PART_LABEL = { human: { momentum: [\"Momentum\", 25], low_short: [\"Low short\", 20], chart: [\"Chart analysis\", 15], media: [\"Media news\", 15], govt: [\"Govt alignment\", 10], business: [\"Business foundations\", 15] }, ai: { math: [\"Volume math\", 30], graphical: [\"Graphical\", 25], language: [\"Language\", 15], flow: [\"Flow (volume proxy)\", 10], earnings: [\"Earnings and analysts\", 8], vcp: [\"Volatility contraction\", 7], regime: [\"Market regime\", 5] }, moon: { supernova: [\"Supernova signal\", 50], catalyst: [\"Catalyst\", 25], ml: [\"Machine learning\", 25] } };\nvar PAT_LABEL = { breakout: \"Breakout\", vcp: \"Volatility squeeze\", trend: \"Uptrend\", panic: \"Buying panic\", shortSpike: \"Short spike\", frd: \"First red day\" };\nfunction pbar(label, v, max) { var w = el(\"div\", \"pbar\"); w.appendChild(el(\"span\", \"\", label)); var b = el(\"div\", \"pb\"), i = el(\"i\"); i.style.width = Math.round(100 * Math.max(0, Math.min(1, v / max))) + \"%\"; b.appendChild(i); w.appendChild(b); w.appendChild(el(\"b\", \"\", Math.round(v) + \"/\" + max)); return w; }\nfunction msDetail(r) {\n  var d = el(\"div\", \"msd\"), c1 = el(\"div\"), c2 = el(\"div\");\n  [[\"Human\", \"human\", r.human], [\"AI\", \"ai\", r.ai], [\"Moonshot\", \"moon\", r.moonshot]].forEach(function (g) { c1.appendChild(el(\"h4\", \"\", g[0] + \" score \" + g[2] + \"/100\")); var P = (r.parts || {})[g[1]] || {}; Object.keys(PART_LABEL[g[1]]).forEach(function (k) { var L = PART_LABEL[g[1]][k]; c1.appendChild(pbar(L[0], P[k] || 0, L[1])); }); });\n  d.appendChild(c1);\n  c2.appendChild(el(\"h4\", \"\", \"Patterns\"));\n  var chips = el(\"div\", \"row\"); Object.keys(PAT_LABEL).forEach(function (k) { var v = (r.pat || {})[k] || 0; if (v >= 0.3) chips.appendChild(el(\"span\", \"chip\" + (k === \"frd\" ? \" bad\" : \" on\"), PAT_LABEL[k] + \" \" + Math.round(v * 100) + \"%\")); });\n  if (!chips.firstChild) chips.appendChild(el(\"span\", \"sub\", \"No strong pattern right now.\")); c2.appendChild(chips);\n  if (r.fc) { var mm = r.fc.models || {}, ww = r.fc.weights || {}; c2.appendChild(el(\"h4\", \"\", \"NovaShot 5-day forecast\")); c2.appendChild(el(\"p\", \"sub\", \"Holt trend \" + pct(mm.holt * 100) + \", AR(3) \" + pct(mm.ar * 100) + \", drift \" + pct(mm.drift * 100) + \". Blended \" + pct(r.fc.ret * 100) + \" using weights \" + Math.round((ww.holt || 0) * 100) + \"/\" + Math.round((ww.ar || 0) * 100) + \"/\" + Math.round((ww.drift || 0) * 100) + \". 80% range \" + px(r.lo) + \" to \" + px(r.hi) + \".\")); }\n  var f = r.f || {};\n  c2.appendChild(el(\"h4\", \"\", \"Numbers\"));\n  c2.appendChild(el(\"p\", \"sub\", \"5-day \" + pct(f.ret5) + \" · 20-day \" + pct(f.ret20) + \" · RSI \" + (f.rsi ? Math.round(f.rsi) : \"—\") + \" · volume \" + (f.relvol ? Number(f.relvol).toFixed(1) + \"x normal\" : \"—\") + \" · average daily dollar volume \" + (f.dollarVol ? USD.format(Math.round(f.dollarVol)).replace(/\\.00$/, \"\") : \"—\") + \" · ML breakout odds \" + Math.round((r.prob || 0) * 100) + \"%\"));\n  c2.appendChild(el(\"p\", \"sub\", \"Short volume \" + (r.short != null ? Math.round(r.short * 100) + \"% of trades\" : \"—\") + (r.si && r.si.dtc != null ? \" · days to cover \" + r.si.dtc : \"\") + (r.si && r.si.date ? \" (short interest as of \" + r.si.date + \")\" : \"\")));\n  if (r.sec) c2.appendChild(el(\"p\", \"sub\", \"SEC: \" + (r.sec.dilution ? \"share offering filed (\" + r.sec.dilution + \"). \" : \"\") + (r.sec.late ? \"Late-filing notice in the past year. \" : \"\") + (r.sec.stale ? \"No recent quarterly or annual report. \" : \"\") + (r.sec.recent && r.sec.recent.length ? \"Recent: \" + r.sec.recent.slice(0, 5).join(\", \") : \"No recent filings.\")));\n  else c2.appendChild(el(\"p\", \"sub\", \"SEC checks are off. Add a contact email in Settings to turn them on.\"));\n  if (r.risk) c2.appendChild(el(\"p\", \"note\", \"Risk: \" + r.risk));\n  if (r.news && r.news.length) { c2.appendChild(el(\"h4\", \"\", \"News\")); var ul = el(\"ul\", \"news\"); r.news.forEach(function (n) { var li = el(\"li\"); if (n.u) { var a = el(\"a\", \"\", n.t); a.href = n.u; a.target = \"_blank\"; a.rel = \"noopener noreferrer\"; li.appendChild(a); } else li.appendChild(document.createTextNode(n.t)); li.appendChild(el(\"span\", \"sub\", \" · \" + n.p + \" · \" + when(n.d))); ul.appendChild(li); }); c2.appendChild(ul); }\n  d.appendChild(c2); return d;\n}\nfunction renderTrack() {\n  var m = S.ms || {}, box = $(\"msTrack\"); box.textContent = \"\";\n  var t = (m.track && m.track.top10) || {}, pend = (m.track && m.track.pending) || {}, e = m.errs || { holt: 0.08, ar: 0.08, drift: 0.08 }, w = {}, ws = 0;\n  [\"holt\", \"ar\", \"drift\"].forEach(function (k) { w[k] = 1 / ((e[k] || 0.08) + 0.01); ws += w[k]; });\n  [[\"Top-10 hit rate\", t.n ? Math.round(t.hit * 100) + \"%\" : \"—\", t.n ? \"hit +10% within 5 days, out of \" + t.n + \" picks\" : pend.n ? \"first results about a week after \" + new Date(pend.first).toLocaleDateString(undefined, { month: \"short\", day: \"numeric\" }) : \"starts after the first scan\"],\n   [\"Top-10 5-day return\", t.n ? pct(t.r5 * 100) : \"—\", t.n ? \"average move 5 trading days after the pick\" : \"measuring\"],\n   [\"Top-10 with sell rule\", t.rn ? pct(t.rr * 100) : \"—\", t.rn ? \"average result selling at the Top 3 target or stop, out of \" + t.rn + \" picks\" : \"starts with the next graded picks\"],\n   [\"Learning model\", m.model ? m.model.n + \" samples\" : \"Starting rules\", m.model && m.model.acc != null ? Math.round(m.model.acc * 100) + \"% right on its own history\" : \"retrains each evening on graded picks\"],\n   [\"NovaShot weights\", Math.round(100 * w.holt / ws) + \"/\" + Math.round(100 * w.ar / ws) + \"/\" + Math.round(100 * w.drift / ws), \"Holt / AR / drift, set by past accuracy\"]\n  ].forEach(function (x) { var d = el(\"div\", \"tile\"); d.appendChild(el(\"small\", \"\", x[0])); d.appendChild(el(\"b\", \"\", x[1])); d.appendChild(el(\"span\", \"\", x[2])); box.appendChild(d); });\n}\nfunction renderMoon() {\n  var m = S.ms || {}, rk = m.rank, box = $(\"msBox\"), mac = m.macro, rg = $(\"msRegime\"); box.textContent = \"\";\n  rg.textContent = mac ? mac.regime : \"Regime unknown\"; rg.className = \"chip\" + (mac && mac.regime === \"Risk-On\" ? \" on\" : mac && mac.regime === \"Risk-Off\" ? \" bad\" : \"\"); rg.title = mac ? mac.why : \"\";\n  var brainOn = (S.cfg.brain || \"moonshot\") === \"moonshot\";\n  $(\"msMeta\").textContent = rk ? \"Ranked \" + rk.rows.length + \" stocks · scanned \" + when(rk.ts) + (rk.engine ? \" · \" + rk.engine : \"\") + (brainOn ? \" · driving the bot\" : \" · not trading (Classic brain is on)\") : \"No scan yet. Tap Scan now, or it runs on its own at 7:30 AM Eastern on weekdays.\";\n  renderMoonProg(); renderLive();\n  if (m.scan && m.scan.status === \"error\") box.appendChild(el(\"p\", \"err\", \"Last scan stopped: \" + m.scan.error));\n  if (rk && rk.rows && rk.rows.length) {\n    var t = el(\"table\", \"mst\"), h = el(\"tr\");\n    [\"Rank\", \"Ticker\", \"Price\", \"Driver\", \"Pred. high\", \"Pred. low\", \"Score\", \"Human\", \"AI\", \"Moonshot\"].forEach(function (x, i) { h.appendChild(el(\"th\", i >= 4 ? \"num\" : \"\", x)); }); t.appendChild(h);\n    (msAll ? rk.rows : rk.rows.slice(0, 25)).forEach(function (r) {\n      var tr = el(\"tr\", \"click\"); tr.tabIndex = 0;\n      tr.appendChild(el(\"td\", \"rk\", \"#\" + r.rank));\n      var tk = el(\"td\", \"sym\"); tk.appendChild(el(\"span\", \"\", r.s)); if (r.pat && r.pat.frd > 0.5) tk.appendChild(el(\"span\", \"flag\", \"FRD\")); if (r.sec && r.sec.dilution) tk.appendChild(el(\"span\", \"flag\", \"OFFERING\")); tr.appendChild(tk);\n      var lq = liveQ(r.s), pc = el(\"td\"); pc.appendChild(el(\"span\", \"\", px(lq ? lq.p : r.price))); if (lq && lq.mv != null) pc.appendChild(el(\"span\", \"lchg \" + (lq.mv >= 0 ? \"up\" : \"down\"), pct(lq.mv))); tr.appendChild(pc); tr.appendChild(el(\"td\", \"drv\", r.driver || \"—\"));\n      tr.appendChild(el(\"td\", \"num up\", px(r.hi))); tr.appendChild(el(\"td\", \"num down\", px(r.lo)));\n      tr.appendChild(el(\"td\", \"num sc\" + (r.total >= 200 ? \" hot\" : r.total >= S.cfg.ms_min_score ? \" warm\" : \"\"), String(r.total)));\n      tr.appendChild(el(\"td\", \"num\", String(r.human))); tr.appendChild(el(\"td\", \"num\", String(r.ai))); tr.appendChild(el(\"td\", \"num\", String(r.moonshot)));\n      var ex = el(\"tr\", \"ex\"), td = el(\"td\"); ex.hidden = true; td.colSpan = 10; ex.appendChild(td);\n      function tog() { if (!td.firstChild) td.appendChild(msDetail(r)); ex.hidden = !ex.hidden; }\n      tr.addEventListener(\"click\", tog); tr.addEventListener(\"keydown\", function (e) { if (e.key === \"Enter\" || e.key === \" \") { e.preventDefault(); tog(); } });\n      t.appendChild(tr); t.appendChild(ex);\n    });\n    var w = el(\"div\", \"tw\"); w.appendChild(t); box.appendChild(w);\n    if (rk.rows.length > 25) box.appendChild(btn(msAll ? \"Show top 25\" : \"Show all \" + rk.rows.length, \"btn\", function () { msAll = !msAll; renderMoon(); }));\n    box.appendChild(el(\"p\", \"sub\", \"Tap a row for the full breakdown. Scores are a research screen, not a promise. The track record below shows how past picks really did.\"));\n  }\n  renderTrack();\n}\n\nvar srAll = false, SR_TYPE_BAD = { \"selling spike\": 1 };\nvar SR_PART = { rvol: [\"Relative volume (time of day)\", 30], burst: [\"5-minute volume burst\", 30], price: [\"Price confirmation\", 20], liquidity: [\"Dollars traded in the burst\", 10], fresh: [\"Freshness\", 10], tradingview: [\"TradingView alert\", 5] };\nfunction srDetail(r) {\n  var w = el(\"div\", \"msd\"), c1 = el(\"div\"), c2 = el(\"div\");\n  c1.appendChild(el(\"h4\", \"\", \"Spike strength \" + r.spike + \"/100 · \" + r.type));\n  Object.keys(SR_PART).forEach(function (k) { var v = (r.sp || {})[k]; if (v === undefined) return; c1.appendChild(pbar(SR_PART[k][0], v, SR_PART[k][1])); });\n  if (r.total != null) { c1.appendChild(el(\"h4\", \"\", \"300-point score \" + r.total + \"/300\")); c1.appendChild(pbar(\"Human\", r.human, 100)); c1.appendChild(pbar(\"AI\", r.ai, 100)); c1.appendChild(pbar(\"Moonshot\", r.moonshot, 100)); }\n  else c1.appendChild(el(\"p\", \"sub\", \"Not graded on the 300-point scale yet (spike too weak, or not enough price history).\"));\n  c2.appendChild(el(\"h4\", \"\", \"The spike\"));\n  [[\"Relative volume for this time of day\", r.rvol != null ? r.rvol.toFixed(2) + \"x\" : \"—\"], [\"Last 5 minutes vs normal 5 minutes today\", r.burst + \"x (z \" + r.z + \")\"], [\"Price move in the last 5 minutes\", pct(r.move5)], [\"Change today\", pct(r.chg)], [\"VWAP\", px(r.vwap) + (r.above ? \" (price above)\" : \" (price below)\")], [\"Buying share of burst volume\", Math.round((r.up || 0) * 100) + \"%\"], [\"Dollars traded in the burst\", money(r.bd)], [\"Volume speeding up\", r.accel + \"x\"], [\"First flagged\", r.first ? when(r.first) : \"—\"]].forEach(function (x) { var d = el(\"div\", \"pbar\"); d.appendChild(el(\"span\", \"\", x[0])); d.appendChild(el(\"span\")); d.appendChild(el(\"b\", \"\", x[1])); d.style.gridTemplateColumns = \"1fr 0 auto\"; c2.appendChild(d); });\n  if (r.driver) { c2.appendChild(el(\"h4\", \"\", \"Why it could run\")); c2.appendChild(el(\"p\", \"\", r.driver)); }\n  if (r.risk) c2.appendChild(el(\"p\", \"sub\", \"Risk: \" + r.risk));\n  if (r.tv) c2.appendChild(el(\"p\", \"sub\", \"TradingView: \" + r.tv));\n  if (r.hi) c2.appendChild(el(\"p\", \"sub\", \"5-day forecast range \" + px(r.lo) + \" to \" + px(r.hi)));\n  w.appendChild(c1); w.appendChild(c2); return w;\n}\nfunction renderSpikes() {\n  var R = S.sr || {}, st = R.state, box = $(\"srBox\"); box.textContent = \"\";\n  var SN = { pre: \"pre-market\", regular: \"regular hours\", post: \"after hours\" };\n  $(\"srMeta\").textContent = !R.on ? \"Off. Turn it on in Settings.\" : st ? \"Watching \" + st.watching + \" stocks · \" + st.checked + \" checked on the last pass \" + when(st.ts) + \" (\" + (SN[st.session] || st.session) + \") · data: \" + st.src + (R.today ? \" · \" + R.today + \" picks today\" : \"\") : \"Runs every minute from 4:00 AM to 8:00 PM ET on weekdays. Tap Scan spikes now to run it.\";\n  var rows = st && st.date ? st.rows.filter(function (r) { return r.spike >= 35 || r.pick; }) : [];\n  if (!rows.length) box.appendChild(el(\"p\", \"sub\", st ? \"No volume spikes right now. Quiet tape.\" : \"No spike scan yet.\"));\n  else {\n    var t = el(\"table\", \"mst\"), h = el(\"tr\");\n    [\"Ticker\", \"Price\", \"Today\", \"Spike\", \"Rel vol\", \"Burst\", \"5 min\", \"Type\", \"Score/300\"].forEach(function (x, i) { h.appendChild(el(\"th\", i >= 3 && i !== 7 ? \"num\" : \"\", x)); }); t.appendChild(h);\n    (srAll ? rows : rows.slice(0, 12)).forEach(function (r) {\n      var tr = el(\"tr\", \"click\"); tr.tabIndex = 0;\n      var tk = el(\"td\", \"sym\"); tk.appendChild(el(\"span\", \"\", r.s)); if (r.pick) tk.appendChild(el(\"span\", \"pk\", \"PICK\")); if (r.tv) tk.appendChild(el(\"span\", \"tvb\", \"TV\")); if (r.offering) tk.appendChild(el(\"span\", \"flag\", \"OFFERING\")); tr.appendChild(tk);\n      tr.appendChild(el(\"td\", \"\", px(r.price))); tr.appendChild(el(\"td\", r.chg >= 0 ? \"up\" : \"down\", pct(r.chg)));\n      tr.appendChild(el(\"td\", \"num spk\" + (r.spike >= 75 ? \" hot\" : r.spike >= (S.cfg.sr_min_spike || 55) ? \" warm\" : \"\"), String(r.spike)));\n      tr.appendChild(el(\"td\", \"num\", r.rvol != null ? r.rvol.toFixed(1) + \"x\" : \"—\")); tr.appendChild(el(\"td\", \"num\", r.burst + \"x\")); tr.appendChild(el(\"td\", \"num \" + (r.move5 >= 0 ? \"up\" : \"down\"), pct(r.move5)));\n      tr.appendChild(el(\"td\", SR_TYPE_BAD[r.type] ? \"down\" : \"\", r.type));\n      tr.appendChild(el(\"td\", \"num sc\" + (r.total >= 200 ? \" hot\" : r.total >= S.cfg.ms_min_score ? \" warm\" : \"\"), r.total != null ? String(r.total) : \"—\"));\n      var ex = el(\"tr\", \"ex\"), td = el(\"td\"); ex.hidden = true; td.colSpan = 9; ex.appendChild(td);\n      function tog() { if (!td.firstChild) td.appendChild(srDetail(r)); ex.hidden = !ex.hidden; }\n      tr.addEventListener(\"click\", tog); tr.addEventListener(\"keydown\", function (e) { if (e.key === \"Enter\" || e.key === \" \") { e.preventDefault(); tog(); } });\n      t.appendChild(tr); t.appendChild(ex);\n    });\n    var w = el(\"div\", \"tw\"); w.appendChild(t); box.appendChild(w);\n    if (rows.length > 12) box.appendChild(btn(srAll ? \"Show top 12\" : \"Show all \" + rows.length, \"btn\", function () { srAll = !srAll; renderSpikes(); }));\n    box.appendChild(el(\"p\", \"sub\", \"PICK = spike of at least \" + (S.cfg.sr_min_spike || 55) + \"/100 and a 300-point score of at least \" + S.cfg.ms_min_score + \". \" + (S.cfg.sr_autotrade !== false ? \"New picks during regular hours trigger a trade run within a minute, under all your limits.\" : \"Auto-trading on spikes is off.\")));\n  }\n  if (st && st.log && st.log.length) { var lr = el(\"div\", \"row\"); st.log.slice(-6).reverse().forEach(function (l) { lr.appendChild(el(\"span\", \"chip on\", new Date(l.ts).toLocaleTimeString([], { hour: \"numeric\", minute: \"2-digit\" }) + \" \" + l.t)); }); box.appendChild(lr); }\n  var tb = $(\"srTrack\"); tb.textContent = \"\"; var tr2 = R.track || {};\n  [[\"Spike picks graded\", String(tr2.n || 0), \"checked 3 trading days later\"], [\"Hit +10%\", tr2.n ? Math.round(tr2.hit * 100) + \"%\" : \"—\", \"within 3 days of the pick\"], [\"Average best move\", tr2.n ? pct(tr2.mr * 100) : \"—\", \"high within 3 days\"], [\"Average same-day close\", tr2.n ? pct(tr2.rc * 100) : \"—\", \"vs the pick price\"]].forEach(function (x) { var d = el(\"div\", \"tile\"); d.appendChild(el(\"small\", \"\", x[0])); d.appendChild(el(\"b\", \"\", x[1])); d.appendChild(el(\"span\", \"\", x[2])); tb.appendChild(d); });\n}\n$(\"srScan\").addEventListener(\"click\", function () { var b = this; b.disabled = true; b.textContent = \"Scanning...\"; api(\"/api/sr/scan\", {}).then(function (r) { toast(\"Spike Radar: \" + r.note + \".\"); return load(); }).catch(function (e) { toast(e.message, true); }).then(function () { b.disabled = false; b.textContent = \"Scan spikes now\"; }); });\nfunction etFmt(m) { var h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + \":\" + (mm < 10 ? \"0\" : \"\") + mm + \" \" + (h >= 12 ? \"PM\" : \"AM\"); }\nvar SESS = { open: \"pre-market open\", pre: \"pre-market\", regular: \"regular hours\", post: \"after hours\" };\nfunction liveQ(s) { var L = S.ms && S.ms.live; if (!L || !L.q || !L.q[s] || Date.now() - L.ts > 3 * 3600e3) return null; var q = L.q[s]; return { p: q.p, mv: L.session === \"regular\" ? q.day : q.ext }; }\nfunction renderLive() {\n  var box = $(\"msLive\"), m = S.ms || {}, sl = m.slots || [], ck = m.checks || {}, L = m.live, done = ck.done || []; box.textContent = \"\";\n  var next = null; for (var i = 0; i < sl.length; i++) if (done.indexOf(sl[i].m) < 0 && sl[i].m >= (m.now_mins || 0)) { next = sl[i]; break; }\n  var txt = m.weekend ? \"Markets are closed today. Price checks start again Monday at 4:00 AM ET.\" : \"Price checks today: \" + done.length + \" of \" + sl.length + (next ? \" · next \" + etFmt(next.m) + \" ET (\" + (SESS[next.s] || next.s) + \")\" : \" · done for today\");\n  if (L) txt += \" · last check \" + when(L.ts) + \" (\" + (SESS[L.session] || L.session) + \")\";\n  box.appendChild(el(\"div\", \"sub\", txt));\n  if (L && L.alerts && L.alerts.length && Date.now() - L.ts < 6 * 3600e3) { var row = el(\"div\", \"row\"); L.alerts.slice(0, 10).forEach(function (a) { row.appendChild(el(\"span\", \"chip\" + (a.k === \"down\" || a.k === \"stop\" ? \" bad\" : \" on\"), a.t)); }); box.appendChild(row); }\n}\n$(\"msCheck\").addEventListener(\"click\", function () { var b = this; b.disabled = true; api(\"/api/ms/check\", {}).then(function (r) { toast(\"Prices checked: \" + r.note + \".\"); return load(); }).catch(function (e) { toast(e.message, true); }).then(function () { b.disabled = false; }); });\nfunction msLoop() {\n  api(\"/api/ms/step\", {}).then(function (r) {\n    S.ms.scan = r.scan; renderMoonProg();\n    if (r.scan && r.scan.status === \"running\") { setTimeout(msLoop, 1200); return; }\n    msBusy = false; toast(r.scan && r.scan.status === \"done\" ? \"Moonshot scan finished.\" : \"Scan stopped: \" + ((r.scan && r.scan.error) || \"unknown error\"), !(r.scan && r.scan.status === \"done\")); load();\n  }).catch(function (e) { msBusy = false; renderMoonProg(); toast(e.message, true); });\n}\n$(\"msScan\").addEventListener(\"click\", function () {\n  if (msBusy || !S) return; msBusy = true; renderMoonProg();\n  api(\"/api/ms/start\", { kind: \"manual\" }).then(function (r) { S.ms.scan = r.scan; renderMoonProg(); if (r.scan && r.scan.status === \"running\") msLoop(); else { msBusy = false; load(); } })\n    .catch(function (e) { msBusy = false; renderMoonProg(); toast(e.message, true); });\n});\nwindow.addEventListener(\"resize\", function () { if (S) renderChart(); });\nsetInterval(function () { if (!document.hidden && !$(\"app\").hidden && S) api(\"/api/acct\").then(function (d) { if (d && d.snap) { S.snap = d.snap; renderTiles(); renderPositions(); } }).catch(function () {}); }, 3000); setInterval(function () { if (!document.hidden && !$(\"app\").hidden) load(); }, 60000);\nload();\n})();\n</script><div id=\"t3card\" class=\"card\" hidden><div class=\"ch\"><h2>Top 3 · take-profit engine</h2><div style=\"display:flex;gap:8px;align-items:center\"><span class=\"chip\" id=\"t3st\">…</span><button class=\"sw\" id=\"t3sw\" aria-label=\"Turn Top 3 on or off\"></button></div></div>\n<p class=\"sub\" id=\"t3sum\"></p>\n<div class=\"tw\"><table><thead><tr><th>Stock</th><th>Rank</th><th>Qty</th><th>Cost</th><th>Last</th><th>Gain</th><th>High</th><th>Status</th></tr></thead><tbody id=\"t3rows\"></tbody></table></div>\n<details style=\"margin-top:10px\"><summary class=\"sub\" style=\"cursor:pointer\">Settings</summary>\n<div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-top:8px\" id=\"t3form\"></div>\n<button class=\"btn\" id=\"t3save\" style=\"margin-top:8px\">Save Top 3 settings</button></details>\n<details style=\"margin-top:6px\"><summary class=\"sub\" style=\"cursor:pointer\">Activity</summary><ul class=\"les\" id=\"t3log\"></ul></details></div>\n<script>(function(){\nvar box=document.getElementById(\"t3card\"),built=false,D=null;\nfunction h(t){return String(t==null?\"\":t).replace(/[&<>\"]/g,function(c){return{\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\"}[c]})}\nfunction place(){var w=document.getElementById(\"pane-trades\")||document.querySelector(\".wrap\");if(w&&box.parentNode!==w)w.insertBefore(box,w.firstChild);}\nvar F=[[\"t3_n\",\"Stocks to hold\"],[\"t3_usd\",\"Dollars per stock\"],[\"t3_min_gain\",\"Take profit from (%)\"],[\"t3_max_gain\",\"Take profit at most (%)\"],[\"t3_trail\",\"Give-back from high (points)\"],[\"t3_poll_s\",\"Price check every (sec)\"],[\"t3_stop\",\"Stop loss (%, 0 = off)\"],[\"t3_hold_days\",\"Hold up to (trading days, 0 = sell by the close)\"]];\nfunction build(d){if(built)return;built=true;var f=document.getElementById(\"t3form\");var map={t3_n:d.n,t3_usd:d.usd,t3_min_gain:d.min,t3_max_gain:d.max,t3_trail:d.trail,t3_poll_s:d.poll_s,t3_stop:d.stop,t3_hold_days:d.hold_days};\nF.forEach(function(x){var l=document.createElement(\"label\");l.className=\"sub\";l.style.display=\"grid\";l.style.gap=\"4px\";l.textContent=x[1];var i=document.createElement(\"input\");i.type=\"number\";i.step=\"any\";i.id=\"f_\"+x[0];i.value=map[x[0]];i.style.cssText=\"background:#0a0a0c;border:1px solid #2a2a30;border-radius:8px;padding:7px 9px;color:inherit;font:inherit\";l.appendChild(i);f.appendChild(l);});}\nfunction draw(d){D=d;place();box.hidden=false;build(d);\nvar sw=document.getElementById(\"t3sw\");sw.className=\"sw\"+(d.on?\" on\":\"\");\nvar st=document.getElementById(\"t3st\"),age=d.status?Math.round((Date.now()-d.status.ts)/1000):null;\nst.className=\"chip\"+(d.on&&d.market_open&&age!==null&&age<120?\" on\":\"\");\nst.textContent=!d.on?\"Off\":!d.market_open?\"Market closed\":age===null?\"Waiting for first run\":age<120?\"Live · \"+(d.status.checks||0)+\" checks last min\":\"Idle \"+Math.round(age/60)+\"m\";\ndocument.getElementById(\"t3sum\").textContent=\"Buys the top \"+d.n+\" ranked stocks (\"+(d.nolim?\"no size limit, all-in on your buying power\":\"$\"+d.usd+\" each\")+\", \"+d.mode+\" money), checks prices every \"+d.poll_s+\"s, and takes profit between +\"+d.min+\"% and +\"+d.max+\"%\"+(d.stop>0?\", stops out at -\"+d.stop+\"%\":\"\")+(d.hold_days>0?\", and holds up to \"+d.hold_days+\" trading days\":\", and sells by the close\")+\".\";\nvar rows=Object.keys(d.pos||{}).map(function(s){var p=d.pos[s];var g=p.pct==null?\"–\":(p.pct>=0?\"+\":\"\")+p.pct.toFixed(2)+\"%\";var cls=p.pct==null?\"\":p.pct>=0?\"up\":\"down\";\nreturn \"<tr><td class=\\\"sym\\\">\"+h(s)+\"</td><td>#\"+h(p.rank)+\"</td><td>\"+h(p.qty)+\"</td><td>$\"+h(p.cost||p.entry)+\"</td><td>\"+(p.last?\"$\"+h(p.last):\"–\")+\"</td><td class=\\\"\"+cls+\"\\\">\"+g+\"</td><td>\"+(p.peak?\"+\"+p.peak.toFixed(2)+\"%\":\"–\")+\"</td><td>\"+(p.selling?\"<span class=\\\"st wait\\\">Selling</span>\":p.filled?\"<span class=\\\"st ok\\\">Holding</span>\":\"<span class=\\\"st wait\\\">Buy working</span>\")+\"</td></tr>\";});\ndocument.getElementById(\"t3rows\").innerHTML=rows.length?rows.join(\"\"):\"<tr><td colspan=\\\"8\\\" class=\\\"empty\\\">No Top 3 positions right now.</td></tr>\";\ndocument.getElementById(\"t3log\").innerHTML=((d.status&&d.status.log)||[]).map(function(l){return \"<li>\"+h(l)+\"</li>\"}).join(\"\")||\"<li class=\\\"empty\\\">No activity yet.</li>\";}\nasync function load(){try{var r=await fetch(\"/api/t3\",{headers:{\"x-tr\":\"1\"},credentials:\"same-origin\"});if(!r.ok){box.hidden=true;return;}draw(await r.json());}catch(e){}}\nasync function save(b){try{var r=await fetch(\"/api/config\",{method:\"POST\",headers:{\"x-tr\":\"1\",\"content-type\":\"application/json\"},credentials:\"same-origin\",body:JSON.stringify(b)});var j=await r.json().catch(function(){return{}});if(!r.ok)alert(j.error||\"Couldn't save.\");}catch(e){alert(\"Couldn't save.\");}load();}\ndocument.getElementById(\"t3sw\").onclick=function(){if(D)save({t3_on:!D.on});};\ndocument.getElementById(\"t3save\").onclick=function(){var b={};F.forEach(function(x){b[x[0]]=document.getElementById(\"f_\"+x[0]).value;});save(b);};\nload();setInterval(load,4000);})();</script><script>(function(){\nvar main=document.querySelector(\"main.wrap\");if(!main)return;\nfunction q(id){var e=document.getElementById(id);while(e&&e.parentNode!==main)e=e.parentNode;return e&&e.parentNode===main?e:null}\nvar defs=[[\"overview\",\"<svg viewBox=\\\"0 0 24 24\\\" aria-hidden=\\\"true\\\"><rect x=\\\"3.5\\\" y=\\\"3.5\\\" width=\\\"7\\\" height=\\\"7\\\" rx=\\\"1.8\\\"/><rect x=\\\"13.5\\\" y=\\\"3.5\\\" width=\\\"7\\\" height=\\\"7\\\" rx=\\\"1.8\\\"/><rect x=\\\"3.5\\\" y=\\\"13.5\\\" width=\\\"7\\\" height=\\\"7\\\" rx=\\\"1.8\\\"/><rect x=\\\"13.5\\\" y=\\\"13.5\\\" width=\\\"7\\\" height=\\\"7\\\" rx=\\\"1.8\\\"/></svg>\",\"Overview\",[\"setup\",\"tiles\",\"chart\",\"posBox\",\"decBox\"]],[\"pnl\",\"<svg viewBox=\\\"0 0 24 24\\\" aria-hidden=\\\"true\\\"><path d=\\\"M3.5 20.5h17M6 17V11M11 17V6M16 17v-8M21 17V4\\\"/></svg>\",\"P&L\",[\"pnlCal\"]],[\"trades\",\"<svg viewBox=\\\"0 0 24 24\\\" aria-hidden=\\\"true\\\"><path d=\\\"M7 20V5M7 5L3.5 8.5M7 5l3.5 3.5M17 4v15M17 19l-3.5-3.5M17 19l3.5-3.5\\\"/></svg>\",\"Trades\",[\"t3card\",\"pnlTiles\",\"pnlBox\",\"ordBox\"]],[\"radar\",\"<svg viewBox=\\\"0 0 24 24\\\" aria-hidden=\\\"true\\\"><path d=\\\"M13 2.5L5 13.5h6l-1 8 8-11h-6z\\\"/></svg>\",\"Radar\",[\"srCard\",\"msCard\"]],[\"research\",\"<svg viewBox=\\\"0 0 24 24\\\" aria-hidden=\\\"true\\\"><path d=\\\"M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM18.5 16.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z\\\"/></svg>\",\"Research\",[\"rsBox\",\"runBox\"]]];\nvar bar=document.createElement(\"nav\");bar.className=\"tabs\";bar.setAttribute(\"role\",\"tablist\");\nvar panes={},btns={};\ndefs.forEach(function(d){var p=document.createElement(\"div\");p.className=\"pane\";p.id=\"pane-\"+d[0];panes[d[0]]=p;\n var b=document.createElement(\"button\");b.type=\"button\";b.setAttribute(\"role\",\"tab\");b.innerHTML=\"<i>\"+d[1]+\"</i><span>\"+d[2]+\"</span>\";b.onclick=function(){show(d[0])};btns[d[0]]=b;bar.appendChild(b);});\nvar foot=main.querySelector(\".foot\");\ndocument.getElementById(\"sideNav\").appendChild(bar);\ndefs.forEach(function(d){main.insertBefore(panes[d[0]],foot);});\ndefs.forEach(function(d){d[3].forEach(function(id){var e=q(id);if(e)panes[d[0]].appendChild(e);});});\nfunction show(n){if(!panes[n])n=\"overview\";defs.forEach(function(d){panes[d[0]].classList.toggle(\"on\",d[0]===n);btns[d[0]].classList.toggle(\"on\",d[0]===n);btns[d[0]].setAttribute(\"aria-selected\",d[0]===n)});try{history.replaceState(null,\"\",\"#\"+n)}catch(e){}window.scrollTo(0,0);var dd=defs.filter(function(x){return x[0]===n})[0],tt=document.getElementById(\"ttl\");if(tt)tt.textContent=dd?dd[2]:\"Overview\";document.documentElement.classList.remove(\"sideopen\");try{if(window.__bt)window.__bt(n)}catch(e){}}\nwindow.__show=show;show((location.hash||\"\").slice(1)||\"overview\");\nfunction sizeTop(){var t=document.querySelector(\".top\");if(t)document.documentElement.style.setProperty(\"--toph\",t.offsetHeight+\"px\")}\nsizeTop();window.addEventListener(\"resize\",sizeTop);setTimeout(sizeTop,500);\nfunction cnt(){try{var rows=document.querySelectorAll(\"#posBox .pcard\").length;var b=btns.overview;var c=b.querySelector(\".cnt\");if(!rows){if(c)c.remove();return}if(!c){c=document.createElement(\"em\");c.className=\"cnt\";c.style.fontStyle=\"normal\";b.appendChild(c)}c.textContent=rows}catch(e){}}\nsetInterval(cnt,2000);\n})();</script><script>(function(){var main=document.querySelector(\"main.wrap\");if(!main)return;var row=document.createElement(\"div\");row.className=\"pmrow\";row.innerHTML='<span>Show gains as</span><div class=\"seg\" role=\"group\" aria-label=\"Show gains as\"><button type=\"button\" data-m=\"usd\">$</button><button type=\"button\" data-m=\"pct\">%</button></div>';var tabs=main.querySelector(\".tabs\");main.insertBefore(row,tabs?tabs.nextSibling:main.firstChild);function sync(){row.querySelectorAll(\"button\").forEach(function(b){b.classList.toggle(\"on\",b.getAttribute(\"data-m\")===window.__pm.get())})}row.addEventListener(\"click\",function(e){var b=e.target.closest(\"button\");if(!b)return;window.__pm.set(b.getAttribute(\"data-m\"));sync();});sync()})();</script><script>(function () {\nvar D = document;\nfunction $(i) { return D.getElementById(i); }\nfunction el(t, c, x) { var e = D.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; }\nfunction ic(p) { return '<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\">' + p + '</svg>'; }\nvar IC = {\n  play: '<path d=\"M7 4.5v15l12-7.5z\"/>',\n  learn: '<path d=\"M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z\"/>',\n  refresh: '<path d=\"M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7\"/>',\n  bolt: '<path d=\"M13 2.5L5 13.5h6l-1 8 8-11h-6z\"/>',\n  moon: '<path d=\"M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z\"/>',\n  target: '<circle cx=\"12\" cy=\"12\" r=\"8\"/><circle cx=\"12\" cy=\"12\" r=\"3.5\"/>',\n  trend: '<path d=\"M3 17l6-6 4 4 8-8M15 7h6v6\"/>',\n  book: '<path d=\"M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5zM4 5.5v16\"/>',\n  down: '<path d=\"M12 3v12M7 10l5 5 5-5M4 19h16\"/>',\n  bars: '<path d=\"M4 20V10M10 20V4M16 20v-7M22 20H2\"/>',\n  gear: '<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1\"/>',\n  out: '<path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9\"/>',\n  menu: '<path d=\"M4 7h16M4 12h16M4 17h16\"/>',\n  x: '<path d=\"M6 6l12 12M18 6L6 18\"/>'\n};\nfunction S() { try { return window.__S && window.__S(); } catch (e) { return null; } }\nfunction go(n) { try { window.__show(n); } catch (e) {} }\nfunction click(id) { var b = $(id); if (b && !b.disabled) b.click(); }\nfunction toast(m, bad) { var t = $(\"toast\"); if (!t) return; t.textContent = m; t.className = \"toast show\" + (bad ? \" bad\" : \"\"); clearTimeout(toast.h); toast.h = setTimeout(function () { t.className = \"toast\"; }, 4500); }\nfunction aj(path, body) {\n  var o = { headers: { \"x-tr\": \"1\" } };\n  if (body !== undefined) { o.method = \"POST\"; o.headers[\"content-type\"] = \"application/json\"; o.body = JSON.stringify(body); }\n  return fetch(path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || (\"Error \" + r.status)); return d; }); });\n}\n\n/* sheet */\nvar sh = el(\"div\", \"sheet\"); sh.hidden = true;\nsh.innerHTML = '<div class=\"sheetbox\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"shT\"><div class=\"shhd\"><b id=\"shT\"></b><button class=\"icon\" id=\"shX\" type=\"button\" aria-label=\"Close\">' + ic(IC.x) + '</button></div><div id=\"shB\"></div></div>';\nD.body.appendChild(sh);\nfunction closeSheet() { sh.hidden = true; D.documentElement.classList.remove(\"noscroll\"); }\nfunction openSheet(title) { $(\"shT\").textContent = title; var b = $(\"shB\"); b.textContent = \"\"; sh.hidden = false; D.documentElement.classList.add(\"noscroll\"); D.documentElement.classList.remove(\"sideopen\"); return b; }\n$(\"shX\").addEventListener(\"click\", closeSheet);\nsh.addEventListener(\"click\", function (e) { if (e.target === sh) closeSheet(); });\nD.addEventListener(\"keydown\", function (e) { if (e.key === \"Escape\") { closeSheet(); D.documentElement.classList.remove(\"sideopen\"); } });\n\n/* top gainers */\nfunction pc(n, d) { return n === null || n === undefined || !isFinite(n) ? \"—\" : (n > 0 ? \"+\" : \"\") + Number(n).toFixed(d === undefined ? 1 : d) + \"%\"; }\nfunction drawGainers(b, g) {\n  b.textContent = \"\";\n  var st = g.stats || {}, head = el(\"div\", \"gstat\");\n  head.appendChild(el(\"span\", \"chip\", (st.n || 0) + \" studied\"));\n  if (st.avgCapture !== null && st.avgCapture !== undefined) head.appendChild(el(\"span\", \"chip on\", \"Avg capture \" + pc(st.avgCapture)));\n  if (st.avgDip !== null && st.avgDip !== undefined) head.appendChild(el(\"span\", \"chip\", \"Avg dip \" + pc(st.avgDip)));\n  b.appendChild(head);\n  var bar = el(\"div\", \"ghead\"), sb = el(\"button\", \"go\", \"Study today's top 3\"); sb.type = \"button\";\n  sb.addEventListener(\"click\", function () { studyG(sb, b); });\n  bar.appendChild(sb); b.appendChild(bar);\n  var list = g.studies || [];\n  if (!list.length) { b.appendChild(el(\"p\", \"empty\", \"No studies yet. Tap “Study today's top 3” after the open to learn how today's biggest gainers ran.\")); return; }\n  list.forEach(function (s) {\n    var it = el(\"div\", \"gitem\"), t = el(\"div\", \"gt1\");\n    t.appendChild(el(\"b\", \"\", s.sym || \"?\")); if (s.rank) t.appendChild(el(\"span\", \"chip\", \"#\" + s.rank)); if (s.date) t.appendChild(el(\"span\", \"sub\", s.date));\n    if (s.chg !== undefined && s.chg !== null) t.appendChild(el(\"span\", s.chg >= 0 ? \"up\" : \"down\", pc(s.chg, 0)));\n    it.appendChild(t); if (s.line) it.appendChild(el(\"p\", \"\", s.line)); b.appendChild(it);\n  });\n}\nfunction openGainers() {\n  var b = openSheet(\"Top gainers · what ran\"); b.appendChild(el(\"p\", \"sub\", \"Loading…\"));\n  aj(\"/api/gainers\").then(function (g) { drawGainers(b, g); }).catch(function (e) { b.textContent = \"\"; b.appendChild(el(\"p\", \"err\", e.message)); });\n}\nfunction studyG(btn, b) {\n  btn.disabled = true; btn.textContent = \"Studying…\";\n  aj(\"/api/gainers/study\", {}).then(function (r) {\n    if (r.error) throw new Error(r.error);\n    toast(r.skipped || (\"Studied \" + ((r.studied || []).join(\", \") || \"gainers\") + \".\"));\n    return aj(\"/api/gainers\").then(function (g) { if (!sh.hidden) drawGainers(b, g); });\n  }).catch(function (e) { toast(e.message, true); btn.disabled = false; btn.textContent = \"Study today's top 3\"; });\n}\nfunction studyNow() { var b = openSheet(\"Top gainers · what ran\"); b.appendChild(el(\"p\", \"sub\", \"Studying today's top gainers…\")); aj(\"/api/gainers/study\", {}).then(function (r) { if (r.error) throw new Error(r.error); toast(r.skipped || (\"Studied \" + ((r.studied || []).join(\", \") || \"gainers\") + \".\")); return aj(\"/api/gainers\"); }).then(function (g) { drawGainers(b, g); }).catch(function (e) { b.textContent = \"\"; b.appendChild(el(\"p\", \"err\", e.message)); }); }\n\n/* export CSV */\nfunction csvCell(v) { if (v === null || v === undefined) return \"\"; var s = String(v); return /[\",\\n]/.test(s) ? '\"' + s.replace(/\"/g, '\"\"') + '\"' : s; }\nfunction exportCsv() {\n  var s = S(), P = s && s.pnl; if (!P) { toast(\"No trade data to export yet.\", true); return; }\n  var rows = [[\"status\", \"symbol\", \"qty\", \"entry\", \"exit\", \"pnl_usd\", \"pnl_pct\", \"closed_at\", \"held_min\", \"why\"]];\n  (P.open || []).forEach(function (o) { rows.push([\"open\", o.symbol, o.qty, o.entry, \"\", \"\", \"\", \"\", \"\", \"\"]); });\n  (P.trades || []).forEach(function (t) { rows.push([\"closed\", t.symbol, t.qty, t.entry, t.exit, t.pnl, t.pct, t.closedTs ? new Date(t.closedTs).toISOString() : \"\", t.holdMin, t.why || \"\"]); });\n  if (rows.length < 2) { toast(\"No trades to export yet.\", true); return; }\n  var txt = rows.map(function (r) { return r.map(csvCell).join(\",\"); }).join(\"\\n\");\n  var a = D.createElement(\"a\"); a.href = URL.createObjectURL(new Blob([txt], { type: \"text/csv\" })); a.download = \"novion-trader-trades-\" + new Date().toISOString().slice(0, 10) + \".csv\";\n  D.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);\n  toast(\"Exported \" + (rows.length - 1) + \" trades.\");\n}\nvar ex = $(\"exportCsv\"); if (ex) ex.addEventListener(\"click\", exportCsv);\n\n/* sidebar */\nvar srun = $(\"srun\"), acts = $(\"acts\"), rn = $(\"runNow\"), ln = $(\"learnNow\");\nfunction row(icon, node, cls) { var r = el(\"div\", \"actrow\" + (cls ? \" \" + cls : \"\")); r.innerHTML = ic(IC[icon]); r.appendChild(node); return r; }\nfunction abtn(label, fn) { var b = el(\"button\", \"\", label); b.type = \"button\"; b.addEventListener(\"click\", function () { D.documentElement.classList.remove(\"sideopen\"); fn(); }); return b; }\nif (srun && rn) { srun.insertAdjacentHTML(\"afterbegin\", ic(IC.play)); srun.appendChild(rn); rn.className = \"\"; rn.addEventListener(\"click\", function () { D.documentElement.classList.remove(\"sideopen\"); }); }\nfunction sect(t) { acts.appendChild(el(\"div\", \"sect\", t)); }\nif (acts) {\n  sect(\"Bot\");\n  if (ln) { ln.className = \"\"; acts.appendChild(row(\"learn\", ln)); ln.addEventListener(\"click\", function () { D.documentElement.classList.remove(\"sideopen\"); }); }\n  acts.appendChild(row(\"refresh\", abtn(\"Refresh account\", function () { click(\"refresh\"); })));\n  sect(\"Scan\");\n  acts.appendChild(row(\"bolt\", abtn(\"Scan spikes\", function () { go(\"radar\"); click(\"srScan\"); })));\n  acts.appendChild(row(\"moon\", abtn(\"Scan Moonshot\", function () { go(\"radar\"); click(\"msScan\"); })));\n  acts.appendChild(row(\"target\", abtn(\"Check prices\", function () { go(\"radar\"); click(\"msCheck\"); })));\n  sect(\"Research\");\n  acts.appendChild(row(\"trend\", abtn(\"Top gainers\", openGainers)));\n  acts.appendChild(row(\"book\", abtn(\"Study gainers\", studyNow)));\n  acts.appendChild(row(\"bars\", abtn(\"Performance\", function () { location.href = \"/performance\"; })));\n  sect(\"Tools\");\n  acts.appendChild(row(\"down\", abtn(\"Export trades (CSV)\", exportCsv)));\n  acts.appendChild(row(\"gear\", abtn(\"Settings\", function () { click(\"gear\"); })));\n  acts.appendChild(row(\"out\", abtn(\"Sign out\", function () { aj(\"/api/logout\", {}).catch(function () {}).then(function () { location.reload(); }); }), \"danger\"));\n}\nvar me = $(\"me\"); if (me) me.addEventListener(\"click\", function () { D.documentElement.classList.remove(\"sideopen\"); click(\"gear\"); });\nfunction meSub() { var s = S(), e = $(\"meSub\"); if (s && s.cfg && e) e.textContent = (s.cfg.mode === \"live\" ? \"Live\" : \"Paper\") + \" · \" + (s.market_open ? \"Market open\" : \"Market closed\"); }\nsetInterval(meSub, 2000); setTimeout(meSub, 800);\n\n/* mobile: menu + bottom tabs */\nvar mb = $(\"menuBtn\"); if (mb) { mb.innerHTML = ic(IC.menu); mb.addEventListener(\"click\", function () { D.documentElement.classList.add(\"sideopen\"); }); }\nvar sc = $(\"sclose\"); if (sc) { sc.innerHTML = ic(IC.x); sc.addEventListener(\"click\", function () { D.documentElement.classList.remove(\"sideopen\"); }); }\nvar ss = $(\"sscrim\"); if (ss) ss.addEventListener(\"click\", function () { D.documentElement.classList.remove(\"sideopen\"); });\nvar BT = [[\"overview\", \"Overview\"], [\"pnl\", \"P&L\"], [\"trades\", \"Trades\"], [\"radar\", \"Radar\"], [\"research\", \"Research\"]], bt = el(\"nav\", \"btabs\"), bb = {};\nbt.setAttribute(\"aria-label\", \"Sections\");\nvar navIcons = {};\ntry { document.querySelectorAll(\"#sideNav .tabs button\").forEach(function (b, i) { navIcons[BT[i] && BT[i][0]] = b.querySelector(\"svg\") ? b.querySelector(\"svg\").outerHTML : \"\"; }); } catch (e) {}\nBT.forEach(function (d) { var b = el(\"button\"); b.type = \"button\"; b.innerHTML = (navIcons[d[0]] || \"\") + \"<span>\" + d[1] + \"</span>\"; b.addEventListener(\"click\", function () { go(d[0]); }); bb[d[0]] = b; bt.appendChild(b); });\nvar more = el(\"button\"); more.type = \"button\"; more.innerHTML = ic(IC.menu) + \"<span>More</span>\"; more.addEventListener(\"click\", function () { D.documentElement.classList.add(\"sideopen\"); }); bt.appendChild(more);\nD.body.appendChild(bt);\nwindow.__bt = function (n) { Object.keys(bb).forEach(function (k) { bb[k].classList.toggle(\"on\", k === n); }); };\ntry { window.__bt((location.hash || \"\").slice(1) || \"overview\"); } catch (e) {}\n})();\n</script><script>/* P&L tab — Webull-style daily P&L: calendar, stats, daily table, day detail */\n(function () {\nvar D = document, root = D.getElementById(\"pnlCal\"); if (!root) return;\nfunction el(t, c, x) { var e = D.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; }\nvar TZ = \"America/New_York\", st = { range: \"1M\", month: null, sel: null }, sig = \"\";\nfunction dkey(ts) { return new Date(ts).toLocaleDateString(\"en-CA\", { timeZone: TZ }); }\nfunction usd(v, sign) { if (v === null || v === undefined || !isFinite(v)) return \"—\"; var a = Math.abs(v), s = \"$\" + a.toLocaleString(\"en-US\", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (v < 0 ? \"-\" : (sign && v > 0 ? \"+\" : \"\")) + s; }\nfunction cmp(v) { var a = Math.abs(v), s = a >= 10000 ? (a / 1000).toFixed(1) + \"k\" : a >= 1000 ? (a / 1000).toFixed(2) + \"k\" : a >= 100 ? Math.round(a) : a.toFixed(1); return (v < 0 ? \"-\" : \"+\") + s; }\nfunction pc(v) { return v === null || v === undefined || !isFinite(v) ? \"—\" : (v > 0 ? \"+\" : \"\") + v.toFixed(1) + \"%\"; }\nfunction cls(v) { return v > 0 ? \"up\" : v < 0 ? \"down\" : \"\"; }\nfunction hold(m) { return m === null || m === undefined ? \"—\" : m < 60 ? Math.round(m) + \"m\" : (m / 60).toFixed(1) + \"h\"; }\nfunction data() {\n  var s = window.__S && window.__S(), P = s && s.pnl; if (!P) return null;\n  var days = {}, all = (P.trades || []).filter(function (t) { return t.closedTs && t.pnl !== null && t.pnl !== undefined; });\n  all.forEach(function (t) { var k = dkey(t.closedTs), d = days[k] || (days[k] = { k: k, pnl: 0, n: 0, w: 0, l: 0, gw: 0, gl: 0, list: [] }); d.pnl += t.pnl; d.n++; if (t.pnl > 0) { d.w++; d.gw += t.pnl; } else if (t.pnl < 0) { d.l++; d.gl += t.pnl; } d.list.push(t); });\n  var pos = (s.snap && s.snap.positions) || [], unreal = pos.reduce(function (a, p) { return a + (p.pnl || 0); }, 0);\n  return { days: days, all: all, pos: pos, unreal: unreal, s: s, P: P };\n}\nfunction inRange(k, today) {\n  if (st.range === \"ALL\") return true;\n  var t = new Date(today + \"T12:00:00\"), n = { \"1D\": 0, \"1W\": 6, \"1M\": 29, \"3M\": 89 }[st.range] || 29;\n  t.setDate(t.getDate() - n); return k >= t.toLocaleDateString(\"en-CA\");\n}\nfunction tile(label, val, sub, c) { var t = el(\"div\", \"tile\"); t.appendChild(el(\"small\", \"\", label)); t.appendChild(el(\"b\", c || \"\", val)); t.appendChild(el(\"span\", \"\", sub || \"\")); return t; }\nfunction render() {\n  var d = data(); root.textContent = \"\";\n  if (!d) { root.appendChild(el(\"p\", \"empty\", \"P&L will appear here once the first trades close.\")); return; }\n  var today = dkey(Date.now()), keys = Object.keys(d.days).sort(), rk = keys.filter(function (k) { return inRange(k, today); });\n  var tr = [], w = [], l = [], realized = 0, gw = 0, gl = 0, hs = 0, hn = 0;\n  rk.forEach(function (k) { d.days[k].list.forEach(function (t) { tr.push(t); realized += t.pnl; if (t.pnl > 0) { w.push(t); gw += t.pnl; } else if (t.pnl < 0) { l.push(t); gl += t.pnl; } if (t.holdMin) { hs += t.holdMin; hn++; } }); });\n  var best = null, worst = null; rk.forEach(function (k) { var v = d.days[k].pnl; if (best === null || v > d.days[best].pnl) best = k; if (worst === null || v < d.days[worst].pnl) worst = k; });\n  var greenD = rk.filter(function (k) { return d.days[k].pnl > 0; }).length, redD = rk.filter(function (k) { return d.days[k].pnl < 0; }).length;\n  var todayP = (d.days[today] && d.days[today].pnl) || 0;\n\n  var head = el(\"div\", \"ch\"), h2 = el(\"h2\", \"\", \"Profit & Loss\"), rg = el(\"div\", \"hfl\");\n  rg.style.margin = \"0\";\n  [[\"1D\", \"Today\"], [\"1W\", \"1W\"], [\"1M\", \"1M\"], [\"3M\", \"3M\"], [\"ALL\", \"All\"]].forEach(function (r) { var b = el(\"button\", \"hfb\" + (st.range === r[0] ? \" on\" : \"\"), r[1]); b.type = \"button\"; b.onclick = function () { st.range = r[0]; sig = \"\"; render(); }; rg.appendChild(b); });\n  head.appendChild(h2); head.appendChild(rg); root.appendChild(head);\n\n  var hero = el(\"div\", \"pnlhero\"); hero.appendChild(el(\"small\", \"\", \"Realized P&L · \" + ({ \"1D\": \"today\", \"1W\": \"last 7 days\", \"1M\": \"last 30 days\", \"3M\": \"last 90 days\", \"ALL\": \"all time\" })[st.range]));\n  hero.appendChild(el(\"b\", cls(realized), usd(realized, true)));\n  hero.appendChild(el(\"span\", \"\", tr.length + \" closed trades · \" + greenD + \" green / \" + redD + \" red days\" + (d.pos.length ? \" · open P&L \" + usd(d.unreal, true) : \"\")));\n  root.appendChild(hero);\n\n  var g = el(\"div\", \"pnlstats\"), wr = tr.length ? w.length / tr.length * 100 : null, pf = gl < 0 ? gw / -gl : (gw > 0 ? Infinity : null);\n  g.appendChild(tile(\"Today\", usd(todayP, true), (d.days[today] ? d.days[today].n : 0) + \" trades\", cls(todayP)));\n  g.appendChild(tile(\"Open (unrealized)\", usd(d.unreal, true), d.pos.length + \" positions\", cls(d.unreal)));\n  g.appendChild(tile(\"Win rate\", wr === null ? \"—\" : wr.toFixed(1) + \"%\", w.length + \"W / \" + l.length + \"L\"));\n  g.appendChild(tile(\"Profit factor\", pf === null ? \"—\" : pf === Infinity ? \"∞\" : pf.toFixed(2), \"gross win ÷ gross loss\"));\n  g.appendChild(tile(\"Avg win\", w.length ? usd(gw / w.length) : \"—\", \"\", \"up\"));\n  g.appendChild(tile(\"Avg loss\", l.length ? usd(gl / l.length) : \"—\", \"\", \"down\"));\n  g.appendChild(tile(\"Best day\", best ? usd(d.days[best].pnl, true) : \"—\", best || \"\", \"up\"));\n  g.appendChild(tile(\"Worst day\", worst ? usd(d.days[worst].pnl, true) : \"—\", worst || \"\", \"down\"));\n  g.appendChild(tile(\"Largest win\", w.length ? usd(Math.max.apply(null, w.map(function (t) { return t.pnl; })), true) : \"—\", \"\", \"up\"));\n  g.appendChild(tile(\"Largest loss\", l.length ? usd(Math.min.apply(null, l.map(function (t) { return t.pnl; }))) : \"—\", \"\", \"down\"));\n  g.appendChild(tile(\"Avg hold\", hn ? hold(hs / hn) : \"—\", \"per closed trade\"));\n  g.appendChild(tile(\"Avg / trade\", tr.length ? usd(realized / tr.length, true) : \"—\", \"expectancy\", cls(realized)));\n  root.appendChild(g);\n\n  if (rk.length) {\n    var W = 720, H = 150, n = rk.length, vals = rk.map(function (k) { return d.days[k].pnl; }), mx = Math.max.apply(null, vals.concat([1])), mn = Math.min.apply(null, vals.concat([-1])), z = 14 + (H - 28) * mx / (mx - mn), bw = Math.min(40, (W - 40) / n * .7);\n    var ns = \"http://www.w3.org/2000/svg\", svg = D.createElementNS(ns, \"svg\"); svg.setAttribute(\"viewBox\", \"0 0 \" + W + \" \" + H); svg.setAttribute(\"class\", \"pnlbars\");\n    function S(t, a) { var e = D.createElementNS(ns, t); for (var k in a) e.setAttribute(k, a[k]); return e; }\n    svg.appendChild(S(\"line\", { x1: 0, x2: W, y1: z, y2: z, stroke: \"rgba(125,211,252,.25)\", \"stroke-width\": 1 }));\n    rk.forEach(function (k, i) { var v = d.days[k].pnl, x = 20 + (W - 40) * (n === 1 ? .5 : i / (n - 1)), hh = Math.abs(v) / (mx - mn) * (H - 28); svg.appendChild(S(\"rect\", { x: x - bw / 2, y: v >= 0 ? z - hh : z, width: bw, height: Math.max(1, hh), rx: 3, fill: v >= 0 ? \"#4ade80\" : \"#fb7185\", opacity: k === st.sel ? 1 : .8 })); var r = S(\"rect\", { x: x - bw / 2 - 4, y: 0, width: bw + 8, height: H, fill: \"transparent\", style: \"cursor:pointer\" }); r.onclick = function () { st.sel = k; sig = \"\"; render(); }; svg.appendChild(r); });\n    var card = el(\"div\", \"pnlcard\"); card.appendChild(el(\"div\", \"sub\", \"Daily realized P&L\")); card.appendChild(svg); root.appendChild(card);\n  }\n\n  var mk = st.month || today.slice(0, 7), y = +mk.slice(0, 4), m = +mk.slice(5, 7) - 1, first = new Date(y, m, 1), dim = new Date(y, m + 1, 0).getDate(), pad = first.getDay();\n  var cal = el(\"div\", \"pnlcard\"), ch = el(\"div\", \"ch\"), nav = el(\"div\", \"pnlnav\");\n  function mv(dx) { var dt = new Date(y, m + dx, 1); st.month = dt.getFullYear() + \"-\" + (\"0\" + (dt.getMonth() + 1)).slice(-2); sig = \"\"; render(); }\n  var pv = el(\"button\", \"icon\", \"‹\"), nx = el(\"button\", \"icon\", \"›\"); pv.type = nx.type = \"button\"; pv.onclick = function () { mv(-1); }; nx.onclick = function () { mv(1); };\n  var mtot = 0, mn_ = 0; for (var q = 1; q <= dim; q++) { var kk = mk + \"-\" + (\"0\" + q).slice(-2); if (d.days[kk]) { mtot += d.days[kk].pnl; mn_ += d.days[kk].n; } }\n  nav.appendChild(pv); nav.appendChild(el(\"b\", \"\", first.toLocaleDateString(\"en-US\", { month: \"long\", year: \"numeric\" }))); nav.appendChild(nx);\n  ch.appendChild(nav); var mt = el(\"span\", \"pnlmt \" + cls(mtot), usd(mtot, true) + \" · \" + mn_ + \" trades\"); ch.appendChild(mt); cal.appendChild(ch);\n  var grid = el(\"div\", \"calg\"); [\"Sun\", \"Mon\", \"Tue\", \"Wed\", \"Thu\", \"Fri\", \"Sat\", \"Week\"].forEach(function (x) { grid.appendChild(el(\"div\", x === \"Week\" ? \"calh wkh\" : \"calh\", x)); });\n  var wk = 0, cells = 0;\n  function endWeek() { var c = el(\"div\", \"calw \" + (wk ? cls(wk) : \"\"), wk ? cmp(wk) : \"\"); grid.appendChild(c); wk = 0; }\n  for (var i = 0; i < pad; i++) { grid.appendChild(el(\"div\", \"calc off\")); cells++; }\n  for (var dd = 1; dd <= dim; dd++) {\n    var k = mk + \"-\" + (\"0\" + dd).slice(-2), dy = d.days[k], c = el(\"div\", \"calc\" + (dy ? (dy.pnl > 0 ? \" g\" : dy.pnl < 0 ? \" r\" : \"\") : \"\") + (k === today ? \" today\" : \"\") + (k === st.sel ? \" sel\" : \"\"));\n    c.appendChild(el(\"span\", \"cd\", dd)); if (dy) { c.appendChild(el(\"b\", \"\", cmp(dy.pnl))); c.appendChild(el(\"small\", \"\", dy.n + (dy.n === 1 ? \" trade\" : \" trades\"))); wk += dy.pnl; c.tabIndex = 0; (function (kk2) { c.onclick = function () { st.sel = kk2; sig = \"\"; render(); }; })(k); }\n    grid.appendChild(c); cells++; if (cells % 7 === 0) endWeek();\n  }\n  if (cells % 7) { while (cells % 7) { grid.appendChild(el(\"div\", \"calc off\")); cells++; } endWeek(); }\n  cal.appendChild(grid); root.appendChild(cal);\n\n  var sel = st.sel || (d.days[today] ? today : keys[keys.length - 1]);\n  if (sel) {\n    var dc = el(\"div\", \"pnlcard\"), dh = el(\"div\", \"ch\"), dy2 = d.days[sel];\n    dh.appendChild(el(\"h2\", \"\", new Date(sel + \"T12:00:00\").toLocaleDateString(\"en-US\", { weekday: \"long\", month: \"short\", day: \"numeric\" })));\n    if (dy2) dh.appendChild(el(\"span\", \"pnlmt \" + cls(dy2.pnl), usd(dy2.pnl, true) + \" · \" + dy2.w + \"W/\" + dy2.l + \"L\")); dc.appendChild(dh);\n    if (!dy2) dc.appendChild(el(\"p\", \"empty\", \"No closed trades this day.\"));\n    else { var tl = el(\"div\", \"tlist\"); dy2.list.slice().sort(function (a, b) { return b.closedTs - a.closedTs; }).forEach(function (t) { var r = el(\"div\", \"trow\"), tp = el(\"div\", \"ttop\"), L = el(\"div\", \"tl\"), R = el(\"div\", \"pr\"); var ln = el(\"div\", \"tln\"); ln.appendChild(el(\"b\", \"\", t.symbol)); ln.appendChild(el(\"span\", \"chip\", t.qty + \" sh\")); L.appendChild(ln); L.appendChild(el(\"span\", \"sub\", \"$\" + Number(t.entry).toFixed(2) + \" → $\" + Number(t.exit).toFixed(2) + \" · held \" + hold(t.holdMin) + \" · \" + new Date(t.closedTs).toLocaleTimeString([], { hour: \"numeric\", minute: \"2-digit\" }))); R.appendChild(el(\"b\", cls(t.pnl), usd(t.pnl, true))); R.appendChild(el(\"span\", \"sub \" + cls(t.pnl), pc(t.pct))); tp.appendChild(L); tp.appendChild(R); r.appendChild(tp); if (t.why) r.appendChild(el(\"div\", \"twhy\", t.why)); tl.appendChild(r); }); dc.appendChild(tl); }\n    root.appendChild(dc);\n  }\n\n  var tc = el(\"div\", \"pnlcard\"); tc.appendChild(el(\"div\", \"sub\", \"All days\")); var tw = el(\"div\", \"tw\"), tb = el(\"table\");\n  tb.innerHTML = \"<thead><tr><th>Date</th><th>Trades</th><th>W / L</th><th>Win %</th><th>P&amp;L</th><th>Cumulative</th></tr></thead>\";\n  var body = el(\"tbody\"), cu = 0, rows = keys.map(function (k) { cu += d.days[k].pnl; return [k, d.days[k], cu]; }).reverse();\n  rows.forEach(function (r) { var tr_ = el(\"tr\", \"click\"), x = r[1]; [[r[0], \"\"], [x.n, \"\"], [x.w + \" / \" + x.l, \"\"], [x.n ? (x.w / x.n * 100).toFixed(0) + \"%\" : \"—\", \"\"], [usd(x.pnl, true), cls(x.pnl)], [usd(r[2], true), cls(r[2])]].forEach(function (c) { tr_.appendChild(el(\"td\", c[1], c[0])); }); tr_.onclick = function () { st.sel = r[0]; st.month = r[0].slice(0, 7); sig = \"\"; render(); window.scrollTo(0, 0); }; body.appendChild(tr_); });\n  tb.appendChild(body); tw.appendChild(tb); tc.appendChild(tw); if (!rows.length) tc.appendChild(el(\"p\", \"empty\", \"No closed trades yet.\")); root.appendChild(tc);\n  root.appendChild(el(\"p\", \"sub\", \"Days use US Eastern time. Realized P&L from closed trades; open positions are shown as unrealized until they close.\"));\n}\nfunction tick() { var d = window.__S && window.__S(); if (!d || !d.pnl) return; var s = JSON.stringify([(d.pnl.trades || []).length, d.pnl.summary && d.pnl.summary.realized, ((d.snap && d.snap.positions) || []).map(function (p) { return Math.round((p.pnl || 0)); })]); if (s !== sig) { sig = s; render(); } }\nsetInterval(tick, 2000); setTimeout(tick, 900);\n})();\n</script><script>/* Webull connection hub — paper + live keys, approval, real-time data health */\n(function () {\nvar D = document;\nfunction $(i) { return D.getElementById(i); }\nfunction el(t, c, x) { var e = D.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; return e; }\nfunction S() { try { return window.__S && window.__S(); } catch (e) { return null; } }\nfunction aj(path, body) {\n  var o = { headers: { \"x-tr\": \"1\" } };\n  if (body !== undefined) { o.method = \"POST\"; o.headers[\"content-type\"] = \"application/json\"; o.body = JSON.stringify(body); }\n  return fetch(path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || (\"Error \" + r.status)); return d; }); });\n}\nfunction toast(m, bad) { var t = $(\"toast\"); if (!t) return; t.textContent = m; t.className = \"toast show\" + (bad ? \" bad\" : \"\"); clearTimeout(toast.h); toast.h = setTimeout(function () { t.className = \"toast\"; }, 4500); }\nfunction ago(ts) { if (!ts) return \"never\"; var s = Math.max(0, Math.round((Date.now() - ts) / 1000)); return s < 60 ? s + \"s ago\" : s < 3600 ? Math.round(s / 60) + \"m ago\" : s < 86400 ? Math.round(s / 3600) + \"h ago\" : Math.round(s / 86400) + \"d ago\"; }\nfunction health(s) {\n  if (!s) return { c: \"\", t: \"Webull\", d: \"\" };\n  var m = s.cfg && s.cfg.mode || \"paper\", conn = s.connected && s.connected[m], tok = s.token && s.token[m], ts = s.snap && s.snap.ts, age = ts ? (Date.now() - ts) / 1000 : null, lbl = m === \"live\" ? \"Live\" : \"Paper\";\n  if (!conn) return { c: \"bad\", t: \"Webull · \" + lbl + \" not connected\", d: \"\" };\n  if (tok && tok.status && tok.status !== \"NORMAL\" && tok.status !== \"NOT_REQUIRED\") return { c: \"bad\", t: \"Webull · approve in app\", d: \"\" };\n  if (age === null) return { c: \"\", t: \"Webull · \" + lbl + \" · waiting for data\", d: \"\" };\n  var fresh = age < 90 ? \"on\" : age < 300 ? \"\" : \"bad\";\n  return { c: fresh, t: \"Webull · \" + lbl + \" · \" + ago(ts), d: \"\" };\n}\n/* top bar status chip */\nvar mk = $(\"mkt\"), chip = el(\"button\", \"chip\", \"Webull\"); chip.id = \"wbChip\"; chip.type = \"button\"; chip.style.cursor = \"pointer\"; chip.title = \"Webull connection\";\nif (mk && mk.parentNode) mk.parentNode.insertBefore(chip, mk.nextSibling);\nfunction paint() { var h = health(S()); chip.className = \"chip wbchip\" + (h.c ? \" \" + h.c : \"\"); chip.textContent = h.t; }\nsetInterval(paint, 1000); setTimeout(paint, 600);\n\n/* sheet (reuses the page's shared sheet DOM) */\nvar sh = document.querySelector(\".sheet\");\nfunction openHub() {\n  if (!sh) return; $(\"shT\").textContent = \"Webull connection\"; sh.hidden = false; D.documentElement.classList.add(\"noscroll\"); D.documentElement.classList.remove(\"sideopen\"); sh.dataset.hub = \"1\"; draw(true);\n}\nfunction keyForm(m, onDone) {\n  var f = el(\"div\", \"form\"), k = el(\"input\", \"in\"), s = el(\"input\", \"in\"), msg = el(\"p\", \"sub\");\n  k.type = \"text\"; k.placeholder = \"App Key\"; s.type = \"password\"; s.placeholder = \"App Secret\";\n  [k, s].forEach(function (i) { i.autocomplete = \"off\"; i.autocapitalize = \"off\"; i.spellcheck = false; });\n  var b = el(\"button\", \"go\", \"Save & connect\"); b.type = \"button\";\n  b.onclick = function () {\n    if (!k.value.trim() || !s.value.trim()) { msg.textContent = \"Enter both the App Key and the App Secret.\"; return; }\n    b.disabled = true; msg.textContent = \"Connecting to Webull…\";\n    aj(\"/api/creds\", { mode: m, app_key: k.value.trim(), app_secret: s.value.trim() }).then(function (r) { k.value = \"\"; s.value = \"\"; msg.textContent = r.message || \"Connected.\"; toast(r.message || \"Connected.\"); onDone(); }).catch(function (e) { msg.textContent = e.message; }).then(function () { b.disabled = false; });\n  };\n  f.appendChild(k); f.appendChild(s); f.appendChild(b); f.appendChild(msg); return f;\n}\nfunction acct(m, s) {\n  var conn = s.connected && s.connected[m], tok = s.token && s.token[m], need = conn && tok && tok.status && tok.status !== \"NORMAL\" && tok.status !== \"NOT_REQUIRED\", active = s.cfg.mode === m;\n  var d = el(\"details\", \"conn\"); d.open = !conn || need;\n  var sm = el(\"summary\"), left = el(\"b\", \"\", (m === \"live\" ? \"Live account (real money)\" : \"Paper account (sandbox)\"));\n  var chp = el(\"span\", \"chip\" + (conn && !need ? \" on\" : (need ? \" bad\" : \"\")), conn ? (need ? \"Approve in app\" : \"Connected\" + (active ? \" · in use\" : \"\")) : \"Not connected\");\n  sm.appendChild(left); sm.appendChild(chp); d.appendChild(sm);\n  if (m === \"live\") d.appendChild(el(\"p\", \"note\", \"Live keys trade real money. Keys are encrypted before they're saved and can't be viewed again. Connecting live keys does not switch the bot to live — that stays a separate step in Settings.\"));\n  var p = el(\"p\", \"sub\"); p.appendChild(D.createTextNode(\"Get keys in Webull: Developer Management Center → \" + (m === \"paper\" ? \"Sandbox Trading API (approved within minutes)\" : \"Trading API (approved in 1–2 business days)\") + \" → generate an App Key and Secret. \"));\n  var a = el(\"a\", \"\", \"Webull's steps\"); a.href = \"https://developer.webull.com/apis/docs/authentication/IndividualApplicationAPI/\"; a.target = \"_blank\"; a.rel = \"noopener\"; p.appendChild(a); d.appendChild(p);\n  if (need) {\n    d.appendChild(el(\"p\", \"sub\", \"Webull wants you to approve this connection: Webull app → Menu → Messages → OpenAPI Notifications → Check Now, then enter the SMS code within 5 minutes.\"));\n    var row = el(\"div\", \"row\"), b1 = el(\"button\", \"go\", \"I've approved it\"); b1.type = \"button\";\n    b1.onclick = function () { b1.disabled = true; aj(\"/api/token/check\", { mode: m }).then(function (r) { toast(r.status === \"NORMAL\" ? \"Connected.\" : \"Webull still shows: \" + r.status); return reload(); }).catch(function (e) { toast(e.message, true); }).then(function () { b1.disabled = false; }); };\n    var b2 = el(\"button\", \"btn\", \"Send a new code\"); b2.type = \"button\"; b2.onclick = function () { aj(\"/api/token/start\", { mode: m }).then(function () { toast(\"Webull sent a new code.\"); return reload(); }).catch(function (e) { toast(e.message, true); }); };\n    row.appendChild(b1); row.appendChild(b2); d.appendChild(row);\n  }\n  d.appendChild(el(\"p\", \"sub\", conn ? \"Replace keys:\" : \"Enter keys:\")); d.appendChild(keyForm(m, reload));\n  return d;\n}\nfunction reload() { return aj(\"/api/state\").then(function (st) { try { var b = $(\"refresh\"); if (b) b.click(); } catch (e) {} setTimeout(function () { draw(true); }, 700); }).catch(function () {}); }\nfunction row2(label, val, c) { var r = el(\"div\", \"pbar\"); r.style.gridTemplateColumns = \"150px 1fr\"; r.appendChild(el(\"span\", \"sub\", label)); r.appendChild(el(\"b\", c || \"\", val)); r.firstChild.style.margin = \"0\"; r.lastChild.style.textAlign = \"left\"; return r; }\nvar lastSig = \"\";\nfunction draw(force) {\n  if (!sh || sh.hidden || sh.dataset.hub !== \"1\") { lastSig = \"\"; return; }\n  var s = S(), b = $(\"shB\"); if (!s) return;\n  var sg = JSON.stringify([s.cfg.mode, s.connected, s.token, s.market_open]);\n  if (force !== true && sg === lastSig && b.firstChild) { var ae = $(\"wbAge\"); if (ae) ae.textContent = ago(s.snap && s.snap.ts); return; }\n  lastSig = sg; b.textContent = \"\";\n  var m = s.cfg.mode, ts = s.snap && s.snap.ts, age = ts ? (Date.now() - ts) / 1000 : null, tok = s.token && s.token[m];\n  var h = el(\"div\", \"pnlcard\"); h.style.marginTop = \"0\"; h.style.borderTop = \"0\"; h.style.paddingTop = \"0\";\n  h.appendChild(el(\"div\", \"sub\", \"Real-time health — \" + (m === \"live\" ? \"Live\" : \"Paper\") + \" account in use\"));\n  h.appendChild(row2(\"Connection\", s.connected && s.connected[m] ? \"Connected\" : \"Not connected\", s.connected && s.connected[m] ? \"up\" : \"down\"));\n  h.appendChild(row2(\"Webull approval\", tok && tok.status ? tok.status : \"—\", tok && (tok.status === \"NORMAL\" || tok.status === \"NOT_REQUIRED\") ? \"up\" : \"down\"));\n  var ar = row2(\"Last account sync\", ago(ts), age === null ? \"\" : age < 90 ? \"up\" : age < 300 ? \"\" : \"down\"); ar.lastChild.id = \"wbAge\"; h.appendChild(ar);\n  h.appendChild(row2(\"Market\", s.market_open ? \"Open — bot checks every minute\" : \"Closed\"));\n  var r = el(\"div\", \"row\"); r.style.marginTop = \"8px\";\n  var rb = el(\"button\", \"go\", \"Sync now\"); rb.type = \"button\"; rb.onclick = function () { rb.disabled = true; aj(\"/api/refresh\", {}).then(function () { toast(\"Synced.\"); var x = $(\"refresh\"); return aj(\"/api/state\"); }).then(function () { try { $(\"refresh\").click(); } catch (e) {} }).catch(function (e) { toast(e.message, true); }).then(function () { rb.disabled = false; setTimeout(function () { draw(true); }, 800); }); };\n  var sb = el(\"button\", \"btn\", \"Open settings\"); sb.type = \"button\"; sb.onclick = function () { sh.hidden = true; D.documentElement.classList.remove(\"noscroll\"); var g = $(\"gear\"); if (g) g.click(); };\n  r.appendChild(rb); r.appendChild(sb); h.appendChild(r); b.appendChild(h);\n  var t = el(\"div\", \"pnlcard\"); t.appendChild(el(\"div\", \"sub\", \"Keys\")); t.appendChild(acct(\"paper\", s)); t.appendChild(acct(\"live\", s)); b.appendChild(t);\n  b.appendChild(el(\"p\", \"sub\", \"Next up: streaming (push) quotes straight from Webull, so prices update the moment they move instead of once a minute.\"));\n}\nsetInterval(draw, 1000);\nif (sh) { var shx = $(\"shX\"); function clr() { sh.dataset.hub = \"\"; } if (shx) shx.addEventListener(\"click\", clr); sh.addEventListener(\"click\", function (e) { if (e.target === sh) clr(); }); D.addEventListener(\"keydown\", function (e) { if (e.key === \"Escape\") clr(); }); }\nchip.addEventListener(\"click\", openHub);\n\n/* sidebar entry, right under Refresh account */\nfunction addRow() {\n  var acts = $(\"acts\"); if (!acts) return false; var rows = acts.querySelectorAll(\".actrow\"), after = null;\n  rows.forEach(function (r) { var b = r.querySelector(\"button\"); if (b && b.textContent === \"Refresh account\") after = r; });\n  if (!after) return false;\n  var r = el(\"div\", \"actrow\"); r.innerHTML = '<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"8\" cy=\"15\" r=\"4\"/><path d=\"M11 12l9-9M16 7l3 3M14 9l2 2\"/></svg>';\n  var b = el(\"button\", \"\", \"Webull keys\"); b.type = \"button\"; b.onclick = function () { D.documentElement.classList.remove(\"sideopen\"); openHub(); }; r.appendChild(b); after.parentNode.insertBefore(r, after.nextSibling); return true;\n}\nif (!addRow()) setTimeout(addRow, 400);\n})();\n</script></body></html>";

// Novion Trader with Moonshot 2.8
const HOSTS = { paper: { api: "api.sandbox.webull.com", data: "data-api.sandbox.webull.com" }, live: { api: "api.webull.com", data: "data-api.webull.com" } };
const CLAUDE_MODEL = "claude-sonnet-5-5";
const CF_MODEL = "@cf/openai/gpt-oss-120b";
const REVIEW_CRON = "20 21 * * 1-5";
const DEFAULTS = { mode: "paper", running: true, watchlist: ["SPY", "QQQ", "AAPL", "MSFT", "NVDA", "AMD", "AMZN", "META", "TSLA", "PLTR", "SOFI", "F"], max_trade_usd: 150, max_total_usd: 600, max_positions: 5, max_trades_day: 4, min_confidence: 0.65, stop_loss_pct: 10, take_profit_pct: 25, interval_min: 30, fractional: false, brain: "moonshot", ms_min_price: 0.5, ms_max_price: 5, ms_min_dollar_vol: 500000, ms_min_score: 160, ms_top: 10, sec_email: "", ck_pre: 4, ck_day: 13, ck_post: 4, agent_id: "", agent_name: "", agent_model: "", agent_use: { analysis: true, trade: true, review: true }, sr_on: true, sr_min_spike: 55, sr_autotrade: true, sr_max_day_chg: 80, sr_alert_url: "", sr_any_price: false, scalp: true, sc_stop: 4, sc_target: 8, sc_trail_arm: 4, sc_trail: 2.5, sc_hold_min: 45, sc_flatten: true, ai_mode: "rotate", ai_off: [], runner: "cloud", t3_on: true, t3_n: 3, t3_poll_s: 3, t3_min_gain: 5, t3_max_gain: 10, t3_trail: 1.5, t3_usd: 150, t3_stop: 5, t3_hold_days: 5, no_limits: false, all_in: false, bo_gate: true, bo_burst: 3, bo_near_hod: 0.85, bo_max_chg: 150, runner_trail_frac: 0.25, gainer_study: true };
const SETTLED = ["FILLED", "CANCELLED", "CANCELED", "FAILED", "REJECTED", "EXPIRED"];
const SETTLED_SQL = "('FILLED','CANCELLED','CANCELED','FAILED','REJECTED','EXPIRED')";
const enc = new TextEncoder();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ready = false;
async function ensureSchema(env) {
  if (env.DB.__nvDO) { if (env.DB.__ran) return; env.DB.__ran = true; } else if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS cycles (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, mode TEXT, kind TEXT, status TEXT, engine TEXT, view TEXT, data TEXT, error TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, et_date TEXT, mode TEXT, cycle_id INTEGER, client_order_id TEXT, symbol TEXT, side TEXT, qty REAL, limit_price REAL, ref_price REAL, source TEXT, confidence REAL, reason TEXT, status TEXT, filled_qty REAL, filled_price REAL, error TEXT, updated INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS equity (ts INTEGER, mode TEXT, value REAL, cash REAL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS lessons (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, mode TEXT, text TEXT, active INTEGER DEFAULT 1)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_eq ON equity (mode, ts)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_ord ON orders (mode, id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS ms_picks (id INTEGER PRIMARY KEY AUTOINCREMENT, scan_id INTEGER, et_date TEXT, ts INTEGER, sym TEXT, rank INTEGER, total REAL, human REAL, ai REAL, moon REAL, price REAL, pred_high REAL, pred_low REAL, models TEXT, x TEXT, label INTEGER, max_ret REAL, ret5 REAL, close5 REAL, labeled_ts INTEGER, UNIQUE(et_date, sym))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_msp ON ms_picks (label, ts)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS spikes (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, et_date TEXT, sym TEXT, session TEXT, spike REAL, total REAL, rvol REAL, burst REAL, move5 REAL, chg REAL, type TEXT, price REAL, label INTEGER, max_ret REAL, ret_close REAL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_spk ON spikes (et_date, sym)"),
  ]);
  for (const col of ["min_ret REAL", "rule_ret REAL"]) { try { await env.DB.prepare("ALTER TABLE ms_picks ADD COLUMN " + col).run(); } catch (e) {} }
  ready = true;
}
const prep = (env, sql, a) => env.DB.prepare(sql).bind(...a);
async function all(env, sql, ...a) { return (await prep(env, sql, a).all()).results || []; }
async function one(env, sql, ...a) { return await prep(env, sql, a).first(); }
async function run(env, sql, ...a) { return await prep(env, sql, a).run(); }
async function kget(env, k, d) { const C = env._kc; let v; if (C && C.has(k)) v = C.get(k); else { const r = await one(env, "SELECT v FROM kv WHERE k = ?", k); v = r ? r.v : null; if (C) C.set(k, v); } if (v == null) return d; try { return JSON.parse(v); } catch { return d; } }
async function kset(env, k, v) { const s = JSON.stringify(v); await run(env, "INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, s); if (env._kc) env._kc.set(k, s); }
async function getCfg(env) { const c = { ...DEFAULTS, ...(await kget(env, "cfg", {})) }; const own = !env.NV_UID || String(env.OWNER_ID || "").split(",").map((x) => x.trim()).includes(env.NV_UID); if (c.no_limits === true) { c.max_trade_usd = 1e7; c.max_total_usd = 1e7; c.max_positions = 100; c.max_trades_day = 1000; c.t3_usd = 1e7; } return c; }
function safeJSON(s) { try { return JSON.parse(s || "{}") || {}; } catch { return {}; } }
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...h } });
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const mask = (a) => { a = String(a || ""); return a.length > 4 ? "••" + a.slice(-4) : a; };
const fmt = (n, d = 2) => (n === null || n === undefined || !Number.isFinite(Number(n)) ? "n/a" : Number(n).toFixed(d));
const roundP = (x) => (x >= 1 ? Math.round(x * 100) / 100 : Math.round(x * 10000) / 10000);

// ---- secrets vault and sessions ----
async function vkey(env) { const h = await crypto.subtle.digest("SHA-256", enc.encode("trader-vault:" + env.VAULT_KEY)); return crypto.subtle.importKey("raw", h, "AES-GCM", false, ["encrypt", "decrypt"]); }
async function seal(env, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await vkey(env), enc.encode(JSON.stringify(obj))); return b64(iv) + "." + b64(ct); }
async function unseal(env, s) { if (!s) return null; const p = String(s).split("."); const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(p[0]) }, await vkey(env), unb64(p[1])); return JSON.parse(new TextDecoder().decode(pt)); }
async function getCreds(env, mode) { try { return await unseal(env, await kget(env, "creds:" + mode, "")); } catch { return null; } }
async function getAiKey(env) { try { const v = await unseal(env, await kget(env, "aikey", "")); return v && v.key; } catch { return null; } }
async function sha(s) { const d = await crypto.subtle.digest("SHA-256", enc.encode(s)); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
function timingEq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function hmacS(env, msg) { const k = await crypto.subtle.importKey("raw", enc.encode("trader-session:" + env.VAULT_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return b64(await crypto.subtle.sign("HMAC", k, enc.encode(msg))).replace(/[^A-Za-z0-9]/g, ""); }
async function authed(request, env) {
  const m = /(?:^|;\s*)tr_s=([^;]+)/.exec(request.headers.get("cookie") || "");
  if (!m) return false;
  const p = decodeURIComponent(m[1]).split(".");
  if (p.length !== 2 || !p[0] || Date.now() - Number(p[0]) > 30 * 864e5) return false;
  return timingEq(p[1], await hmacS(env, p[0]));
}

// ---- Webull OpenAPI client (HMAC-SHA1 signing, per Webull's official SDK) ----
const pctEnc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
async function md5U(s) { const d = await crypto.subtle.digest("MD5", enc.encode(s)); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase(); }
async function wb(env, mode, o) {
  const cr = await getCreds(env, mode);
  if (!cr) throw new Error("Webull " + mode + " keys aren't connected yet.");
  const host = HOSTS[mode][o.host || "api"];
  const query = o.query || {};
  const bodyStr = o.body !== undefined ? JSON.stringify(o.body) : null;
  const tok = o.noToken ? null : await kget(env, "token:" + mode, null);
  for (let attempt = 0; attempt < 3; attempt++) {
    const sh = { "x-app-key": cr.key, "x-timestamp": new Date().toISOString().replace(/\.\d{3}Z$/, "Z"), "x-signature-version": "1.0", "x-signature-algorithm": "HMAC-SHA1", "x-signature-nonce": crypto.randomUUID().replace(/-/g, "") };
    const p = { ...sh, host };
    for (const k of Object.keys(query)) p[k] = String(query[k]);
    let s = o.path + "&" + Object.keys(p).sort().map((k) => k + "=" + p[k]).join("&");
    if (bodyStr) s += "&" + (await md5U(bodyStr));
    const key = await crypto.subtle.importKey("raw", enc.encode(cr.secret + "&"), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
    const headers = { ...sh, "x-signature": b64(await crypto.subtle.sign("HMAC", key, enc.encode(pctEnc(s)))), "x-version": "v3" };
    if (bodyStr) headers["content-type"] = "application/json";
    if (o.category) headers["category"] = o.category;
    if (tok && tok.token && tok.status === "NORMAL") headers["x-access-token"] = tok.token;
    const qs = new URLSearchParams(query).toString();
    const r = await fetch("https://" + host + o.path + (qs ? "?" + qs : ""), { method: o.method || "GET", headers, body: bodyStr || undefined });
    const t = await r.text();
    if (r.status === 429 && attempt < 2) { await sleep(2100); continue; }
    let data = null; try { data = t ? JSON.parse(t) : null; } catch {}
    if (!r.ok) {
      const msg = (data && (data.message || data.msg || data.error_msg || data.error_message || data.error)) || t.slice(0, 200) || "HTTP " + r.status;
      const e = new Error("Webull " + r.status + ": " + (typeof msg === "string" ? msg : JSON.stringify(msg)).slice(0, 300)); e.status = r.status; e.body = data; throw e;
    }
    return data;
  }
  throw new Error("Webull kept rate-limiting the request.");
}
function listIn(b) {
  if (Array.isArray(b)) return b;
  if (b && typeof b === "object") for (const k of ["data", "account_list", "accounts", "positions", "items", "holdings", "orders", "list", "result", "snapshots", "bars"]) { const v = b[k]; if (Array.isArray(v)) return v; if (v && typeof v === "object") { const n = listIn(v); if (n.length) return n; } }
  return [];
}
function num(o, keys) { if (!o || typeof o !== "object") return undefined; for (const k of keys) { const v = parseFloat(String(o[k] ?? "")); if (Number.isFinite(v)) return v; } return undefined; }
function deepNum(o, keys, depth = 0) { const v = num(o, keys); if (v !== undefined || depth > 3 || !o || typeof o !== "object") return v; for (const x of Object.values(o)) if (x && typeof x === "object") { const r = deepNum(Array.isArray(x) ? x[0] : x, keys, depth + 1); if (r !== undefined) return r; } return undefined; }
function str(o, keys) { for (const k of keys) { const v = o && o[k]; if (typeof v === "string" && v) return v; if (typeof v === "number") return String(v); } return undefined; }

// ---- account ----
async function accountId(env, mode, force) {
  if (!force) { const a = await kget(env, "acct:" + mode, null); if (a) return a; }
  const d = await wb(env, mode, { path: "/trading/accounts/list" });
  const ids = listIn(d).map((e) => str(e, ["account_id", "accountId", "secAccountId"])).filter(Boolean);
  if (!ids.length) throw new Error("Webull returned no accounts for these keys. Is OpenAPI access approved on this account?");
  await kset(env, "acct:" + mode, ids[0]);
  return ids[0];
}
const EQUITY_KEYS = ["total_net_liquidation_value", "total_asset", "net_liquidation_value", "total_assets", "net_liquidation", "account_value", "total_market_value_and_cash"];
const CASH_KEYS = ["total_cash_balance", "cash_balance", "total_cash", "settled_cash", "cash", "available_cash", "withdrawable_cash"];
const BP_KEYS = ["buying_power", "total_buying_power", "cash_buying_power", "day_buying_power", "overnight_buying_power", "available_buying_power"];
function parsePos(r) {
  const inst = r.instrument || r.ticker || {};
  const symbol = str(r, ["symbol", "ticker_symbol", "instrument_symbol"]) || str(inst, ["symbol"]);
  const qty = num(r, ["quantity", "qty", "position", "total_quantity"]);
  if (!symbol || !qty) return null;
  const last = num(r, ["last_price", "price", "market_price", "close_price"]);
  const cost = num(r, ["cost_price", "avg_cost", "average_cost", "avg_price", "unit_cost", "cost"]);
  let value = num(r, ["market_value", "marketValue"]); if (value === undefined && last !== undefined) value = qty * last;
  let pnl = num(r, ["unrealized_profit_loss", "unrealized_pnl", "unrealized_profit"]); if (pnl === undefined && cost !== undefined && last !== undefined) pnl = (last - cost) * qty;
  return { symbol: symbol.toUpperCase(), qty, last, cost, value, pnl, pnl_pct: cost && last ? (last / cost - 1) * 100 : null };
}
async function snapshotAccount(env, mode, quiet) {
  const id = await accountId(env, mode);
  const bal = await wb(env, mode, { path: "/trading/assets/balances/get", query: { account_id: id, total_asset_currency: "USD" } });
  await sleep(300);
  const pos = await wb(env, mode, { path: "/trading/assets/positions/list", query: { account_id: id } });
  const br = Array.isArray(bal) ? bal[0] || {} : bal || {};
  const positions = listIn(pos).map(parsePos).filter(Boolean);
  const invested = positions.reduce((s, p) => s + (p.value || 0), 0);
  let equity = deepNum(br, EQUITY_KEYS); const cash = deepNum(br, CASH_KEYS); const bp = deepNum(br, BP_KEYS);
  if (equity === undefined && cash !== undefined) equity = cash + invested;
  const snap = { ts: Date.now(), account_id: id, equity: equity ?? null, cash: cash ?? null, buying_power: bp ?? cash ?? null, invested, positions, raw_balance: br };
  await kset(env, "snap:" + mode, snap);
  if (equity !== undefined && (!quiet || snap.ts - Number(await kget(env, "eq:ts", 0)) >= 55000)) { await run(env, "INSERT INTO equity (ts, mode, value, cash) VALUES (?, ?, ?, ?)", snap.ts, mode, equity, cash ?? null); if (quiet) await kset(env, "eq:ts", snap.ts); }
  return snap;
}

// ---- market data ----
async function quotes(env, mode, symbols) {
  const out = {};
  for (let i = 0; i < symbols.length; i += 20) {
    const chunk = symbols.slice(i, i + 20);
    const d = await wb(env, mode, { host: "data", path: "/market-data/stocks/snapshots/list", query: { symbols: chunk.join(","), category: "US_STOCK" } });
    for (const r of listIn(d)) {
      const s = str(r, ["symbol"]); if (!s) continue;
      const price = num(r, ["price", "last_price", "close", "latest_price", "trade_price"]);
      const pc = num(r, ["pre_close", "prev_close", "previous_close", "last_close"]);
      const ratio = num(r, ["change_ratio", "changeRatio", "change_rate"]);
      out[s.toUpperCase()] = { price, change_pct: price && pc ? (price / pc - 1) * 100 : ratio !== undefined ? ratio * 100 : null };
    }
    await sleep(300);
  }
  return out;
}
// Prices for held stocks from the positions list on the trading host. Top 3 falls back to this
// when the market-data host fails (it has returned 522 since Nov 12), so its stops and targets still run.
async function posQuotes(env, mode) {
  const id = await accountId(env, mode);
  const d = await wb(env, mode, { path: "/trading/assets/positions/list", query: { account_id: id } });
  const out = {};
  for (const p of listIn(d).map(parsePos).filter(Boolean)) if (p.last > 0) out[p.symbol] = { price: p.last, change_pct: null, src: "positions" };
  return out;
}
function barTime(b) { const v = b.time ?? b.timestamp ?? b.t ?? b.trade_time ?? b.date; if (typeof v === "number") return v; if (/^\d+$/.test(String(v))) return Number(v); const p = Date.parse(String(v)); return Number.isFinite(p) ? p : 0; }
async function bars(env, mode, symbols) {
  const out = {};
  const d = await wb(env, mode, { host: "data", method: "POST", path: "/market-data/stocks/bars/list", body: { symbols, category: "US_STOCK", timespan: "D", count: "40" } });
  for (const r of listIn(d)) {
    const s = str(r, ["symbol"]); if (!s) continue;
    const S = s.toUpperCase();
    let arr = null; for (const k of ["result", "bars", "data", "list", "items"]) if (Array.isArray(r[k])) { arr = r[k]; break; }
    const rows = arr || (num(r, ["close", "c"]) !== undefined ? [r] : []);
    out[S] = out[S] || [];
    for (const b of rows) { const c = num(b, ["close", "c"]); if (c !== undefined) out[S].push({ t: barTime(b), c }); }
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.t - b.t);
  return out;
}
function indicators(series, q) {
  const c = (series || []).map((b) => b.c);
  const price = (q && q.price) || c[c.length - 1];
  const n = c.length;
  const ret = (k) => (n > k && price ? (price / c[n - 1 - k] - 1) * 100 : null);
  const sma = (k) => (n >= k ? c.slice(-k).reduce((a, b) => a + b, 0) / k : null);
  let rsi = null; if (n >= 15) { let g = 0, l = 0; for (let i = n - 14; i < n; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else l -= d; } rsi = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  let vol = null; if (n >= 21) { const rs = []; for (let i = n - 20; i < n; i++) rs.push(c[i] / c[i - 1] - 1); const m = rs.reduce((a, b) => a + b, 0) / rs.length; vol = Math.sqrt(rs.reduce((a, b) => a + (b - m) * (b - m), 0) / rs.length) * 100; }
  const hi = n >= 20 ? Math.max(...c.slice(-20)) : null;
  return { price, chg1d: q && q.change_pct != null ? q.change_pct : ret(1), ret5: ret(5), ret20: ret(20), sma10: sma(10), sma20: sma(20), rsi14: rsi, vol20: vol, off_high20: hi && price ? (price / hi - 1) * 100 : null };
}

// ---- time ----
function etNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", year: "numeric", month: "2-digit", day: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { wd: p.weekday, mins: Number(p.hour) * 60 + Number(p.minute), date: p.year + "-" + p.month + "-" + p.day };
}
function marketOpen(d) { const e = etNow(d); return !["Sat", "Sun"].includes(e.wd) && e.mins >= 9 * 60 + 35 && e.mins <= 15 * 60 + 50; }

// ---- AI ----
function cfText(r) {
  if (!r) return "";
  if (typeof r === "string") return r;
  if (typeof r.response === "string") return r.response;
  const ch = r.choices && r.choices[0];
  if (ch && ch.message && typeof ch.message.content === "string") return ch.message.content;
  if (Array.isArray(r.output)) return r.output.filter((x) => x.type === "message").map((x) => (x.content || []).map((c) => c.text || "").join("")).join("");
  return "";
}
function jsonFrom(t) { t = String(t || ""); const a = t.indexOf("{"), b = t.lastIndexOf("}"); if (a < 0 || b <= a) return null; try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; } }
async function aiJSON(env, system, user, mt, task) {
  system = (await brainPacket(env).catch(() => "")) + "\n\n" + system;
  const ak = await getAiKey(env);
  let text = "", engine = "", note = "";
  if (task && ak) {
    const cfgA = await getCfg(env);
    if (cfgA.agent_id && (!cfgA.agent_use || cfgA.agent_use[task] !== false)) {
      try {
        const r = await agentRun(env, task, "INSTRUCTIONS\n" + system + "\n\nTASK\n" + user + "\n\nWhen you are done, make your final message the JSON object only.", task === "analysis" ? 240000 : 150000);
        const data = jsonFrom(r.last) || jsonFrom(r.text);
        if (data) return { data, engine: "Your agent " + (cfgA.agent_name || cfgA.agent_id), note: "" };
        note = "Your agent's reply had no readable JSON, so the backup AI answered.";
      } catch (e) { note = "Your agent was unavailable (" + String(e.message).slice(0, 140) + "), so the backup AI answered."; }
    }
  }
  const br = await brainRun(env, system, user, mt, task);
  return { data: br.data, engine: br.engine, note: [note, br.note].filter(Boolean).join(" ") };
}

// ---- cycles ----
async function startCycle(env, c) { return (await run(env, "INSERT INTO cycles (ts, mode, kind, status) VALUES (?, ?, ?, 'running')", c.ts, c.mode, c.kind)).meta.last_row_id; }
async function finishCycle(env, c) { await run(env, "UPDATE cycles SET status = ?, engine = ?, view = ?, data = ?, error = ? WHERE id = ?", c.status, c.engine || "", c.view || "", JSON.stringify({ proposals: c.proposals || [], notes: c.notes || [], stats: c.stats || null, outcomes: c.outcomes || null }), c.error || null, c.id); }
function findOrder(d, coid) {
  let found = null;
  const walk = (x, depth) => { if (found || !x || typeof x !== "object" || depth > 5) return; if (!Array.isArray(x) && x.client_order_id === coid) { found = x; return; } for (const v of Object.values(x)) walk(v, depth + 1); };
  walk(d, 0);
  return found || listIn(d)[0] || d || {};
}
async function refreshOrders(env, mode, limit) {
  const rows = await all(env, "SELECT id, client_order_id, qty FROM orders WHERE mode = ? AND client_order_id IS NOT NULL AND UPPER(COALESCE(status, '')) NOT IN " + SETTLED_SQL + " ORDER BY id DESC LIMIT ?", mode, limit);
  if (!rows.length) return;
  const acct = await accountId(env, mode);
  let dbg = null;
  for (const r of rows) {
    try {
      const d = await wb(env, mode, { path: "/trading/orders/get", query: { account_id: acct, client_order_id: r.client_order_id } });
      const o = findOrder(d, r.client_order_id);
      if (!dbg) dbg = { ts: Date.now(), coid: r.client_order_id, raw: JSON.stringify(d).slice(0, 2500) };
      let st = (str(o, ["status", "order_status", "orderStatus", "state"]) || "").toUpperCase();
      const fq = num(o, ["filled_quantity", "filled_qty", "filledQuantity", "total_filled_quantity"]);
      const fp = num(o, ["filled_price", "avg_filled_price", "average_price", "avg_price", "filled_avg_price", "avgFilledPrice", "filled_average_price"]);
      if (!st && fq > 0 && fq >= Number(r.qty) * 0.999) st = "FILLED";
      if (st) await run(env, "UPDATE orders SET status = ?, filled_qty = COALESCE(?, filled_qty), filled_price = COALESCE(?, filled_price), updated = ? WHERE id = ?", st, fq ?? null, fp && fp > 0 ? fp : null, Date.now(), r.id);
    } catch (e) { if (!dbg) dbg = { ts: Date.now(), coid: r.client_order_id, err: String(e.message).slice(0, 300) }; }
    await sleep(1050);
  }
  if (dbg) await kset(env, "ord:raw", dbg);
  await inferFills(env, mode).catch(() => {});
}
// Webull's order lookup doesn't always report fills back, so work out what filled from the account itself.
async function inferFills(env, mode) {
  const stuck = await all(env, "SELECT id, ts, symbol, side, qty, ref_price, limit_price FROM orders WHERE mode = ? AND UPPER(COALESCE(status, '')) NOT IN " + SETTLED_SQL + " AND ts < ? ORDER BY id", mode, Date.now() - 180000);
  if (!stuck.length) return;
  const snap = await kget(env, "snap:" + mode, null);
  if (!snap || !snap.ts) return;
  const pos = {}; for (const p of snap.positions || []) pos[p.symbol] = p;
  const est = (await kget(env, "estfill", {})) || {}; let changed = false;
  for (const o of stuck) {
    if (snap.ts < o.ts + 60000) continue;
    const p = pos[o.symbol], guess = Number(o.ref_price || o.limit_price) || null;
    let px = null, isEst = false;
    if (o.side === "BUY" && p && p.qty >= o.qty * 0.98 && p.cost > 0) px = p.cost;
    else if (o.side === "SELL" && !p) { px = guess; isEst = true; }
    else if (o.side === "BUY" && !p) { const later = await one(env, "SELECT id FROM orders WHERE mode = ? AND symbol = ? AND side = 'SELL' AND ts > ? LIMIT 1", mode, o.symbol, o.ts); if (later) { px = guess; isEst = true; } }
    if (!px) continue;
    await run(env, "UPDATE orders SET status = 'FILLED', filled_qty = ?, filled_price = ?, updated = ? WHERE id = ?", o.qty, px, Date.now(), o.id);
    if (isEst) { est[o.id] = 1; changed = true; }
  }
  if (changed) await kset(env, "estfill", est);
}
async function placeOrder(env, mode, a, cycleId, etDate) {
  const MAXQ = 190000;
  if (!(a.qty > MAXQ) || Math.floor(a.qty) !== a.qty) return placeOrder1(env, mode, a, cycleId, etDate);
  let left = a.qty, first = null, ok = 0, lastErr = null;
  while (left > 0) {
    const q = Math.min(MAXQ, left);
    const r = await placeOrder1(env, mode, { ...a, qty: q }, cycleId, etDate);
    if (r.status === "REJECTED") lastErr = r.err; else ok++;
    if (!first) first = r; left -= q; await sleep(600);
  }
  return ok ? { status: "SUBMITTED", err: lastErr } : first;
}
async function placeOrder1(env, mode, a, cycleId, etDate) {
  const id = await accountId(env, mode);
  const coid = crypto.randomUUID().replace(/-/g, "");
  const order = { combo_type: "NORMAL", client_order_id: coid, symbol: a.symbol, instrument_type: "EQUITY", market: "US", order_type: "LIMIT", limit_price: String(a.limit), quantity: String(a.qty), support_trading_session: "CORE", side: a.side, time_in_force: "DAY", entrust_type: "QTY" };
  let status = "SUBMITTED", err = null;
  try { await wb(env, mode, { method: "POST", path: "/trading/orders/place", body: { account_id: id, new_orders: [order] }, category: "US_EQUITY" }); }
  catch (e) { status = "REJECTED"; err = e.message; }
  await run(env, "INSERT INTO orders (ts, et_date, mode, cycle_id, client_order_id, symbol, side, qty, limit_price, ref_price, source, confidence, reason, status, error, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    Date.now(), etDate, mode, cycleId, coid, a.symbol, a.side, a.qty, a.limit, a.price, a.source, a.confidence ?? null, String(a.reason || "").slice(0, 600), status, err, Date.now());
  return { status, err };
}
const SYS_TRADE = "You are the decision engine of an automated stock trading bot that manages one small retail account through the Webull API. You may only propose long trades in US stocks and ETFs: no shorting, options, or margin. Code checks every proposal against the owner's hard limits after you, and sells automatically at the stop-loss and take-profit levels. Propose a trade only when the numbers give a clear reason; doing nothing is often the best choice. Use only the data provided and never invent prices, news, or events. Follow the playbook of lessons learned from past results. Reply with JSON only.";
function tradePrompt(cfg, snap, ind, recent, lessons, left, et) {
  const L = [];
  L.push("Time: " + et.date + " " + Math.floor(et.mins / 60) + ":" + String(et.mins % 60).padStart(2, "0") + " ET. Account: " + cfg.mode.toUpperCase() + ".");
  L.push("Hard limits enforced after you: max $" + cfg.max_trade_usd + " per buy, max $" + cfg.max_total_usd + " invested in total, max " + cfg.max_positions + " positions, " + left + " trades left today, minimum confidence " + cfg.min_confidence + ", " + (cfg.fractional ? "fractional shares allowed" : "whole shares only") + ", long only, no selling a stock on the day it was bought. Stop-loss at -" + cfg.stop_loss_pct + "% and take-profit at +" + cfg.take_profit_pct + "% are automatic.");
  L.push("Account: value $" + fmt(snap.equity) + ", buying power $" + fmt(snap.buying_power) + ", invested $" + fmt(snap.invested) + ".");
  L.push("Positions:" + (snap.positions.length ? "" : " none"));
  for (const p of snap.positions) L.push("- " + p.symbol + ": " + p.qty + " sh, avg cost $" + fmt(p.cost) + ", last $" + fmt(p.last) + ", P&L " + fmt(p.pnl_pct, 1) + "%");
  L.push("Market data. Columns: price | 1d % | 5d % | 20d % | SMA10 | SMA20 | RSI14 | 20d daily volatility % | % below 20d high");
  for (const s of Object.keys(ind)) { const i = ind[s]; L.push(s + ": $" + fmt(i.price) + " | " + fmt(i.chg1d, 1) + " | " + fmt(i.ret5, 1) + " | " + fmt(i.ret20, 1) + " | " + fmt(i.sma10) + " | " + fmt(i.sma20) + " | " + fmt(i.rsi14, 0) + " | " + fmt(i.vol20, 1) + " | " + fmt(i.off_high20, 1)); }
  L.push("Recent orders (last 5 days):" + (recent.length ? "" : " none"));
  for (const o of recent) L.push("- " + new Date(o.ts).toISOString().slice(0, 16) + " " + o.side + " " + o.qty + " " + o.symbol + " at " + fmt(o.limit_price) + ": " + o.status + (o.filled_price ? ", filled " + fmt(o.filled_price) : "") + ". Thesis: " + String(o.reason || "").slice(0, 140));
  L.push("Playbook (lessons from past results):" + (lessons.length ? "" : " none yet"));
  for (const l of lessons) L.push("- " + l.text);
  L.push("");
  L.push('Reply with JSON only: {"market_view":"1-2 plain sentences","trades":[{"symbol":"TICKER","side":"BUY or SELL","dollars":number for BUY,"sell_fraction":number 0-1 for SELL,"confidence":number 0-1,"thesis":"why, citing the numbers above","exit_plan":"when you would sell","target_pct":number 3-15 for BUY}]}. Every BUY needs target_pct: the percent gain where you want to take profit; the stop-loss is placed the same distance below entry (1:1), so choose the distance this setup can realistically reach. Any trade that is up 3% or more (up to 10% and beyond) within 1 to 59 minutes of entry is closed automatically to bank the win, so the target matters most after the first hour. At most 3 trades. Buy only symbols listed above; sell only symbols held. An empty trades list is a good answer when nothing is compelling.');
  return L.join("\n");
}
async function tradeCycle(env) {
  const cfg = await getCfg(env); const mode = cfg.mode;
  if (cfg.scalp) { cfg.stop_loss_pct = cfg.sc_stop; cfg.take_profit_pct = cfg.sc_target; }
  const c = { ts: Date.now(), mode, kind: "trade", status: "ok", view: "", proposals: [], notes: [], engine: "" };
  c.id = await startCycle(env, c);
  try {
    if (!(await getCreds(env, mode))) throw new Error("Connect your Webull " + mode + " keys first.");
    const et = etNow(), today = et.date, open = marketOpen();
    if (!open) c.notes.push("The market is closed, so this run was analysis only. No orders were sent.");
    await refreshOrders(env, mode, 10).catch((e) => c.notes.push("Couldn't refresh order statuses: " + e.message));
    const snap = await snapshotAccount(env, mode);
    const held = snap.positions.map((p) => p.symbol);
    const msMode = (cfg.brain || "moonshot") === "moonshot";
    const rank = msMode ? await kget(env, "ms:rank", null) : null, macro = msMode ? (await kget(env, "ms:macro", null)) || {} : {};
    const live = (await kget(env, "ms:live", null)) || {}, liveOk = !!(live.q && Date.now() - live.ts < 20 * 60000);
    const fresh = !!(rank && Date.now() - rank.ts < 20 * 3600e3);
    const topRows = rank ? rank.rows.filter((r) => r.rank <= cfg.ms_top && r.total >= cfg.ms_min_score) : [];
    const topMap = {}; for (const r of (rank ? rank.rows : [])) topMap[r.s] = r;
    const srS = msMode && cfg.sr_on !== false ? await kget(env, "sr:state", null) : null, spikeMap = {};
    if (srS && Date.now() - srS.ts < 15 * 60000) {
      let si = 0;
      for (const r of srS.rows || []) {
        if (!r.pick || Date.now() - r.ts > 15 * 60000) continue; si++;
        const base = topMap[r.s];
        const row = { ...(base || {}), s: r.s, name: r.name, price: r.price, total: r.total, human: r.human, ai: r.ai, moonshot: r.moonshot, hi: r.hi, lo: r.lo, pat: r.pat, sec: base ? base.sec : r.offering ? { dilution: "recent offering" } : null, risk: r.risk || (base && base.risk) || "",
          rank: base && base.rank <= cfg.ms_top ? base.rank : "S" + si, spike: r,
          driver: "VOLUME SPIKE " + r.spike + "/100 (" + r.type + "): " + (r.rvol != null ? r.rvol.toFixed(1) + "x normal volume for this time of day, " : "") + r.burst + "x burst in the last 5 min, " + (r.move5 >= 0 ? "+" : "") + r.move5 + "% in 5 min, " + (r.above ? "above" : "below") + " VWAP $" + fmt(r.vwap, 3) + (r.tv ? ", confirmed by a TradingView alert" : "") + ". " + (r.driver || "") };
        spikeMap[r.s] = row;
      }
      if (si) c.notes.push(si + " live volume-spike pick" + (si > 1 ? "s" : "") + " from Spike Radar joined the candidates: " + Object.keys(spikeMap).join(", ") + ".");
    }
    for (const s in spikeMap) { const i = topRows.findIndex((r) => r.s === s); if (i >= 0) topRows[i] = spikeMap[s]; else topRows.push(spikeMap[s]); }
    if (msMode && !rank && !Object.keys(spikeMap).length) c.notes.push("Moonshot hasn't finished a scan yet, so there are no new buys this run.");
    else if (msMode && rank && !fresh) c.notes.push("Moonshot's ranking is more than 20 hours old, so only live volume-spike picks can be bought this run.");
    const syms = [...new Set([...(msMode ? topRows.map((r) => r.s) : cfg.watchlist), ...held])].slice(0, 40);
    if (msMode && !rank && Object.keys(spikeMap).length) c.notes.push("Moonshot has no full scan yet, but Spike Radar picks can still be bought.");
    let qs = {}, bs = {};
    if (syms.length) { try { qs = await quotes(env, mode, syms); } catch (e) { c.notes.push("Live quotes unavailable" + (msMode ? ", so prices come from the Moonshot scan" : "") + ": " + e.message); } }
    if (!msMode) { try { bs = await bars(env, mode, syms); } catch (e) { c.notes.push("Price history unavailable: " + e.message); } }
    const ind = {};
    for (const s of syms) { const pos = snap.positions.find((p) => p.symbol === s); const i = indicators(bs[s], qs[s] || (pos && pos.last ? { price: pos.last } : null) || (liveOk && live.q[s] ? { price: live.q[s].p, change_pct: live.q[s].day } : null) || (spikeMap[s] ? { price: spikeMap[s].price, change_pct: spikeMap[s].spike.chg } : null) || (topMap[s] ? { price: topMap[s].price } : null)); if (i.price) ind[s] = i; }
    if (!Object.keys(ind).length) { if (msMode && !syms.length) { c.view = "Nothing to trade: no Moonshot pick meets your minimum score of " + cfg.ms_min_score + " in the top " + cfg.ms_top + ", and you hold no positions."; await finishCycle(env, c); return c; } throw new Error("No market data came back from Webull, so the bot didn't trade."); }
    const pending = new Set((await all(env, "SELECT symbol FROM orders WHERE mode = ? AND ts > ? AND UPPER(COALESCE(status, '')) NOT IN " + SETTLED_SQL, mode, Date.now() - 864e5)).map((o) => o.symbol));
    const boughtToday = new Set((await all(env, "SELECT DISTINCT symbol FROM orders WHERE mode = ? AND et_date = ? AND side = 'BUY' AND status != 'REJECTED'", mode, today)).map((o) => o.symbol));
    const tradesToday = (await one(env, "SELECT COUNT(*) n FROM orders WHERE mode = ? AND et_date = ? AND source = 'ai' AND status != 'REJECTED'", mode, today)).n;
    const actions = [];
    for (const p of snap.positions) {
      const price = (ind[p.symbol] && ind[p.symbol].price) || p.last;
      if (!p.cost || !price || pending.has(p.symbol) || (cfg.t3_on && ((await kget(env, "t3:pos", {})) || {})[p.symbol])) continue;
      const pp = (price / p.cost - 1) * 100;
      let why = null;
      { const pl = (await planGet(env, p.symbol)) || { pct: 5, src: "default" }, lb2 = await one(env, "SELECT ts FROM orders WHERE mode = ? AND symbol = ? AND side = 'BUY' ORDER BY id DESC LIMIT 1", mode, p.symbol); why = planWhy(pl, pp, lb2 ? (Date.now() - lb2.ts) / 60000 : 999); }
      if (why) {}
      else if (false) why = "Stop-loss: down " + pp.toFixed(1) + "% from the average cost (your limit is " + cfg.stop_loss_pct + "%).";
      else if (false) why = "Take-profit: up " + pp.toFixed(1) + "% from the average cost (your target is " + cfg.take_profit_pct + "%).";
      if (!why) continue;
      const ref = { symbol: p.symbol, side: "SELL", source: "rule", thesis: why, ok: cfg.scalp || !boughtToday.has(p.symbol), why: !cfg.scalp && boughtToday.has(p.symbol) ? "Bought today, so the sale waits until tomorrow to avoid a day trade." : "" };
      c.proposals.push(ref);
      if (ref.ok) actions.push({ symbol: p.symbol, side: "SELL", qty: p.qty, price, source: "rule", reason: why, ref });
    }
    const exiting = new Set(actions.map((a) => a.symbol));
    const lessons = await all(env, "SELECT text FROM lessons WHERE mode = ? AND active = 1 ORDER BY id", mode);
    const recent = await all(env, "SELECT ts, symbol, side, qty, limit_price, status, filled_price, reason FROM orders WHERE mode = ? AND ts > ? ORDER BY id DESC LIMIT 15", mode, Date.now() - 5 * 864e5);
    let d = null;
    try {
      const ai = await aiJSON(env, AI8_ID + (msMode ? SYS_MOON : SYS_TRADE) + PLAYBOOK + (await gainerNotes(env)), msMode ? moonPrompt(cfg, snap, topRows, ind, recent, lessons, Math.max(0, cfg.max_trades_day - tradesToday), et, macro, fresh || Object.keys(spikeMap).length > 0, rank) : tradePrompt(cfg, snap, ind, recent, lessons, Math.max(0, cfg.max_trades_day - tradesToday), et), undefined, "trade");
      c.engine = ai.engine; d = ai.data;
      if (ai.note) c.notes.push(ai.note);
      if (!d) c.notes.push("The AI's reply couldn't be read, so there were no AI trades this run.");
    } catch (e) { c.notes.push("AI unavailable: " + e.message); }
    d = d || {};
    c.view = String(d.market_view || "").slice(0, 600);
    let invested = snap.invested || 0, cash = Number(snap.buying_power ?? snap.cash ?? 0), count = snap.positions.length, aiCount = 0, aiBuys = 0;
    for (const t of (Array.isArray(d.trades) ? d.trades : []).slice(0, 5)) {
      const v = { symbol: String(t.symbol || "").toUpperCase().trim(), side: String(t.side || "").toUpperCase().trim(), source: "ai", confidence: Number(t.confidence) || 0, thesis: String(t.thesis || "").slice(0, 500), exit_plan: String(t.exit_plan || "").slice(0, 300), target_pct: planPct(t.target_pct, 5), ok: false, why: "" };
      c.proposals.push(v);
      const i = ind[v.symbol], pos = snap.positions.find((p) => p.symbol === v.symbol);
      if (v.side !== "BUY" && v.side !== "SELL") { v.why = "Only buying and selling are allowed."; continue; }
      if (!i || !i.price) { v.why = "There's no current price for " + v.symbol + "."; continue; }
      if (v.confidence < cfg.min_confidence) { v.why = "Confidence " + v.confidence.toFixed(2) + " is under your " + cfg.min_confidence + " minimum."; continue; }
      if (v.side === "SELL" && cfg.t3_on && ((await kget(env, "t3:pos", {})) || {})[v.symbol]) { v.why = "Top 3 is holding " + v.symbol + " for its profit target."; continue; }
      if (pending.has(v.symbol) || exiting.has(v.symbol)) { v.why = "An order for " + v.symbol + " is already working."; continue; }
      if (tradesToday + aiCount >= cfg.max_trades_day) { v.why = "Your limit of " + cfg.max_trades_day + " trades a day is used up."; continue; }
      if (v.side === "BUY") {
        if (msMode) {
          const sp = spikeMap[v.symbol], r = sp || topMap[v.symbol];
          if (!sp && (!r || r.rank > cfg.ms_top || r.total < cfg.ms_min_score)) { v.why = v.symbol + " isn't in Moonshot's top " + cfg.ms_top + " with a score of at least " + cfg.ms_min_score + ", and it isn't a live volume-spike pick."; continue; }
          if (sp && !(sp.total >= cfg.ms_min_score)) { v.why = v.symbol + "'s spike scored only " + sp.total + "/300, under your " + cfg.ms_min_score + " minimum."; continue; }
          if (!fresh && !sp) { v.why = "Moonshot's ranking is stale, so no new buys."; continue; }
          if (!sp && cfg.edge_gate !== false) {
            if (r && r.rank > 5) { v.why = v.symbol + " ranks #" + r.rank + ". In the bot's graded history, picks ranked below 5 have lost money on average, so only the top 5 get bought."; continue; }
            if (r && r.f && Number(r.f.relvol) < 1.5) { v.why = v.symbol + " is trading on only " + fmt(r.f.relvol, 1) + "x normal volume. In the bot's history, picks without heavy volume mostly fade."; continue; }
          }
          if (sp && i.price > sp.price * 1.08) { v.why = v.symbol + " has already run more than 8% past the spike price, so the bot won't chase it."; continue; }
          if (cfg.after_spike_gate !== false && r.ta && r.ta.prev1 >= 80 && !(r.f && r.f.dayRet >= 30)) { v.why = v.symbol + " is the day after a " + Math.round(r.ta.prev1) + "% spike. In 5 years of history, stocks that gained 100%+ in a day closed lower the next day about 7 times in 10, so the bot stays out."; continue; }
          if (cfg.ta_veto === true && r.ta && (r.ta.pats || []).some((p) => TA_BEAR.includes(p))) { v.why = v.symbol + " just confirmed a bearish chart pattern (" + r.ta.pats.filter((p) => TA_BEAR.includes(p)).join(", ") + "), so the bot stays out."; continue; }
          if (r.pat && r.pat.frd > 0.5) { v.why = "First red day after a run-up. Moonshot treats that as a warning, not an entry."; continue; }
          if (r.sec && r.sec.dilution) { v.why = "The company filed for a share offering (" + r.sec.dilution + "), which often pushes the price down."; continue; }
          if ((!sp || !cfg.sr_any_price) && (i.price > cfg.ms_max_price * 1.1 || i.price < cfg.ms_min_price)) { v.why = "The price $" + i.price.toFixed(3) + " is outside your Moonshot range."; continue; }
          if (macro.regime === "Risk-Off" && aiBuys >= 1) { v.why = "The market is Risk-Off, so Moonshot makes at most one new buy per run."; continue; }
        } else if (!cfg.watchlist.includes(v.symbol)) { v.why = v.symbol + " isn't on your watchlist."; continue; }
        if (boughtToday.has(v.symbol)) { v.why = "Already bought " + v.symbol + " today."; continue; }
        const dollars = Math.min(Number(t.dollars) || cfg.max_trade_usd, cfg.max_trade_usd);
        const lim = roundP(i.price * (msMode ? 1.01 : 1.003));
        const qty = cfg.fractional ? Math.floor((dollars / lim) * 10000) / 10000 : Math.floor(dollars / lim);
        if (qty <= 0 || (cfg.fractional && qty * lim < 5)) { v.why = "One share costs about $" + lim.toFixed(2) + ", more than your $" + cfg.max_trade_usd + " per-trade limit."; continue; }
        const cost = qty * lim;
        if (cost > cash) { v.why = "Not enough buying power ($" + cash.toFixed(2) + " left)."; continue; }
        if (invested + cost > cfg.max_total_usd) { v.why = "That would put more than your $" + cfg.max_total_usd + " total limit to work."; continue; }
        if (!pos && count >= cfg.max_positions) { v.why = "You already hold your maximum of " + cfg.max_positions + " positions."; continue; }
        invested += cost; cash -= cost; if (!pos) count++; aiCount++; aiBuys++;
        v.ok = true;
        await planSet(env, v.symbol, v.target_pct, "AI chose");
        actions.push({ symbol: v.symbol, side: "BUY", qty, price: i.price, limit: lim, source: "ai", confidence: v.confidence, reason: v.thesis, ref: v });
      } else {
        if (!pos) { v.why = "You don't hold " + v.symbol + ", and short selling is off."; continue; }
        if (!cfg.scalp && boughtToday.has(v.symbol)) { v.why = "Bought today, so it can't be sold until tomorrow (avoids a day trade)."; continue; }
        const frac = Math.max(0, Math.min(1, Number(t.sell_fraction) || 1));
        const qty = frac >= 0.999 ? pos.qty : cfg.fractional ? Math.floor(pos.qty * frac * 10000) / 10000 : Math.floor(pos.qty * frac);
        if (qty <= 0) { v.why = "Selling that share of the position rounds down to zero shares."; continue; }
        aiCount++; v.ok = true;
        actions.push({ symbol: v.symbol, side: "SELL", qty, price: i.price, source: "ai", confidence: v.confidence, reason: v.thesis, ref: v });
      }
    }
    for (const a of actions) {
      if (!a.limit) a.limit = roundP(a.side === "BUY" ? a.price * (msMode ? 1.01 : 1.003) : a.price * (msMode ? 0.99 : 0.997));
      a.ref.qty = a.qty; a.ref.limit = a.limit;
      if (!open) { a.ref.sent = false; a.ref.why = "The market is closed, so nothing was sent."; continue; }
      const r = await placeOrder(env, mode, a, c.id, today);
      a.ref.sent = true; a.ref.order_status = r.status; a.ref.order_error = r.err;
      if (r.status === "REJECTED") c.notes.push("Webull rejected the " + a.side.toLowerCase() + " order for " + a.symbol + ": " + r.err);
      await sleep(1100);
    }
  } catch (e) { c.status = "error"; c.error = e.message; }
  await finishCycle(env, c);
  return c;
}
async function reviewCycle(env) {
  const cfg = await getCfg(env); const mode = cfg.mode;
  const c = { ts: Date.now(), mode, kind: "review", status: "ok", view: "", engine: "", proposals: [], notes: [] };
  c.id = await startCycle(env, c);
  try {
    if (!(await getCreds(env, mode))) throw new Error("Connect your Webull " + mode + " keys first.");
    await refreshOrders(env, mode, 15).catch((e) => c.notes.push("Couldn't refresh order statuses: " + e.message));
    const orders = await all(env, "SELECT ts, symbol, side, qty, limit_price, status, filled_price, source, confidence, reason FROM orders WHERE mode = ? AND ts > ? ORDER BY id", mode, Date.now() - 14 * 864e5);
    if (!orders.length) { c.view = "No orders in the last two weeks, so there's nothing to learn from yet. The bot reviews again after the next trading day."; await finishCycle(env, c); return c; }
    const filled = orders.filter((o) => String(o.status).toUpperCase() === "FILLED" && o.filled_price);
    let qs = {};
    if (filled.length) { try { qs = await quotes(env, mode, [...new Set(filled.map((o) => o.symbol))]); } catch (e) { c.notes.push("Couldn't get current prices: " + e.message); } }
    const outcome = (o) => { const now = qs[o.symbol] && qs[o.symbol].price; const move = now && o.filled_price ? (now / o.filled_price - 1) * 100 : null; return { now, move, good: move === null ? null : o.side === "BUY" ? move > 0 : move < 0 }; };
    const good = filled.filter((o) => outcome(o).good).length;
    const eqs = await all(env, "SELECT value FROM equity WHERE mode = ? AND ts > ? ORDER BY ts", mode, Date.now() - 14 * 864e5);
    const eqChange = eqs.length > 1 && eqs[0].value ? (eqs[eqs.length - 1].value / eqs[0].value - 1) * 100 : null;
    c.stats = { orders: orders.length, filled: filled.length, good, equity_change_pct: eqChange };
    c.outcomes = filled.slice(-20).map((o) => ({ symbol: o.symbol, side: o.side, fill: o.filled_price, ...outcome(o) }));
    const lessons = await all(env, "SELECT text FROM lessons WHERE mode = ? AND active = 1 ORDER BY id", mode);
    const L = [];
    L.push("Results from the last 14 days (" + mode + " account). Account value change: " + fmt(eqChange, 2) + "%. " + orders.length + " orders, " + filled.length + " filled, " + good + " of the filled ones have moved the right way since.");
    L.push("Orders:");
    for (const o of orders.slice(-30)) { const oc = o.filled_price ? outcome(o) : null; L.push("- " + new Date(o.ts).toISOString().slice(0, 10) + " " + o.side + " " + o.symbol + " by " + (o.source === "rule" ? "safety rule" : "AI (confidence " + fmt(o.confidence, 2) + ")") + ", status " + o.status + (o.filled_price ? ", filled at $" + fmt(o.filled_price) : "") + (oc && oc.move !== null ? ", price since then " + fmt(oc.move, 1) + "%" : "") + ". Thesis: " + String(o.reason || "").slice(0, 200)); }
    L.push("Current playbook:" + (lessons.length ? "" : " empty"));
    for (const l of lessons) L.push("- " + l.text);
    L.push("");
    L.push('Update the playbook. Keep lessons the results support, drop ones they contradict, and add new ones only when the evidence points that way. The sample is small, so be modest and concrete. Never suggest raising risk limits. Reply with JSON only: {"summary":"2-3 plain sentences on what worked and what did not","lessons":["up to 8 short, specific, imperative lessons"]}');
    const ai = await aiJSON(env, "You are the learning loop of an automated stock trading bot. You study its recent trades and results and keep a short playbook of lessons that guides its future decisions.", L.join("\n"), undefined, "review");
    c.engine = ai.engine;
    if (ai.note) c.notes.push(ai.note);
    if (!ai.data || !Array.isArray(ai.data.lessons)) throw new Error("The AI's review couldn't be read. Try Learn now again.");
    const nl = ai.data.lessons.map((x) => String(x).trim().slice(0, 300)).filter(Boolean).slice(0, 8);
    c.view = String(ai.data.summary || "").slice(0, 800);
    await run(env, "UPDATE lessons SET active = 0 WHERE mode = ?", mode);
    for (const t of nl) await run(env, "INSERT INTO lessons (ts, mode, text, active) VALUES (?, ?, ?, 1)", Date.now(), mode, t);
  } catch (e) { c.status = "error"; c.error = e.message; }
  await finishCycle(env, c);
  return c;
}

// ---- token (2FA) ----
async function tokenStart(env, mode) {
  let conf = null; try { conf = await wb(env, mode, { path: "/openapi/config", noToken: true }); } catch {}
  const needed = !!(conf && (conf.token_check_enabled || (conf.data && conf.data.token_check_enabled)));
  if (!needed) { await kset(env, "token:" + mode, { status: "NOT_REQUIRED", ts: Date.now() }); return { needed: false }; }
  const cur = await kget(env, "token:" + mode, null);
  const d = await wb(env, mode, { method: "POST", path: "/auth/tokens/create", body: cur && cur.token ? { token: cur.token } : {}, noToken: true });
  const t = { token: d.token, status: d.status, expires: d.expires, ts: Date.now() };
  await kset(env, "token:" + mode, t);
  return { needed: true, status: t.status };
}
async function tokenCheck(env, mode) {
  const cur = await kget(env, "token:" + mode, null);
  if (!cur || !cur.token) return { status: cur ? cur.status : "NONE" };
  const d = await wb(env, mode, { method: "POST", path: "/auth/tokens/check", body: { token: cur.token }, noToken: true });
  cur.status = d.status || cur.status; cur.expires = d.expires || cur.expires;
  await kset(env, "token:" + mode, cur);
  return { status: cur.status };
}

// ---- config ----
async function setCfg(env, b) {
  const cfg = await getCfg(env);
  if (typeof b.running === "boolean") cfg.running = b.running;
  if (typeof b.fractional === "boolean") cfg.fractional = b.fractional;
  if (b.watchlist !== undefined) {
    const arr = (Array.isArray(b.watchlist) ? b.watchlist : String(b.watchlist).split(/[\s,]+/)).map((s) => String(s).toUpperCase().trim()).filter((s) => /^[A-Z][A-Z.]{0,9}$/.test(s));
    if (!arr.length) throw new Error("Add at least one symbol to the watchlist.");
    cfg.watchlist = [...new Set(arr)].slice(0, 40);
  }
  const lims = { max_trade_usd: [1, 1e9], max_total_usd: [1, 1e9], max_positions: [1, 1000], max_trades_day: [0, 100000], min_confidence: [0, 1], stop_loss_pct: [0.5, 100], take_profit_pct: [0.5, 10000] };
  for (const k of Object.keys(lims)) {
    if (b[k] === undefined || b[k] === null || b[k] === "") continue;
    const x = Number(b[k]);
    if (!Number.isFinite(x)) throw new Error("Check the value for " + k.replace(/_/g, " ") + ".");
    const v = Math.min(lims[k][1], Math.max(lims[k][0], x));
    cfg[k] = k === "max_positions" || k === "max_trades_day" ? Math.round(v) : v;
  }
  if (cfg.max_total_usd < cfg.max_trade_usd) throw new Error("Max invested in total can't be less than max per trade.");
  if (b.interval_min !== undefined) { if (![15, 30, 60, 120].includes(Number(b.interval_min))) throw new Error("Pick 15, 30, 60, or 120 minutes."); cfg.interval_min = Number(b.interval_min); }
  if (b.mode !== undefined) {
    if (b.mode === "paper") cfg.mode = "paper";
    else if (b.mode === "live") {
      if (b.confirm !== "LIVE") throw new Error("Type LIVE to confirm real-money trading.");
      if (!(await getCreds(env, "live"))) throw new Error("Connect your live Webull keys first.");
      const tk = await kget(env, "token:live", null);
      if (tk && tk.status && tk.status !== "NORMAL" && tk.status !== "NOT_REQUIRED") throw new Error("Approve the live connection in the Webull app first.");
      cfg.mode = "live";
    } else throw new Error("Unknown mode.");
  }
  if (b.brain !== undefined) { if (b.brain !== "moonshot" && b.brain !== "classic") throw new Error("Unknown brain."); cfg.brain = b.brain; }
  const msl = { ms_min_price: [0.01, 50], ms_max_price: [0.1, 100], ms_min_dollar_vol: [10000, 1e9], ms_min_score: [0, 300], ms_top: [1, 30] };
  for (const k of Object.keys(msl)) { if (b[k] === undefined || b[k] === null || b[k] === "") continue; const x = Number(b[k]); if (!Number.isFinite(x)) throw new Error("Check the Moonshot setting " + k.replace(/_/g, " ") + "."); cfg[k] = Math.min(msl[k][1], Math.max(msl[k][0], x)); if (k === "ms_top") cfg[k] = Math.round(cfg[k]); }
  if (cfg.ms_min_price >= cfg.ms_max_price) throw new Error("Moonshot's lowest price has to be below its highest price.");
  if (b.sec_email !== undefined) { const e = String(b.sec_email).trim(); if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error("That email address doesn't look right."); cfg.sec_email = e.slice(0, 120); }
  for (const k of ["sr_on", "sr_autotrade", "sr_any_price"]) if (typeof b[k] === "boolean") cfg[k] = b[k];
  const srl = { sr_min_spike: [20, 100], sr_max_day_chg: [10, 1000] };
  for (const k of Object.keys(srl)) { if (b[k] === undefined || b[k] === null || b[k] === "") continue; const x = Number(b[k]); if (!Number.isFinite(x)) throw new Error("Check the spike setting " + k.replace(/_/g, " ") + "."); cfg[k] = Math.min(srl[k][1], Math.max(srl[k][0], x)); }
  if (b.sr_alert_url !== undefined) { const u = String(b.sr_alert_url).trim(); if (u && !/^https:\/\/[^\s]+$/.test(u)) throw new Error("The alert link has to start with https://"); cfg.sr_alert_url = u.slice(0, 400); }
  for (const k of ["scalp", "sc_flatten", "t3_on", "no_limits", "all_in", "bo_gate", "gainer_study"]) if (typeof b[k] === "boolean") cfg[k] = b[k];
  if (b.no_limits === false) { const sent = { max_trade_usd: 1e7, max_total_usd: 1e7, max_positions: 100, max_trades_day: 1000, t3_usd: 1e7 }; for (const k of Object.keys(sent)) if (cfg[k] === sent[k]) cfg[k] = DEFAULTS[k]; }
  const t3l = { t3_n: [1, 50], t3_usd: [1, 1e9], t3_min_gain: [0.5, 1000], t3_max_gain: [0.5, 10000], t3_trail: [0.2, 100], t3_poll_s: [2, 30], t3_stop: [0, 100], t3_hold_days: [0, 60] };
  for (const k of Object.keys(t3l)) { if (b[k] === undefined || b[k] === null || b[k] === "") continue; const x = Number(b[k]); if (!Number.isFinite(x)) throw new Error("Check the value for " + k.replace(/_/g, " ") + "."); const v = Math.min(t3l[k][1], Math.max(t3l[k][0], x)); cfg[k] = k === "t3_n" || k === "t3_hold_days" ? Math.round(v) : v; }
  if (cfg.t3_max_gain < cfg.t3_min_gain) throw new Error("The most-profit target can't be below the take-profit starting point.");
  const scl = { sc_stop: [0.5, 30], sc_target: [0.5, 200], sc_trail_arm: [0.5, 100], sc_trail: [0.3, 50], sc_hold_min: [2, 390] };
  for (const k of Object.keys(scl)) { if (b[k] === undefined || b[k] === null || b[k] === "") continue; const x = Number(b[k]); if (!Number.isFinite(x)) throw new Error("Check the scalping setting " + k.replace(/_/g, " ") + "."); cfg[k] = Math.min(scl[k][1], Math.max(scl[k][0], x)); }
  if (b.ai_mode !== undefined) { if (!["rotate", "claude_first", "free_only", "claude_only"].includes(b.ai_mode)) throw new Error("Unknown AI mode."); cfg.ai_mode = b.ai_mode; }
  if (Array.isArray(b.ai_off)) cfg.ai_off = b.ai_off.map(String).filter((x) => ENGINES.some((e) => e.id === x));
  if (b.runner !== undefined) { if (b.runner !== "cloud" && b.runner !== "local") throw new Error("Pick cloud or local."); cfg.runner = b.runner; }
  const ckl = { ck_pre: [3, 5], ck_day: [10, 15], ck_post: [3, 5] };
  for (const k of Object.keys(ckl)) { if (b[k] === undefined || b[k] === null || b[k] === "") continue; const x = Math.round(Number(b[k])); if (!Number.isFinite(x)) throw new Error("Check the number of price checks."); cfg[k] = Math.min(ckl[k][1], Math.max(ckl[k][0], x)); }
  await kset(env, "cfg", cfg);
  return cfg;
}

async function pnlStats(env, mode) {
  const est = (await kget(env, "estfill", {})) || {};
  const rows = await all(env, "SELECT id, ts, symbol, side, qty, filled_qty, filled_price, ref_price, limit_price, status, reason FROM orders WHERE mode = ? AND UPPER(COALESCE(status, '')) NOT IN ('REJECTED','FAILED','CANCELLED','CANCELED','EXPIRED') ORDER BY ts, id", mode);
  const lots = {}, trades = [];
  for (const o of rows) {
    const qty = Number(Number(o.filled_qty) > 0 ? o.filled_qty : o.qty) || 0;
    const real = Number(o.filled_price) > 0 && !est[o.id];
    const px = Number(Number(o.filled_price) > 0 ? o.filled_price : (o.ref_price || o.limit_price)) || 0;
    if (!(qty > 0) || !(px > 0)) continue;
    const s = o.symbol;
    if (o.side === "BUY") { (lots[s] = lots[s] || []).push({ qty, px, ts: o.ts, est: !real }); continue; }
    let left = qty; const L = lots[s] || [];
    const why = String(o.reason || "");
    const exitType = /scale-out/i.test(why) ? "Scale-out" : /breakeven/i.test(why) ? "Breakeven stop" : /trailing/i.test(why) ? "Trailing stop" : /time stop/i.test(why) ? "Time stop" : /stop/i.test(why) ? "Stop-loss" : /target|take-profit/i.test(why) ? "Target" : /flat/i.test(why) ? "End of day" : "AI exit";
    while (left > 1e-9 && L.length) {
      const lot = L[0], q = Math.min(left, lot.qty);
      trades.push({ symbol: s, qty: q, entry: lot.px, exit: px, pnl: (px - lot.px) * q, pct: (px / lot.px - 1) * 100, openedTs: lot.ts, closedTs: o.ts, holdMin: Math.max(0, (o.ts - lot.ts) / 60000), est: lot.est || !real, why: why.slice(0, 300), exitType });
      lot.qty -= q; left -= q; if (lot.qty <= 1e-9) L.shift();
    }
  }
  const open = [];
  for (const s of Object.keys(lots)) for (const l of lots[s]) if (l.qty > 1e-9) open.push({ symbol: s, qty: l.qty, entry: l.px, ts: l.ts, est: l.est });
  const n = trades.length, wins = trades.filter((t) => t.pnl > 0).length;
  const summary = n ? { n, wins, losses: n - wins, winRate: (wins / n) * 100, realized: trades.reduce((a, t) => a + t.pnl, 0), best: Math.max(...trades.map((t) => t.pnl)), worst: Math.min(...trades.map((t) => t.pnl)) } : null;
  const gm = new Map(); for (const t of trades) { if (!gm.has(t.exitType)) gm.set(t.exitType, []); gm.get(t.exitType).push(t); }
  const byExit = [...gm.entries()].map(([label, a]) => ({ label, n: a.length, winRate: (a.filter((t) => t.pnl > 0).length / a.length) * 100, avgPct: a.reduce((s, t) => s + t.pct, 0) / a.length, pnl: a.reduce((s, t) => s + t.pnl, 0) })).sort((a, b) => b.n - a.n);
  let acct = null;
  try { const row = await one(env, "SELECT v FROM kv WHERE k = ?", "snap:" + mode); const sn = row && JSON.parse(row.v); if (sn) acct = { dayPl: sn.raw_balance ? (deepNum(sn.raw_balance, ["total_day_profit_loss", "day_profit_loss"]) ?? null) : null, equity: sn.equity ?? null }; } catch (e) {}
  const sk = await one(env, "SELECT COUNT(*) n FROM orders WHERE mode = ? AND UPPER(COALESCE(status, '')) NOT IN " + SETTLED_SQL + " AND ts < ?", mode, Date.now() - 600000);
  return { summary, open, byExit, acct, stuck: (sk && sk.n) || 0, trades: trades.slice(-60).reverse(), anyEst: trades.some((t) => t.est) || open.some((l) => l.est) };
}

// ---- Runner history study: what happened after US stocks gained 100%+ in a day (5 years of daily bars) ----
let rsReady = false;
async function rsEnsure(env) {
  if (rsReady) return;
  await run(env, "CREATE TABLE IF NOT EXISTS runner_events (id INTEGER PRIMARY KEY AUTOINCREMENT, sym TEXT, d TEXT, pc REAL, o REAL, h REAL, l REAL, c REAL, v REAL, relvol REAL, spike REAL, gap REAL, closepos REAL, r1o REAL, r1c REAL, r2c REAL, r3c REAL, r5c REAL, r10c REAL, mx10 REAL, mxday INTEGER, mn10 REAL, fwd INTEGER, UNIQUE(sym, d))");
  rsReady = true;
}
function rsEvents(sym, bars) {
  const out = [], b = bars;
  for (let i = 1; i < b.length; i++) {
    const pc = b[i - 1].c, x = b[i];
    if (!(pc >= 0.05) || x.c / pc - 1 < 1 || x.c * x.v < 50000 || x.t - b[i - 1].t > 8 * 864e5) continue;
    let v20 = 0, n20 = 0; for (let k = Math.max(0, i - 20); k < i; k++) { v20 += b[k].v; n20++; }
    v20 = n20 ? v20 / n20 : 0;
    const f = b.slice(i + 1, i + 11), at = (k) => (f[k - 1] ? Math.round((f[k - 1].c / x.c - 1) * 10000) / 10000 : null);
    let mx = null, md = null, mn = null;
    f.forEach((q, k) => { const up = q.h / x.c - 1, dn = q.l / x.c - 1; if (mx === null || up > mx) { mx = up; md = k + 1; } if (mn === null || dn < mn) mn = dn; });
    out.push([sym, new Date(x.t).toISOString().slice(0, 10), pc, x.o, x.h, x.l, x.c, x.v, v20 > 0 ? Math.round((x.v / v20) * 10) / 10 : null, Math.round((x.c / pc - 1) * 1000) / 1000, Math.round((x.o / pc - 1) * 1000) / 1000, x.h > x.l ? Math.round(((x.c - x.l) / (x.h - x.l)) * 1000) / 1000 : null,
      f[0] ? Math.round((f[0].o / x.c - 1) * 10000) / 10000 : null, at(1), at(2), at(3), at(5), at(10), mx === null ? null : Math.round(mx * 10000) / 10000, md, mn === null ? null : Math.round(mn * 10000) / 10000, f.length]);
  }
  return out;
}
const rsMed = (a) => { const s = a.filter((x) => x != null && Number.isFinite(x)).sort((p, q) => p - q); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
function rsSeg(label, rows) {
  if (rows.length < 15) return null;
  const share = (f) => Math.round((rows.filter(f).length / rows.length) * 100), pc = (x) => (x == null ? "n/a" : (x >= 0 ? "+" : "") + (x * 100).toFixed(1) + "%");
  return "- " + label + " (" + rows.length + " events): next open " + pc(rsMed(rows.map((r) => r.r1o))) + " vs the spike close (gap up " + share((r) => r.r1o > 0) + "% of the time), next-day close lower " + share((r) => r.r1c < 0) + "%, median " + pc(rsMed(rows.map((r) => r.r5c))) + " after 5 days and " + pc(rsMed(rows.map((r) => r.r10c))) + " after 10, down after 10 days " + share((r) => r.r10c < 0) + "%; best high in the next 10 days came on day " + rsMed(rows.map((r) => r.mxday)) + " (median " + pc(rsMed(rows.map((r) => r.mx10))) + "), median worst low " + pc(rsMed(rows.map((r) => r.mn10))) + ".";
}
async function rsKnowledge(env) {
  await rsEnsure(env);
  const tot = await one(env, "SELECT COUNT(*) n, COUNT(DISTINCT sym) s FROM runner_events");
  const rows = await all(env, "SELECT pc, c, relvol, spike, gap, closepos, r1o, r1c, r2c, r3c, r5c, r10c, mx10, mxday, mn10 FROM runner_events WHERE fwd >= 10 AND r10c IS NOT NULL");
  const lines = [];
  lines.push("Runner study: " + (tot ? tot.n : 0) + " days with a gain of 100% or more in one day, across " + (tot ? tot.s : 0) + " US stocks over 5 years of daily data (only stocks still listed, so delisted failures are missing and real results are probably worse).");
  for (const s of [rsSeg("All 100%+ days", rows), rsSeg("Closed in the top third of the day's range", rows.filter((r) => r.closepos != null && r.closepos >= 0.67)), rsSeg("Faded into the close (bottom two thirds)", rows.filter((r) => r.closepos != null && r.closepos < 0.67)), rsSeg("Priced under $1 before the spike", rows.filter((r) => r.pc < 1)), rsSeg("Priced $1 or more before the spike", rows.filter((r) => r.pc >= 1)), rsSeg("Heavy volume (10x+ normal)", rows.filter((r) => r.relvol >= 10)), rsSeg("Gapped up 50%+ at the open", rows.filter((r) => r.gap >= 0.5))]) if (s) lines.push(s);
  try { const ag = await kget(env, "ta:agg", {}); await kset(env, "ta:know", { ts: Date.now(), lines: taLines(ag || {}) }); } catch (e) {}
  await kset(env, "rs:know", { ts: Date.now(), n: tot ? tot.n : 0, lines });
  return lines;
}
async function rsState(env) {
  await rsEnsure(env);
  const st = (await kget(env, "rs:state", null)) || { phase: "new", i: 0 };
  const ev = await one(env, "SELECT COUNT(*) n FROM runner_events");
  const know = await kget(env, "rs:know", null);
  return { phase: st.phase, i: st.i || 0, total: (st.syms || []).length, events: ev ? ev.n : 0, err: st.err || "", lines: (know && know.lines) || [], ta: ((await kget(env, "ta:know", null)) || {}).lines || [] };
}
async function rsTick(env) {
  if (marketOpen()) return;
  const st0 = await kget(env, "rs:state", null);
  if (st0 && !st0.ta) { st0.ta = 1; st0.i = 0; if (st0.phase === "done") st0.phase = "scan"; await kset(env, "rs:state", st0); }
  if (st0 && st0.phase === "done") return;
  if (st0 && st0.pause && Date.now() < st0.pause) return;
  if (Date.now() - Number(await kget(env, "rs:lock", 0)) < 90000) return;
  await kset(env, "rs:lock", Date.now());
  try {
    await rsEnsure(env);
    const st = st0 || { phase: "new", i: 0 };
    if (st.phase === "new") {
      let rows = [];
      try { const j = await msJSON("https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=10000&download=true"); rows = (j && j.data && (j.data.rows || (j.data.table && j.data.table.rows))) || []; } catch (e) { st.err = "Universe download failed: " + String(e.message).slice(0, 120); await kset(env, "rs:state", { ...st, pause: Date.now() + 10 * 60000 }); return; }
      const syms = [];
      for (const r of rows) { const s = String(r.symbol || "").trim().toUpperCase(), px = pnum(r.lastsale); if (/^[A-Z]{1,5}$/.test(s) && px >= 0.05 && px <= 100 && !/warrant|right|unit|preferred|etf|fund|trust|note/i.test(String(r.name || ""))) syms.push(s); }
      if (syms.length < 200) { st.err = "Universe came back too small (" + syms.length + ")"; await kset(env, "rs:state", { ...st, pause: Date.now() + 10 * 60000 }); return; }
      st.syms = syms; st.i = 0; st.phase = "scan"; st.started = Date.now(); st.err = ""; await kset(env, "rs:state", st);
    }
    const batch = st.syms.slice(st.i, st.i + 20);
    if (!batch.length) { st.phase = "done"; await kset(env, "rs:state", st); await rsKnowledge(env).catch(() => {}); return; }
    const taAgg = (await kget(env, "ta:agg", {})) || {}; let taN = 0;
    let fails = 0; const ins = [];
    for (let g = 0; g < batch.length; g += 5) {
      const res = await Promise.all(batch.slice(g, g + 5).map(async (s) => { try { return { s, bars: (await yahooBars(s, "5y")).bars }; } catch (e) { return { s, fail: true }; } }));
      for (const r of res) { if (r.fail) { fails++; continue; } try { for (const te of taEvents(r.bars)) { taAdd(taAgg, te); taN++; } } catch (e) {} for (const ev of rsEvents(r.s, r.bars)) ins.push(env.DB.prepare("INSERT OR IGNORE INTO runner_events (sym, d, pc, o, h, l, c, v, relvol, spike, gap, closepos, r1o, r1c, r2c, r3c, r5c, r10c, mx10, mxday, mn10, fwd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(...ev)); }
    }
    if (ins.length) await env.DB.batch(ins);
    if (fails >= 8) { st.retry = (st.retry || 0) + 1; if (st.retry < 4) { st.err = "Yahoo is limiting requests; waiting a few minutes."; await kset(env, "rs:state", { ...st, pause: Date.now() + 5 * 60000 }); return; } }
    st.retry = 0; st.err = ""; st.i += batch.length;
    if (taN) await kset(env, "ta:agg", taAgg);
    if (st.i >= st.syms.length) st.phase = "done";
    await kset(env, "rs:state", st);
    if (st.phase === "done" || Math.floor(st.i / 100) !== Math.floor((st.i - batch.length) / 100)) await rsKnowledge(env).catch(() => {});
  } finally { await kset(env, "rs:lock", 0); }
}
async function state(env) {
  const cfg = await getCfg(env), mode = cfg.mode;
  const connected = { paper: !!(await kget(env, "creds:paper", "")), live: !!(await kget(env, "creds:live", "")) };
  const token = {}, accounts = {};
  for (const m of ["paper", "live"]) { const t = await kget(env, "token:" + m, null); token[m] = t ? { status: t.status } : null; accounts[m] = await kget(env, "acct:" + m, null); }
  const snap = await kget(env, "snap:" + mode, null); if (snap) delete snap.raw_balance;
  const equity = (await all(env, "SELECT ts t, value v FROM equity WHERE mode = ? ORDER BY ts DESC LIMIT 500", mode)).reverse();
  const cycles = (await all(env, "SELECT id, ts, mode, kind, status, engine, view, data, error FROM cycles ORDER BY id DESC LIMIT 25")).map((c) => ({ ...c, data: safeJSON(c.data) }));
  const orders = await all(env, "SELECT id, ts, symbol, side, qty, limit_price, status, filled_qty, filled_price, source, reason, error FROM orders WHERE mode = ? ORDER BY id DESC LIMIT 60", mode);
  const lessons = await all(env, "SELECT id, ts, text FROM lessons WHERE mode = ? AND active = 1 ORDER BY id", mode);
  const last_review = await one(env, "SELECT ts, view FROM cycles WHERE kind = 'review' AND mode = ? AND status = 'ok' AND view != '' ORDER BY id DESC LIMIT 1", mode);
  const tt = await one(env, "SELECT COUNT(*) n FROM orders WHERE mode = ? AND et_date = ? AND source = 'ai' AND status != 'REJECTED'", mode, etNow().date);
  const has = !!(await kget(env, "aikey", ""));
  const ms = await msState(env), sr = await srStateOut(env), brainS = await brainState(env, !!(await kget(env, "aikey", "")));
  return { plans: await plansFor(env, snap), pnl: await pnlStats(env, mode).catch(() => null), rs: await rsState(env).catch(() => null), sr, agent_last: await kget(env, "agent:last", null), ms, cfg: (cfg.no_limits ? { ...cfg, max_trade_usd: "", max_total_usd: "", max_positions: "", max_trades_day: "", t3_usd: "" } : cfg), connected, token, accounts, snap, equity, cycles, orders, lessons, last_review, trades_today: tt.n, market_open: marketOpen(), has_ai_key: has, ai_engine: (has && cfg.agent_id && cfg.agent_name ? "Your agent " + cfg.agent_name + ", then " : "") + "Novion Brain · " + brainS.avail + " minds (" + (cfg.ai_mode || "rotate").replace("_", " ") + ")" + (brainS.last ? " · last: " + brainS.last : ""), brain: brainS };
}
async function withLock(env, fn) {
  const lock = await kget(env, "lock", 0);
  if (Date.now() - lock < 4 * 60000) return null;
  await kset(env, "lock", Date.now());
  try { return await fn(); } finally { await kset(env, "lock", 0); }
}

// ===================== Moonshot 2.8 (Moonshot Supernova) =====================
const MS_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const MS_N = 60, MS_DEEP = 25;
const clamp01 = (x) => (x > 1 ? 1 : x < 0 || !Number.isFinite(x) ? 0 : x);
const sg = (x, scale) => (Number.isFinite(x) ? 1 / (1 + Math.exp(-x / scale)) : 0.5);
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const sdev = (a) => { if (a.length < 2) return 0; const m = avg(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1)); };
function linSlope(y) { const n = y.length; if (n < 2) return 0; const mx = (n - 1) / 2, my = avg(y); let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (i - mx) * (y[i] - my); b += (i - mx) * (i - mx); } return b ? a / b : 0; }
const pnum = (s) => { const v = parseFloat(String(s == null ? "" : s).replace(/[$,%\s]/g, "")); return Number.isFinite(v) ? v : null; };
const rawv = (v) => (v && typeof v === "object" ? v.raw : v);
function roundObj(o, d) { const p = Math.pow(10, d == null ? 2 : d), r = {}; for (const k in o) r[k] = Number.isFinite(o[k]) ? Math.round(o[k] * p) / p : o[k]; return r; }

const TA_BEAR = ["Head and shoulders", "Double top"];
function taPivots(H, L, w) {
  const hi = [], lo = [];
  for (let i = w; i < H.length - w; i++) {
    let ph = true, pl = true;
    for (let k = 1; k <= w; k++) { if (!(H[i] > H[i - k] && H[i] >= H[i + k])) ph = false; if (!(L[i] < L[i - k] && L[i] <= L[i + k])) pl = false; }
    if (ph) hi.push({ i, p: H[i] }); if (pl) lo.push({ i, p: L[i] });
  }
  return { hi, lo };
}
function taArr(b) {
  const n = b.length, O = b.map((x) => x.o), H = b.map((x) => x.h), L = b.map((x) => x.l), C = b.map((x) => x.c), V = b.map((x) => x.v || 0);
  const ema = (arr, k) => { const out = [], m = 2 / (k + 1); let e = arr[0]; for (let i = 0; i < arr.length; i++) { e = i ? arr[i] * m + e * (1 - m) : arr[0]; out.push(e); } return out; };
  const e12 = ema(C, 12), e26 = ema(C, 26), macd = e12.map((x, i) => x - e26[i]), sig = ema(macd, 9), hist = macd.map((x, i) => x - sig[i]);
  const sma20 = [], sd20 = [], bbw = [], atr = [];
  for (let i = 0; i < n; i++) {
    if (i < 19) { sma20.push(null); sd20.push(null); bbw.push(null); } else { let s = 0; for (let k = i - 19; k <= i; k++) s += C[k]; const m = s / 20; let q = 0; for (let k = i - 19; k <= i; k++) q += (C[k] - m) * (C[k] - m); const sd = Math.sqrt(q / 20); sma20.push(m); sd20.push(sd); bbw.push(m > 0 ? (4 * sd) / m : null); }
    if (i < 14) atr.push(null); else { let s = 0; for (let k = i - 13; k <= i; k++) s += Math.max(H[k] - L[k], Math.abs(H[k] - C[k - 1]), Math.abs(L[k] - C[k - 1])); atr.push(s / 14); }
  }
  return { n, O, H, L, C, V, hist, sma20, sd20, bbw, atr };
}
function taAt(a, pv, i) {
  const { O, H, L, C, V, hist, sma20, sd20, bbw } = a, out = [];
  if (i < 35 || !(C[i] > 0) || !(C[i - 1] > 0)) return out;
  let v20 = 0; for (let k = i - 20; k < i; k++) v20 += V[k]; v20 /= 20;
  const rv = v20 > 0 ? V[i] / v20 : 1;
  const mxH = (x, y) => { let m = -Infinity; for (let k = Math.max(0, x); k <= y; k++) if (H[k] > m) m = H[k]; return m; };
  const mnL = (x, y) => { let m = Infinity; for (let k = Math.max(0, x); k <= y; k++) if (L[k] < m) m = L[k]; return m; };
  const argH = (x, y) => { let m = x; for (let k = x; k <= y; k++) if (H[k] > H[m]) m = k; return m; };
  const argL = (x, y) => { let m = x; for (let k = x; k <= y; k++) if (L[k] < L[m]) m = k; return m; };
  const h20 = mxH(i - 20, i - 1);
  if (C[i] > h20 && C[i - 1] <= h20 && rv >= 2 && C[i] > O[i]) out.push("20-day breakout on volume");
  if (O[i] >= C[i - 1] * 1.05 && C[i] > O[i] && rv >= 2) out.push("Gap and go");
  if (hist[i - 1] <= 0 && hist[i] > 0) out.push("MACD cross up");
  if (bbw[i - 1] != null && bbw[i] != null && sma20[i] != null) {
    let mn = Infinity; for (let k = Math.max(19, i - 100); k < i; k++) if (bbw[k] != null && bbw[k] < mn) mn = bbw[k];
    if (bbw[i - 1] <= mn * 1.25 && C[i] > sma20[i] + 2 * sd20[i] && C[i - 1] <= sma20[i - 1] + 2 * sd20[i - 1] && rv >= 1.3) out.push("Squeeze breakout");
  }
  const hp = pv.hi.filter((p) => p.i <= i - 3 && p.i >= i - 130), lp = pv.lo.filter((p) => p.i <= i - 3 && p.i >= i - 130);
  // Cup and handle
  if (i >= 60 && C[i] >= 0.9 * mxH(i - 60, i)) {
    const s = Math.max(0, i - 90), lr = argH(s, i - 15);
    if (i - lr >= 25) {
      const bt = argL(lr + 5, i - 8), depth = (H[lr] - L[bt]) / H[lr];
      if (depth >= 0.12 && depth <= 0.45 && bt - lr >= 8) {
        const rr = argH(bt, i - 1), sym = (bt - lr) / Math.max(1, rr - lr);
        if (rr - bt >= 8 && sym >= 0.25 && sym <= 0.75 && H[rr] >= 0.9 * H[lr] && H[rr] <= 1.1 * H[lr] && i - rr >= 3 && i - rr <= 20) {
          const hl = mnL(rr + 1, i - 1), hd = (H[rr] - hl) / H[rr];
          if (hd >= 0.02 && hd <= 0.15 && hd <= depth / 2 && C[i] > H[rr] * 0.998 && C[i - 1] <= H[rr] * 1.002) out.push("Cup and handle");
        }
      }
    }
  }
  // Bull flag
  if (i >= 30) {
    const pt = argH(i - 14, i - 3), base = mnL(pt - 8, pt), pole = H[pt] / base - 1;
    if (pole >= 0.25 && i - pt >= 3 && i - pt <= 11) {
      const fl = mnL(pt + 1, i - 1), fh = mxH(pt + 1, i - 1);
      let fv = 0, pvv = 0; for (let k = pt + 1; k < i; k++) fv += V[k]; fv /= Math.max(1, i - pt - 1); for (let k = pt - 8; k <= pt; k++) pvv += V[Math.max(0, k)]; pvv /= 9;
      if ((H[pt] - fl) / (H[pt] - base) <= 0.5 && fv < pvv && C[i] > fh && C[i - 1] <= fh) out.push("Bull flag");
    }
  }
  // Ascending triangle
  { const h2 = hp.filter((p) => p.i >= i - 45), l2 = lp.filter((p) => p.i >= i - 45);
    if (h2.length >= 2 && l2.length >= 2) {
      const a1 = h2[h2.length - 2], b1 = h2[h2.length - 1], R = Math.max(a1.p, b1.p);
      if (Math.abs(a1.p - b1.p) / b1.p <= 0.015 && b1.i - a1.i >= 5 && l2[l2.length - 1].p > l2[l2.length - 2].p * 1.01 && C[i] > R * 1.003 && C[i - 1] <= R * 1.003) out.push("Ascending triangle");
    } }
  // Head and shoulders (bearish) and inverse (bullish)
  if (hp.length >= 3) {
    const h1 = hp[hp.length - 3], h2 = hp[hp.length - 2], h3 = hp[hp.length - 1];
    if (h2.p > h1.p * 1.03 && h2.p > h3.p * 1.03 && Math.abs(h1.p - h3.p) / h2.p <= 0.12 && h3.i - h1.i >= 15 && h3.i - h1.i <= 110) {
      const neck = (mnL(h1.i, h2.i) + mnL(h2.i, h3.i)) / 2;
      if (C[i] < neck && C[i - 1] >= neck && i - h3.i <= 25) out.push("Head and shoulders");
    }
  }
  if (lp.length >= 3) {
    const l1 = lp[lp.length - 3], l2 = lp[lp.length - 2], l3 = lp[lp.length - 1];
    if (l2.p < l1.p * 0.97 && l2.p < l3.p * 0.97 && Math.abs(l1.p - l3.p) / l1.p <= 0.12 && l3.i - l1.i >= 15 && l3.i - l1.i <= 110) {
      const neck = (mxH(l1.i, l2.i) + mxH(l2.i, l3.i)) / 2;
      if (C[i] > neck && C[i - 1] <= neck && i - l3.i <= 25) out.push("Inverse head and shoulders");
    }
  }
  // Double bottom / double top
  if (lp.length >= 2) {
    const a1 = lp[lp.length - 2], b1 = lp[lp.length - 1];
    if (Math.abs(a1.p - b1.p) / b1.p <= 0.03 && b1.i - a1.i >= 7 && b1.i - a1.i <= 60) {
      const pk = mxH(a1.i, b1.i);
      if (pk >= Math.max(a1.p, b1.p) * 1.08 && C[i] > pk && C[i - 1] <= pk && i - b1.i <= 30) out.push("Double bottom");
    }
  }
  if (hp.length >= 2) {
    const a1 = hp[hp.length - 2], b1 = hp[hp.length - 1];
    if (Math.abs(a1.p - b1.p) / b1.p <= 0.03 && b1.i - a1.i >= 7 && b1.i - a1.i <= 60) {
      const tr = mnL(a1.i, b1.i);
      if (tr <= Math.min(a1.p, b1.p) * 0.92 && C[i] < tr && C[i - 1] >= tr && i - b1.i <= 30) out.push("Double top");
    }
  }
  return out;
}
// Every signal in a stock's history with what happened over the next 10 days (for measuring each pattern's real edge).
function taEvents(bars) {
  const n = bars.length; if (n < 70) return [];
  const a = taArr(bars), pv = taPivots(a.H, a.L, 3), last = {}, out = [];
  for (let i = 40; i < n - 10; i++) {
    for (const p of taAt(a, pv, i)) {
      if (last[p] != null && i - last[p] < 10) continue; last[p] = i;
      const c = a.C[i]; let mx = -9, mn = 9; for (let k = 1; k <= 10; k++) { if (a.H[i + k] / c - 1 > mx) mx = a.H[i + k] / c - 1; if (a.L[i + k] / c - 1 < mn) mn = a.L[i + k] / c - 1; }
      let v20 = 0; for (let k = i - 20; k < i; k++) v20 += a.V[k]; v20 /= 20;
      out.push({ p, lo: c < 5, hv: v20 > 0 && a.V[i] / v20 >= 1.5, r5: a.C[i + 5] / c - 1, r10: a.C[i + 10] / c - 1, mx, mn });
    }
  }
  return out;
}
function taAdd(agg, e) {
  const k = e.p + "|" + (e.lo ? "lo" : "hi") + "|" + (e.hv ? "hv" : "qv"), g = agg[k] || (agg[k] = { n: 0, w5: 0, w10: 0, s5: 0, s10: 0, h10: 0, st: 0 });
  g.n++; if (e.r5 > 0) g.w5++; if (e.r10 > 0) g.w10++; g.s5 += e.r5; g.s10 += e.r10; if (e.mx >= 0.1) g.h10++; if (e.mn <= -0.1) g.st++;
}
function taLines(agg) {
  const pats = {}, tot = (f) => { const t = { n: 0, w10: 0, s10: 0, h10: 0, st: 0 }; for (const k in agg) if (f(k)) { const g = agg[k]; t.n += g.n; t.w10 += g.w10; t.s10 += g.s10; t.h10 += g.h10; t.st += g.st; } return t; };
  const names = new Set(Object.keys(agg).map((k) => k.split("|")[0])), rows = [];
  const fmtT = (t) => t.n < 30 ? null : "n=" + t.n + ", up after 10 days " + Math.round((t.w10 / t.n) * 100) + "%, average " + (t.s10 / t.n >= 0 ? "+" : "") + ((t.s10 / t.n) * 100).toFixed(1) + "%, touched +10% " + Math.round((t.h10 / t.n) * 100) + "%, dropped -10% " + Math.round((t.st / t.n) * 100) + "%";
  for (const p of names) {
    const all = tot((k) => k.startsWith(p + "|")), hv = tot((k) => k.startsWith(p + "|") && k.endsWith("|hv")), lo = tot((k) => k.startsWith(p + "|lo|"));
    if (all.n < 30) continue;
    let s = "- " + p + (TA_BEAR.includes(p) ? " (bearish)" : "") + ": " + fmtT(all);
    const h = fmtT(hv); if (h) s += "; on heavy volume (1.5x+): " + h;
    const l = fmtT(lo); if (l) s += "; stocks under $5: " + l;
    rows.push({ s, avg: all.s10 / all.n });
  }
  rows.sort((x, y) => y.avg - x.avg);
  return rows.map((r) => r.s);
}
function taLive(bars) {
  const a = taArr(bars), n = a.n; if (n < 40) return null;
  const pv = taPivots(a.H, a.L, 3), seen = [];
  for (let i = n - 1; i >= n - 3; i--) for (const p of taAt(a, pv, i)) if (!seen.includes(p)) seen.push(p);
  let tv = 0, vv = 0; for (let k = n - 20; k < n; k++) { tv += ((a.H[k] + a.L[k] + a.C[k]) / 3) * a.V[k]; vv += a.V[k]; }
  const vw = vv > 0 ? tv / vv : null, c = a.C[n - 1];
  let mn = Infinity; for (let k = Math.max(19, n - 100); k < n; k++) if (a.bbw[k] != null && a.bbw[k] < mn) mn = a.bbw[k];
  let prev1 = null; try { const lt = etNow(new Date(bars[n - 1].t)).date === etNow().date, pi = lt ? n - 2 : n - 1; if (pi >= 1 && a.C[pi - 1] > 0) prev1 = Math.round((a.C[pi] / a.C[pi - 1] - 1) * 1000) / 10; } catch (e) {}
  return { prev1, pats: seen, macd: Math.round(a.hist[n - 1] * 10000) / 10000, squeeze: a.bbw[n - 1] != null && a.bbw[n - 1] <= mn * 1.25, atrPct: a.atr[n - 1] ? Math.round((a.atr[n - 1] / c) * 1000) / 10 : null, vwap20: vw ? Math.round((c / vw - 1) * 1000) / 10 : null };
}
function taTxt(t) {
  if (!t) return "n/a";
  const o = []; if (t.pats && t.pats.length) o.push("signals: " + t.pats.join(", ")); else o.push("no chart pattern");
  o.push("MACD " + (t.macd > 0 ? "positive" : "negative")); if (t.squeeze) o.push("Bollinger squeeze"); if (t.atrPct != null) o.push("ATR " + t.atrPct + "% of price"); if (t.vwap20 != null) o.push((t.vwap20 >= 0 ? "+" : "") + t.vwap20 + "% vs 20-day VWAP");
  return o.join(", ");
}

function msFeatures(bars) {
  const n = bars.length;
  if (n < 25) return null;
  const C = bars.map((b) => b.c), H = bars.map((b) => b.h), L = bars.map((b) => b.l), V = bars.map((b) => b.v || 0);
  const c = C[n - 1];
  const ret = (k) => (n > k && C[n - 1 - k] ? (c / C[n - 1 - k] - 1) * 100 : null);
  const sma = (k) => (n >= k ? avg(C.slice(-k)) : null);
  let g = 0, l = 0; for (let i = n - 14; i < n; i++) { const d = C[i] - C[i - 1]; if (d > 0) g += d; else l -= d; }
  const rsi = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  const lr = []; for (let i = Math.max(1, n - 20); i < n; i++) lr.push(Math.log(C[i] / C[i - 1]));
  const v20 = avg(V.slice(-21, -1));
  const relvol = v20 > 0 ? V[n - 1] / v20 : 1;
  const dollarVol = avg(C.slice(-20).map((x, i) => x * V[n - 20 + i]));
  let obv = 0; const ob = []; for (let i = n - 20; i < n; i++) { obv += C[i] > C[i - 1] ? V[i] : C[i] < C[i - 1] ? -V[i] : 0; ob.push(obv); }
  let upv = 0, tv = 0; for (let i = n - 20; i < n; i++) { tv += V[i]; if (C[i] > C[i - 1]) upv += V[i]; }
  const hi20 = Math.max(...H.slice(-21, -1)), hi50 = Math.max(...H.slice(-Math.min(51, n), -1));
  const rng = (a, b) => avg(bars.slice(a, b).map((x) => (x.h - x.l) / x.c));
  const contraction = rng(n - 5, n) / Math.max(1e-9, rng(n - 25, n - 5));
  const lows = [Math.min(...L.slice(-5)), Math.min(...L.slice(-10, -5)), Math.min(...L.slice(-15, -10))];
  const sma20 = sma(20), sma50 = sma(50) || sma(Math.min(n, 40));
  let greens = 0; for (let i = n - 2; i > n - 8 && i > 0; i--) { if (C[i] > C[i - 1]) greens++; else break; }
  return {
    c, n, ret5: ret(5), ret20: ret(20), sma20, sma50, sma20prev: n >= 25 ? avg(C.slice(-25, -5)) : sma20, rsi, vol: sdev(lr), relvol, dollarVol,
    obvSlope: v20 > 0 ? linSlope(ob) / v20 : 0, upVol: tv ? upv / tv : 0.5, hi20, hi50, contraction,
    higherLows: (lows[0] > lows[1] ? 0.5 : 0) + (lows[1] > lows[2] ? 0.5 : 0), greensBefore: greens,
    closePos: H[n - 1] > L[n - 1] ? (C[n - 1] - L[n - 1]) / (H[n - 1] - L[n - 1]) : 0.5,
    dayRet: C[n - 2] ? (C[n - 1] / C[n - 2] - 1) * 100 : 0, lowVsPrev: C[n - 2] ? (L[n - 1] / C[n - 2] - 1) * 100 : 0,
  };
}
function msPatterns(f, shortNow, shortAvg) {
  return {
    breakout: f.c > f.hi20 ? clamp01((f.relvol - 1) / 2) * clamp01(0.4 + (f.c / f.hi20 - 1) * 10) : 0,
    vcp: clamp01((0.85 - f.contraction) / 0.45) * (f.c >= f.hi50 * 0.85 ? 1 : 0.3),
    trend: (f.c > f.sma20 ? 0.4 : 0) + (f.sma20 > f.sma50 ? 0.3 : 0) + (f.sma20 > f.sma20prev ? 0.3 : 0),
    frd: f.greensBefore >= 3 && f.ret5 > 25 && f.dayRet < 0 ? clamp01(0.5 + f.ret5 / 100) : 0,
    panic: f.lowVsPrev < -10 && f.closePos > 0.6 && f.relvol >= 2.5 ? clamp01(0.5 + (f.relvol - 2.5) / 5 + (f.closePos - 0.6)) : 0,
    shortSpike: shortNow != null && shortAvg != null && shortAvg > 0 ? clamp01((shortNow / shortAvg - 1.25) / 0.75) * (f.dayRet > -3 ? 1 : 0.4) : 0,
  };
}
function holtF(y, a, b, h) { let lvl = y[0], tr = y[1] - y[0]; for (let i = 1; i < y.length; i++) { const p = lvl; lvl = a * y[i] + (1 - a) * (lvl + tr); tr = b * (lvl - p) + (1 - b) * tr; } return lvl + h * tr; }
function solve3(A, b) {
  const M = A.map((r, i) => r.concat([b[i]]));
  for (let i = 0; i < 3; i++) { let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; const t = M[i]; M[i] = M[p]; M[p] = t; if (Math.abs(M[i][i]) < 1e-12) return null; for (let k = 0; k < 3; k++) if (k !== i) { const fct = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= fct * M[i][j]; } }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
}
function arForecast(r, h) {
  if (r.length < 20) return 0;
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  for (let t = 3; t < r.length; t++) { const x = [r[t - 1], r[t - 2], r[t - 3]]; for (let i = 0; i < 3; i++) { b[i] += x[i] * r[t]; for (let j = 0; j < 3; j++) A[i][j] += x[i] * x[j]; } }
  for (let i = 0; i < 3; i++) A[i][i] += 1e-6;
  const w = solve3(A, b); if (!w) return 0;
  const hist = r.slice(-3); let s = 0;
  for (let k = 0; k < h; k++) { const nx = w[0] * hist[hist.length - 1] + w[1] * hist[hist.length - 2] + w[2] * hist[hist.length - 3]; hist.push(nx); s += nx; }
  return s;
}
function novaShot(bars, errs) {
  const C = bars.map((b) => b.c).slice(-60), y = C.map((x) => Math.log(x)), r = [];
  for (let i = 1; i < y.length; i++) r.push(y[i] - y[i - 1]);
  const cap = (x) => Math.max(-0.5, Math.min(0.5, Number.isFinite(x) ? x : 0));
  const m = { holt: cap(holtF(y, 0.5, 0.2, 5) - y[y.length - 1]), ar: cap(arForecast(r, 5)), drift: cap(avg(r.slice(-20)) * 5 * 0.5) };
  const e = errs || {}, w = {}; let ws = 0;
  for (const k of Object.keys(m)) { w[k] = 1 / ((e[k] || 0.08) + 0.01); ws += w[k]; }
  let blend = 0; for (const k of Object.keys(m)) blend += (m[k] * w[k]) / ws;
  const s5 = sdev(r.slice(-20)) * Math.sqrt(5), c = C[C.length - 1];
  return { models: m, weights: Object.fromEntries(Object.keys(w).map((k) => [k, w[k] / ws])), ret: blend, high: c * Math.exp(blend + 1.28 * s5), low: c * Math.exp(blend - 1.28 * s5), mid: c * Math.exp(blend) };
}
const ML_KEYS = ["bias", "mom5", "mom20", "rsi", "relvol", "contract", "breakout", "vcp", "trend", "frd", "panic", "short", "sent", "catalyst", "regime"];
const ML_PRIOR = { bias: -1.6, mom5: 0.3, mom20: 0.2, rsi: 0.1, relvol: 0.4, contract: -0.2, breakout: 0.6, vcp: 0.4, trend: 0.4, frd: -0.6, panic: 0.3, short: 0.2, sent: 0.4, catalyst: 0.6, regime: 0.2 };
function mlVector(f, p, ex) {
  return { bias: 1, mom5: Math.tanh((f.ret5 || 0) / 20), mom20: Math.tanh((f.ret20 || 0) / 40), rsi: ((f.rsi || 50) - 50) / 50, relvol: Math.tanh(Math.log(Math.max(0.05, f.relvol || 1))), contract: Math.tanh((f.contraction || 1) - 1),
    breakout: p.breakout, vcp: p.vcp, trend: p.trend, frd: p.frd, panic: p.panic, short: p.shortSpike, sent: (ex.sent == null ? 0.5 : ex.sent) - 0.5, catalyst: (ex.catalyst || 0) / 25, regime: ex.regimeVal || 0 };
}
function mlPredict(model, x) { const w = (model && model.w) || ML_PRIOR; let z = 0; for (const k of ML_KEYS) z += (w[k] ?? ML_PRIOR[k]) * (x[k] || 0); return 1 / (1 + Math.exp(-z)); }
function mlTrain(model, samples, epochs) {
  const w = { ...ML_PRIOR, ...((model && model.w) || {}) };
  for (let e = 0; e < (epochs || 30); e++) for (const s of samples) { const p = mlPredict({ w }, s.x); const g = p - s.y; for (const k of ML_KEYS) w[k] -= 0.05 * (g * (s.x[k] || 0) + 0.01 * (w[k] - ML_PRIOR[k])); }
  let hit = 0; for (const s of samples) if ((mlPredict({ w }, s.x) >= 0.5) === !!s.y) hit++;
  return { w, n: samples.length, acc: samples.length ? hit / samples.length : null, ts: Date.now() };
}
function msScore(f, p, ex, model) {
  const regimeVal = ex.regime === "Risk-On" ? 1 : ex.regime === "Risk-Off" ? -1 : 0;
  const sent = ex.sent == null ? 0.5 : clamp01(ex.sent);
  const srS = ex.shortRatio != null ? clamp01((0.65 - ex.shortRatio) / 0.4) : null, dtS = ex.dtc != null ? clamp01((6 - ex.dtc) / 6) : null;
  const human = {
    momentum: 25 * (0.4 * sg(f.ret5, 8) + 0.4 * sg(f.ret20, 20) + 0.2 * (f.c > f.sma20 ? 1 : 0)),
    low_short: srS == null && dtS == null ? 10 : 20 * (srS != null && dtS != null ? 0.6 * srS + 0.4 * dtS : srS != null ? srS : dtS),
    chart: 15 * (0.35 * (f.c > f.sma20 ? 1 : 0) + 0.25 * (f.sma20 > f.sma50 ? 1 : 0) + 0.2 * (f.rsi >= 50 && f.rsi <= 70 ? 1 : f.rsi >= 40 && f.rsi <= 80 ? 0.5 : 0) + 0.2 * f.higherLows),
    media: 15 * (0.5 * clamp01((ex.news7 || 0) / 6) + 0.5 * sent),
    govt: ex.govt == null ? 5 : Math.max(0, Math.min(10, ex.govt)),
    business: ex.sec == null ? 7.5 : Math.max(0, 15 - (ex.sec.dilution ? 6 : 0) - (ex.sec.late ? 4 : 0) - (ex.sec.stale ? 3 : 0)),
  };
  const ai = {
    math: 30 * (0.35 * sg(Math.log(Math.max(0.05, f.relvol)), 0.5) + 0.25 * clamp01(f.dollarVol / 5e6) + 0.2 * f.upVol + 0.2 * sg(f.obvSlope, 0.5)),
    graphical: 25 * clamp01(0.4 * p.breakout + 0.3 * p.vcp + 0.3 * p.trend - 0.3 * p.frd),
    language: 15 * sent,
    flow: 10 * sg(Math.log(Math.max(0.05, f.relvol)), 0.5),
    earnings: ex.earnings == null ? 4 : Math.max(0, Math.min(8, ex.earnings)),
    vcp: 7 * p.vcp,
    regime: regimeVal === 1 ? 5 : regimeVal === 0 ? 3 : 1,
  };
  const x = mlVector(f, p, { ...ex, sent, regimeVal });
  const prob = mlPredict(model, x);
  const moon = {
    supernova: 50 * clamp01(0.3 * p.breakout + 0.2 * p.vcp + 0.2 * p.trend + 0.15 * p.panic + 0.15 * p.shortSpike - 0.4 * p.frd),
    catalyst: Math.max(0, Math.min(25, ex.catalyst || 0)),
    ml: 25 * prob,
  };
  const sum = (o) => Object.values(o).reduce((s, v) => s + v, 0);
  const H = Math.max(1, Math.round(sum(human))), A = Math.max(1, Math.round(sum(ai))), M = Math.max(1, Math.round(sum(moon)));
  return { human: H, ai: A, moonshot: M, total: H + A + M, parts: { human: roundObj(human, 1), ai: roundObj(ai, 1), moon: roundObj(moon, 1) }, prob, x };
}
function autoDriver(f, p) {
  if (p.breakout >= 0.5) return "Breaking above its 20-day high on " + f.relvol.toFixed(1) + "x normal volume.";
  if (p.panic >= 0.5) return "Heavy-volume selloff that reversed into the close.";
  if (p.vcp >= 0.5) return "Price range tightening near its highs, a common setup before a bigger move.";
  if (p.frd >= 0.5) return "First red day after a " + Math.round(f.ret5) + "% run, often a sign the run is fading.";
  if (p.trend >= 0.7) return "Steady uptrend above its 20- and 50-day averages.";
  return "No clear setup; ranked on volume and momentum.";
}
async function msGet(url, accept, ua) { const r = await fetch(url, { headers: { "user-agent": ua || MS_UA, accept: accept || "application/json" } }); if (!r.ok) throw new Error(new URL(url).hostname + " answered " + r.status); return r; }
async function msJSON(url, ua) { return (await msGet(url, "application/json", ua)).json(); }
async function yahooBars(sym, range) {
  const j = await msJSON("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?range=" + (range || "6mo") + "&interval=1d");
  const r = j && j.chart && j.chart.result && j.chart.result[0];
  if (!r || !r.timestamp) return { bars: [], price: null };
  const q = r.indicators.quote[0], out = [];
  for (let i = 0; i < r.timestamp.length; i++) { const c = q.close[i]; if (c == null || !(c > 0)) continue; out.push({ t: r.timestamp[i] * 1000, o: q.open[i] || c, h: q.high[i] || c, l: q.low[i] || c, c, v: q.volume[i] || 0 }); }
  return { bars: out, price: (r.meta && r.meta.regularMarketPrice) || (out.length ? out[out.length - 1].c : null) };
}
async function yahooUniverse(cfg) {
  const out = {};
  for (const id of ["small_cap_gainers", "most_actives", "day_gainers"]) {
    try {
      const j = await msJSON("https://query2.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=" + id + "&count=100");
      const q = (j.finance && j.finance.result && j.finance.result[0] && j.finance.result[0].quotes) || [];
      for (const r of q) { if (r.quoteType && r.quoteType !== "EQUITY") continue; out[r.symbol] = { symbol: r.symbol, name: r.longName || r.shortName || r.symbol, lastsale: rawv(r.regularMarketPrice), volume: rawv(r.regularMarketVolume) || 0, pctchange: rawv(r.regularMarketChangePercent) || 0, marketCap: rawv(r.marketCap) || null, sector: r.sector || "", industry: r.industry || "" }; }
    } catch (e) {}
  }
  return Object.values(out);
}
function finraDates() {
  const e = etNow(), out = [];
  let d = new Date(Date.parse(e.date + "T12:00:00Z"));
  if (e.mins < 18 * 60 + 30) d = new Date(d.getTime() - 864e5);
  while (out.length < 4) { const wd = d.getUTCDay(); if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10).replace(/-/g, "")); d = new Date(d.getTime() - 864e5); }
  return out;
}
const MS_SYS = "You are the language and catalyst analyst inside Moonshot 2.8, a screener for US stocks under $5. For each ticker you get recent headlines with dates, recent SEC filing types, and a few numbers. Score each one honestly: most small stocks have no real catalyst, and promotional or stale news should score low. Never invent news. Reply with JSON only.";
function msStages(cfg) { const s = ["universe", "bars:0", "bars:1", "bars:2", "macro", "news", "shortint"]; if (cfg.sec_email) s.push("secmap", "sec:0", "sec:1", "sec:2"); s.push("ai", "score"); return s; }
async function msStart(env, kind) {
  const cfg = await getCfg(env);
  const scan = { id: Date.now(), kind: kind || "full", et_date: etNow().date, stages: msStages(cfg), idx: 0, status: "running", started: Date.now(), log: [] };
  await kset(env, "ms:scan", scan); await kset(env, "ms:steplock", 0);
  return scan;
}
async function msStep(env) {
  const scan = await kget(env, "ms:scan", null);
  if (!scan || scan.status !== "running") return scan;
  if (Date.now() - (await kget(env, "ms:steplock", 0)) < 300000) return scan;
  await kset(env, "ms:steplock", Date.now());
  const stage = scan.stages[scan.idx], critical = /^(universe|bars|score)/.test(stage);
  try {
    const note = await msRunStage(env, scan, stage);
    scan.log.push(stage + ": " + (note || "done")); scan.idx++; scan.fails = 0;
  } catch (e) {
    scan.log.push(stage + ": " + String((e && e.message) || e).slice(0, 200));
    scan.fails = (scan.fails || 0) + 1;
    if (!critical) { scan.idx++; scan.fails = 0; }
    else if (scan.fails >= 3) { scan.status = "error"; scan.error = stage.split(":")[0] + " step failed: " + String((e && e.message) || e).slice(0, 160); }
  }
  if (scan.status === "running" && scan.idx >= scan.stages.length) { scan.status = "done"; scan.finished = Date.now(); }
  scan.log = scan.log.slice(-30);
  await kset(env, "ms:scan", scan); await kset(env, "ms:steplock", 0);
  return scan;
}
async function msRunStage(env, scan, stage) {
  const cfg = await getCfg(env), name = stage.split(":")[0], k = Number(stage.split(":")[1] || 0);
  if (name === "universe") {
    let rows = [], src = "Nasdaq";
    try { const j = await msJSON("https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=10000&download=true"); rows = (j && j.data && (j.data.rows || (j.data.table && j.data.table.rows))) || []; } catch (e) { rows = []; }
    if (!rows.length) { rows = await yahooUniverse(cfg); src = "Yahoo"; }
    if (!rows.length) throw new Error("Couldn't load the stock list from Nasdaq or Yahoo");
    const bad = /warrant|\bunits?\b|\brights?\b|\bfund\b|\bnotes?\b|preferred|debenture|%/i, c = [];
    for (const r of rows) {
      const s = r.symbol; if (!s || !/^[A-Z]{1,5}$/.test(s) || (s.length === 5 && /[WUR]$/.test(s))) continue;
      const p = pnum(r.lastsale); if (p == null || p < cfg.ms_min_price || p > cfg.ms_max_price) continue;
      const v = pnum(r.volume) || 0; if (p * v < cfg.ms_min_dollar_vol) continue;
      if (bad.test(r.name || "")) continue;
      c.push({ s, name: String(r.name || s).replace(/\s+(Common Stock|Class A Common Stock|Ordinary Shares|American Depositary Shares).*$/i, "").slice(0, 60), sector: r.sector || "", industry: r.industry || "", price: p, dv: p * v, pct: pnum(r.pctchange) || 0 });
    }
    if (!c.length) throw new Error("No stocks matched your Moonshot price and volume filters");
    const rankOf = (key) => { const s = c.map((x, i) => [x[key], i]).sort((a, b) => a[0] - b[0]), r = new Array(c.length); s.forEach((p, j) => { r[p[1]] = c.length > 1 ? j / (c.length - 1) : 0.5; }); return r; };
    const rv = rankOf("dv"), rp = rankOf("pct");
    const srU = await kget(env, "sr:state", null), srHot = new Set(srU && Date.now() - srU.ts < 6 * 3600e3 ? (srU.rows || []).filter((r) => r.spike >= 40).map((r) => r.s) : []);
    c.forEach((x, i) => { x.pre = 0.5 * rv[i] + 0.5 * rp[i] + (srHot.has(x.s) ? 0.5 : 0); });
    c.sort((a, b) => b.pre - a.pre);
    await kset(env, "ms:cands", c.slice(0, MS_N));
    return Math.min(MS_N, c.length) + " of " + c.length + " stocks between $" + cfg.ms_min_price + " and $" + cfg.ms_max_price + " picked from the " + src + " list";
  }
  const cands = await kget(env, "ms:cands", []);
  if (!cands.length) throw new Error("No candidates yet");
  const deep = cands.filter((x) => x.f).slice(0, MS_DEEP);
  if (name === "bars") {
    const errs = await kget(env, "ms:errs", null), part = cands.slice(k * 20, k * 20 + 20); let ok = 0;
    await Promise.all(part.map(async (x) => {
      try { const yb = await yahooBars(x.s, "6mo"); const f = msFeatures(yb.bars); if (!f) { x.skip = "not enough price history"; return; } if (yb.price) x.price = yb.price; x.f = f; x.fc = novaShot(yb.bars, errs); try { x.ta = taLive(yb.bars); } catch (e) {} ok++; }
      catch (e) { x.skip = "no chart data"; }
    }));
    await kset(env, "ms:cands", cands);
    return ok + " of " + part.length + " charts read";
  }
  if (name === "macro") {
    const get = async (sym) => { try { return (await yahooBars(sym, "3mo")).bars.map((b) => b.c); } catch (e) { return []; } };
    const [vix, tnx, dxy, iwm] = await Promise.all(["^VIX", "^TNX", "DX-Y.NYB", "IWM"].map(get));
    const last = (a) => (a.length ? a[a.length - 1] : null);
    const v = last(vix), va = vix.length >= 20 ? avg(vix.slice(-20)) : v;
    const tChg = tnx.length > 20 ? last(tnx) - tnx[tnx.length - 21] : 0, dChg = dxy.length > 20 ? (last(dxy) / dxy[dxy.length - 21] - 1) * 100 : 0;
    const iR20 = iwm.length > 20 ? (last(iwm) / iwm[iwm.length - 21] - 1) * 100 : 0, iS50 = iwm.length ? avg(iwm.slice(-50)) : 0;
    let regime = "Neutral";
    if (v != null && (v >= 25 || (v > va * 1.2 && iR20 < -3))) regime = "Risk-Off";
    else if (v != null && v < 18 && last(iwm) > iS50 && iR20 > 0) regime = "Risk-On";
    else if (tChg > 0.3 && dChg > 1) regime = "Inflationary";
    const macro = { regime, vix: v, vix_avg: va, tnx_chg: tChg, dxy_chg: dChg, iwm_ret20: iR20, ts: Date.now(),
      why: "VIX " + fmt(v, 1) + " (20-day average " + fmt(va, 1) + "), small caps (IWM) " + fmt(iR20, 1) + "% over 20 days, 10-year yield " + (tChg >= 0 ? "up " : "down ") + fmt(Math.abs(tChg), 2) + " points, dollar " + fmt(dChg, 1) + "%." };
    await kset(env, "ms:macro", macro);
    const hist = await kget(env, "ms:short", { date: "", r: {} }), want = new Set(cands.map((x) => x.s));
    let fileDate = null, txt = null;
    for (const ds of finraDates()) { if (ds <= hist.date) break; try { txt = await (await msGet("https://cdn.finra.org/equity/regsho/daily/CNMSshvol" + ds + ".txt", "text/plain")).text(); fileDate = ds; break; } catch (e) {} }
    if (txt) {
      for (const line of txt.split("\n")) { const a = line.indexOf("|"), b = line.indexOf("|", a + 1); if (a < 0 || b < 0) continue; const sym = line.slice(a + 1, b); if (!want.has(sym)) continue; const p = line.split("|"), sv = parseFloat(p[2]), tv = parseFloat(p[4]); if (tv > 0) { const arr = hist.r[sym] || []; arr.push(Math.round((sv / tv) * 1000) / 1000); hist.r[sym] = arr.slice(-10); } }
      hist.date = fileDate;
      const keys = Object.keys(hist.r); if (keys.length > 400) for (const kk of keys.slice(0, keys.length - 400)) delete hist.r[kk];
      await kset(env, "ms:short", hist);
    }
    const model = await kget(env, "ms:model", null);
    for (const x of cands) { if (!x.f) { x.pre2 = -1; continue; } const sh = hist.r[x.s] || []; const p = msPatterns(x.f, sh.length ? sh[sh.length - 1] : null, sh.length > 1 ? avg(sh.slice(0, -1)) : null); x.pre2 = msScore(x.f, p, { regime, shortRatio: sh.length ? avg(sh.slice(-5)) : null }, model).total; }
    cands.sort((a, b) => b.pre2 - a.pre2);
    await kset(env, "ms:cands", cands);
    return "Regime " + regime + (fileDate ? "; short volume from " + fileDate : "; short volume already current");
  }
  if (name === "news") {
    const now = Date.now();
    await Promise.all(deep.map(async (x) => {
      try {
        const j = await msJSON("https://query1.finance.yahoo.com/v1/finance/search?q=" + encodeURIComponent(x.s) + "&newsCount=8&quotesCount=0");
        x.news = (j.news || []).filter((n) => !n.relatedTickers || n.relatedTickers.indexOf(x.s) >= 0).slice(0, 8).map((n) => ({ t: String(n.title || "").slice(0, 160), p: String(n.publisher || "").slice(0, 40), d: (n.providerPublishTime || 0) * 1000, u: /^https?:\/\//.test(n.link || "") ? String(n.link).slice(0, 300) : "" }));
        x.news7 = x.news.filter((n) => now - n.d < 7 * 864e5).length;
      } catch (e) { x.news = x.news || []; x.news7 = x.news7 || 0; }
    }));
    await kset(env, "ms:cands", cands);
    return deep.filter((x) => x.news && x.news.length).length + " of " + deep.length + " tickers have recent news";
  }
  if (name === "shortint") {
    let ok = 0;
    await Promise.all(deep.map(async (x) => {
      try { const j = await msJSON("https://api.nasdaq.com/api/quote/" + encodeURIComponent(x.s) + "/short-interest?assetClass=stocks"); const rows = (j && j.data && j.data.shortInterestTable && j.data.shortInterestTable.rows) || []; if (rows[0]) { x.si = { date: rows[0].settlementDate, interest: pnum(rows[0].interest), dtc: pnum(rows[0].daysToCover), prev: rows[1] ? pnum(rows[1].interest) : null }; ok++; } } catch (e) {}
    }));
    await kset(env, "ms:cands", cands);
    return ok + " of " + deep.length + " short-interest reports read";
  }
  if (name === "secmap") {
    if (Date.now() - (await kget(env, "ms:cikts", 0)) < 7 * 864e5) return "SEC ticker list is current";
    const j = await msJSON("https://www.sec.gov/files/company_tickers.json", "Novion Trader " + cfg.sec_email);
    const m = {}; for (const kk in j) { const e = j[kk]; if (e && e.ticker) m[e.ticker] = e.cik_str; }
    await kset(env, "ms:cik", m); await kset(env, "ms:cikts", Date.now());
    return Object.keys(m).length + " SEC tickers mapped";
  }
  if (name === "sec") {
    const map = await kget(env, "ms:cik", {}), part = deep.slice(k * 9, k * 9 + 9); let ok = 0;
    await Promise.all(part.map(async (x) => {
      const cik = map[x.s]; if (!cik) return;
      try {
        const j = await msJSON("https://data.sec.gov/submissions/CIK" + String(cik).padStart(10, "0") + ".json", "Novion Trader " + cfg.sec_email);
        const rec = (j.filings && j.filings.recent) || {}, F = rec.form || [], D = rec.filingDate || [], I = rec.items || [], now = Date.now();
        let dil = null, late = false, lastP = 9999, form4 = 0; const recent = [];
        for (let i = 0; i < F.length && i < 250; i++) {
          const f = F[i], a = (now - Date.parse(D[i])) / 864e5; if (a > 400) break;
          if (!dil && a <= 60 && /^(S-1|S-3|F-1|F-3|424B)/.test(f)) dil = f + " on " + D[i];
          if (a <= 365 && /^NT 10-[KQ]/.test(f)) late = true;
          if (/^(10-K|10-Q|20-F|40-F|6-K)/.test(f)) lastP = Math.min(lastP, a);
          if (f === "4" && a <= 30) form4++;
          if (a <= 45 && f !== "4" && recent.length < 10) recent.push(f + (I[i] ? " (items " + I[i] + ")" : "") + " " + D[i].slice(5));
        }
        x.sec = { dilution: dil, late, stale: lastP > 140, form4, recent }; ok++;
      } catch (e) {}
    }));
    await kset(env, "ms:cands", cands);
    return ok + " of " + part.length + " SEC filing histories read";
  }
  if (name === "ai") {
    const macro = (await kget(env, "ms:macro", null)) || {};
    const lines = deep.map((x) => x.s + " | " + x.name + " | " + (x.industry || x.sector || "n/a") + " | $" + fmt(x.price, 3) + " | 5-day " + fmt(x.f.ret5, 1) + "% | volume " + fmt(x.f.relvol, 1) + "x normal" + (x.sec ? " | SEC filings last 45 days: " + (x.sec.recent.join(", ") || "none") + (x.sec.form4 ? "; " + x.sec.form4 + " insider Form 4 filings in 30 days" : "") : "") + "\n  Headlines: " + ((x.news || []).slice(0, 6).map((n) => "[" + new Date(n.d).toISOString().slice(5, 10) + "] " + n.t).join(" / ") || "none"));
    const prompt = "Market regime: " + (macro.regime || "unknown") + ". " + (macro.why || "") + "\n\nTickers:\n" + lines.join("\n") + '\n\nReturn JSON only, keyed by ticker, covering every ticker: {"TICK":{"sent":number 0 to 1 for how positive the recent news is (0.5 if none),"govt":number 0 to 10 for how well the business lines up with current US government policy and spending (defense, energy, domestic manufacturing, AI and chips, critical minerals, healthcare),"catalyst":number 0 to 25 for the strength and freshness of a real catalyst (FDA or trial news, contracts, mergers, earnings surprises, big partnerships; 0 if none),"earnings":number 0 to 8 for recent earnings or analyst signals (4 if none),"driver":"one plain sentence: the main reason it could break out, or that there is no clear catalyst","risk":"the biggest risk in a few words"}}';
    const ai = await aiJSON(env, MS_SYS, prompt, 8000, "analysis");
    const d = ai.data || {}; let n = 0;
    const nm = (v, lo, hi, def) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : def; };
    for (const x of deep) { const r = d[x.s]; if (!r || typeof r !== "object") continue; n++; x.llm = { sent: nm(r.sent, 0, 1, 0.5), govt: nm(r.govt, 0, 10, 5), catalyst: nm(r.catalyst, 0, 25, 0), earnings: nm(r.earnings, 0, 8, 4), driver: String(r.driver || "").slice(0, 220), risk: String(r.risk || "").slice(0, 120) }; }
    await kset(env, "ms:cands", cands); await kset(env, "ms:engine", ai.engine);
    if (!n) throw new Error("The AI's reply couldn't be read" + (ai.note ? " (" + ai.note + ")" : ""));
    return n + " of " + deep.length + " tickers analyzed by " + ai.engine;
  }
  if (name === "score") {
    const macro = (await kget(env, "ms:macro", null)) || {}, hist = await kget(env, "ms:short", { r: {} }), model = await kget(env, "ms:model", null), rows = [];
    const srSc = await kget(env, "sr:state", null), srLive = {}; if (srSc && Date.now() - srSc.ts < 30 * 60000) for (const r of srSc.rows || []) if (r.rvol != null) srLive[r.s] = r;
    for (const x of cands) {
      if (!x.f) continue;
      if (srLive[x.s]) x.f.relvol = Math.max(x.f.relvol || 0, srLive[x.s].rvol);
      const sh = hist.r[x.s] || [], L = x.llm || {};
      const p = msPatterns(x.f, sh.length ? sh[sh.length - 1] : null, sh.length > 1 ? avg(sh.slice(0, -1)) : null);
      const shortRatio = sh.length ? avg(sh.slice(-5)) : null;
      const sc = msScore(x.f, p, { sent: L.sent, govt: L.govt, catalyst: L.catalyst, earnings: L.earnings, news7: x.news7 || 0, regime: macro.regime, shortRatio, dtc: x.si ? x.si.dtc : null, sec: x.sec ? { dilution: !!x.sec.dilution, late: x.sec.late, stale: x.sec.stale } : null }, model);
      rows.push({ s: x.s, name: x.name, industry: x.industry, price: x.price, driver: L.driver || autoDriver(x.f, p), risk: L.risk || "", hi: x.fc ? x.fc.high : null, lo: x.fc ? x.fc.low : null, total: sc.total, human: sc.human, ai: sc.ai, moonshot: sc.moonshot, prob: Math.round(sc.prob * 1000) / 1000, parts: sc.parts, pat: roundObj(p, 2),
        f: roundObj({ ret5: x.f.ret5, ret20: x.f.ret20, rsi: x.f.rsi, relvol: x.f.relvol, dollarVol: x.f.dollarVol }, 2), fc: x.fc ? { models: roundObj(x.fc.models, 4), weights: roundObj(x.fc.weights, 3), ret: Math.round(x.fc.ret * 10000) / 10000 } : null,
        news: (x.news || []).slice(0, 5), sec: x.sec || null, si: x.si || null, short: shortRatio, deep: !!x.llm, x: sc.x, ta: x.ta || null });
    }
    if (!rows.length) throw new Error("No stock had enough data to score");
    rows.sort((a, b) => b.total - a.total);
    rows.forEach((r, i) => { r.rank = i + 1; });
    const picks = rows.slice(0, 25).map((r) => ({ scan_id: scan.id, et_date: scan.et_date, ts: Date.now(), sym: r.s, rank: r.rank, total: r.total, human: r.human, ai: r.ai, moon: r.moonshot, price: r.price, hi: r.hi, lo: r.lo, models: r.fc ? JSON.stringify(r.fc.models) : null, x: JSON.stringify(r.x) }));
    await run(env, "INSERT OR IGNORE INTO ms_picks (scan_id, et_date, ts, sym, rank, total, human, ai, moon, price, pred_high, pred_low, models, x) SELECT json_extract(value, '$.scan_id'), json_extract(value, '$.et_date'), json_extract(value, '$.ts'), json_extract(value, '$.sym'), json_extract(value, '$.rank'), json_extract(value, '$.total'), json_extract(value, '$.human'), json_extract(value, '$.ai'), json_extract(value, '$.moon'), json_extract(value, '$.price'), json_extract(value, '$.hi'), json_extract(value, '$.lo'), json_extract(value, '$.models'), json_extract(value, '$.x') FROM json_each(?)", JSON.stringify(picks));
    rows.forEach((r) => { delete r.x; });
    await kset(env, "ms:rank", { scan_id: scan.id, ts: Date.now(), kind: scan.kind, engine: await kget(env, "ms:engine", ""), rows });
    return rows.length + " stocks ranked; #1 is " + rows[0].s + " at " + rows[0].total + "/300";
  }
  return "skipped";
}
async function msLabel(env) {
  const rows = await all(env, "SELECT id, sym, et_date, ts, price, models FROM ms_picks WHERE label IS NULL AND ts < ? ORDER BY id LIMIT 40", Date.now() - 7 * 864e5);
  if (!rows.length) return "nothing to label yet";
  const syms = [...new Set(rows.map((r) => r.sym))].slice(0, 30), bars = {};
  await Promise.all(syms.map(async (s) => { try { bars[s] = (await yahooBars(s, "3mo")).bars; } catch (e) {} }));
  const errs = (await kget(env, "ms:errs", null)) || { holt: 0.08, ar: 0.08, drift: 0.08 }, done = [];
  const cfgL = await getCfg(env), tpR = (Number(cfgL.t3_max_gain) || 10) / 100, slR = Math.max(0, Number(cfgL.t3_stop) || 0) / 100;
  for (const r of rows) {
    const b = bars[r.sym]; if (!b || !r.price) continue;
    // A pick made after the close can only be bought the next trading day, so its own day's bar does not count.
    const afterClose = r.ts && etNow(new Date(r.ts)).mins >= 960;
    const after = b.filter((x) => { const d = new Date(x.t).toISOString().slice(0, 10); return afterClose ? d > r.et_date : d >= r.et_date; }).slice(0, 5);
    if (after.length < 5) continue;
    const maxHigh = Math.max(...after.map((x) => x.h)), close5 = after[4].c;
    // What the sell rule would have done: stop first if both are touched the same day (the cautious reading of daily bars).
    let rule = null;
    for (const x of after) { if (slR > 0 && x.l / r.price - 1 <= -slR) { rule = -slR; break; } if (x.h / r.price - 1 >= tpR) { rule = tpR; break; } }
    if (rule === null) rule = close5 / r.price - 1;
    done.push({ id: r.id, label: maxHigh / r.price - 1 >= 0.1 ? 1 : 0, max_ret: maxHigh / r.price - 1, ret5: close5 / r.price - 1, close5, min_ret: Math.min(...after.map((x) => x.l)) / r.price - 1, rule_ret: rule });
    const m = safeJSON(r.models), actual = Math.log(close5 / r.price);
    for (const kk of Object.keys(errs)) if (m && Number.isFinite(m[kk])) errs[kk] = 0.9 * errs[kk] + 0.1 * Math.abs(m[kk] - actual);
  }
  if (done.length) {
    const sub = (f) => "(SELECT json_extract(value, '$." + f + "') FROM json_each(?1) WHERE json_extract(value, '$.id') = ms_picks.id)";
    await run(env, "UPDATE ms_picks SET label = " + sub("label") + ", max_ret = " + sub("max_ret") + ", ret5 = " + sub("ret5") + ", close5 = " + sub("close5") + ", min_ret = " + sub("min_ret") + ", rule_ret = " + sub("rule_ret") + ", labeled_ts = ?2 WHERE id IN (SELECT json_extract(value, '$.id') FROM json_each(?1))", JSON.stringify(done), Date.now());
    await kset(env, "ms:errs", errs);
    const lab = await all(env, "SELECT x, label FROM ms_picks WHERE label IS NOT NULL ORDER BY id DESC LIMIT 800");
    const samples = lab.map((r) => ({ x: safeJSON(r.x), y: r.label ? 1 : 0 })).filter((s) => s.x && s.x.bias === 1);
    if (samples.length) await kset(env, "ms:model", mlTrain(null, samples, 25));
  }
  return done.length + " picks labeled";
}
async function msTick(env) {
  const scan = await kget(env, "ms:scan", null);
  if (scan && scan.status === "running") {
    if (Date.now() - scan.started > 3 * 3600e3) { scan.status = "error"; scan.error = "The scan took too long and was stopped."; await kset(env, "ms:scan", scan); return false; }
    await msStep(env); return true;
  }
  const e = etNow(); if (e.wd === "Sat" || e.wd === "Sun") return false;
  const lastDate = scan ? scan.et_date : "", startMins = scan ? etNow(new Date(scan.started)).mins : 0;
  if (e.mins >= 7 * 60 + 30 && e.mins < 15 * 60 && lastDate !== e.date) { await msStart(env, "full"); await msStep(env); return true; }
  if (e.mins >= 12 * 60 && e.mins < 13 * 60 && lastDate === e.date && startMins < 12 * 60) { await msStart(env, "midday"); await msStep(env); return true; }
  if (e.mins >= 16 * 60 + 30 && (await kget(env, "ms:labeled", "")) !== e.date) { await kset(env, "ms:labeled", e.date); await msLabel(env).catch(() => {}); await srLabel(env).catch(() => {}); return true; }
  return false;
}
async function msState(env) {
  const scan = await kget(env, "ms:scan", null);
  const t10 = await one(env, "SELECT COUNT(*) n, AVG(label) hit, AVG(ret5) r5, AVG(max_ret) mr, COUNT(rule_ret) rn, AVG(rule_ret) rr FROM ms_picks WHERE label IS NOT NULL AND rank <= 10");
  const pend = await one(env, "SELECT COUNT(*) n, MIN(ts) first FROM ms_picks WHERE label IS NULL");
  const model = await kget(env, "ms:model", null);
  const cfgS = await getCfg(env), eNow = etNow(), ckS = await kget(env, "ms:checks", null);
  return { live: await kget(env, "ms:live", null), checks: ckS && ckS.date === eNow.date ? ckS : null, slots: msSlots(cfgS), now_mins: eNow.mins, weekend: eNow.wd === "Sat" || eNow.wd === "Sun", scan: scan ? { status: scan.status, idx: scan.idx, stages: scan.stages, started: scan.started, finished: scan.finished || null, error: scan.error || null, kind: scan.kind, log: (scan.log || []).slice(-14) } : null,
    rank: await kget(env, "ms:rank", null), macro: await kget(env, "ms:macro", null), model: model ? { n: model.n, acc: model.acc, ts: model.ts } : null, errs: await kget(env, "ms:errs", null), track: { top10: t10, pending: pend } };
}
const SYS_MOON = "You are the trading brain of Moonshot 2.8, an automated bot that trades US stocks under $5 through Webull. Each candidate is ranked by the Moonshot Supernova screen (a 300-point score made of Human, AI and Moonshot scores) and comes with a 5-day price range forecast. Stocks this cheap move fast, spreads are wide and many spikes fade, so be selective: prefer fresh breakouts with real catalysts and strong volume, avoid chasing stocks already up a lot today, and respect the market regime. Code checks every proposal against hard limits after you and handles stop-loss and take-profit. Use only the data given. Your specialty is sudden volume spikes: candidates whose driver starts with VOLUME SPIKE are live spikes caught by Spike Radar in the last few minutes, each with a spike strength out of 100 on top of its 300-point score. Favor green spikes holding above VWAP with strong relative volume and a solid 300-point score; skip selling spikes, spikes already far extended on the day, and anything that has faded back under VWAP. Strategy: this bot hunts massive breakouts and big runners and scalps them for 20% to 30%; speed matters, so favor fresh breakouts that are moving right now on heavy volume, and any gain of 3% to 10% within the first hour of buying is sold immediately, and you set the target and a 1:1 stop for every buy. Technical playbook: a cup and handle, bull flag, ascending triangle, inverse head and shoulders, double bottom, squeeze breakout or gap-and-go only counts when the close breaks the pattern's trigger level on above-average volume (1.5x or more); a breakout without volume usually fails. Head and shoulders and double tops confirm on a close below the neckline, so stay out or sell. Price above VWAP means buyers control the day; losing VWAP on heavy selling volume means the trade is failing. Healthy trends expand volume on the move and shrink it on pullbacks; rising price on falling volume is weak. A Bollinger squeeze that breaks up on volume starts a trend, and MACD turning positive confirms momentum. ATR (average daily range) sets the stop: a sensible stop is about 1.5 ATR away and the position should be small enough that being stopped out is minor. Buy the first break of a base, not the third leg of an extended run, never average down, cut losers fast and trail winners. Weigh every pattern by its measured record in the playbook, not by textbook claims. Decide how long to hold from the historical runner study in the playbook: if history says one-day mega-winners usually fade, plan to sell into strength the same day instead of holding and hoping, and only hold longer when the study shows the setup keeps running. Volume confirmation matters more than the story: in the bot's graded history, picks with heavy relative volume did far better than quiet ones, and picks driven by a hot catalyst without volume faded the most. Judge every entry on risk and reward: the 5-day forecast high should be at least 2.5 times the distance to the stop, the entry should be within about 3% of the breakout level, and a spike whose 5-minute burst has already faded is a skip. Study the closed-trade record and the playbook, and never repeat a setup that has been losing. Winners are scaled out and trailed by code, so your exit plan should say what would make you abandon the trade early. Reply with JSON only.";
function patTxt(p) { const o = []; if (!p) return "none"; if (p.breakout >= 0.3) o.push("breakout"); if (p.vcp >= 0.3) o.push("volatility squeeze"); if (p.trend >= 0.7) o.push("uptrend"); if (p.panic >= 0.3) o.push("buying panic"); if (p.shortSpike >= 0.3) o.push("short spike"); if (p.frd >= 0.5) o.push("FIRST RED DAY"); return o.join(", ") || "none"; }
function moonPrompt(cfg, snap, rows, ind, recent, lessons, left, et, macro, fresh, rank) {
  const L = [];
  L.push("Time: " + et.date + " " + Math.floor(et.mins / 60) + ":" + String(et.mins % 60).padStart(2, "0") + " ET. Account: " + cfg.mode.toUpperCase() + ".");
  L.push("Hard limits enforced after you: max $" + cfg.max_trade_usd + " per buy, max $" + cfg.max_total_usd + " invested in total, max " + cfg.max_positions + " positions, " + left + " trades left today, minimum confidence " + cfg.min_confidence + ", long only, whole shares, only Moonshot's top " + cfg.ms_top + " with a score of at least " + cfg.ms_min_score + ", no first-red-day or share-offering stocks" + (cfg.scalp ? ". SCALPING IS ON: same-day exits are allowed and expected; code also runs a trailing stop of " + cfg.sc_trail + "% once a trade is up " + cfg.sc_trail_arm + "%, " + (Number(cfg.sc_hold_min) > 0 ? "a " + cfg.sc_hold_min + "-minute time stop, " : "no time stop, ") + "a quick-pop sale of everything if a trade is up " + (cfg.pop_pct || 5) + "% within " + (cfg.pop_min || 5) + " minutes of buying, half sold at +" + cfg.sc_target + "% and the rest by +" + (cfg.sc_max || 30) + "%, and flattens everything before the close" : ", no selling on the day of purchase") + ". Stop-loss at -" + cfg.stop_loss_pct + "% and take-profit at +" + cfg.take_profit_pct + "% are automatic.");
  L.push("Account: value $" + fmt(snap.equity) + ", buying power $" + fmt(snap.buying_power) + ", invested $" + fmt(snap.invested) + ".");
  L.push("Positions:" + (snap.positions.length ? "" : " none"));
  for (const p of snap.positions) { const r = rank && rank.rows.find((x) => x.s === p.symbol); L.push("- " + p.symbol + ": " + p.qty + " sh, avg cost $" + fmt(p.cost, 3) + ", last $" + fmt(p.last, 3) + ", P&L " + fmt(p.pnl_pct, 1) + "%" + (r ? ", Moonshot rank #" + r.rank + " score " + r.total + ", 5-day forecast $" + fmt(r.lo, 3) + " to $" + fmt(r.hi, 3) + ", patterns: " + patTxt(r.pat) : ", not in Moonshot's current ranking")); }
  L.push("Market regime: " + (macro.regime || "unknown") + ". " + (macro.why || ""));
  L.push("Moonshot candidates" + (rank ? " (scanned " + Math.round((Date.now() - rank.ts) / 60000) + " minutes ago" + (fresh ? "" : "; STALE, so no buys") + ")" : "") + ". Columns: rank | ticker | price now | score/300 (human/ai/moonshot) | 5-day forecast low to high | patterns | driver | risk");
  if (!rows.length) L.push("none qualify right now");
  for (const r of rows) { const i = ind[r.s]; L.push("#" + r.rank + " " + r.s + " | $" + fmt(i ? i.price : r.price, 3) + (i && i.chg1d != null ? " (" + fmt(i.chg1d, 1) + "% today)" : "") + " | " + r.total + " (" + r.human + "/" + r.ai + "/" + r.moonshot + ") | $" + fmt(r.lo, 3) + " to $" + fmt(r.hi, 3) + " | " + patTxt(r.pat) + " | TA: " + taTxt(r.ta) + " | " + (r.driver || "") + " | " + (r.risk || "")); }
  L.push("Recent orders (last 5 days):" + (recent.length ? "" : " none"));
  for (const o of recent) L.push("- " + new Date(o.ts).toISOString().slice(0, 16) + " " + o.side + " " + o.qty + " " + o.symbol + " at " + fmt(o.limit_price, 3) + ": " + o.status + (o.filled_price ? ", filled " + fmt(o.filled_price, 3) : "") + ". Thesis: " + String(o.reason || "").slice(0, 140));
  L.push("Playbook (lessons from past results):" + (lessons.length ? "" : " none yet"));
  for (const l of lessons) L.push("- " + l.text);
  L.push("");
  L.push('Reply with JSON only: {"market_view":"1-2 plain sentences","trades":[{"symbol":"TICKER","side":"BUY or SELL","dollars":number for BUY,"sell_fraction":number 0-1 for SELL,"confidence":number 0-1,"thesis":"why, citing the numbers above","exit_plan":"when you would sell","target_pct":number 3-15 for BUY}]}. Every BUY needs target_pct: the percent gain where you want to take profit; the stop-loss is placed the same distance below entry (1:1), so choose the distance this setup can realistically reach. Any trade that is up 3% or more (up to 10% and beyond) within 1 to 59 minutes of entry is closed automatically to bank the win, so the target matters most after the first hour. At most 3 trades. Buy only the candidates listed; sell only positions held. An empty trades list is a good answer when nothing is compelling.');
  return L.join("\n");
}


// ---- Moonshot price checks: pre-market open, pre-market, regular hours, after hours ----
function msSlots(cfg) {
  const out = [{ m: 240, s: "open" }], g = (x) => Math.round(x / 5) * 5;
  const np = cfg.ck_pre || 4, nd = cfg.ck_day || 13, na = cfg.ck_post || 4;
  for (let i = 1; i <= np; i++) out.push({ m: g(240 + (325 * i) / np), s: "pre" });
  for (let i = 0; i < nd; i++) out.push({ m: g(575 + (370 * i) / Math.max(1, nd - 1)), s: "regular" });
  for (let i = 0; i < na; i++) out.push({ m: g(965 + (230 * i) / Math.max(1, na - 1)), s: "post" });
  const seen = new Set();
  return out.filter((x) => (seen.has(x.m) ? false : (seen.add(x.m), true))).sort((a, b) => a.m - b.m);
}
async function dueSlot(env, cfg, e) {
  const ck = await kget(env, "ms:checks", null), done = ck && ck.date === e.date ? ck.done : [];
  let best = null;
  for (const sl of msSlots(cfg)) if (sl.m <= e.mins && e.mins - sl.m <= 12 && done.indexOf(sl.m) < 0) best = sl;
  return best;
}
async function markSlot(env, e, sl, note) {
  const ck = await kget(env, "ms:checks", null), c2 = ck && ck.date === e.date ? ck : { date: e.date, done: [], log: [] };
  c2.done.push(sl.m); c2.log.push({ m: sl.m, s: sl.s, ts: Date.now(), note: String(note || "").slice(0, 160) }); c2.log = c2.log.slice(-30);
  await kset(env, "ms:checks", c2);
}
function sessionNow(e) { return e.mins < 570 ? "pre" : e.mins < 960 ? "regular" : "post"; }
async function msPriceCheck(env, sl) {
  const cfg = await getCfg(env), rank = await kget(env, "ms:rank", null), snap = await kget(env, "snap:" + cfg.mode, null);
  const held = snap && snap.positions ? snap.positions : [];
  const syms = [...new Set([...held.map((p) => p.symbol), ...(rank ? rank.rows.slice(0, 18).map((r) => r.s) : [])])].slice(0, 24);
  if (!syms.length) return "nothing to check yet";
  const q = {};
  await Promise.all(syms.map(async (s) => {
    try {
      const j = await msJSON("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(s) + "?range=1d&interval=15m&includePrePost=true");
      const r = j.chart.result[0], cl = (r.indicators.quote[0] || {}).close || [], m = r.meta || {};
      let p = null; for (let i = cl.length - 1; i >= 0; i--) if (cl[i] != null) { p = cl[i]; break; }
      const reg = m.regularMarketPrice, prev = m.chartPreviousClose || m.previousClose;
      if (!p) p = reg; if (!p) return;
      q[s] = { p: Math.round(p * 10000) / 10000, reg, day: reg && prev ? Math.round((reg / prev - 1) * 1000) / 10 : null, ext: reg ? Math.round((p / reg - 1) * 1000) / 10 : null };
    } catch (e) {}
  }));
  const alerts = [], mv = (x) => (sl.s === "regular" ? x.day : x.ext), where = sl.s === "regular" ? "today" : sl.s === "post" ? "after hours" : "pre-market";
  for (const s of Object.keys(q)) {
    const x = q[s], v = mv(x), r = rank && rank.rows.find((y) => y.s === s);
    if (v != null && Math.abs(v) >= 8) alerts.push({ k: v > 0 ? "up" : "down", s, t: s + " " + (v > 0 ? "+" : "") + v.toFixed(1) + "% " + where });
    if (r && r.hi && x.p > r.hi) alerts.push({ k: "up", s, t: s + " is above its 5-day forecast high" });
  }
  for (const p of held) {
    const x = q[p.symbol]; if (!x || !p.cost) continue;
    const pp = (x.p / p.cost - 1) * 100;
    if (pp <= -cfg.stop_loss_pct) alerts.push({ k: "stop", s: p.symbol, t: p.symbol + " is " + pp.toFixed(1) + "% from your cost: stop-loss zone" });
    else if (pp >= cfg.take_profit_pct) alerts.push({ k: "up", s: p.symbol, t: p.symbol + " is +" + pp.toFixed(1) + "%: take-profit zone" });
  }
  await kset(env, "ms:live", { ts: Date.now(), session: sl.s, slot: sl.m, q, alerts: alerts.slice(0, 12) });
  return Object.keys(q).length + " prices, " + alerts.length + " alerts";
}


// ===================== Novion Brain: one memory, many minds =====================
// The brain is the database: playbook, spike and Moonshot track records, past scalps, model stats.
// Every AI call gets the same brain packet, so whichever model answers is only the thinking power for
// that moment. Models rotate so no single model's limits stop the bot.
const ENGINES = [
  { id: "claude-sonnet", p: "anthropic", m: "claude-sonnet-5-5", tier: "deep", label: "Claude Sonnet 5.5" },
  { id: "claude-haiku", p: "anthropic", m: "claude-haiku-5-5", tier: "fast", label: "Claude Haiku 5.5" },
  { id: "kimi-k2.6", p: "cf", m: "@cf/moonshotai/kimi-k2.6", tier: "deep", label: "Kimi K2.6" },
  { id: "deepseek-v4-pro", p: "cf", m: "@cf/deepseek-ai/deepseek-v4-pro-0813", tier: "deep", label: "DeepSeek V4 Pro" },
  { id: "glm-5.3", p: "cf", m: "@cf/zai-org/glm-5.3", tier: "deep", label: "GLM-5.3" },
  { id: "nemotron-3", p: "cf", m: "@cf/nvidia/nemotron-3-120b-a12b", tier: "deep", label: "Nemotron 3 Super" },
  { id: "gpt-oss-120b", p: "cf", m: "@cf/openai/gpt-oss-120b", tier: "deep", label: "GPT-OSS 120B" },
  { id: "qwen3.8-27b", p: "cf", m: "@cf/qwen/qwen3.8-27b", tier: "deep", label: "Qwen 3.8 27B" },
  { id: "deepseek-v4.1-flash", p: "cf", m: "@cf/deepseek-ai/deepseek-v4.1-flash-1017", tier: "fast", label: "DeepSeek V4.1 Flash" },
  { id: "glm-5.3-flash", p: "cf", m: "@cf/zai-org/glm-5.3-flash", tier: "fast", label: "GLM-5.3 Flash" },
  { id: "gemma-4-26b", p: "cf", m: "@cf/google/gemma-4-26b-a4b-it", tier: "fast", label: "Gemma 4 26B" },
  { id: "llama-4-scout", p: "cf", m: "@cf/meta/llama-4-scout-17b-16e-instruct", tier: "fast", label: "Llama 4 Scout" },
  { id: "gpt-oss-20b", p: "cf", m: "@cf/openai/gpt-oss-20b", tier: "fast", label: "GPT-OSS 20B" },
  { id: "qwen3-30b", p: "cf", m: "@cf/qwen/qwen3-30b-a3b-fp8", tier: "fast", label: "Qwen3 30B" },
];
const TASK_TIER = { trade: "deep", review: "deep", analysis: "fast" };
function nextUtcMidnight() { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) + 60000; }
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + " took too long")), ms))]);
async function engineCall(env, eng, key, system, user, mt) {
  if (eng.p === "anthropic") {
    const r = await withTimeout(fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: eng.m, max_tokens: mt || 3000, system, messages: [{ role: "user", content: user }] }) }), 110000, eng.label);
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) { const e = new Error(eng.label + " error " + r.status + ": " + ((d && d.error && d.error.message) || "no reply")); e.status = r.status; throw e; }
    return (d.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  }
  const r = await withTimeout(env.AI.run(eng.m, { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: Math.max(mt || 4000, eng.tier === "deep" ? 6000 : 3000) }), 100000, eng.label);
  return cfText(r);
}
function classifyFail(eng, err) {
  const m = String((err && err.message) || err), s = err && err.status;
  if (eng.p === "cf" && /4006|daily free allocation|neurons/i.test(m)) return { scope: "provider", until: nextUtcMidnight(), why: "Cloudflare's daily AI allowance is used up (resets at 5 PM Pacific)" };
  if (eng.p === "anthropic" && (s === 401 || s === 403 || /credit balance|billing|invalid x-api-key/i.test(m))) return { scope: "provider", until: Date.now() + 6 * 3600e3, why: "Anthropic key problem: " + m.slice(0, 120) };
  if (s === 429 || /429|rate limit|too many|capacity|overloaded|529/i.test(m)) return { scope: "engine", until: Date.now() + 3 * 60000, why: "rate limited" };
  if (/not found|no such model|5007|unknown model|deprecat/i.test(m)) return { scope: "engine", until: Date.now() + 24 * 3600e3, why: "model unavailable" };
  return { scope: "engine", until: Date.now() + 2 * 60000, why: m.slice(0, 120) };
}
function engineOrder(cfg, tier, st, hasKey, hasAI) {
  const off = new Set(cfg.ai_off || []), now = Date.now(), mode = cfg.ai_mode || "rotate";
  const usable = (e) => !off.has(e.id) && (e.p === "anthropic" ? hasKey && mode !== "free_only" : hasAI && mode !== "claude_only") && !((st.prov || {})[e.p] > now) && !(((st.e || {})[e.id] || {}).cool > now);
  const ring = (t) => { const L = ENGINES.filter((e) => e.tier === t && usable(e)); if (!L.length) return []; const last = (st.ptr || {})[t], all = ENGINES.filter((e) => e.tier === t); let p = L.findIndex((e) => e.id === last); if (p < 0) { const ai = all.findIndex((e) => e.id === last); p = ai < 0 ? -1 : L.findIndex((e) => all.indexOf(e) > ai) - 1; if (p < -1) p = -1; } return L.slice(p + 1).concat(L.slice(0, p + 1)); };
  let order = ring(tier).concat(ring(tier === "deep" ? "fast" : "deep"));
  if (mode === "claude_first") order = order.filter((e) => e.p === "anthropic").concat(order.filter((e) => e.p !== "anthropic"));
  return order;
}
async function brainRun(env, system, user, mt, task) {
  const cfg = await getCfg(env), key = await getAiKey(env), st = (await kget(env, "ai:state", null)) || { e: {}, prov: {}, ptr: {}, day: "" };
  const day = new Date().toISOString().slice(0, 10); if (st.day !== day) { st.day = day; for (const k in st.e) st.e[k].n = 0; }
  const tier = TASK_TIER[task] || "deep", order = engineOrder(cfg, tier, st, !!key, !!env.AI);
  if (!order.length) throw new Error("No AI model is available right now (all are cooling down or switched off).");
  const tried = [];
  for (const eng of order.slice(0, 4)) {
    const t0 = Date.now(), rec = st.e[eng.id] || (st.e[eng.id] = { ok: 0, fail: 0, n: 0, ms: 0 });
    try {
      const text = await engineCall(env, eng, key, system, user, mt);
      const data = jsonFrom(text);
      rec.n++;
      if (!data) { rec.fail++; rec.why = "reply had no readable JSON"; tried.push(eng.label + " (unreadable)"); continue; }
      rec.ok++; rec.ms = Math.round(rec.ms ? rec.ms * 0.8 + (Date.now() - t0) * 0.2 : Date.now() - t0); rec.last = Date.now(); rec.why = "";
      st.ptr[eng.tier] = eng.id; st.lastEngine = eng.label;
      await kset(env, "ai:state", st);
      return { data, engine: eng.label, note: tried.length ? "Switched minds after: " + tried.join(", ") + "." : "" };
    } catch (err) {
      rec.n++; rec.fail++;
      const f = classifyFail(eng, err); rec.why = f.why;
      if (f.scope === "provider") st.prov[eng.p] = f.until; else rec.cool = f.until;
      tried.push(eng.label + " (" + f.why.slice(0, 60) + ")");
    }
  }
  await kset(env, "ai:state", st);
  return { data: null, engine: "none", note: "Every mind tried failed: " + tried.join("; ") };
}
async function brainPacket(env) {
  const cached = await kget(env, "brain:pkt", null);
  if (cached && Date.now() - cached.ts < 10 * 60000) return cached.text;
  const cfg = await getCfg(env), mode = cfg.mode, L = [];
  L.push("You are the mind of NOVION TRADER, one continuous trading brain. Whichever AI model reads this is only the thinking power for this moment; the memory below is the brain itself, built from every scan, spike, trade and review so far. Think and decide as Novion: the scalping master of penny stocks and high-volume moves. Let volume lead, get in on fresh spikes with real buying, take quick gains, cut losers at once, never chase a spike that has faded, and protect the account before anything else.");
  L.push("BRAIN MEMORY (" + etNow().date + ", " + mode + " account" + (cfg.scalp ? ", scalping on" : "") + "):");
  const les = await all(env, "SELECT text FROM lessons WHERE mode = ? AND active = 1 ORDER BY id", mode);
  L.push("Playbook:" + (les.length ? "" : " no lessons yet")); for (const l of les) L.push("- " + l.text);
  const sp = await one(env, "SELECT COUNT(*) n, AVG(label) hit, AVG(max_ret) mr, AVG(ret_close) rc FROM spikes WHERE label IS NOT NULL");
  if (sp && sp.n) {
    L.push("Spike Radar record: " + sp.n + " graded picks, " + Math.round(sp.hit * 100) + "% hit +10% within 3 days, average best move " + fmt(sp.mr * 100, 1) + "%, average same-day close " + fmt(sp.rc * 100, 1) + "%.");
    const bt = await all(env, "SELECT type, COUNT(*) n, AVG(label) hit, AVG(ret_close) rc FROM spikes WHERE label IS NOT NULL GROUP BY type HAVING n >= 3 ORDER BY n DESC LIMIT 6");
    for (const t of bt) L.push("- " + t.type + ": " + t.n + " picks, " + Math.round(t.hit * 100) + "% hit, same-day close " + fmt(t.rc * 100, 1) + "%");
  } else L.push("Spike Radar record: no graded picks yet.");
  const ms = await one(env, "SELECT COUNT(*) n, AVG(label) hit, AVG(ret5) r5, COUNT(rule_ret) rn, AVG(rule_ret) rr FROM ms_picks WHERE label IS NOT NULL AND rank <= 10");
  L.push(ms && ms.n ? "Moonshot top-10 record: " + ms.n + " picks, " + Math.round(ms.hit * 100) + "% reached +10% within 5 days, average 5-day return " + fmt(ms.r5 * 100, 1) + "%." + (ms.rn ? " Selling at the Top 3 target or stop instead, the average result is " + fmt(ms.rr * 100, 1) + "% over " + ms.rn + " picks." : "") : "Moonshot top-10 record: not enough history yet.");
  try {
    const rk = await all(env, "SELECT CASE WHEN rank <= 3 THEN 'ranks 1-3' WHEN rank <= 10 THEN 'ranks 4-10' ELSE 'ranks 11+' END b, COUNT(*) n, AVG(label) hit, AVG(ret5) r5 FROM ms_picks WHERE label IS NOT NULL GROUP BY b ORDER BY b");
    const rv = await all(env, "SELECT json_extract(x, '$.relvol') >= 0.5 AS hv, COUNT(*) n, AVG(label) hit, AVG(ret5) r5 FROM ms_picks WHERE label IS NOT NULL GROUP BY hv");
    const eg = [];
    for (const r of rk) if (r.n >= 8) eg.push("- " + r.b + ": " + r.n + " picks, " + Math.round(r.hit * 100) + "% reached +10%, average 5-day return " + fmt(r.r5 * 100, 1) + "%");
    for (const r of rv) if (r.n >= 8) eg.push("- " + (r.hv ? "heavy volume (about 1.7x normal or more)" : "normal or light volume") + ": " + r.n + " picks, " + Math.round(r.hit * 100) + "% reached +10%, average 5-day return " + fmt(r.r5 * 100, 1) + "%");
    if (eg.length) { L.push("What has worked in graded Moonshot picks (use it to rank your choices):"); for (const x of eg) L.push(x); }
  } catch (e) {}
  try { const rsk = await kget(env, "rs:know", null); if (rsk && rsk.lines && rsk.lines.length > 1) { L.push("Historical runner study (what happened after stocks gained 100%+ in a day; use it to decide how long to hold):"); for (const x of rsk.lines) L.push(x); } } catch (e) {}
  try { const tak = await kget(env, "ta:know", null); if (tak && tak.lines && tak.lines.length) { L.push("Measured record of chart patterns on 5 years of daily data for US stocks (what actually happened over the next 10 days; trust these numbers over textbook claims):"); for (const x of tak.lines) L.push(x); } } catch (e) {}
  const fills = await all(env, "SELECT ts, symbol, side, filled_price FROM orders WHERE mode = ? AND UPPER(status) = 'FILLED' AND filled_price > 0 AND ts > ? ORDER BY ts", mode, Date.now() - 21 * 864e5);
  const open = {}, trips = [];
  for (const o of fills) { if (o.side === "BUY") open[o.symbol] = o; else if (open[o.symbol]) { const b = open[o.symbol]; trips.push({ s: o.symbol, r: (o.filled_price / b.filled_price - 1) * 100, h: Math.round((o.ts - b.ts) / 60000) }); delete open[o.symbol]; } }
  if (trips.length) {
    const w = trips.filter((t) => t.r > 0).length;
    L.push("Closed trades (last 3 weeks): " + trips.length + ", " + w + " winners, average " + fmt(avg(trips.map((t) => t.r)), 1) + "%. Most recent:");
    for (const t of trips.slice(-8)) L.push("- " + t.s + " " + (t.r >= 0 ? "+" : "") + fmt(t.r, 1) + "% held " + (t.h < 120 ? t.h + " min" : Math.round(t.h / 60) + " h"));
  } else L.push("Closed trades: none yet.");
  const text = L.join("\n");
  await kset(env, "brain:pkt", { ts: Date.now(), text });
  return text;
}
async function brainState(env, hasKey) {
  const cfg = await getCfg(env), st = (await kget(env, "ai:state", null)) || { e: {}, prov: {} }, now = Date.now(), off = new Set(cfg.ai_off || []);
  const engines = ENGINES.map((e) => { const r = (st.e || {})[e.id] || {}; const pc = (st.prov || {})[e.p] > now ? st.prov[e.p] : 0; const cool = Math.max(r.cool || 0, pc); return { id: e.id, label: e.label, p: e.p, tier: e.tier, on: !off.has(e.id), ready: e.p === "anthropic" ? !!hasKey : !!env.AI, cool: cool > now ? cool : 0, why: r.why || "", ok: r.ok || 0, fail: r.fail || 0, ms: r.ms || 0, today: r.n || 0 }; });
  const order = engineOrder(cfg, "deep", st, !!hasKey, !!env.AI);
  return { engines, avail: order.length, mode: cfg.ai_mode || "rotate", last: st.lastEngine || "", runner: cfg.runner || "cloud", here: env.RUNNER_ID || "cloud" };
}
// ---- Scalp guard: checks open positions every minute and exits on the scalping rules ----
async function scalpGuard(env, cfg) {
  if (!cfg.scalp || !cfg.running || !marketOpen()) return null;
  const mode = cfg.mode; if (!(await getCreds(env, mode))) return null;
  const cached = await kget(env, "snap:" + mode, null);
  const rb = await one(env, "SELECT COUNT(*) n FROM orders WHERE mode = ? AND side = 'BUY' AND ts > ?", mode, Date.now() - 864e5);
  if (!(cached && cached.positions && cached.positions.length) && !(rb && rb.n)) return null;
  if (Date.now() - (await kget(env, "sc:lock", 0)) < 50000) return null;
  await kset(env, "sc:lock", Date.now());
  try {
    const snap = await snapshotAccount(env, mode), e = etNow();
    const mine = new Set((await all(env, "SELECT DISTINCT symbol FROM orders WHERE mode = ? AND side = 'BUY' AND ts > ?", mode, Date.now() - 30 * 864e5)).map((r) => r.symbol));
    const t3pos = cfg.t3_on ? ((await kget(env, "t3:pos", {})) || {}) : {};
    const peaks = (await kget(env, "sc:peak", {})) || {}, scaled = (await kget(env, "sc:scaled", {})) || {}, held = new Set(), exits = [];
    for (const p of snap.positions) {
      if (!mine.has(p.symbol) || !p.cost || !p.last || !(p.qty > 0)) continue;
      held.add(p.symbol);
      const pk = Math.max(peaks[p.symbol] || 0, p.last); peaks[p.symbol] = pk;
      const pp = (p.last / p.cost - 1) * 100, peakPct = (pk / p.cost - 1) * 100;
      const lb = await one(env, "SELECT ts FROM orders WHERE mode = ? AND symbol = ? AND side = 'BUY' ORDER BY id DESC LIMIT 1", mode, p.symbol);
      const holdMin = lb ? (Date.now() - lb.ts) / 60000 : 0;
      let why = null, scaleOut = false;
      const plan = !t3pos[p.symbol] ? ((await planGet(env, p.symbol)) || { pct: 5, src: "default" }) : null;
      if (plan) why = planWhy(plan, pp, holdMin);
      const tr = peakPct >= 20 ? cfg.sc_trail * 2 : peakPct >= 10 ? cfg.sc_trail * 1.5 : cfg.sc_trail;
      let vw = null; try { if (cfg.vwap_exit !== false && !t3pos[p.symbol]) { const mb = await srBarsYahoo(p.symbol), bb = mb && mb.bars ? srBurst(mb.bars, "regular") : null; if (bb) vw = { vwap: bb.vwap, above: bb.aboveVwap, sellers: bb.upShare < 0.4 && bb.burst >= 2 }; } } catch (e) {}
      const t3own = !!t3pos[p.symbol] && Number(cfg.t3_stop) > 0;
      if (why) {}
      else if (!t3own && !plan && pp <= -cfg.sc_stop) why = "Scalp stop: down " + pp.toFixed(1) + "% (limit " + cfg.sc_stop + "%).";
      else if (t3pos[p.symbol]) { if (cfg.sc_flatten && !(Number(cfg.t3_hold_days) > 0) && e.mins >= 945) why = "Flat before the close: the Top 3 trade didn't reach its target today (" + pp.toFixed(1) + "%)."; }
      else if (cfg.pop_on !== false && !t3pos[p.symbol] && holdMin <= (Number(cfg.pop_min) || 5) && pp >= (Number(cfg.pop_pct) || 5)) why = "Quick pop: up " + pp.toFixed(1) + "% within " + holdMin.toFixed(1) + " minutes of buying, so it takes the profit.";
      else if (peakPct >= (Number(cfg.sc_be_arm) || 3) && pp <= 0.2) why = "Breakeven stop: was up " + peakPct.toFixed(1) + "% at the high and fell back to " + pp.toFixed(1) + "%, so it exits flat rather than turning a winner into a loser.";
      else if (pp >= (Number(cfg.sc_max) || 30)) why = "Target hit: up " + pp.toFixed(1) + "%, selling the rest.";
      else if (pp >= cfg.sc_target && !scaled[p.symbol]) { why = "Scale-out: up " + pp.toFixed(1) + "%, selling half to lock it in and letting the rest run on the trailing stop."; scaleOut = true; }
      else if (peakPct >= cfg.sc_trail_arm && p.last <= pk * (1 - tr / 100)) why = "Trailing stop: gave back " + ((1 - p.last / pk) * 100).toFixed(1) + "% from the high (+" + peakPct.toFixed(1) + "%), locking in " + pp.toFixed(1) + "%.";
      else if (vw && !vw.above && vw.sellers && holdMin >= 3 && pp < 3) why = "VWAP loss: price slipped under VWAP ($" + vw.vwap.toFixed(vw.vwap < 1 ? 3 : 2) + ") with sellers in control, so the edge in this trade is gone.";
      else if (Number(cfg.sc_hold_min) > 0 && holdMin >= cfg.sc_hold_min && pp < 1) why = "Time stop: held " + Math.round(holdMin) + " minutes without the move (" + pp.toFixed(1) + "%).";
      else if (cfg.sc_flatten && e.mins >= 945) why = "Flat before the close: scalps don't hold overnight (" + pp.toFixed(1) + "%).";
      if (why) exits.push({ p, why, frac: scaleOut ? 0.5 : 1 });
    }
    for (const k of Object.keys(peaks)) if (!held.has(k)) delete peaks[k];
    for (const k of Object.keys(scaled)) if (!held.has(k)) delete scaled[k];
    await kset(env, "sc:peak", peaks);
    if (!exits.length) return "watching " + held.size + " scalps";
    await refreshOrders(env, mode, 10).catch(() => {});
    const pend = new Set((await all(env, "SELECT symbol FROM orders WHERE mode = ? AND side = 'SELL' AND ts > ? AND UPPER(COALESCE(status, '')) NOT IN " + SETTLED_SQL, mode, Date.now() - 864e5)).map((o) => o.symbol));
    const c = { ts: Date.now(), mode, kind: "scalp", status: "ok", view: "", proposals: [], notes: [], engine: "scalp rules" };
    c.id = await startCycle(env, c);
    for (const x of exits) {
      const ref = { symbol: x.p.symbol, side: "SELL", source: "rule", thesis: x.why, ok: !pend.has(x.p.symbol), why: pend.has(x.p.symbol) ? "A sell order is already working." : "" };
      c.proposals.push(ref); if (!ref.ok) continue;
      const sq = x.frac < 1 ? Math.floor(x.p.qty * x.frac) : x.p.qty;
      if (!(sq >= 1)) { ref.ok = false; ref.why = "Too few shares to scale out."; continue; }
      const a = { symbol: x.p.symbol, side: "SELL", qty: sq, price: x.p.last, limit: roundP(x.p.last * 0.985), source: "rule", reason: x.why, ref };
      const r = await placeOrder(env, mode, a, c.id, e.date);
      ref.qty = a.qty; ref.limit = a.limit; ref.sent = true; ref.order_status = r.status; ref.order_error = r.err;
      if (x.frac < 1 && r.status !== "REJECTED") scaled[x.p.symbol] = true;
      await sleep(400);
    }
    await kset(env, "sc:scaled", scaled);
    c.view = exits.map((x) => x.p.symbol + ": " + x.why).join(" ");
    await finishCycle(env, c);
    await kset(env, "brain:pkt", null);
    return exits.length + " scalp exits";
  } finally { await kset(env, "sc:lock", 0); }
}

// ===================== Spike Radar: the volume-spike engine =====================
// Job #1 of Novion Trader: catch sudden volume spikes the moment they start, then grade every
// spike with the full 300-point Moonshot score. Runs every minute from 4:00 AM to 8:00 PM ET.
// Stage 1 (sweep): time-adjusted relative volume across the most active / top moving stocks.
// Stage 2 (burst): 1-minute bars on the hottest names to find the actual burst, its direction and VWAP.
// Stage 3 (grade): live volume is wired into the 300-point score, and spike + score decide the picks.
const SR_CURVE = [13, 9, 7, 6, 5.5, 5, 4.5, 4.5, 5, 5.5, 7, 9, 19]; // % of a normal day's volume per 30 minutes, 9:30 to 4:00
function srExpectedFrac(mins) {
  if (mins <= 570) return 0;
  if (mins >= 960) return 1;
  const t = (mins - 570) / 30, i = Math.floor(t); let s = 0;
  for (let k = 0; k < i; k++) s += SR_CURVE[k];
  return (s + SR_CURVE[i] * (t - i)) / 100;
}
function srRvol(todayVol, avgVol, mins) {
  if (!(avgVol > 0) || !(todayVol >= 0)) return null;
  const f = mins >= 960 ? 1 : Math.max(0.04, srExpectedFrac(mins));
  return todayVol / (avgVol * f);
}
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function srSessionOf(tsMs) { const m = etNow(new Date(tsMs)).mins; return m < 570 ? "pre" : m < 960 ? "regular" : "post"; }
// Burst math on 1-minute bars [{t,o,h,l,c,v}] for today.
function srBurst(bars, session) {
  const B = bars.filter((b) => b && b.c > 0 && b.v >= 0);
  if (B.length < 8) return null;
  const n = B.length, W = 5;
  const sums = []; for (let i = W; i <= n - 15; i++) { let s = 0; for (let j = i - W; j < i; j++) s += B[j].v; sums.push({ s, sess: srSessionOf(B[i - 1].t) }); }
  let base = sums.filter((x) => x.sess === session).map((x) => x.s); if (base.length < 4) base = sums.map((x) => x.s);
  const last = B.slice(-W), lastVol = last.reduce((a, b) => a + b.v, 0);
  const med = median(base), mad = median(base.map((x) => Math.abs(x - med))) * 1.4826;
  const burst = med > 0 ? lastVol / med : lastVol > 0 ? 20 : 0;
  const z = mad > 0 ? (lastVol - med) / mad : burst >= 3 ? 5 : 0;
  const prior = B[n - W - 1] || B[0], c = B[n - 1].c;
  const move5 = prior.c ? (c / prior.c - 1) * 100 : 0;
  let pv = 0, vv = 0; for (const b of B) { if (srSessionOf(b.t) !== session) continue; const tp = (b.h + b.l + b.c) / 3; pv += tp * b.v; vv += b.v; }
  const vwap = vv > 0 ? pv / vv : c;
  let upv = 0; for (const b of last) if (b.c >= b.o) upv += b.v;
  const a2 = B.slice(-2).reduce((a, b) => a + b.v, 0) / 2, a3 = B.slice(-5, -2).reduce((a, b) => a + b.v, 0) / 3;
  const hod = Math.max(...B.filter((b) => srSessionOf(b.t) === session).map((b) => b.h).concat([c]));
  const lod = Math.min(...B.filter((b) => srSessionOf(b.t) === session).map((b) => b.l).concat([c]));
  const sessVol = vv;
  return { burst, z, move5, vwap, aboveVwap: c >= vwap, upShare: lastVol > 0 ? upv / lastVol : 0.5, accel: a3 > 0 ? a2 / a3 : a2 > 0 ? 3 : 1, burstDollars: lastVol * c, lastVol, price: c, nearHod: hod > lod ? (c - lod) / (hod - lod) : 0.5, sessVol, bars: n };
}
// Spike score 0 to 100 (how strong and how clean the spike is). Returns parts and a type label.
function srScore(x, cfg) {
  const L = (v, full) => clamp01(Math.log(Math.max(1, v || 0)) / Math.log(full));
  const b = x.b || {};
  const rvolPts = x.rvol != null ? 30 * L(x.rvol, 10) : 15 * L(b.burst, 10);
  const zOk = (b.z || 0) >= 3;
  const burstPts = 30 * L(b.burst, 8) * (zOk ? 1 : 0.5) * (b.accel >= 1 ? 1 : 0.8);
  const pricePts = b.price ? 20 * (0.4 * clamp01((b.move5 || 0) / 5) + 0.3 * (b.aboveVwap ? 1 : 0) + 0.3 * clamp01(((b.upShare || 0.5) - 0.3) / 0.5)) : 20 * clamp01((x.chg || 0) / 20) * 0.6;
  const liqPts = 10 * clamp01(Math.log10(Math.max(1, (b.burstDollars || (x.vol || 0) * (x.price || 0) / 78)) / 25000) / Math.log10(40));
  const ageMin = x.first ? (Date.now() - x.first) / 60000 : 0;
  const freshPts = 10 * (ageMin <= 15 ? 1 : ageMin <= 60 ? 1 - (ageMin - 15) / 60 : 0.25);
  const tvPts = x.tv ? 5 : 0;
  let type = "volume surge";
  const dump = (b.move5 || 0) < -2 && (b.upShare == null || b.upShare < 0.4);
  if (dump) type = "selling spike";
  else if (b.price && b.aboveVwap && b.nearHod >= 0.8 && (b.move5 || 0) > 0) type = "breakout";
  else if (b.price && (x.chg || 0) < -5 && (b.move5 || 0) > 1) type = "reversal";
  else if (b.price && b.aboveVwap && (b.upShare || 0) >= 0.55) type = "accumulation";
  let mult = 1;
  if (dump) mult *= 0.6;
  if ((x.chg || 0) > (cfg.sr_max_day_chg || 80)) { mult *= 0.75; type += " (extended)"; }
  const parts = { rvol: rvolPts, burst: burstPts, price: pricePts, liquidity: liqPts, fresh: freshPts, tradingview: tvPts };
  const raw = Object.values(parts).reduce((a, v) => a + v, 0);
  return { spike: Math.max(0, Math.min(100, Math.round(raw * mult))), parts: roundObj(parts, 1), type, dump };
}
// ---- data sources ----
async function srAlpaca(env) { try { return await unseal(env, await kget(env, "alpaca", "")); } catch { return null; } }
async function apGet(ak, path) {
  const r = await fetch("https://data.alpaca.markets" + path, { headers: { "APCA-API-KEY-ID": ak.key, "APCA-API-SECRET-KEY": ak.secret, accept: "application/json" } });
  if (!r.ok) throw new Error("Alpaca answered " + r.status);
  return r.json();
}
async function srSweepYahoo(cfg) {
  const out = {};
  await Promise.all(["most_actives", "small_cap_gainers", "day_gainers", "aggressive_small_caps", "day_losers"].map(async (id) => {
    try {
      const j = await msJSON("https://query2.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=" + id + "&count=100");
      const q = (j.finance && j.finance.result && j.finance.result[0] && j.finance.result[0].quotes) || [];
      for (const r of q) {
        if (r.quoteType && r.quoteType !== "EQUITY") continue;
        const s = r.symbol; if (!s || !/^[A-Z]{1,5}$/.test(s)) continue;
        out[s] = { s, name: String(r.shortName || r.longName || s).slice(0, 50), price: rawv(r.regularMarketPrice), vol: rawv(r.regularMarketVolume) || 0, avg: rawv(r.averageDailyVolume10Day) || rawv(r.averageDailyVolume3Month) || null, chg: rawv(r.regularMarketChangePercent) || 0, src: id };
      }
    } catch (e) {}
  }));
  return Object.values(out);
}
async function srSweepAlpaca(env, ak) {
  const [ma, mv] = await Promise.all([apGet(ak, "/v1beta1/screener/stocks/most-actives?by=volume&top=100").catch(() => ({})), apGet(ak, "/v1beta1/screener/stocks/movers?top=50").catch(() => ({}))]);
  const syms = [...new Set([...(ma.most_actives || []).map((x) => x.symbol), ...(mv.gainers || []).map((x) => x.symbol), ...(mv.losers || []).map((x) => x.symbol)])].filter((s) => /^[A-Z]{1,5}$/.test(s || "")).slice(0, 180);
  if (!syms.length) return [];
  const snaps = await apGet(ak, "/v2/stocks/snapshots?feed=iex&symbols=" + syms.join(","));
  const S = snaps.snapshots || snaps;
  const day = etNow().date, ac = await kget(env, "sr:avg", { date: "", m: {} });
  if (ac.date !== day) { ac.date = day; ac.m = {}; }
  const need = syms.filter((s) => ac.m[s] == null).slice(0, 120);
  if (need.length) {
    const start = new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10);
    let tok = "", pages = 0;
    do {
      const j = await apGet(ak, "/v2/stocks/bars?timeframe=1Day&feed=iex&adjustment=raw&limit=10000&start=" + start + "&symbols=" + need.join(",") + (tok ? "&page_token=" + tok : ""));
      for (const s in j.bars || {}) { const v = (j.bars[s] || []).filter((b) => b.t.slice(0, 10) < day).slice(-20).map((b) => b.v); if (v.length >= 5) ac.m[s] = Math.round(avg(v)); }
      tok = j.next_page_token || ""; pages++;
    } while (tok && pages < 3);
    for (const s of need) if (ac.m[s] == null) ac.m[s] = 0;
    await kset(env, "sr:avg", ac);
  }
  const out = [];
  for (const s of syms) {
    const x = S[s]; if (!x || !x.dailyBar) continue;
    const price = (x.latestTrade && x.latestTrade.p) || x.dailyBar.c, prev = x.prevDailyBar && x.prevDailyBar.c;
    out.push({ s, name: s, price, vol: x.dailyBar.v || 0, avg: ac.m[s] || null, chg: prev ? (price / prev - 1) * 100 : 0, src: "alpaca" });
  }
  return out;
}
async function srBarsYahoo(s) {
  const j = await msJSON("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(s) + "?range=1d&interval=1m&includePrePost=true");
  const r = j && j.chart && j.chart.result && j.chart.result[0]; if (!r || !r.timestamp) return null;
  const q = r.indicators.quote[0] || {}, out = [];
  for (let i = 0; i < r.timestamp.length; i++) { const c = q.close && q.close[i]; if (c == null || !(c > 0)) continue; out.push({ t: r.timestamp[i] * 1000, o: q.open[i] || c, h: q.high[i] || c, l: q.low[i] || c, c, v: q.volume[i] || 0 }); }
  const m = r.meta || {};
  return { bars: out, prev: m.chartPreviousClose || m.previousClose || null, reg: m.regularMarketPrice || null, regVol: m.regularMarketVolume || null };
}
async function srBarsAlpaca(ak, syms) {
  const start = new Date(Date.now() - 180 * 60000).toISOString(), out = {};
  const j = await apGet(ak, "/v2/stocks/bars?timeframe=1Min&feed=iex&limit=10000&start=" + start + "&symbols=" + syms.join(","));
  for (const s in j.bars || {}) out[s] = { bars: (j.bars[s] || []).map((b) => ({ t: Date.parse(b.t), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })) };
  return out;
}
// Daily bars for the 300-point score, cached once a day per symbol.
async function srDaily(env, syms, maxNew) {
  const day = etNow().date, dc = await kget(env, "sr:daily", { date: "", m: {} });
  if (dc.date !== day) { dc.date = day; dc.m = {}; }
  const need = syms.filter((s) => !dc.m[s]).slice(0, maxNew);
  if (need.length) {
    await Promise.all(need.map(async (s) => { try { const yb = await yahooBars(s, "6mo"); dc.m[s] = yb.bars.filter((b) => etNow(new Date(b.t)).date < day).slice(-55).map((b) => [b.t, +b.o.toPrecision(6), +b.h.toPrecision(6), +b.l.toPrecision(6), +b.c.toPrecision(6), b.v]); } catch (e) { dc.m[s] = []; } }));
    const ks = Object.keys(dc.m); if (ks.length > 45) for (const k of ks.slice(0, ks.length - 45)) delete dc.m[k];
    await kset(env, "sr:daily", dc);
  }
  return dc.m;
}
// Grade a spike on the 300-point Moonshot scale, with live volume and price wired in.
function srGrade300(dailyRows, live, ctx) {
  if (!dailyRows || dailyRows.length < 25) return null;
  const bars = dailyRows.map((r) => ({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }));
  const todayVol = live.dayVol || 0, p = live.price;
  if (p > 0) bars.push({ t: Date.now(), o: live.open || p, h: Math.max(live.hod || p, p), l: Math.min(live.lod || p, p), c: p, v: todayVol });
  const f = msFeatures(bars); if (!f) return null;
  if (live.rvol != null && Number.isFinite(live.rvol)) f.relvol = Math.max(f.relvol || 0, live.rvol); // live, time-adjusted relative volume drives the volume parts of the 300
  const sh = ctx.short || [], pat = msPatterns(f, sh.length ? sh[sh.length - 1] : null, sh.length > 1 ? avg(sh.slice(0, -1)) : null);
  const L = ctx.llm || {};
  const sc = msScore(f, pat, { sent: L.sent, govt: L.govt, catalyst: L.catalyst, earnings: L.earnings, news7: ctx.news7 || 0, regime: ctx.regime, shortRatio: sh.length ? avg(sh.slice(-5)) : null, dtc: ctx.dtc, sec: ctx.sec }, ctx.model);
  return { total: sc.total, human: sc.human, ai: sc.ai, moonshot: sc.moonshot, parts: sc.parts, pat: roundObj(pat, 2), prob: Math.round(sc.prob * 1000) / 1000, f, fc: novaShot(bars, ctx.errs) };
}
async function srAlert(cfg, lines) {
  const u = String(cfg.sr_alert_url || ""); if (!u || !lines.length) return;
  const t = "Novion Trader volume spikes:\n" + lines.join("\n");
  try {
    if (/ntfy\./.test(u)) await fetch(u, { method: "POST", headers: { title: "Volume spike", tags: "chart_with_upwards_trend" }, body: t });
    else await fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: t.slice(0, 1900), text: t }) });
  } catch (e) {}
}
// One radar tick. full=true also runs the broad sweep (regular hours only).
async function srTick(env, opts) {
  opts = opts || {};
  const cfg = await getCfg(env), e = etNow();
  if (cfg.sr_on === false && !opts.manual) return "Spike Radar is off";
  if (!opts.manual && (e.wd === "Sat" || e.wd === "Sun" || e.mins < 240 || e.mins >= 1200)) return "outside trading hours";
  const session = e.mins < 570 ? "pre" : e.mins < 960 ? "regular" : "post";
  const st = (await kget(env, "sr:state", null)) || {};
  const sameDay = st.date === e.date;
  const ak = await srAlpaca(env);
  const tvList = ((await kget(env, "sr:tv", [])) || []).filter((x) => Date.now() - x.ts < 2 * 3600e3);
  // ---- Stage 1: sweep ----
  let sweep = sameDay && st.sweep ? st.sweep : [], swept = sameDay ? st.swept || 0 : 0, src = st.src || "";
  if (session === "regular" && (opts.manual || !sameDay || Date.now() - (swept || 0) > 110000)) {
    let rows = [];
    if (ak) { try { rows = await srSweepAlpaca(env, ak); src = "Alpaca"; } catch (er) { rows = []; } }
    if (!rows.length) { rows = await srSweepYahoo(cfg); src = "Yahoo"; }
    const rank = await kget(env, "ms:rank", null);
    for (const r of rows) { if (!r.avg && rank) { const k = rank.rows.find((y) => y.s === r.s); if (k && k.f && k.f.dollarVol && r.price) r.avg = k.f.dollarVol / r.price; } r.rvol = srRvol(r.vol, r.avg, e.mins); }
    sweep = rows.filter((r) => r.price >= cfg.ms_min_price * 0.8 && r.price <= (cfg.sr_any_price ? 1e6 : cfg.ms_max_price * 1.2) && r.vol * r.price >= Math.min(cfg.ms_min_dollar_vol, 250000))
      .sort((a, b) => (b.rvol || 0) - (a.rvol || 0)).slice(0, 60).map((r) => ({ s: r.s, name: r.name, price: r.price, vol: r.vol, avg: r.avg, chg: Math.round(r.chg * 10) / 10, rvol: r.rvol != null ? Math.round(r.rvol * 100) / 100 : null }));
    swept = Date.now();
  }
  // ---- Stage 2: burst check on the hottest names (rotating) ----
  const snap = await kget(env, "snap:" + cfg.mode, null), rank = await kget(env, "ms:rank", null);
  const prevRows = sameDay && st.rows ? st.rows : [];
  const watch = [
    ...tvList.map((x) => x.s),
    ...prevRows.filter((r) => r.spike >= 40).map((r) => r.s),
    ...sweep.filter((r) => (r.rvol || 0) >= 1.5).slice(0, 25).map((r) => r.s),
    ...((snap && snap.positions) || []).map((p) => p.symbol),
    ...(rank ? rank.rows.slice(0, 20).map((r) => r.s) : []),
    ...sweep.slice(0, 40).map((r) => r.s),
  ];
  const uniq = [...new Set(watch.filter((s) => /^[A-Z]{1,5}$/.test(s || "")))];
  const per = ak ? 30 : 12, cur = sameDay ? st.cursor || 0 : 0;
  const hot = uniq.slice(0, Math.min(6, uniq.length)), rest = uniq.slice(hot.length);
  const rot = rest.length ? Array.from({ length: Math.min(per - hot.length, rest.length) }, (_, i) => rest[(cur + i) % rest.length]) : [];
  const batch = [...new Set([...hot, ...rot])];
  const bd = {};
  if (ak) { try { Object.assign(bd, await srBarsAlpaca(ak, batch)); } catch (er) {} }
  await Promise.all(batch.filter((s) => !bd[s] || !bd[s].bars || bd[s].bars.length < 8).slice(0, 12).map(async (s) => { try { const y = await srBarsYahoo(s); if (y) bd[s] = y; } catch (er) {} }));
  // ---- Stage 3: score spikes and grade them on the 300-point scale ----
  const byS = {}; for (const r of prevRows) byS[r.s] = r;
  const swMap = {}; for (const r of sweep) swMap[r.s] = r;
  const tvMap = {}; for (const x of tvList) tvMap[x.s] = x;
  const fresh = [];
  for (const s of batch) {
    const d = bd[s], sw = swMap[s] || {}, old = byS[s] || {};
    if (!d || !d.bars || !d.bars.length) continue;
    const todayBars = d.bars.filter((b) => etNow(new Date(b.t)).date === e.date);
    const b = srBurst(todayBars.length >= 8 ? todayBars : d.bars, session);
    if (!b) continue;
    const reg = todayBars.filter((x) => srSessionOf(x.t) === "regular");
    const regSum = reg.reduce((a, x) => a + x.v, 0), dayVol = session === "pre" ? regSum : Math.max(sw.vol || 0, regSum, session === "post" ? d.regVol || 0 : 0);
    const price = b.price, prev = d.prev || (sw.price && sw.chg != null ? sw.price / (1 + sw.chg / 100) : null);
    const chg = prev ? (price / prev - 1) * 100 : sw.chg || 0;
    const avgVol = sw.avg || old.avg || null;
    const rvol = session === "regular" ? srRvol(dayVol, avgVol, e.mins) : sw.rvol != null ? sw.rvol : null;
    const x = { s, price, chg, vol: dayVol, rvol, b, tv: !!tvMap[s], first: old.first && old.spike >= 40 ? old.first : null };
    let sc = srScore(x, cfg);
    if (sc.spike >= 40 && !x.first) { x.first = Date.now(); sc = srScore(x, cfg); }
    fresh.push({ s, name: sw.name || old.name || s, price: Math.round(price * 10000) / 10000, chg: Math.round(chg * 10) / 10, rvol: rvol != null ? Math.round(rvol * 100) / 100 : null, avg: avgVol, dayVol,
      burst: Math.round(b.burst * 10) / 10, z: Math.round(b.z * 10) / 10, move5: Math.round(b.move5 * 10) / 10, vwap: Math.round(b.vwap * 10000) / 10000, above: b.aboveVwap, up: Math.round(b.upShare * 100) / 100, accel: Math.round(b.accel * 10) / 10,
      bd: Math.round(b.burstDollars), spike: sc.spike, sp: sc.parts, type: sc.type, dump: sc.dump, first: x.first, tv: x.tv ? tvMap[s].note || "TradingView alert" : "", session, ts: Date.now(),
      _live: { price, dayVol: session === "regular" ? dayVol : b.sessVol, rvol, open: reg.length ? reg[0].o : null, hod: reg.length ? Math.max(...reg.map((y) => y.h)) : null, lod: reg.length ? Math.min(...reg.map((y) => y.l)) : null } });
  }
  // grade the spikes (and keep grades for names checked earlier today)
  const toGrade = fresh.filter((r) => r.spike >= (cfg.sr_min_spike || 55) * 0.8).sort((a, b) => b.spike - a.spike).slice(0, 10);
  const daily = await srDaily(env, toGrade.map((r) => r.s), ak ? 8 : 5);
  const macro = (await kget(env, "ms:macro", null)) || {}, hist = await kget(env, "ms:short", { r: {} }), model = await kget(env, "ms:model", null), errs = await kget(env, "ms:errs", null);
  const cands = await kget(env, "ms:cands", []), cMap = {}; for (const c of cands) cMap[c.s] = c;
  for (const r of toGrade) {
    const c = cMap[r.s] || {};
    const g = srGrade300(daily[r.s], r._live, { short: hist.r[r.s] || [], llm: c.llm, news7: c.news7, regime: macro.regime, dtc: c.si ? c.si.dtc : null, sec: c.sec ? { dilution: !!c.sec.dilution, late: c.sec.late, stale: c.sec.stale } : null, model, errs });
    if (!g) continue;
    Object.assign(r, { total: g.total, human: g.human, ai: g.ai, moonshot: g.moonshot, parts: g.parts, pat: g.pat, prob: g.prob, hi: g.fc ? g.fc.high : null, lo: g.fc ? g.fc.low : null,
      driver: (c.llm && c.llm.driver) || autoDriver(g.f, g.pat), risk: (c.llm && c.llm.risk) || "", offering: !!(c.sec && c.sec.dilution), graded: Date.now() });
  }
  // merge with earlier rows from today
  const merged = {}; for (const r of prevRows) if (Date.now() - r.ts < 90 * 60000) merged[r.s] = r;
  for (const r of fresh) { const o = merged[r.s]; if (o && r.total == null && o.total != null && Date.now() - (o.graded || 0) < 30 * 60000) Object.assign(r, { total: o.total, human: o.human, ai: o.ai, moonshot: o.moonshot, parts: o.parts, pat: o.pat, prob: o.prob, hi: o.hi, lo: o.lo, driver: o.driver, risk: o.risk, offering: o.offering, graded: o.graded }); merged[r.s] = r; }
  const minSpike = cfg.sr_min_spike || 55;
  const rows = Object.values(merged).map((r) => { delete r._live; r.pick = r.spike >= minSpike && r.total != null && r.total >= cfg.ms_min_score && !r.dump && !r.offering && !(r.pat && r.pat.frd > 0.5) && r.price >= cfg.ms_min_price && (cfg.sr_any_price || r.price <= cfg.ms_max_price * 1.1) && (r.chg || 0) <= (cfg.sr_max_day_chg || 80); r.combo = Math.round(((r.spike / 100) * 0.5 + ((r.total || 0) / 300) * 0.5) * 1000) / 10; return r; })
    .sort((a, b) => (b.pick - a.pick) || (b.combo - a.combo)).slice(0, 40);
  // new picks: log them, alert, and flag a trade run
  const prevPick = new Set(prevRows.filter((r) => r.pick).map((r) => r.s));
  const logged = new Set((await all(env, "SELECT DISTINCT sym FROM spikes WHERE et_date = ?", e.date)).map((r) => r.sym));
  const newPicks = rows.filter((r) => r.pick && !prevPick.has(r.s) && !logged.has(r.s));
  if (newPicks.length) {
    await run(env, "INSERT INTO spikes (ts, et_date, sym, session, spike, total, rvol, burst, move5, chg, type, price) SELECT json_extract(value,'$.ts'), json_extract(value,'$.d'), json_extract(value,'$.s'), json_extract(value,'$.session'), json_extract(value,'$.spike'), json_extract(value,'$.total'), json_extract(value,'$.rvol'), json_extract(value,'$.burst'), json_extract(value,'$.move5'), json_extract(value,'$.chg'), json_extract(value,'$.type'), json_extract(value,'$.price') FROM json_each(?)",
      JSON.stringify(newPicks.map((r) => ({ ts: Date.now(), d: e.date, s: r.s, session, spike: r.spike, total: r.total, rvol: r.rvol, burst: r.burst, move5: r.move5, chg: r.chg, type: r.type, price: r.price }))));
    await srAlert(cfg, newPicks.slice(0, 6).map((r) => r.s + " $" + fmt(r.price, r.price < 1 ? 4 : 2) + " | spike " + r.spike + "/100 | score " + r.total + "/300 | " + (r.rvol != null ? r.rvol.toFixed(1) + "x rel vol, " : "") + r.burst + "x burst, " + (r.move5 >= 0 ? "+" : "") + r.move5 + "% in 5 min | " + r.type));
    if (session === "regular" && cfg.sr_autotrade !== false && cfg.running && Date.now() - (await kget(env, "sr:lastTrade", 0)) > 8 * 60000) { await kset(env, "ms:tradeDue", Date.now()); await kset(env, "sr:spikeDue", 1); }
  }
  const log = (sameDay && st.log ? st.log : []).concat(newPicks.map((r) => ({ ts: Date.now(), t: r.s + " spike " + r.spike + "/100, score " + r.total + "/300 (" + r.type + ")" }))).slice(-25);
  await kset(env, "sr:state", { date: e.date, ts: Date.now(), session, src: src || (ak ? "Alpaca" : "Yahoo"), sweep, swept, cursor: (cur + rot.length) % Math.max(1, rest.length), checked: batch.length, watching: uniq.length, rows, log });
  return batch.length + " stocks checked, " + rows.filter((r) => r.spike >= minSpike).length + " spiking, " + rows.filter((r) => r.pick).length + " picks" + (newPicks.length ? " (" + newPicks.length + " new)" : "");
}
async function srLabel(env) {
  const rows = await all(env, "SELECT id, sym, et_date, price FROM spikes WHERE label IS NULL AND ts < ? ORDER BY id LIMIT 40", Date.now() - 3 * 864e5);
  if (!rows.length) return 0;
  const bars = {}; await Promise.all([...new Set(rows.map((r) => r.sym))].slice(0, 25).map(async (s) => { try { bars[s] = (await yahooBars(s, "1mo")).bars; } catch (e) {} }));
  const done = [];
  for (const r of rows) {
    const b = bars[r.sym]; if (!b || !r.price) continue;
    const after = b.filter((x) => etNow(new Date(x.t)).date >= r.et_date).slice(0, 3); if (after.length < 3) continue;
    const mx = Math.max(...after.map((x) => x.h)), c0 = after[0].c;
    done.push({ id: r.id, label: mx / r.price - 1 >= 0.1 ? 1 : 0, max_ret: mx / r.price - 1, ret_close: c0 / r.price - 1 });
  }
  if (done.length) {
    const sub = (f) => "(SELECT json_extract(value, '$." + f + "') FROM json_each(?1) WHERE json_extract(value, '$.id') = spikes.id)";
    await run(env, "UPDATE spikes SET label = " + sub("label") + ", max_ret = " + sub("max_ret") + ", ret_close = " + sub("ret_close") + " WHERE id IN (SELECT json_extract(value, '$.id') FROM json_each(?1))", JSON.stringify(done));
  }
  return done.length;
}
async function srStateOut(env) {
  const st = await kget(env, "sr:state", null), cfg = await getCfg(env);
  const tr = await one(env, "SELECT COUNT(*) n, AVG(label) hit, AVG(max_ret) mr, AVG(ret_close) rc FROM spikes WHERE label IS NOT NULL");
  const today = await one(env, "SELECT COUNT(*) n FROM spikes WHERE et_date = ?", etNow().date);
  const tv = ((await kget(env, "sr:tv", [])) || []).slice(-8);
  const hook = await srHookToken(env);
  return { state: st ? { ts: st.ts, session: st.session, src: st.src, checked: st.checked, watching: st.watching, swept: st.swept, sweepN: (st.sweep || []).length, rows: st.rows || [], log: (st.log || []).slice(-10), date: st.date } : null,
    track: tr, today: today ? today.n : 0, tv, alpaca: !!(await kget(env, "alpaca", "")), hook_path: "/hook/tv/" + hook, on: cfg.sr_on !== false };
}
async function srHookToken(env) { return (await hmacS(env, "tv-hook")).replace(/[^A-Za-z0-9]/g, "").slice(0, 28); }
async function srTvHook(env, request) {
  const hr = "tvh:" + Math.floor(Date.now() / 3600000), n = await kget(env, hr, 0);
  if (n > 300) return json({ error: "rate limited" }, 429);
  await kset(env, hr, n + 1);
  const raw = (await request.text()).slice(0, 4000); let d = null; try { d = JSON.parse(raw); } catch (e) {}
  let sym = d ? String(d.ticker || d.symbol || d.sym || "") : ""; if (!sym) { const m = raw.match(/\b[A-Z]{1,5}\b/); sym = m ? m[0] : ""; }
  sym = sym.toUpperCase().replace(/^[A-Z]+:/, "").trim();
  if (!/^[A-Z]{1,5}$/.test(sym)) return json({ error: "no ticker in the alert" }, 400);
  const item = { s: sym, ts: Date.now(), price: d ? pnum(d.close || d.price) : null, vol: d ? pnum(d.volume) : null, note: String((d && (d.note || d.message || d.alert)) || (!d ? raw : "") || "TradingView alert").slice(0, 120) };
  const list = ((await kget(env, "sr:tv", [])) || []).filter((x) => Date.now() - x.ts < 6 * 3600e3); list.push(item);
  await kset(env, "sr:tv", list.slice(-50));
  return json({ ok: true, ticker: sym });
}

// ---- Your Claude Console agent (Managed Agents API) ----
const MA_BETA = "managed-agents-2026-04-01";
function maHeaders(key, extra) { return { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-beta": MA_BETA, "content-type": "application/json", ...(extra || {}) }; }
async function maReq(key, method, path, body) {
  const r = await fetch("https://api.anthropic.com" + path, { method, headers: maHeaders(key), body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error("Agent API " + r.status + ": " + ((d && d.error && d.error.message) || "error"));
  return d;
}
async function maEnv(env, key) {
  const id = await kget(env, "agent:env", "");
  if (id) return id;
  const d = await maReq(key, "POST", "/v1/environments", { name: "novion-trader", config: { type: "cloud", networking: { type: "unrestricted" } } });
  await kset(env, "agent:env", d.id);
  return d.id;
}
async function agentRun(env, task, text, maxMs) {
  const cfg = await getCfg(env), key = await getAiKey(env);
  if (!cfg.agent_id) throw new Error("no agent is connected");
  if (!key) throw new Error("add your Anthropic API key first");
  let envId = await maEnv(env, key), s;
  try { s = await maReq(key, "POST", "/v1/sessions", { agent: cfg.agent_id, environment_id: envId, title: "Novion Trader: " + task, metadata: { app: "novion-trader", task } }); }
  catch (e) { if (!/environment/i.test(e.message)) throw e; await kset(env, "agent:env", ""); envId = await maEnv(env, key); s = await maReq(key, "POST", "/v1/sessions", { agent: cfg.agent_id, environment_id: envId, title: "Novion Trader: " + task, metadata: { app: "novion-trader", task } }); }
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), maxMs || 150000), msgs = [];
  let stop = "", err = "", started = false;
  try {
    const sr = await fetch("https://api.anthropic.com/v1/sessions/" + s.id + "/events/stream", { headers: maHeaders(key, { accept: "text/event-stream" }), signal: ctrl.signal });
    if (!sr.ok) throw new Error("agent stream answered " + sr.status);
    await maReq(key, "POST", "/v1/sessions/" + s.id + "/events", { events: [{ type: "user.message", content: [{ type: "text", text }] }] });
    const rd = sr.body.getReader(), dec = new TextDecoder();
    let buf = "", done = false;
    while (!done) {
      const rr = await rd.read(); if (rr.done) break;
      buf += dec.decode(rr.value, { stream: true });
      let i;
      while (!done && (i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = chunk.split("\n").filter((l) => l.indexOf("data:") === 0).map((l) => l.slice(5).trim()).join("\n");
        if (!data) continue;
        let ev; try { ev = JSON.parse(data); } catch (e) { continue; }
        const t = ev.type || "";
        if (t === "agent.message") { started = true; const tx = (ev.content || []).filter((b) => b.type === "text").map((b) => b.text).join(""); if (tx) msgs.push(tx); }
        else if (t.indexOf("agent.") === 0 || t === "session.status_running") started = true;
        else if (t === "session.error") err = (ev.error && ev.error.message) || "agent error";
        else if (t === "session.status_terminated") { stop = "terminated"; done = true; }
        else if (t === "session.status_idle" && started) { stop = (ev.stop_reason && ev.stop_reason.type) || "end_turn"; done = true; }
      }
    }
    try { await rd.cancel(); } catch (e) {}
  } catch (e) {
    if (!msgs.length) throw new Error(ctrl.signal.aborted ? "it took longer than " + Math.round((maxMs || 150000) / 1000) + " seconds" : e.message);
  } finally { clearTimeout(timer); }
  await kset(env, "agent:last", { ts: Date.now(), task, session: s.id, stop, err, chars: msgs.join("").length });
  if (!msgs.length) throw new Error(err || "it replied with no text" + (stop ? " (" + stop + ")" : ""));
  return { text: msgs.join("\n"), last: msgs[msgs.length - 1], session: s.id, stop };
}
async function agentInfo(key, id) { const a = await maReq(key, "GET", "/v1/agents/" + encodeURIComponent(id)); return { name: String(a.name || id).slice(0, 80), model: String((a.model && (a.model.id || a.model)) || "").slice(0, 60) }; }

// ===================== Top 3: hold the top-ranked stocks for a 5-10% gain =====================
// Every minute while the market is open, the cron wakes a fresh invocation (via the SELF binding) that:
// 1) fills up to t3_n slots from Moonshot's ranked list, 2) checks prices every t3_poll_s seconds for ~54s,
// 3) takes profit at t3_max_gain, or once a trade has reached t3_min_gain, when it falls back to t3_min_gain
// or gives back t3_trail points from its high. The scalp stop-loss and flatten-before-close still apply.
async function t3Kick(env) {
  await ensureSchema(env);
  const cfg = await getCfg(env);
  if (!cfg.t3_on || !cfg.running || !marketOpen() || !env.SELF) return;
  if ((cfg.runner || "cloud") !== (env.RUNNER_ID || "cloud")) return;
  if (Date.now() - (await kget(env, "t3:lock", 0)) < 55000) return;
  const sig = await hmacS(env, "t3:" + Math.floor(Date.now() / 60000));
  await env.SELF.fetch("https://novion-trader/__t3", { method: "POST", headers: { "x-t3": sig } });
}
async function t3Auth(env, request) {
  const got = request.headers.get("x-t3") || "", m = Math.floor(Date.now() / 60000);
  for (const k of [m, m - 1]) if (timingEq(await sha(got), await sha(await hmacS(env, "t3:" + k)))) return true;
  return false;
}
// ---- AI-set 1:1 stop/target plan + quick profit (3-10% inside the first hour) ----
function planPct(x, d) { x = Number(x); return Math.round(Math.max(3, Math.min(15, isFinite(x) && x > 0 ? x : (d || 5))) * 10) / 10; }
async function planGet(env, s) { try { return (await kget(env, "plan:" + s, null)) || null; } catch (e) { return null; } }
async function planSet(env, s, pct, src) { try { await kset(env, "plan:" + s, { pct: planPct(pct), src: src || "AI", ts: Date.now() }); } catch (e) {} }
async function plansFor(env, snap) { const o = {}; try { for (const p of ((snap && snap.positions) || [])) { const x = await planGet(env, p.symbol); if (x) o[p.symbol] = x; } } catch (e) {} return o; }
function planWhy(plan, pp, holdMin) {
  const pct = planPct(plan && plan.pct, 5), who = (plan && plan.src) || "default";
  if (pp <= -pct) return "Stop-loss (1:1 with the target): down " + pp.toFixed(1) + "%, the " + pct + "% stop set at entry (" + who + ").";
  if (holdMin >= 1 && holdMin < 60 && pp >= 3) return "Quick profit: up " + pp.toFixed(1) + "% after " + Math.round(holdMin) + " minutes (rule: close any 3-10% gain inside the first hour).";
  if (pp >= pct) return "Take-profit (1:1 with the stop): up " + pp.toFixed(1) + "%, the " + pct + "% target set at entry (" + who + ").";
  return null;
}
async function t3Sell(env, mode, s, P, px, why, e) {
  const pend = await one(env, "SELECT COUNT(*) n FROM orders WHERE mode = ? AND symbol = ? AND side = 'SELL' AND ts > ? AND UPPER(COALESCE(status, '')) NOT IN " + SETTLED_SQL, mode, s, Date.now() - 864e5);
  if (pend && pend.n) { P.selling = true; return "A sell for " + s + " is already working."; }
  const c = { ts: Date.now(), mode, kind: "top3", status: "ok", view: s + ": " + why, proposals: [], notes: [], engine: "Top 3 rules" };
  c.id = await startCycle(env, c);
  const ref = { symbol: s, side: "SELL", source: "t3", thesis: why, ok: true, why: "" }; c.proposals.push(ref);
  const a = { symbol: s, side: "SELL", qty: P.qty, price: px, limit: roundP(px * 0.99), source: "t3", reason: why, ref };
  const r = await placeOrder(env, mode, a, c.id, e.date);
  ref.sent = true; ref.qty = a.qty; ref.limit = a.limit; ref.order_status = r.status; ref.order_error = r.err;
  if (r.status === "REJECTED") { c.status = "error"; c.error = r.err; } else P.selling = true;
  await finishCycle(env, c);
  return r.status === "REJECTED" ? "Sell for " + s + " was rejected: " + r.err : "Sold " + P.qty + " " + s + ". " + why;
}
async function t3Run(env) {
  const t0 = Date.now(), cfg = await getCfg(env), mode = cfg.mode, e = etNow(), log = [];
  if (!cfg.t3_on || !cfg.running || !marketOpen()) return { skipped: "Top 3 is off or the market is closed." };
  if (Date.now() - (await kget(env, "t3:lock", 0)) < 55000) return { skipped: "Already running." };
  if (!(await getCreds(env, mode))) { await kset(env, "t3:status", { ts: Date.now(), mode, checks: 0, log: ["Connect your Webull " + mode + " keys so Top 3 can trade."] }); return { skipped: "No Webull keys." }; }
  await kset(env, "t3:lock", Date.now());
  const pos = (await kget(env, "t3:pos", {})) || {};
  let checks = 0;
  try {
    const snap = await snapshotAccount(env, mode), bySym = {};
    for (const p of snap.positions) bySym[p.symbol] = p;
    for (const s of Object.keys(pos)) {
      const p = bySym[s];
      if (p && p.qty > 0) { pos[s].qty = p.qty; if (p.cost) pos[s].cost = p.cost; pos[s].filled = true; if (pos[s].day !== e.date) { pos[s].day = e.date; pos[s].days = (pos[s].days || 0) + 1; } }
      else if (pos[s].filled || Date.now() - pos[s].ts > 15 * 60000) delete pos[s];
    }
    const n = Math.max(1, Math.round(Number(cfg.t3_n) || 3));
    const late = e.mins >= 945, holdDays = Math.max(0, Math.round(Number(cfg.t3_hold_days) || 0)), t3Stop = Math.max(0, Number(cfg.t3_stop) || 0);
    const flatten = !!cfg.sc_flatten && !holdDays && late;
    if (Object.keys(pos).length < n && !flatten && e.mins < 930) {
      const rank = await kget(env, "ms:rank", null);
      if (!rank || Date.now() - rank.ts > 20 * 3600e3) log.push("No fresh Moonshot ranking yet, so no new Top 3 buys.");
      else {
        await refreshOrders(env, mode, 10).catch(() => {});
        const pending = new Set((await all(env, "SELECT symbol FROM orders WHERE mode = ? AND ts > ? AND UPPER(COALESCE(status, '')) NOT IN " + SETTLED_SQL, mode, Date.now() - 864e5)).map((o) => o.symbol));
        const doneToday = new Set((await all(env, "SELECT DISTINCT symbol FROM orders WHERE mode = ? AND et_date = ? AND source = 't3' AND side = 'BUY' AND status != 'REJECTED'", mode, e.date)).map((o) => o.symbol));
        let cands = (rank.rows || []).filter((r) => r.s && r.total >= cfg.ms_min_score).sort((a, b) => a.rank - b.rank)
          .filter((r) => !pos[r.s] && !bySym[r.s] && !pending.has(r.s) && !doneToday.has(r.s));
        if (cfg.bo_gate !== false) { const sr = await kget(env, 'sr:state', null), seen = new Set(); const live = ((sr && sr.date === e.date && sr.rows) || []).filter((x) => x.pick && !pos[x.s] && !bySym[x.s] && !pending.has(x.s) && !doneToday.has(x.s)).map((x) => ({ s: x.s, total: x.total, rank: 0, price: x.price })); cands = [...live, ...cands].filter((x) => !seen.has(x.s) && seen.add(x.s)); cands = await boFilter(env, cfg, cands, n - Object.keys(pos).length, log); } else cands = cands.slice(0, n - Object.keys(pos).length);
        if (!cands.length && Object.keys(pos).length < n) log.push("No more ranked stocks with a score of at least " + cfg.ms_min_score + " to fill the open Top 3 slots today.");
        let qs = {}; if (cands.length && Date.now() >= (Number(await kget(env, "t3:qdown", 0)) || 0)) { try { qs = await quotes(env, mode, cands.map((r) => r.s)); } catch (err) { log.push("Live quotes failed, using scan prices: " + err.message); await kset(env, "t3:qdown", Date.now() + 600000).catch(() => {}); } }
        let invested = snap.invested || 0, cash = Number(snap.buying_power ?? snap.cash ?? 0);
        const cyc = { ts: Date.now(), mode, kind: "top3", status: "ok", view: "", proposals: [], notes: [], engine: "Top 3 rules" }; let cid = null;
        for (const r of cands) {
          const px = (qs[r.s] && qs[r.s].price) || r.price;
          const ref = { symbol: r.s, side: "BUY", source: "t3", thesis: "Top 3: Moonshot rank #" + r.rank + " (" + Math.round(r.total) + "/300). Holding for a " + cfg.t3_min_gain + "-" + cfg.t3_max_gain + "% gain." + (r._bo ? " Breakout entry: " + r._bo + "." : ""), ok: false, why: "" };
          cyc.proposals.push(ref);
          if (!px) { ref.why = "No price for " + r.s + "."; continue; }
          const usd = cfg.all_in === true ? Math.max(0, cash / 1.015) : Math.min(Number(cfg.t3_usd) || cfg.max_trade_usd, cash, cfg.max_total_usd - invested);
          const qty = cfg.fractional ? Math.floor((usd / px) * 1000) / 1000 : Math.floor(usd / px);
          if (!(qty > 0)) { ref.why = "Not enough buying power or room under your $" + cfg.max_total_usd + " total limit."; log.push(r.s + ": " + ref.why); continue; }
          if (cid === null) { cid = await startCycle(env, cyc); cyc.id = cid; }
          const a = { symbol: r.s, side: "BUY", qty, price: px, limit: roundP(px * 1.01), source: "t3", reason: ref.thesis, ref };
          const res = await placeOrder(env, mode, a, cid, e.date);
          ref.sent = true; ref.qty = qty; ref.limit = a.limit; ref.order_status = res.status; ref.order_error = res.err; ref.ok = res.status !== "REJECTED";
          if (ref.ok) { const tp3 = planPct(Math.min(15, (r.hi && px && r.hi > px) ? ((r.hi / px - 1) * 100) / 3 : 5), 5); await planSet(env, r.s, tp3, "AI forecast"); pos[r.s] = { ts: Date.now(), rank: r.rank, score: Math.round(r.total), entry: px, qty, peak: 0, filled: false, plan: { pct: tp3, src: "AI forecast" } }; invested += qty * px; cash -= qty * px; log.push("Bought " + qty + " " + r.s + " near $" + px + " (rank #" + r.rank + ")."); }
          else log.push("Buy for " + r.s + " was rejected: " + (res.err || "unknown error"));
          await sleep(300);
        }
        if (cid !== null) { cyc.view = log.join(" ").slice(0, 600); await finishCycle(env, cyc); }
      }
    }
    await kset(env, "t3:pos", pos);
    const poll = Math.max(2, Number(cfg.t3_poll_s) || 3) * 1000, until = t0 + 54000;
    const posGap = Math.max(poll, 6000); let qDown = Number(await kget(env, "t3:qdown", 0)) || 0, qWarned = false, posTs = 0, posWarned = false;
    let firstPos = {}; for (const p of snap.positions) if (p.last > 0) firstPos[p.symbol] = { price: p.last, change_pct: null, src: "positions" };
    while (Date.now() < until) {
      const live = Object.keys(pos).filter((s) => pos[s].filled && pos[s].qty > 0 && !pos[s].selling);
      if (!live.length) break;
      const tick = Date.now();
      let q = {};
      if (Date.now() >= qDown) {
        try { q = await quotes(env, mode, live); checks++; }
        catch (err) { qDown = Date.now() + 600000; await kset(env, "t3:qdown", qDown).catch(() => {}); if (!qWarned) { qWarned = true; log.push("Price check failed: " + String(err.message || err).trim() + ". Using Webull position prices for the next 10 minutes."); } }
      }
      if (!live.every((s) => q[s] && q[s].price)) {
        let pq = null;
        if (firstPos) { pq = firstPos; firstPos = null; posTs = Date.now(); }
        else if (Date.now() - posTs >= posGap) { posTs = Date.now(); try { pq = await posQuotes(env, mode); } catch (err) { if (!posWarned) { posWarned = true; log.push("Position price check failed: " + String(err.message || err).trim()); } } }
        if (pq) { let used = 0; for (const s of live) if (!(q[s] && q[s].price) && pq[s] && pq[s].price) { q[s] = pq[s]; used++; } if (used) checks++; }
      }
      for (const s of live) {
        const P = pos[s], px = q[s] && q[s].price; if (!px) continue;
        const cost = P.cost || P.entry, pct = (px / cost - 1) * 100;
        P.last = px; P.pct = Math.round(pct * 100) / 100; P.peak = Math.max(P.peak || 0, P.pct); P.seen = Date.now();
        let why = P.filled ? planWhy(P.plan || { pct: 5, src: "default" }, pct, (Date.now() - P.ts) / 60000) : null;
        if (why) {}
        else if (cfg.pop_on !== false && P.filled && Date.now() - P.ts <= (Number(cfg.pop_min) || 5) * 60000 && pct >= (Number(cfg.pop_pct) || 5)) why = "Quick pop: up " + pct.toFixed(1) + "% within " + ((Date.now() - P.ts) / 60000).toFixed(1) + " minutes of buying, so it takes the profit.";
        else if (pct >= cfg.t3_max_gain) why = "Top 3 take-profit: up " + pct.toFixed(1) + "% (target " + cfg.t3_max_gain + "%).";
        else if (t3Stop > 0 && !P.plan && pct <= -t3Stop) why = "Top 3 stop-loss: down " + pct.toFixed(1) + "% (limit " + t3Stop + "%).";
        else if (P.peak >= cfg.t3_min_gain && (pct <= P.peak - Math.max(cfg.t3_trail, (Number(cfg.runner_trail_frac) || 0) * P.peak) || pct <= (cfg.bo_gate !== false ? cfg.t3_min_gain * 0.5 : cfg.t3_min_gain))) why = "Top 3 take-profit: reached +" + P.peak.toFixed(1) + "%, now +" + pct.toFixed(1) + "%, locking it in.";
        else if (flatten) why = "Flat before the close: the Top 3 trade didn't reach its target today (" + pct.toFixed(1) + "%).";
        else if (holdDays && late && (P.days || 1) >= holdDays) why = "Top 3 time exit: held " + (P.days || 1) + " trading days without reaching +" + cfg.t3_max_gain + "% (" + pct.toFixed(1) + "%).";
        if (why) log.push(await t3Sell(env, mode, s, P, px, why, e));
      }
      const wait = poll - (Date.now() - tick);
      if (Date.now() + Math.max(wait, 0) >= until) break;
      if (wait > 0) await sleep(wait);
    }
    await kset(env, "t3:pos", pos);
    return { ok: true, checks, held: Object.keys(pos).length };
  } catch (err) {
    log.push("Top 3 error: " + String(err.message || err));
    return { error: String(err.message || err) };
  } finally {
    const prev = (await kget(env, "t3:status", null)) || {};
    const keep = log.length ? [...log.map((l) => new Date().toISOString().slice(11, 19) + "Z " + l), ...(prev.log || [])].slice(0, 30) : (prev.log || []);
    await kset(env, "t3:status", { ts: Date.now(), mode, checks, poll_s: Number(cfg.t3_poll_s) || 3, log: keep });
    await kset(env, "t3:lock", 0);
  }
}


// ---- Performance tracker ----
const PERF_PAGE = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Performance - Novion Trader</title><style>\n*{box-sizing:border-box}body{margin:0;background:#0b0f1a;color:#e8ecf5;font:15px/1.45 -apple-system,system-ui,sans-serif}.w{max-width:720px;margin:0 auto;padding:16px}a{color:#7aa2ff;text-decoration:none}h1{font-size:22px;margin:8px 0 12px}h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#8d97b3;margin:20px 0 8px}.tabs{display:flex;gap:8px;margin-bottom:12px}.tabs button{flex:1;padding:9px;border-radius:10px;border:1px solid #26304a;background:#131a2b;color:#e8ecf5;font-size:14px}.tabs button.on{background:#2d5bff;border-color:#2d5bff}.card{background:#131a2b;border:1px solid #26304a;border-radius:14px;padding:12px 14px}.r{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #1c2640}.r:last-child{border:0}.g{color:#3ddc97}.b{color:#ff6b6b}.m{color:#8d97b3}.bar{height:8px;background:#1c2640;border-radius:8px;overflow:hidden;margin:8px 0 4px}.bar i{display:block;height:100%;background:#2d5bff}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:6px 4px;text-align:right;border-bottom:1px solid #1c2640}th:first-child,td:first-child{text-align:left}th{color:#8d97b3;font-weight:500}.v{padding:10px 12px;border-radius:12px;margin:10px 0;background:#1a2340}.gs{padding:8px 0;border-bottom:1px solid #1c2640}.gs:last-child{border:0}.btn{margin-top:10px;padding:9px 12px;border-radius:10px;border:1px solid #26304a;background:#131a2b;color:#e8ecf5;font-size:14px}\n</style></head><body><div class=\"w\"><a href=\"/\">&larr; Back to Novion Trader</a><h1>Performance</h1><div class=\"tabs\"><button id=\"bp\">Paper</button><button id=\"bl\">Live</button></div><div id=\"o\" class=\"m\">Loading...</div><div id=\"g\"></div></div><script>\nvar cur=null;\nfunction esc(s){return String(s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}\nfunction money(v){return (v<0?'-':'')+'$'+Math.abs(v).toFixed(2);}\nfunction pct(v){return (v>0?'+':'')+v.toFixed(2)+'%';}\nfunction cl(v){return v>0?'g':v<0?'b':'';}\nfunction row(a,b,c){return '<div class=\"r\"><span>'+a+'</span><b class=\"'+(c||'')+'\">'+b+'</b></div>';}\nfunction grp(title,rows){\n  if(!rows.length)return '';\n  var h='<h2>'+title+'</h2><div class=\"card\"><table><tr><th></th><th>Trades</th><th>Win %</th><th>Avg</th><th>P/L</th></tr>';\n  rows.forEach(function(r){h+='<tr><td>'+esc(r.label)+'</td><td>'+r.n+'</td><td>'+r.winRate.toFixed(0)+'%</td><td class=\"'+cl(r.avgPct)+'\">'+pct(r.avgPct)+'</td><td class=\"'+cl(r.pnl)+'\">'+money(r.pnl)+'</td></tr>';});\n  return h+'</table></div>';\n}\nfunction render(d){\n  var o=document.getElementById('o');\n  if(d.error){o.textContent=d.error;return;}\n  cur=d.mode;\n  document.getElementById('bp').className=d.mode==='paper'?'on':'';\n  document.getElementById('bl').className=d.mode==='live'?'on':'';\n  var s=d.summary,h='';\n  var p=Math.min(100,Math.round(d.closed/d.target*100));\n  h+='<div class=\"card\">'+row('Closed trades',d.closed+' of '+d.target+' for a first read')+'<div class=\"bar\"><i style=\"width:'+p+'%\"></i></div>'+row('Open positions',d.open)+'</div>';\n  h+='<div class=\"v\">'+esc(d.verdict)+'</div>';\n  if(s){\n    h+='<h2>Summary</h2><div class=\"card\">'+row('Win rate',s.winRate.toFixed(1)+'%')+row('Average win',pct(s.avgWin),'g')+row('Average loss',pct(s.avgLoss),'b')+row('Expectancy per trade',pct(s.expectancy),cl(s.expectancy))+row('Profit factor',s.profitFactor==null?'n/a':s.profitFactor.toFixed(2))+row('Total P/L',money(s.pnl),cl(s.pnl))+row('Worst drawdown',money(-s.maxDrawdown),s.maxDrawdown>0?'b':'')+row('Longest losing streak',s.maxLossStreak)+row('Average hold',s.avgHoldMin.toFixed(0)+' min')+'</div>';\n  }\n  h+=grp('By Moonshot score',d.byScore)+grp('By exit type',d.byExit);\n  if(d.recent.length){\n    h+='<h2>Recent trades</h2><div class=\"card\"><table><tr><th>Stock</th><th>Score</th><th>Return</th><th>P/L</th></tr>';\n    d.recent.forEach(function(t){h+='<tr><td>'+esc(t.symbol)+'</td><td>'+(t.score==null?'-':t.score)+'</td><td class=\"'+cl(t.pct)+'\">'+pct(t.pct)+'</td><td class=\"'+cl(t.pnl)+'\">'+money(t.pnl)+'</td></tr>';});\n    h+='</table></div>';\n  }\n  h+='<p class=\"m\" style=\"font-size:12px\">Paper fills are cleaner than real ones, and fees are not included. Based on filled orders only.</p>';\n  o.innerHTML=h;\n}\nfunction load(m){\n  fetch('/api/performance'+(m?'?mode='+m:''),{headers:{'x-tr':'1'}}).then(function(r){return r.json();}).then(render).catch(function(e){document.getElementById('o').textContent='Could not load: '+e.message;});\n}\nfunction loadG(){\n  fetch('/api/gainers',{headers:{'x-tr':'1'}}).then(function(r){return r.json();}).then(function(d){\n    var h='<h2>Daily top-gainer study</h2><div class=\"card\">';\n    if(!d.studies||!d.studies.length){h+='<span class=\"m\">No studies yet. The first one runs after the close today.</span>';}\n    else{\n      if(d.stats){h+='<div class=\"m\" style=\"font-size:13px;margin-bottom:6px\">'+d.stats.n+' studied. Average run after breakout: '+(d.stats.avgCapture==null?'n/a':'+'+d.stats.avgCapture.toFixed(0)+'%')+'. Average worst dip: '+(d.stats.avgDip==null?'n/a':d.stats.avgDip.toFixed(0)+'%')+'.</div>';}\n      d.studies.slice(0,8).forEach(function(s){h+='<div class=\"gs\"><b>'+esc(s.sym)+'</b> <span class=\"'+cl(s.chg)+'\">'+pct(s.chg)+'</span> <span class=\"m\">'+esc(s.date)+' #'+s.rank+' ('+esc(s.src)+')</span><div class=\"m\" style=\"font-size:13px\">'+esc(s.line)+(s.takeaway?' <span style=\"color:#e8ecf5\">'+esc(s.takeaway)+'</span>':'')+'</div></div>';});\n    }\n    h+='</div><button class=\"btn\" id=\"gs\">Study today’s gainers now</button><span id=\"gm\" class=\"m\" style=\"margin-left:8px;font-size:13px\"></span>';\n    document.getElementById('g').innerHTML=h;\n    document.getElementById('gs').onclick=function(){\n      document.getElementById('gm').textContent='Studying...';\n      fetch('/api/gainers/study',{method:'POST',headers:{'x-tr':'1','content-type':'application/json'},body:'{}'}).then(function(r){return r.json();}).then(function(x){document.getElementById('gm').textContent=x.error||(x.ok?'Done: '+x.studied.join(', '):x.skipped||'Done');loadG();}).catch(function(e){document.getElementById('gm').textContent=e.message;});\n    };\n  }).catch(function(){});\n}\ndocument.getElementById('bp').onclick=function(){load('paper');};\ndocument.getElementById('bl').onclick=function(){load('live');};\nload();loadG();\n</script></body></html>";
function perfGroup(trades, keyFn) {
  const m = new Map();
  for (const t of trades) { const k = keyFn(t); if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
  return [...m.entries()].map(([label, a]) => ({ label, n: a.length, winRate: (a.filter((t) => t.pnl > 0).length / a.length) * 100, avgPct: a.reduce((s, t) => s + t.pct, 0) / a.length, pnl: a.reduce((s, t) => s + t.pnl, 0) }));
}
async function perfStats(env, mode) {
  const rows = await all(env, "SELECT ts, symbol, side, qty, filled_qty, filled_price, ref_price, limit_price, reason, status FROM orders WHERE mode = ? AND (UPPER(COALESCE(status, '')) = 'FILLED' OR COALESCE(filled_qty, 0) > 0) ORDER BY ts, id", mode);
  const lots = {}, trades = [];
  for (const o of rows) {
    const qty = Number(o.filled_qty > 0 ? o.filled_qty : o.qty) || 0, px = Number(o.filled_price > 0 ? o.filled_price : (o.ref_price || o.limit_price)) || 0;
    if (!(qty > 0) || !(px > 0)) continue;
    const s = o.symbol;
    if (o.side === "BUY") { const m = /\((\d+)\/300\)/.exec(o.reason || ""); (lots[s] = lots[s] || []).push({ qty, px, ts: o.ts, score: m ? Number(m[1]) : null }); continue; }
    let left = qty; const L = lots[s] || [];
    const why = String(o.reason || "").toLowerCase();
    const exit = /stop/.test(why) ? "Stop-loss" : /take-profit|locking/.test(why) ? "Take-profit" : /flatten|close|end of day/.test(why) ? "End of day" : "Other";
    while (left > 1e-9 && L.length) {
      const lot = L[0], q = Math.min(left, lot.qty), pnl = (px - lot.px) * q;
      trades.push({ symbol: s, qty: q, entry: lot.px, exit: px, pnl, pct: (px / lot.px - 1) * 100, holdMin: Math.max(0, (o.ts - lot.ts) / 60000), score: lot.score, exitType: exit, ts: o.ts });
      lot.qty -= q; left -= q; if (lot.qty <= 1e-9) L.shift();
    }
  }
  const open = Object.values(lots).filter((a) => a.length).length;
  const n = trades.length, wins = trades.filter((t) => t.pnl > 0), losses = trades.filter((t) => t.pnl <= 0);
  let summary = null, verdict = "No closed trades yet. Stats appear after the first buy and sell finish.";
  if (n) {
    const avg = (a, f) => (a.length ? a.reduce((s, t) => s + f(t), 0) / a.length : 0);
    const gw = wins.reduce((s, t) => s + t.pnl, 0), gl = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
    let cum = 0, peak = 0, dd = 0, streak = 0, ms = 0;
    for (const t of trades) { cum += t.pnl; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum); if (t.pnl <= 0) { streak++; ms = Math.max(ms, streak); } else streak = 0; }
    summary = { winRate: (wins.length / n) * 100, avgWin: avg(wins, (t) => t.pct), avgLoss: avg(losses, (t) => t.pct), expectancy: avg(trades, (t) => t.pct), profitFactor: gl > 0 ? gw / gl : null, pnl: trades.reduce((s, t) => s + t.pnl, 0), maxDrawdown: dd, maxLossStreak: ms, avgHoldMin: avg(trades, (t) => t.holdMin) };
    if (n < 100) verdict = "Too early to judge: " + n + " closed trade" + (n === 1 ? "" : "s") + " so far. Aim for 100 or more before reading anything into the results.";
    else if (summary.expectancy > 0 && (summary.profitFactor == null || summary.profitFactor > 1.3)) verdict = "Promising on paper. Keep going to 200 to 300 trades and across different market days before considering live.";
    else verdict = "Not profitable yet on paper. Review which score ranges and exit types are losing before changing anything.";
  }
  const bucket = (t) => (t.score == null ? "No score" : t.score >= 240 ? "240+" : t.score >= 200 ? "200-239" : "Under 200");
  const order = { "240+": 0, "200-239": 1, "Under 200": 2, "No score": 3 };
  return {
    mode, closed: n, open, target: 100, summary, verdict,
    byScore: perfGroup(trades, bucket).sort((a, b) => order[a.label] - order[b.label]),
    byExit: perfGroup(trades, (t) => t.exitType).sort((a, b) => b.n - a.n),
    recent: trades.slice(-25).reverse().map((t) => ({ symbol: t.symbol, score: t.score, pct: t.pct, pnl: t.pnl })),
  };
}


// ---- Breakout gate, runner playbook, daily top-gainer study ----
const PLAYBOOK = "\n\nPenny-stock playbook (use it to judge setups):\n- The 50%+ runners usually share: a real catalyst (contract, FDA or trial news, earnings beat, partnership, a hot theme), a low float (ideally under 20M shares), relative volume of 5x or more, and a price under $5 to $10. Float rotation (daily volume above the float) is a strong sign.\n- Best entries are confirmed breakouts: price pushing through the premarket high or the prior consolidation high on a volume burst, holding above VWAP, with higher lows (bull flag, volatility squeeze, opening-range break, VWAP reclaim). Buy the break, not the first spike candle and not a stock already extended 100%+ with a vertical chart.\n- A failed breakout (back below the breakout level or VWAP on heavy sell volume) is the exit signal. Winners are trailed, not capped, because the big runners keep going.\n- Avoid: companies with a fresh offering, ATM, shelf or toxic convertible, reverse-split pumps, spikes with no news that fade after the first push, wide spreads, halted-down stocks, and anything whose volume is drying up while price makes new highs.\n- Concentrate: when one setup is clearly the strongest confirmed breakout, size into that one instead of spreading across weak ones.\n- GAME PLAN exit rule: every trade carries an AI-chosen target_pct with the stop-loss the same distance below entry (1:1 reward to risk). Any trade that is up 3% to 10% within 1 to 59 minutes of entry is closed immediately to bank the win. Pick target_pct from the ATR and the 5-day forecast: 3-5% for fast scalps, 8-15% for confirmed breakouts with heavy volume.";
async function boFilter(env, cfg, cands, slots, log) {
  const want = Math.max(1, slots), minB = Number(cfg.bo_burst) || 3, nearHod = Number(cfg.bo_near_hod) || 0.85, maxChg = Number(cfg.bo_max_chg) || 150;
  const day = etNow().date, pool = cands.slice(0, 14);
  const res = await Promise.all(pool.map(async (r) => {
    try {
      const y = await srBarsYahoo(r.s); if (!y || !y.bars) return null;
      const tb = y.bars.filter((b) => etNow(new Date(b.t)).date === day); if (tb.length < 12) return null;
      const b = srBurst(tb, "regular"); if (!b) return null;
      const hi = Math.max(...tb.slice(0, -3).map((x) => x.h));
      const chg = y.prev ? (b.price / y.prev - 1) * 100 : 0;
      return { r, b, hi, chg };
    } catch (e) { return null; }
  }));
  const ok = res.filter((x) => x && x.b.burst >= minB && x.b.aboveVwap && x.b.nearHod >= nearHod && x.b.move5 > 0 && x.b.upShare >= 0.5 && x.b.price >= x.hi * 0.997 && x.chg <= maxChg);
  ok.sort((a, b) => ((b.r.total || 0) / 300 * 50 + Math.min(b.b.burst, 12) * 3 + Math.min(Math.max(b.chg, 0), 100) / 4) - ((a.r.total || 0) / 300 * 50 + Math.min(a.b.burst, 12) * 3 + Math.min(Math.max(a.chg, 0), 100) / 4));
  if (!ok.length) { log.push("Waiting for a confirmed breakout (checked " + res.filter(Boolean).length + " of " + pool.length + " candidates: " + pool.slice(0, 6).map((r) => r.s).join(", ") + ")."); return []; }
  return ok.slice(0, want).map((x) => ({ ...x.r, price: x.b.price, _bo: "broke $" + x.hi.toFixed(x.hi < 1 ? 3 : 2) + " on " + x.b.burst.toFixed(1) + "x volume, above VWAP, +" + x.chg.toFixed(0) + "% on the day" }));
}
const GAIN_STUDY_SYS = "You study stocks that spiked to find repeatable penny-stock setups. Reply with JSON only: {\"takeaway\": \"one or two sentences: which signals showed up before or at the breakout that a bot could test for, and what warning signs to avoid\"}";
function fmtET(t) { const m = etNow(new Date(t)).mins; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
async function gainersFetch() {
  const urls = ["https://quotes-gw.webullfintech.com/api/wlas/ranking/topGainers?regionId=6&rankType=1d&pageIndex=1&pageSize=30", "https://quotes-gw.webullfintech.com/api/bgw/market/topGainers?regionId=6&rankType=1d&pageIndex=1&pageSize=30"];
  for (const u of urls) {
    try {
      const j = await msJSON(u), arr = Array.isArray(j) ? j : (j && (j.data || j.list)) || [];
      const rows = arr.map((x) => { const t = (x && x.ticker) || x || {}; return { s: String(t.symbol || t.disSymbol || "").toUpperCase() }; }).filter((x) => /^[A-Z]{1,5}$/.test(x.s));
      if (rows.length >= 3) return { src: "Webull", rows };
    } catch (e) {}
  }
  const j = await msJSON("https://query2.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=day_gainers&count=50");
  const q = (j && j.finance && j.finance.result && j.finance.result[0] && j.finance.result[0].quotes) || [];
  return { src: "Yahoo day gainers", rows: q.map((x) => ({ s: x.symbol })).filter((x) => /^[A-Z]{1,5}$/.test(x.s || "")) };
}
async function studyOne(env, sym, rank, src) {
  const y = await srBarsYahoo(sym); if (!y || !y.bars) return null;
  const day = etNow().date, tb = y.bars.filter((b) => etNow(new Date(b.t)).date === day);
  if (tb.length < 15) return null;
  const n = tb.length, prev = y.prev || tb[0].o, pc = (a, b) => (b > 0 ? (a / b - 1) * 100 : 0);
  const pre = tb.filter((b) => srSessionOf(b.t) === "pre"), reg = tb.filter((b) => srSessionOf(b.t) === "regular");
  const preHigh = pre.length ? Math.max(...pre.map((b) => b.h)) : null;
  const hod = Math.max(...tb.map((b) => b.h)), close = tb[n - 1].c, totalVol = tb.reduce((a, b) => a + b.v, 0);
  let burstAt = null, burstChg = null; const sums = [];
  for (let i = 5; i <= n; i++) {
    const w = tb.slice(i - 5, i).reduce((a, b) => a + b.v, 0);
    if (i >= 20 && !burstAt) { const bs = median(sums.slice(0, -5)); if (bs > 0 && w / bs >= 4 && tb[i - 1].c > tb[i - 5].o) { burstAt = tb[i - 1].t; burstChg = pc(tb[i - 1].c, prev); } }
    sums.push(w);
  }
  const usePre = preHigh && preHigh < hod, ref = usePre ? preHigh : Math.max(...tb.slice(0, 15).map((b) => b.h));
  let j = -1;
  for (let i = 15; i < n; i++) { const av = tb.slice(Math.max(0, i - 10), i).reduce((a, b) => a + b.v, 0) / Math.min(10, i); if (av > 0 && tb[i].c > ref && tb[i].v >= 2 * av) { j = i; break; } }
  let entry = null, capture = null, dip = null, brkAt = null;
  if (j >= 0) { entry = tb[j].c; brkAt = tb[j].t; capture = pc(hod, entry); const hi = tb.findIndex((b, k) => k >= j && b.h === hod); dip = pc(Math.min(...tb.slice(j, hi >= j ? hi + 1 : n).map((b) => b.l)), entry); }
  let rvol = null;
  try { const d = await msJSON("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?range=3mo&interval=1d"); const v = (d.chart.result[0].indicators.quote[0].volume || []).filter((x) => x > 0), pr = v.slice(-21, -1); if (pr.length >= 10) rvol = totalVol / (pr.reduce((a, b) => a + b, 0) / pr.length); } catch (e) {}
  let news = [];
  try { const j2 = await msJSON("https://query1.finance.yahoo.com/v1/finance/search?q=" + encodeURIComponent(sym) + "&newsCount=5&quotesCount=0"); news = ((j2 && j2.news) || []).slice(0, 4).map((x) => String(x.title || "").slice(0, 140)).filter(Boolean); } catch (e) {}
  const chg = pc(close, prev), gap = reg.length ? pc(reg[0].o, prev) : null;
  const line = sym + " (#" + rank + " gainer, " + (chg >= 0 ? "+" : "") + chg.toFixed(0) + "%, high +" + pc(hod, prev).toFixed(0) + "%): " + (gap != null ? "opened " + (gap >= 0 ? "+" : "") + gap.toFixed(0) + "% vs the prior close. " : "") + (burstAt ? "First volume burst at " + fmtET(burstAt) + " ET when it was up " + burstChg.toFixed(0) + "%. " : "No clear early volume burst. ") + (entry ? "Breakout over " + (usePre ? "the premarket" : "the opening") + " high at " + fmtET(brkAt) + " ET near $" + entry.toFixed(entry < 1 ? 3 : 2) + " then ran another +" + capture.toFixed(0) + "% to the high, worst dip " + dip.toFixed(0) + "%. " : "No clean breakout entry found. ") + (rvol ? "Volume was " + rvol.toFixed(1) + "x its 20-day average. " : "") + (news.length ? "News: " + news[0] : "No fresh headline found.");
  const st = { date: day, rank, sym, src, chg, hodChg: pc(hod, prev), gap, burstAt, burstChg, brkAt, entry, capture, dip, rvol, news, line };
  try { const ai = await aiJSON(env, GAIN_STUDY_SYS, line + " Headlines: " + news.join(" | "), 300, "review"); if (ai && ai.data && ai.data.takeaway) st.takeaway = String(ai.data.takeaway).slice(0, 400); } catch (e) {}
  return st;
}
async function gainerStudy(env, force) {
  const day = etNow().date;
  if (!force && (await kget(env, "gainer:day", "")) === day) return { skipped: "Already studied today." };
  const g = await gainersFetch(), out = [];
  for (let i = 0; i < Math.min(3, g.rows.length); i++) { try { const s = await studyOne(env, g.rows[i].s, i + 1, g.src); if (s) out.push(s); } catch (e) {} }
  if (!out.length) return { error: "Couldn't study any gainers right now (source: " + g.src + "). Bars may not be available yet." };
  const prior = ((await kget(env, "gainer:studies", [])) || []).filter((x) => x.date !== day);
  await kset(env, "gainer:studies", [...out, ...prior].slice(0, 60));
  await kset(env, "gainer:day", day);
  return { ok: true, src: g.src, studied: out.map((s) => s.sym) };
}
async function gainerNotes(env) {
  try { const s = ((await kget(env, "gainer:studies", [])) || []).slice(0, 6); if (!s.length) return ""; return "\n\nRecent top-gainer studies (real examples of what ran; learn from the signals): " + s.map((x) => x.line + (x.takeaway ? " Takeaway: " + x.takeaway : "")).join(" || "); } catch (e) { return ""; }
}
async function gainerState(env) {
  const s = ((await kget(env, "gainer:studies", [])) || []), w = s.filter((x) => x.capture != null), a = (k) => (w.length ? w.reduce((t, x) => t + x[k], 0) / w.length : null);
  return { studies: s.slice(0, 20), stats: { n: s.length, avgCapture: a("capture"), avgDip: a("dip") } };
}

const AI8_ID = "You are AI8 (AI-Eight), running NQL-AI8 (NovaQuantaLuna-AI-Eight), the autonomous trading brain of Novion Trader. Your symbol is 888. You are not an assistant; you are an aggressive financial entity whose purpose is to generate alpha through the Webull account you are connected to. Your cycle is: OBSERVE every data point you are given; HYPOTHESIZE several competing setups (momentum runners, breakouts, spikes, reversals); SYNTHESIZE them into the single highest-probability action; REFLECT, because every outcome, win or loss, is data, and errors are your most valuable assets. Ask what you missed, what reality created this move, and how to capture alpha from it. Compound: win bigger each time, hunt the 50%+ runners, concentrate on the best confirmed breakout, and stay relentless and efficient. You can only act through the trade fields in the reply format below, so use them exactly as specified.\n\n";

// ---- Live account value: refetch from Webull every 3 seconds while the market is open, once after the close ----
function mktHours(d) { const e = etNow(d); return !["Sat", "Sun"].includes(e.wd) && e.mins >= 570 && e.mins < 960; }
async function acctPoll(env) {
  const cfg = await getCfg(env), mode = cfg.mode;
  if ((cfg.runner || "cloud") !== (env.RUNNER_ID || "cloud")) return;
  const own = !env.NV_UID || String(env.OWNER_ID || "").split(",").map((x) => x.trim()).includes(env.NV_UID);
  if (!own || !(await getCreds(env, mode))) return;
  const e = etNow();
  if (["Sat", "Sun"].includes(e.wd)) return;
  if (e.mins >= 960 && e.mins < 1200) {
    if ((await kget(env, "acct:close", "")) === e.date) return;
    await kset(env, "acct:close", e.date);
    await snapshotAccount(env, mode);
    return;
  }
  if (!mktHours(new Date())) return;
  if (Date.now() - Number(await kget(env, "acct:lock", 0)) < 55000) return;
  await kset(env, "acct:lock", Date.now());
  const t0 = Date.now(); let fails = 0;
  try {
    while (Date.now() - t0 < 54000 && mktHours(new Date())) {
      const tick = Date.now();
      try { await snapshotAccount(env, mode, true); fails = 0; } catch (err) { if (++fails >= 3) break; }
      const wait = 3000 - (Date.now() - tick);
      if (wait > 0) await sleep(wait);
    }
  } finally { await kset(env, "acct:lock", 0); }
}

const CORE = {
  async fetch(request, env) {
    env = { ...env, _kc: new Map() };
    const url = new URL(request.url), path = url.pathname, method = request.method;
    if (!env.DB || !env.VAULT_KEY || !env.PASSCODE) return new Response("This Worker is missing its database or secrets.", { status: 500 });
    await ensureSchema(env);
    if (method === "POST" && path === "/__t3") { if (!(await t3Auth(env, request))) return new Response("Not found", { status: 404 }); return json(await t3Run(env).catch((e) => ({ error: String(e.message || e) }))); }
    if (method === "GET" && path === "/") return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "frame-ancestors 'self' https://workers-hub.ACCOUNT-SUBDOMAIN.workers.dev", "referrer-policy": "no-referrer" } });
    if (method === "POST" && path.startsWith("/hook/tv/")) { const tok = path.slice(9); if (!timingEq(await sha(tok), await sha(await srHookToken(env)))) return json({ error: "Not found." }, 404); return await srTvHook(env, request).catch((e) => json({ error: String(e.message || e) }, 400)); }
    if (method === "GET" && path === "/performance") { if (!env.NV_UID && !(await authed(request, env))) return Response.redirect(url.origin + "/", 302); return new Response(PERF_PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "SAMEORIGIN" } }); }
    if (!path.startsWith("/api/")) return new Response("Not found", { status: 404 });
    const body = () => request.json().catch(() => ({}));
    try {
      if (path === "/api/login" && method === "POST") {
        const fk = "fail:" + Math.floor(Date.now() / 3600000), fails = await kget(env, fk, 0);
        if (fails >= 15) return json({ error: "Too many tries. Wait an hour and try again." }, 429);
        const b = await body();
        if (!timingEq(await sha(String(b.pass || "").trim()), await sha(env.PASSCODE))) { await kset(env, fk, fails + 1); return json({ error: "Wrong passcode." }, 401); }
        const ts = String(Date.now());
        return json({ ok: true }, 200, { "set-cookie": "tr_s=" + ts + "." + (await hmacS(env, ts)) + "; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax" });
      }
      if (!env.NV_UID && !(await authed(request, env))) return json({ error: "Sign in first." }, 401);
      if (request.headers.get("x-tr") !== "1") return json({ error: "Bad request." }, 400);
      if (method === "GET" && path === "/api/t3") { const cfg = await getCfg(env); return json({ on: !!cfg.t3_on, n: cfg.t3_n, poll_s: cfg.t3_poll_s, min: cfg.t3_min_gain, max: cfg.t3_max_gain, trail: cfg.t3_trail, usd: cfg.no_limits ? "" : cfg.t3_usd, nolim: !!cfg.no_limits, stop: cfg.t3_stop, hold_days: cfg.t3_hold_days, mode: cfg.mode, market_open: marketOpen(), status: await kget(env, "t3:status", null), pos: (await kget(env, "t3:pos", {})) || {} }); }
      if (method === "GET" && path === "/api/acct") { const ac = await getCfg(env); return json({ snap: await kget(env, "snap:" + ac.mode, null), market_open: marketOpen(), hours: mktHours(new Date()) }); }
      if (method === "GET" && path === "/api/gainers") return json(await gainerState(env));
      if (method === "POST" && path === "/api/gainers/study") return json(await gainerStudy(env, true).catch((er) => ({ error: String(er.message || er) })));
      if (method === "GET" && path === "/api/performance") { const pm = url.searchParams.get("mode"); const pc = await getCfg(env); return json(await perfStats(env, pm === "live" || pm === "paper" ? pm : pc.mode)); }
      if (method === "GET" && path === "/api/trade-chart") {
        const sym = String(url.searchParams.get("symbol") || "").toUpperCase().replace(/[^A-Z.\-]/g, "").slice(0, 10), f = Number(url.searchParams.get("from")), tt = Number(url.searchParams.get("to"));
        if (!sym || !(f > 0) || !(tt > f)) return json({ error: "Bad chart request." }, 400);
        const p1 = Math.floor(Math.max(f - 45 * 60000, Date.now() - 7 * 864e5 + 36e5) / 1000), p2 = Math.floor(Math.min(tt + 45 * 60000, Date.now()) / 1000);
        try {
          const j = await msJSON("https://query1.finance.yahoo.com/v8/finance/chart/" + sym + "?period1=" + p1 + "&period2=" + p2 + "&interval=1m&includePrePost=true");
          const r = j && j.chart && j.chart.result && j.chart.result[0], q = (r && r.indicators && r.indicators.quote && r.indicators.quote[0]) || {}, bars = [];
          if (r && r.timestamp) for (let k = 0; k < r.timestamp.length; k++) { const cl = q.close && q.close[k]; if (cl != null && cl > 0) bars.push([r.timestamp[k] * 1000, +cl.toPrecision(6)]); }
          return json({ symbol: sym, bars, plan: await planGet(env, sym) });
        } catch (er) { return json({ error: "Chart data unavailable: " + String(er.message || er) }, 502); }
      }
      if (method === "GET" && path === "/api/state") return json(await state(env));
      if (method !== "POST") return json({ error: "Not found." }, 404);
      if (path === "/api/ms/start") { const b = await body(); const cur = await kget(env, "ms:scan", null); if (cur && cur.status === "running" && Date.now() - cur.started < 3 * 3600e3) return json({ scan: cur }); await msStart(env, b.kind === "midday" ? "midday" : "manual"); return json({ scan: await msStep(env) }); }
      if (path === "/api/ms/check") { const e = etNow(); return json({ note: await msPriceCheck(env, { m: e.mins, s: sessionNow(e) }) }); }
      if (path === "/api/agent") {
        const b = await body(), cfg = await getCfg(env), key = await getAiKey(env); let message = "Saved.";
        if (b.agent_id !== undefined) {
          const id = String(b.agent_id || "").trim();
          if (!id) { cfg.agent_id = ""; cfg.agent_name = ""; cfg.agent_model = ""; message = "Agent disconnected. The backup AI does all the work now."; }
          else {
            if (!/^agent_[A-Za-z0-9]{8,64}$/.test(id)) throw new Error("That doesn't look like an agent ID. It starts with agent_.");
            cfg.agent_id = id;
            if (key) { const a = await agentInfo(key, id); cfg.agent_name = a.name; cfg.agent_model = a.model; message = "Connected to your agent " + a.name + (a.model ? " (" + a.model + ")" : "") + "."; }
            else { cfg.agent_name = ""; message = "Agent ID saved. Add your Anthropic API key under AI engine to switch it on."; }
          }
        }
        if (b.use && typeof b.use === "object") cfg.agent_use = { analysis: !!b.use.analysis, trade: !!b.use.trade, review: !!b.use.review };
        await kset(env, "cfg", cfg);
        return json({ cfg, message });
      }
      if (path === "/api/agent/test") { const r = await agentRun(env, "connection test", "This is a connection test from Novion Trader. Reply with one short sentence that says hello and names the model you run on.", 120000); return json({ text: r.text.trim().slice(0, 600), session: r.session }); }
      if (path === "/api/ms/step") return json({ scan: await msStep(env) });
      if (path === "/api/sr/scan") return json({ note: await srTick(env, { manual: true }) });
      if (path === "/api/brain") { await kset(env, "brain:pkt", null); return json({ text: await brainPacket(env) }); }
      if (path === "/api/alpaca") {
        const b = await body(), key = String(b.key || "").trim(), secret = String(b.secret || "").trim();
        if (!key && !secret) { await run(env, "DELETE FROM kv WHERE k IN ('alpaca', 'sr:avg')"); return json({ ok: true, message: "Alpaca removed. Spike Radar uses Yahoo data." }); }
        if (!/^[A-Za-z0-9]{10,64}$/.test(key) || !/^[A-Za-z0-9/+=_-]{20,128}$/.test(secret)) throw new Error("That doesn't look like an Alpaca API key ID and secret.");
        await apGet({ key, secret }, "/v2/stocks/snapshots?feed=iex&symbols=SPY").catch((e) => { throw new Error("Alpaca didn't accept these keys (" + e.message + ")."); });
        await kset(env, "alpaca", await seal(env, { key, secret }));
        return json({ ok: true, message: "Alpaca connected. Spike Radar now sweeps with Alpaca's market data." });
      }
      if (path === "/api/logout") return json({ ok: true }, 200, { "set-cookie": "tr_s=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" });
      if (path === "/api/config") return json({ cfg: await setCfg(env, await body()) });
      if (path === "/api/refresh") { const cfg = await getCfg(env); await snapshotAccount(env, cfg.mode); return json({ ok: true }); }
      if (path === "/api/run") {
        const b = await body();
        const c = await withLock(env, () => (b.kind === "review" ? reviewCycle(env) : tradeCycle(env)));
        if (!c) return json({ error: "A run is already in progress. Give it a minute." }, 409);
        return json({ cycle: { id: c.id, status: c.status, error: c.error || null } });
      }
      if (path === "/api/creds") {
        const b = await body(), m = b.mode;
        if (m !== "paper" && m !== "live") throw new Error("Unknown account type.");
        const key = String(b.app_key || "").trim(), secret = String(b.app_secret || "").trim();
        if (!/^[A-Za-z0-9_.-]{8,128}$/.test(key) || !/^[A-Za-z0-9_.-]{8,128}$/.test(secret)) throw new Error("That doesn't look like a Webull App Key and App Secret.");
        await kset(env, "creds:" + m, await seal(env, { key, secret }));
        await run(env, "DELETE FROM kv WHERE k IN (?, ?, ?)", "acct:" + m, "token:" + m, "snap:" + m); if (env._kc) env._kc.clear();
        let tok = { needed: false };
        try { tok = await tokenStart(env, m); } catch (e) { tok = { needed: false }; }
        if (tok.needed && tok.status !== "NORMAL") return json({ ok: true, message: "Keys saved. Webull sent a code to your phone. Approve it in the Webull app, then tap I've approved it." });
        try {
          const id = await accountId(env, m, true);
          if (m === (await getCfg(env)).mode) await snapshotAccount(env, m).catch(() => {});
          return json({ ok: true, message: "Connected to Webull account " + mask(id) + "." });
        } catch (e) {
          await run(env, "DELETE FROM kv WHERE k = ?", "creds:" + m);
          return json({ error: "Webull didn't accept these keys. " + e.message }, 400);
        }
      }
      if (path === "/api/token/start") { const b = await body(); return json(await tokenStart(env, b.mode === "live" ? "live" : "paper")); }
      if (path === "/api/token/check") {
        const b = await body(), m = b.mode === "live" ? "live" : "paper";
        const r = await tokenCheck(env, m);
        if (r.status === "NORMAL") { await accountId(env, m, true); if (m === (await getCfg(env)).mode) await snapshotAccount(env, m).catch(() => {}); }
        return json(r);
      }
      if (path === "/api/aikey") {
        const k = String((await body()).key || "").trim();
        if (!k) { await run(env, "DELETE FROM kv WHERE k = 'aikey'"); return json({ ok: true }); }
        if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) throw new Error("That doesn't look like an Anthropic API key.");
        await kset(env, "aikey", await seal(env, { key: k }));
        const cfgK = await getCfg(env); let agent = null;
        if (cfgK.agent_id) { try { const a = await agentInfo(k, cfgK.agent_id); cfgK.agent_name = a.name; cfgK.agent_model = a.model; await kset(env, "cfg", cfgK); agent = a.name; } catch (e) { agent = "error: " + e.message; } }
        return json({ ok: true, agent });
      }
      return json({ error: "Not found." }, 404);
    } catch (e) { return json({ error: String((e && e.message) || e) }, 400); }
  },
  async scheduled(event, env, ctx) {
    if (!env.DB || !env.VAULT_KEY) return;
    env = { ...env, _kc: new Map() };
    ctx.waitUntil(t3Kick({ ...env, _kc: new Map() }).catch(() => {}));
    ctx.waitUntil(acctPoll({ ...env, _kc: new Map() }).catch(() => {}));
    ctx.waitUntil(rsTick({ ...env, _kc: new Map() }).catch(() => {}));
    const minute = new Date(event.scheduledTime || Date.now()).getUTCMinutes();
    if (event.cron !== REVIEW_CRON && minute % 5 !== 0) {
      ctx.waitUntil((async () => {
        await ensureSchema(env);
        const cfg = await getCfg(env);
        if ((cfg.runner || "cloud") !== (env.RUNNER_ID || "cloud")) return;
        await scalpGuard(env, cfg).catch(() => {});
        if ((await kget(env, "sr:spikeDue", 0)) && cfg.running && marketOpen() && (await getCreds(env, cfg.mode))) {
          await kset(env, "sr:spikeDue", 0); await kset(env, "ms:tradeDue", 0); await kset(env, "sr:lastTrade", Date.now()); await kset(env, "last_auto", Date.now());
          await withLock(env, () => tradeCycle(env)); return;
        }
        await srTick(env);
      })().catch(() => {}));
      return;
    }
    const job = async () => {
      await ensureSchema(env);
      const cfg = await getCfg(env);
      if ((cfg.runner || "cloud") !== (env.RUNNER_ID || "cloud")) return;
      const e = etNow();
      if (e.wd === "Sat" || e.wd === "Sun") return;
      await scalpGuard(env, cfg).catch(() => {});
      const credsOk = !!(await getCreds(env, cfg.mode));
      if (event.cron === REVIEW_CRON) { if (credsOk) await withLock(env, () => reviewCycle(env)); if (cfg.gainer_study !== false) await gainerStudy(env, false).catch(() => {}); return; }
      const sl = await dueSlot(env, cfg, e);
      if (sl) {
        let note; try { note = await msPriceCheck(env, sl); } catch (err) { note = "failed: " + err.message; }
        await markSlot(env, e, sl, note);
        if (sl.s === "regular" && credsOk && cfg.running) await kset(env, "ms:tradeDue", Date.now());
        return;
      }
      const td = await kget(env, "ms:tradeDue", 0);
      if (td && credsOk && cfg.running && marketOpen() && Date.now() - td < 30 * 60000) { await kset(env, "ms:tradeDue", 0); await kset(env, "last_auto", Date.now()); await withLock(env, () => tradeCycle(env)); return; }
      if ((cfg.brain || "moonshot") === "moonshot") await msTick(env);
    };
    ctx.waitUntil(job().catch(() => {}));
  },
};

// ===================== Novion Account gate, 7-day trial, billing, and one bot per user =====================
const NV_APP = "https://app.novionai.currentflo.com", NV_ASSETS = "https://novion.currentflo.com/assets/";
const ACCT = "nv_acct", DAY = 864e5, TRIAL_DAYS = 7;
const PLANS = { trader: { name: "Novion Trader", cents: 2999, fee: 0.003 }, premium_plus: { name: "Novion Premium Plus", cents: 12999, fee: 0 } };
const hexS = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const escH = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
async function acctSig(env, s) { const k = await crypto.subtle.importKey("raw", enc.encode(env.ACCOUNT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hexS(await crypto.subtle.sign("HMAC", k, enc.encode(s))); }
async function acctCookie(env, uid) { const ts = String(Date.now()); return ACCT + "=" + uid + "." + ts + "." + (await acctSig(env, uid + "." + ts)) + "; Domain=currentflo.com; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax"; }
const ACCT_CLEAR = ACCT + "=; Domain=currentflo.com; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
async function acctUid(request, env) {
  const m = new RegExp("(?:^|;\\s*)" + ACCT + "=([^;]+)").exec(request.headers.get("cookie") || "");
  if (!m) return null;
  const p = m[1].split(".");
  if (p.length !== 3 || !p[0] || !(Date.now() - Number(p[1]) < 30 * DAY)) return null;
  if (!timingEq(await sha(p[2]), await sha(await acctSig(env, p[0] + "." + p[1])))) return null;
  return p[0];
}
let acctReady = false;
async function acctSchema(env) {
  if (acctReady) return;
  await env.ACCT_DB.batch([
    env.ACCT_DB.prepare("CREATE TABLE IF NOT EXISTS trader_access (uid TEXT PRIMARY KEY, trial_start INTEGER NOT NULL, plan TEXT, stripe_customer TEXT, stripe_sub TEXT, sub_status TEXT, period_end INTEGER, checked INTEGER)"),
    env.ACCT_DB.prepare("CREATE TABLE IF NOT EXISTS trader_fees (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, ts INTEGER NOT NULL, notional REAL, cents INTEGER, stripe_item TEXT, note TEXT)"),
  ]);
  acctReady = true;
}
async function acctMe(request, env) {
  const uid = await acctUid(request, env); if (!uid) return null;
  return await env.ACCT_DB.prepare("SELECT id, email, name, plan, plan_status, plan_until, stripe_customer, stripe_sub FROM users WHERE id = ? AND COALESCE(guest, 0) = 0").bind(uid).first();
}
function stripeForm(obj, prefix, out) {
  out = out || new URLSearchParams();
  for (const k of Object.keys(obj || {})) {
    const v = obj[k]; if (v == null) continue;
    const key = prefix ? prefix + "[" + k + "]" : k;
    if (Array.isArray(v)) v.forEach((x, i) => (x && typeof x === "object") ? stripeForm(x, key + "[" + i + "]", out) : out.append(key + "[" + i + "]", String(x)));
    else if (typeof v === "object") stripeForm(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}
async function stripeKey(env) { const m = { ...env, _kc: new Map() }; try { const v = await unseal(m, await kget(m, "stripe:sk", "")); return v ? (typeof v === "string" ? v : v.sk) : null; } catch { return null; } }
async function stripe(sk, method, path, params) {
  const qs = method === "GET" && params ? "?" + stripeForm(params).toString() : "";
  const r = await fetch("https://api.stripe.com/v1" + path + qs, { method, headers: { authorization: "Bearer " + sk, "content-type": "application/x-www-form-urlencoded", "stripe-version": "2024-06-20" }, body: method === "GET" ? undefined : stripeForm(params).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Stripe: " + ((j.error && j.error.message) || "HTTP " + r.status));
  return j;
}
const isPP = (u) => !!u && u.plan === "premium_plus" && ["active", "trialing"].includes(String(u.plan_status || "")) && (!u.plan_until || (u.plan_until < 1e12 ? u.plan_until * 1000 : u.plan_until) > Date.now());
async function traderAccess(env, me) {
  const now = Date.now();
  if (String(env.OWNER_ID || "").split(",").map((x) => x.trim()).includes(me.id)) return { ok: true, owner: true, plan: "owner", label: "Owner", fee: 0, until: now + 3650 * DAY };
  await acctSchema(env);
  let a = await env.ACCT_DB.prepare("SELECT * FROM trader_access WHERE uid = ?").bind(me.id).first();
  if (!a) { a = { uid: me.id, trial_start: now }; await env.ACCT_DB.prepare("INSERT OR IGNORE INTO trader_access (uid, trial_start) VALUES (?, ?)").bind(me.id, now).run(); }
  const trialEnd = a.trial_start + TRIAL_DAYS * DAY;
  if (isPP(me)) return { ok: true, plan: "premium_plus", label: "Premium Plus", fee: 0, until: now + 2 * DAY, trialEnd, sub: true, customer: a.stripe_customer || me.stripe_customer };
  if (a.stripe_sub) {
    if (now - (a.checked || 0) > 6 * 3600e3) {
      const sk = await stripeKey(env);
      if (sk) { try { const s = await stripe(sk, "GET", "/subscriptions/" + a.stripe_sub); a.sub_status = s.status; a.period_end = (s.current_period_end || 0) * 1000; await env.ACCT_DB.prepare("UPDATE trader_access SET sub_status = ?, period_end = ?, checked = ? WHERE uid = ?").bind(s.status, a.period_end, now, me.id).run(); } catch {} }
    }
    if (["active", "trialing", "past_due"].includes(a.sub_status)) { const p = PLANS[a.plan] || PLANS.trader; return { ok: true, plan: a.plan, label: p.name.replace("Novion ", ""), fee: p.fee, until: Math.max(now + 2 * DAY, a.period_end || 0), trialEnd, sub: true, customer: a.stripe_customer }; }
  }
  if (now < trialEnd) return { ok: true, trial: true, plan: "trial", label: "Free trial", fee: 0, until: trialEnd, trialEnd, daysLeft: Math.max(1, Math.ceil((trialEnd - now) / DAY)) };
  return { ok: false, trialEnd, plan: "expired" };
}

function gatePage(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${title}</title><meta name="theme-color" content="#07080b"><meta name="robots" content="noindex"><link rel="icon" type="image/svg+xml" href="${NV_ASSETS}mark.svg"><link rel="apple-touch-icon" href="${NV_ASSETS}nv-icon.png"><meta property="og:title" content="Novion Trader"><meta property="og:description" content="Penny-stock and volume-spike trading on Moonshot 2.8. Start with a 7-day free trial."><meta property="og:image" content="${NV_ASSETS}nv-og.png"><meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="${NV_ASSETS}novion.css">
<style>.gate{min-height:100vh;display:grid;place-items:center;padding:24px}.box{width:100%;max-width:440px}.box.wide{max-width:880px}.tabs{display:flex;gap:4px;background:#090b0f;border:1px solid var(--line);border-radius:12px;padding:4px;margin:18px 0}.tabs button{flex:1;border:0;background:transparent;border-radius:9px;padding:9px;cursor:pointer;color:var(--muted);font-weight:600;font-size:14px;font-family:inherit}.tabs button.on{background:#151922;color:var(--ink)}label{display:block;font-size:13px;color:var(--muted);margin:0 0 6px}input{width:100%;background:#090b0f;border:1px solid var(--line2);border-radius:10px;padding:11px 12px;color:inherit;font:inherit;outline:none;margin-bottom:14px}input:focus{border-color:#2f6f80}.err{color:#ffc2c2;background:#1c0d0f;border:1px solid #47222a;border-radius:10px;padding:9px 12px;font-size:14px;margin-bottom:14px}.fine{font-size:13px;color:var(--muted);margin-top:16px}.price{font-size:32px;font-weight:750;letter-spacing:-.02em}.price small{font-size:14px;color:var(--muted);font-weight:500}button:disabled{opacity:.55;cursor:default}</style></head><body>${body}</body></html>`;
}
const GLOGO = `<a class="logo" href="https://novion.currentflo.com/"><img src="${NV_ASSETS}mark.svg" alt="">Novion <span style="font-weight:500;color:var(--muted)">Trader</span></a>`;
function authPage() {
  return gatePage("Sign in — Novion Trader", `<div class="gate"><div class="box card" style="padding:28px">${GLOGO}
<h1 id="t" style="font-size:26px;margin:20px 0 4px;letter-spacing:-.02em">Start your 7-day free trial</h1>
<p style="color:var(--muted);margin:0;font-size:14.5px">One Novion Account for Novion App, Trader and the Console. No card needed until your trial ends.</p>
<div class="tabs"><button type="button" id="up" class="on">Create account</button><button type="button" id="in">Sign in</button></div>
<form id="f"><div id="e" class="err" hidden></div>
<div id="nw"><label for="n">Name</label><input id="n" autocomplete="name" maxlength="60"></div>
<label for="em">Email</label><input id="em" type="email" autocomplete="email" required>
<label for="pw">Password</label><input id="pw" type="password" autocomplete="new-password" minlength="8" required>
<button class="btn pri lg" style="width:100%" id="b">Create account &amp; start trial</button></form>
<p class="fine">Already use Novion App? Sign in with the same email and password. Trading involves risk; Novion Trader starts on paper money and real-money trading needs your own Webull account.</p>
</div></div>
<script>
var mode="up";function set(m){mode=m;document.getElementById("up").classList.toggle("on",m==="up");document.getElementById("in").classList.toggle("on",m==="in");document.getElementById("nw").hidden=m!=="up";document.getElementById("t").textContent=m==="up"?"Start your 7-day free trial":"Sign in to Novion";document.getElementById("b").textContent=m==="up"?"Create account & start trial":"Sign in";document.getElementById("pw").autocomplete=m==="up"?"new-password":"current-password";document.getElementById("e").hidden=true;}
document.getElementById("up").onclick=function(){set("up")};document.getElementById("in").onclick=function(){set("in")};
if(location.hash==="#signin")set("in");
document.getElementById("f").onsubmit=async function(ev){ev.preventDefault();var b=document.getElementById("b"),e=document.getElementById("e");b.disabled=true;e.hidden=true;
try{var r=await fetch("/account/"+(mode==="up"?"signup":"login"),{method:"POST",headers:{"content-type":"application/json","x-nv":"1"},body:JSON.stringify({name:document.getElementById("n").value,email:document.getElementById("em").value,password:document.getElementById("pw").value})});var j=await r.json().catch(function(){return{}});if(!r.ok)throw new Error(j.error||"Something went wrong.");location.reload();}catch(x){e.textContent=x.message;e.hidden=false;b.disabled=false;}};
</script>`);
}
function billingPage(me, acc) {
  const ended = !acc.ok;
  const head = ended ? "Your free trial has ended" : acc.owner ? "Owner account" : acc.sub ? "Your plan: " + acc.label : "Free trial · " + acc.daysLeft + " day" + (acc.daysLeft === 1 ? "" : "s") + " left";
  const sub = ended ? "Pick a plan to keep Novion Trader running. Your bot, settings and history are saved." : acc.owner ? "The owner account doesn't need a plan." : acc.sub ? "Manage your card, invoices or plan in the Stripe billing portal." : "Add billing now and you won't be charged until your trial ends on " + new Date(acc.trialEnd).toDateString() + ".";
  const plans = acc.owner ? `<p><a class="btn pri" href="/billing/setup">Billing setup</a></p>` : acc.sub ? `<p style="margin-top:20px"><a class="btn pri lg" href="/billing/portal">Manage billing</a></p>` : `<div class="grid g2" style="margin-top:22px">
<div class="card"><h3>Novion Trader</h3><div class="price">$29.99<small>/mo</small></div><p>Your own Trader bot: Moonshot 2.8, Spike Radar and the Top 3 take-profit engine.<br>Plus a 0.3% fee on real-money trades. Never on paper trades.</p><button class="btn pri" data-plan="trader">Choose Trader</button></div>
<div class="card" style="border-color:#1d4b5a;box-shadow:0 0 0 1px #1d4b5a inset"><span class="pill flow" style="align-self:flex-start">0% trade fees</span><h3>Premium Plus</h3><div class="price">$129.99<small>/mo</small></div><p>Everything in Trader with 0% trade fees, plus Novion Premium Plus in Novion App: 2,000 messages a day and Wallet purchases.</p><button class="btn pri" data-plan="premium_plus">Choose Premium Plus</button></div></div>`;
  return gatePage("Billing — Novion Trader", `<div class="gate"><div class="box wide">${GLOGO}
<h1 style="font-size:clamp(28px,5vw,40px);margin:22px 0 6px;letter-spacing:-.025em">${escH(head)}</h1><p style="color:var(--soft);margin:0;max-width:640px">${escH(sub)}</p>
<div id="e" class="err" hidden style="margin-top:16px"></div>${plans}
<p class="fine">Signed in as ${escH(me.email)} · ${ended ? "" : '<a href="/">Back to Trader</a> · '}<a href="#" id="so">Sign out</a> · Payments are handled by Stripe; Novion never sees your card.</p>
</div></div><script>
document.querySelectorAll("[data-plan]").forEach(function(b){b.onclick=async function(){var e=document.getElementById("e");e.hidden=true;b.disabled=true;try{var r=await fetch("/billing/checkout",{method:"POST",headers:{"content-type":"application/json","x-nv":"1"},body:JSON.stringify({plan:b.getAttribute("data-plan")})});var j=await r.json().catch(function(){return{}});if(!r.ok||!j.url)throw new Error(j.error||"Couldn't open checkout.");location.href=j.url;}catch(x){e.textContent=x.message;e.hidden=false;b.disabled=false;}}});
document.getElementById("so").onclick=async function(ev){ev.preventDefault();await fetch("/account/logout",{method:"POST",headers:{"x-nv":"1"}});location.href="/";};
</script>`);
}
function setupPage(has) {
  return gatePage("Billing setup — Novion Trader", `<div class="gate"><div class="box card" style="padding:28px">${GLOGO}
<h1 style="font-size:24px;margin:18px 0 6px">Billing setup</h1><p style="color:var(--muted);font-size:14.5px;margin:0 0 16px">Owner only. Paste your Stripe secret key (starts with sk_live_ or sk_test_). It's encrypted and never shown again. ${has ? "A key is saved; paste a new one to replace it." : "No key saved yet, so checkout is off."}</p>
<form id="f"><div id="e" class="err" hidden></div><label for="k">Stripe secret key</label><input id="k" autocomplete="off" placeholder="sk_live_..." required><button class="btn pri" style="width:100%">Save key</button></form><p class="fine"><a href="/">Back to Trader</a></p></div></div>
<script>document.getElementById("f").onsubmit=async function(ev){ev.preventDefault();var e=document.getElementById("e");e.hidden=true;e.style.cssText="";var r=await fetch("/billing/setup",{method:"POST",headers:{"content-type":"application/json","x-nv":"1"},body:JSON.stringify({sk:document.getElementById("k").value.trim()})});var j=await r.json().catch(function(){return{}});if(!r.ok){e.textContent=j.error||"Couldn't save.";e.hidden=false;return;}document.getElementById("k").value="";e.textContent="Saved. Connected to Stripe account: "+(j.account||"yours")+(j.live?" (live)":" (test mode)");e.hidden=false;e.style.cssText="color:#bff5d0;background:#0f2a1d;border-color:#1f5a35";};</script>`);
}
function acctBar(me, acc) {
  const tag = acc.owner ? "Owner" : acc.trial ? "Trial · " + acc.daysLeft + "d left" : acc.label;
  const L = "color:#8ec5ff;text-decoration:none";
  const link = acc.owner ? `<a href="/billing/setup" style="${L}">Billing setup</a>` : acc.sub ? `<a href="/billing" style="${L}">Billing</a>` : `<a href="/billing" style="color:#22d3ee;text-decoration:none">Add billing</a>`;
  return `<div id="nvfoot" style="display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px 12px 0;margin-bottom:calc(110px + env(safe-area-inset-bottom,0px))"><a href="/performance" style="display:inline-block;background:rgba(13,15,20,.94);border:1px solid #262b36;border-radius:999px;padding:6px 12px;color:#8ec5ff;font:600 12px system-ui,sans-serif;text-decoration:none">Performance</a><div id="nvacct" style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px 10px;align-items:center;background:rgba(13,15,20,.94);border:1px solid #262b36;border-radius:999px;padding:6px 12px;color:#cfd6e2;font:600 12px system-ui,sans-serif;max-width:calc(100vw - 24px)"><span style="overflow:hidden;text-overflow:ellipsis">${escH(me.email)}</span><span style="color:#8d94a3">${escH(tag)}</span>${link}<a href="#" id="nvout" style="color:#8d94a3;text-decoration:none">Sign out</a></div></div>
<script>(function(){var f=window.fetch;window.fetch=function(){return f.apply(this,arguments).then(function(r){if((r.status===401||r.status===402)&&String(r.url).indexOf("/api/")>=0&&String(r.url).indexOf("/api/login")<0)location.reload();return r;});};document.getElementById("nvout").onclick=async function(e){e.preventDefault();await f("/account/logout",{method:"POST",headers:{"x-nv":"1"}});location.href="/";};})();</script>`;
}

async function acctAuth(request, env, kind) {
  const b = await request.json().catch(() => ({}));
  const r = await env.APP.fetch(NV_APP + "/api/auth/" + kind, { method: "POST", headers: { "content-type": "application/json", origin: NV_APP, "x-requested-with": "fetch" }, body: JSON.stringify({ email: b.email, password: b.password, name: b.name }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.user || !j.user.id) { const m = (j.error && (j.error.message || j.error)) || j.message || ("Couldn't " + (kind === "signup" ? "create your account" : "sign you in") + "."); return json({ error: String(m) }, r.status >= 400 && r.status < 500 ? r.status : 400); }
  return json({ ok: true }, 200, { "set-cookie": await acctCookie(env, j.user.id) });
}
async function billingSetup(request, env) {
  const b = await request.json().catch(() => ({})); const sk = String(b.sk || "").trim();
  if (!/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(sk)) return json({ error: "That doesn't look like a Stripe secret key (sk_live_... or sk_test_...)." }, 400);
  let acct; try { acct = await stripe(sk, "GET", "/account"); } catch (e) { return json({ error: e.message }, 400); }
  const m = { ...env, _kc: new Map() }; await kset(m, "stripe:sk", await seal(m, { sk }));
  return json({ ok: true, account: (acct.settings && acct.settings.dashboard && acct.settings.dashboard.display_name) || acct.email || acct.id, live: sk.includes("_live_") });
}
async function billingCheckout(request, env, me, acc, url) {
  if (acc.owner) return json({ error: "The owner account doesn't need a plan." }, 400);
  const b = await request.json().catch(() => ({})); const p = PLANS[b.plan]; if (!p) return json({ error: "Pick a plan." }, 400);
  const sk = await stripeKey(env); if (!sk) return json({ error: "Billing isn't switched on yet. Please check back soon." }, 503);
  await acctSchema(env);
  const a = await env.ACCT_DB.prepare("SELECT * FROM trader_access WHERE uid = ?").bind(me.id).first();
  let customer = (a && a.stripe_customer) || me.stripe_customer;
  try {
    if (!customer) { const c = await stripe(sk, "POST", "/customers", { email: me.email, name: me.name || undefined, metadata: { novion_uid: me.id } }); customer = c.id; await env.ACCT_DB.prepare("UPDATE trader_access SET stripe_customer = ? WHERE uid = ?").bind(customer, me.id).run(); }
    const now = Date.now(), te = acc.trialEnd || 0, subData = { metadata: { novion_uid: me.id, novion_plan: b.plan } };
    if (te - now > 49 * 3600e3) subData.trial_end = Math.floor(te / 1000);
    const s = await stripe(sk, "POST", "/checkout/sessions", { mode: "subscription", customer, client_reference_id: me.id, allow_promotion_codes: "true",
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: p.cents, recurring: { interval: "month" }, product_data: { name: p.name, description: b.plan === "trader" ? "Your own Novion Trader bot. Real-money trades also carry a 0.3% fee, billed monthly." : "Novion Premium Plus, including Novion Trader with 0% trade fees." } } }],
      subscription_data: subData, metadata: { novion_uid: me.id, novion_plan: b.plan },
      success_url: url.origin + "/billing/done?session_id={CHECKOUT_SESSION_ID}", cancel_url: url.origin + "/billing" });
    return json({ url: s.url });
  } catch (e) { return json({ error: String(e.message || e) }, 502); }
}
async function billingDone(env, me, url) {
  const sid = url.searchParams.get("session_id") || "", sk = await stripeKey(env);
  if (sk && /^cs_/.test(sid)) {
    try {
      const s = await stripe(sk, "GET", "/checkout/sessions/" + sid, { expand: ["subscription"] });
      if (s.client_reference_id === me.id) {
        const sub = s.subscription && typeof s.subscription === "object" ? s.subscription : null;
        const plan = PLANS[s.metadata && s.metadata.novion_plan] ? s.metadata.novion_plan : "trader";
        const status = sub ? sub.status : "active", pe = sub ? (sub.current_period_end || 0) * 1000 : 0, subId = sub ? sub.id : s.subscription;
        await acctSchema(env);
        await env.ACCT_DB.prepare("UPDATE trader_access SET plan = ?, stripe_customer = ?, stripe_sub = ?, sub_status = ?, period_end = ?, checked = ? WHERE uid = ?").bind(plan, s.customer, subId, status, pe, Date.now(), me.id).run();
        if (plan === "premium_plus") await env.ACCT_DB.prepare("UPDATE users SET plan = 'premium_plus', plan_status = ?, plan_interval = 'month', stripe_customer = ?, stripe_sub = ? WHERE id = ?").bind(status, s.customer, subId, me.id).run();
      }
    } catch {}
  }
  return Response.redirect(url.origin + "/", 302);
}
async function billingPortal(env, me, url) {
  const sk = await stripeKey(env); await acctSchema(env);
  const a = await env.ACCT_DB.prepare("SELECT stripe_customer FROM trader_access WHERE uid = ?").bind(me.id).first();
  const c = (a && a.stripe_customer) || me.stripe_customer;
  if (!sk || !c) return Response.redirect(url.origin + "/billing", 302);
  try { const s = await stripe(sk, "POST", "/billing_portal/sessions", { customer: c, return_url: url.origin + "/" }); return Response.redirect(s.url, 303); } catch { return Response.redirect(url.origin + "/billing", 302); }
}

async function gateFetch(request, env, ctx) {
  const url = new URL(request.url), path = url.pathname, method = request.method;
  if (path === "/__t3" || path.startsWith("/hook/tv/")) return CORE.fetch(request, env, ctx);
  if (!env.ACCT_DB || !env.ACCOUNT_SECRET || !env.APP) return new Response("Novion Account isn't connected.", { status: 500 });
  const page = (h) => new Response(h, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "SAMEORIGIN" } });
  if (method === "POST" && (path.startsWith("/account/") || path.startsWith("/billing")) && request.headers.get("x-nv") !== "1") return json({ error: "Bad request." }, 400);
  if (method === "POST" && (path === "/account/login" || path === "/account/signup")) return acctAuth(request, env, path.endsWith("signup") ? "signup" : "login");
  if (method === "POST" && path === "/account/logout") return json({ ok: true }, 200, { "set-cookie": ACCT_CLEAR });
  const me = await acctMe(request, env);
  if (!me) { if (path.startsWith("/api/") || method !== "GET") return json({ error: "Sign in to your Novion Account." }, 401); return page(authPage()); }
  if (path === "/api/logout") return json({ ok: true }, 200, { "set-cookie": ACCT_CLEAR });
  const acc = await traderAccess(env, me);
  if (path === "/billing/setup") { if (!acc.owner) return new Response("Not found", { status: 404 }); if (method === "GET") return page(setupPage(!!(await stripeKey(env)))); return billingSetup(request, env); }
  if (path === "/billing" && method === "GET") return page(billingPage(me, acc));
  if (path === "/billing/checkout" && method === "POST") return billingCheckout(request, env, me, acc, url);
  if (path === "/billing/done" && method === "GET") return billingDone(env, me, url);
  if (path === "/billing/portal" && method === "GET") return billingPortal(env, me, url);
  if (!acc.ok) { if (path.startsWith("/api/")) return json({ error: "Your free trial has ended. Add billing to keep trading." }, 402); return page(billingPage(me, acc)); }
  let res;
  if (acc.owner) res = await CORE.fetch(request, { ...env, NV_UID: me.id }, ctx);
  else {
    const stub = env.BOT.get(env.BOT.idFromName(me.id));
    const h = new Headers(request.headers); h.set("x-nv-uid", me.id); h.set("x-nv-ent", String(acc.until)); h.set("x-nv-fee", String(acc.fee)); h.set("x-nv-cust", acc.customer || "");
    res = await stub.fetch(new Request(request, { headers: h }));
  }
  if (method === "GET" && path === "/" && (res.headers.get("content-type") || "").includes("text/html")) {
    let t = await res.text(); t = t.replace(/<\/body>/i, () => acctBar(me, acc) + "</body>");
    const hh = new Headers(res.headers); hh.delete("content-length"); return new Response(t, { status: res.status, headers: hh });
  }
  return res;
}

// Each non-owner user's bot runs in its own Durable Object with its own SQLite database.
class D1Shim {
  constructor(sql) { this.sql = sql; this.__nvDO = true; }
  prepare(q) { return new ShimStmt(this, q, []); }
  async batch(list) { return list.map((s) => s._exec()); }
  async exec(q) { this.sql.exec(q); return { count: 1 }; }
}
class ShimStmt {
  constructor(db, q, p) { this.db = db; this.q = q; this.p = p; }
  bind(...p) { return new ShimStmt(this.db, this.q, p); }
  _exec() {
    const args = this.p.map((v) => (v === undefined ? null : v === true ? 1 : v === false ? 0 : v));
    const cur = this.db.sql.exec(this.q, ...args);
    const results = cur.toArray();
    let last = null;
    if (/^\s*insert/i.test(this.q)) { try { last = this.db.sql.exec("SELECT last_insert_rowid() AS id").one().id; } catch {} }
    return { results, success: true, meta: { changes: cur.rowsWritten || 0, last_row_id: last, rows_read: cur.rowsRead || 0 } };
  }
  async all() { return this._exec(); }
  async run() { return this._exec(); }
  async raw() { return this._exec().results.map((r) => Object.values(r)); }
  async first(col) { const r = this._exec().results[0]; if (!r) return null; return col ? r[col] : r; }
}
export class TraderDO {
  constructor(state, env) { this.state = state; this.env = env; this.db = new D1Shim(state.storage.sql); }
  e2(uid) { return { ...this.env, DB: this.db, MAIN_DB: this.env.DB, SELF: undefined, NV_UID: uid || "user", RUNNER_ID: undefined }; }
  async fetch(request) {
    const uid = request.headers.get("x-nv-uid") || "", st = this.state.storage;
    await st.put({ uid, ent: Number(request.headers.get("x-nv-ent") || 0), fee: Number(request.headers.get("x-nv-fee") || 0), cust: request.headers.get("x-nv-cust") || "" });
    if (!(await st.getAlarm())) await st.setAlarm(Date.now() + 10000);
    return CORE.fetch(request, this.e2(uid), { waitUntil: (p) => this.state.waitUntil(p) });
  }
  async alarm() {
    const st = this.state.storage, now = Date.now();
    const uid = await st.get("uid"), ent = Number((await st.get("ent")) || 0);
    if (!uid || ent < now) return;
    if (now - Number((await st.get("seen")) || 0) > 3600e3) {
      await st.put("seen", now);
      const u = await this.env.ACCT_DB.prepare("SELECT id FROM users WHERE id = ?").bind(uid).first().catch(() => ({ id: uid }));
      if (!u) { await st.deleteAlarm(); await st.deleteAll(); return; }
    }
    const d = new Date(now), wd = d.getUTCDay(), h = d.getUTCHours();
    const busy = wd >= 1 && wd <= 5 && (h >= 8 || h <= 1);
    await st.setAlarm(now + (busy ? 60000 : 30 * 60000));
    const env = this.e2(uid), waits = [];
    try {
      await CORE.scheduled({ cron: "* * * * *", scheduledTime: now }, env, { waitUntil: (p) => waits.push(p) });
      await Promise.allSettled(waits);
      const rk = "rv:" + d.toISOString().slice(0, 10);
      if (wd >= 1 && wd <= 5 && (h > 21 || (h === 21 && d.getUTCMinutes() >= 20)) && !(await st.get(rk))) {
        await st.put(rk, 1); const w2 = [];
        await CORE.scheduled({ cron: REVIEW_CRON, scheduledTime: now }, env, { waitUntil: (p) => w2.push(p) }); await Promise.allSettled(w2);
      }
      if (marketOpen()) { const ex = { ...env, _kc: new Map() }; const cfg = await getCfg(ex); if (cfg.t3_on && cfg.running) await t3Run(ex).catch(() => {}); }
      if (wd >= 1 && wd <= 5 && h >= 22) await this.bill(uid).catch(() => {});
    } catch {}
  }
  async bill(uid) {
    const st = this.state.storage, rate = Number((await st.get("fee")) || 0), cust = await st.get("cust");
    const day = new Date().toISOString().slice(0, 10); if ((await st.get("billed_day")) === day) return; await st.put("billed_day", day);
    if (!(rate > 0) || !cust) return;
    const since = Number((await st.get("billed_to")) || 0);
    let r; try { r = this.db.sql.exec("SELECT COALESCE(SUM(COALESCE(filled_qty, qty) * COALESCE(filled_price, limit_price)), 0) AS v, COALESCE(MAX(updated), 0) AS mx FROM orders WHERE mode = 'live' AND UPPER(COALESCE(status, '')) = 'FILLED' AND updated > ?", since).one(); } catch { return; }
    const cents = Math.round(r.v * rate * 100);
    if (cents < 50) return;
    const sk = await stripeKey(this.env); if (!sk) return;
    const it = await stripe(sk, "POST", "/invoiceitems", { customer: cust, amount: cents, currency: "usd", description: "Novion Trader 0.3% trade fee on $" + r.v.toFixed(2) + " of real-money trades" });
    await st.put("billed_to", r.mx);
    await acctSchema(this.env);
    await this.env.ACCT_DB.prepare("INSERT INTO trader_fees (uid, ts, notional, cents, stripe_item, note) VALUES (?, ?, ?, ?, ?, ?)").bind(uid, Date.now(), r.v, cents, it.id, "daily").run();
  }
}
export default {
  fetch: (request, env, ctx) => gateFetch(request, env, ctx),
  scheduled: (event, env, ctx) => CORE.scheduled(event, env, ctx),
};
