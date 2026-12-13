// Used by both the SPA and the OAuth callback. Only protected store pages are
// valid return targets. Never redirect directly to a client-supplied URL.
export function accountDestination(value) {
  if (typeof value !== "string" || value.length > 512) return "/account";
  const [page] = value.split("?");
  if (
    ![
      "/account",
      "/checkout",
      "/settings",
      "/orders",
      "/history",
      "/order-confirmation",
    ].includes(page)
  )
    return "/account";
  const query = new URLSearchParams(value.slice(page.length + 1));
  if (page === "/history" && query.has("tab"))
    return page + "?tab=" + encodeURIComponent(query.get("tab"));
  if (page === "/order-confirmation" && query.has("id"))
    return page + "?id=" + encodeURIComponent(query.get("id"));
  return page;
}
