// ----- Onglet Clients : rangés par profil -----
state.cprof = "Tous";
function cpMeta(c) {
  const p = cpProfil(c);
  const x = {
    "Entreprise": [c.effectif ? c.effectif + " salariés" : "", c.effectif && oxTier(c.effectif) ? oxTier(c.effectif) + " conseillée" : "", c.secteur],
    "Commune": [c.population ? c.population + " habitants" : "", c.voteBudget ? "budget voté en " + String(c.voteBudget).toLowerCase() : ""],
    "Club": [c.sport, c.licencies ? c.licencies + " licenciés" : ""],
    "Voyage": [c.destinations, c.periode],
    "Appli": [c.appliBesoin],
    "Expérience": [c.aime ? String(c.aime).split(/[,;\n]/)[0] : ""]
  }[p] || [];
  return [...x, c.ville].filter(Boolean).join(" · ");
}
function renderClients(v) {
  const q = rfNorm(state.csearch.trim());
  const stats = {};
  state.prestas.forEach((p) => {
    const s = stats[p.clientId] || (stats[p.clientId] = { ca: 0, n: 0, last: "" });
    if (SIGNE.includes(p.statut)) s.ca += N(p.montant);
    s.n++;
    if ((p.date || "") > s.last) s.last = p.date;
  });
  const t = iso();
  const all = state.clients.filter((c) => !q || rfNorm([c.nom, c.ville, c.type, c.email, c.tel, c.source, c.contact, c.sport, c.secteur, c.destinations].join(" ")).includes(q));
  const counts = {};
  all.forEach((c) => (counts[cpProfil(c)] = (counts[cpProfil(c)] || 0) + 1));
  if (state.cprof !== "Tous" && !counts[state.cprof]) state.cprof = "Tous";
  const sleeping = state.clients.filter((c) => {
    const s = stats[c.id];
    return s && s.ca > 0 && s.last && daysBetween(s.last, t) > 180;
  }).length;
  const row = (c) => {
    const s = stats[c.id] || { ca: 0, n: 0, last: "" };
    const z = s.ca > 0 && s.last && daysBetween(s.last, t) > 180;
    return '<button class="item" type="button" data-client="' + esc(c.id) + '"><span class="t">' + esc(c.nom) + '</span><span class="a">' + eur(s.ca) + '</span><span class="m">' + esc(cpMeta(c) || CP_LBL[cpProfil(c)]) + '</span><span class="b m ' + (z ? "late" : "") + '">' + plural(s.n, "presta") + (s.last ? " · " + fdate(s.last) : "") + "</span></button>";
  };
  const byName = (a, b) => (a.nom || "").localeCompare(b.nom || "", "fr");
  const profs = CP_PROFILS.map((p) => p[0]).filter((p) => counts[p]);
  let body = "";
  if (!state.clients.length) body = '<div class="empty"><p class="q">Aucun client pour l\'instant</p><p>Ajoute ton premier client : choisis son profil et la fiche s\'adapte.</p><button class="ghost" type="button" id="new-c">Nouveau client</button></div>';
  else if (!all.length) body = '<p class="hint">Aucun client ne correspond à ta recherche.</p>';
  else if (state.cprof === "Tous") body = profs.map((p) => {
    const l = all.filter((c) => cpProfil(c) === p).sort(byName);
    const ca = l.reduce((s, c) => s + ((stats[c.id] || {}).ca || 0), 0);
    return '<section class="cl-grp"><div class="cl-h"><span class="cl-ic"><svg viewBox="0 0 24 24">' + CP_PROFILS.find((x) => x[0] === p)[2] + "</svg></span><h2>" + esc(CP_LBL[p]) + " · " + l.length + '</h2><span class="cl-ca">' + eur(ca) + '</span></div><div class="list">' + l.map(row).join("") + "</div></section>";
  }).join("");
  else body = '<div class="list">' + all.filter((c) => cpProfil(c) === state.cprof).sort(byName).map(row).join("") + "</div>";
  v.innerHTML = '<div class="head"><div><h1>Clients</h1><p class="sub">' + plural(state.clients.length, "client") + (sleeping ? " · " + sleeping + " sans presta depuis 6 mois, à relancer" : "") + '</p></div></div><div class="tools"><input class="search" id="c-search" data-keep type="search" placeholder="Rechercher un nom, une ville, un sport, un secteur…" value="' + esc(state.csearch) + '" aria-label="Rechercher un client"></div>' + (state.clients.length ? '<div class="tools cl-chips"><button type="button" class="chip" data-cprof="Tous" aria-pressed="' + (state.cprof === "Tous") + '">Tous · ' + all.length + "</button>" + profs.map((p) => '<button type="button" class="chip" data-cprof="' + esc(p) + '" aria-pressed="' + (state.cprof === p) + '">' + esc(p) + " · " + counts[p] + "</button>").join("") + "</div>" : "") + body;
  const s = $("#c-search");
  if (s) s.addEventListener("input", (e) => {
    state.csearch = e.target.value;
    render();
  });
  v.querySelectorAll("[data-cprof]").forEach((b) => b.addEventListener("click", () => {
    state.cprof = b.dataset.cprof;
    render();
  }));
  const nc = $("#new-c");
  if (nc) nc.addEventListener("click", () => clientForm());
  bindOpeners(v);
}
