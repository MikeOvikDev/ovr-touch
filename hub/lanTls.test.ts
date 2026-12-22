import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("LAN-TLS och nyckelskydd", () => {
  it("Caddy terminerar TLS, döljer retention och loggar inga begäranden", () => {
    const caddy = readFileSync(resolve("Caddyfile"), "utf8");
    expect(caddy.includes("tls {$OVR_TLS_CERT")).toBe(true);
    expect(caddy.includes("handle /api/retention")).toBe(true);
    expect(caddy.includes("respond \"Not found\" 404")).toBe(true);
    expect(caddy.includes("reverse_proxy {$OVR_HUB_UPSTREAM")).toBe(true);
    expect(caddy.includes("output discard")).toBe(true);
    expect(caddy.includes("PRIVATE KEY")).toBe(false);
  });

  it("compose-profilen lan binder Caddy mot LAN-IP och lämnar hubben på 127.0.0.1", () => {
    const compose = readFileSync(resolve("compose.yaml"), "utf8");
    expect(compose.includes("profiles: [\"lan\"]")).toBe(true);
    expect(compose.includes("OVR_LAN_BIND")).toBe(true);
    expect(compose.includes("127.0.0.1:8787:8787")).toBe(true);
    expect(compose.includes("hub:8787")).toBe(true);
    expect(compose.includes("\"8787:8787\"")).toBe(false);
  });

  it("certifikatsskriptet skriver ut telefonadressen och inte nyckelinnehåll", () => {
    const script = readFileSync(resolve("scripts/prepare-lan-tls.sh"), "utf8");
    expect(script.includes("Telefonerna öppnar:")).toBe(true);
    expect(script.includes(".local")).toBe(true);
    expect(script.includes("cat certs/lan-key.pem")).toBe(false);
    expect(script.includes("rootCA-key")).toBe(false);
    expect(script.includes("echo \"$caroot\"")).toBe(false);
  });

  it(".gitignore täcker certifikat och nycklar", () => {
    const ignore = readFileSync(resolve(".gitignore"), "utf8");
    for (const pattern of ["*.pem", "*-key.pem", "rootCA*", "caddy-data", "certs"]) {
      expect(ignore.includes(pattern)).toBe(true);
    }
  });
});
