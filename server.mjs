import http from "node:http";
import os from "node:os";
import { readFile } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".glb": "model/gltf-binary",
  ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
};
let port = Number(process.env.PORT || 3366);
const server = http.createServer(async (req, res) => {
  try {
    const path = resolve(
      root,
      "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname),
    );
    if (path !== root && !path.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    const file = path === root ? resolve(root, "index.html") : path;
    const data = await readFile(file);
    res.writeHead(200, {
      "Content-Type": mime[extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(data);
  } catch {
    res.writeHead(404).end("Not found");
  }
});
server.on("error", (e) => {
  if (e.code === "EADDRINUSE" && port < 5190) server.listen(++port);
  else throw e;
});
server.listen(port, () => {
  console.log(`Crescent Tide: http://localhost:${port}`);
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const addr of addrs || []) {
      if (addr.family === "IPv4" && !addr.internal)
        console.log(`Crescent Tide: http://${addr.address}:${port}  (${name})`);
    }
  }
  console.log(
    "提示: WebGPU 需要安全上下文。用局域网 IP 访问时如被浏览器拦截，" +
      "可在 chrome://flags/#unsafely-treat-insecure-origin-as-secure 添加该地址。",
  );
});
