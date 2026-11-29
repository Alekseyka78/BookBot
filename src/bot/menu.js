export function getMainMenu(env) {
  if (!env.WEBAPP_URL) {
    throw new Error("WEBAPP_URL is not configured");
  }

  return {
    inline_keyboard: [
      [
        {
          text: "📚 Открыть BookBot",
          web_app: {
            url: env.WEBAPP_URL
          }
        }
      ],
      [
        {
          text: "💬 Обратная связь",
          callback_data: "feedback"
        }
      ],
      [
        {
          text: "❤️ Отблагодарить",
          url: "https://pay.cloudtips.ru/p/9cc32679"
        }
      ]
    ]
  };
}

export function getMainMenuText() {
  return [
    "📚 Добро пожаловать в BookBot!",
    "",
    "Ищите книги по названию, автору или ISBN.",
    "Выбирайте доступный формат и получайте файл прямо в Telegram.",
    "",
    "Нажмите кнопку ниже, чтобы открыть приложение."
  ].join("\n");
}
