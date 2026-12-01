> **Ito ang UNBRANDED BASE ng Cooperative Management System.** Ang mga pangalang `your-coop` sa README na ito ay palitan ng sarili mong coop. Ang package na ginagawa para sa isang kooperatiba ay may dala nang sariling pangalan, logo, kulay at config.

# Cooperative Management System — Member's Account Book

Web app ng coop na pwedeng i-install sa phone na parang app. Real-time ang data (Firebase), naka-host sa Vercel.

- **Admin** — nagre-record ng hulog, utang, bayad, gastos, programa; gumagawa ng login ng members; sumasagot ng messages.
- **Member (viewer)** — nagla-login gamit ang **ID number**; nakikita ang overall statement ng coop at ang **sarili niyang** account book, hulog, utang at record sa bawat programa; pwedeng mag-message o mag-request ng loan.

Sundin ang mga hakbang nang sunod-sunod. Mga 30–45 minuto ang buong setup.

---

## Ano ang laman ng folder na ito

| File / folder | Para saan |
|---|---|
| `public/index.html` | Ang buong app. Nakalagay na rito ang Firebase config ng `your-coop` (Hakbang 2). |
| `public/sw.js`, `manifest.webmanifest`, `icons/` | Para maging installable na app at makatanggap ng notification. |
| `public/about-us.pdf` | Ang About Us paper ng coop (walang personal na detalye), naka-link sa About us page. Palitan ang file na ito kapag may bagong bersyon. |
| `api/` | Mga server function sa Vercel: gumagawa ng member logins, nagche-check ng birthdate sa unang login, nagpapadala ng phone notification, nagpapadala ng kusang paalala tuwing umaga (`remind.js`), at tumatanggap ng application ng gustong sumali mula sa public na About us (`apply.js`), at kumakausap sa Gemini para sa Assistant ng admin. |
| `database.rules.json` | Security rules ng database. Ipe-paste sa Firebase (Hakbang 1). |
| `vercel.json`, `package.json`, `package-lock.json` | Settings ng Vercel at ang eksaktong listahan ng packages ng server. Huwag nang galawin, at siguraduhing kasama ang tatlo sa upload. Naka-set na tumakbo ang server functions sa Singapore, katabi ng database. |

**Hindi kasama rito at hindi dapat i-upload sa GitHub:**

- `your-coop-data.json` — laman nito ang personal na detalye ng members (pangalan, birthday, contact). Ii-import mo ito sa loob ng app, hindi sa GitHub.
- Ang service-account key ng Firebase (JSON file na ida-download mo sa Hakbang 1.7). Sa Vercel lang ito ilalagay.

---

## Hakbang 1 — Firebase

Sa <https://console.firebase.google.com>, sa project na `your-coop`. Nagawa mo na ang project at ang database, kaya tingnan na lang kung tapos na rin ang bawat isa rito, lalo na ang 1.2, 1.4, 1.6 at 1.7:

1. **Add project** → pangalan hal. `your-coop`. Hindi kailangan ang Google Analytics.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.** (Huwag i-on ang "Email link".)
3. **Build → Realtime Database → Create database** → location: **Singapore (asia-southeast1)** → **Start in locked mode**.
4. Sa Realtime Database, buksan ang tab na **Rules**. Burahin ang laman, i-paste ang buong laman ng `database.rules.json`, tapos **Publish**.
5. **Project settings (gear icon) → General → Your apps → Web (`</>`)** → i-register ang app. (Tapos na ito; ito ang pinanggalingan ng config sa Hakbang 2.)
6. **Project settings → Cloud Messaging → Web configuration → Web Push certificates → Generate key pair.** Kopyahin ang mahabang "Key pair". Ito ang `vapidKey`.
7. **Project settings → Service accounts → Generate new private key.** Magda-download ito ng JSON file. Ito ang master key ng project: huwag i-upload sa GitHub, huwag i-send kahit kanino, huwag i-paste sa chat.

## Hakbang 2 — Config ng app (nakalagay na)

Nakalagay na sa `public/index.html` ang config ng Firebase project na **`your-coop`** (hanapin ang `id="gw-config"` malapit sa taas kung gusto mong makita). Wala ka nang gagawin dito, maliban sa isa:

- **`vapidKey`** — blangko pa. Ito ang "Key pair" sa Hakbang 1.6. Hangga't blangko ito, gumagana ang bell sa loob ng app pero **walang phone notification**. Para i-on: i-paste ang key sa pagitan ng mga quote sa linyang `"vapidKey": ""`, i-save, at i-upload ulit ang file sa GitHub.

Ligtas na nasa GitHub ang mga value sa config. Hindi sila password; ang proteksyon ng data ay nasa rules at sa login. Kung mag-email ang GitHub o Google na may "exposed API key", normal iyon para sa Firebase web config.

## Hakbang 3 — GitHub

1. Gumawa ng bagong repository. Mas mabuti kung **Private**.
2. I-upload ang **laman** ng folder na ito sa pinaka-root ng repo: `api/`, `public/`, `package.json`, `package-lock.json`, `vercel.json`, `database.rules.json`, `.gitignore`, `README.md`.
3. Siguraduhing **hindi** nasama ang `your-coop-data.json` at ang service-account JSON.

## Hakbang 4 — Vercel

1. Sa <https://vercel.com> → **Add New → Project** → i-import ang repo.
2. Framework Preset: **Other**. Huwag galawin ang Build Command at Output Directory.
3. Buksan ang **Environment Variables** at idagdag ang dalawa:

   | Name | Value |
   |---|---|
   | `FIREBASE_SERVICE_ACCOUNT` | Ang **buong laman** ng JSON file sa 1.7 (buksan sa Notepad, Select all, Copy, Paste) |
   | `FIREBASE_DATABASE_URL` | `https://your-coop-default-rtdb.asia-southeast1.firebasedatabase.app` |

4. **Deploy.** Makukuha mo ang link, hal. `https://your-coop.vercel.app`.
5. Sa Firebase → **Authentication → Settings → Authorized domains → Add domain** → ilagay ang domain mo sa Vercel.

Kapag binago mo ang environment variables, kailangang mag-**Redeploy** (Deployments → ⋯ → Redeploy). Kapag may binago ka sa repo, kusa nang magde-deploy ang Vercel.

## Hakbang 5 — Unang setup sa loob ng app

Gawin agad ito pagka-deploy, **bago** mo i-share ang link. Ang unang gagawa ng admin account ang magiging admin.

1. Buksan ang link → **Create the admin account** → email mo at malakas na password. Isang beses lang ito gumagana.
2. **Settings → Data → Import data** → piliin ang `your-coop-data.json`.
3. Tingnan ang Dashboard at ikumpara sa Excel: Total subscribed ₱84,598 · Total OSF ₱4,770 · Total yield ₱2,775 · Cash on loan ₱49,400.
4. **Logins & access → Set default password.** Gagawa ito ng login para sa lahat ng 20 members.
5. **Settings → Coop rules & contact** → ilagay ang Messenger link (tingnan sa ibaba) → Save. Naka-set na ang email na `cooppinc@gmail.com`.
6. Kung may iba pang admin o officer: **Logins & access → Admins & officers → Add admin or officer.** Ang officer ay nakakakita ng lahat pero hindi nakakapag-edit.
7. Dagdag na proteksyon (optional): Firebase → Authentication → Settings → User actions → i-uncheck ang **Enable create (sign-up)**. Makakagawa pa rin ng logins ang app dahil sa server ito dumadaan.

### Messenger link

- Kung may Facebook Page ang coop: `https://m.me/username-ng-page`
- Kung group chat: i-paste ang link ng chat mismo. Bubukas lang ito sa mga kasali na sa GC. Subukan muna sa phone bago i-announce.

Kapag walang laman ang Messenger link, email button lang ang lalabas sa members.

## Hakbang 6 — Ano ang sasabihin sa members

1. Ang link ng app.
2. Ang ID number nila (hal. `ID-005`; pwede ring `5` lang ang i-type).
3. Ang default password na sinet mo.

Sa unang login, hihingin ang **birthdate** nila (tine-check sa record ng coop) at papagawain sila ng **sariling password** (8+ characters, may letra at numero, iba sa default). Hangga't hindi nila napapalitan ang default, wala silang makikitang data.

**I-install bilang app**

- Android (Chrome): pindutin ang **Install** sa banner sa Dashboard.
- iPhone (Safari): **Share → Add to Home Screen.**

**Notifications:** pindutin ang bell → **Turn on phone notifications**. Sa iPhone, gagana lang ito kapag naka-Add to Home Screen na ang app (iOS 16.4 pataas).

Makakatanggap sila ng notification kapag may na-record na hulog o bayad nila, bagong loan, bagong announcement, at sagot sa message nila.

## Hakbang 7 — Assistant ng admin (AI, optional)

May **Assistant** sa menu ng admin. Dalawa ang laman nito:

- **Check-up** — listahan ng mga kailangang asikasuhin o na-miss: overdue na loan, loan na malapit nang mag-due, members na huminto sa hulog, OSF na atrasado, posibleng doble o maling entry, message na walang sagot, login na naka-default password pa, at backup. Kinukuwenta ito ng app mismo, kaya **gumagana ito kahit walang AI key**.
- **Chat** — magtanong o mag-utos sa Tagalog o English. Sa itaas ng chat, piliin ang **Language: Taglish o English**; iyon ang gagamitin ng Assistant sa mga sagot at sa mga message na ihahanda nito (hiwalay ito sa wika ng app mismo; tingnan ang Hakbang 12). Hal. "Sino ang overdue at magkano?", "Buod ng buwang ito", "I-record mo: nagbayad si Ana ng 200 at 2 linggong OSF ngayon".

Para i-on ang Chat, dalawang paraan — magagamit ang isa o pareho:

- **Sariling key ng coop, sa loob mismo ng app (pinakamadali).** Sa Assistant page, mayroong **"Gemini API key"** panel na makikita lang ng admin. Kumuha ng libreng key sa <https://aistudio.google.com/apikey> (mag-sign in sa Google account, tapos **Create API key**), i-paste ito, tapos **Save key**. Naka-save ito sa sariling Firebase database ng coop (`aiSettings/geminiKey`) — hindi ito nakikita ng officer o member, at hindi na kailangang ibigay sa developer. Kapag ma-limit ang key nila, pwede nila itong basta palitan dito mismo, anumang oras, walang redeploy.
- **Shared key sa Vercel (ang dati, para sa developer).** Kapag walang sariling key na nailagay ang coop sa Assistant page, gagamit ito ng key na naka-set sa Vercel:
  1. Kumuha ng libreng Gemini API key sa <https://aistudio.google.com/apikey>.
  2. Sa Vercel → **Settings → Environment Variables** → **Production**, idagdag ang Key na `GEMINI_API_KEY` at i-paste ang key bilang Value. Huwag itong ilagay sa GitHub o sa app.
  3. **Redeploy**, tapos buksan ulit ang Assistant.

Ang limitasyon kung ilang tanong sa Assistant kada araw (depende sa plan — Basic, Premium, Ultra) ay pareho pareho, kahit alin sa dalawang key ang ginagamit: nasa app mismo ito, hindi sa Gemini account. Ang nagbabago lang ay kung kaninong Gemini quota ang maaapektuhan kapag naubos ang libreng limit ng isang araw.

**Paano ito gumagalaw**

- Hindi ito nagse-save nang mag-isa. Kapag inutusan mong mag-record, mag-edit, o mag-delete, maghahanda ito ng card. Pindutin ang **Check and save**: bubukas ang karaniwang form na may laman na, at ikaw ang pipindot ng save. Kapag marami, may **Save all**.
- Lahat ng na-save sa ganitong paraan ay may tatak na "(via assistant)" sa History.
- Kapag puno na ang libreng limit ng isang model o tinanggal na ito ng Google, kusang lilipat ang app sa susunod na model na aktibo. Kapag puno lahat, maghintay nang kaunti.
- Puwedeng magkamali ang AI sa bilang o sa pagkakaintindi. Laging tingnan ang form bago i-save.

**Assistant sa Messages**

Sa bawat usapan sa **Messages**, may button na **Reply with the assistant**:

1. (Optional) Isulat kung ano ang gusto mong sabihin, kahit maikli lang (hal. "Approved. Kunin sa Sabado, 9 AM"), o pumili sa mga mungkahi. Kapag may na-type ka na sa message box, iyon ang dadalhin dito.
2. Piliin ang **Language: Taglish o English**. Natatandaan ito ng device mo, at ito rin ang gamit ng Assistant page.
3. **Write the draft**. Isusulat nito ang message mula sa record ng member (contribution, loan, OSF, vouchers) at sa request niya. Kapag wala kang isinulat na gusto mong sabihin, hindi ito mag-a-approve o magde-decline para sa iyo; kikilalanin lang nito ang request at sasabihing babalikan siya.
4. Basahin, baguhin kung kailangan, tapos **Send**. Walang naipapadala hangga't hindi mo pinipindot ang Send. Sa History, may tatak itong "(drafted with the assistant)".

**Privacy**

- **Sa Messages:** record ng member bilang numero sa ilalim ng ID niya at ang request card (halaga, voucher, reference no.) ang ipinapadala. **Ang mismong isinulat ng member ay hindi ipinapadala**, maliban kung i-tick mo ang "Let the assistant read what this member wrote". Kapag naka-tick, pinapalitan pa rin ng ID ang mga pangalan at tinatanggal ang phone number bago ipadala. Ikaw ang magpapasya kung io-on ito; mas mabuting ipaalam sa members kung gagamitin.
- Sa libreng key, puwedeng gamitin ng Google ang ipinapadala para pagandahin ang produkto nila, at puwede itong mabasa ng reviewers nila. Kaya **ID number lang ng member ang ipinapadala** (hal. `ID-017`); ang pangalan ay ibinabalik lang sa loob ng app kapag ipinapakita ang sagot.
- Hindi kailanman ipinapadala ang birthday, address, contact number, email, o password. Sa Assistant page (Chat at Check-up), hindi ipinapadala ang laman ng messages ng members.
- Huwag mag-type ng phone number, address, o birthday sa chat. (Tinatanggal ng app ang phone number at email kung sakaling may ma-type.)
- Admin lang ang makakagamit ng Assistant.

## Hakbang 8 — Yearly plan (Vouchers)

Sa menu ng admin, may **Yearly plan**. Dito mo ilalagay ang mga dapat gawin ng bawat member sa loob ng taon para umikot at tumubo ang pera ng coop. Bawat isa ay isang **voucher**.

**Tatlong klase ng voucher**

| Klase | Paano natatapos |
|---|---|
| Avail a program (hal. Pautang na bigas, Dishwashing liquid) | Kusang napupuno kapag nag-record ka ng utang ng member sa programang iyon. Ikaw ang magsasabi kung ilan (hal. 2 sako) sa buong taon. |
| Take the rotational loan | Kusang natatapos kapag na-release ang rotational loan ng member. |
| A task the admin ticks | Hal. "Dumalo sa General Assembly". Ikaw ang magti-tick kada member. |

**Paano gamitin**

1. Kung bigas, dishwashing liquid, o iba pang paninda: idagdag muna ito sa **Programs → Add program**. Ilagay ang presyo, at kung gusto mong makita ang tubo, ang **Cost per unit** (puhunan) o ang **Interest %**.
2. Sa **Yearly plan → Add voucher**: piliin ang klase, ilan, hanggang kailan (optional), kung **para sa lahat** o **para sa piling members** lang, kung **Required o Optional**, at ilang porsyento ng tubo ang mapupunta sa nag-avail (tingnan sa ibaba).
3. Makakatanggap ng notification ang members at makikita nila ang vouchers nila sa **Account book** at sa **Dashboard**.
4. Sa **Messages** ng member, may listahan ng vouchers niya. Pipindutin niya ang voucher, ilalagay kung ilan, at mase-send ito sa iyo bilang **Voucher request**.
5. Sa Messages mo, pindutin ang **Record this**. Bubukas ang form na may laman na; i-save mo lang. Kusang masasagot ang member sa chat at mag-a-update ang voucher niya.
6. Sa **Yearly plan → Who has done what**, kita mo ang progress ng bawat member. Puwede ka ring mag-record o mag-tick mula roon.

**Required o Optional**

Sa bawat voucher, pipiliin mo kung:

| Pinili | Ibig sabihin |
|---|---|
| Optional | Nasa member kung gagawin niya. Kapag nag-avail siya, makukuha niya ang share na nakasaad sa rule ng voucher. |
| Required | Inaasahang gagawin ng bawat member na binigyan nito. **Hindi ito parusa.** Kapag hindi niya natapos, walang binabawas sa kanya; hindi lang siya kikita mula sa programang iyon. |

**Tubo na mapupunta sa nag-avail (%)**

Para sa voucher ng programa (bigas, dishwashing liquid, atbp.), ilalagay mo kung ilang porsyento ng tubo mula sa kinuha ng member ang **kusang mapupunta sa kanya**. Habang tina-type mo, may halimbawa sa form (hal. "one sako earns ₱139.00 … ₱41.70 goes to the member who took it, ₱97.30 is shared") at makikita mo ang eksaktong mababasa ng member sa voucher niya.

Ang natitira ay hahatiin ayon sa contribution:

- **Optional na voucher:** sa lahat ng members.
- **Required na voucher:** sa lahat ng members, maliban sa mga binigyan ng voucher na **hindi pa nakatapos**. Sila ang walang makukuha mula sa programang iyon. Ang members na hindi naman binigyan ng voucher ay kasama pa rin sa hatian.
- Kapag walang voucher ang isang programa, sa lahat ng members napupunta ang buong tubo.
- Sa rotational loan, ang rule ng loan ang sinusunod (hal. 60% ng interest ay bumabalik sa umutang).
- Kapag dalawa ang voucher ng iisang programa, ang nauna sa listahan ang sinusunod na rule.

**Paano ipasa ang tubo: Programs → Share profit**

Hiwalay pa rin ang listahan ng bawat programa sa main fund. Ang tubo ay nabibilang habang nagbabayad ang member ng kinuha niya. Sa **Programs**, makikita ang "Profit so far" at ang rule ng voucher nito. Pindutin ang **Share profit**:

1. Ipapakita ng app ang hatian bago mo i-save: magkano ang mapupunta sa bawat nag-avail, magkano ang paghahatian, sino ang kasama, at sino ang hindi kasama (required na hindi pa tapos).
2. Kapag required ang voucher at hindi pa due, may babala: ang hindi pa nakakatapos ay walang makukuha sa round na iyon. Puwede mong hintayin ang due date.
3. Pag-save, papasok ito sa earnings ng members (kasama sa take-home), may notification sila, at nasa transaction log nila bilang "Tubo, own avail" at "Tubo, shared".
4. Puwede itong gawin nang paulit-ulit sa loob ng taon. Ang bago lang ang ipinapasa sa bawat round; walang nadodoble. Ang mahalaga ay kung tapos na ang voucher ng member **sa araw ng pag-share**.

**Coop rules (para sa lahat)**

May bagong page na **Coop rules** sa menu ng admin at ng member. Nakasulat doon sa simpleng salita ang lahat ng patakaran: contribution, OSF, expenses, take-home, loans (magkano, interest, due, penalty), bawat voucher at ang rule nito, payments at resibo, at mga paalala. Galing ito sa Settings at sa Yearly plan mo, kaya kusa itong nagbabago kapag binago mo ang mga iyon.

Sa **Take-home**, may column na **Vouchers** (hal. "3 of 4") para makita kung sino ang nakatapos. Impormasyon lang ito; hindi nito binabago ang take-home ng member.

---

## Hakbang 9 — Resibo, reference number at proof of payment

**Sa bawat hulog na ire-record mo** (Collections, bayad sa loan, hulog sa programa) may tatlong dagdag na field:

| Field | Para saan |
|---|---|
| Paid via | Cash, GCash, Maya, Bank transfer, o Other |
| Reference no. | Ang reference number ng GCash, Maya o bangko |
| Proof of payment | Photo o screenshot (optional). Kusa itong pinaliliit ng app bago i-save. |

Puwede mo ring idagdag o itama ang mga ito mamaya sa **Edit** ng entry.

**Resibo.** Bawat bayad ay may resibo (Acknowledgment receipt): pangalan ng coop, numero, petsa, member, bawat linya ng binayaran, total, total in words, at kung paano binayaran. Kapag sabay na ni-record ang contribution at OSF, iisa ang resibo nila.

- Admin: pindutin ang icon ng resibo sa tabi ng entry sa Collections, Loans → Loan transactions, o Programs.
- Member: nasa **My account book → Receipts** ang lahat ng resibo niya.
- **Print** para i-print, **Share** para ipadala bilang picture (hal. sa Messenger). Kapag hindi kaya ng device ang direktang share, mase-save ang picture at puwede na itong ipadala mula sa gallery o downloads.
- Hindi ito BIR official receipt; patunay lang ito na na-record ng coop ang bayad. Nakasulat din ito sa mismong resibo.

**Kapag ang member ang nagbayad sa GCash:** sa **Messages** (o sa Receipts ng account book niya) pipindutin niya ang **Report a payment**. Ilalagay niya kung para saan, magkano, paano binayaran, reference number, petsa, at screenshot. Kapag hindi Cash, kailangan ang reference number o screenshot.

Sa Messages mo, lalabas ito bilang **Payment report**:

1. **View proof** para makita ang screenshot. I-check muna ito sa GCash o bangko ng coop.
2. **Record this**. Bubukas ang tamang form na may laman na (member, amount, petsa, paid via, reference, at ang screenshot). Sa bayad sa loan, inuuna ng app ang interest bago ang principal; palitan kung iba ang napagkasunduan.
3. Pag-save, kusang masasagot ang member sa chat ("Recorded: …"), makakatanggap siya ng notification, at lalabas ang resibo sa account book niya. Sa chat mo, magiging "Recorded" na ang report para hindi ma-record nang dalawang beses.

Sa **Assistant → Check-up**, may babala kapag iisang reference number ang nasa dalawang magkaibang bayad, at kapag may payment report na hindi pa nare-record.

**Tungkol sa photos:** nasa database ang bawat photo (mga 100 hanggang 300 KB). Kasya sa libreng plan ng Firebase ang ilang libong photo. Hindi kasama ang photos sa backup file, at hindi ito ipinapadala sa AI.

---

## Hakbang 10 — Kusang paalala (Automatic reminders)

Tuwing umaga, bandang 8 hanggang 9, kusang nagpapaalala ang app. Walang pipindutin. Ito ang ipinapadala:

| Tungkol sa | Kailan |
|---|---|
| Loan | 3 araw bago mag-due, 1 araw bago, sa araw ng due, kinabukasan kapag hindi pa bayad, tapos isang beses kada linggo habang overdue |
| OSF | Isang beses kada linggo kapag 2 linggo o higit pa ang atraso |
| Yearly plan | 7 araw at 1 araw bago mag-due ang voucher na hindi pa tapos |

- Isang beses lang ipinapadala ang bawat paalala, at sa members lang na may login.
- Lumalabas ito sa **notifications (bell)** ng member sa loob ng app. **Para tumunog din ito sa phone**, kailangan ang `vapidKey` (Hakbang 2) at naka-on dapat ang notifications ng member. Habang wala pang `vapidKey`, sa loob ng app lang ito makikita.
- **Settings → Data → Automatic reminders**: dito ang on/off switch, ang **Send reminders now** (kung ayaw mong hintayin ang umaga), at kung kailan ito huling tumakbo. May isang linya rin ito sa History kada takbo.
- Tumatakbo ito sa Vercel (Cron Job, nakalagay na sa `vercel.json`). Lalabas ito sa Vercel → project → Settings → Cron Jobs pagka-deploy. Sa libreng plan, isang beses kada araw at puwedeng ma-late nang hanggang isang oras.
- **Optional pero mas mabuti:** sa Vercel → Settings → Environment Variables (Production), magdagdag ng `CRON_SECRET` na may kahit anong random na text na 16 characters pataas, tapos Redeploy. Kapag meron nito, si Vercel lang ang makakapagpatakbo ng daily run. Kahit wala nito, hindi nauulit ang paalala at walang lumalabas na data.

---

## Hakbang 11 — Year-end: isara ang taon at simulan ang susunod

**Settings → Data → Year-end → Close 2026…** Gawin ito kapag na-record na ang huling bayad ng taon.

1. Makikita mo ang take-home ng bawat member (contribution + OSF + earnings, bawas ang share sa expenses).
2. Piliin kung ano ang papasok sa bagong taon, para sa lahat o kada member:

| Pinili | Ibig sabihin |
|---|---|
| Carry everything | Ang buong take-home ang magiging opening contribution niya sa bagong taon |
| Carry contribution only | Ang contribution lang ang dala; ibibigay sa kanya ang earnings at OSF |
| Pay out everything | Ibibigay sa kanya ang lahat; magsisimula siya sa zero |

3. I-download ang backup (kailangan ito bago makapagpatuloy), i-type ang taon, at pindutin ang **Close 2026 and start 2027**.

**Ano ang mangyayari**

- Magiging 2027 ang book year. Bawat member ay may **Opening balance** na may petsang Jan 1.
- Ang **loan na hindi pa bayad** ay **ibinabawas muna sa take-home** ng member (offsetting, ayon sa kontrata ninyo), kaya sarado na ito sa bagong taon. Kapag kulang ang take-home, ang natitira lang ang dala sa bagong taon. Kung gusto mong dalhin na lang ang loan nang buo (parehong ID, due date, balance at penalty), i-off ang **Deduct unpaid loans and program balances first** sa Reports → Distribution (Hakbang 13).
- Ang **balance sa programs** (hal. bigas) ay dala rin, nang hindi na pinapatungan ulit ng interest.
- Magsisimula ulit sa zero ang earnings, OSF, at expenses. Lilipat ang OSF calendar sa unang linggo ng bagong taon.
- Hindi nagbabago ang **cash on hand**: ito pa rin ang dating cash, bawas ang ibinayad palabas. Sa Cash flow, nasa hiwalay na column ito na "Opening balance".
- Ang bilang ng loans na nabayaran na ng member ay natatandaan, kaya tuloy ang tier niya (Second Loan, Third Loan…). Ang rotational loan ay puwede ulit i-avail sa bagong taon.
- Ang vouchers ng Yearly plan ay puwedeng panatilihin (magsisimula ulit ang progress, uusad nang isang taon ang due date).
- Makakatanggap ng notification ang lahat, at makikita ng member ang **Past years** sa account book niya.

**Pagkatapos**

- Sa parehong page, nakalista ang **Closed year**: **Summary** (CSV ng take-home, paid out at carried ng bawat member) at **All records** (lahat ng entries ng taong iyon; i-download at itago).
- **Reopen** kung may namali: ibabalik nito ang nakaraang taon nang eksakto gaya noong isinara. Mabubura ang mga na-record sa bagong taon mula noon (sasabihin ng app kung ilan), kaya gawin ito agad.

**Tandaan**

- Ang pinili ng bawat member (kunin lahat, magtabi ng contribution, magtabi ng lahat, o magtabi ng piniling halaga), ang rounding, at ang pagbawas ng utang ay sa **Reports → Distribution** itinatakda. Iyon mismo ang gagamitin ng Close year.
- Ang "Paid out" ay talaan lang ng dapat ibigay. Ikaw pa rin ang mag-aabot ng pera.
- Kapag sinabi ng app na **kulang ang cash box kumpara sa dapat matanggap ng members**: karaniwan itong galing sa **Referral bonus**, na idinadagdag sa earnings ng member pero walang perang pumasok (ganito rin ang bilang sa Excel). Itatala ito ng app bilang shortfall sa bagong taon para manatiling tama ang cash on hand.
- Ang tubo ng programa na hindi pa naipapasa bilang yield ay ipasa muna (**Programs → Share profit**) bago isara ang taon. Sasabihin din ito ng app sa Year-end kung may natitira. Hindi na ito bibilangin ulit sa bagong taon.

---

## Hakbang 12 — Wika ng app (Taglish o English)

Dalawa ang pagpipilian, at magkahiwalay ang setting ng coop at ng bawat tao.

**Para sa buong coop (admin):** **Settings → Coop rules & contact → Language → App language for everyone**, tapos **Save**. Ito ang makikita ng lahat ng members at admins hangga't wala silang sariling pinili. English ito sa simula; piliin ang **Taglish** kung iyon ang gusto ninyo para sa lahat.

**Para sa bawat member o admin:** pindutin ang bilog na may initials mo (sa itaas sa phone, sa ibaba ng menu sa computer) → **Language** → **English** o **Taglish**. Sa device na iyon lang ito, at mas masusunod ito kaysa sa setting ng coop. May parehong switch sa ilalim ng sign-in page, para mapili na bago pa mag-login. Kapag nagpalit, magre-reload sandali ang app.

**Ano ang nasasakop**

- Menu, buttons, forms, mga paliwanag, notifications sa bell, Coop rules page, resibo (pati ang picture na sine-share), at mga paalala.
- Ang **phone notification** (push) at ang **kusang paalala** ay sumusunod sa wika ng **coop**, hindi sa pinili ng bawat tao, dahil sa server ito ginagawa bago ipadala.
- Sadyang iniwan sa English ang mga salitang ginagamit na ninyo: Contribution, OSF, Loan, Voucher, Yield, Take-home, Statement, Dashboard, at mga pangalan ng buwan.

**Ano ang hindi isinasalin**

- Lahat ng na-type ng tao: messages, announcements, remarks, pangalan ng programa at voucher.
- Mga lumang entry sa **History** at ang mga awtomatikong sagot na naipadala na (nakasulat na ang mga iyon sa wika noong ginawa).
- Mga CSV at backup file, at ang halaga na nakasulat sa salita sa resibo ("Seven hundred pesos only").
- May ilang mahahabang paliwanag sa mga admin page na English pa. Sa huling bilang sa demo coop, 940 na magkakaibang text ang lumabas sa Taglish mode at 274 ang kapareho pa ng English; karamihan doon ay ang mga salitang sadyang iniwan, mga petsa, at data ng coop.

Hiwalay pa rin ang **Language ng Assistant** (Hakbang 7): iyon ang wika ng isinusulat ng AI, hindi ng app.

Kailangang **naka-publish ang pinakabagong `database.rules.json`** para ma-save ang setting ng coop. Kapag luma pa ang rules, hindi lalabas ang "App language for everyone", pero gagana pa rin ang sariling pili ng bawat tao.

---

## Hakbang 13 — Bigayan (Distribution), member na biglang aalis, at Final receipt

**Reports → Distribution.** Dito makikita kung magkano ang matatanggap ng bawat member at kung magkano ang ilalabas mo.

**Ang computation ng bawat member**

| Linya | Ibig sabihin |
|---|---|
| Contribution + OSF paid + Earnings | Lahat ng inihulog at kinita niya (yield na hinati ayon sa contribution, bahagi niya sa interest ng sarili niyang loan, bonus at tubo ng programa) |
| Less: share sa expenses | Pantay na hati ng active members |
| = Take-home | Kapareho ng nasa Take-home report |
| Deducted | Hindi bayad na loan (interest muna, tapos principal, tapos penalty) at balance sa programa. Ang bahagi niya sa interest na binayaran sa ganitong paraan ay ibinabalik din sa kanya, gaya ng sa karaniwang bayad ng interest |
| = Net | Ang hahatiin sa dalawa: **itatabi** bilang beginning balance sa susunod na taon, at **iaabot** ngayon |

**Mga setting (para sa lahat)**

- **Unless a member chooses otherwise** — kunin lahat (lump sum), itabi ang contribution, o itabi ang lahat. Sa simula, "itabi ang lahat" ito, kaya ₱0 ang "To hand out"; nakasulat sa ilalim nito kung magkano **kung kukunin ng lahat ang lahat**.
- **Round what is handed out** — eksakto, buong piso, ₱5, o ₱10. Ang diperensya ay maiiwan sa pondo ng coop at nakasulat sa resibo.
- **Deduct unpaid loans and program balances first** — naka-on sa simula dahil iyon ang nasa kontrata ninyo (Offsetting). I-off kung dadalhin na lang ang loans sa susunod na taon.
- **Members can see their own computation** — naka-off sa simula. Kapag in-on, makikita ng bawat member sa account book niya ang **sarili niyang** computation.

**Para sa isang member:** pindutin ang **Choice** para sa sarili niyang pili, kasama ang **magtabi ng piniling halaga**. Mas masusunod ito kaysa sa setting para sa lahat.

**Sa araw ng bigayan**

1. Sa itaas, makikita kung sapat ang **cash on hand** para sa iaabot. Kapag kulang, nakasulat kung magkano at kung magkano ang nasa loans pa.
2. **Details** — ang buong computation ng member, puwedeng i-Print o i-Share bilang picture.
3. **Release…** — ilagay ang petsa, Released via, reference no. at proof. Lalabas agad ang **Final receipt**: buong detalye, halaga sa salita, tatak na "Released", at linya ng pirma ng tumanggap at ng nagbigay. Aabisuhan ang member at makikita niya ito sa account book niya.
4. **Undo** kung namali. **CSV** para sa buong report.
5. Pagkatapos, **isara ang taon** (Hakbang 11). Ang Release ay talaan lang na naiabot na ang pera; ang mismong paggalaw sa book ay sa pagsasara ng taon nangyayari, gamit ang mga piniling ito.

Pagkasara ng taon, nasa Distribution pa rin ang nakaraang taon (piliin sa itaas), kaya puwede pang mag-Release at maglabas ng Final receipt. Sa member, nasa **Past years** ang Final receipt.

**Member na biglang aalis** — tab na **A member leaving early**

- Piliin ang member. Lalabas ang computation ngayong araw. Puwedeng alisin ang tick ng **Earnings to date**, **OSF they have paid**, **Less their share of expenses**, o **Less what they still owe**, ayon sa pasya ng coop.
- **Record that they left…** — itatala ang buong contribution bilang withdrawal, ang loans at balance bilang bayad, at lalabas ang Final receipt. Bababa ang cash on hand nang eksakto sa iniabot.
- Hindi ito naa-undo sa isang pindot (kailangang burahin ang mga entry), kaya ipa-type ang ID bago mag-save. Kung ayaw mo nang makapag-login ang member, i-Switch off sa Logins & access.
- Ang ibinawas na share sa expenses at ang earnings na hindi isinama ay maiiwan sa pondo ng coop.
- Paalala mula sa kontrata ninyo: hindi mawi-withdraw ang contribution bago ang ikalawang linggo ng December. Kinukuwenta at itinatala lang ng page na ito ang ipapasya ninyo.

**Hindi ginagawa ng app:** ang "tithes o 10%" na nabanggit sa Definition of Terms. Wala ito sa Excel ninyo, kaya hindi ko ito ibinawas. Sabihin kung dapat.

---

## Hakbang 14 — About us at mga form

**About us** (nasa menu ng lahat) ang laman ng About Us paper ninyo, salita por salita: kasaysayan, Mission, Vision, Values, Requirements, **Terms and agreement**, at **Definition of terms**. May button din para sa mismong PDF.

**Forms** — tatlo, gaya ng nasa papel:

| Form | Laman |
|---|---|
| Membership contract | Pangalan, birthdate, email, contact no., address, Premium o Non-Premium, bayad sa OSF, weekly o monthly, at (optional) photo ng valid ID |
| Rotational loan form | Schedule, Cash o G-Cash no., ilang buwan babayaran |
| Individual loan form | Pati halaga (₱1,000 pataas) at komento |

- **Member:** Fill out → i-tick ang pagsang-ayon → i-type ang buong pangalan bilang pirma → Send. Makikita niya sa **Your forms** kung Waiting, Approved o Declined.
- **Admin:** may bilang sa tab na Forms kapag may naghihintay, at may message din sa Messages. **Open** para basahin o i-print; **Approve** o **Decline** na may note (aabisuhan ang member); **Release the loan** para bumukas ang Release loan na may laman na. **Fill out for a member** kung papel ang ibinigay niya.
- **Print blank** para sa bagong applicant na wala pang login.
- Ang **photo ng ID** ay nakikita lang ng member na nagpadala at ng admins; hindi ng ibang member o officer. Hindi ito kasama sa backup file.
- Ang pag-approve ng contract ay hindi kusang nagbabago ng record ng member; i-edit ang member kung may nagbago (terms, contact).
- Kapag binago ninyo ang papel, sabihan ako para ma-update ang nakasulat sa app.

**Loan forms ng member, at ang check ng system**

- Sa member, ang **Request a loan** (sa Messages at Dashboard) ay nagbubukas na ng dalawang form ng coop: Rotational loan form at Individual loan form. Nandoon pa rin ang maikling request kung iba ang kailangan.
- Bago pa maipadala, sinasabi ng form kung **Eligible**, **Eligible, with things to check**, o **Not eligible yet**, at **bakit**: kulang pa sa ₱1,000 na contribution at magkano pa ang kulang; may loan pang hindi bayad at magkano; nakuha na ang rotational loan ngayong taon; lampas sa limit ang hinihiling at magkano ang sobra; overdue na loan at penalty; atrasadong OSF; utang pa sa programa; required na voucher na lampas na sa due date.
- Sa admin, parehong check ang nasa itaas ng form at sa listahan, dagdag ang **cash on hand** kung kaya ang loan at kung ilang loan form ang nauna (first come, first served). Inuulit ito sa mismong Approve.
- Hindi hinaharangan ng app ang pag-approve: paalala ito, at ikaw pa rin ang magpapasya.

---

## Hakbang 15 — Para sa gustong sumali: public na About us at application

**Ang link:** `https://your-coop.vercel.app/#about` (palitan ng sarili ninyong address). Bukas ito **kahit walang login**: About us, Terms and agreement, Definition of terms, at **How to join**. May **Share this page** sa About us ng members at admin, at may link din sa sign-in page ("About the coop, and how to join").

**Ang takbo**

1. Babasahin ng gustong sumali ang page, tapos **Fill out the membership contract** sa How to join. Kapareho ito ng nasa papel. Tinitingnan agad kung kumpleto at kung 18 pataas.
2. Darating ito sa **About us → Forms → People who want to join**. May bilang sa menu, at kasama ito sa Check-up ng Assistant.
3. **Open** — makikita ang contract at ang napansin ng system: edad, kapangalan o kaparehong contact number sa mga member na, kung may photo ng ID, kung lampas na sa unang linggo ng June, at ilang linggo ng OSF ang dapat habulin.
4. **Approve…** — tingnan ang pangalan, petsa ng pagsali, terms at halaga ng hulog, tapos i-save. **Magiging member na siya**: may sariling ID, at ang birthdate, address, contact at email niya ay nasa record na (admins lang ang nakakakita). Ang contract at photo ng ID ay nasa Forms received.
5. Para makapag-login siya: **Logins & access → Set default password** (ginagawa nito ang login ng bawat member na wala pa).
6. **Decline** kung hindi tatanggapin. Walang login ang applicant, kaya ikaw ang magsasabi sa kanya. Binubura ang photo ng ID niya.

**Dapat mong malaman**

- May switch sa itaas ng listahan para **isara ang application** (hal. pagkatapos ng unang linggo ng June). Kapag sarado, sinasabi ito ng page at nakatago ang form.
- Dumadaan ang application sa server (`api/apply.js`), hindi diretso sa database, kaya **sarado pa rin ang database sa hindi naka-login**. Hanggang 3 application kada araw mula sa iisang connection, at hihinto ito kapag 40 na ang hindi pa nababasa.
- Kailangan nito ang parehong `FIREBASE_SERVICE_ACCOUNT` at `FIREBASE_DATABASE_URL` sa Vercel na gamit ng ibang server functions.
- Ang makikita ng publiko ay ang nakasulat lang sa papel ninyo. Walang pangalan ng member o numero ng coop sa page na iyon.

---

## Hakbang 16 — Status ng release sa Programs

Bawat **release** (utang) sa isang programa ay may lagay na:

| Para sa item (bigas, paninda) | Para sa cash |
|---|---|
| Preparing | Preparing |
| Ready for pick-up | Ready to release |
| Delivered | Released |

- Sa **Programs → Edit**, piliin kung **item** o **cash** ang natatanggap ng members.
- Sa **Record release / payment**, piliin ang **Where it stands**. "Preparing" ito sa simula; piliin ang huli kung naiabot na agad.
- Sa listahan ng Entries, isang pindot lang ang **Mark ready** at **Mark delivered** (o **Mark released**). Aabisuhan ang member sa bawat hakbang, at nakikita niya ito sa account book niya.
- Sa card ng programa, nakasulat kung ilan ang inihahanda at ilan ang handa na; kasama rin ito sa Check-up.
- Ang mga lumang entry na walang status ay hindi ginagalaw.

**Mga salita sa app:** sa English, "profit", "release" at "payment" na ang gamit (wala nang "tubo", "utang" o "hulog" sa gitna ng English na pangungusap). Sa Taglish, tubo, utang at hulog pa rin.

---

## Hakbang 17 — Paano gumagana ang Programs (recording, bayad, status)

Ang programa ay hiwalay na listahan sa main fund: bigasan, paninda, o pautang na cash. Ganito ang takbo ng isang entry mula simula hanggang dulo. Nasa itaas din ito ng Programs page, sa **How a program works**.

1. **Add program** — pangalan, kung **item** o **cash** ang natatanggap, unit (sako, kilo), presyo kada unit, **interest (%)** na idinadagdag sa bawat utang, at ang **cost** mo kada unit (dito kinukuha ang tubo).
2. **Record release / payment → Release** — kapag may kinuha ang member. Piliin ang member, dami at halaga. Ang utang niya ay halaga + interest. Ilagay ang **Where it stands**: Preparing → Ready → Delivered (o Released kung cash). Aabisuhan ang member sa bawat hakbang (Hakbang 16).
3. **Pay** — sa listahan ng members ng programa, may **Pay** sa tabi ng bawat may balance. Bubukas ang form na napili na ang member at naka-Payment na; halaga na lang, **Paid via**, **Reference no.** at screenshot kung meron. Bababa ang balance, may resibo, at aabisuhan ang member. (Pareho lang ito ng Record release / payment → Payment.)
4. **Balance at tubo** — sa card ng programa: magkano ang nakuha, nabayaran, at natitira. Ang tubo ay nabubuo habang pumapasok ang bayad. Ang **Share profit** ang naglilipat ng kinitang tubo papunta sa earnings ng members, ayon sa rule ng voucher ng programa sa Yearly plan (Hakbang 8).
5. **May mali?** — pindutin ang **lapis** sa entry para itama o **Delete**. Nakatala sa **History** ang bawat pagbabago at bura.

Sa member: nakikita niya sa account book niya ang kinuha, nabayaran, balance, at kung nasaan na ang release niya. Kung may voucher ang programa, puwede rin siyang mag-request mula sa Yearly plan.

---

## Hakbang 18 — Pagbura ng data

Tatlong paraan, depende sa gusto mong mangyari:

| Gusto mo | Gawin |
|---|---|
| Alisin ang **isang maling entry** | Pindutin ang **lapis** ng entry → **Delete**. (Collections, Loans, Expenses, Programs, Yearly plan.) |
| Burahin ang **buong klase ng records**, halimbawa ang mga test entry bago ang totoong gamit | **Settings → Data → Erase data…** |
| **Ibalik sa dating lagay** o palitan ang lahat | **Settings → Data → Import**, gamit ang backup file o ang orihinal na `your-coop-data.json` |

**Erase data** (admin lang):

1. I-check ang buburahin: Collections, Loans, Expenses, Program entries, Programs, Yearly plan, Distribution records, Past years, Forms and applications, Notifications. Nakasulat sa tabi kung ilan ang laman.
2. **Download everything** muna. Hindi tutuloy ang pagbura kung walang backup na na-download sa loob ng huling isang oras sa device na iyon.
3. I-type ang **ERASE**, tapos **Erase**.

- **Hindi nito binubura** ang members, mga login, settings, coop rules, About us, messages at History. Nakatala sa History kung ano ang binura at kailan.
- **Hindi na ito maibabalik** maliban sa pag-Import ng backup, kaya itabi ang na-download na file. Naibabalik ng backup ang records, pati ang mga form, application at text ng About us. **Hindi kasama sa backup** ang mga litrato (ID at proof of payment), ang notifications, at ang archive ng saradong taon (i-download muna iyon sa Settings → Data → Year-end → **All records** kung buburahin ang Past years).
- Kapag **Programs** ang binura, kasama ang entries nito at ang mga voucher na nakakabit dito. Ang tubong naibahagi na sa earnings ng members ay entry sa Collections, kaya maiiwan iyon maliban kung burahin din ang Collections.
- Para **alisin ang isang member**: Members → lapis → **Delete member** (puwede lang kung wala siyang transaction; kung meron, **Record that they left** sa Distribution, Hakbang 13). Ang login niya ay sa Logins & access.
- Ang **Import** ay pumapalit sa lahat ng records ng laman ng file; ang mga login ay hindi nagagalaw. Kapag backup na galing sa app ang file, ibinabalik din nito ang mga form, application at text ng About us gaya ng nasa backup. Kapag ang orihinal na `your-coop-data.json` ang in-import, hindi ginagalaw ang mga iyon.

---

## Hakbang 19 — Pag-edit ng About us (kapag may nabago sa terms)

Ang About us ay nagsisimula sa mismong nakasulat sa papel ninyo (ang PDF). Kapag may nabago, ang admin ang mag-e-edit sa loob ng app; walang kailangang i-upload ulit.

1. **About us** → piliin ang tab (About us, Terms and agreement, o Definition of terms) → **Edit this part**.
2. Baguhin ang text. Isang item kada linya; ang linyang nagsisimula sa **dash (-)** ay napupunta sa ilalim ng linyang nasa itaas nito. Sa Terms, puwedeng magdagdag, magpalit ng pamagat, o mag-alis ng section.
3. Naka-check ang **Tell all members that this was updated**. Isulat sa **What changed** ang maikling paliwanag (hal. "₱100 na ang penalty"); iyon ang lalabas sa notification ng lahat ng member.
4. **Save.** Makikita agad ito ng members at ng public na page (`…/#about`), at may nakasulat na "Updated" at petsa. Nakatala rin sa History.

- **Back to the original text** — ibinabalik ang bahaging iyon sa nakasulat sa papel.
- Ang **PDF** ay ang orihinal na papel pa rin; kapag may na-edit na, "The original paper (PDF)" na ang pangalan ng link para malinaw na ang page ang bago. Kung gusto mong palitan ang PDF mismo, palitan ang `public/about-us.pdf` sa GitHub (parehong pangalan ng file).
- Ang **binabago nito ay ang nababasa**, hindi ang computation. Kapag nagbago ang halaga ng OSF, interest, penalty o rotational loan, baguhin din sa **Settings** (iyon ang ginagamit ng app sa pagkuwenta).
- Kailangan dito ang pinakabagong `database.rules.json` (tingnan ang "Kapag nag-update ka ng app").

---

## Hakbang 20 — Mga bago sa bersyong ito (branding, rules, tithes, officers, forms, account book)

**Una sa lahat:** i-publish ulit ang `database.rules.json` sa Firebase (Hakbang 1.4). Hangga't luma ang rules, ang mga bagong tampok sa ibaba ay naka-off o may paalalang "publish the latest rules"; ang dati ay gumagana pa rin.

1. **Branding** — Settings → *Branding*: ilagay ang logo ng coop at pumili ng kulay (o mismong hex). Nakikita ito ng lahat, pati sa sign-in page, resibo at shared images. Pindutin ang **Save** para ma-apply sa lahat; **Undo my changes** para bumalik. Hindi nagbabago ang app icon na nasa phone (iyon ay nasa `public/icons`).
2. **Late penalty** — Settings → *Coop rules*: **Penalty is** → fixed na halaga, **5% ng buong loan**, o **5% ng natitirang balance** (kada 30 araw na lampas sa due date). Ang porsyento ay puwede mong baguhin.
3. **Tithes at Sustainability Fund** — Settings → *Coop rules*. Pareho **naka-off** sa simula. **Tithes** (default 10%) ay kinukuha sa ROI/kita ng bawat active member at lumalabas sa distribution nila. **Sustainability Fund** (halimbawa 20%, o fixed na halaga bawat member) ay kinukuha rin sa kita; **admin lang** ang nakakakita ng balance nito. Parehong itinatabi sa tabi at **wala sa cash on hand**. Sa **Distribution** may panel para sa **Funds** (gamitin ang **Use** kapag may ginastos mula rito).
4. **Mahigpit na patakaran sa voucher** — Yearly plan → Add/Edit voucher → *Strict rule*: halimbawa, kapag hindi natapos ng member ang rotational loan pagsapit ng finish-by date, awtomatikong ibabawas ang halaga o porsyento mula sa **kita (kita)** o **hulog (contribution)** nila sa distribution. Nakikita ito ng member sa sariling voucher, at ng admin sa Distribution (“Not completed: …”). Kapag tinick ng admin na tapos na, nawawala ang bawas.
5. **Release ng distribution** — ang Release ay ibinabawas sa **cash on hand**, isinasara ang account ng member sa pinal na halaga, at humihinto na ang pagkuwenta ng income nito sa account book. May **final receipt** na “Your distribution for 20xx” sa itaas ng account book niya.
6. **Officers na may sariling access** — Settings → *Logins & access* → *Admins & officers* → Manage: piliin **Viewer → Officer** at para sa bawat area (Payments, Loans, Expenses, Programs, Distribution, Messages, Forms, Members) piliin ang **Look only** o **Can modify**. Lahat ng officer ay nakakabasa ng buong libro; ang area lang ang nagpapahintulot na magsulat. Maglagay din ng **Title** (halimbawa Treasurer) na lumalabas sa pirma.
7. **FORM tab at mga form** — dumarating sa dashboard (may label) ang mga form na natanggap; ang loan forms ay nasa **Loans** bilang “Loan forms waiting” (Release the loan / Decline), ang membership forms ay nasa bagong **FORM** tab. Puwede kang gumawa ng **bagong form** (New form) bukod sa contract, rotational loan form at individual loan form; kusang napupunan ng sistema ang detalye ng member, may **digital na “Signature over printed name”**, at puwedeng i-share ang link (kailangan ng sign-in ng member).
8. **Pirma ng President/approver** — Forms → *Signatures*: i-save ang pirma at pangalan ng president/approver; awtomatikong nalalagay ito sa mga na-approve na loan form at resibo.
9. **Release loan** — may **Due date** na nase-save sa loan. Kapag galing sa loan form ang release, na-a-approve ang form at **natatanggap ng member sa Messages ang “approved and released” na resibo** (may due date, pangalan at pirma ng approver), may notification din.
10. **Developer seat (para sa SaaS)** — hindi nakikita ng coop admin. Tingnan ang **Hakbang 21** para sa buong Developer console.
11. **Account book ng member (flip book)** — ang pahina ay *My account book*: cover na may taon (at **RELEASED** na stamp kapag na-release na), pagkatapos mga pahina (Summary, Earnings, Receipts, Transaction log…). I-swipe, pindutin ang Next/Back o ang mga tuldok, o gamitin ang arrow keys. Ang sariling libro ng member ang una; ang buod ng buong coop ay nasa ibaba. May **profile picture** na puwedeng palitan sa cover (Add a profile picture).
12. **Pagsali (How to join)** — hiwalay na ngayon ang **profile picture** (nagiging profile picture nila pagka-approve) at ang **requirements** (hanggang 4 na litrato; piliin kung anong dokumento ang bawat isa). Nakikita ng admin ang dalawa sa application, at ang “What the system sees” ay nagsasabi kung ano ang dumating.
13. **Backup** — kasama na sa **Download everything** at sa import ang mga bagong setting, due date ng loan at strict rule ng voucher.

**Mga hangganan (tapat na paalala):** hindi pa ito nasubukan sa totoong Firebase at totoong Vercel (simulated lang); ang PWA icon sa phone ay hindi nababago ng Branding; ang shared na link ng form ay kailangan pa rin ng sign-in; ang Tithes at Sustainability Fund ay **naka-off** hangga't hindi mo binubuksan; at ang Developer seat ay mano-manong idinadagdag sa database (sinadya, para walang paraan ang coop admin na makita o gumawa nito).

## Hakbang 21 — Developer console, Subscription ng coop, at GCash ng members

Para ito sa planong ibenta ang system sa ibang coop: ikaw (developer) ang may kontrol kung hanggang kailan ito magagamit at aling bahagi ang bukas, at ang admin ng coop ay may sariling page para magbayad sa iyo.

**Una:** i-publish ulit ang `database.rules.json` (Hakbang 1.4). Kapag luma pa ang rules, may paalala sa admin at hindi mase-save ang mga nasa ibaba.

### A. Ang iyong Developer console (ikaw lang)

1. Firebase Console → **Authentication → Users → Add user**: gumawa ng sariling login mo (email na iba sa admin ng coop). I-copy ang **User UID**.
2. **Realtime Database → Data**: gumawa ng `devs` at sa loob nito ang `<UID mo>` = `true`.
3. Mag-sign in sa app gamit ang login na iyon. Hindi coop ang bubukas kundi ang **Developer console**, na may sariling menu: Overview, Payments, Access & restrictions, Billing & banner, Messages, Updates, History. **Wala kang access sa loob ng libro ng coop** (members, pera, loans, messages ng members): iyon ay sinadya at hinaharang din ng database rules.
4. **Billing & banner**: ilagay ang personal **GCash number**, pangalan, **QR code**, instructions, at ang mga **plan** (pangalan, halaga, ilang araw ang idadagdag). Dito rin ang **Next payment** na lalabas sa admin. Sa ibaba, ang **Banner** na lalabas sa dashboard ng admin (Information / Warning / Urgent; ang Urgent ay pula at kumikislap); nananatili ito hangga't hindi mo pinapatay.
5. **Payments**: lumalabas ang bayad na ipinadala ng admin (halaga, reference number, **View receipt**). Tingnan sa totoong GCash mo, tapos **Approve** (itatanong kung ilang araw; ipapakita ang bagong paid-until date) o **Decline** (kailangan ng dahilan, makikita ng admin). Kapag na-approve, **kusang humahaba ang license** at kusang naaalis ang Locked / Read-only kung naka-tick. May awtomatikong message din sa admin.
6. **Access & restrictions**: **Paid until** (kusang nagla-lock pagkatapos nito), ilang araw bago mag-warn, mensahe, **Read-only**, **Locked**, at ang listahan ng mga bahagi ng system: bawat isa ay **Full**, **Look only** (nababasa pero hindi mababago) o **Hidden** (inaalis ang tab para sa admin at officers; hindi apektado ang sariling pages ng members). Mga bahagi: Collections and payments, Loans, Expenses, Programs, Yearly plan, Distribution, Members, Forms, Messages, Reports, Assistant, Year-end, About us, History. Ang unang walo ay hinaharang din mismo ng database rules; ang iba ay sa app.
7. **Messages**: mga hiling ng admin (may badge) at ang mga **Notice** na ipapadala mo (lumalabas sa dashboard ng admin bilang banner).
8. **Updates**: magsulat ng tala ng mga binago ("Tithes report added"). **Draft** muna: hindi ito nakikita ng admin hangga't hindi mo pinipindot ang **Release**. Kapag na-release, may abiso at badge sa admin (Subscription → What's new). Puwedeng **Withdraw**.
9. **History**: lahat ng ginawa mo (payments, access, restrictions, billing, messages, updates). Hindi ito nakikita ng coop, at wala kang iniiwang bakas sa History ng coop.

### B. Ang admin ng coop

1. **Dashboard**: kapag may banner mo, malapit nang matapos ang subscription (ayon sa "warn days"), read-only, o may bagong notice, may **malaking banner** sa itaas na may buton na **How to pay and renew** at **Message the developer**. Hindi ito maitatago.
2. **Subscription** (sa menu): ang plan, paid-until at natitirang araw; **How to pay** (GCash number, pangalan, QR, hakbang); ang form para magbayad (piliin ang plan, nakikita ang eksaktong halaga, **reference number**, **screenshot ng resibo**, at tick kung ilalagay sa Expenses); **Your payments** (status, saklaw na petsa, resibo); **Messages** (mga notice mo at ang mga hiling ng admin, hal. "paki-dagdag ang report para sa…"); **What's new** (mga na-release mong update).
3. Kapag na-approve ang bayad at naka-tick ang "Record in Expenses", **kusang nilalagay sa Expenses ng coop** ang "Subscription: <plan>" nang isang beses lang.
4. Kapag **Locked** ang coop: lahat (admin, officers, members) ay nakakakita ng mensahe mo. Ang **admin** lang ay may buton na **Pay or renew the subscription** na nagbubukas ng Subscription page (iyon lang ang bukas) para makapagbayad. Pagka-approve mo, kusa siyang makakabalik sa app. Ang members at officers ay kailangang mag-reload.

### C. Pagbabayad ng members sa coop (GCash)

Settings → **How members pay**: ilagay ng admin ang GCash number, pangalan, QR code at note ng coop. Kapag nag-**Report a payment** ang member (para sa contribution, OSF, loan, programa o kahit ano), lumalabas ang number at QR, ang tatlong hakbang, at ang eksaktong balanse kapag loan o programa ang pinili. **Kailangan ang reference number at screenshot ng resibo** kapag hindi cash. Titingnan ng admin ang aktwal na GCash, tapos **View proof** → **Record this**, at awtomatikong mairerekord ito sa account ng member.

### Mga hangganan (tapat na paalala)

- Hindi pa ito nasubukan sa totoong Firebase at Vercel; simulated lang.
- **Kung nasa coop ang Firebase project at Vercel**, sila ang may-ari ng database: teknikal na kaya nilang burahin ang rules o ang license. Ang lock at restrictions ay mapagkakatiwalaan laban sa admin, officers at members **ng app**, hindi laban sa may hawak ng Firebase console. Para sa totoong SaaS: ikaw ang magmay-ari ng Firebase project at Vercel ng bawat coop, at login lang ng admin ang ibibigay mo sa kanila.
- Ang reference number at resibo ay ikaw ang nagche-check sa GCash; walang awtomatikong koneksyon sa GCash.
- Ang Developer console ay nasa English. Ang mga bagong bahagi para sa admin at members ay may Taglish.
- Hindi kasama sa **Download everything** ang subscription at GCash details (hindi ito bahagi ng libro ng coop).

## Hakbang 22 — Announcements, officers, voting, approvals, plans (Basic/Premium/Ultra), trial at safety backup

**Una:** i-publish ulit ang `database.rules.json` (Hakbang 1.4). Ang bagong rules ay may marker na `rv8`. Kapag luma pa ito, may paalala sa admin at hindi mase-save ang mga bagong bahagi sa ibaba.

### A. Para sa admin ng coop

1. **Announcements** (bagong tab, nakikita ng lahat): may **pinned** na mga paalala, **Events and deadlines** na may countdown (**dilaw** kapag malapit na, **pula** kapag lumampas na ang petsa), at **Needs your attention** na nagtataas ng mga votings, approvals at gawain ng nakakakita. Sa pag-post (Announcements → New): lagyan ng pamagat, uri (note / event / task) at petsa.
2. **Officers at positions** (Settings → **Officers & positions**): pindutin ang **Add the usual positions** (President, Vice President, Secretary, Treasurer, Auditor) o gumawa ng sarili. Bawat position ay may **access** (look / write bawat bahagi) at tick kung puwede siyang **magsimula ng voting**. Sa Users → Staff → **Manage**, piliin ang position ng officer: kusang pupunuin ang title at access. May **on/off** (Officers on): kapag off, wala ang position sa mga form pero **walang nabubura**.
3. **Voting** (menu): **Start a voting** → **Election of officers**, **Ideas, rules or programs** o **Yes or no on one proposal**. Piliin kung sino ang boboto (lahat o officers lang), ang paraan ng pagkapanalo (**The most votes wins**, **More than half of the votes cast** o **At least two thirds**) at ang **pinakamababang turnout (%)**. Dalawang yugto: **Nominations** (kahit sino sa pinapayagan ay puwedeng mag-nominate at mag-comment) → **Close nominations** → **Voting** → **End voting and count**. Ang boto ay **final at lihim** (ang admin lang ang nakakabasa ng lahat ng ballots para bilangin; ang member ay sarili lang ang nababasa). Pagkatapos: **report na may bars**, panalo, bilang ng boto at turnout. May deadline ang bawat yugto at kusang nagsasara (kapag bukas ang admin).
4. **Sino ang puwedeng magsimula ng voting o suggestion:** ang admin lang ang nagbibigay (tick sa position o sa Manage ng staff).
5. **Approvals** (menu): tingnan ang **Hakbang 23** sa ibaba; mas mahigpit na ito ngayon (hawak na ng database mismo ang loan at gastos).
6. **Subscription → Plans**: ang plan ninyo, ang mga kasama (✓) at kulang (🔒), at ilang members na ang gamit sa limit.

### B. Para sa developer (ikaw)

1. **Plans & features** → **Use the suggested plans**: **Basic ₱299** (hanggang 30 members, Assistant na sumasagot lang), **Premium ₱499** (hanggang 70, Assistant na naghahanda ng entries, officers, voting, programs), **Ultra ₱999** (walang limit, lahat, kasama ang approvals, backup at buong Assistant). Puwedeng baguhin ang pangalan, presyo, limit, antas ng Assistant, at **checklist ng features** bawat plan. Sa **Payments → plans**, piliin kung anong plan ang ibinibigay ng bawat bayad.
2. **I-apply sa coop**: piliin ang plan → **Apply this plan**; kusang naitatakda ang features, member limit at antas ng Assistant. May **fine-tune** at **Everything on, no limit** (para sa sarili mong test).
3. Ang feature na wala sa plan ay may **🔒** sa menu ng admin at pahinang nagsasabi kung aling plan ang may nito. Hindi ito nakikita ng officers at members.
4. **Trials & backups**: **Start a trial** (ilang araw, anong plan, at kung buburahin ang laman kapag hindi nag-subscribe). Nakikita ng admin ang banner na may natitirang araw at babala. Kapag nagbayad at na-approve mo, **natatapos ang trial at walang buburahin** (may buton ding **End the trial and keep the data**). Kapag natapos nang walang bayad: ang server (`api/trial.js`, araw-araw kasama ng reminders, o ang buton **Delete the trial data now**) ang magbubura ng members, entries at login ng members. **Naiiwan** ang login ng admin, ang license at ang subscription.
5. **Safety backup (kusang-loob)**: kung in-on ng admin (Settings → Data), may kopya ng libro na nase-save araw-araw (huling 7). **Nababasa mo ito, kasama ang personal na detalye**, kaya sinasabi ito ng app bago i-on. Puwede mong i-**download** o i-**send back** para ma-restore ng admin (dadaan sa karaniwang Import check).

### Mga hangganan (tapat na paalala)

- Simulated pa rin ang Firebase at Vercel sa mga test; hindi pa nasubukan nang totoo.
- Ang **rules** ang nagpapatupad ng bagong data (votes, positions, approvals, backup). Ang **lock icon at member limit** ay ginagawa ng **app**: kung ang coop mismo ang may-ari ng Firebase at Vercel, teknikal na kaya nilang lampasan ang mga ito. (Ang approvals sa loan at gastos ay hawak na ng database mismo mula sa Hakbang 23.)
- **Hindi** kusang nakukuha ng developer ang data ng coop. Ang backup ay opt-in lang; ito ang sadyang pagpili para manatili ang dating patakaran na walang open access ang developer.
- Ang pagbibilang ng boto at pag-close ng yugto ay ginagawa ng **session ng admin**; kung walang magbubukas bilang admin, maghihintay ang bilang.
- Ang Trial wipe ay kailangan ng deployed na server (`api/trial.js`) at ng cron; hindi ito gagana sa lokal lang.
- Ang Developer console ay nasa English; ang mga bagong bahagi para sa admin at members ay may Taglish.

## Hakbang 23 — Approvals na hawak ng database, presyo ng plans, at penalty ng required vouchers

**Una:** i-publish ulit ang `database.rules.json`. May bagong marker na `rv9`. Hangga't luma ang rules, hindi ka papayagan ng app na mag-record ng loan o gastos na sakop ng approval rule, at may paalala.

### A. Approvals: hindi lang paalala, kundi harang

1. **Menu → Approvals → Who approves what → Add a rule.** Para sa **gastos** (Adding an expense) at **loan** (Releasing a loan), maglagay ng **isang rule bawat antas ng halaga**. Halimbawa: *Gastos mula ₱10,000: 2 sa 4 ang aaprub* at *Gastos mula ₱50,000: 5 sa 7*. Hanggang 4 na rule bawat isa (gastos at loan).
2. Kapag may nag-record ng gastos o loan na umabot sa halaga, **hihingi muna ng approval ang app**. Ang request ay napupunta sa **malaking grupo** (halimbawa 5 sa 7 para sa ₱50,000). Hangga't hindi kumpleto ang "oo", **hindi ma-re-record ang pera**. **Hindi ito kaya ng admin, ng officer na may access, o ng pag-edit ng app**, dahil ang database mismo ang tumatanggi.
3. Bawat approver ay sumasagot ng **Approve** o **Disapprove** na may **dahilan**. Final ang sagot. Ang "oo" ay nadadagdag din sa **bilang** (`apprTally`) na siyang tinitingnan ng database. Ang **admin ay puwedeng isa sa mga approver**, pero isang boto lang siya.
4. **Final result:** kapag kumpleto ang bilang, "Approved: ready to record". Kapag hindi na maaabot ang kailangang bilang, "Disapproved". Ang request ay **nagagamit nang isang beses lang** at ang record ay may nakatalang approval (`ap`). Hindi puwedeng gamitin ang parehong approval sa pangalawang gastos, at hindi puwedeng itaas ang halaga ng na-record na (kailangan ng bagong approval kapag tinaasan ang halaga).
5. **Transparent sa lahat ng members:** ang rules, ang mga request, ang sagot ng bawat approver (pangalan, petsa at dahilan) at ang bilang ay **nababasa ng lahat ng naka-sign in**, sa tab na **Approvals** (Waiting, Decisions, The rules in force). May **notification sa lahat** kapag may bagong request, kapag natapos ang approval (Approved / Not approved) at kapag na-record ang pera. Ang bawat rule na idinagdag, binago o tinanggal ay may notification din.
6. **History log:** ang tab **Decisions** ay nagpapakita ng kung sino ang sumang-ayon o tumanggi, ang dahilan, ang final na resulta at kung anong record ang ginamit (`recorded as E-004`). Ang **tinangkang pag-record na hindi pa aprub** ay nakasulat din sa **History** ng coop (`blocked-approval`).
7. **Pagbabago ng rule na umiiral na:** hindi puwedeng basta burahin, patayin o baguhin ng admin ang rule na umiiral. Kailangan munang pumayag ang **sarili nitong approvers** (ang app ay magpapadala ng request). Para hindi ito mabalewala, ang rule ay dapat nasa slot (`loan1…4`, `exp1…4`) na ginagawa ng app mismo. Ang mga rule ng Hakbang 22 na gawa bago ito (walang slot) ay may tatak na **Not held: open and save it**; buksan at i-save para maging hawak ng database.
8. Ang mga uri na **Starting a new program, Changing the coop rules at Any other big decision** ay para sa **talaan at transparency**: sila ay may approval flow at log, pero hindi ito hinaharangan ng database.
9. Kapag walang **Approvals** sa plan ng coop, hindi na ipinapatupad ang harang (para hindi ma-stuck ang coop na nag-downgrade).

### B. Presyo ng mga plan: panimula lang

Ang Basic, Premium at Ultra ay **panimulang presyo**. Puwedeng tumaas depende sa gastos ng sistema (cloud at Firebase, hosting at domain, upgrade ng sistema, pagtaas ng presyo ng mga tool). May **disclaimer** na ito sa pahina ng Plans at ng Pay ng admin. **Developer console → Plans & features → Note about prices**: puwede mong palitan ang salita; kapag blangko, ang karaniwang salita ang gagamitin. Ikaw rin ang nagbabago ng presyo sa mga plan.

### C. Required na voucher na may penalty

**Yearly plan → Add voucher.** Kapag pinili ang **Required**, lalabas ang **Penalty for not completing it**: halaga o porsyento, kinukuha sa **kita (earnings)** o **hulog (contribution)** ng member na hindi nakatapos pagdating ng **finish-by date**. Gumagana ito sa **rotational loan**, sa **programa** at sa **gawain na tinitikan ng admin**. Kinukuha ito sa year-end distribution at nakikita ng member sa voucher at sa resibo. Ang hindi Required ay walang penalty.

### D. Mga hangganan

- Hawak ng database ang **loan release at gastos** lang. Ang **withdrawal ng contribution** at ang **year-end distribution** ay hindi pa hawak (may approval flow lang ang "Any other big decision" para sa talaan).
- Ang coop na may-ari ng sarili nitong Firebase ay teknikal na makapagbabago ng rules mismo sa Firebase console. Walang magagawa ang app doon.
- Ang admin ang pumipili ng approvers; ang gumagawa ng mga login ay admin din. Nasa mga member ang bantay: nakikita nila kung sino ang approvers, ang mga sagot at ang mga abiso.
- Ang pag-restore ng backup sa **lubos na bakanteng** libro na may umiiral na rule ay hihingi ng approval para sa malalaking gastos, kaya ibalik muna ang libro bago magtakda ng rules.

## Hakbang 24 — Maraming coop: bawat coop ay may sariling database, at ang trial ay hiwalay

**Ang patakaran:** *isang coop = isang Firebase project + isang Vercel project + isang GitHub repo.* Hindi naghahalo ang data ng mga coop dahil magkahiwalay ang database nila. Ang trial ay coop din: may sarili ring Firebase project (hiwalay sa bawat ibang coop).

**Bakit hindi isang database para sa lahat?** Ang app ay isinulat para sa isang libro bawat database, at sinadya ito: hindi nababasa ng developer ang libro ng coop, at hindi nagkakasabay ang rules ng iba't ibang coop. Ang pagsasama ng lahat sa isang database ay malaking pagbabago (lahat ng rules at server code), hindi isang setting.

### A. Gumawa ng package para sa isang coop

1. Gumawa ng bagong Firebase project para sa coop (README Hakbang 1) at kopyahin ang Web config nito sa isang file (hal. `bayanihan.json`).
2. Sa folder ng app: `node build.mjs`, tapos

   `node make-coop.mjs --name "Bayanihan Coop" --firebase bayanihan.json`

3. Lalabas ang `out/coops/bayanihan-coop.zip`. May sarili itong config at **Coop ID**, at may `SETUP-ng-coop-na-ito.md` na nakalista ang mga halaga ng coop na iyon.
4. Itinatala ng `coops/registry.json` kung aling Firebase project ang bawat coop. **Itago at i-backup ito.** Kapag gumawa ka ulit ng package para sa parehong coop (update), mananatili ang Coop ID. Kapag ginamit mo ang Firebase project ng ibang coop, **tatanggi ang script**.

### B. Proteksyon laban sa pagkakamali

- Ang unang admin (o ikaw, bilang developer) ang nagsusulat ng `meta/coopId` sa database, **isang beses lang** at hindi na mababago.
- Kapag may nag-deploy ng package ng coop A na nakaturo sa database ng coop B, **hindi ito magbubukas**: may paliwanag na lalabas at wala itong binabago.
- Ang coop na na-setup bago ang bersyong ito ay kusang nakakakuha ng Coop ID sa unang sign-in ng admin gamit ang bagong package.
- **Huwag ipamigay ang zip na may config ng isang coop.** Ang bawat package ay para sa coop na kinagawan nito. Para sa ibang coop, laging `make-coop.mjs`.

### C. Trial na hiwalay ang storage

1. Gumawa ng Firebase project para sa trial at ng package: `node make-coop.mjs --name "Bayanihan Coop" --firebase trial.json --trial` (`out/coops/bayanihan-coop-trial.zip`).
2. I-deploy ito sa sarili nitong Vercel project; Developer console → **Trials & backups → Start a trial**.
3. **Ituloy:** kapag nagbayad ang coop (o **End the trial and keep the data**), nananatili ang lahat sa project na iyon. Puwedeng ilipat sa coop ang pagmamay-ari ng project.
4. **Ilipat sa bagong project:** Settings → Data → **Download everything** sa trial, tapos **Import** sa bagong package. Dala ng import ang libro (members, hulog, loans, gastos, programs, plans, settings). **Hindi dala ang mga password at login**: kailangang gawan ulit ng login ang members.
5. **Burahin:** kusang binubura ng server ang laman kapag tapos ang trial na may "delete at the end", o **Delete the trial data now**. Para tuluyang alisin, burahin ang Firebase project at Vercel project.

### D. Mga hangganan (tapat na paalala)

- Kailangan ng **bagong Firebase project at Vercel project sa bawat coop at trial**: mano-mano ang setup (mga 30 minuto) at kailangang i-deploy ang update sa bawat isa. Tingnan sa Google/Vercel ang limit ng dami ng project sa account mo.
- Ang Coop ID ay panangga sa pagkakamali, hindi sa may hawak ng Firebase console.
- **Ang base package ay may neutral na pangalan at logo** (mga text, icon ng PWA at ang About us na PDF). Ang Branding ay nagpapalit ng pangalan at logo sa loob ng app, hindi ng lahat ng ito. Kailangan ito ng hiwalay na trabaho bago ibenta sa ibang coop.

## Hakbang 25 — Bagong coop: sariling pangalan, logo, kulay at About us

Ang `make-coop.mjs` (Coop Maker) ay gumagawa na ng package na **may sariling hitsura ng coop**. Bawat coop ay may `profile.json`: pangalan, maikling pangalan, motto, wika, kulay, logo, About us at PDF ng sariling papel.

1. `node make-coop.mjs --init "Pangalan ng Coop"` gumagawa ng folder na `coops/<slug>/`.
2. Punan ang `profile.json` at `firebase-config.json`; ilagay ang `logo.png` at `about-us.pdf` kung meron.
3. `node make-coop.mjs --dir coops/<slug>` (`--trial` para sa trial).

Ang mga hindi nilagay sa `about` ay napapalitan ng **neutral na papel** (walang detalye ng ibang coop, walang halagang partikular sa isang coop sa mga form). Ang logo at mga icon ng PWA ay ginagawa mula sa logo ng coop (o monogram ng initials). Ang admin ay puwede pa ring magpalit ng logo, kulay at About us sa loob ng app; iyon ang masusunod.

Ang buong hakbang para sa bagong coop (mga account, Firebase, GitHub, Vercel, admin, developer login, plan, pag-turn over) ay nasa **Gabay sa Pag-setup ng Bagong Coop** (PDF). Ang `--original` ay para lang sa sarili mong unang coop.

**Mga hangganan:** hindi pa nasubukan sa totoong Firebase at Vercel ng ibang coop. Ang Vercel Hobby ay para sa hindi-komersyal na gamit lang (tingnan ang Fair Use Guidelines nila); ang Firebase ay may limitasyon sa dami ng project kada Google account. Ang server (`api/`) ay walang Coop ID check; ang proteksyon ay nasa app at sa rules.

## Kapag nag-update ka ng app

1. I-upload ang bagong laman ng zip sa GitHub (overwrite) at hintaying mag-"Ready" sa Vercel.
2. **I-publish ulit ang `database.rules.json`** sa Firebase (Hakbang 1.4). Kapag luma pa ang rules, gagana pa rin ang app pero may lalabas na paalala sa admin na "needs the latest database rules", at hindi gagana ang mga bagong bahagi (Yearly plan, Required / Optional at tubo share ng voucher, paid via / reference / proof, Report a payment ng member, reminders switch, Year-end, ang App language for everyone, at ang mga bago ngayon: pag-save ng settings at pinili sa Distribution, Release at Final receipt, Record that they left, pagpapadala ng mga form sa About us, pagbasa at pag-approve ng applications ng gustong sumali, ang status ng release sa Programs, at ang pag-edit ng About us). Ang computation ng bigayan at ang pag-print ng mga form ay gumagana pa rin kahit luma ang rules.
3. Hindi kailangang i-import ulit ang data.

---

## Araw-araw na gamit (admin)

| Gusto mong gawin | Saan |
|---|---|
| Mag-record ng hulog / OSF / yield | Collections → Record collection. **Wala na ang OSF sa Type.** Kusang nakalagay ang OSF na ₱10 (isang linggo) sa bawat hulog; palitan ang halaga kung ilang linggo ang babayaran (₱30 = 3 linggo), o burahin kung wala. OSF lang ang bayad? Iwanang blangko ang Amount. Ang ₱10 kada linggo ay napapalitan sa Settings → Coop rules & contact. |
| Makita kung magkano ang ibibigay sa bigayan, at mag-release | Reports → Distribution |
| May member na biglang aalis | Reports → Distribution → A member leaving early |
| Basahin o i-approve ang form ng member | About us → Forms |
| Maglabas ng loan, mag-record ng bayad | Loans |
| Pautang na bigas at iba pang programa | Programs → Add program, tapos **Record release / payment** kada member (release = utang, payment = hulog) |
| Sumagot sa message o loan request | Messages (may **Reply with the assistant** para sa draft, Taglish o English) |
| Maglagay ng voucher o tingnan kung sino ang nakatapos | Yearly plan |
| Ipasa ang tubo ng programa sa members | Programs → Share profit |
| Gawing required o optional ang voucher, at itakda ang share ng nag-avail | Yearly plan → Add voucher o Edit |
| Ipakita sa members ang mga patakaran | Coop rules (kusang nakasulat) |
| Makita ang mga na-miss o kailangang asikasuhin | Assistant → Check-up |
| Magtanong, magpa-summary, o magpa-record gamit ang chat | Assistant → Chat |
| Makita kung sino ang nag-view | Logins & access → Who viewed |
| Makita ang lahat ng na-add, na-edit, na-delete, at galaw ng viewers | History |
| Makita kung sino na ang nagpalit ng password at kailan | Logins & access → column na Login ("Own password · Set/Changed …"), at History → Viewer activity |
| Na-forget ng member ang password | Logins & access → Reset password (babalik sa default; uulitin niya ang birthdate step) |
| Pansamantalang alisin ang access ng member | Logins & access → Switch off |
| Ilagay kung paano binayaran, reference no. at proof | Sa mismong form ng hulog o bayad (Paid via, Reference no., Proof of payment) |
| Magbigay ng resibo | Icon ng resibo sa tabi ng entry → Print o Share |
| I-record ang ni-report na bayad ng member | Messages → Payment report → View proof → Record this |
| Magpaalala ngayon na | Settings → Data → Automatic reminders → Send reminders now |
| Isara ang taon | Settings → Data → Year-end |
| Backup | Settings → Data → Download backup (gawin kahit buwan-buwan) |

**Tungkol sa Programs:** hiwalay ang listahan ng bawat programa sa main fund. Hindi nito ginagalaw ang Total subscribed, cash flow, o earnings. Ang Rotational loan ay nasa Loans pa rin at ipinapakita rin sa Programs.

---

## Seguridad

- Ang mga password ay hawak ng Firebase Authentication. Hindi ito naka-save sa app, sa database, o sa GitHub.
- **Hindi nababasa ng admin ang sariling password ng member**, at walang paraan para ipakita ito: hindi ito ibinibigay ng Firebase kahit sa may-ari ng project. Ang nakikita ng admin ay kung sino na ang nagpalit at kailan. Kapag may nakalimot, i-Reset password; babalik siya sa default at gagawa ulit ng sarili.
- Ang member ay makakabasa lang ng overall totals ng coop at ng **sarili niyang** record. Hindi niya nakikita ang record o personal na detalye ng iba.
- Ang History ay dagdag lang nang dagdag; hindi ito nae-edit o nabubura mula sa app.
- 5 maling birthdate sa unang login → naka-lock ang login hanggang i-reset ng admin.
- Kusang nagsa-sign out pagkatapos ng 30 minutong walang galaw.
- Ang service-account key ay nasa Vercel environment variables lang.
- **Proof photos:** ang member ay makakapag-attach lang para sa sarili niya, at ang sarili lang niyang photo ang mabubuksan niya. Hindi niya ito mapapalitan o mabubura kapag na-send na. Admin at officers lang ang nakakakita ng photo ng iba.
- Ang records ng saradong taon (archive) ay admin lang ang nakakabasa.

## Kapag may problema

| Nakikita | Gawin |
|---|---|
| "The server is not set up yet…" | Kulang ang environment variables sa Vercel (Hakbang 4.3). Idagdag, tapos Redeploy. |
| "FIREBASE_SERVICE_ACCOUNT is not valid JSON" | I-paste ulit ang buong laman ng JSON file, mula `{` hanggang `}`. |
| "The server code could not load one of its packages…" | Luma ang naka-deploy. I-upload ulit ang buong laman ng pinakabagong zip, kasama ang `package.json` at `package-lock.json`. |
| "The server hit a problem: …" o "No member login could be created. …" | Nakasulat na sa mismong mensahe ang dahilan at ang gagawin. Kung kulang pa: Vercel → project → **Logs**, hanapin ang pulang row ng `/api/admin`, at basahin ang error doon. |
| "The server could not reach the database…" | Mali ang `FIREBASE_DATABASE_URL`, o hindi para sa project na ito ang key sa `FIREBASE_SERVICE_ACCOUNT`. Ayusin, tapos Redeploy. |
| Permission denied / walang lumalabas na data | Hindi pa na-Publish ang rules (Hakbang 1.4), o mali ang `databaseURL`. |
| "Part of this app needs the latest database rules" | I-publish ulit ang `database.rules.json` mula sa pinakabagong zip (Hakbang 1.4), tapos i-reload ang app. |
| Assistant: "not set up yet" | Walang key na nailagay — maglagay ng sariling key sa Assistant page (Gemini API key panel), o `GEMINI_API_KEY` sa Vercel (Production) tapos Redeploy. |
| Assistant: "Google did not accept the key" | Mali o na-delete na ang key. Gumawa ng bago sa aistudio.google.com/apikey, palitan sa Vercel, Redeploy. |
| Assistant: "The free Gemini limit is used up" | Naabot ang libreng limit. Maghintay nang ilang minuto; nagre-reset din ito araw-araw. |
| Walang lumalabas na Paid via / Reference no. sa form, o "Publish the latest database rules first" | Luma pa ang naka-publish na rules. I-publish ulit ang `database.rules.json` (Hakbang 1.4), tapos i-reload. |
| Member: "The coop has not switched this on yet" sa Report a payment | Pareho: i-publish ang bagong rules. |
| Walang paalalang dumarating tuwing umaga | Tingnan sa Settings → Data kung naka-on at kung kailan huling tumakbo. Sa Vercel → Settings → Cron Jobs dapat nakalista ang `/api/remind`. Kung naglagay ka ng `CRON_SECRET`, i-Redeploy pagkatapos. Subukan ang **Send reminders now**. |
| Walang dumarating na notification | May laman na ba ang `vapidKey` (Hakbang 2)? Naka-Allow ba ang notifications sa phone? Sa iPhone, naka-Add to Home Screen ba? Kung ayaw pa rin: sa Google Cloud Console ng project, i-enable ang "FCM Registration API". |
| Hindi makapasok ang member | Tingnan sa Logins & access kung "Switched off" o naka-lock; i-Reset password. |

## Ano ang nasubukan na, at ano ang hindi pa

Nasubukan sa automated tests bago i-deliver:

- 1,184 na computed values na tumugma sa Excel workbook
- 629 na security-rule checks (sino ang pwedeng bumasa at sumulat ng ano), kasama ang proof photos, payment reports, past years, archive, reminders, setting ng wika, distribution records, mga form, photo ng ID, ang text ng About us (nababasa ng kahit sino, admin lang ang nakakapagbago), at ang pagbura ng buong klase ng records (admin lang)
- 85 na end-to-end checks sa browser (admin setup, import, default password, ID-number login, birthdate check, sariling password, pagpapalit ng password, live update, messages, programs, history, who viewed, Assistant at Check-up, reset at switch off)
- 18 na checks sa mismong `public/index.html` na ide-deploy, kasama ang config ng `your-coop`
- 61 na checks sa pangalawang pasada: bawat form na nagse-save, ang Yearly plan mula sa admin at sa member, at ang app kapag luma pa ang naka-publish na rules
- 60 na checks sa browser para sa mga bagong bahagi, admin sa desktop at member sa phone: paid via / reference / proof, resibo (laman, Print, Share bilang picture), Report a payment hanggang Record this, required / optional na voucher at dalawang round ng Share profit, ang Coop rules page, ang ayos ng "Who has done what", ang Assistant sa Messages at ang pagpili ng language nito, kusang paalala, pagsasara at pag-reopen ng taon, at ang wika ng app (setting ng coop, sariling pili ng member sa menu at sa sign-in page, at pagbalik sa English); pati ang app kapag ang nakaraang rules pa ang naka-publish
- 97 na checks sa mismong computation ng year-end, ng bigayan, ng paalala, at ng hatian ng tubo (kasama ang pagbawas ng utang, interest na ibinabalik, pagtatabi ng piniling halaga, rounding, at pag-alis ng member nang maaga, na ang cash on hand ay bumababa nang eksakto sa iniabot): hindi nagbabago ang cash on hand, balance ng loans, penalty, at tier; tama ang carry / paid out; naibabalik nang eksakto ng Reopen; tama ang araw ng bawat paalala; at sa Share profit, tama ang share ng nag-avail, walang nakukuha ang hindi nakatapos ng required, walang nadodoble, at eksakto hanggang sentimo ang kabuuan
- 112 na checks sa server functions (`api/`), gamit ang totoong Firebase Admin SDK sa parehong paraan ng pag-load ng Vercel: ang mga sagot kapag mali ang settings, ang Assistant (walang pangalang lumalabas, fallback ng model, limit, maling key, draft ng message sa Taglish o English), at ang daily reminders (isang beses kada araw, walang nauulit, sa may login lang, `CRON_SECRET`, at Taglish na push kapag Taglish ang coop)
- 45 na checks sa browser para sa Distribution, Final receipt, pag-alis ng member, About us, pagsali, check sa loan forms, status ng programa, ang **Pay** sa Programs, pag-edit ng About us (naabisuhan ang members, nakita ng member at ng public na page, naibalik sa orihinal) at **Erase data** (hindi tumuloy nang walang backup at walang ERASE; ang naka-check lang ang nabura; at naibalik ng pag-Import ng backup ang binura) (public na page na walang login, sa English at Taglish; application na tinanggihan kapag wala pang 18 at tinanggap kapag kumpleto; pag-approve na gumagawa ng member; pagsasara ng application; member na hindi eligible at bakit; member na eligible at ang limit niya; Preparing → Ready → Delivered na may abiso sa member): computation ng bawat member, pinili at rounding, release at final receipt (admin at member sa phone, pati Share bilang picture), undo, pagsasara ng taon gamit ang mga pinili, release pagkatapos magsara, Record collection na walang OSF sa Type, settlement ng umaalis na member, ang About us at tatlong form (pati photo ng ID na hindi mabubuksan ng ibang member), Taglish, at ang app kapag luma pa ang rules
- 33 + 31 + 11 na checks sa browser para sa bagong bersyon: flip book at profile picture, officer na may piling access (nakikita at hindi nakikita), FORM tab, Funds panel, Developer seat (lock/unlock, walang bakas sa History), loan form hanggang release (due date, approved form, “approved and released” na resibo na may pirma), penalty/tithes/Sustainability Fund settings, mahigpit na voucher, Branding sa resibo, backup/import ng mga bagong setting, at ang hiwalay na profile picture at requirements sa pagsali
- 63 na checks sa browser para sa Developer console at Subscription: ang console na walang access sa libro ng coop, GCash number/QR/plans, banner sa dashboard ng admin, bayad na may reference number at resibo, approval na humahaba ang license, kusang pagtala sa Expenses nang isang beses, hiling at notice, update notes na nakatago hanggang i-release, per-tab na restriction (Hidden / Look only), Locked na coop na nakakapagbayad pa rin, Decline na may dahilan, at ang GCash ng members (kailangan ang reference number at resibo)
- 75 na checks sa browser para sa Hakbang 22: announcements na may countdown (dilaw/pula), officers at positions (kasama ang on/off), buong voting (nominations → boto → bilang → report), approvals (humingi, mag-approve/disapprove na may dahilan, mag-record, log), plans at padlock, limit ng members, antas ng Assistant, trial na bumubura, at ang opt-in na safety backup; at sa server, ang pagbura ng trial at ang limit ng Assistant
- Sa Developer console → Payments: tag na **Remitted / Not yet remitted** sa bawat approved na bayad (may petsa, note, filter at kabuuan). Kailangan i-publish ulit ang `database.rules.json` (may bagong `rem`); 637 rules checks at 71 sa test/v7.
- 21 na checks sa browser (test/v12): ang phone na "More" menu (hindi putol, nasi-scroll) at ang **tunay na pagbasa ng config block** ng page (profile, Coop ID at vapidKey ng coop, unang kulay, mga papel at pangalan ng downloads)
- 14 na checks sa browser para sa Hakbang 25 (pangalan, logo, kulay at About us ng ibang coop; walang branding ng ibang coop)
- 13 na checks sa browser para sa Hakbang 24: ang database na nakakabit sa isang coop, ang copy ng ibang coop na tinatanggihan, ang coop na may lumang setup na nakakakuha ng ID, at ang paglipat ng libro ng trial sa sariling database ng coop (pareho ang bilang ng members, hulog, loans at gastos)
- 35 na checks sa browser at 11 sa engine para sa Hakbang 23: ang disclaimer ng presyo (at ang pagbabago nito ng developer), ang required na voucher na may penalty (opt-in, kinukuha sa bigayan, hindi bababa sa zero ang take-home), at ang approvals na hawak ng database mismo: hindi ma-record ang loan o gastos hangga't kulang ang approval (kahit ng admin), kailangan ng approvers ng rule para baguhin ito, may abiso sa lahat ng member, at may history log. Naka-set din ang mga rule mula sa lumang bersyon (hindi na sakop ng slot)
- Isang **lakad sa buong app** (bawat page, tab at dialog) bilang admin sa computer at sa phone, member sa phone, at bisitang walang login, sa English at sa Taglish: mahigit 600 screens at 190 dialogs kada wika, kasama ang bagong coop na wala pang laman. Hinahanap nito ang script error, basa o sulat na tinanggihan ng rules, page o dialog na lampas sa screen, at text na gaya ng "undefined". Sa pasadang ito nakita at naayos ang tatlong sira sa phone: ang mga form at application na lampas sa screen, ang dialog ng Close year na lampas sa screen, at ang listahan ng program entries sa account book na napuputol sa kanan.

Sinubukan din ang year-end at ang bigayan sa **kopya ng 2026 book ninyo** (walang binago sa totoong data): pagkatapos isara, tugma ang cash on hand sa plano sa bawat kombinasyon (kunin lahat o itabi lahat, may bawas na utang o wala, may rounding o wala), at bawat member ay nagbukas sa eksaktong halagang itinabi niya.

Ginawa ang mga test na ito sa **simulated** na Firebase na gumagamit ng totoong rules at totoong `/api` code, at sa kunwaring Gemini para sa Assistant. **Hindi pa ito nasusubukan** sa totoong Firebase project, sa aktwal na Vercel deployment (kasama ang Cron Job tuwing umaga), sa totoong phone notification, sa totoong Gemini, sa camera / gallery at Share ng totoong phone, at sa totoong printer. Kaya pagka-deploy, gawin muna ang maikling test na ito bago i-announce sa lahat:

1. Mag-login bilang admin, i-import ang data, i-set ang default password.
2. Sa isang phone, mag-login bilang isang member, gumawa ng sariling password, i-install, at i-on ang notifications.
3. Bilang admin, mag-record ng isang hulog para sa member na iyon. Dapat lumabas agad sa phone niya at may dumating na notification.
4. Mag-send ng message mula sa member at sagutin bilang admin.
5. Mag-record ng isang hulog na **GCash** na may reference number at screenshot. Buksan ang resibo, subukan ang **Share** at **Print**.
6. Bilang member, pindutin ang **Report a payment** na may screenshot. Bilang admin, **View proof**, tapos **Record this**.
7. Sa Settings → Data, pindutin ang **Send reminders now**. Kinabukasan ng umaga, tingnan kung nagbago ang "Last run" (ibig sabihin, tumatakbo ang Cron Job sa Vercel).
8. Buksan ang **Year-end → Close 2026…** para makita ang mga numero, tapos **Cancel**. Walang nababago hangga't hindi pinipindot ang huling button. Isara lang ang taon kapag tapos na talaga ang 2026.
9. Buksan ang **Reports → Distribution** at tingnan ang **Details** ng isang member; ikumpara sa Excel. Huwag munang mag-Release hangga't hindi araw ng bigayan.
10. Buksan sa ibang browser (o incognito) ang `…/#about`, sagutan ang membership contract gamit ang sarili mong detalye, at tingnan kung dumating ito sa About us → Forms ng admin. Kapag lumabas na "can’t be sent from here", tingnan ang environment variables sa Vercel at mag-Redeploy.
11. Bilang member, buksan ang **About us → Forms**, sagutan ang isang loan form, at tingnan kung dumating ito sa admin (About us → Forms, at sa Messages).
12. Sa menu mo, palitan ang **Language** sa Taglish at pabalik. Ipabasa sa isa o dalawang member ang Taglish at sabihin kung may salitang hindi natural, para maayos.
13. Sa **About us → Terms and agreement → Edit this part**, magpalit ng isang salita, lagyan ng maikling paliwanag sa **What changed**, at **Save**. Tingnan sa phone ng member kung dumating ang notification at nabago ang nababasa niya. Pagkatapos, **Back to the original text**.
14. Sa **Programs**, pindutin ang **Pay** sa tabi ng isang member na may balance, mag-record ng maliit na hulog, at tingnan kung bumaba ang balance at may resibo. Burahin ito pagkatapos (lapis → Delete) kung test lang.
15. Kung may mga test entry kang lilinisin bago ang totoong gamit: **Settings → Data → Download everything**, tapos **Erase data…**, i-check lang ang klase ng records na test, at i-type ang ERASE. Itabi ang na-download na backup.
