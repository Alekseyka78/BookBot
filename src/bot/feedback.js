import {
  isOwner,
  getOwner,
  saveEvent
} from "../lib/db.js";

import {
  sendMessage,
  sendPhoto,
  answerCallback
} from "../lib/telegram.js";

// Начало обратной связи или начало ответа владельца
export async function handleFeedbackCallback(callback, env) {
  const userId = callback.from.id;
  const data = callback.data ?? "";

  if (data === "feedback") {
    await env.DB.prepare(`
      INSERT INTO feedback_sessions (telegram_id)
      VALUES (?)
      ON CONFLICT(telegram_id) DO UPDATE SET
        started_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
    `).bind(userId).run();

    await answerCallback(
      env,
      callback.id,
      "Обратная связь"
    );

    await sendMessage(
      env,
      callback.message.chat.id,
      "Напишите ваше сообщение. Можно также прикрепить фотографию."
    );

    return;
  }

  if (data.startsWith("feedback_reply:")) {
    if (!(await isOwner(env.DB, userId))) {
      await answerCallback(
        env,
        callback.id,
        "Недостаточно прав",
        true
      );
      return;
    }

    const feedbackId = Number(data.split(":")[1]);

    if (!Number.isSafeInteger(feedbackId) || feedbackId <= 0) {
      await answerCallback(env, callback.id, "Некорректное обращение", true);
      return;
    }

    const feedback = await env.DB.prepare(`
      SELECT id, telegram_id, status
      FROM feedback
      WHERE id = ?
    `).bind(feedbackId).first();

    if (!feedback || feedback.status === "answered") {
      await answerCallback(
        env,
        callback.id,
        "Обращение не найдено или уже закрыто",
        true
      );
      return;
    }

    await env.DB.prepare(`
      INSERT INTO feedback_admin_sessions (
        telegram_id,
        feedback_id
      )
      VALUES (?, ?)
      ON CONFLICT(telegram_id) DO UPDATE SET
        feedback_id = excluded.feedback_id,
        started_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
    `).bind(userId, feedbackId).run();

    await answerCallback(env, callback.id, "Режим ответа");

    await sendMessage(
      env,
      callback.message.chat.id,
      `Введите ответ на обращение №${feedbackId}.`
    );
  }
}

// Обработка сообщений пользователей и ответов владельца
export async function handleFeedbackMessage(message, env) {
  const userId = message.from?.id;

  if (!userId) return false;

  // Сначала проверяем, ожидается ли ответ владельца
  if (await isOwner(env.DB, userId)) {
    const adminSession = await env.DB.prepare(`
      SELECT feedback_id
      FROM feedback_admin_sessions
      WHERE telegram_id = ?
    `).bind(userId).first();

    if (adminSession) {
      const reply = message.text;

      if (!reply?.trim()) {
        await sendMessage(
          env,
          message.chat.id,
          "Пожалуйста, отправьте ответ текстовым сообщением."
        );
        return true;
      }

      const feedbackId = adminSession.feedback_id;

      const feedback = await env.DB.prepare(`
        SELECT telegram_id
        FROM feedback
        WHERE id = ?
      `).bind(feedbackId).first();

      if (!feedback) {
        await env.DB.prepare(`
          DELETE FROM feedback_admin_sessions
          WHERE telegram_id = ?
        `).bind(userId).run();

        await sendMessage(
          env,
          message.chat.id,
          "Обращение не найдено."
        );
        return true;
      }

      await env.DB.prepare(`
        UPDATE feedback
        SET admin_reply = ?,
            status = 'answered',
            replied_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE id = ?
      `).bind(reply.trim(), feedbackId).run();

      await sendMessage(
        env,
        feedback.telegram_id,
        `💬 Ответ на ваше обращение №${feedbackId}:\n\n${reply.trim()}`
      );

      await env.DB.prepare(`
        DELETE FROM feedback_admin_sessions
        WHERE telegram_id = ?
      `).bind(userId).run();

      await sendMessage(
        env,
        message.chat.id,
        "Ответ отправлен пользователю."
      );

      return true;
    }
  }

  // Проверяем, ожидается ли сообщение пользователя
  const session = await env.DB.prepare(`
    SELECT telegram_id
    FROM feedback_sessions
    WHERE telegram_id = ?
  `).bind(userId).first();

  if (!session) return false;

  const text = message.text ?? message.caption ?? null;
  const photo = message.photo?.at(-1) ?? null;

  if (!text?.trim() && !photo) {
    await sendMessage(
      env,
      message.chat.id,
      "Отправьте текстовое сообщение или фотографию."
    );
    return true;
  }

  const result = await env.DB.prepare(`
    INSERT INTO feedback (
      telegram_id,
      message,
      file_id,
      file_type
    )
    VALUES (?, ?, ?, ?)
  `).bind(
    userId,
    text?.trim() || null,
    photo?.file_id ?? null,
    photo ? "photo" : null
  ).run();

  const feedbackId = result.meta.last_row_id;
  const ownerId = await getOwner(env.DB);

  await env.DB.prepare(`
    DELETE FROM feedback_sessions
    WHERE telegram_id = ?
  `).bind(userId).run();

  if (ownerId !== null) {
    const username = message.from.username
      ? `@${message.from.username}`
      : "не указан";

    await sendMessage(
      env,
      ownerId,
      [
        `💬 Новое обращение №${feedbackId}`,
        "",
        `Пользователь: ${message.from.first_name ?? ""}`,
        `Username: ${username}`,
        `Telegram ID: ${userId}`,
        "",
        text?.trim() || "Фотография без текста"
      ].join("\n"),
      {
        reply_markup: {
          inline_keyboard: [[
            {
              text: "↩️ Ответить",
              callback_data: `feedback_reply:${feedbackId}`
            }
          ]]
        }
      }
    );

    if (photo) {
      await sendPhoto(env, ownerId, photo.file_id);
    }
  }

  await sendMessage(
    env,
    message.chat.id,
    "Спасибо! Ваше обращение принято."
  );

  return true;
}
