const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {inspectMpv}=require('../scripts/mpv-dependency-tree.cjs');
function fixture(fn) {
 const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mpv-tree-')));
 const main=path.join(root,'libmpv.2.dylib'),child=path.join(root,'libchild.dylib');
 fs.writeFileSync(main,'test');fs.writeFileSync(child,'test');
 const state={minimum:'13.0',dep:'@rpath/libchild.dylib',wrongArch:false};
 const run=(cmd,args)=>{
  const file=args.find(a=>a.endsWith('.dylib'));
  if(cmd==='lipo') { if(state.wrongArch&&file===child) throw Error('yanlış mimari'); return ''; }
  if(args.includes('-l')) return 'Load command 1\n cmd LC_BUILD_VERSION\n platform 1\n minos '+(file===child?state.minimum:'13.0')+'\n';
  return file+':\n\t/usr/lib/libSystem.B.dylib (compatibility version 1.0.0)\n'+(file===main?'\t'+state.dep+' (compatibility version 1.0.0)\n':'');
 };
 try{fn({root,main,child,state,run});}finally{fs.rmSync(root,{recursive:true,force:true});}
}
test('geçişli macOS 15 kütüphanesi macOS 13 hedefinde reddedilir',()=>fixture(({main,state,run})=>{
 state.minimum='15.0';assert.throws(()=>inspectMpv(main,'arm64','13.0',run),/macOS 15.0 gerektiriyor/);
}));
test('eksik geçişli kütüphane açık hata üretir',()=>fixture(({main,child,run})=>{
 fs.unlinkSync(child);assert.throws(()=>inspectMpv(main,'arm64','13.0',run),/bağımlılığı bulunamadı/);
}));
test('geçişli yanlış mimari reddedilir',()=>fixture(({main,state,run})=>{
 state.wrongArch=true;assert.throws(()=>inspectMpv(main,'arm64','13.0',run),/hedef mimariyi/);
}));
test('kütüphane kökü dışına çıkan yükleme yolu reddedilir',()=>fixture(({main,state,run})=>{
 state.dep=__filename;assert.throws(()=>inspectMpv(main,'arm64','13.0',run),/klasörü dışında/);
}));
test('uyumlu geçişli zincir eksiksiz bulunur',()=>fixture(({main,child,run})=>{
 const graph=inspectMpv(main,'arm64','13.0',run);
 assert.equal(graph.nodes.length,2);assert.equal(graph.main.deps[0].node.file,child);
}));
test('kaynak belirtilmezse sistem MPV kurulumu aranmaz',()=>assert.throws(()=>inspectMpv(undefined,'arm64','13.0'),/OSPLAYER_LIBMPV/));
