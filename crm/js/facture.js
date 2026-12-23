// Page publique d'une facture (ouverte par le client depuis le lien reçu par SMS).
(function () {
  const cfg = window.CRM_CONFIG || {};
  const main = document.getElementById('main');
  const token = new URLSearchParams(location.search).get('f') || '';
  const live = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const message = (title, text) => { main.innerHTML = '<section class="card center err"><h1>' + esc(title) + '</h1><p>' + text + '</p></section>'; };
  const TEL = 'Contactez-nous au <a href="tel:+33658658056">06 58 65 80 56</a>.';

  async function load() {
    if (live) {
      const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await sb.rpc('open_shared_doc', { p_token: token, p_mark: !new URLSearchParams(location.search).get('apercu') });
      if (error) throw new Error(error.message);
      return data;
    }
    const db = JSON.parse(localStorage.getItem('crm-demo-v1') || '{}');
    const d = (db.shared || []).find((x) => x.token === token), i = d && db.invoices.find((x) => x.id === d.invoice_id);
    return i ? { file_name: d.file_name, data: d.data, kind: i.kind, number: i.number, amount: i.total_ttc, chf: (i.lines || []).some((l) => l.cur === 'CHF'), status: i.status, paid_at: i.paid_at,
      client_name: (i.client_snapshot || {}).name, company: (db.settings || {}).company } : null;
  }

  async function start() {
    if (!/^[0-9a-f-]{36}$/i.test(token)) return message('Lien incomplet', 'Ouvrez à nouveau le lien reçu par SMS. ' + TEL);
    let info;
    try { info = await load(); } catch (e) { return message('Erreur', 'Impossible de charger la facture. Vérifiez votre connexion et réessayez.'); }
    if (!info) return message('Lien invalide', 'Ce lien n\'est plus valable. ' + TEL);
    const co = info.company || {}, avoir = info.kind === 'avoir', paid = info.status === 'payee';
    if (co.name) document.getElementById('company').textContent = co.name;
    document.title = (avoir ? 'Avoir ' : 'Facture ') + info.number;
    const amount = Number(info.amount).toLocaleString('fr-FR', { style: 'currency', currency: info.chf ? 'CHF' : 'EUR' });
    main.innerHTML = '<section class="intro"><h1>' + (avoir ? 'Votre avoir' : 'Votre facture') + ' n° ' + esc(info.number) + '</h1>' +
      '<p>Bonjour ' + esc(info.client_name) + ', voici votre ' + (avoir ? 'avoir' : 'facture') + ' d\'un montant de <b>' + esc(amount) + (info.chf ? '' : ' TTC') + '</b>' +
      (paid ? ', déjà réglée. Merci !' : info.status === 'emise' && !avoir ? '. L\'IBAN pour le virement se trouve sur la facture.' : '.') + '</p></section>' +
      '<p class="center"><button class="btn btn-primary btn-lg" id="dl">Télécharger ' + (avoir ? 'l\'avoir' : 'la facture') + ' (PDF)</button></p>' +
      '<section class="doc" id="doc"><p class="loading">Affichage…</p></section>' +
      (!avoir && /^https:\/\//.test(co.review_link || '') ? '<section class="card center"><h2>Satisfait de l\'intervention ?</h2><p><a href="' + esc(co.review_link) + '" target="_blank" rel="noopener">⭐ Laisser un avis Google</a></p></section>' : '');
    const bytes = Uint8Array.from(atob(info.data), (c) => c.charCodeAt(0));
    document.getElementById('dl').addEventListener('click', () => {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      a.href = url; a.download = info.file_name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
    const doc = document.getElementById('doc');
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise, ratio = Math.min(window.devicePixelRatio || 1, 2);
      doc.innerHTML = '';
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n), vp = page.getViewport({ scale: doc.clientWidth / page.getViewport({ scale: 1 }).width * ratio });
        const canvas = document.createElement('canvas');
        canvas.width = vp.width; canvas.height = vp.height; canvas.style.width = '100%';
        doc.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      }
    } catch (e) { doc.innerHTML = '<p class="error">La facture n\'a pas pu être affichée. Utilisez le bouton « Télécharger ».</p>'; }
  }
  start();
})();
