// Hazır Mach-O dosyalarının gerçek minimum sistem sürümünü denetler.
function version(value) {
 if(!/^\d+\.\d+(?:\.\d+)?$/.test(value)) throw Error('Geçersiz macOS sürümü: '+value);
 return value.split('.').map(Number).concat([0,0]).slice(0,3);
}
function assertMacOSCompatibility(loadCommands, target, file) {
 const wanted=version(target);
 const versions=[];
 for(const block of loadCommands.split(/Load command \d+/)) {
  if(/cmd LC_BUILD_VERSION\b/.test(block)) {
   const platform=block.match(/\bplatform\s+(\S+)/)?.[1];
   if(!['1','macos','MACOS'].includes(platform)) throw Error('macOS dışı Mach-O platformu: '+file);
   const found=block.match(/\bminos\s+(\d+\.\d+(?:\.\d+)?)/);
   if(found) versions.push(found[1]);
  } else if(/cmd LC_VERSION_MIN_MACOSX\b/.test(block)) {
   const found=block.match(/\bversion\s+(\d+\.\d+(?:\.\d+)?)/);
   if(found) versions.push(found[1]);
  }
 }
 if(!versions.length) throw Error('Dylib minimum macOS sürümü okunamadı: '+file);
 for(const minimum of versions) {
  const actual=version(minimum);
  const different=actual.findIndex((part,i)=>part!==wanted[i]);
  if(different>=0&&actual[different]>wanted[different]) {
   throw Error('Uyumsuz MPV bağımlılığı: '+file+' macOS '+minimum+' gerektiriyor; hedef '+target+'. Kütüphaneyi ve bağımlılıklarını hedef sürüm için yeniden derleyin. Hazır Homebrew paketinin minimum sürümü ortam değişkeniyle düşürülemez.');
  }
 }
 return versions;
}
module.exports={assertMacOSCompatibility};
