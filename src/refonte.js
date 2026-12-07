// ===== Refonte : 4 espaces, bouton +, recherche universelle, cockpit, fiche client 360 =====
const RF_IC = {
  jour: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  clients: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.3 3.3 0 010 6.6M18.5 14.8c1.6.7 2.6 2.4 3 5.2"/>',
  business: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.5a2 2 0 012-2h3a2 2 0 012 2V7M3 12.5h18"/>',
  pilotage: '<path d="M4 20V11M10 20V5M16 20v-6M22 20H2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>'
};
(function rfHubs() {
  const old = HUBS.flatMap((h) => h.v);
  const NH = [
    { k: "jour", l: "Aujourd'hui", ic: RF_IC.jour, v: ["aujourdhui", "agenda"] },
    { k: "clients", l: "Clients", ic: RF_IC.clients, v: ["clients", "prospection", "rdv", "carnet", "prestataires", "apporteurs"] },
    { k: "business", l: "Business", ic: RF_IC.business, v: ["devis", "prestations", "abos", "applis", "cartes", "tarifs"] },
    { k: "pilotage", l: "Pilotage", ic: RF_IC.pilotage, v: ["accueil", "chiffres", "arr", "compta", "depenses", "reels"] }
  ];
  NH.forEach((h) => (h.v = h.v.filter((x) => old.includes(x))));
  const placed = NH.flatMap((h) => h.v);
  old.filter((x) => !placed.includes(x)).forEach((x) => NH[3].v.push(x));
  HUBS.length = 0;
  NH.forEach((h) => HUBS.push(h));
  SUBL.arr = "Récurrent";
  SUBL.accueil = "Bilan";
  const nav = document.querySelector(".bnav");
  if (nav) nav.remove();
  const btn = (h) => '<button type="button" data-hub="' + h.k + '"><span class="bi"><svg viewBox="0 0 24 24">' + h.ic + '</svg><i class="bb" hidden></i></span><span>' + h.l + "</span></button>";
  document.body.insertAdjacentHTML("beforeend", '<nav class="bnav rf-nav" aria-label="Espaces"><div class="in">' + btn(HUBS[0]) + btn(HUBS[1]) + '<button type="button" class="rf-plus" id="rf-plus" aria-label="Créer"><span class="rf-plus-in"><svg viewBox="0 0 24 24">' + RF_IC.plus + "</svg></span></button>" + btn(HUBS[2]) + btn(HUBS[3]) + "</div></nav>");
  document.querySelectorAll(".rf-nav [data-hub]").forEach((b) => b.addEventListener("click", () => {
    const h = HUBS.find((x) => x.k === b.dataset.hub);
    const cur = hubOf(state.view);
    const target = cur.k === h.k ? h.v[0] : lastSub[h.k] && h.v.includes(lastSub[h.k]) ? lastSub[h.k] : h.v[0];
    if (location.hash === "#" + target) setView(target);
    else location.hash = target;
  }));
  $("#rf-plus").addEventListener("click", rfPlusOpen);
  const add = $("#add-btn");
  add.insertAdjacentHTML("beforebegin", '<button class="fs rf-sbtn" id="rf-search-btn" type="button" aria-label="Rechercher" title="Rechercher"><svg viewBox="0 0 24 24">' + RF_IC.search + "</svg></button>");
  $("#rf-search-btn").addEventListener("click", () => rfSearchOpen());
  document.body.insertAdjacentHTML("beforeend", '<div id="rf-ov" hidden></div>');
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#rf-ov").hidden) rfClose();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      rfSearchOpen();
    }
  });
})();
function rfClose() {
  const o = $("#rf-ov");
  o.hidden = true;
  o.innerHTML = "";
  o.className = "";
  document.documentElement.classList.remove("rf-lock");
}
function rfOpen(cls, html) {
  const o = $("#rf-ov");
  o.className = cls;
  o.innerHTML = html;
  o.hidden = false;
  document.documentElement.classList.add("rf-lock");
  o.querySelectorAll("[data-rfclose]").forEach((b) => b.addEventListener("click", (e) => {
    if (e.target === b) rfClose();
  }));
}

// ----- Bouton + -----
const RF_PLUS = [
  ["Note vocale", '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/>', () => noteSheet()],
  ["Presta", '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/>', () => prestaForm()],
  ["Devis", '<path d="M14 2.5H6.5A2 2 0 004.5 4.5v15a2 2 0 002 2h11a2 2 0 002-2V8z"/><path d="M14 2.5V8h5.5M8.5 13h7M8.5 17h4.5"/>', () => devisEditor()],
  ["Rendez vous", '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', () => rdvForm()],
  ["Client", RF_IC.clients, () => clientForm()],
  ["Tâche", '<path d="M4 12.5l4.5 4.5L20 6"/>', () => tacheForm()],
  ["Dépense", '<rect x="2.5" y="6" width="19" height="13" rx="2.5"/><path d="M2.5 10.5h19M6.5 15h4"/>', () => depenseForm()],
  ["Abonnement", '<path d="M4 7h16M4 12h16M4 17h10"/><circle cx="18.5" cy="17" r="2.5"/>', () => abForm()],
  ["Carte cadeau", '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/>', () => carteForm()],
  ["Prestataire", '<path d="M3 21h18M5 21V9l7-5 7 5v12M9.5 21v-6h5v6"/>', () => ppForm()],
  ["Appli", '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>', () => apForm()],
  ["Contact", '<path d="M5 3.5h12.5a1.5 1.5 0 011.5 1.5v14a1.5 1.5 0 01-1.5 1.5H5z"/><circle cx="12.5" cy="10" r="2.2"/><path d="M9.3 16c.5-1.8 1.7-2.8 3.2-2.8s2.7 1 3.2 2.8"/>', () => contactForm()]
];
function rfPlusOpen() {
  if (!ready) return;
  rfOpen("rf-plus-ov", '<div class="rf-back" data-rfclose><div class="rf-sheet" role="dialog" aria-label="Créer"><div class="rf-grab"></div><h2>Créer</h2><div class="rf-grid">' + RF_PLUS.map((x, i) => '<button type="button" class="rf-tile" data-rfp="' + i + '"><span><svg viewBox="0 0 24 24">' + x[1] + "</svg></span>" + esc(x[0]) + "</button>").join("") + '</div><button type="button" class="rf-search-pill" id="rf-plus-s"><svg viewBox="0 0 24 24">' + RF_IC.search + "</svg>Rechercher un client, un devis, une facture…</button></div></div>");
  $("#rf-ov").querySelectorAll("[data-rfp]").forEach((b) => b.addEventListener("click", () => {
    rfClose();
    RF_PLUS[Number(b.dataset.rfp)][2]();
  }));
  $("#rf-plus-s").addEventListener("click", () => rfSearchOpen());
}

// ----- Recherche universelle -----
const rfNorm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function rfIndex() {
  const G = [];
  const add = (g, list, title, sub, open) => G.push({ g, items: list.map((x) => ({ t: title(x), s: sub(x), o: () => open(x), k: rfNorm(title(x) + " " + sub(x) + " " + (x.__k || "")) })) });
  add("Clients", state.clients.map((c) => ({ ...c, __k: [c.email, c.tel, c.aime, c.notes].join(" ") })), (c) => c.nom, (c) => [c.type, c.ville, c.tel].filter(Boolean).join(" · "), (c) => clientSheet(state.clients.find((x) => x.id === c.id)));
  if (typeof nt !== "undefined" && nt.status === "ok") add("Prospects", ntAll(), (r) => (r.kind === "communes" ? "Mairie de " : "") + r.nom, (r) => [r.statut, r.ville || r.interco, r.email].filter(Boolean).join(" · "), (r) => ntSheet(r));
  try {
    add("Carnet", allContacts(), (k) => k.structure || k.nom, (k) => [k.nom !== k.structure ? k.nom : "", k.ville, k.tel].filter(Boolean).join(" · "), (k) => contactForm(k));
  } catch (e) {
  }
  add("Rendez vous", state.rdv, (r) => r.nom + (r.structure ? " · " + r.structure : ""), (r) => [r.statut, r.date ? fdate(r.date) : ""].filter(Boolean).join(" · "), (r) => rdvForm(r));
  add("Devis", state.devis, (d) => d.numero + " · " + (d.clientNom || ""), (d) => [d.statut, eur(d.total), fdate(d.dateDevis)].filter(Boolean).join(" · "), (d) => devisEditor(d));
  add("Prestas et factures", state.prestas.map((p) => ({ ...p, __k: p.facture })), (p) => formuleName(p) + " · " + clientName(p), (p) => [p.statut, eur(p.montant), fdate(p.date), p.facture ? "facture " + p.facture : ""].filter(Boolean).join(" · "), (p) => prestaForm(state.prestas.find((x) => x.id === p.id)));
  add("Abonnements", state.abonnements, (a) => a.clientNom + " · " + a.formule, (a) => a.statut, (a) => abForm(a));
  add("Applis", state.applis, (a) => a.nom + " · " + (a.clientNom || ""), (a) => a.statut, (a) => apForm(a));
  add("Prestataires", state.prestataires.map((p) => ({ ...p, __k: p.tarifs + " " + p.notes })), (p) => p.nom, (p) => [p.categorie, p.ville].filter(Boolean).join(" · "), (p) => ppForm(p));
  add("Cartes cadeaux", state.cartes || [], (c) => cNom(c), (c) => [gcNum(c), eur(c.montant)].join(" · "), (c) => carteForm(c));
  const pages = [];
  HUBS.forEach((h) => h.v.forEach((v) => pages.push({ v, l: SUBL[v] || v, h: h.l })));
  pages.push({ v: "aujourdhui", l: "Actions du jour", h: "Aujourd'hui" });
  add("Pages", pages, (p) => p.l, (p) => p.h, (p) => {
    location.hash = p.v;
  });
  return G;
}
function rfSearchOpen() {
  if (!ready) return;
  rfOpen("rf-search-ov", '<div class="rf-search"><div class="rf-sbar wrap"><svg viewBox="0 0 24 24">' + RF_IC.search + '</svg><input id="rf-q" type="search" placeholder="Client, devis, facture, prestataire, page…" autocomplete="off" enterkeyhint="search"><button type="button" class="close" id="rf-sclose">Fermer</button></div><div class="rf-res wrap" id="rf-res"></div></div>');
  const idx = rfIndex(), box = $("#rf-res");
  const recent = () => {
    const t = iso();
    const today = state.rdv.filter((r) => r.statut === "Prévu" && r.date >= t).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure)).slice(0, 3);
    const lastC = state.clients.slice().sort((a, b) => String(b.creeLe || "").localeCompare(String(a.creeLe || ""))).slice(0, 4);
    return '<h2>Raccourcis</h2><div class="rf-chips">' + HUBS.flatMap((h) => h.v).slice(0, 14).map((v) => '<button type="button" class="chip" data-rfgo="' + v + '">' + esc(SUBL[v] || v) + "</button>").join("") + "</div>" + (today.length ? '<h2>Prochains rendez vous</h2><div class="list">' + today.map((r) => '<button class="item" type="button" data-rfrdv="' + esc(r.id) + '"><span class="t">' + esc(r.nom + (r.structure ? " · " + r.structure : "")) + '</span><span class="a"></span><span class="m">' + esc(fday(r.date) + (r.heure ? " à " + r.heure.replace(":", "h") : "")) + "</span><span></span></button>").join("") + "</div>" : "") + (lastC.length ? '<h2>Clients récents</h2><div class="list">' + lastC.map((c) => '<button class="item" type="button" data-rfcl="' + esc(c.id) + '"><span class="t">' + esc(c.nom) + '</span><span class="a"></span><span class="m">' + esc([c.type, c.ville].filter(Boolean).join(" · ")) + "</span><span></span></button>").join("") + "</div>" : "");
  };
  const bindIdle = () => {
    box.querySelectorAll("[data-rfgo]").forEach((b) => b.addEventListener("click", () => {
      rfClose();
      location.hash = b.dataset.rfgo;
    }));
    box.querySelectorAll("[data-rfrdv]").forEach((b) => b.addEventListener("click", () => {
      rfClose();
      rdvForm(state.rdv.find((x) => x.id === b.dataset.rfrdv));
    }));
    box.querySelectorAll("[data-rfcl]").forEach((b) => b.addEventListener("click", () => {
      rfClose();
      clientSheet(state.clients.find((x) => x.id === b.dataset.rfcl));
    }));
  };
  let hits = [];
  const run = () => {
    const q = rfNorm($("#rf-q").value.trim());
    if (q.length < 2) {
      box.innerHTML = recent();
      bindIdle();
      return;
    }
    const words = q.split(/\s+/);
    hits = [];
    let html = "";
    idx.forEach((g) => {
      const m = g.items.filter((x) => words.every((w) => x.k.includes(w))).slice(0, 6);
      if (!m.length) return;
      html += "<h2>" + esc(g.g) + '</h2><div class="list">' + m.map((x) => {
        hits.push(x);
        return '<button class="item" type="button" data-rfh="' + (hits.length - 1) + '"><span class="t">' + esc(x.t) + '</span><span class="a"></span><span class="m">' + esc(x.s) + "</span><span></span></button>";
      }).join("") + "</div>";
    });
    box.innerHTML = html || '<div class="empty"><p class="q">Rien trouvé</p><p>Essaie un autre mot, un numéro de devis ou de facture.</p></div>';
    box.querySelectorAll("[data-rfh]").forEach((b) => b.addEventListener("click", () => {
      const h = hits[Number(b.dataset.rfh)];
      rfClose();
      h.o();
    }));
  };
  $("#rf-q").addEventListener("input", run);
  $("#rf-q").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && hits[0]) {
      rfClose();
      hits[0].o();
    }
  });
  $("#rf-sclose").addEventListener("click", rfClose);
  run();
  setTimeout(() => $("#rf-q") && $("#rf-q").focus(), 30);
}

// ----- Cockpit -----
state.rfAll = false;
state.rfFid = false;
function rfMrr() {
  let m = 0;
  try {
    m += arrAt(iso()).mrr;
  } catch (e) {
  }
  m += state.abonnements.filter((a) => a.statut === "Actif").reduce((s, a) => s + oxAbMensuel(a), 0);
  m += state.applis.filter((a) => a.statut === "Livrée").reduce((s, a) => s + N(a.abonnement), 0);
  return m;
}
function renderToday(v) {
  const t = iso(), m = t.slice(0, 7), r = R();
  const enc = sumM(state.prestas.filter((p) => p.statut === "Payée" && (paidDate(p) || "").startsWith(m)));
  const due = sumM(state.prestas.filter((p) => p.statut === "Confirmée" || p.statut === "Réalisée")) + state.abonnements.reduce((s, a) => s + oxAbDues(a).length * oxAbEch(a), 0) + state.applis.reduce((s, a) => s + oxApDues(a).length * oxApEch(a) + (a.statut === "Livrée" && !a.creationPayee ? N(a.fraisCreation) : 0), 0);
  const mrr = rfMrr(), obj = N(r.objectifAnnuel) / 12;
  const A = todayActions(), main = A.filter((a) => a.o <= 6), fid = A.filter((a) => a.o > 6);
  const rdvs = state.rdv.filter((x) => x.statut === "Prévu" && x.date === t).sort((a, b) => String(a.heure).localeCompare(String(b.heure)));
  const dem = state.rdv.filter((x) => x.statut === "Prévu" && x.date === addDays(t, 1)).length;
  const wk = state.rdv.filter((x) => x.statut === "Prévu" && x.date && x.date > t && x.date <= addDays(t, 7)).length;
  const card = (a) => '<div class="act ' + a.cls + '"><span class="tg">' + esc(a.tag) + '</span><span class="tt">' + esc(a.t) + "</span>" + (a.s ? '<span class="ss">' + esc(a.s) + "</span>" : "") + '<div class="bt">' + a.btns.map((b) => '<button type="button" class="btn-s' + (b[3] ? " p" : "") + '" data-act="' + b[1] + '" data-id="' + esc(b[2]) + '">' + esc(b[0]) + "</button>").join("") + "</div></div>";
  const shown = state.rfAll ? main : main.slice(0, 3), fshown = state.rfFid ? fid : fid.slice(0, 2);
  const day = fday(t);
  v.innerHTML = '<section class="ck-hero"><div class="ck-row"><span class="ck-date">' + esc(day.charAt(0).toUpperCase() + day.slice(1)) + '</span></div><h1 class="ck-hi">Bonjour Bryan</h1><p class="ck-say">' + (main.length ? plural(main.length, "action") + " à traiter" + (rdvs.length ? ", " + plural(rdvs.length, "rendez vous") + " aujourd'hui" : "") : "Tout est à jour" + (rdvs.length ? ", " + plural(rdvs.length, "rendez vous") + " aujourd'hui" : "")) + '.</p><div class="ck-m"><button type="button" class="ck-k" data-goto="compta"><span>Encaissé ce mois</span><b>' + eur(enc) + "</b>" + (obj ? '<i class="ck-bar"><i style="width:' + Math.min(100, Math.round((enc / obj) * 100)) + '%"></i></i><small>' + pct(enc / obj) + " de l'objectif mensuel</small>" : "<small>&nbsp;</small>") + '</button><button type="button" class="ck-k" data-goto="prestations"><span>À encaisser</span><b>' + eur(due) + '</b><small>prestas et échéances</small></button><button type="button" class="ck-k" data-goto="abos"><span>Revenu récurrent</span><b>' + eur(mrr) + '</b><small>par mois</small></button></div></section><button type="button" class="rf-search-pill ck-s" id="ck-s"><svg viewBox="0 0 24 24">' + RF_IC.search + "</svg>Rechercher un client, un devis, une facture…</button>" + '<section><div class="ck-h"><h2>Priorités' + (main.length ? " · " + main.length : "") + "</h2>" + (main.length > 3 ? '<button type="button" class="ck-more" id="ck-all">' + (state.rfAll ? "Réduire" : "Tout voir") + "</button>" : "") + "</div>" + (main.length ? '<div class="acts">' + shown.map(card).join("") + "</div>" : '<div class="empty"><p class="q">Tout est à jour</p><p>Rien d\'urgent : c\'est le moment de prospecter ou de préparer tes prochaines expériences.</p></div>') + "</section>" + '<section><div class="ck-h"><h2>Ta journée</h2><button type="button" class="ck-more" data-goto="rdv">' + (wk ? plural(wk, "RDV") + " sur 7 jours" : "Tous les RDV") + "</button></div>" + (rdvs.length ? '<div class="ck-tl">' + rdvs.map((x) => '<div class="ck-ev"><span class="ck-t">' + esc(x.heure ? x.heure.replace(":", "h") : "Journée") + '</span><div class="ck-ed"><b>' + esc(x.nom + (x.structure ? " · " + x.structure : "")) + "</b><small>" + esc([x.objet, x.lieu, x.typeRdv].filter(Boolean).join(" · ") || "Rendez vous") + '</small><div class="bt"><button type="button" class="btn-s p" data-act="oxrdvmode" data-id="' + esc(x.id) + '">Mode RDV</button><button type="button" class="btn-s" data-act="rdv" data-id="' + esc(x.id) + '">Ouvrir</button></div></div></div>').join("") + "</div>" : '<p class="ck-empty">Aucun rendez vous aujourd\'hui' + (dem ? ", " + plural(dem, "rendez vous") + " demain" : "") + ".</p>") + "</section>" + '<button class="dict" type="button" id="dict-btn"><span class="di"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg></span><span><b>Note rapide</b><small>Dicte ou tape ce qui vient de se passer, ton agent la range demain matin</small></span></button>' + reelsTodayBanner() + (fid.length ? '<section><div class="ck-h"><h2>Faire revenir tes clients · ' + fid.length + "</h2>" + (fid.length > 2 ? '<button type="button" class="ck-more" id="ck-fid">' + (state.rfFid ? "Réduire" : "Tout voir") + "</button>" : "") + '</div><div class="acts">' + fshown.map(card).join("") + "</div></section>" : "") + (nt.status !== "ok" ? '<p class="hint">Les brouillons de ton agent apparaîtront ici dès que la prospection est chargée.</p>' : "");
  $("#dict-btn").addEventListener("click", () => noteSheet());
  $("#ck-s").addEventListener("click", () => rfSearchOpen());
  const ta = $("#ck-all"), tf = $("#ck-fid");
  if (ta) ta.addEventListener("click", () => {
    state.rfAll = !state.rfAll;
    render();
  });
  if (tf) tf.addEventListener("click", () => {
    state.rfFid = !state.rfFid;
    render();
  });
  v.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", (ev) => doAct(b.dataset.act, b.dataset.id, ev.currentTarget)));
  bindOpeners(v);
  reelsBindToday(v);
}

// ----- Fiche client 360 -----
state.c360 = "resume";
function clientSheet(c) {
  if (!c) return;
  const ps = state.prestas.filter((p) => p.clientId === c.id).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const sg = ps.filter((p) => SIGNE.includes(p.statut));
  const ca = sumM(sg), dues = sumM(ps.filter((p) => p.statut === "Confirmée" || p.statut === "Réalisée"));
  const notes = ps.filter((p) => N(p.note) > 0), nm = notes.length ? (notes.reduce((s, p) => s + N(p.note), 0) / notes.length).toFixed(1).replace(".", ",") : "";
  const tel = String(c.tel || "").trim(), mail = String(c.email || "").split(/[,;\/]/)[0].trim();
  const tabs = [["resume", "Résumé"], ["histo", "Historique"], ["prefs", "Préférences"], ["docs", "Documents"]];
  if (!tabs.some((x) => x[0] === state.c360)) state.c360 = "resume";
  const ini = String(c.nom || "?").trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("");
  openSheet('<div class="sh-head c3-head"><div class="c3-id"><span class="c3-av">' + esc(ini) + '</span><div><h1>' + esc(c.nom) + '</h1><p class="sub">' + esc([c.type, c.ville, c.source ? "via " + c.source : ""].filter(Boolean).join(" · ")) + '</p></div></div><button class="close" type="button" data-close>Fermer</button></div><div class="mini c3-mini"><div><span class="l">CA signé</span><span class="v">' + eur(ca) + '</span></div><div><span class="l">À encaisser</span><span class="v">' + eur(dues) + '</span></div><div><span class="l">Prestas</span><span class="v">' + ps.length + '</span></div><div><span class="l">' + (nm ? "Note" : "Panier moyen") + '</span><span class="v">' + (nm ? nm + " / 5" : eur(sg.length ? ca / sg.length : 0)) + '</span></div></div><div class="subnav c3-tabs" role="tablist">' + tabs.map(([k, l]) => '<button type="button" role="tab" data-c3="' + k + '" aria-selected="' + (k === state.c360) + '">' + l + "</button>").join("") + '</div><div id="c3-body"></div><div class="c3-bar">' + (tel ? '<a class="c3-a" href="tel:' + esc(tel.replace(/\s/g, "")) + '"><svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2"/></svg>Appeler</a>' : "") + '<button type="button" class="c3-a" id="c3-msg"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H8l-4 4z"/></svg>Message</button><button type="button" class="c3-a" id="add-dv"><svg viewBox="0 0 24 24"><path d="M14 2.5H6.5A2 2 0 004.5 4.5v15a2 2 0 002 2h11a2 2 0 002-2V8z"/><path d="M14 2.5V8h5.5"/></svg>Devis</button><button type="button" class="c3-a p" id="c-rdvmode"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Mode RDV</button></div>');
  const body = $("#c3-body");
  const paint = () => {
    const k = state.c360;
    let h = "";
    if (k === "resume") {
      const gifts = giftItems(c).filter((g) => g.days <= leadCadeau());
      const nextD = giftItems(c).sort((a, b) => a.days - b.days)[0];
      const dv = state.devis.filter((d) => d.clientId === c.id && (d.statut === "Envoyé" || d.statut === "En signature"));
      const ab = state.abonnements.filter((a) => a.clientId === c.id && a.statut !== "Résilié"), ap = state.applis.filter((a) => a.clientId === c.id && a.statut !== "Résiliée");
      h += gifts.map((g) => '<div class="alert ' + (g.done ? "info" : g.days <= 7 ? "" : "info") + '" style="margin-bottom:10px"><span class="ic">' + (g.done ? "Prêt" : "Cadeau") + '</span><span class="tx">' + esc(g.label) + "<small>" + (g.days === 0 ? "Aujourd'hui" : "Dans " + plural(g.days, "jour")) + (g.done ? " · cadeau prêt" : c.cadeaux ? " · Idées : " + esc(c.cadeaux) : "") + '</small></span><button class="ghost" type="button" data-gift="' + g.flag + '" data-d="' + g.d + '">' + (g.done ? "Annuler" : "Cadeau prêt") + "</button></div>").join("");
      const facts = [];
      if (tel) facts.push(["Téléphone", '<span class="sel">' + esc(tel) + "</span>"]);
      if (mail) facts.push(["Email", '<span class="sel">' + esc(c.email) + "</span>"]);
      if (c.adresse) facts.push(["Adresse", esc(c.adresse)]);
      if (sg[0]) facts.push(["Dernière presta", esc(formuleName(sg[0])) + " · " + fdate(sg[0].date)]);
      if (nextD) facts.push(["Prochaine date", esc(nextD.label.replace(" de " + c.nom, "")) + " · " + fday(nextD.d)]);
      if (c.allergies) facts.push(["Allergies", esc(c.allergies)]);
      if (c.budget) facts.push(["Budget", esc(c.budget)]);
      h += '<div class="c3-facts">' + facts.map((f) => '<div class="ox-k"><span>' + f[0] + "</span><b>" + f[1] + "</b></div>").join("") + "</div>";
      if (dv.length || ab.length || ap.length) h += "<h2>En cours</h2>" + '<div class="list">' + dv.map((d) => '<button class="item" type="button" data-dvo="' + esc(d.id) + '"><span class="t">Devis ' + esc(d.numero) + '</span><span class="a">' + eur(d.total) + '</span><span class="m">' + esc(d.statut) + " · " + fdate(d.dateDevis) + '</span><span class="b"><span class="pill ' + (DV_CLASS[d.statut] || "") + '">' + esc(d.statut) + "</span></span></button>").join("") + ab.map((a) => '<button class="item" type="button" data-oxab="' + esc(a.id) + '"><span class="t">Abonnement ' + esc(a.formule) + '</span><span class="a">' + eur(oxAbMensuel(a)) + ' / mois</span><span class="m">' + (a.fin ? "Jusqu'au " + fdate(a.fin) : "") + '</span><span class="b"><span class="pill ' + (OX_ST_CLASS[a.statut] || "") + '">' + esc(a.statut) + "</span></span></button>").join("") + ap.map((a) => '<button class="item" type="button" data-oxap="' + esc(a.id) + '"><span class="t">Appli ' + esc(a.nom) + '</span><span class="a">' + (N(a.abonnement) ? eur(a.abonnement) + " / mois" : "") + '</span><span class="m">' + esc(a.url || "") + '</span><span class="b"><span class="pill ' + (OX_ST_CLASS[a.statut] || "") + '">' + esc(a.statut) + "</span></span></button>").join("") + "</div>";
      h += '<div class="c3-row"><button class="ghost" type="button" id="edit-c">Modifier la fiche</button><button class="primary" type="button" id="add-p">Nouvelle presta</button></div>';
    }
    if (k === "histo") {
      h += ps.length ? '<div class="list">' + ps.map((p) => '<button class="item" type="button" data-presta="' + esc(p.id) + '"><span class="t">' + esc(formuleName(p)) + '</span><span class="a">' + eur(p.montant) + '</span><span class="m">' + fdate(p.date) + (N(p.note) ? " · " + p.note + " / 5" : "") + '</span><span class="b">' + pill(p.statut) + "</span></button>").join("") + "</div>" : '<p class="hint">Aucune presta pour ce client.</p>';
      h += mailHistory({ clientId: c.id });
      h += '<div class="c3-row"><button class="ghost" type="button" id="c-ech">Noter un échange</button>' + (c.email ? '<button class="ghost" type="button" id="c-mail-btn">Envoyer un email</button>' : "") + "</div>";
    }
    if (k === "prefs") {
      const rows = [["Allergies et régime", c.allergies], ["Aime", c.aime], ["À éviter", c.evite], ["Budget habituel", c.budget], ["Lieux préférés", c.lieux], ["Style", c.style], ["Salariés", c.effectif ? c.effectif + (oxTier(c.effectif) ? " · formule conseillée : " + oxTier(c.effectif) : "") : ""], ["Idées cadeaux", c.cadeaux], ["Notes", c.notes]].filter((r) => r[1]);
      const dates = giftItems(c).sort((a, b) => a.days - b.days);
      const vecu = [...new Set(oxLastSigned(c.id).map((p) => formuleName(p)))];
      h += rows.length || dates.length || vecu.length ? '<div class="c3-facts">' + rows.map((r) => '<div class="ox-k"><span>' + esc(r[0]) + "</span><b>" + esc(String(r[1])) + "</b></div>").join("") + dates.map((g) => '<div class="ox-k"><span>' + esc(g.label.replace(" de " + c.nom, "")) + "</span><b>" + fday(g.d) + "</b></div>").join("") + (vecu.length ? '<div class="ox-k"><span>Déjà vécu</span><b>' + esc(vecu.join(", ")) + "</b></div>" : "") + "</div>" : '<div class="empty"><p class="q">Rien de noté pour l\'instant</p><p>Ses goûts, son budget et ses dates clés te feront gagner du temps à chaque proposition.</p></div>';
      h += '<div class="c3-row"><button class="primary" type="button" id="edit-c">Compléter ses préférences</button></div>';
    }
    if (k === "docs") {
      const dv = state.devis.filter((d) => d.clientId === c.id).sort((a, b) => (b.dateDevis || "").localeCompare(a.dateDevis || ""));
      const fa = ps.filter((p) => p.facture), cr = ps.filter((p) => p.carnet);
      const sec = (t, inner) => (inner ? "<h2>" + t + '</h2><div class="list">' + inner + "</div>" : "");
      const any = dv.length || fa.length || cr.length;
      h += sec("Devis", dv.map((d) => '<button class="item" type="button" data-dvo="' + esc(d.id) + '"><span class="t">' + esc(d.numero) + '</span><span class="a">' + eur(d.total) + '</span><span class="m">' + fdate(d.dateDevis) + '</span><span class="b"><span class="pill ' + (DV_CLASS[d.statut] || "") + '">' + esc(d.statut) + "</span></span></button>").join(""));
      h += sec("Factures", fa.map((p) => '<button class="item" type="button" data-presta="' + esc(p.id) + '"><span class="t">Facture ' + esc(p.facture) + '</span><span class="a">' + eur(p.montant) + '</span><span class="m">' + esc(formuleName(p)) + " · " + fdate(p.paiementDate || p.date) + "</span><span></span></button>").join(""));
      h += sec("Carnets de route", cr.map((p) => '<button class="item" type="button" data-c3cr="' + esc(p.id) + '"><span class="t">' + esc((p.carnet && p.carnet.titre) || formuleName(p)) + '</span><span class="a"></span><span class="m">' + fdate(p.date) + "</span><span></span></button>").join(""));
      if (!any) h += '<div class="empty"><p class="q">Aucun document</p><p>Ses devis, factures et carnets de route apparaîtront ici.</p></div>';
      h += '<div class="c3-row"><button class="primary" type="button" id="add-dv2">Nouveau devis</button></div>';
    }
    body.innerHTML = h;
    bindOpeners(body);
    body.querySelectorAll("[data-oxab]").forEach((b) => b.addEventListener("click", () => abForm(state.abonnements.find((x) => x.id === b.dataset.oxab))));
    body.querySelectorAll("[data-oxap]").forEach((b) => b.addEventListener("click", () => apForm(state.applis.find((x) => x.id === b.dataset.oxap))));
    body.querySelectorAll("[data-c3cr]").forEach((b) => b.addEventListener("click", () => carnetForm(state.prestas.find((x) => x.id === b.dataset.c3cr))));
    body.querySelectorAll("[data-gift]").forEach((b) => b.addEventListener("click", async () => {
      const f = b.dataset.gift, val = c[f] === b.dataset.d ? "" : b.dataset.d;
      try {
        await base.collection("clients").doc(c.id).update({ [f]: val });
        c[f] = val;
        paint();
        toast(val ? "Cadeau noté comme prêt" : "Rappel cadeau réactivé");
      } catch (e) {
        toast(errMsg(e));
      }
    }));
    const on = (id, fn) => {
      const el = body.querySelector("#" + id);
      if (el) el.addEventListener("click", fn);
    };
    on("edit-c", () => clientForm(c));
    on("add-p", () => prestaForm(null, c.id));
    on("add-dv2", () => devisEditor(null, null, null, c.id));
    on("c-ech", () => echangeForm({ clientId: c.id, nom: c.nom, tel: c.tel, email: c.email, back: () => clientSheet(state.clients.find((x) => x.id === c.id) || c) }));
    on("c-mail-btn", () => mailComposer({ kind: "client", to: c.email, nom: c.nom, clientId: c.id, back: () => clientSheet(state.clients.find((x) => x.id === c.id) || c) }));
  };
  paint();
  $("#sheet-body").querySelectorAll("[data-c3]").forEach((b) => b.addEventListener("click", () => {
    state.c360 = b.dataset.c3;
    $("#sheet-body").querySelectorAll("[data-c3]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    paint();
  }));
  $("#add-dv").addEventListener("click", () => devisEditor(null, null, null, c.id));
  $("#c-rdvmode").addEventListener("click", () => oxRdvMode({ c }));
  $("#c3-msg").addEventListener("click", () => {
    if (mail && !tel) return mailComposer({ kind: "client", to: c.email, nom: c.nom, clientId: c.id, back: () => clientSheet(state.clients.find((x) => x.id === c.id) || c) });
    oxSend({ c, titre: "Message à " + c.nom, objet: "", corps: bonjour(c) + "\n\n" });
  });
}
