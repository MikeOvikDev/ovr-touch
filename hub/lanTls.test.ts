import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("LAN-TLS och nyckelskydd", () => {
  it("Caddy terminerar TLS, döljer retention och loggar inga begäranden", () => {
    const caddy = readFileSync(resolve("Caddyfile"), "utf8");
    expect(caddy.includes("tls {$OVR_TLS_CERT")).toBe(true);
    expect(caddy.includes("handle /api/retention*")).toBe(true);
    expect(caddy.includes("\n:443 {")).toBe(true);
    expect(caddy.includes("auto_https off")).toBe(true);
    expect(caddy.includes("respond \"Not found\" 404")).toBe(true);
    expect(caddy.includes("reverse_proxy {$OVR_HUB_UPSTREAM")).toBe(true);
    expect(caddy.includes("output discard")).toBe(true);
    expect(caddy.includes("PRIVATE KEY")).toBe(false);
  });

  it("compose-profilen lan binder Caddy mot LAN-IP och lämnar hubben på 127.0.0.1", () => {
    const compose = readFileSync(resolve("compose.yaml"), "utf8");
    expect(compose.includes("profiles: [\"lan\"]")).toBe(true);
    expect(compose.includes("OVR_LAN_BIND")).toBe(true);
    expect(compose.includes("OVR_TLS_HOSTS")).toBe(false);
    expect(compose.includes("127.0.0.1:8787:8787")).toBe(true);
    expect(compose.includes("hub:8787")).toBe(true);
    expect(compose.includes("\"8787:8787\"")).toBe(false);
    expect(compose.includes(":80:80")).toBe(false);
    expect(compose.includes("caddy:2.10.2@sha256:c3d7ee5d2b11f9dc54f947f68a734c84e9c9666c92c88a7f30b9cba5da182adb")).toBe(true);
  });

  it("P11-1 exporterar lan.env innan docker compose läser OVR_LAN_BIND", () => {
    const script = readFileSync(resolve("scripts/start-lan-test.sh"), "utf8");
    const exportAt = script.indexOf("set -a");
    const sourceAt = script.indexOf("source certs/lan.env");
    const unexportAt = script.indexOf("set +a");
    const composeAt = script.indexOf("docker compose");
    expect(exportAt).toBeGreaterThan(-1);
    expect(sourceAt).toBeGreaterThan(exportAt);
    expect(unexportAt).toBeGreaterThan(sourceAt);
    expect(composeAt).toBeGreaterThan(unexportAt);
    expect(script.includes("--env-file certs/lan.env")).toBe(true);
    expect(script.includes("--max-time 2")).toBe(true);
  });

  it("P11-2 certifikatsskriptet skriver telefonadresser och kräver privat LAN-IP", () => {
    const script = readFileSync(resolve("scripts/prepare-lan-tls.sh"), "utf8");
    expect(script.includes("OVR_PHONE_URL=https://%s/ovr-touch/")).toBe(true);
    expect(script.includes("is_private_ipv4")).toBe(true);
    expect(script.includes("mkcert -install")).toBe(true);
    expect(script.includes("OVR_TRUST_MAC")).toBe(true);
    expect(script.includes("OVR_TLS_HOSTS")).toBe(false);
    expect(script.includes("mkcert -CAROOT")).toBe(true);
    expect(script.includes("mac_trusted")).toBe(true);
    const trustMessage = script.indexOf("Macens systemförtroende ändrades inte");
    const trustGuard = script.indexOf('if [[ "$mac_trusted" != "1" ]]');
    expect(trustGuard).toBeGreaterThan(-1);
    expect(trustMessage).toBeGreaterThan(trustGuard);
    const caComment = script.indexOf("Skapar CA:n om den saknas");
    const caStep = script.indexOf("mkcert -CAROOT >/dev/null");
    expect(caComment).toBeGreaterThan(-1);
    expect(caStep).toBeGreaterThan(caComment);
    expect(script.slice(caComment, caStep).includes("\n\n")).toBe(false);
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
