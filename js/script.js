document.getElementById('year').textContent = new Date().getFullYear();

const burger = document.getElementById('burger');
const nav = document.getElementById('nav');

burger.addEventListener('click', () => {
  nav.classList.toggle('open');
});

nav.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => nav.classList.remove('open'));
});

const header = document.getElementById('header');
window.addEventListener('scroll', () => {
  header.style.boxShadow = window.scrollY > 10
    ? '0 4px 20px rgba(11,37,69,0.1)'
    : '0 1px 0 rgba(11,37,69,0.06)';
});

const form = document.getElementById('contact-form');
const note = document.getElementById('form-note');

// Crée la fiche « Nouveau prospect » dans le CRM (en plus de l'e-mail envoyé par Formspree).
// Clé publique : elle ne permet que d'appeler la fonction submit_lead, aucun accès aux données.
const CRM_URL = 'https://mgkbhucggqrkrtoyhjwi.supabase.co';
const CRM_KEY = 'sb_publishable_uKPWZqfI6BG4AOTL2uvAuQ_Mz7J6VdR';

async function sendToCrm(data) {
  const response = await fetch(CRM_URL + '/rest/v1/rpc/submit_lead', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': CRM_KEY },
    body: JSON.stringify({
      p_name: data.get('name') || '',
      p_email: data.get('email') || '',
      p_phone: data.get('phone') || '',
      p_city: data.get('city') || '',
      p_message: data.get('message') || '',
      p_honeypot: data.get('_gotcha') || '',
      p_channel: window.adSource || '' // « google-ads », « google », « facebook », « direct »… (voir js/tracker.js)
    })
  });
  return response.ok;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  note.textContent = 'Envoi en cours...';
  note.style.color = '#5a6472';

  const data = new FormData(form);
  try {
    const [response, crmOk] = await Promise.all([
      fetch(form.action, { method: 'POST', body: data, headers: { 'Accept': 'application/json' } })
        .catch(() => ({ ok: false })),
      sendToCrm(data).catch(() => false)
    ]);

    if (response.ok || crmOk) {
      if (window.adTrack) window.adTrack('form_submit', 'contact', { phone: data.get('phone') || '', email: data.get('email') || '' });
      // Conversion Google Ads « Envoi de formulaire de lead » (pas pour les robots qui remplissent le champ piège).
      if (typeof gtag === 'function' && !data.get('_gotcha')) {
        gtag('event', 'conversion', { send_to: 'AW-17701413702/wpoICIaty9AcEMbG2PhB' });
      }
      note.textContent = 'Message envoyé, merci ! Nous vous recontactons rapidement.';
      note.style.color = '#1d8a4c';
      form.reset();
    } else {
      note.textContent = "Une erreur est survenue. Contactez-nous par téléphone.";
      note.style.color = '#d9591a';
    }
  } catch (err) {
    note.textContent = "Une erreur est survenue. Contactez-nous par téléphone.";
    note.style.color = '#d9591a';
  }
});

// Conversion Google Ads « Clic sur le telephone du site » : une seule fois par page ouverte.
let phoneClickSent = false;
document.addEventListener('click', (e) => {
  const link = e.target.closest ? e.target.closest('a[href^="tel:"]') : null;
  if (!link || phoneClickSent || typeof gtag !== 'function') return;
  phoneClickSent = true;
  gtag('event', 'conversion', { send_to: 'AW-17701413702/PjlnCIeFl9MdEMbG2PhB' });
});

const cookieBanner = document.getElementById('cookie-banner');
const cookieAccept = document.getElementById('cookie-accept');
const cookieDecline = document.getElementById('cookie-decline');
const consentChoice = localStorage.getItem('cookie-consent');
// Version 2 : le bandeau annonce aussi la mesure des annonces Google Ads. Un accord donné avant
// ne vaut que pour la mesure d'audience : on repose alors la question.
const CONSENT_VERSION = '2';
const consentIsCurrent = localStorage.getItem('cookie-consent-version') === CONSENT_VERSION;

function applyConsent(granted, ads) {
  if (typeof gtag === 'function') {
    const adState = granted && ads ? 'granted' : 'denied';
    gtag('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied', ad_storage: adState, ad_user_data: adState });
  }
  document.dispatchEvent(new CustomEvent('ad:consent', { detail: { granted: granted } }));
}

if (consentChoice) applyConsent(consentChoice === 'granted', consentIsCurrent);
if (!consentChoice || (consentChoice === 'granted' && !consentIsCurrent)) cookieBanner.hidden = false;

function chooseConsent(granted) {
  localStorage.setItem('cookie-consent', granted ? 'granted' : 'denied');
  localStorage.setItem('cookie-consent-version', CONSENT_VERSION);
  applyConsent(granted, true);
  cookieBanner.hidden = true;
}

cookieAccept.addEventListener('click', () => chooseConsent(true));
cookieDecline.addEventListener('click', () => chooseConsent(false));
