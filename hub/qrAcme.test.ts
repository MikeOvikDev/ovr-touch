import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("QR och publikt certifikat", () => {
  it("ACME-läget behåller TLS på 443 och döljer retention", () => {
    for (const file of ["Caddyfile.acme", "Caddyfile.acme.inwx"]) {
      const caddy = readFileSync(resolve(file), "utf8");
      expect(caddy.includes("https://{$OVR_LAN_HOST}:443")).toBe(true);
      expect(caddy.includes("handle /api/retention*")).toBe(true);
      expect(caddy.includes("disable_http_challenge")).toBe(true);
      expect(caddy.includes("https://acme-api.actalis.com/acme/directory")).toBe(true);
      expect(caddy.includes("guide.actalis.com/ssl/activation/acme")).toBe(true);
      expect(caddy.includes("auto_https off")).toBe(false);
      expect(caddy.includes("auto_https disable_redirects")).toBe(true);
      const issuerAt = caddy.indexOf("issuer acme {");
      const issuerEnd = caddy.indexOf("disable_tlsalpn_challenge", issuerAt);
      expect(issuerAt).toBeGreaterThan(-1);
      expect(issuerEnd).toBeGreaterThan(issuerAt);
      const issuer = caddy.slice(issuerAt, issuerEnd);
      expect(issuer.includes("email {$OVR_ACME_EMAIL}")).toBe(true);
      expect(issuer.includes("eab {$OVR_EAB_KID} {$OVR_EAB_HMAC}")).toBe(true);
    }
    const compose = readFileSync(resolve("compose.yaml"), "utf8");
    expect(compose.includes("lan-acme")).toBe(true);
    expect(compose.includes(":80:80")).toBe(false);
    expect(compose.includes(":80")).toBe(false);
    expect(compose.includes("caddy:2.10.2@sha256:")).toBe(true);
  });

  it("exempelfilen har bara platshållare och start kräver chmod 600", () => {
    const example = readFileSync(resolve("certs/acme.env.example"), "utf8");
    expect(example.includes("CHANGE_ME")).toBe(true);
    expect(example.includes("example.invalid")).toBe(true);
    const start = readFileSync(resolve("scripts/start-lan-acme.sh"), "utf8");
    expect(start.includes("chmod 600")).toBe(true);
    expect(start.includes("CHANGE_ME")).toBe(true);
  });

  it("DNS-skriptet är torrkörning som standard och kräver privat adress", () => {
    const script = readFileSync(resolve("scripts/update-lan-dns.sh"), "utf8");
    expect(script.includes("scripts/lib/private-ip.sh")).toBe(true);
    expect(script.includes("Torrkörning")).toBe(true);
    expect(script.includes("--apply")).toBe(true);
    expect(script.includes("OVR_DNS_TOKEN")).toBe(false);
    expect(script.includes("curl ")).toBe(false);
  });

  it("P16-L4 lägger ACME-data som bind-mount under hubbens datakatalog", () => {
    const dockerfile = readFileSync(resolve("Dockerfile.caddy"), "utf8");
    expect(dockerfile.includes("ENV XDG_DATA_HOME=/data")).toBe(true);
    expect(dockerfile.includes("ENV XDG_CONFIG_HOME=/config")).toBe(true);
    expect(dockerfile.includes("golang:1.25.0-bookworm@sha256:81dc45d05a7444ead8c92a389621fafabc8e40f8fd1a19d7e5df14e61e98bc1a")).toBe(true);
    expect(dockerfile.includes("debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c")).toBe(true);
    const compose = readFileSync(resolve("compose.yaml"), "utf8");
    expect(compose.includes("caddy-acme-data")).toBe(false);
    expect(compose.includes("caddy-acme-config")).toBe(false);
    expect(compose.includes("${OVR_HOST_DATA_DIR:-$HOME/ovr-touch-hub-data}/caddy-acme/data:/data")).toBe(true);
    expect(compose.includes("${OVR_HOST_DATA_DIR:-$HOME/ovr-touch-hub-data}/caddy-acme/config:/config")).toBe(true);
    const start = readFileSync(resolve("scripts/start-lan-acme.sh"), "utf8");
    expect(start.includes("chmod 700")).toBe(true);
    expect(start.includes("caddy-acme")).toBe(true);
    expect(start.includes('"$mode" != "700"')).toBe(true);
    expect(start.includes("bredare rättigheter")).toBe(true);
  });

  it("P16-L5 vitlistar bara det valda värdnamnet och stänger inte av rebind-skyddet", () => {
    const guide = readFileSync(resolve("docs/TESTGUIDE-QR.md"), "utf8");
    expect(guide.includes("Vitlista bara det valda värdnamnet")).toBe(true);
    expect(guide.includes("Stäng aldrig av skyddet helt")).toBe(true);
    expect(guide.includes("Stäng aldrig av DNS-rebind-skyddet helt")).toBe(true);
  });

  it("R35 väljer stat-variant via uname och vägrar okänt OS", () => {
    const helper = readFileSync(resolve("scripts/lib/file-mode.sh"), "utf8");
    expect(helper.includes("Darwin")).toBe(true);
    expect(helper.includes("stat -f %Lp")).toBe(true);
    expect(helper.includes("Linux")).toBe(true);
    expect(helper.includes("stat -c %a")).toBe(true);
    const start = readFileSync(resolve("scripts/start-lan-acme.sh"), "utf8");
    expect(start.includes("scripts/lib/file-mode.sh")).toBe(true);
    expect(start.includes("stat -f")).toBe(false);

    const dir = mkdtempSync(join(tmpdir(), "ovr-mode-"));
    chmodSync(dir, 0o700);
    const linuxMode = execFileSync(
      "bash",
      ["-c", 'source "$1"; file_mode "$2"', "file-mode", resolve("scripts/lib/file-mode.sh"), dir],
      { encoding: "utf8" },
    ).trim();
    expect(linuxMode).toBe("700");

    const fakeBin = mkdtempSync(join(tmpdir(), "ovr-uname-"));
    writeFileSync(
      join(fakeBin, "uname"),
      "#!/bin/sh\necho Darwin\n",
      { mode: 0o755 },
    );
    writeFileSync(
      join(fakeBin, "stat"),
      '#!/bin/sh\nif [ "$1" = "-f" ] && [ "$2" = "%Lp" ]; then echo 700; exit 0; fi\necho "fel stat-anrop" >&2\nexit 1\n',
      { mode: 0o755 },
    );
    const darwinMode = execFileSync(
      "bash",
      ["-c", 'source "$1"; file_mode "$2"', "file-mode", resolve("scripts/lib/file-mode.sh"), dir],
      { encoding: "utf8", env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` } },
    ).trim();
    expect(darwinMode).toBe("700");

    writeFileSync(join(fakeBin, "uname"), "#!/bin/sh\necho FreeBSD\n", { mode: 0o755 });
    expect(() =>
      execFileSync(
        "bash",
        ["-c", 'source "$1"; file_mode "$2"', "file-mode", resolve("scripts/lib/file-mode.sh"), dir],
        { encoding: "utf8", env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` } },
      ),
    ).toThrow();
  });

  it("R36 startar lan-acme bara via startskriptet", () => {
    const guide = readFileSync(resolve("docs/TESTGUIDE-QR.md"), "utf8");
    expect(guide.includes("bara med startskriptet")).toBe(true);
    expect(guide.includes("scripts/start-lan-acme.sh")).toBe(true);
    expect(guide.includes("docker compose up")).toBe(true);
    expect(guide.includes("755")).toBe(true);
  });

  it("R30 läser oktetter med bas 10 och stoppar ogiltiga adresser", () => {
    const helper = readFileSync(resolve("scripts/lib/private-ip.sh"), "utf8");
    expect(helper.includes("10#$octet")).toBe(true);
    expect(helper.includes("<= 255")).toBe(true);
    const prepare = readFileSync(resolve("scripts/prepare-lan-tls.sh"), "utf8");
    expect(prepare.includes("scripts/lib/private-ip.sh")).toBe(true);
  });
});
