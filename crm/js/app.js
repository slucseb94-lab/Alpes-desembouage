// CRM Alpes Désembouage — interface (routeur, vues, formulaires).
(function () {
  const S = window.Store;
  const APP_VERSION = '55 — rendez-vous sur plusieurs jours';

  // ================================================================ référentiels
  const STATUS = {
    nouveau: { label: 'Nouveau prospect', color: '#1c74c4' },
    contacte: { label: 'Contacté', color: '#7c5cc4' },
    devis: { label: 'Devis envoyé', color: '#e0691f' },
    rdv: { label: 'RDV fixé · devis à signer', color: '#0e8a8a' },
    client: { label: 'Client en cours', color: '#1f9d55' },
    termine: { label: 'Client terminé', color: '#0b6b3a' },
    perdu: { label: 'Perdu', color: '#8a94a3' },
    indesirable: { label: 'Arnaque / robot', color: '#b3261e' }
  };
  // Client en cours (devis signé, intervention pas encore payée) ou client terminé (facture payée)
  const isClient = (c) => !!c && (c.status === 'client' || c.status === 'termine');
  const isDone = (c) => !!c && c.status === 'termine';
  const CLIENT_TYPES = { particulier: 'Particulier', professionnel: 'Professionnel', syndic: 'Syndic / copropriété' };
  const APPT_TYPES = { visite: 'Visite technique', desembouage: 'Désembouage', entretien: 'Entretien', sav: 'SAV / dépannage', autre: 'Autre' };
  const APPT_STATUS = {
    planifie: { label: 'Planifié', color: '#5a6472' },
    confirme: { label: 'Confirmé', color: '#1c74c4' },
    en_route: { label: 'En route', color: '#7c5cc4' },
    en_cours: { label: 'En cours', color: '#e0691f' },
    termine: { label: 'Terminé', color: '#1f9d55' },
    annule: { label: 'Annulé', color: '#b3261e' }
  };
  const QUOTE_STATUS = {
    brouillon: { label: 'Brouillon', color: '#5a6472' },
    envoye: { label: 'En attente', color: '#e0691f' },
    accepte: { label: 'Accepté', color: '#1f9d55' },
    refuse: { label: 'Refusé', color: '#8a94a3' }
  };
  const PAY_STATUS = {
    en_attente: { label: 'À encaisser', color: '#e0691f' },
    paye: { label: 'Payé', color: '#1f9d55' },
    annule: { label: 'Annulé', color: '#8a94a3' }
  };
  const PAY_METHODS = { carte: 'Carte bancaire', virement: 'Virement', cheque: 'Chèque', especes: 'Espèces' };
  const ACT_TYPES = {
    note: { label: 'Note', color: '#5a6472' },
    appel: { label: 'Appel', color: '#1c74c4' },
    joint: { label: 'Joint au téléphone', color: '#1c74c4' },
    vocal: { label: 'Message vocal laissé', color: '#c05621' },
    sans_reponse: { label: 'Appel sans réponse', color: '#8a94a3' },
    sms: { label: 'SMS', color: '#7c5cc4' },
    email: { label: 'E-mail', color: '#0e8a8a' },
    visite: { label: 'Visite / intervention', color: '#1f9d55' },
    demande: { label: 'Demande reçue (site)', color: '#0e8a8a' },
    statut: { label: 'Changement de statut', color: '#e0691f' }
  };
  const SOURCES = ['Google / Fiche Google', 'Site internet', 'Facebook / Instagram (publicité)', 'Bouche-à-oreille', 'Recommandation client', 'Partenaire / plombier', 'Réseaux sociaux', 'Autre'];
  const HEATING = ['Gaz', 'Fioul', 'Pompe à chaleur', 'Bois / granulés', 'Électrique', 'Réseau de chaleur', 'Autre'];
  const EMITTERS = ['Radiateurs', 'Plancher chauffant', 'Mixte'];
  const DURATIONS = { 30: '30 min', 60: '1 h', 90: '1 h 30', 120: '2 h', 180: '3 h', 240: '4 h', 300: '5 h', 480: 'Journée' };
  const SERVICE_TYPES = ['desembouage', 'entretien'];

  // ---------------------------------------------------------------- rendez-vous sur plusieurs jours
  // La durée enregistrée va du début du premier jour à la fin du dernier : le calendrier iPhone affiche donc tout le chantier.
  const apptEnd = (a) => new Date(new Date(a.start_at).getTime() + (Number(a.duration_min) || 60) * 60000);
  const apptLastDay = (a) => { const e = new Date(apptEnd(a).getTime() - 1); e.setHours(0, 0, 0, 0); return e; };
  // Même heure que le début, reportée au jour donné
  const sameTimeOn = (startIso, day) => { const s = new Date(startIso), d = new Date(day); d.setHours(s.getHours(), s.getMinutes(), 0, 0); return d; };
  // Durée de travail du dernier jour (= durée du rendez-vous s'il tient sur un seul jour)
  const apptDayMin = (a) => Math.round((apptEnd(a) - sameTimeOn(a.start_at, apptLastDay(a))) / 60000);
  // Jours travaillés, au format AAAA-MM-JJ. Du vendredi au lundi, le week-end n'est pas compté.
  function apptDays(a) {
    const s = new Date(a.start_at), last = apptLastDay(a), we = (d) => d.getDay() % 6 === 0;
    const skip = !we(s) && !we(last), out = [];
    for (let d = new Date(s.getFullYear(), s.getMonth(), s.getDate()); d <= last; d = addDays(d, 1)) if (!skip || !we(d)) out.push(ymd(d));
    return out.length ? out : [ymd(s)];
  }
  const longDay = (d) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  // « lundi 5 janvier », « lundi 5 janvier et le mardi 6 janvier », « lundi 5 janvier (jusqu'au jeudi 8 janvier) »
  function apptDateText(a) {
    const n = apptDays(a).length, first = longDay(new Date(a.start_at));
    return n === 1 ? first : n === 2 ? first + ' et le ' + longDay(apptLastDay(a)) : first + ' (jusqu\'au ' + longDay(apptLastDay(a)) + ')';
  }
  const apptTouches = (a, from, to) => new Date(a.start_at) < to && apptLastDay(a) >= from;
  const byHour = (x, y) => fmtTime(x.start_at).localeCompare(fmtTime(y.start_at));

  const DEFAULT_TEMPLATES = {
    rappel: { label: 'Rappel de rendez-vous', text: 'Bonjour {nom}, nous vous rappelons votre rendez-vous ({type}) le {date} à {heure}. En cas d\'empêchement, merci de répondre à ce SMS. {entreprise}' },
    en_route: { label: 'Technicien en route', text: 'Bonjour {nom}, {technicien} est en route et arrivera chez vous dans environ 30 minutes. {entreprise}' },
    termine: { label: 'Intervention terminée', text: 'Bonjour {nom}, l\'intervention est terminée. Merci pour votre confiance ! Si vous êtes satisfait, un avis Google nous aiderait beaucoup : {lien_avis}' },
    relance_prospect: { label: 'Relance prospect', text: 'Bonjour {nom}, je reviens vers vous suite à votre demande concernant votre installation de chauffage. Quand pourrais-je vous rappeler ? {entreprise}' },
    relance_devis: { label: 'Relance de devis', text: 'Bonjour {nom}, avez-vous pu consulter notre devis {reference} ? Je reste disponible pour toute question. {entreprise}' },
    entretien: { label: 'Entretien à prévoir', text: 'Bonjour {nom}, votre dernier désembouage date de {dernier_entretien}. Il est conseillé de prévoir un entretien pour garder un chauffage performant. Souhaitez-vous fixer un rendez-vous ? {entreprise}' },
    paiement: { label: 'Lien de paiement par carte', text: 'Bonjour {nom}, voici le lien sécurisé pour régler {montant} par carte bancaire : {lien_paiement} Merci pour votre confiance ! {entreprise}' },
    virement: { label: 'Coordonnées pour virement', text: 'Bonjour {nom}, pour régler {montant} par virement : IBAN {iban} – BIC {bic} – titulaire {titulaire}. Merci d\'indiquer la référence {ref_paiement} dans le libellé. {entreprise}' }
  };
  const PAYMENT_TEMPLATES = ['paiement', 'virement'];
  const DEFAULT_COMPANY = {
    name: 'Alpes Désembouage', review_link: 'https://maps.app.goo.gl/sVYWGCqHb2V59HXk9',
    // Mentions des devis (modifiables dans Réglages → Mentions des devis)
    legal_name: 'Duck Compagny', trade_name: 'Alpes désembouage - STI plomberie',
    address: '875 route départementale 201 B\n73460 Montailleur', phone: '06 58 65 80 56', email: 'alpesdesembouage@gmail.com',
    legal_form: 'SASU', capital: '100 €', siege: '1128 route de Vizeron, 73200 Gilly-sur-Isère',
    siret: '899 390 447 00014', rcs: 'RCS Chambéry 899 390 447', tva_number: 'FR50 899 390 447',
    insurance: 'MAAF n° 173145620 M - MCE - 001', iban: 'FR76 1680 7000 0237 7727 8321 609',
    payment_terms: 'Paiement en espèces, par chèque ou par virement bancaire.',
    validity_days: 30, vat_rate: 10,
    vat_mention: 'Je certifie que les travaux réalisés sont éligibles au taux de TVA réduit de 5,5 % ou 10 % et respectent les conditions prévues par les articles 279-0 bis et 278-0 bis A du Code Général des Impôts.',
    extra_mention: 'Le montant peut être révisé en fonction de l’ajustement des fournitures et/ou de leurs prix.'
  };

  // Catalogue des prestations (prix TTC), modifiable dans Réglages → Catalogue.
  // Texte imposé sous les 3 forfaits de base : toujours le même, quels que soient le devis et le catalogue enregistré
  const FORFAIT_DESC = 'Désembouage complet du circuit de chauffage. Nettoyage mécanique par mélange d\'eau et d\'air sous pression, à l\'aide de la centrale de désembouage Virafal : nettoyage de l\'ensemble du circuit ainsi que de chaque radiateur et/ou boucle de plancher chauffant. Injection de l\'inhibiteur Sentinel X100 pour protéger l\'installation contre la corrosion, le tartre et la formation de boues. Remise en eau, purge et remise en fonction du réseau.';
  const isForfait = (id) => /^(rad|sol|mix)$/.test(id);
  const DEFAULT_CATALOG = [
    { id: 'rad', label: 'Forfait désembouage circuit chauffage inclus 5 radiateurs', description: FORFAIT_DESC, unit: 'forfait', price_ttc: 590 },
    { id: 'rad-sup', label: 'Radiateurs supplémentaires', description: '', unit: 'u', price_ttc: 50 },
    { id: 'sol', label: 'Forfait désembouage du circuit de chauffage au sol inclus 5 boucles', description: FORFAIT_DESC, unit: 'forfait', price_ttc: 590 },
    { id: 'sol-sup', label: 'Boucles supplémentaires', description: '', unit: 'u', price_ttc: 50 },
    { id: 'mix', label: 'Forfait désembouage circuit chauffage inclus 5 radiateurs/boucles de plancher chauffant', description: FORFAIT_DESC, unit: 'forfait', price_ttc: 590 },
    { id: 'mix-sup', label: 'Radiateurs et boucles supplémentaires', description: '', unit: 'u', price_ttc: 50 }
  ];
  // Les 3 types de devis : forfait (5 inclus) + éléments supplémentaires
  const QUOTE_KINDS = {
    radiateurs: { label: 'Radiateurs', title: 'Désembouage Radiateurs', base: 'rad', extra: 'rad-sup', counted: 'radiateurs' },
    plancher: { label: 'Plancher chauffant', title: 'Désembouage plancher chauffant', base: 'sol', extra: 'sol-sup', counted: 'boucles' },
    mixte: { label: 'Radiateurs + plancher', title: 'Désembouage circuit chauffage', base: 'mix', extra: 'mix-sup', counted: 'radiateurs et boucles' }
  };
  const INCLUDED = 5;

  // ================================================================ utilitaires
  const $ = (sel, el) => (el || document).querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const startOfWeek = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const sameDay = (a, b) => ymd(a) === ymd(b);
  const fmt = (iso, opts) => (iso ? new Date(iso).toLocaleString('fr-FR', opts) : '');
  const fmtDate = (iso) => (iso ? fmt(iso.length === 10 ? iso + 'T12:00:00' : iso, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const fmtDay = (d) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmtTime = (iso) => fmt(iso, { hour: '2-digit', minute: '2-digit' });
  const fmtMoney = (n) => (n == null || n === '' ? '—' : Number(n).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }));
  const fmtMoney2 = (n) => Number(n || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

  // ---------------------------------------------------------------- devis et factures en francs suisses (clients en Suisse)
  // La devise est notée sur chaque ligne du document : cur 'CHF' et fx (valeur d'un franc en euros). Aucun changement de la base.
  // Les montants enregistrés restent dans la devise du document ; les statistiques additionnent des euros (toEur).
  const chf = () => Object.assign({ base: 950, extra: 80, fx: 1.07 }, S.data.settings.chf || {}, chfRate());
  function chfRate() { try { const r = JSON.parse(localStorage.getItem('chf-rate')); return r && r.fx > 0 ? { fx: r.fx, date: r.date } : {}; } catch (e) { return {}; } }
  // Cours officiel du jour (Banque centrale européenne)
  async function refreshChfRate() {
    try {
      const old = JSON.parse(localStorage.getItem('chf-rate') || '{}');
      if (old.day === ymd(new Date())) return;
      const j = await (await fetch('https://api.frankfurter.dev/v1/latest?base=CHF&symbols=EUR')).json();
      if (j.rates && j.rates.EUR > 0) localStorage.setItem('chf-rate', JSON.stringify({ fx: j.rates.EUR, date: j.date, day: ymd(new Date()) }));
    } catch (e) { /* hors connexion : dernier cours connu */ }
  }
  const chfLine = (d) => (d && Array.isArray(d.lines) ? d.lines.find((l) => l && l.cur === 'CHF') : null);
  const docCur = (d) => (chfLine(d) ? 'CHF' : 'EUR');
  const toEur = (d, n) => { const l = chfLine(d); return l ? Math.round(Number(n || 0) * (Number(l.fx) || chf().fx) * 100) / 100 : Number(n || 0); };
  const fmtCur = (n, cur) => Number(n || 0).toLocaleString('fr-FR', { style: 'currency', currency: cur || 'EUR' });
  const fmtQuote = (q) => (docCur(q) === 'CHF' ? fmtCur(q.amount, 'CHF') : fmtMoney(q.amount));
  const fmtInv = (i) => fmtCur(i.total_ttc, docCur(i));
  // TVA suisse : seulement avec un numéro de TVA suisse (sinon aucune TVA ne peut être facturée)
  const chVat = () => (String(company().ch_vat_number || '').trim() ? 8.1 : 0);
  const vatFor = (cur) => (cur === 'CHF' ? chVat() : company().vat_rate);
  // Mentions de l'entreprise adaptées à la devise du document
  function docCompany(d, co) {
    if (docCur(d) !== 'CHF') return co;
    return Object.assign({}, co, {
      vat_rate: chVat(), iban: co.iban_chf || co.iban, bic: co.iban_chf ? '' : co.bic,
      payment_terms: 'Montants en francs suisses (CHF). ' + (co.payment_terms || ''),
      vat_mention: 'TVA française non applicable : prestation rattachée à un immeuble situé en Suisse (article 259 A, 2° du Code général des impôts).' +
        (chVat() ? ' TVA suisse n° ' + co.ch_vat_number + '.' : '')
    });
  }
  // Prix d'une prestation du catalogue dans la devise du document
  function priceIn(item, cur) {
    const eur = Number(item.price_ttc) || 0;
    if (cur !== 'CHF') return eur;
    if (/^(rad|sol|mix)$/.test(item.id)) return Number(chf().base);
    if (/^(rad|sol|mix)-sup$/.test(item.id)) return Number(chf().extra);
    return Math.round(eur / chf().fx);
  }
  const curMark = (cur) => (cur === 'CHF' ? { cur: 'CHF', fx: chf().fx } : {});
  function setLineCur(l, cur) { delete l.cur; delete l.fx; return Object.assign(l, curMark(cur)); }
  const editorCur = () => (editor && editor.cur) || 'EUR';
  const curChips = () => '<div class="seg-btns">' + [['EUR', 'Euros (€)'], ['CHF', 'Francs suisses (CHF)']].map(([k, l]) =>
    '<button type="button" class="chip' + (editorCur() === k ? ' on' : '') + '" data-action="q-cur" data-cur="' + k + '">' + l + '</button>').join('') + '</div>' +
    (editorCur() === 'CHF' ? '<p class="muted small">Forfait ' + esc(fmtCur(chf().base, 'CHF')) + ', élément supplémentaire ' + esc(fmtCur(chf().extra, 'CHF')) + '. ' +
      (chVat() ? 'TVA suisse 8,1 % comprise.' : 'Sans TVA.') + ' 1 CHF = ' + String(chf().fx).replace('.', ',') + ' €' + '</p>' : '');
  const toLocalInput =(iso) => { if (!iso) return ''; const d = new Date(iso); return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const daysSince = (iso) => Math.floor((Date.now() - new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).getTime()) / 86400000);
  const relTime = (iso) => {
    const n = daysSince(iso);
    if (n <= 0) return "aujourd'hui";
    if (n === 1) return 'hier';
    if (n < 30) return 'il y a ' + n + ' j';
    return fmtDate(iso);
  };

  const badge = (map, key) => { const s = map[key] || { label: key, color: '#5a6472' }; return '<span class="badge" style="--c:' + s.color + '">' + esc(s.label) + '</span>'; };
  const client = (id) => S.data.clients.find((c) => c.id === id);
  const profile = (id) => S.data.profiles.find((p) => p.id === id);
  const company = () => Object.assign({}, DEFAULT_COMPANY, S.data.settings.company || {});
  const templates = () => {
    const saved = S.data.settings.sms_templates || {};
    const out = {};
    Object.keys(DEFAULT_TEMPLATES).forEach((k) => { out[k] = { label: DEFAULT_TEMPLATES[k].label, text: saved[k] || DEFAULT_TEMPLATES[k].text }; });
    return out;
  };
  const technicians = () => S.data.profiles.filter((p) => p.active);

  // Téléphone au format international pour les liens tel: / sms:
  function intlPhone(phone, country) {
    let p = String(phone || '').replace(/[^\d+]/g, '');
    if (p.startsWith('00')) p = '+' + p.slice(2);
    if (p.startsWith('0')) p = (country === 'CH' ? '+41' : '+33') + p.slice(1);
    return p;
  }
  const fullAddress = (c) => [c.address, [c.postal_code, c.city].filter(Boolean).join(' '), c.country === 'CH' ? 'Suisse' : ''].filter(Boolean).join(', ');
  const mapsUrl = (c) => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(fullAddress(c));
  const wazeUrl = (c) => 'https://waze.com/ul?q=' + encodeURIComponent(fullAddress(c)) + '&navigate=yes';
  const smsUrl = (c, body) => 'sms:' + intlPhone(c.phone, c.country) + '?&body=' + encodeURIComponent(body);

  function nextService(c) {
    if (!c.last_service_date || !c.service_interval_months) return null;
    const d = parseYmd(c.last_service_date);
    d.setMonth(d.getMonth() + Number(c.service_interval_months));
    return d;
  }

  function fillTemplate(text, ctx) {
    const c = ctx.client || {}, a = ctx.appt, q = ctx.quote, p = ctx.payment, co = company(), bank = S.data.settings.bank || {};
    const tech = a && profile(a.technician_id);
    const vars = {
      nom: c.name || '',
      date: a ? apptDateText(a) : '',
      heure: a ? fmtTime(a.start_at).replace(':', 'h') : '',
      type: a ? (APPT_TYPES[a.type] || '').toLowerCase() : '',
      technicien: tech ? tech.full_name.replace(/\s*\(.*\)$/, '') : (S.user ? S.user.full_name : ''),
      reference: q ? q.reference || '' : '',
      dernier_entretien: c.last_service_date ? fmtDate(c.last_service_date) : '',
      entreprise: co.name,
      lien_avis: co.review_link,
      montant: p ? fmtMoney2(p.amount) : '',
      lien_paiement: p ? p.checkout_url || '' : '',
      ref_paiement: p ? p.reference || '' : '',
      iban: bank.iban || '', bic: bank.bic || '', titulaire: bank.holder || ''
    };
    return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  }

  function toast(msg, isError) {
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' toast-error' : '');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('show'), 10);
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, isError ? 5000 : 2600);
  }

  async function guard(fn) {
    try { return await fn(); } catch (e) { console.error(e); toast(e.message || 'Une erreur est survenue.', true); throw e; }
  }

  async function logActivity(client_id, type, content) {
    return S.insert('activities', { client_id, type, content, user_id: S.user.id });
  }

  // Change le statut d'une fiche. Passage en « Perdu » : le motif est demandé (renvoie false si on annule).
  async function setClientStatus(c, status, reason) {
    if (!c || c.status === status) return true;
    if (status === 'perdu' && reason === undefined) {
      reason = await askLostReason(c);
      if (reason === null) return false;
    }
    const from = STATUS[c.status].label;
    const patch = { status };
    if (status === 'perdu') patch.lost_reason = reason ? reason.charAt(0).toUpperCase() + reason.slice(1) : '';
    if (['perdu', 'indesirable', 'client', 'termine'].includes(status)) patch.next_action_at = null;
    await S.update('clients', c.id, patch);
    await logActivity(c.id, 'statut', 'Statut : ' + from + ' → ' + STATUS[status].label + (reason ? ' (' + reason + ')' : ''));
    return true;
  }

  // RDV annulé ou supprimé : si le client n'a plus aucun rendez-vous à venir, il revient à « Devis envoyé » (devis en attente) ou « Contacté »
  async function revertRdvStatus(clientId) {
    const c = client(clientId);
    if (!c || c.status !== 'rdv') return;
    const upcoming = S.data.appointments.some((a) => a.client_id === clientId && !['annule', 'termine'].includes(a.status) && new Date(a.start_at) > new Date());
    const pendingQuote = S.data.quotes.some((q) => q.client_id === clientId && q.status === 'envoye');
    if (!upcoming) await setClientStatus(c, pendingQuote ? 'devis' : 'contacte', 'plus de rendez-vous prévu');
  }

  // ---------------------------------------------------------------- motif de perte
  const LOST_REASONS = ['Trop cher', 'Concurrent choisi', 'Injoignable / ne répond plus', 'Projet reporté ou abandonné', 'Hors zone d’intervention', 'Devis refusé', 'Autre'];

  function askLostReason(c) {
    return new Promise((resolve) => {
      let answered = false;
      openSheet('Pourquoi « ' + c.name + ' » est perdu ?',
        '<p class="muted small">Pour savoir où vous perdez des clients.</p><div class="quick">' +
        LOST_REASONS.map((r) => '<button class="btn btn-ghost" data-r="' + esc(r) + '">' + esc(r) + '</button>').join('') + '</div>' +
        '<label class="field"><span>Précision (facultatif)</span><input id="lost-detail" placeholder="ex. a pris le plombier du coin"></label>',
        (root) => {
          root.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
            answered = true;
            const d = $('#lost-detail', root).value.trim();
            closeModal();
            resolve(b.dataset.r + (d ? ' — ' + d : ''));
          }));
          modal.addEventListener('close', () => { if (!answered) resolve(null); }, { once: true });
        });
    });
  }

  // ---------------------------------------------------------------- rappels (« À rappeler le… »)
  const todayYmd = () => ymd(new Date());

  function askReminder(c, intro) {
    const opts = [[1, 'Demain'], [2, 'Dans 2 jours'], [3, 'Dans 3 jours'], [7, 'Dans 1 semaine'], [14, 'Dans 2 semaines']];
    openSheet('À rappeler quand ?',
      (intro ? '<p class="muted small">' + esc(intro) + '</p>' : '') +
      '<div class="quick">' + opts.map(([n, l]) => '<button class="btn btn-ghost" data-days="' + n + '">' + l + ' <span class="muted small">· ' + esc(fmtDate(ymd(addDays(new Date(), n)))) + '</span></button>').join('') + '</div>' +
      '<div class="remind-custom"><label class="field"><span>Autre date</span><input type="date" id="remind-date" min="' + todayYmd() + '"></label>' +
      '<label class="field"><span>Note (facultatif)</span><input id="remind-note" placeholder="ex. rappeler après 18 h" value="' + esc(c.next_action_note || '') + '"></label>' +
      '<button class="btn btn-primary" data-days="custom">Valider la date</button></div>' +
      '<div class="pay-actions"><button class="btn btn-danger-ghost btn-sm" data-days="none">Pas de rappel</button></div>',
      (root) => root.querySelectorAll('[data-days]').forEach((b) => b.addEventListener('click', async () => {
        const v = b.dataset.days;
        let date = null;
        if (v === 'custom') { date = $('#remind-date', root).value; if (!date) { toast('Choisissez une date.', true); return; } }
        else if (v !== 'none') date = ymd(addDays(new Date(), Number(v)));
        await guard(() => S.update('clients', c.id, { next_action_at: date, next_action_note: date ? $('#remind-note', root).value.trim() : '' }));
        closeModal();
        toast(date ? 'Rappel programmé le ' + fmtDate(date) : 'Pas de rappel');
        render();
      })));
  }

  function reminderLabel(date) {
    const n = Math.round((parseYmd(date) - parseYmd(todayYmd())) / 86400000);
    if (n < 0) return { text: 'en retard de ' + -n + ' j', late: true };
    if (n === 0) return { text: "aujourd'hui", late: false };
    if (n === 1) return { text: 'demain', late: false };
    return { text: 'le ' + fmtDate(date), late: false };
  }

  // ---------------------------------------------------------------- doublons
  const digits9 = (p) => String(p || '').replace(/\D/g, '').slice(-9);
  const normName = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]/g, '');

  function findDuplicate(v, exceptId) {
    const ph = digits9(v.phone), em = String(v.email || '').trim().toLowerCase(), nm = normName(v.name);
    for (const c of S.data.clients) {
      if (c.id === exceptId) continue;
      if (ph.length === 9 && digits9(c.phone) === ph) return { c, why: 'numéro de téléphone' };
      if (em && String(c.email || '').toLowerCase() === em) return { c, why: 'e-mail' };
      if (nm.length > 3 && normName(c.name) === nm && (!v.city || normName(c.city) === normName(v.city))) return { c, why: 'nom' };
    }
    return null;
  }

  // ---------------------------------------------------------------- e-mails (envoyés depuis le Gmail du gérant)
  const emailCfg = () => S.data.settings.email || {};
  const emailReady = () => !!(emailCfg().script_url && emailCfg().secret);

  async function callMailScript(payload) {
    const cfg = emailCfg();
    let res;
    try {
      res = await fetch(cfg.script_url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ secret: cfg.secret }, payload)) });
    } catch (e) { throw new Error("Impossible de joindre le service d'envoi (vérifiez l'URL du script)."); }
    let data;
    try { data = await res.json(); } catch (e) { throw new Error("Réponse inattendue du script Google : vérifiez qu'il est déployé pour « Tout le monde »."); }
    if (!data.ok) throw new Error('Envoi impossible : ' + (data.error || 'erreur inconnue'));
    return data;
  }

  // Corps HTML sobre : paragraphes ; la ligne contenant le lien principal devient un ou plusieurs boutons.
  function emailButton(b) {
    const primary = b.style !== 'ghost';
    return '<a href="' + esc(b.url) + '" style="display:inline-block;margin:0 10px 10px 0;padding:12px 22px;border-radius:8px;font-weight:600;text-decoration:none;' +
      (primary ? 'background:#145a9e;color:#ffffff;border:2px solid #145a9e' : 'background:#ffffff;color:#145a9e;border:2px solid #145a9e') + '">' + esc(b.label) + '</a>';
  }

  function emailHtml(text, opts) {
    opts = opts || {};
    const buttons = opts.buttons || (opts.link ? [{ url: opts.link, label: opts.linkLabel || 'Ouvrir' }] : []);
    const body = esc(text).split(/\n{2,}/).map((p) => {
      if (opts.link && p.trim() === esc(opts.link) && buttons.length) return '<p style="margin:22px 0 12px">' + buttons.map(emailButton).join('') + '</p>';
      return '<p style="margin:0 0 14px">' + p.replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#145a9e">$1</a>') + '</p>';
    }).join('');
    const sig = emailSignatureHtml();
    return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1a1f27;max-width:600px">' + body +
      (sig ? '<div style="margin-top:18px">' + sig + '</div>' : '') + '</div>';
  }

  const emailSignature = () => '\n\nCordialement,';

  // ---------------------------------------------------------------- signature des e-mails (collée depuis Gmail, ou générée)
  function defaultSignatureHtml() {
    const co = company();
    return '<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1a1f27">' +
      '<b style="color:#0d3d73;font-size:15px">' + esc(co.name) + '</b><br>' +
      '<span style="color:#5a6472">Désembouage de circuits de chauffage</span><br>' +
      'Tél. ' + esc(co.phone) + '<br>' +
      '<a href="mailto:' + esc(co.email) + '" style="color:#145a9e">' + esc(co.email) + '</a> · ' +
      '<a href="https://www.alpes-desembouage.fr" style="color:#145a9e">www.alpes-desembouage.fr</a></p>';
  }

  // Nettoie le HTML collé (on garde la mise en forme, on retire tout ce qui pourrait s'exécuter).
  function sanitizeHtml(html) {
    const doc = new DOMParser().parseFromString('<div>' + (html || '') + '</div>', 'text/html');
    doc.querySelectorAll('script,style,iframe,object,embed,form,input,button,meta,link,base').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((n) => {
      Array.from(n.attributes).forEach((a) => {
        const name = a.name.toLowerCase(), val = String(a.value || '').trim().toLowerCase();
        if (name.startsWith('on') || ((name === 'href' || name === 'src') && /^(javascript|vbscript|data:text)/.test(val))) n.removeAttribute(a.name);
      });
    });
    return doc.body.firstChild.innerHTML.trim();
  }

  function htmlToText(html) {
    const doc = new DOMParser().parseFromString('<div>' + (html || '') + '</div>', 'text/html');
    doc.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
    doc.querySelectorAll('p,div,li,tr,h1,h2,h3').forEach((n) => n.append('\n'));
    return doc.body.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  const emailSignatureHtml = () => (emailCfg().signature_html != null ? emailCfg().signature_html : defaultSignatureHtml());

  // ---------------------------------------------------------------- modèles d'e-mail pour l'envoi d'un devis
  const DEFAULT_QUOTE_EMAILS = {
    sans_rdv: 'Bonjour,\n\nVous trouverez ci-joint le devis pour le désembouage complet de votre circuit de chauffage, comprenant {elements}.\n\n{lien}\n\n' +
      'Si vous souhaitez donner suite, nous pourrons convenir d\'un rendez-vous ; il vous suffira de nous retourner le devis signé pour valider l\'intervention.\n\n' +
      'Je reste à votre disposition pour toute question.\n\nBien cordialement,\nSébastien Tilliet',
    rdv: 'Bonjour,\n\nVous trouverez ci-joint le devis pour le désembouage complet de votre circuit de chauffage, comprenant {elements}.\n\n{lien}\n\n' +
      'Pour valider l\'intervention, il vous suffit de me retourner le devis signé : vous pouvez le faire en ligne en quelques secondes, grâce au bouton « Signer le devis » ci-dessus.\n\n' +
      'Pour rappel, votre rendez-vous est prévu {rdv}.\n\n' +
      'Je reste à votre disposition pour toute question.\n\nBien cordialement,\nSébastien Tilliet'
  };
  const quoteEmailTexts = () => Object.assign({}, DEFAULT_QUOTE_EMAILS, S.data.settings.quote_email_templates || {});

  // « 9 radiateurs », « 7 boucles de plancher chauffant »… déduit des lignes du devis (ou de la fiche client)
  function quoteElements(q, c) {
    const lines = Array.isArray(q.lines) ? q.lines : [];
    // Devis rempli depuis la fiche : « Installation : 9 radiateurs et 6 boucles de plancher chauffant. »
    for (const l of lines) { const m = String(l.description || '').match(/^Installation : ([^\n]+?)\.(\n|$)/); if (m) return m[1]; }
    const all =lines.map((l) => String(l.label || '')).join(' ').toLowerCase();
    const kind = /radiateurs\s*\/\s*boucles|radiateurs et boucles/.test(all) ? 'mixte' : /boucle|chauffage au sol|plancher/.test(all) ? 'plancher' : 'radiateurs';
    let n = 0;
    lines.forEach((l) => {
      const m = String(l.label || '').match(/inclus\s+(\d+)/i);
      if (m) n += Number(m[1]) * (Number(l.qty) || 1);
      else if (/suppl/i.test(l.label || '')) n += Number(l.qty) || 0;
    });
    if (!n) n = Number(c.radiators_count) || 0;
    const word = { radiateurs: ['radiateur', 'radiateurs'], plancher: ['boucle de plancher chauffant', 'boucles de plancher chauffant'], mixte: ['radiateur et boucle de plancher chauffant', 'radiateurs et boucles de plancher chauffant'] }[kind];
    return n ? n + ' ' + (n > 1 ? word[1] : word[0]) : word[1];
  }

  // « le jeudi 4 septembre entre 8h et 8h15 » : prochain rendez-vous prévu du client
  function nextRdvText(c) {
    const a = S.data.appointments.filter((x) => x.client_id === c.id && !['annule', 'termine'].includes(x.status) && new Date(x.start_at) > new Date())
      .sort((x, y) => x.start_at.localeCompare(y.start_at))[0];
    if (!a) return { text: 'le … entre … et …', found: false };
    const d = new Date(a.start_at), h = (x) => x.getHours() + 'h' + (x.getMinutes() ? pad(x.getMinutes()) : '');
    return { text: 'le ' + d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' entre ' + h(d) + ' et ' + h(new Date(d.getTime() + 15 * 60000)) +
      (apptDays(a).length > 1 ? ', jusqu\'au ' + longDay(apptLastDay(a)) + ' (' + apptDays(a).length + ' jours)' : ''), found: true };
  }

  function fillQuoteEmail(tpl, q, c, rdv) {
    const vars = { nom: c.name, elements: quoteElements(q, c), rdv: rdv.text, reference: q.reference || '', montant: fmtCur(q.amount, docCur(q)), lien: signUrl(q) };
    let text = tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    // Pas de {lien} dans le modèle : on place les boutons après le premier paragraphe
    if (!text.includes(signUrl(q))) { const parts = text.split('\n\n'); parts.splice(Math.min(2, parts.length), 0, signUrl(q)); text = parts.join('\n\n'); }
    return text;
  }

  // E-mail type pour un prospect arrivé sans téléphone valable ou sans adresse : il répond directement à l'e-mail
  function contactRequestText() {
    return 'Bonjour,\n\nMerci pour votre demande de devis pour le désembouage de votre circuit de chauffage.\n\n' +
      'Afin de vous établir un devis précis et en bonne et due forme, pourriez-vous me communiquer les informations suivantes, en répondant simplement à cet e-mail :\n\n' +
      '- Nom et prénom :\n- Adresse postale complète (lieu de l\'intervention) :\n- Numéro de téléphone :\n- Nombre de radiateurs :\n- Et/ou nombre de boucles de plancher chauffant (visible sur le collecteur) :\n\n' +
      'Dès réception, je vous envoie votre devis dans les plus brefs délais.\n\n' +
      'Je vous remercie par avance et reste à votre disposition pour toute question.\n\nBien cordialement,\n\nSébastien Tilliet\n' + company().name;
  }

  // E-mail « Nos tarifs » : court, le détail est dans la brochure PDF jointe (euros ou francs suisses) et les coordonnées dans la signature.
  const TARIF_PDF = {
    FR: { name: 'Tarifs-Alpes-Desembouage.pdf', url: 'docs/tarifs-desembouage.pdf' },
    CH: { name: 'Tarifs-Alpes-Desembouage-Suisse.pdf', url: 'docs/tarifs-desembouage-suisse.pdf' }
  };
  function tarifTemplate(c) {
    return {
      label: 'Nos tarifs', subject: 'Nos tarifs de désembouage — ' + company().name, attach: TARIF_PDF[c.country === 'CH' ? 'CH' : 'FR'],
      text: 'Bonjour,\n\nSuite à notre conversation téléphonique, vous trouverez en pièce jointe nos tarifs, ainsi que nos coordonnées ci-dessous.\n\n' +
        'Je reste à votre disposition pour toute question.\n\nBien cordialement,\n\nSébastien Tilliet'
    };
  }

  // E-mail de confirmation d'un rendez-vous (envoyé à la main, depuis le bouton E-mail)
  function apptConfirmText(a, c) {
    const d = new Date(a.start_at), h = (x) => x.getHours() + 'h' + (x.getMinutes() ? pad(x.getMinutes()) : '');
    const el = elementsToClean(c), n = el ? (el.long.match(/\d+/g) || []).reduce((s, x) => s + Number(x), 0) : 0;
    const addr = fullAddress(c);
    return 'Bonjour,\n\nJe vous confirme notre rendez-vous pour le désembouage de votre circuit de chauffage' + (el ? ' (' + el.long + ')' : '') + ' :\n\n' +
      '- Date : le ' + d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ', arrivée entre ' + h(d) + ' et ' + h(new Date(d.getTime() + 15 * 60000)) + '\n' +
      (addr ? '- Adresse : ' + addr + '\n' : '') +
      '- Durée : ' + (apptDays(a).length > 1 ? apptDays(a).length + ' jours, le ' + apptDateText(a) : n > 10 ? 'prévoyez une bonne partie de la journée' : 'environ une demi-journée') + '\n\n' +
      'Pour le bon déroulement de l\'intervention, merci de prévoir un accès libre aux radiateurs' + (el && /boucle/.test(el.long) ? ', au collecteur du plancher chauffant' : '') + ' et à la chaudière, ' +
      'une prise électrique et un point d\'eau à proximité, ainsi que la présence d\'une personne majeure pendant l\'intervention.\n\n' +
      'En cas d\'empêchement, merci de me prévenir au moins 48 heures à l\'avance au ' + company().phone + '.\n\n' +
      'À très bientôt,\n\nSébastien Tilliet\n' + company().name;
  }

  function quoteEmailTemplates(q, c) {
    const t = quoteEmailTexts(), rdv = nextRdvText(c);
    return [
      { key: 'sans_rdv', label: 'Sans rendez-vous', text: fillQuoteEmail(t.sans_rdv, q, c, rdv) },
      { key: 'rdv', label: 'Rendez-vous confirmé', text: fillQuoteEmail(t.rdv, q, c, rdv), preferred: rdv.found }
    ];
  }

  function emailSheet(c, opts) {
    if (!c.email) { toast("Aucune adresse e-mail sur cette fiche.", true); return; }
    const tpls = opts.templates || [];
    const chosen = tpls.find((t) => t.preferred) || tpls[0];
    let current = chosen; // modèle affiché (il peut avoir sa propre pièce jointe)
    const attachNote = () => { const names = (opts.attachments || []).concat(current && current.attach ? [current.attach] : [], opts.pdf ? [opts.pdf] : []).map((a) => a.name); return names.length ? ' <b>Pièce jointe : ' + esc(names.join(', ')) + '</b>' : ''; };
    const text0 = chosen ? chosen.text : opts.text || ('Bonjour ' + c.name + ',\n\n' + emailSignature().trim());
    if (!emailReady()) {
      openSheet('E-mail à ' + c.name,
        '<p class="muted">L\'envoi direct depuis le CRM n\'est pas encore réglé' + (S.isAdmin() ? ' (Réglages → Envoi des e-mails)' : '') + '. En attendant, l\'e-mail s\'ouvre dans votre messagerie.</p>' +
        '<div class="pay-actions"><a class="btn btn-primary" href="mailto:' + esc(c.email) + '?subject=' + encodeURIComponent((chosen && chosen.subject) || opts.subject || '') + '&body=' + encodeURIComponent(text0) + '" data-m="open">' + icon('mail') + 'Ouvrir ma messagerie</a></div>',
        (root) => $('[data-m=open]', root).addEventListener('click', () => logActivity(c.id, 'email', opts.logText || ('E-mail : ' + (opts.subject || ''))).catch(() => {})));
      return;
    }
    openSheet('E-mail à ' + c.name,
      '<div class="form-grid">' +
      '<label class="field"><span>À</span><input value="' + esc(c.email) + '" disabled></label>' +
      '<label class="field"><span>Objet</span><input id="mail-subject" value="' + esc((chosen && chosen.subject) || opts.subject || '') + '"></label>' +
      (tpls.length > 1 ? '<div class="field"><span>Modèle de message</span><div class="seg-btns">' +
        tpls.map((t, i) => '<button type="button" class="chip' + (t === chosen ? ' on' : '') + '" data-tpl="' + i + '">' + esc(t.label) + '</button>').join('') + '</div></div>' : '') +
      '<label class="field"><span>Message</span><textarea id="mail-text" rows="12">' + esc(text0) + '</textarea></label>' +
      '<p class="muted small" style="grid-column:1/-1">' +
      (opts.link ? 'Le lien apparaîtra sous forme de bouton' + ((opts.buttons || []).length > 1 ? 's' : '') + ' ' +
        (opts.buttons || [{ label: opts.linkLabel || 'Ouvrir' }]).map((b) => '« ' + esc(b.label) + ' »').join(' et ') + '. ' : '') +
      'Votre signature est ajoutée automatiquement en bas de l\'e-mail.' +
      '<span id="mail-attach">' + attachNote() + '</span></p>' +
      '</div><div class="pay-actions"><button class="btn btn-primary btn-lg" data-m="send">' + icon('mail') + 'Envoyer</button></div>',
      (root) => {
        root.querySelectorAll('[data-tpl]').forEach((b) => b.addEventListener('click', () => {
          const t = tpls[Number(b.dataset.tpl)];
          $('#mail-text', root).value = t.text;
          if (t.subject) $('#mail-subject', root).value = t.subject;
          current = t; $('#mail-attach', root).innerHTML = attachNote();
          root.querySelectorAll('[data-tpl]').forEach((x) => x.classList.toggle('on', x === b));
        }));
        const btn = $('[data-m=send]', root);
        btn.addEventListener('click', async () => {
          const subject = $('#mail-subject', root).value.trim(), text = $('#mail-text', root).value;
          if (!subject) { toast("Ajoutez un objet.", true); return; }
          btn.disabled = true; btn.textContent = 'Envoi…';
          try {
            const sigText = htmlToText(emailSignatureHtml());
            // Brochure introuvable : on n'envoie pas l'e-mail sans elle
            const attachments = (opts.attachments || []).slice();
            if (current && current.attach) attachments.push(await guard(async () => {
              const res = await fetch(current.attach.url);
              if (!res.ok) throw new Error('Pièce jointe introuvable : ' + current.attach.name);
              return { name: current.attach.name, type: 'application/pdf', base64: await bytesToBase64(new Uint8Array(await res.arrayBuffer())) };
            }));
            // PDF fabriqué ou téléchargé au moment de l'envoi (devis)
            if (opts.pdf) attachments.push(await guard(async () => ({ name: opts.pdf.name, type: 'application/pdf', base64: await bytesToBase64(await opts.pdf.load()) })));
            const r = await guard(() => callMailScript({ to: c.email, subject, text: text + (sigText ? '\n\n' + sigText : ''), html: emailHtml(text, opts), fromName: company().name, attachments }));
            // Ancien script Google (sans gestion des pièces jointes) : l'e-mail part, mais sans le PDF
            if (attachments.length && !(r && r.attachments > 0)) setTimeout(() => toast('E-mail envoyé SANS la pièce jointe : mettez à jour le script Google (voir le guide).', true), 2700);
            if (opts.onSent) opts.onSent();
            await logActivity(c.id, 'email', opts.logText || ('E-mail envoyé : ' + subject));
            closeModal(); toast('E-mail envoyé à ' + c.email); render();
            if (opts.after) opts.after();
          } catch (e) { btn.disabled = false; btn.innerHTML = icon('mail') + 'Envoyer'; }
        });
      });
  }

  // ================================================================ calendrier iPhone (via le calendrier Google « CRM Alpes Désembouage »)
  // Les rendez-vous d'UN profil (celui qui a activé la synchro) sont envoyés vers son calendrier Google, affiché sur l'iPhone.
  // Dans l'autre sens : les rendez-vous notés sur l'iPhone dans ce calendrier apparaissent dans l'agenda du CRM, à relier à un client.
  const calCfg = () => S.data.settings.calendar || {};
  const calReady = () => emailReady() && !!calCfg().enabled && !!calCfg().profile_id;
  // Lecture du calendrier (rendez-vous perso compris) : réservée au propriétaire du calendrier, jamais aux autres utilisateurs
  const calMine = () => calReady() && !!S.user && S.user.id === calCfg().profile_id;
  const calOwns = (a) => calReady() && a.technician_id === calCfg().profile_id;
  let calExternal = {}; // événements notés sur l'iPhone, pas encore reliés au CRM
  const calPulled = {};

  // Nombre d'éléments à désembouer : devis (accepté, sinon le plus récent) en priorité, sinon la fiche client.
  // Renvoie { long: '9 radiateurs et 6 boucles de plancher chauffant', short: '9 rad. + 6 boucles' } ou null.
  function elementsToClean(c) {
    if (!c || !c.id) return null;
    const qs = S.data.quotes.filter((q) => q.client_id === c.id && q.status !== 'refuse')
      .sort((x, y) => (x.status === 'accepte') - (y.status === 'accepte') || String(x.created_at).localeCompare(String(y.created_at)));
    let rad = 0, loops = 0;
    const q = qs[qs.length - 1];
    const fromQuote = q ? quoteElements(q, Object.assign({}, c, { radiators_count: 0 })) : '';
    const m = /^\d/.test(fromQuote) ? fromQuote : '';
    if (m) {
      const r = m.match(/(\d+)\s+radiateur/), b = m.match(/(\d+)\s+boucle/);
      if (r) rad = Number(r[1]);
      if (b) loops = Number(b[1]);
      if (!r && !b) { const n = Number(m.match(/^\d+/)[0]); if (/plancher/.test(m)) loops = n; else rad = n; }
    } else { rad = Number(c.radiators_count) || 0; loops = Number(c.loops_count) || 0; }
    if (!rad && !loops) return null;
    return {
      long: [rad ? plural(rad, 'radiateur', 'radiateurs') : '', loops ? plural(loops, 'boucle de plancher chauffant', 'boucles de plancher chauffant') : ''].filter(Boolean).join(' et '),
      short: [rad ? rad + ' rad.' : '', loops ? plural(loops, 'boucle', 'boucles') : ''].filter(Boolean).join(' + ')
    };
  }

  function calEvent(a) {
    const c = client(a.client_id) || {};
    const start = new Date(a.start_at), end = new Date(start.getTime() + (Number(a.duration_min) || 60) * 60000);
    const el = elementsToClean(c);
    return {
      crm_id: a.id, gcal_id: a.gcal_event_id || null,
      title: (a.status === 'termine' ? '✓ ' : '') + (APPT_TYPES[a.type] || 'Rendez-vous') + ' — ' + (c.name || 'Client') + (el ? ' (' + el.short + ')' : ''),
      start: start.toISOString(), end: end.toISOString(), location: fullAddress(c),
      description: [apptDays(a).length > 1 ? 'Chantier sur ' + apptDays(a).length + ' jours' : '', el ? 'À désembouer : ' + el.long : '', c.phone ? 'Tél. ' + c.phone : '', 'Statut : ' + (APPT_STATUS[a.status] || {}).label, a.notes ? 'Consignes : ' + a.notes : '',
        'Fiche CRM : ' + location.origin + location.pathname.replace(/index\.html$/, '') + '#/clients/' + c.id].filter(Boolean).join('\n')
    };
  }

  // Envoie (ou retire) un rendez-vous du calendrier. Ne bloque jamais l'utilisation du CRM.
  async function calPush(a) {
    if (!a || !calReady()) return;
    try {
      if (!calOwns(a) || a.status === 'annule') {
        if (a.gcal_event_id) await callMailScript({ action: 'cal_delete', gcal_id: a.gcal_event_id });
        await calRemoveDuplicates(a.id, null); // au cas où d'autres copies traîneraient dans le calendrier
        if (a.gcal_event_id) await S.update('appointments', a.id, { gcal_event_id: null, gcal_synced_at: new Date().toISOString() });
        return;
      }
      const r = await callMailScript(Object.assign({ action: 'cal_upsert' }, calEvent(a)));
      await S.update('appointments', a.id, { gcal_event_id: r.id, gcal_synced_at: new Date().toISOString() });
      // Ancien événement non retrouvé (rendez-vous déplacé…) : on supprime les copies restées à l'ancienne date
      await calRemoveDuplicates(a.id, r.id);
    } catch (e) { toast('Calendrier iPhone non mis à jour : ' + e.message, true); }
  }

  // Supprime du calendrier tous les événements du même rendez-vous du CRM, sauf celui à garder
  async function calRemoveDuplicates(crmId, keepId) {
    const from = addDays(new Date(), -180), to = addDays(new Date(), 400);
    const res = await callMailScript({ action: 'cal_list', from: from.toISOString(), to: to.toISOString() });
    for (const ev of res.events || []) {
      if (ev.crm_id === crmId && ev.id !== keepId) await callMailScript({ action: 'cal_delete', gcal_id: ev.id });
    }
  }

  async function calRemove(a) {
    if (!a || !a.gcal_event_id || !calReady()) return;
    try { await callMailScript({ action: 'cal_delete', gcal_id: a.gcal_event_id }); } catch (e) { toast('Calendrier iPhone non mis à jour : ' + e.message, true); }
  }

  // Récupère le calendrier sur une période : applique les déplacements faits sur l'iPhone et repère les nouveaux rendez-vous.
  async function calPull(from, to) {
    if (!calMine()) return false;
    const res = await callMailScript({ action: 'cal_list', from: from.toISOString(), to: to.toISOString() });
    let changed = false;
    const ext = {};
    for (const ev of res.events || []) {
      if (ev.crm_id) {
        const a = S.data.appointments.find((x) => x.id === ev.crm_id);
        if (!a || a.status === 'annule') continue;
        const synced = a.gcal_synced_at ? new Date(a.gcal_synced_at).getTime() : 0;
        const dur = Math.max(15, Math.round((new Date(ev.end) - new Date(ev.start)) / 60000));
        const moved = new Date(ev.start).getTime() !== new Date(a.start_at).getTime() || dur !== Number(a.duration_min);
        if (moved && new Date(ev.updated).getTime() > synced + 5000) {
          await S.update('appointments', a.id, { start_at: new Date(ev.start).toISOString(), duration_min: dur, gcal_synced_at: new Date().toISOString() });
          await logActivity(a.client_id, 'note', 'RDV déplacé depuis le calendrier iPhone : ' + fmtDate(ev.start) + ' à ' + fmtTime(ev.start));
          changed = true;
        }
      } else if (!ev.all_day) ext[ev.id] = ev;
    }
    Object.keys(calExternal).forEach((id) => { const d = new Date(calExternal[id].start); if (d >= from && d < to && !ext[id]) { delete calExternal[id]; changed = true; } });
    Object.keys(ext).forEach((id) => { if (!calExternal[id]) changed = true; });
    Object.assign(calExternal, ext);
    return changed;
  }

  // Devine le client d'après le titre noté sur l'iPhone (« Désembouage Dupuis » → Martine Dupuis)
  function guessClient(text) {
    const t = normName(text);
    let best = null, score = 0;
    S.data.clients.forEach((c) => {
      if (c.status === 'indesirable') return;
      const hits = String(c.name || '').split(/[\s,.-]+/).map(normName).filter((p) => p.length > 2 && t.includes(p)).length;
      if (hits > score) { score = hits; best = c; }
    });
    return best;
  }
  const guessType = (text) => { const t = normName(text); return /desemb/.test(t) ? 'desembouage' : /entretien/.test(t) ? 'entretien' : /sav|depann|panne/.test(t) ? 'sav' : /visite|diag/.test(t) ? 'visite' : 'autre'; };

  // Rendez-vous noté sur l'iPhone : affiché comme créneau perso « occupé » (visible uniquement par son propriétaire)
  function extRow(ev) {
    const end = new Date(ev.end);
    return '<div class="appt appt-ext"><div class="appt-time">' + esc(fmtTime(ev.start)) + '</div><div class="appt-main"><div class="appt-title">' + esc(ev.title || 'Occupé') + '</div>' +
      '<div class="appt-sub">Perso · occupé jusqu’à ' + esc(fmtTime(end.toISOString())) + ' · <button class="link" data-action="cal-link" data-id="' + esc(ev.id) + '">C’est un client ?</button></div></div></div>';
  }

  // ================================================================ icônes
  const ICONS = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.5"/>',
    columns: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/>',
    team: '<circle cx="12" cy="7" r="4"/><path d="M5 21c0-4 3-7 7-7s7 3 7 7"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    sms: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
    nav: '<path d="M3 11l19-9-9 19-2-8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    chevL: '<path d="M15 18l-6-6 6-6"/>',
    chevR: '<path d="M9 18l6-6-6-6"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    pin: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>',
    euro: '<path d="M18 6.5A7 7 0 1 0 18 17.5"/><path d="M4 10h10M4 14h10"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'
  };
  const icon = (name, cls) => '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';

  // ================================================================ formulaires (fenêtre modale)
  const modal = $('#modal');

  function closeModal() { if (modal.open) modal.close(); modal.innerHTML = ''; delete modal.dataset.payment; }
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  function fieldHtml(f, v) {
    if (f.section) return '<h4 class="form-section">' + esc(f.section) + '</h4>';
    const val = v == null ? (f.default == null ? '' : f.default) : v;
    const req = f.required ? ' required' : '';
    const id = 'f-' + f.name;
    let input;
    if (f.type === 'select') {
      const opts = Array.isArray(f.options) ? f.options.map((o) => [o, o]) : Object.entries(f.options);
      input = '<select id="' + id + '" name="' + f.name + '"' + req + '>' +
        (f.empty !== undefined ? '<option value="">' + esc(f.empty) + '</option>' : '') +
        opts.map(([k, l]) => '<option value="' + esc(k) + '"' + (String(val) === String(k) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
    } else if (f.type === 'file') {
      input = '<input id="' + id + '" name="' + f.name + '" type="file" accept="' + esc(f.accept || '') + '">';
    } else if (f.type === 'textarea') {
      input = '<textarea id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 3) + '"' + req + ' placeholder="' + esc(f.placeholder || '') + '">' + esc(val) + '</textarea>';
    } else {
      const v2 = f.type === 'datetime-local' ? toLocalInput(val) : val;
      input = '<input id="' + id + '" name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(v2) + '"' + req +
        (f.step ? ' step="' + f.step + '"' : '') + (f.inputmode ? ' inputmode="' + f.inputmode + '"' : '') + ' placeholder="' + esc(f.placeholder || '') + '">';
    }
    return '<label class="field' + (f.half ? ' half' : '') + '" for="' + id + '"><span>' + esc(f.label) + (f.required ? ' *' : '') + '</span>' + input + (f.hint ? '<small>' + esc(f.hint) + '</small>' : '') + '</label>';
  }

  function openForm(opts) {
    const values = opts.values || {};
    modal.innerHTML =
      '<form class="modal-card" novalidate>' +
      '<header class="modal-head"><h3>' + esc(opts.title) + '</h3><button type="button" class="icon-btn" data-close aria-label="Fermer">✕</button></header>' +
      '<div class="modal-body form-grid">' + opts.fields.map((f) => fieldHtml(f, values[f.name])).join('') + '</div>' +
      '<footer class="modal-foot">' +
      (opts.onDelete ? '<button type="button" class="btn btn-danger-ghost" data-delete>Supprimer</button>' : '') +
      '<span class="spacer"></span><button type="button" class="btn btn-ghost" data-close>Annuler</button>' +
      '<button type="submit" class="btn btn-primary">' + esc(opts.submitLabel || 'Enregistrer') + '</button></footer></form>';
    const form = $('form', modal);
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
    if (opts.onDelete) {
      const del = $('[data-delete]', modal);
      del.addEventListener('click', async () => {
        if (del.dataset.confirm !== '1') { del.dataset.confirm = '1'; del.textContent = 'Confirmer la suppression ?'; return; }
        await guard(opts.onDelete);
        closeModal();
        render();
      });
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const out = {};
      opts.fields.forEach((f) => {
        if (!f.name) return;
        if (f.type === 'file') { out[f.name] = form.elements[f.name].files[0] || null; return; }
        let v = form.elements[f.name].value.trim();
        if (f.type === 'number') v = v === '' ? null : Number(v);
        else if (f.type === 'datetime-local') v = v ? new Date(v).toISOString() : null;
        else if (f.type === 'date' || f.nullable) v = v || null;
        out[f.name] = v;
      });
      const btn = $('[type=submit]', form);
      btn.disabled = true;
      let res;
      try { res = await guard(() => opts.onSubmit(out)); } catch (err) { btn.disabled = false; return; }
      closeModal(); render();
      if (opts.after) opts.after(res);
    });
    modal.showModal();
    if (opts.bind) opts.bind(form);
    if (opts.fields.some((x) => x.name === 'address')) bindAddressAutocomplete(modal);
    const first = form.querySelector('input:not([type=hidden]), select, textarea');
    if (first && window.matchMedia('(min-width: 700px)').matches) first.focus();
  }

  function openSheet(title, bodyHtml, bind) {
    modal.innerHTML = '<div class="modal-card"><header class="modal-head"><h3>' + esc(title) + '</h3><button type="button" class="icon-btn" data-close aria-label="Fermer">✕</button></header><div class="modal-body">' + bodyHtml + '</div></div>';
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
    if (bind) bind(modal);
    modal.showModal();
  }

  // ---------------------------------------------------------------- formulaires métier
  function clientFields() {
    const f = [
      { section: 'Coordonnées' },
      { name: 'name', label: 'Nom (ou nom de la copropriété)', required: true },
      { name: 'type', label: 'Type', type: 'select', options: CLIENT_TYPES, half: true },
      { name: 'company', label: 'Société / syndic', half: true },
      { name: 'phone', label: 'Téléphone', type: 'tel', half: true, inputmode: 'tel' },
      { name: 'email', label: 'E-mail', type: 'email', half: true },
      { name: 'address', label: 'Adresse' },
      { name: 'postal_code', label: 'Code postal', half: true, inputmode: 'numeric' },
      { name: 'city', label: 'Ville', half: true },
      { name: 'country', label: 'Pays', type: 'select', options: { FR: 'France', CH: 'Suisse' }, half: true },
      { name: 'source', label: 'Origine du contact', type: 'select', options: SOURCES, empty: '—', half: true },
      { name: 'status', label: 'Statut', type: 'select', options: Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.label])), half: true }
    ];
    if (S.isAdmin()) f.push({ name: 'assigned_to', label: 'Technicien référent', type: 'select', options: Object.fromEntries(technicians().map((p) => [p.id, p.full_name])), empty: 'Aucun', nullable: true, half: true });
    return f.concat([
      { section: 'Installation de chauffage' },
      { name: 'heating_type', label: 'Énergie', type: 'select', options: HEATING, empty: '—', half: true },
      { name: 'boiler_brand', label: 'Chaudière / PAC (marque, modèle)', half: true },
      { name: 'emitter_type', label: 'Émetteurs', type: 'select', options: EMITTERS, empty: '—', half: true },
      { name: 'radiators_count', label: 'Nombre de radiateurs', type: 'number', half: true, inputmode: 'numeric' },
      { name: 'loops_count', label: 'Nombre de boucles de plancher chauffant', type: 'number', half: true, inputmode: 'numeric' },
      { name: 'last_service_date', label: 'Dernier désembouage / entretien', type: 'date', half: true },
      { name: 'service_interval_months', label: 'Rappel entretien tous les', type: 'select', options: { 12: '1 an', 24: '2 ans', 36: '3 ans', 48: '4 ans', 60: '5 ans' }, default: 36, half: true },
      { name: 'notes', label: 'Notes', type: 'textarea', rows: 3 }
    ]);
  }

  function editClient(c, preset) {
    let dupWarned = null, askLost = false;
    openForm({
      title: c ? 'Modifier la fiche' : 'Nouveau prospect / client',
      fields: clientFields(),
      values: c || Object.assign({ status: 'nouveau', country: 'FR', type: 'particulier' }, preset || {}),
      onSubmit: async (v) => {
        v.radiators_count = v.radiators_count == null ? null : Math.round(v.radiators_count);
        v.loops_count = v.loops_count == null ? null : Math.round(v.loops_count);
        v.service_interval_months = Number(v.service_interval_months) || 36;
        // Doublon possible : on prévient une fois, un second clic sur « Enregistrer » crée quand même la fiche.
        const dup = findDuplicate(v, c ? c.id : null);
        if (dup && dupWarned !== dup.c.id) {
          dupWarned = dup.c.id;
          const body = $('#modal .modal-body');
          const old = $('.dup-warn', body); if (old) old.remove();
          body.insertAdjacentHTML('afterbegin', '<div class="dup-warn">Une fiche existe déjà avec le même ' + esc(dup.why) + ' : <a href="#/clients/' + dup.c.id + '"><b>' + esc(dup.c.name) + '</b></a> (' + esc(STATUS[dup.c.status].label) + ').<br>Cliquez à nouveau sur « Enregistrer » pour ' + (c ? 'enregistrer' : 'créer la fiche') + ' quand même.</div>');
          body.scrollTop = 0;
          throw new Error('Fiche similaire trouvée : vérifiez avant d’enregistrer.');
        }
        if (c) {
          const old = c.status;
          if (v.status === 'perdu' && old !== 'perdu') askLost = true;
          if (['indesirable', 'client', 'termine'].includes(v.status)) v.next_action_at = null;
          await S.update('clients', c.id, v);
          if (old !== v.status && !askLost) await logActivity(c.id, 'statut', 'Statut : ' + STATUS[old].label + ' → ' + STATUS[v.status].label);
          toast('Fiche mise à jour');
        } else {
          v.created_by = S.user.id;
          const row = await S.insert('clients', v);
          toast('Fiche créée');
          location.hash = '#/clients/' + row.id;
        }
      },
      after: async () => {
        if (!askLost) return;
        const reason = await askLostReason(c);
        await guard(async () => {
          await S.update('clients', c.id, { lost_reason: reason || '', next_action_at: null });
          await logActivity(c.id, 'statut', 'Statut : → Perdu' + (reason ? ' (' + reason + ')' : ''));
        });
        render();
      },
      onDelete: c && S.isAdmin() ? async () => { await S.remove('clients', c.id); toast('Fiche supprimée'); location.hash = '#/clients'; } : null
    });
  }

  function editAppointment(a, preset) {
    const base = a || preset || {}, multi = base.start_at && apptDays(base).length > 1;
    const dayMin = base.start_at && base.duration_min ? apptDayMin(base) : Number(base.duration_min) || 60;
    const durations = Object.entries(DURATIONS).map(([k, l]) => [Number(k), l]);
    // Durée hors liste (rendez-vous étiré sur l'iPhone) : on la garde telle quelle
    if (!DURATIONS[dayMin]) durations.push([dayMin, dayMin > 0 ? Math.floor(dayMin / 60) + ' h ' + pad(dayMin % 60) : 'Fin à ' + fmtTime(apptEnd(base).toISOString())]);
    const clients = S.data.clients.slice().sort((x, y) => x.name.localeCompare(y.name, 'fr'));
    if (!a && !clients.length) { toast("Créez d'abord une fiche client.", true); return; }
    const fields = [
      { name: 'client_id', label: 'Client', type: 'select', options: Object.fromEntries(clients.map((c) => [c.id, c.name + (c.city ? ' — ' + c.city : '')])), required: true, empty: 'Choisir…' },
      { name: 'type', label: "Type d'intervention", type: 'select', options: APPT_TYPES, half: true },
      { name: 'status', label: 'Statut', type: 'select', options: Object.fromEntries(Object.entries(APPT_STATUS).map(([k, v]) => [k, v.label])), half: true },
      { name: 'start_at', label: 'Date et heure', type: 'datetime-local', required: true, half: true },
      { name: 'last_day', label: 'Dernier jour (si plusieurs jours)', type: 'date', half: true, hint: 'Laissez vide pour un rendez-vous sur un seul jour.' },
      { name: 'duration_min', label: 'Durée par jour', type: 'select', options: Object.fromEntries(durations), half: true }
    ];
    if (S.isAdmin()) fields.push({ name: 'technician_id', label: 'Technicien', type: 'select', options: Object.fromEntries(technicians().map((p) => [p.id, p.full_name])) });
    if (S.isAdmin()) fields.push({ name: 'amount_due', label: 'Montant à encaisser sur place (€ TTC)', type: 'number', step: '0.01', inputmode: 'decimal', hint: 'Pré-rempli pour le technicien au moment d’encaisser.' });
    fields.push({ name: 'notes', label: 'Consignes / matériel à prévoir', type: 'textarea', rows: 3 });
    const def = new Date(); def.setDate(def.getDate() + 1); def.setHours(9, 0, 0, 0);
    openForm({
      title: a ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous',
      fields,
      values: Object.assign({ type: 'visite', status: 'planifie', start_at: def.toISOString(), technician_id: S.user.id }, base, { duration_min: dayMin, last_day: multi ? ymd(apptLastDay(base)) : '' }),
      bind: (form) => {
        const start = form.elements.start_at, last = form.elements.last_day, dur = form.elements.duration_min;
        let prev = start.value.slice(0, 10);
        // Un chantier de plusieurs jours se fait en journées complètes, sauf choix contraire
        last.addEventListener('change', () => { if (last.value > start.value.slice(0, 10) && Number(dur.value) < 300) dur.value = '480'; });
        // Rendez-vous décalé : le dernier jour suit
        start.addEventListener('change', () => {
          const day = start.value.slice(0, 10);
          if (!day) return;
          if (last.value && prev) last.value = ymd(addDays(parseYmd(last.value), Math.round((parseYmd(day) - parseYmd(prev)) / 86400000)));
          prev = day;
        });
      },
      onSubmit: async (v) => {
        const lastDay = v.last_day;
        delete v.last_day;
        v.duration_min = Number(v.duration_min);
        if (lastDay && lastDay < ymd(new Date(v.start_at))) throw new Error('Le dernier jour est avant le premier jour du rendez-vous.');
        if (lastDay) v.duration_min += Math.round((sameTimeOn(v.start_at, parseYmd(lastDay)) - new Date(v.start_at)) / 60000);
        if (v.duration_min <= 0) throw new Error('Choisissez la durée du rendez-vous.');
        const lasts = apptDays(v).length > 1 ? ' (' + apptDays(v).length + ' jours, jusqu’au ' + fmtDate(ymd(apptLastDay(v))) + ')' : '';
        if (a) {
          const row = await S.update('appointments', a.id, v);
          toast('Rendez-vous mis à jour'); warnWithdrawal(v.client_id, v.start_at);
          calPush(row);
        } else {
          if (!v.technician_id) v.technician_id = S.user.id;
          // Rendez-vous noté sur l'iPhone et relié à un client : on reprend l'événement existant (pas de doublon)
          const gcalId = preset && preset.gcal_event_id;
          if (gcalId) { v.gcal_event_id = gcalId; delete calExternal[gcalId]; }
          const row = await S.insert('appointments', v);
          calPush(row);
          await logActivity(v.client_id, 'note', 'RDV planifié : ' + APPT_TYPES[v.type] + ' le ' + fmtDate(v.start_at) + ' à ' + fmtTime(v.start_at) + lasts);
          const c = client(v.client_id);
          // Un rendez-vous planifié pour un prospect le fait passer en « RDV confirmé »
          if (c && ['nouveau', 'contacte', 'devis'].includes(c.status)) await setClientStatus(c, 'rdv', 'RDV planifié le ' + fmtDate(v.start_at));
          toast('Rendez-vous créé'); warnWithdrawal(v.client_id, v.start_at);
          location.hash = '#/rdv/' + row.id;
        }
      },
      onDelete: a && S.isAdmin() ? async () => { await calRemove(a); await S.remove('appointments', a.id); await revertRdvStatus(a.client_id); toast('Rendez-vous supprimé'); location.hash = '#/agenda'; } : null
    });
  }

  function editQuote(q, clientId) {
    // Devis créé dans le CRM : seuls le statut, la date d'envoi et les notes se modifient ici (le contenu passe par l'éditeur).
    const crm = !!(q && Array.isArray(q.lines));
    openForm({
      title: q ? (crm ? 'Statut du devis ' + q.reference : 'Modifier le devis') : 'Importer un devis (PDF)',
      fields: (crm ? [] : [
        { name: 'reference', label: 'N° de devis', half: true, placeholder: 'DEV-2026/10-0001' },
        { name: 'amount', label: 'Montant TTC (€)', type: 'number', step: '0.01', half: true, inputmode: 'decimal' }
      ]).concat([
        { name: 'sent_date', label: "Date d'envoi", type: 'date', half: true },
        { name: 'status', label: 'Statut', type: 'select', options: Object.fromEntries(Object.entries(QUOTE_STATUS).map(([k, v]) => [k, v.label])), half: true },
        { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 }
      ]).concat(crm || (q && q.sign_status === 'signe') ? [] : [{
        name: 'pdf', label: q && q.pdf_path ? 'Remplacer le PDF du devis' : 'PDF du devis (export Tolteck)', type: 'file', accept: 'application/pdf',
        hint: 'Nécessaire pour la signature électronique par le client.'
      }]),
      values: q || { sent_date: ymd(new Date()), status: 'envoye' },
      onSubmit: async (v) => {
        const cid = q ? q.client_id : clientId;
        const c = client(cid);
        const pdf = v.pdf;
        delete v.pdf;
        let row;
        if (q) row = await S.update('quotes', q.id, v);
        else {
          v.client_id = cid;
          row = await S.insert('quotes', v);
          await logActivity(cid, 'email', 'Devis ' + (v.reference || '') + ' envoyé (' + fmtMoney(v.amount) + ')');
        }
        if (pdf) row = await S.uploadQuotePdf(row, pdf);
        if (v.status === 'accepte') await setClientStatus(c, 'client', 'devis accepté');
        else if (v.status === 'envoye' && ['nouveau', 'contacte'].includes(c.status)) await setClientStatus(c, 'devis');
        else if (v.status === 'refuse' && c.status === 'devis' && !S.data.quotes.some((x) => x.client_id === cid && x.status === 'envoye')) await setClientStatus(c, 'perdu', 'devis refusé');
        toast('Devis enregistré');
        return row;
      },
      after: (row) => { if (row && row.pdf_path && row.sign_status === 'aucune' && pdfChanged(q, row)) quoteSheet(row); },
      onDelete: q ? async () => { await S.remove('quotes', q.id); toast('Devis supprimé'); } : null
    });
  }
  const pdfChanged = (before, after) => !before || before.doc_hash !== after.doc_hash;

  // ---------------------------------------------------------------- délai de rétractation (14 jours après la signature)
  function withdrawalFor(clientId) {
    const q = S.data.quotes.filter((x) => x.client_id === clientId && x.sign_status === 'signe' && x.signed_at).sort((a, b) => b.signed_at.localeCompare(a.signed_at))[0];
    if (!q) return null;
    return { quote: q, deadline: new Date(new Date(q.signed_at).getTime() + 14 * 86400000), early: !!q.early_start };
  }
  // Rendez-vous prévu avant la fin du délai sans demande d'intervention anticipée du client
  function withdrawalConflict(clientId, startIso) {
    const w = withdrawalFor(clientId);
    return w && !w.early && startIso && new Date(startIso) < w.deadline ? w : null;
  }
  function warnWithdrawal(clientId, startIso) {
    const w = withdrawalConflict(clientId, startIso);
    if (w) setTimeout(() => toast('Attention : le client peut encore se rétracter jusqu’au ' + fmtDate(w.deadline.toISOString()) + ' et n’a pas demandé d’intervention anticipée.', true), 2700);
  }

  // ---------------------------------------------------------------- signature électronique
  const signUrl = (q) => location.origin + location.pathname.replace(/index\.html$/, '') + 'signer.html?t=' + q.sign_token;

  // Juste après l'e-mail du devis : un SMS prévient le client et lui redonne le lien, au cas où l'e-mail se perd
  function quoteSmsBackup(q, c) {
    if (!c.phone) return;
    const text = 'Bonjour ' + c.name + ', je viens de vous envoyer votre devis par e-mail. Si vous ne le voyez pas, regardez dans vos indésirables, ou ouvrez-le directement ici : ' + signUrl(q) + ' Sébastien, ' + company().name;
    openSheet('Prévenir aussi par SMS ?',
      '<p>E-mail envoyé à <b>' + esc(c.email) + '</b>. Un SMS avec le lien évite que le devis se perde dans les indésirables.</p><p class="sms-text">' + esc(text) + '</p>' +
      '<div class="pay-actions"><a class="btn btn-primary btn-lg" href="' + esc(smsUrl(c, text)) + '" data-m="sms">' + icon('sms') + 'Ouvrir le SMS</a><button class="btn btn-ghost" data-m="no">Pas cette fois</button></div>',
      (root) => {
        $('[data-m=no]', root).addEventListener('click', closeModal);
        $('[data-m=sms]', root).addEventListener('click', () => {
          logActivity(c.id, 'sms', 'Lien du devis ' + (q.reference || '') + ' envoyé par SMS').catch(() => {});
          setTimeout(() => { closeModal(); render(); }, 500);
        });
      });
  }

  // ---------------------------------------------------------------- devis envoyé en simple PDF, sans signature en ligne
  const infoText = (q) => 'Devis ' + (q.reference || '') + ' envoyé en PDF (sans signature en ligne)';
  const infoSent = (q) => S.data.activities.filter((a) => a.client_id === q.client_id && (a.content === infoText(q) || a.content === 'Devis ' + (q.reference || '') + ' envoyé pour information (sans signature)')).map((a) => a.created_at).sort().pop() || null;
  async function markInfoSent(q) {
    await S.update('quotes', q.id, { status: 'envoye', sent_date: q.sent_date || ymd(new Date()) });
    const cl = client(q.client_id);
    if (cl && ['nouveau', 'contacte'].includes(cl.status)) await setClientStatus(cl, 'devis');
  }
  function quoteInfoSheet(q, c) {
    const name = quoteFileName(q);
    // Même devis, sans la mention de signature électronique (pour un devis importé, le PDF d'origine)
    const load = async () => (Array.isArray(q.lines) ? QuotePdf.build(q, c, docCompany(q, company()), { paper: true }) : S.getQuotePdf(q.pdf_path));
    const text = 'Bonjour,\n\nVous trouverez ci-joint votre devis pour le désembouage de votre circuit de chauffage, comprenant ' + quoteElements(q, c) + '.\n\n' +
      'Je reste à votre disposition pour toute question.\n\nBien cordialement,\n\nSébastien Tilliet';
    openSheet('Envoyer le devis en PDF', '<p class="center">Le client reçoit son devis <b>en PDF</b>, sans lien de signature.</p>' +
      '<div class="pay-actions">' + (c.email ? '<button class="btn btn-primary btn-lg" data-m="mail">' + icon('mail') + 'Par e-mail</button>' : '') +
      '<button class="btn btn-ghost btn-lg" data-m="share" disabled>' + icon('sms') + 'Par SMS ou WhatsApp</button>' +
      '<button class="btn btn-ghost" data-m="dl" disabled>Télécharger le PDF</button></div>' +
      '<p class="muted small center">SMS ou WhatsApp : choisissez Messages ou WhatsApp, le PDF est joint. À faire depuis votre téléphone.</p>', (root) => {
      const share = $('[data-m=share]', root), dl = $('[data-m=dl]', root), mail = $('[data-m=mail]', root);
      if (mail) mail.addEventListener('click', () => emailSheet(c, {
        subject: 'Votre devis ' + (q.reference || '') + ' — ' + company().name, text, logText: infoText(q),
        pdf: { name, load }, onSent: () => markInfoSent(q).then(render, () => {})
      }));
      // Le PDF est préparé d'avance : le partage du téléphone doit s'ouvrir dès l'appui
      guard(load).then((bytes) => {
        const file = new File([bytes], name, { type: 'application/pdf' });
        dl.disabled = false;
        dl.addEventListener('click', () => window.SignedPdf.download(bytes, name));
        if (!(navigator.canShare && navigator.canShare({ files: [file] }))) { share.textContent = 'Partage possible depuis le téléphone'; return; }
        share.disabled = false;
        share.addEventListener('click', async () => {
          try { await navigator.share({ files: [file], text: 'Bonjour ' + c.name + ', voici votre devis pour le désembouage de votre circuit de chauffage. Sébastien, ' + company().name }); }
          catch (e) { if (e.name !== 'AbortError') toast('Partage impossible : utilisez « Télécharger le PDF »', true); return; }
          await guard(async () => { await logActivity(c.id, 'sms', infoText(q)); await markInfoSent(q); });
          closeModal(); toast('Devis envoyé'); render();
        });
      }).catch(() => {});
    });
  }

  function signBadge(q) {
    if (q.sign_status === 'signe') return '<span class="badge" style="--c:#1f9d55">Signé</span>';
    if (q.sign_status === 'envoye') return '<span class="badge" style="--c:#7c5cc4">En signature</span>';
    if (q.status === 'envoye' && infoSent(q)) return '<span class="badge" style="--c:#5a6472">Envoyé en PDF</span>';
    return '';
  }

  async function downloadSignedQuote(q) {
    const c = client(q.client_id) || {};
    const bytes = await S.getQuotePdf(q.pdf_path);
    const out = await window.SignedPdf.build(bytes, Object.assign({}, q, { client_name: c.name, company_name: company().name }));
    window.SignedPdf.download(out, 'Devis-' + (q.reference || 'signe').replace(/[^\w-]+/g, '_') + '-signe.pdf');
  }

  async function openQuotePdf(q) {
    const bytes = await S.getQuotePdf(q.pdf_path);
    window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank');
  }

  function quoteSheet(q) {
    q = S.data.quotes.find((x) => x.id === q.id) || q;
    const c = client(q.client_id) || { name: 'Client', country: 'FR' };
    let body = '<div class="pay-head"><span class="pay-amount">' + esc(fmtQuote(q)) + '</span><span class="muted">Devis ' + esc(q.reference || '(sans numéro)') + ' · ' + esc(c.name) + '</span>' +
      '<span class="small muted">' + badge(QUOTE_STATUS, q.status) + ' ' + signBadge(q) + '</span></div>';

    if (q.sign_status === 'signe') {
      body += '<div class="pay-done">✓ Signé par ' + esc(q.signer_name) + ' le ' + esc(fmt(q.signed_at, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</div>' +
        (function () { const w = withdrawalFor(q.client_id); const d = new Date(new Date(q.signed_at).getTime() + 14 * 86400000);
          return '<p class="center small">Rétractation possible jusqu’au <b>' + esc(fmtDate(d.toISOString())) + '</b> · intervention anticipée : <b>' + (q.early_start ? 'demandée' : 'non demandée') + '</b></p>'; })() +
        '<div class="pay-actions"><button class="btn btn-primary" data-q="signed">Télécharger le devis signé (PDF)</button></div>';
    } else if (!q.pdf_path && Array.isArray(q.lines)) {
      body += '<p class="muted center">Brouillon : vérifiez le contenu puis validez-le pour l\'envoyer au client.</p>' +
        '<div class="pay-actions"><button class="btn btn-primary btn-lg" data-q="content">Ouvrir le brouillon</button></div>';
    } else if (!q.pdf_path) {
      body += '<p class="muted center">Ajoutez le PDF du devis (export Tolteck) pour pouvoir le faire signer en ligne.</p>' +
        '<div class="pay-actions"><button class="btn btn-primary" data-q="edit">Ajouter le PDF</button></div>';
    } else if (q.sign_status === 'aucune') {
      const cgv = S.data.settings.cgv;
      body += '<p class="center">Le client recevra un lien pour <b>lire et signer le devis</b> sur son téléphone. Le lien est valable 30 jours.</p>' +
        (cgv && cgv.path ? '<label class="check-line center-line"><input type="checkbox" id="with-cgv" checked> Joindre les conditions générales de vente (signées avec le devis)</label>'
          : (S.isAdmin() ? '<p class="muted small center">Astuce : déposez vos CGV dans Réglages pour qu’elles soient signées avec le devis.</p>' : '')) +
        '<div class="pay-actions"><button class="btn btn-primary btn-lg" data-q="send">Envoyer pour signature</button></div>' +
        '<p class="center muted small">' + (infoSent(q) ? 'Devis envoyé en PDF ' + esc(relTime(infoSent(q))) + '. Pour changer le prix : « Modifier le contenu ».' : 'Ou envoyez simplement le devis en PDF :') + '</p>' +
        '<div class="pay-actions"><button class="btn btn-ghost" data-q="info">' + (infoSent(q) ? 'Renvoyer' : 'Envoyer') + ' sans signature en ligne</button></div>';

    } else {
      const url = signUrl(q);
      const sms = 'Bonjour ' + c.name + ', voici votre devis ' + (q.reference || '') + ' (' + fmtQuote(q) + ') à consulter et signer en ligne : ' + url + ' ' + company().name;
      const expired = q.sign_expires_at && new Date(q.sign_expires_at) < new Date();
      body += (expired ? '<p class="error">Le lien a expiré le ' + esc(fmtDate(q.sign_expires_at)) + '.</p><div class="pay-actions"><button class="btn btn-primary" data-q="send">Renouveler le lien (30 jours)</button></div>'
        : '<p class="center muted small">Envoyé ' + esc(relTime(q.sign_sent_at)) + ' · lien valable jusqu\'au ' + esc(fmtDate(q.sign_expires_at)) + '</p>' +
          '<div class="pay-actions">' +
          (c.phone ? '<a class="btn btn-ghost" href="' + esc(smsUrl(c, sms)) + '" data-q="log-sms">' + icon('sms') + 'Envoyer par SMS</a>' : '') +
          (c.email ? '<button class="btn btn-ghost" data-q="email">' + icon('mail') + 'Par e-mail</button>' : '') +
          '<button class="btn btn-ghost" data-q="copy">' + icon('copy') + 'Copier le lien</button>' +
          '<a class="btn btn-ghost" href="' + esc(url) + '" target="_blank" rel="noopener">Voir la page client</a></div>' +
          '<div class="pay-status"><span class="dot"></span>En attente de signature…</div>');
    }
    const crm = Array.isArray(q.lines);
    body += '<div class="pay-admin">' + (q.pdf_path ? '<button class="btn btn-ghost btn-sm" data-q="pdf">Voir le PDF</button>' : '') +
      (q.pdf_path ? '<button class="btn btn-ghost btn-sm" data-action="q-download" data-quote="' + q.id + '">Télécharger</button>' : '') +
      (crm && q.sign_status !== 'signe' ? '<button class="btn btn-ghost btn-sm" data-q="content">' + icon('edit') + 'Modifier le contenu</button>' : '') +
      (q.status === 'accepte' ? '<button class="btn btn-primary btn-sm" data-q="invoice">' + icon('doc') + 'Créer la facture</button>' : '') +
      '<button class="btn btn-ghost btn-sm" data-q="edit">' + (crm ? 'Statut et notes' : icon('edit') + 'Modifier le devis') + '</button></div>';

    openSheet('Devis', body, (root) => {
      const on = (k, fn) => root.querySelectorAll('[data-q=' + k + ']').forEach((b) => b.addEventListener('click', fn));
      on('edit', () => { closeModal(); editQuote(q); });
      on('content', () => { closeModal(); editor = null; location.hash = '#/devis/' + q.id; });
      on('invoice', () => { closeModal(); editor = null; location.hash = '#/facture/nouvelle?client=' + q.client_id + '&quote=' + q.id; });
      on('pdf', () => guard(() => openQuotePdf(q)));
      on('signed', (e) => { e.target.disabled = true; guard(() => downloadSignedQuote(q)).finally(() => { e.target.disabled = false; }); });
      on('copy', () => navigator.clipboard.writeText(signUrl(q)).then(() => toast('Lien copié'), () => toast('Copie impossible', true)));
      on('log-sms', () => logActivity(q.client_id, 'sms', 'Lien de signature du devis ' + (q.reference || '') + ' envoyé par SMS').catch(() => {}));
      on('email', () => emailSheet(c, {
        subject: 'Votre devis ' + (q.reference || '') + ' — ' + company().name,
        templates: quoteEmailTemplates(q, c),
        link: signUrl(q),
        buttons: [{ url: signUrl(q) + '&voir=1', label: 'Consulter le devis', style: 'ghost' }, { url: signUrl(q) + '#signature', label: 'Signer le devis' }],
        logText: 'Lien de signature du devis ' + (q.reference || '') + ' envoyé par e-mail',
        // Le devis est vraiment joint : l'e-mail annonce « ci-joint », et un e-mail avec seulement un lien passe pour du spam
        pdf: { name: quoteFileName(q), load: () => S.getQuotePdf(q.sign_token + '/devis.pdf') },
        after: () => quoteSmsBackup(q, c)
      }));

      on('info', () => quoteInfoSheet(q, c));
      on('send', async () => {
        const now = new Date();
        const btn = root.querySelector('[data-q=send]'); btn.disabled = true; btn.textContent = 'Préparation du document…';
        const cgvBox = root.querySelector('#with-cgv');
        const withCgv = cgvBox ? cgvBox.checked : !!q.with_cgv && !!(S.data.settings.cgv || {}).path;
        let row;
        try {
          row = await guard(async () => {
            await S.prepareSignaturePdf(q, withCgv ? S.data.settings.cgv.path : null);
            return S.update('quotes', q.id, { sign_status: 'envoye', sign_sent_at: now.toISOString(), sign_expires_at: addDays(now, 30).toISOString(), status: 'envoye', sent_date: q.sent_date || ymd(now) });
          });
        } catch (e) { btn.disabled = false; btn.textContent = 'Envoyer pour signature'; return; }
        await logActivity(q.client_id, 'note', 'Devis ' + (q.reference || '') + ' envoyé pour signature électronique');
        const cl = client(q.client_id);
        if (cl && ['nouveau', 'contacte'].includes(cl.status)) await setClientStatus(cl, 'devis');
        render(); quoteSheet(row);
      });
    });

    // Le client signe pendant que la fenêtre est ouverte : on le voit tout de suite.
    if (q.sign_status === 'envoye') {
      clearInterval(pollTimer);
      modal.dataset.payment = 'q-' + q.id;
      pollTimer = setInterval(async () => {
        if (!modal.open || modal.dataset.payment !== 'q-' + q.id) { clearInterval(pollTimer); return; }
        try {
          const row = await S.refresh('quotes', q.id);
          if (row.sign_status === 'signe') { clearInterval(pollTimer); await S.loadAll(); render(); quoteSheet(row); toast('Devis signé !'); }
        } catch (e) { /* réseau */ }
      }, 5000);
    }
  }

  // Fenêtre « Envoyer un SMS » : choix d'un modèle, ouvre l'appli SMS du téléphone.
  function smsSheet(c, ctx, preferred) {
    if (!c.phone) { toast("Aucun numéro de téléphone sur cette fiche.", true); return; }
    const tpls = templates();
    const keys = ctx.payment ? [preferred] : Object.keys(tpls).filter((k) => !PAYMENT_TEMPLATES.includes(k)).sort((a, b) => (a === preferred ? -1 : b === preferred ? 1 : 0));
    const items = keys.map((k) => {
      const text = fillTemplate(tpls[k].text, Object.assign({ client: c }, ctx));
      return '<div class="sms-item' + (k === preferred ? ' sms-preferred' : '') + '"><div class="sms-label">' + esc(tpls[k].label) + '</div>' +
        '<p class="sms-text">' + esc(text) + '</p><div class="sms-actions">' +
        '<a class="btn btn-primary btn-sm" href="' + esc(smsUrl(c, text)) + '" data-sms="' + esc(k) + '">' + icon('sms') + 'Ouvrir dans Messages</a>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-copy="' + esc(k) + '">' + icon('copy') + 'Copier</button></div></div>';
    }).join('');
    const free = '<div class="sms-item"><div class="sms-label">Message libre</div><a class="btn btn-ghost btn-sm" href="' + esc(smsUrl(c, '')) + '" data-sms="libre">' + icon('sms') + 'Écrire un SMS</a></div>';
    openSheet('SMS à ' + c.name, '<p class="muted small">Le SMS s\'ouvre dans l\'application Messages de votre téléphone, prêt à être envoyé.</p>' + items + free, (root) => {
      root.querySelectorAll('[data-sms]').forEach((a) => a.addEventListener('click', () => {
        const k = a.dataset.sms;
        logActivity(c.id, 'sms', k === 'libre' ? 'SMS envoyé' : 'SMS « ' + tpls[k].label + ' » envoyé').then(() => { setTimeout(() => { closeModal(); render(); }, 400); });
      }));
      root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => {
        const text = fillTemplate(tpls[b.dataset.copy].text, Object.assign({ client: c }, ctx));
        navigator.clipboard.writeText(text).then(() => toast('Texte copié'), () => toast('Copie impossible', true));
      }));
    });
  }

  // ================================================================ création des devis
  const catalog = () => (Array.isArray(S.data.settings.catalog) && S.data.settings.catalog.length ? S.data.settings.catalog : DEFAULT_CATALOG)
    .map((it) => (isForfait(it.id) ? Object.assign({}, it, { description: FORFAIT_DESC }) : it));
  const catalogItem = (id) => catalog().find((x) => x.id === id);
  const lineFrom = (item, qty, cur) => Object.assign({ label: item.label, description: item.description || '', unit: item.unit || 'u', qty, price_ttc: priceIn(item, cur) }, curMark(cur));
  const kindFromClient = (c) => (c.emitter_type === 'Plancher chauffant' ? 'plancher' : c.emitter_type === 'Mixte' ? 'mixte'
    : !c.emitter_type && Number(c.loops_count) > 0 ? (Number(c.radiators_count) > 0 ? 'mixte' : 'plancher') : 'radiateurs');
  // Éléments comptés selon le type : radiateurs, boucles, ou les deux (le forfait mixte compte radiateurs + boucles)
  const countFor = (kind, rad, loops) => (kind === 'plancher' ? Number(loops) || 0 : kind === 'mixte' ? (Number(rad) || 0) + (Number(loops) || 0) : Number(rad) || 0);
  const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
  // « 9 radiateurs et 6 boucles de plancher chauffant » : imprimé sur le devis et repris dans l'e-mail
  function installText(kind, rad, loops) {
    rad = Number(rad) || 0; loops = Number(loops) || 0;
    const r = rad ? plural(rad, 'radiateur', 'radiateurs') : '', b = loops ? plural(loops, 'boucle de plancher chauffant', 'boucles de plancher chauffant') : '';
    return (kind === 'plancher' ? b : kind === 'mixte' ? [r, b].filter(Boolean).join(' et ') : r);
  }

  // Forfait (5 inclus) + éléments supplémentaires au-delà de 5
  function linesFor(kind, rad, loops, cur) {
    const k = QUOTE_KINDS[kind], base = catalogItem(k.base), extra = catalogItem(k.extra);
    const lines = [], inst = installText(kind, rad, loops);
    if (base) {
      const l = lineFrom(base, 1, cur);
      if (inst) l.description = 'Installation : ' + inst + '.' + (l.description ? '\n' + l.description : '');
      lines.push(l);
    }
    const more = Math.max(0, countFor(kind, rad, loops) - INCLUDED);
    if (more && extra) lines.push(lineFrom(extra, more, cur));
    return lines;
  }

  function editCatalogItem(item) {
    const list = catalog().slice();
    openForm({
      title: item ? 'Modifier la prestation' : 'Nouvelle prestation',
      fields: [
        { name: 'label', label: 'Désignation', required: true },
        { name: 'description', label: 'Description (imprimée sous la désignation)', type: 'textarea', rows: 4, hint: item && isForfait(item.id) ? 'Texte fixe pour les forfaits de base : toute modification ici sera ignorée.' : '' },
        { name: 'unit', label: 'Unité', half: true, placeholder: 'u, forfait, m², h…' },
        { name: 'price_ttc', label: 'Prix TTC (€)', type: 'number', step: '0.01', required: true, half: true, inputmode: 'decimal' }
      ],
      values: item || { unit: 'u' },
      onSubmit: async (v) => {
        const row = Object.assign({}, item || { id: 'p-' + Date.now().toString(36) }, v, { price_ttc: Number(v.price_ttc) || 0, unit: v.unit || 'u' });
        const i = list.findIndex((x) => x.id === row.id);
        if (i >= 0) list[i] = row; else list.push(row);
        await S.saveSetting('catalog', list);
        toast('Catalogue enregistré');
      },
      // Les forfaits utilisés par le remplissage rapide ne se suppriment pas (on peut les modifier)
      onDelete: item && !/^(rad|sol|mix)(-sup)?$/.test(item.id) ? async () => { await S.saveSetting('catalog', list.filter((x) => x.id !== item.id)); toast('Prestation supprimée'); } : null
    });
  }

  const clientAddress = (c) => [c.address, [c.postal_code, c.city].filter(Boolean).join(' ')].filter(Boolean).join('\n');

  // Brouillon en cours d'édition (conservé tant qu'on reste sur l'écran du devis)
  let editor = null;

  function startEditor(key, q, c) {
    const co = company();
    const today = new Date();
    if (q) {
      editor = { key, id: q.id, clientId: q.client_id, kind: null, cur: docCur(q), rad: c.radiators_count || '', loops: c.loops_count || '',
        q: { reference: q.reference, title: q.title || '', project_address: q.project_address || clientAddress(c), issue_date: q.issue_date || ymd(today),
          valid_until: q.valid_until || ymd(addDays(today, co.validity_days || 30)), notes: q.notes || '', lines: JSON.parse(JSON.stringify(q.lines || [])) } };
    } else {
      const kind = kindFromClient(c), rad = c.radiators_count || '', loops = c.loops_count || '', cur = c.country === 'CH' ? 'CHF' : 'EUR';
      editor = { key, id: null, clientId: c.id, kind, cur, rad, loops,
        q: { reference: '', title: QUOTE_KINDS[kind].title, project_address: clientAddress(c), issue_date: ymd(today),
          valid_until: ymd(addDays(today, Number(co.validity_days) || 30)), notes: '', lines: linesFor(kind, rad, loops, cur) } };
    }
  }

  function editorTotalsHtml() {
    const cur = editorCur(), t = QuotePdf.computeTotals(editor.q.lines, vatFor(cur)), fmtMoney2 = (n) => fmtCur(n, cur);
    if (cur === 'CHF' && !t.rate) return '<div class="qt-row"><span>TVA</span><b>non applicable</b></div><div class="qt-row qt-ttc"><span>Total</span><b>' + esc(fmtMoney2(t.ttc)) + '</b></div>' +
      '<div class="qt-row muted small"><span>soit environ</span><span>' + esc(fmtCur(t.ttc * chf().fx, 'EUR')) + '</span></div>';
    return '<div class="qt-row"><span>Total HT</span><b>' + esc(fmtMoney2(t.ht)) + '</b></div>' +
      '<div class="qt-row"><span>TVA à ' + t.rate + ' %</span><b>' + esc(fmtMoney2(t.tva)) + '</b></div>' +
      '<div class="qt-row qt-ttc"><span>Total TTC</span><b>' + esc(fmtMoney2(t.ttc)) + '</b></div>';
  }

  function lineTotHtml(l) {
    const cur = editorCur(), t = QuotePdf.computeTotals([l], vatFor(cur)).rows[0];
    return cur === 'CHF' ? '<b data-tot>' + esc(fmtCur(t.total_ttc, 'CHF')) + '</b>' : '<span>PU HT ' + esc(fmtMoney2(t.pu_ht)) + '</span><b data-tot>' + esc(fmtMoney2(t.total_ttc)) + ' TTC</b>';
  }

  function lineHtml(l, i) {
    return '<div class="qline" data-i="' + i + '">' +
      '<div class="qline-head"><span class="qline-n">' + (i + 1) + '</span>' +
      '<input class="qline-label" data-f="label" value="' + esc(l.label) + '" placeholder="Désignation">' +
      '<button type="button" class="icon-btn sm" data-action="q-del-line" data-i="' + i + '" aria-label="Supprimer la ligne">✕</button></div>' +
      '<textarea data-f="description" rows="' + (l.description ? 3 : 1) + '" placeholder="Description (facultatif)">' + esc(l.description) + '</textarea>' +
      '<div class="qline-nums">' +
      '<label><span>Qté</span><input data-f="qty" type="number" step="0.01" min="0" inputmode="decimal" value="' + esc(l.qty) + '"></label>' +
      '<label><span>Unité</span><input data-f="unit" value="' + esc(l.unit) + '"></label>' +
      '<label><span>' + (editorCur() === 'CHF' ? 'Prix CHF' : 'Prix TTC') + '</span><input data-f="price_ttc" type="number" step="0.01" min="0" inputmode="decimal" value="' + esc(l.price_ttc) + '"></label>' +
      '<div class="qline-tot">' + lineTotHtml(l) + '</div></div></div>';
  }

  function viewQuoteEditor(id, params) {
    if (!S.isAdmin()) return pageHead('Devis') + empty('Réservé au gérant.');
    const q = id ? S.data.quotes.find((x) => x.id === id) : null;
    const c = client(q ? q.client_id : params.get('client'));
    if (!c) return pageHead('Devis introuvable', '', '', '#/clients') + empty("Ce devis ou ce client n'existe pas.");
    if (q && q.sign_status === 'signe') return pageHead('Devis ' + esc(q.reference), 'Signé : il ne peut plus être modifié.', '', '#/clients/' + c.id) + empty('Un devis signé ne se modifie plus. Créez un nouveau devis si besoin.');
    const key = id || 'new:' + c.id;
    if (!editor || editor.key !== key) startEditor(key, q, c);
    const e = editor.q;

    let html = pageHead(q ? 'Devis ' + esc(e.reference) : 'Nouveau devis', esc(c.name), '', '#/clients/' + c.id);
    if (q && q.sign_status === 'envoye') html += '<p class="dup-warn" style="margin-bottom:14px">Ce devis a déjà été envoyé au client pour signature. Si vous le modifiez, il faudra lui renvoyer le lien.</p>';

    html += '<div class="grid-2">';
    // Générateur rapide
    html += card('Remplissage rapide', '<div class="pad qgen">' + curChips() +
      '<div class="seg-btns">' + Object.entries(QUOTE_KINDS).map(([k, v]) => '<button type="button" class="chip' + (editor.kind === k ? ' on' : '') + '" data-action="q-kind" data-kind="' + k + '">' + esc(v.label) + '</button>').join('') + '</div>' +
      (editor.kind !== 'plancher' ? '<label class="field' + (editor.kind !== 'radiateurs' ? ' half' : '') + '"><span>Nombre de radiateurs</span>' +
        '<input id="q-rad" type="number" min="0" inputmode="numeric" value="' + esc(editor.rad) + '"></label>' : '') +
      (editor.kind !== 'radiateurs' ? '<label class="field' + (editor.kind !== 'plancher' ? ' half' : '') + '"><span>Nombre de boucles de plancher chauffant</span>' +
        '<input id="q-loops" type="number" min="0" inputmode="numeric" value="' + esc(editor.loops) + '"></label>' : '') +
      '<p class="muted small">Forfait : ' + INCLUDED + ' ' + esc(editor.kind ? QUOTE_KINDS[editor.kind].counted : 'radiateurs / boucles') + ' inclus.</p>' +
      '<button type="button" class="btn btn-primary" data-action="q-generate">Remplir les lignes</button>' +
      '<p class="muted small">Remplace les lignes du devis par le forfait et les éléments supplémentaires.</p></div>');

    // Infos générales
    html += card('Informations', '<div class="pad form-grid">' +
      '<label class="field"><span>Titre</span><input data-q="title" value="' + esc(e.title) + '"></label>' +
      '<label class="field half"><span>Date</span><input type="date" data-q="issue_date" value="' + esc(e.issue_date) + '"></label>' +
      '<label class="field half"><span>Valable jusqu\'au</span><input type="date" data-q="valid_until" value="' + esc(e.valid_until) + '"></label>' +
      '<label class="field"><span>Adresse du projet</span><textarea data-q="project_address" rows="2">' + esc(e.project_address) + '</textarea></label>' +
      '<label class="field"><span>Note interne (non imprimée)</span><input data-q="notes" value="' + esc(e.notes) + '"></label></div>');

    // Lignes
    html += '<section class="card span-2"><header class="card-head"><h3>Lignes du devis</h3></header><div class="qlines" id="qlines">' +
      (e.lines.length ? e.lines.map(lineHtml).join('') : empty('Aucune ligne : utilisez le remplissage rapide ou ajoutez une prestation.')) + '</div>' +
      '<div class="qadd"><select id="q-add-item"><option value="">+ Ajouter une prestation du catalogue…</option>' +
      catalog().map((it) => '<option value="' + esc(it.id) + '">' + esc(it.label) + ' — ' + esc(fmtCur(priceIn(it, editorCur()), editorCur())) + '</option>').join('') +
      '<option value="__free">Ligne libre</option></select></div>' +
      '<div class="qtotals" id="qtotals">' + editorTotalsHtml() + '</div></section>';
    html += '</div>';

    html += '<div class="qactions">' +
      '<button class="btn btn-ghost" data-action="q-preview">Aperçu PDF</button>' +
      '<button class="btn btn-ghost" data-action="q-save">Enregistrer le brouillon</button>' +
      '<button class="btn btn-primary btn-lg" data-action="q-finalize">Valider et envoyer</button></div>';
    return html;
  }

  // Liaison des champs de l'éditeur (sans tout redessiner, pour ne pas perdre la saisie en cours)
  function bindQuoteEditor() {
    const root = $('#qlines');
    if (!root || !editor) return;
    document.querySelectorAll('[data-q]').forEach((el) => el.addEventListener('input', () => { editor.q[el.dataset.q] = el.value; }));
    const rad = $('#q-rad'), loops = $('#q-loops');
    if (rad) rad.addEventListener('input', () => { editor.rad = rad.value; });
    if (loops) loops.addEventListener('input', () => { editor.loops = loops.value; });
    root.addEventListener('input', (ev) => {
      const el = ev.target, line = el.closest('.qline');
      if (!line || !el.dataset.f) return;
      const l = editor.q.lines[Number(line.dataset.i)];
      l[el.dataset.f] = ['qty', 'price_ttc'].includes(el.dataset.f) ? (el.value === '' ? 0 : Number(el.value)) : el.value;
      line.querySelector('.qline-tot').innerHTML = lineTotHtml(l);
      $('#qtotals').innerHTML = editorTotalsHtml();
    });
    const add = $('#q-add-item');
    add.addEventListener('change', () => {
      if (!add.value) return;
      editor.q.lines.push(add.value === '__free' ? Object.assign({ label: '', description: '', unit: 'u', qty: 1, price_ttc: 0 }, curMark(editorCur())) : lineFrom(catalogItem(add.value), 1, editorCur()));
      render();
      const last = document.querySelectorAll('.qline-label'); if (last.length) last[last.length - 1].focus();
    });
  }

  // Enregistre le devis (création avec numéro automatique, ou mise à jour). Renvoie la ligne enregistrée.
  async function saveEditor() {
    const e = editor.q;
    const lines = e.lines.filter((l) => String(l.label || '').trim() || Number(l.price_ttc));
    if (!lines.length) throw new Error('Ajoutez au moins une ligne au devis.');
    if (lines.some((l) => !String(l.label || '').trim())) throw new Error('Chaque ligne doit avoir une désignation.');
    const cur = editorCur();
    lines.forEach((l) => setLineCur(l, cur));
    const t = QuotePdf.computeTotals(lines, vatFor(cur));
    // Le numéro porte « -CHF » : la page de signature sait ainsi dans quelle devise afficher le montant
    const refCur = (r) => String(r || '').replace(/-CHF$/, '') + (cur === 'CHF' ? '-CHF' : '');
    const patch = { title: e.title.trim(), project_address: e.project_address.trim(), issue_date: e.issue_date || null, valid_until: e.valid_until || null,
      notes: e.notes, lines, amount: t.ttc, total_ht: t.ht, total_tva: t.tva };
    let row;
    if (editor.id) {
      const before = S.data.quotes.find((x) => x.id === editor.id);
      // Contenu modifié après envoi : l'ancien lien de signature ne doit plus servir
      if (before && before.sign_status === 'envoye') Object.assign(patch, { sign_status: 'aucune', sign_sent_at: null, sign_expires_at: null });
      if (before && before.reference && refCur(before.reference) !== before.reference) patch.reference = refCur(before.reference);
      row = await S.update('quotes', editor.id, patch);
      editor.q.reference = row.reference;
    } else {
      const reference = refCur(await S.nextQuoteReference());
      row = await S.insert('quotes', Object.assign(patch, { client_id: editor.clientId, reference, status: 'brouillon', sent_date: null }));
      await logActivity(editor.clientId, 'note', 'Devis ' + reference + ' créé (' + fmtCur(t.ttc, cur) + (cur === 'CHF' ? ')' : ' TTC)'));
      editor.id = row.id; editor.key = row.id; editor.q.reference = reference;
    }
    editor.q.lines = lines;
    return row;
  }

  async function quotePdfBytes(q) {
    return QuotePdf.build(q, client(q.client_id) || {}, docCompany(q, company()));
  }

  const quoteFileName = (q) => 'Devis-' + String(q.reference || 'devis').replace(/[^\w-]+/g, '_') + '.pdf';

  // ================================================================ factures et avoirs
  const INV_STATUS = {
    brouillon: { label: 'Brouillon', color: '#5a6472' },
    emise: { label: 'À payer', color: '#e0691f' },
    payee: { label: 'Payée', color: '#1f9d55' },
    annulee: { label: 'Annulée (avoir)', color: '#8a94a3' }
  };
  const PAY_MODES = ['Virement', 'Chèque', 'Espèces', 'Carte bancaire'];
  const invBadge = (inv) => (inv.kind === 'avoir' && inv.status !== 'brouillon' ? '<span class="badge" style="--c:#8a94a3">Avoir émis</span>' : badge(INV_STATUS, inv.status));
  const invTitle = (inv) => (inv.kind === 'avoir' ? 'Avoir' : 'Facture') + ' ' + (inv.number || '(brouillon)');
  const clientSnapshot = (c) => ({ name: c.name, company: c.company || '', address: c.address || '', postal_code: c.postal_code || '', city: c.city || '', email: c.email || '', phone: c.phone || '' });
  const pdfCompany = () => Object.assign({}, company(), { bic: (S.data.settings.bank || {}).bic || '' });
  const invoiceFileName = (inv) => (inv.kind === 'avoir' ? 'Avoir-' : 'Facture-') + String(inv.number || 'brouillon').replace(/[^\w-]+/g, '_') + '.pdf';

  async function invoicePdfBytes(inv) {
    const ref = inv.ref_invoice_id ? S.data.invoices.find((x) => x.id === inv.ref_invoice_id) : null;
    const c = inv.client_snapshot || clientSnapshot(client(inv.client_id) || {});
    return QuotePdf.build(Object.assign({}, inv, { reference: inv.number || '(numéro attribué à l’émission)', ref_number: ref ? ref.number : '' }), c, docCompany(inv, pdfCompany()), { kind: inv.kind });
  }

  // PDF officiel : conservé tel qu'émis (la facture ne change plus ensuite)
  async function invoicePdf(inv) {
    if (inv.pdf_path) return S.getQuotePdf(inv.pdf_path);
    return invoicePdfBytes(inv);
  }

  function lastServiceDate(clientId) {
    const a = S.data.appointments.filter((x) => x.client_id === clientId && x.status === 'termine').sort((x, y) => y.start_at.localeCompare(x.start_at))[0];
    return a ? ymd(apptLastDay(a)) : ymd(new Date());
  }

  function startInvoiceEditor(key, inv, opts) {
    if (inv) {
      editor = { doc: 'invoice', key, id: inv.id, clientId: inv.client_id, kind: inv.kind, refId: inv.ref_invoice_id, quoteId: inv.quote_id,
        q: { title: inv.title || '', project_address: inv.project_address || '', service_date: inv.service_date || '', due_date: inv.due_date || '', notes: inv.notes || '',
          paid_method: inv.payment_method || '', paid_at: inv.paid_at || '', lines: JSON.parse(JSON.stringify(inv.lines || [])) } };
      return;
    }
    const c = client(opts.clientId);
    // Facture corrigée (après un avoir) : même contenu, mais coordonnées du client prises sur la fiche actuelle
    const src = opts.copyId ? S.data.invoices.find((x) => x.id === opts.copyId && x.kind === 'facture') : null;
    if (src) {
      editor = { doc: 'invoice', key, id: null, clientId: c.id, kind: 'facture', refId: null, quoteId: src.quote_id || null,
        q: { title: (src.title || 'Facture') + ' — annule et remplace la facture ' + src.number, project_address: src.project_address || clientAddress(c), service_date: src.service_date || '', due_date: '',
          notes: src.notes || '',
          paid_method: src.status === 'payee' ? src.payment_method || '' : '', paid_at: src.status === 'payee' ? src.paid_at || '' : '',
          lines: JSON.parse(JSON.stringify(src.lines || [])) } };
      return;
    }
    const q = opts.quoteId ? S.data.quotes.find((x) => x.id === opts.quoteId) : null;
    const ref = opts.refId ? S.data.invoices.find((x) => x.id === opts.refId) : null;
    let lines = [], title = '';
    if (ref) { // avoir : reprend les lignes de la facture en négatif
      lines = (ref.lines || []).map((l) => Object.assign({}, l, { price_ttc: -Math.abs(Number(l.price_ttc) || 0) }));
      title = 'Avoir — ' + (ref.title || 'facture ' + ref.number);
    } else if (q && Array.isArray(q.lines)) { lines = JSON.parse(JSON.stringify(q.lines)); title = q.title || ''; }
    else if (q) { lines = [{ label: q.title || 'Prestation selon devis ' + (q.reference || ''), description: '', unit: 'forfait', qty: 1, price_ttc: Number(q.amount) || 0 }]; title = q.title || ''; }
    else { lines = linesFor(kindFromClient(c), c.radiators_count, c.loops_count, c.country === 'CH' ? 'CHF' : 'EUR'); title = QUOTE_KINDS[kindFromClient(c)].title; }
    editor = { doc: 'invoice', key, id: null, clientId: c.id, kind: ref ? 'avoir' : 'facture', refId: ref ? ref.id : null, quoteId: q ? q.id : null,
      q: { title, project_address: (q && q.project_address) || (ref && ref.project_address) || clientAddress(c), service_date: ref ? ref.service_date : lastServiceDate(c.id),
        due_date: '', notes: q ? 'Devis ' + (q.reference || '') : '', paid_method: opts.paidMethod || '', paid_at: opts.paidAt || '', lines } };
  }

  function viewInvoiceEditor(id, params) {
    if (!S.isAdmin()) return pageHead('Factures') + empty('Réservé au gérant.');
    const inv = id ? S.data.invoices.find((x) => x.id === id) : null;
    if (inv && inv.status !== 'brouillon') return pageHead(invTitle(inv), 'Émise : elle ne peut plus être modifiée.', '', '#/factures') + empty('Une facture émise ne se modifie plus. Pour la corriger, créez un avoir depuis la facture.');
    const cid = inv ? inv.client_id : params.get('client');
    const c = client(cid);
    if (!c) return pageHead('Facture', '', '', '#/factures') + empty('Client introuvable.');
    const key = 'inv:' + (id || [cid, params.get('quote') || '', params.get('avoir') || '', params.get('copie') || ''].join(':'));
    const fresh = !editor || editor.key !== key;
    if (fresh) startInvoiceEditor(key, inv, { clientId: cid, quoteId: params.get('quote'), refId: params.get('avoir'), copyId: params.get('copie'), paidMethod: params.get('mode'), paidAt: params.get('date') });
    if (fresh) editor.cur = editor.q.lines.length ? docCur(editor.q) : (c.country === 'CH' ? 'CHF' : 'EUR');
    const e = editor.q, isAvoir = editor.kind === 'avoir';
    const ref = editor.refId ? S.data.invoices.find((x) => x.id === editor.refId) : null;

    let html = pageHead(isAvoir ? 'Nouvel avoir' : (inv ? 'Brouillon de facture' : 'Nouvelle facture'), esc(c.name) + (ref ? ' · sur la facture ' + esc(ref.number) : ''), '', '#/clients/' + c.id);
    html += '<div class="grid-2">';
    html += card('Informations', '<div class="pad form-grid">' +
      '<label class="field"><span>Objet</span><input data-q="title" value="' + esc(e.title) + '"></label>' +
      '<label class="field half"><span>Date de la prestation</span><input type="date" data-q="service_date" value="' + esc(e.service_date) + '"></label>' +
      (isAvoir ? '' : '<label class="field half"><span>Échéance (vide = à réception)</span><input type="date" data-q="due_date" value="' + esc(e.due_date) + '"></label>') +
      '<label class="field"><span>Adresse du chantier</span><textarea data-q="project_address" rows="2">' + esc(e.project_address) + '</textarea></label>' +
      '<label class="field"><span>Note interne (non imprimée)</span><input data-q="notes" value="' + esc(e.notes) + '"></label></div>');
    html += isAvoir ? card('Avoir', '<p class="pad">Les lignes de la facture sont reprises en négatif. Pour un avoir partiel, modifiez les quantités ou les montants. Un avoir du montant total annule la facture.</p>')
      : card('Règlement', '<div class="pad form-grid">' +
        '<label class="field half"><span>Déjà réglée ?</span><select data-q="paid_method"><option value="">Non, à payer</option>' + PAY_MODES.map((m) => '<option' + (e.paid_method === m ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></label>' +
        '<label class="field half"><span>Date du règlement</span><input type="date" data-q="paid_at" value="' + esc(e.paid_at) + '"></label>' +
        '<p class="muted small" style="grid-column:1/-1">Si le client a déjà payé, la facture portera la mention « acquittée ».</p></div>');
    html += '<section class="card span-2"><header class="card-head"><h3>Lignes</h3></header>' + (isAvoir ? '' : '<div class="pad">' + curChips() + '</div>') + '<div class="qlines" id="qlines">' +
      (e.lines.length ? e.lines.map(lineHtml).join('') : empty('Aucune ligne.')) + '</div>' +
      '<div class="qadd"><select id="q-add-item"><option value="">+ Ajouter une prestation du catalogue…</option>' +
      catalog().map((it) => '<option value="' + esc(it.id) + '">' + esc(it.label) + ' — ' + esc(fmtCur(priceIn(it, editorCur()), editorCur())) + '</option>').join('') +
      '<option value="__free">Ligne libre</option></select></div>' +
      '<div class="qtotals" id="qtotals">' + editorTotalsHtml() + '</div></section></div>';
    html += '<div class="qactions"><button class="btn btn-ghost" data-action="inv-preview">Aperçu PDF</button>' +
      '<button class="btn btn-ghost" data-action="inv-save">Enregistrer le brouillon</button>' +
      '<button class="btn btn-primary btn-lg" data-action="inv-issue">' + (isAvoir ? 'Émettre l’avoir' : 'Émettre la facture') + '</button></div>' +
      '<p class="muted small" style="text-align:right;margin-top:8px">Une fois émise, ' + (isAvoir ? 'l’avoir' : 'la facture') + ' reçoit son numéro définitif et ne peut plus être modifié' + (isAvoir ? '' : 'e') + '.</p>';
    return html;
  }

  async function saveInvoiceDraft() {
    const e = editor.q;
    const lines = e.lines.filter((l) => String(l.label || '').trim() || Number(l.price_ttc));
    if (!lines.length) throw new Error('Ajoutez au moins une ligne.');
    if (lines.some((l) => !String(l.label || '').trim())) throw new Error('Chaque ligne doit avoir une désignation.');
    const cur = editorCur();
    // Avoir : garde le cours de la facture annulée
    if (editor.kind !== 'avoir') lines.forEach((l) => setLineCur(l, cur));
    const t = QuotePdf.computeTotals(lines, vatFor(cur));
    if (editor.kind === 'facture' && t.ttc <= 0) throw new Error('Le montant de la facture doit être positif.');
    if (editor.kind === 'avoir' && t.ttc >= 0) throw new Error('Le montant d’un avoir doit être négatif.');
    if (e.paid_method && !e.paid_at) e.paid_at = ymd(new Date());
    const c = client(editor.clientId);
    const patch = { title: e.title.trim(), project_address: e.project_address.trim(), service_date: e.service_date || null, due_date: e.due_date || null, notes: e.notes,
      lines, total_ht: t.ht, total_tva: t.tva, total_ttc: t.ttc, client_snapshot: clientSnapshot(c),
      payment_method: e.paid_method || null, paid_at: e.paid_method ? e.paid_at : null };
    let row;
    if (editor.id) row = await S.update('invoices', editor.id, patch);
    else {
      // Lien vers le devis : seulement pour une facture, et si le devis existe toujours (il a pu être supprimé entre-temps)
      const quoteId = editor.kind === 'facture' && editor.quoteId && S.data.quotes.some((q) => q.id === editor.quoteId) ? editor.quoteId : null;
      row = await S.insert('invoices', Object.assign(patch, { client_id: editor.clientId, quote_id: quoteId, kind: editor.kind, ref_invoice_id: editor.refId || null, status: 'brouillon', created_by: S.user.id }));
      editor.id = row.id; editor.key = 'inv:' + row.id;
    }
    editor.q.lines = lines;
    return row;
  }

  // Émission : numéro définitif, PDF figé et archivé (factures/…)
  // Facture payée : le client passe en « Client terminé »
  async function markClientDone(clientId) {
    const c = client(clientId);
    if (c && c.status !== 'indesirable') await setClientStatus(c, 'termine', 'facture payée');
  }

  async function issueInvoice() {
    const draft = await saveInvoiceDraft();
    const inv = await S.issueInvoice(draft.id);
    const bytes = await invoicePdfBytes(inv);
    const path = 'factures/' + inv.number + '.pdf';
    await S.putFile(path, bytes);
    const row = await S.update('invoices', inv.id, { pdf_path: path });
    await logActivity(inv.client_id, 'note', invTitle(row) + ' émis' + (row.kind === 'avoir' ? '' : 'e') + ' (' + fmtInv(row) + ')');
    if (row.status === 'payee') await markClientDone(row.client_id);
    // Copie d'archive dans le Google Drive (dossier « CRM Alpes Désembouage / Factures / AAAA »), sans bloquer
    if (emailReady()) {
      bytesToBase64(bytes).then((b64) => callMailScript({ action: 'drive_save', folder: 'Factures/' + String(row.issue_date || '').slice(0, 4), name: invoiceFileName(row), type: 'application/pdf', base64: b64 }))
        .catch(() => toast('Facture non archivée dans le Drive : mettez à jour le script Google (version 4).', true));
    }
    return row;
  }

  function invoiceRows(list) {
    return '<div class="list">' + list.map((inv) => {
      const c = inv.client_snapshot || client(inv.client_id) || {};
      return '<button class="row" data-action="open-invoice" data-id="' + inv.id + '"><div class="row-main"><div class="row-title">' + esc(invTitle(inv)) + ' · ' + esc(fmtInv(inv)) + '</div>' +
        '<div class="row-sub">' + esc(c.name || '') + (inv.title ? ' · ' + esc(inv.title) : '') + (inv.issue_date ? ' · émise le ' + esc(fmtDate(inv.issue_date)) : '') + '</div></div>' +
        invBadge(inv) + '</button>';
    }).join('') + '</div>';
  }

  function invoiceEmailText(inv, c) {
    const isAvoir = inv.kind === 'avoir', co = company();
    if (isAvoir) {
      return 'Bonjour,\n\nVous trouverez ci-joint votre avoir n° ' + inv.number + ' d\'un montant de ' + fmtCur(Math.abs(inv.total_ttc), docCur(inv)) + (docCur(inv) === 'CHF' ? '.' : ' TTC.') +
        '\n\nJe vous remercie de votre confiance.\n\nBien cordialement,\n\nSébastien Tilliet\n' + co.name;
    }
    // Payée : facture « acquittée » ; sinon on renvoie vers l'IBAN imprimé sur la facture
    const intro = inv.paid_at
      ? 'Vous trouverez ci-joint votre facture acquittée n° ' + inv.number + ' pour le désembouage de votre circuit de chauffage. Elle a bien été réglée le ' + fmtDate(inv.paid_at) + ', merci !'
      : 'Vous trouverez ci-joint votre facture n° ' + inv.number + ' d\'un montant de ' + fmtInv(inv) + (docCur(inv) === 'CHF' ? '' : ' TTC') + ' pour le désembouage de votre circuit de chauffage.\n\nL\'IBAN pour le virement se trouve sur la facture.';
    // Demande d'avis Google, sous le nom : la ligne du lien devient le bouton « ⭐ Laisser un avis Google » dans l'e-mail
    const review = co.review_link ? '\n\n' + co.review_link : '';
    return 'Bonjour,\n\n' + intro + '\n\nJe vous remercie de votre confiance.\n\nBien cordialement,\n\nSébastien Tilliet\n' + co.name + review;
  }

  async function bytesToBase64(bytes) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
    return String(dataUrl).split(',')[1];
  }

  // Facture par SMS : le client reçoit un lien vers une page où il la voit et la télécharge
  function invoiceSmsSheet(inv, c, url) {
    const isAvoir = inv.kind === 'avoir';
    const text = 'Bonjour ' + c.name + ', voici ' + (isAvoir ? 'votre avoir' : 'votre facture') + ' ' + inv.number + ' (' + fmtInv(inv) + (inv.status === 'payee' ? ', réglée' : '') + ') : ' + url + ' Merci pour votre confiance ! Sébastien, ' + company().name;
    openSheet((isAvoir ? 'Avoir' : 'Facture') + ' par SMS',
      '<p>Le SMS s\'ouvre dans l\'application Messages, prêt à envoyer à <b>' + esc(c.phone) + '</b>.</p><p class="sms-text">' + esc(text) + '</p>' +
      '<div class="pay-actions"><a class="btn btn-primary btn-lg" href="' + esc(smsUrl(c, text)) + '" data-m="sms">' + icon('sms') + 'Ouvrir le SMS</a>' +
      '<button class="btn btn-ghost" data-m="copy">' + icon('copy') + 'Copier le message</button><a class="btn btn-ghost" href="' + esc(url) + '&apercu=1" target="_blank" rel="noopener">Voir la page du client</a></div>',
      (root) => {
        const sent = () => {
          if (inv.client_id) logActivity(inv.client_id, 'sms', invTitle(inv) + ' envoyé' + (isAvoir ? '' : 'e') + ' par SMS').catch(() => {});
        };
        $('[data-m=sms]', root).addEventListener('click', () => { sent(); setTimeout(() => { closeModal(); render(); }, 500); });
        $('[data-m=copy]', root).addEventListener('click', () => navigator.clipboard.writeText(text).then(() => { sent(); toast('Message copié'); }, () => toast('Copie impossible', true)));
      });
  }

  function invoiceSheet(inv) {
    inv = S.data.invoices.find((x) => x.id === inv.id) || inv;
    const c = client(inv.client_id) || inv.client_snapshot || { name: 'Client' };
    const isAvoir = inv.kind === 'avoir', draft = inv.status === 'brouillon';
    const ref = inv.ref_invoice_id ? S.data.invoices.find((x) => x.id === inv.ref_invoice_id) : null;
    const avoirs = S.data.invoices.filter((x) => x.ref_invoice_id === inv.id && x.status !== 'brouillon');
    let body = '<div class="pay-head"><span class="pay-amount">' + esc(fmtInv(inv)) + '</span><span class="muted">' + esc(invTitle(inv)) + ' · ' + esc(c.name) + '</span>' +
      '<span class="small muted">' + invBadge(inv) +
      (inv.issue_date ? ' · émise le ' + esc(fmtDate(inv.issue_date)) : '') + '</span></div>';
    if (ref) body += '<p class="center small">Avoir sur la facture <b>' + esc(ref.number) + '</b></p>';
    if (avoirs.length) body += '<p class="center small">Avoir(s) : ' + avoirs.map((a) => esc(a.number) + ' (' + esc(fmtInv(a)) + ')').join(', ') + '</p>';
    if (inv.status === 'payee') body += '<div class="pay-done">✓ Payée le ' + esc(fmtDate(inv.paid_at)) + (inv.payment_method ? ' · ' + esc(inv.payment_method) : '') + '</div>';
    if (inv.sent_at) body += '<p class="center muted small">Envoyée par e-mail le ' + esc(fmt(inv.sent_at, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })) + '</p>';

    if (!draft) body += '<p class="center muted small" id="inv-opened" hidden></p>';
    body += '<div class="pay-actions">' + (draft
      ? '<button class="btn btn-primary" data-i="edit">Ouvrir le brouillon</button>'
      : (c.email ? '<button class="btn btn-primary" data-i="email">' + icon('mail') + 'Envoyer par e-mail</button>' : '') +
        (c.phone ? '<button class="btn ' + (c.email ? 'btn-ghost' : 'btn-primary') + '" data-i="sms">' + icon('sms') + 'Envoyer par SMS</button>' : '') +
        '<button class="btn btn-ghost" data-i="download">Télécharger le PDF</button>' +
        (inv.status === 'emise' && !isAvoir ? '<button class="btn btn-ghost" data-i="pay">Marquer comme payée</button>' : '')) + '</div>';
    body += '<div class="pay-admin">' + (draft ? '<button class="btn btn-ghost btn-sm" data-i="preview">Aperçu</button><button class="btn btn-danger-ghost btn-sm" data-i="delete">Supprimer le brouillon</button>'
      : (!isAvoir && inv.status !== 'annulee' && !avoirs.length ? '<button class="btn btn-ghost btn-sm" data-i="avoir">Corriger / annuler par un avoir</button>' : '') +
        (!isAvoir && avoirs.length ? '<button class="btn btn-primary btn-sm" data-i="redo">Refaire la facture corrigée</button>' : '') +
        (inv.client_id ? '<a class="btn btn-ghost btn-sm" href="#/clients/' + inv.client_id + '">Fiche client</a>' : '')) + '</div>';

    openSheet(isAvoir ? 'Avoir' : 'Facture', body, (root) => {
      const on = (k, fn) => root.querySelectorAll('[data-i=' + k + ']').forEach((b) => b.addEventListener('click', fn));
      on('edit', () => { closeModal(); editor = null; location.hash = '#/facture/' + inv.id; });
      on('preview', async () => { const b = await guard(() => invoicePdfBytes(inv)); window.open(URL.createObjectURL(new Blob([b], { type: 'application/pdf' })), '_blank'); });
      if (!draft) S.sharedInvoice(inv.id).then((d) => {
        const p = $('#inv-opened', root);
        if (d && p) { p.hidden = false; p.textContent = d.opened_at ? 'Lien SMS ouvert par le client le ' + fmt(d.opened_at, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'Lien SMS créé, pas encore ouvert par le client'; }
      }).catch(() => {});
      on('sms', async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        try {
          const token = await guard(async () => S.shareInvoice(inv.id, invoiceFileName(inv), await bytesToBase64(await invoicePdf(inv))));
          invoiceSmsSheet(inv, c, location.origin + location.pathname.replace(/index\.html$/, '') + 'facture.html?f=' + token);
        } catch (e) { b.disabled = false; }
      });
      on('download', async () => { const b = await guard(() => invoicePdf(inv)); window.SignedPdf.download(b, invoiceFileName(inv)); });
      on('delete', async (ev) => {
        if (ev.target.dataset.confirm !== '1') { ev.target.dataset.confirm = '1'; ev.target.textContent = 'Confirmer la suppression ?'; return; }
        await guard(() => S.remove('invoices', inv.id)); closeModal(); toast('Brouillon supprimé'); render();
      });
      on('avoir', () => { closeModal(); editor = null; location.hash = '#/facture/nouvelle?client=' + inv.client_id + '&avoir=' + inv.id; });
      on('redo', () => { closeModal(); editor = null; location.hash = '#/facture/nouvelle?client=' + inv.client_id + '&copie=' + inv.id; });
      on('pay', () => openForm({
        title: 'Facture ' + inv.number + ' payée',
        fields: [{ name: 'payment_method', label: 'Moyen de paiement', type: 'select', options: PAY_MODES, half: true }, { name: 'paid_at', label: 'Date du règlement', type: 'date', required: true, half: true }],
        values: { payment_method: 'Virement', paid_at: ymd(new Date()) },
        onSubmit: async (v) => {
          await S.update('invoices', inv.id, { status: 'payee', paid_at: v.paid_at, payment_method: v.payment_method });
          await markClientDone(inv.client_id);
          if (inv.client_id) await logActivity(inv.client_id, 'note', 'Facture ' + inv.number + ' payée (' + v.payment_method.toLowerCase() + ', ' + fmtInv(inv) + ')');
          toast('Facture marquée comme payée');
        }
      }));
      on('email', async () => {
        const bytes = await guard(() => invoicePdf(inv));
        emailSheet(Object.assign({}, c, { email: c.email }), {
          subject: (isAvoir ? 'Votre avoir ' : 'Votre facture ') + inv.number + ' — ' + company().name,
          text: invoiceEmailText(inv, c),
          link: !isAvoir && company().review_link ? company().review_link : null,
          buttons: !isAvoir && company().review_link ? [{ url: company().review_link, label: '⭐ Laisser un avis Google' }] : null,
          attachments: [{ name: invoiceFileName(inv), type: 'application/pdf', base64: await bytesToBase64(bytes) }],
          logText: invTitle(inv) + ' envoyé' + (isAvoir ? '' : 'e') + ' par e-mail',
          onSent: () => S.update('invoices', inv.id, { sent_at: new Date().toISOString() }).catch(() => {})
        });
      });
    });
  }

  function viewInvoices(params) {
    if (!S.isAdmin()) return pageHead('Factures') + empty('Réservé au gérant.');
    const st = params.get('s') || '';
    const list = S.data.invoices.filter((x) => !st || (st === 'impayees' ? x.status === 'emise' && x.kind === 'facture' : x.status === st))
      .sort((a, b) => String(b.number || 'zz' + b.created_at).localeCompare(String(a.number || 'zz' + a.created_at)));
    const due = S.data.invoices.filter((x) => x.status === 'emise' && x.kind === 'facture');
    const year = String(new Date().getFullYear());
    const ca = S.data.invoices.filter((x) => x.status !== 'brouillon' && String(x.issue_date || '').startsWith(year)).reduce((s, x) => s + toEur(x, x.total_ttc), 0);
    let html = pageHead('Factures', S.data.invoices.filter((x) => x.status !== 'brouillon').length + ' émise(s)');
    html += '<div class="kpis">' + kpi('Facturé en ' + year, fmtMoney(ca), '#/factures', 'TTC, avoirs déduits') + kpi('À encaisser', fmtMoney(due.reduce((s, x) => s + toEur(x, x.total_ttc), 0)), '#/factures?s=impayees', due.length + ' facture(s)') + '</div>';
    html += '<div class="chips" style="margin-bottom:12px">' + [['', 'Toutes'], ['impayees', 'À payer'], ['payee', 'Payées'], ['brouillon', 'Brouillons']]
      .map(([k, l]) => '<a class="chip' + (st === k ? ' on' : '') + '" href="#/factures' + (k ? '?s=' + k : '') + '">' + l + '</a>').join('') + '</div>';
    html += '<section class="card flush">' + (list.length ? invoiceRows(list) : empty('Aucune facture. Créez-en une depuis la fiche d’un client ou depuis un devis accepté.')) + '</section>';
    html += '<p class="muted small" style="margin-top:10px">Pour la facturation électronique : téléchargez le PDF de chaque facture (bouton « Télécharger ») et importez-le dans votre logiciel agréé.</p>';
    return html;
  }

  // ================================================================ synthèse mensuelle : facturé, encaissé, à facturer, RDV pris
  // Données par mois. « rdv » : rendez-vous pris (non annulé, non terminé) chez un client dont le devis n'est pas encore signé.
  function synthData() {
    const nowKey = ymd(new Date()).slice(0, 7);
    const invs = S.data.invoices.filter((i) => i.status !== 'brouillon' && i.status !== 'annulee');
    const todo = jobsList().filter((j) => ['a_planifier', 'planifie', 'a_facturer', 'paye_a_facturer'].includes(j.stage));
    const jobMonth = (j) => (j.appt ? monthKey(j.appt.start_at) : '');
    const signed = new Set(todo.map((j) => j.c.id));
    const rdvs = [];
    const seen = new Set();
    S.data.appointments.filter((a) => a.status !== 'annule' && a.status !== 'termine' && a.client_id).sort((a, b) => a.start_at.localeCompare(b.start_at)).forEach((a) => {
      const c = client(a.client_id);
      if (!c || seen.has(c.id) || signed.has(c.id) || isDone(c) || c.status === 'indesirable' || c.status === 'perdu') return;
      const q = S.data.quotes.filter((x) => x.client_id === c.id && x.status === 'envoye').sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))[0];
      if (!q && c.status !== 'rdv' && c.status !== 'devis') return;
      seen.add(c.id);
      rdvs.push({ c, appt: a, q: q || null, amount: q ? toEur(q, q.amount) : 0 });
    });
    const pending = S.data.quotes.filter((q) => q.status === 'envoye' && !seen.has(q.client_id));
    const m = {};
    const row = (k) => (m[k] = m[k] || { ht: 0, ttc: 0, nb: 0, paid: 0, due: 0, todo: 0, nbTodo: 0, rdv: 0, nbRdv: 0 });
    invs.forEach((i) => {
      const r = row(monthKey(i.issue_date || i.created_at));
      r.ttc += toEur(i, i.total_ttc);
      r.ht += toEur(i, i.total_ht != null ? i.total_ht : i.total_ttc);
      if (i.kind === 'facture') r.nb++;
      if (i.status === 'emise' && i.kind === 'facture') r.due += toEur(i, i.total_ttc);
      if (i.status === 'payee') row(monthKey(i.paid_at || i.issue_date)).paid += toEur(i, i.total_ttc);
    });
    todo.forEach((j) => {
      const r = row(jobMonth(j) || 'np'); r.todo += j.amount; r.nbTodo++;
      if (j.stage === 'paye_a_facturer') row(monthKey(payDate(j))).paid += j.received; // déjà encaissé, facture à faire
    });
    rdvs.forEach((x) => { const r = row(monthKey(x.appt.start_at)); r.rdv += x.amount; r.nbRdv++; });
    return { nowKey, invs, todo, jobMonth, rdvs, pending, m, row };
  }

  function synthMonths(d, year) {
    const thisYear = d.nowKey.slice(0, 4);
    const list = [...new Set(Object.keys(d.m).filter((k) => k.startsWith(year)).concat(year === thisYear ? [d.nowKey] : []))].sort();
    return list.concat(d.m.np && year === thisYear ? ['np'] : []);
  }

  function downloadCsv(name, header, rows) {
    const cell = (v) => (typeof v === 'number' ? v.toFixed(2).replace('.', ',') : '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"');
    const csv = String.fromCharCode(0xFEFF) + header.map(cell).join(';') + '\n' + rows.map((r) => r.map(cell).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    a.click();
  }

  function exportSynthese(year, detail) {
    const d = synthData();
    if (!detail) {
      const keys = synthMonths(d, year);
      const rows = keys.map((k) => { const r = d.m[k] || d.row(k); return [k === 'np' ? 'Pas encore planifié' : monthLabel(k), r.ht, r.ttc, r.nb, r.paid, r.due, r.todo, r.nbTodo, r.rdv, r.nbRdv]; });
      const tot = (i) => rows.reduce((s, r) => s + r[i], 0);
      rows.push(['Total ' + year].concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map(tot)));
      downloadCsv('synthese-' + year + '.csv', ['Mois', 'Facturé HT', 'Facturé TTC', 'Nb factures', 'Encaissé TTC', 'Reste à encaisser TTC', 'À facturer TTC (devis signés)', 'Nb devis signés', 'RDV pris · devis à signer TTC', 'Nb RDV pris'], rows);
      return;
    }
    const lines = [];
    d.invs.filter((i) => String(i.issue_date || i.created_at).startsWith(year)).sort((a, b) => String(a.issue_date).localeCompare(String(b.issue_date)) || String(a.number).localeCompare(String(b.number))).forEach((i) => {
      const c = client(i.client_id) || i.client_snapshot || {};
      lines.push([i.kind === 'avoir' ? 'Avoir' : 'Facture', i.number || '', i.issue_date || '', c.name || '', c.city || '', i.title || '',
        toEur(i, i.total_ht != null ? i.total_ht : i.total_ttc), toEur(i, i.total_tva), toEur(i, i.total_ttc),
        i.status === 'payee' ? 'Payée' : 'À payer', i.paid_at || '', PAY_METHODS[i.payment_method] || i.payment_method || '', docCur(i) === 'CHF' ? Number(i.total_ttc) : '', docCur(i) === 'CHF' ? String(chfLine(i).fx).replace('.', ',') : '']);
    });
    d.todo.forEach((j) => lines.push(['À facturer (devis signé)', (j.q && j.q.reference) || '', j.appt ? j.appt.start_at.slice(0, 10) : '', j.c.name || '', j.c.city || '', (j.q && j.q.title) || '',
      j.q && j.q.total_ht != null ? toEur(j.q, j.q.total_ht) : '', j.q && j.q.total_tva != null ? toEur(j.q, j.q.total_tva) : '', j.amount, j.stage === 'paye_a_facturer' ? 'Payé, facture à faire' : j.appt ? 'RDV prévu' : 'À planifier', payDate(j).slice(0, 10), j.pays.length ? PAY_METHODS[j.pays[0].method] : '']));
    d.rdvs.forEach((x) => lines.push(['RDV pris · devis à signer', (x.q && x.q.reference) || '', x.appt.start_at.slice(0, 10), x.c.name || '', x.c.city || '', (x.q && x.q.title) || '',
      x.q && x.q.total_ht != null ? toEur(x.q, x.q.total_ht) : '', x.q && x.q.total_tva != null ? toEur(x.q, x.q.total_tva) : '', x.amount, x.q ? 'Devis envoyé' : 'Pas de devis', '', '']));
    downloadCsv('factures-detail-' + year + '.csv', ['Type', 'Numéro', 'Date', 'Client', 'Ville', 'Objet', 'HT', 'TVA', 'TTC', 'État', 'Payée le', 'Mode de paiement', 'Montant en CHF', 'Cours (1 CHF en €)'], lines);
  }

  function viewSynthese(params) {
    if (!S.isAdmin()) return pageHead('Synthèse') + empty('Réservé au gérant.');
    const d = synthData(), m = d.m, nowKey = d.nowKey, thisYear = nowKey.slice(0, 4);
    const years = [...new Set([thisYear].concat(Object.keys(m).map((k) => k.slice(0, 4))).filter((y) => /^\d{4}$/.test(y)))].sort();
    const year = years.includes(params.get('y')) ? params.get('y') : thisYear;
    const sel = params.get('m') || '';
    const keys = synthMonths(d, year);
    const sum = (f) => keys.reduce((s, k) => s + (m[k] ? m[k][f] : 0), 0);
    const max = Math.max(1, ...keys.map((k) => (m[k] ? Math.max(0, m[k].ttc) + m[k].todo + m[k].rdv : 0)));
    const allDue = d.invs.filter((i) => i.status === 'emise' && i.kind === 'facture').reduce((s, i) => s + toEur(i, i.total_ttc), 0);
    const allTodo = d.todo.reduce((s, j) => s + j.amount, 0);
    const allRdv = d.rdvs.reduce((s, x) => s + x.amount, 0);
    const pendingAmt = d.pending.reduce((s, q) => s + toEur(q, q.amount), 0);

    let html = pageHead('Synthèse', 'Ce qui a été facturé et ce qui reste à facturer, mois par mois',
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" data-action="synth-export" data-year="' + year + '">' + icon('doc') + 'Export mensuel</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="synth-export" data-year="' + year + '" data-detail="1">' + icon('doc') + 'Détail des factures</button></div>');
    html += '<div class="chips" style="margin-bottom:12px">' + years.map((y) => '<a class="chip' + (y === year ? ' on' : '') + '" href="#/synthese?y=' + y + '">' + y + '</a>').join('') + '</div>';
    html += '<div class="kpis">' +
      kpi('Facturé en ' + year, fmtMoney(sum('ttc')), '#/synthese?y=' + year, fmtMoney(sum('ht')) + ' HT · avoirs déduits') +
      kpi('Encaissé en ' + year, fmtMoney(sum('paid')), '#/synthese?y=' + year, 'factures payées et règlements reçus') +
      kpi('Reste à encaisser', fmtMoney(allDue), '#/factures?s=impayees', 'factures émises non payées') +
      kpi('À facturer', fmtMoney(allTodo), '#/chantiers', d.todo.length + ' devis signé(s) pas encore facturé(s)') +
      kpi('RDV pris · devis à signer', fmtMoney(allRdv), '#/agenda', d.rdvs.length + ' rendez-vous, devis pas encore signé') + '</div>';
    if (d.pending.length) html += '<p class="muted small" style="margin:-6px 0 12px">Autres devis envoyés, sans rendez-vous : <b>' + d.pending.length + '</b> pour <b>' + esc(fmtMoney(pendingAmt)) + '</b> (pas comptés dans le tableau).</p>';

    const pct = (v) => Math.round(Math.max(0, v) / max * 100);
    const money = (v, strong, cls) => (v ? (strong ? '<b' + (cls ? ' class="' + cls + '"' : '') + '>' : '') + esc(fmtMoney2(v)) + (strong ? '</b>' : '') : '—');
    const nb = (n) => (n ? ' <span class="muted small">(' + n + ')</span>' : '');
    const tr = (k, label) => {
      const r = m[k] || d.row(k);
      return '<tr class="syn-row' + (sel === k ? ' on' : '') + (k === nowKey ? ' now' : '') + '" data-href="#/synthese?y=' + year + '&m=' + k + '">' +
        '<td>' + esc(label) + '</td>' +
        '<td>' + money(r.ttc, true) + nb(r.nb) + '</td>' +
        '<td>' + money(r.ht) + '</td>' +
        '<td>' + money(r.paid) + '</td>' +
        '<td>' + money(r.due, true, 'warn') + '</td>' +
        '<td>' + money(r.todo, true) + nb(r.nbTodo) + '</td>' +
        '<td>' + (r.nbRdv ? (r.rdv ? money(r.rdv, true) : 'montant ?') + nb(r.nbRdv) : '—') + '</td>' +
        '<td>' + money(r.ttc + r.todo) + '</td>' +
        '<td class="syn-bar-cell"><div class="syn-bar"><i style="width:' + pct(r.ttc) + '%"></i><i class="todo" style="width:' + pct(r.todo) + '%"></i><i class="rdv" style="width:' + pct(r.rdv) + '%"></i></div></td></tr>';
    };
    let rows = keys.map((k) => tr(k, k === 'np' ? 'Pas encore planifié' : monthLabel(k))).join('');
    rows += '<tr class="syn-total"><td>Total ' + year + '</td><td><b>' + esc(fmtMoney2(sum('ttc'))) + '</b></td><td>' + esc(fmtMoney2(sum('ht'))) + '</td><td>' + esc(fmtMoney2(sum('paid'))) + '</td>' +
      '<td>' + esc(fmtMoney2(sum('due'))) + '</td><td>' + esc(fmtMoney2(sum('todo'))) + '</td><td>' + esc(fmtMoney2(sum('rdv'))) + '</td><td><b>' + esc(fmtMoney2(sum('ttc') + sum('todo'))) + '</b></td><td></td></tr>';
    html += '<section class="card flush"><div class="table-wrap"><table class="ads syn"><tr><th>Mois</th><th>Facturé TTC</th><th>dont HT</th><th>Encaissé</th><th>Reste à encaisser</th><th>À facturer</th><th>RDV pris · devis à signer</th><th>Total du mois</th><th></th></tr>' + rows + '</table></div>' +
      '<p class="muted small pad"><span class="syn-key"></span> facturé · <span class="syn-key todo"></span> à facturer · <span class="syn-key rdv"></span> RDV pris, devis à signer. « Facturé » : factures émises dans le mois (avoirs déduits). « Encaissé » : factures payées dans le mois, et règlements reçus dont la facture reste à faire. « Reste à encaisser » : factures du mois pas encore payées. « À facturer » : devis signés pas encore facturés, placés au mois du rendez-vous. « RDV pris · devis à signer » : rendez-vous fixé mais devis pas encore signé (montant du devis envoyé) — pas compté dans « Total du mois » tant qu’il n’est pas signé. Touchez un mois pour voir le détail.</p></section>';

    if (sel && (m[sel] || sel === nowKey)) {
      const mi = d.invs.filter((i) => monthKey(i.issue_date || i.created_at) === sel).sort((a, b) => String(a.number || '').localeCompare(String(b.number || '')));
      const mt = d.todo.filter((j) => (d.jobMonth(j) || 'np') === sel).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const mr = d.rdvs.filter((x) => monthKey(x.appt.start_at) === sel);
      const title = sel === 'np' ? 'Pas encore planifié' : monthLabel(sel);
      html += '<section class="card flush" style="margin-top:16px"><header class="card-head"><h3>' + esc(title) + ' — facturé</h3><a class="link small" href="#/synthese?y=' + year + '">Fermer</a></header>' + (mi.length ? invoiceRows(mi) : empty('Aucune facture sur ce mois.')) + '</section>';
      html += '<section class="card flush" style="margin-top:16px"><header class="card-head"><h3>' + esc(title) + ' — à facturer</h3></header>' + (mt.length ? '<div class="jobs">' + mt.map(jobRow).join('') + '</div>' : empty('Rien à facturer sur ce mois.')) + '</section>';
      if (sel !== 'np') html += '<section class="card flush" style="margin-top:16px"><header class="card-head"><h3>' + esc(title) + ' — RDV pris, devis à signer</h3></header>' + (mr.length ? '<div class="table-wrap"><table class="ads">' +
        '<tr><th>Client</th><th>Rendez-vous</th><th>Devis</th><th>Montant</th></tr>' + mr.map((x) => '<tr class="syn-row" data-href="#/clients/' + x.c.id + '"><td>' + esc(x.c.name) + '</td><td>' +
        esc(fmt(x.appt.start_at, { weekday: 'short', day: 'numeric', month: 'short' }) + ' à ' + fmtTime(x.appt.start_at)) + '</td><td>' + (x.q ? esc(x.q.reference || 'envoyé') : '<span class="warn">pas de devis</span>') + '</td><td>' + money(x.amount, true) + '</td></tr>').join('') +
        '</table></div>' : empty('Aucun rendez-vous en attente de signature sur ce mois.')) + '</section>';
    }
    return html;
  }

  // ================================================================ publicité (Google Ads / Facebook) et origine des prospects
  const ACQ_LABELS = { 'google-ads': 'Publicité Google Ads', 'facebook-ads': 'Publicité Facebook / Instagram', google: 'Recherche Google (gratuit)', 'fiche-google': 'Fiche Google',
    facebook: 'Facebook', instagram: 'Instagram', direct: 'Accès direct', 'autre-moteur': 'Autre moteur de recherche' };
  const acqLabel = (a) => (a ? ACQ_LABELS[a] || a : '');
  const monthKey = (d) => String(d || '').slice(0, 7);
  const monthLabel = (k) => { const [y, m] = k.split('-').map(Number); const s = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); };
  const isGoogleAds = (c) => c.acquisition === 'google-ads';
  const isFacebookAds = (c) => c.acquisition === 'facebook-ads' || c.source === 'Facebook / Instagram (publicité)';

  // Chiffre facturé (factures émises moins avoirs) et clients signés pour une liste de prospects
  function revenueFor(clientIds) {
    const set = new Set(clientIds);
    const billed = S.data.invoices.filter((i) => set.has(i.client_id) && i.status !== 'brouillon').reduce((s, i) => s + toEur(i, i.total_ttc), 0);
    const won = S.data.clients.filter((c) => set.has(c.id) && (isClient(c) || S.data.quotes.some((q) => q.client_id === c.id && q.status === 'accepte'))).length;
    return { billed, won };
  }

  function adRow(label, spend, clicks, prospects, rev) {
    const cpp = prospects ? spend / prospects : null, cpc = rev.won ? spend / rev.won : null;
    const roi = spend ? rev.billed / spend : null;
    return '<tr><td>' + esc(label) + '</td><td>' + (spend ? esc(fmtMoney2(spend)) : '—') + '</td><td>' + (clicks != null ? clicks : '—') + '</td><td><b>' + prospects + '</b></td>' +
      '<td>' + (cpp != null ? esc(fmtMoney2(cpp)) : '—') + '</td><td>' + rev.won + '</td><td>' + (cpc != null ? esc(fmtMoney2(cpc)) : '—') + '</td>' +
      '<td>' + (rev.billed ? esc(fmtMoney2(rev.billed)) : '—') + '</td><td>' + (roi != null && rev.billed ? '<b class="' + (roi >= 1 ? 'ok' : 'warn') + '">× ' + roi.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + '</b>' : '—') + '</td></tr>';
  }

  // Bilan de toutes les pubs, avec les règles du gérant : tous les clients viennent de Google ou de Facebook.
  // Internet et Fiche Google → Google ; réseaux sociaux → Facebook ; origine inconnue → partagée moitié-moitié.
  const AGENCY = 'Honoraires agence';
  const SOCIAL = ['facebook', 'fb', 'ig', 'instagram'];
  function adChannel(c) {
    if (c.acquisition === 'google-ads') return 'google';
    if (isFacebookAds(c) || c.source === 'Réseaux sociaux' || SOCIAL.includes(c.acquisition)) return 'facebook';
    return c.source === 'Site internet' || c.source === 'Google / Fiche Google' ? 'google' : 'autre';
  }

  function adBilan(months) {
    // Les dépenses d'avant les premières fiches du CRM fausseraient le coût par client.
    const start = S.data.clients.map((c) => monthKey(c.created_at)).filter(Boolean).sort()[0];
    const period = months.filter((m) => start && m >= start);
    if (!period.length) return '';
    const zero = () => ({ pub: 0, agency: 0, n: 0, won: 0, signed: 0 });
    const t = { facebook: zero(), google: zero(), autre: zero() };
    const fbEntered = new Set();
    (S.data.ad_stats || []).forEach((r) => {
      const m = monthKey(r.day);
      if (!period.includes(m) || !t[r.platform]) return;
      if (r.campaign === AGENCY) t[r.platform].agency += Number(r.cost || 0);
      else { t[r.platform].pub += Number(r.cost || 0); if (r.platform === 'facebook') fbEntered.add(m); }
    });
    S.data.clients.filter((c) => period.includes(monthKey(c.created_at))).forEach((c) => {
      const x = t[adChannel(c)];
      const acc = S.data.quotes.filter((q) => q.client_id === c.id && q.status === 'accepte');
      const billed = S.data.invoices.filter((i) => i.client_id === c.id && i.status !== 'brouillon').reduce((s, i) => s + toEur(i, i.total_ttc), 0);
      x.n++;
      if (isClient(c) || acc.length) x.won++;
      x.signed += Math.max(acc.reduce((s, q) => s + toEur(q, q.amount), 0), billed);
    });
    ['n', 'won', 'signed'].forEach((k) => { t.facebook[k] += t.autre[k] / 2; t.google[k] += t.autre[k] / 2; });
    const all = zero();
    Object.keys(all).forEach((k) => { all[k] = t.facebook[k] + t.google[k]; });

    const cols = [t.facebook, t.google, all];
    const nbr = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    const per = (a, b) => (b ? fmtMoney(a / b) : '—');
    const ratio = (x) => (x.pub + x.agency ? (x.signed / (x.pub + x.agency)).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' €' : '—');
    const line = (label, f) => '<tr><td>' + label + '</td>' + cols.map((x) => '<td>' + esc(f(x)) + '</td>').join('') + '</tr>';
    const cost = all.pub + all.agency;
    const missing = period.filter((m) => !fbEntered.has(m));

    return '<div class="kpis">' +
      kpi('Coût par client', per(cost, all.won), '#/pub', 'Google et Facebook ensemble, agence comprise') +
      kpi('Clients signés', nbr(all.won), '#/pub', 'sur ' + nbr(all.n) + ' demandes') +
      kpi('Signé (TTC)', fmtMoney(all.signed), '#/pub', 'devis acceptés ou facturés') +
      kpi('Signé pour 1 € dépensé', ratio(all), '#/pub', fmtMoney(cost) + ' de pub et d’agence') + '</div>' +
      '<section class="card" style="margin-bottom:16px"><header class="card-head"><h3>Bilan des pubs depuis ' + esc(monthLabel(period[period.length - 1]).toLowerCase()) + '</h3></header>' +
      '<div class="table-wrap"><table class="ads" style="min-width:420px"><tr><th></th><th>Facebook</th><th>Google</th><th>Ensemble</th></tr>' +
      line('Publicité', (x) => fmtMoney(x.pub)) +
      line('Agence', (x) => (x.agency ? fmtMoney(x.agency) : '—')) +
      line('Demandes', (x) => nbr(x.n)) +
      line('Clients signés', (x) => nbr(x.won)) +
      line('Coût par client, pub seule', (x) => per(x.pub, x.won)) +
      line('Coût par client, agence comprise', (x) => per(x.pub + x.agency, x.won)) +
      line('Signé (TTC)', (x) => fmtMoney(x.signed)) +
      line('Signé pour 1 € dépensé', ratio) + '</table></div>' +
      '<p class="muted small pad">Internet et Fiche Google comptés pour Google, réseaux sociaux pour Facebook, origine inconnue partagée moitié-moitié. Un client Facebook qui revient par Google est compté Google : le chiffre le plus fiable est « Ensemble ». ' +
      'Les tableaux du dessous ne comptent que les demandes étiquetées comme venant d’une publicité.' +
      (missing.length ? ' <b class="warn">Dépense Facebook à saisir : ' + esc(missing.map((m) => monthLabel(m).toLowerCase()).join(', ')) + '.</b>' : '') + '</p></section>';
  }

  function viewAds(params) {
    if (!S.isAdmin()) return pageHead('Publicité') + empty('Réservé au gérant.');
    const nb = [3, 6, 12].includes(Number(params.get('m'))) ? Number(params.get('m')) : 6;
    const months = [];
    for (let i = 0; i < nb; i++) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(ymd(d).slice(0, 7)); }
    const stats = S.data.ad_stats || [];
    const spendOf = (p, m) => stats.filter((r) => r.platform === p && r.campaign !== AGENCY && monthKey(r.day) === m).reduce((s, r) => s + Number(r.cost || 0), 0);
    const clicksOf = (p, m) => stats.filter((r) => r.platform === p && monthKey(r.day) === m).reduce((s, r) => s + Number(r.clicks || 0), 0);
    const lastSync = stats.filter((r) => r.platform === 'google').map((r) => r.updated_at).sort().pop();

    let html = pageHead('Publicité', 'Ce que rapportent vos publicités Google et Facebook');
    html += '<div class="chips" style="margin-bottom:12px">' + [3, 6, 12].map((m) => '<a class="chip' + (m === nb ? ' on' : '') + '" href="#/pub?m=' + m + '">' + m + ' mois</a>').join('') + '</div>';

    const inPeriod = (c) => months.includes(monthKey(c.created_at));
    html += adBilan(months);

    const head = '<tr><th>Mois</th><th>Dépense</th><th>Clics</th><th>Prospects</th><th>Coût / prospect</th><th>Clients</th><th>Coût / client</th><th>Facturé</th><th>Rentabilité</th></tr>';
    const table = (platform, isOf, title, note) => {
      const rows = months.map((m) => {
        const cl = S.data.clients.filter((c) => monthKey(c.created_at) === m && isOf(c));
        return adRow(monthLabel(m), spendOf(platform, m), platform === 'google' ? clicksOf('google', m) : null, cl.length, revenueFor(cl.map((c) => c.id)));
      }).join('');
      return '<section class="card span-2"><header class="card-head"><h3>' + title + '</h3>' + (note || '') + '</header><div class="table-wrap"><table class="ads">' + head + rows + '</table></div></section>';
    };
    html += '<div class="grid-2">';
    html += table('google', isGoogleAds, 'Google Ads', lastSync ? '<span class="muted small">Synchronisé ' + esc(relTime(lastSync)) + '</span>' : '<a class="link" href="#/reglages">Connecter Google Ads</a>');
    html += table('facebook', isFacebookAds, 'Facebook / Instagram', '<button class="btn btn-ghost btn-sm" data-action="fb-spend">Saisir une dépense</button>');

    // Origine de tous les prospects
    const all = S.data.clients.filter(inPeriod);
    const bySrc = {};
    all.forEach((c) => {
      const k = isGoogleAds(c) ? 'Publicité Google Ads' : isFacebookAds(c) ? 'Publicité Facebook / Instagram' : c.source === 'Site internet' ? 'Site internet — ' + (acqLabel(c.acquisition) || 'origine inconnue') : (c.source || 'Non renseignée');
      (bySrc[k] = bySrc[k] || []).push(c.id);
    });
    const srcRows = Object.entries(bySrc).sort((a, b) => b[1].length - a[1].length).map(([k, ids]) => {
      const r = revenueFor(ids);
      return '<tr><td>' + esc(k) + '</td><td><b>' + ids.length + '</b></td><td>' + r.won + '</td><td>' + (r.billed ? esc(fmtMoney2(r.billed)) : '—') + '</td></tr>';
    }).join('');
    html += '<section class="card span-2"><header class="card-head"><h3>D’où viennent vos prospects</h3><span class="muted small">' + nb + ' derniers mois</span></header>' +
      '<div class="table-wrap"><table class="ads"><tr><th>Origine</th><th>Prospects</th><th>Clients</th><th>Facturé</th></tr>' + (srcRows || '<tr><td colspan="4">Aucun prospect sur la période.</td></tr>') + '</table></div>' +
      '<p class="muted small pad">« Clients » : prospects devenus clients ou ayant accepté un devis. « Facturé » : factures émises pour ces clients (avoirs déduits). L’origine « Publicité Google Ads » est connue pour les demandes faites sur le site depuis une annonce.</p></section>';
    html += '</div>';
    return html;
  }

  // ================================================================ chantiers : du devis signé au paiement
  const JOB_STAGES = {
    a_planifier: { label: 'À planifier', color: '#5a6472' },
    planifie: { label: 'RDV prévu', color: '#1c74c4' },
    a_facturer: { label: 'Fait — à facturer', color: '#e0691f' },
    a_payer: { label: 'Facturé — à payer', color: '#b3261e' },
    paye_a_facturer: { label: 'Payé — facture à faire', color: '#a16207' },
    paye: { label: 'Payé ✓', color: '#1f9d55' }
  };

  const payRef = (q) => 'DEVIS ' + (q.reference || q.id);
  const payDate = (j) => j.pays.map((p) => p.paid_at || p.created_at).sort().pop() || '';

  // Un chantier = un devis accepté (ou une facture émise sans devis), avec son rendez-vous, sa facture et son paiement
  function jobsList() {
    const jobs = [];
    const usedInvoices = new Set();
    S.data.quotes.filter((q) => q.status === 'accepte').forEach((q) => {
      const c = client(q.client_id);
      if (!c) return;
      const since = new Date(q.signed_at || q.sent_date || q.created_at); since.setDate(since.getDate() - 30);
      const appts = S.data.appointments.filter((a) => a.client_id === q.client_id && a.status !== 'annule' && new Date(a.start_at) >= since)
        .sort((a, b) => a.start_at.localeCompare(b.start_at));
      const appt = appts.find((a) => a.type !== 'visite') || appts[0] || null;
      const inv = S.data.invoices.filter((i) => i.kind === 'facture' && i.status !== 'annulee' && (i.quote_id === q.id || (!i.quote_id && i.client_id === q.client_id && !usedInvoices.has(i.id))))
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;
      if (inv) usedInvoices.add(inv.id);
      jobs.push({ key: 'q' + q.id, q, c, appt, inv, amount: toEur(q, q.amount) });
    });
    S.data.invoices.filter((i) => i.kind === 'facture' && i.status !== 'brouillon' && i.status !== 'annulee' && !usedInvoices.has(i.id)).forEach((i) => {
      const c = client(i.client_id) || i.client_snapshot || { name: 'Client' };
      const appt = S.data.appointments.filter((a) => a.client_id === i.client_id && a.status === 'termine').sort((a, b) => b.start_at.localeCompare(a.start_at))[0] || null;
      jobs.push({ key: 'i' + i.id, q: null, c, appt, inv: i, amount: toEur(i, i.total_ttc) });
    });
    // Intervention faite sans devis signé ni facture : elle compte aussi comme un chantier (avec le devis envoyé, s'il y en a un)
    const known = new Set(jobs.map((j) => j.c.id));
    S.data.appointments.filter((a) => a.status === 'termine' && a.type !== 'sav' && a.client_id && !known.has(a.client_id))
      .sort((a, b) => b.start_at.localeCompare(a.start_at)).forEach((a) => {
        const c = client(a.client_id);
        if (!c || known.has(c.id)) return;
        known.add(c.id);
        const q = S.data.quotes.filter((x) => x.client_id === c.id && x.status === 'envoye').sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))[0] || null;
        jobs.push({ key: 'a' + a.id, q, c, appt: a, inv: null, amount: q ? toEur(q, q.amount) : Number(a.amount_due) || 0 });
      });
    jobs.forEach((j) => {
      const issued = j.inv && j.inv.status !== 'brouillon';
      // Règlements reçus avant la facture : liés au rendez-vous, ou au devis par leur référence
      j.pays = issued ? [] : S.data.payments.filter((p) => p.status === 'paye' && p.client_id === j.c.id &&
        ((j.appt && p.appointment_id === j.appt.id) || (j.q && p.reference === payRef(j.q))));
      j.received = j.pays.reduce((s, p) => s + Number(p.amount), 0);
      if (!j.amount) j.amount = j.received;
      j.stage = j.inv && j.inv.status === 'payee' ? 'paye' : j.pays.length ? 'paye_a_facturer'
        : j.inv && j.inv.status !== 'brouillon' ? 'a_payer'
        : j.appt && j.appt.status === 'termine' ? 'a_facturer'
        : j.appt ? 'planifie' : 'a_planifier';
      j.date = j.appt ? j.appt.start_at : (j.inv && j.inv.issue_date) || (j.q && (j.q.signed_at || j.q.sent_date || j.q.created_at)) || '';
    });
    return jobs;
  }

  function jobRow(j) {
    const st = JOB_STAGES[j.stage];
    const rdv = j.appt ? fmt(j.appt.start_at, { weekday: 'short', day: 'numeric', month: 'short' }) + ' à ' + fmtTime(j.appt.start_at) + (apptDays(j.appt).length > 1 ? ' (' + apptDays(j.appt).length + ' jours)' : '') : '—';
    const actions = {
      a_planifier: '<button class="btn btn-primary btn-sm" data-action="job-plan" data-client="' + j.c.id + '">' + icon('calendar') + 'Planifier</button>',
      planifie: '<button class="btn btn-primary btn-sm" data-action="job-done" data-appt="' + (j.appt && j.appt.id) + '">' + icon('check') + 'Intervention faite</button>',
      a_facturer: '<button class="btn btn-primary btn-sm" data-action="job-invoice" data-client="' + j.c.id + '"' + (j.q ? ' data-quote="' + j.q.id + '"' : '') + '>' + icon('doc') + 'Créer la facture</button>',
      a_payer: '<button class="btn btn-primary btn-sm" data-action="job-paid" data-invoice="' + (j.inv && j.inv.id) + '">' + icon('check') + 'Marquer payé</button>',
      paye_a_facturer: '<button class="btn btn-primary btn-sm" data-action="job-invoice" data-job="' + j.key + '" data-client="' + j.c.id + '"' + (j.q ? ' data-quote="' + j.q.id + '"' : '') + '>' + icon('doc') + 'Faire la facture</button>',
      paye: ''
    }[j.stage];

    const isPaid = j.stage === 'paye' || j.stage === 'paye_a_facturer';
    const unpaidNoInvoice = !j.inv && !isPaid && j.stage !== 'a_planifier';
    return '<div class="job" style="--c:' + st.color + '">' +
      '<div class="job-main"><a class="job-title" href="#/clients/' + j.c.id + '">' + esc(j.c.name) + '</a>' +
      '<div class="job-sub">' + esc((j.q && (j.q.title || 'Devis ' + (j.q.reference || ''))) || (j.inv && j.inv.title) || 'Désembouage') + ' · <b>' + esc(j.q ? fmtCur(j.q.amount, docCur(j.q)) : j.inv ? fmtInv(j.inv) : j.amount ? fmtMoney2(j.amount) : 'montant à préciser') + '</b></div></div>' +
      '<div class="job-steps">' +
      '<span class="job-step' + (j.appt ? ' on' : '') + '"><small>RDV</small>' + esc(rdv) + '</span>' +
      '<span class="job-step' + (j.appt && j.appt.status === 'termine' ? ' on' : '') + '"><small>Intervention</small>' + (j.appt && j.appt.status === 'termine' ? 'Faite' : 'À faire') + '</span>' +
      '<span class="job-step' + (j.inv ? ' on' : '') + '"><small>Facture</small>' + (j.inv ? (j.inv.number ? esc(j.inv.number) : 'Brouillon') : '—') + '</span>' +
      '<span class="job-step' + (isPaid ? ' on' : '') + '"><small>Paiement</small>' + (j.pays.length ? esc(fmtMoney2(j.received) + ' · ' + PAY_METHODS[j.pays[0].method].toLowerCase()) : isPaid ? 'Payé' : 'À payer') + '</span></div>' +
      '<div class="job-end"><span class="badge" style="--c:' + st.color + '">' + esc(st.label) + '</span>' + actions +
      (unpaidNoInvoice ? '<button class="link small" data-action="job-paid-noinv" data-job="' + j.key + '">Payé, facture plus tard</button>' : '') +
      (j.stage === 'paye_a_facturer' ? '<button class="link small" data-action="job-unpay" data-job="' + j.key + '">Annuler le paiement</button>' : '') +
      (j.inv ? '<button class="link small" data-action="open-invoice" data-id="' + j.inv.id + '">Voir la facture</button>' : '') + '</div></div>';
  }

  function viewJobs(params) {
    if (!S.isAdmin()) return pageHead('Chantiers') + empty('Réservé au gérant.');
    const f = params.get('s') || 'en_cours';
    const all = jobsList();
    const recentPaid = (j) => j.stage === 'paye' && daysSince(j.date || new Date().toISOString()) <= 31;
    const list = all.filter((j) => (f === 'en_cours' ? (j.stage !== 'paye' && j.stage !== 'paye_a_facturer') || recentPaid(j) : f === 'tous' ? true : j.stage === f))
      .sort((a, b) => Object.keys(JOB_STAGES).indexOf(a.stage) - Object.keys(JOB_STAGES).indexOf(b.stage) || String(a.date).localeCompare(String(b.date)));
    const sum = (st) => all.filter((j) => j.stage === st).reduce((s, j) => s + j.amount, 0);
    const count = (st) => all.filter((j) => j.stage === st).length;
    const month = ymd(new Date()).slice(0, 7);
    const paidMonth = all.filter((j) => j.stage === 'paye' && ((j.inv && String(j.inv.paid_at || '').startsWith(month)) || (!j.inv && String(j.date).startsWith(month)))).reduce((s, j) => s + j.amount, 0) +
      all.filter((j) => j.stage === 'paye_a_facturer' && payDate(j).startsWith(month)).reduce((s, j) => s + j.received, 0);

    let html = pageHead('Chantiers', 'Du devis signé au paiement');
    html += '<div class="kpis">' +
      kpi('À planifier', count('a_planifier'), '#/chantiers?s=a_planifier', fmtMoney(sum('a_planifier'))) +
      kpi('À facturer', count('a_facturer'), '#/chantiers?s=a_facturer', fmtMoney(sum('a_facturer'))) +
      kpi('À encaisser', fmtMoney(sum('a_payer')), '#/chantiers?s=a_payer', count('a_payer') + ' facture(s)') +
      kpi('Payé ce mois', fmtMoney(paidMonth), '#/chantiers?s=paye') + '</div>';
    html += '<div class="chips" style="margin-bottom:12px">' + [['en_cours', 'En cours'], ...Object.entries(JOB_STAGES).map(([k, v]) => [k, v.label]), ['tous', 'Tous']]
      .map(([k, l]) => '<a class="chip' + (f === k ? ' on' : '') + '" href="#/chantiers?s=' + k + '">' + esc(l) + (JOB_STAGES[k] ? ' <b>' + count(k) + '</b>' : '') + '</a>').join('') + '</div>';
    // Chantiers encaissés dont la facture reste à faire : total et détail par mois
    const toBill = all.filter((j) => j.stage === 'paye_a_facturer').sort((a, b) => payDate(a).localeCompare(payDate(b)));
    if (toBill.length && (f === 'en_cours' || f === 'paye_a_facturer')) {
      const byMonth = {};
      toBill.forEach((j) => { const k = monthKey(payDate(j)), r = byMonth[k] = byMonth[k] || { n: 0, eur: 0 }; r.n++; r.eur += j.received; });
      html += '<section class="card" style="margin-bottom:14px"><header class="card-head"><h3>Payé — facture à faire</h3><button class="btn btn-primary btn-sm" data-action="job-invoice" data-job="' + toBill[0].key + '">Faire ' + (toBill.length > 1 ? 'les factures' : 'la facture') + '</button></header>' +
        '<div class="infos">' + Object.entries(byMonth).map(([k, r]) => '<div class="info"><span>' + esc(monthLabel(k)) + '</span><b>' + r.n + ' chantier' + (r.n > 1 ? 's' : '') + ' · ' + esc(fmtMoney2(r.eur)) + '</b></div>').join('') +
        '<div class="info"><span>Total</span><b>' + toBill.length + ' chantier' + (toBill.length > 1 ? 's' : '') + ' · ' + esc(fmtMoney2(toBill.reduce((s, j) => s + j.received, 0))) + '</b></div></div></section>';
    }
    html += '<section class="card flush"><div class="jobs">' + (list.length ? list.map(jobRow).join('') : empty('Aucun chantier dans cette catégorie. Les devis acceptés ou signés apparaissent ici automatiquement.')) + '</div></section>';
    return html;
  }

  // Intervention faite depuis l'onglet Chantiers (même effet que « Terminer l'intervention » sur le rendez-vous)
  async function finishAppointment(a) {
    const c = client(a.client_id);
    await S.update('appointments', a.id, { status: 'termine' });
    if (c) {
      await logActivity(c.id, 'visite', APPT_TYPES[a.type] + ' terminé(e)');
      if (SERVICE_TYPES.includes(a.type)) await S.update('clients', c.id, { last_service_date: ymd(new Date(a.start_at)) });
      if ((SERVICE_TYPES.includes(a.type) || a.type === 'sav') && !isDone(client(c.id))) await setClientStatus(client(c.id), 'client', 'intervention réalisée');
    }
    calPush(S.data.appointments.find((x) => x.id === a.id));
  }

  // ================================================================ paiements
  function qrSvg(text) {
    if (!window.qrcode) return '<p class="muted small">QR code indisponible (connexion internet nécessaire).</p>';
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  }

  // QR code « virement SEPA » (norme EPC) : lisible par certaines applications bancaires.
  function epcPayload(bank, p) {
    return ['BCD', '002', '1', 'SCT', (bank.bic || '').replace(/\s/g, ''), (bank.holder || '').slice(0, 70),
      bank.iban.replace(/\s/g, '').toUpperCase(), 'EUR' + Number(p.amount).toFixed(2), '', '', (p.reference + ' ' + p.description).slice(0, 140)].join('\n');
  }

  function ibanValid(iban) {
    const s = String(iban || '').replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    const digits = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
    let mod = 0;
    for (const d of digits) mod = (mod * 10 + Number(d)) % 97;
    return mod === 1;
  }

  const newReference = () => 'AD-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  const paidTotal = (clientId) => S.data.payments.filter((p) => p.client_id === clientId && p.status === 'paye').reduce((s, p) => s + Number(p.amount), 0);

  // Montant proposé : devis accepté du client, moins ce qui est déjà payé (le technicien ne voit pas les devis).
  function suggestedAmount(c) {
    const q = S.data.quotes.filter((x) => x.client_id === c.id && x.status === 'accepte' && x.amount).sort((a, b) => String(b.sent_date).localeCompare(String(a.sent_date)))[0];
    if (!q) return null;
    const rest = toEur(q, q.amount) - paidTotal(c.id);
    return rest > 0 ? Math.round(rest * 100) / 100 : null;
  }

  function collectPayment(c, appt) {
    const methods = S.isAdmin() ? { carte: 'Carte bancaire (QR code / lien)', virement: 'Virement bancaire', cheque: 'Chèque reçu', especes: 'Espèces reçues' }
      : { carte: 'Carte bancaire (QR code / lien)', virement: 'Virement bancaire' };
    openForm({
      title: 'Encaisser — ' + c.name,
      fields: [
        { name: 'amount', label: 'Montant TTC (€)', type: 'number', step: '0.01', required: true, inputmode: 'decimal', half: true },
        { name: 'method', label: 'Moyen de paiement', type: 'select', options: methods, half: true },
        { name: 'description', label: 'Libellé (visible par le client)', required: true }
      ],
      values: { amount: (appt && appt.amount_due) || suggestedAmount(c), method: 'carte', description: (appt ? APPT_TYPES[appt.type] : 'Intervention') + ' — ' + c.name },
      submitLabel: 'Continuer',
      onSubmit: async (v) => {
        if (!(v.amount > 0)) throw new Error('Montant invalide.');
        let p = await S.insert('payments', {
          client_id: c.id, appointment_id: appt ? appt.id : null, amount: Math.round(v.amount * 100) / 100, description: v.description,
          method: v.method, status: 'en_attente', reference: newReference(), created_by: S.user.id
        });
        if (v.method === 'cheque' || v.method === 'especes') {
          p = await markPaid(p, v.method);
        } else {
          await logActivity(c.id, 'note', 'Demande de paiement (' + PAY_METHODS[v.method] + ') : ' + fmtMoney2(p.amount) + ' — réf. ' + p.reference);
          if (v.method === 'carte') p = await S.createCardLink(p.id);
        }
        return p;
      },
      after: (p) => { if (p && p.status === 'en_attente') paymentSheet(p); else toast('Paiement enregistré'); }
    });
  }

  async function markPaid(p, method) {
    const row = await S.update('payments', p.id, { status: 'paye', method, paid_at: new Date().toISOString() });
    await logActivity(p.client_id, 'note', 'Paiement reçu (' + PAY_METHODS[method].toLowerCase() + ') : ' + fmtMoney2(p.amount) + ' — ' + p.description);
    return row;
  }

  let pollTimer = null;
  function paymentSheet(p) {
    clearInterval(pollTimer);
    const c = client(p.client_id) || { name: 'Client', country: 'FR' };
    const bank = S.data.settings.bank || {};
    const head = '<div class="pay-head"><span class="pay-amount">' + esc(fmtMoney2(p.amount)) + '</span><span class="muted">' + esc(p.description) + '</span>' +
      '<span class="small muted">Réf. ' + esc(p.reference) + ' · ' + esc(PAY_METHODS[p.method]) + ' · ' + badge(PAY_STATUS, p.status) + '</span></div>';
    let body = head;
    const tpls = templates();

    if (p.status === 'paye') {
      body += '<div class="pay-done">✓ Payé le ' + esc(fmt(p.paid_at, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })) + '</div>';
    } else if (p.status === 'annule') {
      body += empty('Ce paiement a été annulé.');
    } else if (p.method === 'carte') {
      const expired = p.created_at && Date.now() - new Date(p.created_at).getTime() > 22 * 3600000 && S.mode === 'supabase';
      if (!p.checkout_url || expired) {
        body += '<p class="muted">' + (expired ? 'Le lien de paiement a expiré (24 h).' : "Le lien de paiement n'a pas encore été créé.") + '</p>' +
          '<button class="btn btn-primary btn-lg" data-p="regen">Créer un nouveau lien</button>';
      } else {
        const sms = fillTemplate(tpls.paiement.text, { client: c, payment: p });
        body += '<div class="qr">' + qrSvg(p.checkout_url) + '</div>' +
          '<p class="center">Faites scanner ce QR code au client avec l\'appareil photo de son téléphone.<br><span class="muted small">Carte bancaire, Apple Pay ou Google Pay.</span></p>' +
          '<div class="pay-status" id="pay-status"><span class="dot"></span>En attente du paiement…</div>' +
          '<div class="pay-actions">' +
          (c.phone ? '<a class="btn btn-ghost" href="' + esc(smsUrl(c, sms)) + '" data-p="log-sms">' + icon('sms') + 'Envoyer par SMS</a>' : '') +
          (c.email ? '<button class="btn btn-ghost" data-p="email" data-kind="carte">' + icon('mail') + 'Par e-mail</button>' : '') +
          '<button class="btn btn-ghost" data-p="copy" data-text="' + esc(p.checkout_url) + '">' + icon('copy') + 'Copier le lien</button>' +
          '<a class="btn btn-ghost" href="' + esc(p.checkout_url) + '" target="_blank" rel="noopener">Ouvrir sur ce téléphone</a></div>' +
          (S.mode === 'demo' ? '<p class="muted small center">Démo : cliquez sur « Ouvrir sur ce téléphone » pour simuler le paiement du client.</p>' : '');
      }
    } else if (p.method === 'virement') {
      if (!bank.iban) {
        body += '<p class="error">Aucun IBAN enregistré. ' + (S.isAdmin() ? 'Renseignez-le dans Réglages → Coordonnées bancaires.' : 'Demandez au gérant de le renseigner.') + '</p>';
      } else {
        const sms = fillTemplate(tpls.virement.text, { client: c, payment: p });
        body += '<div class="infos bank"><div class="info"><span>Titulaire</span><b>' + esc(bank.holder) + '</b></div><div class="info"><span>IBAN</span><b>' + esc(bank.iban) + '</b></div>' +
          '<div class="info"><span>BIC</span><b>' + esc(bank.bic) + '</b></div><div class="info"><span>Référence</span><b>' + esc(p.reference) + '</b></div></div>' +
          '<div class="qr qr-sm">' + qrSvg(epcPayload(bank, p)) + '</div><p class="center muted small">QR code de virement : lisible par certaines applications bancaires.</p>' +
          '<div class="pay-actions">' +
          (c.phone ? '<a class="btn btn-ghost" href="' + esc(smsUrl(c, sms)) + '" data-p="log-sms">' + icon('sms') + 'Envoyer par SMS</a>' : '') +
          (c.email ? '<button class="btn btn-ghost" data-p="email" data-kind="virement">' + icon('mail') + 'Par e-mail</button>' : '') +
          '<button class="btn btn-ghost" data-p="copy" data-text="' + esc(sms) + '">' + icon('copy') + 'Copier</button></div>';
      }
    }

    if (S.isAdmin() && p.status === 'en_attente') {
      body += '<div class="pay-admin"><span class="muted small">Paiement reçu autrement ?</span>' +
        ['virement', 'cheque', 'especes', 'carte'].map((m) => '<button class="btn btn-ghost btn-sm" data-p="paid" data-m="' + m + '">' + esc(PAY_METHODS[m]) + ' reçu</button>').join('') +
        '<button class="btn btn-danger-ghost btn-sm" data-p="cancel">Annuler la demande</button></div>';
    }

    openSheet('Paiement', body, (root) => {
      root.dataset.payment = p.id;
      root.querySelectorAll('[data-p=copy]').forEach((b) => b.addEventListener('click', () => navigator.clipboard.writeText(b.dataset.text).then(() => toast('Copié'), () => toast('Copie impossible', true))));
      root.querySelectorAll('[data-p=log-sms]').forEach((a) => a.addEventListener('click', () => logActivity(p.client_id, 'sms', 'SMS de paiement envoyé (' + fmtMoney2(p.amount) + ')').catch(() => {})));
      root.querySelectorAll('[data-p=email]').forEach((b) => b.addEventListener('click', () => {
        const card = b.dataset.kind === 'carte';
        emailSheet(c, card ? {
          subject: 'Votre paiement — ' + company().name,
          text: 'Bonjour ' + c.name + ',\n\nVoici le lien sécurisé pour régler ' + fmtMoney2(p.amount) + ' (' + p.description + ') par carte bancaire :\n\n' + p.checkout_url +
            '\n\nLe lien est valable 24 heures.\n\nMerci pour votre confiance !' + emailSignature(),
          link: p.checkout_url, linkLabel: 'Payer ' + fmtMoney2(p.amount), logText: 'Lien de paiement envoyé par e-mail (' + fmtMoney2(p.amount) + ')'
        } : {
          subject: 'Règlement par virement — ' + company().name,
          text: 'Bonjour ' + c.name + ',\n\nPour régler ' + fmtMoney2(p.amount) + ' (' + p.description + ') par virement, voici nos coordonnées bancaires :\n\n' +
            'Titulaire : ' + bank.holder + '\nIBAN : ' + bank.iban + '\nBIC : ' + bank.bic + '\nRéférence à indiquer : ' + p.reference +
            '\n\nMerci pour votre confiance !' + emailSignature(),
          logText: 'Coordonnées de virement envoyées par e-mail (' + fmtMoney2(p.amount) + ')'
        });
      }));
      const regen = $('[data-p=regen]', root);
      if (regen) regen.addEventListener('click', async () => {
        regen.disabled = true;
        try { paymentSheet(await guard(() => S.createCardLink(p.id))); } catch (e) { regen.disabled = false; }
      });
      root.querySelectorAll('[data-p=paid]').forEach((b) => b.addEventListener('click', async () => {
        const row = await guard(() => markPaid(p, b.dataset.m));
        toast('Paiement enregistré'); render(); paymentSheet(row);
      }));
      const cancel = $('[data-p=cancel]', root);
      if (cancel) cancel.addEventListener('click', async () => {
        if (cancel.dataset.confirm !== '1') { cancel.dataset.confirm = '1'; cancel.textContent = "Confirmer l'annulation ?"; return; }
        await guard(() => S.update('payments', p.id, { status: 'annule' }));
        closeModal(); render();
      });
    });

    // Suivi en direct : dès que Stripe confirme le paiement, la fenêtre l'affiche.
    if (p.status === 'en_attente' && p.method === 'carte' && p.checkout_url) {
      pollTimer = setInterval(async () => {
        if (!modal.open || modal.dataset.payment !== p.id) { clearInterval(pollTimer); return; }
        try {
          const row = await S.refresh('payments', p.id);
          if (row.status === 'paye') {
            clearInterval(pollTimer);
            if (S.mode === 'supabase') await S.loadAll();
            render(); paymentSheet(row); toast('Paiement reçu !');
          }
        } catch (e) { /* réseau momentanément indisponible */ }
      }, 4000);
    }
  }

  function paymentsList(list) {
    return '<div class="list">' + list.map((p) =>
      '<button class="row" data-action="open-payment" data-id="' + p.id + '"><div class="row-main"><div class="row-title">' + esc(fmtMoney2(p.amount)) + ' · ' + esc(PAY_METHODS[p.method]) + '</div>' +
      '<div class="row-sub">' + esc(p.description) + ' · ' + esc(p.status === 'paye' ? 'payé ' + relTime(p.paid_at) : 'demandé ' + relTime(p.created_at)) + '</div></div>' + badge(PAY_STATUS, p.status) + '</button>').join('') + '</div>';
  }

  // Page de paiement simulée (mode démo uniquement) : imite ce que le client voit sur Stripe.
  function viewDemoCheckout(id) {
    const p = S.data.payments.find((x) => x.id === id);
    if (!p) return empty('Paiement introuvable.');
    const done = p.status === 'paye';
    return '<div class="demo-checkout"><div class="dc-card"><p class="muted small">Démo — page de paiement que verra le client</p>' +
      '<h2>' + esc(company().name) + '</h2><p>' + esc(p.description) + '</p><div class="pay-amount">' + esc(fmtMoney2(p.amount)) + '</div>' +
      (done ? '<div class="pay-done">✓ Paiement accepté</div><a class="btn btn-ghost" href="#/">Retour au CRM</a>'
        : '<div class="dc-fake"><span>Numéro de carte</span><b>4242 4242 4242 4242</b><span>Expiration / CVC</span><b>12/30 · 123</b></div>' +
          '<button class="btn btn-primary btn-lg" data-action="demo-pay" data-id="' + p.id + '">Payer ' + esc(fmtMoney2(p.amount)) + '</button>') +
      '</div></div>';
  }

  // ================================================================ composants
  function contactButtons(c, ctx) {
    const b = [];
    if (c.phone) {
      b.push('<a class="action" href="tel:' + esc(intlPhone(c.phone, c.country)) + '" data-log="appel" data-client="' + c.id + '">' + icon('phone') + '<span>Appeler</span></a>');
      b.push('<button class="action" data-action="sms" data-client="' + c.id + '"' + (ctx && ctx.appt ? ' data-appt="' + ctx.appt.id + '"' : '') + '>' + icon('sms') + '<span>SMS</span></button>');
    }
    if (c.email) b.push('<button class="action" data-action="email" data-client="' + c.id + '"' + (ctx && ctx.appt ? ' data-appt="' + ctx.appt.id + '"' : '') + '>' + icon('mail') + '<span>E-mail</span></button>');
    if (c.address || c.city) {
      b.push('<a class="action" href="' + esc(mapsUrl(c)) + '" target="_blank" rel="noopener">' + icon('nav') + '<span>Maps</span></a>');
      b.push('<a class="action" href="' + esc(wazeUrl(c)) + '" target="_blank" rel="noopener">' + icon('pin') + '<span>Waze</span></a>');
    }
    return b.length ? '<div class="actions">' + b.join('') + '</div>' : '';
  }

  function apptRow(a, opts) {
    const c = client(a.client_id) || { name: 'Client inconnu' };
    const tech = profile(a.technician_id);
    const showDate = opts && opts.showDate;
    const days = apptDays(a), nth = opts && opts.day ? days.indexOf(opts.day) + 1 : 0;
    const span = days.length < 2 ? '' : (nth ? 'Jour ' + nth + '/' + days.length : days.length + ' jours') + ' · ';
    return '<a class="appt' + (a.status === 'annule' ? ' appt-cancel' : '') + '" href="#/rdv/' + a.id + '" style="--tc:' + (tech ? tech.color : '#5a6472') + '">' +
      '<div class="appt-time">' + (showDate ? '<b>' + esc(fmt(a.start_at, { day: 'numeric', month: 'short' })) + '</b>' : '') + esc(fmtTime(a.start_at)) + '</div>' +
      '<div class="appt-main"><div class="appt-title">' + esc(c.name) + '</div>' +
      '<div class="appt-sub">' + (span ? '<b>' + span + '</b>' : '') + esc(APPT_TYPES[a.type]) + (c.city ? ' · ' + esc(c.city) : '') + (S.isAdmin() && tech ? ' · ' + esc(tech.full_name) : '') + '</div></div>' +
      badge(APPT_STATUS, a.status) + '</a>';
  }

  // Actions de suivi d'un prospect, enregistrées en un clic depuis sa fiche.
  const FOLLOW_UPS = [
    ['joint', 'Joint au téléphone'],
    ['vocal', 'Message vocal laissé'],
    ['sans_reponse', 'Pas de réponse'],
    ['email', 'E-mail envoyé'],
    ['sms', 'SMS envoyé']
  ];
  const FOLLOW_UP_TYPES = FOLLOW_UPS.map((f) => f[0]).concat(['appel']);

  // Dernière action de suivi (appel, message, e-mail…) de chaque client, pour la liste et le pipeline.
  function lastFollowUps() {
    const map = {};
    S.data.activities.forEach((a) => {
      if (!FOLLOW_UP_TYPES.includes(a.type)) return;
      if (!map[a.client_id] || a.created_at > map[a.client_id].created_at) map[a.client_id] = a;
    });
    return map;
  }
  const followUpText = (a) => (a ? (ACT_TYPES[a.type] || ACT_TYPES.note).label + ' ' + relTime(a.created_at) : '');

  function clientRow(c, last) {
    const sub = [c.city, c.phone].filter(Boolean).join(' · ');
    const action = last === undefined ? lastFollowUps()[c.id] : (last && ACT_TYPES[last.type] ? last : null);
    const never = !action && ['nouveau', 'contacte'].includes(c.status);
    return '<a class="row" href="#/clients/' + c.id + '"><div class="avatar" style="--c:' + STATUS[c.status].color + '">' + esc(c.name.trim().charAt(0).toUpperCase()) + '</div>' +
      '<div class="row-main"><div class="row-title">' + esc(c.name) + '</div><div class="row-sub">' + esc(sub) +
      (action ? (sub ? ' · ' : '') + '<span class="last-act" style="--c:' + ACT_TYPES[action.type].color + '">' + esc(followUpText(action)) + '</span>' : '') +
      (never ? (sub ? ' · ' : '') + '<span class="last-act" style="--c:#b3261e">Jamais contacté</span>' : '') + '</div></div>' +
      badge(STATUS, c.status) + '</a>';
  }

  const empty = (text) => '<p class="empty">' + esc(text) + '</p>';
  const card = (title, body, action) => '<section class="card"><header class="card-head"><h3>' + title + '</h3>' + (action || '') + '</header>' + body + '</section>';
  const pageHead = (title, sub, actions, back) =>
    '<header class="page-head">' + (back ? '<a class="icon-btn back" href="' + back + '" aria-label="Retour">' + icon('back') + '</a>' : '') +
    '<div class="page-title"><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (actions || '') + '</header>';

  // ================================================================ vues
  function viewDashboard() {
    const now = new Date();
    const today = S.data.appointments.filter((a) => apptDays(a).includes(ymd(now)) && a.status !== 'annule').sort(byHour);
    const upcoming = S.data.appointments.filter((a) => new Date(a.start_at) > now && !sameDay(new Date(a.start_at), now) && a.status !== 'annule')
      .sort((a, b) => a.start_at.localeCompare(b.start_at)).slice(0, 6);
    const hello = 'Bonjour ' + esc(S.user.full_name.replace(/\s*\(.*\)$/, ''));
    const date = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

    let html = pageHead(hello, date.charAt(0).toUpperCase() + date.slice(1));

    if (S.isAdmin()) {
      const prospects = S.data.clients.filter((c) => c.status === 'nouveau' || c.status === 'contacte');
      const pending = S.data.quotes.filter((q) => q.status === 'envoye');
      const decided = S.data.quotes.filter((q) => q.status !== 'envoye');
      const won = decided.filter((q) => q.status === 'accepte');
      const weekStart = startOfWeek(now), weekEnd = addDays(weekStart, 7);
      const week = S.data.appointments.filter((a) => apptTouches(a, weekStart, weekEnd) && a.status !== 'annule');
      html += '<div class="kpis">' +
        kpi('Prospects actifs', prospects.length, '#/pipeline') +
        kpi('Devis en attente', pending.length, '#/pipeline', fmtMoney(pending.reduce((s, q) => s + toEur(q, q.amount), 0))) +
        kpi('Taux de signature', decided.length ? Math.round((won.length / decided.length) * 100) + ' %' : '—', '#/pipeline', won.length + ' / ' + decided.length + ' devis') +
        kpi('RDV cette semaine', week.length, '#/agenda') + '</div>';
    }

    html += '<div class="grid-2">';
    html += card("Aujourd'hui", today.length ? '<div class="list">' + today.map((a) => apptRow(a, { day: ymd(now) })).join('') + '</div>' : empty('Aucun rendez-vous aujourd\'hui.'),
      S.isAdmin() ? '<button class="btn btn-ghost btn-sm" data-action="new-appt">' + icon('plus') + 'RDV</button>' : '');

    // Rappels programmés pour aujourd'hui ou en retard
    const lasts = lastFollowUps();
    const due = S.data.clients.filter((c) => c.next_action_at && c.next_action_at <= todayYmd() && !['perdu', 'indesirable'].includes(c.status))
      .sort((a, b) => a.next_action_at.localeCompare(b.next_action_at));
    html += card('À rappeler' + (due.length ? ' <span class="count">' + due.length + '</span>' : ''), due.length ? '<div class="list">' + due.map((c) => {
      const r = reminderLabel(c.next_action_at), last = lasts[c.id];
      return '<div class="row"><a class="row-main" href="#/clients/' + c.id + '"><div class="row-title">' + esc(c.name) + '</div>' +
        '<div class="row-sub"><span class="' + (r.late ? 'warn' : '') + '">' + esc(r.text.charAt(0).toUpperCase() + r.text.slice(1)) + '</span>' +
        (c.next_action_note ? ' · ' + esc(c.next_action_note) : '') + (last ? ' · ' + esc(followUpText(last)) : '') + '</div></a>' +
        (c.phone ? '<a class="btn btn-ghost btn-sm" href="tel:' + esc(intlPhone(c.phone, c.country)) + '" data-log="appel" data-client="' + c.id + '">' + icon('phone') + 'Appeler</a>' : '') + '</div>';
    }).join('') + '</div>' : empty('Aucun rappel prévu aujourd\'hui.'));

    // Prospects contactés restés sans réponse depuis plus de 3 jours (et sans rappel programmé)
    const silent = S.data.clients.filter((c) => c.status === 'contacte' && !c.next_action_at && lasts[c.id] && daysSince(lasts[c.id].created_at) >= 3)
      .sort((a, b) => lasts[a.id].created_at.localeCompare(lasts[b.id].created_at));
    if (silent.length) {
      html += card('Prospects sans réponse <span class="count">' + silent.length + '</span>', '<div class="list">' + silent.map((c) =>
        '<div class="row"><a class="row-main" href="#/clients/' + c.id + '"><div class="row-title">' + esc(c.name) + '</div>' +
        '<div class="row-sub">' + esc(followUpText(lasts[c.id])) + (c.city ? ' · ' + esc(c.city) : '') + '</div></a>' +
        '<button class="btn btn-ghost btn-sm" data-action="sms-relance" data-client="' + c.id + '">' + icon('sms') + 'Relancer</button></div>').join('') + '</div>' +
        '<p class="muted small pad">Contactés il y a plus de 3 jours, sans réponse ni rappel programmé.</p>');
    }

    html += card('Prochains rendez-vous', upcoming.length ? '<div class="list">' + upcoming.map((a) => apptRow(a, { showDate: true })).join('') + '</div>' : empty('Rien de prévu pour le moment.'),
      '<a class="link" href="#/agenda">Agenda</a>');

    if (S.isAdmin()) {
      const toFollow = S.data.quotes.filter((q) => q.status === 'envoye' && q.sent_date && daysSince(q.sent_date) >= 7)
        .sort((a, b) => a.sent_date.localeCompare(b.sent_date));
      html += card('Devis à relancer', toFollow.length ? '<div class="list">' + toFollow.map((q) => {
        const c = client(q.client_id);
        return '<div class="row"><a class="row-main" href="#/clients/' + c.id + '"><div class="row-title">' + esc(c.name) + '</div>' +
          '<div class="row-sub">' + esc(q.reference || 'Devis') + ' · ' + esc(fmtQuote(q)) + ' · envoyé ' + relTime(q.sent_date) + '</div></a>' +
          '<button class="btn btn-ghost btn-sm" data-action="sms-quote" data-quote="' + q.id + '">' + icon('sms') + 'Relancer</button></div>';
      }).join('') + '</div>' : empty('Aucun devis en attente depuis plus de 7 jours.'));

      const soon = addDays(now, 45);
      const services = S.data.clients.map((c) => ({ c, d: nextService(c) })).filter((x) => x.d && x.d <= soon && isClient(x.c))
        .filter((x) => !S.data.appointments.some((a) => a.client_id === x.c.id && new Date(a.start_at) > now && a.status !== 'annule'))
        .sort((a, b) => a.d - b.d);
      html += card('Entretiens à prévoir', services.length ? '<div class="list">' + services.map((x) =>
        '<div class="row"><a class="row-main" href="#/clients/' + x.c.id + '"><div class="row-title">' + esc(x.c.name) + '</div>' +
        '<div class="row-sub">Dernier passage : ' + fmtDate(x.c.last_service_date) + ' · ' + (x.d < now ? '<b class="warn">en retard</b>' : 'prévu ' + fmtDate(ymd(x.d))) + '</div></a>' +
        '<button class="btn btn-ghost btn-sm" data-action="sms-service" data-client="' + x.c.id + '">' + icon('sms') + 'Proposer</button></div>').join('') + '</div>'
        : empty('Aucun entretien à prévoir dans les 45 prochains jours.'));

      const due = S.data.payments.filter((p) => p.status === 'en_attente').sort((a, b) => a.created_at.localeCompare(b.created_at));
      const doneNoPay = S.data.appointments.filter((a) => a.status === 'termine' && daysSince(a.start_at) <= 60 && !S.data.payments.some((p) => p.appointment_id === a.id && p.status !== 'annule'));
      html += card('À encaisser' + (due.length ? ' <span class="muted small">· ' + esc(fmtMoney2(due.reduce((s, p) => s + Number(p.amount), 0))) + '</span>' : ''),
        (due.length ? paymentsList(due) : '') +
        (doneNoPay.length ? '<p class="muted small pad">Interventions terminées sans paiement enregistré :</p><div class="list">' + doneNoPay.map((a) => apptRow(a, { showDate: true })).join('') + '</div>' : '') +
        (!due.length && !doneNoPay.length ? empty('Tout est encaissé.') : ''));

      const unpaid = S.data.invoices.filter((x) => x.status === 'emise' && x.kind === 'facture').sort((a, b) => String(a.issue_date).localeCompare(String(b.issue_date)));
      if (unpaid.length) html += card('Factures à encaisser <span class="count">' + unpaid.length + '</span>', invoiceRows(unpaid), '<a class="link" href="#/factures?s=impayees">Toutes</a>');

      const recent = S.data.clients.filter((c) => c.status === 'nouveau').sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
      html += card('Nouveaux prospects', recent.length ? '<div class="list">' + recent.map((c) => clientRow(c)).join('') + '</div>' : empty('Aucun nouveau prospect.'),
        '<button class="btn btn-ghost btn-sm" data-action="new-client">' + icon('plus') + 'Prospect</button>');
    }
    html += '</div>';
    return html;
  }

  const kpi = (label, value, href, sub) => '<a class="kpi" href="' + href + '"><span class="kpi-label">' + esc(label) + '</span><span class="kpi-value">' + esc(value) + '</span>' + (sub ? '<span class="kpi-sub">' + esc(sub) + '</span>' : '') + '</a>';

  // ---------------------------------------------------------------- statistiques du site (suivi « maison », voir supabase/site-stats.sql)
  const SECTION_ORDER = ['boues', 'desembouage', 'process', 'societe', 'avis', 'contact'];
  const SECTION_LABELS = { boues: 'Les boues', desembouage: 'Le désembouage', process: 'Notre méthode', societe: 'La société', avis: 'Avis clients', contact: 'Contact' };
  const CLICK_LABELS = {
    devis_hero: 'Bouton « Demander un devis » (haut de page)', devis_banner: 'Bouton « Devis gratuit » (bandeau)', nav_contact: 'Menu « Contact »',
    comprendre_hero: 'Bouton « Comprendre le désembouage »', avis_google: 'Bouton « Voir nos avis Google »',
    tel_portable: 'Téléphone portable', tel_fixe: 'Téléphone fixe', email: 'E-mail'
  };
  const SOURCE_LABELS = { direct: 'Accès direct', google: 'Google (recherche, Maps)', 'fiche-google': 'Fiche Google', 'autre-moteur': 'Autres moteurs de recherche' };
  const DEVICE_LABELS = { mobile: 'Téléphone', desktop: 'Ordinateur' };

  function viewSite(params) {
    const days = [7, 30, 90].includes(Number(params.get('d'))) ? Number(params.get('d')) : 30;
    const chips = [7, 30, 90].map((d) => '<a class="chip' + (d === days ? ' on' : '') + '" href="#/site?d=' + d + '">' + d + ' jours</a>').join('');
    return pageHead('Site web', 'Visites, clics et demandes de alpes-desembouage.fr') +
      '<div class="chips site-period">' + chips + '</div>' +
      '<div id="site-stats" data-days="' + days + '">' + empty('Chargement des statistiques…') + '</div>';
  }

  async function loadSiteStats(box) {
    try {
      const st = await S.siteStats(Number(box.dataset.days));
      if (document.body.contains(box)) box.innerHTML = siteStatsHtml(st);
    } catch (e) {
      if (!document.body.contains(box)) return;
      const missing = /site_stats|schema cache|does not exist/i.test(e.message);
      box.innerHTML = '<section class="card"><p class="pad">' + (missing
        ? 'Les statistiques ne sont pas encore activées : lancez une fois le fichier <b>supabase/site-stats.sql</b> dans Supabase (SQL Editor → New query → Run).'
        : 'Impossible de charger les statistiques (' + esc(e.message) + ').') + '</p></section>';
    }
  }

  function trendText(cur, prev) {
    if (!prev) return '';
    const p = Math.round(((cur - prev) / prev) * 100);
    return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + ' % sur la période précédente';
  }

  const siteKpi = (label, value, sub) => '<div class="kpi"><span class="kpi-label">' + esc(label) + '</span><span class="kpi-value">' + esc(value == null ? 0 : value) + '</span>' + (sub ? '<span class="kpi-sub">' + esc(sub) + '</span>' : '') + '</div>';

  // Barres horizontales : base = valeur qui représente 100 % de la barre.
  function barRows(rows, base, withPct) {
    if (!rows.length) return empty('Pas encore de données.');
    return '<div class="bars">' + rows.map(([label, n]) => {
      const pct = base ? Math.min(100, Math.round((n / base) * 100)) : 0;
      return '<div class="bar-row"><span class="bar-label">' + esc(label) + '</span><span class="bar-track"><span class="bar-fill" style="width:' + pct + '%"></span></span>' +
        '<b class="bar-n">' + n + (withPct ? ' <small>' + pct + ' %</small>' : '') + '</b></div>';
    }).join('') + '</div>';
  }

  function dailyChart(daily) {
    if (!daily.length) return empty('Pas encore de données.');
    const n = daily.length, W = 600, H = 150, gap = n > 45 ? 1 : 3;
    const max = Math.max(1, ...daily.map((d) => d.visits));
    const bw = W / n;
    const bars = daily.map((d, i) => {
      const h = Math.round((d.visits / max) * (H - 6));
      const tip = fmtDate(d.day) + ' : ' + d.visits + ' visite' + (d.visits > 1 ? 's' : '') + (d.forms ? ', ' + d.forms + ' demande' + (d.forms > 1 ? 's' : '') : '');
      return '<rect x="' + (i * bw + gap / 2).toFixed(1) + '" y="' + (H - h) + '" width="' + Math.max(1, bw - gap).toFixed(1) + '" height="' + h + '" rx="2" fill="' + (d.forms ? '#f0752c' : '#1c74c4') + '"><title>' + esc(tip) + '</title></rect>';
    }).join('');
    return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Visites par jour">' + bars + '</svg>' +
      '<div class="chart-axis"><span>' + esc(fmtDate(daily[0].day)) + '</span><span>' + esc(fmtDate(daily[n - 1].day)) + '</span></div></div>';
  }

  function siteStatsHtml(st) {
    const t = st.totals || {};
    const named = (list, names) => (list || []).map((r) => [names[r.label] || r.label || '—', Number(r.n)]);
    const sectionN = {};
    (st.sections || []).forEach((r) => { sectionN[r.label] = Number(r.n); });
    const funnel = SECTION_ORDER.map((k) => [SECTION_LABELS[k], sectionN[k] || 0])
      .concat([['Formulaire commencé', t.form_starts || 0], ['Demande envoyée', t.form_submits || 0]]);
    const clicks = named(st.clicks, CLICK_LABELS);
    const sources = named(st.sources, SOURCE_LABELS);
    const devices = named(st.devices, DEVICE_LABELS);
    const devTotal = devices.reduce((s, d) => s + d[1], 0);
    const conv = t.visits ? (Math.round((t.form_submits / t.visits) * 1000) / 10).toString().replace('.', ',') + ' % des visites' : '';

    let html = st.demo ? '<p class="muted small pad">Données d’exemple (mode démo) : les vraies statistiques apparaissent une fois le CRM relié à Supabase.</p>' : '';
    html += '<div class="kpis">' +
      siteKpi('Visites', t.visits, trendText(t.visits, t.visits_prev)) +
      siteKpi('Appels (clics sur le téléphone)', t.calls, trendText(t.calls, t.calls_prev)) +
      siteKpi('Clics « Devis »', t.quote_clicks, trendText(t.quote_clicks, t.quote_clicks_prev)) +
      siteKpi('Demandes envoyées', t.form_submits, conv) + '</div>';

    html += '<div class="grid-2">';
    html += '<div class="span-2">' + card('Visites par jour', dailyChart(st.daily || []) + '<p class="muted small pad">Barres orange : jours avec au moins une demande reçue.</p>') + '</div>';
    html += card('Parcours des visiteurs', barRows(funnel, t.visits, true) + '<p class="muted small pad">Part des visites qui sont allées jusqu’à chaque étape.</p>');
    html += card('Clics sur les boutons', barRows(clicks, Math.max(1, ...clicks.map((c) => c[1]))));
    html += card('D’où viennent les visiteurs', barRows(sources, t.visits, true) +
      (devTotal ? '<p class="muted small pad">' + devices.map((d) => esc(d[0]) + ' ' + Math.round((d[1] / devTotal) * 100) + ' %').join(' · ') + '</p>' : ''));
    const leadSources = named(st.lead_sources, SOURCE_LABELS);
    html += card('Prospects du formulaire', leadSources.length
      ? barRows(leadSources, Math.max(1, ...leadSources.map((c) => c[1]))) + '<p class="muted small pad">Origine des prospects dont le parcours est connu. Le détail est sur chaque fiche client.</p>'
      : empty('Aucun prospect avec un parcours connu sur cette période (il faut que le visiteur ait accepté les cookies).'));
    html += '</div>';

    html += '<p class="muted small pad">' + (t.identified || 0) + ' visites sur ' + (t.visits || 0) + ' viennent de visiteurs ayant accepté les cookies : seules celles-là peuvent être rattachées à une fiche prospect. ' +
      'Pour ne pas compter vos propres visites, ouvrez une fois le site avec <b>?notrack=1</b> à la fin de l’adresse, sur chaque appareil. ' +
      'Astuce : ajoutez <b>?utm_source=fiche-google</b> au lien du site dans votre fiche Google Business pour la distinguer de la recherche.</p>';
    return html;
  }

  // Parcours d'un prospect avant sa demande (fiche client).
  function visitTimeline(events) {
    const COLORS = { visit: '#1c74c4', section: '#5a6472', click: '#f0752c', form_start: '#0e8a8a', form_submit: '#0e8a8a', video_play: '#7c5cc4' };
    const describe = (e) => {
      if (e.type === 'visit') return ['Arrivée sur le site', (SOURCE_LABELS[e.source] || e.source) + ' · ' + (e.device === 'mobile' ? 'sur téléphone' : 'sur ordinateur')];
      if (e.type === 'section') return ['A consulté « ' + (SECTION_LABELS[e.label] || e.label) + ' »', ''];
      if (e.type === 'click') return ['A cliqué : ' + (CLICK_LABELS[e.label] || e.label), ''];
      if (e.type === 'form_start') return ['A commencé le formulaire', ''];
      if (e.type === 'form_submit') return ['A envoyé sa demande', ''];
      if (e.type === 'video_play') return ['A lancé la vidéo', ''];
      return [e.type, ''];
    };
    return '<ol class="timeline">' + events.map((e) => {
      const [title, subtitle] = describe(e);
      return '<li style="--c:' + (COLORS[e.type] || '#5a6472') + '"><div class="tl-head"><b>' + esc(title) + '</b><span>' + esc(fmt(e.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span></div>' +
        (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</li>';
    }).join('') + '</ol>';
  }

  async function loadClientVisits(box) {
    try {
      const events = await S.clientVisits(box.dataset.client);
      if (!events.length || !document.body.contains(box)) return;
      box.innerHTML = card('Parcours sur le site', visitTimeline(events));
      box.hidden = false;
    } catch (e) { /* statistiques pas encore activées ou accès refusé : on n'affiche simplement rien */ }
  }

  function viewAgenda(params) {
    const start = params.get('w') ? startOfWeek(parseYmd(params.get('w'))) : startOfWeek(new Date());
    const techFilter = params.get('t') || '';
    const end = addDays(start, 7);
    const list = S.data.appointments.filter((a) => apptTouches(a, start, end) && (!techFilter || a.technician_id === techFilter)).sort((a, b) => a.start_at.localeCompare(b.start_at));
    const label = start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' – ' + addDays(start, 6).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
    const q = (w, t) => '#/agenda?w=' + ymd(w) + (t ? '&t=' + t : '');

    let html = pageHead('Agenda', label, S.isAdmin() ? '<button class="btn btn-primary" data-action="new-appt">' + icon('plus') + '<span class="hide-sm">Nouveau RDV</span></button>' : '');
    html += '<div class="toolbar"><div class="seg">' +
      '<a class="icon-btn" href="' + q(addDays(start, -7), techFilter) + '" aria-label="Semaine précédente">' + icon('chevL') + '</a>' +
      '<a class="btn btn-ghost btn-sm" href="' + q(new Date(), techFilter) + '">Cette semaine</a>' +
      '<a class="icon-btn" href="' + q(addDays(start, 7), techFilter) + '" aria-label="Semaine suivante">' + icon('chevR') + '</a></div>';
    if (S.isAdmin() && technicians().length > 1) {
      html += '<select class="select-sm" data-action="agenda-tech" data-week="' + ymd(start) + '"><option value="">Toute l\'équipe</option>' +
        technicians().map((p) => '<option value="' + p.id + '"' + (techFilter === p.id ? ' selected' : '') + '>' + esc(p.full_name) + '</option>').join('') + '</select>';
    }
    html += '</div>';
    // Rendez-vous notés sur l'iPhone (calendrier « CRM Alpes Désembouage ») pas encore reliés à un client
    const ext = calMine() ? Object.values(calExternal).filter((ev) => { const d = new Date(ev.start); return d >= start && d < end; }) : [];
    if (calMine()) html += '<p class="cal-sync muted small">' + icon('calendar') + ' Synchronisé avec le calendrier iPhone (vos rendez-vous perso apparaissent en gris, visibles par vous seul) <button class="link" data-action="cal-refresh">Actualiser</button></p>';
    if (!list.length && !ext.length && new Date(ymd(addDays(start, 6)) + 'T23:59') < new Date()) return html + '<section class="card">' + empty('Aucun rendez-vous cette semaine-là.') + '</section>';
    html += '<div class="week" data-from="' + start.toISOString() + '" data-to="' + end.toISOString() + '">';
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      const items = list.filter((a) => apptDays(a).includes(ymd(d))).sort(byHour);
      const extItems = ext.filter((ev) => sameDay(new Date(ev.start), d)).sort((x, y) => x.start.localeCompare(y.start));
      const isToday = sameDay(d, new Date());
      const isPast = new Date(ymd(d) + 'T23:59') < new Date();
      if (!items.length && !extItems.length && !isToday && (i >= 5 || isPast)) continue; // jours vides passés et week-end vide masqués
      html += '<div class="day' + (isToday ? ' today' : '') + (isPast ? ' past' : '') + '">' +
        '<div class="day-head"><span>' + esc(fmtDay(d)) + '</span>' +
        (S.isAdmin() ? '<button class="icon-btn sm" data-action="new-appt-day" data-day="' + ymd(d) + '" aria-label="Ajouter un RDV">' + icon('plus') + '</button>' : '') + '</div>' +
        (items.length || extItems.length ? items.map((a) => apptRow(a, { day: ymd(d) })).join('') + extItems.map(extRow).join('') : '<p class="day-empty">—</p>') + '</div>';
    }
    html += '</div>';
    return html;
  }

  function viewClients(params) {
    const qtxt = (params.get('q') || '').toLowerCase();
    const st = params.get('s') || '';
    const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    const nq = norm(qtxt);
    const lasts = lastFollowUps();
    const list = S.data.clients.filter((c) => (st ? c.status === st : c.status !== 'indesirable') &&
      (!nq || norm([c.name, c.company, c.city, c.phone, c.email, c.postal_code].join(' ')).includes(nq) || String(c.phone || '').replace(/\s/g, '').includes(nq.replace(/\s/g, ''))))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    let html = pageHead('Clients & prospects', S.data.clients.filter((c) => c.status !== 'indesirable').length + ' fiches','<button class="btn btn-primary" data-action="new-client">' + icon('plus') + '<span class="hide-sm">Nouvelle fiche</span></button>');
    html += '<div class="toolbar wrap"><label class="search">' + icon('search') + '<input type="search" id="client-search" placeholder="Nom, ville, téléphone…" value="' + esc(params.get('q') || '') + '"></label>' +
      '<div class="chips">' + '<a class="chip' + (!st ? ' on' : '') + '" href="#/clients' + (qtxt ? '?q=' + encodeURIComponent(qtxt) : '') + '">Tous</a>' +
      Object.entries(STATUS).map(([k, v]) => '<a class="chip' + (st === k ? ' on' : '') + '" style="--c:' + v.color + '" href="#/clients?s=' + k + (qtxt ? '&q=' + encodeURIComponent(qtxt) : '') + '">' + esc(v.label) + ' <b>' + S.data.clients.filter((c) => c.status === k).length + '</b></a>').join('') + '</div></div>';
    html += '<section class="card flush"><div class="list" id="client-list">' + (list.length ? list.map((c) => clientRow(c, lasts[c.id] || null)).join('') : empty('Aucune fiche ne correspond.')) + '</div></section>';
    return html;
  }

  function viewClient(id) {
    const c = client(id);
    if (!c) return pageHead('Fiche introuvable', '', '', '#/clients') + empty("Cette fiche n'existe pas ou vous n'y avez pas accès.");
    const appts = S.data.appointments.filter((a) => a.client_id === id).sort((a, b) => b.start_at.localeCompare(a.start_at));
    const quotes = S.data.quotes.filter((q) => q.client_id === id).sort((a, b) => String(b.sent_date).localeCompare(String(a.sent_date)));
    const acts = S.data.activities.filter((a) => a.client_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const ns = nextService(c);
    const info = (label, value) => (value || value === 0 ? '<div class="info"><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>' : '');

    let html = pageHead(esc(c.name), (c.company ? esc(c.company) + ' · ' : '') + esc(CLIENT_TYPES[c.type] || ''),
      '<button class="btn btn-ghost" data-action="edit-client" data-client="' + c.id + '">' + icon('edit') + '<span class="hide-sm">Modifier</span></button>', '#/clients');

    html += '<div class="status-bar"><select class="status-select" data-action="client-status" data-client="' + c.id + '" style="--c:' + STATUS[c.status].color + '">' +
      Object.entries(STATUS).map(([k, v]) => '<option value="' + k + '"' + (c.status === k ? ' selected' : '') + '>' + esc(v.label) + '</option>').join('') + '</select>' +
      '<span class="muted small">Fiche créée ' + relTime(c.created_at) + (c.source ? ' · ' + esc(c.source) : '') + '</span></div>';
    html += contactButtons(c);
    if (!isClient(c)) {
      html += '<div class="follow"><span class="follow-label">Suivi du contact :</span>' +
        FOLLOW_UPS.map(([k, label]) => '<button class="chip follow-chip" style="--c:' + ACT_TYPES[k].color + '" data-action="follow-up" data-client="' + c.id + '" data-type="' + k + '">' + esc(label) + '</button>').join('') +
        (c.status !== 'indesirable' ? '<button class="chip follow-chip spam" data-action="mark-spam" data-client="' + c.id + '">Arnaque / robot</button>' : '') + '</div>';
    }
    if (c.next_action_at) {
      const r = reminderLabel(c.next_action_at);
      html += '<div class="reminder' + (r.late ? ' late' : '') + '">' + icon('clock') + '<div><b>À rappeler ' + esc(r.text) + '</b>' + (c.next_action_note ? '<span>' + esc(c.next_action_note) + '</span>' : '') + '</div>' +
        '<button class="btn btn-ghost btn-sm" data-action="reminder" data-client="' + c.id + '">Changer</button>' +
        '<button class="btn btn-primary btn-sm" data-action="reminder-done" data-client="' + c.id + '">Fait</button></div>';
    } else if (!['client', 'termine', 'perdu', 'indesirable'].includes(c.status)) {
      html += '<div class="reminder-add"><button class="link" data-action="reminder" data-client="' + c.id + '">' + icon('clock') + ' Programmer un rappel</button></div>';
    }
    if (c.status === 'perdu' && c.lost_reason) html += '<div class="lost">Motif de perte : <b>' + esc(c.lost_reason) + '</b></div>';

    html += '<div class="grid-2">';
    html += card('Coordonnées', '<div class="infos">' + info('Téléphone', c.phone) + info('E-mail', c.email) + info('Adresse', fullAddress(c)) +
      info('Origine', [c.source, acqLabel(c.acquisition)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' — ')) +
      info('Technicien référent', c.assigned_to && profile(c.assigned_to) ? profile(c.assigned_to).full_name : '') + '</div>' +
      (c.notes ? '<p class="notes">' + esc(c.notes) + '</p>' : ''));
    html += card('Installation', '<div class="infos">' + info('Énergie', c.heating_type) + info('Chaudière / PAC', c.boiler_brand) + info('Émetteurs', c.emitter_type) +
      info('Radiateurs', c.radiators_count) + info('Boucles plancher', c.loops_count) + info('Dernier passage', c.last_service_date ? fmtDate(c.last_service_date) : 'Jamais') +
      (ns ? '<div class="info"><span>Prochain entretien</span><b class="' + (ns < new Date() ? 'warn' : '') + '">' + fmtDate(ymd(ns)) + (ns < new Date() ? ' (en retard)' : '') + '</b></div>' : '') + '</div>');

    html += card('Rendez-vous', appts.length ? '<div class="list">' + appts.map((a) => apptRow(a, { showDate: true })).join('') + '</div>' : empty('Aucun rendez-vous.'),
      S.isAdmin() ? '<button class="btn btn-ghost btn-sm" data-action="new-appt" data-client="' + c.id + '">' + icon('plus') + 'RDV</button>' : '');

    if (S.isAdmin()) {
      html += card('Devis', (quotes.length ? '<div class="list">' + quotes.map((q) =>
        '<button class="row" data-action="open-quote" data-quote="' + q.id + '"><div class="row-main"><div class="row-title">' + esc(q.reference || 'Devis') + ' · ' + esc(fmtQuote(q)) + '</div>' +
        '<div class="row-sub">' + (q.title ? esc(q.title) + ' · ' : '') + (q.status === 'brouillon' ? 'Brouillon du ' + fmtDate(q.issue_date || q.created_at) : 'Envoyé le ' + fmtDate(q.sent_date || q.issue_date)) + (q.notes ? ' · ' + esc(q.notes) : '') + '</div></div>' + signBadge(q) + badge(QUOTE_STATUS, q.status) + '</button>').join('') + '</div>'
        : empty('Aucun devis pour ce client.')) + '<p class="muted small pad">Créez le devis ici : les coordonnées et l’installation du client sont reprises automatiquement. Un devis déjà fait ailleurs ? <button class="link" data-action="new-quote" data-client="' + c.id + '">Importer un PDF</button></p>',
        '<button class="btn btn-primary btn-sm" data-action="new-crm-quote" data-client="' + c.id + '">' + icon('plus') + 'Créer un devis</button>');
    }

    if (S.isAdmin()) {
      const invs = S.data.invoices.filter((x) => x.client_id === id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      html += card('Factures', (invs.length ? invoiceRows(invs) : empty('Aucune facture pour ce client.')),
        '<button class="btn btn-ghost btn-sm" data-action="new-invoice" data-client="' + c.id + '">' + icon('plus') + 'Facture</button>');
    }
    const pays = S.data.payments.filter((p) => p.client_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at));
    html += card('Paiements' + (pays.some((p) => p.status === 'paye') ? ' <span class="muted small">· ' + esc(fmtMoney2(paidTotal(id))) + ' reçus</span>' : ''),
      pays.length ? paymentsList(pays) : empty('Aucun paiement enregistré.'),
      '<button class="btn btn-ghost btn-sm" data-action="collect" data-client="' + c.id + '">' + icon('card') + 'Encaisser</button>');

    if (!['termine', 'perdu', 'indesirable'].includes(c.status) && !appts.some((a) => a.status !== 'annule' && new Date(a.start_at) > new Date())) html += card('Quand suis-je dans le coin ?', '<div id="nearby-box" data-client="' + c.id + '"><p class="muted small pad">Recherche de vos rendez-vous proches…</p></div>');
    if (S.isAdmin()) html += '<div class="span-2" id="client-visits" data-client="' + c.id + '" hidden></div>';

    html += '<section class="card span-2"><header class="card-head"><h3>Historique</h3></header>' +
      '<form class="note-form" data-client="' + c.id + '"><select name="type">' +
      ['note', 'joint', 'vocal', 'sans_reponse', 'email', 'sms', 'visite'].map((k) => '<option value="' + k + '">' + ACT_TYPES[k].label + '</option>').join('') + '</select>' +
      '<input name="content" placeholder="Ajouter une note, un compte-rendu d\'appel…" required><button class="btn btn-primary btn-sm" type="submit">Ajouter</button></form>' +
      (acts.length ? '<ol class="timeline">' + acts.map((a) => {
        const t = ACT_TYPES[a.type] || ACT_TYPES.note, u = profile(a.user_id);
        return '<li style="--c:' + t.color + '"><div class="tl-head"><b>' + esc(t.label) + '</b><span>' + esc(fmt(a.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + (u ? ' · ' + esc(u.full_name) : '') + '</span></div><p>' + esc(a.content) + '</p></li>';
      }).join('') + '</ol>' : empty('Aucun échange enregistré.')) + '</section>';
    html += '</div>';
    return html;
  }

  // Pipeline : barre de défilement en haut (synchronisée avec le tableau) et raccourcis vers chaque colonne
  function bindBoardScroll(board) {
    const top = $('.board-top'), inner = top && top.firstElementChild;
    if (!top) return;
    // même course de défilement pour la barre du haut et le tableau
    const size = () => { inner.style.width = (board.scrollWidth - board.clientWidth + top.clientWidth) + 'px'; top.hidden = board.scrollWidth <= board.clientWidth + 2; };
    let lock = false;
    top.addEventListener('scroll', () => { if (lock) { lock = false; return; } lock = true; board.scrollLeft = top.scrollLeft; });
    board.addEventListener('scroll', () => { if (lock) { lock = false; return; } lock = true; top.scrollLeft = board.scrollLeft; });
    size();
    window.addEventListener('resize', size, { passive: true });
    document.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
      const col = board.querySelector('.col[data-status="' + b.dataset.jump + '"]');
      if (col) board.scrollTo({ left: col.offsetLeft - board.offsetLeft - 8, behavior: 'smooth' });
    }));
  }

  function viewPipeline() {
    let html = pageHead('Pipeline', 'Glissez une fiche pour changer son statut', '<button class="btn btn-primary" data-action="new-client">' + icon('plus') + '<span class="hide-sm">Nouveau prospect</span></button>');
    html += '<div class="board-nav"><div class="chips board-jump">' + Object.entries(STATUS).filter(([k]) => k !== 'indesirable').map(([k, v]) => '<button type="button" class="chip" data-jump="' + k + '" style="--c:' + v.color + '"><i class="dot" style="--c:' + v.color + '"></i>' + esc(v.label) + '</button>').join('') + '</div>' +
      '<div class="board-top" aria-hidden="true"><div></div></div></div>';
    html += '<div class="board">';
    Object.entries(STATUS).filter(([k]) => k !== 'indesirable').forEach(([k, v]) => {
      const items = S.data.clients.filter((c) => c.status === k).sort((a, b) => b.created_at.localeCompare(a.created_at));
      const amount = items.reduce((s, c) => s + S.data.quotes.filter((q) => q.client_id === c.id && (k === 'client' || k === 'termine' ? q.status === 'accepte' : q.status === 'envoye')).reduce((x, q) => x + toEur(q, q.amount), 0), 0);
      html += '<div class="col" data-status="' + k + '" style="--c:' + v.color + '"><div class="col-head"><span>' + esc(v.label) + '</span><b>' + items.length + '</b></div>' +
        (amount && (k === 'devis' || k === 'client' || k === 'termine') ? '<div class="col-sum">' + fmtMoney(amount) + '</div>' : '') +
        '<div class="col-body">' + items.map((c) => {
          const last = S.data.activities.filter((a) => a.client_id === c.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
          return '<a class="pcard" draggable="true" data-id="' + c.id + '" href="#/clients/' + c.id + '"><b>' + esc(c.name) + '</b><span>' + esc(c.city || '') + '</span>' +
            (last ? '<small>' + esc(relTime(last.created_at)) + ' · ' + esc(last.content.slice(0, 60)) + '</small>' : '') + '</a>';
        }).join('') + '</div></div>';
    });
    html += '</div>';
    return html;
  }

  function viewAppointment(id) {
    const a = S.data.appointments.find((x) => x.id === id);
    if (!a) return pageHead('Rendez-vous introuvable', '', '', '#/agenda') + empty("Ce rendez-vous n'existe pas ou vous n'y avez pas accès.");
    const c = client(a.client_id) || { id: a.client_id, name: 'Client', country: 'FR' };
    const tech = profile(a.technician_id);
    const end = new Date(new Date(a.start_at).getTime() + a.duration_min * 60000);
    const nDays = apptDays(a).length;
    const when = longDay(new Date(a.start_at)) + ' · ' + fmtTime(a.start_at) + (nDays > 1 ? ' → ' + longDay(apptLastDay(a)) + ' · ' : ' – ') + fmtTime(end.toISOString()) + (nDays > 1 ? ' (' + nDays + ' jours)' : '');

    const steps = {
      planifie: [['confirme', 'Confirmer le RDV', 'rappel'], ['en_route', 'Je suis en route', 'en_route']],
      confirme: [['en_route', 'Je suis en route', 'en_route'], ['en_cours', "Démarrer l'intervention"]],
      en_route: [['en_cours', "Démarrer l'intervention"]],
      en_cours: [['termine', "Terminer l'intervention", 'termine']],
      termine: [], annule: [['planifie', 'Replanifier']]
    }[a.status] || [];

    let html = pageHead(esc(APPT_TYPES[a.type]), esc(when.charAt(0).toUpperCase() + when.slice(1)),
      S.isAdmin() ? '<button class="btn btn-ghost" data-action="edit-appt" data-appt="' + a.id + '">' + icon('edit') + '<span class="hide-sm">Modifier</span></button>' : '', '#/agenda?w=' + ymd(startOfWeek(new Date(a.start_at))));
    html += '<div class="status-bar">' + badge(APPT_STATUS, a.status) + (tech ? '<span class="muted small">Technicien : ' + esc(tech.full_name) + '</span>' : '') + '</div>';
    const wc = withdrawalConflict(a.client_id, a.start_at);
    if (wc && !['termine', 'annule'].includes(a.status)) html += '<p class="dup-warn" style="margin:-4px 0 14px">Délai de rétractation : le client peut se rétracter jusqu’au <b>' + esc(fmtDate(wc.deadline.toISOString())) + '</b> et n’a pas demandé d’intervention anticipée. Décalez le rendez-vous après cette date, ou faites-lui confirmer par écrit qu’il souhaite une intervention plus tôt.</p>';

    if (steps.length) {
      html += '<div class="steps">' + steps.map(([st, label, tpl], i) =>
        '<button class="btn ' + (i === 0 ? 'btn-primary' : 'btn-ghost') + ' btn-lg" data-action="appt-step" data-appt="' + a.id + '" data-to="' + st + '"' + (tpl ? ' data-tpl="' + tpl + '"' : '') + '>' + esc(label) + '</button>').join('') +
        (a.status !== 'annule' ? '<button class="btn btn-danger-ghost btn-sm" data-action="appt-step" data-appt="' + a.id + '" data-to="annule">Annuler le RDV</button>' : '') + '</div>';
    }

    html += '<div class="grid-2">';
    html += card('Client', '<a class="client-link" href="#/clients/' + c.id + '"><b>' + esc(c.name) + '</b><span>' + esc(fullAddress(c)) + '</span><span>' + esc(c.phone || '') + '</span></a>' + contactButtons(c, { appt: a }));
    html += card('Infos installation', '<div class="infos">' +
      [['Énergie', c.heating_type], ['Chaudière / PAC', c.boiler_brand], ['Émetteurs', c.emitter_type], ['Radiateurs', c.radiators_count], ['Boucles plancher chauffant', c.loops_count], ['Dernier passage', c.last_service_date ? fmtDate(c.last_service_date) : '']]
        .filter((x) => x[1] || x[1] === 0).map((x) => '<div class="info"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>').join('') + '</div>' +
      (a.notes ? '<p class="notes"><b>Consignes :</b> ' + esc(a.notes) + '</p>' : ''));
    const pays = S.data.payments.filter((p) => p.appointment_id === a.id).sort((x, y) => y.created_at.localeCompare(x.created_at));
    html += card('Paiement', (a.amount_due ? '<p class="pad">Montant prévu : <b>' + esc(fmtMoney2(a.amount_due)) + '</b></p>' : '') + (pays.length ? paymentsList(pays) : empty(a.status === 'termine' ? 'Rien d’encaissé pour cette intervention.' : 'À encaisser en fin d’intervention.')),
      '<button class="btn ' + (a.status === 'termine' && !pays.some((p) => p.status !== 'annule') ? 'btn-primary' : 'btn-ghost') + ' btn-sm" data-action="collect" data-client="' + c.id + '" data-appt="' + a.id + '">' + icon('card') + 'Encaisser</button>');
    html += '<section class="card span-2"><header class="card-head"><h3>Compte-rendu d\'intervention</h3></header>' +
      '<form class="report-form" data-appt="' + a.id + '"><textarea name="report" rows="5" placeholder="Travaux réalisés, état de l\'eau, pièces posées, recommandations…">' + esc(a.report || '') + '</textarea>' +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer le compte-rendu</button></div></form></section>';
    html += '</div>';
    return html;
  }

  function viewTeam() {
    if (!S.isAdmin()) return pageHead('Équipe') + empty('Réservé au gérant.');
    let html = pageHead('Équipe', S.data.profiles.length + ' membre(s)', S.mode === 'demo' ? '<button class="btn btn-primary" data-action="new-member">' + icon('plus') + '<span class="hide-sm">Ajouter</span></button>' : '');
    html += '<section class="card flush"><div class="list">' + S.data.profiles.map((p) =>
      '<button class="row" data-action="edit-member" data-id="' + p.id + '"><div class="avatar" style="--c:' + p.color + '">' + esc(p.full_name.charAt(0).toUpperCase()) + '</div>' +
      '<div class="row-main"><div class="row-title">' + esc(p.full_name) + (p.id === S.user.id ? ' (vous)' : '') + '</div><div class="row-sub">' + esc(p.phone || '') + '</div></div>' +
      '<span class="badge" style="--c:' + (p.role === 'admin' ? '#0d3d73' : '#e0691f') + '">' + (p.role === 'admin' ? 'Gérant' : 'Technicien') + '</span>' +
      (p.active ? '' : '<span class="badge" style="--c:#b3261e">Désactivé</span>') + '</button>').join('') + '</div></section>';
    html += card('Ce que voit un technicien', '<ul class="bullets"><li>Uniquement <b>ses</b> rendez-vous et les fiches des clients concernés.</li><li>Il peut appeler, envoyer les SMS, lancer l\'itinéraire, changer le statut du RDV et rédiger le compte-rendu.</li><li>Il peut encaisser le client : QR code de paiement par carte ou coordonnées de virement.</li><li>Il ne voit <b>pas</b> les devis, les autres paiements ni le reste du fichier clients.</li></ul>' +
      (S.mode === 'demo' ? '<p class="muted small pad">Pour tester : déconnectez-vous (Réglages) et reconnectez-vous en tant que « Thomas ».</p>'
        : '<p class="muted small pad">Pour ajouter un technicien : Supabase → Authentication → Users → « Invite user » avec son e-mail. Il reçoit un lien pour choisir son mot de passe, puis apparaît ici.</p>'));
    return html;
  }

  function viewSettings() {
    const co = company(), tpls = templates();
    let html = pageHead('Réglages', esc(S.user.full_name) + (S.user.email ? ' · ' + esc(S.user.email) : ''));
    html += '<div class="grid-2">';
    html += card('Application', '<div class="infos"><div class="info"><span>Mode</span><b>' + (S.mode === 'demo' ? 'Démo (données sur cet appareil uniquement)' : 'Connecté (Supabase)') + '</b></div>' +
      '<div class="info"><span>Rôle</span><b>' + (S.isAdmin() ? 'Gérant' : 'Technicien') + '</b></div><div class="info"><span>Version</span><b>' + APP_VERSION + '</b></div></div>' +
      '<div class="btn-row">' +
      (S.isAdmin() ? '<a class="btn btn-ghost" href="#/equipe">' + icon('team') + 'Équipe</a>' : '') +
      (S.isAdmin() ? '<a class="btn btn-ghost" href="#/factures">' + icon('doc') + 'Factures</a>' : '') +
      (S.isAdmin() ? '<a class="btn btn-ghost" href="#/pub">' + icon('chart') + 'Publicité</a>' : '') +
      (S.isAdmin() ? '<a class="btn btn-ghost" href="#/site">' + icon('chart') + 'Site web</a>' : '') +
      (S.mode === 'supabase' ? '<button class="btn btn-ghost" data-action="change-password">Changer mon mot de passe</button>' : '') +
      (S.isAdmin() ? '<button class="btn btn-ghost" data-action="export-csv">Exporter les clients (CSV)</button>' : '') +
      (S.mode === 'demo' && S.isAdmin() ? '<button class="btn btn-danger-ghost" data-action="reset-demo">Réinitialiser la démo</button>' : '') +
      '<button class="btn btn-ghost" data-action="logout">' + icon('logout') + 'Se déconnecter</button></div>' +
      '<p class="muted small pad">Installer sur le téléphone : ouvrir le CRM dans Safari (iPhone) ou Chrome (Android) puis « Ajouter à l\'écran d\'accueil ».</p>');
    if (S.isAdmin()) {
      html += '<section class="card"><header class="card-head"><h3>Entreprise</h3></header><form class="settings-form" data-kind="company">' +
        fieldHtml({ name: 'name', label: "Nom affiché dans les SMS" }, co.name) +
        fieldHtml({ name: 'review_link', label: 'Lien vers votre fiche Google (avis)' }, co.review_link) +
        '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer</button></div></form></section>';
      const bank = S.data.settings.bank || {};
      html += '<section class="card"><header class="card-head"><h3>Coordonnées bancaires</h3></header><form class="settings-form" data-kind="bank">' +
        '<p class="muted small">Utilisées pour les demandes de règlement par virement.</p>' +
        fieldHtml({ name: 'holder', label: 'Titulaire du compte' }, bank.holder) +
        fieldHtml({ name: 'iban', label: 'IBAN', placeholder: 'FR76 …' }, bank.iban) +
        fieldHtml({ name: 'bic', label: 'BIC' }, bank.bic) +
        '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer</button></div></form></section>';
      // Mentions imprimées sur les devis
      const f = (name, label, opts) => fieldHtml(Object.assign({ name, label }, opts || {}), co[name]);
      html += '<section class="card span-2"><header class="card-head"><h3>Mentions des devis</h3></header><form class="settings-form" data-kind="quote">' +
        '<p class="muted small">Ces informations apparaissent sur chaque devis créé dans le CRM.</p><div class="form-grid">' +
        f('legal_name', 'Raison sociale', { half: true }) + f('trade_name', 'Nom commercial', { half: true }) +
        f('address', 'Adresse (en-tête)', { type: 'textarea', rows: 2, half: true }) + f('siege', 'Siège social (pied de page)', { half: true }) +
        f('phone', 'Téléphone', { half: true }) + f('email', 'E-mail', { half: true }) +
        f('legal_form', 'Forme juridique', { half: true }) + f('capital', 'Capital social', { half: true }) +
        f('siret', 'SIRET', { half: true }) + f('rcs', 'RCS', { half: true }) +
        f('tva_number', 'N° de TVA intracommunautaire', { half: true }) + f('insurance', 'Assurance (assureur, n° de contrat)', { half: true }) +
        f('iban', 'IBAN (pied de page)', { half: true }) + f('vat_rate', 'Taux de TVA (%)', { half: true, inputmode: 'decimal' }) +
        f('validity_days', 'Validité des devis (jours)', { half: true, inputmode: 'numeric' }) + f('payment_terms', 'Conditions de paiement', { half: true }) +
        f('vat_mention', 'Mention TVA réduite', { type: 'textarea', rows: 3 }) + f('extra_mention', 'Autre mention', { type: 'textarea', rows: 2 }) +
        '<h4 class="form-section">Assurance et médiation (utilisées dans les CGV)</h4>' +
        f('insurance_zone', 'Zone géographique couverte par l\'assurance', { half: true, placeholder: 'ex. France métropolitaine' }) +
        f('mediator_name', 'Médiateur de la consommation (nom)', { half: true, placeholder: 'ex. CM2C' }) +
        f('mediator_url', 'Site internet du médiateur', { half: true, placeholder: 'https://…' }) +
        f('mediator_address', 'Adresse postale du médiateur', { half: true }) +
        '<h4 class="form-section">Clients en Suisse (devis et factures en CHF)</h4>' +
        f('iban_chf', 'IBAN du compte en francs suisses (si vous en avez un)', { half: true, placeholder: 'sinon l\'IBAN habituel est imprimé' }) +
        f('ch_vat_number', 'N° de TVA suisse (vide = aucune TVA facturée)', { half: true, placeholder: 'CHE-123.456.789 TVA' }) +
        '</div><div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer les mentions</button></div></form></section>';

      // Catalogue des prestations
      html += '<section class="card span-2"><header class="card-head"><h3>Catalogue des prestations</h3><button class="btn btn-ghost btn-sm" data-action="cat-new">' + icon('plus') + 'Prestation</button></header>' +
        '<div class="list">' + catalog().map((it) => '<button class="row" data-action="cat-edit" data-id="' + esc(it.id) + '"><div class="row-main"><div class="row-title">' + esc(it.label) + '</div>' +
          '<div class="row-sub">' + esc(fmtMoney2(it.price_ttc)) + ' TTC / ' + esc(it.unit) + (it.description ? ' · ' + esc(it.description.slice(0, 70)) + '…' : '') + '</div></div></button>').join('') + '</div>' +
        '<p class="muted small pad">Le remplissage rapide utilise les forfaits « 5 inclus » et les lignes « supplémentaires » de chaque type (radiateurs, plancher, mixte).</p>' +
        '<p class="pad">Tarifs Suisse : forfait <b>' + esc(fmtCur(chf().base, 'CHF')) + '</b> · élément supplémentaire <b>' + esc(fmtCur(chf().extra, 'CHF')) + '</b> <button class="link" data-action="chf-prices">Modifier</button></p>' +
        '<div class="pad numbering"><span>Numérotation : le prochain devis portera le n° <b id="next-quote-n">…</b></span> <button class="link" data-action="counter-edit" data-key="devis">Modifier</button><br>' +
        '<span>Prochaine facture : <b id="next-inv-n">…</b> · prochain avoir : <b id="next-av-n">…</b></span> <button class="link" data-action="counter-edit" data-key="facture">Modifier</button></div></section>';

      // Envoi des e-mails via un script Google (Gmail du gérant)
      const em = S.data.settings.email || {};
      html += '<section class="card"><header class="card-head"><h3>Envoi des e-mails</h3>' + (emailReady() ? '<span class="badge" style="--c:#1f9d55">Actif</span>' : '<span class="badge" style="--c:#8a94a3">Non réglé</span>') + '</header>' +
        '<form class="settings-form" data-kind="email"><p class="muted small">Les e-mails partent de votre adresse Gmail, sans passer par votre messagerie. Mise en place : crm/README.md → « Envoi des e-mails ».</p>' +
        '<label class="field"><span>Clé secrète (à coller dans le script Google)</span><div class="inline"><input name="secret" value="' + esc(em.secret || '') + '" readonly>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-field">' + icon('copy') + '</button></div></label>' +
        fieldHtml({ name: 'script_url', label: "URL de l'application Web Google", placeholder: 'https://script.google.com/macros/s/…/exec' }, em.script_url) +
        '<div class="form-actions">' + (em.secret ? '' : '<button type="button" class="btn btn-ghost" data-action="gen-secret">Générer la clé</button>') +
        (emailReady() ? '<button type="button" class="btn btn-ghost" data-action="test-email">Tester</button>' : '') +
        '<button class="btn btn-primary" type="submit">Enregistrer</button></div></form></section>';

      // Modèles d'e-mail proposés à l'envoi d'un devis
      const qm = quoteEmailTexts();
      html += '<section class="card"><header class="card-head"><h3>E-mails d\'envoi des devis</h3></header><form class="settings-form" data-kind="qmail">' +
        '<p class="muted small">Deux modèles au choix lors de l\'envoi d\'un devis par e-mail. Variables : {elements} (ex. « 9 radiateurs »), {rdv} (date et heure du prochain rendez-vous), {lien} (emplacement des boutons Consulter / Signer), {nom}, {reference}, {montant}.</p>' +
        fieldHtml({ name: 'sans_rdv', label: 'Sans rendez-vous', type: 'textarea', rows: 9 }, qm.sans_rdv) +
        fieldHtml({ name: 'rdv', label: 'Rendez-vous confirmé', type: 'textarea', rows: 9 }, qm.rdv) +
        '<div class="form-actions"><button class="btn btn-ghost" type="button" data-action="qmail-reset">Textes par défaut</button><button class="btn btn-primary" type="submit">Enregistrer</button></div></form></section>';

      // Signature ajoutée en bas de chaque e-mail
      html += '<section class="card"><header class="card-head"><h3>Signature des e-mails</h3></header><div class="pad">' +
        '<p class="muted small">Pour reprendre votre signature Gmail : dans Gmail, <b>Paramètres → Voir tous les paramètres → Signature</b>, sélectionnez-la entièrement, copiez (Ctrl + C), puis collez-la dans le cadre ci-dessous (Ctrl + V). La mise en forme et le logo sont conservés.</p>' +
        '<div class="sig-editor" id="sig-editor" contenteditable="true">' + emailSignatureHtml() + '</div>' +
        '<div class="form-actions"><button class="btn btn-ghost" data-action="sig-default">Signature par défaut</button><button class="btn btn-primary" data-action="sig-save">Enregistrer la signature</button></div></div></section>';

      // Sauvegarde hebdomadaire vers Google Drive
      html += '<section class="card"><header class="card-head"><h3>Sauvegarde</h3><span id="backup-badge" class="badge" style="--c:#8a94a3">…</span></header><div class="pad">' +
        '<p class="muted small">Chaque semaine, votre script Google enregistre une copie complète du CRM (clients, devis, rendez-vous, factures…) dans votre Google Drive, dossier « CRM Alpes Désembouage / Sauvegardes ». Les 12 dernières sont conservées. Les factures émises y sont aussi archivées en PDF.</p>' +
        '<p id="backup-status" class="small">Chargement…</p>' +
        '<div class="btn-row" style="padding:8px 0 0"><button class="btn btn-ghost" data-action="backup-key">Générer une clé de sauvegarde</button></div>' +
        '<p class="muted small">Guide d’installation : crm/README.md → « Sauvegarde ».</p></div></section>';

      // Publicité : clé pour le script Google Ads (envoi automatique des dépenses)
      const ads = S.data.settings.ads || {}, lastAd = (S.data.ad_stats || []).filter((r) => r.platform === 'google').map((r) => r.updated_at).sort().pop();
      html += '<section class="card"><header class="card-head"><h3>Publicité (Google Ads)</h3>' + (lastAd ? '<span class="badge" style="--c:#1f9d55">Connecté</span>' : '<span class="badge" style="--c:#8a94a3">Non connecté</span>') + '</header><div class="pad">' +
        '<p class="muted small">Un petit script installé dans votre compte Google Ads envoie chaque nuit vos dépenses et clics au CRM (guide : crm/README.md → « Google Ads »).' + (lastAd ? ' Dernier envoi : ' + esc(relTime(lastAd)) + '.' : '') + '</p>' +
        '<label class="field"><span>Clé secrète (à coller dans le script Google Ads)</span><div class="inline"><input value="' + esc(ads.secret || '') + '" readonly>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-field">' + icon('copy') + '</button></div></label>' +
        '<div class="btn-row" style="padding:8px 0 0">' + (ads.secret ? '' : '<button class="btn btn-primary" data-action="ads-secret">Générer la clé</button>') + '<a class="btn btn-ghost" href="#/pub">' + icon('chart') + 'Voir le tableau Publicité</a></div></div></section>';

      // Synchronisation avec le calendrier iPhone (via Google)
      const cc = calCfg(), owner = cc.profile_id ? profile(cc.profile_id) : null;
      html += '<section class="card"><header class="card-head"><h3>Calendrier iPhone</h3>' + (calReady() ? '<span class="badge" style="--c:#1f9d55">Actif</span>' : '<span class="badge" style="--c:#8a94a3">Non réglé</span>') + '</header><div class="pad">' +
        (!emailReady() ? '<p class="muted">Réglez d\'abord « Envoi des e-mails » : la synchronisation passe par le même script Google.</p>' :
          calReady()
            ? '<p>Les rendez-vous de <b>' + esc(owner ? owner.full_name : '?') + '</b> sont envoyés dans le calendrier <b>« CRM Alpes Désembouage »</b> de Google, affiché sur l\'iPhone. Les rendez-vous notés sur l\'iPhone dans ce calendrier apparaissent dans l\'agenda du CRM, à relier à un client.</p>' +
              '<div class="btn-row" style="padding:8px 0 0"><button class="btn btn-ghost" data-action="cal-push-all">Envoyer mes rendez-vous à venir</button><button class="btn btn-danger-ghost" data-action="cal-disable">Désactiver</button></div>'
            : '<ol class="steps-list"><li>Mettez à jour le script Google (nouvelle version avec le calendrier, voir crm/README.md).</li><li>Cliquez sur « Activer » : le calendrier « CRM Alpes Désembouage » est créé dans votre compte Google.</li><li>Sur l\'iPhone, affichez ce calendrier (voir le guide).</li></ol>' +
              '<div class="btn-row" style="padding:8px 0 0"><button class="btn btn-primary" data-action="cal-enable">Activer pour mon profil (' + esc(S.user.full_name) + ')</button></div>') +
        '</div></section>';

      // Notification « nouveau prospect » (application ntfy)
      const nt = S.data.settings.notify || {};
      html += '<section class="card"><header class="card-head"><h3>Alerte nouveau prospect</h3>' + (nt.ntfy_topic ? '<span class="badge" style="--c:#1f9d55">Active</span>' : '<span class="badge" style="--c:#8a94a3">Non réglée</span>') + '</header>' +
        '<form class="settings-form" data-kind="notify"><ol class="steps-list">' +
        '<li>Installez l\'application gratuite <b>ntfy</b> (App Store / Play Store).</li>' +
        '<li>Dans ntfy, appuyez sur <b>+</b> et abonnez-vous au sujet ci-dessous (copiez-le exactement).</li>' +
        '<li>Cliquez sur « Envoyer un test » : la notification doit arriver sur votre téléphone.</li></ol>' +
        '<label class="field"><span>Sujet (secret : ne le partagez pas)</span><div class="inline"><input name="ntfy_topic" value="' + esc(nt.ntfy_topic || '') + '" readonly>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-field">' + icon('copy') + '</button></div></label>' +
        '<p class="muted small">Par discrétion, la notification n\'indique que la ville : le nom et le téléphone restent dans le CRM.</p>' +
        '<div class="form-actions">' + (nt.ntfy_topic ? '<button type="button" class="btn btn-ghost" data-action="test-ntfy">Envoyer un test</button>' : '<button type="button" class="btn btn-ghost" data-action="gen-topic">Générer un sujet</button>') +
        '<button class="btn btn-primary" type="submit">Enregistrer</button></div></form></section>';

      // Conditions générales de vente
      const cgv = S.data.settings.cgv || {};
      html += card('Conditions générales de vente', '<div class="pad">' +
        (cgv.path ? '<p>Fichier actuel : <b>' + esc(cgv.name || 'CGV.pdf') + '</b><br><span class="muted small">Déposé le ' + esc(fmtDate(cgv.uploaded_at)) + '. Ajouté à la suite de chaque devis envoyé en signature.</span></p>'
          : '<p class="muted">Déposez vos CGV en PDF : elles seront ajoutées à la suite du devis et signées avec lui.</p>') +
        '<div class="btn-row" style="padding:8px 0 0"><label class="btn btn-ghost">' + (cgv.path ? 'Remplacer le PDF' : 'Déposer le PDF des CGV') + '<input type="file" accept="application/pdf" id="cgv-file" hidden></label>' +
        (cgv.path ? '<button class="btn btn-ghost" data-action="view-cgv">Voir</button>' : '') + '</div>' +
        '<div class="cgv-gen"><b>Modèle à jour « ' + esc(co.name) + ' »</b><p class="muted small">CGV complètes rédigées pour vos prestations (rétractation de 14 jours et formulaire, médiation, protection en cas de pannes ou de défauts révélés par le désembouage, clients professionnels…), reprenant vos coordonnées des « Mentions des devis ». À faire relire par un professionnel du droit avant usage.</p>' +
        (co.mediator_name ? '' : '<p class="dup-warn">Médiateur de la consommation non renseigné (obligatoire pour les clients particuliers) : complétez-le dans « Mentions des devis » puis régénérez les CGV.</p>') +
        '<div class="btn-row" style="padding:8px 0 0"><button class="btn btn-ghost" data-action="cgv-preview">Aperçu / télécharger</button><button class="btn btn-primary" data-action="cgv-generate">Utiliser ce modèle comme CGV</button></div></div>' +
        '<p class="muted small">Les devis déjà signés gardent la version des CGV en vigueur au moment de la signature.</p></div>');

      html += card('Paiement par carte','<div class="infos"><div class="info"><span>Prestataire</span><b>Stripe</b></div><div class="info"><span>État</span><b>' +
        (S.mode === 'demo' ? 'Simulation (mode démo)' : 'Actif si la fonction « create-checkout » est déployée') + '</b></div></div>' +
        '<p class="muted small pad">Le client paie sur une page sécurisée Stripe (carte, Apple Pay, Google Pay). L\'argent arrive sur votre compte bancaire sous quelques jours. Mise en place : voir crm/README.md.</p>');
      html += '<section class="card span-2"><header class="card-head"><h3>Modèles de SMS</h3></header><form class="settings-form" data-kind="sms">' +
        '<p class="muted small">Variables disponibles : {nom} {date} {heure} {type} {technicien} {reference} {dernier_entretien} {entreprise} {lien_avis} — paiements : {montant} {lien_paiement} {ref_paiement} {iban} {bic} {titulaire}</p>' +
        Object.entries(tpls).map(([k, t]) => fieldHtml({ name: k, label: t.label, type: 'textarea', rows: 3 }, t.text)).join('') +
        '<div class="form-actions"><button class="btn btn-ghost" type="button" data-action="reset-templates">Modèles par défaut</button><button class="btn btn-primary" type="submit">Enregistrer les modèles</button></div></form></section>';
    }
    html += '</div>';
    return html;
  }

  // ================================================================ adresses (Base Adresse Nationale, via la Géoplateforme de l'IGN) et carte
  // Service public gratuit, sans clé. Les positions trouvées sont gardées sur l'appareil (pas de changement de la base).
  const GEO_API = 'https://data.geopf.fr/geocodage/search';
  const GEO_BIAS = '&lat=45.6&lon=6.3'; // résultats proches de la Savoie en premier
  const geoKey = (c) => [c.address, c.postal_code, c.city].map((x) => String(x || '').trim().toLowerCase()).join('|');
  function geoCacheGet(k) { try { const v = localStorage.getItem('geo:' + k); return v == null ? undefined : JSON.parse(v); } catch (e) { return undefined; } }
  function geoCacheSet(k, v) { try { localStorage.setItem('geo:' + k, JSON.stringify(v)); } catch (e) { /* stockage plein ou bloqué */ } }

  // Adresses suisses : registre officiel des bâtiments (swisstopo), gratuit et sans clé.
  // Les résultats sont mis au même format que ceux de la Base Adresse Nationale.
  const CH_API = 'https://api3.geo.admin.ch/rest/services/api/SearchServer?type=locations&sr=4326';
  async function searchSwiss(q, limit, origins) {
    const r = await fetch(CH_API + '&origins=' + (origins || 'address') + '&limit=' + limit + '&searchText=' + encodeURIComponent(q));
    if (!r.ok) return [];
    return ((await r.json()).results || []).map(({ attrs: a }) => {
      const m = String(a.label || '').match(/^(.*?)\s*<b>(\d{4})\s+(.*?)<\/b>/);
      const town = String(a.label || '').replace(/<[^>]*>/g, '').replace(/\s*\([A-Z]{2}\)$/, '').trim();
      return { geometry: { coordinates: [a.lon, a.lat] }, properties: m
        ? { country: 'CH', type: 'housenumber', name: m[1].trim(), postcode: m[2], city: m[3].trim() }
        : { country: 'CH', type: 'municipality', name: town, postcode: '', city: town } };
    });
  }

  async function geocodeSwiss(c) {
    const k = geoKey(c), hit = geoCacheGet(k);
    if (hit !== undefined) return hit;
    try {
      const town = [c.postal_code, c.city].filter(Boolean).join(' ');
      let f = c.address ? (await searchSwiss(c.address + ' ' + town, 1))[0] : null;
      if (!f && town) f = (await searchSwiss(c.city || town, 1, 'gg25'))[0]; // à défaut : la commune
      const out = f ? { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], city: f.properties.city, precise: f.properties.type === 'housenumber' } : null;
      geoCacheSet(k, out);
      return out;
    } catch (e) { return null; }
  }

  async function geocodeClient(c) {
    if (!c) return null;
    if (c.country === 'CH') return c.city || c.postal_code || c.address ? geocodeSwiss(c) : null;
    if (!c.city && !c.postal_code && !c.address) return null;
    const k = geoKey(c), hit = geoCacheGet(k);
    if (hit !== undefined) return hit;
    let out = null;
    try {
      const r = await fetch(GEO_API + '?limit=1&index=address' + GEO_BIAS + '&q=' + encodeURIComponent([c.address, c.postal_code, c.city].filter(Boolean).join(' ')));
      if (!r.ok) { if (r.status === 400) geoCacheSet(k, null); return null; } // 400 : adresse trop courte / invalide
      const f = ((await r.json()).features || [])[0];
      if (f && f.properties.score >= 0.4) out = { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], city: f.properties.city || '', precise: ['housenumber', 'street'].includes(f.properties.type) };
    } catch (e) { return null; } // hors connexion : on réessaiera plus tard
    geoCacheSet(k, out);
    return out;
  }

  // Plusieurs fiches à la fois (4 requêtes en parallèle) : Map id → position (ou null)
  async function geocodeMany(list) {
    const res = new Map(), queue = list.filter((c, i, a) => c && a.findIndex((x) => x.id === c.id) === i);
    const worker = async () => { while (queue.length) { const c = queue.shift(); res.set(c.id, await geocodeClient(c)); } };
    await Promise.all([1, 2, 3, 4].map(worker));
    return res;
  }

  // Distance à vol d'oiseau en km
  function km(a, b) {
    const R = 6371, rad = (x) => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const kmText = (d) => (d < 1 ? '< 1 km' : Math.round(d) + ' km');

  // ---------------------------------------------------------------- saisie d'adresse assistée (fiche client)
  function bindAddressAutocomplete(root) {
    const input = $('#f-address', root);
    if (!input) return;
    const cp = $('#f-postal_code', root), city = $('#f-city', root), country = $('#f-country', root);
    input.setAttribute('autocomplete', 'off');
    const box = document.createElement('div');
    box.className = 'addr-suggest';
    box.hidden = true;
    input.parentNode.style.position = 'relative';
    input.parentNode.appendChild(box);
    let items = [], active = -1, timer = null, seq = 0;

    const close = () => { box.hidden = true; active = -1; };
    const pick = (f) => {
      const p = f.properties;
      input.value = p.type === 'municipality' ? '' : p.name;
      if (cp) cp.value = p.postcode || '';
      if (city) city.value = p.city || '';
      if (country) country.value = p.country || 'FR';
      geoCacheSet(geoKey({ address: input.value, postal_code: p.postcode, city: p.city }),
        { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], city: p.city || '', precise: ['housenumber', 'street'].includes(p.type) });
      close();
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const show = () => {
      if (!items.length) { close(); return; }
      box.innerHTML = items.map((f, i) => '<button type="button" class="addr-item' + (i === active ? ' on' : '') + '" data-i="' + i + '"><b>' + esc(f.properties.name) + '</b><span>' +
        esc([f.properties.postcode, f.properties.city].filter(Boolean).join(' ')) + (f.properties.country === 'CH' ? ' · Suisse' : f.properties.context ? ' · ' + esc(String(f.properties.context).split(',')[1] || '') : '') + '</span></button>').join('') +
        '<div class="addr-src">Adresses officielles (' + [items.some((f) => f.properties.country !== 'CH') ? 'Base Adresse Nationale' : '', items.some((f) => f.properties.country === 'CH') ? 'swisstopo' : ''].filter(Boolean).join(', ') + ')</div>';
      box.hidden = false;
    };
    box.addEventListener('mousedown', (e) => e.preventDefault()); // garde le focus dans le champ
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) pick(items[Number(b.dataset.i)]); });
    const search = () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 3) { items = []; close(); return; }
      timer = setTimeout(async () => {
        const my = ++seq;
        try {
          // Fiche en Suisse : adresses suisses seulement. Sinon : la France, suivie de quelques adresses suisses
          // (en choisir une passe la fiche en Suisse). Une panne d'un des deux services n'empêche pas l'autre.
          const swiss = !!country && country.value === 'CH';
          const [fr, ch] = await Promise.all([
            swiss ? [] : fetch(GEO_API + '?limit=6&autocomplete=1&index=address' + GEO_BIAS + '&q=' + encodeURIComponent(q)).then((r) => r.json())
              .then((j) => (j.features || []).filter((f) => f.properties.score >= 0.3)).catch(() => []),
            searchSwiss(q, swiss ? 6 : 3).catch(() => [])
          ]);
          if (my !== seq) return;
          items = fr.slice(0, ch.length ? 5 : 6).concat(ch);
          active = -1; show();
        } catch (e) { items = []; close(); }
      }, 220);
    };
    input.addEventListener('input', search);
    if (country) country.addEventListener('change', () => { if (input.value.trim() && !(cp && cp.value)) { input.focus(); search(); } });
    input.addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(items.length - 1, active + 1); show(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); show(); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(items[active]); }
      else if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
    });
    input.addEventListener('blur', () => setTimeout(close, 150));
  }

  // ---------------------------------------------------------------- données communes carte / « dans le coin »
  const DAY_COLORS = ['#8a94a3', '#1c74c4', '#0e8a8a', '#7c5cc4', '#1f9d55', '#c2410c', '#9a6b2f']; // dim, lun, mar, mer, jeu, ven, sam
  const isMorning = (iso) => new Date(iso).getHours() < 12;
  const upcomingAppts = (days, exceptClient) => {
    const from = new Date(); from.setHours(0, 0, 0, 0);
    const to = addDays(from, days);
    return S.data.appointments.filter((a) => a.status !== 'annule' && a.client_id && a.client_id !== exceptClient && apptTouches(a, from, to))
      .sort((a, b) => a.start_at.localeCompare(b.start_at));
  };
  // Clients à caser : devis signés sans rendez-vous, et (option) devis envoyés en attente
  function toPlanClients() {
    const future = new Set(upcomingAppts(365).map((a) => a.client_id));
    const signed = S.isAdmin() ? jobsList().filter((j) => j.stage === 'a_planifier' && j.c && j.c.id && !future.has(j.c.id)).map((j) => ({ c: j.c, kind: 'signe', amount: j.amount })) : [];
    const ids = new Set(signed.map((x) => x.c.id));
    const pending = S.data.clients.filter((c) => c.status === 'devis' && !future.has(c.id) && !ids.has(c.id)).map((c) => ({ c, kind: 'attente' }));
    return signed.concat(pending);
  }

  // ---------------------------------------------------------------- fiche client : « Quand suis-je dans le coin ? »
  async function loadNearby(box) {
    const c = client(box.dataset.client);
    if (!c) return;
    const here = await geocodeClient(c);
    if (!document.body.contains(box)) return;
    if (!here) { box.innerHTML = '<p class="muted small pad">Adresse introuvable sur la carte : complétez la ville ou le code postal de la fiche pour voir vos rendez-vous proches.</p>'; return; }
    const appts = upcomingAppts(45, c.id);
    const pos = await geocodeMany(appts.map((a) => client(a.client_id)));
    if (!document.body.contains(box)) return;
    const days = {};
    appts.forEach((a) => {
      const p = pos.get(a.client_id);
      const worked = apptDays(a);
      worked.filter((k) => k >= ymd(new Date())).forEach((k) => {
        const d = days[k] = days[k] || { k, best: null, am: false, pm: false };
        if (worked.length > 1 || isMorning(a.start_at)) d.am = true;
        if (worked.length > 1 || !isMorning(a.start_at)) d.pm = true;
        if (p) { const dist = km(here, p); if (!d.best || dist < d.best.dist) d.best = { dist, a, city: (client(a.client_id) || {}).city || p.city }; }
      });
    });
    const near = Object.values(days).filter((d) => d.best && d.best.dist <= 35).sort((x, y) => x.k.localeCompare(y.k)).slice(0, 8);
    const free = (d) => (!d.am ? 'matin libre' : !d.pm ? 'après-midi libre' : 'journée déjà chargée');
    box.innerHTML = near.length
      ? '<div class="list">' + near.map((d) => {
        const date = parseYmd(d.k), half = !d.am ? 'am' : !d.pm ? 'pm' : '';
        return '<div class="row near-row"><div class="row-main"><div class="row-title">' + esc(date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })) + '</div>' +
          '<div class="row-sub">Vous êtes à <b>' + esc(d.best.city || 'proximité') + '</b> (' + kmText(d.best.dist) + ') ' + (isMorning(d.best.a.start_at) ? 'le matin' : 'l’après-midi') +
          ' · <span class="' + (half ? 'ok' : 'warn') + '">' + free(d) + '</span></div></div>' +
          (half && S.isAdmin() ? '<button class="btn btn-ghost btn-sm" data-action="new-appt-near" data-client="' + c.id + '" data-day="' + d.k + '" data-half="' + half + '">' + icon('plus') + (half === 'am' ? 'RDV 8h' : 'RDV 13h') + '</button>' : '') + '</div>';
      }).join('') + '</div><p class="muted small pad">Distances à vol d’oiseau depuis ' + esc(here.city || 'l’adresse du client') + ', sur vos 45 prochains jours. <a class="link" href="#/carte">Voir la carte</a></p>'
      : '<p class="muted small pad">Aucun rendez-vous prévu à moins de 35 km dans les 45 prochains jours. <a class="link" href="#/carte">Voir la carte</a></p>';
  }

  // ---------------------------------------------------------------- onglet « Carte »
  let leafletP = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    if (!leafletP) {
      leafletP = new Promise((resolve, reject) => {
        const css = document.createElement('link');
        css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
        document.head.appendChild(css);
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
        s.onload = resolve;
        s.onerror = () => { leafletP = null; reject(new Error('Carte indisponible (pas de connexion ?)')); };
        document.head.appendChild(s);
      });
    }
    return leafletP;
  }

  const MAP_RANGES = { '14': ['14 jours', 0, 14], 'semaine': ['Cette semaine', null, null], 'suivante': ['Semaine prochaine', null, null], '30': ['30 jours', 0, 30] };
  function mapRange(key) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (key === 'semaine' || key === 'suivante') {
      const monday = addDays(today, -((today.getDay() + 6) % 7));
      const start = key === 'semaine' ? today : addDays(monday, 7);
      return [start, addDays(monday, key === 'semaine' ? 7 : 14)];
    }
    const r = MAP_RANGES[key] || MAP_RANGES['14'];
    return [addDays(today, r[1]), addDays(today, r[2])];
  }

  function viewMap(params) {
    const r = MAP_RANGES[params.get('r')] ? params.get('r') : '14';
    let html = pageHead('Carte', 'Vos rendez-vous et les clients à caser, pour grouper les interventions par secteur');
    html += '<div class="chips" style="margin-bottom:12px">' + Object.entries(MAP_RANGES).map(([k, v]) => '<a class="chip' + (k === r ? ' on' : '') + '" href="#/carte?r=' + k + '">' + v[0] + '</a>').join('') + '</div>';
    html += '<div class="map-layout"><section class="card flush map-card"><div id="map-box" data-range="' + r + '"><p class="muted pad">Chargement de la carte…</p></div></section>' +
      '<aside class="card map-side"><div class="map-toggles">' +
      '<label><input type="checkbox" data-layer="appts" checked> Rendez-vous</label>' +
      '<label><input type="checkbox" data-layer="signe" checked> <i class="dot" style="--c:#f0752c"></i>Devis signés à planifier</label>' +
      '<label><input type="checkbox" data-layer="attente" checked> <i class="dot" style="--c:#b8c0cc"></i>Devis en attente</label></div>' +
      '<button class="btn btn-ghost btn-sm" data-map="me">' + icon('pin') + 'Autour de moi</button>' +
      '<div id="map-days"></div><div id="map-near"></div></aside></div>';
    return html;
  }

  async function initMap(box) {
    try { await loadLeaflet(); } catch (e) { box.innerHTML = '<p class="error pad">' + esc(e.message) + '</p>'; return; }
    const [from, to] = mapRange(box.dataset.range);
    const appts = S.data.appointments.filter((a) => a.status !== 'annule' && a.client_id && apptTouches(a, from, to)).sort((a, b) => a.start_at.localeCompare(b.start_at));
    const plan = toPlanClients();
    box.innerHTML = '<p class="muted pad">Placement des adresses…</p>';
    const pos = await geocodeMany(appts.map((a) => client(a.client_id)).concat(plan.map((x) => x.c)));
    if (!document.body.contains(box)) return;
    box.innerHTML = '';
    const map = L.map(box, { scrollWheelZoom: true }).setView([45.6154, 6.2872], 9);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
    const layers = { appts: L.layerGroup().addTo(map), signe: L.layerGroup().addTo(map), attente: L.layerGroup().addTo(map) };
    const bounds = [], missing = [];
    const nav = (p) => '<a href="https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng + '" target="_blank" rel="noopener">Itinéraire</a> · <a href="https://waze.com/ul?ll=' + p.lat + ',' + p.lng + '&navigate=yes" target="_blank" rel="noopener">Waze</a>';
    const els = (c) => { const e = elementsToClean(c); return e ? ' · ' + esc(e.short) : ''; };

    const byDay = {};
    appts.forEach((a) => {
      const c = client(a.client_id), p = pos.get(a.client_id), d = new Date(a.start_at);
      apptDays(a).filter((k) => k >= ymd(from) && parseYmd(k) < to).forEach((k) => (byDay[k] = byDay[k] || []).push(a));
      if (!p) { missing.push(c); return; }
      const color = DAY_COLORS[d.getDay()];
      const icn = L.divIcon({ className: '', html: '<span class="map-pin" style="--c:' + color + '">' + d.getDate() + '</span>', iconSize: [30, 30], iconAnchor: [15, 15] });
      L.marker([p.lat, p.lng], { icon: icn }).addTo(layers.appts).bindPopup('<b>' + esc(c.name) + '</b><br>' + esc(apptDateText(a)) + ' à ' + esc(fmtTime(a.start_at)) +
        '<br>' + esc(APPT_TYPES[a.type] || 'Rendez-vous') + els(c) + '<br>' + esc(fullAddress(c)) + '<br><a href="#/clients/' + c.id + '">Fiche</a> · ' + nav(p));
      bounds.push([p.lat, p.lng]);
    });
    plan.forEach((x) => {
      const p = pos.get(x.c.id);
      if (!p) { missing.push(x.c); return; }
      const color = x.kind === 'signe' ? '#f0752c' : '#b8c0cc';
      L.circleMarker([p.lat, p.lng], { radius: 8, color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.95 }).addTo(layers[x.kind])
        .bindPopup('<b>' + esc(x.c.name) + '</b><br>' + (x.kind === 'signe' ? 'Devis signé — à planifier' : 'Devis envoyé — en attente') + els(x.c) + '<br>' + esc(fullAddress(x.c)) +
          '<br><a href="#/clients/' + x.c.id + '">Fiche</a> · ' + nav(p));
      bounds.push([p.lat, p.lng]);
    });
    if (bounds.length) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
    setTimeout(() => map.invalidateSize(), 50);

    document.querySelectorAll('[data-layer]').forEach((cb) => cb.addEventListener('change', () => {
      const g = layers[cb.dataset.layer];
      if (cb.checked) g.addTo(map); else map.removeLayer(g);
    }));

    // Clients à caser les plus proches d'un ensemble de points
    const nearList = (title, points) => {
      const rows = plan.map((x) => { const p = pos.get(x.c.id); if (!p) return null; return { x, p, dist: Math.min(...points.map((q) => km(q, p))) }; })
        .filter((r) => r && r.dist <= 40).sort((a, b) => a.dist - b.dist).slice(0, 10);
      $('#map-near').innerHTML = '<h4 class="map-h">' + esc(title) + '</h4>' + (rows.length ? rows.map((r) =>
        '<a class="near-item" href="#/clients/' + r.x.c.id + '"><i class="dot" style="--c:' + (r.x.kind === 'signe' ? '#f0752c' : '#b8c0cc') + '"></i><span><b>' + esc(r.x.c.name) + '</b> · ' + esc(r.x.c.city || r.p.city || '') + els(r.x.c) + '</span><em>' + kmText(r.dist) + '</em></a>').join('')
        : '<p class="muted small">Aucun client à caser à moins de 40 km.</p>');
    };

    // Légende : un jour = une couleur ; cliquer un jour zoome dessus et liste les clients à caser autour
    $('#map-days').innerHTML = '<h4 class="map-h">Vos journées</h4>' + (Object.keys(byDay).length ? Object.entries(byDay).sort((x, y) => x[0].localeCompare(y[0])).map(([k, list]) => {
      const d = parseYmd(k);
      const towns = [...new Set(list.map((a) => (client(a.client_id) || {}).city).filter(Boolean))].join(', ');
      const am = list.some((a) => apptDays(a).length > 1 || isMorning(a.start_at)), pm = list.some((a) => apptDays(a).length > 1 || !isMorning(a.start_at));
      return '<button class="map-day" data-day="' + k + '"><span class="map-pin sm" style="--c:' + DAY_COLORS[d.getDay()] + '">' + d.getDate() + '</span><span><b>' + esc(d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })) + '</b> · ' + esc(towns || '—') +
        '<small>' + (!am ? 'matin libre' : !pm ? 'après-midi libre' : 'journée pleine') + '</small></span></button>';
    }).join('') : '<p class="muted small">Aucun rendez-vous sur cette période.</p>') +
      (missing.length ? '<p class="muted small">Non placés (adresse incomplète) : ' + missing.map((c) => '<a class="link" href="#/clients/' + c.id + '">' + esc(c.name) + '</a>').join(', ') + '</p>' : '');
    document.querySelectorAll('.map-day').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll('.map-day').forEach((x) => x.classList.toggle('on', x === b));
      const pts = byDay[b.dataset.day].map((a) => pos.get(a.client_id)).filter(Boolean);
      if (!pts.length) return;
      map.fitBounds(pts.map((p) => [p.lat, p.lng]), { padding: [60, 60], maxZoom: 11 });
      nearList('À caser près du ' + parseYmd(b.dataset.day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }), pts);
    }));

    const me = $('[data-map="me"]');
    if (me) me.addEventListener('click', () => {
      if (!navigator.geolocation) { toast('Position indisponible sur cet appareil', true); return; }
      me.disabled = true;
      navigator.geolocation.getCurrentPosition((g) => {
        me.disabled = false;
        const p = { lat: g.coords.latitude, lng: g.coords.longitude };
        L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#145a9e', fillOpacity: 1 }).addTo(map).bindPopup('Vous êtes ici').openPopup();
        map.setView([p.lat, p.lng], 11);
        nearList('À caser autour de vous', [p]);
      }, () => { me.disabled = false; toast('Autorisez la localisation pour utiliser « Autour de moi »', true); }, { enableHighAccuracy: false, timeout: 10000 });
    });
  }

  // ================================================================ routeur
  const view = () => $('#view');

  function currentRoute() {
    const raw = location.hash.slice(1) || '/';
    const [path, qs] = raw.split('?');
    return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(qs || '') };
  }

  function render() {
    if (!S.user) return renderLogin();
    if (!$('#view')) renderShell();
    const { parts, params } = currentRoute();
    const section = parts[0] || '';
    let html;
    try {
      if (section === 'agenda') html = viewAgenda(params);
      else if (section === 'clients' && parts[1]) html = viewClient(parts[1]);
      else if (section === 'clients') html = viewClients(params);
      else if (section === 'pipeline' && S.isAdmin()) html = viewPipeline();
      else if (section === 'rdv' && parts[1]) html = viewAppointment(parts[1]);
      else if (section === 'devis') html = viewQuoteEditor(parts[1] === 'nouveau' ? null : parts[1], params);
      else if (section === 'factures') html = viewInvoices(params);
      else if (section === 'synthese') html = viewSynthese(params);
      else if (section === 'carte') html = viewMap(params);
      else if (section === 'pub') html = viewAds(params);
      else if (section === 'chantiers') html = viewJobs(params);
      else if (section === 'facture') html = viewInvoiceEditor(parts[1] === 'nouvelle' ? null : parts[1], params);
      else if (section === 'site' && S.isAdmin()) html = viewSite(params);
      else if (section === 'equipe') html = viewTeam();
      else if (section === 'demo-paiement' && parts[1] && S.mode === 'demo') html = viewDemoCheckout(parts[1]);
      else if (section === 'reglages') html = viewSettings();
      else html = viewDashboard();
    } catch (e) {
      console.error(e);
      html = pageHead('Oups', '') + '<section class="card"><p class="pad">Cet écran n’a pas pu s’afficher (' + esc(e.message) + '). Les autres écrans restent utilisables.</p><p class="pad"><a class="link" href="#/">Retour à l’accueil</a></p></section>';
    }
    const scroll = window.scrollY;
    const sameRoute = view().dataset.route === location.hash;
    view().innerHTML = html;
    view().dataset.route = location.hash;
    window.scrollTo(0, sameRoute ? scroll : 0);
    document.querySelectorAll('.nav a').forEach((a) => {
      const target = a.getAttribute('href').slice(2).split('/')[0];
      a.classList.toggle('on', target === section || (target === '' && !['agenda', 'clients', 'pipeline', 'site', 'equipe', 'reglages', 'rdv', 'devis', 'factures', 'facture', 'synthese', 'carte', 'pub', 'chantiers'].includes(section)) || (target === 'agenda' && section === 'rdv') || (target === 'clients' && section === 'devis') || (target === 'factures' && section === 'facture'));
    });
    bindView();
  }

  function renderShell() {
    refreshChfRate();
    const admin = S.isAdmin();
    const items = [['', 'home', 'Accueil'], ['agenda', 'calendar', 'Agenda'], ['clients', 'users', 'Clients']];
    if (admin) items.push(['pipeline', 'columns', 'Pipeline'], ['chantiers', 'tool', 'Chantiers'], ['carte', 'pin', 'Carte'], ['factures', 'doc', 'Factures'], ['synthese', 'euro', 'Synthèse'], ['pub', 'chart', 'Publicité'], ['site', 'chart', 'Site web'], ['equipe', 'team', 'Équipe']);
    items.push(['reglages', 'settings', 'Réglages']);
    document.getElementById('app').innerHTML =
      '<aside class="sidebar"><div class="brand"><img src="icons/icon.svg" alt=""><div><b>Alpes Désembouage</b><span>CRM</span></div></div>' +
      '<nav class="nav">' + items.map(([h, i, l]) => '<a href="#/' + h + '">' + icon(i) + '<span>' + l + '</span></a>').join('') + '</nav>' +
      (S.mode === 'demo' ? '<div class="demo-flag">Mode démo</div>' : '') + '</aside>' +
      '<main id="view"></main>' +
      '<button class="fab" data-action="quick-add" aria-label="Ajouter">' + icon('plus') + '</button>';
    document.body.classList.toggle('is-tech', !admin);
  }

  function renderLogin(error) {
    document.body.classList.remove('is-tech');
    let body;
    if (S.mode === 'demo') {
      body = '<p class="muted">Mode démo : les données restent sur cet appareil. Choisissez un profil pour découvrir l\'application.</p>' +
        '<div class="demo-choices">' + S.data.profiles.filter((p) => p.active).map((p) =>
          '<button class="demo-choice" data-demo="' + p.id + '"><div class="avatar" style="--c:' + p.color + '">' + esc(p.full_name.charAt(0)) + '</div><div><b>' + esc(p.full_name) + '</b><span>' + (p.role === 'admin' ? 'Gérant · accès complet' : 'Technicien · ses RDV uniquement') + '</span></div></button>').join('') + '</div>';
    } else if (S.needPassword) {
      body = '<form class="login-form" data-kind="set-password"><p class="muted">Choisissez votre mot de passe pour activer votre compte.</p>' +
        '<label class="field"><span>Nouveau mot de passe</span><input type="password" name="password" minlength="8" required autocomplete="new-password"></label>' +
        '<button class="btn btn-primary btn-lg" type="submit">Valider</button></form>';
    } else {
      body = '<form class="login-form" data-kind="login">' +
        '<label class="field"><span>E-mail</span><input type="email" name="email" required autocomplete="username"></label>' +
        '<label class="field"><span>Mot de passe</span><input type="password" name="password" required autocomplete="current-password"></label>' +
        '<button class="btn btn-primary btn-lg" type="submit">Se connecter</button>' +
        '<button class="link-btn" type="button" data-action="forgot">Mot de passe oublié ?</button></form>';
    }
    document.getElementById('app').innerHTML = '<div class="login"><div class="login-card"><img src="icons/icon.svg" alt="" class="login-logo"><h1>Alpes Désembouage</h1><p class="login-sub">Suivi clients & interventions</p>' +
      (error ? '<p class="error">' + esc(error) + '</p>' : '') + body + '</div></div>';

    document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', async () => {
      S.signInDemo(b.dataset.demo);
      await S.loadAll();
      location.hash = '#/';
      renderShell();
      render();
    }));
    const form = $('.login-form');
    if (form) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('[type=submit]', form); btn.disabled = true;
      try {
        if (form.dataset.kind === 'set-password') {
          await S.setPassword(form.elements.password.value);
          const { data } = await S.sb.auth.getSession();
          await S._loadProfile(data.session.user);
        } else {
          await S.signIn(form.elements.email.value.trim(), form.elements.password.value);
        }
        await S.loadAll();
        location.hash = '#/';
        renderShell();
        render();
      } catch (err) { renderLogin(err.message); }
    });
    const forgot = $('[data-action=forgot]');
    if (forgot) forgot.addEventListener('click', async () => {
      const email = $('.login-form').elements.email.value.trim();
      if (!email) { renderLogin('Saisissez votre e-mail puis cliquez sur « Mot de passe oublié ».'); return; }
      try { await S.resetPassword(email); toast('E-mail de réinitialisation envoyé'); } catch (err) { renderLogin(err.message); }
    });
  }

  // ================================================================ interactions
  function bindView() {
    bindQuoteEditor();
    document.querySelectorAll('tr[data-href]').forEach((tr) => tr.addEventListener('click', () => { location.hash = tr.dataset.href; }));
    const siteBox = $('#site-stats');
    if (siteBox) loadSiteStats(siteBox);
    const board = $('.board');
    if (board) bindBoardScroll(board);
    const nearBox = $('#nearby-box');
    if (nearBox) loadNearby(nearBox);
    const mapBox = $('#map-box');
    if (mapBox) initMap(mapBox);
    const visitsBox = $('#client-visits');
    if (visitsBox) loadClientVisits(visitsBox);
    const search = $('#client-search');
    if (search) {
      search.addEventListener('input', () => {
        const { params } = currentRoute();
        if (search.value) params.set('q', search.value); else params.delete('q');
        const qs = params.toString();
        history.replaceState(null, '', '#/clients' + (qs ? '?' + qs : ''));
        const pos = search.selectionStart;
        render();
        const s2 = $('#client-search'); s2.focus(); s2.setSelectionRange(pos, pos);
      });
    }

    const noteForm = $('.note-form');
    if (noteForm) noteForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = noteForm.elements.content.value.trim();
      if (!content) return;
      await guard(() => logActivity(noteForm.dataset.client, noteForm.elements.type.value, content));
      render();
    });

    const reportForm = $('.report-form');
    if (reportForm) reportForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await guard(() => S.update('appointments', reportForm.dataset.appt, { report: reportForm.elements.report.value.trim() }));
      toast('Compte-rendu enregistré');
    });

    document.querySelectorAll('.settings-form').forEach((form) => form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const out = {};
      Array.from(form.elements).forEach((el) => { if (el.name) out[el.name] = el.value.trim(); });
      if (form.dataset.kind === 'bank') {
        out.iban = out.iban.replace(/\s/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
        out.bic = out.bic.replace(/\s/g, '').toUpperCase();
        if (out.iban && !ibanValid(out.iban)) { toast('IBAN invalide : vérifiez la saisie.', true); return; }
      }
      if (form.dataset.kind === 'email') out.script_url = out.script_url.replace(/\s/g, '');
      if (form.dataset.kind === 'email' && out.script_url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(out.script_url)) {
        toast("L'URL doit ressembler à https://script.google.com/macros/s/…/exec", true); return;
      }
      if (form.dataset.kind === 'notify') out.ntfy_topic = out.ntfy_topic.replace(/[^\w-]/g, '');
      if (form.dataset.kind === 'quote') {
        out.validity_days = Math.max(1, parseInt(out.validity_days, 10) || 30);
        out.vat_rate = Number(String(out.vat_rate).replace(',', '.')) || 10;
      }
      const key = { company: 'company', quote: 'company', bank: 'bank', sms: 'sms_templates', email: 'email', notify: 'notify', qmail: 'quote_email_templates' }[form.dataset.kind];
      // Les réglages « entreprise » et « mentions des devis » partagent le même enregistrement : on fusionne.
      if (key === 'company') Object.keys(out).forEach((k) => { if (out[k] === '' && form.elements[k] && form.elements[k].dataset.keepDefault) delete out[k]; });
      await guard(() => S.saveSetting(key, ['company', 'email'].includes(key) ? Object.assign({}, S.data.settings[key] || {}, out) : out));
      toast('Réglages enregistrés');
      render();
    }));

    // Agenda affiché : on récupère le calendrier iPhone de la semaine (au plus une fois par minute)
    const week = $('.week');
    if (week && calMine() && Date.now() - (calPulled[week.dataset.from] || 0) > 60000) {
      calPulled[week.dataset.from] = Date.now();
      calPull(new Date(week.dataset.from), new Date(week.dataset.to))
        .then((changed) => { if (changed && $('.week') && $('.week').dataset.from === week.dataset.from && !modal.open) render(); })
        .catch((e) => toast('Calendrier iPhone indisponible : ' + e.message, true));
    }

    const nextN = $('#next-quote-n');
    if (nextN) S.getQuoteCounter().then((n) => {
      const d = new Date();
      nextN.textContent = 'DEV-' + d.getFullYear() + '/' + pad(d.getMonth() + 1) + '-' + String((n || 0) + 1).padStart(4, '0');
    }).catch(() => { nextN.textContent = '(à activer : exécutez devis.sql dans Supabase)'; });

    const backupBox = $('#backup-status');
    if (backupBox) S.backupStatus().then((st) => {
      const last = st && st.last_backup ? new Date(st.last_backup) : null;
      const late = !last || Date.now() - last.getTime() > 8 * 86400000;
      backupBox.innerHTML = last ? 'Dernière sauvegarde : <b>' + esc(fmt(last.toISOString(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</b>'
        : (st && st.has_secret ? 'Clé enregistrée — aucune sauvegarde reçue pour l’instant.' : 'Pas encore configurée.');
      const badge = $('#backup-badge');
      if (badge) { badge.textContent = last && !late ? 'Active' : last ? 'En retard' : 'Non réglée'; badge.style.setProperty('--c', last && !late ? '#1f9d55' : last ? '#b3261e' : '#8a94a3'); }
    }).catch(() => { backupBox.textContent = '(à activer : exécutez sauvegarde.sql dans Supabase)'; });

    const nextInv = $('#next-inv-n');
    if (nextInv) {
      const y = new Date().getFullYear();
      S.getCounter('facture').then((n) => { nextInv.textContent = 'FAC-' + y + '-' + String((n || 0) + 1).padStart(4, '0'); }).catch(() => { nextInv.textContent = '(à activer : exécutez factures.sql)'; });
      S.getCounter('avoir').then((n) => { $('#next-av-n').textContent = 'AV-' + y + '-' + String((n || 0) + 1).padStart(4, '0'); }).catch(() => {});
    }

    const cgvInput = $('#cgv-file');
    if (cgvInput) cgvInput.addEventListener('change', async () => {
      const file = cgvInput.files[0];
      if (!file) return;
      await guard(async () => {
        const path = await S.uploadCgv(file);
        await S.saveSetting('cgv', { path, name: file.name, uploaded_at: new Date().toISOString() });
      });
      toast('CGV enregistrées'); render();
    });

    // Glisser-déposer du pipeline
    let dragId = null;
    document.querySelectorAll('.pcard').forEach((el) => {
      el.addEventListener('dragstart', (e) => { dragId = el.dataset.id; e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
      el.addEventListener('dragend', () => el.classList.remove('dragging'));
    });
    document.querySelectorAll('.col').forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', async (e) => {
        e.preventDefault(); col.classList.remove('over');
        const c = client(dragId);
        if (c && c.status !== col.dataset.status) { await guard(() => setClientStatus(c, col.dataset.status)); render(); }
      });
    });
  }

  const actions = {
    'new-client': () => editClient(),
    'edit-client': (el) => editClient(client(el.dataset.client)),
    'new-appt': (el) => editAppointment(null, el.dataset.client ? { client_id: el.dataset.client } : null),
    'new-appt-near': (el) => { const d = parseYmd(el.dataset.day); d.setHours(el.dataset.half === 'pm' ? 13 : 8, 0, 0, 0); editAppointment(null, { client_id: el.dataset.client, start_at: d.toISOString() }); },
    'new-appt-day': (el) => { const d = parseYmd(el.dataset.day); d.setHours(9, 0, 0, 0); editAppointment(null, { start_at: d.toISOString() }); },
    'edit-appt': (el) => editAppointment(S.data.appointments.find((a) => a.id === el.dataset.appt)),
    'new-quote': (el) => editQuote(null, el.dataset.client),
    'edit-quote': (el) => editQuote(S.data.quotes.find((q) => q.id === el.dataset.quote)),
    'open-quote': (el) => quoteSheet(S.data.quotes.find((q) => q.id === el.dataset.quote)),
    'sms': (el) => { const a = el.dataset.appt && S.data.appointments.find((x) => x.id === el.dataset.appt); smsSheet(client(el.dataset.client), { appt: a }, a ? 'rappel' : null); },
    'sms-quote': (el) => { const q = S.data.quotes.find((x) => x.id === el.dataset.quote); smsSheet(client(q.client_id), { quote: q }, 'relance_devis'); },
    'sms-service': (el) => smsSheet(client(el.dataset.client), {}, 'entretien'),
    'client-status': null,
    'agenda-tech': null,
    'quick-add': () => {
      if (!S.isAdmin()) return editClient();
      openSheet('Ajouter', '<div class="quick"><button class="btn btn-ghost btn-lg" data-q="client">' + icon('users') + 'Nouveau prospect / client</button><button class="btn btn-ghost btn-lg" data-q="appt">' + icon('calendar') + 'Nouveau rendez-vous</button></div>', (root) => {
        $('[data-q=client]', root).addEventListener('click', () => { closeModal(); editClient(); });
        $('[data-q=appt]', root).addEventListener('click', () => { closeModal(); editAppointment(); });
      });
    },
    'appt-step': async (el) => {
      const a = S.data.appointments.find((x) => x.id === el.dataset.appt);
      const to = el.dataset.to, c = client(a.client_id);
      if (to === 'annule' && el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = "Confirmer l'annulation ?"; return; }
      await guard(async () => {
        await S.update('appointments', a.id, { status: to });
        if (to === 'termine' && c) {
          await logActivity(c.id, 'visite', APPT_TYPES[a.type] + ' terminé(e)' + (a.report ? ' — ' + a.report : ''));
          if (SERVICE_TYPES.includes(a.type)) await S.update('clients', c.id, { last_service_date: ymd(new Date(a.start_at)) });
          if ((SERVICE_TYPES.includes(a.type) || a.type === 'sav') && !isDone(client(c.id))) await setClientStatus(client(c.id), 'client', 'intervention réalisée');
        } else if (to === 'annule' && c) {
          await logActivity(c.id, 'note', 'RDV du ' + fmtDate(a.start_at) + ' annulé');
          await revertRdvStatus(c.id);
        }
      });
      toast('Statut : ' + APPT_STATUS[to].label);
      render();
      const fresh = S.data.appointments.find((x) => x.id === a.id);
      calPush(fresh); // statut (annulé, terminé…) répercuté sur le calendrier iPhone
      // Intervention terminée et rien d'encaissé : on propose directement l'encaissement.
      if (to === 'termine' && c && !S.data.payments.some((p) => p.appointment_id === a.id && p.status !== 'annule')) collectPayment(client(c.id), fresh);
      else if (el.dataset.tpl && c && c.phone) smsSheet(client(c.id), { appt: fresh }, el.dataset.tpl);
    },
    'new-member': () => openForm({
      title: 'Ajouter un membre (démo)',
      fields: [{ name: 'full_name', label: 'Nom', required: true }, { name: 'phone', label: 'Téléphone', type: 'tel' }, { name: 'role', label: 'Rôle', type: 'select', options: { technicien: 'Technicien', admin: 'Gérant' } }, { name: 'color', label: "Couleur dans l'agenda", type: 'color', default: '#1f9d55' }],
      onSubmit: async (v) => { v.active = true; await S.insert('profiles', v); toast('Membre ajouté'); }
    }),
    'edit-member': (el) => {
      const p = profile(el.dataset.id);
      openForm({
        title: 'Modifier ' + p.full_name,
        fields: [{ name: 'full_name', label: 'Nom', required: true }, { name: 'phone', label: 'Téléphone', type: 'tel' },
          { name: 'role', label: 'Rôle', type: 'select', options: { technicien: 'Technicien', admin: 'Gérant' }, half: true },
          { name: 'active', label: 'Accès', type: 'select', options: { true: 'Actif', false: 'Désactivé' }, half: true },
          { name: 'color', label: "Couleur dans l'agenda", type: 'color' }],
        values: Object.assign({}, p, { active: String(p.active) }),
        onSubmit: async (v) => {
          v.active = v.active === 'true';
          if (p.id === S.user.id && (v.role !== 'admin' || !v.active)) throw new Error('Vous ne pouvez pas retirer vos propres droits de gérant.');
          await S.update('profiles', p.id, v);
          toast('Membre mis à jour');
        }
      });
    },
    'synth-export': (el) => { exportSynthese(el.dataset.year, el.dataset.detail === '1'); toast('Fichier téléchargé'); },
    'export-csv': () => {
      const cols = ['name', 'type', 'company', 'phone', 'email', 'address', 'postal_code', 'city', 'country', 'source', 'status', 'heating_type', 'boiler_brand', 'emitter_type', 'radiators_count', 'loops_count', 'last_service_date', 'notes', 'created_at'];
      const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const csv = String.fromCharCode(0xFEFF) + cols.join(';') + '\n' + S.data.clients.map((c) => cols.map((k) => cell(k === 'status' ? STATUS[c.status].label : c[k])).join(';')).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'clients-' + ymd(new Date()) + '.csv';
      a.click();
    },
    'reset-demo': async (el) => {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer : tout effacer ?'; return; }
      S.resetDemo(); await S.signOut(); await S.loadAll(); location.hash = '#/'; render(); toast('Démo réinitialisée');
    },
    'follow-up': async (el) => {
      const c = client(el.dataset.client), type = el.dataset.type;
      const label = FOLLOW_UPS.find((f) => f[0] === type)[1];
      await guard(async () => {
        await logActivity(c.id, type, label);
        // Un premier contact tenté fait passer le nouveau prospect en « Contacté ».
        if (c.status === 'nouveau') await setClientStatus(c, 'contacte');
      });
      render();
      // Pas joint : on propose tout de suite de programmer le prochain rappel.
      if (type === 'joint') toast(label + ' — noté');
      else askReminder(client(c.id), label + ' — noté. Quand le recontacter ?');
    },
    'job-plan': (el) => editAppointment(null, { client_id: el.dataset.client, type: 'desembouage' }),
    'job-done': async (el) => {
      const a = S.data.appointments.find((x) => x.id === el.dataset.appt);
      if (!a) return;
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer : intervention faite ?'; return; }
      await guard(() => finishAppointment(a));
      toast('Intervention marquée comme faite'); render();
    },
    'job-invoice': (el) => {
      const j = el.dataset.job ? jobsList().find((x) => x.key === el.dataset.job) : null;
      editor = null;
      if (!j) { location.hash = '#/facture/nouvelle?client=' + el.dataset.client + (el.dataset.quote ? '&quote=' + el.dataset.quote : ''); return; }
      if (j.inv) { location.hash = '#/facture/' + j.inv.id; return; } // brouillon déjà commencé
      location.hash = '#/facture/nouvelle?client=' + j.c.id + (j.q ? '&quote=' + j.q.id : '') + '&mode=' + encodeURIComponent(PAY_METHODS[j.pays[0].method]) + '&date=' + ymd(new Date(payDate(j)));
      setTimeout(() => {
        const total = editor ? toEur(editor.q, QuotePdf.computeTotals(editor.q.lines, vatFor(editorCur())).ttc) : j.received;
        toast(Math.abs(j.received - total) > 0.01 ? 'Attention : vous avez reçu ' + fmtMoney2(j.received) + '. Ajustez le prix de la facture si besoin.' : 'Vérifiez la facture puis cliquez sur « Émettre la facture »', Math.abs(j.received - total) > 0.01);
      }, 500);
    },
    'job-unpay': async (el) => {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer : annuler ce paiement ?'; return; }
      const j = jobsList().find((x) => x.key === el.dataset.job);
      if (!j) return;
      await guard(async () => {
        for (const p of j.pays) await S.update('payments', p.id, { status: 'annule' });
        await logActivity(j.c.id, 'note', 'Paiement annulé (saisie par erreur) : ' + fmtMoney2(j.received));
        if (isDone(client(j.c.id))) await setClientStatus(client(j.c.id), 'client', 'paiement annulé');
      });
      toast('Paiement annulé'); render();
    },

    'job-paid': (el) => {
      const inv = S.data.invoices.find((x) => x.id === el.dataset.invoice);
      if (!inv) return;
      if (inv.status === 'brouillon') { invoiceSheet(inv); return; }
      openForm({
        title: 'Facture ' + inv.number + ' payée',
        fields: [{ name: 'payment_method', label: 'Moyen de paiement', type: 'select', options: PAY_MODES, half: true }, { name: 'paid_at', label: 'Date du règlement', type: 'date', required: true, half: true }],
        values: { payment_method: 'Virement', paid_at: ymd(new Date()) },
        onSubmit: async (v) => {
          await S.update('invoices', inv.id, { status: 'payee', paid_at: v.paid_at, payment_method: v.payment_method });
          await markClientDone(inv.client_id);
          if (inv.client_id) await logActivity(inv.client_id, 'note', 'Facture ' + inv.number + ' payée (' + v.payment_method.toLowerCase() + ', ' + fmtInv(inv) + ')');
          toast('Marqué comme payé');
        }
      });
    },
    // Payé avant d'avoir fait la facture : on prépare directement la facture « acquittée »
    // Règlement reçu avant la facture : le chantier est terminé et compté, la facture reste à faire
    'job-paid-noinv': (el) => {
      const j = jobsList().find((x) => x.key === el.dataset.job);
      if (!j) return;
      openForm({
        title: 'Payé, facture plus tard — ' + j.c.name,
        fields: [
          { name: 'amount', label: 'Montant reçu (€)', type: 'number', step: '0.01', required: true, inputmode: 'decimal', half: true },
          { name: 'method', label: 'Moyen de paiement', type: 'select', options: PAY_METHODS, half: true },
          { name: 'date', label: 'Date du règlement', type: 'date', required: true, half: true }
        ],
        values: { amount: j.amount || null, method: 'especes', date: ymd(new Date()) },
        submitLabel: 'Marquer comme payé',
        onSubmit: async (v) => {
          if (!(v.amount > 0)) throw new Error('Montant invalide.');
          // La base n'accepte un nouveau paiement qu'« en attente » : on le crée, puis on le valide
          const p = await S.insert('payments', { client_id: j.c.id, appointment_id: j.appt ? j.appt.id : null, amount: Math.round(v.amount * 100) / 100, method: v.method, status: 'en_attente',
            reference: j.q ? payRef(j.q) : newReference(), description: 'Désembouage — ' + j.c.name, created_by: S.user.id });
          await S.update('payments', p.id, { status: 'paye', paid_at: new Date(v.date + 'T12:00:00').toISOString() });
          if (j.appt && j.appt.status !== 'termine' && new Date(j.appt.start_at) < new Date() && apptLastDay(j.appt) <= new Date()) await finishAppointment(j.appt);
          await logActivity(j.c.id, 'note', 'Paiement reçu (' + PAY_METHODS[v.method].toLowerCase() + ') : ' + fmtMoney2(v.amount) + ' — facture à faire');
          await setClientStatus(client(j.c.id), 'termine', 'payé, facture à faire');
          toast('Chantier payé : la facture reste à faire');
        }
      });
    },
    'backup-key': async (el) => {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer : nouvelle clé (l’ancienne ne marchera plus) ?'; return; }
      const secret = Array.from(crypto.getRandomValues(new Uint8Array(32))).map((b) => b.toString(16).padStart(2, '0')).join('');
      try { await guard(() => S.setBackupSecret(secret)); } catch (e) { return; }
      // La clé n'est affichée qu'une fois : elle n'est lisible par personne dans le CRM (coffre privé)
      openSheet('Clé de sauvegarde', '<p>Copiez cette clé et collez-la dans le script Google, à la place de <b>COLLER_ICI_LA_CLE_DE_SAUVEGARDE</b>.</p>' +
        '<label class="field"><span>Clé (affichée une seule fois)</span><div class="inline"><input value="' + esc(secret) + '" readonly><button type="button" class="btn btn-ghost btn-sm" data-action="copy-field">' + icon('copy') + '</button></div></label>' +
        '<p class="muted small">Si vous la perdez, générez-en simplement une nouvelle et remplacez-la dans le script.</p>');
    },
    'ads-secret': async () => {
      const secret = Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, '0')).join('');
      await guard(() => S.saveSetting('ads', Object.assign({}, S.data.settings.ads || {}, { secret })));
      toast('Clé générée : copiez-la dans le script Google Ads'); render();
    },
    'fb-spend': () => {
      const d = new Date(); d.setDate(1);
      openForm({
        title: 'Dépense Facebook / Instagram',
        fields: [{ name: 'month', label: 'Mois', type: 'month', required: true, half: true }, { name: 'cost', label: 'Montant dépensé (€)', type: 'number', step: '0.01', required: true, half: true, inputmode: 'decimal' },
          { name: 'fee', label: 'Honoraires de l’agence ce mois (€, facultatif)', type: 'number', step: '0.01', inputmode: 'decimal' }],
        values: { month: ymd(d).slice(0, 7) },
        onSubmit: async (v) => {
          await S.saveAdSpend('facebook', v.month + '-01', v.cost);
          if (v.fee != null) await S.saveAdSpend('facebook', v.month + '-01', v.fee, AGENCY);
          toast('Dépense enregistrée');
        }
      });
    },
    'qmail-reset': async () => { await guard(() => S.saveSetting('quote_email_templates', {})); toast('Textes par défaut rétablis'); render(); },
    'sig-save': async () => {
      const html = sanitizeHtml($('#sig-editor').innerHTML);
      await guard(() => S.saveSetting('email', Object.assign({}, emailCfg(), { signature_html: html })));
      toast('Signature enregistrée'); render();
    },
    'sig-default': () => { $('#sig-editor').innerHTML = defaultSignatureHtml(); toast('Signature par défaut : pensez à enregistrer'); },
    // Changer la devise du devis / de la facture en cours : les forfaits reprennent leur tarif, le reste est converti
    'q-cur': (el) => {
      const from = editorCur(), to = el.dataset.cur;
      if (from === to) return;
      editor.cur = to;
      editor.q.lines.forEach((l) => {
        const item = catalog().find((x) => x.label === l.label);
        const p = Number(l.price_ttc) || 0;
        l.price_ttc = item ? priceIn(item, to) : Math.round(to === 'CHF' ? p / chf().fx : p * chf().fx);
        setLineCur(l, to);
      });
      render();
    },
    'chf-prices': () => openForm({
      title: 'Tarifs pour la Suisse',
      fields: [
        { name: 'base', label: 'Forfait 5 éléments (CHF)', type: 'number', step: '0.01', required: true, half: true, inputmode: 'decimal' },
        { name: 'extra', label: 'Élément supplémentaire (CHF)', type: 'number', step: '0.01', required: true, half: true, inputmode: 'decimal' }
      ],
      values: { base: chf().base, extra: chf().extra },
      onSubmit: async (v) => { await S.saveSetting('chf', Object.assign({}, S.data.settings.chf || {}, { base: v.base, extra: v.extra })); toast('Tarifs suisses enregistrés'); }
    }),
    'cat-new': () => editCatalogItem(null),
    'cat-edit': (el) => editCatalogItem(catalog().find((x) => x.id === el.dataset.id)),
    'counter-edit': async (el) => {
      const key = el.dataset.key || 'devis';
      const current = await guard(() => S.getCounter(key));
      const what = { devis: 'devis', facture: 'factures' }[key];
      openForm({
        title: 'Numérotation des ' + what,
        fields: [{ name: 'last', label: 'Dernier numéro utilisé', type: 'number', required: true,
          hint: key === 'facture'
            ? 'La prochaine facture prendra ce numéro + 1 (FAC-' + new Date().getFullYear() + '-…). Pour continuer la suite de votre ancien logiciel, indiquez son dernier numéro ; sinon laissez 0 pour démarrer une nouvelle série.'
            : 'Le prochain devis prendra ce numéro + 1. À ne modifier que pour rester aligné avec vos anciens devis.' }],
        values: { last: current },
        onSubmit: async (v) => {
          const n = Math.max(0, Math.round(v.last));
          if (key === 'facture' && n < current && S.data.invoices.some((x) => x.number)) throw new Error('Impossible de revenir en arrière : des factures ont déjà été émises avec ces numéros.');
          await S.setCounter(key, n); toast('Numérotation mise à jour');
        }
      });
    },
    'new-invoice': (el) => {
      // Devis accepté sans facture : on propose de partir de ce devis
      const cid = el.dataset.client;
      const q = S.data.quotes.filter((x) => x.client_id === cid && x.status === 'accepte' && !S.data.invoices.some((i) => i.quote_id === x.id && i.kind === 'facture'))
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
      editor = null;
      location.hash = '#/facture/nouvelle?client=' + cid + (q ? '&quote=' + q.id : '');
      if (q) setTimeout(() => toast('Facture préparée à partir du devis ' + (q.reference || '')), 300);
    },
    'open-invoice': (el) => invoiceSheet(S.data.invoices.find((x) => x.id === el.dataset.id)),
    'inv-preview': async (el) => {
      el.disabled = true;
      try {
        const e = editor.q, t = QuotePdf.computeTotals(e.lines, vatFor(editorCur()));
        const ref = editor.refId ? S.data.invoices.find((x) => x.id === editor.refId) : null;
        const bytes = await guard(() => QuotePdf.build(Object.assign({}, e, { reference: '(numéro attribué à l’émission)', issue_date: ymd(new Date()), paid_at: e.paid_method ? (e.paid_at || ymd(new Date())) : null,
          payment_method: e.paid_method, total_ttc: t.ttc, ref_number: ref ? ref.number : '' }), clientSnapshot(client(editor.clientId)), docCompany(e, pdfCompany()), { kind: editor.kind }));
        window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank');
      } catch (e) { /* déjà signalé */ }
      el.disabled = false;
    },
    'inv-save': async (el) => {
      el.disabled = true;
      try { const row = await guard(saveInvoiceDraft); toast('Brouillon enregistré'); history.replaceState(null, '', '#/facture/' + row.id); render(); } catch (e) { el.disabled = false; }
    },
    'inv-issue': async (el) => {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer : émettre (définitif) ?'; return; }
      el.disabled = true; el.textContent = 'Émission…';
      try {
        const row = await guard(issueInvoice);
        editor = null;
        toast(invTitle(row) + ' émis' + (row.kind === 'avoir' ? '' : 'e'));
        location.hash = row.client_id ? '#/clients/' + row.client_id : '#/factures';
        setTimeout(() => invoiceSheet(row), 200);
      } catch (e) { el.disabled = false; el.dataset.confirm = ''; el.textContent = 'Réessayer l’émission'; }
    },
    'new-crm-quote': (el) => { editor = null; location.hash = '#/devis/nouveau?client=' + el.dataset.client; },
    'q-kind': (el) => {
      editor.kind = el.dataset.kind;
      editor.q.title = QUOTE_KINDS[editor.kind].title;
      editor.q.lines = linesFor(editor.kind, editor.rad, editor.loops, editorCur());
      render();
    },
    'q-generate': () => {
      if (!editor.kind) editor.kind = 'radiateurs';
      editor.q.lines = linesFor(editor.kind, editor.rad, editor.loops, editorCur());
      editor.q.title = editor.q.title || QUOTE_KINDS[editor.kind].title;
      render(); toast('Lignes remplies');
    },
    'q-del-line': (el) => { editor.q.lines.splice(Number(el.dataset.i), 1); render(); },
    'q-preview': async (el) => {
      el.disabled = true;
      try {
        const bytes = await guard(() => QuotePdf.build(Object.assign({}, editor.q, { reference: editor.q.reference || '(numéro attribué à l’enregistrement)' }), client(editor.clientId), docCompany(editor.q, company())));
        window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank');
      } catch (e) { /* déjà signalé */ }
      el.disabled = false;
    },
    'q-save': async (el) => {
      el.disabled = true;
      try {
        const row = await guard(saveEditor);
        toast('Brouillon ' + row.reference + ' enregistré');
        history.replaceState(null, '', '#/devis/' + row.id); render();
      } catch (e) { el.disabled = false; }
    },
    'q-finalize': async (el) => {
      el.disabled = true; el.textContent = 'Création du PDF…';
      try {
        const row = await guard(async () => {
          const saved = await saveEditor();
          const bytes = await quotePdfBytes(saved);
          return S.uploadQuotePdf(saved, new File([bytes], quoteFileName(saved), { type: 'application/pdf' }));
        });
        editor = null;
        location.hash = '#/clients/' + row.client_id;
        setTimeout(() => quoteSheet(row), 150);
      } catch (e) { el.disabled = false; el.textContent = 'Valider et envoyer'; }
    },
    'q-download': async (el) => {
      const q = S.data.quotes.find((x) => x.id === el.dataset.quote);
      const bytes = await guard(() => (q.pdf_path ? S.getQuotePdf(q.pdf_path) : quotePdfBytes(q)));
      window.SignedPdf.download(bytes, quoteFileName(q));
    },
    'copy-field': (el) => {
      const input = el.parentNode.querySelector('input');
      if (!input.value) { toast('Rien à copier pour le moment.', true); return; }
      navigator.clipboard.writeText(input.value).then(() => toast('Copié'), () => toast('Copie impossible', true));
    },
    'gen-secret': async () => {
      const secret = Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, '0')).join('');
      await guard(() => S.saveSetting('email', Object.assign({}, emailCfg(), { secret })));
      toast('Clé générée'); render();
    },
    'test-email': async (el) => {
      el.disabled = true;
      try {
        const r = await guard(() => callMailScript({ test: true }));
        toast('Connexion OK : envoi depuis ' + (r.from || 'votre Gmail') + ' (' + r.quota + ' e-mails restants aujourd’hui)');
      } catch (e) { /* message déjà affiché */ }
      el.disabled = false;
    },
    'gen-topic': async () => {
      const topic = 'alpes-crm-' + Array.from(crypto.getRandomValues(new Uint8Array(9))).map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 16);
      await guard(() => S.saveSetting('notify', { ntfy_topic: topic }));
      toast('Sujet généré : abonnez-vous-y dans ntfy'); render();
    },
    'test-ntfy': async () => {
      const topic = (S.data.settings.notify || {}).ntfy_topic;
      try {
        const r = await fetch('https://ntfy.sh', { method: 'POST', body: JSON.stringify({ topic, title: 'Test CRM Alpes Désembouage', message: 'Les alertes « nouveau prospect » fonctionnent.', tags: ['white_check_mark'] }) });
        if (!r.ok) throw new Error();
        toast('Notification envoyée : vérifiez votre téléphone');
      } catch (e) { toast("Envoi de la notification impossible.", true); }
    },
    'cgv-preview': async (el) => {
      el.disabled = true;
      try {
        const bytes = await guard(async () => window.CgvPdf.build(company(), await QuotePdf.logoPng()));
        window.SignedPdf.download(bytes, 'CGV-' + company().name.replace(/[^\w]+/g, '-') + '.pdf');
      } catch (e) { /* déjà signalé */ }
      el.disabled = false;
    },
    'cgv-generate': async (el) => {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer : remplacer les CGV actuelles ?'; return; }
      el.disabled = true; el.textContent = 'Génération…';
      try {
        await guard(async () => {
          const bytes = await window.CgvPdf.build(company(), await QuotePdf.logoPng());
          const name = 'CGV ' + company().name + ' (' + new Date().toLocaleDateString('fr-FR') + ').pdf';
          const path = await S.uploadCgv(new File([bytes], name, { type: 'application/pdf' }));
          await S.saveSetting('cgv', { path, name, uploaded_at: new Date().toISOString(), generated: true });
        });
        toast('CGV à jour enregistrées : elles seront jointes aux prochains devis');
        render();
      } catch (e) { el.disabled = false; el.textContent = 'Utiliser ce modèle comme CGV'; }
    },
    'view-cgv': async () => {
      const bytes = await guard(() => S.getQuotePdf(S.data.settings.cgv.path));
      window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank');
    },
    'cal-link': (el) => {
      const ev = calExternal[el.dataset.id];
      if (!ev) return;
      const text = (ev.title || '') + ' ' + (ev.description || '') + ' ' + (ev.location || '');
      const c = guessClient(text);
      const dur = Math.round((new Date(ev.end) - new Date(ev.start)) / 60000);
      editAppointment(null, {
        client_id: c ? c.id : '', start_at: ev.start, duration_min: Math.max(15, dur), type: guessType(text), status: 'confirme',
        technician_id: calCfg().profile_id, notes: [ev.title, ev.description].filter(Boolean).join('\n'), gcal_event_id: ev.id
      });
      if (!c) setTimeout(() => toast('Client non reconnu : choisissez-le dans la liste (ou créez sa fiche d’abord).', true), 300);
    },
    'cal-refresh': async (el) => {
      const w = $('.week');
      el.disabled = true;
      try {
        await guard(() => calPull(new Date(w ? w.dataset.from : Date.now()), new Date(w ? w.dataset.to : Date.now() + 7 * 86400000)));
        toast('Agenda synchronisé avec l’iPhone'); render();
      } catch (e) { el.disabled = false; }
    },
    'cal-enable': async () => {
      await guard(async () => {
        await callMailScript({ action: 'cal_test' });
        await S.saveSetting('calendar', { enabled: true, profile_id: S.user.id });
      });
      toast('Synchronisation activée pour ' + S.user.full_name); render();
    },
    'cal-disable': async (el) => {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer la désactivation ?'; return; }
      await guard(() => S.saveSetting('calendar', Object.assign({}, calCfg(), { enabled: false })));
      toast('Synchronisation désactivée'); render();
    },
    'cal-push-all': async (el) => {
      const todo = S.data.appointments.filter((a) => calOwns(a) && a.status !== 'annule' && new Date(a.start_at) > addDays(new Date(), -1));
      el.disabled = true;
      for (let i = 0; i < todo.length; i++) { el.textContent = 'Envoi ' + (i + 1) + ' / ' + todo.length + '…'; await calPush(S.data.appointments.find((x) => x.id === todo[i].id)); }
      toast(todo.length + ' rendez-vous envoyé(s) vers le calendrier iPhone'); render();
    },
    'sms-relance': (el) => smsSheet(client(el.dataset.client), {}, 'relance_prospect'),
    'email': (el) => {
      const c = client(el.dataset.client);
      // Téléphone absent / incomplet ou adresse manquante : on propose d'office la demande de coordonnées
      const missing = String(c.phone || '').replace(/\D/g, '').length < 10 || !c.address;
      // Rendez-vous à confirmer : celui de la page ouverte, sinon le prochain prévu pour ce client
      const appt = (el.dataset.appt && S.data.appointments.find((x) => x.id === el.dataset.appt)) ||
        S.data.appointments.filter((x) => x.client_id === c.id && !['annule', 'termine'].includes(x.status) && new Date(x.start_at) > new Date())
          .sort((x, y) => x.start_at.localeCompare(y.start_at))[0];
      const tpls = [
        { label: 'Message libre', subject: company().name, text: 'Bonjour ' + c.name + ',' + emailSignature() },
        { label: 'Demande de coordonnées', subject: 'Votre demande de devis — ' + company().name, text: contactRequestText(), preferred: missing && !el.dataset.appt }
      ];
      tpls.push(tarifTemplate(c));
      if (appt && appt.status !== 'annule') tpls.push({ label: 'Confirmation de rendez-vous', subject: 'Confirmation de votre rendez-vous — ' + company().name, text: apptConfirmText(appt, c), preferred: !!el.dataset.appt });
      emailSheet(c, { subject: company().name, templates: tpls });
    },
    'reminder': (el) => askReminder(client(el.dataset.client)),
    'reminder-done': async (el) => {
      const c = client(el.dataset.client);
      await guard(() => S.update('clients', c.id, { next_action_at: null, next_action_note: '' }));
      toast('Rappel terminé');
      render();
      if (!['client', 'termine', 'perdu', 'indesirable'].includes(c.status)) askReminder(client(c.id), 'Prévoir un prochain rappel ?');
    },
    'mark-spam': async (el) => {
      if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer : arnaque / robot ?'; return; }
      await guard(() => setClientStatus(client(el.dataset.client), 'indesirable'));
      toast('Classé « Arnaque / robot » — masqué des listes');
      location.hash = '#/clients';
    },
    'reset-templates': async () => { await guard(() => S.saveSetting('sms_templates', {})); toast('Modèles réinitialisés'); render(); },
    'change-password': () => openForm({
      title: 'Changer mon mot de passe',
      fields: [{ name: 'password', label: 'Nouveau mot de passe (8 caractères min.)', type: 'password', required: true }],
      onSubmit: async (v) => { if (v.password.length < 8) throw new Error('8 caractères minimum.'); await S.setPassword(v.password); toast('Mot de passe modifié'); }
    }),
    'collect': (el) => collectPayment(client(el.dataset.client), el.dataset.appt ? S.data.appointments.find((a) => a.id === el.dataset.appt) : null),
    'open-payment': (el) => paymentSheet(S.data.payments.find((p) => p.id === el.dataset.id)),
    'demo-pay': async (el) => {
      const p = S.data.payments.find((x) => x.id === el.dataset.id);
      el.disabled = true; el.textContent = 'Paiement en cours…';
      await new Promise((r) => setTimeout(r, 900));
      await S.update('payments', p.id, { status: 'paye', paid_at: new Date().toISOString() });
      await logActivity(p.client_id, 'note', 'Paiement par carte reçu : ' + fmtMoney2(p.amount) + ' (' + p.description + ')');
      render();
    },
    'logout': async () => { calExternal = {}; await S.signOut(); if (S.mode === 'demo') await S.loadAll(); location.hash = '#/'; render(); }
  };

  document.addEventListener('click', (e) => {
    const logLink = e.target.closest('[data-log]');
    if (logLink) logActivity(logLink.dataset.client, logLink.dataset.log, 'Appel sortant').catch(() => {});
    const el = e.target.closest('[data-action]');
    if (!el || el.tagName === 'SELECT' || !actions[el.dataset.action]) return;
    e.preventDefault();
    actions[el.dataset.action](el, e);
  });

  document.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.dataset.action === 'client-status') {
      const ok = await guard(() => setClientStatus(client(el.dataset.client), el.value));
      if (ok) toast('Statut mis à jour');
      render();
    } else if (el.dataset.action === 'agenda-tech') {
      location.hash = '#/agenda?w=' + el.dataset.week + (el.value ? '&t=' + el.value : '');
    }
  });

  window.addEventListener('hashchange', () => { closeModal(); render(); });

  // Rafraîchit les données quand on revient sur l'application (utile sur mobile, à plusieurs).
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && S.user && S.mode === 'supabase' && !modal.open) {
      try { await S.loadAll(); render(); } catch (e) { /* hors ligne */ }
      syncCalendarSoon();
    }
  });

  // Rendez-vous déplacés sur l'iPhone : repris à l'ouverture de l'application (2 mois à venir, au plus toutes les 2 minutes)
  let calLastBackground = 0;
  function syncCalendarSoon() {
    if (!S.user || !calMine() || Date.now() - calLastBackground < 120000) return;
    calLastBackground = Date.now();
    const from = addDays(new Date(), -1), to = addDays(new Date(), 60);
    calPull(from, to).then((changed) => { if (changed && !modal.open) render(); }).catch(() => { /* silencieux en arrière-plan */ });
  }

  // ================================================================ démarrage
  (async function start() {
    try {
      await S.init();
      if (S.mode === 'demo') await S.loadAll();
      else if (S.user && !S.needPassword) await S.loadAll();
      if (S.needPassword) S.user = null;
      render();
      syncCalendarSoon();
    } catch (e) {
      console.error(e);
      document.getElementById('app').innerHTML = '<div class="login"><div class="login-card"><h1>Erreur de démarrage</h1><p class="error">' + esc(e.message) + '</p></div></div>';
    }
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      // updateViaCache « none » : le téléphone vérifie toujours s'il existe une nouvelle version.
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      }).catch(() => {});
      // Nouvelle version installée : on recharge une fois, sauf si une fenêtre de saisie est ouverte.
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded || modal.open || location.hash.startsWith('#/devis')) return;
        reloaded = true;
        location.reload();
      });
    }
  })();
})();
