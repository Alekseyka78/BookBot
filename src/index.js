import { handleUpdate } from "./bot/handlers.js";
import { verifyWebhookSecret } from "./lib/security.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return Response.json({
        ok: true,
        service: "BookBot",
        status: "running"
      });
    }

    if (request.method === "POST" && url.pathname === "/telegram") {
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
        return Response.json({ ok: false }, { status: 500 });
      }
    }

    return new Response("Not Found", { status: 404 });
  }
};
