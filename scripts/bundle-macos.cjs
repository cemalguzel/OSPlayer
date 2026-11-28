const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {inspectMpv}=require('./mpv-dependency-tree.cjs');
module.exports=async context=>{
 if(process.platform!=='darwin') throw Error('macOS paketleme macOS üzerinde çalıştırılmalı.');
 const root=path.join(context.appOutDir,context.packager.appInfo.productFilename+'.app','Contents','Frameworks');
 const expectedArch=({1:'x86_64',3:'arm64',x64:'x86_64',arm64:'arm64'})[context.arch];
 if(!expectedArch) throw Error('Desteklenmeyen macOS hedef mimarisi: '+context.arch);
 const tree=inspectMpv(process.env.OSPLAYER_LIBMPV,expectedArch,process.env.MACOSX_DEPLOYMENT_TARGET||'13.0');
 fs.mkdirSync(root,{recursive:true});
 for(const node of tree.nodes) {
  const dest=path.join(root,node.name);
  fs.copyFileSync(node.file,dest);fs.chmodSync(dest,0o755);
  for(const dep of node.deps) execFileSync('install_name_tool',['-change',dep.original,'@loader_path/'+dep.node.name,dest]);
  execFileSync('install_name_tool',['-id','@rpath/'+node.name,dest]);
  // Harici derleme dizinlerini rpath listesinden de kaldır.
  const commands=execFileSync('otool',['-arch',expectedArch,'-l',dest],{encoding:'utf8'});
  for(const block of commands.split(/Load command \d+/)) {
   if(!/cmd LC_RPATH\b/.test(block)) continue;
   const rpath=block.match(/\bpath (.+) \(offset /)?.[1];
   if(rpath) execFileSync('install_name_tool',['-delete_rpath',rpath,dest]);
  }
 }
 for(const node of tree.nodes) {
  const dest=path.join(root,node.name);
  const deps=execFileSync('otool',['-L',dest],{encoding:'utf8'}).split('\n').slice(1).map(l=>l.trim().split(' (')[0]).filter(Boolean);
  for(const dep of deps) if(!dep.startsWith('/System/')&&!dep.startsWith('/usr/lib/')&&!dep.startsWith('@loader_path/')&&dep!=='@rpath/'+node.name) throw Error('Paket dışında kalan dylib yolu: '+dep);
  execFileSync('codesign',['--force','--sign','-','--timestamp=none',dest],{stdio:'pipe'});
  execFileSync('codesign',['--verify','--strict',dest],{stdio:'pipe'});
 }
 if(tree.main.name!=='libmpv.2.dylib') fs.symlinkSync(tree.main.name,path.join(root,'libmpv.2.dylib'));
};
