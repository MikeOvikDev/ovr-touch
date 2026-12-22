# OVR Touch (demo)

Fristående mobilwebbapp av den klickbara prototypen för att registrera ishockeyhändelser i lagbåset.

Appen innehåller bara fiktiva demodata. Den gör inga nätverksanrop mot externa tjänster. Matchläget sparas i IndexedDB. Befintligt läge i `localStorage` migreras vid första start. Originalet raderas först när migreringen har verifierats. Ogiltiga poster läggs i karantän och visas som ett meddelande. En service worker cachar bara appens egna filer så att demon kan laddas om utan nät. GitHub Pages serverar appen under `/ovr-touch/`.

Live: https://mikeovikdev.github.io/ovr-touch/

## Utveckling

```bash
npm install
npm run dev
```

Dev-servern körs under `/ovr-touch/`.

## Lint och tester

```bash
npm run lint
npm test
```

GitHub Actions kör lint, tester och bygge på pull requests och på push mot `main`. Deploy till GitHub Pages sker bara från workflowen för Pages vid push till `main`.

**Varje merge till `main` publicerar direkt** till GitHub Pages på https://mikeovikdev.github.io/ovr-touch/. En pull request publicerar inte. Mikael beslutade 2026-12-22 att den automatiska publiceringen fortsätter. Se `CONTRIBUTING.md` för skyddsreglerna.

## Bygg

```bash
npm run build
npm run preview
```

Det statiska bygget hamnar i `dist/` och publiceras till GitHub Pages från grenen `gh-pages`.

## Pilot

Installationsanvisning för demoläge, lokal HTTPS, LA3 och LA4 finns i `INSTALL.md`.
