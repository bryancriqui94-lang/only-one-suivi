// ----- Fiche client adaptée au profil : expérience, voyage, entreprise, commune, club, appli -----
const CP_PROFILS = [
  ["Expérience", "Particulier", '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'],
  ["Voyage", "Particulier", '<path d="M2.5 16.5l19-7-4-3.5-6 2.5L6 4.5 4 5.5l4.5 5-4 1.5-2-1.5-1.5.7 2 3.3z"/><path d="M3 20.5h18"/>'],
  ["Entreprise", "Professionnel", '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.5a2 2 0 012-2h3a2 2 0 012 2V7M3 12.5h18"/>'],
  ["Commune", "Commune ou club", '<path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-5h6v5M12 5V2.5"/>'],
  ["Club", "Commune ou club", '<circle cx="12" cy="12" r="9"/><path d="M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9M12 3C9.5 5.5 8.5 8.5 8.5 12s1 6.5 3.5 9M3.5 9h17M3.5 15h17"/>'],
  ["Appli", "Professionnel", '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>']
];
const CP_LBL = { "Expérience": "Particulier, expérience", "Voyage": "Particulier, voyage", "Entreprise": "Entreprise", "Commune": "Commune", "Club": "Club ou association", "Appli": "Appli sur mesure" };
function cpProfil(c) {
  if (c.profil && CP_PROFILS.some((p) => p[0] === c.profil)) return c.profil;
  if (c.type === "Professionnel") return "Entreprise";
  if (c.type === "Commune ou club") return /club|association|asso|sport|fc |as |us /i.test(c.nom || "") ? "Club" : "Commune";
  return "Expérience";
}
const cpIn = (id, lbl, val, ph, type) => "<label>" + lbl + '<input id="' + id + '"' + (type ? ' type="' + type + '"' : "") + (type === "number" ? ' min="0" inputmode="numeric"' : "") + ' value="' + esc(val == null ? "" : val) + '" placeholder="' + esc(ph || "") + '" autocomplete="off"></label>';
const cpTa = (id, lbl, val, ph) => "<label>" + lbl + '<textarea id="' + id + '" style="min-height:64px" placeholder="' + esc(ph || "") + '">' + esc(val || "") + "</textarea></label>";
const cpSel = (id, lbl, arr, val) => "<label>" + lbl + '<select id="' + id + '"><option value="">Choisir</option>' + opts(arr, val) + "</select></label>";
const cpChecks = (name, arr, vals) => '<div class="cp-checks">' + arr.map((x) => '<label class="check"><input type="checkbox" data-cpk="' + name + '" value="' + esc(x) + '" ' + ((vals || []).includes(x) ? "checked" : "") + "> " + esc(x) + "</label>").join("") + "</div>";
function clientForm(c) {
  c = c || {};
  const prof = c.id || c.profil || c.type ? cpProfil(c) : "Expérience";
  const isNew = !c.id && !c.fromRdv && !c.origine;
  const sec = (show, legend, inner) => '<fieldset data-cps="' + show + '"><legend>' + legend + "</legend>" + inner + "</fieldset>";
  const html = head(c.id ? "Modifier le client" : c.fromRdv ? "Convertir en client" : "Nouveau client") +
    (isNew ? '<fieldset><legend>Reprendre depuis le carnet ou la prospection</legend><input class="search" id="c-from" type="search" placeholder="Tape le nom d\'un contact, d\'une commune ou d\'un établissement" autocomplete="off"><div id="c-from-list"></div><p class="hint">Optionnel : la fiche se remplit toute seule et garde l\'historique des échanges.</p></fieldset>' : "") +
    (c.origine ? '<p class="hint">Repris depuis ' + (c.origine.type === "notion" ? "la prospection" : "le carnet") + " : vérifie les informations puis enregistre.</p>" : "") +
    '<form id="f-client" novalidate><div class="cp-label">Ce client vient pour</div><div class="cp-seg" role="radiogroup">' + CP_PROFILS.map(([k, , ic]) => '<button type="button" role="radio" class="cp-opt" data-cp="' + k + '" aria-checked="' + (k === prof) + '"><svg viewBox="0 0 24 24">' + ic + "</svg><span>" + esc(k) + "</span></button>").join("") + '</div><p class="hint cp-hint" id="cp-hint"></p>' +
    '<label><span id="cp-nom-l">Nom</span><input id="c-nom" required value="' + esc(c.nom) + '" autocomplete="off"></label>' +
    '<div data-cps="Entreprise Commune Club Appli" class="row2">' + cpIn("px-contact", "Interlocuteur", c.contact, "Prénom Nom") + cpIn("px-fonction", "Fonction", c.fonction, "Dirigeant, RH, maire, président…") + "</div>" +
    '<div class="row2">' + cpIn("c-tel", "Téléphone", c.tel, "06 00 00 00 00", "tel") + cpIn("c-email", "Email", c.email, "nom@exemple.fr", "email") + "</div>" +
    '<div class="row2">' + cpIn("c-ville", "Ville", c.ville, "Haguenau") + '<label>Comment il t\'a connu<select id="c-source"><option value="">Choisir</option>' + opts(SOURCES, c.source) + "</select></label></div>" +
    '<label>Recommandé par (parrainage)<select id="c-parrain"><option value="">Personne</option>' + state.clients.filter((x) => x.id !== c.id).sort((x, y) => (x.nom || "").localeCompare(y.nom || "", "fr")).map((x) => '<option value="' + esc(x.id) + '"' + (x.id === c.parrainId ? " selected" : "") + ">" + esc(x.nom) + "</option>").join("") + "</select></label>" +
    cpIn("c-adr", "Adresse postale (pour les devis)", c.adresse, "12 rue des Vergers, 67500 Haguenau") +
    sec("Entreprise", "L'entreprise", '<div class="row2">' + cpIn("cx-eff", "Nombre de salariés", c.effectif, "25", "number") + cpIn("px-secteur", "Secteur", c.secteur, "Garage, cabinet, industrie…") + '</div><p class="hint" id="cp-tier"></p>' + cpIn("px-siret", "SIRET", c.siret, "Pour les devis et factures") + '<label>Ce qui l\'intéresse</label>' + cpChecks("besoins", ["Permanence sur site", "Conciergerie des salariés", "Salarié du mois", "Sorties et soirées", "Séminaire", "Cadeaux d'affaires", "Accueil de clients", "Appli interne"], c.besoins)) +
    sec("Commune", "La commune", '<div class="row2">' + cpIn("px-pop", "Habitants", c.population, "3 800", "number") + cpIn("px-vote", "Vote du budget", c.voteBudget, "Mars") + '</div><label>Ce qui l\'intéresse</label>' + cpChecks("besoins", ["Sortie des aînés", "Sortie des jeunes", "Voyage ou séjour", "Réception ou vœux", "Fête locale", "Jumelage", "Pack annuel"], c.besoins)) +
    sec("Club", "Le club", '<div class="row2">' + cpIn("px-sport", "Sport ou activité", c.sport, "Basket, football…") + cpIn("px-lic", "Licenciés", c.licencies, "180", "number") + '</div><div class="row2">' + cpIn("px-equipes", "Équipes", c.equipes, "8", "number") + cpIn("px-saison", "Début de saison", c.debutSaison, "Septembre") + '</div><label>Ce qui l\'intéresse</label>' + cpChecks("besoins", ["Déplacements et tournois", "Soirée de fin de saison", "Sortie des jeunes", "Stage de début de saison", "Cadeaux bénévoles", "Soirée des partenaires", "Club partenaire"], c.besoins)) +
    sec("Voyage", "Son voyage", '<div class="row2">' + cpIn("px-dest", "Destinations envisagées", c.destinations, "Italie, Norvège…") + cpIn("px-periode", "Période", c.periode, "Été 2027, vacances de Pâques…") + '</div><div class="row2">' + cpIn("px-voy", "Voyageurs", c.voyageurs, "2 adultes, 1 enfant") + cpSel("px-rythme", "Rythme", ["Détente", "Découverte", "Aventure", "Gastronomie", "Romantique", "En famille"], c.rythme) + "</div>" + cpIn("px-heb", "Hébergement préféré", c.hebergement, "Boutique hôtel, chalet, villa…")) +
    sec("Appli", "Son appli", '<label>Type de client<select id="px-atype">' + opts(["Professionnel", "Particulier", "Commune ou club"], c.type || "Professionnel") + "</select></label>" + cpTa("px-abesoin", "Ce dont il a besoin", c.appliBesoin, "Gestion de planning, suivi de stocks, réservations…") + '<div class="row2">' + cpIn("px-ausers", "Utilisateurs", c.appliUsers, "5 personnes", "") + cpIn("px-aech", "Échéance souhaitée", c.appliEcheance, "Avant mars") + "</div>") +
    sec("Expérience Voyage", "Dates à ne pas rater", '<label>Anniversaire<input id="c-anniv" type="date" value="' + esc(c.anniversaire) + '"></label><div class="row2"><label>Autre date<input id="c-occd" type="date" value="' + esc(c.occasionDate) + '"></label><label>Laquelle<input id="c-occ" value="' + esc(c.occasion) + '" placeholder="Anniversaire de mariage"></label></div>' + oxDatesFields(["Expérience", "Voyage"].includes(prof) ? c : { dates: [] }) + '<label>Idées cadeaux<textarea id="c-cadeaux" placeholder="Champagne rosé, fleurs blanches…" style="min-height:60px">' + esc(c.cadeaux) + '</textarea></label><p class="hint">Tu seras prévenu ' + leadCadeau() + " jours avant, chaque année.</p>") +
    sec("Entreprise Commune Club", "Dates clés", oxDatesFields({ dates: [] }).replace('id="cx-dates"', 'id="cx-dates2"').replace('id="cx-add-date"', 'id="cx-add-date2"') + '<p class="hint">Fin d\'année, séminaire, fête locale, début de saison… L\'appli te prévient trois semaines avant pour proposer quelque chose.</p>') +
    sec("Expérience Voyage", "Préférences", '<div class="row2">' + cpIn("cx-all", "Allergies et régime", c.allergies, "Sans gluten…") + cpIn("cx-bud", "Budget habituel", c.budget, "Autour de 300 €") + "</div>" + cpTa("cx-aime", "Ce qu'il aime", c.aime, "Gastronomie, spa, vins nature…") + cpIn("cx-evite", "À éviter", c.evite, "Foule, longs trajets…") + '<div class="row2">' + cpIn("cx-lieux", "Lieux et hôtels préférés", c.lieux, "") + cpSel("cx-style", "Style", OX_STYLES, c.style) + "</div>") +
    sec("Entreprise Commune Club Appli", "Budget", cpIn("cx-bud2", "Budget annoncé", c.budget, "Par mois, par an ou par événement")) +
    '<label>Autres notes<textarea id="c-notes" placeholder="Tout ce qui compte et ne rentre pas ailleurs">' + esc(c.notes) + "</textarea></label>" +
    '<div class="actions">' + (c.id ? '<button class="danger" type="button" id="del-btn">Supprimer</button>' : "<span></span>") + '<button class="primary" type="submit">Enregistrer</button></div>' + (c.id ? '<p class="hint">Supprimer un client garde ses prestas dans ton historique.</p>' : "") + "</form>";
  openSheet(html);
  // Dates clés : un seul bloc actif selon le profil
  const datesBox = () => (["Expérience", "Voyage"].includes(cur) ? "cx-dates" : "cx-dates2");
  let cur = prof;
  if (!["Expérience", "Voyage"].includes(prof) && (c.dates || []).length) $("#cx-dates2").innerHTML = c.dates.map(oxDateRow).join("");
  const apply = () => {
    document.querySelectorAll("[data-cp]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.cp === cur)));
    document.querySelectorAll("[data-cps]").forEach((el) => (el.hidden = !el.dataset.cps.split(" ").includes(cur)));
    $("#cp-nom-l").textContent = { "Expérience": "Prénom et nom", "Voyage": "Prénom et nom", "Entreprise": "Nom de l'entreprise", "Commune": "Commune", "Club": "Nom du club ou de l'association", "Appli": "Nom du client ou de la structure" }[cur];
    $("#c-nom").placeholder = { "Expérience": "Julie Klein", "Voyage": "Romain Bauer", "Entreprise": "Garage Muller", "Commune": "Mairie de Brumath", "Club": "BC Schweighouse Ohlungen", "Appli": "Cabinet Weber" }[cur];
    $("#cp-hint").textContent = { "Expérience": "Ses goûts et ses dates clés te serviront pour chaque proposition.", "Voyage": "Ses envies de voyage, son rythme et ses dates.", "Entreprise": "La taille de l'équipe te donne la formule à proposer.", "Commune": "Ses projets de l'année et la date du vote du budget.", "Club": "Sa saison, ses équipes et ce qu'il veut fêter.", "Appli": "Le besoin, le nombre d'utilisateurs et l'échéance." }[cur];
    const eff = N($("#cx-eff").value), t = oxTier(eff);
    $("#cp-tier").textContent = t ? "Formule conseillée : " + t : "";
  };
  ["cx-dates", "cx-dates2"].forEach((id) => {
    const box = $("#" + id);
    if (!box) return;
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ddel]");
      if (b) b.closest(".ox-date").remove();
    });
  });
  $("#cx-add-date").addEventListener("click", () => $("#cx-dates").insertAdjacentHTML("beforeend", oxDateRow({})));
  $("#cx-add-date2").addEventListener("click", () => $("#cx-dates2").insertAdjacentHTML("beforeend", oxDateRow({})));
  document.querySelectorAll("[data-cp]").forEach((b) => b.addEventListener("click", () => {
    // garder les dates saisies en changeant de profil
    const from = $("#" + datesBox());
    cur = b.dataset.cp;
    const to = $("#" + datesBox());
    if (from !== to && from.children.length && !to.children.length) to.innerHTML = from.innerHTML, from.innerHTML = "";
    apply();
  }));
  $("#cx-eff").addEventListener("input", apply);
  apply();
  const fromIn = $("#c-from");
  if (fromIn) fromIn.addEventListener("input", (e) => {
    const l = convertSources(e.target.value), box = $("#c-from-list");
    box.innerHTML = l.length ? '<div class="list" style="margin-top:8px">' + l.map((x, i) => '<button class="item" type="button" data-cf="' + i + '"><span class="t">' + esc(x.o.kind === "communes" ? "Mairie de " + x.o.nom : x.o.structure || x.o.nom) + '</span><span class="b m">' + esc(x.lab) + '</span><span class="m">' + esc([x.o.ville, x.o.tel, x.o.email].filter(Boolean).join(" · ")) + "</span><span></span></button>").join("") + "</div>" : e.target.value.trim().length > 1 ? '<p class="hint">Rien trouvé.</p>' : "";
    box.querySelectorAll("[data-cf]").forEach((b) => b.addEventListener("click", () => {
      const o = l[Number(b.dataset.cf)].o;
      clientForm({ ...clientFromSource(o), profil: o.kind === "communes" ? "Commune" : cur });
    }));
  });
  $("#c-nom").focus();
  $("#f-client").addEventListener("submit", (e) => {
    e.preventDefault();
    const g = (id) => ($("#" + id) ? $("#" + id).value.trim() : "");
    const besoins = [...document.querySelectorAll('[data-cps]:not([hidden]) [data-cpk="besoins"]:checked')].map((x) => x.value);
    const dates = [...document.querySelectorAll("#" + datesBox() + " .ox-date")].map((r) => ({ k: r.dataset.dk, d: r.querySelector("[data-dd]").value, l: r.querySelector("[data-dl]").value.trim(), r: r.querySelector("[data-dr]").checked })).filter((x) => x.d);
    const perso = ["Expérience", "Voyage"].includes(cur);
    const type = cur === "Appli" ? g("px-atype") || "Professionnel" : CP_PROFILS.find((p) => p[0] === cur)[1];
    const data = {
      ...oxKeep(c),
      profil: cur,
      nom: g("c-nom"), type, source: g("c-source"), parrainId: g("c-parrain"), tel: g("c-tel"), ville: g("c-ville"), adresse: g("c-adr"), email: g("c-email"),
      contact: g("px-contact"), fonction: g("px-fonction"),
      effectif: N(g("cx-eff")) || "", secteur: g("px-secteur"), siret: g("px-siret"),
      population: N(g("px-pop")) || "", voteBudget: g("px-vote"),
      sport: g("px-sport"), licencies: N(g("px-lic")) || "", equipes: N(g("px-equipes")) || "", debutSaison: g("px-saison"),
      destinations: g("px-dest"), periode: g("px-periode"), voyageurs: g("px-voy"), rythme: g("px-rythme"), hebergement: g("px-heb"),
      appliBesoin: g("px-abesoin"), appliUsers: g("px-ausers"), appliEcheance: g("px-aech"),
      besoins,
      anniversaire: perso ? g("c-anniv") : c.anniversaire || "", occasionDate: perso ? g("c-occd") : c.occasionDate || "", occasion: perso ? g("c-occ") : c.occasion || "", cadeaux: perso ? g("c-cadeaux") : c.cadeaux || "",
      allergies: perso ? g("cx-all") : c.allergies || "", aime: perso ? g("cx-aime") : c.aime || "", evite: perso ? g("cx-evite") : c.evite || "", lieux: perso ? g("cx-lieux") : c.lieux || "", style: perso ? g("cx-style") : c.style || "",
      budget: perso ? g("cx-bud") : g("cx-bud2"),
      dates,
      cadeauPret: c.cadeauPret || "", occasionPret: c.occasionPret || "",
      notes: g("c-notes"), origine: c.origine || null, creeLe: c.creeLe || iso()
    };
    if (!formCheck($("#f-client"), [need(!!data.nom, "#c-nom", "le nom du client")])) return;
    if (!c.id && c.origine) {
      (async () => {
        try {
          const ref = await base.collection("clients").add(data);
          if (c.origine.type === "carnet") {
            const k = allContacts().find((x) => x.id === c.origine.id);
            if (k) {
              const { _lot, id, ...dd } = k;
              await base.collection("contacts").doc(id).set({ ...dd, clientId: ref.id });
            }
          } else {
            const r = ntAll().find((x) => x.id === c.origine.id);
            if (r) await ntUpdate(r, { "Notes": [r.notes, "Devenu client Only One le " + fdate(iso())].filter(Boolean).join("\n") }, { notes: [r.notes, "Devenu client Only One le " + fdate(iso())].filter(Boolean).join("\n"), clientId: ref.id });
          }
          toast("Nouveau client : " + data.nom);
          clientSheet({ ...data, id: ref.id });
        } catch (er) {
          toast(errMsg(er));
        }
      })();
      return;
    }
    if (!c.id && !c.fromRdv && !$("#f-client").dataset.dupok) {
      const dd = findDups({ nom: data.nom, tel: data.tel, email: data.email }, null).filter((x) => x.kind === "Client");
      if (dd.length) {
        $("#f-client").dataset.dupok = "1";
        formWarn($("#f-client"), dupBox(dd).replace('<div class="form-err warn">', "").replace(/<\/div>$/, "") + "Touche Enregistrer une seconde fois pour le créer quand même.");
        bindDupBox($("#f-client"), dd);
        return;
      }
    }
    if (!c.id && c.fromRdv) {
      (async () => {
        try {
          const ref = await base.collection("clients").add(data);
          await base.collection("rdv").doc(c.fromRdv).update({ statut: "Converti", clientId: ref.id });
          closeSheet();
          toast("Prospect converti en client");
        } catch (er) {
          toast(errMsg(er));
        }
      })();
      return;
    }
    save("clients", c.id, data, c.id ? "Client mis à jour" : "Client ajouté");
  });
  if (c.id) bindDelete("clients", c.id, "Client");
}
function cpRows(c) {
  const p = cpProfil(c), b = (c.besoins || []).join(", ");
  const R2 = {
    "Entreprise": [["Interlocuteur", [c.contact, c.fonction].filter(Boolean).join(", ")], ["Salariés", c.effectif ? c.effectif + (oxTier(c.effectif) ? " · formule conseillée : " + oxTier(c.effectif) : "") : ""], ["Secteur", c.secteur], ["SIRET", c.siret], ["Intéressé par", b], ["Budget", c.budget]],
    "Commune": [["Interlocuteur", [c.contact, c.fonction].filter(Boolean).join(", ")], ["Habitants", c.population], ["Vote du budget", c.voteBudget], ["Intéressée par", b], ["Budget", c.budget]],
    "Club": [["Interlocuteur", [c.contact, c.fonction].filter(Boolean).join(", ")], ["Sport", c.sport], ["Licenciés", c.licencies], ["Équipes", c.equipes], ["Début de saison", c.debutSaison], ["Intéressé par", b], ["Budget", c.budget]],
    "Voyage": [["Destinations", c.destinations], ["Période", c.periode], ["Voyageurs", c.voyageurs], ["Rythme", c.rythme], ["Hébergement", c.hebergement]],
    "Appli": [["Interlocuteur", [c.contact, c.fonction].filter(Boolean).join(", ")], ["Besoin", c.appliBesoin], ["Utilisateurs", c.appliUsers], ["Échéance", c.appliEcheance], ["Budget", c.budget]]
  }[p] || [];
  return R2.filter((r) => r[1]);
}
