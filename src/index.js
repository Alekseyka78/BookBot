
import { handleUpdate } from "./bot/handlers.js";
import {
  setWebhook,
  getWebhookInfo
} from "./lib/telegram.js";
import {
  verifyWebhookSecret,
  verifySetupSecret
} from "./lib/security.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Проверка Worker и подключения D1
    if (request.method === "GET" && url.pathname === "/") {
      let database = "connected";

      try {
        await env.DB.prepare("SELECT 1 AS test").first();
      } catch (error) {
        console.error("D1 connection error:", error);
        database = "error";
      }

      return Response.json({
        ok: database === "connected",
        service: "BookBot",
        status: "running",
        database
      });
    }

    // Первоначальная установка Telegram webhook
    if (
      request.method === "POST" &&
      url.pathname === "/setup/set-webhook"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      if (!env.WEBHOOK_URL) {
        return Response.json({
          ok: false,
          error: "WEBHOOK_URL is not configured"
        }, { status: 500 });
      }

      try {
        const result = await setWebhook(env, env.WEBHOOK_URL);

        return Response.json({
          ok: true,
          webhook_installed: result
        });
      } catch (error) {
        console.error("Webhook setup error:", error);

        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }

    // Временная диагностика webhook
    if (
      request.method === "GET" &&
      url.pathname === "/setup/webhook-info"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      try {
        const info = await getWebhookInfo(env);
        return Response.json({ ok: true, webhook: info });
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }

    // Приём обновлений Telegram
    if (
      request.method === "POST" &&
      url.pathname === "/telegram"
    ) {
      if (!verifyWebhookSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      let update;

      try {
        update = await request.json();
      } catch {
        return new Response("Bad Request", { status: 400 });
      }

      try {
        await handleUpdate(update, env);
        return Response.json({ ok: true });
            } catch (error) {
        console.error("Telegram update error:", error);

        return Response.json({
          ok: false,
          error: String(error?.message ?? error),
          stack: String(error?.stack ?? "")
        }, { status: 500 });
      }
    }

    return new Response("Not Found", { status: 404 });
  }
};
