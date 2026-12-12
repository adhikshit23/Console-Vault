import {
  cookie,
  readCookie,
  digest,
  token,
  requireThat,
  clean,
} from "./security.js";
import { validEmail } from "../src/utils/validators.js";

export const enabled = () =>
  Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export async function google(req, res, url, secure) {
  requireThat(enabled(), "Google sign-in is unavailable.", 404);
  const client_id = process.env.GOOGLE_CLIENT_ID;
  const redirect_uri = url.origin + "/api/google/callback";
  if (url.pathname === "/api/google") {
    const verifier = token(),
      state = token();
    res.setHeader(
      "Set-Cookie",
      cookie("cv_oauth", state + "." + verifier, 600, secure),
    );
    const params = new URLSearchParams({
      client_id,
      redirect_uri,
      response_type: "code",
      scope: "openid email profile",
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
  const [state, code_verifier] = readCookie(req, "cv_oauth", secure).split(".");
  res.setHeader("Set-Cookie", cookie("cv_oauth", "", 0, secure));
  const code = url.searchParams.get("code");
  requireThat(
    code && code_verifier && state && state === url.searchParams.get("state"),
    "Sign-in expired.",
  );
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      code,
      client_id,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri,
      grant_type: "authorization_code",
      code_verifier,
    }),
  });
  requireThat(response.ok, "Google sign-in failed.");
  const { access_token } = await response.json();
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
    sub && email_verified === true && validEmail(email),
    "Use a verified Google email.",
  );
  return {
    sub,
    email: email.toLowerCase(),
    name: clean(name || email.split("@")[0], "name", 80),
  };
}
