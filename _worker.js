export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const upstream = new URL("https://nexus-pro-league.juandiegonotariocastro.workers.dev" + url.pathname + url.search);
      const headers = new Headers(request.headers);
      headers.delete("host");
      const init = { method: request.method, headers, redirect: request.redirect };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      return fetch(new Request(upstream, init));
    }

    const response = await env.ASSETS.fetch(request);
    const responseHeaders = new Headers(response.headers);
    if (["/", "/index.html", "/nexus-app.js", "/nexus-core.js", "/nexus-leagues.js", "/nexus-modules.js"].includes(url.pathname)) {
      responseHeaders.set("Cache-Control", "no-cache, no-store, must-revalidate");
    }
    if (url.pathname === "/nexus-qa.html") {
      responseHeaders.set("X-Robots-Tag", "noindex, nofollow");
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders
    });
  }
};
