# Installation av OVR Touch-piloten

Piloten körs i **demoläge** med bara påhittade lag och matcher. Hubben körs som Linux-container på Mikaels MacBook Pro 2019 (Intel, `linux/amd64`). Samma image byggs också för `linux/arm64`.

Ingen kontakt tas med SIF eller Impleo. Hubben gör inga externa anrop. `stats.swehockey.se` skrapas inte.

## 1. LA3 – datorns ägare och FileVault

Innan något installeras:

1. Kontrollera att datorn tillhör bolaget eller Mikael privat. Den får **aldrig** tillhöra Örnsköldsviks kommun.
2. Kontrollera att FileVault är påslaget:

```bash
fdesetup status
```

Svaret ska vara `FileVault is On.`

Öppen fråga till Mikael: vem äger datorn, och är FileVault på? Undantaget med mjukvarunyckel på krypterad volym används inte förrän den frågan är besvarad.

## 2. LA4 – bind-mount och undantag från synk

`compose.yaml` monterar värdkatalogen `OVR_HOST_DATA_DIR` till `/data` i containern. Standard är `./ovr-touch-hub-data` i repots katalog. Använd en absolut sökväg utanför iCloud, Skrivbord och Dokument.

```bash
export OVR_HOST_DATA_DIR="$HOME/ovr-touch-hub-data"
mkdir -p "$OVR_HOST_DATA_DIR"
tmutil addexclusion "$OVR_HOST_DATA_DIR"
tmutil isexcluded "$OVR_HOST_DATA_DIR"
```

Katalogen får inte ligga under `~/Library/Mobile Documents`, och inte i Dropbox, OneDrive, Google Drive eller annan synktjänst. Kontrollera undantaget med `tmutil isexcluded` **innan** första demomatch.

Hubben lyssnar bara på `127.0.0.1:8787`. Testmobilerna når den via Caddy med lokal HTTPS, inte direkt mot klartextporten.

## 3. Lokal start på MacBooken

```bash
export OVR_HOST_DATA_DIR="$HOME/ovr-touch-hub-data"
docker compose up --build
```

Det bygger och startar hubben för datorns egen arkitektur. På MacBook Pro 2019 är det `linux/amd64`.

## 4. Multi-arch-verifiering

Det här steget laddar ingen lokal image. Det kontrollerar att imagen går att bygga för både `linux/amd64` och `linux/arm64`:

```bash
docker buildx build --platform linux/amd64,linux/arm64 --output type=cacheonly .
```

CI-jobbet `image` kör samma kontroll.

## 5. Lokal HTTPS med mkcert och Caddy

1. Installera `mkcert` på MacBooken. Node 22 eller Node 24 fungerar för bygget. Om Homebrew saknas, hämta den officiella binären till `~/.local/bin`:

```bash
mkdir -p "$HOME/.local/bin"
curl -fsSL -o "$HOME/.local/bin/mkcert" "https://dl.filippo.io/mkcert/latest?for=darwin/amd64"
chmod +x "$HOME/.local/bin/mkcert"
export PATH="$HOME/.local/bin:$PATH"
```

På Apple Silicon används `darwin/arm64` i stället för `darwin/amd64`. Telefonerna behöver `certs/rootCA.pem`. Macen behöver inte köra `mkcert -install` för att telefonerna ska lita på certifikatet. Det interna LAN-testet beskrivs i `docs/TESTGUIDE-INTERNT-LAN.md`.
2. Skapa certifikat:

```bash
mkdir -p certs
mkcert -install
mkcert -cert-file certs/ovr-hub.local.pem -key-file certs/ovr-hub.local-key.pem ovr-hub.local 127.0.0.1
```

3. Lägg rot-CA:n **bara** på testmobilerna. Rot-CA:ns privata nyckel lämnar inte MacBooken och gäller bara piloten.
4. Bygg PWA:n och starta Caddy med den incheckade `Caddyfile`:

```bash
npm run build
caddy run --config Caddyfile
```

Byt värdnamn i `Caddyfile` om testmobilerna använder datorns LAN-namn. Port 8787 ska fortfarande bara vara nåbar på localhost.

## 6. Demodata

Använd bara påhittade lag, till exempel Hemmalaget, Bortalaget, Norrskens HK och Fjällbackens IF. Riktiga lag, spelare eller laguppställningar får inte användas, inte heller från offentlig källa.

## 7. Kontroll före första demomatch

- [ ] Datorn ägs av bolaget eller Mikael privat, inte av kommunen.
- [ ] `fdesetup status` visar att FileVault är på.
- [ ] `OVR_HOST_DATA_DIR` är undantagen från Time Machine (`tmutil isexcluded`).
- [ ] Katalogen synkas inte av iCloud eller annan tjänst.
- [ ] Hubben svarar på `127.0.0.1:8787` och vägrar `dataMode: "live"` med `HW_KEY_REQUIRED`.
- [ ] En testmobil når PWA:n och `/api/health` över HTTPS utan certifikatvarning.
