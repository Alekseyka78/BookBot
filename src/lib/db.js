
export async function getOwner(db) {
  const result = await db.prepare(
    "SELECT owner_telegram_id FROM bot_settings WHERE id = 1"
  ).first();

  return result?.owner_telegram_id ?? null;
}

export async function isOwner(db, telegramId) {
  const ownerId = await getOwner(db);

  return ownerId !== null &&
    String(ownerId) === String(telegramId);
}

// Предварительное создание пользователя для внешних ключей
export async function ensureUserExists(db, user) {
  await db.prepare(`
    INSERT OR IGNORE INTO users (
      telegram_id,
      username,
      first_name,
      last_name,
      launch_count
    )
    VALUES (?, ?, ?, ?, 0)
  `).bind(
    user.id,
    user.username ?? null,
    user.first_name ?? null,
    user.last_name ?? null
  ).run();
}
// Первичная регистрация владельца
export async function initializeOwner(db, telegramId, initialOwnerId) {
  if (!initialOwnerId) return false;

  if (String(telegramId) !== String(initialOwnerId).trim()) {
    return false;
  }

  const result = await db.prepare(`
    UPDATE bot_settings
    SET owner_telegram_id = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id = 1
      AND owner_telegram_id IS NULL
  `).bind(telegramId).run();

  return result.meta?.changes === 1;
}

export async function registerUser(db, user) {
  await db.prepare(`
    INSERT INTO users (
      telegram_id,
      username,
      first_name,
      last_name,
      launch_count
    )
    VALUES (?, ?, ?, ?, 1)
    ON CONFLICT(telegram_id) DO UPDATE SET
      username = excluded.username,
      first_name = excluded.first_name,
      last_name = excluded.last_name,
      last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
      launch_count = users.launch_count + 1
  `).bind(
    user.id,
    user.username ?? null,
    user.first_name ?? null,
    user.last_name ?? null
  ).run();
}

export async function saveSearch(db, telegramId, query, count) {
  await db.prepare(`
    INSERT INTO searches (
      telegram_id,
      query,
      results_count
    )
    VALUES (?, ?, ?)
  `).bind(telegramId, query, count).run();
}

export async function saveEvent(
  db,
  eventKey,
  telegramId,
  eventType,
  metadata = null
) {
  const result = await db.prepare(`
    INSERT OR IGNORE INTO events (
      event_key,
      telegram_id,
      event_type,
      metadata_json
    )
    VALUES (?, ?, ?, ?)
  `).bind(
    eventKey,
    telegramId,
    eventType,
    metadata ? JSON.stringify(metadata) : null
  ).run();

  return result.meta?.changes === 1;
}
