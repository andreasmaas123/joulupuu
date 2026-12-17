# Jõulupuu – interaktiivne 3D-gloobus

TalTechi logistikakursuse rühmatöö "Jõulupuu": kaardistame jõulupuude (elusad ja kunstpuud)
globaalset tarneahelat. 10 riikide tiimi koguvad andmeid, kasutaja (algaja programmeerija)
on visualiseerija. Leht läheb domeenile joulupuud.ee (GitHub Pages). Esitlus: 8. detsember 2026.
Päris andmed tulevad tiimidelt hiljem, praegu on kõik testandmed (`source` = "TESTANDMED").

## Töötamise reeglid
- Kasutaja on algaja: selgita lühidalt, mida teed, ja ütle otse, kui tema soov on halb mõte.
- Kõik kasutajale nähtavad tekstid on **eesti keeles**.
- Tee git commit pärast iga toimivat muudatust.
- Ära tee rohkem, kui küsiti. Ebaselguse korral küsi enne.

## Tehnika
- Puhas HTML + CSS + JavaScript, **ilma build-sammuta**.
- `globe.gl` (CDN) ja `papaparse` (CDN) CSV lugemiseks.
- Riigipiirid: Natural Earth GeoJSON (`data/world.geojson`, **50m** admin_0_countries, et väikeriigid oleks näha;
  alles ainult omadused ADM0_A3, NAME, ISO_A2_EH, LABEL_X, LABEL_Y ja koordinaadid 3 komakohaga).
  **Kiirus:** globe.gl joonistab iga saare eraldi; 50m kaardi ~1600 tükki tegid gloobuse hakkivaks (14 kaadrit/s).
  `dropTinyIslands()` jätab laadimisel ära pisisaared alla 0,3 ruutkraadi (suurim osa jääb alati, Eesti kõik
  saared jäävad) → ~50 kaadrit/s. Hiire all muutub riigil ainult värv, mitte kõrgus (kõrguse muutus ehitab kuju uuesti).
  **7.12 kaardifail eeltöödeldud** (1,7 MB → 0,48 MB, 85k → 26k punkti; riikide ehitamine 3,7 s → 0,8 s): pisisaared
  failist väljas, rannajooned ja piirid lihtsustatud (Douglas–Peucker 0,05°, ühine piir lihtsustatakse mõlemale
  naabrile ühtemoodi, auke pole), **Lääne-Sahara (SAH) liidetud Marokoga (MAR)** kasutaja soovil. **Krimm on Ukraina (UKR) osa** (17.12: Natural Earthi põhifail
  joonistab selle "tegeliku kontrolli" järgi Venemaa osaks; Eesti/EL/ÜRO seisukoht on Ukraina; Krimmi tükk tõsteti RUS-ist UKR-i). Uue kaardifaili korral kontrolli ka seda.
  **Pikad sirged servad tükeldatud** (17.12): servad üle 1° said vahepunktid iga ≤1° järel (+2,7k punkti). Muidu jättis globe.gl
  riigi pinna kolmnurkadeks jagades mõne kolmnurga välja ja piiril paistis ookean läbi (Maroko–Mauritaania, Usbekistan–Kasahstan).
  Uue kaardifaili lihtsustamisel tee sama. Uue kaardifaili
  korral tuleb sama eeltöötlus uuesti teha. Riigid lisatakse gloobusele osade kaupa (`addCountries()`, 20 korraga)
  ja sissejuhatuses alles pärast "Jõulupuu" tähtede ilmumist (~2,2 s), muidu jääb tähtede animatsioon seisma.
  `body.intro #globe`-l ei tohi olla CSS-filtrit (filter WebGL-i peal = lisatöö igas kaadris).
- **Riike seotakse välja `ADM0_A3` kaudu, MITTE `ISO_A3`** (ISO_A3 on nt Prantsusmaal ja Norras "-99").
- Testimiseks kohalik server (`npx serve`), sest `file://` pealt CSV-d ei laadi.
- GitHub Pages: failid peavad töötama ka alamteelt, kasuta suhtelisi teid (`data/...`).
- **Vahemälu:** `index.html`-is on `style.css`, `app.js`, `snow.js` lingid kujul `?v=KUUPÄEV+täht`. **Muuda versiooni iga
  CSS/JS muudatusega**, muidu võib brauser võtta uue HTML-i koos vana CSS-iga (Pages hoiab faile 10 min vahemälus).

## Andmed (kaust data/)
Andmeid **ei kirjutata kunagi koodi sisse**, kõik loetakse CSV-dest. Põhjalik seletus: `data/SCHEMA.md`.

Kood loeb veerge **nime järgi** (mitte järjekorra), uued veerud ei riku vana koodi.

`data/countries.csv` – üks rida = üks riik ühel aastal:
`iso3, country_et, year, is_forecast, live_trees, artificial_trees, main_species, source, team, population, celebrants`
(7.12 eemaldati tühjad veerud: kasvatus, trend, tootmine, materjal, jalajälg, utiliseerimine, top_fact, image_url)

`data/flows.csv` – üks rida = üks vool riigist riiki:
`from_iso3, to_iso3, year, tree_type (live/artificial/material), material, volume, unit (tk/tonni), note, source`

`data/places.csv` – farmid ja tehased (punktid kaardil):
`name, place_type (farm/factory), iso3, lat, lng, product, volume, unit, year, note, source, team`

`data/facts.csv` – mitu fakti riigi kohta (pop-up ja viktoriin):
`iso3, category (live/artificial/general), fact, image_url, image_credit, source, team`

`data/routes.csv` – transpordietapid (Exceli leht "Transpordietapid"), seotud `flows.csv`-iga `chain_id` kaudu:
`chain_id, leg, from_name, from_iso3, from_lat, from_lng, from_precision, to_name, to_iso3, to_lat, to_lng, to_precision, transport, status, distance_km, source, note`

`data/sources.csv` – allikad (Exceli leht "Allikad"): `source_id, title, url, year, accessed, claim, type`.
Mis tahes faili `source` võib olla allika ID → lehel näidatakse pealkiri/link (`sourceHtml()`).

Exceli väljade jaoks lisatud veerud: countries `population, celebrants`; flows `chain_id, product, status,
accuracy, logistics`. Excel → CSV vastavus on `data/SCHEMA.md` lõpus ("Excelist CSV-sse").

`data/liigid.csv` – puuliikide pildid (7.12): `id, name_et, latin, keywords (;-ga), image, image_credit`.
`speciesIn()` otsib märksõnu (terve sõnana, täpitundetu) riigi `main_species`-ist ja voo `note/product/material`-ist,
`speciesHtml()` näitab paneelis kaardi "Puuliik" (foto, nimi, ladina nimi, autor). Ühesõnalise `latin`-iga rida
(nt "Abies") = üldnimi, jääb ära kui sama perekonna liik on leitud. Pildid `sisu/liigid/` (Wikimedia Commons, 330 px).

`data/riigikoodid.csv` – kõik lubatud riigikoodid (ADM0_A3) inglise nimedega, tiimidele.

Kõik väljad peale kohustuslike võivad olla tühjad. Kohustuslikud: countries `iso3`, `year`;
flows `from_iso3`, `to_iso3`, `year`, `tree_type`; places `name`, `place_type`, `iso3`, `lat`, `lng`;
facts `iso3`, `fact`. Puuduv väärtus kuvatakse lehel kui "andmed puuduvad".
**Erand (7.12 kasutaja soov):** riigipaneeli "Rohkem infot" all näidatakse ainult olemasolevaid ridu; kui ühtegi pole, jääb osa ära.

**Tiimid on regioonid** (Eesti, Euroopa I/II, Lähis-Ida, Aafrika, Aasia, Austraalia + Okeaania, USA,
Kanada + Mehhiko, Lõuna-Ameerika + Kariibid), iga tiim katab mitu riiki. Tähtaeg: tiimid koguvad
info 1. detsembriks, esitlus 8. detsembril.

Testandmete genereerija ei ole repos; kui vaja, muuda CSV-sid otse.

Kõik kuus andmefaili on lehel kasutusel. `flows.csv` → kaared, `places.csv` → punktid,
`routes.csv` → transpordietapid, `sources.csv` → allikalingid, `facts.csv` ja countries-veerud → riigi
pop-up. Puuduvad valikulised failid (kõik peale countries) ei riku lehte, vastav osa jääb tühjaks.

## Lehe eesmärk (lõplik)
1. 3D-gloobus, pööramine ja suumimine hiirega
2. Riigid värvitud puude koguarvu järgi (heledam = rohkem)
3. Riigile klikkides pop-up: nimi, elusad, kunstpuud, peamine sort, fakt, pilt, allikas
4. Kaared riikide vahel (elus = roheline, kunst = punane, paksus = maht, klikitavad)
5. Ajaliugur 2025 ja 2026 (2026 on prognoos ja peab olema nähtav)
6. Lüliti: elusad / kunstpuud / mõlemad
7. Kõik tekstid eesti keeles

## Staatus
**30.11.2026 ehitati leht nullist uuesti** (vana versioon on git-ajaloos). Andmefailid ja `sisu/meist.html` jäid samaks.
Disaini allikas: Grete Canva (lehed: avaleht, filter + "Vali riik", kuusepin, tehispuu tarneahel) + Karolina demo
(hero "Jõulupuu" + "Vaata lähemalt"). "Päris õige disainiga" Canva fail oli tühi.
**Ilme = Canva värviskeem + puhas moodne ülesehitus** (kasutaja otsus): helesinine ookean, kollakasrohelised
riigid (tumedam = rohkem), valged paneelid, roheline aktsent `--accent` #5f9e4b, kuusekujuline pin (`#ico-pin`)
**eemaldati avalehelt 7.12.2026 kasutaja soovil** (liiga palju; kood `makeMarker` pin-haru alles). Font ainult **Inter** (mitte Sniglet), sujuv `--ease` ilma
põrkamise/õõtsumiseta, öine taust + peen lumi. Tume gloobus ja helendavad täpid EI meeldinud.

- [x] Hero: tume öö, peen lumi (`snow.js`), suur "Jõulupuu" (Inter 700, valge→kuldne gradient), tähed tulevad
  hägust esile; valge "Vaata lähemalt →" nupp. **Gloobus piilub hero ajal poolläbipaistvalt nupu alt**
  (`body.intro #globe`: opacity .45, translateY(50vh) scale(1.3); ülevalt tume gradient `#hero::before`).
  "Vaata lähemalt" / scroll / pühkimine → tähed hajuvad ja gloobus tõuseb sujuvalt keskele (ainult CSS-üleminek,
  kaamera kaugus on algusest 2.4, ei hüppa). Hero tuleb lehe esimesel avamisel. Teiselt lehelt "Avaleht" →
  **otse avalehe gloobusele** (kasutaja: muidu polnud tarneahelast väljapääsu ilma hero'ta); avalehe gloobusel
  uuesti "Avaleht" → hero (`enterIntro()`). Otse alamlehe aadressile tulles jäetakse hero vahele.
- [x] Valge menüü üleval keskel (Avaleht, Tehispuu tarneahel, Pärispuu tarneahel, Meist), roheline
  "mull" liugleb aktiivse lingi alla. Marsruudid: `#/`, `#/tehispuu`, `#/parispuu` (`#/loodus` töötab ka), `#/meist` (`ROUTES` app.js-is).
- [x] Gloobus (Canva toonid, aga **pehmendatud** – kasutajale tundus ere liiga silmatorkav): summutatud
  hallikassinine ookean `#7ea6bd`, riigid salveirohelisest sügava metsaroheliseni (tumedam = rohkem), andmeteta
  summutatud beež, Antarktika/Gröönimaa jää, madal reljeef; pöörleb aeglaselt ise (autoRotateSpeed 0.2); peatub, kui kasutaja haarab
  (jätkub 12 s pärast) või hiir on kujukesel.
- [x] **Kuusepin ainult valitud riigil** (7.12, grupi soov: pin jääb, aga kõigil riikidel oleks neid liiga palju): riigile klõpsates
  laskub pin ülevalt riigi keskele (`showSelectedPin()`, `pin-drop`) ja paneel avaneb; paneeli sulgedes pin kaob.
  Gloobus on laadimise ajal peidus (`body.countries-loading`, juba index.html-is), et pooleli riigid ei paistaks auklikud.
  ~~Kuusekujuline pin igas riigis~~ (eemaldatud 7.12, liiga palju). Varem: (avalehel), suurus = puude arv, ilmuvad lainena
  läänest itta; valitud pin suurem ja kuldse helgiga. Farm/tehas = valge ümar märk rohelise joonikooniga
  (`#ico-farm`, `#ico-factory`, 24×24).
- [x] **Pealkirjakaart tõmbub kokku** (`expandHead`/`collapseHead`): täissuuruses 7 s pärast vaatesse tulekut,
  siis üherealine riba (pealkiri + arv + ⓘ); kohe kokku, kui gloobust puudutatakse või paneel avaneb;
  klõps ribal avab/sulgeb (kasutaja: kaart jäi kasutamisel ette).
- [x] Riigile/pinile klõps → paneel paremal (mobiilis alt): nimi, numbrid jooksevad nullist, pilt, faktid,
  "Rohkem infot" (kasvatus, trend, tootmine, materjal, jalajälg, utiliseerimine), allikas. Kaamera lendab riigile.
- [x] **"Otsi riiki"** nupp all paremal (`#plus`, oli "+"; mobiilis ainult luup) → paneel "Vali riik": otsinguväli
  (`#country-search`, `countryMatches()`: eesti/inglise nimi või kood, tõstu- ja täpitundetu, Enter valib esimese)
  + edetabel (top 8, klikitav), mis peitub kirjutamise ajal.
- [x] Filter all vasakul: aasta (prognoosiaasta "· prognoos") ja puutüüp. Prognoosiaastal kuldne "PROGNOOS" märk.
- [x] Tarneahela vaated: liikuvad kaared (elus roheline, kunst punane, materjal kuldne; paksus = maht;
  prognoosiaastal punktiir), pulseerivad rõngad ekspordiriikides, farmid (3 kuuske) / tehased (jõulumaja),
  klikitavad. Paneelis eksport/import (`flowSum()`, ainult `tk`).
- [x] Meist: sisu `sisu/meist.html`-ist; kui fail on tühi, kaarti ei näidata.
- [x] "Vähenda liikumist" lülitab animatsioonid välja.
- [x] Arusaadavus vaatajale: igal gloobusevaatel valge pealkirjakaart (pealkiri, kokkuvõte nt "360 mln jõulupuud
  11 riigis", lühike "kuidas lugeda", kollane "Näidisandmed" märk, kuni mõne rea `source` = TESTANDMED).
  Legendis päris arvud (0 … max), "andmed puuduvad" värv. **Tarneahela vaated on hõredamad** (kasutaja
  arvates oli liiga palju korraga): pealkirjakaardil ainult pealkiri + kokkuvõte, legendis ainult voo
  joon ja farm/tehas, ülejäänud selgitused (ringid, etapid, skaala) "Kuidas lugeda?" all (`body.chain-view`).
- [x] **Kaartele on lihtne klõpsata**: `flowAt()` arvutab iga kaare kõvera ekraanil (sama kuupkõver, mida
  globe.gl joonistab; `ARC_ALT_SCALE` peab võrduma `.arcAltitudeAutoScale()`-ga) ja klõps/hover kuni 14 px
  (`HIT_PX`) kaugusel loeb. Hiire all kaar täisvärvis, teised tuhmimad, silt `#tip`-is; joon on riigist
  tähtsam (`onPolygonClick` kontrollib enne).
- [x] **Voogude paneel** (7.12 heledaks muudetud, sama valge klaas nagu teised kaardid; tarneahela vaatesse minek
  sulgeb ka avatud riigipaneeli; farm/tehas on legendis ainult siis, kui `places.csv`-s on neid)
  (`#flows`, vasakul, ainult tarneahela vaates; kasutaja: joontele klõpsamine oli
  "jõhker" ja pilt liiga kirju): kerib kõik selle aasta vood (`viewFlows()`, suurimad eespool). **Valimata** on
  kõik kaared tuhmid, õhukesed ja liikumatud, etappe/ringe pole. **Rea valimine** (`focusFlow()`, `state.focus`):
  gloobusel ainult see üks kaar (täisvärv, liigub) + selle transpordietapid + ring lähteriigis, kaamera lendab
  kaare keskele (kaugus pikkuse järgi), üksikasjad avanevad sama rea all (`flowDetailHtml()`), parem paneel
  jääb kinni. "Näita kõiki" / sama rea uuesti klõps → `clearFocus()`. Ka gloobusel kaarele ja riigipaneeli
  "Saadab/Saab" ridadele klõps → `focusFlow`. Tarneahela vaates on gloobus CSS-iga 150 px paremale nihutatud
  (`body.chain-view #globe`), et paneel seda ei kataks. "Otsi riiki" töötab ka seal.
  **Vajutus paneelist väljapoole** (ka gloobuse keeramise algus; erand: vajutus joone lähedal valib voo) → paneel libiseb vasakule kinni
  (`body.flows-closed`, `setFlowsOpen()`), servale jääb nool "›" (`#flows-tab`) tagasi toomiseks; kinni olles
  liigub gloobus keskele. Voo valimine või uude tarneahela vaatesse minek avab paneeli uuesti.
- [x] **7.12 muudatus (kasutaja soov):** tarneahela algvaates kaari pole (gloobus puhas); hiir nimekirja real näitab
  selle voo joont eelvaatena. Voogude paneelis **otsing** (`#flows-search`, riik/toode/materjal/ahela ID, tõstu- ja
  täpitundetu). Rea valimine → kaamera lendab joonele + voo info **paremas paneelis** (`openFlow`), rea all enam
  üksikasju pole. "Tühista valik" (`#flows-all`). Kui parem paneel on lahti, nihkub gloobus paneelide vahele (`body.panel-open`).
- [x] **Aastad (7.12):** aastafiltri aastad tulevad **ainult `countries.csv`-st**. Voog aastast, mida filtris pole
  (nt 2022), näidatakse lähima hilisema tegeliku aasta vaates (2025), juures "andmed 2022" (`f.dataYear`,
  `dataYearNote()`); kui samal suunal (kust, kuhu, liik) on värskemaid andmeid, vanemat ei näidata. Tarneahela
  kokkuvõte loeb vooge ja riike ("84 kaubavoogu 67 riigi vahel"), mitte puid, sest vood on eri ühikutes (tk, kg).
  **Aastata voog** (Excelis aasta tühi) näidatakse viimase päris-aasta vaates, juures "aasta teadmata" (`dataYear = null`).
- [x] **11.12 Excelitest täiendatud:** tiimide Excelid kaustas `excelid/` (ei ole gitis). Lisati puuduvad read:
  Lõuna-Ameerika (ahelad `LAM-R10-Txx`, allikad `LAM-Axxx`), Euroopa II R26–R28, Venemaa RU-001 + SRC-RU-001,
  Eesti allikad A04–A06, USA-T06. **USD ei ole lehel kogus** (kasutaja soov): USD-read → kogus tühi, väärtus
  märkusesse. Hiina → USA = 22,7 mln tk (USA Excel). "Muu"/peokaubad → tehispuu vood. Lähteriik "Teadmata" → vahele.
  Austraalia + Okeaania ja Kanada + Mehhiko Excelit kaustas pole (nende allikaid S*, KM-A* ei saanud võrrelda).
- [x] Transpordietapid gloobusel (`pathsData`): värv = transpordiliik, katkendlik = mitte "Dokumenteeritud";
  klõps → kogu ahel etappide kaupa. Voo paneelis toode, staatus, täpsus, logistika, etapid.
- [x] Riigipaneel: avalehel "Puid 1000 elaniku kohta" (kui `population`), tarneahelas klikitavad partnerid
  (Saadab → / ← Saab), "Rohkem infot" all elanikud ja tähistajad.
- [x] **Jõulukujundus (7.12):** jõulutuled ekraani ülaservas (`#lights`, joonistab `snow.js` ekraani laiuse järgi; pirnid vilguvad aeglaselt, z-index hero kohal, menüü tulede kohal),
  kuldne täht hero pealkirja kohal (`.hero-star`), faktide ees jõulukuulid (punane/kuldne/roheline), lähimad lumehelbed kuueharulised.
- [x] **Elavamad värvid + kuusk (7.12, kasutaja soov):** ookean `#5f9fd2`, skaala `#eef4c4 → #1f7a3f`, rohkem lund (kuni 170 helvest).
  Kuuse ikoon (`#ico-tree`) menüüs logona (`.nav-logo`, mobiilis peidus), riigipaneeli pealkirjas ja puude arvu ridadel (`statHtml` 4. param `live`/`art`, kunstkuusk punakas), laadimisel (`.load-tree`).
- [x] Avalehe pealkirjakaardil kasutusjuhend "Kuidas lehte kasutada" (`#view-help`, ainult avalehel; kaart tõmbub kokku 15 s pärast).
- [x] Meist: mustandtekst (projekt, vaated, tiimid). "Tiim" osa eemaldati 7.12 kasutaja soovil.
- [ ] Exceli põhi (`Joulupuude_globaalne_andmepohi.xlsx`, iga tiim teeb koopia) → andmed sisestatakse käsitsi CSV-desse hiljem.
- [ ] GitHub Pages avaldamine (joulupuud.ee), pildid, esitluse läbiproov.
- TODO: fondid ja CDN-teegid repo sisse (offline-esitluseks, vajab luba allalaadimiseks).

- [x] **Telefonivaade** (7.12, kontrollitud 375×812): menüüs lühikesed nimed ("Tehispuu", `.nav-long` peidus),
  alumine paneel max 58vh ja gloobus nihkub paneeli avamisel üles (`body.panel-open #globe`), kaamera ei nihuta
  enam laiuskraadi; voo valimisel kaamera telefonis 1,5× kaugemal; legend peidus, kui voogude nimekiri on lahti;
  voogude nool "›" ei paista Meist-lehel ega sissejuhatuses.
- [x] **Prognoosiaasta märge** (7.12): 2026 kohta andsid tiimid ainult 5 voogu (4 pärispuu, 1 tehispuu). Voogude
  paneeli ülaosas kollane märge "tiimid on andnud vähe vooge (N), 2025 vaates on kõik M voogu" + nupp "Vaata 2025 →"
  (`.fl-note`, ainult kui eelmisel päris-aastal on rohkem vooge). Vanu vooge prognoosiks EI näidata (oleks väljamõeldud).
- [x] **Külastajate loendur (16.12):** GoatCounter (`index.html` lõpus, `async`, küpsisteta), statistika https://kuuseahel.goatcounter.com.
  Domeen **kuuseahel.ee** (Zone.ee, kehtib 16.12.2027, CNAME failis). Kui loendur ei laadi (reklaamiblokeerija), leht töötab edasi.
## Failid
- `index.html` (struktuur + SVG-ikoonid), `style.css` (kujundus, animatsioonid), `app.js` (loogika), `snow.js` (lumi)
- `data/` – CSV-d, GeoJSON, SCHEMA.md; `sisu/meist.html` – Meist-lehe tekst
- `.claude/launch.json` – kohalik server (`npx serve`, port 5173)
