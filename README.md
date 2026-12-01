# Payable – verkoopsite

Landingspagina voor Payable (bestellen en betalen via QR voor horeca), met een contactformulier dat aanvragen via Resend naar je mailbox stuurt.

- `index.html` – de pagina
- `api/contact.js` – Vercel-functie die het formulier via Resend verstuurt

## Online zetten op Vercel

1. Vercel → **Add New → Project** → kies deze repository → **Deploy** (geen build-instellingen nodig).
2. Project → **Settings → Environment Variables**, voeg toe:

   | Naam | Waarde |
   |---|---|
   | `RESEND_API_KEY` | je Resend API-sleutel (`re_…`) |
   | `CONTACT_TO` | het adres waar aanvragen binnenkomen |
   | `CONTACT_FROM` | afzender op je geverifieerde Resend-domein, bijv. `Payable <aanvraag@jouwdomein.nl>` |

3. **Deployments → … → Redeploy**, zodat de variabelen actief worden.
4. Test: vul het formulier op de site in. De mail komt binnen met de gast als "antwoorden aan".

`CONTACT_FROM` werkt pas als je domein in Resend op **Verified** staat.
