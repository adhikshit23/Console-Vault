export async function request(path, data, signal) {
  let response, body;
  try {
    response = await fetch("/api/" + path, {
      cache: "no-store",
      signal,
      ...(data
        ? {
            method: "POST",
            keepalive: path === "cart",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {}),
    });
    if (response.headers.get("content-type")?.includes("application/json"))
      body = await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw Error("The store server is unavailable. Please try again.");
  }
  if (!body || typeof body !== "object")
    throw Error(
      "The store API didn’t respond with data. Please contact the site owner.",
    );
  if (response.status === 401)
    window.dispatchEvent(new Event("session-expired"));
  if (!response.ok)
    throw Object.assign(
      Error(body.error || "Something went wrong. Please try again."),
      { status: response.status },
    );
  return body;
}
