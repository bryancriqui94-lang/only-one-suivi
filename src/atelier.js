
/* ===== Atelier : imaginer, réserver et préparer l'expérience =====
   Tout est rangé dans la presta (champ atelier) : rien de plus à charger au démarrage. */
const ATL_ST = ["À réserver", "Demandé", "Confirmé", "Payé"];
const ATL_IDST = ["Proposée", "Retenue", "Écartée"];
const atlId = () => Math.random().toString(36).slice(2, 9);
function atlNbIdees(p) {
  const f = p.formuleId || "";
  return /reve|odyssee/.test(f) ? 5 : /signature|immersion/.test(f) ? 3 : /parenthese|escapade/.test(f) ? 2 : 3;
}
function atlDefault(p) {
  const c = clientOf(p) || {};
  return {
    brief: {
      occasion: c.occasion || "", emotion: "", personnes: "", budgetPers: "", dates: p.date || "", lieu: "",
      gouts: [c.aime ? "Aime : " + c.aime : "", c.evite ? "Évite : " + c.evite : "", c.allergies ? "Allergies : " + c.allergies : "", c.cadeaux ? "Idées cadeaux : " + c.cadeaux : ""].filter(Boolean).join("\n"),
      notes: p.notes || ""
    },
    idees: [], etapes: [],
    checklist: ["Confirmer chaque réservation la veille", "Préparer l'attention ou le cadeau", "Envoyer le carnet de route au client", "Vérifier la météo et les plans B", "Rester joignable le jour J"].map((t) => ({ id: atlId(), t, fait: false })),
    retour: ""
  };
}
const ATL = { p: null, a: null, tab: "brief", tm: null };
function atlSave(now) {
  clearTimeout(ATL.tm);
  const go = async () => {
    try { await base.collection("prestas").doc(ATL.p.id).update({ atelier: ATL.a }); const s = $("#atl-saved"); if (s) s.textContent = "Enregistré"; } catch (e) { toast("L'Atelier n'a pas pu être enregistré"); }
  };
  const s = $("#atl-saved"); if (s) s.textContent = "…";
  if (now) go(); else ATL.tm = setTimeout(go, 700);
}
function atlCur(a) { const r = (a.idees || []).find((i) => i.statut === "Retenue"); return r ? r.id : ""; }
function atlEt(a) { const c = atlCur(a); return (a.etapes || []).filter((e) => (e.ideeId || "") === c); }
function atlBudget(a) {
  const pers = N(a.brief.personnes), bp = N(a.brief.budgetPers), total = pers * bp;
  const retenues = a.idees.filter((i) => i.statut === "Retenue");
  const prog = atlEt(a).reduce((s, e) => s + N(e.cout), 0);
  return { pers, bp, total, prog, reste: total - prog, retenues };
}
function atelierOpen(pid, tab) {
  const p = state.prestas.find((x) => x.id === pid);
  if (!p) return;
  ATL.p = p; ATL.a = JSON.parse(JSON.stringify(p.atelier || atlDefault(p)));
  ATL.a.idees = ATL.a.idees || []; ATL.a.etapes = ATL.a.etapes || []; ATL.a.checklist = ATL.a.checklist || [];
  ATL.a.idees.forEach((i) => { if (!i.id) i.id = atlId(); });
  { const c0 = atlCur(ATL.a); ATL.a.etapes.forEach((e) => { if (e.ideeId === undefined) e.ideeId = c0; }); }
  if (tab) ATL.tab = tab; else if (!p.atelier) ATL.tab = "brief";
  if (!p.atelier) atlSave(true);
  atlRender();
}
function atlRender() {
  const p = ATL.p, a = ATL.a, T = ATL.tab;
  const tabs = [["brief", "Brief"], ["idees", "Idées"], ["prog", "Programme"], ["jourj", "Jour J"], ["carnet", "Carnet et retour"]];
  const curEt = atlEt(a), nRes = curEt.length, nOk = curEt.filter((e) => e.statut === "Confirmé" || e.statut === "Payé").length;
  const body = { brief: atlBrief, idees: atlIdees, prog: atlProg, jourj: atlJourJ, carnet: atlCarnet }[T](p, a);
  openSheet(head("Atelier") + '<div class="atl-top"><div><div class="atl-t">' + esc(formuleName(p)) + " · " + esc(clientName(p)) + '</div><div class="atl-s">' + (p.date ? fday(p.date) + " · " : "") + (nRes ? nOk + " sur " + nRes + " réservations confirmées" : "Aucune étape encore") + ' · <span id="atl-saved">Enregistré</span></div></div></div><div class="atl-tabs">' + tabs.map(([k, l]) => '<button type="button" class="' + (k === T ? "on" : "") + '" data-atab="' + k + '">' + l + "</button>").join("") + '</div><div id="atl-body">' + body + "</div>");
  $("#sheet-body").classList.add("wide");
  atlBind();
}
const atlIn = (path, val, ph, type) => '<input data-ap="' + path + '" value="' + esc(val == null ? "" : String(val)) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + (type ? ' type="' + type + '"' : "") + ">";
const atlTa = (path, val, ph, h) => '<textarea data-ap="' + path + '" style="min-height:' + (h || 70) + 'px"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ">" + esc(val || "") + "</textarea>";
function atlBrief(p, a) {
  const b = a.brief, B = atlBudget(a);
  return '<div class="atl-card"><div class="atl-h">L\'essentiel</div><div class="row2"><label>Occasion' + atlIn("brief.occasion", b.occasion, "EVJF, anniversaire, demande en mariage…") + "</label><label>Lieu ou destination" + atlIn("brief.lieu", b.lieu, "Majorque, Vosges, chez eux…") + '</label></div><div class="row2"><label>Nombre de personnes' + atlIn("brief.personnes", b.personnes, "2", "number") + "</label><label>Budget par personne (€)" + atlIn("brief.budgetPers", b.budgetPers, "400", "number") + '</label></div><div class="row2"><label>Dates' + atlIn("brief.dates", b.dates, "du 11 au 13 septembre") + '</label><div class="atl-kpi"><span>Budget total des prestations</span><b>' + (B.total ? eur(B.total) : "à définir") + "</b><small>hors honoraires (" + eur(p.montant) + ")</small></div></div>" +
    "<label>L'émotion à créer" + atlIn("brief.emotion", b.emotion, "Qu'elle se sente la reine du week end, des souvenirs pour la vie") + "</label></div>" +
    '<div class="atl-card"><div class="atl-h">Ce que tu sais d\'eux</div><label>Goûts, à éviter, allergies' + atlTa("brief.gouts", b.gouts, "Repris de la fiche client, complète ici", 90) + "</label><label>Notes et demandes" + atlTa("brief.notes", b.notes, "", 90) + "</label></div>";
}
function atlIdees(p, a) {
  const n = atlNbIdees(p);
  const card = (i, k) => '<div class="atl-card atl-idee ' + (i.statut === "Retenue" ? "on" : i.statut === "Écartée" ? "off" : "") + '"><div class="atl-ih"><span class="atl-n">' + (k + 1) + "</span>" + atlIn("idees." + k + ".titre", i.titre, "Titre de l'idée") + '<select data-ap="idees.' + k + '.statut" data-rr="1">' + ATL_IDST.map((s) => "<option" + (s === (i.statut || "Proposée") ? " selected" : "") + ">" + s + "</option>").join("") + "</select></div>" + atlTa("idees." + k + ".desc", i.desc, "Ce que vivra le client, étape par étape", 80) + '<div class="row2"><label>Coût estimé total (€)' + atlIn("idees." + k + ".cout", i.cout, "", "number") + "</label><label>Prestataires" + atlIn("idees." + k + ".prestas", i.prestas, "Noms séparés par des virgules") + '</label></div><button class="ghost atl-del" type="button" data-adel="idees.' + k + '">Retirer</button></div>';
  return '<p class="hint">' + esc(formuleName(p)) + " prévoit " + n + " idée" + (n > 1 ? "s" : "") + " à proposer. Quand le client a choisi, passe l'idée en « Retenue » puis construis le programme.</p>" + a.idees.map(card).join("") + '<div class="atl-acts"><button class="ghost" type="button" data-aadd="idee">Ajouter une idée</button>' + (a.idees.length ? '<button class="primary" type="button" id="atl-send">Envoyer les idées au client</button>' : "") + "</div>";
}
function atlProg(p, a) {
  const B = atlBudget(a);
  const ET = atlEt(a), cur = atlCur(a), curI = a.idees.find((i) => i.id === cur);
  const days = [...new Set(ET.map((e) => e.jour || ""))].sort();
  const st = (k, e) => '<select class="atl-st st-' + ATL_ST.indexOf(e.statut || "À réserver") + '" data-ap="etapes.' + k + '.statut" data-rr="1">' + ATL_ST.map((s) => "<option" + (s === (e.statut || "À réserver") ? " selected" : "") + ">" + s + "</option>").join("") + "</select>";
  const row = (e) => { const k = a.etapes.indexOf(e); return '<div class="atl-card atl-et"><div class="atl-eh"><span class="atl-hr">' + atlIn("etapes." + k + ".heure", e.heure, "", "time") + "</span>" + atlIn("etapes." + k + ".titre", e.titre, "Étape : dîner, activité, transfert…") + st(k, e) + '</div><div class="row2"><label>Jour' + atlIn("etapes." + k + ".jour", e.jour, "", "date") + "</label><label>Lieu et adresse" + atlIn("etapes." + k + ".lieu", e.lieu, "") + '</label></div><div class="row2"><label>Prestataire' + '<input data-ap="etapes.' + k + '.prestataire" list="atl-pp" value="' + esc(e.prestataire || "") + '">' + "</label><label>Contact (téléphone)" + atlIn("etapes." + k + ".contact", e.contact, "") + '</label></div><div class="row2"><label>Coût (€)' + atlIn("etapes." + k + ".cout", e.cout, "", "number") + "</label><label>N° de réservation" + atlIn("etapes." + k + ".ref", e.ref, "") + "</label></div><label>Infos pour le client" + atlIn("etapes." + k + ".info", e.info, "Tenue, point de rendez vous, ce qui est inclus") + "</label><label>Plan B" + atlIn("etapes." + k + ".planB", e.planB, "Si pluie, si complet…") + '</label><button class="ghost atl-del" type="button" data-adel="etapes.' + k + '">Retirer</button></div>'; };
  const sorted = (d) => ET.filter((e) => (e.jour || "") === d).sort((x, y) => String(x.heure || "").localeCompare(String(y.heure || "")));
  const ok = ET.filter((e) => e.statut === "Confirmé" || e.statut === "Payé").length;
  return '<div class="atl-budget"><div><span>Budget prévu</span><b>' + (B.total ? eur(B.total) : "à définir") + "</b>" + (B.pers ? "<small>" + B.pers + " pers. × " + eur(B.bp) + "</small>" : "") + "</div><div><span>Programme</span><b>" + eur(B.prog) + "</b><small>" + (B.pers ? eur(B.prog / B.pers) + " par personne" : "") + '</small></div><div class="' + (B.total && B.reste < 0 ? "bad" : "") + '"><span>' + (B.reste < 0 ? "Dépassement" : "Reste") + "</span><b>" + (B.total ? eur(Math.abs(B.reste)) : "…") + "</b></div><div><span>Réservations</span><b>" + ok + " / " + ET.length + "</b><small>confirmées</small></div></div>" +
    (curI ? '<p class="hint">Programme de l\'idée retenue : <b>' + esc(curI.titre || "sans titre") + "</b>. Change l'idée retenue dans l'onglet Idées : chaque idée garde son propre programme.</p>" : '<p class="hint">Aucune idée retenue : ce programme est libre. Passe une idée en « Retenue » pour lui donner son propre programme.</p>') +
    (!ET.length ? '<div class="atl-card"><div class="atl-h">Programme vide</div><p class="hint">Commence de zéro, ou reprends les étapes d\'une autre idée comme base.</p><div class="atl-acts">' + a.idees.filter((i) => i.id !== cur && a.etapes.some((e) => e.ideeId === i.id)).map((i) => '<button class="ghost" type="button" data-acopy="' + esc(i.id) + '">Reprendre les étapes de « ' + esc(i.titre || "idée") + " »</button>").join("") + (cur && a.etapes.some((e) => !e.ideeId) ? '<button class="ghost" type="button" data-acopy="">Reprendre le programme libre</button>' : "") + "</div></div>" : "") +
    '<datalist id="atl-pp">' + (state.prestataires || []).map((x) => '<option value="' + esc(x.nom) + '">').join("") + "</datalist>" +
    days.map((d) => '<div class="atl-day">' + (d ? esc(fday(d)) : "Jour à préciser") + "</div>" + sorted(d).map(row).join("")).join("") +
    '<div class="atl-acts"><button class="primary" type="button" data-aadd="etape">Ajouter une étape</button></div>';
}
function atlJourJ(p, a) {
  const tl = atlEt(a).slice().sort((x, y) => (String(x.jour) + String(x.heure)).localeCompare(String(y.jour) + String(y.heure)));
  let lastD = null;
  const line = (e) => { const d = e.jour || ""; const h = d !== lastD ? '<div class="atl-day">' + (d ? esc(fday(d)) : "Jour à préciser") + "</div>" : ""; lastD = d; const tel = String(e.contact || "").replace(/[^\d+]/g, ""); return h + '<div class="atl-tl"><div class="atl-tlh">' + esc(e.heure || "··:··") + '</div><div class="atl-tlb"><div class="atl-tlt">' + esc(e.titre || "Étape") + ' <span class="atl-pill st-' + ATL_ST.indexOf(e.statut || "À réserver") + '">' + esc(e.statut || "À réserver") + "</span></div>" + (e.lieu ? '<div class="atl-tls">' + esc(e.lieu) + "</div>" : "") + (e.prestataire ? '<div class="atl-tls">' + esc(e.prestataire) + (e.ref ? " · réf. " + esc(e.ref) : "") + "</div>" : "") + (tel ? '<a class="ne-btn" href="tel:' + esc(tel) + '">Appeler ' + esc(e.contact) + "</a>" : "") + (e.planB ? '<div class="atl-pb">Plan B : ' + esc(e.planB) + "</div>" : "") + "</div></div>"; };
  return '<div class="atl-card"><div class="atl-h">Checklist</div>' + a.checklist.map((c, k) => '<label class="atl-ck"><input type="checkbox" data-ack="' + k + '"' + (c.fait ? " checked" : "") + "><span>" + esc(c.t) + '</span><button type="button" class="atl-x" data-adel="checklist.' + k + '" aria-label="Retirer">×</button></label>').join("") + '<div class="atl-ckadd"><input id="atl-ckn" placeholder="Ajouter un point à vérifier"><button class="ghost" type="button" id="atl-ckb">Ajouter</button></div></div>' +
    '<div class="atl-card"><div class="atl-h">Le déroulé</div>' + (tl.length ? tl.map(line).join("") : '<p class="hint">Ajoute les étapes dans l\'onglet Programme : elles s\'affichent ici heure par heure.</p>') + "</div>";
}
function atlCarnet(p, a) {
  return '<div class="atl-card"><div class="atl-h">Carnet de route</div><p class="hint">Le carnet se remplit avec les étapes du programme (jour, heure, lieu, infos). Tu peux ensuite retoucher le texte et l\'exporter en PNG ou en PDF.</p><button class="primary" type="button" id="atl-carnet">' + (p.carnet ? "Mettre à jour le carnet avec le programme" : "Créer le carnet depuis le programme") + "</button></div>" +
    '<div class="atl-card"><div class="atl-h">Après l\'expérience</div><label>Retour du client, moments forts, ce que tu referais' + atlTa("retour", a.retour, "Ses mots, sa réaction, une phrase pour un témoignage", 120) + "</label></div>";
}
function atlSet(path, v) {
  const ks = path.split("."); let o = ATL.a;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  const last = ks[ks.length - 1];
  if (last === "statut" && ks[0] === "etapes" && v === "Demandé" && o.statut !== "Demandé") o.demandeLe = iso();
  o[last] = v;
}
function atlBind() {
  const box = $("#sheet-body");
  box.querySelectorAll("[data-atab]").forEach((b) => b.addEventListener("click", () => { ATL.tab = b.dataset.atab; atlRender(); }));
  box.querySelectorAll("[data-ap]").forEach((el) => {
    const ev = el.tagName === "SELECT" ? "change" : "input";
    el.addEventListener(ev, () => { if (/^idees\.\d+\.statut$/.test(el.dataset.ap) && el.value === "Retenue") ATL.a.idees.forEach((i) => { if (i.statut === "Retenue") i.statut = "Proposée"; }); atlSet(el.dataset.ap, el.value); atlSave(); if (el.dataset.rr) { atlSave(true); atlRender(); } });
    if (/budgetPers|personnes|cout/.test(el.dataset.ap)) el.addEventListener("change", () => atlRender());
  });
  box.querySelectorAll("[data-aadd]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.aadd === "idee") ATL.a.idees.push({ id: atlId(), titre: "", desc: "", cout: "", prestas: "", statut: "Proposée" });
    else { const ET = atlEt(ATL.a), last = ET[ET.length - 1]; ATL.a.etapes.push({ id: atlId(), ideeId: atlCur(ATL.a), jour: last ? last.jour : (ATL.p.date || ""), heure: "", titre: "", lieu: "", prestataire: "", contact: "", cout: "", ref: "", info: "", planB: "", statut: "À réserver" }); }
    atlSave(true); atlRender();
  }));
  box.querySelectorAll("[data-adel]").forEach((b) => b.addEventListener("click", (e) => {
    e.preventDefault();
    if (!b.classList.contains("armed") && !b.classList.contains("atl-x")) { b.classList.add("armed"); b.textContent = "Confirmer"; return; }
    const [k, i] = b.dataset.adel.split("."); ATL.a[k].splice(N(i), 1); atlSave(true); atlRender();
  }));
  box.querySelectorAll("[data-ack]").forEach((c) => c.addEventListener("change", () => { ATL.a.checklist[N(c.dataset.ack)].fait = c.checked; atlSave(true); }));
  box.querySelectorAll("[data-acopy]").forEach((b) => b.addEventListener("click", () => {
    const src = b.dataset.acopy, cur = atlCur(ATL.a);
    ATL.a.etapes.filter((e) => (e.ideeId || "") === src).forEach((e) => ATL.a.etapes.push(Object.assign({}, e, { id: atlId(), ideeId: cur, statut: "À réserver", ref: "", demandeLe: "" })));
    atlSave(true); atlRender();
  }));
  const ckb = $("#atl-ckb");
  if (ckb) ckb.addEventListener("click", () => { const v = $("#atl-ckn").value.trim(); if (!v) return; ATL.a.checklist.push({ id: atlId(), t: v, fait: false }); atlSave(true); atlRender(); });
  const snd = $("#atl-send");
  if (snd) snd.addEventListener("click", () => atlSendIdees());
  const cb = $("#atl-carnet");
  if (cb) cb.addEventListener("click", async () => {
    const p = ATL.p, a = ATL.a, c = clientOf(p) || { nom: clientName(p) };
    const et = atlEt(a).slice().sort((x, y) => (String(x.jour) + String(x.heure)).localeCompare(String(y.jour) + String(y.heure))).map((e) => ({ jour: e.jour || "", heure: e.heure || "", titre: e.titre || "", lieu: e.lieu || "", info: [e.info, e.ref ? "Réservation : " + e.ref : ""].filter(Boolean).join(" · ") }));
    const k = Object.assign({ titre: formuleName(p), sousTitre: "Préparé pour " + (c.nom || "") + (p.date ? " · " + fday(p.date) : ""), mot: "Tout est prêt : vous n'avez plus qu'à profiter. Je reste joignable à chaque instant si besoin.", infos: "", contacts: "" }, p.carnet || {}, { etapes: et.length ? et : [{ jour: p.date || "", heure: "", titre: "", lieu: "", info: "" }] });
    if (a.brief.lieu && !(p.carnet && p.carnet.titre)) k.titre = (a.brief.occasion ? a.brief.occasion + " · " : "") + a.brief.lieu;
    await base.collection("prestas").doc(p.id).update({ carnet: k, atelier: a });
    carnetForm(Object.assign({}, p, { carnet: k }));
  });
}
function atlSendIdees() {
  const p = ATL.p, a = ATL.a, c = clientOf(p) || {}, pre = String(c.nom || "").split(" ")[0];
  const list = a.idees.filter((i) => i.statut !== "Écartée" && (i.titre || i.desc));
  const txt = "Bonjour " + pre + ",\n\nComme promis, voici mes propositions pour " + (a.brief.occasion || formuleName(p)) + (a.brief.lieu ? " à " + a.brief.lieu : "") + " :\n\n" + list.map((i, k) => (k + 1) + ". " + (i.titre || "Idée " + (k + 1)) + (i.desc ? "\n" + i.desc : "") + (N(i.cout) && N(a.brief.personnes) ? "\nEnviron " + eur(N(i.cout) / N(a.brief.personnes)) + " par personne." : "")).join("\n\n") + "\n\nDites moi celle qui vous fait le plus envie, et je m'occupe de tout le reste.\n\nÀ très vite,";
  const tel = String(c.tel || "").replace(/[^\d]/g, "").replace(/^0/, "33");
  openSheet(head("Envoyer les idées") + '<textarea id="atl-msg" style="min-height:340px;width:100%">' + esc(txt) + '</textarea><div class="atl-acts"><button class="primary" type="button" id="atl-copy">Copier</button>' + (c.email ? '<a class="ghost btn" href="mailto:' + esc(c.email) + "?subject=" + encodeURIComponent("Mes idées pour vous") + '" id="atl-mail">Ouvrir un mail</a>' : "") + (tel ? '<a class="ghost btn" target="_blank" rel="noopener" id="atl-wa" href="#">WhatsApp</a>' : "") + '<button class="ghost" type="button" id="atl-back">Retour à l\'Atelier</button></div><p class="hint">Le mail s\'ouvre vide : colle le texte copié. Pour WhatsApp, le texte est prérempli.</p>');
  $("#atl-copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#atl-msg").value); toast("Texte copié"); } catch (e) { $("#atl-msg").select(); } });
  const wa = $("#atl-wa"); if (wa) wa.addEventListener("click", () => { wa.href = "https://wa.me/" + tel + "?text=" + encodeURIComponent($("#atl-msg").value); });
  $("#atl-back").addEventListener("click", () => atlRender());
}
function atelierTodayItems() {
  const t = iso(), A = [];
  state.prestas.filter((p) => p.atelier && SIGNE.includes(p.statut) && p.date && p.date >= addDays(t, -1)).forEach((p) => {
    const et = atlEt(Object.assign({ idees: [], etapes: [] }, p.atelier));
    const aRes = et.filter((e) => (e.statut || "À réserver") === "À réserver");
    const dem = et.filter((e) => e.statut === "Demandé" && e.demandeLe && daysBetween(e.demandeLe, t) >= 2);
    const d = daysBetween(t, p.date);
    if ((aRes.length && d <= 21) || dem.length) A.push({
      tag: "Atelier", o: 2, cls: d <= 7 ? "bad" : "warn",
      t: (aRes.length ? aRes.length + " réservation" + (aRes.length > 1 ? "s" : "") + " à faire" : "") + (aRes.length && dem.length ? " et " : "") + (dem.length ? dem.length + " prestataire" + (dem.length > 1 ? "s" : "") + " à relancer" : "") + " · " + clientName(p),
      s: formuleName(p) + " " + (d === 0 ? "aujourd'hui" : "dans " + d + " jour" + (d > 1 ? "s" : "")) + " : " + aRes.concat(dem).map((e) => e.titre || "étape").slice(0, 3).join(", "),
      btns: [["Ouvrir l'Atelier", "atlopen", p.id, "p"]]
    });
  });
  return A;
}
