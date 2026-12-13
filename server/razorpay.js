import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { requireThat } from "./security.js";

const unavailable = "Razorpay Test Mode is unavailable. Try again later.";
const invalid =
  "Couldn’t verify this test payment. Review your cart and try again.";
function matches(value, expected) {
  return (
    typeof value === "string" &&
    /^[a-f0-9]{64}$/.test(value) &&
    timingSafeEqual(Buffer.from(value, "hex"), expected)
  );
}

export function testGateway(env = process.env, send = fetch) {
  const key = env.RAZORPAY_KEY_ID?.trim();
  const secret = env.RAZORPAY_KEY_SECRET?.trim();
  if (!/^rzp_test_[a-zA-Z0-9]+$/.test(key) || !secret) return null;

  async function api(path, body) {
    try {
      const response = await send("https://api.razorpay.com/v1/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          authorization:
            "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
          "content-type": "application/json",
        },
        body: body && JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) return await response.json();
    } catch {
      // Do not expose gateway errors or credentials to the client.
    }
    requireThat(false, unavailable, 502);
  }
  const sign = (input) => createHmac("sha256", secret).update(input).digest();
  // A signed reference lets different Vercel instances verify the original
  // Razorpay order and cart without holding a database lock during payment.
  const proof = (user, revision, amount, orderId) =>
    sign(JSON.stringify(["cv-test-v1", key, user, revision, amount, orderId]));

  return {
    async start(user, revision, total) {
      const amount = total * 100;
      requireThat(
        Number.isSafeInteger(amount) && amount >= 100,
        "Invalid payment amount.",
      );
      const order = await api("orders", {
        amount,
        currency: "INR",
        receipt: randomUUID(),
      });
      requireThat(
        /^order_[A-Za-z0-9]+$/.test(order?.id) &&
          order.amount === amount &&
          order.currency === "INR",
        unavailable,
        502,
      );
      return {
        key,
        amount,
        currency: "INR",
        orderId: order.id,
        proof: proof(user, revision, amount, order.id).toString("hex"),
      };
    },
    async verify(user, data) {
      const { revision, expectedTotal, payment } = data;
      const amount = expectedTotal * 100;
      const {
        orderId,
        razorpay_payment_id: id,
        razorpay_order_id,
        razorpay_signature,
      } = payment || {};
      requireThat(
        Number.isSafeInteger(revision) &&
          Number.isSafeInteger(expectedTotal) &&
          typeof orderId === "string" &&
          /^order_[A-Za-z0-9]+$/.test(orderId) &&
          typeof id === "string" &&
          /^pay_[A-Za-z0-9]{1,36}$/.test(id) &&
          orderId === razorpay_order_id &&
          matches(payment.proof, proof(user, revision, amount, orderId)) &&
          matches(razorpay_signature, sign(orderId + "|" + id)),
        invalid,
      );
      for (let attempt = 0; attempt < 3; attempt++) {
        const result = await api("payments/" + id);
        requireThat(
          result?.id === id &&
            result.order_id === orderId &&
            result.currency === "INR" &&
            result.amount === amount,
          invalid,
        );
        if (
          result.status === "captured" &&
          result.captured &&
          !result.amount_refunded
        )
          return id;
        if (result.status !== "authorized" || attempt === 2) break;
        await wait(750);
      }
      requireThat(
        false,
        "Razorpay hasn’t confirmed this test payment. Your cart is unchanged.",
        422,
      );
    },
  };
}
