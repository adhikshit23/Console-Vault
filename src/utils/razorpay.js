let loading;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      const timeout = setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timeout);
        loading = null;
        script.remove();
        reject(Error("Razorpay didn’t load. Check your connection and retry."));
      }
      script.onerror = fail;
      script.onload = () => {
        if (!window.Razorpay) return fail();
        clearTimeout(timeout);
        resolve();
      };
      document.head.append(script);
    });
  }
  return loading;
}

export async function openTestCheckout({
  key,
  amount,
  currency,
  orderId,
  proof,
}) {
  if (!key?.startsWith("rzp_test_") || currency !== "INR")
    throw Error("Only Razorpay Test Mode is supported.");
  await loadCheckout();
  return new Promise((resolve, reject) => {
    const widget = new window.Razorpay({
      key,
      amount,
      currency,
      order_id: orderId,
      name: "ConsoleVault",
      description: "Test payment · No real charge",
      theme: { color: "#265bd4" },
      handler: ({
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      }) =>
        resolve({
          orderId,
          proof,
          razorpay_order_id,
          razorpay_payment_id,
          razorpay_signature,
        }),
      modal: {
        ondismiss: () =>
          reject(Error("Payment cancelled. Your cart is unchanged.")),
      },
      retry: { enabled: false },
    });
    widget.on("payment.failed", () => {
      reject(Error("Test payment failed. Review your order to try again."));
      widget.close();
    });
    widget.open();
  });
}
