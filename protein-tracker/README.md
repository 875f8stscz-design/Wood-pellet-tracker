# Protein Intake Tracker

Web-app (PWA) om per dag bij te houden wat je hebt gegeten en hoeveel eiwit (gram) dat ongeveer oplevert, afgezet tegen een instelbaar dagdoel. Werkt op iPhone (Safari, op beginscherm te zetten) en laptop. Data wordt gedeeld via een eigen Google Sheet (geen account nodig in de app).

## Functies
- **Vandaag**: maaltijd toevoegen via typen of spraak; eiwit wordt automatisch berekend uit een ingebouwde tabel (eiwit per 100 g + per portie, indicatieve NEVO/USDA-waarden — zie `webapp/foods.js`).
- **Dagen**: overzicht per dag met dagtotaal, voortgang t.o.v. doel en een 7-dagen grafiek met doellijn.
- **Instellingen**: dagdoel (gram eiwit) en backend-URL.
- **Spraak**: op Android/Chrome (en laptop) via de ingebouwde 🎤-knop (Web Speech API, Nederlands). Op **iPhone/Safari werkt de Web Speech API niet** — gebruik daar het 🎤-knopje op het iPhone-toetsenbord in het tekstveld (Apple-dictatie). Tekst wordt geparseerd ("150 g kip", "2 eieren") en suggereert product + hoeveelheid.
- Bewuste beperkingen: geen barcodes/merkproducten, geen accounts in de app, geen LLM-call per maaltijd, geen PIN (client-side only anyway).

## Setup (zelfde patroon als de pellet-app)

### 1. Google Sheet + Apps Script (backend)
1. Log in op Google (klaasjan75@hotmail.com) → https://sheets.new → noem de sheet **ProteinTracker**.
2. **Extensies → Apps Script** → wis standaardcode → plak `google-apps-script/Code.gs` uit deze repo → Opslaan.
3. **Deploy → Nieuwe deployment → Web app → Uitvoeren als: Ik → Toegang: Iedereen → Deploy** → autoriseer (Geavanceerd → Ga naar … (onveilig) → Toestaan).
4. Kopieer de **Web app URL** (`https://script.google.com/macros/s/…/exec`). Houd deze privé — Anyone met de URL kan de sheet lezen/schrijven.

### 2. GitHub Pages (hosting)
1. Repo public maken (Settings → Danger Zone → Change visibility → Public) en PR mergen naar `main`.
2. Settings → Pages → Deploy from a branch → `main` → `/ (root)` → Save.
3. App draait op: **https://875f8stscz-design.github.io/protein-intake-tracker/webapp/**

### 3. Gebruik (iPhone)
1. Safari → app-URL → Delen → **Zet op beginscherm**.
2. In de app → ⚙️ Instellingen → plak **Backend URL** → **Verbinding testen & laden** → stel dagdoel in (bijv. 100 g) → Opslaan.
3. 📅 Vandaag → **+** → product kiezen/zoeken, hoeveelheid, automatisch eiwit → eventueel spraaknotitie → Opslaan.

### 4. Delen
Anderen (bijv. partner) openen dezelfde app-URL en plakken dezelfde Backend URL → jullie zien dezelfde data.

## Testen met voorbeelddata
Na deployen: voeg in de app een paar test-maaltijden toe (of via de sheet zelf), ververs op de andere telefoon en controleer of alles synchroniseert.

## Privacy
- Spraakherkenning op Android/Chrome loopt via Google; op iPhone via Apple (toetsenbord-dictatie). De tekst staat in je eigen sheet.
- Data in de sheet: datum, tekst, product, hoeveelheid, eiwit, doel. Minimaal.
- Repo bevat alleen code, geen data of secrets.

## Beperkingen (bewust)
Geen barcodes, geen merkdatabase, geen exacte per-product database, geen server-side auth (URL-geheimhouding), geen iCloud (web-apps mogen geen CloudKit gebruiken — bij een Mac kun je altijd nog een native app bouwen).
