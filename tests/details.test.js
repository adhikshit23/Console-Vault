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

test("built-in listings have discoverable URLs and personal listings stay out of the sitemap", () => {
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

test("DOB limits use the Indian calendar day and accept real leap days", async () => {
  const { birthDateBounds, validBirthDate } =
    await import("../src/utils/validators.js");
  const now = new Date("2024-02-28T19:00:00Z");
  assert.deepEqual(birthDateBounds(now), {
    min: "1898-03-01",
    max: "2011-02-28",
  });
  for (const dob of ["1898-03-01", "2000-02-29", "2011-02-28"])
    assert.ok(validBirthDate(dob, now));
  for (const dob of [
    "1898-02-28",
    "1900-02-29",
    "2011-03-01",
    "2023-02-29",
    "2000-2-9",
  ])
    assert.equal(validBirthDate(dob, now), false);
});

test("13th birthday begins at midnight in India", async () => {
  const { validBirthDate } = await import("../src/utils/validators.js");
  assert.equal(
    validBirthDate("2013-12-13", new Date("2026-12-12T18:29:59Z")),
    false,
  );
  assert.equal(
    validBirthDate("2013-12-13", new Date("2026-12-12T18:30:00Z")),
    true,
  );
  assert.equal(
    validBirthDate("2012-02-29", new Date("2025-02-28T12:00:00Z")),
    false,
  );
  assert.equal(
    validBirthDate("2012-02-29", new Date("2025-03-01T00:00:00Z")),
    true,
  );
});
