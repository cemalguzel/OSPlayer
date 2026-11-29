const {test}=require('node:test'),assert=require('node:assert/strict');
const {ensureLoaderRpath}=require('../scripts/build-macos-libmpv.cjs');
const commands=paths=>paths.map((p,i)=>`Load command ${i}\n cmd LC_RPATH\n path ${p} (offset 12)\n`).join('');
test('kurulan MPV yerel rpath alır; değişiklikten sonra imzalanır ve doğrulanır',()=>{
 let paths=['/usr/lib/swift'],calls=[];
 const run=(cmd,args)=>{
  calls.push([cmd,...args]);
  if(cmd==='otool')return commands(paths);
  if(cmd==='install_name_tool')paths.push(args[1]);
  return '';
 };
 ensureLoaderRpath('/test/libmpv.dylib',run);
 assert.deepEqual(calls.map(c=>c[0]),['otool','install_name_tool','otool','codesign','codesign']);
 assert.deepEqual(calls[1],['install_name_tool','-add_rpath','@loader_path','/test/libmpv.dylib']);
 assert.ok(calls[3].includes('--force'));
 assert.ok(calls[4].includes('--verify'));
 calls=[];ensureLoaderRpath('/test/libmpv.dylib',run);
 assert.deepEqual(calls.map(c=>c[0]),['otool','codesign']);
});
test('yazılmayan rpath veya başarısız imza işlemi derlemeyi durdurur',()=>{
 assert.throws(()=>ensureLoaderRpath('/test/mpv',cmd=>cmd==='otool'?commands(['/usr/lib/swift']):''),/kaydedilemedi/);
 assert.throws(()=>ensureLoaderRpath('/test/mpv',cmd=>{
  if(cmd==='otool')return commands(['@loader_path']);
  throw Error('İmza geçersiz');
 }),/İmza geçersiz/);
});
