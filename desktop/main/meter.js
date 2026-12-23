// Per-host counters: blocked requests ("b:"+host) and saved bytes ("s:"+host).
const store = require("./store");

let data = store.load("meter", {});
let queued = false;
// At most one write per 15 s. store.save alone restarts its timer on every request, so steady traffic would never be written.
const persist = () => { if (queued) return; queued = true; store.save("meter", () => { queued = false; return data; }, 15000); };

function add(key, n) { data[key] = (data[key] || 0) + n; persist(); }
function blocked(host) { if (host) add("b:" + host, 1); }
function used(host, bytes) { if (host && Number.isFinite(bytes) && bytes > 0 && bytes < 1e10) add("s:" + host, bytes); }

function list() {
  const hosts = new Map();
  for (const [k, v] of Object.entries(data)) {
    const host = k.slice(2);
    const e = hosts.get(host) || { host, blocked: 0, saved: 0 };
    if (k.startsWith("b:")) e.blocked += v; else if (k.startsWith("s:")) e.saved += v;
    hosts.set(host, e);
  }
  const rows = [...hosts.values()].sort((a, b) => b.blocked - a.blocked || b.saved - a.saved);
  const total = { blocked: rows.reduce((s, r) => s + r.blocked, 0), saved: rows.reduce((s, r) => s + r.saved, 0) };
  return { total, totals: total, hosts: rows };
}

function reset() { data = {}; persist(); }

module.exports = { blocked, used, list, reset };
