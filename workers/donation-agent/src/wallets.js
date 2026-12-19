// Read-only balance lookups. The agent never holds private keys.

async function getJson(url, init) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json();
}

async function btc(addr) {
  const j = await getJson(`https://mempool.space/api/address/${addr}`);
  const s = j.chain_stats;
  return (s.funded_txo_sum - s.spent_txo_sum) / 1e8;
}

async function eth(addr, rpcs) {
  let last;
  for (const rpc of String(rpcs).split(",").map((s) => s.trim()).filter(Boolean)) {
    try {
      const j = await getJson(rpc, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [addr, "latest"] }),
      });
      return Number(BigInt(j.result)) / 1e18;
    } catch (e) { last = e; }
  }
  throw last || new Error("no eth rpc");
}

async function sol(addr, rpcs) {
  let last;
  for (const rpc of String(rpcs).split(",").map((s) => s.trim()).filter(Boolean)) {
    try {
      const j = await getJson(rpc, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [addr] }),
      });
      return j.result.value / 1e9;
    } catch (e) { last = e; }
  }
  throw last || new Error("no sol rpc");
}

export async function getBalances(env) {
  const out = {};
  const jobs = [
    ["BTC", env.BTC_ADDRESS, (a) => btc(a)],
    ["ETH", env.ETH_ADDRESS, (a) => eth(a, env.ETH_RPC)],
    ["SOL", env.SOL_ADDRESS, (a) => sol(a, env.SOL_RPC)],
  ];
  await Promise.all(
    jobs.map(async ([sym, addr, fn]) => {
      if (!addr || addr === "REPLACE_ME") return;
      try { out[sym] = await fn(addr); } catch { /* non-fatal: skip this chain this tick */ }
    })
  );
  return out;
}

export async function getPrices() {
  const out = {};
  await Promise.all(["BTC", "ETH", "SOL"].map(async (sym) => {
    try {
      const j = await getJson(`https://api.coinbase.com/v2/prices/${sym}-USD/spot`);
      const n = Number(j.data.amount);
      if (n > 0) out[sym] = n;
    } catch { /* price is optional */ }
  }));
  return out;
}
