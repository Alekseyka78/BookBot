export async function checkRateLimit(
  db,
  telegramId,
  action,
  limit,
  windowSeconds
) {
  const now = Math.floor(Date.now() / 1000);

  const windowStart =
    Math.floor(now / windowSeconds) * windowSeconds;

  const result = await db.prepare(`
    INSERT INTO rate_limits (
      telegram_id,
      action,
      window_start,
      request_count
    )
    VALUES (?, ?, ?, 1)

    ON CONFLICT (
      telegram_id,
      action,
      window_start
    )
    DO UPDATE SET
      request_count = request_count + 1

    RETURNING request_count
  `).bind(
    telegramId,
    action,
    windowStart
  ).first();

  return (result?.request_count ?? limit + 1) <= limit;
}
