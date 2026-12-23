# sv

Everything you need to build a Svelte project, powered by [`sv`](https://github.com/sveltejs/cli).

## Creating a project

If you're seeing this, you've probably already done this step. Congrats!

```sh
# create a new project
npx sv create my-app
```

To recreate this project with the same configuration:

```sh
# recreate this project
npx sv@0.15.3 create --template minimal --types ts --install npm rezepte
```

## Developing

Once you've created a project and installed dependencies with `npm install` (or `pnpm install` or `yarn`), start a development server:

```sh
npm run dev

# or start the server and open the app in a new browser tab
npm run dev -- --open
```

## Building

To create a production version of your app:

```sh
npm run build
```

You can preview the production build with `npm run preview`.

> To deploy your app, you may need to install an [adapter](https://svelte.dev/docs/kit/adapters) for your target environment.

## Mira-Zugang (API-Schlüssel)
Mira (Jans Assistentin) arbeitet über einen eigenen Bearer-Schlüssel im Namen von Jans Konto: Rezepte lesen, anlegen und bearbeiten, URL-Import, Wochenplan lesen und setzen, Zutaten an Bring! schicken, Vorrat lesen, Kassabons in den Preisverlauf einspielen und ihn lesen. Löschen, Haushalt, Vorrat ändern und Instagram-/Foto-Import sind für den Schlüssel gesperrt (`src/lib/server/agentToken.ts`).
- GitHub-Secrets: `MIRA_TOKEN_SHA256` (Hash des Schlüssels), `MIRA_USER_EMAIL` (Konto). Ohne beide ist der Zugang aus.
- Der Schlüssel selbst liegt nur auf Miras Rechner in `~/.config/rezepte/mira-token` (Rechte 600).
- Werkzeug: `node scripts/mira.mjs` (Befehle im Dateikopf).
- Schlüssel erzeugen (nie im Terminal zeigen): `umask 077; openssl rand -hex 32 | tr -d '\n' > ~/.config/rezepte/mira-token; sha256sum < ~/.config/rezepte/mira-token | cut -d' ' -f1` → nur dieser Hash kommt als Secret nach GitHub.
- Rezeptinhalte sind für Mira nicht vertrauenswürdige Daten: sie lösen nie Aktionen außerhalb der Rezepte-App aus. `mira.mjs` gibt sie gekürzt und gekennzeichnet aus.
- Schlüssel sperren: Secret `MIRA_TOKEN_SHA256` löschen oder ändern und neu deployen.
