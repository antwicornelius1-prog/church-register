{
const $ = id => document.getElementById(id), D = Store.data, st = Store.state;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join("");
const STATUS = ["Member", "New believer", "Visitor", "Inactive"];
const AGES = [["Children", 0, "under 10"], ["Teens", 10, "10 to 17"], ["Youth", 18, "18 to 33"], ["Adults", 34, "34 and over"]];   // name, youngest age, label
const PATHS = {
  home: "M3 11l9-8 9 8M5 10v10h14V10M12 13v4M10.5 14.5h3", people: "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 010 7M19 21c0-3-1-4.500-2.500-5.500",
  attendance: "M4 5h16v16H4zM8 3v4M16 3v4M8 14l3 3 5-6", groups: "M12 8a3 3 0 100-6 3 3 0 000 6zM5 21a3 3 0 100-6 3 3 0 000 6zM19 21a3 3 0 100-6 3 3 0 000 6zM12 8v4M5 15l7-3 7 3",
  giving: "M3 8h18v12H3zM3 8l3-4h12l3 4M9 13h6", setup: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  tick: "M5 12l5 5 9-10", plus: "M12 5v14M5 12h14", back: "M15 5l-7 7 7 7",
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`;

// ---------- dates, money, phone ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => iso(new Date());
const day = s => new Date(String(s) + "T12:00");
const shift = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const show = (s, o = { weekday: "short", day: "numeric", month: "short", year: "numeric" }) => { const d = day(s); return isNaN(d) ? "No date" : d.toLocaleDateString(undefined, o); };
const brief = s => show(s, { day: "numeric", month: "short" });
const conf = () => ({ name: "", place: "", pastor: "", phone: "", currency: "GHS", dial: "233", missed: 3, services: ["Sunday service", "Midweek service", "Prayer meeting"], funds: ["Tithe", "Offering", "Thanksgiving", "Building fund"], ...D.settings.church });
const money = n => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: conf().currency }).format(n); } catch { return conf().currency + " " + Number(n).toFixed(2); } };
const sum = list => list.reduce((t, g) => t + Math.round(Number(g.amount) * 100 || 0), 0) / 100;
const wa = p => { let d = String(p).replace(/[^\d+]/g, ""); if (/^(\+|00)/.test(d)) return d.replace(/^(\+|00)/, ""); return d[0] === "0" ? conf().dial + d.slice(1) : d.length < 10 ? conf().dial + d : d; };

// ---------- reading the records ----------
const all = c => Object.entries(D[c]).map(([id, v]) => ({ ...v, id }));
const nameOf = m => m ? [m.first, m.last].filter(Boolean).join(" ") || "No name" : "Removed person";
const people = () => all("members").sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
const services = () => all("services").sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.created).localeCompare(String(a.created)));
const here = s => Object.keys(s.present || {}).filter(k => s.present[k]);
const count = s => here(s).length + (Number(s.others) || 0);
const churchServices = () => services().filter(s => !s.group);   // the rest are cell and ministry meetings
// Groups are of two kinds. A person has one cell (member.cell) and any number of ministries (member.groups).
const isCell = g => g?.kind === "cell";
const byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
const cells = () => all("groups").filter(isCell).sort(byName);
const ministries = () => all("groups").filter(g => !isCell(g)).sort(byName);
const cellOf = m => isCell(D.groups[m.cell]) ? D.groups[m.cell] : null;
const ministriesOf = m => (m.groups || []).map(g => D.groups[g]).filter(g => g && !isCell(g)).map(g => g.name).join(", ");
// Age group comes from the date of birth, so it moves up by itself. m.ageGroup is only for people whose date is unknown.
const ageOf = m => { if (!goodDate(String(m.dob || ""))) return null; const t = today(); return t.slice(0, 4) - m.dob.slice(0, 4) - (t.slice(5) < m.dob.slice(5) ? 1 : 0); };
const band = n => AGES.findLast(a => n >= a[1])?.[0] || "";
const ageGroup = m => { const n = ageOf(m); return n === null ? (AGES.some(a => a[0] === m.ageGroup) ? m.ageGroup : "") : band(n); };
const ageOpts = first => [["", first], ...AGES.map(a => [a[0], `${a[0]} (${a[2]})`])];
const byAge = ps => AGES.map(a => [a[0], ps.filter(m => ageGroup(m) === a[0]).length]);
const inGroup = (m, g) => isCell(D.groups[g]) ? m.cell === g : (m.groups || []).includes(g);
const needsCell = m => ["Member", "New believer"].includes(m.status) && !cellOf(m);
const leaders = g => [g.leader, g.assistant].map(i => D.members[i]).filter(Boolean).map(nameOf).join(" and ");
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const initials = m => esc(((m.first || "")[0] || "") + ((m.last || "")[0] || "")).toUpperCase() || "?";
const lastContact = m => (m.log || []).at(-1);
// Services that say something about who was missing: the main service, taken by name, and finished.
const mainServices = () => churchServices().filter(s => s.name === conf().services[0] && s.date < today() && here(s).length);
// A person can only be absent if they were on the register by the service date, or by the day it was written up.
const onRegister = (m, s) => { const w = s.created ? iso(new Date(s.created)) : ""; return (m.created || "") <= (w > s.date ? w : s.date); };
const absent = s => people().filter(m => m.status !== "Inactive" && !s.present?.[m.id] && onRegister(m, s) && (!s.group || inGroup(m, s.group)));
function expected(m, list) {                  // the services this person could have come to
  const first = list.findLast(s => s.present[m.id])?.date;
  return list.filter(s => onRegister(m, s) || (first && s.date >= first));
}
function missed(m, list) { const n = expected(m, list).findIndex(s => s.present[m.id]); return n < 0 ? expected(m, list).length : n; }
function followUps() {
  const list = mainServices(), need = Number(conf().missed) || 3;
  return people().filter(m => m.status !== "Inactive").map(m => {
    const n = missed(m, list), c = lastContact(m)?.date;
    if (m.status === "Visitor" && !c) return { m, why: "Visitor, not contacted yet", rank: 1000 };
    if (n >= need) return { m, why: `Missed the last ${n} services` + (c ? `, contacted ${brief(c)}` : ""), rank: c && c >= list[n - 1].date ? n - 500 : n };
  }).filter(Boolean).sort((a, b) => b.rank - a.rank);
}
function birthdays() {
  const t = today();
  return people().filter(m => m.dob && m.status !== "Inactive").map(m => {
    const [, mo, d] = m.dob.split("-").map(Number), y = +t.slice(0, 4);
    let next = iso(new Date(y, mo - 1, d)); if (next < t) next = iso(new Date(y + 1, mo - 1, d));
    return { m, next };
  }).filter(b => b.next <= shift(t, 14)).sort((a, b) => a.next.localeCompare(b.next));
}

// ---------- pieces ----------
const digits = n => `<span class="digits" role="img" aria-label="${n}">${[...String(n)].map(c => `<b>${c}</b>`).join("")}</span>`;
const slot = (label, n) => `<div class="slot"><span>${label}</span>${digits(n)}</div>`;
const list = (rows, empty) => rows.length ? `<ul class="list">${rows.map(r => `<li>${r}</li>`).join("")}</ul>` : `<p class="empty">${empty}</p>`;
const row = (href, title, sub, end = "", lead = "") => `<a class="r" href="#${href}" data-k="${href}">${lead}<span class="g"><b>${esc(title)}</b><span class="soft">${esc(sub)}</span></span>${end}</a>`;
const personRow = (m, sub, end) => row("person-" + m.id, nameOf(m), sub ?? [cellOf(m)?.name || (needsCell(m) ? "No cell yet" : ""), ministriesOf(m) || m.phone].filter(Boolean).join(" · "), end ?? `<span class="tag">${esc(m.status)}</span>`, `<span class="av" aria-hidden="true">${initials(m)}</span>`);
const btn = (act, label, cls = "", id = "") => `<button type="button" class="${cls}" data-a="${act}" data-id="${esc(id)}" data-k="${act}${esc(id)}">${label}</button>`;
const opts = (arr, sel) => arr.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(t)}</option>`; }).join("");
const followRow = f => personRow(f.m, [f.why, cellOf(f.m)?.name || "no cell"].join(" · "), "");
const groupPicker = (sel, extra = "") => `<option value="">All cells and ministries</option>${extra}${cells().length ? `<optgroup label="Cells">${opts(cells().map(g => [g.id, g.name]), sel)}</optgroup>` : ""}${ministries().length ? `<optgroup label="Ministries">${opts(ministries().map(g => [g.id, g.name]), sel)}</optgroup>` : ""}`;
const chat = (p, text) => `https://wa.me/${esc(wa(p))}${text ? "?text=" + esc(encodeURIComponent(text)) : ""}`;
const checkRow = (m, sub) => `<div class="r"><a class="g" href="#person-${m.id}" data-k="p${m.id}"><b>${esc(nameOf(m))}</b><span class="soft">${esc(sub)}</span></a>${m.phone ? `<a class="b" target="_blank" rel="noopener" href="${chat(m.phone)}" aria-label="WhatsApp ${esc(nameOf(m))}">WhatsApp</a>` : `<span class="soft">No phone</span>`}</div>`;
const bars = rows => { const top = Math.max(1, ...rows.map(x => x[1])); return `<ul class="parts">${rows.map(([l, n, text]) => `<li><span>${esc(l)}</span><b>${text ?? n}</b><i style="width:${n / top * 100}%"></i></li>`).join("")}</ul>`; };
const unaged = () => { const n = people().filter(m => m.status !== "Inactive" && !ageGroup(m)).length; return n ? `<div class="note"><span>${plural(n, "person has", "people have")} no date of birth or age group.</span><a class="b" href="#noage">Fill in</a></div>` : ""; };
const cellOpts = () => [["", "Not in a cell yet"], ...cells().map(g => [g.id, g.name])];
const unplaced = () => { const n = people().filter(needsCell).length; return n ? `<div class="note"><span>${plural(n, "member")} ${n === 1 ? "is" : "are"} not in a cell yet.</span><a class="b" href="#${cells().length ? "nocell" : "groups"}">${cells().length ? "Place them" : "Set up cells"}</a></div>` : ""; };
const more = (rows, n) => rows.length > n ? btn("more", `Show more (${rows.length - n} left)`) : "";
const columns = s => {
  const top = Math.max(1, ...s.map(count)), peak = s.findIndex(x => count(x) === top);
  return `<div class="cols">${s.map((x, i) => `<a href="#service-${x.id}" data-k="col${x.id}" aria-label="${esc(show(x.date))}: ${count(x)} present"><em>${esc(brief(x.date))}: ${count(x)}</em>${i === peak || i === s.length - 1 ? count(x) : ""}<i style="height:${count(x) / top * 82}%"></i></a>`).join("")}</div><div class="ends soft"><span>${brief(s[0].date)}</span><span>${s.length > 1 ? brief(s.at(-1).date) : ""}</span></div>`;
};

// ---------- screens. shell() is drawn once per visit, live() again whenever records change ----------
let sort = "cell";                            // how the absent list is arranged
let kind = "cell";                            // which tab of Groups is showing
let F = {};                                   // filters of the open screen
const V = {
  home: {
    shell: () => `<div id="live"></div>`,
    live() {
      if (!Object.keys(D.members).length && !Object.keys(D.services).length) return `
        <div class="board"><h1>Welcome, ${esc(conf().name)}</h1><p style="margin-top:8px;max-width:56ch">Start your register: add people one by one, or bring in a list you already have in Excel or Google Sheets. Then tap names to mark attendance.</p>
        <div class="acts">${btn("new-member", icon("plus") + "Add a person")}${btn("import", "Bring in a list")}${st.canEdit ? btn("church", "Church settings") : ""}</div></div>
        <section><h2>Want to look around first?</h2><p>Fill the app with made-up people and services. You can clear them with one tap.</p><div class="acts" style="margin-top:12px">${btn("example", "Try with example records")}</div></section>`;
      const sv = churchServices().filter(s => s.date <= today()), s = sv[0], chart = sv.filter(x => x.name === conf().services[0]).slice(0, 12).reverse();
      const fu = followUps(), bd = birthdays(), reg = people().filter(m => m.status !== "Inactive"), ago = shift(today(), -30);
      return `<div class="two"><div class="board"><h2>${s ? esc(s.name) : "No services yet"}</h2><p class="soft">${s ? esc(show(s.date)) : "Your counts will hang here"}</p>
        ${slot("Present", s ? count(s) : 0)}${slot("On the register", reg.length)}${slot("New in 30 days", reg.filter(m => m.created >= ago).length)}
        <div class="acts">${btn("take", icon("tick") + "Take attendance")}${s && here(s).length ? `<a class="b" href="#absent-${s.id}">Who was absent (${absent(s).length})</a>` : ""}${btn("new-member", icon("plus") + "Add a person")}</div></div>
        <section><h2>${esc(conf().services[0])} attendance</h2>${chart.length ? columns(chart) : `<p class="empty">A bar appears here for each ${esc(conf().services[0])} you record.</p>`}</section></div>
        <div style="margin-top:24px">${unplaced()}${unaged()}</div><div class="two"><section><h2>People to follow up</h2>${list(fu.slice(0, 8).map(followRow), "Nobody needs a call right now.")}${fu.length > 8 ? `<p style="margin-top:10px"><a href="#followup">See all ${fu.length}</a></p>` : ""}</section>
        <div><section style="margin-top:0"><h2>Church population</h2>${bars(byAge(reg).map(([g, n], i) => [`${g}, ${AGES[i][2]}`, n]))}</section><section><h2>Birthdays in the next two weeks</h2>${list(bd.map(b => personRow(b.m, b.next === today() ? "Today" : show(b.next, { weekday: "long", day: "numeric", month: "long" }), "")), "None coming up.")}</section></div></div>`;
    },
  },
  followup: {
    shell: () => `${back("home", "Home")}<div class="top"><h1>People to follow up</h1></div>
      <div class="tools"><select id="fg" data-f="group" aria-label="Cell or ministry">${groupPicker(F.group)}</select></div><div id="live"></div>`,
    live: () => list(followUps().filter(f => !F.group || inGroup(f.m, F.group)).map(followRow), "Nobody here needs a call right now."),
  },
  nocell: {
    shell: () => `${back("groups", "Groups")}<div class="top"><div><h1>Not in a cell yet</h1><p class="soft">Pick a cell for each person. It saves straight away.</p></div></div><div id="live"></div>`,
    live: () => list(people().filter(needsCell).slice(0, 100).map(m => `<div class="r"><a class="g" href="#person-${m.id}"><b>${esc(nameOf(m))}</b><span class="soft">${esc([m.address, m.phone].filter(Boolean).join(" · ") || m.status)}</span></a><select id="c_${m.id}" data-cell="${m.id}" data-k="c${m.id}" aria-label="Cell for ${esc(nameOf(m))}" style="width:46%;margin:0">${opts([["", "Choose a cell"], ...cells().map(g => [g.id, g.name])])}</select></div>`), "Every member belongs to a cell."),
  },
  people: {
    shell: () => `<div class="top"><h1>People</h1><div class="acts">${btn("import", "Bring in a list")}${btn("new-member", icon("plus") + "Add a person", "p")}</div></div>
      <div class="tools four"><input id="q" data-f="q" type="search" placeholder="Search name or phone" aria-label="Search people" value="${esc(F.q)}">
      <select id="fa" data-f="age" aria-label="Age group"><option value="">All ages</option>${opts(AGES.map(a => a[0]), F.age)}</select>
      <select id="fs" data-f="status" aria-label="Status"><option value="">Everyone</option>${opts(STATUS, F.status)}</select>
      <select id="fg" data-f="group" aria-label="Group">${groupPicker(F.group, `<option value="none">Not in a cell</option>`)}</select></div><div id="live"></div>`,
    live() {
      const r = people().filter(m => find(m) && (!F.age || ageGroup(m) === F.age) && (!F.status || m.status === F.status) && (!F.group || (F.group === "none" ? needsCell(m) : inGroup(m, F.group)))), n = F.n || 150;
      return `<p class="soft" style="margin-bottom:8px">${plural(r.length, "person", "people")}</p>` + list(r.slice(0, n).map(m => personRow(m)), Object.keys(D.members).length ? "Nobody matches. Try fewer letters or clear the filters." : "No one on the register yet.") + more(r, n);
    },
  },
  person: {
    shell: () => `${back("people", "People")}<div id="live"></div>`,
    live(id) {
      const m = D.members[id] && { ...D.members[id], id }; if (!m) return gone;
      const ms = mainServices(), my = expected(m, ms), went = my.filter(s => s.present[id]).length;
      const y = today().slice(0, 4), gifts = all("giving").filter(g => g.member === id && String(g.date).startsWith(y));
      const facts = [["Phone", m.phone], ["Email", m.email], ["Birthday", m.dob && show(m.dob, { day: "numeric", month: "long", year: "numeric" })], ["Gender", m.gender], ["Address", m.address], ["Family", m.family], ["Joined", m.joined && show(m.joined)], ["Ministries", ministriesOf(m)], ["Notes", m.notes]].filter(f => f[1]);
      const cell = cellOf(m), meets = cell ? services().filter(s => s.group === m.cell && s.date <= today() && here(s).length) : [], leads = all("groups").filter(g => g.leader === id || g.assistant === id).sort(byName);
      const kin = m.family ? people().filter(k => k.id !== id && k.family?.trim().toLowerCase() === m.family.trim().toLowerCase()) : [];
      return `<div class="top"><div><h1>${esc(nameOf(m))}</h1><p style="margin-top:8px"><span class="tag">${esc(m.status)}</span> ${ageGroup(m) ? `<span class="tag">${ageGroup(m)}${ageOf(m) === null ? "" : `, ${ageOf(m)}`}</span>` : ""}</p></div>
        <div class="acts">${m.phone ? `<a class="b" href="tel:${esc(String(m.phone).replace(/[^\d+]/g, ""))}">Call</a><a class="b" target="_blank" rel="noopener" href="https://wa.me/${esc(wa(m.phone))}">WhatsApp</a>` : ""}${btn("edit-member", "Edit", "p", id)}</div></div>
        <div class="two"><section><h2>Cell</h2><div style="margin-bottom:26px">${cell ? list([row("group-" + m.cell, cell.name, [leaders(cell) && "Led by " + leaders(cell), meets.length && `came to ${meets.filter(s => s.present[id]).length} of ${plural(meets.length, "meeting")}`].filter(Boolean).join(" · "))]) : `<p class="empty" style="padding:4px 0 10px">${needsCell(m) ? "Not in a cell yet." : "No cell."}</p>${btn("edit-member", "Choose a cell", "", id)}`}</div>
        <h2 style="margin-bottom:10px">Details</h2>${leads.length ? `<p style="margin-bottom:10px">Leads ${leads.map(g => `<a href="#group-${g.id}">${esc(g.name)}</a>`).join(", ")}</p>` : ""}${facts.length ? `<dl>${facts.map(f => `<dt>${f[0]}</dt><dd>${esc(f[1])}</dd>`).join("")}</dl>` : `<p class="empty">Only a name so far.</p>`}
        ${kin.length ? `<h3 style="margin:22px 0 8px">Same family</h3>${list(kin.map(k => personRow(k)))}` : ""}</section>
        <section><h2>Attendance</h2>${my.length ? `<p class="big">${Math.round(went / my.length * 100)}%</p><p class="soft" style="margin-bottom:12px">${went} of ${plural(my.length, "service")} (${esc(conf().services[0])}). Latest ${Math.min(12, my.length)}, oldest first:</p>
        <div class="dots">${my.slice(0, 12).reverse().map(s => `<a class="${s.present[id] ? "y" : ""}" href="#service-${s.id}" aria-label="${esc(show(s.date))}: ${s.present[id] ? "present" : "absent"}" title="${esc(show(s.date))}">${icon("tick")}</a>`).join("")}</div>` : `<p class="empty">No finished services to count yet.</p>`}
        ${st.canEdit && gifts.length ? `<h3 style="margin:22px 0 8px">Giving in ${y}</h3><p class="big">${money(sum(gifts))}</p>` : ""}</section></div>
        <section><div class="top" style="margin-bottom:10px"><h2>Calls and visits</h2>${btn("contact", "Record a contact", "", id)}</div>
        ${list([...(m.log || [])].reverse().map(l => `<div class="r"><span class="g"><b>${esc(l.how)}</b>${esc(l.text)}</span><span class="soft">${esc(show(l.date))}</span></div>`), "Nothing recorded. Note a call or visit so others know it was done.")}</section>
        <section>${btn("del-member", "Remove from register", "danger", id)}</section>`;
    },
  },
  attendance: {
    shell: () => `<div class="top"><h1>Attendance</h1><div class="acts">${btn("csv-services", "Export")}${btn("take", icon("plus") + "Take attendance", "p")}</div></div><div id="live"></div>`,
    live() {
      const s = churchServices(), n = F.n || 60;
      return list(s.slice(0, n).map(x => row("service-" + x.id, show(x.date), x.name + (Number(x.others) ? ` · ${here(x).length} by name, ${x.others} counted` : "") + (here(x).length ? ` · ${absent(x).length} absent` : ""), `<span class="n">${count(x)}</span>`)), "No services recorded. Start one, then tap each person as they arrive.") + `<p class="soft" style="margin-top:14px">Cell and ministry meetings are recorded on the group's own page.</p>` + more(s, n);
    },
  },
  service: {
    shell: id => { const s = D.services[id]; return `${s?.group && D.groups[s.group] ? back("group-" + s.group, esc(D.groups[s.group].name)) : back("attendance", "Attendance")}${s ? `<div id="head"></div><div class="board live" id="tally"></div><div id="away"></div>
      <div class="tools"><input id="q" data-f="q" type="search" placeholder="Search name or phone" aria-label="Search people" value="${esc(F.q)}" autocomplete="off">
      ${s.group ? "" : `<select id="fg" data-f="group" aria-label="Cell or ministry">${groupPicker(F.group)}</select>`}${btn("quick", icon("plus") + "Someone new", "", id)}</div>
      <div class="seg" id="seg"></div>` : ""}<div id="live"></div>
      ${s ? `<section class="acts">${btn("csv-service", "Export this list", "", id)}${btn("del-service", "Delete this service", "danger", id)}</section>` : ""}`; },
    live(id) {
      const s = D.services[id]; if (!s) return gone;
      const p = s.present || {}, show_ = F.show || "all";
      fill($("head"), `<div class="top"><div><h1>${esc(s.name)}</h1><p class="soft">${esc(show(s.date))}${s.note ? " · " + esc(s.note) : ""}</p></div>${btn("edit-service", "Edit details", "", id)}</div>`);
      fill($("tally"), slot(`Present${Number(s.others) ? `<br><span class="soft">${here(s).length} by name, ${esc(s.others)} counted</span>` : ""}`, count(s)) + (here(s).length ? `<p class="soft" style="margin-top:8px">${byAge(here(s).map(k => D.members[k]).filter(Boolean)).map(([g, n]) => `${g} ${n}`).join(" · ")}</p>` : ""));
      fill($("away"), here(s).length ? `<a class="b" style="width:100%;margin-bottom:14px" href="#absent-${id}">See who is absent (${absent(s).length})</a>` : "");
      fill($("seg"), [["all", "Everyone"], ["no", "Not marked"], ["yes", "Present"]].map(([v, t]) => `<button type="button" data-a="show" data-id="${v}" data-k="seg${v}" aria-pressed="${show_ === v}">${t}</button>`).join(""));
      const r = people().filter(m => (m.status !== "Inactive" || p[m.id]) && find(m) && (!s.group || inGroup(m, s.group) || p[m.id]) && (!F.group || inGroup(m, F.group)) && (show_ === "all" || !!p[m.id] === (show_ === "yes"))), n = F.n || 150;
      return list(r.slice(0, n).map(m => `<button type="button" class="r" data-a="mark" data-id="${m.id}" data-k="mark${m.id}" aria-pressed="${!!p[m.id]}"><span class="tick">${icon("tick")}</span><span class="g"><b>${esc(nameOf(m))}</b><span class="soft">${esc(!s.group && cellOf(m)?.name || m.status)}${m.phone ? " · " + esc(m.phone) : ""}</span></span></button>`),
        F.q ? "Nobody by that name. Use Someone new to add and mark them." : show_ === "yes" ? "Nobody marked yet." : show_ === "no" ? "Everyone here is marked." : s.group ? "Nobody in this group yet. Choose people on its page, or use Someone new." : "No one on the register yet. Use Someone new to add the first person.") + more(r, n);
    },
  },
  absent: {
    shell: id => `${back("service-" + id, "Mark attendance")}<div id="head"></div><div class="seg" id="seg"></div><div id="live"></div>`,
    live(id) {
      const s = D.services[id]; if (!s) return gone;
      const away = absent(s), total = away.length + here(s).filter(k => D.members[k]).length;
      fill($("head"), `<div class="top"><div><h1>Absent from ${esc(s.name)}</h1><p class="soft" style="margin-top:4px">${esc(show(s.date))} · ${away.length} of ${plural(total, "person", "people")} absent</p></div>${here(s).length ? btn("csv-absent", "Export this list", "", id) : ""}</div>`);
      fill($("seg"), [["cell", "By cell"], ["ministry", "By ministry"], ["age", "By age group"]].map(([v, l]) => `<button type="button" data-a="sort" data-id="${v}" data-k="s${v}" aria-pressed="${sort === v}">${l}</button>`).join(""));
      if (!here(s).length) return `<p class="empty">Nobody is marked present by name yet, so there is no absent list. Mark attendance first.</p>`;
      const were = here(s).map(k => D.members[k] && { ...D.members[k], id: k }).filter(Boolean);
      const parts = sort === "age" ? [...AGES.map(a => ({ name: a[0], has: m => ageGroup(m) === a[0] })), { name: "Age not known", has: m => !ageGroup(m) }]
        : sort === "cell" ? [...cells().map(g => ({ name: g.name, g, has: m => inGroup(m, g.id) })), { name: "Not in a cell", has: m => !cellOf(m) }]
        : [...ministries().map(g => ({ name: g.name, g, has: m => inGroup(m, g.id) })), { name: "Not in a ministry", has: m => !ministriesOf(m) }];
      const full = parts.map(p => ({ ...p, out: away.filter(p.has), came: were.filter(p.has).length })), clear = full.filter(p => p.g && !p.out.length && p.came).map(p => p.name);
      return full.filter(p => p.out.length).map(p => {
        const lead = p.g && D.members[p.g.leader], also = m => sort === "cell" ? ministriesOf(m) : [cellOf(m)?.name || "No cell", sort === "age" && ministriesOf(m)].filter(Boolean).join(" · ");
        const text = lead && `Hello ${lead.first || ""}, these people in ${p.name} were absent from ${s.name} on ${show(s.date)}:\n` + p.out.slice(0, 40).map(m => `- ${nameOf(m)}${m.phone ? " (" + m.phone + ")" : ""}`).join("\n");
        return `<section><div class="top" style="margin-bottom:10px"><div><h2>${esc(p.name)}</h2><p class="soft">${p.out.length} of ${p.out.length + p.came} absent${p.g ? " · " + esc(leaders(p.g) ? "Led by " + leaders(p.g) : "No leader yet") : ""}</p></div>${lead?.phone ? `<a class="b p" target="_blank" rel="noopener" href="${chat(lead.phone, text)}">Send to leader</a>` : ""}</div>${list(p.out.map(m => checkRow(m, [also(m), m.phone].filter(Boolean).join(" · "))), "")}</section>`;
      }).join("") + (clear.length ? `<section><h2>Everyone came</h2><p>${esc(clear.join(", "))}</p></section>` : "") + (away.length ? "" : `<p class="empty">Nobody was absent.</p>`);
    },
  },
  noage: {
    shell: () => `${back("people", "People")}<div class="top"><div><h1>Age not known</h1><p class="soft">Pick an age group. If you know the date of birth, open the person and add it instead, so they move up by themselves.</p></div></div><div id="live"></div>`,
    live: () => list(people().filter(m => m.status !== "Inactive" && !ageGroup(m)).slice(0, 100).map(m => `<div class="r"><a class="g" href="#person-${m.id}"><b>${esc(nameOf(m))}</b><span class="soft">${esc(m.phone || m.status)}</span></a><select id="a_${m.id}" data-age="${m.id}" data-k="a${m.id}" aria-label="Age group for ${esc(nameOf(m))}" style="width:46%;margin:0">${opts(ageOpts("Choose"))}</select></div>`), "Everyone has an age group."),
  },
  groups: {
    shell: () => `<div class="top"><h1>Groups</h1><div id="gadd"></div></div><div class="seg" id="seg"></div><div id="live"></div>`,
    live() {
      const cell = kind === "cell", gs = cell ? cells() : ministries(), ps = people().filter(m => m.status !== "Inactive"), fu = followUps(), last = mainServices()[0];
      fill($("gadd"), btn("new-group", icon("plus") + (cell ? "Add a cell" : "Add a ministry"), "p"));
      fill($("seg"), [["cell", "Cell groups"], ["ministry", "Ministries"]].map(([v, l]) => `<button type="button" data-a="kind" data-id="${v}" data-k="k${v}" aria-pressed="${kind === v}">${l}</button>`).join(""));
      const line = g => {
        const mine = ps.filter(m => inGroup(m, g.id)), due = fu.filter(f => inGroup(f.m, g.id)).length;
        const sub = [leaders(g) ? "Led by " + leaders(g) : "No leader yet", cell && last && mine.length && `${mine.filter(m => last.present[m.id]).length} of ${mine.length} at church ${brief(last.date)}`, cell && due && `${due} to follow up`, !cell && g.meets].filter(Boolean).join(" · ");
        return row("group-" + g.id, g.name, sub, `<span class="n">${mine.length}</span>`);
      };
      return (cell && gs.length ? unplaced() : "") + list(gs.map(line), cell ? "No cells yet. Add each cell with its leader, then place every member in one." : "No ministries yet. Add music, drama and the rest, or start with the usual ones.")
        + (!cell && !gs.length ? `<div class="acts">${btn("usual", "Add the usual ministries")}</div>` : "");
    },
  },
  group: {
    shell: () => `${back("groups", "Groups")}<div id="live"></div>`,
    live(id) {
      const g = D.groups[id]; if (!g) return gone;
      const cell = isCell(g); kind = cell ? "cell" : "ministry";
      const all_ = people().filter(m => inGroup(m, id)), r = all_.filter(m => m.status !== "Inactive"), fu = followUps().filter(f => inGroup(f.m, id)), last = mainServices()[0], lead = D.members[g.leader];
      const mt = services().filter(s => s.group === id), away = last ? absent(last).filter(m => inGroup(m, id)) : [];
      const note = `Hello ${lead?.first || ""}, these people in ${g.name} need a follow-up:\n` + fu.slice(0, 30).map(f => `- ${nameOf(f.m)}${f.m.phone ? " (" + f.m.phone + ")" : ""}: ${f.why}`).join("\n");
      return `<div class="top"><div><h1>${esc(g.name)}</h1><p class="soft" style="margin-top:4px">${esc([leaders(g) ? "Led by " + leaders(g) : "No leader yet", g.meets, g.place].filter(Boolean).join(" · "))}</p></div><div class="acts">${btn("edit-group", "Edit", "", id)}${btn("group-people", "Choose people", "", id)}${btn("meeting", icon("tick") + "Record a meeting", "p", id)}</div></div>
        <div class="two"><section><div class="top" style="margin-bottom:10px"><h2>To follow up</h2>${fu.length && lead?.phone ? `<a class="b" target="_blank" rel="noopener" href="https://wa.me/${esc(wa(lead.phone))}?text=${esc(encodeURIComponent(note))}">Send to leader</a>` : ""}</div>${list(fu.map(f => personRow(f.m, f.why, "")), "Nobody here needs a call right now.")}
        ${fu.length && !lead?.phone ? `<p class="soft" style="margin-top:10px">${lead ? "Add the leader's phone number" : "Choose a leader"} to send this list by WhatsApp.</p>` : ""}</section>
        <section><h2>${last ? `Missed church on ${brief(last.date)}` : "Missed church"}</h2>${last && r.length ? `<p class="soft" style="margin-bottom:8px">${r.filter(m => last.present[m.id]).length} of ${r.length} were present</p>` : ""}${list(away.map(m => checkRow(m, m.phone || "")), !last ? "Shows here after your first main service." : r.length ? "Everyone was there." : "Nobody in this group yet.")}</section></div>
        <div class="two"><section><h2>${plural(r.length, "person", "people")}</h2>${list(all_.map(m => personRow(m, [g.leader === m.id ? "Leader" : g.assistant === m.id ? "Assistant leader" : "", m.phone].filter(Boolean).join(" · "))), "Nobody here yet. Use Choose people.")}</section>
        <section><h2>Meetings</h2>${list(mt.slice(0, F.n || 12).map(s => row("service-" + s.id, show(s.date), s.note || "", `<span class="n">${count(s)}</span>`)), "No meetings recorded yet.")}${more(mt, F.n || 12)}</section></div>
        <section>${btn("del-group", cell ? "Delete cell" : "Delete ministry", "danger", id)}</section>`;
    },
  },
  giving: {
    shell: () => `<div class="top"><h1>Giving</h1><div class="acts">${btn("csv-giving", "Export")}${btn("new-gift", icon("plus") + "Record giving", "p")}</div></div>
      <label for="fm" style="max-width:240px;margin-bottom:18px">Month<input id="fm" data-f="month" type="month" value="${esc(F.month ||= today().slice(0, 7))}"></label><div id="live"></div>`,
    live() {
      const r = all("giving").filter(g => String(g.date).startsWith(F.month || "")).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.created).localeCompare(String(a.created)));
      const by = Object.entries(Object.groupBy ? Object.groupBy(r, g => g.fund) : r.reduce((o, g) => ((o[g.fund] ||= []).push(g), o), {})).map(([f, l]) => [f, sum(l)]).sort((a, b) => b[1] - a[1]), n = F.n || 100;
      return r.length ? `<div class="two"><section><p class="soft">Total received</p><p class="big">${money(sum(r))}</p></section><ul class="parts">${by.map(([f, t]) => `<li><span>${esc(f)}</span><b>${money(t)}</b><i style="width:${t / Math.max(by[0][1], .01) * 100}%"></i></li>`).join("")}</ul></div>
        <section><h2>Entries</h2>${list(r.slice(0, n).map(g => `<button type="button" class="r" data-a="edit-gift" data-id="${g.id}" data-k="gift${g.id}"><span class="g"><b>${esc(g.member ? nameOf(D.members[g.member]) : "General collection")}</b><span class="soft">${esc([g.fund, g.method, brief(g.date), g.note].filter(Boolean).join(" · "))}</span></span><span class="n">${money(g.amount)}</span></button>`))}${more(r, n)}</section>`
        : `<p class="empty">Nothing recorded for this month.</p>`;
    },
  },
  setup: {
    shell: () => `<div class="top"><h1>Settings</h1></div><div id="live"></div>`,
    live() {
      const c = conf();
      return `<section style="margin-top:0"><dl><dt>Church</dt><dd>${esc(c.name || "Not set")}</dd>${[["Town or area", c.place], ["Pastor or leader", c.pastor], ["Phone", c.phone]].filter(x => x[1]).map(x => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join("")}<dt>Currency</dt><dd>${esc(c.currency)}</dd><dt>Dialling code</dt><dd>+${esc(c.dial)}</dd><dt>Services</dt><dd>${esc(c.services.join(", "))}</dd>${st.canEdit ? `<dt>Giving types</dt><dd>${esc(c.funds.join(", "))}</dd>` : ""}<dt>Follow up after</dt><dd>${plural(Number(c.missed), "missed service")}</dd></dl>
        ${st.canEdit ? `<div class="acts" style="margin-top:16px">${btn("church", "Change these", "p")}</div>` : ""}</section>
        <section><h2>Your records</h2><p style="max-width:62ch">${st.mode === "shared" ? "Records are saved online with this page. People you share it with as Contributors can add people and mark attendance; only you and Editors can see giving or change these settings." : "Records are kept only on this device, in this browser. Clearing browser data or losing the device loses them, so save a backup every week and keep it somewhere else."}</p>
        <div class="acts" style="margin-top:16px">${btn("backup", "Save a backup")}${btn("restore", "Restore a backup")}${btn("import", "Bring in a list")}${btn("csv-members", "Export people")}</div></section>`;
    },
  },
};
const gone = `<p class="empty">This record was removed.</p>`;
const back = (to, t) => `<a class="b" style="margin:-6px 0 14px;padding-left:8px" href="#${to}">${icon("back")}${t}</a>`;
const find = m => { const q = (F.q || "").trim().toLowerCase(); return !q || nameOf(m).toLowerCase().includes(q) || (/\d/.test(q) && String(m.phone || "").replace(/\s/g, "").includes(q.replace(/\s/g, ""))); };

// ---------- drawing ----------
function fill(el, html) {                     // redraw without losing keyboard focus
  if (!el || el._h === html) return;
  const k = el.contains(document.activeElement) && document.activeElement.dataset.k;
  el.innerHTML = el._h = html;
  if (k) el.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}
const where = () => { const [v, id] = location.hash.slice(1).split("-"); return V[v] && (v !== "giving" || st.canEdit) ? [v, id] : ["home"]; };
const TABS = { home: "Home", people: "People", attendance: "Attendance", groups: "Groups", giving: "Giving", setup: "Settings" };
const PARENT = { person: "people", service: "attendance", group: "groups", followup: "home", nocell: "groups", absent: "attendance", noage: "people" };
let drawn = null;
function draw() {
  const [v, id] = where(), key = location.hash;
  $("church").textContent = conf().name || "Church register";
  document.title = conf().name || "Church register";
  $("save").textContent = st.saving ? "Saving…" : "";
  if (st.mode === "loading" || st.mode === "unavailable" || !st.canWrite) {
    drawn = null;
    $("main").innerHTML = `<p class="empty">${st.mode === "unavailable" ? (self.claude ? "The records can't be opened here. Sign in to claude.ai and open the page from there, or ask the owner to share it with you." : "This browser won't let the app save records. Turn off private browsing, then open it again.") : !st.canWrite ? "You can open this page but not its records. Ask the owner to make you a Contributor." : st.stale ? "Still trying to reach the records. Check your connection." : "Opening the register…"}</p>`;
    return;
  }
  const gate = !conf().name.trim();
  if (gate && !st.sure) return;                // never ask to sign up before the saved details have been read
  document.body.classList.toggle("gate", gate);
  if (gate) {
    if (drawn !== "signup") { drawn = "signup"; $("main").innerHTML = signup(); }
    return;
  }
  fill($("nav"), Object.entries(TABS).filter(([k]) => k !== "giving" || st.canEdit).map(([k, t]) => `<a href="#${k}" class="${k}" data-k="${k}"${k === (PARENT[v] || v) ? ' aria-current="page"' : ""}>${icon(k)}${t}</a>`).join(""));
  if (drawn !== key) {
    drawn = key; F = {};
    $("main").innerHTML = `<div id="notes"></div>` + V[v].shell(id);
    scrollTo(0, 0);
  }
  fill($("notes"), (st.stale ? `<div class="note">Can't reach the records right now. What you see may be out of date.</div>` : "") +
    (v === "home" && examples().length ? `<div class="note"><span>The app is showing made-up example records.</span>${btn("clear-example", "Clear examples")}</div>` : ""));
  fill($("live"), V[v].live(id));
}
// ---------- sign up: the first screen, until the church has a name ----------
const COUNTRIES = { Ghana: ["GHS", "233"], Nigeria: ["NGN", "234"], Kenya: ["KES", "254"], Uganda: ["UGX", "256"], Tanzania: ["TZS", "255"], "South Africa": ["ZAR", "27"], "Côte d'Ivoire": ["XOF", "225"], Togo: ["XOF", "228"], Benin: ["XOF", "229"], "United Kingdom": ["GBP", "44"], "United States": ["USD", "1"], Canada: ["CAD", "1"], "Another country": ["USD", "1"] };
const signup = () => st.canEdit ? `<div class="join"><div class="board"><p id="hello">Welcome</p><h1 id="sign">Sign up your church</h1><p>Keep your members, cells, ministries, attendance and giving in one place.</p></div>
  <form id="signup"><h2>Church details</h2>
  ${field(["name", "Church name", "text", { req: 1, attr: 'autocomplete="organization" maxlength="80"' }], "")}${field(["place", "Town or area", "text"], "")}${field(["pastor", "Pastor or leader in charge", "text", { attr: 'autocomplete="name"' }], "")}
  <div class="f2">${field(["phone", "Church phone", "tel", { attr: 'autocomplete="tel"' }], "")}${field(["country", "Country", "select", { opts: Object.keys(COUNTRIES) }], "Ghana")}</div>
  <p class="err" id="serr" role="alert"></p><button class="p">Sign up</button>
  <p class="soft">Moving from another phone? ${btn("restore", "Restore a backup", "link")}</p></form></div>`
  : `<p class="empty">This church has not signed up yet. The owner of this page needs to do that first.</p>`;
document.addEventListener("submit", e => {
  if (e.target.id !== "signup") return;
  e.preventDefault();
  const { country, ...v } = Object.fromEntries([...new FormData(e.target)].map(([k, x]) => [k, x.trim()]));
  if (!v.name) { $("serr").textContent = "Enter the church name."; return; }
  const [currency, dial] = COUNTRIES[country];
  Store.put("settings/church", { ...conf(), ...v, currency, dial, since: today() });
  history.replaceState(null, "", "#home");      // no hashchange event, which would close the form opened below
  draw(); toast(`${v.name} is signed up`);
  if (country === "Another country") open("church");
});
document.addEventListener("input", e => { if (e.target.form?.id === "signup" && e.target.name === "name") $("sign").textContent = e.target.value.trim() || "Sign up your church"; });
let toastT;
function toast(text, undo) {
  $("toast").innerHTML = `<span>${esc(text)}</span>${undo ? `<button type="button">Undo</button>` : ""}`;
  $("toast").hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $("toast").hidden = true, undo ? 9000 : 4500);
  if (undo) $("toast").querySelector("button").onclick = () => { $("toast").hidden = true; undo(); };
}

// ---------- forms ----------
const field = ([k, label, type = "text", x = {}], val) => {
  const a = `id="f_${k}" name="${k}"${x.req ? " required" : ""}${x.attr ? " " + x.attr : ""}`;
  if (type === "select") return `<label>${label}<select ${a}>${opts(x.opts, val)}</select></label>`;
  if (type === "area") return `<label>${label}<textarea ${a}>${esc(val)}</textarea></label>`;
  if (type === "pick") return `<fieldset><legend>${label}</legend>${x.opts.length ? `<div class="pick">${x.opts.map(([v, t]) => `<label><input type="checkbox" id="f_${k}_${esc(v)}" name="${k}" value="${esc(v)}"${(val || []).includes(v) ? " checked" : ""}>${esc(t)}</label>`).join("")}</div>` : `<p class="soft">${x.none}</p>`}</fieldset>`;
  if (type === "hidden") return `<input type="hidden" ${a} value="${esc(val)}">`;
  if (type === "file") return `<label>${label}<input type="file" ${a}></label>`;
  return `<label>${label}<input type="${type}" ${a} value="${esc(val)}"${x.list ? ` list="l_${k}"` : ""}>${x.list ? `<datalist id="l_${k}">${opts(x.list)}</datalist>` : ""}</label>`;
};
const groupOpts = () => ministries().map(g => [g.id, g.name]);
const peopleOpts = none => [["", none], ...people().map(m => [m.id, nameOf(m)])];
const withCurrent = (arr, v) => v && !arr.includes(v) ? [...arr, v] : arr;
const lines = s => [...new Set(String(s).split("\n").map(x => x.trim()).filter(Boolean))];
const NUM = 'min="0" step="1" inputmode="numeric"';
function ageError(v, optional) {              // everyone added must land in an age group
  if (v.dob && (v.dob > today() || v.dob < "1900")) return "Check the date of birth.";
  if (v.dob) v.ageGroup = "";
  else if (!v.ageGroup && !optional) return "Enter the date of birth, or choose an age group if you don't know it.";
}
const FORMS = {
  member: { title: id => id ? "Edit person" : "Add a person", col: "members",
    init: () => ({ status: "Member" }),
    fields: () => [[["first", "First name", "text", { req: 1, attr: 'autocomplete="off"' }], ["last", "Last name", "text", { attr: 'autocomplete="off"' }]], [["phone", "Phone", "tel"], ["status", "Status", "select", { opts: STATUS }]], [["gender", "Gender", "select", { opts: [["", "Not given"], "Female", "Male"] }], ["dob", "Date of birth", "date"]], ["ageGroup", "Age group, only if you don't know the date of birth", "select", { opts: ageOpts("Work it out from date of birth") }], ["cell", "Cell group", "select", { opts: cellOpts() }], ["groups", "Ministries", "pick", { opts: groupOpts(), none: "No ministries yet. Add them on the Groups screen." }], ["email", "Email", "email"], ["address", "Address"], [["family", "Family name", "text", { list: [...new Set(people().map(m => m.family).filter(Boolean))] }], ["joined", "Date joined", "date"]], ["notes", "Notes", "area"]],
    save(id, v, was) {
      const bad = ageError(v, id && !ageGroup(was)); if (bad) return bad;
      const twin = !id && people().find(m => nameOf(m).toLowerCase() === nameOf(v).toLowerCase());
      if (twin && !dlg.sure) { dlg.sure = true; return `${nameOf(twin)} is already on the register. Save again to add another person with the same name.`; }
      if (cells().length && needsCell(v) && !dlg.noCell && (!id || cellOf(was))) { dlg.noCell = true; return `Choose a cell for ${v.first}, or save again to do it later.`; }
      if (!v.groups) v.groups = [];
      const n = id || uid(); id ? Store.patch("members/" + id, v) : Store.put("members/" + n, { ...v, created: today() });
      if (!id) location.hash = "person-" + n;
    } },
  quick: { title: () => "Someone new", button: "Add and mark present", init: id => ({ cell: isCell(D.groups[D.services[id]?.group]) ? D.services[id].group : "", status: "Visitor", first: (F.q || "").trim().split(/\s+/)[0], last: (F.q || "").trim().split(/\s+/).slice(1).join(" ") }),
    fields: () => [[["first", "First name", "text", { req: 1 }], ["last", "Last name"]], [["phone", "Phone", "tel"], ["status", "Status", "select", { opts: STATUS.slice(0, 3) }]], [["dob", "Date of birth", "date"], ["ageGroup", "Or age group", "select", { opts: ageOpts("Choose") }]], ["cell", "Cell group", "select", { opts: cellOpts() }]],
    save(id, v) { const bad = ageError(v); if (bad) return bad; const n = uid(), g = D.services[id]?.group; Store.put("members/" + n, { ...v, groups: g && !isCell(D.groups[g]) ? [g] : [], created: D.services[id]?.date || today() }); Store.patch("services/" + id, { present: { [n]: true } }); F.q = ""; if ($("q")) $("q").value = ""; toast(`${nameOf(v)} added and marked present`); } },
  group: { title: id => id ? "Edit details" : kind === "cell" ? "Add a cell" : "Add a ministry", col: "groups", init: () => ({ kind }),
    fields: () => [["name", "Name", "text", { req: 1 }], ["kind", "This is a", "select", { opts: [["cell", "Cell group"], ["ministry", "Ministry or department"]] }], [["leader", "Leader", "select", { opts: peopleOpts("No leader yet") }], ["assistant", "Assistant leader", "select", { opts: peopleOpts("None") }]], [["meets", "When it meets"], ["place", "Where it meets"]]],
    save(id, v, was) {
      const n = id || uid(), mine = id ? people().filter(m => inGroup(m, id)) : [];
      if (all("groups").some(g => g.id !== id && isCell(g) === isCell(v) && String(g.name).toLowerCase() === v.name.toLowerCase())) return `There is already one called ${v.name}.`;
      if (v.leader && v.leader === v.assistant) return "Choose two different people as leader and assistant.";
      id ? Store.patch("groups/" + id, v) : Store.put("groups/" + n, v);
      // Changing the kind keeps the people. Someone who already has a cell stays in that one.
      if (id && isCell(was) !== isCell(v)) for (const m of mine) Store.patch("members/" + m.id, isCell(v) ? { cell: cellOf(m) && m.cell !== id ? m.cell : id, groups: (m.groups || []).filter(g => g !== id) } : { cell: "", groups: [...new Set([...(m.groups || []), id])] });
      // A cell leader without a cell joins the one they lead.
      if (isCell(v)) for (const l of [v.leader, v.assistant]) if (D.members[l] && !cellOf(D.members[l])) Store.patch("members/" + l, { cell: n });
      if (!id) location.hash = "group-" + n;
    } },
  roster: { title: id => `People in ${D.groups[id]?.name}`, init: id => ({ who: people().filter(m => inGroup(m, id)).map(m => m.id) }),
    fields: () => [["who", "Tick everyone who belongs. A person can be in only one cell, so ticking someone from another cell moves them here.", "pick", { opts: people().map(m => [m.id, nameOf(m) + (isCell(D.groups[dlg.id]) && cellOf(m) && m.cell !== dlg.id ? ` (${cellOf(m).name})` : "")]), none: "Add people to the register first." }]].map(f => isCell(D.groups[dlg.id]) ? f : [f[0], "Tick everyone who belongs", ...f.slice(2)]),
    save(id, v) {
      for (const m of people()) {
        const on = (v.who || []).includes(m.id); if (on === inGroup(m, id)) continue;
        Store.patch("members/" + m.id, isCell(D.groups[id]) ? { cell: on ? id : "" } : { groups: on ? [...(m.groups || []), id] : m.groups.filter(g => g !== id) });
      }
    } },
  service: { title: id => id ? "Meeting details" : "Take attendance", button: "Save", col: "services", init: () => ({ date: today(), name: conf().services[0] }),
    fields: v => [["date", "Date", "date", { req: 1 }], ["name", "Service", "select", { opts: withCurrent(conf().services, v.name) }], ["others", "People counted but not named (children, guests)", "number", { attr: NUM }], ["note", "Note or topic"], ["group", "", "hidden"]],
    save(id, v) {
      const twin = services().find(s => s.id !== id && s.date === v.date && s.name === v.name && (s.group || "") === v.group);
      if (twin && id) return "That is already recorded for this date.";
      v.others = Number(v.others) || 0;
      if (twin) { location.hash = "service-" + twin.id; toast("That was already started, so here it is"); return; }
      const n = id || uid(); id ? Store.patch("services/" + id, v) : Store.put("services/" + n, { ...v, present: {}, created: new Date().toISOString() });
      if (!id) location.hash = "service-" + n;
    } },
  gift: { title: id => id ? "Edit entry" : "Record giving", col: "giving", init: () => ({ date: today(), fund: conf().funds[0], method: "Cash" }),
    fields: v => [[["amount", `Amount (${esc(conf().currency)})`, "number", { req: 1, attr: 'min="0.01" step="0.01" inputmode="decimal"' }], ["date", "Date", "date", { req: 1 }]], [["fund", "Type", "select", { opts: withCurrent(conf().funds, v.fund) }], ["method", "Paid by", "select", { opts: ["Cash", "Mobile money", "Bank transfer", "Card", "Cheque"] }]], ["member", "From", "select", { opts: peopleOpts("General collection") }], ["note", "Note or receipt number"]],
    extra: id => id ? btn("del-gift", "Delete entry", "danger", id) : "",
    save(id, v) { v.amount = Math.round(Number(v.amount) * 100) / 100; id ? Store.patch("giving/" + id, v) : Store.put("giving/" + uid(), { ...v, created: new Date().toISOString() }); if (!id && $("fm") && F.month !== v.date.slice(0, 7)) $("fm").value = F.month = v.date.slice(0, 7); toast(`${money(v.amount)} recorded`); } },
  contact: { title: id => `Contact with ${nameOf(D.members[id])}`, init: () => ({ date: today() }),
    fields: () => [[["how", "How", "select", { opts: ["Phone call", "WhatsApp", "Home visit", "Hospital visit", "Spoke at church"] }], ["date", "Date", "date", { req: 1 }]], ["text", "What was said or needed", "area"]],
    save(id, v) { Store.patch("members/" + id, { log: [...(D.members[id]?.log || []), v].sort((a, b) => a.date.localeCompare(b.date)) }); } },
  church: { title: () => "Church settings", init: () => { const c = conf(); return { ...c, services: c.services.join("\n"), funds: c.funds.join("\n") }; },
    fields: () => [["name", "Church name", "text", { req: 1 }], ["place", "Town or area"], [["pastor", "Pastor or leader"], ["phone", "Church phone", "tel"]], [["currency", "Currency", "select", { opts: withCurrent(["GHS", "NGN", "KES", "UGX", "TZS", "ZAR", "XOF", "USD", "GBP", "EUR", "CAD"], conf().currency) }], ["dial", "Country dialling code", "text", { req: 1, attr: 'inputmode="numeric" pattern="[0-9]{1,4}" title="Numbers only, such as 233"' }]], ["services", "Services, one per line. The first is your main service.", "area", { req: 1 }], ["funds", "Giving types, one per line", "area", { req: 1 }], ["missed", "Follow up after this many missed main services", "number", { req: 1, attr: 'min="1" max="20"' }]],
    save(_, v) { if (!v.name) return "Enter the church name."; v.services = lines(v.services); v.funds = lines(v.funds); v.missed = Number(v.missed); if (!v.services.length || !v.funds.length) return "Keep at least one service and one giving type."; Store.put("settings/church", { ...conf(), ...v }); } },
  import: { title: () => "Bring in a list", button: "Add these people",
    intro: "Copy the rows from Excel or Google Sheets, headings included, and paste them here, or choose a CSV file. Headings it knows: name, first name, last name, phone, email, gender, date of birth, age or age group, address, status, cell, ministries, family, joined, notes. Write dates as 1990-05-24.",
    fields: () => [["file", "CSV file", "file", { attr: 'accept=".csv,.tsv,.txt,text/csv"' }], ["text", "Or paste rows", "area"]],
    save(_, v) { return importPeople(v.text); } },
  restore: { title: () => "Restore a backup", button: "Restore", intro: "Records in the file replace matching ones here. Anything not in the file stays as it is.",
    fields: () => [["file", "Backup file", "file", { req: 1, attr: 'accept=".json,application/json"' }]],
    save(_, v) { return restore(v.text); } },
};
let dlg = null;
function open(kind, id = "", vals) {
  const f = FORMS[kind], col = f.col && id && D[f.col][id], v = vals || col || f.init?.(id) || {};
  dlg = { kind, id, text: "" };
  const fs = f.fields(v).map(x => Array.isArray(x[0]) ? `<div class="f2">${x.map(y => field(y, v[y[0]])).join("")}</div>` : field(x, v[x[0]])).join("");
  $("dlg").innerHTML = `<form id="form"><h2 id="dlgt">${esc(f.title(id))}</h2>${f.intro ? `<p>${f.intro}</p>` : ""}${fs}${f.extra?.(id) || ""}<p class="err" id="err" role="alert"></p><div class="acts"><button type="button" data-a="close">Cancel</button><button class="p">${f.button || "Save"}</button></div></form>`;
  if (!$("dlg").open) $("dlg").showModal();
}
const values = () => {
  const o = {}; if (!$("form")) return o;
  for (const e of $("form").elements) if (e.name && e.type !== "file") e.type === "checkbox" ? (o[e.name] ||= [], e.checked && o[e.name].push(e.value)) : o[e.name] = e.value.trim();
  return o;
};
const shut = () => { dlg = null; $("dlg").close(); $("dlg").innerHTML = ""; };
$("dlg").addEventListener("close", () => { dlg = null; });
$("dlg").addEventListener("submit", async e => {
  e.preventDefault(); const f = FORMS[dlg.kind], v = values(), file = $("f_file")?.files[0];
  if (file) v.text = await file.text();
  if (!dlg) return;
  const err = f.save(dlg.id, v, FORMS[dlg.kind].col && D[f.col][dlg.id] || {});
  if (err) $("err").textContent = err; else shut();
});
function ask(title, text, yes, go) {
  dlg = null;
  $("dlg").innerHTML = `<form method="dialog"><h2 id="dlgt">${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button type="button" data-a="close">Cancel</button><button type="button" class="p" id="yes">${esc(yes)}</button></div></form>`;
  $("yes").onclick = () => { shut(); go(); };
  if (!$("dlg").open) $("dlg").showModal();
}

// ---------- files in and out ----------
async function saveFile(filename, data, type) {
  try {
    if (self.claude?.use) { const d = await claude.use("downloads"); if (!d) return toast("Files can't be saved from this view"); await d.save({ filename, data }); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch { toast("The file was not saved"); }
}
// A leading quote stops spreadsheets running text such as =1+1 as a formula. Import takes it off again.
const cell = v => { let s = String(v ?? ""); if (/^[=+\-@\t]/.test(s) && !/^[+-]?[\d\s().-]+$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (name, rows) => saveFile(`${name}-${today()}.csv`, "\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n"), "text/csv");
function parse(text) {
  text = text.replace(/^\ufeff/, ""); const sep = text.split("\n")[0].includes("\t") ? "\t" : text.split("\n")[0].includes(";") ? ";" : ",";
  const rows = [[]]; let s = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c !== '"') s += c; else if (text[i + 1] === '"') { s += c; i++; } else q = false; }
    else if (c === '"' && !s) q = true;
    else if (c === sep) { rows.at(-1).push(s); s = ""; }
    else if (c === "\n") { rows.at(-1).push(s); s = ""; rows.push([]); }
    else if (c !== "\r") s += c;
  }
  rows.at(-1).push(s);
  return rows.map(r => r.map(x => x.trim().replace(/^'(?=[=+\-@])/, ""))).filter(r => r.some(Boolean));
}
const HEADS = { name: "name", fullname: "name", member: "name", firstname: "first", first: "first", othernames: "first", lastname: "last", last: "last", surname: "last", phone: "phone", phonenumber: "phone", mobile: "phone", contact: "phone", telephone: "phone", email: "email", emailaddress: "email", gender: "gender", sex: "gender", dateofbirth: "dob", birthday: "dob", birthdate: "dob", dob: "dob", age: "ageGroup", agegroup: "ageGroup", category: "ageGroup", address: "address", location: "address", status: "status", groups: "groups", group: "groups", department: "groups", departments: "groups", ministry: "groups", ministries: "groups", cell: "cell", cellgroup: "cell", cellname: "cell", family: "family", joined: "joined", datejoined: "joined", notes: "notes" };
const goodDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(day(s)) && iso(day(s)) === s;
function importPeople(text) {
  const rows = parse(text || ""); if (rows.length < 2) return "Paste a heading row and at least one person.";
  const heads = rows[0].map(h => HEADS[h.toLowerCase().replace(/[^a-z]/g, "")]);
  if (!heads.includes("name") && !heads.includes("first")) return "The first row needs a heading called Name or First name.";
  const key = m => nameOf(m).toLowerCase() + "|" + String(m.phone || "").replace(/\D/g, "").slice(-9), have = new Set(people().map(key)), gid = Object.fromEntries(all("groups").map(g => [isCell(g) + String(g.name).toLowerCase(), g.id]));
  const need = (name, cell) => { const k = cell + name.toLowerCase(); if (!gid[k]) { gid[k] = uid(); Store.put("groups/" + gid[k], { name, kind: cell ? "cell" : "ministry" }); } return gid[k]; };
  let added = 0, dup = 0, dates = 0, blank = 0;
  for (const r of rows.slice(1)) {
    const m = { first: "", last: "", status: "Member", groups: [], created: today() };
    heads.forEach((h, i) => { if (h && r[i]) m[h] = r[i]; });
    if (m.name) { if (!m.first) { const p = m.name.split(/\s+/); m.first = p.shift(); m.last ||= p.join(" "); } delete m.name; }
    if (!m.first && !m.last) { blank++; continue; }
    if (have.has(key(m))) { dup++; continue; } have.add(key(m));
    m.status = STATUS.find(s => s.toLowerCase() === m.status.toLowerCase()) || "Member";
    if (m.gender) m.gender = /^f/i.test(m.gender) ? "Female" : /^m/i.test(m.gender) ? "Male" : "";
    for (const d of ["dob", "joined"]) if (m[d] && !goodDate(m[d])) { m.notes = [m.notes, `${d === "dob" ? "Birthday" : "Joined"}: ${m[d]}`].filter(Boolean).join("\n"); delete m[d]; dates++; }
    if (m.ageGroup) { const a = m.ageGroup; m.ageGroup = /^\d{1,3}$/.test(a) ? band(+a) : AGES.find(x => x[0].slice(0, 4).toLowerCase() === a.slice(0, 4).toLowerCase())?.[0] || ""; }
    if (m.dob > today()) delete m.dob;
    if (typeof m.groups === "string") m.groups = lines(m.groups.replace(/[,;|]/g, "\n")).map(g => need(g, false));
    if (m.cell) m.cell = need(m.cell, true);
    Store.put("members/" + uid(), m); added++;
  }
  location.hash = "people";
  toast(`${plural(added, "person", "people")} added` + (dup ? `, ${dup} already on the register` : "") + (blank ? `, ${blank} without a name skipped` : "") + (dates ? `. ${plural(dates, "date")} not understood, kept in notes` : ""));
}
function restore(text) {
  let b; try { b = JSON.parse(text); } catch { }
  if (b?.app !== "church-register" || !b.data) return "That isn't a backup from this app.";
  let n = 0;
  for (const c of COLS) for (const [id, v] of Object.entries(b.data[c] || {})) if (/^[a-z0-9]{1,40}$/i.test(id) && v && typeof v === "object" && !Array.isArray(v)) { Store.put(`${c}/${id}`, v); n++; }
  toast(`${plural(n, "record")} restored`);
}

// ---------- example records ----------
const examples = () => COLS.flatMap(c => all(c).filter(d => d.example).map(d => `${c}/${d.id}`));
function addExamples() {
  const make = (name, kind, meets, place = "") => { const id = uid(); Store.put("groups/" + id, { name, kind, meets, place, example: true }); return id; };
  const gs = [make("Music", "ministry", "Saturdays, 4 pm"), make("Drama", "ministry", "Fridays, 6 pm"), make("Ushering", "ministry", ""), make("Media", "ministry", "")];
  const cs = [make("Bethel cell", "cell", "Wednesdays, 7 pm", "Mensah home"), make("Shiloh cell", "cell", "Wednesdays, 7 pm", "Church annex"), make("Zion cell", "cell", "Thursdays, 6 pm", "Asante home")];
  const names = "Ama Mensah,Kwame Boateng,Efua Owusu,Kofi Asante,Abena Osei,Yaw Darko,Akosua Appiah,Kwesi Addo,Adwoa Sarpong,Kojo Antwi,Esi Quaye,Nana Agyeman,Afia Badu,Fiifi Mensah,Maame Ofori,Paul Tetteh,Grace Lamptey,Daniel Nkrumah,Ruth Acheampong,Samuel Ansah,Mercy Donkor,Joseph Amoah,Lydia Frimpong,Isaac Gyasi".split(",");
  const ids = names.map((n, i) => {
    const id = uid(), [first, last] = n.split(" "), b = day(shift(today(), i * 13 + 2));
    b.setFullYear(b.getFullYear() - [38, 42, 46, 51, 57, 63, 8, 13, 16, 21, 24, 29, 33, 41, 50, 62, 9, 17, 23, 28, 45, 70, 7, 31][i]);
    Store.put("members/" + id, { first, last, phone: "024 555 " + String(100 + i).padStart(4, "0"), status: i > 21 ? "Visitor" : i > 19 ? "New believer" : "Member", gender: "", dob: iso(b), groups: i % 3 ? [gs[i % 4]] : [], cell: i < 18 ? cs[i % 3] : "", family: last === "Mensah" ? "Mensah" : "", created: shift(today(), i > 19 ? -9 : -120), example: true });
    return id;
  });
  cs.forEach((c, i) => {
    Store.patch("groups/" + c, { leader: ids[i], assistant: ids[i + 3] });
    for (let w = 1; w < 5; w++) Store.put("services/" + uid(), { date: shift(today(), -7 * w), name: D.groups[c].name + " meeting", group: c, others: 0, note: "", present: Object.fromEntries(ids.filter((_, j) => j < 18 && j % 3 === i && (j + w) % 5).map(k => [k, true])), created: today(), example: true });
  });
  let d = new Date(); d.setDate(d.getDate() - (d.getDay() || 7));
  for (let w = 0; w < 10; w++) {
    const present = {}; ids.forEach((id, i) => { if (!((i === 4 && w < 3) || (i === 11 && w < 4) || (i > 19 && w > 0) || (i * 7 + w * 5) % 9 === 0)) present[id] = true; });
    const date = shift(iso(d), -7 * w);
    Store.put("services/" + uid(), { date, name: conf().services[0], others: 6 + (w * 5) % 9, note: "", present, created: date, example: true });
    if (st.canEdit) { Store.put("giving/" + uid(), { date, amount: 640 + (w * 173) % 400, fund: "Offering", method: "Cash", member: "", note: "", created: date, example: true }); Store.put("giving/" + uid(), { date, amount: 150 + w * 20, fund: "Tithe", method: "Mobile money", member: ids[w], note: "", created: date, example: true }); }
  }
}

// ---------- actions ----------
function removeWithUndo(path, label, to) {
  const [c, id] = path.split("/"), old = D[c][id]; if (!old) return;
  Store.remove(path); if (to) location.hash = to; toast(label, () => Store.put(path, old));
}
document.addEventListener("change", e => {
  const a = e.target.dataset?.age, g = e.target.value;
  if (a && g) { Store.patch("members/" + a, { ageGroup: g }); return toast(`${nameOf(D.members[a])} added to ${g}`, () => Store.patch("members/" + a, { ageGroup: "" })); }
  const m = e.target.dataset?.cell; if (!m || !g) return;
  Store.patch("members/" + m, { cell: g }); toast(`${nameOf(D.members[m])} added to ${D.groups[g].name}`, () => Store.patch("members/" + m, { cell: "" }));
});
const A = {
  close: shut, more: () => { F.n = (F.n || 150) + 200; draw(); }, show: v => { F.show = v; F.n = 0; draw(); },
  mark: m => { const id = where()[1]; Store.patch("services/" + id, { present: { [m]: !D.services[id].present?.[m] } }); draw(); },
  take: () => { const s = churchServices().find(x => x.date === today()); s && churchServices().filter(x => x.date === today()).length === 1 && where()[0] === "home" ? location.hash = "service-" + s.id : open("service"); },
  "new-member": () => open("member"), "edit-member": id => open("member", id), quick: id => open("quick", id), contact: id => open("contact", id),
  sort: v => { sort = v; draw(); }, kind: v => { kind = v; draw(); }, meeting: id => open("service", "", { date: today(), name: `${D.groups[id].name} meeting`, group: id }),
  usual: () => ["Music", "Drama", "Ushering", "Media", "Children", "Prayer"].forEach(name => Store.put("groups/" + uid(), { name, kind: "ministry" })),
  "new-group": () => open("group"), "edit-group": id => open("group", id), "group-people": id => open("roster", id),
  "edit-service": id => open("service", id), "new-gift": () => open("gift"), "edit-gift": id => open("gift", id), church: () => open("church"), import: () => open("import"), restore: () => open("restore"),
  "del-member": id => ask(`Remove ${nameOf(D.members[id])}?`, "Their details and contact notes are deleted. Past service totals stay the same. If they moved away, you can set their status to Inactive instead.", "Remove", () => removeWithUndo("members/" + id, "Person removed", "people")),
  "del-service": id => ask("Delete this service?", `${count(D.services[id])} people are marked present. The attendance for this date will be lost.`, "Delete", () => removeWithUndo("services/" + id, "Service deleted", "attendance")),
  "del-group": id => ask(`Delete ${D.groups[id].name}?`, isCell(D.groups[id]) ? "The people in it stay on the register but will have no cell until you place them. Its past meetings are kept." : "The people in it stay on the register. Its past meetings are kept.", "Delete", () => removeWithUndo("groups/" + id, "Group deleted", "groups")),
  "del-gift": id => { shut(); removeWithUndo("giving/" + id, "Entry deleted"); },
  example: addExamples,
  "clear-example": () => ask("Clear the example records?", "Everything made up is deleted. People and services you added yourself stay.", "Clear", () => { examples().forEach(Store.remove); location.hash = "home"; }),
  backup: () => saveFile(`church-backup-${today()}.json`, JSON.stringify({ app: "church-register", version: 1, saved: new Date().toISOString(), data: D }), "application/json"),
  "csv-members": () => csv("people", [["First name", "Last name", "Phone", "Email", "Gender", "Date of birth", "Age group", "Address", "Status", "Cell", "Ministries", "Family", "Joined", "Notes"], ...people().map(m => [m.first, m.last, m.phone, m.email, m.gender, m.dob, ageGroup(m), m.address, m.status, cellOf(m)?.name, ministriesOf(m).replace(/, /g, "; "), m.family, m.joined, m.notes])]),
  "csv-services": () => csv("attendance", [["Date", "Service", "Cell or ministry", "By name", "Counted", "Total", "Absent", ...AGES.map(a => a[0]), "Note"], ...services().map(s => [s.date, s.name, D.groups[s.group]?.name, here(s).length, s.others || 0, count(s), here(s).length ? absent(s).length : "", ...byAge(here(s).map(k => D.members[k]).filter(Boolean)).map(x => x[1]), s.note])]),
  "csv-service": id => csv("service-" + D.services[id].date, [["Name", "Phone", "Status", "Age group", "Cell", "Ministries", "Present"], ...people().filter(m => D.services[id].present?.[m.id] || (m.status !== "Inactive" && (!D.services[id].group || inGroup(m, D.services[id].group)))).map(m => [nameOf(m), m.phone, m.status, ageGroup(m), cellOf(m)?.name, ministriesOf(m), D.services[id].present?.[m.id] ? "Yes" : "No"])]),
  "csv-absent": id => csv("absent-" + D.services[id].date, [["Name", "Phone", "Age group", "Cell", "Cell leader", "Ministries"], ...absent(D.services[id]).map(m => [nameOf(m), m.phone, ageGroup(m), cellOf(m)?.name, cellOf(m) && leaders(cellOf(m)), ministriesOf(m)])]),
  "csv-giving": () => csv("giving", [["Date", "From", "Type", "Paid by", "Amount", "Currency", "Note"], ...all("giving").filter(g => String(g.date).startsWith(F.month || "")).sort((a, b) => a.date.localeCompare(b.date)).map(g => [g.date, g.member ? nameOf(D.members[g.member]) : "General collection", g.fund, g.method, g.amount, conf().currency, g.note])]),
};
document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b) A[b.dataset.a]?.(b.dataset.id); });
document.addEventListener("input", e => {
  const f = e.target.dataset?.f; if (f) { F[f] = e.target.value; F.n = 0; draw(); }
  self.claude?.hot?.snapshot(() => $("signup") ? { join: Object.fromEntries(new FormData($("signup"))) } : dlg && { ...dlg, vals: values() });      // keep a half-filled form if the page updates
});
addEventListener("hashchange", () => { if ($("dlg").open) shut(); draw(); $("main").focus({ preventScroll: true }); });
addEventListener("beforeunload", e => { if (st.saving) e.preventDefault(); });
$("gear").innerHTML = icon("setup");

// ---------- start ----------
let held = null;
self.claude?.hot?.ready?.(d => { held = d; reopen(); });
const reopen = () => {
  if (held?.join && $("signup")) { for (const k in held.join) if ($("f_" + k)) $("f_" + k).value = held.join[k]; held = null; return; }
   if (held?.kind && FORMS[held.kind] && ["local", "shared"].includes(st.mode)) { const h = held; held = null; open(h.kind, h.id, h.vals); } };
Store.open(() => { draw(); reopen(); }, e => toast(e?.code === "quota_exceeded" ? "Not saved: the storage is full" : "That change was not saved. Try again."));
if (!self.claude?.use && "serviceWorker" in navigator) {
  document.head.insertAdjacentHTML("beforeend", `<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-180.png">`);
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
}
