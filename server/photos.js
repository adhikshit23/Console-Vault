import { randomUUID } from "node:crypto";
import { requireThat } from "./security.js";
import {
  imageLink,
  photosOf,
  maxPhotos,
  maxPhotoBytes,
  jpegPrefix,
  storedPrefix,
} from "../src/utils/listingPhotos.js";

const source = (row) => row.url || storedPrefix + row.id;
export async function withPhotos(db, user, items) {
  if (!items.length) return;
  const rows = await db.all(
    "SELECT id,listing_id,url FROM listing_photos WHERE user_id=? ORDER BY slot",
    user,
  );
  const galleries = new Map();
  for (const row of rows) {
    if (!galleries.has(row.listing_id)) galleries.set(row.listing_id, []);
    galleries.get(row.listing_id).push(source(row));
  }
  for (const item of items)
    item.images = galleries.get(item.id) ?? photosOf(item);
}

function decode(value) {
  const data = value.slice(jpegPrefix.length);
  requireThat(
    data.length <= (maxPhotoBytes * 4) / 3 &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(data),
    "Invalid photo size or format.",
  );
  const jpeg = Buffer.from(data, "base64");
  requireThat(
    jpeg.length >= 4 &&
      jpeg.readUIntBE(0, 3) === 0xffd8ff &&
      jpeg.readUInt16BE(jpeg.length - 2) === 0xffd9,
    "Choose a valid JPEG photo.",
  );
  return jpeg;
}

export async function savePhotos(tx, user, id, action, item) {
  const old =
    action === "created"
      ? []
      : await tx.all(
          "SELECT id,url FROM listing_photos WHERE user_id=? AND listing_id=? ORDER BY slot FOR UPDATE",
          user,
          id,
        );
  if (action === "sold") return old.map(source);
  const photos = action === "deleted" ? [] : photosOf(item);
  requireThat(
    Array.isArray(photos) &&
      photos.length <= maxPhotos &&
      new Set(photos).size === photos.length,
    "Choose up to six different photos.",
  );
  const keep = new Map(old.map((row) => [source(row), row.id]));
  const images = [];
  for (const [slot, value] of photos.entries()) {
    requireThat(typeof value === "string", "Invalid photo.");
    if (keep.has(value)) {
      const photoId = keep.get(value);
      await tx.run(
        "UPDATE listing_photos SET slot=? WHERE id=? AND user_id=?",
        slot,
        photoId,
        user,
      );
      keep.delete(value);
      images.push(value);
    } else {
      const photoId = randomUUID();
      const jpeg = value.startsWith(jpegPrefix) ? decode(value) : null;
      requireThat(
        jpeg || imageLink(value),
        "Use an HTTPS image link without credentials or upload a photo.",
      );
      await tx.run(
        "INSERT INTO listing_photos (id,user_id,listing_id,slot,url,jpeg) VALUES(?,?,?,?,?,?)",
        photoId,
        user,
        id,
        slot,
        jpeg ? null : value,
        jpeg,
      );
      images.push(jpeg ? storedPrefix + photoId : value);
    }
  }
  for (const photoId of keep.values())
    await tx.run(
      "DELETE FROM listing_photos WHERE id=? AND user_id=?",
      photoId,
      user,
    );
  return images;
}
