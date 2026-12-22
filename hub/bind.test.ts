import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("P8-10 hubbens lyssningsadress", () => {
  it("standardvärdet är 127.0.0.1, Dockerfile sätter 0.0.0.0 och compose binder 127.0.0.1", () => {
    const server = readFileSync(resolve("hub/server.ts"), "utf8");
    const dockerfile = readFileSync(resolve("Dockerfile"), "utf8");
    const compose = readFileSync(resolve("compose.yaml"), "utf8");
    expect(server.includes('process.env.OVR_HUB_HOST ?? "127.0.0.1"')).toBe(true);
    expect(dockerfile.includes("ENV OVR_HUB_HOST=0.0.0.0")).toBe(true);
    expect(compose.includes("127.0.0.1:8787:8787")).toBe(true);
    expect(compose.includes('"8787:8787"')).toBe(false);
  });
});
