# <Pangalan ng Coop> — setup (TEMPLATE)

Kopyahin ang file na ito para sa bawat kooperatibang bibili, at punan ang talahanayan.
Ang package ng isang coop ay para **sa coop na iyon lang**: sarili nitong Firebase
project at Coop ID, kaya hindi nito mabubuksan (o masisira) ang database ng iba.

| | |
|---|---|
| Coop | |
| Coop ID | (mabubuo sa unang "Create the admin account") |
| Firebase project | |
| Database URL | |
| Uri | (trial / bayad) |
| Hitsura | (pangalan, logo, kulay, About us; wika: English o Taglish) |

## Bago magsimula
1. Gumawa ng **bagong Firebase project**, **bagong Vercel project** at **bagong GitHub repo** para sa coop na ito. Isang coop = isang project ng bawat isa; hindi naghahalo ang data.
2. Sundin ang README Hakbang 1–5. Sa Hakbang 2, i-paste ang Firebase config ng coop na ito sa `public/index.html` (blangko ito sa base package); ilagay ang `vapidKey` kung gusto ng phone notification.
3. Sa Vercel: `FIREBASE_DATABASE_URL` ng coop na ito, at ang `FIREBASE_SERVICE_ACCOUNT` ay galing sa Firebase project na ito (hindi sa iba).
4. I-publish ang `database.rules.json` sa Realtime Database ng coop na ito (kasama na rito ang version 10: ang "Free plan health" meter).
4b. Kung galing sa Control Plane provision wizard ang coop na ito, gamitin ang na-download na `<coop>-gw-config.json` bilang gw-config (may fleet keys na) at ibigay sa coop ang `CLIENT-LIMITS-<coop>.md` bago pumirma.
5. Idagdag ang developer account sa project (README Hakbang 21.A).
6. Buksan ang app → **Create the admin account** — dito mabubuo ang Coop ID.

## Branding
Ang base package ay neutral ("Your Cooperative", generic na logo at icons). Ang pangalan,
logo, kulay at About ng coop ay dala ng profile sa page config (ginagawa ng Coop Maker /
packager), o pwedeng i-edit ng admin sa app (Settings → Branding, About us).
