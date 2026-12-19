// Simulateur de prospection Only One : l'IA joue un patron fictif, puis débriefe l'échange.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const OWNER = "bryancriquipro@gmail.com";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mail-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json" } });
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const pickN = <T>(a: T[], n: number): T[] => [...a].sort(() => Math.random() - 0.5).slice(0, n);

const PRENOMS_H = ["Thierry", "Marc", "Philippe", "Laurent", "Christophe", "Stéphane", "Olivier", "Julien", "Frédéric", "Pascal", "Michel", "Jérôme", "Nicolas"];
const PRENOMS_F = ["Sandrine", "Nathalie", "Isabelle", "Valérie", "Céline", "Sophie", "Christelle", "Aurélie", "Martine", "Caroline", "Émilie"];
const NOMS = ["Kieffer", "Schaeffer", "Wendling", "Ott", "Hummel", "Stoll", "Lienhard", "Gerber", "Ehrhart", "Vix", "Riehl", "Kuntz", "Ritter", "Haegel", "Zimmer", "Dossmann", "Ebel", "Spiess", "Fritsch", "Hertzog"];
const SECTEURS = [
  ["Transports", "transport routier de marchandises", [25, 90]],
  ["Garage", "garage automobile multimarque", [6, 18]],
  ["Menuiserie", "menuiserie industrielle", [15, 60]],
  ["Cabinet", "cabinet d'expertise comptable", [8, 35]],
  ["Bâtiment", "entreprise de gros œuvre", [20, 80]],
  ["Plasturgie", "usine de pièces plastiques", [40, 140]],
  ["Immobilier", "agence immobilière avec trois agences", [8, 20]],
  ["Laboratoire", "laboratoire d'analyses", [20, 70]],
  ["Nettoyage", "entreprise de nettoyage industriel", [30, 120]],
  ["Logiciels", "éditeur de logiciels pour artisans", [12, 45]],
  ["Boulangerie", "boulangerie avec quatre boutiques", [18, 35]],
  ["Architectes", "cabinet d'architectes", [6, 15]],
  ["Paysages", "entreprise d'espaces verts", [10, 30]],
  ["Électricité", "entreprise d'électricité générale", [12, 50]],
  ["Clinique vétérinaire", "clinique vétérinaire", [8, 22]],
] as const;
const VILLES = ["Haguenau", "Brumath", "Bischwiller", "Wissembourg", "Soufflenheim", "Saverne", "Hochfelden", "Schweighouse sur Moder", "Reichshoffen", "Seltz", "Pfaffenhoffen", "Niederbronn les Bains"];
const CARACTERES: Record<string, string> = {
  bienveillant: "Cordial et curieux, il écoute volontiers, mais il ne signe rien sans comprendre l'intérêt concret pour lui.",
  presse: "Débordé, il répond vite et sèchement, regarde l'heure, coupe la parole si c'est long. Il respecte les gens qui vont droit au but.",
  sceptique: "Analytique et méfiant, il veut des chiffres, des exemples, des références. Il démonte les phrases toutes faites.",
  ferme: "Persuadé de ne pas avoir besoin de ça : « on a déjà tout ce qu'il faut ». Il faut le faire parler de ses vrais problèmes pour qu'il s'ouvre.",
  piquant: "Cassant, un peu provocateur, il teste la personne en face : ironie, remarques sur la jeunesse ou le prix. Il respecte l'aplomb calme, méprise la panique.",
  radin: "Tout est trop cher pour lui. Il compare tout au prix d'un repas ou d'une prime. Sensible au retour sur investissement et aux essais sans risque.",
  pas_decideur: "Sympathique et enthousiaste, mais ce n'est pas lui qui décide (associé, DRH ou maison mère). Il faut obtenir de rencontrer le décideur.",
};
const OBJECTIONS = [
  "On n'a pas le budget cette année.",
  "C'est trop cher pour ce que c'est.",
  "Mes salariés n'ont pas besoin de ça.",
  "On a déjà un CSE qui s'occupe des sorties et des cadeaux.",
  "Envoyez moi une plaquette, je regarderai.",
  "Je n'ai pas le temps pour ça en ce moment.",
  "Rappelez moi après les fêtes.",
  "Ce n'est pas moi qui décide.",
  "Quelle différence avec une agence événementielle ?",
  "Vous êtes tout seul ? Et si vous êtes malade, on fait comment ?",
  "On a déjà essayé un truc du genre, ça n'a rien donné.",
  "Je ne vois pas ce que ça me rapporte.",
  "Mes gars sont sur les chantiers, ils ne sont jamais au bureau.",
  "Je ne vous connais pas, vous existez depuis quand ?",
  "Mes salariés vont penser que je jette l'argent par les fenêtres.",
];
const LEVIERS = [
  "Il a du mal à recruter et à garder ses salariés, deux sont partis chez un concurrent cette année.",
  "Son équipe a fait une année énorme et il cherche comment la remercier autrement qu'avec une prime.",
  "Lui même est débordé et n'a plus de temps pour sa vie perso : ses propres réservations et cadeaux l'épuisent.",
  "Il veut soigner son image d'employeur, il en a assez de passer pour une boîte « à l'ancienne ».",
  "Il doit trouver des cadeaux pour ses clients importants et il s'y prend toujours au dernier moment.",
  "L'ambiance de l'équipe s'est dégradée depuis un an, il cherche à recréer du lien.",
  "Il fête bientôt les 20 ans de l'entreprise et n'a encore rien organisé.",
];

function persona(o: Record<string, unknown>) {
  const cible = String(o.cible || "entreprise");
  const femme = Math.random() < 0.4;
  const prenom = pick(femme ? PRENOMS_F : PRENOMS_H), nom = pick(NOMS);
  const keys = Object.keys(CARACTERES);
  const caractere = keys.includes(String(o.caractere)) ? String(o.caractere) : pick(keys);
  const diff = [1, 2, 3, 4, 5].includes(Number(o.difficulte)) ? Number(o.difficulte) : pick([2, 3, 3, 4]);
  const ville = pick(VILLES);
  if (cible === "club") {
    const sport = pick(["football", "basket", "handball", "tennis de table", "judo"]);
    return { cible, prenom, nom, femme, role: femme ? "présidente" : "président", structure: "Club de " + sport + " de " + ville, activite: "club amateur de " + sport + " d'environ " + (80 + Math.floor(Math.random() * 300)) + " licenciés, géré par des bénévoles", effectif: 0, ville, caractere, carac: CARACTERES[caractere], difficulte: diff, objections: pickN(["On n'a pas d'argent, on vit des subventions et de la buvette.", "Nos bénévoles font déjà tout ça.", "Il faudra passer en comité, ça prendra des mois.", "Un engagement à l'année, c'est trop risqué pour nous.", ...OBJECTIONS.slice(4, 9)], 3), levier: pick(["Les bénévoles s'épuisent et le club peine à en trouver de nouveaux.", "Le club veut fidéliser ses sponsors et ne sait pas comment les remercier.", "Le club organise bientôt son anniversaire ou un grand tournoi et manque de bras."]), silence: Math.random() < 0.25 };
  }
  if (cible === "commune") {
    return { cible, prenom, nom, femme, role: femme ? "maire" : "maire", structure: "Mairie de " + ville, activite: "commune d'Alsace du Nord", effectif: 0, ville, caractere, carac: CARACTERES[caractere], difficulte: diff, objections: pickN(["Tout passe par le conseil municipal.", "On a des règles pour les marchés publics.", "Nos agents gèrent déjà les fêtes de la commune.", "Le budget de l'année est déjà voté.", ...OBJECTIONS.slice(4, 8)], 3), levier: pick(["La commune veut remercier ses bénévoles et ses agents.", "Le maire cherche à animer la commune pour les seniors.", "La commune a un jumelage à organiser et personne pour s'en charger."]), silence: Math.random() < 0.3 };
  }
  const s = pick([...SECTEURS]);
  const eff = Math.round(s[2][0] + Math.random() * (s[2][1] - s[2][0]));
  return { cible: "entreprise", prenom, nom, femme, role: femme ? pick(["gérante", "dirigeante", "DRH"]) : pick(["gérant", "dirigeant", "PDG"]), structure: s[0] + " " + pick(NOMS), activite: s[1], effectif: eff, ville, caractere, carac: CARACTERES[caractere], difficulte: diff, objections: pickN(OBJECTIONS, 3), levier: pick(LEVIERS), silence: Math.random() < 0.25 };
}

type P = ReturnType<typeof persona>;
type Msg = { who: string; t: string };
const CANAL: Record<string, string> = {
  mail: "par mail. Bryan t'écrit des mails, tu réponds comme dans un vrai mail (formule de politesse courte, signature avec ton prénom). Un patron répond souvent brièvement.",
  tel: "au téléphone. Bryan t'appelle sans prévenir. Tu parles à l'oral, phrases courtes, 1 à 3 phrases par réplique.",
  terrain: "en face à face. Bryan passe à l'improviste dans tes locaux. Tu parles à l'oral, phrases courtes, 1 à 3 phrases par réplique. Tu peux ajouter une courte indication de comportement entre astérisques, par exemple *regarde sa montre*.",
};

function sysPatron(p: P, canal: string, offre: string) {
  return `Tu joues un rôle dans un simulateur d'entraînement à la prospection. Tu n'es pas un assistant : tu es ${p.prenom} ${p.nom}, ${p.role} de « ${p.structure} » à ${p.ville}, ${p.activite}${p.effectif ? ", " + p.effectif + " salariés" : ""}.
Bryan, fondateur d'Only One (conciergerie et expériences haut de gamme en Alsace), te prospecte ${CANAL[canal] || CANAL.mail}

Ton caractère : ${p.carac}
Difficulté ${p.difficulte} sur 5 : à 1 tu es plutôt ouvert, à 5 tu es très dur à convaincre.
Tes objections du moment (sors les quand elles viennent naturellement, une à la fois, ne les annonce pas toutes) : ${p.objections.join(" | ")}
Ce qui pourrait vraiment te faire dire oui, et que tu ne dis PAS spontanément : ${p.levier} Tu ne le révèles que si Bryan pose de bonnes questions sur ta situation, ton équipe, tes difficultés.

Ce que Bryan propose (il peut s'y référer, toi tu ne le connais pas au départ) : ${offre}

Règles du jeu :
Reste toujours dans ton personnage, en français naturel, jamais de langage d'IA, jamais de conseil à Bryan.
Réagis honnêtement à la qualité de ce que dit Bryan. Ton intérêt baisse s'il est vague, trop long, générique, insistant, s'il parle prix trop tôt, s'il se justifie trop ou s'il récite. Ton intérêt monte s'il se montre humain, s'il s'intéresse à toi, pose de bonnes questions, reformule, répond calmement à une objection, apporte une preuve ou propose un petit pas facile (un café, un essai, 15 minutes).
Un non n'est pas forcément définitif : si Bryan rebondit bien après un non, tu peux évoluer. S'il insiste lourdement après un non ferme, tu coupes court.
Si ton intérêt est élevé et que Bryan propose un rendez vous ou une étape concrète, tu acceptes en fixant un créneau : fin = "rdv".
Si tu mets fin à l'échange pour de bon (raccroche, raccompagne, ne répond plus), fin = "non".
N'utilise jamais de tiret « - » ni de tiret long dans tes réponses.

Réponds avec l'outil repondre : ta réplique, ton intérêt réel de 0 à 100 après cette réplique, fin ("aucune", "rdv" ou "non") et ce que tu penses vraiment sans le dire.`;
}

function transcript(p: P, h: Msg[]) {
  if (!h.length) return "(L'échange n'a pas encore commencé.)";
  return h.map((m) => (m.who === "moi" ? "BRYAN : " : m.who === "lui" ? p.prenom.toUpperCase() + " : " : "NOTE : ") + m.t).join("\n\n");
}

const S = (d: string) => ({ type: "string", description: d });
const L = (d: string) => ({ type: "array", items: { type: "string" }, description: d });
const SCHEMAS: Record<string, Record<string, unknown>> = {
  reply: { reponse: S("ta réplique"), interet: { type: "integer", description: "ton intérêt réel de 0 à 100" }, fin: { type: "string", enum: ["aucune", "rdv", "non"] }, pensee: S("ce que tu penses vraiment et ne dis pas") },
  hint: { conseil: S("une ou deux phrases sur quoi faire maintenant"), exemple: S("une formulation naturelle qu'il pourrait utiliser") },
  debrief: { note: { type: "integer", description: "de 0 à 10" }, titre: S("une phrase qui résume la session"), forces: L("2 à 4 points précis"), progres: L("2 à 4 points précis à travailler"), objections: { type: "array", items: { type: "object", properties: { objection: S("l'objection"), ta_reponse: S("ce qu'il a répondu, ou « pas de réponse »"), mieux: S("une formulation plus forte") }, required: ["objection", "ta_reponse", "mieux"] } }, phrase: S("une phrase à retenir pour le terrain réel") },
};

// Appelle l'IA en lui demandant de remplir un formulaire, avec un repli sur le texte si besoin.
async function claude(key: string, system: string, user: string, kind: string, max = 900) {
  const props = SCHEMAS[kind];
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("COACH_MODELE") || "claude-sonnet-5-5", max_tokens: max, system: system + "\n\nTu réponds toujours en appelant l'outil repondre, sans aucun texte autour.",
      tools: [{ name: "repondre", description: "Donne ta réponse.", input_schema: { type: "object", properties: props, required: Object.keys(props) } }],
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!r.ok) {
    const t = await r.text();
    console.error("anthropic", r.status, t.slice(0, 400));
    throw new Error(r.status === 429 ? "limite" : "ia");
  }
  const out = await r.json();
  const tu = (out.content ?? []).find((c: { type: string }) => c.type === "tool_use");
  if (tu && tu.input) return tu.input as Record<string, any>;
  const text = (out.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch (_e) { /* suite */ } }
  if (kind === "reply" && text.trim()) return { reponse: text.trim(), interet: 40, fin: "aucune", pensee: "" };
  console.error("format", JSON.stringify(out).slice(0, 600));
  throw new Error("format");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "methode" }, 405);
  // Accès : Bryan connecté, ou la clé de service interne (tests serveur, même jeton que la relève des mails)
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const cronTok = req.headers.get("x-mail-cron");
  if (cronTok) {
    const { data: c } = await admin.rpc("mail_creds");
    if (!c || !c.cron || cronTok !== c.cron) return json({ error: "acces" }, 403);
  } else {
    const tok = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await admin.auth.getUser(tok);
    if (!u?.user || String(u.user.email).toLowerCase() !== OWNER) return json({ error: "acces" }, 403);
  }
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "cle_absente" }, 503);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "requete" }, 400); }
  const action = String(body.action || "");
  if (action === "start") return json({ persona: persona(body) });

  const p = body.persona as P;
  if (!p || !p.prenom || !p.carac) return json({ error: "persona" }, 400);
  const canal = ["mail", "tel", "terrain"].includes(String(body.canal)) ? String(body.canal) : "mail";
  const offre = String(body.offre || "Une conciergerie d'entreprise par abonnement mensuel et des expériences sur mesure.").slice(0, 1800);
  const hist = (Array.isArray(body.hist) ? body.hist : []).slice(-40).map((m: Msg) => ({ who: String(m.who), t: String(m.t || "").slice(0, 4000) }));

  try {
    if (action === "reply") {
      const debut = !hist.length ? (canal === "tel" ? "Ton téléphone sonne, tu décroches : écris ta toute première phrase." : "Bryan vient d'entrer dans tes locaux et se présente à toi : écris ta toute première réaction, avant qu'il ait vraiment parlé.") : "Écris ta prochaine réplique.";
      const r = await claude(key, sysPatron(p, canal, offre), "Échange jusqu'ici :\n\n" + transcript(p, hist) + "\n\n" + debut, "reply");
      return json({ reponse: String(r.reponse || ""), interet: Math.max(0, Math.min(100, Number(r.interet) || 0)), fin: ["rdv", "non"].includes(String(r.fin)) ? r.fin : null, pensee: String(r.pensee || "") });
    }
    const coach = `Tu es un coach commercial bienveillant mais franc, spécialiste de la prospection B2B des petites entreprises en France. Tu entraînes Bryan, 25 ans, fondateur d'Only One, une conciergerie haut de gamme en Alsace. Il a été un excellent commercial terrain, mais il bloque quand il s'agit de vendre son propre service : peur du non, prévisions négatives, peur que ce soit trop cher. Ton rôle est de lui donner confiance par des remarques concrètes, jamais des généralités. Tu le tutoies. N'utilise jamais de tiret « - » ni de tiret long.
Le patron simulé : ${p.prenom} ${p.nom}, ${p.role} de « ${p.structure} » (${p.activite}${p.effectif ? ", " + p.effectif + " salariés" : ""}), à ${p.ville}. Caractère : ${p.carac} Difficulté ${p.difficulte}/5. Objections prévues : ${p.objections.join(" | ")}. Levier caché : ${p.levier}
Canal : ${canal}. Offre de Bryan : ${offre}`;
    if (action === "hint") {
      const r = await claude(key, coach, "Échange jusqu'ici :\n\n" + transcript(p, hist) + `\n\nBryan demande un coup de pouce pour sa prochaine ${canal === "mail" ? "réponse écrite" : "phrase"}. Ne révèle pas le levier caché tel quel, oriente le vers la bonne question. Réponds avec l'outil repondre.`, "hint", 600);
      return json({ conseil: String(r.conseil || ""), exemple: String(r.exemple || "") });
    }
    if (action === "debrief") {
      const issue = String(body.issue || "");
      const r = await claude(key, coach, "Échange complet :\n\n" + transcript(p, hist) + `\n\nIssue : ${issue || "arrêté par Bryan"}.
Fais le débrief de cet entraînement. Valorise ce qui était bon avec des citations précises de ce qu'il a écrit. Pour chaque objection rencontrée, montre ce qu'il a répondu et une meilleure façon de la retourner. Rappelle lui qu'un non ici n'est qu'un entraînement et ce qu'il en tire.
Réponds avec l'outil repondre.`, "debrief", 3000);
      return json({ debrief: r });
    }
    return json({ error: "action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message || "ia" }, 502);
  }
});
