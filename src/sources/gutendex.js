
const API_URL = "https://gutendex.com/books/";

const SUPPORTED_FORMATS = {
  "application/epub+zip": "EPUB",
  "application/pdf": "PDF",
  "application/x-mobipocket-ebook": "MOBI",
  "text/plain": "TXT"
};

function getAvailableFormats(sourceFormats) {
  const entries = Object.entries(sourceFormats ?? {});

  // Для TXT предпочитаем UTF-8
  entries.sort(([a], [b]) => {
    return Number(b.toLowerCase().includes("utf-8")) -
      Number(a.toLowerCase().includes("utf-8"));
  });

  const result = [];
  const usedFormats = new Set();

  for (const [mime, downloadUrl] of entries) {
    const normalizedMime = mime.split(";")[0]
      .trim()
      .toLowerCase();

    const format = SUPPORTED_FORMATS[normalizedMime];

    if (!format || usedFormats.has(format)) {
      continue;
    }

    try {
      const url = new URL(downloadUrl);

      if (
        url.protocol !== "https:" ||
        !["gutenberg.org", "www.gutenberg.org"].includes(
          url.hostname.toLowerCase()
        )
      ) {
        continue;
      }
    } catch {
      continue;
    }

    result.push({
      format,
      mimeType: normalizedMime,
      downloadUrl
    });

    usedFormats.add(format);
  }

  return result;
}

export const gutendexSource = {
  id: "gutendex",
  name: "Project Gutenberg",
  enabled: true,

  async search(query) {
    const searchQuery = String(query ?? "").trim();

    if (!searchQuery) {
      return [];
    }

    if (searchQuery.length > 200) {
      throw new Error("Search query is too long");
    }

    const url = new URL(API_URL);
    url.searchParams.set("search", searchQuery);
    url.searchParams.set("sort", "popular");

        const response = await fetch(url.toString(), {
      headers: {
        "Accept": "application/json"
      },
      redirect: "manual"
    });

    if (response.status >= 300 && response.status < 400) {
      throw new Error("Gutendex returned an unexpected redirect");
    }

        if (!response.ok) {
      const errorBody = await response.text();

      throw new Error(JSON.stringify({
        status: response.status,
        body: errorBody.slice(0, 1000),
        server: response.headers.get("Server"),
        retryAfter: response.headers.get("Retry-After"),
        ray: response.headers.get("CF-Ray")
      }));
    }

    const data = await response.json();

    if (!Array.isArray(data.results)) {
      throw new Error("Invalid Gutendex response");
    }

    return data.results
      // Не включаем аудиокниги
      .filter(book => book.media_type === "Text")

      // Исключаем записи с неизвестным или ограниченным статусом
      .filter(book => book.copyright === false)

      .map(book => {
        const authors = (book.authors ?? []).map(author => ({
          name: author.name ?? "",
          birthYear: author.birth_year ?? null,
          deathYear: author.death_year ?? null
        }));

        return {
          externalId: String(book.id),
          title: book.title ?? "Без названия",
          author: authors
            .map(author => author.name)
            .filter(Boolean)
            .join("; "),
          authors,
          isbn: null,
          language: (book.languages ?? []).join(","),
          description: null,
          sourceUrl: `https://www.gutenberg.org/ebooks/${book.id}`,
          downloadCount: book.download_count ?? 0,

          // Статус Project Gutenberg для США.
          // Для распространения в других странах
          // необходима отдельная проверка прав.
          license: "public-domain-us; local-law-review-required",
          rightsReviewRequired: true,

          formats: getAvailableFormats(book.formats)
        };
      })
      .filter(book => book.formats.length > 0)
      .slice(0, 20);
  }
};
