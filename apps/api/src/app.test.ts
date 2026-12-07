import assert from "node:assert/strict";
import { createServer } from "node:http";
import { duplexPair } from "node:stream";
import { test } from "node:test";
import { createApp } from "./app.ts";

test("API serves health JSON and returns 404 for missing routes", async () => {
  const server = createServer(createApp());

  for (const [path, status, body] of [
    ["/health", 200, { status: "ok", service: "api" }],
    ["/missing", 404, { error: "Not found" }],
  ] as const) {
    const [client, socket] = duplexPair();
    try {
      const response = new Promise<string>((resolve, reject) => {
        let wire = "";
        client.setEncoding("utf8");
        client.on("data", (chunk: string) => { wire += chunk; });
        client.on("end", () => resolve(wire));
        client.on("error", reject);
      });

      server.emit("connection", socket);
      client.write(`GET ${path} HTTP/1.0\r\n\r\n`);
      const [headers, payload] = (await response).split("\r\n\r\n");
      assert.match(headers, new RegExp(`^HTTP/1\\.1 ${status} `));
      if (path === "/health") assert.match(headers, /\r\nCache-Control: no-store\r\n/i);
      assert.deepEqual(JSON.parse(payload), body);
    } finally {
      client.destroy();
      socket.destroy();
    }
  }
});
