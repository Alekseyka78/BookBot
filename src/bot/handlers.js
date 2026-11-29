import {
  registerUser,
  saveEvent
} from "../lib/db.js";

import {
  sendMessage
} from "../lib/telegram.js";

import {
  getMainMenu,
  getMainMenuText
} from "./menu.js";

export async function handleUpdate(update, env) {
  if (!update?.message) return;

  const message = update.message;
  const user = message.from;

  if (!user?.id) return;

  const text = message.text ?? "";

  if (text.startsWith("/start")) {
    const eventKey = `telegram:update:${update.update_id}`;

    // Защита от повторной обработки одного обновления Telegram
    const isNewEvent = await saveEvent(
      env.DB,
      eventKey,
      user.id,
      "start"
    );

    if (!isNewEvent) return;

    await registerUser(env.DB, user);

    await sendMessage(
      env,
      message.chat.id,
      getMainMenuText(),
      {
        reply_markup: getMainMenu(env)
      }
    );
  }
}
