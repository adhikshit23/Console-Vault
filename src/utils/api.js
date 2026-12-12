export async function request(path, data, signal) {
  let response, body;
  try {
    response = await fetch("/api/" + path, {
      cache: "no-store",
      signal,
      ...(data
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {}),
    });
    body = await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw Error("The store server is unavailable. Please try again.");
  }
  if (response.status === 401)
    window.dispatchEvent(new Event("session-expired"));
  if (!response.ok)
    throw Error(body.error || "Something went wrong. Please try again.");
  return body;
}
