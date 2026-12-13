import { createHostedHandler } from "../server/hosting.js";

// All store endpoints share one MySQL pool per warm function instance.
export default createHostedHandler();
