export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Dedicated entry point for the integrations center.
    if (url.pathname === "/conexiones") {
      return Response.redirect(new URL("/conexiones.html", url), 302);
    }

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

    // Add one clear entry to the existing navigation without changing app views.
    const response = await env.ASSETS.fetch(request);
    const pathname = url.pathname;
    if ((pathname === "/" || pathname === "/index.html") &&
        response.headers.get("content-type")?.includes("text/html")) {
      return new HTMLRewriter()
        .on("nav", {
          element(element) {
            element.append(
              '<a href="/conexiones" style="display:inline-flex;align-items:center;border:1px solid #54738d;border-radius:7px;padding:10px 14px;background:#152235;color:#eef4ff;text-decoration:none;font-weight:700;white-space:nowrap">Conexiones Nexus ↗</a>',
              { html: true }
            );
          }
        })
        .transform(response);
    }
    return response;
  }
};