// Bang resolver from exsesx/helium-new-tab (MIT, (c) 2026 Oleh Vanin)
// https://github.com/exsesx/helium-new-tab/blob/main/src/lib/bangs.js
const flags = { openBasePath: 1, encodeQuery: 4, spaceToPlus: 8 };
const defaultFormat = flags.openBasePath | flags.encodeQuery | flags.spaceToPlus;

export function createBangResolver(catalog) {
  const bangs = new Map();

  for (const entry of catalog) {
    for (const trigger of entry.ts) {
      if (!bangs.has(trigger.toLowerCase())) {
        bangs.set(trigger.toLowerCase(), entry);
      }
    }
  }

  return function resolveBang(text) {
    const match = /(?:^|\s)!(\S+)/u.exec(text);
    const entry = match && bangs.get(match[1].toLowerCase());

    if (!entry) {
      return null;
    }

    const query = [
      text.slice(0, match.index).trim(),
      text.slice(match.index + match[0].length).trim(),
    ]
      .filter(Boolean)
      .join(" ");

    try {
      const template = new URL(entry.u);
      const dynamicHost = template.hostname.toLowerCase().includes("{searchterms}");

      if (dynamicHost && !query) {
        return null;
      }

      const format = entry.f ?? defaultFormat;
      let terms = format & flags.encodeQuery ? encodeURIComponent(query) : query;

      if (format & flags.spaceToPlus) {
        terms = terms.replaceAll(format & flags.encodeQuery ? "%20" : " ", "+");
      }

      const url =
        !query && format & flags.openBasePath
          ? new URL("/", template)
          : new URL(entry.u.replaceAll("{searchTerms}", () => terms));

      if (
        !["https:", "http:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.hostname.startsWith(".") ||
        url.hostname.includes("..") ||
        (dynamicHost &&
          !url.hostname
            .split(".")
            .every((label) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label)))
      ) {
        return null;
      }

      return {
        url: url.href,
        service: entry.s,
        // Query-derived hostnames never get an icon while the user is still typing.
        siteOrigin: dynamicHost ? "" : template.origin,
      };
    } catch {
      // Some bangs put the query in a hostname, where spaces are invalid.
    }

    return null;
  };
}
