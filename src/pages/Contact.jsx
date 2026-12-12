import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, MapPin, Phone } from "lucide-react";
import { useUI } from "../context/UIContext";
import { request } from "../utils/api";
import Field from "../components/Field";

export default function Contact() {
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [ticket, setTicket] = useState("");
  const { showMessage } = useUI();
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setPending(true);
    setError("");
    setTicket("");
    try {
      const result = await request(
        "contact",
        Object.fromEntries(new FormData(form)),
      );
      setTicket(result.id.slice(0, 8));
      form.reset();
      showMessage("Message received.");
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="section pair alignStart">
      <section className="glass panel stack">
        <h1>Contact us</h1>
        <p>
          Ask about an order, rental or listing. Include the reference if you
          have one. Leave out passwords and payment details.
        </p>
        <a className="row" href="mailto:consolevault@gmail.com">
          <Mail /> consolevault@gmail.com
        </a>
        <a className="row" href="tel:+918065912775">
          <Phone /> +91 80659 12775
        </a>
        <a
          className="row"
          href="https://www.google.com/maps/search/?api=1&query=Chitkara+University"
        >
          <MapPin /> Chitkara University
        </a>
        <Link to="/faq">Frequently asked questions</Link>
      </section>
      <form className="glass panel stack" onSubmit={submit}>
        <Field name="name" autoComplete="name" label="Name" maxLength={80} />
        <Field
          name="email"
          autoComplete="email"
          label="Email address"
          type="email"
          maxLength={254}
        />
        <Field
          name="message"
          label="Message"
          type="textarea"
          minLength={5}
          maxLength={2500}
        />
        {error && <p role="alert">{error}</p>}
        {ticket && (
          <p role="status">
            Saved to the support inbox. Your reference is {ticket}.
          </p>
        )}
        <button className="primary" disabled={pending}>
          {pending ? "Sending…" : "Send message"}
        </button>
      </form>
    </div>
  );
}
