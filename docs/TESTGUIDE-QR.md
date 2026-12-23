# QR-anslutning med publikt certifikat

Den här guiden är ett tillägg till `docs/TESTGUIDE-INTERNT-LAN.md`. Standardläget är fortfarande mkcert. Det publika certifikatet slås på separat och ersätter inte mkcert-läget.

Bara påhittade lag och spelare. Inga riktiga tokens, domäner eller konton får skrivas in i repot eller i loggar.

## Vad som väntar på godkännande

Följande steg kräver en riktig domän eller ett Actalis-konto. De ska inte köras förrän Mikael har godkänt det.

- Köpa eller peka ut domänen.
- Skapa ACME-konto hos Actalis och hämta EAB.
- Lägga in riktiga DNS-token.
- Köra `scripts/start-lan-acme.sh` mot Actalis.
- Köra `scripts/update-lan-dns.sh --apply`.

Tills dess används mkcert-guiden.

## 1. DHCP-reservation

⚠ Overifierat i torrkörning, kontrollera på MacBook.

Ge MacBooken en fast adress i routern, en DHCP-reservation, så att `lan.<domän>` inte pekar fel efter omstart. Använd en privat adress i `10.0.0.0/8`, `172.16.0.0/12` eller `192.168.0.0/16`.

## 2. DNS och rebind-skydd

⚠ Overifierat. Kräver en riktig domän och godkännande.

Telefonerna ska öppna:

```text
https://lan.<domän>/ovr-touch/
```

A-posten ska peka på MacBookens LAN-IP. Många routrar har DNS-rebind-skydd och vägrar svar som pekar på en privat adress. Vitlista bara det valda värdnamnet, till exempel `lan.<domän>`, i routerns DNS-rebind-skydd. Stäng aldrig av skyddet helt.

Värdnamnet hamnar i publika CT-loggar när certifikatet utfärdas. Välj ett neutralt värdnamn, till exempel `lan.<domän>`, och undvik namn som pekar ut en person, en klubb eller en plats.

Torrkör DNS-posten utan nätverksanrop:

```bash
OVR_DOMAIN=example.invalid OVR_LAN_IP=192.168.1.20 scripts/update-lan-dns.sh
```

Skriptet skriver ut A-posten och, om `qrencode` finns, en QR-kod. Standard är torrkörning. `--apply` gör inget nätverksanrop i den här versionen och väntar på godkännande.

### Felsökning av rebind-skydd

- Telefonen får inget svar, men MacBooken når samma adress. Kontrollera om routern blockerar privata DNS-svar. Vitlista bara det valda värdnamnet. Stäng aldrig av DNS-rebind-skyddet helt.
- `nslookup lan.<domän>` på telefonens nät ska visa MacBookens LAN-IP.
- Använd inte gästnät. Gästnät isolerar ofta klienterna från MacBooken.

## 3. Certifikat

I det här läget behöver inget certifikat installeras på telefonerna. Certifikatet ska vara utfärdat av en publik CA. Det steget är overifierat tills Actalis har godkänts och ett riktigt certifikat har hämtats.

mkcert-läget finns kvar. Där måste `certs/rootCA.pem` fortfarande installeras på telefonerna, enligt `docs/TESTGUIDE-INTERNT-LAN.md`.

## 4. Start när det är godkänt

⚠ Overifierat. Kräver domän, Actalis-konto och DNS-token.

1. Kopiera `certs/acme.env.example` till `certs/acme.env`.
2. Byt platshållarna mot riktiga värden först efter godkännande.
3. Sätt rättigheter:

```bash
chmod 600 certs/acme.env
```

4. Välj registrator med `OVR_DNS_PROVIDER=glesys` eller `OVR_DNS_PROVIDER=inwx`. Ta bort raderna för den DNS-leverantör som inte används ur `certs/acme.env`. `scripts/start-lan-acme.sh` stoppar om filen fortfarande innehåller `CHANGE_ME`.
5. Starta profilen `lan-acme` bara med startskriptet:

```bash
scripts/start-lan-acme.sh
```

Kör inte `docker compose up` direkt för den här profilen. Då skapar Docker bind-mount-katalogerna med 755, och ACME-nycklarna får för breda rättigheter. Startskriptet skapar katalogerna med chmod 700 först.

Skriptet vägrar starta om `certs/acme.env` saknas, inte har chmod 600, eller fortfarande innehåller `CHANGE_ME`. Hemligheterna ska inte skrivas ut.

Caddys ACME-nycklar ligger under `~/ovr-touch-hub-data/caddy-acme`, inte i en namngiven Docker-volym. Katalogen ska ligga på en Mac med FileVault påslaget, och den ska vara undantagen från Time Machine och iCloud, på samma sätt som `INSTALL.md` beskriver för `~/ovr-touch-hub-data`. Startskriptet skapar katalogerna med chmod 700 och stoppar om rättigheterna är bredare.

Compose-kommandon för det här läget kräver båda env-filerna:

```bash
docker compose --env-file certs/lan.env --env-file certs/acme.env --profile lan-acme ps
```

`docker compose down` utan `-v` skyddar inte längre ACME-datan. Nycklarna ligger på värden under `~/ovr-touch-hub-data/caddy-acme`. Efter testet töms de enligt Lex villkor: stoppa tjänsterna, radera ACME-katalogen utan att skriva ut innehållet, och lämna inga nycklar i chatt, logg eller repo.

```bash
docker compose --env-file certs/lan.env --env-file certs/acme.env --profile lan-acme down
rm -rf "$HOME/ovr-touch-hub-data/caddy-acme"
```

Bara port 443 publiceras. `/api/retention` ska ge 404 från LAN.

## 5. mkcert finns kvar

Om det publika certifikatet inte används, följ `docs/TESTGUIDE-INTERNT-LAN.md`. Det läget är standard och fallback.
