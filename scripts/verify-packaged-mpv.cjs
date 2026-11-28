// Paketlenmiş Electron, gerçek paketlenmiş eklenti ve dylib yükleyicisini sınar.
const fs=require('node:fs'),path=require('node:path'),{spawnSync,execFileSync}=require('node:child_process');
if(process.platform!=='darwin')throw Error('Paket kontrolü macOS gerektirir.');
if(process.versions.electron){
 const addon=require(process.argv[2]);
 // create() öncesindeki ilk çağrı da yükleyiciyi çalıştırmalı.
 const version=addon.clientApiVersion();
 if(!(version>0))throw Error('MPV API sürümü doğrulanamadı.');
 if(addon.clientApiVersion()!==version)throw Error('Tekrarlanan MPV sürüm sorgusu tutarsız.');
 if(typeof addon.errorString(-1)!=='string')throw Error('MPV hata açıklaması okunamadı.');
 console.log('PASS: Paketlenmiş MPV ve bağımlılıkları yüklendi; API sürümü: '+version);
}else{
 const release=path.resolve(__dirname,'../release');
 const apps=fs.readdirSync(release,{withFileTypes:true}).filter(e=>e.isDirectory()&&e.name.startsWith('mac')).map(e=>path.join(release,e.name,'OS Player.app')).filter(fs.existsSync);
 if(!apps.length)throw Error('Doğrulanacak macOS uygulama paketi bulunamadı.');
 for(const app of apps){
  const arch=process.arch==='x64'?'x86_64':process.arch;
  const {inspectMpv}=require('./mpv-dependency-tree.cjs');
  const {assertMacOSCompatibility}=require('./macos-compatibility.cjs');
  const minimum=process.env.MACOSX_DEPLOYMENT_TARGET||'13.0';
  const tree=inspectMpv(path.join(app,'Contents/Frameworks/libmpv.2.dylib'),arch,minimum);
  for(const node of tree.nodes) execFileSync('codesign',['--verify','--strict',node.file],{stdio:'pipe'});
  const native=path.join(app,'Contents/Resources/mpv_addon.node');
  execFileSync('lipo',[native,'-verify_arch',arch]);
  assertMacOSCompatibility(execFileSync('otool',['-arch',arch,'-l',native],{encoding:'utf8'}),minimum,native);

  const result=spawnSync(path.join(app,'Contents/MacOS/OS Player'),[__filename,path.join(app,'Contents/Resources/mpv_addon.node')],{
   env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},encoding:'utf8',timeout:30000
  });
  process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');
  if(result.error||result.status!==0)throw Error('Paketlenmiş MPV yükleme kontrolü başarısız: '+(result.error?.message||result.signal||result.status));
 }
}
