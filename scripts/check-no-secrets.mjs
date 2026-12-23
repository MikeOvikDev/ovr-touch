import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

const keyName = /(^|\/)(rootCA-key\.pem|.*-key\.pem|.*\.key|id_rsa|id_ed25519|acme\.env)$/i;
const privateKey = /BEGIN [A-Z ]*PRIVATE KEY/;
const liveSecret = /^(OVR_EAB_KID|OVR_EAB_HMAC|GLESYS_API_KEY|INWX_PASSWORD|INWX_SHARED_SECRET|OVR_DNS_TOKEN)=(?!CHANGE_ME$).+/m;

const hits = [];
for (const file of files) {
  if (keyName.test(file) || /(^|\/)rootCA-key\.pem$/i.test(file)) {
    hits.push(file + " (nyckelfilnamn)");
    continue;
  }
  if (file.endsWith(".png") || file.endsWith(".jpg") || file.endsWith(".woff2")) continue;
  const text = readFileSync(file, "utf8");
  if (privateKey.test(text)) hits.push(file + " (privat nyckel)");
  if (file !== "certs/acme.env.example" && liveSecret.test(text)) hits.push(file + " (ACME- eller DNS-hemlighet)");
  if (file === "certs/acme.env.example" && liveSecret.test(text)) hits.push(file + " (exempelfilen får bara ha CHANGE_ME)");
}

if (hits.length > 0) {
  console.error("Privat nyckel eller CA-nyckel finns i repot:");
  for (const hit of hits) console.error("- " + hit);
  process.exit(1);
}

console.log("Inga privata nycklar eller CA-nycklar i repot.");
