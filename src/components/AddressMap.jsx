import { useState, useEffect } from "react";
import { MapContainer, Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";
import "leaflet/dist/leaflet.css";

const icon = L.icon({
  iconUrl,
  iconRetinaUrl,
  shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
const start = [30.3752, 76.7821];
// Send the site's origin to OpenStreetMap without sharing the checkout URL.
const mapRequest = { referrerPolicy: "strict-origin", credentials: "omit" };

// A blocked tile can be a valid PNG containing a 403 message. Check its
// HTTP status before rendering it and keep the browser's normal HTTP cache.
const CheckedTiles = L.TileLayer.extend({
  createTile(coords, done) {
    const tile = document.createElement("img");
    tile.alt = "";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const cancel = ({ tile: removed }) => {
      if (removed === tile) controller.abort();
    };
    this.on("tileunload", cancel);
    const load = async () => {
      try {
        const response = await fetch(this.getTileUrl(coords), {
          ...mapRequest,
          signal: controller.signal,
        });
        if (!response.ok) throw Error("Map unavailable");
        const blob = await response.blob();
        if (blob.type !== "image/png") throw Error("Unexpected map format");
        const url = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        if (!tile.isConnected) return;
        tile.src = url;
        await tile.decode();
        if (tile.isConnected) done(null, tile);
      } catch (error) {
        if (tile.isConnected) done(error, tile);
      } finally {
        clearTimeout(timeout);
        this.off("tileunload", cancel);
      }
    };
    load();
    return tile;
  },
});

function StreetTiles({ onFailure }) {
  const map = useMap();
  useEffect(() => {
    const tiles = new CheckedTiles(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
        updateWhenIdle: true,
      },
    );
    tiles.once("tileerror", () => onFailure(true));
    tiles.addTo(map);
    return () => tiles.remove();
  }, [map, onFailure]);
  return null;
}

function Pin({ position, select }) {
  useMapEvents({ click: (e) => select(e.latlng) });
  return (
    <Marker
      position={position || start}
      icon={icon}
      draggable
      eventHandlers={{ dragend: (e) => select(e.target.getLatLng()) }}
    />
  );
}
export default function AddressMap({ onAddressSelect }) {
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(null);
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState(
    "Move the pin or choose a point on the map.",
  );
  useEffect(() => {
    if (!position || failed) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          format: "jsonv2",
          lat: position.lat,
          lon: position.lng,
        });
        const res = await fetch(
          "https://nominatim.openstreetmap.org/reverse?" + params,
          { ...mapRequest, signal: controller.signal },
        );
        const result = await res.json();
        if (!res.ok || !result.display_name) throw Error();
        if (!controller.signal.aborted) {
          setAddress(result.display_name);
          setMessage("Check the address before using it.");
        }
      } catch {
        if (!controller.signal.aborted)
          setMessage("Lookup unavailable. Type your address instead.");
      }
    }, 1050);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [position, failed]);
  if (failed)
    return (
      <div className="stack">
        <small role="status">
          The map couldn’t load. You can still type your address above.
        </small>
        <button type="button" onClick={() => setFailed(false)}>
          Retry map
        </button>
      </div>
    );
  return (
    <div className="stack">
      <MapContainer
        center={start}
        zoom={13}
        className="addressMap"
        scrollWheelZoom={false}
      >
        <StreetTiles onFailure={setFailed} />
        <Pin
          position={position}
          select={(p) => {
            setAddress("");
            setMessage("Looking up address…");
            setPosition(p);
          }}
        />
      </MapContainer>
      <small role="status">
        {message} {address}
      </small>
      {address && (
        <button type="button" onClick={() => onAddressSelect(address)}>
          Use this address
        </button>
      )}
    </div>
  );
}
