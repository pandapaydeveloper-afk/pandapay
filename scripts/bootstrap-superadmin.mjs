/**
 * Script privado de aprovisionamiento inicial (Bootstrap) del único Superadministrador.
 * Nunca se expone en rutas públicas ni en el navegador.
 *
 * Uso (desde terminal local segura con .env.local completo):
 *   node scripts/bootstrap-superadmin.mjs <email> <password> "<Nombre Completo>"
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadLocalEnv() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

async function main() {
  loadLocalEnv();

  const [, , emailArg, passwordArg, fullNameArg] = process.argv;
  if (!emailArg || !passwordArg) {
    console.error(
      'Uso: node scripts/bootstrap-superadmin.mjs <email> <password> "<Nombre>"',
    );
    process.exit(1);
  }

  if (passwordArg.length < 10) {
    console.error("La contraseña del Superadmin debe tener al menos 10 caracteres.");
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local",
    );
    process.exit(1);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Verificar si ya existe el único Superadmin permitido por índice único parcial
  const { data: existingSuperadmin, error: checkErr } = await admin
    .from("profiles")
    .select("id, email")
    .eq("global_role", "superadmin")
    .maybeSingle();

  if (checkErr) {
    console.error("Error consultando profiles:", checkErr.message);
    process.exit(1);
  }

  if (existingSuperadmin) {
    console.error(
      `Ya existe una cuenta Superadmin (${existingSuperadmin.email ?? existingSuperadmin.id}). No se permite crear una segunda cuenta.`,
    );
    process.exit(1);
  }

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: emailArg.trim().toLowerCase(),
    password: passwordArg,
    email_confirm: true,
    user_metadata: {
      full_name: fullNameArg?.trim() || "Superadmin PandaPay",
    },
  });

  if (createErr || !created.user) {
    console.error("Error creando usuario en Auth:", createErr?.message);
    process.exit(1);
  }

  const { error: promoteErr } = await admin
    .from("profiles")
    .update({
      global_role: "superadmin",
      full_name: fullNameArg?.trim() || "Superadmin PandaPay",
      is_active: true,
    })
    .eq("id", created.user.id);

  if (promoteErr) {
    console.error("Error promoviendo perfil a superadmin:", promoteErr.message);
    await admin.auth.admin.deleteUser(created.user.id);
    process.exit(1);
  }

  await admin.from("audit_logs").insert({
    venue_id: null,
    actor_profile_id: created.user.id,
    actor_role: "superadmin",
    action: "superadmin_bootstrapped",
    entity_type: "profiles",
    entity_id: created.user.id,
    after_data: { email: created.user.email },
  });

  console.log(
    `Superadmin creado correctamente (${created.user.email}). Configurá MFA (2FA) al ingresar en /superadmin/login.`,
  );
}

main();
