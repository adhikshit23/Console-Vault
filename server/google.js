import { readFileSync } from "node:fs";
import { accountDestination } from "../src/utils/accountDestination.js";
import {
  cookie,
  readCookie,
  digest,
  token,
  requireThat,
  clean,
} from "./security.js";
import { validEmail } from "../src/utils/validators.js";

// The downloaded web-client file is optional and stays outside the public
// directory. Environment variables take precedence and must be supplied together.
function localClient() {
  try {
    return JSON.parse(
      readFileSync(
        new URL("../.data/google-client.json", import.meta.url),
        "utf8",
      ),
    ).web;
  } catch (err) {
    if (err.code !== "ENOENT")
      console.warn("Check the Google web client file in .data.");
  }
}
const fileClient = localClient();
function client() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  if (GOOGLE_CLIENT_ID || GOOGLE_CLIENT_SECRET)
    return { client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET };
  return fileClient;
}
export function enabled() {
  const config = client();
  return [config?.client_id, config?.client_secret].every(
    (value) => typeof value === "string" && value.trim().length > 0,
  );
}

export function googleFlow(req, url, secure) {
  const callback = url.pathname === "/api/google/callback";
  const [state, verifier, mode, saved] = readCookie(
    req,
    "cv_oauth",
    secure,
  ).split(".");
  const source = callback ? mode : url.searchParams.get("mode");
  const page = source === "signup" ? "signup" : "login";
  const destination = accountDestination(
    callback
      ? Buffer.from(saved || "", "base64url").toString("utf8")
      : url.searchParams.get("returnTo"),
  );
  return {
    page,
    destination,
    state,
    verifier,
    failure(error) {
      const params = new URLSearchParams({ error });
      if (destination !== "/account") params.set("returnTo", destination);
      return "/" + page + "?" + params;
    },
  };
}

export async function google(
  req,
  res,
  url,
  secure,
  flow = googleFlow(req, url, secure),
) {
  requireThat(enabled(), "Google sign-in is unavailable.", 404);
  const { client_id, client_secret } = client();
  const redirect_uri = url.origin + "/api/google/callback";
  if (url.pathname === "/api/google") {
    const verifier = token(),
      state = token();
    res.setHeader(
      "Set-Cookie",
      cookie(
        "cv_oauth",
        [
          state,
          verifier,
          flow.page,
          Buffer.from(flow.destination).toString("base64url"),
        ].join("."),
        600,
        secure,
      ),
    );
    const params = new URLSearchParams({
      client_id,
      redirect_uri,
      response_type: "code",
      scope: "openid email profile",
      prompt: "select_account",
      state,
      code_challenge: digest(verifier),
      code_challenge_method: "S256",
    });
    res
      .writeHead(302, {
        Location: "https://accounts.google.com/o/oauth2/v2/auth?" + params,
      })
      .end();
    return;
  }
  const { state, verifier: code_verifier } = flow;
  res.setHeader("Set-Cookie", cookie("cv_oauth", "", 0, secure));
  const code = url.searchParams.get("code");
  requireThat(
    code_verifier && state && state === url.searchParams.get("state"),
    "Sign-in expired.",
  );
  if (url.searchParams.get("error") === "access_denied") {
    res.writeHead(303, { Location: flow.failure("cancelled") }).end();
    return;
  }
  requireThat(code && !url.searchParams.has("error"), "Google sign-in failed.");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      code,
      client_id,
      client_secret,
      redirect_uri,
      grant_type: "authorization_code",
      code_verifier,
    }),
  });
  requireThat(response.ok, "Google sign-in failed.");
  const { access_token } = await response.json();
  requireThat(
    typeof access_token === "string" && access_token,
    "Google sign-in failed.",
  );
  const profile = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: { Authorization: "Bearer " + access_token },
      signal: AbortSignal.timeout(10000),
    },
  );
  requireThat(profile.ok, "Google sign-in failed.");
  const { sub, email, email_verified, name } = await profile.json();
  requireThat(
    typeof sub === "string" &&
      sub.length > 0 &&
      sub.length <= 255 &&
      email_verified === true &&
      validEmail(email),
    "Use a verified Google email.",
  );
  return {
    sub,
    email: email.toLowerCase(),
    name: clean(name || email.split("@")[0], "name", 80),
  };
}
