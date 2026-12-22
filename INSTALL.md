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

## 2. LA4 – Docker-volymen undantas från synk och säkerhetskopiering

Lägg hubbens data i en egen katalog, till exempel `~/ovr-touch-hub-data`. Katalogen får inte ligga under iCloud Drive (`~/Library/Mobile Documents`), Skrivbordet eller Dokument när iCloud-synk av dem är på. Den får inte heller ligga i Dropbox, OneDrive, Google Drive eller annan synktjänst.

Undanta katalogen från Time Machine:

```bash
mkdir -p "$HOME/ovr-touch-hub-data"
tmutil addexclusion "$HOME/ovr-touch-hub-data"
tmutil isexcluded "$HOME/ovr-touch-hub-data"
```

Om Docker Desktop använder en diskavbildning ska även den sökvägen undantas. Kontrollera undantaget med `tmutil isexcluded` **innan** första demomatch.

I `compose.yaml` kan volymen bindas till katalogen:

```yaml
volumes:
  - /Users/<anvandare>/ovr-touch-hub-data:/data
```

## 3. Container

Krav: Docker Desktop eller motsvarande på MacBooken.

```bash
docker buildx build --platform linux/amd64,linux/arm64 -t ovr-touch-hub:pilot .
docker compose up --build
```

Hubben lyssnar på port `8787`. Den skapar bara matcher med `dataMode: "demo"` när nyckeln inte är hårdvarubunden. Spärren kan inte slås av med flagga, miljövariabel eller inställning.

## 4. Lokal HTTPS med mkcert

PWA och offline kräver HTTPS på testmobilerna. `localhost` är undantaget bara på själva datorn.

1. Installera `mkcert` på MacBooken.
2. Skapa en lokal CA och ett certifikat för datorns lokala namn och IP:

```bash
mkcert -install
mkcert ovr-hub.local 192.168.x.x
```

3. Lägg rot-CA:n **bara** på testmobilerna. Rot-CA:ns privata nyckel lämnar inte MacBooken och gäller bara piloten.
4. Avsluta TLS framför hubben med en lokal omvänd proxy, till exempel Caddy, som pekar `/api` till hubben och serverar PWA-filerna.

Byt `192.168.x.x` mot datorns adress på hallens eller hemmets Wi-Fi.

## 5. Demodata

Använd bara påhittade lag, till exempel Hemmalaget, Bortalaget, Norrskens HK och Fjällbackens IF. Riktiga lag, spelare eller laguppställningar får inte användas, inte heller från offentlig källa.

## 6. Kontroll före första demomatch

- [ ] Datorn ägs av bolaget eller Mikael privat, inte av kommunen.
- [ ] `fdesetup status` visar att FileVault är på.
- [ ] Datakatalogen är undantagen från Time Machine (`tmutil isexcluded`).
- [ ] Katalogen synkas inte av iCloud eller annan tjänst.
- [ ] Hubben svarar och vägrar `dataMode: "live"` med `HW_KEY_REQUIRED`.
