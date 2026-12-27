#!/usr/bin/env node
/**
 * Nexo BSL MCP stdio-to-HTTP bridge.
 * Allows stdio-only MCP clients to connect directly to the live running Nexo BSL window
 * without installing Node.js externally:
 *   ELECTRON_RUN_AS_NODE=1 "Nexo BSL.exe" "<resources>/app.asar/dist-electron/mcpStdioBridge.js"
 */
import http from 'http';
import readline from 'readline';

const endpoint = process.env.NEXO_MCP_URL || `http://127.0.0.1:${process.env.NEXO_MCP_PORT || '19450'}/mcp`;
let sessionId = '';

function postJsonRpc(payload: string): Promise<{ status: number; body: string; sessionId?: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Content-Length': String(Buffer.byteLength(payload, 'utf8')),
    };
    if (sessionId) {
      headers['Mcp-Session-Id'] = sessionId;
    }

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || 80,
        path: url.pathname + url.search,
        method: 'POST',
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const nextSid = res.headers['mcp-session-id'];
          resolve({
            status: res.statusCode || 0,
            body: Buffer.concat(chunks).toString('utf8'),
            sessionId: typeof nextSid === 'string' ? nextSid : undefined,
          });
        });
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsedId: unknown = null;
  try {
    const parsed = JSON.parse(trimmed) as { id?: unknown };
    parsedId = parsed.id;
  } catch {
    // let server return parse error
  }
  try {
    const resp = await postJsonRpc(trimmed);
    if (resp.sessionId) sessionId = resp.sessionId;
    if (resp.body && resp.body.trim()) {
      process.stdout.write(resp.body.trim() + '\n');
    }
  } catch (err) {
    if (parsedId !== undefined) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: parsedId,
          error: {
            code: -32000,
            message: `Не удалось подключиться к Nexo BSL MCP (${endpoint}): ${msg}. Убедитесь, что Nexo BSL запущен и MCP-сервер включён.`,
          },
        }) + '\n'
      );
    }
  }
});
