const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(require('node:path').join(__dirname, '../electron/main.ts'), 'utf8');
const tree = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
let registration, ensure;
function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'ensureOverlayWindow') ensure = node.getText(tree);
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'ipcMain.on' && node.arguments[0]?.text === 'overlay:update') registration = node.getText(tree);
    ts.forEachChild(node, visit);
}
visit(tree);
function run(code, context) {
    vm.runInNewContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText, context);
}
for (const platform of ['darwin', 'win32', 'linux']) {
    test(`${platform}: gizli bilgi çubuğu ve görünür kontrollerin fare yönlendirmesi`, () => {
        let update, ignored;
        const context = {
            process: { platform }, latestOverlayState: null, logIpc() {},
            ipcMain: { on(channel, callback) { update = callback; } },
            overlayWindow: { webContents: { send() {} }, setIgnoreMouseEvents(value) { ignored = value; } },
        };
        run(registration, context);
        update({}, { visible: true, showInfoBar: false, showControls: false, menu: null });
        assert.equal(ignored, platform !== 'darwin');
        update({}, { visible: true, showControls: true });
        assert.equal(ignored, false);
        update({}, { visible: true, menu: 'audio' });
        assert.equal(ignored, false);
        update({}, { visible: false, showInfoBar: true });
        assert.equal(ignored, true);
    });
}
test('macOS: üst katman tam ekran alanına katılır ve yeniden kullanılabilir', () => {
    let count = 0, options, workspace, ignored;
    const context = {
        process: { platform: 'darwin' }, mainWindow: {}, overlayWindow: null,
        __dirname: '/app/electron', path: require('node:path'), latestOverlayState: null,
        loadInto() {},
        BrowserWindow: class {
            constructor(config) { count++; options = config; this.webContents = { on() {} }; }
            setMenu() {} isDestroyed() { return false; }
            setIgnoreMouseEvents(value) { ignored = value; }
            setVisibleOnAllWorkspaces(value, config) { workspace = { value, ...config }; }
        },
    };
    run(ensure + '; ensureOverlayWindow(); ensureOverlayWindow();', context);
    assert.equal(count, 1);
    assert.equal(options.fullscreenable, false);
    assert.equal(options.focusable, false);
    assert.equal(ignored, false);
    assert.equal(workspace.visibleOnFullScreen, true);
    assert.equal(workspace.skipTransformProcessType, true);
});
