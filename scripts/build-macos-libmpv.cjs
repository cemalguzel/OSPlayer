const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const version='0.41.0',sha256='ee21092a5ee427353392360929dc64645c54479aefdb5babc5cfbb5fad626209';
function ensureLoaderRpath(library,run=execFileSync){
 const options={encoding:'utf8',stdio:['ignore','pipe','pipe']};
 const readPaths=()=>run('otool',['-l',library],options).split(/Load command \d+/)
  .filter(block=>/cmd LC_RPATH\b/.test(block))
  .map(block=>block.match(/\bpath (.+) \(offset /)?.[1]);
 // Meson kurulumda derleme rpath'lerini silebilir; kurulan dosyayı düzelt.
 // Bu yol aynı klasördeki kilitli geçişli bağımlılıklar için de geçerlidir.
 if(!readPaths().includes('@loader_path')){
  run('install_name_tool',['-add_rpath','@loader_path',library],options);
  if(!readPaths().includes('@loader_path')) throw Error('MPV yerel bağımlılık arama yolu kaydedilemedi: '+library);
  run('codesign',['--force','--sign','-','--timestamp=none',library],options);
 }
 run('codesign',['--verify','--strict',library],options);
}
function verifySymbols(output){
 for(const symbol of ['_cfstr_from_cstr','_cfstr_get_cstr']){
  const lines=output.split('\n').filter(line=>line.trim().endsWith(' '+symbol));
  if(!lines.some(line=>/\b[tT]\s/.test(line))||lines.some(line=>/\bU\s/.test(line))) throw Error('Derlenen MPV simgesi eksik veya çözümlenmemiş: '+symbol);
 }
}
function verifyDependencies(prefix,env,run=execFileSync){
 for(const dependency of ['expat','fontconfig','libass']){
  try{
   const options={env,encoding:'utf8',stdio:['ignore','pipe','pipe']};
   const directory=run('pkg-config',['--variable=pcfiledir',dependency],options).trim();
   const relative=path.relative(fs.realpathSync(prefix),fs.realpathSync(directory));
   if(relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative)) throw Error('Metaveri hedef önek dışında: '+directory);
   const version=run('pkg-config',['--modversion',dependency],options).trim();
   run('pkg-config',['--cflags','--libs',dependency],options);
   console.log('MPV bağımlılığı doğrulandı: '+dependency+' '+version);
  }catch(error){
   throw Error('MPV derleme bağımlılığı çözülemedi: '+dependency+'; önek: '+prefix+'; '+(error.stderr?.toString().trim()||error.message));
  }
 }
}
function isolateSwiftHeaders(source){
 const file=path.join(source,'osdep/mac/meson.build');
 let text=fs.readFileSync(file,'utf8');
 // Yalnız doğrulanmış kaynak arşivinin iki bağımlılık arama yolunu değiştir.
 // Clang, -idirafter yollarını SDK sistem başlıklarından sonra arar.
 for(const dependency of ['libplacebo','libavutil']){
  const original="'-I' + "+dependency+".get_variable('includedir'";
  if(text.split(original).length!==2) throw Error('MPV Swift başlık kuralı beklenen biçimde değil: '+dependency);
  text=text.replace(original,"'-Xcc', '-idirafter', '-Xcc', "+dependency+".get_variable('includedir'");
 }
 fs.writeFileSync(file,text);
}
function buildLibmpv({prefix,work},run=execFileSync){
 if(process.platform!=='darwin') throw Error('MPV kaynak derlemesi macOS/Xcode gerektirir.');
 const archive=path.join(work,'mpv-source.tar.gz'),source=path.join(work,'mpv-'+version),build=path.join(work,'mpv-source-build'),venv=path.join(work,'mpv-build-venv');
 const invoke=(cmd,args,options={})=>run(cmd,args,{stdio:'inherit',...options});
 invoke('curl',['--fail','--location','--retry','3','--output',archive,`https://codeload.github.com/mpv-player/mpv/tar.gz/refs/tags/v${version}`]);
 if(crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex')!==sha256) throw Error('MPV kaynak SHA-256 doğrulaması başarısız.');
 fs.rmSync(source,{recursive:true,force:true});fs.rmSync(build,{recursive:true,force:true});
 invoke('tar',['-xzf',archive,'-C',work]);
 isolateSwiftHeaders(source);
 // Araçlar yalnız proje içindeki sanal ortama kurulur.
 invoke('python3',['-m','venv',venv]);
 invoke(path.join(venv,'bin/python'),['-m','pip','install','meson==1.7.2','ninja==1.11.1.3']);
 const sdk=run('xcrun',['--sdk','macosx','--show-sdk-path'],{encoding:'utf8'}).trim();
 const env={...process.env,MACOSX_DEPLOYMENT_TARGET:'13.0',SDKROOT:sdk,
  CC:'clang',CXX:'clang++',OBJC:'clang',CFLAGS:'-mmacosx-version-min=13.0',CXXFLAGS:'-mmacosx-version-min=13.0',OBJCFLAGS:'-mmacosx-version-min=13.0',LDFLAGS:'-mmacosx-version-min=13.0',
  PATH:path.join(venv,'bin')+path.delimiter+process.env.PATH,
  PKG_CONFIG_PATH:[path.join(prefix,'lib/pkgconfig'),path.join(prefix,'share/pkgconfig')].join(path.delimiter),
  PKG_CONFIG_LIBDIR:[path.join(prefix,'lib/pkgconfig'),path.join(prefix,'share/pkgconfig')].join(path.delimiter)};
 verifyDependencies(prefix,env,run);
 const meson=path.join(venv,'bin/meson');
 invoke(meson,['setup',build,source,'--prefix='+prefix,'--libdir=lib','--buildtype=release','--wrap-mode=nodownload',
  '-Dauto_features=disabled','-Dlibmpv=true','-Dcplayer=false','-Dcocoa=enabled','-Dcoreaudio=enabled','-Dgl=enabled','-Dgl-cocoa=enabled','-Dvideotoolbox-gl=enabled',
  // Cocoa pano bileşeni, Swift'in ürettiği osdep/mac/swift.h başlığını kullanır.
  '-Dswift-build=enabled','-Dswift-flags=-target '+(process.arch==='arm64'?'arm64':'x86_64')+'-apple-macosx13.0','-Dbuild-date=false','-Db_lundef=true'],{env});
 invoke(meson,['compile','-C',build],{env});
 // Eski paketin aynı sürüm numaralı dosyasını/simgesel bağlantılarını da kaldır.
 for(const name of fs.readdirSync(path.join(prefix,'lib'))) if(/^libmpv(?:\..*)?\.dylib$/.test(name)) fs.rmSync(path.join(prefix,'lib',name));
 invoke(meson,['install','-C',build,'--no-rebuild'],{env});
 const library=path.join(prefix,'lib/libmpv.2.dylib');
 if(!fs.existsSync(library)) throw Error('Kaynaktan derlenen libmpv.2.dylib bulunamadı.');
 ensureLoaderRpath(library,run);
 verifySymbols(run('nm',['-arch',process.arch==='arm64'?'arm64':'x86_64',library],{encoding:'utf8'}));
 fs.writeFileSync(path.join(work,'mpv-source-build.json'),JSON.stringify({version,sha256,architecture:process.arch,deploymentTarget:'13.0',library},null,2)+'\n');
}
module.exports={buildLibmpv,verifySymbols,verifyDependencies,isolateSwiftHeaders,ensureLoaderRpath};
