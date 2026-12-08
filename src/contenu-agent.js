// ===== Contenu : semaine préparée par l'agent réseaux, rapports, réponses modèles =====
state.reponses_modeles = [];
state.rapports_reseaux = [];
state.loaded.reponses_modeles = false;
state.loaded.rapports_reseaux = false;
const caWeek = (d) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoOf(x); };

// Le prochain contenu à publier : d'abord celui prévu aujourd'hui, sinon la file habituelle
function rNextFor(net) {
  const t = iso();
  const planned = state.reels.filter((r) => r.statut !== "Publié" && r.datePrevue === t && (r.reseaux || R_NETS).includes(net)).sort((a, b) => (a.heure || "").localeCompare(b.heure || ""));
  if (planned.length) return planned[0];
  const q = rQueueFor(net).filter((r) => !r.datePrevue || r.datePrevue <= t);
  return q.find((r) => r.statut === "Monté") || q.find((r) => r.statut === "Tourné") || q[0] || null;
}

function renderReels(v) {
  renderReelsBase(v);
  const t = iso(), w0 = caWeek(t), w1 = addDays(w0, 7), w2 = addDays(w0, 14);
  const wk = state.reels.filter((r) => r.datePrevue && r.datePrevue >= w0 && r.datePrevue < w2 && r.statut !== "Publié").sort((a, b) => (a.datePrevue + (a.heure || "")).localeCompare(b.datePrevue + (b.heure || "")));
  const late = state.reels.filter((r) => r.datePrevue && r.datePrevue < t && r.statut !== "Publié").length;
  const rap = state.rapports_reseaux.slice().sort((a, b) => (b.du || "").localeCompare(a.du || ""))[0];
  const R0 = R(), pause = !!R0.reseauxPause;
  const day = (d) => { const s = d === t ? "Aujourd'hui" : d === addDays(t, 1) ? "Demain" : new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short" }); return s.charAt(0).toUpperCase() + s.slice(1); };
  const row = (r) => '<button type="button" class="ca-row" data-reel="' + esc(r.id) + '"><span class="d"><b>' + esc(day(r.datePrevue)) + "</b>" + (r.heure ? "<small>" + esc(r.heure.replace(":", "h")) + "</small>" : "") + '</span><span class="x"><span class="t1">' + esc(r.hook) + '</span><span class="t2">' + esc((r.type || "Reel") + " · " + (r.reseaux || R_NETS).join(", ") + (r.pilier ? " · " + r.pilier : "")) + '</span></span><span class="pill ' + (R_ST_CLASS[r.statut || "A faire"] || "") + '">' + esc(r.statut || "A faire") + "</span></button>";
  const thisW = wk.filter((r) => r.datePrevue < w1), nextW = wk.filter((r) => r.datePrevue >= w1);
  const tourner = wk.filter((r) => (r.type || "Reel") === "Reel" && (r.statut || "A faire") === "A faire").length;
  const block = document.createElement("div");
  block.className = "ca-wrap";
  block.innerHTML =
    '<section class="panel ca-week"><div class="ca-hd"><h2>Ta semaine de contenu</h2><span class="hint">' + (pause ? "Agent en pause" : "Préparée chaque dimanche par ton agent") + "</span></div>" +
    (wk.length ? (thisW.length ? '<h4 class="ca-sub">Cette semaine</h4>' + thisW.map(row).join("") : "") + (nextW.length ? '<h4 class="ca-sub">Semaine prochaine</h4>' + nextW.map(row).join("") : "") : '<p class="hint" style="margin:6px 0">Rien de prévu pour l\'instant. Ton agent prépare la semaine dimanche soir.</p>') +
    (tourner || late ? '<p class="hint" style="margin:10px 0 0">' + [tourner && plural(tourner, "Reel") + " à tourner, idéalement en une seule session", late && plural(late, "contenu") + " prévu" + (late > 1 ? "s" : "") + " dans le passé et pas encore publié" + (late > 1 ? "s" : "")].filter(Boolean).join(" · ") + "</p>" : "") +
    '<div class="ca-btns"><button type="button" class="ghost" id="ca-rep">Réponses modèles · ' + state.reponses_modeles.length + '</button><button type="button" class="ghost" id="ca-cons">Consignes de l\'agent</button>' + (rap ? '<button type="button" class="ghost" id="ca-rap">Dernier rapport</button>' : "") + "</div></section>";
  const head = v.firstElementChild;
  head ? head.after(block) : v.prepend(block);
  block.querySelectorAll("[data-reel]").forEach((b) => b.addEventListener("click", () => reelForm(state.reels.find((x) => x.id === b.dataset.reel))));
  $("#ca-rep").addEventListener("click", caReponses);
  $("#ca-cons").addEventListener("click", caConsignes);
  const rb = $("#ca-rap"); rb && rb.addEventListener("click", () => caRapport(rap));
}

function caRapport(r) {
  const f = (l, x) => (x ? '<div class="ca-rf"><h4>' + l + "</h4><p>" + esc(x).replace(/\n/g, "<br>") + "</p></div>" : "");
  openSheet(head(r.semaine || "Rapport de la semaine") + '<div class="ca-rapport">' + '<div class="an-mini">' + [["Publiés", r.publications], ["Prévus", r.prevus], ["Contacts", r.contacts]].filter((x) => x[1] != null).map((x) => "<div><b>" + esc(String(x[1])) + "</b><span>" + x[0] + "</span></div>").join("") + "</div>" +
    f("Meilleur contenu", r.meilleur) + f("Ce qui marche", r.marche) + f("À arrêter", r.arreter) + f("Priorités de la semaine", r.priorites) + "</div>");
}

function caReponses() {
  const L = state.reponses_modeles.slice().sort((a, b) => N(a.ordre) - N(b.ordre) || (a.situation || "").localeCompare(b.situation || ""));
  openSheet(head("Réponses modèles") + '<p class="hint" style="margin-top:0">Pour répondre vite aux messages et commentaires. Ton agent les tient à jour avec tes prix de La Carte. Touche « Copier » puis colle dans Instagram, LinkedIn ou Facebook.</p><div class="ca-reps">' +
    (L.length ? L.map((r) => '<div class="ca-rep"><div class="hd"><b>' + esc(r.situation) + "</b>" + (r.mot ? '<span class="pill st-devis">' + esc(r.mot) + "</span>" : "") + '</div><p class="tx">' + esc(r.texte).replace(/\n/g, "<br>") + '</p><div class="ft"><span class="hint">' + esc((r.reseaux || []).join(", ")) + '</span><span><button type="button" class="btn-s" data-cae="' + esc(r.id) + '">Modifier</button>' + (r.auto === false ? "" : '<button type="button" class="btn-s p" data-cac="' + esc(r.id) + '">Copier</button>') + "</span></div></div>").join("") : '<p class="hint">Aucune réponse modèle.</p>') +
    '</div><div class="actions"><span></span><button type="button" class="primary" id="ca-new">Nouvelle réponse</button></div>');
  document.querySelectorAll("[data-cac]").forEach((b) => b.addEventListener("click", async () => { const r = L.find((x) => x.id === b.dataset.cac); try { await navigator.clipboard.writeText(r.texte); toast("Copié"); } catch (e) { toast("Copie impossible sur cet appareil"); } }));
  document.querySelectorAll("[data-cae]").forEach((b) => b.addEventListener("click", () => caRepForm(L.find((x) => x.id === b.dataset.cae))));
  $("#ca-new").addEventListener("click", () => caRepForm({}));
}
function caRepForm(r) {
  openSheet(head(r.id ? "Modifier la réponse" : "Nouvelle réponse") + '<form id="f-rep" novalidate><label>Situation<input id="rp-sit" value="' + esc(r.situation || "") + '" placeholder="Ex : on me demande les prix"></label><label>Mot clé (optionnel)<input id="rp-mot" value="' + esc(r.mot || "") + '" placeholder="EXPERIENCE, VOYAGE…"></label><label>Réponse<textarea id="rp-tx" rows="7">' + esc(r.texte || "") + '</textarea></label><label>Réseaux<div class="checks">' + R_NETS.map((n) => '<label class="check"><input type="checkbox" class="rp-net" value="' + n + '" ' + ((r.reseaux || R_NETS).includes(n) ? "checked" : "") + "> " + n + "</label>").join("") + '</div></label><div class="actions">' + (r.id ? '<button class="danger" type="button" id="del-btn">Supprimer</button>' : "<span></span>") + '<button class="primary" type="submit">Enregistrer</button></div></form>');
  $("#f-rep").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = { ...r, situation: $("#rp-sit").value.trim(), mot: $("#rp-mot").value.trim(), texte: $("#rp-tx").value.trim(), reseaux: [...document.querySelectorAll(".rp-net")].filter((c) => c.checked).map((c) => c.value), maj: iso() };
    delete data.id;
    if (!data.situation || !data.texte) return toast("Indique la situation et la réponse");
    save("reponses_modeles", r.id, data, "Réponse enregistrée");
  });
  if (r.id) bindDelete("reponses_modeles", r.id, "Réponse");
}
function caConsignes() {
  const r = R();
  openSheet(head("Consignes de l'agent réseaux") + '<form id="f-cons" novalidate><p class="hint" style="margin-top:0">Chaque dimanche à 17h40, ton agent relit ces consignes, regarde ta semaine passée et prépare les contenus de la semaine suivante ici, dans Contenu. Il ne publie jamais rien.</p>' +
    '<label>Ce que tu veux pousser, ton, sujets à éviter<textarea id="cs-tx" rows="6" placeholder="Ex : pousser les cartes cadeaux jusqu\'au 24 décembre, pas de vidéo face caméra cette semaine…">' + esc(r.reseauxConsignes || "") + '</textarea></label>' +
    '<div class="row2"><label>Contenus par semaine<input id="cs-n" type="number" min="1" max="14" value="' + esc(r.reseauxVolume || 7) + '"></label><label>Reels minimum<input id="cs-r" type="number" min="0" max="7" value="' + esc(r.reseauxReels != null ? r.reseauxReels : 2) + '"></label></div>' +
    '<label class="check"><input type="checkbox" id="cs-p" ' + (r.reseauxPause ? "checked" : "") + "> Mettre l'agent réseaux en pause</label>" +
    '<div class="actions"><span></span><button class="primary" type="submit">Enregistrer</button></div></form>');
  $("#f-cons").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await base.collection("reglages").doc("main").update({ reseauxConsignes: $("#cs-tx").value.trim(), reseauxVolume: N($("#cs-n").value) || 7, reseauxReels: N($("#cs-r").value), reseauxPause: $("#cs-p").checked }); closeSheet(); toast("Consignes enregistrées"); } catch (err) { toast(errMsg(err)); }
  });
}
