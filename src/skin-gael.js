// ===== Test : style registre inspiré de l'appli Patrimoine (rail, cartes, alertes, échéancier) =====
document.documentElement.classList.add("sk");
const SK_IC = {
  aujourdhui: RF_IC.jour, agenda: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  clients: RF_IC.clients, prospection: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>', rdv: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', carnet: '<path d="M5 3.5h12.5a1.5 1.5 0 011.5 1.5v14a1.5 1.5 0 01-1.5 1.5H5z"/><circle cx="12.5" cy="10" r="2.2"/><path d="M9.3 16c.5-1.8 1.7-2.8 3.2-2.8s2.7 1 3.2 2.8"/>', prestataires: '<path d="M3 21h18M5 21V9l7-5 7 5v12M9.5 21v-6h5v6"/>', apporteurs: '<path d="M4 12h6l2 2 4-4 4 4"/><path d="M3 7h5M16 7h5"/>',
  devis: '<path d="M14 2.5H6.5A2 2 0 004.5 4.5v15a2 2 0 002 2h11a2 2 0 002-2V8z"/><path d="M14 2.5V8h5.5M8.5 13h7M8.5 17h4.5"/>', prestations: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/>', abos: '<path d="M4 7h16M4 12h16M4 17h10"/><circle cx="18.5" cy="17" r="2.5"/>', applis: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>', cartes: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/>', tarifs: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z"/><circle cx="8" cy="8" r="1.5"/>',
  accueil: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>', chiffres: RF_IC.pilotage, arr: '<path d="M3 17l5-5 4 4 8-9"/><path d="M14 7h6v6"/>', compta: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>', depenses: '<rect x="2.5" y="6" width="19" height="13" rx="2.5"/><path d="M2.5 10.5h19M6.5 15h4"/>', reels: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 9l5 3-5 3z"/>'
};
const SK_LABEL = { aujourdhui: "Actions du jour", accueil: "Bilan" };
function skCount(v) {
  try {
    const t = iso();
    if (v === "aujourdhui") return todayActions().filter((a) => a.o <= 6).length;
    if (v === "devis") return state.devis.filter((d) => d.statut === "Envoyé" || d.statut === "En signature").length;
    if (v === "abos") return state.abonnements.reduce((s, a) => s + oxAbDues(a).length, 0);
    if (v === "rdv") return state.rdv.filter((r) => r.statut === "Prévu" && r.date === t).length;
  } catch (e) {
  }
  return 0;
}
(function skRail() {
  document.body.insertAdjacentHTML("afterbegin", '<aside class="sk-rail" id="sk-rail" aria-label="Navigation"></aside>');
})();
function skRailPaint() {
  const r = $("#sk-rail");
  if (!r) return;
  r.innerHTML = '<div class="sk-brand"><b>Only One</b><span>Suivi · Bryan Criqui</span></div><button type="button" class="sk-find" id="sk-find"><svg viewBox="0 0 24 24">' + RF_IC.search + "</svg>Rechercher<kbd>⌘K</kbd></button>" + HUBS.map((h) => '<div class="sk-grp"><h6>' + esc(h.l) + "</h6>" + h.v.map((v) => {
    const n = skCount(v);
    return '<button type="button" class="sk-nav' + (state.view === v ? " on" : "") + '" data-skv="' + v + '"><svg viewBox="0 0 24 24">' + (SK_IC[v] || RF_IC.jour) + "</svg>" + esc(SK_LABEL[v] || SUBL[v] || v) + (n ? '<span class="cnt">' + n + "</span>" : "") + "</button>";
  }).join("") + "</div>").join("") + '<div class="sk-foot"><button type="button" class="sk-new" id="sk-new"><svg viewBox="0 0 24 24">' + RF_IC.plus + '</svg>Créer</button><span class="sk-sync"><i></i>Synchronisé · version ' + esc(window.OO_VERSION || "") + "</span></div>";
  r.querySelectorAll("[data-skv]").forEach((b) => b.addEventListener("click", () => {
    if (location.hash === "#" + b.dataset.skv) setView(b.dataset.skv);
    else location.hash = b.dataset.skv;
  }));
  $("#sk-find").addEventListener("click", () => rfSearchOpen());
  $("#sk-new").addEventListener("click", rfPlusOpen);
}
const skDecorate0 = decorateHub;
decorateHub = function (v) {
  skDecorate0(v);
  skRailPaint();
  const h1 = v.querySelector("h1");
  const t = $("#sk-title");
  if (t) t.textContent = state.view === "aujourdhui" ? "Aujourd'hui" : SK_LABEL[state.view] || SUBL[state.view] || (h1 ? h1.textContent : "");
};
(function skTop() {
  const bar = document.querySelector(".top .bar");
  if (bar) bar.insertAdjacentHTML("afterbegin", '<h1 class="sk-title" id="sk-title"></h1>');
})();

// ----- Accueil façon tableau de bord -----
function renderToday(v) {
  const t = iso(), m = t.slice(0, 7), r = R();
  const enc = sumM(state.prestas.filter((p) => p.statut === "Payée" && (paidDate(p) || "").startsWith(m)));
  const due = sumM(state.prestas.filter((p) => p.statut === "Confirmée" || p.statut === "Réalisée")) + state.abonnements.reduce((s, a) => s + oxAbDues(a).length * oxAbEch(a), 0) + state.applis.reduce((s, a) => s + oxApDues(a).length * oxApEch(a) + (a.statut === "Livrée" && !a.creationPayee ? N(a.fraisCreation) : 0), 0);
  const mrr = rfMrr(), obj = N(r.objectifAnnuel) / 12;
  const y = t.slice(0, 4), encY = sumM(state.prestas.filter((p) => p.statut === "Payée" && (paidDate(p) || "").startsWith(y)));
  const pipe = state.devis.filter((d) => d.statut === "Envoyé" || d.statut === "En signature").reduce((s, d) => s + N(d.total), 0);
  const A = todayActions(), main = A.filter((a) => a.o <= 6), fid = A.filter((a) => a.o > 6);
  const kpi = (l, val, s, cls) => '<div class="kpi ' + (cls || "") + '"><div class="l">' + l + '</div><div class="v">' + val + "</div>" + (s ? '<div class="s">' + s + "</div>" : "") + "</div>";
  const card = (title, body, o) => '<section class="sk-card ' + ((o && o.cls) || "") + '"><div class="hd"><h3>' + title + "</h3>" + (o && o.hint ? '<span class="hint">' + o.hint + "</span>" : "") + (o && o.right ? '<div class="r">' + o.right + "</div>" : "") + '</div><div class="bd">' + body + "</div></section>";
  const LV = { bad: "bad", warn: "warn", good: "good", info: "info" };
  const alertRow = (a) => '<div class="sk-alert ' + (LV[a.cls] || "info") + '"><span class="bar"></span><div class="tx"><span class="tg">' + esc(a.tag) + '</span><div class="t1">' + esc(a.t) + "</div>" + (a.s ? '<div class="t2">' + esc(a.s) + "</div>" : "") + '</div><div class="bt">' + a.btns.map((b) => '<button type="button" class="btn-s' + (b[3] ? " p" : "") + '" data-act="' + b[1] + '" data-id="' + esc(b[2]) + '">' + esc(b[0]) + "</button>").join("") + "</div></div>";
  const skGroups = (list) => {
    const W = { bad: 0, warn: 1, info: 2, good: 3 }, g = [];
    list.forEach((a) => { let x = g.find((y) => y.tag === a.tag); if (!x) g.push((x = { tag: a.tag, it: [] })); x.it.push(a); });
    window.__skOpen = window.__skOpen || {};
    return g.map((x) => {
      const lv = x.it.map((a) => LV[a.cls] || "info").sort((p, q) => W[p] - W[q])[0];
      const names = x.it.slice(0, 3).map((a) => a.t).join(", ") + (x.it.length > 3 ? "…" : "");
      return '<details class="sk-grp ' + lv + '" data-skg="' + esc(x.tag) + '"' + (window.__skOpen[x.tag] ? " open" : "") + '><summary><span class="bar"></span><div class="tx"><div class="t1">' + esc(x.tag) + '</div><div class="t2">' + esc(names) + '</div></div><span class="n">' + x.it.length + '</span><svg class="ch" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></summary><div class="bd2">' + x.it.map(alertRow).join("") + "</div></details>";
    }).join("");
  };
  if (!window.__skTg) { window.__skTg = 1; document.addEventListener("toggle", (e) => { const d = e.target; if (d.dataset && d.dataset.skg != null) (window.__skOpen = window.__skOpen || {})[d.dataset.skg] = d.open; }, true); }
  // Échéancier : RDV, tâches, échéances d'abonnement, dates clés sur 14 jours
  const ev = [];
  state.rdv.filter((x) => x.statut === "Prévu" && x.date >= t && x.date <= addDays(t, 14)).forEach((x) => ev.push({ d: x.date, h: x.heure, k: "rdv", a: "RDV · " + x.nom + (x.structure ? " · " + x.structure : ""), b: [x.objet, x.lieu].filter(Boolean).join(" · "), id: x.id }));
  state.taches.filter((x) => !x.fait && x.echeance && x.echeance >= t && x.echeance <= addDays(t, 14)).forEach((x) => ev.push({ d: x.echeance, k: "tk", a: x.titre, b: "Tâche" }));
  state.abonnements.filter((a) => a.statut === "Actif").forEach((a) => {
    const nx = oxNextDue(a.debut, oxAbStep(a), a.payes, a.reconduction ? "" : a.fin);
    if (nx && nx > t && nx <= addDays(t, 14)) ev.push({ d: nx, k: "in", a: "Échéance " + a.clientNom, b: "Abonnement " + a.formule, v: eur(oxAbEch(a)) });
  });
  state.clients.forEach((c) => giftItems(c).filter((g) => g.days >= 0 && g.days <= 14).forEach((g) => ev.push({ d: g.d, k: "brass", a: g.label, b: "Date clé" })));
  ev.sort((a, b) => (a.d + (a.h || "")).localeCompare(b.d + (b.h || "")));
  const tl = ev.length ? '<ul class="sk-tl">' + ev.slice(0, 10).map((e) => '<li><span class="d">' + (e.d === t ? "Aujourd'hui" : e.d === addDays(t, 1) ? "Demain" : fdate(e.d).replace(/ \d{4}$/, "")) + (e.h ? "<br>" + e.h.replace(":", "h") : "") + '</span><span class="m ' + e.k + '"></span><div class="x"><div class="a">' + esc(e.a) + "</div>" + (e.b ? '<div class="b">' + esc(e.b) + "</div>" : "") + (e.k === "rdv" && e.d === t ? '<button type="button" class="btn-s p" data-act="oxrdvmode" data-id="' + esc(e.id) + '" style="margin-top:6px">Mode RDV</button>' : "") + '</div><span class="v">' + (e.v || "") + "</span></li>").join("") + "</ul>" : '<div class="sk-empty">Rien de prévu sur les 14 prochains jours.</div>';
  // Activité par mois
  const months = [];
  for (let k = 5; k >= 0; k--) {
    const mm = oxAddMonths(m + "-01", -k).slice(0, 7);
    months.push({ m: mm, v: sumM(state.prestas.filter((p) => p.statut === "Payée" && (paidDate(p) || "").startsWith(mm))) });
  }
  const mx = Math.max(1, obj, ...months.map((x) => x.v));
  const chart = '<div class="sk-bars">' + months.map((x) => '<div class="c"><span class="vv">' + (x.v ? eur(x.v) : "") + '</span><i style="height:calc((100% - 40px) * ' + Math.max(0.015, x.v / mx).toFixed(3) + ')"></i><span class="ll">' + new Date(x.m + "-01T12:00:00").toLocaleDateString("fr-FR", { month: "short" }) + "</span></div>").join("") + (obj ? '<b class="obj" style="bottom:calc(22px + (100% - 40px) * ' + (obj / mx).toFixed(3) + ')"><span>objectif ' + eur(obj) + "</span></b>" : "") + "</div>";
  const day = fday(t);
  v.innerHTML = '<div class="sk-hello"><div><p class="sk-date">' + esc(day.charAt(0).toUpperCase() + day.slice(1)) + '</p><h1>Bonjour Bryan</h1></div><button type="button" class="dict sk-dict" id="dict-btn"><span class="di"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg></span><span><b>Note rapide</b><small>Ton agent la range demain matin</small></span></button></div>' +
    '<div class="kpis sk-kpis">' + kpi("Encaissé ce mois", eur(enc), obj ? pct(enc / obj) + " de l'objectif mensuel" : "en " + new Date().toLocaleDateString("fr-FR", { month: "long" }), "accent") + kpi("À encaisser", eur(due), "prestas et échéances") + kpi("Revenu récurrent", eur(mrr), "par mois") + kpi("Devis en attente", eur(pipe), plural(state.devis.filter((d) => d.statut === "Envoyé" || d.statut === "En signature").length, "devis")) + kpi("Encaissé en " + y, eur(encY), N(r.objectifAnnuel) ? pct(encY / N(r.objectifAnnuel)) + " de l'objectif" : "") + "</div>" +
    '<div class="sk-grid">' + card("À traiter", main.length ? skGroups(main) : '<div class="sk-empty">Rien d\'urgent. C\'est le moment de prospecter ou de préparer tes prochaines expériences.</div>', { hint: main.length ? plural(main.length, "point") : "" }) + '<div class="sk-col">' + (fid.length ? card("Faire revenir tes clients", fid.map(alertRow).join(""), { hint: plural(fid.length, "idée") }) : card("Faire revenir tes clients", '<div class="sk-empty">Personne à relancer pour l\'instant.</div>')) + card("Ce qui arrive", tl, { hint: "14 prochains jours", right: '<button type="button" class="btn-s" data-goto="rdv">Tous les RDV</button>' }) + card("Encaissements des 6 derniers mois", chart, { right: '<button type="button" class="btn-s" data-goto="chiffres">Détail</button>' }) + "</div></div>" + reelsTodayBanner();
  $("#dict-btn").addEventListener("click", () => noteSheet());
  v.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", (e) => doAct(b.dataset.act, b.dataset.id, e.currentTarget)));
  bindOpeners(v);
  reelsBindToday(v);
}
