/** Locked files. No public address: only portfolio-site can call this. */
export default {
  fetch: (request: Request, env: { ASSETS: Fetcher }) => env.ASSETS.fetch(request),
};
