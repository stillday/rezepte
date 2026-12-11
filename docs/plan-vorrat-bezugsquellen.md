# Plan: Vorrat mit Füllstand und Bezugsquellen (Stufe 1 und 2)

Stand 11.12.2026. Ziel: Rezepte, Vorrat, Bring!-Einkaufsliste und „wo kaufen wir was“ spielen zusammen.

## Ausgangslage
- `Pantry`: ein Dokument je Haushalt, `items: [{ name, category }]`. Genutzt, um Zutaten, die im Vorrat sind, nicht an Bring! zu schicken (`addIngredientsToBring` in `bringSync.ts`, aufgerufen von `/api/bring` und `/api/planner/shopping-list`).
- Der Vorrat wird per `PUT /api/pantry` komplett ersetzt, ohne Prüfung der Eingabe.
- Mira (Bearer-Schlüssel, `agentToken.ts`) darf den Vorrat nur lesen.

## Stufe 1: Vorrat mit Füllstand
Datenmodell (`Pantry.items[]`, abwärtskompatibel, alle neuen Felder mit Standardwert):
- `name`, `category` (`spice|oil|basic` bleiben, neu `sauce|baking|drink|other`)
- `level`: `voll|halb|wenig|leer`, Standard `voll`
- `checkedAt`: Datum zuletzt geprüft (fehlt bei Altdaten, gilt dann als „nie geprüft“)
- `note`: optional

Logik (`src/lib/pantry.ts`, rein, getestet):
- `leer` und `wenig` gelten als „nicht vorrätig“ -> Zutat darf auf die Einkaufsliste. `voll` und `halb` gelten als vorrätig. Eine Konstante steuert das.
- `addIngredientsToBring` filtert vorher auf vorrätige Artikel; die Aufrufer müssen nichts ändern.
- `normalisiereName`: klein, Umlaute/ß gefaltet, Satzzeichen weg, Wörter sortiert („Paprika geräuchert“ = „geräuchert Paprika“). Gleicher Schlüssel für Vorrat und Bezugsquellen.
- „Lange nicht geprüft“: > 30 Tage oder nie.

API (`/api/pantry`), alles mit Zod, nur eigener Haushalt:
- `GET` -> `{ items }` (mit Schlüssel `key`)
- `POST` -> Artikel anlegen/ändern (Upsert über Schlüssel), einzeln oder als Liste (max. 200); Mira darf das
- `PUT` -> komplett ersetzen (bleibt für Altaufrufer, jetzt geprüft; Mira gesperrt wie bisher)
- `DELETE ?key=` -> Artikel entfernen (Mira gesperrt)

UI `/pantry`: Füllstand-Schalter je Artikel (4 große Tipp-Flächen), „geprüft heute“, Kategorie-Filter, Hinweis bei > 30 Tagen, Bezugsquellen-Zeile „gibt es bei: Spar 2,99 € (11.12.)“. Speichert sofort beim Tippen, kein „Speichern“-Knopf mehr.

## Stufe 2: Bezugsquellen
`Store` (je Haushalt): `name`, `nameKey`, `type` (`markt|lieferdienst|versand`), `note`. Eindeutig je Haushalt + `nameKey`.

`Source` (je Haushalt): `itemName`, `itemKey`, `storeId`, `product`, `brand`, `priceCents` (INTEGER), `unit` (z. B. „75 g“), `seenAt`, `available` (bool), `shelf`. Eindeutig je Haushalt + `itemKey` + `storeId` (neuester Stand; Preisverlauf bewusst später).

API:
- `/api/stores` GET, POST; `/api/stores/[id]` PUT, DELETE (löscht auch dessen Bezugsquellen)
- `/api/sources` GET (`?item=`, `?storeId=`), POST (Upsert, einzeln oder Liste max. 500; Shop über `storeId` oder `storeName`), `/api/sources/[id]` PUT, DELETE
- Mira darf: Vorrat GET/POST, Shops GET/POST/PUT, Quellen GET/POST/PUT. Kein Löschen, kein PUT-Ersetzen des Vorrats.

UI `/stores`: Shops anlegen/ändern/löschen, je Shop die bekannten Artikel mit Preis, Datum und „gibt es nicht“-Markierung. Preise immer mit Datum, als Richtwert.

Mira-Werkzeug `scripts/mira.mjs`: neue Befehle `vorrat-setzen`, `shops`, `shop-setzen`, `quellen`, `quellen-setzen`.

Seed: `scripts/seed/stores-spar-2026-12-11.json` (aus dem Spar-Regalkatalog) und `scripts/seed/import-stores.mjs` (Trockenlauf als Standard, schreibt nur mit `--ja`, braucht `--haushalt` und `MONGO_URI`).

## Bewusst später (Datenmodell trägt es, nichts gebaut)
- Einkaufsliste nach Shop gruppieren (`Source` je Artikel+Shop vorhanden, `available=false` schließt Shops aus)
- Verbrauch beim Kochen abziehen (`level` stufenweise senken; Menge fehlt bewusst, Füllstand reicht)
- Erinnerungen für lange nicht geprüfte Artikel (`checkedAt`)
- Preisverlauf (jetzt nur neuester Stand je Artikel+Shop)
