import { joinPage, applicationsPage, careersApi } from "./careers.js";
import { plusApi, plusHook, plusTick, plusAfter, PLUS_CLIENT } from "./crm-plus.js";
// CurrentFlo — currentflo.com (Cloudflare Worker + D1)
// Routes: / landing · /map prospecting map · /optout · /privacy · /api/*

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS homes (id INTEGER PRIMARY KEY, owner TEXT, address TEXT, city TEXT, lat REAL, lng REAL, year_built INTEGER, sqft INTEGER, value_band TEXT, tenure INTEGER, owner_occupied INTEGER, household TEXT, interests TEXT, buying TEXT, solar INTEGER, insurance INTEGER, roof INTEGER, reasons TEXT, status TEXT DEFAULT 'new', suppressed INTEGER DEFAULT 0, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS outcomes (id INTEGER PRIMARY KEY AUTOINCREMENT, home_id INTEGER, outcome TEXT, note TEXT, created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS pros (id INTEGER PRIMARY KEY, name TEXT, title TEXT, seniority TEXT, department TEXT, company TEXT, industry TEXT, company_size TEXT, city TEXT, state TEXT, work_email TEXT, work_phone TEXT, email_status TEXT, suppressed INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS ins_leads (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT DEFAULT (datetime('now')), first_name TEXT, last_name TEXT, phone TEXT, email TEXT, city TEXT, state TEXT, zip TEXT, policy_type TEXT, face_amount TEXT, age INTEGER, tobacco TEXT, best_time TEXT, status TEXT DEFAULT 'new', notes TEXT DEFAULT '', data TEXT, consent INTEGER, source TEXT, user_agent TEXT)`,
  `CREATE TABLE IF NOT EXISTS doors (id INTEGER PRIMARY KEY AUTOINCREMENT, lat REAL, lng REAL, address TEXT, city TEXT, state TEXT, zip TEXT, owner_raw TEXT, owner_source TEXT, team_id INTEGER DEFAULT 1, first_name TEXT, last_name TEXT, phone TEXT, email TEXT, disposition TEXT, appt_at TEXT, system_size TEXT, utility TEXT, avg_bill TEXT, project_type TEXT, setter TEXT, closer TEXT, notes TEXT DEFAULT '', created_by TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS knocks (id INTEGER PRIMARY KEY AUTOINCREMENT, team_id INTEGER DEFAULT 1, door_id INTEGER, disposition TEXT, rep TEXT, note TEXT, created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS teams (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, code TEXT UNIQUE, is_guest INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, team_id INTEGER, name TEXT, email TEXT UNIQUE, pass_hash TEXT, salt TEXT, role TEXT, created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER, expires_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS saved (id INTEGER PRIMARY KEY AUTOINCREMENT, pro_id INTEGER UNIQUE, created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS buyers (team_id INTEGER PRIMARY KEY, business_name TEXT, contact_name TEXT, phone TEXT, email TEXT, license_no TEXT, license_states TEXT, website TEXT, status TEXT DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS buyer_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, team_id INTEGER, industry TEXT DEFAULT 'insurance', states TEXT DEFAULT '', zips TEXT DEFAULT '', daily_cap INTEGER DEFAULT 5, exclusive INTEGER DEFAULT 1, price_cents INTEGER, active INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS lead_sales (id INTEGER PRIMARY KEY AUTOINCREMENT, lead_id INTEGER, team_id INTEGER, order_id INTEGER, price_cents INTEGER, exclusive INTEGER, status TEXT DEFAULT 'delivered', return_reason TEXT, buyer_status TEXT DEFAULT 'new', buyer_notes TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')), UNIQUE(lead_id, team_id))`,
  `CREATE TABLE IF NOT EXISTS suppression (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, address TEXT, city TEXT, email TEXT, source TEXT, created_at TEXT DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS api_keys (id INTEGER PRIMARY KEY AUTOINCREMENT, team_id INTEGER, user_id INTEGER, key_hash TEXT UNIQUE, label TEXT, prefix TEXT, revoked INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')), last_used TEXT)`,
  `CREATE TABLE IF NOT EXISTS novion_link (team_id INTEGER PRIMARY KEY, code TEXT, key_id INTEGER, user_id INTEGER, created_at TEXT DEFAULT (datetime('now')))`,
];

// ---------- demo data (fictional people, fictional streets) ----------
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function demoHomes() {
  const r = rng(42), pick = a => a[Math.floor(r() * a.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const gauss = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
  const sample = (a, n) => { const c = [...a], o = []; while (o.length < n) o.push(c.splice(Math.floor(r() * c.length), 1)[0]); return o; };
  const towns = [["Molalla", 45.1476, -122.5773, 0.018, 170], ["Silverton", 45.0052, -122.7832, 0.018, 170], ["Salem", 44.9429, -123.0351, 0.035, 260]];
  const first = ["James","Mary","Robert","Linda","Michael","Sarah","David","Karen","Daniel","Emily","Chris","Jessica","Matt","Ashley","Josh","Amanda","Ryan","Megan","Tyler","Hannah","Kevin","Rachel","Brian","Lauren","Eric","Nicole","Adam","Kayla","Jason","Brooke"];
  const last = ["Anders","Baker","Carter","Dalton","Ellis","Foster","Grant","Hayes","Irwin","Jensen","Keller","Larson","Morgan","Nolan","Olsen","Parker","Quinn","Reed","Sutton","Tate"];
  const streets = ["Sample","Example","Placeholder","Fictional","Testing","Mockup","Prototype","Sandbox"], sfx = ["St","Ave","Ln","Dr","Ct","Way"];
  const hh = ["Family with kids","Young couple","Empty nesters","Retired couple","Single professional","Multigenerational"];
  const interests = ["Hunting","Fishing","Camping","Gardening","Home improvement","Golf","Cooking","Pets","Sports fan","Travel","Fitness","Crafts","Boating","Off-road","Tech"];
  const buying = ["Shops online often","Bargain hunter","Premium brands","Home & garden spender","Outdoor gear buyer","Auto enthusiast","Eco-conscious","Early adopter"];
  const values = ["$250k–350k","$350k–450k","$450k–550k","$550k–700k","$700k+"];
  const cl = x => Math.max(1, Math.min(99, Math.round(x)));
  const out = []; let id = 0;
  for (const [city, la, lo, sp, n] of towns) for (let k = 0; k < n; k++) {
    id++;
    const yb = int(1955, 2023), occ = r() < 0.78, ten = int(0, 30), h = pick(hh), bu = sample(buying, 2), bill = int(90, 320);
    let s = 30 + (occ ? 25 : -20) + Math.min(30, (bill - 90) / 8) + (bu.includes("Eco-conscious") ? 10 : 0) + (yb > 1985 && yb < 2018 ? 8 : -5) + int(-8, 8);
    const sr = []; if (occ) sr.push("Owner-occupied"); else sr.push("Likely renter — owner must approve");
    if (bill > 200) sr.push(`High est. power bill (~$${bill}/mo)`); if (bu.includes("Eco-conscious")) sr.push("Eco-conscious buyer"); if (yb < 1985) sr.push("Older roof may need work first");
    let ins = 30 + (["Family with kids","Young couple"].includes(h) ? 25 : 0) + (ten < 4 ? 15 : 0) + (occ ? 10 : 0) + int(-8, 8);
    const ir = []; if (["Family with kids","Young couple"].includes(h)) ir.push(h); if (ten < 4) ir.push("Recent home purchase (new mortgage)"); if (h === "Retired couple") { ir.push("Final expense candidate"); ins += 10; }
    const rf = 20 + Math.min(50, (2024 - yb) * 0.9) + int(-8, 8) + (occ ? 10 : 0);
    const rr = [`Built ${yb}`]; if (yb < 1995) rr.push("Roof likely original");
    out.push({ id, owner: `${pick(first)} ${pick(last)} (demo)`, address: `${int(100, 9999)} ${pick(streets)} ${pick(sfx)}`, city,
      lat: +(la + gauss() * sp * 0.6).toFixed(6), lng: +(lo + gauss() * sp * 0.8).toFixed(6), year_built: yb, sqft: int(9, 38) * 100,
      value_band: pick(values), tenure: ten, owner_occupied: occ ? 1 : 0, household: h, interests: sample(interests, 3).join(", "), buying: bu.join(", "),
      solar: cl(s), insurance: cl(ins), roof: cl(rf), reasons: JSON.stringify({ solar: sr, insurance: ir.length ? ir : ["Average fit"], roof: rr }) });
  }
  return out;
}

function demoPros() {
  const r = rng(7), pick = a => a[Math.floor(r() * a.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const first = ["Alex","Jordan","Taylor","Morgan","Casey","Riley","Jamie","Avery","Cameron","Drew","Logan","Parker","Quinn","Reese","Skyler","Blake","Dana","Elliot","Harper","Kendall","Marissa","Nathan","Olivia","Peter","Sofia","Trevor","Vanessa","Wesley","Yvonne","Zach"];
  const last = ["Abbott","Brennan","Calloway","Delgado","Everett","Fairbanks","Gallagher","Holloway","Ingram","Jamison","Kowalski","Lindqvist","Mercer","Nakamura","Okafor","Pruitt","Ramsey","Sorensen","Thorne","Vasquez","Whitaker","Yates"];
  const companies = [
    ["Cascade Solar Co.","Solar & renewable energy","51–200"],["Willamette Roofing Group","Construction & roofing","11–50"],["Pacific Northwest Mutual Agency","Insurance","11–50"],
    ["Silver Falls Realty","Real estate","11–50"],["Molalla Valley Builders","Construction & roofing","11–50"],["Evergreen Home Loans","Mortgage & lending","51–200"],
    ["Bridgeport HVAC Services","Home services","11–50"],["Columbia Pest Pros","Home services","1–10"],["Summit Windows & Doors","Home services","11–50"],
    ["Salem Family Insurance","Insurance","1–10"],["Rogue River Energy","Solar & renewable energy","201–500"],["Timberline Property Mgmt","Real estate","51–200"],
    ["Oregon Trail Credit Union","Financial services","201–500"],["Northstar Marketing Co.","Marketing & advertising","11–50"],["Mt. Hood Outdoor Supply","Retail","51–200"]];
  const roles = [["Owner","Owner","Executive"],["CEO","C-level","Executive"],["VP of Sales","VP","Sales"],["Sales Manager","Manager","Sales"],["Sales Representative","Individual contributor","Sales"],
    ["Marketing Director","Director","Marketing"],["Operations Manager","Manager","Operations"],["Office Manager","Manager","Operations"],["Licensed Agent","Individual contributor","Sales"],
    ["Project Manager","Manager","Operations"],["Purchasing Manager","Manager","Purchasing"],["HR Manager","Manager","Human resources"]];
  const cities = ["Portland","Salem","Eugene","Bend","Medford","Molalla","Silverton","Oregon City","Beaverton","Hillsboro"];
  const out = [];
  for (let id = 1; id <= 400; id++) {
    const fn = pick(first), ln = pick(last), [co, ind, size] = pick(companies), [title, sen, dep] = pick(roles);
    const dom = co.toLowerCase().replace(/[^a-z]/g, "").slice(0, 18) + ".example";
    out.push({ id, name: `${fn} ${ln}`, title, seniority: sen, department: dep, company: co, industry: ind, company_size: size, city: pick(cities), state: "OR",
      work_email: `${fn[0].toLowerCase()}${ln.toLowerCase()}@${dom}`, work_phone: `(503) 555-01${String(int(0, 99)).padStart(2, "0")}`, email_status: r() < 0.8 ? "Verified" : "Likely" });
  }
  return out;
}


// ---------- auth helpers ----------
const b64u = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rand = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async t => b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
async function hashPw(pw, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  return b64u(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, k, 256));
}
async function newSession(db, userId) {
  const token = rand(32);
  await db.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,datetime('now','+60 days'))").bind(await sha256(token), userId).run();
  return token;
}
async function getAuth(req, env) {
  const h = req.headers.get("authorization") || "";
  if (h.startsWith("Bearer cfk_")) {
    const k = await env.DB.prepare("SELECT k.id key_id, k.label key_label, u.id user_id, u.name, u.email, u.role, u.team_id, t.name team_name, t.code team_code, t.is_guest FROM api_keys k JOIN users u ON u.id=k.user_id JOIN teams t ON t.id=k.team_id WHERE k.key_hash=? AND k.revoked=0 AND t.is_guest=0").bind(await sha256(h.slice(7).trim())).first();
    if (!k) return null;
    await env.DB.prepare("UPDATE api_keys SET last_used=datetime('now') WHERE id=?").bind(k.key_id).run();
    k.via_key = 1; k.name = (k.name || "API") + " via " + (k.key_label || "API key");
    return k;
  }
  if (h.startsWith("Bearer ")) {
    const row = await env.DB.prepare("SELECT u.id user_id, u.name, u.email, u.role, u.team_id, t.name team_name, t.code team_code, t.is_guest FROM sessions s JOIN users u ON u.id=s.user_id JOIN teams t ON t.id=u.team_id WHERE s.token_hash=? AND s.expires_at>datetime('now')").bind(await sha256(h.slice(7).trim())).first();
    return row || null;
  }
  const key = req.headers.get("x-admin-key") || "", want = env.ADMIN_KEY || "";
  let diff = want.length === key.length && want.length >= 16 ? 0 : 1; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ key.charCodeAt(i);
  if (!diff) return { user_id: 0, name: (req.headers.get("x-rep") || "Admin").slice(0, 60), role: "owner", team_id: 1, team_name: "CurrentFlo", is_guest: 0 };
  return null;
}

let ready = false;
async function ensureDb(db) {
  if (ready) return;
  await db.batch(SCHEMA.map(s => db.prepare(s)));
  for (const m of ["ALTER TABLE doors ADD COLUMN team_id INTEGER DEFAULT 1", "ALTER TABLE knocks ADD COLUMN team_id INTEGER DEFAULT 1", "ALTER TABLE ins_leads ADD COLUMN consent_v INTEGER DEFAULT 1", "ALTER TABLE ins_leads ADD COLUMN consent_text TEXT", "ALTER TABLE ins_leads ADD COLUMN ip TEXT", "ALTER TABLE doors ADD COLUMN property TEXT", "ALTER TABLE doors ADD COLUMN osm_id TEXT", "ALTER TABLE doors ADD COLUMN interests TEXT", "ALTER TABLE doors ADD COLUMN lead_id INTEGER", "ALTER TABLE doors ADD COLUMN source TEXT"]) { try { await db.prepare(m).run(); } catch (e) {} }
  await db.prepare("INSERT OR IGNORE INTO teams (id,name,code) VALUES (1,'CurrentFlo',?)").bind(rand(6)).run();
  const { n } = await db.prepare("SELECT COUNT(*) n FROM homes").first();
  if (n === 0) {
    const cols = ["id","owner","address","city","lat","lng","year_built","sqft","value_band","tenure","owner_occupied","household","interests","buying","solar","insurance","roof","reasons"];
    const stmt = db.prepare(`INSERT OR IGNORE INTO homes (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`);
    const rows = demoHomes();
    for (let i = 0; i < rows.length; i += 100) await db.batch(rows.slice(i, i + 100).map(h => stmt.bind(...cols.map(c => h[c]))));
  }
  const pc = await db.prepare("SELECT COUNT(*) n FROM pros").first();
  if (pc.n === 0) {
    const cols = ["id","name","title","seniority","department","company","industry","company_size","city","state","work_email","work_phone","email_status"];
    const stmt = db.prepare(`INSERT OR IGNORE INTO pros (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`);
    const rows = demoPros();
    for (let i = 0; i < rows.length; i += 100) await db.batch(rows.slice(i, i + 100).map(h => stmt.bind(...cols.map(c => h[c]))));
  }
  ready = true;
}

// ---------- lead marketplace ----------
const PRICES = { insurance: { exclusive: 3500, shared: 1500 } }; // cents per lead
const MAX_SHARED = 3, RETURN_HOURS = 72;
const RETURN_REASONS = ["Wrong or disconnected phone", "Fake or junk info", "Duplicate of a lead I already have", "Outside my licensed states", "Under 18"];
const CONSENT_V2 = "By checking this box, I agree that CurrentFlo and up to three licensed insurance agents or agencies it matches me with (listed at currentflo.com/partners) may contact me about life insurance at the phone number and email above, including by calls and texts made with an autodialer or prerecorded voice. Consent is not a condition of purchase. Message and data rates may apply. Reply STOP to opt out.";
const csv = s => String(s || "").toUpperCase().split(/[\s,]+/).filter(Boolean);

// Sends one lead to matching buyers. Exclusive orders win; otherwise up to MAX_SHARED shared buyers.
async function routeLead(db, leadId) {
  const L = await db.prepare("SELECT id, state, zip, email, consent_v FROM ins_leads WHERE id=?").bind(leadId).first();
  if (!L || (L.consent_v || 1) < 2) return [];
  if (L.email && await db.prepare("SELECT id FROM suppression WHERE lower(email)=lower(?) LIMIT 1").bind(L.email).first()) return [];
  if (await db.prepare("SELECT id FROM lead_sales WHERE lead_id=? LIMIT 1").bind(leadId).first()) return [];
  const { results: orders } = await db.prepare(`SELECT o.*, (SELECT COUNT(*) FROM lead_sales s WHERE s.order_id=o.id AND date(s.created_at,'-8 hours')=date('now','-8 hours')) today
    FROM buyer_orders o JOIN buyers b ON b.team_id=o.team_id WHERE o.active=1 AND b.status='approved' AND o.industry='insurance'`).all();
  const st = String(L.state || "").toUpperCase(), zip = String(L.zip || "").slice(0, 5);
  const fit = orders.filter(o => o.today < o.daily_cap && (!csv(o.states).length || csv(o.states).includes(st)) && (!csv(o.zips).length || csv(o.zips).includes(zip)))
    .sort((a, b) => a.today - b.today || Math.random() - 0.5);
  const seen = new Set(), pick = [];
  const ex = fit.find(o => o.exclusive);
  if (ex) pick.push(ex); else for (const o of fit) { if (!seen.has(o.team_id)) { seen.add(o.team_id); pick.push(o); } if (pick.length >= MAX_SHARED) break; }
  for (const o of pick) await db.prepare("INSERT OR IGNORE INTO lead_sales (lead_id,team_id,order_id,price_cents,exclusive) VALUES (?,?,?,?,?)").bind(leadId, o.team_id, o.id, o.price_cents, o.exclusive).run();
  return pick.map(o => o.team_id);
}

async function partnerList(env) {
  await ensureDb(env.DB);
  return (await env.DB.prepare("SELECT business_name, license_states, website FROM buyers WHERE status='approved' ORDER BY business_name").all()).results;
}

// ---------- SEO lead pages ----------
const SEO_SERVICES = [
  { slug: "life-insurance", name: "Life Insurance", type: "", short: "life insurance",
    what: "Life insurance pays a tax-free benefit to the people you choose if you pass away. It can replace income, pay off a mortgage, cover college or simply make sure your family is not left with bills.",
    who: "Parents, homeowners, business owners and anyone with people who depend on their income." },
  { slug: "term-life-insurance", name: "Term Life Insurance", type: "Term Life", short: "term life insurance",
    what: "Term life covers you for a set period, usually 10, 20 or 30 years. It is the most affordable way to get a large amount of coverage while your family needs it most.",
    who: "Young families, new homeowners and anyone who wants the most coverage for the lowest monthly cost." },
  { slug: "whole-life-insurance", name: "Whole Life Insurance", type: "Whole Life", short: "whole life insurance",
    what: "Whole life lasts your entire life, with a fixed premium and a cash value that grows over time. You can borrow against the cash value later.",
    who: "People who want permanent coverage, a guaranteed benefit and a policy that builds value." },
  { slug: "final-expense-insurance", name: "Final Expense Insurance", type: "Final Expense", short: "final expense insurance",
    what: "Final expense is a small whole life policy, usually $5,000 to $50,000, designed to cover funeral costs, medical bills and other end-of-life expenses so family members do not have to.",
    who: "Seniors and retirees, often ages 50 to 85, who want simple coverage with easy qualifying." },
  { slug: "mortgage-protection-insurance", name: "Mortgage Protection Insurance", type: "Term Life", short: "mortgage protection insurance",
    what: "Mortgage protection is life insurance sized to your home loan, so your family can keep the house if something happens to you. Many policies also include living benefits for serious illness.",
    who: "Homeowners with a mortgage, especially those who just bought or refinanced." },
  { slug: "iul-insurance", name: "Indexed Universal Life (IUL)", type: "Indexed Universal Life (IUL)", short: "indexed universal life insurance",
    what: "Indexed universal life is permanent coverage with cash value that earns interest tied to a market index, with a floor that protects against losses. Premiums and coverage can be adjusted over time.",
    who: "People who want lifelong coverage plus long-term, tax-advantaged cash value growth." },
];
const SEO_CITIES = (s => s.split("|").map(x => { const [n, st, co] = x.split(","); return { name: n, st, county: co, slug: (n + "-" + st).toLowerCase().replace(/[^a-z0-9]+/g, "-") }; }))(
  "Portland,OR,Multnomah|Salem,OR,Marion|Eugene,OR,Lane|Gresham,OR,Multnomah|Hillsboro,OR,Washington|Bend,OR,Deschutes|Beaverton,OR,Washington|Medford,OR,Jackson|Springfield,OR,Lane|Corvallis,OR,Benton|Albany,OR,Linn|Tigard,OR,Washington|Lake Oswego,OR,Clackamas|Keizer,OR,Marion|Grants Pass,OR,Josephine|Oregon City,OR,Clackamas|McMinnville,OR,Yamhill|Redmond,OR,Deschutes|Tualatin,OR,Washington|West Linn,OR,Clackamas|Woodburn,OR,Marion|Forest Grove,OR,Washington|Newberg,OR,Yamhill|Wilsonville,OR,Clackamas|Roseburg,OR,Douglas|Klamath Falls,OR,Klamath|Ashland,OR,Jackson|Milwaukie,OR,Clackamas|Sherwood,OR,Washington|Happy Valley,OR,Clackamas|Central Point,OR,Jackson|Canby,OR,Clackamas|Hermiston,OR,Umatilla|Pendleton,OR,Umatilla|Lebanon,OR,Linn|Dallas,OR,Polk|Coos Bay,OR,Coos|The Dalles,OR,Wasco|Molalla,OR,Clackamas|Silverton,OR,Marion|Estacada,OR,Clackamas|Sandy,OR,Clackamas|Mount Angel,OR,Marion|Stayton,OR,Marion|Monmouth,OR,Polk|Astoria,OR,Clatsop|Newport,OR,Lincoln|Seattle,WA,King|Spokane,WA,Spokane|Tacoma,WA,Pierce|Vancouver,WA,Clark|Bellevue,WA,King|Kent,WA,King|Everett,WA,Snohomish|Renton,WA,King|Spokane Valley,WA,Spokane|Federal Way,WA,King|Yakima,WA,Yakima|Kirkland,WA,King|Bellingham,WA,Whatcom|Auburn,WA,King|Kennewick,WA,Benton|Redmond,WA,King|Pasco,WA,Franklin|Marysville,WA,Snohomish|Olympia,WA,Thurston|Camas,WA,Clark|Battle Ground,WA,Clark|Longview,WA,Cowlitz");
const ST_NAME = { OR: "Oregon", WA: "Washington" };
const SITE = "https://currentflo.com";
const SEO_CSS = `<style>
body{background:#040B1F;color:#EAF2FF;--muted:#8FA3C7;--line:rgba(255,255,255,.09)}
body:before{content:'';position:fixed;inset:0;z-index:-2;background:radial-gradient(60% 50% at 85% 0,rgba(0,255,236,.14),transparent 70%),radial-gradient(50% 50% at 0 40%,rgba(1,56,161,.4),transparent 70%),#040B1F}
body:after{content:'';position:fixed;inset:0;z-index:-1;background-image:linear-gradient(rgba(0,255,236,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(0,255,236,.045) 1px,transparent 1px);background-size:48px 48px;mask-image:radial-gradient(70% 60% at 50% 15%,#000,transparent)}
a{color:#00FFEC}.logo{color:#fff}header{display:flex;justify-content:space-between;align-items:center;padding:18px 24px;max-width:1100px;margin:auto}
.cta{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:14px 22px;border-radius:12px;font-weight:700;text-decoration:none;font-size:15px;color:#fff;border:0;cursor:pointer;background:linear-gradient(135deg,#0138A1,#00C8E0 60%,#00FFEC);box-shadow:0 0 0 1px rgba(0,255,236,.35),0 10px 30px rgba(0,200,230,.3)}
main{max-width:1100px;margin:auto;padding:10px 24px 40px}.crumbs{font-size:13px;color:#8FA3C7;margin:6px 0 18px}.crumbs a{color:#8FA3C7;text-decoration:none}
.hero{display:grid;grid-template-columns:1.2fr .9fr;gap:36px;align-items:start}h1{font-size:clamp(32px,5vw,52px);line-height:1.04;margin:0 0 16px;letter-spacing:-.03em}h1 span{background:linear-gradient(90deg,#fff,#00FFEC 60%,#2E6BFF);-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{font-size:18px;color:#A9BADB;line-height:1.6}.box{background:rgba(10,27,61,.8);border:1px solid rgba(0,255,236,.25);border-radius:20px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.45),0 0 40px rgba(0,200,230,.12)}
.box h2{margin:0 0 4px;font-size:22px}.box p{margin:0 0 14px;color:#8FA3C7;font-size:14px}.box label{display:block;font-size:12px;font-weight:600;color:#8FA3C7;margin:12px 0 6px}
.box input,.box select{width:100%;padding:13px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#EAF2FF;font:inherit;font-size:16px}.box select option{color:#0B1220}.box .cta{width:100%;margin-top:16px}
.fine{font-size:12px;color:#6F82A8;line-height:1.5;margin-top:12px}
section{margin-top:54px}section h2{font-size:28px;margin:0 0 12px;letter-spacing:-.02em}section p{color:#A9BADB;line-height:1.7;max-width:760px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.steps div{padding:20px;border-radius:18px;background:rgba(255,255,255,.04);border:1px solid var(--line)}.steps b{display:block;color:#00FFEC;font:700 12px 'Space Grotesk';letter-spacing:.14em;margin-bottom:8px}.steps h3{margin:0 0 6px}.steps p{margin:0;font-size:14px}
details{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:10px;background:rgba(255,255,255,.03)}summary{cursor:pointer;font-weight:600}details p{margin:10px 0 0}
.links{display:flex;flex-wrap:wrap;gap:8px}.links a{padding:8px 12px;border-radius:999px;border:1px solid var(--line);text-decoration:none;color:#C9D6EE;font-size:14px;background:rgba(255,255,255,.03)}.links a:hover{border-color:#00FFEC;color:#00FFEC}
footer{border-top:1px solid var(--line)!important}footer a{color:#8FA3C7!important}
@media(max-width:860px){.hero{grid-template-columns:1fr}.steps{grid-template-columns:1fr}}
</style>`;
const hx = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function seoHead(title, desc, path, ld) {
  return HEAD(hx(title)).replace("<title>", `<meta name="description" content="${hx(desc)}"><link rel="canonical" href="${SITE}${path}"><meta property="og:title" content="${hx(title)}"><meta property="og:description" content="${hx(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:type" content="website"><meta name="robots" content="index,follow">${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""}<title>`) + SEO_CSS;
}
function seoFaq(svc, c) {
  const where = `${c.name}, ${ST_NAME[c.st]}`;
  return [
    [`How much does ${svc.short} cost in ${c.name}?`, `Price depends mainly on your age, health, tobacco use, the coverage amount and the type of policy. The fastest way to know your price is to compare quotes. Licensed agents serving ${where} can show you options from several carriers.`],
    [`Do I need a medical exam?`, `Not always. Many carriers offer no-exam policies, especially for term life and final expense. An agent will tell you which options fit your health and age.`],
    [`Is there any cost to request quotes?`, `No. Requesting quotes through CurrentFlo is free and you are never obligated to buy.`],
    [`Who will contact me?`, `CurrentFlo and up to three licensed insurance agents or agencies we match you with. They are listed on our partners page. You can reply STOP or opt out at any time.`],
  ];
}
function seoPage(svc, c) {
  const path = `/quotes/${svc.slug}/${c.slug}`, where = `${c.name}, ${c.st}`, stn = ST_NAME[c.st];
  const title = `${svc.name} Quotes in ${where} | CurrentFlo`;
  const desc = `Compare ${svc.short} quotes in ${c.name}, ${stn}. Free, no obligation. Licensed agents serving ${c.county} County reach out with options from multiple carriers.`;
  const faq = seoFaq(svc, c);
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Quotes", item: SITE + "/quotes" }, { "@type": "ListItem", position: 2, name: svc.name, item: SITE + "/quotes/" + svc.slug }, { "@type": "ListItem", position: 3, name: where, item: SITE + path }] },
    { "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }] };
  const near = SEO_CITIES.filter(x => x.st === c.st && x.slug !== c.slug).sort((a, b) => (b.county === c.county) - (a.county === c.county) || a.name.localeCompare(b.name)).slice(0, 12);
  const opts = SEO_SERVICES.map(s => `<option value="${hx(s.type)}"${s.slug === svc.slug ? " selected" : ""}>${hx(s.name)}</option>`).join("");
  return `${seoHead(title, desc, path, ld)}</head><body>
<header>${LOGO}<a class="cta" href="/insurance?ref=${encodeURIComponent(path)}" style="padding:10px 16px">Get quotes</a></header>
<main><div class="crumbs"><a href="/quotes">Quotes</a> › <a href="/quotes/${svc.slug}">${hx(svc.name)}</a> › ${hx(where)}</div>
<div class="hero"><div><h1>${hx(svc.name)} quotes in <span>${hx(c.name)}, ${hx(stn)}</span></h1>
<p class="lead">Compare ${hx(svc.short)} options from multiple carriers without the runaround. Tell us a little about yourself and a licensed agent serving ${hx(c.county)} County will reach out with real quotes.</p>
<p class="lead" style="font-size:15px">${hx(svc.what)}</p></div>
<form class="box" action="/insurance" method="get"><h2>Start your free quote</h2><p>Takes about 2 minutes. No obligation.</p>
<label>Coverage type</label><select name="type">${opts}</select>
<label>ZIP code</label><input name="zip" inputmode="numeric" maxlength="5" pattern="[0-9]{5}" placeholder="ZIP code" required>
<input type="hidden" name="city" value="${hx(c.name)}"><input type="hidden" name="state" value="${c.st}"><input type="hidden" name="ref" value="${hx(path)}">
<button class="cta" type="submit">See my options →</button><div class="fine">Free to use. You choose whether to be contacted on the next screen.</div></form></div>
<section><h2>Who ${hx(svc.short)} is for</h2><p>${hx(svc.who)} If you live or work in ${hx(c.name)} or nearby in ${hx(c.county)} County, you can compare options from home.</p></section>
<section><h2>How it works</h2><div class="steps"><div><b>01</b><h3>Tell us the basics</h3><p>Coverage type, amount and a few health questions. No Social Security number.</p></div><div><b>02</b><h3>Get matched</h3><p>We match you with up to three licensed agents serving ${hx(where)}.</p></div><div><b>03</b><h3>Compare and decide</h3><p>Review real quotes from multiple carriers. Buy only if it is right for you.</p></div></div></section>
<section><h2>${hx(svc.name)} in ${hx(c.name)}: common questions</h2>${faq.map(([q, a]) => `<details><summary>${hx(q)}</summary><p>${hx(a)}</p></details>`).join("")}</section>
<section><h2>Other coverage in ${hx(c.name)}</h2><div class="links">${SEO_SERVICES.filter(s => s.slug !== svc.slug).map(s => `<a href="/quotes/${s.slug}/${c.slug}">${hx(s.name)}</a>`).join("")}</div></section>
<section><h2>${hx(svc.name)} near ${hx(c.name)}</h2><div class="links">${near.map(x => `<a href="/quotes/${svc.slug}/${x.slug}">${hx(x.name)}</a>`).join("")}</div></section>
</main>${FOOT}</body></html>`;
}
function seoService(svc) {
  const path = `/quotes/${svc.slug}`, title = `${svc.name} Quotes in Oregon & Washington | CurrentFlo`, desc = `Compare ${svc.short} quotes in Oregon and Washington. Pick your city to get matched with licensed agents.`;
  const by = st => SEO_CITIES.filter(c => c.st === st).map(c => `<a href="${path}/${c.slug}">${hx(c.name)}</a>`).join("");
  return `${seoHead(title, desc, path)}</head><body><header>${LOGO}<a class="cta" href="/insurance?ref=${encodeURIComponent(path)}" style="padding:10px 16px">Get quotes</a></header>
<main><div class="crumbs"><a href="/quotes">Quotes</a> › ${hx(svc.name)}</div><h1>${hx(svc.name)} <span>quotes by city</span></h1><p class="lead">${hx(svc.what)}</p>
<section><h2>Oregon</h2><div class="links">${by("OR")}</div></section><section><h2>Washington</h2><div class="links">${by("WA")}</div></section></main>${FOOT}</body></html>`;
}
function seoIndex() {
  const title = "Insurance Quotes by City — Oregon & Washington | CurrentFlo", desc = "Free life, term, whole life, final expense, mortgage protection and IUL quotes across Oregon and Washington.";
  return `${seoHead(title, desc, "/quotes")}</head><body><header>${LOGO}<a class="cta" href="/insurance?ref=%2Fquotes" style="padding:10px 16px">Get quotes</a></header>
<main><h1>Find coverage <span>in your city</span></h1><p class="lead">Pick a type of coverage, then your city. Licensed agents near you will reach out with real quotes.</p>
${SEO_SERVICES.map(s => `<section><h2><a href="/quotes/${s.slug}" style="color:#fff;text-decoration:none">${hx(s.name)}</a></h2><p>${hx(s.what)}</p><div class="links">${SEO_CITIES.filter(c => ["Portland", "Salem", "Eugene", "Bend", "Molalla", "Seattle", "Vancouver", "Spokane"].includes(c.name)).map(c => `<a href="/quotes/${s.slug}/${c.slug}">${hx(c.name)}, ${c.st}</a>`).join("")}<a href="/quotes/${s.slug}">All cities →</a></div></section>`).join("")}</main>${FOOT}</body></html>`;
}
function sitemap() {
  const u = ["/", "/apps", ...READY_APPS.map(x => "/apps/" + x.id), "/pricing", "/about", "/join", "/quotes", "/insurance", "/solar", "/buyers", "/partners", "/search", "/privacy", "/solar/areas"].concat(["salem","keizer","silverton","molalla","woodburn","canby","oregon-city","mount-angel","stayton","sublimity","dallas","monmouth","independence","albany","corvallis","wilsonville","mcminnville","newberg","estacada","sandy"].map(c => "/solar/" + c)).concat(SEO_SERVICES.map(s => "/quotes/" + s.slug)).concat(SEO_SERVICES.flatMap(s => SEO_CITIES.map(c => `/quotes/${s.slug}/${c.slug}`)));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${u.map(p => `<url><loc>${SITE}${p}</loc><changefreq>weekly</changefreq></url>`).join("")}</urlset>`;
}
const ROBOTS = `User-agent: *\nAllow: /\nAllow: /apps\nDisallow: /api/\nDisallow: /app\nDisallow: /crm\nDisallow: /leads\nDisallow: /applications\nSitemap: ${SITE}/sitemap.xml\n`;
function seoRoute(p) {
  if (p === "/quotes") return html(seoIndex());
  const m = p.match(/^\/quotes\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/);
  if (!m) return null;
  const svc = SEO_SERVICES.find(s => s.slug === m[1]); if (!svc) return null;
  if (!m[2]) return html(seoService(svc));
  const c = SEO_CITIES.find(x => x.slug === m[2]); if (!c) return null;
  return html(seoPage(svc, c));
}

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const html = b => new Response(b, { headers: { "content-type": "text/html;charset=utf-8" } });
const OUTCOMES = { not_home: "Not home", not_interested: "Not interested", follow_up: "Follow up", appointment: "Appointment set", sold: "Sold", do_not_contact: "Do not contact" };

// ---------- MCP server: POST /mcp (Streamable HTTP, JSON responses) ----------
// Auth: Authorization: Bearer cfk_... (a CurrentFlo API key from CRM → Connect). Every tool runs as that key's user,
// through the same /api/app routes the CRM uses, so team scoping, suppression and Do Not Contact rules all apply.
const MCP_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const STATUS_LABEL = { LEAD: "Lead", APPT: "Appointment", CB: "Follow up", SOLD: "Customer", DNS: "Do not contact", NH: "No answer", NI: "Not interested", U: "Unqualified" };
const KIND_LABEL = { CALL: "Call", TEXT: "Text", EMAIL: "Email", NOTE: "Note", MEET: "Meeting" };
const STATUS_IN = ["LEAD", "APPT", "CB", "SOLD", "DNS"];
const NOVION_HOOK = "https://app.novionai.currentflo.com/hook/crm/";
const MCP_ST = { type: "string", enum: STATUS_IN, description: "LEAD = Lead, APPT = Appointment, CB = Follow up, SOLD = Customer, DNS = Do not contact (also adds them to the suppression list)" };
const MCP_CONTACT = {
  first_name: { type: "string" }, last_name: { type: "string" }, phone: { type: "string" }, email: { type: "string" },
  address: { type: "string", description: "Street address" }, city: { type: "string" }, state: { type: "string", description: "2-letter state" }, zip: { type: "string" },
  source: { type: "string", description: "Where the contact came from: referral, event, call, quote form…" },
  project_type: { type: "string", description: "Product they want, e.g. Life insurance" },
  interests: { type: "array", items: { type: "string" }, description: "Things the person said they want" },
  setter: { type: "string", description: "Rep the contact is assigned to" },
};
const MCP_TOOLS = [
  { name: "crm_summary", title: "CRM summary", description: "Pipeline counts by status, overdue and upcoming follow-ups, new contacts this week and the latest activity.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true } },
  { name: "search_contacts", title: "Search contacts", description: "Search CRM contacts by name, phone, email, address, city, ZIP or interest, optionally filtered by status. Newest activity first.", inputSchema: { type: "object", properties: { query: { type: "string" }, status: MCP_ST, limit: { type: "integer", minimum: 1, maximum: 100, description: "Default 25" } } }, annotations: { readOnlyHint: true } },
  { name: "get_contact", title: "Get contact", description: "One contact's full record: details, notes, interests, appointment and activity timeline.", inputSchema: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] }, annotations: { readOnlyHint: true } },
  { name: "create_contact", title: "Create contact", description: "Add a person to the CRM. Only add people who gave their info or asked to be contacted. Needs a name, phone, email or address. People on the do-not-contact list are refused.", inputSchema: { type: "object", properties: Object.assign({ status: MCP_ST, notes: { type: "string" }, follow_up: { type: "string", description: "Follow-up date and time, YYYY-MM-DDTHH:MM" } }, MCP_CONTACT) }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "update_contact", title: "Update contact", description: "Change a contact's details, status or appointment. notes_append adds a dated line to their notes.", inputSchema: { type: "object", properties: Object.assign({ id: { type: "integer" }, status: MCP_ST, appt_at: { type: "string", description: "Appointment or callback, YYYY-MM-DDTHH:MM. Empty string clears it." }, notes_append: { type: "string" } }, MCP_CONTACT), required: ["id"] }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "log_activity", title: "Log activity", description: "Log a call, text, email, meeting or note on a contact. follow_up also schedules a callback and moves them to Follow up.", inputSchema: { type: "object", properties: { id: { type: "integer" }, kind: { type: "string", enum: ["CALL", "TEXT", "EMAIL", "MEET", "NOTE"] }, note: { type: "string" }, follow_up: { type: "string", description: "YYYY-MM-DDTHH:MM" } }, required: ["id", "kind"] }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "list_follow_ups", title: "Follow-ups", description: "Overdue follow-ups and upcoming appointments and callbacks.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true } },
  { name: "lead_inbox", title: "Lead inbox", description: "Opted-in quote requests waiting to be added to the CRM.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true } },
  { name: "import_lead", title: "Import lead", description: "Move a lead from the inbox into the CRM as a Lead. Merges with an existing contact at the same address.", inputSchema: { type: "object", properties: { lead_id: { type: "integer" } }, required: ["lead_id"] }, annotations: { readOnlyHint: false, destructiveHint: false } },
];
const MCP_INSTRUCTIONS = "CurrentFlo CRM: contacts, pipeline, follow-ups and opted-in quote leads for this team. Search before creating to avoid duplicates. Never add people who did not give their info or ask to be contacted, and never contact anyone marked Do not contact. Dates use YYYY-MM-DDTHH:MM in the team's local time.";

async function novionHook(env, code, body) {
  const init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  const r = env.NOVION ? await env.NOVION.fetch(new Request(NOVION_HOOK + code, init)) : await fetch(NOVION_HOOK + code, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Novion answered " + r.status);
  return j;
}
async function mcpApi(env, auth, path, body) {
  const r = await WORKER.fetch(new Request(SITE + path, { method: body === undefined ? "GET" : "POST", headers: { authorization: auth, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed (" + r.status + ")");
  return j;
}
function mcpContact(c) {
  const o = { id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.owner_raw || "", status: c.disposition ? STATUS_LABEL[c.disposition] || c.disposition : null };
  for (const k of ["phone", "email", "address", "city", "state", "zip", "appt_at", "source", "project_type", "setter", "updated_at"]) if (c[k]) o[k] = c[k];
  let it = []; try { it = JSON.parse(c.interests || "[]"); } catch (e) {}
  if (it.length) o.interests = it;
  return o;
}
async function mcpSuppressed(env, v) {
  if (v.email && await env.DB.prepare("SELECT id FROM suppression WHERE lower(email)=lower(?) LIMIT 1").bind(v.email).first()) return true;
  if (v.address && await env.DB.prepare("SELECT id FROM suppression WHERE lower(trim(address))=lower(trim(?)) AND (coalesce(city,'')='' OR ?='' OR lower(city)=lower(?)) LIMIT 1").bind(v.address, v.city || "", v.city || "").first()) return true;
  return false;
}
async function mcpTool(env, auth, name, a) {
  a = a && typeof a === "object" ? a : {};
  const fields = () => { const v = {}; for (const k of Object.keys(MCP_CONTACT)) if (a[k] !== undefined && a[k] !== null) v[k] = k === "interests" ? JSON.stringify((Array.isArray(a[k]) ? a[k] : [a[k]]).map(x => String(x).slice(0, 40)).slice(0, 20)) : String(a[k]).trim(); return v; };
  const status = s => { if (s == null || s === "") return undefined; s = String(s).toUpperCase(); if (!STATUS_IN.includes(s)) throw new Error("status must be one of " + STATUS_IN.join(", ")); return s; };
  const id = () => { const n = Number(a.id); if (!Number.isInteger(n) || n <= 0) throw new Error("id must be a contact id from search_contacts"); return n; };
  const when = s => { s = String(s || "").trim(); if (s && !/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2})?/.test(s)) throw new Error("Use dates like 2026-11-12T10:00"); return s.replace(" ", "T").slice(0, 16); };
  const act = k => ({ contact_id: k.door_id, contact: [k.first_name, k.last_name].filter(Boolean).join(" ") || k.owner_raw || k.address || "", kind: KIND_LABEL[k.disposition] || STATUS_LABEL[k.disposition] || k.disposition, by: k.rep, note: k.note || "", at: k.created_at });
  if (name === "crm_summary") {
    const s = await mcpApi(env, auth, "/api/app/crm/summary");
    const counts = {}; for (const [k, n] of Object.entries(s.counts)) counts[STATUS_LABEL[k] || k] = n;
    return { counts, new_this_week: s.week, overdue_follow_ups: s.overdue.map(mcpContact), upcoming: s.upcoming.slice(0, 15).map(mcpContact), recent_activity: s.recent.slice(0, 10).map(act) };
  }
  if (name === "search_contacts") {
    const { contacts } = await mcpApi(env, auth, "/api/app/crm/contacts");
    const q = String(a.query || "").toLowerCase().trim(), st = status(a.status), lim = Math.min(100, Math.max(1, Number(a.limit) || 25));
    const digits = q.replace(/[^0-9]/g, "");
    const hit = contacts.filter(c => (!st || c.disposition === st) && (!q || [c.first_name, c.last_name, c.owner_raw, c.email, c.address, c.city, c.zip, c.interests, c.source, c.project_type].join(" ").toLowerCase().includes(q) || (digits.length >= 4 && String(c.phone || "").replace(/[^0-9]/g, "").includes(digits))));
    return { total: hit.length, contacts: hit.slice(0, lim).map(mcpContact) };
  }
  if (name === "get_contact") {
    const r = await mcpApi(env, auth, "/api/app/door?id=" + id());
    return Object.assign(mcpContact(r.door), { notes: r.door.notes || "", created_at: r.door.created_at, activity: r.knocks.map(k => ({ kind: KIND_LABEL[k.disposition] || STATUS_LABEL[k.disposition] || k.disposition, by: k.rep, note: k.note || "", at: k.created_at })) });
  }
  if (name === "create_contact") {
    const v = fields(), s = status(a.status) || "LEAD";
    if (!(v.first_name || v.last_name || v.phone || v.email || v.address)) throw new Error("Add a name, phone, email or address");
    if (await mcpSuppressed(env, v)) throw new Error("This person is on the do-not-contact list, so they can't be added.");
    v.source = v.source || "Novion"; if (a.notes) v.notes = String(a.notes).slice(0, 4000);
    const fu = when(a.follow_up);
    const r = await mcpApi(env, auth, "/api/app/door", Object.assign(v, { disposition: s, knock_note: "Added by AI assistant" }));
    if (fu) await mcpApi(env, auth, "/api/app/crm/activity", { door_id: r.id, kind: "NOTE", note: "Follow-up scheduled", follow_up: fu });
    return { ok: true, id: r.id, status: STATUS_LABEL[fu && s === "LEAD" ? "CB" : s] };
  }
  if (name === "update_contact") {
    const cid = id(), v = fields(), s = status(a.status);
    if (s) v.disposition = s;
    if (a.appt_at !== undefined) v.appt_at = when(a.appt_at);
    if (a.notes_append) { const r = await mcpApi(env, auth, "/api/app/door?id=" + cid); v.notes = ((r.door.notes ? r.door.notes + "\n" : "") + new Date().toLocaleDateString("en-US") + " " + String(a.notes_append).slice(0, 1000)).slice(-4000); }
    if (!Object.keys(v).length) throw new Error("Nothing to update");
    await mcpApi(env, auth, "/api/app/door", Object.assign({ id: cid, log: !!s, knock_note: s ? "Status changed by AI assistant" : "" }, v));
    return { ok: true, id: cid, updated: Object.keys(v) };
  }
  if (name === "log_activity") {
    const kind = String(a.kind || "").toUpperCase();
    await mcpApi(env, auth, "/api/app/crm/activity", { door_id: id(), kind, note: String(a.note || ""), follow_up: when(a.follow_up) });
    return { ok: true, id: Number(a.id), logged: KIND_LABEL[kind] || kind };
  }
  if (name === "list_follow_ups") {
    const s = await mcpApi(env, auth, "/api/app/crm/summary");
    return { overdue: s.overdue.map(mcpContact), upcoming: s.upcoming.map(mcpContact) };
  }
  if (name === "lead_inbox") {
    const { leads } = await mcpApi(env, auth, "/api/app/crm/inbox");
    return { total: leads.length, leads, note: "Each lead opted in to be contacted. Respect their best time to call and any STOP replies." };
  }
  if (name === "import_lead") {
    const r = await mcpApi(env, auth, "/api/app/crm/import", { lead_id: Number(a.lead_id) });
    return { ok: true, contact_id: r.id };
  }
  throw new Error("Unknown tool: " + name);
}
async function mcpRoute(req, env) {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, mcp-session-id, mcp-protocol-version", "access-control-allow-methods": "POST, GET, DELETE, OPTIONS", "access-control-expose-headers": "mcp-session-id" };
  const out = (body, status, extra) => new Response(body == null ? null : JSON.stringify(body), { status: status || 200, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors, extra || {}) });
  if (req.method === "OPTIONS" || req.method === "DELETE") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return out({ name: "CurrentFlo CRM", how: "POST MCP JSON-RPC here with Authorization: Bearer <CurrentFlo API key from CRM → Connect>" }, 405, { allow: "POST" });
  await ensureDb(env.DB);
  const auth = req.headers.get("authorization") || "";
  const A = auth.startsWith("Bearer cfk_") ? await getAuth(req, env) : null;
  if (!A) return out({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Add a CurrentFlo API key (CRM → Connect → Create key) as a Bearer token." } }, 401, { "www-authenticate": 'Bearer realm="CurrentFlo CRM"' });
  let msg; try { msg = await req.json(); } catch (e) { return out({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  const handle = async m => {
    if (!m || typeof m !== "object" || typeof m.method !== "string") return { jsonrpc: "2.0", id: m && m.id != null ? m.id : null, error: { code: -32600, message: "Invalid request" } };
    if (m.id === undefined || m.id === null) return null; // notification
    const ok = result => ({ jsonrpc: "2.0", id: m.id, result }), bad = (code, message) => ({ jsonrpc: "2.0", id: m.id, error: { code, message } });
    const P = m.params || {};
    if (m.method === "initialize") return ok({ protocolVersion: MCP_VERSIONS.includes(P.protocolVersion) ? P.protocolVersion : MCP_VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: "currentflo-crm", title: "CurrentFlo CRM", version: "1.0.0" }, instructions: MCP_INSTRUCTIONS });
    if (m.method === "ping") return ok({});
    if (m.method === "tools/list") return ok({ tools: MCP_TOOLS });
    if (m.method === "resources/list") return ok({ resources: [] });
    if (m.method === "prompts/list") return ok({ prompts: [] });
    if (m.method === "tools/call") {
      if (!MCP_TOOLS.some(t => t.name === P.name)) return bad(-32602, "Unknown tool: " + P.name);
      try { const r = await mcpTool(env, auth, P.name, P.arguments); return ok({ content: [{ type: "text", text: JSON.stringify(r) }], structuredContent: r, isError: false }); }
      catch (e) { return ok({ content: [{ type: "text", text: String(e && e.message || e) }], isError: true }); }
    }
    return bad(-32601, "Method not found: " + m.method);
  };
  const sid = { "mcp-session-id": req.headers.get("mcp-session-id") || rand(18) };
  if (Array.isArray(msg)) { const r = (await Promise.all(msg.map(handle))).filter(Boolean); return r.length ? out(r, 200, sid) : new Response(null, { status: 202, headers: Object.assign({}, cors, sid) }); }
  const r = await handle(msg);
  return r ? out(r, 200, sid) : new Response(null, { status: 202, headers: Object.assign({}, cors, sid) });
}

const PARENT_HOME = "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>CurrentFlo | One Platform. Every Business. Endless Flow.</title>\n<meta name=\"description\" content=\"CurrentFlo makes Novion, the AI workspace that answers, writes code and sends Bots to do the job. Based in Portland, Oregon.\">\n<meta property=\"og:title\" content=\"CurrentFlo\"><meta property=\"og:description\" content=\"One Platform. Every Business. Endless Flow.\"><meta property=\"og:image\" content=\"https://currentflo.com/logo.png\"><meta name=\"theme-color\" content=\"#f7fafe\">\n<link rel=\"icon\" href=\"/logo.png\">\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n<link href=\"https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap\" rel=\"stylesheet\">\n<style>\n:root{--navy:#081333;--ink:#4a5878;--blue:#1560ee;--cyan:#0fd0ff;--green:#19e6a8;--bg:#f7fafe;--line:#e0e9f7;\n--grad:linear-gradient(120deg,#1560ee 0%,#0fd0ff 55%,#19e6a8 100%)}\n*{box-sizing:border-box;margin:0}\nhtml{scroll-behavior:smooth}\nbody{font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:var(--navy);background:var(--bg);line-height:1.6;overflow-x:hidden}\na{color:inherit;text-decoration:none}\n.wrap{max-width:1120px;margin:0 auto;padding:0 24px;position:relative}\n.blob{position:fixed;border-radius:50%;filter:blur(90px);opacity:.45;z-index:-1;animation:drift 18s ease-in-out infinite alternate}\n.b1{width:520px;height:520px;background:#0fd0ff;top:-160px;left:-120px}\n.b2{width:460px;height:460px;background:#19e6a8;top:30%;right:-160px;animation-delay:-6s;opacity:.35}\n.b3{width:520px;height:520px;background:#1560ee;bottom:-220px;left:25%;animation-delay:-11s;opacity:.25}\n@keyframes drift{to{transform:translate(70px,50px) scale(1.15)}}\n.progress{position:fixed;top:0;left:0;height:3px;width:0;background:var(--grad);z-index:50}\nnav{position:sticky;top:12px;z-index:10;margin-top:14px;display:flex;align-items:center;justify-content:space-between;padding:10px 14px 10px 18px;\nbackground:rgba(255,255,255,.7);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.9);border-radius:18px;box-shadow:0 8px 32px rgba(21,96,238,.10)}\n.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:21px;letter-spacing:-.02em}\n.brand img{width:38px;height:auto}\n.g,.brand span{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;background-size:200% auto;animation:shine 6s linear infinite}\n@keyframes shine{to{background-position:200% center}}\nnav .links{display:flex;gap:6px;font-size:14px;font-weight:600;color:var(--ink)}\nnav .links a{padding:8px 14px;border-radius:12px;transition:.2s}\nnav .links a:hover,nav .links a.on{background:#eaf4ff;color:var(--blue)}\n@media(max-width:640px){nav .links a:not(:last-child){display:none}}nav .links a{white-space:nowrap}\nnav .links a.cta,nav .links a.cta:hover{background:var(--grad);color:#041033;margin-left:6px}\n.nvd{max-width:820px}\n.nvd-win{border-radius:20px;overflow:hidden;background:#07090d;border:1px solid #1d2430;box-shadow:0 24px 60px rgba(8,19,51,.28);text-align:left}\n.nvd-bar{display:flex;align-items:center;gap:7px;padding:12px 16px;border-bottom:1px solid #1d2430;color:#8d94a3;font-size:13px;font-weight:600}\n.nvd-bar i{width:10px;height:10px;border-radius:50%;background:#2a3140}.nvd-bar span{margin-left:8px}\n.nvd-body{padding:20px;min-height:300px;display:flex;flex-direction:column;gap:14px;color:#eef1f6;font-size:15px}\n.nvd-u{align-self:flex-end;max-width:85%;background:#131a26;border:1px solid #232c3b;border-radius:16px 16px 4px 16px;padding:10px 14px;min-height:44px}\n.nvd-cur{display:inline-block;width:2px;height:1em;background:#22d3ee;margin-left:2px;vertical-align:-2px;animation:nvdb 1s steps(2) infinite}\n@keyframes nvdb{50%{opacity:0}}\n.nvd-a{display:flex;flex-direction:column;gap:8px}\n.nvd-st{color:#8d94a3;font-size:13.5px}.nvd-st div:before{content:\"✓\";color:#22d3ee;margin-right:8px}\n.nvd-out{opacity:0;transform:translateY(8px);transition:.45s;border:1px solid #232c3b;border-radius:14px;background:#0d1118;padding:14px}\n.nvd-out.on{opacity:1;transform:none}.nvd-out b{display:block;margin-bottom:8px;font-size:14px}\n.nvd-out p{margin:0;color:#c5ccd8;font-size:14px}\n.nvd-out pre{margin:0;font:13px/1.5 ui-monospace,Menlo,monospace;color:#b9f3ff;white-space:pre-wrap}\n.nvd-pv{border-radius:10px;overflow:hidden;border:1px solid #232c3b;background:#fff;color:#111}\n.nvd-pv .t{background:#3b2414;color:#fff;padding:16px;font-weight:800;font-size:17px}\n.nvd-pv .t small{display:block;font-weight:500;opacity:.8;font-size:12px;margin-top:2px}\n.nvd-pv .r{display:flex;gap:8px;padding:10px}.nvd-pv .r i{flex:1;height:34px;border-radius:8px;background:#f0e6dc}\n.nvd-try{display:flex;gap:10px;margin-top:18px;flex-wrap:wrap}\n.nvd-try input{flex:1;min-width:220px;padding:15px 18px;border-radius:16px;border:1.5px solid var(--line);background:#fff;font:inherit;font-size:16px;color:var(--navy)}\n.nvd-try input:focus{outline:2px solid var(--cyan);outline-offset:1px}\n.nvd-try .btn{border:0;cursor:pointer;font-family:inherit}\n.nvd-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}\n.nvd-chips button{font:inherit;font-size:13px;font-weight:600;padding:8px 14px;border-radius:99px;border:1px solid var(--line);background:#fff;color:var(--navy);cursor:pointer}\n.nvd-chips button:hover{border-color:var(--cyan)}\n.nvd-note{margin-top:12px;font-size:13px;color:var(--ink)}\n.hero{text-align:center;padding:70px 0 70px;position:relative}\n.logo{width:170px;margin-bottom:10px;animation:float 5s ease-in-out infinite;filter:drop-shadow(0 18px 30px rgba(21,96,238,.28))}\n@keyframes float{50%{transform:translateY(-12px)}}\n.tag{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--blue);background:#fff;border:1px solid var(--line);border-radius:99px;padding:7px 16px;margin:14px 0 20px;box-shadow:0 4px 14px rgba(21,96,238,.08)}\n.tag:before{content:\"\";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--green);margin-right:8px;box-shadow:0 0 0 0 rgba(25,230,168,.7);animation:pulse 2s infinite}\n@keyframes pulse{70%{box-shadow:0 0 0 10px rgba(25,230,168,0)}100%{box-shadow:0 0 0 0 rgba(25,230,168,0)}}\nh1{font-size:clamp(40px,7.5vw,78px);line-height:1.02;letter-spacing:-.04em;font-weight:800}\n.sub{max-width:640px;margin:24px auto 34px;color:var(--ink);font-size:19px}\n.btn{display:inline-block;padding:15px 28px;border-radius:16px;font-weight:700;font-size:15px;transition:.25s}\n.btn.p{background:var(--grad);color:#041033;box-shadow:0 12px 30px rgba(21,96,238,.3)}\n.btn.p:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(21,96,238,.38)}\n.btn.s{border:1.5px solid var(--line);background:rgba(255,255,255,.8);margin-left:10px}\n.btn.s:hover{border-color:var(--cyan);transform:translateY(-3px)}\n.badge{display:block;margin:38px auto 0;width:min(340px,80%);height:auto;filter:drop-shadow(0 12px 24px rgba(8,19,51,.18));transition:.3s}\n.badge:hover{transform:translateY(-3px) scale(1.02)}\n.waves{position:absolute;left:50%;transform:translateX(-50%);bottom:-10px;width:100vw;height:120px;z-index:-1;opacity:.9}\n.waves path{animation:wave 9s ease-in-out infinite alternate}\n.waves path:nth-child(2){animation-duration:12s;animation-direction:alternate-reverse}\n@keyframes wave{to{transform:translateX(-60px)}}\n.ticker{overflow:hidden;border-block:1px solid var(--line);background:rgba(255,255,255,.55);backdrop-filter:blur(8px);margin:10px 0 0;white-space:nowrap;mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)}\n.ticker div{display:inline-block;padding:14px 0;animation:tick 38s linear infinite}\n.ticker span{font-weight:700;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink);margin:0 22px}\n.ticker span:after{content:\"\";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--grad);margin-left:44px;vertical-align:middle}\n@keyframes tick{to{transform:translateX(-50%)}}\nsection{padding:64px 0}\n.eyebrow{font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--blue);margin-bottom:8px}\nh2{font-size:clamp(30px,4.2vw,44px);letter-spacing:-.03em;line-height:1.1;margin-bottom:12px}\n.lead{color:var(--ink);max-width:620px;margin-bottom:38px;font-size:17px}\n.grid{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}\n.card{--mx:50%;--my:0%;background:rgba(255,255,255,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.95);border-radius:24px;padding:32px;\nbox-shadow:0 10px 40px rgba(21,96,238,.08);position:relative;overflow:hidden;transition:transform .3s,box-shadow .3s}\n.card:before{content:\"\";position:absolute;inset:0;border-radius:24px;padding:1.5px;background:var(--grad);\n-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:.35;transition:opacity .3s}\n.card:hover{transform:translateY(-8px);box-shadow:0 24px 60px rgba(21,96,238,.18)}\n.card:hover:before{opacity:1}\n.card:after{content:\"\";position:absolute;width:260px;height:260px;left:var(--mx);top:var(--my);transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(15,208,255,.26),transparent 70%);opacity:.6;transition:opacity .3s;pointer-events:none}\n.card:hover:after{opacity:1}\n.ico{width:48px;height:48px;border-radius:15px;background:var(--grad);display:grid;place-items:center;margin-bottom:18px;box-shadow:0 8px 20px rgba(21,96,238,.28);color:#fff;font-weight:800;font-size:20px;position:relative}\n.card h3{font-size:25px;letter-spacing:-.02em;margin-bottom:8px;position:relative}\n.card h3 a:hover{color:var(--blue)}\n.card p{color:var(--ink);font-size:15px;margin-bottom:18px;position:relative}\n.chips{display:flex;flex-wrap:wrap;gap:8px;position:relative}\n.chip{font-size:13px;font-weight:600;padding:8px 15px;border-radius:99px;background:#fff;border:1px solid var(--line);color:var(--navy);transition:.2s}\na.chip:hover{background:var(--grad);border-color:transparent;color:#041033;transform:translateY(-2px);box-shadow:0 8px 18px rgba(15,208,255,.35)}\n.flow{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:stretch}\n.step{background:rgba(255,255,255,.8);border:1px solid #fff;border-radius:22px;padding:26px;box-shadow:0 10px 40px rgba(21,96,238,.07)}\n.step .n{font-size:13px;font-weight:800;letter-spacing:.14em;color:var(--blue)}\n.step h3{font-size:21px;margin:6px 0}.step p{color:var(--ink);font-size:14.5px}\n.arrow{align-self:center;width:56px;height:14px;position:relative}\n.arrow:before{content:\"\";position:absolute;left:0;right:6px;top:6px;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--blue),var(--green));background-size:200% 100%;animation:run 2s linear infinite}\n.arrow:after{content:\"\";position:absolute;right:0;top:1px;border-left:9px solid var(--green);border-block:6px solid transparent}\n@keyframes run{to{background-position:-200% 0}}\n@media(max-width:820px){.flow{grid-template-columns:1fr}.arrow{transform:rotate(90deg);margin:0 auto;height:14px}}\n.people{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(270px,1fr))}\n.person{display:flex;gap:18px;align-items:center;background:rgba(255,255,255,.8);border:1px solid #fff;border-radius:22px;padding:24px;box-shadow:0 10px 40px rgba(21,96,238,.07);transition:.3s}\n.person:hover{transform:translateY(-5px)}\n.av{width:62px;height:62px;border-radius:20px;background:var(--grad);display:grid;place-items:center;font-weight:800;color:#041033;font-size:22px;box-shadow:0 8px 20px rgba(21,96,238,.25)}\n.person b{display:block;font-size:19px}.person span{color:var(--ink);font-size:14px}\n.band{position:relative;overflow:hidden;background:linear-gradient(135deg,#081333 0%,#0b2a6b 60%,#0a5a77 100%);color:#fff;border-radius:32px;padding:64px 32px;text-align:center}\n.band:before{content:\"\";position:absolute;width:420px;height:420px;left:-120px;top:-160px;background:radial-gradient(circle,rgba(15,208,255,.5),transparent 70%)}\n.band:after{content:\"\";position:absolute;width:420px;height:420px;right:-120px;bottom:-200px;background:radial-gradient(circle,rgba(25,230,168,.45),transparent 70%)}\n.band *{position:relative;z-index:1}\n.band h2{font-size:clamp(34px,5vw,54px)}\n.band p{color:#c3d2f2;max-width:560px;margin:10px auto 26px}\nfooter{padding:36px 0 52px;color:var(--ink);font-size:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;margin-top:20px}\nfooter .badge{margin:0;width:230px}\n.rv{opacity:0;transform:translateY(28px);transition:opacity .8s,transform .8s}\n.rv.in{opacity:1;transform:none}\n@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}.rv{opacity:1;transform:none}}\n</style></head><body>\n<div class=\"progress\" id=\"pg\"></div>\n<div class=\"blob b1\"></div><div class=\"blob b2\"></div><div class=\"blob b3\"></div>\n<div class=\"wrap\">\n<nav><div class=\"brand\"><img src=\"/logo.png\" alt=\"\">Current<span>Flo</span></div>\n<div class=\"links\"><a href=\"#demo\">Novion</a><a href=\"#products\">Products</a><a href=\"#brain\">Brain</a><a href=\"/pricing\">Pricing</a><a href=\"/about\">About</a><a href=\"/join\">Join our team</a><a href=\"#staff\">Staff</a><a class=\"cta\" href=\"https://app.novionai.currentflo.com/?signup=1\">Sign up free</a></div></nav>\n\n<header class=\"hero\">\n<img class=\"logo\" src=\"/logo.png\" alt=\"CurrentFlo logo\">\n<div><span class=\"tag\">CurrentFlo &middot; Portland, Oregon</span></div>\n<h1>One Platform.<br><span class=\"g\">Every Business.<br>Endless Flow.</span></h1>\n<p class=\"sub\">CurrentFlo makes Novion, the AI workspace that answers, writes code and sends Bots to do the job. Free to try, no account needed.</p>\n<a class=\"btn p\" href=\"https://app.novionai.currentflo.com/\">Start free with Novion</a><a class=\"btn s\" href=\"#demo\">See it work</a>\n<svg class=\"waves\" viewBox=\"0 0 1440 120\" preserveAspectRatio=\"none\"><defs><linearGradient id=\"wg\" x1=\"0\" x2=\"1\"><stop offset=\"0\" stop-color=\"#1560ee\" stop-opacity=\".25\"/><stop offset=\".5\" stop-color=\"#0fd0ff\" stop-opacity=\".35\"/><stop offset=\"1\" stop-color=\"#19e6a8\" stop-opacity=\".25\"/></linearGradient></defs>\n<path d=\"M-100 70 C 200 10, 400 120, 720 60 S 1250 10, 1540 70 L1540 120 L-100 120Z\" fill=\"url(#wg)\"/>\n<path d=\"M-100 90 C 250 40, 480 130, 760 85 S 1200 40, 1540 95 L1540 120 L-100 120Z\" fill=\"url(#wg)\" opacity=\".7\"/></svg>\n</header>\n</div>\n<div class=\"ticker\" aria-hidden=\"true\"><div>\n<span>Novion AI</span><span>Trader</span><span>Console</span><span>Data</span><span>Playground</span><span>InfinityAI</span><span>NovionAI Ensemble</span>\n<span>Novion AI</span><span>Trader</span><span>Console</span><span>Data</span><span>Playground</span><span>InfinityAI</span><span>NovionAI Ensemble</span>\n</div></div>\n<div class=\"wrap\">\n\n<section id=\"demo\">\n<div class=\"rv\"><div class=\"eyebrow\">See it work</div><h2>See Novion work</h2>\n<p class=\"lead\">Novion is the AI workspace from CurrentFlo. Ask in plain words and it answers, writes the code and puts it online, or sends a Bot to do the job. The apps it builds can take orders, keep scores and let people play together.</p></div>\n<div class=\"mwn\" id=\"mwn\" hidden><style>.mwn{margin:0 0 44px}.mwn h3{font-size:20px;margin:0 0 4px}.mwn>p{color:var(--ink);font-size:15px;margin:0 0 16px}.mwn-row{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}.mwn-c{display:block;background:#fff;border:1px solid var(--line);border-radius:20px;overflow:hidden;text-decoration:none;color:var(--navy);transition:transform .2s,border-color .2s,box-shadow .2s}.mwn-c:hover{transform:translateY(-4px);border-color:var(--cyan);box-shadow:0 16px 36px rgba(21,96,238,.14)}.mwn-c:focus-visible{outline:3px solid var(--cyan);outline-offset:2px}.mwn-c img{display:block;width:100%;height:auto;aspect-ratio:1200/630;object-fit:cover;background:#0a1018}.mwn-c b{display:block;padding:14px 16px 0;font-size:16px;line-height:1.3}.mwn-c span{display:block;padding:4px 16px 16px;font-size:14px;line-height:1.45;color:var(--ink)}@media(max-width:560px){.mwn-row{display:flex;overflow-x:auto;scroll-snap-type:x proximity;margin:0 -24px;padding:2px 24px 14px;scroll-padding-left:24px;scrollbar-width:none}.mwn-row::-webkit-scrollbar{display:none}.mwn-c{flex:none;width:230px;scroll-snap-align:start}}@media(prefers-reduced-motion:reduce){.mwn-c{transition:none}.mwn-c:hover{transform:none}}</style><h3>Made with Novion</h3><p>Each one came from a plain-words request, and they work for real. Send a friend a link and play, set a world record, or place an order. Then remix one into your own.</p><div class=\"mwn-row\" id=\"mwnrow\"></div><script>(function(){var A=\"https://app.novionai.currentflo.com\",b=document.getElementById(\"mwn\"),r=document.getElementById(\"mwnrow\");fetch(A+\"/api/public/examples\").then(function(x){return x.ok?x.json():null}).then(function(d){var l=((d&&d.examples)||[]).filter(function(x){return /^[0-9a-f]{24}$/.test(x.token)&&x.image});if(!l.length)return;l.forEach(function(x){var a=document.createElement(\"a\"),i=document.createElement(\"img\"),t=document.createElement(\"b\"),s=document.createElement(\"span\");a.className=\"mwn-c\";a.href=A+\"/p/\"+x.token;i.src=A+x.image;i.alt=\"\";i.loading=\"lazy\";i.width=1200;i.height=630;t.textContent=x.title;s.textContent=x.blurb;a.appendChild(i);a.appendChild(t);a.appendChild(s);r.appendChild(a)});b.hidden=false}).catch(function(){})})();</script></div>\n<div class=\"nvd rv\">\n<style>.nvx-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}.nvx-tabs button{font:600 13px system-ui;padding:8px 14px;border-radius:99px;border:1px solid #2a2f3a;background:#0d0f14;color:#c9ced8;cursor:pointer}.nvx-tabs button.on{background:#ececef;color:#0b0b0c;border-color:#ececef}.nvl{background:#000;border:1px solid #2a2f3a;border-radius:18px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.45)}.nvl-c{display:flex;align-items:center;gap:7px;padding:9px 12px;background:#0a1016;border-bottom:1px solid #1b2733}.nvl-c i{width:11px;height:11px;border-radius:50%;background:#ff5f57}.nvl-c i:nth-child(2){background:#febc2e}.nvl-c i:nth-child(3){background:#28c840}.nvl-c span{flex:1;text-align:center;font:12px system-ui;color:#6d7f96;margin-right:40px}.nvl-b{position:relative;height:640px}.nvl-b iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#000;color-scheme:dark}.nvl-w{position:absolute;inset:0;display:grid;place-items:center;color:#6d7f96;font:14px system-ui}@media(max-width:760px){.nvl{margin-left:-6px;margin-right:-6px}.nvl-c{display:none}.nvl-b{height:720px}}</style><div class=\"nvx-tabs\" id=\"nvxtabs\"><button type=\"button\" class=\"on\" data-i=\"0\">Run 12 things at once</button><button type=\"button\" data-i=\"1\">Build a website</button></div><div class=\"nvl\" id=\"nvl\"><div class=\"nvl-c\"><i></i><i></i><i></i><span>app.novionai.currentflo.com</span></div><div class=\"nvl-b\" id=\"nvlb\"><div class=\"nvl-w\">Opening Novion…</div></div></div>\n<form class=\"nvd-try\" id=\"nvdtry\"><input id=\"nvdin\" maxlength=\"300\" placeholder=\"What do you want built or done?\" aria-label=\"Your first prompt for Novion\"><button class=\"btn p\" type=\"submit\">Try it free</button></form>\n<div class=\"nvd-chips\"><button type=\"button\">Build a landing page for my business</button><button type=\"button\">Write a Python script that renames my files</button><button type=\"button\">Send a bot to research my top competitors</button></div>\n<p class=\"nvd-note\">This is the real Novion App screen playing back sample sessions at an easy-to-follow speed, not the real one. The commands and their results come from a real run. Tap any step to read what it returned. Connecting a computer is optional. Free to try, no account needed.</p><script>(function(){var O=\"https://app.novionai.currentflo.com\",box=document.getElementById(\"nvl\"),b=document.getElementById(\"nvlb\"),tabs=document.querySelectorAll(\"#nvxtabs button\"),inp=document.getElementById(\"nvdin\"),f=document.getElementById(\"nvdtry\"),fr=null,ready=false,seen=false,want=0,on=false;\nfunction go(p){location.href=O+\"/?signup=1\"+(p?\"&prompt=\"+encodeURIComponent(p):\"\")}\nfunction mark(i){tabs.forEach(function(t,k){t.classList.toggle(\"on\",k===i)})}\nfunction load(){if(fr||!b)return;fr=document.createElement(\"iframe\");fr.title=\"Novion App, sample session\";fr.setAttribute(\"sandbox\",\"allow-scripts\");fr.src=O+\"/demo#w\";b.appendChild(fr)}\nfunction play(i){want=i;mark(i);load();if(ready&&fr){on=true;fr.contentWindow.postMessage({nvdemo:\"play\",i:i},\"*\")}}\nwindow.addEventListener(\"message\",function(e){var d=e.data;if(!fr||e.source!==fr.contentWindow||!d||!d.nvdemo)return;if(d.ready){ready=true;if(seen)play(want)}if(typeof d.scene===\"number\"){want=d.scene;mark(d.scene)}if(d.tap&&inp){inp.scrollIntoView({behavior:\"smooth\",block:\"center\"});inp.focus({preventScroll:true})}});\ntabs.forEach(function(t){t.addEventListener(\"click\",function(){seen=true;play(+t.getAttribute(\"data-i\"))})});\nif(box&&\"IntersectionObserver\" in window){new IntersectionObserver(function(e,o){if(e[0].isIntersecting){o.disconnect();load()}},{rootMargin:\"700px\"}).observe(box);new IntersectionObserver(function(e,o){if(e[0].isIntersecting){o.disconnect();seen=true;if(ready&&!on)play(want)}},{threshold:.3}).observe(box)}else{seen=true;load()}\nif(f)f.addEventListener(\"submit\",function(e){e.preventDefault();go(inp.value.trim())});document.querySelectorAll(\".nvd-chips button\").forEach(function(x){x.addEventListener(\"click\",function(){go(x.textContent)})})})();</script>\n</div></section>\n\n<section id=\"products\">\n<div class=\"rv\"><div class=\"eyebrow\">What we make</div><h2>Products by what you need</h2>\n<p class=\"lead\">One Novion account signs you in across the Novion products.</p></div>\n<div class=\"grid\">\n<div class=\"card rv\"><h3>Work and create</h3><p>Chat for answers and code, Bots that handle jobs, and a browser with AI built in.</p><div class=\"chips\"><a class=\"chip\" href=\"https://app.novionai.currentflo.com\">App &#8599;</a><a class=\"chip\" href=\"https://novion.currentflo.com/code\">Code &#8599;</a><a class=\"chip\" href=\"https://novion.currentflo.com/web\">Web &#8599;</a></div></div>\n<div class=\"card rv\"><h3>Run a business</h3><p>Keep your files in one private drive Novion can search, and check your website's security.</p><div class=\"chips\"><a class=\"chip\" href=\"https://data.novion.currentflo.com\">Data &#8599;</a><a class=\"chip\" href=\"https://novion.currentflo.com/security\">Security &#8599;</a></div></div>\n<div class=\"card rv\"><h3>Build with AI</h3><p>API keys, model testing and endpoints that work with OpenAI and Anthropic SDKs.</p><div class=\"chips\"><a class=\"chip\" href=\"https://console.novion.currentflo.com\">Console &#8599;</a><a class=\"chip\" href=\"https://docs.novion.currentflo.com\">Docs &#8599;</a><a class=\"chip\" href=\"https://playground.currentflo.com\">Playground &#8599;</a></div></div>\n<div class=\"card rv\"><h3>Follow the markets</h3><p>Penny-stock scanning and trading software that starts on paper money. Not investment advice. You can lose money.</p><div class=\"chips\"><a class=\"chip\" href=\"https://trader.novion.currentflo.com\">Trader &#8599;</a><a class=\"chip\" href=\"https://novion.currentflo.com/risk\">Risk notice &#8599;</a></div></div>\n</div></section>\n\n<section id=\"brain\">\n<div class=\"eyebrow\">Live training data</div><h2>The Novion brain</h2>\n<p class=\"lead\">See what our brain is collecting and studying. Spin it and tap a node. Counts only, no private content.</p>\n<iframe src=\"/brain\" title=\"Interactive 3D view of the Novion brain\" loading=\"lazy\" style=\"display:block;width:100%;height:min(640px,80vh);min-height:520px;border:0;border-radius:24px;background:#02060b;box-shadow:0 18px 50px rgba(8,19,51,.25)\"></iframe>\n<p style=\"margin-top:14px;font-weight:700\"><a href=\"https://novion.currentflo.com/training-data\" style=\"color:var(--blue)\">See all training data &#8599;</a></p>\n</section>\n\n<section id=\"companies\">\n<div class=\"rv\"><div class=\"eyebrow\">Our companies</div><h2>The CurrentFlo family</h2>\n<p class=\"lead\">Two companies, one flow. Each stands on its own and plugs into the same platform.</p></div>\n<div class=\"grid\">\n<div class=\"card rv\"><div class=\"ico\">N</div><h3><a href=\"https://novion.currentflo.com\">Novion AI &#8599;</a></h3><p>Our flagship AI platform: tools for trading, control, data and training, all connected by one intelligence.</p>\n<div class=\"chips\"><a class=\"chip\" href=\"https://trader.novion.currentflo.com\">Trader &#8599;</a><a class=\"chip\" href=\"https://console.novion.currentflo.com\">Console &#8599;</a><a class=\"chip\" href=\"https://data.novion.currentflo.com\">Data &#8599;</a><a class=\"chip\" href=\"https://playground.currentflo.com\">Playground &#8599;</a></div></div>\n<div class=\"card rv\"><div class=\"ico\">&infin;</div><h3>InfinityAI</h3><p>A self-improving AI agent designed to keep learning, so it keeps getting more useful over time.</p>\n<div class=\"chips\"><span class=\"chip\">Infinite learning</span></div></div>\n</div></section>\n\n<section id=\"models\">\n<div class=\"rv\"><div class=\"eyebrow\">Our models</div><h2>The intelligence inside</h2>\n<p class=\"lead\">The models that power the family, available through Novion.</p></div>\n<div class=\"grid\">\n<div class=\"card rv\"><div class=\"ico\">&infin;</div><h3>Infinity AI</h3><p>The self-improving model that keeps learning.</p><div class=\"chips\"><a class=\"chip\" href=\"https://novion.currentflo.com\">Try it in Novion &#8599;</a></div></div>\n<div class=\"card rv\"><div class=\"ico\">E</div><h3>NovionAI Ensemble</h3><p>Several models working together as one, fast and precise.</p><div class=\"chips\"><a class=\"chip\" href=\"https://novion.currentflo.com\">Try it in Novion &#8599;</a></div></div>\n</div></section>\n\n<section id=\"flow\">\n<div class=\"rv\"><div class=\"eyebrow\">One platform</div><h2>How the flow works</h2>\n<p class=\"lead\">Two layers that feed each other, so every product gets smarter as the others grow.</p></div>\n<div class=\"flow\">\n<div class=\"step rv\"><div class=\"n\">01</div><h3>Novion</h3><p>The platform and tools you use every day: trading, data, playground and console.</p></div>\n<div class=\"arrow\"></div>\n<div class=\"step rv\"><div class=\"n\">02</div><h3>InfinityAI</h3><p>The learning brain that keeps improving from every interaction.</p></div>\n</div></section>\n\n<section id=\"team\">\n<div class=\"rv\"><div class=\"eyebrow\">The team</div><h2>Meet the founder</h2>\n<p class=\"lead\">CurrentFlo is an AI data company in Portland, Oregon, founded by Nathan Kundert and operated by NK2 LLC.</p></div>\n<div class=\"people\">\n<div class=\"person rv\"><div class=\"av\">NK</div><div><b>Nathan Kundert</b><span>Founder</span></div></div>\n</div>\n<div class=\"rv\" style=\"margin-top:28px\"><div class=\"eyebrow\">Opportunity</div><h3 style=\"font-size:24px;margin:4px 0 6px\">Want to build this with us?</h3><p class=\"lead\" style=\"margin-bottom:18px\">We are looking for people to join CurrentFlo.</p><a class=\"btn p\" href=\"/join\">Join our team</a></div>\n<div id=\"staff\" class=\"rv\" style=\"margin-top:28px;padding:22px;border:1px solid var(--line);border-radius:20px;background:#fff;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px\"><div><div class=\"eyebrow\" style=\"margin-bottom:4px\">Staff</div><b style=\"font-size:18px;color:var(--navy)\">CurrentFlo team login</b><p style=\"margin:4px 0 0;color:var(--ink);font-size:14px\">For CurrentFlo employees and developers: code, files, team chat and models in one place.</p></div><a class=\"btn p\" href=\"https://team.currentflo.com\">Staff login</a></div>\n</section>\n\n<section id=\"contact\"><div class=\"band rv\">\n<h2>Let it flow.</h2><p>Start with a free Novion account. It takes a minute and needs no card.</p>\n<a class=\"btn p\" href=\"https://app.novionai.currentflo.com/?signup=1\">Create your free account</a><a class=\"btn s\" style=\"color:#081333\" href=\"https://novion.currentflo.com\">Learn about Novion &#8599;</a></div></section>\n\n<footer><span>&copy; 2026 CurrentFlo &middot; Operated by NK2 LLC &middot; <a href=mailto:help@novionai.currentflo.com>help@novionai.currentflo.com</a> &middot; Portland, OR &middot; <a href=\"/about\">About</a> &middot; <a href=\"/join\">Join our team</a> &middot; <a href=\"/brand\">Brand</a> &middot; <a href=\"/pricing\">Pricing</a> &middot; <a href=\"https://downloads.novion.currentflo.com/\">Desktop apps (early access)</a> &middot; <a href=\"/privacy\">Privacy</a> &middot; <a href=\"https://team.currentflo.com\">Staff Login</a></span></footer>\n</div>\n<script>\nconst io=new IntersectionObserver(e=>e.forEach(x=>{if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}}),{threshold:.15});\ndocument.querySelectorAll('.rv').forEach((el,i)=>{el.style.transitionDelay=(i%3)*90+'ms';io.observe(el)});\ndocument.querySelectorAll('.card').forEach(c=>c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect();c.style.setProperty('--mx',(e.clientX-r.left)+'px');c.style.setProperty('--my',(e.clientY-r.top)+'px')}));\nconst pg=document.getElementById('pg');\nconst links=[...document.querySelectorAll('nav .links a[href^=\"#\"]')];\nconst secs=links.map(a=>document.querySelector(a.getAttribute('href')));\nfunction onScroll(){const h=document.documentElement;pg.style.width=(h.scrollTop/(h.scrollHeight-h.clientHeight)*100)+'%';\nlet cur=-1;secs.forEach((s,i)=>{if(s&&s.getBoundingClientRect().top<window.innerHeight*.4)cur=i});links.forEach((a,i)=>a.classList.toggle('on',i===cur))}\naddEventListener('scroll',onScroll,{passive:true});onScroll();\n\n\n</script>\n</body></html>";
const ABOUT_PAGE = "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>About CurrentFlo</title>\n<meta name=\"description\" content=\"CurrentFlo is an AI data company in Portland, Oregon and the parent company of Novion.\">\n<meta property=\"og:title\" content=\"CurrentFlo\"><meta property=\"og:description\" content=\"One Platform. Every Business. Endless Flow.\"><meta property=\"og:image\" content=\"https://currentflo.com/logo.png\"><meta name=\"theme-color\" content=\"#f7fafe\">\n<link rel=\"icon\" href=\"/logo.png\">\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n<link href=\"https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap\" rel=\"stylesheet\">\n<style>\n:root{--navy:#081333;--ink:#4a5878;--blue:#1560ee;--cyan:#0fd0ff;--green:#19e6a8;--bg:#f7fafe;--line:#e0e9f7;\n--grad:linear-gradient(120deg,#1560ee 0%,#0fd0ff 55%,#19e6a8 100%)}\n*{box-sizing:border-box;margin:0}\nhtml{scroll-behavior:smooth}\nbody{font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:var(--navy);background:var(--bg);line-height:1.6;overflow-x:hidden}\na{color:inherit;text-decoration:none}\n.wrap{max-width:1120px;margin:0 auto;padding:0 24px;position:relative}\n.blob{position:fixed;border-radius:50%;filter:blur(90px);opacity:.45;z-index:-1;animation:drift 18s ease-in-out infinite alternate}\n.b1{width:520px;height:520px;background:#0fd0ff;top:-160px;left:-120px}\n.b2{width:460px;height:460px;background:#19e6a8;top:30%;right:-160px;animation-delay:-6s;opacity:.35}\n.b3{width:520px;height:520px;background:#1560ee;bottom:-220px;left:25%;animation-delay:-11s;opacity:.25}\n@keyframes drift{to{transform:translate(70px,50px) scale(1.15)}}\n.progress{position:fixed;top:0;left:0;height:3px;width:0;background:var(--grad);z-index:50}\nnav{position:sticky;top:12px;z-index:10;margin-top:14px;display:flex;align-items:center;justify-content:space-between;padding:10px 14px 10px 18px;\nbackground:rgba(255,255,255,.7);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.9);border-radius:18px;box-shadow:0 8px 32px rgba(21,96,238,.10)}\n.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:21px;letter-spacing:-.02em}\n.brand img{width:38px;height:auto}\n.g,.brand span{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;background-size:200% auto;animation:shine 6s linear infinite}\n@keyframes shine{to{background-position:200% center}}\nnav .links{display:flex;gap:6px;font-size:14px;font-weight:600;color:var(--ink)}\nnav .links a{padding:8px 14px;border-radius:12px;transition:.2s}\nnav .links a:hover,nav .links a.on{background:#eaf4ff;color:var(--blue)}\n@media(max-width:640px){nav .links a:not(:last-child){display:none}}\n.hero{text-align:center;padding:70px 0 70px;position:relative}\n.logo{width:170px;margin-bottom:10px;animation:float 5s ease-in-out infinite;filter:drop-shadow(0 18px 30px rgba(21,96,238,.28))}\n@keyframes float{50%{transform:translateY(-12px)}}\n.tag{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--blue);background:#fff;border:1px solid var(--line);border-radius:99px;padding:7px 16px;margin:14px 0 20px;box-shadow:0 4px 14px rgba(21,96,238,.08)}\n.tag:before{content:\"\";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--green);margin-right:8px;box-shadow:0 0 0 0 rgba(25,230,168,.7);animation:pulse 2s infinite}\n@keyframes pulse{70%{box-shadow:0 0 0 10px rgba(25,230,168,0)}100%{box-shadow:0 0 0 0 rgba(25,230,168,0)}}\nh1{font-size:clamp(40px,7.5vw,78px);line-height:1.02;letter-spacing:-.04em;font-weight:800}\n.sub{max-width:640px;margin:24px auto 34px;color:var(--ink);font-size:19px}\n.btn{display:inline-block;padding:15px 28px;border-radius:16px;font-weight:700;font-size:15px;transition:.25s}\n.btn.p{background:var(--grad);color:#041033;box-shadow:0 12px 30px rgba(21,96,238,.3)}\n.btn.p:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(21,96,238,.38)}\n.btn.s{border:1.5px solid var(--line);background:rgba(255,255,255,.8);margin-left:10px}\n.btn.s:hover{border-color:var(--cyan);transform:translateY(-3px)}\n.badge{display:block;margin:38px auto 0;width:min(340px,80%);height:auto;filter:drop-shadow(0 12px 24px rgba(8,19,51,.18));transition:.3s}\n.badge:hover{transform:translateY(-3px) scale(1.02)}\n.waves{position:absolute;left:50%;transform:translateX(-50%);bottom:-10px;width:100vw;height:120px;z-index:-1;opacity:.9}\n.waves path{animation:wave 9s ease-in-out infinite alternate}\n.waves path:nth-child(2){animation-duration:12s;animation-direction:alternate-reverse}\n@keyframes wave{to{transform:translateX(-60px)}}\n.ticker{overflow:hidden;border-block:1px solid var(--line);background:rgba(255,255,255,.55);backdrop-filter:blur(8px);margin:10px 0 0;white-space:nowrap;mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)}\n.ticker div{display:inline-block;padding:14px 0;animation:tick 38s linear infinite}\n.ticker span{font-weight:700;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink);margin:0 22px}\n.ticker span:after{content:\"\";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--grad);margin-left:44px;vertical-align:middle}\n@keyframes tick{to{transform:translateX(-50%)}}\nsection{padding:64px 0}\n.eyebrow{font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--blue);margin-bottom:8px}\nh2{font-size:clamp(30px,4.2vw,44px);letter-spacing:-.03em;line-height:1.1;margin-bottom:12px}\n.lead{color:var(--ink);max-width:620px;margin-bottom:38px;font-size:17px}\n.grid{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}\n.card{--mx:50%;--my:0%;background:rgba(255,255,255,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.95);border-radius:24px;padding:32px;\nbox-shadow:0 10px 40px rgba(21,96,238,.08);position:relative;overflow:hidden;transition:transform .3s,box-shadow .3s}\n.card:before{content:\"\";position:absolute;inset:0;border-radius:24px;padding:1.5px;background:var(--grad);\n-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:.35;transition:opacity .3s}\n.card:hover{transform:translateY(-8px);box-shadow:0 24px 60px rgba(21,96,238,.18)}\n.card:hover:before{opacity:1}\n.card:after{content:\"\";position:absolute;width:260px;height:260px;left:var(--mx);top:var(--my);transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(15,208,255,.26),transparent 70%);opacity:.6;transition:opacity .3s;pointer-events:none}\n.card:hover:after{opacity:1}\n.ico{width:48px;height:48px;border-radius:15px;background:var(--grad);display:grid;place-items:center;margin-bottom:18px;box-shadow:0 8px 20px rgba(21,96,238,.28);color:#fff;font-weight:800;font-size:20px;position:relative}\n.card h3{font-size:25px;letter-spacing:-.02em;margin-bottom:8px;position:relative}\n.card h3 a:hover{color:var(--blue)}\n.card p{color:var(--ink);font-size:15px;margin-bottom:18px;position:relative}\n.chips{display:flex;flex-wrap:wrap;gap:8px;position:relative}\n.chip{font-size:13px;font-weight:600;padding:8px 15px;border-radius:99px;background:#fff;border:1px solid var(--line);color:var(--navy);transition:.2s}\na.chip:hover{background:var(--grad);border-color:transparent;color:#041033;transform:translateY(-2px);box-shadow:0 8px 18px rgba(15,208,255,.35)}\n.flow{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:stretch}\n.step{background:rgba(255,255,255,.8);border:1px solid #fff;border-radius:22px;padding:26px;box-shadow:0 10px 40px rgba(21,96,238,.07)}\n.step .n{font-size:13px;font-weight:800;letter-spacing:.14em;color:var(--blue)}\n.step h3{font-size:21px;margin:6px 0}.step p{color:var(--ink);font-size:14.5px}\n.arrow{align-self:center;width:56px;height:14px;position:relative}\n.arrow:before{content:\"\";position:absolute;left:0;right:6px;top:6px;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--blue),var(--green));background-size:200% 100%;animation:run 2s linear infinite}\n.arrow:after{content:\"\";position:absolute;right:0;top:1px;border-left:9px solid var(--green);border-block:6px solid transparent}\n@keyframes run{to{background-position:-200% 0}}\n@media(max-width:820px){.flow{grid-template-columns:1fr}.arrow{transform:rotate(90deg);margin:0 auto;height:14px}}\n.people{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(270px,1fr))}\n.person{display:flex;gap:18px;align-items:center;background:rgba(255,255,255,.8);border:1px solid #fff;border-radius:22px;padding:24px;box-shadow:0 10px 40px rgba(21,96,238,.07);transition:.3s}\n.person:hover{transform:translateY(-5px)}\n.av{width:62px;height:62px;border-radius:20px;background:var(--grad);display:grid;place-items:center;font-weight:800;color:#041033;font-size:22px;box-shadow:0 8px 20px rgba(21,96,238,.25)}\n.person b{display:block;font-size:19px}.person span{color:var(--ink);font-size:14px}\n.band{position:relative;overflow:hidden;background:linear-gradient(135deg,#081333 0%,#0b2a6b 60%,#0a5a77 100%);color:#fff;border-radius:32px;padding:64px 32px;text-align:center}\n.band:before{content:\"\";position:absolute;width:420px;height:420px;left:-120px;top:-160px;background:radial-gradient(circle,rgba(15,208,255,.5),transparent 70%)}\n.band:after{content:\"\";position:absolute;width:420px;height:420px;right:-120px;bottom:-200px;background:radial-gradient(circle,rgba(25,230,168,.45),transparent 70%)}\n.band *{position:relative;z-index:1}\n.band h2{font-size:clamp(34px,5vw,54px)}\n.band p{color:#c3d2f2;max-width:560px;margin:10px auto 26px}\nfooter{padding:36px 0 52px;color:var(--ink);font-size:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;margin-top:20px}\nfooter .badge{margin:0;width:230px}\n.rv{opacity:0;transform:translateY(28px);transition:opacity .8s,transform .8s}\n.rv.in{opacity:1;transform:none}\n@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}.rv{opacity:1;transform:none}}\n</style><style>@media(max-width:640px){nav .links a:not(:last-child){display:inline-block}nav{flex-wrap:wrap}}.sw{height:84px;border-radius:16px;margin-bottom:14px;border:1px solid var(--line)}.page{padding:56px 0 8px;text-align:center}.page .sub{margin-bottom:0}</style></head><body><div class=\"blob b1\"></div><div class=\"blob b2\"></div><div class=\"wrap\"><nav><a class=\"brand\" href=\"/\"><img src=\"/logo.png\" alt=\"\">Current<span>Flo</span></a><div class=\"links\"><a href=\"/\">Home</a><a href=\"/pricing\">Pricing</a><a href=\"/about\">About</a><a href=\"/brand\">Brand</a></div></nav><header class=\"page\"><div class=\"eyebrow\">About us</div><h1>An AI <span class=\"g\">data company.</span></h1><p class=\"sub\">CurrentFlo is based in Portland, Oregon, and is the parent company of Novion. It was founded by Nathan Kundert.</p></header><section><div class=\"eyebrow\">What we do</div><h2>Data and intelligence, together</h2><p class=\"lead\">Our thesis is simple: the data and the AI that learns from it belong in one place.</p><div class=\"grid\"><div class=\"card\"><h3>Data</h3><p>CurrentFlo brings together the data behind our products.</p></div><div class=\"card\"><h3>AI</h3><p>Novion is our AI: a workspace that answers, writes code and takes on bigger jobs.</p></div><div class=\"card\"><h3>One platform</h3><p>Products that connect to each other, so work moves from one to the next.</p></div></div></section><section><div class=\"eyebrow\">The family</div><h2>Two names, one flow</h2><p class=\"lead\">Each stands on its own and plugs into the same platform.</p><div class=\"grid\"><div class=\"card\"><h3><a href=\"https://novion.currentflo.com\">Novion AI &#8599;</a></h3><p>App, Code, Web, Trader, Data, Console, Playground, Security and an API.</p></div><div class=\"card\"><h3>InfinityAI</h3><p>A self-improving AI agent designed to keep learning.</p></div></div></section><section><div class=\"eyebrow\">Our models</div><h2>The intelligence inside</h2><p class=\"lead\">Available through Novion.</p><div class=\"grid\"><div class=\"card\"><h3>Infinity AI</h3><p>The model that keeps learning.</p></div><div class=\"card\"><h3>NovionAI Ensemble</h3><p>Several models working together as one.</p></div></div></section><section><div class=\"eyebrow\">The team</div><h2>Meet the founder</h2><p class=\"lead\">Based in Portland, Oregon. CurrentFlo is operated by NK2 LLC.</p><div class=\"people\"><div class=\"person\"><div class=\"av\">NK</div><div><b>Nathan Kundert</b><span>Founder</span></div></div></div><p style=\"margin-top:28px\"><a class=\"btn p\" href=\"/join\">Join our team</a></p></section><footer><span>&copy; 2026 CurrentFlo &middot; Operated by NK2 LLC &middot; <a href=mailto:help@novionai.currentflo.com>help@novionai.currentflo.com</a> &middot; Portland, OR &middot; <a href=\"/about\">About</a> &middot; <a href=\"/join\">Join our team</a> &middot; <a href=\"/brand\">Brand</a> &middot; <a href=\"/privacy\">Privacy</a> &middot; <a href=\"https://team.currentflo.com\">Staff Login</a></span></footer></div></body></html>";
const BRAND_PAGE = "<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>CurrentFlo Brand</title>\n<meta name=\"description\" content=\"CurrentFlo name, logo, colors, type and tagline.\">\n<meta property=\"og:title\" content=\"CurrentFlo\"><meta property=\"og:description\" content=\"One Platform. Every Business. Endless Flow.\"><meta property=\"og:image\" content=\"https://currentflo.com/logo.png\"><meta name=\"theme-color\" content=\"#f7fafe\">\n<link rel=\"icon\" href=\"/logo.png\">\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n<link href=\"https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap\" rel=\"stylesheet\">\n<style>\n:root{--navy:#081333;--ink:#4a5878;--blue:#1560ee;--cyan:#0fd0ff;--green:#19e6a8;--bg:#f7fafe;--line:#e0e9f7;\n--grad:linear-gradient(120deg,#1560ee 0%,#0fd0ff 55%,#19e6a8 100%)}\n*{box-sizing:border-box;margin:0}\nhtml{scroll-behavior:smooth}\nbody{font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:var(--navy);background:var(--bg);line-height:1.6;overflow-x:hidden}\na{color:inherit;text-decoration:none}\n.wrap{max-width:1120px;margin:0 auto;padding:0 24px;position:relative}\n.blob{position:fixed;border-radius:50%;filter:blur(90px);opacity:.45;z-index:-1;animation:drift 18s ease-in-out infinite alternate}\n.b1{width:520px;height:520px;background:#0fd0ff;top:-160px;left:-120px}\n.b2{width:460px;height:460px;background:#19e6a8;top:30%;right:-160px;animation-delay:-6s;opacity:.35}\n.b3{width:520px;height:520px;background:#1560ee;bottom:-220px;left:25%;animation-delay:-11s;opacity:.25}\n@keyframes drift{to{transform:translate(70px,50px) scale(1.15)}}\n.progress{position:fixed;top:0;left:0;height:3px;width:0;background:var(--grad);z-index:50}\nnav{position:sticky;top:12px;z-index:10;margin-top:14px;display:flex;align-items:center;justify-content:space-between;padding:10px 14px 10px 18px;\nbackground:rgba(255,255,255,.7);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.9);border-radius:18px;box-shadow:0 8px 32px rgba(21,96,238,.10)}\n.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:21px;letter-spacing:-.02em}\n.brand img{width:38px;height:auto}\n.g,.brand span{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;background-size:200% auto;animation:shine 6s linear infinite}\n@keyframes shine{to{background-position:200% center}}\nnav .links{display:flex;gap:6px;font-size:14px;font-weight:600;color:var(--ink)}\nnav .links a{padding:8px 14px;border-radius:12px;transition:.2s}\nnav .links a:hover,nav .links a.on{background:#eaf4ff;color:var(--blue)}\n@media(max-width:640px){nav .links a:not(:last-child){display:none}}\n.hero{text-align:center;padding:70px 0 70px;position:relative}\n.logo{width:170px;margin-bottom:10px;animation:float 5s ease-in-out infinite;filter:drop-shadow(0 18px 30px rgba(21,96,238,.28))}\n@keyframes float{50%{transform:translateY(-12px)}}\n.tag{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--blue);background:#fff;border:1px solid var(--line);border-radius:99px;padding:7px 16px;margin:14px 0 20px;box-shadow:0 4px 14px rgba(21,96,238,.08)}\n.tag:before{content:\"\";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--green);margin-right:8px;box-shadow:0 0 0 0 rgba(25,230,168,.7);animation:pulse 2s infinite}\n@keyframes pulse{70%{box-shadow:0 0 0 10px rgba(25,230,168,0)}100%{box-shadow:0 0 0 0 rgba(25,230,168,0)}}\nh1{font-size:clamp(40px,7.5vw,78px);line-height:1.02;letter-spacing:-.04em;font-weight:800}\n.sub{max-width:640px;margin:24px auto 34px;color:var(--ink);font-size:19px}\n.btn{display:inline-block;padding:15px 28px;border-radius:16px;font-weight:700;font-size:15px;transition:.25s}\n.btn.p{background:var(--grad);color:#041033;box-shadow:0 12px 30px rgba(21,96,238,.3)}\n.btn.p:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(21,96,238,.38)}\n.btn.s{border:1.5px solid var(--line);background:rgba(255,255,255,.8);margin-left:10px}\n.btn.s:hover{border-color:var(--cyan);transform:translateY(-3px)}\n.badge{display:block;margin:38px auto 0;width:min(340px,80%);height:auto;filter:drop-shadow(0 12px 24px rgba(8,19,51,.18));transition:.3s}\n.badge:hover{transform:translateY(-3px) scale(1.02)}\n.waves{position:absolute;left:50%;transform:translateX(-50%);bottom:-10px;width:100vw;height:120px;z-index:-1;opacity:.9}\n.waves path{animation:wave 9s ease-in-out infinite alternate}\n.waves path:nth-child(2){animation-duration:12s;animation-direction:alternate-reverse}\n@keyframes wave{to{transform:translateX(-60px)}}\n.ticker{overflow:hidden;border-block:1px solid var(--line);background:rgba(255,255,255,.55);backdrop-filter:blur(8px);margin:10px 0 0;white-space:nowrap;mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)}\n.ticker div{display:inline-block;padding:14px 0;animation:tick 38s linear infinite}\n.ticker span{font-weight:700;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink);margin:0 22px}\n.ticker span:after{content:\"\";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--grad);margin-left:44px;vertical-align:middle}\n@keyframes tick{to{transform:translateX(-50%)}}\nsection{padding:64px 0}\n.eyebrow{font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--blue);margin-bottom:8px}\nh2{font-size:clamp(30px,4.2vw,44px);letter-spacing:-.03em;line-height:1.1;margin-bottom:12px}\n.lead{color:var(--ink);max-width:620px;margin-bottom:38px;font-size:17px}\n.grid{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}\n.card{--mx:50%;--my:0%;background:rgba(255,255,255,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.95);border-radius:24px;padding:32px;\nbox-shadow:0 10px 40px rgba(21,96,238,.08);position:relative;overflow:hidden;transition:transform .3s,box-shadow .3s}\n.card:before{content:\"\";position:absolute;inset:0;border-radius:24px;padding:1.5px;background:var(--grad);\n-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:.35;transition:opacity .3s}\n.card:hover{transform:translateY(-8px);box-shadow:0 24px 60px rgba(21,96,238,.18)}\n.card:hover:before{opacity:1}\n.card:after{content:\"\";position:absolute;width:260px;height:260px;left:var(--mx);top:var(--my);transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(15,208,255,.26),transparent 70%);opacity:.6;transition:opacity .3s;pointer-events:none}\n.card:hover:after{opacity:1}\n.ico{width:48px;height:48px;border-radius:15px;background:var(--grad);display:grid;place-items:center;margin-bottom:18px;box-shadow:0 8px 20px rgba(21,96,238,.28);color:#fff;font-weight:800;font-size:20px;position:relative}\n.card h3{font-size:25px;letter-spacing:-.02em;margin-bottom:8px;position:relative}\n.card h3 a:hover{color:var(--blue)}\n.card p{color:var(--ink);font-size:15px;margin-bottom:18px;position:relative}\n.chips{display:flex;flex-wrap:wrap;gap:8px;position:relative}\n.chip{font-size:13px;font-weight:600;padding:8px 15px;border-radius:99px;background:#fff;border:1px solid var(--line);color:var(--navy);transition:.2s}\na.chip:hover{background:var(--grad);border-color:transparent;color:#041033;transform:translateY(-2px);box-shadow:0 8px 18px rgba(15,208,255,.35)}\n.flow{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:stretch}\n.step{background:rgba(255,255,255,.8);border:1px solid #fff;border-radius:22px;padding:26px;box-shadow:0 10px 40px rgba(21,96,238,.07)}\n.step .n{font-size:13px;font-weight:800;letter-spacing:.14em;color:var(--blue)}\n.step h3{font-size:21px;margin:6px 0}.step p{color:var(--ink);font-size:14.5px}\n.arrow{align-self:center;width:56px;height:14px;position:relative}\n.arrow:before{content:\"\";position:absolute;left:0;right:6px;top:6px;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--blue),var(--green));background-size:200% 100%;animation:run 2s linear infinite}\n.arrow:after{content:\"\";position:absolute;right:0;top:1px;border-left:9px solid var(--green);border-block:6px solid transparent}\n@keyframes run{to{background-position:-200% 0}}\n@media(max-width:820px){.flow{grid-template-columns:1fr}.arrow{transform:rotate(90deg);margin:0 auto;height:14px}}\n.people{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(270px,1fr))}\n.person{display:flex;gap:18px;align-items:center;background:rgba(255,255,255,.8);border:1px solid #fff;border-radius:22px;padding:24px;box-shadow:0 10px 40px rgba(21,96,238,.07);transition:.3s}\n.person:hover{transform:translateY(-5px)}\n.av{width:62px;height:62px;border-radius:20px;background:var(--grad);display:grid;place-items:center;font-weight:800;color:#041033;font-size:22px;box-shadow:0 8px 20px rgba(21,96,238,.25)}\n.person b{display:block;font-size:19px}.person span{color:var(--ink);font-size:14px}\n.band{position:relative;overflow:hidden;background:linear-gradient(135deg,#081333 0%,#0b2a6b 60%,#0a5a77 100%);color:#fff;border-radius:32px;padding:64px 32px;text-align:center}\n.band:before{content:\"\";position:absolute;width:420px;height:420px;left:-120px;top:-160px;background:radial-gradient(circle,rgba(15,208,255,.5),transparent 70%)}\n.band:after{content:\"\";position:absolute;width:420px;height:420px;right:-120px;bottom:-200px;background:radial-gradient(circle,rgba(25,230,168,.45),transparent 70%)}\n.band *{position:relative;z-index:1}\n.band h2{font-size:clamp(34px,5vw,54px)}\n.band p{color:#c3d2f2;max-width:560px;margin:10px auto 26px}\nfooter{padding:36px 0 52px;color:var(--ink);font-size:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;margin-top:20px}\nfooter .badge{margin:0;width:230px}\n.rv{opacity:0;transform:translateY(28px);transition:opacity .8s,transform .8s}\n.rv.in{opacity:1;transform:none}\n@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}.rv{opacity:1;transform:none}}\n</style><style>@media(max-width:640px){nav .links a:not(:last-child){display:inline-block}nav{flex-wrap:wrap}}.sw{height:84px;border-radius:16px;margin-bottom:14px;border:1px solid var(--line)}.page{padding:56px 0 8px;text-align:center}.page .sub{margin-bottom:0}</style></head><body><div class=\"blob b1\"></div><div class=\"blob b2\"></div><div class=\"wrap\"><nav><a class=\"brand\" href=\"/\"><img src=\"/logo.png\" alt=\"\">Current<span>Flo</span></a><div class=\"links\"><a href=\"/\">Home</a><a href=\"/pricing\">Pricing</a><a href=\"/about\">About</a><a href=\"/brand\">Brand</a></div></nav><header class=\"page\"><div class=\"eyebrow\">Brand guidelines</div><h1>The <span class=\"g\">CurrentFlo</span> brand</h1><p class=\"sub\">One Platform. Every Business. Endless Flow.</p></header><section><div class=\"eyebrow\">Logo</div><h2>The CF mark</h2><p class=\"lead\">A C and an F in a blue-to-green gradient. Keep its proportions and colors, and give it room to breathe.</p><div class=\"card\" style=\"text-align:center\"><img src=\"/logo.png\" alt=\"CurrentFlo logo\" style=\"width:180px;max-width:60%\"><div class=\"chips\" style=\"justify-content:center\"><a class=\"chip\" href=\"/logo.png\" download=\"currentflo-logo.png\">Download logo (PNG)</a></div></div></section><section><div class=\"eyebrow\">Color</div><h2>Light, blue to green</h2><p class=\"lead\">The gradient carries the brand. Navy is for text.</p><div class=\"grid\"><div class=\"card\"><div class=\"sw\" style=\"background:#081333\"></div><h3>Navy</h3><p>#081333<br>Headings</p></div><div class=\"card\"><div class=\"sw\" style=\"background:#1560ee\"></div><h3>Blue</h3><p>#1560ee<br>Links and gradient start</p></div><div class=\"card\"><div class=\"sw\" style=\"background:#0fd0ff\"></div><h3>Cyan</h3><p>#0fd0ff<br>Gradient middle</p></div><div class=\"card\"><div class=\"sw\" style=\"background:#19e6a8\"></div><h3>Green</h3><p>#19e6a8<br>Gradient end</p></div><div class=\"card\"><div class=\"sw\" style=\"background:#f7fafe\"></div><h3>Mist</h3><p>#f7fafe<br>Page background</p></div><div class=\"card\"><div class=\"sw\" style=\"background:var(--grad)\"></div><h3>Flow gradient</h3><p>#1560ee &rarr; #0fd0ff &rarr; #19e6a8<br>Buttons and highlights</p></div></div></section><section><div class=\"eyebrow\">Type and voice</div><h2>Plain and confident</h2><p class=\"lead\"></p><div class=\"grid\"><div class=\"card\"><h3>Typeface</h3><p>Plus Jakarta Sans. Weight 800 for headlines, 400 to 600 for text.</p></div><div class=\"card\"><h3>Name</h3><p>Written CurrentFlo: one word, capital C and F, no w.</p></div><div class=\"card\"><h3>Voice</h3><p>Short sentences, plain words, no hype. Say what the product does.</p></div><div class=\"card\"><h3>Products</h3><p>Novion is a CurrentFlo product. Its own guide is at <a href=\"https://brand.novion.currentflo.com\"><u>brand.novion.currentflo.com</u></a>.</p></div></div></section><footer><span>&copy; 2026 CurrentFlo &middot; Operated by NK2 LLC &middot; <a href=mailto:help@novionai.currentflo.com>help@novionai.currentflo.com</a> &middot; Portland, OR &middot; <a href=\"/about\">About</a> &middot; <a href=\"/join\">Join our team</a> &middot; <a href=\"/brand\">Brand</a> &middot; <a href=\"/privacy\">Privacy</a> &middot; <a href=\"https://team.currentflo.com\">Staff Login</a></span></footer></div></body></html>";
const LOGO_B64 = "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";
const BADGE_B64 = "iVBORw0KGgoAAAANSUhEUgAAAiwAAABeCAMAAAA33L84AAABUWlDQ1BJQ0MgUHJvZmlsZQAAeJx9kL9LAmEcxj+nhWA2RA0NDTdFwxWiQS0NahBFw2EFatN5/gS1l7uLENr6B4T+gwqa25IGGxsagqgpamtqKmgpeePuDI2oZ3k/PO/Dw5cHApOGELUhoN5wrPRKUs1kc2roGQUFT4Zpi4Sur7v8/f7U+72fvZ11u37//6twoWibwCcQNYXlgKIB+p4jXN4HJqxMNgdKy+Wyzycu530+9zKb6RQo14BqVowCKC+Alh/wywNcr+2avRvc6yPFxtaG2wNMsUwVG0ENgyYqOvE/8vNePsUOgiYWVcpUcFBJILyGIiqrNDCZQ0MlRpQYMXfn3n53vf20vnfwBEsdKeVF31vrwNkChNt9b2YRxkbgqi0My/CsIBAoleD1FEazMH4D4W27FI/510eSMPwo5ds0hA6h25Ly40jK7jEEH+Cy8QUDp2ITOrol5gAAASBQTFRFFisaDRQcoNzXwL/DIEQ/HWRiQGBfTX6AX8OwgX+FrsC/DxEXDAwUDRwi/Pz8NVZYFCYrPGBgFzI0AAAAjuziiefbj/PmhYqSJioyL0ZJRUlSLjQ6NTpDj5Oae+nbidjQZWlyVVxklZmiUYmFcXR6eYOMb7exSnl3dXqETlVbaamltba4VWRqVpaQ2Nna5+fpxcXIMmBdGkdFDBMbetbMhsvFdcS6qKirOXVxe8vEDBMbSYJ9DRYYDBMbvL3ApfbsZ5aUBiEeY6Ocfe3g3d7g2+TkBAMtW6ScDBEbG1RPDBMbXKmhifDeDhMaevHgACUlu8DBF0A+NV5gou3mPIN6hrm3GD5AlqWmIB8jNYeAd/DchMS+Cw0ZQD9CWrCnYV9joLTRBAAAAGB0Uk5TCnL////////////+//7//////wD/////////////////////////////////////////zv///////3P/FLH//////////wr/N/+U//9O/wb///////////////82////Y3E9oAAAISFJREFUeNrtXYd/20ay9r17fQcCCAFEYy9iESlRVLFaLNnO2Y7j9ORy/f7//+LNbMOikZQlv9zP5CayRKItsN/OfDM7M3i2n2tv8Of23fX701O2a1vZTk/fX7+7lVDItGf5L/Zvv3m/w8kOMe+/ud1fB5Y31zuk7JrAy/XtarD87pRZem+LN8fatS1qWbi8qQbLOw0Vx3GSKLJ3betaFCWu4zAQSDh9VwGWN9ckTQB/ksg+Oant2va1kxPb7na7diMhIFC7LgXLsy+kUElsGw+JkiRxdm3rmss1SncSNaSS+eK2CJZbgRULoVKzlw7uCbu2hY2DwCG82K6VQ4sGi8CKE6FQwZ3oKNgZBFvcXOIvjkBLDixSrrgoVRIOlR1Str6hjrHdjGwRYPlOYCWZTCSYdm3XGCkjiZbvDLBcC7kymST8Dy1XhDKC3e+t+W3qFGACLZayiThY/iaAZE8isU+KlV3bToqr0NKwbaFq3imwPDs1sZLuuWvb2RRi6B80eDhaTt9IsFxzb13UjayHnIZJuZXdsmufA1oEEeH/oE1kKeccguWWYwW5rwPrwZKeSugrhZ7PGyzb6kcAUjiS5N5ysHDBYtkTd9Pj9R8pUD7nBxbGDdheGcOliBAtbxAsnLE0OGGBzeHi/OhuhwaCZIvBQi2qNThrIcnyjWS37mqsGKqHmn3QPr/cCp/MNoOFsw5XipZvECzvhTsuWiNWDPEBbDlte/W6f2DvwPKZE10uWk64aHm//+wNaSErst1NuK34y+23Pe98euH57fs/bkz9ICO5oPBNNTv61wdLxkZ85EzOPOvfXK7QP26NG0Snb569E1rIttbdq7oDZ3Tlee1XEfth3va9874LG9kLhtWUebIAmYejd0t/geEdzHoL0/NUbocy6x+0TtUCs5p3lRJcyHcCzF6CIYyNSZbxd0HmMxi+1PSeCqiB/B3oq6y8hY/2t4iTOtJQfveMe/qTbrTZxAAkKz7qn5rDnJfOV299z7u4fKkXBtaINAg7ne6sG4eGUIk7g0GHkMvv1+pOaFPYjWl3pxPL42YYkTPrdiI5NDF+nk0aljTJ+PZZut2i3btxUtalLnUBD5VOgHiW8CsksxgeZA3RNfEycahvHM/Vpf86Doi5A41ZZzBrqLF3urHmfVaMd91N1GOAqBNCZh/apYO7hAW4WN3OTN8B9QMfEt9/0n1iaazAghSXLwNdi5CnxszdTC4t523PP7vEuFwKlGHOCUoZoi6wgfTEZxT1gmA8DoYNNTmtDn4xDIKOJZ/5MKCn3+gFFv81EUdGvSG1oCvB0mmO8VMwliOV3x72AtwaBIOw2KMgGNKxA0HOodHs0CmsQZA8ECzimqLroheDJn3B70CAZ4g3Owwm8ukkQUcBIRxTL4IgVkDq9sb8NKHYh3rUwV3GwTjfLbCG/DJ4B3JmjHnXIW522dNLFo4WV9hDXzwTlOU/NzFsiKz49fbcZQQVjhfLHZ37Xnu+lLJiDVxw9B0rjAL5PGnUBwjapNOcSdkzC2hkus2AutdtimGi4/BqYWipw4LQspJuc2DJKYznNbaHvVnohDFCKsz1CRgiDA/tNLvSRzlrRmDRk36IGgIOfLxmGA+aHSWlxkHDCrGf6rjhMAQIB71EPHUOFjFFxj0UGVZjzO+P/scb7qZg4WPf61oAUXNc6M54aDG6g4kEWiPo8KuNrU+ghvidOSeCtHCwOPaJs1bjgVO7qPv+W7SAHB3yjxF1KGwQQTfuOo4HfDbGpG7jXixBEIxJZoMzbsoZ1KBRs3Du07MbjyWo6DhjaQExRiiBTpCAPq+xHcFCn6xurzjZAg6wMBjIQcGH7IAzHFpVpLpKsjTEvTiDZiy/GQzDdAGXprpQqR25lK8lC95/R2CchllKloCAg73ppPMBUM3GXScLdnxWY94rIRLpT8I7TqwI2KcBC448N55Pn0l+66wZayQrUx81zo+oexxmaaxY+Dma+h8+XNTWCycxqDSYchAnCjViZpP0pWcQ9uLBGDGjn6UEmYa6eJKm5FHbQYCla3F4B8PCEkZAExAHbqaZRm8C4knDQwgu9UkCfiD1zHjoGH2EiM/4lIimakjrvDCUh3abkyEdrcDC8Baj0nBFkiycpqUTwcF7QpHEPg1YCJ/S07IOLOrW3be+71+NCCr5TBP8rnZBrHfJ1iFOPGApCLiECJWIkTMdpYmDjzmcIBwaWtJGKLapWYZkQekoCA4Hi9huSBZqljp/BiyNMGmMO44mkuNhjMTjoe5+AqjUNoHsFqohVIWhUkPWoDmOQ0t7CRKpYlAVDkNIrR2hhkISM4qz8CcSzBqhVQaWAC8SDfQdcLwrIfvkpjOXLBuBRX12RuiEa89/IA1UaAgf5t5coYqau2slSxf3TyQHxMcZyOsKtcCtI5QWHZopMXSJv0gCG/SazZ4SJAiWuBFNxk3FHaNm0MMdpCROwdLt5cCC9JCYb49TbKaHpZLdrlFDkmBK5jRoUh9649ROGfaaQ2XQpJzFEvQ6xjaxlGRp4E8sJIu8pwHe8yDOw4VUNnZYkDopehCWgtvDbwcWJfhRcHi+P7WZ4LR5rAi4EHXxzkaRuxoswXiAN6sCZzqBmGIpWEgFMbrz4QzGY0vKwUZvFlFztELHURGnAaESxPZQgaUrrMxZXrIQwY2SRmPWnKXfzarZ7QaSxUGwSGsomFAnGqmvIIy6g94wgQxYqA94RDgg1IZCuBBYLBIZgeIsiMJGPAuMfmqwDBt4B13cAur+ift9IqfcxpJF4BY9K55PlMQqkyocK25Uq11+feX79bOrV24lxFECDDuzWRQqZaxJR9xU4tdB6YvqmnXG4ViZkQiGKMtZmijwEWmyi/ntnOCKSV/kLEhwgeCmEQCTIH4EWJJAGiyKs6SuQeEW6XVNNURtzNWQFeItOEqyJHyHxrCT+raRoofjZqNAcIf8GrOeFofE0j+Bz/uBYKG+3aNv/+rGtaRMyUsWx7Vn/WF/1L8Zjb5u/eXbujd1qhy6irMorwwqWzk9UK+oA2bjGU4TnCzdcZyCJc7cRCfgZuWAlW9HsPC8p6hZ5CI0By3LBMijwAIw6XVBEdyQpUYVhA1KFyehmbeGukqDKXOXgwU70hwoVcUaeC6UP9183wgsFFKCz66Rmn/DwSdYHXkwWJj9k889K1yKMBK4JmDcaNQfzWZ25BKWlmfftlq+b0OFg05aQ6njGkV4TLvGzbGl2VqTPzC0ZofKGyOsHZa1hoTBULqd1BDy38YwaBRkJdkuAKYTDq/4kWDB8zhxMFSkhBhYKt5w6CfcT9Cc5MGCHphGxrQnsJBft9NsKrDQaXk/wyJYpMkeasMLwQK/vRpCsHjeJae16N5HtEyCSSpUotnN/Wj4K6drpJCWfuu15/9kQ4U7V0gAc4UEyWVnglReDR23avlkwgc3No4bkAN/FhlOCNpzYEHZ9rA3xg8D8pAWJlww7E4m3bHJWT4CLCCvORs3hw0l/8YBX2aQ3miaCbM47iowmR7cOAi68aTTk05FCRYadK2O42A8ieOB8h6YYAkmeAcDyVn+ZSQLE2BZWtK977DO3t7egEmojPr9mmv/YW+vSW66l/hz4KFgabuVYGk04+z3kHTIOukk6cqenEw0hBmDhehg1wQLiZZYeMEaZB6k20P82AzG3aTk/rk1FJhWBo7LR0kWuiKOqJ750BG9FDMef0Jxb6F85In2oeDBY9rEHW4gNCF/AtgVvU/Ed5kUrCFOjJt4BwYzCscDxv41wEJmkCjXwg4RLHv/JE30A+of23VYE7/4Q0gLAIgY+8pv1efWA8gWWgyYgM/A7J/USJYR2SCunx4mL2Hp7ZY+TFSW4Z9KrElQZ9l4ibbU3S/7YGUDLayCdZAkVup8sgyAosOeu2BMvxuYpyA/UhKWyfrCDUD22fymYKlzsPBCL873BJbjiEWz4cjm1IWDJeFaCLcv5379hlW7bKA6YyAb9gLyv1wCUy6AGsxVe5YPUTDihHOh61ARqvOgGFwzSgJYSfAAy6aM57dAmbM0hVZJhIJ53Yfcwv8nWL5KjeYXBJa9o9FwFHFTmnHJchxqZ92lf3dT3v0VDkYoBtxkA8NLgKbRBJVAhCd5iJsEbEMuN6/ivswoHljdP9g8cv6TRYk9zCmnweIop4oAy94futwTR8JESBbl+P9KSpbKIO4SIVLOrCH/OKo6mBksKOatfBKwQMkvI0Um1+t1oYfZeQKrYAPFmfjJwuoe6MFVaki7WA4FWPYOQ/7ZyYHFHc1bCiwbzBUoeaCQgUrV8p6KK8sHB6+7KJROyJWrKqskS1GqQUZsmBF5VQIpm7WXE1Ks6jCWdf19EuA8HCwnRHCdrBrC9twxwHIcSgOp1rfP6v3VUYpl6gLKWA08+K5kcNeqHT5Z3hBALlwyk2ZekYQH5cpqowzTUukKJZoPoJI8QiF05QmsIR2+8r0CizCXlRoKxebo3nbbAiwbB2KDyQLBCG7dOAocSoNsIU+FcwUCUtH0MdYQrGDpxrUflW+86jtjUsCmp8qFN7OS+GCApwILgmN2hNBYPOdoGdC3zErVEIuGIwfBcrPyDqwiEcl3LYk7HSoUszYcq/gnHYKHD3icr9ZVsEK8wceBJR8d/oCc81VzwYgfh/LjypQurDGMzJh0Fciem2YAT2ANAYJFElxkJMMjzlcEc5lx3dPTYFn2R+5asDxfLBZN4/Qd/LwYGIbj34Njpekm4VorJFi8+B4PT6lBMjiSh7+QMdByoeYFXmdsPGg88veLCXy0GjId+7A2hQNWyI2yiheQzRYAKGYwFPwK6y6fTZnIWd9PDBYn6t9E/0uj4IR8QI4n5H/pCTXkWBFixXLWqSGOhEGqd5ocFqnf+vme0RbxOtnCYdtL9bdGGrfwu9oggoR/M0n3PJQdWStaqjhLiXyAqnigMlWZTwsBBuUXKDqiioK1TH9AznjKOXYKoutJwEKmM6ogezhyGXGWQ4fFfEyOYybAcoycRWCFrZMsYt6nORGBGm3+tBqLvUw77sAGYGlCKdSwBemyAv/8ZSqrNFg+RWL86jlbzkfWYzE/zpUDnNsMG6QlV/ipHggWaQ0hVmbSdD5EG2jC0XKUMEuAhdkcK7gMvRFYFqHWI4ZogPDLvXzrVngdoAQs7EXh8AAyYNl7zp4CLOWChmX8uaD+fbC3FXJp5SvK5JSJo8zVNbOHVblBbJXd9BCCe+LVI5Qs9rxGuuj3AiwOdNSgC85CYoeT3HVqSDIKpTkMyUKERjpxuo1k0hQK5TgElvEogClUDbAoKYWd6sRJPJYXUjJMgkUoHnisZCnV8FBqSDN4aEouAFsdzFw+uFB0/FQZ5QAVnX40WOrklONyRUkWHpYzkDOVW0OjYU3ERm0Klj21Em+ARQLweCL4WiJU0nPIp8ipZTzIShaIFRx4swTyjlSGl5I1igY9jRqC7EJN0bbN/EB2PaNASSowWGY+mVWVoDCTSnbNrpKUKqjHg6VGHtyI6yBHOOUILKiJxDwOOEMdRio2dzVYQIPlWAamGmoIFhkSCoJG7/E8rMnhixcvDlUwVO/F4eGikwfL8z1z/EFsk6hMwbKQgZaPBIt8sPbl6OZymT5nx3Vd5f1x1d/Mcpf2kj4agbKWmzb5tZP5rI0WHJ7L/mXNTYdXXIWpqxiHW2k3nMxfOvTedSPX1OZGrx4PFiK4LjpQhKPle+XqRyHyqxh1kiyRfPuIoyQLWweWvYVAfAoWKRl66dSbaNohx1oOfKg/mGpIYGuRPoeEK7LDHFjoAvAEkoXOUrvAIHUM4KH8XbHLfbt9ICOw3IPz9ivxWO02trOzq6vzqW2pZZT2OX11fn5+1Z4KdIzEV9imNUf7gh2MhMfWxnhFFdGAVzmXaHHO2+17AZH79tW5yAeJ8Ky/iKy/0fl52zZqCEzbdGzq3HX58VVrKh8DllHflWH8Qg1ZfMU51Hzyy1AEMDjW5mCRQ2yARYiqxJCOCzH8mpw8N9TVUU4NQVfJJe1tf65ITwYsEnKPlSz4M/fqfh0bpnuPJHymdb8t8tVwGLy7A4ECG9NkPLnnvSN6aN/RVx61+rmARh8/ir0878CVj8HFzAr6tlX3zpfy5vAqvgIL9uAXMW7TuofX5ldGcNXEhOt7/p2drkRE7fpfPK+fEj/X/1Cfrli6etCqM/lZ+v3IXBtC05kvObNE6xS1NpSazrCKs7zQ+sYEy6GWDOrmBlphGQCRIGjmCW6QQkMFYqdqTYDleJFqwEeDBS4pLPBg/vaCJr4sazStt9pSsvzxyvcEWJhdxz1RYPgEmrl4srbnt/yzNm+/CEz1/ZZ3dvDLRdtrteoHjohqOqjjl1/Pp2d1PJ0UAVO8skwXdtqv/QPhFX9bb53RtTFe0fcv5fD18Yq2Wti0EDut13huI30d+z5dtWD5QLD405peGzqUYOE6iUXHCizyLVgvkbPc3bDKBT0JloQP91EIGc6yyJjBWjEdi4zXY8F96axHmqiaYOHk6dB0gqfqSoLlSKiqw4xT7mNDFBwcRh9TNJlzg3N/qsBCs5uPjHvm11OweFPX/SGa49D5YqKf4OC//Xee7RTJZGgcyfqlk7jRZevbln8pH/9r74Jq5C8PEGk10ZGp95rAwukLKsIDdW3/DGUPm+OZ+8p8pnPayo0l+tx63bY16UWwiL7D0ywkYqJhJvjpUMkRe3T/BxHekqTh/kKysNVgEYP2PGMNie8G5rJNI9UsQpxw/hIbQsYguM+VHyVdx+NYHhuShcWaBj2as0RtCQZ4iUTgr9YasPT5OeaoTvr80ZyI70wXvx5Y9mfc7a2WNjWRlXl+/m8jCZb6t1KyIFg8BZa3qAIRLCPPr081k07PSf/YmNj154t6va9vyMUKO08Klr4jwyoVWMgYonjtkSMkPXf3K7DISLlVYGlIDYFWbgoWodRMl21Ka0HqlEOaH2Ppm81wFhBxWRnBJC7WNCWLJEYTeDKwWDyzQVkUHCysFCyCveDY8pEkHsM1Uho+K8CSnvslH2wMah7pVxE6Yi6gsisBy5SroRrqlQNXP/8ULNR+rvvnzrwu1SM8NViIs2DtHvZSZA59z9eGKLNs1J8hkxFcgnMWYTwbYKnmLIlis3EpWCDrdhVZvFwPfUls/1AZ1BmwiLisZuZej7UTV4NFHIFu/0c75Uike3PMqDU3rgPLUoGFJqGULNrrSgN7IjHl14Vis4nZXLrZNR8OFokgQw0hC1ou0XQi+aKeogKL2PkCr87hZKs9ngwsMqzSQ4eb8/IlL6/R5AOyPLm5n0UOj1Gg0X7BDDV0t97dTwxzIZSJoYYWpn+eX//vWg0pToJLgxxUCylXy9RQ2v3U8SLA8iUV15Ea8PEEF1UK1jE6mNfcAlhYFVhqOLavxHc/4SjXLunFhLOG8OyJgaVr9VENzUXdsDbR6Itp305TIATBLYDlFXKWGiKYAAcFyQKCf6KVhMaSUIVPCxaZZIZqiEQgVz7No19nmC80c2WknGUNF88xuJ/JegqCs8BasEgvSLOZEtxDTTrUFJooggvqQwDityrFkye4CyPNxnTOSMlCOV3CxB48muAylygnWq7oZ5kpjvC14CysgrO4mFgltQqBBa0eHyUBURHQBNd1MUUinfw1pMQtD0/bnkYpWF5rNeQbBLfVOvPRkFoaBoZJcNHW9whkaC1dOKAI7lOCpfYTiUF6ZyIlwCeofihfKE16lvkzMkb3q3/4G7j7U2PYWCkSFPZLM4a1KVYrBT/jkmchWIcEUAYsYv0hSStQSss7NiTLn/RZ9/Ye7+535+dUDRgB4x24RbBcZcBy8GOt9vMV/iFy8Lgaqot219dg8XzevvW0twqwPDW6XpC6CG+OAEtdm850cUteG/NBEYCetLoLYHl5LvjNpeBG8OQEl3xLiN1LeuVvbdS/R6RETumrwVH2/NAnV6MN6ziLSPj8NQeWgV67UW6BL5ULNhUdCddfh1AIUdCcOV04ORSajhlg4RsWTwQWxv5Ymx+ceTij61nTWUoWSU8ILC3Pu0Ngtbj5CxIsF/P5vN+f9yMhCcgJQuhrtb4966dm3Ut79BYBgyjwlOnsSzWE44hiR1tDKKjOzlDU3KThgaYashGef0bv/lf+a+LWTyxZxPwhv45/8RZva4YrHA6rKr3hXlLNuXnE1hNcwz+fgkUopkW6rPY/e2aAkkBDJ9HmcD5EYZGuUvNn3zWXDwRYHONCTwEWSlD/wf6H963fdnJgYUuSLEyD5bWQGRe2nArkZymazt7BfH6BUuRrC8zReulElyiV6veGn0V6ewgsWrKgE6fm+R/aEZRZQ6iFvLP/vjjAEipe2/kUaogXX0e0nP3sctaiC/jkKvo4WMbFl1VOYROw6GViPaCH0gkin52MsAp1wZIjHmuZrkLmFhIDuQ6ughLMOCsTLIYG/GhriKX5qyBcpoJivMIBE5IVfRpC3gAHy7dn8/n9/MZ2VOAL+Vnmmahkzln+g1ZMUHB8VYClzd26/Nyv/Ne+1CNLHJqpUoFIeZhz72n3b9Yacq88sZxQR0cfEl32xGBRtlqNV0q2BaMVzn4rI2CcJdacq19cOusK4hqSRSkeDRYJniDkIQad43QdUezOs04ODS2UBYsMnTpM+FydHJkRDgosLBM48yg/i33fn8sNaLwI5ypwp5vozqWyaDhYJAdJ46QRLP48e0bpZ6H1HOURZqP7uWQq7gX5R0BeTwKN/ez56k90yrXQaEbe0ErX51KwEFX2zi6oEXV69eROOR2yhTXYUZliuVstUZguKEdRLFTNv42V2c1oT1gjWXQUgY6Uk9FLR83xIFioxem0G4khEEoi5SRr2TvuBYPgcG/PXCvKSJZUAz7CGoLZHflCuEfl4sNf/D9yHNS81y2+ykvuN9+7lPxEmc7GUxFqCAoeXBrAdrrY9MsdMRVql75iRkDnE1f5iihKLTWdaamx5ilBl5UsJPVqPGRheYbvXhCBClmwVK4N/WiA5WRircmzBIUHmbUqAcMT4p1LqrP9KoKKZKVygmsMmgILO8yHRR4lZmCQYqZhKVgydo5sE7UCLUxnR410/HiwuH9FbXEwsu3Rgc/X5pSnrt6eji7ftustaQwBKNPZTHClleirqWj3DjOdckCLTQe85APMyGSY1+zavP0Bl6KkCcSvcj8azdFU9i6c1IO7FNyk5akQBpJSQkOSe+VAljsmUXhJxWERLByCsDL5sVyyrIxBjqbtun9Vy/AV9NY5opq/vVlOVUayZEkofZEb7kWmiqRSW8/zAds66HKQg1oMGal0pKeEFGIfz1n4OHrklcM6njhy0rfBludkGyE3wMVdxTPRGdby+5CNtsTvWsp2luxYrBAr0VIT0CK/LLpyyNtSf6XuJlJXwXMoQs1eeQQW4ApLqylaWxJgqXmtD3PpcVB8CiHUbn2YGoFWpYIC30b1MLDwqLkDXqk/LVmJixXRKxRkfx1t+iLB44xkyaeC4HAb8f1HTSubyNvIB3HD97nDJ8bhx89DyDrojh2WTQUZP8oaworjouEzURmPsDzw1Zf65Rknd/W7oRHOSBwXv9NNgAUJT/1OGMc/33l3F0JPYOyT2muuy6BDxK/iiVkqTzu9q/tiEdMmFAqqw8/Jxxg316XpjbymLqHs/lS/k5EP1ckC/KUxBJZTBZZNnptzQwrn7ZLx0j2U+dE/F2SFbfQOE2BUtsgok0YFJbG8kRlK+s/e4uj4+GjxfBBC/h1ForbSn9LD+RcT81UscfNwcXz85eIwSMwcz5AqPg1MCNCR8aPAAi66WbBhLDukLxt1TvrTg4PpvOboR+KORqMIsg+IvlNtJhGAf4onyTeqAvfRzSu8yLQfZWjEyXxKlz5xdHK1jSUg5Zz/8b/USfk5+dDN8C89WWz8wKW2g3/YbOVrdECB5VS+6OFkE7Dw+0ZXdP2q7xJZeemgZwXJyrI042FlhHPupT3ZxLkQS2CHYVnibVm1nEK2FB2ehCyTcVzMGdX1fuDj/SxUnQlbIcWL12rMZMqLx1PSAZPiGgXl9Z+iwimualu5nHdxaTP9JJsjqW9PFzoyrsPyaY6rh12/6IG/QmaJi2EAm1VyX6I3kV44hK8bIrJyYZcVVGEPz8aCSkCt2HU1HuFBl30YZ2Fl0xGyb7zK62bY4FmYGe+QdWLAiqhqGQWuO2aVeDCsdYlLUJEQpV8hw19OhS82W/+2IH3NGlVRntbm/gf/fLTuDREPq5hRYupvUujl4UULgG2oOTfOG0rfdF2ShJHXp1Xla6C0NgJkXwVX3ZfVaUpGuRhWKDOxCixRjavE6/S1d2tkkTlbqJS/R9HHfRd2L9SsLJBQVHwr3tBelZZWniAGUDnEABul4xeuVlk+Biz92jt8oSb6S6JuAhu+qYif36VK/dPCG1thW8CyVtUVhiyfsLiyYFWmqlVBmMDG9UJg9egAQHn/sju5Nl/vwxdq4qt6LXoteLTGTw+QLWRl39csALalYDFKHKwXxFAmHlbkIYKJkzKaAqtFVUlVjsoaZbASLOK7aJbIV/Wql4Dzd/WuB0s28Xh9UbfPACxV9VlKSybBeqVThqqiuqoyU/K1x2B1nYXKMoxFGJacrPAS8NtTItGNE9vZxDQoI3QAnzNzWVtyY4M6LdWbsmnsxghCJbcpe7dxCrFs2a/SomWpPMkXbim5D2Qs4t2rp/v4EvD9ayFaTpJ1ToeiQWv4JD9bxFQXTa4qpFIoCQVltscKklDuds8WgcqLmtSrki/OsqI+TFmxoHz9jkQKlut95Cz7t8KjyCkvrK7cCqy64svnbxdt6p0oDFi5hfIQb0dKdMsZECuUZNiogA+sUD/qFUKCoFjsFiXL/r4QLSwi8/nzpB1PjYZtuGeV8GJ3ufcWBYsAy3enQhFNoh0wdi211UCIEO5jOf1OgmX/HZMW0Q4tW4+TrJpcSsLC3u0rsEhF5NonDWunhrYbLZmYnejEFkFU1/spWL77QqKFahWv4se7tkWwcaKuxMoX3xlg2b9VaPnRJuGyqnjmrm1HcxK7K3XQF7f7JlgUWhwkNHZi7R7VVtMWKiKU2Cd2lMWKBsv+/heyLl40O6GXqZYUCt+1LWgcBFxmYJJyFisGWCRaCC4IKjtqJIlLhUfcXduehtnsSYTjX0v1S4oVEyzPfscUXBo24qVWO6nt2ta1kxOESuQoKnK9v18Glv39v50aUaRJg8uiXduuFvH3uaswzNN3+1Vg2f/u+tTkOmni4a5tTTOcLafXGXTkwIJWURYuu7a97fT6dn81WBAu37zf4WWHlPff3BagUQDLG8LLu+v3pzvEbCtOTt9fv7uVUMi0/wODxFCV66rerQAAAABJRU5ErkJggg==";

// ---- Ready-made apps (2026-12-16): real Novion apps a business or event can open, try and remix. One page each, at /apps/<name>.
const NVA = "https://app.novionai.currentflo.com";
const READY_APPS = [
  { id: "booking-request-page", t: "23495e500b53e97574727aff", a: "dog-groomer-booking", name: "Booking request page", h: "Take booking requests", g: "without the phone tag.", line: "Customers pick a service, see the price, choose a day and a time window, and send you the request.", sample: "Suds & Paws, a made-up mobile dog groomer", who: "Groomers, cleaners, detailers, stylists, repair and mobile services.", get: [["Prices that update as they choose", "Service and size set the price before anyone calls."], ["A day and a time window", "You confirm the exact time yourself."], ["Private requests", "Names and phone numbers are only shown to you."]], ask: ["Change it to my car detailing business, with exterior, interior and full detail.", "Only offer Tuesday to Saturday.", "Add a box for the address and parking notes."], q: "Does it put bookings on my calendar?", r: "No. It sends you the request with the day and time window they picked, and you confirm it. That keeps you in charge of your schedule." },
  { id: "instant-quote-page", t: "f5aed2db539990e1d657766f", a: "painting-quote", name: "Instant quote page", h: "Give a price range", g: "before you drive out.", line: "Customers describe the job with a few taps, watch the price range change, then send you the details.", sample: "Northside Painting, a made-up house painter", who: "Painters, landscapers, movers, cleaners, remodelers and anyone who quotes by size.", get: [["A live price range", "It moves as they change rooms, size or finish."], ["Your own pricing", "Tell Novion your rates and it sets them."], ["The whole job in one message", "You see what they picked, not just \u201ccall me\u201d."]], ask: ["Use my prices: $2.10 a square foot for walls, $45 a door.", "Change it to a lawn care quote by lot size.", "Show a minimum job price of $350."], q: "Is the number a binding quote?", r: "It's shown as a range, and you decide the final price. You can ask Novion to add a line that says estimates are confirmed after a visit." },
  { id: "order-ahead-page", t: "85370f5141397920d962095d", a: "corner-cup", name: "Order-ahead page", h: "Take pickup orders", g: "from one link.", line: "A small shop site with a menu, opening hours and an order form that reaches you.", sample: "Corner Cup, a made-up coffee shop", who: "Coffee shops, bakeries, food trucks, farm stands and pop-ups.", get: [["Menu and total", "People add items and see what it comes to."], ["Pickup time and notes", "Milk, allergies, a name for the cup."], ["Pay at the counter", "No card details are collected online."]], ask: ["Replace the menu with my bakery's: sourdough $9, focaccia $7, cookies $3.", "Make it dark green and cream.", "Stop orders after 2 pm."], q: "Can it take payments?", r: "No. Novion apps don't collect card numbers. People pay when they pick up, or you can add a button that opens your own payment link." },
  { id: "table-menu", t: "f93b147288064d0772d58122", a: "table-menu", name: "QR table menu", h: "A phone menu", g: "for every table.", line: "Guests scan a code, filter by vegetarian, spicy or gluten free, and show their list to the server.", sample: "Luna Azul, a made-up taqueria", who: "Restaurants, bars, food halls and catering.", get: [["A QR code to print", "It's in the Share screen. Put it on tables or in the window."], ["Filters guests use", "Vegetarian, spicy and gluten free."], ["Change prices any time", "The same code always opens the latest version."]], ask: ["Here's my menu. Replace everything with it.", "Add a happy hour section from 3 to 6.", "Show the menu in English and Spanish."], q: "If I change a price, do I reprint the code?", r: "No. The code opens the same address, and that address always shows the latest version." },
  { id: "event-rsvp-page", t: "e99bfa0804cbf4cc20561868", a: "block-party-rsvp", name: "Event RSVP page", h: "Know who's coming", g: "and what they're bringing.", line: "One link with the date, the place, a live headcount and a list of dishes.", sample: "A made-up block party on Maple Street", who: "Block parties, reunions, showers, team dinners and potlucks.", get: [["A live headcount", "Everyone sees how many are coming."], ["Who brings what", "No more six bowls of potato salad."], ["Private contact details", "Names and phone numbers are only shown to you."]], ask: ["Change it to my daughter's graduation party on June 12.", "Add a yes, no or maybe choice.", "Ask about food allergies."], q: "Do guests need an account?", r: "No. They open the link on any phone and reply." },
  { id: "launch-waitlist-page", t: "8f8b95683a22e6937799a8e4", a: "ember-lane", name: "Launch waitlist page", h: "Collect a waitlist", g: "before you launch.", line: "A coming-soon page with your product, a sign-up form and a live count of who is waiting.", sample: "Ember Lane, a made-up hot sauce", who: "New products, restaurants before opening day, courses, drops and side projects.", get: [["Sign-ups you can export", "Open them in Excel or Google Sheets."], ["A live count", "It starts at zero and only counts real sign-ups."], ["Looks like your brand", "Ask for your colors and wording."]], ask: ["Change it to my candle brand with three scents.", "Add a countdown to March 1.", "Ask which city they live in."], q: "Does it send emails to my list?", r: "No. It collects the addresses for you. Export them and send from the email tool you already use." },
  { id: "volunteer-sign-up-sheet", t: "2601ec5caee0c943820abdaa", a: "volunteer-shifts", name: "Volunteer sign-up sheet", h: "Fill every shift", g: "without a spreadsheet.", line: "Shifts with the spots left, updated live. When one fills up, it closes by itself.", sample: "A made-up Saturday at a food bank", who: "Food banks, schools, churches, teams and festivals.", get: [["Spots left, live", "Everyone sees the same numbers."], ["Full shifts close", "No double booking."], ["A private contact list", "Names and phone numbers are only shown to you."]], ask: ["Change it to snack duty for my kid's soccer team.", "Add a Sunday shift from 1 to 4 with 8 spots.", "Ask for a T-shirt size."], q: "Can people cancel a shift?", r: "Ask Novion to add a cancel button, or delete the entry yourself under Code, Live apps." },
  { id: "customer-vote-page", t: "2243f39f9157b6a7c7a81db5", a: "flavor-vote", name: "Customer vote page", h: "Let customers pick", g: "what comes next.", line: "Six choices, one vote each, with results that move as people vote.", sample: "Scoop Society, a made-up ice cream shop", who: "Cafes, breweries, bookshops, clubs and classrooms.", get: [["One vote per person", "Counted by browser, so no sign-in."], ["Live results", "Put it on a screen in the shop."], ["A reason to come back", "Change the choices every month."]], ask: ["Change it to next month's book club pick.", "Add photos drawn for each choice.", "Close voting on the 25th."], q: "Can someone vote twice?", r: "Each browser gets one vote. Someone with two devices could vote twice, so use it for fun decisions, not elections." }
];
const READY_FAQ = [
  ["Is it free?", "Yes. You can change it and put it online without an account. A free account keeps your app and its entries from being tied to one browser."],
  ["Where do the entries go?", "To you, in Novion under Code, Live apps. You can read them, export them for Excel or ask Novion about them. Once your email is confirmed, Novion also emails you when a form comes in, at most once an hour per app."],
  ["Can I use it with my website?", "Yes. Novion gives you a line of code that shows the app inside your own page. You also get a short link you can name and a QR code."]
];
const READY_CSS = "<style>@media(max-width:640px){nav .links a:not(:last-child){display:inline-block}nav{flex-wrap:wrap}nav .links a{padding:9px 10px}}h1{font-size:clamp(38px,6.4vw,66px)}.ra-top{padding:54px 0 0;max-width:720px}.ra-top .sub{margin:18px 0 0}.crumb{font-size:14px;font-weight:600;color:var(--ink);margin-bottom:14px}.crumb a{color:var(--blue)}.ra-grid{display:grid;gap:24px;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));padding:40px 0 10px}.ra-c{display:block;background:#fff;border:1px solid var(--line);border-radius:22px;overflow:hidden;transition:transform .2s,border-color .2s,box-shadow .2s}.ra-c:hover{transform:translateY(-4px);border-color:var(--cyan);box-shadow:0 18px 40px rgba(21,96,238,.14)}.ra-c img{display:block;width:100%;height:auto;aspect-ratio:1200/630;object-fit:cover;background:#0a1018}.ra-c b{display:block;padding:18px 20px 0;font-size:19px;letter-spacing:-.01em;line-height:1.3}.ra-c span{display:block;padding:5px 20px 20px;color:var(--ink);font-size:15px;line-height:1.5}.ra-c:focus-visible,.btn:focus-visible{outline:3px solid var(--cyan);outline-offset:3px}.ra-hero{display:grid;gap:44px;grid-template-columns:minmax(0,1fr) 372px;align-items:start;padding:44px 0 10px}.ra-hero h1{font-size:clamp(38px,5.4vw,60px)}.ra-hero .sub{margin:18px 0 0;max-width:540px}.ra-b{display:flex;flex-wrap:wrap;gap:12px;margin:26px 0 0}.ra-b .btn.s{margin:0}@media(max-width:480px){.ra-b{gap:10px}.ra-b .btn{padding:14px 20px}}.ra-who{margin:26px 0 0;color:var(--ink);font-size:15.5px;max-width:540px}.ra-who b{color:var(--navy)}.ra-ph{position:relative;width:100%;max-width:372px;margin:0 auto;border:9px solid #0b1430;border-radius:42px;background:#0b1430;box-shadow:0 30px 70px rgba(21,96,238,.22);overflow:hidden}.ra-ph iframe{display:block;width:100%;height:660px;border:0;border-radius:32px;background:#fff}.ra-cap{text-align:center;color:var(--ink);font-size:13.5px;margin:12px 0 0}.ra-get{display:grid;gap:26px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));margin-top:26px}.ra-get h3{font-size:19px;letter-spacing:-.01em;margin-bottom:4px}.ra-get p{color:var(--ink);font-size:15.5px}.ra-ask{display:grid;gap:12px;margin-top:24px;max-width:720px}.ra-ask a{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 20px;background:#fff;border:1px solid var(--line);border-radius:18px 18px 18px 5px;font-size:16px;line-height:1.45}.ra-ask a:hover{border-color:var(--cyan)}.ra-ask i{flex:none;font-style:normal;font-weight:700;font-size:14px;color:var(--blue)}details{max-width:760px;border-top:1px solid var(--line);padding:4px 0}details:last-of-type{border-bottom:1px solid var(--line)}summary{cursor:pointer;font-weight:700;font-size:17px;padding:14px 0}details p{color:var(--ink);padding:0 0 16px}.ra-end{background:var(--grad);border-radius:28px;padding:44px 32px;margin:20px 0 60px;color:#041033}.ra-end p{margin:6px 0 20px;max-width:560px}.ra-end .btn{background:#041033;color:#fff}section{padding:52px 0}@media(max-width:900px){.ra-hero{grid-template-columns:1fr;padding-top:34px}}@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}</style>";
function readyFrame(title, desc, path, pic, ld, main) {
  const css = ABOUT_PAGE.slice(ABOUT_PAGE.indexOf("<style>"), ABOUT_PAGE.indexOf("</style>") + 8), foot = ABOUT_PAGE.slice(ABOUT_PAGE.lastIndexOf("<footer>"), ABOUT_PAGE.lastIndexOf("</footer>") + 9);
  return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + hx(title) + "</title><meta name=\"description\" content=\"" + hx(desc) + "\"><link rel=\"canonical\" href=\"" + SITE + path + "\"><meta property=\"og:type\" content=\"website\"><meta property=\"og:site_name\" content=\"CurrentFlo\"><meta property=\"og:title\" content=\"" + hx(title) + "\"><meta property=\"og:description\" content=\"" + hx(desc) + "\"><meta property=\"og:url\" content=\"" + SITE + path + "\"><meta property=\"og:image\" content=\"" + pic + "\"><meta name=\"twitter:card\" content=\"summary_large_image\"><meta name=\"theme-color\" content=\"#f7fafe\"><link rel=\"icon\" href=\"/logo.png\"><link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin><link href=\"https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap\" rel=\"stylesheet\"><script type=\"application/ld+json\">" + JSON.stringify(ld).replace(/</g, "\\u003c") + "</script>" + css + READY_CSS + "</head><body><div class=\"blob b1\"></div><div class=\"blob b2\"></div><div class=\"wrap\"><nav><a class=\"brand\" href=\"/\"><img src=\"/logo.png\" alt=\"\">Current<span>Flo</span></a><div class=\"links\"><a href=\"/apps\" class=\"on\">Apps</a><a href=\"/pricing\">Pricing</a><a href=\"/about\">About</a><a href=\"" + NVA + "/?signup=1\">Sign up free</a></div></nav>" + main + foot + "</div></body></html>";
}
const readyPic = (x) => NVA + "/p/" + x.t + ".jpg";
const readyCard = (x) => "<a class=\"ra-c\" href=\"/apps/" + x.id + "\"><img src=\"" + readyPic(x) + "\" alt=\"\" width=\"1200\" height=\"630\" loading=\"lazy\"><b>" + hx(x.name) + "</b><span>" + hx(x.line) + "</span></a>";
const readyEnd = "<div class=\"ra-end\"><h2>Need something else?</h2><p>Describe it in a sentence. Novion builds it, usually in under a minute, and gives you a link.</p><a class=\"btn\" href=\"" + NVA + "/\">Describe your app</a></div>";
function readyIndex() {
  const title = "Ready-made apps for small businesses and events | CurrentFlo", desc = "Free booking, quote, order, menu, RSVP and sign-up pages that work from the first minute. Open one, try it, then change it by asking.";
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: SITE + "/apps", mainEntity: { "@type": "ItemList", itemListElement: READY_APPS.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, url: SITE + "/apps/" + x.id })) } };
  return readyFrame(title, desc, "/apps", readyPic(READY_APPS[0]), ld, "<header class=\"ra-top\"><h1>Start with an app <span class=\"g\">that already works.</span></h1><p class=\"sub\">Pick one, try it on your phone, then tell Novion what to change. It's free, and what people send goes straight to you.</p></header><div class=\"ra-grid\">" + READY_APPS.map(readyCard).join("") + "</div>" + readyEnd);
}
function readyPage(x) {
  const path = "/apps/" + x.id, title = x.name + ": free and ready to change | CurrentFlo", mk = NVA + "/?remix=" + x.t, faq = [[x.q, x.r]].concat(READY_FAQ);
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Apps", item: SITE + "/apps" }, { "@type": "ListItem", position: 2, name: x.name, item: SITE + path }] },
    { "@type": "WebApplication", name: x.name, url: SITE + path, image: readyPic(x), description: x.line, applicationCategory: "BusinessApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } },
    { "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f[0], acceptedAnswer: { "@type": "Answer", text: f[1] } })) }] };
  return readyFrame(title, x.line + " Free to use, no account needed to start.", path, readyPic(x), ld,
    "<div class=\"ra-hero\"><div><p class=\"crumb\"><a href=\"/apps\">Apps</a> / " + hx(x.name) + "</p><h1>" + hx(x.h) + " <span class=\"g\">" + hx(x.g) + "</span></h1><p class=\"sub\">" + hx(x.line) + "</p><div class=\"ra-b\"><a class=\"btn p\" href=\"" + mk + "\">Make it yours</a><a class=\"btn s\" href=\"" + NVA + "/a/" + x.a + "\">Open full screen</a></div><p class=\"ra-who\"><b>Good for:</b> " + hx(x.who) + "</p></div><div><div class=\"ra-ph\"><iframe src=\"" + NVA + "/p/" + x.t + "?embed=1\" title=\"" + hx(x.name) + ", live example\" loading=\"lazy\"></iframe></div><p class=\"ra-cap\">It's live, so try it. Sample: " + hx(x.sample) + ".</p></div></div>" +
    "<section><h2>What you get</h2><div class=\"ra-get\">" + x.get.map((f) => "<div><h3>" + hx(f[0]) + "</h3><p>" + hx(f[1]) + "</p></div>").join("") + "</div></section>" +
    "<section><h2>Change it by asking</h2><p class=\"lead\" style=\"margin-bottom:0\">Tap a request below to start with it, or tap Make it yours and type your own.</p><div class=\"ra-ask\">" + x.ask.map((s) => "<a href=\"" + mk + "&amp;change=" + encodeURIComponent(s) + "\"><span>" + hx(s) + "</span><i>Try it</i></a>").join("") + "</div></section>" +
    "<section><h2>Questions</h2>" + faq.map((f) => "<details><summary>" + hx(f[0]) + "</summary><p>" + hx(f[1]) + "</p></details>").join("") + "</section>" +
    "<section><h2>More ready-made apps</h2><div class=\"ra-grid\" style=\"padding-top:22px\">" + READY_APPS.filter((y) => y !== x).slice(0, 3).map(readyCard).join("") + "</div></section>" + readyEnd);
}
function readyRoute(p) {
  if (p === "/apps") return readyIndex();
  const x = READY_APPS.find((y) => "/apps/" + y.id === p); return x ? readyPage(x) : null;
}
// The same apps on the home page, between the demo and the products.
const READY_HOME = "<section id=\"apps\"><style>" + ".rh-row{display:grid;gap:16px;grid-template-columns:repeat(4,1fr)}.rh-c{display:block;background:#fff;border:1px solid var(--line);border-radius:18px;overflow:hidden;color:var(--navy);transition:transform .2s,border-color .2s,box-shadow .2s}.rh-c:hover{transform:translateY(-4px);border-color:var(--cyan);box-shadow:0 16px 36px rgba(21,96,238,.14)}.rh-c:focus-visible{outline:3px solid var(--cyan);outline-offset:2px}.rh-c img{display:block;width:100%;height:auto;aspect-ratio:1200/630;object-fit:cover;background:#0a1018}.rh-c b{display:block;padding:13px 15px 15px;font-size:16px;line-height:1.3}.rh-all{display:inline-block;margin-top:20px;font-weight:700;color:var(--blue)}@media(max-width:900px){.rh-row{grid-template-columns:1fr 1fr}}@media(prefers-reduced-motion:reduce){.rh-c{transition:none}.rh-c:hover{transform:none}}" + "</style><div class=\"rv\"><h2>Ready-made apps for a business or event</h2><p class=\"lead\">Bookings, quotes, orders and sign-ups that work from the first minute. Try one, then tell Novion what to change.</p></div><div class=\"rh-row\">" + READY_APPS.map((x) => "<a class=\"rh-c\" href=\"/apps/" + x.id + "\"><img src=\"" + readyPic(x) + "\" alt=\"\" width=\"1200\" height=\"630\" loading=\"lazy\"><b>" + hx(x.name) + "</b></a>").join("") + "</div><a class=\"rh-all\" href=\"/apps\">See what each one does</a></section>\n\n";
const HOME_PAGE = PARENT_HOME.replace("<section id=\"products\">", () => READY_HOME + "<section id=\"products\">").replace("<a href=\"#products\">Products</a>", "<a href=\"/apps\">Apps</a><a href=\"#products\">Products</a>").replace("a.href=A+\"/p/\"+x.token", "a.href=A+(x.slug?\"/a/\"+x.slug:\"/p/\"+x.token)");
const WORKER = {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.hostname.startsWith("www.")) { url.hostname = url.hostname.slice(4); return Response.redirect(url.toString(), 301); }
    const p = url.pathname;
    try {
      if (url.hostname === CHECKOUT_HOST && p !== "/logo.png" && p !== "/badge.png" && p !== "/favicon.ico") {
        if (p === "/") return html(await checkoutPage(env));
        const plan = p.slice(1).replace(/\/$/, "");
        if (PLAN_LIST.some(x => x[0] === plan)) return new Response(null, { status: 302, headers: { location: "https://app.novionai.currentflo.com/checkout?plan=" + plan, "cache-control": "no-store" } });
        return Response.redirect("https://" + CHECKOUT_HOST + "/", 302);
      }
      if (CRM_PAUSED && (url.hostname === "crm.currentflo.com" || CRM_PATHS(p)) && p !== "/logo.png" && p !== "/badge.png") {
        if (p === "/mcp" || p.startsWith("/api/")) return new Response(JSON.stringify({ error: "The CurrentFlo CRM is paused." }), { status: 503, headers: { "content-type": "application/json", "cache-control": "no-store" } });
        return html(crmPausedPage());
      }
      if (url.hostname === "crm.currentflo.com" && (p === "/" || p === "")) return Response.redirect("https://currentflo.com/crm", 302);
      if (p === "/pricing") return html(await pricingPage(env));
      if (p === "/badge.png") { const bin = atob(BADGE_B64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Response(u, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } }); }
      if (p === "/favicon.ico") return Response.redirect(new URL("/logo.png", url).toString(), 301);
      if (p === "/logo.png") { const bin = atob(LOGO_B64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Response(u, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } }); }
      if (p === "/" ) return html(HOME_PAGE);
      if (p === "/apps" || p.startsWith("/apps/")) { const ra = readyRoute(p.length > 1 ? p.replace(/\/+$/, "") : p); return ra ? html(ra) : Response.redirect(url.origin + "/apps", 302); }
      if (p === "/staff" || p === "/login") return Response.redirect("https://team.currentflo.com/", 302);
      if (p === "/about") return html(ABOUT_PAGE);
      if (p === "/join") return html(joinPage(ABOUT_PAGE));
      if (p === "/careers" || p === "/opportunity") return Response.redirect(url.origin + "/join", 302);
      if (p === "/applications") return html(applicationsPage(ABOUT_PAGE));
      if (p === "/brand") return html(BRAND_PAGE);
      if (p === "/map") return html(MAP);
      if (p === "/optout") return html(OPTOUT);
      if (p === "/search") return html(SEARCH);
      if (p === "/insurance") return html(INSURANCE);
      if (p === "/leads") return html(LEADS);
      if (p === "/app") return html(APP);
      if (p === "/privacy") return html(PRIVACY);
      if (p === "/buyers") return html(BUYERS);
      if (p === "/crm") return html(CRM_PLUS);
      if (p === "/mcp") return await mcpRoute(req, env);
      if (p === "/sitemap.xml") return new Response(sitemap(), { headers: { "content-type": "application/xml", "cache-control": "public, max-age=3600" } });
      if (p === "/robots.txt") return new Response(ROBOTS, { headers: { "content-type": "text/plain" } });
      if (p.startsWith("/quotes")) { const r = seoRoute(p); if (r) return r; return new Response("Not found", { status: 404 }); }
      if (p === "/partners") return html(PARTNERS_PAGE(await partnerList(env)));
      if (p.startsWith("/api/")) {
        await ensureDb(env.DB);
        if (p === "/api/join" || p === "/api/applications") { const cr = await careersApi(env, req, p, getAuth, sha256); return cr || json({ error: "not found" }, 404); }
        if (p === "/api/homes" && req.method === "GET") {
          const { results } = await env.DB.prepare("SELECT id,owner,address,city,lat,lng,year_built,sqft,value_band,tenure,owner_occupied,household,interests,buying,solar,insurance,roof,reasons,status FROM homes WHERE suppressed=0").all();
          return json({ homes: results, demo: true });
        }
        if (p === "/api/home" && req.method === "GET") {
          const id = +url.searchParams.get("id");
          const { results } = await env.DB.prepare("SELECT outcome,note,created_at FROM outcomes WHERE home_id=? ORDER BY id DESC LIMIT 20").bind(id).all();
          return json({ history: results });
        }
        if (p === "/api/outcome" && req.method === "POST") {
          const b = await req.json();
          if (!OUTCOMES[b.outcome] || !Number.isInteger(b.home_id)) return json({ error: "bad request" }, 400);
          const note = String(b.note || "").slice(0, 500);
          await env.DB.batch([
            env.DB.prepare("INSERT INTO outcomes (home_id,outcome,note) VALUES (?,?,?)").bind(b.home_id, b.outcome, note),
            env.DB.prepare("UPDATE homes SET status=?, suppressed=CASE WHEN ?='do_not_contact' THEN 1 ELSE suppressed END, updated_at=datetime('now') WHERE id=?").bind(b.outcome, b.outcome, b.home_id),
          ]);
          if (b.outcome === "do_not_contact") {
            const h = await env.DB.prepare("SELECT address,city FROM homes WHERE id=?").bind(b.home_id).first();
            if (h) await env.DB.prepare("INSERT INTO suppression (address,city,source) VALUES (?,?,'rep')").bind(h.address, h.city).run();
          }
          return json({ ok: true });
        }
        if (p === "/api/optout" && req.method === "POST") {
          const b = await req.json();
          const address = String(b.address || "").trim().slice(0, 200), city = String(b.city || "").trim().slice(0, 100);
          if (!address || !city) return json({ error: "Address and city are required." }, 400);
          await env.DB.prepare("INSERT INTO suppression (name,address,city,email,source) VALUES (?,?,?,?,'web')").bind(String(b.name || "").slice(0, 100), address, city, String(b.email || "").slice(0, 200)).run();
          const r = await env.DB.prepare("UPDATE homes SET suppressed=1, updated_at=datetime('now') WHERE lower(address)=lower(?) AND lower(city)=lower(?)").bind(address, city).run();
          return json({ ok: true, matched: r.meta.changes });
        }
        if (p === "/api/people" && req.method === "GET") {
          const q = (url.searchParams.get("q") || "").trim().slice(0, 80), where = ["suppressed=0"], args = [];
          if (q) { where.push("(name LIKE ? OR title LIKE ? OR company LIKE ?)"); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
          for (const f of ["industry", "seniority", "city", "department"]) { const v = url.searchParams.get(f); if (v) { where.push(`${f}=?`); args.push(v); } }
          const page = Math.max(0, +url.searchParams.get("page") || 0);
          const total = (await env.DB.prepare(`SELECT COUNT(*) n FROM pros WHERE ${where.join(" AND ")}`).bind(...args).first()).n;
          const { results } = await env.DB.prepare(`SELECT p.*, (s.id IS NOT NULL) saved FROM pros p LEFT JOIN saved s ON s.pro_id=p.id WHERE ${where.map(w => w.replace(/^(\w)/, "p.$1")).join(" AND ")} ORDER BY p.name LIMIT 25 OFFSET ?`).bind(...args, page * 25).all();
          return json({ total, page, people: results, demo: true });
        }
        if (p === "/api/save" && req.method === "POST") {
          const b = await req.json(); if (!Number.isInteger(b.pro_id)) return json({ error: "bad request" }, 400);
          if (b.remove) await env.DB.prepare("DELETE FROM saved WHERE pro_id=?").bind(b.pro_id).run();
          else await env.DB.prepare("INSERT OR IGNORE INTO saved (pro_id) VALUES (?)").bind(b.pro_id).run();
          return json({ ok: true });
        }
        if (p === "/api/saved") {
          const { results } = await env.DB.prepare("SELECT p.* FROM saved s JOIN pros p ON p.id=s.pro_id WHERE p.suppressed=0 ORDER BY s.id DESC").all();
          return json({ people: results });
        }
        if (p === "/api/optout-pro" && req.method === "POST") {
          const b = await req.json(); const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
          if (!email.includes("@")) return json({ error: "Enter your work email." }, 400);
          await env.DB.prepare("INSERT INTO suppression (email,source) VALUES (?,'web-pro')").bind(email).run();
          const r = await env.DB.prepare("UPDATE pros SET suppressed=1 WHERE lower(work_email)=?").bind(email).run();
          return json({ ok: true, matched: r.meta.changes });
        }
        if (p === "/api/insurance-lead" && req.method === "POST") {
          const b = await req.json().catch(() => ({}));
          if (b.company_website) return json({ ok: true }); // honeypot
          const t = (k, n = 200) => String(b[k] ?? "").trim().slice(0, n);
          const need = ["first_name", "last_name", "phone", "email", "dob", "zip", "policy_type", "face_amount"];
          const miss = need.filter(k => !t(k)); if (miss.length) return json({ error: "Please fill in: " + miss.join(", ").replace(/_/g, " ") }, 400);
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t("email"))) return json({ error: "Please enter a valid email." }, 400);
          if (t("phone").replace(/\D/g, "").length < 10) return json({ error: "Please enter a 10-digit phone number." }, 400);
          if (!b.consent) return json({ error: "Please check the box so we can contact you." }, 400);
          const dob = t("dob", 10), age = dob ? Math.floor((Date.now() - Date.parse(dob)) / 31557600000) : null;
          const clean = {}; for (const [k, v] of Object.entries(b)) if (!/ssn|social|license/i.test(k)) clean[k] = typeof v === "string" ? v.slice(0, 500) : v;
          const r = await env.DB.prepare("INSERT INTO ins_leads (first_name,last_name,phone,email,city,state,zip,policy_type,face_amount,age,tobacco,best_time,data,consent,source,user_agent,consent_v,consent_text,ip) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
            .bind(t("first_name"), t("last_name"), t("phone", 30), t("email"), t("city"), t("state", 30), t("zip", 10), t("policy_type"), t("face_amount"), Number.isFinite(age) ? age : null, t("tobacco", 10), t("best_time"), JSON.stringify(clean), 1, t("source") || "currentflo.com/insurance", (req.headers.get("user-agent") || "").slice(0, 200), 2, CONSENT_V2, req.headers.get("cf-connecting-ip") || "").run();
          const id = r.meta.last_row_id;
          if (!(age != null && age < 18)) { try { await routeLead(env.DB, id); } catch (e) {} }
          return json({ ok: true, id });
        }
        if (p.startsWith("/api/admin/")) {
          const key = req.headers.get("x-admin-key") || "";
          const want = env.ADMIN_KEY || ""; let diff = want.length === key.length && want.length >= 16 ? 0 : 1; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ key.charCodeAt(i);
          if (diff) return json({ error: "Unauthorized" }, 401);
          if (p === "/api/admin/leads") {
            const st = url.searchParams.get("status");
            const { results } = await env.DB.prepare(`SELECT * FROM ins_leads ${st ? "WHERE status=?" : ""} ORDER BY id DESC LIMIT 500`).bind(...(st ? [st] : [])).all();
            const counts = (await env.DB.prepare("SELECT status, COUNT(*) n FROM ins_leads GROUP BY status").all()).results;
            return json({ leads: results, counts });
          }
          if (p === "/api/admin/lead" && req.method === "POST") {
            const b = await req.json(); const ok = ["new", "contacted", "quoted", "applied", "issued", "not_interested", "bad_info"];
            if (!Number.isInteger(b.id) || (b.status && !ok.includes(b.status))) return json({ error: "bad request" }, 400);
            await env.DB.prepare("UPDATE ins_leads SET status=COALESCE(?,status), notes=COALESCE(?,notes) WHERE id=?").bind(b.status ?? null, b.notes != null ? String(b.notes).slice(0, 4000) : null, b.id).run();
            return json({ ok: true });
          }
          return json({ error: "not found" }, 404);
        }
        if (p.startsWith("/api/auth/")) {
          const b = req.method === "POST" ? await req.json().catch(() => ({})) : {};
          const email = String(b.email || "").trim().toLowerCase().slice(0, 200), pw = String(b.password || ""), name = String(b.name || "").trim().slice(0, 60);
          if (p === "/api/auth/signup") {
            if (!name) return json({ error: "Enter your name." }, 400);
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a valid email." }, 400);
            if (pw.length < 8) return json({ error: "Password must be at least 8 characters." }, 400);
            if (await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first()) return json({ error: "That email already has an account. Log in instead." }, 409);
            const code = String(b.team_code || "").trim();
            const cur = await getAuth(req, env);
            let teamId, role = "owner";
            if (code) {
              const want = env.ADMIN_KEY || "";
              const t = code === want ? { id: 1 } : await env.DB.prepare("SELECT id FROM teams WHERE code=? AND is_guest=0").bind(code).first();
              if (!t) return json({ error: "That team code was not found." }, 400);
              teamId = t.id; role = code === (env.ADMIN_KEY || "") ? "owner" : "rep";
            } else if (cur && cur.is_guest) {
              teamId = cur.team_id;
              await env.DB.prepare("UPDATE teams SET is_guest=0, name=? WHERE id=?").bind(String(b.team_name || name + "'s team").slice(0, 80), teamId).run();
            } else {
              const r = await env.DB.prepare("INSERT INTO teams (name,code) VALUES (?,?)").bind(String(b.team_name || name + "'s team").slice(0, 80), rand(6)).run();
              teamId = r.meta.last_row_id;
            }
            const salt = rand(16), ph = await hashPw(pw, salt);
            let uid;
            if (cur && cur.is_guest && !code) { await env.DB.prepare("UPDATE users SET name=?, email=?, pass_hash=?, salt=?, role='owner' WHERE id=?").bind(name, email, ph, salt, cur.user_id).run(); uid = cur.user_id; }
            else uid = (await env.DB.prepare("INSERT INTO users (team_id,name,email,pass_hash,salt,role) VALUES (?,?,?,?,?,?)").bind(teamId, name, email, ph, salt, role).run()).meta.last_row_id;
            return json({ token: await newSession(env.DB, uid) });
          }
          if (p === "/api/auth/login") {
            const u = await env.DB.prepare("SELECT id, pass_hash, salt FROM users WHERE email=?").bind(email).first();
            if (!u || !u.salt || (await hashPw(pw, u.salt)) !== u.pass_hash) return json({ error: "Email or password is incorrect." }, 401);
            return json({ token: await newSession(env.DB, u.id) });
          }
          if (p === "/api/auth/guest") {
            const t = await env.DB.prepare("INSERT INTO teams (name,code,is_guest) VALUES ('Guest',?,1)").bind(rand(6)).run();
            const u = await env.DB.prepare("INSERT INTO users (team_id,name,role) VALUES (?,?,'guest')").bind(t.meta.last_row_id, "Guest").run();
            return json({ token: await newSession(env.DB, u.meta.last_row_id) });
          }
          if (p === "/api/auth/me") {
            const a = await getAuth(req, env); if (!a) return json({ error: "Unauthorized" }, 401);
            return json({ name: a.name, email: a.email || "", role: a.role, team: a.team_name, team_code: a.role === "owner" && !a.is_guest ? a.team_code : "", guest: !!a.is_guest });
          }
          if (p === "/api/auth/logout") {
            const h = req.headers.get("authorization") || ""; if (h.startsWith("Bearer ")) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(h.slice(7).trim())).run();
            return json({ ok: true });
          }
          return json({ error: "not found" }, 404);
        }
        if (p.startsWith("/api/app/")) {
          const A = await getAuth(req, env); if (!A) return json({ error: "Unauthorized" }, 401);
          const rep = A.name, T = A.team_id;
          const DISP = ["NH", "NI", "CB", "LEAD", "APPT", "SOLD", "U", "DNS"];
          if (p.startsWith("/api/app/settings")) return await settingsRoutes(env, req, p, A);
          if (p === "/api/app/doors") {
            const b = (url.searchParams.get("bbox") || "").split(",").map(Number);
            if (b.length !== 4 || b.some(isNaN)) return json({ error: "bbox required" }, 400);
            const { results } = await env.DB.prepare("SELECT id,lat,lng,address,first_name,last_name,owner_raw,disposition,osm_id FROM doors WHERE team_id=? AND lng BETWEEN ? AND ? AND lat BETWEEN ? AND ? LIMIT 2000").bind(T, b[0], b[2], b[1], b[3]).all();
            return json({ doors: results });
          }
          if (p === "/api/app/door" && req.method === "GET") {
            const id = +url.searchParams.get("id");
            const door = await env.DB.prepare("SELECT * FROM doors WHERE id=? AND team_id=?").bind(id, T).first();
            if (!door) return json({ error: "not found" }, 404);
            const { results } = await env.DB.prepare("SELECT disposition,rep,note,created_at FROM knocks WHERE door_id=? ORDER BY id DESC LIMIT 50").bind(id).all();
            return json({ door, knocks: results });
          }
          if (p === "/api/app/door" && req.method === "POST") {
            const b = await req.json();
            const F = ["lat", "lng", "address", "city", "state", "zip", "owner_raw", "owner_source", "property", "osm_id", "interests", "source", "first_name", "last_name", "phone", "email", "disposition", "appt_at", "system_size", "utility", "avg_bill", "project_type", "setter", "closer", "notes"];
            if (b.disposition && !DISP.includes(b.disposition)) return json({ error: "bad disposition" }, 400);
            const v = {}; for (const f of F) if (b[f] !== undefined) v[f] = typeof b[f] === "string" ? b[f].slice(0, f === "notes" || f === "property" ? 4000 : 200) : b[f];
            let id = Number.isInteger(b.id) ? b.id : null;
            if (id && !(await env.DB.prepare("SELECT id FROM doors WHERE id=? AND team_id=?").bind(id, T).first())) return json({ error: "not found" }, 404);
            if (!id) {
              const hasGeo = typeof v.lat === "number" && typeof v.lng === "number";
              if (!hasGeo && !(v.first_name || v.last_name || v.phone || v.email || v.address)) return json({ error: "Add a name, phone, email or address" }, 400);
              const near = hasGeo ? await env.DB.prepare("SELECT id FROM doors WHERE team_id=? AND ABS(lat-?)<0.00008 AND ABS(lng-?)<0.00011 LIMIT 1").bind(T, v.lat, v.lng).first() : null;
              if (near) id = near.id; else {
                const cols = Object.keys(v).concat(["created_by", "team_id"]);
                const r = await env.DB.prepare(`INSERT INTO doors (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).bind(...cols.map(c => c === "created_by" ? rep : c === "team_id" ? T : v[c])).run();
                id = r.meta.last_row_id;
              }
            }
            if (b.id || Object.keys(v).length) {
              const cols = Object.keys(v).filter(c => c !== "lat" && c !== "lng");
              if (cols.length) await env.DB.prepare(`UPDATE doors SET ${cols.map(c => c + "=?").join(",")}, updated_at=datetime('now') WHERE id=? AND team_id=?`).bind(...cols.map(c => v[c]), id, T).run();
            }
            if (b.disposition && b.log !== false) await env.DB.prepare("INSERT INTO knocks (team_id,door_id,disposition,rep,note) VALUES (?,?,?,?,?)").bind(T, id, b.disposition, rep, String(b.knock_note || "").slice(0, 500)).run();
            if (b.disposition === "DNS") { const d = await env.DB.prepare("SELECT address,city FROM doors WHERE id=?").bind(id).first(); if (d) await env.DB.prepare("INSERT INTO suppression (address,city,source) VALUES (?,?,'rep-dns')").bind(d.address, d.city).run(); }
            return json({ ok: true, id });
          }
          if (p === "/api/app/customers") {
            const st = url.searchParams.get("status"), q = (url.searchParams.get("q") || "").trim();
            const w = ["team_id=?", "disposition IS NOT NULL"], a = [T];
            if (st) { w.push("disposition=?"); a.push(st); } else w.push("disposition IN ('LEAD','APPT','SOLD','CB')");
            if (q) { w.push("(first_name LIKE ? OR last_name LIKE ? OR owner_raw LIKE ? OR address LIKE ?)"); a.push(...Array(4).fill(`%${q}%`)); }
            const { results } = await env.DB.prepare(`SELECT id,first_name,last_name,owner_raw,address,city,state,zip,disposition,appt_at FROM doors WHERE ${w.join(" AND ")} ORDER BY updated_at DESC LIMIT 300`).bind(...a).all();
            return json({ customers: results });
          }
          if (p === "/api/app/appointments") {
            const { results } = await env.DB.prepare("SELECT id,first_name,last_name,owner_raw,address,city,appt_at,setter,closer,project_type FROM doors WHERE team_id=? AND appt_at IS NOT NULL AND appt_at<>'' AND appt_at>=datetime('now','-1 day') ORDER BY appt_at LIMIT 200").bind(T).all();
            return json({ appointments: results });
          }
          if (p === "/api/app/stats") {
            const today = (await env.DB.prepare("SELECT disposition, COUNT(*) n FROM knocks WHERE team_id=? AND rep=? AND date(created_at,'-8 hours')=date('now','-8 hours') GROUP BY disposition").bind(T, rep).all()).results;
            const board = (await env.DB.prepare("SELECT rep, COUNT(*) doors, SUM(disposition IN ('LEAD','APPT','SOLD')) leads, SUM(disposition='APPT') appts FROM knocks WHERE team_id=? AND created_at>=datetime('now','-7 days') AND rep<>'' GROUP BY rep ORDER BY appts DESC, leads DESC, doors DESC LIMIT 20").bind(T).all()).results;
            return json({ today, board });
          }
          if (p.startsWith("/api/app/crm/")) {
            const plus = await plusApi(env, req, p, A, PLUS_X); if (plus) return plus;
            const LEADQ = T === 1 && A.role === "owner"
              ? ["SELECT l.*, 0 exclusive FROM ins_leads l WHERE l.consent=1 AND NOT EXISTS (SELECT 1 FROM doors d WHERE d.team_id=? AND d.lead_id=l.id) ORDER BY l.id DESC LIMIT 200", [T]]
              : ["SELECT l.*, s.exclusive FROM lead_sales s JOIN ins_leads l ON l.id=s.lead_id WHERE s.team_id=? AND s.status<>'returned' AND NOT EXISTS (SELECT 1 FROM doors d WHERE d.team_id=? AND d.lead_id=l.id) ORDER BY s.id DESC LIMIT 200", [T, T]];
            if (p === "/api/app/crm/contacts") {
              const { results } = await env.DB.prepare("SELECT id,first_name,last_name,owner_raw,phone,email,address,city,state,zip,disposition,appt_at,interests,setter,source,project_type,lat,lng,created_at,updated_at FROM doors WHERE team_id=? AND (disposition IS NOT NULL OR coalesce(first_name,'')<>'' OR coalesce(phone,'')<>'' OR coalesce(email,'')<>'') AND coalesce(disposition,'') NOT IN ('NI','NH','U') ORDER BY updated_at DESC LIMIT 3000").bind(T).all();
              return json({ contacts: results });
            }
            if (p === "/api/app/crm/summary") {
              const counts = Object.fromEntries((await env.DB.prepare("SELECT disposition, COUNT(*) n FROM doors WHERE team_id=? AND disposition IS NOT NULL GROUP BY disposition").bind(T).all()).results.map(r => [r.disposition, r.n]));
              const cols = "id,first_name,last_name,owner_raw,address,city,phone,disposition,appt_at";
              const upcoming = (await env.DB.prepare(`SELECT ${cols} FROM doors WHERE team_id=? AND coalesce(appt_at,'')<>'' AND replace(appt_at,'T',' ')>=datetime('now','-8 hours') AND coalesce(disposition,'') NOT IN ('DNS','SOLD') ORDER BY appt_at LIMIT 50`).bind(T).all()).results;
              const overdue = (await env.DB.prepare(`SELECT ${cols} FROM doors WHERE team_id=? AND coalesce(appt_at,'')<>'' AND replace(appt_at,'T',' ')<datetime('now','-8 hours') AND disposition IN ('APPT','CB','LEAD') ORDER BY appt_at DESC LIMIT 50`).bind(T).all()).results;
              const recent = (await env.DB.prepare("SELECT k.door_id,k.disposition,k.rep,k.note,k.created_at,d.first_name,d.last_name,d.owner_raw,d.address FROM knocks k JOIN doors d ON d.id=k.door_id WHERE k.team_id=? ORDER BY k.id DESC LIMIT 25").bind(T).all()).results;
              const week = (await env.DB.prepare("SELECT COUNT(*) n FROM doors WHERE team_id=? AND created_at>=datetime('now','-7 days') AND (disposition IS NOT NULL OR coalesce(phone,'')<>'')").bind(T).first()).n;
              return json({ counts, upcoming, overdue, recent, week });
            }
            if (p === "/api/app/crm/inbox") {
              if (A.is_guest) return json({ leads: [] });
              const { results } = await env.DB.prepare(LEADQ[0]).bind(...LEADQ[1]).all();
              const out = []; for (const l of results) { if (l.email && await env.DB.prepare("SELECT id FROM suppression WHERE lower(email)=lower(?) LIMIT 1").bind(l.email).first()) continue;
                let d = {}; try { d = JSON.parse(l.data || "{}"); } catch (e) {}
                out.push({ id: l.id, first_name: l.first_name, last_name: l.last_name, phone: l.phone, email: l.email, street: d.street || "", city: l.city, state: l.state, zip: l.zip, policy_type: l.policy_type, face_amount: l.face_amount, best_time: l.best_time, age: l.age, tobacco: l.tobacco, exclusive: l.exclusive, created_at: l.created_at }); }
              return json({ leads: out });
            }
            if (p === "/api/app/crm/import" && req.method === "POST") {
              if (A.is_guest) return json({ error: "Create an account to work leads." }, 403);
              const b = await req.json().catch(() => ({})); const lid = +b.lead_id;
              const { results } = await env.DB.prepare(LEADQ[0].replace("ORDER BY", "AND l.id=? ORDER BY")).bind(...LEADQ[1], lid).all();
              const l = results[0]; if (!l) return json({ error: "Lead not found or already in your CRM" }, 404);
              let d = {}; try { d = JSON.parse(l.data || "{}"); } catch (e) {}
              const note = new Date().toLocaleDateString("en-US") + " Quote request: " + [l.policy_type, l.face_amount, l.tobacco === "Yes" ? "tobacco user" : "", l.best_time ? "best time " + l.best_time : ""].filter(Boolean).join(" · ");
              const nz = x => String(x || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 2).join(" ");
              const { results: same } = await env.DB.prepare("SELECT id,address,notes FROM doors WHERE team_id=? AND zip=? LIMIT 500").bind(T, l.zip || "").all();
              const hit = d.street ? same.find(x => nz(x.address) === nz(d.street)) : null;
              const f = { first_name: l.first_name, last_name: l.last_name, phone: l.phone, email: l.email, address: d.street || "", city: l.city, state: l.state, zip: l.zip, interests: JSON.stringify(["Life insurance"]), project_type: "Life insurance", source: "Quote form", lead_id: l.id, disposition: "LEAD" };
              let id;
              if (hit) { id = hit.id; f.notes = (hit.notes ? hit.notes + "\n" : "") + note; delete f.address; const c = Object.keys(f); await env.DB.prepare(`UPDATE doors SET ${c.map(k => k + "=?").join(",")}, updated_at=datetime('now') WHERE id=?`).bind(...c.map(k => f[k]), id).run(); }
              else { f.notes = note; const c = Object.keys(f).concat(["team_id", "created_by"]); id = (await env.DB.prepare(`INSERT INTO doors (${c.join(",")}) VALUES (${c.map(() => "?").join(",")})`).bind(...Object.values(f), T, rep).run()).meta.last_row_id; }
              await env.DB.prepare("INSERT INTO knocks (team_id,door_id,disposition,rep,note) VALUES (?,?,?,?,?)").bind(T, id, "LEAD", rep, "Added from quote request").run();
              return json({ ok: true, id });
            }
            if (p === "/api/app/crm/activity" && req.method === "POST") {
              const b = await req.json().catch(() => ({})); const K = ["CALL", "TEXT", "EMAIL", "NOTE", "MEET"];
              if (!K.includes(b.kind)) return json({ error: "bad kind" }, 400);
              const d = await env.DB.prepare("SELECT id,notes,disposition FROM doors WHERE id=? AND team_id=?").bind(+b.door_id, T).first(); if (!d) return json({ error: "not found" }, 404);
              const note = String(b.note || "").slice(0, 1000), fu = String(b.follow_up || "").slice(0, 20);
              await env.DB.prepare("INSERT INTO knocks (team_id,door_id,disposition,rep,note) VALUES (?,?,?,?,?)").bind(T, d.id, b.kind, rep, note + (fu ? (note ? " · " : "") + "Follow-up set" : "")).run();
              if (fu) await env.DB.prepare("UPDATE doors SET appt_at=?, disposition=CASE WHEN disposition IN ('APPT','SOLD','DNS') THEN disposition ELSE 'CB' END, updated_at=datetime('now') WHERE id=?").bind(fu, d.id).run();
              else await env.DB.prepare("UPDATE doors SET updated_at=datetime('now') WHERE id=?").bind(d.id).run();
              return json({ ok: true });
            }
            if (p === "/api/app/crm/delete" && req.method === "POST") {
              const b = await req.json().catch(() => ({})); const d = await env.DB.prepare("SELECT id FROM doors WHERE id=? AND team_id=?").bind(+b.id, T).first(); if (!d) return json({ error: "not found" }, 404);
              await env.DB.batch([env.DB.prepare("DELETE FROM knocks WHERE door_id=? AND team_id=?").bind(d.id, T), env.DB.prepare("DELETE FROM doors WHERE id=? AND team_id=?").bind(d.id, T)]);
              return json({ ok: true });
            }
            if (p.startsWith("/api/app/crm/keys") || p.startsWith("/api/app/crm/novion")) {
              const real = !A.is_guest && !A.via_key && A.user_id > 0;
              if (p === "/api/app/crm/novion" && req.method === "GET") {
                const L = real ? await env.DB.prepare("SELECT n.created_at, u.name FROM novion_link n LEFT JOIN users u ON u.id=n.user_id WHERE n.team_id=?").bind(T).first() : null;
                return json({ connected: !!L, connected_at: L ? L.created_at : null, by: L ? L.name : null, can: real });
              }
              if (!real) return json({ error: A.via_key ? "API keys can't manage connections." : "Create an account to connect apps." }, 403);
              const b = req.method === "POST" ? await req.json().catch(() => ({})) : {};
              const newKey = async label => { const key = "cfk_" + rand(30); const r = await env.DB.prepare("INSERT INTO api_keys (team_id,user_id,key_hash,label,prefix) VALUES (?,?,?,?,?)").bind(T, A.user_id, await sha256(key), String(label || "API key").slice(0, 40), key.slice(0, 10)).run(); return { key, id: r.meta.last_row_id }; };
              const revoke = id => env.DB.prepare("UPDATE api_keys SET revoked=1 WHERE id=? AND team_id=?").bind(id, T).run();
              if (p === "/api/app/crm/keys" && req.method === "GET") {
                const { results } = await env.DB.prepare("SELECT id,label,prefix,created_at,last_used FROM api_keys WHERE team_id=? AND revoked=0 ORDER BY id DESC").bind(T).all();
                return json({ keys: results, mcp_url: SITE + "/mcp" });
              }
              if (p === "/api/app/crm/keys" && req.method === "POST") {
                const n = (await env.DB.prepare("SELECT COUNT(*) n FROM api_keys WHERE team_id=? AND revoked=0").bind(T).first()).n;
                if (n >= 10) return json({ error: "You have 10 active keys. Revoke one first." }, 400);
                const k = await newKey(String(b.label || "").trim() || "API key");
                return json({ key: k.key, mcp_url: SITE + "/mcp" });
              }
              if (p === "/api/app/crm/keys/revoke" && req.method === "POST") {
                await revoke(+b.id); await env.DB.prepare("DELETE FROM novion_link WHERE team_id=? AND key_id=?").bind(T, +b.id).run();
                return json({ ok: true });
              }
              if (p === "/api/app/crm/novion/connect" && req.method === "POST") {
                const code = String(b.code || "");
                if (!/^[a-f0-9]{48}$/.test(code)) return json({ error: "That Novion link code isn't valid. Click Connect Novion again." }, 400);
                const old = await env.DB.prepare("SELECT key_id FROM novion_link WHERE team_id=?").bind(T).first();
                const k = await newKey("Novion");
                let r;
                try { r = await novionHook(env, code, { action: "pair", mcp_url: SITE + "/mcp", key: k.key, team: A.team_name }); }
                catch (e) { await revoke(k.id); return json({ error: "Couldn't reach Novion: " + e.message }, 502); }
                if (old && old.key_id) await revoke(old.key_id);
                await env.DB.prepare("INSERT OR REPLACE INTO novion_link (team_id,code,key_id,user_id,created_at) VALUES (?,?,?,?,datetime('now'))").bind(T, code, k.id, A.user_id).run();
                return json({ ok: true, tools: r.tools || 0, warning: r.error || null });
              }
              const L = await env.DB.prepare("SELECT * FROM novion_link WHERE team_id=?").bind(T).first();
              if (p === "/api/app/crm/novion/disconnect" && req.method === "POST") {
                if (L) { try { await novionHook(env, L.code, { action: "unpair" }); } catch (e) {} if (L.key_id) await revoke(L.key_id); await env.DB.prepare("DELETE FROM novion_link WHERE team_id=?").bind(T).run(); }
                return json({ ok: true });
              }
              if (p === "/api/app/crm/novion/ask" && req.method === "POST") {
                if (!L) return json({ error: "Connect Novion first (CRM → Connect)." }, 400);
                const prompt = String(b.prompt || "").trim().slice(0, 2000); if (!prompt) return json({ error: "Type a question first." }, 400);
                const d = await env.DB.prepare("SELECT * FROM doors WHERE id=? AND team_id=?").bind(+b.door_id, T).first(); if (!d) return json({ error: "not found" }, 404);
                const { results: ks } = await env.DB.prepare("SELECT disposition,rep,note,created_at FROM knocks WHERE door_id=? ORDER BY id DESC LIMIT 12").bind(d.id).all();
                let it = []; try { it = JSON.parse(d.interests || "[]"); } catch (e) {}
                const KL = { CALL: "Call", TEXT: "Text", EMAIL: "Email", NOTE: "Note", MEET: "Meeting" };
                const ctx = [
                  "First name: " + (d.first_name || (d.owner_raw || "").split(" ")[0] || "unknown"),
                  "Status: " + (STATUS_LABEL[d.disposition] || "none"),
                  "Area: " + [d.city, d.state].filter(Boolean).join(", "),
                  it.length ? "Interests (they said): " + it.join(", ") : "", d.project_type ? "Product: " + d.project_type : "", d.source ? "Lead source: " + d.source : "",
                  d.appt_at ? "Appointment / follow-up: " + d.appt_at : "", d.notes ? "Notes:\n" + String(d.notes).slice(-1500) : "",
                  ks.length ? "Recent activity (newest first):\n" + ks.map(k => "- " + k.created_at + " " + (KL[k.disposition] || STATUS_LABEL[k.disposition] || k.disposition) + (k.note ? ": " + k.note : "")).join("\n") : "No activity yet.",
                  d.disposition === "DNS" ? "IMPORTANT: this person asked not to be contacted. Do not draft outreach." : "",
                ].filter(Boolean).join("\n");
                try { const r = await novionHook(env, L.code, { action: "ask", prompt, context: ctx }); return json({ text: r.text || "" }); }
                catch (e) { return json({ error: "Novion: " + e.message }, 502); }
              }
            }
            return json({ error: "not found" }, 404);
          }
          if (p === "/api/app/area" && req.method === "POST") {
            const b = await req.json().catch(() => ({}));
            const lat = +b.lat, lng = +b.lng; if (!isFinite(lat) || !isFinite(lng)) return json({ error: "lat/lng required" }, 400);
            const ck = new Request(`https://cache.currentflo.com/area/${lat.toFixed(4)}/${lng.toFixed(4)}`), cache = caches.default;
            const hit = await cache.match(ck); if (hit) return new Response(hit.body, { headers: { "content-type": "application/json" } });
            const UA = { "user-agent": "CurrentFlo/1.0 (+https://currentflo.com)" }, out = { flood: null, area: null };
            const tryJ = async (u, ms = 6000) => { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
            const fq = `geometry=${lng},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json`;
            const [f1, blk] = await Promise.all([
              tryJ(`https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query?${fq}`).then(j => j && j.features && j.features.length ? j : tryJ(`https://maps.nccs.nasa.gov/mapping/rest/services/hifld_open/national_flood_hazard/MapServer/5/query?${fq}`)),
              /^\d{11}$/.test(String(b.tract || "")) ? Promise.resolve({ Block: { FIPS: String(b.tract) } }) : tryJ(`https://geo.fcc.gov/api/census/block/find?latitude=${lat}&longitude=${lng}&censusYear=2020&format=json`)]);
            const fa = f1 && f1.features && f1.features[0] && f1.features[0].attributes;
            if (fa) { const g = k => fa[k] ?? fa[k.toLowerCase()]; out.flood = { zone: g("FLD_ZONE") || "", subtype: g("ZONE_SUBTY") || "", sfha: String(g("SFHA_TF") || "").toUpperCase() === "T" }; }
            else if (f1 && f1.features) out.flood = { zone: "Not mapped", subtype: "", sfha: false };
            const fips = blk && blk.Block && blk.Block.FIPS ? String(blk.Block.FIPS) : "";
            if (fips.length >= 11) {
              const st = fips.slice(0, 2), co = fips.slice(2, 5), tr = fips.slice(5, 11), v = "B19013_001E,B25077_001E,B25003_001E,B25003_002E,B01002_001E,B25035_001E";
              let a = null, yr = 0;
              for (const y of [2023, 2022]) { a = await tryJ(`https://api.census.gov/data/${y}/acs/acs5?get=${v}&for=tract:${tr}&in=state:${st}%20county:${co}`); if (a && a[1]) { yr = y; break; } }
              if (a && a[1]) { const n = i => { const x = +a[1][i]; return isFinite(x) && x >= 0 ? x : null; };
                out.area = { tract: st + co + tr, year: yr, income: n(0), home_value: n(1), owner_pct: n(2) ? Math.round(1000 * n(3) / n(2)) / 10 : null, age: n(4), year_built: n(5) }; }
            }
            const body = JSON.stringify(out);
            if (out.flood || out.area) await cache.put(ck, new Response(body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=2592000" } }));
            return new Response(body, { headers: { "content-type": "application/json" } });
          }
          if (p === "/api/app/match" && req.method === "POST") {
            if (A.is_guest) return json({ lead: null });
            const b = await req.json().catch(() => ({}));
            const nz = x => String(x || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 2).join(" ");
            const key = nz(b.address), zip = String(b.zip || "").slice(0, 5);
            if (!/^\d+ \S+/.test(key) || !/^\d{5}$/.test(zip)) return json({ lead: null });
            const sql = T === 1 && A.role === "owner"
              ? "SELECT l.* FROM ins_leads l WHERE l.zip=? ORDER BY l.id DESC LIMIT 100"
              : "SELECT l.* FROM ins_leads l JOIN lead_sales s ON s.lead_id=l.id AND s.team_id=? AND s.status<>'returned' WHERE l.zip=? ORDER BY l.id DESC LIMIT 100";
            const { results } = await env.DB.prepare(sql).bind(...(T === 1 && A.role === "owner" ? [zip] : [T, zip])).all();
            for (const l of results) { let d = {}; try { d = JSON.parse(l.data || "{}"); } catch (e) {}
              if (nz(d.street) !== key) continue;
              if (l.email && await env.DB.prepare("SELECT id FROM suppression WHERE lower(email)=lower(?) LIMIT 1").bind(l.email).first()) continue;
              return json({ lead: { first_name: l.first_name, last_name: l.last_name, email: l.email, phone: l.phone, policy_type: l.policy_type, face_amount: l.face_amount, best_time: l.best_time, tobacco: l.tobacco, age: l.age, created_at: l.created_at } }); }
            return json({ lead: null });
          }
          if (p === "/api/app/owner") {
            const lat = +url.searchParams.get("lat"), lng = +url.searchParams.get("lng");
            if (A.is_guest) return json({ configured: false, guest: true });
            if (!env.REGRID_TOKEN) return json({ configured: false });
            const r = await fetch(`https://app.regrid.com/api/v2/parcels/point?lat=${lat}&lon=${lng}&radius=20&limit=1&token=${encodeURIComponent(env.REGRID_TOKEN)}`);
            if (!r.ok) return json({ configured: true, error: "Lookup failed (" + r.status + ")" });
            const d = await r.json(); const f = d?.parcels?.features?.[0]?.properties?.fields;
            if (!f) return json({ configured: true, found: false });
            const n = x => (x === null || x === undefined || x === "" ? undefined : x);
            const prop = { "Parcel ID": n(f.parcelnumb), "Land use": n(f.usedesc || f.zoning_description || f.lbcs_activity_desc), "Zoning": n(f.zoning), "Year built": n(f.yearbuilt), "Living area (sq ft)": n(f.area_building || f.ll_bldg_footprint_sqft), "Lot size (acres)": f.ll_gisacre ? Math.round(f.ll_gisacre * 100) / 100 : undefined,
              "Bedrooms": n(f.num_bedrooms), "Bathrooms": n(f.num_bath), "Stories": n(f.numstories), "Units": n(f.numunits), "Assessed value": f.parval ? "$" + Math.round(f.parval).toLocaleString("en-US") : undefined,
              "Land value": f.landval ? "$" + Math.round(f.landval).toLocaleString("en-US") : undefined, "Improvement value": f.improvval ? "$" + Math.round(f.improvval).toLocaleString("en-US") : undefined,
              "Last sale date": n(f.saledate), "Last sale price": f.saleprice ? "$" + Math.round(f.saleprice).toLocaleString("en-US") : undefined, "Tax year": n(f.taxyear), "County": n(f.county), "Owner-occupied": f.owner && f.mailadd && f.address ? (String(f.mailadd).toUpperCase() === String(f.address).toUpperCase() ? "Likely" : "Likely not") : undefined };
            for (const k of Object.keys(prop)) if (prop[k] === undefined) delete prop[k];
            return json({ configured: true, found: true, owner: f.owner || "", owner2: f.owner2 || "", address: f.address || "", city: f.scity || "", state: f.state2 || "", zip: f.szip5 || f.szip || "", year_built: f.yearbuilt || "", property: prop, source: "County assessor via Regrid" });
          }
          return json({ error: "not found" }, 404);
        }
        if (p.startsWith("/api/buyer/")) {
          const A = await getAuth(req, env); if (!A) return json({ error: "Unauthorized" }, 401);
          if (A.is_guest) return json({ error: "Create an account to buy leads." }, 403);
          const T = A.team_id, isAdmin = T === 1 && A.role === "owner";
          const b = req.method === "POST" ? await req.json().catch(() => ({})) : {};
          const s = (k, n = 200) => String(b[k] ?? "").trim().slice(0, n);
          if (p === "/api/buyer/me") {
            const profile = await env.DB.prepare("SELECT * FROM buyers WHERE team_id=?").bind(T).first();
            const { results: orders } = await env.DB.prepare("SELECT * FROM buyer_orders WHERE team_id=? ORDER BY id DESC").bind(T).all();
            const bill = await env.DB.prepare(`SELECT COUNT(*) leads, COALESCE(SUM(CASE WHEN status<>'returned' THEN price_cents END),0) owed,
              COALESCE(SUM(CASE WHEN status<>'returned' AND created_at>=date('now','start of month') THEN price_cents END),0) month,
              SUM(date(created_at,'-8 hours')=date('now','-8 hours')) today FROM lead_sales WHERE team_id=?`).bind(T).first();
            return json({ name: A.name, team: A.team_name, profile, orders, bill, admin: isAdmin, prices: PRICES, reasons: RETURN_REASONS, return_hours: RETURN_HOURS });
          }
          if (p === "/api/buyer/profile" && req.method === "POST") {
            const f = { business_name: s("business_name", 120), contact_name: s("contact_name", 80), phone: s("phone", 30), email: s("email", 120), license_no: s("license_no", 40), license_states: csv(s("license_states", 200)).filter(x => /^[A-Z]{2}$/.test(x)).join(","), website: s("website", 200) };
            const miss = ["business_name", "contact_name", "phone", "email", "license_no", "license_states"].filter(k => !f[k]);
            if (miss.length) return json({ error: "Please fill in: " + miss.join(", ").replace(/_/g, " ") }, 400);
            await env.DB.prepare(`INSERT INTO buyers (team_id,business_name,contact_name,phone,email,license_no,license_states,website,status) VALUES (?,?,?,?,?,?,?,?,?)
              ON CONFLICT(team_id) DO UPDATE SET business_name=excluded.business_name, contact_name=excluded.contact_name, phone=excluded.phone, email=excluded.email, license_no=excluded.license_no, license_states=excluded.license_states, website=excluded.website`)
              .bind(T, ...Object.values(f), isAdmin ? "approved" : "pending").run();
            return json({ ok: true });
          }
          if (p === "/api/buyer/order" && req.method === "POST") {
            const prof = await env.DB.prepare("SELECT license_states FROM buyers WHERE team_id=?").bind(T).first();
            if (!prof) return json({ error: "Finish your business profile first." }, 400);
            if (Number.isInteger(b.id) && b.active !== undefined && b.daily_cap === undefined) {
              await env.DB.prepare("UPDATE buyer_orders SET active=? WHERE id=? AND team_id=?").bind(b.active ? 1 : 0, b.id, T).run(); return json({ ok: true });
            }
            const allowed = csv(prof.license_states);
            let states = csv(s("states", 300)).filter(x => /^[A-Z]{2}$/.test(x));
            if (!states.length) states = allowed;
            const bad = states.filter(x => !allowed.includes(x));
            if (bad.length) return json({ error: "You can only buy leads in states you're licensed in. Not licensed in: " + bad.join(", ") }, 400);
            const zips = csv(s("zips", 2000)).filter(x => /^\d{5}$/.test(x));
            const cap = Math.max(1, Math.min(100, parseInt(b.daily_cap) || 5)), ex = b.exclusive ? 1 : 0;
            const price = PRICES.insurance[ex ? "exclusive" : "shared"];
            if (Number.isInteger(b.id)) await env.DB.prepare("UPDATE buyer_orders SET states=?, zips=?, daily_cap=?, exclusive=?, price_cents=? WHERE id=? AND team_id=?").bind(states.join(","), zips.join(","), cap, ex, price, b.id, T).run();
            else await env.DB.prepare("INSERT INTO buyer_orders (team_id,industry,states,zips,daily_cap,exclusive,price_cents) VALUES (?,?,?,?,?,?,?)").bind(T, "insurance", states.join(","), zips.join(","), cap, ex, price).run();
            return json({ ok: true });
          }
          if (p === "/api/buyer/leads") {
            const { results } = await env.DB.prepare(`SELECT s.id sale_id, s.created_at sold_at, s.price_cents, s.exclusive, s.status, s.return_reason, s.buyer_status, s.buyer_notes,
              l.id lead_id, l.created_at, l.first_name, l.last_name, l.phone, l.email, l.city, l.state, l.zip, l.policy_type, l.face_amount, l.age, l.tobacco, l.best_time, l.consent_text, l.ip, l.source, l.data
              FROM lead_sales s JOIN ins_leads l ON l.id=s.lead_id WHERE s.team_id=? ORDER BY s.id DESC LIMIT 500`).bind(T).all();
            for (const r of results) { let d = {}; try { d = JSON.parse(r.data || "{}"); } catch (e) {} r.gender = d.gender || ""; r.health = d.health || ""; r.height = d.height || ""; r.weight = d.weight || ""; r.street = d.street || ""; delete r.data; }
            return json({ leads: results });
          }
          if (p === "/api/buyer/lead" && req.method === "POST") {
            const ok = ["new", "contacted", "quoted", "applied", "sold", "dead"];
            if (!Number.isInteger(b.sale_id) || (b.buyer_status && !ok.includes(b.buyer_status))) return json({ error: "bad request" }, 400);
            await env.DB.prepare("UPDATE lead_sales SET buyer_status=COALESCE(?,buyer_status), buyer_notes=COALESCE(?,buyer_notes) WHERE id=? AND team_id=?").bind(b.buyer_status ?? null, b.buyer_notes != null ? String(b.buyer_notes).slice(0, 4000) : null, b.sale_id, T).run();
            return json({ ok: true });
          }
          if (p === "/api/buyer/return" && req.method === "POST") {
            if (!RETURN_REASONS.includes(b.reason)) return json({ error: "Pick a return reason." }, 400);
            const sale = await env.DB.prepare(`SELECT id, status, created_at>=datetime('now','-${RETURN_HOURS} hours') fresh FROM lead_sales WHERE id=? AND team_id=?`).bind(b.sale_id, T).first();
            if (!sale) return json({ error: "not found" }, 404);
            if (sale.status !== "delivered") return json({ error: "A return was already requested for this lead." }, 400);
            if (!sale.fresh) return json({ error: `Returns must be requested within ${RETURN_HOURS} hours.` }, 400);
            await env.DB.prepare("UPDATE lead_sales SET status='return_requested', return_reason=? WHERE id=?").bind(b.reason + (s("note", 300) ? " — " + s("note", 300) : ""), sale.id).run();
            return json({ ok: true });
          }
          if (p.startsWith("/api/buyer/admin")) {
            if (!isAdmin) return json({ error: "Owners only" }, 403);
            if (p === "/api/buyer/admin") {
              const { results: buyers } = await env.DB.prepare(`SELECT b.*, (SELECT COUNT(*) FROM lead_sales s WHERE s.team_id=b.team_id) leads,
                (SELECT COALESCE(SUM(price_cents),0) FROM lead_sales s WHERE s.team_id=b.team_id AND s.status<>'returned') owed,
                (SELECT COUNT(*) FROM buyer_orders o WHERE o.team_id=b.team_id AND o.active=1) active_orders FROM buyers b ORDER BY b.status='pending' DESC, b.created_at DESC`).all();
              const { results: returns } = await env.DB.prepare("SELECT s.id, s.return_reason, s.created_at, s.price_cents, b.business_name, l.first_name, l.last_name, l.phone, l.email FROM lead_sales s JOIN buyers b ON b.team_id=s.team_id JOIN ins_leads l ON l.id=s.lead_id WHERE s.status='return_requested' ORDER BY s.id").all();
              const tot = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM ins_leads) leads, (SELECT COUNT(*) FROM ins_leads l WHERE consent_v>=2 AND (age IS NULL OR age>=18) AND NOT EXISTS (SELECT 1 FROM lead_sales s WHERE s.lead_id=l.id)) unsold,
                (SELECT COUNT(*) FROM lead_sales WHERE status<>'returned') sold, (SELECT COALESCE(SUM(price_cents),0) FROM lead_sales WHERE status<>'returned') revenue,
                (SELECT COALESCE(SUM(price_cents),0) FROM lead_sales WHERE status<>'returned' AND created_at>=date('now','start of month')) month`).first();
              const { results: src } = await env.DB.prepare("SELECT source FROM ins_leads WHERE created_at>=datetime('now','-90 days')").all();
              const bySrc = {}; for (const r of src) { let k = "Direct / form"; try { const u = new URL(r.source); k = u.searchParams.get("ref") || u.pathname; } catch (e) { k = r.source || k; } bySrc[k] = (bySrc[k] || 0) + 1; }
              const sources = Object.entries(bySrc).sort((a, b) => b[1] - a[1]).slice(0, 15);
              return json({ buyers, returns, totals: tot, sources });
            }
            if (p === "/api/buyer/admin/buyer" && req.method === "POST") {
              if (!["approved", "paused", "pending", "rejected"].includes(b.status)) return json({ error: "bad status" }, 400);
              await env.DB.prepare("UPDATE buyers SET status=? WHERE team_id=?").bind(b.status, b.team_id).run(); return json({ ok: true });
            }
            if (p === "/api/buyer/admin/return" && req.method === "POST") {
              await env.DB.prepare("UPDATE lead_sales SET status=? WHERE id=? AND status='return_requested'").bind(b.approve ? "returned" : "return_denied", b.id).run(); return json({ ok: true });
            }
            if (p === "/api/buyer/admin/route" && req.method === "POST") {
              const { results } = await env.DB.prepare("SELECT id FROM ins_leads l WHERE consent_v>=2 AND (age IS NULL OR age>=18) AND created_at>=datetime('now','-30 days') AND NOT EXISTS (SELECT 1 FROM lead_sales s WHERE s.lead_id=l.id) ORDER BY id LIMIT 200").all();
              let sent = 0; for (const r of results) if ((await routeLead(env.DB, r.id)).length) sent++;
              return json({ ok: true, checked: results.length, sent });
            }
          }
          return json({ error: "not found" }, 404);
        }
        if (p === "/api/stats") {
          const s = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM homes WHERE suppressed=0) homes, (SELECT COUNT(*) FROM outcomes) outcomes, (SELECT COUNT(*) FROM outcomes WHERE outcome='appointment') appointments, (SELECT COUNT(*) FROM outcomes WHERE outcome='sold') sold, (SELECT COUNT(*) FROM suppression) suppressed").first();
          return json(s);
        }
        return json({ error: "not found" }, 404);
      }
      return new Response("Not found", { status: 404 });
    } catch (e) { return json({ error: String(e.message || e) }, 500); }
  },
};

// ---------- pages ----------
const HEAD = (title) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(MARK)}"><link rel="icon" type="image/png" sizes="512x512" href="https://novion.currentflo.com/assets/cf-icon.png"><link rel="apple-touch-icon" href="https://novion.currentflo.com/assets/cf-icon.png"><meta name="apple-mobile-web-app-title" content="CurrentFlo"><meta name="theme-color" content="#0A1B3D"><meta property="og:site_name" content="CurrentFlo"><meta property="og:image" content="https://novion.currentflo.com/assets/cf-og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="CurrentFlo — One Platform. Every Business. Endless Flow."><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="https://novion.currentflo.com/assets/cf-og.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet">
<style>:root{--blue:#0138A1;--turq:#00FFEC;--green:#10b981;--ink:#0b1220;--muted:#5b6475;--line:#e5e8ee;--bg:#f5f7fb;--night:#0A1B3D}*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,sans-serif;color:var(--ink);background:#fff}
a{color:var(--blue)}.grad{color:var(--blue);box-shadow:inset 0 -.22em 0 var(--turq)}h1,h2,.display{font-family:'Space Grotesk',Inter,sans-serif;letter-spacing:-.02em}
.logo{display:flex;align-items:center;gap:10px;font-weight:800;font-size:20px;text-decoration:none;color:var(--ink)}.logo{font-family:'Space Grotesk',Inter,sans-serif}.logo svg{width:30px;height:30px;flex:none}
.btn{display:inline-block;padding:12px 20px;border-radius:10px;font-weight:600;text-decoration:none;border:0;cursor:pointer;font-size:15px}.btn.primary{background:var(--blue);color:#fff}.btn.primary:hover{background:#012a7a}.btn.ghost{background:#fff;border:1px solid var(--line);color:var(--ink)}
</style>`;
const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="cfg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0138A1"/><stop offset="1" stop-color="#00FFEC"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#cfg)"/><path d="M47 19H29a13 13 0 0 0 0 26" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M29 32h13" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>`;
const LOGO = `<a class="logo" href="/">${MARK}CurrentFlo</a>`;
const FOOT = `<footer style="border-top:1px solid var(--line);padding:24px;color:var(--muted);font-size:13px;display:flex;gap:18px;flex-wrap:wrap;justify-content:center"><span>© 2026 CurrentFlo · Operated by NK2 LLC &middot; <a href=mailto:help@novionai.currentflo.com>help@novionai.currentflo.com</a></span><a href="/privacy">Privacy</a><a href="/optout">Do not sell / opt out</a></footer>`;

const LANDING = `${HEAD("CurrentFlo — The homeowner data platform")}
<meta name="description" content="CurrentFlo is a homeowner data company. Property, ownership, household and digital signals for American homes, searchable, mappable and ready for any team that sells to homeowners.">
<style>
body{background:#040B1F;color:#EAF2FF;--muted:#8FA3C7;--line:rgba(255,255,255,.09);overflow-x:hidden}
body:before{content:'';position:fixed;inset:0;z-index:-2;background:radial-gradient(60% 50% at 85% 0,rgba(0,255,236,.16),transparent 70%),radial-gradient(50% 50% at 0 40%,rgba(1,56,161,.45),transparent 70%),#040B1F}
body:after{content:'';position:fixed;inset:0;z-index:-1;background-image:linear-gradient(rgba(0,255,236,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(0,255,236,.05) 1px,transparent 1px);background-size:48px 48px;mask-image:radial-gradient(70% 60% at 50% 20%,#000,transparent)}
a{color:#00FFEC}.logo{color:#fff}
header{display:flex;justify-content:space-between;align-items:center;padding:18px 24px;max-width:1180px;margin:auto;gap:12px}
nav.top{display:flex;gap:18px;align-items:center}nav.top a{color:#C9D6EE;text-decoration:none;font-size:14px;font-weight:600}nav.top a:hover{color:#00FFEC}
.cta{display:inline-flex;align-items:center;gap:8px;padding:13px 20px;border-radius:12px;font-weight:700;text-decoration:none;font-size:15px;color:#fff;border:0;cursor:pointer;font-family:inherit;background:linear-gradient(135deg,#0138A1,#00C8E0 60%,#00FFEC);box-shadow:0 0 0 1px rgba(0,255,236,.35),0 10px 30px rgba(0,200,230,.35)}
.cta.ghost{background:rgba(255,255,255,.04);box-shadow:0 0 0 1px rgba(255,255,255,.14);color:#EAF2FF}
.hero{max-width:1180px;margin:auto;padding:46px 24px 30px;display:grid;gap:44px;grid-template-columns:1fr 1.05fr;align-items:center}
.tag{display:inline-flex;gap:8px;align-items:center;font:600 12px Inter;letter-spacing:.14em;text-transform:uppercase;color:#00FFEC;border:1px solid rgba(0,255,236,.3);background:rgba(0,255,236,.06);padding:7px 12px;border-radius:999px}.tag i{width:7px;height:7px;border-radius:50%;background:#00FFEC;box-shadow:0 0 10px #00FFEC;animation:blink 1.6s infinite}
@keyframes blink{50%{opacity:.25}}
h1{font-size:clamp(40px,6vw,70px);line-height:.98;margin:20px 0 18px;letter-spacing:-.035em}
h1 .gl{background:linear-gradient(90deg,#fff,#00FFEC 55%,#2E6BFF);-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{font-size:18px;color:#A9BADB;line-height:1.6;margin:0 0 28px;max-width:560px}
.stats{display:flex;gap:28px;margin-top:34px;flex-wrap:wrap}.stats b{display:block;font:700 28px 'Space Grotesk';color:#fff}.stats span{font-size:12px;color:#8FA3C7;letter-spacing:.06em;text-transform:uppercase}
.radar{position:relative;border-radius:24px;overflow:hidden;aspect-ratio:1/1;border:1px solid rgba(0,255,236,.25);box-shadow:0 0 0 6px rgba(0,255,236,.04),0 30px 80px rgba(0,0,0,.6),0 0 60px rgba(0,200,230,.18);background:#0b1630 center/cover}
.radar:before{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,11,31,.15),rgba(4,11,31,.55)),repeating-linear-gradient(0deg,rgba(0,255,236,.05) 0 1px,transparent 1px 4px)}
.scan{position:absolute;left:0;right:0;height:38%;top:-40%;background:linear-gradient(180deg,transparent,rgba(0,255,236,.18) 85%,rgba(0,255,236,.6));animation:scan 4.5s linear infinite}
@keyframes scan{to{top:105%}}
.dot{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;border:1.6px solid #00FFEC;background:rgba(4,11,31,.75);box-shadow:0 0 8px rgba(0,255,236,.8)}
.dot.hot{border-color:#fff;background:#10B981;box-shadow:0 0 0 0 rgba(16,185,129,.8);animation:ping 2s infinite}.dot.appt{background:#2E6BFF;border-color:#fff}
@keyframes ping{70%{box-shadow:0 0 0 14px rgba(16,185,129,0)}}
.hud{position:absolute;font:600 10px 'Space Grotesk',monospace;color:#00FFEC;letter-spacing:.12em;text-transform:uppercase;text-shadow:0 0 6px rgba(0,255,236,.6)}
.corner{position:absolute;width:22px;height:22px;border:2px solid #00FFEC;opacity:.8}
.card{position:absolute;left:7%;bottom:6%;right:7%;background:rgba(6,18,43,.86);backdrop-filter:blur(12px);border:1px solid rgba(0,255,236,.25);border-radius:16px;padding:14px;box-shadow:0 10px 30px rgba(0,0,0,.5);animation:rise 1s .6s both}
@keyframes rise{from{opacity:0;transform:translateY(14px)}}
.card .top{display:flex;gap:12px;align-items:center}.card .av{width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#0138A1,#00FFEC);display:grid;place-items:center;font:700 15px 'Space Grotesk';flex:none}
.card b{display:block;font-size:15px}.card small{color:#8FA3C7;font-size:12px}
.card .layers{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.card .layers span{font:600 11px Inter;color:#00FFEC;background:rgba(0,255,236,.08);border:1px solid rgba(0,255,236,.25);padding:4px 8px;border-radius:999px}
.sec{max-width:1180px;margin:auto;padding:70px 24px 10px}.sec h2{font-size:clamp(28px,4vw,42px);margin:0 0 12px;letter-spacing:-.03em}.sec .sub{color:#A9BADB;max-width:680px;line-height:1.6;margin:0 0 34px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}
.layer{padding:22px;border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015));border:1px solid var(--line);position:relative;overflow:hidden}
.layer .n{font:700 12px 'Space Grotesk';letter-spacing:.16em;color:#00FFEC}.layer h3{font-size:20px;margin:8px 0 8px}.layer p{color:#A9BADB;line-height:1.55;margin:0 0 12px;font-size:14px}
.layer ul{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:6px}.layer li{font-size:12px;color:#C9D6EE;background:rgba(255,255,255,.05);border:1px solid var(--line);padding:4px 9px;border-radius:999px}
.inds{display:flex;flex-wrap:wrap;gap:10px}.inds span{padding:12px 16px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid var(--line);font-weight:600;font-size:15px}
.prod{display:block;text-decoration:none;color:inherit;padding:22px;border-radius:20px;background:rgba(255,255,255,.03);border:1px solid var(--line);transition:.2s;position:relative}.prod:hover{border-color:rgba(0,255,236,.45);transform:translateY(-3px);box-shadow:0 14px 40px rgba(0,200,230,.15)}
.prod .ic{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:rgba(0,255,236,.1);border:1px solid rgba(0,255,236,.3);color:#00FFEC;margin-bottom:14px}.prod h3{margin:0 0 6px;font-size:18px}.prod p{margin:0;color:#A9BADB;font-size:14px;line-height:1.55}.prod .go{display:inline-block;margin-top:14px;color:#00FFEC;font-weight:700;font-size:13px}
.badge{position:absolute;top:18px;right:18px;font:700 11px Inter;letter-spacing:.06em;text-transform:uppercase;color:#04201A;background:#00FFEC;padding:4px 8px;border-radius:999px}.badge.live{background:#10B981}
.trust{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}.trust div{padding:20px;border-radius:18px;border:1px solid var(--line);background:rgba(255,255,255,.02)}.trust b{display:block;font-size:16px;margin-bottom:6px;color:#fff}.trust p{margin:0;color:#A9BADB;font-size:14px;line-height:1.55}
.access{max-width:1180px;margin:70px auto 60px;padding:0 24px}
.access .wrap{display:grid;grid-template-columns:1fr 1.1fr;gap:28px;padding:34px;border-radius:28px;background:radial-gradient(80% 120% at 0 0,rgba(0,255,236,.14),transparent 60%),linear-gradient(135deg,#0A1B3D,#06122B);border:1px solid rgba(0,255,236,.2)}
.access h2{margin:0 0 10px;font-size:clamp(26px,4vw,40px)}.access p{color:#A9BADB;line-height:1.6;margin:0 0 14px}
.access label{display:block;font-size:12px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:#8FA3C7;margin:12px 0 6px}
.access input,.access select,.access textarea{width:100%;padding:12px 13px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(4,11,31,.6);color:#EAF2FF;font:inherit;font-size:16px}
.access input:focus,.access select:focus,.access textarea:focus{outline:2px solid #00FFEC;outline-offset:-1px}
.access .row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.access .chk{display:flex;gap:10px;align-items:flex-start;text-transform:none;letter-spacing:0;font-weight:400;font-size:12px;line-height:1.5;color:#8FA3C7;margin-top:14px}.access .chk input{width:18px;height:18px;flex:none;margin-top:1px}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.ferr{color:#FCA5A5;font-size:14px;min-height:18px;margin-top:10px}
footer{border-top:1px solid var(--line)!important}footer a{color:#8FA3C7!important}
@media(max-width:860px){.hero{grid-template-columns:1fr;padding-top:20px}nav.top a.hide{display:none}.access .wrap{grid-template-columns:1fr;padding:24px}.access .row{grid-template-columns:1fr}}
</style></head><body>
<header>${LOGO}<nav class="top"><a class="hide" href="#data">Data</a><a class="hide" href="/map">Map</a><a class="hide" href="/search">Search</a><a class="hide" href="/buyers">Marketplace</a><a class="hide" href="/crm">CRM</a><a class="hide" href="#novion">Novion</a><a class="cta" href="#access" style="padding:10px 16px">Request access</a></nav></header>
<section class="hero"><div>
<span class="tag"><i></i>Homeowner data platform</span>
<h1>Every home.<br>Every owner.<br><span class="gl">Every signal.</span></h1>
<p class="lead">CurrentFlo is building the data layer for American homes: property records, ownership, household signals and digital data, connected to every address and ready for any team that sells to homeowners.</p>
<div style="display:flex;gap:12px;flex-wrap:wrap"><a class="cta" href="#access">Request data access →</a><a class="cta ghost" href="/map">Explore the live map</a></div>
<div class="stats"><div><b>6</b><span>Data layers</span></div><div><b id="c2">0</b><span>Attributes per home</span></div><div><b>1</b><span>Profile per address</span></div></div>
</div>
<div class="radar" id="radar"><div class="scan"></div>
<span class="corner" style="left:14px;top:14px;border-right:0;border-bottom:0"></span><span class="corner" style="right:14px;top:14px;border-left:0;border-bottom:0"></span><span class="corner" style="left:14px;bottom:14px;border-right:0;border-top:0"></span><span class="corner" style="right:14px;bottom:14px;border-left:0;border-top:0"></span>
<span class="hud" style="left:44px;top:20px">Overhead · Sample area</span><span class="hud" id="coord" style="right:44px;top:20px">45.1476°N 122.5773°W</span><span class="hud" style="right:44px;bottom:150px" id="hcount">Scanning…</span>
<div class="card"><div class="top"><div class="av">JS</div><div><b>J. Sample <span style="color:#8FA3C7;font-weight:500">(demo record)</span></b><small>Built 1998 · 2,140 sq ft · Owner since 2011 · Owner-occupied</small></div></div>
<div class="layers"><span>Property</span><span>Ownership</span><span>Household</span><span>Digital</span><span>Scores</span><span>Contactability</span></div></div>
</div></section>

<section class="sec" id="data"><h2>Six layers of data on every home</h2><p class="sub">Each address becomes one living profile. Layers stack on top of each other, so a single lookup tells you who owns the home, what it’s like, what’s changing in the household and how to reach them the right way.</p>
<div class="grid">
<div class="layer"><div class="n">01 · PROPERTY</div><h3>The home itself</h3><p>The physical facts about every residential parcel.</p><ul><li>Year built</li><li>Square footage</li><li>Value band</li><li>Lot and parcel</li><li>Roof age signals</li></ul></div>
<div class="layer"><div class="n">02 · OWNERSHIP</div><h3>Who owns it</h3><p>Owner records tied to the parcel, from county and public sources.</p><ul><li>Owner name</li><li>Owner-occupied vs rental</li><li>Years owned</li><li>Purchase history</li></ul></div>
<div class="layer"><div class="n">03 · HOUSEHOLD</div><h3>Life inside</h3><p>Modeled household makeup and the life events that trigger buying.</p><ul><li>Household type</li><li>New mover</li><li>New baby</li><li>Retirement window</li></ul></div>
<div class="layer"><div class="n">04 · DIGITAL</div><h3>The online footprint</h3><p>How the household shows up online and where to reach them.</p><ul><li>Platform activity</li><li>Online intent</li><li>Ad audience segments</li><li>Connected devices</li></ul></div>
<div class="layer"><div class="n">05 · SCORES</div><h3>Propensity scores</h3><p>Fit scores that rank every home for what you sell, with the reasons shown.</p><ul><li>Energy upgrade</li><li>Protection need</li><li>Exterior repair</li><li>Move likelihood</li></ul></div>
<div class="layer"><div class="n">06 · CONTACTABILITY</div><h3>Reach, done right</h3><p>Channel quality and consent status so outreach stays compliant.</p><ul><li>Email deliverability</li><li>Line type</li><li>Best time</li><li>Opt-out status</li></ul></div>
</div></section>

<section class="sec"><h2>Built for anyone who sells to homeowners</h2><p class="sub">One data platform, every industry. Pick your market, filter by the signals that matter to you, and work the homes most likely to say yes.</p>
<div class="inds"><span>Insurance</span><span>Solar &amp; energy</span><span>Roofing &amp; exteriors</span><span>Real estate</span><span>Mortgage &amp; lending</span><span>Home services</span><span>Pest &amp; lawn</span><span>Security &amp; smart home</span><span>Marketing agencies</span><span>Retail &amp; e-commerce</span></div></section>

<section class="sec"><h2>The CurrentFlo platform</h2><p class="sub">Ways to use the data, from raw records to a full sales system.</p>
<div class="grid">
<a class="prod" href="#access"><span class="badge">Early access</span><div class="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 9l-4 3 4 3M16 9l4 3-4 3M13 6l-2 12"/></svg></div><h3>Data API &amp; bulk files</h3><p>Pull homeowner profiles by address, ZIP or county straight into your own systems, or get them as files.</p><span class="go">Request access →</span></a>
<a class="prod" href="/map"><span class="badge live">Live demo</span><div class="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg></div><h3>CurrentFlo Map</h3><p>A pin on every home with scores, owner data and a Digital Data profile, plus one-tap field routes.</p><span class="go">Open the map →</span></a>
<a class="prod" href="/search"><span class="badge live">Live</span><div class="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></div><h3>People Search</h3><p>Find owners, businesses and decision-makers by name, title, company and city.</p><span class="go">Search →</span></a>
<a class="prod" href="/buyers"><span class="badge live">Live</span><div class="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7h18l-2 12H5zM8 7V5a4 4 0 0 1 8 0v2"/></svg></div><h3>Lead Marketplace</h3><p>Opted-in, in-market homeowners delivered in real time, filtered to your territory.</p><span class="go">Open marketplace →</span></a>
<a class="prod" href="/crm"><span class="badge live">Live</span><div class="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z"/></svg></div><h3>CurrentFlo CRM</h3><p>Scored leads, pipeline, dialer scripts, email, social and ads, with an AI assistant that runs it all.</p><span class="go">Open CRM →</span></a>
<a class="prod" href="https://novion.currentflo.com"><span class="badge live">Live</span><div class="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/></svg></div><h3>Novion</h3><p>An AI workspace that chats, builds tools and connects to your apps, including your CurrentFlo CRM.</p><span class="go">Explore Novion →</span></a>
<a class="prod" href="/app"><div class="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s7-7.5 7-13a7 7 0 0 0-14 0c0 5.5 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/></svg></div><h3>Field App</h3><p>Satellite view for door-to-door teams: owner records on every door, dispositions and appointments.</p><span class="go">Open the app →</span></a>
</div></section>

<section class="sec" id="novion"><h2>Novion: the AI workspace for your team</h2><p class="sub">Novion is CurrentFlo's AI workspace. Chat with it, give it tools, and connect it to the apps you already use, including your CurrentFlo CRM.</p>
<div class="trust">
<div><b>Ask it, build with it, get it done</b><p>Novion plans a short task list, writes and runs code, searches the web and uses the tools you give it, then shows its work.</p></div>
<div><b>Connected to your CRM</b><p>Link Novion from CRM, Connect. Then ask it to summarize your pipeline, find a contact, log a call, schedule a follow-up, pull a lead from your inbox or draft a message for one person.</p></div>
<div><b>You stay in control</b><p>Each connection uses a key you can revoke any time. Novion is told to respect Do not contact, and purchases it makes need your approval.</p></div>
</div>
<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:22px"><a class="cta" href="https://novion.currentflo.com">Explore Novion →</a><a class="cta ghost" href="https://app.novionai.currentflo.com">Open the Novion app</a><a class="cta ghost" href="/crm">Connect it to your CRM</a></div></section>

<section class="sec"><h2>Responsible data, by design</h2><p class="sub">A data company is only as good as its trust. These rules are built into the platform, not added later.</p>
<div class="trust">
<div><b>Clear sourcing</b><p>Property and ownership data comes from public records and licensed data partners. We say where data comes from.</p></div>
<div><b>Opt-outs honored everywhere</b><p>Anyone can <a href="/optout">opt out</a>, and opted-out households are suppressed across every CurrentFlo product.</p></div>
<div><b>Not a consumer report</b><p>CurrentFlo data may not be used to decide credit, insurance underwriting, employment or housing eligibility.</p></div>
<div><b>Consent-first outreach</b><p>Leads carry their consent record, and contactability data flags who can be called, texted or emailed.</p></div>
</div></section>

<section class="access" id="access"><div class="wrap">
<div><span class="tag"><i></i>Early access</span><h2 style="margin-top:16px">Put homeowner data to work.</h2><p>Tell us what you sell and where. We’ll show you the data available in your markets and the best way to use it: API, files, the map, leads or the full CRM.</p>
<p style="font-size:14px">Already a lead buyer? <a href="/buyers">Log in to the marketplace</a>.</p></div>
<form id="af" novalidate>
<div class="row"><div><label for="a_name">Your name</label><input id="a_name" autocomplete="name"></div><div><label for="a_email">Work email</label><input id="a_email" type="email" autocomplete="email"></div></div>
<div class="row"><div><label for="a_company">Company</label><input id="a_company" autocomplete="organization"></div><div><label for="a_phone">Phone <span style="text-transform:none;letter-spacing:0">(optional)</span></label><input id="a_phone" type="tel" autocomplete="tel"></div></div>
<div class="row"><div><label for="a_industry">Industry</label><select id="a_industry"><option value="">Select…</option><option>Insurance</option><option>Solar &amp; energy</option><option>Roofing &amp; exteriors</option><option>Real estate</option><option>Mortgage &amp; lending</option><option>Home services</option><option>Marketing agency</option><option>Retail &amp; e-commerce</option><option>Other</option></select></div>
<div><label for="a_need">What do you need?</label><select id="a_need"><option value="">Select…</option><option>Data API / bulk files</option><option>Map seats for my team</option><option>Leads in my territory</option><option>CRM for my team</option><option>Not sure yet</option></select></div></div>
<label for="a_markets">Markets (states, counties or ZIPs)</label><input id="a_markets" placeholder="e.g. Oregon, Clark County WA, 97038">
<label for="a_msg">Anything else?</label><textarea id="a_msg" rows="3"></textarea>
<div class="hp" aria-hidden="true"><input id="a_web" tabindex="-1" autocomplete="off"></div>
<label class="chk"><input type="checkbox" id="a_ok"><span>I agree that CurrentFlo may contact me about its data products at the email and phone above. I can opt out at any time.</span></label>
<button class="cta" type="submit" id="a_go" style="margin-top:16px;width:100%;justify-content:center">Request access</button><div class="ferr" id="a_err"></div>
</form></div></section>
${FOOT}
<script>
(function(){var lat=45.1476,lng=-122.5773,dx=0.0042,dy=0.003,R=document.getElementById('radar');
R.style.backgroundImage="url('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox="+(lng-dx)+","+(lat-dy)+","+(lng+dx)+","+(lat+dy)+"&bboxSR=4326&imageSR=3857&size=1000,1000&format=jpg&f=image')";
var s=11,r=function(){s=(s*9301+49297)%233280;return s/233280},n=0;
for(var i=0;i<64;i++){var e=document.createElement('span');var k=r();e.className='dot'+(k>.92?' hot':k>.86?' appt':'');e.style.left=(8+r()*84)+'%';e.style.top=(8+r()*58)+'%';e.style.opacity=0;e.style.transition='opacity .4s';R.appendChild(e);(function(el,d){setTimeout(function(){el.style.opacity=1;n++;document.getElementById('hcount').textContent=n+' homes profiled';},300+d*45)})(e,i)}
var el=document.getElementById('c2'),t=0;var iv=setInterval(function(){t+=1;el.textContent=t+'+';if(t>=25)clearInterval(iv)},40);
var c=document.getElementById('coord');R.addEventListener('mousemove',function(ev){var b=R.getBoundingClientRect(),x=(ev.clientX-b.left)/b.width,y=(ev.clientY-b.top)/b.height;c.textContent=(lat+dy-y*2*dy).toFixed(4)+'°N '+Math.abs(lng-dx+x*2*dx).toFixed(4)+'°W'})})();
(function(){var f=document.getElementById('af'),g=function(id){return (document.getElementById(id).value||'').trim()},err=document.getElementById('a_err'),btn=document.getElementById('a_go');
f.addEventListener('submit',async function(ev){ev.preventDefault();var miss=[];if(!g('a_name'))miss.push('name');if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(g('a_email')))miss.push('work email');if(!g('a_company'))miss.push('company');
 if(miss.length){err.textContent='Please add: '+miss.join(', ');return}if(!document.getElementById('a_ok').checked){err.textContent='Please check the box so we can reach you.';return}
 var b={name:g('a_name'),email:g('a_email'),company:g('a_company'),phone:g('a_phone'),industry:g('a_industry'),need:g('a_need'),markets:g('a_markets'),message:g('a_msg'),website:g('a_web'),consent:true,source:location.pathname+location.search};
 btn.disabled=true;btn.textContent='Sending…';err.textContent='';
 try{var r=await fetch('/data/api/request',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});var j=await r.json().catch(function(){return {}});if(!r.ok)throw new Error(j.error||'Something went wrong. Please try again.');
  f.innerHTML='<div style="padding:30px 10px;text-align:center"><div style="width:56px;height:56px;border-radius:50%;margin:0 auto 14px;display:grid;place-items:center;background:linear-gradient(135deg,#0138A1,#00FFEC);font-size:26px">✓</div><h3 style="font-size:24px;margin:0 0 6px">Request received</h3><p style="margin:0">Thanks, '+b.name.split(' ')[0].replace(/[<>&"]/g,'')+'. We’ll reach out shortly with what’s available in your markets.</p></div>'}
 catch(x){err.textContent=x.message;btn.disabled=false;btn.textContent='Request access'}})})();
</script>
</body></html>
`;

const MAP = `${HEAD("CurrentFlo Map")}
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<style>html,body{height:100%}body{display:flex;flex-direction:column;overflow:hidden}
.top{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line);flex-wrap:wrap;background:#fff;z-index:2}
.top .logo{font-size:17px}.top .logo i{width:26px;height:26px;font-size:12px}
select,input[type=range]{font:inherit}select{padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:#fff;font-size:14px}
.demo{background:#fff4d6;color:#7a5200;font-size:12px;font-weight:600;padding:4px 8px;border-radius:6px}
.flt{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px;color:var(--muted)}
#map{flex:1}
.fab{position:absolute;right:12px;bottom:18px;z-index:500;display:flex;flex-direction:column;gap:8px;align-items:flex-end}
.fab button{box-shadow:0 2px 10px #0002}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:600;background:#fff;border-radius:16px 16px 0 0;box-shadow:0 -6px 24px #0002;max-height:72vh;overflow:auto;padding:16px 18px 22px;transform:translateY(105%);transition:transform .2s}
.sheet.open{transform:none}@media(min-width:900px){.sheet{left:auto;right:16px;bottom:16px;top:76px;width:400px;border-radius:16px;max-height:none}}
.x{float:right;background:none;border:0;font-size:22px;cursor:pointer;color:var(--muted)}
h2{margin:0 0 2px;font-size:19px}.sub{color:var(--muted);font-size:14px;margin-bottom:12px}
.score{display:flex;align-items:center;gap:12px;padding:12px;border-radius:12px;background:var(--bg);margin-bottom:12px}.score b{font-size:28px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;font-size:13px;margin-bottom:12px}.grid div span{display:block;color:var(--muted);font-size:12px}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 12px}.tags span{background:#eef3fb;color:#0138A1;font-size:12px;padding:4px 8px;border-radius:999px}.tags.b span{background:#e8f8f1;color:#0b6b4b}.tags.n span{background:var(--night);color:var(--turq)}
.lbl{font-size:12px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin-top:6px}
ul.r{margin:6px 0 12px;padding-left:18px;font-size:13px;line-height:1.6}
.outs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}.outs button{padding:10px;border:1px solid var(--line);background:#fff;border-radius:10px;font:inherit;font-size:13px;cursor:pointer}.outs button:hover{border-color:var(--blue)}
.outs .dnc{color:#b42318}
textarea{width:100%;border:1px solid var(--line);border-radius:10px;padding:8px;font:inherit;font-size:13px}
.hist{font-size:12px;color:var(--muted);line-height:1.6}
.stabs{display:flex;gap:4px;background:var(--bg);padding:4px;border-radius:12px;margin:0 0 14px;position:sticky;top:-16px;z-index:2}
.stabs button{flex:1;border:0;background:transparent;padding:9px 6px;border-radius:9px;font:600 13px Inter,sans-serif;color:var(--muted);cursor:pointer;white-space:nowrap}
.stabs button.on{background:#fff;color:var(--ink);box-shadow:0 1px 4px #0b122014}
.stabs button.on.dd{background:var(--night);color:#fff}
.pane{display:none}.pane.on{display:block}
.dhero{background:linear-gradient(135deg,#0A1B3D,#0138A1);color:#fff;border-radius:14px;padding:14px;margin-bottom:12px;display:flex;gap:14px;align-items:center}
.dhero b{font:700 30px 'Space Grotesk',Inter,sans-serif;color:var(--turq)}.dhero small{display:block;color:#b9c7e6;font-size:12px}
.meter{height:6px;border-radius:99px;background:#e9eef7;overflow:hidden;margin-top:4px}.meter i{display:block;height:100%;background:linear-gradient(90deg,#0138A1,#00C8E0)}
.plat{display:grid;grid-template-columns:96px 1fr 34px;gap:10px;align-items:center;font-size:13px;padding:4px 0}.plat em{font-style:normal;color:var(--muted);font-size:12px;text-align:right}
.chan{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 12px}.chan div{border:1px solid var(--line);border-radius:10px;padding:9px 10px;font-size:13px}.chan span{display:block;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
.ok{color:#0b7a55;font-weight:600}.warn{color:#8a5a00;font-weight:600}
.sig{display:flex;gap:8px;align-items:flex-start;font-size:13px;padding:6px 0;border-bottom:1px solid var(--line)}.sig:last-child{border:0}.sig i{width:8px;height:8px;border-radius:50%;background:#00C8E0;margin-top:6px;flex:none}.sig em{margin-left:auto;font-style:normal;color:var(--muted);font-size:12px;white-space:nowrap}
.fine{font-size:11px;color:var(--muted);line-height:1.5;margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)}
.legend{position:absolute;left:12px;bottom:18px;z-index:500;background:#fffe;border-radius:10px;padding:8px 10px;font-size:12px;box-shadow:0 2px 10px #0002}.legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin:0 4px 0 8px}
.toast{position:absolute;top:70px;left:50%;transform:translateX(-50%);background:var(--ink);color:#fff;padding:8px 14px;border-radius:8px;font-size:13px;z-index:900;display:none}
.stop{display:flex;gap:10px;align-items:center;font-size:13px;padding:6px 0;border-bottom:1px solid var(--line)}.stop b{width:22px;height:22px;border-radius:50%;background:var(--blue);color:#fff;display:grid;place-items:center;font-size:11px;flex:none}
</style></head><body>
<div class="top">${LOGO}<span class="demo">DEMO DATA</span><a href="/search" style="font-size:14px;font-weight:600;text-decoration:none;color:var(--ink)">People Search</a>
<div class="flt"><select id="vert"><option value="solar">Solar fit</option><option value="insurance">Life insurance need</option><option value="roof">Roof age</option></select>
<select id="city"><option value="">All areas</option><option>Molalla</option><option>Silverton</option><option>Salem</option></select>
<label>Min score <b id="minv">0</b> <input id="min" type="range" min="0" max="90" step="5" value="0"></label>
<label><input id="hideWorked" type="checkbox"> Hide worked</label><span id="count"></span></div></div>
<div id="map"></div>
<div class="legend">Score<i style="background:#10b981"></i>70+<i style="background:#f59e0b"></i>40–69<i style="background:#9ca3af"></i>&lt;40<i style="background:#0138A1"></i>worked</div>
<div class="fab"><button class="btn primary" id="top10">Route: top 10 in view</button><button class="btn ghost" id="clearRoute" style="display:none">Clear route</button></div>
<div class="sheet" id="sheet"></div><div class="toast" id="toast"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script>
const OUT={not_home:"Not home",not_interested:"Not interested",follow_up:"Follow up",appointment:"Appointment set",sold:"Sold",do_not_contact:"Do not contact"};
const VN={solar:"Solar fit",insurance:"Life insurance need",roof:"Roof replacement fit"};
const $=id=>document.getElementById(id);
const map=L.map('map',{zoomControl:false}).setView([45.03,-122.8],11);L.control.zoom({position:'topright'}).addTo(map);
L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors &copy; CARTO'}).addTo(map);
let homes=[],layer=L.layerGroup().addTo(map),routeLayer=L.layerGroup().addTo(map),route=[],TAB='overview';
const color=s=>s>=70?'#10b981':s>=40?'#f59e0b':'#9ca3af';
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function toast(t){const e=$('toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',2200)}
function visible(){const v=$('vert').value,m=+$('min').value,c=$('city').value,hw=$('hideWorked').checked;return homes.filter(h=>h[v]>=m&&(!c||h.city===c)&&(!hw||h.status==='new'))}
function draw(){layer.clearLayers();const v=$('vert').value,list=visible();$('count').textContent=list.length+' homes';
 for(const h of list){const worked=h.status!=='new';L.circleMarker([h.lat,h.lng],{radius:7,weight:worked?3:1.5,color:worked?'#0138A1':'#fff',fillColor:color(h[v]),fillOpacity:.95}).on('click',()=>open(h)).addTo(layer)}}
async function load(){const r=await fetch('/api/homes');const d=await r.json();homes=d.homes.map(h=>({...h,reasons:JSON.parse(h.reasons)}));draw()}
function rnd(seed){let s=(seed*2654435761)%4294967296;return()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296}}
function digital(h){const r=rnd(h.id+101),pick=a=>a[Math.floor(r()*a.length)],ints=String(h.interests||'').toLowerCase(),buys=String(h.buying||'').split(', ').filter(Boolean);
 const plats=[['Facebook',55],['YouTube',60],['Instagram',35],['Nextdoor',30],['TikTok',20],['LinkedIn',18],['Pinterest',22]].map(([n,b])=>[n,Math.min(98,Math.round(b+r()*45-(n==='TikTok'&&h.tenure>15?15:0)))]).sort((a,b)=>b[1]-a[1]).slice(0,5);
 const reach=Math.round(plats.reduce((s,p)=>s+p[1],0)/plats.length*.6+r()*30+10);
 const sig=[];if(h.solar>=55)sig.push(['Compared solar installers near '+h.city,Math.ceil(r()*14)+'d']);if(h.solar>=70)sig.push(['Read about Oregon solar incentives',Math.ceil(r()*20)+'d']);
 if(h.insurance>=55)sig.push(['Searched term life insurance quotes',Math.ceil(r()*21)+'d']);if(h.roof>=55)sig.push(['Viewed roof replacement cost guides',Math.ceil(r()*25)+'d']);
 if(/garden|home|diy/.test(ints))sig.push(['Shopped home improvement online',Math.ceil(r()*10)+'d']);if(/travel/.test(ints))sig.push(['Browsed travel deals',Math.ceil(r()*12)+'d']);
 if(!sig.length)sig.push(['No strong in-market signals in the last 30 days','']);
 const seg=['Homeowners'];if(h.owner_occupied)seg.push('Owner-occupied');if(h.solar>=60)seg.push('Eco-conscious');if(/family|kids/.test(String(h.household).toLowerCase()))seg.push('Parents');if(h.tenure>12)seg.push('Long-tenure residents');if(h.insurance>=60)seg.push('In-market: insurance');if(h.roof>=60)seg.push('In-market: home services');
 return {reach:Math.min(97,reach),plats,sig:sig.slice(0,5),seg,
  email:pick(['Deliverable','Deliverable','Deliverable','Risky']),line:pick(['Mobile','Mobile','Mobile','Landline']),best:pick(['Text','Call','Text','Email']),time:pick(['Weekday evenings','Weekend mornings','Lunch hours','Early evenings']),
  devices:[Math.ceil(r()*3)+1+' smartphones','Smart TV',r()>.45?'Smart thermostat':null,r()>.6?'Video doorbell':null,(h.solar>=65&&r()>.4)?'EV charger':null].filter(Boolean),
  shop:buys.length?buys:['General retail'],freq:pick(['Weekly','Several times a month','Monthly'])}}
function paneOverview(h,v,s){return '<div class="score"><b style="color:'+color(s)+'">'+s+'</b><div><div style="font-weight:600">'+VN[v]+'</div><div style="font-size:12px;color:var(--muted)">Solar '+h.solar+' · Insurance '+h.insurance+' · Roof '+h.roof+'</div></div></div>'+
 '<div class="lbl">Why this score</div><ul class="r">'+h.reasons[v].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'+
 '<div class="grid"><div><span>Year built</span>'+h.year_built+'</div><div><span>Size</span>'+h.sqft.toLocaleString()+' sq ft</div><div><span>Value</span>'+esc(h.value_band)+'</div><div><span>Years owned</span>'+h.tenure+'</div><div><span>Household</span>'+esc(h.household)+'</div><div><span>Status</span>'+(OUT[h.status]||'Not worked')+'</div></div>'+
 '<div class="lbl">Interests</div><div class="tags">'+h.interests.split(', ').map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>'+
 '<div class="lbl">Buying habits</div><div class="tags b">'+h.buying.split(', ').map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>'+
 '<button class="btn ghost" style="width:100%;margin:4px 0 4px" onclick="addStop('+h.id+')">'+(route.some(x=>x.id===h.id)?'In route':'Add to route')+'</button>'}
function paneDigital(h){const d=digital(h);
 return '<div class="dhero"><div><b>'+d.reach+'</b><small>Digital reach</small></div><div style="font-size:13px;line-height:1.45">Best reached by <b style="font:inherit;color:#fff">'+d.best.toLowerCase()+'</b>, '+d.time.toLowerCase()+'.<small>Shops online '+d.freq.toLowerCase()+'</small></div></div>'+
 '<div class="lbl">Contact channels</div><div class="chan"><div><span>Email</span><b class="'+(d.email==='Deliverable'?'ok':'warn')+'">'+d.email+'</b></div><div><span>Phone line</span><b>'+d.line+'</b></div><div><span>Best channel</span><b>'+d.best+'</b></div><div><span>Best time</span><b>'+d.time+'</b></div></div>'+
 '<div class="lbl">Platform activity</div><div style="margin:6px 0 12px">'+d.plats.map(p=>'<div class="plat"><span>'+p[0]+'</span><div class="meter"><i style="width:'+p[1]+'%"></i></div><em>'+p[1]+'</em></div>').join('')+'</div>'+
 '<div class="lbl">Online intent · last 30 days</div><div style="margin:4px 0 12px">'+d.sig.map(x=>'<div class="sig"><i></i><span>'+esc(x[0])+'</span><em>'+(x[1]?x[1]+' ago':'')+'</em></div>').join('')+'</div>'+
 '<div class="lbl">Ad audience segments</div><div class="tags n">'+d.seg.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>'+
 '<div class="lbl">Connected devices</div><div class="tags">'+d.devices.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>'+
 '<div class="lbl">Online shopping</div><div class="tags b">'+d.shop.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>'+
 '<div class="fine">Modeled demo signals for this sample area. In production, digital data comes only from licensed, consent-based sources, and opted-out households are suppressed everywhere.</div>'}
function paneActivity(h){return '<div class="lbl">Log outcome</div><textarea id="note" rows="2" placeholder="Note (optional)"></textarea><div class="outs">'+Object.entries(OUT).map(([k,t])=>'<button class="'+(k==='do_not_contact'?'dnc':'')+'" onclick="logOut('+h.id+',\\''+k+'\\')">'+t+'</button>').join('')+'</div>'+
 '<button class="btn ghost" style="width:100%;margin:4px 0 12px" onclick="addStop('+h.id+')">'+(route.some(x=>x.id===h.id)?'In route':'Add to route')+'</button>'+
 '<div class="lbl">History</div><div class="hist" id="hist">Loading…</div>'}
function setTab(t){TAB=t;document.querySelectorAll('.stabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('on',p.dataset.t===t))}
async function open(h){const v=$('vert').value,s=h[v];
 $('sheet').innerHTML='<button class="x" onclick="closeSheet()">×</button><h2>'+esc(h.owner)+'</h2><div class="sub">'+esc(h.address)+', '+esc(h.city)+', OR · '+(h.owner_occupied?'Owner-occupied':'Likely rental')+'</div>'+
 '<div class="stabs"><button data-t="overview" onclick="setTab(\\'overview\\')">Overview</button><button class="dd" data-t="digital" onclick="setTab(\\'digital\\')">Digital Data</button><button data-t="activity" onclick="setTab(\\'activity\\')">Activity</button></div>'+
 '<div class="pane" data-t="overview">'+paneOverview(h,v,s)+'</div><div class="pane" data-t="digital">'+paneDigital(h)+'</div><div class="pane" data-t="activity">'+paneActivity(h)+'</div>';
 setTab(TAB);$('sheet').classList.add('open');
 const r=await fetch('/api/home?id='+h.id);const d=await r.json();$('hist').innerHTML=d.history.length?d.history.map(x=>esc(x.created_at)+' — '+OUT[x.outcome]+(x.note?': '+esc(x.note):'')).join('<br>'):'No activity yet.'}
function closeSheet(){$('sheet').classList.remove('open')}
async function logOut(id,o){const note=$('note')?$('note').value:'';const r=await fetch('/api/outcome',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({home_id:id,outcome:o,note})});
 if(!r.ok){toast('Could not save');return}const h=homes.find(x=>x.id===id);
 if(o==='do_not_contact'){homes=homes.filter(x=>x.id!==id);route=route.filter(x=>x.id!==id);closeSheet();toast('Suppressed — hidden everywhere')}else{h.status=o;toast('Saved: '+OUT[o]);open(h)}draw();if(route.length)drawRoute()}
function order(list){if(!list.length)return list;const rest=[...list],out=[rest.shift()];while(rest.length){const l=out.at(-1);let bi=0,bd=1e9;rest.forEach((h,i)=>{const d=(h.lat-l.lat)**2+((h.lng-l.lng)*0.7)**2;if(d<bd){bd=d;bi=i}});out.push(rest.splice(bi,1)[0])}return out}
function addStop(id){const h=homes.find(x=>x.id===id);if(!route.some(x=>x.id===id)){route.push(h);route=order(route);drawRoute();toast('Added — '+route.length+' stops')}open(h)}
function drawRoute(){routeLayer.clearLayers();if(!route.length){$('clearRoute').style.display='none';return}
 L.polyline(route.map(h=>[h.lat,h.lng]),{color:'#0138A1',weight:3,dashArray:'6 6'}).addTo(routeLayer);
 route.forEach((h,i)=>L.marker([h.lat,h.lng],{icon:L.divIcon({className:'',html:'<div style="width:22px;height:22px;border-radius:50%;background:#0138A1;color:#fff;font:600 11px Inter;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 1px 4px #0004">'+(i+1)+'</div>',iconSize:[22,22],iconAnchor:[11,11]})}).on('click',()=>open(h)).addTo(routeLayer));
 $('clearRoute').style.display='inline-block'}
function showRoute(){const gm='https://www.google.com/maps/dir/'+route.slice(0,10).map(h=>h.lat+','+h.lng).join('/');
 $('sheet').innerHTML='<button class="x" onclick="closeSheet()">×</button><h2>Knock route</h2><div class="sub">'+route.length+' stops · ordered nearest-first</div>'+route.map((h,i)=>'<div class="stop"><b>'+(i+1)+'</b><div style="flex:1;cursor:pointer" onclick="openId('+h.id+')">'+esc(h.address)+', '+esc(h.city)+'<br><span style="color:var(--muted)">'+esc(h.owner)+' · score '+h[$('vert').value]+'</span></div></div>').join('')+
 '<a class="btn primary" style="display:block;text-align:center;margin-top:14px" href="'+gm+'" target="_blank" rel="noopener">Open in Google Maps</a>';$('sheet').classList.add('open')}
function openId(id){open(homes.find(x=>x.id===id))}
$('top10').onclick=()=>{const b=map.getBounds(),v=$('vert').value;const list=visible().filter(h=>b.contains([h.lat,h.lng])&&h.status==='new').sort((a,c)=>c[v]-a[v]).slice(0,10);
 if(!list.length){toast('No unworked homes in view');return}route=order(list);drawRoute();map.fitBounds(L.latLngBounds(route.map(h=>[h.lat,h.lng])).pad(.3));showRoute()};
$('clearRoute').onclick=()=>{route=[];drawRoute();closeSheet()};
['vert','city','hideWorked'].forEach(i=>$(i).onchange=()=>{draw();if(i==='city'&&$('city').value){const l=visible();if(l.length)map.fitBounds(L.latLngBounds(l.map(h=>[h.lat,h.lng])).pad(.1))}});
$('min').oninput=()=>{$('minv').textContent=$('min').value;draw()};
load().catch(e=>toast('Could not load homes'));
</script></body></html>`;

const OPTOUT = `${HEAD("Opt out — CurrentFlo")}
<style>main{max-width:560px;margin:auto;padding:32px 24px 60px}label{display:block;font-size:14px;font-weight:600;margin:14px 0 6px}input{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:10px;font:inherit}#msg{margin-top:14px;font-size:14px}</style></head><body>
<header style="padding:18px 24px">${LOGO}</header><main><h1 style="font-size:28px;margin:0 0 10px">Opt out of CurrentFlo</h1>
<p style="color:var(--muted);line-height:1.55">Enter your home address and we will remove it from CurrentFlo's map and stop any sale or sharing of your information. Your address goes on a suppression list so it stays removed, even if it shows up again in a data update.</p>
<form id="f"><label>Full name (optional)</label><input name="name" autocomplete="name"><label>Street address</label><input name="address" required autocomplete="street-address"><label>City</label><input name="city" required autocomplete="address-level2"><label>Email for confirmation (optional)</label><input name="email" type="email" autocomplete="email">
<button class="btn primary" style="margin-top:20px;width:100%">Remove my information</button></form><div id="msg"></div>
<h2 style="font-size:20px;margin-top:36px">Remove a work profile</h2><p style="color:var(--muted);line-height:1.55">Listed in People Search? Enter your work email to remove your profile.</p><form id="f2"><label>Work email</label><input name="email" type="email" required><button class="btn primary" style="margin-top:16px;width:100%">Remove my work profile</button></form><div id="msg2"></div>
<p style="color:var(--muted);font-size:13px;margin-top:24px">California residents can also use the state's Delete Request and Opt-out Platform at privacy.ca.gov/drop.</p></main>${FOOT}
<script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));const m=document.getElementById('msg');
const r=await fetch('/api/optout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});const j=await r.json();
m.textContent=r.ok?'Done. Your address is on our suppression list and has been removed from the map.':(j.error||'Something went wrong.');m.style.color=r.ok?'#0b6b4b':'#b42318';if(r.ok)e.target.reset()};
document.getElementById('f2').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));const m=document.getElementById('msg2');const r=await fetch('/api/optout-pro',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});const j=await r.json();m.textContent=r.ok?'Done. That work profile is removed and suppressed.':(j.error||'Something went wrong.');m.style.color=r.ok?'#0b6b4b':'#b42318';if(r.ok)e.target.reset()}</script></body></html>`;

const PRIVACY = `${HEAD("Privacy — CurrentFlo")}
<style>main{max-width:720px;margin:auto;padding:32px 24px 60px;line-height:1.6}h2{font-size:18px;margin-top:26px}</style></head><body>
<header style="padding:18px 24px">${LOGO}</header><main><h1 style="font-size:28px">Privacy notice (draft)</h1>
<p><b>Status:</b> CurrentFlo is in development. The map currently shows fictional demo households only; no real personal information is loaded.</p>
<h2>What CurrentFlo will hold</h2><p>Household-level property facts (from public records and licensed providers), modeled interest and buying segments, fit scores, and the outcomes our customers log. We do not hold precise device location, health, religion, sexual orientation or other sensitive data.</p>
<h2>Who can use it</h2><p>Verified businesses, for marketing and sales only. CurrentFlo is not a consumer reporting agency and may not be used for credit, insurance, housing or employment decisions. There is no search by a person's name.</p>
<h2>Quote requests</h2><p>When you ask for a life insurance quote and check the consent box, we share your request with up to three licensed insurance agents or agencies listed on our <a href="/partners">partners page</a> so they can contact you with quotes. They may use it only for that purpose. Reply STOP to any text, or <a href="/optout">opt out here</a>, to stop future sharing.</p><h2>Your choices</h2><p>You can <a href="/optout">opt out here</a> at any time. Opt-outs go on a permanent suppression list that is checked on every map load, export and call list.</p>
<h2>Site analytics</h2><p>We use PostHog to count visits and sign-ups on our sites so we can improve them. It records which pages are viewed and actions such as creating an account. It does not record your screen, your searches or anything you type, and the opt-out page is not tracked.</p><h2>Contact</h2><p>CurrentFlo, Oregon. This notice will be finalized with legal review before real data is used.</p></main>${FOOT}</body></html>`;

const SEARCH = `${HEAD("CurrentFlo People Search")}
<style>header{display:flex;justify-content:space-between;align-items:center;padding:14px 20px;border-bottom:1px solid var(--line);gap:10px;flex-wrap:wrap}
nav a{margin-left:16px;font-size:14px;text-decoration:none;color:var(--muted);font-weight:500}nav a.on{color:var(--ink)}
main{max-width:1000px;margin:auto;padding:22px 18px 60px}.demo{background:#fff4d6;color:#7a5200;font-size:12px;font-weight:600;padding:4px 8px;border-radius:6px}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.bar input{flex:1;min-width:220px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;font:inherit;font-size:15px}
select{padding:10px;border:1px solid var(--line);border-radius:10px;background:#fff;font:inherit;font-size:14px}
.meta{color:var(--muted);font-size:13px;margin:6px 0 10px;display:flex;justify-content:space-between;align-items:center}
.p{border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-bottom:10px;display:grid;grid-template-columns:44px 1fr auto;gap:12px;align-items:start}
.av{width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,var(--blue),var(--green));color:#fff;display:grid;place-items:center;font-weight:700}
.p h3{margin:0;font-size:16px}.p .t{color:var(--muted);font-size:13px;margin:2px 0 8px}
.c{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px}.c span{color:var(--muted)}.ok{color:#0b6b4b;font-size:11px;font-weight:600;margin-left:4px}
.reveal{border:1px solid var(--line);background:#fff;border-radius:8px;padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}
.sv{border:0;border-radius:8px;padding:8px 12px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;background:#eef3fb;color:#0138A1}.sv.on{background:var(--green);color:#fff}
.pg{display:flex;gap:8px;justify-content:center;margin-top:14px}.tabs{display:flex;gap:8px}.tabs button{border:1px solid var(--line);background:#fff;padding:8px 14px;border-radius:999px;font:inherit;font-size:14px;cursor:pointer}.tabs button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
@media(max-width:600px){.p{grid-template-columns:1fr}.av{display:none}}</style></head><body>
<header>${LOGO}<nav><a href="/map">Prospect map</a><a class="on" href="/search">People Search</a></nav></header>
<main><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h1 style="margin:0;font-size:26px">People Search</h1><span class="demo">DEMO DATA</span></div>
<p style="color:var(--muted);margin:6px 0 0">Find decision-makers by name, title or company. Work contact info only.</p>
<div class="tabs" style="margin-top:14px"><button class="on" id="tAll">Search</button><button id="tSaved">Saved list</button></div>
<div class="bar" id="bar"><input id="q" placeholder="Name, title or company — e.g. Sales Manager"><select id="industry"><option value="">Any industry</option></select><select id="seniority"><option value="">Any seniority</option></select><select id="city"><option value="">Any city</option></select></div>
<div class="meta"><span id="count"></span><button class="reveal" id="copy" style="display:none">Copy saved as CSV</button></div>
<div id="list"></div><div class="pg" id="pg"></div></main>${FOOT}
<script>
const IND=["Solar & renewable energy","Construction & roofing","Insurance","Real estate","Mortgage & lending","Home services","Financial services","Marketing & advertising","Retail"];
const SEN=["Owner","C-level","VP","Director","Manager","Individual contributor"];
const CIT=["Portland","Salem","Eugene","Bend","Medford","Molalla","Silverton","Oregon City","Beaverton","Hillsboro"];
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fill=(id,a)=>a.forEach(v=>{const o=document.createElement('option');o.textContent=v;$(id).appendChild(o)});fill('industry',IND);fill('seniority',SEN);fill('city',CIT);
let page=0,mode='all',shown=[],revealed=new Set();
function card(p){const ini=p.name.split(' ').map(x=>x[0]).join('');const open=revealed.has(p.id);
return '<div class="p"><div class="av">'+esc(ini)+'</div><div><h3>'+esc(p.name)+'</h3><div class="t">'+esc(p.title)+' at <b>'+esc(p.company)+'</b> · '+esc(p.city)+', '+esc(p.state)+'</div>'+
'<div class="c"><div><span>Industry</span> '+esc(p.industry)+'</div><div><span>Company size</span> '+esc(p.company_size)+'</div><div><span>Dept</span> '+esc(p.department)+'</div></div>'+
'<div class="c" style="margin-top:8px">'+(open?'<div><span>Work email</span> '+esc(p.work_email)+'<span class="ok">'+esc(p.email_status)+'</span></div><div><span>Work phone</span> '+esc(p.work_phone)+'</div>':'<button class="reveal" onclick="rev('+p.id+')">Show work contact</button>')+'</div></div>'+
'<button class="sv '+(p.saved?'on':'')+'" onclick="save('+p.id+','+(p.saved?1:0)+')">'+(p.saved?'Saved':'Save')+'</button></div>'}
function render(total){$('list').innerHTML=shown.length?shown.map(card).join(''):'<p style="color:var(--muted)">No matches. Try a broader search.</p>';
 if(mode==='all'){$('count').textContent=total+' people';const pages=Math.ceil(total/25);$('pg').innerHTML=pages>1?'<button class="reveal" '+(page?'':'disabled')+' onclick="go(-1)">Prev</button><span style="padding:6px;font-size:13px">Page '+(page+1)+' of '+pages+'</span><button class="reveal" '+(page<pages-1?'':'disabled')+' onclick="go(1)">Next</button>':''}
 else{$('count').textContent=shown.length+' saved';$('pg').innerHTML=''}}
async function load(){if(mode==='saved'){const d=await (await fetch('/api/saved')).json();shown=d.people.map(p=>({...p,saved:1}));shown.forEach(p=>revealed.add(p.id));render();return}
 const u=new URLSearchParams({q:$('q').value,industry:$('industry').value,seniority:$('seniority').value,city:$('city').value,page});
 const d=await (await fetch('/api/people?'+u)).json();shown=d.people;render(d.total)}
function rev(id){revealed.add(id);render(+$('count').textContent.split(' ')[0])}
async function save(id,on){await fetch('/api/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pro_id:id,remove:!!on})});load()}
function go(d){page+=d;load();scrollTo(0,0)}
let t;$('q').oninput=()=>{clearTimeout(t);t=setTimeout(()=>{page=0;load()},250)};['industry','seniority','city'].forEach(i=>$(i).onchange=()=>{page=0;load()});
function tab(m){mode=m;$('tAll').classList.toggle('on',m==='all');$('tSaved').classList.toggle('on',m==='saved');$('bar').style.display=m==='all'?'flex':'none';$('copy').style.display=m==='saved'?'inline-block':'none';load()}
$('tAll').onclick=()=>tab('all');$('tSaved').onclick=()=>tab('saved');
$('copy').onclick=async()=>{const rows=[['Name','Title','Company','Industry','City','Work email','Work phone']].concat(shown.map(p=>[p.name,p.title,p.company,p.industry,p.city,p.work_email,p.work_phone]));
 const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\\n');try{await navigator.clipboard.writeText(csv);$('copy').textContent='Copied!'}catch(e){$('copy').textContent='Copy failed'}setTimeout(()=>$('copy').textContent='Copy saved as CSV',1800)};
load();
</script></body></html>`;

const INSURANCE = `${HEAD("Life Insurance Quote — CurrentFlo")}
<style>body{background:var(--bg)}header{padding:16px 20px;background:#fff;border-bottom:1px solid var(--line)}
.wrap{max-width:640px;margin:0 auto;padding:22px 16px 60px}.hero{background:var(--night);color:#fff;border-radius:16px;padding:24px 22px;margin-bottom:16px;position:relative;overflow:hidden}
.hero h1{margin:0 0 6px;font-size:28px;line-height:1.1}.hero p{margin:0;color:#c9d4ea;font-size:15px;line-height:1.5}.hero:after{content:"";position:absolute;left:0;right:0;bottom:0;height:4px;background:linear-gradient(90deg,var(--blue),var(--turq))}
.steps{display:flex;gap:6px;margin:0 0 14px}.steps i{flex:1;height:6px;border-radius:99px;background:var(--line)}.steps i.on{background:linear-gradient(90deg,var(--blue),var(--turq))}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px}.card h2{margin:0 0 4px;font-size:21px}.card .sub{color:var(--muted);font-size:14px;margin:0 0 16px}
label{display:block;font-size:14px;font-weight:600;margin:14px 0 6px}label .opt{font-weight:400;color:var(--muted)}
input,select,textarea{width:100%;padding:12px;border:1px solid #cfd5df;border-radius:10px;font:inherit;font-size:16px;background:#fff;color:var(--ink)}input:focus,select:focus,textarea:focus{outline:2px solid var(--blue);outline-offset:1px;border-color:var(--blue)}
.row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.row3{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px}
.pills{display:flex;flex-wrap:wrap;gap:8px}.pills label{margin:0;font-weight:500;border:1px solid #cfd5df;border-radius:999px;padding:10px 14px;cursor:pointer;font-size:14px;background:#fff}.pills input{display:none}.pills label:has(input:checked){background:var(--blue);border-color:var(--blue);color:#fff}
.nav{display:flex;gap:10px;margin-top:20px}.nav .btn{flex:1;text-align:center;min-height:48px}
.note{background:#E6FFFC;border-radius:10px;padding:12px 14px;font-size:13px;color:var(--ink);line-height:1.5;margin-top:14px}
.consent{display:flex;gap:10px;align-items:flex-start;font-weight:400;font-size:13px;color:var(--muted);line-height:1.5}.consent input{width:22px;height:22px;flex:none;margin-top:2px}
.err{color:#B42318;font-size:14px;margin-top:12px;min-height:18px}.hp{position:absolute;left:-9999px}
.done{text-align:center;padding:30px 10px}.done h2{font-size:26px}
@media(max-width:480px){.row3{grid-template-columns:1fr 1fr}.row3>:first-child{grid-column:1/-1}}</style></head><body>
<header>${LOGO}</header><div class="wrap">
<div class="hero"><h1>Protect your family. Get a life insurance quote.</h1><p>Takes about 4 minutes. A licensed Oregon agent reviews your answers and calls you with real quotes from top carriers. No cost, no obligation.</p></div>
<div class="steps" id="steps"><i class="on"></i><i></i><i></i><i></i></div>
<form id="f" class="card" novalidate><input class="hp" name="company_website" tabindex="-1" autocomplete="off">
<section data-s="0"><h2>Your coverage</h2><p class="sub">Not sure? Pick your best guess. Your agent will help.</p>
<label>What type of policy?</label><div class="pills" data-name="policy_type"><label><input type="radio" name="policy_type" value="Term Life">Term Life</label><label><input type="radio" name="policy_type" value="Whole Life">Whole Life</label><label><input type="radio" name="policy_type" value="Indexed Universal Life (IUL)">Indexed Universal Life</label><label><input type="radio" name="policy_type" value="Final Expense">Final Expense</label><label><input type="radio" name="policy_type" value="Not sure">Not sure</label></div>
<label>How much coverage? <span class="opt">($25,000 – $2,000,000)</span></label><select name="face_amount"><option value="">Choose an amount</option><option>$25,000</option><option>$50,000</option><option>$100,000</option><option>$250,000</option><option>$500,000</option><option>$750,000</option><option>$1,000,000</option><option>$1,500,000</option><option>$2,000,000</option><option>Not sure</option></select>
<label>What's it mainly for?</label><select name="reason"><option value="">Choose one</option><option>Protect my family's income</option><option>Pay off the mortgage</option><option>Final expenses</option><option>Build cash value / retirement</option><option>Leave an inheritance</option><option>Business / key person</option></select>
<label>Are you replacing or cashing out an existing life policy or annuity for this?</label><div class="pills"><label><input type="radio" name="replacing" value="No">No</label><label><input type="radio" name="replacing" value="Yes">Yes</label></div>
<label>Declined for life insurance in the past 10 years?</label><div class="pills"><label><input type="radio" name="declined_10y" value="No">No</label><label><input type="radio" name="declined_10y" value="Yes">Yes</label></div></section>
<section data-s="1" hidden><h2>About you</h2><p class="sub">Carriers price on age and health, so these help your agent find the best rate.</p>
<div class="row3"><div><label>First name</label><input name="first_name" autocomplete="given-name"></div><div><label>M.I. <span class="opt">(opt.)</span></label><input name="middle_initial" maxlength="1"></div><div><label>Suffix <span class="opt">(opt.)</span></label><input name="suffix" maxlength="5"></div></div>
<label>Last name</label><input name="last_name" autocomplete="family-name">
<div class="row"><div><label>Date of birth</label><input name="dob" type="date"></div><div><label>Gender</label><select name="gender"><option value="">Choose</option><option>Male</option><option>Female</option></select></div></div>
<div class="row"><div><label>Height</label><div class="row"><select name="height_ft"><option value="">ft</option><option>4</option><option>5</option><option>6</option><option>7</option></select><select name="height_in"><option value="">in</option><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option><option>7</option><option>8</option><option>9</option><option>10</option><option>11</option></select></div></div><div><label>Weight (lbs)</label><input name="weight_lbs" type="number" inputmode="numeric" min="70" max="600"></div></div>
<label>Used tobacco or nicotine in the last 12 months?</label><div class="pills"><label><input type="radio" name="tobacco" value="No">No</label><label><input type="radio" name="tobacco" value="Yes">Yes</label></div>
<div class="row"><div><label>Marital status</label><select name="marital_status"><option value="">Choose</option><option>Single</option><option>Married</option><option>Divorced</option><option>Widowed</option></select></div><div><label>Occupation</label><input name="occupation"></div></div>
<div class="row"><div><label>Number of dependents</label><input name="dependents" type="number" inputmode="numeric" min="0" max="20"></div><div><label>Their ages <span class="opt">(opt.)</span></label><input name="dependent_ages" placeholder="e.g. 4, 9"></div></div>
<label>Annual household income</label><select name="household_income"><option value="">Choose a range</option><option>Under $35,000</option><option>$35,000 – $60,000</option><option>$60,000 – $100,000</option><option>$100,000 – $150,000</option><option>$150,000 – $250,000</option><option>$250,000+</option></select>
<div class="row"><div><label>US citizen?</label><div class="pills"><label><input type="radio" name="us_citizen" value="Yes">Yes</label><label><input type="radio" name="us_citizen" value="No">No</label></div></div><div><label>Birth state or country</label><input name="birth_place"></div></div>
<label>Experience with stocks, bonds, annuities, life insurance or CDs?</label><div class="pills"><label><input type="radio" name="investing_experience" value="No">No</label><label><input type="radio" name="investing_experience" value="Yes, under 5 years">Yes, under 5 years</label><label><input type="radio" name="investing_experience" value="Yes, 5+ years">Yes, 5+ years</label></div></section>
<section data-s="2" hidden><h2>How to reach you</h2><p class="sub">Your agent will call or text to go over your quotes.</p>
<label>Street address</label><input name="street" autocomplete="street-address">
<div class="row3"><div><label>City</label><input name="city" autocomplete="address-level2"></div><div><label>State</label><input name="state" value="OR" maxlength="2" autocomplete="address-level1"></div><div><label>ZIP</label><input name="zip" inputmode="numeric" maxlength="5" autocomplete="postal-code"></div></div>
<div class="row"><div><label>Mobile phone</label><input name="phone" type="tel" autocomplete="tel" placeholder="(503) 555-0123"></div><div><label>Email</label><input name="email" type="email" autocomplete="email"></div></div>
<label>Best time to call</label><div class="pills"><label><input type="radio" name="best_time" value="Morning">Morning</label><label><input type="radio" name="best_time" value="Afternoon">Afternoon</label><label><input type="radio" name="best_time" value="Evening">Evening</label><label><input type="radio" name="best_time" value="Anytime">Anytime</label></div></section>
<section data-s="3" hidden><h2>Beneficiaries</h2><p class="sub">Who should receive the benefit? You can change this later.</p>
<label>Primary beneficiary name</label><input name="beneficiary_name">
<div class="row"><div><label>Relationship to you</label><input name="beneficiary_relationship" placeholder="e.g. Spouse"></div><div><label>% share</label><input name="beneficiary_share" type="number" inputmode="numeric" min="1" max="100" value="100"></div></div>
<label>Contingent beneficiary <span class="opt">(optional)</span></label><input name="contingent_name" placeholder="Name">
<label>Relationship <span class="opt">(optional)</span></label><input name="contingent_relationship">
<div class="note">We never ask for your Social Security or driver's license number here. If you apply, the insurance carrier collects those on its own secure application.</div>
<label class="consent"><input type="checkbox" name="consent" value="1"><span>By checking this box, I agree that CurrentFlo and up to three licensed insurance agents or agencies it matches me with (listed at <a href="/partners" target="_blank">currentflo.com/partners</a>) may contact me about life insurance at the phone number and email above, including by calls and texts made with an autodialer or prerecorded voice. Consent is not a condition of purchase. Message and data rates may apply. Reply STOP to opt out. See our <a href="/privacy">privacy notice</a>.</span></label></section>
<div class="err" id="err" role="alert"></div>
<div class="nav"><button type="button" class="btn ghost" id="back" hidden>Back</button><button type="button" class="btn primary" id="next">Continue</button></div></form>
</div>${FOOT}
<script>
const f=document.getElementById('f'),secs=[...f.querySelectorAll('section')],bars=[...document.querySelectorAll('#steps i')],err=document.getElementById('err');let s=0;
const req=[["policy_type","face_amount"],["first_name","last_name","dob","gender","tobacco"],["street","city","state","zip","phone","email"],["consent"]];
const names={policy_type:"policy type",face_amount:"coverage amount",first_name:"first name",last_name:"last name",dob:"date of birth",gender:"gender",tobacco:"tobacco answer",street:"street address",city:"city",state:"state",zip:"ZIP",phone:"phone",email:"email",consent:"the contact consent box"};
function val(n){const els=f.elements[n];if(!els)return'';if(els.type==='checkbox')return els.checked?'1':'';if(els.length&&els[0]&&els[0].type==='radio'){const c=[...els].find(e=>e.checked);return c?c.value:''}return (els.value||'').trim()}
function check(i){const miss=req[i].filter(n=>!val(n));if(miss.length)return'Please add: '+miss.map(n=>names[n]).join(', ')+'.';
 if(i===2){if(val('phone').replace(/\\D/g,'').length<10)return'Please enter a 10-digit phone number.';if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(val('email')))return'Please enter a valid email.';if(!/^\\d{5}$/.test(val('zip')))return'Please enter a 5-digit ZIP.'}
 if(i===1){const d=Date.parse(val('dob'));const a=(Date.now()-d)/31557600000;if(!(a>=18&&a<=85))return'Applicants must be 18 to 85.'}return''}
function show(i){secs.forEach((x,j)=>x.hidden=j!==i);bars.forEach((b,j)=>b.classList.toggle('on',j<=i));document.getElementById('back').hidden=i===0;document.getElementById('next').textContent=i===secs.length-1?'Get my quotes':'Continue';err.textContent='';scrollTo({top:0,behavior:'smooth'})}
document.getElementById('back').onclick=()=>show(--s);
const Q=new URLSearchParams(location.search);['zip','city','state'].forEach(k=>{const v=Q.get(k);if(v&&f.elements[k])f.elements[k].value=v.slice(0,40)});const T=Q.get('type');if(T){const r=[...f.querySelectorAll('input[name=policy_type]')].find(e=>e.value===T);if(r)r.checked=true}
document.getElementById('next').onclick=async()=>{const m=check(s);if(m){err.textContent=m;return}if(s<secs.length-1){show(++s);return}
 const b=document.getElementById('next');b.disabled=true;b.textContent='Sending…';const data={};
 for(const el of f.elements){if(!el.name)continue;if(el.type==='radio'){if(el.checked)data[el.name]=el.value}else if(el.type==='checkbox')data[el.name]=el.checked;else data[el.name]=el.value.trim()}
 data.source=location.href;
 try{const r=await fetch('/api/insurance-lead',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});const j=await r.json();
  if(!r.ok)throw new Error(j.error||'Something went wrong.');
  f.innerHTML='<div class="done"><svg viewBox="0 0 64 64" width="56" height="56"><circle cx="32" cy="32" r="30" fill="#10b981"/><path d="M19 33l9 9 17-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>You\\'re all set, '+data.first_name.replace(/[<>&]/g,'')+'.</h2><p style="color:var(--muted);line-height:1.6">A licensed agent will reach out '+(data.best_time&&data.best_time!=='Anytime'?'in the '+data.best_time.toLowerCase():'soon')+' with your quotes. Keep an eye on your phone.</p></div>';
  document.getElementById('steps').style.display='none'}
 catch(e){err.textContent=e.message;b.disabled=false;b.textContent='Get my quotes'}};
</script></body></html>`;

const LEADS = `${HEAD("Insurance Leads — CurrentFlo")}
<style>header{display:flex;justify-content:space-between;align-items:center;padding:14px 20px;border-bottom:1px solid var(--line);gap:10px;flex-wrap:wrap}
main{max-width:1100px;margin:auto;padding:20px 16px 60px}.login{max-width:380px;margin:60px auto;text-align:center}.login input{width:100%;padding:12px;border:1px solid #cfd5df;border-radius:10px;font:inherit;margin:12px 0}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.tabs button{border:1px solid var(--line);background:#fff;padding:8px 12px;border-radius:999px;font:inherit;font-size:13px;cursor:pointer}.tabs button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.lead{border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-bottom:10px;cursor:pointer;background:#fff}.lead:hover{border-color:var(--blue)}
.top{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.top h3{margin:0;font-size:16px;font-family:Inter}.when{color:var(--muted);font-size:12px}
.meta{color:var(--muted);font-size:13px;margin-top:4px}.st{display:inline-block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:3px 8px;border-radius:999px;background:#EAF2FE;color:var(--blue)}.st.new{background:#E6FFFC;color:#0B6B60}
.det{display:none;margin-top:12px;border-top:1px solid var(--line);padding-top:12px}.lead.open .det{display:block}
.kv{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:6px 16px;font-size:13px}.kv div span{display:block;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
.acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}.acts select,.acts textarea{padding:8px;border:1px solid var(--line);border-radius:8px;font:inherit;font-size:13px}.acts textarea{width:100%;min-height:60px}
.mini{border:1px solid var(--line);background:#fff;border-radius:8px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer;text-decoration:none;color:var(--ink)}</style></head><body>
<header>${LOGO}<nav style="display:flex;gap:14px;font-size:14px"><a href="/map">Prospect map</a><a href="/search">People Search</a><a href="/insurance">Intake form</a></nav></header>
<main id="app"></main>
<script>
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ST={new:'New',contacted:'Contacted',quoted:'Quoted',applied:'Applied',issued:'Issued',not_interested:'Not interested',bad_info:'Bad info'};
let key='';try{key=sessionStorage.getItem('cfk')||''}catch(e){}
let filter='',leads=[];
async function api(p,o={}){const r=await fetch(p,{...o,headers:{'content-type':'application/json','x-admin-key':key,...(o.headers||{})}});if(r.status===401){key='';try{sessionStorage.removeItem('cfk')}catch(e){};login('That key did not work.');throw new Error('unauth')}return r.json()}
function login(msg){$('app').innerHTML='<div class="login"><h1 style="font-size:24px">Insurance leads</h1><p style="color:var(--muted)">Enter your admin key to view leads.</p><input id="k" type="password" placeholder="Admin key" autocomplete="current-password"><button class="btn primary" style="width:100%" id="go">Sign in</button><p style="color:#B42318;font-size:14px">'+(msg||'')+'</p></div>';
 $('go').onclick=()=>{key=$('k').value.trim();try{sessionStorage.setItem('cfk',key)}catch(e){};load()};$('k').onkeydown=e=>{if(e.key==='Enter')$('go').click()}}
async function load(){const d=await api('/api/admin/leads'+(filter?'?status='+filter:''));leads=d.leads;const c=Object.fromEntries(d.counts.map(x=>[x.status,x.n]));const all=d.counts.reduce((a,x)=>a+x.n,0);
 $('app').innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"><h1 style="margin:0;font-size:26px">Insurance leads</h1><button class="mini" id="csv">Copy as CSV</button></div>'+
 '<div class="tabs"><button data-f="" class="'+(filter===''?'on':'')+'">All '+all+'</button>'+Object.entries(ST).map(([k,v])=>'<button data-f="'+k+'" class="'+(filter===k?'on':'')+'">'+v+' '+(c[k]||0)+'</button>').join('')+'</div>'+
 (leads.length?leads.map(card).join(''):'<p style="color:var(--muted)">No leads here yet. Share currentflo.com/insurance to start collecting them.</p>');
 document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{filter=b.dataset.f;load()});
 document.querySelectorAll('.lead').forEach(el=>el.onclick=e=>{if(e.target.closest('.acts'))return;el.classList.toggle('open')});
 $('csv').onclick=async()=>{const cols=['id','created_at','status','first_name','last_name','phone','email','city','state','zip','policy_type','face_amount','age','tobacco','best_time','notes'];
  const csv=[cols.join(',')].concat(leads.map(l=>cols.map(k=>'"'+String(l[k]??'').replace(/"/g,'""')+'"').join(','))).join('\\n');try{await navigator.clipboard.writeText(csv);$('csv').textContent='Copied!'}catch(e){$('csv').textContent='Copy failed'}}}
function card(l){let d={};try{d=JSON.parse(l.data||'{}')}catch(e){}
 const rows=[['Policy',l.policy_type],['Coverage',l.face_amount],['Reason',d.reason],['Replacing policy',d.replacing],['Declined 10y',d.declined_10y],['DOB',d.dob],['Age',l.age],['Gender',d.gender],['Height',d.height_ft?d.height_ft+"' "+(d.height_in||0)+'"':''],['Weight',d.weight_lbs?d.weight_lbs+' lbs':''],['Tobacco',l.tobacco],['Marital',d.marital_status],['Occupation',d.occupation],['Dependents',d.dependents+(d.dependent_ages?' ('+d.dependent_ages+')':'')],['Income',d.household_income],['US citizen',d.us_citizen],['Born in',d.birth_place],['Investing',d.investing_experience],['Address',[d.street,l.city,l.state,l.zip].filter(Boolean).join(', ')],['Best time',l.best_time],['Beneficiary',[d.beneficiary_name,d.beneficiary_relationship,d.beneficiary_share?d.beneficiary_share+'%':''].filter(Boolean).join(' · ')],['Contingent',[d.contingent_name,d.contingent_relationship].filter(Boolean).join(' · ')],['Consent','Yes, '+esc(l.created_at)]];
 return '<div class="lead"><div class="top"><h3>'+esc(l.first_name)+' '+esc(l.last_name)+'</h3><span class="when">'+esc(l.created_at)+' UTC</span></div>'+
 '<div class="meta"><span class="st '+esc(l.status)+'">'+(ST[l.status]||l.status)+'</span> · '+esc(l.policy_type)+' · '+esc(l.face_amount)+(l.age?' · age '+l.age:'')+' · '+esc(l.city||l.zip)+'</div>'+
 '<div class="det"><div class="kv">'+rows.filter(r=>r[1]&&r[1]!=='undefined').map(r=>'<div><span>'+r[0]+'</span>'+esc(r[1])+'</div>').join('')+'</div>'+
 '<div class="acts"><a class="mini" href="tel:'+esc(l.phone)+'">Call '+esc(l.phone)+'</a><a class="mini" href="sms:'+esc(l.phone)+'">Text</a><a class="mini" href="mailto:'+esc(l.email)+'">'+esc(l.email)+'</a>'+
 '<select onchange="upd('+l.id+',{status:this.value})">'+Object.entries(ST).map(([k,v])=>'<option value="'+k+'" '+(k===l.status?'selected':'')+'>'+v+'</option>').join('')+'</select>'+
 '<textarea placeholder="Notes" onchange="upd('+l.id+',{notes:this.value})">'+esc(l.notes)+'</textarea></div></div></div>'}
async function upd(id,b){await api('/api/admin/lead',{method:'POST',body:JSON.stringify({id,...b})});if(b.status)load()}
key?load().catch(()=>{}):login();
</script></body></html>`;

const BUYERS = `${HEAD("Lead Marketplace — CurrentFlo")}
<style>
body{background:var(--bg)}
header.bar{background:linear-gradient(120deg,#06122B,#0A1B3D 60%,#0B2A6B);color:#fff;position:sticky;top:0;z-index:10;box-shadow:0 1px 0 #ffffff14}
header.bar .in{max-width:1080px;margin:auto;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 18px}
header.bar .logo{color:#fff}header.bar nav{display:flex;gap:16px;align-items:center;font-size:14px}header.bar nav a{color:#c9d6f2;text-decoration:none;font-weight:500}header.bar nav a:hover{color:#fff}
.chipme{display:flex;align-items:center;gap:8px;background:#ffffff12;border:1px solid #ffffff22;border-radius:999px;padding:4px 12px 4px 4px;font-size:13px;color:#dbe6ff}.chipme i{width:26px;height:26px;border-radius:50%;background:linear-gradient(135deg,#0138A1,#00FFEC);display:grid;place-items:center;font:700 11px Inter;color:#fff;font-style:normal}.chipme a{color:#7fe9ff;text-decoration:none}
@media(max-width:600px){header.bar nav>a{display:none}.chipme .nm{display:none}header.bar .in{padding:10px 14px}}
main{max-width:1080px;margin:auto;padding:22px 18px 80px}
.box{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:14px;box-shadow:0 1px 2px #0b12200a}
label{display:block;font-size:12px;font-weight:600;margin:14px 0 6px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
input,select,textarea{width:100%;padding:12px 13px;border:1px solid var(--line);border-radius:10px;font:inherit;font-size:16px;background:#fbfcfe;color:var(--ink)}
input:focus,select:focus,textarea:focus{outline:2px solid var(--blue);outline-offset:-1px;background:#fff}
textarea{min-height:80px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:560px){.row{grid-template-columns:1fr}}
.tabs{display:inline-flex;gap:4px;background:#fff;border:1px solid var(--line);padding:4px;border-radius:12px;margin-bottom:16px;max-width:100%;overflow:auto}
.tabs button{border:0;background:transparent;padding:9px 16px;border-radius:9px;font-weight:600;font-size:14px;cursor:pointer;white-space:nowrap;color:var(--muted)}
.tabs button.on{background:var(--night);color:#fff}
.muted{color:var(--muted)}.small{font-size:13px}
.err{color:#B42318;font-size:14px;min-height:18px;margin-top:8px}
.pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;background:#eef3fb;color:var(--blue)}
.pill.ex{background:#0A1B3D;color:#00FFEC}.pill.warn{background:#FEF3C7;color:#92400E}.pill.bad{background:#FEE4E2;color:#B42318}.pill.ok{background:#D1FAE5;color:#065F46}.pill.new{background:#00FFEC;color:#0A1B3D}
.lead{cursor:pointer;transition:border-color .15s}.lead:hover{border-color:#c5d3ee}.lead h3{margin:0 0 3px;font-size:17px;font-family:'Space Grotesk',Inter,sans-serif}
.lhead{display:flex;gap:12px;align-items:flex-start}.av{width:42px;height:42px;border-radius:12px;background:linear-gradient(135deg,#0138A1,#00C8E0);color:#fff;display:grid;place-items:center;font:700 15px 'Space Grotesk',Inter;flex:none}
.acts{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.acts a,.acts button{flex:1;min-width:90px;text-align:center}
.kv{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;font-size:14px;background:var(--bg);border-radius:12px;padding:14px}.kv b{font-weight:600;color:var(--muted)}
.stat{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:16px}.stat div{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px}.stat span{display:block;font-size:12px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}.stat b{display:block;font-size:26px;margin-top:4px;font-family:'Space Grotesk',Inter,sans-serif}
.choice{display:grid;grid-template-columns:1fr 1fr;gap:12px}.choice label{margin:0;border:2px solid var(--line);border-radius:14px;padding:16px;cursor:pointer;font-weight:400;text-transform:none;letter-spacing:0;color:var(--ink);background:#fff}.choice input{display:none}.choice label.on{border-color:var(--blue);background:#f2f6ff;box-shadow:0 0 0 3px #0138a11a}
.choice strong{display:block;font-size:15px}.price{font-size:26px;font-weight:700;font-family:'Space Grotesk',Inter,sans-serif;color:var(--blue)}
details summary{cursor:pointer;font-size:13px;color:var(--muted)}
.cat{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-bottom:16px}
.prod{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:8px;position:relative;overflow:hidden}
.prod.live{border-color:#0138A1;box-shadow:0 8px 30px #0138a114}.prod.live:before{content:'';position:absolute;inset:0 0 auto 0;height:4px;background:linear-gradient(90deg,#0138A1,#00FFEC)}
.prod h3{margin:0;font:700 18px 'Space Grotesk',Inter,sans-serif}.prod .ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:20px;background:var(--bg)}
.prod ul{margin:0;padding-left:18px;font-size:13px;color:var(--muted);line-height:1.6}.prod .from{font-size:13px;color:var(--muted)}.prod .from b{font:700 22px 'Space Grotesk',Inter;color:var(--ink)}
.prod.soon{opacity:.75}
.hero{display:grid;grid-template-columns:1.15fr .85fr;gap:22px;align-items:start;margin-top:8px}@media(max-width:860px){.hero{grid-template-columns:1fr}}
.pitch{background:linear-gradient(140deg,#06122B,#0A1B3D 55%,#0B2A6B);color:#fff;border-radius:20px;padding:30px;position:relative;overflow:hidden}
.pitch:after{content:'';position:absolute;right:-80px;top:-80px;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,#00FFEC33,transparent 70%)}
.pitch h1{font-size:34px;line-height:1.1;margin:10px 0 12px}.pitch h1 span{color:#00FFEC}.pitch p{color:#c9d6f2;margin:0 0 18px;line-height:1.55}
.eyebrow{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#00FFEC;background:#00ffec14;border:1px solid #00ffec40;padding:4px 10px;border-radius:999px}
.vp{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:18px 0}@media(max-width:560px){.vp{grid-template-columns:1fr}}.vp div{background:#ffffff0d;border:1px solid #ffffff1a;border-radius:12px;padding:12px;font-size:13px;color:#c9d6f2}.vp b{display:block;color:#fff;font-size:14px;margin-bottom:2px}
.steps{display:flex;gap:10px;flex-wrap:wrap;font-size:13px;color:#c9d6f2}.steps span{display:flex;align-items:center;gap:8px}.steps i{width:22px;height:22px;border-radius:50%;background:#00FFEC;color:#0A1B3D;display:grid;place-items:center;font:700 11px Inter;font-style:normal}
.auth{position:sticky;top:84px}.auth h2{font-size:24px;margin:0 0 4px}
.banner{border-radius:14px;padding:14px 16px;margin-bottom:14px;font-size:14px}.banner.w{background:#FFFBEB;border:1px solid #F59E0B}.banner.r{background:#FEF3F2;border:1px solid #D64545}.banner.i{background:#fff;border:1px solid var(--line)}
.sec{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin:6px 0 12px}.sec h2{margin:0;font-size:22px}
#toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:var(--night);color:#fff;padding:12px 18px;border-radius:12px;display:none;z-index:99;font-size:14px;box-shadow:0 8px 24px #0b122040}
.foot{max-width:1080px;margin:0 auto;padding:22px 18px 40px;color:var(--muted);font-size:13px;display:flex;gap:18px;flex-wrap:wrap;justify-content:space-between;border-top:1px solid var(--line)}.foot a{color:var(--muted)}
</style></head><body>
<header class="bar"><div class="in">${LOGO}<nav><a href="/quotes">Get quotes</a><a href="/partners">Partners</a><span id="who"></span></nav></div></header>
<main id="main"><p class="muted">Loading…</p></main>
<div class="foot"><span>© 2026 CurrentFlo · Operated by NK2 LLC &middot; <a href=mailto:help@novionai.currentflo.com>help@novionai.currentflo.com</a> · One Platform. Every Business. Endless Flow.</span><span><a href="/privacy">Privacy</a> · <a href="/optout">Do not sell / opt out</a></span></div>
<div id="toast"></div>
<script>
const $=i=>document.getElementById(i),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let TOKEN='';try{TOKEN=localStorage.getItem('cf_token')||''}catch(e){}
let ME=null,TAB='leads',LEADS=[],OPEN=null;
const money=c=>'$'+(Math.round(c||0)/100).toFixed(2).replace(/\\.00$/,'');
const ini=s=>String(s||'?').trim().split(/\\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
function toast(t){const e=$('toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',2400)}
async function api(p,body){const o={headers:{'content-type':'application/json','authorization':'Bearer '+TOKEN}};if(body!==undefined){o.method='POST';o.body=JSON.stringify(body)}
 const r=await fetch(p,o);const j=await r.json().catch(()=>({}));if(r.status===401){setToken('');authView('login','Please log in.');throw new Error('auth')}if(!r.ok)throw new Error(j.error||'Something went wrong');return j}
function setToken(t){TOKEN=t;try{t?localStorage.setItem('cf_token',t):localStorage.removeItem('cf_token')}catch(e){}}
function fmt(s){if(!s)return'';const d=new Date(s.replace(' ','T')+'Z');return isNaN(d)?s:d.toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}

function authView(mode,msg){$('who').innerHTML='';
 const su=mode==='signup';
 $('main').innerHTML='<div class="hero"><div class="pitch"><span class="eyebrow">CurrentFlo Lead Marketplace</span><h1>Real people. Real quote requests. <span>Delivered in real time.</span></h1>'+
 '<p>Buy exclusive or shared life insurance leads from people who asked for a quote and agreed to be contacted. Every lead lands in your portal the moment it comes in.</p>'+
 '<div class="vp"><div><b>Consent on every lead</b>The exact consent language, timestamp and source are attached.</div><div><b>Exclusive or shared</b>Own the lead outright, or share it with up to 3 agents for less.</div><div><b>Your territory</b>Filter by licensed state and ZIP code, with a daily cap you control.</div><div><b>Fair returns</b>Bad numbers and duplicates are credited back automatically.</div></div>'+
 '<div class="steps"><span><i>1</i>Create an account</span><span><i>2</i>Verify your license</span><span><i>3</i>Set an order</span></div></div>'+
 '<div class="box auth"><h2>'+(su?'Become a buyer':'Buyer log in')+'</h2><p class="muted small" style="margin:0 0 4px">'+(su?'Takes about a minute. We verify every buyer before leads flow.':'Log in to see your leads and orders.')+'</p>'+
 (su?'<label>Your name</label><input id="an" autocomplete="name"><label>Business name</label><input id="ab" autocomplete="organization">':'')+
 '<label>Email</label><input id="ae" type="email" autocomplete="email"><label>Password</label><input id="ap" type="password" autocomplete="'+(su?'new-password':'current-password')+'">'+
 '<button class="btn primary" style="width:100%;margin-top:18px" id="ago">'+(su?'Create buyer account':'Log in')+'</button><div class="err" id="aerr">'+esc(msg||'')+'</div>'+
 '<p class="small" style="text-align:center;margin-bottom:0">'+(su?'Already a buyer? <a href="#" id="asw">Log in</a>':'New here? <a href="#" id="asw">Create a buyer account</a>')+'</p></div></div>';
 $('asw').onclick=e=>{e.preventDefault();authView(su?'login':'signup')};
 $('ago').onclick=async()=>{const b={email:$('ae').value,password:$('ap').value};if(su){b.name=$('an').value;b.team_name=$('ab').value}
  try{const r=await fetch('/api/auth/'+(su?'signup':'login'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});const j=await r.json();if(!r.ok)throw new Error(j.error);setToken(j.token);boot()}catch(x){$('aerr').textContent=x.message}}}

async function boot(){if(!TOKEN)return authView('signup');
 try{const m=await fetch('/api/auth/me',{headers:{authorization:'Bearer '+TOKEN}});if(!m.ok){setToken('');return authView('login')}const me=await m.json();if(me.guest)return authView('signup','You are using a guest account. Create a buyer account to buy leads.');
 ME=await api('/api/buyer/me')}catch(e){if(e.message!=='auth')$('main').innerHTML='<p class="err">'+esc(e.message)+'</p>';return}
 $('who').innerHTML='<span class="chipme"><i>'+esc(ini(ME.name))+'</i><span class="nm">'+esc(ME.name)+' · </span><a href="#" id="lo">Log out</a></span>';$('lo').onclick=e=>{e.preventDefault();fetch('/api/auth/logout',{method:'POST',headers:{authorization:'Bearer '+TOKEN}});setToken('');authView('login')};
 if(!ME.profile)return profileView();render()}

function profileView(){const p=ME.profile||{};
 const tgt=ME.profile?$('view'):$('main');
 tgt.innerHTML='<div class="box" style="max-width:720px'+(ME.profile?'':';margin:10px auto')+'"><h2 style="margin:0 0 4px">'+(ME.profile?'Business profile':'Tell us about your agency')+'</h2><p class="muted small" style="margin:0">We verify every buyer’s insurance license before sending leads. Your business name appears on our public partners page.</p>'+
 '<label>Business / agency name</label><input id="pb" value="'+esc(p.business_name||ME.team)+'"><div class="row"><div><label>Contact name</label><input id="pc" value="'+esc(p.contact_name||ME.name)+'"></div><div><label>Phone</label><input id="pp" type="tel" value="'+esc(p.phone)+'"></div></div>'+
 '<label>Email for lead alerts</label><input id="pe" type="email" value="'+esc(p.email)+'"><div class="row"><div><label>Insurance license / NPN</label><input id="pl" value="'+esc(p.license_no)+'"></div><div><label>Licensed states</label><input id="ps" placeholder="OR, WA" value="'+esc((p.license_states||'').replace(/,/g,', '))+'"></div></div>'+
 '<label>Website (optional)</label><input id="pw" value="'+esc(p.website)+'"><button class="btn primary" style="width:100%;margin-top:18px" id="psave">Save profile</button><div class="err" id="perr"></div>'+(ME.profile?'<button class="btn ghost" style="width:100%" onclick="TAB=\\'leads\\';render()">Cancel</button>':'')+'</div>';
 $('psave').onclick=async()=>{try{await api('/api/buyer/profile',{business_name:$('pb').value,contact_name:$('pc').value,phone:$('pp').value,email:$('pe').value,license_no:$('pl').value,license_states:$('ps').value,website:$('pw').value});ME=await api('/api/buyer/me');TAB=ME.orders.length?'leads':'orders';render()}catch(x){$('perr').textContent=x.message}}}

function banner(){const st=ME.profile.status;
 if(st==='pending')return'<div class="banner w"><b>Your account is under review.</b> <span class="muted">We’re verifying your license. Set up your order now — leads start flowing as soon as you’re approved.</span></div>';
 if(st==='paused')return'<div class="banner w"><b>Lead delivery is paused.</b> <span class="muted">Contact CurrentFlo to resume.</span></div>';
 if(st==='rejected')return'<div class="banner r"><b>We couldn’t verify your license.</b> <span class="muted">Update your profile or contact CurrentFlo.</span></div>';
 if(!ME.orders.some(o=>o.active))return'<div class="banner i"><b>No active order.</b> <a href="#" onclick="TAB=\\'orders\\';render();return false">Open the marketplace</a> to start getting leads.</div>';return''}

function kpis(){const b=ME.bill||{},act=ME.orders.filter(o=>o.active).length;
 return '<div class="stat"><div><span>Leads today</span><b>'+(b.today||0)+'</b></div><div><span>Spend this month</span><b>'+money(b.month)+'</b></div><div><span>Active orders</span><b>'+act+'</b></div><div><span>All-time leads</span><b>'+(b.leads||0)+'</b></div></div>'}

async function render(){const tabs=[['leads','My leads'],['orders','Marketplace'],['billing','Billing'],['profile','Profile']];if(ME.admin)tabs.push(['admin','Admin']);
 $('main').innerHTML='<div class="sec"><div><div class="small muted">'+esc(ME.profile.business_name||ME.team||'')+'</div><h2>'+(TAB==='orders'?'Lead marketplace':TAB==='billing'?'Billing':TAB==='profile'?'Profile':TAB==='admin'?'Admin':'My leads')+'</h2></div></div>'+banner()+(TAB==='leads'||TAB==='orders'?kpis():'')+'<div class="tabs">'+tabs.map(t=>'<button class="'+(TAB===t[0]?'on':'')+'" data-t="'+t[0]+'">'+t[1]+'</button>').join('')+'</div><div id="view"></div>';
 document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{TAB=b.dataset.t;render()});
 try{if(TAB==='leads')await leadsView();else if(TAB==='orders')ordersView();else if(TAB==='billing')billingView();else if(TAB==='profile')profileView();else if(TAB==='admin')await adminView()}catch(e){if(e.message!=='auth')$('view').innerHTML='<p class="err">'+esc(e.message)+'</p>'}}

const BS={new:'New',contacted:'Contacted',quoted:'Quoted',applied:'Applied',sold:'Sold',dead:'Dead'};
async function leadsView(){LEADS=(await api('/api/buyer/leads')).leads;
 if(!LEADS.length){$('view').innerHTML='<div class="box" style="text-align:center;padding:34px 20px"><div style="font-size:30px">📭</div><h3 style="margin:8px 0 4px;font-family:Space Grotesk,Inter">No leads yet</h3><p class="muted small" style="margin:0 auto 14px;max-width:420px">New quote requests that match your order appear here the moment they come in.</p><button class="btn primary" onclick="TAB=\\'orders\\';render()">Browse the marketplace</button></div>';return}
 $('view').innerHTML=LEADS.map(leadCard).join('');leadsBind()}
function leadsBind(){document.querySelectorAll('.lead').forEach(e=>e.onclick=ev=>{if(ev.target.closest('a,button,select,textarea,input,details'))return;OPEN=OPEN===+e.dataset.id?null:+e.dataset.id;$('view').innerHTML=LEADS.map(leadCard).join('');leadsBind()})}
function leadCard(l){const open=OPEN===l.sale_id,ph=String(l.phone||'').replace(/[^\\d+]/g,'');
 const rs=l.status==='return_requested'?'<span class="pill warn">Return pending</span>':l.status==='returned'?'<span class="pill bad">Returned · credited</span>':l.status==='return_denied'?'<span class="pill">Return denied</span>':'';
 const age=Date.now()-new Date(l.sold_at.replace(' ','T')+'Z'),fresh=age<ME.return_hours*3600e3,isNew=age<3600e3&&l.buyer_status==='new';
 let h='<div class="box lead" data-id="'+l.sale_id+'"><div class="lhead"><div class="av">'+esc(ini(l.first_name+' '+l.last_name))+'</div><div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><h3>'+esc(l.first_name+' '+l.last_name)+'</h3><div class="small muted">'+esc([l.city,l.state].filter(Boolean).join(', '))+' '+esc(l.zip)+' · '+fmt(l.sold_at)+'</div></div><div style="text-align:right;white-space:nowrap">'+(isNew?'<span class="pill new">New</span> ':'')+'<span class="pill '+(l.exclusive?'ex':'')+'">'+(l.exclusive?'Exclusive':'Shared')+'</span><div class="small muted" style="margin-top:4px">'+BS[l.buyer_status]+'</div></div></div>'+
 '<div class="small" style="margin-top:8px">'+esc(l.policy_type)+' · '+esc(l.face_amount)+(l.age?' · Age '+esc(l.age):'')+' '+rs+'</div></div></div>';
 if(open){h+='<div class="acts"><a class="btn primary" href="tel:'+esc(ph)+'">Call</a><a class="btn ghost" href="sms:'+esc(ph)+'">Text</a><a class="btn ghost" href="mailto:'+esc(l.email)+'">Email</a></div>'+
 '<div class="kv"><b>Phone</b><span>'+esc(l.phone)+'</span><b>Email</b><span>'+esc(l.email)+'</span>'+(l.street?'<b>Address</b><span>'+esc(l.street)+', '+esc(l.city)+'</span>':'')+'<b>Coverage</b><span>'+esc(l.face_amount)+' '+esc(l.policy_type)+'</span>'+(l.gender?'<b>Gender</b><span>'+esc(l.gender)+'</span>':'')+'<b>Tobacco</b><span>'+esc(l.tobacco||'—')+'</span>'+(l.height?'<b>Height/weight</b><span>'+esc(l.height)+' · '+esc(l.weight)+'</span>':'')+(l.health?'<b>Health</b><span>'+esc(l.health)+'</span>':'')+'<b>Best time</b><span>'+esc(l.best_time||'Any')+'</span><b>Price</b><span>'+money(l.price_cents)+'</span></div>'+
 '<label>Status</label><select onchange="upd('+l.sale_id+',{buyer_status:this.value})">'+Object.entries(BS).map(([k,v])=>'<option value="'+k+'"'+(k===l.buyer_status?' selected':'')+'>'+v+'</option>').join('')+'</select>'+
 '<label>Notes</label><textarea onchange="upd('+l.sale_id+',{buyer_notes:this.value})">'+esc(l.buyer_notes)+'</textarea>'+
 '<details style="margin-top:12px"><summary>Consent record</summary><p class="small">Submitted '+esc(l.created_at)+' UTC from '+esc(l.source)+(l.ip?' · IP '+esc(l.ip):'')+'</p><p class="small muted">“'+esc(l.consent_text)+'”</p></details>'+
 (l.status==='delivered'&&fresh?'<button class="btn ghost" id="rb'+l.sale_id+'" style="width:100%;margin-top:12px" onclick="retLead('+l.sale_id+')">Request a return</button>':'')}
 return h+'</div>'}
async function upd(id,b){try{await api('/api/buyer/lead',Object.assign({sale_id:id},b));const l=LEADS.find(x=>x.sale_id===id);Object.assign(l,b);toast('Saved')}catch(e){toast(e.message)}}
async function retLead(id){const box=document.querySelector('.lead[data-id="'+id+'"]');box.insertAdjacentHTML('beforeend','<div id="rf"><label>Why are you returning this lead?</label><select id="rr">'+ME.reasons.map(r=>'<option>'+esc(r)+'</option>').join('')+'</select><label>Details (optional)</label><input id="rn"><button class="btn primary" style="width:100%;margin-top:10px" id="rgo">Submit return</button></div>');
 $('rb'+id).remove();
 $('rgo').onclick=async()=>{try{await api('/api/buyer/return',{sale_id:id,reason:$('rr').value,note:$('rn').value});toast('Return requested');leadsView()}catch(e){toast(e.message)}}}

function ordersView(){const pr=ME.prices.insurance,lic=(ME.profile.license_states||'').replace(/,/g,', ');
 let h='<div class="cat"><div class="prod live"><div style="display:flex;justify-content:space-between;align-items:center"><div class="ic">🛡️</div><span class="pill ok">Available</span></div><h3>Life insurance quote requests</h3><ul><li>Term, whole life, final expense, mortgage protection, IUL</li><li>Consent record attached to every lead</li><li>Delivered in real time to your portal</li></ul><div class="from">from <b>'+money(Math.min(pr.shared,pr.exclusive))+'</b> / lead</div><a class="btn primary" href="#order" style="text-align:center">Set up an order</a></div>'+
 [['☀️','Solar homeowner appointments','Homeowners in your service area who asked for a solar savings estimate.'],['🏠','Roofing &amp; storm damage','Homeowners requesting roof inspections and replacement quotes.'],['🏦','Mortgage &amp; refinance','Buyers and homeowners asking about purchase or refinance options.']].map(x=>'<div class="prod soon"><div style="display:flex;justify-content:space-between;align-items:center"><div class="ic">'+x[0]+'</div><span class="pill">Coming soon</span></div><h3>'+x[1]+'</h3><p class="small muted" style="margin:0">'+x[2]+'</p></div>').join('')+'</div>';
 h+='<div class="box" id="order"><h2 style="margin:0 0 4px">New life insurance order</h2><p class="muted small" style="margin:0">Every lead is a real person who filled out our form and agreed to be contacted.</p>'+
 '<label>Lead type</label><div class="choice"><label class="on" id="cEx"><input type="radio" name="ex" value="1" checked><strong>Exclusive</strong><span class="price">'+money(pr.exclusive)+'</span><span class="small muted"> / lead</span><div class="small muted">Only you get it.</div></label>'+
 '<label id="cSh"><input type="radio" name="ex" value="0"><strong>Shared</strong><span class="price">'+money(pr.shared)+'</span><span class="small muted"> / lead</span><div class="small muted">Up to 3 agents get it.</div></label></div>'+
 '<div class="row"><div><label>States</label><input id="os" placeholder="'+esc(lic)+'" value="'+esc(lic)+'"><div class="small muted" style="margin-top:4px">Only states you’re licensed in.</div></div><div><label>Max leads per day</label><input id="oc" type="number" min="1" max="100" value="5"></div></div>'+
 '<label>ZIP codes (optional)</label><textarea id="oz" placeholder="Leave blank for the whole state, or list ZIPs: 97038, 97013"></textarea>'+
 '<button class="btn primary" style="width:100%;margin-top:18px" id="ogo">Start order</button><div class="err" id="oerr"></div></div>';
 if(ME.orders.length)h+='<div class="sec" style="margin-top:20px"><h2 style="font-size:18px">Your orders</h2></div>'+ME.orders.map(o=>'<div class="box"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><span class="pill '+(o.exclusive?'ex':'')+'">'+(o.exclusive?'Exclusive':'Shared')+'</span> <b>'+money(o.price_cents)+'</b>/lead · up to '+o.daily_cap+'/day</div><span class="pill '+(o.active?'ok':'')+'">'+(o.active?'Active':'Paused')+'</span></div>'+
 '<div class="small muted" style="margin-top:8px">States: '+esc((o.states||'All licensed').replace(/,/g,', '))+(o.zips?' · '+o.zips.split(',').length+' ZIPs':'')+'</div><button class="btn ghost" style="margin-top:10px" onclick="toggleOrder('+o.id+','+(o.active?0:1)+')">'+(o.active?'Pause':'Resume')+'</button></div>').join('');
 $('view').innerHTML=h;
 document.querySelectorAll('input[name=ex]').forEach(r=>r.onchange=()=>{$('cEx').classList.toggle('on',$('cEx').querySelector('input').checked);$('cSh').classList.toggle('on',$('cSh').querySelector('input').checked)});
 $('ogo').onclick=async()=>{try{await api('/api/buyer/order',{exclusive:$('cEx').querySelector('input').checked,states:$('os').value,zips:$('oz').value,daily_cap:+$('oc').value});ME=await api('/api/buyer/me');toast('Order started');TAB='leads';render()}catch(e){$('oerr').textContent=e.message}}}
async function toggleOrder(id,on){try{await api('/api/buyer/order',{id,active:!!on});ME=await api('/api/buyer/me');render()}catch(e){toast(e.message)}}

function billingView(){const b=ME.bill||{};
 $('view').innerHTML='<div class="stat"><div><span>Leads today</span><b>'+(b.today||0)+'</b></div><div><span>This month</span><b>'+money(b.month)+'</b></div><div><span>All-time leads</span><b>'+(b.leads||0)+'</b></div><div><span>All-time total</span><b>'+money(b.owed)+'</b></div></div>'+
 '<div class="box"><b>How billing works</b><p class="small muted" style="margin:6px 0 0">You’re charged only for leads delivered to you. Returned leads that we approve are credited automatically. Request a return within '+ME.return_hours+' hours for: '+ME.reasons.map(esc).join('; ')+'. CurrentFlo invoices your balance.</p></div>'}

async function adminView(){const d=await api('/api/buyer/admin'),t=d.totals;
 let h='<div class="stat"><div><span>Revenue this month</span><b>'+money(t.month)+'</b></div><div><span>All-time revenue</span><b>'+money(t.revenue)+'</b></div><div><span>Leads sold</span><b>'+t.sold+'</b></div><div><span>Unsold, shareable</span><b>'+t.unsold+'</b></div></div>'+
 '<div class="box"><b>Route unsold leads</b><p class="small muted" style="margin:6px 0 10px">Sends shareable leads from the last 30 days to buyers with open capacity. New leads route automatically.</p><button class="btn primary" id="route">Route now</button> <a class="btn ghost" href="/leads">All leads</a></div>';
 h+='<h3>Lead sources · 90 days</h3>'+(d.sources&&d.sources.length?'<div class="box">'+d.sources.map(x=>'<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)"><span class="small">'+esc(x[0])+'</span><b>'+x[1]+'</b></div>').join('')+'<p class="small muted" style="margin:10px 0 0">SEO pages live at <a href="/quotes">currentflo.com/quotes</a>. Submit <a href="/sitemap.xml">sitemap.xml</a> to Google Search Console.</p></div>':'<p class="muted small">No leads yet. SEO pages are live at <a href="/quotes">/quotes</a>.</p>');
 h+='<h3>Return requests</h3>'+(d.returns.length?d.returns.map(r=>'<div class="box"><b>'+esc(r.business_name)+'</b> · '+esc(r.first_name+' '+r.last_name)+' · '+money(r.price_cents)+'<div class="small muted">'+esc(r.phone)+' · '+esc(r.email)+'</div><div class="small" style="margin:6px 0">'+esc(r.return_reason)+'</div><button class="btn primary" onclick="adm(\\'return\\',{id:'+r.id+',approve:true})">Approve credit</button> <button class="btn ghost" onclick="adm(\\'return\\',{id:'+r.id+',approve:false})">Deny</button></div>').join(''):'<p class="muted small">None right now.</p>');
 h+='<h3>Buyers</h3>'+(d.buyers.length?d.buyers.map(b=>'<div class="box"><div style="display:flex;justify-content:space-between;gap:10px"><b>'+esc(b.business_name)+'</b><span class="pill '+({approved:'ok',pending:'warn',rejected:'bad'}[b.status]||'')+'">'+esc(b.status)+'</span></div>'+
  '<div class="small muted">'+esc(b.contact_name)+' · '+esc(b.phone)+' · '+esc(b.email)+'</div><div class="small">License '+esc(b.license_no)+' · '+esc((b.license_states||'').replace(/,/g,', '))+'</div><div class="small muted">'+b.leads+' leads · '+money(b.owed)+' owed · '+b.active_orders+' active orders</div>'+
  '<div class="acts">'+(b.status!=='approved'?'<button class="btn primary" onclick="adm(\\'buyer\\',{team_id:'+b.team_id+',status:\\'approved\\'})">Approve</button>':'<button class="btn ghost" onclick="adm(\\'buyer\\',{team_id:'+b.team_id+',status:\\'paused\\'})">Pause</button>')+(b.status==='pending'?'<button class="btn ghost" onclick="adm(\\'buyer\\',{team_id:'+b.team_id+',status:\\'rejected\\'})">Reject</button>':'')+'</div></div>').join(''):'<p class="muted small">No buyers yet. Send agents to currentflo.com/buyers.</p>');
 $('view').innerHTML=h;$('route').onclick=async()=>{try{const r=await api('/api/buyer/admin/route',{});toast('Sent '+r.sent+' of '+r.checked+' leads');render()}catch(e){toast(e.message)}}}
async function adm(k,b){try{await api('/api/buyer/admin/'+k,b);toast('Done');render()}catch(e){toast(e.message)}}
boot();
</script></body></html>`;

const CRM = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>CurrentFlo CRM</title><meta name="theme-color" content="#06122B">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='64' y2='64' gradientUnits='userSpaceOnUse'%3E%3Cstop offset='0' stop-color='%230138A1'/%3E%3Cstop offset='1' stop-color='%2300FFEC'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M47 19H29a13 13 0 0 0 0 26' fill='none' stroke='%23fff' stroke-width='6' stroke-linecap='round'/%3E%3Cpath d='M29 32h13' fill='none' stroke='%23fff' stroke-width='6' stroke-linecap='round'/%3E%3C/svg%3E">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<style>
:root{--deep:#040B1F;--night:#0A1B3D;--panel:rgba(255,255,255,.035);--turq:#00FFEC;--blue2:#2E6BFF;--txt:#EAF2FF;--mut:#8FA3C7;--line:rgba(255,255,255,.09);--grad:linear-gradient(135deg,#0138A1,#00C8E0 60%,#00FFEC)}
*{box-sizing:border-box}html,body{margin:0;min-height:100%;font-family:Inter,system-ui,sans-serif;color:var(--txt);background:var(--deep)}
body:before{content:'';position:fixed;inset:0;z-index:-1;background:radial-gradient(50% 40% at 90% 0,rgba(0,255,236,.12),transparent 70%),radial-gradient(40% 50% at 0 60%,rgba(1,56,161,.35),transparent 70%),var(--deep)}
button{font:inherit;color:inherit;cursor:pointer}a{color:var(--turq)}h1,h2,h3{font-family:'Space Grotesk',Inter,sans-serif;letter-spacing:-.015em}
.shell{display:grid;grid-template-columns:232px 1fr;min-height:100vh}
aside{position:sticky;top:0;height:100vh;padding:20px 14px;border-right:1px solid var(--line);background:rgba(6,18,43,.7);backdrop-filter:blur(12px);display:flex;flex-direction:column;gap:4px}
.brand{display:flex;align-items:center;gap:10px;font:700 20px 'Space Grotesk';padding:0 8px 18px;text-decoration:none;color:#fff}.brand svg{width:32px;height:32px}
.brand small{font:700 10px Inter;letter-spacing:.14em;color:var(--turq);border:1px solid rgba(0,255,236,.35);padding:2px 6px;border-radius:999px}
.nav button{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;padding:11px 12px;border-radius:12px;color:#B7C5E0;font-weight:600;font-size:14px;text-align:left}.nav button svg{width:19px;height:19px}
.nav button.on{background:rgba(0,255,236,.1);color:var(--turq);box-shadow:inset 0 0 0 1px rgba(0,255,236,.3)}.nav .ct{margin-left:auto;font-size:11px;background:rgba(255,255,255,.08);padding:2px 7px;border-radius:999px}
.side-foot{margin-top:auto;font-size:12px;color:var(--mut);padding:8px}.side-foot a{display:block;margin:6px 0;color:#B7C5E0;text-decoration:none}
main{padding:22px 26px 90px;min-width:0}
.top{display:flex;gap:12px;align-items:center;margin-bottom:20px;flex-wrap:wrap}.top h1{margin:0;font-size:28px;flex:1}
.search{flex:1;max-width:420px;min-width:180px;padding:11px 14px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.05);color:var(--txt);font:inherit;font-size:15px}
.btn{display:inline-flex;align-items:center;gap:8px;padding:11px 16px;border-radius:12px;border:0;background:var(--grad);color:#fff;font-weight:700;font-size:14px;text-decoration:none;box-shadow:0 8px 22px rgba(0,180,220,.22)}.btn.ghost{background:rgba(255,255,255,.06);box-shadow:none;border:1px solid var(--line)}.btn.red{background:rgba(214,69,69,.15);color:#FF8A8A;box-shadow:none;border:1px solid rgba(214,69,69,.4)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:18px}
.kpi{padding:16px;border-radius:18px;background:var(--panel);border:1px solid var(--line);cursor:pointer}.kpi b{display:block;font:700 30px 'Space Grotesk'}.kpi span{font-size:12px;color:var(--mut);letter-spacing:.04em}.kpi.hi{background:var(--grad);border:0}.kpi.hi span{color:#E6FFFD}.kpi.warn b{color:#F59E0B}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}.card{padding:18px;border-radius:18px;background:var(--panel);border:1px solid var(--line);min-width:0}.card h3{margin:0 0 12px;font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);font-family:Inter;font-weight:700}
.li{display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--line);cursor:pointer}.li:first-of-type{border-top:0}.li .t{flex:1;min-width:0}.li b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.li small{color:var(--mut);font-size:12px}
.av{width:36px;height:36px;border-radius:11px;background:var(--grad);display:grid;place-items:center;font:700 13px 'Space Grotesk';color:#fff;flex:none}
.funnel{display:flex;gap:8px;align-items:flex-end;height:140px;margin-top:6px}.funnel div{flex:1;border-radius:10px 10px 4px 4px;background:var(--grad);position:relative;min-height:6px}.funnel span{position:absolute;top:-22px;left:0;right:0;text-align:center;font:700 14px 'Space Grotesk'}.flab{display:flex;gap:8px;margin-top:8px}.flab span{flex:1;text-align:center;font-size:11px;color:var(--mut)}
table{width:100%;border-collapse:collapse;font-size:14px}th{text-align:left;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);padding:10px 12px;border-bottom:1px solid var(--line);cursor:pointer;white-space:nowrap;user-select:none}td{padding:12px;border-bottom:1px solid var(--line);vertical-align:middle}tr.r{cursor:pointer}tr.r:hover td{background:rgba(0,255,236,.04)}
.tbl{border-radius:18px;border:1px solid var(--line);background:var(--panel);overflow:auto}
.pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(255,255,255,.06);white-space:nowrap}.pill i{width:8px;height:8px;border-radius:50%}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}.chip{border:1px solid var(--line);background:rgba(255,255,255,.04);border-radius:999px;padding:7px 12px 7px 9px;display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600}.chip i{width:10px;height:10px;border-radius:50%}.chip.on{background:#fff;color:#0B1220;border-color:#fff}
.kan{display:grid;grid-template-columns:repeat(4,minmax(240px,1fr));gap:12px;overflow-x:auto;padding-bottom:10px}
.col{border-radius:18px;background:rgba(255,255,255,.025);border:1px solid var(--line);padding:12px;min-height:300px}.col.drop{border-color:var(--turq);box-shadow:0 0 0 1px var(--turq) inset}
.col h4{margin:0 0 10px;display:flex;align-items:center;gap:8px;font-size:13px;letter-spacing:.06em;text-transform:uppercase}.col h4 i{width:10px;height:10px;border-radius:50%}.col h4 span{margin-left:auto;color:var(--mut);font-size:12px}
.kc{padding:12px;border-radius:14px;background:rgba(10,27,61,.9);border:1px solid var(--line);margin-bottom:8px;cursor:grab}.kc:hover{border-color:rgba(0,255,236,.4)}.kc b{display:block;font-size:14px}.kc small{display:block;color:var(--mut);font-size:12px;margin-top:3px}
.drawer{position:fixed;top:0;right:0;bottom:0;width:min(520px,100%);background:rgba(8,20,46,.98);backdrop-filter:blur(16px);border-left:1px solid var(--line);z-index:50;transform:translateX(105%);transition:transform .25s;overflow:auto;box-shadow:-20px 0 60px rgba(0,0,0,.5)}.drawer.on{transform:none}
.dh{padding:20px;border-bottom:1px solid var(--line);display:flex;gap:14px;align-items:center;position:sticky;top:0;background:rgba(8,20,46,.98);z-index:2}.dh .av{width:52px;height:52px;border-radius:16px;font-size:18px}.dh h2{margin:0;font-size:21px}.dh small{color:var(--mut)}
.x{width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.08);margin-left:auto;flex:none}
.acts{display:flex;gap:8px;padding:14px 20px}.acts a,.acts button{flex:1;height:52px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.05);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:var(--txt);text-decoration:none;font-size:11px;font-weight:600}.acts svg{width:19px;height:19px;color:var(--turq)}
.sec{padding:6px 20px 16px}.sec h3{margin:10px 0;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--turq);font-family:Inter}
label{display:block;font-size:12px;font-weight:600;color:var(--mut);margin:10px 0 5px}input,select,textarea{width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.05);color:var(--txt);font:inherit;font-size:15px}select option{color:#0B1220}textarea{min-height:76px}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.row3{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px}
.kinds{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.kinds button{border:1px solid var(--line);background:rgba(255,255,255,.04);border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700}.kinds button.on{background:rgba(0,255,236,.15);border-color:var(--turq);color:var(--turq)}
.tl{position:relative;padding-left:22px}.tl:before{content:'';position:absolute;left:7px;top:4px;bottom:4px;width:2px;background:var(--line)}.ev{position:relative;padding:8px 0}.ev:before{content:'';position:absolute;left:-19px;top:13px;width:10px;height:10px;border-radius:50%;background:var(--turq);box-shadow:0 0 8px var(--turq)}.ev b{font-size:13px}.ev small{display:block;color:var(--mut);font-size:12px}.ev p{margin:4px 0 0;font-size:14px;color:#C9D6EE}
.ichips{display:flex;flex-wrap:wrap;gap:6px}.ichip{border:1px solid var(--line);background:rgba(255,255,255,.04);border-radius:999px;padding:6px 10px;font-size:12px;font-weight:600}.ichip.on{background:rgba(0,255,236,.15);border-color:var(--turq);color:var(--turq)}
.modal{position:fixed;inset:0;z-index:60;background:rgba(3,8,20,.65);display:none;align-items:center;justify-content:center;padding:16px}.modal.on{display:flex}.modal>div{width:min(520px,100%);max-height:90vh;overflow:auto;background:var(--night);border:1px solid var(--line);border-radius:20px;padding:22px}.modal h3{margin:0 0 6px}
.empty{padding:34px;text-align:center;color:var(--mut);line-height:1.6}.muted{color:var(--mut)}.small{font-size:12px}
.toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:#fff;color:#0B1220;padding:11px 16px;border-radius:12px;font-weight:600;font-size:14px;z-index:90;display:none;box-shadow:0 10px 30px rgba(0,0,0,.4)}
.auth{max-width:420px;margin:8vh auto;padding:28px;border-radius:22px;background:rgba(10,27,61,.85);border:1px solid rgba(0,255,236,.22);box-shadow:0 30px 80px rgba(0,0,0,.5)}.auth .btn{width:100%;justify-content:center;margin-top:14px}
.bnav{display:none}
@media(max-width:900px){.shell{grid-template-columns:1fr}aside{display:none}.grid2{grid-template-columns:1fr}main{padding:16px 14px 96px}.bnav{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:40;background:rgba(6,18,43,.97);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}.bnav button{flex:1;border:0;background:none;padding:10px 0 12px;font-size:10.5px;font-weight:600;color:#5E7299;display:flex;flex-direction:column;align-items:center;gap:4px}.bnav button.on{color:var(--turq)}.bnav svg{width:21px;height:21px}.hide-m{display:none}.kan{grid-template-columns:repeat(4,82%)}}
</style></head><body>
<div id="root"></div><div class="drawer" id="drawer"></div><div class="modal" id="modal"><div id="mbody"></div></div><div class="toast" id="toast"></div>
<script>
const D={LEAD:['Lead','#10B981'],APPT:['Appointment','#2E6BFF'],CB:['Follow Up','#00FFEC'],SOLD:['Customer','#A78BFA'],DNS:['Do Not Contact','#D64545'],NH:['No Answer','#64748B'],NI:['Not Interested','#F59E0B'],U:['Unqualified','#475569']};
const STAGES=['LEAD','APPT','CB','SOLD'],STATUSES=['LEAD','APPT','CB','SOLD','DNS'];
const KINDS={CALL:'Call',TEXT:'Text',EMAIL:'Email',NOTE:'Note',MEET:'Meeting'};
const INTERESTS=['Life insurance','Solar','Roofing','Home security','HVAC','Windows','Pest control','Internet / TV','Real estate','Mortgage / refi'];
const IC={dash:'<path d="M4 13h6V4H4zM14 20h6V11h-6zM4 20h6v-4H4zM14 4v4h6V4z"/>',people:'<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3.5-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 8M22 21c0-3-1.5-5-4-5.7"/>',pipe:'<path d="M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',inbox:'<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>',phone:'<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',text:'<path d="M4 4h16v12H8l-4 4z"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',map:'<path d="M12 22s7-7.5 7-13a7 7 0 0 0-14 0c0 5.5 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/>'};
IC.plug='<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>';IC.spark='<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>';
const NOVION_URL='https://app.novionai.currentflo.com';
const ASKS=[['Draft a follow-up text','Draft a short, friendly follow-up text message to this contact.'],['Next best step','What is the next best step with this contact, and why?'],['Summarize','Summarize this contact and where things stand in 3 short bullet points.'],['Call opener','Write a short, natural opener for my next call with this contact.']];
const svg=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+IC[k]+'</svg>';
const LOGO='<svg viewBox="0 0 64 64"><defs><linearGradient id="lg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0138A1"/><stop offset="1" stop-color="#00FFEC"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#lg)"/><path d="M47 19H29a13 13 0 0 0 0 26" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M29 32h13" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>';
const $=i=>document.getElementById(i),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let TOKEN='';try{TOKEN=localStorage.getItem('cf_token')||''}catch(e){}
let NOV={},KEYS=null,NEWKEY='',ANS='';
let ME={},VIEW='dash',C=[],SUM=null,INBOX=[],Q='',FST='',SORT=['updated_at',-1],CUR=null,KIND='CALL';
function toast(t){const e=$('toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',2400)}
function setToken(t){TOKEN=t;try{t?localStorage.setItem('cf_token',t):localStorage.removeItem('cf_token')}catch(e){}}
async function api(p,body){const o={headers:{'content-type':'application/json','authorization':'Bearer '+TOKEN}};if(body!==undefined){o.method='POST';o.body=JSON.stringify(body)}const r=await fetch(p,o);const j=await r.json().catch(()=>({}));if(r.status===401){setToken('');authView('login','Please log in.');throw new Error('auth')}if(!r.ok)throw new Error(j.error||'Something went wrong');return j}
const nm=c=>[c.first_name,c.last_name].filter(Boolean).join(' ')||c.owner_raw||c.address||'Unnamed';
const ini=c=>{const n=nm(c).split(' ').filter(Boolean);return((n[0]||'?')[0]+(n.length>1?n[n.length-1][0]:'')).toUpperCase()};
const fdt=s=>{if(!s)return'';const d=new Date(s.indexOf('T')>0?s:s.replace(' ','T')+'Z');return isNaN(d)?s:d.toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})};
const pill=k=>{const c=D[k];return c?'<span class="pill"><i style="background:'+c[1]+'"></i>'+c[0]+'</span>':'<span class="pill muted">No status</span>'};
const ints=c=>{try{return JSON.parse(c.interests||'[]')}catch(e){return[]}};
/* ---------- auth ---------- */
function authView(mode,msg){$('drawer').classList.remove('on');const su=mode==='signup';
 $('root').innerHTML='<div class="auth"><div class="brand" style="padding:0 0 10px">'+LOGO+'CurrentFlo <small>CRM</small></div><h2 style="margin:6px 0 4px">'+(su?'Create your account':'Log in to your CRM')+'</h2><p class="muted small" style="margin:0 0 6px">Same login as the CurrentFlo App. Your map pins, leads and statuses sync here.</p>'+
 (su?'<label>Your name</label><input id="an" autocomplete="name"><label>Team code (optional)</label><input id="ac" autocapitalize="off">':'')+'<label>Email</label><input id="ae" type="email" autocomplete="email"><label>Password</label><input id="ap" type="password" autocomplete="'+(su?'new-password':'current-password')+'">'+
 '<button class="btn" id="ago">'+(su?'Create account':'Log in')+'</button><button class="btn ghost" id="agu">Continue as guest</button><p class="small" id="aerr" style="color:#FF8A8A;min-height:16px">'+esc(msg||'')+'</p><p class="small muted" style="text-align:center">'+(su?'Have an account? <a href="#" id="asw">Log in</a>':'New to CurrentFlo? <a href="#" id="asw">Sign up</a>')+'</p></div>';
 $('asw').onclick=e=>{e.preventDefault();authView(su?'login':'signup')};
 const call=async(path,b)=>{try{const h={'content-type':'application/json'};if(TOKEN&&ME.guest)h.authorization='Bearer '+TOKEN;const r=await fetch(path,{method:'POST',headers:h,body:JSON.stringify(b)});const j=await r.json();if(!r.ok)throw new Error(j.error);setToken(j.token);boot()}catch(x){$('aerr').textContent=x.message}};
 $('ago').onclick=()=>{const b={email:$('ae').value,password:$('ap').value};if(su){b.name=$('an').value;b.team_code=$('ac').value}call('/api/auth/'+(su?'signup':'login'),b)};
 $('agu').onclick=()=>call('/api/auth/guest',{});
 document.querySelectorAll('.auth input').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter')$('ago').click()})}
async function boot(){if(!TOKEN)return authView('login');try{const r=await fetch('/api/auth/me',{headers:{authorization:'Bearer '+TOKEN}});if(!r.ok)throw 0;ME=await r.json()}catch(e){setToken('');return authView('login')}shell();await load();await novionReturn();render()}
async function load(){try{const [a,b,c,n]=await Promise.all([api('/api/app/crm/contacts'),api('/api/app/crm/summary'),api('/api/app/crm/inbox'),api('/api/app/crm/novion').catch(()=>({}))]);C=a.contacts;SUM=b;INBOX=c.leads;NOV=n}catch(e){if(e.message!=='auth')toast(e.message)}}
async function novionReturn(){const m=location.hash.match(/novion=([a-f0-9]{48})/);if(!m)return;history.replaceState(null,'',location.pathname);VIEW='connect';try{const r=await api('/api/app/crm/novion/connect',{code:m[1]});toast('Novion connected'+(r.tools?' · '+r.tools+' CRM tools':''));NOV=await api('/api/app/crm/novion');KEYS=null}catch(x){toast(x.message)}}
/* ---------- shell ---------- */
const NAV=[['dash','Dashboard','dash'],['contacts','Contacts','people'],['pipe','Pipeline','pipe'],['follow','Follow-ups','cal'],['inbox','Lead inbox','inbox'],['connect','Connect','plug']];
function shell(){$('root').innerHTML='<div class="shell"><aside><a class="brand" href="/">'+LOGO+'CurrentFlo <small>CRM</small></a><div class="nav" id="nav"></div><div class="side-foot"><a href="/app">Open the map app →</a><a href="/buyers">Buy leads →</a><a href="/quotes">SEO lead pages →</a><div style="margin-top:12px">'+esc(ME.guest?'Guest sandbox':ME.name)+' · <a href="#" id="lo" style="display:inline">'+(ME.guest?'Sign up':'Log out')+'</a></div></div></aside><main id="main"></main></div><nav class="bnav" id="bnav"></nav>';
 $('lo').onclick=e=>{e.preventDefault();if(ME.guest)return authView('signup');fetch('/api/auth/logout',{method:'POST',headers:{authorization:'Bearer '+TOKEN}});setToken('');authView('login')}}
function navs(){const ct={contacts:C.length,inbox:INBOX.length,follow:SUM?SUM.overdue.length+SUM.upcoming.length:0};
 const h=NAV.map(n=>'<button data-v="'+n[0]+'" class="'+(VIEW===n[0]?'on':'')+'">'+svg(n[2])+n[1]+(ct[n[0]]?'<span class="ct">'+ct[n[0]]+'</span>':'')+'</button>').join('');$('nav').innerHTML=h;
 $('bnav').innerHTML=NAV.map(n=>'<button data-v="'+n[0]+'" class="'+(VIEW===n[0]?'on':'')+'">'+svg(n[2])+n[1].split(' ')[0]+'</button>').join('');
 document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{VIEW=b.dataset.v;render()})}
function top(title,extra){return '<div class="top"><h1>'+title+'</h1>'+(extra||'')+'<button class="btn" id="addc">+ Contact</button></div>'}
function render(){navs();const m=$('main');
 if(VIEW==='connect'&&!KEYS&&NOV.can){m.innerHTML='<div class="empty">Loading…</div>';api('/api/app/crm/keys').then(k=>{KEYS=k;render()}).catch(x=>{KEYS={keys:[]};toast(x.message);render()});return}
 if(VIEW==='dash')m.innerHTML=dash();else if(VIEW==='contacts')m.innerHTML=contacts();else if(VIEW==='pipe')m.innerHTML=pipe();else if(VIEW==='follow')m.innerHTML=follow();else if(VIEW==='connect')m.innerHTML=connectV();else m.innerHTML=inbox();
 const a=$('addc');if(a)a.onclick=addContact;
 m.querySelectorAll('[data-open]').forEach(e=>e.onclick=()=>openC(+e.dataset.open));
 m.querySelectorAll('[data-go]').forEach(e=>e.onclick=()=>{VIEW=e.dataset.go;if(e.dataset.st!==undefined)FST=e.dataset.st;render()});
 if(VIEW==='contacts')wireContacts();if(VIEW==='pipe')wirePipe();if(VIEW==='inbox')wireInbox();if(VIEW==='connect')wireConnect()}
/* ---------- connect ---------- */
function connectV(){const mcp=(KEYS&&KEYS.mcp_url)||'https://currentflo.com/mcp';
 if(!NOV.can)return top('Connect')+'<div class="card empty">Create an account to connect Novion and other apps.<br><a href="#" id="csu">Sign up</a></div>';
 return top('Connect')+'<div class="card" style="margin-bottom:16px"><div style="display:flex;align-items:center;gap:12px;margin-bottom:6px"><div class="av" style="background:linear-gradient(135deg,#7DD3FC,#22D3EE)">N</div><div><h3 style="margin:0">Novion AI</h3><small class="muted">'+(NOV.connected?'Connected '+esc(fdt(NOV.connected_at))+(NOV.by?' by '+esc(NOV.by):''):'Not connected')+'</small></div></div>'+
 (NOV.connected?'<p class="small">Novion can search, add and update your contacts, log calls and follow-ups, and work your lead inbox. Open any contact and use <b>Ask Novion</b> for drafts, call openers and next steps.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="'+NOVION_URL+'" target="_blank" rel="noopener">Open Novion</a><button class="btn ghost" id="ncon">Reconnect</button><button class="btn ghost" id="ndis">Disconnect</button></div>':
 '<p class="small muted">Two-way link: Novion gets your CRM as a Pipeline, and every contact here gets an Ask Novion box. You will sign in to Novion and approve, then come right back.</p><button class="btn" id="ncon">Connect Novion</button>')+'</div>'+
 '<div class="card"><h3 style="margin-top:0">API keys &amp; MCP</h3><p class="small muted">Any MCP client (Novion Pipelines, Claude, others) can work this CRM at <code style="color:var(--turq)">'+esc(mcp)+'</code> using a key below as a Bearer token. Keys act as you; keep them private.</p>'+
 (NEWKEY?'<div class="card" style="border-color:var(--turq);margin:10px 0"><b>Copy your new key now. It will not be shown again.</b><div style="display:flex;gap:8px;margin-top:8px"><input id="nk" readonly value="'+esc(NEWKEY)+'"><button class="btn" id="nkc">Copy</button></div></div>':'')+
 '<div style="display:flex;gap:8px;margin:10px 0"><input id="klabel" placeholder="Key name, e.g. Claude"><button class="btn" id="kmk">Create key</button></div>'+
 ((KEYS&&KEYS.keys.length)?'<div class="tbl"><table><thead><tr><th>Name</th><th>Key</th><th class="hide-m">Created</th><th>Last used</th><th></th></tr></thead><tbody>'+KEYS.keys.map(k=>'<tr><td>'+esc(k.label)+'</td><td><code>'+esc(k.prefix)+'…</code></td><td class="hide-m small muted">'+esc(fdt(k.created_at))+'</td><td class="small muted">'+esc(k.last_used?fdt(k.last_used):'Never')+'</td><td><button class="btn ghost" data-rv="'+k.id+'" style="padding:6px 10px">Revoke</button></td></tr>').join('')+'</tbody></table></div>':'<p class="small muted">No keys yet.</p>')+'</div>'}
function wireConnect(){const su=$('csu');if(su)su.onclick=e=>{e.preventDefault();authView('signup')};
 const c=$('ncon');if(c)c.onclick=()=>{location.href=NOVION_URL+'/connect/currentflo'};
 const d=$('ndis');if(d)d.onclick=()=>modal('<h3>Disconnect Novion?</h3><p class="muted">Novion loses access to this CRM and Ask Novion turns off. You can reconnect any time.</p><div style="display:flex;gap:8px;margin-top:16px"><button class="btn ghost" id="mno">Cancel</button><button class="btn red" id="myes">Disconnect</button></div>',()=>{$('mno').onclick=closeModal;$('myes').onclick=async()=>{try{await api('/api/app/crm/novion/disconnect',{});closeModal();NOV=await api('/api/app/crm/novion');KEYS=null;toast('Novion disconnected');render()}catch(x){toast(x.message)}}});
 const mk=$('kmk');if(mk)mk.onclick=async()=>{try{const r=await api('/api/app/crm/keys',{label:$('klabel').value.trim()});NEWKEY=r.key;KEYS=null;render()}catch(x){toast(x.message)}};
 const nkc=$('nkc');if(nkc)nkc.onclick=()=>{navigator.clipboard.writeText(NEWKEY).then(()=>toast('Key copied'),()=>{$('nk').select()})};
 document.querySelectorAll('[data-rv]').forEach(b=>b.onclick=()=>modal('<h3>Revoke this key?</h3><p class="muted">Apps using it stop working right away.</p><div style="display:flex;gap:8px;margin-top:16px"><button class="btn ghost" id="mno">Cancel</button><button class="btn red" id="myes">Revoke</button></div>',()=>{$('mno').onclick=closeModal;$('myes').onclick=async()=>{try{await api('/api/app/crm/keys/revoke',{id:+b.dataset.rv});closeModal();NEWKEY='';KEYS=null;NOV=await api('/api/app/crm/novion');render();toast('Key revoked')}catch(x){toast(x.message)}}}))}
/* ---------- dashboard ---------- */
function dash(){const s=SUM||{counts:{},upcoming:[],overdue:[],recent:[],week:0};const n=k=>s.counts[k]||0;const mx=Math.max(1,n('LEAD')+n('APPT')+n('CB')+n('SOLD'));
 const li=x=>'<div class="li" data-open="'+x.id+'"><div class="av">'+esc(ini(x))+'</div><div class="t"><b>'+esc(nm(x))+'</b><small>'+esc(fdt(x.appt_at))+(x.address?' · '+esc(x.address):'')+'</small></div>'+pill(x.disposition)+'</div>';
 return top('Dashboard','<input class="search hide-m" placeholder="Search contacts…" onfocus="VIEW=\\'contacts\\';render();setTimeout(()=>document.getElementById(\\'cs\\').focus(),0)">')+
 '<div class="kpis"><div class="kpi hi" data-go="contacts" data-st=""><b>'+C.length+'</b><span>Contacts</span></div><div class="kpi" data-go="contacts" data-st="LEAD"><b>'+n('LEAD')+'</b><span>Open leads</span></div><div class="kpi" data-go="follow"><b>'+s.upcoming.length+'</b><span>Upcoming appointments</span></div><div class="kpi warn" data-go="follow"><b>'+s.overdue.length+'</b><span>Overdue follow-ups</span></div><div class="kpi" data-go="contacts" data-st="SOLD"><b>'+n('SOLD')+'</b><span>Customers</span></div><div class="kpi" data-go="inbox"><b>'+INBOX.length+'</b><span>New quote leads</span></div></div>'+
 '<div class="grid2"><div class="card"><h3>Pipeline</h3><div class="funnel">'+STAGES.map(k=>'<div style="height:'+Math.max(6,Math.round(130*n(k)/mx))+'px;background:'+D[k][1]+'"><span>'+n(k)+'</span></div>').join('')+'</div><div class="flab">'+STAGES.map(k=>'<span>'+D[k][0]+'</span>').join('')+'</div><p class="small muted" style="margin:14px 0 0">'+s.week+' new contacts this week · close rate '+(n('LEAD')+n('APPT')+n('CB')+n('SOLD')?Math.round(100*n('SOLD')/(n('LEAD')+n('APPT')+n('CB')+n('SOLD'))):0)+'%</p></div>'+
 '<div class="card"><h3>Next up</h3>'+(s.overdue.length||s.upcoming.length?s.overdue.slice(0,3).map(x=>li(x).replace('<small>','<small style="color:#F59E0B">Overdue · ')).join('')+s.upcoming.slice(0,5).map(li).join(''):'<div class="empty">Nothing scheduled. Set an appointment on any contact.</div>')+'</div>'+
 '<div class="card"><h3>Recent activity</h3>'+(s.recent.length?s.recent.slice(0,8).map(r=>'<div class="li" data-open="'+r.door_id+'"><div class="av" style="background:rgba(255,255,255,.08)">'+esc((KINDS[r.disposition]||(D[r.disposition]||[r.disposition])[0]).slice(0,2))+'</div><div class="t"><b>'+esc(nm(r))+'</b><small>'+esc(KINDS[r.disposition]||(D[r.disposition]||[r.disposition])[0])+(r.note?' — '+esc(r.note):'')+' · '+esc(r.rep||'')+' · '+esc(fdt(r.created_at))+'</small></div></div>').join(''):'<div class="empty">No activity yet.</div>')+'</div>'+
 '<div class="card"><h3>New quote leads</h3>'+(INBOX.length?INBOX.slice(0,5).map(l=>'<div class="li" data-go="inbox"><div class="av">'+esc(ini(l))+'</div><div class="t"><b>'+esc(nm(l))+'</b><small>'+esc(l.policy_type||'Quote')+' · '+esc([l.city,l.state].filter(Boolean).join(', '))+' · '+esc(fdt(l.created_at))+'</small></div><span class="pill" style="color:#10B981">New</span></div>').join(''):'<div class="empty">No new quote leads. Your SEO pages at <a href="/quotes">/quotes</a> feed this inbox.</div>')+'</div></div>'}
/* ---------- contacts ---------- */
function filtered(){const q=Q.toLowerCase();return C.filter(c=>(!FST||c.disposition===FST)&&(!q||[nm(c),c.phone,c.email,c.address,c.city,c.zip,c.interests].join(' ').toLowerCase().indexOf(q)>=0)).sort((a,b)=>{const k=SORT[0],x=(k==='name'?nm(a):a[k]||''),y=(k==='name'?nm(b):b[k]||'');return x<y?-SORT[1]:x>y?SORT[1]:0})}
function contacts(){const L=filtered(),hd=(k,l)=>'<th data-sort="'+k+'">'+l+(SORT[0]===k?(SORT[1]>0?' ↑':' ↓'):'')+'</th>';
 return top('Contacts','<input class="search" id="cs" placeholder="Search name, phone, email, address…" value="'+esc(Q)+'"><button class="btn ghost" id="exp">Export CSV</button>')+
 '<div class="chips"><button class="chip'+(FST?'':' on')+'" data-f="">All · '+C.length+'</button>'+STATUSES.map(k=>'<button class="chip'+(FST===k?' on':'')+'" data-f="'+k+'"><i style="background:'+D[k][1]+'"></i>'+D[k][0]+' · '+C.filter(c=>c.disposition===k).length+'</button>').join('')+'</div>'+
 (L.length?'<div class="tbl"><table><thead><tr>'+hd('name','Name')+hd('phone','Phone')+'<th class="hide-m">Email</th>'+hd('address','Address')+hd('disposition','Status')+'<th class="hide-m">Interests</th>'+hd('updated_at','Updated')+'</tr></thead><tbody>'+
 L.slice(0,500).map(c=>'<tr class="r" data-open="'+c.id+'"><td><div style="display:flex;gap:10px;align-items:center"><div class="av" style="width:30px;height:30px;font-size:11px;border-radius:9px">'+esc(ini(c))+'</div><b style="font-weight:600">'+esc(nm(c))+'</b></div></td><td>'+esc(c.phone||'—')+'</td><td class="hide-m">'+esc(c.email||'—')+'</td><td>'+esc([c.address,c.city].filter(Boolean).join(', ')||'—')+'</td><td>'+pill(c.disposition)+'</td><td class="hide-m small muted">'+esc(ints(c).join(', '))+'</td><td class="small muted">'+esc(fdt(c.updated_at))+'</td></tr>').join('')+'</tbody></table></div>'+(L.length>500?'<p class="small muted">Showing 500 of '+L.length+'. Refine your search.</p>':''):'<div class="card empty">No contacts match. Tap homes in the map app or add one here.</div>')}
function wireContacts(){const cs=$('cs');cs.oninput=()=>{clearTimeout(cs._t);cs._t=setTimeout(()=>{Q=cs.value;const p=cs.selectionStart;render();const n=$('cs');n.focus();n.setSelectionRange(p,p)},200)};
 document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{FST=b.dataset.f;render()});document.querySelectorAll('[data-sort]').forEach(t=>t.onclick=()=>{const k=t.dataset.sort;SORT=[k,SORT[0]===k?-SORT[1]:1];render()});
 $('exp').onclick=()=>{const cols=['first_name','last_name','phone','email','address','city','state','zip','disposition','interests','appt_at','source','updated_at'];const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';const NL=String.fromCharCode(10);
  const csv=cols.join(',')+NL+filtered().map(c=>cols.map(k=>q(k==='disposition'?(D[c[k]]||[''])[0]:k==='interests'?ints(c).join('; '):c[k])).join(',')).join(NL);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='currentflo-contacts.csv';a.click()}}
/* ---------- pipeline ---------- */
function pipe(){return top('Pipeline','<span class="small muted hide-m">Drag cards between stages</span>')+'<div class="kan">'+STAGES.map(k=>{const L=C.filter(c=>c.disposition===k);return '<div class="col" data-stage="'+k+'"><h4><i style="background:'+D[k][1]+'"></i>'+D[k][0]+'<span>'+L.length+'</span></h4>'+L.slice(0,200).map(c=>'<div class="kc" draggable="true" data-id="'+c.id+'" data-open="'+c.id+'"><b>'+esc(nm(c))+'</b><small>'+esc([c.address,c.city].filter(Boolean).join(', '))+'</small>'+(c.appt_at?'<small style="color:var(--turq)">'+esc(fdt(c.appt_at))+'</small>':'')+(ints(c).length?'<small>'+esc(ints(c).join(' · '))+'</small>':'')+'</div>').join('')+'</div>'}).join('')+'</div>'}
function wirePipe(){let drag=null;document.querySelectorAll('.kc').forEach(k=>{k.ondragstart=e=>{drag=+k.dataset.id;e.dataTransfer.setData('text/plain',k.dataset.id)}});
 document.querySelectorAll('.col').forEach(col=>{col.ondragover=e=>{e.preventDefault();col.classList.add('drop')};col.ondragleave=()=>col.classList.remove('drop');
  col.ondrop=async e=>{e.preventDefault();col.classList.remove('drop');const id=drag||+e.dataTransfer.getData('text/plain'),st=col.dataset.stage,c=C.find(x=>x.id===id);if(!c||c.disposition===st)return;
   c.disposition=st;render();try{await api('/api/app/door',{id,disposition:st,knock_note:'Moved in pipeline'});toast('Moved to '+D[st][0]);refresh()}catch(x){toast(x.message)}}})}
/* ---------- follow-ups ---------- */
function follow(){const s=SUM||{upcoming:[],overdue:[]};const row=(x,od)=>'<div class="li" data-open="'+x.id+'"><div class="av">'+esc(ini(x))+'</div><div class="t"><b>'+esc(nm(x))+'</b><small'+(od?' style="color:#F59E0B"':'')+'>'+esc(fdt(x.appt_at))+' · '+esc([x.address,x.city].filter(Boolean).join(', '))+(x.phone?' · '+esc(x.phone):'')+'</small></div>'+pill(x.disposition)+'</div>';
 return top('Follow-ups')+'<div class="grid2"><div class="card"><h3 style="color:#F59E0B">Overdue · '+s.overdue.length+'</h3>'+(s.overdue.length?s.overdue.map(x=>row(x,1)).join(''):'<div class="empty">You are all caught up.</div>')+'</div><div class="card"><h3>Upcoming · '+s.upcoming.length+'</h3>'+(s.upcoming.length?s.upcoming.map(x=>row(x)).join(''):'<div class="empty">No upcoming appointments or callbacks.</div>')+'</div></div>'}
/* ---------- inbox ---------- */
function inbox(){return top('Lead inbox','<span class="small muted hide-m">Opted-in quote requests ready to work</span>')+(INBOX.length?'<div class="tbl"><table><thead><tr><th>Name</th><th>Coverage</th><th>Phone</th><th class="hide-m">Email</th><th>Location</th><th>Received</th><th></th></tr></thead><tbody>'+INBOX.map(l=>'<tr><td><b style="font-weight:600">'+esc(nm(l))+'</b>'+(l.exclusive?' <span class="pill" style="font-size:10px">Exclusive</span>':'')+'</td><td>'+esc(l.policy_type||'—')+(l.face_amount?' · '+esc(l.face_amount):'')+'</td><td>'+esc(l.phone)+'</td><td class="hide-m">'+esc(l.email)+'</td><td>'+esc([l.city,l.state].filter(Boolean).join(', ')+' '+(l.zip||''))+'</td><td class="small muted">'+esc(fdt(l.created_at))+'</td><td><button class="btn" data-imp="'+l.id+'" style="padding:8px 12px">Add to CRM</button></td></tr>').join('')+'</tbody></table></div><p class="small muted">Each lead agreed to be contacted. Respect their best time to call and reply STOP requests.</p>':'<div class="card empty">No new quote leads right now.<br>Leads from <a href="/insurance">your quote form</a> and <a href="/quotes">SEO pages</a> land here'+(ME.team==='CurrentFlo'?'':' after you <a href="/buyers">buy them</a>')+'.</div>')}
function wireInbox(){document.querySelectorAll('[data-imp]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const r=await api('/api/app/crm/import',{lead_id:+b.dataset.imp});toast('Added to CRM');await refresh();openC(r.id)}catch(x){toast(x.message);b.disabled=false}})}
/* ---------- contact drawer ---------- */
async function openC(id){if(!CUR||!CUR.door||CUR.door.id!==id)ANS='';const dr=$('drawer');dr.innerHTML='<div class="empty">Loading…</div>';dr.classList.add('on');try{const r=await api('/api/app/door?id='+id);CUR=r;drawC()}catch(e){toast(e.message);dr.classList.remove('on')}}
function drawC(){const c=CUR.door,ph=String(c.phone||'').replace(/[^0-9+]/g,''),it=ints(c),f=(k,l,t)=>'<div><label>'+l+'</label><input id="f_'+k+'" '+(t?'type="'+t+'"':'')+' value="'+esc(c[k]||'')+'"></div>';
 const a=(href,l,i)=>href?'<a href="'+href+'"'+(href.indexOf('http')===0?' target="_blank" rel="noopener"':'')+'>'+svg(i)+l+'</a>':'<button disabled style="opacity:.4">'+svg(i)+l+'</button>';
 $('drawer').innerHTML='<div class="dh"><div class="av">'+esc(ini(c))+'</div><div><h2>'+esc(nm(c))+'</h2><small>'+esc([c.address,c.city,c.state].filter(Boolean).join(', '))+'</small></div><button class="x" id="dx">✕</button></div>'+
 '<div class="acts">'+a(ph?'tel:'+ph:'','Call','phone')+a(ph?'sms:'+ph:'','Text','text')+a(c.email?'mailto:'+c.email:'','Email','mail')+a(c.lat?'https://www.google.com/maps/dir/?api=1&destination='+c.lat+','+c.lng:(c.address?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([c.address,c.city,c.state,c.zip].join(' ')):''),'Map','map')+'</div>'+
 '<div class="sec"><h3>Status</h3><div class="chips" style="margin:0">'+STATUSES.map(k=>'<button class="chip'+(c.disposition===k?' on':'')+'" data-ds="'+k+'"><i style="background:'+D[k][1]+'"></i>'+D[k][0]+'</button>').join('')+'</div></div>'+
 '<div class="sec"><h3>Log activity</h3><div class="kinds">'+Object.keys(KINDS).map(k=>'<button data-k="'+k+'" class="'+(KIND===k?'on':'')+'">'+KINDS[k]+'</button>').join('')+'</div><textarea id="anote" placeholder="What happened? e.g. Left voicemail, call back Tuesday"></textarea><div style="display:flex;gap:8px;margin-top:8px"><button class="btn" id="alog">Log '+KINDS[KIND].toLowerCase()+'</button><input id="fu" type="datetime-local" title="Schedule follow-up" style="flex:1"></div><p class="small muted" style="margin:6px 0 0">Pick a date to also schedule a follow-up.</p></div>'+
 '<div class="sec"><h3>Details</h3><div class="row2">'+f('first_name','First name')+f('last_name','Last name')+f('phone','Phone','tel')+f('email','Email','email')+'</div>'+f('address','Address')+'<div class="row3">'+f('city','City')+f('state','State')+f('zip','ZIP')+'</div><div class="row2"><div><label>Appointment / callback</label><input id="f_appt_at" type="datetime-local" value="'+esc((c.appt_at||'').slice(0,16))+'"></div>'+f('setter','Assigned to')+'</div><div class="row2">'+f('source','Lead source')+f('project_type','Product')+'</div>'+
 '<label>Interests</label><div class="ichips">'+INTERESTS.map(x=>'<button class="ichip'+(it.indexOf(x)>=0?' on':'')+'" data-i="'+esc(x)+'">'+esc(x)+'</button>').join('')+'</div><button class="btn" id="dsave" style="margin-top:14px">Save details</button></div>'+
 (NOV.connected?'<div class="sec"><h3>'+svg('spark')+' Ask Novion</h3><div class="kinds">'+ASKS.map((q,i)=>'<button data-ask="'+i+'">'+q[0]+'</button>').join('')+'</div><textarea id="aq" placeholder="Or ask anything about this contact…"></textarea><button class="btn" id="aqgo" style="margin-top:8px">Ask Novion</button><div id="ans">'+(ANS?ansHtml():'')+'</div><p class="small muted" style="margin:6px 0 0">Novion sees this contact&#39;s first name, status, area, interests, notes and activity — not their phone, email or street address.</p></div>':'')+
 (c.notes?'<div class="sec"><h3>Notes</h3><div style="white-space:pre-wrap;font-size:14px;line-height:1.55;color:#C9D6EE">'+esc(c.notes)+'</div></div>':'')+
 '<div class="sec"><h3>Timeline</h3><div class="tl">'+(CUR.knocks.length?CUR.knocks.map(k=>'<div class="ev"><b>'+esc(KINDS[k.disposition]||(D[k.disposition]||[k.disposition])[0])+'</b><small>'+esc(k.rep||'')+' · '+esc(fdt(k.created_at))+'</small>'+(k.note?'<p>'+esc(k.note)+'</p>':'')+'</div>').join(''):'<div class="ev"><small>No activity yet.</small></div>')+'<div class="ev"><b>Created</b><small>'+esc(c.created_by||'')+' · '+esc(fdt(c.created_at))+'</small></div></div></div>'+
 '<div class="sec" style="padding-bottom:40px"><button class="btn red" id="ddel">Delete contact</button></div>';
 $('dx').onclick=()=>{ANS='';$('drawer').classList.remove('on')};
 const askGo=async q=>{if(!q)return toast('Type a question first');$('ans').innerHTML='<p class="small muted">Novion is thinking…</p>';try{const r=await api('/api/app/crm/novion/ask',{door_id:c.id,prompt:q});ANS=r.text||'(No answer)';$('ans').innerHTML=ansHtml();wireAns(c)}catch(x){$('ans').innerHTML='';toast(x.message)}};
 if($('aqgo')){$('aqgo').onclick=()=>askGo($('aq').value.trim());document.querySelectorAll('[data-ask]').forEach(b=>b.onclick=()=>askGo(ASKS[+b.dataset.ask][1]));if(ANS)wireAns(c)}
 document.querySelectorAll('[data-ds]').forEach(b=>b.onclick=()=>save({disposition:b.dataset.ds,log:true},'Status updated'));
 document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{KIND=b.dataset.k;const n=$('anote').value;drawC();$('anote').value=n});
 document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>b.classList.toggle('on'));
 $('alog').onclick=async()=>{const note=$('anote').value.trim(),fu=$('fu').value;if(!note&&!fu)return toast('Add a note first');try{await api('/api/app/crm/activity',{door_id:c.id,kind:KIND,note,follow_up:fu});toast(KINDS[KIND]+' logged');await openC(c.id);refresh()}catch(x){toast(x.message)}};
 $('dsave').onclick=()=>{const b={};['first_name','last_name','phone','email','address','city','state','zip','setter','source','project_type'].forEach(k=>b[k]=$('f_'+k).value.trim());const ap=$('f_appt_at').value;b.appt_at=ap;b.interests=JSON.stringify([...document.querySelectorAll('[data-i].on')].map(x=>x.dataset.i));save(b,'Saved')};
 $('ddel').onclick=()=>modal('<h3>Delete '+esc(nm(c))+'?</h3><p class="muted">This permanently removes the contact and its activity. It cannot be undone.</p><div style="display:flex;gap:8px;margin-top:16px"><button class="btn ghost" id="mno">Cancel</button><button class="btn red" id="myes">Delete permanently</button></div>',()=>{$('mno').onclick=closeModal;$('myes').onclick=async()=>{try{await api('/api/app/crm/delete',{id:c.id});closeModal();$('drawer').classList.remove('on');toast('Deleted');refresh()}catch(x){toast(x.message)}}})}
function ansHtml(){return '<div class="card" style="margin-top:10px;white-space:pre-wrap;font-size:14px;line-height:1.55">'+esc(ANS)+'</div><div style="display:flex;gap:8px;margin-top:8px"><button class="btn ghost" id="acp">Copy</button><button class="btn ghost" id="asv">Save as note</button></div>'}
function wireAns(c){$('acp').onclick=()=>navigator.clipboard.writeText(ANS).then(()=>toast('Copied'),()=>toast('Copy failed'));$('asv').onclick=async()=>{try{await api('/api/app/crm/activity',{door_id:c.id,kind:'NOTE',note:('Novion: '+ANS).slice(0,1000)});ANS='';toast('Saved to timeline');await openC(c.id)}catch(x){toast(x.message)}}}
async function save(b,msg){try{await api('/api/app/door',Object.assign({id:CUR.door.id,log:false},b));toast(msg);await openC(CUR.door.id);refresh()}catch(x){toast(x.message)}}
async function refresh(){await load();if(!$('drawer').classList.contains('on')||VIEW!=='dash')render();else render()}
/* ---------- add contact ---------- */
function modal(h,after){$('mbody').innerHTML=h;$('modal').classList.add('on');if(after)after()}function closeModal(){$('modal').classList.remove('on')}$('modal').onclick=e=>{if(e.target.id==='modal')closeModal()};
function addContact(){modal('<h3>New contact</h3><div class="row2"><div><label>First name</label><input id="n_first_name"></div><div><label>Last name</label><input id="n_last_name"></div><div><label>Phone</label><input id="n_phone" type="tel"></div><div><label>Email</label><input id="n_email" type="email"></div></div><label>Address</label><input id="n_address"><div class="row3"><div><label>City</label><input id="n_city"></div><div><label>State</label><input id="n_state" value="OR"></div><div><label>ZIP</label><input id="n_zip"></div></div><div class="row2"><div><label>Status</label><select id="n_disposition">'+STATUSES.map(k=>'<option value="'+k+'">'+D[k][0]+'</option>').join('')+'</select></div><div><label>Lead source</label><input id="n_source" placeholder="Referral, event, call…"></div></div><p class="small muted">Only add people who gave you their info or asked to be contacted.</p><div style="display:flex;gap:8px;margin-top:14px"><button class="btn ghost" id="mno">Cancel</button><button class="btn" id="myes">Create contact</button></div>',()=>{$('mno').onclick=closeModal;
 $('myes').onclick=async()=>{const b={};['first_name','last_name','phone','email','address','city','state','zip','disposition','source'].forEach(k=>b[k]=$('n_'+k).value.trim());if(!b.first_name&&!b.last_name&&!b.phone&&!b.email)return toast('Add a name, phone or email');try{const r=await api('/api/app/door',b);closeModal();toast('Contact created');await refresh();openC(r.id)}catch(x){toast(x.message)}}})}
boot();
</script></body></html>
`;

const CRM_PLUS = [
  ["else if(VIEW==='connect')m.innerHTML=connectV();", "else if(VIEW==='connect')m.innerHTML=connectV()+appsV();else if(VIEW==='dial')m.innerHTML=dialV();else if(VIEW==='flows')m.innerHTML=flowsV();"],
  ["if(VIEW==='connect')wireConnect()}", "if(VIEW==='connect'){wireConnect();wireApps()}if(VIEW==='dial')wireDial();if(VIEW==='flows')wireFlows()}"],
  ["document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{VIEW=b.dataset.v;render()})}", "$('bnav').innerHTML=mobNav();document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>goView(b.dataset.v))}"],
  ["function drawC(){", "function drawC(){drawC0();plusDrawer()}function drawC0(){"],
  ["shell();await load();await novionReturn();render()}", "shell();nvMount();await load();await pl().catch(()=>{});await novionReturn();render()}"],
  ["\nboot();\n</" + "script>", "\n" + PLUS_CLIENT + "\nboot();\n</" + "script>"],
].reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error("CRM patch missing: " + a.slice(0, 60)); return s.replace(a, () => b); }, CRM).replace(/\btop\(/g, "topBar("); // a global named top is reserved by browsers and stopped the page from loading

const PARTNERS_PAGE = list => `${HEAD("Insurance partners — CurrentFlo")}
<style>main{max-width:720px;margin:auto;padding:32px 24px 60px;line-height:1.6}li{padding:10px 0;border-bottom:1px solid var(--line)}</style></head><body>
<header style="padding:18px 24px">${LOGO}</header><main><h1 style="font-size:28px">Our insurance partners</h1>
<p>When you request a life insurance quote on CurrentFlo and agree to be contacted, your request may be shared with up to three of these licensed agents or agencies.</p>
<ul style="list-style:none;padding:0">${list.length ? list.map(b => `<li><b>${String(b.business_name).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))}</b><br><span style="color:var(--muted);font-size:14px">Licensed in: ${String(b.license_states || "").replace(/[^A-Z,]/g, "").replace(/,/g, ", ")}</span></li>`).join("") : "<li>CurrentFlo's own licensed agent. More partners coming soon.</li>"}</ul>
<p style="font-size:14px;color:var(--muted)">To stop being contacted, reply STOP to any text or <a href="/optout">opt out here</a>.</p></main>${FOOT}</body></html>`;

const APP = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,maximum-scale=1">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#06122B">
<title>CurrentFlo</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='64' y2='64' gradientUnits='userSpaceOnUse'%3E%3Cstop offset='0' stop-color='%230138A1'/%3E%3Cstop offset='1' stop-color='%2300FFEC'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M47 19H29a13 13 0 0 0 0 26' fill='none' stroke='%23fff' stroke-width='6' stroke-linecap='round'/%3E%3Cpath d='M29 32h13' fill='none' stroke='%23fff' stroke-width='6' stroke-linecap='round'/%3E%3C/svg%3E">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<style>
:root{--deep:#06122B;--night:#0A1B3D;--panel:#0F2350;--blue:#0138A1;--blue2:#2E6BFF;--turq:#00FFEC;--ink:#0B1220;--txt:#EAF2FF;--mut:#8FA3C7;--line:rgba(255,255,255,.09);--grad:linear-gradient(135deg,#0138A1,#00FFEC);--safe-b:env(safe-area-inset-bottom);--safe-t:env(safe-area-inset-top)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}html,body{margin:0;height:100%;font-family:Inter,system-ui,sans-serif;color:var(--txt);background:var(--deep);overscroll-behavior:none}
button{font:inherit;cursor:pointer;color:inherit}h1,h2,h3,.disp{font-family:'Space Grotesk',Inter,sans-serif;letter-spacing:-.015em}a{color:var(--turq)}
#views{position:fixed;inset:0;bottom:calc(66px + var(--safe-b))}.view{position:absolute;inset:0;overflow:auto;display:none;background:var(--deep)}.view.on{display:block}
nav.tabs{position:fixed;left:0;right:0;bottom:0;height:calc(66px + var(--safe-b));padding-bottom:var(--safe-b);background:rgba(6,18,43,.96);backdrop-filter:blur(14px);border-top:1px solid var(--line);display:flex;z-index:1000}
nav.tabs button{flex:1;border:0;background:none;color:#5E7299;font-size:11px;font-weight:600;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;position:relative}nav.tabs button.on{color:var(--turq)}nav.tabs button.on:before{content:'';position:absolute;top:0;width:28px;height:3px;border-radius:0 0 4px 4px;background:var(--turq);box-shadow:0 0 12px var(--turq)}nav.tabs svg{width:23px;height:23px}
/* map */
#map{position:absolute;inset:0;background:#0b1630}
.topbar{position:absolute;left:12px;right:12px;top:calc(12px + var(--safe-t));z-index:510;display:flex;gap:8px;align-items:flex-start}
.sbox{flex:1;position:relative}.sbox input{width:100%;padding:13px 14px 13px 42px;border-radius:14px;border:1px solid var(--line);background:rgba(10,27,61,.92);backdrop-filter:blur(10px);color:var(--txt);font:inherit;font-size:16px;box-shadow:0 8px 24px rgba(0,0,0,.35)}.sbox input::placeholder{color:var(--mut)}
.sbox svg{position:absolute;left:14px;top:14px;width:18px;height:18px;color:var(--mut)}
.sres{background:var(--night);border:1px solid var(--line);border-radius:14px;margin-top:6px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.4)}.sres div{padding:12px 14px;border-bottom:1px solid var(--line);font-size:14px}
.rail{position:absolute;right:12px;top:calc(72px + var(--safe-t));z-index:500;display:flex;flex-direction:column;gap:10px}
.fab{width:46px;height:46px;border-radius:14px;border:1px solid var(--line);background:rgba(10,27,61,.92);backdrop-filter:blur(10px);box-shadow:0 8px 24px rgba(0,0,0,.35);display:grid;place-items:center;color:var(--txt)}.fab svg{width:21px;height:21px}.fab.on{background:var(--grad);color:#fff;border-color:transparent;box-shadow:0 0 18px rgba(0,255,236,.45)}
.pill{position:absolute;left:50%;transform:translateX(-50%);top:calc(70px + var(--safe-t));z-index:505;background:rgba(10,27,61,.92);border:1px solid var(--line);backdrop-filter:blur(10px);padding:7px 13px;border-radius:999px;font-size:12px;font-weight:600;color:var(--mut);white-space:nowrap;display:flex;gap:8px;align-items:center}.pill i{width:8px;height:8px;border-radius:50%;background:var(--turq);box-shadow:0 0 8px var(--turq)}
.pin{width:26px;height:26px;border-radius:50% 50% 50% 4px;transform:rotate(-45deg);border:2px solid #fff;display:grid;place-items:center;box-shadow:0 2px 10px rgba(0,0,0,.6)}.pin b{transform:rotate(45deg);font:700 8.5px Inter;color:#06122B}.pin.saved{background:#fff}.shero{height:150px;margin:4px 12px 0;border-radius:16px;background:#13233f center/cover;position:relative;border:1px solid rgba(0,255,236,.25)}.shero .xbtn{position:absolute;right:10px;top:10px;background:rgba(6,18,43,.75);backdrop-filter:blur(6px)}.sbadge{position:absolute;left:10px;bottom:10px;padding:5px 10px;border-radius:999px;font:700 11px Inter;color:#06122B}.qacts{display:flex;gap:6px;padding:0 12px 4px}.qacts a,.qacts button{flex:1;min-width:0;height:54px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.05);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:var(--txt);text-decoration:none;font-size:10.5px;font-weight:600}.qacts svg{width:19px;height:19px;color:var(--turq)}.sgrp .sig{margin:6px 0 0}.sgrp .note{margin-top:8px}.sheet{max-height:82%}.sgrp{margin:12px 16px 0;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid var(--line)}.sgrp h4{margin:0 0 6px;font:700 11px Inter;letter-spacing:.12em;text-transform:uppercase;color:var(--turq)}.sgrp h4 em{font-style:normal;color:var(--mut);border:1px solid var(--line);border-radius:999px;padding:1px 6px;margin-left:4px;letter-spacing:.06em}.orow{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid var(--line);font-size:14px}.orow:first-of-type{border-top:0}.orow span{color:var(--mut)}.orow b{font-weight:600;text-align:right;word-break:break-word}.orow i{color:var(--turq);font-style:normal}.orow.ed{cursor:pointer}.ichips{display:flex;flex-wrap:wrap;gap:6px}.ichip{border:1px solid var(--line);background:rgba(255,255,255,.04);border-radius:999px;padding:6px 10px;font-size:12px;font-weight:600}.ichip.on{background:rgba(0,255,236,.15);border-color:var(--turq);color:var(--turq)}.optin{margin:4px 16px 0;padding:10px 12px;border-radius:12px;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.4);font-size:13px;display:flex;gap:10px;align-items:center;justify-content:space-between}.optin b{color:#10B981}.optin button{border:1px solid #10B981;background:none;color:#10B981;border-radius:999px;padding:6px 10px;font-size:12px;font-weight:700;white-space:nowrap}.pin.hpin{width:22px;height:22px;background:#00FFEC;border:2px solid #fff;box-shadow:0 0 10px rgba(0,255,236,.85),0 2px 6px rgba(0,0,0,.6)}.pin.hpin b{width:6px;height:6px;border-radius:50%;background:#06122B}.pin.new{background:var(--grad);animation:pulse 1.4s infinite}
@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(0,255,236,.7)}100%{box-shadow:0 0 0 14px rgba(0,255,236,0)}}
.sheet{position:absolute;left:8px;right:8px;bottom:8px;z-index:600;background:rgba(10,27,61,.97);backdrop-filter:blur(16px);border:1px solid var(--line);border-radius:22px;box-shadow:0 -10px 40px rgba(0,0,0,.5);transform:translateY(120%);transition:transform .24s cubic-bezier(.2,.8,.2,1);max-height:72%;overflow:auto}.sheet.on{transform:none}
.grab{width:38px;height:4px;border-radius:9px;background:rgba(255,255,255,.2);margin:9px auto 2px}
.shead{display:flex;gap:12px;padding:10px 16px 12px;align-items:flex-start}.shead .t{flex:1;min-width:0}.shead b{font:700 20px 'Space Grotesk';display:block;line-height:1.2}.shead small{color:var(--mut);font-size:13px;display:block;margin-top:2px}
.xbtn{width:34px;height:34px;border-radius:50%;border:0;background:rgba(255,255,255,.08);flex:none}
.owner{margin:0 16px;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,rgba(1,56,161,.45),rgba(0,255,236,.12));border:1px solid rgba(0,255,236,.18);display:flex;align-items:center;gap:12px}
.owner .av{width:42px;height:42px;border-radius:50%;background:var(--grad);display:grid;place-items:center;font:700 15px 'Space Grotesk';color:#fff;flex:none}.owner .t{flex:1;min-width:0}.owner .t b{display:block;font-size:16px}.owner .t span{font-size:12px;color:var(--mut)}
.owner button,.mini{border:1px solid rgba(0,255,236,.35);background:rgba(0,255,236,.08);color:var(--turq);border-radius:999px;padding:7px 12px;font-size:12px;font-weight:700;white-space:nowrap}
.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px 16px 4px}.facts div{background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:12px;padding:10px}.facts b{display:block;font:700 16px 'Space Grotesk'}.facts span{font-size:11px;color:var(--mut)}
.chips{display:flex;gap:8px;overflow-x:auto;padding:12px 16px;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chip{flex:none;border:1px solid var(--line);background:rgba(255,255,255,.04);border-radius:999px;padding:8px 13px 8px 9px;display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}.chip i{width:12px;height:12px;border-radius:50%;flex:none}.chip.sel{background:#fff;color:var(--ink);border-color:#fff}
.sbtns{display:flex;gap:8px;padding:4px 16px 16px}.sbtns .btn{margin:0}
/* panels */
.hdr{padding:calc(18px + var(--safe-t)) 18px 16px;background:radial-gradient(120% 140% at 100% 0,rgba(0,255,236,.18),transparent 55%),linear-gradient(180deg,var(--night),var(--deep))}.hdr h1{margin:0;font-size:30px;display:flex;justify-content:space-between;align-items:center}.hdr .sub{color:var(--mut);font-size:14px;margin-top:4px}
.hdr input{width:100%;margin-top:14px;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.06);color:var(--txt);font:inherit;font-size:16px}
.stchips{display:flex;gap:8px;overflow-x:auto;margin-top:12px;scrollbar-width:none}
.row{display:flex;gap:14px;align-items:center;padding:14px 18px;border-bottom:1px solid var(--line)}.row .t{flex:1;min-width:0}.row b{font:600 17px 'Space Grotesk';display:block}.row small{display:block;color:var(--mut);font-size:13px;line-height:1.45}
.dot{width:42px;height:42px;border-radius:50%;flex:none;display:grid;place-items:center;font:700 13px 'Space Grotesk';color:var(--ink)}
.empty{padding:40px 24px;text-align:center;color:var(--mut);line-height:1.6}
/* detail */
#detail{position:fixed;inset:0;bottom:calc(66px + var(--safe-b));z-index:1500;background:var(--deep);overflow:auto;display:none}#detail.on{display:block}
.hero{height:210px;background:#13233f center/cover;position:relative}.hero:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,18,43,.1) 40%,var(--deep))}
.hero .back{position:absolute;z-index:2;left:14px;top:calc(14px + var(--safe-t));width:42px;height:42px;border-radius:50%;border:0;background:rgba(6,18,43,.75);backdrop-filter:blur(8px);display:grid;place-items:center}
.acts{display:flex;gap:8px;padding:0 18px 4px}.acts a,.acts button{flex:1;height:52px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.05);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:var(--txt);text-decoration:none;font-size:11px;font-weight:600}.acts svg{width:20px;height:20px;color:var(--turq)}
.dname{display:flex;gap:14px;align-items:center;padding:0 18px 16px;margin-top:-46px;position:relative;z-index:2}.dname .av{width:72px;height:72px;border-radius:20px;background:var(--grad);display:grid;place-items:center;font:700 26px 'Space Grotesk';color:#fff;box-shadow:0 8px 24px rgba(0,255,236,.25);flex:none}
.dname h2{margin:0;font-size:24px;line-height:1.15}.dname div div{color:var(--mut);font-size:14px;margin-top:3px}
.dtabs{display:flex;gap:6px;padding:14px 18px 0;border-bottom:1px solid var(--line)}.dtabs button{border:0;background:none;padding:10px 12px 12px;font-weight:600;color:var(--mut);border-bottom:2px solid transparent}.dtabs button.on{color:var(--turq);border-color:var(--turq)}
.sec{padding:18px}.sec h3{margin:0 0 10px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);font-family:Inter;font-weight:700;display:flex;justify-content:space-between;align-items:center}
.kv{display:grid;grid-template-columns:1fr 1fr;gap:8px}.kv div{background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:12px;padding:11px 12px}.kv span{display:block;font-size:11px;color:var(--mut);margin-bottom:3px}.kv b{font-size:15px;font-weight:600;word-break:break-word}
.kv div.ed{cursor:pointer;position:relative}.kv div.ed:after{content:'✎';position:absolute;right:10px;top:9px;font-size:11px;color:var(--mut)}
.sig{display:flex;gap:10px;align-items:flex-start;padding:11px 12px;border-radius:12px;background:rgba(0,255,236,.06);border:1px solid rgba(0,255,236,.15);margin-bottom:8px;font-size:14px;line-height:1.4}.sig i{width:8px;height:8px;border-radius:50%;background:var(--turq);margin-top:6px;flex:none;box-shadow:0 0 8px var(--turq)}
.note{font-size:12px;color:var(--mut);line-height:1.5;margin-top:10px}
.form{padding:16px 18px 30px}.form label,.modal label{display:block;font-size:12px;font-weight:600;margin:14px 0 6px;color:var(--mut)}
input,select,textarea{color:var(--txt)}.form input,.form select,.form textarea,.modal input,.modal select,.modal textarea{width:100%;padding:12px;border:1px solid var(--line);border-radius:12px;font:inherit;font-size:16px;background:rgba(255,255,255,.05)}select option{color:#0B1220}
.btn{display:block;width:100%;padding:14px;border:0;border-radius:14px;background:var(--grad);color:#fff;font-weight:700;font-size:15px;margin-top:16px;text-align:center;text-decoration:none;box-shadow:0 8px 22px rgba(0,180,220,.25)}.btn.ghost{background:rgba(255,255,255,.06);box-shadow:none;border:1px solid var(--line);color:var(--txt)}
.hist div{display:flex;gap:12px;padding:12px 0;border-bottom:1px solid var(--line);font-size:14px;align-items:center}.hist small{color:var(--mut);display:block}
.modal{position:fixed;inset:0;z-index:3000;background:rgba(3,8,20,.6);display:none;align-items:flex-end}.modal.on{display:flex}.modal>div{background:var(--night);border-top:1px solid var(--line);width:100%;border-radius:22px 22px 0 0;padding:20px 18px calc(20px + var(--safe-b))}.modal h3{margin:0 0 10px}
.toast{position:fixed;left:50%;top:calc(16px + var(--safe-t));transform:translateX(-50%);background:#fff;color:var(--ink);padding:10px 16px;border-radius:12px;font-size:14px;font-weight:600;z-index:4000;display:none;max-width:90vw;box-shadow:0 8px 24px rgba(0,0,0,.4)}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:0 18px}.stat{background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:16px;padding:14px}.stat b{font:700 30px 'Space Grotesk';display:block}.stat span{color:var(--mut);font-size:13px}.stat.hi{background:var(--grad);border:0}.stat.hi span{color:#E6FFFD}
.lb div{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}.lb .r{width:28px;height:28px;border-radius:50%;background:rgba(255,255,255,.08);display:grid;place-items:center;font-weight:700;font-size:13px}.lb .n{flex:1;font-weight:600}.lb small{color:var(--mut)}
.login{min-height:100%;display:flex;flex-direction:column;justify-content:center;padding:30px 24px;background:radial-gradient(100% 70% at 100% 0,rgba(0,255,236,.22),transparent 60%),radial-gradient(90% 60% at 0 100%,rgba(1,56,161,.55),transparent 60%),var(--deep)}.login input{width:100%;padding:14px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.06);font:inherit;font-size:16px;margin-top:10px}
.hudov{position:absolute;inset:0;z-index:450;pointer-events:none;background:radial-gradient(130% 100% at 50% 45%,transparent 65%,rgba(4,11,31,.4))}.hc{position:absolute;width:20px;height:20px;border:2px solid rgba(0,255,236,.75)}.hc.tl{left:10px;top:calc(64px + var(--safe-t));border-right:0;border-bottom:0}.hc.tr{right:10px;top:calc(64px + var(--safe-t));border-left:0;border-bottom:0}.hc.bl{left:10px;bottom:24px;border-right:0;border-top:0}.hc.br{right:10px;bottom:24px;border-left:0;border-top:0}.hudt{position:absolute;left:38px;bottom:26px;font:600 10px Space Grotesk,monospace;letter-spacing:.12em;color:#00FFEC;text-shadow:0 0 6px rgba(0,255,236,.7);text-transform:uppercase}
.leaflet-container{font-family:Inter}.leaflet-control-attribution{font-size:9px!important;background:rgba(6,18,43,.7)!important;color:#8FA3C7!important}.leaflet-control-attribution a{color:#8FA3C7!important}
</style></head><body>
<div id="views">
 <section class="view" id="v-home"></section>
 <section class="view on" id="v-map"><div id="map"></div>
  <div class="topbar"><div class="sbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="sq" placeholder="Search any address" enterkeyhint="search" autocomplete="off"><div class="sres" id="sres" style="display:none"></div></div></div>
  <div class="hudov"><span class="hc tl"></span><span class="hc tr"></span><span class="hc bl"></span><span class="hc br"></span><span class="hudt" id="hudc">Overhead view</span></div><div class="pill" id="mpill"><i></i><span id="mcount">Zoom in to load homes</span></div>
  <div class="rail">
   <button class="fab" id="fDrop" aria-label="Drop a pin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 22s7-7.5 7-13a7 7 0 0 0-14 0c0 5.5 7 13 7 13z"/><path d="M12 6v6M9 9h6"/></svg></button>
   <button class="fab" id="fFilter" aria-label="Filter"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg></button>
   <button class="fab" id="fLayer" aria-label="Map style"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg></button>
   <button class="fab" id="fLocate" aria-label="My location"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M21 3L3 10l8 3 3 8z"/></svg></button>
  </div>
  <div class="sheet" id="sheet"></div>
 </section>
 <section class="view" id="v-leads"></section>
 <section class="view" id="v-cal"></section>
 <section class="view" id="v-more"></section>
 <section class="view" id="v-settings"></section>
</div>
<div id="detail"></div>
<nav class="tabs" id="tabs">
 <button data-v="home"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 19V10M10 19V5M16 19v-7M22 19H2"/></svg>Today</button>
 <button data-v="map" class="on"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 22s7-7.5 7-13a7 7 0 0 0-14 0c0 5.5 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/></svg>Map</button>
 <button data-v="leads"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3.5-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 8M22 21c0-3-1.5-5-4-5.7"/></svg>Leads</button>
 <button data-v="cal"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>Calendar</button>
 <button data-v="more"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>More</button>
</nav>
<div class="modal" id="modal"><div id="mbody"></div></div>
<div class="toast" id="toast"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script>
const D={LEAD:['Lead','#10B981'],APPT:['Appointment','#2E6BFF'],CB:['Follow Up','#00FFEC'],SOLD:['Customer','#A78BFA'],NH:['No Answer','#64748B'],NI:['Not Interested','#F59E0B'],U:['Unqualified','#475569'],DNS:['Do Not Contact','#D64545']};
const ORDER=['LEAD','APPT','CB','SOLD','DNS'],HIDE=new Set(['NH','NI','U']);
const INTERESTS=['Life insurance','Solar','Roofing','Home security','HVAC','Windows','Pest control','Internet / TV','Real estate','Mortgage / refi'];
function ints(d){try{return JSON.parse(d.interests||'[]')}catch(e){return[]}}
const $=i=>document.getElementById(i),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let TOKEN='',REP='',ME={};try{TOKEN=localStorage.getItem('cf_token')||''}catch(e){}
function toast(t){const e=$('toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',2400)}
async function api(p,o){o=o||{};const r=await fetch(p,Object.assign({},o,{headers:{'content-type':'application/json','authorization':'Bearer '+TOKEN}}));if(r.status===401){logout('Your session ended. Please log in again.');throw new Error('auth')}const j=await r.json();if(!r.ok)throw new Error(j.error||'Error');return j}
function fullName(d){const n=[d.first_name,d.last_name].filter(Boolean).join(' ');return n||d.owner_raw||''}
function initials(d){const n=(fullName(d)||'Home').split(' ').filter(Boolean);return ((n[0]||'?')[0]+(n.length>1?n[n.length-1][0]:'')).toUpperCase()}
function splitOwner(raw){raw=(raw||'').replace(/\\s+/g,' ').trim();if(!raw)return['',''];let first='',last='';
 const tc=s=>s.toLowerCase().replace(/\\b\\w/g,c=>c.toUpperCase());
 if(raw.includes(',')){const [l,f]=raw.split(',');last=l;first=(f||'').trim().split(' ')[0]}
 else if(/\\b(LLC|INC|TRUST|TR|CO|CORP|ESTATE|LP|LTD)\\b/i.test(raw)){return['',tc(raw)]}
 else{const p=raw.split(' ');if(raw===raw.toUpperCase()&&p.length>1){last=p[0];first=p[1]}else{first=p[0];last=p.slice(1).join(' ')}}
 return[tc(first.replace(/&.*/,'').trim()),tc(last.trim())]}
function prop(d){if(d._prop)return d._prop;try{return JSON.parse(d.property||'{}')}catch(e){return{}}}
/* ---------- auth ---------- */
const LOGO='<svg width="44" height="44" viewBox="0 0 64 64"><defs><linearGradient id="lg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#0138A1"/><stop offset="1" stop-color="#00FFEC"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#lg)"/><path d="M47 19H29a13 13 0 0 0 0 26" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M29 32h13" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>';
function logout(msg){if(TOKEN)fetch('/api/auth/logout',{method:'POST',headers:{authorization:'Bearer '+TOKEN}}).catch(()=>{});try{localStorage.removeItem('cf_token')}catch(e){}TOKEN='';ME={};showAuth('home',msg)}
function setToken(t){TOKEN=t;try{localStorage.setItem('cf_token',t)}catch(e){}}
function showAuth(mode,msg){let el=$('login');if(!el){document.body.insertAdjacentHTML('beforeend','<div id="login" style="position:fixed;inset:0;z-index:5000;overflow:auto"></div>');el=$('login')}
 const head='<div style="display:flex;align-items:center;gap:12px;font:700 26px Space Grotesk">'+LOGO+'CurrentFlo</div>';
 const err='<p id="aerr" style="color:#FF8A8A;font-size:14px;min-height:20px">'+esc(msg||'')+'</p>';
 const back='<button class="btn ghost" onclick="showAuth(\\'home\\')">Back</button>';
 if(mode==='home')el.innerHTML='<div class="login">'+head+'<h1 style="font-size:36px;line-height:1.05;margin:30px 0 10px">Every home.<br>Every owner.<br><span style="background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent">Every lead.</span></h1><p style="color:var(--mut);line-height:1.55;margin:0 0 22px">Tap any home on the map to see who owns it and what the property records say. Then work it as a lead.</p><button class="btn" onclick="showAuth(\\'login\\')">Log in</button><button class="btn ghost" onclick="showAuth(\\'signup\\')">Sign up</button><button class="btn ghost" style="background:transparent" id="gbtn">Continue as guest</button>'+err+'<p style="color:#5E7299;font-size:12px;line-height:1.5">Guest mode is a private sandbox. Nothing you add is shared, and you can sign up later to keep it.</p></div>';
 if(mode==='login')el.innerHTML='<div class="login">'+head+'<h2 style="margin:28px 0 4px">Log in</h2><input id="aemail" type="email" placeholder="Email" autocomplete="email"><input id="apw" type="password" placeholder="Password" autocomplete="current-password"><button class="btn" id="ago">Log in</button>'+back+err+'</div>';
 if(mode==='signup')el.innerHTML='<div class="login">'+head+'<h2 style="margin:28px 0 4px">'+(ME.guest?'Save your guest work':'Create your account')+'</h2><input id="aname" placeholder="Your name" autocomplete="name"><input id="aemail" type="email" placeholder="Email" autocomplete="email"><input id="apw" type="password" placeholder="Password (8+ characters)" autocomplete="new-password"><input id="acode" placeholder="Team code (optional)" autocapitalize="off" autocomplete="off"><p style="color:#5E7299;font-size:12px;line-height:1.5;margin:8px 0 0">Have a team code? Enter it to join that team. Leave it blank to start your own.</p><button class="btn" id="ago">Create account</button>'+back+err+'</div>';
 const g=$('gbtn');if(g)g.onclick=()=>authCall('/api/auth/guest',{});
 const go=$('ago');if(go)go.onclick=()=>{const b={email:$('aemail').value,password:$('apw').value};if(mode==='signup'){b.name=$('aname').value;b.team_code=$('acode').value}authCall(mode==='signup'?'/api/auth/signup':'/api/auth/login',b)};
 el.querySelectorAll('input').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter'&&$('ago'))$('ago').click()})}
async function authCall(path,body){const e=$('aerr');if(e)e.textContent='';try{const h={'content-type':'application/json'};if(TOKEN&&ME.guest)h.authorization='Bearer '+TOKEN;const r=await fetch(path,{method:'POST',headers:h,body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw new Error(j.error||'Something went wrong');setToken(j.token);$('login').remove();await boot()}catch(x){if($('aerr'))$('aerr').textContent=x.message}}
/* ---------- tabs ---------- */
let cur='map';
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>go(b.dataset.v));
function go(v){cur=v;$('detail').classList.remove('on');document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id==='v-'+v));
 if(v==='map'&&map)setTimeout(()=>map.invalidateSize(),50);if(v==='home')renderHome();if(v==='leads')renderLeads();if(v==='cal')renderCal();if(v==='more')renderMore();if(v==='settings')renderSettings()}
/* ---------- map ---------- */
let map,homeLayer,pinLayer,canvas,pending=null,dropMode=false,filter=new Set(),dark,sat,satLabels,useSat=true;
const ESRI='https://server.arcgisonline.com/ArcGIS/rest/services/';
function initMap(){map=L.map('map',{zoomControl:false,attributionControl:true,maxZoom:21,preferCanvas:true}).setView([45.1476,-122.5773],17);
 dark=L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{maxZoom:21,maxNativeZoom:20,attribution:'&copy; OpenStreetMap &copy; CARTO'});
 sat=L.tileLayer(ESRI+'World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:21,attribution:'Imagery &copy; Esri, Maxar'}).addTo(map);
 satLabels=L.tileLayer(ESRI+'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:21,opacity:.75}).addTo(map);$('fLayer').classList.add('on');
 map.on('move',()=>{const c=map.getCenter();$('hudc').textContent=c.lat.toFixed(5)+'° '+(c.lng<0?'':'+')+c.lng.toFixed(5)+'° · Z'+map.getZoom()});
 canvas=L.canvas({padding:.3});homeLayer=L.layerGroup().addTo(map);pinLayer=L.layerGroup().addTo(map);
 map.on('moveend',refresh);map.on('click',e=>{if(dropMode)dropPin(e.latlng.lat,e.latlng.lng)});map.on('contextmenu',e=>dropPin(e.latlng.lat,e.latlng.lng));
 if(navigator.geolocation)navigator.geolocation.getCurrentPosition(p=>map.setView([p.coords.latitude,p.coords.longitude],18),()=>{},{enableHighAccuracy:true,timeout:8000});
 refresh()}
function pinIcon(d){const c=d.disposition&&D[d.disposition];return L.divIcon({className:'',iconSize:[26,26],iconAnchor:[13,26],html:d._new?'<div class="pin new"></div>':c?'<div class="pin" style="background:'+c[1]+'"><b>'+d.disposition+'</b></div>':'<div class="pin saved"><b>●</b></div>'})}
let doors=[],homes=[],ovCache={},ovBusy=false;
function refresh(){loadDoors();loadHomes()}
async function loadDoors(){if(!map||map.getZoom()<14){pinLayer.clearLayers();doors=[];return}const b=map.getBounds();
 try{const r=await api('/api/app/doors?bbox='+[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()].map(n=>n.toFixed(6)).join(','));doors=r.doors;drawPins();drawHomes()}catch(e){}}
function drawPins(){pinLayer.clearLayers();doors.filter(d=>!HIDE.has(d.disposition)).filter(d=>!filter.size||filter.has(d.disposition||'SAVED')).forEach(d=>L.marker([d.lat,d.lng],{icon:pinIcon(d),zIndexOffset:500}).on('click',ev=>{L.DomEvent.stopPropagation(ev);openSaved(d)}).addTo(pinLayer));if(pending)pending.marker.addTo(pinLayer)}
/* every home from OpenStreetMap buildings + address points */
const SKIP=/^(garage|garages|shed|carport|roof|commercial|industrial|retail|warehouse|church|chapel|school|kindergarten|university|hospital|office|public|civic|government|hotel|supermarket|farm_auxiliary|barn|greenhouse|hut|service|construction|storage_tank|parking|transportation|train_station|stable|cowshed|ruins|bunker|toilets|kiosk|pavilion|sports_hall|grandstand|fire_station|power|water_tower|silo)$/;
async function femaHomes(S,W,N,E){const u='https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query?where='+encodeURIComponent("OCC_CLS='Residential' OR OCC_CLS='Unclassified' OR OCC_CLS IS NULL")+'&geometry='+[W,S,E,N].join(',')+'&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=BUILD_ID,PRIM_OCC,PROP_ADDR,PROP_CITY,PROP_ST,PROP_ZIP,PROP_CNTY,CENSUSCODE,HEIGHT,SQFEET,OUTBLDG,LATITUDE,LONGITUDE&returnGeometry=false&resultRecordCount=4000&f=json';
 const r=await fetch(u);if(!r.ok)throw 0;const j=await r.json();if(j.error||!j.features)throw 0;
 return j.features.map(f=>f.attributes).filter(a=>a.LATITUDE&&a.LONGITUDE&&!/^(y|yes|1|true)$/i.test(String(a.OUTBLDG||''))&&!(a.SQFEET&&a.SQFEET<350)).map(a=>({osm_id:'f'+a.BUILD_ID,lat:a.LATITUDE,lng:a.LONGITUDE,address:a.PROP_ADDR?String(a.PROP_ADDR).toLowerCase().replace(/\\b\\w/g,c=>c.toUpperCase()):'',city:a.PROP_CITY?String(a.PROP_CITY).toLowerCase().replace(/\\b\\w/g,c=>c.toUpperCase()):'',state:a.PROP_ST||'',zip:a.PROP_ZIP?String(a.PROP_ZIP).slice(0,5):'',btype:a.PRIM_OCC||'',levels:'',sqft:a.SQFEET?Math.round(a.SQFEET):'',tract:a.CENSUSCODE?String(a.CENSUSCODE).slice(0,11):'',county:a.PROP_CNTY||'',height:a.HEIGHT?Math.round(a.HEIGHT*3.281):''}))}
async function loadHomes(){if(!map)return;const z=map.getZoom();if(z<16){homeLayer.clearLayers();homes=[];$('mcount').textContent=z<14?'Zoom in to load homes':'Zoom in closer to see every home';return}
 const b=map.getBounds(),r=v=>Math.round(v*200)/200;const S=r(b.getSouth())-0.005,W=r(b.getWest())-0.005,N=r(b.getNorth())+0.005,E=r(b.getEast())+0.005,key=[S,W,N,E].map(x=>x.toFixed(3)).join(',');
 if(ovCache[key]){homes=ovCache[key];drawHomes();return}if(ovBusy)return;ovBusy=true;$('mcount').textContent='Loading homes…';
 try{const fh=await femaHomes(S,W,N,E);if(fh.length){ovBusy=false;homes=fh;ovCache[key]=homes;drawHomes();return}}catch(e){}
 const q='[out:json][timeout:25];(way["building"]('+S+','+W+','+N+','+E+');node["addr:housenumber"]('+S+','+W+','+N+','+E+'););out center tags 3000;';
 let j=null;for(const ep of['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter']){try{const res=await fetch(ep,{method:'POST',body:'data='+encodeURIComponent(q),headers:{'content-type':'application/x-www-form-urlencoded'}});if(res.ok){j=await res.json();break}}catch(e){}}
 ovBusy=false;if(!j){$('mcount').textContent='Home data busy. Move the map to retry.';return}
 const bld=[],pts=[];for(const el of j.elements){const t=el.tags||{};if(el.type==='way'){if(SKIP.test(t.building||'')||t.amenity||t.shop||t.office)continue;const c=el.center;if(!c)continue;bld.push({osm:'w'+el.id,lat:c.lat,lng:c.lon,t})}else pts.push({osm:'n'+el.id,lat:el.lat,lng:el.lon,t})}
 for(const p of pts){let best=null,bd=9e9;for(const h of bld){const d=(h.lat-p.lat)**2+((h.lng-p.lng)*.7)**2;if(d<bd){bd=d;best=h}}if(best&&bd<4e-8&&!best.t['addr:housenumber'])best.t=Object.assign({},best.t,{'addr:housenumber':p.t['addr:housenumber'],'addr:street':p.t['addr:street'],'addr:city':p.t['addr:city'],'addr:postcode':p.t['addr:postcode'],'addr:state':p.t['addr:state']});else if(!best||bd>=4e-8)bld.push(p)}
 homes=bld.map(h=>({osm_id:h.osm,lat:h.lat,lng:h.lng,address:[h.t['addr:housenumber'],h.t['addr:street']].filter(Boolean).join(' '),city:h.t['addr:city']||'',state:h.t['addr:state']||'',zip:h.t['addr:postcode']||'',btype:h.t.building||'',levels:h.t['building:levels']||''}));
 ovCache[key]=homes;drawHomes()}
function drawHomes(){homeLayer.clearLayers();if(!homes.length)return;if(filter.size&&!filter.has('HOME')){$('mcount').textContent=doors.length+' saved records';return}
 const shown=doors.filter(d=>!HIDE.has(d.disposition)),taken=new Set(shown.map(d=>d.osm_id).filter(Boolean));let n=0;const z=map.getZoom(),rad=z>=19?9:z>=18?7.5:z>=17?6:4.5,b=map.getBounds().pad(.1),inView=homes.filter(h=>b.contains([h.lat,h.lng])).length,big=z>=18&&inView<=450;
 for(const h of homes){if(taken.has(h.osm_id)||shown.some(d=>Math.abs(d.lat-h.lat)<0.00009&&Math.abs(d.lng-h.lng)<0.00012))continue;n++;
  (big&&b.contains([h.lat,h.lng])?L.marker([h.lat,h.lng],{icon:HPIN}):L.circleMarker([h.lat,h.lng],{renderer:canvas,radius:rad,color:'#ffffff',weight:2,fillColor:'#00FFEC',fillOpacity:.95})).on('click',ev=>{L.DomEvent.stopPropagation(ev);openHome(h)}).addTo(homeLayer)}
 $('mcount').textContent=n+' homes · '+doors.length+' saved'}
const HPIN=L.divIcon({className:'',iconSize:[24,24],iconAnchor:[12,24],html:'<div class="pin hpin"><b></b></div>'});
function openHome(h){const d={lat:h.lat,lng:h.lng,address:h.address,city:h.city,state:h.state,zip:h.zip,osm_id:h.osm_id,_prop:{},_new:true};if(h.btype&&h.btype!=='yes')d._prop['Building type']=h.btype.replace(/_/g,' ');if(h.levels)d._prop['Floors']=h.levels;if(h.sqft)d._prop['Footprint (sq ft)']=h.sqft;if(h.county)d._prop['County']=h.county;if(h.height)d._prop['Height (ft)']=h.height;if(h.tract)d._tract=h.tract;
 if(pending){pending.marker.remove();pending=null}openSheet(d);if(!d.address)reverse(d);lookupOwner(d)}
async function dropPin(lat,lng){if(pending)pending.marker.remove();const d={lat,lng,address:'',_prop:{},_new:true};const m=L.marker([lat,lng],{icon:pinIcon(d),zIndexOffset:900}).addTo(pinLayer);pending={lat,lng,marker:m};
 dropMode=false;$('fDrop').classList.remove('on');openSheet(d);await reverse(d);lookupOwner(d)}
async function reverse(d){d._addrMsg='Finding address…';if(sheetDoor===d)openSheet(d);
 try{const r=await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat='+d.lat+'&lon='+d.lng);const j=await r.json();const a=j.address||{};
  if(!d.address)d.address=[a.house_number,a.road].filter(Boolean).join(' ')||(j.display_name||'').split(',')[0]||'';d.city=d.city||a.city||a.town||a.village||a.hamlet||'';d.state=d.state||(a['ISO3166-2-lvl4']||'').replace('US-','');d.zip=d.zip||a.postcode||''}catch(e){}
 d._addrMsg='';if(sheetDoor===d)openSheet(d)}
async function lookupOwner(d,manual){d._ownerMsg='Checking county records…';if(sheetDoor===d)openSheet(d);
 try{const r=await api('/api/app/owner?lat='+d.lat+'&lng='+d.lng);
  if(!r.configured){d._ownerMsg=r.guest?'Sign up to see owner records':'Owner records not connected yet';if(manual)toast(r.guest?'Owner records need an account':'Add a Regrid token to turn on owner records')}
  else if(r.error){d._ownerMsg=r.error}else if(!r.found){d._ownerMsg='No parcel record here'}
  else{d.owner_raw=r.owner+(r.owner2?' & '+r.owner2:'');d.owner_source=r.source;const [f,l]=splitOwner(r.owner);if(!d.first_name)d.first_name=f;if(!d.last_name)d.last_name=l;if(r.address&&!d.address)d.address=r.address;if(r.city&&!d.city)d.city=r.city;if(r.zip&&!d.zip)d.zip=r.zip;if(r.state&&!d.state)d.state=r.state;
   d._prop=Object.assign(prop(d),r.property||{});d.property=JSON.stringify(d._prop);d._ownerMsg='';
   if(d.id&&!d._new)await api('/api/app/door',{method:'POST',body:JSON.stringify({id:d.id,owner_raw:d.owner_raw,owner_source:d.owner_source,first_name:d.first_name,last_name:d.last_name,property:d.property,log:false})})}
 }catch(e){d._ownerMsg='Lookup failed'}if(sheetDoor===d)openSheet(d);findLead(d)}
async function findArea(d){if(d._areaDone)return;d._areaDone=1;try{const r=await api('/api/app/area',{method:'POST',body:JSON.stringify({lat:d.lat,lng:d.lng,tract:d._tract||''})});d._area=r;if(sheetDoor===d)openSheet(d)}catch(e){d._area={}}}
async function findLead(d){findArea(d);if(d._leadDone||!d.address||!d.zip)return;d._leadDone=1;try{const r=await api('/api/app/match',{method:'POST',body:JSON.stringify({address:d.address,zip:d.zip})});if(r.lead){d._lead=r.lead;if(sheetDoor===d)openSheet(d)}}catch(e){}}
async function openSaved(d){openSheet(d);try{const r=await api('/api/app/door?id='+d.id);Object.assign(d,r.door);if(sheetDoor===d)openSheet(d);findLead(d)}catch(e){}}
let sheetDoor=null;
function fact(p,keys,label){for(const k of keys)if(p[k]!=null&&p[k]!=='')return'<div><b>'+esc(p[k])+'</b><span>'+label+'</span></div>';return'<div><b style="color:#5E7299">—</b><span>'+label+'</span></div>'}
function orow(label,val,act){return '<div class="orow'+(act?' ed':'')+'"'+(act?' data-act="'+act+'"':'')+'><span>'+label+'</span><b>'+(val?esc(val):(act?'<i>Add</i>':'—'))+'</b></div>'}
function money(v){return v==null||v===''?'':'$'+Math.round(+String(v).replace(/[^0-9.]/g,'')).toLocaleString()}
function yrsOwned(p){const sd=p['Last sale date'];if(!sd)return'';const y=(Date.now()-Date.parse(sd))/31557600000;return isFinite(y)&&y>=0?(y<1?'Under 1 year':Math.floor(y)+' years'):''}
function floodTxt(f){if(!f)return'';if(!f.zone)return'';return'Zone '+f.zone+(f.sfha?' · High-risk':f.zone==='X'?' · Minimal risk':'')}
function sheetSignals(d,p){const s=signals(p),f=d._area&&d._area.flood,A=d._area&&d._area.area;if(f&&f.sfha)s.unshift('In a FEMA high-risk flood zone — flood insurance is usually required with a mortgage');if(A&&A.owner_pct!=null&&A.owner_pct>=70)s.push('Neighborhood is '+A.owner_pct+'% owner-occupied');if(d._lead)s.unshift('Asked for a '+(d._lead.policy_type||'insurance')+' quote — call within 5 minutes for the best contact rate');return s}
function openSheet(d){sheetDoor=d;const p=prop(d),c=d.disposition&&D[d.disposition],nm=fullName(d),LD=d._lead,it=ints(d),A=d._area||{},AR=A.area,FL=A.flood;
 const addr=d.address||d._addrMsg||'Dropped pin',ac=p['Lot size (acres)'],sq=p['Living area (sq ft)']||p['Footprint (sq ft)'];
 const phone=d.phone||(LD&&LD.phone)||'',email=d.email||(LD&&LD.email)||'',ph=String(phone).replace(/[^0-9+]/g,'');
 const act=(href,label,icon,da)=>(href?'<a href="'+href+'"'+(href.indexOf('http')===0?' target="_blank" rel="noopener"':'')+'>':'<button data-act="'+da+'">')+'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg>'+label+(href?'</a>':'</button>');
 const sig=sheetSignals(d,p),bb=[p['Bedrooms'],p['Bathrooms']].some(Boolean)?(p['Bedrooms']||'?')+' bd · '+(p['Bathrooms']||'?')+' ba':'';
 const sale=[p['Last sale date'],p['Last sale price']].filter(Boolean).join(' · ');
 const sh=$('sheet');sh.innerHTML='<div class="grab"></div><div class="shero" style="background-image:url(&quot;'+heroImg(d)+'&quot;)"><button class="xbtn" data-act="close" aria-label="Close">✕</button>'+(c?'<span class="sbadge" style="background:'+c[1]+'">'+c[0]+'</span>':LD?'<span class="sbadge" style="background:#10B981">Opted-in lead</span>':'')+'</div>'+
 '<div class="shead"><div class="t"><b>'+esc(addr)+'</b><small>'+esc([d.city,d.state].filter(Boolean).join(', ')+' '+(d.zip||''))+(p['County']?' · '+esc(p['County'])+' County':'')+'</small></div></div>'+
 '<div class="qacts">'+act(ph?'tel:'+ph:'','Call','<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>','owner')+act(ph?'sms:'+ph:'','Text','<path d="M4 4h16v12H8l-4 4z"/>','owner')+act(email?'mailto:'+email:'','Email','<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>','owner')+act('https://www.google.com/maps/dir/?api=1&destination='+d.lat+','+d.lng,'Go','<path d="M3 11l18-8-8 18-2-8z"/>')+act('https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+d.lat+','+d.lng,'Street','<circle cx="12" cy="5" r="2.5"/><path d="M12 8v7M9 21l3-6 3 6M8 12h8"/>')+act('','Copy','<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>','copy')+'</div>'+
 (LD?'<div class="optin"><span><b>● Opted-in lead</b> · '+esc(LD.policy_type||'Quote')+(LD.face_amount?' · '+esc(LD.face_amount):'')+(LD.best_time?' · Best time: '+esc(LD.best_time):'')+' · '+esc(fmtDate(LD.created_at))+'</span>'+(d.phone?'':'<button data-act="uselead">Add to record</button>')+'</div>':'')+
 '<div class="sgrp"><h4>Owner info</h4>'+orow('Name',nm||(LD?LD.first_name+' '+LD.last_name:'')||d._ownerMsg||'','owner')+orow('Email',email,'owner')+orow('Phone',phone,'owner')+(p['Owner-occupied']?orow('Lives here',p['Owner-occupied'],''):'')+(yrsOwned(p)?orow('Owned for',yrsOwned(p),''):'')+'</div>'+
 '<div class="sgrp"><h4>Property data</h4>'+orow('Address',[d.address,d.city,d.state,d.zip].filter(Boolean).join(', '),'')+orow('Acreage',ac?ac+' acres':'','')+orow('Home sq ft',sq?Number(sq).toLocaleString()+' sq ft':'','')+
  (p['Year built']?orow('Year built',p['Year built'],''):'')+(bb?orow('Beds / baths',bb,''):'')+(p['Stories']||p['Floors']?orow('Stories',p['Stories']||p['Floors'],''):'')+(p['Building type']||p['Land use']?orow('Use',p['Building type']||p['Land use'],''):'')+
  (p['Assessed value']?orow('Assessed value',p['Assessed value'],''):'')+(sale?orow('Last sale',sale,''):'')+(p['Zoning']?orow('Zoning',p['Zoning'],''):'')+(p['Parcel ID']?orow('Parcel ID',p['Parcel ID'],''):'')+
  (!p['Year built']?'<div class="note">Year built, value, sale history and acreage appear when owner records are connected.</div>':'')+'</div>'+
 '<div class="sgrp"><h4>Area &amp; risk</h4>'+(d._area?orow('Flood zone',floodTxt(FL)||(FL===null?'Unavailable':''),'')+(AR?orow('Median household income',money(AR.income),'')+orow('Median home value',money(AR.home_value),'')+orow('Owner-occupied',AR.owner_pct!=null?AR.owner_pct+'%':'','')+orow('Median age',AR.age!=null?AR.age+' yrs':'','')+(AR.year_built?orow('Typical year built',AR.year_built,''):'')+'<div class="note">Neighborhood figures are Census tract averages (ACS '+AR.year+'), not this household.</div>':orow('Neighborhood','Unavailable','')):'<div class="note">Loading flood zone and neighborhood data…</div>')+'</div>'+
 (sig.length?'<div class="sgrp"><h4>Signals</h4>'+sig.map(x=>'<div class="sig"><i></i><span>'+esc(x)+'</span></div>').join('')+'</div>':'')+
 '<div class="sgrp"><h4>Interests <em>beta</em></h4><div class="ichips">'+INTERESTS.map(x=>'<button class="ichip'+(it.includes(x)?' on':'')+'" data-int="'+esc(x)+'">'+esc(x)+'</button>').join('')+'</div><div class="note">Tag what the owner told you or asked a quote for.</div></div>'+
 ((d.appt_at||d.setter||d.notes)?'<div class="sgrp"><h4>Activity</h4>'+(d.appt_at?orow('Appointment',fmtDate(d.appt_at),''):'')+(d.setter?orow('Assigned to',d.setter,''):'')+(d.notes?'<div class="note" style="white-space:pre-wrap">'+esc(String(d.notes).split(String.fromCharCode(10)).slice(-2).join(String.fromCharCode(10)))+'</div>':'')+'</div>':'')+
 '<div class="chips">'+ORDER.map(k=>'<button class="chip '+(d.disposition===k?'sel':'')+'" data-st="'+k+'"><i style="background:'+D[k][1]+'"></i>'+D[k][0]+'</button>').join('')+'</div>'+
 '<div class="sbtns"><button class="btn" data-act="profile">Full profile</button>'+(d.id?'':'<button class="btn ghost" data-act="save">Save pin</button>')+'</div>';
 sh.classList.add('on');
 sh.querySelectorAll('[data-act]').forEach(el=>el.onclick=()=>{const a=el.dataset.act;if(a==='close')closeSheet();else if(a==='profile')openProfile();else if(a==='save')savePin();else if(a==='uselead')useLead();else if(a==='owner')editOwner();else if(a==='copy'){const t=[d.address,d.city,d.state,d.zip].filter(Boolean).join(', ');navigator.clipboard.writeText(t).then(()=>toast('Address copied'),()=>toast(t))}});
 sh.querySelectorAll('[data-st]').forEach(el=>el.onclick=()=>setDisp(el.dataset.st));
 sh.querySelectorAll('[data-int]').forEach(el=>el.onclick=()=>toggleInt(el.dataset.int));
 if(!d._areaDone)findArea(d)}
async function saveFields(d,b){Object.assign(d,b);if(d.id)await api('/api/app/door',{method:'POST',body:JSON.stringify(Object.assign({id:d.id,log:false},b))});else await persist(d,b)}
async function toggleInt(x){const d=sheetDoor,it=ints(d),i=it.indexOf(x);if(i>=0)it.splice(i,1);else it.push(x);try{await saveFields(d,{interests:JSON.stringify(it)})}catch(e){toast(e.message)}openSheet(d)}
async function useLead(){const d=sheetDoor,LD=d._lead;if(!LD)return;const it=ints(d);if(!it.includes('Life insurance'))it.push('Life insurance');try{await saveFields(d,{first_name:LD.first_name,last_name:LD.last_name,email:LD.email,phone:LD.phone,interests:JSON.stringify(it)});toast('Added to record')}catch(e){toast(e.message)}openSheet(d)}
function closeSheet(){$('sheet').classList.remove('on');if(pending){pending.marker.remove();pending=null}sheetDoor=null}
function payload(d){return{lat:d.lat,lng:d.lng,address:d.address,city:d.city,state:d.state,zip:d.zip,owner_raw:d.owner_raw,owner_source:d.owner_source,first_name:d.first_name,last_name:d.last_name,osm_id:d.osm_id,property:JSON.stringify(prop(d))}}
async function persist(d,extra){const body=Object.assign(d.id?{id:d.id}:payload(d),extra||{});const r=await api('/api/app/door',{method:'POST',body:JSON.stringify(body)});d.id=r.id;d._new=false;if(pending){pending.marker.remove();pending=null}
 const i=doors.findIndex(x=>x.id===r.id);if(i>=0)doors[i]=Object.assign(doors[i],d);else doors.push(Object.assign({},d));drawPins();drawHomes();return r.id}
async function savePin(){try{await persist(sheetDoor);openSheet(sheetDoor);toast('Pin saved')}catch(e){toast(e.message)}}
async function openProfile(){const d=sheetDoor;try{const id=d.id||await persist(d);closeSheet();openDetail(id)}catch(e){toast(e.message)}}
async function setDisp(k){const d=sheetDoor;if(!d)return;try{await persist(d,{disposition:k});d.disposition=k;const i=doors.findIndex(x=>x.id===d.id);if(i>=0)doors[i].disposition=k;drawPins();openSheet(d);toast(D[k][0]+' saved');if(k==='APPT')setTimeout(()=>openDetail(d.id,true),350)}catch(e){toast(e.message)}}
function editOwner(){const d=sheetDoor;modal('<h3>Owner info</h3><label>First name</label><input id="mf" value="'+esc(d.first_name||'')+'"><label>Last name</label><input id="ml" value="'+esc(d.last_name||'')+'"><label>Email</label><input id="me" type="email" value="'+esc(d.email||'')+'"><label>Phone</label><input id="mp" type="tel" value="'+esc(d.phone||'')+'"><p class="note">Add contact info the owner gave you or that came from an opted-in lead.</p><button class="btn" id="msave">Save</button>',async()=>{await saveFields(d,{first_name:$('mf').value.trim(),last_name:$('ml').value.trim(),email:$('me').value.trim(),phone:$('mp').value.trim()});openSheet(d)})}
/* controls */
$('fDrop').onclick=()=>{dropMode=!dropMode;$('fDrop').classList.toggle('on',dropMode);toast(dropMode?'Tap anywhere to drop a pin':'Pin drop off')};
$('fLocate').onclick=()=>{if(!navigator.geolocation)return toast('Location not available');navigator.geolocation.getCurrentPosition(p=>{map.setView([p.coords.latitude,p.coords.longitude],19);L.circleMarker([p.coords.latitude,p.coords.longitude],{radius:8,color:'#fff',weight:3,fillColor:'#00FFEC',fillOpacity:1}).addTo(map)},()=>toast('Allow location access to use this'),{enableHighAccuracy:true})};
$('fLayer').onclick=()=>{useSat=!useSat;$('fLayer').classList.toggle('on',useSat);if(useSat){dark.remove();sat.addTo(map);satLabels.addTo(map)}else{sat.remove();satLabels.remove();dark.addTo(map)}};
let st;$('sq').oninput=()=>{clearTimeout(st);st=setTimeout(async()=>{const q=$('sq').value.trim(),box=$('sres');if(q.length<4){box.style.display='none';return}
 try{const r=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=us&limit=5&q='+encodeURIComponent(q));const j=await r.json();
 box.innerHTML=j.map((x,i)=>'<div data-i="'+i+'">'+esc(x.display_name)+'</div>').join('');box.style.display=j.length?'block':'none';box.querySelectorAll('div').forEach(el=>el.onclick=()=>{const x=j[+el.dataset.i];map.setView([+x.lat,+x.lon],19);box.style.display='none';$('sq').value='';$('sq').blur();setTimeout(()=>dropPin(+x.lat,+x.lon),600)})}catch(e){}},450)};
$('fFilter').onclick=()=>{const opts=[['HOME','All homes','#00FFEC'],['SAVED','Saved, no status','#ffffff']].concat(ORDER.map(k=>[k,D[k][0],D[k][1]]));
 modal('<h3>Show on map</h3><div class="chips" style="flex-wrap:wrap;padding:6px 0">'+opts.map(o=>'<button class="chip '+(filter.has(o[0])?'sel':'')+'" data-k="'+o[0]+'"><i style="background:'+o[2]+'"></i>'+o[1]+'</button>').join('')+'</div><button class="btn ghost" id="fclear">Show everything</button><button class="btn" id="msave">Done</button>',()=>{drawPins();drawHomes();$('fFilter').classList.toggle('on',filter.size>0)},()=>{
 document.querySelectorAll('#mbody .chip').forEach(b=>b.onclick=()=>{const k=b.dataset.k;filter.has(k)?filter.delete(k):filter.add(k);b.classList.toggle('sel')});$('fclear').onclick=()=>{filter.clear();closeModal();drawPins();drawHomes();$('fFilter').classList.remove('on')}})};
/* ---------- modal ---------- */
function modal(h,onSave,after){$('mbody').innerHTML=h;$('modal').classList.add('on');if(after)after();const s=$('msave');if(s)s.onclick=async()=>{try{await onSave()}catch(e){toast(e.message)}closeModal()}}
function closeModal(){$('modal').classList.remove('on')}$('modal').onclick=e=>{if(e.target.id==='modal')closeModal()};
/* ---------- leads ---------- */
let cstatus='',cq='';
async function renderLeads(){const v=$('v-leads');if(!v.dataset.built){v.dataset.built=1;
 v.innerHTML='<div class="hdr"><h1>Leads</h1><div class="sub">Every person and home you are working</div><input id="cq" placeholder="Search name or address" type="search"><div class="stchips" id="cchips"></div></div><div id="clist"></div>';
 $('cq').oninput=()=>{clearTimeout($('cq')._t);$('cq')._t=setTimeout(()=>{cq=$('cq').value;renderLeads()},300)}}
 $('cchips').innerHTML=ORDER.map(k=>'<button class="chip '+(cstatus===k?'sel':'')+'" onclick="cstatus=cstatus===\\''+k+'\\'?\\'\\':\\''+k+'\\';renderLeads()"><i style="background:'+D[k][1]+'"></i>'+D[k][0]+'</button>').join('');
 try{const r=await api('/api/app/customers?status='+cstatus+'&q='+encodeURIComponent(cq));
 $('clist').innerHTML=r.customers.length?r.customers.map(c=>'<div class="row" onclick="openDetail('+c.id+')"><div class="dot" style="background:'+D[c.disposition][1]+'">'+esc(initials(c))+'</div><div class="t"><b>'+esc(fullName(c)||c.address||'Home')+'</b><small><span style="color:'+D[c.disposition][1]+';font-weight:700">'+D[c.disposition][0]+'</span> · '+esc([c.address,c.city].filter(Boolean).join(', '))+(c.appt_at?'<br>Appointment '+fmtDate(c.appt_at):'')+'</small></div><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5E7299" stroke-width="2.4" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></div>').join(''):'<div class="empty">No leads yet.<br>Tap any home on the map and give it a status.</div>'}catch(e){}}
function fmtDate(s){if(!s)return'';const d=new Date(s.includes('T')?s:s.replace(' ','T')+'Z');if(isNaN(d))return s;return d.toLocaleString([], {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})}
/* ---------- profile ---------- */
let dcur=null,dtab='prof';
async function openDetail(id,editAppt){const r=await api('/api/app/door?id='+id);dcur=r;dtab='prof';renderDetail();$('detail').classList.add('on');$('detail').scrollTop=0;if(editAppt)editField('appt_at')}
function heroImg(d){const dx=0.00045,dy=0.00022;return ESRI+'World_Imagery/MapServer/export?bbox='+(d.lng-dx)+','+(d.lat-dy)+','+(d.lng+dx)+','+(d.lat+dy)+'&bboxSR=4326&imageSR=3857&size=900,420&format=jpg&f=image'}
function signals(p){const s=[],y=parseInt(p['Year built']),now=new Date().getFullYear();
 if(y){const a=now-y;s.push('Home is about '+a+' years old'+(a>=20?' — roof, windows and HVAC may be due':''));if(a>=15&&a<=40)s.push('Good age range for solar and battery upgrades')}
 const sd=p['Last sale date'];if(sd){const yrs=(Date.now()-Date.parse(sd))/31557600000;if(yrs>=0&&yrs<2)s.push('Sold within the last 2 years — new homeowner (insurance, home services, security)');else if(yrs>=10)s.push('Same owner for '+Math.floor(yrs)+'+ years — likely has equity')}
 if(p['Owner-occupied']==='Likely not')s.push('Owner may not live here — mailing address differs (landlord or investor)');
 return s}
function renderDetail(){const d=dcur.door,p=prop(d),c=D[d.disposition];const nm=fullName(d);
 const kv=o=>'<div class="kv">'+Object.entries(o).map(([k,v])=>'<div><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>').join('')+'</div>';
 const ed=(k,label,val)=>'<div class="ed" onclick="editField(\\''+k+'\\')"><span>'+label+'</span><b>'+esc(val||'—')+'</b></div>';
 let body='';
 if(dtab==='prof'){const owner={'Owner on record':d.owner_raw||'Not looked up'};if(d.owner_source)owner['Source']=d.owner_source;
  const sig=signals(p);
  body='<div class="sec"><h3>Owner <button class="mini" onclick="relookup()">'+(d.owner_raw?'Refresh':'Look up')+'</button></h3>'+kv(owner)+'</div>'+
  '<div class="sec" style="padding-top:0"><h3>Property records</h3>'+(Object.keys(p).length?kv(p):'<div class="empty" style="padding:16px">No property record yet. Tap Look up to pull county records.</div>')+'</div>'+
  (sig.length?'<div class="sec" style="padding-top:0"><h3>Signals</h3>'+sig.map(x=>'<div class="sig"><i></i><span>'+esc(x)+'</span></div>').join('')+'<div class="note">Based on public property records only.</div></div>':'')+
  '<div class="sec" style="padding-top:0"><h3>Lead</h3><div class="kv">'+ed('disposition','Status',c?c[0]:'')+ed('appt_at','Appointment',d.appt_at?fmtDate(d.appt_at):'')+ed('project_type','Interested in',d.project_type)+ed('setter','Assigned to',d.setter)+ed('closer','Closer',d.closer)+ed('avg_bill','Monthly bill',d.avg_bill?'$'+d.avg_bill:'')+ed('utility','Utility',d.utility)+ed('system_size','Deal size',d.system_size)+'</div></div>'}
 else if(dtab==='contact')body='<div class="form"><label>First name</label><input id="ef_first_name" value="'+esc(d.first_name||'')+'"><label>Last name</label><input id="ef_last_name" value="'+esc(d.last_name||'')+'"><label>Phone</label><input id="ef_phone" type="tel" value="'+esc(d.phone||'')+'"><label>Email</label><input id="ef_email" type="email" value="'+esc(d.email||'')+'"><label>Address</label><input id="ef_address" value="'+esc(d.address||'')+'"><div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px"><div><label>City</label><input id="ef_city" value="'+esc(d.city||'')+'"></div><div><label>State</label><input id="ef_state" value="'+esc(d.state||'')+'"></div><div><label>ZIP</label><input id="ef_zip" value="'+esc(d.zip||'')+'"></div></div><button class="btn" onclick="saveCust()">Save contact</button><p class="note">Add a phone or email only when the person gives it to you or it comes from an opted-in lead.</p></div>';
 else body='<div class="form" style="padding-bottom:0"><label>Add a note</label><textarea id="enote" rows="3" placeholder="What happened?"></textarea><button class="btn" onclick="addNote()">Save note</button></div>'+(d.notes?'<div class="sec"><h3>Notes</h3><div style="white-space:pre-wrap;font-size:14px;line-height:1.55">'+esc(d.notes)+'</div></div>':'')+
  '<div class="sec hist"><h3>History</h3>'+(dcur.knocks.map(k=>'<div><span class="dot" style="width:34px;height:34px;font-size:10px;background:'+(D[k.disposition]||['','#64748B'])[1]+'">'+esc(k.disposition)+'</span><span>'+esc((D[k.disposition]||[k.disposition])[0])+(k.note?' — '+esc(k.note):'')+'<small>'+esc(k.rep||'')+' · '+fmtDate(k.created_at)+'</small></span></div>').join('')||'<div style="color:var(--mut)">No activity yet.</div>')+'</div>';
 const act=(href,label,icon,onclick)=>(href?'<a href="'+href+'"'+(href.startsWith('http')?' target="_blank" rel="noopener"':'')+'>':'<button onclick="'+onclick+'">')+'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg>'+label+(href?'</a>':'</button>');
 $('detail').innerHTML='<div class="hero" style="background-image:url(\\''+heroImg(d)+'\\')"><button class="back" onclick="closeDetail()" aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button></div>'+
 '<div class="dname"><div class="av">'+esc(initials(d))+'</div><div><h2>'+esc(nm||d.address||'Home')+'</h2><div>'+esc((nm?d.address+', ':'')+[d.city,d.state].filter(Boolean).join(', ')+' '+(d.zip||''))+'</div>'+(c?'<div style="color:'+c[1]+';font-weight:700;font-size:13px">● '+c[0]+'</div>':'')+'</div></div>'+
 '<div class="acts">'+act(d.phone?'tel:'+d.phone:'','Call','<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',"dtab='contact';renderDetail();toast('Add a phone number first')")+act(d.phone?'sms:'+d.phone:'','Text','<path d="M4 4h16v12H8l-4 4z"/>',"dtab='contact';renderDetail();toast('Add a phone number first')")+act(d.email?'mailto:'+d.email:'','Email','<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',"dtab='contact';renderDetail();toast('Add an email first')")+act('https://www.google.com/maps/dir/?api=1&destination='+d.lat+','+d.lng,'Directions','<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>')+act('','Share','<path d="M12 3v12M7 8l5-5 5 5M5 13v8h14v-8"/>','shareDoor()')+'</div>'+
 '<div class="dtabs"><button class="'+(dtab==='prof'?'on':'')+'" onclick="dtab=\\'prof\\';renderDetail()">Profile</button><button class="'+(dtab==='contact'?'on':'')+'" onclick="dtab=\\'contact\\';renderDetail()">Contact</button><button class="'+(dtab==='act'?'on':'')+'" onclick="dtab=\\'act\\';renderDetail()">Activity</button></div>'+body}
function closeDetail(){$('detail').classList.remove('on');if(cur==='leads')renderLeads();if(cur==='cal')renderCal();if(cur==='map')loadDoors()}
async function saveDoor(b){await api('/api/app/door',{method:'POST',body:JSON.stringify(Object.assign({id:dcur.door.id,log:false},b))});const r=await api('/api/app/door?id='+dcur.door.id);dcur=r;renderDetail()}
function editField(k){const d=dcur.door;let h='';
 if(k==='disposition')h='<h3>Status</h3><select id="mv"><option value="">No status</option>'+ORDER.map(x=>'<option value="'+x+'" '+(d.disposition===x?'selected':'')+'>'+D[x][0]+'</option>').join('')+'</select>';
 else if(k==='appt_at'){const v=d.appt_at?d.appt_at.slice(0,16):'';h='<h3>Appointment</h3><input id="mv" type="datetime-local" value="'+esc(v)+'">'}
 else if(k==='project_type')h='<h3>Interested in</h3><select id="mv">'+['','Life insurance','Solar','Roofing','Home security','HVAC','Windows','Pest control','Internet / TV','Real estate','Other'].map(x=>'<option '+(d.project_type===x?'selected':'')+'>'+x+'</option>').join('')+'</select>';
 else{const Lb={system_size:'Deal size',avg_bill:'Monthly bill ($)',setter:'Assigned to',closer:'Closer',utility:'Utility'};h='<h3>'+Lb[k]+'</h3><input id="mv" '+(k==='avg_bill'?'inputmode="decimal"':'')+' value="'+esc(d[k]||(k==='setter'&&!d.setter?REP:''))+'">'}
 modal(h+'<button class="btn" id="msave">Save</button>',async()=>{const v=$('mv').value.trim();const b={};if(k==='disposition'){if(!v)return;b.log=true;b.disposition=v}else b[k]=v;if(k==='appt_at'&&v&&d.disposition!=='APPT'&&d.disposition!=='SOLD'){b.disposition='APPT';b.log=true}if(k==='appt_at'&&v&&!d.setter)b.setter=REP;await saveDoor(b);toast('Saved')})}
async function saveCust(){const b={};['first_name','last_name','phone','email','address','city','state','zip'].forEach(k=>b[k]=$('ef_'+k).value.trim());await saveDoor(b);toast('Saved')}
async function addNote(){const t=$('enote').value.trim();if(!t)return;const n=(dcur.door.notes?dcur.door.notes+'\\n':'')+new Date().toLocaleDateString()+' '+REP+': '+t;await saveDoor({notes:n});toast('Note saved')}
async function relookup(){const d=dcur.door;const tmp={lat:d.lat,lng:d.lng,id:d.id,first_name:d.first_name,last_name:d.last_name,property:d.property};await lookupOwner(tmp,true);if(tmp.owner_raw){const r=await api('/api/app/door?id='+d.id);dcur=r;renderDetail();toast('Records updated')}else if(tmp._ownerMsg)toast(tmp._ownerMsg)}
async function shareDoor(){const d=dcur.door;const t=(fullName(d)?fullName(d)+' — ':'')+[d.address,d.city,d.state].filter(Boolean).join(', ')+(d.appt_at?' — Appt '+fmtDate(d.appt_at):'');try{if(navigator.share)await navigator.share({title:'CurrentFlo',text:t});else{await navigator.clipboard.writeText(t);toast('Copied')}}catch(e){}}
/* ---------- calendar ---------- */
async function renderCal(){const v=$('v-cal');v.innerHTML='<div class="hdr"><h1>Calendar</h1><div class="sub">Upcoming appointments</div></div><div id="calist"><div class="empty">Loading…</div></div>';
 try{const r=await api('/api/app/appointments');if(!r.appointments.length){$('calist').innerHTML='<div class="empty">No appointments yet.<br>Give any home the Appointment status to schedule one.</div>';return}
 let last='',h='';r.appointments.forEach(a=>{const d=new Date(a.appt_at.includes('T')?a.appt_at:a.appt_at.replace(' ','T')+'Z');const day=isNaN(d)?a.appt_at.slice(0,10):d.toLocaleDateString([], {weekday:'long',month:'short',day:'numeric'});
  if(day!==last){h+='<div style="padding:16px 18px 6px;font-weight:700;color:var(--turq);font-size:12px;text-transform:uppercase;letter-spacing:.08em">'+esc(day)+'</div>';last=day}
  h+='<div class="row" onclick="openDetail('+a.id+')"><div class="dot" style="background:#2E6BFF;color:#fff;font-size:11px">'+(isNaN(d)?'':d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}).replace(' ',''))+'</div><div class="t"><b>'+esc(fullName(a)||a.address)+'</b><small>'+esc(a.address||'')+(a.city?', '+esc(a.city):'')+'<br>'+esc([a.project_type,a.setter&&'Assigned: '+a.setter].filter(Boolean).join(' · '))+'</small></div></div>'});$('calist').innerHTML=h}catch(e){}}
/* ---------- today ---------- */
async function renderHome(){const v=$('v-home');v.innerHTML='<div class="hdr"><h1>Hey '+esc((REP||'there').split(' ')[0])+'</h1><div class="sub">'+new Date().toLocaleDateString([], {weekday:'long',month:'long',day:'numeric'})+'</div></div><div class="stats" id="hstats"></div><div class="sec"><h3>Team activity · 7 days</h3><div class="lb" id="hlb"></div><button class="btn" onclick="go(\\'map\\')">Open the map</button></div>';
 try{const r=await api('/api/app/stats');const t={};r.today.forEach(x=>t[x.disposition]=x.n);const all=r.today.reduce((a,x)=>a+x.n,0);
 $('hstats').innerHTML='<div class="stat hi"><b>'+all+'</b><span>Homes worked today</span></div><div class="stat"><b>'+(t.LEAD||0)+'</b><span>New leads</span></div><div class="stat"><b>'+(t.APPT||0)+'</b><span>Appointments</span></div><div class="stat"><b>'+(t.SOLD||0)+'</b><span>Customers</span></div>';
 $('hlb').innerHTML=r.board.length?r.board.map((b,i)=>'<div><span class="r" style="'+(i===0?'background:var(--grad)':'')+'">'+(i+1)+'</span><span class="n">'+esc(b.rep)+'</span><small>'+b.appts+' appts · '+b.leads+' leads · '+b.doors+' homes</small></div>').join(''):'<div style="color:var(--mut)">No activity this week yet.</div>'}catch(e){}}
/* ---------- more ---------- */
function renderMore(){const link=(t,s,h)=>'<a class="row" style="text-decoration:none;color:inherit" href="'+h+'"><div class="t"><b style="font-size:16px">'+t+'</b><small>'+s+'</small></div><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5E7299" stroke-width="2.4" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></a>';
 $('v-more').innerHTML='<div class="hdr"><h1>More</h1><div class="sub">'+(ME.guest?'Guest mode':esc(ME.name)+' · '+esc(ME.team)+(ME.role==='owner'?' (owner)':''))+'</div></div>'+
 (ME.guest?'<div class="sec"><h3>Keep your work</h3><p style="color:var(--mut);font-size:14px;line-height:1.5;margin:0">Create an account and everything you added as a guest stays with you. Accounts also unlock owner records.</p><button class="btn" onclick="showAuth(\\'signup\\')">Sign up</button></div>':'')+
 (ME.team_code?'<div class="sec"><h3>Invite your team</h3><p style="color:var(--mut);font-size:14px;line-height:1.5;margin:0 0 10px">Teammates join by entering this code when they sign up.</p><div style="display:flex;gap:8px"><input readonly value="'+esc(ME.team_code)+'" style="flex:1;padding:12px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.05);font:600 18px Space Grotesk;letter-spacing:.08em"><button class="btn" style="width:auto;margin:0;padding:0 18px" onclick="navigator.clipboard.writeText(\\''+esc(ME.team_code)+'\\').then(()=>toast(\\'Copied\\'),()=>toast(\\'Copy failed\\'))">Copy</button></div></div>':'')+
 link('Settings','Profile, addresses, team and security','#settings')+link('CRM','Contacts, pipeline, follow-ups and lead inbox','/crm')+link('Buy leads','Exclusive and shared leads in your area','/buyers')+link('People Search','Find business contacts','/search')+link('Life insurance quote form','Where opted-in leads come from','/insurance')+link('Opt-out page','Remove a person from CurrentFlo','/optout')+link('CurrentFlo.com','','/')+
 '<div class="sec"><button class="btn ghost" style="color:#FF8A8A" onclick="logout()">'+(ME.guest?'Leave guest mode':'Log out')+'</button><p class="note" style="margin-top:16px">Homes come from the FEMA/ORNL USA Structures dataset and OpenStreetMap. Owner and property facts come from county assessor records. Marking a home Do Not Contact adds it to the CurrentFlo suppression list.</p></div>'}
/* ---------- settings ---------- */
let SET=null,SADDR=null;
function stIn(id,l,v,ph,t){return '<label for="'+id+'">'+l+'</label><input id="'+id+'" type="'+(t||'text')+'" placeholder="'+esc(ph||'')+'" value="'+esc(v||'')+'">'}
function stPost(p,b){return api(p,{method:'POST',body:JSON.stringify(b||{})})}
function stVal(id){const e=$(id);return e?e.value:''}
function stChk(id){const e=$(id);return !!(e&&e.checked)}
document.addEventListener('click',e=>{const a=e.target&&e.target.closest?e.target.closest('a[href="#settings"]'):null;if(a){e.preventDefault();go('settings')}});
async function renderSettings(){
 const v=$('v-settings');
 v.innerHTML='<div class="hdr"><h1>Settings</h1><div class="sub">Loading...</div></div>';
 try{SET=await api('/api/app/settings')}catch(e){v.innerHTML='<div class="hdr"><h1>Settings</h1><div class="sub">Could not load settings.</div></div><div class="sec"><button class="btn ghost" id="st_back">Back</button></div>';const b=$('st_back');if(b)b.onclick=()=>go('more');return}
 SADDR=null;stRender()}
function stRender(){
 const v=$('v-settings'),S=SET,p=S.profile||{};
 if(S.guest){v.innerHTML='<div class="hdr"><h1>Settings</h1><div class="sub">Guest mode</div></div><div class="sec"><p style="color:var(--mut);font-size:14px;line-height:1.5;margin:0">Create an account to save your details, addresses and team settings.</p><button class="btn" id="st_up">Sign up</button><button class="btn ghost" id="st_back">Back</button></div>';$('st_up').onclick=()=>showAuth('signup');$('st_back').onclick=()=>go('more');return}
 let h='<div class="hdr"><h1>Settings</h1><div class="sub">'+esc(S.name)+' &middot; '+esc(S.team.name)+(S.role==='owner'?' (owner)':'')+'</div></div><div class="form">';
 h+='<div class="sec" style="padding:0"><h3>Personal details</h3>'+stIn('st_email','Email',S.email,'','email').replace('<input ','<input disabled ')+stIn('st_name','Name',S.name,'Full name')+stIn('st_phone','Phone',p.phone,'+1 503 555 0100','tel')+stIn('st_title','Job title',p.title,'Title')+stIn('st_company','Company',p.company,'Company')+stIn('st_web','Website',p.website,'https://')+stIn('st_tz','Time zone',p.timezone,'America/Los_Angeles')+'<label for="st_bio">About you</label><textarea id="st_bio" rows="3">'+esc(p.bio||'')+'</textarea>';
 h+='<label>Email me about</label><label style="display:flex;gap:10px;align-items:center;margin:8px 0;font-weight:500"><input type="checkbox" id="st_n1" style="width:auto" '+(p.notify_leads!==false?'checked':'')+'> New leads and appointments</label><label style="display:flex;gap:10px;align-items:center;margin:8px 0;font-weight:500"><input type="checkbox" id="st_n2" style="width:auto" '+(p.notify_appts!==false?'checked':'')+'> Appointment reminders</label><label style="display:flex;gap:10px;align-items:center;margin:8px 0;font-weight:500"><input type="checkbox" id="st_n3" style="width:auto" '+(p.notify_weekly?'checked':'')+'> Weekly summary</label>';
 h+='<h3 style="margin-top:22px">Billing contact</h3>'+stIn('st_bn','Billing name',p.billing_name,'Name on invoices')+stIn('st_be','Billing email',p.billing_email,'billing@example.com','email')+'<p style="color:var(--mut);font-size:13px;line-height:1.5;margin:10px 0 0">CurrentFlo does not take card payments yet. When it does, you will add and manage cards here. Nothing about cards is stored today.</p><button class="btn" id="st_save">Save details</button></div>';
 h+='<div class="sec" style="padding:22px 0 0"><h3>Addresses</h3>';
 (S.addresses||[]).forEach(a=>{const line=[a.line1,a.line2,a.city+(a.region?', '+a.region:'')+(a.postal?' '+a.postal:''),a.country].filter(Boolean).map(esc).join(' &middot; ');
  h+='<div class="row" style="display:block;margin-bottom:10px"><div class="t"><b>'+esc((a.label||a.kind)+(a.name?' - '+a.name:''))+(a.is_default?' <span style="color:#10B981;font-size:12px">default</span>':'')+'</b><small>'+line+'</small></div><div style="display:flex;gap:8px;margin-top:8px">'+(a.is_default?'':'<button class="btn ghost" style="margin:0;padding:10px" data-act="def" data-id="'+a.id+'">Make default</button>')+'<button class="btn ghost" style="margin:0;padding:10px" data-act="edit" data-id="'+a.id+'">Edit</button><button class="btn ghost" style="margin:0;padding:10px;color:#FF8A8A" data-act="del" data-id="'+a.id+'">Delete</button></div></div>'});
 if(!(S.addresses||[]).length&&!SADDR)h+='<p style="color:var(--mut);font-size:14px;margin:0">No addresses yet.</p>';
 if(!SADDR)h+='<button class="btn ghost" id="st_addnew">Add an address</button>';
 else{const e=SADDR;h+='<div style="margin-top:8px"><b>'+(e.id?'Edit address':'New address')+'</b><label for="st_k">Type</label><select id="st_k">'+['home','work','billing','shipping','other'].map(k=>'<option value="'+k+'"'+((e.kind||'home')===k?' selected':'')+'>'+k+'</option>').join('')+'</select>'+stIn('st_al','Label',e.label,'e.g. Home')+stIn('st_an','Name',e.name,'Name on the address')+stIn('st_a1','Street',e.line1,'Street address')+stIn('st_a2','Apartment / suite',e.line2,'Optional')+stIn('st_ac','City',e.city,'City')+stIn('st_ar','State / region',e.region,'State')+stIn('st_az','Postal code',e.postal,'Postal code')+stIn('st_ay','Country',e.country,'e.g. US')+stIn('st_ap','Phone',e.phone,'Optional','tel')+'<button class="btn" id="st_asave">Save address</button><button class="btn ghost" id="st_acancel">Cancel</button></div>'}
 h+='</div>';
 const T=S.team;
 h+='<div class="sec" style="padding:22px 0 0"><h3>Team</h3>';
 if(T.owner)h+=stIn('st_tn','Team name',T.name,'Team name')+'<button class="btn ghost" id="st_tsave">Save team name</button>'+(T.code?'<label>Invite code</label><div style="display:flex;gap:8px"><input readonly value="'+esc(T.code)+'" style="flex:1"><button class="btn ghost" style="width:auto;margin:0;padding:0 16px" id="st_tnew">New code</button></div><p style="color:var(--mut);font-size:13px;margin:8px 0 0">A new code stops the old one from working for new sign-ups. Teammates already in the team stay.</p>':'');
 else h+='<p style="color:var(--mut);font-size:14px;margin:0 0 6px">'+esc(T.name)+'. Only the owner can change team settings.</p>';
 h+='<label>Members</label>'+(T.members||[]).map(m=>'<div class="row" style="display:block;margin-bottom:6px"><div class="t"><b>'+esc(m.name||'Member')+'</b><small>'+esc(m.role)+(m.email?' &middot; '+esc(m.email):'')+'</small></div></div>').join('')+'</div>';
 h+='<div class="sec" style="padding:22px 0 0"><h3>Security</h3>'+stIn('st_cp','Current password','','Current password','password')+stIn('st_np','New password','','8 or more characters','password')+'<button class="btn" id="st_pw">Change password</button><p style="color:var(--mut);font-size:13px;line-height:1.5;margin:10px 0 0">Changing your password signs out your other devices.</p><button class="btn ghost" id="st_so">Sign out other devices ('+Math.max(0,(S.sessions||1)-1)+')</button></div>';
 h+='<div class="sec" style="padding:22px 0 0"><h3>Your data</h3><button class="btn ghost" id="st_ex">Download my details</button><button class="btn ghost" id="st_back">Back to More</button></div></div>';
 v.innerHTML=h;
 const on=(id,f)=>{const e=$(id);if(e)e.onclick=async()=>{try{await f()}catch(x){if(x.message!=='auth')toast(x.message)}}};
 on('st_back',()=>go('more'));
 on('st_save',async()=>{await stPost('/api/app/settings/profile',{name:stVal('st_name'),phone:stVal('st_phone'),title:stVal('st_title'),company:stVal('st_company'),website:stVal('st_web'),timezone:stVal('st_tz'),bio:stVal('st_bio'),billing_name:stVal('st_bn'),billing_email:stVal('st_be'),notify_leads:stChk('st_n1'),notify_appts:stChk('st_n2'),notify_weekly:stChk('st_n3')});ME.name=stVal('st_name');toast('Saved');SET=await api('/api/app/settings');stRender()});
 on('st_addnew',()=>{SADDR={};stRender()});
 on('st_acancel',()=>{SADDR=null;stRender()});
 on('st_asave',async()=>{await stPost('/api/app/settings/address',{id:SADDR&&SADDR.id,kind:stVal('st_k'),label:stVal('st_al'),name:stVal('st_an'),line1:stVal('st_a1'),line2:stVal('st_a2'),city:stVal('st_ac'),region:stVal('st_ar'),postal:stVal('st_az'),country:stVal('st_ay'),phone:stVal('st_ap')});toast('Address saved');SADDR=null;SET=await api('/api/app/settings');stRender()});
 v.querySelectorAll('[data-act]').forEach(b=>{b.onclick=async()=>{const id=+b.getAttribute('data-id'),act=b.getAttribute('data-act');try{
  if(act==='edit'){SADDR=(SET.addresses||[]).find(a=>a.id===id)||{};stRender();return}
  if(act==='def')await stPost('/api/app/settings/address/default',{id});
  if(act==='del'){if(!confirm('Delete this address?'))return;await stPost('/api/app/settings/address/delete',{id})}
  SET=await api('/api/app/settings');stRender()}catch(x){if(x.message!=='auth')toast(x.message)}}});
 on('st_tsave',async()=>{await stPost('/api/app/settings/team',{name:stVal('st_tn')});toast('Team name saved');SET=await api('/api/app/settings');stRender()});
 on('st_tnew',async()=>{if(!confirm('Create a new invite code? The old code will stop working for new sign-ups.'))return;const r=await stPost('/api/app/settings/team/code',{});toast('New code: '+r.code);SET=await api('/api/app/settings');stRender()});
 on('st_pw',async()=>{const r=await stPost('/api/app/settings/password',{current:stVal('st_cp'),next:stVal('st_np')});toast('Password changed'+(r.signed_out?' - '+r.signed_out+' other device(s) signed out':''));SET=await api('/api/app/settings');stRender()});
 on('st_so',async()=>{const r=await stPost('/api/app/settings/signout-all',{});toast(r.signed_out?r.signed_out+' device(s) signed out':'No other devices were signed in');SET=await api('/api/app/settings');stRender()});
 on('st_ex',async()=>{const d=await stPost('/api/app/settings/export',{});const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.download='currentflo-details.json';document.body.appendChild(a);a.click();document.body.removeChild(a);toast('Downloaded')});
}

/* ---------- boot ---------- */
async function boot(){try{const r=await fetch('/api/auth/me',{headers:{authorization:'Bearer '+TOKEN}});if(!r.ok)throw 0;ME=await r.json();REP=ME.name}catch(e){return showAuth('home')}
 if(!map)initMap();else refresh();go('map');if(ME.guest)toast('Guest mode: a private sandbox')}
if(TOKEN)boot();else showAuth('home');
</script></body></html>
`;

// ---------- settings: profile, addresses, team, password and sessions ----------
let settingsReady = false;
async function settingsTables(db) {
  if (settingsReady) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS user_settings (user_id INTEGER PRIMARY KEY, data TEXT, updated_at TEXT)"),
    db.prepare("CREATE TABLE IF NOT EXISTS user_addresses (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, kind TEXT, label TEXT, name TEXT, line1 TEXT, line2 TEXT, city TEXT, region TEXT, postal TEXT, country TEXT, phone TEXT, is_default INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))"),
  ]);
  settingsReady = true;
}
const sClean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const sParse = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
const S_KINDS = ["home", "work", "billing", "shipping", "other"];
const S_TEXT = { phone: 30, title: 80, company: 80, website: 200, bio: 400, billing_name: 80, billing_email: 120 };
function sValidTz(tz) { if (!tz) return true; try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch (e) { return false; } }
function sProfileFrom(b) {
  const o = {};
  for (const k of Object.keys(S_TEXT)) o[k] = sClean(b[k], S_TEXT[k]);
  if (o.phone && !/^[0-9+()\-.\s]{3,30}$/.test(o.phone)) return { error: "Phone numbers can only use digits, spaces and + ( ) - ." };
  if (o.website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(o.website)) return { error: "Website must start with http:// or https://." };
  if (o.billing_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.billing_email)) return { error: "Billing email doesn't look right." };
  o.timezone = sClean(b.timezone, 60);
  if (!sValidTz(o.timezone)) return { error: "That time zone isn't recognized (try America/Los_Angeles)." };
  o.notify_leads = b.notify_leads !== false;
  o.notify_appts = b.notify_appts !== false;
  o.notify_weekly = b.notify_weekly === true;
  return { profile: o };
}
function sAddressFrom(b) {
  const a = { kind: S_KINDS.indexOf(b.kind) >= 0 ? b.kind : "home", label: sClean(b.label, 40), name: sClean(b.name, 80), line1: sClean(b.line1, 120), line2: sClean(b.line2, 120), city: sClean(b.city, 80), region: sClean(b.region, 60), postal: sClean(b.postal, 20), country: sClean(b.country, 60), phone: sClean(b.phone, 30) };
  if (!a.line1) return { error: "Add the street address." };
  if (!a.city) return { error: "Add the city." };
  if (!a.country) return { error: "Add the country." };
  if (a.postal && !/^[A-Za-z0-9\- ]{2,20}$/.test(a.postal)) return { error: "The postal code can only use letters, digits, spaces and dashes." };
  if (a.phone && !/^[0-9+()\-.\s]{3,30}$/.test(a.phone)) return { error: "Phone numbers can only use digits, spaces and + ( ) - ." };
  return { address: a };
}
async function settingsRoutes(env, req, p, A) {
  const db = env.DB;
  if (A.via_key || !(A.user_id > 0)) return json({ error: "Settings need a signed-in account." }, 403);
  await settingsTables(db);
  const guest = !!A.is_guest;
  const u = await db.prepare("SELECT id, name, email, role, pass_hash, salt, created_at FROM users WHERE id=?").bind(A.user_id).first();
  if (!u) return json({ error: "Unauthorized" }, 401);
  if (p === "/api/app/settings" && req.method === "GET") {
    if (guest) return json({ guest: true });
    const row = await db.prepare("SELECT data FROM user_settings WHERE user_id=?").bind(A.user_id).first();
    const addresses = (await db.prepare("SELECT id,kind,label,name,line1,line2,city,region,postal,country,phone,is_default FROM user_addresses WHERE user_id=? ORDER BY is_default DESC, id ASC").bind(A.user_id).all()).results;
    const owner = u.role === "owner";
    const members = (await db.prepare("SELECT name, email, role, created_at FROM users WHERE team_id=? AND role!='guest' ORDER BY id ASC LIMIT 50").bind(A.team_id).all()).results.map(m => ({ name: m.name, role: m.role, email: owner ? m.email : "", joined: m.created_at }));
    const sess = await db.prepare("SELECT COUNT(*) n FROM sessions WHERE user_id=? AND expires_at>datetime('now')").bind(A.user_id).first();
    return json({ guest: false, name: u.name, email: u.email || "", role: u.role, created: u.created_at, profile: sParse(row && row.data, {}), addresses, team: { name: A.team_name, code: owner ? A.team_code : "", members, owner }, sessions: sess ? sess.n : 0 });
  }
  if (guest) return json({ error: "Create an account first so your settings can be saved." }, 403);
  const b = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  if (p === "/api/app/settings/profile" && req.method === "POST") {
    const r = sProfileFrom(b); if (r.error) return json({ error: r.error }, 400);
    const name = sClean(b.name, 60); if (!name) return json({ error: "Enter your name." }, 400);
    await db.prepare("UPDATE users SET name=? WHERE id=?").bind(name, A.user_id).run();
    await db.prepare("INSERT INTO user_settings (user_id,data,updated_at) VALUES (?,?,datetime('now')) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at").bind(A.user_id, JSON.stringify(r.profile)).run();
    return json({ ok: true });
  }
  if (p === "/api/app/settings/address" && req.method === "POST") {
    const r = sAddressFrom(b); if (r.error) return json({ error: r.error }, 400);
    const a = r.address;
    const old = b.id ? await db.prepare("SELECT id FROM user_addresses WHERE id=? AND user_id=?").bind(+b.id, A.user_id).first() : null;
    if (old) {
      await db.prepare("UPDATE user_addresses SET kind=?,label=?,name=?,line1=?,line2=?,city=?,region=?,postal=?,country=?,phone=? WHERE id=? AND user_id=?").bind(a.kind, a.label, a.name, a.line1, a.line2, a.city, a.region, a.postal, a.country, a.phone, old.id, A.user_id).run();
      return json({ ok: true, id: old.id });
    }
    const c = await db.prepare("SELECT COUNT(*) n FROM user_addresses WHERE user_id=?").bind(A.user_id).first();
    if (c && c.n >= 10) return json({ error: "You can save up to 10 addresses. Delete one first." }, 400);
    const first = await db.prepare("SELECT COUNT(*) n FROM user_addresses WHERE user_id=? AND kind=?").bind(A.user_id, a.kind).first();
    const ins = await db.prepare("INSERT INTO user_addresses (user_id,kind,label,name,line1,line2,city,region,postal,country,phone,is_default) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(A.user_id, a.kind, a.label, a.name, a.line1, a.line2, a.city, a.region, a.postal, a.country, a.phone, first && first.n ? 0 : 1).run();
    return json({ ok: true, id: ins.meta.last_row_id });
  }
  if (p === "/api/app/settings/address/default" && req.method === "POST") {
    const a = await db.prepare("SELECT id,kind FROM user_addresses WHERE id=? AND user_id=?").bind(+b.id, A.user_id).first();
    if (!a) return json({ error: "Address not found." }, 404);
    await db.prepare("UPDATE user_addresses SET is_default=0 WHERE user_id=? AND kind=?").bind(A.user_id, a.kind).run();
    await db.prepare("UPDATE user_addresses SET is_default=1 WHERE id=? AND user_id=?").bind(a.id, A.user_id).run();
    return json({ ok: true });
  }
  if (p === "/api/app/settings/address/delete" && req.method === "POST") {
    const a = await db.prepare("SELECT id,kind,is_default FROM user_addresses WHERE id=? AND user_id=?").bind(+b.id, A.user_id).first();
    if (!a) return json({ ok: true });
    await db.prepare("DELETE FROM user_addresses WHERE id=? AND user_id=?").bind(a.id, A.user_id).run();
    if (a.is_default) { const n = await db.prepare("SELECT id FROM user_addresses WHERE user_id=? AND kind=? ORDER BY id ASC LIMIT 1").bind(A.user_id, a.kind).first(); if (n) await db.prepare("UPDATE user_addresses SET is_default=1 WHERE id=?").bind(n.id).run(); }
    return json({ ok: true });
  }
  if (p === "/api/app/settings/team" && req.method === "POST") {
    if (u.role !== "owner") return json({ error: "Only the team owner can change team settings." }, 403);
    const name = sClean(b.name, 80); if (!name) return json({ error: "Enter a team name." }, 400);
    await db.prepare("UPDATE teams SET name=? WHERE id=? AND is_guest=0").bind(name, A.team_id).run();
    return json({ ok: true });
  }
  if (p === "/api/app/settings/team/code" && req.method === "POST") {
    if (u.role !== "owner") return json({ error: "Only the team owner can change the team code." }, 403);
    if (A.team_id === 1) return json({ error: "This team's code is managed by CurrentFlo." }, 403);
    let code = "";
    for (let i = 0; i < 5; i++) { const c = rand(6); if (!(await db.prepare("SELECT id FROM teams WHERE code=?").bind(c).first())) { code = c; break; } }
    if (!code) return json({ error: "Try again." }, 500);
    await db.prepare("UPDATE teams SET code=? WHERE id=?").bind(code, A.team_id).run();
    return json({ ok: true, code });
  }
  if (p === "/api/app/settings/password" && req.method === "POST") {
    const next = String(b.next || "");
    if (next.length < 8) return json({ error: "Use a new password of at least 8 characters." }, 400);
    if (next.length > 200) return json({ error: "That password is too long." }, 400);
    if (!u.salt || (await hashPw(String(b.current || ""), u.salt)) !== u.pass_hash) return json({ error: "Your current password isn't right." }, 403);
    if (String(b.current) === next) return json({ error: "Pick a password different from the current one." }, 400);
    const salt = rand(16);
    await db.prepare("UPDATE users SET salt=?, pass_hash=? WHERE id=?").bind(salt, await hashPw(next, salt), A.user_id).run();
    const hdr = req.headers.get("authorization") || "";
    const cur = await sha256(hdr.slice(7).trim());
    const r = await db.prepare("DELETE FROM sessions WHERE user_id=? AND token_hash!=?").bind(A.user_id, cur).run();
    return json({ ok: true, signed_out: (r.meta && r.meta.changes) || 0 });
  }
  if (p === "/api/app/settings/signout-all" && req.method === "POST") {
    const hdr = req.headers.get("authorization") || "";
    const r = await db.prepare("DELETE FROM sessions WHERE user_id=? AND token_hash!=?").bind(A.user_id, await sha256(hdr.slice(7).trim())).run();
    return json({ ok: true, signed_out: (r.meta && r.meta.changes) || 0 });
  }
  if (p === "/api/app/settings/export" && req.method === "POST") {
    const row = await db.prepare("SELECT data FROM user_settings WHERE user_id=?").bind(A.user_id).first();
    const addresses = (await db.prepare("SELECT kind,label,name,line1,line2,city,region,postal,country,phone,is_default FROM user_addresses WHERE user_id=? ORDER BY id").bind(A.user_id).all()).results;
    return json({ exported: new Date().toISOString(), account: { name: u.name, email: u.email, role: u.role, created: u.created_at, team: A.team_name }, profile: sParse(row && row.data, {}), addresses });
  }
  return json({ error: "not found" }, 404);
}


// ---- Pricing (checkout links live in D1 table pay_links) and the CRM pause switch, added 2026-12-14
const CRM_PAUSED = false; // CRM brought back 2026-12-17 with the dialer, workflows, connectors and Novion panel (crm-plus.js)
const PLUS_X = { novionHook: (e, c, b) => novionHook(e, c, b) };
const CRM_PATHS = p => p === "/crm" || p === "/mcp" || p.startsWith("/api/app/crm/");
const PAY_OK = /^https:\/\/(square\.link|checkout\.square\.site|www\.paypal\.com)\//;
const PLAN_LIST = [
  ["basic", "Basic", "$9.99", ["30 days free, then $9.99 a month", "1 million tokens every 5 hours", "5 million tokens a week", "Bots, deep research and Autopilot"]],
  ["pro", "Pro", "$29.99", ["5 million tokens every 5 hours", "25 million tokens a week (5x Basic)", "Everything in Basic", "Wallet purchases, always with your approval"]],
  ["premium", "Premium", "$129.99", ["No 5-hour limit", "50 million tokens a week (10x Basic)", "Everything in Pro"]],
];
async function payOpen(env) { try { const r = await env.NOVION.fetch("https://app.novionai.currentflo.com/api/public/billing"); const j = await r.json(); return !!(j && j.open); } catch (e) { return false; } }
const PAGE_FOOT = '<footer><span>&copy; 2026 CurrentFlo &middot; Operated by NK2 LLC &middot; <a href="mailto:help@novionai.currentflo.com">help@novionai.currentflo.com</a> &middot; <a href="https://novion.currentflo.com/terms">Terms</a> &middot; <a href="/privacy">Privacy</a></span></footer></div></body></html>';
function pageTop(title, desc) {
  return ABOUT_PAGE.slice(0, ABOUT_PAGE.indexOf('<header class="page">')).replace("<title>About CurrentFlo</title>", "<title>" + title + "</title>").replace(/(<meta name="description" content=")[^"]*/, "$1" + desc);
}
async function pricingPage(env) {
  const open = await payOpen(env), h = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const card = (name, price, items, btn) => '<div class="card"><h3>' + name + '</h3><div style="font-size:34px;font-weight:800;position:relative;margin-bottom:10px">' + price + '<small style="font-size:15px;color:var(--ink)">/month</small></div><p>' + items.join("<br>") + '</p><div style="position:relative">' + btn + '</div></div>';
  const free = card("Free", "$0", ["100,000 tokens every 5 hours", "500,000 tokens a week", "Core chat and tools"], '<a class="btn s" style="margin-left:0" href="https://app.novionai.currentflo.com">Start free</a>');
  const paid = PLAN_LIST.map(x => card(x[1], x[2], x[3], open ? '<a class="btn p" href="https://checkout.currentflo.com/' + x[0] + '">' + (x[0] === "basic" ? "Start 30-day free trial" : "Choose " + x[1]) + '</a>' : '<span class="chip">Opens soon</span>')).join("");
  return pageTop("Pricing | CurrentFlo", "Novion plans and prices from CurrentFlo.") +
    '<header class="page"><div class="eyebrow">Pricing</div><h1>Simple <span class="g">plans.</span></h1><p class="sub">' + (open ? "Start free and upgrade when you need more." : "Start free today. Paid plans open soon.") + ' Prices are in US dollars.</p></header>' +
    '<section><div class="grid">' + free + paid + '</div></section>' +
    '<section style="padding-top:0"><h2>How limits work</h2><p class="lead">Tokens are the text Novion\'s AI models read and write. Longer chats, bigger files and several models working together use more. The 5-hour window starts with your first message. Token limits start when paid plans open.</p><h2>How paying works</h2><div class="grid"><div class="card"><h3>30 days free on Basic</h3><p>Add a card to start. You pay nothing for 30 days, then $9.99 a month. Cancel before day 30 and you are never charged.</p></div><div class="card"><h3>Secure checkout</h3><p>Payment happens on our payment provider\'s page. CurrentFlo never sees your full card number.</p></div><div class="card"><h3>Cancel any time</h3><p>Cancel in Novion under Settings, Account, Manage billing. You keep access until the end of the period you paid for.</p></div></div></section>' + PAGE_FOOT;
}
function crmPausedPage() {
  return pageTop("CRM paused | CurrentFlo", "The CurrentFlo CRM is paused.") + '<header class="page" style="padding-bottom:80px"><div class="eyebrow">CurrentFlo CRM</div><h1>Paused <span class="g">for now.</span></h1><p class="sub">The CRM is closed while we work on how it handles personal data. Questions: help@novionai.currentflo.com</p></header>' + PAGE_FOOT;
}

// ---- Branded checkout at checkout.currentflo.com (payment itself happens on Square), added 2026-12-14
const CHECKOUT_HOST = "checkout.currentflo.com";
async function checkoutLinks(env) {
  const links = {};
  try { for (const r of (await env.DB.prepare("SELECT plan,url FROM pay_links").all()).results) if (PAY_OK.test(r.url)) links[r.plan] = r.url; } catch (e) {}
  return links;
}
async function checkoutPage(env) {
  const open = await payOpen(env);
  const cards = PLAN_LIST.filter(x => open).map(x => '<div class="card"><h3>Novion ' + x[1] + '</h3><div style="font-size:38px;font-weight:800;position:relative;margin-bottom:10px">' + x[2] + '<small style="font-size:15px;color:var(--ink)">/month</small></div><p>' + x[3].join("<br>") + '</p><a class="btn p" style="display:block;text-align:center;position:relative" href="/' + x[0] + '">' + (x[0] === "basic" ? "Start 30-day free trial" : "Continue to payment") + '</a><p style="margin:14px 0 0;font-size:13px">' + (x[0] === "basic" ? "Free for 30 days, then $9.99 every month until you cancel. Card required." : "Renews at " + x[2] + " every month until you cancel.") + '</p></div>').join("");
  const top = pageTop("Checkout | CurrentFlo and Novion", "Choose your Novion plan and pay securely with Square.");
  const i = top.indexOf("<nav>"), j = top.indexOf("</nav>");
  const A = "https://novion.currentflo.com/assets/";
  const nav = '<nav style="justify-content:center;gap:22px;flex-wrap:wrap"><a class="brand" href="https://currentflo.com"><img style="width:44px;height:44px;border-radius:10px" src="' + A + 'cf-icon.png" alt="">Current<span style="margin-left:-10px">Flo</span></a><i style="width:1px;height:30px;background:var(--line)"></i><a class="brand" href="https://novion.currentflo.com"><img style="width:44px;height:44px;border-radius:10px" src="' + A + 'nv-icon.png" alt="">Novion</a></nav>';
  const foot = PAGE_FOOT.replace('href="/privacy"', 'href="https://currentflo.com/privacy"');
  return (top.slice(0, i) + nav + top.slice(j + 6)).replace("<head>", '<head><meta name="robots" content="noindex">') +
    '<header class="page"><div class="eyebrow">Checkout</div><h1 style="font-size:clamp(36px,6vw,60px)">Choose your <span class="g">Novion plan.</span></h1><p class="sub">From CurrentFlo, the company behind Novion.</p></header>' +
    '<section style="padding:40px 0"><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(230px,1fr))">' + (cards || '<div class="card"><h3>Opens soon</h3><p>Paid plans are not open yet.</p></div>') + '</div></section>' +
    '<section style="padding:0 0 40px"><div class="grid"><div class="card"><h3>Linked to your account</h3><p>You sign in to Novion before you pay, so your plan turns on right away. New here? You can create a free account on the way.</p></div><div class="card"><h3>Paid through Square</h3><p>Your card goes into Square\'s secure card field. NK2 LLC operates Novion and CurrentFlo. We never see your full card number.</p></div><div class="card"><h3>Cancel any time</h3><p>Cancel in Novion under Settings, Account, Manage billing. Cancel a trial before day 30 and you pay nothing.</p></div></div></section>' + foot;
}
const __PH_INNER = WORKER;

// ---- PostHog analytics (added 2026-12-15): adds the tracking snippet to HTML pages only
const __PH_SNIP = "<script>(function(){\ntry{\nif(window.__nvph)return;window.__nvph=1;\nvar SITE=\"currentflo\",h=location.hostname;\nif(h===\"localhost\"||h===\"127.0.0.1\")return;\nif(/^\\/optout/.test(location.pathname))return;\n!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(\".\");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement(\"script\")).type=\"text/javascript\",p.crossOrigin=\"anonymous\",p.async=!0,p.src=s.api_host.replace(\".i.posthog.com\",\"-assets.i.posthog.com\")+\"/static/array.js\",(r=t.getElementsByTagName(\"script\")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a=\"posthog\",u.people=u.people||[],Object.defineProperty(u,\"toString\",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e=\"posthog\";return\"posthog\"!==a&&(e+=\".\"+a),t||(e+=\" (stub)\"),e}}),Object.defineProperty(u.people,\"toString\",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+\".people (stub)\"}}),o=\"init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug\".split(\" \"),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);\nvar APP=/^app\\./.test(h);\nfunction cp(p,a){var s=String(p||\"/\").split(\"/\").filter(Boolean);if(a)return\"/\"+(s[0]||\"\");var o=[];for(var i=0;i<s.length&&i<4;i++){o.push(/\\d/.test(s[i])||s[i].length>40?\":id\":s[i])}return\"/\"+o.join(\"/\")}\nfunction cu(u){try{var x=new URL(u,location.href);return x.origin+cp(x.pathname,/^app\\./.test(x.hostname))}catch(e){return null}}\nfunction clean(o){if(!o||typeof o!==\"object\")return;for(var k in o){var v=o[k];if(typeof v!==\"string\")continue;if(/^https?:\\/\\//i.test(v))o[k]=cu(v);else if(/pathname/i.test(k)&&v.charAt(0)===\"/\")o[k]=cp(v,APP)}}\nposthog.init(\"phc_mxq6CpdKdytX7bLPMnAHheXhKwrkUUW7cdpYqtk8ng3f\",{api_host:\"https://us.i.posthog.com\",defaults:\"2026-08-30\",person_profiles:\"identified_only\",autocapture:false,disable_session_recording:true,disable_surveys:true,capture_heatmaps:false,capture_dead_clicks:false,capture_exceptions:false,mask_all_text:true,mask_all_element_attributes:true,before_send:function(e){if(!e)return e;try{clean(e.properties);clean(e.$set);clean(e.$set_once);if(e.properties){delete e.properties.title;clean(e.properties.$set);clean(e.properties.$set_once)}}catch(x){}return e}});\nvar UA=\"\";try{UA=navigator.userAgent||\"\"}catch(e){}\nposthog.register({site:SITE,platform:/Electron/i.test(UA)?\"desktop\":\"web\"});\nfunction cap(n,pr){try{posthog.capture(n,pr||{})}catch(e){}}\nfunction body(o){try{return o&&typeof o.body===\"string\"?JSON.parse(o.body):null}catch(e){return null}}\nfunction ident(r){try{r.clone().json().then(function(j){var u=j&&j.user;if(u&&u.id&&!u.guest)posthog.identify(String(u.id))},function(){})}catch(e){}}\nfunction ev(path,m,o,r){\nif(APP&&(path===\"/api/auth/me\"||path===\"/api/auth/login\"||path===\"/api/auth/signup\"))ident(r);\nif(m!==\"POST\")return;\nif(/\\/auth\\/signup$/.test(path))cap(\"signed_up\");\nelse if(/\\/auth\\/login$/.test(path))cap(\"logged_in\");\nelse if(/\\/auth\\/guest$/.test(path))cap(\"guest_started\");\nelse if(/\\/auth\\/logout$/.test(path)){try{posthog.reset()}catch(e){}}\nelse if(APP&&path===\"/api/chat\"){var b=body(o);if(!(b&&b.resume))cap(\"message_sent\")}\nelse if(APP&&path===\"/api/triggerbots/save\"){var b2=body(o);cap(b2&&b2.id?\"bot_updated\":\"bot_created\")}\nelse if(/\\/billing\\/checkout$/.test(path)){var b3=body(o);cap(\"checkout_started\",{plan:b3&&typeof b3.plan===\"string\"?b3.plan.slice(0,40):null})}\n}\nvar of=window.fetch;\nif(of){window.fetch=function(i,o){var p=of.apply(this,arguments);try{var u=typeof i===\"string\"?i:(i&&i.url)||\"\";var m=String((o&&o.method)||(i&&i.method)||\"GET\").toUpperCase();var x=new URL(u,location.href);if(x.origin===location.origin){var path=x.pathname;p.then(function(r){try{if(r&&r.ok)ev(path,m,o,r)}catch(e){}},function(){})}}catch(e){}return p}}\ndocument.addEventListener(\"click\",function(e){try{var a=e.target&&e.target.closest&&e.target.closest(\"a[href]\");if(!a)return;var x=new URL(a.href,location.href);if(!/^https?:$/.test(x.protocol))return;if(/\\.(dmg|zip|exe|msi|appimage|deb)$/i.test(x.pathname)){cap(\"download_clicked\",{file:x.pathname.split(\"/\").pop().slice(0,80),to_host:x.hostname});return}if(x.hostname===location.hostname)return;cap(\"link_clicked\",{to_host:x.hostname,to_path:cp(x.pathname,/^app\\./.test(x.hostname))})}catch(x){}},true);\n}catch(e){}\n})();</script>";
function __phWrap(res, req) { try { if (req.method !== "GET" || !res || res.status !== 200 || !res.body || res.webSocket) return res; const ct = res.headers.get("content-type") || ""; if (!ct.includes("text/html")) return res; return new HTMLRewriter().on("head", { element(el) { el.append(__PH_SNIP, { html: true }); } }).transform(res); } catch (e) { return res; } }
export default Object.assign({}, __PH_INNER, { async fetch(request, env, ctx) {
  const p = new URL(request.url).pathname;
  if (p.startsWith("/hook/crm/")) { try { return await plusHook(env, request, p, PLUS_X, ctx); } catch (e) { console.log("crm hook", String(e)); return new Response('{"error":"Something went wrong"}', { status: 500, headers: { "content-type": "application/json" } }); } }
  const track = request.method === "POST" && p.startsWith("/api/app/") && !/novion|draft|status|settings/.test(p) ? new Request("https://currentflo.com/x", { headers: request.headers }) : null;
  const res = await __PH_INNER.fetch(request, env, ctx);
  if (track && res.status === 200) ctx.waitUntil((async () => { const A = await getAuth(track, env); if (A) await plusAfter(env, A.team_id, PLUS_X); })().catch(e => console.log("crm after", String(e))));
  return __phWrap(res, request);
}, async scheduled(ev, env, ctx) { await plusTick(env, PLUS_X); } });
