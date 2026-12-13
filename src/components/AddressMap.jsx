import { useState, useEffect, useRef } from "react";
import { LocateFixed } from "lucide-react";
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
  const map = useMapEvents({ click: (e) => select(e.latlng) });
  useEffect(() => {
    if (position?.automatic) map.setView(position, 16, { animate: false });
  }, [map, position]);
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
  const [locating, setLocating] = useState(false);
  const request = useRef(0);
  const [position, setPosition] = useState(null);
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState("");
  // getCurrentPosition cannot be cancelled. Ignore late replies after a
  // manual selection or after closing the map.
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );

  function select({ lat, lng }, automatic = false) {
    request.current++;
    setLocating(automatic);
    setAddress("");
    setMessage("Looking up address…");
    setPosition({ lat, lng, automatic });
  }

  function locate() {
    const id = ++request.current;
    setPosition(null);
    setAddress("");
    setLocating(true);
    setMessage("Finding your location…");
    function unavailable(error) {
      if (request.current !== id) return;
      setLocating(false);
      const reason =
        error?.code === 1
          ? "Location access is off."
          : error?.code === 3
            ? "Location request timed out."
            : "Couldn’t find your location.";
      setMessage(reason + " Try again or type your address.");
    }
    try {
      if (!navigator.geolocation) return unavailable();
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (request.current === id)
            select({ lat: coords.latitude, lng: coords.longitude }, true);
        },
        unavailable,
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      );
    } catch {
      unavailable();
    }
  }

  useEffect(() => {
    if (!position) return;
    const controller = new AbortController();
    const id = request.current;
    let timeout;
    const timer = setTimeout(async () => {
      timeout = setTimeout(() => controller.abort(), 10000);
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
        if (request.current !== id) return;
        if (position.automatic) {
          onAddressSelect(result.display_name);
        } else {
          setAddress(result.display_name);
          setMessage("Check the address before using it.");
        }
      } catch {
        if (request.current === id) {
          setLocating(false);
          setMessage("Lookup unavailable. Try again or type your address.");
        }
      } finally {
        clearTimeout(timeout);
      }
    }, 1050);
    return () => {
      clearTimeout(timer);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [position, onAddressSelect]);
  return (
    <div className="stack">
      <button type="button" onClick={locate} disabled={locating}>
        <LocateFixed aria-hidden="true" />
        Use my current location
      </button>
      <small role="status">
        {message || (!failed && "Move the pin or choose a point on the map.")}{" "}
        {address}
      </small>
      {failed ? (
        <>
          <small role="status">
            The map couldn’t load. You can still type your address above.
          </small>
          <button type="button" onClick={() => setFailed(false)}>
            Retry map
          </button>
        </>
      ) : (
        <MapContainer
          center={position || start}
          zoom={13}
          className="addressMap"
          scrollWheelZoom={false}
        >
          <StreetTiles onFailure={setFailed} />
          <Pin position={position} select={select} />
        </MapContainer>
      )}
      {address && (
        <button type="button" onClick={() => onAddressSelect(address)}>
          Use this address
        </button>
      )}
    </div>
  );
}
