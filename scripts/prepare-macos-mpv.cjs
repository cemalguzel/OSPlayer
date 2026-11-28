// Sürüm/sunum dosyası/SHA-256 sabit; sistem geneline kurulum yapmaz.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync:run}=require('node:child_process');
if(process.platform!=='darwin') throw Error('MPV hazırlığı macOS çalışanı gerektirir.');
const platform=({arm64:'osx-arm64',x64:'osx-64'})[process.arch];
if(!platform) throw Error('Desteklenmeyen mimari: '+process.arch);
const tools={
 'osx-arm64':{file:'micromamba-2.5.0-1.tar.bz2',sha256:'1fb6b0c237ac6fa07b3d33baa56c08f51316564cd5cfa536d5ff5ecf114efadb'},
 'osx-64':{file:'micromamba-2.5.0-1.tar.bz2',sha256:'a3b4390290481d5ea22fe8014cb99c857117013beea05ad95fd9268239e04a26'}
};
const root=path.resolve(__dirname,'..'),work=path.join(root,'.build-tools'),tool=tools[platform];
const lock=path.join(__dirname,'mpv-locks',platform+'.txt');
const entries=fs.readFileSync(lock,'utf8').split('\n').filter(l=>l&&!l.startsWith('#')&&l!=='@EXPLICIT');
if(!entries.length||entries.some(l=>!new RegExp('^https://conda\\.anaconda\\.org/conda-forge/(?:'+platform+'|noarch)/[^/#]+#[a-f0-9]{64}$').test(l))) throw Error('Geçersiz MPV kilit dosyası: '+lock);
fs.mkdirSync(work,{recursive:true});
const archive=path.join(work,'micromamba-'+platform+'.tar.bz2'),manager=path.join(work,'micromamba-'+platform);
run('curl',['--fail','--location','--retry','3','--output',archive,'https://conda.anaconda.org/conda-forge/'+platform+'/'+tool.file],{stdio:'inherit'});
if(crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex')!==tool.sha256) throw Error('Micromamba SHA-256 doğrulaması başarısız.');
fs.mkdirSync(manager,{recursive:true});
run('tar',['-xjf',archive,'-C',manager,'bin/micromamba'],{stdio:'inherit'});
const prefix=path.join(work,'mpv-'+platform);
// Eski veya yarım kalmış ortamı yeni kilitle karıştırma; önbellek yalnız doğrulanan arşivlerdir.
fs.rmSync(prefix,{recursive:true,force:true});
run(path.join(manager,'bin/micromamba'),['create','--yes','--no-rc','--root-prefix',path.join(work,'mamba-root'),'--prefix',prefix,'--file',lock,'--safety-checks','enabled'],{stdio:'inherit',env:{...process.env,CONDA_OVERRIDE_OSX:'13.0'}});
const library=path.join(prefix,'lib/libmpv.2.dylib');
if(!fs.existsSync(library)) throw Error('Kilitli MPV paketinde libmpv.2.dylib bulunamadı.');
// Hazır libmpv kullanılmaz; yalnız kilitli bağımlılıkları kaynak derlemesine sağlar.
require('./build-macos-libmpv.cjs').buildLibmpv({prefix,work});
console.log('Kaynaktan derlenen MPV hazır: '+library);
