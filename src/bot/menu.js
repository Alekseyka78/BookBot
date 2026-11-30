
export function getMainMenu(env) {
  const keyboard = [];

  if (env.WEBAPP_URL) {
    keyboard.push([
      {
        text: "📚 Открыть BookBot",
        web_app: {
          url: env.WEBAPP_URL
        }
      }
    ]);
  }

  keyboard.push([
    {
      text: "💬 Обратная связь",
      callback_data: "feedback"
    }
  ]);

  keyboard.push([
    {
      text: "❤️ Отблагодарить",
      url: "https://pay.cloudtips.ru/p/9cc32679"
    }
  ]);

  return {
    inline_keyboard: keyboard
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
