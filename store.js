// Where records live. The rest of the app only uses: Store.data, Store.put, Store.patch, Store.remove.
//  - Installed app / ordinary website: IndexedDB on this device, works offline.
//  - claude.ai page: the page's shared database, so several people see the same records.
// Changes show at once and are written in order, one at a time per record.
const COLS = ["members", "groups", "services", "giving", "settings"];
const Store = (() => {
  const base = {}, data = {};          // base: what is saved. data: base plus changes still being saved.
  for (const c of COLS) { base[c] = {}; data[c] = {}; }
  const ops = [];
  let write = null, onChange = () => {}, onError = () => {}, queued = false, active = 0;
  const state = { mode: "loading", stale: false, sure: false, canEdit: true, canWrite: true, get saving() { return ops.length; } };

  const split = path => { const i = path.indexOf("/"); return [path.slice(0, i), path.slice(i + 1)]; };
  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  const merge = (a, b) => {
    const out = { ...a };
    for (const k in b) out[k] = isObj(b[k]) && isObj(out[k]) ? merge(out[k], b[k]) : b[k];
    return out;
  };
  const apply = (doc, op) => op.t === "set" ? op.v : op.t === "del" ? undefined : doc && merge(doc, op.v);
  const place = (where, path, doc) => { const [c, id] = split(path); if (doc) where[c][id] = doc; else delete where[c][id]; };
  const rebuild = path => {
    const [c, id] = split(path);
    place(data, path, ops.filter(o => o.path === path).reduce(apply, base[c][id]));
  };
  const changed = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; onChange(); }); } };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  function commit(path, t, v) {
    const last = ops.findLast(o => o.path === path);
    v = v && JSON.parse(JSON.stringify(v));
    if (last && !last.busy && t === "merge" && last.t !== "del") last.v = merge(last.v, v);
    else ops.push({ path, t, v, busy: false });
    rebuild(path); changed(); pump();
  }
  function pump() {
    const seen = new Set();
    for (const op of ops) {
      if (active >= 4) return;
      if (!op.busy && !seen.has(op.path)) run(op);
      seen.add(op.path);
    }
  }
  async function run(op) {
    op.busy = true; active++;
    let err = null;
    for (let n = 0; n < 6; n++) {
      try { await write(op.path, op); err = null; break; }
      catch (e) {
        err = e;
        if (!["unavailable", "resource_exhausted"].includes(e?.code)) break;
        await wait(700 * 2 ** n + Math.random() * 400);
      }
    }
    active--;
    if (!err) { const [c, id] = split(op.path); place(base, op.path, apply(base[c][id], op)); }
    ops.splice(ops.indexOf(op), 1);
    rebuild(op.path);
    if (err) onError(err);
    changed(); pump();
  }

  // ---- this device ----
  async function openLocal() {
    const req = f => new Promise((ok, no) => { f.onsuccess = () => ok(f.result); f.onerror = () => no(f.error); });
    const open = indexedDB.open("church-register", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("docs");
    const idb = await req(open);
    const s = idb.transaction("docs").objectStore("docs");
    const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]);
    keys.forEach((k, i) => place(base, k, vals[i]));
    keys.forEach(rebuild);
    const chan = self.BroadcastChannel && new BroadcastChannel("church-register");
    if (chan) chan.onmessage = e => { place(base, e.data.path, e.data.doc); rebuild(e.data.path); changed(); };
    write = (path, op) => new Promise((ok, no) => {
      const [c, id] = split(path), doc = apply(base[c][id], op);
      const tx = idb.transaction("docs", "readwrite"), st = tx.objectStore("docs");
      if (doc) st.put(doc, path); else st.delete(path);
      tx.oncomplete = () => { chan?.postMessage({ path, doc }); ok(); };
      tx.onerror = tx.onabort = () => no(tx.error);
    });
    navigator.storage?.persist?.().catch(() => {});
    state.mode = "local"; state.sure = true;
  }

  // ---- shared page ----
  async function openShared() {
    const slow = setTimeout(() => { state.stale = true; changed(); }, 10000);
    const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
    if (!db) { clearTimeout(slow); state.mode = "unavailable"; return changed(); }
    if (user) {
      state.canEdit = await user.canEdit();
      state.canWrite = (await user.can("data.write")) !== false;
    }
    write = (path, op) => op.t === "set" ? db.doc(path).set(op.v) : op.t === "del" ? db.doc(path).delete() : db.doc(path).update(op.v);
    const got = new Set(), sure = new Set();
    for (const c of COLS) db.collection(c).onSnapshot(snap => {
      const before = Object.keys(base[c]);
      base[c] = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
      new Set([...before, ...Object.keys(base[c]), ...ops.map(o => split(o.path)).filter(p => p[0] === c).map(p => p[1])])
        .forEach(id => rebuild(c + "/" + id));
      got.add(c); if (!snap.metadata.fromCache) sure.add(c);
      if (sure.size === COLS.length) { clearTimeout(slow); state.stale = false; state.sure = true; }
      // An empty register is only believed once the server confirms it.
      if (sure.size === COLS.length || (got.size === COLS.length && Object.keys(base.members).length)) state.mode = "shared";
      changed();
    }, e => { clearTimeout(slow); if (state.mode === "loading") state.mode = "unavailable"; else state.stale = true; changed(); });
  }

  return {
    data, state,
    async open(change, error) {
      onChange = change; onError = error;
      try { await (self.claude?.use ? openShared() : openLocal()); }
      catch (e) { console.error(e); state.mode = "unavailable"; }
      changed();
    },
    put: (path, v) => commit(path, "set", v),
    patch: (path, v) => commit(path, "merge", v),
    remove: path => commit(path, "del"),
  };
})();
