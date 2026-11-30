
function safeEqual(a, b) {
  const encoder = new TextEncoder();
  const x = encoder.encode(String(a));
  const y = encoder.encode(String(b));

  let diff = x.length ^ y.length;
  const length = Math.max(x.length, y.length);

  for (let i = 0; i < length; i++) {
    diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  }

  return diff === 0;
}

// Проверка доступа к первоначальной настройке
export function verifySetupSecret(request, env) {
  const expected = env.SETUP_SECRET;

  if (!expected) return false;

  const received = request.headers.get(
    "X-BookBot-Setup-Secret"
  );

  if (!received) return false;

  return safeEqual(received, expected);
}
// Проверка подлинности webhook Telegram
export function verifyWebhookSecret(request, env) {
  const expected = env.WEBHOOK_SECRET;

  if (!expected) return false;

  const received = request.headers.get(
    "X-Telegram-Bot-Api-Secret-Token"
  );

  if (!received) return false;

  return safeEqual(received, expected);
}

// Проверка адреса внешнего источника
export function validateSourceUrl(value, env) {
  let url;

  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;

  const hostname = url.hostname.toLowerCase();

  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    return false;
  }

  // Не разрешаем IP-адреса вместо доменных имён
  if (
    hostname.startsWith("[") ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)
  ) {
    return false;
  }

  const allowed = (env.SOURCE_HOSTS ?? "")
    .split(",")
    .map(host => host.trim().toLowerCase())
    .filter(Boolean);

  if (!allowed.includes(hostname)) return false;

  return true;
}

// Ограничение допустимого размера файла
export function validateFileSize(size, maxBytes) {
  return (
    Number.isSafeInteger(size) &&
    size > 0 &&
    size <= maxBytes
  );
}

// Разрешённые форматы книг
export const ALLOWED_BOOK_FORMATS = Object.freeze([
  "EPUB",
  "PDF",
  "FB2",
  "MOBI",
  "TXT",
  "DJVU"
]);

export function validateBookFormat(format) {
  return ALLOWED_BOOK_FORMATS.includes(
    String(format).trim().toUpperCase()
  );
}
