export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Keep the existing NEXUS API and SEO endpoints on the live D1-backed Worker.
    if (
      url.pathname.startsWith("/api/") ||
      url.pathname === "/robots.txt" ||
      url.pathname === "/sitemap.xml"
    ) {
      const upstream = new URL(
        "https://nexus-pro-league.juandiegonotariocastro.workers.dev" +
        url.pathname +
        url.search
      );
      const headers = new Headers(request.headers);
      headers.delete("host");

      const init = {
        method: request.method,
        headers,
        redirect: request.redirect
      };
      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = request.body;
      }

      return fetch(new Request(upstream, init));
    }

    // All other requests continue to use the deployed static assets.
    return env.ASSETS.fetch(request);
  }
};