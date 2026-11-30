const API = "https://api.telegram.org";

async function telegramRequest(env, method, payload) {
  if (!env.BOT_TOKEN) {
    throw new Error("BOT_TOKEN is not configured");
  }

  const response = await fetch(
    `${API}/bot${env.BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    }
  );

  const data = await response.json();

  if (!response.ok || !data.ok) {
    throw new Error(
      `Telegram API error: ${data.description ?? response.status}`
    );
  }

  return data.result;
}

export async function sendMessage(
  env,
  chatId,
  text,
  options = {}
) {
  return telegramRequest(env, "sendMessage", {
    chat_id: chatId,
    text,
    ...options
  });
}

export async function sendPhoto(
  env,
  chatId,
  photo,
  options = {}
) {
  return telegramRequest(env, "sendPhoto", {
    chat_id: chatId,
    photo,
    ...options
  });
}

export async function sendDocument(
  env,
  chatId,
  document,
  options = {}
) {
  return telegramRequest(env, "sendDocument", {
    chat_id: chatId,
    document,
    ...options
  });
}

export async function editMessage(
  env,
  chatId,
  messageId,
  text,
  options = {}
) {
  return telegramRequest(env, "editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    ...options
  });
}

export async function answerCallback(
  env,
  callbackQueryId,
  text = "",
  showAlert = false
) {
  return telegramRequest(env, "answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert
  });
}

export async function setWebhook(env, url) {
  return telegramRequest(env, "setWebhook", {
    url,
    secret_token: env.WEBHOOK_SECRET,
    allowed_updates: [
      "message",
      "callback_query"
    ]
  });
}

export async function getWebhookInfo(env) {
  return telegramRequest(env, "getWebhookInfo", {});
}
