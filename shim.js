/* Only One Suivi autonome : remplace le moteur de Claude par Supabase.
   Expose window.claude.use("db" | "downloads") avec la même API que l'appli utilisait. */
(function () {
  var CFG = window.OO_CONFIG || {};
  var sb = null;
  var listeners = {}; // col -> Set(fn)
  var cache = {}; // col -> Map(id -> data)
  var loaded = {}; // col -> Promise
  var channel = null;
  /* Mode démo : ?demo dans l'adresse, données simulées dans une base à part */
  var DEMO = /[?&]demo(=|&|$)/.test(location.search);
  var TBL = DEMO ? "docs_demo" : "docs", MERGE = DEMO ? "docs_demo_merge" : "docs_merge";
  window.OO_DEMO = DEMO;

  function newId() {
    var a = "abcdefghijklmnopqrstuvwxyz0123456789", s = "";
    var r = crypto.getRandomValues(new Uint8Array(20));
    for (var i = 0; i < 20; i++) s += a[r[i] % 36];
    return s;
  }
  function errOf(e) {
    var x = new Error((e && e.message) || "Erreur de la base de données");
    x.code = e && e.code === "PGRST301" ? "unauthenticated" : "db_error";
    return x;
  }
  function snapCol(col) {
    var m = cache[col] || new Map();
    var docs = [];
    m.forEach(function (data, id) {
      docs.push({ id: id, data: function () { return data; }, exists: true });
    });
    return { docs: docs, size: docs.length, empty: docs.length === 0 };
  }
  function snapDoc(col, id) {
    var m = cache[col];
    var data = m && m.get(id);
    return { id: id, exists: !!data, data: function () { return data; } };
  }
  function emit(col) {
    var set = listeners[col];
    if (set) set.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
  }
  async function loadCol(col) {
    if (loaded[col]) return loaded[col];
    loaded[col] = (async function () {
      var m = new Map(), from = 0, step = 1000;
      for (;;) {
        var res = await sb.from(TBL).select("id,data").eq("col", col).range(from, from + step - 1);
        if (res.error) { delete loaded[col]; throw errOf(res.error); }
        res.data.forEach(function (r) { m.set(r.id, r.data || {}); });
        if (res.data.length < step) break;
        from += step;
      }
      cache[col] = m;
    })();
    return loaded[col];
  }
  function ensureChannel() {
    if (channel) return;
    channel = sb.channel(TBL + "-all").on("postgres_changes", { event: "*", schema: "public", table: TBL }, function (p) {
      var row = p.new && p.new.col ? p.new : p.old || {};
      var col = row.col, id = row.id;
      if (!col || !cache[col]) {
        // suppression sans colonne : on cherche dans toutes les collections chargées
        if (p.eventType === "DELETE" && p.old && p.old.id) {
          Object.keys(cache).forEach(function (c) { if (cache[c].delete(p.old.id)) emit(c); });
        }
        return;
      }
      if (p.eventType === "DELETE") cache[col].delete(id);
      else cache[col].set(id, p.new.data || {});
      emit(col);
    }).subscribe(function (status) {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        // reprise : on recharge tout ce qui est écouté
        setTimeout(function () {
          channel && sb.removeChannel(channel); channel = null;
          Object.keys(loaded).forEach(function (c) { delete loaded[c]; });
          Object.keys(listeners).forEach(function (c) { loadCol(c).then(function () { emit(c); }); });
          ensureChannel();
        }, 3000);
      }
    });
  }
  function listen(col, fn, onErr) {
    ensureChannel();
    (listeners[col] = listeners[col] || new Set()).add(fn);
    loadCol(col).then(function () { fn(); }, function (e) { onErr && onErr(e); });
    return function () { listeners[col] && listeners[col].delete(fn); };
  }
  function local(col, id, data) {
    if (cache[col]) {
      if (data === null) cache[col].delete(id); else cache[col].set(id, data);
      emit(col);
    }
  }
  function docRef(col, id) {
    return {
      id: id,
      set: async function (data) {
        var res = await sb.from(TBL).upsert({ col: col, id: id, data: data || {} }, { onConflict: "col,id" });
        if (res.error) throw errOf(res.error);
        local(col, id, data || {});
      },
      update: async function (patch) {
        var res = await sb.rpc(MERGE, { p_col: col, p_id: id, p_patch: patch || {} });
        if (res.error) throw errOf(res.error);
        var cur = (cache[col] && cache[col].get(id)) || {};
        var next = Object.assign({}, cur, patch);
        Object.keys(next).forEach(function (k) { if (next[k] && next[k].__delete__) delete next[k]; });
        local(col, id, next);
      },
      delete: async function () {
        var res = await sb.from(TBL).delete().eq("col", col).eq("id", id);
        if (res.error) throw errOf(res.error);
        local(col, id, null);
      },
      get: async function () {
        var res = await sb.from(TBL).select("data").eq("col", col).eq("id", id).maybeSingle();
        if (res.error) throw errOf(res.error);
        var d = res.data && res.data.data;
        return { id: id, exists: !!d, data: function () { return d; } };
      },
      onSnapshot: function (fn, onErr) {
        return listen(col, function () { fn(snapDoc(col, id)); }, onErr);
      }
    };
  }
  var db = {
    collection: function (col) {
      return {
        doc: function (id) { return docRef(col, id); },
        add: async function (data) {
          var id = newId();
          await docRef(col, id).set(data);
          return { id: id };
        },
        onSnapshot: function (fn, onErr) {
          return listen(col, function () { fn(snapCol(col)); }, onErr);
        }
      };
    },
    doc: function (path) {
      var p = String(path).split("/");
      return docRef(p[0], p[1]);
    }
  };
  var downloads = {
    save: async function (o) {
      var blob = o.data instanceof Blob ? o.data : new Blob([o.data], { type: o.mimeType || "text/csv;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = o.filename || "export";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }
  };

  /* ----- Connexion ----- */
  var readyResolve;
  var dbReady = new Promise(function (r) { readyResolve = r; });

  function loginScreen(msg) {
    var el = document.getElementById("oo-login");
    if (!el) {
      el = document.createElement("div");
      el.id = "oo-login";
      document.body.appendChild(el);
    }
    el.innerHTML = '<form id="oo-lf" novalidate><div class="oo-brand">ONLY <span>◆</span> ONE</div><div class="oo-sub">Suivi</div>' +
      '<label>Email<input id="oo-em" type="email" autocomplete="username" required></label>' +
      '<label>Mot de passe<input id="oo-pw" type="password" autocomplete="current-password" required></label>' +
      '<p id="oo-msg">' + (msg || "") + '</p><button type="submit">Se connecter</button>' +
      '<button type="button" id="oo-forgot" class="oo-link">Mot de passe oublié</button></form>';
    document.getElementById("oo-lf").addEventListener("submit", async function (e) {
      e.preventDefault();
      var m = document.getElementById("oo-msg");
      m.textContent = "Connexion…";
      var r = await sb.auth.signInWithPassword({ email: document.getElementById("oo-em").value.trim(), password: document.getElementById("oo-pw").value });
      if (r.error) { m.textContent = "Email ou mot de passe incorrect."; return; }
      el.remove();
      openDb();
    });
    document.getElementById("oo-forgot").addEventListener("click", async function () {
      var em = document.getElementById("oo-em").value.trim(), m = document.getElementById("oo-msg");
      if (!em) { m.textContent = "Écris d'abord ton email."; return; }
      var r = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
      m.textContent = r.error ? "L'envoi n'a pas abouti." : "Un lien t'a été envoyé par email.";
    });
  }
  function newPasswordScreen() {
    var el = document.createElement("div");
    el.id = "oo-login";
    el.innerHTML = '<form id="oo-np" novalidate><div class="oo-brand">ONLY <span>◆</span> ONE</div><div class="oo-sub">Nouveau mot de passe</div>' +
      '<label>Nouveau mot de passe<input id="oo-np1" type="password" autocomplete="new-password" minlength="8" required></label><p id="oo-msg"></p><button type="submit">Enregistrer</button><button type="button" id="oo-np-x" class="oo-link">Annuler</button></form>';
    document.body.appendChild(el);
    document.getElementById("oo-np-x").addEventListener("click", function () { el.remove(); });
    document.getElementById("oo-np").addEventListener("submit", async function (e) {
      e.preventDefault();
      var pw = document.getElementById("oo-np1").value;
      if (pw.length < 8) { document.getElementById("oo-msg").textContent = "8 caractères minimum."; return; }
      var r = await sb.auth.updateUser({ password: pw });
      if (r.error) { document.getElementById("oo-msg").textContent = "Échec, réessaie."; return; }
      el.remove();
      openDb();
    });
  }
  /* Première ouverture : base vide, on propose d'importer le fichier de données */
  async function openDb() {
    var c = await sb.from(TBL).select("id", { count: "exact", head: true });
    if (!DEMO && !c.error && c.count === 0) return importScreen();
    if (DEMO) {
      demoBanner();
      var k = await sb.from(TBL).select("id", { count: "exact", head: true }).eq("col", "clients");
      if (!k.error && k.count === 0) return demoSeed();
    }
    readyResolve(db);
  }
  function demoBanner() {
    var st = document.createElement("style");
    st.textContent = "#oo-demo{position:fixed;left:10px;bottom:calc(env(safe-area-inset-bottom) + 84px);z-index:9999;background:#B8925A;color:#fff;font:700 10px/1 system-ui,sans-serif;letter-spacing:.08em;padding:6px 10px;border-radius:999px;box-shadow:0 3px 10px rgba(0,0,0,.22);display:flex;gap:9px;align-items:center;white-space:nowrap;opacity:.95}#oo-demo a{color:#fff;text-decoration:underline;font-weight:500;letter-spacing:0}@media(min-width:900px){#oo-demo{bottom:16px;left:auto;right:16px}}";
    document.head.appendChild(st);
    var b = document.createElement("div");
    b.id = "oo-demo";
    b.innerHTML = "MODE DÉMO <a href=\"#\" id=\"oo-demo-rs\">Remettre à zéro</a><a href=\"" + location.pathname + "\">Quitter</a>";
    document.body.appendChild(b);
    document.getElementById("oo-demo-rs").addEventListener("click", function (e) {
      e.preventDefault();
      if (this.dataset.arm) return window.OO_DEMO_RESET();
      this.dataset.arm = "1"; this.textContent = "Confirmer";
      var me = this; setTimeout(function () { me.textContent = "Remettre à zéro"; delete me.dataset.arm; }, 4000);
    });
    document.title = "DÉMO · " + document.title;
  }
  /* Démo : charge la simulation (demo/seed.json), dates recalées sur aujourd'hui */
  async function demoSeed(reset) {
    var el = document.createElement("div");
    el.id = "oo-login";
    el.innerHTML = '<form novalidate><div class="oo-brand">ONLY <span>◆</span> ONE</div><div class="oo-sub">Mode démo</div><p id="oo-msg">Chargement de la simulation…</p></form>';
    document.body.appendChild(el);
    var m = document.getElementById("oo-msg");
    try {
      var r = await fetch("demo/seed.json?v=" + (window.OO_VERSION || ""), { cache: "no-store" });
      var txt = await r.text(), j = JSON.parse(txt);
      var g = new Date(j.generated + "T12:00:00"), now = new Date(); now.setHours(12, 0, 0, 0);
      var shift = Math.round((now - g) / 864e5);
      if (shift > 0) {
        txt = txt.replace(/"(20\d\d-\d\d-\d\d)/g, function (all, d) {
          var x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + shift);
          return '"' + x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
        });
        j = JSON.parse(txt);
      }
      var cols = j.collections || {}, rows = [];
      Object.keys(cols).forEach(function (col) { Object.keys(cols[col]).forEach(function (id) { rows.push({ col: col, id: id, data: cols[col][id] }); }); });
      if (reset) {
        m.textContent = "Remise à zéro…";
        var mine = Object.keys(cols).filter(function (c) { return c !== "reels"; });
        var del = await sb.from(TBL).delete().in("col", mine);
        if (del.error) throw del.error;
        var del2 = await sb.from(TBL).delete().eq("col", "reels").like("id", "demo_%");
        if (del2.error) throw del2.error;
      }
      for (var i = 0; i < rows.length; i += 300) {
        m.textContent = "Chargement de la simulation… " + Math.round(100 * i / rows.length) + " %";
        var u = await sb.from(TBL).upsert(rows.slice(i, i + 300), { onConflict: "col,id" });
        if (u.error) throw u.error;
      }
      m.textContent = rows.length + " fiches simulées chargées.";
      setTimeout(function () { reset ? location.reload() : (el.remove(), readyResolve(db)); }, 600);
    } catch (e) {
      m.textContent = "La démo n'a pas pu se charger : " + ((e && e.message) || e);
    }
  }
  window.OO_DEMO_RESET = function () { if (DEMO) demoSeed(true); };
  function importScreen() {
    var el = document.createElement("div");
    el.id = "oo-login";
    el.innerHTML = '<form id="oo-imp" novalidate><div class="oo-brand">ONLY <span>◆</span> ONE</div><div class="oo-sub">Bienvenue</div>' +
      '<p id="oo-msg" style="text-align:left">Ta base est prête mais vide. Choisis le fichier <b>only-one-donnees.json</b> que Claude t\'a envoyé pour y copier tes clients, prestas et prospects.</p>' +
      '<label>Fichier de données<input id="oo-file" type="file" accept="application/json,.json"></label>' +
      '<button type="submit">Importer mes données</button><button type="button" id="oo-skip" class="oo-link">Commencer avec une base vide</button></form>';
    document.body.appendChild(el);
    document.getElementById("oo-skip").addEventListener("click", function () { el.remove(); readyResolve(db); });
    document.getElementById("oo-imp").addEventListener("submit", async function (e) {
      e.preventDefault();
      var m = document.getElementById("oo-msg"), f = document.getElementById("oo-file").files[0];
      if (!f) { m.textContent = "Choisis d'abord le fichier."; return; }
      var j;
      try { j = JSON.parse(await f.text()); } catch (er) { m.textContent = "Ce fichier n'est pas lisible."; return; }
      var rows = [], cols = (j && j.collections) || {};
      Object.keys(cols).forEach(function (col) {
        Object.keys(cols[col]).forEach(function (id) { rows.push({ col: col, id: id, data: cols[col][id] }); });
      });
      if (!rows.length) { m.textContent = "Le fichier ne contient aucune donnée."; return; }
      for (var i = 0; i < rows.length; i += 200) {
        m.textContent = "Import en cours… " + Math.min(i + 200, rows.length) + " sur " + rows.length;
        var r = await sb.from(TBL).upsert(rows.slice(i, i + 200), { onConflict: "col,id" });
        if (r.error) { m.textContent = "Erreur pendant l'import : " + r.error.message; return; }
      }
      m.textContent = rows.length + " fiches importées.";
      setTimeout(function () { el.remove(); readyResolve(db); }, 700);
    });
  }
  async function start() {
    if (!window.supabase || !CFG.url || !CFG.anonKey) {
      readyResolve(null);
      return;
    }
    sb = window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    window.OO_SB = sb;
    var recovery = /type=recovery/.test(location.hash);
    sb.auth.onAuthStateChange(function (ev) {
      if (ev === "PASSWORD_RECOVERY") newPasswordScreen();
      if (ev === "SIGNED_OUT") location.reload();
    });
    var s = await sb.auth.getSession();
    if (recovery) return;
    if (s.data && s.data.session) openDb();
    else loginScreen("");
  }
  window.OO_LOGOUT = function () { sb && sb.auth.signOut(); };
  window.OO_NEWPW = function () { newPasswordScreen(); };
  window.OO_STANDALONE = true;
  window.claude = {
    use: async function (name) {
      if (name === "db") return dbReady;
      if (name === "downloads") return downloads;
      return null;
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
