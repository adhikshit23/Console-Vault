import { useState, useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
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
  const [position, setPosition] = useState(null);
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState(
    "Move the pin or choose a point on the map.",
  );
  useEffect(() => {
    if (!position) return;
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
          { signal: controller.signal },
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
  }, [position]);
  return (
    <div className="stack">
      <MapContainer
        center={start}
        zoom={13}
        className="addressMap"
        scrollWheelZoom={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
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
