
const BASE_URL = "https://feb-web.ru";
const INDEX_NAME = "pushkin";
const MAX_RESULTS = 25;
const MAX_FINAL_RESULTS = 30;

// Дополнительные символы Windows-1251
const CP1251_EXTRA = new Map([
  ["Ђ", 0x80], ["Ѓ", 0x81], ["‚", 0x82], ["ѓ", 0x83],
  ["„", 0x84], ["…", 0x85], ["†", 0x86], ["‡", 0x87],
  ["€", 0x88], ["‰", 0x89], ["Љ", 0x8A], ["‹", 0x8B],
  ["Њ", 0x8C], ["Ќ", 0x8D], ["Ћ", 0x8E], ["Џ", 0x8F],
  ["ђ", 0x90], ["‘", 0x91], ["’", 0x92], ["“", 0x93],
  ["”", 0x94], ["•", 0x95], ["–", 0x96], ["—", 0x97],
  ["™", 0x99], ["љ", 0x9A], ["›", 0x9B], ["њ", 0x9C],
  ["ќ", 0x9D], ["ћ", 0x9E], ["џ", 0x9F],
  [" ", 0xA0], ["Ў", 0xA1], ["ў", 0xA2], ["Ј", 0xA3],
  ["¤", 0xA4], ["Ґ", 0xA5], ["¦", 0xA6], ["§", 0xA7],
  ["Ё", 0xA8], ["©", 0xA9], ["Є", 0xAA], ["«", 0xAB],
  ["¬", 0xAC], ["­", 0xAD], ["®", 0xAE], ["Ї", 0xAF],
  ["°", 0xB0], ["±", 0xB1], ["І", 0xB2], ["і", 0xB3],
  ["ґ", 0xB4], ["µ", 0xB5], ["¶", 0xB6], ["·", 0xB7],
  ["ё", 0xB8], ["№", 0xB9], ["є", 0xBA], ["»", 0xBB],
  ["ј", 0xBC], ["Ѕ", 0xBD], ["ѕ", 0xBE], ["ї", 0xBF]
]);

function cp1251Byte(char) {
  const cp = char.codePointAt(0);

  if (cp <= 0x7F) {
    return cp;
  }

  if (cp >= 0x0410 && cp <= 0x044F) {
    return cp - 0x0350;
  }

  return CP1251_EXTRA.get(char) ?? null;
}

function encode1251(value) {
  return Array.from(String(value), char => {
    const byte = cp1251Byte(char);

    if (byte === null) {
      throw new Error(
        `Символ не поддерживается кодировкой Windows-1251: ${char}`
      );
    }

    const safe =
      (byte >= 48 && byte <= 57) ||
      (byte >= 65 && byte <= 90) ||
      (byte >= 97 && byte <= 122) ||
      "-_.~".includes(String.fromCharCode(byte));

    return safe
      ? String.fromCharCode(byte)
      : `%${byte.toString(16).padStart(2, "0").toUpperCase()}`;
  }).join("");
}

function decodeEntities(value) {
  return String(value ?? "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      return String.fromCodePoint(parseInt(hex, 16));
    })
    .replace(/&#(\d+);/gi, (_, num) => {
      return String.fromCodePoint(parseInt(num, 10));
    });
}

function stripHtml(value) {
  return decodeEntities(
    String(value ?? "")
      .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]*>/g, " ")
  ).replace(/\s+/g, " ").trim();
}

function normalize(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/c/g, "с")
    .replace(/[.\s,;:!?()[\]{}"'`«»—–-]/g, "");
}

function getAttribute(tag, name) {
  const regex = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    "i"
  );

  const match = String(tag).match(regex);

  if (!match) {
    return null;
  }

  return decodeEntities(match[1] ?? match[2] ?? match[3] ?? "");
}

function absoluteFebUrl(href) {
  if (!href) {
    return null;
  }

  try {
    const url = new URL(
      decodeEntities(href).replace(/&amp;/g, "&"),
      BASE_URL
    );

    if (
      url.protocol !== "https:" ||
      url.hostname !== "feb-web.ru"
    ) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

// Формирование запроса к старой поисковой системе ФЭБ
function buildSearchUrl(mode, value) {
  let lex = "";
  let aut = "";
  let tit = "";
  let text = "";
  let srchtp = "1";

  if (mode === "words") {
    lex = value;

    text =
      `((div#class="text" [${value}])` +
      ` | (div#class="footnotes" [${value}]))`;

    srchtp = "0";
  }

  if (mode === "title") {
    tit = value;
    text = `(#titles=${value})`;
  }

  if (mode === "author") {
    const quoted = `\`${value}\``;

    aut = quoted;
    text = `(#authors=${quoted})`;
  }

  const fields = [
    ["indexname", INDEX_NAME],
    ["febroot", "/feb/"],
    ["tree", "1"],
    ["srchtp", srchtp],
    ["text", text],
    ["lex", lex],
    ["aut", aut],
    ["tit", tit],
    ["dat", ""],
    ["srchzn", "0"],
    ["how", "authorx"],
    ["numdoc", String(MAX_RESULTS)]
  ];

  const query = fields
    .map(([key, val]) => {
      return `${key}=${encode1251(val)}`;
    })
    .join("&");

  return `${BASE_URL}/feb/querycgi/querycgi.asp?${query}`;
}

async function fetchFebHtml(url, allow300 = false) {
  const response = await fetch(url, {
    headers: {
      "Accept": "text/html",
      "User-Agent": "BookBot/1.0"
    },
    redirect: "follow"
  });

  if (
    !response.ok &&
    !(allow300 && response.status === 300)
  ) {
    throw new Error(`ФЭБ вернула HTTP ${response.status}`);
  }

  const bytes = await response.arrayBuffer();

  const html = new TextDecoder("windows-1251")
    .decode(bytes);

  return {
    status: response.status,
    html
  };
}

// Получение кандидатов из словаря авторов
async function findAuthorCandidates(query) {
  const prefix = query.trim();

  if (
    !/^[\p{L}-]{2,40}$/u.test(prefix)
  ) {
    return [];
  }

  const url =
    `${BASE_URL}/feb/common/values.asp` +
    `?book=${INDEX_NAME}` +
    `&atr=authors` +
    `&prefix=${encode1251(prefix)}` +
    `&numdoc=25`;

  const { html } = await fetchFebHtml(url, true);

  const tags = html.match(/<input\b[^>]*>/gi) ?? [];
  const values = [];

  for (const tag of tags) {
    if ((getAttribute(tag, "name") ?? "").toLowerCase() !== "authors") {
      continue;
    }

    const value = getAttribute(tag, "value");

    if (!value) {
      continue;
    }

    const firstName = value.trim().split(/\s+/)[0];

    if (normalize(firstName) !== normalize(prefix)) {
      continue;
    }

    if (value.includes("?")) {
      continue;
    }

    if (!values.some(item => normalize(item) === normalize(value))) {
      values.push(value);
    }
  }

  // Сначала варианты без латинских букв в русскоязычных фамилиях
  values.sort((a, b) => {
    return Number(/[A-Za-z]/.test(a)) -
      Number(/[A-Za-z]/.test(b));
  });

  return values.slice(0, 4);
}

// Извлечение записей из поисковой выдачи
function parseSearchResults(html) {
  const ol = html.match(
    /<ol\b[^>]*>([\s\S]*?)<\/ol>/i
  );

  if (!ol) {
    return [];
  }

  const blocks = [
    ...ol[1].matchAll(
      /<li\b[\s\S]*?(?=<li\b|$)/gi
    )
  ];

  const results = [];

  for (const match of blocks) {
    const block = match[0];

    const anchors = [
      ...block.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)
    ].map(item => item[0]);

    const descriptionAnchor = anchors.find(tag => {
      return /описание документа/i.test(
        getAttribute(tag, "title") ?? ""
      );
    }) ?? anchors[0];

    const textAnchor = anchors.find(tag => {
      return (getAttribute(tag, "class") ?? "")
        .toLowerCase()
        .includes("reslink");
    });

    if (!descriptionAnchor) {
      continue;
    }

    const descriptionInner =
      descriptionAnchor.match(
        /<a\b[^>]*>([\s\S]*?)<\/a>/i
      )?.[1] ?? "";

    const textInner =
      textAnchor?.match(
        /<a\b[^>]*>([\s\S]*?)<\/a>/i
      )?.[1] ?? "";

    const descriptionUrl = absoluteFebUrl(
      getAttribute(descriptionAnchor, "href")
    );

    const textUrl = absoluteFebUrl(
      getAttribute(textAnchor ?? "", "href")
    );

    if (!descriptionUrl) {
      continue;
    }

    const title = stripHtml(descriptionInner);

    results.push({
      title,
      descriptionUrl,
      textUrl,
      sourceUrl: descriptionUrl
    });
  }

  return results;
}

// Получение авторов и заглавий из карточки документа
async function fetchDocumentMetadata(record) {
  const { html } = await fetchFebHtml(record.descriptionUrl);

  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];

  const authors = [];
  const titles = [];

  let date = null;
  let description = null;

  for (const tag of metaTags) {
    const name = (
      getAttribute(tag, "name") ?? ""
    ).toLowerCase();

    const content = getAttribute(tag, "content");

    if (!content) {
      continue;
    }

    if (name === "author") {
      authors.push(content);
    }

    if (name === "title") {
      titles.push(content);
    }

    if (name === "date" && !date) {
      date = content;
    }

    if (name === "description" && !description) {
      description = content;
    }
  }

  return {
    authors: [...new Set(authors)],
    titles: [...new Set(titles)],
    date,
    description
  };
}

function classifyRecord(record, metadata, query) {
  const authors = metadata.authors ?? [];
  const titles = metadata.titles ?? [];

  const primaryAuthor = authors[0] ?? "";
  const primaryTitle = titles[0] ?? record.title;

  const normalizedQuery = normalize(query);

  const primaryAuthorMatch =
    normalizedQuery.length >= 3 &&
    normalize(primaryAuthor).includes(normalizedQuery);

  const primaryTitleMatch =
    normalizedQuery.length >= 3 &&
    (
      normalize(primaryTitle).includes(normalizedQuery) ||
      normalize(record.title).includes(normalizedQuery)
    );

  if (primaryAuthorMatch) {
    return {
      category: "works",
      categoryLabel: "Произведения автора"
    };
  }

  if (primaryTitleMatch) {
    return {
      category: "about",
      categoryLabel: "Материалы об авторе"
    };
  }

  return {
    category: "mentions",
    categoryLabel: "Упоминания автора"
  };
}

// Ограничение количества одновременных запросов
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (true) {
      const index = nextIndex++;

      if (index >= items.length) {
        return;
      }

      try {
        results[index] = await worker(items[index], index);
      } catch (error) {
        console.error("ФЭБ: ошибка обработки записи:", error);
        results[index] = null;
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => runWorker()
  );

  await Promise.all(workers);

  return results;
}

export const febSource = {
  id: "feb",
  name: "ФЭБ — ЭНИ «Пушкин»",
  enabled: true,

  async search(query) {
    const searchQuery = String(query ?? "")
      .trim()
      .replace(/\s+/g, " ");

    if (!searchQuery) {
      return [];
    }

    if (searchQuery.length > 120) {
      throw new Error("Поисковый запрос слишком длинный");
    }

    // Подготавливаем варианты поиска
    const jobs = [
      {
        mode: "title",
        value: searchQuery
      },
      {
        mode: "words",
        value: searchQuery
      }
    ];

    // Если запрос похож на фамилию, дополнительно ищем её в словаре
    if (/^[\p{L}-]{2,40}$/u.test(searchQuery)) {
      try {
        const authors = await findAuthorCandidates(searchQuery);

        for (const author of authors) {
          jobs.push({
            mode: "author",
            value: author
          });
        }
      } catch (error) {
        console.error("ФЭБ: словарь авторов недоступен:", error);
      }
    }

    // Выполняем поиск с ограничением параллельных запросов
    const pages = await mapLimit(jobs, 3, async job => {
      const url = buildSearchUrl(job.mode, job.value);
      const result = await fetchFebHtml(url);

      return {
        mode: job.mode,
        records: parseSearchResults(result.html)
      };
    });

    const uniqueRecords = new Map();

    for (const page of pages) {
      if (!page) {
        continue;
      }

      for (const record of page.records) {
        const key = record.descriptionUrl;

        if (!uniqueRecords.has(key)) {
          uniqueRecords.set(key, {
            ...record,
            matchedBy: [page.mode]
          });
        } else {
          const existing = uniqueRecords.get(key);

          if (!existing.matchedBy.includes(page.mode)) {
            existing.matchedBy.push(page.mode);
          }
        }
      }
    }

    const records = [
      ...uniqueRecords.values()
    ].slice(0, MAX_FINAL_RESULTS);

    // Получаем метаданные документов
    const enriched = await mapLimit(
      records,
      4,
      async record => {
        let metadata = {
          authors: [],
          titles: [],
          date: null,
          description: null
        };

        try {
          metadata = await fetchDocumentMetadata(record);
        } catch (error) {
          console.error(
            "ФЭБ: не удалось получить описание:",
            record.descriptionUrl,
            error
          );
        }

        const classification = classifyRecord(
          record,
          metadata,
          searchQuery
        );

        const authors = metadata.authors ?? [];
        const titles = metadata.titles ?? [];

        const year = Number(metadata.date) ||
          Number(record.title.match(/\b(?:1[5-9]\d{2}|20\d{2})\b/)?.[0]) ||
          null;

        return {
          externalId: record.descriptionUrl,
          title: titles[0] || record.title,
          author: authors[0] || "",
          authors,
          relatedTitles: titles.slice(1),
          year,
          description: metadata.description,

          sourceId: "feb",
          sourceName: "ФЭБ — ЭНИ «Пушкин»",
          sourceUrl: record.descriptionUrl,
          readUrl: record.textUrl || record.descriptionUrl,

          formats: record.textUrl
            ? [{ format: "HTML", url: record.textUrl }]
            : [],

          matchedBy: record.matchedBy,

          category: classification.category,
          categoryLabel: classification.categoryLabel,

          // В этой версии предоставляем ссылки для чтения.
          // Автоматическая передача файлов не выполняется.
          access: "online",
          rightsReviewRequired: true,
          downloadable: false
        };
      }
    );

    return enriched.filter(Boolean);
  }
};
