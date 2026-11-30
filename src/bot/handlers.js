
import {
  registerUser,
  ensureUserExists,
  saveEvent,
  initializeOwner
} from "../lib/db.js";

import {
  sendMessage
} from "../lib/telegram.js";

import {
  getMainMenu,
  getMainMenuText
} from "./menu.js";

import {
  checkRateLimit
} from "../lib/rate-limit.js";

import {
  handleFeedbackCallback,
  handleFeedbackMessage
} from "./feedback.js";

export async function handleUpdate(update, env) {
  // Обработка нажатий на inline-кнопки
  if (update?.callback_query) {
    await handleFeedbackCallback(
      update.callback_query,
      env
    );
    return;
  }

  if (!update?.message) return;

  const message = update.message;
  const user = message.from;

  if (!user?.id) return;

  const text = message.text ?? "";

  // Команда запуска
  if (text.startsWith("/start")) {
    const eventKey = `telegram:update:${update.update_id}`;
    
    await ensureUserExists(env.DB, user);

    const isNewEvent = await saveEvent(
      env.DB,
      eventKey,
      user.id,
      "start"
    );

    if (!isNewEvent) return;

    const allowed = await checkRateLimit(
      env.DB,
      user.id,
      "start",
      10,
      60
    );

    if (!allowed) {
      await sendMessage(
        env,
        message.chat.id,
        "Слишком много запросов. Попробуйте через минуту."
      );
      return;
    }

    await registerUser(env.DB, user);

    const ownerInitialized = await initializeOwner(
      env.DB,
      user.id,
      env.INITIAL_OWNER_ID
    );

    let responseText = getMainMenuText();

    if (ownerInitialized) {
      responseText += "\n\n👑 Вы назначены владельцем BookBot.";
    }

    const options = {
  reply_markup: getMainMenu(env)
};

    await sendMessage(
      env,
      message.chat.id,
      responseText,
      options
    );

    return;
  }

  // Обработка обратной связи и ответов владельца
  const handled = await handleFeedbackMessage(
    message,
    env
  );

  if (handled) return;
}
