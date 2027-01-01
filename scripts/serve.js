// A local server that serves docs/ under /big-message/, the way GitHub Pages serves a project site.
const base = "/big-message/";
const docs = new URL("../docs/", import.meta.url);
const notFound = () => new Response("Not found", { status: 404 });

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: process.env.PORT ?? 4173,
  routes: {
    "/": Response.redirect(base),
    // GitHub Pages adds the missing slash at the end.
    "/big-message": ({ url }) => Response.redirect(base + new URL(url).search, 301),
    "/big-message/*": async ({ url }) => {
      const path = new URL(url).pathname.slice(base.length) || "index.html";
      const file = Bun.file(new URL("./" + path, docs));
      if (!(await file.exists())) return notFound();
      return new Response(file, { headers: { "Cache-Control": "no-store" } });
    },
  },
  fetch: notFound,
});

console.log(`Serving docs/ at ${new URL(base, server.url)}`);
