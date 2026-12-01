// Stuurt een aanvraag uit het contactformulier door via Resend.
// Benodigde Environment Variables in Vercel:
//   RESEND_API_KEY  - je Resend API-sleutel (re_...)
//   CONTACT_TO      - e-mailadres waar de aanvragen binnenkomen
//   CONTACT_FROM    - afzender op je geverifieerde Resend-domein, bijv. "Payable <aanvraag@jouwdomein.nl>"

const LIMITS = { name: 100, business: 120, email: 200, phone: 40, message: 2000 };
const recent = new Map(); // eenvoudige rem per IP (per serverinstantie)

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Alleen POST" });
  }

  const { RESEND_API_KEY, CONTACT_TO, CONTACT_FROM } = process.env;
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

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "onbekend";
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (hits.length >= 5) return res.status(429).json({ error: "Te veel aanvragen, probeer het later opnieuw" });
  hits.push(now);
  recent.set(ip, hits);

  const rows = [
    ["Naam", d.name], ["Zaak", d.business], ["E-mail", d.email],
    ["Telefoon", d.phone || "-"], ["Bericht", d.message || "-"],
  ];
  const html = `<h2>Nieuwe demo-aanvraag via Payable</h2><table cellpadding="6">${rows
    .map(([k, v]) => `<tr><td><b>${k}</b></td><td>${esc(v).replace(/\n/g, "<br>")}</td></tr>`)
    .join("")}</table>`;
  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n");

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: CONTACT_FROM,
        to: [CONTACT_TO],
        reply_to: d.email,
        subject: `Demo-aanvraag: ${d.business.replace(/[\r\n]+/g, " ")}`,
        html,
        text,
      }),
    });
    if (!r.ok) {
      console.error("contact: Resend gaf", r.status, await r.text());
      return res.status(502).json({ error: "Versturen mislukt" });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("contact: fout bij Resend", e);
    return res.status(502).json({ error: "Versturen mislukt" });
  }
}
