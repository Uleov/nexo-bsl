const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkBslContent } = require('../dist-electron/bslLinter');
const { buildSync } = require('esbuild');
const bundle = buildSync({ entryPoints: ['src/bsl/bslStructure.ts'], bundle: true, write: false, platform: 'node' });
const mod = {};
new Function('module', bundle.outputFiles[0].text)(mod);
const { parseBslStructure } = mod.exports;

test('multiline declarations keep method names, positions and export flags', () => {
  const code = '#Область Методы\nПроцедура Запись(Первый, // )\n Знач Второй = ")",\n Третий = 1) Экспорт\nКонецПроцедуры\nFunction Read(\n Value A,\n B)\n Return A;\nEndFunction\n#КонецОбласти';
  const parsed = parseBslStructure(code);
  assert.deepEqual(parsed.problems, []);
  assert.deepEqual(parsed.nodes[0].children.map(n => [n.name, n.line, n.isExport]),
    [['Запись', 2, true], ['Read', 6, false]]);
  assert.deepEqual(checkBslContent('Module.bsl', 'Module.bsl', code, true).filter(p => p.severity === 'error'), []);
});

test('live and full checks agree on syntax errors outside strings and comments', () => {
  const code = 'Если Тогда\nКонецЕсли;\nА = ;\nБ = Тест(1;\nВ = "([=;"; // )';
  const lines = issues => [...new Set(issues.filter(p => p.severity === 'error').map(p => p.line))];
  assert.deepEqual(lines(parseBslStructure(code).problems), [1, 3, 4]);
  assert.deepEqual(lines(checkBslContent('Module.bsl', 'Module.bsl', code, true)), [1, 3, 4]);
});
