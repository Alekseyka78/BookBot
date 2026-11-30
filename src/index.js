import { handleUpdate } from "./bot/handlers.js";
import {
  setWebhook,
  getWebhookInfo,
  sendMessage
} from "./lib/telegram.js";
import {
  verifyWebhookSecret,
  verifySetupSecret
} from "./lib/security.js";
import { getOwner } from "./lib/db.js";
import { getMainMenu, getMainMenuText } from "./bot/menu.js";
import { getSource } from "./sources/registry.js";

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

    // Проверка состояния webhook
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

    // Временная проверка отправки сообщения и клавиатуры
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-message"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      try {
        const ownerId = await getOwner(env.DB);

        if (ownerId === null) {
          return Response.json({
            ok: false,
            error: "Owner is not initialized"
          }, { status: 409 });
        }

        const result = await sendMessage(
          env,
          ownerId,
          getMainMenuText(),
          {
            reply_markup: getMainMenu(env)
          }
        );

        return Response.json({
          ok: true,
          message_id: result.message_id
        });
      } catch (error) {
        console.error("Test message error:", error);

        return Response.json({
          ok: false,
          error: String(error?.message ?? error),
          stack: String(error?.stack ?? "")
        }, { status: 500 });
      }
    }

        // Временная проверка поиска Gutendex
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-search"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      let payload;

      try {
        payload = await request.json();
      } catch {
        return new Response("Bad Request", { status: 400 });
      }

      const query = typeof payload?.query === "string"
        ? payload.query.trim()
        : "";

      if (!query || query.length > 200) {
        return Response.json({
          ok: false,
          error: "Invalid search query"
        }, { status: 400 });
      }

      const source = getSource("gutendex");

      if (!source) {
        return Response.json({
          ok: false,
          error: "Gutendex source is not registered"
        }, { status: 500 });
      }

      try {
        const books = await source.search(query);

        return Response.json({
          ok: true,
          source: source.name,
          query,
          count: books.length,
          results: books.slice(0, 10).map(book => ({
            title: book.title,
            author: book.author,
            language: book.language,
            formats: book.formats.map(file => file.format),
            sourceUrl: book.sourceUrl,
            rightsReviewRequired: book.rightsReviewRequired
          }))
        });
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }
        // Проверка доступа к файлу Project Gutenberg
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-gutenberg-file"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      try {
        const response = await fetch(
          "https://www.gutenberg.org/files/5316/5316-pdf.pdf",
          {
            headers: {
              "Range": "bytes=0-0"
            },
            redirect: "manual"
          }
        );

        const result = {
          ok: response.ok,
          status: response.status,
          server: response.headers.get("Server"),
          ray: response.headers.get("CF-Ray"),
          location: response.headers.get("Location")
        };

        await response.body?.cancel();

        return Response.json(result);
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }
        // Диагностика доступа к поиску ФЭБ
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-feb-page"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      try {
        const response = await fetch(
          "https://feb-web.ru/feb/common/frames/srchdocleftnext.asp?esi=pushkin",
          {
            headers: {
              "Accept": "text/html",
              "User-Agent": "Mozilla/5.0 BookBot"
            },
            redirect: "manual"
          }
        );

        const body = await response.text();

        return Response.json({
          ok: response.ok,
          status: response.status,
          server: response.headers.get("Server"),
          contentType: response.headers.get("Content-Type"),
          location: response.headers.get("Location"),
          preview: body.slice(0, 1000)
        });
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }
        // Тест настоящего поиска ФЭБ
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-feb-search"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      try {
        function encode1251(value) {
          const bytes = [];

          for (const char of value) {
            const cp = char.codePointAt(0);
            let byte;

            if (cp <= 0x7F) byte = cp;
            else if (cp >= 0x0410 && cp <= 0x042F) {
              byte = cp - 0x0350;
            } else if (cp >= 0x0430 && cp <= 0x044F) {
              byte = cp - 0x0350;
            } else if (cp === 0x0401) byte = 0xA8;
            else if (cp === 0x0451) byte = 0xB8;
            else throw new Error("Unsupported Windows-1251 character");

            bytes.push(byte);
          }

          return bytes.map(byte => {
            const safe =
              (byte >= 48 && byte <= 57) ||
              (byte >= 65 && byte <= 90) ||
              (byte >= 97 && byte <= 122) ||
              "-_.~".includes(String.fromCharCode(byte));

            return safe
              ? String.fromCharCode(byte)
              : "%" + byte.toString(16).padStart(2, "0").toUpperCase();
          }).join("");
        }

        const selectedAuthor = "`Пушкин А. С.`";
const author = encode1251(selectedAuthor);
const text = encode1251("(#authors=" + selectedAuthor + ")");
        const target =
          "https://feb-web.ru/feb/querycgi/querycgi.asp" +
          "?indexname=pushkin" +
          "&febroot=%2Ffeb%2F" +
          "&tree=1" +
          "&srchtp=1" +
          "&text=" + text +
          "&lex=" +
          "&aut=" + author +
          "&tit=" +
          "&dat=" +
          "&srchzn=0" +
          "&how=authorx" +
          "&numdoc=25";

        const response = await fetch(target, {
          headers: {
            "Accept": "text/html",
            "User-Agent": "Mozilla/5.0 BookBot",
            "Referer": "https://feb-web.ru/"
          },
          redirect: "manual"
        });

        const bytes = await response.arrayBuffer();
const body = new TextDecoder("windows-1251").decode(bytes);

        return Response.json({
          ok: response.ok,
          status: response.status,
          contentType: response.headers.get("Content-Type"),
          location: response.headers.get("Location"),
          bodyLength: body.length,
          preview: body.slice(0, 12000)
        });
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }
        // Получение словаря авторов ФЭБ
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-feb-authors"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      try {
        const target = new URL(
          "https://feb-web.ru/feb/common/values.asp"
        );

        target.searchParams.set("book", "pushkin");
        target.searchParams.set("atr", "authors");
        target.search = "?book=pushkin&atr=authors&prefix=%CF%F3%F8%EA%E8%ED&numdoc=25";
        target.searchParams.set("numdoc", "25");

        const response = await fetch(target.toString(), {
          headers: {
            "Accept": "text/html",
            "User-Agent": "Mozilla/5.0 BookBot",
            "Referer": "https://feb-web.ru/"
          },
          redirect: "manual"
        });

        const bytes = await response.arrayBuffer();
const previewBytes = new Uint8Array(bytes).slice(0, 6000);

const previewBase64 = btoa(
  Array.from(
    previewBytes,
    byte => String.fromCharCode(byte)
  ).join("")
);

        return Response.json({
          ok: response.ok,
          status: response.status,
          bodyLength: bytes.byteLength,
previewBase64
        });
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }
        // Проверка описания документа ФЭБ
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-feb-record"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      try {
        const response = await fetch(
          "https://feb-web.ru/feb/pushkin/critics/izvan/iza-250-.htm?cmd=1&dscr=1",
          {
            headers: {
              "Accept": "text/html",
              "User-Agent": "Mozilla/5.0 BookBot"
            },
            redirect: "manual"
          }
        );

        const bytes = new Uint8Array(
          await response.arrayBuffer()
        );

        const preview = bytes.slice(0, 12000);

        const previewBase64 = btoa(
          Array.from(
            preview,
            byte => String.fromCharCode(byte)
          ).join("")
        );

        return Response.json({
          ok: response.ok,
          status: response.status,
          contentType: response.headers.get("Content-Type"),
          bodyLength: bytes.length,
          previewBase64
        });
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }
        // Проверка получения полного текста ФЭБ
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-feb-text"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      try {
        const response = await fetch(
          "https://feb-web.ru/feb/pushkin/critics/izvan/iza-250-.htm?cmd=2",
          {
            headers: {
              "Accept": "text/html",
              "User-Agent": "Mozilla/5.0 BookBot"
            },
            redirect: "follow"
          }
        );

        const bytes = new Uint8Array(
          await response.arrayBuffer()
        );

        const previewBase64 = btoa(
          Array.from(
            bytes.slice(0, 12000),
            byte => String.fromCharCode(byte)
          ).join("")
        );

        return Response.json({
          ok: response.ok,
          status: response.status,
          contentType: response.headers.get("Content-Type"),
          bodyLength: bytes.length,
          previewBase64
        });
      } catch (error) {
        return Response.json({
          ok: false,
          error: String(error?.message ?? error)
        }, { status: 500 });
      }
    }
        // Тест полноценного модуля ФЭБ
    if (
      request.method === "POST" &&
      url.pathname === "/setup/test-feb-module"
    ) {
      if (!verifySetupSecret(request, env)) {
        return new Response("Unauthorized", { status: 401 });
      }

      let payload;

      try {
        payload = await request.json();
      } catch {
        return new Response("Bad Request", { status: 400 });
      }

      const query = typeof payload?.query === "string"
        ? payload.query.trim()
        : "Пушкин";

      if (!query || query.length > 120) {
        return Response.json({
          ok: false,
          error: "Invalid search query"
        }, { status: 400 });
      }

      try {
        const source = getSource("feb");

        if (!source) {
          throw new Error("FEB source is not registered");
        }

        const books = await source.search(query);

        return Response.json({
          ok: true,
          source: source.name,
          query,
          count: books.length,
          results: books.slice(0, 10).map(book => ({
            title: book.title,
            author: book.author,
            authors: book.authors,
            year: book.year,
            category: book.category,
            categoryLabel: book.categoryLabel,
            sourceUrl: book.sourceUrl,
            readUrl: book.readUrl,
            downloadable: book.downloadable,
            matchedBy: book.matchedBy
          }))
        });
      } catch (error) {
        console.error("FEB module test error:", error);

        return Response.json({
          ok: false,
          error: String(error?.message ?? error),
          stack: String(error?.stack ?? "")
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
