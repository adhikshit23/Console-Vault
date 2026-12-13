import { useState, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  ImagePlus,
  Link2,
  X,
  ImageOff,
} from "lucide-react";
import {
  photosOf,
  imageLink,
  maxPhotos,
  maxPhotoBytes,
  jpegPrefix,
} from "../utils/listingPhotos";
import "../styles/listingPhotos.css";

// Re-encode locally to cap transfer sizes and strip camera metadata.
async function compress(file) {
  if (file.size > 12 * 1024 * 1024)
    throw Error("Choose photos up to 12 MB each.");
  // Some mobile browsers supply an empty MIME type even for valid WebP files.
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...header);
  const type = signature.startsWith("\xff\xd8\xff")
    ? "image/jpeg"
    : signature.startsWith("\x89PNG\r\n\x1a\n")
      ? "image/png"
      : signature.startsWith("RIFF") && signature.slice(8) === "WEBP"
        ? "image/webp"
        : null;
  if (!type) throw Error("Choose a JPG, PNG or WebP photo.");
  try {
    const image = new Image();
    image.src = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file.slice(0, file.size, type));
    });
    await image.decode();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    for (const size of [1440, 1100, 850, 640, 480]) {
      const scale = Math.min(
        1,
        size / Math.max(image.naturalWidth, image.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL("image/jpeg", 0.82);
      if (
        jpeg.startsWith(jpegPrefix) &&
        jpeg.length <= jpegPrefix.length + (maxPhotoBytes * 4) / 3
      )
        return jpeg;
    }
    throw Error();
  } catch {
    throw Error("This photo could not be processed. Try a different image.");
  }
}

function Picture({ src, alt }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <ImageOff role="img" aria-label="Photo unavailable" />
  ) : (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
export function PhotoEditor({ images, onChange, disabled, busy, setBusy }) {
  const [url, setUrl] = useState("");
  const [showLink, toggle] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef(null);
  function update(next) {
    setError("");
    onChange(next);
  }
  async function upload(e) {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (!files.length) return;
    if (images.length + files.length > maxPhotos)
      return setError("Choose up to six photos in total.");
    setBusy(true);
    try {
      const next = new Set(images);
      for (const file of files) next.add(await compress(file));
      update([...next]);
      if (next.size === maxPhotos) setUrl("");
      if (next.size < images.length + files.length)
        setError("Duplicate photos skipped.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function addLink() {
    const value = url.trim();
    if (!imageLink(value))
      return setError("Enter an HTTPS image link without credentials.");
    if (images.includes(value))
      return setError("This image has already been added.");
    update([...images, value]);
    setUrl("");
  }
  return (
    <fieldset
      className="photoEditor"
      disabled={busy || disabled}
      aria-busy={busy}
    >
      <legend>Listing photos (optional)</legend>
      <div className="between">
        <small>
          {busy ? "Preparing photos..." : "JPG, PNG or WebP up to 12 MB each"}
        </small>
        <small>
          {images.length} / {maxPhotos}
        </small>
      </div>
      {!!images.length && (
        <div className="photoPreviews">
          {images.map((src, i) => (
            <div key={src} className="photoPreview">
              <button
                type="button"
                aria-label={
                  i ? "Use photo " + (i + 1) + " as cover" : "Cover photo"
                }
                aria-pressed={!i}
                onClick={() =>
                  update([src, ...images.filter((photo) => photo !== src)])
                }
              >
                <Picture src={src} alt={"Photo " + (i + 1)} />
                {!i && <span>Cover</span>}
              </button>
              <button
                type="button"
                className="removePhoto icon"
                aria-label={"Remove photo " + (i + 1)}
                onClick={() => update(images.filter((photo) => photo !== src))}
              >
                <X />
              </button>
            </div>
          ))}
        </div>
      )}
      {images.length > 1 && <small>Select a photo to make it the cover.</small>}
      {images.length < maxPhotos && (
        <>
          <input
            type="file"
            hidden
            multiple
            accept="image/jpeg,image/png,image/webp"
            ref={picker}
            aria-label="Choose listing photos"
            onChange={upload}
          />
          <div className="row">
            <button type="button" onClick={() => picker.current.click()}>
              <ImagePlus />
              Add photos
            </button>
            <button
              type="button"
              className="plain"
              aria-expanded={showLink}
              onClick={() => {
                toggle(!showLink);
                setUrl("");
                setError("");
              }}
            >
              <Link2 />
              {showLink ? "Close link" : "Add image link"}
            </button>
          </div>
          {showLink && (
            <div className="photoLink">
              <input
                aria-label="Image URL"
                placeholder="https://"
                type="url"
                maxLength={1500}
                value={url}
                pattern="^$"
                title="Select Add to include this image link, or clear it."
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLink();
                  }
                }}
              />
              <button type="button" onClick={addLink}>
                Add
              </button>
            </div>
          )}
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </fieldset>
  );
}

export function ListingGallery({ item }) {
  const photos = photosOf(item);
  const name = item.name || item.consoleName;
  const [index, setIndex] = useState(0);
  const track = useRef(null);
  const multiple = photos.length > 1;
  function move(diff) {
    const el = track.current;
    const next = (index + diff + photos.length) % photos.length;
    el.scrollTo({
      left: next * el.clientWidth,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  if (!photos.length)
    return (
      <div className="photo">
        <Gamepad2 size={64} aria-label="No photos" />
      </div>
    );
  return (
    <div
      className={"photo listingGallery" + (multiple ? " multiple" : "")}
      role="group"
      aria-label={name + " photos"}
    >
      <div
        className="photoTrack"
        ref={track}
        tabIndex={multiple ? 0 : undefined}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientWidth)
            setIndex(
              Math.max(
                0,
                Math.min(
                  photos.length - 1,
                  Math.round(el.scrollLeft / el.clientWidth),
                ),
              ),
            );
        }}
        onKeyDown={(e) => {
          if (multiple && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            move(e.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        {photos.map((src, i) => (
          <div className="photoSlide" key={src}>
            <Picture
              src={src}
              alt={name + " " + (i + 1) + " of " + photos.length}
            />
          </div>
        ))}
      </div>
      {multiple && (
        <>
          <button
            className="icon galleryArrow previous"
            type="button"
            aria-label="Previous photo"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="icon galleryArrow next"
            type="button"
            aria-label="Next photo"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
          <span className="photoCount" aria-live="polite" aria-atomic="true">
            {index + 1} / {photos.length}
          </span>
        </>
      )}
    </div>
  );
}
