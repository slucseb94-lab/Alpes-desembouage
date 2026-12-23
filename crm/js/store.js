// Couche de données : même interface en mode démo (localStorage) et en mode réel (Supabase).
(function () {
  const cfg = window.CRM_CONFIG || {};
  const TABLES = ['profiles', 'clients', 'activities', 'quotes', 'appointments', 'payments', 'invoices', 'ad_stats'];
  const DEMO_KEY = 'crm-demo-v1';
  const DEMO_USER_KEY = 'crm-demo-user';

  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) {} };

  const Store = {
    mode: 'demo',
    sb: null,
    user: null,
    needPassword: false,
    data: { profiles: [], clients: [], activities: [], quotes: [], appointments: [], payments: [], invoices: [], ad_stats: [], settings: {} },
    isAdmin() { return !!this.user && this.user.role === 'admin'; }
  };

  // ---------------------------------------------------------------- démo
  let demoDb = null;

  function demoLoad() {
    try { demoDb = JSON.parse(lsGet(DEMO_KEY)); } catch (e) { demoDb = null; }
    if (!demoDb || !demoDb.clients) { demoDb = seed(); demoSave(); }
    if (!demoDb.payments) { demoDb.payments = []; demoSave(); }
    if (!demoDb.invoices) { demoDb.invoices = []; demoSave(); }
    if (!demoDb.ad_stats) { demoDb.ad_stats = []; demoSave(); }
  }
  function demoSave() { lsSet(DEMO_KEY, JSON.stringify(demoDb)); }

  // Reproduit en local les règles d'accès appliquées par Supabase (voir supabase/schema.sql).
  function demoVisible() {
    const db = demoDb, u = Store.user;
    if (!u) return { profiles: db.profiles, clients: [], activities: [], quotes: [], appointments: [], payments: [], invoices: [], ad_stats: [] };
    if (u.role === 'admin') {
      return { profiles: db.profiles, clients: db.clients, activities: db.activities, quotes: db.quotes, appointments: db.appointments, payments: db.payments, invoices: db.invoices, ad_stats: db.ad_stats };
    }
    const appointments = db.appointments.filter((a) => a.technician_id === u.id);
    const apptIds = new Set(appointments.map((a) => a.id));
    const ids = new Set(appointments.map((a) => a.client_id));
    db.clients.forEach((c) => { if (c.assigned_to === u.id || c.created_by === u.id) ids.add(c.id); });
    return {
      profiles: db.profiles,
      clients: db.clients.filter((c) => ids.has(c.id)),
      activities: db.activities.filter((a) => ids.has(a.client_id)),
      quotes: [],
      appointments,
      payments: db.payments.filter((p) => p.created_by === u.id || apptIds.has(p.appointment_id)),
      invoices: [],
      ad_stats: []
    };
  }

  // ---------------------------------------------------------------- init / auth
  Store.init = async function () {
    if (cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase) {
      this.mode = 'supabase';
      // Lien d'invitation ou de réinitialisation : l'utilisateur doit choisir un mot de passe.
      this.needPassword = /type=(invite|recovery)/.test(location.hash);
      this.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      const { data } = await this.sb.auth.getSession();
      if (data.session) await this._loadProfile(data.session.user);
      this.sb.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') this.needPassword = true; });
    } else {
      this.mode = 'demo';
      demoLoad();
      const id = lsGet(DEMO_USER_KEY);
      this.user = demoDb.profiles.find((p) => p.id === id && p.active) || null;
    }
  };

  Store._loadProfile = async function (authUser) {
    const { data, error } = await this.sb.from('profiles').select('*').eq('id', authUser.id).single();
    if (error || !data) throw new Error("Profil introuvable. Contactez l'administrateur.");
    if (!data.active) { await this.sb.auth.signOut(); throw new Error('Ce compte est désactivé.'); }
    this.user = Object.assign({ email: authUser.email }, data);
  };

  Store.signIn = async function (email, password) {
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message);
    await this._loadProfile(data.user);
  };

  Store.signInDemo = function (profileId) {
    this.user = demoDb.profiles.find((p) => p.id === profileId) || null;
    lsSet(DEMO_USER_KEY, profileId);
  };

  Store.signOut = async function () {
    if (this.mode === 'supabase') await this.sb.auth.signOut();
    else lsDel(DEMO_USER_KEY);
    this.user = null;
  };

  Store.resetPassword = async function (email) {
    const { error } = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] });
    if (error) throw new Error(error.message);
  };

  Store.setPassword = async function (password) {
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw new Error(error.message);
    this.needPassword = false;
  };

  // ---------------------------------------------------------------- lecture
  Store.loadAll = async function () {
    if (this.mode === 'demo') {
      const v = demoVisible();
      TABLES.forEach((t) => { this.data[t] = v[t].map((r) => Object.assign({}, r)); });
      this.data.settings = Object.assign({}, demoDb.settings);
      return;
    }
    const results = await Promise.all(TABLES.map((t) => this.sb.from(t).select('*')));
    results.forEach((res, i) => {
      if (res.error) throw new Error(res.error.message);
      this.data[TABLES[i]] = res.data;
    });
    const { data: settings } = await this.sb.from('settings').select('*');
    this.data.settings = {};
    (settings || []).forEach((s) => { this.data.settings[s.key] = s.value; });
  };

  // ---------------------------------------------------------------- écriture
  Store.insert = async function (table, obj) {
    let row;
    if (this.mode === 'demo') {
      row = Object.assign({ id: newId(), created_at: new Date().toISOString() }, obj);
      demoDb[table].push(row);
      demoSave();
      row = Object.assign({}, row);
    } else {
      const { data, error } = await this.sb.from(table).insert(obj).select().single();
      if (error) throw new Error(error.message);
      row = data;
    }
    this.data[table].push(row);
    return row;
  };

  Store.update = async function (table, id, patch) {
    let row;
    if (this.mode === 'demo') {
      const target = demoDb[table].find((r) => r.id === id);
      Object.assign(target, patch);
      demoSave();
      row = Object.assign({}, target);
    } else {
      const { data, error } = await this.sb.from(table).update(patch).eq('id', id).select().single();
      if (error) throw new Error(error.message);
      row = data;
    }
    const list = this.data[table];
    const i = list.findIndex((r) => r.id === id);
    if (i >= 0) list[i] = row; else list.push(row);
    return row;
  };

  Store.remove = async function (table, id) {
    if (this.mode === 'demo') {
      demoDb[table] = demoDb[table].filter((r) => r.id !== id);
      if (table === 'clients') {
        ['activities', 'quotes', 'appointments', 'payments'].forEach((t) => { demoDb[t] = demoDb[t].filter((r) => r.client_id !== id); });
      }
      demoSave();
    } else {
      const { error } = await this.sb.from(table).delete().eq('id', id);
      if (error) throw new Error(error.message);
    }
    this.data[table] = this.data[table].filter((r) => r.id !== id);
    if (table === 'clients') {
      ['activities', 'quotes', 'appointments', 'payments'].forEach((t) => { this.data[t] = this.data[t].filter((r) => r.client_id !== id); });
    }
  };

  Store.saveSetting = async function (key, value) {
    if (this.mode === 'demo') {
      demoDb.settings[key] = value;
      demoSave();
    } else {
      const { error } = await this.sb.from('settings').upsert({ key, value });
      if (error) throw new Error(error.message);
    }
    this.data.settings[key] = value;
  };

  // ---------------------------------------------------------------- paiements
  // Crée le lien de paiement par carte (Stripe Checkout) pour un paiement déjà enregistré.
  // En mode réel, c'est la fonction serveur « create-checkout » qui parle à Stripe (la clé secrète n'est jamais dans le navigateur).
  Store.createCardLink = async function (paymentId) {
    if (this.mode === 'demo') {
      const url = location.href.split('#')[0] + '#/demo-paiement/' + paymentId;
      return this.update('payments', paymentId, { checkout_url: url });
    }
    const { data, error } = await this.sb.functions.invoke('create-checkout', { body: { payment_id: paymentId } });
    if (error || !data || !data.url) {
      let msg = 'Impossible de créer le lien de paiement.';
      try { const body = await error.context.json(); if (body.error) msg += ' ' + body.error; } catch (e) {}
      throw new Error(msg);
    }
    return this.refresh('payments', paymentId);
  };

  // ---------------------------------------------------------------- numérotation des devis (DEV-AAAA/MM-0241…)
  const quoteRef = (n) => {
    const d = new Date();
    return 'DEV-' + d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(n).padStart(4, '0');
  };

  Store.nextQuoteReference = async function () {
    if (this.mode === 'demo') {
      const n = (demoDb.settings.quote_counter || 240) + 1;
      demoDb.settings.quote_counter = n;
      demoSave();
      return quoteRef(n);
    }
    const { data, error } = await this.sb.rpc('next_quote_reference');
    if (error) throw new Error('Numérotation impossible : ' + error.message);
    return data;
  };

  // ---------------------------------------------------------------- sauvegarde hebdomadaire (clé rangée dans le coffre privé)
  Store.backupStatus = async function () {
    if (this.mode === 'demo') return { has_secret: !!demoDb.settings.backup_secret_demo, last_backup: null };
    const { data, error } = await this.sb.rpc('backup_status');
    if (error) throw new Error(error.message);
    return data || {};
  };

  Store.setBackupSecret = async function (secret) {
    if (this.mode === 'demo') { demoDb.settings.backup_secret_demo = true; demoSave(); return; }
    const { error } = await this.sb.rpc('set_backup_secret', { p_secret: secret });
    if (error) throw new Error(error.message);
  };

  // ---------------------------------------------------------------- publicité (dépense saisie à la main, ex. Facebook par mois)
  Store.saveAdSpend = async function (platform, day, cost, campaign) {
    const row = { day, platform, campaign: campaign || 'Saisie manuelle', clicks: 0, impressions: 0, cost: Number(cost) || 0, conversions: 0, updated_at: new Date().toISOString() };
    if (this.mode === 'demo') {
      demoDb.ad_stats = demoDb.ad_stats.filter((r) => !(r.day === day && r.platform === platform && r.campaign === row.campaign)).concat([row]);
      demoSave();
    } else {
      const { error } = await this.sb.from('ad_stats').upsert(row, { onConflict: 'day,platform,campaign' });
      if (error) throw new Error(error.message);
    }
    this.data.ad_stats = this.data.ad_stats.filter((r) => !(r.day === day && r.platform === platform && r.campaign === row.campaign)).concat([row]);
  };

  // ---------------------------------------------------------------- factures et avoirs
  // Émission : numéro suivant (FAC-AAAA-0001 / AV-AAAA-0001) attribué par la base, document figé ensuite.
  Store.issueInvoice = async function (id) {
    if (this.mode === 'demo') {
      const inv = demoDb.invoices.find((x) => x.id === id);
      if (!inv || inv.status !== 'brouillon') throw new Error('Cette facture est déjà émise');
      const key = inv.kind === 'avoir' ? 'invoice_counter_avoir' : 'invoice_counter';
      const n = (demoDb.settings[key] || 0) + 1;
      demoDb.settings[key] = n;
      const today = new Date().toISOString().slice(0, 10);
      Object.assign(inv, {
        number: (inv.kind === 'avoir' ? 'AV-' : 'FAC-') + today.slice(0, 4) + '-' + String(n).padStart(4, '0'),
        status: inv.kind === 'facture' && inv.paid_at ? 'payee' : 'emise', issue_date: today, due_date: inv.due_date || today
      });
      if (inv.kind === 'avoir' && inv.ref_invoice_id) {
        const f = demoDb.invoices.find((x) => x.id === inv.ref_invoice_id);
        if (f && ['emise', 'payee'].includes(f.status) && Math.abs(Number(f.total_ttc) + Number(inv.total_ttc)) < 0.01) f.status = 'annulee';
      }
      demoSave();
    } else {
      const { error } = await this.sb.rpc('issue_invoice', { p_id: id });
      if (error) throw new Error(error.message);
    }
    await this.loadAll();
    return this.data.invoices.find((x) => x.id === id);
  };

  Store.getCounter = async function (key) {
    if (this.mode === 'demo') return key === 'devis' ? (demoDb.settings.quote_counter || 240) : (demoDb.settings[key === 'avoir' ? 'invoice_counter_avoir' : 'invoice_counter'] || 0);
    const { data, error } = await this.sb.rpc('get_counter', { p_key: key });
    if (error) throw new Error(error.message);
    return data;
  };

  Store.setCounter = async function (key, n) {
    if (this.mode === 'demo') {
      if (key === 'devis') demoDb.settings.quote_counter = n; else demoDb.settings[key === 'avoir' ? 'invoice_counter_avoir' : 'invoice_counter'] = n;
      demoSave(); return;
    }
    const { error } = await this.sb.rpc('set_counter', { p_key: key, p_value: n });
    if (error) throw new Error(error.message);
  };

  Store.getQuoteCounter = async function () {
    if (this.mode === 'demo') return demoDb.settings.quote_counter || 240;
    const { data, error } = await this.sb.rpc('get_quote_counter');
    if (error) throw new Error(error.message);
    return data;
  };

  Store.setQuoteCounter = async function (n) {
    if (this.mode === 'demo') { demoDb.settings.quote_counter = n; demoSave(); return; }
    const { error } = await this.sb.rpc('set_quote_counter', { p_value: n });
    if (error) throw new Error(error.message);
  };

  // ---------------------------------------------------------------- PDF des devis (signature électronique)
  // Dépose le PDF d'un devis. Le dossier porte le « jeton » secret du lien de signature.
  Store.uploadQuotePdf = async function (quote, file) {
    if (file.type && file.type !== 'application/pdf') throw new Error('Le fichier doit être un PDF.');
    if (file.size > 10 * 1024 * 1024) throw new Error('PDF trop lourd (10 Mo maximum).');
    const bytes = await file.arrayBuffer();
    const doc_hash = await window.SignedPdf.sha256Hex(bytes);
    const sign_token = quote.sign_token || newId();
    const path = sign_token + '/devis.pdf';
    await this.putFile(path, bytes);
    return this.update('quotes', quote.id, { pdf_path: path, doc_hash, sign_token, sign_status: 'aucune', sign_sent_at: null, sign_expires_at: null, with_cgv: false });
  };

  // Enregistre un PDF dans le stockage privé « devis ».
  Store.putFile = async function (path, bytes) {
    if (this.mode === 'demo') {
      if (bytes.byteLength > 1.5 * 1024 * 1024) throw new Error('En mode démo, PDF limité à 1,5 Mo (stockage du navigateur).');
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
      demoDb.files = demoDb.files || {};
      demoDb.files[path] = dataUrl;
      demoSave();
      return;
    }
    const { error } = await this.sb.storage.from('devis').upload(path, new Blob([bytes], { type: 'application/pdf' }), { upsert: true, contentType: 'application/pdf' });
    if (error) throw new Error('Envoi du PDF impossible : ' + error.message);
  };

  Store.uploadCgv = async function (file) {
    if (file.type && file.type !== 'application/pdf') throw new Error('Le fichier doit être un PDF.');
    const bytes = await file.arrayBuffer();
    await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true }); // vérifie que le PDF est lisible
    const path = 'cgv/cgv-' + Date.now() + '.pdf';
    await this.putFile(path, bytes);
    return path;
  };

  // Prépare le document que le client va signer : le devis seul, ou le devis suivi des CGV (fusionnés en un PDF).
  Store.prepareSignaturePdf = async function (quote, cgvPath) {
    const original = quote.sign_token + '/devis.pdf';
    let bytes = await this.getQuotePdf(original);
    let path = original;
    if (cgvPath) {
      const { PDFDocument } = window.PDFLib;
      const out = await PDFDocument.create();
      for (const src of [bytes, await this.getQuotePdf(cgvPath)]) {
        const doc = await PDFDocument.load(src, { ignoreEncryption: true });
        (await out.copyPages(doc, doc.getPageIndices())).forEach((p) => out.addPage(p));
      }
      bytes = await out.save();
      path = quote.sign_token + '/a-signer.pdf';
      await this.putFile(path, bytes);
    }
    const doc_hash = await window.SignedPdf.sha256Hex(bytes);
    return this.update('quotes', quote.id, { pdf_path: path, doc_hash, with_cgv: !!cgvPath });
  };

  // Facture partagée par lien (voir supabase/factures-par-lien.sql). Le jeton reste le même si on renvoie la facture.
  Store.shareInvoice = async function (invoiceId, fileName, base64) {
    if (this.mode === 'demo') {
      demoDb.shared = demoDb.shared || [];
      let d = demoDb.shared.find((x) => x.invoice_id === invoiceId);
      if (!d) { d = { token: newId(), invoice_id: invoiceId, opened_at: null }; demoDb.shared.push(d); }
      Object.assign(d, { file_name: fileName, data: base64 }); demoSave();
      return d.token;
    }
    const { data, error } = await this.sb.from('shared_docs').upsert({ invoice_id: invoiceId, file_name: fileName, data: base64 }, { onConflict: 'invoice_id' }).select('token').single();
    if (error) throw new Error(/shared_docs/.test(error.message) ? 'Envoi par lien pas encore activé : lancez d’abord le SQL « factures-par-lien » dans Supabase.' : error.message);
    return data.token;
  };
  Store.sharedInvoice = async function (invoiceId) {
    if (this.mode === 'demo') return (demoDb.shared || []).find((x) => x.invoice_id === invoiceId) || null;
    const { data, error } = await this.sb.from('shared_docs').select('token, created_at, opened_at').eq('invoice_id', invoiceId).maybeSingle();
    return error ? null : data;
  };

  Store.getQuotePdf = async function (path) {
    if (this.mode === 'demo') {
      const dataUrl = (demoDb.files || {})[path];
      if (!dataUrl) throw new Error('PDF introuvable.');
      return (await fetch(dataUrl)).arrayBuffer();
    }
    const { data, error } = await this.sb.storage.from('devis').download(path);
    if (error) throw new Error('PDF introuvable : ' + error.message);
    return data.arrayBuffer();
  };

  // ---------------------------------------------------------------- statistiques du site (admin)
  // Chiffres agrégés par la base (fonction site_stats, voir supabase/site-stats.sql).
  Store.siteStats = async function (days) {
    if (this.mode === 'demo') return demoSiteStats(days);
    const { data, error } = await this.sb.rpc('site_stats', { p_days: days });
    if (error) throw new Error(error.message);
    return data;
  };

  // Parcours d'un prospect sur le site (visiteur ayant accepté les cookies puis rempli le formulaire).
  Store.clientVisits = async function (clientId) {
    if (this.mode === 'demo') return [];
    const { data, error } = await this.sb.from('site_events').select('*').eq('client_id', clientId).order('created_at').limit(200);
    if (error) throw new Error(error.message);
    return data || [];
  };

  // Données d'exemple pour le mode démo.
  function demoSiteStats(days) {
    const daily = [];
    let visits = 0, clicks = 0, forms = 0;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const weekend = d.getDay() === 0 || d.getDay() === 6;
      const v = 7 + ((i * 7 + 3) % 9) + (weekend ? -3 : 2);
      const c = Math.round(v * 0.35), f = i % 6 === 0 ? 1 : 0;
      daily.push({ day: d.toISOString().slice(0, 10), visits: v, clicks: c, forms: f });
      visits += v; clicks += c; forms += f;
    }
    const pct = (p) => Math.round(visits * p);
    return {
      demo: true,
      days,
      totals: {
        visits, visits_prev: Math.round(visits * 0.86), identified: pct(0.55),
        calls: Math.round(clicks * 0.45), calls_prev: Math.round(clicks * 0.4),
        quote_clicks: Math.round(clicks * 0.4), quote_clicks_prev: Math.round(clicks * 0.35),
        form_starts: forms + 3, form_submits: forms, form_submits_prev: Math.max(0, forms - 1),
        video_plays: pct(0.12), linked_leads: Math.max(0, forms - 1)
      },
      daily,
      sections: [['boues', 0.74], ['desembouage', 0.52], ['process', 0.38], ['societe', 0.27], ['avis', 0.2], ['contact', 0.16]].map(([label, p]) => ({ label, n: pct(p) })),
      clicks: [['tel_portable', 0.1], ['devis_hero', 0.08], ['tel_fixe', 0.04], ['devis_banner', 0.03], ['nav_contact', 0.03], ['avis_google', 0.02]].map(([label, p]) => ({ label, n: Math.max(1, pct(p)) })),
      sources: [['google', 0.52], ['direct', 0.28], ['fiche-google', 0.14], ['facebook', 0.06]].map(([label, p]) => ({ label, n: pct(p) })),
      devices: [['mobile', 0.68], ['desktop', 0.32]].map(([label, p]) => ({ label, n: pct(p) })),
      lead_sources: [{ label: 'google', n: Math.max(1, forms - 1) }]
    };
  }

  // Relit une ligne depuis la base (utilisé pour savoir si le client a payé).
  Store.refresh = async function (table, id) {
    let row;
    if (this.mode === 'demo') {
      demoLoad(); // relit le stockage : le « client » a pu payer dans un autre onglet
      row = Object.assign({}, demoDb[table].find((r) => r.id === id));
    } else {
      const { data, error } = await this.sb.from(table).select('*').eq('id', id).single();
      if (error) throw new Error(error.message);
      row = data;
    }
    const list = this.data[table];
    const i = list.findIndex((r) => r.id === id);
    if (i >= 0) list[i] = row; else list.push(row);
    return row;
  };

  Store.resetDemo = function () {
    demoDb = seed();
    demoSave();
  };

  // ---------------------------------------------------------------- données d'exemple
  function seed() {
    const day = (offset, h, m) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      d.setHours(h || 9, m || 0, 0, 0);
      return d.toISOString();
    };
    const date = (offset) => day(offset).slice(0, 10);
    const A = 'u-admin', T = 'u-tech';
    const c = (id, o) => Object.assign({
      id, created_at: day(-30), created_by: A, type: 'particulier', company: '', email: '', country: 'FR',
      heating_type: 'Gaz', boiler_brand: '', emitter_type: 'Radiateurs', radiators_count: null, loops_count: null,
      last_service_date: null, service_interval_months: 36, notes: '', assigned_to: null
    }, o);

    const clients = [
      c('c1', { name: 'Martine Dupuis', phone: '06 12 34 56 78', email: 'martine.dupuis@example.fr', address: '12 rue Sommeiller', postal_code: '74000', city: 'Annecy', source: 'Google / Fiche Google', status: 'nouveau', radiators_count: 9, notes: 'Radiateurs froids en bas, bruit de circulation.', created_at: day(-2) }),
      c('c2', { name: 'Julien Morel', phone: '06 98 76 54 32', address: '5 avenue de Genève', postal_code: '73100', city: 'Aix-les-Bains', source: 'Site internet', status: 'contacte', heating_type: 'Fioul', radiators_count: 12, created_at: day(-6) }),
      c('c3', { name: 'Copropriété Les Cèdres', type: 'syndic', company: 'Cabinet Foncia Chambéry', phone: '04 79 00 11 22', email: 'gestion@example.fr', address: '30 quai Charles Ravet', postal_code: '73000', city: 'Chambéry', source: 'Partenaire / plombier', status: 'devis', emitter_type: 'Mixte', notes: 'Chaufferie collective, 24 logements.', created_at: day(-15) }),
      c('c4', { name: 'Sophie Lambert', phone: '06 45 67 89 01', address: '8 chemin des Vignes', postal_code: '74200', city: 'Thonon-les-Bains', source: 'Bouche-à-oreille', status: 'devis', heating_type: 'Pompe à chaleur', emitter_type: 'Plancher chauffant', created_at: day(-12) }),
      c('c5', { name: 'Marc Favre', phone: '+41 79 123 45 67', address: 'Rue de Carouge 44', postal_code: '1205', city: 'Genève', country: 'CH', source: 'Recommandation client', status: 'client', radiators_count: 7, last_service_date: date(-20), created_at: day(-60) }),
      c('c6', { name: 'Hélène Roux', phone: '06 22 33 44 55', address: '17 rue Lesdiguières', postal_code: '38000', city: 'Grenoble', source: 'Google / Fiche Google', status: 'client', radiators_count: 10, boiler_brand: 'Saunier Duval', last_service_date: date(-1080), created_at: day(-1100) }),
      c('c7', { name: 'Pierre Girard', phone: '06 77 88 99 00', address: '3 place de l\'Hôtel de Ville', postal_code: '74100', city: 'Annemasse', source: 'Site internet', status: 'client', assigned_to: T, radiators_count: 8, created_at: day(-10) }),
      c('c8', { name: 'Nathalie Blanc', phone: '06 11 22 33 44', address: '21 rue de la République', postal_code: '73200', city: 'Albertville', source: 'Réseaux sociaux', status: 'perdu', created_at: day(-40) })
    ];

    const q = (id, client_id, reference, amount, sent, status) => ({ id, created_at: day(sent), client_id, reference, amount, sent_date: date(sent), status, notes: '' });
    const quotes = [
      q('q1', 'c3', 'D-2026-0142', 4850, -9, 'envoye'),
      q('q2', 'c4', 'D-2026-0151', 690, -3, 'envoye'),
      q('q3', 'c5', 'D-2026-0120', 520, -40, 'accepte'),
      q('q4', 'c7', 'D-2026-0148', 610, -8, 'accepte'),
      q('q5', 'c8', 'D-2026-0101', 580, -35, 'refuse')
    ];

    const a = (id, client_id, technician_id, type, start, duration_min, status, notes) =>
      ({ id, created_at: day(-5), client_id, technician_id, type, start_at: start, duration_min, status, notes: notes || '', report: '' });
    const appointments = [
      a('a1', 'c1', A, 'visite', day(0, 10, 0), 60, 'confirme', 'Diagnostic + prise de mesures.'),
      a('a2', 'c7', T, 'desembouage', day(0, 14, 0), 240, 'planifie', 'Prévoir 2 bidons de produit.'),
      a('a3', 'c2', A, 'visite', day(1, 9, 30), 60, 'planifie'),
      a('a4', 'c6', A, 'entretien', day(3, 8, 30), 180, 'planifie', 'Entretien tous les 3 ans.'),
      a('a5', 'c3', T, 'visite', day(4, 11, 0), 90, 'planifie', 'Rendez-vous avec le gardien.'),
      a('a6', 'c5', A, 'desembouage', day(-20, 8, 0), 300, 'termine')
    ];
    appointments[1].amount_due = 610;
    appointments[5].report = 'Désembouage complet, eau très chargée. Pose d\'un filtre magnétique.';

    const act = (client_id, user_id, type, content, offset) => ({ id: newId(), created_at: day(offset, 11, 0), client_id, user_id, type, content });
    const activities = [
      act('c1', A, 'appel', 'Appel entrant via la fiche Google. RDV visite fixé.', -2),
      act('c2', A, 'appel', 'Rappel du client, intéressé. Visite à planifier.', -5),
      act('c3', A, 'email', 'Devis D-2026-0142 envoyé au syndic.', -9),
      act('c4', A, 'visite', 'Visite faite, plancher chauffant 110 m². Devis envoyé.', -3),
      act('c5', A, 'note', 'Client très satisfait, a laissé un avis Google.', -18),
      act('c8', A, 'statut', 'Statut : Devis envoyé → Perdu (a choisi un concurrent).', -20)
    ];

    const payments = [
      { id: 'p1', created_at: day(-20, 13, 30), created_by: A, client_id: 'c5', appointment_id: 'a6', amount: 520, description: 'Désembouage — Marc Favre', method: 'carte', status: 'paye', paid_at: day(-20, 13, 32), reference: 'AD-P1', checkout_url: null, stripe_session_id: null },
      { id: 'p2', created_at: day(-8, 17, 0), created_by: A, client_id: 'c7', appointment_id: null, amount: 183, description: 'Acompte 30 % — Pierre Girard', method: 'virement', status: 'en_attente', paid_at: null, reference: 'AD-P2', checkout_url: null, stripe_session_id: null }
    ];

    return {
      profiles: [
        { id: A, full_name: 'Sébastien', role: 'admin', phone: '06 58 65 80 56', color: '#1c74c4', active: true },
        { id: T, full_name: 'Thomas (technicien démo)', role: 'technicien', phone: '06 00 00 00 00', color: '#f0752c', active: true }
      ],
      clients, quotes, appointments, activities, payments,
      settings: {}
    };
  }

  window.Store = Store;
})();
