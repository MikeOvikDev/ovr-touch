# Bidra till OVR Touch

## Publicering

Varje merge till `main` publicerar direkt till GitHub Pages på https://mikeovikdev.github.io/ovr-touch/. En pull request publicerar inte. Pages-workflowen körs automatiskt vid push till `main`.

Pusha aldrig direkt till `main`. Allt arbete sker på en egen gren med pull request mot `main`. Merga inte utan Archis granskning och Mikaels godkännande.

## Förslag på skyddsregler för `main`

Reglerna nedan är bara ett förslag. De ska inte aktiveras i den här ändringen. Mikael beslutar.

1. Kräv pull request innan merge till `main`. Ingen direktpush.
2. Kräv att statuskontrollen `CI / check` är grön innan merge.
3. Kräv minst en godkänd granskning. Archi granskar, Mikael godkänner. `CODEOWNERS` anger `@MikeOvikDev` för `.github/workflows/` och kärnlogiken.
4. Tillåt inte force-push eller radering av `main`.
5. Kräv linjär historik. Föreslagen merge-strategi är squash, så varje godkänd pull request blir en commit på `main`.
6. Behåll medvetenheten om att varje merge till `main` publicerar demon. Mikael behöver ta ställning till om publiceringen även i fortsättningen ska ske automatiskt vid merge, eller bara manuellt.

Produktionsbyggen ska inte köras på GitHub-hostade körare.
