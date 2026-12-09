import https from "node:https";
import http from "node:http";
import { readFileSync } from "node:fs";

const key = readFileSync(process.env.NEXIO_PROXY_KEY || "/tmp/nexio-test.key");
const cert = readFileSync(process.env.NEXIO_PROXY_CERT || "/tmp/nexio-test.crt");
const upstreamPort = Number(process.env.NEXIO_UPSTREAM_PORT || 4174);
const port = Number(process.env.NEXIO_PROXY_PORT || 4443);

const server = https.createServer({ key, cert }, (request, response) => {
  const upstream = http.request({
    hostname: "127.0.0.1",
    port: upstreamPort,
    path: request.url,
    method: request.method,
    headers: {
      ...request.headers,
      host: request.headers.host,
      "x-forwarded-proto": "https",
      "x-forwarded-for": request.socket.remoteAddress || ""
    }
  }, upstreamResponse => {
    response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
    upstreamResponse.pipe(response);
  });
  upstream.on("error", error => {
    response.writeHead(502, { "content-type": "text/plain" });
    response.end("Test proxy upstream error: " + error.message);
  });
  request.pipe(upstream);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Nexio HTTPS test proxy listening on ${port}`);
});
