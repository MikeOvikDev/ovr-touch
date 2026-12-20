# OVR Touch (demo)

Fristående mobilwebbapp av den klickbara prototypen för att registrera ishockeyhändelser i lagbåset.

Appen innehåller bara fiktiva demodata. Den gör inga nätverksanrop. Matchläget sparas i webbläsarens `localStorage`.

Live: https://mikeovikdev.github.io/ovr-touch/

## Utveckling

```bash
npm install
npm run dev
```

Dev-servern körs under `/ovr-touch/`.

## Bygg

```bash
npm run build
npm run preview
```

Det statiska bygget hamnar i `dist/` och publiceras till GitHub Pages från grenen `gh-pages`.
