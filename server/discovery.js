import { pages, itemPages } from "../src/data/routes.js";
export function discovery(path, base) {
  if (path === "/robots.txt")
    return [
      "text/plain",
      "User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: " +
        base +
        "/sitemap.xml\n",
    ];
  if (path === "/sitemap.xml")
    return [
      "application/xml",
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        [...Object.keys(pages), ...itemPages.keys()]
          .map((slug) => "<url><loc>" + base + "/" + slug + "</loc></url>")
          .join("") +
        "</urlset>",
    ];
}
