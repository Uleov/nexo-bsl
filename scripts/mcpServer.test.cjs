const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { NexoMcpServer } = require('../dist-electron/mcpServer');
const { openProject } = require('../dist-electron/oneCParser');

function httpRequest(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const body = opts.body ? (typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)) : undefined;
    const headers = { ...(opts.headers || {}) };
    if (body !== undefined) {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
      headers['Content-Length'] = String(Buffer.byteLength(body, 'utf8'));
    }
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method: opts.method || 'GET',
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            // keep text
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

async function copyDir(src, dst) {
  await fsp.mkdir(dst, { recursive: true });
  const entries = await fsp.readdir(src, { withFileTypes: true });
  for (const e of entries) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) {
      await copyDir(s, d);
    } else {
      await fsp.copyFile(s, d);
    }
  }
}

test('NexoMcpServer: Streamable HTTP, tools, form edits, lint quick-fix, SSE, stdio bridge, and guards', async () => {
  const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'nexo-mcp-test-'));
  const fixtureSrc = path.resolve(__dirname, '..', 'TestEpfDebug');
  const projectDir = path.join(tmpRoot, 'TestEpfDebug');
  await copyDir(fixtureSrc, projectDir);

  const projInfo = await openProject(projectDir);
  const uiCommands = [];
  const port = 19550 + Math.floor(Math.random() * 400);

  let snapshot = {
    projectRoot: projInfo.rootPath,
    projectName: 'TestEpfDebug',
    sourceSets: projInfo.sourceSets,
    openTabs: [],
    activeTabId: null,
    dirtyExtensions: [],
    gitBranch: null,
  };

  const server = new NexoMcpServer(
    {
      getAppVersion: () => '0.7.2-test',
      getUserDataDir: () => path.join(tmpRoot, 'userdata'),
      getUiSnapshot: () => snapshot,
      runUiCommand: async (type, payload) => {
        uiCommands.push({ type, payload });
        return { requestId: 'test', ok: true, data: payload };
      },
      captureWindowPng: async () => ({
        base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        width: 1,
        height: 1,
      }),
      uiSnapshot: async () => ({
        windowTitle: 'Nexo BSL',
        openModals: [],
        count: 1,
        elements: [{ tag: 'button', text: 'Настройки 1С', selector: 'button', x: 100, y: 20 }],
      }),
      uiClick: async (opts) => ({ ok: true, clicked: opts }),
      uiType: async (opts) => ({ ok: true, target: opts }),
    },
    { enabled: true, port, allowWrites: true, allowOneCActions: true }
  );

  try {
    const status = await server.start();
    assert.equal(status.running, true);
    assert.equal(status.port, port);

    // 1. /health
    const health = await httpRequest(`http://127.0.0.1:${port}/health`);
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.name, 'nexo-bsl');
    assert.ok(health.json.toolsCount >= 18);

    // 2. initialize + session ID
    const init = await httpRequest(`http://127.0.0.1:${port}/mcp`, {
      method: 'POST',
      body: {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
      },
    });
    assert.equal(init.status, 200);
    assert.equal(init.json.result.protocolVersion, '2025-03-26');
    assert.equal(init.json.result.serverInfo.name, 'nexo-bsl');
    const sessionId = init.headers['mcp-session-id'];
    assert.ok(sessionId, 'Expected Mcp-Session-Id header');

    const headers = { 'Mcp-Session-Id': sessionId };

    // 3. notifications/initialized -> 202
    const notif = await httpRequest(`http://127.0.0.1:${port}/mcp`, {
      method: 'POST',
      headers,
      body: { jsonrpc: '2.0', method: 'notifications/initialized' },
    });
    assert.equal(notif.status, 202);

    // 4. tools/list
    const listResp = await httpRequest(`http://127.0.0.1:${port}/mcp`, {
      method: 'POST',
      headers,
      body: { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    });
    assert.equal(listResp.status, 200);
    const toolNames = listResp.json.result.tools.map((t) => t.name);
    for (const required of [
      'nexo_get_workspace',
      'nexo_open_file',
      'nexo_screenshot',
      'nexo_list_metadata',
      'nexo_read_file',
      'nexo_write_file',
      'nexo_lint_file',
      'nexo_lint_folder',
      'nexo_get_form',
      'nexo_edit_form',
      'nexo_ui_snapshot',
      'nexo_ui_click',
      'nexo_ui_type',
      'nexo_ui_panel',
    ]) {
      assert.ok(toolNames.includes(required), `Missing tool ${required}`);
    }

    const callTool = async (name, args = {}) => {
      const r = await httpRequest(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers,
        body: {
          jsonrpc: '2.0',
          id: Math.floor(Math.random() * 100000),
          method: 'tools/call',
          params: { name, arguments: args },
        },
      });
      assert.equal(r.status, 200);
      return r.json.result;
    };

    // 5. nexo_get_workspace + resources/read
    const wsRes = await callTool('nexo_get_workspace');
    assert.notEqual(wsRes.isError, true);
    const wsData = JSON.parse(wsRes.content[0].text);
    assert.equal(wsData.projectRoot, projInfo.rootPath);
    assert.ok(wsData.sourceSets.length >= 1);

    const resRead = await httpRequest(`http://127.0.0.1:${port}/mcp`, {
      method: 'POST',
      headers,
      body: { jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri: 'nexo://workspace' } },
    });
    assert.equal(resRead.status, 200);
    assert.equal(JSON.parse(resRead.json.result.contents[0].text).projectRoot, projInfo.rootPath);

    // 6. nexo_list_metadata + nexo_get_object_details
    const metaRes = await callTool('nexo_list_metadata');
    const metaData = JSON.parse(metaRes.content[0].text);
    assert.ok(metaData.objects.length >= 1);

    const objName = metaData.objects[0].name;
    const detRes = await callTool('nexo_get_object_details', { name: objName });
    assert.notEqual(detRes.isError, true);
    const detData = JSON.parse(detRes.content[0].text);
    assert.equal(detData.object.name, objName);

    // 7. nexo_read_file + nexo_open_file + nexo_write_file (targeted edit + BOM + NexoLint)
    const modRel = path.join('ТестОтладкиОбработки', 'Forms', 'Форма', 'Ext', 'Form', 'Module.bsl');
    const readRes = await callTool('nexo_read_file', { filePath: modRel });
    assert.notEqual(readRes.isError, true);
    const readData = JSON.parse(readRes.content[0].text);
    assert.ok(readData.totalLines >= 1);

    const openRes = await callTool('nexo_open_file', { filePath: modRel, line: 2 });
    assert.notEqual(openRes.isError, true);
    assert.ok(uiCommands.some((c) => c.type === 'openFile' && c.payload.line === 2));

    // Write a new BSL snippet with a deliberate missing semicolon, then auto-fix via nexo_lint_file
    const testBslRel = path.join('ТестОтладкиОбработки', 'Ext', 'McpTestHelper.bsl');
    const writeRes = await callTool('nexo_write_file', {
      filePath: testBslRel,
      content: '&НаСервере\nПроцедура ТестМсп()\n\tЗначение = 1\n\tЗначение = 2;\nКонецПроцедуры\n',
    });
    assert.notEqual(writeRes.isError, true);
    const writeData = JSON.parse(writeRes.content[0].text);
    assert.equal(writeData.hasBom, true);
    assert.ok(writeData.diagnostics.some((d) => d.code === 'NL004'), 'Expected NL004 missing semicolon');

    const fixRes = await callTool('nexo_lint_file', { filePath: testBslRel, applyFixes: true });
    assert.notEqual(fixRes.isError, true);
    const fixData = JSON.parse(fixRes.content[0].text);
    assert.ok(fixData.appliedFixes.length >= 1, 'Expected auto quick-fix to be applied');
    assert.equal(
      fixData.diagnostics.filter((d) => d.code === 'NL004').length,
      0,
      'NL004 should be resolved after applyFixes'
    );

    // 8. nexo_get_form + nexo_edit_form (adds attribute, command, and button to Form.xml)
    const formRel = path.join('ТестОтладкиОбработки', 'Forms', 'Форма', 'Ext', 'Form.xml');
    const formBefore = JSON.parse((await callTool('nexo_get_form', { formXmlPath: formRel })).content[0].text);
    assert.equal(formBefore.hasModule, true);

    const editFormRes = await callTool('nexo_edit_form', {
      formXmlPath: formRel,
      title: 'Тестовая форма MCP',
      addAttributes: [{ name: 'МспПоле', title: 'Поле MCP', types: ['xs:string'] }],
      addCommands: [{ name: 'МспКоманда', title: 'Выполнить MCP', action: 'МспКомандаВыполнить' }],
      addItems: [
        { tag: 'InputField', name: 'МспПолеВвода', title: 'Поле MCP', dataPath: 'МспПоле' },
        { tag: 'Button', name: 'МспКнопка', title: 'Выполнить MCP', commandName: 'Form.Command.МспКоманда' },
      ],
    });
    assert.notEqual(editFormRes.isError, true, editFormRes.content[0].text);

    const formAfter = JSON.parse((await callTool('nexo_get_form', { formXmlPath: formRel })).content[0].text);
    assert.equal(formAfter.formProps.Title, 'Тестовая форма MCP');
    assert.ok(formAfter.attributes.some((a) => a.name === 'МспПоле'));
    assert.ok(formAfter.commands.some((c) => c.name === 'МспКоманда'));
    assert.ok(formAfter.childItems.some((i) => i.name === 'МспКнопка' && i.commandName === 'Form.Command.МспКоманда'));
    assert.ok(uiCommands.some((c) => c.type === 'openForm'));

    // 9. nexo_screenshot + live UI control tools
    const shotRes = await callTool('nexo_screenshot');
    assert.notEqual(shotRes.isError, true);
    assert.equal(shotRes.content[1].type, 'image');
    assert.equal(shotRes.content[1].mimeType, 'image/png');

    const snapRes = await callTool('nexo_ui_snapshot');
    assert.notEqual(snapRes.isError, true);
    assert.ok(JSON.parse(snapRes.content[0].text).elements.some((e) => e.text === 'Настройки 1С'));

    const clickRes = await callTool('nexo_ui_click', { text: 'Настройки 1С' });
    assert.notEqual(clickRes.isError, true);
    assert.equal(JSON.parse(clickRes.content[0].text).clicked.text, 'Настройки 1С');

    const typeRes = await callTool('nexo_ui_type', { placeholder: 'Поиск', text: 'Тест', key: 'Enter' });
    assert.notEqual(typeRes.isError, true);
    assert.equal(JSON.parse(typeRes.content[0].text).target.text, 'Тест');

    const panelRes = await callTool('nexo_ui_panel', { action: 'open-settings' });
    assert.notEqual(panelRes.isError, true);
    assert.ok(uiCommands.some((c) => c.type === 'uiPanel' && c.payload.action === 'open-settings'));

    // 10. Security: block write outside project root
    const outsideWrite = await callTool('nexo_write_file', {
      filePath: path.join(os.tmpdir(), 'outside-nexo-should-fail.bsl'),
      content: '// nope',
    });
    assert.equal(outsideWrite.isError, true);

    // 11. Permission guard: allowWrites = false blocks writes
    await server.applySettings({ allowWrites: false }, false);
    const blockedWrite = await callTool('nexo_write_file', {
      filePath: testBslRel,
      content: '// blocked',
    });
    assert.equal(blockedWrite.isError, true);
    await server.applySettings({ allowWrites: true }, false);

    // 12. Legacy SSE transport test
    await new Promise((resolve, reject) => {
      const sseReq = http.get(`http://127.0.0.1:${port}/sse`, (sseRes) => {
        assert.equal(sseRes.statusCode, 200);
        let buf = '';
        let posted = false;
        sseRes.on('data', async (chunk) => {
          buf += chunk.toString('utf8');
          if (!posted && buf.includes('event: endpoint')) {
            const m = buf.match(/data:\s*(\/messages\?sessionId=[^\r\n]+)/);
            assert.ok(m, `Missing endpoint event in ${buf}`);
            posted = true;
            try {
              const postRes = await httpRequest(`http://127.0.0.1:${port}${m[1]}`, {
                method: 'POST',
                body: { jsonrpc: '2.0', id: 77, method: 'ping' },
              });
              assert.equal(postRes.status, 202);
            } catch (e) {
              sseReq.destroy();
              reject(e);
            }
          } else if (buf.includes('event: message') && buf.includes('"id":77')) {
            sseReq.destroy();
            resolve();
          }
        });
      });
      sseReq.on('error', (err) => {
        if (err.code !== 'ECONNRESET') reject(err);
      });
      setTimeout(() => {
        sseReq.destroy();
        reject(new Error('SSE test timed out'));
      }, 5000);
    });

    // 13. Stdio bridge test (dist-electron/mcpStdioBridge.js)
    const bridgePath = path.resolve(__dirname, '..', 'dist-electron', 'mcpStdioBridge.js');
    const bridgeOut = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [bridgePath], {
        env: { ...process.env, NEXO_MCP_PORT: String(port) },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '';
      child.stdout.on('data', (c) => {
        out += c.toString('utf8');
        if (out.includes('"id":902')) {
          child.kill();
          resolve(out);
        }
      });
      child.on('error', reject);
      child.stdin.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 901,
          method: 'initialize',
          params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'stdio-test', version: '1.0' } },
        }) + '\n'
      );
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 902, method: 'tools/list', params: {} }) + '\n');
      setTimeout(() => {
        child.kill();
        reject(new Error(`Stdio bridge timed out. Output so far: ${out}`));
      }, 5000);
    });
    assert.ok(bridgeOut.includes('"nexo_get_workspace"'));
    assert.ok(bridgeOut.includes('"nexo_edit_form"'));
  } finally {
    await server.stop();
    await fsp.rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
  }
});
