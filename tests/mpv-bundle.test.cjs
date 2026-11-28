const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
test('paketlenen dylib yol değişikliğinden sonra imzalanır ve doğrulanır',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'mpv-bundle-'));
 try{
  const source=path.join(temp,'libmpv.2.dylib');fs.writeFileSync(source,'izole test');
  const calls=[],module={exports:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../scripts/bundle-macos.cjs'),'utf8'),{
   module,process:{platform:'darwin',env:{OSPLAYER_LIBMPV:source}},require:name=>name==='./macos-compatibility.cjs'?require('../scripts/macos-compatibility.cjs'):name==='node:child_process'?{execFileSync:(cmd,args)=>{calls.push([cmd,...args]);return cmd==='otool'&&args.includes('-l')?'Load command 1\n cmd LC_BUILD_VERSION\n platform 1\n minos 13.0\n':cmd==='otool'?source+':\n\t/usr/lib/libSystem.B.dylib (compatibility version 1.0.0)\n':'';}}:require(name)
  });
  await module.exports({appOutDir:temp,arch:3,packager:{appInfo:{productFilename:'OS Player'}}});
  assert.ok(fs.existsSync(path.join(temp,'OS Player.app/Contents/Frameworks/libmpv.2.dylib')));
  assert.ok(calls.find(c=>c[0]==='lipo'&&c.includes('arm64')));
  const modified=calls.findIndex(c=>c[0]==='install_name_tool');
  const signed=calls.findIndex(c=>c[0]==='codesign'&&c.includes('--sign'));
  const verified=calls.findIndex(c=>c[0]==='codesign'&&c.includes('--verify'));
  assert.ok(modified<signed&&signed<verified);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
