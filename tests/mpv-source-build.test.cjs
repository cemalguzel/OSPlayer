const {test}=require('node:test'),assert=require('node:assert/strict');
const {verifySymbols}=require('../scripts/build-macos-libmpv.cjs');
test('iki macOS yardımcı simgesi tanımlıysa kabul edilir',()=>{
 assert.doesNotThrow(()=>verifySymbols('00001 t _cfstr_from_cstr\n00002 T _cfstr_get_cstr\n U _malloc'));
});
test('eksik ve çözümlenmemiş macOS yardımcı simgeleri reddedilir',()=>{
 for(const output of ['', ' U _cfstr_from_cstr\n U _cfstr_get_cstr', '001 t _cfstr_from_cstr', '001 t _cfstr_from_cstr\n002 t _cfstr_get_cstr\n U _cfstr_get_cstr']) assert.throws(()=>verifySymbols(output),/simgesi/);
});

const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {verifyDependencies}=require('../scripts/build-macos-libmpv.cjs');
function dependencyFixture(t){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'mpv-pkgconfig-')));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const directory=path.join(root,'lib/pkgconfig');fs.mkdirSync(directory,{recursive:true});
 for(const [name,requires] of [['expat',''],['fontconfig','expat'],['libass','fontconfig']]){
  fs.writeFileSync(path.join(directory,name+'.pc'),`prefix=${root}\nName: ${name}\nDescription: Yerel test bağımlılığı\nVersion: 1.0\nRequires: ${requires}\nLibs: -L\${prefix}/lib -l${name}\nCflags: -I\${prefix}/include\n`);
 }
 return {root,directory,env:{...process.env,PKG_CONFIG_PATH:directory,PKG_CONFIG_LIBDIR:directory}};
}
test('gerçek pkg-config ile geçişli bağımlılık zinciri aynı önekten çözülür',t=>{
 const {root,env}=dependencyFixture(t);
 assert.doesNotThrow(()=>verifyDependencies(root,env));
});
test('eksik expat metaverisi erken ve önek bilgisiyle bildirilir',t=>{
 const {root,directory,env}=dependencyFixture(t);fs.unlinkSync(path.join(directory,'expat.pc'));
 assert.throws(()=>verifyDependencies(root,env),error=>error.message.includes('expat')&&error.message.includes(root));
});
test('başka kurulumdan gelen metaveri reddedilir',t=>{
 const {root,directory,env}=dependencyFixture(t);
 const other=path.join(root,'hedef');fs.mkdirSync(other);
 assert.throws(()=>verifyDependencies(other,env),/Metaveri hedef önek dışında/);
});
