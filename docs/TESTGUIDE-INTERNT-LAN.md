# Internt LAN-test av OVR Touch

Den här guiden är för Mikael. Den bygger vidare på `INSTALL.md` och upprepar inte LA3 och LA4 i detalj. Läs `INSTALL.md` först och gör kontrollerna där innan du startar.

Testet är ett internt demoläge. Live-läget är tekniskt spärrat. Hubben och klienten vägrar `dataMode: "live"` med `HW_KEY_REQUIRED`.

## Innan du börjar

- Kör bara på hemmets LAN. Använd privata telefoner eller bolagets telefoner.
- Använd inga kommunala enheter. Använd inte kommunens nät och inte ett gästnät.
- Använd bara påhittade lag, spelare, konton och visningsnamn. Exempel: Hemmalaget, Bortalaget, Domare 1.
- Använd inga riktiga e-postadresser och inga telefonnummer. Appen tar inte emot sådana uppgifter.
- Spela inte in testet, varken i HiNoter eller i någon annan molntjänst.
- Ta inga skärmdumpar som visar riktiga namn.
- V12 är inte gjord. Regelhänvisningar och regelnummer visas som **overifierad**.
- Certifikatets och CA:ns privata nycklar får aldrig hamna i repot eller i loggar. Kopiera bara `certs/rootCA.pem` till telefonerna.

`~/ovr-touch-hub-data` ska vara undantagen från Time Machine, som `INSTALL.md` beskriver.

Undanta också katalogen och repots `certs/` från iCloud Drive, Dropbox, OneDrive, Google Drive och annan molnsynk. Lägg dem inte i Skrivbord, Dokument eller en synkad mapp. Kontrollera de verkliga sökvägarna:

```bash
mkdir -p "$HOME/ovr-touch-hub-data"
repo="$(pwd -P)"
data="$(cd "$HOME/ovr-touch-hub-data" && pwd -P)"
printf '%s\n%s\n' "$data" "$repo/certs"
```

Ingen av raderna får börja med `$HOME/Library/Mobile Documents`, `$HOME/Library/CloudStorage`, `$HOME/Dropbox`, `$HOME/Documents` eller `$HOME/Desktop` om de mapparna synkas. Om repot ligger i en synkad mapp, klona det till exempel till `$HOME/src/ovr-touch` innan testet.

## 1. Installation på MacBooken

Gör stegen i den här ordningen på MacBook Pro 2019 (Intel).

1. Kontrollera ägare och FileVault enligt `INSTALL.md` avsnitt 1. ⚠ Overifierat i torrkörning, kontrollera på MacBook.
2. Installera Docker Desktop för Intel/amd64 och starta det. ⚠ Overifierat i torrkörning, kontrollera på MacBook.
3. Node behövs för att bygga PWA:n. Node 22 eller Node 24 fungerar. Kontrollera med `node -v`.
4. Installera mkcert. Homebrew kan saknas. Välj ett av alternativen.

Med Homebrew:

```bash
brew install mkcert
```

Utan Homebrew, officiell binär. MacBook Pro 2019 är Intel:

```bash
mkdir -p "$HOME/.local/bin"
curl -fsSL -o "$HOME/.local/bin/mkcert" "https://dl.filippo.io/mkcert/latest?for=darwin/amd64"
chmod +x "$HOME/.local/bin/mkcert"
export PATH="$HOME/.local/bin:$PATH"
mkcert -version
```

På en Mac med Apple Silicon, byt `darwin/amd64` mot `darwin/arm64`. Lägg `export PATH="$HOME/.local/bin:$PATH"` i `~/.zshrc` om kommandot ska finnas i nästa terminalfönster.

⚠ Overifierat i torrkörning, kontrollera på MacBook.

5. Caddy körs via compose-profilen `lan`. En separat Caddy-installation behövs inte.
6. Klona `main` och gå till den klonade katalogen:

```bash
git clone https://github.com/MikeOvikDev/ovr-touch.git
cd ovr-touch
git checkout main
```

7. Skapa datakatalogen och undanta den från Time Machine. ⚠ Overifierat i torrkörning, kontrollera på MacBook. `tmutil` finns bara på macOS.

```bash
export OVR_HOST_DATA_DIR="$HOME/ovr-touch-hub-data"
mkdir -p "$OVR_HOST_DATA_DIR"
tmutil addexclusion "$OVR_HOST_DATA_DIR"
tmutil isexcluded "$OVR_HOST_DATA_DIR"
```

8. Installera beroenden och bygg PWA:n:

```bash
npm ci
npm run build
```

9. Skapa certifikatet. Skriptet skriver ut adressen telefonerna ska öppna. Det skriver inte ut nycklar:

```bash
scripts/prepare-lan-tls.sh
```

På MacBook läser skriptet LAN-IP från `en0` eller `en1`. Adressen måste vara privat: `10.0.0.0/8`, `172.16.0.0/12` eller `192.168.0.0/16`. Annars avbryts skriptet. Om ingen adress hittas, sätt `OVR_LAN_IP` till MacBookens wifi-adress och kör igen.

Skriptet kör inte `mkcert -install` som standard. Det kommandot kräver lösenord till systemets nyckelring, och telefonerna behöver inte att Macen litar på CA:n. CA:n skapas ändå, och `certs/rootCA.pem` kopieras ut för telefonerna. Om Macen själv ska lita på CA:n:

```bash
OVR_TRUST_MAC=1 scripts/prepare-lan-tls.sh
```

Om det misslyckas visar skriptet felet utan nyckelsökvägar.

10. Starta hubben och Caddy:

```bash
scripts/start-lan-test.sh
curl -fsS http://127.0.0.1:8787/api/health
```

Svaret ska innehålla `"ok":true` och `"dataMode":"demo"`. Kontrollera sedan samma sak över HTTPS med adressen som skriptet skrev ut:

```bash
curl -fsS --cacert certs/rootCA.pem https://<LAN-IP>/api/health
```

Byt `<LAN-IP>` mot adressen i utskriften. Hubben ligger kvar på `127.0.0.1:8787`. Telefonerna når bara HTTPS på port 443 via Caddy. P8-10 gäller fortfarande: compose publicerar inte hubben på LAN. Port 80 ska inte svara.

## 2. Lita på rotcertifikatet

Kopiera bara `certs/rootCA.pem` till telefonen. Kopiera aldrig `rootCA-key.pem` eller `certs/lan-key.pem`.

⚠ Overifierat i torrkörning, kontrollera på MacBook. Stegen nedan kräver en riktig iPhone eller Android.

### iPhone

1. Öppna `rootCA.pem` på telefonen, till exempel via AirDrop från MacBooken.
2. Installera profilen: Inställningar > Profil hämtad > Installera.
3. Slå på fullt förtroende: Inställningar > Allmänt > Om > Certifikatförtroende. Aktivera mkcert-roten.

### Android

1. Öppna Inställningar > Säkerhet > Kryptering och autentiseringsuppgifter > Installera ett certifikat > CA-certifikat.
2. Välj `rootCA.pem`.
3. Bekräfta varningen. Certifikatet gäller bara det här testet.

Menynamnen skiljer sig mellan Android-versioner. Sök efter "CA-certifikat" om vägen ovan inte syns.

## 3. Adress och brandvägg

Telefonerna öppnar adressen som `scripts/prepare-lan-tls.sh` skrev ut, till exempel:

```text
https://192.168.1.20/ovr-touch/
```

`<värdnamn>.local` fungerar bara om telefonen slår upp `.local`. ⚠ Overifierat i torrkörning, kontrollera på MacBook.

macOS-brandväggen. ⚠ Overifierat i torrkörning, kontrollera på MacBook.

1. Öppna Systeminställningar. På macOS Ventura och senare heter brandväggen Nätverk > Brandvägg. På äldre macOS ligger den under Säkerhet och integritet > Brandvägg.
2. Om macOS frågar om Docker Desktop får ta emot inkommande anslutningar, tillåt det. Caddy publiceras på MacBookens LAN-IP, port 443.
3. Kontrollera att port 443 svarar på LAN-adressen och att port 80 inte gör det.
4. Öppna inte port 8787 mot nätet. Den ska bara svara på `127.0.0.1`.

Telefonerna och MacBooken ska vara på samma wifi.

## 4. Testmanus för fem telefoner

En roll per telefon:

1. Sekreterare
2. Tidtagare
3. Speaker
4. Utvisningsbås hemma
5. Utvisningsbås borta

Ingen roll är förvald.

1. Sekreteraren skapar en demomatch med Hemmalaget och Bortalaget. Låt klockläget vara simulerat.
2. De andra telefonerna väljer sin roll och ansluter till samma match.
3. Sekreteraren trycker **Klar för start**.
4. Tidtagaren startar klockan. Alla fem telefoner ska visa samma klocka och att klockan går.
5. Utvisningsbåset hemma registrerar ett skott medan klockan går. Det ska gå.
6. Sekreteraren försöker registrera mål medan klockan går. Knappen ska vara spärrad.
7. Tidtagaren stoppar klockan.
8. Sekreteraren registrerar mål för Hemmalaget nr 11.
9. Sekreteraren registrerar utvisning för Bortalaget nr 10.
10. Tidtagaren stoppar klockan om den går. Sekreteraren registrerar ett nytt mål för Hemmalaget medan utvisningen fortfarande gäller. Speakern ska se **Mål i powerplay för Hemmalaget.**
11. Tidtagaren startar klockan och låter den gå tills utvisningstiden är slut. Speakern ska se **Bortalaget fulltaligt.** En tvåminutersutvisning kräver att matchklockan går två minuter, om tiden inte kortas med klocktick.
12. Tidtagaren ställer klockan på 01:05, startar den och låter den passera 01:00. Speakern ska se **Nu återstår 1 minut av perioden.**
13. Stäng av wifi på speakertelefonen i några sekunder och slå på det igen. Telefonen ska återansluta och visa samma logg och klocka som de andra. ⚠ Overifierat i torrkörning, kontrollera på MacBook. Wifi-avbrott på en riktig telefon är inte samma sak som att stänga en WebSocket.

I manuellt klockläge pushar tidtagaren själv utropen **1 minut kvar**, **fulltaligt** och **mål i övertal**.

## 5. Felsökning

- **Telefonen varnar för certifikatet.** Roten är inte installerad, eller på iPhone är Certifikatförtroende inte påslaget.
- **Sidan laddar inte.** Kontrollera att telefonen är på samma wifi, att adressen är `https://` och att brandväggen släpper igenom Docker på port 443.
- **`.local` fungerar inte.** Använd LAN-IP-adressen.
- **Klockan rör sig inte.** Bara tidtagaren, eller sekreteraren som reserv, styr klockan. Kontrollera att telefonen visar Ansluten.
- **Mål går inte att spara.** Klockan måste vara stoppad.
- **WSS ansluter inte i iPhone Safari.** Safari kräver att sidan och WSS använder samma värd och att certifikatet är betrott. Ladda om sidan efter att förtroendet slagits på. Om anslutningen ändå faller, prova samma adress i en annan telefon och jämför.
- **Hubben svarar inte på 8787 från en telefon.** Det är rätt. Port 8787 ska bara nås från MacBooken.
- **`docker compose ps` eller ett annat compose-kommando säger att `OVR_LAN_BIND` saknas.** LAN-profilen kräver filen `certs/lan.env`. Kör till exempel:

```bash
docker compose --env-file certs/lan.env --profile lan ps
docker compose --env-file certs/lan.env --profile lan down
```

Samma `--env-file certs/lan.env` behövs för övriga compose-kommandon som läser profilen `lan`. Kör dem innan `certs/` raderas.

## 6. Avsluta testet

Det här är en övning inför tömningssignalen R17. R17 är inte införd ännu. Töm därför manuellt.

1. Stoppa tjänsterna:

```bash
docker compose --env-file certs/lan.env --profile lan down
```

Kommandot behöver `certs/lan.env`. Utan filen avbryts det eftersom `OVR_LAN_BIND` saknas. Kör det innan `certs/` raderas.

2. Töm hubbens matchfiler. Matchdatabaserna ligger i `$OVR_HOST_DATA_DIR/matches`. De inlindade matchnycklarna ligger som `*.key` direkt i `$OVR_HOST_DATA_DIR`, inte i en underkatalog `keys`.

```bash
export OVR_HOST_DATA_DIR="$HOME/ovr-touch-hub-data"
rm -rf "$OVR_HOST_DATA_DIR/matches"
rm -f "$OVR_HOST_DATA_DIR"/*.key
find "$OVR_HOST_DATA_DIR" \( -name '*.db' -o -name '*.db-wal' -o -name '*.db-shm' -o -name '*.key' \)
```

`find` ska inte skriva ut några rader. Katalogen `~/ovr-touch-hub-data` får finnas kvar, men den ska inte innehålla matcher eller nycklar.

3. Rensa klientdata på varje telefon. ⚠ Overifierat i torrkörning, kontrollera på MacBook.
   - iPhone Safari: Inställningar > Safari > Avancerat > Webbplatsdata. Ta bort posten för MacBookens adress. Ta också bort den installerade profilen om testet är slut: Inställningar > Allmänt > VPN och enhetshantering.
   - Android Chrome: Inställningar > Webbplatsinställningar eller låsikonen i adressfältet > Behörigheter / Data. Rensa lagrad data för adressen. Ta bort CA-certifikatet under Säkerhet > Kryptering och autentiseringsuppgifter > Betrodda autentiseringsuppgifter > Användare, om testet är slut.

4. Rensa certifikaten efter testet. Kommandot tar bort hela `certs/`, inklusive den privata nyckeln. Skriv inte ut innehållet.

```bash
rm -rf certs
```

5. Lämna inga certifikatnycklar i chatt, logg eller repo.

## Påminnelse

Bara påhittade lag, spelare, konton och visningsnamn får användas. `~/ovr-touch-hub-data` ska vara undantagen från Time Machine.
