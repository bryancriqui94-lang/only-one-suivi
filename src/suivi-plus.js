// ===== Suivi plus : abonnements, applis, prestataires, préférences, dates clés, avis, carnet de route, mode RDV =====
VIEWS.push("abos", "applis", "prestataires");
HUBS.find((h) => h.k === "ventes").v.push("abos", "applis");
HUBS.find((h) => h.k === "personnes").v.push("prestataires");
SUBL.abos = "Abonnements";
SUBL.applis = "Applis";
SUBL.prestataires = "Prestataires";
state.abonnements = [];
state.applis = [];
state.prestataires = [];
state.loaded.abonnements = false;
state.loaded.applis = false;
state.loaded.prestataires = false;
state.ppcat = "tout";
state.ppsearch = "";
ARM.push("oxabpaid", "oxappaid", "oxcrpaid", "oxabdone");

const OX_FORMULES = [
  { k: "Proximité", m: 149, l: "Moins de 10 salariés", r: "Une fois par trimestre" },
  { k: "Essentiel", m: 390, l: "10 à 40 salariés", r: "Une fois par mois" },
  { k: "Privilège", m: 890, l: "20 à 80 salariés", r: "Tous les quinze jours" },
  { k: "Excellence", m: 1690, l: "Plus de 80 salariés ou sur devis", r: "Chaque semaine" },
  { k: "Sur mesure", m: 0, l: "Formule construite avec le client", r: "" }
];
const OX_RYTHMES = ["Une fois par trimestre", "Une fois par mois", "Tous les quinze jours", "Chaque semaine", "À la demande"];
const OX_AB_ST = ["Actif", "En pause", "Résilié"];
const OX_AP_ST = ["En création", "Livrée", "En pause", "Résiliée"];
const OX_DEM_ST = ["À faire", "En cours", "Faite"];
const OX_ST_CLASS = { "Actif": "st-paid", "Livrée": "st-paid", "En création": "st-devis", "En pause": "st-relance", "Résilié": "st-lost", "Résiliée": "st-lost", "À faire": "st-relance", "En cours": "st-ok", "Faite": "st-done" };
const OX_PP_CATS = ["Restaurant", "Hôtel et gîte", "Bien être", "Activité et loisir", "Transport", "Traiteur et vin", "Photo et vidéo", "Décoration et fleurs", "Animation", "Autre"];
const OX_STYLES = ["Détente", "Gastronomie", "Aventure", "Culture", "Romantique", "Festif", "Famille"];
const OX_QR_URL = "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
const OX_PDF_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";

// ----- Outils -----
function oxKeep(o) {
  const { id, fromRdv, origine, ...k } = o || {};
  return k;
}
function oxAddMonths(s, n) {
  const [y, m, d] = String(s).split("-").map(Number);
  const dt = new Date(y, m - 1 + n, 1, 12);
  const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(d, last));
  return isoOf(dt);
}
const oxMois = (s) => new Date(s + "T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
function oxDues(debut, step, payes, until) {
  if (!debut) return [];
  const t = iso(), out = [];
  for (let i = 0; i < 600; i++) {
    const d = oxAddMonths(debut, step * i);
    if (d > t || (until && d >= until)) break;
    if (!(payes || []).includes(d)) out.push(d);
  }
  return out;
}
function oxNextDue(debut, step, payes, until) {
  if (!debut) return "";
  for (let i = 0; i < 600; i++) {
    const d = oxAddMonths(debut, step * i);
    if (until && d >= until) return "";
    if (!(payes || []).includes(d)) return d;
  }
  return "";
}
const oxClientOpts = (cur) => state.clients.slice().sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr")).map((c) => '<option value="' + esc(c.id) + '" ' + (c.id === cur ? "selected" : "") + ">" + esc(c.nom) + "</option>").join("");
const oxClient = (id) => state.clients.find((c) => c.id === id);
function oxPhone(tel) {
  let d = String(tel || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return "33" + d.slice(1);
  return d;
}
function oxArmDel(btn, fn) {
  if (!btn) return;
  btn.addEventListener("click", async () => {
    if (!btn.classList.contains("armed")) {
      btn.classList.add("armed");
      btn.textContent = "Confirmer la suppression";
      return;
    }
    try {
      await fn();
    } catch (e) {
      toast(errMsg(e));
    }
  });
}
async function oxEncaisser(o) {
  const t = iso(), num = nextFacture(t.slice(0, 4));
  const ref = await base.collection("prestas").add({ clientId: o.clientId || "", clientNom: o.clientNom || "", formuleId: "", formuleNom: o.libelle, univers: o.univers || "Expériences", montant: N(o.montant), date: o.date || t, statut: "Payée", relance: "", paiementDate: t, moyen: "Virement", facture: num, heures: 0, frais: 0, note: "", avisDemande: true, raisonPerte: "", notes: o.notes || "", creeLe: t, ...(o.link || {}) });
  await base.collection("factures").doc(factKey(num)).set({ numero: num, prestaId: ref.id, clientNom: o.clientNom || "", date: t, creeLe: t });
  return num;
}

// ----- Envoyer un message (mail, SMS, WhatsApp) -----
function oxSend(o) {
  const c = o.c || {};
  const mail = String(c.email || "").split(/[,;\/]/)[0].trim(), tel = String(c.tel || "").trim();
  openSheet(head(o.titre || "Message à " + (c.nom || "")) + '<form id="f-ox" novalidate>' + (o.top || "") + (mail ? '<label>Objet du mail<input id="ox-s" value="' + esc(o.objet || "") + '"></label>' : "") + '<label>Message<textarea id="ox-b" class="dr-body">' + esc(o.corps || "") + "</textarea></label>" + '<div class="ox-send">' + (mail ? '<button type="button" class="btn-s p" data-ox="mail">Email</button>' : "") + (tel ? '<button type="button" class="btn-s' + (mail ? "" : " p") + '" data-ox="sms">SMS</button><button type="button" class="btn-s" data-ox="wa">WhatsApp</button>' : "") + '<button type="button" class="btn-s" data-ox="copy">Copier le texte</button></div>' + (!mail && !tel ? '<p class="hint">Pas d\'email ni de téléphone dans la fiche : copie le texte, ou complète la fiche du client.</p>' : '<p class="hint">Rien ne part sans toi : ta messagerie s\'ouvre avec le texte prêt, Spark ajoute ta signature aux mails.</p>') + "</form>" + (o.extra || ""));
  $("#sheet-body").querySelectorAll("[data-ox]").forEach((b) => b.addEventListener("click", async () => {
    const body = $("#ox-b").value, subj = $("#ox-s") ? $("#ox-s").value : "", k = b.dataset.ox;
    if (k === "mail") ooMailto(mail, subj, body);
    if (k === "sms") location.href = "sms:" + tel.replace(/\s/g, "") + "?&body=" + encodeURIComponent(body);
    if (k === "wa") window.open("https://wa.me/" + oxPhone(tel) + "?text=" + encodeURIComponent(body), "_blank");
    if (k === "copy") {
      try {
        await navigator.clipboard.writeText(body);
        toast("Texte copié");
      } catch (e) {
        toast("Copie impossible sur cet appareil");
      }
    }
    if (o.after) {
      try {
        await o.after(k);
      } catch (e) {
      }
    }
  }));
  if (o.bind) o.bind();
}

// ----- Préférences et dates clés du client -----
function oxPrefsFields(c) {
  return '<fieldset><legend>Préférences</legend><div class="row2"><label>Allergies et régime<input id="cx-all" value="' + esc(c.allergies) + '" placeholder="Sans gluten, allergie aux fruits à coque…"></label><label>Budget habituel<input id="cx-bud" value="' + esc(c.budget) + '" placeholder="Autour de 300 € par expérience"></label></div><label>Ce qu\'il aime<textarea id="cx-aime" style="min-height:60px" placeholder="Gastronomie, spa, la Corse, vins nature…">' + esc(c.aime) + '</textarea></label><label>À éviter<input id="cx-evite" value="' + esc(c.evite) + '" placeholder="Foule, longs trajets, fruits de mer…"></label><div class="row2"><label>Lieux et hôtels préférés<input id="cx-lieux" value="' + esc(c.lieux) + '" placeholder="Les Haras, Villa René Lalique…"></label><label>Style<select id="cx-style"><option value="">Choisir</option>' + opts(OX_STYLES, c.style) + '</select></label></div><label>Nombre de salariés (entreprises)<input id="cx-eff" type="number" min="0" inputmode="numeric" value="' + esc(c.effectif || "") + '" placeholder="Pour te conseiller la bonne formule"></label></fieldset>';
}
function oxPrefsRead() {
  const g = (s) => ($(s) ? $(s).value.trim() : "");
  return { allergies: g("#cx-all"), budget: g("#cx-bud"), aime: g("#cx-aime"), evite: g("#cx-evite"), lieux: g("#cx-lieux"), style: g("#cx-style"), effectif: N(g("#cx-eff")) || "", dates: oxDatesRead() };
}
const oxDateRow = (x) => '<div class="ox-date" data-dk="' + esc(x.k || Math.random().toString(36).slice(2, 8)) + '"><input type="date" data-dd value="' + esc(x.d || "") + '" aria-label="Date"><input data-dl value="' + esc(x.l || "") + '" placeholder="Fin d\'année, mariage, séminaire…" aria-label="Laquelle"><label class="check"><input type="checkbox" data-dr ' + (x.r === false ? "" : "checked") + '> Chaque année</label><button type="button" class="chip" data-ddel>Retirer</button></div>';
function oxDatesFields(c) {
  return '<div id="cx-dates" style="display:grid;gap:8px">' + (c.dates || []).map(oxDateRow).join("") + '</div><button type="button" class="chip" id="cx-add-date" style="justify-self:start">Ajouter une date clé</button>';
}
function oxBindDates() {
  const box = $("#cx-dates");
  if (!box) return;
  $("#cx-add-date").addEventListener("click", () => {
    box.insertAdjacentHTML("beforeend", oxDateRow({}));
    box.lastElementChild.querySelector("[data-dd]").focus();
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ddel]");
    if (b) b.closest(".ox-date").remove();
  });
}
function oxDatesRead() {
  return [...document.querySelectorAll("#cx-dates .ox-date")].map((r) => ({ k: r.dataset.dk, d: r.querySelector("[data-dd]").value, l: r.querySelector("[data-dl]").value.trim(), r: r.querySelector("[data-dr]").checked })).filter((x) => x.d);
}
function oxGiftDates(c, t) {
  const out = [];
  (c.dates || []).forEach((x) => {
    if (!x.d) return;
    const d = x.r === false ? (x.d >= t ? x.d : null) : nextOccur(x.d);
    if (!d) return;
    const flag = "dp_" + x.k;
    out.push({ kind: "date", d, flag, label: (x.l || "Date importante") + " de " + c.nom, done: c[flag] === d, days: daysBetween(t, d) });
  });
  return out;
}
function oxLastSigned(cid) {
  return state.prestas.filter((p) => p.clientId === cid && SIGNE.includes(p.statut) && p.date && !p.abonnementId && !p.appliId).sort((a, b) => b.date.localeCompare(a.date));
}
function oxClientExtra(c) {
  const rows = [["Allergies et régime", c.allergies], ["Aime", c.aime], ["À éviter", c.evite], ["Budget habituel", c.budget], ["Lieux préférés", c.lieux], ["Style", c.style], ["Salariés", c.effectif ? c.effectif + " · formule conseillée : " + oxTier(c.effectif) : ""]].filter((r) => r[1]);
  const vecu = [...new Set(oxLastSigned(c.id).map((p) => formuleName(p)))];
  const ab = state.abonnements.filter((a) => a.clientId === c.id && a.statut !== "Résilié"), ap = state.applis.filter((a) => a.clientId === c.id && a.statut !== "Résiliée");
  const dates = oxGiftDates(c, iso()).sort((a, b) => a.days - b.days);
  let h = "";
  if (rows.length || vecu.length || dates.length) h += '<div class="cinfo ox-prefs">' + rows.map((r) => '<div><span class="k">' + esc(r[0]) + " </span>" + esc(r[1]) + "</div>").join("") + dates.map((g) => '<div><span class="k">' + esc(g.label.replace(" de " + c.nom, "")) + " </span>" + fday(g.d) + "</div>").join("") + (vecu.length ? '<div><span class="k">Déjà vécu </span>' + esc(vecu.join(", ")) + "</div>" : "") + "</div>";
  if (ab.length || ap.length) h += '<div class="list" style="margin-bottom:12px">' + ab.map((a) => '<button class="item" type="button" data-oxab="' + esc(a.id) + '"><span class="t">Abonnement ' + esc(a.formule) + '</span><span class="a">' + eur(oxAbMensuel(a)) + ' / mois</span><span class="m">' + (a.fin ? "Jusqu'au " + fdate(a.fin) : "") + '</span><span class="b"><span class="pill ' + (OX_ST_CLASS[a.statut] || "") + '">' + esc(a.statut) + "</span></span></button>").join("") + ap.map((a) => '<button class="item" type="button" data-oxap="' + esc(a.id) + '"><span class="t">Appli ' + esc(a.nom) + '</span><span class="a">' + (N(a.abonnement) ? eur(a.abonnement) + " / mois" : "") + '</span><span class="m">' + esc(a.url || "") + '</span><span class="b"><span class="pill ' + (OX_ST_CLASS[a.statut] || "") + '">' + esc(a.statut) + "</span></span></button>").join("") + "</div>";
  return h;
}
function oxBindClientSheet(c) {
  const sb = $("#sheet-body");
  sb.querySelectorAll("[data-oxab]").forEach((b) => b.addEventListener("click", () => abForm(state.abonnements.find((x) => x.id === b.dataset.oxab))));
  sb.querySelectorAll("[data-oxap]").forEach((b) => b.addEventListener("click", () => apForm(state.applis.find((x) => x.id === b.dataset.oxap))));
  const m = $("#c-rdvmode");
  if (m) m.addEventListener("click", () => oxRdvMode({ c }));
}

// ----- Avis -----
const oxAvisDelai = () => Math.max(0, N(R().avisDelai) || 2);
function oxAvisText(c, p) {
  const lien = R().lienAvis;
  return bonjour(c) + "\n\nMerci encore de m'avoir confié " + formuleName(p) + ". J'espère que vous en gardez un beau souvenir.\n\nSi vous avez deux minutes, votre avis m'aiderait beaucoup à faire connaître Only One" + (lien ? ", vous pouvez le laisser ici : " + lien : " : vous pouvez simplement me répondre avec quelques mots.") + "\n\nAu plaisir de vous faire vivre une prochaine expérience,\nBryan";
}
function oxAvisSheet(p) {
  if (!p) return;
  const c = clientOf(p) || { nom: clientName(p) };
  const extra = '<section class="panel" style="margin-top:16px"><h2>Son retour</h2><form id="f-oxret" novalidate><div class="row2"><label>Note du client<select id="ox-note"><option value="">Pas encore</option>' + [5, 4, 3, 2, 1].map((n) => '<option value="' + n + '" ' + (String(p.note) === String(n) ? "selected" : "") + ">" + n + " / 5</option>").join("") + '</select></label><label class="check" style="align-self:end;padding-bottom:10px"><input id="ox-avisg" type="checkbox" ' + (p.avisGoogle ? "checked" : "") + "> Avis Google laissé</label></div><label>Ce qu'il a dit<textarea id=\"ox-tem\" placeholder=\"Ses mots, tels quels : ils peuvent devenir un témoignage\">" + esc(p.temoignage) + '</textarea></label><label class="check"><input id="ox-temok" type="checkbox" ' + (p.temoignageOk ? "checked" : "") + '> Il accepte que je publie ce témoignage</label><div class="actions"><span></span><button class="primary" type="submit">Enregistrer son retour</button></div></form></section><section class="panel" style="margin-top:12px"><h2>QR code</h2><p class="hint">À montrer sur ton téléphone ou à glisser imprimé dans un coffret : il ouvre directement ta page d\'avis Google.</p><div class="ox-qr"><img id="ox-qr-img" alt="QR code vers ta page d\'avis Google"></div><div class="ox-send"><button type="button" class="btn-s" id="ox-qr-dl">Carte QR code en PNG</button></div></section>';
  oxSend({
    c, titre: "Avis de " + (c.nom || ""), objet: "Merci pour votre confiance", corps: oxAvisText(c, p), extra,
    top: p.avisDemande ? '<p class="hint">Demande déjà envoyée' + (p.avisDemandeLe ? " le " + fdate(p.avisDemandeLe) : "") + (p.avisAuto ? " (brouillon préparé par ton agent)" : "") + ".</p>" : "",
    after: async (k) => {
      if (k !== "copy" || !p.avisDemande) await base.collection("prestas").doc(p.id).update({ avisDemande: true, avisDemandeLe: iso() });
    },
    bind: () => {
      oxQrInto($("#ox-qr-img"));
      $("#ox-qr-dl").addEventListener("click", oxQrCardDownload);
      $("#f-oxret").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await base.collection("prestas").doc(p.id).update({ note: $("#ox-note").value ? N($("#ox-note").value) : "", avisGoogle: $("#ox-avisg").checked, temoignage: $("#ox-tem").value.trim(), temoignageOk: $("#ox-temok").checked, avisDemande: true });
          closeSheet();
          toast("Retour enregistré");
        } catch (er) {
          toast(errMsg(er));
        }
      });
    }
  });
}
async function oxQrCanvas(text, size) {
  await loadScript(OX_QR_URL);
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const n = q.getModuleCount(), m = 2, cell = Math.max(2, Math.floor(size / (n + 2 * m))), s = cell * (n + 2 * m);
  const cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const x = cv.getContext("2d");
  x.fillStyle = "#FFFFFF";
  x.fillRect(0, 0, s, s);
  x.fillStyle = "#2A0D17";
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + m) * cell, (r + m) * cell, cell, cell);
  return cv;
}
async function oxQrInto(img) {
  const lien = R().lienAvis;
  if (!img) return;
  if (!lien) {
    img.replaceWith(Object.assign(document.createElement("p"), { className: "hint", textContent: "Ajoute le lien de ta page d'avis Google dans Argent, Compta, Réglages." }));
    return;
  }
  try {
    img.src = (await oxQrCanvas(lien, 360)).toDataURL("image/png");
  } catch (e) {
    img.replaceWith(Object.assign(document.createElement("p"), { className: "hint", textContent: "Le QR code n'a pas pu être généré. Vérifie ta connexion." }));
  }
}
function oxWrap(ctx, text, maxW) {
  const out = [];
  String(text || "").split("\n").forEach((para) => {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push("");
      return;
    }
    let line = "";
    words.forEach((w) => {
      const tl = line ? line + " " + w : w;
      if (ctx.measureText(tl).width > maxW && line) {
        out.push(line);
        line = w;
      } else line = tl;
    });
    out.push(line);
  });
  return out;
}
function oxBrand(ctx, cx, y, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = "600 26px Poppins";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  try { ctx.letterSpacing = "12px"; } catch (e) {}
  ctx.fillText("ONLY  ◆  ONE", cx + 6, y);
  ctx.restore();
}
function oxWineBg(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  g.addColorStop(0, "#6E3647");
  g.addColorStop(0.45, "#5C1A2E");
  g.addColorStop(1, "#3A1220");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}
async function oxQrCardDownload() {
  const lien = R().lienAvis;
  if (!lien) return toast("Ajoute d'abord le lien de ta page d'avis Google dans les réglages");
  try {
    await gcFontsReady();
    const W = 1200, H = 1600, cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const x = cv.getContext("2d");
    x.fillStyle = "#F6F4F0";
    x.fillRect(0, 0, W, H);
    oxWineBg(x, 0, 0, W, 520);
    oxBrand(x, W / 2, 120, "#DCC6A8");
    x.textAlign = "center";
    x.fillStyle = "#F4EBDD";
    x.font = "italic 500 96px Lora";
    x.fillText("Votre avis compte", W / 2, 300);
    x.fillStyle = "rgba(240,238,234,.85)";
    x.font = "300 34px Poppins";
    x.fillText("Scannez ce code pour laisser un avis Google", W / 2, 400);
    x.fillText("en moins d'une minute.", W / 2, 448);
    const qr = await oxQrCanvas(lien, 620), s = qr.width, qx = (W - s) / 2, qy = 620;
    x.save();
    x.shadowColor = "rgba(58,18,32,.18)";
    x.shadowBlur = 40;
    x.shadowOffsetY = 14;
    x.fillStyle = "#FFFFFF";
    x.beginPath();
    x.roundRect(qx - 40, qy - 40, s + 80, s + 80, 36);
    x.fill();
    x.restore();
    x.drawImage(qr, qx, qy);
    x.strokeStyle = "#C4A584";
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(W / 2 - 60, qy + s + 110);
    x.lineTo(W / 2 + 60, qy + s + 110);
    x.stroke();
    x.fillStyle = "#3A1220";
    x.font = "italic 500 46px Lora";
    x.fillText("Merci pour votre confiance", W / 2, qy + s + 190);
    x.fillStyle = "#77706F";
    x.font = "400 28px Poppins";
    x.fillText("Vivez. Je m'occupe du reste.", W / 2, qy + s + 250);
    cSavePng(cv, "OnlyOne_QR_Avis_Google");
  } catch (e) {
    toast("Le QR code n'a pas pu être généré");
  }
}

// ----- Abonnements entreprise -----
const oxAbStep = (a) => (a.paiement === "Annuel" ? 12 : 1);
const oxAbEch = (a) => (a.paiement === "Annuel" ? N(a.montantAnnuel) || N(a.montant) * 10 : N(a.montant));
const oxAbMensuel = (a) => (a.paiement === "Annuel" ? oxAbEch(a) / 12 : N(a.montant));
const oxAbDues = (a) => (a.statut === "Actif" ? oxDues(a.debut, oxAbStep(a), a.payes, a.reconduction ? "" : a.fin) : []);
function oxTier(eff) {
  eff = N(eff);
  if (!eff) return "";
  return eff < 10 ? "Proximité" : eff <= 40 ? "Essentiel" : eff <= 80 ? "Privilège" : "Excellence";
}
function oxUpgrade(a) {
  const c = oxClient(a.clientId), ord = OX_FORMULES.map((f) => f.k), t = c && oxTier(c.effectif);
  if (!t || a.formule === "Sur mesure") return "";
  return ord.indexOf(t) > ord.indexOf(a.formule) ? t : "";
}
function renderAbos(v) {
  const act = state.abonnements.filter((a) => a.statut === "Actif");
  const mrr = act.reduce((s, a) => s + oxAbMensuel(a), 0);
  const dues = state.abonnements.flatMap((a) => oxAbDues(a).map((d) => ({ a, d })));
  const t = iso(), soon = act.filter((a) => a.fin && daysBetween(t, a.fin) <= 60 && daysBetween(t, a.fin) >= -30);
  const list = state.abonnements.slice().sort((a, b) => OX_AB_ST.indexOf(a.statut) - OX_AB_ST.indexOf(b.statut) || String(a.clientNom).localeCompare(String(b.clientNom), "fr"));
  const row = (a) => {
    const nx = oxNextDue(a.debut, oxAbStep(a), a.payes, a.reconduction ? "" : a.fin), up = oxUpgrade(a), late = oxAbDues(a).length;
    return '<button type="button" class="item" data-oxab="' + esc(a.id) + '"><span class="t">' + esc(a.clientNom || "Client") + " · " + esc(a.formule) + '</span><span class="a">' + eur(oxAbEch(a)) + (a.paiement === "Annuel" ? " / an" : " / mois") + '</span><span class="m">' + (late ? "<em>" + plural(late, "échéance") + " à encaisser</em> · " : nx && a.statut === "Actif" ? "Prochaine échéance le " + fdate(nx) + " · " : "") + (a.fin ? (a.reconduction ? "Reconduit le " : "Fin le ") + fdate(a.fin) : "") + (up ? " · passer en " + up : "") + '</span><span class="b"><span class="pill ' + (OX_ST_CLASS[a.statut] || "") + '">' + esc(a.statut) + "</span></span></button>";
  };
  v.innerHTML = '<div class="head"><div><h1>Abonnements</h1><p class="sub">Tes formules entreprise : échéances, renouvellements et montées en gamme.</p></div></div><section class="kpis"><div class="kpi lead"><div class="l">Revenu mensuel récurrent</div><div class="v">' + eur(mrr) + '</div><div class="s">' + plural(act.length, "abonnement") + " actif" + (act.length > 1 ? "s" : "") + '</div></div><div class="kpi"><div class="l">Sur 12 mois</div><div class="v">' + eur(mrr * 12) + '</div><div class="s">si tout est reconduit</div></div><div class="kpi"><div class="l">À encaisser</div><div class="v">' + eur(dues.reduce((s, x) => s + oxAbEch(x.a), 0)) + '</div><div class="s">' + plural(dues.length, "échéance") + '</div></div><div class="kpi"><div class="l">À renouveler</div><div class="v">' + soon.length + '</div><div class="s">dans les 60 jours</div></div></section><button class="dict" type="button" id="ab-new"><span class="di"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10"/><circle cx="18.5" cy="17" r="2.5"/></svg></span><span><b>Nouvel abonnement</b><small>Proximité 149 €, Essentiel 390 €, Privilège 890 €, Excellence dès 1 690 € par mois. En annuel, 2 mois offerts.</small></span></button>' + (list.length ? '<section><div class="list">' + list.map(row).join("") + "</div></section>" : '<div class="empty"><p class="q">Aucun abonnement pour l\'instant</p><p>Dès qu\'une entreprise signe une formule, ajoute la ici : l\'appli te rappellera chaque échéance et le renouvellement.</p></div>');
  $("#ab-new").addEventListener("click", () => abForm());
  v.querySelectorAll("[data-oxab]").forEach((b) => b.addEventListener("click", () => abForm(state.abonnements.find((x) => x.id === b.dataset.oxab))));
}
function abForm(a) {
  a = a || {};
  const f0 = OX_FORMULES.find((f) => f.k === (a.formule || "Essentiel"));
  const dues = a.id ? oxAbDues(a) : [];
  const payes = (a.payes || []).slice().sort().reverse().slice(0, 4);
  openSheet(head(a.id ? "Abonnement " + (a.clientNom || "") : "Nouvel abonnement") + '<form id="f-ab" novalidate><label>Client<select id="ab-c"><option value="">Choisir un client</option>' + oxClientOpts(a.clientId) + '</select></label><div class="row2"><label>Formule<select id="ab-f">' + opts(OX_FORMULES.map((f) => f.k), f0.k) + '</select></label><label>Prix mensuel (€)<input id="ab-m" type="number" min="0" step="any" inputmode="decimal" value="' + esc(a.montant != null ? a.montant : f0.m) + '"></label></div><p class="hint" id="ab-fh"></p><div class="row2"><label>Paiement<select id="ab-p">' + opts(["Mensuel", "Annuel"], a.paiement || "Mensuel") + '</select></label><label id="ab-an-l">Prix annuel (€)<input id="ab-an" type="number" min="0" step="any" inputmode="decimal" value="' + esc(a.montantAnnuel || "") + '"></label></div><div class="row2"><label>Début<input id="ab-d" type="date" value="' + esc(a.debut || iso()) + '"></label><label>Engagement (mois)<input id="ab-du" type="number" min="1" value="' + esc(a.duree || 12) + '"></label></div><div class="row2"><label>Fin d\'engagement<input id="ab-fin" type="date" value="' + esc(a.fin || "") + '"></label><label>Statut<select id="ab-st">' + opts(OX_AB_ST, a.statut || "Actif") + '</select></label></div><label class="check"><input id="ab-rec" type="checkbox" ' + (a.reconduction === false ? "" : "checked") + '> Reconduction tacite à la fin de l\'engagement</label><div class="row2"><label>Présence sur site<select id="ab-r">' + opts(OX_RYTHMES, a.rythme || f0.r) + '</select></label><label>Jour habituel<input id="ab-j" value="' + esc(a.jour || "") + '" placeholder="2e et 4e mardi"></label></div><label>Notes<textarea id="ab-n" placeholder="Interlocuteur, services préférés, accès au site…">' + esc(a.notes) + "</textarea></label>" + (a.id ? '<fieldset><legend>Échéances</legend>' + (dues.length ? dues.map((d) => '<div class="ox-line"><span>' + esc(oxMois(d)) + " · " + eur(oxAbEch(a)) + '</span><button type="button" class="btn-s p" data-abpay="' + d + '">Marquer payé</button></div>').join("") : '<p class="hint">Rien à encaisser pour l\'instant.</p>') + (payes.length ? '<p class="hint">Payées : ' + payes.map((d) => esc(oxMois(d))).join(", ") + ". Chaque paiement crée sa presta Payée et son numéro de facture, il compte donc dans ta compta.</p>" : "") + "</fieldset>" : "") + '<div class="actions">' + (a.id ? '<button class="danger" type="button" id="ab-del">Supprimer</button>' : "<span></span>") + '<span style="display:flex;gap:8px;flex-wrap:wrap">' + (a.id ? '<button class="btn-s" type="button" id="ab-msg">Message de renouvellement</button>' : "") + '<button class="primary" type="submit">Enregistrer</button></span></div></form>');
  const sync = (fromF) => {
    const f = OX_FORMULES.find((x) => x.k === $("#ab-f").value);
    if (fromF && f.m) $("#ab-m").value = f.m;
    if (fromF && f.r) $("#ab-r").value = f.r;
    const an = $("#ab-p").value === "Annuel";
    $("#ab-an-l").hidden = !an;
    if (an && (!$("#ab-an").value || fromF)) $("#ab-an").value = Math.round(N($("#ab-m").value) * 10);
    const fin = $("#ab-d").value ? oxAddMonths($("#ab-d").value, N($("#ab-du").value) || 12) : "";
    if (!a.fin || fromF === "dates") $("#ab-fin").value = fin;
    const c = oxClient($("#ab-c").value), tier = c && oxTier(c.effectif);
    $("#ab-fh").textContent = f.l + (an ? " · en annuel : " + eur(N($("#ab-an").value)) + ", soit 2 mois offerts" : "") + (tier && tier !== f.k ? " · pour " + c.effectif + " salariés, la formule conseillée est " + tier : "");
  };
  sync(false);
  $("#ab-f").addEventListener("change", () => sync(true));
  $("#ab-p").addEventListener("change", () => sync(false));
  $("#ab-m").addEventListener("input", () => {
    if ($("#ab-p").value === "Annuel") $("#ab-an").value = Math.round(N($("#ab-m").value) * 10);
    sync(false);
  });
  $("#ab-c").addEventListener("change", () => sync(false));
  ["#ab-d", "#ab-du"].forEach((s) => $(s).addEventListener("change", () => sync("dates")));
  $("#sheet-body").querySelectorAll("[data-abpay]").forEach((b) => b.addEventListener("click", () => oxAct("oxabpaid", a.id + "|" + b.dataset.abpay, b)));
  const msg = $("#ab-msg");
  if (msg) msg.addEventListener("click", () => oxAbRenewMsg(a));
  $("#f-ab").addEventListener("submit", async (e) => {
    e.preventDefault();
    const c = oxClient($("#ab-c").value);
    if (!formCheck($("#f-ab"), [need(!!c, "#ab-c", "le client")])) return;
    const data = { ...oxKeep(a), clientId: c.id, clientNom: c.nom, formule: $("#ab-f").value, montant: N($("#ab-m").value), paiement: $("#ab-p").value, montantAnnuel: $("#ab-p").value === "Annuel" ? N($("#ab-an").value) : 0, debut: $("#ab-d").value, duree: N($("#ab-du").value) || 12, fin: $("#ab-fin").value, reconduction: $("#ab-rec").checked, statut: $("#ab-st").value, rythme: $("#ab-r").value, jour: $("#ab-j").value.trim(), notes: $("#ab-n").value.trim(), payes: a.payes || [], creeLe: a.creeLe || iso() };
    save("abonnements", a.id, data, a.id ? "Abonnement mis à jour" : "Abonnement ajouté");
  });
  oxArmDel($("#ab-del"), async () => {
    await base.collection("abonnements").doc(a.id).delete();
    closeSheet();
    toast("Abonnement supprimé");
  });
}
function oxAbRenewMsg(a) {
  const c = oxClient(a.clientId) || { nom: a.clientNom };
  const up = oxUpgrade(a);
  oxSend({ c, titre: "Renouvellement · " + (c.nom || ""), objet: "Votre formule Only One " + a.formule, corps: bonjour(c) + "\n\nNotre année ensemble avec la formule " + a.formule + " arrive à son terme le " + fdate(a.fin) + ". Merci pour votre confiance, c'est un vrai plaisir d'être présent chez vous.\n\nJ'aimerais faire le point avec vous quelques minutes : ce que vos équipes ont le plus apprécié, et ce qu'on pourrait faire de mieux l'an prochain." + (up ? " Avec la taille de votre équipe, la formule " + up + " pourrait aussi vous intéresser, je vous la présente volontiers." : "") + "\n\nQuel moment vous conviendrait ? Vous pouvez aussi réserver un créneau ici : https://" + CAL_LINK + "\n\nBien à vous,", after: async (k) => {
    if (k !== "copy") await base.collection("abonnements").doc(a.id).update({ renouvVu: a.fin });
  } });
}

// ----- Applis vendues -----
const oxApStep = (a) => (a.paiement === "Annuel" ? 12 : 1);
const oxApEch = (a) => (a.paiement === "Annuel" ? N(a.abonnement) * 12 : N(a.abonnement));
const oxApDues = (a) => (["Livrée"].includes(a.statut) && N(a.abonnement) ? oxDues(a.debutAbo, oxApStep(a), a.payes) : []);
function renderApplis(v) {
  const live = state.applis.filter((a) => a.statut === "Livrée");
  const mrr = live.reduce((s, a) => s + N(a.abonnement), 0);
  const y = iso().slice(0, 4);
  const crea = state.prestas.filter((p) => p.appliId && p.creation && (p.paiementDate || "").startsWith(y)).reduce((s, p) => s + N(p.montant), 0);
  const open = state.applis.reduce((s, a) => s + (a.demandes || []).filter((d) => d.statut !== "Faite").length, 0);
  const row = (a) => {
    const late = oxApDues(a).length, op = (a.demandes || []).filter((d) => d.statut !== "Faite").length;
    return '<button type="button" class="item" data-oxap="' + esc(a.id) + '"><span class="t">' + esc(a.nom || "Appli") + " · " + esc(a.clientNom || "") + '</span><span class="a">' + (N(a.abonnement) ? eur(a.abonnement) + " / mois" : "") + '</span><span class="m">' + [late ? "<em>" + plural(late, "échéance") + " à encaisser</em>" : "", N(a.fraisCreation) && !a.creationPayee ? "<em>création de " + eur(a.fraisCreation) + " à encaisser</em>" : "", op ? plural(op, "demande") + " en cours" : "", a.livraison ? "Livrée le " + fdate(a.livraison) : ""].filter(Boolean).join(" · ") + '</span><span class="b"><span class="pill ' + (OX_ST_CLASS[a.statut] || "") + '">' + esc(a.statut) + "</span></span></button>";
  };
  v.innerHTML = '<div class="head"><div><h1>Applis</h1><p class="sub">Les applis que tu crées pour tes clients : création, abonnement et demandes d\'évolution.</p></div></div><section class="kpis"><div class="kpi lead"><div class="l">Abonnements applis</div><div class="v">' + eur(mrr) + '</div><div class="s">par mois · ' + plural(live.length, "appli") + " en service</div></div><div class=\"kpi\"><div class=\"l\">Créations encaissées</div><div class=\"v\">" + eur(crea) + '</div><div class="s">en ' + y + '</div></div><div class="kpi"><div class="l">Demandes en cours</div><div class="v">' + open + '</div><div class="s">évolutions et corrections</div></div></section><button class="dict" type="button" id="ap-new"><span class="di"><svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg></span><span><b>Nouvelle appli</b><small>Frais de création, abonnement mensuel, demandes du client : tout au même endroit.</small></span></button>' + (state.applis.length ? '<section><div class="list">' + state.applis.slice().sort((a, b) => OX_AP_ST.indexOf(a.statut) - OX_AP_ST.indexOf(b.statut)).map(row).join("") + "</div></section>" : '<div class="empty"><p class="q">Aucune appli suivie pour l\'instant</p><p>Ajoute ici chaque appli vendue pour ne rater ni une facture ni une demande d\'évolution.</p></div>');
  $("#ap-new").addEventListener("click", () => apForm());
  v.querySelectorAll("[data-oxap]").forEach((b) => b.addEventListener("click", () => apForm(state.applis.find((x) => x.id === b.dataset.oxap))));
}
const oxDemRow = (d) => '<div class="ox-dem" data-dk="' + esc(d.k || Math.random().toString(36).slice(2, 8)) + '"><input data-dt value="' + esc(d.t || "") + '" placeholder="Ajouter un export PDF, corriger un bouton…" aria-label="Demande"><select data-ds aria-label="Statut">' + opts(OX_DEM_ST, d.statut || "À faire") + '</select><input data-dm type="number" min="0" step="any" inputmode="decimal" value="' + esc(d.montant || "") + '" placeholder="€ si facturée" aria-label="Montant"><button type="button" class="chip" data-ddel>Retirer</button><input type="hidden" data-dd value="' + esc(d.d || iso()) + '"></div>';
function apForm(a) {
  a = a || {};
  const dues = a.id ? oxApDues(a) : [];
  openSheet(head(a.id ? a.nom || "Appli" : "Nouvelle appli") + '<form id="f-ap" novalidate><div class="row2"><label>Nom de l\'appli<input id="ap-n" value="' + esc(a.nom) + '" placeholder="Gestion de patrimoine"></label><label>Client<select id="ap-c"><option value="">Choisir un client</option>' + oxClientOpts(a.clientId) + '</select></label></div><label>Adresse de l\'appli<input id="ap-u" type="url" inputmode="url" value="' + esc(a.url) + '" placeholder="https://…"></label><div class="row2"><label>Statut<select id="ap-st">' + opts(OX_AP_ST, a.statut || "En création") + '</select></label><label>Livrée le<input id="ap-l" type="date" value="' + esc(a.livraison || "") + '"></label></div><fieldset><legend>Ce que tu factures</legend><div class="row2"><label>Frais de création (€)<input id="ap-fc" type="number" min="0" step="any" inputmode="decimal" value="' + esc(a.fraisCreation || "") + '"></label><label>Abonnement mensuel (€)<input id="ap-ab" type="number" min="0" step="any" inputmode="decimal" value="' + esc(a.abonnement || "") + '"></label></div><div class="row2"><label>Début de l\'abonnement<input id="ap-d" type="date" value="' + esc(a.debutAbo || "") + '"></label><label>Paiement<select id="ap-p">' + opts(["Mensuel", "Annuel"], a.paiement || "Mensuel") + "</select></label></div>" + (a.id && N(a.fraisCreation) ? (a.creationPayee ? '<p class="hint">Création encaissée.</p>' : '<div class="ox-line"><span>Création · ' + eur(a.fraisCreation) + '</span><button type="button" class="btn-s p" id="ap-crpay">Marquer payée</button></div>') : "") + dues.map((d) => '<div class="ox-line"><span>Abonnement ' + esc(oxMois(d)) + " · " + eur(oxApEch(a)) + '</span><button type="button" class="btn-s p" data-appay="' + d + '">Marquer payé</button></div>').join("") + '<p class="hint">Chaque encaissement crée une presta Payée avec son numéro de facture.</p></fieldset><fieldset><legend>Demandes d\'évolution</legend><div id="ap-dems" style="display:grid;gap:8px">' + (a.demandes || []).map(oxDemRow).join("") + '</div><button type="button" class="chip" id="ap-add-dem" style="justify-self:start">Ajouter une demande</button></fieldset><label>Notes<textarea id="ap-no" placeholder="Hébergement, accès, données du client, maintenance…">' + esc(a.notes) + '</textarea></label><div class="actions">' + (a.id ? '<button class="danger" type="button" id="ap-del">Supprimer</button>' : "<span></span>") + '<button class="primary" type="submit">Enregistrer</button></div></form>');
  const box = $("#ap-dems");
  $("#ap-add-dem").addEventListener("click", () => {
    box.insertAdjacentHTML("beforeend", oxDemRow({}));
    box.lastElementChild.querySelector("[data-dt]").focus();
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ddel]");
    if (b) b.closest(".ox-dem").remove();
  });
  const cr = $("#ap-crpay");
  if (cr) cr.addEventListener("click", () => oxAct("oxcrpaid", a.id, cr));
  $("#sheet-body").querySelectorAll("[data-appay]").forEach((b) => b.addEventListener("click", () => oxAct("oxappaid", a.id + "|" + b.dataset.appay, b)));
  $("#f-ap").addEventListener("submit", (e) => {
    e.preventDefault();
    const c = oxClient($("#ap-c").value);
    if (!formCheck($("#f-ap"), [need(!!$("#ap-n").value.trim(), "#ap-n", "le nom de l'appli"), need(!!c, "#ap-c", "le client")])) return;
    const demandes = [...box.querySelectorAll(".ox-dem")].map((r) => ({ k: r.dataset.dk, t: r.querySelector("[data-dt]").value.trim(), statut: r.querySelector("[data-ds]").value, montant: N(r.querySelector("[data-dm]").value) || "", d: r.querySelector("[data-dd]").value })).filter((x) => x.t);
    const data = { ...oxKeep(a), nom: $("#ap-n").value.trim(), clientId: c.id, clientNom: c.nom, url: $("#ap-u").value.trim(), statut: $("#ap-st").value, livraison: $("#ap-l").value, fraisCreation: N($("#ap-fc").value), abonnement: N($("#ap-ab").value), debutAbo: $("#ap-d").value || ($("#ap-l").value && N($("#ap-ab").value) ? $("#ap-l").value : ""), paiement: $("#ap-p").value, demandes, notes: $("#ap-no").value.trim(), payes: a.payes || [], creationPayee: !!a.creationPayee, creeLe: a.creeLe || iso() };
    save("applis", a.id, data, a.id ? "Appli mise à jour" : "Appli ajoutée");
  });
  oxArmDel($("#ap-del"), async () => {
    await base.collection("applis").doc(a.id).delete();
    closeSheet();
    toast("Appli supprimée");
  });
}

// ----- Prestataires -----
function renderPrestataires(v) {
  const q = state.ppsearch.trim().toLowerCase(), cat = state.ppcat;
  let list = state.prestataires.slice().sort((a, b) => N(b.note) - N(a.note) || String(a.nom).localeCompare(String(b.nom), "fr"));
  if (cat !== "tout") list = list.filter((p) => p.categorie === cat);
  if (q) list = list.filter((p) => [p.nom, p.ville, p.contact, p.tarifs, p.notes, p.categorie].join(" ").toLowerCase().includes(q));
  const used = OX_PP_CATS.filter((c) => state.prestataires.some((p) => p.categorie === c));
  const chip = (l, val) => '<button type="button" class="chip" aria-pressed="' + (val === cat) + '" data-ppc="' + esc(val) + '">' + esc(l) + "</button>";
  const stars = (n) => (N(n) ? "★".repeat(N(n)) + '<span style="opacity:.3">' + "★".repeat(5 - N(n)) + "</span>" : "");
  v.innerHTML = '<div class="head"><div><h1>Prestataires</h1><p class="sub">Tes partenaires de terrain, tes tarifs négociés et ta commission.</p></div></div><button class="dict" type="button" id="pp-new"><span class="di"><svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V9l7-5 7 5v12M9.5 21v-6h5v6"/></svg></span><span><b>Nouveau prestataire</b><small>Restaurant, hôtel, chauffeur, masseur… avec ton contact direct et tes conditions.</small></span></button><input class="search" id="pp-q" data-keep type="search" placeholder="Chercher un nom, une ville, un tarif…" value="' + esc(state.ppsearch) + '" autocomplete="off">' + (used.length > 1 ? '<div class="tools">' + chip("Tous", "tout") + used.map((c) => chip(c, c)).join("") + "</div>" : "") + (list.length ? '<section><div class="list">' + list.map((p) => '<button type="button" class="item" data-oxpp="' + esc(p.id) + '"><span class="t">' + esc(p.nom) + '</span><span class="a ox-stars">' + stars(p.note) + '</span><span class="m">' + esc([p.categorie, p.ville, N(p.commission) ? "commission " + String(p.commission).replace(".", ",") + " %" : "", p.contact].filter(Boolean).join(" · ")) + '</span><span class="b"></span></button>').join("") + "</div></section>" : '<div class="empty"><p class="q">' + (state.prestataires.length ? "Aucun résultat" : "Aucun prestataire pour l'instant") + "</p><p>" + (state.prestataires.length ? "Essaie un autre mot." : "Ajoute tes partenaires : tu les retrouveras aussi dans tes carnets de route.") + "</p></div>");
  $("#pp-new").addEventListener("click", () => ppForm());
  $("#pp-q").addEventListener("input", (e) => {
    state.ppsearch = e.target.value;
    render();
  });
  v.querySelectorAll("[data-ppc]").forEach((b) => b.addEventListener("click", () => {
    state.ppcat = b.dataset.ppc;
    render();
  }));
  v.querySelectorAll("[data-oxpp]").forEach((b) => b.addEventListener("click", () => ppForm(state.prestataires.find((x) => x.id === b.dataset.oxpp))));
}
function ppForm(p) {
  p = p || {};
  const n = N(p.note);
  openSheet(head(p.id ? p.nom : "Nouveau prestataire") + '<form id="f-pp" novalidate><div class="row2"><label>Nom<input id="pp-n" value="' + esc(p.nom) + '" placeholder="Restaurant, hôtel, chauffeur…" autocomplete="off"></label><label>Catégorie<select id="pp-cat">' + opts(OX_PP_CATS, p.categorie || "Restaurant") + '</select></label></div><div class="row2"><label>Ville<input id="pp-v" value="' + esc(p.ville) + '"></label><label>Contact direct<input id="pp-ct" value="' + esc(p.contact) + '" placeholder="Prénom, fonction"></label></div><label>Adresse<input id="pp-adr" value="' + esc(p.adresse) + '" placeholder="Pour tes carnets de route"></label><div class="row2"><label>Téléphone<input id="pp-t" type="tel" value="' + esc(p.tel) + '"></label><label>Email<input id="pp-e" type="email" value="' + esc(p.email) + '"></label></div><label>Site<input id="pp-s" value="' + esc(p.site) + '"></label><label>Tarifs négociés<textarea id="pp-tar" style="min-height:60px" placeholder="Menu dégustation 85 € au lieu de 98 €, chambre 160 € hors saison…">' + esc(p.tarifs) + '</textarea></label><div class="row2"><label>Ta commission (%)<input id="pp-com" type="number" min="0" step="any" inputmode="decimal" value="' + esc(p.commission || "") + '"></label><label>Ta note<select id="pp-note"><option value="">Pas encore</option>' + [5, 4, 3, 2, 1].map((k) => '<option value="' + k + '" ' + (k === n ? "selected" : "") + ">" + "★".repeat(k) + "</option>").join("") + '</select></label></div><label>Notes<textarea id="pp-no" placeholder="Qualité, délais, à savoir avant de réserver…">' + esc(p.notes) + '</textarea></label><div class="actions">' + (p.id ? '<button class="danger" type="button" id="pp-del">Supprimer</button>' : "<span></span>") + '<span style="display:flex;gap:8px;flex-wrap:wrap">' + (p.tel ? '<a class="btn-s" href="tel:' + esc(String(p.tel).replace(/\s/g, "")) + '">Appeler</a>' : "") + '<button class="primary" type="submit">Enregistrer</button></span></div></form>');
  $("#f-pp").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!formCheck($("#f-pp"), [need(!!$("#pp-n").value.trim(), "#pp-n", "le nom")])) return;
    const g = (s) => $(s).value.trim();
    save("prestataires", p.id, { ...oxKeep(p), nom: g("#pp-n"), categorie: g("#pp-cat"), ville: g("#pp-v"), contact: g("#pp-ct"), adresse: g("#pp-adr"), tel: g("#pp-t"), email: g("#pp-e"), site: g("#pp-s"), tarifs: g("#pp-tar"), commission: N(g("#pp-com")) || "", note: N(g("#pp-note")) || "", notes: g("#pp-no"), creeLe: p.creeLe || iso() }, p.id ? "Prestataire mis à jour" : "Prestataire ajouté");
  });
  oxArmDel($("#pp-del"), async () => {
    await base.collection("prestataires").doc(p.id).delete();
    closeSheet();
    toast("Prestataire supprimé");
  });
}

// ----- Carnet de route -----
function oxPrestaBtns(p) {
  return '<div class="ox-send" style="margin-top:4px"><button class="ghost" type="button" id="p-carnet">' + (p.carnet ? "Carnet de route" : "Créer le carnet de route") + "</button>" + (p.statut === "Réalisée" || p.statut === "Payée" ? '<button class="ghost" type="button" id="p-oxavis">Avis et retour client</button>' : "") + "</div>";
}
function oxBindPrestaBtns(p) {
  const a = $("#p-carnet"), b = $("#p-oxavis");
  if (a) a.addEventListener("click", () => carnetForm(state.prestas.find((x) => x.id === p.id) || p));
  if (b) b.addEventListener("click", () => oxAvisSheet(state.prestas.find((x) => x.id === p.id) || p));
}
const oxEtRow = (e) => '<div class="ox-et"><div class="row2"><label>Jour<input type="date" data-ej value="' + esc(e.jour || "") + '"></label><label>Heure<input type="time" data-eh value="' + esc(e.heure || "") + '"></label></div><label>Étape<input data-et value="' + esc(e.titre || "") + '" placeholder="Dîner au restaurant étoilé"></label><label>Lieu et adresse<input data-el value="' + esc(e.lieu || "") + '" placeholder="Nom du lieu, adresse"></label><label>Bon à savoir<input data-ei value="' + esc(e.info || "") + '" placeholder="Réservé au nom de Martin, tenue chic, parking derrière…"></label><div class="ox-send">' + (state.prestataires.length ? '<select data-epp aria-label="Remplir depuis un prestataire"><option value="">Remplir depuis un prestataire</option>' + state.prestataires.slice().sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr")).map((x) => '<option value="' + esc(x.id) + '">' + esc(x.nom) + "</option>").join("") + "</select>" : "") + '<button type="button" class="chip" data-eup>Monter</button><button type="button" class="chip" data-edel>Retirer</button></div></div>';
function oxCarnetRead() {
  const g = (s) => $(s).value.trim();
  return { titre: g("#cr-t"), sousTitre: g("#cr-st"), mot: g("#cr-mot"), infos: g("#cr-inf"), contacts: g("#cr-ct"), etapes: [...document.querySelectorAll("#cr-ets .ox-et")].map((r) => ({ jour: r.querySelector("[data-ej]").value, heure: r.querySelector("[data-eh]").value, titre: r.querySelector("[data-et]").value.trim(), lieu: r.querySelector("[data-el]").value.trim(), info: r.querySelector("[data-ei]").value.trim() })).filter((e) => e.titre || e.lieu) };
}
function carnetForm(p) {
  const c = clientOf(p) || { nom: clientName(p) };
  const k = p.carnet || { titre: formuleName(p), sousTitre: "Préparé pour " + (c.nom || "") + (p.date ? " · " + fday(p.date) : ""), mot: "Tout est prêt : vous n'avez plus qu'à profiter. Je reste joignable à chaque instant si besoin.", etapes: [{ jour: p.date || "", heure: "", titre: "", lieu: "", info: "" }], infos: "", contacts: "" };
  openSheet(head("Carnet de route") + '<div class="gc-prev ox-cr-prev"><img id="cr-img" alt="Aperçu du carnet de route"></div><form id="f-cr" novalidate><label>Titre<input id="cr-t" value="' + esc(k.titre) + '"></label><label>Sous titre<input id="cr-st" value="' + esc(k.sousTitre) + '"></label><label>Mot d\'accueil<textarea id="cr-mot" style="min-height:60px">' + esc(k.mot) + '</textarea></label><fieldset><legend>Programme</legend><div id="cr-ets" style="display:grid;gap:12px">' + (k.etapes || []).map(oxEtRow).join("") + '</div><button type="button" class="chip" id="cr-add" style="justify-self:start">Ajouter une étape</button></fieldset><label>Infos pratiques<textarea id="cr-inf" placeholder="Tenue, météo, ce qui est inclus, parking…">' + esc(k.infos) + '</textarea></label><label>Contacts utiles<textarea id="cr-ct" placeholder="Chauffeur : Marc, 06 …">' + esc(k.contacts) + '</textarea></label><div class="actions"><span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn-s" type="button" id="cr-png">PNG</button><button class="btn-s" type="button" id="cr-pdf">PDF</button></span><button class="primary" type="submit">Enregistrer</button></div></form>');
  const box = $("#cr-ets");
  let tm = null;
  const paint = async () => {
    await gcFontsReady();
    const cv = oxDrawCarnet(oxCarnetRead(), false), im = $("#cr-img");
    if (im) im.src = cv.toDataURL("image/jpeg", 0.82);
  };
  const later = () => {
    clearTimeout(tm);
    tm = setTimeout(paint, 300);
  };
  paint();
  $("#f-cr").addEventListener("input", later);
  $("#f-cr").addEventListener("change", (e) => {
    const s = e.target.closest("[data-epp]");
    if (s && s.value) {
      const pp = state.prestataires.find((x) => x.id === s.value), row = s.closest(".ox-et");
      if (pp) {
        const t = row.querySelector("[data-et]"), l = row.querySelector("[data-el]"), i = row.querySelector("[data-ei]");
        if (!t.value) t.value = pp.nom;
        l.value = [pp.nom, pp.adresse || pp.ville].filter(Boolean).join(", ");
        if (!i.value && pp.tel) i.value = "Contact sur place : " + [pp.contact, pp.tel].filter(Boolean).join(", ");
      }
      s.value = "";
    }
    later();
  });
  $("#cr-add").addEventListener("click", () => {
    const last = [...box.querySelectorAll("[data-ej]")].pop();
    box.insertAdjacentHTML("beforeend", oxEtRow({ jour: last ? last.value : p.date || "" }));
    box.lastElementChild.querySelector("[data-et]").focus();
    later();
  });
  box.addEventListener("click", (e) => {
    const d = e.target.closest("[data-edel]"), u = e.target.closest("[data-eup]");
    if (d) d.closest(".ox-et").remove();
    if (u) {
      const r = u.closest(".ox-et");
      if (r.previousElementSibling) r.parentNode.insertBefore(r, r.previousElementSibling);
    }
    if (d || u) later();
  });
  const fname = () => "OnlyOne_Carnet_" + String((c.nom || "") + "_" + (p.date || "")).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 50);
  const store = async () => {
    try {
      await base.collection("prestas").doc(p.id).update({ carnet: oxCarnetRead() });
    } catch (e) {
    }
  };
  $("#cr-png").addEventListener("click", async () => {
    await gcFontsReady();
    await store();
    cSavePng(oxDrawCarnet(oxCarnetRead(), false), fname());
  });
  $("#cr-pdf").addEventListener("click", async () => {
    try {
      await gcFontsReady();
      await store();
      await loadScript(OX_PDF_URL);
      const cv = oxDrawCarnet(oxCarnetRead(), true), PH = 1754, pages = Math.ceil(cv.height / PH);
      const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
      for (let i = 0; i < pages; i++) {
        const pc = document.createElement("canvas");
        pc.width = 1240;
        pc.height = PH;
        const x = pc.getContext("2d");
        x.fillStyle = "#F6F4F0";
        x.fillRect(0, 0, 1240, PH);
        x.drawImage(cv, 0, -i * PH);
        if (i) pdf.addPage();
        pdf.addImage(pc.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
      }
      const blob = pdf.output("blob");
      let dl = null;
      try {
        dl = await window.claude.use("downloads");
      } catch (e) {
      }
      if (!dl) return toast("Le téléchargement n'est pas disponible ici");
      await dl.save({ filename: fname() + ".pdf", data: blob });
      toast("Carnet enregistré en PDF");
    } catch (e) {
      if (!(e && e.code === "declined")) toast("Le PDF n'a pas pu être créé");
    }
  });
  $("#f-cr").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await base.collection("prestas").doc(p.id).update({ carnet: oxCarnetRead() });
      closeSheet();
      toast("Carnet de route enregistré");
    } catch (er) {
      toast(errMsg(er));
    }
  });
}
function oxDrawCarnet(k, paged) {
  const W = 1240, PH = 1754, M = 110, TOPM = 90;
  const run = (ctx) => {
    let y = 0;
    const draw = !!ctx.canvas.width;
    const fit = (h) => {
      if (!paged) return;
      const p0 = Math.floor(y / PH), p1 = Math.floor((y + h) / PH);
      if (p1 > p0) y = p1 * PH + TOPM;
    };
    // En tête
    const headH = 420;
    if (draw) {
      oxWineBg(ctx, 0, 0, W, headH);
      oxBrand(ctx, W / 2, 96, "#DCC6A8");
      ctx.textAlign = "center";
    }
    ctx.font = "italic 500 64px Lora";
    const tl = oxWrap(ctx, k.titre || "Votre expérience", W - 2 * M).slice(0, 2);
    let ty = tl.length > 1 ? 210 : 245;
    tl.forEach((l) => {
      if (draw) {
        ctx.fillStyle = "#F4EBDD";
        ctx.fillText(l, W / 2, ty);
      }
      ty += 76;
    });
    if (draw && k.sousTitre) {
      ctx.font = "300 28px Poppins";
      ctx.fillStyle = "rgba(240,238,234,.85)";
      ctx.fillText(k.sousTitre, W / 2, ty + 8);
    }
    y = headH + 80;
    ctx.textAlign = "left";
    if (k.mot) {
      ctx.font = "italic 400 32px Lora";
      const ls = oxWrap(ctx, k.mot, W - 2 * M - 40);
      fit(ls.length * 46 + 40);
      if (draw) {
        ctx.fillStyle = "#C4A584";
        ctx.fillRect(M, y - 34, 3, ls.length * 46 + 4);
        ctx.fillStyle = "#4A4646";
        ls.forEach((l, i) => ctx.fillText(l, M + 34, y + i * 46));
      }
      y += ls.length * 46 + 70;
    }
    // Programme
    let curDay = null;
    (k.etapes || []).forEach((e) => {
      if (e.jour && e.jour !== curDay) {
        curDay = e.jour;
        fit(160);
        if (draw) {
          ctx.font = "italic 500 42px Lora";
          ctx.fillStyle = "#5C1A2E";
          const lbl = fday(e.jour);
          ctx.fillText(lbl.charAt(0).toUpperCase() + lbl.slice(1), M, y);
          ctx.strokeStyle = "rgba(196,165,132,.7)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(M, y + 26);
          ctx.lineTo(W - M, y + 26);
          ctx.stroke();
        }
        y += 86;
      }
      const X = M + 170, w = W - X - M;
      ctx.font = "600 32px Poppins";
      const tL = oxWrap(ctx, e.titre || "", w);
      ctx.font = "400 26px Poppins";
      const lL = oxWrap(ctx, e.lieu || "", w), iL = oxWrap(ctx, e.info || "", w);
      const h = tL.length * 42 + (e.lieu ? lL.length * 36 + 6 : 0) + (e.info ? iL.length * 36 + 6 : 0) + 34;
      fit(h);
      if (draw) {
        ctx.font = "600 28px Poppins";
        ctx.fillStyle = "#B08C64";
        ctx.fillText(e.heure ? e.heure.replace(":", "h") : "", M, y);
        ctx.save();
        ctx.translate(M + 132, y - 9);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "#C4A584";
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
        let yy = y;
        ctx.font = "600 32px Poppins";
        ctx.fillStyle = "#1E1E1E";
        tL.forEach((l) => {
          ctx.fillText(l, X, yy);
          yy += 42;
        });
        ctx.font = "400 26px Poppins";
        if (e.lieu) {
          ctx.fillStyle = "#5C1A2E";
          lL.forEach((l) => {
            ctx.fillText(l, X, yy);
            yy += 36;
          });
          yy += 6;
        }
        if (e.info) {
          ctx.fillStyle = "#77706F";
          iL.forEach((l) => {
            ctx.fillText(l, X, yy);
            yy += 36;
          });
        }
      }
      y += h;
    });
    // Infos et contacts
    const blocks = [["Infos pratiques", k.infos], ["Contacts utiles", [k.contacts, "Bryan Criqui, Only One · " + (R().tel || "07 70 88 10 13")].filter(Boolean).join("\n")]].filter((b) => b[1]);
    if (blocks.length) y += 30;
    blocks.forEach(([t, txt]) => {
      ctx.font = "400 27px Poppins";
      const ls = oxWrap(ctx, txt, W - 2 * M - 80);
      const h = 80 + ls.length * 40 + 40;
      fit(h + 30);
      if (draw) {
        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = "rgba(168,168,168,.3)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(M, y - 50, W - 2 * M, h, 22);
        ctx.fill();
        ctx.stroke();
        ctx.font = "600 20px Poppins";
        ctx.fillStyle = "#8A6A48";
        try { ctx.letterSpacing = "4px"; } catch (e) {}
        ctx.fillText(t.toUpperCase(), M + 40, y);
        try { ctx.letterSpacing = "0px"; } catch (e) {}
        ctx.font = "400 27px Poppins";
        ctx.fillStyle = "#2E2A2A";
        ls.forEach((l, i) => ctx.fillText(l, M + 40, y + 52 + i * 40));
      }
      y += h + 30;
    });
    // Pied
    const footH = 150;
    y += 40;
    if (paged) {
      const end = Math.ceil((y + footH) / PH) * PH;
      y = end - footH;
    }
    if (draw) {
      const g = ctx.createLinearGradient(0, y, 0, y + footH);
      g.addColorStop(0, "#DCC6A8");
      g.addColorStop(1, "#B08C64");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W, footH);
      ctx.textAlign = "center";
      ctx.fillStyle = "#3A1220";
      ctx.font = "italic 500 36px Lora";
      ctx.fillText("Vivez. Je m'occupe du reste.", W / 2, y + 70);
      ctx.font = "400 22px Poppins";
      ctx.fillText([R().site, R().email].filter(Boolean).join("  ·  "), W / 2, y + 112);
    }
    return y + footH;
  };
  const m = document.createElement("canvas").getContext("2d");
  m.canvas.width = 0;
  const H = Math.max(paged ? PH : 900, run(m));
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#F6F4F0";
  ctx.fillRect(0, 0, W, H);
  run(ctx);
  return cv;
}

// ----- Pipeline des devis -----
function oxDvStage(d) {
  if (d.statut === "Envoyé") {
    const p = d.prestaId && state.prestas.find((x) => x.id === d.prestaId);
    return d.relanceLe || (p && p.statut === "Devis relancé") ? "Relancé" : "Envoyé";
  }
  return d.statut;
}
function oxDvToRelance() {
  const t = iso();
  return state.devis.filter((d) => d.statut === "Envoyé" && !dvExpired(d) && daysBetween(d.relanceLe || d.dateDevis || t, t) >= 7);
}
function oxPipeline() {
  const mk = iso().slice(0, 7), inM = (d) => (d.signeLe || d.majLe || d.dateDevis || "").startsWith(mk);
  const st = ["Brouillon", "Envoyé", "Relancé", "En signature", "Accepté", "Refusé"];
  const grp = st.map((s) => {
    const l = state.devis.filter((d) => oxDvStage(d) === s && (s === "Accepté" || s === "Refusé" ? inM(d) : true));
    return [s, l.length, l.reduce((a, d) => a + N(d.total), 0)];
  });
  const acc = grp[4][1], ref = grp[5][1], taux = acc + ref ? pct(acc / (acc + ref)) : "Pas encore";
  const rel = oxDvToRelance();
  return '<section class="ox-pipe-w"><h2>Pipeline · taux de signature du mois : ' + taux + '</h2><div class="ox-pipe">' + grp.map(([s, n, sum], i) => '<div class="ox-st ' + (i >= 4 ? (i === 4 ? "ox-ok" : "ox-ko") : "") + '"><span class="l">' + esc(s) + (i >= 4 ? " ce mois" : "") + '</span><b>' + n + "</b><small>" + eur(sum) + "</small></div>").join("") + "</div>" + (rel.length ? '<div class="list" style="margin-top:10px">' + rel.map((d) => '<div class="item ox-rel"><span class="t">Relancer ' + esc(d.clientNom || "le client") + '</span><span class="a">' + eur(d.total) + '</span><span class="m">Devis ' + esc(d.numero) + " · " + (d.relanceLe ? "relancé le " + fdate(d.relanceLe) : "envoyé le " + fdate(d.dateDevis)) + '</span><span class="b"><button type="button" class="btn-s p" data-oxrel="' + esc(d.id) + '">Relancer</button></span></div>').join("") + "</div>" : "") + "</section>";
}
function oxBindPipeline(v) {
  v.querySelectorAll("[data-oxrel]").forEach((b) => b.addEventListener("click", () => oxRelanceDevis(state.devis.find((x) => x.id === b.dataset.oxrel))));
}
function oxRelanceDevis(d) {
  if (!d) return;
  const c = oxClient(d.clientId) || { nom: d.clientNom };
  const t = iso();
  oxSend({ c, titre: "Relance du devis " + d.numero, objet: "Votre devis Only One", corps: bonjour(c) + "\n\nJe reviens vers vous au sujet de mon devis n° " + d.numero + " (" + eur(d.total) + ")" + (d.debut ? " pour le " + fdate(d.debut) : "") + ". Avez vous pu le regarder ? Je peux l'ajuster à vos envies, ou on peut en parler quelques minutes au téléphone si c'est plus simple.\n\nBelle journée,", after: async (k) => {
    if (k === "copy") return;
    await base.collection("devis").doc(d.id).update({ relanceLe: t });
    const p = d.prestaId && state.prestas.find((x) => x.id === d.prestaId);
    if (p && DEVIS.includes(p.statut)) await base.collection("prestas").doc(p.id).update({ statut: "Devis relancé", relance: addDays(t, 7) });
  } });
}

// ----- Mode RDV -----
const OX_Q = {
  "Particulier": ["Qu'est ce qui vous ferait vraiment plaisir en ce moment ?", "C'est pour quelle occasion, et avec qui ?", "Plutôt détente, gastronomie, aventure ou culture ?", "Quelles dates, et combien de temps ?", "Quel budget vous semble juste ?", "Des allergies, un régime ou des choses à éviter ?", "Une date importante à venir pour vous ou un proche ?"],
  "Professionnel": ["Combien de salariés, et sur quels sites ?", "Que faites vous aujourd'hui pour vos équipes ?", "Qui décide, et qui gère ce sujet au quotidien ?", "Un moment fort à venir : fin d'année, séminaire, arrivées ?", "Accueillez vous des clients ou des partenaires ?", "Quel budget par mois ou par an ?", "Un besoin d'outil ou d'appli interne ?"],
  "Commune ou club": ["Quels événements organisez vous dans l'année ?", "Un voyage des aînés, une sortie des jeunes, un jumelage ?", "Qui porte ces projets, et qui valide ?", "Quel budget, et quand est il voté ?", "Ce qui a bien marché ou moins bien les années passées ?", "Un projet qui vous tient à cœur pour l'an prochain ?"]
};
function oxKind(c, r) {
  if (c && c.type) return c.type;
  const s = String((r && (r.structure || r.objet)) || "");
  if (!s) return "Particulier";
  return /mairie|commune|club|association|ville de/i.test(s) ? "Commune ou club" : "Professionnel";
}
function oxRdvMode(o) {
  const r = o.r || null, c = o.c || (r && r.clientId && oxClient(r.clientId)) || null;
  const kind = oxKind(c, r), nom = c ? c.nom : r ? r.nom + (r.structure ? " · " + r.structure : "") : "";
  const t = iso();
  const known = [], todo = [];
  if (c) {
    const ps = oxLastSigned(c.id), ca = sumM(ps);
    if (ps.length) known.push(["Déjà vécu", [...new Set(ps.map((p) => formuleName(p)))].join(", ") + " · " + eur(ca) + " au total"]);
    if (ps[0]) known.push(["Dernière fois", formuleName(ps[0]) + ", il y a " + Math.max(1, Math.round(daysBetween(ps[0].date, t) / 30)) + " mois"]);
    const notes = ps.filter((p) => N(p.note)), tem = ps.find((p) => p.temoignage);
    if (notes.length) known.push(["Satisfaction", (notes.reduce((s, p) => s + N(p.note), 0) / notes.length).toFixed(1).replace(".", ",") + " / 5"]);
    if (tem) known.push(["Ce qu'il a dit", "« " + tem.temoignage + " »"]);
    [["Allergies et régime", c.allergies], ["Aime", c.aime], ["À éviter", c.evite], ["Budget habituel", c.budget], ["Lieux préférés", c.lieux], ["Style", c.style], ["Salariés", c.effectif]].forEach(([l, v]) => v && known.push([l, String(v)]));
    giftItems(c).filter((g) => g.days <= 120).forEach((g) => known.push(["Date à venir", g.label + " · " + fday(g.d)]));
    state.abonnements.filter((a) => a.clientId === c.id && a.statut === "Actif").forEach((a) => known.push(["Abonnement", a.formule + " · " + eur(oxAbMensuel(a)) + " / mois" + (a.fin ? " · jusqu'au " + fdate(a.fin) : "")]));
    state.applis.filter((a) => a.clientId === c.id && a.statut !== "Résiliée").forEach((a) => known.push(["Appli", a.nom + " · " + a.statut]));
    const dv = state.devis.filter((d) => d.clientId === c.id && (d.statut === "Envoyé" || d.statut === "En signature"));
    dv.forEach((d) => known.push(["Devis en attente", d.numero + " · " + eur(d.total)]));
  }
  if (r && r.notes) known.push(["Notes du RDV", r.notes]);
  let qs = OX_Q[kind] || OX_Q["Particulier"];
  if (c) qs = qs.filter((q) => !((/budget/i.test(q) && c.budget) || (/allergies/i.test(q) && c.allergies) || (/salariés/i.test(q) && c.effectif) || (/date importante/i.test(q) && (c.anniversaire || (c.dates || []).length))));
  if (c && !c.anniversaire && kind === "Particulier") todo.push("Sa date d'anniversaire");
  const sp = { "Particulier": "Particuliers", "Professionnel": "Professionnels", "Commune ou club": "Communes et clubs" }[kind];
  const done = c ? new Set(oxLastSigned(c.id).map((p) => p.formuleId)) : new Set();
  const fs = state.formules.filter((f) => f.actif !== false && (!f.sousPartie || f.sousPartie === sp || f.sousPartie === "Aucune") && !done.has(f.id)).slice(0, 6);
  const tier = kind === "Professionnel" && c && oxTier(c.effectif);
  const props = [];
  if (tier) props.push(["Formule conseillée", tier + " · " + (OX_FORMULES.find((f) => f.k === tier) || {}).l]);
  if (kind === "Professionnel" && !tier) props.push(["Offres entreprise", "Proximité 149 €, Essentiel 390 €, Privilège 890 €, Excellence dès 1 690 € par mois"]);
  if (c) giftItems(c).filter((g) => g.kind !== "anniv" && g.days <= 90).forEach((g) => props.push(["À l'approche de", g.label + " : propose une expérience"]));
  const li = (a) => '<div class="ox-k"><span>' + esc(a[0]) + "</span><b>" + esc(a[1]) + "</b></div>";
  openSheet(head("Mode RDV") + '<p class="sub" style="margin:-6px 0 14px">' + esc(nom) + " · " + esc(kind) + (r && r.date ? " · " + fday(r.date) + (r.heure ? " à " + r.heure.replace(":", "h") : "") : "") + '</p><section class="panel ox-mode"><h2>Ce que tu sais déjà</h2>' + (known.length ? known.map(li).join("") : '<p class="hint">Premier rendez vous : tout est à découvrir. Laisse parler, et note ses mots.</p>') + '</section><section class="panel ox-mode"><h2>Questions à poser</h2>' + qs.concat(todo.map((x) => "Demander : " + x)).map((q, i) => '<label class="check"><input type="checkbox" data-q="' + i + '"> ' + esc(q) + "</label>").join("") + '</section><section class="panel ox-mode"><h2>À proposer</h2>' + props.map(li).join("") + (fs.length ? '<div class="ox-chips">' + fs.map((f) => '<span class="ox-chip">' + esc(f.nom) + " · " + esc(priceLabel(f)) + "</span>").join("") + "</div>" : "") + (!props.length && !fs.length ? '<p class="hint">Ajoute tes formules dans Tarifs pour avoir des suggestions ici.</p>' : "") + '</section><form id="f-mode" novalidate class="panel ox-mode"><h2>Ce que tu apprends</h2>' + (c ? '<div class="row2"><label>Budget<input id="md-bud" value="' + esc(c.budget) + '"></label><label>Allergies et régime<input id="md-all" value="' + esc(c.allergies) + '"></label></div><label>Ce qu\'il aime<input id="md-aime" value="' + esc(c.aime) + '"></label>' + (kind === "Professionnel" ? '<label>Nombre de salariés<input id="md-eff" type="number" min="0" inputmode="numeric" value="' + esc(c.effectif || "") + '"></label>' : "") + '<div class="row2"><label>Date clé<input id="md-dd" type="date"></label><label>Laquelle<input id="md-dl" placeholder="Anniversaire de mariage…"></label></div>' : "") + '<label>Notes du rendez vous<textarea id="md-n" placeholder="Ses mots, ses envies, la suite convenue…"></textarea></label><label>Prochaine étape<input id="md-next" placeholder="Envoyer un devis pour le séminaire de mars…"></label><div class="actions"><span style="display:flex;gap:8px;flex-wrap:wrap">' + (c ? '<button class="btn-s" type="button" id="md-dv">Créer un devis</button>' : "") + '</span><button class="primary" type="submit">Enregistrer le compte rendu</button></div></form>');
  const dvb = $("#md-dv");
  if (dvb) dvb.addEventListener("click", () => devisEditor(null, null, null, c.id));
  $("#f-mode").addEventListener("submit", async (e) => {
    e.preventDefault();
    const g = (s) => ($(s) ? $(s).value.trim() : "");
    const asked = [...document.querySelectorAll("[data-q]:checked")].map((x) => x.parentElement.textContent.trim());
    const notes = [g("#md-n"), asked.length ? "Abordé : " + asked.join(" ; ") : ""].filter(Boolean).join("\n");
    try {
      if (c) {
        const up = {};
        [["budget", "#md-bud"], ["allergies", "#md-all"], ["aime", "#md-aime"]].forEach(([k, s]) => {
          if ($(s) && g(s) !== String(c[k] || "")) up[k] = g(s);
        });
        if ($("#md-eff") && N(g("#md-eff")) !== N(c.effectif)) up.effectif = N(g("#md-eff")) || "";
        if (g("#md-dd")) up.dates = [...(c.dates || []), { k: Math.random().toString(36).slice(2, 8), d: g("#md-dd"), l: g("#md-dl"), r: true }];
        if (Object.keys(up).length) await base.collection("clients").doc(c.id).update(up);
      }
      if (r && r.id) {
        await base.collection("rdv").doc(r.id).update({ notes: [r.notes, notes].filter(Boolean).join("\n"), action: g("#md-next") || r.action || "", statut: r.statut === "Prévu" ? "Fait" : r.statut, majLe: new Date().toISOString() });
      } else if (notes || g("#md-next")) {
        await base.collection("rdv").add({ nom: c ? c.nom : nom, structure: "", tel: c ? c.tel || "" : "", email: c ? c.email || "" : "", date: t, heure: "", duree: 60, typeRdv: "En personne", lieu: "", objet: "Suivi", source: "", statut: "Fait", potentiel: 0, notes, action: g("#md-next"), relance: "", clientId: c ? c.id : "", creeLe: t, gcalId: "", gcalLien: "", origine: "", majLe: new Date().toISOString() });
      }
      closeSheet();
      toast("Compte rendu enregistré" + (c ? ", fiche client mise à jour" : ""));
    } catch (er) {
      toast(errMsg(er));
    }
  });
}

// ----- Actions du jour -----
function oxTodayItems() {
  const t = iso(), A = [];
  state.abonnements.forEach((a) => {
    oxAbDues(a).forEach((d) => A.push({ tag: "Abonnement", cls: daysBetween(d, t) >= 10 ? "bad" : "warn", t: eur(oxAbEch(a)) + " à encaisser · " + (a.clientNom || ""), s: "Formule " + a.formule + " · échéance " + (a.paiement === "Annuel" ? "annuelle" : "de " + oxMois(d)), btns: [["Marquer payé", "oxabpaid", a.id + "|" + d, "p"], ["Ouvrir", "oxab", a.id]], o: 1 }));
    if (a.statut === "Actif" && a.fin && daysBetween(t, a.fin) <= 30 && a.renouvVu !== a.fin) {
      const up = oxUpgrade(a);
      A.push({ tag: "Renouvellement", cls: daysBetween(t, a.fin) <= 7 ? "bad" : "warn", t: "Abonnement " + a.formule + " de " + (a.clientNom || "") + (a.reconduction ? " reconduit le " : " se termine le ") + fdate(a.fin), s: "Fais le point avec lui" + (up ? " et propose la formule " + up : ""), btns: [["Préparer le message", "oxabrenew", a.id, "p"], ["C'est fait", "oxabdone", a.id]], o: 4 });
    }
  });
  state.applis.forEach((a) => {
    oxApDues(a).forEach((d) => A.push({ tag: "Appli", cls: daysBetween(d, t) >= 10 ? "bad" : "warn", t: eur(oxApEch(a)) + " à encaisser · " + a.nom, s: (a.clientNom || "") + " · abonnement de " + oxMois(d), btns: [["Marquer payé", "oxappaid", a.id + "|" + d, "p"], ["Ouvrir", "oxap", a.id]], o: 1 }));
    if (a.statut === "Livrée" && N(a.fraisCreation) && !a.creationPayee) A.push({ tag: "Appli", cls: "warn", t: eur(a.fraisCreation) + " de création à encaisser · " + a.nom, s: a.clientNom || "", btns: [["Marquer payée", "oxcrpaid", a.id, "p"], ["Ouvrir", "oxap", a.id]], o: 1 });
  });
  return A;
}
function oxRetention() {
  const t = iso(), out = [];
  const abo = new Set(state.abonnements.filter((a) => a.statut === "Actif").map((a) => a.clientId));
  state.clients.forEach((c) => {
    if (abo.has(c.id)) return;
    const ps = oxLastSigned(c.id);
    if (!ps.length) return;
    const d = daysBetween(ps[0].date, t);
    if (d >= 120 && d < 330 && !(c.reveilVu && daysBetween(c.reveilVu, t) < 60)) out.push({ tag: "À réveiller", cls: "info", t: "Prendre des nouvelles de " + c.nom, s: "Dernière presta il y a " + Math.round(d / 30) + " mois · " + formuleName(ps[0]), btns: [["Préparer un message", "oxreveil", c.id, "p"], ["Plus tard", "oxreveillater", c.id]], o: 7 });
  });
  return out;
}
async function oxAct(k, id, btn) {
  if (ARM.includes(k) && btn && !btn.classList.contains("armed")) {
    btn.classList.add("armed");
    btn.dataset.lbl = btn.textContent;
    btn.textContent = "Confirmer";
    setTimeout(() => {
      if (btn.isConnected && btn.classList.contains("armed")) {
        btn.classList.remove("armed");
        btn.textContent = btn.dataset.lbl;
      }
    }, 4000);
    return;
  }
  const t = iso();
  try {
    if (k === "oxavis") return oxAvisSheet(state.prestas.find((x) => x.id === id));
    if (k === "oxab") return abForm(state.abonnements.find((x) => x.id === id));
    if (k === "oxap") return apForm(state.applis.find((x) => x.id === id));
    if (k === "oxrdvmode") {
      const r = state.rdv.find((x) => x.id === id);
      return oxRdvMode({ r });
    }
    if (k === "oxabpaid") {
      const [aid, d] = id.split("|"), a = state.abonnements.find((x) => x.id === aid);
      if (!a || (a.payes || []).includes(d)) return;
      const num = await oxEncaisser({ clientId: a.clientId, clientNom: a.clientNom, libelle: "Abonnement " + a.formule + " · " + (a.paiement === "Annuel" ? "année " + d.slice(0, 4) : oxMois(d)), montant: oxAbEch(a), date: d, link: { abonnementId: a.id } });
      await base.collection("abonnements").doc(aid).update({ payes: [...(a.payes || []), d] });
      if ($("#f-ab")) closeSheet();
      return toast("Payé · facture " + num);
    }
    if (k === "oxappaid") {
      const [aid, d] = id.split("|"), a = state.applis.find((x) => x.id === aid);
      if (!a || (a.payes || []).includes(d)) return;
      const num = await oxEncaisser({ clientId: a.clientId, clientNom: a.clientNom, libelle: "Abonnement appli " + a.nom + " · " + oxMois(d), montant: oxApEch(a), date: d, univers: "Options", link: { appliId: a.id } });
      await base.collection("applis").doc(aid).update({ payes: [...(a.payes || []), d] });
      if ($("#f-ap")) closeSheet();
      return toast("Payé · facture " + num);
    }
    if (k === "oxcrpaid") {
      const a = state.applis.find((x) => x.id === id);
      if (!a || a.creationPayee) return;
      const num = await oxEncaisser({ clientId: a.clientId, clientNom: a.clientNom, libelle: "Création de l'appli " + a.nom, montant: a.fraisCreation, date: a.livraison || t, univers: "Options", link: { appliId: a.id, creation: true } });
      await base.collection("applis").doc(id).update({ creationPayee: true });
      if ($("#f-ap")) closeSheet();
      return toast("Création encaissée · facture " + num);
    }
    if (k === "oxabrenew") return oxAbRenewMsg(state.abonnements.find((x) => x.id === id));
    if (k === "oxabdone") {
      const a = state.abonnements.find((x) => x.id === id);
      const up = { renouvVu: a.fin };
      if (a.reconduction !== false) up.fin = oxAddMonths(a.fin, N(a.duree) || 12);
      await base.collection("abonnements").doc(id).update(up);
      return toast(up.fin ? "Renouvelé jusqu'au " + fdate(up.fin) : "C'est noté");
    }
    if (k === "oxreveil") {
      const c = oxClient(id), last = oxLastSigned(id)[0];
      const gout = String(c.aime || "").split(/[,;\n]/)[0].trim();
      return oxSend({ c, titre: "Prendre des nouvelles", objet: "Des nouvelles d'Only One", corps: bonjour(c) + "\n\nJ'espère que vous allez bien depuis " + (last ? formuleName(last) : "notre dernière expérience") + ". " + (gout ? "J'ai pensé à vous en préparant de nouvelles idées autour de " + gout.toLowerCase() + "." : "J'ai préparé de nouvelles idées d'expériences pour les prochains mois.") + "\n\nSi l'envie vous prend, je vous les présente volontiers. Vous pouvez répondre à ce message ou choisir un créneau ici : https://" + CAL_LINK + "\n\nBelle journée,\nBryan", after: async (k2) => {
        if (k2 !== "copy") await base.collection("clients").doc(id).update({ reveilVu: t });
      } });
    }
    if (k === "oxreveillater") {
      await base.collection("clients").doc(id).update({ reveilVu: t });
      return toast("Je te le reproposerai dans deux mois");
    }
    if (k === "oxprop") {
      const [cid, d, lbl] = id.split("|"), c = oxClient(cid);
      const occ = decodeURIComponent(lbl || "").replace(" de " + c.nom, "");
      return oxSend({ c, titre: "Proposer une expérience", objet: "Une idée pour " + occ.toLowerCase(), corps: bonjour(c) + "\n\n" + occ + " approche (" + fday(d) + "). Si vous le souhaitez, je peux vous préparer un moment à la hauteur" + (c.aime ? ", dans l'esprit de ce que vous aimez : " + String(c.aime).split(/[,;\n]/).slice(0, 2).join(", ").toLowerCase() : "") + ".\n\nJe vous propose deux ou trois idées sur mesure si vous me dites oui. Vous pouvez répondre à ce message ou réserver un appel ici : https://" + CAL_LINK + "\n\nBelle journée,\nBryan" });
    }
  } catch (e) {
    toast(errMsg(e));
  }
}

// ----- Réglages avis -----
function oxAvisSettings(r) {
  return '<div class="row2"><label>Demande d\'avis après (jours)<input id="r-avisd" type="number" min="0" max="30" value="' + esc(r.avisDelai != null ? r.avisDelai : 2) + '"></label><span></span></div><label class="check"><input id="r-avisauto" type="checkbox" ' + (r.avisAuto ? "checked" : "") + "> Préparer automatiquement le mail de demande d'avis</label><p class=\"hint\">Activé, ton agent du matin met le mail dans tes brouillons Spark le jour venu, pour les clients qui ont un email. Tu n'as plus qu'à l'envoyer. Désactivé, l'appli te le rappelle dans Aujourd'hui et tu choisis mail, SMS ou WhatsApp.</p><button type=\"button\" class=\"btn-s\" id=\"r-qr\" style=\"justify-self:start\">Carte QR code avis Google (PNG)</button>";
}
function oxBindCompta(v) {
  const b = v.querySelector("#r-qr");
  if (b) b.addEventListener("click", oxQrCardDownload);
}
