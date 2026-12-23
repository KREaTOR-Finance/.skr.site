import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The native app ships the same record writer, allowlist guard and owner check as the server.
describe("native app uses the same verified Passport edit code", () => {
  for (const f of ["ans.ts", "guard.ts", "records.ts", "owner.ts"]) {
    it(f, () => {
      expect(readFileSync(`android-app/lib/passportEdit/${f}`, "utf8")).toBe(readFileSync(`app/lib/passportEdit/${f}`, "utf8"));
    });
  }
});
