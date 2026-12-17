// Boîte mail Only One : lit la boîte iCloud (IMAP), range les mails dans la table « mails » et envoie les réponses (Resend + copie dans les envoyés iCloud).
// Appelée par l'appli (jeton de Bryan) ou par la tâche planifiée (en-tête x-mail-cron, relève seulement).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import PostalMime from "npm:postal-mime@2.3.2";

// deno-lint-ignore no-explicit-any
type Any = any;
// Client IMAP minimal (TLS natif de Deno), juste ce qu'il faut : connexion, dossiers, recherche, lecture, drapeaux.
class Imap {
  conn!: Deno.TlsConn; buf = new Uint8Array(0); n = 0; dec = new TextDecoder("latin1"); enc = new TextEncoder();
  async open(host: string, port: number) {
    this.conn = await Deno.connectTls({ hostname: host, port });
    await this.line(); // salutation
  }
  async more() {
    const chunk = new Uint8Array(65536);
    const r = await this.conn.read(chunk);
    if (r === null) throw new Error("Connexion IMAP fermée par le serveur");
    const nb = new Uint8Array(this.buf.length + r);
    nb.set(this.buf); nb.set(chunk.subarray(0, r), this.buf.length);
    this.buf = nb;
  }
  async line(): Promise<string> {
    for (;;) {
      const i = this.buf.findIndex((b, k) => b === 13 && this.buf[k + 1] === 10);
      if (i >= 0) { const l = this.dec.decode(this.buf.subarray(0, i)); this.buf = this.buf.subarray(i + 2); return l; }
      await this.more();
    }
  }
  async bytes(n: number): Promise<Uint8Array> {
    while (this.buf.length < n) await this.more();
    const b = this.buf.slice(0, n); this.buf = this.buf.subarray(n); return b;
  }
  async cmd(c: string): Promise<{ items: { text: string; lits: Uint8Array[] }[]; status: string }> {
    const tag = "A" + (++this.n);
    await this.conn.write(this.enc.encode(tag + " " + c + "\r\n"));
    const items: { text: string; lits: Uint8Array[] }[] = [];
    for (;;) {
      let l = await this.line();
      if (l.startsWith(tag + " ")) {
        const st = l.slice(tag.length + 1);
        if (!/^OK/i.test(st)) throw new Error("IMAP " + c.split(" ")[0] + " : " + st);
        return { items, status: st };
      }
      const it = { text: "", lits: [] as Uint8Array[] };
      for (;;) {
        const m = l.match(/\{(\d+)\}$/);
        if (!m) { it.text += l; break; }
        it.text += l.slice(0, -m[0].length) + "\u0000";
        it.lits.push(await this.bytes(Number(m[1])));
        l = await this.line();
      }
      items.push(it);
    }
  }
  async append(box: string, flags: string, msg: Uint8Array) {
    const tag = "A" + (++this.n);
    await this.conn.write(this.enc.encode(tag + " APPEND " + q(box) + " (" + flags + ") {" + msg.length + "}\r\n"));
    for (;;) {
      const l = await this.line();
      if (l.startsWith("+")) break;
      if (l.startsWith(tag + " ")) throw new Error("IMAP APPEND : " + l);
    }
    await this.conn.write(msg);
    await this.conn.write(this.enc.encode("\r\n"));
    for (;;) {
      const l = await this.line();
      if (l.startsWith(tag + " ")) { if (!/^OK/i.test(l.slice(tag.length + 1))) throw new Error("IMAP APPEND : " + l); return; }
    }
  }
  async close() { try { await this.cmd("LOGOUT"); } catch (_e) { /* */ } try { this.conn.close(); } catch (_e) { /* */ } }
}
const q = (s: string) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const imapDate = (d: Date) => d.getUTCDate() + "-" + MON[d.getUTCMonth()] + "-" + d.getUTCFullYear();

const OWNER = "bryancriquipro@gmail.com";
const DOMAIN = "onlyoneconciergerie.com";
const ME = "bryan@onlyoneconciergerie.com";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mail-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: Any, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const FIRST_DAYS = 90, FIRST_MAX = 300, RUN_MAX = 120;

function addrs(list: Any): Any[] {
  return (list || []).filter((a: Any) => a && a.address).map((a: Any) => ({ address: String(a.address).toLowerCase(), name: a.name || "" }));
}
function strip(html: string): string {
  return html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*\n+/g, "\n\n").trim();
}
const clean = (id: string | undefined | null) => (id ? String(id).trim().replace(/^<|>$/g, "") : "");

async function creds() {
  const { data, error } = await admin.rpc("mail_creds");
  if (error) throw new Error("Lecture des identifiants impossible : " + error.message);
  return data as { user: string | null; pass: string | null; cron: string | null };
}

async function connect(c: { user: string | null; pass: string | null }) {
  if (!c.user || !c.pass) throw new Error("Identifiants iCloud manquants : renseigne les dans Réglages, Boîte mail.");
  const im = new Imap();
  await im.open("imap.mail.me.com", 993);
  try { await im.cmd("LOGIN " + q(c.user) + " " + q(c.pass)); }
  catch (e) { await im.close(); throw new Error("AUTHENTICATIONFAILED " + (e as Error).message); }
  return im;
}

async function folders(im: Imap) {
  const r = await im.cmd('LIST "" "*"');
  const list = r.items.map((it) => {
    const m = it.text.match(/^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (.*)$/i);
    if (!m) return null;
    let path = m[2].trim();
    if (path === "\u0000") path = new TextDecoder().decode(it.lits[0]);
    else path = path.replace(/^"|"$/g, "").replace(/\\"/g, '"');
    return { flags: m[1], path };
  }).filter(Boolean) as { flags: string; path: string }[];
  const inbox = list.find((m) => m.path.toUpperCase() === "INBOX");
  const sent = list.find((m) => /\\Sent/i.test(m.flags)) || list.find((m) => /^sent/i.test(m.path));
  return [inbox ? { key: "in", path: inbox.path } : null, sent ? { key: "sent", path: sent.path } : null].filter(Boolean) as { key: string; path: string }[];
}

async function syncFolder(im: Imap, f: { key: string; path: string }, budget: { left: number }) {
  const sel = await im.cmd("SELECT " + q(f.path));
  const uvm = sel.items.map((x) => x.text.match(/UIDVALIDITY (\d+)/i)).find(Boolean);
  const uv = uvm ? Number(uvm[1]) : 0;
  const { data: st } = await admin.from("mail_state").select("*").eq("folder", f.key).maybeSingle();
  let last = st && Number(st.uidvalidity) === uv ? Number(st.last_uid || 0) : 0;
  const search = async (crit: string) => {
    const r = await im.cmd("UID SEARCH " + crit);
    const it = r.items.find((x) => /^\* SEARCH/i.test(x.text));
    return it ? it.text.replace(/^\* SEARCH/i, "").trim().split(/\s+/).filter(Boolean).map(Number) : [];
  };
  // Seulement les mails Only One : la boîte iCloud contient aussi les mails personnels, qui ne sont jamais lus.
  const PRO = 'OR OR TO "' + DOMAIN + '" CC "' + DOMAIN + '" FROM "' + DOMAIN + '"';
  let uids: number[] = !last
    ? (await search("SINCE " + imapDate(new Date(Date.now() - FIRST_DAYS * 864e5)) + " " + PRO)).sort((a, b) => a - b).slice(-FIRST_MAX)
    : (await search("UID " + (last + 1) + ":* " + PRO)).filter((u) => u > last).sort((a, b) => a - b);
  uids = uids.slice(0, budget.left);
  let added = 0;
  for (let i = 0; i < uids.length; i += 15) {
    const part = uids.slice(i, i + 15);
    const r = await im.cmd("UID FETCH " + part.join(",") + " (UID FLAGS INTERNALDATE BODY.PEEK[])");
    const rows: Any[] = [];
    for (const it of r.items) {
      const um = it.text.match(/UID (\d+)/i);
      if (!um || !it.lits.length) continue;
      const uid = Number(um[1]);
      const flags = (it.text.match(/FLAGS \(([^)]*)\)/i) || ["", ""])[1];
      const idate = (it.text.match(/INTERNALDATE "([^"]+)"/i) || ["", ""])[1];
      const raw = it.lits[it.lits.length - 1];
      let p: Any = {};
      try { p = await PostalMime.parse(raw); } catch (_e) { p = {}; }
      const html = p.html || "";
      const text = p.text || (html ? strip(html) : "");
      const from = p.from && p.from.address ? { address: String(p.from.address).toLowerCase(), name: p.from.name || "" } : { address: "", name: "" };
      const mid = clean(p.messageId), irt = clean(p.inReplyTo);
      const refs = String(p.references || "");
      const firstRef = clean((refs.match(/<[^>]+>/) || [""])[0]);
      const atts = (p.attachments || []).filter((a: Any) => a.disposition !== "inline" || a.filename).map((a: Any) => ({ name: a.filename || "piece_jointe", type: a.mimeType, size: a.content ? (a.content.byteLength || a.content.length || 0) : 0 }));
      let date = p.date ? new Date(p.date) : (idate ? new Date(idate) : new Date());
      if (isNaN(date.getTime())) date = new Date();
      rows.push({
        id: f.key + ":" + uv + ":" + uid, folder: f.key, uid, dir: f.key === "sent" ? "out" : "in",
        from_addr: from.address, from_name: from.name, to_addrs: addrs(p.to), cc_addrs: addrs(p.cc),
        subject: p.subject || "", date: date.toISOString(),
        snippet: text.replace(/\s+/g, " ").trim().slice(0, 220), body_text: text.slice(0, 60000), body_html: html.slice(0, 250000),
        message_id: mid, in_reply_to: irt, refs: refs.slice(0, 4000), thread_key: firstRef || irt || mid || (f.key + uid),
        seen: /\\Seen/i.test(flags), flagged: /\\Flagged/i.test(flags), atts,
      });
      if (uid > last) last = uid;
      const all = [from.address, ...addrs(p.to).map((x) => x.address), ...addrs(p.cc).map((x) => x.address)];
      if (!all.some((x) => x.endsWith("@" + DOMAIN))) rows.pop();
    }
    if (rows.length) {
      const { error } = await admin.from("mails").upsert(rows, { onConflict: "id" });
      if (error) throw new Error("Enregistrement des mails : " + error.message);
    }
    added += rows.length;
    await admin.from("mail_state").upsert({ folder: f.key, uidvalidity: uv, last_uid: last, synced_at: new Date().toISOString(), last_error: null });
  }
  budget.left -= added;
  await admin.from("mail_state").upsert({ folder: f.key, uidvalidity: uv, last_uid: last, synced_at: new Date().toISOString(), last_error: null });
  return added;
}

async function setSeen(im: Imap, ids: string[], seen: boolean) {
  const { data } = await admin.from("mails").select("id,folder,uid").in("id", ids);
  for (const f of await folders(im)) {
    const uids = (data || []).filter((m: Any) => m.folder === f.key).map((m: Any) => m.uid);
    if (!uids.length) continue;
    await im.cmd("SELECT " + q(f.path));
    await im.cmd("UID STORE " + uids.join(",") + (seen ? " +" : " -") + "FLAGS.SILENT (\\Seen)");
  }
  await admin.from("mails").update({ seen }).in("id", ids);
}

const b64 = (s: string) => { const by = new TextEncoder().encode(s); let bin = ""; for (let i = 0; i < by.length; i++) bin += String.fromCharCode(by[i]); return btoa(bin); };
const wrap76 = (s: string) => s.replace(/.{1,76}/g, (m) => m + "\r\n");
const hdr = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : "=?UTF-8?B?" + b64(s) + "?=");
const addrH = (list: Any[]) => list.map((a: Any) => (a.name ? hdr(a.name) + " " : "") + "<" + a.address + ">").join(", ");
function mime(m: Any) {
  const bnd = "oo_" + crypto.randomUUID().replace(/-/g, "");
  const h = [
    "From: " + hdr("Bryan Criqui") + " <" + ME + ">",
    "To: " + addrH(m.to), m.cc && m.cc.length ? "Cc: " + addrH(m.cc) : "",
    "Subject: " + hdr(m.subject || ""), "Date: " + new Date().toUTCString().replace("GMT", "+0000"),
    "Message-ID: <" + m.messageId + ">", m.inReplyTo ? "In-Reply-To: <" + m.inReplyTo + ">" : "", m.references ? "References: " + m.references : "",
    "MIME-Version: 1.0", 'Content-Type: multipart/alternative; boundary="' + bnd + '"',
  ].filter(Boolean).join("\r\n");
  const part = (type: string, body: string) => "--" + bnd + "\r\nContent-Type: " + type + '; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n' + wrap76(b64(body));
  return new TextEncoder().encode(h + "\r\n\r\n" + part("text/plain", m.text || "") + part("text/html", m.html || "") + "--" + bnd + "--\r\n");
}
const okAddr = (a: Any) => a && typeof a.address === "string" && /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(a.address);
async function sendMail(im: Imap, body: Any) {
  const to = (body.to || []).filter(okAddr).slice(0, 20), cc = (body.cc || []).filter(okAddr).slice(0, 20);
  if (!to.length) throw new Error("Ajoute au moins un destinataire valide.");
  if (!String(body.subject || "").trim()) throw new Error("Ajoute un objet.");
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("Clé d'envoi Resend absente du serveur.");
  const messageId = "oo-" + crypto.randomUUID() + "@" + DOMAIN;
  const irt = clean(body.inReplyTo);
  const refs = [String(body.references || "").trim(), irt ? "<" + irt + ">" : ""].filter(Boolean).join(" ").trim();
  const headers: Record<string, string> = { "Message-ID": "<" + messageId + ">" };
  if (irt) headers["In-Reply-To"] = "<" + irt + ">";
  if (refs) headers["References"] = refs;
  const payload = { from: "Bryan Criqui <" + ME + ">", to: to.map((a: Any) => a.address), cc: cc.length ? cc.map((a: Any) => a.address) : undefined, reply_to: ME, subject: String(body.subject).slice(0, 300), html: String(body.html || "").slice(0, 400000), text: String(body.text || "").slice(0, 200000), headers };
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Envoi refusé : " + ((j && (j.message || j.error)) || r.status));
  let copie = true;
  try {
    const fl = await folders(im);
    const sent = fl.find((f) => f.key === "sent");
    if (sent) await im.append(sent.path, "\\Seen", mime({ to, cc, subject: payload.subject, text: payload.text, html: payload.html, messageId, inReplyTo: irt, references: refs }));
  } catch (_e) { copie = false; }
  return { id: j.id, messageId, copie };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let c: Any;
  try { c = await creds(); } catch (e) { return json({ error: String((e as Error).message) }, 500); }
  const cronTok = req.headers.get("x-mail-cron");
  if (cronTok) {
    if (!c.cron || cronTok !== c.cron) return json({ error: "acces" }, 403);
  } else {
    const tok = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await admin.auth.getUser(tok);
    if (!u || !u.user || u.user.email !== OWNER) return json({ error: "acces" }, 403);
  }
  let body: Any = {};
  try { body = await req.json(); } catch (_e) { body = {}; }
  const action = body.action || "sync";
  let client: Any = null;
  try {
    client = await connect(c);
    if (action === "test") {
      const fl = await folders(client);
      return json({ ok: true, folders: fl });
    }
    if (action === "send") {
      if (cronTok) return json({ error: "acces" }, 403);
      const out = await sendMail(client, body);
      const budget = { left: 20 };
      for (const f of await folders(client)) if (f.key === "sent") await syncFolder(client, f, budget);
      return json({ ok: true, ...out });
    }
    if (action === "seen") {
      await setSeen(client, (body.ids || []).slice(0, 200), body.seen !== false);
      return json({ ok: true });
    }
    const budget = { left: RUN_MAX };
    const out: Record<string, number> = {};
    for (const f of await folders(client)) out[f.key] = await syncFolder(client, f, budget);
    return json({ ok: true, added: out, more: budget.left <= 0 });
  } catch (e) {
    const msg = String((e as Error).message || e);
    const auth = /AUTHENTICATIONFAILED/.test(msg);
    await admin.from("mail_state").upsert({ folder: "_erreur", last_error: msg.slice(0, 500), synced_at: new Date().toISOString() });
    return json({ error: auth ? "iCloud refuse la connexion : vérifie l'adresse iCloud et le mot de passe d'application." : msg }, auth ? 401 : 500);
  } finally {
    if (client) await client.close();
  }
});
