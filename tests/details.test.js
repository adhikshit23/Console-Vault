import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { discovery } from "../server/discovery.js";
import { meta } from "../src/data/routes.js";
import { productPath, groupFor } from "../src/utils/product.js";
import catalog from "../src/data/catalog.js";
import { details } from "../src/data/details.js";
import { samples } from "../src/data/market.js";
import { seeds } from "../src/data/rentals.js";

test("catalog details match the current inventory", () => {
  assert.deepEqual(
    Object.keys(details).sort(),
    catalog.map((p) => p.id).sort(),
  );
  for (const product of catalog) {
    const [summary, ...rows] = details[product.id];
    assert.ok(summary.trim() && groupFor(product));
    assert.equal(rows.length, 3);
    assert.equal(meta(productPath(product)).image, product.image);
  }
});

test("all built-in listings have discoverable URLs and local listings stay private to the browser", () => {
  const origin = "https://example.test";
  const [, sitemap] = discovery("/sitemap.xml", origin);
  for (const [path, name] of [
    ...catalog.map((p) => [productPath(p), p.title]),
    ...seeds.map((p) => ["/rentals/" + p.id, p.consoleName]),
    ...samples.map((p) => ["/sell/" + p.id, p.name]),
  ]) {
    const page = meta(path);
    assert.ok(page.found && page.index && page.title.includes(name));
    assert.ok(sitemap.includes("<loc>" + origin + path + "</loc>"));
  }
  for (const prefix of ["/rentals/", "/sell/"]) {
    const path = prefix + randomUUID();
    assert.ok(meta(path).found);
    assert.equal(meta(path).index, false);
    assert.ok(!sitemap.includes(path));
    assert.ok(!meta(prefix + "missing").found);
  }
  assert.ok(!meta("/product/missing").found);
});
