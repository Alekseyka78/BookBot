const sources = new Map();

export function registerSource(source) {
  if (!source || typeof source !== "object") {
    throw new Error("Invalid source");
  }

  if (
    typeof source.id !== "string" ||
    !source.id.trim()
  ) {
    throw new Error("Source ID is required");
  }

  if (
    typeof source.name !== "string" ||
    !source.name.trim()
  ) {
    throw new Error("Source name is required");
  }

  if (typeof source.search !== "function") {
    throw new Error("Source search function is required");
  }

  if (sources.has(source.id)) {
    throw new Error(`Source already registered: ${source.id}`);
  }

  sources.set(source.id, Object.freeze(source));
}

export function getSources() {
  return [...sources.values()];
}

export function getSource(sourceId) {
  return sources.get(sourceId) ?? null;
}

export async function searchAllSources(query) {
  const results = await Promise.allSettled(
    getSources()
      .filter(source => source.enabled !== false)
      .map(source => source.search(query))
  );

  return results.flatMap((result, index) => {
    if (result.status !== "fulfilled") {
      return [];
    }

    const source = getSources().filter(
      item => item.enabled !== false
    )[index];

    return result.value.map(book => ({
      ...book,
      sourceId: source.id,
      sourceName: source.name
    }));
  });
}
