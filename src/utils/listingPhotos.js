export const maxPhotos = 6;
export const maxPhotoBytes = 180000;
export const jpegPrefix = "data:image/jpeg;base64,";
export const storedPrefix = "/api/photo?id=";
export function imageLink(value) {
  if (
    typeof value !== "string" ||
    value.length > 1500 ||
    !/^https:\/\//i.test(value)
  )
    return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
export function photosOf(item) {
  return item.images ?? (item.image ? [item.image] : []);
}
export function validGuestPhotos(item) {
  const photos = photosOf(item);
  return (
    Array.isArray(photos) &&
    photos.length <= maxPhotos &&
    photos.every(
      (value) =>
        imageLink(value) ||
        (typeof value === "string" &&
          value.startsWith(jpegPrefix + "/9j/") &&
          value.length <= jpegPrefix.length + (maxPhotoBytes * 4) / 3),
    )
  );
}
