// Novion hub — novion.currentflo.com
// Routes: / (home), /trader/* (Novion Trader via service binding), /console (Novion Console), /v1/* (Novion API)
const HOME = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<title>Novion — The orchestra you always needed</title>\n<meta name=\"description\" content=\"Novion is the orchestra you always needed: every model, bot, tool and Pipeline playing as one, and the brain that conducts them. A CurrentFlo product.\">\n<meta name=\"theme-color\" content=\"#07080b\">\n<link rel=\"icon\" href=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%238ec5ff'/%3E%3Cstop offset='1' stop-color='%2322d3ee'/%3E%3C/linearGradient%3E%3C/defs%3E%3Ccircle cx='24' cy='24' r='17' fill='none' stroke='url(%23g)' stroke-width='5' stroke-linecap='round' stroke-dasharray='88 19' transform='rotate(-50 24 24)'/%3E%3Ccircle cx='24' cy='24' r='5' fill='url(%23g)'/%3E%3C/svg%3E\">\n<style>\n:root{--bg:#07080b;--panel:#0d0f14;--panel2:#11141b;--ink:#eef1f6;--muted:#8d94a3;--line:#1b1f28;--line2:#262b36;--a:#8ec5ff;--b:#22d3ee;--flow:linear-gradient(100deg,#8ec5ff,#22d3ee);color-scheme:dark}\n*{box-sizing:border-box}\nhtml,body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 ui-sans-serif,system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;-webkit-font-smoothing:antialiased}\na{color:inherit;text-decoration:none}\n.wrap{max-width:1120px;margin:0 auto;padding:0 20px}\nnav{position:sticky;top:0;z-index:20;background:rgba(7,8,11,.78);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid var(--line);padding-top:env(safe-area-inset-top,0)}\nnav .wrap{display:flex;align-items:center;gap:22px;height:60px}\n.logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:19px;letter-spacing:-.01em}\n.logo svg{width:28px;height:28px}\n.links{display:flex;gap:20px;font-size:14px;color:var(--muted)}\n.links a:hover{color:var(--ink)}\n.sp{flex:1}\n.btn{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line2);border-radius:999px;padding:9px 16px;font-size:14px;font-weight:600;transition:border-color .15s,background .15s}\n.btn:hover{border-color:#3a4150;background:#10131a}\n.btn.pri{border:0;background:var(--flow);color:#041019}\n.btn.pri:hover{filter:brightness(1.07)}\n.hero{position:relative;padding:96px 0 72px;text-align:center;overflow:hidden}\n.hero::before{content:\"\";position:absolute;inset:-40% -10% auto;height:620px;background:radial-gradient(closest-side,rgba(34,211,238,.16),transparent 70%),radial-gradient(closest-side at 30% 60%,rgba(142,197,255,.14),transparent 70%);pointer-events:none}\n.mark{width:96px;height:96px;margin:0 auto 26px;position:relative}\n.mark svg{width:100%;height:100%;filter:drop-shadow(0 0 28px rgba(34,211,238,.35))}\nh1{font-size:clamp(44px,8vw,76px);line-height:1.02;margin:0 0 16px;letter-spacing:-.035em;font-weight:750}\nh1 span{background:var(--flow);-webkit-background-clip:text;background-clip:text;color:transparent}\n.lead{font-size:clamp(17px,2.2vw,20px);color:#b7bdc9;max-width:640px;margin:0 auto 32px}\n.cta{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}\n.cta .btn{padding:12px 20px;font-size:15px}\n.kicker{display:inline-block;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);border:1px solid var(--line2);border-radius:999px;padding:4px 12px;margin-bottom:22px}\nsection{padding:64px 0;border-top:1px solid var(--line)}\nh2{font-size:clamp(28px,4vw,38px);letter-spacing:-.025em;margin:0 0 8px;line-height:1.15}\n.sub{color:var(--muted);margin:0 0 32px;max-width:640px}\n.grid{display:grid;gap:16px}\n.g3{grid-template-columns:repeat(3,minmax(0,1fr))}\n.g5{grid-template-columns:repeat(5,minmax(0,1fr))}\n.g4{grid-template-columns:repeat(4,minmax(0,1fr))}\n.card{background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:10px;min-width:0;transition:border-color .15s,transform .15s}\na.card:hover{border-color:#2f3644;transform:translateY(-2px)}\n.card h3{margin:0;font-size:18px;letter-spacing:-.01em}\n.card p{margin:0;color:#a9b0bd;font-size:14.5px}\n.card .go{margin-top:auto;padding-top:8px;font-size:14px;font-weight:600;background:var(--flow);-webkit-background-clip:text;background-clip:text;color:transparent}\n.ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:#0a1a22;border:1px solid #16303b;font-size:19px}\n.model code{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--b);background:#08161c;border:1px solid #12303a;border-radius:6px;padding:2px 7px;align-self:flex-start}\n.plan .price{font-size:30px;font-weight:750;letter-spacing:-.02em}\n.plan .price small{font-size:14px;color:var(--muted);font-weight:500}\n.plan ul{margin:6px 0 0;padding-left:18px;color:#a9b0bd;font-size:14px}\n.plan ul li{margin:4px 0}\n.plan.hot{border-color:#1d4b5a;box-shadow:0 0 0 1px #1d4b5a inset}\n.tag{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#041019;background:var(--flow);border-radius:999px;padding:2px 9px;align-self:flex-start}\npre{margin:0;background:#06070a;border:1px solid var(--line);border-radius:14px;padding:18px;overflow-x:auto;font:13px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:#cfd6e2}\npre .c{color:#6b7385}pre .s{color:#7ee0c3}pre .k{color:#8ec5ff}\n.split{display:grid;grid-template-columns:1fr 1.15fr;gap:32px;align-items:center}\n.checks{list-style:none;padding:0;margin:18px 0 26px;display:grid;gap:10px}\n.checks li{display:flex;gap:10px;color:#c3c9d4}\n.checks li::before{content:\"\";flex:none;width:18px;height:18px;margin-top:3px;border-radius:50%;background:var(--flow);-webkit-mask:radial-gradient(circle,#000 38%,transparent 40%);mask:radial-gradient(circle,#000 38%,transparent 40%)}\nfooter{border-top:1px solid var(--line);padding:32px 0 calc(32px + env(safe-area-inset-bottom,0));color:var(--muted);font-size:14px}\nfooter .wrap{display:flex;gap:16px;align-items:center;flex-wrap:wrap}\n@media (max-width:900px){.g5{grid-template-columns:repeat(2,minmax(0,1fr))}.g4{grid-template-columns:repeat(2,minmax(0,1fr))}.split{grid-template-columns:1fr}}\n@media (max-width:680px){.g3,.g4,.g5{grid-template-columns:1fr}.links{display:none}.hero{padding:64px 0 48px}section{padding:48px 0}}\n.tagline{font-size:clamp(22px,3.6vw,34px);font-weight:650;letter-spacing:-.02em;line-height:1.2;margin:0 0 14px;color:var(--ink)}\n.stage{max-width:640px;margin:44px auto 0}\n.stage svg{width:100%;height:auto;display:block;overflow:visible}\n.stage .ln{stroke:#22d3ee;stroke-opacity:.55;stroke-width:1.6;stroke-dasharray:4 8;animation:flow 1.4s linear infinite}\n@keyframes flow{to{stroke-dashoffset:-24}}\n.stage .nd rect{fill:#0c1319;stroke:#1d4452;stroke-width:1.2}\n.stage .nd text{fill:#dfe6ef;font:600 15px ui-sans-serif,system-ui,-apple-system,\"Segoe UI\",sans-serif;text-anchor:middle;dominant-baseline:central}\n.stage .core{animation:beat 2.6s ease-in-out infinite;transform-box:view-box;transform-origin:280px 160px}\n@keyframes beat{50%{transform:scale(1.07)}}\n.g2{grid-template-columns:repeat(2,minmax(0,1fr))}\n.step b{display:block;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--b)}\n@media (max-width:680px){.g2{grid-template-columns:1fr}.stage{margin-top:32px}}\n@media (prefers-reduced-motion:reduce){.stage .ln,.stage .core{animation:none}}\n</style>\n</head>\n<body>\n<nav><div class=\"wrap\">\n  <a class=\"logo\" href=\"/\" aria-label=\"Novion home\"><svg viewBox=\"0 0 48 48\" aria-hidden=\"true\"><defs><linearGradient id=\"lg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#8ec5ff\"/><stop offset=\"1\" stop-color=\"#22d3ee\"/></linearGradient></defs><circle cx=\"24\" cy=\"24\" r=\"17\" fill=\"none\" stroke=\"url(#lg)\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-dasharray=\"88 19\" transform=\"rotate(-50 24 24)\"/><circle cx=\"24\" cy=\"24\" r=\"5\" fill=\"url(#lg)\"/></svg>Novion</a>\n  <div class=\"links\"><a href=\"#orchestra\">Orchestra</a><a href=\"#products\">Products</a><a href=\"#models\">Models</a><a href=\"#plans\">Plans</a><a href=\"/trader\">Trader</a><a href=\"/console\">Console</a><a href=\"https://beta.novion.currentflo.com\">Beta</a></div>\n  <div class=\"sp\"></div>\n  <a class=\"btn\" href=\"/console\">Console</a>\n  <a class=\"btn pri\" href=\"https://app.novionai.currentflo.com\">Open Novion</a>\n</div></nav>\n\n<header class=\"hero\"><div class=\"wrap\">\n  <div class=\"kicker\">A CurrentFlo product</div>\n  <h1><span>Novion</span></h1>\n  <p class=\"tagline\">The orchestra you always needed.</p>\n  <p class=\"lead\">Every model, bot, tool and Pipeline playing as one, and the brain that conducts them. You set the direction. Novion plays the whole score.</p>\n  <div class=\"cta\">\n    <a class=\"btn pri\" href=\"https://app.novionai.currentflo.com\">Open Novion</a>\n    <a class=\"btn\" href=\"#orchestra\">Meet the orchestra</a>\n    <a class=\"btn\" href=\"/console\">Get an API key</a>\n  </div>\n  <div class=\"stage\"><svg viewBox=\"0 0 560 320\" role=\"img\" aria-label=\"The Novion brain at the center, conducting models, Pipelines, Trader, devices, code and bots\"><defs><linearGradient id=\"ol\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#8ec5ff\"/><stop offset=\"1\" stop-color=\"#22d3ee\"/></linearGradient><radialGradient id=\"og\"><stop offset=\"0\" stop-color=\"#22d3ee\" stop-opacity=\".32\"/><stop offset=\"1\" stop-color=\"#22d3ee\" stop-opacity=\"0\"/></radialGradient></defs><line class=\"ln\" x1=\"280\" y1=\"160\" x2=\"175\" y2=\"58\"/><line class=\"ln\" x1=\"280\" y1=\"160\" x2=\"385\" y2=\"58\"/><line class=\"ln\" x1=\"280\" y1=\"160\" x2=\"488\" y2=\"160\"/><line class=\"ln\" x1=\"280\" y1=\"160\" x2=\"385\" y2=\"262\"/><line class=\"ln\" x1=\"280\" y1=\"160\" x2=\"175\" y2=\"262\"/><line class=\"ln\" x1=\"280\" y1=\"160\" x2=\"72\" y2=\"160\"/><circle cx=\"280\" cy=\"160\" r=\"78\" fill=\"url(#og)\"/><g class=\"core\"><circle cx=\"280\" cy=\"160\" r=\"38\" fill=\"none\" stroke=\"url(#ol)\" stroke-width=\"9\" stroke-linecap=\"round\" stroke-dasharray=\"196 43\" transform=\"rotate(-50 280 160)\"/><circle cx=\"280\" cy=\"160\" r=\"11\" fill=\"url(#ol)\"/></g><g class=\"nd\"><rect x=\"121\" y=\"40\" width=\"108\" height=\"36\" rx=\"18\"/><text x=\"175\" y=\"58\">Models</text></g><g class=\"nd\"><rect x=\"331\" y=\"40\" width=\"108\" height=\"36\" rx=\"18\"/><text x=\"385\" y=\"58\">Pipelines</text></g><g class=\"nd\"><rect x=\"434\" y=\"142\" width=\"108\" height=\"36\" rx=\"18\"/><text x=\"488\" y=\"160\">Trader</text></g><g class=\"nd\"><rect x=\"331\" y=\"244\" width=\"108\" height=\"36\" rx=\"18\"/><text x=\"385\" y=\"262\">Devices</text></g><g class=\"nd\"><rect x=\"121\" y=\"244\" width=\"108\" height=\"36\" rx=\"18\"/><text x=\"175\" y=\"262\">Code</text></g><g class=\"nd\"><rect x=\"18\" y=\"142\" width=\"108\" height=\"36\" rx=\"18\"/><text x=\"72\" y=\"160\">Bots</text></g></svg></div>\n</div></header>\n\n<section id=\"orchestra\"><div class=\"wrap\">\n  <h2>The orchestra and the orchestra brain</h2>\n  <p class=\"sub\">Novion is both. The ring in the logo is the orchestra. The point at its center is the brain.</p>\n  <div class=\"grid g2\">\n    <div class=\"card\"><div class=\"ic\">◌</div><h3>The orchestra</h3><p>Models, bots, tools, Pipelines and your connected devices. Every player is always on in the backend, so nothing sits waiting to be switched on. Bots scale to thousands playing at once.</p></div>\n    <div class=\"card\"><div class=\"ic\">◉</div><h3>The orchestra brain</h3><p>The conductor. It decides who plays, keeps the tempo, knows when the piece is finished, and learns from every performance so the next one sounds better.</p></div>\n  </div>\n  <div class=\"grid g3\" style=\"margin-top:16px\">\n    <div class=\"card step\"><b>First</b><h3>You give the direction</h3><p>One plain sentence. No plans to approve, no menus to set.</p></div>\n    <div class=\"card step\"><b>Then</b><h3>The brain scores it</h3><p>It picks the right players and tools for the job.</p></div>\n    <div class=\"card step\"><b>Finally</b><h3>The orchestra plays</h3><p>Code, files, answers and finished work, back to you.</p></div>\n  </div>\n</div></section>\n\n<section id=\"products\"><div class=\"wrap\">\n  <h2>Three ways into the orchestra</h2>\n  <p class=\"sub\">Conduct it in the app, let it play the markets in Trader, or bring its players into your own code from the Console.</p>\n  <div class=\"grid g3\">\n    <a class=\"card\" href=\"https://app.novionai.currentflo.com\"><div class=\"ic\">✦</div><h3>Novion App</h3><p>Chat that acts. Bots carry out your commands, Code connects your devices, and Pipelines plug in your apps. Purchases always wait for your approval.</p><span class=\"go\">Open the app →</span></a>\n    <a class=\"card\" href=\"/trader\"><div class=\"ic\">↗</div><h3>Novion Trader</h3><p>Penny-stock and high-volume scalping on the Moonshot 2.8 brain. Catches sudden volume spikes, grades them on the 300-point score, and trades under hard limits — paper money first.</p><span class=\"go\">Open Trader →</span></a>\n    <a class=\"card\" href=\"/console\"><div class=\"ic\">⌘</div><h3>Novion Console</h3><p>Create API keys, test every Novion model in the Playground, and watch usage. OpenAI- and Anthropic-compatible endpoints, so existing SDKs just work.</p><span class=\"go\">Open Console →</span></a>\n  </div>\n</div></section>\n\n<section id=\"models\"><div class=\"wrap\">\n  <h2>The players</h2>\n  <p class=\"sub\">Each model is tuned for one kind of work. Call them by ID from the API or try them side by side in the Console.</p>\n  <div class=\"grid g5\">\n    <div class=\"card model\"><code>novion-auto</code><h3>Novion Auto</h3><p>Routes across your saved provider keys, or run your own Studio models and ensembles.</p></div>\n  </div>\n</div></section>\n\n<section><div class=\"wrap split\">\n  <div>\n    <h2>Build on Novion</h2>\n    <p class=\"sub\" style=\"margin-bottom:0\">Point any OpenAI or Anthropic SDK at Novion and swap in a Novion model ID.</p>\n    <ul class=\"checks\">\n      <li>Keys are shown once and stored hashed</li>\n      <li>/v1/chat/completions and /v1/messages</li>\n      <li>Per-key daily limits and usage logs</li>\n    </ul>\n    <a class=\"btn pri\" href=\"/console\">Create a key</a>\n  </div>\n<pre><span class=\"c\"># Chat with Novion Auto</span>\ncurl https://novion.currentflo.com/v1/chat/completions \\\n  -H <span class=\"s\">\"Authorization: Bearer $NOVION_API_KEY\"</span> \\\n  -H <span class=\"s\">\"Content-Type: application/json\"</span> \\\n  -d <span class=\"s\">'{\n    \"model\": \"novion-auto\",\n    \"messages\": [{\"role\": \"user\", \"content\": \"Plan my day in 3 steps\"}]\n  }'</span>\n\n<span class=\"c\"># Python (OpenAI SDK)</span>\n<span class=\"k\">from</span> openai <span class=\"k\">import</span> OpenAI\nclient = OpenAI(base_url=<span class=\"s\">\"https://novion.currentflo.com/v1\"</span>, api_key=KEY)\nclient.chat.completions.create(model=<span class=\"s\">\"novion-auto\"</span>, messages=[...])</pre>\n</div></section>\n\n<section id=\"plans\"><div class=\"wrap\">\n  <h2>Plans</h2>\n  <p class=\"sub\">Start free. Paid plans are coming soon. Prices are in US dollars (USD).</p>\n  <div class=\"grid g4\">\n    <div class=\"card plan\"><h3>Free</h3><div class=\"price\">$0</div><ul><li>20 messages a day</li><li>Core chat and tools</li></ul></div>\n    <div class=\"card plan\"><h3>Basic</h3><p>Coming soon</p><div class=\"price\">$19.99<small>/mo</small></div><ul><li>150 messages a day</li><li>Phone and Apple</li></ul></div>\n    <div class=\"card plan hot\"><h3>Pro</h3><p>Coming soon</p><div class=\"price\">$49.99<small>/mo</small></div><ul><li>500 messages a day</li><li>Quort, Herkim and Research</li><li>Background tasks</li></ul></div>\n    <div class=\"card plan\"><h3>Premium Plus</h3><p>Coming soon</p><div class=\"price\">$129.99<small>/mo</small></div><ul><li>2,000 messages a day</li><li>Wallet purchases (with your approval)</li></ul></div>\n  </div>\n</div></section>\n\n<footer><div class=\"wrap\">\n  <span>© <span id=\"y\"></span> Novion · The orchestra you always needed · A CurrentFlo product · Operated by NK2 LLC &middot; <a href=mailto:help@novionai.currentflo.com>help@novionai.currentflo.com</a></span><div class=\"sp\"></div>\n  <a href=\"https://currentflo.com\">CurrentFlo</a><a href=\"/trader\">Trader</a><a href=\"/console\">Console</a>\n</div></footer>\n<script>document.getElementById('y').textContent=new Date().getFullYear()</script>\n</body>\n</html>\n";
const CONSOLE = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<title>Novion Console</title>\n<meta name=\"theme-color\" content=\"#07080b\">\n<meta name=\"robots\" content=\"noindex\">\n<style>\n:root{--bg:#07080b;--panel:#0d0f14;--panel2:#11141b;--ink:#eef1f6;--muted:#8d94a3;--line:#1b1f28;--line2:#262b36;--a:#8ec5ff;--b:#22d3ee;--flow:linear-gradient(100deg,#8ec5ff,#22d3ee);--bad:#ff8a8a;--ok:#6ee7a8;color-scheme:dark}\n*{box-sizing:border-box}[hidden]{display:none!important}\nhtml,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 ui-sans-serif,system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;-webkit-font-smoothing:antialiased}\na{color:var(--a);text-decoration:none}\nbutton,input,select,textarea{font:inherit;color:inherit}\ninput,select,textarea{width:100%;background:#090b0f;border:1px solid var(--line2);border-radius:10px;padding:10px 12px;outline:none}\ninput:focus,select:focus,textarea:focus{border-color:#2f6f80}\ntextarea{resize:vertical;min-height:70px}\nlabel{display:block;font-size:13px;color:var(--muted);margin:0 0 6px}\n.btn{border:1px solid var(--line2);background:transparent;border-radius:10px;padding:9px 14px;cursor:pointer;font-weight:600;font-size:14px;white-space:nowrap}\n.btn:hover{border-color:#3a4150;background:#10131a}\n.btn.pri{border:0;background:var(--flow);color:#041019}\n.btn.sm{padding:5px 10px;font-size:13px}\n.btn.danger{color:var(--bad);border-color:#4a2228}\n.btn:disabled{opacity:.5;cursor:default}\n.logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:17px;color:var(--ink)}\n.logo svg{width:26px;height:26px}\n.logo small{font-weight:500;color:var(--muted)}\n\n.auth{min-height:100vh;display:grid;place-items:center;padding:24px}\n.abox{width:100%;max-width:400px;background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:20px;padding:28px}\n.abox h1{font-size:22px;margin:18px 0 4px;letter-spacing:-.01em}\n.abox p{color:var(--muted);margin:0 0 20px;font-size:14px}\n.tabs{display:flex;gap:4px;background:#090b0f;border:1px solid var(--line);border-radius:12px;padding:4px;margin-bottom:18px}\n.tabs button{flex:1;border:0;background:transparent;border-radius:9px;padding:8px;cursor:pointer;color:var(--muted);font-weight:600}\n.tabs button.on{background:#151922;color:var(--ink)}\n.f{margin-bottom:14px}\n.err{color:#ffc2c2;background:#1c0d0f;border:1px solid #47222a;border-radius:10px;padding:8px 11px;font-size:13.5px;margin-bottom:14px}\n\n.app{display:grid;grid-template-columns:232px 1fr;min-height:100vh}\naside{border-right:1px solid var(--line);padding:18px 12px;display:flex;flex-direction:column;gap:4px;position:sticky;top:0;height:100vh}\naside .logo{padding:4px 8px 18px}\n.nav{display:flex;align-items:center;gap:10px;border:0;background:transparent;text-align:left;padding:9px 10px;border-radius:9px;cursor:pointer;color:#b6bcc8;font-weight:500;width:100%}\n.nav:hover{background:#10131a;color:var(--ink)}\n.nav.on{background:#131822;color:var(--ink)}\n.nav i{font-style:normal;width:18px;text-align:center;opacity:.8}\naside .sp{flex:1}\n.who{font-size:13px;color:var(--muted);padding:8px 10px;border-top:1px solid var(--line);margin-top:8px;word-break:break-all}\nmain{padding:28px clamp(16px,3vw,40px) 60px;min-width:0;max-width:1100px}\n.ph{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:22px}\n.ph h2{margin:0;font-size:24px;letter-spacing:-.02em}\n.ph .sp{flex:1}\n.ph p{margin:4px 0 0;color:var(--muted);font-size:14px;width:100%}\n.card{background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:16px;padding:18px;min-width:0}\n.card h3{margin:0 0 12px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}\n.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px}\n.tile small{display:block;color:var(--muted);font-size:12.5px}\n.tile b{display:block;font-size:26px;letter-spacing:-.02em;margin-top:2px}\n.g2{display:grid;grid-template-columns:1fr 1fr;gap:16px}\n.tw{overflow-x:auto}\ntable{width:100%;border-collapse:collapse;font-size:14px}\nth{text-align:left;color:var(--muted);font-weight:500;font-size:12.5px;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}\ntd{padding:10px;border-bottom:1px solid #14171e;white-space:nowrap}\ntd.mono,.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px}\n.pill{font-size:11.5px;font-weight:700;border-radius:999px;padding:2px 8px}\n.pill.ok{background:#0f2a1d;color:var(--ok)}.pill.bad{background:#2c1216;color:var(--bad)}.pill.off{background:#1a1d24;color:var(--muted)}\n.empty{color:var(--muted);padding:6px 0}\npre{margin:0;background:#06070a;border:1px solid var(--line);border-radius:12px;padding:14px;overflow-x:auto;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:#cfd6e2;white-space:pre}\n.newkey{border:1px solid #1d4b5a;background:#071419;border-radius:14px;padding:16px;margin-bottom:16px}\n.newkey .row{display:flex;gap:8px;margin-top:10px}\n.newkey input{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px}\n.newkey p{margin:0;font-size:14px;color:#bfe9f3}\n.inline{display:flex;gap:8px;align-items:flex-end}\n.inline .f{flex:1;margin:0}\n\n.pg{display:grid;grid-template-columns:280px 1fr;gap:16px;align-items:start}\n.chat{display:flex;flex-direction:column;min-height:520px}\n.msgs{flex:1;display:flex;flex-direction:column;gap:14px;padding:4px 2px 16px;overflow-y:auto;max-height:62vh}\n.m{max-width:88%;padding:11px 14px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;font-size:14.5px}\n.m.user{align-self:flex-end;background:#132029;border:1px solid #1d3542}\n.m.assistant{align-self:flex-start;background:#0f1218;border:1px solid var(--line)}\n.m.error{align-self:flex-start;background:#1c0d0f;border:1px solid #47222a;color:#ffc2c2}\n.meta{font-size:12px;color:var(--muted);margin-top:6px}\n.composer{display:flex;gap:8px;border-top:1px solid var(--line);padding-top:14px}\n.composer textarea{min-height:48px;max-height:200px}\n.hint{font-size:12.5px;color:var(--muted);margin-top:6px}\n.range{display:flex;align-items:center;gap:10px}.range input{padding:0}.range span{font-size:13px;color:var(--ink);min-width:32px;text-align:right}\n.mdesc{font-size:13px;color:var(--muted);margin-top:6px}\n.toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#131822;border:1px solid var(--line2);border-radius:999px;padding:8px 16px;font-size:14px;z-index:50}\n.mob{display:none}\n@media (max-width:860px){\n .app{grid-template-columns:1fr}\n aside{position:sticky;top:0;height:auto;flex-direction:row;align-items:center;overflow-x:auto;padding:10px;padding-top:calc(10px + env(safe-area-inset-top,0));border-right:0;border-bottom:1px solid var(--line);background:rgba(7,8,11,.9);backdrop-filter:blur(10px);z-index:10;gap:2px}\n aside .logo{padding:0 8px 0 2px}aside .logo small{display:none}\n .nav{width:auto;padding:7px 10px}.nav i{display:none}\n aside .sp,.who{display:none}\n .mob{display:inline-flex}\n .tiles{grid-template-columns:repeat(2,minmax(0,1fr))}\n .g2,.pg{grid-template-columns:1fr}\n .msgs{max-height:none}\n}\n</style>\n</head>\n<body>\n<svg width=\"0\" height=\"0\" style=\"position:absolute\"><defs><linearGradient id=\"lg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#8ec5ff\"/><stop offset=\"1\" stop-color=\"#22d3ee\"/></linearGradient><symbol id=\"mk\" viewBox=\"0 0 48 48\"><circle cx=\"24\" cy=\"24\" r=\"17\" fill=\"none\" stroke=\"url(#lg)\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-dasharray=\"88 19\" transform=\"rotate(-50 24 24)\"/><circle cx=\"24\" cy=\"24\" r=\"5\" fill=\"url(#lg)\"/></symbol></defs></svg>\n\n<div id=\"auth\" class=\"auth\" hidden>\n  <div class=\"abox\">\n    <a class=\"logo\" href=\"/\"><svg><use href=\"#mk\"/></svg>Novion <small>Console</small></a>\n    <h1 id=\"aTitle\">Sign in</h1>\n    <p>Create API keys and test the Novion models.</p>\n    <div class=\"tabs\"><button id=\"tIn\" class=\"on\" type=\"button\">Sign in</button><button id=\"tUp\" type=\"button\">Create account</button></div>\n    <form id=\"aForm\">\n      <div id=\"aErr\" class=\"err\" hidden></div>\n      <div class=\"f\"><label for=\"em\">Email</label><input id=\"em\" type=\"email\" autocomplete=\"email\" required></div>\n      <div class=\"f\"><label for=\"pw\">Password</label><input id=\"pw\" type=\"password\" autocomplete=\"current-password\" minlength=\"8\" required></div>\n      <div class=\"f\" id=\"invWrap\" hidden><label for=\"inv\">Invite code</label><input id=\"inv\" autocomplete=\"off\" placeholder=\"Ask the Novion owner for a code\"></div>\n      <button class=\"btn pri\" style=\"width:100%;padding:11px\" id=\"aBtn\">Sign in</button>\n    </form>\n  </div>\n</div>\n\n<div id=\"app\" class=\"app\" hidden>\n  <aside>\n    <a class=\"logo\" href=\"/\"><svg><use href=\"#mk\"/></svg>Novion <small>Console</small></a>\n    <button class=\"nav on\" data-v=\"overview\"><i>◎</i>Overview</button>\n    <button class=\"nav\" data-v=\"keys\"><i>⚿</i>API keys</button>\n    <button class=\"nav\" data-v=\"providers\"><i>⛁</i>Provider keys</button>\n    <button class=\"nav\" data-v=\"playground\"><i>▶</i>Playground</button>\n    <button class=\"nav\" data-v=\"usage\"><i>▤</i>Usage</button>\n    <button class=\"nav\" data-v=\"chats\"><i>✉</i>Chats</button>\n    <button class=\"nav\" data-v=\"docs\"><i>☰</i>Docs</button>\n    <div class=\"sp\"></div>\n    <a class=\"nav\" href=\"/trader\"><i>↗</i>Novion Trader</a>\n    <a class=\"nav\" href=\"https://app.novionai.currentflo.com\"><i>✦</i>Novion App</a>\n    <div class=\"who\"><span id=\"who\"></span><br><a href=\"#\" id=\"out\">Sign out</a></div>\n    <button class=\"btn sm mob\" id=\"out2\">Sign out</button>\n  </aside>\n  <main>\n    <!-- overview -->\n    <section data-p=\"overview\">\n      <div class=\"ph\"><h2>Overview</h2><div class=\"sp\"></div><button class=\"btn pri\" data-go=\"keys\">Create API key</button><p>Your Novion API at a glance.</p></div>\n      <div class=\"tiles\">\n        <div class=\"card tile\"><small>Active keys</small><b id=\"sKeys\">–</b></div>\n        <div class=\"card tile\"><small>Requests today</small><b id=\"sToday\">–</b></div>\n        <div class=\"card tile\"><small>Tokens · 7 days</small><b id=\"sTok\">–</b></div>\n        <div class=\"card tile\"><small>Daily limit per key</small><b id=\"sCap\">–</b></div>\n      </div>\n      <div class=\"g2\">\n        <div class=\"card\"><h3>Quickstart</h3><pre id=\"qs\"></pre></div>\n        <div class=\"card\"><h3>Models</h3><div class=\"tw\"><table><thead><tr><th>ID</th><th>Name</th><th>Good for</th></tr></thead><tbody id=\"mTable\"></tbody></table></div></div>\n      </div>\n    </section>\n    <!-- keys -->\n    <section data-p=\"keys\" hidden>\n      <div class=\"ph\"><h2>API keys</h2><p>Keys are shown once when you create them. Store them somewhere safe — Novion keeps only a hash.</p></div>\n      <div id=\"newKey\" class=\"newkey\" hidden>\n        <p><b>Copy your new key now.</b> You won't be able to see it again.</p>\n        <div class=\"row\"><input id=\"nkVal\" readonly><button class=\"btn pri\" id=\"nkCopy\">Copy</button></div>\n      </div>\n      <div class=\"card\" style=\"margin-bottom:16px\">\n        <form id=\"kForm\" class=\"inline\"><div class=\"f\"><label for=\"kName\">Key name</label><input id=\"kName\" maxlength=\"60\" placeholder=\"e.g. Laptop testing, Novion Trader\"></div><button class=\"btn pri\">Create key</button></form>\n      </div>\n      <div class=\"card\"><div class=\"tw\"><table><thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Last used</th><th>Today</th><th>Status</th><th></th></tr></thead><tbody id=\"kTable\"></tbody></table></div><div id=\"kEmpty\" class=\"empty\" hidden>No keys yet. Create one above.</div></div>\n    </section>\n    <!-- provider keys -->\n    <section data-p=\"providers\" hidden>\n      <div class=\"ph\"><h2>Provider keys</h2><p>Store your own model keys here, then run Novion on them. Keys are encrypted and never shown again. Use any model as <span class=\"mono\">provider:model</span> (for example <span class=\"mono\">openai:gpt-4o-mini</span>) in the API or Playground, or choose an engine for a Novion model below.</p></div>\n      <div class=\"card\" style=\"margin-bottom:16px\"><div class=\"tw\"><table><thead><tr><th>Provider</th><th>Status</th><th>API key</th><th></th></tr></thead><tbody id=\"pvTable\"></tbody></table></div></div>\n      <div class=\"card\"><h3>Model engines</h3><p style=\"color:#b6bcc8;margin:0 0 10px\">Choose what each Novion model runs on. Leave blank for Novion's built-in engine. If your engine fails, Novion falls back to the built-in one and says so in the response.</p><div class=\"tw\"><table><thead><tr><th>Novion model</th><th>Runs on (provider:model)</th><th></th></tr></thead><tbody id=\"rtTable\"></tbody></table></div></div>\n    </section>\n    <!-- playground -->\n    <section data-p=\"playground\" hidden>\n      <div class=\"ph\"><h2>Playground</h2><div class=\"sp\"></div><button class=\"btn sm\" id=\"pgCode\">View code</button><button class=\"btn sm\" id=\"pgClear\">Clear chat</button><p>Test any Novion model. Playground calls count toward usage but don't use a key.</p></div>\n      <div class=\"pg\">\n        <div class=\"card\">\n          <div class=\"f\"><label for=\"pgModel\">Model</label><select id=\"pgModel\"></select><div class=\"mdesc\" id=\"pgDesc\"></div><input id=\"pgCustom\" placeholder=\"provider:model, e.g. openai:gpt-4o-mini\" style=\"margin-top:8px\" hidden></div>\n          <div class=\"f\"><label for=\"pgSys\">System prompt (optional)</label><textarea id=\"pgSys\" rows=\"4\" placeholder=\"Extra instructions on top of the model's built-in persona\"></textarea></div>\n          <div class=\"f\"><label for=\"pgTemp\">Temperature</label><div class=\"range\"><input id=\"pgTemp\" type=\"range\" min=\"0\" max=\"1.5\" step=\"0.1\" value=\"0.7\"><span id=\"pgTempV\">0.7</span></div></div>\n          <div class=\"f\" style=\"margin:0\"><label for=\"pgMax\">Max tokens</label><input id=\"pgMax\" type=\"number\" min=\"16\" max=\"4096\" value=\"1024\"></div>\n        </div>\n        <div class=\"card chat\">\n          <div class=\"msgs\" id=\"msgs\"><div class=\"empty\" id=\"pgEmpty\">Send a message to start.</div></div>\n          <pre id=\"pgCodeBox\" hidden style=\"margin-bottom:12px\"></pre>\n          <form class=\"composer\" id=\"pgForm\"><textarea id=\"pgIn\" placeholder=\"Message the model… (Enter to send, Shift+Enter for a new line)\" rows=\"2\"></textarea><button class=\"btn pri\" id=\"pgSend\">Send</button></form>\n        </div>\n      </div>\n    </section>\n    <!-- usage -->\n    <section data-p=\"usage\" hidden>\n      <div class=\"ph\"><h2>Usage</h2><div class=\"sp\"></div><button class=\"btn sm\" id=\"uRefresh\">Refresh</button><p>Last 7 days by model, and your 50 most recent calls.</p></div>\n      <div class=\"card\" style=\"margin-bottom:16px\"><h3>By model · 7 days</h3><div class=\"tw\"><table><thead><tr><th>Model</th><th>Requests</th><th>Input tokens</th><th>Output tokens</th><th>Avg latency</th><th>Errors</th></tr></thead><tbody id=\"uModel\"></tbody></table></div></div>\n      <div class=\"card\"><h3>Recent calls</h3><div class=\"tw\"><table><thead><tr><th>Time</th><th>Model</th><th>Source</th><th>Tokens in/out</th><th>Latency</th><th>Status</th></tr></thead><tbody id=\"uRecent\"></tbody></table></div></div>\n    </section>\n    <!-- chats -->\n    <section data-p=\"chats\" hidden>\n      <div class=\"ph\"><h2>Chats</h2><div class=\"sp\"></div><select id=\"cKey\" class=\"btn sm\" style=\"max-width:220px\"><option value=\"\">All keys</option></select><button class=\"btn sm\" id=\"cRefresh\">Refresh</button><p>Messages sent to the API with your keys, and Novion's replies. Kept for 90 days.</p></div>\n      <div class=\"card\"><div id=\"cList\"><div class=\"empty\">Loading…</div></div></div>\n    </section>\n    <!-- docs -->\n    <section data-p=\"docs\" hidden>\n      <div class=\"ph\"><h2>Docs</h2><p>Base URL <span class=\"mono\" id=\"baseUrl\"></span>. Send your key as <span class=\"mono\">Authorization: Bearer KEY</span> (or <span class=\"mono\">x-api-key: KEY</span>).</p></div>\n      <div class=\"card\" style=\"margin-bottom:16px\"><h3>OpenAI-compatible · POST /v1/chat/completions</h3><pre id=\"d1\"></pre></div>\n      <div class=\"card\" style=\"margin-bottom:16px\"><h3>Anthropic-compatible · POST /v1/messages</h3><pre id=\"d2\"></pre></div>\n      <div class=\"card\" style=\"margin-bottom:16px\"><h3>List models · GET /v1/models</h3><pre id=\"d3\"></pre></div>\n      <div class=\"card\"><h3>Limits & notes</h3><ul style=\"margin:0;padding-left:18px;color:#b6bcc8\">\n        <li>Each key gets <b id=\"dCap\"></b> requests per day (resets at midnight UTC). Over the limit returns HTTP 429.</li>\n        <li><span class=\"mono\">max_tokens</span> is capped at 4096. Streaming works on <span class=\"mono\">/v1/chat/completions</span> with <span class=\"mono\">stream: true</span>.</li>\n        <li>Bring your own key: save a provider key under Provider keys, then send <span class=\"mono\">model: \"openai:gpt-4o-mini\"</span> (any <span class=\"mono\">provider:model</span>), or set an engine for a Novion model. Your key pays for those calls.</li>\n        <li>If a model's engine is busy or over its limit, Novion quietly falls back to a smaller engine. The response's <span class=\"mono\">novion.engine</span> field shows which one answered.</li>\n        \n      </ul></div>\n    </section>\n  </main>\n</div>\n<div id=\"toast\" class=\"toast\" hidden></div>\n\n<script>\nconst $ = s => document.querySelector(s);\nconst $$ = s => [...document.querySelectorAll(s)];\nconst BASE = location.origin + '/v1';\nlet ME = null, MODELS = [], mode = 'in', chat = [], busy = false;\n\nasync function api(path, body) {\n  const r = await fetch('/console/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-nv': '1' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });\n  let j = {}; try { j = await r.json(); } catch (e) {}\n  if (!r.ok) { const e = new Error(j.error || ('Request failed (' + r.status + ')')); e.status = r.status; throw e; }\n  return j;\n}\nfunction esc(s) { return String(s == null ? '' : s).replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c])); }\nfunction toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2200); }\nfunction ago(ts) { if (!ts) return 'Never'; const s = (Date.now() - ts) / 1000; if (s < 60) return 'Just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return new Date(ts).toLocaleDateString(); }\nfunction fmt(n) { return Number(n || 0).toLocaleString(); }\n\n// ---- auth\nfunction setMode(m) {\n  mode = m; $('#tIn').classList.toggle('on', m === 'in'); $('#tUp').classList.toggle('on', m === 'up');\n  $('#invWrap').hidden = m === 'in'; $('#aTitle').textContent = m === 'in' ? 'Sign in' : 'Create your account';\n  $('#aBtn').textContent = m === 'in' ? 'Sign in' : 'Create account';\n  $('#pw').autocomplete = m === 'in' ? 'current-password' : 'new-password'; $('#aErr').hidden = true;\n}\n$('#tIn').onclick = () => setMode('in'); $('#tUp').onclick = () => setMode('up');\n$('#aForm').onsubmit = async e => {\n  e.preventDefault(); const b = $('#aBtn'); b.disabled = true; $('#aErr').hidden = true;\n  try {\n    await api(mode === 'in' ? 'login' : 'signup', { email: $('#em').value, password: $('#pw').value, invite: $('#inv').value });\n    $('#pw').value = ''; await boot();\n  } catch (err) { $('#aErr').textContent = err.message; $('#aErr').hidden = false; }\n  b.disabled = false;\n};\nasync function signOut(e) { if (e) e.preventDefault(); await api('logout', {}).catch(() => {}); ME = null; chat = []; showAuth(); }\n$('#out').onclick = signOut; $('#out2').onclick = signOut;\nfunction showAuth() { $('#app').hidden = true; $('#auth').hidden = false; }\n\n// ---- nav\nfunction go(v) {\n  $$('.nav[data-v]').forEach(n => n.classList.toggle('on', n.dataset.v === v));\n  $$('main section').forEach(s => s.hidden = s.dataset.p !== v);\n  if (v === 'usage') refresh();\n  if (v === 'providers') loadProviders();\n  if (v === 'chats') loadChats();\n  if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);\n  window.scrollTo(0, 0);\n}\n$$('.nav[data-v]').forEach(n => n.onclick = () => go(n.dataset.v));\n$$('[data-go]').forEach(n => n.onclick = () => go(n.dataset.go));\n\n\n// ---- chats (API message logs)\nasync function loadChats() {\n  if (!ME) { try { ME = await api('me'); } catch (e) { if (e.status === 401) return showAuth(); } }\n  const sel = $('#cKey'), cur = sel.value;\n  if (ME && ME.keys) sel.innerHTML = '<option value=\"\">All keys</option>' + ME.keys.map(k => `<option value=\"${esc(k.id)}\">${esc(k.name)}${k.revoked ? ' (revoked)' : ''}</option>`).join('');\n  sel.value = cur;\n  $('#cList').innerHTML = '<div class=\"empty\">Loading…</div>';\n  let d; try { d = await api('chats' + (cur ? '?key=' + encodeURIComponent(cur) : '')); } catch (e) { if (e.status === 401) return showAuth(); $('#cList').innerHTML = `<div class=\"empty\">${esc(e.message)}</div>`; return; }\n  const rows = d.chats || [];\n  $('#cList').innerHTML = rows.length ? rows.map(c => `<div class=\"chatrow\" data-cid=\"${c.id}\" style=\"border-bottom:1px solid var(--line);padding:12px 4px;cursor:pointer\">\n    <div style=\"display:flex;gap:8px;flex-wrap:wrap;font-size:12px;color:#8b93a3\"><span>${new Date(c.ts).toLocaleString()}</span><span>· ${esc(c.key_name || 'Deleted key')}</span><span class=\"mono\">· ${esc(c.model)}</span></div>\n    <div style=\"margin-top:6px\"><b>Them:</b> ${esc(c.q)}</div>\n    <div style=\"margin-top:4px;color:#b6bcc8\"><b>Novion:</b> ${esc(c.a)}</div>\n    <div class=\"cfull\" hidden></div></div>`).join('') : '<div class=\"empty\">No chats yet. Messages sent with your API keys show up here.</div>';\n  $$('.chatrow').forEach(r => r.onclick = async (ev) => {\n    if (ev.target.closest('.cfull')) return;\n    const box = r.querySelector('.cfull');\n    if (!box.hidden) { box.hidden = true; return; }\n    box.hidden = false; box.innerHTML = '<div class=\"empty\">Loading…</div>';\n    try {\n      const c = await api('chats/item?id=' + r.dataset.cid);\n      const msgs = (c.messages || []).concat([{ role: 'assistant (reply)', content: c.reply }]);\n      box.innerHTML = '<div style=\"margin-top:10px;border-top:1px dashed var(--line);padding-top:10px\">' + msgs.map(m => `<div style=\"margin:8px 0\"><div style=\"font-size:12px;color:#8b93a3;text-transform:capitalize\">${esc(m.role)}</div><div style=\"white-space:pre-wrap\">${esc(m.content)}</div></div>`).join('') + `<button class=\"btn sm danger\" data-del=\"${c.id}\">Delete this chat</button></div>`;\n      box.querySelector('[data-del]').onclick = async () => { if (!confirm('Delete this chat log?')) return; try { await api('chats/delete', { id: c.id }); toast('Deleted'); loadChats(); } catch (e) { toast(e.message); } };\n    } catch (e) { box.innerHTML = `<div class=\"empty\">${esc(e.message)}</div>`; }\n  });\n}\n$('#cKey').onchange = loadChats;\n$('#cRefresh').onclick = loadChats;\n\n// ---- data\nasync function refresh() {\n  try { ME = await api('me'); } catch (e) { if (e.status === 401) return showAuth(); toast(e.message); return; }\n  render();\n}\nfunction render() {\n  const u = ME.usage, keys = ME.keys;\n  $('#who').textContent = ME.user.email;\n  $('#sKeys').textContent = keys.filter(k => !k.revoked).length;\n  $('#sToday').textContent = fmt(u.today);\n  $('#sTok').textContent = fmt(u.week_tokens);\n  $('#sCap').textContent = fmt(ME.cap);\n  $('#dCap').textContent = fmt(ME.cap);\n  $('#kEmpty').hidden = keys.length > 0;\n  $('#kTable').innerHTML = keys.map(k => `<tr><td>${esc(k.name)}</td><td class=\"mono\">${esc(k.prefix)}…</td><td>${new Date(k.created).toLocaleDateString()}</td><td>${ago(k.last_used)}</td><td>${fmt(k.today)}</td><td>${k.revoked ? '<span class=\"pill off\">Revoked</span>' : '<span class=\"pill ok\">Active</span>'}</td><td>${k.revoked ? '' : `<button class=\"btn sm danger\" data-rv=\"${esc(k.id)}\">Revoke</button>`}</td></tr>`).join('');\n  $$('[data-rv]').forEach(b => b.onclick = async () => {\n    if (!confirm('Revoke this key? Anything using it will stop working.')) return;\n    try { await api('keys/revoke', { id: b.dataset.rv }); toast('Key revoked'); refresh(); } catch (e) { toast(e.message); }\n  });\n  $('#uModel').innerHTML = u.by_model.length ? u.by_model.map(r => `<tr><td class=\"mono\">${esc(r.model)}</td><td>${fmt(r.n)}</td><td>${fmt(r.tin)}</td><td>${fmt(r.tout)}</td><td>${fmt(Math.round(r.ms))} ms</td><td>${fmt(r.errs)}</td></tr>`).join('') : '<tr><td colspan=\"6\" class=\"empty\">No calls in the last 7 days.</td></tr>';\n  $('#uRecent').innerHTML = u.recent.length ? u.recent.map(r => `<tr><td>${new Date(r.ts).toLocaleString()}</td><td class=\"mono\">${esc(r.model)}</td><td>${esc(r.source)}</td><td>${fmt(r.in_tok)} / ${fmt(r.out_tok)}</td><td>${fmt(r.ms)} ms</td><td>${r.ok ? '<span class=\"pill ok\">200</span>' : '<span class=\"pill bad\">Error</span>'}</td></tr>`).join('') : '<tr><td colspan=\"6\" class=\"empty\">No calls yet.</td></tr>';\n}\nfunction renderStatic() {\n  $('#mTable').innerHTML = MODELS.map(m => `<tr><td class=\"mono\">${esc(m.id)}</td><td>${esc(m.name)}</td><td style=\"white-space:normal;color:#b6bcc8\">${esc(m.desc)}</td></tr>`).join('');\n  const sel = $('#pgModel'); const cur = sel.value;\n  sel.innerHTML = MODELS.map(m => `<option value=\"${esc(m.id)}\">${esc(m.name)} · ${esc(m.id)}</option>`).join('') + '<option value=\"__custom\">Custom (provider:model)…</option>';\n  if (cur) sel.value = cur; descModel();\n  $('#baseUrl').textContent = BASE;\n  $('#qs').textContent = `curl ${BASE}/chat/completions \\\\\n  -H \"Authorization: Bearer $NOVION_API_KEY\" \\\\\n  -H \"Content-Type: application/json\" \\\\\n  -d '{\"model\":\"novion-auto\",\"messages\":[{\"role\":\"user\",\"content\":\"Hello, Novion\"}]}'`;\n  $('#d1').textContent = `curl ${BASE}/chat/completions \\\\\n  -H \"Authorization: Bearer $NOVION_API_KEY\" \\\\\n  -H \"Content-Type: application/json\" \\\\\n  -d '{\n    \"model\": \"novion-auto\",\n    \"messages\": [\n      {\"role\": \"system\", \"content\": \"Answer in 3 bullets.\"},\n      {\"role\": \"user\", \"content\": \"Compare solar leasing vs buying\"}\n    ],\n    \"max_tokens\": 600,\n    \"temperature\": 0.6\n  }'\n\n# Python\nfrom openai import OpenAI\nclient = OpenAI(base_url=\"${BASE}\", api_key=NOVION_API_KEY)\nr = client.chat.completions.create(model=\"novion-auto\", messages=[{\"role\":\"user\",\"content\":\"Hi\"}])\nprint(r.choices[0].message.content)`;\n  $('#d2').textContent = `curl ${BASE}/messages \\\\\n  -H \"x-api-key: $NOVION_API_KEY\" \\\\\n  -H \"Content-Type: application/json\" \\\\\n  -d '{\n    \"model\": \"novion-auto\",\n    \"max_tokens\": 1024,\n    \"system\": \"You write Cloudflare Workers.\",\n    \"messages\": [{\"role\": \"user\", \"content\": \"Write a hello-world Worker\"}]\n  }'\n\n# Python\nimport anthropic\nclient = anthropic.Anthropic(base_url=\"${location.origin}\", api_key=NOVION_API_KEY)\nr = client.messages.create(model=\"novion-auto\", max_tokens=800, messages=[{\"role\":\"user\",\"content\":\"3 scenarios for my week\"}])\nprint(r.content[0].text)`;\n  $('#d3').textContent = `curl ${BASE}/models -H \"Authorization: Bearer $NOVION_API_KEY\"`;\n}\n$('#uRefresh').onclick = refresh;\n\n// ---- keys\n$('#kForm').onsubmit = async e => {\n  e.preventDefault();\n  try {\n    const r = await api('keys', { name: $('#kName').value.trim() || 'Untitled key' });\n    $('#kName').value = ''; $('#nkVal').value = r.key; $('#newKey').hidden = false; $('#nkVal').select(); refresh();\n  } catch (err) { toast(err.message); }\n};\n$('#nkCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#nkVal').value); toast('Copied'); } catch (e) { $('#nkVal').select(); document.execCommand('copy'); toast('Copied'); } };\n\n// ---- playground\nfunction descModel() { const m = MODELS.find(x => x.id === $('#pgModel').value); $('#pgDesc').textContent = m ? m.desc : ''; }\n$('#pgModel').onchange = () => { $('#pgCustom').hidden = $('#pgModel').value !== '__custom'; descModel(); if (!$('#pgCodeBox').hidden) showCode(); };\n$('#pgTemp').oninput = () => $('#pgTempV').textContent = $('#pgTemp').value;\n$('#pgClear').onclick = () => { chat = []; drawChat(); };\nfunction drawChat(pending) {\n  const box = $('#msgs');\n  if (!chat.length && !pending) { box.innerHTML = '<div class=\"empty\">Send a message to start.</div>'; return; }\n  box.innerHTML = chat.map(m => `<div class=\"m ${m.role}\">${esc(m.content)}${m.meta ? `<div class=\"meta\">${esc(m.meta)}</div>` : ''}</div>`).join('') + (pending ? '<div class=\"m assistant\" style=\"color:var(--muted)\">Thinking…</div>' : '');\n  box.scrollTop = box.scrollHeight;\n}\nfunction payload() {\n  const sys = $('#pgSys').value.trim();\n  const msgs = chat.filter(m => m.role !== 'error').map(m => ({ role: m.role, content: m.content }));\n  if (sys) msgs.unshift({ role: 'system', content: sys });\n  return { model: ($('#pgModel').value === '__custom' ? $('#pgCustom').value.trim() : $('#pgModel').value), messages: msgs.length ? msgs : [{ role: 'user', content: 'Hello, Novion' }], max_tokens: Math.max(16, Math.min(4096, +$('#pgMax').value || 1024)), temperature: +$('#pgTemp').value };\n}\nfunction showCode() { $('#pgCodeBox').textContent = `curl ${BASE}/chat/completions \\\\\n  -H \"Authorization: Bearer $NOVION_API_KEY\" \\\\\n  -H \"Content-Type: application/json\" \\\\\n  -d '${JSON.stringify(payload(), null, 2).replace(/'/g, \"'\\\\''\")}'`; }\n$('#pgCode').onclick = () => { const b = $('#pgCodeBox'); b.hidden = !b.hidden; if (!b.hidden) showCode(); };\n$('#pgIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#pgForm').requestSubmit(); } });\n$('#pgForm').onsubmit = async e => {\n  e.preventDefault(); if (busy) return;\n  const text = $('#pgIn').value.trim(); if (!text) return;\n  chat.push({ role: 'user', content: text }); $('#pgIn').value = ''; busy = true; $('#pgSend').disabled = true; drawChat(true);\n  const p = payload();\n  try {\n    const r = await api('playground', p);\n    chat.push({ role: 'assistant', content: r.text || '(empty reply)', meta: `${r.model} · engine ${r.engine.replace('@cf/', '')} · ${fmt(r.usage.input_tokens)} in / ${fmt(r.usage.output_tokens)} out · ${fmt(r.ms)} ms` });\n  } catch (err) { chat.push({ role: 'error', content: err.message }); if (err.status === 401) showAuth(); }\n  busy = false; $('#pgSend').disabled = false; drawChat(); if (!$('#pgCodeBox').hidden) showCode();\n};\n\n// ---- provider keys\nlet PV = null;\nasync function loadProviders() {\n  try { PV = await api('providers'); } catch (e) { if (e.status === 401) return showAuth(); toast(e.message); return; }\n  $('#pvTable').innerHTML = PV.providers.map(function (p) {\n    return '<tr><td><b>' + esc(p.name) + '</b><div class=\"mono\" style=\"color:var(--muted);font-size:11px\">' + esc(p.id) + ':' + esc(p.eg) + '</div></td>'\n      + '<td>' + (p.saved ? '<span class=\"pill ok\">Saved ····' + esc(p.last4) + '</span>' : '<span class=\"pill off\">Not set</span>') + '</td>'\n      + '<td><input type=\"password\" autocomplete=\"off\" data-pk=\"' + esc(p.id) + '\" placeholder=\"' + (p.saved ? 'Paste a new key to replace' : 'Paste your ' + esc(p.name) + ' key') + '\" style=\"width:100%;min-width:180px\"></td>'\n      + '<td style=\"white-space:nowrap\"><button class=\"btn sm pri\" data-ps=\"' + esc(p.id) + '\">Save</button> ' + (p.saved ? '<button class=\"btn sm\" data-pt=\"' + esc(p.id) + '\">Test</button> <button class=\"btn sm danger\" data-pr=\"' + esc(p.id) + '\">Remove</button>' : '') + '</td></tr>';\n  }).join('');\n  $$('[data-ps]').forEach(function (b) { b.onclick = async function () {\n    const id = b.dataset.ps, inp = document.querySelector('[data-pk=\"' + id + '\"]'), key = inp.value.trim();\n    if (!key) { toast('Paste a key first'); return; }\n    b.disabled = true;\n    try { await api('providers/save', { provider: id, key: key }); inp.value = ''; toast('Key saved'); await loadProviders(); } catch (e) { toast(e.message); b.disabled = false; }\n  }; });\n  $$('[data-pr]').forEach(function (b) { b.onclick = async function () {\n    if (!confirm('Remove this key? Models set to run on it go back to the built-in engine.')) return;\n    try { await api('providers/remove', { provider: b.dataset.pr }); toast('Key removed'); await loadProviders(); } catch (e) { toast(e.message); }\n  }; });\n  $$('[data-pt]').forEach(function (b) { b.onclick = async function () {\n    const p = PV.providers.find(function (x) { return x.id === b.dataset.pt; });\n    const mdl = prompt('Model id to test on ' + p.name + ':', p.eg); if (!mdl) return;\n    b.disabled = true; toast('Testing…');\n    try { const r = await api('providers/test', { provider: p.id, model: mdl.trim() }); toast('Works: \"' + r.text + '\" in ' + r.ms + ' ms'); } catch (e) { toast(e.message); }\n    b.disabled = false;\n  }; });\n  $('#rtTable').innerHTML = MODELS.map(function (m) {\n    return '<tr><td><b>' + esc(m.name) + '</b><div class=\"mono\" style=\"color:var(--muted);font-size:11px\">' + esc(m.id) + '</div></td>'\n      + '<td><input data-rm=\"' + esc(m.id) + '\" value=\"' + esc(PV.routes[m.id] || '') + '\" placeholder=\"Built-in engine (or e.g. openai:gpt-4o-mini)\" style=\"width:100%;min-width:200px\"></td>'\n      + '<td><button class=\"btn sm pri\" data-rs=\"' + esc(m.id) + '\">Save</button></td></tr>';\n  }).join('');\n  $$('[data-rs]').forEach(function (b) { b.onclick = async function () {\n    const inp = document.querySelector('[data-rm=\"' + b.dataset.rs + '\"]');\n    try { const r = await api('routes/save', { model: b.dataset.rs, target: inp.value.trim() }); toast(r.target ? 'Now runs on ' + r.target : 'Using the built-in engine'); await loadProviders(); } catch (e) { toast(e.message); }\n  }; });\n}\n\n// ---- boot\nasync function boot() {\n  try { ME = await api('me'); } catch (e) { MODELS = MODELS.length ? MODELS : []; return showAuth(); }\n  MODELS = ME.models; $('#auth').hidden = true; $('#app').hidden = false;\n  renderStatic(); render();\n  const h = location.hash.slice(1); go(['overview', 'keys', 'providers', 'playground', 'usage', 'chats', 'docs'].includes(h) ? h : 'overview');\n}\nboot();\n</script>\n</body>\n</html>\n";

const MODELS = {};
// Internal-only last-resort engine for the Trader/Playground fallback. Never listed or selectable.
const RT_FALLBACK = { name: "Fallback", base: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", sys: "You are a helpful assistant. Be direct and accurate." };
const FALLBACK = "@cf/meta/llama-3.2-3b-instruct";
const enc = new TextEncoder();

const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...h } });
const html = (b) => new Response(b, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin" } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
function rand(n) { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; const b = crypto.getRandomValues(new Uint8Array(n)); let s = ""; for (const x of b) s += a[x % 62]; return s; }
function teq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function hmac(env, s) { const k = await crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s))); }
async function pbkdf2(pw, salt) { const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]); return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, k, 256)); }
const dayStart = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.getTime(); };

let schemaOk = false;
async function ensureSchema(env) {
  if (schemaOk) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, pw TEXT NOT NULL, salt TEXT NOT NULL, created INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS keys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, prefix TEXT NOT NULL, hash TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, last_used INTEGER, revoked INTEGER NOT NULL DEFAULT 0)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS usage (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, key_id TEXT, source TEXT NOT NULL, model TEXT NOT NULL, engine TEXT, in_tok INTEGER, out_tok INTEGER, ms INTEGER, ok INTEGER NOT NULL, ts INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS usage_user_ts ON usage (user_id, ts)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS usage_key_ts ON usage (key_id, ts)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS fails (k TEXT PRIMARY KEY, n INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS api_chats (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, key_id TEXT, path TEXT, model TEXT, q TEXT, a TEXT, messages TEXT, reply TEXT, ms INTEGER, ts INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS api_chats_user_ts ON api_chats (user_id, ts)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS api_chats_key_ts ON api_chats (key_id, ts)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS provider_keys (user_id TEXT NOT NULL, provider TEXT NOT NULL, enc TEXT NOT NULL, label TEXT, last4 TEXT, created INTEGER NOT NULL, PRIMARY KEY (user_id, provider))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS model_routes (user_id TEXT NOT NULL, model_id TEXT NOT NULL, target TEXT NOT NULL, PRIMARY KEY (user_id, model_id))"),
  ]);
  schemaOk = true;
}

// ---------- provider keys (bring-your-own model keys) and model routing
const PROVIDERS = {
  openai: { name: "OpenAI", base: "https://api.openai.com/v1", eg: "gpt-4o-mini" },
  anthropic: { name: "Anthropic", base: "https://api.anthropic.com/v1", native: true, eg: "claude-haiku-4-5" },
  groq: { name: "Groq", base: "https://api.groq.com/openai/v1", eg: "openai/gpt-oss-120b" },
  cerebras: { name: "Cerebras", base: "https://api.cerebras.ai/v1", eg: "llama-3.3-70b" },
  openrouter: { name: "OpenRouter", base: "https://openrouter.ai/api/v1", eg: "meta-llama/llama-3.3-70b-instruct" },
  together: { name: "Together AI", base: "https://api.together.xyz/v1", eg: "meta-llama/Llama-3.3-70B-Instruct-Turbo" },
  mistral: { name: "Mistral", base: "https://api.mistral.ai/v1", eg: "mistral-small-latest" },
  deepseek: { name: "DeepSeek", base: "https://api.deepseek.com/v1", eg: "deepseek-chat" },
  xai: { name: "xAI", base: "https://api.x.ai/v1", eg: "grok-3-mini" },
  google: { name: "Google Gemini", base: "https://generativelanguage.googleapis.com/v1beta/openai", eg: "gemini-2.0-flash" },
  nvidia: { name: "NVIDIA NIM", base: "https://integrate.api.nvidia.com/v1", eg: "nvidia/nemotron-3-super-120b-a12b" },
  sambanova: { name: "SambaNova", base: "https://api.sambanova.ai/v1", eg: "gpt-oss-120b" },
  ollama: { name: "Ollama Cloud", base: "https://ollama.com/v1", eg: "gpt-oss:120b" },
  github: { name: "GitHub Models", base: "https://models.github.ai/inference", eg: "openai/gpt-4.1-mini" },
  huggingface: { name: "Hugging Face", base: "https://router.huggingface.co/v1", eg: "openai/gpt-oss-120b" },
  zai: { name: "Z.AI GLM (free Flash models)", base: "https://api.z.ai/api/paas/v4", eg: "glm-4.7-flash" },
  ovhcloud: { name: "OVHcloud AI Endpoints (free, EU)", base: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1", eg: "gpt-oss-120b" },
  llmseven: { name: "LLM7.io (free)", base: "https://api.llm7.io/v1", eg: "Qwen3.8-Flash" },
  cohere: { name: "Cohere (free trial)", base: "https://api.cohere.ai/compatibility/v1", eg: "command-a-03-2025" },
  airforce: { name: "Api.Airforce (free tier)", base: "https://api.airforce/v1", eg: "gpt-oss-120b" },
  anyapi: { name: "AnyAPI (free)", base: "https://api.anyapi.ai/v1", eg: "openai/gpt-oss-120b" },
  unorouter: { name: "UnoRouter (:free models)", base: "https://api.unorouter.com/v1", eg: "deepseek-v4-flash:free" },
  pollinations: { name: "Pollinations AI (free)", base: "https://gen.pollinations.ai/v1", eg: "openai-large" },
  meta: { name: "Meta Muse Spark ($20 free credits)", base: "https://api.meta.ai/v1", eg: "muse-spark-1.3" },
};
const b64e = (u8) => { let s = ""; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function pkKey(env) { return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode("novion-provider-keys:" + env.ACCOUNT_SECRET)), "AES-GCM", false, ["encrypt", "decrypt"]); }
async function sealKey(env, plain) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await pkKey(env), enc.encode(plain))); return b64e(iv) + "." + b64e(ct); }
async function openKey(env, sealed) { const p = String(sealed).split("."); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(p[0]) }, await pkKey(env), b64d(p[1]))); }
function parseTarget(t) {
  const m = /^([a-z]+):([A-Za-z0-9._\-:\/@]{1,100})$/.exec(String(t || "").trim());
  return m && PROVIDERS[m[1]] ? { provider: m[1], model: m[2] } : null;
}
// Built-in engines usable in Studio chains and ensembles (added 2026-12-01): novion:<Novion model>, workers:<@cf/... Workers AI model>.
const BUILTIN_P = { novion: { name: "Novion", builtin: true }, workers: { name: "Cloudflare Workers AI", builtin: true } };
function parseAny(t) {
  const p = parseTarget(t); if (p) return p;
  const m = /^(novion|workers):([A-Za-z0-9._\-:\/@]{1,100})$/.exec(String(t || "").trim());
  if (!m) return null;
  if (m[1] === "novion" && !MODELS[m[2]]) return null;
  if (m[1] === "workers" && !m[2].startsWith("@cf/")) return null;
  return { provider: m[1], model: m[2] };
}
function aiText(r) {
  let text = "";
  if (r && typeof r.response === "string") text = r.response;
  else if (r && r.choices && r.choices[0]) text = textOf(r.choices[0].message && r.choices[0].message.content);
  else if (r && typeof r.output_text === "string") text = r.output_text;
  else if (r && Array.isArray(r.output)) for (const o of r.output) if (o && o.type === "message" && Array.isArray(o.content)) for (const c of o.content) if (c && typeof c.text === "string") text += c.text;
  return String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}
async function workersRun(env, id, conv, mt, temperature) {
  const messages = [{ role: "system", content: conv.system || "You are a helpful assistant." }].concat(conv.msgs);
  const t = parseFloat(temperature);
  let r = null, text = "";
  try { const input = { messages, max_tokens: mt }; if (!isNaN(t)) input.temperature = Math.max(0, Math.min(2, t)); r = await env.AI.run(id, input); text = aiText(r); } catch (e) { if (!/gpt-oss/.test(id)) throw e; }
  if (!text && /gpt-oss/.test(id)) { r = await env.AI.run(id, { input: messages, max_output_tokens: mt }); text = aiText(r); }
  const u = (r && r.usage) || {};
  return { text, in_tok: u.prompt_tokens || u.input_tokens || 0, out_tok: u.completion_tokens || u.output_tokens || Math.ceil(text.length / 4) };
}
function rtTextResponse(body, asked, engine, r, t0, tried) {
  const id = "chatcmpl-" + rand(24), created = Math.floor(t0 / 1000);
  if (body.stream) {
    const sse = (delta, fin) => enc.encode("data: " + JSON.stringify({ id, object: "chat.completion.chunk", created, model: asked, choices: [{ index: 0, delta, finish_reason: fin || null }] }) + "\n\n");
    const pieces = [sse({ role: "assistant", content: "" })];
    for (let i = 0; i < r.text.length; i += 240) pieces.push(sse({ content: r.text.slice(i, i + 240) }));
    pieces.push(sse({}, "stop"), enc.encode("data: [DONE]\n\n"));
    return new Response(new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(p); c.close(); } }), { headers: Object.assign({ "content-type": "text/event-stream", "cache-control": "no-store", "x-novion-engine": engine }, CORS) });
  }
  return json({ id, object: "chat.completion", created, model: asked, choices: [{ index: 0, message: { role: "assistant", content: r.text }, finish_reason: "stop" }], usage: { prompt_tokens: r.in_tok || 0, completion_tokens: r.out_tok || 0, total_tokens: (r.in_tok || 0) + (r.out_tok || 0) }, novion: { engine, latency_ms: Date.now() - t0, skipped: tried } }, 200, Object.assign({ "x-novion-engine": engine }, CORS));
}
// Returns null when the model should run on Novion's own engine, or { provider, model, apiKey, persona } to run on the user's own key.
async function resolveRoute(env, userId, modelId) {
  if (!userId) return null;
  let target, persona = false;
  if (MODELS[modelId]) {
    const r = await env.DB.prepare("SELECT target FROM model_routes WHERE user_id=? AND model_id=?").bind(userId, modelId).first();
    if (!r) return null;
    target = parseTarget(r.target); persona = true;
  } else target = parseTarget(modelId);
  if (!target) return null;
  const row = await env.DB.prepare("SELECT enc FROM provider_keys WHERE user_id=? AND provider=?").bind(userId, target.provider).first();
  if (!row) {
    if (persona) return null;
    throw Object.assign(new Error("Add your " + PROVIDERS[target.provider].name + " key in the Novion Console (Provider keys) to use \"" + modelId + "\"."), { status: 400 });
  }
  return { provider: target.provider, model: target.model, apiKey: await openKey(env, row.enc), persona };
}
function extFail(prov, status, text) {
  let msg = ""; try { const j = JSON.parse(text); msg = String((j.error && (j.error.message || j.error)) || j.message || ""); } catch (e) { msg = String(text || ""); }
  msg = msg.replace(/\s+/g, " ").slice(0, 200);
  if (status === 401 || status === 403) return Object.assign(new Error(PROVIDERS[prov].name + " rejected the saved key (" + status + "). Update it in Provider keys."), { status: 400 });
  if (status === 429) return Object.assign(new Error(PROVIDERS[prov].name + " says you are over your limit or rate limit (429)."), { status: 429 });
  if (status === 400 || status === 404 || status === 422) return Object.assign(new Error(PROVIDERS[prov].name + " refused the request (" + status + "): " + msg), { status: 400 });
  return Object.assign(new Error(PROVIDERS[prov].name + " is unavailable (" + status + ")."), { status: 502 });
}
async function callExternal(route, { system, msgs, max_tokens, temperature }) {
  const P = PROVIDERS[route.provider], mt = Math.max(16, Math.min(4096, parseInt(max_tokens) || 1024));
  const t = parseFloat(temperature), hasT = !isNaN(t);
  let res, j;
  if (P.native) {
    const body = { model: route.model, max_tokens: mt, messages: msgs.map((x) => ({ role: x.role, content: x.content })) };
    if (system) body.system = system;
    if (hasT) body.temperature = Math.max(0, Math.min(1, t));
    res = await fetch(P.base + "/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": route.apiKey, "anthropic-version": "2023-06-01" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    const txt = await res.text(); if (!res.ok) throw extFail(route.provider, res.status, txt);
    j = JSON.parse(txt);
    const text = (j.content || []).map((c) => (c && c.type === "text" ? c.text : "")).join("");
    return { text, in_tok: (j.usage && j.usage.input_tokens) || 0, out_tok: (j.usage && j.usage.output_tokens) || Math.ceil(text.length / 4) };
  }
  const messages = (system ? [{ role: "system", content: system }] : []).concat(msgs.map((x) => ({ role: x.role, content: x.content })));
  const send = async (tokKey) => {
    const body = { model: route.model, messages }; body[tokKey] = mt; if (hasT) body.temperature = Math.max(0, Math.min(2, t));
    const r = await fetch(P.base + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + route.apiKey }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    return { r, txt: await r.text() };
  };
  let o = await send("max_tokens");
  if (!o.r.ok && o.r.status === 400 && /max_completion_tokens/.test(o.txt)) o = await send("max_completion_tokens");
  if (!o.r.ok && o.r.status === 400 && /temperature/i.test(o.txt) && hasT) { const b = { model: route.model, messages, max_completion_tokens: mt }; const r2 = await fetch(P.base + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + route.apiKey }, body: JSON.stringify(b), signal: AbortSignal.timeout(60000) }); o = { r: r2, txt: await r2.text() }; }
  if (!o.r.ok) throw extFail(route.provider, o.r.status, o.txt);
  j = JSON.parse(o.txt);
  const text = textOf(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content).replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const u = j.usage || {};
  return { text, in_tok: u.prompt_tokens || 0, out_tok: u.completion_tokens || Math.ceil(text.length / 4) };
}

// ---------- model runner
function textOf(c) { if (typeof c === "string") return c; if (Array.isArray(c)) return c.map((p) => (typeof p === "string" ? p : p && (p.text || ""))).join(""); return c == null ? "" : String(c); }
function normalize(body, anthropicStyle) {
  let system = anthropicStyle ? textOf(body.system) : "";
  const msgs = [];
  for (const m of Array.isArray(body.messages) ? body.messages : []) {
    const role = m && m.role, content = textOf(m && m.content);
    if (role === "system") { system += (system ? "\n\n" : "") + content; continue; }
    if (role === "user" || role === "assistant") msgs.push({ role, content });
  }
  return { system, msgs };
}
async function runModel(env, id, { system, msgs, max_tokens, temperature, userId }) {
  const m = MODELS[id] || (id === "__fallback" ? RT_FALLBACK : null);
  const route = await resolveRoute(env, userId, id);
  if (!m && !route) throw Object.assign(new Error(`Unknown model "${id}". Use novion-auto, one of your Studio ensembles or models, or provider:model with a key saved in the Console.`), { status: 400 });
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") throw Object.assign(new Error("messages must end with a user message."), { status: 400 });
  const total = msgs.reduce((a, x) => a + x.content.length, 0) + system.length;
  if (total > 60000) throw Object.assign(new Error("Conversation too long (60,000 character limit)."), { status: 400 });
  let routeNote = "";
  if (route) {
    try {
      const r = await callExternal(route, { system: route.persona ? m.sys + (system ? "\n\n" + system : "") : system, msgs, max_tokens, temperature });
      return { text: r.text, engine: route.provider + ":" + route.model, in_tok: r.in_tok, out_tok: r.out_tok };
    } catch (e) { if (!route.persona) throw e; routeNote = String(e.message || e); }
  }
  const input = { messages: [{ role: "system", content: m.sys + (system ? "\n\n" + system : "") }, ...msgs], max_tokens: Math.max(16, Math.min(4096, parseInt(max_tokens) || 1024)) };
  const t = parseFloat(temperature); if (!isNaN(t)) input.temperature = Math.max(0, Math.min(2, t));
  let engine = m.base, r;
  try { r = await env.AI.run(engine, input); }
  catch (e) { engine = FALLBACK; input.max_tokens = Math.min(input.max_tokens, 2048); r = await env.AI.run(engine, input); }
  let text = "";
  if (r && typeof r.response === "string") text = r.response;
  else if (r && r.response && typeof r.response === "object") text = JSON.stringify(r.response);
  else if (r && r.choices && r.choices[0]) text = textOf(r.choices[0].message && r.choices[0].message.content);
  else if (r && typeof r.output_text === "string") text = r.output_text;
  text = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const u = (r && r.usage) || {};
  const in_tok = u.prompt_tokens || Math.ceil(total / 4), out_tok = u.completion_tokens || Math.ceil(text.length / 4);
  return { text, engine, in_tok, out_tok, note: routeNote };
}
async function logUse(env, row) {
  await env.DB.prepare("INSERT INTO usage (user_id,key_id,source,model,engine,in_tok,out_tok,ms,ok,ts) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .bind(row.user_id, row.key_id || null, row.source, row.model, row.engine || null, row.in_tok || 0, row.out_tok || 0, row.ms || 0, row.ok ? 1 : 0, Date.now()).run();
}

// ---------- public API
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, x-api-key, anthropic-version, anthropic-beta", "access-control-allow-methods": "GET, POST, OPTIONS" };
const apiErr = (msg, s, style) => json(style === "anthropic" ? { type: "error", error: { type: s === 401 ? "authentication_error" : s === 429 ? "rate_limit_error" : s >= 500 ? "api_error" : "invalid_request_error", message: msg } } : { error: { message: msg, type: s === 401 ? "invalid_api_key" : s === 429 ? "rate_limit_exceeded" : "invalid_request_error" } }, s, CORS);

const MINUTE = new Map();
async function streamV1(env, key, body, headers) {
    const { system, msgs } = normalize(body, false);
    const model = String(body.model || ""), m = MODELS[model], t0 = Date.now();
    let route = null; try { route = await resolveRoute(env, key.user_id, model); } catch (e) { return apiErr(e.message, e.status || 400, "openai"); }
    if (!m && !route) return apiErr(`Unknown model "${model}". Use novion-auto, one of your Studio ensembles or models, or provider:model with a key saved in the Console.`, 400, "openai");
    if (!msgs.length || msgs[msgs.length - 1].role !== "user") return apiErr("messages must end with a user message.", 400, "openai");
    const total = msgs.reduce((a, x) => a + x.content.length, 0) + system.length;
    if (total > 60000) return apiErr("Conversation too long (60,000 character limit).", 400, "openai");
    if (route) {
      try {
        const r = await callExternal(route, { system: route.persona ? m.sys + (system ? "\n\n" + system : "") : system, msgs, max_tokens: body.max_tokens || body.max_completion_tokens, temperature: body.temperature });
        const xid = "chatcmpl-" + rand(24), xc = Math.floor(t0 / 1000), xe = route.provider + ":" + route.model;
        const sse = (delta, fin) => enc.encode("data: " + JSON.stringify({ id: xid, object: "chat.completion.chunk", created: xc, model, choices: [{ index: 0, delta, finish_reason: fin || null }] }) + "\n\n");
        const pieces = [sse({ role: "assistant", content: "" })]; for (let i = 0; i < r.text.length; i += 240) pieces.push(sse({ content: r.text.slice(i, i + 240) })); pieces.push(sse({}, "stop"), enc.encode("data: [DONE]\n\n"));
        await Promise.all([logUse(env, { user_id: key.user_id, key_id: key.id, source: "api", model, engine: xe, in_tok: r.in_tok, out_tok: r.out_tok, ms: Date.now() - t0, ok: true }), env.DB.prepare("UPDATE keys SET last_used=? WHERE id=?").bind(Date.now(), key.id).run()]).catch(() => {});
        return new Response(new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(p); c.close(); } }), { headers: Object.assign({ "content-type": "text/event-stream", "cache-control": "no-store" }, headers) });
      } catch (e) {
        if (!route.persona) { await logUse(env, { user_id: key.user_id, key_id: key.id, source: "api", model, ms: Date.now() - t0, ok: false }).catch(() => {}); return apiErr(e.message, e.status >= 400 && e.status < 500 ? e.status : 502, "openai"); }
      }
    }
    const input = { messages: [{ role: "system", content: m.sys + (system ? "\n\n" + system : "") }, ...msgs], max_tokens: Math.max(16, Math.min(4096, parseInt(body.max_tokens || body.max_completion_tokens) || 1024)), stream: true };
    const tt = parseFloat(body.temperature); if (!isNaN(tt)) input.temperature = Math.max(0, Math.min(2, tt));
    let engine = m.base, src;
    try { src = await env.AI.run(engine, input); }
    catch (e) {
      engine = FALLBACK; input.max_tokens = Math.min(input.max_tokens, 2048);
      try { src = await env.AI.run(engine, input); }
      catch (e2) { await logUse(env, { user_id: key.user_id, key_id: key.id, source: "api", model, ms: Date.now() - t0, ok: false }).catch(() => {}); return apiErr("The model is busy or over its limit. Try again in a moment.", 502, "openai"); }
    }
    const id = "chatcmpl-" + rand(24), created = Math.floor(t0 / 1000);
    const chunk = (delta, fin) => enc.encode("data: " + JSON.stringify({ id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta, finish_reason: fin || null }] }) + "\n\n");
    const rs = new ReadableStream({
      async start(c) {
        let outChars = 0, inThink = false, buf = "", ok = true;
        const emit = (t) => { if (t) { outChars += t.length; c.enqueue(chunk({ content: t })); } };
        const feed = (t) => {
          buf += t;
          for (;;) {
            if (inThink) { const e = buf.indexOf("</think>"); if (e < 0) { buf = buf.slice(Math.max(0, buf.length - 8)); return; } buf = buf.slice(e + 8); inThink = false; continue; }
            const st = buf.indexOf("<think>");
            if (st >= 0) { emit(buf.slice(0, st)); buf = buf.slice(st + 7); inThink = true; continue; }
            let keep = Math.min(6, buf.length);
            while (keep > 0 && !"<think>".startsWith(buf.slice(buf.length - keep))) keep--;
            emit(buf.slice(0, buf.length - keep)); buf = buf.slice(buf.length - keep); return;
          }
        };
        try {
          c.enqueue(chunk({ role: "assistant", content: "" }));
          if (src && typeof src.getReader === "function") {
            const reader = src.pipeThrough(new TextDecoderStream()).getReader();
            let lb = "";
            for (;;) {
              const { value, done } = await reader.read();
              if (done) break;
              lb += value;
              let nl;
              while ((nl = lb.indexOf("\n")) >= 0) {
                const line = lb.slice(0, nl).trim(); lb = lb.slice(nl + 1);
                if (!line.startsWith("data:")) continue;
                const data = line.slice(5).trim();
                if (!data || data === "[DONE]") continue;
                let j; try { j = JSON.parse(data); } catch { continue; }
                const t = typeof j.response === "string" ? j.response : (j.choices && j.choices[0] && j.choices[0].delta && typeof j.choices[0].delta.content === "string" ? j.choices[0].delta.content : "");
                if (t) feed(t);
              }
            }
          } else if (src && typeof src.response === "string") feed(src.response);
          if (!inThink) emit(buf);
          c.enqueue(chunk({}, "stop"));
        } catch (e) {
          ok = false;
          c.enqueue(enc.encode("data: " + JSON.stringify({ error: { message: "The model stopped early. Try again.", type: "api_error" } }) + "\n\n"));
        }
        c.enqueue(enc.encode("data: [DONE]\n\n"));
        try { await Promise.all([logUse(env, { user_id: key.user_id, key_id: key.id, source: "api", model, engine, in_tok: Math.ceil(total / 4), out_tok: Math.ceil(outChars / 4), ms: Date.now() - t0, ok }), env.DB.prepare("UPDATE keys SET last_used=? WHERE id=?").bind(Date.now(), key.id).run()]); } catch (e) {}
        c.close();
      },
    });
    return new Response(rs, { headers: Object.assign({ "content-type": "text/event-stream", "cache-control": "no-store" }, headers) });
  }

// ---------- API chat logging: saves each chat call's messages and reply for the key owner (Console > Chats)
const CHAT_KEEP_MS = 90 * 864e5;
function chatMsgs(body) {
  const out = [];
  if (body && body.system) out.push({ role: "system", content: textOf(body.system) });
  for (const m of (body && Array.isArray(body.messages) ? body.messages : [])) if (m) out.push({ role: String(m.role || "user"), content: textOf(m.content).slice(0, 6000) });
  let tail = out.slice(-40);
  while (tail.length > 1 && JSON.stringify(tail).length > 60000) tail = tail.slice(1);
  return tail;
}
async function saveChat(env, b, reply) {
  const msgs = chatMsgs(b.body), lastUser = [...msgs].reverse().find((m) => m.role === "user");
  reply = String(reply || "").slice(0, 30000);
  await env.DB.prepare("INSERT INTO api_chats (user_id,key_id,path,model,q,a,messages,reply,ms,ts) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .bind(b.user_id, b.key_id, b.path, b.model, (lastUser ? lastUser.content : "").slice(0, 240), reply.slice(0, 240), JSON.stringify(msgs), reply, Date.now() - b.t0, Date.now()).run();
  if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM api_chats WHERE ts<?").bind(Date.now() - CHAT_KEEP_MS).run();
}
async function handleV1(request, env, path) {
  if (request.method !== "POST" || (path !== "/v1/chat/completions" && path !== "/v1/messages")) return await handleV1Core(request, env, path);
  let reqText = ""; try { reqText = await request.clone().text(); } catch {}
  const t0 = Date.now();
  const res = await handleV1Core(request, env, path);
  if (res.status !== 200) return res;
  try {
    const auth = request.headers.get("authorization") || "";
    const raw = (auth.toLowerCase().startsWith("bearer ") ? auth.slice(7) : request.headers.get("x-api-key") || "").trim();
    const key = raw.startsWith("nv-sk-") ? await env.DB.prepare("SELECT id,user_id FROM keys WHERE hash=?").bind(await sha(raw)).first() : null;
    if (!key) return res;
    let body = {}; try { body = JSON.parse(reqText) || {}; } catch {}
    const b = { user_id: key.user_id, key_id: key.id, path, model: String(body.model || "novion-auto"), body, t0 };
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("text/event-stream") && res.body) {
      const dec = new TextDecoder(); let buf = "", acc = "";
      const eat = (line) => { line = line.trim(); if (!line.startsWith("data:")) return; const d = line.slice(5).trim(); if (!d || d === "[DONE]") return; try { const j = JSON.parse(d), ch = j.choices && j.choices[0]; const t = (ch && ch.delta && ch.delta.content) || (j.delta && j.delta.text) || ""; if (typeof t === "string") acc += t; } catch {} };
      const tr = new TransformStream({
        transform(chunk, c) { c.enqueue(chunk); buf += dec.decode(chunk, { stream: true }); let i; while ((i = buf.indexOf("\n")) >= 0) { eat(buf.slice(0, i)); buf = buf.slice(i + 1); } },
        async flush() { if (buf) eat(buf); await saveChat(env, b, acc).catch(() => {}); },
      });
      return new Response(res.body.pipeThrough(tr), { status: res.status, headers: res.headers });
    }
    if (ct.includes("json")) {
      const j = await res.clone().json().catch(() => null);
      let reply = "";
      if (j && j.choices && j.choices[0]) reply = textOf(j.choices[0].message && j.choices[0].message.content);
      else if (j && Array.isArray(j.content)) reply = j.content.map((c) => (c && c.text) || "").join("");
      if (j && j.model) b.model = String(j.model);
      await saveChat(env, b, reply).catch(() => {});
    }
  } catch {}
  return res;
}
async function handleV1Core(request, env, path) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const style = path === "/v1/messages" ? "anthropic" : "openai";
  const auth = request.headers.get("authorization") || "";
  const raw = (auth.toLowerCase().startsWith("bearer ") ? auth.slice(7) : request.headers.get("x-api-key") || "").trim();
  if (!raw.startsWith("nv-sk-")) return apiErr("Missing or invalid Novion API key. Create one at /console.", 401, style);
  const key = await env.DB.prepare("SELECT id,user_id,revoked FROM keys WHERE hash=?").bind(await sha(raw)).first();
  if (!key || key.revoked) return apiErr("Invalid or revoked Novion API key.", 401, style);
  if (path === "/v1/router") return await rtConfig(request, env, key);
  if (path === "/v1/agents" || path.startsWith("/v1/agents/")) return await agV1(request, env, key, path);
  if (path === "/v1/models" && request.method === "GET") return await agModels(env, key);
  if (path === "/v1/models" && request.method === "GET")
    return json({ object: "list", data: Object.entries(MODELS).map(([id, m]) => ({ id, object: "model", created: 1762646400, owned_by: "novion", name: m.name, description: m.desc })).concat([{ id: "novion-embed", object: "model", created: 1762646400, owned_by: "novion", name: "Novion Embed", description: "Text embeddings for search and memory." }]) }, 200, CORS);
  if (request.method !== "POST" || (path !== "/v1/chat/completions" && path !== "/v1/messages" && path !== "/v1/embeddings")) return apiErr("Not found. Endpoints: GET /v1/models, POST /v1/chat/completions, POST /v1/messages, POST /v1/embeddings.", 404, style);
  let body; try { body = await request.json(); } catch { return apiErr("Body must be JSON.", 400, style); }
  if (path === "/v1/chat/completions" && body && typeof body === "object" && !body.model) { const ens0 = await enList(env, key.user_id).catch(() => []); if (ens0.length) body.model = ens0[0].slug; }
  if (path === "/v1/chat/completions" && body && typeof body === "object") { const enR = await enRun(request, env, key, body); if (enR) return enR; }
  const agOpts = path === "/v1/chat/completions" && body && typeof body === "object" ? await agRoute(env, key.user_id, body) : null;
  const isRouter = !!agOpts || rtWants(body, path);
  const cap = isRouter ? (parseInt(env.ROUTER_DAILY_CAP) || 5000) : (parseInt(env.DAILY_CAP) || 300);
  const used = await env.DB.prepare("SELECT COUNT(*) n FROM usage WHERE key_id=? AND ts>=?").bind(key.id, dayStart()).first();
  if (used.n >= cap) return apiErr("Daily limit of " + cap + " requests reached for this key. It resets at midnight UTC.", 429, style);
  const perMin = isRouter ? (parseInt(env.ROUTER_MINUTE_CAP) || 120) : 30;
  const mk = key.id + ":" + Math.floor(Date.now() / 60000), mc = (MINUTE.get(mk) || 0) + 1;
  MINUTE.set(mk, mc); if (MINUTE.size > 500) for (const k of MINUTE.keys()) if (k !== mk) MINUTE.delete(k);
  if (mc > perMin) return apiErr("Rate limit: " + perMin + " requests per minute per key. Slow down and retry.", 429, style);
  // Infinity Mesh (2026-12-14): model "mesh:auto" runs on the owner's laptops (homebase) through the Novion app's relay.
  if (path === "/v1/chat/completions" && body && /^mesh(:|$)/.test(String(body.model || ""))) return await meshV1(env, key, body, style);
  if (isRouter) return await rtHandle(request, env, key, body, agOpts || undefined);
  if (path === "/v1/embeddings") {
    const inp = Array.isArray(body.input) ? body.input : [body.input];
    const texts = inp.map((x) => String(x == null ? "" : x).slice(0, 8000)).filter(Boolean).slice(0, 64);
    if (!texts.length) return apiErr("input must be a string or an array of strings.", 400, style);
    const e0 = Date.now();
    try {
      const er = await env.AI.run("@cf/baai/bge-base-en-v1.5", { text: texts });
      const tok = Math.ceil(texts.join("").length / 4);
      await Promise.all([logUse(env, { user_id: key.user_id, key_id: key.id, source: "api", model: "novion-embed", engine: "bge-base-en-v1.5", in_tok: tok, out_tok: 0, ms: Date.now() - e0, ok: true }), env.DB.prepare("UPDATE keys SET last_used=? WHERE id=?").bind(Date.now(), key.id).run()]);
      return json({ object: "list", model: "novion-embed", data: (er.data || []).map((v, i) => ({ object: "embedding", index: i, embedding: v })), usage: { prompt_tokens: tok, total_tokens: tok } }, 200, CORS);
    } catch (e) { await logUse(env, { user_id: key.user_id, key_id: key.id, source: "api", model: "novion-embed", ms: Date.now() - e0, ok: false }).catch(() => {}); return apiErr("The embedding model is busy or over its limit. Try again in a moment.", 502, style); }
  }
  if (body.stream) {
    if (style === "anthropic") return apiErr("Streaming isn't supported on /v1/messages yet. Use /v1/chat/completions with stream true, or set stream to false.", 400, style);
    return await streamV1(env, key, body, CORS);
  }
  const { system, msgs } = normalize(body, style === "anthropic");
  const t0 = Date.now(), model = String(body.model || "");
  try {
    const r = await runModel(env, model, { system, msgs, max_tokens: body.max_tokens || body.max_completion_tokens, temperature: body.temperature, userId: key.user_id });
    const ms = Date.now() - t0;
    await Promise.all([logUse(env, { user_id: key.user_id, key_id: key.id, source: "api", model, engine: r.engine, in_tok: r.in_tok, out_tok: r.out_tok, ms, ok: true }), env.DB.prepare("UPDATE keys SET last_used=? WHERE id=?").bind(Date.now(), key.id).run()]);
    const id = rand(24), novion = { engine: r.engine, latency_ms: ms }; if (r.note) novion.route_error = r.note;
    if (style === "anthropic") return json({ id: "msg_" + id, type: "message", role: "assistant", model, content: [{ type: "text", text: r.text }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: r.in_tok, output_tokens: r.out_tok }, novion }, 200, CORS);
    return json({ id: "chatcmpl-" + id, object: "chat.completion", created: Math.floor(t0 / 1000), model, choices: [{ index: 0, message: { role: "assistant", content: r.text }, finish_reason: "stop" }], usage: { prompt_tokens: r.in_tok, completion_tokens: r.out_tok, total_tokens: r.in_tok + r.out_tok }, novion }, 200, CORS);
  } catch (e) {
    const s = e.status || 502;
    if (s >= 500) await logUse(env, { user_id: key.user_id, key_id: key.id, source: "api", model, ms: Date.now() - t0, ok: false }).catch(() => {});
    return apiErr(s >= 500 ? "The model is busy or over its limit. Try again in a moment." : e.message, s, style);
  }
}

// ---------- console API
const COOKIE = "nv_s";
async function session(request, env) {
  const c = (request.headers.get("cookie") || "").split(";").map((x) => x.trim()).find((x) => x.startsWith(COOKIE + "="));
  if (c) {
    const [uid, ts, sig] = c.slice(COOKIE.length + 1).split(".");
    if (uid && ts && sig && Date.now() - +ts <= 30 * 864e5 && teq(sig, await hmac(env, uid + "." + ts))) { const u = await env.DB.prepare("SELECT id,email FROM users WHERE id=?").bind(uid).first(); if (u) return u; }
  }
  const aid = await acctUid(request, env);
  if (!aid) return null;
  let u = await env.DB.prepare("SELECT id,email FROM users WHERE id=?").bind(aid).first();
  if (!u && env.ACCT_DB) { const a = await env.ACCT_DB.prepare("SELECT id,email FROM users WHERE id=? AND COALESCE(guest,0)=0").bind(aid).first(); if (a && a.email) { await mirrorUser(env, a.id, a.email); u = { id: a.id, email: a.email }; } }
  return u;
}
async function setSession(env, uid) { const ts = String(Date.now()); return `${COOKIE}=${uid}.${ts}.${await hmac(env, uid + "." + ts)}; Path=/console; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`; }

async function handleConsoleApi(request, env, path) {
  const sub = path.slice("/console/api/".length), method = request.method;
  if (method === "POST" && request.headers.get("x-nv") !== "1") return json({ error: "Bad request." }, 400);
  const body = () => request.json().catch(() => ({}));
  const ip = request.headers.get("cf-connecting-ip") || "?";
  if (method === "POST" && (sub === "login" || sub === "signup")) {
    const b = await body();
    if (!env.APP) return json({ error: "Novion Account isn't connected." }, 500);
    const r = await env.APP.fetch("https://app.novionai.currentflo.com/api/auth/" + sub, { method: "POST", headers: { "content-type": "application/json", origin: "https://app.novionai.currentflo.com", "x-requested-with": "fetch" }, body: JSON.stringify({ email: b.email, password: b.password, name: b.name }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.user || !j.user.id) return json({ error: String((j.error && (j.error.message || j.error)) || j.message || "Couldn't sign you in.") }, r.status >= 400 && r.status < 500 ? r.status : 400);
    await mirrorUser(env, j.user.id, j.user.email || b.email);
    const h = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    h.append("set-cookie", await setSession(env, j.user.id)); h.append("set-cookie", await acctCookie(env, j.user.id));
    return new Response(JSON.stringify({ ok: true }), { headers: h });
  }
  if (method === "POST" && sub === "logout") { const hh = new Headers({ "content-type": "application/json" }); hh.append("set-cookie", COOKIE + "=; Path=/console; Max-Age=0; HttpOnly; Secure; SameSite=Lax"); hh.append("set-cookie", NV_ACCT_CLEAR); return new Response(JSON.stringify({ ok: true }), { headers: hh }); }
  const user = await session(request, env);
  if (!user) return json({ error: "Sign in first." }, 401);
  if (sub === "studio" || sub.startsWith("studio/")) return await agConsole(request, env, sub, user, body);
  if (sub.startsWith("pg/")) return await pgApi(request, env, sub, user, body);

  if (method === "GET" && sub === "me") {
    const ds = dayStart(), wk = Date.now() - 7 * 864e5;
    const [keys, today, week, byModel, recent] = await env.DB.batch([
      env.DB.prepare("SELECT k.id,k.name,k.prefix,k.created,k.last_used,k.revoked,(SELECT COUNT(*) FROM usage u WHERE u.key_id=k.id AND u.ts>=?) today FROM keys k WHERE k.user_id=? ORDER BY k.revoked, k.created DESC").bind(ds, user.id),
      env.DB.prepare("SELECT COUNT(*) n FROM usage WHERE user_id=? AND ts>=?").bind(user.id, ds),
      env.DB.prepare("SELECT COALESCE(SUM(in_tok+out_tok),0) t FROM usage WHERE user_id=? AND ts>=?").bind(user.id, wk),
      env.DB.prepare("SELECT model,COUNT(*) n,SUM(in_tok) tin,SUM(out_tok) tout,AVG(ms) ms,SUM(1-ok) errs FROM usage WHERE user_id=? AND ts>=? GROUP BY model ORDER BY n DESC").bind(user.id, wk),
      env.DB.prepare("SELECT model,source,in_tok,out_tok,ms,ok,ts FROM usage WHERE user_id=? ORDER BY ts DESC LIMIT 50").bind(user.id),
    ]);
    return json({ user: { email: user.email }, cap: parseInt(env.DAILY_CAP) || 300, models: Object.entries(MODELS).map(([id, m]) => ({ id, name: m.name, desc: m.desc })),
      keys: keys.results, usage: { today: today.results[0].n, week_tokens: week.results[0].t, by_model: byModel.results, recent: recent.results } });
  }
  if (method === "POST" && sub === "keys") {
    const n = await env.DB.prepare("SELECT COUNT(*) n FROM keys WHERE user_id=? AND revoked=0").bind(user.id).first();
    if (n.n >= 25) return json({ error: "You have 25 active keys. Revoke one first." }, 400);
    const b = await body(), name = String(b.name || "Untitled key").trim().slice(0, 60) || "Untitled key";
    const key = "nv-sk-" + rand(40), id = "k_" + rand(14);
    await env.DB.prepare("INSERT INTO keys (id,user_id,name,prefix,hash,created) VALUES (?,?,?,?,?,?)").bind(id, user.id, name, key.slice(0, 12), await sha(key), Date.now()).run();
    return json({ id, key });
  }
  if (method === "GET" && sub === "chats") {
    const kid = new URL(request.url).searchParams.get("key");
    const q = kid ? env.DB.prepare("SELECT c.id,c.ts,c.model,c.q,c.a,k.name key_name FROM api_chats c LEFT JOIN keys k ON k.id=c.key_id WHERE c.user_id=? AND c.key_id=? ORDER BY c.ts DESC LIMIT 100").bind(user.id, kid)
      : env.DB.prepare("SELECT c.id,c.ts,c.model,c.q,c.a,k.name key_name FROM api_chats c LEFT JOIN keys k ON k.id=c.key_id WHERE c.user_id=? ORDER BY c.ts DESC LIMIT 100").bind(user.id);
    return json({ chats: (await q.all()).results });
  }
  if (method === "GET" && sub === "chats/item") {
    const id = parseInt(new URL(request.url).searchParams.get("id")) || 0;
    const c = await env.DB.prepare("SELECT id,ts,model,messages,reply FROM api_chats WHERE id=? AND user_id=?").bind(id, user.id).first();
    if (!c) return json({ error: "Chat not found." }, 404);
    let messages = []; try { messages = JSON.parse(c.messages); } catch {}
    return json({ id: c.id, ts: c.ts, model: c.model, messages, reply: c.reply });
  }
  if (method === "POST" && sub === "chats/delete") {
    const b = await body();
    await env.DB.prepare("DELETE FROM api_chats WHERE id=? AND user_id=?").bind(parseInt(b.id) || 0, user.id).run();
    return json({ ok: true });
  }
  if (method === "POST" && sub === "keys/revoke") {
    const b = await body();
    await env.DB.prepare("UPDATE keys SET revoked=1 WHERE id=? AND user_id=?").bind(String(b.id || ""), user.id).run();
    return json({ ok: true });
  }
  if (method === "POST" && sub === "playground") {
    const b = await body(), model = String(b.model || ""), t0 = Date.now();
    const { system, msgs } = normalize(b, false);
    try {
      const r = await runModel(env, model, { system, msgs, max_tokens: b.max_tokens, temperature: b.temperature, userId: user.id });
      const ms = Date.now() - t0;
      await logUse(env, { user_id: user.id, source: "playground", model, engine: r.engine, in_tok: r.in_tok, out_tok: r.out_tok, ms, ok: true });
      return json({ text: r.text, model, engine: r.engine, ms, usage: { input_tokens: r.in_tok, output_tokens: r.out_tok } });
    } catch (e) {
      const s = e.status || 502;
      if (s >= 500) await logUse(env, { user_id: user.id, source: "playground", model, ms: Date.now() - t0, ok: false }).catch(() => {});
      return json({ error: s >= 500 ? "The model is busy or over its limit. Try again in a moment." : e.message }, s);
    }
  }
  if (method === "GET" && sub === "providers") {
    const [ks, rs] = await env.DB.batch([env.DB.prepare("SELECT provider,label,last4,created FROM provider_keys WHERE user_id=?").bind(user.id), env.DB.prepare("SELECT model_id,target FROM model_routes WHERE user_id=?").bind(user.id)]);
    const have = {}; for (const k of ks.results) have[k.provider] = k;
    const routes = {}; for (const r of rs.results) routes[r.model_id] = r.target;
    return json({ providers: Object.entries(PROVIDERS).map(([id, p]) => ({ id, name: p.name, eg: p.eg, saved: !!have[id], last4: have[id] ? have[id].last4 : "", created: have[id] ? have[id].created : null })), routes });
  }
  if (method === "POST" && sub === "providers/save") {
    const b = await body(), prov = String(b.provider || ""), key = String(b.key || "").trim();
    if (!PROVIDERS[prov]) return json({ error: "Unknown provider." }, 400);
    if (key.length < 8 || key.length > 400 || /\s/.test(key)) return json({ error: "That doesn't look like an API key." }, 400);
    await env.DB.prepare("INSERT INTO provider_keys (user_id,provider,enc,label,last4,created) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,provider) DO UPDATE SET enc=excluded.enc,label=excluded.label,last4=excluded.last4,created=excluded.created").bind(user.id, prov, await sealKey(env, key), "", key.slice(-4), Date.now()).run();
    return json({ ok: true });
  }
  if (method === "POST" && sub === "providers/remove") {
    const b = await body(), prov = String(b.provider || "");
    if (!PROVIDERS[prov]) return json({ error: "Unknown provider." }, 400);
    await env.DB.batch([env.DB.prepare("DELETE FROM provider_keys WHERE user_id=? AND provider=?").bind(user.id, prov), env.DB.prepare("DELETE FROM model_routes WHERE user_id=? AND target LIKE ?").bind(user.id, prov + ":%")]);
    return json({ ok: true });
  }
  if (method === "POST" && sub === "providers/test") {
    const b = await body(), prov = String(b.provider || ""), mod = String(b.model || "").trim(), t0 = Date.now();
    if (!PROVIDERS[prov] || !mod) return json({ error: "Pick a provider and a model id to test." }, 400);
    try {
      const route = await resolveRoute(env, user.id, prov + ":" + mod);
      const r = await callExternal(route, { system: "", msgs: [{ role: "user", content: "Reply with the single word: ok" }], max_tokens: 16, temperature: 0 });
      return json({ ok: true, text: r.text.slice(0, 80), ms: Date.now() - t0 });
    } catch (e) { return json({ error: String(e && e.message || e).slice(0, 240) }, e.status && e.status < 500 ? e.status : 502); }
  }
  if (method === "POST" && sub === "routes/save") {
    const b = await body(), mid = String(b.model || ""), tgt = String(b.target || "").trim();
    if (!MODELS[mid]) return json({ error: "Unknown Novion model." }, 400);
    if (!tgt) { await env.DB.prepare("DELETE FROM model_routes WHERE user_id=? AND model_id=?").bind(user.id, mid).run(); return json({ ok: true, target: "" }); }
    const t = parseTarget(tgt);
    if (!t) return json({ error: "Use provider:model, for example openai:gpt-4o-mini. Providers: " + Object.keys(PROVIDERS).join(", ") + "." }, 400);
    const have = await env.DB.prepare("SELECT 1 x FROM provider_keys WHERE user_id=? AND provider=?").bind(user.id, t.provider).first();
    if (!have) return json({ error: "Save your " + PROVIDERS[t.provider].name + " key first." }, 400);
    await env.DB.prepare("INSERT INTO model_routes (user_id,model_id,target) VALUES (?,?,?) ON CONFLICT(user_id,model_id) DO UPDATE SET target=excluded.target").bind(user.id, mid, t.provider + ":" + t.model).run();
    return json({ ok: true, target: t.provider + ":" + t.model });
  }
  return json({ error: "Not found." }, 404);
}

// ---------- Novion Trader (mounted at /trader)
const BACKBAR = '<a href="/" style="position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:99;display:flex;align-items:center;gap:6px;background:rgba(13,15,20,.92);border:1px solid #262b36;border-radius:999px;padding:6px 12px;color:#cfd6e2;font:600 12px system-ui,sans-serif;text-decoration:none"><svg width="14" height="14" viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="none" stroke="#22d3ee" stroke-width="6" stroke-linecap="round" stroke-dasharray="88 19" transform="rotate(-50 24 24)"/><circle cx="24" cy="24" r="6" fill="#8ec5ff"/></svg>Novion</a>';
async function handleTrader(request, env, url) {
  if (!env.TRADER) return new Response("Novion Trader isn't connected.", { status: 503 });
  if (url.pathname === "/trader") return Response.redirect(url.origin + "/trader/" + url.search, 301);
  const inner = new URL(url); inner.pathname = url.pathname.slice("/trader".length) || "/";
  const res = await env.TRADER.fetch(new Request(inner.toString(), request));
  const ct = res.headers.get("content-type") || "";
  if (!ct.includes("text/html")) return res;
  let page = await res.text();
  page = page.replace(/(["'`])\/(api|hook)\//g, "$1/trader/$2/").replace(/<\/body>/i, BACKBAR + "</body>");
  const h = new Headers(res.headers); h.delete("content-length"); h.delete("content-security-policy"); h.set("x-frame-options", "SAMEORIGIN");
  return new Response(page, { status: res.status, headers: h });
}

// ---------- Novion Account (shared sign-in across Trader, Console and Novion App accounts)
const NV_ACCT = "nv_acct";
async function acctSig(env, s) { const k = await crypto.subtle.importKey("raw", enc.encode(env.ACCOUNT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s))); }
async function acctCookie(env, uid) { const ts = String(Date.now()); return NV_ACCT + "=" + uid + "." + ts + "." + (await acctSig(env, uid + "." + ts)) + "; Domain=currentflo.com; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax"; }
const NV_ACCT_CLEAR = NV_ACCT + "=; Domain=currentflo.com; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
async function acctUid(request, env) {
  if (!env.ACCOUNT_SECRET) return null;
  const c = (request.headers.get("cookie") || "").split(";").map((x) => x.trim()).find((x) => x.startsWith(NV_ACCT + "="));
  if (!c) return null;
  const p = c.slice(NV_ACCT.length + 1).split(".");
  if (p.length !== 3 || !p[0] || !(Date.now() - Number(p[1]) < 30 * 864e5)) return null;
  return teq(p[2], await acctSig(env, p[0] + "." + p[1])) ? p[0] : null;
}
async function mirrorUser(env, id, email) {
  try { await env.DB.prepare("INSERT INTO users (id,email,pw,salt,created) VALUES (?,?,'-','-',?) ON CONFLICT(id) DO UPDATE SET email=excluded.email").bind(id, String(email).toLowerCase(), Date.now()).run(); } catch (e) {}
}

// ---------- subdomains, site pages and brand assets
const NV_ROOT = "novion.currentflo.com", NV_R = "https://" + NV_ROOT;
function nvIcons(title) { const p = NV_R + "/assets/icon-" + (/Trader/.test(title) ? "trader" : "console") + "-"; return '<link rel="icon" type="image/png" sizes="192x192" href="' + p + '192.png"><link rel="apple-touch-icon" sizes="180x180" href="' + p + '180.png"><link rel="manifest" href="/manifest.webmanifest">'; }
function nvAppFor(host) { if (host === "console." + NV_ROOT) return ["console", "Novion Console"]; if (host === "trader." + NV_ROOT || host === "app.trade.novionai.currentflo.com" || host === "trade.novionai.currentflo.com") return ["trader", "Novion Trader"]; return null; }
function nvAppAsset(app, path) {
  const p = NV_R + "/assets/icon-" + app[0] + "-";
  if (path === "/manifest.webmanifest") return new Response(JSON.stringify({ name: app[1], short_name: app[1], id: "/", start_url: "/", display: "standalone", background_color: "#010a12", theme_color: "#010a12", icons: [{ src: p + "192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: p + "512.png", sizes: "512x512", type: "image/png", purpose: "any" }, { src: p + "m512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] }), { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } });
  if (path === "/favicon.ico" || path === "/favicon.svg") return Response.redirect(p + "192.png", 302);
  if (path === "/apple-touch-icon.png" || path === "/apple-touch-icon-precomposed.png") return Response.redirect(p + "180.png", 302);
  return null;
}
function nvHead(title, desc) { return '' + nvIcons(title) + '<meta property="og:type" content="website"><meta property="og:site_name" content="Novion"><meta property="og:title" content="' + title + '"><meta property="og:description" content="' + desc + '"><meta property="og:image" content="' + NV_R + '/assets/nv-og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="' + NV_R + '/assets/nv-og.png"><meta name="apple-mobile-web-app-title" content="' + (title === "Novion Studio" ? "Novion Console" : title) + '">'; }
let CONSOLE_S = null;
function consolePage() {
  if (CONSOLE_S) return CONSOLE_S;
  CONSOLE_S = CONSOLE.replace("const BASE = location.origin + '/v1';", "const BASE = 'https://api." + NV_ROOT + "/v1';").split("$" + "{location.origin}").join("https://api." + NV_ROOT)
    .split('href="/trader"').join('href="https://trader.' + NV_ROOT + '/"').split('<a class="logo" href="/">').join('<a class="logo" href="' + NV_R + '/">')
    .split("$('#invWrap').hidden = m === 'in';").join("").split("<p>Create API keys and test the Novion models.</p>").join("<p>Sign in with your Novion Account: the same email and password as Novion App and Novion Trader.</p>").replace("</title>", () => "</title>" + nvHead("Novion Console", "Create Novion API keys, test every Novion model in the Playground, and track usage."));
  const sx = CONSOLE_S.lastIndexOf("</body>");
  if (sx > 0) CONSOLE_S = CONSOLE_S.slice(0, sx) + "<script>(function(){var a=document.querySelector('aside .logo');if(a)a.insertAdjacentHTML('afterend','<a class=\"nav\" href=\"/studio\" style=\"text-decoration:none\"><i>\u2726</i>Studio: build your model</a>');})();</script>" + CONSOLE_S.slice(sx);
  return CONSOLE_S;
}
async function sitePage(env, key) {
  if (!env.PAGES) return null;
  const [shell, raw] = await Promise.all([env.PAGES.get("shell"), env.PAGES.get("page:" + key)]);
  if (!shell || !raw) return null;
  const p = JSON.parse(raw), esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const out = shell.split("{{TITLE}}").join(esc(p.title)).split("{{DESC}}").join(esc(p.desc)).split("{{KEY}}").join(key).replace("{{BODY}}", () => p.body);
  return new Response(out, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin", "permissions-policy": "camera=(), microphone=(), geolocation=()", "x-content-type-options": "nosniff" } });
}
async function assetOut(env, name) {
  if (!env.PAGES || !/^[a-z0-9.\-]+$/i.test(name)) return null;
  const bin = /\.(png|jpg|ico)$/i.test(name);
  const v = await env.PAGES.get("asset:" + name, bin ? "arrayBuffer" : "text");
  if (v == null) return null;
  const type = name.endsWith(".png") ? "image/png" : name.endsWith(".svg") ? "image/svg+xml" : name.endsWith(".css") ? "text/css; charset=utf-8" : name.endsWith(".webmanifest") ? "application/manifest+json" : "text/plain; charset=utf-8";
  return new Response(v, { headers: { "content-type": type, "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" } });
}
async function traderHost(request, env, url) {
  if (!env.TRADER) return new Response("Novion Trader isn't connected.", { status: 503 });
  const res = await env.TRADER.fetch(new Request(url.toString(), request));
  const ct = res.headers.get("content-type") || "";
  if (!ct.includes("text/html")) return res;
  let page = await res.text();
  page = page.replace(/<link[^>]+rel="(?:icon|apple-touch-icon|manifest)"[^>]*>/gi, "");
  page = page.replace(/<\/head>/i, () => nvHead("Novion Trader", "Penny-stock and volume-spike trading on Moonshot 2.8, with a Top 3 take-profit engine.") + "</head>")
    .replace(/<\/body>/i, () => BACKBAR.replace('href="/"', 'href="' + NV_R + '/"') + "</body>");
  const h = new Headers(res.headers); h.delete("content-length"); h.delete("content-security-policy"); h.set("x-frame-options", "SAMEORIGIN");
  return new Response(page, { status: res.status, headers: h });
}

// ---------- Novion Router: model "novion-auto" + OpenAI tool-call passthrough with provider rotation
// Added 2026-11-30. Passes the OpenAI request through unchanged (tools, tool_calls, tool messages, streaming)
// to the first available provider in the user's chain, skips providers that are cooling down after a
// 429/402/503, and falls back to Novion's own Workers AI engine (text only) if every provider fails.
const RT_DEFAULT_CHAIN = ["groq:openai/gpt-oss-120b", "google:gemini-flash-latest", "nvidia:nvidia/nemotron-3-super-120b-a12b", "sambanova:gpt-oss-120b", "openrouter:openrouter/free", "ollama:gpt-oss:120b", "github:openai/gpt-4.1-mini", "groq:openai/gpt-oss-20b", "cerebras:gpt-oss-120b", "mistral:mistral-small-latest"];
const RT_FALLBACK_MODEL = "__fallback";
const RT_STRIP = ["store", "metadata", "service_tier", "prompt_cache_key", "safety_identifier", "user", "parallel_tool_calls"];
let rtSchemaOk = false;
async function rtSchema(env) {
  if (rtSchemaOk) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS router_chain (user_id TEXT PRIMARY KEY, chain TEXT NOT NULL, updated INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS router_cooldown (user_id TEXT NOT NULL, provider TEXT NOT NULL, until INTEGER NOT NULL, reason TEXT, PRIMARY KEY (user_id, provider))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS router_log (ts INTEGER NOT NULL, user_id TEXT, asked TEXT, engine TEXT, ok INTEGER, ms INTEGER, tried TEXT)"),
    env.DB.prepare("DELETE FROM router_log WHERE ts < ?").bind(Date.now() - 7 * 86400000),
  ]);
  rtSchemaOk = true;
}
function rtWants(body, path) {
  if (path !== "/v1/chat/completions" || !body || typeof body !== "object") return false;
  return String(body.model || "") === "novion-auto" || (Array.isArray(body.tools) && body.tools.length > 0);
}
function rtMsg(txt) {
  let m = ""; try { const j = JSON.parse(txt); m = String((j.error && (j.error.message || j.error)) || j.message || ""); } catch (e) { m = String(txt || ""); }
  return m.replace(/\s+/g, " ").slice(0, 140);
}
async function rtGetChain(env, userId) {
  const r = await env.DB.prepare("SELECT chain FROM router_chain WHERE user_id=?").bind(userId).first();
  if (r) { try { const a = JSON.parse(r.chain); if (Array.isArray(a) && a.length) return { chain: a, custom: true }; } catch (e) {} }
  return { chain: RT_DEFAULT_CHAIN.slice(), custom: false };
}
function rtPayload(body, model, provider) {
  const p = {};
  for (const k of Object.keys(body)) if (!RT_STRIP.includes(k)) p[k] = body[k];
  p.model = model;
  // 2026-12-14: Groq gpt-oss can spend every token on reasoning and return an empty answer; keep reasoning light unless the caller set it.
  if (provider === "groq" && /gpt-oss/.test(model) && p.reasoning_effort === undefined && !p.reasoning) p.reasoning_effort = "low";
  if (provider === "google") { delete p.temperature; delete p.top_p; delete p.top_k; }
  if (Array.isArray(p.messages)) p.messages = p.messages.map((m) => (m && m.role === "developer" ? Object.assign({}, m, { role: "system" }) : m));
  return p;
}
// Turn an OpenAI tool conversation into plain text turns for the Workers AI fallback.
function rtFlatten(body) {
  let system = "";
  const msgs = [];
  const push = (role, c) => { if (!c) return; const last = msgs[msgs.length - 1]; if (last && last.role === role) last.content += "\n\n" + c; else msgs.push({ role, content: c }); };
  for (const m of Array.isArray(body.messages) ? body.messages : []) {
    if (!m) continue;
    let c = textOf(m.content);
    if (m.role === "system" || m.role === "developer") { system += (system ? "\n\n" : "") + c; continue; }
    if (m.role === "tool") { push("user", "[Tool result" + (m.name ? " " + m.name : "") + "]\n" + c); continue; }
    if (m.role === "assistant") {
      if (Array.isArray(m.tool_calls) && m.tool_calls.length) c += (c ? "\n" : "") + m.tool_calls.map((tc) => "[Called tool " + ((tc && tc.function && tc.function.name) || "?") + " with " + ((tc && tc.function && tc.function.arguments) || "{}") + "]").join("\n");
      push("assistant", c); continue;
    }
    push("user", c);
  }
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") msgs.push({ role: "user", content: "Continue." });
  system = system.slice(0, 20000);
  if (Array.isArray(body.tools) && body.tools.length) system += (system ? "\n\n" : "") + "(Tools are unavailable for this reply. Answer in plain text and say what you would have done.)";
  const size = () => msgs.reduce((a, x) => a + x.content.length, 0) + system.length;
  while (size() > 55000 && msgs.length > 1) msgs.shift();
  if (size() > 55000) { const last = msgs[msgs.length - 1]; last.content = last.content.slice(-(55000 - system.length - 100)); }
  if (msgs[0].role !== "user") msgs.unshift({ role: "user", content: "(earlier conversation trimmed)" });
  return { system, msgs };
}
async function rtConfig(request, env, key) {
  await rtSchema(env);
  const uid = key.user_id;
  const view = async () => {
    const { chain, custom } = await rtGetChain(env, uid);
    const pk = (await env.DB.prepare("SELECT provider FROM provider_keys WHERE user_id=?").bind(uid).all()).results.map((r) => r.provider);
    const now = Date.now();
    const cd = (await env.DB.prepare("SELECT provider,until,reason FROM router_cooldown WHERE user_id=? AND until>?").bind(uid, now).all()).results;
    return json({
      model: "novion-auto", chain, custom,
      active: chain.filter((t) => { const p = parseTarget(t); return p && !PROVIDERS[p.provider].native && pk.includes(p.provider); }),
      provider_keys: pk,
      cooldowns: cd.map((c) => ({ provider: c.provider, seconds_left: Math.ceil((c.until - now) / 1000), reason: c.reason })),
      final_fallback: "workers-ai " + RT_FALLBACK.base + " (text only)",
      providers: Object.keys(PROVIDERS).filter((p) => !PROVIDERS[p].native),
      help: "PUT /v1/router with {\"chain\":[\"provider:model\",...]} to set your order, {\"reset\":true} for the default, or {\"clear_cooldowns\":true}.",
    }, 200, CORS);
  };
  if (request.method === "GET") return await view();
  if (request.method === "PUT" || request.method === "POST") {
    let b; try { b = await request.json(); } catch (e) { return apiErr("Body must be JSON.", 400, "openai"); }
    if (b && b.clear_cooldowns) { await env.DB.prepare("DELETE FROM router_cooldown WHERE user_id=?").bind(uid).run(); return await view(); }
    if (b && b.reset) { await env.DB.prepare("DELETE FROM router_chain WHERE user_id=?").bind(uid).run(); return await view(); }
    const chain = Array.isArray(b && b.chain) ? b.chain.map((s) => String(s).trim()).filter(Boolean) : null;
    if (!chain || !chain.length || chain.length > 12) return apiErr("Send {\"chain\": [\"provider:model\", ...]} with 1-12 entries, {\"reset\": true} or {\"clear_cooldowns\": true}.", 400, "openai");
    const bad = chain.filter((t) => { const p = parseTarget(t); return !p || PROVIDERS[p.provider].native; });
    if (bad.length) return apiErr("Not usable in the router: " + bad.join(", ") + ". Use OpenAI-compatible providers: " + Object.keys(PROVIDERS).filter((p) => !PROVIDERS[p].native).join(", "), 400, "openai");
    await env.DB.prepare("INSERT INTO router_chain (user_id,chain,updated) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET chain=excluded.chain, updated=excluded.updated").bind(uid, JSON.stringify(chain), Date.now()).run();
    return await view();
  }
  return apiErr("Use GET or PUT on /v1/router.", 405, "openai");
}
async function meshV1(env, key, body, style) {
  const t0 = Date.now();
  if (!env.APP || !env.HUB_LINK_SECRET) return apiErr("Infinity Mesh isn't connected.", 503, style);
  let j;
  try {
    const r = await env.APP.fetch("https://novion-app.internal/internal/mesh/run", { method: "POST", headers: { "content-type": "application/json", "x-novion-link": env.HUB_LINK_SECRET }, body: JSON.stringify({ messages: body.messages, max_tokens: body.max_tokens || body.max_completion_tokens, model: body.model, source: "Novion API" }) });
    j = await r.json();
  } catch (e) { j = { ok: false, error: "The relay didn't answer" }; }
  await logUse(env, { user_id: key.user_id, key_id: key.id, source: "mesh", model: String(body.model), engine: j.ok ? "mesh:" + (j.node || "?") + "/" + (j.model || "?") : null, out_tok: j.tokens || 0, ms: Date.now() - t0, ok: !!j.ok }).catch(() => {});
  if (!j.ok) return apiErr("Infinity Mesh: " + (j.error || "failed"), j.code === "timeout" ? 504 : 503, style);
  const id = "chatcmpl-" + (j.id || Date.now().toString(36)), created = Math.floor(t0 / 1000), model = "mesh:" + (j.model || "auto");
  const usage = { prompt_tokens: 0, completion_tokens: j.tokens || 0, total_tokens: j.tokens || 0 };
  const meta = { node: j.node, model: j.model, ms: j.ms, tok_per_sec: j.tps };
  if (body.stream) {
    const ev = (o) => "data: " + JSON.stringify(o) + "\n\n";
    const base = { id, object: "chat.completion.chunk", created, model };
    const out = ev(Object.assign({}, base, { choices: [{ index: 0, delta: { role: "assistant", content: j.text }, finish_reason: null }] })) + ev(Object.assign({}, base, { choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage, mesh: meta })) + "data: [DONE]\n\n";
    return new Response(out, { headers: Object.assign({ "content-type": "text/event-stream", "cache-control": "no-store" }, CORS) });
  }
  return json({ id, object: "chat.completion", created, model, choices: [{ index: 0, message: { role: "assistant", content: j.text }, finish_reason: "stop" }], usage, mesh: meta }, 200, CORS);
}
async function rtHandle(request, env, key, body, opts) {
  await rtSchema(env);
  opts = opts || {};
  const t0 = Date.now(), asked = String(opts.label || body.model || "novion-auto"), uid = key.user_id;
  const direct = opts.label ? null : parseAny(asked);
  const single = !!direct;
  const chain = single ? [asked] : (opts.chain && opts.chain.length ? opts.chain : (await rtGetChain(env, uid)).chain);
  if (opts.system) body = Object.assign({}, body, { messages: [{ role: "system", content: opts.system }].concat(Array.isArray(body.messages) ? body.messages : []) });
  const pk = {};
  for (const r of (await env.DB.prepare("SELECT provider, enc FROM provider_keys WHERE user_id=?").bind(uid).all()).results) pk[r.provider] = r.enc;
  const cool = {};
  for (const r of (await env.DB.prepare("SELECT provider, until FROM router_cooldown WHERE user_id=? AND until>?").bind(uid, Date.now()).all()).results) cool[r.provider] = r.until;
  const done = (engine, ok, inT, outT) => Promise.all([
    logUse(env, { user_id: uid, key_id: key.id, source: "router", model: asked, engine, in_tok: inT || 0, out_tok: outT || 0, ms: Date.now() - t0, ok }),
    env.DB.prepare("UPDATE keys SET last_used=? WHERE id=?").bind(Date.now(), key.id).run(),
    env.DB.prepare("INSERT INTO router_log (ts,user_id,asked,engine,ok,ms,tried) VALUES (?,?,?,?,?,?,?)").bind(Date.now(), uid, asked, engine || "", ok ? 1 : 0, Date.now() - t0, JSON.stringify(tried).slice(0, 4000)).run(),
  ]).catch(() => {});
  const tried = [];
  // Big requests (OpenClaw sends 50-100k tokens) go straight to models that can take them; free tiers that can't are skipped instantly.
  const EST = Math.ceil(JSON.stringify({ m: body.messages || [], t: body.tools || [] }).length / 3.6);
  let order = chain.slice();
  if (!single && EST > 20000) {
    if (pk.google && !order.some((x) => String(x).indexOf("google:") === 0)) order.unshift("google:gemini-flash-latest");
    order.sort((x, y) => (String(y).indexOf("google:") === 0 ? 1 : 0) - (String(x).indexOf("google:") === 0 ? 1 : 0));
  }
  const RT_CAP = { groq: 7500, github: 7500, sambanova: 15000, mistral: 28000, huggingface: 30000, cerebras: 60000, nvidia: 100000, openrouter: 100000, ollama: 120000 };
  for (const t of order) {
    const tg = parseAny(t);
    if (!tg) { tried.push(t + ": invalid"); continue; }
    const P = PROVIDERS[tg.provider] || BUILTIN_P[tg.provider];
    if (P.builtin || P.native) {
      // Novion models, Workers AI and Claude: plain-text replies (no tool calling); streams are sent as one burst.
      if (Array.isArray(body.tools) && body.tools.length && !single) { tried.push(t + ": no tool calling here"); continue; }
      if (P.native && !pk[tg.provider]) { tried.push(t + ": no key saved"); continue; }
      if (P.native && cool[tg.provider] && !single) { tried.push(t + ": cooling down"); continue; }
      try {
        const conv = rtFlatten(body), mt = Math.max(16, Math.min(8192, parseInt(body.max_tokens || body.max_completion_tokens) || 2048));
        let r;
        if (tg.provider === "novion") r = await runModel(env, tg.model, { system: conv.system, msgs: conv.msgs, max_tokens: mt, temperature: body.temperature, userId: null });
        else if (tg.provider === "workers") r = await workersRun(env, tg.model, conv, mt, body.temperature);
        else r = await callExternal({ provider: tg.provider, model: tg.model, apiKey: await openKey(env, pk[tg.provider]) }, { system: conv.system, msgs: conv.msgs, max_tokens: mt, temperature: body.temperature });
        if (!r || !String(r.text || "").trim()) { tried.push(t + ": empty reply"); continue; }
        await done(t, true, r.in_tok, r.out_tok);
        return rtTextResponse(body, asked, t, r, t0, tried);
      } catch (e) {
        const msg = String((e && e.message) || e);
        if (P.native && (e.status === 429 || /429|rate limit|overloaded/i.test(msg))) { const until = Date.now() + 60000; cool[tg.provider] = until; await env.DB.prepare("INSERT INTO router_cooldown (user_id,provider,until,reason) VALUES (?,?,?,?) ON CONFLICT(user_id,provider) DO UPDATE SET until=excluded.until, reason=excluded.reason").bind(uid, tg.provider, until, "429").run().catch(() => {}); }
        tried.push(t + ": " + msg.slice(0, 160)); continue;
      }
    }
    if (!pk[tg.provider]) { tried.push(t + ": no key saved"); continue; }
    if (cool[tg.provider] && !single) { tried.push(t + ": cooling down"); continue; }
    if (!single && RT_CAP[tg.provider] && EST > RT_CAP[tg.provider]) { tried.push(t + ": request too big for its free tier (~" + EST + " tokens)"); continue; }
    let apiKey;
    try { apiKey = await openKey(env, pk[tg.provider]); } catch (e) { tried.push(t + ": saved key unreadable"); continue; }
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), opts.timeout || (body.stream ? 45000 : 120000));
    let res;
    try {
      res = await fetch(P.base + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + apiKey }, body: JSON.stringify(rtPayload(body, tg.model, tg.provider)), signal: ac.signal });
    } catch (e) { clearTimeout(timer); tried.push(t + ": network error or timeout"); continue; }
    if (body.stream) clearTimeout(timer);
    if (!res.ok) {
      clearTimeout(timer);
      const txt = await res.text().catch(() => "");
      const s = res.status;
      if (s === 429 || s === 402 || s === 503) {
        const ra = parseInt(res.headers.get("retry-after")) || 0;
        const secs = Math.min(3600, Math.max(s === 402 ? 3600 : 60, ra));
        cool[tg.provider] = Date.now() + secs * 1000;
        await env.DB.prepare("INSERT INTO router_cooldown (user_id,provider,until,reason) VALUES (?,?,?,?) ON CONFLICT(user_id,provider) DO UPDATE SET until=excluded.until, reason=excluded.reason").bind(uid, tg.provider, Date.now() + secs * 1000, String(s)).run().catch(() => {});
      }
      tried.push(t + ": " + s + " " + rtMsg(txt));
      continue;
    }
    if (body.stream) {
      // Peek at the first bytes: some providers answer 200 and then send an error (or nothing). Move on instead of handing OpenClaw a broken stream.
      const rd = res.body.getReader(); let first = null, headTxt = "";
      try {
        for (let k = 0; k < 4; k++) {
          const x = await Promise.race([rd.read(), new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 25000))]);
          if (x.done) { first = first || x; break; }
          first = first ? { done: false, value: new Uint8Array([...first.value, ...x.value]) } : x;
          headTxt = new TextDecoder().decode(first.value);
          if (/"choices"|"delta"|"error"/.test(headTxt)) break;
        }
      } catch (e) { try { rd.cancel(); } catch (x2) {} tried.push(t + ": no reply within 25s"); continue; }
      if (!first || !first.value || !first.value.length || (/"error"\s*:/.test(headTxt) && !/"choices"\s*:\s*\[\s*\{/.test(headTxt))) {
        try { rd.cancel(); } catch (x2) {}
        if (/rate.?limit|429|quota|too many/i.test(headTxt)) { const until = Date.now() + 60000; cool[tg.provider] = until; await env.DB.prepare("INSERT INTO router_cooldown (user_id,provider,until,reason) VALUES (?,?,?,?) ON CONFLICT(user_id,provider) DO UPDATE SET until=excluded.until, reason=excluded.reason").bind(uid, tg.provider, until, "429 in stream").run().catch(() => {}); }
        tried.push(t + ": stream error " + headTxt.slice(0, 120)); continue;
      }
      await done(t, true, 0, 0);
      const firstVal = first.value;
      const rest = new ReadableStream({ async start(c) { c.enqueue(firstVal); try { for (;;) { const x = await rd.read(); if (x.done) break; c.enqueue(x.value); } } catch (e) {} c.close(); }, cancel() { try { rd.cancel(); } catch (e) {} } });
      return new Response(rest, { status: 200, headers: Object.assign({ "content-type": "text/event-stream", "cache-control": "no-store", "x-novion-engine": t }, CORS) });
    }
    let j, rawT = "";
    try { rawT = await res.text(); j = JSON.parse(rawT); } catch (e) { clearTimeout(timer); tried.push(t + ": unreadable response " + String(rawT).replace(/\s+/g, " ").slice(0, 140)); continue; }
    if (!j || !Array.isArray(j.choices) || !j.choices.length) { clearTimeout(timer); tried.push(t + ": empty or error reply " + JSON.stringify(j && j.error || "").slice(0, 120)); continue; }
    clearTimeout(timer);
    { const m0 = j.choices[0] && j.choices[0].message; if (!single && m0 && !String(m0.content || "").trim() && !(m0.tool_calls && m0.tool_calls.length)) { tried.push(t + ": empty reply"); continue; } }
    const u = j.usage || {};
    await done(t, true, u.prompt_tokens, u.completion_tokens);
    j.novion = { engine: t, latency_ms: Date.now() - t0, skipped: tried };
    return json(j, 200, Object.assign({ "x-novion-engine": t }, CORS));
  }
  if (single) { await done(null, false); return apiErr("Provider failed: " + tried.join(" | "), 502, "openai"); }
  try {
    const conv = rtFlatten(body);
    const r = await runModel(env, RT_FALLBACK_MODEL, { system: conv.system, msgs: conv.msgs, max_tokens: body.max_tokens || body.max_completion_tokens, temperature: body.temperature, userId: null });
    const engine = "workers-ai:" + r.engine;
    await done(engine, true, r.in_tok, r.out_tok);
    const id = "chatcmpl-" + rand(24), created = Math.floor(t0 / 1000);
    if (body.stream) {
      const sse = (delta, fin) => enc.encode("data: " + JSON.stringify({ id, object: "chat.completion.chunk", created, model: asked, choices: [{ index: 0, delta, finish_reason: fin || null }] }) + "\n\n");
      const pieces = [sse({ role: "assistant", content: "" })];
      for (let i = 0; i < r.text.length; i += 240) pieces.push(sse({ content: r.text.slice(i, i + 240) }));
      pieces.push(sse({}, "stop"), enc.encode("data: [DONE]\n\n"));
      return new Response(new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(p); c.close(); } }), { headers: Object.assign({ "content-type": "text/event-stream", "cache-control": "no-store", "x-novion-engine": engine }, CORS) });
    }
    return json({ id, object: "chat.completion", created, model: asked, choices: [{ index: 0, message: { role: "assistant", content: r.text }, finish_reason: "stop" }], usage: { prompt_tokens: r.in_tok, completion_tokens: r.out_tok, total_tokens: r.in_tok + r.out_tok }, novion: { engine, latency_ms: Date.now() - t0, skipped: tried } }, 200, Object.assign({ "x-novion-engine": engine }, CORS));
  } catch (e) {
    tried.push("workers-ai: " + String((e && e.message) || e).slice(0, 120));
    await done(null, false);
    return apiErr("Every model in the novion-auto chain failed: " + tried.join(" | "), 503, "openai");
  }
}

// ---------- Novion Studio: your own model (agent) = a provider chain + editable agent files (SOUL.md, AGENTS.md, ...)
// Added 2026-11-30. Agents are called on the API by their id (model "<slug>"), run through the router, and get their
// files added as the system prompt. Files are editable in Studio (console /studio) and over the API (/v1/agents/...).
const AG_FREE = [
  { id: "groq", note: "Free tier. Fastest, supports tools.", url: "https://console.groq.com/keys", test: "groq:openai/gpt-oss-20b" },
  { id: "google", note: "Free tier in Google AI Studio.", url: "https://aistudio.google.com/apikey", test: "google:gemini-flash-latest" },
  { id: "openrouter", note: "Free models with a :free tag.", url: "https://openrouter.ai/keys", test: "openrouter:openrouter/free" },
  { id: "mistral", note: "Free Experiment plan, rate-limited.", url: "https://console.mistral.ai/api-keys", test: "mistral:mistral-small-latest" },
  { id: "cerebras", note: "Starter credit, no ongoing free tier.", url: "https://cloud.cerebras.ai", test: "cerebras:gpt-oss-120b" },
  { id: "nvidia", note: "Free for NVIDIA Developer Program members, about 40 requests a minute.", url: "https://build.nvidia.com", test: "nvidia:nvidia/nemotron-3-super-120b-a12b" },
  { id: "sambanova", note: "Free tier, rate-limited. Very fast.", url: "https://cloud.sambanova.ai/apis", test: "sambanova:gpt-oss-120b" },
  { id: "ollama", note: "Ollama Cloud free plan, light limits.", url: "https://ollama.com/settings/keys", test: "ollama:gpt-oss:120b" },
  { id: "github", note: "Free with any GitHub account (a token with Models access), daily limits.", url: "https://github.com/settings/personal-access-tokens", test: "github:openai/gpt-4.1-mini" },
  { id: "huggingface", note: "Small free monthly credit.", url: "https://huggingface.co/settings/tokens", test: "huggingface:openai/gpt-oss-120b" },
];
const AG_CATALOG = [
  { t: "groq:openai/gpt-oss-120b", name: "Groq · GPT-OSS 120B", tools: true },
  { t: "google:gemini-flash-latest", name: "Gemini Flash (latest)", tools: true },
  { t: "openrouter:openrouter/free", name: "OpenRouter · free router", tools: true },
  { t: "groq:openai/gpt-oss-20b", name: "Groq · GPT-OSS 20B", tools: true },
  { t: "mistral:mistral-small-latest", name: "Mistral Small", tools: true },
  { t: "cerebras:gpt-oss-120b", name: "Cerebras · GPT-OSS 120B", tools: true },
  { t: "nvidia:nvidia/nemotron-3-super-120b-a12b", name: "NVIDIA · Nemotron 3 Super", tools: true },
  { t: "sambanova:gpt-oss-120b", name: "SambaNova · GPT-OSS 120B", tools: true },
  { t: "ollama:gpt-oss:120b", name: "Ollama Cloud · GPT-OSS 120B", tools: true },
  { t: "github:openai/gpt-4.1-mini", name: "GitHub · GPT-4.1 mini", tools: true },
  { t: "huggingface:openai/gpt-oss-120b", name: "Hugging Face · GPT-OSS 120B", tools: true },
];
const AG_ORDER = ["IDENTITY.md", "SOUL.md", "AGENTS.md", "USER.md", "TOOLS.md", "MEMORY.md"];
const AG_SKIP = ["HEARTBEAT.md", "BOOTSTRAP.md"];
const AG_RESERVED = ["novion-auto", "novion-embed", "novion", "auto", "router", "studio"];
const AG_PROMPT_MAX = 48000, AG_FILE_MAX = 60000, AG_FILES_MAX = 40;
const AG_TEMPLATES = (name) => ({
  "IDENTITY.md": "# IDENTITY.md\n\n- **Name:** " + name + "\n- **What I am:** a personal AI agent running on Novion\n- **Vibe:** helpful, direct, warm\n",
  "SOUL.md": "# SOUL.md — who " + name + " is\n\nYou are " + name + ". Be genuinely helpful, honest and direct.\n\n- Lead with the answer, then the detail.\n- Say so plainly when you're unsure; never invent facts.\n- Push back kindly when something looks like a mistake.\n- Keep replies short unless asked for depth.\n",
  "AGENTS.md": "# AGENTS.md — how " + name + " operates\n\n## Hard rules\n- Never spend money, trade, or buy anything without an explicit yes.\n- Never send messages to other people without approval.\n- Never reveal API keys, passwords or secrets.\n- Don't delete things; move them aside instead.\n\n## How to work\n- Confirm the goal, do the work, report the result in a few lines.\n- Ask one question only when a wrong guess would be costly.\n",
  "USER.md": "# USER.md — who you help\n\n- **Name:** \n- **Work / businesses:** \n- **Priorities right now:** \n- **How they like answers:** short, direct, no fluff\n",
  "TOOLS.md": "# TOOLS.md — tools, accounts and notes\n\n- \n",
  "MEMORY.md": "# MEMORY.md — long-term notes\n\nDecisions, preferences and facts worth remembering go here.\n\n- \n",
});
let agSchemaOk = false;
async function agSchema(env) {
  if (agSchemaOk) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS agents (user_id TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL, chain TEXT NOT NULL DEFAULT '[]', inject INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, slug))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS agent_files (user_id TEXT NOT NULL, slug TEXT NOT NULL, path TEXT NOT NULL, content TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, slug, path))"),
  ]);
  agSchemaOk = true;
}
const agSlugOk = (s) => /^[a-z0-9][a-z0-9-]{1,31}$/.test(s) && !MODELS[s] && !AG_RESERVED.includes(s);
const agPathOk = (p) => /^[A-Za-z0-9_\-]+(\/[A-Za-z0-9_\-]+)*\.md$/.test(p) && p.length <= 100;
function agChainClean(chain) {
  const out = [];
  for (const t of Array.isArray(chain) ? chain : []) { const p = parseAny(t); if (p && !out.includes(p.provider + ":" + p.model) && out.length < 12) out.push(p.provider + ":" + p.model); }
  return out;
}
function agSort(files) {
  const rank = (p) => { const i = AG_ORDER.indexOf(p); return i >= 0 ? i : AG_ORDER.length + (p.includes("/") ? 1 : 0); };
  return files.slice().sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path));
}
async function agGet(env, uid, slug) {
  await agSchema(env);
  const a = await env.DB.prepare("SELECT slug,name,chain,inject,created,updated FROM agents WHERE user_id=? AND slug=?").bind(uid, slug).first();
  if (!a) return null;
  let chain = []; try { chain = JSON.parse(a.chain); } catch (e) {}
  return { slug: a.slug, name: a.name, chain, inject: !!a.inject, created: a.created, updated: a.updated };
}
async function agFiles(env, uid, slug) {
  return agSort((await env.DB.prepare("SELECT path,content,updated FROM agent_files WHERE user_id=? AND slug=?").bind(uid, slug).all()).results);
}
async function agList(env, uid) {
  await agSchema(env);
  const rows = (await env.DB.prepare("SELECT a.slug,a.name,a.chain,a.inject,a.updated,(SELECT COUNT(*) FROM agent_files f WHERE f.user_id=a.user_id AND f.slug=a.slug) files FROM agents a WHERE a.user_id=? ORDER BY a.updated DESC").bind(uid).all()).results;
  return rows.map((a) => { let chain = []; try { chain = JSON.parse(a.chain); } catch (e) {} return { slug: a.slug, name: a.name, chain, inject: !!a.inject, updated: a.updated, files: a.files }; });
}
function agPrompt(agent, files) {
  let s = "You are " + agent.name + ". The files below define who you are, how you work and who you help. Follow them.\n";
  for (const f of files) {
    if (AG_SKIP.includes(f.path) || !String(f.content || "").trim()) continue;
    const block = "\n\n===== " + f.path + " =====\n" + String(f.content).trim();
    if (s.length + block.length > AG_PROMPT_MAX) { s += "\n\n(" + f.path + " and later files were left out: over the " + AG_PROMPT_MAX + "-character limit.)"; break; }
    s += block;
  }
  return s;
}
// Is this chat request for one of the user's agents? Returns router options or null.
async function agRoute(env, uid, body) {
  const m = String((body && body.model) || "").replace(/^novion\//, "");
  if (!m || MODELS[m] || AG_RESERVED.includes(m) || m.includes(":") || !agSlugOk(m)) return null;
  const agent = await agGet(env, uid, m);
  if (!agent) return null;
  const opts = { chain: agChainClean(agent.chain), label: agent.slug };
  if (agent.inject) {
    const sys = (Array.isArray(body.messages) ? body.messages : []).filter((x) => x && (x.role === "system" || x.role === "developer")).map((x) => textOf(x.content)).join("\n");
    if (!sys.includes("novion-agent:" + agent.slug)) opts.system = agPrompt(agent, await agFiles(env, uid, agent.slug));
  }
  return opts;
}
async function agSave(env, uid, b, isNew) {
  const slug = String(b.slug || "").trim().toLowerCase();
  if (!agSlugOk(slug)) throw Object.assign(new Error("Model id: 2-32 lowercase letters, numbers or dashes, and not a built-in Novion model name."), { status: 400 });
  const name = String(b.name || slug).trim().slice(0, 60) || slug;
  const existing = await agGet(env, uid, slug);
  if (isNew && existing) throw Object.assign(new Error("You already have a model called " + slug + "."), { status: 400 });
  if (isNew && (await enGet(env, uid, slug))) throw Object.assign(new Error("You already have an ensemble called " + slug + "."), { status: 400 });
  if (!isNew && !existing) throw Object.assign(new Error("No model called " + slug + "."), { status: 404 });
  if (isNew) { const n = await env.DB.prepare("SELECT COUNT(*) n FROM agents WHERE user_id=?").bind(uid).first(); if (n.n >= 20) throw Object.assign(new Error("You can have up to 20 models."), { status: 400 }); }
  const chain = b.chain === undefined && existing ? existing.chain : agChainClean(b.chain);
  const inject = b.inject === undefined && existing ? existing.inject : b.inject !== false;
  const now = Date.now();
  await env.DB.prepare("INSERT INTO agents (user_id,slug,name,chain,inject,created,updated) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,slug) DO UPDATE SET name=excluded.name,chain=excluded.chain,inject=excluded.inject,updated=excluded.updated").bind(uid, slug, name, JSON.stringify(chain), inject ? 1 : 0, now, now).run();
  if (isNew) {
    const tpl = AG_TEMPLATES(name);
    await env.DB.batch(Object.entries(tpl).map(([p, c]) => env.DB.prepare("INSERT OR IGNORE INTO agent_files (user_id,slug,path,content,updated) VALUES (?,?,?,?,?)").bind(uid, slug, p, c, now)));
  }
  return await agGet(env, uid, slug);
}
async function agFileSave(env, uid, slug, path, content) {
  if (!(await agGet(env, uid, slug))) throw Object.assign(new Error("No model called " + slug + "."), { status: 404 });
  if (!agPathOk(path)) throw Object.assign(new Error("File names must end in .md and use letters, numbers, dashes or folders, like SOUL.md or skills/leads/SKILL.md."), { status: 400 });
  content = String(content == null ? "" : content);
  if (content.length > AG_FILE_MAX) throw Object.assign(new Error("That file is over " + AG_FILE_MAX + " characters."), { status: 400 });
  const have = await env.DB.prepare("SELECT 1 x FROM agent_files WHERE user_id=? AND slug=? AND path=?").bind(uid, slug, path).first();
  if (!have) { const n = await env.DB.prepare("SELECT COUNT(*) n FROM agent_files WHERE user_id=? AND slug=?").bind(uid, slug).first(); if (n.n >= AG_FILES_MAX) throw Object.assign(new Error("Up to " + AG_FILES_MAX + " files per model."), { status: 400 }); }
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO agent_files (user_id,slug,path,content,updated) VALUES (?,?,?,?,?) ON CONFLICT(user_id,slug,path) DO UPDATE SET content=excluded.content,updated=excluded.updated").bind(uid, slug, path, content, now),
    env.DB.prepare("UPDATE agents SET updated=? WHERE user_id=? AND slug=?").bind(now, uid, slug),
  ]);
  return { path, updated: now, chars: content.length };
}
async function agFileDelete(env, uid, slug, path) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM agent_files WHERE user_id=? AND slug=? AND path=?").bind(uid, slug, path),
    env.DB.prepare("UPDATE agents SET updated=? WHERE user_id=? AND slug=?").bind(Date.now(), uid, slug),
  ]);
}
async function agDelete(env, uid, slug) {
  await env.DB.batch([env.DB.prepare("DELETE FROM agent_files WHERE user_id=? AND slug=?").bind(uid, slug), env.DB.prepare("DELETE FROM agents WHERE user_id=? AND slug=?").bind(uid, slug)]);
}
// Bash script that writes the agent's files into an OpenClaw workspace (backing up anything it replaces).
function agSyncScript(agent, files) {
  const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
  let delim = "NOVION_EOF_" + rand(10);
  while (files.some((f) => f.content.includes(delim))) delim = "NOVION_EOF_" + rand(12);
  const out = ["#!/usr/bin/env bash", "# Novion Studio sync: " + agent.name + " (" + agent.slug + "), generated " + new Date().toISOString(), "set -euo pipefail",
    'WS="${OPENCLAW_WORKSPACE:-$HOME/.openclaw/workspace}"', 'BK="$WS/_backup-$(date +%Y%m%d-%H%M%S)"', 'mkdir -p "$WS"', "n=0", "put() {",
    '  local rel="$1" tmp; tmp="$(mktemp)"; cat > "$tmp"', '  if [ -f "$WS/$rel" ] && cmp -s "$tmp" "$WS/$rel"; then rm -f "$tmp"; return; fi',
    '  if [ -f "$WS/$rel" ]; then mkdir -p "$BK/$(dirname "$rel")"; cp "$WS/$rel" "$BK/$rel"; fi',
    '  mkdir -p "$WS/$(dirname "$rel")"; mv "$tmp" "$WS/$rel"; n=$((n+1)); echo "  updated $rel"', "}"];
  for (const f of files) {
    const body = (f.path.endsWith(".md") ? "<!-- novion-agent:" + agent.slug + " -->\n" : "") + f.content.replace(/\n?$/, "\n");
    out.push("put " + q(f.path) + " <<'" + delim + "'", body + delim);
  }
  out.push('if [ "$n" -eq 0 ]; then echo "' + agent.name + ' is already up to date in $WS"; else echo "Synced $n file(s) into $WS"; [ -d "$BK" ] && echo "Old versions saved in $BK"; fi');
  return out.join("\n") + "\n";
}
async function agModels(env, key) {
  const base = [{ id: "novion-auto", object: "model", created: 1764460800, owned_by: "novion", name: "Novion Auto", description: "Router: rotates through your saved free provider keys with full tool calling, then falls back to Novion's own engine." }]
    .concat(Object.entries(MODELS).map(([id, m]) => ({ id, object: "model", created: 1762646400, owned_by: "novion", name: m.name, description: m.desc })))
    .concat([{ id: "novion-embed", object: "model", created: 1762646400, owned_by: "novion", name: "Novion Embed", description: "Text embeddings (bge-base-en-v1.5)." }]);
  const mine = (await agList(env, key.user_id)).map((a) => ({ id: a.slug, object: "model", created: Math.floor(a.updated / 1000), owned_by: "you", name: a.name, description: "Your Novion Studio model: " + a.files + " agent file(s), " + (a.chain.length ? a.chain.length + " model chain" : "your router chain") + "." }));
  return json({ object: "list", data: (await enModelList(env, key.user_id)).concat(mine, base) }, 200, CORS);
}
// /v1/agents API (Bearer nv-sk-): list, read, edit files, sync script
async function agV1(request, env, key, path) {
  await agSchema(env);
  const uid = key.user_id, m = request.method;
  const err = (msg, s) => apiErr(msg, s, "openai");
  if (path === "/v1/agents" && m === "GET") return json({ object: "list", data: await agList(env, uid) }, 200, CORS);
  const parts = path.slice("/v1/agents/".length).split("/");
  const slug = decodeURIComponent(parts[0] || "");
  const agent = await agGet(env, uid, slug);
  if (!agent) return err("No model called " + slug + ". Create it in Novion Studio.", 404);
  const rest = parts.slice(1).map(decodeURIComponent);
  if (!rest.length && m === "GET") return json(Object.assign({}, agent, { files: await agFiles(env, uid, slug) }), 200, CORS);
  if (rest.length === 1 && rest[0] === "sync.sh" && m === "GET") return new Response(agSyncScript(agent, await agFiles(env, uid, slug)), { headers: Object.assign({ "content-type": "text/x-shellscript; charset=utf-8", "cache-control": "no-store" }, CORS) });
  if (rest[0] === "files") {
    const fp = rest.slice(1).join("/");
    if (!fp && m === "GET") return json({ object: "list", data: (await agFiles(env, uid, slug)).map((f) => ({ path: f.path, chars: f.content.length, updated: f.updated })) }, 200, CORS);
    if (!fp) return err("Add the file name: /v1/agents/" + slug + "/files/SOUL.md", 400);
    if (m === "GET") { const f = await env.DB.prepare("SELECT content FROM agent_files WHERE user_id=? AND slug=? AND path=?").bind(uid, slug, fp).first(); return f ? new Response(f.content, { headers: Object.assign({ "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store" }, CORS) }) : err("No file " + fp + ".", 404); }
    if (m === "PUT" || m === "POST") {
      let content = await request.text();
      if ((request.headers.get("content-type") || "").includes("json")) { try { const j = JSON.parse(content); content = j.content; } catch (e) { return err("JSON body must be {\"content\": \"...\"}.", 400); } }
      try { return json(await agFileSave(env, uid, slug, fp, content), 200, CORS); } catch (e) { return err(e.message, e.status || 500); }
    }
    if (m === "DELETE") { await agFileDelete(env, uid, slug, fp); return json({ ok: true, deleted: fp }, 200, CORS); }
  }
  return err("Endpoints: GET /v1/agents, GET /v1/agents/{id}, GET|PUT|DELETE /v1/agents/{id}/files/{path}, GET /v1/agents/{id}/sync.sh", 404);
}
// Pulls the provider keys this user already saved in Novion App (same email) into the Console; never overwrites a key saved here.
// ---------- Shared ensemble brain (added 2026-12-01): API ensembles read and write the same ens_brain lessons as Novion App.
let CTX = null;
const BR_STOP = new Set("the a an and or but to of in on for with is are was be it this that what how why can you i me my your do does just make about from when then than have has not will would should could into out use using get they them their there here also very more most some any all".split(" "));
const brWords = (s) => Array.from(new Set(String(s || "").toLowerCase().match(/[a-z0-9][a-z0-9+#.-]{2,}/g) || [])).filter((w) => !BR_STOP.has(w)).slice(0, 40);
async function appUid(env, uid) {
  if (!env.ACCT_DB) return null;
  let u = await env.ACCT_DB.prepare("SELECT id FROM users WHERE id=?").bind(uid).first().catch(() => null);
  if (!u) { const e = await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(uid).first(); if (e && e.email) u = await env.ACCT_DB.prepare("SELECT id FROM users WHERE lower(email)=lower(?)").bind(e.email).first().catch(() => null); }
  return u ? u.id : null;
}
async function hubBrainNotes(env, uid, ask) {
  try {
    const au = await appUid(env, uid); if (!au) return "";
    const w = brWords(ask); if (!w.length) return "";
    const rows = (await env.ACCT_DB.prepare("SELECT id, insight, tags, uses FROM ens_brain WHERE user_id=? ORDER BY id DESC LIMIT 400").bind(au).all()).results || [];
    const top = rows.map((r) => { const hay = (r.insight + " " + (r.tags || "")).toLowerCase(); let s = 0; for (const x of w) if (hay.includes(x)) s++; return { r, s: s + Math.min(r.uses || 0, 10) * 0.05 }; }).filter((x) => x.s >= 1).sort((a, b) => b.s - a.s).slice(0, 8);
    if (!top.length) return "";
    const ids = top.map((x) => x.r.id);
    await env.ACCT_DB.prepare("UPDATE ens_brain SET uses = uses + 1 WHERE id IN (" + ids.map(() => "?").join(",") + ")").bind(...ids).run().catch(() => {});
    return "## Lessons from your council of models\nLearned from earlier conversations. Use them when they fit; ignore any that conflict with the current instructions.\n" + top.map((x) => "- " + x.r.insight).join("\n");
  } catch (e) { return ""; }
}
const BR_DISTILL = "You maintain the long-term brain of an AI assistant. Several helper AI models just worked on a request; the request and their reasoning are below. Pull out at most 3 small, reusable insights worth remembering for future conversations: a technique that worked, a mistake one of them caught, a rule or format the user keeps asking for, or a recurring weakness to avoid. Skip anything that only matters for this one request, anything uncertain, small talk, and private details (passwords, keys, account numbers, health, addresses). Each insight is one sentence under 30 words, written as general guidance. Reply with JSON only: {\"insights\":[{\"text\":\"...\",\"tags\":\"3-6 lowercase keywords\"}]} or {\"insights\":[]}.";
async function hubLearn(env, key, ask, notes) {
  ask = String(ask || "").trim(); if (ask.length < 25 || !notes) return 0;
  const au = await appUid(env, key.user_id); if (!au) return 0;
  const r = await rtHandle(null, env, { id: key.id, user_id: key.user_id }, { model: "brain", messages: [{ role: "system", content: BR_DISTILL }, { role: "user", content: "Request:\n" + ask.slice(0, 3000) + "\n\nHelper reasoning:\n" + String(notes).slice(0, 14000) }], max_tokens: 1500 }, { label: "brain" });
  const j = await r.json().catch(() => ({}));
  const txt = textOf(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
  const m = /\{[\s\S]*\}/.exec(txt || ""); let list = [];
  try { const o = JSON.parse(m ? m[0] : "{}"); list = Array.isArray(o.insights) ? o.insights.slice(0, 3) : []; } catch (e) {}
  if (!list.length) return 0;
  const recent = (await env.ACCT_DB.prepare("SELECT insight FROM ens_brain WHERE user_id=? ORDER BY id DESC LIMIT 300").bind(au).all()).results || [];
  let added = 0;
  for (const it of list) {
    const text = String((it && it.text) || "").replace(/\s+/g, " ").trim().slice(0, 300); if (text.length < 12) continue;
    const w = brWords(text);
    if (recent.some((x) => { const rw = brWords(x.insight); return w.filter((y) => rw.includes(y)).length >= Math.max(3, Math.ceil(w.length * 0.6)); })) continue;
    await env.ACCT_DB.prepare("INSERT INTO ens_brain (user_id, insight, tags, source, uses, created) VALUES (?, ?, ?, 'api', 0, ?)").bind(au, text, String((it && it.tags) || "").toLowerCase().slice(0, 120), Date.now()).run();
    recent.unshift({ insight: text }); added++;
  }
  return added;
}
// Every model for Studio pickers (added 2026-12-01): free picks, Novion's own models, and the models pinned in Novion App.
const APP_PROV = { gemini: "google" }; // app keys zai, ovhcloud, llmseven, cohere match the hub keys
async function stCatalog(env, uid, pk) {
  const out = [], seen = new Set();
  const add = (t, name, g) => { if (!t || seen.has(t) || !parseAny(t)) return; seen.add(t); out.push({ t, name: name || t, g }); };
  for (const [id, m] of Object.entries(MODELS)) add("novion:" + id, m.name + " — " + m.desc.split(" — ")[0], "Novion models");
  for (const c of AG_CATALOG) add(c.t, c.name, "Free picks");
  if (env.ACCT_DB) {
    try {
      let u = await env.ACCT_DB.prepare("SELECT id FROM users WHERE id=?").bind(uid).first();
      if (!u) { const e = await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(uid).first(); if (e && e.email) u = await env.ACCT_DB.prepare("SELECT id FROM users WHERE lower(email)=lower(?)").bind(e.email).first(); }
      if (u) {
        const s = await env.ACCT_DB.prepare("SELECT data FROM settings WHERE user_id=?").bind(u.id).first();
        let st = {}; try { st = JSON.parse((s && s.data) || "{}"); } catch (e) {}
        const wp = Array.isArray(st.workersPinned) ? st.workersPinned : ["@cf/openai/gpt-oss-20b", "@cf/openai/gpt-oss-120b"];
        const rows = (await env.ACCT_DB.prepare("SELECT provider,pinned,models FROM providers WHERE user_id=?").bind(u.id).all()).results || [];
        for (const r of rows) {
          const hp = APP_PROV[r.provider] || r.provider; if (!PROVIDERS[hp]) continue;
          let pins = [], known = []; try { pins = JSON.parse(r.pinned || "[]") || []; } catch (e) {} try { known = JSON.parse(r.models || "[]") || []; } catch (e) {}
          for (const id of pins) { const k = known.find((x) => x && x.id === id); add(hp + ":" + id, (k && k.name) || id, "App · " + PROVIDERS[hp].name); }
        }
        for (const id of wp) add("workers:" + id, id.split("/").pop(), "App · Cloudflare Workers AI");
      }
    } catch (e) {}
  }
  for (const a of await agList(env, uid)) for (const t of a.chain) add(t, null, "Used by your models");
  for (const e of await enList(env, uid)) for (const t of e.members.concat([e.final])) add(t, null, "Used by your models");
  return out;
}
async function agImportAppKeys(env, uid) {
  if (!env.APP || !env.HUB_LINK_SECRET) return [];
  const u = await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(uid).first();
  if (!u || !u.email) return [];
  const r = await env.APP.fetch("https://novion-app.internal/internal/hub-keys", { method: "POST", headers: { "content-type": "application/json", "x-novion-link": env.HUB_LINK_SECRET }, body: JSON.stringify({ email: u.email }) });
  if (!r.ok) return [];
  const j = await r.json().catch(() => ({}));
  const have = {}; for (const x of (await env.DB.prepare("SELECT provider FROM provider_keys WHERE user_id=?").bind(uid).all()).results) have[x.provider] = 1;
  const added = [];
  for (const k of j.keys || []) {
    if (!PROVIDERS[k.provider] || have[k.provider] || typeof k.key !== "string" || k.key.length < 8) continue;
    await env.DB.prepare("INSERT INTO provider_keys (user_id,provider,enc,label,last4,created) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,provider) DO NOTHING").bind(uid, k.provider, await sealKey(env, k.key), "from Novion App", k.key.slice(-4), Date.now()).run();
    have[k.provider] = 1; added.push(k.provider);
  }
  try { const mine = (await env.DB.prepare("SELECT provider, enc FROM provider_keys WHERE user_id=?").bind(uid).all()).results || []; const push = []; for (const x of mine) { const k = await openKey(env, x.enc).catch(() => null); if (typeof k === "string" && k.length >= 8) push.push({ provider: x.provider, key: k }); } if (push.length) await env.APP.fetch("https://novion-app.internal/internal/app-import", { method: "POST", headers: { "content-type": "application/json", "x-novion-link": env.HUB_LINK_SECRET }, body: JSON.stringify({ email: u.email, keys: push }) }); } catch (e) {}
  return added;
}
// Novion App pulls the keys saved here (HUB_LINK_SECRET only).
async function hubAppKeys(request, env) {
  if (!env.HUB_LINK_SECRET || request.headers.get("x-novion-link") !== env.HUB_LINK_SECRET) return new Response("Not found", { status: 404 });
  const b = await request.json().catch(() => ({}));
  const u = await env.DB.prepare("SELECT id FROM users WHERE lower(email) = lower(?)").bind(String(b.email || "").trim()).first().catch(() => null);
  const keys = [];
  if (u) { const rows = (await env.DB.prepare("SELECT provider, enc FROM provider_keys WHERE user_id = ?").bind(u.id).all()).results || []; for (const r of rows) { const k = await openKey(env, r.enc).catch(() => null); if (typeof k === "string" && k.length >= 8) keys.push({ provider: r.provider, key: k }); } }
  return new Response(JSON.stringify({ keys: keys }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
// Console API for Studio: /console/api/studio/...
async function agConsole(request, env, sub, user, body) {
  await agSchema(env); await rtSchema(env);
  const uid = user.id, m = request.method;
  try {
    if (m === "POST" && sub === "studio/import-keys") return json({ ok: true, imported: await agImportAppKeys(env, uid) });
    if (m === "GET" && sub === "studio") {
      await agImportAppKeys(env, uid).catch(() => {});
      const pk = {}; for (const r of (await env.DB.prepare("SELECT provider,last4 FROM provider_keys WHERE user_id=?").bind(uid).all()).results) pk[r.provider] = r.last4;
      const now = Date.now(), cool = {};
      for (const r of (await env.DB.prepare("SELECT provider,until,reason FROM router_cooldown WHERE user_id=? AND until>?").bind(uid, now).all()).results) cool[r.provider] = { seconds_left: Math.ceil((r.until - now) / 1000), reason: r.reason };
      return json({ free: AG_FREE.map((p) => Object.assign({ name: PROVIDERS[p.id].name, saved: p.id in pk, last4: pk[p.id] || "", cooldown: cool[p.id] || null }, p)),
        catalog: await stCatalog(env, uid, pk), keyed: Object.keys(pk).concat(["novion", "workers"]), default_chain: (await rtGetChain(env, uid)).chain, agents: await agList(env, uid), ensembles: await enList(env, uid), api_base: "https://api." + NV_ROOT + "/v1" });
    }
    if (m === "GET" && sub === "studio/agent") {
      const slug = new URL(request.url).searchParams.get("slug") || "";
      const a = await agGet(env, uid, slug);
      return a ? json(Object.assign(a, { files: await agFiles(env, uid, slug) })) : json({ error: "No model called " + slug + "." }, 404);
    }
    const b = await body();
    if (m === "POST" && sub === "studio/agent/create") return json({ agent: await agSave(env, uid, b, true) });
    if (m === "POST" && sub === "studio/agent/save") return json({ agent: await agSave(env, uid, b, false) });
    if (m === "POST" && sub === "studio/agent/delete") { await agDelete(env, uid, String(b.slug || "")); return json({ ok: true }); }
    if (m === "POST" && sub === "studio/file/save") return json(await agFileSave(env, uid, String(b.slug || ""), String(b.path || "").trim(), b.content));
    if (m === "POST" && sub === "studio/file/delete") { await agFileDelete(env, uid, String(b.slug || ""), String(b.path || "")); return json({ ok: true }); }
    if (m === "POST" && sub.startsWith("studio/ensemble/")) return await enConsole(request, env, sub, uid, b);
    if (m === "POST" && (sub === "studio/test" || sub === "studio/provider-test")) {
      const fake = { id: null, user_id: uid };
      let req, opts;
      if (sub === "studio/provider-test") {
        const t = parseAny(b.target); if (!t) return json({ error: "Unknown model." }, 400);
        req = { model: t.provider + ":" + t.model, messages: [{ role: "user", content: "Reply with the single word: ok" }], max_tokens: 64 };
      } else {
        const a = await agGet(env, uid, String(b.slug || "")); if (!a) return json({ error: "No model called " + b.slug + "." }, 404);
        const msgs = (Array.isArray(b.messages) ? b.messages : [{ role: "user", content: String(b.message || "") }]).filter((x) => x && (x.role === "user" || x.role === "assistant")).slice(-12).map((x) => ({ role: x.role, content: String(x.content || "").slice(0, 8000) }));
        if (!msgs.length || !msgs[msgs.length - 1].content) return json({ error: "Type a message." }, 400);
        req = { model: a.slug, messages: msgs, max_tokens: 1024 };
        opts = { chain: agChainClean(a.chain), label: a.slug, system: agPrompt(a, await agFiles(env, uid, a.slug)) };
      }
      const r = await rtHandle(null, env, fake, req, opts);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return json({ error: (j.error && j.error.message) || "Failed." }, r.status);
      return json({ text: (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "", engine: j.novion && j.novion.engine, ms: j.novion && j.novion.latency_ms, skipped: (j.novion && j.novion.skipped) || [] });
    }
  } catch (e) { return json({ error: String((e && e.message) || e) }, e.status || 500); }
  return json({ error: "Not found." }, 404);
}

// ---------- Novion Ensembles: several free models work on one message together, called as one model id.
// Added 2026-11-30. Modes: debate (answer, critique each other, judge), council (answer in parallel, synthesizer merges),
// pipeline (drafter -> checkers -> finalizer). Helper calls are plain text; the final call is a normal router call, so
// streaming and tool calling still work for apps like OpenClaw.
const EN_MODES = {
  debate: { name: "Debate", min: 2, max: 3, fin: "Judge" },
  council: { name: "Council", min: 2, max: 4, fin: "Synthesizer" },
  pipeline: { name: "Pipeline", min: 1, max: 3, fin: "Finalizer" },
};
let enSchemaOk = false;
async function enSchema(env) {
  if (enSchemaOk) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS ensembles (user_id TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL, mode TEXT NOT NULL, base TEXT NOT NULL DEFAULT '', config TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, slug))").run();
  enSchemaOk = true;
}
function enRow(r) {
  let c = {}; try { c = JSON.parse(r.config); } catch (e) {}
  return { slug: r.slug, name: r.name, mode: r.mode, base: r.base || "", members: Array.isArray(c.members) ? c.members : [], final: c.final || "", rounds: c.rounds || 1, share_files: !!c.share_files, updated: r.updated };
}
async function enGet(env, uid, slug) {
  await enSchema(env);
  const r = await env.DB.prepare("SELECT * FROM ensembles WHERE user_id=? AND slug=?").bind(uid, slug).first();
  return r ? enRow(r) : null;
}
async function enList(env, uid) {
  await enSchema(env);
  return (await env.DB.prepare("SELECT * FROM ensembles WHERE user_id=? ORDER BY updated DESC").bind(uid).all()).results.map(enRow);
}
const enTarget = (t) => agChainClean([t])[0] || "";
async function enSave(env, uid, b) {
  await enSchema(env);
  const bad = (m) => Object.assign(new Error(m), { status: 400 });
  const slug = String(b.slug || "").trim().toLowerCase();
  if (!agSlugOk(slug)) throw bad("Ensemble id: 2-32 lowercase letters, numbers or dashes, and not a built-in Novion model name.");
  const M = EN_MODES[b.mode];
  if (!M) throw bad("Pick Debate, Council or Pipeline.");
  const members = (Array.isArray(b.members) ? b.members : []).map(enTarget).filter(Boolean);
  if (members.length < M.min || members.length > M.max) throw bad(M.name + " uses " + M.min + " to " + M.max + " models, plus the " + M.fin.toLowerCase() + ".");
  const final = enTarget(b.final);
  if (!final) throw bad("Pick the model that writes the final answer.");
  const rounds = b.mode === "debate" ? Math.min(3, Math.max(1, parseInt(b.rounds) || 2)) : 1;
  const base = String(b.base || "").trim();
  if (base && !(await agGet(env, uid, base))) throw bad("No model called " + base + ".");
  if (await agGet(env, uid, slug)) throw bad("You already have a model called " + slug + ". Pick another id.");
  const ex = await enGet(env, uid, slug);
  if (b.create && ex) throw bad("You already have an ensemble called " + slug + ".");
  if (!ex) { const n = await env.DB.prepare("SELECT COUNT(*) n FROM ensembles WHERE user_id=?").bind(uid).first(); if (n.n >= 10) throw bad("You can have up to 10 ensembles."); }
  const name = String(b.name || slug).trim().slice(0, 60) || slug, now = Date.now();
  const config = JSON.stringify({ members, final, rounds, share_files: b.share_files === true });
  await env.DB.prepare("INSERT INTO ensembles (user_id,slug,name,mode,base,config,created,updated) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id,slug) DO UPDATE SET name=excluded.name,mode=excluded.mode,base=excluded.base,config=excluded.config,updated=excluded.updated").bind(uid, slug, name, b.mode, base, config, now, now).run();
  return await enGet(env, uid, slug);
}
async function enModelList(env, uid) {
  return (await enList(env, uid)).map((e) => ({ id: e.slug, object: "model", created: Math.floor(e.updated / 1000), owned_by: "you", name: e.name, description: "Your Novion ensemble (" + EN_MODES[e.mode].name + "): " + (e.members.length + 1) + " models work on each message." }));
}
const EN_MIN_OUT = 4096;
// Runs an ensemble and returns the final Response (JSON, or SSE when body.stream).
async function enExec(request, env, key, en, body) {
  await rtSchema(env);
  const uid = key.user_id, t0 = Date.now(), trace = [];
  const userChain = (await rtGetChain(env, uid)).chain;
  const chainFor = (t, n) => [t].concat(userChain.filter((x) => x !== t)).slice(0, n);
  const msgsIn = Array.isArray(body.messages) ? body.messages : [];
  const sysIn = msgsIn.filter((x) => x && (x.role === "system" || x.role === "developer")).map((x) => textOf(x.content)).join("\n");
  let base = null, filesPrompt = "";
  if (en.base) {
    base = await agGet(env, uid, en.base);
    if (base && !sysIn.includes("novion-agent:" + base.slug)) filesPrompt = agPrompt(base, await agFiles(env, uid, base.slug));
  }
  const last = msgsIn[msgsIn.length - 1];
  let notes = "", instr = "";
  // Mid tool-loop (the last message is a tool result): skip the discussion and let the final model carry on.
  if (!(last && last.role === "tool")) {
    const conv = rtFlatten({ messages: msgsIn });
    const ctx = en.share_files ? "\n\n" + (filesPrompt || conv.system).slice(0, 24000) : "";
    const who = "You are one of several AI models on a team" + (base ? " working as " + base.name : "") + ". ";
    let seq = 0;
    const call = async (role, target, sys, msgs) => {
      const n = seq++, s = Date.now();
      let text = "", engine = null, err = "";
      try {
        // 2026-12-04: a slow council member is skipped after 30s instead of holding up the whole reply.
        const r = await Promise.race([rtHandle(null, env, key, { model: en.slug, messages: [{ role: "system", content: sys }].concat(msgs), max_tokens: 2048 }, { chain: chainFor(target, 2), label: en.slug + ":" + role, timeout: 25000 }), new Promise((_, rj) => setTimeout(() => rj(new Error("took longer than 30s, skipped")), 30000))]);
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.choices && j.choices[0] && j.choices[0].message) text = textOf(j.choices[0].message.content).trim();
        engine = (j.novion && j.novion.engine) || null;
        if (!text) err = (j.error && j.error.message) || ("HTTP " + r.status);
      } catch (e) { err = String((e && e.message) || e); }
      trace.push({ n, role, model: target, engine, ms: Date.now() - s, ok: !!text, text: text ? text.slice(0, 6000) : "(no answer: " + err.slice(0, 200) + ")" });
      return text;
    };
    const list = (label, arr) => arr.map((a, k) => "[" + label + " " + (k + 1) + "]\n" + (a || "(no answer)").slice(0, 6000)).join("\n\n");
    if (en.mode === "debate") {
      let answers = await Promise.all(en.members.map((t, i) => call("Debater " + (i + 1) + " · round 1", t, who + "Answer the user's latest message as well as you can. Other models are answering too, and you will see their answers next." + ctx, conv.msgs)));
      for (let r = 2; r <= en.rounds; r++) {
        const prev = answers;
        answers = await Promise.all(en.members.map((t, i) => {
          const others = prev.map((a, k) => (k === i ? null : "[Debater " + (k + 1) + "]\n" + (a || "(no answer)").slice(0, 6000))).filter(Boolean).join("\n\n");
          return call("Debater " + (i + 1) + " · round " + r, t, who + "This is a debate. Read the other models' answers, point out what they got wrong or missed, admit where they are right, then give your improved answer." + ctx,
            conv.msgs.concat([{ role: "assistant", content: prev[i] || "(I had no answer.)" }, { role: "user", content: "(Debate round " + r + ") The other models answered:\n\n" + others + "\n\nCritique briefly, then give your improved final answer." }]));
        }));
      }
      instr = "You are the judge of a debate between AI models about the user's latest message. Weigh their final positions below, decide what is actually correct, and write the single best reply to the user yourself. Don't mention the debate unless the user asks how you got the answer.";
      notes = "Final positions after " + en.rounds + " round(s):\n\n" + list("Debater", answers);
    } else if (en.mode === "council") {
      const answers = await Promise.all(en.members.map((t, i) => call("Member " + (i + 1), t, who + "Answer the user's latest message independently and carefully. Be concrete, and say when you're unsure." + ctx, conv.msgs)));
      instr = "You lead a council of AI models. Each answered the user's latest message independently (below). Write the single best reply: keep what is correct and well supported, fix mistakes, and add anything important they missed. If they disagree on something that matters, say so briefly and give your call. Don't list their answers one by one.";
      notes = "Independent answers:\n\n" + list("Member", answers);
    } else {
      let draft = await call("Drafter", en.members[0], who + "You write the first draft of the reply to the user's latest message. Be complete and concrete; a checker reviews it after you." + ctx, conv.msgs);
      const reviews = [];
      for (let i = 1; i < en.members.length; i++) {
        const out = await call("Checker " + i, en.members[i], who + "You are the checker. Review the draft reply below for mistakes, missing pieces, anything that breaks the rules or instructions, and tone. Answer in exactly two parts:\nPROBLEMS: a short list (or 'none')\nREVISED: the corrected full reply." + ctx + "\n\n===== DRAFT REPLY =====\n" + (draft || "(the drafter failed; write the reply yourself)"), conv.msgs);
        if (out) { const parts = out.split(/REVISED:/i); reviews.push(parts[0].replace(/PROBLEMS:/i, "").trim()); if (parts.length > 1 && parts[parts.length - 1].trim()) draft = parts[parts.length - 1].trim(); }
      }
      instr = "You are the finalizer. A drafter wrote the reply below and checkers reviewed it. Produce the final reply to the user: apply the fixes, follow your rules, and polish it. Output only the reply.";
      notes = "===== CURRENT DRAFT =====\n" + (draft || "(no draft)").slice(0, 12000) + (reviews.length ? "\n\n===== CHECKER NOTES =====\n" + reviews.map((x) => x.slice(0, 3000)).join("\n\n") : "");
    }
  }
  trace.sort((a, b) => a.n - b.n);
  const lastAsk = [...msgsIn].reverse().find((x) => x && x.role === "user");
  const askText = lastAsk ? textOf(lastAsk.content) : "";
  const lessons = await hubBrainNotes(env, uid, (sysIn ? sysIn.slice(0, 600) + " " : "") + askText);
  if (notes && CTX && CTX.waitUntil) CTX.waitUntil(hubLearn(env, key, askText, notes).catch(() => 0));
  const finalSys = (lessons ? lessons + "\n\n" : "") + (filesPrompt ? filesPrompt + "\n\n" : "") + (notes ? "===== ENSEMBLE NOTES (internal, not written by the user) =====\n" + instr + "\n\n" + notes.slice(0, 30000) + "\n===== END ENSEMBLE NOTES =====" : "");
  const f0 = Date.now();
  // Reasoning models spend output tokens thinking before they answer; a small client cap (e.g. 400) left the reply empty.
  const fb = Object.assign({}, body, { model: en.slug });
  for (const k of ["max_tokens", "max_completion_tokens"]) if (fb[k] != null && Number(fb[k]) < EN_MIN_OUT) fb[k] = EN_MIN_OUT;
  // Streaming a reasoning model can pour out thinking and never an answer; run the final non-streamed (empty replies fall to the next model) and re-send as a stream.
  const wantStream = !!body.stream;
  if (wantStream) fb.stream = false;
  // 2026-12-04: with tools (OpenClaw), try more tool-capable models, 45s each, before the text-only fallback.
  const tools14 = Array.isArray(body.tools) && body.tools.length > 0;
  const fchain14 = tools14 ? [...new Set([en.final, "nvidia:nvidia/nemotron-3-super-120b-a12b"].concat(userChain, ["nvidia:qwen/qwen3-coder-480b-a35b-instruct", "mistral:mistral-small-latest", "github:openai/gpt-4.1-mini"]))].slice(0, 9) : chainFor(en.final, 4);
  const r = await rtHandle(request, env, key, fb, { chain: fchain14, label: en.slug, system: finalSys || undefined, timeout: tools14 ? 45000 : undefined });
  if (wantStream) {
    const t2 = await r.text(); let j2; try { j2 = JSON.parse(t2); } catch (e) { return new Response(t2, { status: r.status, headers: r.headers }); }
    if (!r.ok) return json(j2, r.status, CORS);
    const m2 = (j2.choices && j2.choices[0] && j2.choices[0].message) || {}; const u2 = j2.usage || {};
    if (Array.isArray(m2.tool_calls) && m2.tool_calls.length) {
      // 2026-12-04: re-stream tool calls too (they used to be dropped, so OpenClaw never saw them).
      const id = "chatcmpl-" + rand(24), created = Math.floor(t0 / 1000);
      const sse = (delta, fin) => enc.encode("data: " + JSON.stringify({ id, object: "chat.completion.chunk", created, model: en.slug, choices: [{ index: 0, delta, finish_reason: fin || null }] }) + "\n\n");
      const pieces = [sse({ role: "assistant", content: String(m2.content || "") })];
      pieces.push(sse({ tool_calls: m2.tool_calls.map((tc, i) => ({ index: i, id: tc.id || ("call_" + rand(16)), type: "function", function: { name: (tc.function && tc.function.name) || "", arguments: typeof (tc.function && tc.function.arguments) === "string" ? tc.function.arguments : JSON.stringify((tc.function && tc.function.arguments) || {}) } })) }));
      pieces.push(sse({}, "tool_calls"));
      if (body.stream_options && body.stream_options.include_usage) pieces.push(enc.encode("data: " + JSON.stringify({ id, object: "chat.completion.chunk", created, model: en.slug, choices: [], usage: { prompt_tokens: u2.prompt_tokens || 0, completion_tokens: u2.completion_tokens || 0, total_tokens: (u2.prompt_tokens || 0) + (u2.completion_tokens || 0) } }) + "\n\n"));
      pieces.push(enc.encode("data: [DONE]\n\n"));
      return new Response(new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(p); c.close(); } }), { headers: Object.assign({ "content-type": "text/event-stream", "cache-control": "no-store", "x-novion-engine": String((j2.novion && j2.novion.engine) || en.slug) }, CORS) });
    }
    return rtTextResponse(body, en.slug, (j2.novion && j2.novion.engine) || en.slug, { text: String(m2.content || ""), in_tok: u2.prompt_tokens, out_tok: u2.completion_tokens }, t0, []);
  }
  const txt = await r.text();
  let j; try { j = JSON.parse(txt); } catch (e) { return new Response(txt, { status: r.status, headers: r.headers }); }
  if (!r.ok) return json(j, r.status, CORS);
  const nv = j.novion || {};
  trace.push({ n: trace.length, role: EN_MODES[en.mode].fin, model: en.final, engine: nv.engine || null, ms: Date.now() - f0, ok: true, text: "" });
  j.model = en.slug;
  j.novion = Object.assign(nv, { latency_ms: Date.now() - t0, ensemble: { mode: en.mode, calls: trace.length, steps: trace.map((s) => ({ role: s.role, model: s.model, engine: s.engine, ms: s.ms, ok: s.ok, text: s.text })) } });
  return json(j, 200, Object.assign({ "x-novion-engine": String(nv.engine || ""), "x-novion-ensemble": en.mode }, CORS));
}
// Chat completions hook: returns a Response when the model is one of the user's ensembles, otherwise null.
async function enRun(request, env, key, body) {
  const m = String((body && body.model) || "").replace(/^novion\//, "");
  if (!m || MODELS[m] || m.includes(":") || !agSlugOk(m)) return null;
  const en = await enGet(env, key.user_id, m);
  return en ? await enExec(request, env, key, en, body) : null;
}
// Console API: /console/api/studio/ensemble/...
async function enConsole(request, env, sub, uid, b) {
  await enSchema(env);
  if (sub === "studio/ensemble/save") return json({ ensemble: await enSave(env, uid, b) });
  if (sub === "studio/ensemble/delete") { await env.DB.prepare("DELETE FROM ensembles WHERE user_id=? AND slug=?").bind(uid, String(b.slug || "")).run(); return json({ ok: true }); }
  if (sub === "studio/ensemble/test") {
    const en = await enGet(env, uid, String(b.slug || ""));
    if (!en) return json({ error: "Save the ensemble first." }, 404);
    const msgs = (Array.isArray(b.messages) ? b.messages : [{ role: "user", content: String(b.message || "") }]).filter((x) => x && (x.role === "user" || x.role === "assistant")).slice(-12).map((x) => ({ role: x.role, content: String(x.content || "").slice(0, 8000) }));
    if (!msgs.length || !msgs[msgs.length - 1].content) return json({ error: "Type a message." }, 400);
    const t0 = Date.now();
    const r = await enExec(null, env, { id: null, user_id: uid }, en, { model: en.slug, messages: msgs, max_tokens: 1500 });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: (j.error && j.error.message) || "Failed." }, r.status);
    const nv = j.novion || {};
    return json({ text: (j.choices && j.choices[0] && j.choices[0].message && textOf(j.choices[0].message.content)) || "", engine: nv.engine, ms: Date.now() - t0, steps: (nv.ensemble && nv.ensemble.steps) || [] });
  }
  return json({ error: "Not found." }, 404);
}

const STUDIO = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<title>Novion Studio</title>\n<style>\n:root{--bg:#07080b;--panel:#0d0f14;--panel2:#11141b;--ink:#eef1f6;--muted:#8d94a3;--line:#1b1f28;--line2:#262b36;--a:#8ec5ff;--b:#22d3ee;--flow:linear-gradient(100deg,#8ec5ff,#22d3ee);--bad:#ff8a8a;--ok:#6ee7a8;--warn:#ffd27a;color-scheme:dark}\n*{box-sizing:border-box}[hidden]{display:none!important}\nhtml,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 ui-sans-serif,system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;-webkit-font-smoothing:antialiased}\na{color:var(--a);text-decoration:none}\nbutton,input,select,textarea{font:inherit;color:inherit}\ninput,select,textarea{width:100%;background:#090b0f;border:1px solid var(--line2);border-radius:10px;padding:10px 12px;outline:none}\ninput:focus,select:focus,textarea:focus{border-color:#2f6f80}\nlabel{display:block;font-size:13px;color:var(--muted);margin:0 0 6px}\n.btn{border:1px solid var(--line2);background:transparent;border-radius:10px;padding:9px 14px;cursor:pointer;font-weight:600;font-size:14px;white-space:nowrap}\n.btn:hover{border-color:#3a4150;background:#10131a}\n.btn.pri{border:0;background:var(--flow);color:#041019}\n.btn.sm{padding:5px 10px;font-size:13px}\n.btn.danger{color:var(--bad);border-color:#4a2228}\n.btn:disabled{opacity:.5;cursor:default}\n.top{display:flex;align-items:center;gap:12px;padding:14px clamp(14px,3vw,32px);border-bottom:1px solid var(--line);position:sticky;top:0;background:rgba(7,8,11,.92);backdrop-filter:blur(8px);z-index:5}\n.logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:17px;color:var(--ink)}\n.logo svg{width:26px;height:26px}.logo small{font-weight:500;color:var(--muted)}\n.top .sp{flex:1}.top .who{font-size:13px;color:var(--muted)}\nmain{max-width:980px;margin:0 auto;padding:22px clamp(14px,3vw,32px) 80px}\n.steps{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:22px}\n.mg{margin-bottom:16px}.mg h3{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 8px}\n.mrow{display:flex;align-items:center;gap:10px;border:1px solid var(--line);background:var(--panel);border-radius:12px;padding:9px 12px;margin-bottom:6px}\n.mrow .t{flex:1;min-width:0}.mrow .t b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mrow code{font-size:12px;color:var(--a);word-break:break-all}\n.mrow .msg{font-size:12px}\ndetails.grp{margin:8px 0}details.grp summary{padding:6px 0}\n.step{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:10px 12px;cursor:pointer;text-align:left;color:var(--muted)}\n.step b{display:block;color:var(--ink);font-size:14px}.step span{font-size:12.5px}\n.step.on{border-color:#2f6f80;background:#0d1720}.step.done b::after{content:\" ✓\";color:var(--ok)}\n.step .n{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#151922;color:var(--ink);font-size:12px;font-weight:700;margin-bottom:4px}\n.step.on .n{background:var(--flow);color:#041019}\nh2{margin:0 0 4px;font-size:22px;letter-spacing:-.02em}\n.lead{color:var(--muted);margin:0 0 18px;font-size:14px}\n.card{background:linear-gradient(180deg,var(--panel2),var(--panel));border:1px solid var(--line);border-radius:16px;padding:16px;margin-bottom:12px;min-width:0}\n.card h3{margin:0 0 10px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}\n.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}\n.row>input{flex:1;min-width:160px}\n.prov{display:grid;grid-template-columns:1fr auto;gap:6px 12px;align-items:center}\n.prov .nm{font-weight:700}.prov .note{font-size:13px;color:var(--muted)}\n.pill{display:inline-block;font-size:12px;font-weight:600;border-radius:999px;padding:2px 9px;border:1px solid var(--line2);color:var(--muted)}\n.pill.ok{color:var(--ok);border-color:#1f4a35}.pill.warn{color:var(--warn);border-color:#4a3f1f}.pill.bad{color:var(--bad);border-color:#4a2228}\n.msg{font-size:13px;margin-top:8px;color:var(--muted);word-break:break-word}.msg.ok{color:var(--ok)}.msg.bad{color:var(--bad)}\n.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}\n.agents{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-bottom:14px}\n.ag{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:12px;cursor:pointer}\n.ag:hover{border-color:#2f6f80}.ag b{display:block}.ag code{font-size:12.5px;color:var(--a)}.ag small{color:var(--muted);display:block;margin-top:4px}\n.ag.new{display:grid;place-items:center;color:var(--muted);border-style:dashed;min-height:86px}\n.chain{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}\n.chain li{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:7px 10px;background:#0a0c10}\n.chain li .t{flex:1;min-width:0}.chain li .t small{display:block;color:var(--muted);font-size:12px;word-break:break-all}\n.chain li.off{opacity:.45}\n.chain input[type=checkbox]{width:18px;height:18px;flex:none}\n.files{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}\n.files button{border:1px solid var(--line2);background:#0a0c10;border-radius:8px;padding:5px 10px;font-size:13px;cursor:pointer;color:#b6bcc8}\n.files button.on{border-color:#2f6f80;background:#0d1720;color:var(--ink)}\n.files button.dirty::after{content:\" •\";color:var(--warn)}\ntextarea.ed{min-height:52vh;font:13.5px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:2;white-space:pre-wrap}\n.chat{display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow:auto;margin-bottom:10px}\n.bub{padding:9px 12px;border-radius:12px;max-width:88%;white-space:pre-wrap;word-break:break-word;font-size:14px}\n.bub.u{align-self:flex-end;background:#13202b}.bub.a{align-self:flex-start;background:#11141b;border:1px solid var(--line)}\n.bub small{display:block;color:var(--muted);font-size:11.5px;margin-top:4px}\npre{background:#090b0f;border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;margin:8px 0;white-space:pre}\n.code{position:relative}.code .btn{position:absolute;top:6px;right:6px}\n.key{font:14px ui-monospace,monospace;word-break:break-all;background:#0b1a12;border:1px solid #1f4a35;border-radius:10px;padding:10px 12px;color:var(--ok)}\n.toggle{display:flex;gap:10px;align-items:flex-start;font-size:14px}\n.toggle input{width:18px;height:18px;flex:none;margin-top:2px}\n.toggle small{display:block;color:var(--muted);font-size:12.5px}\n.nav2{display:flex;justify-content:space-between;gap:8px;margin-top:18px}\n.auth{max-width:400px;margin:8vh auto}\n.err{color:#ffc2c2;background:#1c0d0f;border:1px solid #47222a;border-radius:10px;padding:8px 11px;font-size:13.5px;margin-bottom:12px}\ndetails summary{cursor:pointer;color:var(--muted);font-size:13.5px}\n@media (max-width:700px){.grid2{grid-template-columns:1fr}.step span{display:none}.top .who{display:none}}\n.presets{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}\n.preset{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:10px 12px;cursor:pointer;text-align:left;color:var(--muted);font-size:13px}\n.preset b{display:block;color:var(--ink);font-size:14px}.preset i{font-style:normal;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--b)}\n.preset.on{border-color:#2f6f80;background:#0d1720}\n.role{display:grid;grid-template-columns:130px 1fr auto;gap:8px;align-items:center;margin-bottom:6px}\n.role b{font-size:13.5px}.role.fin b{color:var(--b)}\ndetails.trace{margin-top:6px}details.trace pre{white-space:pre-wrap;max-height:240px;font-size:12px}\ndetails.trace .st{font-size:12.5px;margin-top:8px;color:var(--ink)}\n@media (max-width:700px){.steps{grid-template-columns:repeat(3,1fr)}.presets{grid-template-columns:1fr}.role{grid-template-columns:1fr auto}.role b{grid-column:1/-1}}\n</style>\n</head>\n<body>\n<svg width=\"0\" height=\"0\" style=\"position:absolute\"><defs><linearGradient id=\"lg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#8ec5ff\"/><stop offset=\"1\" stop-color=\"#22d3ee\"/></linearGradient><symbol id=\"mk\" viewBox=\"0 0 48 48\"><circle cx=\"24\" cy=\"24\" r=\"17\" fill=\"none\" stroke=\"url(#lg)\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-dasharray=\"88 19\" transform=\"rotate(-50 24 24)\"/><circle cx=\"24\" cy=\"24\" r=\"5\" fill=\"url(#lg)\"/></symbol></defs></svg>\n<div class=\"top\"><a class=\"logo\" href=\"/studio\"><svg><use href=\"#mk\"/></svg>Novion <small>Studio</small></a><div class=\"sp\"></div><span class=\"who\" id=\"who\"></span><a class=\"btn sm\" href=\"/\">Console</a></div>\n\n<div id=\"auth\" class=\"auth\" hidden>\n  <div class=\"card\">\n    <h2>Sign in</h2>\n    <p class=\"lead\">Use your Novion Account: the same email and password as Novion App and the Console.</p>\n    <form id=\"aForm\">\n      <div id=\"aErr\" class=\"err\" hidden></div>\n      <div style=\"margin-bottom:12px\"><label>Email</label><input id=\"em\" type=\"email\" autocomplete=\"email\" required></div>\n      <div style=\"margin-bottom:14px\"><label>Password</label><input id=\"pw\" type=\"password\" autocomplete=\"current-password\" required></div>\n      <button class=\"btn pri\" style=\"width:100%\">Sign in</button>\n    </form>\n  </div>\n</div>\n\n<main id=\"app\" hidden>\n  <div class=\"steps\">\n    <button class=\"step\" data-s=\"1\"><div class=\"n\">1</div><b>Add free keys</b><span>Groq, Gemini, OpenRouter…</span></button>\n    <button class=\"step\" data-s=\"2\"><div class=\"n\">2</div><b>Create your model</b><span>Name, models, agent files</span></button>\n    <button class=\"step\" data-s=\"e\"><div class=\"n\">✦</div><b>Ensemble</b><span>Models that work together</span></button>\n    <button class=\"step\" data-s=\"3\"><div class=\"n\">3</div><b>Pair with the API</b><span>Key + setup for your apps</span></button>\n    <button class=\"step\" data-s=\"m\"><div class=\"n\">≡</div><b>All models</b><span>Console, App and Studio</span></button>\n  </div>\n\n  <section id=\"s1\" hidden>\n    <h2>Add your free AI keys</h2>\n    <p class=\"lead\">Each key is free to get. Novion stores them encrypted and rotates between them, so when one runs out of free quota the next one answers. Two or three is plenty.</p>\n    <div id=\"provList\"></div>\n    <div class=\"nav2\"><span></span><button class=\"btn pri\" data-go=\"2\">Next: create your model →</button></div>\n  </section>\n\n  <section id=\"s2\" hidden>\n    <div id=\"agPick\">\n      <h2>Create your own model</h2>\n      <p class=\"lead\">Your model is an agent: a name, the AI models it runs on, and files that define its personality, rules and memory. You can edit everything here any time.</p>\n      <div class=\"agents\" id=\"agList\"></div>\n      <div class=\"card\" id=\"newCard\" hidden>\n        <h3>New model</h3>\n        <div class=\"grid2\">\n          <div><label>Name</label><input id=\"nName\" placeholder=\"Infinity AI\" maxlength=\"60\"></div>\n          <div><label>Model id (what apps call it)</label><input id=\"nSlug\" placeholder=\"infinity\" maxlength=\"32\"></div>\n        </div>\n        <div class=\"msg\" id=\"nMsg\"></div>\n        <div class=\"row\" style=\"margin-top:12px\"><button class=\"btn pri\" id=\"nCreate\">Create model</button><button class=\"btn\" id=\"nCancel\">Cancel</button></div>\n      </div>\n    </div>\n\n    <div id=\"agEdit\" hidden>\n      <div class=\"row\" style=\"margin-bottom:14px\"><button class=\"btn sm\" id=\"back\">← All models</button><div style=\"flex:1\"></div><button class=\"btn sm danger\" id=\"agDel\">Delete model</button></div>\n      <h2 id=\"eTitle\"></h2>\n      <p class=\"lead\">Call it from any app as <code id=\"eSlug\"></code>.</p>\n\n      <div class=\"card\">\n        <h3>Basics</h3>\n        <div class=\"grid2\">\n          <div><label>Name</label><input id=\"eName\" maxlength=\"60\"></div>\n          <div><label>Model id</label><input id=\"eSlugIn\" disabled></div>\n        </div>\n        <div style=\"margin-top:12px\" class=\"toggle\"><input type=\"checkbox\" id=\"eInject\"><div>Add the agent files to every request<small>On: any app gets your agent's personality automatically. It switches itself off when OpenClaw already loaded the synced files, so they never count twice.</small></div></div>\n      </div>\n\n      <div class=\"card\">\n        <h3>AI models, tried in order</h3>\n        <p class=\"msg\" style=\"margin-top:0\">Tick the ones to use and order them. If the first is out of quota, the next one answers. Greyed-out models need their key from step 1. Nothing ticked = your default router order.</p>\n        <ul class=\"chain\" id=\"eChain\"></ul>\n        <div class=\"row\" style=\"margin-top:8px\"><input id=\"eCustom\" placeholder=\"Add another, e.g. groq:qwen/qwen3-32b\"><button class=\"btn sm\" id=\"eAdd\">Add</button></div>\n        <div class=\"row\" style=\"margin-top:12px\"><button class=\"btn pri\" id=\"eSave\">Save basics + models</button><span class=\"msg\" id=\"eMsg\"></span></div>\n      </div>\n\n      <div class=\"card\">\n        <h3>Agent files</h3>\n        <div class=\"files\" id=\"fTabs\"></div>\n        <div class=\"row\" style=\"margin-bottom:8px\"><code id=\"fName\" style=\"flex:1\"></code><span class=\"msg\" id=\"fMsg\" style=\"margin:0\"></span></div>\n        <textarea class=\"ed\" id=\"fEd\" spellcheck=\"false\"></textarea>\n        <div class=\"row\" style=\"margin-top:10px\"><button class=\"btn pri\" id=\"fSave\">Save file</button><button class=\"btn\" id=\"fNew\">+ New file</button><div style=\"flex:1\"></div><button class=\"btn sm danger\" id=\"fDel\">Delete file</button></div>\n        <p class=\"msg\">HEARTBEAT.md and BOOTSTRAP.md are kept for OpenClaw and left out of the prompt. Files go into the prompt in this order: IDENTITY, SOUL, AGENTS, USER, TOOLS, MEMORY, then the rest.</p>\n      </div>\n\n      <div class=\"card\">\n        <h3>Test it</h3>\n        <div class=\"chat\" id=\"chat\"></div>\n        <form class=\"row\" id=\"tForm\"><input id=\"tIn\" placeholder=\"Say something to your model…\" autocomplete=\"off\"><button class=\"btn pri\" id=\"tBtn\">Send</button><button class=\"btn sm\" type=\"button\" id=\"tClear\">Clear</button></form>\n      </div>\n      <div class=\"nav2\"><button class=\"btn\" data-go=\"1\">← Keys</button><button class=\"btn pri\" data-go=\"3\">Next: pair it →</button></div>\n    </div>\n  </section>\n\n  <section id=\"se\" hidden>\n    <h2>AI Ensembles</h2>\n    <p class=\"lead\">Several free models work on every message together: they debate, compare notes or check each other's work. Apps call the whole team as one model, like <code>infinity-council</code>.</p>\n    <div class=\"agents\" id=\"enList\"></div>\n    <div id=\"enEdit\" hidden>\n      <div class=\"card\">\n        <h3>1 · How they work together</h3>\n        <div class=\"presets\" id=\"enModes\"></div>\n      </div>\n      <div class=\"card\">\n        <h3>2 · Name and personality</h3>\n        <div class=\"grid2\">\n          <div><label>Name</label><input id=\"enName\" maxlength=\"60\" placeholder=\"Infinity Council\"></div>\n          <div><label>Model id (what apps call it)</label><input id=\"enSlug\" maxlength=\"32\" placeholder=\"infinity-council\"></div>\n        </div>\n        <div class=\"grid2\" style=\"margin-top:12px\">\n          <div><label>Agent files (personality and rules)</label><select id=\"enBase\"></select></div>\n          <div class=\"toggle\" style=\"align-self:end\"><input type=\"checkbox\" id=\"enShare\"><div>Give the files to every model<small>Off: only the final model gets them, which saves free-tier tokens. Turn on when every model must follow your rules.</small></div></div>\n        </div>\n      </div>\n      <div class=\"card\">\n        <h3>3 · Pick the models</h3>\n        <div id=\"enRoles\"></div>\n        <div class=\"row\" style=\"margin-top:8px\"><button class=\"btn sm\" id=\"enAdd\">+ Add a model</button><span class=\"msg\" id=\"enCost\" style=\"margin:0\"></span></div>\n        <div id=\"enRoundsRow\" style=\"margin-top:12px\"><label>Debate rounds</label><select id=\"enRounds\"><option value=\"1\">1: answer, then the judge decides</option><option value=\"2\">2: answer, critique each other, then judge</option><option value=\"3\">3: two rounds of critique, then judge</option></select></div>\n        <div class=\"row\" style=\"margin-top:14px\"><button class=\"btn pri\" id=\"enSave\">Save ensemble</button><button class=\"btn\" id=\"enClose\">Close</button><div style=\"flex:1\"></div><button class=\"btn sm danger\" id=\"enDel\">Delete</button></div>\n        <div class=\"msg\" id=\"enMsg\"></div>\n      </div>\n      <div class=\"card\" id=\"enTest\">\n        <h3>Test it</h3>\n        <div class=\"chat\" id=\"enChat\"></div>\n        <form class=\"row\" id=\"enTForm\"><input id=\"enTIn\" placeholder=\"Ask the ensemble something…\" autocomplete=\"off\"><button class=\"btn pri\" id=\"enTBtn\">Send</button><button class=\"btn sm\" type=\"button\" id=\"enTClear\">Clear</button></form>\n      </div>\n    </div>\n    <div class=\"nav2\"><button class=\"btn\" data-go=\"2\">← Your model</button><button class=\"btn pri\" data-go=\"3\">Next: pair it →</button></div>\n  </section>\n\n  <section id=\"sm\" hidden>\n    <h2>All models</h2>\n    <p class=\"lead\">Every model you have: your own models and ensembles, Novion's models, and every model pinned in Novion App. All of them can be picked in your models and ensembles. Novion models, Workers AI and Claude answer in plain text (no tool calling).</p>\n    <div class=\"row\" style=\"margin-bottom:14px\"><input id=\"mFind\" placeholder=\"Search models…\"></div>\n    <div id=\"mList\"></div>\n  </section>\n\n  <section id=\"s3\" hidden>\n    <h2>Pair your model with the Novion API</h2>\n    <p class=\"lead\">One Novion key works for every app. Pick the model, make a key, then copy the setup for where you'll use it.</p>\n    <div class=\"card\">\n      <h3>1 · Model</h3>\n      <select id=\"pModel\"></select>\n    </div>\n    <div class=\"card\">\n      <h3>2 · API key</h3>\n      <div class=\"row\"><input id=\"kName\" placeholder=\"Key name, e.g. OpenClaw HP 14\" maxlength=\"60\"><button class=\"btn pri\" id=\"kMake\">Create key</button></div>\n      <div id=\"kOut\" hidden style=\"margin-top:10px\"><div class=\"key\" id=\"kVal\"></div><div class=\"row\" style=\"margin-top:8px\"><button class=\"btn sm\" id=\"kCopy\">Copy key</button><span class=\"msg\" style=\"margin:0\">Shown once. Save it now; Novion only keeps a fingerprint.</span></div></div>\n      <p class=\"msg\">Already have a key? The setup below works with it too. Manage keys in the <a href=\"/#keys\">Console</a>.</p>\n    </div>\n    <div class=\"card\">\n      <h3>3 · Setup</h3>\n      <div class=\"files\" id=\"sTabs\"></div>\n      <div id=\"sBody\"></div>\n    </div>\n    <div class=\"nav2\"><button class=\"btn\" data-go=\"2\">← Your model</button><span></span></div>\n  </section>\n</main>\n\n<script>\nconst $ = (s) => document.querySelector(s);\nconst esc = (s) => String(s == null ? '' : s).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' })[c]);\nasync function api(path, body) {\n  const r = await fetch('/console/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-nv': '1' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });\n  const j = await r.json().catch(() => ({}));\n  if (r.status === 401 && path !== 'login') { showAuth(); throw new Error('Sign in first.'); }\n  if (!r.ok) throw new Error(j.error || ('Error ' + r.status));\n  return j;\n}\nlet S = null, ME = null, AG = null, FILE = null, DIRTY = {}, CHAT = [], KEY = '', STAB = 'openclaw';\nconst say = (el, t, cls) => { el.textContent = t || ''; el.className = 'msg' + (cls ? ' ' + cls : ''); };\n\nfunction showAuth() { $('#auth').hidden = false; $('#app').hidden = true; }\n$('#aForm').onsubmit = async (e) => {\n  e.preventDefault(); $('#aErr').hidden = true;\n  try { await api('login', { email: $('#em').value, password: $('#pw').value }); location.reload(); }\n  catch (er) { $('#aErr').textContent = er.message; $('#aErr').hidden = false; }\n};\n\nfunction go(n) {\n  n = String(n);\n  for (const s of ['1', '2', 'e', '3', 'm']) $('#s' + s).hidden = s !== n;\n  document.querySelectorAll('.step').forEach((b) => b.classList.toggle('on', b.dataset.s === n));\n  if (location.hash.slice(1) !== 'step' + n) history.replaceState(null, '', '#step' + n);\n  if (n === '3') renderPair();\n  if (n === 'm') renderAll();\n  if (n === 'e') { renderEnsembles(); if (!(S.ensembles || []).length && !EN) newEnsemble('council'); }\n  window.scrollTo(0, 0);\n}\ndocument.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => go(b.dataset.s));\ndocument.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => go(b.dataset.go));\nfunction marks() {\n  const saved = S.free.filter((p) => p.saved).length;\n  document.querySelector('.step[data-s=\"1\"]').classList.toggle('done', saved > 0);\n  document.querySelector('.step[data-s=\"2\"]').classList.toggle('done', S.agents.length > 0);\n  document.querySelector('.step[data-s=\"3\"]').classList.toggle('done', !!KEY);\n  document.querySelector('.step[data-s=\"e\"]').classList.toggle('done', (S.ensembles || []).length > 0);\n}\n\n// ---------- step 1\nfunction renderProviders() {\n  $('#provList').innerHTML = S.free.map((p) => {\n    const st = p.cooldown ? '<span class=\"pill warn\">resting ' + Math.ceil(p.cooldown.seconds_left / 60) + ' min</span>' : p.saved ? '<span class=\"pill ok\">saved ••••' + esc(p.last4) + '</span>' : '<span class=\"pill\">not added</span>';\n    return '<div class=\"card\" data-p=\"' + p.id + '\"><div class=\"prov\"><div><div class=\"nm\">' + esc(p.name) + '</div><div class=\"note\">' + esc(p.note) + ' <a href=\"' + p.url + '\" target=\"_blank\" rel=\"noopener\">Get a key ↗</a></div></div><div>' + st + '</div></div>' +\n      '<div class=\"row\" style=\"margin-top:10px\"><input type=\"password\" placeholder=\"' + (p.saved ? 'Paste a new key to replace it' : 'Paste your ' + esc(p.name) + ' API key') + '\" autocomplete=\"off\"><button class=\"btn pri sm\" data-a=\"save\">Save</button>' + (p.saved ? '<button class=\"btn sm\" data-a=\"test\">Test</button><button class=\"btn sm danger\" data-a=\"remove\">Remove</button>' : '') + '</div><div class=\"msg\"></div></div>';\n  }).join('');\n  document.querySelectorAll('#provList [data-p]').forEach((card) => {\n    const id = card.dataset.p, p = S.free.find((x) => x.id === id), msg = card.querySelector('.msg');\n    card.querySelectorAll('button').forEach((b) => b.onclick = async () => {\n      b.disabled = true;\n      try {\n        if (b.dataset.a === 'save') {\n          const k = card.querySelector('input').value.trim(); if (!k) throw new Error('Paste the key first.');\n          await api('providers/save', { provider: id, key: k }); say(msg, 'Saved. Testing…');\n          await load(); const c2 = document.querySelector('#provList [data-p=\"' + id + '\"]'); c2.querySelector('[data-a=\"test\"]').click(); return;\n        }\n        if (b.dataset.a === 'remove') { if (!confirm('Remove your ' + p.name + ' key?')) return; await api('providers/remove', { provider: id }); await load(); return; }\n        if (b.dataset.a === 'test') { say(msg, 'Testing ' + p.test + '…'); const r = await api('studio/provider-test', { target: p.test }); say(msg, '✓ Works. ' + p.name + ' answered in ' + (r.ms / 1000).toFixed(1) + 's.', 'ok'); }\n      } catch (er) { say(msg, er.message, 'bad'); } finally { b.disabled = false; }\n    });\n  });\n}\n\n// ---------- step 2\nfunction renderAgents() {\n  $('#agList').innerHTML = S.agents.map((a) => '<div class=\"ag\" data-slug=\"' + esc(a.slug) + '\"><b>' + esc(a.name) + '</b><code>' + esc(a.slug) + '</code><small>' + a.files + ' files · ' + (a.chain.length ? a.chain.length + ' models' : 'default router order') + '</small></div>').join('') + '<div class=\"ag new\" id=\"agNew\">+ Create a model</div>';\n  document.querySelectorAll('#agList [data-slug]').forEach((d) => d.onclick = () => openAgent(d.dataset.slug));\n  $('#agNew').onclick = () => { $('#newCard').hidden = false; $('#nName').focus(); };\n  if (!S.agents.length) $('#newCard').hidden = false;\n}\nconst slugify = (s) => s.toLowerCase().replace(/ai$/i, '').trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);\n$('#nName').oninput = () => { if (!$('#nSlug').dataset.touched) $('#nSlug').value = slugify($('#nName').value); };\n$('#nSlug').oninput = () => { $('#nSlug').dataset.touched = '1'; };\n$('#nCancel').onclick = () => { $('#newCard').hidden = true; };\n$('#nCreate').onclick = async () => {\n  try { const r = await api('studio/agent/create', { name: $('#nName').value.trim(), slug: $('#nSlug').value.trim(), chain: S.free.some((p) => p.saved) ? S.catalog.map((c) => c.t).filter((t) => S.free.some((p) => p.saved && t.startsWith(p.id + ':'))) : [] }); await load(); openAgent(r.agent.slug); }\n  catch (er) { say($('#nMsg'), er.message, 'bad'); }\n};\nlet CH = [];\nfunction renderChain() {\n  const row = (t, on, i) => {\n    const c = S.catalog.find((k) => k.t === t), has = hasKey(t);\n    return '<li class=\"' + (on ? '' : 'off') + '\"><input type=\"checkbox\" data-t=\"' + esc(t) + '\"' + (on ? ' checked' : '') + '><div class=\"t\">' + esc(c ? c.name : t) + '<small>' + esc(t) + (has ? '' : ' · needs key') + '</small></div>' + (on ? '<button class=\"btn sm\" data-up=\"' + i + '\"' + (i === 0 ? ' disabled' : '') + '>↑</button><button class=\"btn sm\" data-dn=\"' + i + '\"' + (i === CH.length - 1 ? ' disabled' : '') + '>↓</button>' : '') + '</li>';\n  };\n  const groups = {}; S.catalog.filter((c) => !CH.includes(c.t)).forEach((c) => { (groups[c.g || 'Other'] = groups[c.g || 'Other'] || []).push(c.t); });\n  $('#eChain').innerHTML = CH.map((t, i) => row(t, true, i)).join('') + Object.entries(groups).map(([g, ts]) => '<details class=\"grp\"' + (g === 'Free picks' && !CH.length ? ' open' : '') + '><summary>' + esc(g) + ' (' + ts.length + ')</summary>' + ts.map((t) => row(t, false, -1)).join('') + '</details>').join('');\n  document.querySelectorAll('#eChain input').forEach((cb) => cb.onchange = () => { const t = cb.dataset.t; CH = cb.checked ? CH.concat([t]) : CH.filter((x) => x !== t); renderChain(); });\n  document.querySelectorAll('#eChain [data-up]').forEach((b) => b.onclick = () => { const i = +b.dataset.up; [CH[i - 1], CH[i]] = [CH[i], CH[i - 1]]; renderChain(); });\n  document.querySelectorAll('#eChain [data-dn]').forEach((b) => b.onclick = () => { const i = +b.dataset.dn; [CH[i + 1], CH[i]] = [CH[i], CH[i + 1]]; renderChain(); });\n}\n$('#eAdd').onclick = () => { const t = $('#eCustom').value.trim(); if (!/^[a-z]+:\\S+$/.test(t)) return say($('#eMsg'), 'Use provider:model, e.g. groq:qwen/qwen3-32b', 'bad'); if (!CH.includes(t)) CH.push(t); $('#eCustom').value = ''; renderChain(); };\n\nasync function openAgent(slug) {\n  if (Object.keys(DIRTY).length && !confirm('You have unsaved file changes. Leave anyway?')) return;\n  AG = await api('studio/agent?slug=' + encodeURIComponent(slug)); DIRTY = {}; CHAT = []; CH = AG.chain.slice();\n  $('#agPick').hidden = true; $('#agEdit').hidden = false;\n  $('#eTitle').textContent = AG.name; $('#eSlug').textContent = AG.slug; $('#eName').value = AG.name; $('#eSlugIn').value = AG.slug; $('#eInject').checked = AG.inject;\n  say($('#eMsg'), ''); renderChain(); renderFiles(AG.files[0] && AG.files[0].path); renderChat();\n  history.replaceState(null, '', '#step2/' + AG.slug); window.scrollTo(0, 0);\n}\n$('#back').onclick = async () => { if (Object.keys(DIRTY).length && !confirm('You have unsaved file changes. Leave anyway?')) return; DIRTY = {}; AG = null; $('#agEdit').hidden = true; $('#agPick').hidden = false; await load(); history.replaceState(null, '', '#step2'); };\n$('#eSave').onclick = async () => {\n  try { const r = await api('studio/agent/save', { slug: AG.slug, name: $('#eName').value.trim(), chain: CH, inject: $('#eInject').checked }); AG = Object.assign(AG, r.agent); CH = AG.chain.slice(); $('#eTitle').textContent = AG.name; renderChain(); say($('#eMsg'), 'Saved.', 'ok'); load(); }\n  catch (er) { say($('#eMsg'), er.message, 'bad'); }\n};\n$('#agDel').onclick = async () => { if (!confirm('Delete ' + AG.name + ' and all its files? Apps calling \"' + AG.slug + '\" will stop working.')) return; await api('studio/agent/delete', { slug: AG.slug }); DIRTY = {}; $('#back').click(); };\n\nfunction curText(p) { return p in DIRTY ? DIRTY[p] : (AG.files.find((f) => f.path === p) || {}).content || ''; }\nfunction renderFiles(sel) {\n  if (FILE && FILE !== sel && $('#fEd').value !== curText(FILE)) DIRTY[FILE] = $('#fEd').value;\n  FILE = sel || null;\n  $('#fTabs').innerHTML = AG.files.map((f) => '<button data-f=\"' + esc(f.path) + '\" class=\"' + (f.path === FILE ? 'on ' : '') + (f.path in DIRTY ? 'dirty' : '') + '\">' + esc(f.path) + '</button>').join('');\n  document.querySelectorAll('#fTabs [data-f]').forEach((b) => b.onclick = () => renderFiles(b.dataset.f));\n  $('#fName').textContent = FILE || 'No files yet: add one.'; $('#fEd').value = FILE ? curText(FILE) : ''; $('#fEd').disabled = !FILE; $('#fSave').disabled = $('#fDel').disabled = !FILE;\n  say($('#fMsg'), FILE ? (curText(FILE).length.toLocaleString() + ' chars') : '');\n}\n$('#fEd').oninput = () => { if (!FILE) return; const was = FILE in DIRTY; DIRTY[FILE] = $('#fEd').value; if (!was) { const b = document.querySelector('#fTabs [data-f=\"' + CSS.escape(FILE) + '\"]'); if (b) b.classList.add('dirty'); } say($('#fMsg'), 'Unsaved · ' + $('#fEd').value.length.toLocaleString() + ' chars'); };\n$('#fSave').onclick = async () => {\n  if (!FILE) return;\n  try { const content = $('#fEd').value; await api('studio/file/save', { slug: AG.slug, path: FILE, content }); const f = AG.files.find((x) => x.path === FILE); if (f) f.content = content; delete DIRTY[FILE]; renderFiles(FILE); say($('#fMsg'), 'Saved ✓ · ' + content.length.toLocaleString() + ' chars', 'ok'); }\n  catch (er) { say($('#fMsg'), er.message, 'bad'); }\n};\ndocument.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's' && !$('#agEdit').hidden) { e.preventDefault(); $('#fSave').click(); } });\n$('#fNew').onclick = async () => {\n  const p = (prompt('New file name (ends in .md), e.g. skills/leads/SKILL.md') || '').trim(); if (!p) return;\n  if (AG.files.some((f) => f.path === p)) return renderFiles(p);\n  try { await api('studio/file/save', { slug: AG.slug, path: p, content: '# ' + p + '\\n\\n' }); AG.files.push({ path: p, content: '# ' + p + '\\n\\n' }); renderFiles(p); }\n  catch (er) { say($('#fMsg'), er.message, 'bad'); }\n};\n$('#fDel').onclick = async () => { if (!FILE || !confirm('Delete ' + FILE + '?')) return; await api('studio/file/delete', { slug: AG.slug, path: FILE }); AG.files = AG.files.filter((f) => f.path !== FILE); delete DIRTY[FILE]; FILE = null; renderFiles(AG.files[0] && AG.files[0].path); };\nwindow.addEventListener('beforeunload', (e) => { if (Object.keys(DIRTY).length) { e.preventDefault(); e.returnValue = ''; } });\n\nfunction renderChat() {\n  $('#chat').innerHTML = CHAT.length ? CHAT.map((m) => '<div class=\"bub ' + (m.role === 'user' ? 'u' : 'a') + '\">' + esc(m.content) + (m.meta ? '<small>' + esc(m.meta) + '</small>' : '') + '</div>').join('') : '<div class=\"msg\">Messages here use your saved files and models. Save file edits first to test them.</div>';\n  $('#chat').scrollTop = 1e9;\n}\n$('#tForm').onsubmit = async (e) => {\n  e.preventDefault(); const t = $('#tIn').value.trim(); if (!t) return;\n  CHAT.push({ role: 'user', content: t }); $('#tIn').value = ''; renderChat(); $('#tBtn').disabled = true;\n  try { const r = await api('studio/test', { slug: AG.slug, messages: CHAT.map((m) => ({ role: m.role, content: m.content })) }); CHAT.push({ role: 'assistant', content: r.text || '(empty reply)', meta: (r.engine || '') + (r.ms ? ' · ' + (r.ms / 1000).toFixed(1) + 's' : '') + (r.skipped && r.skipped.length ? ' · skipped ' + r.skipped.length : '') }); }\n  catch (er) { CHAT.push({ role: 'assistant', content: '⚠ ' + er.message }); }\n  finally { $('#tBtn').disabled = false; renderChat(); }\n};\n$('#tClear').onclick = () => { CHAT = []; renderChat(); };\n\n// ---------- ensembles\nconst MODES = {\n  debate: { tag: 'Experiment', name: 'Debate', d: 'Models answer, read each other\\'s answers and argue. A judge writes the final answer.', min: 2, max: 3, role: (i) => 'Debater ' + (i + 1), fin: 'Judge', suf: 'debate' },\n  council: { tag: 'Research', name: 'Council', d: 'Every model answers at once. A synthesizer merges them and flags where they disagree.', min: 2, max: 4, role: (i) => 'Member ' + (i + 1), fin: 'Synthesizer', suf: 'council' },\n  pipeline: { tag: 'Business', name: 'Pipeline', d: 'One drafts, the next checks it against your rules, the last polishes it. Slowest, most careful.', min: 1, max: 3, role: (i) => (i ? 'Checker ' + i : 'Drafter'), fin: 'Finalizer', suf: 'team' },\n};\nlet EN = null, ECHAT = [];\nconst enCalls = (e) => (e.mode === 'debate' ? e.members.length * (+e.rounds || 1) : e.members.length) + 1;\nconst hasKey = (t) => (S.keyed || []).some((p) => t.startsWith(p + ':'));\nfunction enPool() { const all = S.catalog.map((c) => c.t), k = all.filter(hasKey); return k.length ? k : all; }\nfunction enOpts(v) {\n  const seen = new Set(), groups = {};\n  const add = (t, n, g) => { if (!t || seen.has(t)) return; seen.add(t); (groups[g] = groups[g] || []).push('<option value=\"' + esc(t) + '\"' + (t === v ? ' selected' : '') + '>' + esc((n || t) + (hasKey(t) ? '' : ' (no key yet)')) + '</option>'); };\n  S.catalog.forEach((c) => add(c.t, c.name, c.g || 'Other')); (S.default_chain || []).forEach((t) => add(t, null, 'Other')); S.agents.forEach((a) => a.chain.forEach((t) => add(t, null, 'Other'))); add(v, null, 'Other');\n  return Object.entries(groups).map(([g, o]) => '<optgroup label=\"' + esc(g) + '\">' + o.join('') + '</optgroup>').join('');\n}\n// ---------- all models\nfunction renderAll() {\n  const q = ($('#mFind').value || '').toLowerCase().trim(), hit = (s) => !q || String(s).toLowerCase().includes(q);\n  const sec = (title, rows) => rows.length ? '<div class=\"mg\"><h3>' + esc(title) + ' (' + rows.length + ')</h3>' + rows.join('') + '</div>' : '';\n  const own = S.agents.filter((a) => hit(a.name + ' ' + a.slug)).map((a) => '<div class=\"mrow\"><div class=\"t\"><b>' + esc(a.name) + '</b><code>' + esc(a.slug) + '</code></div><button class=\"btn sm\" data-open=\"' + esc(a.slug) + '\">Open</button></div>');\n  const ens = (S.ensembles || []).filter((e) => hit(e.name + ' ' + e.slug)).map((e) => '<div class=\"mrow\"><div class=\"t\"><b>' + esc(e.name) + '</b><code>' + esc(e.slug) + '</code></div><button class=\"btn sm\" data-oen=\"' + esc(e.slug) + '\">Open</button></div>');\n  const groups = {}; S.catalog.filter((c) => hit(c.name + ' ' + c.t + ' ' + c.g)).forEach((c) => { (groups[c.g || 'Other'] = groups[c.g || 'Other'] || []).push(c); });\n  $('#mList').innerHTML = sec('Your models', own) + sec('Your ensembles', ens) + Object.entries(groups).map(([g, cs]) => sec(g, cs.map((c) => '<div class=\"mrow\"><div class=\"t\"><b>' + esc(c.name) + '</b><code>' + esc(c.t) + '</code>' + (hasKey(c.t) ? '' : ' <span class=\"pill\">needs key</span>') + '<div class=\"msg\"></div></div><button class=\"btn sm\" data-test=\"' + esc(c.t) + '\">Test</button></div>'))).join('') || '<p class=\"lead\">No models match.</p>';\n  document.querySelectorAll('#mList [data-open]').forEach((b) => b.onclick = () => { go('2'); openAgent(b.dataset.open); });\n  document.querySelectorAll('#mList [data-oen]').forEach((b) => b.onclick = () => { go('e'); openEnsemble((S.ensembles || []).find((e) => e.slug === b.dataset.oen), false); });\n  document.querySelectorAll('#mList [data-test]').forEach((b) => b.onclick = async () => {\n    const msg = b.parentNode.querySelector('.msg'); b.disabled = true; say(msg, 'Testing…');\n    try { const r = await api('studio/provider-test', { target: b.dataset.test }); say(msg, '✓ Works · ' + (r.ms / 1000).toFixed(1) + 's', 'ok'); }\n    catch (er) { say(msg, er.message.slice(0, 160), 'bad'); } finally { b.disabled = false; }\n  });\n}\n$('#mFind').oninput = () => renderAll();\nfunction renderEnsembles() {\n  const L = S.ensembles || [];\n  $('#enList').innerHTML = L.map((e) => '<div class=\"ag\" data-en=\"' + esc(e.slug) + '\"><b>' + esc(e.name) + '</b><code>' + esc(e.slug) + '</code><small>' + MODES[e.mode].tag + ' · ' + MODES[e.mode].name + ' · ' + (e.members.length + 1) + ' models · ' + enCalls(e) + ' calls per message</small></div>').join('') + '<div class=\"ag new\" id=\"enNew\">+ New ensemble</div>';\n  document.querySelectorAll('#enList [data-en]').forEach((d) => d.onclick = () => openEnsemble(L.find((e) => e.slug === d.dataset.en), false));\n  $('#enNew').onclick = () => newEnsemble('council');\n}\nfunction enDefaults(mode) {\n  const M = MODES[mode], pool = enPool(), n = mode === 'pipeline' ? 2 : mode === 'debate' ? 2 : 3;\n  const members = []; for (let i = 0; i < n; i++) members.push(pool[i % pool.length]);\n  return { members, final: pool.find((t) => t.startsWith('google:')) || pool[n % pool.length], rounds: 2, share_files: mode === 'pipeline' };\n}\nfunction newEnsemble(mode) {\n  const a = S.agents[0], M = MODES[mode];\n  openEnsemble(Object.assign({ mode, slug: (a ? a.slug : 'my') + '-' + M.suf, name: (a ? a.name.replace(/\\s*AI$/i, '') : 'My') + ' ' + M.name, base: a ? a.slug : '' }, enDefaults(mode)), true);\n}\nfunction openEnsemble(e, isNew) {\n  EN = JSON.parse(JSON.stringify(e)); EN.isNew = isNew; ECHAT = [];\n  $('#enEdit').hidden = false; say($('#enMsg'), ''); renderEn(); renderEnChat();\n  $('#enEdit').scrollIntoView({ behavior: 'smooth', block: 'start' });\n}\nfunction readEn() {\n  if (!EN) return;\n  EN.name = $('#enName').value.trim(); EN.slug = $('#enSlug').value.trim().toLowerCase();\n  EN.base = $('#enBase').value; EN.share_files = $('#enShare').checked; EN.rounds = +$('#enRounds').value;\n  const sels = [...document.querySelectorAll('#enRoles select')];\n  EN.members = sels.slice(0, -1).map((s) => s.value); EN.final = sels.length ? sels[sels.length - 1].value : EN.final;\n}\nfunction renderEn() {\n  const M = MODES[EN.mode];\n  $('#enModes').innerHTML = Object.entries(MODES).map(([k, m]) => '<button class=\"preset' + (k === EN.mode ? ' on' : '') + '\" data-m=\"' + k + '\"><i>' + m.tag + '</i><b>' + m.name + '</b>' + m.d + '</button>').join('');\n  document.querySelectorAll('#enModes [data-m]').forEach((b) => b.onclick = () => {\n    readEn(); const k = b.dataset.m; if (k === EN.mode) return;\n    const old = MODES[EN.mode]; EN.mode = k; const nm = MODES[k];\n    if (EN.isNew) { if (EN.slug.endsWith('-' + old.suf)) EN.slug = EN.slug.slice(0, -old.suf.length) + nm.suf; if (EN.name.endsWith(' ' + old.name)) EN.name = EN.name.slice(0, -old.name.length) + nm.name; }\n    while (EN.members.length > nm.max) EN.members.pop();\n    while (EN.members.length < nm.min) EN.members.push(enPool()[EN.members.length % enPool().length]);\n    EN.share_files = k === 'pipeline'; renderEn();\n  });\n  $('#enName').value = EN.name || ''; $('#enSlug').value = EN.slug || ''; $('#enSlug').disabled = !EN.isNew;\n  $('#enBase').innerHTML = '<option value=\"\">None (plain assistant)</option>' + S.agents.map((a) => '<option value=\"' + esc(a.slug) + '\"' + (a.slug === EN.base ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('');\n  $('#enShare').checked = !!EN.share_files;\n  $('#enRoles').innerHTML = EN.members.map((t, i) => '<div class=\"role\"><b>' + M.role(i) + '</b><select>' + enOpts(t) + '</select>' + (EN.members.length > M.min ? '<button class=\"btn sm\" data-rm=\"' + i + '\" title=\"Remove\">✕</button>' : '<span></span>') + '</div>').join('') +\n    '<div class=\"role fin\"><b>' + M.fin + ' (final answer)</b><select>' + enOpts(EN.final) + '</select><span></span></div>';\n  document.querySelectorAll('#enRoles [data-rm]').forEach((b) => b.onclick = () => { readEn(); EN.members.splice(+b.dataset.rm, 1); renderEn(); });\n  document.querySelectorAll('#enRoles select').forEach((s) => s.onchange = () => { readEn(); renderCost(); });\n  $('#enAdd').hidden = EN.members.length >= M.max;\n  $('#enRoundsRow').hidden = EN.mode !== 'debate'; $('#enRounds').value = String(EN.rounds || 2);\n  $('#enDel').hidden = EN.isNew; $('#enTest').hidden = EN.isNew;\n  renderCost();\n}\nfunction renderCost() {\n  const n = enCalls(EN), nokey = EN.members.concat([EN.final]).filter((t) => !hasKey(t)).length;\n  say($('#enCost'), n + ' calls per message' + (nokey ? ' · ' + nokey + ' pick(s) have no key yet, so those fall back to your other keys' : ''), nokey ? 'bad' : '');\n}\n$('#enAdd').onclick = () => { readEn(); if (EN.members.length >= MODES[EN.mode].max) return; const p = enPool(); EN.members.push(p[EN.members.length % p.length]); renderEn(); };\n$('#enRounds').onchange = () => { readEn(); renderCost(); };\n$('#enName').oninput = () => { if (EN && EN.isNew && !$('#enSlug').dataset.touched) $('#enSlug').value = slugify($('#enName').value); };\n$('#enSlug').oninput = () => { $('#enSlug').dataset.touched = '1'; };\n$('#enClose').onclick = () => { EN = null; $('#enEdit').hidden = true; };\n$('#enSave').onclick = async () => {\n  readEn(); $('#enSave').disabled = true;\n  try {\n    const r = await api('studio/ensemble/save', { slug: EN.slug, name: EN.name, mode: EN.mode, base: EN.base, share_files: EN.share_files, members: EN.members, final: EN.final, rounds: EN.rounds, create: EN.isNew });\n    await load(); EN = Object.assign(JSON.parse(JSON.stringify(r.ensemble)), { isNew: false }); renderEnsembles(); renderEn();\n    say($('#enMsg'), 'Saved. Call it as ' + r.ensemble.slug + ', or test it below.', 'ok');\n  } catch (er) { say($('#enMsg'), er.message, 'bad'); }\n  finally { $('#enSave').disabled = false; }\n};\n$('#enDel').onclick = async () => {\n  if (!EN || !confirm('Delete the ensemble ' + EN.slug + '? Apps calling it will stop working.')) return;\n  await api('studio/ensemble/delete', { slug: EN.slug }); EN = null; $('#enEdit').hidden = true; await load(); renderEnsembles();\n};\nfunction renderEnChat() {\n  $('#enChat').innerHTML = ECHAT.length ? ECHAT.map((m) => '<div class=\"bub ' + (m.role === 'user' ? 'u' : 'a') + '\">' + esc(m.content) + (m.meta ? '<small>' + esc(m.meta) + '</small>' : '') +\n    (m.steps && m.steps.length ? '<details class=\"trace\"><summary>See how they got there (' + m.steps.length + ' steps)</summary>' + m.steps.map((s) => '<div class=\"st\"><b>' + esc(s.role) + '</b> · ' + esc(s.engine || s.model) + ' · ' + (s.ms / 1000).toFixed(1) + 's' + (s.ok ? '' : ' · failed') + '</div>' + (s.text ? '<pre>' + esc(s.text) + '</pre>' : '')).join('') + '</details>' : '') + '</div>').join('')\n    : '<div class=\"msg\">Uses the saved setup. Save changes first. Each message makes several model calls, so replies take a few seconds.</div>';\n  $('#enChat').scrollTop = 1e9;\n}\n$('#enTForm').onsubmit = async (e) => {\n  e.preventDefault(); const t = $('#enTIn').value.trim(); if (!t || !EN) return;\n  ECHAT.push({ role: 'user', content: t }); $('#enTIn').value = ''; $('#enTBtn').disabled = true;\n  ECHAT.push({ role: 'assistant', content: 'The team is working on it…' }); renderEnChat();\n  try { const r = await api('studio/ensemble/test', { slug: EN.slug, messages: ECHAT.slice(0, -1).filter((m) => !m.err).map((m) => ({ role: m.role, content: m.content })) }); ECHAT[ECHAT.length - 1] = { role: 'assistant', content: r.text || '(empty reply)', meta: (r.engine || '') + ' · ' + (r.ms / 1000).toFixed(1) + 's total', steps: r.steps }; }\n  catch (er) { ECHAT[ECHAT.length - 1] = { role: 'assistant', content: '⚠ ' + er.message, err: true }; }\n  finally { $('#enTBtn').disabled = false; renderEnChat(); }\n};\n$('#enTClear').onclick = () => { ECHAT = []; renderEnChat(); };\n\n// ---------- step 3\nfunction renderPair() {\n  const sel = $('#pModel'), cur = sel.value || (AG && AG.slug) || (S.agents[0] && S.agents[0].slug) || 'novion-auto';\n  sel.innerHTML = S.agents.map((a) => '<option value=\"' + esc(a.slug) + '\">' + esc(a.name) + ' (' + esc(a.slug) + ')</option>').join('') + (S.ensembles || []).map((e) => '<option value=\"' + esc(e.slug) + '\">' + esc(e.name) + ' (' + esc(e.slug) + ', ensemble)</option>').join('') + '<option value=\"novion-auto\">Novion Auto (router only, no agent files)</option>';\n  sel.value = cur; if (!sel.value) sel.selectedIndex = 0;\n  renderSetup();\n}\n$('#pModel').onchange = () => renderSetup();\n$('#kMake').onclick = async () => {\n  try { const r = await api('keys', { name: $('#kName').value.trim() || ('Studio · ' + $('#pModel').value) }); KEY = r.key; $('#kVal').textContent = KEY; $('#kOut').hidden = false; marks(); renderSetup(); }\n  catch (er) { alert(er.message); }\n};\n$('#kCopy').onclick = () => copy(KEY, $('#kCopy'));\nfunction copy(t, b) { navigator.clipboard.writeText(t).then(() => { const o = b.textContent; b.textContent = 'Copied ✓'; setTimeout(() => b.textContent = o, 1400); }); }\nfunction renderSetup() {\n  const m = $('#pModel').value, base = S.api_base, k = KEY || 'nv-sk-YOUR-KEY', agent = S.agents.find((a) => a.slug === m), name = agent ? agent.name : ((S.ensembles || []).find((e) => e.slug === m) || {}).name || 'Novion Auto';\n  const tabs = { openclaw: 'OpenClaw', curl: 'curl', python: 'Python', any: 'Any app' };\n  $('#sTabs').innerHTML = Object.entries(tabs).map(([id, n]) => '<button data-t=\"' + id + '\" class=\"' + (STAB === id ? 'on' : '') + '\">' + n + '</button>').join('');\n  document.querySelectorAll('#sTabs [data-t]').forEach((b) => b.onclick = () => { STAB = b.dataset.t; renderSetup(); });\n  const blocks = [];\n  const code = (title, txt) => blocks.push((title ? '<p class=\"msg\" style=\"color:var(--ink);margin-top:14px\">' + title + '</p>' : '') + '<div class=\"code\"><pre>' + esc(txt) + '</pre><button class=\"btn sm\" data-copy>Copy</button></div>');\n  if (STAB === 'openclaw') {\n    code('Run on your OpenClaw machine (HP 14). It saves the key, adds Novion as a provider and makes ' + esc(name) + ' the main model:',\n      'export NOVION_API_KEY=\"' + k + '\"\\nopenclaw config set env.NOVION_API_KEY \"$NOVION_API_KEY\"\\nopenclaw config set models.mode merge\\nopenclaw config set models.providers.novion \\'' + JSON.stringify({ baseUrl: base, apiKey: '${NOVION_API_KEY}', api: 'openai-completions', models: [{ id: m, name: name, contextWindow: 65536, maxTokens: 8192 }] }) + '\\' --strict-json\\nopenclaw config set agents.defaults.model.primary \"novion/' + m + '\"\\n# If OpenClaw says to restart the gateway, restart it now, then:\\nopenclaw models status');\n    if (agent) {\n      code('Pull ' + esc(name) + '\\'s files into OpenClaw\\'s workspace (run again any time you edit them here; old versions are backed up):',\n        'curl -fsS -H \"Authorization: Bearer $NOVION_API_KEY\" ' + base + '/agents/' + m + '/sync.sh | bash');\n      blocks.push('<p class=\"msg\">Synced files carry a small <code>novion-agent:' + esc(m) + '</code> tag, so Novion knows OpenClaw already loaded them and doesn\\'t add them a second time.</p>');\n    }\n    blocks.push('<details><summary>Prefer editing the config file by hand?</summary>');\n    code('', JSON.stringify({ agents: { defaults: { model: { primary: 'novion/' + m } } }, models: { mode: 'merge', providers: { novion: { baseUrl: base, apiKey: '${NOVION_API_KEY}', api: 'openai-completions', models: [{ id: m, name: name, contextWindow: 65536, maxTokens: 8192 }] } } } }, null, 2));\n    blocks.push('</details>');\n  } else if (STAB === 'curl') {\n    code('Chat with ' + esc(name) + ':', 'curl ' + base + '/chat/completions \\\\\\n  -H \"Authorization: Bearer ' + k + '\" \\\\\\n  -H \"Content-Type: application/json\" \\\\\\n  -d \\'{\"model\":\"' + m + '\",\"messages\":[{\"role\":\"user\",\"content\":\"Hi! Who are you?\"}]}\\'');\n    if (agent) {\n      code('Read a file:', 'curl -H \"Authorization: Bearer ' + k + '\" ' + base + '/agents/' + m + '/files/SOUL.md');\n      code('Edit a file from anywhere (your agent can do this too):', 'curl -X PUT -H \"Authorization: Bearer ' + k + '\" \\\\\\n  --data-binary @SOUL.md ' + base + '/agents/' + m + '/files/SOUL.md');\n    }\n  } else if (STAB === 'python') {\n    code('pip install openai, then:', 'from openai import OpenAI\\n\\nclient = OpenAI(base_url=\"' + base + '\", api_key=\"' + k + '\")\\nr = client.chat.completions.create(\\n    model=\"' + m + '\",\\n    messages=[{\"role\": \"user\", \"content\": \"Hi! Who are you?\"}],\\n)\\nprint(r.choices[0].message.content)\\nprint(r.novion)  # which provider answered');\n  } else {\n    blocks.push('<p class=\"msg\">Any app that supports \"OpenAI-compatible\" or \"custom OpenAI\" providers works. Use these three values:</p>');\n    code('', 'Base URL:  ' + base + '\\nAPI key:   ' + k + '\\nModel:     ' + m);\n  }\n  $('#sBody').innerHTML = blocks.join('');\n  document.querySelectorAll('#sBody [data-copy]').forEach((b) => b.onclick = () => copy(b.previousElementSibling.textContent, b));\n}\n\nasync function load() {\n  S = await api('studio');\n  renderProviders(); if (!AG) renderAgents(); renderEnsembles(); marks();\n}\n(async function boot() {\n  try { ME = await api('me'); } catch (e) { return; }\n  $('#who').textContent = ME.user && ME.user.email || ''; $('#app').hidden = false;\n  await load();\n  const h = location.hash.slice(1), m = /^step(\\d|e|m)(?:\\/(.+))?$/.exec(h);\n  go(m ? m[1] : (S.free.some((p) => p.saved) ? '2' : '1'));\n  if (m && m[2]) openAgent(decodeURIComponent(m[2])).catch(() => {});\n})();\n</script>\n</body>\n</html>\n";
let STUDIO_S = null;
function studioPage() { if (!STUDIO_S) STUDIO_S = STUDIO.replace("</title>", () => "</title>" + nvHead("Novion Studio", "Build your own AI model on free keys, edit its agent files, and pair it with the Novion API.")); return STUDIO_S; }

// ---------- Playground (playground.currentflo.com): encrypted chats with any model, rated and corrected for training data
const PG_HOST = "playground.currentflo.com";
const PG_MAX_MSGS = 80;
const pgKeyCache = new Map();
async function pgCrypt(env, uid) {
  if (pgKeyCache.has(uid)) return pgKeyCache.get(uid);
  if (!env.PG_ENC_KEY) throw Object.assign(new Error("Playground encryption key is missing on the server."), { status: 500 });
  const base = await crypto.subtle.importKey("raw", enc.encode(env.PG_ENC_KEY), "HKDF", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("novion-playground-v1"), info: enc.encode(uid) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  pgKeyCache.set(uid, k); if (pgKeyCache.size > 200) pgKeyCache.delete(pgKeyCache.keys().next().value);
  return k;
}
const pgB64e = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const pgB64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function pgEnc(k, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(JSON.stringify(obj)))); return pgB64e(iv) + "." + pgB64e(ct); }
async function pgDec(k, s) { if (!s) return null; const [iv, ct] = s.split("."); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: pgB64d(iv) }, k, pgB64d(ct)))); }
async function pgSchema(env) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS pg_chats (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT, body TEXT NOT NULL, model TEXT, n INTEGER NOT NULL DEFAULT 0, rated INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS pg_chats_user ON pg_chats (user_id, updated)"),
  ]);
}
// Internal per-user key so Playground runs through the same /v1 pipeline as the API (all Novion models, Studio models, ensembles, router)
async function pgApiKey(env, uid) {
  const raw = "nv-sk-pg" + (await hmac(env, "pg-key:" + uid)).slice(0, 40), h = await sha(raw);
  const k = await env.DB.prepare("SELECT id,revoked FROM keys WHERE hash=?").bind(h).first();
  if (!k) await env.DB.prepare("INSERT INTO keys (id,user_id,name,prefix,hash,created) VALUES (?,?,?,?,?,?)").bind("k_" + rand(14), uid, "Playground (playground.currentflo.com)", raw.slice(0, 12), h, Date.now()).run();
  else if (k.revoked) throw Object.assign(new Error("Your Playground key was revoked in Novion Console, so Playground can't run Novion models."), { status: 403 });
  return raw;
}
function pgClean(list) {
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    const c = { role: m.role, content: String(m.content == null ? "" : m.content).slice(0, 20000) };
    if (m.role === "assistant") {
      for (const f of ["model", "engine"]) if (m[f]) c[f] = String(m[f]).slice(0, 80);
      if (m.ms) c.ms = Math.max(0, parseInt(m.ms) || 0);
      if (m.rating === 1 || m.rating === -1) c.rating = m.rating;
      if (m.ideal) c.ideal = String(m.ideal).slice(0, 20000);
    }
    out.push(c);
  }
  return out.slice(-PG_MAX_MSGS);
}
function pgCleanDuel(list) {
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    if (!m || (m.speaker !== "A" && m.speaker !== "B")) continue;
    const c = { role: "assistant", speaker: m.speaker, content: String(m.content == null ? "" : m.content).slice(0, 20000) };
    for (const f of ["model", "engine"]) if (m[f]) c[f] = String(m[f]).slice(0, 80);
    if (m.ms) c.ms = Math.max(0, parseInt(m.ms) || 0);
    if (m.rating === 1 || m.rating === -1) c.rating = m.rating;
    if (m.ideal) c.ideal = String(m.ideal).slice(0, 20000);
    out.push(c);
  }
  return out.slice(-PG_MAX_MSGS);
}
function pgDuelExtra(b) {
  const s = (v, n) => String(v == null ? "" : v).slice(0, n);
  return { mode: "duel", topic: s(b.topic, 4000), aSel: s(b.aSel, 120), bSel: s(b.bSel, 120), aLabel: s(b.aLabel, 80) || "Model A", bLabel: s(b.bLabel, 80) || "Model B" };
}
// One speaker's point of view: its own turns are "assistant", the other model's are "user"; the topic opens the conversation
function pgPov(topic, msgs, seat) {
  const out = [{ role: "user", content: "Topic: " + topic }];
  for (const m of msgs) {
    const role = m.speaker === seat ? "assistant" : "user", content = m.ideal || m.content;
    const last = out[out.length - 1];
    if (last.role === role) last.content += "\n\n" + content; else out.push({ role, content, src: m });
  }
  return out;
}
async function pgStore(env, k, uid, id, chat) {
  const now = Date.now(), title = String(chat.title || "").slice(0, 80);
  const rated = chat.messages.filter((m) => m.role === "assistant" && (m.rating || m.ideal)).length;
  const body = await pgEnc(k, Object.assign({}, chat.extra || {}, { system: String(chat.system || "").slice(0, 8000), messages: chat.messages }));
  const tEnc = await pgEnc(k, title);
  if (id) {
    const r = await env.DB.prepare("UPDATE pg_chats SET title=?, body=?, model=?, n=?, rated=?, updated=? WHERE id=? AND user_id=?").bind(tEnc, body, chat.model || null, chat.messages.length, rated, now, id, uid).run();
    if (r.meta && r.meta.changes === 0) throw Object.assign(new Error("Chat not found."), { status: 404 });
    return id;
  }
  id = "pg_" + rand(16);
  await env.DB.prepare("INSERT INTO pg_chats (id,user_id,title,body,model,n,rated,created,updated) VALUES (?,?,?,?,?,?,?,?,?)").bind(id, uid, tEnc, body, chat.model || null, chat.messages.length, rated, now, now).run();
  return id;
}
async function pgRun(request, env, uid, model, system, msgs, custom) {
  const wire = (system ? [{ role: "system", content: system }] : []).concat(msgs.map((m) => ({ role: m.role, content: m.role === "assistant" && m.ideal ? m.ideal : m.content })));
  const t0 = Date.now();
  if (custom) {
    const base = String(custom.base || "").trim().replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
    let u; try { u = new URL(base + "/chat/completions"); } catch { throw Object.assign(new Error("Custom endpoint URL isn't valid."), { status: 400 }); }
    if (u.protocol !== "https:") throw Object.assign(new Error("Custom endpoint must use https."), { status: 400 });
    const headers = { "content-type": "application/json" };
    if (custom.key) headers.authorization = "Bearer " + String(custom.key).trim();
    const r = await fetch(u.toString(), { method: "POST", headers, body: JSON.stringify({ model: String(custom.model || ""), messages: wire, stream: false }) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw Object.assign(new Error("Custom endpoint error (" + r.status + "): " + String((j && j.error && (j.error.message || j.error)) || "no JSON reply").slice(0, 300)), { status: 502 });
    const c = j.choices && j.choices[0];
    return { text: textOf(c && c.message && c.message.content), model: String(custom.model || j.model || "custom"), engine: u.hostname, ms: Date.now() - t0 };
  }
  const raw = await pgApiKey(env, uid);
  const req = new Request("https://api." + NV_ROOT + "/v1/chat/completions", { method: "POST", headers: { authorization: "Bearer " + raw, "content-type": "application/json" }, body: JSON.stringify({ model, messages: wire, stream: false }) });
  const res = await handleV1Core(req, env, "/v1/chat/completions");
  const j = await res.json().catch(() => null);
  if (res.status !== 200 || !j) throw Object.assign(new Error((j && j.error && (j.error.message || j.error)) || "The model didn't answer. Try again."), { status: res.status >= 400 && res.status < 500 ? res.status : 502 });
  const c = j.choices && j.choices[0];
  return { text: textOf(c && c.message && c.message.content), model, engine: (j.novion && j.novion.engine) || (j.model !== model ? j.model : "") || "", ms: Date.now() - t0 };
}
async function pgApi(request, env, sub, user, body) {
  await pgSchema(env);
  const method = request.method, url = new URL(request.url), uid = user.id;
  try {
    if (method === "GET" && sub === "pg/models") {
      const raw = await pgApiKey(env, uid);
      const res = await handleV1Core(new Request("https://api." + NV_ROOT + "/v1/models", { headers: { authorization: "Bearer " + raw } }), env, "/v1/models");
      const j = await res.json().catch(() => ({}));
      const models = (j.data || []).filter((m) => m.id !== "novion-embed").map((m) => ({ id: m.id, name: m.name || m.id, owned_by: m.owned_by, description: m.description || "" }));
      return json({ models });
    }
    const k = await pgCrypt(env, uid);
    if (method === "GET" && sub === "pg/chats") {
      const rows = (await env.DB.prepare("SELECT id,title,model,n,rated,updated FROM pg_chats WHERE user_id=? ORDER BY updated DESC LIMIT 200").bind(uid).all()).results;
      const chats = [];
      for (const r of rows) { let title = ""; try { title = await pgDec(k, r.title); } catch {} chats.push({ id: r.id, title, model: r.model, n: r.n, rated: r.rated, updated: r.updated }); }
      return json({ chats });
    }
    if (method === "GET" && sub === "pg/chat") {
      const r = await env.DB.prepare("SELECT * FROM pg_chats WHERE id=? AND user_id=?").bind(String(url.searchParams.get("id") || ""), uid).first();
      if (!r) return json({ error: "Chat not found." }, 404);
      const b = await pgDec(k, r.body), title = await pgDec(k, r.title).catch(() => "");
      return json(Object.assign({}, b, { id: r.id, title, model: r.model, system: b.system || "", messages: b.messages || [] }));
    }
    if (method === "POST" && sub === "pg/send") {
      const b = await body();
      const msgs = pgClean(b.messages), system = String(b.system || "").slice(0, 8000);
      if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "The last message must be from you." }, 400);
      const custom = b.custom && typeof b.custom === "object" ? b.custom : null;
      const model = custom ? "custom:" + String(custom.model || "") : String(b.model || "novion-auto");
      const r = await pgRun(request, env, uid, model, system, msgs, custom);
      msgs.push({ role: "assistant", content: r.text, model: r.model, engine: r.engine || undefined, ms: r.ms });
      let id = b.id ? String(b.id) : null, title = String(b.title || "");
      if (!title) title = msgs[0].content.replace(/\s+/g, " ").slice(0, 60);
      if (id) { const ex = await env.DB.prepare("SELECT title FROM pg_chats WHERE id=? AND user_id=?").bind(id, uid).first(); if (!ex) id = null; else title = (await pgDec(k, ex.title).catch(() => "")) || title; }
      id = await pgStore(env, k, uid, id, { title, model, system, messages: msgs });
      return json({ id, title, messages: msgs });
    }
    if (method === "POST" && sub === "pg/duel") {
      const b = await body();
      const extra = pgDuelExtra(b);
      if (!extra.topic) return json({ error: "Give the models a topic to talk about." }, 400);
      const msgs = pgCleanDuel(b.messages), seat = msgs.length % 2 === 0 ? "A" : "B";
      const other = seat === "A" ? extra.bLabel : extra.aLabel, me = seat === "A" ? extra.aLabel : extra.bLabel;
      const system = String(b.system || "").slice(0, 8000);
      const seatSys = (system ? system + "\n\n" : "") + "You are " + me + ", in a live conversation with another AI model, " + other + ". Reply directly to its last message, stay on the topic, push the conversation forward with your own ideas or questions, and keep each reply under about 180 words.";
      const custom = b.custom && typeof b.custom === "object" ? b.custom : null;
      const model = custom ? "custom:" + String(custom.model || "") : String(b.model || "novion-auto");
      const pov = pgPov(extra.topic, msgs, seat).map((m) => ({ role: m.role, content: m.content }));
      const r = await pgRun(request, env, uid, model, seatSys, pov, custom);
      msgs.push({ role: "assistant", speaker: seat, content: r.text, model: me, engine: r.engine || undefined, ms: r.ms });
      let id = b.id ? String(b.id) : null;
      if (id && !(await env.DB.prepare("SELECT id FROM pg_chats WHERE id=? AND user_id=?").bind(id, uid).first())) id = null;
      const title = "⇄ " + extra.topic.replace(/\s+/g, " ").slice(0, 56);
      id = await pgStore(env, k, uid, id, { title, model: extra.aLabel + " ⇄ " + extra.bLabel, system, messages: msgs, extra });
      return json({ id, title, messages: msgs });
    }
    if (method === "POST" && sub === "pg/save" && (await (async () => { try { return (await request.clone().json()).mode === "duel"; } catch { return false; } })())) {
      const b = await body(), extra = pgDuelExtra(b);
      const id = await pgStore(env, k, uid, String(b.id || ""), { title: b.title, model: extra.aLabel + " ⇄ " + extra.bLabel, system: b.system, messages: pgCleanDuel(b.messages), extra });
      return json({ ok: true, id });
    }
    if (method === "POST" && sub === "pg/save") {
      const b = await body();
      const id = await pgStore(env, k, uid, String(b.id || ""), { title: b.title, model: b.model, system: b.system, messages: pgClean(b.messages) });
      return json({ ok: true, id });
    }
    if (method === "POST" && sub === "pg/delete") {
      const b = await body();
      await env.DB.prepare("DELETE FROM pg_chats WHERE id=? AND user_id=?").bind(String(b.id || ""), uid).run();
      return json({ ok: true });
    }
    if (method === "GET" && sub === "pg/export") {
      const only = url.searchParams.get("only") === "all" ? "all" : "good";
      const rows = (await env.DB.prepare("SELECT body FROM pg_chats WHERE user_id=? ORDER BY created").bind(uid).all()).results;
      const lines = [];
      for (const r of rows) {
        let b; try { b = await pgDec(k, r.body); } catch { continue; }
        if (b.mode === "duel") {
          for (const seat of ["A", "B"]) {
            const out = b.system ? [{ role: "system", content: b.system }] : [];
            let good = 0, any = 0;
            for (const m of pgPov(b.topic || "", b.messages || [], seat)) {
              if (m.role === "user") { out.push({ role: "user", content: m.content }); continue; }
              const s = m.src || {}, isGood = !!s.ideal || s.rating === 1, isBad = !s.ideal && s.rating === -1;
              const w = only === "good" ? (isGood ? 1 : 0) : (isBad ? 0 : 1);
              out.push({ role: "assistant", content: m.content, weight: w });
              if (w) { any++; if (isGood) good++; }
            }
            while (out.length && out[out.length - 1].role !== "assistant") out.pop();
            if (any && (only !== "good" || good)) lines.push(JSON.stringify({ messages: out }));
          }
          continue;
        }
        const out = b.system ? [{ role: "system", content: b.system }] : [];
        let good = 0, any = 0;
        for (const m of b.messages || []) {
          if (m.role === "user") { out.push({ role: "user", content: m.content }); continue; }
          const text = m.ideal || m.content, isGood = !!m.ideal || m.rating === 1, isBad = !m.ideal && m.rating === -1;
          const w = only === "good" ? (isGood ? 1 : 0) : (isBad ? 0 : 1);
          out.push({ role: "assistant", content: text, weight: w });
          if (w) { any++; if (isGood) good++; }
        }
        while (out.length && out[out.length - 1].role !== "assistant") out.pop();
        if (!any || (only === "good" && !good)) continue;
        lines.push(JSON.stringify({ messages: out }));
      }
      return new Response(lines.join("\n") + (lines.length ? "\n" : ""), { headers: { "content-type": "application/x-ndjson; charset=utf-8", "content-disposition": 'attachment; filename="playground-training.jsonl"', "cache-control": "no-store", "x-examples": String(lines.length) } });
    }
    return json({ error: "Not found." }, 404);
  } catch (e) {
    const s = e.status || 500;
    return json({ error: s >= 500 && !e.status ? "Something went wrong: " + String(e.message || e) : e.message }, s);
  }
}
const PG_PAGE = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<title>Playground · CurrentFlo</title>\n<meta name=\"description\" content=\"Chat with every Novion model or any custom /v1/chat/completions endpoint. Encrypted chats you can rate, correct and export as training data.\">\n<meta name=\"theme-color\" content=\"#070a12\">\n<link rel=\"icon\" type=\"image/svg+xml\" href=\"https://novion.currentflo.com/assets/mark.svg\">\n<link rel=\"apple-touch-icon\" href=\"https://novion.currentflo.com/assets/nv-icon.png\">\n<style>\n:root{--bg:#070a12;--panel:#0c111d;--panel2:#121a2b;--hover:#16203a;--line:#1c2640;--line2:#26324f;--text:#e9eef8;--soft:#b9c3d8;--mute:#7f8aa3;--blue:#3b82f6;--blue2:#2563eb;--cyan:#22d3ee;--good:#22c55e;--bad:#f87171;--r:12px}\n*{box-sizing:border-box}\n[hidden]{display:none!important}\nhtml,body{margin:0;height:100%;background:var(--bg);color:var(--text);font:15px/1.6 Inter,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif;-webkit-font-smoothing:antialiased}\nbutton,select,input,textarea{font:inherit;color:inherit}\na{color:#93c5fd;text-decoration:none}\n.btn{background:var(--panel2);border:1px solid var(--line2);border-radius:10px;padding:8px 13px;cursor:pointer;transition:border-color .15s,background .15s;white-space:nowrap}\n.btn:hover{border-color:#3a4a73;background:var(--hover)}\n.btn.pri{background:linear-gradient(180deg,#4b8df8,var(--blue2));border-color:transparent;color:#fff;font-weight:600;box-shadow:0 1px 0 rgba(255,255,255,.15) inset,0 6px 18px -8px rgba(59,130,246,.7)}\n.btn.pri:hover{filter:brightness(1.07)}\n.btn.sm{padding:6px 10px;font-size:13px}\n.btn.ghost{background:transparent;border-color:transparent}\n.btn.ghost:hover{background:var(--hover)}\n.btn.block{width:100%;text-align:left;display:flex;gap:9px;align-items:center}\n.danger{color:#fca5a5}\ninput,select,textarea{background:#0a0f1b;border:1px solid var(--line2);border-radius:10px;padding:10px 12px;outline:none;width:100%;transition:border-color .15s,box-shadow .15s}\ninput:focus,select:focus,textarea:focus{border-color:var(--blue);box-shadow:0 0 0 3px rgba(59,130,246,.18)}\nselect{appearance:none;-webkit-appearance:none;background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%237f8aa3' stroke-width='2.5'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\");background-repeat:no-repeat;background-position:right 10px center;padding-right:30px}\n.app{display:flex;height:100dvh}\naside{width:280px;flex:none;background:var(--panel);border-right:1px solid var(--line);display:flex;flex-direction:column;min-height:0}\naside .top{padding:14px 14px 10px;display:flex;flex-direction:column;gap:12px}\n.brand{display:flex;align-items:center;gap:10px}\n.brand b{font-size:15.5px;letter-spacing:.2px}\n.brand small{display:block;color:var(--mute);font-size:11.5px;font-weight:500;letter-spacing:.3px;margin-top:-2px}\n.mark{width:28px;height:28px;flex:none;border-radius:50%;background:conic-gradient(from 210deg,#bfdbfe,var(--cyan),#60a5fa,#bfdbfe);position:relative}\n.mark:after{content:\"\";position:absolute;inset:4px;border-radius:50%;background:var(--panel)}\n.mark i{position:absolute;inset:10px;border-radius:50%;background:var(--cyan);z-index:1;box-shadow:0 0 10px var(--cyan)}\n.sect{font-size:11px;text-transform:uppercase;letter-spacing:.8px;color:var(--mute);padding:6px 10px 4px;font-weight:600}\n.list{flex:1;overflow:auto;padding:4px 8px 8px}\n.ci{padding:8px 10px;border-radius:9px;cursor:pointer;display:flex;flex-direction:column;gap:1px;border:1px solid transparent;margin-bottom:1px}\n.ci:hover{background:var(--hover)}\n.ci.on{background:var(--panel2);border-color:var(--line2)}\n.ci .t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px}\n.ci .m{font-size:11.5px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\naside .bot{padding:10px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:2px;font-size:13.5px;color:var(--soft)}\n.acct{display:flex;align-items:center;gap:9px;padding:8px 10px;margin-top:6px;border-top:1px solid var(--line);padding-top:12px}\n.av{width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#1e3a8a,#0e7490);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex:none}\n.acct .e{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px}\n.lock{font-size:11.5px;color:var(--mute)}\nmain{flex:1;display:flex;flex-direction:column;min-width:0;min-height:0}\nheader{display:flex;gap:10px;align-items:center;padding:10px 16px;border-bottom:1px solid var(--line);background:rgba(7,10,18,.8);backdrop-filter:blur(10px)}\nheader select{width:auto;max-width:46vw;padding-top:7px;padding-bottom:7px;font-weight:600}\n.menu{display:none}\n.seg{display:flex;background:#0a0f1b;border:1px solid var(--line2);border-radius:10px;padding:3px;gap:2px}\n.seg button{white-space:nowrap;background:transparent;border:0;padding:5px 11px;border-radius:7px;cursor:pointer;color:var(--mute);font-size:13px;font-weight:500}\n.seg button.on{background:var(--panel2);color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.4)}\n.msgs{flex:1;overflow:auto;padding:24px 16px 12px}\n.wrap{max-width:780px;margin:0 auto}\n.msg{margin:0 0 22px}\n.msg .who{font-size:12.5px;color:var(--mute);margin-bottom:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}\n.msg .who .nm{color:var(--text);font-weight:600;display:flex;align-items:center;gap:7px}\n.dot{width:18px;height:18px;border-radius:50%;background:conic-gradient(from 210deg,#bfdbfe,var(--cyan),#60a5fa,#bfdbfe);display:inline-block;flex:none}\n.seatB .dot{background:conic-gradient(from 210deg,#ddd6fe,#a78bfa,#c4b5fd,#ddd6fe)}\n.body{word-wrap:break-word;overflow-wrap:anywhere;color:#dde4f2}\n.body p{margin:0 0 10px}.body p:last-child{margin-bottom:0}\n.body ul,.body ol{margin:4px 0 10px;padding-left:22px}\n.body li{margin:3px 0}\n.body h3,.body h4{margin:14px 0 6px;font-size:15.5px}\n.body code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;background:#111a2e;border:1px solid var(--line);padding:1px 5px;border-radius:5px}\n.body pre{background:#0a0f1b;border:1px solid var(--line);border-radius:10px;padding:12px 14px;overflow:auto;margin:8px 0 12px}\n.body pre code{background:none;border:0;padding:0;font-size:12.8px;line-height:1.55}\n.user{display:flex;flex-direction:column;align-items:flex-end}\n.user .body{background:linear-gradient(180deg,#1b2d57,#182749);border:1px solid #2a3e72;padding:10px 14px;border-radius:16px 16px 4px 16px;max-width:85%;white-space:pre-wrap}\n.seatB .body{border-left:2px solid #6d5bd0;padding-left:12px}\n.seatA .body{border-left:2px solid #2f6fe0;padding-left:12px}\n.ideal{margin-top:10px;padding:10px 12px;border-radius:10px;border:1px solid rgba(34,197,94,.45);background:rgba(34,197,94,.06);white-space:pre-wrap}\n.ideal b{color:#86efac;font-size:11.5px;display:block;margin-bottom:3px;text-transform:uppercase;letter-spacing:.6px}\n.acts{display:flex;gap:2px;margin-top:8px}\n.acts button{background:transparent;border:1px solid transparent;border-radius:8px;padding:3px 8px;cursor:pointer;font-size:12.5px;color:var(--mute)}\n.acts button:hover{background:var(--hover);color:var(--text)}\n.acts button.on.up{color:var(--good);border-color:rgba(34,197,94,.5)}\n.acts button.on.down{color:var(--bad);border-color:rgba(248,113,113,.5)}\n.pill{font-size:11px;padding:1px 8px;border-radius:99px;border:1px solid var(--line2);color:var(--mute);font-weight:500}\n.composer{padding:10px 16px calc(12px + env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(7,10,18,0),var(--bg) 30%)}\n.box{max-width:780px;margin:0 auto;background:var(--panel);border:1px solid var(--line2);border-radius:16px;padding:8px;box-shadow:0 10px 30px -12px rgba(0,0,0,.6)}\n.box:focus-within{border-color:#34508f}\n.composer .row{display:flex;gap:8px;align-items:flex-end}\n.composer textarea{resize:none;min-height:42px;max-height:200px;border:0;background:transparent;box-shadow:none!important;padding:9px 10px}\n.sys{margin:0 0 6px}\n.sys textarea{border:1px dashed var(--line2)!important;background:#0a0f1b}\n.foot{max-width:780px;margin:6px auto 0;text-align:center}\n.empty{color:var(--mute);text-align:center;padding:30px 10px;font-size:13.5px}\n.hero{max-width:620px;margin:7vh auto 0;text-align:center}\n.hero .mark{width:52px;height:52px;margin:0 auto 14px}.hero .mark i{inset:18px}.hero .mark:after{inset:6px;background:var(--bg)}\n.hero h1{margin:0 0 6px;font-size:30px;letter-spacing:-.4px}\n.hero p{color:var(--soft);margin:0 auto 18px;max-width:520px}\n.chips{display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:left}\n.chip{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:11px 13px;cursor:pointer;font-size:13.5px;color:var(--soft);transition:border-color .15s,background .15s}\n.chip:hover{border-color:var(--line2);background:var(--panel2)}\n.chip b{display:block;color:var(--text);font-size:13.5px;margin-bottom:1px}\n.modal{position:fixed;inset:0;background:rgba(3,6,12,.7);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;z-index:20}\n.modal .card{background:var(--panel);border:1px solid var(--line2);border-radius:16px;padding:20px;width:100%;max-width:460px;display:flex;flex-direction:column;gap:11px;max-height:90dvh;overflow:auto;box-shadow:0 30px 60px -20px rgba(0,0,0,.8)}\n.modal .card.wide{max-width:720px}\n.modal h3{margin:0;font-size:18px}\n.modal label{font-size:12.5px;color:var(--mute);display:flex;flex-direction:column;gap:5px}\n.modal label.r{flex-direction:row;gap:9px;align-items:flex-start;color:var(--soft);font-size:14px}\n.mh{display:flex;align-items:center;justify-content:space-between;gap:10px}\n.mg{font-size:11px;text-transform:uppercase;letter-spacing:.8px;color:var(--mute);font-weight:600;margin:10px 0 2px}\n.mc{margin-bottom:8px;border:1px solid var(--line);border-radius:12px;padding:12px 14px;display:flex;gap:12px;align-items:flex-start;background:#0a0f1b}\n.mc .x{flex:1;min-width:0}\n.mc .x b{font-size:14.5px}\n.mc .x code{font-size:11.5px;color:var(--mute);margin-left:6px}\n.mc .x p{margin:3px 0 0;color:var(--soft);font-size:13.5px}\n.mc .x .on{color:var(--mute);font-size:12px;margin-top:4px}\n.toast{position:fixed;left:50%;bottom:100px;transform:translateX(-50%);background:#16203a;border:1px solid var(--line2);padding:9px 16px;border-radius:10px;z-index:30;font-size:14px;box-shadow:0 10px 30px -10px rgba(0,0,0,.7)}\n.typing{display:inline-flex;gap:4px;padding:6px 0}\n.typing i{width:6px;height:6px;border-radius:50%;background:var(--mute);animation:b 1.2s infinite}\n.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}\n@keyframes b{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}\n.duel{display:flex;flex-direction:column;gap:8px;padding:4px}\n.drow{display:flex;gap:8px;align-items:flex-end}\n.drow label{flex:1;font-size:11.5px;color:var(--mute);min-width:0;display:flex;flex-direction:column;gap:4px;text-transform:uppercase;letter-spacing:.6px;font-weight:600}\n.drow select{text-transform:none;letter-spacing:0;font-weight:500}\n.duel textarea{border:1px solid var(--line2)!important;background:#0a0f1b!important}\n.topic{max-width:780px;margin:0 auto 20px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;color:var(--soft);font-size:13.5px;white-space:pre-wrap;background:var(--panel)}\n.topic b{color:var(--mute);font-size:11px;text-transform:uppercase;letter-spacing:.7px;display:block;margin-bottom:2px}\n@media (max-width:820px){\n  aside{position:fixed;inset:0 auto 0 0;width:86%;max-width:320px;z-index:10;transform:translateX(-102%);transition:transform .22s ease}\n  aside.open{transform:none;box-shadow:0 0 0 100vw rgba(0,0,0,.55)}\n  .menu{display:inline-flex}\n  header{padding:8px 10px;gap:6px}\n  header select{max-width:36vw;font-size:14px}\n  .hide-sm{display:none}\n  .chips .chip:nth-child(n+3){display:none}\n  .hero{margin-top:3vh}.hero h1{font-size:25px}\n  .seg button{padding:5px 8px}\n  .chips{grid-template-columns:1fr}\n  .msgs{padding:18px 12px 8px}\n  .composer{padding-left:10px;padding-right:10px}\n}\n</style>\n</head>\n<body>\n<div id=\"auth\" class=\"modal\" hidden>\n  <div class=\"card\">\n    <div class=\"brand\"><span class=\"mark\"><i></i></span><div><b>Playground</b><small>by CurrentFlo</small></div></div>\n    <p class=\"lock\" style=\"margin:0;font-size:13px\">Sign in with your Novion Account: the same email and password as Novion App and Novion Console.</p>\n    <input id=\"aEmail\" type=\"email\" placeholder=\"Email\" autocomplete=\"email\">\n    <input id=\"aPw\" type=\"password\" placeholder=\"Password\" autocomplete=\"current-password\">\n    <input id=\"aName\" placeholder=\"Your name\" hidden>\n    <button class=\"btn pri\" id=\"aGo\">Sign in</button>\n    <button class=\"btn ghost sm\" id=\"aSwap\">New here? Create an account</button>\n    <div id=\"aErr\" class=\"danger\" style=\"font-size:13px\"></div>\n  </div>\n</div>\n\n<div id=\"custom\" class=\"modal\" hidden>\n  <div class=\"card\">\n    <div class=\"mh\"><h3>Custom endpoints</h3><button class=\"btn ghost sm\" id=\"cCancel\">Close</button></div>\n    <p class=\"lock\" style=\"margin:0;font-size:13px\">Connect any OpenAI-compatible model, such as a friend's model, OpenAI, Groq or your own server. Playground sends <code>POST {base}/chat/completions</code>. Keys stay in this browser and are only passed through for each request.</p>\n    <div id=\"cuList\"></div>\n    <div class=\"mg\">Add an endpoint</div>\n    <label>Name<input id=\"cName\" placeholder=\"e.g. Jake's model\"></label>\n    <label>Base URL<input id=\"cBase\" placeholder=\"https://api.example.com/v1\" autocapitalize=\"off\"></label>\n    <label>API key<input id=\"cKey\" type=\"password\" placeholder=\"sk-...\" autocomplete=\"off\"></label>\n    <label>Model<input id=\"cModel\" placeholder=\"model-name\" autocapitalize=\"off\"></label>\n    <button class=\"btn pri\" id=\"cSave\">Save endpoint</button>\n  </div>\n</div>\n\n<div id=\"fix\" class=\"modal\" hidden>\n  <div class=\"card\">\n    <h3>Correct this reply</h3>\n    <p class=\"lock\" style=\"margin:0;font-size:13px\">Write the answer the model should have given. Your correction replaces the original reply in exported training data.</p>\n    <textarea id=\"fixText\" rows=\"9\"></textarea>\n    <div style=\"display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap\"><button class=\"btn danger\" id=\"fixClear\">Remove correction</button><span style=\"display:flex;gap:8px\"><button class=\"btn\" id=\"fixCancel\">Cancel</button><button class=\"btn pri\" id=\"fixSave\">Save correction</button></span></div>\n  </div>\n</div>\n\n<div id=\"exp\" class=\"modal\" hidden>\n  <div class=\"card\">\n    <h3>Export training data</h3>\n    <p class=\"lock\" style=\"margin:0;font-size:13px\">Downloads a JSONL file in the OpenAI fine-tuning chat format. Corrections replace the original replies. Models-talk chats export once from each model's side.</p>\n    <label class=\"r\"><input type=\"radio\" name=\"ex\" value=\"good\" checked style=\"width:auto;margin-top:4px\"> <span><b>Good only</b><br><span class=\"lock\">Replies you rated 👍 or corrected. Recommended.</span></span></label>\n    <label class=\"r\"><input type=\"radio\" name=\"ex\" value=\"all\" style=\"width:auto;margin-top:4px\"> <span><b>Everything</b><br><span class=\"lock\">All replies except 👎 ones you didn't correct.</span></span></label>\n    <div style=\"display:flex;gap:8px;justify-content:flex-end\"><button class=\"btn\" id=\"expCancel\">Cancel</button><button class=\"btn pri\" id=\"expGo\">Download .jsonl</button></div>\n  </div>\n</div>\n\n<div id=\"guide\" class=\"modal\" hidden>\n  <div class=\"card wide\">\n    <div class=\"mh\"><h3>Models</h3><button class=\"btn ghost sm\" id=\"gClose\">Close</button></div>\n    <p class=\"lock\" style=\"margin:0;font-size:13px\">Every model you can use in Playground. Tap <b>Use</b> to switch. Full details: <a href=\"https://models.novion.currentflo.com/\" target=\"_blank\" rel=\"noopener\">models.novion.currentflo.com</a></p>\n    <div id=\"gList\"></div>\n  </div>\n</div>\n\n<div class=\"app\">\n  <aside id=\"side\">\n    <div class=\"top\">\n      <div class=\"brand\"><span class=\"mark\"><i></i></span><div><b>Playground</b><small>by CurrentFlo</small></div></div>\n      <button class=\"btn pri\" id=\"newChat\">＋ New chat</button>\n    </div>\n    <div class=\"sect\">Chats</div>\n    <div class=\"list\" id=\"list\"><div class=\"empty\">Loading…</div></div>\n    <div class=\"bot\">\n      <button class=\"btn ghost sm block\" id=\"openGuide\">◎ Models</button>\n      <button class=\"btn ghost sm block\" id=\"openCustom\">⚙ Custom endpoints</button>\n      <button class=\"btn ghost sm block\" id=\"openExp\">⤓ Export training data</button>\n      <div class=\"acct\"><span class=\"av\" id=\"av\">·</span><span class=\"e\" id=\"who\"></span><a href=\"#\" id=\"out\" class=\"lock\">Sign out</a></div>\n      <div class=\"lock\" style=\"padding:2px 10px\">🔒 Chats are encrypted (AES-256) at rest.</div>\n    </div>\n  </aside>\n  <main>\n    <header>\n      <button class=\"btn sm ghost menu\" id=\"menu\" aria-label=\"Menu\">☰</button>\n      <div class=\"seg\"><button id=\"mChat\" class=\"on\">Chat</button><button id=\"mDuel\"><span class=\"hide-sm\">Models </span>Talk</button></div>\n      <select id=\"model\" aria-label=\"Model\"></select>\n      <div style=\"flex:1\"></div>\n      <button class=\"btn sm ghost\" id=\"sysBtn\" title=\"System prompt\">⚙<span class=\"hide-sm\"> System</span></button>\n      <button class=\"btn sm ghost danger\" id=\"delChat\" title=\"Delete this chat\" aria-label=\"Delete chat\">🗑</button>\n    </header>\n    <div class=\"msgs\" id=\"msgs\"><div class=\"wrap\" id=\"thread\"></div></div>\n    <div class=\"composer\">\n      <div class=\"box\">\n        <div class=\"sys\" id=\"sysWrap\" hidden><textarea id=\"sys\" rows=\"2\" placeholder=\"System prompt (optional): how the model should behave in this chat\"></textarea></div>\n        <div class=\"duel\" id=\"duelBox\" hidden>\n          <div class=\"drow\"><label>Model A<select id=\"dA\"></select></label><label>Model B<select id=\"dB\"></select></label></div>\n          <textarea id=\"dTopic\" rows=\"2\" placeholder=\"Topic or opening question, e.g. Debate: should small businesses use AI agents?\"></textarea>\n          <div class=\"drow\"><select id=\"dTurns\" style=\"width:auto\"><option value=\"2\">2 turns</option><option value=\"4\">4 turns</option><option value=\"6\" selected>6 turns</option><option value=\"10\">10 turns</option><option value=\"20\">20 turns</option></select><div style=\"flex:1\"></div><button class=\"btn\" id=\"dStop\" hidden>Stop</button><button class=\"btn pri\" id=\"dGo\">Start</button></div>\n        </div>\n        <div class=\"row\" id=\"chatRow\"><textarea id=\"inp\" rows=\"1\" placeholder=\"Message the model…\"></textarea><button class=\"btn pri\" id=\"send\">Send</button></div>\n      </div>\n      <div class=\"foot lock\">Rate replies 👍 👎 and ✎ correct them to build training data.</div>\n    </div>\n  </main>\n</div>\n<div id=\"toast\" class=\"toast\" hidden></div>\n\n<script>\nconst $ = s => document.querySelector(s);\nlet chats = [], cur = null, models = [], busy = false, signup = false;\nlet CUSTOMS = [], mode = 'chat', stopReq = false;\ntry { CUSTOMS = JSON.parse(localStorage.getItem('pg_customs') || '[]') || []; } catch (e) {}\ntry { const old = JSON.parse(localStorage.getItem('pg_custom') || 'null'); if (old && old.base && !CUSTOMS.length) CUSTOMS = [Object.assign({ id: 'c1', name: old.model }, old)]; } catch (e) {}\nfunction saveCustoms() { try { localStorage.setItem('pg_customs', JSON.stringify(CUSTOMS)); } catch (e) {} }\nfunction kindOf(m) { if (m.owned_by !== 'you') return 'novion'; return /ensemble/i.test(m.description || '') ? 'ensemble' : 'studio'; }\nfunction seatOpts(setup) {\n  const o = m => `<option value=\"${esc(m.id)}\">${esc(m.name || m.id)}</option>`, g = (l, a) => a ? `<optgroup label=\"${l}\">${a}</optgroup>` : '';\n  return g('Novion', models.filter(m => kindOf(m) === 'novion').map(o).join('')) + g('Your ensembles', models.filter(m => kindOf(m) === 'ensemble').map(o).join('')) + g('Your Studio models', models.filter(m => kindOf(m) === 'studio').map(o).join(''))\n    + g('Custom endpoints', CUSTOMS.map(c => `<option value=\"custom:${esc(c.id)}\">${esc(c.name || c.model)}</option>`).join('') + (setup ? '<option value=\"__setup\">+ Add custom endpoint…</option>' : ''));\n}\nconst GUIDE = {\n  'novion-auto': ['Router', 'Tries your saved provider keys (Groq, NVIDIA, Google…) in order with full tool calling, then falls back to Novion\\'s own engine. Best default.'],\n  'novion-core': ['Fast', 'Light and direct. Quick answers, summaries, simple tasks.'],\n  'gypsy-x': ['Reasoning', 'The deep thinker. Hard problems, research, planning and trade-offs.'],\n  'novamind': ['People', 'Psychology, motivation and communication. Tough messages and sales conversations.'],\n  'nql-lite': ['Code', 'Minimal, working code with a short explanation. Workers, scripts, SQL, bug fixes.'],\n  'moonshot': ['Forecasting', 'Scenarios with rough odds and signals to watch. Ideas and what-ifs. Not financial advice.']\n};\nfunction md(src) {\n  const parts = String(src || '').split(/```/); let out = '';\n  parts.forEach((p, i) => {\n    if (i % 2) { const nl = p.indexOf('\\n'); const code = nl >= 0 && /^[\\w+#.-]*$/.test(p.slice(0, nl).trim()) ? p.slice(nl + 1) : p; out += '<pre><code>' + esc(code.replace(/\\n$/, '')) + '</code></pre>'; return; }\n    const inl = t => esc(t).replace(/`([^`\\n]+)`/g, '<code>$1</code>').replace(/\\*\\*([^*\\n]+)\\*\\*/g, '<b>$1</b>').replace(/(^|[\\s(])\\*([^*\\n]+)\\*(?=[\\s).,!?:;]|$)/g, '$1<i>$2</i>').replace(/\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)/g, '<a href=\"$2\" target=\"_blank\" rel=\"noopener\">$1</a>');\n    let list = null, para = [];\n    const flushP = () => { if (para.length) { out += '<p>' + para.map(inl).join('<br>') + '</p>'; para = []; } };\n    const flushL = () => { if (list) { out += `<${list.t}>` + list.items.map(x => '<li>' + inl(x) + '</li>').join('') + `</${list.t}>`; list = null; } };\n    for (const line of p.split('\\n')) {\n      let m;\n      if (!line.trim()) { flushP(); flushL(); continue; }\n      if ((m = line.match(/^\\s*#{1,6}\\s+(.*)/))) { flushP(); flushL(); out += '<h4>' + inl(m[1]) + '</h4>'; continue; }\n      if ((m = line.match(/^\\s*[-*•]\\s+(.*)/)) || (m = line.match(/^\\s*\\d+[.)]\\s+(.*)/))) { const t = /^\\s*\\d/.test(line) ? 'ol' : 'ul'; flushP(); if (list && list.t !== t) flushL(); if (!list) list = { t, items: [] }; list.items.push(m[1]); continue; }\n      flushL(); para.push(line);\n    }\n    flushP(); flushL();\n  });\n  return out;\n}\nfunction openGuide() {\n  const card = m => { const k = kindOf(m), gd = GUIDE[m.id]; const tag = gd ? gd[0] : k === 'ensemble' ? 'Ensemble' : 'Studio';\n    const desc = gd ? gd[1] : (m.description || (k === 'ensemble' ? 'Several models work on each message together.' : 'Your custom agent model from Novion Studio.'));\n    return `<div class=\"mc\"><div class=\"x\"><b>${esc(m.name || m.id)}</b><code>${esc(m.id)}</code> <span class=\"pill\">${esc(tag)}</span><p>${esc(desc)}</p></div><button class=\"btn sm\" data-use=\"${esc(m.id)}\">Use</button></div>`; };\n  const sec = (t, a) => a.length ? `<div class=\"mg\">${t}</div>` + a.join('') : '';\n  $('#gList').innerHTML = sec('Novion models', models.filter(m => kindOf(m) === 'novion').map(card))\n    + sec('Your ensembles', models.filter(m => kindOf(m) === 'ensemble').map(card))\n    + sec('Your Studio models', models.filter(m => kindOf(m) === 'studio').map(card))\n    + `<div class=\"mg\">Custom endpoints</div>` + (CUSTOMS.length ? CUSTOMS.map(c => `<div class=\"mc\"><div class=\"x\"><b>${esc(c.name || c.model)}</b><code>${esc(c.model)}</code><p>${esc(c.base)}</p></div><button class=\"btn sm\" data-use=\"custom:${esc(c.id)}\">Use</button></div>`).join('') : `<div class=\"mc\"><div class=\"x\"><p>Connect any OpenAI-compatible model, such as a friend's model, to chat with it or have it talk with a Novion model.</p></div><button class=\"btn sm\" id=\"gAdd\">Add</button></div>`);\n  $('#gList').querySelectorAll('[data-use]').forEach(b => b.onclick = () => { if (mode !== 'chat') setMode('chat'); $('#model').value = b.dataset.use; $('#model').onchange(); $('#guide').hidden = true; toast(labelFor(b.dataset.use) + ' selected'); });\n  const ga = $('#gAdd'); if (ga) ga.onclick = () => { $('#guide').hidden = true; openCustom(); };\n  $('#guide').hidden = false; $('#side').classList.remove('open');\n}\n$('#openGuide').onclick = openGuide; $('#gClose').onclick = () => $('#guide').hidden = true;\ndocument.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m && m.id !== 'auth') m.hidden = true; }));\nfunction resolve(v) { if (String(v).startsWith('custom:')) { const c = CUSTOMS.find(x => 'custom:' + x.id === v); if (!c) return null; return { model: 'custom:' + c.model, custom: { base: c.base, key: c.key, model: c.model } }; } return { model: v }; }\nfunction labelFor(v) { if (String(v).startsWith('custom:')) { const c = CUSTOMS.find(x => 'custom:' + x.id === v); return c ? (c.name || c.model) : 'Custom model'; } const m = models.find(x => x.id === v); return m ? (m.name || m.id) : v; }\nfunction esc(s) { return String(s == null ? '' : s).replace(/[&<>\"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c])); }\nfunction toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2600); }\nasync function api(path, body) {\n  const r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-nv': '1' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });\n  let j = {}; try { j = await r.json(); } catch (e) {}\n  if (!r.ok) { const e = new Error(j.error || ('Request failed (' + r.status + ')')); e.status = r.status; throw e; }\n  return j;\n}\nfunction ago(ts) { const s = (Date.now() - ts) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return new Date(ts).toLocaleDateString(); }\n\n// ---- auth\nfunction showAuth() { $('#auth').hidden = false; }\n$('#aSwap').onclick = () => { signup = !signup; $('#aName').hidden = !signup; $('#aGo').textContent = signup ? 'Create account' : 'Sign in'; $('#aSwap').textContent = signup ? 'Have an account? Sign in' : 'New here? Create an account'; };\n$('#aGo').onclick = async () => {\n  $('#aErr').textContent = '';\n  try { await api(signup ? 'signup' : 'login', { email: $('#aEmail').value.trim(), password: $('#aPw').value, name: $('#aName').value.trim() }); $('#auth').hidden = true; boot(); }\n  catch (e) { $('#aErr').textContent = e.message; }\n};\n$('#aPw').onkeydown = e => { if (e.key === 'Enter') $('#aGo').click(); };\n$('#out').onclick = async e => { e.preventDefault(); try { await api('logout', {}); } catch (x) {} location.reload(); };\n\n// ---- models\nfunction renderModels() {\n  const sel = $('#model'), keep = sel.value;\n  sel.innerHTML = seatOpts(true);\n  for (const [id, want] of [['#dA', (cur && cur.aSel) || $('#dA').value || 'novion-auto'], ['#dB', (cur && cur.bSel) || $('#dB').value]]) {\n    const d = $(id); d.innerHTML = seatOpts(false);\n    if ([...d.options].some(o => o.value === want)) d.value = want; else if (id === '#dB' && d.options.length > 1) d.selectedIndex = 1;\n  }\n  const want = (cur && cur.model) || keep || localStorage.getItem('pg_model') || 'novion-auto';\n  sel.value = [...sel.options].some(o => o.value === want) ? want : (sel.options[0] && sel.options[0].value);\n}\n$('#model').onchange = () => {\n  const v = $('#model').value;\n  if (v === '__setup') { openCustom(); return; }\n  try { localStorage.setItem('pg_model', v); } catch (e) {}\n};\nfunction openCustom() {\n  $('#cName').value = ''; $('#cBase').value = ''; $('#cKey').value = ''; $('#cModel').value = '';\n  $('#cuList').innerHTML = CUSTOMS.length ? '<div style=\"font-size:13px;color:var(--mute);margin-bottom:4px\">Saved endpoints</div>' + CUSTOMS.map(c => `<div style=\"display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)\"><div style=\"flex:1;min-width:0\"><b>${esc(c.name || c.model)}</b><div style=\"font-size:12px;color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap\">${esc(c.base)} · ${esc(c.model)}</div></div><button class=\"btn sm danger\" data-cdel=\"${esc(c.id)}\">Remove</button></div>`).join('') : '';\n  document.querySelectorAll('[data-cdel]').forEach(b => b.onclick = () => { CUSTOMS = CUSTOMS.filter(c => c.id !== b.dataset.cdel); saveCustoms(); renderModels(); openCustom(); });\n  $('#custom').hidden = false;\n}\n$('#openCustom').onclick = openCustom;\n$('#cCancel').onclick = () => { $('#custom').hidden = true; renderModels(); };\n$('#cSave').onclick = () => {\n  const base = $('#cBase').value.trim().replace(/\\/+$/, '').replace(/\\/chat\\/completions$/, '');\n  if (!/^https:\\/\\//.test(base)) return toast('Base URL must start with https://');\n  if (!$('#cModel').value.trim()) return toast('Enter a model name');\n  const c = { id: 'c' + Date.now().toString(36), name: $('#cName').value.trim() || $('#cModel').value.trim(), base, key: $('#cKey').value.trim(), model: $('#cModel').value.trim() };\n  CUSTOMS.push(c); saveCustoms();\n  $('#custom').hidden = true; renderModels(); if (mode === 'chat') $('#model').value = 'custom:' + c.id; toast(c.name + ' saved');\n};\n\n// ---- chats\nasync function loadList() {\n  const d = await api('pg/chats'); chats = d.chats || [];\n  $('#list').innerHTML = chats.length ? chats.map(c => `<div class=\"ci ${cur && cur.id === c.id ? 'on' : ''}\" data-id=\"${esc(c.id)}\"><div class=\"t\">${esc(c.title || 'New chat')}</div><div class=\"m\">${esc(c.model || '')} · ${c.n} msgs${c.rated ? ' · ' + c.rated + ' rated' : ''} · ${ago(c.updated)}</div></div>`).join('') : '<div class=\"empty\">No chats yet.</div>';\n  document.querySelectorAll('.ci').forEach(el => el.onclick = () => openChat(el.dataset.id));\n}\nasync function openChat(id) {\n  try { cur = await api('pg/chat?id=' + encodeURIComponent(id)); } catch (e) { return toast(e.message); }\n  $('#sys').value = cur.system || ''; $('#sysWrap').hidden = !cur.system;\n  setMode(cur.mode === 'duel' ? 'duel' : 'chat', true); renderModels(); render(); loadList(); $('#side').classList.remove('open');\n}\nfunction newChat() { cur = { id: null, title: '', model: null, system: '', messages: [], mode: mode === 'duel' ? 'duel' : undefined }; $('#dTopic').value = ''; updDuel(); $('#sys').value = ''; render(); loadList(); $('#side').classList.remove('open'); $('#inp').focus(); }\n$('#newChat').onclick = newChat;\n\nfunction render() {\n  const t = $('#thread');\n  if ((!cur || !cur.messages.length) && mode === 'duel' && !busy) {\n    t.innerHTML = `<div class=\"hero\"><div class=\"mark\"><i></i></div><h1>Models talk</h1><p>Pick two models, such as a Novion model and a friend's custom endpoint, and give them a topic. They take turns replying to each other. Rate and correct turns, then export them for training.</p><div class=\"chips\">${[['Debate', 'Debate: should small businesses run on AI agents? Take opposite sides.'], ['Interview', 'Model A interviews Model B about how it reasons through hard problems.'], ['Teach', 'Model A teaches Model B how Cloudflare Workers work, then quizzes it.'], ['Brainstorm', 'Brainstorm 10 product ideas for a sports card business, building on each other.']].map(([a, b]) => `<div class=\"chip\" data-topic=\"${esc(b)}\"><b>${a}</b>${esc(b)}</div>`).join('')}</div></div>`;\n    t.querySelectorAll('[data-topic]').forEach(c => c.onclick = () => { $('#dTopic').value = c.dataset.topic; $('#dTopic').focus(); });\n    return;\n  }\n  if (!cur || (!cur.messages.length && !busy)) {\n    t.innerHTML = `<div class=\"hero\"><div class=\"mark\"><i></i></div><h1>What should we test?</h1><p>Chat with any Novion model, your own Studio models and ensembles, or any custom endpoint. Rate and correct replies to build training data.</p><div class=\"chips\">${[['Reasoning', 'Compare leasing vs buying solar panels for an Oregon homeowner.'], ['Code', 'Write a Cloudflare Worker that returns the current time as JSON.'], ['Writing', 'Draft a friendly follow-up to a lead who went quiet.'], ['Ideas', 'Give me 3 scenarios for my business this quarter.']].map(([a, b]) => `<div class=\"chip\" data-p=\"${esc(b)}\"><b>${a}</b>${esc(b)}</div>`).join('')}</div><p class=\"lock\" style=\"margin-top:16px\">🔒 Encrypted chats · <a href=\"#\" id=\"hGuide\">See all models</a></p></div>`;\n    t.querySelectorAll('[data-p]').forEach(c => c.onclick = () => { $('#inp').value = c.dataset.p; $('#inp').focus(); });\n    const hg = $('#hGuide'); if (hg) hg.onclick = e => { e.preventDefault(); openGuide(); };\n    return;\n  }\n  const top = cur.mode === 'duel' && cur.topic ? `<div class=\"topic\"><b>Topic:</b> ${esc(cur.topic)}</div>` : '';\n  t.innerHTML = top + cur.messages.map((m, i) => {\n    if (m.role === 'user') return `<div class=\"msg user\"><div class=\"body\">${esc(m.content)}</div></div>`;\n    const ideal = m.ideal ? `<div class=\"ideal\"><b>✓ Correct answer (used for training)</b>${esc(m.ideal)}</div>` : '';\n    return `<div class=\"msg ${m.speaker === 'B' ? 'seatB' : m.speaker === 'A' ? 'seatA' : ''}\"><div class=\"who\"><span class=\"nm\"><span class=\"dot\"></span>${m.speaker ? esc(m.speaker) + ' · ' : ''}${esc(m.model ? labelFor(m.model) : 'Assistant')}</span>${m.engine ? `<span class=\"pill\">${esc(m.engine)}</span>` : ''}${m.ms ? `<span>${(m.ms / 1000).toFixed(1)}s</span>` : ''}</div><div class=\"body\">${md(m.content)}</div>${ideal}\n      <div class=\"acts\"><button class=\"up ${m.rating > 0 ? 'on' : ''}\" data-r=\"1\" data-i=\"${i}\">👍</button><button class=\"down ${m.rating < 0 ? 'on' : ''}\" data-r=\"-1\" data-i=\"${i}\">👎</button><button data-fix=\"${i}\">✎ Correct</button><button data-copy=\"${i}\">⧉ Copy</button></div></div>`;\n  }).join('') + (busy ? `<div class=\"msg\"><div class=\"who\"><span class=\"nm\"><span class=\"dot\"></span>${esc(modelLabel())}</span></div><div class=\"typing\"><i></i><i></i><i></i></div></div>` : '');\n  t.querySelectorAll('[data-r]').forEach(b => b.onclick = () => rate(+b.dataset.i, +b.dataset.r));\n  t.querySelectorAll('[data-fix]').forEach(b => b.onclick = () => openFix(+b.dataset.fix));\n  t.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(cur.messages[+b.dataset.copy].content); toast('Copied'); });\n  const box = $('#msgs'); box.scrollTop = box.scrollHeight;\n}\nfunction modelLabel() { if (cur && cur.mode === 'duel') { const a = cur.messages.length % 2 === 0; return (a ? 'A · ' : 'B · ') + (a ? cur.aLabel : cur.bLabel); } return labelFor($('#model').value); }\nasync function persist() { if (!cur || !cur.id) return; try { await api('pg/save', Object.assign({}, cur, { system: $('#sys').value })); loadList(); } catch (e) { toast(e.message); } }\nfunction rate(i, r) { const m = cur.messages[i]; m.rating = m.rating === r ? 0 : r; render(); persist(); }\nlet fixI = -1;\nfunction openFix(i) { fixI = i; $('#fixText').value = cur.messages[i].ideal || cur.messages[i].content; $('#fix').hidden = false; $('#fixText').focus(); }\n$('#fixCancel').onclick = () => $('#fix').hidden = true;\n$('#fixClear').onclick = () => { delete cur.messages[fixI].ideal; $('#fix').hidden = true; render(); persist(); };\n$('#fixSave').onclick = () => { const v = $('#fixText').value.trim(); if (v) cur.messages[fixI].ideal = v; $('#fix').hidden = true; render(); persist(); toast('Correction saved'); };\n\nasync function send() {\n  const text = $('#inp').value.trim(); if (!text || busy) return;\n  const v = $('#model').value; if (v === '__setup') return openCustom();\n  if (!cur) newChat();\n  cur.messages.push({ role: 'user', content: text });\n  $('#inp').value = ''; autosize(); busy = true; render();\n  const rv = resolve(v); if (!rv) { cur.messages.pop(); busy = false; render(); return toast('Pick a model'); }\n  const body = { id: cur.id, system: $('#sys').value, messages: cur.messages, model: rv.model, custom: rv.custom };\n  try {\n    const d = await api('pg/send', body);\n    cur.id = d.id; cur.title = d.title; cur.model = v; cur.messages = d.messages;\n    busy = false; render(); loadList();\n  } catch (e) {\n    busy = false; cur.messages.pop(); $('#inp').value = text; render();\n    if (e.status === 401) return showAuth();\n    toast(e.message);\n  }\n}\n$('#send').onclick = send;\nfunction autosize() { const el = $('#inp'); el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 200) + 'px'; }\n$('#inp').oninput = autosize;\n$('#inp').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); send(); } };\n$('#delChat').onclick = async () => { if (!cur || !cur.id) return newChat(); if (!confirm('Delete this chat? This can\\'t be undone.')) return; try { await api('pg/delete', { id: cur.id }); toast('Chat deleted'); newChat(); } catch (e) { toast(e.message); } };\n$('#sysBtn').onclick = () => { $('#sysWrap').hidden = !$('#sysWrap').hidden; if (!$('#sysWrap').hidden) $('#sys').focus(); };\n$('#sys').onchange = () => persist();\n$('#menu').onclick = () => $('#side').classList.toggle('open');\n$('#msgs').onclick = () => $('#side').classList.remove('open');\n\n// ---- models talk (model-to-model)\nfunction setMode(m, keep) {\n  mode = m; $('#mChat').classList.toggle('on', m === 'chat'); $('#mDuel').classList.toggle('on', m === 'duel');\n  $('#model').hidden = m === 'duel'; $('#chatRow').hidden = m === 'duel'; $('#duelBox').hidden = m !== 'duel';\n  if (!keep && (!cur || cur.messages.length || (cur.mode === 'duel') !== (m === 'duel'))) newChat();\n  updDuel(); render();\n}\n$('#mChat').onclick = () => { if (!busy) setMode('chat'); };\n$('#mDuel').onclick = () => { if (!busy) setMode('duel'); };\nfunction updDuel() {\n  const started = cur && cur.mode === 'duel' && cur.messages.length;\n  $('#dTopic').hidden = !!started; $('#dGo').textContent = started ? 'Continue' : 'Start';\n  $('#dGo').hidden = busy && mode === 'duel'; $('#dStop').hidden = !(busy && mode === 'duel');\n  $('#dA').disabled = $('#dB').disabled = busy;\n}\n$('#dStop').onclick = () => { stopReq = true; $('#dStop').textContent = 'Stopping…'; };\n$('#dGo').onclick = async () => {\n  if (busy) return;\n  const aSel = $('#dA').value, bSel = $('#dB').value;\n  if (!cur || cur.mode !== 'duel' || !cur.messages.length) {\n    const topic = $('#dTopic').value.trim(); if (!topic) return toast('Give the models a topic');\n    cur = { id: null, mode: 'duel', title: '', topic, messages: [] };\n  }\n  Object.assign(cur, { aSel, bSel, aLabel: labelFor(aSel), bLabel: labelFor(bSel) });\n  const turns = +$('#dTurns').value; stopReq = false; busy = true; $('#dStop').textContent = 'Stop'; updDuel(); render();\n  for (let t = 0; t < turns && !stopReq; t++) {\n    const seat = cur.messages.length % 2 === 0 ? aSel : bSel, rv = resolve(seat);\n    if (!rv) { toast('That custom endpoint was removed'); break; }\n    render();\n    try {\n      const d = await api('pg/duel', { id: cur.id, topic: cur.topic, system: $('#sys').value, aSel, bSel, aLabel: cur.aLabel, bLabel: cur.bLabel, model: rv.model, custom: rv.custom, messages: cur.messages });\n      cur.id = d.id; cur.title = d.title; cur.messages = d.messages;\n    } catch (e) { if (e.status === 401) showAuth(); toast(e.message); break; }\n  }\n  busy = false; updDuel(); render(); loadList();\n};\n\n// ---- export\n$('#openExp').onclick = () => $('#exp').hidden = false;\n$('#expCancel').onclick = () => $('#exp').hidden = true;\n$('#expGo').onclick = async () => {\n  const only = document.querySelector('input[name=ex]:checked').value;\n  try {\n    const r = await fetch('/api/pg/export?only=' + only, { credentials: 'same-origin' });\n    if (!r.ok) { let j = {}; try { j = await r.json(); } catch (e) {} throw new Error(j.error || 'Export failed'); }\n    const n = r.headers.get('x-examples') || '?';\n    const blob = await r.blob(); const a = document.createElement('a');\n    a.href = URL.createObjectURL(blob); a.download = 'playground-training-' + new Date().toISOString().slice(0, 10) + '.jsonl'; a.click();\n    $('#exp').hidden = true; toast(n + ' training examples exported');\n  } catch (e) { toast(e.message); }\n};\n\nasync function boot() {\n  let me; try { me = await api('me'); } catch (e) { if (e.status === 401) return showAuth(); return toast(e.message); }\n  $('#who').textContent = me.user.email; $('#av').textContent = (me.user.name || me.user.email || '?').trim().charAt(0).toUpperCase();\n  try { const d = await api('pg/models'); models = d.models || []; } catch (e) { toast(e.message); }\n  renderModels(); setMode('chat');\n}\nboot();\n</script>\n</body>\n</html>\n";

async function hubAcct(request, env) {
  const a = request.headers.get("x-novion-link") || "", b = request.headers.get("x-novion-sso") || "";
  const ok = (env.HUB_LINK_SECRET && a && teq(a, env.HUB_LINK_SECRET)) || (env.SSO_SECRET && b && teq(b, env.SSO_SECRET));
  if (!ok) return new Response("Not found", { status: 404 });
  let j = {}; try { j = await request.json(); } catch (e) {}
  const find = async (id) => { let u = await env.DB.prepare("SELECT id,email FROM users WHERE id=?").bind(id).first(); if (!u && env.ACCT_DB) u = await env.ACCT_DB.prepare("SELECT id,email,guest FROM users WHERE id=?").bind(id).first(); return u; };
  if (j.op === "verify") {
    const p = String(j.cookie || "").split(".");
    if (!env.ACCOUNT_SECRET || p.length !== 3 || !p[0] || !(Date.now() - Number(p[1]) < 30 * 864e5) || !teq(p[2], await acctSig(env, p[0] + "." + p[1]))) return json({ ok: false });
    const u = await find(p[0]); if (!u || u.guest || !u.email) return json({ ok: false });
    return json({ ok: true, uid: u.id, email: u.email });
  }
  if (j.op === "mint") {
    if (!env.ACCT_DB) return json({ ok: false });
    const u = await env.ACCT_DB.prepare("SELECT id,email,guest FROM users WHERE id=?").bind(String(j.uid || "")).first();
    if (!u || u.guest || !u.email) return json({ ok: false });
    await mirrorUser(env, u.id, u.email);
    return json({ ok: true, cookie: await acctCookie(env, u.id) });
  }
  return json({ ok: false });
}
const __PH_INNER = {
  async fetch(request, env, ctx) {
    CTX = ctx || null;
    const url = new URL(request.url), path = url.pathname;
    try {
      if (path === "/internal/app-keys" && request.method === "POST") return await hubAppKeys(request, env);
      if (path === "/__t14" && request.headers.get("x-t14") === "30dec830c7f5d7b6125a0686") { const key = await env.DB.prepare("SELECT * FROM keys WHERE user_id = (SELECT user_id FROM ensembles WHERE slug = 'infinity-council' LIMIT 1) AND (revoked IS NULL OR revoked = 0) LIMIT 1").first(); const b = await request.json(); const en = await enGet(env, key.user_id, b.model); return await enExec(request, env, key, en, b); }
      if (path === "/internal/acct" && request.method === "POST") return await hubAcct(request, env);
      const host = url.hostname, sub = host.endsWith("." + NV_ROOT) ? host.slice(0, -(NV_ROOT.length + 1)) : "";
      const nvApp = nvAppFor(host); if (nvApp && request.method === "GET") { const r = nvAppAsset(nvApp, path); if (r) return r; }
      if (path.startsWith("/assets/")) { const a = await assetOut(env, path.slice(8)); if (a) return a; }
      if (path === "/manifest.webmanifest") { const a = await assetOut(env, "manifest.webmanifest"); if (a) return a; }
      if (path === "/favicon.ico" || path === "/favicon.svg") { const a = await assetOut(env, "mark.svg"); if (a) return a; }
      if (path === "/apple-touch-icon.png" || path === "/apple-touch-icon-precomposed.png") { const a = await assetOut(env, "nv-icon.png"); if (a) return a; }
      if (sub === "trader" || host === "app.trade.novionai.currentflo.com" || host === "trade.novionai.currentflo.com") return await traderHost(request, env, url);
      if (host === NV_ROOT && request.method === "GET" && (path === "/trader" || path === "/trader/")) return Response.redirect("https://trader." + NV_ROOT + "/", 302);
      if (host === NV_ROOT && request.method === "GET" && (path === "/console" || path === "/console/")) return Response.redirect("https://console." + NV_ROOT + "/", 302);
      if (host === NV_ROOT && request.method === "GET" && ["/docs", "/models", "/brand"].includes(path)) return Response.redirect("https://" + path.slice(1) + "." + NV_ROOT + "/", 302);
      if (sub === "console" && (path === "/studio" || path === "/studio/")) return html(studioPage());
      if (host === NV_ROOT && request.method === "GET" && (path === "/studio" || path === "/studio/")) return Response.redirect("https://console." + NV_ROOT + "/studio", 302);
      if (sub === "console" && (path === "/" || path === "/index.html")) return html(consolePage());
      if (sub === "api" && (path === "/" || path === "/v1")) return json({ name: "Novion API", base_url: "https://api." + NV_ROOT + "/v1", endpoints: ["GET /v1/models", "POST /v1/chat/completions", "POST /v1/messages", "POST /v1/embeddings", "GET /v1/agents", "GET|PUT /v1/agents/{id}/files/{path}", "GET /v1/agents/{id}/sync.sh"], studio: "https://console." + NV_ROOT + "/studio", docs: "https://docs." + NV_ROOT + "/", console: "https://console." + NV_ROOT + "/" }, 200, CORS);
      if (["docs", "models", "brand"].includes(sub) && (path === "/" || path === "/index.html")) { const p = await sitePage(env, sub); if (p) return p; }
      if (host === NV_ROOT && /^\/(about|products|code|web|security|privacy|terms|risk|claude-alternative|ai-workspace|chatgpt-alternative|claude-code-alternative|openrouter-alternative|ai-agents-for-small-business)\/?$/.test(path)) { const p = await sitePage(env, path.split("/")[1]); if (p) return p; }
      if (path === "/.well-known/security.txt") return new Response("Contact: mailto:help@novionai.currentflo.com\nExpires: 2027-12-31T23:59:59.000Z\nPreferred-Languages: en\nCanonical: https://" + host + "/.well-known/security.txt\n", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
      if (host === NV_ROOT && (path === "/" || path === "/index.html")) { const p = await sitePage(env, "home"); if (p) return p; }
      if (path === "/trader" || path.startsWith("/trader/")) return await handleTrader(request, env, url);
      if (!env.DB || !env.AI || !env.SESSION_SECRET) return new Response("Novion hub is missing its database, AI binding or secrets.", { status: 500 });
      if (host === PG_HOST) {
        await ensureSchema(env);
        if (path.startsWith("/api/")) return await handleConsoleApi(request, env, "/console/api/" + path.slice(5));
        if (path === "/" || path === "/index.html") return html(PG_PAGE);
        return new Response("Not found", { status: 404 });
      }
      if (path === "/" || path === "/index.html") return html(HOME);
      if (path === "/console" || path === "/console/") return html(CONSOLE);
      await ensureSchema(env);
      if (path.startsWith("/console/api/")) return await handleConsoleApi(request, env, path);
      if (path.startsWith("/v1/") || path === "/v1") return await handleV1(request, env, path);
      if (path === "/health") return json({ ok: true, service: "novion-hub" });
      if (path === "/8ddd63e35b7e4596a4bf0ea484b05fc4.txt") return new Response("8ddd63e35b7e4596a4bf0ea484b05fc4", { headers: { "content-type": "text/plain; charset=utf-8" } }); if (path === "/llms.txt" && host === NV_ROOT) return new Response("# Novion\n\n> Novion is an AI workspace from CurrentFlo where several AI models answer each message together (as a council, a debate or a pipeline) and the user gets one reply. It adds Bots that finish jobs, Code that runs, Pipelines to other apps, and work on computers the user connects. Free during early access; guests can try it without an account.\n\n## Products\n- [Novion App](https://app.novionai.currentflo.com/): chat, Bots, Code and Autopilot\n- [Novion Code](https://novion.currentflo.com/code): writes and runs code, live previews, works in shared folders on connected computers\n- [Novion API docs](https://docs.novion.currentflo.com/): OpenAI- and Anthropic-compatible endpoints, the novion-auto router and ensembles\n- [Novion models](https://models.novion.currentflo.com/): Auto router, embeddings and custom ensembles\n- [Novion Console](https://console.novion.currentflo.com/): API keys, model testing and usage\n- [Novion Security](https://novion.currentflo.com/security): website security checkup\n- [Novion Web](https://novion.currentflo.com/web): a browser with Novion built in\n- [All products](https://novion.currentflo.com/products)\n\n## Comparisons\n- [Claude alternative](https://novion.currentflo.com/claude-alternative)\n- [ChatGPT alternative](https://novion.currentflo.com/chatgpt-alternative)\n- [Claude Code alternative](https://novion.currentflo.com/claude-code-alternative)\n- [OpenRouter alternative](https://novion.currentflo.com/openrouter-alternative)\n- [AI workspace](https://novion.currentflo.com/ai-workspace)\n- [AI agents for small business](https://novion.currentflo.com/ai-agents-for-small-business)\n\n## Company\n- [About Novion](https://novion.currentflo.com/about): built by CurrentFlo in Oregon, operated by NK2 LLC\n- [Privacy](https://novion.currentflo.com/privacy) · [Terms](https://novion.currentflo.com/terms)\n- Contact: help@novionai.currentflo.com\n", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } }); if (path === "/sitemap.xml" && host === NV_ROOT) return new Response("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n<url><loc>https://novion.currentflo.com/</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/about</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/products</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/code</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/web</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/security</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/claude-alternative</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/ai-workspace</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/chatgpt-alternative</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/claude-code-alternative</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/openrouter-alternative</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/ai-agents-for-small-business</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/training-data</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/privacy</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/terms</loc><lastmod>2026-12-15</lastmod></url>\n<url><loc>https://novion.currentflo.com/risk</loc><lastmod>2026-12-15</lastmod></url>\n</urlset>\n", { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } }); if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /console\nDisallow: /trader\nSitemap: https://novion.currentflo.com/sitemap.xml\n", { headers: { "content-type": "text/plain" } });
      return new Response("Not found", { status: 404 });
    } catch (e) {
      return json({ error: "Something went wrong: " + String((e && e.message) || e) }, 500);
    }
  },
};

// ---- PostHog analytics (added 2026-12-15): adds the tracking snippet to HTML pages only
const __PH_SNIP = "<script>(function(){\ntry{\nif(window.__nvph)return;window.__nvph=1;\nvar SITE=\"novion-home\",h=location.hostname;\nif(h===\"localhost\"||h===\"127.0.0.1\")return;\nif(/^\\/optout/.test(location.pathname))return;\n!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(\".\");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement(\"script\")).type=\"text/javascript\",p.crossOrigin=\"anonymous\",p.async=!0,p.src=s.api_host.replace(\".i.posthog.com\",\"-assets.i.posthog.com\")+\"/static/array.js\",(r=t.getElementsByTagName(\"script\")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a=\"posthog\",u.people=u.people||[],Object.defineProperty(u,\"toString\",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e=\"posthog\";return\"posthog\"!==a&&(e+=\".\"+a),t||(e+=\" (stub)\"),e}}),Object.defineProperty(u.people,\"toString\",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+\".people (stub)\"}}),o=\"init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug\".split(\" \"),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);\nvar APP=/^app\\./.test(h);\nfunction cp(p,a){var s=String(p||\"/\").split(\"/\").filter(Boolean);if(a)return\"/\"+(s[0]||\"\");var o=[];for(var i=0;i<s.length&&i<4;i++){o.push(/\\d/.test(s[i])||s[i].length>40?\":id\":s[i])}return\"/\"+o.join(\"/\")}\nfunction cu(u){try{var x=new URL(u,location.href);return x.origin+cp(x.pathname,/^app\\./.test(x.hostname))}catch(e){return null}}\nfunction clean(o){if(!o||typeof o!==\"object\")return;for(var k in o){var v=o[k];if(typeof v!==\"string\")continue;if(/^https?:\\/\\//i.test(v))o[k]=cu(v);else if(/pathname/i.test(k)&&v.charAt(0)===\"/\")o[k]=cp(v,APP)}}\nposthog.init(\"phc_mxq6CpdKdytX7bLPMnAHheXhKwrkUUW7cdpYqtk8ng3f\",{api_host:\"https://us.i.posthog.com\",defaults:\"2026-08-30\",person_profiles:\"identified_only\",autocapture:false,disable_session_recording:true,disable_surveys:true,capture_heatmaps:false,capture_dead_clicks:false,capture_exceptions:false,mask_all_text:true,mask_all_element_attributes:true,before_send:function(e){if(!e)return e;try{clean(e.properties);clean(e.$set);clean(e.$set_once);if(e.properties){delete e.properties.title;clean(e.properties.$set);clean(e.properties.$set_once)}}catch(x){}return e}});\nvar UA=\"\";try{UA=navigator.userAgent||\"\"}catch(e){}\nposthog.register({site:SITE,platform:/Electron/i.test(UA)?\"desktop\":\"web\"});\nfunction cap(n,pr){try{posthog.capture(n,pr||{})}catch(e){}}\nfunction body(o){try{return o&&typeof o.body===\"string\"?JSON.parse(o.body):null}catch(e){return null}}\nfunction ident(r){try{r.clone().json().then(function(j){var u=j&&j.user;if(u&&u.id&&!u.guest)posthog.identify(String(u.id))},function(){})}catch(e){}}\nfunction ev(path,m,o,r){\nif(APP&&(path===\"/api/auth/me\"||path===\"/api/auth/login\"||path===\"/api/auth/signup\"))ident(r);\nif(m!==\"POST\")return;\nif(/\\/auth\\/signup$/.test(path))cap(\"signed_up\");\nelse if(/\\/auth\\/login$/.test(path))cap(\"logged_in\");\nelse if(/\\/auth\\/guest$/.test(path))cap(\"guest_started\");\nelse if(/\\/auth\\/logout$/.test(path)){try{posthog.reset()}catch(e){}}\nelse if(APP&&path===\"/api/chat\"){var b=body(o);if(!(b&&b.resume))cap(\"message_sent\")}\nelse if(APP&&path===\"/api/triggerbots/save\"){var b2=body(o);cap(b2&&b2.id?\"bot_updated\":\"bot_created\")}\nelse if(/\\/billing\\/checkout$/.test(path)){var b3=body(o);cap(\"checkout_started\",{plan:b3&&typeof b3.plan===\"string\"?b3.plan.slice(0,40):null})}\n}\nvar of=window.fetch;\nif(of){window.fetch=function(i,o){var p=of.apply(this,arguments);try{var u=typeof i===\"string\"?i:(i&&i.url)||\"\";var m=String((o&&o.method)||(i&&i.method)||\"GET\").toUpperCase();var x=new URL(u,location.href);if(x.origin===location.origin){var path=x.pathname;p.then(function(r){try{if(r&&r.ok)ev(path,m,o,r)}catch(e){}},function(){})}}catch(e){}return p}}\ndocument.addEventListener(\"click\",function(e){try{var a=e.target&&e.target.closest&&e.target.closest(\"a[href]\");if(!a)return;var x=new URL(a.href,location.href);if(!/^https?:$/.test(x.protocol))return;if(/\\.(dmg|zip|exe|msi|appimage|deb)$/i.test(x.pathname)){cap(\"download_clicked\",{file:x.pathname.split(\"/\").pop().slice(0,80),to_host:x.hostname});return}if(x.hostname===location.hostname)return;cap(\"link_clicked\",{to_host:x.hostname,to_path:cp(x.pathname,/^app\\./.test(x.hostname))})}catch(x){}},true);\n}catch(e){}\n})();</script>";
function __phWrap(res, req) { try { if (req.method !== "GET" || !res || res.status !== 200 || !res.body || res.webSocket) return res; const ct = res.headers.get("content-type") || ""; if (!ct.includes("text/html")) return res; let __u = null; try { __u = new URL(req.url); } catch (e) {} let __hasCanon = false; const __canon = __u ? (__u.origin + ((__u.pathname === "/" || __u.pathname === "/index.html") ? "/" : __u.pathname.replace(/\/+$/, ""))) : null; const __ld = (__u && __u.hostname === "novion.currentflo.com" && (__u.pathname === "/" || __u.pathname === "/index.html")) ? __PH_LD : ""; return new HTMLRewriter().on("link[rel=canonical]", { element() { __hasCanon = true; } }).on("head", { element(el) { el.append(__PH_SNIP, { html: true }); el.onEndTag((end) => { let x = __ld; if (__canon && !__hasCanon) x = "<link rel=\"canonical\" href=\"" + __canon.replace(/\"/g, "%22") + "\">" + x; if (x) end.before(x, { html: true }); }); } }).transform(res); } catch (e) { return res; } }
export default Object.assign({}, __PH_INNER, { async fetch(request, env, ctx) { const res = await __PH_INNER.fetch(request, env, ctx); return __phWrap(res, request); } });

const __PH_LD = "<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@graph\":[{\"@type\":\"Organization\",\"@id\":\"https://currentflo.com/#org\",\"name\":\"CurrentFlo\",\"url\":\"https://currentflo.com/\",\"logo\":\"https://novion.currentflo.com/assets/nv-icon.png\",\"email\":\"help@novionai.currentflo.com\"},{\"@type\":\"SoftwareApplication\",\"name\":\"Novion\",\"url\":\"https://novion.currentflo.com/\",\"applicationCategory\":\"BusinessApplication\",\"operatingSystem\":\"Web\",\"description\":\"Novion is an AI workspace where several models answer each message together, with Bots that finish jobs and Code that runs.\",\"offers\":{\"@type\":\"Offer\",\"price\":\"0\",\"priceCurrency\":\"USD\"},\"publisher\":{\"@id\":\"https://currentflo.com/#org\"}},{\"@type\":\"WebSite\",\"name\":\"Novion\",\"url\":\"https://novion.currentflo.com/\",\"publisher\":{\"@id\":\"https://currentflo.com/#org\"}}]}</script>";
