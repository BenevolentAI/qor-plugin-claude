const SNAP = /*__QOR_DATA__*/null;
(function () {
  if (!SNAP) return;
  const SERVER = SNAP.server || "Qor";
  const ORG = SNAP.organisation;
  const INTENT = "Show the viewer a Getting started overview of Qor, generated from their own briefings and Qor's briefing types.";
  let DETAILS = {};
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const an = w => /^[aeiou]/i.test(String(w)) ? "an" : "a";
  const fmtDate = v => { const d = new Date(String(v).slice(0, 10) + "T00:00:00"); return isNaN(d) ? String(v || "") : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  /* ---------- reading a section's structure (describe_section), with no knowledge of briefing types ---------- */
  const EVIDENCE = new Set(["sources", "citations", "references", "evidence", "excerpts", "basis"]);
  const SKIP = new Set(["rounds", "excluded", "not_enriched", "entries", "by_category", "by_nature", "by_phase", "events", "other_ids", "aliases",
    "was_updated", "update_rationale", "discovered_by", "data_quality", "found_by_slices", "competitor_ids"]);
  const META = new Set(["run", "schema_version", "as_of", "cost_usd", "source_analysis", "references", "ledger", "basis"]);
  const LABEL_KEYS = ["defined_drug_name", "display", "company_name", "asset_name", "name", "title", "acronym", "trial_id"];
  const CAT_KEYS = ["company", "company_name", "sponsor", "company_type", "sponsor_type", "phase", "highest_phase", "stage", "development_stage",
    "mechanism_class", "mechanism", "biological_target", "target", "modality", "therapeutic_modality", "route", "indication", "region", "capital",
    "rights_status", "bucket", "category", "nature", "urgency_level", "approach_timing"];
  const FAMILY = [/mechanism/, /phase|stage/, /company|sponsor/, /modality/, /indication/, /tier|band/, /route/, /region/, /target/];
  const INSIGHT_KEYS = new Set(["key_insight", "key_insights", "recommendation", "recommended_approach", "strategic_implications", "executive_summary",
    "overall_signal_conclusion", "counterparty_recommendation"]);
  const human = k => k.length <= 3 ? k.toUpperCase() : k.replace(/_/g, " ");
  const singular = w => w.replace(/(?<!s)s$/, "");
  const many = l => l && (/s$/.test(l.noun) ? l.noun : `${l.noun} entries`);
  const fieldsOf = n => (n && n.kind === "object" && n.fields && !Array.isArray(n.fields)) ? n.fields : {};

  function leaves(node, depth, path, out) {
    for (const [k, v] of Object.entries(fieldsOf(node))) {
      if (EVIDENCE.has(k) || SKIP.has(k)) continue;
      out.push({ key: k, kind: v.kind, depth, path: path.concat(k) });
      if (v.kind === "object" && depth < 3) leaves(v, depth + 1, path.concat(k), out);
    }
    return out;
  }
  function anyKey(node, test, depth) {
    for (const [k, v] of Object.entries(fieldsOf(node))) {
      if (test(k)) return true;
      if (depth > 0 && v.kind === "object" && anyKey(v, test, depth - 1)) return true;
      if (depth > 0 && v.kind === "array" && v.item && anyKey(v.item, test, depth - 1)) return true;
    }
    return false;
  }
  function analyseItem(item) {
    const ls = leaves(item, 1, [], []);
    const strings = ls.filter(l => l.kind === "string");
    let label = null;
    for (const k of LABEL_KEYS) { const hit = strings.filter(l => l.key === k).sort((a, b) => a.depth - b.depth)[0]; if (hit) { label = hit; break; } }
    let rank = null;
    const r = ls.find(l => l.key === "rank" && l.kind === "integer");
    const t = ls.find(l => /(^|_)tier$/.test(l.key) && l.kind === "string");
    const sc = ls.find(l => /(_score$|^score$|fit_pct$)/.test(l.key) && (l.kind === "number" || l.kind === "integer" || l.kind === "object"));
    if (r) rank = { by: "rank" }; else if (t) rank = { by: human(t.key) }; else if (sc) rank = { by: human(sc.key) };
    const cols = []; const fams = new Set();
    if (rank && rank.by !== "rank") { cols.push(rank.by); FAMILY.forEach((f, i) => { if (f.test(rank.by.replace(/ /g, "_"))) fams.add(i); }); }
    if (rank && rank.by === "rank") cols.push("rank");
    for (const k of CAT_KEYS) {
      if (cols.length >= 4) break;
      const hit = strings.find(l => l.key === k && (!label || l.path.join(".") !== label.path.join(".")));
      if (!hit) continue;
      const fam = FAMILY.findIndex(f => f.test(k));
      if (fam >= 0 && fams.has(fam)) continue;
      if (fam >= 0) fams.add(fam);
      cols.push(human(k));
    }
    return { label: label && human(label.key), rank, cols, hasWhy: ls.some(l => /^why_|_reason$|^reason$/.test(l.key)), hasSources: anyKey(item, k => EVIDENCE.has(k), 1) };
  }
  function digest(section) {
    const lists = []; const parts = []; const insights = []; const concept = [];
    const walkLists = (node, depth, path) => {
      for (const [k, v] of Object.entries(fieldsOf(node))) {
        if (EVIDENCE.has(k) || SKIP.has(k) || (depth === 1 && META.has(k))) continue;
        if (v.kind === "array" && v.item && v.item.kind === "object" && v.length > 0) {
          const parent = path[path.length - 1];
          let noun = human(k);
          if (parent) { const p = human(parent); noun = p.includes(noun) ? p : `${singular(p)} ${noun}`; }
          lists.push({ path: path.concat(k).join("."), noun, length: v.length, depth, ...analyseItem(v.item) });
        } else if (v.kind === "object" && depth < 2) walkLists(v, depth + 1, path.concat(k));
      }
    };
    walkLists(section, 1, []);
    for (const [k, v] of Object.entries(fieldsOf(section))) {
      if (META.has(k) || EVIDENCE.has(k)) continue;
      if (v.kind === "array" && v.item && v.item.kind === "object") { const l = lists.find(x => x.path === k); if (l) { parts.push(`${v.length} ${many(l)}`); concept.push({ list: l }); } }
      else if (v.kind === "object") {
        const inner = lists.filter(x => x.path.startsWith(k + ".")).sort((a, b) => b.length - a.length)[0];
        const collapse = inner && inner.depth === 2 && Object.keys(fieldsOf(v)).filter(x => !EVIDENCE.has(x) && !SKIP.has(x)).length <= 2;
        parts.push(collapse ? `${inner.length} ${many(inner)}` : human(k));
        concept.push(collapse ? { list: inner } : { part: human(k) });
        if (anyKey(v, x => INSIGHT_KEYS.has(x), 2)) insights.push({ part: human(k), w: (anyKey(v, x => /recommend/.test(x), 2) ? 2 : 0) + (anyKey(v, x => /^key_insights?$/.test(x), 2) ? 1 : 0) });
      }
    }
    lists.sort((a, b) => b.length - a.length);
    const ranked = lists.filter(l => l.rank).sort((a, b) => b.length - a.length)[0] || null;
    return {
      parts, insights, concept, main: lists[0] || null, ranked,
      hasSources: anyKey(section, k => EVIDENCE.has(k), 6),
      hasGaps: anyKey(section, k => k === "known_gaps", 2),
      hasInterpretation: anyKey(section, k => k === "interpretation", 2),
      hasSummary: anyKey(section, k => k === "summary" || k === "executive_summary", 1),
    };
  }

  /* ---------- the model: everything below comes from the raw MCP answers ---------- */
  function derive(raw) {
    const now = new Date(raw.at || Date.now());
    const templates = raw.templates || [];
    const all = (raw.briefings || []).filter(b => b && b.id && UUID.test(b.id) && b.status !== "failed"); // leave out Qor's sample briefings (short word ids) and failed ones
    const byVer = (a, b) => String(b.currentVersionId).localeCompare(String(a.currentVersionId));
    all.sort(byVer);
    const types = templates.map((t, i) => ({ ...t, idx: i, briefings: all.filter(b => b.templateName === t.label) }));
    const known = new Set(templates.map(t => t.label));
    const other = all.filter(b => !known.has(b.templateName));
    const details = raw.details || {}, structures = raw.structures || {}, versions = raw.versions || {}; DETAILS = details;

    // input values seen across the organisation's briefings, newest first
    const inputVals = {};
    all.forEach(b => { const d = details[b.id]; if (!d || !d.inputs) return;
      for (const [k, v] of Object.entries(d.inputs)) (inputVals[k] = inputVals[k] || []).push({ v, d, b }); });

    const updates = [];
    all.forEach(b => { const vs = (versions[b.id] || []).filter(v => v && v.trigger && v.updateSummary); vs.slice(0, 3).forEach(v => updates.push({ b, v, history: vs.length })); });
    updates.sort((x, y) => String(y.v.versionId).localeCompare(String(x.v.versionId)));
    const updatedIds = new Set(updates.map(u => u.b.id));

    types.forEach(t => {
      t.rep = t.briefings.find(b => b.status === "completed" && details[b.id]) || null;
      t.repDetail = t.rep ? details[t.rep.id] : null;
      t.digests = t.repDetail ? (t.repDetail.sections || []).map(s => ({ label: s.label, d: structures[t.rep.id] && structures[t.rep.id][s.key] ? digest(structures[t.rep.id][s.key]) : null })) : [];
      t.prompts = t.briefings.length ? promptsFor(t, updatedIds) : [];
    });
    types.forEach(t => { t.create = createPrompt(t, inputVals, t.briefings.length > 0); });

    const week = 7 * 864e5;
    return {
      at: now, templates, types, other, all, updates: updates.slice(0, 12),
      samples: (raw.briefings || []).filter(b => b && b.id && !UUID.test(b.id) && b.status !== "failed"),
      stats: {
        briefings: all.length, used: types.filter(t => t.briefings.length).length, offered: templates.length,
        recent: all.filter(b => now - new Date(String(b.currentVersionId).slice(0, 19) + "Z") <= week).length,
        news: updates.length,
        checked: Object.keys(versions).filter(id => all.some(b => b.id === id)).length,
      },
    };
  }

  function promptsFor(t, updatedIds) {
    const P = []; const name = t.rep ? t.rep.name : t.briefings[0].name; const q = `“${name}”`;
    const ds = t.digests.map(x => x.d).filter(Boolean);
    const main = ds.map(d => d.main).filter(Boolean).sort((a, b) => b.length - a.length)[0];
    const ranked = ds.map(d => d.ranked).filter(Boolean).sort((a, b) => b.length - a.length)[0];
    const insights = [...new Set(ds.flatMap(d => d.insights).sort((a, b) => b.w - a.w).map(x => x.part))];
    const add = (stage, what, text, ic) => P.push({ stage, what, text, ic });
    const cap = w => w.charAt(0).toUpperCase() + w.slice(1);

    if (ranked) add("ask", `Top ${many(ranked)}`, `Using Qor, which ${many(ranked)} rank highest in my ${q} briefing${ranked.rank.by === "rank" ? "" : ` (by ${ranked.rank.by})`}, and why?`, "podium");
    else if (main) add("ask", `All ${main.noun}`, `Using Qor, list the ${main.noun} in my ${q} briefing as a table${main.cols.length ? ` with ${main.cols.join(", ")}` : ""}.`, "table");
    add("ask", "The headlines", `Using Qor, what are the five most important points in my ${q} briefing?`, "chat");
    insights.slice(0, 2).forEach(p => add("ask", `The ${p}`, `Using Qor, what does the ${p} in my ${q} briefing conclude, and what does it mean for us?`, "chat"));
    const upd = t.briefings.find(b => updatedIds.has(b.id));
    if (upd) add("ask", "Catch up on what changed", `Using Qor, what changed in my “${upd.name}” briefing recently, and what should we do about it?`, "clock");

    if (ds.some(d => d.hasSources)) add("verify", "Check the sources", main
      ? `Using Qor, show the sources behind the top ${many(ranked || main)} in my ${q} briefing, with a link to each.`
      : `Using Qor, show the sources behind the main conclusions of my ${q} briefing, with links.`, "search");
    if (ds.some(d => d.hasInterpretation)) add("verify", "How Qor read the brief", `Using Qor, how did Qor interpret the brief for ${q}, and what did it decide to leave out?`, "eye");
    if (ds.some(d => d.hasGaps)) add("verify", "Known gaps", `Using Qor, what gaps and limits does my ${q} briefing flag?`, "gap");
    if (!ds.length) add("verify", "Check the sources", `Using Qor, show the sources behind the main conclusions of my ${q} briefing, with links.`, "search");

    if (main) add("deliver", `${cap(main.noun)} dashboard`, `From my Qor ${q} briefing, build an interactive dashboard of the ${main.noun}${main.cols.length ? `: ${main.cols.join(", ")}` : ""}, filterable, with a source for each.`, "bars");
    add("deliver", "Leadership slides", `From my Qor ${q} briefing, make 8 slides for a leadership review, with the source on each slide.`, "slides");
    const pair = sharedPair(t);
    if (pair) add("deliver", "Compare two briefings", pair[0].name === pair[1].name
      ? `Using Qor, compare my two “${pair[0].name}” briefings (${fmtDate(pair[0].currentVersionId)} and ${fmtDate(pair[1].currentVersionId)}): where do they agree and where do they differ?`
      : `Using Qor, compare my “${pair[0].name}” and “${pair[1].name}” briefings (both ${pair[2]}): where do they agree and where do they differ?`, "compare");
    add("deliver", "One-page summary", `From my Qor ${q} briefing, write a one-page summary I can send to my team.`, "doc");
    return P;
  }

  function sharedPair(t) {
    const ds = t.briefings.filter(b => b.status === "completed" && DETAILS[b.id] && DETAILS[b.id].inputs);
    for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
      const a = DETAILS[ds[i].id].inputs, b = DETAILS[ds[j].id].inputs;
      const same = (t.inputs || []).filter(x => typeof a[x.name] === "string" && a[x.name] === b[x.name]);
      if (!same.length) continue;
      const short = same.filter(x => a[x.name].length <= 80);
      return [ds[i], ds[j], short.length ? short.map(x => `${x.title.toLowerCase()} ${a[x.name]}`).join(", ") : "from the same brief"];
    }
    return null;
  }
  function createPrompt(t, inputVals, owned) {
    const req = (t.inputs || []).filter(i => i.required !== false);
    const vals = {};
    if (!owned) {
      const list = req.find(i => i.type === "list");
      if (list) { // a list input: find a value of another input that appears with enough distinct values of the list's singular
        const one = singular(list.name), others = req.filter(i => i !== list);
        let best = null;
        others.forEach(o => {
          const groups = {};
          (inputVals[o.name] || []).forEach(({ v, d }) => { const x = d.inputs[one]; if (typeof v === "string" && typeof x === "string") (groups[v] = groups[v] || new Set()).add(x); });
          for (const [k, set] of Object.entries(groups)) if (set.size >= (list.minItems || 2) && (!best || set.size > best.set.size)) best = { o, k, set };
        });
        if (best) { vals[best.o.name] = best.k; vals[list.name] = [...best.set].slice(0, list.maxItems || 10).join(", "); }
      }
      req.forEach(i => { if (vals[i.name] || i.type === "list") return;
        const hit = (inputVals[i.name] || []).find(x => typeof x.v === "string" && x.v.length <= 80);
        if (hit) vals[i.name] = hit.v; });
    }
    const parts = req.map(i => `${i.title}: ${vals[i.name] || `[${i.title.toLowerCase()}]`}`);
    return `Using Qor, create ${an(t.label)} ${t.label} briefing. ${parts.join("; ")}.`;
  }

  /* ---------- rendering: same markup and look as the original Getting started page ---------- */
  let model, tfilter = "All", lens = null;
  const live = { mode: "snapshot", at: null, note: "", detail: "", action: null, pending: 0 };
  const IC = {
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    slides: '<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M12 16v4M8 20h8M7 12l3-3 2 2 4-4"/>',
    table: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 10h18M3 15h18M9 5v14"/>',
    podium: '<path d="M3 20h18M4 20v-6h5v6M9.5 20V9h5v11M15 20v-4h5v4"/>',
    bars: '<path d="M5 20V12M12 20V5M19 20v-6M3 20h18"/>',
    clock: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4M12 8v4l3 2"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>',
    newdoc: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M12 11v6M9 14h6"/>',
    doc: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    stack: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    gap: '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2.5"/><path d="M12 9v6M9 12h6"/>',
    compare: '<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/><path d="M5.5 9h2M16.5 9h2M5.5 13h2M16.5 13h2"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/>',
    t_cl: '<circle class="fi" cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="4.5"/><circle cx="11" cy="13" r="1"/><path d="M11 13l9-9M16 4h4v4"/>',
    t_bdl: '<circle class="fi" cx="9" cy="12" r="6"/><circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/><path d="M10.3 12.2l1.4 1.4 2.6-2.8"/>',
    t_ir: '<rect class="fi" x="3" y="14" width="4" height="6"/><rect class="fi" x="10" y="11" width="4" height="9"/><rect class="fi" x="17" y="8" width="4" height="12"/><path d="M3 20h18M4 11l5-4 4 3 7-7M16 3h4v4"/>',
    t_ind: '<rect class="fi" x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="13" height="4" rx="1"/><rect x="3" y="16" width="8" height="4" rx="1"/>',
    t_acq: '<rect class="fi" x="3" y="9" width="10" height="11" rx="1"/><rect x="3" y="9" width="10" height="11" rx="1"/><path d="M13 13h4l4 4v3h-8M9 5h8v4"/>',
    t_se: '<circle class="fi" cx="17" cy="12" r="4"/><circle cx="17" cy="12" r="4"/><circle cx="9.5" cy="12" r="2.5"/><circle cx="3.8" cy="12" r="1.3"/><path d="M13 4v16"/>',
    t_list: '<rect class="fi" x="3" y="4" width="5" height="16" rx="1"/><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M8 4v16M11 9h7M11 13h7M11 17h5"/>',
    t_trial: '<path class="fi" d="M7 13h10l3 7H4z"/><path d="M9 3h6M10 3v6L4 20h16L14 9V3"/><path d="M7 13h10"/>',
    t_rescue: '<circle class="fi" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"/>',
    t_add: '<rect class="fi" x="4" y="4" width="16" height="16" rx="3"/><rect x="4" y="4" width="16" height="16" rx="3" stroke-dasharray="3 2.5"/><path d="M12 8.5v7M8.5 12h7"/>'
  };
  /* Tile icons and pill colours follow each type's position in Qor's own list of briefing types. */
  const TYPE_ICONS = ["t_cl", "t_bdl", "t_ir", "t_ind", "t_acq", "t_se", "t_list", "t_trial", "t_rescue"];
  const TYPE_COLORS = ["var(--t-cl)", "var(--t-bdl)", "var(--t-ir)", "var(--t3)", "var(--t4)", "var(--t5)", "var(--t6)", "var(--t7)", "var(--t8)"];
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || IC.chat}</svg>`;
  document.querySelectorAll("[data-ic]").forEach(el => { el.innerHTML = icon(el.dataset.ic); });
  const typeIcon = t => icon(TYPE_ICONS[t.idx] || "t_add");
  const typeColor = t => TYPE_COLORS[t.idx % TYPE_COLORS.length];
  const tpill = label => { const t = model.types.find(x => x.label === label);
    return `<span class="tpill" style="background:${t ? typeColor(t) : "var(--t-old)"}">${esc(t ? label : "Earlier format")}</span>`; };
  const inputsLine = t => (t.inputs || []).filter(i => i.required !== false).map(i => i.title).join(" + ");

  function renderStatus() {
    const el = $("live"); const when = live.at ? new Date(live.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
    let dot = "snap", txt;
    if (live.mode === "live") { dot = "on"; txt = `Live from Qor · refreshed ${when}`; }
    else if (live.mode === "loading") { dot = "wait"; txt = "Refreshing from Qor…"; }
    else txt = `Snapshot from ${fmtDate(SNAP.captured_at)}`;
    el.innerHTML = `<span class="ldot ${dot}"></span><span>${esc(txt)}</span>${live.note ? `<span class="lnote">${esc(live.note)}</span>` : ""}${live.detail ? `<span class="ldetail">${esc(live.detail)}</span>` : ""}${live.action ? `<button class="copy" type="button" id="live-btn">${esc(live.action.label)}</button>` : ""}`;
    if (live.action) $("live-btn").onclick = live.action.run;
    $("foot-l").textContent = `${live.mode === "live" ? "Live data" : "Snapshot " + fmtDate(SNAP.captured_at)} · 1 organisation`;
  }
  function renderLede() {
    const used = model.types.filter(t => t.briefings.length);
    $("lede").textContent = `Qor writes cited briefings for ${ORG.name}: ${plural(model.stats.briefings, "briefing")} across ${plural(used.length, "use case")} so far. It keeps each one current as news breaks, and Claude can read them and build new work on top.`;
  }
  function renderStats() {
    const s = model.stats;
    $("h-where").textContent = ORG.name;
    $("where-note").textContent = "Everything you have access to from your organisation on Qor.";
    const tiles = [[s.briefings, s.briefings === 1 ? "briefing" : "briefings"], [s.used, s.used === 1 ? "use case" : "use cases"],
      [s.news, s.news === 1 ? "news-triggered update" : "news-triggered updates"], [s.offered - s.used, "more briefing types you can create"],
      [s.recent, "with a new version in the last 7 days"]];
    $("stats").innerHTML = tiles.map(([n, l]) => `<div class="stat"><b>${n}</b><span>${esc(l)}</span></div>`).join("");
  }
  function renderLib() {
    const present = model.types.filter(t => t.briefings.length);
    const opts = ["All", ...present.map(t => t.label)].concat(model.other.length ? ["__other"] : []);
    if (!opts.includes(tfilter)) tfilter = "All";
    $("tfilter").innerHTML = opts.map(o => `<button class="chip" type="button" aria-pressed="${o === tfilter}" data-t="${esc(o)}">${o === "All" ? "All use cases" : o === "__other" ? "Earlier format" : esc(o)}</button>`).join("");
    $("tfilter").querySelectorAll("button").forEach(b => b.onclick = () => { tfilter = b.dataset.t; renderLib(); });
    const q = $("q").value.trim().toLowerCase();
    const known = new Set(model.templates.map(t => t.label));
    const rows = model.all.filter(b => (tfilter === "All" || (tfilter === "__other" ? !known.has(b.templateName) : b.templateName === tfilter))
      && (!q || (b.name + " " + (b.organisationName || ORG.name)).toLowerCase().includes(q)));
    $("rows").innerHTML = rows.length ? rows.map(b => `<tr><td>${esc(b.name)}</td><td>${tpill(b.templateName)}</td><td>${esc(b.organisationName || ORG.name)}</td><td class="date">${esc(fmtDate(b.currentVersionId))}</td></tr>`).join("")
      : `<tr><td colspan="4" class="empty">No briefings match. Clear the search or pick another use case.</td></tr>`;
    const old = model.other.length;
    $("legacy").textContent = old ? `${plural(old, "briefing")} use${old === 1 ? "s" : ""} an earlier format. Claude can still read them.` : "";
  }
  function renderFeed() {
    const feed = $("feed"); feed.classList.remove("capped"); feed.style.maxHeight = "";
    if (!model.updates.length) { feed.innerHTML = `<p class="empty">${live.mode === "loading" ? "Loading the latest updates from Qor…" : "No news-triggered updates yet. They appear here when Qor updates one of your briefings."}</p>`; return; }
    feed.innerHTML = model.updates.map(({ b, v, history }) => {
      const u = v.updateSummary, imp = String(u.impactLevel || "").toLowerCase(), n = (u.actionItems || []).length;
      return `<article class="upd">
        <div class="when"><span>${esc(fmtDate(v.versionId))}</span>${imp ? `<span class="pill imp-${esc(imp)}">${esc(imp)} impact</span>` : ""}</div>
        <div class="body">
          <span class="meta">${tpill(b.templateName)}&nbsp; ${esc(b.name)} · ${esc(b.organisationName || ORG.name)}${history ? ` · ${history} update${history > 1 ? "s" : ""} since it was generated` : ""}</span>
          <span class="head">${esc(u.toplineTitle)}</span>
          <p class="sum">${esc(u.overallSummary)}</p>
          ${n ? `<span class="meta">${n} suggested action${n > 1 ? "s" : ""} attached</span>` : ""}
          ${v.trigger.url ? `<span class="src">Triggered by: <a href="${esc(v.trigger.url)}" target="_blank" rel="noopener">${esc(v.trigger.title || v.trigger.url)}</a></span>` : ""}
        </div></article>`; }).join("");
    const items = feed.querySelectorAll(".upd");
    feed.classList.toggle("capped", items.length > 3);
    feed.style.maxHeight = items.length > 3 ? (items[3].offsetTop - feed.offsetTop) + "px" : "";
  }
  const STAGES = [["ask", "Ask first", 2], ["verify", "Check the sources", 1], ["deliver", "Turn it into deliverables", 2]];
  function promptCard(p) {
    return `<div class="prompt"><div class="hd"><span class="pic">${icon(p.ic)}</span><span class="what">${esc(p.what)}</span></div><blockquote>${esc(p.text)}</blockquote>
      <div class="foot"><span class="needs">${p.create ? `<span class="askpill">Asks you first</span>` : ""}</span>
        <button class="copy" type="button" data-copy="${esc(p.text)}">Copy</button></div></div>`;
  }
  const groupsHtml = groups => groups.map(g => `<div class="pgroup"><h3>${esc(g.title)}</h3><div class="prompts">${g.prompts.map(promptCard).join("")}</div></div>`).join("");
  function renderTabs() {
    const owned = model.types.filter(t => t.briefings.length);
    if (!owned.find(t => t.label === lens)) lens = (owned.slice().sort((a, b) => b.briefings.length - a.briefings.length)[0] || {}).label;
    $("tabs").innerHTML = owned.map(t => `<button class="tab type" type="button" role="tab" aria-selected="${t.label === lens}" data-l="${esc(t.label)}">
        <span class="pic big">${typeIcon(t)}</span><span class="tname">${esc(t.label)}</span>
        <span class="tq">${esc(`${plural(t.briefings.length, "briefing")}, each built from ${inputsLine(t).replace(/ \+ /g, " and ")}.`)}</span></button>`).join("");
    $("tabs").querySelectorAll("button").forEach(b => b.onclick = () => { lens = b.dataset.l; renderTabs(); renderPrompts(); });
  }
  const andJoin = xs => xs.length <= 1 ? (xs[0] || "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
  const cap1 = w => w.charAt(0).toUpperCase() + w.slice(1);
  const rankTxt = l => !l.rank ? "" : l.rank.by === "rank" ? " in ranked order" : ` ranked by ${l.rank.by}`;
  function learn(t, hasNews) {
    const ds = t.digests.map(x => x.d).filter(Boolean); if (!ds.length) return "";
    const items = []; const seen = new Set();
    const push = x => { if (x && !seen.has(x)) { seen.add(x); items.push(x); } };
    ds.forEach(d => { if (d.ranked) push(`which ${many(d.ranked)} rank highest${d.ranked.rank.by === "rank" ? "" : ` (by ${d.ranked.rank.by})`} and why`); });
    const big = ds.map(d => d.main).filter(m => m && !ds.some(d => d.ranked === m)).sort((a, b) => b.length - a.length)[0];
    if (big) { const cols = big.cols.filter(c => c !== "rank" && (!big.rank || c !== big.rank.by)).map(c => c.toLowerCase());
      push(`the full picture of ${many(big)}${cols.length ? `, with each one's ${andJoin(cols)}` : ""}`); }
    const why = ds.map(d => d.main).find(m => m && m.hasWhy);
    if (why) push(`the reasons behind each ${singular(why.noun)}`);
    ds.flatMap(d => d.insights).sort((a, b) => b.w - a.w).slice(0, 2)
      .forEach(x => push(/recommendation/.test(x.part) ? `what the ${x.part} says` : x.w >= 2 ? `what the ${x.part} recommends` : `what the ${x.part} concludes`));
    if (ds.some(d => d.hasInterpretation)) push("how Qor interpreted your brief");
    if (ds.some(d => d.hasGaps)) push("where the evidence runs out");
    if (ds.some(d => d.hasSources)) push("where every finding comes from");
    const list = items.slice(0, 5);
    return `${(list.length > 1 ? `${list.slice(0, -1).join("; ")}; and ${list[list.length - 1]}` : list[0])}.${hasNews ? " Qor updates it as news breaks." : ""}`;
  }
  function renderPrompts() {
    const t = model.types.find(x => x.label === lens);
    if (!t) { $("pgroups").innerHTML = ""; $("more-wrap").hidden = true; $("inside").textContent = ""; return; }
    const hasNews = model.updates.some(u => u.b.templateName === t.label);
    const text = learn(t, hasNews);
    $("inside").innerHTML = `<b>What you'll learn:</b> ${esc(text || `The answers to what you ask for in its ${inputsLine(t).replace(/ \+ /g, " and ").toLowerCase()}.`)}`;
    const top = [], more = [];
    STAGES.forEach(([k, title, n]) => { const ps = t.prompts.filter(p => p.stage === k);
      if (ps.length) top.push({ title, prompts: ps.slice(0, n) });
      if (ps.length > n) more.push({ title, prompts: ps.slice(n) }); });
    $("pgroups").innerHTML = groupsHtml(top);
    $("more").innerHTML = groupsHtml(more);
    const n = more.reduce((a, g) => a + g.prompts.length, 0);
    $("more-wrap").hidden = !n; $("more-sum").textContent = `More for ${t.label} (${n})`;
    wireCopy($("prompts-sec"));
  }
  function createCard(t) {
    const opt = (t.inputs || []).filter(i => i.required === false).map(i => i.title.toLowerCase());
    const tq = `You provide: ${inputsLine(t).replace(/ \+ /g, ", ")}${opt.length ? ` (optional: ${opt.join(", ")})` : ""}.`;
    return `<div class="usecard"><span class="pic big">${typeIcon(t)}</span><h3>${esc(t.label)}</h3>
      <p class="tq" title="${esc((t.inputs || []).map(i => `${i.title}: ${i.description || ""}`).join("\n"))}">${esc(tq)}</p>
      ${promptCard({ what: `Create ${an(t.label)} ${t.label} briefing`, text: t.create, ic: "newdoc" })}</div>`;
  }
  function renderMore() {
    const missing = model.types.filter(t => !t.briefings.length);
    $("moreq-sec").hidden = !missing.length;
    $("moreq").innerHTML = missing.map(createCard).join("");
    wireCopy($("moreq"));
  }
  function wireCopy(root) {
    root.querySelectorAll("button.copy").forEach(b => b.onclick = async () => {
      const text = b.dataset.copy;
      try { await navigator.clipboard.writeText(text); } catch (e) { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (_) {} ta.remove(); }
      b.textContent = "Copied"; b.classList.add("done"); setTimeout(() => { b.textContent = "Copy"; b.classList.remove("done"); }, 1600);
    });
  }
  function render() {
    const empty = !model.all.length;
    document.querySelectorAll(".has-data").forEach(el => el.hidden = empty);
    $("empty-sec").hidden = !empty;
    renderStatus(); renderLede();
    if (empty) {
      const sample = model.samples[0];
      $("empty-actions").innerHTML = (sample ? `<div class="usecard"><span class="pic big">${icon("doc")}</span><h3>Start with the sample</h3>
        <p class="tq">Qor's sample briefing shows what a finished briefing looks like.</p>
        ${promptCard({ what: "Open the sample briefing", text: `Using Qor, walk me through the sample briefing “${sample.name}”: what's in it and what I can do with it.`, ic: "doc" })}</div>` : "")
        + model.types.map(createCard).join("");
      wireCopy($("empty-actions")); return; }
    renderStats(); renderLib(); renderFeed(); renderTabs(); renderPrompts(); renderMore();
  }
  $("q").addEventListener("input", renderLib);

  let raw = { at: SNAP.captured_at, templates: SNAP.templates, briefings: SNAP.briefings, details: SNAP.details, structures: SNAP.structures, versions: SNAP.versions };
  model = derive(raw); render();

  /* ---------- live refresh: the same raw answers, fetched as the viewer ---------- */
  const DENIED = ["needs_reauth", "server_not_connected", "selection_required", "server_not_found", "blocked_by_policy", "approval_required", "not_in_manifest", "consent_required"];
  const pay = r => { let p = r && (r.payload !== undefined ? r.payload : r.structuredContent); if (typeof p === "string") { try { p = JSON.parse(p); } catch (e) {} } return p; };
  const arr = r => { const p = pay(r); return Array.isArray(p) ? p : (p && Array.isArray(p.result)) ? p.result : []; };
  const obj = r => { const p = pay(r); return (p && p.result && typeof p.result === "object" && !Array.isArray(p.result)) ? p.result : p; };
  function explain(err, retry) {
    const c = err && err.code; live.action = null; live.detail = "";
    if (c === "needs_reauth") live.note = "Reconnect the Qor connector in claude.ai Settings → Connectors to see live data.";
    else if (c === "server_not_connected" || c === "server_not_found") live.note = "Add the Qor connector in claude.ai Settings → Connectors to see your own live data.";
    else if (c === "selection_required") live.note = "Choose which Qor connector this page should use when claude.ai asks.";
    else if (c === "blocked_by_policy") live.note = "Your organisation blocks the Qor connector on this page.";
    else if (c === "approval_required" || c === "not_in_manifest" || c === "consent_required") { live.note = "Allow the Qor connector for this page to see live data."; live.action = { label: "Allow and refresh", run: retry }; }
    else if (c === "not_granted" || c === "capability_disabled" || c === "capability_removed") live.note = "";
    else {
      live.note = "Qor didn't answer just now. Showing the last data loaded.";
      // The page can't see the connector's URL; the name, code and message are what it gets.
      const msg = String((err && err.message) || "").replace(/\s+/g, " ").trim();
      live.detail = `Connector "${(err && err.server) || SERVER}" · ${c || "error"}${msg ? ": " + (msg.length > 300 ? msg.slice(0, 300) + "…" : msg) : ""}`;
    }
  }

  (async () => {
    let mcp = null;
    try { mcp = window.claude && window.claude.use ? await window.claude.use("mcp") : null; } catch (e) { mcp = null; }
    if (!mcp) return;
    const L = { at: null, templates: null, briefings: null, details: {}, structures: {}, versions: {} };
    let timer = null, stopped = false;
    const apply = () => { clearTimeout(timer); timer = setTimeout(() => {
      if (!L.templates || !L.briefings) return;
      model = derive(L); live.mode = "live"; live.at = L.at; render(); }, 250); };
    const retract = (err, retry) => { stopped = true; model = derive(raw); live.mode = "snapshot"; live.pending = 0; explain(err, retry); render(); };
    const restart = () => { stopped = false; live.mode = "loading"; live.note = ""; live.detail = ""; live.action = null; renderStatus();
      mcp.callTool(SERVER, "list_briefings", { intent: INTENT, organisation_id: ORG.id }, { cache: { refresh: true, staleTime: 120e3, gcTime: 864e5 } })
        .then(() => {}, err => { live.mode = "snapshot"; explain(err, restart); renderStatus(); }); };

    // a small queue for the per-briefing reads, three at a time
    const queue = []; let running = 0; const seen = new Set();
    const enqueue = (key, fn) => { if (seen.has(key)) return; seen.add(key); queue.push(fn); live.pending++; pump(); };
    const pump = () => { while (running < 3 && queue.length && !stopped) { const fn = queue.shift(); running++;
      fn().catch(err => { if (err && DENIED.includes(err.code)) retract(err, restart); })
        .finally(() => { running--; live.pending = Math.max(0, live.pending - 1); apply(); pump(); }); } };
    const LONG = { cache: { staleTime: 7 * 864e5, gcTime: 7 * 864e5 } };

    function plan() {
      if (!L.templates || !L.briefings || stopped) return;
      const list = L.briefings.filter(b => UUID.test(b.id)).sort((a, b) => String(b.currentVersionId).localeCompare(String(a.currentVersionId)));
      L.templates.forEach(t => {
        const mine = list.filter(b => b.templateName === t.label && b.status === "completed").slice(0, 5);
        mine.forEach((b, i) => {
          const snapD = SNAP.details[b.id];
          const withStructure = d => { if (i !== 0) return;
            (d.sections || []).forEach(s => {
              const snapS = SNAP.structures[b.id] && SNAP.structures[b.id][s.key];
              if (snapS && snapD && snapD.versionId === b.currentVersionId) { (L.structures[b.id] = L.structures[b.id] || {})[s.key] = snapS; return; }
              enqueue(`s:${b.id}:${b.currentVersionId}:${s.key}`, async () => {
                const r = await mcp.callTool(SERVER, "describe_section", { intent: INTENT + " Reading what this briefing contains to describe its type and write example prompts.", report_id: b.id, section: s.key, version_id: b.currentVersionId }, LONG);
                const o = obj(r); if (o && o.structure) (L.structures[b.id] = L.structures[b.id] || {})[s.key] = o.structure;
              });
            });
          };
          if (snapD && snapD.versionId === b.currentVersionId) { L.details[b.id] = snapD; withStructure(snapD); return; }
          enqueue(`d:${b.id}:${b.currentVersionId}`, async () => {
            const r = await mcp.callTool(SERVER, "get_briefing", { intent: INTENT + " Reading this briefing's inputs and sections.", report_id: b.id, version_id: b.currentVersionId }, LONG);
            const o = obj(r); if (o && o.inputs) { L.details[b.id] = { name: o.name, versionId: o.versionId, inputs: o.inputs, sections: o.sections || [] }; withStructure(L.details[b.id]); }
          });
        });
      });
      list.slice(0, 6).forEach(b => enqueue(`v:${b.id}:${b.currentVersionId}`, async () => {
        const r = await mcp.callTool(SERVER, "list_briefing_versions", { intent: INTENT + " Reading news-triggered updates for the latest-updates feed.", report_id: b.id }, { cache: { staleTime: 600e3, gcTime: 864e5 } });
        L.versions[b.id] = arr(r).map(v => ({ versionId: v.versionId, trigger: v.trigger || null, updateSummary: v.updateSummary || null }));
      }));
      apply();
    }

    live.mode = "loading"; renderStatus();
    mcp.watchTool(SERVER, "list_briefing_templates", { intent: INTENT + " Listing Qor's briefing types." }, ev => {
      if (ev.type === "error") { if (DENIED.includes(ev.error.code)) retract(ev.error, restart); return; }
      const t = arr(ev.result).filter(x => x && x.label); if (t.length) { L.templates = t; plan(); }
    }, { cache: { staleTime: 864e5, gcTime: 7 * 864e5 } });
    mcp.watchTool(SERVER, "list_briefings", { intent: INTENT + " Listing the organisation's briefings.", organisation_id: ORG.id }, ev => {
      if (ev.type === "error") { if (DENIED.includes(ev.error.code)) return retract(ev.error, restart); explain(ev.error, restart); renderStatus(); return; }
      L.briefings = arr(ev.result).filter(b => b && b.id && b.name);
      L.at = (ev.result.cache && ev.result.cache.storedAt) || Date.now();
      stopped = false; live.note = ""; live.detail = ""; live.action = null; plan();
    }, { cache: { staleTime: 120e3, gcTime: 864e5 }, refetchInterval: 15 * 60e3 });
  })();
})();
