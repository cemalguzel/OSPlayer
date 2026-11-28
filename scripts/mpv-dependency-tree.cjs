// Aynı denetim erken kontrolde ve paketlemede kullanılır; Homebrew'a geri dönüş yoktur.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {assertMacOSCompatibility}=require('./macos-compatibility.cjs');
function inspectMpv(source,arch,target,run=execFileSync) {
 if(!source) throw Error('OSPLAYER_LIBMPV belirtilmeli; önce scripts/prepare-macos-mpv.cjs çalıştırın.');
 const allowedRoot=fs.realpathSync(path.dirname(source));
 const nodes=new Map(),names=new Set();
 function visit(input) {
  const file=fs.realpathSync(input);
  if(nodes.has(file)) return nodes.get(file);
  const relative=path.relative(allowedRoot,file);
  if(relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative)) throw Error('MPV bağımlılığı belirlenen kütüphane klasörü dışında: '+file);
  try { run('lipo',[file,'-verify_arch',arch],{stdio:'pipe'}); }
  catch(error) { throw Error('Dylib hedef mimariyi içermiyor veya doğrulanamadı ('+arch+'): '+file,{cause:error}); }
  assertMacOSCompatibility(run('otool',['-arch',arch,'-l',file],{encoding:'utf8'}),target,file);
  const name=path.basename(file);
  if(names.has(name)) throw Error('Dylib dosya adı çakışması: '+name);
  const node={file,name,deps:[]}; nodes.set(file,node);names.add(name);
  const deps=run('otool',['-arch',arch,'-L',file],{encoding:'utf8'}).split('\n').slice(1).map(l=>l.trim().split(' (')[0]).filter(Boolean);
  for(const dep of deps) {
   if(dep.startsWith('/System/')||dep.startsWith('/usr/lib/')) continue;
   let resolved;
   if(dep.startsWith('@loader_path/')) resolved=path.resolve(path.dirname(file),dep.slice(13));
   else if(dep.startsWith('@rpath/')) resolved=path.resolve(allowedRoot,dep.slice(7));
   else if(path.isAbsolute(dep)) resolved=dep;
   if(!resolved||!fs.existsSync(resolved)) throw Error('Dylib bağımlılığı bulunamadı: '+dep+' ('+file+')');
   const child=visit(resolved);
   if(child!==node) node.deps.push({original:dep,node:child});
  }
  return node;
 }
 const main=visit(source);
 return {main,nodes:[...nodes.values()]};
}
if(require.main===module) {
 if(process.platform!=='darwin') throw Error('Mach-O denetimi macOS üzerinde çalıştırılmalı.');
 const tree=inspectMpv(process.env.OSPLAYER_LIBMPV,process.arch==='x64'?'x86_64':process.arch,process.env.MACOSX_DEPLOYMENT_TARGET||'13.0');
 console.log('MPV erken uyumluluk kontrolü geçti: '+tree.nodes.length+' kütüphane.');
}
module.exports={inspectMpv};
