// ----- Tarifs : Expériences rangées par public (particuliers, entreprises, communes et clubs) -----
function renderTarifs(v) {
  const use = {}, ca = {};
  state.prestas.forEach((p) => {
    if (SIGNE.includes(p.statut) && p.formuleId) {
      use[p.formuleId] = (use[p.formuleId] || 0) + 1;
      ca[p.formuleId] = (ca[p.formuleId] || 0) + N(p.montant);
    }
  });
  const totalUse = Object.values(use).reduce((a, b) => a + b, 0);
  const ord = (a, b) => (a.ordre != null ? a.ordre : 99) - (b.ordre != null ? b.ordre : 99) || N(a.prix) - N(b.prix);
  const cardF = (f) => '<button class="fcard ' + (f.actif === false ? "off" : "") + '" type="button" data-f="' + esc(f.id) + '"><div class="top2"><span class="nm">' + esc(f.nom) + '</span><span class="px">' + priceLabel(f) + "</span></div>" + (f.description ? '<span class="ds">' + esc(f.description) + "</span>" : "") + '<div class="ft"><span>' + esc(f.actif === false ? "Archivée" : f.univers === "Options" ? "Option" : f.facturation === "Par mois" ? "Abonnement" : "Formule") + '</span><span class="num">' + plural(use[f.id] || 0, "vente") + (totalUse ? " · " + pct((use[f.id] || 0) / totalUse) : "") + (ca[f.id] ? " · " + eur(ca[f.id]) : "") + "</span></div></button>";
  const sect = (title, hint, list) => (list.length ? '<section class="group"><h2>' + title + (hint ? ' <span style="text-transform:none;letter-spacing:0;font-weight:400">· ' + hint + "</span>" : "") + '</h2><div class="fgrid">' + list.sort(ord).map(cardF).join("") + "</div></section>" : "");
  const F = state.formules;
  const exp = F.filter((f) => (f.univers || "Autre") === "Expériences");
  const SP = [["Particuliers", "Only One Expériences · Particuliers", ""], ["Professionnels", "Only One Expériences · Entreprises", "en annuel, 2 mois offerts"], ["Communes et clubs", "Only One Expériences · Communes et clubs", "convention cadre offerte, missions sur devis"]];
  let html = SP.map(([sp, t, h]) => sect(t, h, exp.filter((f) => (f.sousPartie || "Particuliers") === sp))).join("");
  html += sect("Only One Expériences · Autres", "", exp.filter((f) => !SP.some((x) => x[0] === (f.sousPartie || "Particuliers"))));
  const others = [...UNIVERS.filter((u) => u !== "Expériences"), ...new Set(F.map((f) => f.univers || "Autre").filter((u) => !UNIVERS.includes(u)))];
  html += others.map((u) => sect(u === "Options" ? "Options et accompagnement" : "Only One " + esc(u), u === "Options" ? "à ajouter à une formule" : "", F.filter((f) => (f.univers || "Autre") === u))).join("");
  v.innerHTML = '<div class="head"><div><h1>Tarifs</h1><p class="sub">Ton catalogue par public. Touche une formule pour la modifier ou l\'archiver.</p></div><button class="ghost" type="button" id="new-f">Nouvelle formule</button></div>' + (F.length ? html : '<div class="empty"><p class="q">Catalogue vide</p><p>Ajoute tes formules avec leur prix.</p></div>');
  $("#new-f").addEventListener("click", () => formuleForm());
  v.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => formuleForm(state.formules.find((f) => f.id === b.dataset.f))));
}
