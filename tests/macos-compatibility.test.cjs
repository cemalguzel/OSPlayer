const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assertMacOSCompatibility:check}=require('../scripts/macos-compatibility.cjs');
const modern=v=>`Load command 3\n cmd LC_BUILD_VERSION\n platform 1\n minos ${v}\n sdk 15.0\n`;
test('macOS 14 bağımlılığı macOS 13 paketine alınamaz',()=>{
 assert.throws(()=>check(modern('14.0'),'13.0','libmpv.2.dylib'),/macOS 14.0 gerektiriyor; hedef 13.0/);
});
test('eşit ve eski minimum sürümler kabul edilir; SDK minimum sayılmaz',()=>{
 for(const v of ['13.0','12.3','13.0.0']) assert.deepEqual(check(modern(v),'13.0','mpv'),[v]);
});
test('eski Mach-O yükleme komutu desteklenir',()=>{
 assert.deepEqual(check('Load command 1\n cmd LC_VERSION_MIN_MACOSX\n version 11.0\n sdk 15.0','13.0','mpv'),['11.0']);
});
test('okunamayan veya başka platformdaki dosya reddedilir',()=>{
 assert.throws(()=>check('','13.0','mpv'),/okunamadı/);
 assert.throws(()=>check(modern('13.0').replace('platform 1','platform 2'),'13.0','mpv'),/macOS dışı/);
});
