// ----- La Carte : offres par public, descriptions, contenu et comparatif -----
SUBL.tarifs = "La Carte";
const LC_GROUPES = ["Particuliers", "Voyages", "Entreprises", "Communes", "Clubs", "Options"];
const LC_INTRO = {
  Particuliers: "Des expériences à vivre, à offrir ou à partager. Les prix sont mes honoraires : les prestations réservées pour vous sont réglées en plus.",
  Voyages: "Des voyages préparés de A à Z. Mes honoraires seuls : le voyage est réglé directement aux prestataires.",
  Entreprises: "Des abonnements pour prendre soin de vos équipes, avec un engagement de 12 mois. Sans engagement, comptez environ 15 % de plus. Les achats sont refacturés au prix coûtant.",
  Communes: "La convention cadre est offerte, puis chaque mission est forfaitaire. Le pack annuel organise toute l'année en une fois.",
  Clubs: "Des packs à l'année, payés chaque mois sur une saison. Une prestation en plus du pack est facturée à part.",
  Options: "À ajouter à une formule."
};
const LC_FACT = ["Forfait", "Par mois", "Par an", "Par jour"];
state.lcg = "";
function lcGroupe(f) {
  if (f.groupe && LC_GROUPES.includes(f.groupe)) return f.groupe;
  if (f.univers === "Voyages") return "Voyages";
  if (f.univers === "Options") return "Options";
  if (f.sousPartie === "Professionnels") return "Entreprises";
  if (f.sousPartie === "Communes et clubs") return "Communes";
  return "Particuliers";
}
function priceLabel(f) {
  if (f.offert) return "Offerte";
  const n = N(f.prix);
  if (!n) return "Sur devis";
  return (f.des ? "dès " : "") + eur(n) + ({ "Par mois": " / mois", "Par an": " / an", "Par jour": " / jour" }[f.facturation] || "");
}
const lcSplit = (s) => {
  const i = String(s).indexOf(" : ");
  return i > 0 ? [s.slice(0, i).trim(), s.slice(i + 3).trim()] : [String(s).trim(), ""];
};
function renderTarifs(v) {
  const use = {}, ca = {};
  state.prestas.forEach((p) => {
    if (SIGNE.includes(p.statut) && p.formuleId) {
      use[p.formuleId] = (use[p.formuleId] || 0) + 1;
      ca[p.formuleId] = (ca[p.formuleId] || 0) + N(p.montant);
    }
  });
  const ord = (a, b) => (a.ordre != null ? a.ordre : 99) - (b.ordre != null ? b.ordre : 99) || N(a.prix) - N(b.prix);
  const act = state.formules.filter((f) => f.actif !== false), off = state.formules.filter((f) => f.actif === false);
  const groups = LC_GROUPES.filter((g) => act.some((f) => lcGroupe(f) === g));
  if (!groups.includes(state.lcg)) state.lcg = groups[0] || "Particuliers";
  const g = state.lcg, list = act.filter((f) => lcGroupe(f) === g).sort(ord);
  const tiers = list.filter((f) => (f.inclus || []).length >= 3);
  const others = list.filter((f) => !tiers.includes(f));
  const card = (f, big) => {
    const inc = (f.inclus || []).map(lcSplit);
    return '<button type="button" class="lc-card' + (f.badge ? " hot" : "") + (big ? "" : " sm") + '" data-f="' + esc(f.id) + '">' + (f.badge ? '<span class="lc-badge">' + esc(f.badge) + "</span>" : "") + '<span class="lc-nm">' + esc(f.nom) + '</span><span class="lc-px">' + priceLabel(f) + "</span>" + (N(f.prixSans) ? '<span class="lc-sans">' + eur(f.prixSans) + " sans engagement</span>" : "") + (f.note ? '<span class="lc-note">' + esc(f.note) + "</span>" : "") + (f.description ? '<span class="lc-ds">' + esc(f.description) + "</span>" : "") + (big && inc.length ? '<ul class="lc-inc">' + inc.map(([k, val]) => "<li><i>✓</i><span>" + esc(k) + (val ? " : <b>" + esc(val) + "</b>" : "") + "</span></li>").join("") + "</ul>" : "") + '<span class="lc-ft">' + plural(use[f.id] || 0, "vente") + (ca[f.id] ? " · " + eur(ca[f.id]) : "") + "</span></button>";
  };
  let comp = "";
  if (tiers.length >= 2) {
    const keys = [];
    tiers.forEach((f) => (f.inclus || []).forEach((s) => {
      const k = lcSplit(s)[0];
      if (!keys.includes(k)) keys.push(k);
    }));
    const cell = (f, k) => {
      const hit = (f.inclus || []).map(lcSplit).find((x) => x[0] === k);
      return !hit ? '<td class="no">✕</td>' : hit[1] ? "<td>" + esc(hit[1]) + "</td>" : '<td class="ok">✓</td>';
    };
    comp = '<section class="sk-card lc-comp-w"><div class="hd"><h3>Comparatif</h3><span class="hint">' + plural(tiers.length, "formule") + '</span></div><div class="bd"><div class="lc-comp"><table><thead><tr><th></th>' + tiers.map((f) => '<th class="' + (f.badge ? "hot" : "") + '">' + (f.badge ? '<span class="lc-badge">' + esc(f.badge) + "</span>" : "") + "<b>" + esc(f.nom) + "</b><small>" + priceLabel(f) + "</small></th>").join("") + "</tr></thead><tbody>" + keys.map((k) => "<tr><th>" + esc(k) + "</th>" + tiers.map((f) => cell(f, k)).join("") + "</tr>").join("") + "</tbody></table></div></div></section>";
  }
  v.innerHTML = '<div class="head"><div><h1>La Carte</h1><p class="sub">Tes offres, leurs prix, ce qu\'elles contiennent et leur comparatif. Touche une offre pour la modifier.</p></div><button class="ghost" type="button" id="new-f">Nouvelle offre</button></div><div class="tools lc-tabs">' + groups.map((x) => '<button type="button" class="chip" aria-pressed="' + (x === g) + '" data-lcg="' + esc(x) + '">' + esc(x) + " · " + act.filter((f) => lcGroupe(f) === x).length + "</button>").join("") + "</div>" + (LC_INTRO[g] ? '<p class="lc-intro">' + esc(LC_INTRO[g]) + "</p>" : "") + (tiers.length ? '<div class="lc-grid">' + tiers.map((f) => card(f, true)).join("") + "</div>" : "") + comp + (others.length ? (tiers.length ? "<h2>" + (g === "Clubs" ? "En plus du pack" : g === "Entreprises" ? "Options et prestations ponctuelles" : "Autres prestations") + "</h2>" : "") + '<div class="lc-grid">' + others.map((f) => card(f, !tiers.length)).join("") + "</div>" : "") + (off.length ? '<details class="lc-off"><summary>Offres archivées · ' + off.length + '</summary><div class="lc-grid">' + off.map((f) => card(f, false)).join("") + "</div></details>" : "") + (!state.formules.length ? '<div class="empty"><p class="q">Aucune offre</p><p>Ajoute ta première offre avec le bouton ci dessus.</p></div>' : "");
  $("#new-f").addEventListener("click", () => formuleForm({ groupe: g }));
  v.querySelectorAll("[data-lcg]").forEach((b) => b.addEventListener("click", () => {
    state.lcg = b.dataset.lcg;
    render();
  }));
  v.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => formuleForm(state.formules.find((f) => f.id === b.dataset.f))));
}
function formuleForm(f) {
  f = f || {};
  const g = lcGroupe(f);
  openSheet(head(f.id ? f.nom : "Nouvelle offre") + '<form id="f-formule" novalidate><div class="row2"><label>Nom<input id="lf-nom" value="' + esc(f.nom) + '" autocomplete="off"></label><label>Public<select id="lf-g">' + opts(LC_GROUPES, g) + '</select></label></div><div class="row2"><label>Prix (€)<input id="lf-prix" type="number" min="0" step="1" inputmode="numeric" value="' + esc(f.prix != null ? f.prix : "") + '"></label><label>Facturation<select id="lf-fact">' + opts(LC_FACT, f.facturation || "Forfait") + '</select></label></div><div class="row2"><label>Prix sans engagement (€)<input id="lf-sans" type="number" min="0" step="1" inputmode="numeric" value="' + esc(N(f.prixSans) || "") + '" placeholder="Facultatif"></label><label>Badge<input id="lf-badge" value="' + esc(f.badge) + '" placeholder="Recommandé, Le plus simple…"></label></div><div class="checks"><label class="check"><input id="lf-des" type="checkbox" ' + (f.des ? "checked" : "") + '> Prix de départ (affiche « dès »)</label><label class="check"><input id="lf-off" type="checkbox" ' + (f.offert ? "checked" : "") + '> Offerte</label><label class="check"><input id="lf-act" type="checkbox" ' + (f.actif === false ? "" : "checked") + '> Active</label></div><label>Petite note sous le prix<input id="lf-note" value="' + esc(f.note) + '" placeholder="Engagement 12 mois, achats refacturés…"></label><label>Description<textarea id="lf-desc" placeholder="Ce que vit le client, en deux phrases">' + esc(f.description) + '</textarea></label><label>Ce qui est inclus<textarea id="lf-inc" style="min-height:150px" placeholder="Une ligne par élément.&#10;Pour une valeur dans le comparatif : Présence sur site : 1 par mois">' + esc((f.inclus || []).join("\n")) + '</textarea></label><p class="hint">Les offres d\'un même public qui ont au moins trois éléments inclus apparaissent dans le comparatif. Écris le même libellé d\'une offre à l\'autre pour qu\'ils se retrouvent sur la même ligne.</p><label>Ordre d\'affichage<input id="lf-ord" type="number" min="1" value="' + esc(f.ordre != null ? f.ordre : 99) + '"></label><div class="actions">' + (f.id ? '<button class="danger" type="button" id="del-btn">Supprimer</button>' : "<span></span>") + '<button class="primary" type="submit">Enregistrer</button></div></form>');
  $("#f-formule").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!formCheck($("#f-formule"), [need(!!$("#lf-nom").value.trim(), "#lf-nom", "le nom de l'offre")])) return;
    const gg = $("#lf-g").value;
    const [univers, sousPartie] = { Particuliers: ["Expériences", "Particuliers"], Voyages: ["Voyages", "Aucune"], Entreprises: ["Expériences", "Professionnels"], Communes: ["Expériences", "Communes et clubs"], Clubs: ["Expériences", "Communes et clubs"], Options: ["Options", "Aucune"] }[gg];
    const data = { ...oxKeep(f), nom: $("#lf-nom").value.trim(), groupe: gg, univers, sousPartie, prix: N($("#lf-prix").value), facturation: $("#lf-fact").value, prixSans: N($("#lf-sans").value), badge: $("#lf-badge").value.trim(), des: $("#lf-des").checked, offert: $("#lf-off").checked, actif: $("#lf-act").checked, note: $("#lf-note").value.trim(), description: $("#lf-desc").value.trim(), inclus: $("#lf-inc").value.split("\n").map((x) => x.trim()).filter(Boolean), ordre: N($("#lf-ord").value) || 99 };
    state.lcg = gg;
    save("formules", f.id, data, f.id ? "Offre mise à jour" : "Offre ajoutée");
  });
  if (f.id) bindDelete("formules", f.id, "Offre");
}
