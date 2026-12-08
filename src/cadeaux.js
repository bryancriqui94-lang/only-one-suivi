// ===== Cadeaux : cadeau de l'offre (étage 1) et cadeaux fidélité (étage 2), au choix sur chaque devis =====
const GIFT_IC = '<svg class="gi" viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 01-2 2H7a2 2 0 01-2-2v-7M7.5 8a2.5 2.5 0 010-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 010 5"/></svg>';
const CAD_E2 = [
  ["mystere", "Cadeau mystère", "Et une surprise que je garde secrète", 0],
  ["fidelite", "Fidélité (3e expérience)", "Pour votre 3e expérience, une surprise vous attend", 0],
  ["parrainage", "Parrainage", "Merci pour votre recommandation : une Parenthèse vous est offerte", 140],
  ["libre", "Autre cadeau", "", 0],
];
const cadF0 = (d) => state.formules.find((x) => x.id === ((d.lignes || []).find((l) => l.formuleId && (state.formules.find((f) => f.id === l.formuleId) || {}).cadeau) || {}).formuleId);

function dvCadeauField(d) {
  const c = d.cadeau || {}, et = c.etage || "", f = cadF0(d);
  const e2 = CAD_E2.map((x) => '<option value="' + x[0] + '"' + (c.type === x[0] ? " selected" : "") + ">" + x[1] + "</option>").join("");
  return '<fieldset class="cad-box"><legend>' + GIFT_IC + "Cadeau pour ce client</legend>" +
    '<div class="seg cad-seg">' + [["", "Aucun"], ["offre", "Cadeau de l'offre"], ["fidelite", "Fidélité"]].map((x) => '<label><input type="radio" name="dv-cadet" value="' + x[0] + '"' + (et === x[0] ? " checked" : "") + "><span>" + x[1] + "</span></label>").join("") + "</div>" +
    '<div class="cad-e2" ' + (et === "fidelite" ? "" : "hidden") + '><label>Type<select id="dv-cadtype">' + e2 + "</select></label></div>" +
    '<div class="cad-txt" ' + (et ? "" : "hidden") + '><div class="row2"><label>Ce qui est offert<input id="dv-cadtx" value="' + esc(c.texte || "") + '" autocomplete="off"></label><label>Valeur affichée (€)<input id="dv-cadv" type="number" min="0" step="any" value="' + esc(c.valeur || "") + '"></label></div>' +
    '<p class="hint" id="dv-cadhint">' + (et === "offre" && !f ? "Aucune offre de ce devis n'a de cadeau prévu : écris le cadeau ici, ou ajoute le sur La Carte." : "Apparaît sur le devis avec sa valeur. Le jour venu, l'appli te rappelle de le préparer.") + "</p></div></fieldset>";
}
function dvCadeauRead(d) {
  const r = document.querySelector('input[name="dv-cadet"]:checked'), et = r ? r.value : "";
  const prev = d.cadeau || {};
  const box = document.querySelector(".cad-box");
  if (!et) { d.cadeau = null; if (box) { box.querySelector(".cad-e2").hidden = true; box.querySelector(".cad-txt").hidden = true; } return; }
  let type = et === "offre" ? "offre" : ($("#dv-cadtype") || {}).value || "mystere";
  let texte = $("#dv-cadtx").value.trim(), valeur = N($("#dv-cadv").value);
  // Quand on change d'étage ou de type, on propose le texte et la valeur par défaut
  if (prev.etage !== et || prev.type !== type || !texte) {
    if (type === "offre") { const f = cadF0(d); texte = f ? f.cadeau : texte; valeur = f ? N(f.cadeauValeur) : valeur; }
    else { const x = CAD_E2.find((y) => y[0] === type); if (x && (x[2] || prev.type !== type)) { texte = x[2]; valeur = x[3]; } }
    $("#dv-cadtx").value = texte;
    $("#dv-cadv").value = valeur || "";
  }
  d.cadeau = { etage: et, type, texte, valeur, pret: prev.pret || "" };
  if (box) { box.querySelector(".cad-e2").hidden = et !== "fidelite"; box.querySelector(".cad-txt").hidden = false; }
  const h = $("#dv-cadhint");
  if (h) h.textContent = et === "offre" && !cadF0(d) ? "Aucune offre de ce devis n'a de cadeau prévu : écris le cadeau ici, ou ajoute le sur La Carte." : "Apparaît sur le devis avec sa valeur. Le jour venu, l'appli te rappelle de le préparer.";
}
function dvCadeauHtml(d) {
  const c = d.cadeau;
  if (!c || !c.etage || !c.texte) return "";
  const { tot } = dvTotal(d), v = N(c.valeur);
  return '<div class="dvd-gift"><div class="gl">' + GIFT_IC + '</div><div><div class="dvd-lab">Offert</div><div class="gt">' + esc(c.texte) + (v ? ' <span class="gv">valeur ' + eur(v) + "</span>" : "") + "</div>" +
    (v && tot ? '<div class="gs">Valeur totale de votre devis : ' + eur(tot + v) + ", vous réglez " + eur(tot) + ".</div>" : "") + "</div></div>";
}

// ---------- Étage 2 : rappels dans À traiter ----------
function cadTodayItems() {
  const t = iso(), A = [];
  // Cadeau à préparer avant la presta
  state.prestas.filter((p) => p.cadeau && p.cadeau.etage && !p.cadeau.pret && SIGNE.includes(p.statut) && p.date && daysBetween(t, p.date) <= 3 && daysBetween(t, p.date) >= -1).forEach((p) => A.push({
    tag: "Cadeau", o: 2, cls: p.date <= t ? "bad" : "warn", t: "Prépare le cadeau de " + clientName(p), s: p.cadeau.texte + " · " + formuleName(p) + " " + (p.date === t ? "aujourd'hui" : "le " + fdate(p.date)), btns: [["C'est prêt", "cadready", p.id, "p"]],
  }));
  // Parrainage : le filleul a signé, le parrain reçoit sa Parenthèse
  state.clients.filter((c) => c.parrainId && !c.parrainCadeau).forEach((c) => {
    const ok = state.prestas.some((p) => (p.clientId === c.id) && SIGNE.includes(p.statut) && N(p.montant) > 0);
    const par = state.clients.find((x) => x.id === c.parrainId);
    const pro = c.profil === "Entreprise" || (c.type === "Professionnel" && c.profil !== "Commune" && c.profil !== "Club");
    if (ok && par) A.push(pro
      ? { tag: "Parrainage", o: 3, cls: "good", t: "Offre un mois d'abonnement à " + par.nom, s: c.nom + ", qu'il t'a recommandé, s'est abonné. Déduis le mois sur sa prochaine échéance et préviens le.", btns: [["C'est fait", "cadpardone", c.id, "p"]] }
      : { tag: "Parrainage", o: 3, cls: "good", t: "Offre une Parenthèse à " + par.nom, s: c.nom + ", qu'il t'a recommandé, a signé. Préviens le avec un petit mot.", btns: [["Créer la Parenthèse offerte", "cadpar", c.id, "p"], ["Déjà fait", "cadpardone", c.id]] });
  });
  // 3e expérience
  state.clients.filter((c) => !c.fidelite3).forEach((c) => {
    const ps = state.prestas.filter((p) => p.clientId === c.id && SIGNE.includes(p.statut) && N(p.montant) > 0);
    if (ps.length >= 3) A.push({ tag: "Fidélité", o: 4, cls: "good", t: "3e expérience de " + c.nom + " : prévois une surprise", s: "Un geste qui marque, sans le dire à l'avance. Note ton idée dans sa fiche.", btns: [["C'est noté", "cadfid", c.id, "p"], ["Voir la fiche", "cadfiche", c.id]] });
  });
  return A;
}
async function cadAct(k, id) {
  try {
    if (k === "cadready") { const p = state.prestas.find((x) => x.id === id); await base.collection("prestas").doc(id).update({ cadeau: { ...(p.cadeau || {}), pret: iso() } }); return toast("Cadeau prêt"); }
    if (k === "cadfid") { await base.collection("clients").doc(id).update({ fidelite3: iso() }); return toast("Noté"); }
    if (k === "cadfiche") { const c = state.clients.find((x) => x.id === id); return c && clientSheet(c); }
    if (k === "cadpardone") { await base.collection("clients").doc(id).update({ parrainCadeau: iso() }); return toast("Noté"); }
    if (k === "cadpar") {
      const fil = state.clients.find((x) => x.id === id), par = fil && state.clients.find((x) => x.id === fil.parrainId);
      if (!par) return;
      const f = state.formules.find((x) => x.id === "exp-parenthese") || state.formules.find((x) => /parenth/i.test(x.nom || ""));
      await base.collection("prestas").add({ clientId: par.id, clientNom: par.nom, formuleId: f ? f.id : "", formuleNom: f ? f.nom : "Parenthèse", univers: f ? f.univers : "Expériences", montant: 0, statut: "Confirmée", date: "", relance: "", paiementDate: "", moyen: "", facture: "", heures: 0, frais: 0, note: "", avisDemande: false, notes: "Offerte : parrainage de " + fil.nom, cadeau: { etage: "fidelite", type: "parrainage", texte: "Parenthèse offerte pour le parrainage de " + fil.nom, valeur: f ? N(f.prix) : 140 }, creeLe: iso() });
      await base.collection("clients").doc(id).update({ parrainCadeau: iso() });
      return toast("Parenthèse offerte créée pour " + par.nom + " : fixe la date avec lui");
    }
  } catch (e) { toast(errMsg(e)); }
}
// Fiche client : qui il a parrainé, qui l'a recommandé
function cadParrainInfo(c) {
  const fil = state.clients.filter((x) => x.parrainId === c.id), par = c.parrainId && state.clients.find((x) => x.id === c.parrainId);
  if (!fil.length && !par) return "";
  return '<p class="hint cad-par">' + GIFT_IC + [par ? "Recommandé par " + esc(par.nom) : "", fil.length ? "A recommandé " + fil.map((x) => esc(x.nom)).join(", ") : ""].filter(Boolean).join(" · ") + "</p>";
}

// ---------- Parrainage : mention en bas du devis ----------
const PAR_DEF = "Partagez Only One. Recommandez moi à un proche : dès qu'il réserve son expérience ou son voyage, je vous offre une Parenthèse, et il reçoit un cadeau de bienvenue.";
const PAR_DEF_PRO = "Recommandez Only One à une autre entreprise : dès qu'elle s'abonne, votre prochain mois vous est offert, et elle reçoit son kit de lancement.";
function parKind(d) {
  const gs = (d.lignes || []).map((l) => state.formules.find((f) => f.id === l.formuleId)).filter(Boolean).map((f) => lcGroupe(f));
  if (gs.some((g) => g === "Particuliers" || g === "Voyages")) return "perso";
  if (gs.some((g) => g === "Entreprises")) return "pro";
  return "";
}
const parTexte = (k) => (k === "pro" ? R().parrainTextePro || PAR_DEF_PRO : R().parrainTexte || PAR_DEF);
function dvParField(d) {
  return '<label class="check cad-chk"><input type="checkbox" id="dv-par" ' + (d.parrainage === false ? "" : "checked") + "> " + GIFT_IC + 'Mention parrainage en bas du devis</label><p class="hint" id="dv-parhint" style="margin-top:-4px"></p>';
}
function dvParRead(d) {
  const el = $("#dv-par");
  if (el) d.parrainage = el.checked;
  const h = $("#dv-parhint"), k = parKind(d);
  if (h) h.textContent = !k ? "Pas de mention pour ce type d'offre (communes, clubs, applis, options)." : k === "pro" ? "Version entreprises : un mois offert au parrain." : "Version particuliers : une Parenthèse offerte au parrain.";
  // Client recommandé : cadeau de bienvenue proposé d'office sur un nouveau devis
  const c = state.clients.find((x) => x.id === d.clientId);
  if (!d.id && !d._cadAuto && c && c.parrainId && !d.cadeau) {
    const r = document.querySelector('input[name="dv-cadet"][value="offre"]');
    if (r) { r.checked = true; d._cadAuto = true; dvCadeauRead(d); const hh = $("#dv-cadhint"); if (hh) hh.textContent = "Client recommandé : son cadeau de bienvenue est proposé d'office."; }
  }
}
function dvParHtml(d) {
  const k = parKind(d);
  if (d.parrainage === false || !k) return "";
  return '<div class="dvd-par"><span class="gl">' + GIFT_IC + "</span><span>" + esc(parTexte(k)) + "</span></div>";
}
