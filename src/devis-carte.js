// ----- Devis reliés à La Carte : contenu détaillé, note et comparatif en page 2 -----
function lineFrom(f, p) {
  if (f) {
    const mois = f.facturation === "Par mois";
    return { formuleId: f.id, libelle: "Only One " + (f.groupe && f.groupe !== "Options" ? f.groupe : f.univers || "") + " · " + f.nom + (mois ? " · abonnement" : ""), description: f.description || "", inclus: (f.inclus || []).slice(), note: f.note || "", prixSans: N(f.prixSans), facturation: f.facturation || "", qte: p ? 1 : mois ? 12 : 1, pu: p ? N(p.montant) : N(f.prix) };
  }
  return { formuleId: "", libelle: (p == null ? void 0 : p.formuleNom) || "", description: "", inclus: [], note: "", prixSans: 0, facturation: "", qte: 1, pu: p ? N(p.montant) : 0 };
}
function dvExtra(l) {
  const inc = (l.inclus || []).filter(Boolean);
  const unit = { "Par mois": "mois", "Par an": "an", "Par jour": "jour" }[l.facturation];
  let h = "";
  if (inc.length) h += '<ul class="dvd-inc">' + inc.map((s) => "<li><i>✓</i>" + esc(s) + "</li>").join("") + "</ul>";
  const lines = [];
  if (unit) lines.push(eur(l.pu) + " par " + unit + (N(l.qte) > 1 ? " × " + String(N(l.qte)).replace(".", ",") + " " + (unit === "mois" ? "mois" : unit + "s") : ""));
  if (N(l.prixSans)) lines.push("Sans engagement : " + eur(l.prixSans) + (unit ? " par " + unit : ""));
  if (l.note) lines.push(l.note);
  if (lines.length) h += '<div class="dvd-ln">' + lines.map(esc).join(" · ") + "</div>";
  return h;
}
function dvLineFields(l, i) {
  return '<div class="row2"><label>Ce qui est inclus<textarea class="l-i" id="li-' + i + '" style="min-height:70px" placeholder="Une ligne par élément">' + esc((l.inclus || []).join("\n")) + '</textarea></label><label>Note<textarea class="l-n" id="ln-' + i + '" style="min-height:70px" placeholder="Engagement, achats refacturés…">' + esc(l.note || "") + '</textarea></label></div><input type="hidden" class="l-meta" value="' + esc(JSON.stringify({ prixSans: N(l.prixSans), facturation: l.facturation || "" })) + '">';
}
function dvLineRead(el) {
  let meta = {};
  try {
    meta = JSON.parse(el.querySelector(".l-meta").value || "{}");
  } catch (e) {
  }
  return { inclus: (el.querySelector(".l-i") ? el.querySelector(".l-i").value : "").split("\n").map((x) => x.trim()).filter(Boolean), note: el.querySelector(".l-n") ? el.querySelector(".l-n").value.trim() : "", prixSans: N(meta.prixSans), facturation: meta.facturation || "" };
}
function dvLineFill(box, l) {
  if (box.querySelector(".l-i")) box.querySelector(".l-i").value = (l.inclus || []).join("\n");
  if (box.querySelector(".l-n")) box.querySelector(".l-n").value = l.note || "";
  if (box.querySelector(".l-meta")) box.querySelector(".l-meta").value = JSON.stringify({ prixSans: N(l.prixSans), facturation: l.facturation || "" });
  if (box.querySelector(".l-q")) box.querySelector(".l-q").value = l.qte;
}
function dvCompData(d) {
  for (const l of d.lignes || []) {
    const f = state.formules.find((x) => x.id === l.formuleId);
    if (!f) continue;
    const g = lcGroupe(f);
    const tiers = state.formules.filter((x) => x.actif !== false && lcGroupe(x) === g && (x.inclus || []).length >= 3).sort((a, b) => (a.ordre != null ? a.ordre : 99) - (b.ordre != null ? b.ordre : 99));
    if (tiers.length >= 2 && tiers.some((x) => x.id === f.id)) return { g, tiers, chosen: f.id };
  }
  return null;
}
function dvCompField(d) {
  const data = dvCompData(d);
  if (d.comparatif === undefined) d.comparatif = !!(data && (data.g === "Entreprises" || data.g === "Clubs"));
  return '<label class="check"><input type="checkbox" id="dv-comp" ' + (d.comparatif ? "checked" : "") + "> Ajouter le comparatif des formules en page 2</label><p class=\"hint\" style=\"margin-top:-6px\">Il apparaît quand le devis contient une formule de La Carte qui a un comparatif (entreprises, clubs, particuliers, voyages).</p>";
}
function dvCompPage(d, data) {
  const r = R(), keys = [];
  data.tiers.forEach((f) => (f.inclus || []).forEach((s) => {
    const k = lcSplit(s)[0];
    if (!keys.includes(k)) keys.push(k);
  }));
  const ch = data.tiers.find((f) => f.id === data.chosen);
  const cell = (f, k) => {
    const hit = (f.inclus || []).map(lcSplit).find((x) => x[0] === k), on = f.id === data.chosen ? ' class="on"' : "";
    return !hit ? "<td" + (on ? ' class="on no"' : ' class="no"') + ">✕</td>" : hit[1] ? "<td" + on + ">" + esc(hit[1]) + "</td>" : "<td" + (on ? ' class="on ok"' : ' class="ok"') + ">✓</td>";
  };
  return '<div class="dvd dvd-cmp"><div class="dvd-top"><div><div class="dvd-brand">' + esc((r.entreprise || "Only One").toUpperCase()) + '</div><div class="dvd-tag">Vivez. Je m\'occupe du reste.</div></div><div class="dvd-title"><div class="dvd-h">Comparatif</div><div>Annexe au devis N° ' + esc(d.numero || "") + "</div></div></div>" + '<p class="dvd-cmp-in">Votre choix : <b>' + esc(ch ? ch.nom : "") + "</b>. Voici ce que comprend chaque formule, pour comparer en un coup d'œil et choisir ce qui vous ressemble.</p>" + '<table class="dvd-cmp-t"><thead><tr><th></th>' + data.tiers.map((f) => "<th" + (f.id === data.chosen ? ' class="on"' : "") + ">" + (f.id === data.chosen ? '<span class="tag">Votre choix</span>' : f.badge ? '<span class="tag soft">' + esc(f.badge) + "</span>" : "") + "<b>" + esc(f.nom) + "</b><small>" + priceLabel(f) + "</small>" + (N(f.prixSans) ? "<em>" + eur(f.prixSans) + " sans engagement</em>" : "") + "</th>").join("") + "</tr></thead><tbody>" + keys.map((k) => "<tr><th>" + esc(k) + "</th>" + data.tiers.map((f) => cell(f, k)).join("") + "</tr>").join("") + "</tbody></table>" + (LC_INTRO[data.g] ? '<p class="dvd-note">' + esc(LC_INTRO[data.g]) + "</p>" : "") + '<div class="dvd-foot" style="margin-top:auto">' + esc(r.entreprise) + " · " + esc(r.dirigeant) + " EI · SIRET " + esc(r.siret) + (r.site ? " · " + esc(r.site) : "") + "</div></div>";
}
function dvPages(d) {
  const p = [devisDocP1(d)];
  const data = d.comparatif ? dvCompData(d) : null;
  if (data) p.push(dvCompPage(d, data));
  return p;
}
function devisDoc(d) {
  const p = dvPages(d);
  return p.length === 1 ? p[0] : '<div class="dvd-pages">' + p.join("") + "</div>";
}
function dvPadPages(host) {
  const ps = host.querySelectorAll(".dvd-pages > .dvd");
  if (ps.length < 2) return;
  ps.forEach((x) => (x.style.marginTop = "0"));
  const H = 1123, h = ps[0].offsetHeight;
  ps[0].style.minHeight = Math.ceil(h / H) * H + "px";
}
// ----- Choisir une offre pour un nouveau devis -----
function dvPicker() {
  if (!ready) return;
  const act = state.formules.filter((f) => f.actif !== false);
  const groups = LC_GROUPES.filter((g) => act.some((f) => lcGroupe(f) === g));
  let g = state.lcg && groups.includes(state.lcg) ? state.lcg : groups[0];
  const paint = () => {
    const list = act.filter((f) => lcGroupe(f) === g).sort((a, b) => (a.ordre != null ? a.ordre : 99) - (b.ordre != null ? b.ordre : 99));
    $("#dvp-list").innerHTML = '<div class="list">' + list.map((f) => '<button class="item" type="button" data-dvp="' + esc(f.id) + '"><span class="t">' + esc(f.nom) + (f.badge ? ' <span class="lc-badge" style="margin-left:6px">' + esc(f.badge) + "</span>" : "") + '</span><span class="a">' + priceLabel(f) + '</span><span class="m">' + esc(f.description || "") + "</span><span></span></button>").join("") + "</div>";
    $("#sheet-body").querySelectorAll("[data-dvpg]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dvpg === g)));
    $("#dvp-list").querySelectorAll("[data-dvp]").forEach((b) => b.addEventListener("click", () => devisEditor(null, null, b.dataset.dvp)));
  };
  openSheet(head("Nouveau devis") + '<p class="sub" style="margin:-4px 0 12px">Choisis l\'offre de La Carte : tout son contenu se recopie dans le devis, modifiable avant l\'envoi.</p><div class="tools">' + groups.map((x) => '<button type="button" class="chip" data-dvpg="' + esc(x) + '">' + esc(x) + "</button>").join("") + '</div><div id="dvp-list" style="margin-top:12px"></div><div class="actions" style="margin-top:14px"><span></span><button class="ghost" type="button" id="dvp-free">Devis sur mesure, lignes libres</button></div>');
  $("#sheet-body").querySelectorAll("[data-dvpg]").forEach((b) => b.addEventListener("click", () => {
    g = b.dataset.dvpg;
    paint();
  }));
  $("#dvp-free").addEventListener("click", () => devisEditor());
  paint();
}
