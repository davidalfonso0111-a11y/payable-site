// Stuurt een demo-aanvraag uit het contactformulier door via Resend:
//   1. een melding naar jou (CONTACT_TO), met "antwoorden" naar de aanvrager
//   2. een bevestiging naar de aanvrager, met "antwoorden" naar jou
// Beide mails in de Payable-huisstijl.
//
// Environment Variables in Vercel:
//   RESEND_API_KEY  - je Resend API-sleutel (re_...)
//   CONTACT_TO      - e-mailadres waar de aanvragen binnenkomen
//   CONTACT_FROM    - afzender op je geverifieerde Resend-domein, bijv. "Payable <demo@dalfonwork.shop>"
//   SITE_URL        - (optioneel) adres van de site, voor de knop in de bevestiging

const LIMITS = { name: 100, business: 120, email: 200, phone: 40, site: 200, message: 2000 };
const LANG_NAMES = { en: "Engels", nl: "Nederlands", fr: "Frans", de: "Duits" };

// Bevestiging naar de aanvrager, in de taal die op de site gekozen is.
const CONFIRM = {
  en: { subject: "We've received your demo request", pre: "Thank you for your request. We'll be in touch soon.", eyebrow: "Demo request received", hi: "Thank you, {name}!",
    intro: "We've received your request for <strong>{biz}</strong>. Here's what happens next:",
    steps: ["We'll get in touch as soon as possible.", "We'll schedule fifteen minutes at a time that suits you.", "You'll see on your own phone how an order travels from table to team."],
    more: "Anything to add, or a time that works for you? Just reply to this email.", button: "View Payable again",
    note: "You're receiving this email because you requested a demo on the Payable website.", tagline: "Payable · QR ordering and payment for hospitality", made: "Made by" },
  nl: { subject: "We hebben uw demo-aanvraag ontvangen", pre: "Bedankt voor uw aanvraag. We nemen snel contact met u op.", eyebrow: "Demo-aanvraag ontvangen", hi: "Bedankt, {name}!",
    intro: "We hebben uw aanvraag voor <strong>{biz}</strong> goed ontvangen. Zo gaat het verder:",
    steps: ["We nemen zo snel mogelijk contact met u op.", "We plannen een kwartier, op een moment dat u uitkomt.", "U ziet met uw eigen telefoon hoe een bestelling van tafel naar uw team gaat."],
    more: "Wilt u iets toevoegen of een moment voorstellen? Antwoord gewoon op deze mail.", button: "Bekijk Payable opnieuw",
    note: "U ontvangt deze mail omdat u een demo heeft aangevraagd op de website van Payable.", tagline: "Payable · bestellen en betalen via QR voor horeca", made: "Gemaakt door" },
  fr: { subject: "Nous avons bien reçu votre demande de démo", pre: "Merci pour votre demande. Nous vous contactons rapidement.", eyebrow: "Demande de démo reçue", hi: "Merci, {name} !",
    intro: "Nous avons bien reçu votre demande pour <strong>{biz}</strong>. Voici la suite :",
    steps: ["Nous vous contactons dès que possible.", "Nous convenons d'un quart d'heure, au moment qui vous arrange.", "Vous voyez sur votre propre téléphone comment une commande va de la table à votre équipe."],
    more: "Vous souhaitez ajouter quelque chose ou proposer un créneau ? Répondez simplement à cet e-mail.", button: "Revoir Payable",
    note: "Vous recevez cet e-mail car vous avez demandé une démo sur le site de Payable.", tagline: "Payable · commande et paiement par QR pour la restauration", made: "Réalisé par" },
  de: { subject: "Wir haben Ihre Demo-Anfrage erhalten", pre: "Danke für Ihre Anfrage. Wir melden uns in Kürze.", eyebrow: "Demo-Anfrage erhalten", hi: "Danke, {name}!",
    intro: "Wir haben Ihre Anfrage für <strong>{biz}</strong> erhalten. So geht es weiter:",
    steps: ["Wir melden uns so schnell wie möglich.", "Wir planen eine Viertelstunde zu einem Zeitpunkt, der Ihnen passt.", "Sie sehen auf Ihrem eigenen Handy, wie eine Bestellung vom Tisch zu Ihrem Team gelangt."],
    more: "Möchten Sie etwas ergänzen oder einen Termin vorschlagen? Antworten Sie einfach auf diese E-Mail.", button: "Payable noch einmal ansehen",
    note: "Sie erhalten diese E-Mail, weil Sie auf der Website von Payable eine Demo angefragt haben.", tagline: "Payable · Bestellen und Bezahlen per QR für die Gastronomie", made: "Erstellt von" },
};
const recent = new Map(); // eenvoudige rem per IP (per serverinstantie)

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const oneLine = (s) => s.replace(/[\r\n]+/g, " ");

const B = { ink: "#131826", panel: "#1a2133", raised: "#222b40", line: "#2c3650", text: "#e9ecf4", muted: "#8e97ae", accent: "#a9b4ff", accentInk: "#141a33", ok: "#5ed3a0" };
const FONT = "'Instrument Sans',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function layout({ preheader, eyebrow, title, body, footerNote, lang = "nl" }) {
  const c = CONFIRM[lang] || CONFIRM.nl;
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${B.ink};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${B.ink};padding:28px 12px;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
  <tr><td style="padding:0 8px 20px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="width:36px;height:36px;background:${B.accent};border-radius:10px;text-align:center;vertical-align:middle;font:700 19px ${FONT};color:${B.accentInk};">P</td>
      <td style="padding-left:10px;font:700 20px ${FONT};color:${B.text};">Payable</td>
    </tr></table>
  </td></tr>
  <tr><td style="background:${B.panel};border:1px solid ${B.line};border-radius:18px;padding:32px 28px;">
    <div style="font:600 12px ${FONT};letter-spacing:2px;text-transform:uppercase;color:${B.accent};margin:0 0 10px;">${esc(eyebrow)}</div>
    <h1 style="margin:0 0 18px;font:700 26px/1.2 ${FONT};color:${B.text};">${esc(title)}</h1>
    ${body}
  </td></tr>
  <tr><td style="padding:20px 8px 0;font:13px/1.6 ${FONT};color:${B.muted};">
    ${footerNote ? footerNote + "<br>" : ""}${c.tagline}<br>${c.made} <span style="color:${B.text};font-weight:600;letter-spacing:1px;">DALFON</span> Digital Technologies
  </td></tr>
</table>
</td></tr></table></body></html>`;
}

const p = (html) => `<p style="margin:0 0 14px;font:16px/1.6 ${FONT};color:${B.text};">${html}</p>`;

function detailsTable(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${B.raised};border-radius:12px;margin:4px 0 20px;">
${rows.map(([k, v], i) => `<tr><td style="padding:12px 16px;${i ? `border-top:1px solid ${B.line};` : ""}font:13px ${FONT};color:${B.muted};width:110px;vertical-align:top;">${esc(k)}</td><td style="padding:12px 16px;${i ? `border-top:1px solid ${B.line};` : ""}font:15px/1.5 ${FONT};color:${B.text};">${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("")}
</table>`;
}

function button(href, label) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 4px;"><tr><td style="background:${B.accent};border-radius:12px;">
<a href="${esc(href)}" style="display:inline-block;padding:13px 22px;font:700 15px ${FONT};color:${B.accentInk};text-decoration:none;">${esc(label)}</a></td></tr></table>`;
}

export function buildEmails(d, siteUrl, lang = "nl") {
  const c = CONFIRM[lang] || CONFIRM.en;
  const rows = [["Naam", d.name], ["Zaak", d.business], ["E-mail", d.email], ["Telefoon", d.phone || "-"], ["Website", d.site || "-"], ["Bericht", d.message || "-"], ["Taal site", LANG_NAMES[lang] || lang]];

  const notify = {
    subject: `Nieuwe demo-aanvraag: ${oneLine(d.business)}`,
    html: layout({
      preheader: `${d.name} van ${d.business} wil een demo van Payable.`,
      eyebrow: "Nieuwe demo-aanvraag",
      title: d.business,
      body: p(`<strong>${esc(d.name)}</strong> wil een demo van Payable. Antwoord op deze mail om direct te reageren.`) + detailsTable(rows) +
        button(`mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent("Uw demo van Payable")}`, "Antwoord " + d.name.split(" ")[0]),
    }),
    text: "Nieuwe demo-aanvraag via Payable\n\n" + rows.map(([k, v]) => `${k}: ${v}`).join("\n"),
  };

  const first = d.name.split(" ")[0];
  const steps = c.steps.map((t, i) => [String(i + 1), t]);
  const confirm = {
    subject: c.subject,
    html: layout({
      lang,
      preheader: c.pre,
      eyebrow: c.eyebrow,
      title: c.hi.replace("{name}", first),
      body: p(c.intro.replace("{biz}", esc(d.business))) +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;">${steps.map(([n, t]) =>
          `<tr><td style="width:40px;padding:6px 0;vertical-align:top;"><div style="width:28px;height:28px;border-radius:8px;background:${B.raised};color:${B.accent};font:700 14px/28px ${FONT};text-align:center;">${n}</div></td><td style="padding:9px 0;font:15px/1.5 ${FONT};color:${B.text};">${esc(t)}</td></tr>`).join("")}</table>` +
        p(`<span style="color:${B.muted};">${esc(c.more)}</span>`) +
        (siteUrl ? button(siteUrl + (lang !== "en" ? "/?lang=" + lang : ""), c.button) : ""),
      footerNote: esc(c.note),
    }),
    text: `${c.hi.replace("{name}", d.name)}\n\n${c.intro.replace("{biz}", d.business).replace(/<[^>]+>/g, "")}\n\n` + steps.map(([n, t]) => `${n}. ${t}`).join("\n") +
      `\n\n${c.more}\n\nPayable · ${c.made} Dalfon Digital Technologies`,
  };
  return { notify, confirm };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Alleen POST" });
  }

  const { RESEND_API_KEY, CONTACT_TO, CONTACT_FROM, SITE_URL } = process.env;
  if (!RESEND_API_KEY || !CONTACT_TO || !CONTACT_FROM) {
    console.error("contact: RESEND_API_KEY, CONTACT_TO of CONTACT_FROM ontbreekt");
    return res.status(500).json({ error: "Formulier is nog niet ingesteld" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Ongeldig verzoek" });

  // Honeypot: echte bezoekers zien dit veld niet.
  if (body.website) return res.status(200).json({ ok: true });

  const d = {};
  for (const k of Object.keys(LIMITS)) d[k] = clean(body[k], LIMITS[k]);
  if (!d.name || !d.business) return res.status(400).json({ error: "Naam en zaak zijn verplicht" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return res.status(400).json({ error: "Ongeldig e-mailadres" });
  if (d.site && !/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(d.site)) d.site = ""; // geen geldig adres: negeren

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "onbekend";
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (hits.length >= 5) return res.status(429).json({ error: "Te veel aanvragen, probeer het later opnieuw" });
  hits.push(now);
  recent.set(ip, hits);

  const siteUrl = /^https:\/\//.test(SITE_URL || "") ? SITE_URL.replace(/\/$/, "") : "";
  const lang = ["en", "nl", "fr", "de"].includes(body.lang) ? body.lang : "en";
  const { notify, confirm } = buildEmails(d, siteUrl, lang);
  const send = (payload) => fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  try {
    // Eerst de melding naar jou: die moet altijd aankomen.
    const r = await send({ from: CONTACT_FROM, to: [CONTACT_TO], reply_to: d.email, subject: notify.subject, html: notify.html, text: notify.text });
    if (!r.ok) {
      console.error("contact: Resend gaf", r.status, await r.text());
      return res.status(502).json({ error: "Versturen mislukt" });
    }
    // Daarna de bevestiging naar de aanvrager. Mislukt die, dan is de aanvraag toch binnen.
    const c = await send({ from: CONTACT_FROM, to: [d.email], reply_to: CONTACT_TO, subject: confirm.subject, html: confirm.html, text: confirm.text });
    if (!c.ok) console.error("contact: bevestiging mislukt", c.status, await c.text());
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("contact: fout bij Resend", e);
    return res.status(502).json({ error: "Versturen mislukt" });
  }
}
