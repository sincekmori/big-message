// A local server that serves docs/ the way GitHub Pages serves a project site:
// under /big-message/, with index.html for a folder and a redirect that adds a missing trailing slash.
import { stat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

const root = resolve(import.meta.dir, "../docs");
const base = "/big-message";
const port = Number(process.env.PORT ?? 4173);

const notFound = () => new Response("Not found", { status: 404 });
const redirect = (location, status) => new Response(null, { status, headers: { Location: location } });

async function isDirectory(path) {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

const server = Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/") return redirect(base + "/", 302);
    if (url.pathname === base) return redirect(base + "/" + url.search, 301);
    if (!url.pathname.startsWith(base + "/")) return notFound();

    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname.slice(base.length));
    } catch {
      return notFound();
    }
    let path = join(root, pathname);
    if (path !== root && !path.startsWith(root + sep)) return notFound();

    if (await isDirectory(path)) {
      if (!url.pathname.endsWith("/")) return redirect(url.pathname + "/" + url.search, 301);
      path = join(path, "index.html");
    }
    const file = Bun.file(path);
    if (!(await file.exists())) return notFound();
    return new Response(file, { headers: { "Cache-Control": "no-store" } });
  },
});

console.log(`Serving docs/ at http://${server.hostname}:${server.port}${base}/`);
