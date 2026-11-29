// API privada para el bot de Discord alojado en Wispbyte.
// Configura BOT_API_KEY y SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY como secrets
// de Supabase Edge Functions. Nunca incluyas esos secretos en el frontend.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-bot-api-key",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const expected = Deno.env.get("BOT_API_KEY");
  const supplied = req.headers.get("x-bot-api-key");
  if (!expected || !supplied || supplied !== expected) return json({ error: "unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "server_not_configured" }, 500);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  try {
    const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));
    const action = new URL(req.url).searchParams.get("action") || body.action;

    // Lectura de datos básicos para comandos informativos del bot.
    if (req.method === "GET" && action === "organizations") {
      const { data, error } = await db.from("organizations").select("id,name,category,status").order("name");
      if (error) throw error;
      return json({ data });
    }
    if (req.method === "GET" && action === "announcements") {
      const { data, error } = await db.from("announcements").select("id,title,content,created_at").eq("enabled", true).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return json({ data });
    }

    // Eventos de auditoría del bot: no permite modificar inventarios ni permisos aún.
    if (req.method === "POST" && action === "audit") {
      const { actor_discord_id, event, details } = body;
      if (!event || typeof event !== "string") return json({ error: "event_required" }, 400);
      const { error } = await db.from("audit_logs").insert({
        action: event.slice(0, 100),
        target_type: "discord_bot",
        details: { actor_discord_id: String(actor_discord_id || ""), payload: details || {} }
      });
      if (error) throw error;
      return json({ ok: true }, 201);
    }
    return json({ error: "unknown_action" }, 404);
  } catch (error) {
    console.error(error);
    return json({ error: "internal_error" }, 500);
  }
});
