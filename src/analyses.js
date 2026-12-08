// ===== Analyses : graphiques, simulateurs, santé client, carte de l'Alsace =====
const AN_TABS = [["essentiel", "L'essentiel"], ["progression", "Progression"], ["ventes", "Ventes"], ["simul", "Simulateurs"], ["clients", "Santé clients"], ["carte", "Carte"]];
const AN_COL = ["var(--gold)", "#B08C64", "#2D7A4E", "#A8701A", "#4F6D8F", "#8A5A9E", "#9A8F91", "#C46A5A"];
const anY = () => (state.year && state.year !== "tout" ? state.year : String(new Date().getFullYear()));
const anNorm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^(mairie de |ville de )/, "").replace(/[^a-z0-9]/g, "");
const anPaid = () => state.prestas.filter((p) => p.statut === "Payée");
const anNum = (n) => Math.round(n).toLocaleString("fr-FR");
const anHead = (title, sub, year) => '<div class="head"><div><h1>' + title + '</h1><p class="sub">' + sub + "</p></div>" + (year ? yearSelect("year") : "") + "</div>";
const anKpi = (l, val, s, cls) => '<div class="kpi ' + (cls || "") + '"><div class="l">' + l + '</div><div class="v">' + val + "</div>" + (s ? '<div class="s">' + s + "</div>" : "") + "</div>";
const anTip = (lines) => (lines.length ? '<div class="hook"><b>Ce que je ferais</b>' + lines.map(esc).join("<br>") + "</div>" : "");
function anClientPrestas(c) {
  const n = anNorm(c.nom);
  return state.prestas.filter((p) => p.clientId === c.id || (!p.clientId && anNorm(p.clientNom) === n));
}

function renderChiffres(v) {
  const tab = AN_TABS.some((t) => t[0] === state.anTab) ? state.anTab : "essentiel";
  v.innerHTML = '<div class="tools an-tabs">' + AN_TABS.map((t) => '<button type="button" class="chip" aria-pressed="' + (t[0] === tab) + '" data-ant="' + t[0] + '">' + t[1] + "</button>").join("") + '</div><div id="an-body"></div>';
  v.querySelectorAll("[data-ant]").forEach((b) => b.addEventListener("click", () => { state.anTab = b.dataset.ant; render(); }));
  const sel = v.querySelector('[aria-pressed="true"]');
  if (sel && sel.scrollIntoView) try { sel.scrollIntoView({ block: "nearest", inline: "center" }); } catch (e) {}
  const body = v.querySelector("#an-body");
  ({ essentiel: renderChiffresBase, progression: anProgression, ventes: anVentes, simul: anSimul, clients: anSante, carte: anCarte })[tab](body);
}

// ---------- Progression : course à l'objectif + calendrier d'activité ----------
function anProgression(v) {
  const Y = anY(), r = R(), obj = N(r.objectifAnnuel), t = iso();
  const y0 = new Date(Y + "-01-01T12:00:00"), nDays = (new Date(+Y + 1, 0, 1) - new Date(+Y, 0, 1)) / 864e5;
  const doy = (d) => Math.floor((new Date(d + "T12:00:00") - y0) / 864e5);
  const cur = Y === t.slice(0, 4), today = cur ? doy(t) : Y < t.slice(0, 4) ? nDays - 1 : -1;
  const pays = anPaid().filter((p) => (paidDate(p) || "").startsWith(Y)).sort((a, b) => paidDate(a).localeCompare(paidDate(b)));
  const W = 640, H = 240, L = 48, Rr = 14, T = 14, B = 28;
  const tot = pays.reduce((s, p) => s + N(p.montant), 0);
  const pace = today > 0 ? tot / (today + 1) * nDays : tot;
  const top = Math.max(obj, tot, cur ? pace : 0, 100) * 1.08;
  const X = (d) => L + (W - L - Rr) * d / (nDays - 1), Yp = (val) => T + (H - T - B) * (1 - val / top);
  let cum = 0, pts = [[X(0), Yp(0)]];
  pays.forEach((p) => { const d = doy(paidDate(p)); pts.push([X(d), Yp(cum)]); cum += N(p.montant); pts.push([X(d), Yp(cum)]); });
  if (today >= 0) pts.push([X(today), Yp(cum)]);
  const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
  const area = line + "L" + pts[pts.length - 1][0].toFixed(1) + " " + Yp(0) + "L" + X(0) + " " + Yp(0) + "Z";
  const stp = ((m) => [1, 2, 2.5, 5, 10].map((x) => x * m).find((x) => top / x <= 5))(Math.pow(10, Math.floor(Math.log10(top / 5)))), ticks = [];
  for (let x = 0; x <= top; x += stp) ticks.push(x);
  const months = Array.from({ length: 12 }, (_, i) => [doy(Y + "-" + String(i + 1).padStart(2, "0") + "-01"), new Date(+Y, i, 1).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")]);
  const ideal = obj ? obj * (today + 1) / nDays : 0, gap = tot - ideal;
  let svg = '<svg class="an-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Encaissé cumulé et objectif">';
  ticks.forEach((v2) => { svg += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Yp(v2) + '" y2="' + Yp(v2) + '" class="g"/><text x="' + (L - 6) + '" y="' + (Yp(v2) + 4) + '" class="ax" text-anchor="end">' + (v2 >= 1000 ? anNum(v2 / 1000) + " k" : anNum(v2)) + "</text>"; });
  months.forEach((m) => { svg += '<text x="' + X(m[0]) + '" y="' + (H - 8) + '" class="ax">' + m[1] + "</text>"; });
  if (obj) svg += '<line x1="' + X(0) + '" y1="' + Yp(0) + '" x2="' + X(nDays - 1) + '" y2="' + Yp(obj) + '" class="ideal"/><text x="' + (X(nDays - 1) - 4) + '" y="' + (Yp(obj) - 7) + '" class="lb" text-anchor="end">Objectif ' + eur(obj) + "</text>";
  if (cur && today > 20) svg += '<line x1="' + X(today) + '" y1="' + Yp(tot) + '" x2="' + X(nDays - 1) + '" y2="' + Yp(pace) + '" class="proj"/><text x="' + (X(nDays - 1) - 4) + '" y="' + (Yp(pace) + (Yp(pace) < Yp(tot) - 18? -8 : 28)) + '" class="lb mu" text-anchor="end">À ce rythme ' + eur(pace) + "</text>";
  svg += '<path d="' + area + '" class="ar"/><path d="' + line + '" class="ln"/>';
  if (today >= 0) svg += '<circle cx="' + X(today) + '" cy="' + Yp(tot) + '" r="5" class="dot"/>';
  svg += "</svg>";
  const left = Math.max(0, obj - tot), mLeft = cur ? Math.max(1, 12 - new Date().getMonth()) : 0;
  const kp = '<div class="kpis an-kpis">' + anKpi("Encaissé " + Y, eur(tot), obj ? pct(tot / obj) + " de l'objectif" : "") +
    (obj && today >= 0 ? anKpi(gap >= 0 ? "En avance" : "En retard", eur(Math.abs(gap)), "par rapport au rythme idéal", gap >= 0 ? "good" : "bad") : "") +
    (cur ? anKpi("Projection fin " + Y, eur(pace), "au rythme actuel") : "") +
    (obj && cur && left ? anKpi("Il te faut", eur(left / mLeft), "par mois jusqu'en décembre") : "") + "</div>";
  const tips = [];
  if (!obj) tips.push("Fixe ton objectif annuel dans Compta, réglages : la courbe idéale apparaîtra ici.");
  else if (cur && gap < 0) tips.push("Tu es " + eur(-gap) + " derrière le rythme idéal. Une presta au panier moyen ou un abonnement de plus ce mois ci rattrape une bonne partie.");
  else if (cur && gap >= 0) tips.push("Tu es en avance de " + eur(gap) + ". C'est le bon moment pour relever ton objectif dans Compta.");
  v.innerHTML = anHead("Progression", "Où tu en es par rapport à ton objectif, et ton rythme de travail", true) + kp + anTip(tips) +
    '<section class="panel"><h2>Course à l\'objectif ' + Y + '</h2><div class="an-leg"><span><i class="sw ln"></i>Encaissé cumulé</span>' + (obj ? '<span><i class="sw ideal"></i>Rythme idéal</span>' : "") + (cur && today > 20 ? '<span><i class="sw proj"></i>Projection</span>' : "") + "</div>" + svg + "</section>" + anHeat(Y);
  bindYears(v);
  const hw = v.querySelector(".an-heat-wrap");
  if (hw) hw.scrollLeft = Y === iso().slice(0, 4) ? hw.scrollWidth * (new Date().getMonth() + 1) / 12 - hw.clientWidth : 0;
}
function anHeat(Y) {
  const act = {}, add = (d, n, what) => { if (!d || !d.startsWith(Y)) return; const k = d.slice(0, 10); act[k] = act[k] || { n: 0, w: [] }; act[k].n += n; act[k].w.push(what); };
  state.prestas.forEach((p) => { add(p.date, 3, "Presta " + (clientName(p) || "")); if (p.statut === "Payée") add(paidDate(p), 1, "Encaissement"); });
  state.rdv.forEach((r) => add(r.date, 2, "RDV " + (r.nom || "")));
  state.devis.forEach((d) => d.statut !== "Brouillon" && add(d.dateDevis, 2, "Devis " + (d.clientNom || "")));
  (nt.status === "ok" ? ntAll() : []).forEach((r) => add(r.premier, 1, "Mail " + (r.structure || r.nom)));
  (state.taches || []).forEach((x) => x.fait && add(x.faitLe, 1, "Tâche"));
  const jan1 = new Date(+Y, 0, 1, 12), off = (jan1.getDay() + 6) % 7, days = (new Date(+Y + 1, 0, 1) - new Date(+Y, 0, 1)) / 864e5;
  const mx = Math.max(1, ...Object.values(act).map((a) => a.n));
  const c = 11, gp = 2, weeks = Math.ceil((days + off) / 7), W = 30 + weeks * (c + gp), H = 18 + 7 * (c + gp);
  let s = '<svg class="an-heat" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Calendrier d\'activité">';
  ["L", "", "M", "", "V", "", "D"].forEach((l, i) => l && (s += '<text x="0" y="' + (18 + i * (c + gp) + 9) + '" class="ax">' + l + "</text>"));
  let lastM = -1, active = 0, streak = 0, best = 0, wd = [0, 0, 0, 0, 0, 0, 0];
  const t = iso();
  for (let i = 0; i < days; i++) {
    const d = new Date(+Y, 0, 1 + i, 12), k = isoOf(d), col = Math.floor((i + off) / 7), row = (i + off) % 7, a = act[k];
    if (d.getMonth() !== lastM) { lastM = d.getMonth(); s += '<text x="' + (30 + col * (c + gp)) + '" y="10" class="ax">' + d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "") + "</text>"; }
    const lv = a ? Math.min(4, 1 + Math.floor(a.n / mx * 3.999)) : 0;
    if (a) { active++; streak++; best = Math.max(best, streak); wd[row] += a.n; } else if (k <= t) streak = 0;
    s += '<rect x="' + (30 + col * (c + gp)) + '" y="' + (18 + row * (c + gp)) + '" width="' + c + '" height="' + c + '" rx="2.5" class="h' + lv + (k > t ? " fut" : "") + '"><title>' + esc(fdate(k)) + (a ? " · " + esc(a.w.slice(0, 4).join(", ")) + (a.w.length > 4 ? "…" : "") : " · rien") + "</title></rect>";
  }
  s += "</svg>";
  const J = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"], bestD = wd.indexOf(Math.max(...wd));
  return '<section class="panel"><h2>Calendrier d\'activité ' + Y + '</h2><p class="hint" style="margin:0 0 10px">Prestas, RDV, devis, mails de prospection et encaissements. Plus la case est foncée, plus la journée a été chargée.</p><div class="an-heat-wrap">' + s + '</div><div class="an-leg"><span>Moins</span>' + [0, 1, 2, 3, 4].map((i) => '<i class="hsw h' + i + '"></i>').join("") + "<span>Plus</span></div>" +
    '<div class="an-mini"><div><b>' + active + "</b><span>jours actifs</span></div><div><b>" + best + "</b><span>jours d'affilée au mieux</span></div><div><b>" + (Math.max(...wd) ? J[bestD] : "aucun") + "</b><span>ton jour le plus actif</span></div></div></section>";
}

// ---------- Ventes : univers, sources, entonnoir, signature par formule ----------
function anDonut(parts, center, sub) {
  const tot = parts.reduce((s, p) => s + p[1], 0), R0 = 54, C = 2 * Math.PI * R0;
  let acc = 0, s = '<svg class="an-donut" viewBox="0 0 140 140"><circle cx="70" cy="70" r="' + R0 + '" class="bg"/>';
  if (tot) parts.forEach((p, i) => { const f = p[1] / tot; s += '<circle cx="70" cy="70" r="' + R0 + '" stroke="' + AN_COL[i % AN_COL.length] + '" stroke-dasharray="' + Math.max(0, f * C - (parts.length > 1 ? 2 : 0)).toFixed(2) + " " + C.toFixed(2) + '" stroke-dashoffset="' + (-acc * C).toFixed(2) + '" transform="rotate(-90 70 70)"><title>' + esc(p[0]) + "</title></circle>"; acc += f; });
  s += '<text x="70" y="70" class="c1">' + center + '</text><text x="70" y="88" class="c2">' + sub + "</text></svg>";
  const leg = '<ul class="an-dleg">' + (tot ? parts.map((p, i) => '<li><i style="background:' + AN_COL[i % AN_COL.length] + '"></i><span class="n">' + esc(p[0]) + '</span><span class="v">' + (p[2] || "") + "</span><b>" + pct(p[1] / tot) + "</b></li>").join("") : '<li class="hint">Pas encore de données sur cette période.</li>') + "</ul>";
  return '<div class="an-dwrap">' + s + leg + "</div>";
}
function anVentes(v) {
  const Y = state.year || anY(), paid = anPaid().filter((p) => inY(paidDate(p), Y));
  const byG = {};
  paid.forEach((p) => { const f = formuleOf(p); let g = f ? lcGroupe(f) : universOf(p); if (g === "Options" || !g) g = universOf(p) || "Autre"; byG[g] = (byG[g] || 0) + N(p.montant); });
  const g = Object.entries(byG).sort((a, b) => b[1] - a[1]).map((x) => [x[0], x[1], eur(x[1])]);
  const tot = paid.reduce((s, p) => s + N(p.montant), 0);
  const srcN = {}, srcCA = {};
  state.clients.forEach((c) => { const s = c.source || "Non renseignée"; srcN[s] = (srcN[s] || 0) + 1; });
  paid.forEach((p) => { const c = clientOf(p), s = (c && c.source) || "Non renseignée"; srcCA[s] = (srcCA[s] || 0) + N(p.montant); });
  const src = Object.entries(srcN).sort((a, b) => b[1] - a[1]).map((x) => [x[0], x[1], plural(x[1], "client") + (srcCA[x[0]] ? " · " + eur(srcCA[x[0]]) : "")]);
  // Entonnoir
  const all = nt.status === "ok" ? ntAll() : [];
  const sent = all.filter((r) => !["À contacter", "À valider"].includes(r.statut) && inY(r.premier, Y)).length;
  const rep = all.filter((r) => ["A répondu", "Réponse à valider", "RDV proposé", "RDV pris", "Pas intéressé", "Désinscrit"].includes(r.statut) && inY(r.premier, Y)).length;
  const rdvs = state.rdv.filter((r) => inY(r.date || r.creeLe, Y)).length;
  const dvP = state.prestas.filter((p) => inY(p.date || p.creeLe, Y) && (DEVIS.includes(p.statut) || SIGNE.includes(p.statut) || p.statut === "Perdue"));
  const dv = Math.max(dvP.length, state.devis.filter((d) => d.statut !== "Brouillon" && inY(d.dateDevis, Y)).length);
  const ok = dvP.filter((p) => SIGNE.includes(p.statut)).length;
  const steps = [["Mails envoyés", sent], ["Réponses", rep], ["Rendez vous", rdvs], ["Devis envoyés", dv], ["Signés", ok]];
  const mx = Math.max(1, ...steps.map((s) => s[1]));
  let worst = null;
  const fun = steps.map((s, i) => {
    let drop = "";
    if (i && steps[i - 1][1]) { const lost = 1 - s[1] / steps[i - 1][1]; drop = '<div class="an-drop' + (lost > 0.6 ? " bad" : "") + '">' + (lost > 0 ? pct(lost) + " perdus" : "aucune perte") + "</div>"; if (!worst || lost > worst[1]) worst = [steps[i - 1][0] + " et " + s[0].toLowerCase(), lost]; }
    return drop + '<div class="an-fs"><div class="bar" style="width:' + Math.max(16, s[1] / mx * 100).toFixed(1) + '%"><b>' + s[1] + "</b></div><span>" + s[0] + "</span></div>";
  }).join("");
  // Signature par formule
  const byF = {};
  state.prestas.filter((p) => inY(p.date || p.creeLe, Y)).forEach((p) => {
    const k = formuleName(p); byF[k] = byF[k] || { s: 0, l: 0, e: 0 };
    if (SIGNE.includes(p.statut)) byF[k].s++; else if (p.statut === "Perdue") byF[k].l++; else if (DEVIS.includes(p.statut)) byF[k].e++;
  });
  const fr = Object.entries(byF).filter((x) => x[1].s + x[1].l + x[1].e).sort((a, b) => b[1].s + b[1].l + b[1].e - (a[1].s + a[1].l + a[1].e));
  const fmx = Math.max(1, ...fr.map((x) => x[1].s + x[1].l + x[1].e));
  const sig = fr.length ? fr.map(([k, x]) => { const n = x.s + x.l + x.e, rate = x.s + x.l ? x.s / (x.s + x.l) : null; return '<div class="an-sig"><div class="t"><span>' + esc(k) + '</span><b class="' + (rate == null ? "" : rate >= 0.5 ? "ok" : "ko") + '">' + (rate == null ? "en cours" : pct(rate) + " signés") + '</b></div><div class="st" style="width:' + (n / fmx * 100).toFixed(1) + '%">' + (x.s ? '<i class="s" style="flex:' + x.s + '"></i>' : "") + (x.e ? '<i class="e" style="flex:' + x.e + '"></i>' : "") + (x.l ? '<i class="l" style="flex:' + x.l + '"></i>' : "") + '</div><div class="hint">' + [x.s && plural(x.s, "signé"), x.e && x.e + " en attente", x.l && plural(x.l, "perdu")].filter(Boolean).join(" · ") + "</div></div>"; }).join("") : '<p class="hint">Aucun devis sur cette période.</p>';
  const tips = [];
  if (g.length) tips.push("« " + g[0][0] + " » pèse " + pct(g[0][1] / tot) + " de ton chiffre." + (g[0][1] / tot > 0.7 ? " C'est beaucoup sur un seul univers : un deuxième pilier te protégerait." : ""));
  if (src.length === 1 && src[0][0] === "Bouche à oreille") tips.push("Tous tes clients viennent du bouche à oreille : précise la source sur chaque nouvelle fiche pour voir si Instagram ou la prospection commencent à payer.");
  if (worst && worst[1] > 0.5) tips.push("Ta plus grosse perte se situe entre " + worst[0] + " (" + pct(worst[1]) + "). C'est là qu'un petit progrès rapporte le plus.");
  v.innerHTML = anHead("Ventes", "Ce qui se vend, d'où viennent tes clients et où tu les perds", true) + anTip(tips) +
    '<div class="an-two"><section class="panel"><h2>Chiffre par univers</h2>' + anDonut(g, eur(tot).replace(/\s/g, " "), "encaissés") + '</section><section class="panel"><h2>D\'où viennent tes clients</h2>' + anDonut(src, String(state.clients.length), "clients") + "</section></div>" +
    '<div class="an-two"><section class="panel"><h2>De la prospection à la signature</h2><div class="an-fun">' + fun + '</div></section><section class="panel"><h2>Taux de signature par formule</h2><div class="an-leg"><span><i class="sw s"></i>Signés</span><span><i class="sw e"></i>En attente</span><span><i class="sw l"></i>Perdus</span></div>' + sig + "</section></div>";
  bindYears(v);
}

// ---------- Simulateurs ----------
function anSimDefaults() {
  const t = iso(), from = addDays(t, -182);
  const recent = anPaid().filter((p) => paidDate(p) >= from && !p.abonnementId && !p.appliId);
  const abos = state.abonnements.filter((a) => a.statut === "Actif"), aps = state.applis.filter((a) => a.statut === "Livrée");
  const aboM = abos.reduce((s, a) => s + oxAbMensuel(a), 0);
  return {
    pm: Math.round(recent.length / 6 * 10) / 10 || 1, panier: Math.round((recent.length ? recent.reduce((s, p) => s + N(p.montant), 0) / recent.length : 250) / 10) * 10 || 250,
    ab: abos.length, abm: abos.length ? Math.round(aboM / abos.length / 10) * 10 : 590, ap: aps.length, apm: aps.length ? Math.round(aps.reduce((s, a) => s + N(a.abonnement), 0) / aps.length / 10) * 10 : 200,
    ser: 2000, fid: "", fp: null, fh: null, ff: null,
  };
}
function anSimul(v) {
  if (!state.anSim) { state.anSim = anSimDefaults(); try { const x = localStorage.getItem("oo_serenite"); if (x) state.anSim.ser = N(x); } catch (e) {} }
  const S = state.anSim, r = R(), tx = tauxTotal(), obj = N(r.objectifAnnuel);
  const fs = state.formules.filter((f) => f.actif !== false && N(f.prix) > 0 && f.facturation !== "Par heure").sort((a, b) => (a.groupe || "").localeCompare(b.groupe || "") || N(a.ordre) - N(b.ordre));
  if (!S.fid || !fs.some((f) => f.id === S.fid)) S.fid = (fs.find((f) => /essentiel/i.test(f.nom)) || fs[0] || {}).id || "";
  const sl = (id, label, min, max, step, val, unit) => '<label class="an-sl"><span class="l">' + label + '<b id="' + id + '-v"></b></span><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-unit="' + (unit || "") + '"></label>';
  v.innerHTML = anHead("Simulateurs", "Bouge les curseurs, tout se recalcule en direct", false) +
    '<section class="panel an-sim"><h2>Et si…</h2><p class="hint" style="margin:0 0 12px">Les curseurs partent de ton activité des 6 derniers mois. Mets ce que tu vises.</p><div class="an-simg"><div class="an-sls">' +
    sl("s-pm", "Prestas par mois", 0, 30, 0.5, S.pm, "") + sl("s-pa", "Panier moyen", 50, 3000, 10, S.panier, "€") + sl("s-ab", "Abonnés", 0, 40, 1, S.ab, "") + sl("s-abm", "Abonnement moyen par mois", 50, 2500, 10, S.abm, "€") + sl("s-ap", "Applis en gestion", 0, 30, 1, S.ap, "") + sl("s-apm", "Gestion d'appli par mois", 50, 500, 10, S.apm, "€") +
    '</div><div class="an-out" id="s-out"></div></div></section>' +
    '<div class="an-two"><section class="panel an-sim"><h2>Simulateur de prix</h2><label>Offre<select id="p-f">' + fs.map((f) => '<option value="' + esc(f.id) + '"' + (f.id === S.fid ? " selected" : "") + ">" + esc((f.groupe ? f.groupe + " · " : "") + f.nom) + " · " + eur(f.prix) + (f.facturation === "Par mois" ? " / mois" : "") + "</option>").join("") + '</select></label><div id="p-sl"></div><div class="an-out" id="p-out"></div></section>' +
    '<section class="panel an-sim"><h2>Seuil de sérénité</h2>' + sl("z-net", "Revenu net dont tu as besoin chaque mois", 300, 8000, 50, S.ser, "€") + '<div class="an-out" id="z-out"></div></section></div>';
  const fmt = (el) => { const u = el.dataset.unit, n = N(el.value); return u === "€" ? eur(n) : String(n).replace(".", ","); };
  const out = $("#s-out", v), pout = $("#p-out", v), zout = $("#z-out", v);
  const calc = () => {
    v.querySelectorAll(".an-sl input").forEach((el) => { const b = v.querySelector("#" + el.id + "-v"); if (b) b.textContent = fmt(el); });
    S.pm = N($("#s-pm", v).value); S.panier = N($("#s-pa", v).value); S.ab = N($("#s-ab", v).value); S.abm = N($("#s-abm", v).value); S.ap = N($("#s-ap", v).value); S.apm = N($("#s-apm", v).value);
    const rec = S.ab * S.abm + S.ap * S.apm, ponct = S.pm * S.panier, mois = rec + ponct, an = mois * 12, net = mois * (1 - tx);
    const months = obj ? obj / Math.max(1, mois) : 0;
    const W = 320, H = 120, mx = Math.max(an, obj) * 1.1 || 1;
    let bars = '<svg class="an-svg sm" viewBox="0 0 ' + W + " " + H + '">';
    for (let i = 0; i < 12; i++) { const val = mois * (i + 1), h = (H - 22) * val / mx, x = 6 + i * 26; bars += '<rect x="' + x + '" y="' + (H - 16 - h) + '" width="18" height="' + h + '" rx="3" class="' + (obj && val >= obj ? "b ok" : "b") + '"/><text x="' + (x + 9) + '" y="' + (H - 3) + '" class="ax" text-anchor="middle">' + "JFMAMJJASOND"[i] + "</text>"; }
    if (obj) bars += '<line x1="0" x2="' + W + '" y1="' + (H - 16 - (H - 22) * obj / mx) + '" y2="' + (H - 16 - (H - 22) * obj / mx) + '" class="ideal"/>';
    bars += "</svg>";
    const warn = an > N(r.plafond || 83600) ? "Au delà du plafond micro (" + eur(r.plafond || 83600) + ") : passage en société à prévoir." : an > N(r.seuilTVA || 37500) ? "Au delà de " + eur(r.seuilTVA || 37500) + ", tu factures la TVA." : "";
    out.innerHTML = '<div class="big">' + eur(an) + '<span>par an</span></div><div class="an-mini"><div><b>' + eur(mois) + "</b><span>par mois</span></div><div><b>" + eur(net) + '</b><span>net par mois</span></div><div><b>' + pct(mois ? rec / mois : 0) + "</b><span>de récurrent</span></div></div>" + bars + '<p class="hint">' + (obj ? (months <= 12 ? "Objectif de " + eur(obj) + " atteint en " + (months < 1 ? "moins d'un mois" : plural(Math.ceil(months), "mois").replace("moiss", "mois")) + "." : "Objectif de " + eur(obj) + " non atteint sur l'année : il manque " + eur(obj - an) + ".") : "Fixe un objectif annuel dans Compta pour le voir ici.") + (warn ? " " + warn : "") + "</p>";
    // Prix
    const f = state.formules.find((x) => x.id === S.fid);
    if (f) {
      const P = N($("#p-p", v) && $("#p-p", v).value), Hh = N($("#p-h", v) && $("#p-h", v).value), F = N($("#p-fr", v) && $("#p-fr", v).value);
      S.fp = P; S.fh = Hh; S.ff = F;
      const nh = Hh ? (P - F) * (1 - tx) / Hh : 0, min = Math.ceil((50 * Hh / (1 - tx) + F) / 10) * 10, ratio = Math.min(1, nh / 100);
      const g = '<svg class="an-gauge" viewBox="0 -16 200 128"><path d="M16 100A84 84 0 0 1 184 100" class="gb"/><path d="M16 100A84 84 0 0 1 184 100" class="gf ' + (nh >= 50 ? "ok" : "ko") + '" pathLength="100" stroke-dasharray="' + (ratio * 100).toFixed(1) + ' 100"/><line x1="100" y1="16" x2="100" y2="30" class="gm"/><text x="100" y="-4" class="ax" text-anchor="middle">50 €</text><text x="100" y="86" class="c1">' + eur(nh) + '</text><text x="100" y="104" class="c2">net de l\'heure</text></svg>';
      pout.innerHTML = g + '<div class="an-mini"><div><b>' + eur(min) + "</b><span>prix mini pour 50 € net de l'heure</span></div><div><b>" + eur((P - F) * (1 - tx)) + '</b><span>net dans ta poche</span></div></div>' + (P !== N(f.prix) ? '<button type="button" class="primary" id="p-apply" style="width:100%;margin-top:10px">Mettre ' + eur(P) + " sur La Carte</button>" : "");
      const ap = $("#p-apply", v);
      if (ap) ap.addEventListener("click", async () => { try { await base.collection("formules").doc(f.id).update({ prix: P }); toast("Prix mis à jour sur La Carte"); } catch (e) { toast(errMsg(e)); } });
    }
    // Sérénité
    S.ser = N($("#z-net", v).value);
    try { localStorage.setItem("oo_serenite", S.ser); } catch (e) {}
    const brut = S.ser / (1 - tx), mrr = rfMrr(), cov = Math.min(1, mrr / brut), reste = Math.max(0, brut - mrr);
    const ess = state.formules.find((x) => x.actif !== false && /essentiel$/i.test(x.nom || "") && x.facturation === "Par mois") || state.formules.find((x) => /essentiel/i.test(x.nom || ""));
    const essP = ess ? N(ess.prix) : 590, pan = S.panier || 250;
    const C2 = 2 * Math.PI * 46;
    zout.innerHTML = '<div class="an-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="46" class="gb"/><circle cx="60" cy="60" r="46" class="gf ' + (cov >= 1 ? "ok" : "") + '" stroke-dasharray="' + (cov * C2).toFixed(1) + " " + C2.toFixed(1) + '" transform="rotate(-90 60 60)"/><text x="60" y="60" class="c1">' + pct(cov) + '</text><text x="60" y="78" class="c2">couvert</text></svg><div><p>Pour toucher <b>' + eur(S.ser) + "</b> net, il te faut <b>" + eur(brut) + "</b> facturés chaque mois.</p><p>Ton récurrent de " + eur(mrr) + " couvre " + pct(cov) + " de ce seuil" + (cov < 1 ? ", soit " + Math.round(cov * 30) + " jours sur 30." : ". Tu es serein tous les mois.") + "</p></div></div>" +
      (reste ? '<p class="hint" style="margin:10px 0 6px">Pour combler les ' + eur(reste) + " qui manquent, il te faut au choix :</p><div class=\"an-mini\"><div><b>" + Math.ceil(reste / essP) + "</b><span>abonnements " + esc(ess ? ess.nom : "Essentiel") + " en plus</span></div><div><b>" + (Math.ceil(reste / pan * 10) / 10).toString().replace(".", ",") + "</b><span>prestas par mois à " + eur(pan) + "</span></div><div><b>" + Math.ceil(reste / 200) + "</b><span>applis en gestion Confort</span></div></div>" : "");
  };
  const pSliders = () => {
    const f = state.formules.find((x) => x.id === S.fid);
    if (!f) { $("#p-sl", v).innerHTML = '<p class="hint">Ajoute des offres sur La Carte.</p>'; return; }
    const done = state.prestas.filter((p) => p.formuleId === f.id && SIGNE.includes(p.statut));
    const hAvg = done.filter((p) => N(p.heures)).reduce((s, p, i, a) => s + N(p.heures) / a.length, 0), fAvg = done.length ? done.reduce((s, p) => s + N(p.frais), 0) / done.length : 0;
    const P = S.fp != null && S._pf === f.id ? S.fp : N(f.prix), H0 = S.fh != null && S._pf === f.id ? S.fh : Math.max(0.5, Math.round((hAvg || N(f.heures) || N(f.prix) / 65) * 2) / 2), F0 = S.ff != null && S._pf === f.id ? S.ff : Math.round(fAvg / 10) * 10;
    S._pf = f.id;
    $("#p-sl", v).innerHTML = sl("p-p", "Prix", Math.max(10, Math.round(N(f.prix) * 0.4 / 10) * 10), Math.round(N(f.prix) * 2 / 10) * 10 + 10, 10, P, "€") + sl("p-h", "Heures passées" + (f.facturation === "Par mois" ? " par mois" : ""), 0.5, Math.max(20, Math.ceil(H0 * 2)), 0.5, H0, "") + sl("p-fr", "Frais à ta charge", 0, Math.max(100, Math.round(N(f.prix) / 10) * 10), 10, F0, "€") + (hAvg ? '<p class="hint">Heures et frais pré remplis avec la moyenne de tes ' + plural(done.length, "presta") + " sur cette offre.</p>" : '<p class="hint">Mets le temps réel passé : préparation, échanges, déplacements et jour J.</p>');
    $("#p-sl", v).querySelectorAll("input").forEach((el) => el.addEventListener("input", calc));
  };
  pSliders();
  $("#p-f", v).addEventListener("change", (e) => { S.fid = e.target.value; S.fp = S.fh = S.ff = null; pSliders(); calc(); });
  v.querySelectorAll(".an-sls input, #z-net").forEach((el) => el.addEventListener("input", calc));
  calc();
}

// ---------- Santé clients ----------
const AN_HEALTH = [["Précieux", "good", "Garde le lien : une attention, une invitation en avant première."], ["À choyer", "brass", "Propose la prochaine expérience avant qu'il y pense."], ["S'éloigne", "warn", "Relance personnelle cette semaine, avec une idée précise."], ["Perdu de vue", "bad", "Un message sincère, sans rien vendre, pour reprendre contact."], ["Pas encore client", "mu", "Transformer le premier échange en première presta."]];
function anHealth(c, maxCA) {
  const ps = anClientPrestas(c).filter((p) => SIGNE.includes(p.statut)), t = iso();
  const ca = ps.reduce((s, p) => s + N(p.montant), 0), last = ps.map((p) => p.date || "").sort().pop() || "";
  const abo = state.abonnements.some((a) => a.statut === "Actif" && (a.clientId === c.id || anNorm(a.clientNom) === anNorm(c.nom))) || state.applis.some((a) => a.statut === "Livrée" && (a.clientId === c.id || anNorm(a.clientNom) === anNorm(c.nom)));
  if (!ps.length && !abo) return { c, score: 0, cat: 4, ca, last, n: 0, abo, d: null, parts: [0, 0, 0, 0] };
  const d = last ? daysBetween(last, t) : 999;
  const rec = d <= 60 ? 40 : d <= 180 ? 30 : d <= 365 ? 15 : d <= 540 ? 5 : 0;
  const val = Math.round(30 * Math.sqrt(ca / Math.max(1, maxCA)));
  const fre = Math.min(20, ps.length * 5), fid = abo ? 10 : 0, score = rec + val + fre + fid;
  return { c, score, cat: score >= 70 ? 0 : score >= 45 ? 1 : score >= 20 ? 2 : 3, ca, last, n: ps.length, abo, d, parts: [rec, val, fre, fid] };
}
function anSante(v) {
  const maxCA = Math.max(1, ...state.clients.map((c) => anClientPrestas(c).filter((p) => SIGNE.includes(p.statut)).reduce((s, p) => s + N(p.montant), 0)));
  const H = state.clients.map((c) => anHealth(c, maxCA));
  const cnt = AN_HEALTH.map((_, i) => H.filter((h) => h.cat === i).length);
  const f = state.anHf == null ? -1 : state.anHf;
  const list = H.filter((h) => f < 0 || h.cat === f).sort((a, b) => a.cat - b.cat || b.ca - a.ca);
  const C = 2 * Math.PI * 17;
  const row = (h) => '<button type="button" class="an-hrow" data-anc="' + esc(h.c.id) + '"><svg viewBox="0 0 44 44" class="an-hg ' + AN_HEALTH[h.cat][1] + '"><circle cx="22" cy="22" r="17" class="gb"/><circle cx="22" cy="22" r="17" class="gf" stroke-dasharray="' + (h.score / 100 * C).toFixed(1) + " " + C.toFixed(1) + '" transform="rotate(-90 22 22)"/><text x="22" y="26.5">' + (h.cat === 4 ? "·" : h.score) + '</text></svg><div class="tx"><div class="t1">' + esc(h.c.nom) + '</div><div class="t2">' + (h.n ? plural(h.n, "presta") + " · " + eur(h.ca) + (h.last ? " · dernière " + (h.d <= 1 ? "récemment" : "il y a " + (h.d < 60 ? plural(h.d, "jour") : Math.round(h.d / 30) + " mois")) : "") : esc(cpProfil ? cpProfil(h.c) : h.c.profil || "Contact")) + (h.abo ? " · abonné" : "") + '</div></div><span class="an-tag ' + AN_HEALTH[h.cat][1] + '">' + AN_HEALTH[h.cat][0] + "</span></button>";
  const tot = H.length || 1;
  v.innerHTML = anHead("Santé clients", "Qui est fidèle, qui s'éloigne, et quoi faire pour chacun", false) +
    '<section class="panel"><h2>Ta clientèle</h2><div class="an-hbar">' + cnt.map((n, i) => (n ? '<i class="' + AN_HEALTH[i][1] + '" style="flex:' + n + '" title="' + AN_HEALTH[i][0] + '"></i>' : "")).join("") + '</div><div class="an-hcats">' + AN_HEALTH.map((c, i) => '<button type="button" class="an-hc ' + c[1] + '" aria-pressed="' + (f === i) + '" data-anf="' + i + '"><b>' + cnt[i] + "</b><span>" + c[0] + "</span><small>" + pct(cnt[i] / tot) + "</small></button>").join("") + "</div>" +
    (f >= 0 ? '<p class="hint" style="margin:10px 0 0"><b>' + AN_HEALTH[f][0] + " :</b> " + AN_HEALTH[f][2] + "</p>" : '<p class="hint" style="margin:10px 0 0">La note sur 100 combine la date de la dernière presta (40), ce que le client t\'a rapporté (30), le nombre de prestas (20) et un abonnement en cours (10). Touche une catégorie pour filtrer.</p>') +
    '</section><section class="panel"><h2>' + (f >= 0 ? AN_HEALTH[f][0] : "Tous tes clients") + " · " + list.length + '</h2><div class="an-hlist">' + (list.length ? list.map(row).join("") : '<p class="hint">Personne dans cette catégorie.</p>') + "</div></section>";
  v.querySelectorAll("[data-anf]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.anf; state.anHf = state.anHf === i ? null : i; render(); }));
  v.querySelectorAll("[data-anc]").forEach((b) => b.addEventListener("click", () => { const c = state.clients.find((x) => x.id === b.dataset.anc); c && clientSheet(c); }));
}

// ---------- Carte de l'Alsace ----------
const AN_MAP_ST = { "À contacter": "s0", "À valider": "s0", "Mail envoyé": "s1", "Relance à valider": "s1", "Relancé": "s1", "Sans réponse": "s2", "A répondu": "s3", "Réponse à valider": "s3", "RDV proposé": "s3", "RDV pris": "s4", "Pas intéressé": "s5", "Désinscrit": "s5" };
const AN_MAP_LEG = [["s0", "Pas encore contactée"], ["s1", "Mail envoyé"], ["s2", "Sans réponse"], ["s3", "A répondu"], ["s4", "RDV pris"], ["s5", "Pas intéressée"], ["cl", "Tu y as des clients"]];
const AN_CITIES = ["Strasbourg", "Colmar", "Mulhouse", "Haguenau", "Sélestat", "Saverne", "Wissembourg", "Molsheim", "Obernai", "Guebwiller", "Saint-Louis", "Altkirch", "Thann", "Bischwiller", "Brumath", "Ribeauvillé", "Erstein"];
async function anGeo() {
  if (window.__AL) return window.__AL;
  if (!window.__ALp) window.__ALp = fetch("alsace.json?v=" + (window.OO_VERSION || "")).then((r) => r.json()).then((j) => { window.__AL = j; return j; });
  return window.__ALp;
}
function anCarte(v) {
  const mode = state.anMapMode || "prospection";
  v.innerHTML = anHead("Carte de l'Alsace", "Tes 880 communes, ta prospection et tes clients, commune par commune", false) +
    '<div class="tools an-mmode">' + [["prospection", "Prospection des mairies"], ["clients", "Clients et chiffre"]].map((m) => '<button type="button" class="chip" aria-pressed="' + (m[0] === mode) + '" data-anm="' + m[0] + '">' + m[1] + "</button>").join("") + "</div>" +
    '<div class="an-mapg"><section class="panel an-mapp"><div class="an-map" id="an-map"><p class="hint" style="padding:30px;text-align:center">Chargement de la carte…</p></div><div class="an-zoom"><button type="button" data-z="1" aria-label="Zoomer">+</button><button type="button" data-z="-1" aria-label="Dézoomer">−</button><button type="button" data-z="0" aria-label="Recentrer"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div></section><div class="an-mside" id="an-mside"></div></div>';
  v.querySelectorAll("[data-anm]").forEach((b) => b.addEventListener("click", () => { state.anMapMode = b.dataset.anm; state.anMapSel = null; render(); }));
  anGeo().then((G) => { if (document.body.contains(v)) anDrawMap(v, G, mode); }).catch(() => { const m = $("#an-map", v); if (m) m.innerHTML = '<p class="hint" style="padding:30px;text-align:center">La carte n\'a pas pu se charger. Vérifie ta connexion puis rouvre l\'onglet.</p>'; });
}
function anDrawMap(v, G, mode) {
  const byInsee = {}, byName = {};
  G.c.forEach((c) => { byInsee[c[0]] = c; byName[anNorm(c[1])] = c; });
  const find = (name, insee) => (insee && byInsee[insee]) || byName[anNorm(name)] || null;
  const pros = nt.status === "ok" ? ntAll() : [];
  const comm = {};
  pros.filter((r) => r.kind === "communes").forEach((r) => { const c = find(r.nom, r.insee); if (c) comm[c[0]] = r; });
  const proBy = {};
  pros.filter((r) => r.kind === "pros").forEach((r) => { const c = find(r.ville); if (c) (proBy[c[0]] = proBy[c[0]] || []).push(r); });
  const cliBy = {}, caBy = {};
  state.clients.forEach((cl) => { const c = find(cl.ville || (cl.adresse || "").split(/\d{5}/).pop()); if (c) { (cliBy[c[0]] = cliBy[c[0]] || []).push(cl); caBy[c[0]] = (caBy[c[0]] || 0) + anClientPrestas(cl).filter((p) => p.statut === "Payée").reduce((s, p) => s + N(p.montant), 0); } });
  const home = find(String(R().ville || "Leutenheim").replace(/^\d{5}\s*/, "")) || byName.leutenheim;
  const caMax = Math.max(1, ...Object.values(caBy));
  const km = (G.h / ((G.b[3] - G.b[2]) * 111)); // unités par km
  const near = home ? G.c.filter((c) => c[3] && Math.hypot(c[3][0] - home[3][0], c[3][1] - home[3][1]) <= 20 * km) : [];
  const nearTodo = near.filter((c) => { const r = comm[c[0]]; return !r || AN_MAP_ST[r.statut] === "s0"; });
  let paths = "";
  G.c.forEach((c) => {
    let cls = "s0";
    if (mode === "prospection") { const r = comm[c[0]]; cls = cliBy[c[0]] ? "cl" : r ? AN_MAP_ST[r.statut] || "s0" : "s0"; }
    else { cls = caBy[c[0]] ? "ca" + Math.min(4, 1 + Math.floor(caBy[c[0]] / caMax * 3.999)) : cliBy[c[0]] ? "ca1" : "s0"; }
    paths += '<path d="' + c[2] + '" class="' + cls + (state.anMapSel === c[0] ? " sel" : "") + '" data-insee="' + c[0] + '"/>';
  });
  let over = G.d.map((d) => '<path d="' + d[1] + '" class="dep"/>').join("");
  if (home && home[3]) over += '<circle cx="' + home[3][0] + '" cy="' + home[3][1] + '" r="' + (20 * km).toFixed(1) + '" class="ring"/>';
  let marks = "";
  if (mode === "prospection") Object.entries(proBy).forEach(([k, rs]) => { const c = byInsee[k]; if (c[3]) marks += '<g class="mk" data-x="' + (c[3][0] + 3) + '" data-y="' + (c[3][1] - 3) + '"><circle r="2.6" class="pro"><title>' + esc(rs.map((r) => r.nom).join(", ")) + "</title></circle></g>"; });
  Object.entries(cliBy).forEach(([k, cs]) => { const c = byInsee[k]; if (c[3]) marks += '<g class="cli mk" data-x="' + c[3][0] + '" data-y="' + c[3][1] + '"><circle r="' + (mode === "clients" ? 4 + Math.min(6, cs.length * 1.5) : 3.4) + '"/>' + (cs.length > 1 && mode === "clients" ? '<text y="3">' + cs.length + "</text>" : "") + "</g>"; });
  let labels = "";
  AN_CITIES.forEach((n) => { const c = byName[anNorm(n)]; if (c && c[3]) labels += '<g class="city mk" data-x="' + c[3][0] + '" data-y="' + c[3][1] + '"><circle r="1.8"/><text x="4" y="3">' + esc(c[1]) + "</text></g>"; });
  if (home && home[3]) labels += '<g class="home mk" data-x="' + home[3][0] + '" data-y="' + home[3][1] + '"><path d="M0 -7l2 4.6 5 .5-3.8 3.3 1.1 4.9L0 12.8l-4.3 2.5 1.1-4.9L-7 5.1l5-.5z" transform="scale(.75)"/><text x="7" y="4">' + esc(home[1]) + "</text></g>";
  labels += '<text x="' + (G.w - 40) + '" y="' + G.h * 0.32 + '" class="geo" transform="rotate(-62 ' + (G.w - 40) + " " + G.h * 0.32 + ')">ALLEMAGNE</text><text x="' + (G.w * 0.86) + '" y="' + (G.h * 0.97) + '" class="geo">SUISSE</text><text x="20" y="' + G.h * 0.62 + '" class="geo" transform="rotate(-70 20 ' + G.h * 0.62 + ')">VOSGES</text>';
  const big = new Set(AN_CITIES.map(anNorm).concat(home ? [anNorm(home[1])] : []));
  let names = '<g class="names">';
  G.c.forEach((c) => { if (c[3] && !big.has(anNorm(c[1]))) names += '<g class="mk nm" data-x="' + c[3][0] + '" data-y="' + c[3][1] + '"><text text-anchor="middle" y="2">' + esc(c[1]) + "</text></g>"; });
  names += "</g>";
  const m = $("#an-map", v);
  m.innerHTML = '<svg viewBox="0 0 ' + G.w + " " + G.h + '" class="an-msvg" preserveAspectRatio="xMidYMid meet"><g id="an-mg"><g class="cm">' + paths + "</g>" + over + names + marks + labels + "</g></svg>";
  // Zoom et déplacement
  const svg = m.querySelector("svg"), g = svg.querySelector("#an-mg");
  const Z = state.anMapZ || (state.anMapZ = { k: 1, x: 0, y: 0 });
  const mks = [...svg.querySelectorAll(".mk")];
  const apply = () => { g.setAttribute("transform", "translate(" + Z.x + " " + Z.y + ") scale(" + Z.k + ")"); svg.classList.toggle("zm", Z.k >= 4); const rc = svg.getBoundingClientRect(), pr = Math.min(rc.width / G.w, rc.height / G.h) || 1, fn = 9.5 / (7 * pr * Z.k), fm = 1 / Math.sqrt(Z.k); mks.forEach((el) => el.setAttribute("transform", "translate(" + el.dataset.x + " " + el.dataset.y + ") scale(" + (el.classList.contains("nm") ? fn : fm).toFixed(4) + ")")); };
  const toSvg = (cx, cy) => { const r = svg.getBoundingClientRect(), s = Math.max(G.w / r.width, G.h / r.height); return [(cx - r.left - (r.width - G.w / s) / 2) * s, (cy - r.top - (r.height - G.h / s) / 2) * s]; };
  const zoomAt = (f, px, py) => { const k2 = Math.min(14, Math.max(1, Z.k * f)); Z.x = px - (px - Z.x) * k2 / Z.k; Z.y = py - (py - Z.y) * k2 / Z.k; Z.k = k2; if (Z.k === 1) Z.x = Z.y = 0; apply(); };
  apply();
  v.querySelectorAll("[data-z]").forEach((b) => b.addEventListener("click", () => { const z = +b.dataset.z; if (!z) { Z.k = 1; Z.x = Z.y = 0; apply(); } else zoomAt(z > 0 ? 1.6 : 1 / 1.6, G.w / 2, G.h / 2); }));
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const p = toSvg(e.clientX, e.clientY); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, p[0], p[1]); }, { passive: false });
  const P = new Map();
  let moved = 0, pinch = null;
  svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (P.size === 2) { const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: Z.k }; } });
  svg.addEventListener("pointermove", (e) => {
    if (!P.has(e.pointerId)) return;
    const prev = P.get(e.pointerId);
    P.set(e.pointerId, [e.clientX, e.clientY]);
    if (P.size === 2 && pinch) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = toSvg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); zoomAt(pinch.k * d / pinch.d / Z.k, mid[0], mid[1]); moved = 99; return; }
    const p0 = toSvg(prev[0], prev[1]), p1 = toSvg(e.clientX, e.clientY);
    moved += Math.abs(e.clientX - prev[0]) + Math.abs(e.clientY - prev[1]);
    if (Z.k > 1) { Z.x += p1[0] - p0[0]; Z.y += p1[1] - p0[1]; apply(); }
  });
  const up = (e) => {
    P.delete(e.pointerId);
    if (P.size < 2) pinch = null;
    if (moved < 6 && e.type === "pointerup") { const el = document.elementFromPoint(e.clientX, e.clientY); const ins = el && el.dataset && el.dataset.insee; if (ins) { state.anMapSel = ins; side(); m.querySelectorAll("path.sel").forEach((p) => p.classList.remove("sel")); el.classList.add("sel"); } }
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  // Panneau latéral
  const side = () => {
    const s = $("#an-mside", v), sel = state.anMapSel && byInsee[state.anMapSel];
    const cs = G.c.length, contacted = Object.values(comm).filter((r) => AN_MAP_ST[r.statut] && AN_MAP_ST[r.statut] !== "s0").length;
    const repl = Object.values(comm).filter((r) => ["s3", "s4"].includes(AN_MAP_ST[r.statut])).length, rdv = Object.values(comm).filter((r) => AN_MAP_ST[r.statut] === "s4").length;
    const dep = (d) => { const all = G.c.filter((c) => c[0].startsWith(d)), done = all.filter((c) => comm[c[0]] && AN_MAP_ST[comm[c[0]].statut] !== "s0").length; return [all.length, done]; };
    const d67 = dep("67"), d68 = dep("68");
    let info = "";
    if (sel) {
      const r = comm[sel[0]], cl = cliBy[sel[0]] || [], pr = proBy[sel[0]] || [];
      info = '<section class="panel an-minfo"><div class="hd"><h3>' + esc(sel[1]) + '</h3><button type="button" class="btn-s" id="an-mx">Fermer</button></div>' +
        '<p class="hint">' + (sel[0].startsWith("67") ? "Bas Rhin" : "Haut Rhin") + (r && r.pop ? " · " + anNum(r.pop) + " habitants" : "") + (r && r.interco ? " · " + esc(r.interco) : "") + (home && home[3] && sel[3] ? " · " + Math.round(Math.hypot(sel[3][0] - home[3][0], sel[3][1] - home[3][1]) / km) + " km de chez toi" : "") + "</p>" +
        (r ? '<div class="an-mrow"><span class="an-mdot ' + (AN_MAP_ST[r.statut] || "s0") + '"></span><div><b>Mairie : ' + esc(r.statut) + "</b>" + (r.premier ? '<div class="hint">Premier mail le ' + esc(fdate(r.premier)) + (r.relance ? " · relance le " + esc(fdate(r.relance)) : "") + "</div>" : "") + '</div><button type="button" class="btn-s p" id="an-mopen">Ouvrir</button></div>' : '<p class="hint">Cette commune n\'est pas dans ta liste de prospection.</p>') +
        (cl.length ? '<h4>Clients</h4>' + cl.map((c) => '<button type="button" class="an-mrow lk" data-anc="' + esc(c.id) + '"><span class="an-mdot cl"></span><div><b>' + esc(c.nom) + '</b><div class="hint">' + eur(anClientPrestas(c).filter((p) => p.statut === "Payée").reduce((s, p) => s + N(p.montant), 0)) + " encaissés</div></div></button>").join("") : "") +
        (pr.length ? '<h4>Professionnels prospectés</h4>' + pr.map((p) => '<button type="button" class="an-mrow lk" data-anp="' + esc(p.id) + '"><span class="an-mdot pro"></span><div><b>' + esc(p.nom) + '</b><div class="hint">' + esc(p.categorie) + " · " + esc(p.statut) + "</div></div></button>").join("") : "") + "</section>";
    }
    const leg = mode === "prospection" ? AN_MAP_LEG.map((l) => '<span><i class="an-mdot ' + l[0] + '"></i>' + l[1] + "</span>").join("") + '<span><i class="an-mdot pro"></i>Pro prospecté</span><span><i class="an-mdot ring"></i>20 km autour de chez toi</span>' : '<span><i class="an-mdot ca1"></i>Peu</span><span><i class="an-mdot ca4"></i>Beaucoup de chiffre</span><span><i class="an-mdot cl"></i>Clients (taille selon le nombre)</span>';
    const stats = mode === "prospection" ? '<section class="panel"><h2>Couverture</h2><div class="an-cov"><div class="t"><span>Communes contactées</span><b>' + contacted + " / " + cs + '</b></div><div class="an-pb"><i style="width:' + (contacted / cs * 100).toFixed(1) + '%"></i></div><div class="t"><span>Bas Rhin</span><b>' + pct(d67[1] / d67[0]) + '</b></div><div class="an-pb sm"><i style="width:' + (d67[1] / d67[0] * 100).toFixed(1) + '%"></i></div><div class="t"><span>Haut Rhin</span><b>' + pct(d68[1] / d68[0]) + '</b></div><div class="an-pb sm"><i style="width:' + (d68[1] / d68[0] * 100).toFixed(1) + '%"></i></div></div><div class="an-mini"><div><b>' + repl + "</b><span>ont répondu</span></div><div><b>" + rdv + "</b><span>RDV pris</span></div><div><b>" + nearTodo.length + "</b><span>pas encore contactées à moins de 20 km</span></div></div></section>"
      : '<section class="panel"><h2>Ta zone</h2><div class="an-mini"><div><b>' + Object.keys(cliBy).length + "</b><span>communes avec des clients</span></div><div><b>" + state.clients.filter((c) => !find(c.ville || "")).length + '</b><span>clients sans commune reconnue</span></div></div>' + (Object.keys(caBy).length ? '<h4 style="margin:12px 0 6px">Communes qui rapportent le plus</h4>' + Object.entries(caBy).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, ca]) => '<div class="an-cov"><div class="t"><span>' + esc(byInsee[k][1]) + "</span><b>" + eur(ca) + '</b></div><div class="an-pb sm"><i style="width:' + (ca / caMax * 100).toFixed(1) + '%"></i></div></div>').join("") : "") + "</section>";
    s.innerHTML = info + stats + '<section class="panel"><h2>Légende</h2><div class="an-mleg">' + leg + '</div><p class="hint" style="margin:8px 0 0">Pince ou utilise les boutons pour zoomer, touche une commune pour voir le détail.</p></section>';
    const x = $("#an-mx", s); x && x.addEventListener("click", () => { state.anMapSel = null; m.querySelectorAll("path.sel").forEach((p) => p.classList.remove("sel")); side(); });
    const o = $("#an-mopen", s); o && o.addEventListener("click", () => ntSheet(comm[sel[0]]));
    s.querySelectorAll("[data-anc]").forEach((b) => b.addEventListener("click", () => { const c = state.clients.find((y) => y.id === b.dataset.anc); c && clientSheet(c); }));
    s.querySelectorAll("[data-anp]").forEach((b) => b.addEventListener("click", () => { const p = pros.find((y) => y.id === b.dataset.anp); p && ntSheet(p); }));
  };
  side();
}
