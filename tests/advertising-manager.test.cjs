const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const {EventEmitter}=require('node:events');
const policy=require('../dist-electron/ad-policy');
function setup(accepted=true,platform='linux'){
 const ipc=new EventEmitter(),windows=[],calls=[];let focused=true,visible=true,minimized=false;let interval;
 class W extends EventEmitter{constructor(options){super();this.options=options;this.webContents=new EventEmitter();this.webContents.invalidate=()=>{this.invalidated=true;};this.webContents.send=(...x)=>calls.push(x);this.webContents.setWindowOpenHandler=()=>{};this.destroyed=false;windows.push(this);}hide(){this.hidden=true;}setVisibleOnAllWorkspaces(v,o){this.workspaces={v,o};}setAlwaysOnTop(v){this.top=v;}setMenu(){}setBounds(b){this.bounds=b;}isDestroyed(){return this.destroyed;}isVisible(){return visible;}isMinimized(){return minimized;}isFocused(){return focused;}getContentBounds(){return this.contentBounds??{x:0,y:0,width:1280,height:720};}setFullScreen(v){this.fullscreen=v;}destroy(){this.destroyed=true;}showInactive(){this.shown=true;}moveTop(){}setIgnoreMouseEvents(){}}
 const main=new W();const timers=new Set();
 const fetch=async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>opts.body?{accepted}:{advertisements:[{id:1,version:1,delivery_id:'ticket',type:'ticker',duration:30,repeat_interval:60,text:'Deneme',display_screens:['home','live']}]}};};
 const sandbox={process:{platform},exports:{},require:n=>n==='electron'?{BrowserWindow:W,ipcMain:ipc}:n==='./ad-policy'?policy:require(n),fetch,Buffer,URL,AbortController,setTimeout:(f)=>{const t={f};timers.add(t);return t;},clearTimeout:t=>timers.delete(t),setInterval:f=>(interval=f,1),clearInterval:()=>{}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../dist-electron/advertising'),'utf8'),sandbox);
 sandbox.exports.installAdvertising(main,'preload',w=>queueMicrotask(()=>w.webContents.emit('did-finish-load')),()=>({mac:'AA',deviceKey:'secret'}),'Deneme');
 return {ipc,main,windows,calls,setFocused:v=>focused=v,setVisible:v=>visible=v,setMinimized:v=>minimized=v,tick:()=>interval()};
}
const settle=()=>new Promise(r=>setImmediate(r));
test('hazır olmadan ve sunucu onayı olmadan pencere açılmaz',async()=>{const s=setup();s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'home',fullscreen:false,controls:false});await settle();assert.equal(s.windows.length,2);const w=s.windows[1];assert(!w.shown);s.ipc.emit('advertising:ready',{sender:w.webContents});await settle();assert(w.shown);assert(s.calls.some(c=>c.opts?.body&&JSON.parse(c.opts.body).state==='started'));s.main.emit('closed');});
test('reddedilen başlangıç gösterilmez',async()=>{const s=setup(false);s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'home'});await settle();const w=s.windows[1];s.ipc.emit('advertising:ready',{sender:w.webContents});await settle();assert(!w.shown);assert(w.destroyed);s.main.emit('closed');});
test('kontrol çubuğu açık/önizleme sırasında reklam hazırlanmaz',async()=>{const s=setup();s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'live',fullscreen:false,controls:false});await settle();assert.equal(s.windows.length,1);s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'live',fullscreen:true,controls:true});await settle();assert.equal(s.windows.length,1);s.main.emit('closed');});
test('masaüstüne tıklama etkin reklamı bitirmez ve yeni gösterim oluşturmaz',async()=>{
 const s=setup();s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'home'});await settle();
 const w=s.windows[1];s.ipc.emit('advertising:ready',{sender:w.webContents});await settle();
 s.setFocused(false);s.main.emit('blur');s.tick();await settle();
 assert(w.shown);assert(!w.destroyed);assert.equal(s.windows.length,2);
 assert.equal(s.calls.filter(c=>c.opts?.body&&JSON.parse(c.opts.body).state==='started').length,1);
 assert(s.calls.filter(c=>c.url).every(c=>c.url.startsWith('https://osplayer.com.tr/api/device/advertisements')));
 s.main.emit('closed');
});
for(const state of ['hide','minimize'])test(state+' reklamı bitirir ve yeniden hazırlamaz',async()=>{
 const s=setup();s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'home'});await settle();
 if(state==='hide')s.setVisible(false);else s.setMinimized(true);
 s.main.emit(state);assert(s.windows[1].destroyed);const n=s.calls.length;s.tick();await settle();assert.equal(s.calls.length,n);s.main.emit('closed');
});
test('odak yokken de görünür oynatıcı için reklam hazırlanır',async()=>{
 const s=setup();s.setFocused(false);s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'live',fullscreen:true,controls:false});await settle();
 const w=s.windows[1];s.ipc.emit('advertising:ready',{sender:w.webContents});await settle();assert(w.shown);s.main.emit('closed');
});
test('tam ekran geçişlerinde kayan yazı alt şeritte kalır',async()=>{
 const s=setup();s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'home'});await settle();const w=s.windows[1];
 assert.equal(w.options.fullscreenable,false);assert.equal(w.options.maximizable,false);
 s.ipc.emit('advertising:ready',{sender:w.webContents});await settle();
 for(const [event,bounds] of [['enter-full-screen',{x:-1920,y:0,width:1920,height:1080}],['leave-full-screen',{x:100,y:80,width:1280,height:720}]]){
 s.main.contentBounds=bounds;s.main.emit(event);assert.equal(w.bounds.height,64);assert.equal(w.bounds.y+w.bounds.height,bounds.y+bounds.height);assert.equal(w.bounds.x,bounds.x);assert.equal(w.bounds.width,bounds.width);
 }
 w.emit('enter-full-screen');assert.equal(w.fullscreen,false);w.emit('leave-full-screen');assert.equal(w.bounds.height,64);s.main.emit('closed');
});

test('geç bağlanan arayüz el sıkışmasıyla reklamı alır',async()=>{
 const s=setup();s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'live',fullscreen:true,controls:false});await settle();const w=s.windows[1];
 const received=[];w.webContents.send=(...args)=>received.push(args);
 s.ipc.emit('advertising:listening',{sender:s.main.webContents});assert.equal(received.length,0);
 s.ipc.emit('advertising:listening',{sender:w.webContents});assert.equal(received[0]?.[0],'advertising:payload');assert.equal(received[0]?.[1].ad.id,1);
 s.ipc.emit('advertising:ready',{sender:w.webContents});await settle();assert(w.shown);
 s.ipc.emit('advertising:ready',{sender:w.webContents});await settle();
 assert.equal(s.calls.filter(c=>c.opts?.body&&JSON.parse(c.opts.body).state==='started').length,1);
 s.main.emit('closed');assert.equal(s.ipc.listenerCount('advertising:listening'),0);
});
test('gizli pencere hazırlanırken kısıtlanmaz ve yalıtımı korunur',async()=>{
 const s=setup();s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'home'});await settle();const p=s.windows[1].options.webPreferences;
 assert.equal(p.backgroundThrottling,false);assert.equal(p.sandbox,true);assert.equal(p.contextIsolation,true);assert.equal(p.nodeIntegration,false);s.main.emit('closed');
});
test('yükleme hatasında reklam penceresi temizlenir',async()=>{
 const s=setup();s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'home'});await settle();const w=s.windows[1];
 w.webContents.emit('did-fail-load',{},-6,'hata','app://./index.html',true);assert(w.destroyed);s.main.emit('closed');
});

test('macOS reklamı bağımsız paneldir ve kapanışta ana görüntü yenilenir',async()=>{
 const s=setup(true,'darwin');s.ipc.emit('advertising:context',{sender:s.main.webContents},{screen:'live',fullscreen:true,controls:false});await settle();const w=s.windows[1];
 assert.equal(w.options.type,'panel');assert.equal(w.options.parent,undefined);assert.equal(w.options.backgroundColor,'#00000000');assert.equal(w.workspaces.o.visibleOnFullScreen,true);
 s.ipc.emit('advertising:ready',{sender:w.webContents});await settle();assert(w.shown);
 s.ipc.emit('advertising:action',{sender:w.webContents},'completed');assert(w.hidden);assert(w.destroyed);assert(s.main.invalidated);s.main.emit('closed');
});
