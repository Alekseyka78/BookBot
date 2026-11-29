export async function checkRateLimit(
  db,
  telegramId,
  action,
  limit,
  windowSeconds
) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - windowSeconds;

  const result = await db.prepare(`
    SELECT COUNT(*) AS total
    FROM events
    WHERE telegram_id = ?
      AND event_type = ?
      AND created_at >= datetime(?, 'unixepoch')
  `).bind(
    telegramId,
    action,
    windowStart
  ).first();

  return (result?.total ?? 0) < limit;
}
