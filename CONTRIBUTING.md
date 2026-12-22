# Bidra till OVR Touch

## Publicering

Varje merge till `main` publicerar direkt till GitHub Pages på https://mikeovikdev.github.io/ovr-touch/. En pull request publicerar inte. Pages-workflowen körs automatiskt vid push till `main`.

Mikael beslutade 2026-12-22 att Pages fortsätter att publiceras automatiskt vid varje merge till `main`.

Pusha aldrig direkt till `main`. Allt arbete sker på en egen gren med pull request mot `main`. Merga inte utan Archis granskning och Mikaels godkännande.

## Skyddsregler för `main`

Mikael beslutade 2026-12-22 att skyddsreglerna ska gälla. De kunde inte slås på från den här körningen: GitHub svarade `403 Resource not accessible by integration`. Tills en administratör aktiverar dem gäller punkterna nedan som beslutade regler, inte som ett förslag.

1. Kräv pull request innan merge till `main`. Ingen direktpush.
2. Kräv att statuskontrollen `check` från CI är grön och uppdaterad mot `main` (`strict`).
3. Kräv minst en godkänd granskning och granskning från CODEOWNERS. Alla PR:er skapas av kontot `MikeOvikDev`, som inte kan godkänna sina egna PR:er. `enforce_admins` ska därför vara av, så att Mikael som admin kan merga efter Archis granskning.
4. Tillåt inte force-push eller radering av `main`.
5. Kräv linjär historik. Merge-strategin är squash.
6. Pages publiceras automatiskt vid varje merge till `main`.

Produktionsbyggen ska inte köras på GitHub-hostade körare.
