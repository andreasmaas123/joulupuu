# Andmete vorming – Jõulupuu projekt

Tere! Siit leiad, mida meie jõulupuude gloobuse jaoks vaja on. Kõik, mille te kokku kogute,
jõuab hiljem interaktiivsele maailmakaardile.

**Kuidas saata:** CSV-failidena (Excelis: *Salvesta nimega → CSV UTF-8*). Esimene rida on alati
veergude nimed, täpselt nii nagu allpool kirjas. **Ära muuda veergude nimesid ega järjekorda.**
Veeru võid tühjaks jätta, aga veergu ei tohi ära kustutada.

## Üldised reeglid
- **Tühi lahter = ei tea.** Ära kirjuta "0", "-" ega "puudub", leht kirjutab ise "andmed puuduvad".
  (Number 0 tähendab, et puid oli tõesti null.)
- **Numbrid ilma tühikute ja komadeta:** `1500000`, mitte `1 500 000`.
- **Riik = 3-täheline kood** suurte tähtedega (EST, DEU). Kõik koodid on failis
  [`riigikoodid.csv`](riigikoodid.csv). Kui riiki seal pole, küsi visualiseerijalt.
- **Iga väärtuse kohta märgi allikas** (veerg `source`). See on kursuse töös oluline.
- **Aastad:** peamised on `2025` (tegelik) ja `2026` (prognoos, `is_forecast` = `true`).
  Kui sul on ka varasemad aastad (nt 2020–2024), lisa need samamoodi eraldi ridadena, need aitavad
  trende näidata.
- **Komaga tekst:** kui lahtri tekstis on koma, pane see jutumärkidesse. Excel teeb seda salvestades ise.
- **Veerg `team`:** kirjuta oma tiimi nimi täpselt nii: `Tiim Eesti`, `Tiim Euroopa I`,
  `Tiim Euroopa II`, `Tiim Lähis-Ida`, `Tiim Aafrika`, `Tiim Aasia`, `Tiim Austraalia + Okeaania`,
  `Tiim USA`, `Tiim Kanada + Mehhiko`, `Tiim Lõuna-Ameerika + Kariibid`.
- Iga tiim katab **mitu riiki**: lisa iga riigi kohta eraldi rida.

Kokku on **6 faili**. Esimesed kaks (riigid ja vood) on kõige olulisemad, ülejäänud lisavad
kaardile kihte (farmid/tehased, faktid, transpordietapid, allikate nimekiri).

> **Tiimid täidavad Exceli põhja** (`Joulupuude_globaalne_andmepohi.xlsx`). Visualiseerijad
> kannavad selle info käsitsi nendesse CSV-desse. Mis kuhu läheb, vaata faili lõpust
> jaotist **„Excelist CSV-sse“**.

---

## Fail 1: `countries.csv` – andmed riigi kohta

**Üks rida = üks riik ühel aastal.** Eesti 2025 ja Eesti 2026 on kaks rida.

| Veerg | Mis see on | Näide | Kohustuslik? |
|---|---|---|---|
| `iso3` | Riigi 3-täheline kood | `EST` | **Jah** |
| `country_et` | Riigi nimi eesti keeles | `Eesti` | ei |
| `year` | Aasta | `2025` | **Jah** |
| `is_forecast` | `false` = tegelik, `true` = prognoos | `false` | ei |
| `live_trees` | Elusate jõulupuude arv aastas (tk) | `250000` | ei |
| `artificial_trees` | Kunstjõulupuude arv (tk), mis riigis aastas müüakse või kasutatakse | `180000` | ei |
| `main_species` | Peamine elusate puude sort | `Nordmanni nulg` | ei |
| `live_growing_process` | Kuidas elusat jõulupuud kasvatatakse (kasvuaeg, istandus, hooldus) | `Kasvab 8–10 aastat istandustes.` | ei |
| `live_trend` | Trend: kas puude arv kasvab, kahaneb, miks | `Nõudlus kasvab aeglaselt.` | ei |
| `artificial_production` | Kunstpuid **toodetakse** selles riigis aastas (tk) | `180000000` | ei |
| `artificial_material` | Millest kunstpuid tehakse | `PVC, teras` | ei |
| `artificial_footprint` | Jalajälg (CO2, energia, vesi), vabas vormis | `Hinnanguliselt 40 kg CO2 ühe puu kohta.` | ei |
| `artificial_disposal` | Kuidas kunstpuud utiliseeritakse | `Enamasti prügila.` | ei |
| `top_fact` | Üks huvitav fakt riigi kohta (1–2 lauset) | `Taani on suurim nulupuude eksportija.` | ei |
| `image_url` | Pildi veebiaadress (algab `https://`), pilt peab olema vabalt kasutatav | `https://...jpg` | ei |
| `source` | Allikas: tekst või `sources.csv` ID (mitu eralda `;`-ga) | `S-EST-01` | ei, aga väga soovitatav |
| `team` | Sinu tiimi nimi | `Tiim Eesti` | ei |
| `population` | Elanike arv | `1370000` | ei |
| `celebrants` | Jõulude tähistajate arv | `1000000` | ei |

Kui `population` on täidetud, näitab leht ka „puid 1000 elaniku kohta“ (nii saab väikest ja suurt riiki võrrelda).

**Näide (kaks rida, lühendatud):**

```
iso3,country_et,year,is_forecast,live_trees,artificial_trees,main_species,...,source,team
EST,Eesti,2025,false,250000,180000,Nordmanni nulg,...,Statistikaamet,Tiim Eesti
EST,Eesti,2026,true,262000,189000,Nordmanni nulg,...,Prognoos,Tiim Eesti
```
(Tegelikus failis on kõik veerud, nagu tabelis, järjekorras. Vaata näidisfaili `countries.csv`.)

---

## Fail 2: `flows.csv` – puude ja materjalide vood riikide vahel

**Üks rida = üks vool ühest riigist teise** ühe tüübi kohta ühel aastal. Kaardil joonistame
sellest noole.

| Veerg | Mis see on | Näide | Kohustuslik? |
|---|---|---|---|
| `from_iso3` | Riik, kust vool algab | `DNK` | **Jah** |
| `to_iso3` | Riik, kuhu vool läheb | `DEU` | **Jah** |
| `year` | Aasta | `2025` | **Jah** |
| `tree_type` | Ainult üks neist: `live` (elusad puud), `artificial` (kunstpuud), `material` (materjal, millest kunstpuid tehakse) | `live` | **Jah** |
| `material` | Ainult siis, kui `tree_type` on `material`: mis materjal | `PVC` | ei |
| `volume` | Kui palju liigub (number) | `3500000` | ei |
| `unit` | Ühik: `tk` (tükki) või `tonni` | `tk` | ei |
| `note` | Vaba märkus | `Peamine eksporditee` | ei |
| `source` | Allikas: tekst või `sources.csv` ID | `Eurostat Comext` | ei, aga soovitatav |
| `chain_id` | Tarneahela ID (sama mis `routes.csv`-is), seob voo transpordietappidega | `R01-T01` | ei |
| `product` | Tootekategooria: `Lõigatud looduslik`, `Potis eluspuu`, `Kunstjõulupuu`, `Piirkondlik alternatiiv`, `Muu` | `Potis eluspuu` | ei |
| `status` | Kaubavoo olemasolu: `Dokumenteeritud`, `Hinnanguline`, `Teadmata` | `Dokumenteeritud` | ei |
| `accuracy` | Koguse täpsus: `Mõõdetud / ametlik`, `Hinnang`, `Teadmata` | `Hinnang` | ei |
| `logistics` | Logistiline selgitus (kuidas kaup liigub) | `Konteinerlaevaga Hamburgi` | ei |

**Ühikud:** võib kasutada `tk`, `kg`, `t`/`tonni`, `EUR`, `USD`. Leht **ei liida eri ühikuid kokku**;
riigi ekspordi/impordi summas on ainult `tk` read.

**Näited:**

```
from_iso3,to_iso3,year,tree_type,material,volume,unit,note,source
DNK,DEU,2025,live,,3500000,tk,Peamine eksporditee,Eurostat Comext
CHN,USA,2025,artificial,,55000000,tk,,Tolliandmed
KOR,CHN,2025,material,PVC,30000,tonni,PVC-graanulid tehastele,Tööstusraport
```

---

## Fail 3: `places.csv` – farmid ja tehased (punktid kaardil)

**Üks rida = üks farm või tehas.** Nii saame kaardile märkida, kus puid kasvatatakse või
kunstpuid toodetakse.

| Veerg | Mis see on | Näide | Kohustuslik? |
|---|---|---|---|
| `name` | Farmi või tehase nimi | `Mäe talu` | **Jah** |
| `place_type` | `farm` (puufarm) või `factory` (kunstpuutehas) | `farm` | **Jah** |
| `iso3` | Riigi kood | `EST` | **Jah** |
| `lat` | Laiuskraad (number, punktiga). Leiad Google Mapsist: paremklõps kohal → esimene number | `58.05` | **Jah** |
| `lng` | Pikkuskraad (number, punktiga), samast kohast | `27.05` | **Jah** |
| `product` | Sort (farm) või toode (tehas) | `Harilik kuusk` | ei |
| `volume` | Aastane maht | `20000` | ei |
| `unit` | Ühik | `tk` | ei |
| `year` | Aasta, mille kohta maht kehtib | `2025` | ei |
| `note` | Vaba märkus | `Pereettevõte` | ei |
| `source` | Allikas | `Ettevõtte koduleht` | ei |
| `team` | Tiimi nimi | `Tiim Eesti` | ei |

**Märkus:** kasuta komakohtade jaoks **punkti**, mitte koma (`58.05`, mitte `58,05`).

---

## Fail 4: `facts.csv` – faktid ja pildid (pop-up'i ja viktoriini jaoks)

**Üks rida = üks fakt.** Ühe riigi kohta võib olla nii palju fakte kui tahad. Seda faili kasutab ka
pereviktoriini tiim.

| Veerg | Mis see on | Näide | Kohustuslik? |
|---|---|---|---|
| `iso3` | Riigi kood | `DNK` | **Jah** |
| `category` | `live` (elusad), `artificial` (kunst) või `general` (üldine) | `live` | ei |
| `fact` | Fakt 1–2 lausega | `Taani nulupuu kasvab müügiks 8–10 aastat.` | **Jah** |
| `image_url` | Pildi aadress (`https://`), kui faktil on pilt | `https://...jpg` | ei |
| `image_credit` | Pildi autor ja litsents | `Foto: Nimi, CC BY` | ei |
| `source` | Allikas | `Taani metsaliit` | ei, aga soovitatav |
| `team` | Tiimi nimi | `Tiim Euroopa I` | ei |

---

## Fail 5: `routes.csv` – transpordietapid (tarneahela teekond)

**Üks rida = üks etapp** ühest kohast teise (nt farm → jaotuskeskus → sadam → pood). Kaardil
joonistatakse etapp madala joonena; värv näitab transpordiliiki. Kui etapi staatus pole
`Dokumenteeritud`, on joon **katkendlik**: see näitab suunda, mitte tegelikku sõiduteed.

| Veerg | Mis see on | Näide | Kohustuslik? |
|---|---|---|---|
| `chain_id` | Tarneahela ID, sama mis `flows.csv`-is | `R01-T01` | soovitatav |
| `leg` | Etapi järjekorranumber | `1` | ei |
| `from_name` | Lähtekoha nimi | `Fyni farm` | ei |
| `from_iso3` | Lähteriigi kood | `DNK` | ei |
| `from_lat`, `from_lng` | Lähtekoha koordinaadid (WGS84, punktiga) | `55.35`, `10.4` | **Jah** |
| `from_precision` | `Täpne asukoht`, `Linn / piirkond`, `Riigi keskpunkt`, `Teadmata` | `Linn / piirkond` | ei |
| `to_name`, `to_iso3`, `to_lat`, `to_lng`, `to_precision` | Sama sihtkoha kohta | | lat/lng **Jah** |
| `transport` | `Maantee`, `Meri`, `Raudtee`, `Õhk`, `Multimodaalne`, `Teadmata` | `Meri` | ei |
| `status` | `Dokumenteeritud`, `Hinnanguline`, `Teadmata` | `Hinnanguline` | ei |
| `distance_km` | Vahemaa km (kui teada) | `850` | ei |
| `source` | Allikas või `sources.csv` ID | `S-EST-02` | ei |
| `note` | Marsruudi selgitus | `Suessi kanali kaudu` | ei |

Etapid näidatakse selles tarneahela vaates, kuhu sama `chain_id`-ga voog kuulub (pärispuu või
tehispuu), ja selle voo aastal. Klõps etapil avab kogu ahela etappide kaupa.

---

## Fail 6: `sources.csv` – allikate nimekiri

**Üks rida = üks allikas.** Teistes failides võib veergu `source` kirjutada lihtsalt allika ID;
leht näitab siis allika pealkirja ja (kui on) klikitava lingi.

| Veerg | Mis see on | Näide |
|---|---|---|
| `source_id` | Kordumatu ID | `S-EST-01` |
| `title` | Pealkiri / asutus | `Statistikaamet: metsandus 2025` |
| `url` | Link (`https://…`) või tühi | `https://andmed.stat.ee/…` |
| `year` | Avaldamisaasta | `2025` |
| `accessed` | Vaatamise kuupäev | `2026-11-28` |
| `claim` | Millist väidet toetab | `Eesti elusate puude arv` |
| `type` | `Ametlik statistika`, `Teadusallikas`, `Ettevõte / erialaliit`, `Ajakirjandus`, `Muu` | `Ametlik statistika` |

---

## Excelist CSV-sse

Tiimide Exceli põhja lehed ja veerud lähevad nii:

**Leht „Riigid“ →**
| Excel | CSV |
|---|---|
| Riik | `countries.csv` → `iso3` (kood `riigikoodid.csv`-ist) ja `country_et` |
| Piirkond | `countries.csv` → `team` (nt `Tiim Aasia`) |
| Elanike arv | `countries.csv` → `population` |
| Jõulude tähistajate arv | `countries.csv` → `celebrants` |
| Tuntumad jõulupuud riigis | `countries.csv` → `main_species` |
| Huvitav fakt 1, 2, 3 | `facts.csv` → kolm rida (`iso3`, `fact`, `category` = `general`) |

Puude arvu (`live_trees`, `artificial_trees`) ja prognoosi Exceli Riigid-lehel pole: need
tulevad tiimide aruandest või esitlusest (2025 = tegelik, 2026 = prognoos eraldi reana).

**Leht „Tarneahelad“ → `flows.csv`**
| Excel | CSV |
|---|---|
| Tarneahela ID | `chain_id` |
| Rühm / Loositud piirkond | (ei lähe kaardile) |
| Tootekategooria | `product` ja `tree_type`: Lõigatud looduslik / Potis eluspuu / Piirkondlik alternatiiv → `live`, Kunstjõulupuu → `artificial`, materjal tehasele → `material` |
| Puuliik / materjal | `material` (materjali puhul) või `note` |
| Lähteriik, Sihtriik | `from_iso3`, `to_iso3` (koodid) |
| Kaubavoo olemasolu | `status` |
| Aasta | `year` |
| Kogus, Koguse ühik | `volume`, `unit` |
| Koguse täpsus | `accuracy` |
| Logistiline selgitus | `logistics` |
| Allika ID | `source` |
| Märkused | `note` |

**Leht „Transpordietapid“ → `routes.csv`** (veerud samas järjekorras: ID, etapi nr, lähtekoht,
lähteriik, laius, pikkus, täpsus, sihtkoht, sihtriik, laius, pikkus, täpsus, transpordiliik,
etapi staatus, vahemaa, allika ID, selgitus → `note`).

**Leht „Allikad“ → `sources.csv`** (Allika ID, pealkiri, URL, avaldamisaasta, vaatamise kuupäev,
millist väidet toetab, allika tüüp).

Farmide ja tehaste täpsed asukohad (`places.csv`) võib võtta transpordietappide esimese
lähtekoha järgi, kui see on farm või tehas.

---

## Enne saatmist kontrolli
- [ ] Veergude nimed on täpselt nagu ülal
- [ ] Riigikoodid on suurte tähtedega ja `riigikoodid.csv` järgi
- [ ] Teadmata väärtused on lahtrid **tühjad**
- [ ] Numbrid on ilma tühikuteta
- [ ] `source` on täidetud
- [ ] Fail on salvestatud kui **CSV UTF-8** (muidu lähevad ä, ö, õ, ü katki)

Kui jääd hätta, küsi projekti visualiseerijalt.
