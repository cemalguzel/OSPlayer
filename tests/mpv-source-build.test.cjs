const {test}=require('node:test'),assert=require('node:assert/strict');
const {verifySymbols}=require('../scripts/build-macos-libmpv.cjs');
test('iki macOS yardımcı simgesi tanımlıysa kabul edilir',()=>{
 assert.doesNotThrow(()=>verifySymbols('00001 t _cfstr_from_cstr\n00002 T _cfstr_get_cstr\n U _malloc'));
});
test('eksik ve çözümlenmemiş macOS yardımcı simgeleri reddedilir',()=>{
 for(const output of ['', ' U _cfstr_from_cstr\n U _cfstr_get_cstr', '001 t _cfstr_from_cstr', '001 t _cfstr_from_cstr\n002 t _cfstr_get_cstr\n U _cfstr_get_cstr']) assert.throws(()=>verifySymbols(output),/simgesi/);
});
