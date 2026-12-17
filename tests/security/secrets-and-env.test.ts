import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getSupabaseServiceRoleKey } from "@/lib/env";

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (fullPath.endsWith(".ts") || fullPath.endsWith(".tsx")) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("Protección de credenciales privadas y service_role", () => {
  it("impide importar el cliente admin o leer SUPABASE_SERVICE_ROLE_KEY en componentes cliente", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const files = collectSourceFiles(srcRoot);

    const forbiddenPatterns = [
      "SUPABASE_SERVICE_ROLE_KEY",
      "MP_ACCESS_TOKEN",
      "MP_CLIENT_SECRET",
      "MP_WEBHOOK_SECRET",
      "QR_SIGNING_SECRET",
      "@/lib/supabase/admin",
    ];

    for (const file of files) {
      const normalized = file.replace(/\\/g, "/");
      const content = readFileSync(file, "utf8");
      const isClientComponent = content.includes('"use client"') || content.includes("'use client'");
      const isBrowserSupabase = normalized.endsWith("/src/lib/supabase/client.ts");

      if (isClientComponent || isBrowserSupabase) {
        for (const pattern of forbiddenPatterns) {
          expect(content).not.toContain(pattern);
        }
      }
    }
  });

  it("bloquea en runtime la lectura de SUPABASE_SERVICE_ROLE_KEY si window está definido", () => {
    const originalWindow = (globalThis as { window?: unknown }).window;
    const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      (globalThis as { window?: unknown }).window = {};
      process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret-key-value";
      expect(() => getSupabaseServiceRoleKey()).toThrow(/VIOLACIÓN DE SEGURIDAD/);
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = originalWindow;
      }
      if (originalKey === undefined) {
        delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      } else {
        process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
      }
    }
  });

  it("garantiza que .env.example no contenga credenciales reales", () => {
    const envExample = readFileSync(
      path.resolve(process.cwd(), ".env.example"),
      "utf8",
    );
    expect(envExample).not.toMatch(/eyJhbGciOiJIUzI1NiIs/);
    expect(envExample).not.toMatch(/APP_USR-[0-9]+/);
  });
});
