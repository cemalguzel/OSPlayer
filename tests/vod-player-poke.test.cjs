const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

test('MPV tıklaması film/dizi kontrollerini açar, süreyi yeniler ve dinleyici temizlenir', () => {
    const source = fs.readFileSync(path.join(__dirname, '../src/player/VodPlayer.tsx'), 'utf8');
    const tree = ts.createSourceFile('VodPlayer.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let pokeCode;
    let effectCode;
    function visit(node) {
        if (ts.isVariableDeclaration(node) && node.name.getText(tree) === 'poke') {
            pokeCode = node.initializer.getText(tree);
        }
        if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useEffect' &&
            node.arguments[0]?.getText(tree).includes("'player-poke'")) {
            effectCode = node.getText(tree);
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.ok(pokeCode, 'Kontrol açma işlevi bulunmalı');
    assert.ok(effectCode, 'MPV olay aboneliği bulunmalı');
    const window = new EventTarget();
    const timers = new Map();
    let timerId = 0;
    let visible = false;
    let cleanup;
    const menuRef = { current: null };
    window.setTimeout = callback => { timers.set(++timerId, callback); return timerId; };
    window.clearTimeout = id => timers.delete(id);
    const context = {
        window, menuRef, hideTimer: { current: null }, HIDE_AFTER_MS: 5000,
        setControlsVisible: value => { visible = value; },
        useCallback: callback => callback,
        useEffect: effect => { cleanup = effect(); },
    };
    vm.runInNewContext(`const poke = ${pokeCode}; ${effectCode};`, context);
    window.dispatchEvent(new Event('player-poke'));
    assert.equal(visible, true);
    assert.equal(timers.size, 1);
    const firstTimer = timerId;
    window.dispatchEvent(new Event('player-poke'));
    assert.equal(timers.has(firstTimer), false);
    assert.equal(timers.size, 1);
    timers.get(timerId)();
    assert.equal(visible, false);
    menuRef.current = 'audio';
    window.dispatchEvent(new Event('player-poke'));
    timers.get(timerId)();
    assert.equal(visible, true, 'Açık menü varken kontroller gizlenmemeli');
    cleanup();
    visible = false;
    window.dispatchEvent(new Event('player-poke'));
    assert.equal(visible, false, 'Oynatıcı kapandıktan sonra olay işlenmemeli');
});
